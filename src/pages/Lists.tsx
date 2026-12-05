import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { listsApi } from '../api/lists';
import { productsApi } from '../api/products';
import { ProductCard } from '../components/product/ProductCard';
import { useListStore } from '../stores/listStore';
import { useUIStore } from '../stores/uiStore';
import type { Product } from '../types';
import styles from './Lists.module.css';

/** 欲しいものリスト・お気に入り・自分で作ったリストをまとめて見る */
export function Lists() {
  const { lists, status, ensure, reload, apply } = useListStore();
  const addToast = useUIStore((s) => s.addToast);
  const [params, setParams] = useSearchParams();
  const active = lists.find((l) => l.id === params.get('list')) ?? lists[0];
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const key = active ? active.product_ids.join(',') : '';
  const [loaded, setLoaded] = useState<{ key: string; products: Product[] }>();

  useEffect(() => { void ensure(); }, [ensure]);
  useEffect(() => {
    if (!key) return;
    let current = true;
    productsApi.byIds(key.split(',')).then(({ products }) => { if (current) setLoaded({ key, products }); }, () => {});
    return () => { current = false; };
  }, [key]);

  const select = (id: string) => { setEditing(false); setParams({ list: id }, { replace: true }); };
  const run = async (p: Promise<{ lists: typeof lists }>, ok: string) => {
    try { await apply(p); addToast({ type: 'success', message: ok }); return true; }
    catch (e) { addToast({ type: 'error', message: e instanceof Error ? e.message : '保存できませんでした。もう一度お試しください' }); return false; }
  };
  const nameOf = (e: FormEvent<HTMLFormElement>) => String(new FormData(e.currentTarget).get('name') ?? '').trim();

  if (status === 'error') {
    return <div className={styles.page}><div className={styles.empty} role="alert">リストを読み込めませんでした。<button type="button" onClick={() => reload()}>再読み込み</button></div></div>;
  }
  if (!active) return <div className={styles.page}><p role="status" className={styles.empty}>リストを読み込み中…</p></div>;

  const products = loaded?.key === key ? loaded.products : undefined;
  const removeItem = async (p: Product) => {
    try {
      await apply(listsApi.removeItem(active.id, p.id));
      addToast({
        type: 'info',
        message: `「${p.name}」を「${active.name}」から外しました`,
        action: { label: '元に戻す', onClick: () => { void apply(listsApi.addItem(active.id, p.id)).catch(() => {}); } },
      });
    } catch {
      addToast({ type: 'error', message: '外せませんでした。もう一度お試しください' });
    }
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>リスト</h1>
      <div className={styles.layout}>
        <nav className={styles.tabs} aria-label="リストの一覧">
          {lists.map((l) => (
            <button key={l.id} type="button" aria-current={l.id === active.id ? 'true' : undefined} onClick={() => select(l.id)}>
              <span>{l.name}</span><span className={styles.count}>{l.product_ids.length}</span>
            </button>
          ))}
          {creating ? (
            <form className={styles.inlineForm} onSubmit={async (e) => { e.preventDefault(); const name = nameOf(e); if (name && await run(listsApi.create(name), `リスト「${name}」を作りました`)) setCreating(false); }}>
              <label className={styles.srOnly} htmlFor="new-list">新しいリストの名前</label>
              <input id="new-list" name="name" maxLength={40} placeholder="例：誕生日に欲しいもの" autoFocus />
              <button type="submit">作成</button>
              <button type="button" aria-label="作成をやめる" onClick={() => setCreating(false)}><X size={16} aria-hidden="true" /></button>
            </form>
          ) : (
            <button type="button" className={styles.newBtn} onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" />新しいリスト</button>
          )}
        </nav>

        <section className={styles.content} aria-labelledby="list-name">
          <div className={styles.head}>
            {editing ? (
              <form className={styles.inlineForm} onSubmit={async (e) => { e.preventDefault(); const name = nameOf(e); if (name && await run(listsApi.rename(active.id, name), '名前を変えました')) setEditing(false); }}>
                <label className={styles.srOnly} htmlFor="rename-list">リストの名前</label>
                <input id="rename-list" name="name" maxLength={40} defaultValue={active.name} autoFocus />
                <button type="submit">保存</button>
                <button type="button" aria-label="名前の変更をやめる" onClick={() => setEditing(false)}><X size={16} aria-hidden="true" /></button>
              </form>
            ) : (
              <h2 id="list-name">{active.name}<span className={styles.sub}>{active.product_ids.length}点</span></h2>
            )}
            <div className={styles.headActions}>
              {!editing && <button type="button" onClick={() => setEditing(true)}><Pencil size={15} aria-hidden="true" />名前を変える</button>}
              <button
                type="button"
                className={styles.danger}
                onClick={async () => {
                  if (!window.confirm(`リスト「${active.name}」を削除しますか？ 入っている${active.product_ids.length}点の登録も消え、元に戻せません。`)) return;
                  if (await run(listsApi.remove(active.id), `リスト「${active.name}」を削除しました`)) setParams({}, { replace: true });
                }}
              >
                <Trash2 size={15} aria-hidden="true" />リストを削除
              </button>
            </div>
          </div>

          {active.product_ids.length === 0 ? (
            <div className={styles.empty}>
              <p>このリストにはまだ商品がありません。</p>
              <p>商品ページの「リストに追加」から入れられます。</p>
              <Link to="/home">商品を探す</Link>
            </div>
          ) : !products ? (
            <p role="status" className={styles.empty}>商品を読み込み中…</p>
          ) : (
            <ul className={styles.grid}>
              {products.map((p) => (
                <li key={p.id} className={styles.item}>
                  <ProductCard product={p} />
                  <button type="button" className={styles.remove} onClick={() => removeItem(p)}>このリストから外す</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
