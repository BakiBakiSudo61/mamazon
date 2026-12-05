export const categories = ['電子機器', '衣類', '本', 'スポーツ', 'おもちゃ', 'インテリア', '食品', 'その他'] as const;

export const catalogSorts = [
  { value: 'newest', label: '新着順' },
  { value: 'rating', label: '評価が高い順' },
  { value: 'price_asc', label: '価格が安い順' },
  { value: 'price_desc', label: '価格が高い順' },
] as const;

export const conditionLabels: Record<string, string> = { new: '新品', like_new: '新品同様', good: '良い', fair: '普通', vintage: 'ビンテージ', junk: '古い（ジャンク）' };

/** 一覧の条件。URL のクエリにそのまま対応する */
export type CatalogFilters = {
  q?: string;
  c?: string;
  sort?: string;
  page?: number;
  min?: string;
  max?: string;
  /** 評価の下限（4 なら★4以上） */
  r?: string;
  /** 商品の状態（カンマ区切り） */
  cond?: string;
  stock?: string;
  store?: string;
};

export function catalogPath(filters: CatalogFilters = {}) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.c) params.set('c', filters.c);
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort);
  for (const key of ['min', 'max', 'r', 'cond', 'stock', 'store'] as const) if (filters[key]) params.set(key, filters[key]!);
  if (filters.page && filters.page > 1) params.set('page', String(filters.page));
  return params.size ? `/search?${params}` : '/search';
}
