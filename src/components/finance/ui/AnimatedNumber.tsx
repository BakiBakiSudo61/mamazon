import { useEffect, useRef, useState } from 'react';

interface Props {
  value: number;
  initialValue?: number;
  /** animation length in ms */
  duration?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Counts smoothly from the previous value to the new one (tabular digits). */
export function AnimatedNumber({ value, initialValue = value, duration = 700, prefix = '', suffix = '', className }: Props) {
  const [display, setDisplay] = useState(initialValue);
  const fromRef = useRef(initialValue);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const from = fromRef.current;
    if (from === value) return;
    const animate = duration > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    cancelAnimationFrame(rafRef.current);
    const tick = (now: number) => {
      const t = animate ? Math.min(1, (now - start) / duration) : 1;
      const v = Math.round(from + (value - from) * easeOut(t));
      fromRef.current = v;
      setDisplay(v);
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, [value, duration]);

  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {prefix}{display.toLocaleString('ja-JP')}{suffix}
    </span>
  );
}
