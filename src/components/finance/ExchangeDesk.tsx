import { useEffect, useState } from 'react';
import { ArrowDown, CheckCircle2, AlertCircle, Coins, Loader } from 'lucide-react';
import { api } from '../../api/client';
import { scratchApi } from '../../api/scratch';
import { useAuthStore } from '../../stores/authStore';
import { cyberCreditRate, type CyberAction, type CyberReceipt, type CyberWallet } from '../../../shared/cyberSlot';
import { financeRate } from '../../../shared/scratch/catalog';
import kit from './ui/kit.module.css';
import styles from '../../pages/FinancePage.module.css';

const cyberPath = '/finance/gamble/slots/cyber-override';

type Currency = 'cyber' | 'scratch';
type Direction = 'buy' | 'sell';
type Notice = { kind: 'ok' | 'err'; text: string } | null;

/** 換金所で扱う通貨。rate は1単位あたりの円 */
const currencies: Record<Currency, { label: string; unit: string; rate: bigint }> = {
  cyber: { label: 'CYBER OVERRIDE', unit: 'クレジット', rate: cyberCreditRate },
  scratch: { label: 'スクラッチ工房', unit: 'G', rate: BigInt(financeRate) },
};

const fmt = (n: bigint) => n.toLocaleString('ja-JP');

/** 各ゲームの手持ち（読めなかった通貨は null） */
async function fetchHeld(): Promise<Record<Currency, bigint | null>> {
  const [cyber, scratch] = await Promise.allSettled([
    api.get<CyberWallet>(cyberPath),
    scratchApi.get(),
  ]);
  return {
    cyber: cyber.status === 'fulfilled' ? BigInt(cyber.value.credits) : null,
    scratch: scratch.status === 'fulfilled' ? BigInt(scratch.value.game.money) : null,
  };
}

/**
 * ゲーム用の通貨とファイナンス残高を行き来させる換金所。
 * 交換（円→通貨）と換金（通貨→円）は同じレートで、通貨は整数だけなので端数は出ない。
 */
export function ExchangeDesk({ finance }: { finance: number }) {
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const [currency, setCurrency] = useState<Currency>('scratch');
  const [direction, setDirection] = useState<Direction>('buy');
  const [amount, setAmount] = useState('');
  const [held, setHeld] = useState<Record<Currency, bigint | null>>({ cyber: null, scratch: null });
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchHeld().then((value) => { if (!cancelled) setHeld(value); });
    return () => { cancelled = true; };
  }, []);

  const { label, unit, rate } = currencies[currency];
  const owned = held[currency];
  const affordable = BigInt(Math.max(0, Math.floor(finance))) / rate;
  const limit = direction === 'buy' ? affordable : owned ?? 0n;
  const quantity = /^[1-9]\d{0,15}$/.test(amount) ? BigInt(amount) : 0n;
  const yen = quantity * rate;
  const invalid = quantity <= 0n || quantity > limit || owned === null;

  async function submit() {
    if (invalid) return;
    setLoading(true);
    setNotice(null);
    try {
      if (currency === 'cyber') {
        const action: CyberAction & { id: string } = {
          id: crypto.randomUUID(), kind: direction === 'buy' ? 'deposit' : 'withdraw', amount: quantity.toString(),
        };
        await api.post<CyberReceipt>(cyberPath, action);
      } else {
        const account = await scratchApi.get();
        await scratchApi.act(account.revision, { type: direction === 'buy' ? 'charge' : 'cashout', gold: Number(quantity) });
      }
      setNotice({
        kind: 'ok',
        text: direction === 'buy'
          ? `¥${fmt(yen)} を ${fmt(quantity)} ${unit} に交換しました`
          : `${fmt(quantity)} ${unit} を ¥${fmt(yen)} に換金しました`,
      });
      setAmount('');
      const [, value] = await Promise.all([fetchMe(), fetchHeld()]);
      setHeld(value);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : '交換できませんでした' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className={`${kit.panel} ${styles.card}`}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}><Coins size={18} aria-hidden="true" />換金所</h2>
        <span className={styles.badge}>1{unit} = ¥{fmt(rate)}</span>
      </div>
      <div className={kit.segmented} role="group" aria-label="通貨">
        {(Object.keys(currencies) as Currency[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={currency === key}
            className={`${kit.segment} ${currency === key ? kit.segmentActive : ''}`}
            onClick={() => { setCurrency(key); setAmount(''); setNotice(null); }}
          >{currencies[key].label}</button>
        ))}
      </div>
      <div className={kit.segmented} role="group" aria-label="交換の向き">
        <button
          type="button"
          aria-pressed={direction === 'buy'}
          className={`${kit.segment} ${direction === 'buy' ? kit.segmentActive : ''}`}
          onClick={() => { setDirection('buy'); setAmount(''); }}
        >交換（円→{unit}）</button>
        <button
          type="button"
          aria-pressed={direction === 'sell'}
          className={`${kit.segment} ${direction === 'sell' ? kit.segmentActive : ''}`}
          onClick={() => { setDirection('sell'); setAmount(''); }}
        >換金（{unit}→円）</button>
      </div>

      <div className={styles.flow}>
        <div className={styles.flowRow}>
          <div className={styles.flowText}>
            <span className={styles.flowLabel}>移動元</span>
            <span>{direction === 'buy' ? 'ファイナンス' : `${label}の${unit}`}</span>
          </div>
          <span className={styles.flowBal}>
            {direction === 'buy' ? `¥${fmt(BigInt(Math.floor(finance)))}` : owned === null ? '—' : `${fmt(owned)} ${unit}`}
          </span>
        </div>
        <div className={styles.flowArrow}><ArrowDown size={14} /></div>
        <div className={styles.flowRow}>
          <div className={styles.flowText}>
            <span className={styles.flowLabel}>移動先</span>
            <span>{direction === 'buy' ? `${label}の${unit}` : 'ファイナンス'}</span>
          </div>
          <span className={styles.flowBal}>
            {direction === 'buy' ? (owned === null ? '—' : `${fmt(owned)} ${unit}`) : `¥${fmt(BigInt(Math.floor(finance)))}`}
          </span>
        </div>
      </div>

      <label className={styles.amountLabel} htmlFor="exchange-amount">{direction === 'buy' ? '受け取る' : '換金する'}{unit}の数</label>
      <div className={`${styles.amountField} ${quantity > limit ? styles.amountWarn : ''}`}>
        <input
          type="text"
          inputMode="numeric"
          placeholder="0"
          value={amount ? Number(amount).toLocaleString('ja-JP') : ''}
          onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, '').slice(0, 16))}
          className={styles.amountInput}
          id="exchange-amount"
          aria-invalid={quantity > limit || undefined}
          aria-describedby={quantity > 0n ? 'exchange-preview' : undefined}
        />
        <span className={styles.amountYen}>{unit}</span>
      </div>
      <div className={styles.quick}>
        {[25n, 50n, 75n, 100n].map((p) => (
          <button key={String(p)} type="button" className={styles.quickBtn} disabled={(limit * p) / 100n < 1n}
            onClick={() => setAmount(((limit * p) / 100n).toString())}>
            {p === 100n ? '全部' : `${p}%`}
          </button>
        ))}
      </div>

      {quantity > 0n && (
        <p id="exchange-preview" className={`${styles.preview} ${quantity > limit ? styles.previewWarn : ''}`}>
          {quantity > limit
            ? direction === 'buy' ? 'ファイナンス残高が不足しています' : `${unit}が不足しています`
            : direction === 'buy'
              ? <>¥{fmt(yen)} を払って <b>{fmt(quantity)} {unit}</b> を受け取ります</>
              : <>{fmt(quantity)} {unit} を <b>¥{fmt(yen)}</b> に換金します</>}
        </p>
      )}

      <button type="button" className={`${kit.primary} ${kit.block}`} onClick={submit} disabled={loading || invalid}>
        {loading ? <Loader size={18} className={kit.spinner} /> : direction === 'buy' ? '交換する' : '換金する'}
      </button>
      {owned === null && <p className={styles.preview}>{label}の残高を読み込めませんでした。</p>}

      {notice && (
        <p role="status" className={`${styles.notice} ${notice.kind === 'ok' ? styles.noticeOk : styles.noticeErr}`}>
          {notice.kind === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          {notice.text}
        </p>
      )}
    </section>
  );
}
