import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Dices, Repeat2, Trash2, X } from 'lucide-react';
import { coinBurst, cutIn, flash, popText, prefersReducedMotion, sfx } from '../../components/finance/fx/casinoFx';
import { limits, money, sicBetLabel, sicOdds, sicSpots, type Round, type Wagers } from '../../../shared/soloCasino';
import { DiceHistory, Result, TableFoot, TableIntro, TableMessage } from './SoloTableUI';
import { useSoloTable } from './useSoloTable';
import { showStageOnPhone } from './phone';
import s from './SoloTables.module.css';

const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const chips = [1, 10, 100, 500, 1000, 10000];
const faces = [1, 2, 3, 4, 5, 6];
/** ボードの並び。上から大小・奇偶、ゾロ目、合計、ダブル、シングル */
const sections = [
  { title: '大小・奇偶', keys: ['small', 'odd', 'even', 'big'], cols: 4 },
  { title: 'ゾロ目', keys: [...faces.map(n => 'triple' + n), 'any'], cols: 7 },
  { title: '合計', keys: Array.from({ length: 14 }, (_, i) => 'sum' + (i + 4)), cols: 7 },
  { title: 'ダブル', keys: faces.map(n => 'double' + n), cols: 6 },
  { title: 'シングル', keys: faces.map(n => 'face' + n), cols: 6 },
];
const outcomes = faces.flatMap(a => faces.flatMap(b => faces.map(c => [a, b, c])));
const short = (n: number) => n >= 10000 ? (n / 10000).toLocaleString('ja-JP', { maximumFractionDigits: 1 }) + '万'
  : n >= 1000 ? (n / 1000).toLocaleString('ja-JP', { maximumFractionDigits: 1 }) + '千' : String(n);
const chipTone = (n: number) => n >= 10000 ? 'red' : n >= 1000 ? 'gold' : n >= 500 ? 'violet' : n >= 100 ? 'green' : n >= 10 ? 'blue' : 'ivory';
const randomFaces = () => [0, 1, 2].map(() => 1 + Math.floor(Math.random() * 6));
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

function Die({ value, rolling, idle }: { value?: number; rolling?: boolean; idle?: boolean }) {
  return <div className={s.die} data-red={value === 1 || value === 4} data-rolling={rolling} data-idle={idle}>
    {Array.from({ length: 9 }, (_, i) => <i key={i} data-on={!!value && pips[value - 1].includes(i)} />)}
  </div>;
}
/** 枠の中に描く小さなサイコロ */
function MiniDice({ values }: { values: number[] }) {
  return <span className={s.mini} aria-hidden="true">{values.map((v, k) => <span key={k} data-red={v === 1 || v === 4}>
    {Array.from({ length: 9 }, (_, i) => <i key={i} data-on={pips[v - 1].includes(i)} />)}</span>)}</span>;
}
function SpotFace({ id }: { id: string }) {
  const n = Number(id.slice(-1));
  if (id === 'small') return <><b>小</b><small>合計 4–10</small></>;
  if (id === 'big') return <><b>大</b><small>合計 11–17</small></>;
  if (id === 'odd') return <><b>奇数</b><small>合計が奇数</small></>;
  if (id === 'even') return <><b>偶数</b><small>合計が偶数</small></>;
  if (id === 'any') return <><b>全ゾロ目</b><small>どれでも</small></>;
  if (id.startsWith('triple')) return <MiniDice values={[n, n, n]} />;
  if (id.startsWith('double')) return <MiniDice values={[n, n]} />;
  if (id.startsWith('face')) return <MiniDice values={[n]} />;
  return <b className={s.sumLabel}>{id.slice(3)}</b>;
}

/** ロール中だけサイコロの目をめまぐるしく入れ替える */
function useTumble(rolling: boolean) {
  const [shown, setShown] = useState(randomFaces);
  useEffect(() => {
    if (!rolling) return;
    const timer = window.setInterval(() => setShown(randomFaces()), 90);
    return () => clearInterval(timer);
  }, [rolling]);
  return shown;
}

export function CasinoSicBo() {
  const { table, locked, error, act, refresh, syncBalance } = useSoloTable('sic-bo');
  const [chip, setChip] = useState(100);
  const [wagers, setWagers] = useState<Wagers>({});
  const [rolling, setRolling] = useState(false);
  /** ロール中は前回までの出目を見せ続ける（結果が先に見えないように） */
  const [heldHistory, setHeldHistory] = useState<Round[] | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const tumble = useTumble(rolling);
  const r = rolling ? null : table?.round;
  const total = Object.values(wagers).reduce((a, b) => a + b, 0);
  const available = Math.min(limits.max, table?.balance ?? 0);
  const dice = rolling ? tumble : r?.dice ?? [];
  const faceUp = dice.length ? dice : [5, 2, 6];
  const sum = dice.reduce((a, b) => a + b, 0);
  const triple = dice.length === 3 && dice.every(n => n === dice[0]);
  const showHits = !!r?.dice && !total;
  const best = useMemo(() => total ? Math.max(...outcomes.map(d => Object.entries(wagers).reduce((a, [key, bet]) => a + bet * sicOdds(key, d), 0))) : 0, [wagers, total]);
  const busy = locked || rolling;

  const place = (key: string) => {
    if (busy || total + chip > available) return;
    setWagers(w => ({ ...w, [key]: (w[key] ?? 0) + chip }));
    sfx('deal', .6);
  };
  const remove = (key: string) => setWagers(w => Object.fromEntries(Object.entries(w).filter(([k]) => k !== key)));
  const celebrate = (round: Round) => {
    const stage = stageRef.current;
    const net = round.payout - round.stake;
    const hits = sicSpots.filter(spot => round.wagers?.[spot.key] && sicOdds(spot.key, round.dice!)).map(spot => sicBetLabel(spot.key));
    if (round.dice?.every(n => n === round.dice![0])) flash('#ffd36b', .3);
    if (net > 0) {
      const big = round.multiple >= 1000;
      coinBurst(stage, big ? 40 : 22, { spread: big ? 1.4 : 1 });
      sfx(big ? 'fanfare' : 'coin');
      cutIn('+' + money(net), { tone: 'gold', sub: '的中 ' + hits.join('・'), duration: 1300 });
    } else if (round.payout > 0) {
      popText(stage, '一部的中', { size: 22 });
      sfx('chime');
    } else {
      popText(stage, 'はずれ', { tone: 'bad', size: 22 });
      sfx('bad', .6);
    }
  };
  const roll = async () => {
    if (busy || !total || total > available) return;
    showStageOnPhone(stageRef.current, 190);
    setRolling(true);
    setHeldHistory(table?.history ?? []);
    sfx('dice');
    const [next] = await Promise.all([act({ action: 'start', id: crypto.randomUUID(), wagers }, { holdBalance: true }), wait(prefersReducedMotion() ? 200 : 1000)]);
    setRolling(false);
    setHeldHistory(null);
    if (next) syncBalance(next.balance);
    if (next?.round) { setWagers({}); celebrate(next.round); }
  };
  /** チップ額の選択。広い画面はボードの上、スマホは下の操作バーに置く */
  const rack = (place: 'boardRack' | 'dockRack') => <div className={s.rack + ' ' + s[place]} role="group" aria-label="チップ額">
    {chips.map(n => <button key={n} type="button" className={s.chip} data-tone={chipTone(n)} aria-pressed={chip === n}
      aria-label={'チップ ' + money(n)} onClick={() => setChip(n)}>{short(n)}</button>)}
  </div>;
  const repeat = () => setWagers({ ...table?.round?.wagers });
  const double = () => setWagers(w => Object.fromEntries(Object.entries(w).map(([k, n]) => [k, n * 2])));

  return <article className={s.game + ' ' + s.sic}>
    <TableIntro name="シックボー" english="Sic Bo">3つのサイコロの出目を予想。好きな枠にいくつでもチップを置けます。</TableIntro>
    <div className={s.layout}><div className={s.main}>
      <section ref={stageRef} className={s.stage + ' ' + s.diceTable} data-phase={rolling ? 'live' : r?.status ?? 'idle'} aria-label="サイコロ">
        <div className={s.art} />
        <div className={s.bowl}><div className={s.dice} key={rolling ? 'rolling' : r?.id ?? 'empty'} data-land={!!r}>
          {[0, 1, 2].map(i => <Die key={i} value={faceUp[i]} rolling={rolling} idle={!dice.length} />)}</div></div>
        <div className={s.total} role="status">
          {rolling ? <span>ロール中…</span> : dice.length ? <>
            <span>合計</span><strong>{sum}</strong>
            <span className={s.tags}>{triple ? <em data-tag="triple">ゾロ目</em> : <>
              <em data-tag={sum <= 10 ? 'small' : 'big'}>{sum <= 10 ? '小' : '大'}</em>
              <em>{sum % 2 ? '奇数' : '偶数'}</em></>}</span>
          </> : <span>チップを置いてロールしましょう</span>}
        </div>
      </section>
      <Result round={r} label={r?.dice ? '出目 ' + r.dice.join('・') : ''}
        detail={r?.wagers ? '的中 ' + (sicSpots.filter(spot => r.wagers?.[spot.key] && sicOdds(spot.key, r.dice!)).length) + '枠' : undefined} />
      <section className={s.board} aria-label="ベットボード">
        {rack('boardRack')}
        {sections.map(section => <div key={section.title} className={s.section}>
          <h3>{section.title}</h3>
          <div className={s.spots} style={{ '--cols': section.cols } as CSSProperties}>{section.keys.map(key => {
            const spot = sicSpots.find(item => item.key === key)!;
            const bet = wagers[key];
            const hit = showHits && sicOdds(key, r!.dice!) > 0;
            const won = hit && !!r?.wagers?.[key];
            return <button key={key} type="button" className={s.spot} data-kind={key.replace(/\d+$/, '')} data-hit={hit} data-won={won}
              disabled={busy || total + chip > available}
              aria-label={`${sicBetLabel(key)}、配当 ${spot.odds}倍${bet ? '、ベット ' + money(bet) : ''}${won ? '、的中' : hit ? '、当たり目' : ''}`}
              onClick={() => place(key)} onContextMenu={e => { if (bet) { e.preventDefault(); remove(key); } }}>
              <span className={s.spotFace}><SpotFace id={key} /></span>
              <span className={s.odds}>×{spot.odds}</span>
              {bet ? <span className={s.stack} data-tone={chipTone(bet)}>{short(bet)}</span> : won ? <span className={s.winTag}>的中</span> : null}
            </button>;
          })}</div>
        </div>)}
        <p className={s.boardHint}>枠を押すと選んだチップを置きます。置いたチップはベット一覧か、右クリックで外せます。</p>
      </section>
    </div><section className={s.controls} aria-label="ベット">
      <div className={s.ticket}>
        <h3>今回のベット</h3>
        {total ? <ul>{Object.entries(wagers).map(([key, n]) => <li key={key}>
          <span>{sicBetLabel(key)}</span><b>{money(n)}</b>
          <button type="button" aria-label={sicBetLabel(key) + 'のベットを外す'} disabled={busy} onClick={() => remove(key)}><X size={14} aria-hidden="true" /></button>
        </li>)}</ul> : <small>ボードの枠を押してチップを置いてください。</small>}
        <dl>
          <div><dt>合計ベット</dt><dd>{money(total)}</dd></div>
          <div><dt>最大払い戻し</dt><dd>{money(best)}</dd></div>
        </dl>
      </div>
      <div className={s.tools}>
        <button type="button" disabled={!total || busy} onClick={() => setWagers({})}><Trash2 size={15} aria-hidden="true" />クリア</button>
        <button type="button" disabled={!table?.round?.wagers || busy} onClick={repeat}><Repeat2 size={16} aria-hidden="true" />前回と同じ</button>
        <button type="button" disabled={!total || busy || total * 2 > available} onClick={double}>×2</button>
      </div>
      {total > available && <small className={s.warn}>残高またはベット上限（{money(limits.max)}）を超えています。</small>}
      <div className={s.dockBar}>
        {rack('dockRack')}
        <div className={s.dockRow}>
          <button type="button" className={s.dockTool} disabled={!table?.round?.wagers || busy} onClick={repeat}>
            <Repeat2 size={18} aria-hidden="true" /><span>前回と同じ</span></button>
          <button type="button" className={s.dockTool} disabled={!total || busy} onClick={() => setWagers({})}>
            <Trash2 size={17} aria-hidden="true" /><span>クリア</span></button>
          <button type="button" className={s.action} data-mode="start" disabled={busy || !total || total > available} onClick={() => void roll()}>
            <Dices aria-hidden="true" />{rolling ? 'ロール中…' : total ? 'ロールする' : 'チップを置いてください'}{total > 0 && !rolling && <b>{money(total)}</b>}</button>
        </div>
      </div>
      <details className={s.rules}><summary>ルール</summary>
        <p>「小」は合計4〜10、「大」は11〜17。ゾロ目が出ると大小・奇偶はすべて外れます。シングルは出た個数に応じて2〜4倍。配当倍率は元本込みです。</p>
      </details>
    </section><div className={s.extra}>
      <DiceHistory rounds={heldHistory ?? table?.history ?? []} />
    </div></div><TableMessage error={error} refresh={refresh} /><TableFoot />
  </article>;
}
