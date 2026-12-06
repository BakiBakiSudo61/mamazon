import * as T from 'three';

/**
 * バックショットの発射演出。
 * 溜め（銃口に光が集まる）→ 命中（閃光・弾道・火花）→ 余韻（銃口の煙）の順に見せる。
 * 実弾は赤い弾道と火花、空弾は「カチッ」という小さな煙だけにして、結果をひと目で区別できるようにする。
 * 乱数を使わず、発射からの経過時間だけで決まるので、同じ時刻なら毎回同じ絵になる。
 */
const SPARKS = 22;
const PUFFS = 6;

function additive(color: string, opacity = 1) {
  return new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  });
}

/** 0〜1 の決まった値。席や番号ごとに散らばり方を変えるのに使う */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function createShotFx(parent: T.Object3D) {
  const root = new T.Group();
  root.name = 'shot fx';
  parent.add(root);

  // 溜め：銃口に集まる光
  const charge = new T.Mesh(new T.SphereGeometry(0.07, 12, 8), additive('#ffd48a', 0.9));
  root.add(charge);

  // 命中：銃口から相手へ伸びる弾道
  const tracerGeo = new T.CylinderGeometry(0.018, 0.03, 1, 8, 1, true);
  tracerGeo.translate(0, 0.5, 0);
  tracerGeo.rotateX(Math.PI / 2);
  const tracerMat = additive('#ff6a48', 0.95);
  const tracer = new T.Mesh(tracerGeo, tracerMat);
  root.add(tracer);

  // 命中点の閃光と、広がる衝撃の輪（円盤を相手のほうへ向ける）
  const burst = new T.Mesh(new T.IcosahedronGeometry(0.16, 0), additive('#ffe2a8'));
  root.add(burst);
  const ringMat = additive('#ff7a52', 0.8);
  const ring = new T.Mesh(new T.RingGeometry(0.12, 0.17, 6), ringMat);
  root.add(ring);

  // 火花：放物線を描いて飛び散る破片
  const sparkMat = additive('#ffb25a');
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(0.045), sparkMat, SPARKS);
  sparks.frustumCulled = false;
  root.add(sparks);
  const spread = Array.from({ length: SPARKS }, (_, i) => ({
    yaw: (hash(i) - 0.5) * 2.4,
    pitch: (hash(i + 40) - 0.2) * 1.3,
    speed: 1.1 + hash(i + 80) * 1.7,
    size: 0.6 + hash(i + 120) * 0.9,
  }));

  // 余韻：銃口から立ちのぼる煙
  const puffMat = new T.MeshBasicMaterial({ color: '#c9c2b6', transparent: true, depthWrite: false });
  const puffs = new T.InstancedMesh(new T.IcosahedronGeometry(0.07, 1), puffMat, PUFFS);
  puffs.frustumCulled = false;
  root.add(puffs);

  // 発射の瞬間だけ部屋を照らす光。普段は 0
  const light = new T.PointLight('#ffb36b', 0, 4.5, 2);
  root.add(light);

  const muzzle = new T.Vector3(),
    hit = new T.Vector3(),
    dir = new T.Vector3(),
    side = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    pos = new T.Vector3(),
    scale = new T.Vector3(),
    quat = new T.Quaternion(),
    matrix = new T.Matrix4(),
    zero = new T.Matrix4().makeScale(0, 0, 0);

  function hideAll() {
    root.visible = false;
    light.intensity = 0;
  }
  hideAll();

  /**
   * @param from 銃口の位置（parent の座標）
   * @param to 撃たれた席の胸の位置
   * @param t 発射イベントからの秒数。0.12秒前後が引き金の瞬間
   */
  function update(active: boolean, live: boolean, from: T.Vector3, to: T.Vector3, t: number, reduced: boolean) {
    if (!active || t > 1.8) return hideAll();
    root.visible = true;
    muzzle.copy(from);
    hit.copy(to);
    dir.subVectors(hit, muzzle);
    const length = dir.length();
    dir.normalize();
    side.crossVectors(dir, up).normalize();
    const fire = 0.12;
    const age = t - fire;
    // 動きを減らす設定では、命中直後の一枚だけを見せる
    const time = reduced ? fire + 0.06 : t;
    const after = time - fire;

    // 溜め：引き金の直前に膨らみ、撃った瞬間に消える
    const build = T.MathUtils.smoothstep(time, 0, fire);
    charge.visible = after < 0.02;
    charge.position.copy(muzzle);
    charge.scale.setScalar(0.4 + build * 1.2);

    // 弾道：実弾だけ。撃った瞬間にいちばん太く、すぐ細くなる
    tracer.visible = live && after >= 0 && after < 0.22;
    if (tracer.visible) {
      tracer.position.copy(muzzle);
      tracer.lookAt(hit);
      const fade = 1 - after / 0.22;
      tracer.scale.set(0.6 + fade * 1.6, 0.6 + fade * 1.6, length);
      tracerMat.opacity = 0.95 * fade;
    }

    // 命中点の閃光と衝撃の輪
    burst.visible = live && after >= 0.02 && after < 0.14;
    burst.position.copy(hit);
    burst.scale.setScalar(0.6 + Math.max(0, after) * 5);
    burst.rotation.set(after * 6, after * 4, 0);
    ring.visible = live && after >= 0.02 && after < 0.5;
    ring.position.copy(hit);
    ring.lookAt(muzzle);
    ring.scale.setScalar(1 + Math.max(0, after) * 11);
    ringMat.opacity = 0.8 * (1 - Math.max(0, after) / 0.5);

    // 火花
    sparks.visible = live && after > 0 && after < 0.9;
    if (sparks.visible) {
      const life = after / 0.9;
      sparkMat.opacity = 1 - life * life;
      spread.forEach((s, i) => {
        // 相手のほうへ抜けていく向きを基準に散らす
        pos
          .copy(dir)
          .multiplyScalar(Math.cos(s.yaw) * 0.6)
          .addScaledVector(side, Math.sin(s.yaw))
          .addScaledVector(up, s.pitch)
          .normalize()
          .multiplyScalar(s.speed * after);
        pos.y -= 2.6 * after * after;
        pos.add(hit);
        pos.y = Math.max(0.05, pos.y);
        quat.setFromAxisAngle(up, s.yaw + after * 9);
        const k = s.size * (1 - life);
        scale.set(k * 0.7, k * 0.7, k * 2.4);
        matrix.compose(pos, quat, scale);
        sparks.setMatrixAt(i, matrix);
      });
      sparks.instanceMatrix.needsUpdate = true;
    }

    // 煙：実弾は濃く長く、空弾は小さく短く
    const smokeLife = live ? 1.6 : 0.9;
    puffs.visible = age > 0.05 && age < smokeLife && !reduced;
    if (puffs.visible) {
      const life = (age - 0.05) / smokeLife;
      puffMat.opacity = (live ? 0.34 : 0.22) * (1 - life);
      for (let i = 0; i < PUFFS; i++) {
        const lag = i * 0.06;
        const p = Math.max(0, age - 0.05 - lag);
        if (p <= 0) {
          puffs.setMatrixAt(i, zero);
          continue;
        }
        pos
          .copy(muzzle)
          .addScaledVector(dir, 0.05 + p * 0.12)
          .addScaledVector(side, Math.sin(p * 3 + i) * 0.05);
        pos.y += p * (0.3 + hash(i) * 0.2);
        const k = (live ? 0.8 : 0.5) * (0.5 + p * 1.8);
        scale.setScalar(k);
        quat.identity();
        matrix.compose(pos, quat, scale);
        puffs.setMatrixAt(i, matrix);
      }
      puffs.instanceMatrix.needsUpdate = true;
    }

    // 一瞬の光。実弾だけ強く、0.25秒でゼロに戻る
    light.position.copy(muzzle).addScaledVector(dir, 0.2);
    light.intensity = live && after >= 0 && !reduced ? 9 * Math.exp(-after * 16) : 0;
  }

  return update;
}
