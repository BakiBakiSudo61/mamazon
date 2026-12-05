import type React from 'react';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import styles from './Help.module.css';

const faqs: { q: string; a: React.ReactNode }[] = [
  { q: 'お金はかかりますか？', a: <>かかりません。Mamazonは架空のECサイトです。支払いは「Mamazon残高」という仮想通貨だけで行い、実際の請求や発送はありません。</> },
  { q: '残高はどうやって増やしますか？', a: <>アカウントメニューの「ファイナンス・カジノ」で増やせます。<Link to="/finance">ファイナンスを開く</Link></> },
  { q: '注文した商品はいつ届きますか？', a: <>注文後しばらくすると「準備中 → 発送済み → 配達完了」と自動で進みます。実物は届きません。<Link to="/orders">注文履歴を見る</Link></> },
  { q: '返品はできますか？', a: <>配達完了になった注文は、注文詳細の「返品する」から返品でき、代金は残高に戻ります。</> },
  { q: 'もう一度同じ商品を買いたい', a: <>注文詳細の「再度購入」で、同じ数量をカートに入れられます。</> },
  { q: '欲しいものリストとお気に入りはどこですか？', a: <>どちらも「リスト」にまとまっています。リストは自由に作れて、別の端末でも同じ内容が見られます。<Link to="/lists">リストを開く</Link></> },
  { q: 'レビューを書くには？', a: <>購入した商品のページの「レビューを書く」から投稿できます。他の人のレビューには「役に立った」で投票できます。</> },
  { q: '自分の商品を出品したい', a: <>出品者登録をすると、ストアを作って商品を出品できます。<Link to="/seller/register">出品者登録へ</Link></> },
];

/** ヘルプ・よくある質問・利用規約 */
export function Help() {
  const { hash } = useLocation();
  // 「利用規約」などのリンクから来たとき、その見出しまで移動する
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  useEffect(() => {
    const prev = document.title;
    document.title = 'ヘルプ・利用規約 | Mamazon';
    return () => { document.title = prev; };
  }, []);

  return (
    <div className={styles.page}>
      <h1>ヘルプ</h1>
      <nav className={styles.toc} aria-label="このページの目次">
        <a href="#faq">よくある質問</a>
        <a href="#terms">利用規約</a>
        <a href="#privacy">プライバシー</a>
      </nav>

      <section id="faq" className={styles.section} aria-labelledby="faq-title">
        <h2 id="faq-title">よくある質問</h2>
        <div className={styles.faqs}>
          {faqs.map(({ q, a }) => (
            <details key={q} className={styles.faq}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="terms" className={styles.section} aria-labelledby="terms-title">
        <h2 id="terms-title">利用規約</h2>
        <ol className={styles.terms}>
          <li>Mamazonは、ECサイトの体験を楽しむための架空のサービスです。表示される商品・価格・ストアは実在しません。</li>
          <li>残高・ポイント・カジノの払い戻しはすべて仮想のもので、現金や他のサービスと交換できません。</li>
          <li>出品者は、他人の権利を侵害する画像・文章や、公序良俗に反する内容を出品できません。運営は予告なく削除できます。</li>
          <li>レビューは購入した商品についてのみ投稿できます。他のお客様への誹謗中傷は禁止です。</li>
          <li>サービスの内容は予告なく変更・終了することがあります。データの保存は保証しません。</li>
        </ol>
      </section>

      <section id="privacy" className={styles.section} aria-labelledby="privacy-title">
        <h2 id="privacy-title">プライバシー</h2>
        <p>ログインに使うアカウント情報と、注文・リスト・レビューなどサービス内の操作の記録だけを保存します。「最近チェックした商品」はお使いのブラウザにだけ保存され、サーバーには送られません。</p>
      </section>
    </div>
  );
}
