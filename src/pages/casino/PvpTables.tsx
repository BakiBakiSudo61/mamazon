import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
import {
  externalGamePaths,
  isTableGame,
  partyApi,
  partyGames,
  partyPath,
  type PartyGame,
  type TableSnapshot,
} from '../../../shared/pvpRoom';
import styles from './PvpTables.module.css';
import { seatAnimals } from './pvpCast';
import { ItemPortrait, PvpEventNotice } from './PvpEventNotice';
import { sfx } from '../../components/finance/fx/casinoFx';
import { SoundToggle } from '../../components/finance/ui/SoundToggle';

/** 自分の手番の残り5秒を、1秒ごとの音で知らせる */
function TurnTicker({ seconds, active }: { seconds: number; active: boolean }) {
  useEffect(() => {
    if (active && seconds > 0 && seconds <= 5) sfx('tick', seconds <= 2 ? 1.4 : 0.9);
  }, [seconds, active]);
  return null;
}

/** 卓の出来事ごとの効果音。発砲と壁への激突は 3D の動きに合わせてステージ側で鳴らす */
function useTableSounds(room: TableSnapshot | null) {
  const last = useRef<{ event: number; status: string; turn: number | null; seats: number; ready: number } | null>(null);
  useEffect(() => {
    if (!room) return;
    const g = room.view;
    const now = {
      event: g?.event.id ?? -1,
      status: room.status,
      turn: g?.stage === 'turn' ? g.turn : null,
      seats: room.seats.length,
      ready: room.seats.filter((p) => p.ready).length,
    };
    const prev = last.current;
    last.current = now;
    // 接続した直後の状態では鳴らさない
    if (!prev) return;
    if (now.status === 'waiting') {
      if (now.seats > prev.seats) sfx('coin');
      else if (now.seats < prev.seats) sfx('swish');
      else if (now.ready !== prev.ready) sfx('tap');
      return;
    }
    if (now.status === 'finished' && prev.status !== 'finished' && g) {
      const won = g.winners.includes(room.me);
      // 脱落の演出（自分を撃つ・壁まで吹き飛ぶ）が終わってから鳴らす
      const wait = g.event.out ? (g.event.kind === 'doubt' ? 3200 : 1500) : room.game === 'case-battle' ? 900 : 300;
      setTimeout(() => sfx(won ? 'fanfare' : 'bad'), wait);
      return;
    }
    if (g && now.event !== prev.event) {
      const e = g.event;
      switch (e.kind) {
        case 'start':
          sfx(room.game === 'case-battle' ? 'creak' : 'deal');
          break;
        case 'roll':
          sfx('cup');
          setTimeout(() => sfx('dice'), 160);
          break;
        case 'bid':
          sfx('cup', 0.6);
          break;
        case 'doubt':
          sfx('punch');
          setTimeout(() => sfx('dice', 0.8), 450);
          break;
        case 'load':
          sfx('rack');
          break;
        case 'item':
          sfx('zap');
          break;
        case 'open': {
          const mine = g.players.find((p) => p.seat === room.me)?.drop;
          sfx('open');
          if (mine && mine.rarity !== 'common') setTimeout(() => sfx(mine.rarity === 'legendary' ? 'fanfare' : 'good'), 420);
          break;
        }
      }
    }
    if (now.turn === room.me && prev.turn !== room.me && g?.event.kind !== 'pulse') setTimeout(() => sfx('chime'), 250);
  }, [room]);
}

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

const covers = import.meta.glob<string>('../../assets/casino-cards/*.webp', { eager: true, import: 'default' });
const cover = (name: string) => covers['../../assets/casino-cards/' + name + '.webp'];
/** パーティで選べる全ゲーム。上の3種はこの卓で、残りは専用ルームへ全員で移動して遊ぶ */
const catalog: Record<PartyGame, { title: string; line: string; image: string }> = {
  'case-battle': { title: 'ケースバトル', line: '同時に開封、合計価値トップが総取り', image: cover('case-battle') },
  'liars-dice': { title: 'ライアーズダイス', line: '宣言をレイズするかダウト', image: cover('liars-dice') },
  buckshot: { title: 'バックショット', line: '実弾と空弾を読み、道具で生き残る', image: cover('buckshot') },
  blackjack: { title: 'ブラックジャック', line: '21を超えずに手の強さを競う', image: cover('online-blackjack') },
  'dice-duel': { title: 'ダイス・デュエル', line: '3つの出目で勝負', image: cover('dice-duel') },
  'anti-fairplay-poker': { title: 'アンチ・フェアプレイ・ポーカー', line: '役を宣言してハッタリを見破る', image: cover('anti-fairplay-poker') },
  'blind-bid': { title: 'ブラインド・ビッド', line: '伏せた入札で5ラウンドを競う', image: cover('blind-bid') },
};
const partyKey = 'mamazon.casino.party';

function Entrance({ preset, open }: { preset: PartyGame; open: (code: string) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.post<TableSnapshot>(partyApi, {
        game: preset,
        fee: 100,
        boxType: 'street',
        boxCount: 3,
        items: true,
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
      <header className={styles.hero} style={{ '--cover': `url(${catalog[preset].image})` } as React.CSSProperties}>
        <div>
          <small>Party</small>
          <h2>パーティを組んで遊ぶ</h2>
          <p>先にメンバーを集めてから、みんなで遊ぶゲームを選びます。最大4人。空いた席はBotで埋められます。</p>
        </div>
      </header>
      <div className={styles.panes}>
        <section>
          <h3>パーティを作る</h3>
          <p>作ったあとに招待リンクを友達へ送ってください。ゲームと賭け金は、あとからホストが選べます。</p>
          <button className={styles.primary} disabled={busy} onClick={create}>
            <UsersRound size={17} /> {busy ? '作成中…' : 'パーティを作る'}
          </button>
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
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
              />
            </label>
            <button>
              パーティに入る <ArrowRight size={16} />
            </button>
          </form>
        </section>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

/** 参加費の入力。上限はなく、残高の範囲で好きな額を賭けられる */
function FeeField({ fee, balance, disabled, apply }: { fee: number; balance: number; disabled: boolean; apply: (fee: number) => void }) {
  const [draft, setDraft] = useState(String(fee));
  const value = Number(draft);
  const valid = /^\d+$/.test(draft) && Number.isSafeInteger(value);
  return (
    <form
      className={styles.feeField}
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && value !== fee) apply(value);
      }}
    >
      <label>
        参加費（1人あたり）
        <input
          inputMode="numeric"
          value={draft}
          disabled={disabled}
          aria-invalid={!valid}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
        />
      </label>
      <span className={styles.quick}>
        {[100, 1000, 10000, 100000].map((n) => (
          <button key={n} type="button" disabled={disabled} onClick={() => apply(n)}>
            {n.toLocaleString('ja-JP')}
          </button>
        ))}
        <button type="button" disabled={disabled || balance <= 0} onClick={() => apply(Math.floor(balance))}>
          全額
        </button>
        <button className={styles.primary} disabled={disabled || !valid || value === fee}>
          決定
        </button>
      </span>
      <small>上限なし · 全員の準備完了と同時に、参加費を残高から確保します</small>
    </form>
  );
}

function PartyLobby({
  r,
  busy,
  balance,
  action,
}: {
  r: TableSnapshot;
  busy: boolean;
  balance: number;
  action: (type: string, extra?: Record<string, unknown>) => void;
}) {
  const [copied, setCopied] = useState(false);
  const self = r.seats.find((p) => p.seat === r.me);
  const host = r.me === r.host;
  const s = r.settings;
  const change = (patch: Partial<TableSnapshot['settings']> & { game?: PartyGame }) =>
    action('settings', { game: r.game, fee: s.fee, boxType: s.boxType, boxCount: s.boxCount, items: s.items, ...patch });
  const humans = r.seats.filter((p) => !p.bot).length;
  const external = !isTableGame(r.game);
  const notReady = r.seats.filter((p) => !p.ready).map((p) => (p.seat === r.me ? 'あなた' : p.name));
  return (
    <div className={styles.party}>
      <section className={styles.partyBlock} aria-labelledby="party-members">
        <header className={styles.partyHead}>
          <h3 id="party-members">メンバー {r.seats.length} / 4</h3>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(location.origin + partyPath + '?room=' + r.code);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            <Copy size={15} />
            {copied ? 'コピーしました' : '招待リンクをコピー'}
          </button>
        </header>
        <ol className={styles.members}>
          {[0, 1, 2, 3].map((slot) => {
            const p = r.seats[slot];
            if (!p)
              return (
                <li key={'empty' + slot} data-empty="true">
                  <span>空き</span>
                  {host && slot === r.seats.length && (
                    <button type="button" disabled={busy} onClick={() => action('bot-add')}>
                      <Bot size={15} /> Botを入れる
                    </button>
                  )}
                </li>
              );
            return (
              <li key={p.seat} data-ready={p.ready} data-me={p.seat === r.me}>
                <span className={styles.memberAnimal} aria-hidden="true">
                  {seatAnimals[p.seat]}
                </span>
                <span className={styles.memberName}>
                  <b>
                    {p.name}
                    {p.seat === r.me && '（あなた）'}
                  </b>
                  <small>
                    {p.seat === r.host ? 'ホスト · ' : ''}
                    {p.bot ? 'Bot' : p.ready ? '準備完了' : '準備中'}
                  </small>
                </span>
                {p.bot && host && (
                  <button type="button" disabled={busy} onClick={() => action('bot-remove')} aria-label={p.name + 'を外す'}>
                    外す
                  </button>
                )}
                {!p.bot && <Check className={styles.readyMark} size={18} aria-hidden="true" data-on={p.ready} />}
              </li>
            );
          })}
        </ol>
        <p className={styles.partyCode}>
          招待コード <b>{r.code}</b>
        </p>
      </section>

      <section className={styles.partyBlock} aria-labelledby="party-game">
        <header className={styles.partyHead}>
          <h3 id="party-game">遊ぶゲーム</h3>
          <small>{host ? 'ホストのあなたが選べます' : 'ホストが選びます'}</small>
        </header>
        <div className={styles.gameGrid} role="radiogroup" aria-label="遊ぶゲーム">
          {partyGames.map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={r.game === key}
              disabled={!host || busy}
              className={styles.gameCard}
              style={{ '--cover': `url(${catalog[key].image})` } as React.CSSProperties}
              onClick={() => r.game !== key && change({ game: key })}
            >
              <b>{catalog[key].title}</b>
              <small>{catalog[key].line}</small>
            </button>
          ))}
        </div>
        <div className={styles.partySettings}>
          {r.game === 'case-battle' && (
            <>
              <label>
                ケース
                <select value={s.boxType} disabled={!host || busy} onChange={(e) => change({ boxType: e.target.value as BoxType })}>
                  {(Object.keys(boxPrices) as BoxType[]).map((k) => (
                    <option key={k} value={k}>
                      {boxNames[k]} · {money(boxPrices[k])}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                開封数
                <select value={s.boxCount} disabled={!host || busy} onChange={(e) => change({ boxCount: +e.target.value })}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}箱
                    </option>
                  ))}
                </select>
              </label>
              <p>参加費はケース代 {money(s.fee)}（1人あたり）</p>
            </>
          )}
          {(r.game === 'liars-dice' || r.game === 'buckshot') &&
            (host ? (
              <FeeField key={s.fee} fee={s.fee} balance={balance} disabled={busy} apply={(fee) => change({ fee })} />
            ) : (
              <p>
                参加費 <b>{money(s.fee)}</b>（1人あたり）
              </p>
            ))}
          {r.game === 'buckshot' && (
            <fieldset className={styles.itemSwitch} disabled={!host || busy}>
              <legend>道具カード</legend>
              {[true, false].map((on) => (
                <label key={String(on)}>
                  <input type="radio" name="party-items" checked={s.items === on} onChange={() => change({ items: on })} />
                  {on ? 'あり（伏せて配り、めくると中身が分かる）' : 'なし（弾だけで勝負）'}
                </label>
              ))}
            </fieldset>
          )}
          {external && (
            <p>
              全員の準備ができると、専用ルームに全員で移動して始まります。
              {humans > 1 && r.seats.some((p) => p.bot) && ' 友達と遊ぶときはBotは参加しません。'}
            </p>
          )}
        </div>
      </section>

      <section className={styles.partyBlock} aria-label="準備">
        {r.notice && <p role="status">{r.notice}</p>}
        <p className={styles.partyStatus}>
          {r.seats.length < 2
            ? '2人以上で始められます。友達を招待するか、Botを入れてください。'
            : notReady.length
              ? '準備を待っています：' + notReady.join('・')
              : '開始します…'}
          {!external && !r.practice && r.seats.length >= 2 && ' · 残高 ' + money(balance)}
          {!external && r.practice && ' · Botがいるので練習ポイントで遊びます'}
        </p>
        <div className={styles.actions}>
          {!self ? (
            <button className={styles.primary} disabled={busy || r.seats.length >= 4} onClick={() => action('join')}>
              パーティに入る
            </button>
          ) : (
            <>
              <button className={styles.primary} disabled={busy || r.seats.length < 2} onClick={() => action('ready')}>
                <Check size={16} />
                {self.ready
                  ? '準備を解除'
                  : external || r.practice
                    ? '準備完了'
                    : money(s.fee) + 'で準備完了'}
              </button>
              <button disabled={busy} onClick={() => action('leave')}>
                パーティを抜ける
              </button>
            </>
          )}
        </div>
      </section>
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
  flip,
  flipping,
  target,
  setTarget,
  blocked,
}: {
  r: TableSnapshot;
  send: (m: GameMove) => void;
  flip: (index: number) => void;
  flipping: boolean;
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
        <div className={styles.items} role="group" aria-label="自分の道具カード">
          {own.items.map((card, i) => {
            const item = card.item;
            if (!card.open || !item)
              return (
                <button
                  key={card.id + '-back'}
                  type="button"
                  className={styles.cardBack}
                  disabled={flipping}
                  onClick={() => flip(i)}
                >
                  <span className={styles.cardMark} aria-hidden="true">
                    ?
                  </span>
                  <span className={styles.itemCopy}>
                    <b>伏せたカード</b>
                    <small>タップしてめくる</small>
                  </span>
                </button>
              );
            return (
              <button
                key={card.id + '-front'}
                type="button"
                className={styles.cardFront}
                data-item={item}
                title={itemEffects[item]}
                disabled={
                  blocked ||
                  !mine ||
                  (item === 'jammer' && (target === r.me || g.players.some((p) => p.seat === target && p.skipped))) ||
                  (item === 'heal' && own.life >= 3) ||
                  (item === 'boost' && g.boosted)
                }
                onClick={() => send({ action: 'item', index: i, target })}
              >
                <ItemPortrait item={item} />
                <span className={styles.itemCopy}>
                  <b>{itemNames[item]}</b>
                  <small>
                    {item === 'jammer' && mine && target !== r.me ? name(target) + 'の次の手番を飛ばす' : itemEffects[item]}
                  </small>
                </span>
              </button>
            );
          })}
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
    detail = face + 'の目は' + matches + '個 · ' + name(e.target) + (e.out ? 'のダイスが尽きて脱落' : 'のダイス −1');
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
        <small>{catalog[room.game].title} · 対戦終了</small>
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
            パーティに戻る
          </button>
          <button type="button" onClick={() => setHidden(true)}>
            卓を見る
          </button>
        </span>
      </div>
    </div>
  );
}

function Table({ code, exit }: { code: string; exit: () => void }) {
  const path = partyApi + '/' + code;
  const navigate = useNavigate();
  const [room, setRoom] = useState<TableSnapshot | null>(null);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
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
  useTableSounds(room);
  // 専用ルームのゲームが始まったら、全員そのルームへ移動する。パーティの場所は覚えておく
  const launch = room?.launch;
  const launchAge = room && launch ? room.serverTime - launch.at : Infinity;
  useEffect(() => {
    if (me === undefined || me < 0) return;
    try {
      sessionStorage.setItem(partyKey, code);
    } catch {
      /* 戻るリンクが出ないだけ */
    }
    if (!launch || launchAge > 30000) return;
    const seen = 'mamazon.casino.launch';
    try {
      if (sessionStorage.getItem(seen) === launch.code) return;
      sessionStorage.setItem(seen, launch.code);
    } catch {
      /* 同じルームへ何度か移動するだけ */
    }
    navigate(externalGamePaths[launch.game] + '?room=' + launch.code);
  }, [me, code, launch, launchAge, navigate]);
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
      if (type === 'leave') {
        try {
          sessionStorage.removeItem(partyKey);
        } catch {
          /* optional */
        }
        exit();
      }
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
        <p role="status">{error || 'パーティに接続中…'}</p>
        <button onClick={exit}>パーティを作り直す</button>
      </div>
    );
  const r = room,
    g = r.view,
    self = r.seats.find((p) => p.seat === r.me);
  const tableGame = isTableGame(r.game) ? r.game : null;
  const game: GameKey = tableGame ?? 'case-battle';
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
  const backToParty = () => void action('lobby');
  return (
    <article className={styles.table} data-game={r.game}>
      <header className={styles.title}>
        <div>
          <small>{r.status === 'waiting' ? 'Party · ' + r.seats.length + '/4' : info[game].english}</small>
          <h2>{r.status === 'waiting' ? 'パーティ' : catalog[r.game].title}</h2>
        </div>
        <SoundToggle className={styles.soundToggle} />
        <span>
          {r.status === 'waiting'
            ? catalog[r.game].title + (tableGame && !r.practice ? ' · ' + money(r.settings.fee) + ' / 人' : '')
            : g
              ? (r.practice ? '練習賞金 ' : '賞金 ') + money(prize ?? 0)
              : ''}
          {tableGame && !r.practice && balance != null && <small>残高 {money(Number(balance))}</small>}
        </span>
      </header>
      {tableGame && (
      <div className={styles.arena} data-my-turn={myTurn}>
        <div className={styles.stage}>
          <Suspense fallback={<div className={styles.poster} />}>
            <Stage
              showingAmmo={showingAmmo}
              serverClockOffset={offset}
              game={game}
              view={g}
              seats={Math.max(2, r.seats.length)}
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
          <TurnTicker seconds={left} active={myTurn && !waitingToAct} />
          <OutcomeFlash room={r} />
          {g && r.status === 'finished' && <ResultCard room={r} exit={backToParty} />}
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
            flip={(index) => {
              sfx('flip');
              void action('flip', { index });
            }}
            flipping={busy}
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
            <button className={styles.primary} disabled={busy} onClick={backToParty}>
              パーティに戻る
            </button>
          </section>
        )}
      </div>
      )}
      {r.status === 'waiting' && (
        <PartyLobby r={r} busy={busy} balance={Number(balance ?? 0)} action={(type, extra) => void action(type, extra)} />
      )}
      {!self && r.status !== 'waiting' && (
        <p>
          このパーティはゲーム中です。終わるまでお待ちください。<button onClick={exit}>別のパーティを作る</button>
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
    </article>
  );
}
export default function PvpTables({ game }: { game?: GameKey }) {
  const [params, setParams] = useSearchParams();
  const code = (params.get('room') ?? '').toUpperCase();
  const asked = params.get('game');
  const preset = partyGames.find((key) => key === asked) ?? game ?? 'buckshot';
  return (
    <>
      {roomCodePattern.test(code) ? (
        <Table key={code} code={code} exit={() => setParams({})} />
      ) : (
        <article className={styles.table} data-game={preset}>
          <Entrance preset={preset} open={(room) => setParams({ room })} />
        </article>
      )}
      <Link className={styles.back} to="/finance/casino#casino-online">
        カジノのロビーへ
      </Link>
    </>
  );
}
