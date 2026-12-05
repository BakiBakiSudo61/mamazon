import { useRef, type CSSProperties, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Product } from '../../types';
import { ProductCard } from './ProductCard';
import styles from './ProductShelf.module.css';

interface Props {
  id: string;
  title: string;
  /** 見出しの前に置く小さな印（ストアのロゴなど） */
  badge?: ReactNode;
  link?: { to: string; label: string };
  /** toneVars() の色。指定すると棚がその色の面になる */
  tone?: CSSProperties;
  /** 見出しの右に置くボタンなど（link の代わり） */
  action?: ReactNode;
  products: Product[];
}

/** 横にスクロールする商品の棚 */
export function ProductShelf({ id, title, badge, link, tone, action, products }: Props) {
  const track = useRef<HTMLUListElement>(null);
  const page = (dir: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  };
  const headingId = `shelf-${id}`;
  return (
    <section className={`${styles.shelf} ${tone ? styles.toned : ''}`} style={tone} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h2 id={headingId} className={styles.title}>{badge}{title}</h2>
        {link && <Link to={link.to} className={styles.link}>{link.label}<ArrowRight size={16} aria-hidden="true" /></Link>}
        {action}
      </div>
      <div className={styles.viewport}>
        <ul ref={track} className={styles.track} tabIndex={0} aria-label={`${title}の商品`}>
          {products.map((product) => <li key={product.id}><ProductCard product={product} /></li>)}
        </ul>
        <button type="button" className={`${styles.nav} ${styles.prev}`} onClick={() => page(-1)} aria-label={`${title}：前の商品`} tabIndex={-1}><ChevronLeft size={22} aria-hidden="true" /></button>
        <button type="button" className={`${styles.nav} ${styles.next}`} onClick={() => page(1)} aria-label={`${title}：次の商品`} tabIndex={-1}><ChevronRight size={22} aria-hidden="true" /></button>
      </div>
    </section>
  );
}

/** 色つきの棚の見出しの前に置く印 */
export function ShelfMark({ icon: Icon }: { icon: LucideIcon }) {
  return <span className={styles.mark} aria-hidden="true"><Icon size={19} strokeWidth={2} /></span>;
}

/** 読み込み中の棚の形 */
export function ShelfSkeleton() {
  return (
    <div className={styles.shelf} aria-hidden="true">
      <div className={styles.head}><span className={styles.skelTitle} /></div>
      <div className={styles.track} style={{ overflow: 'hidden' }}>
        {Array.from({ length: 6 }, (_, i) => <span key={i} className={styles.skelCard} />)}
      </div>
    </div>
  );
}
