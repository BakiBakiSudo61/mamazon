import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import styles from './CasinoAntiFairplayPoker.module.css';

export function PokerBlackout({ attacker, seconds }: { attacker: string; seconds: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
  }, []);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const context = canvas.current?.getContext('2d', { alpha: false });
    if (!context) return;
    const frame = context.createImageData(160, 90);
    const drawNoise = () => {
      for (let offset = 0; offset < frame.data.length; offset += 4) {
        const value = 30 + Math.random() * 142;
        frame.data[offset] = value;
        frame.data[offset + 1] = value;
        frame.data[offset + 2] = value;
        frame.data[offset + 3] = 255;
      }
      context.putImageData(frame, 0, 0);
    };
    drawNoise();
    const timer = window.setInterval(drawNoise, 90);
    return () => window.clearInterval(timer);
  }, []);

  return createPortal(
    <dialog ref={dialog} className={styles.blackout} aria-labelledby="poker-blackout-title" onCancel={(event) => event.preventDefault()}>
      <canvas ref={canvas} width={160} height={90} aria-hidden="true" className={styles.staticNoise} />
      <div className={styles.blackoutCopy}>
        <h2 id="poker-blackout-title">砂嵐</h2>
        <p>{attacker}の一撃で視界が途切れた。</p>
        <span>復帰まで {seconds} 秒</span>
      </div>
    </dialog>,
    document.body,
  );
}
