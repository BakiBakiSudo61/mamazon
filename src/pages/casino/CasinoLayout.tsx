import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { casinoInvitePaths } from '../../../shared/casinoRooms';
import { cyberOverrideId } from '../../../shared/cyberSlot';
import { meltdownId } from '../../components/finance/meltdown/meltdownSlot';
import { FinanceShell } from '../../components/finance/ui/FinanceShell';

export function CasinoLayout() {
  const path = useLocation().pathname.replace(/\/$/, '');
  const isLobby = path === '/finance/casino';
  const online = casinoInvitePaths.includes(path);
  const standalone = path === '/finance/casino/scratch' || [cyberOverrideId, meltdownId].some((id) => path === `/finance/casino/slots/${id}`);

  return (
    <FinanceShell
      title="カジノ"
      tone="violet"
      backTo={isLobby ? '/finance' : '/finance/casino'}
      backLabel={isLobby ? 'ファイナンス' : 'ロビー'}
      showNavigation={isLobby}
      showBalance={!online && !standalone}
    >
      <Suspense fallback={<div className="page-loading" role="status">読み込み中...</div>}><Outlet /></Suspense>
    </FinanceShell>
  );
}
