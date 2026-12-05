import { useState } from 'react';
import { Rocket, BadgeDollarSign } from 'lucide-react';
import { BetSelector } from '../../components/finance/ui/BetSelector';
import { crashCap, crashDelay, crashMultiple, fmtX, cashoutValue, limits, money } from '../../../shared/soloCasino';
import { CrashTrail, History, Settlement, TableFoot, TableIntro, TableMessage } from './SoloTableUI';
import { useElapsed } from './useFlightClock';
import { useSoloTable } from './useSoloTable';
import s from './SoloTables.module.css';

export function CasinoCrash() {
  const { table, clock, locked, error, act, refresh } = useSoloTable('crash');
  const [stake, setStake] = useState(100);
  const [auto, setAuto] = useState('');
  const r = table?.round;
  const live = r?.status === 'active';
  const elapsed = useElapsed(live, r?.started ?? 0, clock);
  const multiple = live ? Math.min(r.auto ?? crashCap, crashMultiple(elapsed)) : r?.multiple ?? 100;
  const duration = live ? Math.min(elapsed, crashDelay(r.auto ?? crashCap)) : crashDelay(multiple);
  const target = auto.trim() ? Math.round(Number(auto) * 100) : null;
  const valid = target === null || (/^\d+(\.\d{1,2})?$/.test(auto) && target >= 101 && target <= crashCap);
  return <article className={s.game + ' ' + s.crash}>
    <TableIntro name="クラッシュ" english="Crash">上昇する倍率を見ながら、墜落する前に利確。</TableIntro>
    <div className={s.layout}><div className={s.play}>
      <section className={s.flight} data-lost={r?.status === 'lost'} aria-label="飛行状況">
        <div className={s.art} /><div className={s.readout}><span role="status">{live ? '飛行中' : r?.status === 'lost' ? 'クラッシュ' : r ? '利確成功' : '発射待機'}</span>
          <strong>{fmtX(multiple)}</strong></div><CrashTrail multiple={multiple} elapsed={duration} />
        <div className={s.axis}><span>0 s</span><span>{Math.max(12, duration / 1000).toFixed(1)} s</span></div>
      </section>
      <Settlement round={r} /><History rounds={table?.history ?? []} />
    </div><section className={s.controls}>
      <BetSelector value={live ? r.stake : stake} onChange={setStake} disabled={live || locked} limit={limits.max} />
      <label className={s.field}>自動利確倍率（任意）<input type="number" step=".01" min="1.01" max="1000" placeholder="例 2.00" value={live ? (r.auto ? r.auto / 100 : '') : auto} disabled={live || locked} onChange={e => setAuto(e.target.value)} /></label>
      {!valid && !live && <small>1.01〜1,000倍を小数2桁までで指定してください。</small>}
      <button className={s.action} disabled={locked || (!live && (!valid || stake < 1 || stake > (table?.balance ?? 0)))}
        onClick={() => void act(live ? { action: 'cashout', id: r.id } : { action: 'start', id: crypto.randomUUID(), stake, auto: target })}>
        {live ? <><BadgeDollarSign />利確する {money(cashoutValue(r.stake, multiple))}</> : <><Rocket />ベットして発射</>}</button>
      <p>利確はサーバーで操作を受け付けた時点の倍率で判定します。自動利確は画面を閉じても有効です。上限の1,000倍を超える飛行は自動で利確します。</p>
    </section></div><TableMessage error={error} refresh={refresh} /><TableFoot />
  </article>;
}
