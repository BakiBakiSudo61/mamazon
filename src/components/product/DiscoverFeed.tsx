import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Shuffle, Store as StoreIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { discoverApi, type DiscoverShelf } from '../../api/products';
import { catalogPath } from '../../catalog';
import { ProductShelf, ShelfMark, ShelfSkeleton } from './ProductShelf';
import { storeTone, themeTones, toneOf, toneVars } from '../../catalogTheme';
import styles from './DiscoverFeed.module.css';

const themeLinks: Record<NonNullable<DiscoverShelf['theme']>, { to: string; label: string } | undefined> = {
  under1000: { to: catalogPath({ sort: 'price_asc' }), label: '安い順に見る' },
  topRated: { to: catalogPath({ sort: 'rating' }), label: '評価順に見る' },
  fresh: { to: catalogPath(), label: '新着をすべて見る' },
  featured: undefined,
};

function shelfLink(shelf: DiscoverShelf) {
  if (shelf.kind === 'category' && shelf.category) return { to: catalogPath({ c: shelf.category }), label: 'すべて見る' };
  if (shelf.kind === 'store' && shelf.store) return { to: `/store/${shelf.store.id}`, label: 'ストアを見る' };
  return shelf.theme ? themeLinks[shelf.theme] : undefined;
}

function StoreBadge({ store }: { store: NonNullable<DiscoverShelf['store']> }) {
  if (store.logo_url) return <img className={styles.logo} src={store.logo_url} alt="" width="34" height="34" loading="lazy" />;
  return <ShelfMark icon={StoreIcon} />;
}

/** 棚の色と見出しの印 */
function shelfLook(shelf: DiscoverShelf) {
  if (shelf.kind === 'store' && shelf.store) return { tone: toneVars(storeTone(shelf.store.brand_color)), badge: <StoreBadge store={shelf.store} /> };
  const tone = shelf.kind === 'theme' && shelf.theme ? themeTones[shelf.theme] : toneOf(shelf.category);
  return { tone: toneVars(tone), badge: <ShelfMark icon={tone.icon} /> };
}

type Feed = { seed: number; shelves: DiscoverShelf[]; next: number | null; loading: boolean; failed: boolean };
const fresh = (): Feed => ({ seed: Math.floor(Math.random() * 1e9), shelves: [], next: 0, loading: false, failed: false });

/**
 * カテゴリ・ストア・テーマ別のおすすめ棚を、下へスクロールするたびに読み足す。
 * `after` は最初の数棚のあとに差し込む要素（出店の案内など）。
 */
export function DiscoverFeed({ after, afterIndex = 4 }: { after?: ReactNode; afterIndex?: number }) {
  const [feed, setFeed] = useState<Feed>(fresh);
  const sentinel = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);

  const latest = useRef(feed);
  useEffect(() => { latest.current = feed; });

  const loadMore = useCallback(() => {
    const f = latest.current;
    if (f.loading || f.failed || f.next === null) return;
    const { seed, next } = f;
    latest.current = { ...f, loading: true };
    setFeed((cur) => ({ ...cur, loading: true }));
    discoverApi.page(next, seed).then(
      (res) => setFeed((cur) => cur.seed !== seed ? cur : { ...cur, loading: false, next: res.next, shelves: [...cur.shelves, ...res.shelves] }),
      () => setFeed((cur) => cur.seed !== seed ? cur : { ...cur, loading: false, failed: true }),
    );
  }, []);

  // 末尾の印が画面の少し手前まで来たら次を読む。読み終わってまだ見えていれば、observe し直しで続けて読む
  useEffect(() => {
    const el = sentinel.current;
    if (!el || feed.loading || feed.failed || feed.next === null) return;
    const io = new IntersectionObserver((entries) => { if (entries[0]?.isIntersecting) loadMore(); }, { rootMargin: '0px 0px 1200px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [feed.loading, feed.failed, feed.next, feed.shelves.length, loadMore]);

  const retry = () => setFeed((f) => ({ ...f, failed: false }));
  const reshuffle = () => {
    setFeed(fresh());
    top.current?.scrollIntoView({ block: 'start' });
  };

  const done = feed.next === null && !feed.loading;
  return (
    <div ref={top} className={styles.feed} aria-busy={feed.loading}>
      {feed.shelves.map((shelf, i) => (
        <div key={`${feed.seed}-${shelf.key}`}>
          <ProductShelf
            id={`${feed.seed}-${shelf.key}`}
            title={shelf.title}
            {...shelfLook(shelf)}
            link={shelfLink(shelf)}
            products={shelf.products}
          />
          {i === afterIndex - 1 && after}
        </div>
      ))}
      {feed.shelves.length < afterIndex && done && after}

      <div ref={sentinel} className={styles.sentinel} />
      {feed.loading && <><span className={styles.srOnly} role="status">おすすめを読み込み中…</span><ShelfSkeleton /></>}
      {feed.failed && (
        <div className={styles.end} role="alert">
          おすすめを読み込めませんでした。通信状況を確認して、もう一度お試しください。
          <button type="button" onClick={retry}>再読み込み</button>
        </div>
      )}
      {done && !feed.failed && (
        <div className={styles.end}>
          <p>おすすめをひと通り見終わりました。</p>
          <div className={styles.endActions}>
            <button type="button" onClick={reshuffle}><Shuffle size={16} aria-hidden="true" />並べ替えてもう一度見る</button>
            <Link to={catalogPath()}>商品一覧へ</Link>
          </div>
        </div>
      )}
    </div>
  );
}
