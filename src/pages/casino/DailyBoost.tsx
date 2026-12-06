import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { boostedGame, boostLabel, nextBoostChange, type BoostGame } from '../../../shared/dailyBoost';
import { boostPaths } from './dailyBoostClient';
import styles from './DailyBoost.module.css';

function remaining(now: number) {
  const ms = Math.max(0, nextBoostChange(now) - now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}時間${m}分` : `${m}分`;
}

/** ロビーの「本日の配当アップ」 */
export function DailyBoostBanner({ now }: { now: number }) {
  const game = boostedGame(now);
  return (
    <Link to={boostPaths[game.key]} className={styles.banner} aria-label={`本日の配当アップ：${game.name}（${boostLabel}）。あと${remaining(now)}`}>
      <span className={styles.mark} aria-hidden="true"><Sparkles size={22} /></span>
      <span className={styles.text}>
        <span className={styles.kicker}>本日の配当アップ</span>
        <strong>{game.name}</strong>
        <span className={styles.rate}>{boostLabel}</span>
      </span>
      <span className={styles.until}>あと{remaining(now)}<small>毎日0時に入れ替え</small></span>
    </Link>
  );
}

/** 対象ゲームの画面の上に出す帯 */
export function DailyBoostStrip({ game, now }: { game: BoostGame; now: number }) {
  const today = boostedGame(now);
  if (today.key !== game) return null;
  return (
    <p className={styles.strip} role="note">
      <Sparkles size={16} aria-hidden="true" />
      <span><strong>本日の配当アップ対象</strong>：勝ったときの利益が1.5倍（税は増えた後の利益にかかります）。あと{remaining(now)}</span>
    </p>
  );
}
