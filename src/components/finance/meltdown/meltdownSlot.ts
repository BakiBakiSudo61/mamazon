export * from '../../../../shared/meltdownSlot';

export const yen = (value: bigint) => `${value < 0n ? '−' : ''}${(value < 0n ? -value : value).toLocaleString('ja-JP')} pt`;

/** 破産証明書用に、このタブで遊び始めてからの記録だけを残す */
export interface MeltdownStats {
  startedAt: number | null;
  endedAt: number | null;
  initial: bigint;
  lost: bigint;
  peak: bigint;
}

export const freshStats = (): MeltdownStats => ({ startedAt: null, endedAt: null, initial: 0n, lost: 0n, peak: 0n });

export function loadStats(key: string): MeltdownStats {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    const time = (value: unknown) => value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
    const amount = (value: unknown): value is string => typeof value === 'string' && /^\d+$/.test(value);
    if (data && time(data.startedAt) && time(data.endedAt) && amount(data.initial) && amount(data.lost) && amount(data.peak)) {
      return { startedAt: data.startedAt, endedAt: data.endedAt, initial: BigInt(data.initial), lost: BigInt(data.lost), peak: BigInt(data.peak) };
    }
  } catch { /* Play remains available without browser storage. */ }
  return freshStats();
}

export function saveStats(key: string, stats: MeltdownStats) {
  try {
    sessionStorage.setItem(key, JSON.stringify({
      ...stats, initial: stats.initial.toString(), lost: stats.lost.toString(), peak: stats.peak.toString(),
    }));
  } catch { /* Play remains available without browser storage. */ }
}
