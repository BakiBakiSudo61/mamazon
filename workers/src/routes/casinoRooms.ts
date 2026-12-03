import { antiFairplayPokerRoomsApi, blackjackRoomsApi, blindBidRoomsApi, diceDuelRoomsApi, roomCapacity, roomCodePattern } from '../../../shared/casinoRooms';
import { blindBidBudget, type BlindBidMove } from '../../../shared/blindBid';
import type { Env, SessionData } from '../types';
import { practiceBotCount } from '../durable-objects/casinoRoomPlayers';
import { pokerHandNames, pokerRaises, type PokerMove } from '../../../shared/antiFairplayPoker';

const roomPath = [blackjackRoomsApi, diceDuelRoomsApi, antiFairplayPokerRoomsApi, blindBidRoomsApi];

function reply(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function handleCasinoRooms(
  path: string, request: Request, env: Env, session: SessionData,
): Promise<Response | null> {
  const roomsPath = roomPath.find((prefix) => path === prefix || path.startsWith(prefix + '/'));
  if (!roomsPath) return null;
  const diceDuel = roomsPath === diceDuelRoomsApi;
  const poker = roomsPath === antiFairplayPokerRoomsApi;
  const blindBid = roomsPath === blindBidRoomsApi;
  const getRoom = (code: string) => {
    if (blindBid) return env.BLIND_BID_ROOMS.getByName(code);
    if (poker) return env.POKER_ROOMS.getByName(code);
    return diceDuel ? env.DICE_DUEL_ROOMS.getByName(code) : env.BLACKJACK_ROOMS.getByName(code);
  };
  const method = request.method;
  const [code, operation, extra] = path.slice(roomsPath.length + 1).split('/');
  const userId = session.userId;

  if (method !== 'GET') {
    const origin = request.headers.get('Origin');
    const allowedOrigins = env.ALLOWED_ORIGINS?.split(',').map((item) => item.trim()) ?? [];
    if (origin && !allowedOrigins.includes(origin) && origin !== new URL(request.url).origin) {
      return reply({ error: 'このアクセス元は許可されていません。' }, 403);
    }
  }

  const practice = path === roomsPath + '/practice';
  const createsRoom = path === roomsPath || practice;
  if (method === 'POST' && (createsRoom || (roomCodePattern.test(code) && operation === 'join' && extra === undefined))) {
    let botCount = 0;
    if (practice) {
      const body = await request.json<{ botCount?: unknown }>().catch(() => null);
      if (!practiceBotCount(body?.botCount)) return reply({ error: 'Botの人数は1〜3人で指定してください。' }, 400);
      botCount = body.botCount;
    }
    const user = await env.DB.prepare('SELECT display_name FROM users WHERE id = ?')
      .bind(userId).first<{ display_name: string }>();
    if (!user) return reply({ error: 'ユーザーが見つかりません。' }, 404);
    const identity = { userId, name: Array.from(user.display_name.trim()).slice(0, 40).join('') || 'プレイヤー' };

    if (createsRoom) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const invite = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join('').toUpperCase();
        const room = await getRoom(invite).create(invite, identity, botCount);
        if (room) return reply({ room }, 201);
      }
      return reply({ error: 'ルームを作成できませんでした。もう一度お試しください。' }, 503);
    }

    const result = await getRoom(code).join(identity);
    return 'error' in result ? reply({ error: result.error }, result.status) : reply(result);
  }

  if (!roomCodePattern.test(code) || extra !== undefined) return reply({ error: 'ルームが見つかりません。' }, 404);
  const room = getRoom(code);
  if (method === 'GET' && operation === undefined) return reply({ room: await room.getRoom(userId) });
  if (method === 'DELETE' && operation === undefined) {
    await room.leave(userId);
    return reply({ ok: true });
  }
  if (method === 'POST' && operation === 'actions') {
    const body = await request.json<Record<string, unknown>>().catch(() => null);
    if (!body) return reply({ error: '操作を確認できませんでした。' }, 400);

    const { action, revision, round, die } = body;
    if (blindBid) {
      const { amount } = body;
      const move: BlindBidMove | null = action === 'start' ? { action } :
        action === 'bid' && typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0 && amount <= blindBidBudget
          ? { action, amount } : null;
      if (!move || typeof round !== 'number' || !Number.isSafeInteger(round) || round < 0) {
        return reply({ error: '入札の操作を確認できませんでした。' }, 400);
      }
      const result = await env.BLIND_BID_ROOMS.getByName(code).play(userId, round, move);
      return 'error' in result ? reply({ error: result.error }, result.status) : reply(result);
    }
    if (poker) {
      const stage = body.stage ?? null;
      const move = pokerMove(body);
      if (!move || typeof round !== 'number' || !Number.isSafeInteger(round) || round < 0 ||
        (stage !== null && stage !== 'exchange' && stage !== 'declare' && stage !== 'respond')) {
        return reply({ error: 'ポーカーの操作を確認できませんでした。' }, 400);
      }
      const result = await env.POKER_ROOMS.getByName(code).play(userId, round, stage, move);
      return 'error' in result ? reply({ error: result.error }, result.status) : reply(result);
    }
    if (diceDuel) {
      if ((action !== 'start' && action !== 'keep' && action !== 'reroll') ||
        typeof round !== 'number' || !Number.isSafeInteger(round) || round < 0 ||
        (action === 'reroll' && die !== 0 && die !== 1 && die !== 2)) {
        return reply({ error: '操作を確認できませんでした。' }, 400);
      }
      const result = await env.DICE_DUEL_ROOMS.getByName(code).play(userId, action, round, typeof die === 'number' ? die : undefined);
      return 'error' in result ? reply({ error: result.error }, result.status) : reply(result);
    }

    if ((action !== 'start' && action !== 'hit' && action !== 'stand') ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1) {
      return reply({ error: '操作を確認できませんでした。' }, 400);
    }
    const result = await env.BLACKJACK_ROOMS.getByName(code).play(userId, action, revision);
    return 'error' in result ? reply({ error: result.error }, result.status) : reply(result);
  }
  return reply({ error: '操作が見つかりません。' }, 404);
}

function pokerMove(body: Record<string, unknown>): PokerMove | null {
  const { action, indices, rank, raise, index, target, targetIndex } = body;
  const integerIn = (value: unknown, low: number, high: number): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;
  if (action === 'start' || action === 'call' || action === 'fold' || action === 'flip' || action === 'skim') return { action };
  if ((action === 'doubt' || action === 'accuse' || action === 'punch') && integerIn(target, 1, roomCapacity)) return { action, target };
  if (action === 'punch-swap' && integerIn(index, 0, 4) && integerIn(targetIndex, 0, 4)) return { action, index, targetIndex };
  if ((action === 'sleeve' || action === 'distract') && integerIn(index, 0, 4)) return { action, index };
  if (action === 'declare' && integerIn(rank, 0, pokerHandNames.length - 1) && pokerRaises.some((amount) => amount === raise)) {
    return { action, rank, raise: Number(raise) };
  }
  if (action === 'exchange' && Array.isArray(indices) && indices.length <= 5 &&
    new Set(indices).size === indices.length && indices.every((value) => integerIn(value, 0, 4))) {
    return { action, indices };
  }
  return null;
}
