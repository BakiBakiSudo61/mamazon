import { ArrowLeft, Play, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../api/client';
import { useAuthStore } from '../../../stores/authStore';
import { reelCells, reelSettleTime, useSlotReelMotion, type ReelMotion } from '../useSlotReelMotion';
import { useSlotSound } from '../useSlotSound';
import { MeltdownSymbolArt } from './MeltdownSymbols';
import { fiveSlotLines } from '../../../../shared/slots';
import {
  betRates, leverages, loadStats, marginRates, meltdownName, minimumBet, returnRates, saveStats, stakeFor, symbolById, symbols, yen,
  type BetRate, type Leverage, type MeltdownSpinWire, type MeltdownStats, type MeltdownSymbol,
} from './meltdownSlot';
import styles from './AllInMeltdown.module.css';
import dock from '../ui/MobileDock.module.css';
import { showOnPhone } from '../ui/showOnPhone';
import { coinBurst, crackOn, cutIn, ensureCasinoFonts, flash, popText, shake } from '../fx/casinoFx';

const columns = [0, 1, 2] as const;
const demo = [[symbols[4], symbols[0], symbols[3]], [symbols[2], symbols[1], symbols[5]], [symbols[6], symbols[3], symbols[0]]];
const strips = columns.map((column) => symbols.map((_, index) => symbols[(index * 3 + column * 2) % symbols.length]));
const reducedMotion = '(prefers-reduced-motion: reduce)';
const candleLevels = [20, 27, 23, 31, 29, 37, 30, 40, 38, 47, 42, 52];
/** 筐体上部を流れる架空の相場ティッカー（装飾） */
const tickers = [
  ['MMZN', '▲', '+12.4%'], ['YOLO', '▼', '−38.1%'], ['GACHA', '▲', '+777%'], ['DEBT', '▲', '+250%'],
  ['HODL', '▼', '−99.9%'], ['MOON', '▲', '+1,000%'], ['RAMEN', '▼', '−4.2%'], ['FOMO', '▲', '+66.6%'],
] as const;

function Ticker() {
  const row = tickers.map(([name, arrow, change]) => (
    <span key={name} data-up={arrow === '▲'}><b>{name}</b> {arrow} {change}</span>
  ));
  return <div className={styles.ticker} aria-hidden="true"><div>{row}{row}</div></div>;
}

type MeltdownSpin = ReturnType<typeof fromWire>;

/** サーバーの結果を画面で使う形（図柄オブジェクトとbigint）にする */
function fromWire(wire: MeltdownSpinWire) {
  const symbol = (id: string) => symbolById(id) ?? symbols[0];
  return {
    board: wire.board.map((reel) => reel.map(symbol)),
    symbol: wire.symbol ? symbolById(wire.symbol) : undefined,
    line: wire.line === null ? undefined : fiveSlotLines[wire.line],
    rate: wire.rate, leverage: wire.leverage, liquidation: wire.liquidation,
    stake: BigInt(wire.stake), payout: BigInt(wire.payout), seized: BigInt(wire.seized), margin: BigInt(wire.margin),
    miracle: BigInt(wire.miracle), tax: BigInt(wire.tax), before: BigInt(wire.before), balance: BigInt(wire.balance),
  };
}

type Round = {
  spin: MeltdownSpin;
  phase: 'rolling' | 'chart' | 'landing' | 'stamp' | 'miracle' | 'result';
  stopped: number;
};

function MeltdownReel({ column, result, highlight, motion, reduced, slow }: {
  column: number;
  result: readonly MeltdownSymbol[];
  highlight?: number;
  motion: ReelMotion;
  reduced: boolean;
  slow: boolean;
}) {
  const strip = strips[column];
  const [shown, setShown] = useState(result);
  if (motion === 'still' && shown !== result) setShown(result);
  const track = useSlotReelMotion(motion, reduced, column, 0, result.length, strip.length, slow);
  return (
    <div role="group" aria-label={`リール ${column + 1}`} className={styles.reel}>
      {motion === 'still' ? result.map((symbol, row) => (
        <div key={row} className={styles.cell} data-hit={highlight === row}><MeltdownSymbolArt symbol={symbol} /></div>
      )) : (
        <div ref={track} className={styles.track} aria-hidden="true">
          {reelCells(result, strip, shown).map((symbol, index) => (
            <div key={index} className={styles.cell}><MeltdownSymbolArt symbol={symbol} decorative /></div>
          ))}
        </div>
      )}
    </div>
  );
}

function CrashChart({ rebound, liquidation }: { rebound: boolean; liquidation: boolean }) {
  return (
    <div className={styles.chart} data-rebound={rebound} data-liquidation={liquidation} role="status">
      <strong>{rebound ? '底打ち反転！' : '暴落チャート'}</strong>
      <div className={styles.candles} aria-hidden="true">
        {candleLevels.map((level, index) =>
          <i key={index} style={{ '--level': `${level}%`, '--size': `${12 + index % 4 * 4}%` } as CSSProperties} />,
        )}
        <i className={styles.lastCandle} />
      </div>
    </div>
  );
}

function Bankrupt({ stats }: { stats: MeltdownStats }) {
  const survival = Math.max(0, (stats.endedAt ?? 0) - (stats.startedAt ?? 0)) / 1000;
  return (
    <section className={styles.receipt} aria-label={stats.endedAt === null ? '残高不足' : '破産証明書'}>
      {stats.endedAt === null ? (
        <h3>ファイナンス残高が最低BETに届きません</h3>
      ) : (
        <>
          <h3>破産証明書</h3>
          <strong className={styles.receiptStamp}>強制ロスカット <small>BANKRUPT</small></strong>
          <dl>
            <div><dt>生存時間</dt><dd>{survival.toFixed(1)}秒</dd></div>
            <div><dt>溶かした総額</dt><dd>{yen(stats.lost)}</dd></div>
            <div><dt>最高残高</dt><dd>{yen(stats.peak)}</dd></div>
          </dl>
        </>
      )}
      <p>このスロットはファイナンス残高を直接賭けます。最低BETは {yen(minimumBet)} です。</p>
      <Link className={styles.primary} to="/finance">ファイナンスで残高を増やす</Link>
    </section>
  );
}

function SpinReceipt({ spin }: { spin: MeltdownSpin }) {
  const totalWon = spin.payout + spin.miracle;
  const net = spin.balance - spin.before;
  return (
    <section className={styles.spinResult} aria-label="スピン結果">
      <h3 aria-live="polite">{spin.miracle > 0n ? 'MIRACLE REVERSAL' : spin.symbol?.label ?? 'ハズレ'}</h3>
      <dl>
        <div><dt>BET</dt><dd>{yen(spin.stake)}</dd></div>
        {spin.seized > 0n && <div><dt>没収</dt><dd>{yen(-spin.seized)}</dd></div>}
        {spin.margin > 0n && <div><dt>追証</dt><dd>{yen(-spin.margin)}</dd></div>}
        {totalWon > 0n && <div><dt>払い出し</dt><dd>{yen(totalWon)}</dd></div>}
        {spin.tax > 0n && <div><dt>税金</dt><dd>{yen(-spin.tax)}</dd></div>}
        <div><dt>差し引き</dt><dd>{`${net > 0n ? '+' : ''}${yen(net)}`}</dd></div>
      </dl>
    </section>
  );
}

export function AllInMeltdown({ storageKey }: { storageKey: string }) {
  const { user, fetchMe } = useAuthStore();
  const [stats, setStats] = useState(() => loadStats(storageKey));
  const [round, setRound] = useState<Round | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [rate, setRate] = useState<BetRate>(50);
  const [leverage, setLeverage] = useState<Leverage>(1);
  const [reduceEffects, setReduceEffects] = useState(false);
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia(reducedMotion).matches);
  const locked = useRef(false);
  const { soundOn, prepareSound, playSound, toggleSound } = useSlotSound();
  const reduced = systemReduced || reduceEffects;
  const active = round !== null && round.phase !== 'result';
  const result = round?.phase === 'result' ? round.spin : null;
  const stored = Number(user?.finance_balance ?? 0);
  /* 演出中はスピン前の残高を見せ、結果が出た時点で新しい残高に切り替える */
  const balance = active ? round.spin.before : result ? result.balance
    : BigInt(Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0);
  const stake = stakeFor(balance, rate);
  const canPlay = stake >= minimumBet && !pending && !!user;
  const needsRecovery = !active && !pending && !!user && balance < minimumBet;
  const danger = balance > 0n && stats.peak > 0n && balance * 5n < stats.peak;
  const board = round?.spin.board ?? demo;
  const slow = round?.spin.rate === 100 && round.stopped >= 2 && active && !reduced;
  const falling = !!result && result.balance < result.before;

  useEffect(() => {
    const media = window.matchMedia(reducedMotion);
    const update = (event: MediaQueryListEvent) => setSystemReduced(event.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const beat = useEffectEvent(() => playSound('heartbeat'));
  const heartInterval = balance * 10n < stats.peak ? 720 : 1200;
  useEffect(() => {
    if (!danger || !soundOn || active) return;
    const timer = window.setInterval(beat, heartInterval);
    return () => window.clearInterval(timer);
  }, [active, danger, heartInterval, soundOn]);

  function finish(current: Round) {
    setRound({ ...current, phase: 'result', stopped: 3 });
    void fetchMe();
    if (current.phase !== 'stamp' && current.phase !== 'miracle') {
      const { spin } = current;
      if (spin.miracle > 0n || spin.symbol?.id === 'god') playSound('jackpot');
      else if (spin.liquidation) playSound('liquidation');
      else if (spin.payout > 0n) playSound('hit');
    }
    locked.current = false;
  }

  function record(spin: MeltdownSpin, now: number) {
    const peak = [stats.peak, spin.before, spin.balance].reduce((high, value) => value > high ? value : high);
    const next: MeltdownStats = {
      startedAt: stats.startedAt ?? now,
      endedAt: spin.balance < minimumBet ? now : null,
      initial: stats.startedAt === null ? spin.before : stats.initial,
      lost: stats.lost + (spin.before > spin.balance ? spin.before - spin.balance : 0n),
      peak,
    };
    saveStats(storageKey, next);
    setStats(next);
  }

  /** startedAt はクリック時刻（Date.now 相当の値をイベントから受け取る） */
  async function start(startedAt: number) {
    if (locked.current || !canPlay) return;
    locked.current = true;
    setError('');
    setRound(null);
    setPending(true);
    prepareSound();
    playSound('metalSpin');
    if (!reduced && (rate === 100 || leverage >= 100)) {
      cutIn(rate === 100 ? 'ALL-IN' : `レバレッジ ×${leverage}`, {
        theme: 'market', tone: 'bad', size: 'small', duration: 1000,
        sub: rate === 100 ? `全残高 ${yen(stake)} を投入` : '当たりは遠く、配当は大きく',
      });
    }
    try {
      const response = await api.post<{ spin: MeltdownSpinWire }>('/finance/gamble/slots/all-in-meltdown', { rate, leverage });
      const spin = fromWire(response.spin);
      record(spin, startedAt);
      setRound({ spin, phase: 'rolling', stopped: 0 });
    } catch (failure) {
      locked.current = false;
      setError(failure instanceof Error ? failure.message : 'スピンできませんでした。もう一度お試しください。');
      void fetchMe();
    } finally {
      setPending(false);
    }
  }

  const advance = useEffectEvent(() => {
    if (!round) return;
    const { phase, stopped, spin } = round;
    if (phase === 'rolling') {
      const next = stopped + 1;
      playSound('stop', stopped);
      if (next === 3) {
        if (reduced) finish(round);
        else setRound({ ...round, stopped: 3, phase: 'landing' });
      } else if (next === 2 && !reduced && (spin.liquidation || spin.symbol?.id === 'god' ||
        spin.symbol?.id === 'bull' || spin.symbol?.id === 'crash' || spin.symbol?.id === 'bill')) {
        playSound(spin.payout > 0n ? 'reach' : 'crash');
        setRound({ ...round, stopped: next, phase: 'chart' });
      } else setRound({ ...round, stopped: next });
    } else if (phase === 'chart') {
      setRound({ ...round, phase: 'rolling' });
    } else if (phase === 'landing') {
      if (spin.liquidation && !reduced) {
        playSound('liquidation');
        setRound({ ...round, phase: 'stamp' });
      } else finish(round);
    } else if (phase === 'stamp' && spin.miracle > 0n && !reduced) {
      playSound('jackpot');
      setRound({ ...round, phase: 'miracle' });
    } else finish(round);
  });

  useEffect(() => {
    if (!round || round.phase === 'result') return;
    const delays = {
      rolling: reduced ? 100 : round.stopped === 0 ? 420 : slow ? 760 : 380,
      chart: reduced ? 0 : 1150,
      landing: reduced ? 0 : reelSettleTime(2, symbols.length, slow),
      stamp: reduced ? 0 : 970,
      miracle: reduced ? 0 : 1200,
    };
    const timer = window.setTimeout(advance, delays[round.phase]);
    return () => window.clearTimeout(timer);
  }, [reduced, round, slow]);

  /* --- 演出：停止の衝撃、暴落チャート、ロスカットの判子、当たりと資産の増減を画面全体で見せる --- */
  const cabinetRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const balanceRef = useRef<HTMLDivElement>(null);
  const seen = useRef<{ spin: MeltdownSpin; phase: Round['phase']; stopped: number } | null>(null);
  useEffect(() => { ensureCasinoFonts(); }, []);
  useEffect(() => {
    if (!round) return;
    const before = seen.current?.spin === round.spin ? seen.current : null;
    seen.current = { spin: round.spin, phase: round.phase, stopped: round.stopped };
    if (reduced) return;
    const board = boardRef.current;
    const { spin } = round;
    if (round.phase !== 'result' && round.stopped > (before?.stopped ?? 0)) shake(board, round.stopped === 3 ? 5 : 3, 160);
    if (round.phase === before?.phase) return;
    if (round.phase === 'chart') {
      const up = spin.payout > 0n;
      flash(up ? '#39e27a' : '#ff1e27', .3);
      if (!up) shake(cabinetRef.current, 6, 400);
    } else if (round.phase === 'stamp') {
      flash('#b3121c', .7);
      crackOn(board, 1.8);
      shake(cabinetRef.current, 14, 620);
    } else if (round.phase === 'miracle') {
      /* 破産スタンプの上から画面がひび割れて砕け、金の紙吹雪で逆転 */
      crackOn(board, 2.4);
      crackOn(board, 1.6);
      shake(cabinetRef.current, 16, 500);
      window.setTimeout(() => flash('#ffe8a3', .9), 260);
      coinBurst(board, 54, { theme: 'market', spread: 1.7, confetti: true });
    } else if (round.phase === 'result') {
      const gained = spin.payout + spin.miracle;
      const net = spin.balance - spin.before;
      if (net !== 0n) popText(balanceRef.current, `${net > 0n ? '+' : ''}${yen(net)}`, { theme: 'market', tone: net > 0n ? 'good' : 'bad', size: 26 });
      if (spin.miracle > 0n) return;
      const id = spin.symbol?.id;
      if (id === 'god') {
        flash('#ffe8a3', .8);
        shake(cabinetRef.current, 10, 560);
        coinBurst(board, 50, { theme: 'market', spread: 1.6, confetti: true });
        cutIn('億り人', { theme: 'market', tone: 'gold', sub: `777 揃い // +${yen(gained)}`, duration: 2000 });
      } else if (id === 'bull') {
        flash('#39e27a', .4);
        coinBurst(board, 30, { theme: 'market', spread: 1.2 });
        cutIn('暴騰', { theme: 'market', tone: 'good', sub: `+${yen(gained)}`, duration: 1500 });
      } else if (gained > 0n) {
        coinBurst(board, 12, { theme: 'market', spread: .8 });
      } else if (id === 'skull' && !spin.liquidation) {
        cutIn('全額没収', { theme: 'market', tone: 'bad', sub: '破産ドクロ', duration: 1300 });
      } else if ((id === 'crash' || id === 'bill') && !spin.liquidation) {
        cutIn(id === 'crash' ? '大暴落' : '追証', { theme: 'market', tone: 'bad', size: 'small', sub: `${yen(-spin.seized)} 没収`, duration: 1100 });
      }
    }
  }, [reduced, round]);

  function toggleReduced() {
    setReduceEffects(!reduceEffects);
    if (!reduced && active && round) finish(round);
  }

  return (
    <section className={styles.game} data-reduced={reduced} aria-labelledby="meltdown-title">
      <div className={styles.toolbar}>
        <Link to="/finance/casino/slots"><ArrowLeft size={17} aria-hidden="true" /> 台を選び直す</Link>
        <div>
          <button type="button" aria-pressed={reduced} disabled={systemReduced} onClick={toggleReduced}>演出軽減</button>
          <button type="button" aria-pressed={soundOn} onClick={toggleSound}>
            {soundOn ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />} サウンド
          </button>
        </div>
      </div>
      {danger && !reduced && <div className={styles.dangerEdges} data-critical={balance * 10n < stats.peak} aria-hidden="true" />}
      <div className={styles.layout}>
        <div ref={cabinetRef} className={styles.cabinet} data-danger={danger} data-slow={slow}
          data-liquidation={round?.phase === 'stamp'}>
          <Ticker />
          <header className={styles.cabinetHeader}>
            <h2 id="meltdown-title">{meltdownName}</h2>
            <span>ファイナンス残高で勝負</span>
          </header>
          <div ref={balanceRef} className={styles.balance} role="status">
            <span>ファイナンス残高</span>
            <strong key={balance.toString()} data-falling={falling} data-debt={balance <= 0n}>
              {yen(balance)}
              {falling && !reduced && <span className={styles.drips} aria-hidden="true"><i /><i /><i /><i /></span>}
            </strong>
          </div>
          <div ref={boardRef} className={styles.boardFrame} data-phase={round?.phase ?? 'idle'}
            data-win={result ? result.miracle > 0n || result.symbol?.id === 'god' ? 'jackpot' : result.payout > 0n ? 'hit' : undefined : undefined}>
            <div className={styles.board} aria-label="3×3リール">
              {columns.map((column) => {
                const spinning = pending || (active && column >= round.stopped);
                const settling = active && !reduced && !spinning &&
                  (round.phase === 'rolling' || round.phase === 'chart' || round.phase === 'landing');
                return <MeltdownReel key={column} column={column} result={board[column]}
                  highlight={result?.line?.rows[column]} motion={spinning ? 'spin' : settling ? 'settle' : 'still'}
                  reduced={reduced} slow={slow && column === 2} />;
              })}
            </div>
            {round?.phase === 'chart' && <CrashChart rebound={round.spin.payout > 0n} liquidation={round.spin.liquidation} />}
            {round?.phase === 'stamp' && (
              <div className={styles.overlay} role="status">
                <strong className={styles.stamp}>強制ロスカット <small>BANKRUPT</small></strong>
              </div>
            )}
            {round?.phase === 'miracle' && (
              <div className={`${styles.overlay} ${styles.miracle}`} role="status">
                <strong>MIRACLE REVERSAL</strong>
                <span>×10,000</span>
                <div aria-hidden="true">{Array.from({ length: 18 }, (_, index) =>
                  <i key={index} style={{ '--angle': `${index * 20}deg` } as CSSProperties} />,
                )}</div>
              </div>
            )}
          </div>
          <div className={styles.boardFooter}>
            <span>5ライン（横3本・斜め2本）</span>
            {active || danger ? <strong>{slow ? 'ALL-IN' : active ? '抽選結果を表示中' : '最高残高の20%未満'}</strong> : null}
          </div>
        </div>
        <div className={styles.side}>
          {needsRecovery ? <Bankrupt stats={stats} /> : (
            <section className={styles.controls} aria-label="スロット操作">
              <fieldset disabled={active || pending}>
                <legend>BET（ファイナンス残高に対する割合）</legend>
                <div className={styles.betOptions}>
                  {betRates.map((option) => (
                    <button key={option} type="button" aria-pressed={option === rate} onClick={() => setRate(option)}>
                      {option === 100 ? 'ALL-IN (100%)' : `${option}%`}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset disabled={active || pending}>
                <legend>レバレッジ</legend>
                <div className={styles.leverageOptions}>
                  {leverages.map((option) => (
                    <button key={option} type="button" aria-pressed={option === leverage} onClick={() => setLeverage(option)}>×{option}</button>
                  ))}
                </div>
              </fieldset>
              <dl>
                <div><dt>1回のBET</dt><dd>{yen(stake)}</dd></div>
                <div><dt>当たりなし・デバフ時の追証</dt><dd>{yen(rate === 100 ? 0n : stake * BigInt(marginRates[leverage]) / 100n)}</dd></div>
                <div><dt>払い戻し率</dt><dd>{returnRates[rate]}%</dd></div>
              </dl>
              <p className={styles.minimum}>最低BET {yen(minimumBet)}</p>
              {!!user && stake < minimumBet && <p className={styles.warning}>BETが {yen(minimumBet)} 以上になる割合を選んでください。</p>}
              {error && <p className={styles.warning} role="alert">{error}</p>}
              <div className={dock.bar} style={{ '--dock-bg': '#140606f2', '--dock-edge': 'linear-gradient(180deg, #ff5a3c, #4a1410)' } as CSSProperties}>
                {active ? (
                  <button type="button" onClick={() => round && finish(round)}><SkipForward size={17} aria-hidden="true" /> SKIP</button>
                ) : (
                  <button type="button" className={styles.primary} disabled={!canPlay} onClick={(event) => { showOnPhone(boardRef.current); void start(Math.round(performance.timeOrigin + event.timeStamp)); }}>
                    <Play size={17} aria-hidden="true" /> {pending ? '抽選中…' : 'SPIN ' + yen(stake)}
                  </button>
                )}
              </div>
            </section>
          )}
          {result && <SpinReceipt spin={result} />}
          <details className={styles.payTable}>
            <summary>配当表とロスカットの条件</summary>
            <p>有効ラインで同じ図柄が3つ揃うと発動。勝ち配当はBET × 図柄倍率 × レバレッジです。</p>
            <p>レバレッジを上げると、勝ち図柄が揃う確率も同じ倍率で下がります。追証の分は当たりやすさで補正するので、払い戻し率はレバレッジに関係なく一定です。</p>
            <p>払い戻し率はBET割合が高いほど上がります（10%：{returnRates[10]}%／50%：{returnRates[50]}%／ALL-IN：{returnRates[100]}%）。この台の勝ち分には税金がかかりません。</p>
            <p>没収はBETを差し引いた後の残高に適用。デバフ図柄はBET割合に比例して出やすくなります。追証を引いて残高が0 ptになるとロスカットです。</p>
            <ul>{symbols.map((symbol) => (
              <li key={symbol.id}><MeltdownSymbolArt symbol={symbol} decorative /><span>{symbol.label}</span><strong>{symbol.rule}</strong></li>
            ))}</ul>
          </details>
        </div>
      </div>
    </section>
  );
}
