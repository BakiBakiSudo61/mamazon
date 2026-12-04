import god from '../../../assets/all-in-meltdown/god.webp';
import bull from '../../../assets/all-in-meltdown/bull.webp';
import cash from '../../../assets/all-in-meltdown/cash.webp';
import dice from '../../../assets/all-in-meltdown/dice.webp';
import crash from '../../../assets/all-in-meltdown/crash.webp';
import bill from '../../../assets/all-in-meltdown/bill.webp';
import skull from '../../../assets/all-in-meltdown/skull.webp';
import { symbols, type MeltdownSymbol } from './meltdownSlot';

const images = { god, bull, cash, dice, crash, bill, skull };

export function MeltdownSymbolArt({ symbol, decorative = false }: { symbol: MeltdownSymbol; decorative?: boolean }) {
  return <img src={images[symbol.id]} alt={decorative ? '' : symbol.label} draggable={false} width={256} height={256} />;
}

export function MeltdownPreview() {
  return <>{[symbols[4], symbols[0], symbols[6]].map((symbol) => (
    <MeltdownSymbolArt key={symbol.id} symbol={symbol} decorative />
  ))}</>;
}
