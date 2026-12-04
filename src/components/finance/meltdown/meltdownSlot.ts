import { fiveSlotLines } from '../../../../shared/slots';

export const meltdownId = 'all-in-meltdown';
export const meltdownName = 'ALL-IN MELTDOWN';
export const minimumBet = 1_000_000_000n;
export const startingBalance = 10_000_000_000n;
export const dishPay = 1000n;
export const dishesToRefinance = 10;
export const betRates = [10, 50, 100] as const;
export const leverages = [1, 10, 100, 1000] as const;

export const symbols = [
  { id: 'god', label: '億り人 777', odds: 100, multiplier: 1000, rule: '×1,000' },
  { id: 'bull', label: '暴騰チャート', odds: 4800, multiplier: 50, rule: '×50' },
  { id: 'cash', label: '札束', odds: 45_000, multiplier: 5, rule: '×5' },
  { id: 'dice', label: '赤サイコロ', odds: 120_000, multiplier: 2, rule: '×2' },
  { id: 'crash', label: '大暴落', odds: 105_000, multiplier: 0, rule: '残高の50%を没収' },
  { id: 'bill', label: '追証通知', odds: 58_000, multiplier: 0, rule: '残高の80%を没収' },
  { id: 'skull', label: '破産ドクロ', odds: 16_000, multiplier: 0, rule: '残高を全額没収' },
] as const;

export type MeltdownSymbol = typeof symbols[number];
export type BetRate = typeof betRates[number];
export type Leverage = typeof leverages[number];
type Line = typeof fiveSlotLines[number];
type Reel = [MeltdownSymbol, MeltdownSymbol, MeltdownSymbol];
type Board = [Reel, Reel, Reel];

export const marginRates: Record<Leverage, number> = { 1: 0, 10: 10, 100: 30, 1000: 100 };
export const yen = (value: bigint) => `${value < 0n ? '−' : ''}¥${(value < 0n ? -value : value).toLocaleString('ja-JP')}`;

export interface MeltdownSession {
  balance: bigint;
  startedAt: number | null;
  endedAt: number | null;
  lost: bigint;
  maxDebt: bigint;
}

export function freshSession(bonus = 0n): MeltdownSession {
  return { balance: startingBalance + bonus, startedAt: null, endedAt: null, lost: 0n, maxDebt: 0n };
}

export function loadMeltdown(key: string): MeltdownSession {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    const validTime = (value: unknown) => value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
    const integer = (value: unknown, signed = false): value is string =>
      typeof value === 'string' && (signed ? /^-?\d+$/ : /^\d+$/).test(value);
    if (data && integer(data.balance, true) && integer(data.lost) && integer(data.maxDebt)
      && validTime(data.startedAt) && validTime(data.endedAt)) {
      return {
        balance: BigInt(data.balance), startedAt: data.startedAt, endedAt: data.endedAt,
        lost: BigInt(data.lost), maxDebt: BigInt(data.maxDebt),
      };
    }
  } catch { /* Play remains available without browser storage. */ }
  return freshSession();
}

export function saveMeltdown(key: string, session: MeltdownSession) {
  try {
    sessionStorage.setItem(key, JSON.stringify({
      ...session, balance: session.balance.toString(), lost: session.lost.toString(), maxDebt: session.maxDebt.toString(),
    }));
  } catch { /* Play remains available without browser storage. */ }
}

export const stakeFor = (balance: bigint, rate: BetRate) => balance > 0n ? balance * BigInt(rate) / 100n : 0n;

function matchingLines(board: Board) {
  return fiveSlotLines.filter(({ rows }) =>
    board[0][rows[0]] === board[1][rows[1]] && board[1][rows[1]] === board[2][rows[2]],
  );
}

function drawBoard(symbol: MeltdownSymbol | undefined, line: Line | undefined, random: () => number): Board {
  const draw = () => symbols[Math.floor(random() * symbols.length)];
  const reel = (): Reel => [draw(), draw(), draw()];
  const place = (board: Board) => {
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

export function spinMeltdown(session: MeltdownSession, rate: BetRate, leverage: Leverage, now: number, random = Math.random) {
  const stake = stakeFor(session.balance, rate);
  if (stake < minimumBet) return null;
  let roll = random() * 1_000_000;
  const symbol = symbols.find(({ odds }) => (roll -= odds) < 0);
  const line = symbol ? fiveSlotLines[Math.floor(random() * fiveSlotLines.length)] : undefined;
  const board = drawBoard(symbol, line, random);
  const remaining = session.balance - stake;
  const payout = stake * BigInt((symbol?.multiplier ?? 0) * leverage);
  const seized = symbol?.id === 'skull' ? remaining : symbol?.id === 'bill' ? remaining * 8n / 10n
    : symbol?.id === 'crash' ? remaining / 2n : 0n;
  const margin = payout > 0n ? 0n : stake * BigInt(marginRates[leverage]) / 100n;
  const settled = remaining + payout - seized - margin;
  const liquidation = settled <= 0n;
  const miracle = liquidation && random() < .0002 ? stake * 10_000n : 0n;
  const balance = settled + miracle;
  const loss = session.balance > settled ? session.balance - settled : 0n;
  const startedAt = session.startedAt ?? now;

  return {
    board, symbol, line, stake, rate, leverage, payout, seized, margin, liquidation, miracle,
    next: {
      balance, startedAt, endedAt: balance <= 0n ? now : null,
      lost: session.lost + loss, maxDebt: -settled > session.maxDebt ? -settled : session.maxDebt,
    } satisfies MeltdownSession,
  };
}

export type MeltdownSpin = NonNullable<ReturnType<typeof spinMeltdown>>;
