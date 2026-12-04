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

export const slotMachines = {
  classic: {
    name: 'クラシック',
    description: 'どの絵柄のペアでも当たり。セブン3つで50倍。',
    triples: [
      { symbols: ['7️⃣'], multiplier: 50 },
      { symbols: ['💎'], multiplier: 20 },
      { symbols: null, multiplier: 10 },
    ],
    pairs: [{ symbols: null, multiplier: 2 }],
  },
  ruby: {
    name: 'ルビー・ガーデン',
    description: 'りんごかチェリーを3つ揃えると30倍。',
    triples: [
      { symbols: ['🍎', '🍒'], multiplier: 30 },
      { symbols: ['🍇'], multiplier: 16 },
      { symbols: null, multiplier: 8 },
    ],
    pairs: [{ symbols: null, multiplier: 2 }],
  },
  cosmic: {
    name: 'コズミック・セブン',
    description: 'ペアはダイヤ同士かセブン同士。セブン3つで90倍。',
    triples: [
      { symbols: ['7️⃣'], multiplier: 90 },
      { symbols: ['💎'], multiplier: 35 },
      { symbols: null, multiplier: 12 },
    ],
    pairs: [{ symbols: ['💎', '7️⃣'], multiplier: 2 }],
  },
} as const satisfies Record<string, SlotMachine>;

export type SlotMachineId = keyof typeof slotMachines;

export const slotMachineIds = ['classic', 'ruby', 'cosmic'] as const;

export function isSlotMachine(value: unknown): value is SlotMachineId {
  return slotMachineIds.some((id) => id === value);
}

export function slotMultiplier(machine: SlotMachineId, [first, second, third]: SlotReel): number {
  const cabinet: SlotMachine = slotMachines[machine];
  const triples = first === second && second === third;
  const symbol = first === second || first === third ? first : second === third ? second : null;
  if (symbol === null) return 0;
  return (triples ? cabinet.triples : cabinet.pairs).find((rule) => !rule.symbols || rule.symbols.includes(symbol))?.multiplier ?? 0;
}

export function scoreSlotBoard(machine: SlotMachineId, board: SlotBoard) {
  const lineWins: SlotLineWin[] = slotLines.map(({ id, rows }) => ({
    id,
    multiplier: slotMultiplier(machine, [board[0][rows[0]], board[1][rows[1]], board[2][rows[2]]]),
  })).filter((line) => line.multiplier > 0);
  return { lineWins, multiplier: Math.max(0, ...lineWins.map((line) => line.multiplier)) };
}
