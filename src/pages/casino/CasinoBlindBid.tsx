import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, Coins, Gem, LockKeyhole, Trophy } from 'lucide-react';
import { blindBidBudget, blindBidPrizes, blindBidSeconds, type BlindBidRoomView, type BlindBidSeat } from '../../../shared/blindBid';
import { blindBidPath, blindBidRoomsApi } from '../../../shared/casinoRooms';
import { GameHeader } from '../../components/finance/ui/GameHeader';
import kit from '../../components/finance/ui/kit.module.css';
import { floatNumber, sfx } from '../../components/finance/fx/casinoFx';
import { OnlineCasinoRoom, type GameProps } from './OnlineCasinoRoom';
import roomStyles from './OnlineCasinoRoom.module.css';
import styles from './CasinoBlindBid.module.css';

export function CasinoBlindBid() {
  return (
    <div className={`${kit.game} ${kit.gameWide}`}>
      <GameHeader icon={Coins} title="ブラインド・ビッド" desc={`2〜4人で対戦。${blindBidBudget}枚のチップを5ラウンドに配分し、合計得点を競います。`} />
      <OnlineCasinoRoom<BlindBidRoomView>
        pagePath={blindBidPath}
        apiPath={blindBidRoomsApi}
        deadline={(room) => room.endsAt}
        roundLabel={(room) => room.hand === 0 ? null : `ラウンド ${room.hand} / ${blindBidPrizes.length}`}
        playingMessage={(room) => room.players.some((player) => player.you && player.locked) ? '全員の入札を待っています' : '入札する枚数を選んでください'}
        finishedMessage={(room, outcome) => room.matchOver ? outcome : '入札結果を公開しました'}
        emptyResult="勝者なし"
        nextRoundLabel={(room) => room.matchOver ? 'もう一度対戦する' : '次のラウンドへ'}
        rule={`1ラウンド${blindBidSeconds}秒。時間切れは0枚です。入札に使ったチップは全員が消費します。最高額が同じ、または全員が0枚なら、そのラウンドは得点なし。最終得点が1点以上で首位が並んだ場合は、同時に勝利します。`}
        resultDelay={revealStep * 4 + 300}
        resultCutIn={(room) => {
          if (room.matchOver) return undefined;
          const prize = blindBidPrizes[room.hand - 1];
          if (!room.awardedName) return { text: '流札', sub: 'このラウンドは得点なし', tone: 'plain' };
          const youWon = room.players.some((seat) => seat.you && seat.won);
          return youWon
            ? { text: '落札！', sub: `+${prize}点 獲得`, tone: 'gold', celebrate: true }
            : { text: `${room.awardedName} が落札`, sub: `+${prize}点`, tone: 'info' };
        }}
        board={BidBoard}
      />
    </div>
  );
}

/** 入札を1人ずつ開くときの間隔（ミリ秒） */
const revealStep = 380;

function BidBoard({ room, seconds, busy, onPlay }: GameProps<BlindBidRoomView>) {
  const [amount, setAmount] = useState(0);
  const player = room.players.find((seat) => seat.you);
  const reveal = room.phase === 'finished';
  const prize = blindBidPrizes[room.hand - 1];
  const board = useRef<HTMLDivElement>(null);
  const topBid = reveal ? Math.max(0, ...room.players.map((seat) => seat.bid ?? 0)) : 0;

  /* --- 開示のたびにチップ音、得点が動いたら数字を浮かべる --- */
  const seatCount = room.players.length;
  const revealKey = reveal ? `${room.round}:${room.hand}` : '';
  useEffect(() => {
    if (!revealKey) return;
    const timers = Array.from({ length: seatCount }, (_, index) => window.setTimeout(() => sfx('coin', .45), index * revealStep + 200));
    return () => timers.forEach(window.clearTimeout);
  }, [revealKey, seatCount]);
  const lastPoints = useRef(new Map(room.players.map((seat) => [seat.seat, seat.points])));
  useEffect(() => {
    for (const seat of room.players) {
      const before = lastPoints.current.get(seat.seat);
      lastPoints.current.set(seat.seat, seat.points);
      if (before === undefined || before === seat.points) continue;
      const target = board.current?.querySelector(`[data-score="${seat.seat}"]`);
      window.setTimeout(() => floatNumber(target, seat.points - before, '点'), revealStep * room.players.length + 400);
    }
  }, [room.players]);

  return (
    <div className={styles.board} ref={board}>
      <ol className={styles.prizes} aria-label="ラウンドごとの得点">
        {blindBidPrizes.map((points, index) => (
          <li key={index} aria-current={room.hand === index + 1 ? 'step' : undefined} data-past={room.hand > index + 1}>
            <span>{index + 1}回目</span>
            <strong><Gem size={15} aria-hidden="true" />{points}点</strong>
          </li>
        ))}
      </ol>

      {reveal && (
        <p className={styles.reveal} style={{ '--delay': `${room.players.length * revealStep}ms` } as CSSProperties}>
          <Trophy size={18} aria-hidden="true" />
          {room.awardedName ? <>このラウンドは <strong>{room.awardedName}</strong> が {prize}点 獲得</> : 'このラウンドは得点なし'}
        </p>
      )}

      <div className={roomStyles.seats}>
        {room.players.map((seat, index) => <BidSeat key={seat.seat} seat={seat} phase={room.phase} order={index} top={reveal && topBid > 0 && seat.bid === topBid} />)}
      </div>

      {room.phase === 'playing' && player && !player.locked && (
        <fieldset className={styles.bids} disabled={busy || seconds === 0}>
          <legend>あなたの入札</legend>
          <p>残り {player.chips}枚。0枚で温存できます。</p>
          <div className={styles.choices} role="group" aria-label="入札枚数">
            {Array.from({ length: player.chips + 1 }, (_, count) => (
              <button type="button" key={count} aria-pressed={amount === count} aria-label={`${count}枚`} onClick={() => setAmount(count)}>{count}</button>
            ))}
          </div>
          <button type="button" className={roomStyles.primary} onClick={() => onPlay('bid', { amount })}>
            <LockKeyhole size={16} aria-hidden="true" />{amount}枚で確定
          </button>
        </fieldset>
      )}
    </div>
  );
}

function BidSeat({ seat, phase, order, top }: { seat: BlindBidSeat; phase: BlindBidRoomView['phase']; order: number; top: boolean }) {
  return (
    <div className={`${roomStyles.seat} ${styles.seat}`} data-active={phase === 'playing' && seat.you && !seat.locked} data-won={seat.won}>
      <div className={roomStyles.seatTop}>
        <h4>{seat.name}{seat.you && <span className={roomStyles.you}>自分</span>}</h4>
        <span className={styles.score} data-score={seat.seat}>{seat.points}<small> 点</small></span>
      </div>
      <div className={styles.balance}><Coins size={15} aria-hidden="true" />残り {seat.chips}枚</div>
      {seat.bid !== null ? (
        <p className={styles.bid} data-revealed={phase === 'finished'} data-top={top}
          style={{ '--delay': `${order * revealStep}ms` } as CSSProperties}>
          <span className={styles.bidChip} aria-hidden="true">{seat.bid}</span>{seat.bid}枚 入札{top && <b className={styles.topMark}>最高額</b>}
        </p>
      ) : phase === 'playing' ? (
        <p className={styles.bid}>{seat.locked ? <><Check size={15} aria-hidden="true" />入札済み</> : '選択中'}</p>
      ) : null}
    </div>
  );
}
