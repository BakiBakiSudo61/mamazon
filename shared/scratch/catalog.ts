export const ticketCosts = [100, 500, 2000, 7500, 20000] as const;
export const machineId = (lane: number) => `scratch-auto-lane-${lane + 1}`;
export const machineLane = (id: string) => ticketCosts.findIndex((_, i) => machineId(i) === id);
/** ファイナンス何円で1 Gか。交換と換金は同じレートで、端数は出ない */
export const financeRate = 10000;

export const cards = [
  {
    id: 'lucky',
    name: 'ラッキー3',
    cost: 100,
    auto: true,
    rule: '同じ絵柄が3つ揃うと1.5倍、星なら3倍。',
  },
  {
    id: 'shot',
    name: 'ワンショット',
    cost: 200,
    auto: true,
    rule: 'ひと削りで決着。45%で2倍。',
  },
  {
    id: 'hunt',
    name: 'ナンバーハント',
    cost: 500,
    auto: true,
    rule: '当選番号と一致するマスの賞金を合算。',
  },
  {
    id: 'monty',
    name: '3択モンティ',
    cost: 1000,
    auto: false,
    rule: '扉を選び、ハズレが開いたら続投か乗り換え。当たりは1.35倍。',
  },
  {
    id: 'boost',
    name: '倍率ブースト',
    cost: 2500,
    auto: true,
    rule: '賞金と倍率を掛け合わせる。最高倍率は50倍。',
  },
  {
    id: 'bingo',
    name: 'ラインビンゴ',
    cost: 5000,
    auto: true,
    rule: '縦・横・斜めを揃える。ライン数で0.8〜15倍。',
  },
  {
    id: 'speed',
    name: 'スピード削り',
    cost: 10000,
    auto: false,
    rule: '36%の当たり券。最初のひと削りから3秒以内に削り切れば2.5倍、5秒以内なら1.5倍。',
  },
  {
    id: 'area',
    name: '削りすぎ厳禁',
    cost: 25000,
    auto: false,
    rule: '70%で1.2倍、85%で2.4倍、90%で3.8倍。60〜98%のどこかに見えない爆発ラインがあり、超えると没収。',
  },
  {
    id: 'chain',
    name: 'チェーンスクラッチ',
    cost: 50000,
    auto: true,
    rule: '最初は0.4倍。55%の継続抽選ごとに無料券を1枚削って+0.4倍。',
  },
  {
    id: 'clock',
    name: 'オーバークロック',
    cost: 100000,
    auto: false,
    rule: '購入額の90%が戻り、30秒間自動機が2倍速。再使用は60秒後。',
  },
  {
    id: 'blackjack',
    name: 'ブラックジャック',
    cost: 250000,
    auto: false,
    rule: '1〜11を引いて17〜20で利確（0.9〜1.2倍）。21は2.5倍、超えると失敗。',
  },
  {
    id: 'double',
    name: 'ダブルアップ',
    cost: 500000,
    auto: false,
    rule: '45%で賞金が倍に。利確するか、もう一度削るか。',
  },
  {
    id: 'roulette',
    name: 'ロシアンルーレット',
    cost: 1000000,
    auto: false,
    rule: '6マス中5つは60万G。ドクロを引くと未確定賞金を失い、所持Gも半減。',
  },
  {
    id: 'jackpot',
    name: 'ジャックポット',
    cost: 5000000,
    auto: true,
    rule: '購入額の70%を自分のプールに積立。1%で総取り、通常は0.2倍。',
  },
  {
    id: 'devil',
    name: 'デビルズ・オールイン',
    cost: 10000000,
    auto: false,
    rule: '1000万Gから全額勝負。18%で5倍、外れはゼロ。',
  },
] as const;
export type CardId = (typeof cards)[number]['id'] | 'rescue';
export const rescue = {
  id: 'rescue',
  name: '救済スクラッチ',
  cost: 0,
  auto: false,
  rule: '廃止されました。',
} as const;
export const card = (id: CardId) => cards.find((c) => c.id === id) ?? rescue;
export const tier = (id: CardId) =>
  1 +
  Math.floor(
    Math.max(
      0,
      cards.findIndex((c) => c.id === id),
    ) / 5,
  );
export const threshold = [0, 1000, 10000];
/**
 * 強化。[名前, 説明, 初期費用, 最大レベル, 通貨]。
 * G はファイナンスと交換・換金できるので、配当を上げる強化は小さく上限を付け、
 * 全部最大でも各カードの還元率が100%を超えないようにしている（game.ts の maxBoost）。
 */
export const upgrades = {
  size: ['コインサイズ', '削る半径 +15%', 10, 10, 'PP'],
  critical: ['手動クリティカル', '手動の配当が2倍になる確率 +0.5%', 20, 5, 'PP'],
  fever: [
    'フィーバーチャージ',
    '手動で削るとゲージが溜まり、満タンで15秒間PPが2倍',
    100,
    5,
    'PP',
  ],
  material: ['コイン素材', '手動の配当 +0.5%', 50, 4, 'PP'],
  speed: ['削り速度', '1枚5秒から最速0.5秒へ', 5000, 15, 'G'],
  refill: ['自動補充', '指定カードを連続購入', 150, 1, 'PP'],
  skip: ['演出スキップ', '自動機の結果待ちを省略', 500, 1, 'PP'],
  payout: ['配当倍率', '全カードの配当 +0.5%', 2000, 5, 'G'],
} as const;
export type Upgrade = keyof typeof upgrades;
