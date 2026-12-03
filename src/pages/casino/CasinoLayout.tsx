import { Outlet, useLocation } from 'react-router-dom';
import { antiFairplayPokerPath, diceDuelPath, onlineBlackjackPath } from '../../../shared/casinoRooms';
import { FinanceShell } from '../../components/finance/ui/FinanceShell';

export function CasinoLayout() {
  const path = useLocation().pathname.replace(/\/$/, '');
  const isLobby = path === '/finance/casino';
  const online = [antiFairplayPokerPath, diceDuelPath, onlineBlackjackPath].includes(path);

  return (
    <FinanceShell
      title="カジノ"
      tone="violet"
      backTo={isLobby ? '/finance' : '/finance/casino'}
      backLabel={isLobby ? 'ファイナンス' : 'ロビー'}
      showNavigation={isLobby}
      showBalance={!online}
    >
      <Outlet />
    </FinanceShell>
  );
}
