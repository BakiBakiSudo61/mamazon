import { DurableObject } from 'cloudflare:workers';
import { boxPrices, type BoxType } from '../../../shared/pvpTables';
import {
  isTableGame,
  maxFee,
  partyGames,
  partySize,
  type ExternalGame,
  type PartyGame,
  type TableSeat,
  type TableSettings,
  type TableSnapshot,
} from '../../../shared/pvpRoom';
import { autoStep, casePrize, createMatch, flipCard, stepMatch, viewMatch, type Match } from '../games/pvpTables';
import type { Env } from '../types';
import { CasinoRoomStorage } from './casinoRoomStorage';

type Seat = TableSeat & { user: string };
type Room = Pick<
  TableSnapshot,
  'settings' | 'game' | 'code' | 'status' | 'revision' | 'sequence' | 'chat' | 'notice' | 'launch'
> & {
  expiresAt: number;
  wake: number;
  seats: Seat[];
  match: Match | null;
  matchId: string;
};
class TableError extends Error {
  constructor(
    message: string,
    readonly status = 409,
  ) {
    super(message);
  }
}
const practice = (room: Room) => room.seats.some((p) => p.bot);
const num = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export class PvpTable extends DurableObject<Env> {
  private readonly store = new CasinoRoomStorage<Room>(this.ctx.storage);

  private snapshot(room: Room, user: string): TableSnapshot {
    const me = room.seats.find((p) => p.user === user)?.seat ?? -1;
    const { game, code, settings, status, sequence, revision, notice } = room;
    return {
      launch: room.launch ?? null,
      game,
      code,
      settings,
      status,
      sequence,
      revision,
      notice,
      practice: practice(room),
      host: room.seats.find((p) => !p.bot)?.seat ?? -1,
      me,
      serverTime: Date.now(),
      chat: me >= 0 ? room.chat : [],
      seats: room.seats.map(({ seat, name, ready, award, bot }) => ({ seat, name, ready, award, bot })),
      view: room.match && me >= 0 && status !== 'reserving' ? viewMatch(room.match, me) : null,
    };
  }
  private async save(room: Room, change = true) {
    if (change) room.sequence++;
    this.store.save(room, Date.now());
    await this.store.schedule(room, room.wake || room.expiresAt);
    for (const socket of this.ctx.getWebSockets()) {
      const user = socket.deserializeAttachment() as string;
      try {
        if (!room.seats.some((p) => p.user === user)) socket.close(1000, '退室');
        else socket.send(JSON.stringify(this.snapshot(room, user)));
      } catch {
        /* A closed socket can reconnect to the persisted snapshot. */
      }
    }
  }
  private next(room: Room) {
    const match = room.match!;
    if (match.stage === 'finished') {
      const pot = room.game === 'case-battle' ? casePrize(match) : room.settings.fee * room.seats.length;
      const winners = [...match.winners].sort((a, b) => a - b);
      for (const p of room.seats) {
        const i = winners.indexOf(p.seat);
        p.award = i < 0 ? 0 : Math.floor(pot / winners.length) + Number(i < pot % winners.length);
      }
      room.status = 'paying';
      room.wake = Date.now() + 1000;
    } else {
      const bot = match.stage === 'turn' && room.seats.find((p) => p.seat === match.turn)?.bot;
      const thinkFrom = Math.max(Date.now(), match.actionAvailableAt ?? 0);
      const thinkTime = match.game === 'buckshot' ? 3200 : 1500;
      room.wake = bot ? Math.min(match.dueAt, thinkFrom + thinkTime) : match.dueAt;
    }
  }
  private async progress(room: Room) {
    if (room.status === 'reserving') {
      if (!practice(room)) {
        try {
          await this.env.DB.batch(
            room.seats.map((p) =>
              this.env.DB.prepare(
                'INSERT INTO casino_pvp_entries(match_id,user_id,fee) VALUES (?,?,?) ON CONFLICT(match_id,user_id) DO NOTHING',
              ).bind(room.matchId, p.user, room.settings.fee),
            ),
          );
        } catch (e) {
          if (
            !String(e).includes('pvp_insufficient_balance') &&
            !String((e as Error).cause).includes('pvp_insufficient_balance')
          )
            throw e;
          room.status = 'waiting';
          room.match = null;
          room.wake = 0;
          room.notice = '残高が不足している参加者がいます。入金してからもう一度準備してください。';
          room.seats.forEach((p) => {
            p.ready = false;
          });
          await this.save(room);
          return;
        }
      }
      // Start the round clock when the reserved table can actually see its first snapshot.
      if (!isTableGame(room.game)) throw new Error('table game expected');
      room.match ??= createMatch(room.game, room.seats.map((p) => p.seat), room.settings, Date.now());
      room.status = 'playing';
      this.next(room);
      await this.save(room);
    }
    if (room.status === 'playing' && room.wake <= Date.now()) {
      autoStep(room.match!, Date.now());
      this.next(room);
      await this.save(room);
    }
    if (room.status === 'paying') {
      if (!practice(room))
        await this.env.DB.batch(
          room.seats.map((p) =>
            this.env.DB.prepare(
              'UPDATE casino_pvp_entries SET award=? WHERE match_id=? AND user_id=? AND award IS NULL',
            ).bind(p.award, room.matchId, p.user),
          ),
        );
      room.status = 'finished';
      room.wake = 0;
      await this.save(room);
    }
  }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const room = this.store.read();
      if (!room) return;
      if (room.status === 'waiting' || room.status === 'finished') {
        if (room.expiresAt <= Date.now()) {
          this.store.clear();
          for (const socket of this.ctx.getWebSockets()) socket.close(1000, '終了');
        } else await this.store.schedule(room);
      } else {
        // Leave a durable retry even if D1 is unavailable beyond the alarm retry window.
        await this.ctx.storage.setAlarm(Date.now() + 15000);
        await this.progress(room);
        if (room.status === 'playing') await this.store.schedule(room, room.wake);
      }
    });
  }
  private async player(user: string, seat: number): Promise<Seat> {
    const name = await this.env.DB.prepare('SELECT display_name FROM users WHERE id=?')
      .bind(user)
      .first<string>('display_name');
    if (name === null) throw new TableError('アカウントが見つかりません。', 404);
    return {
      user,
      seat,
      name: Array.from(name || 'プレイヤー')
        .slice(0, 40)
        .join(''),
      bot: false,
      ready: false,
      award: 0,
    };
  }
  /** ホストが選んだゲームと設定を検証する。ケースバトルの参加費はケース代で決まる */
  private settings(body: Record<string, unknown>, current?: TableSettings): { game: PartyGame; settings: TableSettings } {
    const game = body.game;
    if (
      typeof game !== 'string' ||
      !(partyGames as readonly string[]).includes(game) ||
      !num(body.fee, 0, maxFee) ||
      !num(body.boxCount, 1, 5) ||
      typeof body.boxType !== 'string' ||
      !Object.hasOwn(boxPrices, body.boxType) ||
      (body.items !== undefined && typeof body.items !== 'boolean')
    )
      throw new TableError('卓の設定を確認してください。', 400);
    const boxType = body.boxType as BoxType;
    return {
      game: game as PartyGame,
      settings: {
        boxType,
        boxCount: body.boxCount,
        items: (body.items as boolean | undefined) ?? current?.items ?? true,
        fee: game === 'case-battle' ? boxPrices[boxType] * body.boxCount : isTableGame(game as PartyGame) ? body.fee : 0,
      },
    };
  }
  /** ブラックジャックなど専用ルームのゲームを、パーティ全員を入れた状態で作る */
  private async launch(room: Room) {
    const game = room.game as ExternalGame;
    const humans = room.seats.filter((p) => !p.bot);
    const bots = humans.length === 1 ? room.seats.length - 1 : 0;
    const binding = {
      blackjack: this.env.BLACKJACK_ROOMS,
      'dice-duel': this.env.DICE_DUEL_ROOMS,
      'anti-fairplay-poker': this.env.POKER_ROOMS,
      'blind-bid': this.env.BLIND_BID_ROOMS,
    }[game];
    const identity = (p: Seat) => ({ userId: p.user, name: p.name });
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
      const stub = binding.getByName(code);
      // RPC の戻り値の型はルームごとに違うので、成否だけを見る
      const created: unknown = await stub.create(code, identity(humans[0]), bots);
      if (!created) continue;
      for (const p of humans.slice(1)) await stub.join(identity(p));
      room.launch = { game, code, at: Date.now() };
      return;
    }
    throw new TableError('ルームを作成できませんでした。もう一度お試しください。', 503);
  }
  private async handle(request: Request) {
    const [, , code, op] = new URL(request.url).pathname.split('/');
    const user = request.headers.get('X-Player')!;
    const body =
      request.method === 'POST' ? await request.json<Record<string, unknown>>().catch(() => null) : {};
    if (!body || typeof body !== 'object') throw new TableError('操作を確認してください。', 400);
    let room = this.store.read();
    if (op === 'create') {
      if (room) throw new TableError('もう一度作成してください。');
      const { game, settings } = this.settings(body);
      room = {
        launch: null,
        game,
        code,
        settings,
        status: 'waiting',
        notice: '',
        revision: 0,
        sequence: 0,
        expiresAt: 0,
        wake: 0,
        seats: [await this.player(user, 0)],
        match: null,
        matchId: '',
        chat: [],
      };
      await this.save(room);
      return reply(this.snapshot(room, user), 201);
    }
    if (!room || (!room.wake && room.expiresAt <= Date.now()))
      throw new TableError('卓の有効期限が切れています。', 404);
    await this.progress(room);
    const me = room.seats.find((p) => p.user === user);
    if (op === 'stream') {
      if (!me) throw new TableError('先に参加してください。', 403);
      const pair = new WebSocketPair();
      for (const old of this.ctx.getWebSockets(user).slice(2)) old.close(1000, '再接続');
      this.ctx.acceptWebSocket(pair[1], [user]);
      pair[1].serializeAttachment(user);
      pair[1].send(JSON.stringify(this.snapshot(room, user)));
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (request.method === 'GET') return reply(this.snapshot(room, user));
    if (body.action === 'join' && me) return reply(this.snapshot(room, user));
    if (!me && body.action !== 'join') throw new TableError('先に参加してください。', 403);
    if (body.action === 'chat' && me) {
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 160) : '';
      if (!text || room.chat.some((m) => m.name === me.name && Date.now() - m.time < 800))
        throw new TableError('少し待って送信してください。');
      room.chat = [...room.chat.slice(-19), { name: me.name, text, time: Date.now() }];
      await this.save(room, false);
      return reply(this.snapshot(room, user));
    }
    if (body.action !== 'join' && body.action !== 'flip' && body.sequence !== room.sequence)
      throw new TableError('卓が更新されました。現在の状態を確認してください。');
    const host = room.seats.find((p) => !p.bot)?.user === user;
    // 待機中は席番号を詰め直し、卓の椅子が人数ぶんだけ並ぶようにする
    const unready = () =>
      room.seats.forEach((p, i) => {
        p.ready = p.bot;
        if (room.status === 'waiting') p.seat = i;
      });
    if (room.status === 'finished' && me && body.action === 'lobby') {
      // 対戦が終わったら、同じメンバーのままパーティの待機室に戻る
      room.status = 'waiting';
      room.match = null;
      room.matchId = '';
      room.notice = '';
      room.seats.forEach((p) => {
        p.award = 0;
      });
      unready();
    } else if (room.status === 'waiting') {
      const free = [0, 1, 2, 3].find((s) => !room.seats.some((p) => p.seat === s));
      if (body.action === 'join') {
        if (free === undefined || room.seats.length >= partySize) throw new TableError('満員です（最大4人）。');
        room.seats.push(await this.player(user, free));
        unready();
        room.notice = '';
      } else if (body.action === 'bot-add' || body.action === 'bots') {
        if (!host) throw new TableError('ホストのみ操作できます。', 403);
        if (free === undefined) throw new TableError('満員です（最大4人）。');
        room.seats.push({ seat: free, user: 'bot:' + free, name: 'Bot ' + (free + 1), bot: true, ready: true, award: 0 });
        unready();
      } else if (body.action === 'bot-remove') {
        if (!host) throw new TableError('ホストのみ操作できます。', 403);
        const bot = [...room.seats].reverse().find((p) => p.bot);
        if (!bot) throw new TableError('外せるBotがいません。');
        room.seats = room.seats.filter((p) => p !== bot);
        unready();
      } else if (body.action === 'settings') {
        if (!host) throw new TableError('ホストのみ操作できます。', 403);
        const next = this.settings(body, room.settings);
        room.game = next.game;
        room.settings = next.settings;
        room.notice = '';
        unready();
      } else if (body.action === 'leave' && me) {
        room.seats = room.seats.filter((p) => p.user !== user);
        if (!room.seats.some((p) => !p.bot)) {
          this.store.clear();
          for (const ws of this.ctx.getWebSockets()) ws.close(1000, '終了');
          return reply({ left: true });
        }
        unready();
      } else if (body.action === 'ready' && me) {
        me.ready = !me.ready;
        if (room.seats.length >= 2 && room.seats.every((p) => p.ready)) {
          room.notice = '';
          if (isTableGame(room.game)) {
            room.matchId = crypto.randomUUID();
            room.status = 'reserving';
            room.wake = Date.now() + 1000;
          } else {
            await this.launch(room);
            unready();
          }
        }
      } else throw new TableError('待機中の操作を確認してください。');
    } else if (room.status === 'playing' && me && body.action === 'flip') {
      // カードをめくるのは手番と関係ない操作なので、卓の進行は変えない
      try {
        flipCard(room.match!, me.seat, body.index);
      } catch (e) {
        throw new TableError((e as Error).message);
      }
      await this.save(room, false);
      return reply(this.snapshot(room, user));
    } else if (room.status === 'playing' && me && body.action === 'move') {
      try {
        stepMatch(room.match!, me.seat, body.move, Date.now());
      } catch (e) {
        throw new TableError((e as Error).message);
      }
      this.next(room);
    } else throw new TableError('この操作は現在できません。');
    await this.save(room);
    await this.progress(room);
    return reply(this.snapshot(room, user));
  }
  async fetch(request: Request) {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        return await this.handle(request);
      } catch (e) {
        if (e instanceof TableError) return reply({ error: e.message }, e.status);
        console.error(e);
        return reply({ error: '通信を確認し、卓に再接続してください。' }, 503);
      }
    });
  }
  webSocketMessage(ws: WebSocket) {
    ws.close(1003, '操作は卓のボタンから送信してください。');
  }
  webSocketClose(ws: WebSocket) {
    ws.close();
  }
}
