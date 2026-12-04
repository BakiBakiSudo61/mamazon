import { useLayoutEffect, useRef, useState } from 'react';
import { CELLS, type Ticket } from '../../../../shared/scratch/game';
import { frameOf, insideWindow, type FoilTone } from './frames';

/** 削り具合はサーバーと同じ 48×20 マスで数える。マスの大きさは窓の形に合わせて伸び縮みする */
const COLS = 48;
const ROWS = 20;
type Point = { x: number; y: number };

const foilStops: Record<FoilTone, [string, string, string]> = {
  silver: ['#e9eef0', '#a9b4b8', '#d7dee1'],
  gold: ['#fff0b8', '#c99a3c', '#f3d98a'],
  dark: ['#5a6068', '#2a2e34', '#4a5058'],
};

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
  const fleck = useRef<HTMLSpanElement>(null);
  const lastSpark = useRef(0);
  const last = useRef<Point | null>(null);
  const box = useRef({ w: 1, h: 1 });
  const bits = useRef((ticket.mask || '0'.repeat(CELLS)).split(''));
  const frame = frameOf(ticket.id);

  // 窓の外（丸窓の四隅など）は削れないので、最初から削った扱いにする
  const [outside] = useState(() => {
    const cells: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      const u = ((i % COLS) + 0.5) / COLS;
      const v = (Math.floor(i / COLS) + 0.5) / ROWS;
      if (!insideWindow(frame.shape, u, v)) cells.push(i);
    }
    return cells;
  });

  useLayoutEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const tone = frame.foil;
    function paint() {
      if (!el || !ctx) return;
      const { width, height } = el.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      box.current = { w: Math.max(1, width), h: Math.max(1, height) };
      el.width = Math.round(box.current.w * ratio);
      el.height = Math.round(box.current.h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const { w, h } = box.current;
      const [a, b, c] = foilStops[tone];
      const gradient = ctx.createLinearGradient(0, 0, w, h);
      gradient.addColorStop(0, a);
      gradient.addColorStop(0.45, b);
      gradient.addColorStop(0.55, c);
      gradient.addColorStop(1, b);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      // 銀箔のざらつき（毎回同じ模様になるよう、マス番号から決める）
      for (let i = 0; i < 260; i++) {
        const x = ((i * 97) % 1000) / 1000 * w;
        const y = ((i * 61 + 17) % 1000) / 1000 * h;
        ctx.fillStyle = i % 3 ? '#ffffff40' : '#0000001c';
        ctx.fillRect(x, y, 1.6, 1.6);
      }
      ctx.strokeStyle = tone === 'dark' ? '#ffffff14' : '#ffffff55';
      ctx.lineWidth = 1;
      for (let x = -h; x < w; x += 9) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + h, 0);
        ctx.stroke();
      }
      const label = 'ここを削る';
      const font = Math.max(12, Math.min(18, w / 9));
      ctx.font = `700 ${font}px sans-serif`;
      const pill = ctx.measureText(label).width + font * 1.6;
      ctx.fillStyle = '#102b29e0';
      ctx.beginPath();
      ctx.roundRect((w - pill) / 2, h / 2 - font, pill, font * 2, font);
      ctx.fill();
      ctx.strokeStyle = '#efce83';
      ctx.stroke();
      ctx.fillStyle = '#fff2d4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, h / 2 + 1);
      for (let i = 0; i < CELLS; i++) if (bits.current[i] === '1') clearCell(i);
    }
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(el);
    return () => observer.disconnect();
    // 券が替わるたびに描き直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket.serial]);

  function clearCell(i: number) {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const cw = box.current.w / COLS;
    const ch = box.current.h / ROWS;
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    ctx.clearRect(Math.floor(col * cw), Math.floor(row * ch), Math.ceil(cw) + 1, Math.ceil(ch) + 1);
  }

  function rub(p: Point) {
    const { w, h } = box.current;
    const cw = w / COLS;
    const ch = h / ROWS;
    const radius = 10 * 3 * (1 + 0.15 * size);
    const from = last.current ?? p;
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 4));
    let changed = false;
    if (outside.some((i) => bits.current[i] !== '1')) {
      for (const i of outside) bits.current[i] = '1';
      changed = true;
    }
    for (let s = 1; s <= steps; s++) {
      const x = from.x + ((p.x - from.x) * s) / steps;
      const y = from.y + ((p.y - from.y) * s) / steps;
      for (let row = Math.max(0, Math.floor((y - radius) / ch)); row < Math.min(ROWS, (y + radius) / ch); row++) {
        for (let col = Math.max(0, Math.floor((x - radius) / cw)); col < Math.min(COLS, (x + radius) / cw); col++) {
          const i = row * COLS + col;
          if (bits.current[i] === '1' || Math.hypot((col + 0.5) * cw - x, (row + 0.5) * ch - y) > radius) continue;
          bits.current[i] = '1';
          changed = true;
          clearCell(i);
        }
      }
    }
    last.current = p;
    if (!changed) return;
    reveal(bits.current.join(''));
    const glint = fleck.current;
    const time = performance.now();
    if (glint && time - lastSpark.current > 140 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      lastSpark.current = time;
      glint.style.left = (p.x / w) * 100 + '%';
      glint.style.top = (p.y / h) * 100 + '%';
      glint.animate(
        [
          { opacity: 0.9, transform: 'translateY(-3px) scale(.7)' },
          { opacity: 0, transform: 'translateY(-17px) scale(1.15)' },
        ],
        { duration: 140, easing: 'ease-out' },
      );
    }
  }
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(b.width, e.clientX - b.left)),
      y: Math.max(0, Math.min(b.height, e.clientY - b.top)),
    };
  }
  return (
    <>
      <canvas
        ref={canvas}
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
              const { w, h } = box.current;
              rub({ x: ((i % COLS) + 0.5) * (w / COLS), y: (Math.floor(i / COLS) + 0.5) * (h / ROWS) });
            }
          }
        }}
      />
      <span className="scratch-fleck" ref={fleck} aria-hidden="true">
        ✦
      </span>
    </>
  );
}
