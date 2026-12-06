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
import { buildChair, buildTable, metal, seatAngle } from './pvpTabletop';
import { crate, cups, selfShotgun, tableShotgun } from './pvpTableProps';
import { buildImpact, crackTexture, knock, stick, wallDistance, type Knock } from './pvpKnockout';
import { crackOn, flash, sfx } from '../../components/finance/fx/casinoFx';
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
      // ダイスが尽きた席は、銃を取って自分に向ける
      if (e.target === seat && e.out) return elapsed < 1 ? 'doubted' : elapsed < selfFire ? 'selfaim' : 'shot';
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
/** ライアーズダイスで脱落した席が自分を撃つ瞬間（イベントからの秒数） */
const selfFire = 1.9;
/** バックショットの弾が当たる瞬間 */
const pulseHit = 0.12;

/** この出来事でその席が脱落したなら、撃たれた瞬間の秒数 */
function killedAt(view: GameView | null, seat: number) {
  const e = view?.event;
  if (!e?.out || e.target !== seat) return null;
  if (e.kind === 'pulse') return pulseHit;
  if (e.kind === 'doubt') return selfFire;
  return null;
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
  const deadly = buckshot || game === 'liars-dice';
  const crackMap = deadly ? crackTexture() : null;
  const impacts = crackMap ? chairs.map(() => buildImpact(scene, crackMap)) : [];
  const knocks = new Map<number, Knock | null>();
  const focusPoint = new T.Vector3(),
    lookPoint = new T.Vector3();
  const wallPoint = new T.Vector3(),
    wallFacing = new T.Vector3();
  // 効果音と画面のひびを、イベントごとに一度だけ鳴らす
  let cueEvent = -1;
  const played = new Set<string>();
  const once = (key: string, ok: boolean, run: () => void) => {
    if (!ok || played.has(key)) return;
    played.add(key);
    run();
  };
  const cast = new Map<number, ReturnType<typeof createAnimal>>();
  const props = new T.Group();
  furniture.add(props);
  const chest = game === 'case-battle' ? crate(props, trim, dark) : null;
  const dice = game === 'liars-dice' ? cups(props, seats, trim) : null;
  const showItem = buckshot ? createItemStage(props) : null;
  const machine = game === 'buckshot' ? tableShotgun(props) : null;
  const selfGun = game === 'liars-dice' ? selfShotgun(props) : null;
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
    if (e && e.id !== cueEvent) {
      cueEvent = e.id;
      played.clear();
    }
    const selfSeat = e?.kind === 'doubt' && e.out ? (e.target ?? null) : null;
    selfGun?.(selfSeat, selfSeat == null ? 0 : seatAngle(selfSeat, seats, mySeat), t, selfFire, reduced.matches);
    if (selfSeat != null && !reduced.matches) {
      once('selfaim', t > 1.05, () => sfx('rack', 0.8));
      once('selfshot', t > selfFire, () => sfx('blast'));
    }
    let wallShake = 0;
    for (const [seat, animal] of cast) {
      const player = view?.players.find((p) => p.seat === seat);
      const chair = chairs[seat];
      const dead = buckshot ? player?.life === 0 : game === 'liars-dice' && player?.diceCount === 0;
      const at = killedAt(view, seat);
      const age = at == null || reduced.matches ? Infinity : t - at;
      const distance = wallDistance(chair);
      const k = deadly && dead && age >= 0 ? knock(age, distance, seat % 2 ? -1 : 1) : null;
      knocks.set(seat, k);
      // 壁のひびは、壁に当たってから残り続ける
      if (deadly) {
        const backX = -Math.sin(chair.rotation.y),
          backZ = -Math.cos(chair.rotation.y);
        wallPoint.set(
          chair.position.x + backX * (distance + 0.42),
          chair.position.y + 1.2,
          chair.position.z + backZ * (distance + 0.42),
        );
        wallFacing.set(-backX, 0, -backZ);
        const wallAge = k ? k.wallAge : -1;
        impacts[seat]?.update(!!k && Number.isFinite(distance), wallPoint, wallFacing, age === Infinity ? 9 : wallAge, reduced.matches);
        if (k && age !== Infinity && wallAge >= 0 && wallAge < 0.7) wallShake = Math.max(wallShake, Math.exp(-wallAge * 6));
        if (k && age !== Infinity) {
          once('wall' + seat, Number.isFinite(distance) && wallAge >= 0, () => sfx('crash'));
          // 自分が吹き飛ばされたときは、画面そのものにひびを入れる
          once('screen' + seat, seat === mySeat && age > (buckshot ? 0.26 : 0.05), () => {
            crackOn(host, 1.4);
            flash('#b3261e', 0.55);
            sfx('crash');
          });
        }
      }
      if (k) {
        animal.root.visible = roster.some((p) => p.seat === seat) && !k.gone && (seat !== mySeat || age < 0.3);
        animal.root.position.set(0, k.up, -k.back);
        animal.root.rotation.x = k.tilt;
        animal.root.rotation.z = k.spin;
        animal.root.scale.set(1, 1, k.squash);
      } else {
        const hit = buckshot && liveHit && e.target === seat;
        const arc = hit ? fly : 0;
        animal.root.visible = roster.some((p) => p.seat === seat) && (seat !== mySeat || (buckshot && !dead && pullback > 0.06));
        animal.root.position.set(arc * 0.22, arc * 1.14, -arc * 1.28);
        animal.root.rotation.x = -arc * 0.93;
        animal.root.rotation.z = arc * (seat % 2 === 0 ? 0.52 : -0.52);
        animal.root.scale.set(1, 1, 1);
      }
      const acting = view?.turn;
      if (k) animal.root.rotation.y = 0;
      else if (acting != null && acting !== seat) {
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
        // 吹き飛んでいる間は手足をばたつかせ、壁ぎわに落ちてから力が抜ける
        out: !!k && k.wallAge > stick,
        reduced: reduced.matches,
      });
    }
    if (liveHit && !reduced.matches) once('blast', impactAge > 0, () => sfx('blast', e.out ? 1.2 : 1));
    if (buckshot && e?.kind === 'pulse' && !e.live && !reduced.matches) once('click', t > pulseHit, () => sfx('click'));
    const jolt = reduced.matches ? 0 : wallShake * 0.85;
    if (buckshot) {
      const shake = Math.max(liveHit && !reduced.matches && impactAge > 0 ? Math.exp(-impactAge * 5.0) : 0, jolt);
      const dx = shake * 0.19 * Math.sin(impactAge * 70),
        dy = shake * 0.12 * Math.sin(impactAge * 89);
      camera.position.set(dx, 1.46 + dy + pullback * 0.92, 2.92 + pullback * 2.55);
      camera.lookAt(dx, 0.64 + dy, -0.75);
      camera.rotateZ(shake * 0.052 * Math.sin(impactAge * 49));
    } else {
      const wobble = jolt * Math.sin(t * 80);
      // 自分を撃つ席へカメラを寄せ、壁に打ちつけられるまで追ってから戻す
      const focus =
        selfSeat != null && selfSeat !== mySeat && !reduced.matches
          ? T.MathUtils.smoothstep(t, 0.9, 1.6) * (1 - T.MathUtils.smoothstep(t, 3.2, 4.0))
          : 0;
      if (focus > 0) {
        const c = chairs[selfSeat!];
        const k = knocks.get(selfSeat!);
        const back = k ? k.back : 0;
        focusPoint.set(
          c.position.x - Math.sin(c.rotation.y) * back * 0.7,
          1.0,
          c.position.z - Math.cos(c.rotation.y) * back * 0.7,
        );
      }
      lookPoint.set(0, 0.39, -0.48).lerp(focusPoint, focus);
      camera.position.set(wobble * 0.12, 1.85 + wobble * 0.08, 3.5).lerp(lookPoint, focus * 0.42);
      camera.lookAt(lookPoint.x + wobble * 0.12, lookPoint.y, lookPoint.z);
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
      const k = knocks.get(p.seat);
      if (k) {
        // 壁ぎわに座り込んだ体の上に名札を移す
        const c = chairs[p.seat];
        anchor.x -= Math.sin(c.rotation.y) * k.back;
        anchor.z -= Math.cos(c.rotation.y) * k.back;
        anchor.y = Math.max(0.55, k.up + 1.3);
      }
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
        start +
          (next.showingAmmo
            ? ammoPreviewDuration
            : next.view?.event.out
              ? 4200
              : next.view?.event.kind === 'item'
                ? 3000
                : 2400),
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
