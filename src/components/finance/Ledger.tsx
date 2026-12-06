import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenText, Loader } from 'lucide-react';
import { api } from '../../api/client';
import { ledgerKinds, ledgerLabel, type LedgerGroup, type LedgerReport } from '../../../shared/ledger';
import kit from './ui/kit.module.css';
import styles from './Ledger.module.css';

const hour = 3_600_000;
const ranges = [
  { hours: 24, label: '24時間' },
  { hours: 72, label: '3日' },
  { hours: 168, label: '7日' },
  { hours: 720, label: '30日' },
] as const;

const yen = (n: number) => '¥' + Math.round(n).toLocaleString('ja-JP');
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + yen(Math.abs(n));
const compact = new Intl.NumberFormat('ja-JP', { notation: 'compact', maximumFractionDigits: 1 });
const short = (n: number) => compact.format(n);
const stamp = (at: number, withDay: boolean) =>
  new Intl.DateTimeFormat('ja-JP', withDay
    ? { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { hour: 'numeric', minute: '2-digit' }).format(at);
const hourLabel = (at: number) =>
  new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', hour: 'numeric' }).format(at);

/** 区分 ・ 内容 */
const describe = (g: { kind: LedgerGroup['kind']; label: string }) => {
  const kind = ledgerKinds[g.kind].label;
  const label = ledgerLabel(g.label);
  return label && label !== kind ? `${kind} ・ ${label}` : kind;
};

interface Slot { at: number; balance: number; income: number; expense: number }

/** 記録のない時間も、直前の残高のまま埋めて1時間ごとの列にする */
function fill(report: LedgerReport, hours: number): Slot[] {
  const end = Math.floor(Date.now() / hour) * hour;
  const start = end - (hours - 1) * hour;
  const byHour = new Map(report.hours.map((h) => [h.at, h]));
  let balance = report.opening ?? report.balance;
  const slots: Slot[] = [];
  // 期間より前に記録された時間の分（start より前の hours）も残高に反映する
  for (const h of report.hours) if (h.at < start) balance = h.balance;
  for (let at = start; at <= end; at += hour) {
    const h = byHour.get(at);
    if (h) balance = h.balance;
    slots.push({ at, balance, income: h?.income ?? 0, expense: h?.expense ?? 0 });
  }
  return slots;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** 目盛り用のきりのよい値 */
function ticks(min: number, max: number, count = 4) {
  if (max === min) return [min];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(v);
  return out;
}

const padL = 52, padR = 12;

function Charts({ slots }: { slots: Slot[] }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const n = slots.length;
  const plotW = width - padL - padR;
  const x = (i: number) => padL + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const indexAt = (px: number) => Math.max(0, Math.min(n - 1, Math.round(((px - padL) / plotW) * (n - 1))));

  // 残高の推移
  const lineH = 200, lineTop = 14, lineBottom = 26;
  const balances = slots.map((s) => s.balance);
  let lo = Math.min(...balances), hi = Math.max(...balances);
  if (lo === hi) { lo -= Math.max(1, Math.abs(lo) * 0.05); hi += Math.max(1, Math.abs(hi) * 0.05); }
  const pad = (hi - lo) * 0.08;
  lo -= pad; hi += pad;
  const y = (v: number) => lineTop + (1 - (v - lo) / (hi - lo)) * (lineH - lineTop - lineBottom);
  const path = slots.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.balance).toFixed(1)}`).join('');
  const area = `${path}L${x(n - 1).toFixed(1)},${lineH - lineBottom}L${x(0).toFixed(1)},${lineH - lineBottom}Z`;

  // 1時間ごとの収入（上）と支出（下）
  const barH = 150, mid = barH / 2;
  const peak = Math.max(1, ...slots.map((s) => Math.max(s.income, s.expense)));
  const barScale = (v: number) => (v / peak) * (mid - 10);
  const slotW = plotW / n;
  const barW = Math.max(1, Math.min(14, slotW - 2));

  const labelEvery = Math.ceil(n / Math.max(2, Math.floor(plotW / 84)));
  const xLabels = slots.map((s, i) => ({ i, s })).filter(({ i }) => (n - 1 - i) % labelEvery === 0);
  const s = active === null ? null : slots[active];

  const move = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    setActive(indexAt(e.clientX - r.left));
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      setActive((a) => Math.max(0, Math.min(n - 1, (a ?? n - 1) + (e.key === 'ArrowLeft' ? -1 : 1))));
    } else if (e.key === 'Escape') setActive(null);
  };

  const tipLeft = active === null ? 0 : Math.min(Math.max(x(active), 90), width - 90);

  return (
    <div
      ref={box}
      className={styles.charts}
      tabIndex={0}
      role="group"
      aria-label="残高の推移と1時間ごとの収入・支出のグラフ。左右キーで時間を移動"
      onKeyDown={key}
      onBlur={() => setActive(null)}
    >
      <h3 className={styles.chartTitle}>残高の推移</h3>
      <svg width={width} height={lineH} className={styles.svg} aria-hidden="true">
        {ticks(lo, hi).map((t) => (
          <g key={t}>
            <line x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} className={styles.grid} />
            <text x={padL - 8} y={y(t)} className={styles.axis} textAnchor="end" dominantBaseline="middle">{short(t)}</text>
          </g>
        ))}
        <path d={area} className={styles.area} />
        <path d={path} className={styles.line} />
        {xLabels.map(({ i, s: slot }) => (
          <text key={i} x={x(i)} y={lineH - 8} className={styles.axis} textAnchor="middle">{hourLabel(slot.at)}</text>
        ))}
        {active !== null && (
          <>
            <line x1={x(active)} x2={x(active)} y1={lineTop} y2={lineH - lineBottom} className={styles.cross} />
            <circle cx={x(active)} cy={y(slots[active].balance)} r={5} className={styles.dot} />
          </>
        )}
        <rect x={padL} y={0} width={plotW} height={lineH} fill="transparent" onPointerMove={move} onPointerLeave={() => setActive(null)} />
      </svg>

      <h3 className={styles.chartTitle}>
        1時間ごとの収入と支出
        <span className={styles.legend}>
          <span><i className={styles.swIncome} />収入</span>
          <span><i className={styles.swExpense} />支出</span>
        </span>
      </h3>
      <svg width={width} height={barH} className={styles.svg} aria-hidden="true">
        <text x={padL - 8} y={10} className={styles.axis} textAnchor="end" dominantBaseline="middle">+{short(peak)}</text>
        <text x={padL - 8} y={barH - 10} className={styles.axis} textAnchor="end" dominantBaseline="middle">−{short(peak)}</text>
        {slots.map((slot, i) => {
          const up = barScale(slot.income), down = barScale(slot.expense);
          const dim = active !== null && active !== i;
          return (
            <g key={slot.at} opacity={dim ? 0.45 : 1}>
              {up > 0 && <rect x={x(i) - barW / 2} y={mid - 1 - Math.max(1, up)} width={barW} height={Math.max(1, up)} rx={Math.min(2, barW / 2)} className={styles.income} />}
              {down > 0 && <rect x={x(i) - barW / 2} y={mid + 1} width={barW} height={Math.max(1, down)} rx={Math.min(2, barW / 2)} className={styles.expense} />}
            </g>
          );
        })}
        <line x1={padL} x2={width - padR} y1={mid} y2={mid} className={styles.zero} />
        <rect x={padL} y={0} width={plotW} height={barH} fill="transparent" onPointerMove={move} onPointerLeave={() => setActive(null)} />
      </svg>

      {s && (
        <div className={styles.tip} style={{ left: tipLeft }} role="status">
          <b>{hourLabel(s.at)}台</b>
          <span>残高 <b>{yen(s.balance)}</b></span>
          <span><i className={styles.swIncome} />収入 {yen(s.income)}</span>
          <span><i className={styles.swExpense} />支出 {yen(s.expense)}</span>
        </div>
      )}
    </div>
  );
}

function Breakdown({ title, groups, pick, total }: { title: string; groups: LedgerGroup[]; pick: 'income' | 'expense'; total: number }) {
  const rows = groups.filter((g) => g[pick] > 0).sort((a, b) => b[pick] - a[pick]);
  return (
    <section className={styles.breakdown}>
      <h3 className={styles.chartTitle}>{title}<span className={styles.total}>{yen(total)}</span></h3>
      {rows.length === 0 ? (
        <p className={styles.empty}>この期間はありません</p>
      ) : (
        <ul>
          {rows.map((g) => (
            <li key={g.kind + g.label}>
              <div className={styles.rowHead}>
                <span className={styles.rowName}>{describe(g)}</span>
                <span className={styles.rowValue}>{yen(g[pick])}</span>
              </div>
              <div className={styles.meter}><i className={pick === 'income' ? styles.income : styles.expense} style={{ width: `${(g[pick] / Math.max(1, total)) * 100}%` }} /></div>
              <small className={styles.rowMeta}>
                {g.count.toLocaleString()}回
                {pick === 'income' && g.tax > 0 && <> ・ 税金 {yen(g.tax)} 差し引き後</>}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** ファイナンス残高の家計簿：推移のグラフ、収入・支出の内訳、明細 */
export function Ledger({ balance }: { balance: number }) {
  const [hours, setHours] = useState<number>(72);
  const [report, setReport] = useState<LedgerReport | null>(null);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);

  useEffect(() => {
    let live = true;
    api.get<LedgerReport>(`/finance/ledger?hours=${hours}`)
      .then((r) => { if (live) { setReport(r); setError(false); } })
      .catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [hours, balance]);

  const slots = useMemo(() => (report ? fill(report, hours) : []), [report, hours]);
  const income = report?.groups.reduce((a, g) => a + g.income, 0) ?? 0;
  const expense = report?.groups.reduce((a, g) => a + g.expense, 0) ?? 0;
  const tax = report?.groups.reduce((a, g) => a + g.tax, 0) ?? 0;
  const entries = report ? (more ? report.entries : report.entries.slice(0, 30)) : [];
  const multiDay = hours > 24;

  return (
    <section className={`${kit.panel} ${styles.ledger}`} aria-labelledby="ledger-title">
      <div className={styles.head}>
        <h2 id="ledger-title" className={styles.title}><BookOpenText size={18} aria-hidden="true" />お金の流れ（家計簿）</h2>
        <div className={kit.segmented} role="group" aria-label="表示する期間">
          {ranges.map((r) => (
            <button
              key={r.hours}
              type="button"
              aria-pressed={hours === r.hours}
              className={`${kit.segment} ${hours === r.hours ? kit.segmentActive : ''}`}
              onClick={() => setHours(r.hours)}
            >{r.label}</button>
          ))}
        </div>
      </div>

      {error && !report && <p className={styles.empty}>家計簿を読み込めませんでした。時間をおいて開き直してください。</p>}
      {!report && !error && <p className={styles.empty}><Loader size={16} className={kit.spinner} /> 読み込み中…</p>}

      {report && (
        <>
          <dl className={styles.summary}>
            <div><dt>収入</dt><dd className={styles.plus}>{yen(income)}</dd></div>
            <div><dt>支出</dt><dd className={styles.minus}>{yen(expense)}</dd></div>
            <div><dt>差し引き</dt><dd>{signed(income - expense)}</dd></div>
            <div><dt>勝ちから引かれた税金</dt><dd>{yen(tax)}</dd></div>
          </dl>

          <Charts slots={slots} />

          <div className={styles.breakdowns}>
            <Breakdown title="収入の内訳" groups={report.groups} pick="income" total={income} />
            <Breakdown title="支出の内訳" groups={report.groups} pick="expense" total={expense} />
          </div>

          <section>
            <h3 className={styles.chartTitle}>明細<span className={styles.total}>新しい順</span></h3>
            {entries.length === 0 ? (
              <p className={styles.empty}>この期間に残高は動いていません。カジノやマイニングで動くとここに記録されます。</p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr><th scope="col">日時</th><th scope="col">内容</th><th scope="col">金額</th><th scope="col">残高</th></tr>
                </thead>
                <tbody>
                  {entries.map((e, i) => (
                    <tr key={e.at + ':' + i}>
                      <td className={styles.when}>{stamp(e.at, multiDay)}</td>
                      <td>
                        <span className={styles.kind} data-kind={e.kind}>{ledgerKinds[e.kind].label}</span>
                        <span className={styles.what}>{ledgerLabel(e.label)}</span>
                        {e.tax > 0 && <small className={styles.taxNote}>税金 {yen(e.tax)} 差し引き済み</small>}
                      </td>
                      <td className={e.delta >= 0 ? styles.plus : styles.minus}>{signed(e.delta)}</td>
                      <td className={styles.after}>{yen(e.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!more && report.entries.length > 30 && (
              <button type="button" className={`${kit.ghost} ${styles.more}`} onClick={() => setMore(true)}>
                さらに {report.entries.length - 30} 件を表示
              </button>
            )}
          </section>

          <details className={styles.hourTable}>
            <summary>1時間ごとの数値を表で見る</summary>
            <table className={styles.table}>
              <thead><tr><th scope="col">時間</th><th scope="col">収入</th><th scope="col">支出</th><th scope="col">残高</th></tr></thead>
              <tbody>
                {[...slots].reverse().filter((s) => s.income || s.expense).map((s) => (
                  <tr key={s.at}><td>{hourLabel(s.at)}台</td><td>{yen(s.income)}</td><td>{yen(s.expense)}</td><td>{yen(s.balance)}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
