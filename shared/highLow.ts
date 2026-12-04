/** ハイ&ローの配当。同じ数字はハズレ。どのカード・どちら向きでも還元率は95%以下になる。 */
export const highLowReturn = 0.95;

export type HighLowGuess = 'high' | 'low';

export function highLowChance(card: number, guess: HighLowGuess) {
  return (guess === 'high' ? 13 - card : card - 1) / 13;
}

/** 当たったときの払い戻し倍率（賭け金込み）。小数第2位で切り捨て、当たりのない向きは0。 */
export function highLowOdds(card: number, guess: HighLowGuess) {
  const chance = highLowChance(card, guess);
  return chance > 0 ? Math.floor(highLowReturn / chance * 100) / 100 : 0;
}

export const isHighLowCard = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 13;
