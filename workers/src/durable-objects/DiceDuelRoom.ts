import { DurableObject } from 'cloudflare:workers';
import { roomCapacity, type DiceDuelAction, type DiceDuelRoomView } from '../../../shared/casinoRooms';
import type { Env } from '../types';
import { CasinoRoomStorage, randomIndex } from './casinoRoomStorage';
import { createRoomPlayers, practiceRoomOnly, type CasinoIdentity } from './casinoRoomPlayers';

const roundDuration = 30_000;

interface Player extends CasinoIdentity {
  seat: number;
  dice: number[];
  locked: boolean;
  wins: number;
  won: boolean;
}
interface Room {
  code: string;
  revision: number;
  round: number;
  phase: DiceDuelRoomView['phase'];
  players: Player[];
  endsAt: number | null;
  expiresAt: number;
}
type Result = { room: DiceDuelRoomView } | { error: string; status: 403 | 404 | 409 };

const roll = () => randomIndex(6) + 1;
const total = (player: Player) => player.dice.reduce((sum, value) => sum + value, 0);
const newPlayer = (identity: CasinoIdentity, seat: number): Player => ({
  ...identity, seat, dice: [], locked: false, wins: 0, won: false,
});

export class DiceDuelRoom extends DurableObject<Env> {
  private readonly rooms: CasinoRoomStorage<Room>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.rooms = new CasinoRoomStorage(ctx.storage);
  }

  async create(code: string, identity: CasinoIdentity, botCount = 0): Promise<DiceDuelRoomView | null> {
    if (this.rooms.read()) return null;
    const now = Date.now();
    const room: Room = {
      code, revision: 0, round: 0, phase: 'waiting', players: createRoomPlayers(identity, botCount, newPlayer), endsAt: null, expiresAt: 0,
    };
    if (room.players.length > 1) this.start(room, now);
    this.rooms.save(room, now);
    await this.rooms.schedule(room);
    return this.view(room, identity.userId, now);
  }

  getRoom(userId: string): DiceDuelRoomView | null {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room?.players.some((player) => !player.bot && player.userId === userId)) return null;
    this.finishExpiredRound(room, now);
    return this.view(room, userId, now);
  }

  join(identity: CasinoIdentity): Result {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room) return { error: 'ルームが見つかりません。招待コードをご確認ください。', status: 404 };
    this.finishExpiredRound(room, now);
    if (room.players.some((player) => !player.bot && player.userId === identity.userId)) return { room: this.view(room, identity.userId, now) };
    if (room.players.some((player) => player.bot)) return practiceRoomOnly;
    if (room.players.length >= roomCapacity) return { error: '満席です。1ルームにつき最大4人です。', status: 409 };
    if (room.phase === 'playing') return { error: '対戦中です。ラウンド終了後に参加できます。', status: 409 };
    let seat = 1;
    while (room.players.some((player) => player.seat === seat)) seat++;
    room.players.push(newPlayer(identity, seat));
    room.players.sort((a, b) => a.seat - b.seat);
    this.rooms.save(room, now);
    return { room: this.view(room, identity.userId, now) };
  }

  play(userId: string, action: DiceDuelAction, round: number, die?: number): Result {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room) return { error: 'ルームの有効期限が切れました。', status: 404 };
    const player = room.players.find((member) => !member.bot && member.userId === userId);
    if (!player) return { error: 'ルームに参加してください。', status: 403 };
    this.finishExpiredRound(room, now);
    if (room.round !== round) return { error: 'ラウンドが更新されました。', status: 409 };

    if (action === 'start') {
      if (room.phase === 'playing' || room.players.length < 2) {
        return { error: '対戦を始めるには2人以上が必要です。', status: 409 };
      }
      this.start(room, now);
    } else {
      if (room.phase !== 'playing' || player.locked) return { error: 'このラウンドの出目は確定済みです。', status: 409 };
      this.lock(player, action === 'reroll' ? die : undefined);
      if (room.players.every((member) => member.locked)) this.finish(room);
    }

    this.rooms.save(room, now);
    return { room: this.view(room, userId, now) };
  }

  leave(userId: string): void {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room?.players.some((player) => !player.bot && player.userId === userId)) return;
    this.finishExpiredRound(room, now);
    room.players = room.players.filter((player) => player.userId !== userId);
    if (!room.players.some((player) => !player.bot)) {
      this.rooms.clear();
      return;
    }
    if (room.phase === 'playing' && (room.players.length < 2 || room.players.every((player) => player.locked))) this.finish(room);
    this.rooms.save(room, now);
  }

  async alarm(): Promise<void> {
    await this.rooms.cleanup();
  }

  private start(room: Room, now: number) {
    room.round++;
    room.phase = 'playing';
    room.endsAt = now + roundDuration;
    for (const member of room.players) {
      member.dice = [roll(), roll(), roll()];
      member.locked = false;
      member.won = false;
      if (member.bot) {
        const lowest = Math.min(...member.dice);
        this.lock(member, lowest <= 3 ? member.dice.indexOf(lowest) : undefined);
      }
    }
  }

  private lock(player: Player, index?: number) {
    if (index !== undefined) player.dice[index] = roll();
    player.locked = true;
  }

  private finishExpiredRound(room: Room, now: number) {
    if (room.endsAt === null || room.endsAt > now) return;
    this.finish(room);
    this.rooms.save(room, now);
  }

  private finish(room: Room) {
    room.phase = 'finished';
    room.endsAt = null;
    const best = Math.max(...room.players.map(total));
    for (const player of room.players) {
      player.locked = true;
      player.won = total(player) === best;
      if (player.won) player.wins++;
    }
  }

  private view(room: Room, userId: string, now: number): DiceDuelRoomView {
    return {
      code: room.code, revision: room.revision, round: room.round, phase: room.phase, endsAt: room.endsAt, serverTime: now,
      players: room.players.map((player) => {
        const you = player.userId === userId;
        const visible = you || room.phase === 'finished';
        return {
          seat: player.seat, name: player.name, you, wins: player.wins, won: player.won, locked: player.locked, bot: player.bot,
          dice: visible ? player.dice : player.dice.map(() => null),
          total: visible && player.dice.length ? total(player) : null,
        };
      }),
    };
  }
}
