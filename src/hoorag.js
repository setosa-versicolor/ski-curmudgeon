// A Hoo's ragdoll: what becomes of them when they're knocked off their skis.
//
// Their body as points joined by bones, moved by their own momentum (Verlet, in small steps): a rigid
// torso, a head on a springy neck, and arms and legs whose elbows and knees fold only the way they should.
// Each point has its size, so a round belly rolls and a thin arm digs in; each takes its own knocks from the
// snow, with friction, and the whole body from trees. Lighter than Chuck's (ragdoll.js), with nothing made
// anew as it runs, so half a field can go down at once on a phone.
//
// Coordinates: three.js world, y up. Lengths come from the body it's for (hoo.js measure()).
import * as THREE from 'three';

const PEL = 0, NECK = 1, SH = [2, 3], HIP = [4, 5], FRONT = 6, BELLY = 7, HEAD = 8, EL = [9, 10], HA = [11, 12], KN = [13, 14], AN = [15, 16], N = 17, TORSO = 8;
const MASS = [3, 1.5, 1, 1, 1.5, 1.5, 1, 6, 2, 0.5, 0.5, 0.35, 0.35, 1, 1, 0.8, 0.8];
const TOTAL = MASS.reduce((a, b) => a + b), TORSO_MASS = MASS.slice(0, TORSO).reduce((a, b) => a + b);
const G = 16, H = 1 / 420, VMAX = 45;
// Grip on the snow, point by point: wool slides, mittens and boots dig in.
// (And the longer they've been at it, the more they plough up in front of them, and the harder it holds: DIG, each second.)
const GRIP = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.45, 0.35, 0.6, 0.6, 0.75, 0.75, 0.6, 0.6, 0.85, 0.85], DIG = 0.65;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), a3 = new THREE.Vector3(), a4 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);

export class HooRag {
  // m: the body's measurements; S: its scale.
  constructor(m, S) {
    this.m = m; this.S = S;
    this.p = new Float64Array(N * 3); this.q = new Float64Array(N * 3);   // (where each point is, and was)
    this.gh = new Float64Array(N); this.gn = new Float64Array(N * 3); this.gx = new Float64Array(N); this.gz = new Float64Array(N);   // (the snow under each: a plane, looked up once a frame)
    const T = m.T * S, r = (x, y, z) => [x * S, y * S, z * S];
    this.rest = [r(0, 0, 0), [0, T * 0.93, 0], r(-m.shoulderX, m.shoulderY, 0), r(m.shoulderX, m.shoulderY, 0), r(-m.hipW, 0, 0), r(m.hipW, 0, 0), r(0, m.T * 0.35, m.R * 0.8), r(0, m.T * 0.33, 0)];
    const c = [0, 0, 0]; this.rest.forEach((v, i) => { for (let k = 0; k < 3; k++) c[k] += v[k] * MASS[i] / TORSO_MASS; });
    this.local = this.rest.map((v) => v.map((x, k) => x - c[k])); this.pelvis = c.map((x) => -x);   // (from the torso's middle)
    this.rad = [m.R * 0.8, 0, m.armR * 1.3, m.armR * 1.3, m.legR * 1.6, m.legR * 1.6, 0, m.R * 1.06, m.headR, m.armR, m.armR, 0.055, 0.055, m.legR * 1.2, m.legR * 1.2, 0.07, 0.07].map((x) => x * S);
    const L = this.L = { up: m.upperArm * S, fore: m.foreArm * S, th: m.thigh * S, sh: m.shin * S, head: (m.neck + m.headR * 0.81) * S };
    // Bones: [a, b, shortest, longest].
    this.bones = [[NECK, HEAD, L.head * 0.94, L.head]];
    for (const k of [0, 1]) this.bones.push([SH[k], EL[k], L.up, L.up], [EL[k], HA[k], L.fore, L.fore], [HIP[k], KN[k], L.th, L.th], [KN[k], AN[k], L.sh, L.sh],
      [SH[k], HA[k], (L.up + L.fore) * 0.4, (L.up + L.fore) * 0.98], [HIP[k], AN[k], (L.th + L.sh) * 0.4, (L.th + L.sh) * 0.97]);
    this.c = new THREE.Vector3(); this.v = new THREE.Vector3(); this.R = new THREE.Quaternion(); this.x = new THREE.Vector3(); this.y = new THREE.Vector3(); this.z = new THREE.Vector3();
    this.touched = new Float64Array(N).fill(-1); this.active = false;
  }
  // What's hit the snow since it was last asked, and how fast (m/s): f(point, speed).
  marks(f) { for (let i = 0; i < N; i++) if (this.touched[i] >= 0) { f(i, this.touched[i]); this.touched[i] = -1; } }

  // Off they go, from the pose their rig is in: moving at vel, and turning at spin (rad/s, about their middle).
  // With no rig (tests): standing at pos, turned to face yaw.
  start({ rig = null, pos = null, yaw = 0, vel, spin }) {
    const p = this.p, put = (i, v) => { p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; }, { m, S, L } = this;
    const at = a1, hq = q1;
    if (rig) { rig.root.updateMatrixWorld(true); rig.torso.matrixWorld.decompose(at, hq, a2); rig.hips.getWorldPosition(at); }
    else { hq.setFromAxisAngle(UP, yaw); at.copy(pos); at.y += m.hipsY * S; }
    for (let i = 0; i < TORSO; i++) put(i, a3.fromArray(this.rest[i]).applyQuaternion(hq).add(at));
    put(HEAD, a3.fromArray(this.rest[NECK]).addScaledVector(UP, L.head).applyQuaternion(hq).add(at));
    for (const k of [0, 1]) {
      if (rig) { put(EL[k], rig.arms[k].elbow.getWorldPosition(a3)); put(HA[k], rig.arms[k].hand.getWorldPosition(a3)); put(KN[k], rig.legs[k].knee.getWorldPosition(a3)); put(AN[k], rig.legs[k].ankle.getWorldPosition(a3)); continue; }
      const sh = this.rest[SH[k]], h = this.rest[HIP[k]];
      for (const [i, v, y] of [[EL[k], sh, L.up], [HA[k], sh, L.up + L.fore * 0.9], [KN[k], h, L.th], [AN[k], h, L.th + L.sh * 0.9]]) put(i, a3.set(v[0], v[1] - y, i === KN[k] ? 0.05 : 0).applyQuaternion(hq).add(at));
    }
    this.R.copy(hq); this.frame();
    for (let i = 0; i < N; i++) {
      a3.fromArray(p, i * 3).sub(this.c); a4.crossVectors(spin, a3).add(vel);
      for (let k = 0; k < 3; k++) this.q[i * 3 + k] = p[i * 3 + k] - a4.getComponent(k) * H;
    }
    this.t = 0; this.rem = 0; this.still = 0; this.hit = 0; this.touched.fill(-1); this.active = true; this.v.copy(vel);
    return this;
  }
  // A knock: this much more speed (m/s) for the whole body, more for whatever's high up.
  kick(vx, vy, vz) { for (let i = 0; i < N; i++) { const j = i * 3, k = i === HEAD || i === NECK ? 1.3 : 1; this.q[j] -= vx * k * H; this.q[j + 1] -= vy * k * H; this.q[j + 2] -= vz * k * H; } this.still = 0; }

  // Which way the torso lies: up its spine, across its shoulders and hips, and out through its front.
  frame() {
    const p = this.p, { x, y, z, c } = this, d = (o, a, b, w) => { o.x += (p[a * 3] - p[b * 3]) * w; o.y += (p[a * 3 + 1] - p[b * 3 + 1]) * w; o.z += (p[a * 3 + 2] - p[b * 3 + 2]) * w; };
    c.set(0, 0, 0); for (let i = 0; i < TORSO; i++) { const w = MASS[i] / TORSO_MASS; c.x += p[i * 3] * w; c.y += p[i * 3 + 1] * w; c.z += p[i * 3 + 2] * w; }
    y.set(0, 0, 0); d(y, NECK, PEL, 1); d(y, SH[0], HIP[0], 0.5); d(y, SH[1], HIP[1], 0.5); y.normalize();
    x.set(0, 0, 0); d(x, SH[1], SH[0], 1); d(x, HIP[1], HIP[0], 1); const xl = x.length() || 1;
    z.set(0, 0, 0); d(z, FRONT, BELLY, 1); z.addScaledVector(y, -z.dot(y)); const zl = z.length() || 1;
    // (Its front, by its front and by its shoulders, half and half.)
    a4.crossVectors(x.divideScalar(xl), y); z.divideScalar(zl).add(a4); z.addScaledVector(y, -z.dot(y)).normalize(); x.crossVectors(y, z);
  }
  // The torso's points put back where a rigid torso has them.
  torso() {
    this.frame(); const p = this.p, { x, y, z, c } = this;
    for (let i = 0; i < TORSO; i++) { const [a, b, e] = this.local[i], j = i * 3; p[j] = c.x + x.x * a + y.x * b + z.x * e; p[j + 1] = c.y + x.y * a + y.y * b + z.y * e; p[j + 2] = c.z + x.z * a + y.z * b + z.z * e; }
  }

  // ground(x, z): the snow's height there. trees: what else stands about ({ x, y, z, r, h }, in the course's coordinates).
  step(dt, ground, trees) {
    if (!this.active) return;
    const p = this.p, e = 0.25, cx = this.c.x, cy = this.c.y, cz = this.c.z;
    for (let i = 0; i < N; i++) {
      if (!this.rad[i]) continue;
      const x = p[i * 3], z = p[i * 3 + 2], g = ground(x, z), nx = g - ground(x + e, z), nz = g - ground(x, z + e), l = Math.hypot(nx, e, nz);
      this.gh[i] = g; this.gx[i] = x; this.gz[i] = z; this.gn[i * 3] = nx / l; this.gn[i * 3 + 1] = e / l; this.gn[i * 3 + 2] = nz / l;
    }
    // (Into a hollow or up a bank, the snow under them has risen since the last frame: they're lifted onto it, all of them
    // and at no speed. Pushed out a point at a time, they'd be flung into the air.)
    for (let r = 0; r < 2; r++) {
      let most = 0.01, m = -1;
      for (let i = 0; i < N; i++) { if (!this.rad[i]) continue; const j = i * 3, pen = this.rad[i] - ((p[j] - this.gx[i]) * this.gn[j] + (p[j + 1] - this.gh[i]) * this.gn[j + 1] + (p[j + 2] - this.gz[i]) * this.gn[j + 2]); if (pen > most) { most = pen; m = j; } }
      if (m < 0) break;
      for (let i = 0; i < N * 3; i++) { const d = this.gn[m + i % 3] * most; p[i] += d; this.q[i] += d; }
    }
    this.hit = 0; this.rem += Math.min(dt, 0.05); let n = 0;
    while (this.rem >= H) { this.rem -= H; this.sub(); n++; }
    this.t += dt; if (!n) return;
    this.frame(); this.v.set(this.c.x - cx, this.c.y - cy, this.c.z - cz).divideScalar(n * H);
    for (const t of trees) {
      const dx = this.c.x - t.x, dz = this.c.z + t.y, d = Math.hypot(dx, dz), r = t.r + this.rad[BELLY] * 0.7;
      if (d > r || this.c.y > t.z + t.h) continue;
      const ux = dx / (d || 1), uz = dz / (d || 1), into = -(this.v.x * ux + this.v.z * uz), back = into > 0 ? into * 1.3 : 0;
      for (let i = 0; i < N; i++) { p[i * 3] += ux * (r - d); p[i * 3 + 2] += uz * (r - d); this.q[i * 3] += ux * (r - d) - ux * back * H; this.q[i * 3 + 2] += uz * (r - d) - uz * back * H; }
      this.hit = Math.max(this.hit, into);
    }
    // At rest?
    let fast = 0; for (const i of [PEL, NECK, HEAD]) fast = Math.max(fast, Math.hypot(p[i * 3] - this.q[i * 3], p[i * 3 + 1] - this.q[i * 3 + 1], p[i * 3 + 2] - this.q[i * 3 + 2]) / H);
    this.still = fast < 1.3 ? this.still + dt : 0;
  }
  sub() {
    const { p, q, rad, gn } = this, cap = VMAX * H, dug = 1 + DIG * this.t;
    for (let i = 0; i < N * 3; i += 3) {
      for (let k = 0; k < 3; k++) { const v = clamp(p[i + k] - q[i + k], -cap, cap); q[i + k] = p[i + k]; p[i + k] += v * 0.9997; }
      p[i + 1] -= G * H * H;
    }
    this.muscles();
    for (let it = 0; it < 2; it++) { for (const [a, b, lo, hi] of this.bones) this.bone(a, b, lo, hi); this.joints(); this.torso(); }
    // The snow: nothing goes into it, and it holds back whatever slides along it.
    for (let i = 0; i < N; i++) {
      if (!rad[i]) continue;
      const j = i * 3, nx = gn[j], ny = gn[j + 1], nz = gn[j + 2], pen = rad[i] - ((p[j] - this.gx[i]) * nx + (p[j + 1] - this.gh[i]) * ny + (p[j + 2] - this.gz[i]) * nz);
      if (pen <= 0) continue;
      const vx = p[j] - q[j], vy = p[j + 1] - q[j + 1], vz = p[j + 2] - q[j + 2], vn = vx * nx + vy * ny + vz * nz;
      p[j] += nx * pen; p[j + 1] += ny * pen; p[j + 2] += nz * pen;
      this.hit = Math.max(this.hit, -vn / H); this.touched[i] = Math.max(this.touched[i], -vn / H, 0);
      const push = Math.max(pen, -vn); let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz; const t = Math.hypot(tx, ty, tz) || 1, hold = Math.min(t, GRIP[i] * dug * push) / t;
      p[j] -= tx * hold; p[j + 1] -= ty * hold; p[j + 2] -= tz * hold;
      // (Soft: it gives back only a little of what hits it.)
      const back = vn < 0 ? vn * (i === BELLY ? 0.25 : 0.1) : 0; q[j] = p[j] - (tx * (1 - hold) - back * nx); q[j + 1] = p[j + 1] - (ty * (1 - hold) - back * ny); q[j + 2] = p[j + 2] - (tz * (1 - hold) - back * nz);
    }
  }
  bone(a, b, lo, hi) {
    const p = this.p, i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], l = Math.hypot(dx, dy, dz) || 1e-6, want = l < lo ? lo : l > hi ? hi : l;
    if (want === l) return;
    const k = (l - want) / l / (1 / MASS[a] + 1 / MASS[b]), ka = k / MASS[a], kb = k / MASS[b];
    p[i] += dx * ka; p[i + 1] += dy * ka; p[i + 2] += dz * ka; p[j] -= dx * kb; p[j + 1] -= dy * kb; p[j + 2] -= dz * kb;
  }
  // Point i shoved by k along d, and point j the other way, by their masses.
  shove(i, j, d, k) {
    const p = this.p, wi = 1 / MASS[i], wj = 1 / MASS[j], a = (k * wi) / (wi + wj), b = (k * wj) / (wi + wj);
    p[i * 3] += d.x * a; p[i * 3 + 1] += d.y * a; p[i * 3 + 2] += d.z * a; p[j * 3] -= d.x * b; p[j * 3 + 1] -= d.y * b; p[j * 3 + 2] -= d.z * b;
  }
  along(a, b, d) { const p = this.p; return (p[a * 3] - p[b * 3]) * d.x + (p[a * 3 + 1] - p[b * 3 + 1]) * d.y + (p[a * 3 + 2] - p[b * 3 + 2]) * d.z; }
  // Knees point forwards and elbows back; thighs don't go far behind, nor arms; the head stays up on its neck;
  // and arms and legs keep out of the belly.
  joints() {
    const { x, y, z, L, p } = this;
    for (const k of [0, 1]) {
      const mid = (this.along(KN[k], HIP[k], z) - this.along(AN[k], KN[k], z)) / 2; if (mid < 0.02) { this.shove(KN[k], HIP[k], z, (0.02 - mid) * 0.5); this.shove(KN[k], AN[k], z, (0.02 - mid) * 0.5); }
      const el = (this.along(SH[k], EL[k], z) - this.along(EL[k], HA[k], z)) / 2; if (el < -0.12 * this.S) this.shove(EL[k], HA[k], z, (el + 0.12 * this.S) * 0.3);
      const th = this.along(KN[k], HIP[k], z), high = this.along(KN[k], HIP[k], y); if (th < -L.th * 0.6) this.shove(KN[k], HIP[k], z, -L.th * 0.6 - th); if (high > L.th * 0.5) this.shove(KN[k], HIP[k], y, L.th * 0.5 - high);
      const s = k ? 1 : -1, out = this.along(KN[k], HIP[k], x) * s, wide = L.th * 0.75; if (out < -L.th * 0.25) this.shove(KN[k], HIP[k], x, s * (-L.th * 0.25 - out)); else if (out > wide) this.shove(KN[k], HIP[k], x, s * (wide - out));
      const arm = this.along(EL[k], SH[k], z); if (arm < -L.up * 0.6) this.shove(EL[k], SH[k], z, -L.up * 0.6 - arm);
      for (const i of [EL[k], HA[k], KN[k], AN[k]]) {
        const dx = p[i * 3] - p[21], dy = p[i * 3 + 1] - p[22], dz = p[i * 3 + 2] - p[23], d = Math.hypot(dx, dy, dz), r = this.rad[BELLY] * 0.85;
        if (d < r && d > 1e-5) this.shove(i, BELLY, a4.set(dx / d, dy / d, dz / d), r - d);
      }
    }
    const up = this.along(HEAD, NECK, y); if (up < L.head * 0.62) this.shove(HEAD, NECK, y, L.head * 0.62 - up);
  }
  // At first they fling their arms up and try to save themselves; then they go limp.
  muscles() {
    const k = 0.012 * Math.max(0, 1 - this.t / 0.7), { x, y, z, L } = this;
    const pull = (i, base, dx, dy, dz, s) => { a4.set(0, 0, 0).addScaledVector(x, dx - this.along(i, base, x)).addScaledVector(y, dy - this.along(i, base, y)).addScaledVector(z, dz - this.along(i, base, z)); const l = a4.length(); if (l > 1e-5) this.shove(i, base, a4.divideScalar(l), l * s); };
    if (k > 0) for (const i of [0, 1]) { const s = i ? 1 : -1, a = this.t * 15 + i * 2; pull(HA[i], SH[i], s * L.up, L.up * (0.9 + 0.5 * Math.sin(a)), L.fore * (0.5 + 0.7 * Math.cos(a)), k); }
    pull(HEAD, NECK, 0, L.head, 0, 0.004);   // (a stiff-ish neck, always)
  }

  // The rig, put as the points lie.
  apply(rig) {
    const { p, x, y, z, m, S } = this, at = (i, o) => o.fromArray(p, i * 3);
    this.frame(); m4.makeBasis(x, y, z); this.R.setFromRotationMatrix(m4);
    rig.root.quaternion.copy(this.R); at(PEL, a1); rig.root.position.copy(a1).addScaledVector(y, -m.hipsY * S);
    rig.hips.position.set(0, m.hipsY, 0); rig.hips.rotation.set(0, 0, 0); rig.torso.rotation.set(0, 0, 0); rig.neck.position.y = m.T * 0.93;
    q2.copy(this.R).invert();
    rig.head.quaternion.setFromUnitVectors(UP, at(HEAD, a1).sub(at(NECK, a2)).normalize().applyQuaternion(q2));
    for (const k of [0, 1]) {
      this.aim(rig.arms[k].shoulder, rig.arms[k].elbow, SH[k], EL[k], HA[k], 1); rig.arms[k].hand.rotation.set(0, 0, 0);
      this.aim(rig.legs[k].hip, rig.legs[k].knee, HIP[k], KN[k], AN[k], -1); rig.legs[k].ankle.rotation.set(0.25, 0, 0);
    }
  }
  // A limb: its upper bone from a to b, twisted so that its joint folds toward c. fold: which way it folds (+1 forward, -1 back).
  aim(upper, joint, a, b, c, fold) {
    const p = this.p, u = a1.fromArray(p, b * 3).sub(a2.fromArray(p, a * 3)).normalize().applyQuaternion(q2), l = a3.fromArray(p, c * 3).sub(a2.fromArray(p, b * 3)).normalize().applyQuaternion(q2);
    // (Its frame: -y down the bone; +z, the side it folds toward, as near to that as it goes. Nearly straight, just forward.)
    const s = a2.copy(l).addScaledVector(u, -l.dot(u)), bent = s.length(); s.multiplyScalar(fold);
    a4.set(0, 0, 1); a4.addScaledVector(u, -a4.dot(u)); s.addScaledVector(a4, Math.max(0, 0.25 - bent)).normalize();
    const down = u.negate(); m4.makeBasis(a4.crossVectors(down, s), down, s); upper.quaternion.setFromRotationMatrix(m4);
    joint.quaternion.setFromUnitVectors(DOWN, l.applyQuaternion(q1.copy(upper.quaternion).invert()));
  }
}
export { TOTAL as RAG_MASS };
