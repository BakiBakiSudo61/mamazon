import { Navigate, useParams } from 'react-router-dom';
import { isSlotMachine } from '../../../shared/slots';
import { Slots, SlotSelection } from '../../components/finance/Slots';

export function CasinoSlots() {
  const { machine } = useParams();
  if (machine === undefined) return <SlotSelection />;
  if (!isSlotMachine(machine)) return <Navigate replace to="/finance/casino/slots" />;
  return <Slots key={machine} machineId={machine} />;
}
