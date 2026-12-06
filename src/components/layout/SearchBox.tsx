import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Search, Tag } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { productsApi } from '../../api/products';
import { catalogPath, categories } from '../../catalog';
import { formatPrice } from '../../utils/price';
import { firstImage } from '../../utils/productImage';
import styles from './SearchBox.module.css';

type Suggest = Awaited<ReturnType<typeof productsApi.suggest>>;
type Option = { id: string; to: string; kind: 'category' | 'product'; label: string; sub?: string; image?: string };

/** ヘッダーの検索欄。カテゴリを選んで検索でき、入力中は候補（カテゴリ・商品）を出す */
export function SearchBox({ query, category }: { query: string; category: string }) {
  const navigate = useNavigate();
  const listId = useId();
  const [text, setText] = useState(query);
  const [cat, setCat] = useState(category);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState<{ q: string; data: Suggest }>();
  const box = useRef<HTMLFormElement>(null);
  const term = text.trim();

  // 入力が落ち着いてから候補を取りに行く（打つたびには取りに行かない）
  useEffect(() => {
    if (term.length < 1) return;
    let current = true;
    const timer = window.setTimeout(() => {
      productsApi.suggest(term).then((data) => { if (current) setResult({ q: term, data }); }, () => {});
    }, 180);
    return () => { current = false; window.clearTimeout(timer); };
  }, [term]);

  const data = term && result?.q === term ? result.data : undefined;
  const options: Option[] = data ? [
    ...data.categories.map((c) => ({
      id: `c-${c.category}`, kind: 'category' as const, label: `「${term}」を${c.category}で検索`, sub: `${c.count}件`,
      to: catalogPath({ q: term, c: c.category }),
    })),
    ...data.products.map((p) => ({
      id: `p-${p.id}`, kind: 'product' as const, label: p.name, sub: formatPrice(p.price), image: firstImage(p.images_json),
      to: `/product/${p.id}`,
    })),
  ] : [];
  const showList = open && options.length > 0;
  const activeOption = showList && active >= 0 ? options[active] : undefined;

  function go(to: string) {
    setOpen(false);
    setActive(-1);
    navigate(to);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeOption) { go(activeOption.to); return; }
    (document.activeElement as HTMLElement | null)?.blur();
    go(catalogPath({ q: term, c: cat }));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!options.length) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      // 入力欄(-1) → 候補0 … 候補n-1 → 入力欄 の順にめぐる
      const n = options.length + 1;
      setActive((i) => ((i + 1 + step + n) % n) - 1);
    } else if (event.key === 'Escape' && showList) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <form
      ref={box}
      className={styles.form}
      onSubmit={submit}
      role="search"
      onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) { setOpen(false); setActive(-1); } }}
    >
      <label className={styles.catWrap}>
        <span className={styles.srOnly}>検索するカテゴリ</span>
        <select className={styles.cat} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">すべて</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <Search size={19} aria-hidden="true" className={styles.icon} />
      <input
        type="search"
        name="q"
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={activeOption ? `${listId}-${activeOption.id}` : undefined}
        aria-label="商品名やキーワード"
        placeholder="商品名やキーワードで探す"
        enterKeyHint="search"
        autoComplete="off"
      />
      <button type="submit" className={styles.submit}>検索</button>
      <ul id={listId} role="listbox" aria-label="検索候補" className={styles.list} hidden={!showList}>
        {options.map((o, i) => (
          <li
            key={o.id}
            id={`${listId}-${o.id}`}
            role="option"
            aria-selected={i === active}
            className={styles.option}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => go(o.to)}
            onMouseEnter={() => setActive(i)}
          >
            {o.kind === 'category'
              ? <span className={styles.thumb} aria-hidden="true"><Tag size={16} /></span>
              : o.image ? <img className={styles.thumb} src={o.image} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <span className={styles.thumb} aria-hidden="true" />}
            <span className={styles.label}>{o.label}</span>
            {o.sub && <span className={styles.sub}>{o.sub}</span>}
          </li>
        ))}
      </ul>
    </form>
  );
}
