import { slotLines } from './slots';

export const cyberOverrideId = 'cyber-override';
export const cyberOverrideName = 'CYBER OVERRIDE';

export const symbols = [
  { id: 'root-7', label: 'ROOT 7', multiplier: 100 },
  { id: 'core-ai', label: 'CORE AI', multiplier: 50 },
  { id: 'root-key', label: 'ROOT KEY', multiplier: 20 },
  { id: 'zero-day', label: 'ZERO-DAY', multiplier: 15 },
  { id: 'firewall', label: 'FIREWALL', multiplier: 10 },
  { id: 'cpu', label: 'CPU', multiplier: 5 },
  { id: 'packet', label: 'PACKET', multiplier: 3 },
] as const;

type Symbol = typeof symbols[number];
type Reel = [Symbol, Symbol, Symbol];
type Board = [Reel, Reel, Reel];
export type Mode =
  | { name: 'NORMAL'; streak: number }
  | { name: 'INTRUSION'; turns: number; progress: number; played: number }
  | { name: 'OVERCLOCK'; chain: number }
  | { name: 'ROOT ACCESS'; turns: number };

export const lines = [
  { id: 'top', label: '上段', rows: [0, 0, 0] },
  slotLines[0],
  { id: 'bottom', label: '下段', rows: [2, 2, 2] },
  slotLines[1],
  slotLines[2],
] as const;

const initialCredits = 1000n;
export const normal: Mode = { name: 'NORMAL', streak: 0 };
export const cyberCreditRate = 1_000_000n;

const weights = {
  NORMAL: [3, 5, 9, 11, 14, 22, 36],
  INTRUSION: [4, 6, 11, 12, 14, 22, 31],
  OVERCLOCK: [10, 12, 12, 13, 15, 17, 21],
  'ROOT ACCESS': [20, 18, 13, 12, 11, 13, 13],
} satisfies Record<Mode['name'], number[]>;

export type Session = { credits: bigint; mode: Mode };

export function scoreBoard(board: Board) {
  return lines.flatMap((line) => {
    const [left, middle, right] = line.rows.map((row, column) => board[column][row]);
    return left.id === middle.id && left.id === right.id ? [{ ...line, symbol: left }] : [];
  });
}

function advanceMode(mode: Mode, multiplier: number, freeze: boolean, random: () => number): Mode {
  if (freeze) return { name: 'ROOT ACCESS', turns: 4 };
  switch (mode.name) {
    case 'ROOT ACCESS':
      return mode.turns > 1 ? { ...mode, turns: mode.turns - 1 }
        : multiplier >= 50 ? { name: 'OVERCLOCK', chain: 1 } : normal;
    case 'OVERCLOCK':
      return (multiplier >= 50 || random() < .8) ? { ...mode, chain: mode.chain + 1 } : normal;
    case 'INTRUSION': {
      const progress = mode.progress + 12 + Math.floor(random() * 13) + (multiplier ? 10 : 0);
      const played = mode.played + 1;
      if (multiplier >= 50 || (played >= 5 && progress >= 100)) return { name: 'OVERCLOCK', chain: 1 };
      return mode.turns > 1 ? { ...mode, turns: mode.turns - 1, played, progress: Math.min(99, progress) } : normal;
    }
    case 'NORMAL': {
      if (multiplier >= 50) return { name: 'OVERCLOCK', chain: 1 };
      const streak = multiplier ? mode.streak + 1 : 0;
      if (multiplier >= 15 || streak >= 3) {
        return { name: 'INTRUSION', turns: 5 + Math.floor(random() * 6), progress: 0, played: 0 };
      }
      return { name: 'NORMAL', streak };
    }
  }
}

/** Settle the credits and all game events together when SPIN is pressed. */
// Keep every exchange-play mode below break-even at its published paytable.
const paidWinScale: Record<Mode['name'], number> = {
  NORMAL: .72, INTRUSION: .78, OVERCLOCK: .53, 'ROOT ACCESS': .16,
};

export function spin(session: Session, bet: bigint, random = Math.random, paid = false) {
  if (bet < 1n || bet > session.credits) return null;
  const draw = () => {
    let roll = random() * 100;
    return symbols.find((_, index) => (roll -= weights[session.mode.name][index]) < 0) ?? symbols[6];
  };
  const reel = (): Reel => [draw(), draw(), draw()];
  let board: Board = [reel(), reel(), reel()];
  let wins = scoreBoard(board);
  if (paid && wins.length > 0 && random() >= paidWinScale[session.mode.name]) {
    do {
      board = [reel(), reel(), reel()];
      wins = scoreBoard(board);
    } while (wins.length > 0);
  }
  const multiplier = Math.max(0, ...wins.map((win) => win.symbol.multiplier));
  const freeze = session.mode.name !== 'ROOT ACCESS' && random() < .004;
  const mode = advanceMode(session.mode, multiplier, freeze, random);
  const payout = bet * BigInt(multiplier);
  const balance = session.credits - bet + payout;
  const alert = !freeze && multiplier >= 15 && random() < .55;
  const reach = freeze ? null : wins.some((win) => win.symbol.id === 'zero-day') ? 'bug'
    : multiplier >= 20 && random() < .6 ? 'decrypt' : null;

  return {
    board, wins, multiplier, payout, bet, freeze, alert, reach,
    refilled: !paid && balance === 0n,
    next: { credits: !paid && balance === 0n ? initialCredits : balance, mode } satisfies Session,
  } as const;
}

export type SpinResult = NonNullable<ReturnType<typeof spin>>;

export type CyberWallet = { credits: string; financeBalance: string; mode: Mode };
export type CyberAction = { kind: 'deposit' | 'withdraw' | 'spin'; amount: string };
export type CyberSpinWire = Omit<SpinResult, 'next' | 'bet' | 'payout'> & { bet: string; payout: string };
export type CyberReceipt = { wallet: CyberWallet; spin?: CyberSpinWire };
