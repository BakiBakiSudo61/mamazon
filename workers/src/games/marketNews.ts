import { marketChange, marketHour, type MarketStory } from '../../../shared/market';

const briefs = [
  { id: 'MMZN', headline: 'Mamazon、物流拠点の省エネ計画を発表', summary: '倉庫の空調と配送ルートを見直し、都市部の拠点から検証を始める。', body: '最初の実証拠点では、出荷量を保ちながら電力消費を抑えられるかを調べる。検証結果をもとに、他の倉庫への展開を判断する方針だ。' },
  { id: 'PEAR', headline: 'Pear、修理しやすい新型端末の試作機を公開', summary: '電池や画面を交換しやすい設計に変更。修理網の拡充も進める。', body: '試作機は、主要部品をユニットごとに交換できる構造を採用した。発売時期と価格は、修理事業者による検証を経て公表するという。' },
  { id: 'MCHD', headline: 'Microhard、クラウドの障害復旧手順を公開', summary: '複数のデータセンターをまたぐ切り替えを想定し、利用企業向けの手引きを改訂した。', body: '改訂版では、障害発生時の通知からバックアップの復元までの手順を具体化した。利用企業は試験環境で切り替えを確認できる。' },
  { id: 'GOGL', headline: 'Googol、検索広告の表示条件を見直し', summary: '広告主が配信先を確認しやすくする管理画面を、一部の利用者に先行提供する。', body: '新画面では、配信実績を掲載先と時間帯で確認できる。Googolは先行利用者の意見を集めたあと、対象を広げる予定だ。' },
  { id: 'NVDX', headline: 'NvidiaX、低消費電力の推論チップを試作', summary: '同じ処理をより少ない電力で実行する設計。サーバー事業者と検証を進める。', body: '試作段階では、長時間稼働した際の発熱と安定性を確認する。量産の時期は、検証結果を見て判断するという。' },
  { id: 'BTK', headline: 'BitToken、次の半減期に向けて採掘報酬の資料を更新', summary: '報酬の切り替えと、採掘事業者への影響をまとめた資料を公開した。', body: 'BitTokenの採掘報酬はゲーム内の30日周期で見直される。銘柄詳細には、次の半減期までの日数が表示される。' },
  { id: 'ETB', headline: 'EtherBlast、送金機能の更新を試験網で開始', summary: '混雑時に処理が滞りにくいよう、取引の順番を決める手順を改訂する。', body: '本番網への導入は保留し、試験網で待ち時間と手数料への影響を調べる。参加者から寄せられた問題も公開の検証記録に残す。' },
  { id: 'SLC', headline: 'SolarChain、混雑時の処理性能を検証', summary: '送金が集中する場面を再現し、処理速度と安定性の両方を測る。', body: '試験には、複数の地域に分散した検証拠点が参加する。平均的な処理速度に加え、最も遅いケースの待ち時間も公表する予定だ。' },
  { id: 'DMC', headline: 'DogeMeme、有志がウォレットの使い方を公開', summary: '初めての保有者向けに、送金前に確認する項目をまとめた。', body: '有志のコミュニティは、誤送金を避けるための少額送金や、送金先の再確認を案内している。資料はコミュニティで随時更新する。' },
  { id: 'MMC', headline: 'MamaCoin、店舗でのポイント連携を試験', summary: '対象店舗を絞って、ポイントの付与から利用までの手順を確かめる。', body: '試験では、利用客が会計時に必要な操作と、店舗側での照合にかかる時間を測る。対象店舗の拡大については試験後に判断する。' },
  { id: 'PPC', headline: 'PepeChain、コミュニティ開発の提案を募集', summary: '情報表示ツールや学習資料を対象に、改善案を受け付ける。', body: '提案には目的と実装の見通しを記載する。候補が揃った段階で、コミュニティが優先順位を決める。' },
];

interface NewsAsset { id: string; name: string; type: 'stock' | 'crypto' }

const yen = new Intl.NumberFormat('ja-JP');
const absolutePercent = (change: number) => `${Math.abs(change).toFixed(2)}%`;

export function marketStories<T extends NewsAsset>(assets: T[], priceAt: (asset: T, at: number) => number, now: number): MarketStory[] {
  const interval = marketHour / 2;
  const snapshot = Math.floor(now / interval) * interval;

  function quote(asset: T, at: number) {
    const price = priceAt(asset, at);
    return { id: asset.id, name: asset.name, price, change: marketChange(priceAt(asset, at - marketHour), price) };
  }

  const updates: MarketStory[] = [0, 1, 2].map((index) => {
    const publishedAt = snapshot - index * interval;
    const ranked = assets.map((asset) => quote(asset, publishedAt)).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
    const [leader, runnerUp] = ranked;
    const rise = ranked.filter((asset) => asset.change > 0).length;
    const fall = ranked.filter((asset) => asset.change < 0).length;
    const flat = ranked.length - rise - fall;
    const movement = leader.change > 0 ? '上昇' : leader.change < 0 ? '下落' : '横ばい';
    const headline = Math.abs(leader.change) >= 0.005
      ? `${leader.name}が${absolutePercent(leader.change)}${movement}`
      : '主要銘柄は横ばい';
    return {
      id: `market-${publishedAt}`, type: 'brief', publishedAt,
      headline,
      summary: `直近1時間で上昇${rise}銘柄、下落${fall}銘柄、横ばい${flat}銘柄。`,
      body: `集計時点の${leader.name}は¥${yen.format(leader.price)}。続いて変動幅が大きかった${runnerUp.name}は¥${yen.format(runnerUp.price)}で、1時間前から${absolutePercent(runnerUp.change)}${runnerUp.change > 0 ? '上昇' : runnerUp.change < 0 ? '下落' : 'の横ばい'}だった。`,
      asset: leader,
    };
  });

  // Fictional company briefs publish at 09:00 and 18:00 Japan time.
  const dayMs = 24 * marketHour;
  const day = Math.floor((now + 9 * marketHour) / dayMs);
  const company: MarketStory[] = [];
  for (const date of [day, day - 1, day - 2]) {
    for (const slot of [1, 0]) {
      const publishedAt = date * dayMs + slot * 9 * marketHour;
      if (publishedAt > now) continue;
      const brief = briefs[(date * 2 + slot) % briefs.length];
      const asset = assets.find((item) => item.id === brief.id);
      if (!asset) continue;
      const { headline, summary, body } = brief;
      company.push({ id: `company-${publishedAt}`, type: 'company', publishedAt, headline, summary, body, asset: quote(asset, publishedAt) });
    }
  }

  return [...updates, ...company.slice(0, 4)].sort((a, b) => b.publishedAt - a.publishedAt);
}
