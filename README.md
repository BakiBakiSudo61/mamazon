# Mamazon

架空のECサイトです。お金は「Mamazon残高」という仮想通貨だけで、実際の請求や発送はありません。
ショップに加えて、残高を増やすためのファイナンス・カジノがあります。

## 構成

| 場所 | 中身 |
| --- | --- |
| `src/` | フロントエンド（React 19 + Vite + CSS Modules + zustand） |
| `workers/` | API（Cloudflare Workers + D1 + KV） |
| `shared/` | フロントとAPIで共通の計算（ポイント、カジノのルールなど） |
| `tests/` | `node --test` で動くテスト |

フロントは Cloudflare Pages に、API は Workers にデプロイします。

## ショップの主な機能

- ホーム：カテゴリごとの色分け、ランダムなおすすめ棚の無限スクロール、最近チェックした商品
- 商品一覧：キーワード・カテゴリ・価格帯・評価・状態・在庫・ストアで絞り込み
- ヘッダー検索：カテゴリを選んで検索、入力中に商品とカテゴリの候補を表示
- 商品詳細：関連商品の棚（同じカテゴリ・同じストア・一緒に買われている）、レビューの並び替え・星で絞り込み・「役に立った」
- リスト：欲しいもの・お気に入りなどを自由に作れて、サーバーに保存
- カート：あとで買う
- 注文：架空の配送先を選択、ポイント（1pt＝1円）で支払い、返品、再度購入
- ヘルプ・利用規約（`/help`）、存在しないURLは404ページ

## 開発

```sh
npm install
cd workers && npm install && cd ..

# D1（ローカル）を作る
cd workers
npx wrangler d1 execute arcademart --local --file src/db/schema.sql
npx wrangler d1 execute arcademart --local --file src/db/seed.sql
npx wrangler dev --port 8787        # API
cd ..
npx vite --port 5173                # フロント
```

## チェック

```sh
npx tsc -b              # フロントの型
(cd workers && npx tsc --noEmit)
npm run lint
npm run build
node --test tests/*.test.mjs
```

## デプロイ

- フロント：`main` にマージすると Cloudflare Pages が自動でデプロイします。
- API：`main` の内容で `cd workers && npx wrangler deploy`。
- DBの変更：`workers/src/db/migrate_*.sql` を本番に流してから API をデプロイします。

```sh
cd workers
npx wrangler d1 execute arcademart --remote --file src/db/migrate_lists.sql
npx wrangler d1 execute arcademart --remote --file src/db/migrate_review_votes.sql
```

クラッシュ、マインズ、シックボーを有効にするには、既存の users テーブルを用意した後、Worker のデプロイ前に `workers` で `npx wrangler d1 migrations apply arcademart --remote` を実行します。ローカルでは `--local` を使用します。クラッシュの未精算ラウンドは Worker の毎分の Cron Trigger とプレイ画面へのアクセス時に精算されます。

### 3Dオンライン対戦のデプロイ

ケースバトル、ライアーズダイス、バックショットの参加費と払い戻しには `workers/migrations/0002_pvp_escrow.sql` を使用します。`workers` ディレクトリで `npx wrangler d1 migrations apply arcademart --remote` を実行し、`PVP_TABLES` を含む Worker、フロントエンドの順にデプロイしてください。ローカル検証は `--local` で行えます。
