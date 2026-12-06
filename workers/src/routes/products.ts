import type { Env } from '../types';
import type { SessionData } from '../types';

/** HTMLタグとスクリプトを除去する最小サニタイザー */
function sanitizeText(input: unknown, maxLen = 1000): string | null {
  if (input === null || input === undefined) return null;
  return String(input)
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .trim()
    .slice(0, maxLen) || null;
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function handleProducts(
  path: string,
  request: Request,
  env: Env,
  session: SessionData | null
): Promise<Response | null> {
  const url = new URL(request.url);

  // GET /products
  if (path === '/products' && request.method === 'GET') {
    const page = parseInt(url.searchParams.get('page') ?? '1');
    const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '24'), 48);
    const offset = (page - 1) * limit;
    const category = url.searchParams.get('category');
    const q = url.searchParams.get('q');
    const sort = url.searchParams.get('sort') ?? 'newest';

    let where = 'WHERE 1=1';
    const bindings: unknown[] = [];

    if (category) { where += ' AND p.category = ?'; bindings.push(category); }
    if (q) { where += ' AND (p.name LIKE ? OR p.description LIKE ?)'; bindings.push(`%${q}%`, `%${q}%`); }
    // ストア一覧の絞り込み候補は、キーワードとカテゴリだけで数える
    const baseWhere = where;
    const baseBindings = [...bindings];

    // Prices are non-negative integer strings and can exceed SQLite's integer range.
    const priceDigits = "LTRIM(p.price, '0')";
    // 価格は TEXT なので「桁数 → 文字列」で大小を比べる
    const priceBound = (raw: string | null, op: '>=' | '<=') => {
      const digits = (raw ?? '').replace(/\D/g, '').replace(/^0+/, '');
      if (!digits && op === '>=') return;
      const v = digits || '0';
      const strict = op === '>=' ? '>' : '<';
      where += ` AND (LENGTH(${priceDigits}) ${strict} ? OR (LENGTH(${priceDigits}) = ? AND ${priceDigits} ${op} ?))`;
      bindings.push(v === '0' ? 0 : v.length, v === '0' ? 0 : v.length, v === '0' ? '' : v);
    };
    priceBound(url.searchParams.get('min_price'), '>=');
    if (url.searchParams.get('max_price')) priceBound(url.searchParams.get('max_price'), '<=');
    const minRating = Number(url.searchParams.get('min_rating'));
    if (minRating >= 1 && minRating <= 5) { where += ' AND p.review_count > 0 AND p.rating >= ?'; bindings.push(minRating); }
    const conditions = (url.searchParams.get('condition') ?? '').split(',').filter((c) => /^[a-z_]{1,20}$/.test(c)).slice(0, 8);
    if (conditions.length) { where += ` AND p.condition IN (${conditions.map(() => '?').join(',')})`; bindings.push(...conditions); }
    if (url.searchParams.get('in_stock') === '1') where += ' AND (p.stock > 0 OR p.made_to_order = 1)';
    const store = url.searchParams.get('store');
    if (store) { where += ' AND p.store_id = ?'; bindings.push(store); }
    const orderMap: Record<string, string> = {
      newest: 'p.created_at DESC',
      price_asc: `LENGTH(${priceDigits}) ASC, ${priceDigits} ASC`,
      price_desc: `LENGTH(${priceDigits}) DESC, ${priceDigits} DESC`,
      rating: 'p.rating DESC',
    };
    const orderBy = orderMap[sort] ?? orderMap.newest;

    let rows;
    if (sort === 'recent_bought') {
      rows = await env.DB.prepare(
        `SELECT p.*, s.store_name, MAX(o.created_at) as last_bought
         FROM products p
         LEFT JOIN stores s ON p.store_id = s.id
         JOIN order_items oi ON p.id = oi.product_id
         JOIN orders o ON oi.order_id = o.id
         ${where}
         GROUP BY p.id
         ORDER BY last_bought DESC LIMIT ? OFFSET ?`
      ).bind(...bindings, limit, offset).all();
    } else {
      rows = await env.DB.prepare(
        `SELECT p.*, s.store_name FROM products p
         LEFT JOIN stores s ON p.store_id = s.id
         ${where} ORDER BY ${orderBy}, p.id ASC LIMIT ? OFFSET ?`
      ).bind(...bindings, limit, offset).all();
    }

    const countRow = await env.DB.prepare(
      `SELECT COUNT(*) as total FROM products p ${where}`
    ).bind(...bindings).first<{ total: number }>();

    if (url.searchParams.get('facets') !== '1') return json({ products: rows.results, total: countRow?.total ?? 0 });
    const stores = await env.DB.prepare(
      `SELECT s.id, s.store_name, COUNT(*) AS count FROM products p JOIN stores s ON p.store_id = s.id
       ${baseWhere} GROUP BY s.id ORDER BY count DESC, s.store_name LIMIT 30`
    ).bind(...baseBindings).all();
    return json({ products: rows.results, total: countRow?.total ?? 0, stores: stores.results });
  }

  // GET /products/search?q= — ヘッダー検索の候補（商品名とカテゴリ）
  if (path === '/products/search' && request.method === 'GET') {
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60);
    if (!q) return json({ products: [], categories: [] });
    const like = `%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`;
    const [products, categories] = await env.DB.batch([
      env.DB.prepare(
        `SELECT p.id, p.name, p.price, p.images_json, p.category FROM products p
         WHERE p.name LIKE ? ESCAPE '\\'
         ORDER BY (p.name LIKE ? ESCAPE '\\') DESC, p.review_count DESC, p.rating DESC LIMIT 6`
      ).bind(like, `${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`),
      env.DB.prepare(
        `SELECT category, COUNT(*) AS count FROM products
         WHERE category IS NOT NULL AND (category LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')
         GROUP BY category ORDER BY count DESC LIMIT 3`
      ).bind(like, like),
    ]);
    return json({ products: products.results, categories: categories.results });
  }

  // GET /products/discover — ホームの「おすすめ棚」。カテゴリ・ストア・テーマ別の棚を、ランダムな商品で返す
  if (path === '/products/discover' && request.method === 'GET') {
    return json(await discover(env, url));
  }

  // GET /products/by-ids?ids=a,b,c — 指定した順に商品カードの情報を返す（最近チェックした商品・リスト用）
  if (path === '/products/by-ids' && request.method === 'GET') {
    const ids = [...new Set((url.searchParams.get('ids') ?? '').split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 60);
    if (!ids.length) return json({ products: [] });
    const rows = await env.DB.prepare(
      `SELECT ${CARD_COLUMNS} FROM products p LEFT JOIN stores s ON p.store_id = s.id
       WHERE p.id IN (${ids.map(() => '?').join(',')})`
    ).bind(...ids).all<{ id: string }>();
    const byId = new Map(rows.results.map((r) => [r.id, r]));
    return json({ products: ids.map((id) => byId.get(id)).filter(Boolean) });
  }

  // GET /products/:id/related — 同じカテゴリ・同じストア・一緒に購入された商品
  const relatedMatch = path.match(/^\/products\/([^/]+)\/related$/);
  if (relatedMatch && request.method === 'GET') {
    const id = relatedMatch[1];
    const base = await env.DB.prepare('SELECT category, store_id FROM products WHERE id = ?').bind(id).first<{ category: string; store_id: string }>();
    if (!base) return json({ error: '商品が見つかりません' }, 404);
    const [category, store, together] = await env.DB.batch([
      env.DB.prepare(
        `SELECT ${CARD_COLUMNS} FROM products p LEFT JOIN stores s ON p.store_id = s.id
         WHERE p.category = ? AND p.id != ? ORDER BY p.rating DESC, p.review_count DESC, p.id LIMIT 16`
      ).bind(base.category, id),
      env.DB.prepare(
        `SELECT ${CARD_COLUMNS} FROM products p LEFT JOIN stores s ON p.store_id = s.id
         WHERE p.store_id = ? AND p.id != ? ORDER BY RANDOM() LIMIT 16`
      ).bind(base.store_id, id),
      // 同じ注文に入っていた商品を、一緒に買われた回数の多い順に
      env.DB.prepare(
        `SELECT ${CARD_COLUMNS}, COUNT(*) AS together FROM order_items a
         JOIN order_items b ON b.order_id = a.order_id AND b.product_id != a.product_id
         JOIN products p ON p.id = b.product_id LEFT JOIN stores s ON p.store_id = s.id
         WHERE a.product_id = ? GROUP BY p.id ORDER BY together DESC, p.rating DESC LIMIT 16`
      ).bind(id),
    ]);
    return json({ category: category.results, store: store.results, together: together.results });
  }

  // GET /products/:id
  const productMatch = path.match(/^\/products\/([^/]+)$/);
  if (productMatch && request.method === 'GET') {
    const id = productMatch[1];
    const product = await env.DB.prepare(
      `SELECT p.*, s.store_name, s.rating as store_rating, s.sales_count as store_sales_count, s.brand_color as store_brand_color
       FROM products p LEFT JOIN stores s ON p.store_id = s.id
       WHERE p.id = ?`
    ).bind(id).first();
    if (!product) return json({ error: '商品が見つかりません' }, 404);
    return json(product);
  }

  // GET /products/:id/reviews — 役に立った数と、自分が投票済みかを付けて返す
  const reviewsMatch = path.match(/^\/products\/([^/]+)\/reviews$/);
  if (reviewsMatch && request.method === 'GET') {
    const productId = reviewsMatch[1];
    const rows = await env.DB.prepare(
      `SELECT r.*, u.display_name, u.avatar_url,
         (SELECT COUNT(*) FROM review_votes v WHERE v.review_id = r.id) AS helpful,
         EXISTS(SELECT 1 FROM review_votes v WHERE v.review_id = r.id AND v.user_id = ?) AS voted
       FROM reviews r
       LEFT JOIN users u ON r.user_id = u.id
       WHERE r.product_id = ? ORDER BY r.created_at DESC`
    ).bind(session?.userId ?? '', productId).all();
    return json({ reviews: rows.results });
  }

  // POST /reviews/:id/helpful — 役に立った（もう一度押すと取り消し）
  const helpfulMatch = path.match(/^\/reviews\/([^/]+)\/helpful$/);
  if (helpfulMatch && request.method === 'POST') {
    if (!session) return json({ error: 'ログインが必要です' }, 401);
    const reviewId = helpfulMatch[1];
    const review = await env.DB.prepare('SELECT user_id FROM reviews WHERE id = ?').bind(reviewId).first<{ user_id: string }>();
    if (!review) return json({ error: 'レビューが見つかりません' }, 404);
    if (review.user_id === session.userId) return json({ error: '自分のレビューには投票できません' }, 400);
    const del = await env.DB.prepare('DELETE FROM review_votes WHERE review_id = ? AND user_id = ?').bind(reviewId, session.userId).run();
    const voted = !(del.meta.changes > 0);
    if (voted) await env.DB.prepare('INSERT OR IGNORE INTO review_votes (review_id, user_id) VALUES (?, ?)').bind(reviewId, session.userId).run();
    const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM review_votes WHERE review_id = ?').bind(reviewId).first<{ n: number }>();
    await env.DB.prepare('UPDATE reviews SET helpful = ? WHERE id = ?').bind(row?.n ?? 0, reviewId).run();
    return json({ helpful: row?.n ?? 0, voted });
  }

  // GET /products/:id/review-eligibility (auth required)
  const eligibilityMatch = path.match(/^\/products\/([^/]+)\/review-eligibility$/);
  if (eligibilityMatch && request.method === 'GET') {
    if (!session) return json({ eligible: false, order_id: null, already_reviewed: false });
    const productId = eligibilityMatch[1];
    const [orderRow, reviewRow] = await Promise.all([
      env.DB.prepare(
        `SELECT oi.order_id FROM order_items oi
         JOIN orders o ON oi.order_id = o.id
         WHERE oi.product_id = ? AND o.buyer_user_id = ?
         LIMIT 1`
      ).bind(productId, session.userId).first<{ order_id: string }>(),
      env.DB.prepare(
        `SELECT id, rating, title, body FROM reviews WHERE product_id = ? AND user_id = ?`
      ).bind(productId, session.userId).first(),
    ]);
    return json({
      eligible: !!orderRow,
      order_id: orderRow?.order_id ?? null,
      already_reviewed: !!reviewRow,
      my_review: reviewRow ?? null,
    });
  }

  // POST /products/:id/reviews (auth required)
  if (reviewsMatch && request.method === 'POST') {
    if (!session) return json({ error: '認証が必要です' }, 401);
    const productId = reviewsMatch[1];
    const body = await request.json() as {
      rating: number; title?: string; body?: string; order_id: string;
    };
    if (!body.rating || body.rating < 1 || body.rating > 5) {
      return json({ error: '評価は1〜5で指定してください' }, 400);
    }

    // 重複チェック
    const existing = await env.DB.prepare(
      'SELECT id FROM reviews WHERE product_id = ? AND user_id = ?'
    ).bind(productId, session.userId).first();
    if (existing) return json({ error: 'すでにレビューを投稿済みです' }, 409);

    // 購入チェック
    const orderRow = await env.DB.prepare(
      `SELECT oi.order_id FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       WHERE oi.product_id = ? AND o.buyer_user_id = ? LIMIT 1`
    ).bind(productId, session.userId).first<{ order_id: string }>();
    if (!orderRow) return json({ error: 'この商品を購入した後にレビューできます' }, 403);

    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO reviews (id, product_id, user_id, order_id, rating, title, body)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, productId, session.userId, orderRow.order_id, body.rating, sanitizeText(body.title, 100), sanitizeText(body.body, 2000)).run();

    await env.DB.prepare(`
      UPDATE products SET
        rating = (SELECT AVG(rating) FROM reviews WHERE product_id = ?),
        review_count = (SELECT COUNT(*) FROM reviews WHERE product_id = ?)
      WHERE id = ?
    `).bind(productId, productId, productId).run();

    const review = await env.DB.prepare(
      `SELECT r.*, u.display_name, u.avatar_url FROM reviews r
       LEFT JOIN users u ON r.user_id = u.id WHERE r.id = ?`
    ).bind(id).first();
    return json(review, 201);
  }

  return null;
}

/* ---------- おすすめ棚 ---------- */

const SHELVES_PER_PAGE = 4;
const SHELF_SIZE = 12;
/** 棚の一覧を何周させるか。商品数が少ないうちは同じ棚が並び続けないように止める */
const ROUNDS = 3;
const MIN_ITEMS = 4;
const CARD_COLUMNS = `p.id, p.store_id, p.name, p.price, p.stock, p.made_to_order, p.category, p.condition,
  p.rating, p.review_count, p.is_featured, p.images_json, p.created_at, s.store_name`;

type StoreRow = { id: string; store_name: string; logo_url: string | null; brand_color: string | null };
type ShelfPlan =
  | { kind: 'category'; category: string }
  | { kind: 'store'; store: StoreRow }
  | { kind: 'theme'; theme: keyof typeof themes };

const themes = {
  under1000: { title: '¥1,000以下で見つかる', where: "LENGTH(LTRIM(p.price, '0')) <= 3" },
  topRated: { title: '評価★4以上の人気商品', where: 'p.review_count > 0 AND p.rating >= 4' },
  fresh: { title: '新着からピックアップ', where: 'p.id IN (SELECT id FROM products ORDER BY created_at DESC LIMIT 30)' },
  featured: { title: '注目の商品', where: 'p.is_featured = 1' },
} as const;

/** シードから決まる乱数（ページをまたいでも棚の並びが変わらないように） */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

async function discover(env: Env, url: URL) {
  const page = Math.max(0, Math.min(200, parseInt(url.searchParams.get('page') ?? '0') || 0));
  const seed = parseInt(url.searchParams.get('seed') ?? '0') || 0;

  const [cats, stores] = await env.DB.batch([
    env.DB.prepare(`SELECT category, COUNT(*) AS n FROM products GROUP BY category HAVING n >= ${MIN_ITEMS}`),
    env.DB.prepare(
      `SELECT s.id, s.store_name, s.logo_url, s.brand_color, COUNT(p.id) AS n
       FROM stores s JOIN products p ON p.store_id = s.id
       GROUP BY s.id HAVING n >= 3`
    ),
  ]);

  // 1周ごとに並びを変え、カテゴリ → ストア → テーマ の順に交互に差し込む
  const plan: ShelfPlan[] = [];
  for (let round = 0; round < ROUNDS; round++) {
    const random = seeded(seed + round * 7919);
    const c = shuffle((cats.results as { category: string }[]).map((r) => ({ kind: 'category' as const, category: r.category })), random);
    const st = shuffle((stores.results as StoreRow[])
      .map((r) => ({ kind: 'store' as const, store: { id: r.id, store_name: r.store_name, logo_url: r.logo_url, brand_color: r.brand_color } })), random);
    const th = shuffle((Object.keys(themes) as (keyof typeof themes)[]).map((t) => ({ kind: 'theme' as const, theme: t })), random);
    const lists: ShelfPlan[][] = [c, st, th];
    while (lists.some((l) => l.length)) for (const l of lists) { const next = l.shift(); if (next) plan.push(next); }
  }

  const slice = plan.slice(page * SHELVES_PER_PAGE, (page + 1) * SHELVES_PER_PAGE);
  if (!slice.length) return { shelves: [], next: null };

  const queries = slice.map((shelf) => {
    const where = shelf.kind === 'category' ? 'p.category = ?' : shelf.kind === 'store' ? 'p.store_id = ?' : themes[shelf.theme].where;
    const stmt = env.DB.prepare(
      `SELECT ${CARD_COLUMNS} FROM products p LEFT JOIN stores s ON p.store_id = s.id
       WHERE ${where} ORDER BY RANDOM() LIMIT ${SHELF_SIZE}`
    );
    return shelf.kind === 'category' ? stmt.bind(shelf.category) : shelf.kind === 'store' ? stmt.bind(shelf.store.id) : stmt;
  });
  const results = await env.DB.batch(queries);

  type Shelf = { key: string; kind: ShelfPlan['kind']; title: string; category?: string; store?: StoreRow; theme?: string; products: unknown[] };
  const shelves = slice.flatMap((shelf, i): Shelf[] => {
    const products = results[i].results;
    if (products.length < MIN_ITEMS) return [];
    const key = `${page}-${i}`;
    if (shelf.kind === 'category') return [{ key, kind: shelf.kind, title: `${shelf.category}のおすすめ`, category: shelf.category, products }];
    if (shelf.kind === 'store') return [{ key, kind: shelf.kind, title: `${shelf.store.store_name}のおすすめ`, store: shelf.store, products }];
    return [{ key, kind: shelf.kind, theme: shelf.theme, title: themes[shelf.theme].title, products }];
  });
  const hasMore = (page + 1) * SHELVES_PER_PAGE < plan.length;
  return { shelves, next: hasMore ? page + 1 : null };
}
