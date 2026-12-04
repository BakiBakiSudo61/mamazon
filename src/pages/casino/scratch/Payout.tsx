import { useEffect, useRef } from 'react';
import { type Game } from '../../../../shared/scratch/game';

// The settlement receipt includes the manual payout even when a lane also finishes.
export function Payout({ game }: { game: Game }) {
  const banner = useRef<HTMLDivElement>(null);
  const previous = useRef(game.ticket);
  const paid = Number(
    game.result.match(/([\d,]+) G ／/)?.[1].replaceAll(',', '') ?? 0,
  );
  useEffect(() => {
    const played = previous.current;
    previous.current = game.ticket;
    const node = banner.current;
    if (
      !node ||
      !played ||
      game.ticket ||
      !game.result ||
      played.id !== game.lastId
    )
      return;
    const big = paid > 0 && played.stake > 0 && paid >= played.stake * 3;
    node.dataset.award = big ? 'big' : paid ? 'win' : 'settled';
    if (!paid || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    node.animate(
      [
        { transform: 'translateY(5px)', opacity: 0.6 },
        { transform: 'translateY(0)', opacity: 1 },
      ],
      { duration: 300 },
    );
    const sparks = node.querySelectorAll<HTMLElement>('i');
    const count = big ? sparks.length : 8;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * (i + 0.5)) / count;
      const distance = big ? 96 : 52;
      sparks[i].animate(
        [
          { opacity: 0, transform: 'translate(0, 0) scale(.25)' },
          { opacity: 1, offset: 0.15 },
          {
            opacity: 0,
            transform: `translate(${Math.cos(angle) * distance}px, ${-Math.sin(angle) * distance}px) rotate(${i * 23}deg) scale(.7)`,
          },
        ],
        { duration: big ? 1000 : 650, easing: 'ease-out' },
      );
    }
  }, [game.ticket, game.result, game.lastId, paid]);
  return (
    <div className="scratch-result" ref={banner} hidden={!game.result}>
      <span role="status">{game.result}</span>
      <span className="scratch-sparks" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <i key={i} />
        ))}
      </span>
    </div>
  );
}
