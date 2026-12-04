import { ArrowLeft, Play, Repeat, SkipForward, Square, Terminal, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { useSlotSound } from '../useSlotSound';
import { api } from '../../../api/client';
import { useAuthStore } from '../../../stores/authStore';
import { CyberExchange } from './CyberExchange';
import { CyberReel } from './CyberReel';
import { CyberSymbol } from './CyberSymbols';
import {
  cyberCreditRate, cyberOverrideName, lines, normal, symbols,
  type CyberAction, type CyberReceipt, type CyberWallet, type Mode, type SpinResult,
} from '../../../../shared/cyberSlot';
import { reelSettleTime } from '../useSlotReelMotion';
import { coinBurst, cutIn, ensureCasinoFonts, flash, popText, shake } from '../fx/casinoFx';

/** OVERCLOCK 中に画面端を流れるハッキングログ（装飾） */
const edgeLog = ['> inject payload', '0x7F3A..OK', 'bypass fw-04', 'sudo -s', 'TRACE: lost', '> dump /vault', 'ACK 200', 'cache sync', 'port 443 open', 'rootkit armed', '0xDEADBEEF', 'proxy hop 7'];
import styles from './CyberOverride.module.css';

const columns = [0, 1, 2] as const;
const demo = [[symbols[3], symbols[0], symbols[5]], [symbols[5], symbols[1], symbols[4]], [symbols[6], symbols[2], symbols[3]]];
const wagers = ['1', '3', '10', '30', '100', 'MAX'] as const;
const walletPath = '/finance/gamble/slots/cyber-override';
const reducedMotion = '(prefers-reduced-motion: reduce)';
/** 最後のリールが止まりきるまでの待ち時間 */
const stopDuration = reelSettleTime(2, symbols.length);
const rewriteDuration = 470;

type Round = {
  result: SpinResult;
  stage: 'freeze' | 'override' | 'rolling' | 'settling' | 'bug' | 'rewrite' | 'decrypt' | 'result';
  stopped: number[];
  last?: number;
  number: number;
  previousMode: Mode['name'];
  wallet?: CyberWallet;
};

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.meter}>
      <div><span>{label}</span><strong>{value}%</strong></div>
      <progress aria-label={label} value={value} max={100} />
    </div>
  );
}

function Decrypt({ complete, auto }: { complete: () => void; auto: boolean }) {
  const [progress, setProgress] = useState(68);
  const [held, setHeld] = useState(false);
  const advance = (amount: number) => setProgress((value) => Math.min(100, value + amount));
  const finished = progress === 100;
  const onComplete = useEffectEvent(complete);
  useEffect(() => {
    if (finished) {
      const timer = window.setTimeout(onComplete, 280);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setInterval(() => advance(held || auto ? 8 : 2), held ? 85 : 150);
    return () => window.clearInterval(timer);
  }, [auto, finished, held]);

  return (
    <div className={styles.decrypt}>
      <Meter label="DECRYPTING" value={progress} />
      <button
        type="button"
        disabled={finished}
        onClick={() => advance(8)}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setHeld(true);
        }}
        onLostPointerCapture={() => setHeld(false)}
        onKeyDown={(event) => {
          if (event.key === ' ' || event.key === 'Enter') setHeld(true);
        }}
        onKeyUp={() => setHeld(false)}
        onBlur={() => setHeld(false)}
      >復号する（連打・長押し）</button>
    </div>
  );
}

function modeDetail(mode: Mode) {
  switch (mode.name) {
    case 'NORMAL': return 'ターミナル監視中';
    case 'INTRUSION': return `突破チャレンジ · 残り ${mode.turns}G`;
    case 'OVERCLOCK': return `ボーナス · ${mode.chain}連`;
    case 'ROOT ACCESS': return `最上位モード · 残り ${mode.turns}G`;
  }
}

function consoleStatus(round: Round | null, mode: Mode) {
  switch (round?.stage) {
    case 'freeze': return ['red', '[FATAL] SYSTEM_HALTED 0x00000777'];
    case 'override': return ['rainbow', '[CRITICAL] ROOT PRIVILEGE GRANTED'];
    case 'bug': return ['red', '[ERR] ZERO-DAY // CORRUPTED SYMBOL'];
    case 'rewrite': return ['yellow', '[WARN] REWRITING SYMBOL…'];
    case 'decrypt': return ['yellow', '[WARN] DECRYPTION IN PROGRESS'];
    case 'settling': return ['blue', '[SCAN] リール停止中…'];
    case 'rolling':
      if (round.result.alert) return ['red', '[WARN] FIREWALL BREACH DETECTED'];
      if (round.stopped.length === 2 && round.result.reach) return ['yellow', '[WARN] リーチ'];
      return ['blue', '[SCAN] 仮想ポートを走査中…'];
    case 'result':
      if (round.result.freeze) return ['rainbow', '[CRITICAL] ROOT PRIVILEGE GRANTED'];
      if (round.previousMode === 'INTRUSION' && round.result.next.mode.name === 'OVERCLOCK' && round.result.multiplier < 50) {
        return ['rainbow', '[OK] SECURITY 100% // OVERCLOCK'];
      }
      if (round.result.multiplier >= 50) return ['rainbow', '[OK] JACKPOT // OVERRIDE ACCEPTED'];
      if (round.result.multiplier) return ['yellow', '[OK] PAYOUT RECEIVED'];
      return ['green', '[INFO] NO MATCH'];
    default: return ['green', `[INFO] ${modeDetail(mode)}`];
  }
}

export function CyberOverride() {
  const [wallet, setWallet] = useState<CyberWallet | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const fetchMe = useAuthStore((store) => store.fetchMe);
  const requestRef = useRef<{ key: string; id: string } | null>(null);
  const exchangeLock = useRef(false);
  const session = { credits: BigInt(wallet?.credits ?? '0'), mode: wallet?.mode ?? normal };
  const [round, setRound] = useState<Round | null>(null);
  const [wager, setWager] = useState<typeof wagers[number]>('1');
  const [auto, setAuto] = useState(false);
  const [reduceEffects, setReduceEffects] = useState(false);
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia(reducedMotion).matches);
  const reduced = systemReduced || reduceEffects;
  useEffect(() => {
    const preference = window.matchMedia(reducedMotion);
    const update = (event: MediaQueryListEvent) => setSystemReduced(event.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const launchLock = useRef(false);
  const { soundOn, prepareSound, playSound, playBeat, toggleSound } = useSlotSound(true);
  const active = round !== null && round.stage !== 'result';
  const stage = round?.stage;
  const result = stage === 'result' ? round?.result : undefined;
  const board = round?.result.board ?? demo;
  const mode = round?.result.freeze && stage !== 'freeze' && !reduced ? round.result.next.mode : session.mode;
  const bonus = mode.name === 'OVERCLOCK' || mode.name === 'ROOT ACCESS';
  const bet = wager === 'MAX' ? session.credits : BigInt(wager);
  const [tone, log] = consoleStatus(round, mode);
  const betCost = (bet * cyberCreditRate).toLocaleString('ja-JP');
  /* クレジットが足りない分は、回すときにファイナンス残高から自動でチャージされる */
  const chargeable = wallet ? BigInt(wallet.financeBalance) / cyberCreditRate : 0n;
  const canPlay = bet > 0n && bet <= session.credits + chargeable;
  const shortfall = bet > session.credits ? bet - session.credits : 0n;

  /* 台を離れるとき、残ったクレジットをファイナンス残高へ自動で戻す */
  const leftover = useRef(false);
  const credits = wallet?.credits;
  useEffect(() => { leftover.current = !!credits && credits !== '0'; }, [credits]);
  useEffect(() => {
    const returnCredits = (keepalive: boolean) => {
      if (!leftover.current) return;
      leftover.current = false;
      const body = { id: crypto.randomUUID(), kind: 'withdraw', amount: 'MAX' } satisfies CyberAction & { id: string };
      void (keepalive ? api.beacon(walletPath, body) : api.post(walletPath, body))
        .then(() => fetchMe(), () => undefined);
    };
    const onPageHide = () => returnCredits(true);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      returnCredits(false);
    };
  }, [fetchMe]);

  useEffect(() => {
    let cancelled = false;
    void api.get<CyberWallet>(walletPath).then(
      (data) => { if (!cancelled) setWallet(data); },
      () => { if (!cancelled) setError('交換用残高を取得できませんでした。'); },
    );
    return () => { cancelled = true; };
  }, []);

  async function refreshWallet() {
    if (exchangeLock.current) return;
    exchangeLock.current = true;
    setBusy(true);
    setError('');
    try { setWallet(await api.get<CyberWallet>(walletPath)); }
    catch { setError('交換用残高を取得できませんでした。'); }
    finally { exchangeLock.current = false; setBusy(false); }
  }

  async function send(action: CyberAction) {
    const key = `${action.kind}:${action.amount}`;
    if (requestRef.current?.key !== key) {
      requestRef.current = { key, id: crypto.randomUUID() };
    }
    const input = { ...action, id: requestRef.current.id };
    const receipt = await api.post<CyberReceipt>(walletPath, input).catch((err: unknown) => {
      if (!(err instanceof TypeError)) throw err;
      return api.post<CyberReceipt>(walletPath, input);
    });
    requestRef.current = null;
    return receipt;
  }

  async function exchange(action: CyberAction) {
    if (launchLock.current || exchangeLock.current || active || auto) return;
    exchangeLock.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const receipt = await send(action);
      setWallet(receipt.wallet);
      setMessage(action.kind === 'deposit' ? 'チャージしました。' : 'ファイナンス残高に戻しました。');
      void fetchMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'クレジットを交換できませんでした。');
    } finally {
      exchangeLock.current = false;
      setBusy(false);
    }
  }

  async function start() {
    if (launchLock.current || exchangeLock.current || active || !canPlay) return;
    launchLock.current = true;
    leftover.current = true; // 自動チャージされるかもしれないので、離れるときは必ず払い戻しを試す
    prepareSound();
    let result: SpinResult;
    let settledWallet: CyberWallet;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const receipt = await send({ kind: 'spin', amount: wager });
      if (!receipt.spin) throw new Error('抽選結果を取得できませんでした。');
      const { bet: staked, payout, charged, ...details } = receipt.spin;
      settledWallet = receipt.wallet;
      if (charged) {
        setMessage(`${BigInt(charged).toLocaleString('ja-JP')} クレジットをファイナンス残高から自動チャージしました。`);
        void fetchMe();
      }
      result = { ...details, bet: BigInt(staked), payout: BigInt(payout),
        next: { credits: BigInt(receipt.wallet.credits), mode: receipt.wallet.mode } };
    } catch (err) {
      launchLock.current = false;
      setAuto(false);
      setError(err instanceof Error ? err.message : '抽選結果を取得できませんでした。');
      return;
    } finally {
      setBusy(false);
    }
    if (!result.freeze) playSound(result.alert ? 'breach' : 'spin');
    setRound({
      result, stage: result.freeze && !reduced ? 'freeze' : 'rolling', stopped: [],
      number: (round?.number ?? 0) + 1, previousMode: session.mode.name, wallet: settledWallet,
    });
  }

  function finish(current: Round) {
    const { result } = current;
    if (current.wallet) setWallet(current.wallet);
    setRound({ ...current, stage: 'result' });
    if (result.freeze) {
      if (reduced) playSound('override');
    } else if (result.multiplier) {
      playSound(result.multiplier >= 50 ? 'jackpot' : result.multiplier >= 15 ? 'big' : 'hit');
    }
    launchLock.current = false;
  }

  function stop(column?: number) {
    if (round?.stage !== 'rolling' || (column !== undefined && round.stopped.includes(column))) return;
    const stopped = column === undefined ? [...columns] : [...round.stopped, column];
    const last = column ?? columns.filter((reel) => !round.stopped.includes(reel)).at(-1);
    playSound('stop', last);
    const current = { ...round, stopped, last };
    if (stopped.length < 3) {
      setRound(current);
      if (stopped.length === 2 && round.result.reach) playSound('reach');
      return;
    }
    if (reduced) finish(current);
    else setRound({ ...current, stage: 'settling' });
  }

  function skip() {
    if (round && active) {
      if (round.stage === 'freeze') playSound('override');
      finish({ ...round, stopped: [...columns] });
    }
  }

  const tick = useEffectEvent(() => {
    if (!round) return;
    switch (round.stage) {
      case 'freeze':
        playSound('override');
        setRound({ ...round, stage: 'override' });
        break;
      case 'override': setRound({ ...round, stage: 'rolling' }); break;
      case 'rolling': stop(columns.find((column) => !round.stopped.includes(column))); break;
      case 'settling': {
        const reach = round.result.reach;
        if (reach && !reduced) {
          playSound(reach === 'bug' ? 'glitch' : 'reach');
          setRound({ ...round, stage: reach });
        } else finish(round);
        break;
      }
      case 'bug':
        playSound('glitch');
        setRound({ ...round, stage: 'rewrite' });
        break;
      case 'rewrite': finish(round); break;
    }
  });

  useEffect(() => {
    if (!round || round.stage === 'result' || round.stage === 'decrypt') return;
    const delays = {
      freeze: 1500, override: 900, rolling: auto ? 420 : 3600,
      settling: reduced ? 0 : stopDuration, bug: 530, rewrite: rewriteDuration,
    };
    const timer = window.setTimeout(tick, delays[round.stage]);
    return () => window.clearTimeout(timer);
  }, [auto, reduced, round]);

  const startAgain = useEffectEvent(() => {
    if (!canPlay) setAuto(false);
    else void start();
  });
  useEffect(() => {
    if (!auto || active) return;
    const timer = window.setTimeout(startAgain, result?.multiplier ? 1150 : 650);
    return () => window.clearTimeout(timer);
  }, [active, auto, result]);

  const music = useEffectEvent((beat: number) => playBeat(beat, bonus));
  const chain = mode.name === 'OVERCLOCK' ? mode.chain : mode.name === 'ROOT ACCESS' ? 3 : 0;
  const bpm = chain ? [130, 145, 160][Math.min(chain, 3) - 1] : 96;
  useEffect(() => {
    if (!soundOn || stage === 'freeze' || stage === 'override') return;
    let beat = 0;
    const timer = window.setInterval(() => music(beat++), 60_000 / bpm);
    return () => window.clearInterval(timer);
  }, [bpm, soundOn, stage]);

  const motor = useEffectEvent(() => playSound('spin'));
  useEffect(() => {
    if (stage !== 'rolling' || !soundOn) return;
    const timer = window.setInterval(motor, 490);
    return () => window.clearInterval(timer);
  }, [soundOn, stage]);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && auto) setAuto(false);
    if (event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.defaultPrevented ||
        (event.target instanceof HTMLElement && event.target.closest('a, button, input, summary, [contenteditable]'))) return;
    if (event.key === 'Enter' || (event.code === 'Space' && stage === 'rolling')) {
      event.preventDefault();
      if (stage === 'rolling') stop();
      else if (!auto) void start();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  function toggleReduced() {
    setReduceEffects(!reduceEffects);
    if (!reduced && active) skip();
  }

  const marked = (column: number, row: number) => result?.wins.some((win) => win.rows[column] === row);
  const locked = stage === 'freeze' || stage === 'override';
  const winnings = result?.payout.toLocaleString('ja-JP');
  const settled = result && result.multiplier > 0;

  /* --- 演出：停止の衝撃、リーチ、フリーズ、当たり、モード移行を画面全体で見せる --- */
  const cabinetRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const seen = useRef<{ number: number; stage?: Round['stage']; stopped: number } | null>(null);
  useEffect(() => { ensureCasinoFonts(); }, []);
  useEffect(() => {
    if (!round) return;
    const before = seen.current?.number === round.number ? seen.current : null;
    seen.current = { number: round.number, stage: round.stage, stopped: round.stopped.length };
    if (reduced) return;
    const board = boardRef.current;
    /* 回転開始：RGBずれのグリッチ前兆。期待度が高いほど回数が増える。先バレは枠が赤く光る */
    if (!before && (round.stage === 'rolling' || round.stage === 'freeze')) {
      const heat = round.result.freeze ? 4 : round.result.alert ? 3 : round.result.reach ? 2 : Math.random() < .35 ? 1 : 0;
      for (let i = 0; i < heat; i++) {
        board?.animate([
          { filter: 'none', transform: 'none' },
          { filter: 'drop-shadow(-5px 0 #ff003c) drop-shadow(5px 0 #00f0ff)', transform: `translateX(${i % 2 ? -3 : 3}px) skewX(${i % 2 ? 2 : -2}deg)` },
          { filter: 'none', transform: 'none' },
        ], { duration: 160, delay: i * 210, easing: 'steps(3)' });
      }
      if (round.result.alert) {
        flash('#ff003c', .4);
        shake(cabinetRef.current, 6, 300);
        popText(board, 'WARNING', { theme: 'cyber', tone: 'bad', size: 30 });
      }
    }
    if (round.stopped.length > (before?.stopped ?? 0)) {
      shake(board, round.stopped.length === 3 ? 4 : 2.5, 150);
      const reel = board?.querySelectorAll('[role="group"]')[round.last ?? 0];
      reel?.animate([{ boxShadow: 'inset 0 0 0 2px #00f0ff, inset 0 0 30px #00f0ff66' }, { boxShadow: 'inset 0 0 0 0 transparent' }], { duration: 380, easing: 'ease-out' });
      if (round.stage === 'rolling' && round.stopped.length === 2 && round.result.reach) {
        cutIn('REACH', { theme: 'cyber', tone: 'gold', size: 'small', sub: round.result.reach === 'bug' ? 'ZERO-DAY 検出' : '復号待機', duration: 950 });
      }
    }
    if (round.stage === before?.stage) return;
    switch (round.stage) {
      case 'freeze':
        flash('#113e90', .65);
        shake(cabinetRef.current, 10, 520);
        break;
      case 'override':
        /* 激しいグリッチ → 暗転 → 虹色の SYSTEM OVERRIDE */
        flash('#000', .95);
        window.setTimeout(() => {
          flash('#fff', .55);
          coinBurst(board, 30, { theme: 'cyber', spread: 1.3 });
        }, 220);
        break;
      case 'bug':
        flash('#ff003c', .35);
        shake(board, 7, 300);
        break;
      case 'result': {
        const { multiplier, payout } = round.result;
        if (multiplier > 0) popText(board, `+${payout.toLocaleString('ja-JP')}`, { theme: 'cyber', tone: 'good', size: multiplier >= 15 ? 34 : 24 });
        if (multiplier >= 50) {
          flash('#00f0ff', .6);
          shake(cabinetRef.current, 9, 520);
          coinBurst(board, 48, { theme: 'cyber', spread: 1.6 });
          cutIn('JACKPOT', { theme: 'cyber', tone: 'gold', sub: `×${multiplier} // OVERRIDE ACCEPTED`, duration: 1900 });
        } else if (multiplier >= 15) {
          flash('#ff4fd8', .35);
          coinBurst(board, 28, { theme: 'cyber', spread: 1.2 });
          cutIn('BIG WIN', { theme: 'cyber', tone: 'gold', sub: `×${multiplier}`, duration: 1400 });
        } else if (multiplier > 0) {
          coinBurst(board, 10, { theme: 'cyber', spread: .8 });
        }
        break;
      }
    }
  }, [reduced, round]);

  /* モードが変わった瞬間は、当たりや SYSTEM OVERRIDE の演出が引いてから大きく告知する */
  const modeDelay = useEffectEvent(() => stage === 'override' ? 1000 : result?.multiplier && result.multiplier >= 15 ? 1700 : 250);
  const seenMode = useRef(mode.name);
  useEffect(() => {
    if (mode.name === seenMode.current) return;
    const entered = mode.name;
    seenMode.current = entered;
    if (reduced || entered === 'NORMAL') return;
    const conf = {
      INTRUSION: { tone: 'bad' as const, sub: 'セキュリティ突破チャレンジ開始' },
      OVERCLOCK: { tone: 'gold' as const, sub: 'ボーナス突入' },
      'ROOT ACCESS': { tone: 'gold' as const, sub: '最上位モード' },
    }[entered];
    const timer = window.setTimeout(() => {
      cutIn(entered, { theme: 'cyber', ...conf, duration: 1600 });
      if (entered !== 'INTRUSION') flash('#ff4fd8', .4);
    }, modeDelay());
    return () => window.clearTimeout(timer);
  }, [mode.name, reduced]);

  return (
    <section className={styles.game} data-reduced={reduced} aria-labelledby="cyber-title">
      <div className={styles.toolbar}>
        <Link to="/finance/casino/slots"><ArrowLeft size={16} aria-hidden="true" /> 台を選び直す</Link>
        <div>
          <button type="button" onClick={toggleReduced} aria-pressed={reduced} disabled={systemReduced}>演出軽減</button>
          <button type="button" onClick={toggleSound} aria-pressed={soundOn}>
            {soundOn ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />} サウンド
          </button>
        </div>
      </div>
      <div className={styles.layout}>
        <div ref={cabinetRef} className={styles.cabinet} data-mode={mode.name} data-alert={stage === 'rolling' && round?.result.alert}
          data-rolling={stage === 'rolling'} data-jackpot={!!result && result.multiplier >= 50}>
          <header className={styles.header}>
            <div>
              <Terminal size={19} aria-hidden="true" />
              <h2 id="cyber-title" data-text={cyberOverrideName}>{cyberOverrideName}</h2>
            </div>
            <p>横3本＋斜め2本</p>
          </header>
          <div className={styles.mode}><strong>{mode.name}</strong><span>{modeDetail(mode)}</span></div>
          {mode.name === 'INTRUSION' && <Meter label="セキュリティ突破" value={mode.progress} />}
          <div ref={boardRef} className={styles.boardWrap} data-stage={stage ?? 'idle'} data-win={result ? result.multiplier >= 50 ? 'jackpot' : result.multiplier >= 15 ? 'big' : result.multiplier > 0 ? 'hit' : undefined : undefined}>
            <div className={styles.board} aria-label="3列のリール">
              {columns.map((column) => {
                const rolling = stage === 'rolling' && !round?.stopped.includes(column);
                const glitched = (stage === 'bug' || stage === 'rewrite') && round?.last === column;
                const settling = !reduced && (stage === 'rolling' || stage === 'settling') && !rolling;
                const motion = rolling ? 'spin' : settling ? 'settle'
                  : glitched && stage === 'rewrite' && !reduced ? 'rewrite' : 'still';
                const otherSymbols = glitched ? board.filter((_, index) => index !== column).flat() : [];
                const corrupted = glitched ? symbols.find((symbol) => !otherSymbols.includes(symbol)) : undefined;
                return (
                  <CyberReel key={column} column={column} result={board[column]}
                    hits={[0, 1, 2].map((row) => !!marked(column, row))}
                    corrupted={corrupted} motion={motion} reduced={reduced}
                    duration={motion === 'rewrite' ? rewriteDuration : stopDuration} />
                );
              })}
            </div>
            {result && result.wins.length > 0 && (
              <svg className={styles.lines} viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true">
                {result.wins.map((win) => <polyline key={win.id} points={win.rows.map((row, column) => `${50 + column * 100},${50 + row * 100}`).join(' ')} />)}
              </svg>
            )}
            {result && result.multiplier >= 50 && !reduced && (
              <div className={styles.particles} aria-hidden="true">
                {Array.from({ length: 12 }, (_, index) => <i key={index} style={{ '--ray': `${index * 30}deg` } as CSSProperties} />)}
              </div>
            )}
            {stage === 'decrypt' && round && <Decrypt complete={() => finish(round)} auto={auto} />}
          </div>
          <div className={styles.stops}>
            {columns.map((column) => (
              <button key={column} type="button" disabled={stage !== 'rolling' || round?.stopped.includes(column)}
                onClick={() => stop(column)} aria-label={`リール ${column + 1} を停止`}>STOP {column + 1}</button>
            ))}
          </div>
          <div className={styles.console} data-tone={tone}>
            {bonus && <div className={styles.dataStream} aria-hidden="true">
              <span>01001110 / CACHE SYNC / CORE ONLINE / 10100111 / SIGNAL LOCK /</span>
              <span>01001110 / CACHE SYNC / CORE ONLINE / 10100111 / SIGNAL LOCK /</span>
            </div>}
            <p role="status">{log}</p>
          </div>
          {bonus && !reduced && <div className={styles.edgeLogs} aria-hidden="true">
            {[0, 1].map((side) => (
              <div key={side} data-side={side ? 'right' : 'left'}>
                {[...edgeLog, ...edgeLog].map((line, index) => <span key={index}>{line}</span>)}
              </div>
            ))}
          </div>}
          {stage === 'freeze' && <div className={styles.fatal}>FATAL ERROR <span>SYSTEM_HALTED 0x00000777</span></div>}
          {stage === 'override' && <div className={styles.override}>SYSTEM OVERRIDE</div>}
        </div>

        <div className={styles.side}>
          <section className={styles.controls} aria-label="スロット操作">
            <div className={styles.credits}><span>交換用クレジット</span><strong>{session.credits.toLocaleString('ja-JP')}</strong></div>
            <p className={styles.note}>クレジットが足りないときは、回すたびに不足分をファイナンス残高から自動でチャージします。台を離れると、残りは自動で残高に戻ります。</p>
            <fieldset className={styles.bets} disabled={active || auto || busy}>
              <legend>BET</legend>
              {wagers.map((choice) => (
                <button type="button" aria-pressed={wager === choice} key={choice} onClick={() => setWager(choice)}>{choice}</button>
              ))}
            </fieldset>
            <div className={styles.wager}>
              <span>1回のBET</span>
              <span><strong>{bet.toLocaleString('ja-JP')} クレジット</strong>（{betCost} pt相当{shortfall > 0n && `・${shortfall.toLocaleString('ja-JP')} を自動チャージ`}）</span>
            </div>
            {!canPlay && wallet && <p className={styles.note}>{wager === 'MAX' ? 'MAX はクレジットが残っているときだけ使えます。' : 'ファイナンス残高が足りません。'}</p>}
            <div className={styles.mainControls}>
              {active ? (
                <button type="button" className={styles.primary} onClick={() => stop()} disabled={stage !== 'rolling'}>
                  <Square size={16} aria-hidden="true" /> STOP ALL
                </button>
              ) : (
                <button type="button" className={styles.primary} onClick={start} disabled={auto || busy || !canPlay}>
                  <Play size={16} aria-hidden="true" /> {busy ? '処理中…' : 'SPIN'}
                </button>
              )}
              <button type="button" onClick={skip} disabled={!active}><SkipForward size={16} aria-hidden="true" /> SKIP</button>
              <button type="button" aria-pressed={auto} aria-keyshortcuts="Escape" disabled={!auto && (locked || busy || !canPlay)}
                onClick={() => { if (!auto) prepareSound(); setAuto(!auto); }}><Repeat size={16} aria-hidden="true" /> AUTO</button>
            </div>
            <p className={styles.note}>Enter で回転・一括停止。Esc で AUTO 解除。</p>
            {error && <p role="alert" className={styles.exchangeError}>{error}</p>}
            {message && <p role="status" className={styles.note}>{message}</p>}
          </section>

          <section className={styles.result} aria-label="スピン結果" data-win={settled || undefined}>
            <div role="status">
              {result ? <>
                <span>{settled ? `${result.wins.length}ライン的中 · ×${result.multiplier}` : '当たりなし'}</span>
                <b className={styles.srOnly}>払い出し {winnings} クレジット</b>
              </> : <span>{active ? '結果待ち' : '回転待ち'}</span>}
            </div>
            {result && <strong aria-hidden="true" className={styles.payout}>
              {reduced || result.payout > BigInt(Number.MAX_SAFE_INTEGER) ? `+${winnings}`
                : <AnimatedNumber key={round?.number} value={Number(result.payout)} initialValue={0} prefix="+" />}
            </strong>}
            {settled && <ul>{result.wins.map((win) => <li key={win.id}>{win.label} · {win.symbol.label} ×{win.symbol.multiplier}</li>)}</ul>}
          </section>

          <details className={styles.payTable}>
            <summary>手動でクレジットを交換する</summary>
            <CyberExchange wallet={wallet} busy={busy || active || auto} error={error}
              onExchange={exchange} onRefresh={() => void refreshWallet()} />
          </details>

          <details className={styles.payTable}>
            <summary>配当表</summary>
            <p>同じ図柄が1ラインに3つ揃うと当たり。複数ライン的中時は最高倍率を適用します。</p>
            <p>有効ラインは {lines.map((line) => line.label).join('・')}。</p>
            <ul>{symbols.map((symbol) => <li key={symbol.id}>
              <CyberSymbol symbol={symbol} decorative /><span>{symbol.label}</span><strong>×{symbol.multiplier}</strong>
            </li>)}</ul>
          </details>
        </div>
      </div>
    </section>
  );
}
