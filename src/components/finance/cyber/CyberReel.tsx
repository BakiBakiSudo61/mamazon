import { useLayoutEffect, useRef } from 'react';
import { symbols } from '../../../../shared/cyberSlot';
import { CyberSymbol } from './CyberSymbols';
import styles from './CyberOverride.module.css';

type Symbol = typeof symbols[number];
type Motion = 'spin' | 'settle' | 'rewrite' | 'still';

const strips = [0, 1, 2].map((column) =>
  symbols.map((_, index) => symbols[(index * 3 + column * 2) % symbols.length]),
);
const speeds = [570, 630, 690];
const offset = (rows: number) => `translate3d(0, calc(var(--cell) * ${-rows}), 0)`;

export function CyberReel({ column, result, hits, corrupted, motion, reduced, duration }: {
  column: number;
  result: readonly Symbol[];
  hits: readonly boolean[];
  corrupted?: Symbol;
  motion: Motion;
  reduced: boolean;
  duration: number;
}) {
  const track = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation | null>(null);
  const strip = strips[column];
  const rows = corrupted ? [corrupted, corrupted, corrupted] : result;
  const motionRows = motion === 'rewrite' ? [...rows, ...strip, ...result] : [...result, ...strip, ...strip];

  useLayoutEffect(() => {
    const element = track.current;
    // Read the current position before cancelling the loop so stopping never jumps back to its first frame.
    const position = motion === 'settle' && element && animation.current
      ? getComputedStyle(element).transform : null;
    animation.current?.cancel();
    animation.current = null;
    if (reduced || !element || typeof element.animate !== 'function' || motion === 'still') return;

    if (motion === 'spin') {
      animation.current = element.animate(
        [{ transform: offset(result.length + strip.length) }, { transform: offset(result.length) }],
        { duration: speeds[column], iterations: Infinity },
      );
    } else if (motion === 'rewrite' || position) {
      animation.current = element.animate(
        [
          { transform: position ?? offset(0) },
          { transform: offset(motion === 'rewrite' ? result.length + strip.length : 0) },
        ],
        { duration, easing: 'cubic-bezier(.24, .62, .35, 1)', fill: 'forwards' },
      );
    }
  }, [column, duration, motion, reduced, result.length, strip.length]);

  useLayoutEffect(() => () => animation.current?.cancel(), []);

  return (
    <div role="group" aria-label={`リール ${column + 1}`} className={styles.reel}>
      {motion !== 'spin' && rows.map((symbol, index) => (
        <div className={styles.cell} data-hit={hits[index]} key={index}>
          <CyberSymbol symbol={symbol} />
          {corrupted && motion !== 'rewrite' && <span className={styles.corrupt} aria-hidden="true">#?@!</span>}
        </div>
      ))}
      {motion !== 'still' && (
        <div ref={track} className={styles.track} data-spinning={motion === 'spin'} aria-hidden="true">
          {motionRows.map((symbol, index) => (
            <div className={styles.cell} key={index}><CyberSymbol symbol={symbol} decorative /></div>
          ))}
        </div>
      )}
    </div>
  );
}
