import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SavedState {
  /** あとで買う商品（新しい順）。この端末のブラウザにだけ保存する */
  items: { id: string; quantity: number }[];
  save: (id: string, quantity: number) => void;
  remove: (id: string) => void;
}

export const useSavedStore = create<SavedState>()(
  persist(
    (set) => ({
      items: [],
      save: (id, quantity) => set((s) => ({ items: [{ id, quantity }, ...s.items.filter((i) => i.id !== id)].slice(0, 50) })),
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
    }),
    { name: 'mamazon-saved-for-later' },
  ),
);
