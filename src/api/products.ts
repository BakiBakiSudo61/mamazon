import { api } from './client';
import type { Product, Review, ProductsQuery } from '../types';

export const productsApi = {
  list: (query: ProductsQuery = {}) => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== '') params.set(k, String(v));
    });
    const qs = params.toString();
    return api.get<{ products: Product[]; total: number; stores?: { id: string; store_name: string; count: number }[] }>(
      `/products${qs ? `?${qs}` : ''}`
    );
  },

  get: (id: string) => api.get<Product>(`/products/${id}`),

  search: (q: string, query: ProductsQuery = {}) =>
    productsApi.list({ ...query, q }),

  related: (id: string) =>
    api.get<{ category: Product[]; store: Product[]; together: Product[] }>(`/products/${id}/related`),

  byIds: (ids: string[]) =>
    api.get<{ products: Product[] }>(`/products/by-ids?ids=${ids.map(encodeURIComponent).join(',')}`),

  getReviews: (id: string) => api.get<{ reviews: Review[] }>(`/products/${id}/reviews`),

  voteHelpful: (reviewId: string) => api.post<{ helpful: number; voted: boolean }>(`/reviews/${reviewId}/helpful`, {}),
  suggest: (q: string) =>
    api.get<{ products: Pick<Product, 'id' | 'name' | 'price' | 'images_json' | 'category'>[]; categories: { category: string; count: number }[] }>(`/products/search?q=${encodeURIComponent(q)}`),
  getReviewEligibility: (id: string) =>
    api.get<{ eligible: boolean; order_id: string | null; already_reviewed: boolean }>(`/products/${id}/review-eligibility`),

  postReview: (
    id: string,
    data: { rating: number; title?: string; body?: string; order_id: string }
  ) => api.post<Review>(`/products/${id}/reviews`, data),
};

export type DiscoverShelf = {
  key: string;
  kind: 'category' | 'store' | 'theme';
  title: string;
  category?: string;
  store?: { id: string; store_name: string; logo_url: string | null; brand_color: string | null };
  theme?: 'under1000' | 'topRated' | 'fresh' | 'featured';
  products: Product[];
};

/** ホームのおすすめ棚。seed が同じなら棚の並びは同じで、棚の中の商品は毎回ランダム */
export const discoverApi = {
  page: (page: number, seed: number) =>
    api.get<{ shelves: DiscoverShelf[]; next: number | null }>(`/products/discover?page=${page}&seed=${seed}`),
};
