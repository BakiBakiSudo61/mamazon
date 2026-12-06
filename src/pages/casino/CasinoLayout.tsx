import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { UsersRound } from 'lucide-react';
import { externalGamePaths, partyPath } from '../../../shared/pvpRoom';
import { casinoInvitePaths } from '../../../shared/casinoRooms';
import { cyberOverrideId } from '../../../shared/cyberSlot';
import { meltdownId } from '../../components/finance/meltdown/meltdownSlot';
import { FinanceShell } from '../../components/finance/ui/FinanceShell';
import { boostGames, type BoostGame } from '../../../shared/dailyBoost';
import { DailyBoostStrip } from './DailyBoost';
import { JackpotStrip } from './Jackpot';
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
  // ジャックポットの抽選があるひとり用ゲーム（ロビーには大きな表示がある）
  const jackpotGame = !isLobby && !online && (path === `/finance/casino/slots/${meltdownId}` || !standalone)
    && !Object.values(externalGamePaths).includes(path) && !/lottery|horse/.test(path);
  // パーティから専用ルームへ移動してきたときは、パーティへ戻る道を出す
  let party: string | null;
  try {
    party = Object.values(externalGamePaths).includes(path) ? sessionStorage.getItem('mamazon.casino.party') : null;
  } catch {
    party = null;
  }

  return (
    <FinanceShell
      title="カジノ"
      tone="violet"
      backTo={isLobby ? '/finance' : '/finance/casino'}
      backLabel={isLobby ? 'ファイナンス' : 'ロビー'}
      showNavigation={isLobby}
      showBalance={!online && !standalone}
    >
      {party && (
        <Link className="casino-party-return" to={partyPath + '?room=' + party}>
          <UsersRound size={16} aria-hidden="true" /> パーティに戻ってゲームを選び直す
        </Link>
      )}
      {boostGame && <DailyBoostStrip game={boostGame} now={now} />}
      {jackpotGame && <JackpotStrip />}
      <Suspense fallback={<div className="page-loading" role="status">読み込み中...</div>}><Outlet /></Suspense>
    </FinanceShell>
  );
}
