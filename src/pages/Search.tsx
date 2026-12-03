import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search as SearchIcon, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { productsApi } from '../api/products';
import { catalogPath, catalogSorts } from '../catalog';
import { ProductCard } from '../components/product/ProductCard';
import type { Product } from '../types';
import styles from './Search.module.css';

const pageSize = 24;
type SearchResult = { key: string; data?: { products: Product[]; total: number } };

export function Search() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get('q')?.trim() ?? '';
  const c = params.get('c') ?? '';
  const sort = catalogSorts.find(({ value }) => value === params.get('sort'))?.value ?? 'newest';
  const requestedPage = Number(params.get('page'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<SearchResult>();
  const key = JSON.stringify([q, c, sort, page, attempt]);
  const data = result?.key === key ? result.data : undefined;
  const loading = result?.key !== key;
  const pageCount = data ? Math.ceil(data.total / pageSize) : 0;
  const title = q ? `「${q}」の検索結果` : c || 'すべての商品';

  useEffect(() => {
    let current = true;
    productsApi.list({ q, category: c, sort, page, limit: pageSize }).then(
      (data) => { if (current) setResult({ key, data }); },
      () => { if (current) setResult({ key }); },
    );
    return () => { current = false; };
  }, [q, c, sort, page, key]);

  function changePage(nextPage: number) {
    navigate(catalogPath({ q, c, sort, page: nextPage }));
    document.getElementById('catalog-title')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="現在地"><Link to="/home">ホーム</Link><ChevronRight size={14} aria-hidden="true" /><span>商品一覧</span></nav>
      <div className={styles.heading}>
        <div>
          <h1 id="catalog-title" tabIndex={-1}>{title}</h1>
          <p className={styles.count} role="status">{loading ? '商品を読み込み中…' : data ? `${data.total.toLocaleString('ja-JP')}件の商品` : '商品を取得できませんでした'}</p>
        </div>
        <label className={styles.sort}>
          <span>並び替え</span>
          <select value={sort} onChange={(event) => navigate(catalogPath({ q, c, sort: event.target.value }))}>
            {catalogSorts.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
      </div>
      {(q || c) && (
        <div className={styles.chips} aria-label="適用中の絞り込み">
          {q && <Link to={catalogPath({ c, sort })} aria-label={`キーワード「${q}」を解除`}>{q}<X size={15} aria-hidden="true" /></Link>}
          {c && <Link to={catalogPath({ q, sort })} aria-label={`カテゴリ「${c}」を解除`}>{c}<X size={15} aria-hidden="true" /></Link>}
        </div>
      )}
      <div aria-busy={loading}>
        {loading ? (
          <div className={styles.grid} aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className={styles.skeleton} />)}</div>
        ) : !data ? (
          <div className={styles.empty} role="alert">
            <h2>商品を読み込めませんでした</h2><p>時間をおいて、もう一度お試しください。</p>
            <button type="button" onClick={() => setAttempt(attempt + 1)}>再読み込み</button>
          </div>
        ) : data.products.length === 0 ? (
          <div className={styles.empty}>
            <SearchIcon size={28} strokeWidth={1.6} aria-hidden="true" />
            <h2>{data.total ? 'このページに商品はありません' : '商品が見つかりませんでした'}</h2>
            <p>{data.total ? '最初のページから探せます。' : '別のキーワードやカテゴリでお試しください。'}</p>
            <Link to={catalogPath(data.total ? { q, c, sort } : {})}>{data.total ? '最初のページへ' : 'すべての商品を表示'}</Link>
          </div>
        ) : (
          <div className={styles.grid}>{data.products.map((product) => <ProductCard key={product.id} product={product} variant="list" />)}</div>
        )}
      </div>
      {data && data.products.length > 0 && pageCount > 1 && (
        <nav className={styles.pagination} aria-label="商品一覧のページ移動">
          <button type="button" onClick={() => changePage(page - 1)} disabled={page <= 1}><ChevronLeft size={17} aria-hidden="true" />前へ</button>
          <span>{page} / {pageCount}</span>
          <button type="button" onClick={() => changePage(page + 1)} disabled={page >= pageCount}>次へ<ChevronRight size={17} aria-hidden="true" /></button>
        </nav>
      )}
    </div>
  );
}
