import { Link } from 'react-router-dom';
import { PackageOpen, Radio, Gem, Rocket, ArrowDown, ArrowUpRight, ArrowUpDown, CircleDot, Coins, Dices, Flag, Layers, Spade, Ticket, UsersRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { boostedGame, boostLabel } from '../../../shared/dailyBoost';
import { DailyBoostBanner } from './DailyBoost';
import { boostPaths, useBoostClock } from './dailyBoostClient';
import { JackpotBanner } from './Jackpot';
import styles from './CasinoLobby.module.css';

interface Game {
  to: string;
  icon: LucideIcon;
  name: string;
  description: string;
  note?: string;
  /** 一時的に遊べないときの案内 */
  closed?: string;
  /** カードの背景画像の名前。リンク先と違うときだけ指定する */
  art?: string;
}

const online: Game[] = [
  { to: 'party?game=case-battle', art: 'case-battle', icon: PackageOpen, name: 'ケースバトル', description: '全員同時にケースを開封。合計価値トップが総取り。' },
  { to: 'party?game=liars-dice', art: 'liars-dice', icon: Dices, name: 'ライアーズダイス', description: 'カップの下を読み、宣言をレイズするかダウト。' },
  { to: 'party?game=buckshot', art: 'buckshot', icon: Radio, name: 'バックショット', description: '最初の5秒で弾の内訳を覚え、6つの道具で生き残る。' },
  { to: 'party?game=blind-bid', art: 'blind-bid', icon: Coins, name: 'ブラインド・ビッド', description: '15枚のチップをどう使う？ 伏せた入札で全5ラウンドの得点を競う。' },
  { to: 'party?game=anti-fairplay-poker', art: 'anti-fairplay-poker', icon: Layers, name: 'アンチ・フェアプレイ・ポーカー', description: '役を宣言し、ダウトと台パンでハッタリを見破る。' },
  { to: 'party?game=blackjack', art: 'blackjack/online', icon: Spade, name: 'オンライン・ブラックジャック', description: '21を超えずに、同じ卓の参加者と手の強さを競う。' },
  { to: 'party?game=dice-duel', art: 'dice-duel', icon: Dices, name: 'ダイス・デュエル', description: '3つの出目で勝負。振り直しは1つだけ。' },
];

const solo: Game[] = [
  { to: 'scratch', icon: Ticket, name: 'スクラッチ工房', description: '15種類のカードを削って賞金を集める。Mamazonの自動機で同時進行。', note: '1G = 100円で交換・換金' },
  { to: 'crash', icon: Rocket, name: 'クラッシュ', description: '飛行倍率が上昇。墜落する前に利確を。', note: '最大 ×1,000' },
  { to: 'mines', icon: Gem, name: 'マインズ', description: '地雷を避け、25マスに眠る宝石を掘り出す。', note: '地雷1〜24個' },
  { to: 'sic-bo', icon: Dices, name: 'シックボー', description: '3つのサイコロの大小やゾロ目を予想。', note: '特定ゾロ目 ×181' },
  { to: 'highlow', icon: ArrowUpDown, name: 'ハイ&ロー', description: '次のカードは上か下か。', note: '最大 ×12.35' },
  { to: 'slots', icon: Dices, name: 'スロット', description: '5台から選択。電脳ハッキングや、残高を丸ごと賭けるハイリスク台も。' },
  { to: 'roulette', icon: CircleDot, name: 'ルーレット', description: '赤・黒・番号を予想する。', note: '最大 ×36' },
  { to: 'blackjack', icon: Spade, name: 'ブラックジャック', description: 'ディーラーより21に近づける。', note: 'BJ ×2.5' },
  { to: 'horseracing', icon: Flag, name: '競馬', description: '単勝・馬連・三連単に挑戦。', closed: 'リニューアル準備中のため、一時休止しています' },
  { to: 'lottery', icon: Ticket, name: 'ロト6', description: '6つの数字を選ぶ。毎日12時抽選。', note: '最大 ×100万' },
];

function GameLink({ game, singlePlayer, boosted }: { game: Game; singlePlayer?: boolean; boosted?: boolean }) {
  const Icon = game.icon;
  if (game.closed) {
    return (
      <div data-game={game.art ?? game.to} className={`${styles.card} ${singlePlayer ? styles.soloCard : ''} ${styles.closed}`} aria-disabled="true">
        <span className={styles.icon}><Icon size={23} strokeWidth={1.65} aria-hidden="true" /></span>
        <div className={styles.body}>
          <h3>{game.name}</h3>
          <p>{game.description}</p>
          <span className={styles.closedNote}>{game.closed}</span>
        </div>
      </div>
    );
  }
  return (
    <Link to={`/finance/casino/${game.to}`} data-game={game.art ?? game.to} className={`${styles.card} ${singlePlayer ? styles.soloCard : ''} ${boosted ? styles.boosted : ''}`}>
      {boosted && <span className={styles.boostBadge}>本日 {boostLabel}</span>}
      <span className={styles.icon}><Icon size={23} strokeWidth={1.65} aria-hidden="true" /></span>
      <div className={styles.body}>
        <h3>{game.name}</h3>
        <p>{game.description}</p>
        {game.note && <span className={styles.note}>{game.note}</span>}
      </div>
      <ArrowUpRight className={styles.go} size={19} aria-hidden="true" />
    </Link>
  );
}

export function CasinoLobby() {
  const now = useBoostClock();
  const boostTo = boostPaths[boostedGame(now).key].replace('/finance/casino/', '');
  return (
    <div className={styles.lobby}>
      <DailyBoostBanner now={now} />
      <section className={styles.hero} aria-labelledby="casino-hero">
        <div className={styles.art} aria-hidden="true" />
        <div className={styles.heroContent}>
          <h2 id="casino-hero">友達と、<wbr /><span>同じ卓へ。</span></h2>
          <p>先にパーティを組んで友達を集め、遊ぶゲームをみんなで選びます。空いた席はBotで埋められます。</p>
          <div className={styles.heroActions}>
            <Link to="/finance/casino/party" className={styles.heroPrimary}><UsersRound size={17} aria-hidden="true" />パーティを組む</Link>
            <a href="#casino-solo" className={styles.heroSecondary}>ひとりで遊ぶ <ArrowDown size={15} aria-hidden="true" /></a>
          </div>
        </div>
      </section>

      <JackpotBanner />

      <section id="casino-online" className={styles.group} aria-labelledby="casino-online-title">
        <div className={styles.groupHeading}>
          <h2 id="casino-online-title">オンライン対戦</h2>
          <p>パーティを組んでからゲームを選ぶ · 最大4人</p>
        </div>
        <div className={`${styles.grid} ${styles.onlineGrid}`}>{online.map((game) => <GameLink key={game.to} game={game} />)}</div>
      </section>

      <section id="casino-solo" className={styles.group} aria-labelledby="casino-solo-title">
        <div className={styles.groupHeading}>
          <h2 id="casino-solo-title">ひとりで遊ぶ</h2>
          <p>ファイナンス残高・ゲーム専用通貨</p>
        </div>
        <div className={`${styles.grid} ${styles.soloGrid}`}>{solo.map((game) => <GameLink key={game.to} game={game} singlePlayer boosted={game.to === boostTo} />)}</div>
        <p className={styles.footnote}>ゲームには架空のポイントを使用します。ファイナンス残高を直接使うゲームでは勝ち分に累進課税がかかる場合があります。</p>
      </section>
    </div>
  );
}
