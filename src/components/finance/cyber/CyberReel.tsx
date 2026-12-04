import { useSlotReelMotion, type ReelMotion } from '../useSlotReelMotion';
import { symbols } from '../../../../shared/cyberSlot';
import { CyberSymbol } from './CyberSymbols';
import styles from './CyberOverride.module.css';

type Symbol = typeof symbols[number];

const strips = [0, 1, 2].map((column) =>
  symbols.map((_, index) => symbols[(index * 3 + column * 2) % symbols.length]),
);

export function CyberReel({ column, result, hits, corrupted, motion, reduced, duration }: {
  column: number;
  result: readonly Symbol[];
  hits: readonly boolean[];
  corrupted?: Symbol;
  motion: ReelMotion;
  reduced: boolean;
  duration: number;
}) {
  const strip = strips[column];
  const rows = corrupted ? [corrupted, corrupted, corrupted] : result;
  const motionRows = motion === 'rewrite' ? [...rows, ...strip, ...result] : [...result, ...strip, ...strip];

  const track = useSlotReelMotion(motion, reduced, column, duration, result.length, strip.length);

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
