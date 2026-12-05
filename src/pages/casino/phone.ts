import { prefersReducedMotion } from '../../components/finance/fx/casinoFx';

/** スマホで、下の操作バーに隠れずに舞台が見えていなければ、舞台までスクロールする */
export function showStageOnPhone(el: Element | null, bottomBar = 110) {
  if (!el || !window.matchMedia('(max-width: 760px)').matches) return;
  const r = el.getBoundingClientRect();
  if (r.top >= 56 && r.bottom <= window.innerHeight - bottomBar) return;
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}
