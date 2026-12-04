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
  // 自分で押した操作のうち、まだ終わっていない数。自動機の進行確認（tick）は数えないので、
  // 自動機が動いている間も手削りのボタンは押せる
  const own = useRef(0);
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
      else {
        pending.push(action);
        if (action.type !== 'tick') {
          own.current++;
          setBusy(true);
        }
      }
      if (running.current) return;
      running.current = true;
      try {
        while (mounted.current && pending.length) {
          const next = pending.shift()!;
          const finished = () => {
            if (next.type !== 'tick' && --own.current <= 0) {
              own.current = 0;
              if (mounted.current) setBusy(false);
            }
          };
          const ticket = current.current.game.ticket;
          if (next.type === 'scratch' && (ticket?.serial !== next.serial || ticket.ready)) {
            finished();
            continue;
          }
          if (next.type === 'tick') lastTick.current = Date.now();
          const value = await scratchApi.act(current.current.revision, next);
          if (!mounted.current) break;
          if (value.revision >= current.current.revision) {
            value.skew = value.now ? value.now - Date.now() : 0;
            current.current = value;
            setAccount(value);
          }
          // 新しい状態を反映してからボタンを戻す（古い状態のまま二重に買えないように）
          finished();
          setError('');
        }
      } catch (e) {
        pending.length = 0;
        own.current = 0;
        if (mounted.current) setBusy(false);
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
      }
    },
    [refresh],
  );
  return { account, send, error, busy, reload, generation };
}
