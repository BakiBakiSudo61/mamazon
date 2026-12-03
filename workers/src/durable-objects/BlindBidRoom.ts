import { DurableObject } from 'cloudflare:workers';
import { blindBidBudget, blindBidPrizes, blindBidSeconds, type BlindBidMove, type BlindBidRoomView } from '../../../shared/blindBid';
import { roomCapacity } from '../../../shared/casinoRooms';
import type { Env } from '../types';
import { CasinoRoomStorage, randomIndex } from './casinoRoomStorage';
import { createRoomPlayers, practiceRoomOnly, type CasinoIdentity } from './casinoRoomPlayers';

interface Player extends CasinoIdentity {
  seat: number;
  chips: number;
  points: number;
  bid: number | null;
  wins: number;
  won: boolean;
}
interface Room {
  code: string;
  revision: number;
  round: number;
  phase: BlindBidRoomView['phase'];
  hand: number;
  endsAt: number | null;
  expiresAt: number;
  players: Player[];
  awardedName: string | null;
}

type Result = { room: BlindBidRoomView } | { error: string; status: 403 | 404 | 409 };

const newPlayer = (identity: CasinoIdentity, seat: number): Player => ({
  ...identity, seat, chips: blindBidBudget, points: 0, bid: null, wins: 0, won: false,
});

function matchOver(room: Room) {
  return room.phase === 'finished' && room.hand === blindBidPrizes.length;
}

function botBid(chips: number, hand: number) {
  if (hand === blindBidPrizes.length) return chips;
  const remainingPrizes = blindBidPrizes.slice(hand - 1);
  const prizeTotal = remainingPrizes.reduce<number>((sum, prize) => sum + prize, 0);
  const share = Math.round(chips * remainingPrizes[0] / prizeTotal);
  return Math.max(0, Math.min(chips, share + randomIndex(3) - 1));
}

function resetMatch(room: Room) {
  room.hand = 0;
  room.phase = 'waiting';
  room.endsAt = null;
  room.awardedName = null;
  for (const player of room.players) {
    player.chips = blindBidBudget;
    player.points = 0;
    player.bid = null;
    player.won = false;
  }
}

export class BlindBidRoom extends DurableObject<Env> {
  private readonly rooms: CasinoRoomStorage<Room>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.rooms = new CasinoRoomStorage(ctx.storage);
  }

  async create(code: string, identity: CasinoIdentity, botCount = 0): Promise<BlindBidRoomView | null> {
    if (this.rooms.read()) return null;
    const now = Date.now();
    const room: Room = {
      code, revision: 0, round: 0, phase: 'waiting', hand: 0, players: createRoomPlayers(identity, botCount, newPlayer),
      endsAt: null, expiresAt: 0, awardedName: null,
    };
    if (room.players.length > 1) this.start(room, now);
    await this.save(room, now);
    return this.view(room, identity.userId, now);
  }

  getRoom(userId: string): BlindBidRoomView | null {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room?.players.some((player) => !player.bot && player.userId === userId)) return null;
    this.resolveDue(room, now);
    return this.view(room, userId, now);
  }

  async join(identity: CasinoIdentity): Promise<Result> {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room) return { error: 'ルームが見つかりません。招待コードをご確認ください。', status: 404 };
    this.resolveDue(room, now);
    if (room.players.some((player) => !player.bot && player.userId === identity.userId)) return { room: this.view(room, identity.userId, now) };
    if (room.players.some((player) => player.bot)) return practiceRoomOnly;
    if (room.players.length >= roomCapacity) return { error: '満席です。1ルームにつき最大4人です。', status: 409 };
    if (room.phase !== 'waiting' && !matchOver(room)) return { error: '対戦中です。5ラウンド終了後に参加できます。', status: 409 };
    let seat = 1;
    while (room.players.some((player) => player.seat === seat)) seat++;
    const player = newPlayer(identity, seat);
    // Do not show a fresh stack of chips on the previous match's results board.
    if (matchOver(room)) player.chips = 0;
    room.players.push(player);
    room.players.sort((a, b) => a.seat - b.seat);
    await this.save(room, now);
    return { room: this.view(room, identity.userId, now) };
  }

  async play(userId: string, round: number, move: BlindBidMove): Promise<Result> {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room) return { error: 'ルームの有効期限が切れました。', status: 404 };
    const player = room.players.find((member) => !member.bot && member.userId === userId);
    if (!player) return { error: 'ルームに参加してください。', status: 403 };
    this.resolveDue(room, now);
    if (room.round !== round) return { error: 'ラウンドが更新されました。', status: 409 };

    if (move.action === 'start') {
      if (room.phase === 'playing' || room.players.length < 2) {
        return { error: '2人以上で、前のラウンドが終わると開始できます。', status: 409 };
      }
      this.start(room, now);
    } else {
      if (room.phase !== 'playing' || player.bid !== null) return { error: 'このラウンドの入札は締め切りました。', status: 409 };
      if (!Number.isSafeInteger(move.amount) || move.amount < 0 || move.amount > player.chips) {
        return { error: '残りチップの範囲で入札してください。', status: 409 };
      }
      player.bid = move.amount;
      if (room.players.every((member) => member.bid !== null)) this.reveal(room);
    }

    await this.save(room, now);
    return { room: this.view(room, userId, now) };
  }

  async leave(userId: string) {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room?.players.some((player) => !player.bot && player.userId === userId)) return;
    this.resolveDue(room, now);
    room.players = room.players.filter((player) => player.userId !== userId);
    if (!room.players.some((player) => !player.bot)) {
      this.rooms.clear();
      return;
    }
    if (room.players.length < 2 && !matchOver(room)) resetMatch(room);
    if (room.phase === 'playing' && room.players.every((player) => player.bid !== null)) this.reveal(room);
    await this.save(room, now);
  }

  async alarm() {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room) {
      this.rooms.clear();
      return;
    }
    this.resolveDue(room, now);
    await this.rooms.schedule(room, room.endsAt ?? room.expiresAt);
  }

  private async save(room: Room, now: number) {
    this.rooms.save(room, now);
    await this.rooms.schedule(room, room.endsAt ?? room.expiresAt);
  }

  private start(room: Room, now: number) {
    if (matchOver(room)) resetMatch(room);
    room.round++;
    room.hand++;
    room.phase = 'playing';
    room.endsAt = now + blindBidSeconds * 1000;
    room.awardedName = null;
    for (const player of room.players) {
      player.bid = player.bot ? botBid(player.chips, room.hand) : null;
      player.won = false;
    }
  }

  private resolveDue(room: Room, now: number) {
    if (room.endsAt === null || room.endsAt > now) return;
    this.reveal(room);
    this.rooms.save(room, now);
  }

  private reveal(room: Room) {
    const highest = Math.max(...room.players.map((player) => player.bid ?? 0));
    const highBidders = room.players.filter((player) => player.bid === highest);
    const winner = highest > 0 && highBidders.length === 1 ? highBidders[0] : undefined;
    if (winner) winner.points += blindBidPrizes[room.hand - 1];
    for (const player of room.players) {
      player.bid ??= 0;
      player.chips -= player.bid;
      player.won = player === winner;
    }
    room.phase = 'finished';
    room.endsAt = null;
    room.awardedName = winner?.name ?? null;
    if (matchOver(room)) {
      const bestScore = Math.max(...room.players.map((player) => player.points));
      for (const player of room.players) {
        player.won = bestScore > 0 && player.points === bestScore;
        if (player.won) player.wins++;
      }
    }
  }

  private view(room: Room, userId: string, now: number): BlindBidRoomView {
    return {
      code: room.code, revision: room.revision, round: room.round, phase: room.phase, hand: room.hand,
      endsAt: room.endsAt, serverTime: now, awardedName: room.awardedName, matchOver: matchOver(room),
      players: room.players.map((player) => {
        const you = player.userId === userId;
        return {
          seat: player.seat, name: player.name, you, chips: player.chips, points: player.points,
          locked: player.bid !== null, bid: you || room.phase === 'finished' ? player.bid : null,
          wins: player.wins, won: player.won, bot: player.bot,
        };
      }),
    };
  }
}
