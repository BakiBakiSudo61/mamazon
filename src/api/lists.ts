import { api } from './client';

export type ProductList = { id: string; name: string; created_at: string; product_ids: string[] };
type Res = { lists: ProductList[] };

export const listsApi = {
  all: () => api.get<Res>('/lists'),
  create: (name: string) => api.post<Res>('/lists', { name }),
  rename: (id: string, name: string) => api.patch<Res>(`/lists/${id}`, { name }),
  remove: (id: string) => api.delete<Res>(`/lists/${id}`),
  addItem: (id: string, productId: string) => api.post<Res>(`/lists/${id}/items`, { product_id: productId }),
  removeItem: (id: string, productId: string) => api.delete<Res>(`/lists/${id}/items/${encodeURIComponent(productId)}`),
  importLocal: (lists: { name: string; product_ids: string[] }[]) => api.post<Res>('/lists/import', { lists }),
};
