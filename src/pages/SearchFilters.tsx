import { useEffect, useRef, type FormEvent } from 'react';
import { SlidersHorizontal, Star, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { catalogPath, conditionLabels, type CatalogFilters } from '../catalog';
import styles from './SearchFilters.module.css';

type StoreFacet = { id: string; store_name: string; count: number };

const priceBands: { label: string; min?: string; max?: string }[] = [
  { label: '¥1,000以下', max: '1000' },
  { label: '¥1,000〜¥5,000', min: '1000', max: '5000' },
  { label: '¥5,000〜¥10,000', min: '5000', max: '10000' },
  { label: '¥10,000〜¥50,000', min: '10000', max: '50000' },
  { label: '¥50,000以上', min: '50000' },
];

/** 適用中の絞り込みの数（キーワード・カテゴリ・並び替えは数えない） */
function activeFilterCount(f: CatalogFilters) {
  return [f.min || f.max, f.r, f.cond, f.stock, f.store].filter(Boolean).length;
}

function Panel({ filters, stores, idPrefix }: { filters: CatalogFilters; stores?: StoreFacet[]; idPrefix: string }) {
  const navigate = useNavigate();
  const go = (patch: Partial<CatalogFilters>) => navigate(catalogPath({ ...filters, ...patch, page: undefined }), { replace: false });
  const conds = filters.cond ? filters.cond.split(',') : [];
  const toggleCond = (c: string) => {
    const next = conds.includes(c) ? conds.filter((x) => x !== c) : [...conds, c];
    go({ cond: next.join(',') || undefined });
  };
  const submitPrice = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const clean = (v: FormDataEntryValue | null) => String(v ?? '').replace(/\D/g, '') || undefined;
    go({ min: clean(data.get('min')), max: clean(data.get('max')) });
  };

  return (
    <div className={styles.panel}>
      <fieldset className={styles.group}>
        <legend>価格</legend>
        <ul className={styles.options}>
          {priceBands.map((b) => {
            const on = (filters.min ?? '') === (b.min ?? '') && (filters.max ?? '') === (b.max ?? '');
            return (
              <li key={b.label}>
                <button type="button" aria-pressed={on} onClick={() => go(on ? { min: undefined, max: undefined } : { min: b.min, max: b.max })}>{b.label}</button>
              </li>
            );
          })}
        </ul>
        <form className={styles.priceForm} onSubmit={submitPrice} key={`${filters.min}-${filters.max}`}>
          <label htmlFor={`${idPrefix}-min`} className={styles.srOnly}>下限の金額</label>
          <input id={`${idPrefix}-min`} name="min" inputMode="numeric" placeholder="¥ 下限" defaultValue={filters.min} autoComplete="off" />
          <span aria-hidden="true">〜</span>
          <label htmlFor={`${idPrefix}-max`} className={styles.srOnly}>上限の金額</label>
          <input id={`${idPrefix}-max`} name="max" inputMode="numeric" placeholder="¥ 上限" defaultValue={filters.max} autoComplete="off" />
          <button type="submit">適用</button>
        </form>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>カスタマーレビュー</legend>
        <ul className={styles.options}>
          {['4', '3', '2'].map((r) => (
            <li key={r}>
              <button type="button" aria-pressed={filters.r === r} onClick={() => go({ r: filters.r === r ? undefined : r })}>
                <span className={styles.stars} aria-hidden="true">
                  {Array.from({ length: 5 }, (_, i) => <Star key={i} size={14} fill={i < Number(r) ? 'currentColor' : 'none'} />)}
                </span>
                ★{r}以上
              </button>
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>在庫</legend>
        <label className={styles.check}>
          <input type="checkbox" checked={filters.stock === '1'} onChange={(e) => go({ stock: e.target.checked ? '1' : undefined })} />
          在庫ありのみ表示
        </label>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>商品の状態</legend>
        {Object.entries(conditionLabels).map(([value, label]) => (
          <label key={value} className={styles.check}>
            <input type="checkbox" checked={conds.includes(value)} onChange={() => toggleCond(value)} />
            {label}
          </label>
        ))}
      </fieldset>

      {stores && stores.length > 0 && (
        <fieldset className={styles.group}>
          <legend>ストア</legend>
          {stores.map((s) => (
            <label key={s.id} className={styles.check}>
              <input type="radio" name={`${idPrefix}-store`} checked={filters.store === s.id} onChange={() => go({ store: s.id })} />
              <span className={styles.storeName}>{s.store_name}</span>
              <span className={styles.count}>{s.count}</span>
            </label>
          ))}
          {filters.store && <button type="button" className={styles.clear} onClick={() => go({ store: undefined })}>ストアの指定を外す</button>}
        </fieldset>
      )}
    </div>
  );
}

/** PCでは左のサイドバー、スマホでは下から出るシート */
export function SearchFilters({ filters, stores, total }: { filters: CatalogFilters; stores?: StoreFacet[]; total?: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const count = activeFilterCount(filters);
  const navigate = useNavigate();
  const clearAll = () => navigate(catalogPath({ q: filters.q, c: filters.c, sort: filters.sort }));

  // 画面幅がPCに戻ったらシートを閉じる
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 901px)');
    const close = () => { if (mq.matches) dialog.current?.close(); };
    mq.addEventListener('change', close);
    return () => mq.removeEventListener('change', close);
  }, []);

  return (
    <>
      <aside className={styles.sidebar} aria-labelledby="filters-title">
        <div className={styles.sideHead}>
          <h2 id="filters-title">絞り込み</h2>
          {count > 0 && <button type="button" className={styles.clear} onClick={clearAll}>すべて解除</button>}
        </div>
        <Panel filters={filters} stores={stores} idPrefix="side" />
      </aside>

      <button type="button" className={styles.openBtn} onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        <SlidersHorizontal size={17} aria-hidden="true" />絞り込み{count > 0 && <span className={styles.badge}>{count}</span>}
      </button>
      <dialog ref={dialog} className={styles.sheet} aria-labelledby="sheet-title" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className={styles.sheetHead}>
          <h2 id="sheet-title">絞り込み</h2>
          <button type="button" className={styles.close} onClick={() => dialog.current?.close()} aria-label="絞り込みを閉じる"><X size={20} aria-hidden="true" /></button>
        </div>
        <div className={styles.sheetBody}>
          <Panel filters={filters} stores={stores} idPrefix="sheet" />
        </div>
        <div className={styles.sheetFoot}>
          <button type="button" className={styles.clear} onClick={clearAll} disabled={count === 0}>すべて解除</button>
          <button type="button" className={styles.apply} onClick={() => dialog.current?.close()}>
            {total === undefined ? '結果を見る' : `${total.toLocaleString('ja-JP')}件の結果を見る`}
          </button>
        </div>
      </dialog>
    </>
  );
}
