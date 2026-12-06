import { parseFinance, formatFinance } from '../../../shared/financeAmount';
import type { Env } from '../types';
import {
  card,
  cards,
  financeRate,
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
/**
 * 古い工房データを、G をファイナンスと 1G = 100円 で交換・換金できる版（version 4）へ移す。
 * - version 1（100円 = 1G、旧ルール）の G とプールは換算せず、記録だけ残す
 * - version 2（ファイナンス残高で直接遊ぶ版）の円建ての券とプールは G に読み替えられないので破棄する
 * - version 3（1G = 10,000円）の G・プール・進行中の券は、円での価値が変わらないよう 100 倍する
 */
function migrate(game: Game) {
  if (game.version === 4) return game;
  if (game.version === 3) {
    const k = 100;
    game.money = Math.floor(game.money * k);
    game.pool = Math.floor(game.pool * k);
    for (const t of [game.ticket, ...game.lanes.map((l) => l.ticket)])
      if (t) {
        t.stake *= k;
        t.prize *= k;
      }
    game.version = 4;
    return game;
  }
  if (game.version !== 2) game.legacy = { money: game.money, pool: game.pool };
  game.money = 0;
  game.pool = 0;
  game.ticket = null;
  game.feverEnd = 0;
  game.clockEnd = 0;
  for (const lane of game.lanes) {
    lane.ticket = null;
    lane.repeat = false;
  }
  game.version = 4;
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
    case 'charge':
    case 'cashout': {
      // 1G = financeRate 円。G は整数だけなので、交換と換金で端数は出ない
      if (
        !Number.isSafeInteger(a.gold) ||
        a.gold < 1 ||
        !Number.isSafeInteger(g.money + a.gold)
      )
        return reject('正の整数Gを指定してください');
      const balance = account.finance ? parseFinance(account.finance) : null;
      if (!balance) return reject('ファイナンス残高を読み取れません');
      const yen = BigInt(a.gold) * BigInt(financeRate) * balance.scale;
      if (a.type === 'charge') {
        if (balance.units < yen) return reject('ファイナンス残高が不足しています');
        g.money += a.gold;
      } else {
        if (g.money < a.gold) return reject('所持Gが不足しています');
        if ((balance.units + yen) / balance.scale > BigInt(Number.MAX_SAFE_INTEGER))
          return reject('換金後のファイナンス残高が上限を超えます');
        g.money -= a.gold;
      }
      debitFrom = account.finance;
      debitTo = formatFinance(
        balance.units + (a.type === 'charge' ? -yen : yen),
        balance.scale,
      );
      account.finance = debitTo;
      break;
    }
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
  try {
    const saved = await env.DB.prepare(
      `UPDATE scratch_accounts SET game=?,vouchers=?,debit_from=?,debit_to=?,redeemed_product=?,revision=revision+1
      WHERE user_id=? AND revision=?`,
    )
      .bind(
        JSON.stringify(g),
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
