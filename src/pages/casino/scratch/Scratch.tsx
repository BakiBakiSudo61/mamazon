import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../../stores/authStore';
import { ordersApi } from '../../../api/orders';
import {
  cards,
  card,
  machineId,
  machinePrices,
  tier,
  threshold,
  upgrades,
  type Upgrade,
  type CardId,
} from './catalog';
import {
  initialGame,
  improve,
  upgradeCost,
  price,
  canBuy,
  tick,
  scratch,
  progress,
  CELLS,
  anotherPanel,
  cash,
  choose,
  startManual,
  loadLane,
  type Game,
} from './game';
import { Foil } from './Foil';
import './scratch.css';

const upgradeKeys = Object.keys(upgrades) as Upgrade[];
const fmt = (n: number) => n.toLocaleString('ja-JP');
export function Scratch() {
  const id = useAuthStore((s) => s.user?.id);
  return id ? <Desk key={id} user={id} /> : null;
}
function Desk({ user }: { user: string }) {
  const key = 'mamazon.scratch.v1.' + user;
  const [game, setGame] = useState(initialGame);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  const state = useRef(game);
  const [owned, setOwned] = useState<boolean[]>([]);
  const [shopError, setShopError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [tab, setTab] = useState<'cards' | 'upgrades' | 'machines'>('cards');
  const [group, setGroup] = useState(1);
  const [selected, setSelected] = useState<CardId>('lucky');
  useEffect(() => {
    let alive = true;
    let release = () => {};
    const held = new Promise<void>((res) => {
      release = res;
    });
    async function open() {
      if (!alive) return;
      try {
        const raw = localStorage.getItem(key);
        const g: Game = raw ? JSON.parse(raw) : initialGame();
        if (g.version !== 1 || !Array.isArray(g.lanes)) throw Error();
        state.current = g;
        setGame(g);
        setActive(true);
        await held;
      } catch {
        if (alive)
          setError(
            '保存データを読み込めませんでした。ブラウザのストレージ設定を確認してください。',
          );
      }
    }
    if (navigator.locks) void navigator.locks.request(key, open);
    else void open();
    return () => {
      alive = false;
      release();
    };
  }, [key]);
  const mutate = useCallback(
    (fn: (g: Game) => void) => {
      if (!active || error) return;
      const g = structuredClone(state.current);
      fn(g);
      try {
        localStorage.setItem(key, JSON.stringify(g));
        state.current = g;
        setGame(g);
      } catch {
        setError(
          '進行を保存できません。空き容量を確認して再読み込みしてください。',
        );
      }
    },
    [active, error, key],
  );
  useEffect(() => {
    let seq = 0;
    let alive = true;
    async function sync() {
      const request = ++seq;
      try {
        const { items } = await ordersApi.getCollection();
        if (alive && request === seq) {
          setOwned(
            machinePrices.map((_, i) =>
              items.some(
                (p) => p.id === machineId(i) && Number(p.total_qty) > 0,
              ),
            ),
          );
          setShopError(false);
        }
      } catch {
        if (alive && request === seq) {
          setOwned([]);
          setShopError(true);
        }
      }
    }
    void sync();
    window.addEventListener('focus', sync);
    const timer = setInterval(sync, 30000);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, [user, refresh]);
  useEffect(() => {
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      const g = state.current;
      if (
        (g.ticket?.id === 'speed' &&
          g.ticket.started &&
          time - g.ticket.started > 5000) ||
        g.lanes.some(
          (l, i) =>
            owned[i] && (l.ticket ? time >= l.due : l.repeat && time >= l.next),
        )
      )
        mutate((s) => tick(s, owned, time));
    }, 150);
    return () => clearInterval(timer);
  }, [mutate, owned]);
  const g = game,
    t = g.ticket;
  const id = t?.id ?? selected;
  const remaining = (end: number) => Math.max(0, Math.ceil((end - now) / 1000));
  const buy = (id: CardId) => {
    setSelected(id === 'rescue' ? 'lucky' : id);
    mutate((s) => startManual(s, id, Date.now()));
  };
  function buyUpgrade(k: Upgrade) {
    mutate((s) => improve(s, k));
  }
  if (!active || error)
    return (
      <p role="status">
        {error ||
          'デスクを開いています。他のタブでプレイ中の場合は、そのタブを閉じてください。'}
      </p>
    );
  return (
    <div className="scratch-desk">
      <header className="scratch-hero">
        <div>
          <h2>スクラッチ工房</h2>
          <p>銀箔を削って賞金を集め、15種類のカードを解放しよう。</p>
        </div>
      </header>
      <div className="scratch-stats">
        {[
          ['所持金', fmt(g.money) + ' G'],
          ['プレイポイント', fmt(g.pp) + ' PP'],
          ['累計PP', fmt(g.lifetime)],
          ['ジャックポット', fmt(g.pool) + ' G'],
        ].map(([label, v]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="scratch-buffs">
        フィーバー{' '}
        {remaining(g.feverEnd) ? remaining(g.feverEnd) + '秒' : g.gauge + '%'}／
        コイン {['10円', '100円', '500円', '金貨', 'ダイヤ'][g.levels.material]}
        {remaining(g.clockEnd) > 0 &&
          'オーバークロック ' + remaining(g.clockEnd) + '秒'}
      </div>
      <div className="scratch-columns">
        <section className="scratch-work">
          <h3>手削りデスク</h3>
          <article className="scratch-ticket">
            <div className="scratch-print">
              MAMAZON LOTTERY <span>✦</span>
            </div>
            <h4>{card(id).name}</h4>
            <p>{card(id).rule}</p>
            {t ? (
              <>
                <div
                  className={'scratch-panel ' + (id === 'bingo' ? 'bingo' : '')}
                >
                  <div>
                    {t.face.map((s, i) => (
                      <b key={i}>{t.ready || progress(t) > 0 ? s : '✦'}</b>
                    ))}
                  </div>
                  {!t.ready && (
                    <Foil
                      key={t.serial}
                      ticket={t}
                      size={g.levels.size}
                      reveal={(mask) =>
                        mutate((s) => scratch(s, t.serial, mask, Date.now()))
                      }
                    />
                  )}
                </div>
                <small>
                  {t.ready
                    ? '銀箔を削りました'
                    : '指・マウスで削る ' +
                      Math.floor((progress(t) * 100) / CELLS) +
                      '%'}
                  {id === 'speed' &&
                    t.started > 0 &&
                    ' ／ 残り' + remaining(t.started + 5000) + '秒'}
                </small>
                {t.ready && (id === 'monty' || id === 'roulette') && (
                  <div className="scratch-choices">
                    {t.face.map((_, i) => (
                      <button
                        key={i}
                        disabled={t.opened === i || t.used.includes(i)}
                        onClick={() => mutate((s) => choose(s, i, Date.now()))}
                      >
                        {i + 1}{' '}
                        {t.opened === i
                          ? 'ハズレ'
                          : t.choice === i
                            ? '続投'
                            : t.used.includes(i)
                              ? '獲得済'
                              : t.choice >= 0
                                ? '乗換'
                                : ''}
                      </button>
                    ))}
                  </div>
                )}
                {t.ready && ['double', 'blackjack'].includes(id) && (
                  <button
                    onClick={() =>
                      mutate((s) => {
                        if (s.ticket?.serial === t.serial && s.ticket.ready)
                          anotherPanel(s.ticket, '？');
                      })
                    }
                  >
                    もう一枚削る
                  </button>
                )}
                {(id === 'area' ||
                  (t.ready &&
                    t.prize > 0 &&
                    ['double', 'blackjack', 'roulette'].includes(id))) && (
                  <button onClick={() => mutate((s) => cash(s, Date.now()))}>
                    利確する {id !== 'area' && fmt(t.prize) + ' G'}
                  </button>
                )}
              </>
            ) : (
              <>
                {g.lastId === id && g.result && (
                  <div
                    className={
                      'scratch-panel ' + (id === 'bingo' ? 'bingo' : '')
                    }
                  >
                    <div>
                      {g.lastFace.map((v, i) => (
                        <b key={i}>{v}</b>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  className="scratch-buy"
                  disabled={!canBuy(g, id, now)}
                  onClick={() => buy(id)}
                >
                  {g.money < card(id).cost && id === 'devil'
                    ? '参加には1,000万G必要です'
                    : g.money < price(g, id)
                      ? '残高不足 · ' + fmt(price(g, id)) + ' G必要'
                      : fmt(price(g, id)) + ' Gで購入して削る'}
                </button>
              </>
            )}
          </article>
          <p className="scratch-result" role="status">
            {g.result}
          </p>
          {!t && g.money < 100 && (
            <button onClick={() => buy('rescue')}>
              無料の救済スクラッチを引く
            </button>
          )}
          <small>このブラウザに自動保存。GとPPはスクラッチ専用です。</small>
        </section>
        <section className="scratch-catalog">
          <nav aria-label="工房メニュー">
            {(['cards', 'machines', 'upgrades'] as const).map((v, i) => (
              <button
                key={v}
                aria-pressed={tab === v}
                onClick={() => setTab(v)}
              >
                {['カード', '自動機', '強化'][i]}
              </button>
            ))}
          </nav>
          {tab === 'cards' && (
            <>
              <div className="scratch-tiers">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    aria-pressed={group === n}
                    onClick={() => setGroup(n)}
                  >
                    Tier {n}
                  </button>
                ))}
              </div>
              {g.lifetime < threshold[group - 1] && (
                <p>累計 {fmt(threshold[group - 1])} PPで解放</p>
              )}
              {cards
                .filter((c) => tier(c.id) === group)
                .map((c) => (
                  <button
                    className="scratch-row"
                    key={c.id}
                    aria-pressed={selected === c.id}
                    disabled={!!t || g.lifetime < threshold[group - 1]}
                    onClick={() => setSelected(c.id)}
                  >
                    <div>
                      <strong>{c.name}</strong>
                      <small>{c.auto ? '手動・自動' : '手動専用'}</small>
                    </div>
                    <b>
                      {c.id === 'devil' ? '全額' : fmt(price(g, c.id)) + ' G'}
                    </b>
                  </button>
                ))}
              {id === 'clock' && remaining(g.cooldown) > 0 && (
                <p>再使用まで {remaining(g.cooldown)} 秒</p>
              )}
            </>
          )}
          {tab === 'upgrades' &&
            upgradeKeys.map((k) => {
              const [name, desc, , max, currency] = upgrades[k],
                cost = upgradeCost(g, k);
              return (
                <button
                  className="scratch-row"
                  key={k}
                  disabled={
                    g.levels[k] >= max ||
                    cost > (currency === 'PP' ? g.pp : g.money)
                  }
                  onClick={() => buyUpgrade(k)}
                >
                  <div>
                    <strong>
                      {name} Lv.{g.levels[k]}
                    </strong>
                    <small>{desc}</small>
                  </div>
                  <b>
                    {g.levels[k] >= max ? '最大' : fmt(cost) + ' ' + currency}
                  </b>
                </button>
              );
            })}
          {tab === 'machines' && (
            <>
              <img
                className="scratch-machine"
                src="/scratch/machine.webp"
                alt="真鍮のホイールでカードを削る卓上自動機"
              />
              <p>Mamazonで購入したレーンが使えます。同じ型番は1レーンまで。</p>
              {shopError && (
                <p role="alert">
                  購入状況を確認できませんでした。
                  <button onClick={() => setRefresh((x) => x + 1)}>
                    再確認
                  </button>
                </p>
              )}
              {g.lanes.map((lane, i) => (
                <div className="scratch-lane" key={i}>
                  <strong>自動削り機 {i + 1}号</strong>
                  {owned.length === 0 ? (
                    <small>購入状況 {shopError ? '不明' : '確認中'}</small>
                  ) : !owned[i] ? (
                    <Link to={'/product/' + machineId(i)}>
                      Mamazonで購入 · {fmt(machinePrices[i])} pt ↗
                    </Link>
                  ) : (
                    <>
                      <select
                        aria-label={`レーン${i + 1}のカード`}
                        value={lane.selected}
                        onChange={(e) =>
                          mutate((s) => {
                            s.lanes[i].selected = e.target.value as CardId;
                          })
                        }
                      >
                        {cards
                          .filter(
                            (c) =>
                              c.auto && g.lifetime >= threshold[tier(c.id) - 1],
                          )
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} · {fmt(price(g, c.id))} G
                            </option>
                          ))}
                      </select>
                      <button
                        disabled={
                          !!lane.ticket || !canBuy(g, lane.selected, now)
                        }
                        onClick={() =>
                          mutate((s) => loadLane(s, s.lanes[i], Date.now()))
                        }
                      >
                        {lane.ticket ? '稼働中' : '1枚セット'}
                      </button>
                      {lane.ticket && (
                        <progress
                          aria-label="削り進捗"
                          value={Math.max(0, now - lane.start)}
                          max={lane.due - lane.start}
                        />
                      )}
                      <label>
                        <input
                          type="checkbox"
                          disabled={!g.levels.refill}
                          checked={lane.repeat}
                          onChange={(e) =>
                            mutate((s) => {
                              s.lanes[i].repeat = e.target.checked;
                            })
                          }
                        />{' '}
                        自動補充
                      </label>
                      <small>{lane.result}</small>
                    </>
                  )}
                </div>
              ))}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
