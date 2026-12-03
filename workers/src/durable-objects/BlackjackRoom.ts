import { DurableObject } from 'cloudflare:workers';
import {
  blackjackTotal,
  type BlackjackAction, type BlackjackRoomView, type BlackjackSeat, type OnlineCard,
} from '../../../shared/onlineBlackjack';
import { roomCapacity } from '../../../shared/casinoRooms';
import type { Env } from '../types';
import { CasinoRoomStorage, randomIndex } from './casinoRoomStorage';
import { createRoomPlayers, practiceRoomOnly, type CasinoIdentity } from './casinoRoomPlayers';

const turnDuration = 30_000;
const suits = ['♠', '♥', '♦', '♣'] as const;

interface Player extends CasinoIdentity {
  seat: number;
  wins: number;
  status: BlackjackSeat['status'];
  cards: OnlineCard[];
  won: boolean;
}

interface Room {
  code: string;
  revision: number;
  round: number;
  phase: BlackjackRoomView['phase'];
  players: Player[];
  deck: OnlineCard[];
  turnSeat: number | null;
  turnEndsAt: number | null;
  expiresAt: number;
}

type RoomResult = { room: BlackjackRoomView } | { error: string; status: 403 | 404 | 409 };

function score(player: Player): number {
  return blackjackTotal(player.cards.map(({ rank }) => rank));
}

function shuffledDeck(): OnlineCard[] {
  const deck = suits.flatMap((suit) =>
    Array.from({ length: 13 }, (_, index) => ({ rank: index + 1, suit })),
  );
  for (let index = deck.length - 1; index > 0; index--) {
    const swap = randomIndex(index + 1);
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  return deck;
}

function createPlayer(identity: CasinoIdentity, seat: number): Player {
  return { ...identity, seat, wins: 0, status: 'waiting', cards: [], won: false };
}

export class BlackjackRoom extends DurableObject<Env> {
  private readonly rooms: CasinoRoomStorage<Room>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.rooms = new CasinoRoomStorage(ctx.storage);
  }

  async create(code: string, identity: CasinoIdentity, botCount = 0): Promise<BlackjackRoomView | null> {
    if (this.rooms.read()) return null;
    const now = Date.now();
    const room: Room = {
      code, revision: 0, round: 0, phase: 'waiting', players: createRoomPlayers(identity, botCount, createPlayer),
      deck: [], turnSeat: null, turnEndsAt: null, expiresAt: 0,
    };
    if (room.players.length > 1) this.start(room, now);
    this.rooms.save(room, now);
    await this.rooms.schedule(room);
    return this.view(room, identity.userId, now);
  }

  getRoom(userId: string): BlackjackRoomView | null {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room?.players.some((player) => !player.bot && player.userId === userId)) return null;
    this.advanceExpiredTurn(room, now);
    return this.view(room, userId, now);
  }

  join(identity: CasinoIdentity): RoomResult {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room) return { error: 'ルームが見つかりません。招待コードをご確認ください。', status: 404 };
    if (room.players.some((player) => !player.bot && player.userId === identity.userId)) {
      this.advanceExpiredTurn(room, now);
      return { room: this.view(room, identity.userId, now) };
    }
    if (room.players.some((player) => player.bot)) return practiceRoomOnly;
    if (room.players.length >= roomCapacity) return { error: '満席です。1ルームにつき最大4人です。', status: 409 };
    if (room.phase === 'playing') return { error: '対戦中です。ラウンド終了後に参加できます。', status: 409 };
    let seat = 1;
    while (room.players.some((player) => player.seat === seat)) seat++;
    room.players.push(createPlayer(identity, seat));
    room.players.sort((left, right) => left.seat - right.seat);
    this.rooms.save(room, now);
    return { room: this.view(room, identity.userId, now) };
  }

  play(userId: string, action: BlackjackAction, revision: number): RoomResult {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room) return { error: 'ルームの有効期限が切れました。', status: 404 };
    const player = room.players.find((member) => !member.bot && member.userId === userId);
    if (!player) return { error: 'ルームに参加してください。', status: 403 };
    this.advanceExpiredTurn(room, now);
    if (room.revision !== revision) return { error: '卓の状態が更新されました。もう一度お試しください。', status: 409 };

    if (action === 'start') {
      if (room.phase === 'playing' || room.players.length < 2) {
        return { error: '対戦を開始するには2人以上が必要です。', status: 409 };
      }
      this.start(room, now);
    } else {
      if (room.phase !== 'playing' || room.turnSeat !== player.seat) {
        return { error: 'あなたの順番ではありません。', status: 409 };
      }
      this.move(room, player, action);
      if (player.status !== 'playing') this.nextTurn(room, now);
    }

    this.rooms.save(room, now);
    return { room: this.view(room, userId, now) };
  }

  leave(userId: string): void {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room?.players.some((player) => !player.bot && player.userId === userId)) return;
    room.players = room.players.filter((player) => player.userId !== userId);
    if (!room.players.some((player) => !player.bot)) {
      this.rooms.clear();
      return;
    }
    if (room.phase === 'playing' && (
      room.players.length < 2 || !room.players.some((player) => player.seat === room.turnSeat)
    )) {
      this.nextTurn(room, now);
    }
    this.rooms.save(room, now);
  }

  async alarm(): Promise<void> {
    await this.rooms.cleanup();
  }

  private draw(room: Room): OnlineCard {
    const card = room.deck.pop();
    if (!card) throw new Error('Blackjack deck exhausted');
    return card;
  }

  private start(room: Room, now: number) {
    room.phase = 'playing';
    room.round++;
    room.deck = shuffledDeck();
    for (const member of room.players) {
      member.cards = [this.draw(room), this.draw(room)];
      member.status = score(member) === 21 ? 'stood' : 'playing';
      member.won = false;
    }
    this.nextTurn(room, now);
  }

  private move(room: Room, player: Player, action: 'hit' | 'stand') {
    if (action === 'stand') {
      player.status = 'stood';
      return;
    }
    player.cards.push(this.draw(room));
    const total = score(player);
    if (total >= 21) player.status = total === 21 ? 'stood' : 'bust';
  }

  private nextTurn(room: Room, now: number) {
    if (room.players.length >= 2) {
      for (const player of room.players.filter((member) => member.status === 'playing')) {
        if (!player.bot) {
          room.turnSeat = player.seat;
          room.turnEndsAt = now + turnDuration;
          return;
        }
        while (player.status === 'playing') this.move(room, player, score(player) < 17 ? 'hit' : 'stand');
      }
    }

    room.turnSeat = null;
    room.turnEndsAt = null;
    room.phase = 'finished';
    const safePlayers = room.players.filter((player) => score(player) <= 21);
    const best = Math.max(0, ...safePlayers.map(score));
    for (const player of safePlayers) {
      player.won = score(player) === best;
      if (player.won) player.wins++;
    }
  }

  private advanceExpiredTurn(room: Room, now: number) {
    if (room.turnEndsAt === null || room.turnEndsAt > now) return;
    const player = room.players.find(({ seat }) => seat === room.turnSeat);
    if (!player) return;
    player.status = 'stood';
    this.nextTurn(room, now);
    this.rooms.save(room, now);
  }

  private view(room: Room, userId: string, now: number): BlackjackRoomView {
    const players = room.players.map((player): BlackjackSeat => {
      const you = player.userId === userId;
      const showCards = you || room.phase === 'finished';
      return {
        seat: player.seat, name: player.name, you, wins: player.wins, status: player.status, bot: player.bot,
        cards: showCards ? player.cards : player.cards.map(() => null),
        total: showCards && player.cards.length > 0 ? score(player) : null,
        won: player.won,
      };
    });
    return {
      code: room.code, revision: room.revision, round: room.round, phase: room.phase, players,
      turnSeat: room.turnSeat, turnEndsAt: room.turnEndsAt, serverTime: now,
    };
  }
}
