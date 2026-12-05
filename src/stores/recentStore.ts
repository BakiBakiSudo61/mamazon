import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const MAX = 20;

interface RecentState {
  /** 最近開いた商品のID（新しい順） */
  ids: string[];
  record: (id: string) => void;
  clear: () => void;
}

/** 最近チェックした商品。この端末のブラウザにだけ保存する */
export const useRecentStore = create<RecentState>()(
  persist(
    (set) => ({
      ids: [],
      record: (id) => set((s) => ({ ids: [id, ...s.ids.filter((x) => x !== id)].slice(0, MAX) })),
      clear: () => set({ ids: [] }),
    }),
    { name: 'mamazon-recent' },
  ),
);
