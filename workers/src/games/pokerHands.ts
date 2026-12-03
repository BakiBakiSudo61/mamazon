import type { PokerCard, PokerSuit } from '../../../shared/antiFairplayPoker';
import { randomIndex } from '../durable-objects/casinoRoomStorage';

const suits: PokerSuit[] = ['♠', '♥', '♦', '♣'];
const normalCards = suits.flatMap((suit) =>
  Array.from({ length: 13 }, (_, index) => ({ suit, rank: index + 2 })),
);
const rankValues = Array.from({ length: 13 }, (_, index) => index + 2);

export function pokerDeck(): PokerCard[] {
  const deck: PokerCard[] = normalCards.map((card, index) => ({ ...card, id: index + 1 }));
  deck.push({ id: 53, rank: 0, suit: '★', joker: true }, { id: 54, rank: 0, suit: '★', joker: true });
  for (let index = deck.length - 1; index > 0; index--) {
    const swap = randomIndex(index + 1);
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  return deck;
}

type HandCard = Pick<PokerCard, 'rank' | 'suit'>;
interface Evaluation { rank: number; score: number }

function result(rank: number, values: number[]): Evaluation {
  let score = rank;
  for (let index = 0; index < 5; index++) score = score * 15 + (values[index] ?? 0);
  return { rank, score };
}

function evaluatePlain(cards: HandCard[]): Evaluation {
  const ranks = cards.map((card) => card.rank).sort((a, b) => b - a);
  const counts = new Map<number, number>();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) ?? 0) + 1);
  const groups = [...counts.entries()].sort(([aRank, aCount], [bRank, bCount]) => bCount - aCount || bRank - aRank);
  const groupedRanks = groups.map(([rank]) => rank);
  const flush = cards.every((card) => card.suit === cards[0].suit);
  const straightHigh = groups.length === 5
    ? ranks[0] - ranks[4] === 4 ? ranks[0] : ranks.join(',') === '14,5,4,3,2' ? 5 : 0
    : 0;

  if (groups[0][1] === 5) return result(10, groupedRanks);
  if (straightHigh && flush) return result(straightHigh === 14 ? 9 : 8, [straightHigh]);
  if (groups[0][1] === 4) return result(7, groupedRanks);
  if (groups[0][1] === 3 && groups[1][1] === 2) return result(6, groupedRanks);
  if (flush) return result(5, ranks);
  if (straightHigh) return result(4, [straightHigh]);
  if (groups[0][1] === 3) return result(3, groupedRanks);
  if (groups[0][1] === 2) return result(groups[1][1] === 2 ? 2 : 1, groupedRanks);
  return result(0, ranks);
}

export function evaluatePoker(cards: PokerCard[]): Evaluation {
  const fixed: HandCard[] = cards.filter((card) => !card.joker);
  if (fixed.length === cards.length) return evaluatePlain(fixed);
  const firstSuit = fixed[0].suit;
  // Only the first suit can complete a flush. A second suit covers every non-flush ranking.
  const wildcardSuits = fixed.every((card) => card.suit === firstSuit)
    ? [firstSuit, suits.find((suit) => suit !== firstSuit)!]
    : [firstSuit];
  let best: Evaluation = { rank: 0, score: -1 };
  const resolve = () => {
    if (fixed.length === cards.length) {
      const evaluation = evaluatePlain(fixed);
      if (evaluation.score > best.score) best = evaluation;
      return;
    }
    for (const suit of wildcardSuits) {
      for (const rank of rankValues) {
        fixed.push({ rank, suit });
        resolve();
        fixed.pop();
      }
    }
  };
  resolve();
  return best;
}
