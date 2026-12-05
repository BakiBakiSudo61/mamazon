import { useEffect, useRef } from 'react';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameKey, GameView } from '../../../shared/pvpTables';
import caseArt from '../../assets/casino-cards/case-battle.webp';
import diceArt from '../../assets/casino-cards/liars-dice.webp';
import pulseArt from '../../assets/casino-cards/buckshot.webp';
import styles from './PvpStage.module.css';

interface Props {
  game: GameKey;
  view: GameView | null;
  seats: number;
  mySeat: number;
  target: number;
}

const palette = {
  'case-battle': { felt: '#42301f', accent: '#ffc16c', cover: caseArt },
  'liars-dice': { felt: '#493449', accent: '#e0abef', cover: diceArt },
  buckshot: { felt: '#173c43', accent: '#55eadc', cover: pulseArt },
};
const rarityColors = { common: '#d3e1ed', rare: '#57cefc', epic: '#d193ff', legendary: '#ffc35b' };

function mesh(parent: T.Object3D, shape: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(shape, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function metal(color: string, metalness = 0.55, roughness = 0.34) {
  return new T.MeshStandardMaterial({ color, metalness, roughness });
}

function ring(parent: T.Object3D, r: number, t: number, y: number, m: T.Material) {
  const rim = mesh(parent, new T.TorusGeometry(r, t, 6, 64), m, 0, y);
  rim.rotation.x = Math.PI / 2;
  return rim;
}

function crate(group: T.Group, trim: T.Material, dark: T.Material) {
  const velvet = metal('#541b25', 0.03, 0.87);
  const wood = metal('#412619', 0.22, 0.48);
  const part = (
    p: T.Object3D,
    w: number,
    h: number,
    d: number,
    m: T.Material,
    x: number,
    y: number,
    z: number,
  ) => mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z);
  part(group, 2.36, 0.18, 1.58, dark, 0, 0.12, 0);
  for (const sign of [-1, 1]) {
    part(group, 2.36, 0.67, 0.1, wood, 0, 0.48, sign * 0.75);
    part(group, 0.1, 0.66, 1.45, wood, sign * 1.13, 0.48, 0);
    part(group, 2.4, 0.065, 0.12, trim, 0, 0.82, sign * 0.75);
    part(group, 0.12, 0.065, 1.55, trim, sign * 1.13, 0.82, 0);
    for (const z of [-0.76, 0.76]) part(group, 0.15, 0.67, 0.12, trim, sign * 1.11, 0.46, z);
    part(group, 0.19, 0.21, 0.12, trim, sign * 0.58, 0.69, 0.83);
  }
  part(group, 2.15, 0.08, 1.4, velvet, 0, 0.34, 0);
  const lid = new T.Group();
  lid.position.set(0, 0.84, -0.76);
  group.add(lid);
  part(lid, 2.36, 0.18, 1.56, wood, 0, 0.1, 0.76);
  part(lid, 2.14, 0.03, 1.34, velvet, 0, -0.012, 0.76);
  for (const x of [-0.85, 0.85]) part(lid, 0.1, 0.21, 1.6, trim, x, 0.11, 0.76);
  const gemMaterial = metal('#ffa634', 0.42, 0.17);
  gemMaterial.emissive.set('#a25716');
  const jewel = mesh(group, new T.OctahedronGeometry(0.53), gemMaterial, 0, 1, 0);
  jewel.scale.set(0.84, 1.23, 0.84);
  const sparks = new T.Group();
  group.add(sparks);
  const sparkGeo = new T.OctahedronGeometry(0.032);
  for (let i = 0; i < 15; i++) mesh(sparks, sparkGeo, gemMaterial);
  group.rotation.y = -0.32;
  return (view: GameView | null, t: number, reduced: boolean) => {
    const preview = !view;
    const opened = preview || view.event.kind === 'open' || view.stage === 'finished';
    const lift = opened ? (preview || reduced ? 1 : T.MathUtils.smoothstep(t, 0, 0.49)) : 0;
    lid.rotation.x = -1.74 * lift;
    jewel.visible = opened;
    jewel.position.y = 0.44 + lift * 0.9;
    jewel.rotation.y = 0.6 + (reduced ? 0 : Math.min(t, 1.25) * 1.8);
    const drops = view?.players.flatMap((p) => (p.drop ? [p.drop] : [])) ?? [];
    const best = drops.reduce<(typeof drops)[number] | undefined>(
      (a, b) => (a && a.value > b.value ? a : b),
      undefined,
    );
    gemMaterial.color.set(best ? rarityColors[best.rarity] : '#ffb43d');
    gemMaterial.emissive.copy(gemMaterial.color).multiplyScalar(0.27);
    sparks.visible = opened && !preview && !reduced && t < 1.4;
    if (sparks.visible)
      sparks.children.forEach((spark, i) => {
        const age = Math.max(0, t - 0.15);
        const a = i * 2.4;
        const r = age * (0.58 + (i % 3) * 0.24);
        spark.position.set(
          Math.sin(a) * r,
          0.8 + age * (2.4 + (i % 4) * 0.24) - age * age * 1.1,
          Math.cos(a) * r,
        );
        spark.scale.setScalar(Math.max(0, 1 - age / 1.3));
      });
  };
}

// A single atlas keeps each die in one draw call. Face order follows Three's BoxGeometry.
function diceMeshMaterial() {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const patterns = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
  patterns.forEach((indices, i) => {
    const x = i * 64;
    ctx.fillStyle = '#faead1';
    ctx.fillRect(x, 0, 64, 64);
    ctx.strokeStyle = '#c6aa85';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1, 1, 62, 62);
    ctx.fillStyle = i === 0 ? '#bc3b34' : '#28212c';
    for (const n of indices) {
      ctx.beginPath();
      ctx.arc(
        x + 17 + (n % 3) * 15,
        17 + Math.floor(n / 3) * 15,
        indices.length === 1 ? 7.3 : 5.4,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  });
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({ map: tex, roughness: 0.5 });
  const geometry = new T.BoxGeometry(0.26, 0.26, 0.26);
  const uv = geometry.getAttribute('uv');
  [3, 4, 1, 6, 2, 5].forEach((face, i) => {
    for (let j = 0; j < 4; j++) uv.setX(i * 4 + j, (face - 1 + 0.016 + uv.getX(i * 4 + j) * 0.968) / 6);
  });
  return { material, geometry, tex };
}
const sides: [number, number, number][] = [
  [0, 0, 0],
  [-Math.PI / 2, 0, 0],
  [0, 0, Math.PI / 2],
  [0, 0, -Math.PI / 2],
  [Math.PI / 2, 0, 0],
  [Math.PI, 0, 0],
];
function cups(group: T.Group, seats: number, trim: T.Material) {
  const cupMat = metal('#59374f', 0.24, 0.58);
  cupMat.side = T.DoubleSide;
  const cupGeo = new T.LatheGeometry(
    [
      [0.62, 0.04],
      [0.65, 0.09],
      [0.61, 0.21],
      [0.52, 0.79],
      [0.46, 0.87],
      [0.04, 0.87],
      [0.04, 0.83],
      [0.45, 0.81],
      [0.55, 0.18],
      [0.59, 0.04],
    ].map(([x, y]) => new T.Vector2(x, y)),
    32,
  );
  const atlas = diceMeshMaterial();
  const glow = atlas.material.clone();
  glow.emissive.set('#cc8408');
  glow.emissiveIntensity = 0.52;
  const locations = Array.from({ length: seats }, (_, i) => {
    const a = (2 * Math.PI * i) / seats + (seats === 2 ? Math.PI / 2 : 0.55);
    const seat = new T.Group();
    seat.position.set(Math.sin(a) * 1.47, 0, Math.cos(a) * 1.19);
    group.add(seat);
    const cup = new T.Group();
    seat.add(cup);
    mesh(cup, cupGeo, cupMat);
    ring(cup, 0.627, 0.029, 0.08, trim);
    ring(cup, 0.48, 0.022, 0.79, trim);
    mesh(cup, new T.CylinderGeometry(0.44, 0.45, 0.035, 24), cupMat, 0, 0.87);
    const dice = Array.from({ length: 5 }, (_, j) => {
      const angle = j * 2.4;
      return mesh(
        seat,
        atlas.geometry,
        atlas.material,
        0.32 * Math.cos(angle),
        0.147,
        0.32 * Math.sin(angle),
      );
    });
    return { cup, dice };
  });
  return {
    texture: atlas.tex,
    update: (view: GameView | null, t: number, reduced: boolean, mySeat: number) => {
      locations.forEach(({ cup, dice }, i) => {
        const player = view?.players.find((p) => p.seat === i);
        const visibleDice = player?.dice;
        const lift = visibleDice?.length ? 1 : 0;
        const progress = view?.event.kind === 'doubt' && !reduced ? T.MathUtils.smoothstep(t, 0, 0.42) : 1;
        cup.position.set(0, lift * 0.9 * progress, -lift * 0.39 * progress);
        cup.rotation.x = -lift * 0.34;
        cup.rotation.z =
          !reduced && view?.event.kind === 'roll' && t < 0.6
            ? Math.sin(t * 40) * (0.6 - t) * 0.23
            : i === mySeat
              ? 0.06
              : 0;
        cup.visible = !player || player.diceCount > 0 || !!visibleDice?.length;
        dice.forEach((die, j) => {
          const face = visibleDice?.[j];
          die.visible = !!face;
          if (face) {
            die.rotation.set(...sides[face - 1]);
            die.material = view?.event.kind === 'doubt' && face === view.bid?.face ? glow : atlas.material;
          }
        });
      });
    },
    glow,
  };
}

function beacon(group: T.Group, trim: T.Material, dark: T.Material) {
  const teal = metal('#40e5da', 0.36, 0.18);
  teal.emissive.set('#11938b');
  mesh(group, new T.CylinderGeometry(1.12, 1.24, 0.2, 32), dark, 0, 0.14);
  ring(group, 1.1, 0.045, 0.26, trim);
  const rotor = new T.Group();
  group.add(rotor);
  const curve = new T.Shape();
  curve.moveTo(0.66, 0.26);
  curve.bezierCurveTo(1.18, 0.36, 1.01, 1.19, 0.54, 1.72);
  curve.bezierCurveTo(0.74, 1.05, 0.78, 0.64, 0.46, 0.45);
  curve.lineTo(0.66, 0.26);
  const finGeometry = new T.ExtrudeGeometry(curve, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.045,
    bevelSegments: 2,
    steps: 1,
    curveSegments: 12,
  });
  for (let i = 0; i < 3; i++) {
    const fin = mesh(rotor, finGeometry, dark);
    fin.rotation.y = (i * 2 * Math.PI) / 3;
  }
  const crystal = mesh(group, new T.OctahedronGeometry(0.47), teal, 0, 0.98);
  crystal.scale.set(0.79, 1.46, 0.79);
  const pointer = mesh(rotor, new T.ConeGeometry(0.13, 0.36, 3), teal, 0, 0.36, 1.06);
  pointer.rotation.x = Math.PI / 2;
  const trace = mesh(rotor, new T.ConeGeometry(0.1, 1.38, 5), teal, 0, 0.38, 1.65);
  trace.rotation.x = Math.PI / 2;
  const tokenMaterial = metal('#489cd5', 0.45, 0.3);
  const token = mesh(group, new T.CylinderGeometry(0.1, 0.1, 0.27, 10), tokenMaterial);
  return (view: GameView | null, t: number, reduced: boolean, target: number, seats: number, dt: number) => {
    const pulse = view?.event.kind === 'pulse';
    const vent = view?.event.item === 'vent';
    const dest = pulse && t < 0.85 ? (view?.event.target ?? target) : target;
    const angle = (2 * Math.PI * Math.max(0, dest)) / seats;
    const delta = Math.atan2(Math.sin(angle - rotor.rotation.y), Math.cos(angle - rotor.rotation.y));
    rotor.rotation.y += reduced ? delta : delta * Math.min(1, dt * 14);
    crystal.rotation.y = 0.5 + rotor.rotation.y * 0.7;
    const impact = pulse && t > 0.12 && t < 0.67 && !reduced;
    trace.visible = impact;
    trace.scale.setScalar(impact ? Math.sin((Math.PI * (t - 0.12)) / 0.55) : 0);
    teal.emissive.set(view?.event.live && pulse ? '#e67747' : '#11938b');
    teal.emissiveIntensity = impact ? 1.5 : 0.76;
    token.visible = !!view && (pulse || vent) && !reduced && t < 1;
    tokenMaterial.color.set(view?.event.live ? '#fb664c' : '#489cd5');
    token.position.set(1.1 + t * 1.2, 0.35 + Math.sin(t * Math.PI) * 0.9, 0.36);
    token.rotation.z = t * 7;
  };
}

interface Stage {
  sync: (props: Props) => void;
  dispose: () => void;
}

function createStage(host: HTMLDivElement, canvas: HTMLCanvasElement, game: GameKey, seats: number): Stage {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  const scene = new T.Scene();
  const colors = palette[game];
  const environment = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const ibl = pmrem.fromScene(environment, 0.05, 0.1, 100, { size: 64 });
  scene.environment = ibl.texture;
  scene.environmentIntensity = 0.72;
  environment.dispose();
  pmrem.dispose();
  const camera = new T.OrthographicCamera(-4, 4, 3, -3, 0.1, 35);
  const table = new T.Group();
  scene.add(table);
  const trim = metal('#aa8451', 0.8, 0.27);
  const dark = metal('#182322', 0.76, 0.25);
  const felt = metal(colors.felt, 0.06, 0.92);
  mesh(table, new T.CylinderGeometry(3.18, 3.05, 0.22, 72), dark, 0, -0.14);
  mesh(table, new T.CylinderGeometry(3.12, 3.12, 0.055, 72), felt, 0, -0.009);
  ring(table, 3.12, 0.035, 0.021, trim);
  ring(table, 2.75, 0.012, 0.029, trim);
  const tickGeometry = new T.BoxGeometry(0.025, 0.015, 0.12);
  for (let i = 0; i < 32; i++) {
    const angle = (i * Math.PI) / 16;
    const tick = mesh(table, tickGeometry, trim, Math.sin(angle) * 2.89, 0.033, Math.cos(angle) * 2.89);
    tick.rotation.y = angle;
  }
  const pinGeo = new T.CylinderGeometry(0.093, 0.11, 0.052, 16);
  const pins = Array.from({ length: seats }, (_, i) => {
    const a = (2 * Math.PI * i) / seats + (game === 'liars-dice' ? (seats === 2 ? Math.PI / 2 : 0.55) : 0);
    const material = metal(colors.accent, 0.35, 0.32);
    material.emissive.set(colors.accent);
    return mesh(table, pinGeo, material, Math.sin(a) * 2.58, 0.049, Math.cos(a) * 2.58);
  });
  const hero = new T.Group();
  hero.position.y = 0.04;
  scene.add(hero);
  const chest = game === 'case-battle' ? crate(hero, trim, dark) : null;
  const dice = game === 'liars-dice' ? cups(hero, seats, trim) : null;
  const emitter = game === 'buckshot' ? beacon(hero, trim, dark) : null;
  const key = new T.DirectionalLight('#ffe4bb', 2.2);
  key.position.set(-3, 6, 4);
  scene.add(key);
  const rim = new T.DirectionalLight(colors.accent, 2.4);
  rim.position.set(3, 3, -5);
  scene.add(rim);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0,
    height = 0;
  let state: Props = { game, seats, mySeat: -1, target: 0, view: null };
  let frame = 0,
    lastFrame = performance.now(),
    start = lastFrame,
    wakeUntil = start + 1600,
    onscreen = true;
  let disposed = false;
  function draw(now: number) {
    frame = 0;
    if (disposed || !onscreen || document.hidden || renderer.getContext().isContextLost()) return;
    const t = Math.max(0, (now - start) / 1000);
    const dt = Math.min(0.15, (now - lastFrame) / 1000);
    lastFrame = now;
    chest?.(state.view, t, reduced.matches);
    dice?.update(state.view, t, reduced.matches, state.mySeat);
    emitter?.(state.view, t, reduced.matches, state.target, seats, dt);
    pins.forEach((p, i) => {
      const selected = state.view?.turn === i || state.view?.winners.includes(i);
      (p.material as T.MeshStandardMaterial).emissiveIntensity = selected ? 0.86 : 0.08;
    });
    const kick =
      state.view?.event.kind === 'pulse' && state.view.event.live && !reduced.matches && t > 0.12 && t < 0.38
        ? 0.034 * Math.sin((t - 0.12) * 80) * (1 - (t - 0.12) / 0.26)
        : 0;
    renderer.toneMappingExposure = kick ? 0.9 : 1.13;
    camera.position.set(kick, 5.2, 6.7);
    camera.lookAt(0, 0.36, 0);
    renderer.render(scene, camera);
    host.dataset.ready = 'true';
    if (!reduced.matches && now < wakeUntil) frame = requestAnimationFrame(draw);
  }
  function wake() {
    if (!disposed && !frame) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const w = Math.max(1, Math.round(host.clientWidth)),
      h = Math.max(1, Math.round(host.clientHeight));
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      const aspect = w / h,
        vertical = Math.max(2.5, 3.34 / aspect);
      camera.left = -vertical * aspect;
      camera.right = vertical * aspect;
      camera.top = vertical;
      camera.bottom = -vertical;
      camera.updateProjectionMatrix();
    }
    wake();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();
  const visibility = new IntersectionObserver((entries) => {
    onscreen = entries[0].isIntersecting;
    wake();
  });
  visibility.observe(host);
  document.addEventListener('visibilitychange', wake);
  reduced.addEventListener('change', wake);
  function lost(event: Event) {
    event.preventDefault();
    host.dataset.ready = 'false';
  }
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', wake);
  return {
    sync(next) {
      if (
        next.view?.event.id !== state.view?.event.id ||
        next.view?.event.kind !== state.view?.event.kind ||
        next.view?.round !== state.view?.round
      )
        start = performance.now();
      const targetMoved = next.target !== state.target;
      state = next;
      wakeUntil = Math.max(start + 1700, targetMoved ? performance.now() + 900 : 0);
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
      document.removeEventListener('visibilitychange', wake);
      reduced.removeEventListener('change', wake);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', wake);
      const geometries = new Set<T.BufferGeometry>(),
        materials = new Set<T.Material>();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          geometries.add(o.geometry);
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
        }
      });
      if (dice) {
        materials.add(dice.glow);
        dice.texture.dispose();
      }
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      ibl.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      host.dataset.ready = 'false';
    },
  };
}

export default function PvpStage({ game, seats, mySeat, target, view }: Props) {
  const host = useRef<HTMLDivElement>(null),
    stage = useRef<Stage | null>(null);
  const count = Math.max(2, Math.min(4, seats));
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    // A fresh canvas also supports StrictMode remounts after intentional context disposal.
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    node.append(canvas);
    try {
      stage.current = createStage(node, canvas, game, count);
    } catch {
      node.dataset.ready = 'false';
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
      canvas.remove();
    };
  }, [game, count]);
  useEffect(() => {
    stage.current?.sync({ game, seats, mySeat, target, view });
  }, [game, seats, mySeat, target, view]);
  return (
    <div
      ref={host}
      className={styles.stage}
      data-game={game}
      role="img"
      aria-label={
        {
          'case-battle': 'ケース開封卓',
          'liars-dice': 'ダイスカップの並ぶ円卓',
          buckshot: 'パルス装置の対戦卓',
        }[game]
      }
      style={{ backgroundImage: `url("${palette[game].cover}")` }}
    />
  );
}
