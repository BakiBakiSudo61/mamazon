import { ArrowLeft, Play, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useSlotReelMotion, type ReelMotion } from '../useSlotReelMotion';
import { useSlotSound } from '../useSlotSound';
import { MeltdownSymbolArt } from './MeltdownSymbols';
import {
  betRates, dishPay, dishesToRefinance, freshSession, leverages, loadMeltdown, marginRates, meltdownName, minimumBet,
  saveMeltdown, spinMeltdown, stakeFor, startingBalance, symbols, yen, type BetRate, type Leverage,
  type MeltdownSession, type MeltdownSpin, type MeltdownSymbol,
} from './meltdownSlot';
import styles from './AllInMeltdown.module.css';

const columns = [0, 1, 2] as const;
const demo = [[symbols[4], symbols[0], symbols[3]], [symbols[2], symbols[1], symbols[5]], [symbols[6], symbols[3], symbols[0]]];
const strips = columns.map((column) => symbols.map((_, index) => symbols[(index * 3 + column * 2) % symbols.length]));
const reducedMotion = '(prefers-reduced-motion: reduce)';
const candleLevels = [20, 27, 23, 31, 29, 37, 30, 40, 38, 47, 42, 52];
const reelStop = 320;
const allInStop = 780;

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
  const track = useSlotReelMotion(motion, reduced, column, slow ? allInStop : reelStop, result.length, strip.length, slow);
  return (
    <div role="group" aria-label={`リール ${column + 1}`} className={styles.reel}>
      {motion === 'still' ? result.map((symbol, row) => (
        <div key={row} className={styles.cell} data-hit={highlight === row}><MeltdownSymbolArt symbol={symbol} /></div>
      )) : (
        <div ref={track} className={styles.track} data-spinning={motion === 'spin'} aria-hidden="true">
          {[...result, ...strip, ...strip].map((symbol, index) => (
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

function Recovery({ session, onRefinance }: { session: MeltdownSession; onRefinance: (tips?: bigint) => void }) {
  const [washes, setWashes] = useState<number | null>(null);
  const tips = BigInt(washes ?? 0) * dishPay;
  const survival = Math.max(0, (session.endedAt ?? 0) - (session.startedAt ?? 0)) / 1000;
  return (
    <section className={styles.receipt} aria-label={session.endedAt === null ? '再挑戦' : '破産証明書'}>
      {session.endedAt === null ? (
        <>
          <h3>最低ベットに届きません</h3>
          <p>再融資で {yen(startingBalance)} から再挑戦できます。</p>
        </>
      ) : (
        <>
          <h3>破産証明書</h3>
          <strong className={styles.receiptStamp}>強制ロスカット <small>BANKRUPT</small></strong>
          <dl>
            <div><dt>生存時間</dt><dd>{survival.toFixed(1)}秒</dd></div>
            <div><dt>溶かした総額</dt><dd>{yen(session.lost)}</dd></div>
            <div><dt>最大借金額</dt><dd>{yen(session.maxDebt)}</dd></div>
          </dl>
        </>
      )}
      {washes !== null && (
        <div className={styles.dishes}>
          <p role="status">{washes} / {dishesToRefinance}皿 · 報酬 {yen(tips)}</p>
          <progress aria-label="皿洗いの進捗" value={washes} max={dishesToRefinance} />
          {washes < dishesToRefinance ? (
            <button type="button" onClick={() => setWashes((count) => Math.min((count ?? 0) + 1, dishesToRefinance))}>
              皿を洗う（+{yen(dishPay)}）
            </button>
          ) : <button type="button" onClick={() => onRefinance(tips)}>報酬付きで再融資</button>}
        </div>
      )}
      <button type="button" className={styles.primary} onClick={() => onRefinance()}>闇金から再融資（即リトライ）</button>
      {washes === null && <button type="button" onClick={() => setWashes(0)}>皿洗いモード</button>}
    </section>
  );
}

function SpinReceipt({ spin }: { spin: MeltdownSpin }) {
  const totalWon = spin.payout + spin.miracle;
  return (
    <section className={styles.spinResult} aria-label="スピン結果">
      <h3><span role="status">{spin.miracle > 0n ? 'MIRACLE REVERSAL' : spin.symbol?.label ?? 'ハズレ'}</span></h3>
      <dl>
        <div><dt>BET</dt><dd>{yen(spin.stake)}</dd></div>
        {spin.seized > 0n && <div><dt>没収</dt><dd>{yen(-spin.seized)}</dd></div>}
        {spin.margin > 0n && <div><dt>追証</dt><dd>{yen(-spin.margin)}</dd></div>}
        {totalWon > 0n && <div><dt>払い出し</dt><dd>{yen(totalWon)}</dd></div>}
        <div><dt>差し引き</dt><dd>{yen(totalWon - spin.stake - spin.seized - spin.margin)}</dd></div>
      </dl>
    </section>
  );
}

export function AllInMeltdown({ storageKey }: { storageKey: string }) {
  const [session, setSession] = useState(() => loadMeltdown(storageKey));
  const [round, setRound] = useState<Round | null>(null);
  const [rate, setRate] = useState<BetRate>(50);
  const [leverage, setLeverage] = useState<Leverage>(1);
  const [reduceEffects, setReduceEffects] = useState(false);
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia(reducedMotion).matches);
  const locked = useRef(false);
  const { soundOn, prepareSound, playSound, toggleSound } = useSlotSound();
  const reduced = systemReduced || reduceEffects;
  const active = round !== null && round.phase !== 'result';
  const result = round?.phase === 'result' ? round.spin : null;
  const stake = stakeFor(session.balance, rate);
  const canPlay = stake >= minimumBet;
  const needsRecovery = !active && session.balance < minimumBet;
  const danger = session.balance > 0n && session.balance * 5n < startingBalance;
  const board = round?.spin.board ?? demo;
  const slow = round?.spin.rate === 100 && round.stopped >= 2 && active && !reduced;
  const falling = !!result && result.payout + result.miracle < result.stake + result.seized + result.margin;

  useEffect(() => {
    const media = window.matchMedia(reducedMotion);
    const update = (event: MediaQueryListEvent) => setSystemReduced(event.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const beat = useEffectEvent(() => playSound('heartbeat'));
  const heartInterval = session.balance < startingBalance / 10n ? 720 : 1200;
  useEffect(() => {
    if (!danger || !soundOn || active) return;
    const timer = window.setInterval(beat, heartInterval);
    return () => window.clearInterval(timer);
  }, [active, danger, heartInterval, soundOn]);

  function finish(current: Round) {
    const next = current.spin.next.endedAt === null ? current.spin.next : { ...current.spin.next, endedAt: Date.now() };
    saveMeltdown(storageKey, next);
    setSession(next);
    setRound({ ...current, phase: 'result', stopped: 3 });
    if (current.phase !== 'stamp' && current.phase !== 'miracle') {
      const { spin } = current;
      if (spin.miracle > 0n || spin.symbol?.id === 'god') playSound('jackpot');
      else if (spin.liquidation) playSound('liquidation');
      else if (spin.payout > 0n) playSound('hit');
    }
    locked.current = false;
  }

  function start() {
    if (locked.current || !canPlay) return;
    const drawn = spinMeltdown(session, rate, leverage, Date.now());
    if (!drawn) return;
    locked.current = true;
    saveMeltdown(storageKey, drawn.next);
    prepareSound();
    playSound('metalSpin');
    setRound({ spin: drawn, phase: 'rolling', stopped: 0 });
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
      rolling: reduced ? 100 : round.stopped === 0 ? 540 : slow ? 670 : 320,
      chart: reduced ? 0 : 1150,
      landing: reduced ? 0 : slow ? allInStop : reelStop,
      stamp: reduced ? 0 : 970,
      miracle: reduced ? 0 : 1200,
    };
    const timer = window.setTimeout(advance, delays[round.phase]);
    return () => window.clearTimeout(timer);
  }, [reduced, round, slow]);

  function refinance(tips?: bigint) {
    const next = freshSession(tips);
    saveMeltdown(storageKey, next);
    setSession(next);
    setRound(null);
    setRate(50);
    setLeverage(1);
  }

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
      <div className={styles.layout}>
        <div className={styles.cabinet} data-danger={danger} data-slow={slow}
          data-liquidation={round?.phase === 'stamp'}>
          <header className={styles.cabinetHeader}>
            <h2 id="meltdown-title">{meltdownName}</h2>
            <span>仮想円・無料プレイ</span>
          </header>
          <div className={styles.balance} role="status">
            <span>仮想資産</span>
            <strong key={session.balance.toString()} data-falling={falling} data-debt={session.balance < 0n}>{yen(session.balance)}</strong>
          </div>
          <div className={styles.boardFrame}>
            <div className={styles.board} aria-label="3×3リール">
              {columns.map((column) => {
                const spinning = active && column >= round.stopped;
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
            {active || danger ? <strong>{slow ? 'ALL-IN' : danger ? '資産残り20%未満' : '抽選結果を表示中'}</strong> : null}
          </div>
        </div>
        <div className={styles.side}>
          {needsRecovery ? <Recovery session={session} onRefinance={refinance} /> : (
            <section className={styles.controls} aria-label="スロット操作">
              <fieldset disabled={active}>
                <legend>BET（資産に対する割合）</legend>
                <div className={styles.betOptions}>
                  {betRates.map((option) => (
                    <button key={option} type="button" aria-pressed={option === rate} onClick={() => setRate(option)}>
                      {option === 100 ? 'ALL-IN (100%)' : `${option}%`}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset disabled={active}>
                <legend>レバレッジ</legend>
                <div className={styles.leverageOptions}>
                  {leverages.map((option) => (
                    <button key={option} type="button" aria-pressed={option === leverage} onClick={() => setLeverage(option)}>×{option}</button>
                  ))}
                </div>
              </fieldset>
              <dl>
                <div><dt>1回のBET</dt><dd>{yen(stake)}</dd></div>
                <div><dt>当たりなし・デバフ時の追証</dt><dd>{yen(stake * BigInt(marginRates[leverage]) / 100n)}</dd></div>
              </dl>
              <p className={styles.minimum}>最低BET {yen(minimumBet)}</p>
              {!canPlay && <p className={styles.warning}>10億円以上になるBET割合を選んでください。</p>}
              {active ? (
                <button type="button" onClick={() => round && finish(round)}><SkipForward size={17} aria-hidden="true" /> SKIP</button>
              ) : (
                <button type="button" className={styles.primary} disabled={!canPlay} onClick={start}><Play size={17} aria-hidden="true" /> SPIN</button>
              )}
            </section>
          )}
          {result && <SpinReceipt spin={result} />}
          <details className={styles.payTable}>
            <summary>配当表とロスカットの条件</summary>
            <p>有効ラインで同じ図柄が3つ揃うと発動。勝ち配当はBET × 図柄倍率 × レバレッジ。</p>
            <p>没収はBETを差し引いた後の残高に適用。追証を引いて資産が0円以下になるとロスカットです。</p>
            <ul>{symbols.map((symbol) => (
              <li key={symbol.id}><MeltdownSymbolArt symbol={symbol} decorative /><span>{symbol.label}</span><strong>{symbol.rule}</strong></li>
            ))}</ul>
          </details>
        </div>
      </div>
    </section>
  );
}
