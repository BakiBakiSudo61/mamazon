import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RotateCw, Volume2, VolumeX } from 'lucide-react';
import { ensureCasinoFonts, useCasinoSound } from '../../components/finance/fx/casinoFx';
import { fmtX, limits, money, type Round } from '../../../shared/soloCasino';
import s from './SoloTables.module.css';

/** 見出し。ゲーム名・ひとこと説明・効果音の切り替え */
export function TableIntro({ name, english, children }: { name: string; english: string; children: ReactNode }) {
  const [soundOn, toggleSound] = useCasinoSound();
  useEffect(ensureCasinoFonts, []);
  return <header className={s.intro}>
    <div className={s.introTitle}><span lang="en">{english}</span><h2>{name}</h2></div>
    <p className={s.introDesc}>{children}</p>
    <button type="button" className={s.sound} aria-pressed={soundOn} onClick={toggleSound}>
      {soundOn ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}効果音 {soundOn ? 'ON' : 'OFF'}
    </button>
  </header>;
}

export function TableMessage({ error, refresh }: { error: string; refresh: () => void }) {
  if (!error) return null;
  return <div className={s.error} role="alert">{error}<button type="button" onClick={refresh}><RotateCw size={15} aria-hidden="true" />再読み込み</button></div>;
}

export function TableFoot() {
  return <footer className={s.foot}><span>架空のゲーム内残高を使用 · 1回の総配当上限 {money(limits.payout)} · 利益に累進課税</span><Link to="/finance/casino#casino-solo">ゲーム一覧へ</Link></footer>;
}

/** 決着したラウンドの結果。払い戻し・収支・税をまとめて見せる */
export function Result({ round, label, detail }: { round?: Round | null; label: string; detail?: ReactNode }) {
  if (!round || round.status === 'active') return null;
  const net = round.payout - round.stake;
  const tone = net > 0 ? 'win' : net === 0 ? 'even' : 'lose';
  return <div role="status" className={s.result} data-tone={tone}>
    <div className={s.resultHead}><b>{label}</b>{detail && <span>{detail}</span>}</div>
    <dl>
      <div><dt>払い戻し</dt><dd>{money(round.payout)}</dd></div>
      <div><dt>収支</dt><dd data-net={tone}>{net > 0 ? '+' : net < 0 ? '−' : '±'}{money(Math.abs(net))}</dd></div>
      {round.tax > 0 && <div><dt>税（控除済み）</dt><dd>{money(round.tax)}</dd></div>}
    </dl>
  </div>;
}

/** クラッシュの直近の墜落倍率（新しい順） */
export function CrashHistory({ rounds }: { rounds: Round[] }) {
  return <section className={s.history} aria-label="直近の墜落倍率">
    <h3>直近の墜落倍率</h3>
    {rounds.length ? <ol>{rounds.map(r => {
      const peak = r.peak ?? 100;
      const tier = peak >= 1000 ? 'mega' : peak >= 200 ? 'good' : 'bad';
      return <li key={r.id} data-tier={tier}>{fmtX(peak)}</li>;
    })}</ol> : <small>最初のラウンド後に表示されます。</small>}
  </section>;
}

/** シックボーの直近の出目（新しい順） */
export function DiceHistory({ rounds }: { rounds: Round[] }) {
  return <section className={s.history} aria-label="直近の出目">
    <h3>直近の出目</h3>
    {rounds.length ? <ol>{rounds.map(r => {
      const faces = r.dice ?? [];
      const sum = faces.reduce((a, b) => a + b, 0);
      const kind = faces.length && faces.every(n => n === faces[0]) ? 'ゾロ目' : sum <= 10 ? '小' : '大';
      return <li key={r.id} data-kind={kind}><b>{sum}</b>{kind}<small>{faces.join('·')}</small></li>;
    })}</ol> : <small>最初のラウンド後に表示されます。</small>}
  </section>;
}
