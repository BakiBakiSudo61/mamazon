import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import type { SoloGame, Table } from '../../../shared/soloCasino';

export function useSoloTable(game: SoloGame) {
  const [table, setTable] = useState<Table | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [synced, setSynced] = useState(false);
  const clock = useRef({ server: 0, local: 0 });
  const version = useRef(0);
  const writing = useRef(false);
  const url = '/finance/solo/' + game;
  /** ヘッダーの残高表示を卓の残高に合わせる */
  const syncBalance = useCallback((balance: number) => {
    const { user, setUser } = useAuthStore.getState();
    if (user && Number(user.finance_balance) !== balance) setUser({ ...user, finance_balance: balance });
  }, []);
  const quiet = useRef(false);
  const accept = useCallback((next: Table, sequence: number) => {
    if (sequence !== version.current) return;
    clock.current = { server: next.serverTime, local: performance.now() };
    setTable(next);
    setSynced(true);
    if (!quiet.current) syncBalance(next.balance);
  }, [syncBalance]);
  const refresh = useCallback(async () => {
    if (writing.current) return;
    const sequence = ++version.current;
    try {
      const next = await api.get<Table>(url);
      if (sequence === version.current) setError('');
      accept(next, sequence);
    } catch (err) {
      if (sequence === version.current) {
        setSynced(false);
        setError(err instanceof Error ? err.message : '通信できませんでした。');
      }
    }
  }, [accept, url]);
  const invalidate = useCallback(() => { version.current++; }, []);
  useEffect(() => {
    const initial = window.setTimeout(refresh, 0);
    window.addEventListener('focus', refresh);
    return () => { clearTimeout(initial); invalidate(); window.removeEventListener('focus', refresh); };
  }, [invalidate, refresh]);
  const live = game === 'crash' && table?.round?.status === 'active';
  useEffect(() => {
    if (!live) return;
    let stopped = false;
    let timer: number;
    const poll = async () => {
      await refresh();
      if (!stopped) timer = window.setTimeout(poll, 650);
    };
    timer = window.setTimeout(poll, 650);
    return () => { stopped = true; clearTimeout(timer); };
  }, [live, refresh]);
  /**
   * 成功すると更新後の卓を返す（失敗・取り消しは null）。
   * holdBalance を付けると、演出が終わって syncBalance を呼ぶまでヘッダーの残高を動かさない。
   */
  const act = async (body: Record<string, unknown>, { holdBalance = false } = {}): Promise<Table | null> => {
    if (writing.current || !synced) return null;
    writing.current = true;
    quiet.current = holdBalance;
    setBusy(true);
    setError('');
    const sequence = ++version.current;
    try {
      const next = await api.post<Table>(url, body);
      accept(next, sequence);
      return next;
    } catch (err) {
      if (sequence !== version.current) return null;
      writing.current = false;
      await refresh();
      if (sequence + 1 === version.current) setError(err instanceof Error ? err.message : '通信できませんでした。');
      return null;
    } finally {
      writing.current = false;
      quiet.current = false;
      setBusy(false);
    }
  };
  return { table, clock, busy, locked: busy || !synced, error, refresh, act, syncBalance };
}
