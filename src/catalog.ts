export const categories = ['電子機器', '衣類', '本', 'スポーツ', 'おもちゃ', 'インテリア', '食品', 'その他'] as const;

export const catalogSorts = [
  { value: 'newest', label: '新着順' },
  { value: 'rating', label: '評価が高い順' },
  { value: 'price_asc', label: '価格が安い順' },
  { value: 'price_desc', label: '価格が高い順' },
] as const;

export function catalogPath(filters: { q?: string; c?: string; sort?: string; page?: number } = {}) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.c) params.set('c', filters.c);
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort);
  if (filters.page && filters.page > 1) params.set('page', String(filters.page));
  return params.size ? `/search?${params}` : '/search';
}
