import { useState } from 'react';
import { cyberCreditRate, type CyberAction, type CyberWallet } from '../../../../shared/cyberSlot';
import styles from './CyberOverride.module.css';

export function CyberExchange({ wallet, busy, error, onExchange, onRefresh }: {
  wallet: CyberWallet | null;
  busy: boolean;
  error: string;
  onExchange: (action: CyberAction) => Promise<void>;
  onRefresh: () => void;
}) {
  const [input, setInput] = useState('1');
  const amount = /^[1-9]\d{0,17}$/.test(input) ? BigInt(input) : 0n;
  const points = amount * cyberCreditRate;
  const format = (value: string | bigint) => BigInt(value).toLocaleString('ja-JP');
  const canDeposit = !!wallet && amount > 0n && BigInt(wallet.financeBalance) >= points;
  const canWithdraw = !!wallet && amount > 0n && BigInt(wallet.credits) >= amount;

  return (
    <section className={styles.exchange} aria-label="クレジット交換">
      <div className={styles.exchangeHeading}>
        <h3>クレジット交換</h3>
        {wallet && <button type="button" disabled={busy} onClick={onRefresh}>残高を更新</button>}
      </div>
      <p className={styles.note}>1クレジット = {format(cyberCreditRate)} pt（チャージ・払戻ともに同レート）</p>
      {wallet ? (
        <>
          <dl>
            <div><dt>ファイナンス残高</dt><dd>{format(wallet.financeBalance)} pt</dd></div>
            <div><dt>交換用クレジット</dt><dd>{format(wallet.credits)}</dd></div>
          </dl>
          <label>
            交換するクレジット数
            <input type="text" inputMode="numeric" value={input} maxLength={18}
              onChange={(event) => setInput(event.target.value)} disabled={busy} />
          </label>
          <p className={styles.note}>交換額 <strong>{format(points)} pt</strong></p>
          <div className={styles.exchangeActions}>
            <button type="button" disabled={busy || !canDeposit}
              onClick={() => void onExchange({ kind: 'deposit', amount: input })}>チャージ</button>
            <button type="button" disabled={busy || !canWithdraw}
              onClick={() => void onExchange({ kind: 'withdraw', amount: input })}>残高へ戻す</button>
          </div>
        </>
      ) : error ? (
        <button type="button" disabled={busy} onClick={onRefresh}>残高を再取得</button>
      ) : <p className={styles.note}>残高を読み込み中…</p>}
    </section>
  );
}
