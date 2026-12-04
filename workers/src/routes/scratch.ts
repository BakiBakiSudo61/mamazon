import { parseFinance, formatFinance } from '../../../shared/financeAmount';
import type { Env } from '../types';
import {
  card,
  cards,
  machineId,
  threshold,
  ticketCosts,
  tier,
  upgrades,
} from '../../../shared/scratch/catalog';
import {
  initialGame,
  anotherPanel,
  canBuy,
  cash,
  CELLS,
  choose,
  improve,
  loadLane,
  scratch,
  startManual,
  tick,
  type Game,
} from '../../../shared/scratch/game';
import type {
  ScratchAccount,
  ScratchAction,
} from '../../../shared/scratch/actions';

const json = (value: unknown, status = 200) => Response.json(value, { status });
interface Row {
  game: string;
  revision: number;
  finance: string;
  vouchers: string;
}
async function read(env: Env, user: string) {
  const row = await env.DB.prepare(
    `SELECT a.game,a.revision,a.vouchers,u.finance_balance AS finance
    FROM scratch_accounts a JOIN users u ON u.id=a.user_id WHERE a.user_id=?`,
  )
    .bind(user)
    .first<Row>();
  if (!row) throw new Error('Missing scratch account');
  const orders = await env.DB.prepare(
    `SELECT DISTINCT i.product_id FROM order_items i JOIN orders o ON i.order_id=o.id
    WHERE o.buyer_user_id=? AND o.status <> 'returned' AND i.product_id LIKE 'scratch-auto-lane-%' AND i.quantity>0`,
  )
    .bind(user)
    .all<{ product_id: string }>();
  const game = migrate(JSON.parse(row.game) as Game);
  // 工房の所持金はファイナンス残高そのもの（円の整数部）
  game.money = wholeYen(row.finance);
  return {
    game,
    revision: row.revision,
    vouchers: JSON.parse(row.vouchers) as boolean[],
    finance: row.finance,
    owned: ticketCosts.map((_, i) =>
      orders.results.some((r) => r.product_id === machineId(i)),
    ),
  } satisfies ScratchAccount;
}
/** ファイナンス残高の整数部（円）。マイナスや未設定は0として扱う */
function wholeYen(finance: string | null) {
  const balance = finance ? parseFinance(finance) : null;
  if (!balance || balance.units <= 0n) return 0;
  const whole = balance.units / balance.scale;
  return whole > BigInt(Number.MAX_SAFE_INTEGER)
    ? Number.MAX_SAFE_INTEGER
    : Number(whole);
}
/**
 * 旧版（G建て）の工房を、ファイナンス残高で遊ぶ版へ移す。
 * G とプールは換算せずに記録だけ残し、G で買った削りかけの券は破棄する。
 */
function migrate(game: Game) {
  if (game.version === 2) return game;
  game.legacy = { money: game.money, pool: game.pool };
  game.money = 0;
  game.pool = 0;
  game.ticket = null;
  game.feverEnd = 0;
  game.clockEnd = 0;
  for (const lane of game.lanes) {
    lane.ticket = null;
    lane.repeat = false;
  }
  game.version = 2;
  return game;
}
function publicView(account: ScratchAccount) {
  // The winning door and roulette hazard must remain secret until settlement.
  for (const t of [
    account.game.ticket,
    ...account.game.lanes.map((l) => l.ticket),
  ])
    if (t) t.secret = -1;
  account.now = Date.now();
  return account;
}
export async function handleScratch(request: Request, env: Env, user: string) {
  if (request.method === 'GET') {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO scratch_accounts(user_id,game) VALUES (?,?)',
    )
      .bind(user, JSON.stringify(initialGame()))
      .run();
    return json(publicView(await read(env, user)));
  }
  if (request.method !== 'POST') return json({ error: '操作が無効です' }, 405);
  const body = (await request.json()) as {
    revision: number;
    action: ScratchAction;
  };
  const a = body?.action;
  if (!a || typeof a !== 'object' || !Number.isSafeInteger(body.revision))
    return json({ error: '操作が無効です' }, 400);
  const account = await read(env, user);
  const { game: g, owned, vouchers } = account;
  const conflict = () =>
    json(
      { error: '状態が更新されました。最新の残高を確認してください。' },
      409,
    );
  if (body.revision !== account.revision) return conflict();
  const reject = (error: string) => json({ error }, 400);
  const now = Date.now();
  const before = g.money;
  let debitFrom: string | null = null,
    debitTo: string | null = null,
    product: string | null = null;
  if (
    ['voucher', 'redeem', 'select', 'repeat', 'load'].includes(a.type) &&
    !('lane' in a)
  )
    return reject('号機を指定してください');
  if (
    'lane' in a &&
    (!Number.isInteger(a.lane) || a.lane < 0 || a.lane >= owned.length)
  )
    return reject('号機が無効です');
  if (
    (a.type === 'buy' || a.type === 'select') &&
    !cards.some((c) => c.id === a.id)
  )
    return reject('カードが無効です');
  if (
    ['scratch', 'cash', 'choose', 'next'].includes(a.type) &&
    (!('serial' in a) || !g.ticket || g.ticket.serial !== a.serial)
  )
    return conflict();
  switch (a.type) {
    case 'buy':
      if (g.ticket || !canBuy(g, a.id, now))
        return reject('このカードは現在購入できません');
      startManual(g, a.id, now);
      break;
    case 'scratch':
      if (
        typeof a.mask !== 'string' ||
        a.mask.length !== CELLS ||
        /[^01]/.test(a.mask)
      )
        return reject('削り範囲が無効です');
      scratch(
        g,
        a.serial,
        a.mask.replace(/0/g, (_, i: number) => g.ticket?.mask[i] || '0'),
        now,
      );
      break;
    case 'cash':
      cash(g, now);
      break;
    case 'choose':
      if (!Number.isInteger(a.n)) return reject('選択が無効です');
      choose(g, a.n, now);
      break;
    case 'next':
      if (!g.ticket?.ready || !['blackjack', 'double'].includes(g.ticket.id))
        return reject('このカードは続行できません');
      anotherPanel(g.ticket, '？');
      break;
    case 'upgrade':
      if (!Object.hasOwn(upgrades, a.key)) return reject('強化が無効です');
      improve(g, a.key);
      break;
    case 'tick':
      tick(g, owned, now);
      break;
    case 'voucher':
      if (owned[a.lane] || vouchers[a.lane])
        return reject('この号機またはチケットは取得済みです');
      if (g.pp < ticketCosts[a.lane]) return reject('PPが不足しています');
      g.pp -= ticketCosts[a.lane];
      vouchers[a.lane] = true;
      break;
    case 'redeem':
      if (!vouchers[a.lane] || owned[a.lane])
        return reject('この号機の未使用チケットが必要です');
      vouchers[a.lane] = false;
      owned[a.lane] = true;
      product = machineId(a.lane);
      break;
    case 'select':
    case 'repeat':
    case 'load': {
      if (!owned[a.lane]) return reject('自動機の引換が必要です');
      const lane = g.lanes[a.lane];
      if (a.type === 'select') {
        if (!card(a.id).auto || g.lifetime < threshold[tier(a.id) - 1])
          return reject('このカードはセットできません');
        lane.selected = a.id;
      } else if (a.type === 'repeat') {
        if (!g.levels.refill || typeof a.enabled !== 'boolean')
          return reject('自動補充を解放してください');
        lane.repeat = a.enabled;
      } else loadLane(g, lane, now);
      break;
    }
    default:
      return reject('操作が無効です');
  }
  // 購入・配当・ドクロの没収で動いた分だけ、ファイナンス残高を書き換える。
  // 保存と同じ文で、読み込んだ時点の残高から変わっていないときだけ反映される（トリガー）。
  const delta = g.money - before;
  if (delta !== 0) {
    const balance = account.finance ? parseFinance(account.finance) : null;
    if (!balance) return reject('ファイナンス残高を読み取れません');
    debitFrom = account.finance;
    debitTo = formatFinance(
      balance.units + BigInt(delta) * balance.scale,
      balance.scale,
    );
    account.finance = debitTo;
  }
  try {
    const saved = await env.DB.prepare(
      `UPDATE scratch_accounts SET game=?,vouchers=?,debit_from=?,debit_to=?,redeemed_product=?,revision=revision+1
      WHERE user_id=? AND revision=?`,
    )
      .bind(
        JSON.stringify({ ...g, money: 0 }),
        JSON.stringify(vouchers),
        debitFrom,
        debitTo,
        product,
        user,
        body.revision,
      )
      .run();
    if (saved.meta.changes < 1) return conflict();
  } catch (e) {
    if (String(e).includes('scratch_balance_changed')) return conflict();
    throw e;
  }
  account.revision++;
  return json(publicView(account));
}
