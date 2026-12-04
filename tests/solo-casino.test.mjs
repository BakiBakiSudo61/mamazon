import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

// Run from the repository root with node --test tests/solo-casino.test.mjs.
test('D1 round accounting, recovery and offline settlement', async t => {
  const bundle = await build({ entryPoints: ['workers/src/index.ts'], bundle: true, write: false,
    format: 'esm', external: ['cloudflare:workers'] });
  const mf = new Miniflare({ modules: true, script: bundle.outputFiles[0].text,
    compatibilityDate: '2024-09-23', d1Databases: ['DB'], kvNamespaces: ['SESSIONS'] });
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB');
  await db.prepare('CREATE TABLE users(id TEXT PRIMARY KEY, finance_balance TEXT)').run();
  await db.prepare("INSERT INTO users VALUES ('p', '10000')").run();
  const migration = await readFile('workers/migrations/0001_solo_casino.sql', 'utf8');
  const statements = migration.replace(/^--.*$/mg, '').trim().split(/;\s*(?=CREATE )/);
  await db.batch(statements.map(sql => db.prepare(sql)));
  await (await mf.getKVNamespace('SESSIONS')).put('session:test', JSON.stringify({ userId: 'p', exp: 9e9 }));
  const call = async (game, body, code = 200) => {
    const response = await mf.dispatchFetch('http://casino.test/v1/finance/solo/' + game, {
      method: body ? 'POST' : 'GET', headers: { Cookie: 'session_id=test', 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, code, JSON.stringify(result));
    return result;
  };
  const start = opts => ({ action: 'start', id: crypto.randomUUID(), stake: 100, ...opts });
  const mines = start({ mineCount: 24 });
  const [first, retry] = await Promise.all([call('mines', mines), call('mines', mines)]);
  assert.equal(first.balance, 9900);
  assert.deepEqual(first.round, retry.round);
  assert.equal(first.round.mines, undefined);
  await call('mines', start({ mineCount: 1 }), 409);
  await call('mines', { action: 'cashout', id: mines.id }, 400);
  const readData = async id => JSON.parse(await db.prepare('SELECT data FROM casino_solo_rounds WHERE id=?').bind(id).first('data'));
  const hidden = (await readData(mines.id)).mines;
  const tile = Array.from({ length: 25 }, (_, i) => i).find(i => !hidden.includes(i));
  const open = { id: mines.id, action: 'open', tile };
  const cleared = await call('mines', open);
  assert.equal(cleared.round.multiple, 2450);
  assert.equal(cleared.balance, 12350);
  assert.equal((await call('mines', open)).balance, cleared.balance);
  assert.deepEqual((await call('mines')).round, cleared.round);
  const next = start({ mineCount: 3 });
  await call('mines', next);
  const bomb = (await readData(next.id)).mines[0];
  const lost = await call('mines', { action: 'open', id: next.id, tile: bomb });
  assert.equal(lost.round.hit, bomb);
  assert.equal(lost.round.mines.length, 3);
  assert.equal(lost.round.payout, 0);
  await call('sic-bo', start({ wagers: { unknown: 1 } }), 400);
  await call('sic-bo', start({ wagers: { big: 1_000_000, odd: 1 } }), 400);
  await call('sic-bo', start({ wagers: { big: 1_000_000 } }), 409);
  const ticket = start({ wagers: { big: 20, small: 40, any: 70 } });
  const roll = await call('sic-bo', ticket);
  const dice = roll.round.dice;
  const isTriple = dice.every(n => n === dice[0]);
  const expected = isTriple ? 70 * 31 : dice.reduce((a, b) => a+b) > 10 ? 40 : 80;
  assert.equal(roll.round.payout, expected);
  assert.equal(roll.balance, lost.balance - 130 + expected);
  assert.deepEqual((await call('sic-bo', ticket)).round, roll.round);

  // Plant sessions with known deadlines to cover exact ties, delayed cron and the ceiling.
  async function flight(peak, auto, age) {
    const id = crypto.randomUUID();
    const started = Date.now() - age;
    const due = started + Math.ceil(Math.log(Math.min(auto ?? 100000, peak) / 100) / .00006);
    const data = JSON.stringify({ peak, auto, multiple: 100, tax: 0 });
    await db.prepare(`INSERT INTO casino_solo_rounds (id,user_id,game,started,stake,status,data,due)
      VALUES (?,'p','crash',?,100,'active',?,?)`).bind(id, started, data, due).run();
    return id;
  }
  const manual = await flight(400, null, 1000);
  const flying = await call('crash');
  assert.equal(flying.round.peak, undefined);
  assert.equal(flying.round.status, 'active');
  const cash = await call('crash', { id: manual, action: 'cashout' });
  assert.equal(cash.round.status, 'won');
  assert.ok(cash.round.payout >= 106 && cash.round.payout < 400);
  const balance = () => db.prepare("SELECT CAST(finance_balance AS INTEGER) AS b FROM users WHERE id='p'").first('b');
  for (const [peak, auto, payout] of [[200,200,0], [201,200,200], [100001,null,100000]]) {
    const before = await balance();
    await flight(peak, auto, 130000);
    const worker = await mf.getWorker();
    await worker.scheduled({ cron: '* * * * *' });
    assert.equal(await balance(), before - 100 + payout);
    await worker.scheduled({ cron: '* * * * *' });
    assert.equal(await balance(), before - 100 + payout);
  }
});

test('displayed odds, dice hits and tax agree with the game rules', async () => {
  const bundled = await build({ entryPoints: ['shared/soloCasino.ts'], write: false, format: 'esm', bundle: true });
  const { sicOdds, minesMultiple, crashMultiple, crashDelay, cashoutValue } =
    await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) {
    const dice = [a, b, c];
    const triple = a === b && b === c;
    const total = a + b + c;
    assert.equal(sicOdds('small', dice), !triple && total <= 10 ? 2 : 0);
    assert.equal(sicOdds('big', dice), !triple && total >= 11 ? 2 : 0);
    assert.equal(sicOdds('any', dice), triple ? 31 : 0);
    assert.equal(sicOdds('triple' + a, dice), triple ? 181 : 0);
    for (let face = 1; face <= 6; face++) {
      const count = dice.filter(n => n === face).length;
      assert.equal(sicOdds('face' + face, dice), count ? 1 + count : 0);
      assert.equal(sicOdds('double' + face, dice), count >= 2 ? 11 : 0);
    }
  }
  assert.equal(minesMultiple(1, 1), 102);
  assert.equal(minesMultiple(3, 1), 111);
  assert.equal(minesMultiple(24, 1), 2450);
  assert.equal(crashMultiple(crashDelay(200) - 1), 199);
  assert.equal(crashMultiple(crashDelay(200)), 200);
  assert.equal(cashoutValue(1000000, 400), 3800000);
});
