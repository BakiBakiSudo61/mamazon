export const slotSymbols = ['🍎', '🍇', '🍒', '🔔', '💎', '7️⃣'] as const;
export type SlotSymbol = typeof slotSymbols[number];
export type SlotReel = [SlotSymbol, SlotSymbol, SlotSymbol];
/** Columns from left to right, with each reel ordered from top to bottom. */
export type SlotBoard = [SlotReel, SlotReel, SlotReel];

export const slotLines = [
  { id: 'middle', label: '中央', rows: [1, 1, 1] },
  { id: 'descending', label: '左上から右下', rows: [0, 1, 2] },
  { id: 'ascending', label: '左下から右上', rows: [2, 1, 0] },
] as const;

export const fiveSlotLines = [
  { id: 'top', label: '上段', rows: [0, 0, 0] },
  slotLines[0],
  { id: 'bottom', label: '下段', rows: [2, 2, 2] },
  slotLines[1],
  slotLines[2],
] as const;

export interface SlotLineWin { id: typeof slotLines[number]['id']; multiplier: number }

export interface SlotSpin {
  board: SlotBoard;
  lineWins: SlotLineWin[];
  multiplier: number;
  payout: number;
}

interface PayRule {
  symbols: readonly SlotSymbol[] | null;
  multiplier: number;
}

interface SlotMachine {
  name: string;
  description: string;
  triples: readonly PayRule[];
  pairs: readonly PayRule[];
}

/**
 * 3ライン（中央・両斜め）のうち最も高い配当を払う。2つ揃いは左から2つが同じときだけ。
 * 全盤面（6^9通り）で計算した還元率：クラシック約94.5%、ルビー約94.3%、コズミック約95.1%。
 */
export const slotMachines = {
  classic: {
    name: 'クラシック',
    description: 'セブンかダイヤは左から2つで当たり。セブン3つで23倍。',
    triples: [
      { symbols: ['7️⃣'], multiplier: 23 },
      { symbols: ['💎'], multiplier: 10 },
      { symbols: null, multiplier: 4 },
    ],
    pairs: [
      { symbols: ['7️⃣'], multiplier: 3 },
      { symbols: ['💎'], multiplier: 2 },
    ],
  },
  ruby: {
    name: 'ルビー・ガーデン',
    description: 'りんごかチェリーは左から2つで当たり。3つ揃えると16倍。',
    triples: [
      { symbols: ['🍎', '🍒'], multiplier: 16 },
      { symbols: ['🍇'], multiplier: 9 },
      { symbols: null, multiplier: 4 },
    ],
    pairs: [{ symbols: ['🍎', '🍒'], multiplier: 2 }],
  },
  cosmic: {
    name: 'コズミック・セブン',
    description: '当たりは少なめ、セブン3つで40倍の一発台。',
    triples: [
      { symbols: ['7️⃣'], multiplier: 40 },
      { symbols: ['💎'], multiplier: 14 },
      { symbols: null, multiplier: 2 },
    ],
    pairs: [{ symbols: ['7️⃣'], multiplier: 2 }],
  },
} as const satisfies Record<string, SlotMachine>;

export type SlotMachineId = keyof typeof slotMachines;

export const slotMachineIds = ['classic', 'ruby', 'cosmic'] as const;

export function isSlotMachine(value: unknown): value is SlotMachineId {
  return slotMachineIds.some((id) => id === value);
}

export function slotMultiplier(machine: SlotMachineId, [first, second, third]: SlotReel): number {
  const cabinet: SlotMachine = slotMachines[machine];
  // 2つ揃いは左のリールから2つ続いたときだけ数える
  if (first !== second) return 0;
  const rules: readonly PayRule[] = second === third ? cabinet.triples : cabinet.pairs;
  return rules.find((rule) => !rule.symbols || rule.symbols.includes(first))?.multiplier ?? 0;
}

export function scoreSlotBoard(machine: SlotMachineId, board: SlotBoard) {
  const lineWins: SlotLineWin[] = slotLines.map(({ id, rows }) => ({
    id,
    multiplier: slotMultiplier(machine, [board[0][rows[0]], board[1][rows[1]], board[2][rows[2]]]),
  })).filter((line) => line.multiplier > 0);
  return { lineWins, multiplier: Math.max(0, ...lineWins.map((line) => line.multiplier)) };
}
