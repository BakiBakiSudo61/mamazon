import type { CasinoRoomView, CasinoSeat } from './casinoRooms';

export const blindBidPrizes = [2, 3, 2, 4, 5] as const;
export const blindBidBudget = 15;
export const blindBidSeconds = 30;

export interface BlindBidSeat extends CasinoSeat {
  chips: number;
  points: number;
  locked: boolean;
  bid: number | null;
}

export interface BlindBidRoomView extends CasinoRoomView {
  players: BlindBidSeat[];
  hand: number;
  endsAt: number | null;
  awardedName: string | null;
  matchOver: boolean;
}

export type BlindBidMove = { action: 'start' } | { action: 'bid'; amount: number };
