import { useEffect, useEffectEvent, useRef, useState, type ComponentType, type FormEvent } from 'react';
import { Bot, Copy, LogOut, Plus, Users, Volume2, VolumeX } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { maxPracticeBots, roomCapacity, roomCodePattern, type CasinoRoomView } from '../../../shared/casinoRooms';
import { api } from '../../api/client';
import { coinBurst, cutIn, ensureCasinoFonts, sfx, useCasinoSound, type FxTone } from '../../components/finance/fx/casinoFx';
import styles from './OnlineCasinoRoom.module.css';

const roomLink = (pagePath: string, code: string) => pagePath + '?room=' + code;
const feedback = (error: unknown) => error instanceof Error ? error.message : '接続できませんでした。';

function RoomLobby({ invalidCode, pagePath, apiPath }: { invalidCode: boolean; pagePath: string; apiPath: string }) {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [botCount, setBotCount] = useState(1);
  const [creating, setCreating] = useState<'invite' | 'practice' | null>(null);
  const [error, setError] = useState(invalidCode ? '招待コードは16桁の英数字です。' : '');

  async function createRoom(mode: 'invite' | 'practice') {
    setError('');
    setCreating(mode);
    try {
      const { room } = mode === 'practice'
        ? await api.post<{ room: CasinoRoomView }>(apiPath + '/practice', { botCount })
        : await api.post<{ room: CasinoRoomView }>(apiPath, {});
      navigate(roomLink(pagePath, room.code));
    } catch (err) {
      setError(feedback(err));
    } finally {
      setCreating(null);
    }
  }

  function openInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invite = code.trim().toUpperCase();
    if (!roomCodePattern.test(invite)) {
      setError('招待コードは16桁の英数字です。');
      return;
    }
    navigate(roomLink(pagePath, invite));
  }

  return (
    <div className={styles.lobby}>
      <section className={`${styles.panel} ${styles.practice}`} aria-labelledby="practice-table">
        <div className={styles.practiceHeading}>
          <Bot size={24} aria-hidden="true" />
          <div><h3 id="practice-table">Botと対戦</h3><p>相手の数を選んで、ひとりで対戦を始められます。</p></div>
        </div>
        <form className={styles.practiceForm} onSubmit={(event) => { event.preventDefault(); void createRoom('practice'); }}>
          <label>Botの人数
            <select value={botCount} onChange={(event) => setBotCount(Number(event.target.value))} disabled={creating !== null}>
              {Array.from({ length: maxPracticeBots }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}人</option>)}
            </select>
          </label>
          <button type="submit" className={styles.primary} disabled={creating !== null}>{creating === 'practice' ? '開始中…' : 'Bot対戦を始める'}</button>
        </form>
      </section>
      <section className={styles.panel} aria-labelledby="create-table">
        <Users size={24} aria-hidden="true" />
        <h3 id="create-table">友達と卓を囲む</h3>
        <p>ルームを作り、招待リンクかコードを友達に送ってください。勝ち数はこの卓の中で記録されます。</p>
        <button type="button" className={styles.primary} onClick={() => void createRoom('invite')} disabled={creating !== null}>
          <Plus size={18} aria-hidden="true" />{creating === 'invite' ? '作成中…' : 'ルームを作る'}
        </button>
      </section>
      <section className={styles.panel} aria-labelledby="join-table">
        <h3 id="join-table">招待された方</h3>
        <form className={styles.joinForm} onSubmit={openInvite}>
          <label htmlFor="casino-room-code">招待コード</label>
          <input id="casino-room-code" maxLength={16} value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} spellCheck={false} autoCapitalize="characters" autoComplete="off" />
          <button type="submit" className={styles.secondary} disabled={creating !== null}>ルームを開く</button>
        </form>
      </section>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  );
}

export interface GameProps<Room extends CasinoRoomView> {
  room: Room;
  seconds: number | null;
  serverNow: number;
  busy: boolean;
  onPlay: (action: string, details?: Record<string, unknown>) => void;
}

interface RoomProps<Room extends CasinoRoomView> {
  pagePath: string;
  apiPath: string;
  deadline: (room: Room) => number | null;
  playingMessage: (room: Room) => string;
  finishedMessage?: (room: Room, outcome: string) => string;
  roundLabel?: (room: Room) => string | null;
  emptyResult: string;
  rule: string;
  nextRoundLabel?: (room: Room) => string;
  /** 自分の手番かどうか。切り替わった瞬間に「あなたの番」を大きく出す */
  yourTurn?: (room: Room) => boolean;
  /** 決着カットインの差し替え。返り値なしなら既定の勝利／敗北表示 */
  resultCutIn?: (room: Room) => { text: string; sub?: string; tone: FxTone; celebrate?: boolean } | undefined;
  /** 盤面側の開示演出を待ってから決着を出すための遅延（ミリ秒） */
  resultDelay?: number;
  playPollMs?: number;
  board: ComponentType<GameProps<Room>>;
}

export function OnlineCasinoRoom<Room extends CasinoRoomView>(props: RoomProps<Room>) {
  const [params] = useSearchParams();
  const code = params.get('room')?.trim().toUpperCase() ?? '';
  return roomCodePattern.test(code) ? <OnlineTable key={code} code={code} {...props} />
    : <RoomLobby invalidCode={!!code} pagePath={props.pagePath} apiPath={props.apiPath} />;
}

function OnlineTable<Room extends CasinoRoomView>({ code, pagePath, apiPath, deadline, playingMessage, finishedMessage, roundLabel, emptyResult, rule, nextRoundLabel, yourTurn, resultCutIn, resultDelay = 0, playPollMs = 1400, board: Board }: RoomProps<Room> & { code: string }) {
  const navigate = useNavigate();
  const [frame, setFrame] = useState<{ room: Room; receivedAt: number } | null>();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [connectionError, setConnectionError] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [clock, setClock] = useState(Date.now);
  const mutation = useRef(0);
  const inFlight = useRef(false);
  const url = apiPath + '/' + code;
  const shouldPoll = frame !== null;
  const pollMs = frame?.room.phase === 'playing' ? playPollMs : 1400;

  useEffect(() => {
    if (!shouldPoll) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      const before = mutation.current;
      try {
        if (document.hidden || inFlight.current) return;
        const data = await api.get<{ room: Room | null }>(url);
        if (cancelled || before !== mutation.current) return;
        const receivedAt = Date.now();
        const updated = data.room;
        setFrame((current) => updated
          ? (current && current.room.revision > updated.revision ? current : { room: updated, receivedAt })
          : null,
        );
        setClock(receivedAt);
        setConnectionError(false);
      } catch {
        if (!cancelled && before === mutation.current) setConnectionError(true);
      } finally {
        if (!cancelled) timer = setTimeout(refresh, pollMs);
      }
    };
    void refresh();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [url, shouldPoll, pollMs]);

  const room = frame?.room;
  const timed = room?.phase === 'playing';
  useEffect(() => {
    if (!timed) return;
    const timer = setInterval(() => setClock(Date.now()), 300);
    return () => clearInterval(timer);
  }, [timed]);

  const [soundOn, toggleSound] = useCasinoSound();
  const tableRef = useRef<HTMLElement>(null);
  useEffect(() => { ensureCasinoFonts(); }, []);

  /* --- 進行の切り替わりを大きく見せる（開始・手番・決着） --- */
  const phaseKey = room ? `${room.round}:${room.phase}` : '';
  const seenPhase = useRef<string | null>(null);
  const myTurn = !!room && room.phase === 'playing' && !!yourTurn?.(room);
  const seenTurn = useRef(false);
  const announce = useEffectEvent((key: string) => {
    if (!room) return;
    const first = seenPhase.current === null;
    seenPhase.current = key;
    if (first && room.phase !== 'playing') return;
    const label = roundLabel ? roundLabel(room) : room.round > 0 ? `ラウンド ${room.round}` : null;
    if (room.phase === 'playing') {
      cutIn(label ?? '対戦開始', { tone: 'info', sub: 'GAME START', duration: 1200 });
      sfx('deal');
    } else if (room.phase === 'finished') {
      const custom = resultCutIn?.(room);
      const winners = room.players.filter((player) => player.won);
      const youWon = winners.some((player) => player.you);
      const text = winners.map((player) => player.you ? 'あなた' : player.name).join('・');
      const show = () => {
        if (custom) {
          cutIn(custom.text, { tone: custom.tone, sub: custom.sub, duration: 1500 });
          sfx(custom.celebrate ? 'fanfare' : custom.tone === 'bad' ? 'bad' : 'chime');
          if (custom.celebrate) coinBurst(tableRef.current, 22, { confetti: true });
        } else if (youWon) {
          cutIn('勝利！', { tone: 'gold', sub: winners.length > 1 ? `${text} が同時に勝利` : 'YOU WIN', duration: 1700 });
          sfx('fanfare');
          coinBurst(tableRef.current, 26, { confetti: true });
        } else if (winners.length) {
          cutIn('敗北…', { tone: 'bad', sub: `${text} の勝ち`, duration: 1500 });
          sfx('bad');
        } else {
          cutIn('勝負なし', { tone: 'plain', sub: emptyResult, duration: 1300 });
        }
      };
      if (resultDelay) window.setTimeout(show, resultDelay); else show();
    }
  });
  useEffect(() => { if (phaseKey) announce(phaseKey); }, [phaseKey]);
  useEffect(() => {
    if (myTurn && !seenTurn.current) {
      cutIn('あなたの番', { tone: 'good', size: 'small', duration: 1000 });
      sfx('chime');
    }
    seenTurn.current = myTurn;
  }, [myTurn]);

  async function send(action: string, details?: Record<string, unknown>) {
    if (inFlight.current) return;
    if (action !== 'join' && !room) return;
    inFlight.current = true;
    mutation.current++;
    setPending(action);
    setError('');
    try {
      if (action === 'leave') {
        await api.delete(url);
        navigate(pagePath, { replace: true });
      } else {
        const data = action === 'join'
          ? await api.post<{ room: Room }>(url + '/join', {})
          : await api.post<{ room: Room }>(url + '/actions', { action, revision: room?.revision, round: room?.round, ...details });
        const receivedAt = Date.now();
        setFrame({ room: data.room, receivedAt });
        setClock(receivedAt);
        setConnectionError(false);
      }
    } catch (err) {
      setError(feedback(err));
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(new URL(roomLink(pagePath, code), window.location.origin).href);
      setCopyStatus('招待リンクをコピーしました。');
    } catch {
      setCopyStatus('招待コードを選択して共有できます。');
    }
  }

  if (!frame || !room) {
    return (
      <section className={styles.panel} aria-label="ルームに参加">
        {connectionError ? <p role="status">卓に接続できません。再接続しています…</p> : frame === undefined ? (
          <p role="status">ルームを確認中…</p>
        ) : (
          <>
            <h3>招待された卓に参加</h3>
            <p>招待コード <span className={styles.code}>{code}</span></p>
            <button type="button" className={styles.primary} onClick={() => void send('join')} disabled={pending !== null}>
              {pending === 'join' ? '参加中…' : '対戦に参加'}
            </button>
          </>
        )}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <Link className={styles.returnLink} to={pagePath}>別のルームを選ぶ</Link>
      </section>
    );
  }

  const endsAt = deadline(room);
  const serverNow = room.serverTime + Math.max(0, clock - frame.receivedAt);
  const seconds = endsAt === null
    ? null
    : Math.max(0, Math.ceil((endsAt - serverNow) / 1000));
  const winners = room.players.filter((player) => player.won);
  const outcome = winners.length
    ? winners.map((player) => player.you ? 'あなた' : player.name).join('、') + 'の勝利'
    : emptyResult;
  const phaseText = room.phase === 'waiting'
    ? (room.players.length < 2 ? '参加者を待っています' : '開始できます')
    : room.phase === 'finished' ? finishedMessage?.(room, outcome) ?? outcome : playingMessage(room);
  const roundText = roundLabel ? roundLabel(room) : room.round > 0 ? `ラウンド ${room.round}` : null;
  const bots = room.players.filter((player) => player.bot).length;
  const urgent = seconds !== null && seconds <= 5;

  return (
    <section ref={tableRef} className={styles.table} data-phase={room.phase} aria-label={bots ? 'Bot対戦卓' : 'オンライン対戦卓'}>
      <div className={styles.tableHeader}>
        <div>
          {bots ? (
            <strong><Bot size={18} aria-hidden="true" />Bot対戦 · Bot {bots}人</strong>
          ) : (
            <><strong><Users size={18} aria-hidden="true" />{room.players.length} / {roomCapacity} 人</strong>
              <span className={styles.inviteCode}>招待コード <span className={styles.code}>{code}</span></span></>
          )}
        </div>
        <div className={styles.tableActions}>
          <button type="button" className={styles.secondary} aria-pressed={soundOn} onClick={toggleSound}>
            {soundOn ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}効果音 {soundOn ? 'ON' : 'OFF'}
          </button>
          {!bots && <button type="button" className={styles.secondary} onClick={() => void copyInvite()}><Copy size={16} aria-hidden="true" />招待リンクをコピー</button>}
          <button type="button" className={styles.secondary} onClick={() => void send('leave')} disabled={pending !== null}><LogOut size={16} aria-hidden="true" />退出</button>
        </div>
      </div>
      {copyStatus && <p className={styles.copyStatus} role="status">{copyStatus}</p>}
      <div className={styles.round}>
        <div>
          {roundText && <span className={styles.roundNumber}>{roundText}</span>}
          <h3 aria-live="polite">{phaseText}</h3>
        </div>
        {seconds !== null && <Countdown key={endsAt} seconds={seconds} urgent={urgent} />}
      </div>
      <Board key={room.round} room={room} seconds={seconds} serverNow={serverNow} busy={pending !== null} onPlay={(action, details) => void send(action, details)} />
      {room.phase !== 'playing' && (
        <div className={styles.controls}>
          <button type="button" className={styles.primary} disabled={room.players.length < 2 || pending !== null} onClick={() => void send('start')}>
            {room.phase === 'finished' ? nextRoundLabel?.(room) ?? '次のラウンドを始める' : '対戦を始める'}
          </button>
        </div>
      )}
      {connectionError && <p className={styles.error} role="status">通信が途切れました。再接続しています…</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <p className={styles.rules}>{rule}</p>
    </section>
  );
}

/** 残り時間。数字に加えて減っていくバーを出し、残り5秒からは赤く点滅させる */
function Countdown({ seconds, urgent }: { seconds: number; urgent: boolean }) {
  const [total] = useState(() => Math.max(seconds, 1));
  const lastTick = useRef(seconds);
  useEffect(() => {
    if (urgent && seconds > 0 && seconds !== lastTick.current) sfx('tick');
    lastTick.current = seconds;
  }, [seconds, urgent]);
  return (
    <span className={styles.timer} data-urgent={urgent}>
      <span className={styles.timerBar} aria-hidden="true"><i style={{ width: `${Math.min(100, seconds / total * 100)}%` }} /></span>
      残り <b>{seconds}</b> 秒
    </span>
  );
}
