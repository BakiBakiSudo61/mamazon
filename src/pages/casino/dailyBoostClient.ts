import { useEffect, useState } from 'react';
import type { BoostGame } from '../../../shared/dailyBoost';

/** 対象ゲームのページ */
export const boostPaths: Record<BoostGame, string> = {
  highlow: '/finance/casino/highlow',
  slots: '/finance/casino/slots',
  roulette: '/finance/casino/roulette',
  blackjack: '/finance/casino/blackjack',
  crash: '/finance/casino/crash',
  mines: '/finance/casino/mines',
  'sic-bo': '/finance/casino/sic-bo',
};

/** 1分ごとに時刻を進める（日付が変わったら対象も切り替わる） */
export function useBoostClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

