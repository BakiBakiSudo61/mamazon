import { useEffect, useState } from 'react';
import { ArrowRight, Store } from 'lucide-react';
import { Link } from 'react-router-dom';
import { productsApi } from '../api/products';
import { catalogPath, categories } from '../catalog';
import { toneOf, toneVars } from '../catalogTheme';
import { ProductCard } from '../components/product/ProductCard';
import { DiscoverFeed } from '../components/product/DiscoverFeed';
import { RecentlyViewed } from '../components/product/RecentlyViewed';
import type { Product } from '../types';
import hero from './ShopHero.module.css';
import styles from './Home.module.css';

const shelves = [
  { sort: 'newest', label: '新着' },
  { sort: 'rating', label: '高評価' },
  { sort: 'recent_bought', label: '最近の購入' },
] as const;

type Shelf = (typeof shelves)[number]['sort'];
type ShelfResult = { key: string; products?: Product[] };

export function Home() {
  const [shelf, setShelf] = useState<Shelf>('newest');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ShelfResult>();
  const key = `${shelf}:${attempt}`;
  const products = result?.key === key ? result.products : undefined;
  const failed = result?.key === key && !result.products;
  const loading = result?.key !== key;

  useEffect(() => {
    let current = true;
    productsApi.list({ sort: shelf, limit: 8 }).then(
      ({ products }) => { if (current) setResult({ key, products }); },
      () => { if (current) setResult({ key }); },
    );
    return () => { current = false; };
  }, [shelf, key]);

  return (
    <div className={styles.page}>
      <section className={`${hero.panel} ${hero.compact}`} aria-labelledby="home-title">
        <div className={hero.art} aria-hidden="true" />
        <div className={hero.content}>
          <h1 id="home-title" className={hero.headline}>こんな商品、<br />あったらいいな。</h1>
          <p className={hero.description}>ふつうの日用品も、思わず二度見するものも。<br />想像でできたマーケットを、のぞいてみよう。</p>
          <div className={hero.actions}>
            <Link className={hero.primary} to="/search">商品を探す <ArrowRight size={18} aria-hidden="true" /></Link>
          </div>
        </div>
      </section>

      <section className={styles.categorySection} aria-labelledby="category-title">
        <h2 id="category-title">カテゴリから探す</h2>
        <div className={styles.categories}>
          {categories.map((name) => {
            const tone = toneOf(name);
            const Icon = tone.icon;
            return (
              <Link to={catalogPath({ c: name })} className={styles.category} style={toneVars(tone)} key={name}>
                <span className={styles.categoryIcon}><Icon size={24} strokeWidth={1.65} aria-hidden="true" /></span>
                <span>{name}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className={styles.shelf} aria-labelledby="shelf-title">
        <div className={styles.sectionHeading}>
          <h2 id="shelf-title">商品を見つける</h2>
          <Link to={catalogPath({ sort: shelf === 'rating' ? shelf : undefined })} className={styles.allLink}>
            商品一覧 <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <div className={styles.filters} role="group" aria-label="商品の表示順">
          {shelves.map(({ sort, label }) => (
            <button key={sort} type="button" aria-pressed={shelf === sort} onClick={() => setShelf(sort)}>{label}</button>
          ))}
        </div>
        <div aria-busy={loading}>
          {loading && <p className={styles.status} role="status">商品を読み込み中…</p>}
          {failed && <div className={styles.status} role="alert">商品を読み込めませんでした。<button type="button" onClick={() => setAttempt(attempt + 1)}>再読み込み</button></div>}
          {products?.length === 0 && <p className={styles.status} role="status">{shelf === 'recent_bought' ? '最近購入された商品はまだありません。' : '表示できる商品はまだありません。'}</p>}
          {products && products.length > 0 && (
            <div className={styles.products}>
              {products.map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          )}
        </div>
      </section>

      <RecentlyViewed title="最近チェックした商品の続き" />

      <DiscoverFeed after={
        <section className={styles.seller} aria-labelledby="seller-title">
          <Store size={29} strokeWidth={1.6} aria-hidden="true" />
          <div><h2 id="seller-title">自分のストアを開く</h2><p>思いついた商品を、Mamazon に並べてみませんか。</p></div>
          <Link to="/seller/register" className={styles.allLink}>出品を始める <ArrowRight size={17} aria-hidden="true" /></Link>
        </section>
      } />
    </div>
  );
}
