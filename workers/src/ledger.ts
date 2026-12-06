import { isLedgerKind, jackpotRule, type JackpotState, type LedgerKind, type LedgerReport } from '../../shared/ledger';

/** users.ledger_note に書くメモ。tax は勝ちから差し引かれた税金 */
export function ledgerNote(kind: LedgerKind, label: string, tax = 0) {
  return JSON.stringify(tax > 0 ? { k: kind, l: label, t: tax } : { k: kind, l: label });
}

/**
 * プレイヤーから取った税金を制作者（最初の管理者）へ入金する文。
 * batch の中で残高を動かした文の直後に置くと、その文が成功したとき（changes() = 1）だけ入金される。
 */
export function taxToCreator(db: D1Database, amount: number, label: string) {
  return db.prepare(`UPDATE users SET finance_balance = CAST(CAST(finance_balance AS NUMERIC) + ? AS TEXT), ledger_note = ?
    WHERE ? > 0 AND changes() = 1 AND id = (SELECT id FROM users WHERE is_admin = 1 ORDER BY created_at, id LIMIT 1)`)
    .bind(amount, ledgerNote('taxin', label), amount);
}

function random() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

/**
 * ひとり用カジノの賭けをジャックポットに積み立て、当たり判定をする。
 * 当選確率は賭け金に比例し、jackpotRule.full 以上なら 1/odds。当たれば積立をまるごと受け取る（非課税）。
 * 戻り値は当選額（外れなら 0）。失敗してもゲームの結果には影響させない。
 */
export async function feedJackpot(db: D1Database, userId: string, bet: number, game: string) {
  if (!(bet > 0)) return 0;
  const add = Math.max(1, Math.floor(bet * jackpotRule.share));
  const chance = Math.min(1, bet / jackpotRule.full) / jackpotRule.odds;
  try {
    if (random() >= chance) {
      await db.prepare('UPDATE casino_jackpot SET pool = pool + ? WHERE id = 1').bind(add).run();
      return 0;
    }
    const now = Date.now();
    const [won] = await db.batch<{ won: number }>([
      db.prepare(`UPDATE casino_jackpot SET pool = ?, winner = ?, won = pool + ?, won_at = ?, game = ?
        WHERE id = 1 RETURNING won`).bind(jackpotRule.seed, userId, add, now, game),
      db.prepare(`UPDATE users SET finance_balance = CAST(CAST(finance_balance AS NUMERIC)
          + (SELECT won FROM casino_jackpot WHERE id = 1) AS TEXT), ledger_note = ?
        WHERE id = ? AND changes() = 1`).bind(ledgerNote('jackpot', game), userId),
    ]);
    return won.results[0]?.won ?? 0;
  } catch (error) {
    console.error('jackpot', error);
    return 0;
  }
}

export async function readJackpot(db: D1Database, userId: string | null): Promise<JackpotState> {
  const row = await db.prepare(`SELECT j.pool, j.winner, j.won, j.won_at, j.game, u.display_name
    FROM casino_jackpot j LEFT JOIN users u ON u.id = j.winner WHERE j.id = 1`)
    .first<{ pool: number; winner: string | null; won: number | null; won_at: number | null; game: string | null; display_name: string | null }>();
  return {
    pool: row?.pool ?? jackpotRule.seed,
    last: row?.winner && row.won && row.won_at
      ? { name: row.display_name ?? '誰か', amount: row.won, at: row.won_at, game: row.game ?? '', mine: row.winner === userId }
      : null,
  };
}

const hour = 3_600_000;
const keep = 30 * 24 * hour;

function parseNote(note: string | null) {
  try {
    const n = note ? JSON.parse(note) as { k?: unknown; l?: unknown; t?: unknown } : {};
    return {
      kind: isLedgerKind(n.k) ? n.k : 'other' as LedgerKind,
      label: typeof n.l === 'string' ? n.l : '',
      tax: typeof n.t === 'number' && n.t > 0 ? n.t : 0,
    };
  } catch {
    return { kind: 'other' as LedgerKind, label: '', tax: 0 };
  }
}

/** 家計簿。hours 時間前から今までの記録と、1時間ごと・内容ごとの集計を返す */
export async function readLedger(db: D1Database, userId: string, hours: number): Promise<LedgerReport> {
  const now = Date.now();
  const since = Math.floor((now - hours * hour) / hour) * hour;
  const [, hourly, rows, groups, first, user] = await db.batch([
    db.prepare('DELETE FROM finance_ledger WHERE user_id = ? AND at < ?').bind(userId, now - keep),
    // SQLite では MAX(id) と一緒に選んだ列はその行の値になるので、balance は各時間の最後の残高
    db.prepare(`SELECT (at / ${hour}) * ${hour} AS h, MAX(id) AS last, balance,
        SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END) AS income,
        SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END) AS expense
      FROM finance_ledger WHERE user_id = ? AND at >= ? GROUP BY h ORDER BY h`).bind(userId, since),
    db.prepare(`SELECT at, delta, balance, note FROM finance_ledger
      WHERE user_id = ? AND at >= ? ORDER BY id DESC LIMIT 300`).bind(userId, since),
    db.prepare(`SELECT note, SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END) AS income,
        SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END) AS expense,
        SUM(COALESCE(json_extract(note, '$.t'), 0)) AS tax, COUNT(*) AS count
      FROM finance_ledger WHERE user_id = ? AND at >= ?
      GROUP BY json_extract(note, '$.k'), json_extract(note, '$.l')`).bind(userId, since),
    db.prepare(`SELECT balance - delta AS opening FROM finance_ledger
      WHERE user_id = ? AND at >= ? ORDER BY id LIMIT 1`).bind(userId, since),
    db.prepare('SELECT finance_balance FROM users WHERE id = ?').bind(userId),
  ]);
  type Hour = { h: number; balance: number; income: number; expense: number };
  type Row = { at: number; delta: number; balance: number; note: string | null };
  type Group = { note: string | null; income: number; expense: number; tax: number; count: number };
  return {
    since,
    balance: Number((user.results[0] as { finance_balance?: string } | undefined)?.finance_balance ?? 0),
    opening: (first.results[0] as { opening?: number } | undefined)?.opening ?? null,
    hours: (hourly.results as Hour[]).map((r) => ({ at: r.h, income: r.income, expense: r.expense, balance: r.balance })),
    entries: (rows.results as Row[]).map((r) => ({ at: r.at, delta: r.delta, balance: r.balance, ...parseNote(r.note) })),
    groups: (groups.results as Group[])
      .map(({ note, income, expense, tax, count }) => {
        const { kind, label } = parseNote(note);
        return { kind, label, income, expense, tax, count };
      })
      .sort((a, b) => b.income + b.expense - (a.income + a.expense)),
  };
}
