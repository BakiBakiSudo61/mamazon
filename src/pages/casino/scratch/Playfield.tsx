import type { ReactNode } from 'react';
import type { CardId } from '../../../../shared/scratch/catalog';

const medals: Record<string, [string, string]> = {
  '♣': ['clover', 'クローバー'],
  '★': ['star', '星'],
  '♦': ['diamond', 'ダイヤ'],
};

export function Playfield({
  id,
  face,
  children,
}: {
  id: CardId;
  face: string[];
  children?: ReactNode;
}) {
  return (
    <div
      className="scratch-panel"
      data-card={id}
      style={{
        backgroundImage: `linear-gradient(#081a20ad, #10241ddd), url(/scratch/playfields/${id}.webp)`,
      }}
    >
      <div className="scratch-imprints" aria-hidden={children ? true : undefined}>
        {face.map((value, index) => {
          const medal = id === 'lucky' && medals[value];
          return medal ? (
            <img
              className="scratch-medal"
              key={index}
              src={'/scratch/playfields/' + medal[0] + '.webp'}
              alt={medal[1]}
            />
          ) : (
            <b key={index}>{value}</b>
          );
        })}
      </div>
      {children}
    </div>
  );
}
