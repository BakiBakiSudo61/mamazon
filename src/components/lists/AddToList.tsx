import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Check, ChevronDown, Heart, ListPlus, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { listsApi } from '../../api/lists';
import { useAuthStore } from '../../stores/authStore';
import { useListStore } from '../../stores/listStore';
import { useUIStore } from '../../stores/uiStore';
import styles from './AddToList.module.css';

/** 商品をリストに入れる・外すボタン。押すとリストの一覧が開く */
export function AddToList({ productId, className }: { productId: string; className?: string }) {
  const user = useAuthStore((s) => s.user);
  const { lists, status, ensure, apply } = useListStore();
  const addToast = useUIStore((s) => s.addToast);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [creating, setCreating] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => { if (user) void ensure(); }, [user, ensure]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const inLists = lists.filter((l) => l.product_ids.includes(productId));
  const toggleOpen = () => {
    if (!user) { addToast({ type: 'info', message: 'リストを使うにはログインが必要です' }); return; }
    setOpen((v) => !v);
  };
  const toggle = async (listId: string, name: string, has: boolean) => {
    setBusy(listId);
    try {
      await apply(has ? listsApi.removeItem(listId, productId) : listsApi.addItem(listId, productId));
      addToast({ type: has ? 'info' : 'success', message: has ? `「${name}」から外しました` : `「${name}」に追加しました` });
    } catch (e) {
      addToast({ type: 'error', message: e instanceof Error ? e.message : 'リストを更新できませんでした' });
    } finally {
      setBusy(undefined);
    }
  };
  const createList = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    if (!name) return;
    setBusy('new');
    try {
      await apply(listsApi.create(name));
      const created = useListStore.getState().lists.find((l) => l.name === name && !l.product_ids.length);
      if (created) await apply(listsApi.addItem(created.id, productId));
      addToast({ type: 'success', message: `リスト「${name}」を作って追加しました` });
      setCreating(false);
    } catch (err) {
      addToast({ type: 'error', message: err instanceof Error ? err.message : 'リストを作れませんでした' });
    } finally {
      setBusy(undefined);
    }
  };

  const label = inLists.length ? `${inLists.length === 1 ? inLists[0].name : `${inLists.length}つのリスト`}に追加済み` : 'リストに追加';
  return (
    <div ref={root} className={`${styles.root} ${className ?? ''}`}>
      <button type="button" className={styles.trigger} aria-expanded={open} aria-controls={panelId} onClick={toggleOpen} data-saved={inLists.length > 0}>
        {inLists.length ? <Heart size={15} fill="currentColor" aria-hidden="true" /> : <ListPlus size={15} aria-hidden="true" />}
        <span>{label}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className={styles.panel} role="group" aria-label="追加するリスト">
          {status !== 'ready' && <p className={styles.note} role="status">{status === 'error' ? 'リストを読み込めませんでした。' : '読み込み中…'}</p>}
          {lists.map((l) => {
            const has = l.product_ids.includes(productId);
            return (
              <button key={l.id} type="button" className={styles.option} aria-pressed={has} disabled={busy === l.id} onClick={() => toggle(l.id, l.name, has)}>
                <span className={styles.box} aria-hidden="true">{has && <Check size={14} />}</span>
                <span className={styles.name}>{l.name}</span>
                <span className={styles.count}>{l.product_ids.length}</span>
              </button>
            );
          })}
          {creating ? (
            <form className={styles.newForm} onSubmit={createList}>
              <label className={styles.srOnly} htmlFor={`${panelId}-name`}>新しいリストの名前</label>
              <input id={`${panelId}-name`} name="name" maxLength={40} placeholder="例：誕生日に欲しいもの" autoFocus />
              <button type="submit" disabled={busy === 'new'}>作成</button>
            </form>
          ) : (
            <button type="button" className={styles.option} onClick={() => setCreating(true)}>
              <Plus size={15} aria-hidden="true" /><span className={styles.name}>新しいリストを作る</span>
            </button>
          )}
          <Link to="/lists" className={styles.manage}>リストを見る</Link>
        </div>
      )}
    </div>
  );
}
