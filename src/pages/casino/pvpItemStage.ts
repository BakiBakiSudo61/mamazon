import * as T from 'three';
import type { GameView, ItemKey } from '../../../shared/pvpTables';
import { mesh, metal, ring, seatAngle } from './pvpTabletop';

const tone = {
  lens: '#67e3ed',
  vent: '#e9ab60',
  boost: '#ff8145',
  heal: '#85e7a0',
  jammer: '#c19bff',
  reverse: '#f4ce76',
} satisfies Record<ItemKey, string>;

function group(parent: T.Object3D) {
  const result = new T.Group();
  parent.add(result);
  return result;
}

function pin(parent: T.Group, r: number, height: number, mat: T.Material, x: number, y: number, z: number) {
  return mesh(parent, new T.CylinderGeometry(r, r, height, 20), mat, x, y, z);
}

function block(
  parent: T.Group,
  w: number,
  h: number,
  d: number,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
) {
  return mesh(parent, new T.BoxGeometry(w, h, d), mat, x, y, z);
}

function plus(parent: T.Group, mat: T.Material, size: number) {
  block(parent, size, size * 0.33, size * 0.15, mat, 0, 0, 0);
  block(parent, size * 0.33, size, size * 0.16, mat, 0, 0, 0);
}

function arrow(parent: T.Group, radius: number, mat: T.Material) {
  // These are horizontal arrows printed on the compass and projected across the felt.
  const shape = new T.Shape();
  const inner = radius * 0.79;
  shape.absarc(0, 0, radius, 0.1, 2.08, false);
  const x = radius * Math.cos(2.08),
    y = radius * Math.sin(2.08);
  shape.lineTo(x * 1.13, y * 1.13);
  shape.lineTo(x - radius * 0.36, y - radius * 0.2);
  shape.lineTo(x * 0.6, y * 0.6);
  shape.absarc(0, 0, inner, 2.08, 0.1, true);
  shape.closePath();
  const object = mesh(
    parent,
    new T.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false, curveSegments: 16 }),
    mat,
  );
  object.rotation.x = -Math.PI / 2;
  return object;
}

export function createItemStage(parent: T.Group) {
  const stage = group(parent);
  const handheld = group(stage);
  const roots: Record<ItemKey, T.Group> = {
    lens: group(handheld),
    vent: group(handheld),
    boost: group(handheld),
    heal: group(handheld),
    jammer: group(handheld),
    reverse: group(handheld),
  };
  const brass = metal('#bd914e', 0.73, 0.28),
    dark = metal('#272d31', 0.55, 0.37),
    leather = metal('#703e2d', 0.1, 0.65);
  const ivory = metal('#eadbbb', 0.12, 0.48);
  const colored = (key: ItemKey) =>
    new T.MeshStandardMaterial({
      color: tone[key],
      emissive: tone[key],
      emissiveIntensity: 0.35,
      roughness: 0.38,
      metalness: 0.22,
    });
  const halo = (key: ItemKey, opacity: number) =>
    new T.MeshBasicMaterial({
      color: tone[key],
      transparent: true,
      opacity,
      depthWrite: false,
    });
  const label = (root: T.Group, color: T.Material) => {
    block(root, 0.13, 0.07, 0.009, ivory, 0, 0.13, 0.142);
    block(root, 0.081, 0.014, 0.01, color, 0, 0.13, 0.148);
  };

  const lens = roots.lens;
  const optics = group(lens);
  optics.position.y = 0.37;
  mesh(optics, new T.TorusGeometry(0.175, 0.032, 8, 32), brass);
  const glass = mesh(optics, new T.SphereGeometry(0.155, 20, 12), halo('lens', 0.51));
  glass.scale.z = 0.19;
  const scannerSweep = block(optics, 0.23, 0.011, 0.012, colored('lens'), 0, 0, 0.038);
  const grip = pin(lens, 0.047, 0.28, leather, 0.08, 0.115, 0);
  grip.rotation.z = 0.39;
  const ferrule = pin(lens, 0.052, 0.06, brass, 0.045, 0.211, 0);
  ferrule.rotation.z = 0.39;

  const vent = roots.vent;
  block(vent, 0.43, 0.075, 0.3, dark, 0, 0.04, 0);
  for (const x of [-0.16, 0.16]) for (const z of [-0.1, 0.1]) pin(vent, 0.017, 0.013, brass, x, 0.084, z);
  for (const x of [-0.081, 0.081]) block(vent, 0.04, 0.14, 0.14, brass, x, 0.128, 0);
  const lever = group(vent);
  lever.position.y = 0.145;
  block(lever, 0.057, 0.35, 0.049, brass, 0, 0.16, 0);
  const knob = pin(lever, 0.052, 0.21, colored('vent'), 0, 0.34, 0);
  knob.rotation.z = Math.PI / 2;
  const shell = group(vent);
  const casingMaterial = colored('vent');
  pin(shell, 0.038, 0.13, casingMaterial, 0, 0.08, 0);
  pin(shell, 0.043, 0.028, brass, 0, 0.015, 0);

  const boost = roots.boost;
  block(boost, 0.5, 0.12, 0.31, dark, 0, 0.069, 0);
  label(boost, leather);
  const coils = [-0.13, 0.13].map((x) => {
    const wire = colored('boost');
    pin(boost, 0.051, 0.29, ivory, x, 0.26, 0);
    for (let j = 0; j < 5; j++) ring(boost, 0.075, 0.016, 0.153 + j * 0.044, wire).position.x = x;
    mesh(boost, new T.SphereGeometry(0.072, 12, 8), brass, x, 0.427, 0);
    return wire;
  });
  const arcShape = new T.Shape();
  arcShape.moveTo(-0.141, 0.432);
  arcShape.lineTo(-0.04, 0.505);
  arcShape.lineTo(-0.016, 0.457);
  arcShape.lineTo(0.107, 0.515);
  arcShape.lineTo(0.139, 0.43);
  arcShape.lineTo(0.085, 0.468);
  arcShape.lineTo(-0.037, 0.407);
  arcShape.lineTo(-0.055, 0.462);
  arcShape.closePath();
  const charge = mesh(
    boost,
    new T.ShapeGeometry(arcShape),
    new T.MeshBasicMaterial({ color: '#ffedac', side: T.DoubleSide }),
  );

  const heal = roots.heal;
  const green = colored('heal');
  pin(heal, 0.132, 0.06, brass, 0, 0.04, 0);
  pin(heal, 0.114, 0.24, green, 0, 0.19, 0);
  pin(heal, 0.133, 0.06, dark, 0, 0.33, 0);
  pin(heal, 0.078, 0.044, brass, 0, 0.381, 0);
  for (const x of [-0.119, 0.119]) block(heal, 0.022, 0.26, 0.034, brass, x, 0.185, 0);
  const seal = group(heal);
  seal.position.set(0, 0.185, 0.117);
  plus(seal, ivory, 0.117);
  const recovery = group(heal);
  plus(recovery, green, 0.175);

  const jammer = roots.jammer;
  block(jammer, 0.32, 0.24, 0.19, dark, 0, 0.19, 0);
  const violet = colored('jammer');
  block(jammer, 0.23, 0.06, 0.01, violet, 0, 0.235, 0.102);
  for (let j = 0; j < 4; j++) block(jammer, 0.19, 0.011, 0.01, brass, 0, 0.105 + j * 0.023, 0.106);
  for (const side of [-1, 1]) {
    const antenna = group(jammer);
    antenna.position.set(side * 0.105, 0.31, 0);
    antenna.rotation.z = -side * 0.24;
    pin(antenna, 0.015, 0.2, brass, 0, 0.1, 0);
    mesh(antenna, new T.SphereGeometry(0.031, 10, 6), violet, 0, 0.22, 0);
  }
  const interference = group(stage);
  const bands = Array.from({ length: 3 }, (_, i) =>
    ring(interference, 0.29, 0.017, 0.07 + i * 0.078, halo('jammer', 0.74 - i * 0.12)),
  );
  const cross = group(interference);
  cross.position.y = 0.48;
  cross.rotation.z = Math.PI / 4;
  plus(cross, violet, 0.28);

  const reverse = roots.reverse;
  const dial = group(reverse);
  dial.rotation.x = 0.64;
  dial.position.y = 0.22;
  pin(dial, 0.2, 0.05, brass, 0, 0, 0);
  pin(dial, 0.178, 0.017, dark, 0, 0.034, 0);
  const gold = colored('reverse');
  const compass = group(dial);
  compass.position.y = 0.05;
  arrow(compass, 0.156, gold);
  arrow(compass, 0.156, ivory).rotateZ(Math.PI);
  const pointer = mesh(dial, new T.OctahedronGeometry(0.057), brass, 0, 0.071, 0);
  pointer.scale.y = 0.45;
  const path = group(stage);
  path.position.y = 0.045;
  arrow(path, 1.22, halo('reverse', 0.7));
  arrow(path, 1.22, halo('reverse', 0.7)).rotateZ(Math.PI);

  // 中央に着いた瞬間に広がる光の輪と、道具の後ろの淡い光
  const flareMaterial = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    side: T.DoubleSide,
  });
  const flare = new T.Mesh(new T.RingGeometry(0.2, 0.26, 40), flareMaterial);
  stage.add(flare);
  const auraMaterial = flareMaterial.clone();
  const aura = new T.Mesh(new T.CircleGeometry(0.2, 32), auraMaterial);
  stage.add(aura);
  const items = Object.keys(roots) as ItemKey[];
  stage.visible = false;
  return (view: GameView | null, elapsed: number, reduced: boolean, seats: number, viewer: number) => {
    const e = view?.event;
    const key = e?.item;
    // 使った席から卓の中央へ浮かび上がり、効果を見せてから消える
    stage.visible = !!(view && e?.kind === 'item' && key && e.actor != null && elapsed < 2.9);
    if (!stage.visible || !view || !e || !key || e.actor == null) return;
    const a = seatAngle(e.actor, seats, viewer);
    const time = reduced ? 1.3 : elapsed;
    const show = reduced
      ? 1
      : T.MathUtils.smoothstep(time, 0, 0.2) * (1 - T.MathUtils.smoothstep(time, 2.5, 2.9));
    const progress = T.MathUtils.clamp((time - 0.55) / 1.5, 0, 1);
    const beat = Math.sin(progress * Math.PI);
    const near = e.actor === viewer;
    const radius = near ? 1.25 : 1.52;
    const rise = reduced ? 1 : T.MathUtils.smoothstep(time, 0.1, 0.7);
    const hover = reduced ? 0 : Math.sin(time * 3.2) * 0.03;
    handheld.position.set(
      (Math.sin(a) * radius + (near ? 0.42 : 0)) * (1 - rise * 0.72),
      0.17 + rise * 0.46 + hover,
      -Math.cos(a) * radius * (1 - rise * 0.72) - rise * 0.2,
    );
    handheld.rotation.y = (-0.12 - Math.sin(a) * 0.38) * (1 - rise) + (reduced ? 0 : Math.sin(time * 1.6) * 0.5 * rise);
    handheld.scale.setScalar(show * (near ? 1.12 : 1.55) * (1 + rise * 0.45));
    items.forEach((k) => {
      roots[k].visible = k === key;
    });
    flareMaterial.color.set(tone[key]);
    auraMaterial.color.set(tone[key]);
    const pop = time - 0.7;
    flare.visible = !reduced && pop > 0 && pop < 0.6;
    flare.position.copy(handheld.position);
    flare.lookAt(0, 1.46, 2.92);
    flare.scale.setScalar(1 + pop * 4.5);
    flareMaterial.opacity = 0.9 * (1 - pop / 0.6);
    aura.position.copy(handheld.position);
    aura.position.z -= 0.12;
    aura.lookAt(0, 1.46, 2.92);
    aura.scale.setScalar(rise * (1 + (reduced ? 0 : Math.sin(time * 5) * 0.06)));
    auraMaterial.opacity = 0.16 * rise * show;
    // The scanner always uses cyan optics. Only its owner receives the peek result in their HUD.
    scannerSweep.position.y = Math.sin(time * 7) * 0.11;
    lever.rotation.x = -0.72 + 1.43 * beat;
    shell.visible = key === 'vent' && progress > 0.1;
    shell.position.set(0.065 + 0.34 * progress, 0.13 + 0.42 * beat, 0.06 + 0.13 * progress);
    shell.rotation.z = progress * 3.8;
    casingMaterial.color.set(e.live ? '#ec705e' : '#72b6ad');
    casingMaterial.emissive.copy(casingMaterial.color);
    charge.visible = key === 'boost' && progress > 0.1;
    charge.scale.y = 0.89 + beat * 0.19;
    coils.forEach((wire, i) => {
      wire.emissiveIntensity = 0.5 + beat * (i + 0.9);
    });
    recovery.position.set(0.09, 0.42 + progress * 0.24, 0);
    recovery.rotation.y = -0.2;
    green.emissiveIntensity = 0.42 + beat * 0.65;
    interference.visible = key === 'jammer' && e.target != null;
    if (interference.visible && e.target != null) {
      const b = seatAngle(e.target, seats, viewer);
      const r = e.target === viewer ? 1.24 : 2.1;
      interference.position.set(Math.sin(b) * r, 0.06, -Math.cos(b) * r);
      interference.scale.setScalar(show);
      bands.forEach((band, i) => {
        band.scale.setScalar(1 + 0.76 * ((progress + i / 3) % 1));
      });
    }
    path.visible = key === 'reverse';
    path.scale.set(1, 1, view.direction > 0 ? -1 : 1).multiplyScalar(show);
    path.rotation.y = -view.direction * progress * 1.62;
    compass.scale.z = view.direction > 0 ? -1 : 1;
    compass.rotation.y = -view.direction * progress * 3.1;
  };
}
