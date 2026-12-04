import { useState } from 'react';
import { parseFinance } from '../../../../shared/financeAmount';
import { financeRate } from '../../../../shared/scratch/catalog';
import type { ScratchAction } from '../../../../shared/scratch/actions';

const fmt = (n: number | bigint) => n.toLocaleString('ja-JP');

/**
 * ファイナンスと G のやり取り。1G = financeRate 円で、交換（円→G）と換金（G→円）は同じレート。
 * G は整数だけなので、行き来しても端数は出ない。
 */
export function Exchange({
  gold,
  finance,
  busy,
  send,
}: {
  gold: number;
  finance: string;
  busy: boolean;
  send: (action: ScratchAction) => void;
}) {
  const [mode, setMode] = useState<'charge' | 'cashout'>('charge');
  const [amount, setAmount] = useState('1');
  const balance = parseFinance(finance);
  // ファイナンスから交換できる最大G（円の整数部 ÷ レート）
  const affordable = balance && balance.units > 0n
    ? balance.units / balance.scale / BigInt(financeRate)
    : 0n;
  const limit = mode === 'charge' ? affordable : BigInt(gold);
  const value = /^[1-9]\d{0,15}$/.test(amount) ? BigInt(amount) : 0n;
  const ok = value > 0n && value <= limit && value <= BigInt(Number.MAX_SAFE_INTEGER);
  const yen = value * BigInt(financeRate);
  return (
    <details className="scratch-charge">
      <summary>ファイナンスと交換・換金 <small>1G = {fmt(financeRate)}円</small></summary>
      <div className="charge-modes" role="group" aria-label="交換の向き">
        <button type="button" aria-pressed={mode === 'charge'} onClick={() => setMode('charge')}>
          円 → G（交換）
        </button>
        <button type="button" aria-pressed={mode === 'cashout'} onClick={() => setMode('cashout')}>
          G → 円（換金）
        </button>
      </div>
      <p>
        ファイナンス残高 {balance ? fmt(balance.units / balance.scale) : finance} 円 · 所持 {fmt(gold)} G
      </p>
      <div className="charge-row">
        <label>
          {mode === 'charge' ? '受け取るG' : '換金するG'}{' '}
          <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.trim())} />
        </label>
        <button type="button" className="charge-max" disabled={limit < 1n} onClick={() => setAmount(limit.toString())}>
          最大（{fmt(limit)} G）
        </button>
        <button
          type="button"
          className="charge-go"
          disabled={busy || !ok}
          onClick={() => send({ type: mode, gold: Number(value) })}
        >
          {mode === 'charge'
            ? `${fmt(yen)} 円を ${fmt(value)} G に交換`
            : `${fmt(value)} G を ${fmt(yen)} 円に換金`}
        </button>
      </div>
      {value > limit && (
        <small className="charge-note">
          {mode === 'charge' ? 'ファイナンス残高が足りません。' : '所持Gが足りません。'}
        </small>
      )}
    </details>
  );
}
