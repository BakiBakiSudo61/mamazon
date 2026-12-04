import { useLayoutEffect, useRef } from 'react';
import { CELLS, type Ticket } from '../../../../shared/scratch/game';

type Point = { x: number; y: number };
export function Foil({
  ticket,
  size,
  reveal,
}: {
  ticket: Ticket;
  size: number;
  reveal: (mask: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<Point | null>(null);
  const bits = useRef((ticket.mask || '0'.repeat(CELLS)).split(''));
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const foil = ctx.createLinearGradient(0, 0, 480, 200);
    ['#90a8a8', '#e9e8d7', '#b0bfba', '#f3f2df', '#8aa39e'].forEach((c, i) =>
      foil.addColorStop(i / 4, c),
    );
    ctx.fillStyle = foil;
    ctx.fillRect(0, 0, 480, 200);
    ctx.fillStyle = '#526e69';
    ctx.textAlign = 'center';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('ここを削る', 240, 106);
    for (let i = 0; i < CELLS; i++)
      if (bits.current[i] === '1')
        ctx.clearRect((i % 48) * 10, Math.floor(i / 48) * 10, 10, 10);
  }, []);
  function rub(p: Point) {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const from = last.current ?? p;
    const r = 3 * (1 + 0.15 * size);
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(p.x - from.x, p.y - from.y)),
    );
    let changed = false;
    for (let s = 1; s <= steps; s++) {
      const x = from.x + ((p.x - from.x) * s) / steps,
        y = from.y + ((p.y - from.y) * s) / steps;
      for (
        let row = Math.max(0, Math.floor(y - r));
        row < Math.min(20, y + r);
        row++
      ) {
        for (
          let col = Math.max(0, Math.floor(x - r));
          col < Math.min(48, x + r);
          col++
        ) {
          const i = row * 48 + col;
          if (
            bits.current[i] === '1' ||
            Math.hypot(col + 0.5 - x, row + 0.5 - y) > r
          )
            continue;
          bits.current[i] = '1';
          changed = true;
          ctx.clearRect(col * 10, row * 10, 10, 10);
        }
      }
    }
    last.current = p;
    if (changed) reveal(bits.current.join(''));
  }
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(48, ((e.clientX - b.left) * 48) / b.width)),
      y: Math.max(0, Math.min(20, ((e.clientY - b.top) * 20) / b.height)),
    };
  }
  return (
    <canvas
      ref={canvas}
      width="480"
      height="200"
      role="button"
      tabIndex={0}
      aria-label="銀色の部分を削る。キーボードではスペースまたはEnterで少しずつ削れます"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        last.current = null;
        rub(point(e));
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) rub(point(e));
      }}
      onLostPointerCapture={() => {
        last.current = null;
      }}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          const i = bits.current.indexOf('0');
          if (i >= 0) {
            last.current = null;
            rub({ x: (i % 48) + 0.5, y: Math.floor(i / 48) + 0.5 });
          }
        }
      }}
    />
  );
}
