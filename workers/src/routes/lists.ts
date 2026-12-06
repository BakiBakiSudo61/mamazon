import type { Env, SessionData } from '../types';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

const MAX_LISTS = 20;
const MAX_ITEMS = 300;
const DEFAULT_LISTS = ['欲しいものリスト', 'お気に入り'];

const cleanName = (v: unknown) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);

async function ownedList(env: Env, userId: string, listId: string) {
  return env.DB.prepare('SELECT id FROM lists WHERE id = ? AND user_id = ?').bind(listId, userId).first<{ id: string }>();
}

/** 自分のリストと、それぞれに入っている商品ID（新しく追加した順） */
async function myLists(env: Env, userId: string) {
  let lists = (await env.DB.prepare('SELECT id, name, created_at FROM lists WHERE user_id = ? ORDER BY rowid').bind(userId).all<{ id: string; name: string; created_at: string }>()).results;
  if (!lists.length) {
    await env.DB.batch(DEFAULT_LISTS.map((name) =>
      env.DB.prepare('INSERT INTO lists (id, user_id, name) VALUES (?, ?, ?)').bind(crypto.randomUUID(), userId, name)));
    lists = (await env.DB.prepare('SELECT id, name, created_at FROM lists WHERE user_id = ? ORDER BY rowid').bind(userId).all<{ id: string; name: string; created_at: string }>()).results;
  }
  const items = (await env.DB.prepare(
    `SELECT li.list_id, li.product_id FROM list_items li JOIN lists l ON l.id = li.list_id
     WHERE l.user_id = ? ORDER BY li.added_at DESC, li.rowid DESC`
  ).bind(userId).all<{ list_id: string; product_id: string }>()).results;
  return lists.map((l) => ({ ...l, product_ids: items.filter((i) => i.list_id === l.id).map((i) => i.product_id) }));
}

export async function handleLists(path: string, request: Request, env: Env, session: SessionData): Promise<Response | null> {
  const userId = session.userId;
  const method = request.method;

  if (path === '/lists' && method === 'GET') return json({ lists: await myLists(env, userId) });

  if (path === '/lists' && method === 'POST') {
    const body = await request.json().catch(() => ({})) as { name?: string };
    const name = cleanName(body.name);
    if (!name) return json({ error: 'リストの名前を入力してください' }, 400);
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM lists WHERE user_id = ?').bind(userId).first<{ n: number }>();
    if ((count?.n ?? 0) >= MAX_LISTS) return json({ error: `リストは${MAX_LISTS}個までです` }, 400);
    await env.DB.prepare('INSERT INTO lists (id, user_id, name) VALUES (?, ?, ?)').bind(crypto.randomUUID(), userId, name).run();
    return json({ lists: await myLists(env, userId) }, 201);
  }

  // 端末に保存していたリストを取り込む（同じ名前のリストがあればそこへ追加）
  if (path === '/lists/import' && method === 'POST') {
    const body = await request.json().catch(() => ({})) as { lists?: { name?: string; product_ids?: string[] }[] };
    const current = await myLists(env, userId);
    const stmts: D1PreparedStatement[] = [];
    for (const incoming of (body.lists ?? []).slice(0, 5)) {
      const name = cleanName(incoming.name);
      const ids = (incoming.product_ids ?? []).filter((x) => typeof x === 'string' && x.length < 80).slice(0, MAX_ITEMS);
      if (!name || !ids.length) continue;
      let listId = current.find((l) => l.name === name)?.id;
      if (!listId) {
        listId = crypto.randomUUID();
        stmts.push(env.DB.prepare('INSERT INTO lists (id, user_id, name) VALUES (?, ?, ?)').bind(listId, userId, name));
      }
      for (const pid of ids) stmts.push(env.DB.prepare('INSERT OR IGNORE INTO list_items (list_id, product_id) SELECT ?, id FROM products WHERE id = ?').bind(listId, pid));
    }
    if (stmts.length) await env.DB.batch(stmts);
    return json({ lists: await myLists(env, userId) });
  }

  const listMatch = path.match(/^\/lists\/([^/]+)$/);
  if (listMatch && (method === 'PATCH' || method === 'DELETE')) {
    if (!await ownedList(env, userId, listMatch[1])) return json({ error: 'リストが見つかりません' }, 404);
    if (method === 'PATCH') {
      const body = await request.json().catch(() => ({})) as { name?: string };
      const name = cleanName(body.name);
      if (!name) return json({ error: 'リストの名前を入力してください' }, 400);
      await env.DB.prepare('UPDATE lists SET name = ? WHERE id = ?').bind(name, listMatch[1]).run();
    } else {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM list_items WHERE list_id = ?').bind(listMatch[1]),
        env.DB.prepare('DELETE FROM lists WHERE id = ?').bind(listMatch[1]),
      ]);
    }
    return json({ lists: await myLists(env, userId) });
  }

  const itemsMatch = path.match(/^\/lists\/([^/]+)\/items(?:\/([^/]+))?$/);
  if (itemsMatch) {
    const [, listId, productIdInPath] = itemsMatch;
    if (!await ownedList(env, userId, listId)) return json({ error: 'リストが見つかりません' }, 404);
    if (method === 'POST' && !productIdInPath) {
      const body = await request.json().catch(() => ({})) as { product_id?: string };
      const pid = String(body.product_id ?? '');
      const exists = await env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(pid).first();
      if (!exists) return json({ error: '商品が見つかりません' }, 404);
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM list_items WHERE list_id = ?').bind(listId).first<{ n: number }>();
      if ((n?.n ?? 0) >= MAX_ITEMS) return json({ error: `1つのリストに入れられるのは${MAX_ITEMS}点までです` }, 400);
      await env.DB.prepare('INSERT OR IGNORE INTO list_items (list_id, product_id) VALUES (?, ?)').bind(listId, pid).run();
      return json({ lists: await myLists(env, userId) }, 201);
    }
    if (method === 'DELETE' && productIdInPath) {
      await env.DB.prepare('DELETE FROM list_items WHERE list_id = ? AND product_id = ?').bind(listId, decodeURIComponent(productIdInPath)).run();
      return json({ lists: await myLists(env, userId) });
    }
  }
  return null;
}
