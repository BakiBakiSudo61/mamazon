export function parseFinance(value: string | null) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value || '10000');
  if (!match) return null;
  const [, sign, whole, fraction = ''] = match;
  const scale = 10n ** BigInt(fraction.length);
  const units = BigInt(sign + whole + fraction);
  return { units, scale };
}

export function formatFinance(units: bigint, scale: bigint) {
  if (scale === 1n) return units.toString();
  const positive = units < 0n ? -units : units;
  return `${units < 0n ? '-' : ''}${positive / scale}.${(positive % scale).toString().padStart(scale.toString().length - 1, '0')}`;
}
