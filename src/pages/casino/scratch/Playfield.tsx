import type { ReactNode, Ref } from 'react';
import type { CardId } from '../../../../shared/scratch/catalog';
import { Face } from './Face';

/**
 * 銀箔を削る窓。中にカードごとの盤面（Face）を印刷し、削っている間は children に銀箔を重ねる。
 * overlay を渡したとき（扉やシリンダーを選ぶ場面）は盤面の代わりにそれを表示する。
 */
export function Playfield({
  id,
  face,
  settled = false,
  overlay,
  children,
  panelRef,
}: {
  id: CardId;
  face: string[];
  settled?: boolean;
  overlay?: ReactNode;
  children?: ReactNode;
  panelRef?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={panelRef}
      className="scratch-panel"
      data-card={id}
      style={{ backgroundImage: `url(/scratch/playfields/${id}.webp)` }}
    >
      <div className="scratch-imprints" aria-hidden={children ? true : undefined}>
        {overlay ?? <Face id={id} face={face} settled={settled} />}
      </div>
      {children}
    </div>
  );
}
