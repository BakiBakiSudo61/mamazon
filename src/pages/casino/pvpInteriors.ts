import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameKey } from '../../../shared/pvpTables';
import salonWall from '../../assets/pvp-interiors/auction-salon.webp';
import tavernWall from '../../assets/pvp-interiors/speakeasy.webp';
import utilityWall from '../../assets/pvp-interiors/switchroom.webp';

import salonFloor from '../../assets/pvp-interiors/auction-salon-floor.webp';
import tavernFloor from '../../assets/pvp-interiors/speakeasy-floor.webp';
import utilityFloor from '../../assets/pvp-interiors/switchroom-floor.webp';

const schemes = {
  'liars-dice': {
    wall: tavernWall,
    trim: '#926539',
    framing: '#492619',
    floor: tavernFloor,
    haze: '#34221d',
    sky: '#ffd4a4',
    bounce: '#a56953',
    key: '#ffd1a6',
    rim: '#ff914d',
    bulb: '#ffe5ac',
  },
  buckshot: {
    wall: utilityWall,
    trim: '#667d70',
    framing: '#233d37',
    floor: utilityFloor,
    haze: '#101f20',
    sky: '#cde1cc',
    bounce: '#536765',
    key: '#dcebd6',
    rim: '#7bc5ac',
    bulb: '#c8ffe2',
  },
  'case-battle': {
    wall: salonWall,
    trim: '#c09854',
    framing: '#4b2525',
    floor: salonFloor,
    haze: '#32212c',
    sky: '#ffdbba',
    bounce: '#9d6e72',
    key: '#ffdeb8',
    rim: '#ffc768',
    bulb: '#fff0bf',
  },
} as const;

type Position = [number, number, number];

// Assemble permanent decor by finish. The room adds a handful of draws regardless of bottle/trim count.
function decorKit() {
  const pieces = new Map<T.Material, T.BufferGeometry[]>();
  const pose = new T.Object3D();
  function add(material: T.Material, geo: T.BufferGeometry, at: Position, rotation: Position = [0, 0, 0]) {
    pose.position.set(...at);
    pose.rotation.set(...rotation);
    pose.updateMatrix();
    geo.applyMatrix4(pose.matrix);
    if (!pieces.has(material)) pieces.set(material, []);
    pieces.get(material)!.push(geo);
  }
  function box(mat: T.Material, at: Position, size: Position, rotation?: Position) {
    add(mat, new T.BoxGeometry(...size), at, rotation);
  }
  function turned(mat: T.Material, at: Position, profile: [number, number][], sides = 20) {
    add(
      mat,
      new T.LatheGeometry(
        profile.map(([radius, y]) => new T.Vector2(radius, y)),
        sides,
      ),
      at,
    );
  }
  function tube(mat: T.Material, points: Position[], radius: number) {
    const path = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
    add(mat, new T.TubeGeometry(path, 16, radius, 6, false), [0, 0, 0]);
  }
  function finish(scene: T.Scene) {
    for (const [material, shapes] of pieces) {
      if (shapes.length === 1) {
        scene.add(new T.Mesh(shapes[0], material));
        continue;
      }
      const merged = mergeGeometries(shapes);
      shapes.forEach((shape) => shape.dispose());
      scene.add(new T.Mesh(merged, material));
    }
  }
  return { box, turned, tube, finish };
}

function finish(color: string, metalness = 0, roughness = 0.8) {
  return new T.MeshStandardMaterial({ color, metalness, roughness });
}

function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [offset, alpha] of [
    [0, 0.8],
    [0.12, 0.45],
    [0.35, 0.12],
    [0.7, 0.025],
    [1, 0],
  ]) {
    gradient.addColorStop(offset, 'rgba(255,255,255,' + alpha + ')');
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 96, 96);
  return new T.CanvasTexture(canvas);
}

export function buildInterior(scene: T.Scene, game: GameKey, invalidate?: () => void) {
  const s = schemes[game];
  const industrial = game === 'buckshot';
  const auction = game === 'case-battle';
  const kit = decorKit();
  let disposed = false;
  const mural = new T.TextureLoader().load(s.wall, () => {
    if (!disposed) invalidate?.();
  });
  mural.colorSpace = T.SRGBColorSpace;
  mural.anisotropy = 2;
  const wall = new T.MeshBasicMaterial({
    map: mural,
    color: industrial ? '#a8b8ae' : '#f8efe9',
    toneMapped: false,
  });
  const side = new T.MeshBasicMaterial({ map: mural, color: '#91867e', toneMapped: false });
  const rearZ = -5.75;
  const extent = 7;
  const y = 1.03;
  const wallHeight = 4.42;
  function panel(material: T.Material, position: Position, turn: number) {
    const plane = new T.Mesh(new T.PlaneGeometry(2 * extent, wallHeight), material);
    plane.position.set(...position);
    plane.rotation.y = turn;
    scene.add(plane);
  }
  panel(wall, [0, y, rearZ], 0);
  for (const sign of [-1, 1]) panel(side, [sign * extent, y, rearZ + extent], (-sign * Math.PI) / 2);

  const timber = finish(s.framing, industrial ? 0.35 : 0.17, 0.62);
  const trim = finish(s.trim, 0.64, 0.38);
  const iron = finish(industrial ? '#2c3739' : '#332d26', 0.62, 0.55);
  const floorMap = new T.TextureLoader().load(s.floor, () => {
    if (!disposed) invalidate?.();
  });
  floorMap.colorSpace = T.SRGBColorSpace;
  floorMap.anisotropy = 2;
  const floor = new T.Mesh(
    new T.PlaneGeometry(14, 13.5),
    new T.MeshStandardMaterial({
      map: floorMap,
      roughness: 0.96,
      metalness: industrial ? 0.07 : 0.02,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.16, 0.9);
  floor.receiveShadow = true;
  scene.add(floor);
  const shade = finish(industrial ? '#245648' : auction ? '#b19050' : '#6e4529', 0.44, 0.46);
  const lamp = new T.MeshBasicMaterial({ color: s.bulb, toneMapped: false });
  kit.box(timber, [0, 3.27, 0.9], [14, 0.12, 13.5]);
  kit.box(trim, [0, 3.02, rearZ + 0.04], [14, 0.035, 0.1]);
  for (const z of [-5.35, -2.0, 1.7, 5.5]) {
    kit.box(timber, [0, 3.12, z], [14, 0.18, 0.18]);
    for (const sign of [-1, 1]) kit.box(timber, [sign * 6.83, y, z], [0.21, wallHeight, 0.17]);
  }

  // Practical shades break the panoramic wall up into depth layers; their lit lenses match the key and rim.
  const glowMap = haloTexture();
  const glow = new T.MeshBasicMaterial({
    map: glowMap,
    color: s.bulb,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  });
  function pendant(x: number, z: number, bottom: number) {
    const at: Position = [x, bottom, z];
    const radius = auction ? 0.3 : industrial ? 0.53 : 0.42;
    kit.turned(iron, at, [
      [0.015, 0.16],
      [0.015, 3.17 - bottom],
    ]);
    if (auction) {
      kit.turned(
        trim,
        at,
        [
          [0.08, -0.06],
          [radius, 0.15],
          [radius, 0.26],
          [0.07, 0.39],
        ],
        8,
      );
      kit.turned(
        lamp,
        at,
        [
          [0.04, -0.12],
          [radius * 0.91, 0.115],
          [0.04, 0.12],
        ],
        8,
      );
    } else {
      kit.turned(shade, at, [
        [radius, -0.02],
        [radius, 0.02],
        [radius * 0.8, 0.11],
        [0.16, 0.22],
        [0.13, 0.29],
        [0.015, 0.31],
      ]);
      kit.turned(lamp, at, [
        [0.008, -0.035],
        [radius * 0.92, -0.018],
        [radius * 0.94, 0.005],
      ]);
      kit.turned(trim, at, [
        [radius, -0.02],
        [radius * 1.02, -0.01],
        [radius * 1.02, 0.015],
        [radius, 0.025],
      ]);
    }
    const halo = new T.Mesh(new T.PlaneGeometry(1.38, 0.59), glow);
    halo.position.set(x, bottom - 0.08, z + 0.1);
    scene.add(halo);
  }
  pendant(-3.65, -2.85, industrial ? 2.44 : 2.52);
  pendant(3.85, -3.55, industrial ? 2.7 : 2.61);

  if (industrial) {
    // Utility lines and grilles have real thickness so their silhouettes hold against the painted wall.
    for (const x of [-5.95, 4.87]) {
      kit.tube(
        iron,
        [
          [x, -1.12, -5.48],
          [x, 1.61, -5.48],
          [x + 0.16, 2.22, -5.38],
          [x + 0.35, 2.36, -5.25],
          [x + 0.38, 2.38, -2.48],
        ],
        0.07,
      );
      for (const h of [-0.67, 0.25, 1.38])
        kit.turned(
          trim,
          [x, h, -5.48],
          [
            [0.08, 0],
            [0.082, 0.07],
          ],
        );
    }
    kit.box(iron, [4.89, -0.35, -4.64], [1.8, 1.48, 0.78]);
    for (let i = 0; i < 7; i++)
      kit.box(trim, [4.89, i * 0.092 - 0.46, -4.235], [1.55, 0.029, 0.025], [0.24, 0, 0]);
  } else if (auction) {
    const velvet = finish('#672438', 0.02, 0.91);
    for (const sign of [-1, 1]) {
      for (const z of [-4.35, -2.5]) {
        const x = sign * 4.1;
        kit.turned(
          trim,
          [x, -1.16, z],
          [
            [0.21, 0],
            [0.21, 0.06],
            [0.11, 0.096],
            [0.035, 0.17],
            [0.035, 1.14],
            [0.085, 1.17],
            [0.11, 1.24],
            [0.075, 1.32],
            [0.01, 1.35],
          ],
        );
      }
      kit.tube(
        velvet,
        [
          [sign * 4.1, 0.01, -4.35],
          [sign * 4.09, -0.21, -3.42],
          [sign * 4.1, 0.01, -2.5],
        ],
        0.048,
      );
    }
  } else {
    const glass = ['#63552e', '#534023', '#355344'].map((color) => finish(color, 0.28, 0.22));
    const label = finish('#b59b71', 0.02, 0.78);
    const cap = finish('#8e6e42', 0.38, 0.52);
    kit.box(timber, [-4.51, -0.61, -4.58], [3.04, 1.08, 0.8]);
    kit.box(iron, [-4.51, -0.052, -4.58], [3.18, 0.09, 0.94]);
    kit.box(trim, [-4.51, -0.12, -4.13], [3.1, 0.025, 0.03]);
    for (let i = 0; i < 9; i++) {
      const x = -5.75 + (i % 5) * 0.49 + (i > 4 ? 0.11 : 0);
      const at: Position = [x, 0, -4.36 - Number(i > 4) * 0.33];
      const h = [0.55, 0.43, 0.61, 0.49][i % 4];
      kit.turned(
        glass[i % 3],
        at,
        [
          [0.083, 0],
          [0.092, 0.03],
          [0.09, h * 0.57],
          [0.042, h * 0.76],
          [0.031, h * 0.97],
          [0.04, h],
        ],
        10,
      );
      kit.turned(
        label,
        at,
        [
          [0.093, 0.08],
          [0.091, h * 0.47],
        ],
        10,
      );
      kit.turned(
        cap,
        at,
        [
          [0.04, h - 0.013],
          [0.041, h + 0.038],
          [0.001, h + 0.04],
        ],
        10,
      );
    }
  }
  kit.finish(scene);

  scene.background = new T.Color(s.haze);
  scene.fog = new T.FogExp2(s.haze, industrial ? 0.037 : 0.029);
  scene.add(new T.HemisphereLight(s.sky, s.bounce, industrial ? 0.27 : 0.42));
  const key = new T.DirectionalLight(s.key, industrial ? 2.28 : 2.7);
  key.position.set(-4.8, 6.4, 2.6);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -4.9, right: 4.9, top: 4.55, bottom: -4.55, near: 0.1, far: 15 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = 0.012;
  const rim = new T.DirectionalLight(s.rim, industrial ? 1.1 : 1.34);
  rim.position.set(2.7, 3.0, -4.8);
  scene.add(key, rim);
  return {
    dispose() {
      disposed = true;
      key.shadow.dispose();
      floorMap.dispose();
      glowMap.dispose();
      mural.dispose();
    },
  };
}
