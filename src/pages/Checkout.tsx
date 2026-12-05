import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ordersApi } from '../api/orders';
import { useCartStore } from '../stores/cartStore';
import { useAuthStore } from '../stores/authStore';
import { useUIStore } from '../stores/uiStore';
import { Button } from '../components/ui/Button';
import { formatPrice, multiplyPrice } from '../utils/price';
import { pointsForPrice } from '../../shared/points';
import styles from './Checkout.module.css';

/** 架空の配送先（個人情報は集めない）。選んだものがそのまま注文に記録される */
const fakeAddresses = [
  { id: 'home', label: '自宅', zip: '000-0001', prefecture: '東京都', city: '架空区', line1: '夢見町1-2-3', line2: 'メゾン架空 101' },
  { id: 'office', label: '職場', zip: '000-0002', prefecture: '大阪府', city: '仮想市', line1: '電脳通4-5-6', line2: 'デジタルビル 7F' },
  { id: 'locker', label: '宅配ロッカー', zip: '000-0003', prefecture: '北海道', city: '想像町', line1: 'まぼろし駅前 Mamazonロッカー', line2: '' },
] as const;

export const Checkout: React.FC = () => {
  const navigate = useNavigate();
  const { items, totalPrice, clearCart } = useCartStore();
  const user = useAuthStore((s) => s.user);
  const addToast = useUIStore((s) => s.addToast);
  const [submitting, setSubmitting] = useState(false);
  const [payment, setPayment] = useState('mamazon_balance');
  const [addressId, setAddressId] = useState<string>(fakeAddresses[0].id);
  const [pointMode, setPointMode] = useState<'none' | 'all' | 'some'>('none');
  const [pointInput, setPointInput] = useState('');

  const handleOrder = async () => {
    setSubmitting(true);
    try {
      // 架空の住所だけを使い、個人情報は集めない
      const picked = fakeAddresses.find((a) => a.id === addressId) ?? fakeAddresses[0];
      const mockAddress = {
        zip: picked.zip,
        prefecture: picked.prefecture,
        city: picked.city,
        line1: picked.line1,
        line2: picked.line2,
        name: user?.display_name ?? 'ユーザー',
        phone: '000-0000-0000',
      };

      const order = await ordersApi.create({
        items,
        payment_method: payment,
        shipping_addr: mockAddress,
        use_points: usePoints > 0n ? usePoints.toString() : undefined,
      });
      await clearCart();
      // 残高とポイントが変わったので取り直す
      useAuthStore.getState().fetchMe().catch(() => {});
      navigate(`/checkout/complete?orderId=${order.id}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '注文に失敗しました';
      addToast({ type: 'error', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const subtotal = totalPrice();
  const toBig = (v: unknown) => { try { return BigInt(String(v ?? '0').replace(/[^0-9]/g, '') || '0'); } catch { return 0n; } };
  const total = toBig(subtotal);
  const ownedPoints = toBig(user?.points);
  const maxUsable = ownedPoints < total ? ownedPoints : total;
  const usePoints = pointMode === 'all' ? maxUsable : pointMode === 'some' ? (toBig(pointInput) > maxUsable ? maxUsable : toBig(pointInput)) : 0n;
  const payWithBalance = total - usePoints;
  const balance = toBig(user?.balance);
  const short = balance < payWithBalance;
  const earnedPoints = Number(pointsForPrice(payWithBalance));

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <div className={styles.steps}>
          <span className={styles.stepDone}>1. カート</span>
          <span className={styles.stepArrow}>›</span>
          <span className={styles.active}>2. 確認・注文</span>
        </div>

        <div className={styles.layout}>
          <div className={styles.confirm}>
            <h2>注文内容の確認</h2>
            <fieldset className={styles.section}>
              <legend>配送先</legend>
              <div className={styles.choices}>
                {fakeAddresses.map((a) => (
                  <label key={a.id} className={styles.choice}>
                    <input type="radio" name="address" value={a.id} checked={addressId === a.id} onChange={() => setAddressId(a.id)} />
                    <span>
                      <strong>{a.label}</strong>
                      <span className={styles.choiceSub}>〒{a.zip} {a.prefecture}{a.city}{a.line1}{a.line2 && ` ${a.line2}`}</span>
                    </span>
                  </label>
                ))}
              </div>
              <p className={styles.note}>架空の住所です。実際に商品は配送されません。</p>
            </fieldset>
            <fieldset className={styles.section}>
              <legend>支払い方法</legend>
              <label className={styles.radioLabel}>
                <input type="radio" value="mamazon_balance" checked={payment === 'mamazon_balance'} onChange={() => setPayment('mamazon_balance')} />
                Mamazon残高（残り {formatPrice(balance.toString())}）
              </label>
            </fieldset>
            <fieldset className={styles.section}>
              <legend>ポイント（保有 {Number(ownedPoints).toLocaleString('ja-JP')}pt・1pt＝1円）</legend>
              {ownedPoints === 0n ? (
                <p className={styles.note}>使えるポイントはまだありません。注文するとポイントが貯まります。</p>
              ) : (
                <div className={styles.choices}>
                  <label className={styles.radioLabel}>
                    <input type="radio" name="points" checked={pointMode === 'none'} onChange={() => setPointMode('none')} />使わない
                  </label>
                  <label className={styles.radioLabel}>
                    <input type="radio" name="points" checked={pointMode === 'all'} onChange={() => setPointMode('all')} />
                    使えるだけ使う（{Number(maxUsable).toLocaleString('ja-JP')}pt）
                  </label>
                  <label className={styles.radioLabel}>
                    <input type="radio" name="points" checked={pointMode === 'some'} onChange={() => setPointMode('some')} />一部を使う
                  </label>
                  {pointMode === 'some' && (
                    <label className={styles.pointInput}>
                      <span className={styles.srOnly}>使うポイント</span>
                      <input inputMode="numeric" autoComplete="off" value={pointInput} placeholder={`最大 ${Number(maxUsable).toLocaleString('ja-JP')}`} onChange={(e) => setPointInput(e.target.value.replace(/[^0-9]/g, ''))} />
                      <span>pt</span>
                    </label>
                  )}
                </div>
              )}
            </fieldset>
            <div className={styles.section}>
              <h3>注文商品</h3>
              {items.map((it) => (
                <div key={it.product_id} className={styles.orderItem}>
                  <span>{it.product?.name ?? it.product_id}</span>
                  <span>×{it.quantity}</span>
                  <span>{formatPrice(multiplyPrice(it.product?.price ?? '0', it.quantity))}</span>
                </div>
              ))}
            </div>
            {short && <p className={styles.shortMsg} role="alert">残高が{formatPrice((payWithBalance - balance).toString())}足りません。ポイントを使うか、ファイナンスで残高を増やしてください。</p>}
            <Button size="lg" fullWidth onClick={handleOrder} loading={submitting} disabled={short}>
              注文を確定する（{formatPrice(payWithBalance.toString())}）
            </Button>
          </div>

          {/* Summary sidebar */}
          <div className={styles.summary}>
            <h3>注文サマリー</h3>
            {items.map((it) => (
              <div key={it.product_id} className={styles.summaryItem}>
                <span className={styles.summaryName}>{it.product?.name ?? it.product_id}</span>
                <span>{formatPrice(multiplyPrice(it.product?.price ?? '0', it.quantity))}</span>
              </div>
            ))}
            <hr className={styles.divider} />
            <div className={styles.totalRow}>
              <span>商品の合計</span>
              <span>{formatPrice(subtotal)}</span>
            </div>
            {usePoints > 0n && (
              <div className={styles.totalRow}>
                <span>ポイント利用</span>
                <span>−{formatPrice(usePoints.toString())}</span>
              </div>
            )}
            <div className={styles.totalRow}>
              <span>お支払い（残高）</span>
              <span className={styles.totalAmt}>{formatPrice(payWithBalance.toString())}</span>
            </div>
            {earnedPoints > 0 && (
              <div className={styles.totalRow} style={{ color: '#f59e0b', fontSize: '0.88rem', fontWeight: 500 }}>
                <span>獲得予定ポイント</span>
                <span>{earnedPoints.toLocaleString()} pt</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
