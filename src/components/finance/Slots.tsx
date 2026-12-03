import { ArrowLeft, ArrowUpRight, Grid3X3, Play, Square } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { slotLines, slotMachineIds, slotMachines, slotSymbols, type SlotBoard, type SlotMachineId, type SlotSpin, type SlotSymbol } from '../../../shared/slots';
import { api } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import { useUIStore } from '../../stores/uiStore';
import { GameHeader } from './ui/GameHeader';
import { BetSelector } from './ui/BetSelector';
import { ResultBanner } from './ui/ResultBanner';
import kit from './ui/kit.module.css';
import styles from './Slots.module.css';

const symbolLabels: Record<SlotSymbol, string> = {
  '🍎': 'りんご', '🍇': 'ぶどう', '🍒': 'チェリー', '🔔': 'ベル', '💎': 'ダイヤ', '7️⃣': 'セブン',
};
const displaySymbols: Record<SlotMachineId, SlotSymbol[]> = {
  classic: ['🔔', '7️⃣', '💎'], ruby: ['🍎', '🍇', '🍒'], cosmic: ['💎', '7️⃣', '💎'],
};
const rnd = () => slotSymbols[Math.floor(Math.random() * slotSymbols.length)];

function ReelSymbol({ value }: { value: SlotSymbol }) {
  const index = slotSymbols.indexOf(value);
  return <span className={styles.symbol} aria-hidden="true" style={{ backgroundPosition: `${index % 3 * 50}% ${index >= 3 ? 100 : 0}%` }} />;
}

export function SlotSelection() {
  return (
    <div className={styles.slots}>
      <GameHeader icon={Grid3X3} title="スロットを選ぶ" desc="中央と両斜めの3ライン。絵柄と配当が異なる3台から選べます。" />
      <div className={styles.cabinetList}>
        {slotMachineIds.map((id) => (
          <Link to={`/finance/casino/slots/${id}`} className={styles.cabinetChoice} data-cabinet={id} key={id}>
            <div className={styles.cabinetPreview} aria-hidden="true">
              {displaySymbols[id].map((symbol, index) => <ReelSymbol value={symbol} key={index} />)}
            </div>
            <div className={styles.cabinetCopy}>
              <h2>{slotMachines[id].name}</h2>
              <p>{slotMachines[id].description}</p>
              <span>この台で遊ぶ <ArrowUpRight size={17} aria-hidden="true" /></span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function Slots({ machineId }: { machineId: SlotMachineId }) {
  const { user, fetchMe } = useAuthStore();
  const addToast = useUIStore((s) => s.addToast);
  const machine = slotMachines[machineId];
  const [bet, setBet] = useState(100);
  const [reels, setReels] = useState<SlotBoard>([
    ['🍇', '🍒', '🔔'],
    ['💎', '7️⃣', '🍎'],
    ['🔔', '🍒', '🍇'],
  ]);
  const [stopped, setStopped] = useState([true, true, true]);
  const [spinning, setSpinning] = useState(false);
  const [resultReady, setResultReady] = useState(false);
  const [outcome, setOutcome] = useState<(SlotSpin & { bet: number }) | null>(null);

  const stoppedRef = useRef([true, true, true]);
  const pendingRef = useRef<SlotSpin | null>(null);
  const spinLock = useRef(false);
  const active = useRef(false);
  const betRef = useRef(bet);
  const autoTimers = useRef<(ReturnType<typeof setTimeout> | null)[]>([null, null, null]);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // long symbol strips for the spinning animation (stable per mount)
  const strips = useMemo(() => [0, 1, 2].map(() => Array.from({ length: 12 }, rnd)), []);

  useEffect(() => {
    active.current = true;
    const timers = autoTimers.current;
    return () => {
      active.current = false;
      timers.forEach((timer) => timer && clearTimeout(timer));
      clearTimeout(settleTimer.current);
      if (pendingRef.current || settleTimer.current !== undefined) void fetchMe();
    };
  }, [fetchMe]);

  const balance = Number(user?.finance_balance ?? 0);

  const stopCol = (ri: number) => {
    const res = pendingRef.current;
    if (stoppedRef.current[ri] || !res) return;
    if (autoTimers.current[ri]) { clearTimeout(autoTimers.current[ri]!); autoTimers.current[ri] = null; }

    setReels((prev) => { const next: SlotBoard = [...prev]; next[ri] = res.board[ri]; return next; });
    stoppedRef.current[ri] = true;
    setStopped([...stoppedRef.current]);

    if (stoppedRef.current.every(Boolean)) {
      pendingRef.current = null;
      settleTimer.current = setTimeout(() => {
        settleTimer.current = undefined;
        spinLock.current = false;
        setOutcome({ ...res, bet: betRef.current });
        setSpinning(false);
        setResultReady(false);
        fetchMe();
      }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380);
    }
  };

  const spin = async () => {
    if (bet <= 0 || bet > balance || spinLock.current) return;
    spinLock.current = true;
    betRef.current = bet;
    stoppedRef.current = [false, false, false];
    setStopped([false, false, false]);
    setSpinning(true);
    setResultReady(false);
    setOutcome(null);
    pendingRef.current = null;
    autoTimers.current.forEach((t) => t && clearTimeout(t));

    try {
      const res = await api.post<SlotSpin>('/finance/gamble/slots/three-lines', { amount: bet, machine: machineId });
      if (!active.current) {
        void fetchMe();
        return;
      }
      pendingRef.current = res;
      setResultReady(true);
      // safety net: reels stop by themselves if the player doesn't
      [0, 1, 2].forEach((ri) => {
        autoTimers.current[ri] = setTimeout(() => stopCol(ri), 6000 + ri * 1200);
      });
    } catch (err) {
      spinLock.current = false;
      if (!active.current) return;
      stoppedRef.current = [true, true, true];
      setStopped([true, true, true]);
      setSpinning(false);
      addToast({ type: 'error', message: err instanceof Error ? err.message : 'エラーが発生しました' });
    }
  };

  const stopNext = () => {
    const i = stoppedRef.current.findIndex((s) => !s);
    if (i >= 0) stopCol(i);
  };

  const onSpace = useEffectEvent((event: KeyboardEvent) => {
    if (event.code !== 'Space' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || event.defaultPrevented) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, summary, a, [role="textbox"]'))) return;
    event.preventDefault();
    if (!event.repeat) stopNext();
  });

  useEffect(() => {
    if (!spinning) return;
    const handleKey = (event: KeyboardEvent) => onSpace(event);
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [spinning]);

  const won = outcome && outcome.multiplier > 0;
  const winningLines = slotLines.filter((line) => outcome?.lineWins.some((win) => win.id === line.id));
  const hit = (column: number, row: number) => winningLines.some((line) => line.rows[column] === row);
  const reelCount = stopped.filter(Boolean).length;

  return (
    <div className={styles.slots} data-cabinet={machineId}>
      <Link to="/finance/casino/slots" className={styles.back}><ArrowLeft size={16} aria-hidden="true" /> 台を選び直す</Link>
      <div className={styles.playLayout}>
        <section className={`${styles.machine} ${won ? styles.machineWin : ''} ${outcome && outcome.multiplier >= 20 ? styles.machineJackpot : ''}`} data-spinning={spinning} aria-labelledby="slot-machine-title">
          <div className={styles.plaque}>
            <h2 id="slot-machine-title">{machine.name}</h2>
            <p>{machine.description}</p>
          </div>
          <div className={styles.display}>
            <span>中央・両斜め</span>
            <span role="status">{spinning ? `${reelCount} / 3 停止` : outcome ? (winningLines.length ? `${winningLines.length} ライン的中` : '当たりなし') : '回転待ち'}</span>
          </div>
          <div className={styles.lamps} aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
          <div className={styles.window}>
            {[0, 1, 2].map((ri) => (
              <button
                key={ri}
                type="button"
                className={styles.reel}
                onClick={() => stopCol(ri)}
                disabled={stopped[ri] || !resultReady}
                aria-label={stopped[ri] ? `リール${ri + 1}、上から ${reels[ri].map((symbol) => symbolLabels[symbol]).join('、')}` : `リール窓${ri + 1}を止める`}
              >
                {!stopped[ri] ? (
                  <div className={styles.strip} style={{ animationDuration: `${0.32 + ri * 0.04}s` }}>
                    {[...strips[ri], ...strips[ri]].map((s, i) => <span key={i} className={styles.cell}><ReelSymbol value={s} /></span>)}
                  </div>
                ) : (
                  <div className={`${styles.stack} ${spinning || outcome ? styles.settle : ''}`}>
                    {reels[ri].map((s, row) => (
                      <span key={row} className={`${styles.cell} ${hit(ri, row) ? styles.cellHit : ''}`}><ReelSymbol value={s} /></span>
                    ))}
                  </div>
                )}
              </button>
            ))}
            <div className={styles.paylines} aria-hidden="true">
              {slotLines.map((line) => <span key={line.id} data-line={line.id} data-hit={winningLines.includes(line)} />)}
            </div>
            <div className={styles.shadeTop} aria-hidden="true" />
            <div className={styles.shadeBottom} aria-hidden="true" />
          </div>

          <div className={styles.stops}>
            {[0, 1, 2].map((ri) => (
              <button
                key={ri}
                type="button"
                className={`${styles.stopBtn} ${resultReady && !stopped[ri] ? styles.stopLive : ''}`}
                onClick={() => stopCol(ri)}
                disabled={!spinning || stopped[ri] || !resultReady}
                aria-label={`リール${ri + 1}${stopped[ri] ? ' 停止済み' : 'を止める'}`}
              >
                <Square size={12} aria-hidden="true" /> {stopped[ri] ? '停止済み' : '止める'}
              </button>
            ))}
          </div>
          <p className={styles.shortcut}><kbd>Space</kbd> キーで左から順に停止</p>
        </section>

        <div className={styles.actionColumn}>
          {outcome && !spinning && (
            won
              ? <ResultBanner kind="win" big={outcome.multiplier >= 20} title={`${outcome.multiplier}倍の当たり`} sub={`${winningLines.map((line) => line.label).join('・')} ／ 払戻 ¥${outcome.payout.toLocaleString()}`} amount={outcome.payout - outcome.bet} />
              : <ResultBanner kind="lose" title="ハズレ" sub="もう一度回してみよう" amount={-outcome.bet} />
          )}

          <section className={`${kit.panel} ${styles.controls}`}>
            <BetSelector value={bet} onChange={setBet} disabled={spinning} />
            {spinning ? (
              <button className={`${kit.secondary} ${kit.block}`} onClick={stopNext} disabled={!resultReady || reelCount === 3} aria-keyshortcuts="Space">
                {!resultReady ? '回転中…' : reelCount === 3 ? '結果を確認中…' : '次のリールを止める'}
              </button>
            ) : (
              <button className={`${kit.primary} ${kit.block}`} onClick={spin} disabled={bet <= 0 || bet > balance}>
                <Play size={17} aria-hidden="true" /> リールを回す
              </button>
            )}
            <details className={styles.payTable}>
              <summary>{machine.name}の配当表</summary>
              <p className={styles.lineRules}>中央と両斜めを判定します。複数ラインが当たった場合は、最も高い配当を適用します。</p>
              <div className={styles.pays}>
                {[{ count: 3, rules: machine.triples }, { count: 2, rules: machine.pairs }].flatMap(({ count, rules }) =>
                  rules.map(({ symbols, multiplier }) => (
                    <span key={`${count}-${multiplier}`}>
                      <em>{symbols ? symbols.map((symbol) => symbolLabels[symbol]).join(' または ') : count === 3 ? 'その他の同じ絵柄' : 'すべての同じ絵柄'} ×{count}</em>
                      <b>×{multiplier}</b>
                    </span>
                  )),
                )}
              </div>
            </details>
          </section>
        </div>
      </div>
    </div>
  );
}
