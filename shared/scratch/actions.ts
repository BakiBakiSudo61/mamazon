import type { CardId, Upgrade } from './catalog';
import type { Game } from './game';

export type ScratchAction =
  | { type: 'buy'; id: CardId }
  | { type: 'scratch'; serial: string; mask: string }
  | { type: 'choose'; serial: string; n: number }
  | { type: 'cash' | 'next'; serial: string }
  | { type: 'upgrade'; key: Upgrade }
  | { type: 'charge' | 'cashout'; gold: number }
  | { type: 'select'; lane: number; id: CardId }
  | { type: 'repeat'; lane: number; enabled: boolean }
  | { type: 'load' | 'voucher' | 'redeem'; lane: number }
  | { type: 'tick' };

export interface ScratchAccount {
  game: Game;
  revision: number;
  finance: string;
  owned: boolean[];
  vouchers: boolean[];
  /** 応答を作ったときのサーバー時刻（端末の時計のずれを補正するため） */
  now?: number;
  /** 端末側で付ける、サーバー時刻 − 端末時刻（ミリ秒） */
  skew?: number;
}
