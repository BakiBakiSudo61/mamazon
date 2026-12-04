import {
  card,
  tier,
  threshold,
  upgrades,
  type CardId,
  type Upgrade,
} from './catalog';

const integer = (n: number) => Math.floor(Math.random() * n);
const cap = (n: number) =>
  Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(n)));
export type Ticket = {
  id: CardId;
  serial: string;
  stake: number;
  face: string[];
  prize: number;
  started: number;
  mask: string;
  ready: boolean;
  choice: number;
  opened: number;
  secret: number;
  used: number[];
  count: number;
};
export type Lane = {
  selected: CardId;
  ticket: Ticket | null;
  start: number;
  due: number;
  next: number;
  repeat: boolean;
  result: string;
};
export function initialGame() {
  return {
    version: 1,
    money: 1000,
    pp: 0,
    lifetime: 0,
    pool: 0,
    combo: 0,
    last: 0,
    gauge: 0,
    feverEnd: 0,
    clockEnd: 0,
    cooldown: 0,
    levels: Object.fromEntries(
      Object.keys(upgrades).map((k) => [k, 0]),
    ) as Record<Upgrade, number>,
    ticket: null as Ticket | null,
    lastFace: [] as string[],
    lastId: null as CardId | null,
    result: '',
    lanes: Array.from(
      { length: 5 },
      (): Lane => ({
        selected: 'lucky',
        ticket: null,
        start: 0,
        due: 0,
        next: 0,
        repeat: false,
        result: '',
      }),
    ),
  };
}
export type Game = ReturnType<typeof initialGame>;
export function price(g: Game, id: CardId) {
  return id === 'devil'
    ? g.money
    : Math.ceil(card(id).cost * (1 - 0.02 * g.levels.discount));
}
export function canBuy(g: Game, id: CardId, now: number) {
  return (
    g.lifetime >= threshold[tier(id) - 1] &&
    g.money >= price(g, id) &&
    (id !== 'devil' || g.money >= card(id).cost) &&
    (id !== 'rescue' || g.money < 100) &&
    (id !== 'clock' || now >= g.cooldown)
  );
}
const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
function buy(g: Game, id: CardId, now: number): Ticket | null {
  if (!canBuy(g, id, now)) return null;
  const cost = price(g, id);
  const stake = id === 'devil' ? cost : card(id).cost;
  g.money -= cost;
  const luck = 0.005 * g.levels.luck;
  const roll = Math.random();
  const t: Ticket = {
    id,
    serial: crypto.randomUUID(),
    stake,
    face: [],
    prize: 0,
    started: 0,
    mask: '',
    ready: false,
    choice: -1,
    opened: -1,
    secret: -1,
    used: [],
    count: 0,
  };
  switch (id) {
    case 'rescue':
      t.prize = 100 + integer(201);
      t.face = [t.prize + ' G'];
      break;
    case 'lucky':
      t.prize = stake * (roll < 0.1 ? 3.5 : roll < 0.6 + luck ? 1.5 : 0);
      t.face =
        roll < 0.1
          ? ['★', '★', '★']
          : t.prize
            ? ['♣', '♣', '♣']
            : ['♣', '★', '♦'];
      break;
    case 'shot':
    case 'devil':
      t.prize =
        roll < (id === 'shot' ? 0.525 : 0.3) + luck
          ? stake * (id === 'shot' ? 2 : 5)
          : 0;
      t.face = [t.prize ? '当たり' : 'ハズレ'];
      break;
    case 'hunt': {
      const target = integer(10);
      t.face = ['当選 ' + target];
      for (const multiplier of [1, 2, 3, 4]) {
        const hit = Math.random() < 0.112 + luck;
        const n = hit ? target : (target + 1 + integer(9)) % 10;
        t.face.push(n + ' ／ ' + stake * multiplier + ' G');
        if (hit) t.prize += stake * multiplier;
      }
      break;
    }
    case 'boost': {
      const mult = roll < 0.01 ? 50 : roll < 0.11 ? 5 : 2;
      const base = Math.random() < 0.82 + luck ? stake / 2 : 0;
      t.prize = base * mult;
      t.face = [base + ' G', '×' + mult];
      break;
    }
    case 'bingo': {
      const marks = Array.from(
        { length: 9 },
        () => Math.random() < 0.535 + luck,
      );
      const count = lines.filter((line) => line.every((i) => marks[i])).length;
      const mult = [0, 0.8, 2, 5, 8, 10, 12, 14, 15][count];
      t.prize = stake * mult;
      t.face = marks.map((m) => (m ? '●' : '×'));
      break;
    }
    case 'jackpot':
      g.pool = cap(g.pool + cost * 0.8);
      t.secret = Number(roll < 0.01 + luck);
      t.face = [t.secret ? 'JACKPOT' : '×0.3'];
      break;
    case 'monty':
      t.secret = integer(3);
      t.face = ['Ⅰ', 'Ⅱ', 'Ⅲ'];
      break;
    case 'roulette':
      t.secret = integer(6);
      t.face = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'];
      break;
    case 'clock':
      t.face = ['30秒 ×2'];
      break;
    case 'speed':
    case 'area':
      t.face = [id === 'area' ? 'STOP' : 'FINISH'];
      break;
    case 'chain':
      t.face = ['×0.5'];
      break;
    case 'blackjack':
    case 'double':
      t.face = ['？'];
      break;
  }
  return t;
}
export function startManual(g: Game, id: CardId, now: number) {
  if (!g.ticket) {
    g.ticket = buy(g, id, now);
    if (g.ticket) g.result = '';
  }
}
function finish(g: Game, t: Ticket, manual: boolean, now: number) {
  if (t.id === 'jackpot') {
    t.prize = t.secret ? g.pool : t.stake * 0.3;
    if (t.secret) g.pool = 0;
  }
  const crit = manual && Math.random() < 0.05 * g.levels.critical;
  const factor =
    (1 + 0.1 * g.levels.payout) *
    (manual ? 1 + 0.2 * g.levels.material : 1) *
    (crit ? 2 : 1) *
    (now < g.feverEnd ? 2 : 1) *
    (now < g.clockEnd ? 2 : 1);
  const won = cap(t.prize * (t.id === 'rescue' ? 1 : factor));
  g.money = cap(g.money + won);
  if (manual) {
    g.combo = now - g.last <= 10000 ? g.combo + 1 : 1;
    g.last = now;
    g.gauge += 5 * g.levels.fever;
    if (g.gauge >= 100) {
      g.feverEnd = now + 15000;
      g.gauge = 0;
    }
  }
  const points =
    [1, 5, 20][tier(t.id) - 1] * (manual ? 2 : 1) +
    (manual ? Math.min(5, Math.floor(g.combo / 5)) : 0);
  g.pp = cap(g.pp + points);
  g.lifetime = cap(g.lifetime + points);
  if (t.id === 'clock') {
    g.clockEnd = now + 30000;
    g.cooldown = now + 60000;
  }
  const result = `${card(t.id).name} ${won.toLocaleString()} G ／ +${points} PP${crit && won && t.id !== 'rescue' ? '・クリティカル' : ''}`;
  if (manual) {
    g.ticket = null;
    g.result = result;
    g.lastId = t.id;
    switch (t.id) {
      case 'monty':
        g.lastFace = ['当たりの扉 ' + (t.secret + 1)];
        break;
      case 'roulette':
        g.lastFace = [t.prize ? '利確' : 'ドクロ'];
        break;
      case 'double':
        g.lastFace = [t.prize ? '利確' : 'ハズレ'];
        break;
      case 'area':
        g.lastFace = [Math.floor((progress(t) * 100) / CELLS) + '%'];
        break;
      case 'blackjack':
        g.lastFace = [String(t.count)];
        break;
      default:
        g.lastFace = t.face;
    }
  }
  return result;
}
export const CELLS = 48 * 20;
export function progress(t: Ticket) {
  return t.mask.split('1').length - 1;
}
export function anotherPanel(t: Ticket, face: string) {
  t.ready = false;
  t.mask = '';
  t.serial = crypto.randomUUID();
  t.face = [face];
}
export function scratch(g: Game, serial: string, mask: string, now: number) {
  const t = g.ticket;
  if (!t || t.serial !== serial || t.ready) return;
  t.mask = mask;
  t.started ||= now;
  const percent = (progress(t) * 100) / CELLS;
  if (t.id === 'area') {
    if (percent > 95) finish(g, t, true, now);
    return;
  }
  if (percent < 65) return;
  t.ready = true;
  switch (t.id) {
    case 'monty':
    case 'roulette':
      return;
    case 'speed':
      t.prize =
        t.stake *
        (now - t.started <= 3000 ? 2.5 : now - t.started <= 5000 ? 1.5 : 0);
      break;
    case 'blackjack':
      t.count += 1 + integer(11);
      t.face = [String(t.count)];
      t.prize =
        t.stake *
        (t.count === 21
          ? 4
          : t.count >= 17 && t.count <= 20
            ? 1.5 + (t.count - 17) / 6
            : 0);
      if (t.count < 21) return;
      break;
    case 'double':
      if (Math.random() < 0.55 + 0.005 * g.levels.luck) {
        t.prize = cap((t.prize || t.stake) * 2);
        t.face = [t.prize.toLocaleString() + ' G'];
        return;
      }
      t.prize = 0;
      break;
    case 'chain':
      t.count++;
      t.prize = t.stake * 0.5 * t.count;
      if (Math.random() < 0.55 + 0.005 * g.levels.luck) {
        anotherPanel(t, '×' + (t.count + 1) * 0.5);
        return;
      }
      break;
  }
  finish(g, t, true, now);
}
export function choose(g: Game, n: number, now: number) {
  const t = g.ticket;
  if (!t?.ready) return;
  if (t.id === 'monty' && n >= 0 && n < 3 && n !== t.opened) {
    if (t.choice < 0) {
      t.choice = n;
      const goats = [0, 1, 2].filter((i) => i !== n && i !== t.secret);
      t.opened = goats[integer(goats.length)];
      return;
    }
    t.prize = n === t.secret ? 2 * t.stake : 0;
  } else if (t.id === 'roulette' && n >= 0 && n < 6 && !t.used.includes(n)) {
    t.used.push(n);
    if (n === t.secret) {
      g.money = Math.floor(g.money / 2);
      t.prize = 0;
    } else {
      t.prize += 2000000;
      if (t.used.length < 5) return;
    }
  } else return;
  finish(g, t, true, now);
}
export function cash(g: Game, now: number) {
  const t = g.ticket;
  if (!t) return;
  if (t.id === 'area') {
    const p = (100 * progress(t)) / CELLS;
    t.prize = t.stake * (p >= 90 ? 4 : p >= 85 ? 2 : p >= 70 ? 1.3 : 0);
  } else if (
    !t.ready ||
    !['blackjack', 'double', 'roulette'].includes(t.id) ||
    !t.prize
  )
    return;
  finish(g, t, true, now);
}
export function upgradeCost(g: Game, k: Upgrade) {
  return Math.ceil(upgrades[k][2] * 1.6 ** g.levels[k]);
}
export function improve(g: Game, k: Upgrade) {
  const cost = upgradeCost(g, k);
  const wallet = upgrades[k][4] === 'PP' ? 'pp' : 'money';
  if (g.levels[k] >= upgrades[k][3] || g[wallet] < cost) return;
  g[wallet] -= cost;
  g.levels[k]++;
}
export function loadLane(g: Game, lane: Lane, now: number) {
  if (lane.ticket || !card(lane.selected).auto) return;
  lane.ticket = buy(g, lane.selected, now);
  if (!lane.ticket) {
    lane.repeat = false;
    return;
  }
  lane.start = now;
  lane.due = now + (5000 - 300 * g.levels.speed) / (now < g.clockEnd ? 2 : 1);
}
export function tick(g: Game, owned: boolean[], now: number) {
  const t = g.ticket;
  if (t?.id === 'speed' && t.started && now - t.started > 5000)
    finish(g, t, true, now);
  g.lanes.forEach((lane, i) => {
    if (!owned[i]) return;
    const ticket = lane.ticket;
    if (ticket && now >= lane.due) {
      if (ticket.id === 'chain') {
        ticket.count++;
        ticket.prize = ticket.stake * 0.5 * ticket.count;
        if (Math.random() < 0.55 + 0.005 * g.levels.luck) {
          lane.start = now;
          lane.due =
            now + (5000 - 300 * g.levels.speed) / (now < g.clockEnd ? 2 : 1);
          return;
        }
      }
      lane.result = finish(g, ticket, false, now);
      lane.ticket = null;
      lane.next = now + (g.levels.skip ? 0 : 1000);
    }
    if (!lane.ticket && lane.repeat && g.levels.refill && now >= lane.next)
      loadLane(g, lane, now);
  });
}
