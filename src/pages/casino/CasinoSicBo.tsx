import { useState } from 'react';
import { Dices, Repeat2, X } from 'lucide-react';
import { limits, money, sicBetLabel, sicGroups, sicOdds, sicSpots, type Wagers } from '../../../shared/soloCasino';
import { History, Settlement, TableFoot, TableIntro, TableMessage } from './SoloTableUI';
import { useSoloTable } from './useSoloTable';
import s from './SoloTables.module.css';

const pips = [[4], [0,8], [0,4,8], [0,2,6,8], [0,2,4,6,8], [0,2,3,5,6,8]];
function Die({ value }: { value?: number }) {
  return <div className={s.die} data-red={value === 1} aria-label={value ? String(value) : '未抽選'}>
    {Array.from({ length: 9 }, (_, i) => <i key={i} data-on={value && pips[value - 1].includes(i)} />)}
    {!value && <b>–</b>}</div>;
}
export function CasinoSicBo() {
  const { table, locked, busy, error, act, refresh } = useSoloTable('sic-bo');
  const [chip, setChip] = useState(100);
  const [wagers, setWagers] = useState<Wagers>({});
  const [group, setGroup] = useState(0);
  const r = table?.round;
  const total = Object.values(wagers).reduce((a,b) => a+b, 0);
  const available = Math.min(limits.max, table?.balance ?? 0);
  const dice = r?.dice ?? [];
  const roll = async () => {
    if (await act({ action: 'start', id: crypto.randomUUID(), wagers })) setWagers({});
  };
  const result = dice.length ? '合計 ' + dice.reduce((a,b) => a+b, 0) : 'チップを置いてロール';
  return <article className={s.game + ' ' + s.sic}>
    <TableIntro name="シックボー" english="Sic Bo">3つのサイコロの出目を予想。複数の枠にチップを置けます。</TableIntro>
    <div className={s.layout}><div className={s.play}>
      <section className={s.diceTable} aria-label="サイコロの出目"><div className={s.art} />
        <div className={s.dice} key={r?.id ?? 'empty'} data-roll={!!r}>
          {[0,1,2].map(i => <Die key={i} value={dice[i]} />)}</div><strong role="status">{busy ? 'ロール中…' : result}</strong>
      </section><Settlement round={r} />
      {r?.wagers && <div className={s.lastHits}>前回の的中枠 <b>{sicSpots.filter(spot => r.wagers?.[spot.key] && sicOdds(spot.key, dice)).map(spot => sicBetLabel(spot.key)).join('、') || 'なし'}</b></div>}
      <section className={s.board} aria-label="ベットボード">
        <div className={s.tabs}>{sicGroups.map((g, i) => <button key={g.label} aria-pressed={i === group} onClick={() => setGroup(i)}>{g.label}</button>)}</div>
        <div className={s.spots}>{sicGroups[group].spots.map(spot => {
          const won = !!r?.wagers?.[spot.key] && !!sicOdds(spot.key, dice);
          return <button key={spot.key} data-staked={!!wagers[spot.key]} data-win={won && !total}
            disabled={locked || total + chip > available}
            onClick={() => setWagers(w => ({ ...w, [spot.key]: (w[spot.key] ?? 0) + chip }))}>
            <b>{spot.label}</b><small>×{spot.odds}</small>
            {wagers[spot.key] ? <em>{money(wagers[spot.key])}</em> : won && !total ? <em>的中</em> : null}</button>;
        })}</div>
      </section><History rounds={table?.history ?? []} dice />
    </div><section className={s.controls}>
      <h3>チップ額</h3><div className={s.chips}>{[1,10,100,500,1000,10000].map(n => <button key={n} aria-pressed={chip === n} onClick={() => setChip(n)}>{n.toLocaleString()}</button>)}</div>
      <div className={s.ticket}><small>今回のベット</small>{Object.entries(wagers).map(([key,n]) => <div key={key}><span>{sicBetLabel(key)}</span><b>{money(n)}</b></div>)}
        <div><strong>合計</strong><strong>{money(total)}</strong></div></div>
      <div className={s.tools}><button disabled={!total || locked} onClick={() => setWagers({})}><X size={15} />クリア</button>
        <button disabled={!r?.wagers || locked} onClick={() => setWagers({ ...r?.wagers })}><Repeat2 size={16} />前回をリピート</button></div>
      {total > available && <small>残高またはベット上限を超えています。</small>}
      <button className={s.action} disabled={locked || !total || total > available} onClick={roll}><Dices />ロールする</button>
      <p>「小」は合計4〜10、「大」は11〜17。ゾロ目の場合、大小・奇偶はすべて外れます。配当倍率は元本込みです。</p>
    </section></div><TableMessage error={error} refresh={refresh} /><TableFoot />
  </article>;
}
