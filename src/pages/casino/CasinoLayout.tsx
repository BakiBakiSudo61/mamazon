import { Outlet, useLocation } from 'react-router-dom';
import { casinoInvitePaths } from '../../../shared/casinoRooms';
import { cyberOverrideId } from '../../components/finance/cyber/cyberSlot';
import { FinanceShell } from '../../components/finance/ui/FinanceShell';

export function CasinoLayout() {
  const path = useLocation().pathname.replace(/\/$/, '');
  const isLobby = path === '/finance/casino';
  const online = casinoInvitePaths.includes(path);

  return (
    <FinanceShell
      title="カジノ"
      tone="violet"
      backTo={isLobby ? '/finance' : '/finance/casino'}
      backLabel={isLobby ? 'ファイナンス' : 'ロビー'}
      showNavigation={isLobby}
      showBalance={!online && path !== `/finance/casino/slots/${cyberOverrideId}`}
    >
      <Outlet />
    </FinanceShell>
  );
}
