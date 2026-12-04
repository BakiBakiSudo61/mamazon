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
  const accept = useCallback((next: Table, sequence: number) => {
    if (sequence !== version.current) return;
    clock.current = { server: next.serverTime, local: performance.now() };
    setTable(next);
    setSynced(true);
    const { user, setUser } = useAuthStore.getState();
    if (user && Number(user.finance_balance) !== next.balance) setUser({ ...user, finance_balance: next.balance });
  }, []);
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
  const act = async (body: Record<string, unknown>) => {
    if (writing.current || !synced) return false;
    writing.current = true;
    setBusy(true);
    setError('');
    const sequence = ++version.current;
    try {
      accept(await api.post<Table>(url, body), sequence);
      return true;
    } catch (err) {
      if (sequence !== version.current) return false;
      writing.current = false;
      await refresh();
      if (sequence + 1 === version.current) setError(err instanceof Error ? err.message : '通信できませんでした。');
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  return { table, clock, busy, locked: busy || !synced, error, refresh, act };
}
