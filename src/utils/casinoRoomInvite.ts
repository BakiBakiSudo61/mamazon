import { antiFairplayPokerPath, diceDuelPath, onlineBlackjackPath, roomCodePattern } from '../../shared/casinoRooms';

const inviteKey = 'mamazon.casinoRoomInvite';
const legacyInviteKey = 'mamazon.onlineBlackjackInvite';

function invitePath(from?: { pathname?: string; search?: string }): string | null {
  if (from?.pathname !== onlineBlackjackPath && from?.pathname !== diceDuelPath && from?.pathname !== antiFairplayPokerPath) return null;
  const code = new URLSearchParams(from.search).get('room')?.toUpperCase();
  return code && roomCodePattern.test(code) ? from.pathname + '?room=' + code : null;
}

export function saveCasinoRoomInvite(from?: { pathname?: string; search?: string }) {
  try {
    sessionStorage.removeItem(inviteKey);
    sessionStorage.removeItem(legacyInviteKey);
    const path = invitePath(from);
    if (path) sessionStorage.setItem(inviteKey, path);
  } catch {
    // Storage may be unavailable in private or restricted browsing.
  }
}

export function takeCasinoRoomInvite(): string | null {
  try {
    const value = sessionStorage.getItem(inviteKey);
    const legacy = sessionStorage.getItem(legacyInviteKey);
    sessionStorage.removeItem(inviteKey);
    sessionStorage.removeItem(legacyInviteKey);
    if (!value) return legacy && roomCodePattern.test(legacy) ? onlineBlackjackPath + '?room=' + legacy : null;
    const [pathname, search] = value.split('?');
    return invitePath({ pathname, search });
  } catch {
    return null;
  }
}
