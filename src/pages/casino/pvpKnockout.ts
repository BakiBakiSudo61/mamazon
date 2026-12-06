import * as T from 'three';

/**
 * 脱落した席のキャラクターを、撃たれた勢いで後ろの壁まで吹き飛ばす演出。
 * 飛ぶ（0.32秒）→ 壁にめり込む（0.4秒）→ 少しずり落ちる（0.7秒）の順に進み、
 * そのあとは壁に打ちつけられたまま残る。壁には大きなひびと土ぼこりが出る。
 */

/** 部屋の壁の位置（pvpInteriors の奥の壁と左右の壁）。体の厚みぶん手前で止める */
const rearWall = -5.75,
  sideWall = 7,
  margin = 0.5;
export const flight = 0.32,
  stick = 0.4,
  slide = 0.7;
/** 壁が無い方向（手前）に飛んだときの距離 */
const open = 4.2;

/** 椅子の位置と向きから、背中側の壁までの距離を求める。壁が無ければ Infinity */
export function wallDistance(chair: T.Object3D) {
  const bx = -Math.sin(chair.rotation.y),
    bz = -Math.cos(chair.rotation.y);
  const { x, z } = chair.position;
  let d = Infinity;
  if (bz < -1e-3) d = Math.min(d, (rearWall + margin - z) / bz);
  if (bx > 1e-3) d = Math.min(d, (sideWall - margin - x) / bx);
  if (bx < -1e-3) d = Math.min(d, (-sideWall + margin - x) / bx);
  return d;
}

export interface Knock {
  /** 椅子から後ろへ下がった距離 */
  back: number;
  /** 椅子の高さからの上下 */
  up: number;
  /** 後ろへの傾き（rotation.x） */
  tilt: number;
  /** 横回転（rotation.z） */
  spin: number;
  /** 壁にめり込んだ瞬間の押しつぶれ（1 で元の厚み） */
  squash: number;
  /** 壁に当たってからの秒数。当たる前は負 */
  wallAge: number;
  /** 画面の外へ飛んでいった（手前の席） */
  gone: boolean;
}

/** age は撃たれた瞬間からの秒数。Infinity なら壁に張りついて止まったあと */
export function knock(age: number, distance: number, side: number): Knock {
  const wall = Number.isFinite(distance);
  const d = wall ? Math.max(0.6, distance) : open;
  const p = T.MathUtils.clamp(age / flight, 0, 1);
  const ease = 1 - (1 - p) ** 2;
  const wallAge = age - flight;
  if (!wall)
    return {
      back: d * ease,
      up: 0.25 + Math.sin(p * Math.PI) * 0.9 + p * 0.6,
      tilt: -p * 2.4,
      spin: side * p * 1.4,
      squash: 1,
      wallAge,
      gone: p >= 1,
    };
  if (wallAge < 0)
    return {
      back: d * ease,
      // 後ろへのけぞりながら飛び、壁の直前で背中を壁に向ける
      up: 0.2 + Math.sin(p * Math.PI) * 0.6 + p * 0.55,
      tilt: -Math.sin(p * Math.PI) * 0.95,
      spin: side * Math.sin(p * Math.PI) * 0.7,
      squash: 1,
      wallAge,
      gone: false,
    };
  // 壁にめり込んで張りついたまま、少しだけずり落ちて止まる
  const fall = T.MathUtils.smoothstep(wallAge, stick, stick + slide);
  const thud = wallAge < 0.14 ? 1 - wallAge / 0.14 : 0;
  return {
    back: d + 0.08 * thud,
    up: T.MathUtils.lerp(0.75, 0.38, fall),
    tilt: 0.06 + 0.1 * fall,
    spin: side * (0.05 + 0.13 * fall),
    squash: 1 - 0.3 * thud,
    wallAge,
    gone: false,
  };
}

function crackTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const c = 128;
  const dent = g.createRadialGradient(c, c, 4, c, c, 92);
  dent.addColorStop(0, 'rgba(8,6,5,0.85)');
  dent.addColorStop(0.45, 'rgba(20,16,12,0.45)');
  dent.addColorStop(1, 'rgba(20,16,12,0)');
  g.fillStyle = dent;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(10,8,6,0.9)';
  g.lineCap = 'round';
  // 決まった形のひび。乱数を使わないので毎回同じ形になる
  for (let i = 0; i < 11; i++) {
    const a = i * 0.571 + Math.sin(i * 7.3) * 0.25;
    let x = c,
      y = c;
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 1; k <= 5; k++) {
      const r = 22 * k * (0.8 + 0.3 * Math.sin(i * 3.1 + k));
      const bend = a + Math.sin(i * 1.7 + k * 2.3) * 0.28;
      x = c + Math.cos(bend) * r;
      y = c + Math.sin(bend) * r;
      g.lineTo(x, y);
      g.lineWidth = Math.max(0.8, 3.2 - k * 0.5);
    }
    g.stroke();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

/** 壁のひびと土ぼこり。席ごとに1つ */
export function buildImpact(scene: T.Scene, map: T.Texture) {
  const root = new T.Group();
  scene.add(root);
  const crack = new T.Mesh(
    new T.PlaneGeometry(2.6, 2.6),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      toneMapped: false,
    }),
  );
  root.add(crack);
  const dustMat = new T.MeshBasicMaterial({ color: '#cbbfa9', transparent: true, depthWrite: false });
  const puffs = Array.from({ length: 10 }, () => {
    const puff = new T.Mesh(new T.IcosahedronGeometry(0.2, 1), dustMat);
    root.add(puff);
    return puff;
  });
  root.visible = false;
  const normal = new T.Vector3();
  return {
    /** at は壁に当たった点、age は当たってからの秒数 */
    update(show: boolean, at: T.Vector3, facing: T.Vector3, age: number, reduced: boolean) {
      root.visible = show && age >= 0;
      if (!root.visible) return;
      normal.copy(facing);
      root.position.copy(at);
      crack.lookAt(at.x + normal.x, at.y + normal.y, at.z + normal.z);
      crack.scale.setScalar(reduced ? 1 : Math.min(1, 0.4 + age * 6));
      const dust = reduced ? 1 : T.MathUtils.clamp(age / 1.1, 0, 1);
      dustMat.opacity = 0.55 * (1 - dust);
      puffs.forEach((puff, i) => {
        puff.visible = dust < 1;
        const a = i * 0.63;
        puff.position
          .set(Math.cos(a) * dust * 1.2, Math.sin(a) * dust * 0.8 - dust * 0.5, 0)
          .applyQuaternion(crack.quaternion)
          .addScaledVector(normal, 0.1 + dust * 0.35);
        puff.scale.setScalar(0.6 + dust * 1.6);
      });
    },
  };
}

export { crackTexture };
