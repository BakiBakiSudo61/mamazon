import { useState } from 'react';
import { reelCells, useSlotReelMotion, type ReelMotion } from '../useSlotReelMotion';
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
  // 回り始めは直前に見えていた図柄から動かす
  const [shown, setShown] = useState(rows);
  if (motion === 'still' && shown.some((symbol, index) => symbol !== rows[index])) setShown(rows);
  const motionRows = motion === 'rewrite' ? [strip[strip.length - 1], ...rows, ...strip, ...result, strip[0]]
    : reelCells(result, strip, shown);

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
        <div ref={track} className={styles.track} aria-hidden="true">
          {motionRows.map((symbol, index) => (
            <div className={styles.cell} key={index}><CyberSymbol symbol={symbol} decorative /></div>
          ))}
        </div>
      )}
    </div>
  );
}
