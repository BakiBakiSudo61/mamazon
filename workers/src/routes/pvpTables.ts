import { gameKeys } from '../../../shared/pvpTables';
import type { Env, SessionData } from '../types';
import { roomCodePattern } from '../../../shared/casinoRooms';

export async function handlePvpTables(path: string, request: Request, env: Env, session: SessionData) {
  const [, , , game, supplied, op, extra] = path.split('/');
  const error = (message: string, status: number) => Response.json({ error: message }, { status });
  if (
    !gameKeys.some((key) => key === game) ||
    extra !== undefined ||
    (supplied !== undefined && !roomCodePattern.test(supplied))
  )
    return error('卓が見つかりません。', 404);
  const origin = request.headers.get('Origin');
  if (
    origin &&
    origin !== new URL(request.url).origin &&
    !env.ALLOWED_ORIGINS?.split(',')
      .map((x) => x.trim())
      .includes(origin)
  )
    return error('アクセス元を確認してください。', 403);
  const create = supplied === undefined;
  const socket = op === 'stream';
  if (socket && (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'))
    return error('WebSocket接続が必要です。', 426);
  const write = request.method === 'POST';
  if ((!write && request.method !== 'GET') || (create && !write) || (op && op !== 'stream'))
    return error('操作を確認してください。', 405);
  if (write && !request.headers.get('Content-Type')?.includes('application/json'))
    return error('JSONが必要です。', 415);
  const code = supplied ?? crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase();
  const room = env.PVP_TABLES.getByName(game + ':' + code);
  const headers = new Headers({ 'X-Player': session.userId });
  if (socket) headers.set('Upgrade', 'websocket');
  // Only forward an authenticated identity. The public caller cannot supply these headers.
  return room.fetch(
    new Request(
      'https://table/' + game + '/' + code + '/' + (socket ? 'stream' : create ? 'create' : 'room'),
      {
        method: request.method,
        headers,
        body: write ? request.body : undefined,
      },
    ),
  );
}
