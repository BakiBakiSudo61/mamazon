import { prefersReducedMotion } from '../fx/casinoFx';

/** 上部に固定したヘッダーの高さ（余白込み） */
const HEADER = 66;

/**
 * スマホで、盤面が上のヘッダーや下の操作バーに隠れていれば、見える範囲の中央へスクロールする。
 * 見える範囲より高い盤面は、上端をヘッダーのすぐ下にそろえる。
 */
export function showOnPhone(el: Element | null | undefined, bottomBar = 110) {
  if (!el || typeof window === 'undefined' || !window.matchMedia('(max-width: 760px)').matches) return;
  const r = el.getBoundingClientRect();
  const visible = window.innerHeight - bottomBar - HEADER;
  if (r.top >= HEADER - 8 && r.bottom <= window.innerHeight - bottomBar) return;
  const offset = r.height > visible ? 0 : (visible - r.height) / 2;
  window.scrollTo({
    top: Math.max(0, window.scrollY + r.top - HEADER - offset),
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
}
