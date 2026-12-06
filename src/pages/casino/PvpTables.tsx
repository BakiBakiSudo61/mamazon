import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Copy, UsersRound, Bot, Check, ArrowRight } from 'lucide-react';
import { api, BASE_URL } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import type { User } from '../../types';
import { roomCodePattern } from '../../../shared/casinoRooms';
import {
  caseItemNames,
  boxNames,
  boxPrices,
  itemEffects,
  itemNames,
  type BoxType,
  type GameKey,
  type GameMove,
} from '../../../shared/pvpTables';
import type { TableSnapshot } from '../../../shared/pvpRoom';
import styles from './PvpTables.module.css';
import { seatAnimals } from './pvpCast';
import { ItemPortrait, PvpEventNotice } from './PvpEventNotice';

const Stage = lazy(() => import('./PvpStage'));
const info = {
  'case-battle': {
    title: 'ケースバトル',
    english: 'Case Battle',
    rule: '同じケースを一斉に開封。合計価値が最高の席が全アイテムの価値を獲得します。同点なら山分けです。',
  },
  'liars-dice': {
    title: 'ライアーズダイス',
    english: 'Liar’s Dice',
    rule: '自分の出目だけを見て、卓全体にある目の個数を宣言。レイズかダウトを選び、最後の1人を目指します。1も通常の目として数えます。',
  },
  buckshot: {
    title: 'バックショット',
    english: 'Buckshot',
    rule: 'ラウンド開始時の5秒間で実弾と空弾の数を覚え、自分か相手を選択。自分に空弾なら続けて行動できます。ライフが残った最後の1人が勝者です。',
  },
};
const money = (n: number) => n.toLocaleString('ja-JP') + ' pt';
const errorText = (e: unknown) => (e instanceof Error ? e.message : '通信に失敗しました。');
const endpoint = (game: GameKey) => '/finance/pvp/' + game;

function Entrance({ game, open }: { game: GameKey; open: (code: string) => void }) {
  const [capacity, setCapacity] = useState(2);
  const [fee, setFee] = useState(100);
  const [box, setBox] = useState<BoxType>('street');
  const [count, setCount] = useState(3);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.post<TableSnapshot>(endpoint(game), {
        capacity,
        fee,
        boxType: box,
        boxCount: count,
      });
      open(r.code);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.entry}>
      <header className={styles.hero}>
        <div>
          <small>{info[game].english}</small>
          <h2>{info[game].title}</h2>
          <p>{info[game].rule}</p>
        </div>
      </header>
      <div className={styles.panes}>
        <section>
          <h3>卓を作る</h3>
          <label>
            参加人数
            <select value={capacity} onChange={(e) => setCapacity(+e.target.value)}>
              {[2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}人
                </option>
              ))}
            </select>
          </label>
          {game === 'case-battle' ? (
            <>
              <label>
                ケース
                <select value={box} onChange={(e) => setBox(e.target.value as BoxType)}>
                  {(Object.keys(boxPrices) as BoxType[]).map((k) => (
                    <option key={k} value={k}>
                      {boxNames[k]} · {money(boxPrices[k])}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                開封数
                <select value={count} onChange={(e) => setCount(+e.target.value)}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}箱
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <label>
              参加費（pt）
              <input
                type="number"
                min="0"
                max="100000"
                step="1"
                value={fee}
                onChange={(e) => setFee(+e.target.value)}
              />
            </label>
          )}
          <button
            className={styles.primary}
            disabled={busy || !Number.isInteger(fee) || fee < 0 || fee > 100000}
            onClick={create}
          >
            <UsersRound size={17} /> 卓を作る · {money(game === 'case-battle' ? boxPrices[box] * count : fee)}
          </button>
          <p>全員の準備完了で開始。Botを補充した卓は残高を使わず練習できます。</p>
        </section>
        <section>
          <h3>招待された方</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (roomCodePattern.test(code)) open(code);
              else setError('16桁の招待コードを入力してください。');
            }}
          >
            <label>
              招待コード
              <input
                placeholder="16桁のコード"
                value={code}
                maxLength={16}
                onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
              />
            </label>
            <button>
              卓を開く <ArrowRight size={16} />
            </button>
          </form>
        </section>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

const pipLayout: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** 目の数を点で描くサイコロ */
function Die({ value, small }: { value: number; small?: boolean }) {
  return (
    <span className={styles.die} data-small={small} role="img" aria-label={value + 'の目'}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} data-on={pipLayout[value]?.includes(i)} />
      ))}
    </span>
  );
}

function CaseBoard({ room }: { room: TableSnapshot }) {
  const game = room.view!;
  const catalog = caseItemNames[room.settings.boxType];
  const ranked = [...game.players].sort((x, y) => y.score - x.score);
  const top = Math.max(1, ranked[0]?.score ?? 0);
  return (
    <section className={styles.board} aria-label="開封結果">
      <header className={styles.dockHead}>
        <strong>
          {boxNames[room.settings.boxType]} · {Math.min(game.round, room.settings.boxCount)} / {room.settings.boxCount}箱
        </strong>
        <span>合計がいちばん高い人が全額を獲得</span>
      </header>
      <ol>
        {ranked.map((player, rank) => (
          <li
            key={player.seat}
            data-me={player.seat === room.me}
            data-lead={rank === 0 && player.score > 0}
            data-rarity={player.drop?.rarity}
          >
            <span className={styles.rank}>{rank + 1}</span>
            <span className={styles.boardName}>
              {player.seat === room.me ? 'あなた' : room.seats.find((s) => s.seat === player.seat)?.name}
            </span>
            <span className={styles.reelWindow}>
              {player.drop ? (
                <span key={game.round} className={styles.reel}>
                  {[0, 1, 2].map((i) => (
                    <b aria-hidden="true" key={i}>
                      {catalog[(i + game.round + player.seat) % catalog.length]}
                    </b>
                  ))}
                  <b>{player.drop.name}</b>
                </span>
              ) : (
                <b>開封待ち</b>
              )}
            </span>
            <strong className={styles.boardScore}>{money(player.score)}</strong>
            <span className={styles.bar} aria-hidden="true">
              <i style={{ inlineSize: (player.score / top) * 100 + '%' }} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function LiarsDock({ r, send, blocked }: { r: TableSnapshot; send: (m: GameMove) => void; blocked: boolean }) {
  const g = r.view!;
  const own = g.players.find((p) => p.seat === r.me);
  const dice = own?.dice ?? [];
  const mine = g.stage === 'turn' && g.turn === r.me;
  const total = g.players.reduce((sum, p) => sum + p.diceCount, 0);
  const bid = g.bid;
  const minimum = (f: number) => (!bid ? 1 : f > bid.face ? bid.count : bid.count + 1);
  // 最初は自分がいちばん多く持っている目を選んでおく
  const best = [1, 2, 3, 4, 5, 6].reduce(
    (pick, f) => (dice.filter((d) => d === f).length > dice.filter((d) => d === pick).length ? f : pick),
    bid?.face ?? 1,
  );
  const [face, setFace] = useState(best);
  const [count, setCount] = useState(Math.min(total, minimum(best)));
  const legal = count >= minimum(face) && count <= total;
  const have = dice.filter((d) => d === face).length;
  const others = total - dice.length;
  const turnName = r.seats.find((s) => s.seat === g.turn)?.name;
  return (
    <section className={styles.dock} aria-label="操作">
      <div className={styles.dockRow}>
        <div className={styles.hand}>
          <small>あなたのダイス</small>
          <span className={styles.dice}>
            {dice.length ? dice.map((d, i) => <Die key={i} value={d} />) : <b>—</b>}
          </span>
        </div>
        <div className={styles.bidNow}>
          <small>現在の宣言</small>
          {bid ? (
            <span>
              <Die value={bid.face} small /> が <b>{bid.count}</b> 個以上
              <em>{bid.seat === r.me ? 'あなた' : r.seats.find((s) => s.seat === bid.seat)?.name}</em>
            </span>
          ) : (
            <span>まだありません</span>
          )}
        </div>
      </div>
      {mine ? (
        <div className={styles.bidder}>
          <div className={styles.faces} role="radiogroup" aria-label="宣言する目">
            {[1, 2, 3, 4, 5, 6].map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={face === f}
                disabled={minimum(f) > total}
                onClick={() => {
                  setFace(f);
                  setCount((c) => Math.min(total, Math.max(c, minimum(f))));
                }}
              >
                <Die value={f} />
              </button>
            ))}
          </div>
          <div className={styles.stepper}>
            <button
              type="button"
              aria-label="個数を減らす"
              disabled={count <= minimum(face)}
              onClick={() => setCount((c) => c - 1)}
            >
              −
            </button>
            <output aria-live="polite">
              <b>{count}</b>個以上
            </output>
            <button
              type="button"
              aria-label="個数を増やす"
              disabled={count >= total}
              onClick={() => setCount((c) => c + 1)}
            >
              ＋
            </button>
          </div>
          <p className={styles.odds}>
            自分の{face}: {have}個 · ほかの人のダイス {others}個（平均 {(others / 6).toFixed(1)}個が{face}）
          </p>
          <div className={styles.verbs}>
            <button
              className={styles.primary}
              disabled={blocked || !legal}
              onClick={() => send({ action: 'bid', face, count })}
            >
              「{face}が{count}個以上」と宣言
            </button>
            <button className={styles.danger} disabled={blocked || !bid} onClick={() => send({ action: 'doubt' })}>
              ダウト
            </button>
          </div>
        </div>
      ) : (
        <p className={styles.waitNote}>
          {g.stage === 'turn' && turnName ? turnName + 'が考えています…' : '次のラウンドを準備しています…'}
        </p>
      )}
    </section>
  );
}

function BuckshotDock({
  r,
  send,
  target,
  setTarget,
  blocked,
}: {
  r: TableSnapshot;
  send: (m: GameMove) => void;
  target: number;
  setTarget: (n: number) => void;
  blocked: boolean;
}) {
  const g = r.view!;
  const own = g.players.find((p) => p.seat === r.me);
  const mine = g.stage === 'turn' && g.turn === r.me;
  const alive = g.players.filter((p) => p.life > 0);
  const name = (seat: number) => (seat === r.me ? '自分' : r.seats.find((s) => s.seat === seat)?.name ?? '');
  const turnName = r.seats.find((s) => s.seat === g.turn)?.name;
  return (
    <section className={styles.dock} aria-label="操作">
      <div className={styles.chips}>
        <span>
          ライフ
          <b className={styles.myLives} aria-label={'ライフ ' + (own?.life ?? 0)}>
            {[0, 1, 2].map((i) => (
              <i key={i} data-on={i < (own?.life ?? 0)} />
            ))}
          </b>
        </span>
        <span>
          進行 <b>{g.direction > 0 ? '↻ 時計回り' : '↺ 反時計回り'}</b>
        </span>
        {g.peek !== null && (
          <span data-tone={g.peek ? 'live' : 'blank'}>
            次の弾 <b>{g.peek ? '実弾' : '空弾'}</b>
          </span>
        )}
        {g.boosted && (
          <span data-tone="live">
            <b>増幅中 · 実弾2ダメージ</b>
          </span>
        )}
      </div>
      {mine ? (
        <>
          <div className={styles.targets} role="radiogroup" aria-label="撃つ相手">
            {alive.map((p) => (
              <button
                key={p.seat}
                type="button"
                role="radio"
                aria-checked={target === p.seat}
                onClick={() => setTarget(p.seat)}
              >
                <span>{name(p.seat)}</span>
                <small>
                  {seatAnimals[p.seat]} · ライフ{p.life}
                </small>
              </button>
            ))}
          </div>
          <button
            className={`${styles.primary} ${styles.fire}`}
            disabled={blocked}
            onClick={() => send({ action: 'pulse', target })}
          >
            {target === r.me ? '自分を撃つ（空弾ならもう一度）' : name(target) + 'を撃つ'}
          </button>
        </>
      ) : (
        <p className={styles.waitNote}>
          {g.stage === 'turn' && turnName ? turnName + 'が狙いを定めています…' : '次の装填を待っています…'}
        </p>
      )}
      {!!own?.items?.length && (
        <div className={styles.items} role="group" aria-label="自分の道具">
          {own.items.map((item, i) => (
            <button
              key={i}
              data-item={item}
              title={itemEffects[item]}
              disabled={
                blocked ||
                !mine ||
                (item === 'jammer' &&
                  (target === r.me || g.players.some((p) => p.seat === target && p.skipped))) ||
                (item === 'heal' && own.life >= 3) ||
                (item === 'boost' && g.boosted)
              }
              onClick={() => send({ action: 'item', item, target })}
            >
              <ItemPortrait item={item} />
              <span className={styles.itemCopy}>
                <b>{itemNames[item]}</b>
                <small>{item === 'jammer' && mine && target !== r.me ? name(target) + 'の次の手番を飛ばす' : itemEffects[item]}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** 1ラウンドごとの結果を、ステージ中央に大きく一瞬だけ出す */
function OutcomeFlash({ room }: { room: TableSnapshot }) {
  const g = room.view;
  const e = g?.event;
  if (!g || !e || g.stage === 'finished') return null;
  const name = (seat: number | undefined) =>
    seat === room.me ? 'あなた' : (room.seats.find((p) => p.seat === seat)?.name ?? 'プレイヤー');
  let tone: 'good' | 'bad' | 'neutral', title: string, detail: string;
  if (e.kind === 'pulse') {
    const target = g.players.find((p) => p.seat === e.target);
    if (e.live) {
      title = '実弾！';
      detail = name(e.target) + 'のライフ −' + (e.damage ?? 1) + (target?.life === 0 ? ' · 脱落' : '');
      tone = e.target === room.me ? 'bad' : 'good';
    } else {
      title = '空弾';
      detail = e.actor === e.target ? name(e.actor) + 'はもう一度撃てる' : 'ダメージなし';
      tone = 'neutral';
    }
  } else if (e.kind === 'doubt' && g.bid) {
    const face = g.bid.face;
    const matches = g.players.reduce((n, p) => n + (p.dice?.filter((d) => d === face).length ?? 0), 0);
    const caught = matches < g.bid.count;
    title = caught ? 'ダウト成功！' : 'ダウト失敗';
    detail = face + 'の目は' + matches + '個 · ' + name(e.target) + 'のダイス −1';
    tone = e.target === room.me ? 'bad' : e.actor === room.me || g.bid.seat === room.me ? 'good' : 'neutral';
  } else return null;
  return (
    <div key={e.id} className={styles.flash} data-tone={tone} aria-hidden="true">
      <strong>{title}</strong>
      <span>{detail}</span>
    </div>
  );
}

/** 対戦が終わったら、勝敗と自分の収支をステージいっぱいに出す */
function ResultCard({ room, exit }: { room: TableSnapshot; exit: () => void }) {
  const g = room.view!;
  const [hidden, setHidden] = useState(false);
  const self = room.seats.find((p) => p.seat === room.me);
  const won = !!self && g.winners.includes(room.me);
  const split = won && g.winners.length > 1;
  const net = self ? self.award - room.settings.fee : 0;
  const unit = room.practice ? '練習pt' : 'pt';
  const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toLocaleString('ja-JP') + ' ' + unit;
  const winners = room.seats.filter((p) => g.winners.includes(p.seat));
  if (hidden)
    return (
      <button type="button" className={styles.resultReopen} onClick={() => setHidden(false)}>
        結果をもう一度見る
      </button>
    );
  return (
    <div
      className={styles.resultCard}
      data-tone={!self ? 'neutral' : won ? 'win' : 'lose'}
      data-delay={room.game === 'case-battle'}
      role="status"
    >
      <div>
        <small>{info[room.game].title} · 対戦終了</small>
        <strong className={styles.resultTitle}>{!self ? '対戦終了' : split ? '山分け' : won ? '勝利！' : '敗北'}</strong>
        {self && <b className={styles.resultNet}>{signed(net)}</b>}
        {self && (
          <span className={styles.resultMath}>
            獲得 {self.award.toLocaleString('ja-JP')} − 参加費 {room.settings.fee.toLocaleString('ja-JP')}
          </span>
        )}
        <span className={styles.resultWho}>
          勝者：
          {winners.map((p) => (p.seat === room.me ? 'あなた' : p.name) + '（' + p.award.toLocaleString('ja-JP') + ' ' + unit + '）').join('・')}
        </span>
        <span className={styles.resultActions}>
          <button className={styles.primary} onClick={exit}>
            新しい卓へ
          </button>
          <button type="button" onClick={() => setHidden(true)}>
            卓を見る
          </button>
        </span>
      </div>
    </div>
  );
}

function Table({ game, code, exit }: { game: GameKey; code: string; exit: () => void }) {
  const path = endpoint(game) + '/' + code;
  const [room, setRoom] = useState<TableSnapshot | null>(null);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [copied, setCopied] = useState(false);
  const [target, setTarget] = useState(-1),
    [text, setText] = useState('');
  const [now, setNow] = useState(Date.now);
  const [offset, setOffset] = useState(0);
  const pending = useRef(false);
  const balance = useAuthStore((s) => s.user?.finance_balance);
  const accept = useCallback((r: TableSnapshot) => {
    const received = Date.now();
    setOffset(r.serverTime - received);
    setNow(received);
    setRoom((prev) => (prev && prev.revision > r.revision ? prev : r));
  }, []);
  const me = room?.me;
  useEffect(() => {
    let closed = false,
      socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout>;
    async function sync() {
      try {
        const r = await api.get<TableSnapshot>(path);
        if (!closed) accept(r);
      } catch (e) {
        if (!closed) setError(errorText(e));
      }
    }
    function connect() {
      if (me === undefined || me < 0 || closed) return;
      const url = new URL(BASE_URL + path + '/stream', window.location.href);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      try {
        socket = new WebSocket(url);
      } catch {
        retry = setTimeout(connect, 2200);
        return;
      }
      socket.onmessage = (e) => {
        if (!closed) accept(JSON.parse(e.data) as TableSnapshot);
      };
      socket.onclose = () => {
        if (!closed) retry = setTimeout(connect, 2200);
      };
    }
    void sync();
    connect();
    const fallback = setInterval(() => {
      if (socket?.readyState !== WebSocket.OPEN && !document.hidden) void sync();
    }, 2600);
    return () => {
      closed = true;
      clearInterval(fallback);
      clearTimeout(retry);
      socket?.close();
    };
  }, [path, me, accept]);
  useEffect(() => {
    if (room?.status !== 'playing') return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [room?.status]);
  useEffect(() => {
    if (me === undefined || me < 0 || room?.practice || !['playing', 'finished'].includes(room?.status ?? ''))
      return;
    let active = true;
    void api
      .get<User>('/auth/me')
      .then((u) => {
        if (active) useAuthStore.getState().setUser(u);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [me, room?.status, room?.practice]);
  async function action(type: string, extra: Record<string, unknown> = {}) {
    if (pending.current || !room) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const r = await api.post<TableSnapshot>(path, { action: type, sequence: room.sequence, ...extra });
      if (type === 'leave') exit();
      else accept(r);
      if (type === 'chat') setText('');
    } catch (e) {
      setError(errorText(e));
      try {
        accept(await api.get<TableSnapshot>(path));
      } catch {
        /* keep the action error */
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (!room)
    return (
      <div>
        <p role="status">{error || '卓に接続中…'}</p>
        <button onClick={exit}>卓の一覧へ</button>
      </div>
    );
  const r = room,
    g = r.view,
    self = r.seats.find((p) => p.seat === r.me);
  const chosen = g?.players.some((p) => p.life > 0 && p.seat === target)
    ? target
    : (g?.players.find((p) => p.life > 0 && p.seat !== r.me)?.seat ?? r.me);
  const serverNow = now + offset;
  const showingAmmo = game === 'buckshot' && !!g?.charges && serverNow < (g.ammoVisibleUntil ?? 0);
  const waitingToAct = game === 'buckshot' && serverNow < (g?.actionAvailableAt ?? 0);
  const sec = Math.max(0, Math.ceil(((g?.dueAt ?? 0) - now - offset) / 1000));
  const myTurn = g?.stage === 'turn' && g.turn === r.me && r.status === 'playing';
  const turnText =
    r.status !== 'playing'
      ? ''
      : showingAmmo
        ? '装填を確認'
        : waitingToAct
          ? '次の操作まで'
          : g?.stage === 'turn' && g.turn != null
            ? myTurn
              ? 'あなたの番'
              : r.seats.find((s) => s.seat === g.turn)?.name + 'の番'
            : g?.stage === 'reveal'
              ? '次のラウンドまで'
              : '次の公開まで';
  const left = waitingToAct ? Math.ceil(((g?.actionAvailableAt ?? 0) - serverNow) / 1000) : sec;
  const prize =
    g &&
    (game === 'case-battle' ? g.players.reduce((sum, p) => sum + p.score, 0) : r.settings.fee * r.seats.length);
  return (
    <>
      <header className={styles.title}>
        <div>
          <small>{info[game].english}</small>
          <h2>{info[game].title}</h2>
        </div>
        <span>
          {g ? (r.practice ? '練習賞金 ' : '賞金 ') + money(prize ?? 0) : r.practice ? 'Bot練習' : money(r.settings.fee) + ' / 人'}
          {!r.practice && balance != null && <small>残高 {money(Number(balance))}</small>}
        </span>
      </header>
      <div className={styles.arena} data-my-turn={myTurn}>
        <div className={styles.stage}>
          <Suspense fallback={<div className={styles.poster} />}>
            <Stage
              showingAmmo={showingAmmo}
              serverClockOffset={offset}
              game={game}
              view={g}
              seats={r.settings.capacity}
              roster={r.seats}
              mySeat={r.me}
              target={chosen}
              waiting={r.status === 'waiting'}
              onTarget={game === 'buckshot' && myTurn && !waitingToAct ? setTarget : undefined}
            />
          </Suspense>
          {showingAmmo && g?.charges && (
            <div className={styles.shellHud} role="status">
              <strong>ラウンド {g.round} · 装填内容を覚えよう</strong>
              <span aria-hidden="true">
                {Array.from({ length: g.charges.live }, (_, i) => (
                  <i key={'l' + i} data-live="true" />
                ))}
                {Array.from({ length: g.charges.blank }, (_, i) => (
                  <i key={'b' + i} />
                ))}
              </span>
              <small>
                実弾 {g.charges.live}発 ／ 空弾 {g.charges.blank}発
              </small>
            </div>
          )}
          <OutcomeFlash room={r} />
          {g && r.status === 'finished' && <ResultCard room={r} exit={exit} />}
          <div className={styles.overlay}>
            <PvpEventNotice room={r} fallback={info[game].rule} />
            <div className={styles.stageCaption}>
              <strong>
                {r.status === 'waiting'
                  ? '参加者を待っています'
                  : r.status === 'finished'
                    ? '対戦終了'
                    : g
                      ? g.round
                        ? 'ラウンド ' + g.round
                        : '開封待ち'
                      : r.status === 'reserving'
                        ? '参加費を確保中…'
                        : '精算中…'}
              </strong>
              {turnText && (
                <span className={styles.turn} data-mine={myTurn} data-urgent={left <= 5}>
                  {turnText}
                  <b>{left}秒</b>
                </span>
              )}
            </div>
          </div>
        </div>
        {g && game === 'case-battle' && r.status !== 'waiting' && <CaseBoard room={r} />}
        {g && game === 'liars-dice' && r.status === 'playing' && (
          <LiarsDock
            key={g.round + '-' + g.event.id}
            r={r}
            send={(move) => void action('move', { move })}
            blocked={busy || waitingToAct}
          />
        )}
        {g && game === 'buckshot' && r.status === 'playing' && (
          <BuckshotDock
            r={r}
            send={(move) => void action('move', { move })}
            blocked={busy || waitingToAct}
            target={chosen}
            setTarget={setTarget}
          />
        )}
        {g && r.status === 'finished' && (
          <section className={styles.result}>
            <h3>
              {g.winners.includes(r.me) ? 'あなたの勝ち！ · ' : ''}
              {g.winners.map((n) => r.seats.find((p) => p.seat === n)?.name).join('・')} の勝利
            </h3>
            {r.seats
              .filter((p) => g.winners.includes(p.seat))
              .map((p) => (
                <p key={p.seat}>
                  {p.name} · {r.practice ? '練習ポイント' : '払い戻し'} {money(p.award)}
                </p>
              ))}
            <button className={styles.primary} onClick={exit}>
              新しい卓へ
            </button>
          </section>
        )}
      </div>
      {r.status === 'waiting' && (
        <>
          <div className={styles.seats}>
            {r.seats.map((p) => (
              <div key={p.seat} data-ready={p.ready}>
                <small>
                  席 {p.seat + 1} · {seatAnimals[p.seat]} {p.seat === r.host ? '· ホスト' : ''}
                </small>
                <strong>
                  {p.name}
                  {p.seat === r.me ? '（あなた）' : ''}
                </strong>
                <span>{p.ready ? '準備完了' : '待機中'}</span>
              </div>
            ))}
          </div>
          <section className={styles.console}>
            <div className={styles.hud}>
              <span>
                招待コード <b>{code}</b>
              </span>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    setCopied(true);
                  } catch {
                    setError('上の招待コードを友達に共有してください。');
                  }
                }}
              >
                <Copy size={15} />
                {copied ? 'コピー済み' : '招待リンク'}
              </button>
            </div>
            <p>
              {r.practice
                ? '練習卓です。参加費と賞金は練習ポイントです。'
                : '全員の準備完了と同時に参加費を確保します。'}{' '}
              {game === 'case-battle' && boxNames[r.settings.boxType] + ' × ' + r.settings.boxCount + '箱'} ·
              残高 {money(Number(balance ?? 0))}
            </p>
            <div className={styles.actions}>
              {!self ? (
                <button
                  className={styles.primary}
                  disabled={busy || r.seats.length >= r.settings.capacity}
                  onClick={() => action('join')}
                >
                  この卓に参加
                </button>
              ) : (
                <>
                  <button className={styles.primary} disabled={busy} onClick={() => action('ready')}>
                    <Check size={16} />
                    {self.ready
                      ? '準備を解除'
                      : r.practice
                        ? '練習の準備完了'
                        : money(r.settings.fee) + 'で準備完了'}
                  </button>
                  {r.me === r.host && r.seats.length < r.settings.capacity && (
                    <button disabled={busy} onClick={() => action('bots')}>
                      <Bot size={16} /> 空席をBotで補充
                    </button>
                  )}
                  <button disabled={busy} onClick={() => action('leave')}>
                    退室
                  </button>
                </>
              )}
            </div>
          </section>
        </>
      )}
      {!self && r.status !== 'waiting' && (
        <p>
          この卓はすでに開始しています。<button onClick={exit}>新しい卓へ</button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {self && (
        <details className={styles.chat}>
          <summary>卓チャット（{r.chat.length}）</summary>
          <ul>
            {r.chat.map((m, i) => (
              <li key={i}>
                <b>{m.name}</b> {m.text}
              </li>
            ))}
          </ul>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action('chat', { text });
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={160}
              aria-label="チャットの内容"
            />
            <button disabled={!text.trim() || busy}>送信</button>
          </form>
        </details>
      )}
    </>
  );
}
export default function PvpTables({ game }: { game: GameKey }) {
  const [params, setParams] = useSearchParams();
  const code = (params.get('room') ?? '').toUpperCase();
  return (
    <article className={styles.table} data-game={game}>
      {roomCodePattern.test(code) ? (
        <Table key={game + code} game={game} code={code} exit={() => setParams({})} />
      ) : (
        <Entrance key={game} game={game} open={(room) => setParams({ room })} />
      )}
      <Link className={styles.back} to="/finance/casino#casino-online">
        オンライン対戦一覧へ
      </Link>
    </article>
  );
}
