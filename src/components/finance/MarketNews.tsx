import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Newspaper, X } from 'lucide-react';
import type { MarketStory } from '../../../shared/market';
import type { useMarketNews } from './useMarketNews';
import styles from './MarketNews.module.css';

const timestamp = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tokyo',
});
const formatYen = new Intl.NumberFormat('ja-JP');
const categories = { brief: '市況速報', company: '企業・プロジェクト' };
function StoryTime({ at }: { at: number }) {
  return <time dateTime={new Date(at).toISOString()}>{timestamp.format(at)}</time>;
}

export function MarketLead({ story, read }: { story: MarketStory | undefined; read: (story: MarketStory) => void }) {
  return (
    <section className={styles.lead} aria-labelledby="market-lead">
      <div className={styles.leadCopy}>
        <div className={styles.leadMeta}>
          <span><Newspaper size={16} aria-hidden="true" /> 市況速報</span>
          {story && <StoryTime at={story.publishedAt} />}
        </div>
        <h2 id="market-lead">{story?.headline ?? 'マーケットの動き'}</h2>
        <p>{story?.summary ?? '銘柄一覧で価格と直近1時間の値動きを確認できます。'}</p>
        <div className={styles.leadActions}>
          {story && <button type="button" onClick={() => read(story)} className={styles.read}>速報を読む <ArrowRight size={17} aria-hidden="true" /></button>}
          <a href="#market-news" className={styles.listLink}>ニュース一覧</a>
        </div>
      </div>
    </section>
  );
}

export function MarketNewsFeed({ feed, featured, read }: { feed: ReturnType<typeof useMarketNews>; featured?: MarketStory; read: (story: MarketStory) => void }) {
  const [filter, setFilter] = useState<'all' | MarketStory['type']>('all');
  const stories = feed.stories.filter((story) => story.id !== featured?.id && (filter === 'all' || filter === story.type));

  return (
    <section aria-labelledby="market-news" className={styles.news}>
      <div className={styles.newsHeader}>
        <div><h2 id="market-news">マーケットニュース</h2><p>ゲーム内の架空ニュース · 時刻は日本時間</p></div>
        <Newspaper size={22} aria-hidden="true" />
      </div>
      <div role="group" aria-label="ニュースの絞り込み" className={styles.filters}>
        {([['all', 'すべて'], ['brief', '市況'], ['company', '企業・プロジェクト']] as const).map(([id, label]) => (
          <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>
      {feed.loading ? <p className={styles.message} role="status">ニュースを読み込み中</p> : (
        <>
          {feed.unavailable && (
            <div className={styles.failure}>
              <span role="status">ニュースを更新できませんでした。</span>
              <button type="button" onClick={feed.retry}>再読み込み</button>
            </div>
          )}
          {!feed.unavailable && !stories.length && <p className={styles.message}>表示する記事がありません。</p>}
          <div className={styles.stories}>
            {stories.map((story) => (
              <article key={story.id}>
                <button type="button" className={styles.story} onClick={() => read(story)}>
                  <span className={styles.storyMeta}><span>{categories[story.type]}</span><StoryTime at={story.publishedAt} /></span>
                  <span className={styles.storyTitle}>{story.headline}</span>
                  <span className={styles.storyFooter}><span>{story.asset.id}</span><ArrowUpRight size={17} aria-hidden="true" /></span>
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export function MarketArticle({ story, onClose, onAsset }: { story: MarketStory; onClose: () => void; onAsset: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef(document.activeElement);
  const restoreFocus = useRef(true);
  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
  }, []);

  const close = () => dialog.current?.close();

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="market-article-title" onClose={() => {
      onClose();
      if (restoreFocus.current && opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true });
    }}>
      <div className={styles.dialogInner}>
        <div className={styles.dialogTop}>
          <span>{categories[story.type]} · ゲーム内ニュース</span>
          <button type="button" onClick={close} className={styles.close} aria-label="記事を閉じる"><X size={21} aria-hidden="true" /></button>
        </div>
        <StoryTime at={story.publishedAt} />
        <h2 id="market-article-title">{story.headline}</h2>
        <p className={styles.articleSummary}>{story.summary}</p>
        <p>{story.body}</p>
        <button type="button" className={styles.related} onClick={() => {
          restoreFocus.current = false;
          close();
          onAsset(story.asset.id);
        }}>
          <span><small>関連銘柄</small><strong>{story.asset.name} <span>{story.asset.id}</span></strong></span>
          <span className={styles.relatedPrice}><small>掲載時</small><strong>¥{formatYen.format(story.asset.price)}</strong></span>
          <ArrowRight size={20} aria-hidden="true" />
        </button>
      </div>
    </dialog>
  );
}
