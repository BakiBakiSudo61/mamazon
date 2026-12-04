import { Link } from 'react-router-dom';
import { useScratchAccount } from '../../pages/casino/scratch/useScratchAccount';

export function MachineExchange({ lane }: { lane: number }) {
  const { account, error, busy, send, reload } = useScratchAccount();
  return (
    <section aria-label="自動機のチケット交換">
      <h2>{lane + 1}号機の引換</h2>
      {error && (
        <p role="alert">
          {error} <button onClick={reload}>再確認</button>
        </p>
      )}
      {!account ? (
        <p>チケットを確認中…</p>
      ) : account.owned[lane] ? (
        <p role="status">取得済みです。工房の「自動機」から使えます。</p>
      ) : account.vouchers[lane] ? (
        <button
          disabled={busy}
          onClick={() => void send({ type: 'redeem', lane })}
        >
          {lane + 1}号機のチケット1枚で引き換える
        </button>
      ) : (
        <p>
          スクラッチ工房の「強化」で、この号機の購入チケットを取得してください。
        </p>
      )}
      <Link to="/finance/casino/scratch">スクラッチ工房へ ↗</Link>
    </section>
  );
}
