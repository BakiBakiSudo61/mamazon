import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ArrowLeftRight, Eye, Flag, Layers, Shuffle, TriangleAlert } from 'lucide-react';
import { pokerHandNames, pokerRaises, type PokerCard, type PokerLog, type PokerRoomView, type PokerScuffle, type PokerSeat } from '../../../shared/antiFairplayPoker';
import { antiFairplayPokerPath, antiFairplayPokerRoomsApi } from '../../../shared/casinoRooms';
import { GameHeader } from '../../components/finance/ui/GameHeader';
import kit from '../../components/finance/ui/kit.module.css';
import { coinBurst, crackAt, crackOn, cutIn, flash, floatNumber, popText, prefersReducedMotion, shake, sfx, type FxTone } from '../../components/finance/fx/casinoFx';
import { OnlineCasinoRoom, type GameProps } from './OnlineCasinoRoom';
import { PokerBlackout } from './PokerBlackout';
import buttons from './OnlineCasinoRoom.module.css';
import styles from './CasinoAntiFairplayPoker.module.css';

const stageNames = { exchange: '手札を交換', declare: '役を宣言', respond: '勝負・ダウト・降りる' };
/** 段階が変わったときのカットイン（アーティファクト版の「〇〇フェイズ」） */
const stageCutIns = {
  exchange: { text: '交換フェイズ', sub: 'いらない札を選べ' },
  declare: { text: '宣言フェイズ', sub: '伏せて役を言え。嘘でもいい' },
  respond: { text: '勝負か、ダウトか', sub: '信じる？ 疑う？ 台パン？' },
};
const faces: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const eventNames: Record<NonNullable<PokerLog['event']>, string> = {
  deal: '配札', showdown: '勝負結果', 'slam-hit': '台パン成功', 'slam-miss': '台パン失敗',
  flip: 'ちゃぶ台返し', 'doubt-hit': 'ダウト成功', 'doubt-miss': 'ダウト失敗',
  punch: '殴打', 'punch-miss': '空振り', 'swap-caught': 'すり替え発覚', resume: '対局再開',
};
const logLabel = (entry: PokerLog) => entry.event ? eventNames[entry.event] : entry.kind === 'tell' ? '卓の異変' : '卓の進行';

/** 出来事ごとの大きなカットイン */
const eventCutIns: Partial<Record<NonNullable<PokerLog['event']>, { text: string; tone: FxTone; sound: Parameters<typeof sfx>[0] }>> = {
  'slam-hit': { text: '不正発覚！', tone: 'good', sound: 'good' },
  'slam-miss': { text: '冤罪！', tone: 'bad', sound: 'bad' },
  'doubt-hit': { text: '嘘発覚！', tone: 'good', sound: 'good' },
  'doubt-miss': { text: 'ダウト失敗！', tone: 'bad', sound: 'bad' },
  flip: { text: 'ちゃぶ台返し！！', tone: 'bad', sound: 'punch' },
  punch: { text: 'オラァッ！', tone: 'bad', sound: 'punch' },
  'punch-miss': { text: '遅ぇよ', tone: 'plain', sound: 'swish' },
  'swap-caught': { text: 'バレた！', tone: 'bad', sound: 'bad' },
};

export function CasinoAntiFairplayPoker() {
  return (
    <div className={`${kit.game} ${kit.gameWide} ${styles.page}`}>
      <GameHeader icon={Layers} title="アンチ・フェアプレイ・ポーカー" desc="2〜4人のポーカー × ダウト。伏せた札で役を宣言し、ハッタリとイカサマを見破ろう。" />
      <OnlineCasinoRoom<PokerRoomView>
        pagePath={antiFairplayPokerPath}
        apiPath={antiFairplayPokerRoomsApi}
        playPollMs={450}
        deadline={(room) => room.endsAt}
        playingMessage={(room) => room.scuffle ? '卓の進行を一時停止中' : room.stage ? stageNames[room.stage] : '対局中'}
        emptyResult="勝者なし"
        nextRoundLabel={(room) => room.matchOver ? 'もう一局' : '次のラウンドを始める'}
        rule="時間切れは、交換なし・実際の役で宣言・勝負を自動で選びます。チップはこの卓専用です。"
        board={PokerBoard}
      />
    </div>
  );
}

/** ログの文に名前が出てくる参加者を探す（擬音や顔の反応を、その人の席に出すため） */
function seatNamed(players: PokerSeat[], text: string) {
  return [...players].sort((a, b) => b.name.length - a.name.length).find((player) => text.startsWith(player.name));
}

function PokerBoard(props: GameProps<PokerRoomView>) {
  const { room } = props;
  const table = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState<{ id: number; text: string; side: 'left' | 'right' } | null>(null);
  const [reactions, setReactions] = useState<Record<number, Face>>({});

  /* --- 新しいログを読んで、出来事ごとに演出を出す --- */
  const seenLog = useRef(room.logs.at(-1)?.id ?? 0);
  const playLogs = useEffectEvent(() => {
    const fresh = room.logs.filter((entry) => entry.id > seenLog.current);
    if (!fresh.length) return;
    seenLog.current = fresh.at(-1)!.id;
    const el = table.current;
    const seatEl = (player?: PokerSeat) => player ? el?.querySelector(`[data-seat="${player.seat}"]`) : null;
    const react = (player: PokerSeat | undefined, face: Face, ms = 1800) => {
      if (!player) return;
      setReactions((current) => ({ ...current, [player.seat]: face }));
      setTimeout(() => setReactions((current) => { const next = { ...current }; if (next[player.seat] === face) delete next[player.seat]; return next; }), ms);
    };
    // 1回のポーリングで届いたログのうち、最後の大きな出来事だけをカットインにする
    const big = fresh.findLast((entry) => entry.event && eventCutIns[entry.event]);
    for (const entry of fresh) {
      const actor = seatNamed(room.players, entry.text);
      if (entry.event === 'deal') {
        sfx('swish', .7);
        popText(el?.querySelector('[data-deck]'), 'ｼｬｯｼｬｯ');
      } else if (entry.kind === 'tell' && !entry.event) {
        const target = seatEl(actor) ?? el;
        if (entry.text.includes('UFO')) {
          const side = Math.random() < .5 ? 'left' : 'right';
          setEdge({ id: entry.id, text: `あそこにUFOが！`, side });
          setTimeout(() => setEdge((current) => current?.id === entry.id ? null : current), 1600);
          react(actor, 'surprised');
          sfx('glitch');
        } else if (entry.text.includes('チップ')) {
          popText(el?.querySelector('[data-pot]'), 'ﾁｬﾘ…', { tone: 'good' });
          sfx('chime', .6);
        } else if (entry.text.includes('袖')) {
          popText(target, 'ｽｯ…');
          sfx('swish', .5);
        } else if (entry.text.includes('交換')) {
          popText(target, 'ｼｭｯ');
          sfx('deal', .6);
        } else popText(target, '…？');
      } else if (entry.event === 'punch') {
        const r = seatEl(actor)?.getBoundingClientRect();
        crackAt(r ? r.left + r.width / 2 : innerWidth / 2, r ? r.top + r.height / 2 : innerHeight / 2, 1.6);
        popText(seatEl(actor) ?? el, 'ドゴォ！', { size: 26 });
        flash('#fff', .8);
        shake(el, 16);
        react(actor, 'punch', 1400);
      } else if (entry.event === 'slam-hit' || entry.event === 'slam-miss') {
        crackOn(el, 1.4);
        shake(el, 12);
        flash(entry.event === 'slam-hit' ? '#f0bd4f' : '#d23a2c', .35);
        const accused = room.players.find((player) => entry.text.includes(`${player.name}の`) || entry.text.includes(`${player.name}を`));
        react(accused, entry.event === 'slam-hit' ? 'busted' : 'taunt', 2400);
      } else if (entry.event === 'doubt-hit' || entry.event === 'doubt-miss') {
        shake(el, 6);
      } else if (entry.event === 'flip') {
        flipTable(el);
        react(actor, 'grin', 2200);
      } else if (entry.event === 'swap-caught') {
        shake(el, 14);
        flash('#d23a2c', .35);
      } else if (entry.event === 'showdown') {
        const you = room.players.find((player) => player.you);
        if (you?.won) coinBurst(el?.querySelector('[data-pot]'), 22);
      }
    }
    if (big?.event) {
      const conf = eventCutIns[big.event]!;
      const sub = big.text.replace(conf.text, '').trim();
      cutIn(conf.text, { tone: conf.tone, sub: sub.length <= 40 ? sub : undefined, duration: big.event === 'flip' ? 1600 : 1300 });
      sfx(conf.sound);
      if (big.event === 'flip') sfx('thud', 1.4);
    }
  });
  const latestId = room.logs.at(-1)?.id;
  useEffect(() => { playLogs(); }, [latestId]);

  /* --- 段階の切り替わりを「〇〇フェイズ」で知らせる --- */
  const seenStage = useRef(room.stage);
  useEffect(() => {
    if (room.stage === seenStage.current) return;
    seenStage.current = room.stage;
    if (!room.stage || room.scuffle) return;
    const conf = stageCutIns[room.stage];
    cutIn(conf.text, { tone: 'info', sub: conf.sub, size: 'small', duration: 1100 });
    sfx('chime', .5);
  }, [room.stage, room.scuffle]);

  /* --- チップとポットの増減を数字で浮かべる --- */
  const lives = room.players.map((player) => `${player.seat}:${player.life}`).join(',');
  const lastLives = useRef(new Map(room.players.map((player) => [player.seat, player.life])));
  const lastPot = useRef(room.pot);
  useEffect(() => {
    const el = table.current;
    for (const player of room.players) {
      const before = lastLives.current.get(player.seat);
      if (before !== undefined && before !== player.life) {
        floatNumber(el?.querySelector(`[data-life="${player.seat}"]`), player.life - before);
        if (player.life < before - 60) setReactions((current) => current[player.seat] ? current : { ...current, [player.seat]: 'busted' });
      }
      lastLives.current.set(player.seat, player.life);
    }
    if (room.pot !== lastPot.current) {
      const pot = el?.querySelector('[data-pot]');
      floatNumber(pot, room.pot - lastPot.current);
      pot?.animate([{ transform: 'scale(1.25)', color: '#fff6e2' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
      if (room.pot > lastPot.current) sfx('coin', .5);
      lastPot.current = room.pot;
    }
  }, [lives, room.pot, room.players]);

  const latest = room.logs.at(-1);
  const doubt = latest?.event === 'showdown' ? room.logs.at(-2) : undefined;
  const showDoubt = doubt?.event === 'doubt-hit' || doubt?.event === 'doubt-miss';
  const currentStage = room.stage && Object.keys(stageNames).indexOf(room.stage);
  const scuffle = room.scuffle;
  const scuffleSeconds = scuffle ? Math.max(0, Math.ceil((scuffle.endsAt - props.serverNow) / 1000)) : 0;
  const yourCards = room.players.find((player) => player.you)?.hand ?? [];
  const faceOf = (player: PokerSeat): Face => reactions[player.seat]
    ?? (scuffle && scuffle.target === player.name ? 'ko' : player.won ? 'grin' : room.phase === 'finished' && room.players.some((seat) => seat.won) ? 'busted' : 'normal');

  return (
    <div ref={table} className={styles.tableEffects} data-stage={room.stage ?? room.phase}>
      <ol className={styles.stages} aria-label="ラウンドの進行">
        {Object.values(stageNames).map((name, index) => (
          <li key={name} aria-current={currentStage === index ? 'step' : undefined} data-complete={room.phase === 'finished' || (typeof currentStage === 'number' && currentStage > index)}>
            <span aria-hidden="true">{index + 1}</span>{name}
          </li>
        ))}
      </ol>
      {latest && <div className={styles.eventArea} role="status">
        <PokerEvent entry={latest} key={latest.id} />
        {showDoubt && <p className={styles.doubtSummary}><Eye size={15} aria-hidden="true" />{logLabel(doubt)} · {doubt.text}</p>}
      </div>}
      {edge && <div className={styles.edge} data-side={edge.side} aria-hidden="true">{edge.side === 'left' && <span>←</span>}{edge.text}{edge.side === 'right' && <span>→</span>}</div>}
      {scuffle?.role === 'attacker' && (
        <ScuffleSwap key={scuffle.endsAt} scuffle={scuffle} seconds={scuffleSeconds} own={yourCards} busy={props.busy}
          onSwap={(index, targetIndex) => { sfx('swish'); props.onPlay('punch-swap', { index, targetIndex, stage: room.stage }); }} />
      )}
      {scuffle?.role === 'target' && <PokerBlackout attacker={scuffle.attacker} seconds={scuffleSeconds} />}
      <PokerRound key={room.stage ?? 'summary'} {...props} faceOf={faceOf} />
    </div>
  );
}

/** ちゃぶ台返し：卓が手前にめくれ上がり、札が四方へ飛び散る */
function flipTable(el: HTMLElement | null | undefined) {
  if (!el) return;
  flash('#fff', .6);
  const r = el.getBoundingClientRect();
  crackAt(r.left + r.width / 2, r.top + Math.min(r.height * .5, innerHeight * .6), 2.2);
  if (prefersReducedMotion()) return;
  el.animate([
    { transform: 'none' },
    { transform: 'perspective(900px) rotateX(-52deg) translateY(-30px)', offset: .3 },
    { transform: 'perspective(900px) rotateX(-52deg) translateY(-30px)', offset: .62 },
    { transform: 'none' },
  ], { duration: 1300, easing: 'ease-in-out' });
  const x0 = r.left + r.width / 2, y0 = Math.min(r.top + r.height / 2, innerHeight * .6);
  for (let i = 0; i < 12; i++) {
    const card = document.createElement('span');
    card.className = styles.flyCard;
    card.dataset.back = String(Math.random() < .5);
    card.textContent = Math.random() < .5 ? '' : ['A♠', 'K♥', 'Q♦', 'J♣', '7♥', 'JK'][i % 6];
    card.setAttribute('aria-hidden', 'true');
    document.body.appendChild(card);
    const x1 = x0 + (Math.random() - .5) * innerWidth * 1.3, y1 = y0 - innerHeight * (.3 + Math.random() * .7);
    card.animate([
      { transform: `translate(${x0}px, ${y0}px) rotate(0deg)`, opacity: 1 },
      { transform: `translate(${x1}px, ${y1}px) rotate(${Math.random() * 1080 - 540}deg)`, opacity: 0 },
    ], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.4,1)' }).finished.then(() => card.remove(), () => card.remove());
  }
}

function PokerEvent({ entry }: { entry: PokerLog }) {
  return (
    <div className={styles.event} data-event={entry.event} data-kind={entry.kind}>
      <strong>{logLabel(entry)}</strong>
      <p>{entry.text}</p>
    </div>
  );
}

/* ===========================================
   顔 — 相手の席に出す似顔絵。出来事に合わせて表情が変わる
   =========================================== */
type Face = 'normal' | 'grin' | 'taunt' | 'punch' | 'surprised' | 'busted' | 'ko';
const faceLabels: Record<Face, string> = {
  normal: '平然', grin: 'にやり', taunt: '挑発', punch: '殴りかかる', surprised: '驚き', busted: '動揺', ko: '気絶',
};
function Avatar({ face, seat }: { face: Face; seat: number }) {
  const skin = ['#c98f62', '#d9a57a', '#b97b52', '#e0b48c'][seat % 4];
  return (
    <svg className={styles.avatar} viewBox="0 0 140 140" data-face={face} role="img" aria-label={`表情：${faceLabels[face]}`}>
      <path className={styles.avSuit} d="M16 140 C20 112 44 99 70 99 C96 99 120 112 124 140Z" />
      <path className={styles.avShirt} d="M57 101 L70 124 L83 101 Z" />
      <path className={styles.avTie} d="M67 106 L73 106 L75 130 L70 136 L65 130Z" />
      <g className={styles.avHead}>
        <ellipse cx="70" cy="62" rx="30" ry="35" fill={skin} />
        <path className={styles.avHair} d="M39 60 C34 30 54 17 74 19 C93 20 106 32 102 58 C97 42 87 35 72 35 C57 35 45 42 39 60Z" />
        {face === 'ko' ? (
          <g className={styles.avLine}><path d="M51 53 L63 65 M63 53 L51 65" /><path d="M77 53 L89 65 M89 53 L77 65" /></g>
        ) : face === 'surprised' ? (
          <g><circle cx="58" cy="59" r="6.5" fill="#fff" /><circle cx="58" cy="59" r="2.8" /><circle cx="82" cy="59" r="6.5" fill="#fff" /><circle cx="82" cy="59" r="2.8" /></g>
        ) : (
          <g className={styles.avGlasses}><rect x="43" y="51" width="24" height="14" rx="4" /><rect x="73" y="51" width="24" height="14" rx="4" /><path d="M67 56 L73 56" /></g>
        )}
        {face === 'punch' && <g className={styles.avBrows}><path d="M48 44 L64 51" /><path d="M92 44 L76 51" /></g>}
        {face === 'grin' ? <path className={styles.avMouthFill} d="M55 79 C61 92 80 92 86 79Z" />
          : face === 'taunt' ? <><path className={styles.avMouthFill} d="M57 80 C63 89 78 89 84 80Z" /><path fill="#e0707a" stroke="#3a1a12" strokeWidth="2" d="M65 85 C65 97 77 97 77 85Z" /></>
            : face === 'punch' || face === 'surprised' ? <ellipse className={styles.avMouthFill} cx="70" cy="85" rx="8" ry="9" />
              : face === 'busted' || face === 'ko' ? <path className={styles.avMouth} d="M57 85 Q61 81 65 85 T73 85 T82 85" />
                : <path className={styles.avMouth} d="M60 83 C66 87 75 86 83 79" />}
        {(face === 'busted' || face === 'ko') && <path fill="#9fd3f0" d="M102 40 C97 49 97 53 102 55 C107 53 107 49 102 40Z" />}
      </g>
      {face === 'ko' && <g className={styles.avStars}><text x="40" y="24">★</text><text x="92" y="20">★</text><text x="66" y="8">★</text></g>}
      {face === 'punch' && <g className={styles.avFist}><circle cx="114" cy="104" r="19" fill={skin} /><path className={styles.avLine} d="M101 97 H126 M100 105 H127 M101 113 H124" /></g>}
    </svg>
  );
}

function ScuffleSwap({ scuffle, seconds, own, busy, onSwap }: {
  scuffle: PokerScuffle; seconds: number; own: (PokerCard | null)[]; busy: boolean; onSwap: (index: number, targetIndex: number) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const [first, setFirst] = useState<number | null>(null);
  const [second, setSecond] = useState<number | null>(null);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: 'nearest' });
    cutIn('脳震盪！', { tone: 'good', sub: `${scuffle.target}の手札が丸見え`, duration: 1200 });
  }, [scuffle.target]);
  const available = !busy && seconds > 0 && (scuffle.swapsLeft ?? 0) > 0;

  return (
    <section ref={panel} tabIndex={-1} className={styles.swap} aria-labelledby="poker-swap-title">
      <div className={styles.swapTitle}>
        <h4 id="poker-swap-title"><ArrowLeftRight aria-hidden="true" size={18} /> {scuffle.target}がKO中！ 札をすり替える</h4>
        <span><b>{seconds}</b>秒 · 交換 {scuffle.swapsLeft ?? 0}回</span>
      </div>
      <div className={styles.swapHands}>
        {[
          { label: '自分の札', cards: own, selected: first, select: setFirst },
          { label: `${scuffle.target}の札`, cards: scuffle.targetHand ?? [], selected: second, select: setSecond },
        ].map(({ label, cards, selected, select }) => (
          <div key={label} role="group" aria-label={label}>
            <p>{label}</p>
            <div className={styles.swapCards}>
              {cards.map((card, index) => (
                <button type="button" key={index} className={styles.cardButton} disabled={!available} aria-pressed={selected === index}
                  aria-label={`${label} ${index + 1}枚目 ${cardName(card)}`} onClick={() => select(index)}>
                  <CardFace card={card} decorative />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <button type="button" className={buttons.primary} disabled={!available || first === null || second === null} onClick={() => {
        if (first === null || second === null) return;
        onSwap(first, second);
        setFirst(null);
        setSecond(null);
      }}>選んだ2枚を入れ替える（ズル）</button>
    </section>
  );
}

function PokerRound({ room, seconds, busy, onPlay, faceOf }: GameProps<PokerRoomView> & { faceOf: (player: PokerSeat) => Face }) {
  const you = room.players.find((player) => player.you);
  const [selected, setSelected] = useState<number[]>([]);
  const [target, setTarget] = useState('');
  const [claim, setClaim] = useState(you?.rank ?? 0);
  const [raise, setRaise] = useState(50);
  const board = useRef<HTMLDivElement>(null);
  const disabled = busy || seconds === 0 || !!room.scuffle;
  const opponents = room.players.filter((player) => !player.you && player.active);
  const chosenRaise = (you?.life ?? 0) >= raise ? raise : 0;
  const canRespond = room.stage === 'respond' && !you?.responded;
  const canPickCards = room.stage === 'exchange' && !you?.exchanged || room.stage === 'declare' && you?.canCheat;
  const oneCard = selected.length === 1 ? selected[0] : null;
  const targetSeat = opponents.some((opponent) => opponent.seat === Number(target)) ? Number(target) : opponents.length === 1 ? opponents[0].seat : null;
  const survivors = room.matchOver ? room.players.filter((player) => player.life > 0) : [];
  const gameResult = survivors.length === 1 ? survivors[0] : undefined;
  const bluffing = you?.rank !== null && you?.rank !== undefined && claim > you.rank;

  function play(action: string, details?: Record<string, unknown>) {
    onPlay(action, { stage: room.stage, ...details });
  }

  /** 押した瞬間の手応え（サーバーの返事を待たずに出す） */
  function slam() {
    const el = board.current;
    sfx('thud', 1.2);
    sfx('creak');
    shake(el?.closest('section'), 14);
    crackOn(el, 1.1);
    cutIn('ふざけんな！！', { tone: 'plain', size: 'small', duration: 900 });
    play('accuse', { target: targetSeat });
  }
  function punch() {
    const el = board.current?.querySelector(`[data-seat="${targetSeat}"]`) ?? board.current;
    sfx('punch');
    popText(el, 'ドゴォ！', { size: 26 });
    crackOn(el, 1);
    shake(board.current?.closest('section'), 10);
    play('punch', { target: targetSeat });
  }

  const onPunchKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.code !== 'KeyF' || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select'))) return;
    if (!you?.canPunch || disabled || targetSeat === null) return;
    event.preventDefault();
    punch();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onPunchKey(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  if (!you) return null;

  function toggle(index: number) {
    sfx('deal', .4);
    setSelected((cards) => cards.includes(index)
      ? cards.filter((value) => value !== index)
      : room.stage === 'declare' ? [index] : [...cards, index]);
  }

  return (
    <div ref={board} className={styles.board}>
      <div className={styles.felt}>
        <div className={styles.opponents}>
          {room.players.filter((player) => !player.you).map((player) => (
            <section key={player.seat} className={styles.seat} data-seat={player.seat} data-won={player.won} data-out={!player.active && room.phase !== 'waiting'} aria-label={player.name}>
              <div className={styles.who}>
                <Avatar face={faceOf(player)} seat={player.seat} />
                <div className={styles.stat}>
                  <h4>{player.name}</h4>
                  <span className={styles.life} data-life={player.seat}>LIFE <b>{player.life}</b></span>
                  <span className={styles.lifeBar} aria-hidden="true"><i style={{ width: `${Math.min(100, player.life / 15)}%` }} /></span>
                </div>
              </div>
              <div className={styles.phaseHint}>
                {player.rank !== null ? pokerHandNames[player.rank]
                  : player.claim !== null ? <>宣言 <b>{pokerHandNames[player.claim]}</b></>
                    : !player.active && room.phase !== 'waiting' ? '観戦中'
                      : room.stage === 'exchange' ? (player.exchanged ? '交換確定' : '交換中…')
                        : room.stage === 'declare' ? '思案中…' : '待機中'}
                {player.rank !== null && player.claim !== null && (
                  <small data-lie={player.claim > player.rank}>宣言：{pokerHandNames[player.claim]}（{player.claim > player.rank ? '嘘' : '本当'}）</small>
                )}
                {player.responded && room.stage === 'respond' && <small>応答済み</small>}
              </div>
              <div className={styles.opponentHand}>
                {player.hand.map((card, index) => <CardFace key={card?.id ?? index} card={card} index={index} />)}
              </div>
            </section>
          ))}
        </div>

        <div className={styles.mid}>
          <div className={styles.deck} data-deck aria-hidden="true"><span /><span /><span /><small>山札</small></div>
          <div className={styles.pot} data-pot>
            <span className={styles.chips} aria-hidden="true"><i /><i /><i /></span>
            <b>{room.pot}</b>
            <span>POT · 参加料 {room.ante}{room.stage === 'respond' ? ` · 上乗せ上限 ${room.offeredRaise}` : ''}</span>
          </div>
        </div>

        <section className={styles.yourSeat} aria-label="自分の手札">
          <div className={styles.seatHeading}>
            <h4>あなた</h4>
            <span className={styles.life} data-life={you.seat}>LIFE <b>{you.life}</b> <small>{you.wins} 勝</small></span>
            <span className={styles.myHand}><small>手役</small>{you.rank === null ? '配札待ち' : pokerHandNames[you.rank]}</span>
          </div>
          <div className={styles.yourHand}>
            {you.hand.map((card, index) => canPickCards ? (
              <button type="button" className={styles.cardButton} key={card?.id ?? index} aria-pressed={selected.includes(index)}
                aria-label={`${index + 1}枚目：${cardName(card)}`} disabled={disabled} onClick={() => toggle(index)}>
                <CardFace card={card} decorative index={index} />
              </button>
            ) : <CardFace key={card?.id ?? index} card={card} index={index} />)}
          </div>
          {you.sleeve && <p className={styles.sleeve}>袖札 <strong>{cardName(you.sleeve)}</strong></p>}
        </section>
      </div>

      {room.phase === 'playing' && you.active && (
        <section className={styles.moves} aria-label="卓での操作">
          {room.stage === 'exchange' && (
            <div className={styles.row}>
              <button type="button" className={styles.bigBtn} disabled={disabled || you.exchanged}
                onClick={() => { sfx('swish'); play('exchange', { indices: selected }); }}>
                <Shuffle size={17} aria-hidden="true" />{you.exchanged ? '交換済み' : selected.length ? `${selected.length}枚交換する` : '交換せずに確定'}
              </button>
              {!you.exchanged && <span className={styles.hint}>交換する札をタップ（何枚でも）</span>}
            </div>
          )}
          {room.stage === 'declare' && (
            you.claim === null ? (
              <div className={styles.declare}>
                <label>宣言する役<select value={claim} onChange={(event) => setClaim(Number(event.target.value))} disabled={disabled}>
                  {pokerHandNames.map((name, rank) => <option key={name} value={rank}>{name}</option>)}
                </select></label>
                <span className={styles.tag} data-lie={bluffing}>{bluffing ? 'ハッタリ' : '本当'}</span>
                <label>上乗せ<select value={chosenRaise} onChange={(event) => setRaise(Number(event.target.value))} disabled={disabled}>
                  {pokerRaises.filter((amount) => amount <= you.life).map((amount) => <option key={amount} value={amount}>{amount} チップ</option>)}
                </select></label>
                <button type="button" className={styles.bigBtn} disabled={disabled}
                  onClick={() => { sfx('thud', .5); play('declare', { rank: claim, raise: chosenRaise }); }}>
                  伏せて宣言
                </button>
              </div>
            ) : <p role="status" className={styles.say}>あなた「{pokerHandNames[you.claim]}だ」 ほかの参加者を待っています。</p>
          )}
          {room.stage === 'respond' && (
            canRespond ? (
              <div className={styles.row}>
                <button type="button" className={styles.bigBtn} disabled={disabled} onClick={() => { sfx('good', .5); play('call'); }}>勝負（手札オープン）</button>
                <button type="button" className={buttons.secondary} disabled={disabled} onClick={() => play('fold')}><Flag size={16} aria-hidden="true" />降りる</button>
              </div>
            ) : <p role="status" className={styles.say}>応答済み。ほかの参加者を待っています。</p>
          )}

          {(canRespond || you.canAccuse || you.canPunch || you.canFlip) && (
            <div className={styles.targetRow}>
              <label>対象の相手<select value={targetSeat ?? ''} onChange={(event) => setTarget(event.target.value)} disabled={disabled}>
                <option value="">相手を選択</option>
                {opponents.map((player) => <option key={player.seat} value={player.seat}>{player.name}</option>)}
              </select></label>
              {canRespond && <button type="button" className={buttons.secondary} disabled={disabled || targetSeat === null} onClick={() => { sfx('thud', .6); play('doubt', { target: targetSeat }); }}><Eye size={16} aria-hidden="true" />ダウト</button>}
              <div className={styles.acts}>
                {you.canAccuse && <button type="button" className={styles.slam} disabled={disabled || targetSeat === null} onClick={slam}>台パン<small>告発</small></button>}
                {you.canPunch && <button type="button" className={styles.round} disabled={disabled || targetSeat === null} aria-keyshortcuts="F" onClick={punch}>ぶん<br />殴る<kbd>F</kbd></button>}
                {you.canFlip && <button type="button" className={styles.round} data-flip disabled={disabled} onClick={() => { sfx('punch'); play('flip'); }}>卓<br />返し<kbd>150</kbd></button>}
              </div>
            </div>
          )}

          {you.canCheat && (
            <details className={styles.mischief}>
              <summary><TriangleAlert size={16} aria-hidden="true" />イカサマ（バレたら罰金）</summary>
              <div className={styles.row}>
                {(room.stage === 'exchange' || you.sleeve) && <button type="button" className={buttons.secondary} disabled={disabled || oneCard === null} onClick={() => { sfx('swish', .5); play('sleeve', { index: oneCard }); }}>{you.sleeve ? '袖札と入れ替え' : '1枚を袖に隠す'}</button>}
                <button type="button" className={buttons.secondary} disabled={disabled || oneCard === null} onClick={() => { sfx('glitch'); play('distract', { index: oneCard }); }}>「あそこにUFOが！」</button>
                <button type="button" className={buttons.secondary} disabled={disabled || room.pot < 34} onClick={() => { sfx('chime'); play('skim'); }}>ポット抜き</button>
              </div>
              <p>袖札と視線誘導は手札を1枚選んで使います。台パンで見破られると罰金です。</p>
            </details>
          )}
        </section>
      )}

      {room.phase === 'finished' && room.matchOver && gameResult && <p className={styles.result} role="status">{gameResult.you ? '完全勝利' : `${gameResult.name}が対局に勝利`}</p>}
      {room.phase === 'finished' && room.matchOver && !gameResult && !you.life && room.players.some((player) => player.bot) && (
        <p className={styles.result} data-lose role="status">身ぐるみ剥がされた。チップが尽きたので、Botとの対局は終了です。</p>
      )}
      {room.phase === 'playing' && !you.active && <p className={styles.result}>チップが尽きたので観戦中です。</p>}

      {room.logs.length > 0 && <CommentaryLog logs={room.logs} />}
      <details className={styles.help}>
        <summary>卓のルール</summary>
        <p>全員に1,000チップ。毎回5枚配られ、交換は0〜5枚の1回だけです。宣言後は勝負・降りる・ダウトから選びます。</p>
        <p>ダウトは役のハッタリ、台パンは手口の告発です。外れると罰金。勝負に残った手の中で最も強い役がポットを取り、同点は山分けします。</p>
        <p>殴打は各ラウンド1回。命中すると相手の視界が5秒途切れ、その間に手札を最大2回入れ替えられます。空振りにはカウンターがあり、すり替えが発覚すると札を戻して罰金を払います。</p>
      </details>
    </div>
  );
}

/** 実況ログ。新しい行が下に増え、自動で最新までスクロールする */
function CommentaryLog({ logs }: { logs: PokerLog[] }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs.length]);
  return (
    <section className={styles.log} aria-labelledby="poker-log-title">
      <h4 id="poker-log-title">実況ログ</h4>
      <ol ref={list} tabIndex={0} aria-label="このラウンドの出来事">
        {logs.map((entry) => (
          <li key={entry.id} data-kind={entry.kind} data-event={entry.event}><strong>{logLabel(entry)}</strong>{entry.text}</li>
        ))}
      </ol>
    </section>
  );
}

function cardName(card: PokerCard | null) {
  return card === null ? '伏せた札' : card.joker ? 'ジョーカー' : `${card.suit}${faces[card.rank] ?? card.rank}`;
}

function CardFace({ card, decorative = false, index = 0 }: { card: PokerCard | null; decorative?: boolean; index?: number }) {
  const rank = card ? (card.joker ? 'JK' : faces[card.rank] ?? String(card.rank)) : '';
  return (
    <span className={styles.card} data-hidden={!card} data-red={card?.suit === '♥' || card?.suit === '♦'} data-joker={!!card?.joker}
      style={{ animationDelay: `${index * 70}ms` }}
      role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : cardName(card)}>
      {card && (card.joker ? <><b className={styles.tl}>★</b><span className={styles.cm}>JOKER</span></>
        : <><b className={styles.tl}>{rank}<small>{card.suit}</small></b><span className={styles.cm}>{card.suit}</span><b className={styles.br}>{rank}</b></>)}
    </span>
  );
}
