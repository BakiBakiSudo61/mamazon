import { useCallback, useEffect, useRef, useState } from 'react';
import { scratchApi } from '../../../api/scratch';
import type {
  ScratchAccount,
  ScratchAction,
} from '../../../../shared/scratch/actions';

// Serialize commands. Pointer movement only needs the latest cumulative mask.
export function useScratchAccount() {
  const [account, setAccount] = useState<ScratchAccount | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [generation, setGeneration] = useState(0);
  const lastTick = useRef(0);
  const current = useRef<ScratchAccount | null>(null);
  const queue = useRef<ScratchAction[]>([]);
  const running = useRef(false);
  const mounted = useRef(false);
  const refresh = useCallback(async () => {
    const value = await scratchApi.get();
    if (
      mounted.current &&
      (!current.current || value.revision >= current.current.revision)
    ) {
      value.skew = value.now ? value.now - Date.now() : 0;
      current.current = value;
      setAccount(value);
    }
  }, []);
  const reload = useCallback(() => {
    void refresh()
      .then(() => {
        if (mounted.current) setError('');
      })
      .catch((e) => {
        if (mounted.current) setError(e.message);
      });
  }, [refresh]);
  useEffect(() => {
    mounted.current = true;
    reload();
    window.addEventListener('focus', reload);
    return () => {
      mounted.current = false;
      queue.current = [];
      window.removeEventListener('focus', reload);
    };
  }, [reload]);
  const send = useCallback(
    async (action: ScratchAction) => {
      if (!current.current) return;
      const pending = queue.current;
      const last = pending.at(-1);
      if (
        action.type === 'scratch' &&
        last?.type === 'scratch' &&
        action.serial === last.serial
      )
        last.mask = action.mask;
      else if (action.type === 'tick' && (running.current || Date.now() - lastTick.current < 800)) return;
      else pending.push(action);
      if (running.current) return;
      running.current = true;
      setBusy(true);
      try {
        while (mounted.current && pending.length) {
          const next = pending.shift()!;
          const ticket = current.current.game.ticket;
          if (next.type === 'scratch' && (ticket?.serial !== next.serial || ticket.ready)) continue;
          if (next.type === 'tick') lastTick.current = Date.now();
          const value = await scratchApi.act(current.current.revision, next);
          if (!mounted.current) break;
          if (value.revision >= current.current.revision) {
            value.skew = value.now ? value.now - Date.now() : 0;
            current.current = value;
            setAccount(value);
          }
          setError('');
        }
      } catch (e) {
        pending.length = 0;
        if (mounted.current) {
          setError(e instanceof Error ? e.message : '更新できませんでした');
          try {
            await refresh();
          } catch {
            current.current = null;
            setAccount(null);
          }
          setGeneration((n) => n + 1);
        }
      } finally {
        running.current = false;
        if (mounted.current) setBusy(false);
      }
    },
    [refresh],
  );
  return { account, send, error, busy, reload, generation };
}
