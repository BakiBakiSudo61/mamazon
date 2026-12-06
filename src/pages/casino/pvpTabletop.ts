import * as T from 'three';
import type { GameKey } from '../../../shared/pvpTables';

export function mesh(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  material: T.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

export function metal(color: string, metalness = 0.55, roughness = 0.34) {
  return new T.MeshStandardMaterial({ color, metalness, roughness });
}

export function ring(parent: T.Object3D, radius: number, thickness: number, height: number, mat: T.Material) {
  const object = mesh(parent, new T.TorusGeometry(radius, thickness, 8, 80), mat, 0, height);
  object.rotation.x = Math.PI / 2;
  return object;
}

// Each viewer sees their own avatar in profile at the near edge, with the others beyond the table.
const layouts: Record<number, number[]> = { 2: [-70, 39], 3: [-85, -4, 67], 4: [-98, -37, 21, 83] };
export function seatAngle(seat: number, count: number, viewer: number) {
  return T.MathUtils.degToRad(layouts[count][(seat - Math.max(0, viewer) + count) % count]);
}

// The nearest seat is the viewer. Opponents occupy a shallow arc across the felt.
const acrossTable: Record<number, number[]> = { 2: [180, 0], 3: [180, -45, 45], 4: [180, -60, 0, 60] };
export function buckshotAngle(seat: number, count: number, viewer: number) {
  return T.MathUtils.degToRad(acrossTable[count][(seat - Math.max(0, viewer) + count) % count]);
}

export function buildGrave(parent: T.Group) {
  const root = new T.Group();
  parent.add(root);
  const stone = metal('#817e72', 0.04, 0.93),
    inset = metal('#363831', 0.12, 0.77);
  const arch = new T.Shape();
  arch.moveTo(-0.38, 0);
  arch.lineTo(-0.38, 0.64);
  arch.bezierCurveTo(-0.38, 1.13, 0.38, 1.13, 0.38, 0.64);
  arch.lineTo(0.38, 0);
  arch.closePath();
  mesh(
    root,
    new T.ExtrudeGeometry(arch, { depth: 0.12, bevelSize: 0.038, bevelThickness: 0.032, bevelSegments: 2 }),
    stone,
  );
  mesh(root, new T.BoxGeometry(0.98, 0.13, 0.45), stone, 0, -0.04, 0.08);
  mesh(root, new T.BoxGeometry(0.09, 0.34, 0.035), inset, 0, 0.65, 0.145);
  mesh(root, new T.BoxGeometry(0.27, 0.085, 0.035), inset, 0, 0.69, 0.145);
  for (const [y, w] of [
    [0.32, 0.41],
    [0.23, 0.29],
  ])
    mesh(root, new T.BoxGeometry(w, 0.025, 0.02), inset, 0, y, 0.15);
  root.visible = false;
  return root;
}

function feltSurface(game: GameKey) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  const wood = game === 'liars-dice',
    auction = game === 'case-battle';
  c.fillStyle = wood ? '#915337' : auction ? '#2d5061' : '#315a47';
  c.fillRect(0, 0, 512, 512);
  let seed = 94812;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  if (wood) {
    for (let i = 0; i < 1300; i++) {
      const y = random() * 512,
        x = random() * 510,
        run = 10 + random() * 230;
      c.strokeStyle = random() > 0.5 ? 'rgba(255,199,132,.13)' : 'rgba(31,12,7,.19)';
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + run * 0.3, y + 5, x + run * 0.75, y - 4, x + run, y + 1);
      c.stroke();
    }
    for (const y of [58, 153, 245, 342, 445]) {
      c.fillStyle = '#422a20';
      c.fillRect(0, y, 512, 1.4);
    }
  } else {
    const pixels = c.getImageData(0, 0, 512, 512);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const n = (random() - 0.5) * 15;
      for (let k = 0; k < 3; k++) pixels.data[i + k] += n;
    }
    c.putImageData(pixels, 0, 0);
  }
  c.strokeStyle = wood ? '#c39868' : auction ? '#a19566' : '#83947b';
  c.globalAlpha = 0.68;
  c.lineWidth = 1.4;
  for (const radius of [233, 238]) {
    c.beginPath();
    c.arc(256, 256, radius, 0, 2 * Math.PI);
    c.stroke();
  }
  // Inlaid diamonds mark the rim. The double arcs leave a quiet area under the pieces.
  for (let i = 0; i < 32; i++) {
    c.save();
    c.translate(256, 256);
    c.rotate((i * Math.PI) / 16);
    c.beginPath();
    c.moveTo(0, 217);
    c.lineTo(2.4, 222);
    c.lineTo(0, 227);
    c.lineTo(-2.4, 222);
    c.closePath();
    c.stroke();
    c.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function buildTable(scene: T.Object3D, game: GameKey, trim: T.Material, dark: T.Material) {
  const table = new T.Group();
  scene.add(table);
  const wood = metal(game === 'liars-dice' ? '#513026' : '#2d2423', 0.09, 0.49);
  mesh(table, new T.CylinderGeometry(2.59, 2.44, 0.22, 80), wood, 0, -0.155);
  ring(table, 2.48, 0.022, -0.235, trim);
  ring(table, 2.56, 0.025, -0.077, trim);
  ring(table, 2.52, 0.066, -0.037, wood);
  const top = mesh(
    table,
    new T.CircleGeometry(2.48, 96),
    new T.MeshStandardMaterial({ map: feltSurface(game), roughness: game === 'liars-dice' ? 0.58 : 0.94 }),
  );
  top.rotation.x = -Math.PI / 2;
  mesh(table, new T.CylinderGeometry(0.65, 0.46, 1.02, 12), dark, 0, -0.67);
  if (game === 'case-battle') {
    mesh(table, new T.CylinderGeometry(1.12, 1.22, 0.11, 12), dark, -0.12, 0.058, 0.43);
    mesh(table, new T.CylinderGeometry(1.1, 1.12, 0.034, 12), trim, -0.12, 0.12, 0.43);
    mesh(table, new T.CylinderGeometry(1.06, 1.06, 0.026, 12), wood, -0.12, 0.146, 0.43);
  }
}

export function buildChair(parent: T.Group) {
  const frame = metal('#584334', 0.35, 0.62),
    leather = metal('#392522', 0.03, 0.83);
  mesh(parent, new T.BoxGeometry(0.88, 0.14, 0.84), leather, 0, -0.58, 0.02);
  const back = mesh(parent, new T.BoxGeometry(0.82, 0.88, 0.13), leather, 0, -0.03, -0.42);
  back.rotation.x = -0.13;
  const legShape = new T.CylinderGeometry(0.042, 0.033, 1.02, 8);
  for (const x of [-0.38, 0.38]) for (const z of [-0.36, 0.36]) mesh(parent, legShape, frame, x, -0.74, z);
}
