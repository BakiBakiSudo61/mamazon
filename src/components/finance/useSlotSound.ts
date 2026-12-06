import { useEffect, useRef, useState } from 'react';

type Note = [pitch: number, start: number, length: number];
type Cue = 'spin' | 'stop' | 'reach' | 'hit' | 'big' | 'jackpot' | 'breach' | 'glitch' | 'override' | 'heartbeat' | 'crash' | 'liquidation' | 'metalSpin';

const preferenceKey = 'mamazon.slots.sound';
const tones: Record<Cue, Note[]> = {
  spin: [[196, 0, .07], [294, .06, .08]],
  stop: [[160, 0, .1], [350, .01, .04]],
  reach: [[660, 0, .09], [880, .09, .09], [660, .18, .09], [880, .27, .09], [1175, .36, .22]],
  hit: [[523, 0, .15], [659, .075, .18], [784, .15, .25]],
  big: [[392, 0, .18], [523, .08, .2], [659, .16, .24], [784, .24, .3], [1047, .35, .48]],
  breach: [[880, 0, .12], [1320, .035, .23], [740, .16, .16]],
  glitch: [[90, 0, .075], [147, .04, .055], [52, .08, .1]],
  heartbeat: [[53, 0, .13], [46, .17, .19]],
  crash: [[420, 0, .4], [220, .11, .32]],
  liquidation: [[44, 0, .52], [610, .06, .31], [790, .36, .36]],
  metalSpin: [[87, 0, .15], [123, .08, .16], [174, .16, .13]],
  override: [[55, 0, .5], [220, .02, .25], [330, .09, .3], [440, .16, .35], [659, .24, .5], [880, .33, .7]],
  jackpot: [[392, 0, .2], [523, .08, .25], [659, .16, .25], [784, .24, .3], [1047, .36, .47], [523, .49, .65], [659, .49, .58], [1319, .58, .53]],
};

function loadPreference() {
  // 初期値は ON。端末で OFF にした人だけ鳴らさない
  try { return localStorage.getItem(preferenceKey) !== 'off'; }
  catch { return true; }
}

export function useSlotSound(cyber = false) {
  const [soundOn, setSoundOn] = useState(loadPreference);
  const enabled = useRef(soundOn);
  const audio = useRef<{ ctx: AudioContext; output: GainNode } | null>(null);

  useEffect(() => () => {
    void audio.current?.ctx.close().catch(() => {});
    audio.current = null;
  }, []);

  function prepareSound() {
    if (!enabled.current || typeof AudioContext === 'undefined') return;
    if (!audio.current) {
      try {
        const ctx = new AudioContext();
        const output = ctx.createGain();
        output.gain.value = .33;
        output.connect(ctx.destination);
        audio.current = { ctx, output };
      } catch { return; }
    }
    if (audio.current.ctx.state === 'suspended') void audio.current.ctx.resume().catch(() => {});
  }

  function playSound(cue: Cue, reel = 0) {
    const graph = audio.current;
    if (!enabled.current || !graph || document.hidden) return;
    const { ctx, output } = graph;
    const now = ctx.currentTime;
    if (cue === 'glitch' || cue === 'crash') {
      const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .15), ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * .1 * (1 - i / samples.length);
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.connect(output);
      source.start();
      source.onended = () => source.disconnect();
    }
    for (const [pitch, delay, length] of tones[cue]) {
      const t = now + delay;
      const oscillator = ctx.createOscillator();
      const envelope = ctx.createGain();
      oscillator.type = cue === 'stop' || cue === 'heartbeat' ? 'sine'
        : cue === 'breach' || cue === 'override' || cue === 'crash' || cue === 'liquidation' ? 'sawtooth'
          : cue === 'glitch' || cue === 'metalSpin' || (cyber && cue === 'spin') ? 'square' : 'triangle';
      oscillator.frequency.value = pitch * (cue === 'stop' ? 1 + reel * .13 : 1);
      if (cue === 'crash') oscillator.frequency.exponentialRampToValueAtTime(pitch / 5, t + length);
      envelope.gain.setValueAtTime(.001, t);
      envelope.gain.exponentialRampToValueAtTime(.17, t + .012);
      envelope.gain.exponentialRampToValueAtTime(.001, t + length);
      oscillator.connect(envelope).connect(output);
      oscillator.start(t);
      oscillator.stop(t + length);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    }
  }

  function playBeat(beat: number, bonus: boolean) {
    const graph = audio.current;
    if (!enabled.current || !graph || document.hidden) return;
    const { ctx, output } = graph;
    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    const notes = bonus ? [110, 165, 131, 196, 110, 165, 147, 220] : [73, 110, 87, 98];
    oscillator.type = 'triangle';
    oscillator.frequency.value = notes[beat % notes.length];
    envelope.gain.setValueAtTime(.001, now);
    envelope.gain.exponentialRampToValueAtTime(bonus ? .07 : .035, now + .022);
    envelope.gain.exponentialRampToValueAtTime(.001, now + .18);
    oscillator.connect(envelope).connect(output);
    oscillator.start();
    oscillator.stop(now + .18);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }

  function toggleSound() {
    enabled.current = !enabled.current;
    setSoundOn(enabled.current);
    try { localStorage.setItem(preferenceKey, enabled.current ? 'on' : 'off'); } catch { /* Preferences are optional. */ }
    if (enabled.current) prepareSound();
    const graph = audio.current;
    if (graph) graph.output.gain.setTargetAtTime(enabled.current ? .33 : 0, graph.ctx.currentTime, .015);
  }

  return { soundOn, prepareSound, playSound, playBeat, toggleSound };
}
