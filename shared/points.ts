/** 金額に応じた段階逓減ポイント（ショップ・ワーカー共通）
 * 〜10,000円: 1.0% / 〜100,000円: 0.5% / 〜1,000,000円: 0.3% / それ以上: 0.1%
 */
const TIERS: Array<{ upto: bigint; rate: bigint }> = [
  { upto: 10_000n, rate: 100n },
  { upto: 100_000n, rate: 50n },
  { upto: 1_000_000n, rate: 30n },
];
const DENOM = 10_000n;

export function calcTieredPoints(total: bigint): bigint {
  let points = 0n;
  let prev = 0n;
  for (const tier of TIERS) {
    if (total <= prev) break;
    const slice = total < tier.upto ? total - prev : tier.upto - prev;
    points += slice * tier.rate / DENOM;
    prev = tier.upto;
  }
  if (total > 1_000_000n) points += (total - 1_000_000n) * 10n / DENOM;
  return points;
}

/** 価格の文字列（数字以外は無視）から獲得ポイントを求める */
export function pointsForPrice(price: string | number | bigint): bigint {
  try { return calcTieredPoints(BigInt(String(price).replace(/[^0-9]/g, '') || '0')); }
  catch { return 0n; }
}
