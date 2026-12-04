import { fiveSlotLines } from './slots';

export const meltdownId = 'all-in-meltdown';
export const meltdownName = 'ALL-IN MELTDOWN';
export const minimumBet = 100n;
export const betRates = [10, 50, 100] as const;
export const leverages = [1, 10, 100, 1000] as const;
/** ロスカット時に奇跡の逆転（BET×10,000）が起きる確率 */
export const miracleChance = 1 / 100_000;

/** odds は10億分率。勝ち図柄はレバレッジ倍率で割られ、当たりにくくなる代わりに配当が伸びる。 */
export const symbols = [
  { id: 'god', label: '億り人 777', odds: 100_000, multiplier: 1000, rule: '×1,000' },
  { id: 'bull', label: '暴騰チャート', odds: 4_800_000, multiplier: 50, rule: '×50' },
  { id: 'cash', label: '札束', odds: 45_000_000, multiplier: 5, rule: '×5' },
  { id: 'dice', label: '赤サイコロ', odds: 120_000_000, multiplier: 2, rule: '×2' },
  { id: 'crash', label: '大暴落', odds: 105_000_000, multiplier: 0, rule: '残高の50%を没収' },
  { id: 'bill', label: '追証通知', odds: 58_000_000, multiplier: 0, rule: '残高の80%を没収' },
  { id: 'skull', label: '破産ドクロ', odds: 16_000_000, multiplier: 0, rule: '残高を全額没収' },
] as const;

export type MeltdownSymbol = typeof symbols[number];
export type MeltdownSymbolId = MeltdownSymbol['id'];
export type BetRate = typeof betRates[number];
export type Leverage = typeof leverages[number];
type Line = typeof fiveSlotLines[number];
type Reel<T> = [T, T, T];
type Board<T> = [Reel<T>, Reel<T>, Reel<T>];

export const marginRates: Record<Leverage, number> = { 1: 0, 10: 10, 100: 30, 1000: 100 };
export const isBetRate = (value: unknown): value is BetRate => betRates.includes(value as BetRate);
export const isLeverage = (value: unknown): value is Leverage => leverages.includes(value as Leverage);
export const stakeFor = (balance: bigint, rate: BetRate) => balance > 0n ? balance * BigInt(rate) / 100n : 0n;
export const symbolById = (id: string) => symbols.find((symbol) => symbol.id === id);

/** サーバーが返す1回分の結果。金額はすべて整数ptの文字列。 */
export interface MeltdownSpinWire {
  board: Board<MeltdownSymbolId>;
  symbol: MeltdownSymbolId | null;
  line: number | null;
  rate: BetRate;
  leverage: Leverage;
  stake: string;
  payout: string;
  seized: string;
  margin: string;
  miracle: string;
  tax: string;
  liquidation: boolean;
  before: string;
  balance: string;
}

function matchingLines(board: Board<MeltdownSymbol>) {
  return fiveSlotLines.filter(({ rows }) =>
    board[0][rows[0]] === board[1][rows[1]] && board[1][rows[1]] === board[2][rows[2]],
  );
}

function drawBoard(symbol: MeltdownSymbol | undefined, line: Line | undefined, random: () => number): Board<MeltdownSymbol> {
  const draw = () => symbols[Math.floor(random() * symbols.length)];
  const reel = (): Reel<MeltdownSymbol> => [draw(), draw(), draw()];
  const place = (board: Board<MeltdownSymbol>) => {
    if (symbol && line) line.rows.forEach((row, column) => { board[column][row] = symbol; });
    return board;
  };
  for (let attempt = 0; attempt < 10; attempt++) {
    const board = place([reel(), reel(), reel()]);
    if (matchingLines(board).length === (line ? 1 : 0)) return board;
  }
  const [left, middle, right] = symbols.filter((candidate) => candidate !== symbol);
  return place([[left, left, left], [middle, middle, middle], [right, right, right]]);
}

/**
 * 残高の割合を賭ける1スピン。残高はマイナスにならず、勝ち配当の課税は呼び出し側が行う。
 * レバレッジは配当を伸ばすが、同じ倍率で当選確率が下がるので期待値は変わらない。
 */
export function spinMeltdown(balance: bigint, rate: BetRate, leverage: Leverage, random: () => number) {
  const stake = stakeFor(balance, rate);
  if (stake < minimumBet) return null;
  let roll = random() * 1_000_000_000;
  const symbol = symbols.find(({ odds, multiplier }) => (roll -= multiplier > 0 ? odds / leverage : odds) < 0);
  const lineIndex = symbol ? Math.floor(random() * fiveSlotLines.length) : null;
  const board = drawBoard(symbol, lineIndex === null ? undefined : fiveSlotLines[lineIndex], random);
  const remaining = balance - stake;
  const payout = stake * BigInt((symbol?.multiplier ?? 0) * leverage);
  const seized = symbol?.id === 'skull' ? remaining : symbol?.id === 'bill' ? remaining * 8n / 10n
    : symbol?.id === 'crash' ? remaining / 2n : 0n;
  const afterSeizure = remaining - seized;
  const wanted = payout > 0n ? 0n : stake * BigInt(marginRates[leverage]) / 100n;
  const margin = wanted > afterSeizure ? afterSeizure : wanted;
  const settled = afterSeizure - margin + payout;
  const liquidation = settled <= 0n;
  const miracle = liquidation && random() < miracleChance ? stake * 10_000n : 0n;

  return {
    board: board.map((reel) => reel.map(({ id }) => id)) as Board<MeltdownSymbolId>,
    symbol: symbol?.id ?? null, line: lineIndex, stake, payout, seized, margin, miracle, liquidation,
    gross: settled + miracle,
  };
}
