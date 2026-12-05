import { useEffect, useRef } from 'react';
import type { Round, Table } from '../../../shared/soloCasino';

/**
 * ラウンドが決着した瞬間に一度だけ handler を呼ぶ。
 * 開いた時点で決着済みのラウンドや、再読み込みで同じ結果が届いたときは呼ばない。
 */
export function useSettled(table: Table | null, handler: (round: Round) => void) {
  const seen = useRef<string | null>(null);
  const latest = useRef(handler);
  useEffect(() => { latest.current = handler; });
  const round = table?.round;
  const key = table ? (round ? round.id + ':' + round.status : 'none') : null;
  useEffect(() => {
    if (key === null) return;
    const first = seen.current === null;
    if (seen.current === key) return;
    seen.current = key;
    if (!first && round && round.status !== 'active') latest.current(round);
  }, [key, round]);
}
