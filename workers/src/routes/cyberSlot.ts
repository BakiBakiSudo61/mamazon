import {
  cyberCreditRate, normal, spin,
  type CyberAction, type CyberReceipt, type CyberSpinWire, type CyberWallet, type Mode,
} from '../../../shared/cyberSlot';

const walletPath = '/finance/gamble/slots/cyber-override';
const maxFinanceBalance = BigInt(Number.MAX_SAFE_INTEGER);
const initialized = new WeakMap<D1Database, Promise<unknown>>();

function ensureCyberWallet(db: D1Database) {
  const existing = initialized.get(db);
  if (existing) return existing;
  const pending = db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cyber_wallets (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      credits TEXT NOT NULL, mode TEXT NOT NULL, revision TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cyber_operations (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      id TEXT NOT NULL, kind TEXT NOT NULL, amount TEXT NOT NULL,
      credits TEXT NOT NULL, mode TEXT NOT NULL, finance_balance TEXT, result TEXT,
      PRIMARY KEY (user_id, id)
    )`),
    db.prepare(`CREATE TRIGGER IF NOT EXISTS cyber_apply_operation
      AFTER INSERT ON cyber_operations
      BEGIN
        UPDATE users SET finance_balance = NEW.finance_balance
        WHERE id = NEW.user_id AND NEW.finance_balance IS NOT NULL;
        INSERT INTO cyber_wallets (user_id, credits, mode, revision)
        VALUES (NEW.user_id, NEW.credits, NEW.mode, NEW.id)
        ON CONFLICT(user_id) DO UPDATE SET
          credits = excluded.credits, mode = excluded.mode, revision = excluded.revision;
      END`),
  ]).catch((error) => { initialized.delete(db); throw error; });
  initialized.set(db, pending);
  return pending;
}

type WalletRow = {
  finance_balance: string | null; credits: string | null; mode: string | null; revision: string | null;
  kind: CyberAction['kind'] | null; amount: string | null; result: string | null;
};

function readWallet(db: D1Database, userId: string, operationId: string | null = null) {
  return db.prepare(`SELECT users.finance_balance, cyber_wallets.credits, cyber_wallets.mode, cyber_wallets.revision,
      cyber_operations.kind, cyber_operations.amount, cyber_operations.result
    FROM users
    LEFT JOIN cyber_wallets ON cyber_wallets.user_id = users.id
    LEFT JOIN cyber_operations ON cyber_operations.user_id = users.id AND cyber_operations.id = ?
    WHERE users.id = ?`).bind(operationId, userId).first<WalletRow>();
}

function parseFinance(value: string | null) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value || '10000');
  if (!match) return null;
  const [, sign, whole, fraction = ''] = match;
  const scale = 10n ** BigInt(fraction.length);
  const units = BigInt(sign + whole + fraction);
  return { units, scale };
}

function formatFinance(units: bigint, scale: bigint) {
  if (scale === 1n) return units.toString();
  const positive = units < 0n ? -units : units;
  return `${units < 0n ? '-' : ''}${positive / scale}.${(positive % scale).toString().padStart(scale.toString().length - 1, '0')}`;
}

function serializeWallet(row: WalletRow, balance: { units: bigint; scale: bigint }): CyberWallet {
  return {
    credits: row.credits ?? '0',
    financeBalance: (balance.units / balance.scale).toString(),
    mode: row.mode ? JSON.parse(row.mode) as Mode : normal,
  };
}

function json(body: CyberReceipt | CyberWallet | { error: string }, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function secureRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 0x100000000;
}

export async function handleCyberSlot(path: string, request: Request, db: D1Database, userId: string) {
  if (path !== walletPath) return null;

  if (request.method === 'GET') {
    await ensureCyberWallet(db);
    const row = await readWallet(db, userId);
    if (!row) return json({ error: 'アカウントが見つかりません。' }, 404);
    const finance = parseFinance(row.finance_balance);
    return finance ? json(serializeWallet(row, finance)) : json({ error: 'ファイナンス残高を読み取れません。' }, 409);
  }
  if (request.method !== 'POST') return json({ error: '無効なメソッドです。' }, 405);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({ error: 'JSONで送信してください。' }, 415);
  }
  const input = await request.json().catch(() => null) as Partial<CyberAction & { id: string }> | null;
  const { id, kind, amount } = input ?? {};
  if (typeof id !== 'string' || !/^[a-f\d-]{36}$/i.test(id) ||
      (kind !== 'deposit' && kind !== 'withdraw' && kind !== 'spin') ||
      typeof amount !== 'string' || !(/^[1-9]\d{0,17}$/.test(amount) || (kind !== 'deposit' && amount === 'MAX'))) {
    return json({ error: '操作またはクレジット数が無効です。' }, 400);
  }

  await ensureCyberWallet(db);
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await readWallet(db, userId, id);
    if (!row) return json({ error: 'アカウントが見つかりません。' }, 404);
    const finance = parseFinance(row.finance_balance);
    if (!finance) return json({ error: 'ファイナンス残高を読み取れません。' }, 409);
    const wallet = serializeWallet(row, finance);
    if (row.kind) {
      if (row.kind !== kind || row.amount !== amount) return json({ error: '操作IDがすでに使われています。' }, 409);
      return json(row.result ? { wallet, spin: JSON.parse(row.result) as CyberSpinWire } : { wallet });
    }

    let credits = BigInt(wallet.credits);
    const quantity = amount === 'MAX' ? credits : BigInt(amount);
    let mode = wallet.mode;
    let newFinance: string | null = null;
    let result: CyberSpinWire | undefined;
    if (kind === 'spin') {
      // クレジットが足りなければ、不足分だけファイナンス残高から自動でチャージする
      const charged = quantity > credits ? quantity - credits : 0n;
      if (charged > 0n) {
        const points = charged * cyberCreditRate * finance.scale;
        if (finance.units < points) return json({ error: 'ファイナンス残高が不足しています。' }, 400);
        credits += charged;
        newFinance = formatFinance(finance.units - points, finance.scale);
      }
      const played = spin({ credits, mode }, quantity, secureRandom, true);
      if (!played) return json({ error: 'クレジットがありません。' }, 400);
      ({ credits, mode } = played.next);
      result = {
        board: played.board, wins: played.wins, multiplier: played.multiplier,
        freeze: played.freeze, alert: played.alert, reach: played.reach, refilled: played.refilled,
        bet: played.bet.toString(), payout: played.payout.toString(),
        ...(charged > 0n ? { charged: charged.toString() } : {}),
      };
    } else {
      const points = quantity * cyberCreditRate * finance.scale;
      if (kind === 'deposit') {
        if (finance.units < points) return json({ error: 'ファイナンス残高が不足しています。' }, 400);
        credits += quantity;
        newFinance = formatFinance(finance.units - points, finance.scale);
      } else {
        // MAX は残っているクレジットをすべて戻す（台を離れるときの自動払い戻し）
        if (quantity === 0n) return json({ wallet });
        if (credits < quantity) return json({ error: '交換用クレジットが不足しています。' }, 400);
        if (finance.units + points > maxFinanceBalance * finance.scale) {
          return json({ error: 'ファイナンス残高の上限を超えます。' }, 400);
        }
        credits -= quantity;
        newFinance = formatFinance(finance.units + points, finance.scale);
      }
    }

    // The trigger settles both balances only if the account still matches the snapshot used for this operation.
    const committed = await db.prepare(`INSERT INTO cyber_operations
      (user_id, id, kind, amount, credits, mode, finance_balance, result)
      SELECT users.id, ?, ?, ?, ?, ?, ?, ?
      FROM users LEFT JOIN cyber_wallets ON cyber_wallets.user_id = users.id
      WHERE users.id = ? AND cyber_wallets.revision IS ?
        AND (? IS NULL OR users.finance_balance IS ?)
      ON CONFLICT(user_id, id) DO NOTHING RETURNING id`)
      .bind(id, kind, amount, credits.toString(), JSON.stringify(mode), newFinance, result ? JSON.stringify(result) : null,
        userId, row.revision, newFinance, row.finance_balance).first<{ id: string }>();
    if (committed) {
      const updated = { credits: credits.toString(), mode,
        financeBalance: newFinance === null ? wallet.financeBalance : newFinance.split('.')[0] };
      return json(result ? { wallet: updated, spin: result } : { wallet: updated });
    }
  }

  return json({ error: '残高が更新されました。もう一度お試しください。' }, 409);
}
