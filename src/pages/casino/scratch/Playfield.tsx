import type { CSSProperties, ReactNode, Ref } from 'react';
import type { CardId } from '../../../../shared/scratch/catalog';
import { Face } from './Face';
import { frameFile, frameOf } from './frames';

/** 縦長・正方形の額縁が縦に伸びすぎないよう、表示する高さの上限（px） */
const maxHeight = 430;

/**
 * カードごとの額縁と、その窓。窓の中に盤面（Face）を印刷し、削っている間は children で銀箔を重ねる。
 * overlay を渡したとき（扉やシリンダーを選ぶ場面）は盤面の代わりにそれを表示する。
 * preview のときは、まだ買っていない券として窓に銀箔の見本を出す。
 */
export function Playfield({
  id,
  face = [],
  settled = false,
  preview = false,
  overlay,
  children,
  panelRef,
}: {
  id: CardId;
  face?: string[];
  settled?: boolean;
  preview?: boolean;
  overlay?: ReactNode;
  children?: ReactNode;
  panelRef?: Ref<HTMLDivElement>;
}) {
  const frame = frameOf(id);
  const [left, top, right, bottom] = frame.box;
  const scale = frame.scale ?? 1;
  const style = {
    aspectRatio: `${frame.w} / ${frame.h}`,
    width: `min(${scale * 100}%, ${Math.round((maxHeight * frame.w) / frame.h)}px, calc(100vw - 24px))`,
    backgroundImage: `url(/scratch/frames/${frameFile(id)}.webp)`,
  } as CSSProperties;
  return (
    <div ref={panelRef} className="scratch-panel" data-card={id} style={style}>
      <div
        className="scratch-window"
        data-shape={frame.shape}
        data-foil={frame.foil}
        style={{ left: `${left}%`, top: `${top}%`, right: `${100 - right}%`, bottom: `${100 - bottom}%` }}
      >
        {preview ? (
          <div className="scratch-foil-static" aria-hidden="true"><span>ここを削る</span></div>
        ) : (
          <div className="scratch-imprints" aria-hidden={children ? true : undefined}>
            {overlay ?? <Face id={id} face={face} settled={settled} />}
          </div>
        )}
        {children}
      </div>
      <div className="scratch-fx" data-fx={frame.fx} aria-hidden="true" style={{ '--fx': frame.tint } as CSSProperties} />
    </div>
  );
}
