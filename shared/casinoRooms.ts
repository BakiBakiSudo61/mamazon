import { gameKeys } from './pvpTables';

export const roomCapacity = 4;
export const maxPracticeBots = roomCapacity - 1;
export const roomCodePattern = /^[A-F0-9]{16}$/;
export const onlineBlackjackPath = '/finance/casino/blackjack/online';
export const diceDuelPath = '/finance/casino/dice-duel';
export const antiFairplayPokerPath = '/finance/casino/anti-fairplay-poker';
export const blindBidPath = '/finance/casino/blind-bid';
export const casinoInvitePaths = [
  '/finance/casino/party',
  ...gameKeys.map(game => '/finance/casino/' + game),
  onlineBlackjackPath, diceDuelPath, antiFairplayPokerPath, blindBidPath,
];
export const blackjackRoomsApi = '/finance/online-blackjack/rooms';
export const diceDuelRoomsApi = '/finance/dice-duel/rooms';
export const antiFairplayPokerRoomsApi = '/finance/anti-fairplay-poker/rooms';
export const blindBidRoomsApi = '/finance/blind-bid/rooms';

export interface CasinoSeat {
  seat: number;
  name: string;
  you: boolean;
  wins: number;
  won: boolean;
  bot?: boolean;
}

export interface CasinoRoomView {
  code: string;
  revision: number;
  round: number;
  phase: 'waiting' | 'playing' | 'finished';
  players: CasinoSeat[];
  serverTime: number;
}

export interface DiceDuelSeat extends CasinoSeat {
  dice: (number | null)[];
  locked: boolean;
  total: number | null;
}

export interface DiceDuelRoomView extends CasinoRoomView {
  players: DiceDuelSeat[];
  endsAt: number | null;
}

export type DiceDuelAction = 'start' | 'keep' | 'reroll';
