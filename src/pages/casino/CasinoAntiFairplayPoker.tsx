import { useState } from 'react';
import { Eye, Flag, Hand, Shuffle, TriangleAlert, Layers } from 'lucide-react';
import { pokerHandNames, pokerRaises, type PokerCard, type PokerRoomView } from '../../../shared/antiFairplayPoker';
import { antiFairplayPokerPath, antiFairplayPokerRoomsApi } from '../../../shared/casinoRooms';
import { GameHeader } from '../../components/finance/ui/GameHeader';
import kit from '../../components/finance/ui/kit.module.css';
import { OnlineCasinoRoom, type GameProps } from './OnlineCasinoRoom';
import buttons from './OnlineCasinoRoom.module.css';
import styles from './CasinoAntiFairplayPoker.module.css';

const stageNames = { exchange: '手札を交換', declare: '役を宣言', respond: '勝負・ダウト・降りる' };
const faces: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

export function CasinoAntiFairplayPoker() {
  return (
    <div className={kit.game}>
      <GameHeader icon={Layers} title="アンチ・フェアプレイ・ポーカー" desc="2〜4人のポーカー × ダウト。伏せた札で役を宣言し、ハッタリとイカサマを見破ろう。" />
      <OnlineCasinoRoom<PokerRoomView>
        pagePath={antiFairplayPokerPath}
        apiPath={antiFairplayPokerRoomsApi}
        deadline={(room) => room.endsAt}
        playingMessage={(room) => room.stage ? stageNames[room.stage] : '対局中'}
        emptyResult="勝者なし"
        nextRoundLabel={(room) => room.matchOver ? 'もう一局' : '次のラウンドを始める'}
        rule="時間切れは、交換なし・実際の役で宣言・勝負を自動で選びます。チップはこの卓専用です。"
        board={PokerBoard}
      />
    </div>
  );
}

function PokerBoard(props: GameProps<PokerRoomView>) {
  return <PokerRound key={props.room.stage ?? 'summary'} {...props} />;
}

function PokerRound({ room, seconds, busy, onPlay }: GameProps<PokerRoomView>) {
  const you = room.players.find((player) => player.you);
  const [selected, setSelected] = useState<number[]>([]);
  const [target, setTarget] = useState('');
  const [claim, setClaim] = useState(you?.rank ?? 0);
  const [raise, setRaise] = useState(50);
  if (!you) return null;
  const disabled = busy || seconds === 0;
  const opponents = room.players.filter((player) => !player.you && player.active);
  const chosenRaise = you.life >= raise ? raise : 0;
  const canRespond = room.stage === 'respond' && !you.responded;
  const canPickCards = room.stage === 'exchange' && !you.exchanged || room.stage === 'declare' && you.canCheat;
  const oneCard = selected.length === 1 ? selected[0] : null;
  const recent = room.logs.at(-1);
  const targetSeat = opponents.some((opponent) => opponent.seat === Number(target)) ? Number(target) : null;
  const gameResult = room.matchOver
    ? room.players.find((player) => player.life > 0)
    : undefined;

  function play(action: string, details?: Record<string, unknown>) {
    onPlay(action, { stage: room.stage, ...details });
  }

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

          {(canRespond || you.canAccuse) && (
            <div className={styles.targetRow}>
              <label>疑う相手<select value={targetSeat ?? ''} onChange={(event) => setTarget(event.target.value)} disabled={disabled}>
                <option value="">相手を選択</option>
                {opponents.map((player) => <option key={player.seat} value={player.seat}>{player.name}</option>)}
              </select></label>
              {canRespond && <button type="button" className={buttons.secondary} disabled={disabled || targetSeat === null} onClick={() => play('doubt', { target: targetSeat })}><Eye size={16} aria-hidden="true" />ダウト</button>}
              {you.canAccuse && <button type="button" className={styles.danger} disabled={disabled || targetSeat === null} onClick={() => play('accuse', { target: targetSeat })}><Hand size={16} aria-hidden="true" />台パンで告発</button>}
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

      {room.phase === 'finished' && <p className={styles.result} role="status">
        {room.matchOver && gameResult ? `${gameResult.name}が対局に勝利。 ` : ''}{room.result}
      </p>}
      {room.phase === 'playing' && !you.active && <p className={styles.result}>チップが尽きたので観戦中です。</p>}

      {recent && (
        <details className={styles.log} open>
          <summary>卓の実況</summary>
          <ol>
            {[...room.logs].reverse().map((entry) => <li key={entry.id} data-kind={entry.kind}>{entry.text}</li>)}
          </ol>
        </details>
      )}
      <details className={styles.help}>
        <summary>卓のルール</summary>
        <p>全員に1,000チップ。毎回5枚配られ、交換は0〜5枚の1回だけです。宣言後は勝負・降りる・ダウトから選びます。</p>
        <p>ダウトは役のハッタリ、台パンは手口の告発です。外れると罰金。勝負に残った手の中で最も強い役がポットを取り、同点は山分けします。</p>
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
