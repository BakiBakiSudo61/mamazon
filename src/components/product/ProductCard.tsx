import { machineLane } from '../../../shared/scratch/catalog';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ImageOff, ShoppingCart, Star } from 'lucide-react';
import type { Product } from '../../types';
import { useCartStore } from '../../stores/cartStore';
import { useAuthStore } from '../../stores/authStore';
import { useUIStore } from '../../stores/uiStore';
import { Button } from '../ui/Button';
import { formatPrice } from '../../utils/price';
import styles from './ProductCard.module.css';

interface Props {
  product: Product;
  variant?: 'grid' | 'list';
}

function firstImage(value?: string): string | undefined {
  if (!value) return;
  try {
    const images: unknown = JSON.parse(value);
    if (Array.isArray(images) && typeof images[0] === 'string') return images[0];
  } catch { /* Invalid image data uses the card fallback. */ }
}

export function ProductCard({ product, variant = 'grid' }: Props) {
  const addItem = useCartStore((s) => s.addItem);
  const user = useAuthStore((s) => s.user);
  const addToast = useUIStore((s) => s.addToast);
  const [adding, setAdding] = useState(false);
  const [failedImage, setFailedImage] = useState<string>();
  const image = firstImage(product.images_json);
  const ticketOnly = machineLane(product.id)>=0;
  const outOfStock = product.stock === 0 && product.made_to_order !== 1;

  async function handleAddToCart() {
    if (!user) {
      addToast({ type: 'info', message: 'カートに追加するにはログインが必要です' });
      return;
    }
    setAdding(true);
    try {
      await addItem(product.id);
      addToast({ type: 'success', message: 'カートに追加しました' });
    } catch {
      addToast({ type: 'error', message: 'カートへの追加に失敗しました' });
    } finally {
      setAdding(false);
    }
  }

  return (
    <article className={`${styles.card} ${variant === 'list' ? styles.list : ''}`}>
      <div className={styles.imageWrap}>
        {image && image !== failedImage ? (
          <img src={image} alt="" width="320" height="240" className={styles.image} loading="lazy" decoding="async" onError={() => setFailedImage(image)} />
        ) : <ImageOff size={28} className={styles.placeholder} aria-label="画像なし" />}
        {product.is_featured === 1 && <span className={styles.featured}>注目</span>}
      </div>
      <div className={styles.body}>
        {product.store_name && <p className={styles.storeName}>{product.store_name}</p>}
        <h3 className={styles.name}><Link to={`/product/${product.id}`}>{product.name}</Link></h3>
        <div className={styles.rating}>
          {product.review_count > 0 ? <><Star size={14} fill="currentColor" aria-hidden="true" /><span>{product.rating.toFixed(1)} <span className={styles.reviewCount}>({product.review_count.toLocaleString('ja-JP')})</span></span></> : <span className={styles.reviewCount}>レビューなし</span>}
        </div>
        <p className={styles.price}>{ticketOnly?'専用チケット1枚':formatPrice(product.price)}</p>
        {ticketOnly ? <Link to={'/product/'+product.id}>チケット交換へ</Link> : <Button
          type="button"
          size="sm"
          fullWidth
          onClick={handleAddToCart}
          loading={adding}
          disabled={outOfStock}
          aria-label={outOfStock ? `${product.name}は在庫切れ` : `${product.name}をカートに入れる`}
          aria-busy={adding}
          className={styles.cartBtn}
        >
          {!outOfStock && <ShoppingCart size={15} aria-hidden="true" />}
          {outOfStock ? '在庫切れ' : 'カートに入れる'}
        </Button>}
      </div>
    </article>
  );
}
