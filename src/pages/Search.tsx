import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search as SearchIcon, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { productsApi } from '../api/products';
import { catalogPath, catalogSorts, conditionLabels, type CatalogFilters } from '../catalog';
import { SearchFilters } from './SearchFilters';
import { ProductCard } from '../components/product/ProductCard';
import type { Product } from '../types';
import styles from './Search.module.css';

const pageSize = 24;
type SearchResult = { key: string; data?: { products: Product[]; total: number; stores?: { id: string; store_name: string; count: number }[] } };

const yen = (v: string) => `¥${Number(v).toLocaleString('ja-JP')}`;

export function Search() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get('q')?.trim() ?? '';
  const c = params.get('c') ?? '';
  const sort = catalogSorts.find(({ value }) => value === params.get('sort'))?.value ?? 'newest';
  const requestedPage = Number(params.get('page'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const digits = (v: string | null) => (v ?? '').replace(/\D/g, '') || undefined;
  const filters: CatalogFilters = {
    q, c, sort,
    min: digits(params.get('min')),
    max: digits(params.get('max')),
    r: ['2', '3', '4'].includes(params.get('r') ?? '') ? params.get('r')! : undefined,
    cond: params.get('cond')?.split(',').filter((x) => x in conditionLabels).join(',') || undefined,
    stock: params.get('stock') === '1' ? '1' : undefined,
    store: params.get('store') || undefined,
  };
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<SearchResult>();
  const key = JSON.stringify([filters, page, attempt]);
  const data = result?.key === key ? result.data : undefined;
  const loading = result?.key !== key;
  // 絞り込みを変えている間も、ストアの候補とサイドバーは前の結果を出し続ける
  const stores = data?.stores ?? result?.data?.stores;
  const pageCount = data ? Math.ceil(data.total / pageSize) : 0;
  const storeName = filters.store ? stores?.find((s) => s.id === filters.store)?.store_name : undefined;
  const title = q ? `「${q}」の検索結果` : c || storeName || 'すべての商品';

  useEffect(() => {
    let current = true;
    const f: CatalogFilters = JSON.parse(key)[0];
    productsApi.list({
      q: f.q, category: f.c, sort: f.sort as typeof sort, page, limit: pageSize,
      min_price: f.min, max_price: f.max, min_rating: f.r, condition: f.cond, in_stock: f.stock, store: f.store, facets: '1',
    }).then(
      (data) => { if (current) setResult({ key, data }); },
      () => { if (current) setResult({ key }); },
    );
    return () => { current = false; };
  }, [page, key]);

  function changePage(nextPage: number) {
    navigate(catalogPath({ ...filters, page: nextPage }));
    document.getElementById('catalog-title')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  const without = (patch: Partial<CatalogFilters>) => catalogPath({ ...filters, ...patch });
  const chips: { label: string; to: string }[] = [
    ...(q ? [{ label: `キーワード「${q}」`, to: without({ q: undefined }) }] : []),
    ...(c ? [{ label: `カテゴリ：${c}`, to: without({ c: undefined }) }] : []),
    ...(filters.min || filters.max ? [{ label: `価格：${filters.min ? yen(filters.min) : ''}〜${filters.max ? yen(filters.max) : ''}`, to: without({ min: undefined, max: undefined }) }] : []),
    ...(filters.r ? [{ label: `★${filters.r}以上`, to: without({ r: undefined }) }] : []),
    ...(filters.stock ? [{ label: '在庫あり', to: without({ stock: undefined }) }] : []),
    ...(filters.cond ? filters.cond.split(',').map((x) => ({ label: `状態：${conditionLabels[x]}`, to: without({ cond: filters.cond!.split(',').filter((y) => y !== x).join(',') || undefined }) })) : []),
    ...(filters.store ? [{ label: `ストア：${storeName ?? '指定あり'}`, to: without({ store: undefined }) }] : []),
  ];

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
          <select value={sort} onChange={(event) => navigate(catalogPath({ ...filters, sort: event.target.value }))}>
            {catalogSorts.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className={styles.layout}>
      <SearchFilters filters={filters} stores={stores} total={data?.total} />
      <div className={styles.results}>
      {chips.length > 0 && (
        <div className={styles.chips} aria-label="適用中の絞り込み">
          {chips.map((chip) => <Link key={chip.label} to={chip.to} aria-label={`${chip.label}を解除`}>{chip.label}<X size={15} aria-hidden="true" /></Link>)}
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
            <p>{data.total ? '最初のページから探せます。' : chips.length > 2 ? '絞り込みを減らすと見つかるかもしれません。' : '別のキーワードやカテゴリでお試しください。'}</p>
            <Link to={catalogPath(data.total ? { ...filters, page: undefined } : chips.length > 2 ? { q, c, sort } : {})}>{data.total ? '最初のページへ' : chips.length > 2 ? 'キーワードとカテゴリ以外の絞り込みを解除' : 'すべての商品を表示'}</Link>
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
      </div>
    </div>
  );
}
