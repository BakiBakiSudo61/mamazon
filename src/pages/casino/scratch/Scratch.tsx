import { parseFinance } from '../../../../shared/financeAmount';
import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useCasinoSound } from '../../../components/finance/fx/casinoFx';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../../stores/authStore';
import { useScratchAccount } from './useScratchAccount';
import {
  cards,
  card,
  machineId,
  ticketCosts,
  financeRate,
  tier,
  threshold,
  upgrades,
  type Upgrade,
  type CardId,
} from '../../../../shared/scratch/catalog';
import {
  upgradeCost,
  price,
  canBuy,
  progress,
  CELLS,
} from '../../../../shared/scratch/game';
import { Payout } from './Payout';
import { Playfield } from './Playfield';
import { Foil } from './Foil';
import './scratch.css';

const upgradeKeys = Object.keys(upgrades) as Upgrade[];
const fmt = (n: number) => n.toLocaleString('ja-JP');
const coinFiles = ['10-yen', '100-yen', '500-yen', 'gold', 'diamond'];
export function Scratch() {
  const id = useAuthStore((s) => s.user?.id);
  return id ? <Desk key={id} /> : null;
}
function Desk() {
  const { account, send, busy, error, reload, generation } =
    useScratchAccount();
  const [amount, setAmount] = useState('100');
  const [now, setNow] = useState(Date.now);
  const [tab, setTab] = useState<'cards' | 'upgrades' | 'machines'>('cards');
  const [group, setGroup] = useState(1);
  const [selected, setSelected] = useState<CardId>('lucky');
  const [soundOn, toggleSound] = useCasinoSound();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 150);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!account || busy || error) return;
    const { game: g, owned } = account;
    if (
      (g.ticket?.id === 'speed' &&
        g.ticket.started &&
        now - g.ticket.started > 5000) ||
      g.lanes.some(
        (l, i) =>
          owned[i] && (l.ticket ? now >= l.due : l.repeat && now >= l.next),
      )
    )
      void send({ type: 'tick' });
  }, [account, now, send, busy, error]);
  if (!account)
    return (
      <p role="status">
        {error || '工房を読み込み中…'}{' '}
        {error && <button onClick={reload}>再読み込み</button>}
      </p>
    );
  const { game: g, owned, vouchers, finance } = account;
  const t = g.ticket;
  const id = t?.id ?? selected;
  const gold = /^[1-9]\d*$/.test(amount) ? Number(amount) : 0;
  const cost = Number.isSafeInteger(gold)
    ? BigInt(gold) * BigInt(financeRate)
    : 0n;
  const balance = parseFinance(finance);
  const remaining = (end: number) => Math.max(0, Math.ceil((end - now) / 1000));
  const buy = (id: CardId) => {
    setSelected(id === 'rescue' ? 'lucky' : id);
    void send({ type: 'buy', id });
  };
  function buyUpgrade(key: Upgrade) {
    void send({ type: 'upgrade', key });
  }
  return (
    <div className="scratch-desk">
      <header className="scratch-hero">
        <div>
          <h2>スクラッチ工房</h2>
          <p>銀箔を削って賞金を集め、15種類のカードを解放しよう。</p>
        </div>
        <button type="button" className="scratch-sound" aria-pressed={soundOn} onClick={toggleSound}>
          {soundOn ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />} 効果音
        </button>
      </header>
      <div className="scratch-stats">
        {[
          ['所持金', fmt(g.money), 'G', 'money'],
          ['プレイポイント', fmt(g.pp), 'PP', 'pp'],
          ['累計PP', fmt(g.lifetime), 'PP', 'life'],
          ['ジャックポット', fmt(g.pool), 'G', 'pool'],
        ].map(([label, v, unit, kind]) => (
          <div key={label} data-kind={kind}>
            <small>{label}</small>
            <strong>{v}<span>{unit}</span></strong>
          </div>
        ))}
      </div>
      <div className="scratch-buffs">
        <span className="buff-chip buff-fever" data-on={now < g.feverEnd}>
          <b>フィーバー</b>
          {now < g.feverEnd ? (
            <span>残り {remaining(g.feverEnd)} 秒 · 配当2倍</span>
          ) : (
            <>
              <span className="buff-gauge" aria-hidden="true"><i style={{ width: g.gauge + '%' }} /></span>
              <span>{g.gauge}%</span>
            </>
          )}
        </span>
        <span className="buff-chip" data-coin={g.levels.material}>
          <img className="coin-icon" src={`/scratch/coins/${coinFiles[g.levels.material]}.webp`} alt="" />
          <b>コイン</b> {['10円玉', '100円玉', '500円玉', '金貨', 'ダイヤ'][g.levels.material]}
        </span>
        {remaining(g.clockEnd) > 0 && (
          <span className="buff-chip" data-on="true"><b>オーバークロック</b> 残り {remaining(g.clockEnd)} 秒</span>
        )}
      </div>
      {error && (
        <p role="alert">
          {error} <button onClick={reload}>再確認</button>
        </p>
      )}
      <details className="scratch-charge">
        <summary>ファイナンスからGに交換</summary>
        <p>
          ファイナンス残高 {finance} 円 · {financeRate}円で1 G
        </p>
        <label>
          受け取るG{' '}
          <input
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <button
          disabled={
            busy ||
            cost === 0n ||
            !balance ||
            cost * balance.scale > balance.units ||
            !Number.isSafeInteger(g.money + gold)
          }
          onClick={() => void send({ type: 'charge', gold })}
        >
          {cost.toLocaleString()} 円を {fmt(gold || 0)} G に交換
        </button>
      </details>
      <div className="scratch-columns">
        <section className="scratch-work">
          <h3>手削りデスク</h3>
          <article className="scratch-ticket" data-coin={g.levels.material}>
            <div
              className="scratch-cover"
              key={id}
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #0b211df2, #0b211dd9 45%, transparent), url(/scratch/cards/' +
                  id +
                  '.webp)',
              }}
            >
              <img src={'/scratch/cards/' + id + '.webp'} alt="" />
              <h4>{card(id).name}</h4>
            </div>
            <p>{card(id).rule}</p>
            {t ? (
              <>
                <Playfield
                  id={id}
                  face={t.face}
                  panelRef={panel}
                  overlay={t.ready && (id === 'monty' || id === 'roulette') ? (
                    <div className="scratch-choices" data-card={id}>
                      {t.face.map((label, i) => (
                        <button
                          key={i}
                          data-state={t.opened === i ? 'open' : t.used.includes(i) ? 'used' : t.choice === i ? 'chosen' : undefined}
                          disabled={busy || t.opened === i || t.used.includes(i)}
                          onClick={() => void send({ type: 'choose', serial: t.serial, n: i })}
                        >
                          <b>{label}</b>
                          <small>
                            {t.opened === i ? 'ハズレ' : t.used.includes(i) ? '+200万G'
                              : id === 'roulette' ? '引く'
                              : t.choice === i ? 'このまま' : t.choice >= 0 ? '乗り換え' : '選ぶ'}
                          </small>
                        </button>
                      ))}
                    </div>
                  ) : undefined}
                >
                  {!t.ready && (
                    <Foil
                      key={t.serial + generation}
                      ticket={t}
                      size={g.levels.size}
                      reveal={(mask) =>
                        void send({ type: 'scratch', serial: t.serial, mask })
                      }
                    />
                  )}
                </Playfield>
                <small className="scratch-progress">
                  {t.ready
                    ? '銀箔を削りました'
                    : '指・マウスで削る ' +
                      Math.floor((progress(t) * 100) / CELLS) +
                      '%'}
                  {id === 'speed' &&
                    t.started > 0 &&
                    ' ／ 残り' + remaining(t.started + 5000) + '秒'}
                </small>
                {t.ready && id === 'monty' && (
                  <p className="scratch-hint">{t.choice < 0 ? '扉を1つ選んでください。' : 'ハズレの扉が開きました。このまま続けるか、乗り換えるか選んでください。'}</p>
                )}
                {t.ready && id === 'roulette' && (
                  <p className="scratch-hint">ドクロ以外を引くたびに +200万G。いつでも利確できます。</p>
                )}
                <div className="scratch-actions">
                {t.ready && ['double', 'blackjack'].includes(id) && (
                  <button
                    onClick={() =>
                      void send({ type: 'next', serial: t.serial })
                    }
                  >
                    もう一枚削る
                  </button>
                )}
                {(id === 'area' ||
                  (t.ready &&
                    t.prize > 0 &&
                    ['double', 'blackjack', 'roulette'].includes(id))) && (
                  <button
                    className="scratch-cash"
                    onClick={() =>
                      void send({ type: 'cash', serial: t.serial })
                    }
                  >
                    利確する {id !== 'area' && fmt(t.prize) + ' G'}
                  </button>
                )}
                </div>
              </>
            ) : (
              <>
                {g.lastId === id && g.result ? (
                  <Playfield id={id} face={g.lastFace} settled panelRef={panel} />
                ) : (
                  <img
                    className="scratch-foil-preview"
                    src={'/scratch/playfields/' + id + '.webp'}
                    alt=""
                  />
                )}
                <button
                  className="scratch-buy"
                  disabled={busy || !canBuy(g, id, now)}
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
          <Payout game={g} panel={panel} />
          {!t && g.money < 100 && (
            <button className="scratch-rescue" onClick={() => buy('rescue')}>
              無料の救済スクラッチを引く
            </button>
          )}
          <small className="scratch-note">アカウントに自動保存。GとPPはスクラッチ専用です。</small>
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
                    <img
                      className="scratch-thumb"
                      src={'/scratch/cards/' + c.id + '.webp'}
                      width="52"
                      height="52"
                      alt=""
                      loading="lazy"
                    />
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
          {tab === 'upgrades' && (
            <section>
              <h3>自動機の購入チケット</h3>
              <p>
                号機専用のチケットをPPで取得し、Mamazonの商品ページで引き換えます。
              </p>
              {ticketCosts.map((points, i) => (
                <div className="scratch-lane" key={i}>
                  <strong>{i + 1}号機</strong>
                  {owned[i] ? (
                    '取得済み'
                  ) : vouchers[i] ? (
                    <Link to={'/product/' + machineId(i)}>
                      チケットで引き換える ↗
                    </Link>
                  ) : (
                    <button
                      disabled={busy || g.pp < points}
                      onClick={() => void send({ type: 'voucher', lane: i })}
                    >
                      {fmt(points)} PPでチケットを取得
                    </button>
                  )}
                </div>
              ))}
            </section>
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
              <p>強化でチケットを取得し、Mamazonで引き換えると使えます。</p>
              {g.lanes.map((lane, i) => (
                <div className="scratch-lane" key={i}>
                  <strong>自動削り機 {i + 1}号</strong>
                  {!owned[i] ? (
                    vouchers[i] ? (
                      <Link to={'/product/' + machineId(i)}>
                        Mamazonで引き換える ↗
                      </Link>
                    ) : (
                      <button onClick={() => setTab('upgrades')}>
                        購入チケットへ
                      </button>
                    )
                  ) : (
                    <>
                      <select
                        aria-label={`レーン${i + 1}のカード`}
                        value={lane.selected}
                        onChange={(e) =>
                          void send({
                            type: 'select',
                            lane: i,
                            id: e.target.value as CardId,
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
                        onClick={() => void send({ type: 'load', lane: i })}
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
                            void send({
                              type: 'repeat',
                              lane: i,
                              enabled: e.target.checked,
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
