import { boostProfit } from '../../../shared/dailyBoost';
import {
  crashCap, crashDelay, crashMultiple, gross, limits, minesMultiple, sicOdds, sicSpots,
  type Round, type SoloGame, type Wagers,
} from '../../../shared/soloCasino';
import { randomIndex } from '../durable-objects/casinoRoomStorage';
import type { Env } from '../types';
import { applyProgressiveTax } from '../../../shared/financeTax';
import { feedJackpot } from '../ledger';

type Body = Record<string, unknown>;
interface PrivateRound {
  multiple: number;
  tax: number;
  peak?: number;
  auto?: number;
  mines?: number[];
  opened?: number[];
  hit?: number;
  dice?: number[];
  wagers?: Wagers;
}
interface Row {
  id: string; user_id: string; game: SoloGame; started: number; stake: number;
  data: string; payout: number; status: Round['status']; revision: number; due: number | null;
}
const integer = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
class InputError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

function publicRound(row: Row): Round {
  const data: PrivateRound = JSON.parse(row.data);
  const over = row.status !== 'active';
  return {
    id: row.id, stake: row.stake, started: row.started, payout: row.payout, status: row.status,
    multiple: data.multiple, tax: data.tax, auto: data.auto, dice: data.dice, wagers: data.wagers,
    opened: data.opened, hit: data.hit, mineCount: data.mines?.length,
    mines: over ? data.mines : undefined,
    peak: over && data.peak ? Math.min(crashCap, data.peak) : undefined,
  };
}
function finish(row: Row, data: PrivateRound, amount: number) {
  // 日替わり配当アップは、ラウンドを始めた日の対象ゲームで判定する
  const boosted = amount > row.stake ? row.stake + boostProfit(row.game, amount - row.stake, row.started) : amount;
  const capped = Math.min(boosted, limits.payout);
  data.tax = applyProgressiveTax(capped - row.stake).taxAmount;
  row.payout = capped - data.tax;
  row.status = amount > 0 ? 'won' : 'lost';
  row.due = null;
}

function prepareRound(id: string, game: SoloGame, user: string, body: Body, now: number): Row {
  const data: PrivateRound = { tax: 0, multiple: 100 };
  let stake = body.stake;
  if (game === 'sic-bo') {
    if (!body.wagers || typeof body.wagers !== 'object' || Array.isArray(body.wagers))
      throw new InputError('チップを置いてください。');
    const entries = Object.entries(body.wagers);
    if (!entries.length || entries.length > sicSpots.length ||
      entries.some(([key, n]) => !sicSpots.some(s => s.key === key) || !integer(n, 1, limits.max)))
      throw new InputError('ベット枠またはチップ額を確認してください。');
    data.wagers = Object.fromEntries(entries);
    stake = Object.values(data.wagers!).reduce((a, b) => a + b, 0);
  }
  if (!integer(stake, limits.min, limits.max)) throw new InputError('合計ベット額は1〜100万で指定してください。');
  const row: Row = { id, user_id: user, game, started: now, stake, status: 'active', data: '', payout: 0, revision: 0, due: null };
  if (game === 'sic-bo') {
    const dice = [1, 2, 3].map(() => randomIndex(6) + 1);
    data.dice = dice;
    const total = Object.entries(data.wagers!).reduce((sum, [key, bet]) => sum + bet * sicOdds(key, dice), 0);
    data.multiple = Math.floor(total * 100 / stake);
    finish(row, data, total);
  } else if (game === 'mines') {
    if (!integer(body.mineCount, 1, 24)) throw new InputError('地雷を1〜24個で指定してください。');
    const pool = Array.from({ length: 25 }, (_, i) => i);
    data.mines = Array.from({ length: body.mineCount }, () => pool.splice(randomIndex(pool.length), 1)[0]);
    data.opened = [];
  } else {
    if (body.auto != null && !integer(body.auto, 101, crashCap)) throw new InputError('自動利確は1.01〜1,000倍で指定してください。');
    data.auto = body.auto as number | undefined;
    const r = (crypto.getRandomValues(new Uint32Array(1))[0] + 0.5) / 2 ** 32;
    data.peak = Math.max(100, Math.min(crashCap + 1, Math.floor(98 / r)));
    row.due = now + crashDelay(Math.min(data.auto ?? crashCap, data.peak));
    if (data.peak === 100) finish(row, data, 0);
  }
  row.data = JSON.stringify(data);
  return row;
}

function crashOutcome(row: Row, data: PrivateRound, now: number, manual: boolean) {
  const target = data.auto ?? crashCap;
  if (row.due !== null && now >= row.due) {
    const won = target < data.peak!;
    data.multiple = won ? target : data.peak!;
    finish(row, data, won ? gross(row.stake, target) : 0);
  } else if (manual) {
    data.multiple = crashMultiple(now - row.started);
    finish(row, data, gross(row.stake, data.multiple));
  }
}
function update(db: D1Database, row: Row, data: PrivateRound) {
  return db.prepare(`UPDATE casino_solo_rounds SET data=?, status=?, payout=?, due=?, revision=revision+1
    WHERE id=? AND status='active' AND revision=?`)
    .bind(JSON.stringify(data), row.status, row.payout, row.due, row.id, row.revision);
}
async function settleRows(db: D1Database, rows: Row[], now: number) {
  const statements = rows.map(row => {
    const data: PrivateRound = JSON.parse(row.data);
    crashOutcome(row, data, now, false);
    return update(db, row, data);
  });
  if (statements.length) await db.batch(statements);
}

export async function settleDueCrashRounds(db: D1Database) {
  // An offline player receives the same price even if the scheduled task runs later.
  const now = Date.now();
  for (let page = 0; page < 12; page++) {
    const { results } = await db.prepare('SELECT * FROM casino_solo_rounds WHERE due <= ? ORDER BY due LIMIT 64')
      .bind(now).all<Row>();
    await settleRows(db, results, now);
    if (results.length < 64) break;
  }
}

async function act(db: D1Database, game: SoloGame, user: string, body: Body, now: number) {
  const id = body.id;
  if (typeof id !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id))
    throw new InputError('ラウンドIDが無効です。');
  if (body.action === 'start') {
    const row = prepareRound(id, game, user, body, now);
    const inserted = await db.prepare(`INSERT OR IGNORE INTO casino_solo_rounds
      (id, user_id, game, started, stake, status, payout, due, data)
      SELECT ?, id, ?, ?, ?, ?, ?, ?, ? FROM users WHERE id=? AND CAST(finance_balance AS NUMERIC) >= ?
      AND NOT EXISTS (SELECT 1 FROM casino_solo_rounds WHERE user_id=? AND game=? AND status='active')`)
      .bind(id, game, now, row.stake, row.status, row.payout, row.due, row.data, user, row.stake, user, game).run();
    if (!inserted.meta.changes) {
      const prior = await db.prepare('SELECT id FROM casino_solo_rounds WHERE user_id=? AND game=? AND id=?')
        .bind(user, game, id).first();
      if (!prior) throw new InputError('残高不足、または進行中のラウンドがあります。', 409);
    } else await feedJackpot(db, user, row.stake, game);
    return;
  }
  const row = await db.prepare('SELECT * FROM casino_solo_rounds WHERE id=? AND game=? AND user_id=?')
    .bind(id, game, user).first<Row>();
  if (!row) throw new InputError('ラウンドが見つかりません。', 404);
  if (row.status !== 'active') return;
  const data: PrivateRound = JSON.parse(row.data);
  if (game === 'crash' && body.action === 'cashout') {
    crashOutcome(row, data, now, true);
  } else if (game === 'mines') {
    const opened = data.opened!;
    const mines = data.mines!;
    if (body.action === 'open') {
      if (!integer(body.tile, 0, 24)) throw new InputError('マスを選んでください。');
      if (opened.includes(body.tile)) return;
      if (mines.includes(body.tile)) {
        data.hit = body.tile;
        finish(row, data, 0);
      } else {
        opened.push(body.tile);
        data.multiple = minesMultiple(mines.length, opened.length);
        if (opened.length + mines.length === 25) finish(row, data, gross(row.stake, data.multiple));
      }
    } else if (body.action === 'cashout' && opened.length) {
      finish(row, data, gross(row.stake, data.multiple));
    } else throw new InputError('安全なマスを1つ以上開けてください。');
  } else throw new InputError('操作が無効です。');
  const result = await update(db, row, data).run();
  if (!result.meta.changes) throw new InputError('ラウンドが更新されました。盤面を確認してください。', 409);
}

export async function handleSoloCasino(path: string, request: Request, env: Env, user: string, received: number) {
  const game = path.slice('/finance/solo/'.length);
  if (game !== 'crash' && game !== 'mines' && game !== 'sic-bo') return reply({ error: 'ゲームが見つかりません。' }, 404);
  try {
    if (request.method === 'POST') {
      const origin = request.headers.get('Origin');
      if (origin && origin !== new URL(request.url).origin && !env.ALLOWED_ORIGINS?.split(',').map(s => s.trim()).includes(origin))
        return reply({ error: 'このアクセス元は許可されていません。' }, 403);
      if (!request.headers.get('content-type')?.includes('application/json')) throw new InputError('JSONが必要です。', 415);
      const body = await request.json<Body>().catch(() => null);
      if (!body || typeof body !== 'object') throw new InputError('入力を確認してください。');
      await act(env.DB, game, user, body, body.action === 'start' ? Date.now() : received);
    } else if (request.method !== 'GET') return reply({ error: '無効なメソッドです。' }, 405);
    if (game === 'crash') {
      const due = await env.DB.prepare('SELECT * FROM casino_solo_rounds WHERE user_id=? AND game=? AND due <= ?')
        .bind(user, game, Date.now()).first<Row>();
      if (due) await settleRows(env.DB, [due], Date.now());
    }
    const [rounds, wallet] = await env.DB.batch<Record<string, unknown>>([
      env.DB.prepare('SELECT * FROM casino_solo_rounds WHERE user_id=? AND game=? ORDER BY started DESC, rowid DESC LIMIT 17').bind(user, game),
      env.DB.prepare('SELECT finance_balance FROM users WHERE id=?').bind(user),
    ]);
    const recent = (rounds.results as unknown as Row[]).map(publicRound);
    return reply({ round: recent[0] ?? null, history: recent.filter(r => r.status !== 'active').slice(0, 16),
      serverTime: Date.now(), balance: Number(wallet.results[0]?.finance_balance ?? 0) });
  } catch (err) {
    if (err instanceof InputError) return reply({ error: err.message }, err.status);
    throw err;
  }
}
