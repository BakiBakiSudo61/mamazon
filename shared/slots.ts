export const slotSymbols = ['🍎', '🍇', '🍒', '🔔', '💎', '7️⃣'] as const;
export type SlotSymbol = typeof slotSymbols[number];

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

export function slotMultiplier(machine: SlotMachineId, [first, second, third]: [SlotSymbol, SlotSymbol, SlotSymbol]): number {
  const cabinet: SlotMachine = slotMachines[machine];
  const triples = first === second && second === third;
  const symbol = first === second || first === third ? first : second === third ? second : null;
  if (symbol === null) return 0;
  return (triples ? cabinet.triples : cabinet.pairs).find((rule) => !rule.symbols || rule.symbols.includes(symbol))?.multiplier ?? 0;
}
