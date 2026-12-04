import {
  isBetRate, isLeverage, spinMeltdown, type MeltdownSpinWire,
} from '../../../shared/meltdownSlot';

const spinPath = '/finance/gamble/slots/all-in-meltdown';
const maxFinanceBalance = BigInt(Number.MAX_SAFE_INTEGER);

function json(body: { spin: MeltdownSpinWire; newBalance: number } | { error: string }, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function secureRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 0x100000000;
}

/** 小数を含む残高文字列を、整数部と端数に分けて扱う */
function parseFinance(value: string | null) {
  const match = /^(-?\d+)(?:\.(\d+))?$/.exec(value || '0');
  if (!match) return null;
  const [, whole, fraction = ''] = match;
  return { whole: BigInt(whole), fraction };
}

/**
 * 残高の割合を賭けるスロット。抽選はサーバーで行い、読み取った残高から変わっていないときだけ書き込む。
 * 勝ちで増えた分には他のカジノと同じ累進課税をかける。
 */
export async function handleMeltdownSlot(
  path: string, request: Request, db: D1Database, userId: string,
  tax: (profit: number) => { afterTax: number; taxAmount: number },
) {
  if (path !== spinPath) return null;
  if (request.method !== 'POST') return json({ error: '無効なメソッドです。' }, 405);
  const input = await request.json().catch(() => null) as { rate?: unknown; leverage?: unknown } | null;
  if (!isBetRate(input?.rate) || !isLeverage(input?.leverage)) return json({ error: 'BET割合またはレバレッジが無効です。' }, 400);
  const { rate, leverage } = input;

  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await db.prepare('SELECT finance_balance FROM users WHERE id = ?').bind(userId).first<{ finance_balance: string | null }>();
    if (!row) return json({ error: 'アカウントが見つかりません。' }, 404);
    const finance = parseFinance(row.finance_balance);
    if (!finance) return json({ error: 'ファイナンス残高を読み取れません。' }, 409);

    const played = spinMeltdown(finance.whole, rate, leverage, secureRandom);
    if (!played) return json({ error: 'ファイナンス残高が最低BETに届きません。' }, 400);
    let balance = played.gross > maxFinanceBalance ? maxFinanceBalance : played.gross;
    let taxAmount = 0n;
    if (balance > finance.whole) {
      const taxed = tax(Number(balance - finance.whole));
      taxAmount = BigInt(taxed.taxAmount);
      balance -= taxAmount;
    }
    const stored = balance > 0n && finance.fraction ? `${balance}.${finance.fraction}` : balance.toString();

    const updated = await db.prepare(`UPDATE users SET finance_balance = ?
      WHERE id = ? AND finance_balance IS ? RETURNING finance_balance`)
      .bind(stored, userId, row.finance_balance).first<{ finance_balance: string }>();
    if (!updated) continue;
    return json({
      spin: {
        board: played.board, symbol: played.symbol, line: played.line, rate, leverage,
        stake: played.stake.toString(), payout: played.payout.toString(), seized: played.seized.toString(),
        margin: played.margin.toString(), miracle: played.miracle.toString(), tax: taxAmount.toString(),
        liquidation: played.liquidation, before: finance.whole.toString(), balance: balance.toString(),
      },
      newBalance: Number(updated.finance_balance),
    });
  }
  return json({ error: '残高が更新されました。もう一度お試しください。' }, 409);
}
