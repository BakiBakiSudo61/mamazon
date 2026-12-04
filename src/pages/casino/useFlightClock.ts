import { useEffect, useState, type RefObject } from 'react';

export function useElapsed(active: boolean, started: number, clock: RefObject<{ server: number; local: number }>) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setTick(performance.now()), 65);
    return () => clearInterval(timer);
  }, [active]);
  return Math.max(0, clock.current.server - started + Math.max(0, tick - clock.current.local));
}
