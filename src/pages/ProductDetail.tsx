import { machineLane } from '../../shared/scratch/catalog';
import { MachineExchange } from '../components/product/MachineExchange';
import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Star, ShoppingCart, Shield, ChevronLeft, ChevronRight, Truck, Clock, Lock, User, Edit3, CheckCircle, ThumbsUp } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { productsApi } from '../api/products';
import { ordersApi } from '../api/orders';
import { useCartStore } from '../stores/cartStore';
import { useAuthStore } from '../stores/authStore';
import { useUIStore } from '../stores/uiStore';
import { AddToList } from '../components/lists/AddToList';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import type { Product, Review } from '../types';
import { RelatedShelves } from '../components/product/RelatedShelves';
import { RecentlyViewed } from '../components/product/RecentlyViewed';
import { useRecentStore } from '../stores/recentStore';
import { formatPrice } from '../utils/price';
import { pointsForPrice } from '../../shared/points';
import styles from './ProductDetail.module.css';

const PLACEHOLDER = 'https://placehold.co/600x500/1a1a2e/e0e0e0?text=No+Image';

const CONDITION_LABELS: Record<string, string> = {
  new: '新品', like_new: '新品同様', good: '良い', fair: '普通', vintage: 'ビンテージ', junk: 'ジャンク',
};

function getDeliveryDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const days = ['日', '月', '火', '水', '木', '金', '土'];
  return `${d.getMonth() + 1}月${d.getDate()}日 ${days[d.getDay()]}曜日`;
}

function getDeadlineText(): string {
  const now = new Date();
  const deadline = new Date(now);
  deadline.setHours(23, 59, 0, 0);
  const diff = deadline.getTime() - now.getTime();
  if (diff <= 0) return '今すぐ注文';
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  return `${h}時間${m}分以内に注文した場合`;
}

const calcPoints = (price: string) => Number(pointsForPrice(price));

const StarRating: React.FC<{ rating: number; size?: number }> = ({ rating, size = 16 }) => (
  <div style={{ display: 'flex', gap: 2 }}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star
        key={n}
        size={size}
        fill={n <= Math.round(rating) ? 'currentColor' : 'none'}
        style={{ color: '#fb923c' }}
      />
    ))}
  </div>
);

const StarInput: React.FC<{ value: number; onChange: (v: number) => void }> = ({ value, onChange }) => {
  const [hover, setHover] = useState(0);
  return (
    <div className={styles.starInput}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={styles.starBtn}
          onMouseEnter={() => setHover(n)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(n)}
          aria-label={`${n}星`}
        >
          <Star
            size={28}
            fill={(hover || value) >= n ? 'currentColor' : 'none'}
            style={{ color: (hover || value) >= n ? '#fb923c' : 'var(--border)' }}
          />
        </button>
      ))}
      {value > 0 && (
        <span className={styles.starLabel}>
          {['', '星1つ', '星2つ', '星3つ', '星4つ', '星5つ'][value]}
        </span>
      )}
    </div>
  );
};

export const ProductDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewSort, setReviewSort] = useState<'newest' | 'helpful' | 'high' | 'low'>('newest');
  const [starFilter, setStarFilter] = useState(0);
  const [votingId, setVotingId] = useState<string>();
  const [imgIndex, setImgIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const [loadedProductId, setLoadedProductId] = useState<string>();
  const [addingCart, setAddingCart] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);

  // Review form state
  const [eligibleOrderId, setEligibleOrderId] = useState<string | null>(null);
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [deadlineText, setDeadlineText] = useState(getDeadlineText());

  const addItem = useCartStore((s) => s.addItem);
  const user = useAuthStore((s) => s.user);
  const addToast = useUIStore((s) => s.addToast);
  

  useEffect(() => {
    if (!id) return;
    let current = true;
    Promise.all([
      productsApi.get(id),
      productsApi.getReviews(id),
    ])
      .then(([p, r]) => {
        if (!current) return;
        setProduct(p);
        setReviews(r.reviews);
        useRecentStore.getState().record(p.id);
        setImgIndex(0);
        setQty(1);
      })
      .catch(() => { if (current) setProduct(null); })
      .finally(() => { if (current) setLoadedProductId(id); });
    return () => { current = false; };
  }, [id]);

  // update deadline text every minute
  useEffect(() => {
    const timer = setInterval(() => setDeadlineText(getDeadlineText()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // eligibility check (runs when user is logged in)
  useEffect(() => {
    if (!id || !user) return;
    productsApi.getReviewEligibility(id)
      .then((r) => {
        setEligibleOrderId(r.order_id);
        setAlreadyReviewed(r.already_reviewed);
      })
      .catch(() => {});
  }, [id, user]);

  const images = product?.images_json ? JSON.parse(product.images_json) : [PLACEHOLDER];

  const handleAddToCart = async () => {
    if (!user) { addToast({ type: 'info', message: 'ログインが必要です' }); return; }
    setAddingCart(true);
    try {
      await addItem(product!.id, qty);
      addToast({ type: 'success', message: `${qty}点をカートに追加しました` });
    } catch {
      addToast({ type: 'error', message: 'カートへの追加に失敗しました' });
    } finally {
      setAddingCart(false);
    }
  };

  const handleBuyNow = async () => {
    if (!user) { addToast({ type: 'info', message: 'ログインが必要です' }); return; }
    if (!product) return;
    setBuyingNow(true);
    try {
      const mockAddress = {
        zip: '000-0000',
        prefecture: '東京都',
        city: '架空区',
        line1: '架空1-1-1',
        line2: '',
        name: user.display_name ?? 'ユーザー',
        phone: '000-0000-0000',
      };
      const order = await ordersApi.create({
        items: [{ product_id: product.id, quantity: qty }],
        payment_method: 'mamazon_balance',
        shipping_addr: mockAddress,
      });
      navigate(`/checkout/complete?orderId=${order.id}`);
    } catch (err: unknown) {
      addToast({ type: 'error', message: err instanceof Error ? err.message : '注文に失敗しました' });
    } finally {
      setBuyingNow(false);
    }
  };

  const shownReviews = reviews
    .filter((r) => !starFilter || r.rating === starFilter)
    .sort((a, b) =>
      reviewSort === 'helpful' ? (b.helpful ?? 0) - (a.helpful ?? 0) || b.created_at.localeCompare(a.created_at)
        : reviewSort === 'high' ? b.rating - a.rating || b.created_at.localeCompare(a.created_at)
          : reviewSort === 'low' ? a.rating - b.rating || b.created_at.localeCompare(a.created_at)
            : b.created_at.localeCompare(a.created_at));

  const toggleHelpful = async (review: Review) => {
    if (!user) { addToast({ type: 'info', message: 'ログインすると投票できます' }); return; }
    setVotingId(review.id);
    try {
      const res = await productsApi.voteHelpful(review.id);
      setReviews((prev) => prev.map((r) => (r.id === review.id ? { ...r, helpful: res.helpful, voted: res.voted ? 1 : 0 } : r)));
    } catch (err) {
      addToast({ type: 'error', message: err instanceof Error ? err.message : '投票できませんでした' });
    } finally {
      setVotingId(undefined);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !eligibleOrderId) return;
    if (reviewRating === 0) { addToast({ type: 'error', message: '星評価を選択してください' }); return; }
    setSubmittingReview(true);
    try {
      const newReview = await productsApi.postReview(id, {
        rating: reviewRating,
        title: reviewTitle || undefined,
        body: reviewBody || undefined,
        order_id: eligibleOrderId,
      });
      setReviews((prev) => [newReview, ...prev]);
      setAlreadyReviewed(true);
      setShowReviewForm(false);
      setReviewRating(0); setReviewTitle(''); setReviewBody('');
      // refresh product rating
      productsApi.get(id).then(setProduct).catch(() => {});
      addToast({ type: 'success', message: 'レビューを投稿しました' });
    } catch (err: unknown) {
      addToast({ type: 'error', message: err instanceof Error ? err.message : 'レビューの投稿に失敗しました' });
    } finally {
      setSubmittingReview(false);
    }
  };

  if (id !== loadedProductId) return <div className={styles.loading} role="status" aria-label="商品を読み込み中"><div /></div>;
  if (!product) return <div className={styles.loading}>商品が見つかりませんでした</div>;
  const lane=machineLane(product.id);

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <nav className={styles.breadcrumb}>
          <Link to="/home">ホーム</Link> <span className={styles.separator}>&rsaquo;</span>
          <Link to={`/search?c=${product.category}`}>{product.category}</Link> <span className={styles.separator}>&rsaquo;</span>
          <span className={styles.current}>{product.name}</span>
        </nav>

        <div className={styles.main}>
          {/* Column 1: Gallery */}
          <div className={styles.gallery}>
            {/* Mobile-only: product name + brand above image */}
            <div className={styles.mobileHeader}>
              <div className={styles.mobileMeta}>
                {(product.store_name || product.store?.store_name) && (
                  <Link to={`/store/${product.store_id}`} className={styles.mobileBrand}>
                    ブランド: {product.store_name || product.store?.store_name}
                  </Link>
                )}
                <a href="#reviews" className={styles.mobileRating}>
                  <span>{product.rating.toFixed(1)}</span>
                  <StarRating rating={product.rating} size={13} />
                  <span className={styles.mobileRatingCount}>{product.review_count}</span>
                </a>
              </div>
              <h1 className={styles.mobileTitle}>{product.name}</h1>
            </div>
            <div className={styles.mainImageWrap}>
              <img src={images[imgIndex] || PLACEHOLDER} alt={product.name} className={styles.mainImage} />
              {images.length > 1 && (
                <>
                  <button type="button" aria-label="前の商品画像" className={[styles.navBtn, styles.prev].join(' ')} onClick={() => setImgIndex((i) => (i - 1 + images.length) % images.length)}>
                    <ChevronLeft size={24} />
                  </button>
                  <button type="button" aria-label="次の商品画像" className={[styles.navBtn, styles.next].join(' ')} onClick={() => setImgIndex((i) => (i + 1) % images.length)}>
                    <ChevronRight size={24} />
                  </button>
                </>
              )}
            </div>
            {images.length > 1 && (
              <div className={styles.thumbs}>
                {images.map((img: string, i: number) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`商品画像 ${i + 1} を表示`}
                    aria-pressed={i === imgIndex}
                    className={[styles.thumb, i === imgIndex ? styles.thumbActive : ''].join(' ')}
                    onClick={() => setImgIndex(i)}
                  >
                    <img src={img} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Column 2: Info */}
          <div className={styles.info}>
            <h1 className={styles.title}>{product.name}</h1>
            {(product.store_name || product.store?.store_name) && (
              <Link to={`/store/${product.store_id}`} className={styles.storeLink}>
                ブランド: {product.store_name || product.store?.store_name}
              </Link>
            )}
            
            <div className={styles.ratingRow}>
              <StarRating rating={product.rating} size={18} />
              <span className={styles.ratingNum}>{product.rating.toFixed(1)}</span>
              <span className={styles.reviewCount}>({product.review_count}件の評価)</span>
            </div>

            {lane>=0 ? <p>専用購入チケット1枚で引換</p> : <><div className={styles.priceRow}>
              <span className={styles.priceValue}>{formatPrice(product.price)}</span>
              <span className={styles.taxLabel}>税込</span>
            </div>
            <div className={styles.pointsRow}>
              <span className={styles.pointsBadge}>{calcPoints(product.price).toLocaleString()}pt</span>
              <span className={styles.pointsNote}>(ポイント還元)</span>
            </div>

            </>}
            {product.is_featured === 1 && (
              <div className={styles.primeBanner}>
                <span className={styles.primeLogo}>Prime</span>
                <span>お急ぎ便無料</span>
              </div>
            )}

            <div className={styles.badges}>
              <Badge variant="info">{product.category}</Badge>
              {product.condition === 'new' && <Badge variant="success">新品</Badge>}
              {product.condition === 'like_new' && <Badge variant="success">新品同様</Badge>}
              {product.condition === 'good' && <Badge variant="info">良い</Badge>}
              {product.condition === 'fair' && <Badge variant="warning">普通</Badge>}
              {product.condition === 'vintage' && <Badge variant="warning">ビンテージ</Badge>}
              {product.condition === 'junk' && <Badge variant="danger">古い（ジャンク）</Badge>}
            </div>

            {/* Product Specs Table */}
            <div className={styles.specsSection}>
              <h3>商品の情報</h3>
              <table className={styles.specsTable}>
                <tbody>
                  {(product.store_name || product.store?.store_name) && (
                    <tr><th>ブランド</th><td>{product.store_name || product.store?.store_name}</td></tr>
                  )}
                  <tr><th>カテゴリ</th><td>{product.category}</td></tr>
                  <tr><th>商品の状態</th><td>{CONDITION_LABELS[product.condition] || product.condition}</td></tr>
                  <tr><th>販売元</th><td><Link to={`/store/${product.store_id}`}>{product.store_name || product.store?.store_name || '不明'}</Link></td></tr>
                  <tr><th>出荷元</th><td>Mamazon</td></tr>
                  {product.made_to_order === 1 && <tr><th>生産方式</th><td>受注生産</td></tr>}
                </tbody>
              </table>
            </div>

            <div className={styles.aboutItem}>
              <h3>この商品について</h3>
              <div className={styles.description}>
                {lane>=0 ? <p>スクラッチ工房の強化画面で専用チケットを取得し、この商品ページで自動機に交換できます。</p> : product.description ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{product.description}</ReactMarkdown>
                ) : (
                  <p>説明なし</p>
                )}
              </div>
            </div>
          </div>

          {/* Column 3: Buy Box */}
          <div className={styles.buyBox}>
            <div className={styles.buyBoxInner}>
              {lane>=0 ? (user ? <MachineExchange key={user.id+product.id} lane={lane}/> : <Link to="/">ログインしてチケットを確認</Link>) : <><div className={styles.buyBoxPrice}>{formatPrice(product.price)}</div>
              <div className={styles.buyBoxPoints}>{calcPoints(product.price).toLocaleString()}pt</div>
              
              <div className={styles.buyBoxDivider} />
              
              <div className={styles.deliveryInfo}>
                <div className={styles.deliveryItem}>
                  <Truck size={16} />
                  <span>無料配送 <strong className={styles.highlight}>{getDeliveryDate()}</strong> にお届け</span>
                </div>
                <div className={styles.deliveryItem}>
                  <Clock size={16} />
                  <span>{deadlineText}</span>
                </div>
              </div>

              <div className={styles.buyBoxDivider} />

              <div className={styles.stockStatus}>
                {product.made_to_order === 1 ? (
                  <h4 className={styles.madeToOrder}>受注生産</h4>
                ) : product.stock > 0 ? (
                  <h4 className={styles.inStock}>在庫あり</h4>
                ) : (
                  <h4 className={styles.outStock}>在庫なし</h4>
                )}
              </div>

              {(product.made_to_order === 1 || product.stock > 0) && (
                <div className={styles.qtyContainer}>
                  <label htmlFor="qty">数量: </label>
                  <select
                    id="qty"
                    className={styles.qtySelect}
                    value={qty}
                    onChange={(e) => setQty(Number(e.target.value))}
                  >
                    {Array.from({ length: product.made_to_order === 1 ? 10 : Math.min(product.stock, 10) }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className={styles.actions}>
                <Button
                  size="lg"
                  fullWidth
                  className={styles.addToCartBtn}
                  onClick={handleAddToCart}
                  loading={addingCart}
                  disabled={product.made_to_order !== 1 && product.stock === 0}
                >
                  <ShoppingCart size={18} />
                  カートに入れる
                </Button>
                
                <Button
                  size="lg"
                  fullWidth
                  className={styles.buyNowBtn}
                  onClick={handleBuyNow}
                  loading={buyingNow}
                  disabled={product.made_to_order !== 1 && product.stock === 0}
                >
                  今すぐ買う
                </Button>
              </div>

              <div className={styles.buyBoxDivider} />

              </>}
              <div className={styles.buyBoxLinks}>
                <AddToList productId={product.id} />
              </div>

              <div className={styles.securityNote}>
                <Lock size={14} />
                <span>安全な仮想トランザクション</span>
              </div>

              <div className={styles.returnPolicy}>
                <Shield size={14} />
                <span>30日間の返品・交換保証</span>
              </div>
            </div>
          </div>
        </div>

        {/* Reviews */}
        <section className={styles.reviewSection} id="reviews">
          <div className={styles.reviewGrid}>
            <div className={styles.reviewSidebar}>
              <h2>カスタマーレビュー</h2>
              <div className={styles.reviewSummary}>
                <div className={styles.summaryStars}>
                  <StarRating rating={product.rating} size={24} />
                  <span className={styles.summaryScore}>{product.rating.toFixed(1)}</span>
                </div>
                <p className={styles.summaryCount}>星5つ中の{product.rating.toFixed(1)}</p>
                <p className={styles.summaryTotal}>{product.review_count.toLocaleString('ja-JP')}件の評価</p>
              </div>

              {/* 星ごとの内訳は、書かれたレビューがあるときだけ出す（0件で全部0%と出ると評価と矛盾するため） */}
              {reviews.length > 0 && (
                <div className={styles.starBars}>
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = reviews.filter((r) => r.rating === star).length;
                    const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
                    return (
                      <button
                        type="button"
                        key={star}
                        className={styles.starBarRow}
                        aria-pressed={starFilter === star}
                        disabled={count === 0}
                        onClick={() => setStarFilter(starFilter === star ? 0 : star)}
                        aria-label={`星${star}つのレビュー ${count}件 ${pct}%${starFilter === star ? '（絞り込み中。押すと解除）' : 'に絞り込む'}`}
                      >
                        <span className={styles.starBarLabel}>星{star}つ</span>
                        <span className={styles.starBarTrack}>
                          <span className={styles.starBarFill} style={{ width: `${pct}%` }} />
                        </span>
                        <span className={styles.starBarPct}>{pct}%</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Review CTA */}
              <div className={styles.reviewCta}>
                <h3>レビューを書く</h3>
                {!user ? (
                  <p className={styles.reviewCtaHint}>レビューを投稿するには<Link to="/">ログイン</Link>が必要です</p>
                ) : alreadyReviewed ? (
                  <div className={styles.reviewedBadge}>
                    <CheckCircle size={16} />
                    <span>レビュー済み</span>
                  </div>
                ) : !eligibleOrderId ? (
                  <p className={styles.reviewCtaHint}>この商品を購入するとレビューを書けます</p>
                ) : showReviewForm ? null : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setShowReviewForm(true)}
                  >
                    <Edit3 size={14} /> レビューを書く
                  </Button>
                )}
              </div>
            </div>

            <div className={styles.reviewContent}>
              {/* Review Form */}
              {showReviewForm && eligibleOrderId && !alreadyReviewed && (
                <form className={styles.reviewForm} onSubmit={handleReviewSubmit}>
                  <h3 className={styles.reviewFormTitle}>レビューを投稿する</h3>
                  <div className={styles.reviewFormField}>
                    <label className={styles.reviewFormLabel}>総合評価 <span className={styles.required}>*</span></label>
                    <StarInput value={reviewRating} onChange={setReviewRating} />
                  </div>
                  <div className={styles.reviewFormField}>
                    <label className={styles.reviewFormLabel}>タイトル</label>
                    <input
                      className={styles.reviewFormInput}
                      type="text"
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      placeholder="レビューの見出し（任意）"
                      maxLength={100}
                    />
                  </div>
                  <div className={styles.reviewFormField}>
                    <label className={styles.reviewFormLabel}>レビュー本文</label>
                    <textarea
                      className={styles.reviewFormTextarea}
                      value={reviewBody}
                      onChange={(e) => setReviewBody(e.target.value)}
                      placeholder="商品の使用感などを書いてください（任意）"
                      rows={4}
                    />
                  </div>
                  <div className={styles.reviewFormActions}>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setShowReviewForm(false)}>
                      キャンセル
                    </Button>
                    <Button type="submit" size="sm" loading={submittingReview}>
                      投稿する
                    </Button>
                  </div>
                </form>
              )}

              {reviews.length === 0 ? (
                <div className={styles.noReviewBox}>
                  <Shield size={32} className={styles.noReviewIcon} aria-hidden="true" />
                  <p>この商品のレビューは、まだ書かれていません。</p>
                  {user && eligibleOrderId && !alreadyReviewed && <p>購入済みの方は「レビューを書く」から最初のレビューを投稿できます。</p>}
                </div>
              ) : (
                <>
                <div className={styles.reviewTools}>
                  <p className={styles.reviewShown} role="status">
                    {starFilter ? <>星{starFilter}つのレビュー {shownReviews.length}件 <button type="button" onClick={() => setStarFilter(0)}>すべて表示</button></> : `${reviews.length}件のレビュー`}
                  </p>
                  <label className={styles.reviewSort}>
                    <span>並び替え</span>
                    <select value={reviewSort} onChange={(e) => setReviewSort(e.target.value as typeof reviewSort)}>
                      <option value="newest">新しい順</option>
                      <option value="helpful">役に立った順</option>
                      <option value="high">評価の高い順</option>
                      <option value="low">評価の低い順</option>
                    </select>
                  </label>
                </div>
                <div className={styles.reviewList}>
                  {shownReviews.map((r) => (
                    <div key={r.id} className={styles.reviewCard}>
                      <div className={styles.reviewUser}>
                        <div className={styles.userAvatar}>
                          {r.avatar_url ? (
                            <img src={r.avatar_url} alt={r.display_name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                          ) : (
                            <User size={16} />
                          )}
                        </div>
                        <span>{r.display_name ?? r.user?.display_name ?? '匿名ユーザー'}</span>
                      </div>
                      <div className={styles.reviewHeader}>
                        <StarRating rating={r.rating} size={14} />
                        {r.title && <h4 className={styles.reviewTitle}>{r.title}</h4>}
                      </div>
                      <span className={styles.reviewDate}>
                        {new Date(r.created_at).toLocaleDateString('ja-JP')} にレビュー済み
                      </span>
                      <span className={styles.verifiedBadge}>仮想購入者</span>
                      {r.body && <p className={styles.reviewBody}>{r.body}</p>}
                      <div className={styles.helpfulRow}>
                        {r.helpful > 0 && <span>{r.helpful.toLocaleString('ja-JP')}人のお客様がこれが役に立ったと考えています</span>}
                        {r.user_id !== user?.id && (
                          <button type="button" className={styles.helpfulBtn} aria-pressed={!!r.voted} disabled={votingId === r.id} onClick={() => toggleHelpful(r)}>
                            <ThumbsUp size={14} aria-hidden="true" fill={r.voted ? 'currentColor' : 'none'} />
                            {r.voted ? '役に立った（取り消す）' : '役に立った'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                </>
              )}
            </div>
          </div>
        </section>

        <RelatedShelves product={product} storeName={product.store_name || product.store?.store_name} brandColor={product.store_brand_color} />
        <RecentlyViewed exclude={product.id} />
      </div>

      {/* Mobile Sticky Footer */}
      {lane<0 && <div className={styles.mobileFooter}>
        <div className={styles.mobileFooterPrice}>{formatPrice(product.price)}</div>
        <button
          className={styles.mobileFooterBtn}
          onClick={handleAddToCart}
          disabled={addingCart || (product.made_to_order !== 1 && product.stock === 0)}
        >
          <ShoppingCart size={16} />
          カートに入れる
        </button>
        <button
          className={[styles.mobileFooterBtn, styles.mobileFooterBuy].join(' ')}
          onClick={handleBuyNow}
          disabled={buyingNow || (product.made_to_order !== 1 && product.stock === 0)}
        >
          今すぐ買う
        </button>
      </div>}
    </div>
  );
};
