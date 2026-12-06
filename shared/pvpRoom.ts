import type { CaseOptions, GameKey, GameView } from './pvpTables';

export interface TableSettings extends CaseOptions {
  capacity: number;
  fee: number;
}
export interface TableSeat {
  seat: number;
  name: string;
  bot: boolean;
  ready: boolean;
  award: number;
}
export interface TableSnapshot {
  code: string;
  game: GameKey;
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
  chat: { name: string; text: string; time: number }[];
}
