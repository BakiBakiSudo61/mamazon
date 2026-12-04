import { useEffect, useRef } from 'react';
import { Spade } from 'lucide-react';
import { blackjackRoomsApi, onlineBlackjackPath } from '../../../shared/casinoRooms';
import type { BlackjackRoomView, BlackjackSeat } from '../../../shared/onlineBlackjack';
import { GameHeader } from '../../components/finance/ui/GameHeader';
import { PlayingCard } from '../../components/finance/ui/PlayingCard';
import kit from '../../components/finance/ui/kit.module.css';
import { crackOn, cutIn, popText, sfx, shake } from '../../components/finance/fx/casinoFx';
import { OnlineCasinoRoom, type GameProps } from './OnlineCasinoRoom';
import styles from './OnlineCasinoRoom.module.css';

const seatStatus = {
  waiting: '待機中', playing: 'プレイ中', stood: 'スタンド', bust: 'バースト',
} as const;

export function CasinoOnlineBlackjack() {
  return (
    <div className={kit.game}>
      <GameHeader icon={Spade} title="オンライン・ブラックジャック" desc="2〜4人で対戦。21を超えずに一番近い手が勝ちます。同点は同時に勝利です。" />
      <OnlineCasinoRoom<BlackjackRoomView>
        pagePath={onlineBlackjackPath}
        apiPath={blackjackRoomsApi}
        deadline={(room) => room.turnEndsAt}
        playingMessage={(room) => {
          const active = room.players.find((player) => player.seat === room.turnSeat);
          return active?.you ? 'あなたの番です' : `${active?.name ?? ''} さんの番です`;
        }}
        emptyResult="全員バースト。勝者なし"
        rule="1ターン30秒。時間切れは自動でスタンドになります。"
        yourTurn={(room) => room.players.some((player) => player.you && player.seat === room.turnSeat)}
        board={BlackjackBoard}
      />
    </div>
  );
}

function BlackjackBoard({ room, seconds, busy, onPlay }: GameProps<BlackjackRoomView>) {
  const canPlay = !busy && seconds !== 0 && room.players.some((player) => player.you && player.seat === room.turnSeat);
  const board = useRef<HTMLDivElement>(null);

  /* --- カードが増えた・バーストした・21に届いた瞬間を拾って演出する --- */
  const seen = useRef<{ round: number; seats: Map<number, { cards: number; status: string }> } | null>(null);
  useEffect(() => {
    const previous = seen.current;
    const sameRound = previous?.round === room.round;
    seen.current = { round: room.round, seats: new Map(room.players.map((player) => [player.seat, { cards: player.cards.length, status: player.status }])) };
    if (!previous || !sameRound) {
      if (previous && room.players.some((player) => player.cards.length)) sfx('deal', .7);
      return;
    }
    const el = board.current;
    for (const player of room.players) {
      const before = previous.seats.get(player.seat);
      if (!before) continue;
      const seat = el?.querySelector(`[data-seat="${player.seat}"]`);
      if (player.cards.length > before.cards) sfx('deal', .6);
      if (player.status === 'bust' && before.status !== 'bust') {
        crackOn(seat, .8);
        shake(seat, 7);
        popText(seat, 'BUST!', { tone: 'bad', size: 26 });
        sfx('bad');
        if (player.you) cutIn('バースト！', { tone: 'bad', sub: `${player.total ?? ''} で 21 を超えた`, size: 'small' });
      } else if (player.total === 21 && player.cards.length > before.cards) {
        popText(seat, '21!', { tone: 'good', size: 30 });
        sfx('reach');
        if (player.you) cutIn('ジャスト 21！', { tone: 'gold', size: 'small' });
      } else if (player.status === 'stood' && before.status !== 'stood') {
        popText(seat, 'STAND', { size: 18 });
        sfx('thud', .5);
      }
    }
  }, [room.players, room.round]);

  return (
    <div ref={board}>
      <div className={styles.seats}>
        {room.players.map((player) => <Seat key={player.seat} player={player} round={room.round} active={room.phase === 'playing' && player.seat === room.turnSeat} />)}
      </div>
      {room.phase === 'playing' && (
        <div className={styles.controls}>
          <button type="button" className={styles.primary} disabled={!canPlay} onClick={() => onPlay('hit')}>ヒット<span>1枚引く</span></button>
          <button type="button" className={styles.secondary} disabled={!canPlay} onClick={() => onPlay('stand')}>スタンド<span>この手で止める</span></button>
        </div>
      )}
    </div>
  );
}

function Seat({ player, round, active }: { player: BlackjackSeat; round: number; active: boolean }) {
  return (
    <div className={styles.seat} data-seat={player.seat} data-active={active} data-won={player.won} data-bust={player.status === 'bust'}>
      <div className={styles.seatTop}>
        <div>
          <h4>{player.name}{player.you && <span className={styles.you}>自分</span>}</h4>
          <span className={styles.playerStatus}>{player.won ? '勝利' : active ? '手番' : seatStatus[player.status]}</span>
        </div>
        <span className={styles.wins}>{player.wins} 勝</span>
      </div>
      <div className={styles.hand}>
        {player.cards.map((card, index) => (
          <PlayingCard key={`${round}-${index}`} rank={card?.rank ?? 1} suit={card?.suit ?? '♠'} faceDown={card === null} size="sm" deal dealDelay={index < 2 ? index * .06 : 0} />
        ))}
        {player.total !== null && <span className={styles.total} data-tone={player.status === 'bust' ? 'bad' : player.total === 21 ? 'gold' : undefined} aria-label={`合計 ${player.total}`}>{player.total}</span>}
        {player.cards.length === 0 && <span className={styles.emptyHand}>配札前</span>}
      </div>
    </div>
  );
}
