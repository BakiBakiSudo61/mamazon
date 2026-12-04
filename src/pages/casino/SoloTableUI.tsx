import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RotateCw } from 'lucide-react';
import { fmtX, limits, money, type Round } from '../../../shared/soloCasino';
import s from './SoloTables.module.css';

export function TableIntro({ name, english, children }: { name: string; english: string; children: ReactNode }) {
  return <header className={s.intro}><div><span lang="en">{english}</span><h2>{name}</h2></div><p>{children}</p></header>;
}
export function TableMessage({ error, refresh }: { error: string; refresh: () => void }) {
  if (!error) return null;
  return <div className={s.error} role="alert">{error}<button onClick={refresh}><RotateCw size={15} />再読み込み</button></div>;
}
export function TableFoot() {
  return <footer className={s.foot}><span>架空のゲーム内残高を使用 · 1回の総配当上限 {money(limits.payout)} · 利益に累進課税</span><Link to="/finance/casino#casino-solo">ゲーム一覧へ</Link></footer>;
}
export function Settlement({ round }: { round?: Round | null }) {
  if (!round || round.status === 'active') return null;
  return <div role="status" className={s.settlement} data-win={round.payout > 0}>
    <span>{round.payout ? '払い戻し' : 'ラウンド終了'}</span><strong>{money(round.payout)}</strong>
    {round.tax > 0 && <small>税額 {money(round.tax)} 控除済み</small>}</div>;
}
export function CrashTrail({ multiple, elapsed }: { multiple: number; elapsed: number }) {
  // Keep the axes stable in the opening seconds, then widen the visible time window.
  const seconds = Math.max(0, elapsed / 1000);
  const span = Math.max(12, seconds);
  const top = Math.max(2.1, multiple / 100 * 1.1);
  const pts = Array.from({ length: 65 }, (_, i) => {
    const t = seconds * i / 64;
    const x = 14 + 570 * t / span;
    const y = 146 - 126 * (Math.exp(0.06 * t) - 1) / (top - 1);
    return [x, Math.max(8, y)];
  });
  const line = pts.map(p => p.join(',')).join(' ');
  const [x, y] = pts[64];
  return <svg className={s.chart} viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true">
    {[32,70,108,146].map(h => <line key={h} x1="0" x2="600" y1={h} y2={h} stroke="white" strokeOpacity=".11" strokeDasharray="3 7" />)}
    <polygon points={'14,146 ' + line + ' ' + x + ',146'} fill="rgb(255 153 69 / .17)" />
    <polyline points={line} fill="none" stroke="#ffd19c" strokeWidth="3" vectorEffect="non-scaling-stroke" />
    <circle cx={x} cy={y} r="5" fill="#fff3d9" />
  </svg>;
}
export function History({ rounds, dice }: { rounds: Round[]; dice?: boolean }) {
  return <section className={s.history}><h3>{dice ? '直近の出目' : '直近のクラッシュ倍率'}</h3><div>
    {!rounds.length && <small>最初のラウンド後に表示されます。</small>}
    {rounds.map(r => {
      if (!dice) return <span key={r.id} data-good={(r.peak ?? 0) >= 200}>{fmtX(r.peak ?? 100)}</span>;
      const faces = r.dice!;
      const sum = faces.reduce((a,b) => a+b, 0);
      const kind = faces.every(n => n === faces[0]) ? 'ゾロ目' : sum <= 10 ? '小' : '大';
      return <span key={r.id} data-kind={kind} title={faces.join(' · ')}>{sum} {kind}</span>;
    })}
  </div></section>;
}
