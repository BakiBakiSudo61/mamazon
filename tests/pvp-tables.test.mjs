import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: ['workers/src/games/pvpTables.ts'],
  bundle: true,
  write: false,
  format: 'esm',
});
const { createMatch, stepMatch, autoStep, viewMatch, casePrize } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
);
const opts = { boxType: 'street', boxCount: 3 };
const start = (game) => createMatch(game, [1, 2, 3, 4], opts, 100);

test('case drops stay private until opened and equal top scores split the prize', () => {
  const m = start('case-battle');
  const prizes = [35, 35, 85, 85];
  m.players.forEach((p, i) => {
    p.drops = Array.from({ length: 3 }, () => ({ name: 'テスト', rarity: 'common', value: prizes[i] }));
  });
  assert.ok(viewMatch(m, 1).players.every((p) => !p.drop && !('drops' in p)));
  for (let round = 1; round <= 3; round++) {
    autoStep(m, m.dueAt - 1);
    assert.equal(m.round, round - 1);
    autoStep(m, m.dueAt);
    assert.equal(m.round, round);
    assert.equal(viewMatch(m, 1).players[0].score, round * 35);
  }
  assert.equal(m.stage, 'finished');
  assert.deepEqual(m.winners, [3, 4]);
  assert.equal(casePrize(m), 720);
});

test('liar hands are private across reconnects, challenges reveal and then re-hide dice', () => {
  const m = start('liars-dice');
  for (const p of m.players) p.dice = [1, 2, 3, 4, 5];
  assert.equal(viewMatch(m, 1).players[1].dice, null);
  assert.deepEqual(viewMatch(structuredClone(m), 2).players[1].dice, [1, 2, 3, 4, 5]);
  assert.throws(() => stepMatch(m, 2, { action: 'doubt' }, 101));
  stepMatch(m, 1, { action: 'bid', count: 4, face: 2 }, 102);
  assert.throws(() => stepMatch(m, 2, { action: 'bid', count: 4, face: 1 }, 103));
  assert.throws(() => stepMatch(m, 2, { action: 'bid', count: 21, face: 2 }, 103));
  assert.throws(() => stepMatch(m, 2, { action: 'doubt' }, m.dueAt));
  stepMatch(m, 2, { action: 'doubt' }, 103);
  assert.equal(m.players[1].life, 4);
  assert.equal(m.stage, 'reveal');
  assert.deepEqual(viewMatch(m, 1).players[1].dice, [1, 2, 3, 4, 5]);
  autoStep(m, m.dueAt);
  assert.equal(m.turn, 2);
  assert.equal(viewMatch(m, 1).players[1].dice, null);
  stepMatch(m, 2, { action: 'bid', count: 19, face: 6 }, m.dueAt - 2);
  m.players[0].dice = [1, 1, 1, 1, 1];
  stepMatch(m, 3, { action: 'doubt' }, m.dueAt - 1);
  assert.equal(m.players[1].life, 3);
});

test('pulse effects never leak the scan, preserve the deadline and consume one item', () => {
  const m = start('buckshot');
  m.players[0].items = ['lens', 'vent', 'boost', 'reverse', 'jammer', 'heal'];
  m.players[0].life = 2;
  m.charges = [true, false, true, false];
  const item = (key, target) => stepMatch(m, 1, { action: 'item', item: key, target }, m.actionAvailableAt);
  assert.equal(viewMatch(m, 2).players[0].items, null);
  const until = m.dueAt;
  const activatedAt = m.actionAvailableAt;
  item('lens');
  assert.equal(m.actionAvailableAt, activatedAt + 1800);
  assert.throws(() => stepMatch(m, 1, { action: 'item', item: 'vent' }, m.actionAvailableAt - 1));
  assert.equal(viewMatch(m, 1).peek, true);
  assert.equal(viewMatch(m, 2).peek, null);
  assert.equal(viewMatch(m, 2).event.live, undefined);
  item('vent');
  assert.equal(viewMatch(m, 1).peek, null);
  assert.equal(viewMatch(m, 1).event.live, true);
  item('reverse');
  item('jammer', 4);
  item('heal');
  item('boost');
  assert.equal(m.players[0].life, 3);
  assert.equal(m.dueAt, until);
  assert.throws(() => item('boost'));
  assert.deepEqual(m.players[0].items, []);
  stepMatch(m, 1, { action: 'pulse', target: 1 }, m.actionAvailableAt);
  assert.equal(m.turn, 1);
  stepMatch(m, 1, { action: 'pulse', target: 2 }, m.actionAvailableAt);
  assert.equal(m.players[1].life, 1);
  assert.equal(m.turn, 3);
  assert.equal(m.boosted, false);
  assert.equal(m.players[3].skipped, false);
  stepMatch(m, 3, { action: 'pulse', target: 2 }, m.actionAvailableAt);
  assert.equal(m.stage, 'reveal');
  autoStep(m, m.dueAt);
  assert.equal(m.stage, 'turn');
  assert.equal(m.round, 2);
  assert.ok(m.charges.includes(true) && m.charges.includes(false));
});

test('abandoned and bot-only rounds reach a terminal state at every table size', () => {
  for (let size = 2; size <= 4; size++) {
    for (const game of ['case-battle', 'liars-dice', 'buckshot']) {
      const m = createMatch(game, [1, 2, 3, 4].slice(0, size), opts, 100);
      for (let ticks = 0; ticks < 1500 && m.stage !== 'finished'; ticks++) {
        autoStep(m, m.dueAt);
      }
      assert.equal(m.stage, 'finished', game);
      assert.ok(m.winners.length >= 1);
    }
  }
});

test('buckshot reveals ammunition for five seconds and waits between shots', () => {
  const m = start('buckshot');
  const action = {action: 'pulse', target: 2};
  assert.equal(m.ammoVisibleUntil, 5100);
  assert.ok(viewMatch(m, 1, 5099).charges.live > 0);
  assert.equal(viewMatch(m, 1, 5100).charges, null);
  assert.doesNotMatch(viewMatch(m, 1, 5100).message, /[実空]弾\d/);
  assert.throws(() => stepMatch(m, 1, action, 5099));
  const event = m.event.id;
  autoStep(m, 5099);
  assert.equal(m.event.id, event);
  stepMatch(m, 1, action, 5100);
  assert.equal(m.actionAvailableAt, 7500);
  assert.throws(() => stepMatch(m, 2, action, 7499));
  autoStep(m, 7499);
  assert.equal(m.event.id, event + 1);
});
