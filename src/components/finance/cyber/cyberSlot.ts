import { normal, type Session } from '../../../../shared/cyberSlot';

const initialSession: Session = { credits: 1000n, mode: normal };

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
