import * as T from 'three';
import type { TableSeat } from '../../../shared/pvpRoom';
import type { GameView } from '../../../shared/pvpTables';
import { mesh, metal, ring, seatAngle } from './pvpTabletop';
const rarityColors = { common: '#d3e1ed', rare: '#57cefc', epic: '#d193ff', legendary: '#ffc35b' };

export function crate(group: T.Group, trim: T.Material, dark: T.Material) {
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
  // Brass marquetry follows the inner lid as it opens.
  for (const x of [-0.4, 0, 0.4]) {
    const medallion = part(lid, 0.32, 0.009, 0.32, trim, x, -0.034, 0.76);
    medallion.rotation.y = Math.PI / 4;
    const inset = part(lid, 0.26, 0.01, 0.26, velvet, x, -0.042, 0.76);
    inset.rotation.y = Math.PI / 4;
  }
  for (const x of [-0.85, 0.85]) part(lid, 0.1, 0.21, 1.6, trim, x, 0.11, 0.76);
  for (const x of [-0.97, -0.75, 0.75, 0.97]) {
    for (const y of [0.28, 0.73]) mesh(group, new T.SphereGeometry(0.038, 8, 5), trim, x, y, 0.817);
    const strap = part(lid, 0.035, 0.012, 1.35, trim, x, 0.199, 0.76);
    strap.rotation.y = x < 0 ? 0.12 : -0.12;
  }
  const badge = mesh(group, new T.CylinderGeometry(0.2, 0.2, 0.045, 8), trim, 0, 0.56, 0.824);
  badge.rotation.x = Math.PI / 2;
  const lock = mesh(group, new T.CylinderGeometry(0.065, 0.065, 0.018, 12), dark, 0, 0.58, 0.855);
  lock.rotation.x = Math.PI / 2;
  part(group, 0.038, 0.075, 0.022, dark, 0, 0.525, 0.855);
  const gemMaterial = metal('#ffa634', 0.42, 0.17);
  gemMaterial.emissive.set('#a25716');
  const prize = new T.Group();
  group.add(prize);
  // The silhouette follows the publicly revealed item rather than a generic burst for every result.
  function model() {
    const root = new T.Group();
    prize.add(root);
    return root;
  }
  const gem = model();
  mesh(gem, new T.OctahedronGeometry(0.38), gemMaterial).scale.set(0.86, 1.22, 0.86);
  const key = model();
  mesh(key, new T.TorusGeometry(0.14, 0.045, 8, 20), trim, 0, 0.17);
  part(key, 0.075, 0.45, 0.07, trim, 0, -0.11, 0);
  part(key, 0.17, 0.08, 0.07, trim, 0.05, -0.28, 0);
  const coin = model();
  const disc = mesh(coin, new T.CylinderGeometry(0.29, 0.29, 0.07, 32), trim);
  disc.rotation.x = Math.PI / 2;
  mesh(coin, new T.TorusGeometry(0.24, 0.014, 5, 32), gemMaterial, 0, 0, 0.04);
  mesh(coin, new T.OctahedronGeometry(0.12), gemMaterial, 0, 0, 0.043).scale.z = 0.2;
  const die = model();
  mesh(die, new T.BoxGeometry(0.42, 0.42, 0.42), gemMaterial);
  for (const x of [-0.105, 0.105])
    for (const y of [-0.105, 0.105]) mesh(die, new T.CircleGeometry(0.042, 10), dark, x, y, 0.213);
  const chalice = model();
  mesh(chalice, new T.CylinderGeometry(0.07, 0.12, 0.28, 12), trim, 0, -0.11);
  mesh(chalice, new T.CylinderGeometry(0.26, 0.1, 0.28, 16), gemMaterial, 0, 0.13);
  ring(chalice, 0.25, 0.025, 0.27, trim);
  ring(chalice, 0.13, 0.029, -0.25, trim);
  const crown = model();
  mesh(crown, new T.CylinderGeometry(0.27, 0.23, 0.15, 12), trim, 0, -0.12);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    mesh(crown, new T.ConeGeometry(0.108, 0.25, 4), trim, 0.21 * Math.sin(a), 0.06, 0.21 * Math.cos(a));
  }
  mesh(crown, new T.OctahedronGeometry(0.11), gemMaterial, 0, -0.04, 0.24);
  const sparks = new T.Group();
  group.add(sparks);
  const sparkGeo = new T.OctahedronGeometry(0.032);
  for (let i = 0; i < 15; i++) mesh(sparks, sparkGeo, gemMaterial);
  group.rotation.y = -0.32;
  return (view: GameView | null, t: number, reduced: boolean, mySeat: number) => {
    const preview = !view;
    const opened = preview || view.event.kind === 'open' || view.stage === 'finished';
    const lift = opened ? (preview || reduced ? 1 : T.MathUtils.smoothstep(t, 0, 0.49)) : 0;
    lid.rotation.x = -2.68 * lift;
    const drop = view?.players.find((player) => player.seat === mySeat)?.drop;
    const name = drop?.name ?? '';
    const shape = name.includes('鍵')
      ? key
      : /チップ|硬貨|メダル|時計|印章/.test(name)
        ? coin
        : name.includes('ダイス')
          ? die
          : name.includes('杯')
            ? chalice
            : name.includes('冠')
              ? crown
              : gem;
    for (const piece of prize.children) piece.visible = piece === shape;
    prize.visible = opened;
    prize.position.set(0, 0.43 + lift * 0.93, 0.17);
    prize.rotation.set(0.09, 0.32 + (reduced ? 0 : Math.min(t, 1.28) * 0.36), -0.14);
    gemMaterial.color.set(drop ? rarityColors[drop.rarity] : '#ffbc52');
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
export function cups(group: T.Group, seats: number, trim: T.Material) {
  const hide = document.createElement('canvas');
  hide.width = 256;
  hide.height = 128;
  const ink = hide.getContext('2d')!;
  const leatherPixels = ink.createImageData(256, 128);
  let seed = 19832;
  for (let i = 0; i < leatherPixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const n = (seed / 4294967296 - 0.5) * 22;
    leatherPixels.data.set([95 + n, 52 + n * 0.8, 35 + n * 0.6, 255], i);
  }
  ink.putImageData(leatherPixels, 0, 0);
  ink.strokeStyle = '#b89363';
  ink.lineWidth = 1.6;
  ink.setLineDash([3, 3]);
  for (const y of [16, 19, 115]) {
    ink.beginPath();
    ink.moveTo(0, y);
    ink.lineTo(256, y);
    ink.stroke();
  }
  ink.beginPath();
  ink.moveTo(130, 0);
  ink.lineTo(130, 128);
  ink.stroke();
  const hideMap = new T.CanvasTexture(hide);
  hideMap.colorSpace = T.SRGBColorSpace;
  const leather = new T.MeshStandardMaterial({ map: hideMap, metalness: 0.05, roughness: 0.84 });
  leather.side = T.DoubleSide;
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
  const cameraRight = new T.Vector3(1, 0, 0);
  const locations = Array.from({ length: seats }, () => {
    const seat = new T.Group();
    seat.scale.setScalar(0.79);
    group.add(seat);
    const cup = new T.Group();
    cup.scale.setScalar(0.73);
    seat.add(cup);
    mesh(cup, cupGeo, leather);
    ring(cup, 0.627, 0.029, 0.08, trim);
    ring(cup, 0.48, 0.022, 0.79, trim);
    mesh(cup, new T.CylinderGeometry(0.44, 0.45, 0.035, 24), leather, 0, 0.87);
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
    const badge = mesh(cup, new T.CylinderGeometry(0.14, 0.14, 0.035, 8), trim, 0, 0.42, 0.55);
    badge.rotation.x = Math.PI / 2;
    const markings = new T.InstancedMesh(new T.BoxGeometry(0.048, 0.01, 0.014), trim, 24);
    const stamp = new T.Object3D();
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12;
      stamp.position.set(0.59 * Math.sin(a), 0.26, 0.59 * Math.cos(a));
      stamp.rotation.y = a;
      stamp.updateMatrix();
      markings.setMatrixAt(j, stamp.matrix);
    }
    cup.add(markings);
    return { seat, cup, dice };
  });
  return {
    texture: atlas.tex,
    update: (view: GameView | null, t: number, reduced: boolean, mySeat: number, roster: TableSeat[]) => {
      locations.forEach(({ seat, cup, dice }, i) => {
        const a = seatAngle(i, seats, mySeat);
        seat.position.set(Math.sin(a) * 1.65, 0.023, -Math.cos(a) * 1.65);
        seat.visible = roster.some((s) => s.seat === i);
        const player = view?.players.find((p) => p.seat === i);
        const visibleDice = player?.dice;
        const lift = visibleDice?.length ? 1 : 0;
        const progress = view?.event.kind === 'doubt' && !reduced ? T.MathUtils.smoothstep(t, 0, 0.42) : 1;
        // Sweep the lifted cup toward the near rail and set it on its side, outside the dice cluster.
        const sweep = lift * progress;
        cup.position.set(
          (Math.sin(a) < 0 ? 1 : -1) * 1.13 * sweep,
          (0.15 * Math.sin(progress * Math.PI) + 0.42) * sweep,
          0.58 * sweep,
        );
        cup.rotation.x = -1.54 * sweep;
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
            const settling =
              !reduced && view?.event.kind === 'roll' && t < 0.55 ? Math.sin((Math.PI * t) / 0.55) : 0;
            die.position.y = 0.147 + settling * (0.12 + j * 0.025);
            die.rotation.set(...sides[face - 1]);
            die.rotateOnWorldAxis(cameraRight, 0.18 + settling * (j + 1) * 0.47);
            die.material = view?.event.kind === 'doubt' && face === view.bid?.face ? glow : atlas.material;
          }
        });
      });
    },
    glow,
  };
}

export function pulseMachine(parent: T.Group, brass: T.Material, dark: T.Material) {
  const body = metal('#29352f', 0.55, 0.4),
    enamel = metal('#c8bb95', 0.16, 0.45);
  const rotor = new T.Group();
  parent.add(rotor);
  mesh(parent, new T.CylinderGeometry(0.8, 0.89, 0.12, 12), dark, 0, 0.075);
  ring(parent, 0.72, 0.035, 0.155, brass);
  mesh(rotor, new T.CylinderGeometry(0.52, 0.59, 0.17, 24), body, 0, 0.23);
  const core = metal('#aa6340', 0.25, 0.31);
  core.emissive.set('#a44526');
  const drum = mesh(rotor, new T.CylinderGeometry(0.2, 0.2, 0.82, 24), core, 0, 0.54, 0.06);
  drum.rotation.x = Math.PI / 2;
  for (const z of [-0.39, -0.26, -0.13, 0, 0.13, 0.26, 0.39]) {
    mesh(rotor, new T.TorusGeometry(0.224, 0.033, 8, 32), brass, 0, 0.54, z);
  }
  for (const z of [-0.44, 0.46]) {
    const collar = mesh(rotor, new T.CylinderGeometry(0.28, 0.3, 0.11, 12), enamel, 0, 0.54, z);
    collar.rotation.x = Math.PI / 2;
    mesh(rotor, new T.BoxGeometry(0.1, 0.35, 0.12), body, 0, 0.32, z);
  }
  const lens = mesh(rotor, new T.SphereGeometry(0.2, 18, 10), core, 0, 0.54, 0.54);
  lens.scale.z = 0.42;
  const dial = mesh(rotor, new T.CylinderGeometry(0.191, 0.191, 0.024, 24), dark, 0, 0.54, -0.513);
  dial.rotation.x = Math.PI / 2;
  mesh(rotor, new T.TorusGeometry(0.18, 0.014, 6, 32), brass, 0, 0.54, -0.534);
  const dialMarks = new T.InstancedMesh(new T.BoxGeometry(0.009, 0.033, 0.008), enamel, 11);
  const dialStamp = new T.Object3D();
  for (let i = 0; i < 11; i++) {
    const theta = (i - 5) * 0.28;
    dialStamp.position.set(0.139 * Math.sin(theta), 0.54 + 0.139 * Math.cos(theta), -0.536);
    dialStamp.rotation.z = -theta;
    dialStamp.updateMatrix();
    dialMarks.setMatrixAt(i, dialStamp.matrix);
  }
  rotor.add(dialMarks);
  const pointer = mesh(rotor, new T.BoxGeometry(0.018, 0.13, 0.014), core, 0, 0.55, -0.55);
  for (const x of [-0.23, 0.23]) {
    const guard = mesh(rotor, new T.CylinderGeometry(0.021, 0.021, 0.88, 8), brass, x, 0.59, 0.02);
    guard.rotation.x = Math.PI / 2;
  }
  // The two separate rows on the fixed plinth show only the public remaining counts.
  const live = metal('#c55238', 0.14, 0.38),
    blank = metal('#68b4cf', 0.15, 0.38);
  live.emissive.set('#bf3826');
  blank.emissive.set('#34799c');
  const panel = mesh(parent, new T.BoxGeometry(1.26, 0.1, 0.42), body, 0, 0.13, 0.97);
  panel.rotation.x = 0.14;
  const sockets = new T.InstancedMesh(new T.CylinderGeometry(0.055, 0.055, 0.018, 12), dark, 16);
  const stamp = new T.Object3D();
  parent.add(sockets);
  const signals = Array.from({ length: 16 }, (_, i) => {
    const x = ((i % 8) - 3.5) * 0.139,
      z = 0.87 + Math.floor(i / 8) * 0.16;
    stamp.position.set(x, 0.195, z);
    stamp.updateMatrix();
    sockets.setMatrixAt(i, stamp.matrix);
    const lamp = mesh(parent, new T.SphereGeometry(0.036, 8, 5), i < 8 ? live : blank, x, 0.208, z);
    lamp.scale.y = 0.48;
    return lamp;
  });
  const arcMat = new T.MeshBasicMaterial({ color: '#ffd39a', transparent: true, depthWrite: false });
  const arc = mesh(rotor, new T.CylinderGeometry(0.018, 0.058, 1, 8), arcMat, 0, 0.54);
  arc.rotation.x = Math.PI / 2;
  const token = mesh(parent, new T.OctahedronGeometry(0.095), brass);
  return (
    view: GameView | null,
    t: number,
    reduced: boolean,
    target: number,
    seats: number,
    viewer: number,
    dt: number,
  ) => {
    const pulse = view?.event.kind === 'pulse',
      vent = view?.event.item === 'vent';
    const dest = pulse && t < 0.8 ? (view.event.target ?? target) : target;
    const angle = Math.PI - seatAngle(Math.max(0, dest), seats, viewer);
    const delta = Math.atan2(Math.sin(angle - rotor.rotation.y), Math.cos(angle - rotor.rotation.y));
    rotor.rotation.y += reduced ? delta : delta * Math.min(1, dt * 15);
    const impact = pulse && !reduced && t > 0.12 && t < 0.65;
    const wave = impact ? Math.sin((Math.PI * (t - 0.12)) / 0.53) : 0;
    pointer.rotation.z = -0.68 + wave * 1.4;
    arc.visible = impact && !!view.event.live;
    arc.scale.y = 1.8 * wave;
    arc.position.z = 0.57 + 0.9 * wave;
    arcMat.opacity = wave;
    core.emissive.set(pulse && view.event.live ? '#ff693e' : '#b77d3e');
    core.emissiveIntensity = 0.5 + wave * 2.5;
    signals.forEach((lamp, i) => {
      lamp.visible = i < 8 ? i < (view?.charges?.live ?? 0) : i - 8 < (view?.charges?.blank ?? 0);
    });
    token.visible = Boolean(view && (pulse || vent) && !reduced && t < 0.95);
    token.position.set(0.35 + t * 0.9, 0.4 + Math.sin(t * Math.PI) * 0.6, 0.3 + t * 0.23);
    token.rotation.z = t * 7;
  };
}
