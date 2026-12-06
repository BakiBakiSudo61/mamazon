import { Volume2, VolumeX } from 'lucide-react';
import { useCasinoSound } from '../fx/casinoFx';

/** 効果音の ON/OFF。設定は端末に保存され、カジノ全体で共通 */
export function SoundToggle({ className }: { className?: string }) {
  const [on, toggle] = useCasinoSound();
  return (
    <button type="button" className={className} aria-pressed={on} onClick={toggle}>
      {on ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
      効果音 {on ? 'ON' : 'OFF'}
    </button>
  );
}
