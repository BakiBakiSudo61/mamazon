import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Activity, ArrowLeftRight, Eye, Flag, Hand, Shuffle, TriangleAlert, Layers, Trophy } from 'lucide-react';
import { pokerHandNames, pokerRaises, type PokerCard, type PokerLog, type PokerRoomView, type PokerScuffle } from '../../../shared/antiFairplayPoker';
import { antiFairplayPokerPath, antiFairplayPokerRoomsApi } from '../../../shared/casinoRooms';
import { GameHeader } from '../../components/finance/ui/GameHeader';
import kit from '../../components/finance/ui/kit.module.css';
import { OnlineCasinoRoom, type GameProps } from './OnlineCasinoRoom';
import { PokerBlackout } from './PokerBlackout';
import buttons from './OnlineCasinoRoom.module.css';
import styles from './CasinoAntiFairplayPoker.module.css';

const stageNames = { exchange: '手札を交換', declare: '役を宣言', respond: '勝負・ダウト・降りる' };
const faces: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const eventNames: Record<NonNullable<PokerLog['event']>, string> = {
  deal: '配札', showdown: '勝負結果', 'slam-hit': '台パン成功', 'slam-miss': '台パン失敗',
  flip: 'ちゃぶ台返し', 'doubt-hit': 'ダウト成功', 'doubt-miss': 'ダウト失敗',
  punch: '殴打', 'punch-miss': '空振り', 'swap-caught': 'すり替え発覚', resume: '対局再開',
};
const logLabel = (entry: PokerLog) => entry.event ? eventNames[entry.event] : entry.kind === 'tell' ? '卓の異変' : '卓の進行';

export function CasinoAntiFairplayPoker() {
  return (
    <div className={`${kit.game} ${kit.gameWide}`}>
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

function PokerBoard(props: GameProps<PokerRoomView>) {
  const { room } = props;
  const table = useRef<HTMLDivElement>(null);
  const impact = room.logs.findLast((entry) => entry.event === 'slam-hit' || entry.event === 'slam-miss' || entry.event === 'flip' || entry.event === 'punch');
  const impactId = impact?.id;
  const impactType = impact?.event;
  const seenImpact = useRef(impactId);

  useEffect(() => {
    if (impactId === undefined || impactId === seenImpact.current) return;
    seenImpact.current = impactId;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const distance = impactType === 'flip' ? 11 : 6;
    const shake = table.current?.animate([
      { transform: 'translate(0)' },
      { transform: `translate(${-distance}px, 3px)` },
      { transform: `translate(${distance}px, -2px)` },
      { transform: `translate(${-distance * .5}px, 1px)` },
      { transform: `translate(${distance * .35}px, 0)` },
      { transform: 'translate(0)' },
    ], { duration: impactType === 'flip' ? 530 : 380, easing: 'ease-out' });
    return () => shake?.cancel();
  }, [impactId, impactType]);

  const latest = room.logs.at(-1);
  const doubt = latest?.event === 'showdown' ? room.logs.at(-2) : undefined;
  const showDoubt = doubt?.event === 'doubt-hit' || doubt?.event === 'doubt-miss';
  const currentStage = room.stage && Object.keys(stageNames).indexOf(room.stage);
  const scuffle = room.scuffle;
  const scuffleSeconds = scuffle ? Math.max(0, Math.ceil((scuffle.endsAt - props.serverNow) / 1000)) : 0;
  const yourCards = room.players.find((player) => player.you)?.hand ?? [];

  return (
    <div ref={table} className={styles.tableEffects}>
      <ol className={styles.stages} aria-label="ラウンドの進行">
        {Object.values(stageNames).map((name, index) => (
          <li key={name} aria-current={currentStage === index ? 'step' : undefined} data-complete={room.phase === 'finished' || (typeof currentStage === 'number' && currentStage > index)}>{name}</li>
        ))}
      </ol>
      {latest && <div className={styles.eventArea} role="status">
        <PokerEvent entry={latest} key={latest.id} />
        {showDoubt && <p className={styles.doubtSummary}><Eye size={15} aria-hidden="true" />{logLabel(doubt)} · {doubt.text}</p>}
      </div>}
      {scuffle?.role === 'attacker' && (
        <ScuffleSwap key={scuffle.endsAt} scuffle={scuffle} seconds={scuffleSeconds} own={yourCards} busy={props.busy}
          onSwap={(index, targetIndex) => props.onPlay('punch-swap', { index, targetIndex, stage: room.stage })} />
      )}
      {scuffle?.role === 'target' && <PokerBlackout attacker={scuffle.attacker} seconds={scuffleSeconds} />}
      <PokerRound key={room.stage ?? 'summary'} {...props} />
    </div>
  );
}

function PokerEvent({ entry }: { entry: PokerLog }) {
  const Icon = entry.event?.startsWith('slam') || entry.event === 'flip' || entry.event === 'punch' ? Hand
    : entry.event?.startsWith('doubt') ? Eye : entry.event === 'showdown' ? Trophy
      : entry.kind === 'tell' ? TriangleAlert : Activity;
  return (
    <div className={styles.event} data-event={entry.event} data-kind={entry.kind}>
      <span className={styles.eventIcon}><Icon size={24} strokeWidth={1.65} aria-hidden="true" /></span>
      <div><strong>{logLabel(entry)}</strong><p>{entry.text}</p></div>
    </div>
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
  }, []);
  const available = !busy && seconds > 0 && (scuffle.swapsLeft ?? 0) > 0;

  return (
    <section ref={panel} tabIndex={-1} className={styles.swap} aria-labelledby="poker-swap-title">
      <div className={styles.swapTitle}>
        <h4 id="poker-swap-title"><ArrowLeftRight aria-hidden="true" size={18} /> 札をすり替える</h4>
        <span>残り {seconds}秒 · 交換 {scuffle.swapsLeft ?? 0}回</span>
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
      }}>選んだ2枚を入れ替える</button>
    </section>
  );
}

function PokerRound({ room, seconds, busy, onPlay }: GameProps<PokerRoomView>) {
  const you = room.players.find((player) => player.you);
  const [selected, setSelected] = useState<number[]>([]);
  const [target, setTarget] = useState('');
  const [claim, setClaim] = useState(you?.rank ?? 0);
  const [raise, setRaise] = useState(50);
  const disabled = busy || seconds === 0 || !!room.scuffle;
  const opponents = room.players.filter((player) => !player.you && player.active);
  const chosenRaise = (you?.life ?? 0) >= raise ? raise : 0;
  const canRespond = room.stage === 'respond' && !you?.responded;
  const canPickCards = room.stage === 'exchange' && !you?.exchanged || room.stage === 'declare' && you?.canCheat;
  const oneCard = selected.length === 1 ? selected[0] : null;
  const targetSeat = opponents.some((opponent) => opponent.seat === Number(target)) ? Number(target) : opponents.length === 1 ? opponents[0].seat : null;
  const survivors = room.matchOver ? room.players.filter((player) => player.life > 0) : [];
  const gameResult = survivors.length === 1 ? survivors[0] : undefined;

  function play(action: string, details?: Record<string, unknown>) {
    onPlay(action, { stage: room.stage, ...details });
  }

  const onPunchKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.code !== 'KeyF' || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select'))) return;
    if (!you?.canPunch || disabled || targetSeat === null) return;
    event.preventDefault();
    play('punch', { target: targetSeat });
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onPunchKey(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  if (!you) return null;

  function toggle(index: number) {
    setSelected((cards) => cards.includes(index)
      ? cards.filter((value) => value !== index)
      : room.stage === 'declare' ? [index] : [...cards, index]);
  }

  return (
    <div className={styles.board}>
      <div className={styles.scorebar}>
        <span>ポット <strong>{room.pot}</strong></span>
        <span>参加料 <strong>{room.ante}</strong></span>
        {room.stage === 'respond' && <span>上乗せ上限 <strong>{room.offeredRaise}</strong></span>}
      </div>

      <div className={styles.opponents}>
        {room.players.filter((player) => !player.you).map((player) => (
          <section key={player.seat} className={styles.seat} data-won={player.won} aria-label={player.name}>
            <div className={styles.seatHeading}><h4>{player.name}</h4><span>{player.life} チップ</span></div>
            <div className={styles.phaseHint}>
              {player.rank !== null ? pokerHandNames[player.rank]
                : player.claim !== null ? `宣言：${pokerHandNames[player.claim]}`
                  : !player.active && room.phase !== 'waiting' ? '観戦中'
                    : room.stage === 'exchange' ? (player.exchanged ? '交換確定' : '交換中')
                      : room.stage === 'declare' ? '宣言フェーズ' : '待機中'}
              {player.rank !== null && player.claim !== null && <small>宣言：{pokerHandNames[player.claim]}</small>}
              {player.responded && room.stage === 'respond' && <small>応答済み</small>}
            </div>
            <div className={styles.opponentHand}>
              {player.hand.map((card, index) => <CardFace key={card?.id ?? index} card={card} />)}
            </div>
          </section>
        ))}
      </div>

      <section className={styles.yourSeat} aria-label="自分の手札">
        <div className={styles.seatHeading}>
          <h4>あなたの手札</h4>
          <span>{you.life} チップ <small>{you.wins} 勝</small></span>
        </div>
        <div className={styles.phaseHint}>{you.rank === null ? '配札待ち' : pokerHandNames[you.rank]}</div>
        <div className={styles.yourHand}>
          {you.hand.map((card, index) => canPickCards ? (
            <button type="button" className={styles.cardButton} key={index} aria-pressed={selected.includes(index)}
              aria-label={`${index + 1}枚目：${cardName(card)}`} disabled={disabled} onClick={() => toggle(index)}>
              <CardFace card={card} decorative />
            </button>
          ) : <CardFace key={card?.id ?? index} card={card} />)}
        </div>
        {you.sleeve && <p className={styles.sleeve}>袖札 <strong>{cardName(you.sleeve)}</strong></p>}
      </section>

      {room.phase === 'playing' && you.active && (
        <section className={styles.moves} aria-label="卓での操作">
          {room.stage === 'exchange' && (
            <button type="button" className={buttons.primary} disabled={disabled || you.exchanged}
              onClick={() => play('exchange', { indices: selected })}>
              <Shuffle size={17} aria-hidden="true" />{you.exchanged ? '交換済み' : selected.length ? `${selected.length}枚交換` : '交換せずに確定'}
            </button>
          )}
          {room.stage === 'declare' && (
            you.claim === null ? (
              <div className={styles.declare}>
                <label>宣言する役<select value={claim} onChange={(event) => setClaim(Number(event.target.value))} disabled={disabled}>
                  {pokerHandNames.map((name, rank) => <option key={name} value={rank}>{name}</option>)}
                </select></label>
                <label>上乗せ<select value={chosenRaise} onChange={(event) => setRaise(Number(event.target.value))} disabled={disabled}>
                  {pokerRaises.filter((amount) => amount <= you.life).map((amount) => <option key={amount} value={amount}>{amount} チップ</option>)}
                </select></label>
                <button type="button" className={buttons.primary} disabled={disabled} onClick={() => play('declare', { rank: claim, raise: chosenRaise })}>
                  伏せて宣言{you.rank !== null && claim > you.rank ? '（ハッタリ）' : ''}
                </button>
              </div>
            ) : <p role="status">「{pokerHandNames[you.claim]}」で宣言済み。ほかの参加者を待っています。</p>
          )}
          {room.stage === 'respond' && (
            canRespond ? (
              <div className={styles.row}>
                <button type="button" className={buttons.primary} disabled={disabled} onClick={() => play('call')}>勝負</button>
                <button type="button" className={buttons.secondary} disabled={disabled} onClick={() => play('fold')}><Flag size={16} aria-hidden="true" />降りる</button>
              </div>
            ) : <p role="status">応答済み。ほかの参加者を待っています。</p>
          )}

          {(canRespond || you.canAccuse || you.canPunch) && (
            <div className={styles.targetRow}>
              <label>対象の相手<select value={targetSeat ?? ''} onChange={(event) => setTarget(event.target.value)} disabled={disabled}>
                <option value="">相手を選択</option>
                {opponents.map((player) => <option key={player.seat} value={player.seat}>{player.name}</option>)}
              </select></label>
              {canRespond && <button type="button" className={buttons.secondary} disabled={disabled || targetSeat === null} onClick={() => play('doubt', { target: targetSeat })}><Eye size={16} aria-hidden="true" />ダウト</button>}
              {you.canAccuse && <button type="button" className={styles.danger} disabled={disabled || targetSeat === null} onClick={() => play('accuse', { target: targetSeat })}><Hand size={16} aria-hidden="true" />台パンで告発</button>}
              {you.canPunch && <button type="button" className={styles.punch} disabled={disabled || targetSeat === null} aria-keyshortcuts="F" onClick={() => play('punch', { target: targetSeat })}>ぶん殴る <kbd>F</kbd></button>}
            </div>
          )}

          {(you.canCheat || you.canFlip) && (
            <details className={styles.mischief}>
              <summary><TriangleAlert size={16} aria-hidden="true" />イカサマ・卓返し</summary>
              <div className={styles.row}>
                {you.canCheat && <>
                  {(room.stage === 'exchange' || you.sleeve) && <button type="button" className={buttons.secondary} disabled={disabled || oneCard === null} onClick={() => play('sleeve', { index: oneCard })}>{you.sleeve ? '袖札と入れ替え' : '1枚を袖に隠す'}</button>}
                  <button type="button" className={buttons.secondary} disabled={disabled || oneCard === null} onClick={() => play('distract', { index: oneCard })}>よそ見させる</button>
                  <button type="button" className={buttons.secondary} disabled={disabled || room.pot < 34} onClick={() => play('skim')}>ポット抜き</button>
                </>}
                {you.canFlip && <button type="button" className={styles.danger} disabled={disabled} onClick={() => play('flip')}>ちゃぶ台返し · 150</button>}
              </div>
              <p>袖札と視線誘導は手札を1枚選んで使います。台パンで見破られると罰金です。</p>
            </details>
          )}
        </section>
      )}

      {room.phase === 'finished' && room.matchOver && gameResult && <p className={styles.result} role="status">{gameResult.name}が対局に勝利しました。</p>}
      {room.phase === 'finished' && room.matchOver && !gameResult && !you.life && room.players.some((player) => player.bot) && (
        <p className={styles.result} role="status">チップが尽きたので、Botとの対局は終了です。</p>
      )}
      {room.phase === 'playing' && !you.active && <p className={styles.result}>チップが尽きたので観戦中です。</p>}

      {room.logs.length > 0 && (
        <details className={styles.log}>
          <summary>このラウンドの履歴</summary>
          <ol>
            {[...room.logs].reverse().map((entry) => <li key={entry.id} data-kind={entry.kind}><strong>{logLabel(entry)}</strong> {entry.text}</li>)}
          </ol>
        </details>
      )}
      <details className={styles.help}>
        <summary>卓のルール</summary>
        <p>全員に1,000チップ。毎回5枚配られ、交換は0〜5枚の1回だけです。宣言後は勝負・降りる・ダウトから選びます。</p>
        <p>ダウトは役のハッタリ、台パンは手口の告発です。外れると罰金。勝負に残った手の中で最も強い役がポットを取り、同点は山分けします。</p>
        <p>殴打は各ラウンド1回。命中すると相手の視界が5秒途切れ、その間に手札を最大2回入れ替えられます。空振りにはカウンターがあり、すり替えが発覚すると札を戻して罰金を払います。</p>
      </details>
    </div>
  );
}

function cardName(card: PokerCard | null) {
  return card === null ? '伏せた札' : card.joker ? 'ジョーカー' : `${card.suit}${faces[card.rank] ?? card.rank}`;
}

function CardFace({ card, decorative = false }: { card: PokerCard | null; decorative?: boolean }) {
  return (
    <span className={styles.card} data-hidden={!card} data-red={card?.suit === '♥' || card?.suit === '♦'} data-joker={!!card?.joker}
      role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : cardName(card)}>
      {card ? <><b>{card.joker ? 'JK' : faces[card.rank] ?? card.rank}</b><i>{card.suit}</i></> : <i>♠</i>}
    </span>
  );
}
