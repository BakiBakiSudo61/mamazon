import { useLayoutEffect, useRef } from 'react';

export type ReelMotion = 'spin' | 'settle' | 'rewrite' | 'still';

/** 図柄1周（strip）にかかる時間。列ごとに少しずらして揃って見えないようにする */
const periods = [300, 320, 340];
const windUp = { distance: .18, duration: 120 };
const overshoot = { distance: .14, duration: 170 };
/** 等速で回ってきたリールが減速を始める位置（結果の何コマ手前か） */
const brakeFrom = 3;
const slowBrakeFrom = 2.4;
const slowRate = .45;

/**
 * トラックの並び：[上のはみ出し用1コマ, 結果3コマ, 帯×3, 直前の表示3コマ, 下のはみ出し用1コマ]
 * x コマ目を窓の上端に合わせる位置は at(x)。結果は x = 0、直前の表示は x = rows + strip × 3。
 */
export function reelCells<T>(result: readonly T[], strip: readonly T[], previous: readonly T[]) {
  return [strip[strip.length - 1], ...result, ...strip, ...strip, ...strip, ...previous, strip[0]];
}

const at = (x: number) => `translate3d(0, calc(var(--cell) * ${-(x + 1)}), 0)`;

/** 停止にかかる最長時間。次の演出へ進むまでの待ち時間に使う */
export function reelSettleTime(column: number, strip: number, slow = false) {
  const rate = slow ? slowRate : 1;
  const period = periods[column] / rate;
  const brake = slow ? slowBrakeFrom : brakeFrom;
  return Math.ceil(period + 2 * (brake + overshoot.distance) * period / strip + overshoot.duration / rate);
}

export function useSlotReelMotion(motion: ReelMotion, reduced: boolean, column: number, duration: number, rows: number, strip: number, slow = false) {
  const track = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  const rate = useRef(1);

  useLayoutEffect(() => {
    const element = track.current;
    const loopFrom = rows + strip * 2;
    // 停止は今見えている位置から始める（回転中のアニメーションを止める前に読む）
    const position = motion === 'settle' && element && animations.current.length ? currentRow(element) : null;
    animations.current.forEach((animation) => animation.cancel());
    animations.current = [];
    if (!element) return;
    element.style.transform = at(motion === 'spin' ? rows + strip : 0);
    if (reduced || typeof element.animate !== 'function' || motion === 'still') return;

    const speed = strip / periods[column];
    if (motion === 'spin') {
      // 直前の図柄から、少し持ち上げてから加速し、等速の回転へつなぐ
      const start = rows + strip * 3;
      const accelerate = 1.5 * (start + windUp.distance - loopFrom) / speed;
      const total = windUp.duration + accelerate;
      rate.current = 1;
      animations.current = [
        element.animate([
          { transform: at(start), easing: 'cubic-bezier(.3, 0, .4, 1)' },
          { transform: at(start + windUp.distance), offset: windUp.duration / total, easing: 'cubic-bezier(.4, 0, .7, .55)' },
          { transform: at(loopFrom) },
        ], { duration: total, fill: 'forwards' }),
        element.animate([{ transform: at(loopFrom) }, { transform: at(loopFrom - strip) }],
          { duration: periods[column], delay: total, iterations: Infinity }),
      ];
    } else if (motion === 'rewrite') {
      animations.current = [element.animate([{ transform: at(0) }, { transform: at(rows + strip) }],
        { duration, easing: 'cubic-bezier(.24, .62, .35, 1)', fill: 'forwards' })];
    } else if (position !== null) {
      // 同じ帯が並んでいるので、見た目を変えずに1周ぶんずつ手前へ寄せられる
      const brake = rate.current < 1 ? slowBrakeFrom : brakeFrom;
      let from = position;
      while (from - strip >= Math.max(brake, rows)) from -= strip;
      const velocity = speed * rate.current;
      const cruise = Math.max(0, from - brake) / velocity;
      const slowdown = 2 * (Math.min(from, brake) + overshoot.distance) / velocity;
      const back = overshoot.duration / rate.current;
      const total = cruise + slowdown + back;
      const decelerate = 'cubic-bezier(.3, .6, .55, 1)';
      animations.current = [element.animate([
        ...(cruise > 0 ? [{ transform: at(from), easing: 'linear' }, { transform: at(brake), offset: cruise / total, easing: decelerate }]
          : [{ transform: at(from), easing: decelerate }]),
        { transform: at(-overshoot.distance), offset: (cruise + slowdown) / total, easing: 'cubic-bezier(.4, 0, .4, 1)' },
        { transform: at(0) },
      ], { duration: total, fill: 'forwards' })];
    }
  }, [column, duration, motion, reduced, rows, strip]);

  useLayoutEffect(() => {
    if (motion !== 'spin') return;
    rate.current = slow ? slowRate : 1;
    animations.current.forEach((animation) => animation.updatePlaybackRate(rate.current));
  }, [motion, reduced, slow]);

  useLayoutEffect(() => () => animations.current.forEach((animation) => animation.cancel()), []);
  return track;
}

/** 現在の transform から、窓の上端にある行（小数）を求める */
function currentRow(element: HTMLElement) {
  const cell = (element.parentElement?.clientHeight ?? 0) / 3;
  const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
  return cell ? -matrix.m42 / cell - 1 : null;
}
