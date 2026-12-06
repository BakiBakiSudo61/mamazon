import { useEffect, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { catalogPath } from '../catalog';
import { RecentlyViewed } from '../components/product/RecentlyViewed';
import styles from './NotFound.module.css';

/** 存在しないURLを開いたとき。ホームへ飛ばさず、探し直せるようにする */
export function NotFound() {
  const navigate = useNavigate();
  useEffect(() => {
    const prev = document.title;
    document.title = 'ページが見つかりません | Mamazon';
    return () => { document.title = prev; };
  }, []);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get('q') ?? '').trim();
    navigate(catalogPath(q ? { q } : {}));
  };

  return (
    <div className={styles.page}>
      <section className={styles.card} aria-labelledby="nf-title">
        <p className={styles.code} aria-hidden="true">404</p>
        <h1 id="nf-title" tabIndex={-1}>お探しのページが見つかりません</h1>
        <p className={styles.lead}>URLが間違っているか、商品やページが削除された可能性があります。キーワードで探し直せます。</p>
        <form className={styles.search} onSubmit={submit} role="search">
          <label htmlFor="nf-q" className={styles.srOnly}>商品を検索</label>
          <input id="nf-q" name="q" type="search" placeholder="例：ワイヤレスイヤホン" autoComplete="off" enterKeyHint="search" />
          <button type="submit"><Search size={17} aria-hidden="true" />検索</button>
        </form>
        <div className={styles.links}>
          <Link to="/home">ホームへ戻る</Link>
          <Link to="/search">すべての商品を見る</Link>
          <Link to="/help">ヘルプ</Link>
        </div>
      </section>
      <RecentlyViewed title="最近チェックした商品" />
    </div>
  );
}
