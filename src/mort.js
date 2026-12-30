// Mort: the curmudgeon who was asleep. He heard skiing. He has come out in what he was wearing.
//
// The pale green of celery that's been at the back of the fridge, and about as wide: elbows, knees, a neck like a broom handle, and on
// top of it a head that goes on, and on, and then has a chin. Ears that gave up years ago; one lock of hair, carried carefully across
// from the side that still has some; a moustache as sorry for itself as he is. Striped long johns with a flap at the back, one button
// of which he's not been told about. Slippers.
//
// Chuck's joints underneath, as Gert's are (gert.js), so he skis as they do. What he's made with: tailor.js. His head: sdf.js.
import * as THREE from 'three';
import { CharacterRig, mat, limb, undercoat, strandGeometry, furMaterial, footClumps, grow } from './character.js';
import { rgb, add, stitches, tube, ring, ball, metres, shell, at, curve, hand as bareHand, sphereAt, snowball, eyes, leaf } from './tailor.js';
import { MORT, mortField, sculpt, sphere, ss } from './sdf.js';
import { toGeometry } from './lod.js';

const GREEN = '#9dbb76', HAIR = '#6d6458', BLUE = '#35609a', CREAM = '#f1e8d2', PLAID = '#8c2f3c';
const QUIRKS = { idle: ['yawn', 'grumble', 'sniff', 'yawn', 'lookback', 'tap', 'yawn'], walk: ['yawn', 'sneeze', 'lookback'], wade: ['headshake', 'sneeze', 'fling'], run: ['lookback'] };
const DOWN = new THREE.Vector3(0, -1, 0);

export function mortHead(size) {
  const geo = toGeometry(sculpt('mort', size)), F = mortField(), pos = geo.attributes.position.array, n = pos.length / 3, col = new Float32Array(n * 3), aNose = new Float32Array(n);
  const green = rgb(GREEN), pale = rgb('#c3d6a0'), rosy = rgb('#c08a80'), bag = rgb('#6f7a78'), hollow = rgb('#7a9a5c');
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], p = F.parts(x, y, z), c = [...green], to = (t, w) => { for (let k = 0; k < 3; k++) c[k] += (t[k] - c[k]) * w; };
    to(pale, 0.5 * ss(0.5, 0.62, y)); to(hollow, 0.75 * ss(0.06, 0.1, Math.abs(x)) * ss(0.08, 0.16, y) * ss(0.31, 0.24, y) * ss(-0.03, 0.05, z));
    for (const s of [-1, 1]) to(bag, 0.6 * ss(0.066, 0.03, Math.hypot(x - s * 0.066, (y - 0.338) * 1.25)) * ss(0.08, 0.11, z));                  // when did he last sleep? Just now. You woke him
    let sock = 0; for (const e of MORT.eyes) sock = Math.max(sock, ss(0.022, 0.003, sphere(x, y, z, e.c, e.r))); for (let k = 0; k < 3; k++) c[k] *= 1 - sock * 0.4;
    const wn = ss(0.014, -0.004, p.dn); to(rosy, wn * 0.8);
    for (let k = 0; k < 3; k++) c[k] *= 1 - 0.3 * ss(0.022, 0.009, p.dm); to([0.03, 0.035, 0.02], ss(0.013, 0.004, p.dm)); col.set(c, i * 3); aNose[i] = wn;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aNose', new THREE.BufferAttribute(aNose, 1)); return geo;
}

// His body, what there is of it: [height, how far out to the side, to the front, how far forward it is]. (A coat hanger, with a stoop.)
const BODY = [[-0.255, 0.03, 0.03, -0.01], [-0.235, 0.1, 0.075, -0.01], [-0.18, 0.17, 0.12, -0.012], [-0.08, 0.205, 0.148, -0.015], [0.06, 0.18, 0.13, 0], [0.18, 0.158, 0.128, 0.012], [0.34, 0.182, 0.122, 0.0], [0.5, 0.228, 0.124, -0.015], [0.62, 0.272, 0.116, -0.022], [0.69, 0.29, 0.098, -0.02], [0.74, 0.2, 0.086, -0.012], [0.785, 0.105, 0.078, 0], [0.81, 0.082, 0.075, 0.006]];
const skinAt = (y, a, off = 0) => { const [w, d, z] = at(BODY, y), r = 1 / Math.hypot(Math.sin(a) / w, Math.cos(a) / d) + off; return [Math.sin(a) * r, y, Math.cos(a) * r + z]; };

export class MortRig extends CharacterRig {
  build(furScale) {
    this.headAt = [0, 0.93, 0.075]; this.girths = [[0.0, 0.19], [0.22, 0.17], [0.45, 0.2], [0.66, 0.24]]; this.armOut = 0; this.lampAt = [0, 0.51, 0.0]; this.lampSize = 0.6; this.quirks = QUIRKS;
    const strand = strandGeometry('#7a9a58', '#d3e4b0'), wisp = strandGeometry('#4e463c', '#a89b88');
    const furMat = furMaterial(this.uniforms), headFur = furMaterial(this.headU), coat = undercoat(), skin = mat(GREEN, { map: coat.map, normalMap: coat.normal, normalScale: new THREE.Vector2(0.4, 0.4) }), face = mat('#ffffff', { vertexColors: true, roughness: 0.8 });
    const johns = mat('#ffffff', { map: stitches([BLUE, CREAM]), roughness: 1, side: THREE.DoubleSide }), V = stitches(), cream = mat(CREAM, { map: V, roughness: 1 }), blue = mat(BLUE, { map: V, roughness: 1 }), flap = mat(PLAID, { map: V, roughness: 1, side: THREE.DoubleSide });
    const slipper = mat(PLAID, { roughness: 0.95 }), fluff = mat('#f4ead6', { roughness: 1 }), sole = mat('#5b4636', { roughness: 0.9 }), bone = mat('#e9e0c4', { roughness: 0.4 }), nail = mat('#e4e2b4', { roughness: 0.4 });
    this.skinMats = [skin, face, furMat, headFur]; this.bare = [skin, face, slipper];
    const coatOf = { material: furMat, strand }, hairOf = { material: headFur, strand: wisp }, own = (o) => { o.userData.own = true; return o; }, fur = (...a) => own(grow(...a));

    // ---- the long johns, and whoever that is in them ----
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.96; this.root.add(hips);
    const torso = this.torso = new THREE.Group(); torso.rotation.x = 0.16; hips.add(torso);
    add(torso, shell((u, a) => skinAt(-0.255 + 1.065 * u, a), { rows: 44, seg: 56 }), johns); { const c = add(torso, ring(0.088, 0.022, 0.92), cream, 0, 0.805, 0.006); c.rotation.x = 0.1; }
    add(torso, shell((u, a) => skinAt(-0.13 + 0.92 * u, a, 0.007), { rows: 24, seg: 6, from: -0.12, wide: 0.24 }), cream); for (const y of [0.02, 0.17, 0.32, 0.47, 0.62]) { const [x, , z] = skinAt(y, 0, 0.014), b = add(torso, new THREE.CylinderGeometry(0.018, 0.02, 0.012, 16), bone, x, y, z); b.rotation.x = Math.PI / 2; }
    // The flap. Two buttons; one's done up. (Nobody's told him.)
    const wide = 1.5, drop = (u, v) => ss(0.2, 1, u) * ss(0.36, 0.9, v), flapAt = (u, a, off = 0.016) => { const v = (a - Math.PI + wide / 2) / wide, k = drop(u, v), [x, y, z] = skinAt(-0.12 + 0.27 * u, a, off + 0.05 * Math.sin(k * 2.4)); return [x + 0.03 * k * k, y - 0.17 * k * k, z]; };
    add(torso, shell((u, a) => skinAt(-0.09 + 0.225 * u, a, 0.006), { rows: 12, seg: 24, from: Math.PI - 0.66, wide: 1.32 }), skin);
    add(torso, shell((u, a) => flapAt(u, a), { rows: 18, seg: 30, from: Math.PI - wide / 2, wide }), flap); { const a0 = Math.PI - wide / 2, e = []; for (let i = 0; i <= 10; i++) e.push(flapAt(i / 10, a0)); for (let i = 1; i <= 16; i++) e.push(flapAt(1, a0 + (i / 16) * wide)); for (let i = 9; i >= 0; i--) e.push(flapAt(i / 10, a0 + wide)); add(torso, curve(e, 0.009, 120), cream); }
    { const [x, y, z] = flapAt(0.88, Math.PI - wide * 0.42, 0.026), b = add(torso, new THREE.CylinderGeometry(0.019, 0.021, 0.012, 16), bone, x, y, z); b.rotation.x = Math.PI / 2; const [p, q, r] = skinAt(0.13, Math.PI + wide * 0.4, 0.012), c = add(torso, new THREE.CylinderGeometry(0.019, 0.021, 0.012, 16), bone, p, q, r); c.rotation.x = Math.PI / 2; }

    // ---- the head: allow a moment ----
    const head = this.head = new THREE.Group(); head.position.set(...this.headAt); torso.add(head);
    const headGeo = mortHead(2), skull = add(head, headGeo, face), F = mortField(); this.other = { part: 'mort', head: mortHead, skull, wool: [[johns, [BLUE, CREAM]], [cream, [CREAM]], [blue, [BLUE]], [flap, [PLAID]]], eyes: [], sheen: [0.2, 0.24, 0.14], iris: [[0.32, 0.42, 0.45], [0.1, 0.15, 0.2]] };
    const tuskG = new THREE.ConeGeometry(0.011, 0.042, 10); tuskG.translate(0, 0.008, 0); for (const [x, y, z] of MORT.tusks) add(head, tuskG, mat('#efe2ae', { roughness: 0.35 }), x, y, z).rotation.set(0.1, 0, -0.2);
    eyes(this, MORT, { iris: '#6b8a90', shut: [0.42, 0.3], tilt: -0.3, lid: skin, big: 0.9 }); this.ears = [];
    for (const s of [-1, 1]) {
      const brow = add(head, new THREE.CapsuleGeometry(0.013, 0.07, 4, 8), mat(HAIR), s * 0.077, 0.474, 0.152); brow.rotation.set(0, s * 0.4, Math.PI / 2 - s * 0.36); fur(brow, brow.geometry, Math.round(50 * furScale), { ...hairOf, len: [0.03, 0.055], lie: 0.6, lock: 3, comb: () => SAG[s] });
      // Ears: long, soft, and hanging.
      const pivot = new THREE.Group(); pivot.position.set(s * 0.132, 0.405, -0.035); head.add(pivot); const earG = leaf(0.062, 0.31, 0.02), ear = add(pivot, earG, skin); ear.rotation.set(0.1, s * 0.5, s * -2.62); add(ear, leaf(0.04, 0.25, 0.011, 0.014), this.earInner ??= mat('#c79a8c', { roughness: 0.7 }), 0, 0.02, 0);
      fur(ear, earG, Math.round(26 * furScale), { ...hairOf, len: [0.03, 0.05], lie: 0.4, lock: 3, comb: () => UP, skip: (p) => p.y > 0.09 || p.z < 0 });   // (it had to go somewhere)
      this.ears.push({ pivot, side: s, b: 0, bv: 0, e: 0, ev: 0 });
      // Half a moustache, hanging off either side of his nose.
      const tash = add(head, new THREE.CapsuleGeometry(0.012, 0.05, 4, 8), mat(HAIR), s * 0.04, 0.142, 0.162); tash.rotation.set(0.2, 0, s * 0.95); fur(tash, tash.geometry, Math.round(75 * furScale), { ...hairOf, len: [0.06, 0.1], lie: 0.93, lock: 4, mess: 0.4, comb: () => SAG[s] });
    }
    // What's left of his hair: a fringe round the back; and the lock.
    const v = new THREE.Vector3(), back = (p) => p.y > 0.36 && p.y < 0.5 && p.z < 0.03 && (Math.abs(p.x) > 0.07 || p.z < -0.05);
    fur(head, headGeo, Math.round(330 * furScale), { ...hairOf, len: [0.05, 0.1], lie: 0.9, lock: 5, mess: 0.5, comb: () => DOWN, skip: (p) => !back(p) });
    fur(head, headGeo, Math.round((furScale > 1 ? 62 : 110) * furScale), { ...hairOf, len: [0.13, 0.18], lie: 0.985, lock: 6, mess: 0.16, comb: (p, n) => { v.set(1, 0.05, 0.12); return v.addScaledVector(n, -v.dot(n) - 0.12).normalize(); }, skip: (p) => p.y < 0.52 || Math.abs(p.z - 0.05) > 0.034 || p.x > 0.06 });
    fur(head, headGeo, Math.round(260 * furScale), { material: headFur, strand, len: [0.008, 0.016], lie: 0.7, lock: 3, skip: (p) => { if (p.y > 0.45 || p.y < -0.14) return true; const q = F.parts(p.x, p.y, p.z); return q.dn < 0.014 || q.dm < 0.02 || MORT.eyes.some((e) => sphere(p.x, p.y, p.z, e.c, e.r) < 0.016); } });
    this.bodySpheres = [sphereAt(torso, 0, 0.12, 0, 0.2), sphereAt(torso, 0, 0.55, -0.01, 0.22), sphereAt(head, 0, 0.3, 0, 0.22)];

    // ---- arms: mostly elbow ----
    this.arms = [-1, 1].map((s) => {
      const shoulder = new THREE.Group(); shoulder.position.set(s * 0.29, 0.69, -0.012); torso.add(shoulder);
      add(shoulder, ball(0.058), blue); shoulder.add(metres(limb(0.053, 0.044, 0.42, johns, 0.02), 0.05, 0.51)); const elbow = new THREE.Group(); elbow.position.y = -0.48; shoulder.add(elbow); add(elbow, ball(0.055, 1, 1, 1.1), blue, 0, 0, -0.008);
      elbow.add(metres(limb(0.046, 0.04, 0.3, johns, 0.02), 0.045, 0.38)); add(elbow, tube([[0.034, -0.36], [0.047, -0.355], [0.048, -0.31], [0.043, -0.29]], { seg: 24 }), cream); const wrist = limb(0.03, 0.028, 0.12, skin, 0.02); wrist.position.y = -0.33; elbow.add(wrist);
      const { hand, fingers } = bareHand(elbow, s, skin, nail, { palm: [0.78, 1.1, 0.5], thick: 0.76, long: 1.22, spread: 0.028 }); shoulder.rotation.z = s * 0.12; if (s > 0) snowball(this, hand);
      return { shoulder, elbow, hand, fingers, side: s, curl: 0.4 };
    });

    // ---- legs: mostly knee ----
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * 0.165, 0, 0); hip.rotation.order = 'ZXY'; hips.add(hip); add(hip, ball(0.076), blue, -s * 0.015, -0.02, 0.012);
      hip.add(metres(limb(0.075, 0.053, 0.4, johns, 0.03), 0.065, 0.5)); const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee); add(knee, ball(0.069, 1, 1.05, 1), blue, 0, 0, 0.012);
      knee.add(metres(limb(0.054, 0.045, 0.27, johns, 0.1), 0.05, 0.36)); add(knee, tube([[0.036, -0.34], [0.053, -0.335], [0.055, -0.28], [0.05, -0.26]], { seg: 24 }), cream); const shin = limb(0.034, 0.03, 0.14, skin, 0.02); shin.position.y = -0.31; knee.add(shin); fur(knee, shin.geometry.clone().translate(0, -0.31, 0), Math.round(40 * furScale), { ...coatOf, len: [0.018, 0.03], lie: 0.6, lock: 3 });
      const ankle = new THREE.Group(); ankle.position.y = -0.45; knee.add(ankle); add(ankle, ball(0.042, 1, 0.9, 1.1), skin, 0, 0.004, 0);
      const foot = new THREE.SphereGeometry(0.1, 22, 16); foot.scale(0.98, 0.6, 1.95); foot.translate(0, -0.022, 0.1); add(ankle, foot, slipper); const r = add(ankle, new THREE.TorusGeometry(0.062, 0.021, 10, 26).rotateX(Math.PI / 2), fluff, 0, 0.012, 0.012); r.scale.set(1, 1, 1.25); r.rotation.x = 0.2;
      const under = new THREE.CylinderGeometry(0.1, 0.1, 0.022, 28); under.scale(0.96, 1, 1.9); under.translate(0, -0.07, 0.095); add(ankle, under, sole);
      const toes = new THREE.Group(); toes.position.set(0, -0.03, 0.27); ankle.add(toes); add(toes, ball(0.1, 0.94, 0.55, 0.85), slipper, 0, 0, 0.0); const cap = new THREE.CylinderGeometry(0.1, 0.1, 0.022, 28); cap.scale(0.93, 1, 0.82); add(toes, cap, sole, 0, -0.04, 0);
      const pom = add(toes, ball(0.036, 1, 1, 1, 14), fluff, 0, 0.062, -0.03); fur(pom, pom.geometry, Math.round(60 * furScale), { material: furMat, strand: this.pomStrand ??= strandGeometry('#d9ccb0', '#fffaf0'), len: [0.02, 0.034], lie: 0.05, lock: 3 });
      const clumps = footClumps(); ankle.add(clumps); return { hip, knee, ankle, toes, side: s, clumps, toe: 0 };
    });
  }
  sticking() {
    const { head, torso } = this;
    return [[head, 0.02, 0.66, -0.02, 0.09, 0.15], [head, -0.09, 0.58, 0.07, 0.05, 0.55], [head, 0.0, -0.03, 0.14, 0.04, 0.75], [torso, -0.24, 0.72, -0.01, 0.08, 0.25], [torso, 0.24, 0.72, -0.02, 0.08, 0.4], [torso, 0.08, 0.45, 0.1, 0.08, 0.35], [torso, -0.08, 0.1, 0.12, 0.07, 0.65], [torso, 0.09, 0.5, -0.13, 0.08, 0.5], [torso, -0.12, 0.12, -0.12, 0.07, 0.85],
      ...this.arms.map((arm, i) => [arm.elbow, 0, -0.1, 0.045, 0.055, 0.45 + i * 0.3]), ...this.legs.map((leg, i) => [leg.knee, 0, -0.04, 0.06, 0.065, 0.3 + i * 0.35])];
  }
  setNight(on) { for (const m of this.skinMats) m.emissive.set(on ? '#1c2a18' : '#000000'); }
  // His ears do the flapping for all of him.
  secondary(dt, apparent) { super.secondary(dt, apparent); for (const e of this.ears) e.pivot.rotation.set(e.b * 0.9, 0, e.side * (0.12 + Math.max(-0.2, Math.min(1.9, Math.abs(e.b) * 0.55 + e.e * 0.9)))); }
}
const UP = new THREE.Vector3(0, 1, 0), SAG = { [-1]: new THREE.Vector3(-0.55, -0.85, 0.12).normalize(), 1: new THREE.Vector3(0.55, -0.85, 0.12).normalize() };
