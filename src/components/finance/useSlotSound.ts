import { useEffect, useRef, useState } from 'react';

type Note = [pitch: number, start: number, length: number];
type Cue = 'spin' | 'stop' | 'reach' | 'hit' | 'big' | 'jackpot';

const preferenceKey = 'mamazon.slots.sound';
const tones: Record<Cue, Note[]> = {
  spin: [[196, 0, .07], [294, .06, .08]],
  stop: [[160, 0, .1], [350, .01, .04]],
  reach: [[660, 0, .09], [880, .09, .09], [660, .18, .09], [880, .27, .09], [1175, .36, .22]],
  hit: [[523, 0, .15], [659, .075, .18], [784, .15, .25]],
  big: [[392, 0, .18], [523, .08, .2], [659, .16, .24], [784, .24, .3], [1047, .35, .48]],
  jackpot: [[392, 0, .2], [523, .08, .25], [659, .16, .25], [784, .24, .3], [1047, .36, .47], [523, .49, .65], [659, .49, .58], [1319, .58, .53]],
};

function loadPreference() {
  try { return localStorage.getItem(preferenceKey) === 'on'; }
  catch { return false; }
}

export function useSlotSound() {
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
    for (const [pitch, delay, length] of tones[cue]) {
      const t = now + delay;
      const oscillator = ctx.createOscillator();
      const envelope = ctx.createGain();
      oscillator.type = cue === 'stop' ? 'sine' : 'triangle';
      oscillator.frequency.value = pitch * (cue === 'stop' ? 1 + reel * .13 : 1);
      envelope.gain.setValueAtTime(.001, t);
      envelope.gain.exponentialRampToValueAtTime(.17, t + .012);
      envelope.gain.exponentialRampToValueAtTime(.001, t + length);
      oscillator.connect(envelope).connect(output);
      oscillator.start(t);
      oscillator.stop(t + length);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    }
  }

  function toggleSound() {
    enabled.current = !enabled.current;
    setSoundOn(enabled.current);
    try { localStorage.setItem(preferenceKey, enabled.current ? 'on' : 'off'); } catch { /* Preferences are optional. */ }
    if (enabled.current) prepareSound();
    const graph = audio.current;
    if (graph) graph.output.gain.setTargetAtTime(enabled.current ? .33 : 0, graph.ctx.currentTime, .015);
  }

  return { soundOn, prepareSound, playSound, toggleSound };
}
