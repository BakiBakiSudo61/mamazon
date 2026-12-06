import { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { api } from '../../api/client';
import { jackpotRule, ledgerLabel, type JackpotState } from '../../../shared/ledger';
import { coinBurst, cutIn, flash, prefersReducedMotion, sfx } from '../../components/finance/fx/casinoFx';
import { useAuthStore } from '../../stores/authStore';
import styles from './Jackpot.module.css';

const yen = (n: number) => '¥' + Math.round(n).toLocaleString('ja-JP');
const seenKey = 'mamazon.casino.jackpotSeen';
const listeners = new Set<(s: JackpotState) => void>();
let latest: JackpotState | null = null;

/** ジャックポットを定期的に読む（画面内のどこで使っても1本の通信にまとめる） */
function useJackpot(): JackpotState | null {
  const [state, setState] = useState(latest);
  useEffect(() => {
    listeners.add(setState);
    let live = true;
    const load = () => api.get<JackpotState>('/finance/jackpot').then((s) => {
      latest = s;
      if (live) listeners.forEach((l) => l(s));
    }).catch(() => {});
    if (listeners.size === 1 || !latest) load();
    const timer = setInterval(() => { if (listeners.size && document.visibilityState === 'visible') load(); }, 8000);
    window.addEventListener('focus', load);
    return () => {
      live = false;
      listeners.delete(setState);
      clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, []);
  return state;
}

/** 自分が当てたら、どのゲームの画面にいても大きく祝う */
function useCelebrate(state: JackpotState | null) {
  useEffect(() => {
    const last = state?.last;
    if (!last) return;
    let seen = 0;
    try { seen = Number(localStorage.getItem(seenKey)) || 0; } catch { /* 保存できない端末 */ }
    if (last.at <= seen) return;
    try { localStorage.setItem(seenKey, String(last.at)); } catch { /* 保存できない端末 */ }
    // 初めて開いた端末では、昔の当選は祝わない（2分以内の自分の当選だけ）
    if (!last.mine || (!seen && Date.now() - last.at > 120_000)) return;
    void useAuthStore.getState().fetchMe();
    sfx('fanfare');
    if (!prefersReducedMotion()) {
      flash('#f3d49c', 0.6);
      coinBurst(document.body, 60, { spread: 2.2, confetti: true });
    }
    cutIn('JACKPOT!', { tone: 'gold', sub: `${yen(last.amount)} を獲得`, duration: 3200 });
  }, [state?.last?.at]); // eslint-disable-line react-hooks/exhaustive-deps
}

const chanceText = `${(jackpotRule.full / 10000).toLocaleString()}万円以上の賭けで 1/${jackpotRule.odds.toLocaleString()}`;

/** ロビーに置く大きな表示 */
export function JackpotBanner() {
  const state = useJackpot();
  useCelebrate(state);
  return (
    <section className={styles.banner} aria-labelledby="jackpot-title">
      <Crown size={30} className={styles.crown} aria-hidden="true" />
      <div className={styles.body}>
        <h2 id="jackpot-title" className={styles.title}>みんなのジャックポット</h2>
        <p className={styles.pool} aria-live="off">{state ? yen(state.pool) : '—'}</p>
        <p className={styles.rule}>
          ひとり用ゲームの賭け金の{jackpotRule.share * 100}%が積み立てられ、毎回の賭けで抽選。当たるとまるごと受け取れます（非課税）。
          当選確率は賭け金に比例し、{chanceText}。
        </p>
        {state?.last && (
          <p className={styles.last}>
            前回の当選：{state.last.mine ? 'あなた' : state.last.name}さん ・ {ledgerLabel(state.last.game)}で {yen(state.last.amount)}
          </p>
        )}
      </div>
    </section>
  );
}

/** ゲーム画面の上に出す小さな表示。当選のお祝いもここで受け持つ */
export function JackpotStrip() {
  const state = useJackpot();
  useCelebrate(state);
  if (!state) return null;
  return (
    <p className={styles.strip}>
      <Crown size={15} aria-hidden="true" />
      ジャックポット <b>{yen(state.pool)}</b>
      <span>この賭けでも抽選中（{chanceText}）</span>
    </p>
  );
}
