import test from 'node:test';
import assert from 'node:assert/strict';
import { boostGames, boostedGame, boostProfit, jstDay, nextBoostChange } from '../shared/dailyBoost.ts';

const DAY = 86_400_000;
const start = Date.UTC(2026, 11, 1, 3); // 2026-12-01 12:00 JST

test('同じ日なら同じゲーム、翌日とは必ず違う', () => {
  for (let d = 0; d < 400; d++) {
    const t = start + d * DAY;
    assert.equal(boostedGame(t).key, boostedGame(t + 3 * 3_600_000).key);
    assert.notEqual(boostedGame(t).key, boostedGame(t + DAY).key);
  }
});

test('どのゲームにも順番が回ってくる', () => {
  const counts = Object.fromEntries(boostGames.map((g) => [g.key, 0]));
  for (let d = 0; d < 700; d++) counts[boostedGame(start + d * DAY).key]++;
  for (const [key, n] of Object.entries(counts)) assert.ok(n > 50, `${key} は ${n} 回`);
});

test('日本時間0時で切り替わる', () => {
  const midnight = nextBoostChange(start);
  assert.equal(jstDay(midnight - 1) + 1, jstDay(midnight));
  assert.equal(new Date(midnight).getUTCHours(), 15);
});

test('利益だけを1.5倍にし、負けはそのまま', () => {
  const g = boostedGame(start).key;
  const other = boostGames.find((x) => x.key !== g).key;
  assert.equal(boostProfit(g, 1000, start), 1500);
  assert.equal(boostProfit(g, -500, start), -500);
  assert.equal(boostProfit(g, 0, start), 0);
  assert.equal(boostProfit(other, 1000, start), 1000);
});
