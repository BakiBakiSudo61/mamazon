import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { casinoInvitePaths } from '../../../shared/casinoRooms';
import { cyberOverrideId } from '../../../shared/cyberSlot';
import { meltdownId } from '../../components/finance/meltdown/meltdownSlot';
import { FinanceShell } from '../../components/finance/ui/FinanceShell';
import { boostGames, type BoostGame } from '../../../shared/dailyBoost';
import { DailyBoostStrip } from './DailyBoost';
import { boostPaths, useBoostClock } from './dailyBoostClient';

/** 今いるページが日替わり配当アップの対象になりうるゲームか */
function boostGameOf(path: string): BoostGame | undefined {
  return boostGames.find(({ key }) => path === boostPaths[key] || (key === 'slots' && path.startsWith('/finance/casino/slots/')))?.key;
}

export function CasinoLayout() {
  const path = useLocation().pathname.replace(/\/$/, '');
  const isLobby = path === '/finance/casino';
  const online = casinoInvitePaths.includes(path);
  const standalone = path === '/finance/casino/scratch' || [cyberOverrideId, meltdownId].some((id) => path === `/finance/casino/slots/${id}`);
  const now = useBoostClock();
  // 電脳・メルトダウン台は独自の通貨なので対象外
  const boostGame = standalone ? undefined : boostGameOf(path);

  return (
    <FinanceShell
      title="カジノ"
      tone="violet"
      backTo={isLobby ? '/finance' : '/finance/casino'}
      backLabel={isLobby ? 'ファイナンス' : 'ロビー'}
      showNavigation={isLobby}
      showBalance={!online && !standalone}
    >
      {boostGame && <DailyBoostStrip game={boostGame} now={now} />}
      <Suspense fallback={<div className="page-loading" role="status">読み込み中...</div>}><Outlet /></Suspense>
    </FinanceShell>
  );
}
