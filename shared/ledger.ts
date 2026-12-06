/**
 * ファイナンス残高の家計簿。残高が変わるたびにサーバーが1行ずつ記録する。
 * note は「何で動いたか」を表す短い JSON（{k: 区分, l: 内容, t: 差し引かれた税金}）。
 */
export const ledgerKinds = {
  casino: { label: 'カジノ（ひとり用）' },
  pvp: { label: 'オンライン対戦' },
  scratch: { label: 'スクラッチ工房' },
  jackpot: { label: 'ジャックポット' },
  market: { label: 'マーケット売買' },
  mine: { label: 'マイニング' },
  exchange: { label: 'Mamazon残高との振替' },
  taxin: { label: '税収（制作者）' },
  inflation: { label: 'インフレ' },
  admin: { label: '管理者の調整' },
  other: { label: 'その他' },
} as const;
export type LedgerKind = keyof typeof ledgerKinds;
export const isLedgerKind = (k: unknown): k is LedgerKind =>
  typeof k === 'string' && Object.prototype.hasOwnProperty.call(ledgerKinds, k);

export interface LedgerEntry {
  at: number;
  delta: number;
  balance: number;
  kind: LedgerKind;
  label: string;
  /** この取引で差し引かれた税金（勝ったときだけ） */
  tax: number;
}
/** 1時間ごとの集計。balance はその時間の最後の残高 */
export interface LedgerHour {
  at: number;
  income: number;
  expense: number;
  balance: number;
}
/** 区分と内容ごとの合計 */
export interface LedgerGroup {
  kind: LedgerKind;
  label: string;
  income: number;
  expense: number;
  tax: number;
  count: number;
}
export interface LedgerReport {
  entries: LedgerEntry[];
  groups: LedgerGroup[];
  hours: LedgerHour[];
  /** 期間の始まりの残高（最初の記録の直前） */
  opening: number | null;
  balance: number;
  since: number;
}
export interface JackpotState {
  pool: number;
  last: null | { name: string; amount: number; at: number; game: string; mine: boolean };
}

/** ジャックポットの決まり。賭け金の1%を積み立て、10万円以上の賭けなら 1/20,000 で全額当選 */
export const jackpotRule = { seed: 1_000_000, share: 0.01, odds: 20_000, full: 100_000 } as const;

/** 記録の内容（ゲームのキーなど）を画面用の名前にする */
const labelNames: Record<string, string> = {
  crash: 'クラッシュ',
  mines: 'マインズ',
  'sic-bo': 'シックボー',
};
export const ledgerLabel = (label: string) => labelNames[label] ?? label;
