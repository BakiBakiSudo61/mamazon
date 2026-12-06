import {
  ammoPreviewDuration,
  caseItemNames,
  boxPrices,
  itemNames,
  type Bid,
  type BoxType,
  type CaseDrop,
  type CaseOptions,
  type GameEvent,
  type GameKey,
  type GameMove,
  type GameView,
  type ItemCard,
  type ItemKey,
} from '../../../shared/pvpTables';
import { randomIndex } from '../durable-objects/casinoRoomStorage';

const turnDuration = 20_000;
const revealDuration = 3_500;
const caseInterval = 3_000;
const startingLife = 3;

const shotRecoveryDuration = 2400;
const buckshotTurnDuration = 35000;
const reloadPause = 5000;
const items = Object.keys(itemNames) as ItemKey[];

interface Player {
  seat: number;
  score: number;
  life: number;
  dice: number[];
  /** 伏せて配った道具。open になるまで本人にも中身を見せない */
  items: { id: number; item: ItemKey; open: boolean }[];
  peek: boolean | null;
  skipped: boolean;
  drops: CaseDrop[];
}

export interface Match {
  /** false なら道具を配らない */
  items?: boolean;
  ammoVisibleUntil?: number;
  actionAvailableAt?: number;
  game: GameKey;
  options: CaseOptions;
  players: Player[];
  stage: GameView['stage'];
  round: number;
  turn: number | null;
  dueAt: number;
  winners: number[];
  bid: Bid | null;
  charges: boolean[];
  direction: number;
  boosted: boolean;
  event: GameEvent;
  message: string;
}

function emit(m: Match, event: Omit<GameEvent, 'id'>, message: string) {
  m.event = { ...event, id: m.event.id + 1 };
  m.message = message;
}

const loot = [
  { ceiling: 55, percent: 35, rarity: 'common' },
  { ceiling: 85, percent: 85, rarity: 'rare' },
  { ceiling: 97, percent: 200, rarity: 'epic' },
  { ceiling: 100, percent: 650, rarity: 'legendary' },
] as const;

function drawDrop(type: BoxType): CaseDrop {
  const roll = randomIndex(100);
  const index = loot.findIndex((level) => roll < level.ceiling);
  const level = loot[index];
  return {
    name: caseItemNames[type][index],
    value: (boxPrices[type] * level.percent) / 100,
    rarity: level.rarity,
  };
}

export function createMatch(
  game: GameKey,
  seats: number[],
  options: CaseOptions & { items?: boolean },
  now: number,
): Match {
  if (seats.length < 2 || seats.length > 4 || seats.length !== new Set(seats).size)
    throw new Error('2〜4席の参加者が必要です。');
  if (
    !(
      Object.hasOwn(boxPrices, options.boxType) &&
      Number.isInteger(options.boxCount) &&
      options.boxCount >= 1 &&
      options.boxCount <= 5
    )
  )
    throw new Error('ケースの種類と個数を確認してください。');
  const m: Match = {
    game,
    options: { boxType: options.boxType, boxCount: options.boxCount },
    items: options.items !== false,
    players: seats.map((seat) => ({
      seat,
      score: 0,
      life: game === 'liars-dice' ? 5 : startingLife,
      dice: [],
      items: [],
      skipped: false,
      peek: null,
      drops: [],
    })),
    stage: 'turn',
    turn: seats[0],
    dueAt: now + turnDuration,
    round: 0,
    winners: [],
    boosted: false,
    bid: null,
    direction: 1,
    charges: [],
    event: { kind: 'start', id: 0 },
    message: '',
  };
  if (game === 'case-battle') {
    for (const p of m.players)
      p.drops = Array.from({ length: options.boxCount }, () => drawDrop(options.boxType));
    m.stage = 'opening';
    m.turn = null;
    m.dueAt = now + caseInterval;
    emit(m, { kind: 'start' }, 'ケースを開封します。');
  } else if (game === 'liars-dice') rollDice(m, now);
  else reload(m, now);
  return m;
}

function finish(m: Match, winners: number[]) {
  m.stage = 'finished';
  m.turn = null;
  m.dueAt = 0;
  m.winners = winners;
}

function openCase(m: Match, now: number) {
  m.round++;
  for (const p of m.players) p.score += p.drops[m.round - 1].value;
  emit(m, { kind: 'open' }, `${m.round}箱目を全席同時に開封しました。`);
  if (m.round === m.options.boxCount) {
    const highest = Math.max(...m.players.map((p) => p.score));
    finish(
      m,
      m.players.filter((p) => p.score === highest).map((p) => p.seat),
    );
  } else m.dueAt = now + caseInterval;
}

export function casePrize(m: Match): number {
  return m.players.reduce((sum, p) => sum + p.score, 0);
}

function rollDice(m: Match, now: number) {
  m.round++;
  for (const p of m.players) p.dice = Array.from({ length: p.life }, () => randomIndex(6) + 1);
  m.bid = null;
  m.stage = 'turn';
  m.dueAt = now + turnDuration;
  emit(m, { kind: 'roll' }, `第${m.round}ラウンド。自分の出目から場の合計を予想してください。`);
}

function reload(m: Match, now: number) {
  m.round++;
  const total = 2 + randomIndex(7);
  const live = 1 + randomIndex(total - 1);
  m.charges = Array.from({ length: total }, (_, index) => index < live);
  for (let i = total - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [m.charges[i], m.charges[j]] = [m.charges[j], m.charges[i]];
  }
  for (const p of m.players) {
    p.peek = null;
    p.items =
      p.life && m.items !== false
        ? Array.from({ length: 2 + randomIndex(3) }, (_, k) => ({
            id: m.round * 10 + k,
            item: items[randomIndex(items.length)],
            open: false,
          }))
        : [];
  }
  m.stage = 'turn';
  m.ammoVisibleUntil = now + ammoPreviewDuration;
  m.actionAvailableAt = m.ammoVisibleUntil;
  m.dueAt = m.actionAvailableAt + buckshotTurnDuration;
  emit(m, { kind: 'load' }, `第${m.round}ラウンド。装填が完了しました。`);
}

function nextSeat(m: Match, from: number) {
  let index = m.players.findIndex((p) => p.seat === from);
  for (;;) {
    index = (index + m.direction + m.players.length) % m.players.length;
    const candidate = m.players[index];
    if (!candidate.life) continue;
    if (!candidate.skipped) return candidate.seat;
    candidate.skipped = false;
  }
}

function remainingDice(m: Match) {
  return m.players.reduce((n, p) => n + p.life, 0);
}

function declare(m: Match, actor: Player, face: unknown, count: unknown, now: number) {
  if (
    typeof face !== 'number' ||
    !Number.isInteger(face) ||
    face < 1 ||
    face > 6 ||
    typeof count !== 'number' ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > remainingDice(m)
  )
    throw new Error('有効な目と個数を選んでください。');
  if (m.bid && (count < m.bid.count || (count === m.bid.count && face <= m.bid.face)))
    throw new Error('前の宣言より大きくしてください。');
  m.bid = { seat: actor.seat, face, count };
  m.turn = nextSeat(m, actor.seat);
  m.dueAt = now + turnDuration;
  emit(m, { kind: 'bid', actor: actor.seat }, `席${actor.seat + 1}が「${face}の目が${count}個以上」と宣言。`);
}

function doubt(m: Match, actor: Player, now: number) {
  if (!m.bid) throw new Error('最初の手番は宣言してください。');
  const { count, face, seat } = m.bid;
  const actual = m.players.reduce((n, p) => n + p.dice.filter((die) => die === face).length, 0);
  const loser = actual >= count ? actor : m.players.find((p) => p.seat === seat)!;
  loser.life--;
  emit(
    m,
    { kind: 'doubt', actor: actor.seat, target: loser.seat, out: loser.life === 0 },
    `全員公開。${face}の目は${actual}個。席${loser.seat + 1}がダイスを1個失いました。`,
  );
  const survivors = m.players.filter((p) => p.life > 0);
  if (survivors.length === 1) return finish(m, [survivors[0].seat]);
  m.turn = loser.life ? loser.seat : nextSeat(m, loser.seat);
  m.stage = 'reveal';
  // 脱落した席は自分を撃つ演出があるので、公開時間を少し長くとる
  m.dueAt = now + revealDuration + (loser.life ? 0 : 2500);
}

function target(m: Match, seat: unknown) {
  const p = m.players.find((p) => p.seat === seat && p.life > 0);
  if (!p) throw new Error('参加中の席を選んでください。');
  return p;
}

function consumeCharge(m: Match) {
  for (const p of m.players) p.peek = null;
  return m.charges.shift()!;
}

function scheduleReload(m: Match, now: number) {
  if (!m.charges.length) {
    m.stage = 'reveal';
    m.dueAt = now + reloadPause;
  }
}

function pulse(m: Match, actor: Player, seat: unknown, now: number) {
  const victim = target(m, seat);
  const live = consumeCharge(m);
  const damage = live ? (m.boosted ? 2 : 1) : 0;
  victim.life = Math.max(0, victim.life - damage);
  const keep = victim === actor && !live;
  emit(
    m,
    { kind: 'pulse', actor: actor.seat, target: victim.seat, live, damage, out: live && victim.life === 0 },
    `席${actor.seat + 1} → 席${victim.seat + 1}。${live ? `実弾で${damage}ダメージ。` : '空弾。'}${keep ? '手番を継続します。' : ''}`,
  );
  const survivors = m.players.filter((p) => p.life > 0);
  if (survivors.length === 1) return finish(m, [survivors[0].seat]);
  if (!keep) {
    m.turn = nextSeat(m, actor.seat);
    m.boosted = false;
  }
  m.actionAvailableAt = now + shotRecoveryDuration;
  m.dueAt = m.actionAvailableAt + buckshotTurnDuration;
  scheduleReload(m, now);
}

/** 伏せたカードをめくる。手番に関係なく、自分のカードならいつでもめくれる */
export function flipCard(m: Match, seat: number, index: unknown) {
  if (m.game !== 'buckshot' || m.stage === 'finished') throw new Error('いまはカードをめくれません。');
  const actor = m.players.find((p) => p.seat === seat && p.life > 0);
  const card = actor && typeof index === 'number' ? actor.items[index] : undefined;
  if (!card) throw new Error('めくるカードを選んでください。');
  card.open = true;
}

function activateItem(m: Match, actor: Player, index: unknown, seat: unknown, now: number) {
  const card = typeof index === 'number' ? actor.items[index] : undefined;
  if (!card) throw new Error('このアイテムは所持していません。');
  if (!card.open) throw new Error('先にカードをめくってください。');
  const item = card.item;
  const event: Omit<GameEvent, 'id'> = { kind: 'item', actor: actor.seat, item };
  let message = `席${actor.seat + 1}が${itemNames[item]}を使用。`;
  switch (item) {
    case 'lens':
      actor.peek = m.charges[0];
      break;
    case 'vent':
      event.live = consumeCharge(m);
      message += event.live ? '実弾を排出。' : '空弾を排出。';
      scheduleReload(m, now);
      break;
    case 'boost':
      if (m.boosted) throw new Error('すでに増幅しています。');
      m.boosted = true;
      break;
    case 'heal':
      if (actor.life >= startingLife) throw new Error('ライフは満タンです。');
      actor.life++;
      break;
    case 'jammer': {
      const victim = target(m, seat);
      if (victim === actor || victim.skipped) throw new Error('まだ妨害していない相手を選んでください。');
      victim.skipped = true;
      event.target = victim.seat;
      message += `席${victim.seat + 1}の次の手番をスキップ。`;
      break;
    }
    case 'reverse':
      m.direction *= -1;
      break;
  }
  // Give every seat time to see the item resolve before another action replaces its event.
  m.actionAvailableAt = now + 1800;
  m.dueAt = Math.max(m.dueAt, m.actionAvailableAt + 1000);
  actor.items.splice(index as number, 1);
  emit(m, event, message);
}

function apply(m: Match, actor: Player, raw: unknown, now: number) {
  if (!raw || typeof raw !== 'object') throw new Error('操作を選んでください。');
  const move = raw as Partial<GameMove>;
  if (m.game === 'liars-dice') {
    if (move.action === 'bid') return declare(m, actor, move.face, move.count, now);
    if (move.action === 'doubt') return doubt(m, actor, now);
  } else if (m.game === 'buckshot') {
    if (move.action === 'pulse') return pulse(m, actor, move.target, now);
    if (move.action === 'item') return activateItem(m, actor, move.index, move.target, now);
  }
  throw new Error('この卓では使えない操作です。');
}

/** A user may act only on the current turn. The room checks the expected revision first. */
export function stepMatch(m: Match, seat: number, raw: unknown, now: number): void {
  if (m.stage !== 'turn' || seat !== m.turn) throw new Error('手番を待ってください。');
  if (now < (m.actionAvailableAt ?? 0)) throw new Error('演出が終わるまでお待ちください。');
  if (now >= m.dueAt) throw new Error('手番の制限時間が過ぎました。');
  apply(m, target(m, seat), raw, now);
}

function autoBid(m: Match, p: Player): GameMove {
  const possible = remainingDice(m);
  const counts = Array.from({ length: 6 }, (_, i) => p.dice.filter((face) => face === i + 1).length);
  const bid = m.bid;
  if (bid && (bid.count > counts[bid.face - 1] + Math.ceil((possible - p.life) / 6) || randomIndex(3) === 0))
    return { action: 'doubt' };
  const choices = counts
    .map((held, i) => {
      const face = i + 1;
      const minimum = !bid ? 1 : bid.count + Number(face <= bid.face);
      const count = Math.max(minimum, held);
      return { face, count, confidence: held - count };
    })
    .filter((choice) => choice.count <= possible)
    .sort((a, b) => b.confidence - a.confidence);
  return choices.length
    ? { action: 'bid', count: choices[0].count, face: choices[0].face }
    : { action: 'doubt' };
}

/** The room calls this at the server deadline, or earlier for a Bot's thinking delay. */
export function autoStep(m: Match, now: number): void {
  if (m.stage === 'finished' || now < (m.actionAvailableAt ?? 0)) return;
  if (m.stage !== 'turn' && now < m.dueAt) return;
  if (m.stage === 'opening') return openCase(m, now);
  if (m.stage === 'reveal') {
    if (m.game === 'liars-dice') return rollDice(m, now);
    return reload(m, now);
  }
  const actor = target(m, m.turn);
  if (m.game === 'liars-dice') {
    apply(m, actor, autoBid(m, actor), now);
  } else {
    const opponents = m.players.filter((p) => p !== actor && p.life > 0);
    const opponent = opponents[randomIndex(opponents.length)];
    // Bot は手番が来たら手札を全部めくってから考える
    actor.items.forEach((card) => (card.open = true));
    const has = (key: ItemKey) => actor.items.findIndex((card) => card.item === key);
    if (now < m.dueAt && has('heal') >= 0 && actor.life < startingLife)
      return activateItem(m, actor, has('heal'), undefined, now);
    if (now < m.dueAt && has('lens') >= 0 && actor.peek === null)
      return activateItem(m, actor, has('lens'), undefined, now);
    pulse(m, actor, actor.peek === false ? actor.seat : opponent.seat, now);
  }
}

export function viewMatch(m: Match, viewerSeat: number, now = Date.now()): GameView {
  const revealed = m.game === 'liars-dice' && (m.stage === 'reveal' || m.stage === 'finished');
  const live = m.charges.filter(Boolean).length;
  return {
    game: m.game,
    stage: m.stage,
    round: m.round,
    turn: m.turn,
    dueAt: m.dueAt,
    winners: [...m.winners],
    event: { ...m.event },
    message: m.message,
    bid: m.bid ? { ...m.bid } : null,
    direction: m.direction,
    boosted: m.boosted,
    ammoVisibleUntil: m.ammoVisibleUntil,
    actionAvailableAt: m.actionAvailableAt,
    charges: now < (m.ammoVisibleUntil ?? 0) ? { live, blank: m.charges.length - live } : null,
    peek: m.players.find((p) => p.seat === viewerSeat)?.peek ?? null,
    players: m.players.map((p) => ({
      seat: p.seat,
      score: p.score,
      life: p.life,
      skipped: p.skipped,
      diceCount: m.game === 'liars-dice' ? p.life : 0,
      dice: m.game === 'liars-dice' && (p.seat === viewerSeat || revealed) ? [...p.dice] : null,
      items:
        m.game === 'buckshot' && p.seat === viewerSeat
          ? p.items.map((card): ItemCard => ({ id: card.id, item: card.open ? card.item : null, open: card.open }))
          : null,
      itemCount: p.items.length,
      openCount: p.items.filter((card) => card.open).length,
      drop: m.game === 'case-battle' && m.round > 0 ? { ...p.drops[m.round - 1] } : null,
    })),
  };
}
