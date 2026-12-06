import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2, ShoppingBag, ArrowRight, Clock } from 'lucide-react';
import { useCartStore } from '../stores/cartStore';
import { useUIStore } from '../stores/uiStore';
import { Button } from '../components/ui/Button';
import { formatPrice, multiplyPrice } from '../utils/price';
import { productsApi } from '../api/products';
import { RecentlyViewed } from '../components/product/RecentlyViewed';
import { useSavedStore } from '../stores/savedStore';
import type { Product } from '../types';
import styles from './Cart.module.css';

const PLACEHOLDER = 'https://placehold.co/80x80/1a1a2e/e0e0e0?text=?';

/** あとで買う商品。カートに戻すと一覧から外れる */
function SavedForLater() {
  const items = useSavedStore((s) => s.items);
  const remove = useSavedStore((s) => s.remove);
  const addItem = useCartStore((s) => s.addItem);
  const addToast = useUIStore((s) => s.addToast);
  const key = items.map((i) => i.id).join(',');
  const [loaded, setLoaded] = useState<{ key: string; products: Product[] }>();
  const [moving, setMoving] = useState<string>();

  useEffect(() => {
    if (!key) return;
    let current = true;
    productsApi.byIds(key.split(',')).then(({ products }) => { if (current) setLoaded({ key, products }); }, () => {});
    return () => { current = false; };
  }, [key]);

  if (!items.length) return null;
  const products = new Map((loaded?.products ?? []).map((p) => [p.id, p]));
  const moveToCart = async (id: string, quantity: number, name: string) => {
    setMoving(id);
    try {
      await addItem(id, quantity);
      remove(id);
      addToast({ type: 'success', message: `「${name}」をカートに戻しました` });
    } catch {
      addToast({ type: 'error', message: `「${name}」をカートに戻せませんでした。在庫を確認して、もう一度お試しください` });
    } finally {
      setMoving(undefined);
    }
  };

  return (
    <section className={styles.saved} aria-labelledby="saved-title">
      <h2 id="saved-title"><Clock size={18} aria-hidden="true" />あとで買う（{items.length}点）</h2>
      <ul className={styles.savedList}>
        {items.map(({ id, quantity }) => {
          const p = products.get(id);
          const name = p?.name ?? '商品';
          let img: string | undefined;
          try { img = p?.images_json ? JSON.parse(p.images_json)[0] : undefined; } catch { img = undefined; }
          return (
            <li key={id} className={styles.savedItem}>
              <Link to={`/product/${id}`}><img src={img || PLACEHOLDER} alt="" className={styles.itemImage} /></Link>
              <div className={styles.itemInfo}>
                <Link to={`/product/${id}`} className={styles.itemName}>{p ? name : '読み込み中…'}</Link>
                {p && <span className={styles.itemPrice}>{formatPrice(p.price)} × {quantity}</span>}
              </div>
              <div className={styles.savedActions}>
                <button type="button" className={styles.textBtn} onClick={() => moveToCart(id, quantity, name)} disabled={moving === id}>カートに戻す</button>
                <button type="button" className={styles.textBtn} onClick={() => remove(id)}>削除</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export const Cart: React.FC = () => {
  const { items, updateItem, removeItem, addItem, totalPrice, loading } = useCartStore();
  const addToast = useUIStore((s) => s.addToast);
  const saveForLater = useSavedStore((s) => s.save);
  const navigate = useNavigate();

  const handleSaveForLater = async (productId: string, name: string, quantity: number) => {
    try {
      await removeItem(productId);
      saveForLater(productId, quantity);
      addToast({ type: 'info', message: `「${name}」をあとで買うに移しました` });
    } catch {
      addToast({ type: 'error', message: `「${name}」を移せませんでした。通信状況を確認して、もう一度お試しください` });
    }
  };

  // 削除はすぐ実行し、トーストから元に戻せるようにする（確認ダイアログは挟まない）
  const handleRemove = async (productId: string, name: string, quantity: number) => {
    try {
      await removeItem(productId);
      addToast({
        type: 'info',
        message: `「${name}」をカートから削除しました`,
        action: {
          label: '元に戻す',
          onClick: () => {
            addItem(productId, quantity).catch(() =>
              addToast({ type: 'error', message: `「${name}」をカートに戻せませんでした。商品ページからもう一度追加してください` }),
            );
          },
        },
      });
    } catch {
      addToast({ type: 'error', message: `「${name}」を削除できませんでした。通信状況を確認して、もう一度お試しください` });
    }
  };

  if (items.length === 0) {
    return (
      <div className={styles.empty}>
        <ShoppingBag size={64} opacity={0.3} />
        <h2>カートは空です</h2>
        <p>商品を探してカートに追加しましょう</p>
        <Button onClick={() => navigate('/home')}>ショッピングを続ける</Button>
        <div className={styles.emptyExtra}>
          <SavedForLater />
          <RecentlyViewed />
        </div>
      </div>
    );
  }

  const subtotal = totalPrice();

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <h1 className={styles.title}>ショッピングカート</h1>

        <div className={styles.layout}>
          <div className={styles.itemList}>
            {items.map((item) => {
              const images = item.product?.images_json ? JSON.parse(item.product.images_json) : [];
              const img = images[0] || PLACEHOLDER;
              return (
                <div key={item.product_id} className={styles.item}>
                  <Link to={`/product/${item.product_id}`}>
                    <img src={img} alt={item.product?.name} className={styles.itemImage} />
                  </Link>
                  <div className={styles.itemInfo}>
                    <Link to={`/product/${item.product_id}`} className={styles.itemName}>
                      {item.product?.name ?? item.product_id}
                    </Link>
                    <span className={styles.itemCategory}>{item.product?.category}</span>
                    <span className={styles.itemPrice}>{formatPrice(item.product?.price ?? '0')}</span>
                  </div>
                  <div className={styles.itemControls}>
                    <select
                      className={styles.qtySelect}
                      aria-label={`${item.product?.name ?? '商品'}の数量`}
                      value={item.quantity}
                      onChange={(e) => updateItem(item.product_id, Number(e.target.value))}
                      disabled={loading}
                    >
                      {Array.from({ length: Math.min(item.product?.made_to_order === 1 ? 10 : (item.product?.stock ?? 10), 10) }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                    <span className={styles.lineTotal}>
                      {formatPrice(multiplyPrice(item.product?.price ?? '0', item.quantity))}
                    </span>
                    <button
                      className={styles.textBtn}
                      type="button"
                      onClick={() => handleSaveForLater(item.product_id, item.product?.name ?? '商品', item.quantity)}
                      disabled={loading}
                    >
                      あとで買う
                    </button>
                    <button
                      className={styles.removeBtn}
                      type="button"
                      onClick={() => handleRemove(item.product_id, item.product?.name ?? '商品', item.quantity)}
                      disabled={loading}
                      aria-label={`${item.product?.name ?? '商品'}をカートから削除`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
            <SavedForLater />
          </div>

          <div className={styles.summary}>
            <h2>注文サマリー</h2>
            <div className={styles.summaryRow}>
              <span>小計</span>
              <span>{formatPrice(subtotal.toString())}</span>
            </div>
            <div className={styles.summaryRow}>
              <span>送料</span>
              <span className={styles.free}>無料（架空）</span>
            </div>
            <hr className={styles.divider} />
            <div className={[styles.summaryRow, styles.total].join(' ')}>
              <span>合計</span>
              <span>{formatPrice(subtotal.toString())}</span>
            </div>
            <Button
              size="lg"
              fullWidth
              onClick={() => navigate('/checkout/shipping')}
            >
              レジに進む <ArrowRight size={16} />
            </Button>
            <Link to="/home" className={styles.continueLink}>ショッピングを続ける</Link>
          </div>
        </div>
        <RecentlyViewed />
      </div>
    </div>
  );
};
