import { gameKeys, type CaseOptions, type GameKey, type GameView } from './pvpTables';

/** パーティで選べるゲーム。gameKeys の3種はパーティの卓でそのまま遊び、残りは専用ルームへ全員で移動する */
export const partyGames = [...gameKeys, 'blackjack', 'dice-duel', 'anti-fairplay-poker', 'blind-bid'] as const;
export type PartyGame = (typeof partyGames)[number];
export type ExternalGame = Exclude<PartyGame, GameKey>;
export const isTableGame = (game: PartyGame): game is GameKey => (gameKeys as readonly string[]).includes(game);
/** 専用ルームのページ。開始するとパーティ全員がここへ移動する */
export const externalGamePaths: Record<ExternalGame, string> = {
  blackjack: '/finance/casino/blackjack/online',
  'dice-duel': '/finance/casino/dice-duel',
  'anti-fairplay-poker': '/finance/casino/anti-fairplay-poker',
  'blind-bid': '/finance/casino/blind-bid',
};
export const partyPath = '/finance/casino/party';
export const partyApi = '/finance/pvp/party';
export const partySize = 4;
/** 参加費の上限。残高の範囲ならいくらでも賭けられる（数値として正確に扱える最大値） */
export const maxFee = Number.MAX_SAFE_INTEGER;

export interface TableSettings extends CaseOptions {
  fee: number;
  /** バックショットで道具カードを配るか */
  items: boolean;
}
export interface TableSeat {
  seat: number;
  name: string;
  bot: boolean;
  ready: boolean;
  award: number;
}
export interface PartyLaunch {
  game: ExternalGame;
  code: string;
  at: number;
}
export interface TableSnapshot {
  code: string;
  game: PartyGame;
  settings: TableSettings;
  revision: number;
  sequence: number;
  serverTime: number;
  status: 'waiting' | 'reserving' | 'playing' | 'paying' | 'finished';
  practice: boolean;
  host: number;
  me: number;
  seats: TableSeat[];
  view: GameView | null;
  notice: string;
  /** 専用ルームのゲームを始めたとき、全員の移動先 */
  launch: PartyLaunch | null;
  chat: { name: string; text: string; time: number }[];
}
