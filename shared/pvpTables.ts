export const ammoPreviewDuration = 5000;
export const gameKeys = ['case-battle', 'liars-dice', 'buckshot'] as const;
export type GameKey = (typeof gameKeys)[number];
export const boxPrices = { street: 100, vault: 500, crown: 2000 } as const;
export const boxNames = { street: 'ストリートケース', vault: '金庫ケース', crown: '王冠ケース' } as const;
export type BoxType = keyof typeof boxPrices;
export const caseItemNames: Record<BoxType, string[]> = {
  street: ['銅の鍵', '銀のチップ', '翡翠のダイス', '黄金の時計'],
  vault: ['古い硬貨', '真珠の鍵', '紫水晶の杯', '星のペンダント'],
  crown: ['銅のメダル', '王家の印章', '深紅の宝冠', '天頂のダイヤ'],
};
export interface CaseOptions {
  boxType: BoxType;
  boxCount: number;
}

export const itemNames = {
  lens: 'スキャナー',
  vent: '排出レバー',
  boost: '増幅器',
  heal: '回復セル',
  jammer: 'ジャマー',
  reverse: 'リバース',
} as const;
export const itemEffects = {
  lens: '次の弾を自分だけ確認',
  vent: '次の弾を公開して捨てる',
  boost: 'この手番の実弾を2ダメージに',
  heal: 'ライフを1回復（最大3）',
  jammer: '指定した相手の次の手番を飛ばす',
  reverse: '手番の進行方向を反転',
} as const;
export type ItemKey = keyof typeof itemNames;
export type GameMove =
  | { action: 'bid'; face: number; count: number }
  | { action: 'doubt' }
  | { action: 'pulse'; target: number }
  | { action: 'item'; item: ItemKey; target?: number };

export interface Bid {
  seat: number;
  face: number;
  count: number;
}
export interface CaseDrop {
  name: string;
  value: number;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
}
export interface GameEvent {
  id: number;
  kind: 'start' | 'open' | 'roll' | 'bid' | 'doubt' | 'load' | 'item' | 'pulse';
  actor?: number;
  target?: number;
  live?: boolean;
  item?: ItemKey;
  damage?: number;
}
export interface GameSeatView {
  seat: number;
  life: number;
  score: number;
  diceCount: number;
  dice: number[] | null;
  items: ItemKey[] | null;
  itemCount: number;
  skipped: boolean;
  drop: CaseDrop | null;
}
export interface GameView {
  ammoVisibleUntil?: number;
  actionAvailableAt?: number;
  game: GameKey;
  stage: 'turn' | 'opening' | 'reveal' | 'finished';
  round: number;
  turn: number | null;
  dueAt: number;
  winners: number[];
  players: GameSeatView[];
  bid: Bid | null;
  charges: { live: number; blank: number } | null;
  peek: boolean | null;
  boosted: boolean;
  direction: number;
  message: string;
  event: GameEvent;
}
