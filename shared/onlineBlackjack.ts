import type { CasinoRoomView, CasinoSeat } from './casinoRooms';

export interface OnlineCard {
  rank: number;
  suit: '♠' | '♥' | '♦' | '♣';
}

export interface BlackjackSeat extends CasinoSeat {
  status: 'waiting' | 'playing' | 'stood' | 'bust';
  cards: (OnlineCard | null)[];
  total: number | null;
}

export interface BlackjackRoomView extends CasinoRoomView {
  players: BlackjackSeat[];
  turnSeat: number | null;
  turnEndsAt: number | null;
}

export type BlackjackAction = 'start' | 'hit' | 'stand';

export function blackjackTotal(ranks: number[]): number {
  const lowTotal = ranks.reduce((total, rank) => total + Math.min(rank, 10), 0);
  return ranks.includes(1) && lowTotal + 10 <= 21 ? lowTotal + 10 : lowTotal;
}
