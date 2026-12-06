/**
 * 日替わり配当アップ。日本時間の日付から、その日だけ配当が上がるゲームを1つ決める。
 * サーバーとブラウザで同じ計算をするので、どちらも同じゲームを指す。
 */

/** 勝ったときの利益（払い戻し − 賭け金）にかける倍率 */
export const boostRate = 1.5;
export const boostLabel = '勝ち分1.5倍';

export const boostGames = [
  { key: 'highlow', name: 'ハイ&ロー' },
  { key: 'slots', name: 'スロット' },
  { key: 'roulette', name: 'ルーレット' },
  { key: 'blackjack', name: 'ブラックジャック' },
  { key: 'crash', name: 'クラッシュ' },
  { key: 'mines', name: 'マインズ' },
  { key: 'sic-bo', name: 'シックボー' },
] as const;
export type BoostGame = (typeof boostGames)[number]['key'];

const DAY = 86_400_000;
const JST = 9 * 3_600_000;

/** 日本時間の日付番号（1970-01-01 からの日数） */
export function jstDay(now = Date.now()) {
  return Math.floor((now + JST) / DAY);
}

function hash(day: number) {
  // FNV-1a。日付だけから決まり、予想しにくい並びにする
  let h = 0x811c9dc5;
  for (const ch of `mamazon-boost:${day}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function rawPick(day: number) {
  return hash(day) % boostGames.length;
}

/** その日の対象ゲーム。前日と同じにならないようにずらす */
export function boostedGame(now = Date.now()): (typeof boostGames)[number] {
  const day = jstDay(now);
  let index = rawPick(day);
  if (index === rawPick(day - 1)) index = (index + 1) % boostGames.length;
  return boostGames[index];
}

export function isBoosted(game: BoostGame, now = Date.now()) {
  return boostedGame(now).key === game;
}

/** 今日の対象が切り替わる時刻（次の日本時間0時、UTCミリ秒） */
export function nextBoostChange(now = Date.now()) {
  return (jstDay(now) + 1) * DAY - JST;
}

/** 利益に倍率をかける。負け・引き分け（利益0以下）はそのまま */
export function boostProfit(game: BoostGame, profit: number, now = Date.now()) {
  if (profit <= 0 || !isBoosted(game, now)) return profit;
  return Math.floor(profit * boostRate);
}
