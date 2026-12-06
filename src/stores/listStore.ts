import { create } from 'zustand';
import { listsApi, type ProductList } from '../api/lists';
import { useAuthStore } from './authStore';

/** 以前は端末に保存していたリスト。初回の読み込みでサーバーへ移す */
const legacy = [
  { key: 'mamazon-wishlist', name: '欲しいものリスト' },
  { key: 'mamazon-favorite', name: 'お気に入り' },
];

function readLegacy() {
  return legacy.flatMap(({ key, name }) => {
    try {
      const raw = localStorage.getItem(key);
      const items: { id?: string }[] = raw ? JSON.parse(raw)?.state?.items ?? [] : [];
      const ids = items.map((i) => i.id).filter((x): x is string => typeof x === 'string');
      return ids.length ? [{ name, product_ids: ids }] : [];
    } catch {
      return [];
    }
  });
}

interface ListState {
  lists: ProductList[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** まだ読み込んでいなければ読み込む */
  ensure: () => Promise<void>;
  reload: () => Promise<void>;
  apply: (p: Promise<{ lists: ProductList[] }>) => Promise<void>;
  reset: () => void;
}

export const useListStore = create<ListState>((set, get) => ({
  lists: [],
  status: 'idle',
  ensure: async () => {
    if (get().status === 'idle' || get().status === 'error') await get().reload();
  },
  reload: async () => {
    set({ status: 'loading' });
    try {
      let { lists } = await listsApi.all();
      const old = readLegacy();
      if (old.length) {
        ({ lists } = await listsApi.importLocal(old));
        legacy.forEach(({ key }) => localStorage.removeItem(key));
      }
      set({ lists, status: 'ready' });
    } catch {
      set({ status: 'error' });
    }
  },
  /** 変更のAPIを呼び、返ってきた最新のリストで置き換える。失敗したら呼び出し側へ投げる */
  apply: async (p) => {
    const { lists } = await p;
    set({ lists, status: 'ready' });
  },
  reset: () => set({ lists: [], status: 'idle' }),
}));

// ログアウトや別のアカウントでのログインでは、前の人のリストを残さない
useAuthStore.subscribe((s, prev) => {
  if (s.user?.id !== prev.user?.id) useListStore.getState().reset();
});
