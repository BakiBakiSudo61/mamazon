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
    version: 2,
    /** ファイナンス残高（円の整数部）。サーバーが読み込むたびに入れ直すので、保存値には意味がない */
    money: 0,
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
    /** 旧G時代の残高とプール。ファイナンスには換算せず、記録としてだけ残す */
    legacy: null as null | { money: number; pool: number },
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
/** 強化レベル。上限を下げた強化に昔のレベルが残っていても、効果は上限までにする */
export const level = (g: Game, k: Upgrade) =>
  Math.min(g.levels[k] ?? 0, upgrades[k][3]);
/** 配当にかかる強化の倍率。手動は全部最大で約1.072倍、自動機は1.025倍まで */
export function boost(g: Game, manual: boolean) {
  return (
    (1 + 0.005 * level(g, 'payout')) *
    (manual ? 1 + 0.005 * level(g, 'material') : 1) *
    (manual ? 1 + 0.005 * level(g, 'critical') : 1)
  );
}
export function price(g: Game, id: CardId) {
  return id === 'devil' ? g.money : card(id).cost;
}
export function canBuy(g: Game, id: CardId, now: number) {
  return (
    g.lifetime >= threshold[tier(id) - 1] &&
    g.money >= price(g, id) &&
    (id !== 'devil' || g.money >= card(id).cost) &&
    id !== 'rescue' &&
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
    case 'lucky':
      t.prize = stake * (roll < 0.1 ? 3 : roll < 0.5 ? 1.5 : 0);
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
        roll < (id === 'shot' ? 0.45 : 0.18)
          ? stake * (id === 'shot' ? 2 : 5)
          : 0;
      t.face = [t.prize ? '当たり' : 'ハズレ'];
      break;
    case 'hunt': {
      const target = integer(10);
      t.face = ['当選 ' + target];
      for (const multiplier of [1, 2, 3, 4]) {
        const hit = Math.random() < 0.09;
        const n = hit ? target : (target + 1 + integer(9)) % 10;
        t.face.push(n + ' ／ ' + stake * multiplier + ' 円');
        if (hit) t.prize += stake * multiplier;
      }
      break;
    }
    case 'boost': {
      const mult = roll < 0.01 ? 50 : roll < 0.11 ? 5 : 2;
      const base = Math.random() < 0.65 ? stake / 2 : 0;
      t.prize = base * mult;
      t.face = [base + ' 円', '×' + mult];
      break;
    }
    case 'bingo': {
      const marks = Array.from(
        { length: 9 },
        () => Math.random() < 0.453,
      );
      const count = lines.filter((line) => line.every((i) => marks[i])).length;
      const mult = [0, 0.8, 2, 5, 8, 10, 12, 14, 15][count];
      t.prize = stake * mult;
      t.face = marks.map((m) => (m ? '●' : '×'));
      break;
    }
    case 'jackpot':
      g.pool = cap(g.pool + cost * 0.7);
      t.secret = Number(roll < 0.01);
      t.face = ['？'];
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
      t.prize = stake * 0.9;
      t.face = ['30秒 加速'];
      break;
    case 'speed':
      // 当たり券かどうかは購入時に決まり、削り終えるまで見えない
      t.secret = Number(roll < 0.36);
      t.face = ['FINISH'];
      break;
    case 'area':
      // 爆発ライン（%）。60〜98%のどこかで、削り終えるまで見えない
      t.secret = 60 + integer(39);
      t.face = ['STOP'];
      break;
    case 'chain':
      t.face = ['×0.4'];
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
    t.prize = t.secret ? g.pool : t.stake * 0.2;
    t.face = [t.secret ? 'JACKPOT' : '×0.2'];
    if (t.secret) g.pool = 0;
  }
  // クリティカルの期待値は boost() に含めてある（2倍 × 確率 = +確率）
  const crit = manual && Math.random() < 0.005 * level(g, 'critical');
  const factor =
    (1 + 0.005 * level(g, 'payout')) *
    (manual ? 1 + 0.005 * level(g, 'material') : 1) *
    (crit ? 2 : 1);
  const won = cap(t.prize * factor);
  g.money = cap(g.money + won);
  if (manual) {
    g.combo = now - g.last <= 10000 ? g.combo + 1 : 1;
    g.last = now;
    g.gauge += 5 * level(g, 'fever');
    if (g.gauge >= 100) {
      g.feverEnd = now + 15000;
      g.gauge = 0;
    }
  }
  const points =
    ([1, 5, 20][tier(t.id) - 1] * (manual ? 2 : 1) +
      (manual ? Math.min(5, Math.floor(g.combo / 5)) : 0)) *
    (now < g.feverEnd ? 2 : 1);
  g.pp = cap(g.pp + points);
  g.lifetime = cap(g.lifetime + points);
  if (t.id === 'clock') {
    g.clockEnd = now + 30000;
    g.cooldown = now + 60000;
  }
  const result = `${card(t.id).name} ${won.toLocaleString()} 円 ／ +${points} PP${crit && won ? '・クリティカル' : ''}`;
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
        g.lastFace =
          t.face[0] === '爆発'
            ? ['爆発', t.secret + '%']
            : [Math.floor((progress(t) * 100) / CELLS) + '%', t.secret + '%'];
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
/** ロシアンルーレットで、ドクロ以外を1マス開けるごとの賞金 */
export const rouletteStep = 600000;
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
    if (percent > t.secret) {
      t.prize = 0;
      t.face = ['爆発'];
      finish(g, t, true, now);
    }
    return;
  }
  if (percent < 65) return;
  t.ready = true;
  switch (t.id) {
    case 'monty':
    case 'roulette':
      return;
    case 'speed': {
      const mult =
        now - t.started <= 3000 ? 2.5 : now - t.started <= 5000 ? 1.5 : 0;
      t.prize = t.secret ? t.stake * mult : 0;
      t.face = [!t.secret ? 'ハズレ' : mult ? '×' + mult : '時間切れ'];
      break;
    }
    case 'blackjack':
      t.count += 1 + integer(11);
      t.face = [String(t.count)];
      t.prize =
        t.stake *
        (t.count === 21
          ? 2.5
          : t.count >= 17 && t.count <= 20
            ? [0.9, 1, 1.1, 1.2][t.count - 17]
            : 0);
      if (t.count < 21) return;
      break;
    case 'double':
      if (Math.random() < 0.45) {
        t.prize = cap((t.prize || t.stake) * 2);
        t.face = [t.prize.toLocaleString() + ' 円'];
        return;
      }
      t.prize = 0;
      break;
    case 'chain':
      t.count++;
      t.prize = t.stake * 0.4 * t.count;
      if (Math.random() < 0.55) {
        anotherPanel(t, '×' + ((t.count + 1) * 0.4).toFixed(1));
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
    t.prize = n === t.secret ? 1.35 * t.stake : 0;
  } else if (t.id === 'roulette' && n >= 0 && n < 6 && !t.used.includes(n)) {
    t.used.push(n);
    if (n === t.secret) {
      g.money = Math.floor(g.money / 2);
      t.prize = 0;
    } else {
      t.prize += rouletteStep;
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
    t.prize = t.stake * (p >= 90 ? 3.8 : p >= 85 ? 2.4 : p >= 70 ? 1.2 : 0);
  } else if (
    !t.ready ||
    !['blackjack', 'double', 'roulette'].includes(t.id) ||
    !t.prize
  )
    return;
  finish(g, t, true, now);
}
export function upgradeCost(g: Game, k: Upgrade) {
  return Math.ceil(upgrades[k][2] * 1.6 ** (g.levels[k] ?? 0));
}
export function improve(g: Game, k: Upgrade) {
  const cost = upgradeCost(g, k);
  const wallet = upgrades[k][4] === 'PP' ? 'pp' : 'money';
  if ((g.levels[k] ?? 0) >= upgrades[k][3] || g[wallet] < cost) return;
  g[wallet] -= cost;
  g.levels[k] = (g.levels[k] ?? 0) + 1;
}
export function loadLane(g: Game, lane: Lane, now: number) {
  if (lane.ticket || !card(lane.selected).auto) return;
  lane.ticket = buy(g, lane.selected, now);
  if (!lane.ticket) {
    lane.repeat = false;
    return;
  }
  lane.start = now;
  lane.due = now + (5000 - 300 * level(g, 'speed')) / (now < g.clockEnd ? 2 : 1);
}
export function tick(g: Game, owned: boolean[], now: number) {
  const t = g.ticket;
  if (t?.id === 'speed' && t.started && !t.ready && now - t.started > 5000) {
    t.prize = 0;
    t.face = [t.secret ? '時間切れ' : 'ハズレ'];
    finish(g, t, true, now);
  }
  g.lanes.forEach((lane, i) => {
    if (!owned[i]) return;
    const ticket = lane.ticket;
    if (ticket && now >= lane.due) {
      if (ticket.id === 'chain') {
        ticket.count++;
        ticket.prize = ticket.stake * 0.4 * ticket.count;
        if (Math.random() < 0.55) {
          lane.start = now;
          lane.due =
            now + (5000 - 300 * level(g, 'speed')) / (now < g.clockEnd ? 2 : 1);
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
