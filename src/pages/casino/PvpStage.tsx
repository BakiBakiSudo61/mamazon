import { ammoPreviewDuration } from '../../../shared/pvpTables';
import { useEffect, useRef, type ReactNode } from 'react';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameKey, GameView } from '../../../shared/pvpTables';
import type { TableSeat } from '../../../shared/pvpRoom';
import caseArt from '../../assets/casino-cards/case-battle.webp';
import diceArt from '../../assets/casino-cards/liars-dice.webp';
import pulseArt from '../../assets/casino-cards/buckshot.webp';
import { createItemStage } from './pvpItemStage';
import { createAnimal, type AnimalCue } from './pvpAnimals';
import { buildInterior } from './pvpInteriors';
import { buildChair, buildGrave, buildTable, metal, seatAngle } from './pvpTabletop';
import { crate, cups, tableShotgun } from './pvpTableProps';
import { seatAnimals } from './pvpCast';
import styles from './PvpStage.module.css';

interface Props {
  game: GameKey;
  view: GameView | null;
  seats: number;
  roster: TableSeat[];
  mySeat: number;
  target: number;
  showingAmmo?: boolean;
  serverClockOffset?: number;
  waiting?: boolean;
  /** 自分の手番で、ネームプレートを押して対象を選べるとき */
  onTarget?: (seat: number) => void;
}

/** イベントごとに、その席のキャラクターが見せる動き */
function cueFor(view: GameView | null, seat: number, elapsed: number): AnimalCue {
  if (!view) return 'idle';
  const e = view.event;
  if (view.stage === 'finished' && !(e.kind === 'open' && elapsed < 3)) {
    return view.winners.includes(seat) ? 'win' : 'lose';
  }
  switch (e.kind) {
    case 'bid':
      return e.actor === seat ? 'bid' : 'idle';
    case 'doubt':
      return e.target === seat ? 'doubted' : e.actor === seat ? 'doubt' : 'idle';
    case 'pulse':
      if (e.target === seat) return e.live ? 'shot' : 'spared';
      return e.actor === seat ? 'aim' : 'idle';
    case 'item':
      return e.actor === seat ? 'item' : 'idle';
    case 'open':
      return 'open';
    default:
      return 'idle';
  }
}
const covers = { 'case-battle': caseArt, 'liars-dice': diceArt, buckshot: pulseArt };
const titles = {
  'case-battle': '金庫室の競売卓',
  'liars-dice': '地下酒場のダイス卓',
  buckshot: 'ショットガンを囲む対戦卓',
};

function createStage(host: HTMLDivElement, canvas: HTMLCanvasElement, game: GameKey, seats: number) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  const scene = new T.Scene();
  const environment = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer);
  const ibl = pmrem.fromScene(environment, 0.05, 0.1, 100, { size: 64 });
  scene.environment = ibl.texture;
  scene.environmentIntensity = 0.37;
  environment.dispose();
  pmrem.dispose();
  const interior = buildInterior(scene, game, wake);
  const furniture = new T.Group();
  scene.add(furniture);
  const trim = metal(game === 'case-battle' ? '#d5a85d' : '#a97c4d', 0.68, 0.32),
    dark = metal('#252723', 0.6, 0.42);
  buildTable(furniture, game, trim, dark);
  const chairs = Array.from({ length: seats }, () => {
    const root = new T.Group();
    furniture.add(root);
    buildChair(root);
    return root;
  });
  const buckshot = game === 'buckshot';
  const graves = buckshot ? chairs.map(buildGrave) : [];
  const cast = new Map<number, ReturnType<typeof createAnimal>>();
  const props = new T.Group();
  furniture.add(props);
  const chest = game === 'case-battle' ? crate(props, trim, dark) : null;
  const dice = game === 'liars-dice' ? cups(props, seats, trim) : null;
  const showItem = buckshot ? createItemStage(props) : null;
  const machine = game === 'buckshot' ? tableShotgun(props) : null;
  if (chest) {
    // 奥の席の顔を隠さないよう、手前に小さめに置く
    props.position.set(0, 0.16, 1.02);
    props.scale.setScalar(0.46);
  }
  furniture.traverse((obj) => {
    // 光の演出（半透明）は影を落とさない
    if (obj instanceof T.Mesh && !(obj.material as T.Material).transparent) {
      obj.receiveShadow = true;
      obj.castShadow = true;
    }
  });
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 45);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const anchor = new T.Vector3();
  let state: Props = { game, seats, roster: [], mySeat: -1, view: null, target: 0 };
  let frame = 0,
    last = 0,
    start = performance.now(),
    until = start + 2200,
    visible = true,
    disposed = false;
  let width = 0,
    height = 0;
  let itemExpiry: ReturnType<typeof setTimeout> | undefined;
  function draw(now: number) {
    frame = 0;
    if (disposed || !visible || document.hidden || renderer.getContext().isContextLost()) return;
    // イベント直後は毎フレーム、それ以外は約30fpsで待機中の動きを続ける
    if (!reduced.matches && now > until && now - last < 32) {
      frame = requestAnimationFrame(draw);
      return;
    }
    last = now;
    const t = Math.max(0, (now - start) / 1000);
    const { view, mySeat, target, roster } = state;
    const e = view?.event;
    showItem?.(view, t, reduced.matches, seats, mySeat);
    chest?.(view, t, reduced.matches, mySeat);
    dice?.update(view, t, reduced.matches, mySeat, roster);
    const loadingTime =
      state.showingAmmo && view?.ammoVisibleUntil
        ? Math.max(
            0,
            (Date.now() + (state.serverClockOffset ?? 0) - view.ammoVisibleUntil + ammoPreviewDuration) /
              1000,
          )
        : t;
    machine?.(view, loadingTime, reduced.matches, target, seats, mySeat, !!state.showingAmmo);
    const ownDead = buckshot && view?.players.find((p) => p.seat === mySeat)?.life === 0;
    const liveHit = buckshot && e?.kind === 'pulse' && e.live;
    const impactAge = t - 0.12;
    const fly =
      liveHit && !reduced.matches && impactAge > 0 && impactAge < 1.2
        ? Math.sin((Math.PI * impactAge) / 1.2)
        : 0;
    const pullback = ownDead
      ? reduced.matches || !liveHit || e.target !== mySeat
        ? 1
        : T.MathUtils.smoothstep(t, 0.22, 1.42)
      : 0;
    for (const [seat, animal] of cast) {
      const player = view?.players.find((p) => p.seat === seat);
      if (buckshot) {
        const hit = liveHit && e.target === seat;
        const arc = hit ? fly : 0;
        const dead = player?.life === 0;
        const grave = graves[seat];
        grave.visible = dead && (reduced.matches || !hit || t >= 1.32);
        // Position the near marker at the rail, so a knocked-out viewer can see their own seat.
        grave.position.z = seat === mySeat ? 0.54 : 0;
        grave.rotation.y = seat === mySeat ? Math.PI : 0;
        animal.root.visible =
          roster.some((p) => p.seat === seat) && !grave.visible && (seat !== mySeat || pullback > 0.06);
        animal.root.position.set(arc * 0.22, arc * 1.14, -arc * 1.28);
        animal.root.rotation.x = -arc * 0.93;
        animal.root.rotation.z = arc * (seat % 2 === 0 ? 0.52 : -0.52);
      }
      const acting = view?.turn;
      if (acting != null && acting !== seat) {
        const from = chairs[seat],
          to = chairs[acting];
        const gaze =
          Math.atan2(to.position.x - from.position.x, to.position.z - from.position.z) - from.rotation.y;
        animal.root.rotation.y = T.MathUtils.clamp(Math.atan2(Math.sin(gaze), Math.cos(gaze)), -0.17, 0.17);
      } else animal.root.rotation.y = 0;
      animal.pose({
        time: now / 1000,
        elapsed: t,
        active: view?.stage === 'turn' && view.turn === seat,
        cue: cueFor(view, seat, t),
        rarity: player?.drop?.rarity,
        out: buckshot ? player?.life === 0 : game === 'liars-dice' && player?.diceCount === 0,
        reduced: reduced.matches,
      });
    }
    if (buckshot) {
      const shake = liveHit && !reduced.matches && impactAge > 0 ? Math.exp(-impactAge * 5.0) : 0;
      const dx = shake * 0.19 * Math.sin(impactAge * 70),
        dy = shake * 0.12 * Math.sin(impactAge * 89);
      camera.position.set(dx, 1.46 + dy + pullback * 0.92, 2.92 + pullback * 2.55);
      camera.lookAt(dx, 0.64 + dy, -0.75);
      camera.rotateZ(shake * 0.052 * Math.sin(impactAge * 49));
    } else {
      camera.position.set(0, 1.85, 3.5);
      camera.lookAt(0, 0.39, -0.48);
    }
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    for (const p of roster) {
      const label = host.querySelector<HTMLElement>('[data-label-seat="' + p.seat + '"]');
      if (!label || !chairs[p.seat]) continue;
      const drop = host.querySelector<HTMLElement>('[data-drop-seat="' + p.seat + '"]');
      if (drop) {
        // ほかの席は席と卓の中心の間、自分の分は宝箱の真上に出す
        if (p.seat === mySeat) anchor.set(0, 0.62, 1.05);
        else {
          anchor.copy(chairs[p.seat].position).multiplyScalar(0.62);
          anchor.y = 0.95;
        }
        anchor.project(camera);
        const w = drop.offsetWidth / 2 + 4;
        drop.style.left = Math.min(width - w, Math.max(w, (anchor.x + 1) * width * 0.5)) + 'px';
        drop.style.top = Math.min(height - drop.offsetHeight - 70, (1 - anchor.y) * height * 0.5) + 'px';
      }
      const hidden = p.seat === mySeat && pullback < 0.96;
      label.style.visibility = hidden ? 'hidden' : '';
      if (hidden) continue;
      anchor.copy(chairs[p.seat].position);
      anchor.y = p.seat === 2 ? 1.96 : 1.85;
      if (graves[p.seat]?.visible) anchor.y = 1.12;
      anchor.project(camera);
      const half = label.offsetWidth / 2 + 4;
      label.style.left = Math.min(width - half, Math.max(half, (anchor.x + 1) * width * 0.5)) + 'px';
      label.style.top = Math.max(label.offsetHeight + 4, (1 - anchor.y) * height * 0.5 + 6) + 'px';
    }
    host.dataset.ready = 'true';
    host.dataset.drawCalls = String(renderer.info.render.calls);
    host.dataset.triangles = String(renderer.info.render.triangles);
    if (!reduced.matches) frame = requestAnimationFrame(draw);
  }
  function wake() {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  }
  function resize() {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Fit the near shoulder seats horizontally on phones while retaining a seated eye line.
    camera.fov = T.MathUtils.radToDeg(
      2 * Math.atan(buckshot ? Math.max(0.39, 0.76 / camera.aspect) : Math.max(0.46, 0.77 / camera.aspect)),
    );
    camera.updateProjectionMatrix();
    wake();
  }
  const resizer = new ResizeObserver(resize);
  resizer.observe(host);
  resize();
  const observer = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    wake();
  });
  observer.observe(host);
  document.addEventListener('visibilitychange', wake);
  reduced.addEventListener('change', wake);
  function lost(e: Event) {
    e.preventDefault();
    host.dataset.ready = 'false';
  }
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', wake);
  return {
    sync(next: Props) {
      if (next.view?.event.id !== state.view?.event.id || next.view?.round !== state.view?.round) {
        start = performance.now();
        clearTimeout(itemExpiry);
        if (next.view?.event.kind === 'item') itemExpiry = setTimeout(wake, 3000);
      }
      until = Math.max(
        start + (next.showingAmmo ? ammoPreviewDuration : next.view?.event.kind === 'item' ? 3000 : 2400),
        next.target !== state.target || next.roster !== state.roster ? performance.now() + 650 : 0,
      );
      state = next;
      chairs.forEach((chair, i) => {
        const a = seatAngle(i, seats, next.mySeat);
        chair.position.set(Math.sin(a) * 2.66, -0.03, -Math.cos(a) * 2.66);
        chair.visible = !(
          i === next.mySeat && !(buckshot && next.view?.players.some((p) => p.seat === i && p.life === 0))
        );
        chair.rotation.y = Math.atan2(-chair.position.x, 0.85 - chair.position.z);
        if (next.roster.some((p) => p.seat === i) && !cast.has(i)) {
          const animal = createAnimal(i);
          chair.add(animal.root);
          cast.set(i, animal);
        }
        const animal = cast.get(i);
        if (animal) animal.root.visible = next.roster.some((p) => p.seat === i);
      });
      wake();
    },
    dispose() {
      disposed = true;
      clearTimeout(itemExpiry);
      cancelAnimationFrame(frame);
      resizer.disconnect();
      observer.disconnect();
      document.removeEventListener('visibilitychange', wake);
      reduced.removeEventListener('change', wake);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', wake);
      const geometry = new Set<T.BufferGeometry>(),
        materials = new Set<T.Material>(),
        textures = new Set<T.Texture>();
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          geometry.add(obj.geometry);
          for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(mat);
          if (obj instanceof T.InstancedMesh) obj.dispose();
        }
      });
      if (dice) {
        materials.add(dice.glow);
        textures.add(dice.texture);
      }
      for (const mat of materials) {
        for (const value of Object.values(mat)) if (value instanceof T.Texture) textures.add(value);
        mat.dispose();
      }
      for (const geo of geometry) geo.dispose();
      for (const texture of textures) texture.dispose();
      interior.dispose();
      ibl.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      host.dataset.ready = 'false';
    },
  };
}

const rarityNames = { common: 'ノーマル', rare: 'レア', epic: 'エピック', legendary: 'レジェンド' } as const;

function Plate({
  game,
  view,
  seat,
  name,
  ready,
  waiting,
  mine,
  target,
  onTarget,
}: {
  game: GameKey;
  view: GameView | null;
  seat: number;
  name: string;
  ready: boolean;
  waiting?: boolean;
  mine: boolean;
  target: boolean;
  onTarget?: (seat: number) => void;
}) {
  const player = view?.players.find((p) => p.seat === seat);
  const active = view?.stage === 'turn' && view.turn === seat;
  const out = game === 'buckshot' && player?.life === 0;
  const e = view?.event;
  let stat: ReactNode;
  if (waiting || !player) stat = <span className={styles.statText}>{ready ? '準備完了' : '待機中'}</span>;
  else if (game === 'buckshot')
    stat = out ? (
      <span className={styles.statText}>脱落</span>
    ) : (
      <span className={styles.lives} aria-label={'ライフ ' + player.life}>
        {[0, 1, 2].map((i) => (
          <i key={i} data-on={i < player.life} />
        ))}
        {player.skipped && <b className={styles.skip}>スキップ</b>}
      </span>
    );
  else if (game === 'liars-dice')
    stat = player.dice?.length ? (
      <span className={styles.shown}>{player.dice.join(' ')}</span>
    ) : (
      <span className={styles.cups} aria-label={'ダイス ' + player.diceCount + '個'}>
        {Array.from({ length: player.diceCount }, (_, i) => (
          <i key={i} />
        ))}
        {player.diceCount === 0 && '脱落'}
      </span>
    );
  else stat = <span className={styles.statText}>{player.score.toLocaleString('ja-JP')} pt</span>;
  const body = (
    <>
      <span className={styles.who}>
        <i />
        {mine ? '自分' : name}
        <small> · {seatAnimals[seat]}</small>
      </span>
      {stat}
    </>
  );
  // 開けた中身は、その席の手前の卓上にポップアップする
  const drop = game === 'case-battle' && e?.kind === 'open' && player?.drop && (
    <span key={e.id} data-drop-seat={seat} className={styles.drop} data-rarity={player.drop.rarity} aria-hidden="true">
      <small>{rarityNames[player.drop.rarity]}</small>
      {player.drop.name}
      <b>+{player.drop.value.toLocaleString('ja-JP')}</b>
    </span>
  );
  const common = {
    'data-label-seat': seat,
    'data-active': active,
    'data-target': target,
    'data-out': out,
    className: styles.nameplate,
  };
  if (onTarget && !out)
    return (
      <button type="button" {...common} aria-pressed={target} onClick={() => onTarget(seat)}>
        {body}
      </button>
    );
  return (
    <>
      <span {...common} aria-hidden="true">
        {body}
      </span>
      {drop}
    </>
  );
}

export default function PvpStage({
  game,
  seats,
  roster,
  mySeat,
  target,
  view,
  showingAmmo,
  serverClockOffset,
  waiting,
  onTarget,
}: Props) {
  const host = useRef<HTMLDivElement>(null),
    stage = useRef<ReturnType<typeof createStage> | null>(null);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', titles[game]);
    node.prepend(canvas);
    try {
      stage.current = createStage(node, canvas, game, seats);
    } catch {
      node.dataset.ready = 'false';
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
      canvas.remove();
    };
  }, [game, seats]);
  useEffect(() => {
    stage.current?.sync({ game, seats, roster, mySeat, target, view, showingAmmo, serverClockOffset });
  }, [game, seats, roster, mySeat, target, view, showingAmmo, serverClockOffset]);
  return (
    <div
      ref={host}
      className={styles.stage}
      data-game={game}
      style={{ backgroundImage: 'url("' + covers[game] + '")' }}
    >
      {roster.map((p) => (
        <Plate
          key={p.seat}
          game={game}
          view={view}
          seat={p.seat}
          name={p.name}
          ready={p.ready}
          waiting={waiting}
          mine={p.seat === mySeat}
          target={!!onTarget && p.seat === target}
          onTarget={onTarget}
        />
      ))}
    </div>
  );
}
