import { slotLines } from '../../../../shared/slots';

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
const normal: Mode = { name: 'NORMAL', streak: 0 };
const initialSession = { credits: initialCredits, mode: normal };

const weights = {
  NORMAL: [3, 5, 9, 11, 14, 22, 36],
  INTRUSION: [4, 6, 11, 12, 14, 22, 31],
  OVERCLOCK: [10, 12, 12, 13, 15, 17, 21],
  'ROOT ACCESS': [20, 18, 13, 12, 11, 13, 13],
} satisfies Record<Mode['name'], number[]>;

export type Session = { credits: bigint; mode: Mode };

export function loadSession(key: string): Session {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (saved && typeof saved.credits === 'string' && /^[1-9]\d*$/.test(saved.credits)) {
      const mode = saved.mode;
      switch (mode?.name) {
        case 'NORMAL':
          if (!Number.isInteger(mode.streak) || mode.streak < 0 || mode.streak > 2) break;
          return { credits: BigInt(saved.credits), mode };
        case 'INTRUSION':
          if (!Number.isInteger(mode.turns) || mode.turns < 1 || mode.turns > 10 ||
              !Number.isInteger(mode.progress) || mode.progress < 0 || mode.progress >= 100 ||
              !Number.isInteger(mode.played) || mode.played < 0 || mode.played + mode.turns > 10) break;
          return { credits: BigInt(saved.credits), mode };
        case 'OVERCLOCK':
          if (!Number.isSafeInteger(mode.chain) || mode.chain < 1) break;
          return { credits: BigInt(saved.credits), mode };
        case 'ROOT ACCESS':
          if (!Number.isInteger(mode.turns) || mode.turns < 1 || mode.turns > 4) break;
          return { credits: BigInt(saved.credits), mode };
      }
    }
  } catch { /* Play can continue if storage is unavailable. */ }
  return initialSession;
}

export function saveSession(key: string, session: Session) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ credits: session.credits.toString(), mode: session.mode }));
  } catch { /* Play can continue if storage is unavailable. */ }
}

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
export function spin(session: Session, bet: bigint, random = Math.random) {
  if (bet < 1n || bet > session.credits) return null;
  const draw = () => {
    let roll = random() * 100;
    return symbols.find((_, index) => (roll -= weights[session.mode.name][index]) < 0) ?? symbols[6];
  };
  const reel = (): Reel => [draw(), draw(), draw()];
  const board: Board = [reel(), reel(), reel()];
  const wins = scoreBoard(board);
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
    refilled: balance === 0n,
    next: { credits: balance || initialCredits, mode } satisfies Session,
  } as const;
}

export type SpinResult = NonNullable<ReturnType<typeof spin>>;
