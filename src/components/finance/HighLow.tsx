import { useEffect, useState } from 'react';
import { sfx } from './fx/casinoFx';
import { ChevronUp, ChevronDown, Loader, ArrowUpDown } from 'lucide-react';
import { api } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import { useUIStore } from '../../stores/uiStore';
import { GameHeader } from './ui/GameHeader';
import { BetSelector } from './ui/BetSelector';
import { PlayingCard } from './ui/PlayingCard';
import { ResultBanner } from './ui/ResultBanner';
import kit from './ui/kit.module.css';
import styles from './HighLow.module.css';
import { highLowChance, highLowOdds, type HighLowGuess } from '../../../shared/highLow';

const SUITS = ['♠', '♣', '♥', '♦'];
const getSuit = (n: number) => SUITS[(n - 1) % 4];

const chance = (card: number, guess: HighLowGuess) => Math.round(highLowChance(card, guess) * 100);

type Outcome = { result: 'win' | 'lose'; payout: number; bet: number };

export function HighLow() {
  const { user, fetchMe } = useAuthStore();
  const addToast = useUIStore((s) => s.addToast);
  const [bet, setBet] = useState(100);
  /* 今のカードはサーバーが配る。届くまでは null */
  const [currentCard, setCurrentCard] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [loading, setLoading] = useState(false);
  const [faceDown, setFaceDown] = useState(false);

  const balance = Number(user?.finance_balance ?? 0);

  useEffect(() => {
    let cancelled = false;
    api.get<{ currentCard: number }>('/finance/gamble/highlow').then(
      (res) => { if (!cancelled) setCurrentCard(res.currentCard); },
      () => { if (!cancelled) addToast({ type: 'error', message: 'カードを配れませんでした。ページを再読み込みしてください。' }); },
    );
    return () => { cancelled = true; };
  }, [addToast]);

  const play = async (guess: HighLowGuess) => {
    if (bet <= 0 || bet > balance || loading || currentCard === null) return;
    setLoading(true);
    setOutcome(null);
    try {
      const res = await api.post<{ currentCard: number; newCard: number; result: Outcome['result']; payout: number }>(
        '/finance/gamble/highlow', { amount: bet, guess }
      );
      setFaceDown(true);
      sfx('swish');
      setTimeout(() => {
        sfx('flip');
        setHistory((h) => [res.currentCard, ...h].slice(0, 10));
        setCurrentCard(res.newCard);
        setFaceDown(false);
      }, 420);
      setTimeout(() => {
        setOutcome({ result: res.result, payout: res.payout, bet });
        sfx(res.payout > 0 ? 'good' : 'bad');
        setLoading(false);
        fetchMe();
      }, 900);
    } catch (err) {
      addToast({ type: 'error', message: err instanceof Error ? err.message : 'エラーが発生しました' });
      setLoading(false);
    }
  };

  const card = currentCard ?? 7;
  const highOdds = currentCard === null ? 0 : highLowOdds(card, 'high');
  const lowOdds = currentCard === null ? 0 : highLowOdds(card, 'low');
  const hiPct = currentCard === null ? 0 : chance(card, 'high');
  const loPct = currentCard === null ? 0 : chance(card, 'low');
  const cantBet = loading || bet > balance || currentCard === null;

  return (
    <div className={kit.game}>
      <GameHeader sound icon={ArrowUpDown} title="ハイ&ロー" desc="次のカードが今より高いか低いかを予想。同じ数字はハズレ。" />

      <section className={`${kit.panel} ${styles.table}`}>
        <div className={styles.stage}>
          <div className={styles.deck} aria-hidden="true">
            <PlayingCard rank={1} suit="♠" faceDown size="md" />
            <PlayingCard rank={1} suit="♠" faceDown size="md" />
          </div>
          <div className={styles.current}>
            <PlayingCard rank={card} suit={getSuit(card)} faceDown={faceDown || currentCard === null} size="lg" />
          </div>
          <div className={styles.odds}>
            <div className={styles.oddsRow}>
              <span className={styles.oddsUp}><ChevronUp size={14} /> HIGH</span>
              <b>{highOdds ? `×${highOdds.toFixed(2)}` : '—'}</b>
            </div>
            <div className={styles.meter}><span style={{ width: `${hiPct}%` }} className={styles.meterUp} /></div>
            <div className={styles.oddsRow}>
              <span className={styles.oddsDown}><ChevronDown size={14} /> LOW</span>
              <b>{lowOdds ? `×${lowOdds.toFixed(2)}` : '—'}</b>
            </div>
            <div className={styles.meter}><span style={{ width: `${loPct}%` }} className={styles.meterDown} /></div>
          </div>
        </div>

        <div className={styles.history} aria-label="履歴">
          {history.length === 0
            ? <span className={styles.historyEmpty}>ここに履歴が表示されます</span>
            : history.map((c, i) => (
              <span key={`${i}-${c}`} className={`${styles.hChip} ${getSuit(c) === '♥' || getSuit(c) === '♦' ? styles.hRed : ''}`}>
                {({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[c] ?? c}
              </span>
            ))}
        </div>
      </section>

      {outcome && (
        outcome.result === 'win'
          ? <ResultBanner kind="win" title="WIN" sub={`払戻 ¥${outcome.payout.toLocaleString()}`} amount={outcome.payout - outcome.bet} />
          : <ResultBanner kind="lose" title="LOSE" amount={-outcome.bet} />
      )}

      <section className={`${kit.panel} ${styles.controls}`}>
        <BetSelector value={bet} onChange={setBet} disabled={loading} />
        <div className={styles.actions}>
          <button className={`${kit.success} ${styles.act}`} onClick={() => play('high')} disabled={cantBet || highOdds === 0}>
            {loading ? <Loader size={18} className={kit.spinner} /> : <><ChevronUp size={20} /><span>HIGH</span><small>{highOdds ? `×${highOdds.toFixed(2)}` : '—'}</small></>}
          </button>
          <button className={`${kit.danger} ${styles.act}`} onClick={() => play('low')} disabled={cantBet || lowOdds === 0}>
            {loading ? <Loader size={18} className={kit.spinner} /> : <><ChevronDown size={20} /><span>LOW</span><small>{lowOdds ? `×${lowOdds.toFixed(2)}` : '—'}</small></>}
          </button>
        </div>
      </section>
    </div>
  );
}
