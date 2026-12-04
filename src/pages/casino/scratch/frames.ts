/**
 * カードごとの額縁画像と、銀箔を貼る窓の位置。
 * box は額縁画像に対する窓の位置（左・上・右・下の端を、画像の幅・高さに対する%で）。
 * scale は額縁の幅を券面の何倍にするか（翼のように横へ大きく張り出す額縁は大きめに描く）。
 */
export type WindowShape = 'rect' | 'round' | 'shield' | 'arch';
export type FoilTone = 'silver' | 'gold' | 'dark';
export type FxKind = 'sweep' | 'rings' | 'beams' | 'flash' | 'streaks' | 'siren' | 'scan' | 'rise' | 'pulse';

export interface Frame {
  w: number;
  h: number;
  box: [number, number, number, number];
  shape: WindowShape;
  scale?: number;
  foil: FoilTone;
  /** 当たったときに額縁の上で流す演出と、その色 */
  fx: FxKind;
  tint: string;
  /** 飛び散る粒の記号と色 */
  glyphs: string[];
  colors: string[];
}

export const frames: Record<string, Frame> = {
  lucky: { w: 507, h: 772, box: [20.5, 24.5, 79, 75.5], shape: 'rect', foil: 'silver', fx: 'sweep', tint: '#7dff8a', glyphs: ['☘', '★', '✦'], colors: ['#5fe07a', '#ffd257', '#b6ff9e'] },
  shot: { w: 610, h: 620, box: [25, 24.5, 74.5, 75.5], shape: 'round', foil: 'silver', fx: 'rings', tint: '#ffcf4a', glyphs: ['◎', '★', '✦'], colors: ['#ff4a3a', '#ffd257', '#fff3c4'] },
  hunt: { w: 1100, h: 624, box: [12.5, 17.5, 87.5, 83.5], shape: 'rect', foil: 'silver', fx: 'sweep', tint: '#8fd9ff', glyphs: ['◆', '✦', '◇'], colors: ['#8fd9ff', '#e6fbff', '#4aa8ff'] },
  monty: { w: 1100, h: 609, box: [20.5, 23.5, 79.5, 83.5], shape: 'round', foil: 'gold', fx: 'beams', tint: '#ffe9a8', glyphs: ['✦', '★', '◆'], colors: ['#c77dff', '#ffd257', '#fff3c4'] },
  boost: { w: 1100, h: 653, box: [22, 26, 78, 74.5], shape: 'rect', foil: 'silver', fx: 'flash', tint: '#8fe3ff', glyphs: ['⚡', '✦'], colors: ['#ffd23f', '#8fe3ff', '#ff9a3c'] },
  bingo: { w: 1100, h: 606, box: [22, 27.5, 78, 75], shape: 'rect', foil: 'silver', fx: 'pulse', tint: '#ff7ad9', glyphs: ['●'], colors: ['#ff4a5a', '#ffd23f', '#4ad66d', '#4aa8ff', '#c77dff', '#ff9a3c'] },
  speed: { w: 1100, h: 513, box: [25, 38, 75.5, 82], shape: 'rect', foil: 'dark', fx: 'streaks', tint: '#ff4a3a', glyphs: ['➤', '✦'], colors: ['#ff4a3a', '#5ff0ff', '#ffffff'] },
  area: { w: 1100, h: 675, box: [17.5, 32, 82.5, 82.5], shape: 'rect', foil: 'silver', fx: 'siren', tint: '#ff3b30', glyphs: ['✸', '✦'], colors: ['#ffd23f', '#ff3b30', '#2b2b2b'] },
  chain: { w: 1100, h: 592, box: [23, 25, 76, 73], shape: 'rect', foil: 'gold', fx: 'sweep', tint: '#5ff0ff', glyphs: ['◇', '✦', '◆'], colors: ['#5ff0ff', '#ffd257', '#c77dff', '#ff9a3c'] },
  clock: { w: 1100, h: 590, box: [25.5, 37, 75.5, 74], shape: 'rect', foil: 'dark', fx: 'scan', tint: '#6dff6d', glyphs: ['0', '1'], colors: ['#6dff6d', '#4aa8ff'] },
  blackjack: { w: 1100, h: 604, box: [17, 22, 83, 78], shape: 'rect', foil: 'silver', fx: 'pulse', tint: '#ffd257', glyphs: ['♠', '♥', '♦', '♣'], colors: ['#ffd257', '#ff4a5a', '#ffffff', '#4ad66d'] },
  double: { w: 1100, h: 616, box: [39.5, 32, 61.5, 78], shape: 'shield', scale: 1.45, foil: 'gold', fx: 'rise', tint: '#ff7a2a', glyphs: ['✦', '⚀', '⚅'], colors: ['#ff7a2a', '#ffd257', '#ff3b30'] },
  roulette: { w: 755, h: 622, box: [29.5, 24, 73.5, 77], shape: 'round', foil: 'silver', fx: 'rings', tint: '#ff3b30', glyphs: ['✸', '✦'], colors: ['#ff3b30', '#e0e4e8', '#ffd257'] },
  jackpot: { w: 1100, h: 639, box: [20.5, 28.5, 79, 72], shape: 'rect', foil: 'gold', fx: 'sweep', tint: '#fff1b0', glyphs: ['♛', '◆', '✦'], colors: ['#ffd257', '#ff3b5c', '#8fd9ff', '#ffffff'] },
  devil: { w: 483, h: 738, box: [22, 26, 78, 77], shape: 'arch', foil: 'dark', fx: 'rise', tint: '#c03cff', glyphs: ['✠', '✦', '◆'], colors: ['#c03cff', '#ff2a4a', '#ff8af0'] },
};

export const frameOf = (id: string) => frames[id] ?? frames.lucky;
export const frameFile = (id: string) => (id in frames ? id : 'lucky');

/** 窓の形の内側か（u, v は窓の中の 0〜1 の位置） */
export function insideWindow(shape: WindowShape, u: number, v: number) {
  switch (shape) {
    case 'round':
      return (u - 0.5) ** 2 + (v - 0.5) ** 2 <= 0.25;
    case 'shield':
      return v <= 0.7 || Math.abs(u - 0.5) <= 0.5 * (1 - (v - 0.7) / 0.3);
    case 'arch':
      return v >= 0.22 || ((u - 0.5) / 0.5) ** 2 + ((v - 0.22) / 0.22) ** 2 <= 1;
    default:
      return true;
  }
}
