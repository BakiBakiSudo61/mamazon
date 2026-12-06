import { ammoPreviewDuration } from '../../../shared/pvpTables';
import { useEffect, useRef } from 'react';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameKey, GameView } from '../../../shared/pvpTables';
import type { TableSeat } from '../../../shared/pvpRoom';
import caseArt from '../../assets/casino-cards/case-battle.webp';
import diceArt from '../../assets/casino-cards/liars-dice.webp';
import pulseArt from '../../assets/casino-cards/buckshot.webp';
import { createItemStage } from './pvpItemStage';
import { createAnimal } from './pvpAnimals';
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
    props.position.set(-0.12, 0.16, 0.49);
    props.scale.setScalar(0.65);
  }
  furniture.traverse((obj) => {
    if (obj instanceof T.Mesh) {
      obj.receiveShadow = true;
      obj.castShadow = true;
    }
  });
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 45);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const anchor = new T.Vector3();
  let state: Props = { game, seats, roster: [], mySeat: -1, view: null, target: 0 };
  let frame = 0,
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
        acted: e?.actor === seat || e?.kind === 'open',
        hit: e?.target === seat && (e.kind === 'doubt' || (e.kind === 'pulse' && !!e.live)),
        winner: !!view?.winners.includes(seat),
        out: player?.life === 0,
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
      const hidden = p.seat === mySeat && pullback < 0.96;
      label.style.visibility = hidden ? 'hidden' : '';
      if (hidden) continue;
      anchor.copy(chairs[p.seat].position);
      anchor.y = p.seat === 2 ? 1.96 : 1.85;
      if (graves[p.seat]?.visible) anchor.y = 1.12;
      anchor.project(camera);
      label.style.left = Math.min(width - 42, Math.max(42, (anchor.x + 1) * width * 0.5)) + 'px';
      label.style.top = Math.max(5, (1 - anchor.y) * height * 0.5 - 17) + 'px';
    }
    host.dataset.ready = 'true';
    host.dataset.drawCalls = String(renderer.info.render.calls);
    host.dataset.triangles = String(renderer.info.render.triangles);
    if (!reduced.matches && now < until) frame = requestAnimationFrame(draw);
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
        if (next.view?.event.kind === 'item') itemExpiry = setTimeout(wake, 2000);
      }
      until = Math.max(
        start + (next.showingAmmo ? ammoPreviewDuration : next.view?.event.kind === 'item' ? 3200 : 2200),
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

export default function PvpStage({
  game,
  seats,
  roster,
  mySeat,
  target,
  view,
  showingAmmo,
  serverClockOffset,
}: Props) {
  const host = useRef<HTMLDivElement>(null),
    stage = useRef<ReturnType<typeof createStage> | null>(null);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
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
      role="img"
      aria-label={titles[game] + '。' + roster.map((p) => p.name + 'は' + seatAnimals[p.seat]).join('、')}
      style={{ backgroundImage: 'url("' + covers[game] + '")' }}
    >
      {roster.map((p) => (
        <span
          key={p.seat}
          aria-hidden="true"
          data-label-seat={p.seat}
          className={styles.nameplate}
          data-active={view?.stage === 'turn' && view.turn === p.seat}
        >
          <i />
          {p.seat === mySeat ? '自分' : p.name} <small>· {seatAnimals[p.seat]}</small>
        </span>
      ))}
    </div>
  );
}
