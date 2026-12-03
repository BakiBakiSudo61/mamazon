export const marketHour = 60 * 60 * 1000;

export function marketChange(previous: number, current: number): number {
  return previous > 0 ? ((current - previous) / previous) * 100 : 0;
}

export interface MarketStory {
  id: string;
  type: 'brief' | 'company';
  publishedAt: number;
  headline: string;
  summary: string;
  body: string;
  asset: { id: string; name: string; price: number; change: number };
}
