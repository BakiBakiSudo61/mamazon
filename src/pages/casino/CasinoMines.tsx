import { useState } from 'react';
import { Bomb, Diamond, Gem, Pickaxe } from 'lucide-react';
import { BetSelector } from '../../components/finance/ui/BetSelector';
import { fmtX, cashoutValue, limits, minesMultiple, money } from '../../../shared/soloCasino';
import { Settlement, TableFoot, TableIntro, TableMessage } from './SoloTableUI';
import { useSoloTable } from './useSoloTable';
import s from './SoloTables.module.css';

export function CasinoMines() {
  const { table, locked, error, act, refresh } = useSoloTable('mines');
  const [stake, setStake] = useState(100);
  const [count, setCount] = useState(3);
  const r = table?.round;
  const live = r?.status === 'active';
  const mines = live ? r.mineCount! : count;
  const opened = r?.opened?.length ?? 0;
  const current = live ? r.multiple : 100;
  const next = minesMultiple(mines, live ? opened + 1 : 1);
  return <article className={s.game + ' ' + s.mines}>
    <TableIntro name="マインズ" english="Mines">地雷を避けて宝石を採掘。次を掘るか、ここで利確するか。</TableIntro>
    <div className={s.layout}><div className={s.play}>
      <section className={s.minefield} aria-label="採掘盤">
        <div className={s.art} /><div className={s.mineSummary}><span><Gem size={15} /> 発見 {opened} / {25 - (r?.mineCount ?? count)}</span>
          <span><Bomb size={15} /> 地雷 {r?.mineCount ?? count}</span></div>
        <div className={s.grid}>{Array.from({ length: 25 }, (_, tile) => {
          const gem = r?.opened?.includes(tile);
          const bomb = r?.mines?.includes(tile);
          const kind = gem ? 'gem' : bomb ? 'bomb' : 'hidden';
          const label = gem ? '宝石' : bomb ? '地雷' : '未開封';
          return <button key={tile} className={s.tile} data-kind={kind} data-hit={r?.hit === tile} disabled={!live || locked || gem}
            aria-label={`${Math.floor(tile / 5) + 1}行${tile % 5 + 1}列・${label}`}
            onClick={() => void act({ action: 'open', tile, id: r?.id })}>
            {gem ? <Gem /> : bomb ? <Bomb /> : <Diamond size={15} />}</button>;
        })}</div>
        <div className={s.mineStatus} role="status">{live ? opened ? '安全なマスです。続けて採掘するか、利確できます。' : '最初のマスを選んでください。' : r?.status === 'lost' ? '地雷に当たりました。' : r ? '採掘を終えました。' : 'ベットして採掘を始めましょう。'}</div>
      </section><Settlement round={r} />
    </div><section className={s.controls}>
      <BetSelector value={live ? r.stake : stake} onChange={setStake} disabled={live || locked} limit={limits.max} />
      <label className={s.field}>地雷の数<select value={mines} disabled={live || locked} onChange={e => setCount(Number(e.target.value))}>
        {Array.from({ length: 24 }, (_, i) => <option value={i + 1} key={i}>{i + 1}個</option>)}</select></label>
      <div className={s.metrics}><div><small>現在の倍率</small><b>{fmtX(current)}</b></div><div><small>次の宝石</small><b>{fmtX(next)}</b></div></div>
      <button className={s.action} disabled={locked || (live ? opened === 0 : stake < 1 || stake > (table?.balance ?? 0))}
        onClick={() => void act(live ? { action: 'cashout', id: r.id } : { action: 'start', id: crypto.randomUUID(), stake, mineCount: count })}>
        {live ? <><Gem />利確する {money(opened ? cashoutValue(r.stake, current) : 0)}</> : <><Pickaxe />採掘を始める</>}</button>
      <p>安全なマスをすべて開けると自動利確。途中で画面を閉じても、同じ盤面から再開できます。</p>
    </section></div><TableMessage error={error} refresh={refresh} /><TableFoot />
  </article>;
}
