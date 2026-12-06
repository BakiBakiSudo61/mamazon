import { applyProgressiveTax } from './financeTax';
import { boostProfit } from './dailyBoost';

export const limits = { min: 1, max: 1_000_000, payout: 1_000_000_000 };
export const crashCap = 100_000; // Hundredths of a multiplier.
export type SoloGame = 'sic-bo' | 'mines' | 'crash';
export type Wagers = Record<string, number>;
export interface Round {
  id: string;
  started: number;
  stake: number;
  status: 'active' | 'won' | 'lost';
  payout: number;
  tax: number;
  multiple: number;
  auto?: number;
  peak?: number;
  mines?: number[];
  mineCount?: number;
  opened?: number[];
  hit?: number;
  dice?: number[];
  wagers?: Wagers;
}
export interface Table {
  round: Round | null;
  history: Round[];
  serverTime: number;
  balance: number;
}
export const fmtX = (cents: number) => (cents / 100).toLocaleString('ja-JP', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '×';
export const money = (n: number) => '¥' + n.toLocaleString('ja-JP');
export function gross(stake: number, cents: number) {
  return Math.min(limits.payout, Math.floor(stake * cents / 100));
}
/** 利確したときに受け取る額。game を渡すと日替わり配当アップも反映する（started はラウンド開始時刻） */
export function cashoutValue(stake: number, cents: number, game?: SoloGame, started = Date.now()) {
  const raw = gross(stake, cents);
  const amount = game && raw > stake ? Math.min(limits.payout, stake + boostProfit(game, raw - stake, started)) : raw;
  return amount - applyProgressiveTax(amount - stake).taxAmount;
}
export function crashMultiple(ms: number) {
  return Math.min(crashCap, Math.floor(100 * Math.exp(0.00006 * Math.max(0, ms))));
}
export function crashDelay(cents: number) {
  return Math.ceil(Math.log(cents / 100) / 0.00006);
}
function choose(n: number, k: number) {
  let value = 1;
  for (let i = 1; i <= k; i++) value = value * (n - i + 1) / i;
  return value;
}
export function minesMultiple(mines: number, opened: number) {
  if (!opened) return 100;
  return Math.floor(98 * choose(25, opened) / choose(25 - mines, opened));
}

const faces = [1, 2, 3, 4, 5, 6];
const sums = [61, 31, 18, 13, 9, 7, 7, 7, 7, 9, 13, 18, 31, 61];
interface Spot { key: string; label: string; odds: number | string }
export const sicGroups: { label: string; spots: Spot[] }[] = [
  { label: '大小・奇偶', spots: [
    { key: 'small', label: '小', odds: 2 }, { key: 'big', label: '大', odds: 2 },
    { key: 'odd', label: '奇数', odds: 2 }, { key: 'even', label: '偶数', odds: 2 },
    { key: 'any', label: '全ゾロ目', odds: 31 },
  ] },
  { label: '合計値', spots: sums.map((odds, i) => ({ key: 'sum' + (i + 4), label: String(i + 4), odds })) },
  { label: '特定ゾロ目', spots: faces.map(n => ({ key: 'triple' + n, label: [n,n,n].join('·'), odds: 181 })) },
  { label: 'ダブル', spots: faces.map(n => ({ key: 'double' + n, label: [n,n].join('·'), odds: 11 })) },
  { label: 'シングル', spots: faces.map(n => ({ key: 'face' + n, label: String(n), odds: '2–4' })) },
];
export const sicSpots = sicGroups.flatMap(g => g.spots);
export function sicBetLabel(key: string) {
  const spot = sicSpots.find(item => item.key === key);
  if (key.startsWith('sum')) return '合計 ' + spot?.label;
  if (key.startsWith('face')) return 'シングル ' + spot?.label;
  return spot?.label ?? key;
}
export function sicOdds(key: string, dice: number[]) {
  const total = dice.reduce((a, b) => a + b, 0);
  const triple = dice.every(n => n === dice[0]);
  switch (key) {
    case 'small': return !triple && total <= 10 ? 2 : 0;
    case 'big': return !triple && total >= 11 ? 2 : 0;
    case 'odd': return !triple && total % 2 === 1 ? 2 : 0;
    case 'even': return !triple && total % 2 === 0 ? 2 : 0;
    case 'any': return triple ? 31 : 0;
  }
  if (key === 'sum' + total) return sums[total - 4] ?? 0;
  const face = Number(key.slice(-1));
  const count = dice.filter(n => n === face).length;
  if (key === 'triple' + face && count === 3) return 181;
  if (key === 'double' + face && count >= 2) return 11;
  if (key === 'face' + face && count) return 1 + count;
  return 0;
}
