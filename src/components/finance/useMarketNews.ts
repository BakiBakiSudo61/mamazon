import { useEffect, useState } from 'react';
import type { MarketStory } from '../../../shared/market';
import { api } from '../../api/client';

type Feed = { stories: MarketStory[]; unavailable: boolean; loading: boolean };

export function useMarketNews() {
  const [feed, setFeed] = useState<Feed>({ stories: [], unavailable: false, loading: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let next: ReturnType<typeof setTimeout>;
    async function fetchNews() {
      try {
        const { stories } = await api.get<{ stories: MarketStory[] }>('/finance/market/news');
        if (!cancelled) setFeed({ stories, unavailable: false, loading: false });
      } catch {
        if (!cancelled) setFeed((current) => ({ ...current, unavailable: true, loading: false }));
      } finally {
        if (!cancelled) next = setTimeout(fetchNews, 60_000);
      }
    }
    void fetchNews();
    return () => { cancelled = true; clearTimeout(next); };
  }, [attempt]);
  return { ...feed, retry: () => setAttempt((value) => value + 1) };
}
