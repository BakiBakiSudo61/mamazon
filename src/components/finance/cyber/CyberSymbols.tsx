import root7 from '../../../assets/cyber-override/root-7.webp';
import coreAi from '../../../assets/cyber-override/core-ai.webp';
import rootKey from '../../../assets/cyber-override/root-key.webp';
import zeroDay from '../../../assets/cyber-override/zero-day.webp';
import firewall from '../../../assets/cyber-override/firewall.webp';
import cpu from '../../../assets/cyber-override/cpu.webp';
import packet from '../../../assets/cyber-override/packet.webp';
import { symbols } from '../../../../shared/cyberSlot';

const images = {
  'root-7': root7, 'core-ai': coreAi, 'root-key': rootKey, 'zero-day': zeroDay, firewall, cpu, packet,
};

export function CyberSymbol({ symbol, decorative = false }: { symbol: typeof symbols[number]; decorative?: boolean }) {
  return <img src={images[symbol.id]} alt={decorative ? '' : symbol.label} draggable={false} width={256} height={256} />;
}

export function CyberPreview() {
  return <>{[symbols[1], symbols[0], symbols[2]].map((symbol) => <CyberSymbol key={symbol.id} symbol={symbol} decorative />)}</>;
}
