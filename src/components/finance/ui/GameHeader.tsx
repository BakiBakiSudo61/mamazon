import type { LucideIcon } from 'lucide-react';
import kit from './kit.module.css';

export function GameHeader({ icon: Icon, title, desc }: { icon: LucideIcon; title: string; desc?: string }) {
  return (
    <div className={kit.gameHead}>
      <div className={kit.gameIcon}><Icon size={25} strokeWidth={1.65} aria-hidden="true" /></div>
      <div>
        <h2 className={kit.gameTitle}>{title}</h2>
        {desc && <p className={kit.gameDesc}>{desc}</p>}
      </div>
    </div>
  );
}
