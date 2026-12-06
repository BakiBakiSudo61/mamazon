import type { LucideIcon } from 'lucide-react';
import { SoundToggle } from './SoundToggle';
import kit from './kit.module.css';

export function GameHeader({ icon: Icon, title, desc, sound }: { icon: LucideIcon; title: string; desc?: string; sound?: boolean }) {
  return (
    <div className={kit.gameHead}>
      <div className={kit.gameIcon}><Icon size={25} strokeWidth={1.65} aria-hidden="true" /></div>
      <div className={kit.gameHeadText}>
        <h2 className={kit.gameTitle}>{title}</h2>
        {desc && <p className={kit.gameDesc}>{desc}</p>}
      </div>
      {sound && <SoundToggle className={kit.soundToggle} />}
    </div>
  );
}
