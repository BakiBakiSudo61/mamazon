import { ammoPreviewDuration, caseItemNames } from '../../../shared/pvpTables';
import * as T from 'three';
import { createShotFx } from './pvpShotFx';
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
  const copper = metal('#c67448', 0.72, 0.31);
  const pearl = metal('#f5e3ce', 0.27, 0.18);
  const pearlKey = key.clone();
  prize.add(pearlKey);
  mesh(pearlKey, new T.SphereGeometry(0.115, 16, 12), pearl, 0, 0.17, 0.02);
  key.traverse((o) => {
    if (o instanceof T.Mesh) o.material = copper;
  });

  const watch = model();
  mesh(watch, new T.TorusGeometry(0.234, 0.035, 8, 32), trim);
  mesh(watch, new T.CircleGeometry(0.226, 32), pearl);
  mesh(watch, new T.TorusGeometry(0.064, 0.015, 7, 18), trim, 0, 0.305);
  part(watch, 0.025, 0.16, 0.012, dark, 0.008, 0.063, 0.02).rotation.z = -0.24;
  part(watch, 0.022, 0.104, 0.012, dark, -0.039, 0.017, 0.027).rotation.z = 1.12;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    part(watch, 0.012, 0.032, 0.01, trim, 0.193 * Math.sin(a), 0.193 * Math.cos(a), 0.009).rotation.z = -a;
  }
  const chip = model();
  const silver = metal('#aebbc4', 0.72, 0.27);
  const disk = mesh(chip, new T.CylinderGeometry(0.25, 0.25, 0.065, 32), silver);
  disk.rotation.x = Math.PI / 2;
  mesh(chip, new T.TorusGeometry(0.16, 0.017, 6, 28), dark, 0, 0, 0.04);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    part(chip, 0.04, 0.045, 0.015, dark, 0.216 * Math.sin(a), 0.216 * Math.cos(a), 0.035).rotation.z = -a;
  }
  const medal = model();
  for (const sign of [-1, 1])
    part(medal, 0.105, 0.24, 0.035, velvet, sign * 0.054, 0.19, 0).rotation.z = sign * -0.26;
  const medallion = mesh(medal, new T.CylinderGeometry(0.188, 0.188, 0.057, 32), copper, 0, -0.082);
  medallion.rotation.x = Math.PI / 2;
  mesh(medal, new T.TorusGeometry(0.144, 0.015, 6, 28), trim, 0, -0.082, 0.031);
  const seal = model();
  mesh(seal, new T.CylinderGeometry(0.19, 0.23, 0.1, 8), trim, 0, -0.19);
  mesh(
    seal,
    new T.LatheGeometry(
      [
        [0.12, -0.14],
        [0.065, -0.02],
        [0.1, 0.1],
        [0.14, 0.15],
        [0.1, 0.22],
        [0.01, 0.25],
      ].map(([x, y]) => new T.Vector2(x, y)),
      16,
    ),
    wood,
  );
  ring(seal, 0.1, 0.018, 0.1, trim);
  const pendant = model();
  mesh(pendant, new T.TorusGeometry(0.067, 0.018, 7, 20), trim, 0, 0.26);
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5,
      radius = i % 2 ? 0.12 : 0.27;
    const x = radius * Math.cos(a),
      y = radius * Math.sin(a);
    if (i === 0) star.moveTo(x, y);
    else star.lineTo(x, y);
  }
  star.closePath();
  mesh(
    pendant,
    new T.ExtrudeGeometry(star, { depth: 0.035, bevelThickness: 0.015, bevelSize: 0.01, bevelSegments: 1 }),
    trim,
  );
  mesh(pendant, new T.OctahedronGeometry(0.097), gemMaterial, 0, 0, 0.062);
  const pieces = [...caseItemNames.street, ...caseItemNames.vault, ...caseItemNames.crown];
  const models = [key, chip, die, watch, coin, pearlKey, chalice, pendant, medal, seal, crown, gem];
  const riches = new Map(pieces.map((name, i) => [name, models[i]]));
  const itemColors = new Map([
    [die, '#45ce98'],
    [crown, '#e23d57'],
    [chalice, '#ab73d7'],
    [gem, '#b8edff'],
  ]);
  const sparkMaterial = metal('#f2b65c', 0.25, 0.25);
  const sparks = new T.Group();
  group.add(sparks);
  const sparkGeo = new T.OctahedronGeometry(0.032);
  for (let i = 0; i < 15; i++) mesh(sparks, sparkGeo, sparkMaterial);
  // レア度の光。箱の中が先に光り（溜め）、ふたが開くと光の柱が立ち（見せ場）、細くなって消える（余韻）
  const glowMaterial = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  });
  const innerGlow = new T.Mesh(new T.PlaneGeometry(2, 1.3), glowMaterial);
  innerGlow.rotation.x = -Math.PI / 2;
  innerGlow.position.set(0, 0.4, 0);
  group.add(innerGlow);
  const pillarMaterial = glowMaterial.clone();
  pillarMaterial.side = T.DoubleSide;
  const pillarGeo = new T.CylinderGeometry(0.55, 0.85, 1, 24, 1, true);
  pillarGeo.translate(0, 0.5, 0);
  const pillar = new T.Mesh(pillarGeo, pillarMaterial);
  pillar.position.set(0, 0.4, 0);
  group.add(pillar);
  const chestLight = new T.PointLight('#ffc35b', 0, 6, 2);
  chestLight.position.set(0, 1.4, 0.3);
  group.add(chestLight);
  const glowStrength = { common: 0.18, rare: 0.45, epic: 0.7, legendary: 1 };
  group.rotation.y = -0.32;
  return (view: GameView | null, t: number, reduced: boolean, mySeat: number) => {
    const preview = !view;
    const opened = preview || view.event.kind === 'open' || view.stage === 'finished';
    const lift = opened ? (preview || reduced ? 1 : T.MathUtils.smoothstep(t, 0, 0.49)) : 0;
    lid.rotation.x = -2.68 * lift;
    const drop = view?.players.find((player) => player.seat === mySeat)?.drop;
    const name = drop?.name ?? '';
    const shape = riches.get(name) ?? gem;
    for (const piece of prize.children) piece.visible = piece === shape;
    prize.visible = opened;
    prize.position.set(0, 0.43 + lift * 0.93, 0.17);
    prize.rotation.set(0.09, 0.32 + (reduced ? 0 : Math.min(t, 1.28) * 0.36), -0.14);
    gemMaterial.color.set(itemColors.get(shape) ?? '#ffbc52');
    sparkMaterial.color.set(drop ? rarityColors[drop.rarity] : '#ffbc52');
    sparkMaterial.emissive.copy(sparkMaterial.color).multiplyScalar(0.55);
    gemMaterial.emissive.copy(gemMaterial.color).multiplyScalar(0.27);
    const power = drop && !preview && view?.event.kind === 'open' ? glowStrength[drop.rarity] : 0;
    const tint = drop ? rarityColors[drop.rarity] : '#ffbc52';
    glowMaterial.color.set(tint);
    pillarMaterial.color.set(tint);
    chestLight.color.set(tint);
    const time = reduced ? 0.7 : t;
    const build = T.MathUtils.smoothstep(time, 0, 0.45);
    const fade = 1 - T.MathUtils.smoothstep(time, 1.6, 2.6);
    innerGlow.visible = power > 0 && time < 2.6;
    glowMaterial.opacity = power * build * fade * 0.85;
    // 光の柱はレア以上だけ。レジェンドほど高く太い
    const rise = T.MathUtils.smoothstep(time, 0.35, 0.75);
    pillar.visible = power >= 0.45 && rise > 0 && time < 2.6;
    pillar.scale.set(0.6 + power * 0.5 - (1 - fade) * 0.4, 0.2 + rise * (1.6 + power * 3), 0.6 + power * 0.5 - (1 - fade) * 0.4);
    pillar.rotation.y = reduced ? 0 : time * 0.8;
    pillarMaterial.opacity = power * rise * fade * 0.3;
    chestLight.intensity = reduced ? 0 : power >= 0.7 ? 14 * power * build * fade * (0.85 + 0.15 * Math.sin(time * 18)) : 0;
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
        const radius = i === mySeat ? 1.12 : 1.65;
        seat.position.set(Math.sin(a) * radius, 0.023, -Math.cos(a) * radius);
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

/** ショットガンの模型。前方は +Z、銃口の閃光は flash */
function buildShotgun(parent: T.Group) {
  const gun = new T.Group();
  parent.add(gun);
  const walnut = metal('#784329', 0.07, 0.54),
    steel = metal('#39404a', 0.74, 0.31);
  // Sculpted exterior of the arcade prop. Its local forward axis is +Z.
  const stock = new T.Shape();
  stock.moveTo(-0.85, -0.17);
  stock.lineTo(-0.85, 0.06);
  stock.lineTo(-0.45, 0.1);
  stock.quadraticCurveTo(-0.34, 0.09, -0.16, 0.06);
  stock.lineTo(-0.14, -0.055);
  stock.lineTo(-0.35, -0.035);
  stock.lineTo(-0.57, -0.16);
  stock.closePath();
  const stockMesh = mesh(
    gun,
    new T.ExtrudeGeometry(stock, { depth: 0.09, bevelThickness: 0.024, bevelSize: 0.018, bevelSegments: 2 }),
    walnut,
  );
  stockMesh.rotation.y = -Math.PI / 2;
  stockMesh.position.x = 0.045;
  mesh(gun, new T.BoxGeometry(0.14, 0.17, 0.43), steel, 0, 0.055, -0.035);
  const tube = mesh(gun, new T.CylinderGeometry(0.052, 0.063, 1.02, 20), steel, 0, 0.108, 0.64);
  tube.rotation.x = Math.PI / 2;
  const grip = mesh(gun, new T.CapsuleGeometry(0.087, 0.37, 4, 12), walnut, 0, 0.015, 0.43);
  grip.rotation.x = Math.PI / 2;
  const flash = mesh(
    gun,
    new T.IcosahedronGeometry(0.12, 0),
    new T.MeshBasicMaterial({ color: '#ffdc89' }),
    0,
    0.108,
    1.23,
  );
  return { gun, flash };
}

export function tableShotgun(parent: T.Group) {
  const { gun, flash } = buildShotgun(parent);
  const source = new T.Vector3(),
    dest = new T.Vector3(),
    rest = new T.Vector3(0, 0.18, 0.35);
  // Neutral-colored shells represent the public total without depicting the hidden firing order.
  const shells = new T.Group();
  parent.add(shells);
  const shellShape = new T.CylinderGeometry(0.043, 0.043, 0.16, 12);
  const finish = metal('#d4a457', 0.55, 0.32);
  const rounds = Array.from({ length: 8 }, () => mesh(shells, shellShape, finish));
  const facing = new T.Vector3(),
    muzzle = new T.Vector3();
  const shotFx = createShotFx(parent);
  return (
    view: GameView | null,
    t: number,
    reduced: boolean,
    target: number,
    count: number,
    viewer: number,
    showingAmmo: boolean,
  ) => {
    const shot = view?.event.kind === 'pulse' && t < 1.35;
    const actor = shot ? view?.event.actor : view?.turn;
    const aimed =
      actor != null &&
      (shot ||
        (actor === viewer &&
          view?.stage === 'turn' &&
          !showingAmmo &&
          !(view.event.kind === 'item' && t < 1.95)));
    const victim = shot ? view?.event.target : target;
    gun.position.copy(rest);
    gun.rotation.set(0, Math.PI * 0.5, -0.06);
    flash.visible = false;
    shells.visible = showingAmmo && !!view?.charges;
    if (shells.visible && view?.charges) {
      const total = view.charges.live + view.charges.blank;
      const progress = Math.min(1, (t * 1000) / ammoPreviewDuration);
      rounds.forEach((round, i) => {
        const slide = reduced ? 0 : T.MathUtils.smoothstep(progress * total - i, 0, 1);
        round.visible = i < total && slide < 1;
        round.position.set(
          (-0.72 + i * 0.19) * (1 - slide),
          0.12 + Math.sin(slide * Math.PI) * 0.38 + slide * 0.09,
          0.89 - slide * 0.54,
        );
        round.rotation.z = 1.15 - slide * 0.8;
        round.scale.setScalar(1 - slide * 0.7);
      });
      if (!reduced) gun.rotation.z += 0.055 * Math.sin(progress * total * Math.PI * 2);
    }
    if (!aimed || actor == null || victim == null || victim < 0) {
      shotFx(false, false, muzzle, dest, t, reduced);
      return;
    }
    const a = seatAngle(actor, count, viewer),
      b = seatAngle(victim, count, viewer);
    source.set(Math.sin(a) * 1.59, 0.42, -Math.cos(a) * 1.59);
    if (actor === viewer) source.set(0.37, 0.83, 2.14);
    dest.set(Math.sin(b) * 2.66, 0.93, -Math.cos(b) * 2.66);
    facing.subVectors(dest, source).normalize();
    gun.position.copy(source);
    gun.lookAt(dest);
    if (shot && !reduced) {
      const recoil = Math.max(0, 1 - Math.abs(t - 0.23) / 0.15);
      gun.position.addScaledVector(facing, -0.12 * recoil);
      flash.visible = !!view?.event.live && t > 0.12 && t < 0.34;
      flash.scale.setScalar(0.6 + recoil);
    }
    gun.updateMatrix();
    muzzle.copy(flash.position).applyMatrix4(gun.matrix);
    shotFx(shot, !!view?.event.live, muzzle, dest, t, reduced);
  };
}

/**
 * ライアーズダイスで脱落した席が、卓から銃を取り上げて自分を撃つ演出。
 * @param fire 発射の瞬間（イベントからの秒数）
 */
export function selfShotgun(parent: T.Group) {
  const { gun, flash } = buildShotgun(parent);
  gun.scale.setScalar(1.05);
  gun.visible = false;
  const shotFx = createShotFx(parent);
  const seatPos = new T.Vector3(),
    inward = new T.Vector3(),
    table = new T.Vector3(),
    hold = new T.Vector3(),
    head = new T.Vector3(),
    muzzle = new T.Vector3(),
    flat = new T.Vector3(),
    aim = new T.Quaternion();
  return (seat: number | null, angle: number, t: number, fire: number, reduced: boolean) => {
    if (seat == null || reduced || t > fire + 1.6) {
      gun.visible = false;
      shotFx(false, false, muzzle, head, 0, reduced);
      return;
    }
    seatPos.set(Math.sin(angle) * 2.66, 0, -Math.cos(angle) * 2.66);
    inward.copy(seatPos).normalize().multiplyScalar(-1);
    table.copy(seatPos).addScaledVector(inward, 1.25).setY(0.42);
    hold.copy(seatPos).addScaledVector(inward, 0.62).setY(0.98);
    head.copy(seatPos).setY(1.32);
    // 卓の上から持ち上げ、銃口を自分の頭に向けて構える
    const raise = T.MathUtils.smoothstep(t, fire - 1.0, fire - 0.45);
    gun.visible = t > fire - 1.15;
    gun.position.lerpVectors(table, hold, raise);
    if (raise < 1) {
      gun.lookAt(head.x + inward.x * 2, 0.42, head.z + inward.z * 2);
      gun.rotateY(Math.PI * (1 - raise));
    }
    if (raise >= 1 || t > fire) gun.lookAt(head);
    // 構えている間は手が震える
    if (t < fire) gun.position.y += Math.sin(t * 38) * 0.008 * raise;
    const after = t - fire;
    flash.visible = after > 0 && after < 0.2;
    flash.scale.setScalar(0.7 + Math.max(0, 0.2 - after) * 5);
    if (after > 0) {
      // 反動で手から離れ、横倒しになって卓へ落ちる
      const drop = T.MathUtils.smoothstep(after, 0.05, 0.6);
      aim.copy(gun.quaternion);
      gun.position.addScaledVector(inward, 0.5 * drop);
      gun.position.y = T.MathUtils.lerp(hold.y, 0.45, drop) + Math.sin(drop * Math.PI) * 0.25;
      flat.set(gun.position.x - inward.z, gun.position.y, gun.position.z + inward.x);
      gun.lookAt(flat);
      gun.quaternion.slerpQuaternions(aim, gun.quaternion, drop);
    }
    gun.updateMatrix();
    muzzle.copy(flash.position).applyMatrix4(gun.matrix);
    shotFx(after > -0.12, true, muzzle, head, after + 0.12, reduced);
  };
}
