import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

test('online casino rooms through the authenticated Worker', async (t) => {
  const bundle = await build({
    entryPoints: ['workers/src/index.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    external: ['cloudflare:workers'],
  });
  const mf = new Miniflare({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2024-09-23',
    d1Databases: ['DB'],
    kvNamespaces: ['SESSIONS'],
    durableObjects: { PVP_TABLES: { className: 'PvpTable', useSQLite: true } },
  });
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB');
  const kv = await mf.getKVNamespace('SESSIONS');
  await db.prepare('CREATE TABLE users(id TEXT PRIMARY KEY, display_name TEXT, finance_balance TEXT)').run();
  const migration = await readFile('workers/migrations/0002_pvp_escrow.sql', 'utf8');
  await db.batch(
    migration
      .trim()
      .split(/;\s*(?=CREATE )/)
      .map((sql) => db.prepare(sql)),
  );
  for (const id of ['a', 'b', 'c', 'd', 'e']) {
    await db.prepare('INSERT INTO users VALUES (?,?,?)').bind(id, id.toUpperCase(), '1000').run();
    await kv.put('session:' + id, JSON.stringify({ userId: id, exp: 9e9 }));
  }
  const balance = (id) =>
    db
      .prepare('SELECT CAST(finance_balance AS NUMERIC) AS amount FROM users WHERE id=?')
      .bind(id)
      .first('amount');
  const ledgerCount = () => db.prepare('SELECT COUNT(*) AS n FROM casino_pvp_entries').first('n');
  const settings = { capacity: 2, fee: 100, boxType: 'street', boxCount: 1 };
  const base = 'http://casino.test/v1/finance/pvp/';
  const request = async (path, user, body, expected = 200) => {
    const res = await mf.dispatchFetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: { Cookie: 'session_id=' + user, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    assert.equal(res.status, expected, JSON.stringify(data));
    return data;
  };
  const action = (room, user, name, extra = {}, expected = 200) =>
    request(room.game + '/' + room.code, user, { action: name, sequence: room.sequence, ...extra }, expected);
  const connect = async (room, user) => {
    const res = await mf.dispatchFetch(base + room.game + '/' + room.code + '/stream', {
      headers: { Cookie: 'session_id=' + user, Upgrade: 'websocket' },
    });
    assert.equal(res.status, 101);
    const socket = res.webSocket;
    const received = [];
    const waiters = new Set();
    socket.addEventListener('message', (e) => {
      const update = JSON.parse(e.data);
      received.push(update);
      for (const notify of waiters) notify(update);
    });
    socket.accept();
    return {
      close: () => socket.close(1000, 'done'),
      async wait(predicate) {
        const cached = received.find(predicate);
        if (cached) return cached;
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            waiters.delete(check);
            reject(new Error('Snapshot timeout: ' + JSON.stringify(received.at(-1))));
          }, 10000);
          function check(update) {
            if (!predicate(update)) return;
            clearTimeout(timer);
            waiters.delete(check);
            resolve(update);
          }
          waiters.add(check);
        });
      },
    };
  };

  await t.test(
    'paid reservations roll back together and settle once, including reconnects and retries',
    async (t) => {
      let room = await request('case-battle', 'a', { ...settings, fee: 1 }, 201);
      assert.equal(room.settings.fee, 100);
      room = await action(room, 'b', 'join');
      await action(room, 'c', 'join', {}, 409);
      await db.prepare("UPDATE users SET finance_balance='99' WHERE id='b'").run();
      room = await action(room, 'a', 'ready');
      room = await action(room, 'b', 'ready');
      assert.equal(room.status, 'waiting');
      assert.ok(room.seats.every((p) => !p.ready));
      assert.match(room.notice, /残高/);
      assert.equal(await balance('a'), 1000);
      assert.equal(await balance('b'), 99);
      assert.equal(await ledgerCount(), 0);
      await db.prepare("UPDATE users SET finance_balance='1000.75' WHERE id='b'").run();
      room = await action(room, 'a', 'ready');
      const stream = await connect(room, 'a');
      t.after(stream.close);
      const lastReady = room;
      room = await action(room, 'b', 'ready');
      assert.equal(room.status, 'playing');
      assert.ok(room.view.players.every((p) => !p.drop));
      assert.equal(await balance('a'), 900);
      assert.equal(await balance('b'), 900.75);
      await action(lastReady, 'b', 'ready', {}, 409);
      const ended = await stream.wait((frame) => frame.status === 'finished');
      for (const [seat, id] of ['a', 'b'].entries()) {
        assert.equal(await balance(id), (id === 'b' ? 900.75 : 900) + ended.seats[seat].award);
      }
      assert.equal(
        ended.seats.reduce((a, p) => a + p.award, 0),
        ended.view.players.reduce((a, p) => a + p.drop.value, 0),
      );
      const rejoin = await action(ended, 'a', 'join');
      assert.deepEqual(rejoin.view, ended.view);
      assert.equal(await ledgerCount(), 2);
      assert.equal(await balance('a'), 900 + ended.seats[0].award);
    },
  );

  await t.test(
    'four-seat snapshots deliver only the viewer’s dice until a challenge and survive reconnect',
    async (t) => {
      let room = await request('liars-dice', 'a', { ...settings, capacity: 4, fee: 0 }, 201);
      room = await action(room, 'b', 'join');
      room = await action(room, 'b', 'ready');
      room = await action(room, 'c', 'join');
      assert.ok(room.seats.every((p) => !p.ready));
      room = await action(room, 'd', 'join');
      await action(room, 'e', 'join', {}, 409);
      const host = await connect(room, 'a');
      const guest = await connect(room, 'b');
      t.after(host.close);
      for (const id of ['a', 'b', 'c', 'd']) room = await action(room, id, 'ready');
      const [first, second] = await Promise.all([
        host.wait((r) => r.status === 'playing'),
        guest.wait((r) => r.status === 'playing'),
      ]);
      for (const [i, frame] of [first, second].entries()) {
        assert.equal(frame.me, i);
        assert.equal(frame.view.players[i].dice.length, 5);
        assert.ok(frame.view.players.every((p) => p.seat === i || p.dice === null));
      }
      guest.close();
      const reconnected = await connect(room, 'b');
      t.after(reconnected.close);
      assert.deepEqual((await reconnected.wait((r) => r.status === 'playing')).view, second.view);
      await action(room, 'b', 'move', { move: { action: 'bid', count: 1, face: 2 } }, 409);
      room = await action(room, 'a', 'move', { move: { action: 'bid', count: 1, face: 2 } });
      room = await action(room, 'b', 'move', { move: { action: 'doubt' } });
      const revealed = await reconnected.wait((r) => r.view?.stage === 'reveal');
      assert.ok(revealed.view.players.every((p) => p.dice.length === 5));
      const outsider = await request('liars-dice/' + room.code, 'e');
      assert.equal(outsider.me, -1);
      assert.equal(outsider.view, null);
    },
  );

  await t.test('host fills remaining seats with bots and practice produces no ledger entries', async (t) => {
    const before = await balance('c');
    const entries = await ledgerCount();
    let room = await request('case-battle', 'c', { ...settings, capacity: 4 }, 201);
    room = await action(room, 'd', 'join');
    await action(room, 'd', 'bots', {}, 403);
    room = await action(room, 'c', 'bots');
    assert.equal(room.seats.filter((p) => p.bot).length, 2);
    assert.equal(room.practice, true);
    const stream = await connect(room, 'c');
    t.after(stream.close);
    room = await action(room, 'c', 'ready');
    await action(room, 'd', 'ready');
    const ended = await stream.wait((r) => r.status === 'finished');
    assert.ok(ended.seats.some((p) => p.award > 0));
    assert.equal(await balance('c'), before);
    assert.equal(await ledgerCount(), entries);
  });
});
