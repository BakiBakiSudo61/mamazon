import { machineLane } from '../../../shared/scratch/catalog';
import { calcTieredPoints } from '../../../shared/points';
import type { Env, SessionData } from '../types';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

interface CartItem {
  product_id: string;
  quantity: number;
}

async function ensurePointsSchema(env: Env) {
  try {
    await env.DB.prepare(`ALTER TABLE users ADD COLUMN points TEXT DEFAULT '0'`).run();
  } catch (_) { /* column already exists */ }
  try {
    await env.DB.prepare(`UPDATE users SET points = '0' WHERE points IS NULL OR points = ''`).run();
  } catch (_) { /* ignore */ }
  try {
    await env.DB.prepare(`ALTER TABLE orders ADD COLUMN earned_points TEXT DEFAULT '0'`).run();
  } catch (_) { /* column already exists */ }
  try {
    await env.DB.prepare(`ALTER TABLE orders ADD COLUMN used_points TEXT DEFAULT '0'`).run();
  } catch (_) { /* column already exists */ }
}

export async function handleOrders(
  path: string,
  request: Request,
  env: Env,
  session: SessionData
): Promise<Response | null> {
  await ensurePointsSchema(env);
  // POST /orders
  if (path === '/orders' && request.method === 'POST') {
    const body = await request.json() as {
      items: CartItem[];
      payment_method: string;
      shipping_addr: object;
      /** 使うポイント（1pt = 1円）。数字の文字列 */
      use_points?: string;
    };

    if (!body.items?.length) return json({ error: '商品が選択されていません' }, 400);

    if (body.payment_method === 'scratch_ticket' || body.items.some(item => machineLane(item.product_id) >= 0)) return json({error:'自動削り機は商品ページでチケットと引き換えてください'},400);

    // Calculate total and validate stock
    let total = 0n;
    for (const item of body.items) {
      const product = await env.DB.prepare(
        'SELECT price, stock, made_to_order FROM products WHERE id = ?'
      ).bind(item.product_id).first<{ price: string; stock: number; made_to_order: number }>();

      if (!product) return json({ error: `商品が見つかりません: ${item.product_id}` }, 400);
      if (!product.made_to_order && product.stock < item.quantity) return json({ error: '在庫が不足しています' }, 400);
      total += BigInt(product.price) * BigInt(item.quantity);
    }

    // Check buyer balance（ポイントを使う分は残高から引かない）
    const buyer = await env.DB.prepare('SELECT balance, points FROM users WHERE id = ?')
      .bind(session.userId).first<{ balance: string; points: string | null }>();
    if (!buyer) return json({ error: 'ユーザーが見つかりません' }, 400);
    const ownedPoints = BigInt(buyer.points || '0');
    const requested = /^\d{1,30}$/.test(body.use_points ?? '') ? BigInt(body.use_points!) : 0n;
    if (requested > ownedPoints) return json({ error: 'ポイントが足りません' }, 400);
    const usedPoints = requested > total ? total : requested;
    const paid = total - usedPoints;
    if (BigInt(buyer.balance) < paid) {
      return json({ error: '残高が不足しています' }, 400);
    }

    const orderId = `ARC-2026-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    // Deduct buyer balance
    const newBuyerBalance = (BigInt(buyer.balance) - paid).toString();
    await env.DB.prepare('UPDATE users SET balance = ?, points = ? WHERE id = ?')
      .bind(newBuyerBalance, (ownedPoints - usedPoints).toString(), session.userId).run();

    // Insert order
    await env.DB.prepare(
      `INSERT INTO orders (id, buyer_user_id, total_amount, payment_method, shipping_addr, used_points)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(orderId, session.userId, total.toString(), body.payment_method, JSON.stringify(body.shipping_addr), usedPoints.toString()).run();

    // Insert order items & update stock/sales
    for (const item of body.items) {
      const itemId = crypto.randomUUID();
      const product = await env.DB.prepare(
        'SELECT price, store_id FROM products WHERE id = ?'
      ).bind(item.product_id).first<{ price: string; store_id: string }>();

      if (!product) continue;

      const unitPrice = BigInt(product.price);

      await env.DB.prepare(
        `INSERT INTO order_items (id, order_id, product_id, quantity, unit_price)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(itemId, orderId, item.product_id, item.quantity, product.price).run();

      await env.DB.prepare('UPDATE products SET stock = stock - ? WHERE id = ?')
        .bind(item.quantity, item.product_id).run();

      // Credit seller
      const storeOwner = await env.DB.prepare('SELECT owner_user_id, s.id as sid FROM stores s WHERE s.id = ?')
        .bind(product.store_id).first<{ owner_user_id: string }>();
      if (storeOwner) {
        const sellerRow = await env.DB.prepare('SELECT balance FROM users WHERE id = ?')
          .bind(storeOwner.owner_user_id).first<{ balance: string }>();
        const sellerBalance = sellerRow ? BigInt(sellerRow.balance) : 0n;
        const newSellerBalance = (sellerBalance + unitPrice * BigInt(item.quantity)).toString();
        await env.DB.prepare('UPDATE users SET balance = ? WHERE id = ?')
          .bind(newSellerBalance, storeOwner.owner_user_id).run();
        await env.DB.prepare('UPDATE stores SET sales_count = sales_count + 1 WHERE id = ?')
          .bind(product.store_id).run();
      }
    }

    // Award tiered points to buyer（ポイントで払った分にはポイントを付けない）
    const earnedPoints = calcTieredPoints(paid);
    if (earnedPoints > 0n) {
      const buyerPoints = await env.DB.prepare('SELECT points FROM users WHERE id = ?')
        .bind(session.userId).first<{ points: string }>();
      const currentPoints = buyerPoints ? BigInt(buyerPoints.points || '0') : 0n;
      const newPoints = (currentPoints + earnedPoints).toString();
      await env.DB.prepare('UPDATE users SET points = ? WHERE id = ?')
        .bind(newPoints, session.userId).run();
      await env.DB.prepare('UPDATE orders SET earned_points = ? WHERE id = ?')
        .bind(earnedPoints.toString(), orderId).run();
    }

    // Clear cart
    await env.CARTS.delete(`cart:${session.userId}`);

    const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
    return json(order, 201);
  }

  // GET /orders/:id
  const orderMatch = path.match(/^\/orders\/([^/]+)$/);
  if (orderMatch && request.method === 'GET') {
    const orderId = orderMatch[1];
    const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ? AND buyer_user_id = ?')
      .bind(orderId, session.userId).first<Record<string, unknown>>();
    if (!order) return json({ error: '注文が見つかりません' }, 404);
    const items = await env.DB.prepare(
      `SELECT oi.*, p.name, p.images_json FROM order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = ?`
    ).bind(orderId).all();
    return json({ ...order, items: items.results });
  }

  // GET /users/me/orders
  if (path === '/users/me/orders' && request.method === 'GET') {
    const rows = await env.DB.prepare(
      `SELECT o.*, (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) as item_count
       FROM orders o WHERE o.buyer_user_id = ? ORDER BY o.created_at DESC`
    ).bind(session.userId).all<Record<string, unknown>>();
    return json({ orders: rows.results });
  }

  // GET /users/me/collection
  if (path === '/users/me/collection' && request.method === 'GET') {
    const rows = await env.DB.prepare(`
      SELECT p.*, s.store_name, MIN(o.created_at) as purchased_at, SUM(oi.quantity) as total_qty
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      JOIN products p ON oi.product_id = p.id
      LEFT JOIN stores s ON p.store_id = s.id
      WHERE o.buyer_user_id = ? AND o.status != 'returned'
      GROUP BY p.id
      ORDER BY purchased_at DESC
    `).bind(session.userId).all();
    return json({ items: rows.results });
  }

  // POST /orders/:id/return
  const returnMatch = path.match(/^\/orders\/([^/]+)\/return$/);
  if (returnMatch && request.method === 'POST') {
    const orderId = returnMatch[1];
    const order = await env.DB.prepare(
      'SELECT * FROM orders WHERE id = ? AND buyer_user_id = ?'
    ).bind(orderId, session.userId).first<{ id: string; status: string; payment_method: string; total_amount: string; buyer_user_id: string; created_at: string }>();

    if (!order) return json({ error: '注文が見つかりません' }, 404);
    if (order.payment_method === 'scratch_ticket') {
      await env.DB.prepare("UPDATE orders SET status='returned', updated_at=datetime('now') WHERE id=? AND buyer_user_id=? AND status='delivered'").bind(order.id,session.userId).run();
      return json(await env.DB.prepare('SELECT * FROM orders WHERE id=? AND buyer_user_id=?').bind(order.id,session.userId).first());
    }
    // 配達完了かどうかは created_at からの経過時間で判断（DB status は 'ordered' のまま）
    const isoStr = order.created_at.replace(' ', 'T') + 'Z';
    const elapsedSec = (Date.now() - new Date(isoStr).getTime()) / 1000;
    const isDelivered = order.status === 'delivered' || (order.status !== 'returned' && elapsedSec >= 4);
    if (!isDelivered) {
      return json({ error: '配達完了後の注文のみ返品できます' }, 400);
    }

    const items = await env.DB.prepare(
      `SELECT oi.product_id, oi.quantity, oi.unit_price, p.store_id
       FROM order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = ?`
    ).bind(orderId).all<{ product_id: string; quantity: number; unit_price: string; store_id: string }>();

    // Refund buyer
    const buyer = await env.DB.prepare('SELECT balance FROM users WHERE id = ?')
      .bind(session.userId).first<{ balance: string }>();
    // ポイントで払った分はポイントで、残りは残高で返す
    const usedRow = await env.DB.prepare('SELECT used_points FROM orders WHERE id = ?').bind(orderId).first<{ used_points: string | null }>();
    const usedPoints = BigInt(usedRow?.used_points || '0');
    const refundAmount = BigInt(order.total_amount) - usedPoints;
    const newBuyerBalance = ((buyer ? BigInt(buyer.balance) : 0n) + refundAmount).toString();
    await env.DB.prepare('UPDATE users SET balance = ? WHERE id = ?')
      .bind(newBuyerBalance, session.userId).run();

    // Restore stock & deduct seller for each item
    for (const item of items.results) {
      await env.DB.prepare('UPDATE products SET stock = stock + ? WHERE id = ?')
        .bind(item.quantity, item.product_id).run();

      if (item.store_id) {
        const storeOwner = await env.DB.prepare('SELECT owner_user_id FROM stores WHERE id = ?')
          .bind(item.store_id).first<{ owner_user_id: string }>();
        if (storeOwner) {
          const sellerRow = await env.DB.prepare('SELECT balance FROM users WHERE id = ?')
            .bind(storeOwner.owner_user_id).first<{ balance: string }>();
          const sellerBalance = sellerRow ? BigInt(sellerRow.balance) : 0n;
          const deduct = BigInt(item.unit_price) * BigInt(item.quantity);
          const newSellerBalance = (sellerBalance - deduct).toString();
          await env.DB.prepare('UPDATE users SET balance = ? WHERE id = ?')
            .bind(newSellerBalance, storeOwner.owner_user_id).run();
          await env.DB.prepare('UPDATE stores SET sales_count = MAX(0, sales_count - 1) WHERE id = ?')
            .bind(item.store_id).run();
        }
      }
    }

    // Deduct earned points from buyer
    const orderWithPoints = await env.DB.prepare('SELECT earned_points FROM orders WHERE id = ?')
      .bind(orderId).first<{ earned_points: string }>();
    const earnedPoints = BigInt(orderWithPoints?.earned_points || '0');
    if (earnedPoints > 0n || usedPoints > 0n) {
      const buyerPts = await env.DB.prepare('SELECT points FROM users WHERE id = ?')
        .bind(session.userId).first<{ points: string }>();
      const currentPts = buyerPts ? BigInt(buyerPts.points || '0') : 0n;
      const newPts = (currentPts - earnedPoints + usedPoints).toString(); // can go negative
      await env.DB.prepare('UPDATE users SET points = ? WHERE id = ?')
        .bind(newPts, session.userId).run();
    }

    // Mark order as returned
    await env.DB.prepare("UPDATE orders SET status = 'returned', updated_at = datetime('now') WHERE id = ?")
      .bind(orderId).run();

    const updated = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
    return json(updated);
  }

  return null;
}
