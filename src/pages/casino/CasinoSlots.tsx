import { Navigate, useParams } from 'react-router-dom';
import { isSlotMachine } from '../../../shared/slots';
import { CyberOverride } from '../../components/finance/cyber/CyberOverride';
import { cyberOverrideId } from '../../components/finance/cyber/cyberSlot';
import { useAuthStore } from '../../stores/authStore';
import { Slots, SlotSelection } from '../../components/finance/Slots';

export function CasinoSlots() {
  const { machine } = useParams();
  const userId = useAuthStore((state) => state.user?.id);
  const storageKey = `mamazon.slots.cyber-override.${userId ?? 'guest'}`;
  if (machine === undefined) return <SlotSelection />;
  if (machine === cyberOverrideId) return <CyberOverride key={storageKey} storageKey={storageKey} />;
  if (!isSlotMachine(machine)) return <Navigate replace to="/finance/casino/slots" />;
  return <Slots key={machine} machineId={machine} />;
}
