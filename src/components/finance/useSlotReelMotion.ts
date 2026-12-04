import { useLayoutEffect, useRef } from 'react';

export type ReelMotion = 'spin' | 'settle' | 'rewrite' | 'still';
const speeds = [570, 630, 690];
const offset = (rows: number) => `translate3d(0, calc(var(--cell) * ${-rows}), 0)`;

export function useSlotReelMotion(motion: ReelMotion, reduced: boolean, column: number, duration: number, rows: number, strip: number, slow = false) {
  const track = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const element = track.current;
    // Start the stop at the visible position of the loop.
    const position = motion === 'settle' && element && animation.current
      ? getComputedStyle(element).transform : null;
    animation.current?.cancel();
    animation.current = null;
    if (reduced || !element || typeof element.animate !== 'function' || motion === 'still') return;

    if (motion === 'spin') {
      animation.current = element.animate(
        [{ transform: offset(rows + strip) }, { transform: offset(rows) }],
        { duration: speeds[column], iterations: Infinity },
      );
    } else if (motion === 'rewrite' || position) {
      animation.current = element.animate(
        [
          { transform: position ?? offset(0) },
          { transform: offset(motion === 'rewrite' ? rows + strip : 0) },
        ],
        { duration, easing: 'cubic-bezier(.24, .62, .35, 1)', fill: 'forwards' },
      );
    }
  }, [column, duration, motion, reduced, rows, strip]);

  useLayoutEffect(() => {
    if (motion === 'spin') animation.current?.updatePlaybackRate(slow ? .34 : 1);
  }, [motion, reduced, slow]);

  useLayoutEffect(() => () => animation.current?.cancel(), []);
  return track;
}
