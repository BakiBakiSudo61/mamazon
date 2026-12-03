import { create } from 'zustand';

interface UIState {
  sidebarOpen: boolean;
  toasts: Toast[];
  setSidebarOpen: (open: boolean) => void;
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
}

export interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
  /** トースト内のボタン（例：元に戻す）。押すとトーストも閉じる */
  action?: { label: string; onClick: () => void };
}

export const useUIStore = create<UIState>((set, get) => ({
  sidebarOpen: false,
  toasts: [],

  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  addToast: (toast) => {
    const id = crypto.randomUUID();
    set({ toasts: [...get().toasts, { ...toast, id }] });
    // 操作ボタン付きとエラーは、読み終える前に消えないよう手動で閉じるまで残す
    if (!toast.action && toast.type !== 'error') {
      setTimeout(() => get().removeToast(id), 5000);
    }
  },

  removeToast: (id) =>
    set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));
