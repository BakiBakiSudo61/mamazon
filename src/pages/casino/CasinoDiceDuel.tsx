import { useEffect, useRef, useState } from 'react';
import { Check, RefreshCw, Dices } from 'lucide-react';
import { diceDuelPath, diceDuelRoomsApi, type DiceDuelRoomView, type DiceDuelSeat } from '../../../shared/casinoRooms';
import { GameHeader } from '../../components/finance/ui/GameHeader';
import kit from '../../components/finance/ui/kit.module.css';
import { popText, prefersReducedMotion, sfx } from '../../components/finance/fx/casinoFx';
import { OnlineCasinoRoom, type GameProps } from './OnlineCasinoRoom';
import roomStyles from './OnlineCasinoRoom.module.css';
import styles from './CasinoDiceDuel.module.css';

const pips: Record<number, number[]> = {
  1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

export function CasinoDiceDuel() {
  return (
    <div className={kit.game}>
      <GameHeader icon={Dices} title="ダイス・デュエル" desc="2〜4人で3つのダイスの合計を競います。1つだけ振り直すか、今の出目で勝負するかを選べます。" />
      <OnlineCasinoRoom<DiceDuelRoomView>
        pagePath={diceDuelPath}
        apiPath={diceDuelRoomsApi}
        deadline={(room) => room.endsAt}
        playingMessage={(room) => room.players.some((player) => player.you && player.locked)
          ? 'ほかの参加者の確定を待っています'
          : '振り直すダイスを選ぶか、そのまま確定'}
        emptyResult="勝者なし"
        rule="制限時間は30秒。時間切れは現在の出目で確定します。同点は同時に勝利です。"
        board={DiceTable}
      />
    </div>
  );
}

function DiceTable({ room, seconds, busy, onPlay }: GameProps<DiceDuelRoomView>) {
  const disabled = busy || seconds === 0;
  const [selectedDie, setSelectedDie] = useState<number | null>(null);
  const current = room.players.find((player) => player.you);
  const choosing = room.phase === 'playing' && current?.locked === false;

  /* --- 出目が変わったダイスだけを転がす --- */
  const board = useRef<HTMLDivElement>(null);
  const seen = useRef<Map<number, { dice: (number | null)[]; locked: boolean }> | null>(null);
  useEffect(() => {
    const previous = seen.current;
    seen.current = new Map(room.players.map((player) => [player.seat, { dice: player.dice, locked: player.locked }]));
    if (!previous) return;
    const el = board.current;
    let rolled = false;
    for (const player of room.players) {
      const before = previous.get(player.seat);
      const seat = el?.querySelector(`[data-seat="${player.seat}"]`);
      player.dice.forEach((value, index) => {
        if (before?.dice[index] === value && before.dice.length === player.dice.length) return;
        rolled = true;
        tumble(seat?.querySelector(`[data-die="${index}"]`), index);
      });
      if (player.locked && before && !before.locked) popText(seat, '確定', { size: 18 });
    }
    if (rolled) sfx('dice');
  }, [room.players]);

  return (
    <div ref={board}>
      <div className={roomStyles.seats}>
        {room.players.map((player) => (
          <DiceSeat key={player.seat} player={player} choosing={choosing && player.you} disabled={disabled}
            selectedDie={selectedDie} select={(index) => setSelectedDie(selectedDie === index ? null : index)} />
        ))}
      </div>
      {choosing && (
        <div className={roomStyles.controls}>
          <button type="button" className={roomStyles.primary} disabled={disabled || selectedDie === null} onClick={() => {
            if (selectedDie !== null) onPlay('reroll', { die: selectedDie });
          }}>
            <RefreshCw size={16} aria-hidden="true" />{selectedDie === null ? 'ダイスを振り直す' : `${selectedDie + 1}つ目を振り直す`}
          </button>
          <button type="button" className={roomStyles.secondary} disabled={disabled} onClick={() => onPlay('keep')}>
            <Check size={17} aria-hidden="true" />そのまま確定
          </button>
        </div>
      )}
    </div>
  );
}

function tumble(die: Element | null | undefined, index: number) {
  if (!die || prefersReducedMotion()) return;
  const spin = index % 2 ? -1 : 1;
  die.animate([
    { transform: `translateY(-26px) rotate(${-200 * spin}deg) scale(.7)`, opacity: .3, filter: 'blur(2px)' },
    { transform: `translateY(4px) rotate(${30 * spin}deg) scale(1.08)`, opacity: 1, filter: 'blur(0)', offset: .65 },
    { transform: `translateY(-3px) rotate(${-8 * spin}deg)`, offset: .82 },
    { transform: 'none' },
  ], { duration: 620 + index * 90, easing: 'cubic-bezier(.2, .8, .3, 1)' });
}

function DiceSeat({ player, choosing, disabled, selectedDie, select }: {
  player: DiceDuelSeat;
  choosing: boolean;
  disabled: boolean;
  selectedDie: number | null;
  select: (index: number) => void;
}) {
  return (
    <div className={roomStyles.seat} data-seat={player.seat} data-active={choosing} data-won={player.won}>
      <div className={roomStyles.seatTop}>
        <div>
          <h4>{player.name}{player.you && <span className={roomStyles.you}>自分</span>}</h4>
          <span className={roomStyles.playerStatus}>
            {player.won ? '勝利' : player.locked ? '確定済み' : player.dice.length ? '選択中' : '待機中'}
          </span>
        </div>
        <span className={roomStyles.wins}>{player.wins} 勝</span>
      </div>
      {player.dice.length ? (
        <div className={styles.hand}>
          {player.dice.map((value, index) => choosing ? (
            <button type="button" key={index} className={styles.dieButton} aria-pressed={selectedDie === index}
              aria-label={`${index + 1}つ目のダイス、出目 ${value}`} disabled={disabled} onClick={() => select(index)}>
              <Die value={value} index={index} decorative />
            </button>
          ) : <Die key={index} value={value} index={index} />)}
        </div>
      ) : <p className={styles.empty}>ラウンド開始待ち</p>}
      {player.total !== null && <p className={styles.total}>合計 <strong className={roomStyles.total} data-tone={player.won ? 'gold' : undefined}>{player.total}</strong></p>}
    </div>
  );
}

function Die({ value, index, decorative = false }: { value: number | null; index: number; decorative?: boolean }) {
  return (
    <span className={styles.die} data-die={index} data-value={value ?? undefined} data-hidden={value === null} role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined} aria-label={decorative ? undefined : value === null ? '伏せたダイス' : `出目 ${value}`}>
      {value === null ? <span aria-hidden="true">?</span> : Array.from({ length: 9 }, (_, index) => (
        <span key={index} className={pips[value].includes(index) ? styles.pip : undefined} aria-hidden="true" />
      ))}
    </span>
  );
}
