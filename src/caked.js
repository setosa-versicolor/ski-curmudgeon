// The snow a fall leaves on somebody, and where: thick on whatever hit the ground, and a dusting of spray on the rest of them. Face first, and it's
// only his front; over and over, and it's all of him.
//
// (And on the Hoos, and friends, who're dressed-up Hoos: hoo.js. m: their measurements. Theirs is all packed in one array, for the one mesh each of
// them is.)
//
// Each part of him (his head, his middle, each half of an arm or a leg, his feet) has it front, back, left and right, at the bottom of it and at
// the top: 0 none, to 1. What's drawn on him looks up its own (gpumats.js: coverOn), wherever it is on that part.
import * as THREE from 'three';

export const SPRAY = 0.36;   // (on all of him, as soon as he's down)
const Q = new THREE.Quaternion(), D = new THREE.Vector3(), M = new THREE.Matrix4(), clamp = (v) => Math.max(0, Math.min(1, v));
const SIDES = ['x', 'y', 'z', 'w'];   // front, back, left, right

export class Caked {
  constructor(rig, m = null) {
    this.parts = []; this.of = new WeakMap(); this.places = new WeakMap(); this.most = 0;
    const part = (o, y0, y1, low = new THREE.Vector4(0, 0, 0, 0), high = new THREE.Vector4(0, 0, 0, 0)) => { const p = { o, y: new THREE.Vector2(y0, y1), low, high }; this.parts.push(p); this.of.set(o, p); return p; };
    const torso = this.torso = m ? part(rig.torso, m.T * 0.08, m.T * 0.9) : part(rig.torso, 0.05, 0.7), head = m ? part(rig.head, 0, m.headR * 1.7) : part(rig.head, 0, 0.45), A = {}, L = {};
    part(rig.hips, -1, 1, torso.low, torso.low);
    for (const a of rig.arms) A[a.side ?? a.s] = [part(a.shoulder, m ? -m.upperArm : -0.45, 0), part(a.elbow, m ? -m.foreArm : -0.45, 0)];
    for (const l of rig.legs) L[l.side ?? l.s] = [part(l.hip, m ? -m.thigh : -0.44, 0), part(l.knee, m ? -m.shin : -0.43, 0), part(l.ankle, -1, 1)];
    // What each of the ragdoll's points is on, and how far up it (0 to 1). (In its order: ragdoll.js; a Hoo's, hoorag.js.)
    const arm = (s) => [[[A[s][0], 0], [A[s][1], 1]], [[A[s][1], 0]]], leg = (s) => [[[L[s][0], 0], [L[s][1], 1]], [[L[s][1], 0], [L[s][2], 0.5]], [[L[s][2], 0.5]]], up = (s) => [[torso, 1], [A[s][0], 1]], down = (s) => [[torso, 0], [L[s][0], 1]];
    this.points = [[[torso, 0]], [], [], [], up(-1), up(1), down(-1), down(1), [], [[head, 0.5]], [[head, 0.2]], ...arm(-1), ...arm(1), ...leg(-1), ...leg(1), ...Array.from({ length: 32 }, (_, i) => [[torso, (i >> 3) / 3]])];
    if (m) { const pair = (f) => [f(-1), f(1)], [el, ha] = [0, 1].map((k) => pair((s) => arm(s)[k])), [kn, an] = [0, 1].map((k) => pair((s) => leg(s)[k])); this.points = [[[torso, 0]], [], up(-1), up(1), down(-1), down(1), [], [[torso, 0.35]], [[head, 0.5]], ...el, ...ha, ...kn, ...an]; this.packed = new Float32Array((this.parts.length + 1) * 8); }   // (the one over: nothing sticks to it)
    this.lying = [[torso, 0], [torso, 1], [L[-1][0], 0.5], [L[1][0], 0.5], [L[-1][1], 0.5], [L[1][1], 0.5]];
  }
  // (His hips' is his middle's: not twice.)
  each(f) { const done = new Set(); this.most = 0; for (const p of this.parts) for (const v of [p.low, p.high]) if (!done.has(v)) { done.add(v); for (const k of SIDES) this.most = Math.max(this.most, v[k] = clamp(f(v[k]))); } }
  // All over: this much; at least this much; this much of what there was; this much less.
  set(v) { this.each(() => v); }
  dust(v) { this.each((a) => Math.max(a, v)); }
  shed(k) { this.each((a) => a * k); }
  wear(d) { if (this.most > 0) this.each((a) => a - d); }
  // The ground's against these (each [a part, how far up it]), that way from him (down, in the world): so much of it sticks, and so far round (0 to 1: how deep it is).
  press(on, down, much, round) {
    for (const [p, h] of on) {
      D.copy(down).applyQuaternion(p.o.getWorldQuaternion(Q).invert()); const end = 1 - Math.hypot(D.x, D.z), wrap = 0.2 + 0.7 * clamp(round);
      [D.z, -D.z, -D.x, D.x].forEach((c, i) => { const k = much * clamp((c + wrap + end * 0.7) / (1 + wrap)); for (const [v, near] of [[p.low, 1 - 1.4 * Math.max(0, h - 0.5)], [p.high, 1 - 1.4 * Math.max(0, 0.5 - h)]]) { v[SIDES[i]] = Math.max(v[SIDES[i]], k * near); this.most = Math.max(this.most, v[SIDES[i]]); } });
    }
  }
  // Which part something's on (what flaps about in the wind's on his middle), and where it is on it.
  partOf(o) { let p = this.of.get(o); if (!p) { let q = o.parent; while (q && !this.of.has(q)) q = q.parent; this.of.set(o, p = q ? this.of.get(q) : this.torso); } return p; }
  place(o) { let m = this.places.get(o); if (!m) this.places.set(o, m = new THREE.Matrix4()); return m.multiplyMatrices(M.copy(this.partOf(o).o.matrixWorld).invert(), o.matrixWorld); }
  // (Packed: the bottom of each part, and the top.)
  pack() { this.parts.forEach((p, i) => { p.low.toArray(this.packed, i * 8); p.high.toArray(this.packed, i * 8 + 4); }); }
  // Where a corner of a Hoo is, for looking up what's on it: which part, how far up that, and which way out from the middle of it. (at: in the world, at rest.)
  corner(o, at, bare) {
    if (bare) return [this.parts.length, 0, 0, 0];
    const p = this.partOf(o), v = D.copy(at).applyMatrix4(M.copy(p.o.matrixWorld).invert()), r = Math.hypot(v.x, v.z) || 1, near = clamp(r / 0.06) / r, t = clamp((v.y - p.y.x) / (p.y.y - p.y.x));
    return [this.parts.indexOf(p), t * t * (3 - 2 * t), v.x * near, v.z * near];
  }
  // How much there is there (as the graphics card works it out for itself: gpumats.js).
  at(p, { x, y, z }) {
    const r = Math.hypot(x, z) || 1, near = clamp(Math.hypot(x, z) / 0.06), u = x / r, v = z / r, w = [Math.max(v, 0) ** 2, Math.max(-v, 0) ** 2, Math.max(-u, 0) ** 2, Math.max(u, 0) ** 2].map((k) => 0.25 + (k - 0.25) * near), t = clamp((y - p.y.x) / (p.y.y - p.y.x)), up = t * t * (3 - 2 * t);
    return SIDES.reduce((s, k, i) => s + w[i] * (p.low[k] + (p.high[k] - p.low[k]) * up), 0);
  }
}
