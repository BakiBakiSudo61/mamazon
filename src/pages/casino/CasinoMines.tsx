import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Bomb, Gem, Minus, Pickaxe, Plus, Shuffle } from 'lucide-react';
import { BetSelector } from '../../components/finance/ui/BetSelector';
import { coinBurst, cutIn, flash, popText, sfx, shake } from '../../components/finance/fx/casinoFx';
import { fmtX, cashoutValue, limits, minesMultiple, money } from '../../../shared/soloCasino';
import { Result, TableFoot, TableIntro, TableMessage } from './SoloTableUI';
import { useSettled } from './useSettled';
import { useSoloTable } from './useSoloTable';
import { showStageOnPhone } from './phone';
import s from './SoloTables.module.css';

const presets = [1, 3, 5, 10, 20, 24];
const gemGlyphs = ['◆', '◇', '✦'];
const gemColors = ['#7dffd0', '#c4fff0', '#f3d49c', '#4fe0a8'];

export function CasinoMines() {
  const { table, locked, error, act, refresh } = useSoloTable('mines');
  const [stake, setStake] = useState(100);
  const [count, setCount] = useState(3);
  const stageRef = useRef<HTMLElement>(null);
  const ladderRef = useRef<HTMLOListElement>(null);
  const dug = useRef({ id: '', opened: 0 });
  const r = table?.round;
  const live = r?.status === 'active';
  const over = !!r && !live;
  const mines = live ? r.mineCount! : count;
  const safe = 25 - mines;
  const opened = live ? r.opened?.length ?? 0 : 0;
  const current = live ? r.multiple : 100;
  const next = opened < safe ? minesMultiple(mines, opened + 1) : null;
  const chance = opened < safe ? (safe - opened) / (25 - opened) : 0;
  const tileAt = (tile: number) => stageRef.current?.querySelector(`[data-tile="${tile}"]`);

  // 宝石を掘り当てたら、そのマスで倍率を見せる
  useEffect(() => {
    if (!r) return;
    const found = r.opened?.length ?? 0;
    const last = dug.current;
    dug.current = { id: r.id, opened: found };
    if (last.id !== r.id || found <= last.opened) return;
    const el = tileAt(r.opened![found - 1]);
    popText(el, fmtX(r.multiple), { tone: 'good', size: 20 });
    coinBurst(el, 7, { spread: .45, glyphs: gemGlyphs, colors: gemColors });
    sfx('chime');
  }, [r]);

  // 現在の段が見えるように倍率の段を横に送る
  useEffect(() => {
    const list = ladderRef.current;
    const item = list?.querySelector<HTMLElement>('[data-state="next"]') ?? [...list?.querySelectorAll<HTMLElement>('[data-state="done"]') ?? []].pop() ?? list?.firstElementChild as HTMLElement | null;
    if (list && item) list.scrollTo({ left: item.offsetLeft - list.clientWidth / 2 + item.clientWidth / 2, behavior: 'smooth' });
  }, [opened, mines]);

  useSettled(table, round => {
    const stage = stageRef.current;
    if (round.status === 'lost') {
      flash('#ff5a36', .38);
      shake(stage, 14, 460);
      sfx('bad');
      cutIn('BOMB', { tone: 'bad', size: 'small', sub: (round.opened?.length ?? 0) + 1 + 'マス目で地雷', duration: 1100 });
    } else {
      const clear = (round.opened?.length ?? 0) + (round.mineCount ?? 0) === 25;
      flash('#7dffd0', .24);
      coinBurst(stage, clear ? 42 : 26, { spread: clear ? 1.4 : 1, glyphs: gemGlyphs, colors: gemColors });
      sfx(clear ? 'fanfare' : 'coin');
      cutIn(fmtX(round.multiple), { tone: 'gold', sub: (clear ? '全マス採掘 ' : '採掘成功 ') + '+' + money(Math.max(0, round.payout - round.stake)), duration: 1300 });
    }
  });

  const dig = () => {
    if (!live) return;
    const hidden = Array.from({ length: 25 }, (_, i) => i).filter(i => !r.opened?.includes(i));
    const tile = hidden[Math.floor(Math.random() * hidden.length)];
    void act({ action: 'open', tile, id: r.id });
  };
  const start = async () => {
    showStageOnPhone(stageRef.current);
    const nextTable = await act({ action: 'start', id: crypto.randomUUID(), stake, mineCount: count });
    if (nextTable?.round?.status === 'active') sfx('swish');
  };
  const status = live ? (opened ? `安全です。あと${safe - opened}個の宝石が眠っています。` : '好きなマスを選んで掘ってください。')
    : r?.status === 'lost' ? '地雷に当たりました。' : r ? '採掘を終えました。' : 'ベット額と地雷の数を決めて、採掘を始めましょう。';

  return <article className={s.game + ' ' + s.mines}>
    <TableIntro name="マインズ" english="Mines">地雷を避けて宝石を掘るほど倍率アップ。どこで利確するかはあなた次第。</TableIntro>
    <div className={s.layout}><div className={s.main}>
      <section ref={stageRef} className={s.stage + ' ' + s.minefield} data-phase={live ? 'live' : r?.status ?? 'idle'} aria-label="採掘盤">
        <div className={s.art} />
        <div className={s.stageBar}>
          <span><Gem size={15} aria-hidden="true" />宝石 <b>{live ? opened : r?.opened?.length ?? 0}</b> / {live ? safe : 25 - (r?.mineCount ?? count)}</span>
          <span><Bomb size={15} aria-hidden="true" />地雷 <b>{r && !live ? r.mineCount : mines}</b></span>
          <span data-risk={chance < .5 ? 'high' : chance < .8 ? 'mid' : 'low'}>次も安全 <b>{live ? Math.round(chance * 100) + '%' : '—'}</b></span>
        </div>
        <div className={s.grid} data-over={over}>{Array.from({ length: 25 }, (_, tile) => {
          const gem = !!r?.opened?.includes(tile);
          const bomb = !!r?.mines?.includes(tile);
          const kind = gem ? 'gem' : bomb ? 'bomb' : 'hidden';
          const label = gem ? '宝石' : bomb ? '地雷' : '未開封';
          return <button key={tile} type="button" data-tile={tile} className={s.tile} data-kind={kind} data-hit={r?.hit === tile}
            style={{ '--i': tile } as CSSProperties} disabled={!live || locked || gem}
            aria-label={`${Math.floor(tile / 5) + 1}行${tile % 5 + 1}列・${label}`}
            onClick={() => void act({ action: 'open', tile, id: r?.id })}>
            <span className={s.tileFace}>{gem ? <Gem aria-hidden="true" /> : bomb ? <Bomb aria-hidden="true" /> : null}</span></button>;
        })}</div>
        <ol ref={ladderRef} className={s.ladder} aria-label="宝石の数ごとの倍率">
          {Array.from({ length: safe }, (_, i) => {
            const n = i + 1;
            const state = live && n <= opened ? 'done' : live && n === opened + 1 ? 'next' : undefined;
            return <li key={n} data-state={state}><small>{n}個</small><b>{fmtX(minesMultiple(mines, n))}</b></li>;
          })}
        </ol>
        <p className={s.stageStatus} role="status">{status}</p>
      </section>
    </div><section className={s.controls} aria-label="ベット">
      <BetSelector value={live ? r.stake : stake} onChange={setStake} disabled={live || locked} limit={limits.max} />
      <fieldset className={s.group} disabled={live || locked}>
        <legend>地雷の数</legend>
        <div className={s.stepper}>
          <button type="button" aria-label="地雷を1個減らす" disabled={mines <= 1} onClick={() => setCount(Math.max(1, count - 1))}><Minus size={16} aria-hidden="true" /></button>
          <output aria-live="polite"><b>{mines}</b>個<small>宝石 {safe}個</small></output>
          <button type="button" aria-label="地雷を1個増やす" disabled={mines >= 24} onClick={() => setCount(Math.min(24, count + 1))}><Plus size={16} aria-hidden="true" /></button>
        </div>
        <div className={s.choices}>{presets.map(n => <button key={n} type="button" aria-pressed={mines === n} onClick={() => setCount(n)}>{n}</button>)}</div>
      </fieldset>
      <div className={s.preview} data-live={live}>
        <small>{live ? (opened ? 'いま利確すると' : '1個目の宝石で') : '1個目の宝石で'}</small>
        <strong>{live && opened ? money(cashoutValue(r.stake, current, 'mines', r.started)) : fmtX(minesMultiple(mines, 1))}</strong>
        <span>{live ? (next ? '次の宝石で ' + fmtX(next) + '（' + money(cashoutValue(r.stake, next, 'mines', r.started)) + '）' : 'すべて掘り当てました') : '受け取り ' + money(cashoutValue(stake, minesMultiple(mines, 1), 'mines'))}</span>
      </div>
      <div className={s.dockBar}>{live ? <div className={s.actions}>
        <button type="button" className={s.action} data-mode="cashout" disabled={locked || opened === 0} onClick={() => void act({ action: 'cashout', id: r.id })}>
          <Gem aria-hidden="true" />利確する<b>{money(opened ? cashoutValue(r.stake, current, 'mines', r.started) : 0)}</b></button>
        <button type="button" className={s.secondary} disabled={locked} onClick={dig}><Shuffle size={17} aria-hidden="true" /><span className={s.digLabel}>ランダムに掘る</span></button>
      </div> : <button type="button" className={s.action} data-mode="start" disabled={locked || stake < 1 || stake > (table?.balance ?? 0)} onClick={() => void start()}>
        <Pickaxe aria-hidden="true" />{money(stake)} で採掘開始</button>}</div>
      <details className={s.rules}><summary>ルール</summary>
        <p>5×5のマスに地雷が隠れています。宝石を掘るたびに倍率が上がり、地雷を掘るとベットは没収です。安全なマスをすべて開けると自動で利確します。途中で画面を閉じても、同じ盤面から再開できます。</p>
      </details>
    </section><div className={s.extra}>
      <Result round={r} label={r?.status === 'lost' ? '地雷に当たりました' : fmtX(r?.multiple ?? 100) + ' で利確'}
        detail={r && !live ? '宝石 ' + (r.opened?.length ?? 0) + '個 · 地雷 ' + r.mineCount + '個' : undefined} />
    </div></div><TableMessage error={error} refresh={refresh} /><TableFoot />
  </article>;
}
