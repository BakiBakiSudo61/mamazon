import { ArrowLeft, ArrowUpRight, Grid3X3, Play, Repeat, Sparkles, Square, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { slotLines, slotMachineIds, slotMachines, slotSymbols, type SlotBoard, type SlotMachineId, type SlotSpin, type SlotSymbol } from '../../../shared/slots';
import { api } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import { useUIStore } from '../../stores/uiStore';
import { GameHeader } from './ui/GameHeader';
import { BetSelector } from './ui/BetSelector';
import dock from './ui/MobileDock.module.css';
import { showOnPhone } from './ui/showOnPhone';
import { ResultBanner } from './ui/ResultBanner';
import { AnimatedNumber } from './ui/AnimatedNumber';
import { useSlotSound } from './useSlotSound';
import { coinBurst, cutIn, ensureCasinoFonts, flash, popText, shake } from './fx/casinoFx';
import kit from './ui/kit.module.css';
import styles from './Slots.module.css';
import { cyberOverrideId, cyberOverrideName } from '../../../shared/cyberSlot';
import { CyberPreview } from './cyber/CyberSymbols';
import { MeltdownPreview } from './meltdown/MeltdownSymbols';
import { meltdownId, meltdownName } from './meltdown/meltdownSlot';

const symbolLabels: Record<SlotSymbol, string> = {
  '🍎': 'りんご', '🍇': 'ぶどう', '🍒': 'チェリー', '🔔': 'ベル', '💎': 'ダイヤ', '7️⃣': 'セブン',
};
const displaySymbols: Record<SlotMachineId, SlotSymbol[]> = {
  classic: ['🔔', '7️⃣', '💎'], ruby: ['🍎', '🍇', '🍒'], cosmic: ['💎', '7️⃣', '💎'],
};
const rnd = () => slotSymbols[Math.floor(Math.random() * slotSymbols.length)];
const winLabels = { hit: '的中', big: '大当たり', jackpot: 'ジャックポット' };
const winDurations = { hit: 550, big: 960, jackpot: 1450 };
type WinTier = keyof typeof winLabels;
/** オートの回数。Infinity は止めるまで回し続ける */
const autoCounts = [10, 30, Infinity] as const;
const autoLabel = (count: number) => count === Infinity ? '無制限' : `${count}回`;

function winTier(multiplier: number, maximum: number): WinTier {
  return multiplier === maximum ? 'jackpot' : multiplier >= 10 ? 'big' : 'hit';
}

function WinEffect({ tier }: { tier: Exclude<WinTier, 'hit'> }) {
  return (
    <div className={styles.celebration} data-tier={tier} aria-hidden="true">
      <div className={styles.winHalo} />
      {Array.from({ length: 12 }, (_, index) => <i key={index} style={{ '--spark': index } as CSSProperties} />)}
    </div>
  );
}

function SlotWinResult({ tier, spin }: { tier: WinTier; spin: SlotSpin & { bet: number } }) {
  const net = spin.payout - spin.bet;
  const Icon = tier === 'hit' ? Sparkles : Trophy;
  return (
    <section className={styles.winReceipt} data-tier={tier} aria-label="スロットの結果">
      <span role="status" className={styles.srOnly}>{winLabels[tier]}。{spin.multiplier}倍。払い戻し {spin.payout.toLocaleString('ja-JP')}円。</span>
      <div className={styles.winReceiptTitle}><Icon size={19} aria-hidden="true" /><strong>{winLabels[tier]}</strong><span>×{spin.multiplier}</span></div>
      <div className={styles.winCash} aria-hidden="true"><span>払い戻し</span><AnimatedNumber value={spin.payout} initialValue={0} prefix="¥" duration={winDurations[tier]} /></div>
      <p className={styles.net}>差引 <b>{net >= 0 ? '+' : '−'}¥{Math.abs(net).toLocaleString('ja-JP')}</b></p>
      <ul className={styles.winsByLine} aria-label="的中したライン">
        {slotLines.flatMap((line) => {
          const result = spin.lineWins.find((winner) => winner.id === line.id);
          return result ? [<li key={line.id} data-best={result.multiplier === spin.multiplier}>{line.label} ×{result.multiplier}</li>] : [];
        })}
      </ul>
    </section>
  );
}

function ReelSymbol({ value }: { value: SlotSymbol }) {
  const index = slotSymbols.indexOf(value);
  return <span className={styles.symbol} aria-hidden="true" style={{ backgroundPosition: `${index % 3 * 50}% ${index >= 3 ? 100 : 0}%` }} />;
}

/** 2本止まった時点で、残り1本しだいで3つ揃うラインがあるか */
function reachLines(board: SlotBoard, stopped: boolean[]) {
  if (stopped.filter(Boolean).length !== 2) return [];
  const open = stopped.indexOf(false);
  return slotLines.filter((line) => {
    const [a, b] = [0, 1, 2].filter((column) => column !== open);
    return board[a][line.rows[a]] === board[b][line.rows[b]];
  });
}

const specialCabinets = [
  { id: cyberOverrideId, name: cyberOverrideName, description: '5ラインの電脳スロット。ファイナンス残高をクレジットに交換して遊ぶ。', Preview: CyberPreview },
  { id: meltdownId, name: meltdownName, description: 'ファイナンス残高の割合を賭けるハイリスク台。最低BET 100 pt。', Preview: MeltdownPreview },
];

export function SlotSelection() {
  return (
    <div className={styles.slots}>
      <GameHeader icon={Grid3X3} title="スロットを選ぶ" desc={`絵柄と配当が異なる${slotMachineIds.length + specialCabinets.length}台から選べます。`} />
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
        {specialCabinets.map(({ id, name, description, Preview }) => (
          <Link to={`/finance/casino/slots/${id}`} className={styles.cabinetChoice} data-cabinet={id} key={id}>
            <div className={styles.cabinetPreview} aria-hidden="true"><Preview /></div>
            <div className={styles.cabinetCopy}>
              <h2>{name}</h2>
              <p>{description}</p>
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
  const maximum = Math.max(...machine.triples.map((rule) => rule.multiplier));
  const { soundOn, prepareSound, playSound, toggleSound } = useSlotSound();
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
  const machineRef = useRef<HTMLElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const [reach, setReach] = useState<number | null>(null);
  const [autoCount, setAutoCount] = useState<number>(autoCounts[0]);
  /** オートの残り回数。null はオフ */
  const [autoLeft, setAutoLeft] = useState<number | null>(null);
  const autoOn = useRef(false);
  useEffect(() => { autoOn.current = autoLeft !== null; }, [autoLeft]);

  useEffect(() => { ensureCasinoFonts(); }, []);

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
    playSound('stop', ri);
    shake(windowRef.current, 3, 160);

    /* 2本目で揃いそうならリーチ演出。最後のリールを光らせて煽る */
    const lines = reachLines(res.board, stoppedRef.current);
    if (lines.length) {
      const open = stoppedRef.current.indexOf(false);
      setReach(open);
      cutIn('リーチ！', { tone: 'gold', size: 'small', sub: lines.length > 1 ? `${lines.length}ライン` : lines[0].label, duration: 900 });
      playSound('reach');
      if (autoTimers.current[open]) {
        clearTimeout(autoTimers.current[open]!);
        autoTimers.current[open] = setTimeout(() => stopCol(open), autoOn.current ? 1500 : 7000);
      }
    } else if (stoppedRef.current.every(Boolean) === false) {
      setReach(null);
    }

    if (stoppedRef.current.every(Boolean)) {
      pendingRef.current = null;
      setReach(null);
      settleTimer.current = setTimeout(() => {
        settleTimer.current = undefined;
        spinLock.current = false;
        setOutcome({ ...res, bet: betRef.current });
        setSpinning(false);
        setResultReady(false);
        if (res.multiplier > 0) {
          const tier = winTier(res.multiplier, maximum);
          playSound(tier);
          celebrate(tier, res.multiplier, res.payout);
        }
        fetchMe();
      }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380);
    }
  };

  /* 当たりの強さに応じて、ポップ → カットイン → 画面フラッシュ＋コイン、と段階的に盛る */
  const celebrate = (tier: WinTier, multiplier: number, payout: number) => {
    const target = windowRef.current;
    popText(target, `+¥${payout.toLocaleString('ja-JP')}`, { tone: 'good', size: tier === 'hit' ? 26 : 34 });
    if (tier === 'hit') { coinBurst(target, 10, { spread: .7 }); return; }
    if (tier === 'jackpot') {
      flash('#ffe8a3', .8);
      shake(machineRef.current, 10, 520);
    } else {
      flash('#fff', .45);
    }
    coinBurst(target, tier === 'jackpot' ? 40 : 24, { spread: tier === 'jackpot' ? 1.6 : 1.1, confetti: tier === 'jackpot' });
    cutIn(tier === 'jackpot' ? 'JACKPOT!!' : '大当たり！', { tone: 'gold', sub: `×${multiplier}`, duration: tier === 'jackpot' ? 2000 : 1500 });
  };

  const spin = async () => {
    if (bet <= 0 || bet > balance || spinLock.current) return;
    spinLock.current = true;
    prepareSound();
    playSound('spin');
    betRef.current = bet;
    stoppedRef.current = [false, false, false];
    setStopped([false, false, false]);
    setSpinning(true);
    setResultReady(false);
    setOutcome(null);
    setReach(null);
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
      // オート中は左から順に自動停止。通常時は止め忘れの保険
      [0, 1, 2].forEach((ri) => {
        autoTimers.current[ri] = setTimeout(() => stopCol(ri), autoOn.current ? 550 + ri * 380 : 6000 + ri * 1200);
      });
    } catch (err) {
      spinLock.current = false;
      if (!active.current) return;
      stoppedRef.current = [true, true, true];
      setStopped([true, true, true]);
      setSpinning(false);
      setAutoLeft(null);
      addToast({ type: 'error', message: err instanceof Error ? err.message : 'エラーが発生しました' });
    }
  };

  const stopNext = () => {
    const i = stoppedRef.current.findIndex((s) => !s);
    if (i >= 0) stopCol(i);
  };

  const startAuto = () => {
    if (bet <= 0 || bet > balance) return;
    setAutoLeft(autoCount);
    void spin();
  };

  /* オート：結果が出たら少し見せてから次を回す。残高不足・回数切れで止まる */
  const continueAuto = useEffectEvent(() => {
    if (autoLeft === null || !outcome) return;
    const left = autoLeft - 1;
    if (left <= 0 || bet <= 0 || bet > balance) {
      setAutoLeft(null);
      return;
    }
    setAutoLeft(left);
    void spin();
  });
  useEffect(() => {
    if (autoLeft === null || spinning || !outcome) return;
    const timer = setTimeout(continueAuto, outcome.multiplier >= 10 ? 2800 : outcome.multiplier > 0 ? 1600 : 900);
    return () => clearTimeout(timer);
  }, [autoLeft, spinning, outcome]);

  /* Enter：待機中は回す、回転中は次のリールを止める（ボタンや入力欄にフォーカスがあるときはそちらを優先） */
  const onEnter = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && autoLeft !== null) { setAutoLeft(null); return; }
    if (event.key !== 'Enter' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || event.defaultPrevented) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest('button, input, textarea, select, summary, a, [role="textbox"]'))) return;
    event.preventDefault();
    if (event.repeat) return;
    if (spinning) stopNext();
    else if (autoLeft === null) void spin();
  });
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => onEnter(event);
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, []);

  const onSpace = useEffectEvent((event: KeyboardEvent) => {
    if (event.code !== 'Space' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || event.defaultPrevented) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, summary, a, [role="textbox"], [data-slot-sound]'))) return;
    event.preventDefault();
    if (!event.repeat) stopNext();
  });

  useEffect(() => {
    if (!spinning) return;
    const handleKey = (event: KeyboardEvent) => onSpace(event);
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [spinning]);

  const tier = outcome && outcome.multiplier > 0 ? winTier(outcome.multiplier, maximum) : null;
  const winningLines = slotLines.filter((line) => outcome?.lineWins.some((win) => win.id === line.id));
  const hit = (column: number, row: number) => winningLines.some((line) => line.rows[column] === row);
  const reelCount = stopped.filter(Boolean).length;

  return (
    <div className={styles.slots} data-cabinet={machineId}>
      <div className={styles.toolbar}>
        <Link to="/finance/casino/slots" className={styles.back}><ArrowLeft size={16} aria-hidden="true" /> 台を選び直す</Link>
        <button type="button" data-slot-sound aria-pressed={soundOn} className={styles.sound} onClick={toggleSound}>
          {soundOn ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />} 効果音 {soundOn ? 'ON' : 'OFF'}
        </button>
      </div>
      <div className={styles.playLayout}>
        <section ref={machineRef} className={styles.machine} data-win={tier ?? undefined} data-spinning={spinning} data-reach={reach !== null} aria-labelledby="slot-machine-title">
          <div className={styles.marquee} aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ '--bulb': index } as CSSProperties} />)}</div>
          <div className={styles.plaque}>
            <h2 id="slot-machine-title">{machine.name}</h2>
            <p>{machine.description}</p>
          </div>
          <div className={styles.display}>
            <span>中央・両斜め</span>
            <span role="status">{spinning && reach !== null ? 'リーチ！' : spinning ? `${reelCount} / 3 停止` : outcome ? (winningLines.length ? `${winningLines.length} ライン的中` : '当たりなし') : '回転待ち'}</span>
          </div>
          <div className={styles.lamps} aria-hidden="true">{Array.from({ length: 11 }, (_, index) => <i key={index} style={{ '--lamp': index } as CSSProperties} />)}</div>
          <div className={styles.window} ref={windowRef}>
            {[0, 1, 2].map((ri) => (
              <button
                key={ri}
                type="button"
                className={styles.reel}
                data-stopping={spinning && stopped[ri]}
                data-reach={reach === ri}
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
              {slotLines.map((line) => (
                <span key={line.id} data-line={line.id} data-hit={winningLines.includes(line)}
                  style={{ animationDelay: `${Math.max(0, winningLines.indexOf(line)) * 90}ms` }} />
              ))}
            </div>
            <div className={styles.shadeTop} aria-hidden="true" />
            <div className={styles.shadeBottom} aria-hidden="true" />
            {outcome && (tier === 'big' || tier === 'jackpot') && <WinEffect tier={tier} />}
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
          <p className={styles.shortcut}><kbd>Enter</kbd> で回す・<kbd>Space</kbd> / <kbd>Enter</kbd> で左から順に停止</p>
        </section>

        <div className={styles.actionColumn}>
          <section className={`${kit.panel} ${styles.controls}`}>
            <BetSelector value={bet} onChange={setBet} disabled={spinning || autoLeft !== null} />
            <div className={dock.bar}>
              {autoLeft !== null ? (
                <button type="button" className={`${kit.danger} ${kit.block}`} onClick={() => setAutoLeft(null)} aria-keyshortcuts="Escape">
                  <Square size={14} aria-hidden="true" /> オートを止める <kbd className={styles.autoKey}>Esc</kbd>
                </button>
              ) : spinning ? (
                <button className={`${kit.secondary} ${kit.block}`} onClick={stopNext} disabled={!resultReady || reelCount === 3} aria-keyshortcuts="Space Enter">
                  {!resultReady ? '回転中…' : reelCount === 3 ? '結果を確認中…' : '次のリールを止める'}
                </button>
              ) : (
                <button className={`${kit.primary} ${kit.block}`} onClick={() => { showOnPhone(machineRef.current); void spin(); }} disabled={bet <= 0 || bet > balance} aria-keyshortcuts="Enter">
                  <Play size={17} aria-hidden="true" /> {`¥${bet.toLocaleString('ja-JP')} で回す`}
                </button>
              )}
            </div>
            <div className={styles.auto} data-on={autoLeft !== null}>
              <div className={styles.autoHead}>
                <span><Repeat size={15} aria-hidden="true" /> オート</span>
                {autoLeft !== null && <span role="status" className={styles.autoLeft}>{autoLeft === Infinity ? '回し続けています' : `残り ${autoLeft - 1} 回`}</span>}
              </div>
              {autoLeft === null ? (
                <div className={styles.autoRow}>
                  <div className={styles.autoCounts} role="group" aria-label="オートの回数">
                    {autoCounts.map((count) => (
                      <button type="button" key={count} aria-pressed={autoCount === count} onClick={() => setAutoCount(count)}>{autoLabel(count)}</button>
                    ))}
                  </div>
                  <button type="button" className={`${kit.secondary} ${styles.autoStart}`} onClick={() => { showOnPhone(machineRef.current); startAuto(); }} disabled={spinning || bet <= 0 || bet > balance}>開始</button>
                </div>
              ) : null}
              <p className={styles.autoNote}>残高が足りなくなると自動的に止まります。</p>
            </div>
            <details className={styles.payTable}>
              <summary>{machine.name}の配当表</summary>
              <p className={styles.lineRules}>中央と両斜めを判定します。複数ラインが当たった場合は、最も高い配当を適用します。</p>
              <div className={styles.pays}>
                {[{ count: 3, rules: machine.triples }, { count: 2, rules: machine.pairs }].flatMap(({ count, rules }) =>
                  rules.map(({ symbols, multiplier }) => (
                    <span key={`${count}-${multiplier}`}>
                      <em>{symbols ? symbols.map((symbol) => symbolLabels[symbol]).join(' または ') : 'その他の同じ絵柄'} {count === 3 ? '×3' : '左から×2'}</em>
                      <b>×{multiplier}</b>
                    </span>
                  )),
                )}
              </div>
            </details>
          </section>
          {/* 結果は操作パネルの下。上に差し込むとオート中にボタンの位置が毎回ずれて押せなくなる */}
          {outcome && !spinning && (
            tier ? <SlotWinResult tier={tier} spin={outcome} />
              : <ResultBanner kind="lose" title="ハズレ" amount={-outcome.bet} />
          )}
        </div>
      </div>
    </div>
  );
}
