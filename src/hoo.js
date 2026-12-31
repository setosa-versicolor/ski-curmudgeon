// The Hoos who race: how they look, and how they move. (How they ski: race.js; how they fall: hoorag.js; how they're
// built: hoobody.js.)
//
// Every joint chases its target on a spring, so they settle with weight; hair, scarf ends, pompoms and hats swing after.
// Knocked down, the joints go wherever the ragdoll has them; getting up, they're eased from there back into a pose.
import * as THREE from 'three/webgpu';
import { HooBody, Spring, clamp } from './hoobody.js';
import { SPRAY } from './caked.js';
import { skiGeometry, poleGeometry } from './skis.js';

const SCALE = 1.35, FAR = 70;   // (FAR: beyond this, no swinging pompoms)
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

// What they wear, in the order of race.js's FIELD. skis: their colour; pitch: how high they squeal.
export const LOOKS = [
  { skis: '#2f6bd0', pitch: 1.1, body: { height: 1.08, girth: 0.86, shape: 'slim' }, skin: '#e3a982', eyes: '#3a5a8a', brow: '#3a2a1a',
    outfit: { top: ['greatcoat', { color: '#2b4f9a', trim: '#f2c14e', civil: true }], legs: ['trousers', { color: '#22386a', stripe: '#d8433a' }], feet: 'shiny', hands: ['gloves', { color: '#f4f2ea' }], neck: ['scarf', { a: '#d8433a', b: '#f4efe4' }], hair: ['tuft', { color: '#3a2a1a' }], headwear: ['earmuffs', { muff: '#d8433a', band: '#22386a' }] } },
  { skis: '#1f2f5c', pitch: 0.75, body: { height: 1.16, girth: 1.32, shape: 'barrel', head: 1.04 }, skin: '#eebfa0', eyes: '#3a5a8a', brow: '#5a3a22',
    outfit: { top: 'greatcoat', legs: 'trousers', feet: 'shiny', hands: 'gloves', hair: 'tuft', headwear: 'helmet', face: 'moustache' } },
  { skis: '#7a4a9e', pitch: 1.25, body: { height: 0.86, girth: 1.12, shape: 'pear', head: 1.06 }, skin: '#f6d3b8', eyes: '#2f7f7a', brow: '#c8c0b8',
    outfit: { top: ['sweater', { color: '#7a4a9e', buttons: '#f4efe4' }], legs: ['stockings', { a: '#f4efe4', b: '#3fa7a0' }], feet: ['curly', { color: '#7a2a2a' }], hands: ['mittens', { color: '#3fa7a0' }], neck: ['scarf', { a: '#3fa7a0', b: '#f4efe4' }], hair: ['spiral', { color: '#dcd6cf' }] } },
  { skis: '#e07a2e', pitch: 1.35, body: { height: 0.96, girth: 0.95, shape: 'pear' }, skin: '#9b6444', eyes: '#6a4a2a', brow: '#2a1c12',
    outfit: { top: ['sweater', { color: '#e07a2e', buttons: '#fff3e6' }], legs: ['stockings', { a: '#f2c14e', b: '#c8423a' }], feet: 'curly', hands: ['mittens', { color: '#c8423a' }], neck: ['scarf', { a: '#c8423a', b: '#f2c14e' }], hair: ['spiral', { color: '#3a2a1a' }], headwear: ['earmuffs', { muff: '#f7f2ea', band: '#c8423a' }] } },
  { skis: '#e98aa8', pitch: 0.9, body: { height: 1.05, girth: 1.38, shape: 'pear', head: 1.02 }, skin: '#f4c7a2', eyes: '#5a3a22', brow: '#d9d4cc',
    outfit: { top: ['sweater', { color: '#e98aa8', buttons: '#fff3e6' }], legs: ['stockings', { a: '#fff3e6', b: '#e98aa8' }], feet: 'curly', hands: ['mittens', { color: '#fbfaf6' }], hair: ['tuft', { color: '#d9d4cc' }], headwear: 'toque', face: ['moustache', { color: '#d9d4cc' }] } },
  { skis: '#f2c14e', pitch: 1.6, body: { height: 0.78, girth: 0.88, shape: 'round', head: 1.12 }, skin: '#f2c9a5', eyes: '#4a8a3a', brow: '#a83a2a',
    outfit: { top: ['sweater', { color: '#4f8a3a', buttons: '#f2c14e' }], legs: ['stockings', { a: '#ffffff', b: '#4f8a3a' }], feet: ['curly', { color: '#2a3a5a' }], hands: ['mittens', { color: '#f2c14e' }], neck: ['scarf', { a: '#f2c14e', b: '#4f8a3a' }], hair: ['tuft', { color: '#a83a2a' }], headwear: ['bobble', { color: '#f2c14e', pom: '#ffffff' }] } },
  { skis: '#7a5a3a', pitch: 0.65, body: { height: 1.2, girth: 1.18, shape: 'round' }, skin: '#c98a62', eyes: '#6a4a2a', brow: '#d8642a',
    outfit: { top: ['greatcoat', { color: '#6b4527', trim: '#f4efe4', civil: true }], legs: ['trousers', { color: '#4a3a6a', stripe: '#d8642a' }], feet: 'shiny', hands: ['mittens', { color: '#d8642a' }], neck: ['scarf', { a: '#d8642a', b: '#4a3a6a' }], hair: ['tuft', { color: '#d8642a' }], headwear: ['bobble', { color: '#4a3a6a', pom: '#d8642a' }], face: ['moustache', { color: '#d8642a' }] } },
];

// Everyone's skis and poles: two draws for the lot. (Each is moved as an object of its own, by whoever has it: skis.js, flying off and all.)
export class HooGear {
  constructor(scene, n) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05 });
    this.sets = [];
    this.skis = new THREE.InstancedMesh(skiGeometry('#ffffff', '#ffffff'), mat, n * 2); this.poles = new THREE.InstancedMesh(poleGeometry(), mat, n * 2);
    for (const m of [this.skis, this.poles]) { m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    this.m4 = new THREE.Matrix4(); this.none = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  add(colour) {
    const k = this.sets.length, two = () => [0, 1].map(() => { const o = new THREE.Object3D(); o.visible = false; return o; }), set = { skis: two(), poles: two() }, c = new THREE.Color(colour), w = new THREE.Color('#ffffff');
    for (const i of [0, 1]) { this.skis.setColorAt(k * 2 + i, c); this.poles.setColorAt(k * 2 + i, w); }
    this.sets.push(set); return set;
  }
  sync() {
    for (const [name, mesh] of [['skis', this.skis], ['poles', this.poles]]) {
      this.sets.forEach((s, k) => s[name].forEach((o, i) => mesh.setMatrixAt(k * 2 + i, o.visible ? this.m4.compose(o.position, o.quaternion, o.scale) : this.none)));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

const DOWN = new THREE.Vector3(0, -1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion();
const VALUES = ['hipY', 'hipZ', 'torsoX', 'torsoY', 'torsoZ', 'headX', 'headY', 'headZ', 'squash', 'smile', 'mouth', 'brow', 'hairUp', 'eyeX', 'eyeY', 'lid', ...['L', 'R'].flatMap((s) => ['shX', 'shY', 'shZ', 'el', 'wr', 'thX', 'thZ', 'kn'].map((j) => j + s))];

export class Hoo extends HooBody {
  // look, set: somebody else's looks, on skis there are already (pals.js).
  constructor(i, scene, gear, look = LOOKS[i % LOOKS.length], set = null) {
    super(look, i + 1);
    this.gear = set ?? gear.add(look.skis); this.pitch = look.pitch; this.scale = SCALE; this.girth = look.body.girth;
    this.rig = { root: this.root, hips: this.hips, torso: this.torso, neck: this.neck, head: this.head, arms: this.arms, legs: this.legs };
    this.root.scale.setScalar(SCALE); this.root.rotation.order = 'YXZ'; scene.add(this.root);
    this.S = {}; for (const k of VALUES) this.S[k] = new Spring(0, /^(thX|kn)/.test(k) ? 260 : k.startsWith('eye') ? 400 : k === 'squash' ? 200 : 120, k === 'squash' ? 0.4 : 0.62);
    this.joints = [this.hips, this.torso, this.head, ...this.arms.flatMap((a) => [a.shoulder, a.elbow, a.hand]), ...this.legs.flatMap((l) => [l.hip, l.knee, l.ankle])];
    this.snap = this.joints.map(() => new THREE.Quaternion()); this.snapAt = new THREE.Vector3(); this.snapQ = new THREE.Quaternion(); this.snapHip = new THREE.Vector3();
    this.t = i * 1.7; this.style = i; this.seed = i * 2.39; this.yaw = 0; this.near = 0; this.prevPos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.acc = new THREE.Vector3();
    this.reset();
  }
  reset() { this.blend = 1; this.knocked = 0; this.jolt = 0; this.joltDir = 0; this.airK = 0; this.happy = 0; this.rank = 0; this.starK = 0; this.yodel = 0; this.afoot = false; for (const k in this.S) { this.S[k].v = this.S[k].vel = 0; } this.S.lid.v = 1; this.prevPos.set(0, 0, 0); this.snowed((c) => c.set(0)); }
  // What's on them of the snow they've fallen in, changed. (As Chuck's does: caked.js.)
  snowed(f) { f(this.caked); this.caked.pack(); }

  // A pose's targets, before anything's going on.
  base() {
    const P = this.P ??= {}; for (const k of VALUES) P[k] = 0;
    P.torsoX = 0.04; P.smile = 0.6; P.lid = 1; P.shXL = P.shXR = 0.05; P.shZL = -0.18; P.shZR = 0.18; P.elL = P.elR = -0.25;
    this.wide = 0; return P;
  }
  crouch(P, c, spread = 0) { for (const s of ['L', 'R']) { P['thX' + s] = -c; P['kn' + s] = c + Math.asin(clamp((this.m.thigh * Math.sin(c)) / this.m.shin, -1, 1)); P['thZ' + s] = (s === 'L' ? -1 : 1) * spread; } }

  // On skis, this frame (sk: HooSkis, race.js): body, then skis and poles.
  ski(dt, sk) {
    const s = sk.s, sp = Math.hypot(s.vx, s.vy), P = this.base(), t = this.t += dt, held = sk.held, turn = clamp(s.lat, -1, 1);
    this.airK += ((s.air ? 1 : 0) - this.airK) * Math.min(1, dt * 9); this.jolt = Math.max(0, this.jolt - dt * 1.6);
    if (this.caked.most > 0) this.snowed((c) => c.wear(dt * (1 / 18 + sp * 0.0045)));   // (it blows off as they go)
    if (held) {
      // At the gate: bouncing on their toes, eyeing the others.
      const b = Math.max(0, Math.sin(t * 5 + this.seed)); this.crouch(P, 0.45 + 0.2 * b); P.torsoX = 0.42; P.headX = -0.35; P.headY = Math.sin(t * 0.8 + this.seed) * 0.7;
      P.shXL = P.shXR = -0.75; P.elL = P.elR = -0.9; P.shZL = -0.3; P.shZR = 0.3; P.brow = -0.3; P.smile = 0.4;
      // (Yodelling: head back, chest out, arms wide.)
      if (this.yodel) { const w = Math.sin(t * 22) * 0.06; this.crouch(P, 0.1); P.torsoX = -0.18; P.headX = -0.4 + w; P.headY = 0; P.mouth = this.yodel === 2 ? 0.8 : 1; P.smile = -0.4; P.brow = 1; P.shXL = P.shXR = -1.3; P.shZL = -1.1; P.shZR = 1.1; P.elL = P.elR = -0.3; }
    } else if (this.happy) this.party(P, t);
    else {
      const c = 0.55 + 0.45 * s.tuck + 0.12 * Math.sin(t * 7 + this.seed) * Math.min(1, sp / 20) + 0.25 * Math.abs(turn);
      this.crouch(P, c, 0.05 + 0.25 * s.plough);
      // Tucked: chest on knees, poles under the arms. Otherwise hands out ahead, leaning out of the turn.
      P.torsoX = 0.42 + 0.55 * s.tuck; P.headX = -0.35 - 0.5 * s.tuck; P.torsoZ = turn * 0.32; P.headZ = turn * 0.12; P.torsoY = -s.steer * 0.25; P.headY = -s.steer * 0.5;
      for (const [q, k] of [['L', -1], ['R', 1]]) { P['shX' + q] = -0.85 - 0.45 * s.tuck; P['el' + q] = -0.75 - 0.75 * s.tuck; P['shZ' + q] = k * (0.42 - 0.3 * s.tuck + 0.25 * Math.max(0, -k * turn)); }
      P.brow = -0.35 * s.tuck; P.smile = 0.75;
      if (s.pole?.k) { const u = s.pole.t / 0.62, d = u < 0.16 ? 0 : u < 0.55 ? (u - 0.16) / 0.39 : 1 - (u - 0.55) / 0.45; P.shXL = P.shXR = -1.5 + 2.1 * d; P.elL = P.elR = -0.7 + 0.5 * d; P.torsoX = 0.3 + 0.5 * d; }
      if (s.air) this.fly(P, t, s);
      // Knocked about: arms windmilling, a leg in the air, eyes popping.
      const j = this.jolt; if (j > 0.05) { for (const [q, k] of [['L', -1], ['R', 1]]) { P['shX' + q] += (-1.6 + Math.sin(t * 16 + k) * 0.9 - P['shX' + q]) * j; P['shZ' + q] += (k * 0.9 - P['shZ' + q]) * j; } P.torsoZ += this.joltDir * 0.5 * j; P[this.joltDir > 0 ? 'thZL' : 'thZR'] += -this.joltDir * 0.45 * j; P.mouth = 0.8 * j; P.smile -= j; P.brow = j; this.wide = j; }
    }
    this.yaw = s.h + Math.PI / 2;
    this.root.position.set(s.x, s.z + 0.055, -s.y);
    this.root.rotation.set(s.pitch * (1 - 0.35 * this.airK) + s.flip, this.yaw, s.roll * 0.85);
    this.pose(dt, P);
    this.placeGear(sk, s);
  }
  // In the air, each has a style of their own.
  fly(P, t, s) {
    const k = smooth(s.airT / 0.25), mix = (n, v) => { P[n] += (v - P[n]) * k; };
    mix('mouth', 0.55); mix('brow', 0.7); mix('hairUp', 0.5);
    const kind = this.style % 4;
    if (kind === 0) { mix('thZL', -0.5); mix('thZR', 0.5); mix('thXL', -0.15); mix('thXR', -0.15); mix('knL', 0.2); mix('knR', 0.2); mix('shXL', -1.6); mix('shXR', -1.6); mix('shZL', -1.3); mix('shZR', 1.3); mix('elL', -0.1); mix('elR', -0.1); mix('torsoX', 0); }   // spread eagle
    else if (kind === 1) { mix('thXL', -1.25); mix('knL', 1.3); mix('thXR', -1.25); mix('knR', 1.3); mix('torsoX', 0.5); }   // tucked right up
    else if (kind === 2) { mix('thXL', -0.75); mix('knL', 0.2); mix('thXR', 0.55); mix('knR', 0.35); mix('shXL', -0.4); mix('shXR', -2); mix('torsoX', 0.1); }   // a daffy
    else { for (const [q, o] of [['L', 0], ['R', 2]]) { mix('shX' + q, -2.4 + Math.sin(t * 18 + o) * 0.5); mix('kn' + q, 0.7 + Math.sin(t * 15 + o) * 0.5); } mix('smile', -0.3); this.wide = k; }   // terrified
  }
  cheer(rank) { if (!this.happy) { this.happy = 0.01; this.rank = rank; } }
  // Home: the first few dance; the rest wave.
  party(P, t) {
    const beat = t * 11, b = Math.abs(Math.sin(beat / 2)), sw = Math.sin(beat / 2);
    this.crouch(P, 0.2 + 0.25 * (1 - b)); P.torsoZ = -sw * 0.14; P.headZ = sw * 0.18; P.smile = 1; P.mouth = 0.3 + 0.3 * b; P.brow = 0.5;
    if (this.rank <= 3) { P.shXL = -2.4 - 0.5 * b; P.shXR = -2.4 - 0.5 * b; P.shZL = -0.5; P.shZR = 0.5; P.elL = P.elR = -0.5; } else { P.shXR = -2.5; P.shZR = 0.55; P.elR = -0.4 + Math.sin(t * 12) * 0.5; }
  }
  land(v) { this.S.squash.vel += Math.min(6, v * 0.6); this.S.hipY.vel -= Math.min(2.5, v * 0.25); }
  knock(hard, nx, ny) { this.jolt = Math.min(1, this.jolt + hard / 5); this.joltDir = Math.sign(nx * Math.cos(this.yaw) - ny * Math.sin(this.yaw)) || 1; }

  // Skis under the boots, wherever the legs have them; a pole from each hand.
  placeGear(sk, s) {
    this.root.updateMatrixWorld(true);
    [this.legs, this.arms].forEach((limbs, which) => limbs.forEach((l, i) => {
      const o = (which ? sk.poles : sk.skis)[i]; o.scale.setScalar(this.gearK ?? 1);   // (gearK: somebody small's are shorter)
      if (!which) { l.ankle.matrixWorld.decompose(v1, o.quaternion, v2); o.position.copy(v1).addScaledVector(v2.set(0, 1, 0).applyQuaternion(o.quaternion), -this.m.foot * SCALE - 0.05); return; }
      l.hand.getWorldPosition(o.position); this.root.getWorldQuaternion(q1);
      const out = (i ? 1 : -1) * (s?.air ? 0.45 : 0.16); o.quaternion.setFromUnitVectors(v2.set(0, -1, 0), v1.set(out, -1, s?.pole?.k ? -0.5 : s?.air ? -0.2 : -0.5 - 0.7 * (s?.tuck ?? 0)).normalize().applyQuaternion(q1));
    }));
  }

  // ---------- down, and up again ----------
  fell() { this.jolt = 0; this.airK = 0; }
  // deep: how deep the snow is there.
  tumble(dt, rag, deep = 0) {
    rag.apply(this.rig); let hit = false;
    this.snowed((c) => { rag.marks((i, v) => { hit ||= v > 1.5; c.press(c.points[i], DOWN, Math.min(0.96, 0.66 + v * 0.035), deep); }); if (hit) c.dust(SPRAY); }); this.t += dt; this.yaw = Math.atan2(rag.z.x, rag.z.z);
    const P = this.base(), S = this.S, st = (k) => S[k].step(P[k], dt); P.mouth = 0.85; P.smile = -0.5; P.brow = 1.1; P.hairUp = 0.8; this.wide = 1;
    if (this.near < FAR) { this.face(dt, st); this.secondary(dt, st('hairUp')); }
    // (The springs take up wherever the ragdoll leaves off.)
  }
  // From wherever they lie to sitting up. (The ragdoll's last pose is kept, and eased out of.)
  freeze() { this.joints.forEach((j, i) => this.snap[i].copy(j.quaternion)); this.snapAt.copy(this.root.position); this.snapQ.copy(this.root.quaternion); this.snapHip.copy(this.hips.position); this.blend = 0; }
  sit(x, y, L) {
    this.afoot = false;
    this.freeze(); const up = v1.set(0, 1, 0).applyQuaternion(this.root.quaternion), front = v2.set(0, 0, 1).applyQuaternion(this.root.quaternion), k = front.y > 0 ? -1 : 1;
    this.yaw = Math.hypot(up.x, up.z) > 0.2 ? Math.atan2(up.x * k, up.z * k) : Math.atan2(front.x, front.z); this.at = [x, L.terrainHeight(x, y) + L.snowDepthAt(x, y) * 0.6, -y]; this.knocked = 1;
  }
  dazed(dt) {
    this.t += dt; const P = this.base(), t = this.t; this.starK = Math.min(1, this.starK + dt * 5);
    // On their bottom, legs out in front, head going round.
    P.thXL = -1.35; P.thXR = -1.35; P.knL = 0.2; P.knR = 0.35; P.thZL = -0.25; P.thZR = 0.25; P.torsoX = 0.15; P.headZ = Math.sin(t * 3) * 0.3; P.headX = Math.cos(t * 3) * 0.2; P.shZL = -0.5; P.shZR = 0.5; P.shXL = P.shXR = 0.3; P.smile = 0.1; P.mouth = 0.25; P.brow = 0.6; P.lid = 0.75;
    this.root.position.set(...this.at); this.root.position.y -= (this.m.hipsY - this.m.legR * 1.6 - 0.05) * SCALE; this.root.rotation.set(0, this.yaw, 0); this.pose(dt, P, 2.6);
  }
  // On foot, off to find their skis: r is where, v how fast (m/s), h which way.
  walk(dt, r, v, h) {
    if (!this.afoot) { this.afoot = true; this.freeze(); this.stride = 0; this.snowed((c) => c.shed(0.6)); }
    this.t += dt; this.starK = Math.max(0, this.starK - dt * 4); this.stride += dt * Math.min(14, 2 + v * 3.2) * (v > 0.25 ? 1 : 0);
    const P = this.base(), k = Math.min(1, v / 1.6), a = Math.sin(this.stride) * 0.75 * k, b = Math.cos(this.stride) * k;
    P.thXL = -a - 0.12; P.thXR = a - 0.12; P.knL = 0.2 + 0.75 * Math.max(0, b); P.knR = 0.2 + 0.75 * Math.max(0, -b); P.shXL = a * 0.8; P.shXR = -a * 0.8; P.elL = P.elR = -0.5; P.torsoX = 0.16 + 0.08 * k; P.torsoZ = Math.sin(this.stride) * 0.06 * k; P.smile = -0.4; P.brow = -0.4;
    P.headY = Math.sin(this.t * 1.1 + this.seed) * 0.6; P.headX = 0.2;   // (looking about for them)
    if (v > 0.25) this.yaw += Math.atan2(Math.sin(h + Math.PI / 2 - this.yaw), Math.cos(h + Math.PI / 2 - this.yaw)) * Math.min(1, dt * 6);
    this.root.position.set(r.x, r.z, -r.y); this.root.rotation.set(0, this.yaw, 0); this.pose(dt, P, 3);
  }
  // Up they jump, and round to face down the hill; their skis are on their feet again by the time they're down.
  hop(dt, k, r, h) {
    this.afoot = false; if (this.knocked) { this.freeze(); this.knocked = 0; this.yaw0 = this.yaw; this.snowed((c) => c.shed(0.85)); for (const m of [...r.skis.skis, ...r.skis.poles]) m.visible = false; }
    this.t += dt; this.starK = Math.max(0, this.starK - dt * 4);
    const P = this.base(), to = h + Math.PI / 2, d = Math.atan2(Math.sin(to - this.yaw0), Math.cos(to - this.yaw0)); this.crouch(P, 0.3 + 0.7 * Math.sin(Math.PI * k)); P.shXL = P.shXR = -2.2 * Math.sin(Math.PI * k); P.elL = P.elR = -0.5; P.torsoX = 0.3; P.smile = 0.5; P.brow = -0.4;
    this.yaw = this.yaw0 + d * smooth(k); this.root.position.set(r.x, r.z, -r.y); this.root.rotation.set(0, this.yaw, 0); this.pose(dt, P, 5);
    if (k > 0.45) { for (const m of [...r.skis.skis, ...r.skis.poles]) m.visible = true; this.placeGear(r.skis, null); }
  }

  // The joints, chasing a pose. rate: how fast a frozen pose lets go (per second).
  pose(dt, P, rate = 4) {
    const S = this.S, st = (k) => S[k].step(P[k], dt), m = this.m;
    this.hips.rotation.set(0, 0, st('hipZ')); this.torso.rotation.set(st('torsoX'), st('torsoY'), st('torsoZ')); this.head.rotation.set(st('headX'), st('headY'), st('headZ'));
    for (const a of this.arms) { const s = a.s < 0 ? 'L' : 'R'; const z = st('shZ' + s); a.shoulder.rotation.set(st('shX' + s), st('shY' + s), z + (this.armOut ? a.s * this.armOut * Math.max(0, 1 - Math.abs(z) / 1.4) : 0)); a.elbow.rotation.set(st('el' + s), 0, 0); a.hand.rotation.set(st('wr' + s), 0, 0); }
    // (Feet flat on the skis; the hips as high as the longer leg holds them.)
    let high = 0;
    for (const l of this.legs) { const s = l.s < 0 ? 'L' : 'R', h = st('thX' + s), z = st('thZ' + s), k = Math.max(0, st('kn' + s)); l.hip.rotation.set(h, 0, z); l.knee.rotation.set(k, 0, 0); l.ankle.rotation.set(clamp(-(h + k), -0.9, 0.7), 0, -z); high = Math.max(high, (m.thigh * Math.cos(h) + m.shin * Math.cos(h + k)) * Math.cos(z)); }
    this.hips.position.set(0, this.knocked ? m.hipsY : m.foot + high + clamp(st('hipY'), -0.1, 0.1), 0);
    const sq = st('squash'); this.belly?.scale.set(1 - sq * 0.6, 1 + sq, 1 - sq * 0.6); this.neck.position.y = m.T * 0.93 * (1 + sq);
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt * rate); const k = smooth(this.blend); this.joints.forEach((j, i) => j.quaternion.copy(q1.copy(this.snap[i]).slerp(j.quaternion, k)));
      if (this.knocked) this.root.position.lerpVectors(this.snapAt, v1.copy(this.root.position), k);
      this.root.quaternion.copy(q1.copy(this.snapQ).slerp(this.root.quaternion, k)); this.hips.position.lerpVectors(this.snapHip, v2.copy(this.hips.position), k);
    }
    if (this.near < FAR) { this.face(dt, st); this.secondary(dt, st('hairUp')); }
  }
  face(dt, st) {
    const smile = st('smile'), mo = st('mouth'), t = this.t;
    const blink = (t % 3.1) < 0.12 ? 0.1 : 1; this.P.eyeX = Math.sin(t * 0.7 + this.seed) * 0.2; this.P.lid = Math.min(this.P.lid, blink);
    this.smile.scale.set(1, mo < 0.2 ? 0.6 + smile * 0.6 : 0.001, 1); this.mouth.scale.set(0.6 + mo * 0.5, Math.max(0.001, mo * 1.2), mo < 0.08 ? 0.001 : 1);
    for (const c of this.cheeks) c.scale.setScalar(0.85 + smile * 0.3);
    if (this.moustache) this.moustache.rotation.z = Math.sin(t * 9) * 0.03;
    const ex = st('eyeX'), l = st('lid'), b = Math.min(this.browMax ?? 9, st('brow'));
    for (const e of this.eyes) { e.look.rotation.set(0, ex, 0); e.lid.rotation.x = -0.6 + (1 - l) * 1.35 - this.wide * 0.3; e.lowLid.rotation.x = 0.2 - smile * 0.25; e.brow.position.y = e.browY + b * 0.03; e.brow.rotation.z = Math.PI / 2 + e.s * (-0.15 + b * 0.25); }
    this.stars.scale.setScalar(Math.max(0.001, this.starK)); this.stars.rotation.y = t * 5;
  }

  // Hair, scarf ends, pompoms and hats lag behind and swing.
  secondary(dt, hairUp) {
    const p = new THREE.Vector3(); this.head.getWorldPosition(p);
    const v = p.clone().sub(this.prevPos).divideScalar(dt); if (this.prevPos.lengthSq() === 0) v.set(0, 0, 0);
    const acc = v.clone().sub(this.vel).divideScalar(dt); this.prevPos.copy(p); this.vel.copy(v);
    this.acc.lerp(acc.clampLength(0, 30), Math.min(1, dt * 20));
    const yaw = this.yaw + this.hips.rotation.y + this.torso.rotation.y + this.head.rotation.y;
    const ax = this.acc.x * Math.cos(yaw) - this.acc.z * Math.sin(yaw), az = this.acc.x * Math.sin(yaw) + this.acc.z * Math.cos(yaw), ay = this.acc.y;
    const tilt = this.head.rotation.z + this.torso.rotation.z, nod = this.head.rotation.x + this.torso.rotation.x;
    for (const h of this.hairLinks) {
      const g = 0.02 + h.k * 0.012;
      h.g.rotation.x = h.x.step(az * g - nod * 0.4 + ay * 0.004 * (h.k + 1) - hairUp * 0.2 * (h.k === 0 ? -1 : 1), dt);
      h.g.rotation.z = h.z.step(-ax * g + tilt * 0.5, dt);
      h.g.scale.y = 1 + hairUp * 0.25;
    }
    for (const tl of this.tails) tl.segs.forEach((sgm, i) => {
      const w = 0.03 * (i + 1);
      sgm.g.rotation.x = sgm.x.step(clamp(-az * w * 0.6 + 0.15 + (i ? 0.08 : 0.35) - nod * 0.3, -0.4, 1.4), dt);
      sgm.g.rotation.z = sgm.z.step(clamp(ax * w * 0.5 - tilt * 0.4 + Math.sin(this.t * 1.7 + i + tl.side) * 0.05, -0.9, 0.9), dt);
    });
    for (const pm of this.poms) {
      pm.pivot.rotation.x = pm.x.step(az * 0.03 - nod * 0.5 + ay * 0.01, dt);
      pm.pivot.rotation.z = pm.z.step(-ax * 0.03 - tilt * 0.6, dt);
    }
    if (this.knob) { this.knob.g.rotation.x = this.knob.x.step(az * 0.02 - nod * 0.6 + ay * 0.01, dt); this.knob.g.rotation.z = this.knob.z.step(-ax * 0.02 - tilt * 0.7, dt); }
    if (this.rig.skirt) this.rig.skirt.rotation.x = clamp(-az * 0.008, -0.15, 0.15);
  }
}
