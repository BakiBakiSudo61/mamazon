import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag } from 'lucide-react';
import { api } from '../../api/client';
import { useUIStore } from '../../stores/uiStore';
import styles from './HorseRacingClosed.module.css';

/** 競馬はリニューアルのため一時休止。終わったレースの払い戻しだけは受け取れるようにしておく */
export function HorseRacingClosed() {
  const addToast = useUIStore((s) => s.addToast);
  const [claiming, setClaiming] = useState(false);
  const [done, setDone] = useState<string>();

  const claim = async () => {
    setClaiming(true);
    try {
      const res = await api.post<{ claimedAmount: number }>('/finance/gamble/horseracing/claim', {});
      const message = res.claimedAmount > 0 ? `払戻金 ¥${res.claimedAmount.toLocaleString('ja-JP')} を受け取りました` : '受け取れる払戻金はありませんでした';
      setDone(message);
      addToast({ type: res.claimedAmount > 0 ? 'success' : 'info', message });
    } catch (err) {
      addToast({ type: 'error', message: err instanceof Error ? err.message : '払戻を受け取れませんでした。時間をおいてもう一度お試しください。' });
    } finally {
      setClaiming(false);
    }
  };

  return (
    <section className={styles.box} aria-labelledby="horse-closed-title">
      <span className={styles.icon} aria-hidden="true"><Flag size={28} /></span>
      <h2 id="horse-closed-title">競馬は一時休止中です</h2>
      <p>より楽しく遊べるように作り直しています。再開までしばらくお待ちください。</p>
      <p>以前に賭けたレースの払戻金は、ここから受け取れます。</p>
      <div className={styles.actions}>
        <button type="button" onClick={claim} disabled={claiming}>{claiming ? '確認中…' : '払戻を受け取る'}</button>
        <Link to="/finance/casino">ロビーへ戻る</Link>
      </div>
      <p className={styles.status} role="status">{done}</p>
    </section>
  );
}
