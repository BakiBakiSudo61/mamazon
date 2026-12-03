import { DurableObject } from 'cloudflare:workers';
import { pokerStartLife, type PokerCard, type PokerMove, type PokerRoomView } from '../../../shared/antiFairplayPoker';
import { roomCapacity } from '../../../shared/casinoRooms';
import type { Env } from '../types';
import { evaluatePoker, pokerDeck } from '../games/pokerHands';
import { CasinoRoomStorage, randomIndex } from './casinoRoomStorage';
import { createRoomPlayers, practiceRoomOnly, type CasinoIdentity } from './casinoRoomPlayers';

const stageDuration = 20_000;
const scuffleDuration = 5_000;
const maxScuffleSwaps = 2;
const accusationFine = 120;
const lieFine = 50;
const flipCost = 150;
type Stage = NonNullable<PokerRoomView['stage']>;
type Reply = { room: PokerRoomView } | { error: string; status: 403 | 404 | 409 };
interface Cheat {
  kind: 'sleeve' | 'distract' | 'skim';
  slot?: number;
  original?: PokerCard;
  inserted?: number;
  amount?: number;
}
interface CardSwap { index: number; targetIndex: number; fromActor: number; fromTarget: number }
interface Scuffle {
  attacker: number;
  target: number;
  endsAt: number;
  swaps: CardSwap[];
}
interface Player extends CasinoIdentity {
  seat: number;
  life: number;
  hand: PokerCard[];
  rank: number;
  score: number;
  sleeve: PokerCard | null;
  claim: number | null;
  raise: number;
  response: 'call' | 'fold' | { doubt: number } | null;
  exchanged: boolean;
  active: boolean;
  cheatUsed: boolean;
  evidence: Cheat | null;
  accused: boolean;
  punched?: boolean;
  swapEvidence?: { target: number; swaps: CardSwap[] };
  flipped: boolean;
  wins: number;
  won: boolean;
}
interface Room {
  code: string;
  revision: number;
  round: number;
  players: Player[];
  phase: PokerRoomView['phase'];
  stage: Stage | null;
  endsAt: number | null;
  expiresAt: number;
  deck: PokerCard[];
  logs: PokerRoomView['logs'];
  latestLogId: number;
  result: string;
  pot: number;
  ante: number;
  offeredRaise: number;
  matchOver: boolean;
  scuffle?: Scuffle;
}

const names = { sleeve: '袖札', distract: '視線誘導', skim: 'ポット抜き' };
const seated = (room: Room) => room.players.filter((player) => player.active);
const eligibleCount = (room: Room) => room.players.filter((player) => player.life > 0).length;

function buildPlayer(identity: CasinoIdentity, seat: number): Player {
  return {
    ...identity, seat, life: pokerStartLife, hand: [], rank: 0, score: 0, sleeve: null, claim: null, raise: 0,
    response: null, exchanged: false, active: false, cheatUsed: false, evidence: null, accused: false,
    flipped: false, wins: 0, won: false,
  };
}

function botExchange(player: Player): number[] {
  if (player.rank >= 4) return [];
  const paired = new Set(player.hand.filter((card) => !card.joker && player.hand.some((other) => other.id !== card.id && other.rank === card.rank)).map((card) => card.rank));
  const highest = Math.max(...player.hand.map((card) => card.rank));
  return player.hand.flatMap((card, index) =>
    card.joker || paired.has(card.rank) || (!paired.size && card.rank === highest) ? [] : [index],
  );
}

function strongestCardIndex(cards: PokerCard[]): number {
  const strength = (card: PokerCard) => card.joker ? 15 : card.rank;
  return cards.reduce((best, card, index) => strength(card) > strength(cards[best]) ? index : best, 0);
}

function take(player: Player, amount: number) {
  const paid = Math.min(player.life, amount);
  player.life -= paid;
  return paid;
}

function updateHand(player: Player) {
  const evaluation = evaluatePoker(player.hand);
  player.rank = evaluation.rank;
  player.score = evaluation.score;
}

function draw(room: Room): PokerCard {
  const card = room.deck.pop();
  if (!card) throw new Error('Poker deck exhausted');
  return card;
}

function addLog(room: Room, text: string, kind: PokerRoomView['logs'][number]['kind'] = 'plain', event?: PokerRoomView['logs'][number]['event']) {
  room.logs.push({ id: ++room.latestLogId, text, kind, event });
  if (room.logs.length > 12) room.logs.shift();
}

function distribute(room: Room, players: Player[]) {
  if (players.length) {
    const share = Math.floor(room.pot / players.length);
    const remainder = room.pot % players.length;
    // Rotate leftover chips across rounds instead of favoring the first seat.
    const offset = room.round % players.length;
    players.forEach((player, index) => { player.life += share + Number((index + players.length - offset) % players.length < remainder); });
  }
  room.pot = 0;
}

function canCheat(room: Room, player: Player): boolean {
  return !room.scuffle && player.active && !player.cheatUsed && (
    (room.stage === 'exchange' && !player.exchanged) ||
    (room.stage === 'declare' && player.claim === null)
  );
}

function canPunch(room: Room, player: Player): boolean {
  return room.phase === 'playing' && !room.scuffle && player.active && !player.punched && player.response !== 'fold' &&
    seated(room).some((candidate) => candidate !== player && candidate.response !== 'fold');
}

function exchangeCards(attacker: Player, target: Player, index: number, targetIndex: number) {
  const card = attacker.hand[index];
  attacker.hand[index] = target.hand[targetIndex];
  target.hand[targetIndex] = card;
  updateHand(attacker);
  updateHand(target);
}

function undoSwaps(attacker: Player, target: Player, swaps: CardSwap[]) {
  for (const { index, targetIndex, fromActor, fromTarget } of [...swaps].reverse()) {
    if (attacker.hand[index]?.id === fromTarget && target.hand[targetIndex]?.id === fromActor) {
      exchangeCards(attacker, target, index, targetIndex);
    }
  }
}

function closeRound(room: Room, result: string, event: 'showdown' | 'flip' = 'showdown') {
  room.scuffle = undefined;
  room.stage = null;
  room.endsAt = null;
  room.phase = 'finished';
  room.matchOver = eligibleCount(room) < 2 || !room.players.some((player) => !player.bot && player.life > 0);
  room.result = result;
  addLog(room, result, 'result', event);
}

function settle(room: Room) {
  const active = seated(room);
  const contenders = new Set(active.filter((player) => player.response !== 'fold'));
  const penalized = new Set<Player>();
  for (const challenger of active) {
    const response = challenger.response;
    if (typeof response !== 'object' || response === null) continue;
    const target = active.find((player) => player.seat === response.doubt);
    if (!target) continue;
    const caught = target.rank < (target.claim ?? 0);
    const loser = caught ? target : challenger;
    const winner = caught ? challenger : target;
    winner.life += take(loser, lieFine);
    contenders.delete(loser);
    if (caught) penalized.add(target);
    addLog(room, caught
      ? `${challenger.name}が${target.name}のハッタリを見破った。`
      : `${challenger.name}が${target.name}にかけたダウトは外れた。`, 'result', caught ? 'doubt-hit' : 'doubt-miss');
  }

  if (!contenders.size) {
    distribute(room, active);
    closeRound(room, '勝負に残った参加者がいないため、ポットを返金しました。');
    return;
  }
  const finalists = [...contenders];
  const matchedRaise = finalists.length > 1 ? Math.min(room.offeredRaise, ...finalists.map((player) => player.life)) : 0;
  for (const player of finalists) room.pot += take(player, matchedRaise);

  const best = Math.max(...finalists.map((player) => player.score));
  const winners = finalists.filter((player) => player.score === best);
  const prize = room.pot;
  distribute(room, winners);
  for (const player of active) {
    if (player.rank >= (player.claim ?? 0) || penalized.has(player) || player.response === 'fold') continue;
    const recipients = winners.filter((winner) => winner !== player);
    if (!recipients.length) {
      const opponent = finalists.find((candidate) => candidate !== player);
      if (opponent) opponent.life += take(player, lieFine);
    } else {
      const fine = take(player, lieFine);
      const share = Math.floor(fine / recipients.length);
      recipients.forEach((winner, index) => { winner.life += share + Number(index < fine % recipients.length); });
    }
  }
  for (const player of winners) { player.wins++; player.won = true; }
  closeRound(room, `${winners.map((player) => player.name).join('、')}が ${prize} チップを獲得。`);
}

export class AntiFairplayPokerRoom extends DurableObject<Env> {
  private readonly rooms: CasinoRoomStorage<Room>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.rooms = new CasinoRoomStorage(ctx.storage);
  }

  async create(code: string, identity: CasinoIdentity, botCount = 0): Promise<PokerRoomView | null> {
    if (this.rooms.read()) return null;
    const now = Date.now();
    const room: Room = {
      code, revision: 0, round: 0, players: createRoomPlayers(identity, botCount, buildPlayer), phase: 'waiting', stage: null,
      endsAt: null, expiresAt: 0, deck: [], logs: [], latestLogId: 0, result: '', pot: 0, ante: 0,
      offeredRaise: 0, matchOver: false,
    };
    if (room.players.length > 1) this.start(room, now);
    this.rooms.save(room, now);
    await this.rooms.schedule(room);
    return this.view(room, identity.userId, now);
  }

  getRoom(userId: string): PokerRoomView | null {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room?.players.some((player) => !player.bot && player.userId === userId)) return null;
    this.advanceExpired(room, now);
    return this.view(room, userId, now);
  }

  join(identity: CasinoIdentity): Reply {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room) return { error: 'ルームが見つかりません。招待コードをご確認ください。', status: 404 };
    this.advanceExpired(room, now);
    if (room.players.some((player) => !player.bot && player.userId === identity.userId)) return { room: this.view(room, identity.userId, now) };
    if (room.players.some((player) => player.bot)) return practiceRoomOnly;
    if (room.players.length >= roomCapacity) return { error: '満席です。1ルームにつき最大4人です。', status: 409 };
    if (room.phase !== 'waiting' && !room.matchOver) return { error: '対局中です。決着後の再戦に参加できます。', status: 409 };
    let seat = 1;
    while (room.players.some((player) => player.seat === seat)) seat++;
    room.players.push(buildPlayer(identity, seat));
    room.players.sort((a, b) => a.seat - b.seat);
    this.rooms.save(room, now);
    return { room: this.view(room, identity.userId, now) };
  }

  play(userId: string, round: number, stage: Stage | null, move: PokerMove): Reply {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room) return { error: 'ルームの有効期限が切れました。', status: 404 };
    const player = room.players.find((member) => !member.bot && member.userId === userId);
    if (!player) return { error: 'ルームに参加してください。', status: 403 };
    this.advanceExpired(room, now);
    if (room.round !== round || room.stage !== stage) return { error: '進行状況が更新されました。', status: 409 };

    if (move.action === 'start') {
      if (room.phase === 'playing' || room.players.length < 2) return { error: '対戦を始めるには2人以上が必要です。', status: 409 };
      this.start(room, now);
    } else {
      if (!player.active || room.phase !== 'playing') return { error: 'このラウンドには参加していません。', status: 409 };
      const error = this.applyMove(room, player, move, now);
      if (error) return { error, status: 409 };
      this.advanceStage(room, now);
    }
    this.rooms.save(room, now);
    return { room: this.view(room, userId, now) };
  }

  leave(userId: string): void {
    const now = Date.now();
    const room = this.rooms.active(now);
    if (!room?.players.some((player) => player.userId === userId)) return;
    this.advanceExpired(room, now);
    const leaving = room.players.find((player) => !player.bot && player.userId === userId);
    if (!leaving) return;
    if (room.scuffle && (room.scuffle.attacker === leaving.seat || room.scuffle.target === leaving.seat)) {
      this.endScuffle(room, now, true);
    }
    room.players = room.players.filter((player) => player !== leaving);
    if (!room.players.some((player) => !player.bot)) {
      this.rooms.clear();
      return;
    }
    addLog(room, `${leaving.name}が退出しました。`);
    if (room.phase === 'playing' && seated(room).length < 2) {
      const remaining = seated(room);
      distribute(room, remaining.length ? remaining : room.players);
      for (const player of remaining) { player.won = true; player.wins++; }
      closeRound(room, remaining.length ? `${remaining[0].name}がポットを獲得。` : 'ラウンド終了。');
    } else {
      this.advanceStage(room, now);
    }
    room.matchOver ||= room.phase !== 'playing' && eligibleCount(room) < 2;
    this.rooms.save(room, now);
  }

  async alarm(): Promise<void> {
    await this.rooms.cleanup();
  }

  private start(room: Room, now: number) {
    if (room.matchOver) {
      for (const player of room.players) Object.assign(player, buildPlayer({ userId: player.userId, name: player.name, bot: player.bot }, player.seat));
      room.matchOver = false;
    }
    room.logs = [];
    room.scuffle = undefined;
    room.result = '';
    room.round++;
    room.phase = 'playing';
    room.stage = 'exchange';
    room.endsAt = now + stageDuration;
    const sleeveIds = new Set(room.players.map((player) => player.sleeve?.id));
    room.deck = pokerDeck().filter((card) => !sleeveIds.has(card.id));
    room.pot = 0;
    room.offeredRaise = 0;
    room.ante = Math.min(50, ...room.players.filter((player) => player.life > 0).map((player) => player.life));
    for (const player of room.players) {
      player.active = player.life > 0;
      player.won = false;
      player.exchanged = false;
      player.claim = null;
      player.raise = 0;
      player.response = null;
      player.cheatUsed = false;
      player.evidence = null;
      player.accused = false;
      player.punched = false;
      player.swapEvidence = undefined;
      player.hand = player.active ? Array.from({ length: 5 }, () => draw(room)) : [];
      if (player.active) {
        room.pot += take(player, room.ante);
        updateHand(player);
      }
    }
    addLog(room, `参加料 ${room.ante} チップ。手札が配られました。`, 'plain', 'deal');
    this.advanceStage(room, now);
  }

  private advanceStage(room: Room, now: number) {
    while (room.stage) {
      const stage = room.stage;
      this.playBots(room, now);
      if (room.scuffle) return;
      this.nextStage(room, now);
      if (room.stage === stage) return;
    }
  }

  private nextStage(room: Room, now: number) {
    if (room.stage === 'exchange' && seated(room).every((player) => player.exchanged)) {
      room.stage = 'declare';
      room.endsAt = now + stageDuration;
      addLog(room, '宣言フェーズ。役と上乗せを選んでください。');
    } else if (room.stage === 'declare' && seated(room).every((player) => player.claim !== null)) {
      room.stage = 'respond';
      room.endsAt = now + stageDuration;
      const active = seated(room);
      room.offeredRaise = Math.min(Math.max(...active.map((player) => player.raise)), ...active.map((player) => player.life));
      addLog(room, `宣言を公開しました。上乗せは最大 ${room.offeredRaise} チップ。`);
    } else if (room.stage === 'respond' && seated(room).every((player) => player.response !== null)) {
      settle(room);
    }
  }

  private playBots(room: Room, now: number) {
    if (room.scuffle) {
      this.playBotSwap(room, now);
      return;
    }
    for (const bot of seated(room).filter((player) => player.bot)) {
      if (room.stage === 'exchange' && !bot.exchanged) {
        this.applyMove(room, bot, { action: 'exchange', indices: botExchange(bot) }, now);
      }
      if (room.stage === 'declare' && bot.claim === null) {
        const rank = bot.rank < 4 && randomIndex(4) === 0 ? bot.rank + 1 : bot.rank;
        this.applyMove(room, bot, { action: 'declare', rank, raise: bot.rank >= 2 && bot.life >= 50 ? 50 : 0 }, now);
      }
      if (room.stage === 'respond' && bot.response === null) {
        const opponents = seated(room).filter((player) => player !== bot);
        const suspect = opponents.find((player) => (player.claim ?? 0) >= Math.max(3, bot.rank + 1));
        const human = opponents.find((player) => !player.bot);
        if (human && canPunch(room, bot) && !room.logs.some((entry) => entry.event === 'punch' || entry.event === 'punch-miss') && randomIndex(8) === 0) {
          this.applyMove(room, bot, { action: 'punch', target: human.seat }, now);
          if (room.scuffle) {
            this.playBotSwap(room, now);
            return;
          }
        }
        const move: PokerMove = suspect && randomIndex(3) === 0 ? { action: 'doubt', target: suspect.seat }
          : { action: suspect && bot.rank === 0 && room.offeredRaise >= 100 ? 'fold' : 'call' };
        this.applyMove(room, bot, move, now);
      }
    }
  }

  private playBotSwap(room: Room, now: number) {
    const scuffle = room.scuffle;
    if (!scuffle || scuffle.swaps.length > 0) return;
    const attacker = room.players.find((player) => player.bot && player.seat === scuffle.attacker);
    const target = room.players.find((player) => player.seat === scuffle.target);
    if (!attacker || !target) return;
    const targetIndex = strongestCardIndex(target.hand);
    const expendable = attacker.hand.flatMap((card, index) =>
      !card.joker && !attacker.hand.some((other) => card.id !== other.id && card.rank === other.rank) ? [{ index, rank: card.rank }] : [],
    ).sort((a, b) => a.rank - b.rank)[0];
    if (!expendable) return;
    const candidate = [...attacker.hand];
    candidate[expendable.index] = target.hand[targetIndex];
    if (evaluatePoker(candidate).score > attacker.score) {
      this.applyMove(room, attacker, { action: 'punch-swap', index: expendable.index, targetIndex }, now);
    }
  }

  private advanceExpired(room: Room, now: number) {
    if (room.scuffle) {
      if (room.scuffle.endsAt > now) return;
      this.endScuffle(room, now, false);
      this.advanceStage(room, now);
      this.rooms.save(room, now);
    }
    if (room.endsAt === null || room.endsAt > now) return;
    for (const player of seated(room)) {
      if (room.stage === 'exchange') player.exchanged = true;
      if (room.stage === 'declare') player.claim ??= player.rank;
      if (room.stage === 'respond') player.response ??= 'call';
    }
    this.advanceStage(room, now);
    this.rooms.save(room, now);
  }

  private applyMove(room: Room, player: Player, move: PokerMove, now: number): string | undefined {
    if (room.scuffle) {
      if (move.action !== 'punch-swap' || player.seat !== room.scuffle.attacker) return '砂嵐が収まるまで卓の操作は一時停止中です。';
      const target = room.players.find((member) => member.seat === room.scuffle?.target);
      const fromActor = player.hand[move.index];
      const fromTarget = target?.hand[move.targetIndex];
      if (!target || !fromActor || !fromTarget || room.scuffle.swaps.length >= maxScuffleSwaps) return 'この間に交換できるのは2回までです。';
      room.scuffle.swaps.push({ index: move.index, targetIndex: move.targetIndex, fromActor: fromActor.id, fromTarget: fromTarget.id });
      exchangeCards(player, target, move.index, move.targetIndex);
      return;
    }
    if (move.action === 'punch-swap') return '入れ替えられる時間は終了しました。';

    if (move.action === 'exchange') {
      if (room.stage !== 'exchange' || player.exchanged) return 'このラウンドの交換は確定済みです。';
      for (const index of move.indices) player.hand[index] = draw(room);
      updateHand(player);
      player.exchanged = true;
      addLog(room, move.indices.length ? `${player.name}が${move.indices.length}枚交換。山札が鳴った。` : `${player.name}は交換せずに確定。`, move.indices.length ? 'tell' : 'plain');
    } else if (move.action === 'declare') {
      if (room.stage !== 'declare' || player.claim !== null) return 'このラウンドの宣言は確定済みです。';
      if (move.raise > player.life) return '上乗せ額が手元のチップを超えています。';
      player.claim = move.rank;
      player.raise = move.raise;
    } else if (move.action === 'call' || move.action === 'fold' || move.action === 'doubt') {
      if (room.stage !== 'respond' || player.response !== null) return 'このラウンドの応答は確定済みです。';
      if (move.action === 'doubt') {
        if (!seated(room).some((other) => other.seat === move.target && other !== player)) return 'ダウトする相手を選んでください。';
        player.response = { doubt: move.target };
      } else {
        player.response = move.action;
      }
    } else if (move.action === 'punch') {
      const target = seated(room).find((member) => member.seat === move.target && member !== player && member.response !== 'fold');
      if (!canPunch(room, player) || !target) return '殴れるのはラウンドごとに1回です。対戦中の相手を選んでください。';
      player.punched = true;
      if (randomIndex(100) < 70) {
        this.openScuffle(room, player, target, now);
      } else {
        addLog(room, `${player.name}が${target.name}を狙ったが空振りした。`, 'tell', 'punch-miss');
        if (!target.punched) {
          target.punched = true;
          this.openScuffle(room, target, player, now, true);
        }
      }
    } else if (move.action === 'accuse') {
      const target = seated(room).find((other) => other.seat === move.target && other !== player);
      if (player.accused || !target) return '告発は各ラウンド1回です。相手を選んでください。';
      player.accused = true;
      this.accuse(room, player, target);
    } else if (move.action === 'flip') {
      if (player.flipped || player.life < flipCost) return '卓返しは対局ごとに1回、150チップが必要です。';
      player.flipped = true;
      take(player, flipCost);
      distribute(room, seated(room));
      closeRound(room, `${player.name}がちゃぶ台返し！ ポットを返金しました。`, 'flip');
    } else if (move.action === 'sleeve' || move.action === 'distract' || move.action === 'skim') {
      if (!canCheat(room, player)) return 'イカサマは交換と宣言の確定前に各ラウンド1回までです。';
      if (move.action === 'skim') {
        const amount = Math.min(80, Math.floor(room.pot * .3));
        if (amount < 10) return 'ポットのチップが足りません。';
        room.pot -= amount;
        player.life += amount;
        player.evidence = { kind: 'skim', amount };
        addLog(room, `${player.name}の近くでチップが鳴り、ポットが揺れた。`, 'tell');
      } else if (move.action === 'sleeve') {
        if (room.stage === 'declare' && !player.sleeve) return '宣言中に使えるのは、持ち越した袖札の入れ替えです。';
        const original = player.hand[move.index];
        const inserted = player.sleeve ?? draw(room);
        player.sleeve = original;
        player.hand[move.index] = inserted;
        player.evidence = { kind: 'sleeve', slot: move.index, original, inserted: inserted.id };
        updateHand(player);
        addLog(room, `${player.name}の袖口がふっと動いた。`, 'tell');
      } else if (move.action === 'distract') {
        addLog(room, `${player.name}「あそこにUFOが！」 山札のほうで影が動いた。`, 'tell');
        if (randomIndex(100) < 57) {
          const jokerIndex = room.deck.findIndex((card) => card.joker);
          const deckIndex = jokerIndex >= 0 ? jokerIndex : room.deck.findIndex((card) => card.rank === 14);
          const inserted = deckIndex < 0 ? draw(room) : room.deck.splice(deckIndex, 1)[0];
          player.evidence = { kind: 'distract', slot: move.index, original: player.hand[move.index], inserted: inserted.id };
          player.hand[move.index] = inserted;
          updateHand(player);
        }
      }
      player.cheatUsed = true;
    }
  }

  private openScuffle(room: Room, attacker: Player, target: Player, now: number, counter = false) {
    room.scuffle = { attacker: attacker.seat, target: target.seat, endsAt: now + scuffleDuration, swaps: [] };
    if (room.endsAt !== null) room.endsAt += scuffleDuration;
    addLog(room, `${attacker.name}${counter ? 'がカウンターを決め、' : 'が'}${target.name}${counter ? 'がひるんだ。' : 'を殴った。'}`, 'tell', 'punch');
  }

  private endScuffle(room: Room, now: number, cancelled: boolean) {
    const scuffle = room.scuffle;
    if (!scuffle) return;
    room.scuffle = undefined;
    if (room.endsAt !== null) room.endsAt -= Math.max(0, scuffle.endsAt - now);
    const attacker = room.players.find((player) => player.seat === scuffle.attacker);
    const target = room.players.find((player) => player.seat === scuffle.target);
    if (!attacker || !target) return;
    if (cancelled) {
      undoSwaps(attacker, target, scuffle.swaps);
      addLog(room, '退出により、入れ替えを取り消しました。', 'plain', 'resume');
    } else if (scuffle.swaps.length && randomIndex(2) === 0) {
      undoSwaps(attacker, target, scuffle.swaps);
      const fine = take(attacker, accusationFine);
      target.life += fine;
      addLog(room, `${target.name}が${attacker.name}のすり替えに気づき、札を元に戻した。罰金 ${fine} チップ。`, 'result', 'swap-caught');
    } else {
      if (scuffle.swaps.length) attacker.swapEvidence = { target: target.seat, swaps: scuffle.swaps };
      if (scuffle.swaps.length) addLog(room, `${target.name}が回復した。手札の並びがかすかにずれている。`, 'tell', 'resume');
      else addLog(room, `${target.name}が回復した。卓の進行を再開します。`, 'plain', 'resume');
    }
  }

  private accuse(room: Room, accuser: Player, target: Player) {
    if (target.swapEvidence) {
      const victim = room.players.find((player) => player.seat === target.swapEvidence?.target);
      if (victim) undoSwaps(target, victim, target.swapEvidence.swaps);
      target.swapEvidence = undefined;
      accuser.life += take(target, accusationFine);
      addLog(room, `不正発覚！ ${accuser.name}が${target.name}のすり替えを見破った。`, 'result', 'slam-hit');
      return;
    }
    const proof = target.evidence;
    if (!proof) {
      target.life += take(accuser, 50);
      take(accuser, 50);
      addLog(room, `冤罪！ ${accuser.name}が${target.name}を告発したが、証拠は見つからなかった。`, 'result', 'slam-miss');
      return;
    }
    if (proof.kind === 'skim') {
      room.pot += take(target, proof.amount ?? 0);
    } else if (proof.original && proof.slot !== undefined) {
      const slot = target.hand.findIndex((card) => card.id === proof.inserted);
      target.hand[slot < 0 ? proof.slot : slot] = proof.original;
      if (proof.kind === 'sleeve') target.sleeve = null;
      updateHand(target);
    }
    target.evidence = null;
    accuser.life += take(target, accusationFine);
    addLog(room, `不正発覚！ ${target.name}の${names[proof.kind]}を${accuser.name}が見破った。`, 'result', 'slam-hit');
  }

  private view(room: Room, userId: string, now: number): PokerRoomView {
    const attacker = room.players.find((player) => player.seat === room.scuffle?.attacker);
    const target = room.players.find((player) => player.seat === room.scuffle?.target);
    const activeScuffle = room.scuffle && attacker && target ? room.scuffle : undefined;
    return {
      code: room.code, phase: room.phase, stage: room.stage, revision: room.revision, round: room.round, serverTime: now,
      endsAt: room.endsAt, pot: room.pot, ante: room.ante, offeredRaise: room.offeredRaise,
      matchOver: room.matchOver, logs: room.logs, result: room.result,
      scuffle: activeScuffle && attacker && target ? {
        attacker: attacker.name, target: target.name, endsAt: activeScuffle.endsAt,
        role: attacker.userId === userId ? 'attacker' : target.userId === userId ? 'target' : 'observer',
        ...(attacker.userId === userId ? { targetHand: target.hand, swapsLeft: maxScuffleSwaps - activeScuffle.swaps.length } : {}),
      } : undefined,
      players: room.players.map((player) => {
        const you = player.userId === userId;
        const show = room.phase === 'finished' || (you && (!activeScuffle || player !== target));
        return {
          seat: player.seat, name: player.name, you, life: player.life, active: player.active, bot: player.bot,
          won: player.won, wins: player.wins, exchanged: player.exchanged, responded: player.response !== null,
          claim: you || room.stage === 'respond' || room.phase === 'finished' ? player.claim : null,
          hand: show ? player.hand : player.hand.map(() => null),
          rank: show && player.hand.length ? player.rank : null, sleeve: you && show ? player.sleeve : null,
          canCheat: you && canCheat(room, player), canAccuse: you && player.active && !player.accused && room.phase === 'playing',
          canFlip: you && player.active && !player.flipped && player.life >= flipCost && room.phase === 'playing',
          canPunch: you && canPunch(room, player),
        };
      }),
    };
  }
}
