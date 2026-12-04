// ─── 累進課税 ─────────────────────────────────────────────────────────────────
const TAX_BRACKETS = [
  { limit: 1_000_000,       rate: 0.00 },
  { limit: 10_000_000,      rate: 0.10 },
  { limit: 100_000_000,     rate: 0.20 },
  { limit: 10_000_000_000,  rate: 0.35 },
  { limit: Infinity,        rate: 0.50 },
];

export function applyProgressiveTax(profit: number): { afterTax: number; taxAmount: number } {
  if (profit <= 0) return { afterTax: profit, taxAmount: 0 };
  let tax = 0;
  let prev = 0;
  for (const bracket of TAX_BRACKETS) {
    const taxable = Math.min(profit - prev, bracket.limit - prev);
    if (taxable <= 0) break;
    tax += Math.floor(taxable * bracket.rate);
    prev = Math.min(profit, bracket.limit);
    if (prev >= profit) break;
  }
  return { afterTax: profit - tax, taxAmount: tax };
}
