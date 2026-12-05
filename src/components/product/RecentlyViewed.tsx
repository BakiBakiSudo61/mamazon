import { useEffect, useState, type CSSProperties } from 'react';
import { History } from 'lucide-react';
import { productsApi } from '../../api/products';
import { useRecentStore } from '../../stores/recentStore';
import type { Product } from '../../types';
import { ProductShelf, ShelfMark } from './ProductShelf';
import styles from './ProductShelf.module.css';

const tone = { '--tone-bg': '#eef0e8', '--tone-accent': '#506158', '--tone-ink': '#192c24', '--tone-on-accent': '#fff' } as CSSProperties;

/** 最近チェックした商品の棚。exclude の商品（今見ている商品など）は出さない */
export function RecentlyViewed({ exclude, title = '最近チェックした商品' }: { exclude?: string; title?: string }) {
  const ids = useRecentStore((s) => s.ids);
  const clear = useRecentStore((s) => s.clear);
  const wanted = ids.filter((id) => id !== exclude);
  const key = wanted.join(',');
  const [loaded, setLoaded] = useState<{ key: string; products: Product[] }>();

  useEffect(() => {
    if (!key) return;
    let current = true;
    productsApi.byIds(key.split(',')).then(
      ({ products }) => { if (current) setLoaded({ key, products }); },
      () => { if (current) setLoaded({ key, products: [] }); },
    );
    return () => { current = false; };
  }, [key]);

  // 読み込み直しの間は前の結果を出し続け、並びだけ新しい順に合わせる
  const products = key && loaded ? wanted.map((id) => loaded.products.find((p) => p.id === id)).filter((p): p is Product => !!p) : [];
  if (!products.length) return null;
  return (
    <ProductShelf
      id="recent"
      title={title}
      tone={tone}
      badge={<ShelfMark icon={History} />}
      products={products}
      action={<button type="button" className={styles.link} onClick={clear}>履歴を消す</button>}
    />
  );
}
