// Duke: the curmudgeon who used to take P.E., and never stopped. Nobody asked him to help. He's helping.
//
// Bottle green, and most of it shoulder: a back like a barn door going down to not much of a waist, arms he can't quite put down by
// his sides, a jaw to match. A flat top with a fade, kept with a spirit level. A vest that says what he thinks, shorts whatever the
// weather, a whistle, and socks pulled up.
//
// Chuck's joints underneath, as Gert's are (gert.js), so he skis as they do. What he's made with: tailor.js. His head: sdf.js.
import * as THREE from 'three';
import { CharacterRig, mat, limb, undercoat, strandGeometry, furMaterial, footClumps, grow } from './character.js';
import { canvasTexture } from './util3d.js';
import { rgb, add, stitches, tube, ring, ball, metres, shell, at, curve, hand as bareHand, sphereAt, snowball, eyes } from './tailor.js';
import { DUKE, dukeField, sculpt, sphere, ss } from './sdf.js';
import { toGeometry } from './lod.js';

const GREEN = '#2f6e3a', HAIR = '#6b2f12', VEST = '#ef7a1a', SHORTS = '#2a3557', WHITE = '#f3f0e6';
const QUIRKS = { idle: ['tap', 'grumble', 'drum', 'look', 'sniff', 'grumble', 'lookback', 'tap'], walk: ['lookback', 'grumble', 'sneeze'], wade: ['headshake', 'fling', 'sneeze'], run: ['lookback'] };
const UP = new THREE.Vector3(0, 1, 0), OUT = { [-1]: new THREE.Vector3(-0.9, 0.35, 0.2).normalize(), 1: new THREE.Vector3(0.9, 0.35, 0.2).normalize() };

// The fade: how much hair there is (0 to 1). None by the ears, all of it at the top; and a line at the front and temples you could rule by.
const fade = (x, y, z) => Math.max(ss(0.378, 0.386, y + 0.02 * ss(0.1, 0.16, Math.abs(x))), ss(0.072, 0.064, z) * ss(0.17, 0.37, y) * 0.96);

export function dukeHead(size) {
  const geo = toGeometry(sculpt('duke', size)), F = dukeField(), pos = geo.attributes.position.array, n = pos.length / 3, col = new Float32Array(n * 3), aNose = new Float32Array(n);
  const green = rgb(GREEN), pale = rgb('#5c9a55'), rosy = rgb('#96604a'), hair = rgb(HAIR), stubble = rgb('#1d3a24');
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], p = F.parts(x, y, z), c = [...green], to = (t, w) => { for (let k = 0; k < 3; k++) c[k] += (t[k] - c[k]) * w; };
    to(pale, 0.4 * ss(0.1, 0.2, z) * ss(0.4, 0.2, y));
    to(stubble, 0.6 * ss(0.135, 0.085, y) * ss(-0.075, -0.03, y) * ss(-0.03, 0.05, z));                             // five o'clock shadow. It's ten in the morning
    let sock = 0; for (const e of DUKE.eyes) sock = Math.max(sock, ss(0.028, 0.004, sphere(x, y, z, e.c, e.r))); for (let k = 0; k < 3; k++) c[k] *= 1 - sock * 0.45;
    const wn = ss(0.012, -0.002, p.dn); to(rosy, wn * 0.7);
    for (let k = 0; k < 3; k++) c[k] *= 1 - 0.35 * ss(0.026, 0.01, p.dm); to([0.018, 0.02, 0.014], ss(0.015, 0.005, p.dm));
    to(hair, fade(x, y, z)); col.set(c, i * 3); aNose[i] = wn;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aNose', new THREE.BufferAttribute(aNose, 1)); return geo;
}

// His body: [height, how far out to the side, how far out to the front and back], and on that, the muscles.
const BODY = [[-0.2, 0.245, 0.185], [-0.06, 0.262, 0.2], [0.08, 0.252, 0.19], [0.24, 0.292, 0.205], [0.4, 0.372, 0.238], [0.54, 0.425, 0.255], [0.66, 0.415, 0.235], [0.745, 0.33, 0.2], [0.8, 0.235, 0.17], [0.86, 0.17, 0.145]];
const bump = (d, w) => Math.exp(-(d * d) / (w * w));
const skinAt = (y, a, off = 0, k = 1) => {   // (k: how much of the muscle shows through what's over it)
  const [w, d] = at(BODY, y), b = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), f = Math.PI - b;                                                      // (b: round from the front; f: from the back)
  let m = 0.052 * bump(b - 0.52, 0.42) * ss(0.4, 0.475, y) * ss(0.7, 0.58, y);                                       // two pecs, with an edge under them
  m += 0.011 * bump(b - 0.24, 0.17) * (0.5 + 0.5 * Math.cos((y - 0.31) * 50)) * ss(0.02, 0.1, y) * ss(0.42, 0.37, y); // a stomach like a tray of buns
  m += 0.03 * bump(f - 0.95, 0.42) * ss(0.16, 0.36, y) * ss(0.66, 0.5, y) + 0.034 * bump(f - 0.42, 0.34) * ss(0.42, 0.58, y) * ss(0.8, 0.68, y);   // his back: wings, and a yoke
  m -= 0.022 * bump(f, 0.13) * ss(-0.05, 0.1, y) * ss(0.78, 0.6, y) + 0.012 * bump(b, 0.09) * ss(0.05, 0.12, y) * ss(0.7, 0.62, y);                 // a groove down it, and one down the front
  const r = 1 / Math.hypot(Math.sin(a) / w, Math.cos(a) / d) + m * k + off; return [Math.sin(a) * r, y, Math.cos(a) * r];
};
// The top edge of his vest, all the way round: up to the straps, down under the arms, scooped at the back.
const neckline = (a) => { const b = Math.abs(a); return b < 0.78 ? 0.58 + 0.235 * ss(0.1, 0.72, b) : b < 2.36 ? 0.815 - 0.365 * ss(0.84, 1.42, b) * ss(2.3, 1.74, b) : 0.815 - 0.13 * ss(2.42, 2.95, b); };

export class DukeRig extends CharacterRig {
  build(furScale) {
    this.headAt = [0, 0.88, 0.06]; this.girths = [[0.0, 0.26], [0.22, 0.29], [0.45, 0.4], [0.66, 0.41]]; this.armOut = 0.34; this.lampAt = [0, 0.335, 0.0]; this.lampSize = 0.76; this.quirks = QUIRKS;
    const strand = strandGeometry('#17401f', '#5d9d4e'), dark = strandGeometry('#451c0a', '#c9702c');
    const furMat = furMaterial(this.uniforms), headFur = furMaterial(this.headU), coat = undercoat(), skin = mat(GREEN, { map: coat.map, normalMap: coat.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.75 }), face = mat('#ffffff', { vertexColors: true, roughness: 0.75 });
    const V = stitches(), wool = (hex) => mat(hex, { map: V, roughness: 1 }), white = wool(WHITE), orange = wool(VEST), vest = mat(VEST, { roughness: 0.85, side: THREE.DoubleSide }), shorts = mat(SHORTS, { roughness: 0.6, side: THREE.DoubleSide }), tape = mat(WHITE, { roughness: 0.7 }), nail = mat('#d8cf9e', { roughness: 0.4 });
    const shoe = mat('#23262e', { roughness: 0.6 }), rubber = mat('#efece0', { roughness: 0.6 }), steel = mat('#e3e7ea', { metalness: 0.25, roughness: 0.25 });
    this.skinMats = [skin, face, furMat, headFur]; this.bare = [skin, face, shoe];
    const coatOf = { material: furMat, strand }, hairOf = { material: headFur, strand: dark }, own = (o) => { o.userData.own = true; return o; }, fur = (...a) => own(grow(...a));

    // ---- the body of the man ----
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.96; this.root.add(hips);
    const torso = this.torso = new THREE.Group(); torso.rotation.x = 0.16; hips.add(torso);
    add(torso, shell((u, a) => skinAt(-0.2 + 1.06 * u, a), { rows: 44, seg: 80 }), skin);
    add(torso, shell((u, a) => skinAt(-0.12 + (neckline(a) + 0.12) * u, a, 0.017, 0.72), { rows: 40, seg: 120, plain: true }), vest);
    { const edge = []; for (let i = 0; i < 120; i++) { const a = -Math.PI + (i / 120) * Math.PI * 2; edge.push(new THREE.Vector3(...skinAt(neckline(a), a, 0.017, 0.72))); } add(torso, curve(edge, 0.011, 240, true), tape); }
    // On the back of it, his whole philosophy.
    const no = canvasTexture(512, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = WHITE; g.font = '900 236px "Arial Black", Impact, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NO.', w / 2, h / 2 + 12, w * 0.94); });
    add(torso, shell((u, a) => skinAt(0.32 + 0.27 * u, a, 0.025, 0.72), { rows: 28, seg: 40, from: Math.PI - 0.78, wide: 1.56, plain: true }), mat('#ffffff', { map: no, transparent: true, roughness: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })).userData.flat = true;
    // Shorts: a waistband, and the cord he's double knotted.
    add(torso, shell((u, a) => skinAt(-0.215 + 0.25 * u, a, 0.02 + 0.022 * (1 - u)), { rows: 8, seg: 48 }), shorts); { const w = curve(Array.from({ length: 40 }, (_, i) => skinAt(0.035, -Math.PI + (i / 40) * Math.PI * 2, 0.02)), 0.018, 80, true); add(torso, w, tape); }
    for (const s of [-1, 1]) add(torso, curve([skinAt(0.03, s * 0.03, 0.04), skinAt(-0.04, s * 0.13, 0.045), skinAt(-0.12, s * 0.16, 0.05)], 0.007, 10), tape);
    // The whistle, on its cord, where it bounces.
    const cord = [[-2.75, 0.785], [-2.0, 0.81], [-0.95, 0.795], [-0.42, 0.64], [-0.1, 0.45], [0.1, 0.45], [0.42, 0.64], [0.95, 0.795], [2.0, 0.81], [2.75, 0.785]].map(([a, y]) => skinAt(y, a, 0.028)); add(torso, curve(cord, 0.0085, 90, true), mat('#c8202a', { roughness: 0.7 }));
    const whistle = this.whistle = new THREE.Group(); whistle.position.set(...skinAt(0.45, 0, 0.034)); torso.add(whistle); { const drum = add(whistle, new THREE.CylinderGeometry(0.032, 0.032, 0.036, 20), steel, 0, -0.045, 0.012); drum.rotation.z = Math.PI / 2; add(whistle, new THREE.BoxGeometry(0.034, 0.024, 0.07), steel, 0, -0.022, 0.04); add(whistle, new THREE.TorusGeometry(0.012, 0.004, 6, 14), steel, 0, -0.005, 0); }

    // ---- the head ----
    const head = this.head = new THREE.Group(); head.position.set(...this.headAt); torso.add(head);
    const headGeo = dukeHead(2), skull = add(head, headGeo, face), F = dukeField(); this.other = { part: 'duke', head: dukeHead, skull, wool: [[white, [WHITE]], [orange, [VEST]]], eyes: [], sheen: [0.08, 0.17, 0.08], iris: [[0.35, 0.2, 0.07], [0.12, 0.06, 0.02]] };
    const tuskG = new THREE.ConeGeometry(0.0135, 0.05, 10); tuskG.translate(0, 0.012, 0); for (const [x, y, z] of DUKE.tusks) { const t = add(head, tuskG, mat('#f1e6c0', { roughness: 0.35 }), x, y, z); t.rotation.set(0.1, 0, Math.sign(x) * -0.1); }
    eyes(this, DUKE, { iris: '#7a5524', shut: [0.1, 0.18], tilt: 0.34, lid: skin }); this.ears = [];
    // One brow, as near as makes no difference; and ears that have been in a few scrums.
    for (const s of [-1, 1]) {
      const brow = add(head, new THREE.CapsuleGeometry(0.02, 0.095, 4, 10), mat(HAIR), s * 0.077, 0.314, 0.19); brow.rotation.set(0, s * 0.35, Math.PI / 2 + s * 0.26); fur(brow, brow.geometry, Math.round(110 * furScale), { ...hairOf, len: [0.028, 0.045], lie: 0.55, lock: 4, comb: () => OUT[s] });
      const pivot = new THREE.Group(); pivot.position.set(s * 0.196, 0.235, -0.025); pivot.rotation.y = s * 0.5; head.add(pivot);
      add(pivot, ball(0.052, 0.42, 1.1, 0.85, 18), skin, s * 0.014, 0, 0); const curl = add(pivot, new THREE.TorusGeometry(0.037, 0.0135, 8, 20, 4.6), skin, s * 0.032, 0.006, 0); curl.rotation.set(0, Math.PI / 2, 0.4); add(pivot, ball(0.018, 0.6, 1, 1, 10), skin, s * 0.026, -0.044, 0.006);
      this.ears.push({ pivot, side: s, b: 0, bv: 0, e: 0, ev: 0 });
    }
    // The flat top: every hair on end, and all of them the same height, whatever height they start from.
    const T = DUKE.top, bristle = (n, o) => fur(head, headGeo, Math.round(n * furScale), { ...hairOf, lock: 5, mess: 0.3, comb: () => UP, ...o });
    bristle(1500, { len: [0.034, 0.042], lie: 0.96, skip: (p) => p.y < T - 0.012 }); bristle(520, { len: [0.035, 0.05], lie: 0.92, skip: (p) => p.y < T - 0.12 || p.y > T - 0.035 });
    fur(head, headGeo, Math.round(420 * furScale), { material: headFur, strand, len: [0.01, 0.018], lie: 0.7, lock: 4, skip: (p) => { if (fade(p.x, p.y, p.z) > 0.02 || p.y < -0.1) return true; const q = F.parts(p.x, p.y, p.z); return q.dn < 0.014 || q.dm < 0.024 || DUKE.eyes.some((e) => sphere(p.x, p.y, p.z, e.c, e.r) < 0.018); } });
    this.bodySpheres = [sphereAt(torso, 0, 0.12, 0, 0.28), sphereAt(torso, 0, 0.52, 0.0, 0.38), sphereAt(head, 0, 0.22, 0.02, 0.27)];

    // ---- the arms ----
    this.arms = [-1, 1].map((s) => {
      const shoulder = new THREE.Group(); shoulder.position.set(s * 0.38, 0.685, -0.005); torso.add(shoulder);
      add(shoulder, ball(0.158, 0.98, 1.08, 1.02), skin, -s * 0.012, -0.012, 0);                                                                       // a cannonball
      const upper = limb(0.112, 0.082, 0.4, skin, 0.12); shoulder.add(upper); add(shoulder, ball(0.094, 0.9, 1.5, 0.95), skin, 0, -0.235, 0.034); add(shoulder, ball(0.09, 0.95, 1.6, 0.85), skin, 0, -0.21, -0.032);
      fur(shoulder, upper.geometry, Math.round(150 * furScale), { ...coatOf, len: [0.02, 0.036], lie: 0.75 });
      const elbow = new THREE.Group(); elbow.position.y = -0.48; shoulder.add(elbow); const fore = limb(0.09, 0.06, 0.37, skin, 0.3); elbow.add(fore); fur(elbow, fore.geometry, Math.round(260 * furScale), { ...coatOf, len: [0.026, 0.045], lie: 0.72 });
      add(elbow, tube([[0.066, -0.425], [0.077, -0.42], [0.079, -0.36], [0.079, -0.345], [0.07, -0.335]], { seg: 28 }), white); add(elbow, tube([[0.0805, -0.392], [0.0815, -0.385], [0.0815, -0.372], [0.0805, -0.366]], { seg: 28 }), orange);   // sweatbands. (He's never been seen to)
      const { hand, fingers } = bareHand(elbow, s, skin, nail, { palm: [1.18, 1.22, 0.88], thick: 1.36, spread: 0.045 }); shoulder.rotation.z = s * 0.12; if (s > 0) snowball(this, hand);
      return { shoulder, elbow, hand, fingers, side: s, curl: 0.4 };
    });

    // ---- and the legs: he does do legs ----
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * 0.17, 0, 0); hip.rotation.order = 'ZXY'; hips.add(hip);
      const thigh = limb(0.142, 0.094, 0.38, skin, 0.1); hip.add(thigh); fur(hip, thigh.geometry, Math.round(260 * furScale), { ...coatOf, len: [0.024, 0.042], lie: 0.74, skip: (p) => p.y > -0.2 });
      add(hip, tube([[0.178, -0.262], [0.19, -0.258], [0.183, -0.16], [0.17, -0.05], [0.13, 0.05]], { seg: 32 }), shorts); add(hip, tube([[0.192, -0.257], [0.186, -0.16], [0.173, -0.05]], { from: (s * Math.PI) / 2 - 0.16, wide: 0.32, seg: 6 }), tape);
      const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee); add(knee, ball(0.088, 1, 1, 0.8), skin, 0, 0.01, 0.028);
      const shin = limb(0.092, 0.066, 0.34, skin, 0.12); knee.add(shin); add(knee, ball(0.086, 0.92, 1.6, 0.9), skin, 0, -0.15, -0.032);
      add(knee, metres({ geometry: tube([[0.082, -0.43], [0.084, -0.34], [0.108, -0.22], [0.118, -0.13], [0.11, -0.12]], { deep: 1.06, seg: 32 }) }, 0.1, 0.32).geometry, white, 0, 0, -0.012);
      for (const y of [-0.155, -0.195]) add(knee, ring(0.1145 - (y + 0.155) * -0.12, 0.0095, 1.06), orange, 0, y, -0.012);
      const ankle = new THREE.Group(); ankle.position.y = -0.45; knee.add(ankle);
      add(ankle, tube([[0.104, -0.05], [0.106, 0.03], [0.104, 0.1], [0.094, 0.106]], { seg: 28 }), shoe);
      const foot = new THREE.SphereGeometry(0.1, 22, 16); foot.scale(1.16, 0.72, 1.95); foot.translate(0, -0.012, 0.1); add(ankle, foot, shoe); const under = new THREE.CylinderGeometry(0.104, 0.108, 0.036, 28); under.scale(1.12, 1, 1.88); under.translate(0, -0.06, 0.095); add(ankle, under, rubber);
      for (let i = 0; i < 5; i++) add(ankle, new THREE.CapsuleGeometry(0.0075, 0.06, 3, 6), rubber, 0, 0.082 - i * 0.017, 0.103 + i * 0.028).rotation.z = Math.PI / 2;
      { const spot = add(ankle, new THREE.CylinderGeometry(0.03, 0.03, 0.012, 20), rubber, s * 0.104, 0.045, 0); spot.rotation.z = Math.PI / 2; }
      const toes = new THREE.Group(); toes.position.set(0, -0.03, 0.27); ankle.add(toes); add(toes, ball(0.1, 1.12, 0.62, 0.9), rubber, 0, 0.0, 0.012); const cap = new THREE.CylinderGeometry(0.104, 0.108, 0.036, 28); cap.scale(1.1, 1, 0.88); add(toes, cap, rubber, 0, -0.03, 0.012);
      const clumps = footClumps(); ankle.add(clumps); return { hip, knee, ankle, toes, side: s, clumps, toe: 0 };
    });
  }
  sticking() {
    const { head, torso } = this;
    return [[head, 0.02, 0.56, 0.0, 0.11, 0.15], [head, -0.1, 0.55, 0.1, 0.07, 0.5], [head, 0.07, 0.05, 0.2, 0.045, 0.75], [torso, -0.33, 0.72, 0.0, 0.12, 0.25], [torso, 0.34, 0.71, -0.03, 0.11, 0.4], [torso, 0.15, 0.55, 0.3, 0.11, 0.35], [torso, -0.12, 0.14, 0.2, 0.09, 0.65], [torso, 0.16, 0.62, -0.28, 0.12, 0.5], [torso, -0.12, 0.05, -0.2, 0.09, 0.85],
      ...this.arms.map((arm, i) => [arm.elbow, 0, -0.15, 0.09, 0.07, 0.45 + i * 0.3]), ...this.legs.map((leg, i) => [leg.knee, 0, -0.05, 0.1, 0.08, 0.3 + i * 0.35])];
  }
  setNight(on) { for (const m of this.skinMats) m.emissive.set(on ? '#0d2a18' : '#000000'); }
  // Nothing on him so much as wobbles, except the whistle.
  secondary(dt, apparent) { super.secondary(dt, apparent); const [a, b] = this.ears; for (const e of this.ears) e.pivot.rotation.set(0, e.side * 0.5, 0); this.whistle.rotation.set(-Math.max(-0.1, (a.b + b.b) * 0.6), 0, (b.b - a.b) * 0.5); }
}
