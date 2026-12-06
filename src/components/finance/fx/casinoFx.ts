/**
 * Casino FX — カジノ共通の演出（命令的 API）
 *
 * カットイン、画面フラッシュ、揺れ、ひび割れ、擬音、増減の数字、コイン、効果音。
 * どれも見た目だけの装飾で、状態の伝達は各画面の role="status" が担う。
 * 動きを減らす設定では、移動・揺れ・ひび割れ・粒子を止め、不透明度の変化だけにする。
 */
import { useSyncExternalStore } from 'react';
import './casinoFx.css';

export type FxTone = 'plain' | 'good' | 'bad' | 'gold' | 'info';
/** 台ごとの見た目。cyber=ネオン端末、market=相場の電光掲示 */
export type FxTheme = 'cyber' | 'market';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- fonts ---------- */
let fontsLoaded = false;
/** カジノ画面で使う見出し用フォント（Dela Gothic One / DotGothic16）を一度だけ読み込む */
export function ensureCasinoFonts() {
  if (fontsLoaded || typeof document === 'undefined') return;
  fontsLoaded = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=DotGothic16&display=swap';
  document.head.appendChild(link);
}

/* ---------- flash ---------- */
let flashEl: HTMLDivElement | null = null;
export function flash(color = '#fff', opacity = .7) {
  if (typeof document === 'undefined') return;
  if (!flashEl) {
    flashEl = document.createElement('div');
    flashEl.className = 'cfx-flash';
    flashEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(flashEl);
  }
  flashEl.style.background = color;
  flashEl.animate([{ opacity: prefersReducedMotion() ? opacity * .4 : opacity }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
}

/* ---------- cut-in ---------- */
let cutEl: HTMLDivElement | null = null;
let cutTimer: ReturnType<typeof setTimeout> | undefined;
export function cutIn(text: string, { tone = 'plain', sub, size, duration = 1300, theme, image }: { tone?: FxTone; sub?: string; size?: 'small'; duration?: number; theme?: FxTheme; image?: string } = {}) {
  if (typeof document === 'undefined') return;
  ensureCasinoFonts();
  cutEl?.remove();
  const el = document.createElement('div');
  el.className = 'cfx-cutin';
  el.dataset.tone = tone;
  if (theme) el.dataset.theme = theme;
  if (size) el.dataset.size = size;
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--cfx-dur', `${duration}ms`);
  if (image) {
    el.dataset.image = 'true';
    const img = document.createElement('img');
    img.src = image;
    img.alt = text;
    el.appendChild(img);
  } else {
    const big = document.createElement('b');
    big.textContent = text;
    big.dataset.text = text;
    el.appendChild(big);
  }
  if (sub) {
    const small = document.createElement('small');
    small.textContent = sub;
    el.appendChild(small);
  }
  document.body.appendChild(el);
  cutEl = el;
  clearTimeout(cutTimer);
  cutTimer = setTimeout(() => { el.remove(); if (cutEl === el) cutEl = null; }, duration + 50);
}

/* ---------- shake ---------- */
export function shake(el: Element | null | undefined, px = 8, duration = 360) {
  if (!el || prefersReducedMotion()) return;
  const frames: Keyframe[] = [];
  for (let i = 0; i < 6; i++) {
    const k = 1 - i / 6;
    frames.push({ transform: `translate(${(Math.random() - .5) * 2 * px * k}px, ${(Math.random() - .5) * 2 * px * k}px) rotate(${(Math.random() - .5) * px * .08 * k}deg)` });
  }
  frames.push({ transform: 'none' });
  el.animate(frames, { duration, easing: 'ease-out' });
}

/* ---------- cracks (canvas) ---------- */
type Crack = { segs: [number, number][][]; life: number; decay: number };
let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let cracks: Crack[] = [];
let raf = 0;
let last = 0;
function ensureCanvas() {
  if (canvas || typeof document === 'undefined') return;
  canvas = document.createElement('canvas');
  canvas.className = 'cfx-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d');
  const resize = () => {
    if (!canvas || !ctx) return;
    const d = window.devicePixelRatio || 1;
    canvas.width = innerWidth * d;
    canvas.height = innerHeight * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  addEventListener('resize', resize);
  resize();
}
function tick(now: number) {
  if (!ctx) return;
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const c of cracks) {
    c.life -= c.decay * dt;
    const alpha = Math.max(0, Math.min(1, c.life));
    for (const [width, color] of [[3.2, `rgba(0,0,0,${.45 * alpha})`], [1.2, `rgba(245,238,220,${.85 * alpha})`]] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      for (const s of c.segs) {
        ctx.beginPath();
        ctx.moveTo(s[0][0], s[0][1]);
        for (let i = 1; i < s.length; i++) ctx.lineTo(s[i][0], s[i][1]);
        ctx.stroke();
      }
    }
  }
  cracks = cracks.filter((c) => c.life > 0);
  raf = cracks.length ? requestAnimationFrame(tick) : 0;
}
/** 画面にひび割れを描く（台パン・殴打用） */
export function crackAt(x: number, y: number, size = 1) {
  if (prefersReducedMotion()) return;
  ensureCanvas();
  const rays = size > 1 ? 10 + Math.floor(Math.random() * 6) : 3 + Math.floor(Math.random() * 4);
  const segs: [number, number][][] = [];
  for (let i = 0; i < rays; i++) {
    let a = Math.random() * Math.PI * 2, px = x, py = y;
    const pts: [number, number][] = [[px, py]];
    const n = 3 + Math.floor(Math.random() * 5);
    for (let k = 0; k < n; k++) {
      a += (Math.random() - .5) * .8;
      const len = (7 + Math.random() * 20) * size;
      px += Math.cos(a) * len;
      py += Math.sin(a) * len;
      pts.push([px, py]);
    }
    segs.push(pts);
  }
  if (size > 1) {
    for (let r = 1; r <= 2; r++) {
      const R = r * 28 * size, pts: [number, number][] = [];
      for (let k = 0; k <= 14; k++) {
        const an = k / 14 * Math.PI * 2, rr = R * (.8 + Math.random() * .4);
        pts.push([x + Math.cos(an) * rr, y + Math.sin(an) * rr]);
      }
      segs.push(pts);
    }
  }
  cracks.push({ segs, life: size > 1 ? 2.2 : 1, decay: size > 1 ? .5 : .45 });
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
}
export function crackOn(el: Element | null | undefined, size = 1) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  crackAt(r.left + r.width * (.3 + Math.random() * .4), r.top + r.height * (.3 + Math.random() * .4), size);
}

/* ---------- onomatopoeia / numbers ---------- */
export function popText(el: Element | null | undefined, text: string, { tone, size = 18, theme }: { tone?: 'good' | 'bad'; size?: number; theme?: FxTheme } = {}) {
  if (!el || typeof document === 'undefined') return;
  ensureCasinoFonts();
  const r = el.getBoundingClientRect();
  const s = document.createElement('div');
  s.className = 'cfx-pop';
  s.setAttribute('aria-hidden', 'true');
  if (tone) s.dataset.tone = tone;
  if (theme) s.dataset.theme = theme;
  s.textContent = text;
  s.style.left = `${r.left + r.width * (.3 + Math.random() * .4)}px`;
  s.style.top = `${r.top + r.height * .25}px`;
  s.style.setProperty('--cfx-rot', `${Math.random() * 24 - 12}deg`);
  s.style.setProperty('--cfx-size', `${size}px`);
  document.body.appendChild(s);
  setTimeout(() => s.remove(), 760);
}
export function floatNumber(el: Element | null | undefined, amount: number, suffix = '') {
  if (!el || !amount || typeof document === 'undefined') return;
  const r = el.getBoundingClientRect();
  const f = document.createElement('div');
  f.className = 'cfx-float';
  f.setAttribute('aria-hidden', 'true');
  f.dataset.sign = amount < 0 ? 'minus' : 'plus';
  f.textContent = `${amount > 0 ? '+' : '−'}${Math.abs(amount).toLocaleString('ja-JP')}${suffix}`;
  f.style.left = `${r.right + 6}px`;
  f.style.top = `${r.top - 6}px`;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1250);
}

/* ---------- coins / confetti ---------- */
export function coinBurst(el: Element | null | undefined, count = 18, { spread = 1, confetti = false, theme, glyphs, colors: palette }: { spread?: number; confetti?: boolean; theme?: FxTheme; glyphs?: string[]; colors?: string[] } = {}) {
  if (!el || prefersReducedMotion() || typeof document === 'undefined') return;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const colors = palette ?? ['#f0bd4f', '#ff985b', '#9ad07f', '#eee4cd', '#d23a2c'];
  for (let i = 0; i < count; i++) {
    const c = document.createElement('i');
    c.className = 'cfx-coin';
    c.setAttribute('aria-hidden', 'true');
    if (theme === 'cyber') {
      c.dataset.shape = 'bit';
      c.textContent = Math.random() < .5 ? '0' : '1';
      c.style.setProperty('--cfx-c', ['#00f0ff', '#ff4fd8', '#8aff76'][i % 3]);
    } else if (glyphs?.length && i % 3 !== 0) {
      // カードごとの記号（クローバー・稲妻・トランプなど）を金貨に混ぜて飛ばす
      c.dataset.shape = 'glyph';
      c.textContent = glyphs[i % glyphs.length];
      c.style.setProperty('--cfx-c', colors[i % colors.length]);
    } else if (theme === 'market' && i % 3 === 0) {
      c.dataset.shape = 'bill';
    } else if (confetti && i % 2) {
      c.dataset.shape = 'bar';
      c.style.setProperty('--cfx-c', colors[i % colors.length]);
    } else c.style.setProperty('--cfx-w', `${10 + Math.random() * 10}px`);
    document.body.appendChild(c);
    const angle = -Math.PI / 2 + (Math.random() - .5) * Math.PI * 1.3;
    const v = (160 + Math.random() * 260) * spread;
    const dx = Math.cos(angle) * v, dy = Math.sin(angle) * v;
    c.animate([
      { transform: `translate(${cx}px, ${cy}px) rotate(0deg) scale(.6)`, opacity: 1 },
      { transform: `translate(${cx + dx * .6}px, ${cy + dy}px) rotate(${Math.random() * 360}deg) scale(1)`, opacity: 1, offset: .45 },
      { transform: `translate(${cx + dx}px, ${cy + dy + 380}px) rotate(${Math.random() * 720}deg) scale(.9)`, opacity: 0 },
    ], { duration: 1100 + Math.random() * 600, easing: 'cubic-bezier(.2,.7,.5,1)' }).finished.then(() => c.remove(), () => c.remove());
  }
}

/* ---------- sound ---------- */
export type FxSound =
  | 'thud' | 'creak' | 'swish' | 'punch' | 'chime' | 'bad' | 'good' | 'fanfare' | 'glitch' | 'tick' | 'deal' | 'dice' | 'reach' | 'coin' | 'static'
  /** ショットガンの発砲 */
  | 'blast'
  /** 空弾の「カチッ」 */
  | 'click'
  /** ポンプを引いて装填する音 */
  | 'rack'
  /** 体が壁に叩きつけられる音 */
  | 'crash'
  /** カードをめくる音 */
  | 'flip'
  /** ダイスカップを卓に伏せる音 */
  | 'cup'
  /** 宝箱が開く音 */
  | 'open'
  /** 道具を使ったときの電子音 */
  | 'zap'
  /** ボタンを押したときの軽い音 */
  | 'tap'
  /** ルーレットの球が転がる音 */
  | 'roll'
  /** スロットのリールが止まる音 */
  | 'stop';
const soundKey = 'mamazon.casino.sound';
const listeners = new Set<() => void>();
// 初期値は ON。端末で OFF にした人だけ鳴らさない
let soundOn = (() => { try { return localStorage.getItem(soundKey) !== 'off'; } catch { return true; } })();
let audio: AudioContext | null = null;
let noise: AudioBuffer | null = null;

export function setCasinoSound(on: boolean) {
  soundOn = on;
  try { localStorage.setItem(soundKey, on ? 'on' : 'off'); } catch { /* optional */ }
  if (on) prepareAudio();
  listeners.forEach((fn) => fn());
}
/** 効果音の ON/OFF（端末に保存。初期値は ON） */
export function useCasinoSound() {
  const on = useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => soundOn, () => true);
  return [on, () => setCasinoSound(!on)] as const;
}
export function prepareAudio() {
  if (!soundOn || typeof AudioContext === 'undefined') return null;
  if (!audio) { try { audio = new AudioContext(); } catch { return null; } }
  if (audio.state === 'suspended') void audio.resume().catch(() => {});
  return audio;
}
// ブラウザは操作があるまで音を止めているので、最初のタップやキー入力で音声を起こしておく
if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => prepareAudio(), { capture: true, passive: true });
}
function env(g: GainNode, t: number, peak: number, dur: number) {
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + .008);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
}
function tone(a: AudioContext, out: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number) {
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = a.createGain();
  env(g, t, peak, dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + .02);
}
function nz(a: AudioContext, out: AudioNode, kind: BiquadFilterType, freq: number, t: number, dur: number, peak: number, f1 = 0) {
  if (!noise) {
    noise = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = a.createBufferSource();
  n.buffer = noise;
  n.loop = true;
  const f = a.createBiquadFilter();
  f.type = kind;
  f.frequency.setValueAtTime(freq, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = a.createGain();
  env(g, t, peak, dur);
  n.connect(f).connect(g).connect(out);
  n.start(t);
  n.stop(t + dur + .02);
}
export function sfx(type: FxSound, volume = 1) {
  if (!soundOn || (typeof document !== 'undefined' && document.hidden)) return;
  const a = prepareAudio();
  if (!a) return;
  const t = a.currentTime;
  const out = a.createGain();
  out.gain.value = .4 * volume;
  out.connect(a.destination);
  switch (type) {
    case 'thud': nz(a, out, 'lowpass', 220, t, .28, 1); tone(a, out, 'sine', 95, 38, t, .3, .9); break;
    case 'creak': nz(a, out, 'bandpass', 900, t, .3, .25, 1500); break;
    case 'swish': nz(a, out, 'bandpass', 4200, t, .14, .5, 800); break;
    case 'deal': nz(a, out, 'bandpass', 3000, t, .08, .35, 1200); break;
    case 'punch': nz(a, out, 'lowpass', 400, t, .4, 1); tone(a, out, 'sine', 140, 30, t, .45, 1); nz(a, out, 'highpass', 2500, t, .08, .6); break;
    case 'chime': tone(a, out, 'sine', 1450, 0, t, .1, .3); tone(a, out, 'sine', 1950, 0, t + .06, .12, .25); break;
    case 'coin': tone(a, out, 'square', 988, 0, t, .06, .12); tone(a, out, 'square', 1319, 0, t + .06, .18, .12); break;
    case 'bad': tone(a, out, 'square', 320, 110, t, .4, .18); break;
    case 'good': [660, 880, 1320].forEach((f, i) => tone(a, out, 'triangle', f, 0, t + i * .08, .14, .3)); break;
    case 'fanfare': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(a, out, 'triangle', f, 0, t + i * .11, i > 3 ? .4 : .16, .3)); break;
    case 'glitch': for (let i = 0; i < 4; i++) tone(a, out, 'square', 200 + Math.random() * 900, 0, t + i * .04, .035, .12); break;
    case 'tick': tone(a, out, 'square', 1200, 0, t, .03, .08); break;
    case 'dice': for (let i = 0; i < 5; i++) nz(a, out, 'bandpass', 1800 + Math.random() * 1500, t + i * .05 + Math.random() * .02, .04, .4); break;
    case 'reach': for (let i = 0; i < 6; i++) tone(a, out, 'sawtooth', 440 + i * 70, 0, t + i * .07, .08, .12); break;
    case 'static': nz(a, out, 'highpass', 1800, t, 1.6, .15); break;
    case 'blast':
      // 破裂音（広帯域のノイズ）＋胸に響く低音＋部屋の残響
      nz(a, out, 'lowpass', 5200, t, .09, 1.6, 900);
      nz(a, out, 'lowpass', 900, t + .01, .7, 1.1, 140);
      tone(a, out, 'sine', 120, 32, t, .5, 1.4);
      nz(a, out, 'bandpass', 600, t + .09, .9, .22, 200);
      break;
    case 'click':
      tone(a, out, 'square', 2400, 0, t, .018, .3);
      nz(a, out, 'highpass', 3000, t + .025, .04, .35);
      tone(a, out, 'sine', 180, 120, t + .02, .06, .25);
      break;
    case 'rack':
      nz(a, out, 'bandpass', 1400, t, .09, .7, 2600);
      tone(a, out, 'square', 520, 300, t, .05, .2);
      nz(a, out, 'bandpass', 2200, t + .16, .07, .8, 1100);
      tone(a, out, 'square', 700, 420, t + .16, .05, .22);
      break;
    case 'crash':
      nz(a, out, 'lowpass', 700, t, .45, 1.5, 120);
      tone(a, out, 'sine', 85, 30, t, .4, 1.3);
      nz(a, out, 'highpass', 1800, t + .02, .25, .45);
      for (let i = 0; i < 5; i++) nz(a, out, 'bandpass', 2600 + i * 400, t + .08 + i * .045, .05, .25);
      break;
    case 'flip':
      nz(a, out, 'bandpass', 2600, t, .07, .5, 5200);
      tone(a, out, 'triangle', 880, 1320, t + .05, .07, .12);
      break;
    case 'cup':
      nz(a, out, 'lowpass', 600, t, .16, .9);
      tone(a, out, 'sine', 210, 90, t, .16, .6);
      for (let i = 0; i < 3; i++) nz(a, out, 'bandpass', 2200 + i * 500, t + .04 + i * .05, .04, .25);
      break;
    case 'open':
      nz(a, out, 'bandpass', 700, t, .28, .4, 1500);
      [784, 988, 1319, 1568].forEach((f, i) => tone(a, out, 'triangle', f, 0, t + .18 + i * .07, .25, .22));
      break;
    case 'zap':
      tone(a, out, 'sawtooth', 300, 1600, t, .16, .14);
      tone(a, out, 'sine', 1800, 900, t + .1, .18, .16);
      break;
    case 'tap': tone(a, out, 'triangle', 1100, 0, t, .035, .14); break;
    case 'roll': for (let i = 0; i < 14; i++) nz(a, out, 'bandpass', 2400 + (i % 3) * 300, t + i * (.05 + i * .006), .03, .22); break;
    case 'stop': nz(a, out, 'lowpass', 900, t, .07, .7); tone(a, out, 'square', 260, 180, t, .05, .12); break;
  }
}
