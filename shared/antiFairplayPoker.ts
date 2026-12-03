import type { CasinoRoomView, CasinoSeat } from './casinoRooms';

export const pokerHandNames = [
  'ブタ（役なし）', 'ワンペア', 'ツーペア', 'スリーカード', 'ストレート', 'フラッシュ',
  'フルハウス', 'フォーカード', 'ストレートフラッシュ', 'ロイヤルストレートフラッシュ', 'ファイブカード',
] as const;
export const pokerRaises = [0, 50, 100, 200] as const;
export const pokerStartLife = 1000;
export type PokerSuit = '♠' | '♥' | '♦' | '♣';

export interface PokerCard {
  id: number;
  rank: number;
  suit: PokerSuit | '★';
  joker?: boolean;
}

export type PokerMove =
  | { action: 'start' | 'call' | 'fold' | 'flip' | 'skim' }
  | { action: 'exchange'; indices: number[] }
  | { action: 'declare'; rank: number; raise: number }
  | { action: 'doubt' | 'accuse' | 'punch'; target: number }
  | { action: 'punch-swap'; index: number; targetIndex: number }
  | { action: 'sleeve' | 'distract'; index: number };

export interface PokerSeat extends CasinoSeat {
  life: number;
  active: boolean;
  hand: (PokerCard | null)[];
  rank: number | null;
  claim: number | null;
  exchanged: boolean;
  responded: boolean;
  sleeve: PokerCard | null;
  canCheat: boolean;
  canAccuse: boolean;
  canFlip: boolean;
  canPunch?: boolean;
}

export interface PokerScuffle {
  attacker: string;
  target: string;
  role: 'attacker' | 'target' | 'observer';
  endsAt: number;
  swapsLeft?: number;
  targetHand?: PokerCard[];
}

export interface PokerRoomView extends CasinoRoomView {
  players: PokerSeat[];
  stage: 'exchange' | 'declare' | 'respond' | null;
  endsAt: number | null;
  pot: number;
  offeredRaise: number;
  ante: number;
  matchOver: boolean;
  scuffle?: PokerScuffle;
  logs: PokerLog[];
  result: string;
}

export interface PokerLog {
  id: number;
  text: string;
  kind: 'plain' | 'tell' | 'result';
  event?: 'deal' | 'showdown' | 'slam-hit' | 'slam-miss' | 'flip' | 'doubt-hit' | 'doubt-miss' | 'punch' | 'punch-miss' | 'swap-caught' | 'resume';
}
