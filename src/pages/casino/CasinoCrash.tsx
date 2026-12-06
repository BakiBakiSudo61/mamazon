import { useEffect, useId, useRef, useState } from 'react';
import { Rocket, BadgeDollarSign } from 'lucide-react';
import { BetSelector } from '../../components/finance/ui/BetSelector';
import { coinBurst, cutIn, flash, popText, sfx, shake } from '../../components/finance/fx/casinoFx';
import { crashCap, crashDelay, crashMultiple, fmtX, cashoutValue, limits, money } from '../../../shared/soloCasino';
import { CrashHistory, Result, TableFoot, TableIntro, TableMessage } from './SoloTableUI';
import { useSettled } from './useSettled';
import { useElapsed } from './useFlightClock';
import { useSoloTable } from './useSoloTable';
import { showStageOnPhone } from './phone';
import s from './SoloTables.module.css';

type Phase = 'idle' | 'live' | 'won' | 'lost';
const W = 600, H = 300;
/** 自動利確のよく使う倍率（'' は自動利確なし） */
const autoChoices = ['', '1.5', '2', '3', '5', '10'];
/** 飛行中に通過を知らせる倍率 */
const milestones = [2, 3, 5, 10, 20, 50, 100, 200, 500, 1000];
const tickSteps = [0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500];

/** 倍率の曲線・目盛り・ロケット。見た目だけで、状態は読み上げ用の表示が担う */
function FlightChart({ multiple, elapsed, phase, target }: { multiple: number; elapsed: number; phase: Phase; target: number | null }) {
  const id = useId();
  const seconds = Math.max(0, elapsed / 1000);
  const span = Math.max(10, seconds * 1.08);
  const m = multiple / 100;
  let top = Math.max(2, m * 1.18);
  if (target && target / 100 <= top * 2.5) top = Math.max(top, target / 100 * 1.1);
  const y = (v: number) => H - 8 - (H - 24) * (v - 1) / (top - 1);
  const x = (t: number) => 6 + (W - 12) * t / span;
  const pts = Array.from({ length: 65 }, (_, i) => {
    const t = seconds * i / 64;
    return [x(t), y(Math.min(m, Math.exp(0.06 * t)))] as const;
  });
  const line = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const [tipX, tipY] = pts[64];
  const step = tickSteps.find(v => (top - 1) / v <= 4) ?? 1000;
  const ticks = Array.from({ length: Math.floor((top - 1) / step) }, (_, i) => 1 + (i + 1) * step).filter(v => y(v) > 14);
  // 曲線の傾きに合わせてロケットを向ける（描画枠はおよそ横2.3:縦1）
  const slope = phase === 'idle' ? 30 : Math.atan2((H - 24) * 0.06 * m / (top - 1) / H, (W - 12) / span * 2.3 / W) * 180 / Math.PI;
  const angle = Math.max(8, Math.min(75, slope));
  const pos = { left: (tipX / W * 100) + '%', top: (tipY / H * 100) + '%' };
  return <div className={s.chartBox} aria-hidden="true">
    <svg className={s.chart} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={id + 'line'} x1="0" x2="1" y1="1" y2="0">
          <stop offset="0" stopColor="#ffb36b" /><stop offset=".6" stopColor="#ffe08f" /><stop offset="1" stopColor="#fff6dc" />
        </linearGradient>
        <linearGradient id={id + 'area'} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2={H}>
          <stop offset="0" stopColor="#ffb05e" stopOpacity=".34" /><stop offset="1" stopColor="#ffb05e" stopOpacity=".04" />
        </linearGradient>
      </defs>
      {ticks.map(v => <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} className={s.gridLine} />)}
      <line x1="0" x2={W} y1={y(1)} y2={y(1)} className={s.gridBase} />
      {target && target / 100 < top && <line x1="0" x2={W} y1={y(target / 100)} y2={y(target / 100)} className={s.targetLine} />}
      {phase !== 'idle' && <>
        <polygon points={`${pts[0][0]},${y(1)} ${line} ${tipX},${y(1)}`} fill={`url(#${id}area)`} className={s.area} />
        <polyline points={line} fill="none" stroke={`url(#${id}line)`} className={s.curve} vectorEffect="non-scaling-stroke" />
      </>}
    </svg>
    {ticks.map(v => <span key={v} className={s.tick} style={{ top: (y(v) / H * 100) + '%' }}>{v.toFixed(v < 10 ? 2 : 0)}×</span>)}
    {target && target / 100 < top && <span className={s.targetTag} style={{ top: (y(target / 100) / H * 100) + '%' }}>自動利確 {fmtX(target)}</span>}
    {phase === 'lost'
      ? <span className={s.boom} style={pos}><i /><i /><i /></span>
      : <span className={s.rocket} style={{ ...pos, rotate: (45 - angle) + 'deg' }}><Rocket /></span>}
  </div>;
}

export function CasinoCrash() {
  const { table, clock, locked, error, act, refresh } = useSoloTable('crash');
  const [stake, setStake] = useState(100);
  const [auto, setAuto] = useState('');
  const stageRef = useRef<HTMLElement>(null);
  const readoutRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const passed = useRef({ id: '', reached: 0 });
  const r = table?.round;
  const live = r?.status === 'active';
  const phase: Phase = !r ? 'idle' : live ? 'live' : r.status === 'lost' ? 'lost' : 'won';
  const elapsed = useElapsed(live, r?.started ?? 0, clock);
  const multiple = live ? Math.min(r.auto ?? crashCap, crashMultiple(elapsed)) : r?.multiple ?? 100;
  const duration = live ? Math.min(elapsed, crashDelay(r.auto ?? crashCap)) : r ? crashDelay(multiple) : 0;
  const target = auto.trim() ? Math.round(Number(auto) * 100) : null;
  const valid = target === null || (/^\d+(\.\d{1,2})?$/.test(auto) && target >= 101 && target <= crashCap);
  const shownTarget = live ? r.auto ?? null : valid ? target : null;
  const value = live ? cashoutValue(r.stake, multiple, 'crash', r.started) : 0;
  const tier = multiple >= 1000 ? 'high' : multiple >= 200 ? 'mid' : 'low';
  const reached = milestones.filter(v => multiple >= v * 100).length;

  // 2倍・5倍・10倍…を通過したら小さく知らせる（途中から開いたときは鳴らさない）
  useEffect(() => {
    if (!live || !r) return;
    const last = passed.current;
    passed.current = { id: r.id, reached };
    if (last.id === r.id && reached > last.reached) {
      popText(readoutRef.current, milestones[reached - 1] + '×', { tone: 'good', size: 22 });
      sfx('tick');
    }
  }, [live, r, reached]);

  useSettled(table, round => {
    const stage = stageRef.current;
    if (round.status === 'lost') {
      flash('#ff3b2f', .32);
      shake(stage, 12, 420);
      sfx('bad');
      cutIn('CRASH', { tone: 'bad', size: 'small', sub: fmtX(round.multiple) + ' で墜落', duration: 1100 });
    } else {
      const big = round.multiple >= 1000;
      flash('#ffd36b', .28);
      coinBurst(stage, big ? 40 : 22, { spread: big ? 1.4 : 1 });
      sfx(big ? 'fanfare' : 'coin');
      cutIn(fmtX(round.multiple), { tone: 'gold', sub: '利確 +' + money(Math.max(0, round.payout - round.stake)), duration: 1300 });
    }
  });

  // Space キーで発射・利確（入力欄やボタンにフォーカスがあるときはそちらを優先）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      if ((e.target as HTMLElement).closest('input, select, textarea, button, a, summary, [contenteditable]')) return;
      e.preventDefault();
      buttonRef.current?.click();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const launch = async () => {
    if (live) { void act({ action: 'cashout', id: r.id }); return; }
    showStageOnPhone(stageRef.current);
    const next = await act({ action: 'start', id: crypto.randomUUID(), stake, auto: target });
    if (next?.round?.status === 'active') sfx('swish');
  };
  const phaseLabel = { idle: '発射待機', live: '飛行中', won: '利確成功', lost: '墜落' }[phase];
  const caption = phase === 'live' ? 'いま利確すると ' + money(value)
    : phase === 'won' ? (r?.peak ? fmtX(r.peak) + ' で墜落しました' : '無事に利確できました')
    : phase === 'lost' ? 'このフライトは墜落しました'
    : 'ベット額と自動利確を決めて発射';

  return <article className={s.game + ' ' + s.crash}>
    <TableIntro name="クラッシュ" english="Crash">上がり続ける倍率。墜落する前に利確できれば勝ち。</TableIntro>
    <div className={s.layout}><div className={s.main}>
      <section ref={stageRef} className={s.stage + ' ' + s.flight} data-phase={phase} aria-label="飛行状況">
        <div className={s.art} /><div className={s.stars} aria-hidden="true" />
        <FlightChart multiple={multiple} elapsed={duration} phase={phase} target={shownTarget} />
        <div ref={readoutRef} className={s.readout} data-tier={tier}>
          <span className={s.phase}>{phaseLabel}</span>
          <strong>{fmtX(multiple)}</strong>
          <small>{caption}</small>
        </div>
        <span className={s.clock} aria-hidden="true">{(duration / 1000).toFixed(1)} 秒</span>
        <p className={s.srOnly} role="status">{phase === 'live' ? '飛行中' : phaseLabel + ' ' + fmtX(multiple)}</p>
      </section>
    </div><section className={s.controls} aria-label="ベット">
      <BetSelector value={live ? r.stake : stake} onChange={setStake} disabled={live || locked} limit={limits.max} />
      <fieldset className={s.group} disabled={live || locked}>
        <legend>自動利確</legend>
        <div className={s.choices}>{autoChoices.map(c => {
          const on = live ? (c ? Math.round(Number(c) * 100) === r.auto : !r.auto) : c === '' ? !auto.trim() : Number(auto) === Number(c);
          return <button key={c} type="button" aria-pressed={on} onClick={() => setAuto(c)}>{c ? Number(c).toFixed(c.includes('.') ? 1 : 0) + '×' : 'なし'}</button>;
        })}</div>
        <label className={s.field}><span>倍率を入力（1.01〜1,000）</span>
          <input type="number" inputMode="decimal" step=".01" min="1.01" max="1000" placeholder="例 2.50"
            value={live ? (r.auto ? r.auto / 100 : '') : auto} onChange={e => setAuto(e.target.value)}
            aria-invalid={!valid || undefined} aria-describedby={!valid ? 'crash-auto-error' : undefined} /></label>
        {!valid && !live && <small id="crash-auto-error" className={s.warn}>1.01〜1,000倍を、小数第2位までで入力してください。</small>}
      </fieldset>
      {(live || shownTarget) && <div className={s.preview} data-live={live}>
        <small>{live ? 'いま利確すると' : fmtX(shownTarget!) + ' で自動利確すると'}</small>
        <strong>{money(live ? value : cashoutValue(stake, shownTarget!, 'crash'))}</strong>
        <span>{live ? '収支 ' + (value - r.stake >= 0 ? '+' : '−') + money(Math.abs(value - r.stake)) : '税引後の受け取り額'}</span>
      </div>}
      <div className={s.dockBar}>
        <button ref={buttonRef} type="button" className={s.action} data-mode={live ? 'cashout' : 'start'}
          disabled={locked || (!live && (!valid || stake < 1 || stake > (table?.balance ?? 0)))} onClick={() => void launch()}>
          {live ? <><BadgeDollarSign aria-hidden="true" />利確する<b>{money(value)}</b></> : <><Rocket aria-hidden="true" />{money(stake)} で発射</>}</button>
      </div>
      <p className={s.hint}><kbd>Space</kbd> キーでも発射・利確できます</p>
      <details className={s.rules}><summary>ルール</summary>
        <p>利確はサーバーが操作を受け付けた時点の倍率で決まります。自動利確は画面を閉じても有効です。1,000倍まで飛んだら自動で利確します。</p>
      </details>
    </section><div className={s.extra}>
      <Result round={r} label={phase === 'lost' ? fmtX(multiple) + ' で墜落' : fmtX(multiple) + ' で利確'}
        detail={phase === 'won' && r?.peak ? '墜落点 ' + fmtX(r.peak) : undefined} />
      <CrashHistory rounds={table?.history ?? []} />
    </div></div><TableMessage error={error} refresh={refresh} /><TableFoot />
  </article>;
}
