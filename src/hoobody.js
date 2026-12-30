// The Hoos of Hooville, as they're built: a BODY dressed from a WARDROBE (cut down from Hooville's townsperson.js).
//
// BODY      a few numbers: height (1: about 1.3 m), girth, shape (pear, barrel, round, slim), head (size). From them come
//           the measurements (bone lengths, thicknesses, the body's outline), and from those the rig.
// WARDROBE  garments are recipes built from the wearer's measurements, so anything fits anybody. A Hoo is a body plus picks.
//
// In Hooville each was some 45 meshes. Here the whole Hoo is one skinned mesh, and every Hoo shares one material, so
// a field of them is a handful of draws: whatever hangs on a joint is stiff, its two colours and which weave it's cut from
// are written on its vertices, and the weaves (knit, twill, fuzz, stripes, a race bib's number) are layers of one texture.
import * as THREE from 'three/webgpu';
import { texture, attribute, varying, mix, int, vec3, vec4, max, dot, length, referenceBuffer } from 'three/tsl';
import { Caked } from './caked.js';
import { cakeWithSnow } from './gpumats.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Spring {
  constructor(v = 0, k = 90, zeta = 0.55) { this.v = v; this.vel = 0; this.k = k; this.c = 2 * Math.sqrt(k) * zeta; }
  step(target, dt) { const n = dt > 1 / 60 ? 3 : 1, h = dt / n; for (let i = 0; i < n; i++) { this.vel += (this.k * (target - this.v) - this.c * this.vel) * h; this.v += this.vel * h; } return this.v; }
}

// ---------- weaves ----------
// Layers of one texture. Red: how much of the first colour's brightness is left; green: how far it's lightened toward
// white; blue: how much of the second colour there is instead.
const PX = 128, WEAVES = ['plain', 'knit', 'cloth', 'fuzz', 'stripe', 'seam', 'check', 'mine'], BIBS = 7;
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
export const knitTex = (a) => ({ weave: 'knit', a, rep: [3, 2] }), fuzzTex = (a) => ({ weave: 'fuzz', a, rep: [1, 1] });
const clothTex = (a) => ({ weave: 'cloth', a, rep: [9, 9] });
export const stripeTex = (a, b, n) => ({ weave: 'stripe', a, b, rep: [1, n / 2] }), seamTex = (a, b) => ({ weave: 'seam', a, b, rep: [1, 1] });
export const checkTex = (a, b, across, up) => ({ weave: 'check', a, b, rep: [across, up] }), mineTex = (a, b) => ({ weave: 'mine', a, b, rep: [1, 1] });
const bibTex = (n, ink) => ({ weave: WEAVES.length + n - 1, a: '#fbfaf4', b: ink, rep: [1, 1] });
function weaves() {
  const c = document.createElement('canvas'); c.width = c.height = PX;
  const g = c.getContext('2d', { willReadFrequently: true }), n = WEAVES.length + BIBS, data = new Uint8Array(PX * PX * 4 * n);
  const line = (style, w, ...pts) => { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const draw = [
    () => {},
    () => { for (let y = 0; y < PX; y += 8) for (let x = 0; x < PX; x += 8) { const cable = (x / 8) % 8 === 3 || (x / 8) % 8 === 4; line(cable ? '#ff4d00' : '#a80000', 1.8, [x + 1, y + 0.5], [x + 4, y + 7.5], [x + 7, y + 0.5]); } },
    () => { for (let k = -PX; k < PX; k += 4) line(k % 8 ? '#d00000' : '#ff1400', 1.5, [k, 0], [k + PX, PX]); },
    () => { for (let i = 0; i < 900; i++) { const x = Math.random() * PX, y = Math.random() * PX, a = Math.random() * 6.28; line(Math.random() < 0.5 ? 'rgba(255,64,0,0.6)' : 'rgba(214,0,0,0.6)', 1, [x, y], [x + Math.cos(a) * 6, y + Math.sin(a) * 6]); } },
    () => { g.fillStyle = '#ff00ff'; g.fillRect(0, 0, PX, PX / 2); },
    () => { for (let k = -PX; k < PX; k += 4) line('#d00000', 1, [k, 0], [k + PX, PX]); g.fillStyle = '#ff00ff'; g.fillRect(PX * 0.72, 0, PX * 0.06, PX); },
    () => { g.fillStyle = '#ff008c'; g.fillRect(0, 0, PX / 2, PX); g.fillRect(0, 0, PX, PX / 2); g.fillStyle = '#ff00ff'; g.fillRect(0, 0, PX / 2, PX / 2); },
    () => { g.fillStyle = '#ff00ff'; g.save(); g.scale(1, 2.6); g.font = '900 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MINE', PX / 2, PX / 5.2 + 1, PX * 0.9); g.restore(); },   // (whose chair it is: pals.js)
    ...Array.from({ length: BIBS }, (_, i) => () => { g.strokeStyle = g.fillStyle = '#ff00ff'; g.lineWidth = 7; g.strokeRect(6, 6, PX - 12, PX - 12); g.font = '900 92px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, PX / 2, PX / 2 + 6); }),
  ];
  draw.forEach((d, k) => { g.fillStyle = '#ff0000'; g.fillRect(0, 0, PX, PX); d(); const px = g.getImageData(0, 0, PX, PX).data; for (let y = 0; y < PX; y++) data.set(px.subarray(y * PX * 4, (y + 1) * PX * 4), (k * PX + PX - 1 - y) * PX * 4); });
  const t = new THREE.DataArrayTexture(data, PX, PX, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
let MAT = null;
function material() {
  if (MAT) return MAT;
  MAT = new THREE.MeshStandardNodeMaterial({ metalness: 0 }); MAT.name = 'hoo';
  const a = varying(attribute('aColor', 'vec3')), b = varying(attribute('aColor2', 'vec3')), k = varying(attribute('aKind', 'vec3'));   // (aKind: weave, roughness, glow)
  const w = texture(weaves(), attribute('uv', 'vec2')).depth(int(k.x.add(0.5))), colour = mix(a.mul(w.r).add(vec3(1).sub(a).mul(w.g)), b, w.b);
  MAT.colorNode = colour; MAT.roughnessNode = k.y; MAT.emissiveNode = colour.mul(k.z);
  // (What a fall's left on them: each has their own, and what's on this part of them on this side of it is all a corner needs. caked.js)
  const at = attribute('aSnow', 'vec4'), on = referenceBuffer('caked', 'vec4', PARTS * 2), i = int(at.x.add(0.5)).mul(2), out = at.zw, side = max(vec4(out.y, out.y.negate(), out.x.negate(), out.x), 0), near = length(out).max(0.001), sides = mix(vec4(0.25), side.mul(side).div(near.mul(near)), near.min(1));
  cakeWithSnow(MAT, mix(dot(on.element(i), sides), dot(on.element(i.add(1)), sides), at.y), 0.08);
  return MAT;
}

// A tube of varying radius along a curve (hair, toe curls, moustaches).
export function taperTube(points, r0, r1, radial = 7) {
  const curve = new THREE.CatmullRomCurve3(points), n = points.length * 2;
  const frames = curve.computeFrenetFrames(n, false), pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) { const a = (j / radial) * Math.PI * 2; pos.push(p.x + r * (Math.cos(a) * N.x + Math.sin(a) * B.x), p.y + r * (Math.cos(a) * N.y + Math.sin(a) * B.y), p.z + r * (Math.cos(a) * N.z + Math.sin(a) * B.z)); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j; idx.push(a, a + radial + 1, a + 1, a + 1, a + radial + 1, a + radial + 2); }
  const uv = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= radial; j++) uv.push(j / radial, i / n);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// A limb sleeve from y = 0 down to y = -len, radius r0 to r1 (open-ended, gently bulging).
function sleeve(len, r0, r1, seg = 14) {
  const pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push(new THREE.Vector2(r0 + (r1 - r0) * u + Math.sin(u * Math.PI) * 0.006, -u * len)); }
  return new THREE.LatheGeometry(pts, seg);
}

// ---------- bodies ----------
// Outline shapes: [radius (x R), height (x torso)] from the hem (just below the hips) to the neck.
const SHAPES = {
  pear: [[0, -0.11], [0.68, -0.09], [0.98, 0.07], [1.06, 0.26], [1.0, 0.48], [0.84, 0.69], [0.62, 0.85], [0.36, 0.96], [0, 1]],
  barrel: [[0, -0.1], [0.78, -0.08], [0.97, 0.08], [1.05, 0.3], [1.06, 0.55], [0.98, 0.76], [0.74, 0.91], [0.4, 0.99], [0, 1]],
  round: [[0, -0.08], [0.6, -0.06], [0.92, 0.1], [1.06, 0.36], [1.02, 0.6], [0.82, 0.82], [0.5, 0.95], [0, 1]],
  vee: [[0, -0.11], [0.56, -0.09], [0.66, 0.05], [0.68, 0.2], [0.84, 0.42], [1.02, 0.64], [0.98, 0.79], [0.66, 0.92], [0.4, 0.98], [0, 1]],
  block: [[0, -0.11], [0.8, -0.09], [0.97, 0.02], [0.95, 0.24], [1.0, 0.5], [1.02, 0.74], [0.82, 0.88], [0.42, 0.97], [0, 1]],
  slim: [[0, -0.1], [0.72, -0.08], [0.9, 0.1], [0.92, 0.35], [0.9, 0.6], [0.82, 0.8], [0.55, 0.94], [0, 1]],
};
export function measure({ height = 1, girth = 1, shape = 'pear', head = 1, arm = 1, leg = 1 } = {}) {
  const h = height, g = girth;
  const m = {
    thigh: 0.21 * h, shin: 0.19 * h, foot: 0.06, R: 0.25 * g, T: 0.54 * (0.6 + 0.4 * h) * (0.9 + 0.1 * g),
    upperArm: 0.22 * (0.55 + 0.45 * h), foreArm: 0.21 * (0.55 + 0.45 * h), armR: 0.05 * Math.sqrt(g) * arm, legR: 0.045 * (0.6 + 0.4 * g) * leg,
    headR: 0.21 * head * (0.9 + 0.1 * h), neck: (0.08 * h) / Math.sqrt(g), hipW: 0.11 * (0.7 + 0.3 * g),
  };
  m.hipsY = m.thigh + m.shin + m.foot;
  m.prof = SHAPES[shape] ?? SHAPES.pear;
  // The body's radius at height y (torso space: 0 at the hips).
  m.rAt = (y) => {
    const v = y / m.T, P = m.prof;
    if (v <= P[0][1]) return 0;
    for (let k = 1; k < P.length; k++) if (v <= P[k][1]) { const [r0, v0] = P[k - 1], [r1, v1] = P[k]; return (r0 + ((r1 - r0) * (v - v0)) / (v1 - v0)) * m.R; }
    return 0;
  };
  m.hem = m.prof[0][1] * m.T;
  m.shoulderY = 0.78 * m.T; m.shoulderX = m.rAt(m.shoulderY) * 0.86 + m.armR * 0.6;
  return m;
}

// ---------- the wardrobe: garment recipes, by slot ----------
// Each: (c, opts) => adds parts. c: { m (measurements), rig (joints), person, mat(opts), mesh(geo, mat, parent), and helpers }.
const WARDROBE = {
  top: {
    sweater(c, { color = '#c8423a', buttons = '#f2c14e' } = {}) {
      const { m, rig } = c;
      rig.belly = c.outline(0.006, c.mat({ map: knitTex(color), roughness: 0.95 }));
      const cuff = c.mat({ map: stripeTex(shade(color, 0.7), color, 8), roughness: 0.95 });
      const hem = c.mesh(new THREE.TorusGeometry(m.rAt(m.hem * 0.4 + 0.01) * 0.96 + 0.01, 0.035, 5, 20), cuff, rig.torso); hem.rotation.x = Math.PI / 2; hem.position.y = m.hem * 0.4;
      c.frontButtons([0.58, 0.38, 0.18], buttons, 0.03);
      c.sleeves(c.mat({ map: knitTex(color), roughness: 0.95 }), cuff);
    },
    // A constable's greatcoat: double-breasted, two rows of brass buttons, a belt and buckle, a
    // high collar, fringed epaulettes, and a skirt flaring from the hips toward the knee.
    greatcoat(c, { color = '#1f2f5c', trim = '#d8b04a', civil = false } = {}) {
      const { m, rig } = c, cloth = c.mat({ map: clothTex(color), roughness: 0.9 }), cloth2 = c.mat({ map: clothTex(color), roughness: 0.9, side: THREE.DoubleSide });
      rig.belly = c.outline(0.012, cloth);
      // The skirt hangs from the hips (not the legs), wide enough for a stride.
      const sk = [], top = m.rAt(0.02) + 0.012, bot = Math.max(top * 1.18, m.hipW + m.legR * 2.6);
      for (let i = 0; i <= 8; i++) { const u = i / 8; sk.push(new THREE.Vector2(top + (bot - top) * u * u * 0.9 + u * 0.02, 0.02 - u * (m.thigh * 0.78))); }
      rig.skirt = c.mesh(new THREE.LatheGeometry(sk, 22), cloth2, rig.hips);
      const wy = m.T * 0.16, belt = c.mesh(new THREE.TorusGeometry(m.rAt(wy) + 0.014, 0.022, 5, 22), c.mat({ color: '#1a120c', roughness: 0.4 }), rig.torso); belt.rotation.x = Math.PI / 2; belt.position.y = wy; belt.scale.set(1, 1, 0.55);
      const buckle = c.mesh(new THREE.BoxGeometry(0.07, 0.055, 0.012), c.mat({ color: trim, metalness: 0.7, roughness: 0.3 }), rig.torso); buckle.position.set(0, wy, m.rAt(wy) + 0.038);
      // A constable's: double-breasted. A townsperson's: one row of big buttons.
      if (civil) c.frontButtons([0.7, 0.5, 0.3], trim, 0.028); else for (const sx of [-1, 1]) c.frontButtons([0.72, 0.56, 0.4, 0.28], trim, 0.022, sx * 0.065, true);
      const col = c.mesh(new THREE.CylinderGeometry(0.095, Math.max(0.1, m.rAt(m.T * 0.93) + 0.012), 0.11, 24, 1, true), cloth2, rig.torso); col.position.y = m.T * 0.93 + 0.055;
      const gold = c.mat({ color: trim, metalness: 0.5, roughness: 0.4 });
      for (const s of civil ? [] : [-1, 1]) {
        const ep = c.mesh(new THREE.BoxGeometry(0.11, 0.022, 0.08), gold, rig.torso); ep.position.set(s * m.shoulderX * 0.82, m.shoulderY + m.armR * 1.25, 0); ep.rotation.z = -s * 0.25;
        for (let k = 0; k < 5; k++) c.mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.04, 4), gold, ep).position.set(s * 0.055, -0.02, -0.03 + k * 0.015);
      }
      c.sleeves(cloth, civil ? c.mat({ map: fuzzTex('#f4efe4'), roughness: 1 }) : c.mat({ map: stripeTex(trim, color, 6), roughness: 0.6 }));
    },
  },
  legs: {
    stockings(c, { a = '#ffffff', b = '#3c6fa8' } = {}) { c.legSleeves(c.mat({ map: stripeTex(a, b, 10) }), 1); },
    trousers(c, { color = '#1f2f5c', stripe = '#d8b04a' } = {}) { c.legSleeves(c.mat({ map: seamTex(color, stripe), roughness: 0.9 }), 1.35); },
  },
  feet: {
    curly(c, { color = '#5b3d27' } = {}) { c.boots(color, true); },
    shiny(c, { color = '#121214' } = {}) { c.boots(color, false, 0.15); },
  },
  hands: {
    mittens(c, { color = '#2f6b33' } = {}) { c.hands('mitten', color); },
    gloves(c, { color = '#f4f2ea' } = {}) { c.hands('glove', color); },
  },
  neck: {
    scarf(c, { a = '#f2c14e', b = '#3fa7a0' } = {}) {
      const { rig, m } = c, mat = c.mat({ map: stripeTex(a, b, 12), side: THREE.DoubleSide, roughness: 0.95 });
      const wrap = c.mesh(new THREE.TorusGeometry(0.095 * (0.8 + 0.2 * m.R / 0.25), 0.045, 6, 16), mat, rig.neck); wrap.rotation.x = Math.PI / 2; wrap.position.y = 0.02; wrap.scale.set(1, 1, 1.25);
      c.mesh(new THREE.SphereGeometry(0.05, 8, 6), mat, rig.neck).position.set(0.05, 0, 0.1);
      c.person.tails = [0, 1].map((k) => {
        const segs = [], base = new THREE.Group(); base.position.set(0.05 + k * 0.03, -0.01, 0.12); rig.neck.add(base);
        let parent = base;
        for (let i = 0; i < 5; i++) {
          const piece = new THREE.Group(); piece.position.y = i ? -0.075 : 0; parent.add(piece);
          c.mesh(new THREE.BoxGeometry(0.075 - i * 0.004, 0.08, 0.012), mat, piece).position.y = -0.04;
          if (i === 4) for (let f = -2; f <= 2; f++) c.mesh(new THREE.BoxGeometry(0.008, 0.035, 0.008), mat, piece).position.set(f * 0.014, -0.095, 0);
          segs.push({ g: piece, x: new Spring(0, 70, 0.35), z: new Spring(0, 70, 0.35) }); parent = piece;
        }
        base.rotation.z = k ? -0.15 : 0.1;
        return { segs, side: k ? 1 : -1 };
      });
    },
  },
  hair: {
    spiral(c, { color = '#f0a13a' } = {}) { c.hairCap(color, true); c.spiral(color); },
    tuft(c, { color = '#7a5a3a' } = {}) { c.hairCap(color, false); },
    none() {},
  },
  headwear: {
    earmuffs(c, { muff = '#f7f2ea', band = '#8a5a9e' } = {}) {
      const { rig, m } = c, R = m.headR, hy = R * 0.81;
      c.mesh(new THREE.TorusGeometry(R * 1.085, 0.012, 5, 20, Math.PI), c.mat({ color: band, metalness: 0.3, roughness: 0.4 }), rig.head).position.y = hy;
      const mm = c.mat({ map: fuzzTex(muff), roughness: 1 });
      c.person.poms = [-1, 1].map((s) => {
        const mf = c.mesh(new THREE.SphereGeometry(R * 0.33, 12, 9), mm, rig.head); mf.position.set(s * R * 1.02, hy, 0); mf.scale.set(0.6, 1, 1);
        const pivot = new THREE.Group(); pivot.position.set(s * R * 1.21, hy, 0); rig.head.add(pivot);
        c.mesh(new THREE.SphereGeometry(R * 0.14, 8, 6), mm, pivot).position.set(s * 0.015, -0.03, 0);
        return { pivot, s, x: new Spring(0, 60, 0.3), z: new Spring(0, 60, 0.3) };
      });
    },
    // A knitted bobble hat, sized to the head, its pompom bouncing on a spring.
    bobble(c, { color = '#d9483b', band = '#f4efe4', pom = '#f4efe4' } = {}) {
      const { rig, m } = c, R = m.headR, knit = c.mat({ map: knitTex(color), roughness: 0.95 });
      for (const h of c.person.hairLinks) h.g.visible = false;
      const g = new THREE.Group(); g.position.set(0, R * 1.18, -R * 0.06); g.rotation.x = -0.15; rig.head.add(g);
      const prof = []; for (let i = 0; i <= 12; i++) { const u = i / 12; prof.push(new THREE.Vector2(R * 0.98 * Math.cos(u * Math.PI * 0.5) * (1 - u * 0.1) + 0.01, -R * 0.05 + Math.sin(u * Math.PI * 0.5) * R * 0.92 + u * u * R * 0.25)); }
      c.mesh(new THREE.LatheGeometry(prof, 20), knit, g);
      const cuff = c.mesh(new THREE.TorusGeometry(R * 0.99, R * 0.1, 5, 20), c.mat({ map: knitTex(band), roughness: 0.95 }), g); cuff.rotation.x = Math.PI / 2; cuff.position.y = -R * 0.02;
      const pv = new THREE.Group(); pv.position.y = R * 1.12; g.add(pv);
      c.mesh(new THREE.SphereGeometry(R * 0.26, 10, 7), c.mat({ map: fuzzTex(pom), roughness: 1 }), pv).position.y = R * 0.14;
      c.person.knob = { g: pv, x: new Spring(0, 45, 0.25), z: new Spring(0, 45, 0.25) };
      for (const e of c.person.eyes) { e.browY = Math.min(e.browY, R * 1.3); e.brow.position.y = e.browY; }
      c.person.browMax = 0.35;
    },
    // A constable's helmet, Seussian: tall and domed, tipped back a little, a star badge, a rim,
    // a brass knob on top that wobbles, a chinstrap.
    helmet(c, { color = '#1f2f5c', badge = '#d8b04a' } = {}) {
      // It sits on the crown, its rim just above the brows, so the face stays clear.
      const { rig, m } = c, R = m.headR;
      for (const h of c.person.hairLinks) h.g.visible = false;   // a spiral of hair tucks away under it
      for (const e of c.person.eyes) { e.browY = R * 1.24; e.brow.position.y = e.browY; }   // brows tucked under the rim
      c.person.browMax = 0.25;
      const g = new THREE.Group(); g.position.set(0, R * 1.42, -R * 0.12); g.rotation.x = -0.2; rig.head.add(g);
      const prof = []; for (let i = 0; i <= 16; i++) { const u = i / 16; prof.push(new THREE.Vector2(R * 0.9 * (1 - Math.pow(u, 2.4)) * (1 + 0.12 * Math.sin(u * Math.PI)), -R * 0.2 + u * R * 1.9)); }
      c.mesh(new THREE.LatheGeometry(prof, 20), c.mat({ color, roughness: 0.35 }), g);
      const rim = c.mesh(new THREE.TorusGeometry(R * 0.92, 0.02, 5, 22), c.mat({ color: shade(color, 0.7), roughness: 0.3 }), g); rim.rotation.x = Math.PI / 2; rim.position.y = -R * 0.19; rim.scale.set(1, 1.12, 1);
      const knob = new THREE.Group(); knob.position.y = R * 1.66; g.add(knob);
      c.person.knob = { g: knob, x: new Spring(0, 80, 0.25), z: new Spring(0, 80, 0.25) };
      const star = new THREE.Shape(); for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, r = k % 2 ? R * 0.1 : R * 0.24; k ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const b = c.mesh(new THREE.ExtrudeGeometry(star, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }), c.mat({ color: badge, metalness: 0.85, roughness: 0.2 }), g);
      b.position.set(0, R * 0.42, R * 0.86); b.rotation.x = -0.35;
      // The chinstrap: from the rim, down past the ears, under the chin.
      const strap = []; for (let i = 0; i <= 12; i++) { const a = Math.PI * (i / 12); strap.push(new THREE.Vector3(-Math.cos(a) * R * 1.0, -R * 0.19 - Math.sin(a) * R * 1.22, Math.sin(a) * R * 0.7 + R * 0.1)); }
      c.mesh(taperTube(strap, 0.007, 0.007, 5), c.mat({ color: '#1a120c', roughness: 0.4 }), g);
    },
    // A baker's toque: a tall, puffed, pleated white hat with a band.
    toque(c, { color = '#fbfaf6' } = {}) {
      const { rig, m } = c, R = m.headR, cloth = c.mat({ color, roughness: 0.9 });
      for (const h of c.person.hairLinks) h.g.visible = false;
      const g = new THREE.Group(); g.position.set(0, R * 1.05, -R * 0.05); g.rotation.x = -0.12; rig.head.add(g);
      const band = c.mesh(new THREE.CylinderGeometry(R * 0.96, R * 0.98, R * 0.42, 28, 1, true), cloth, g); band.position.y = R * 0.1;
      // The puff: a pleated (fluted) lathe, wider at the top, with a domed crown.
      const prof = []; for (let i = 0; i <= 14; i++) { const u = i / 14; prof.push(new THREE.Vector2(R * (1.0 + 0.32 * Math.sin(u * Math.PI * 0.8)) * (u > 0.85 ? Math.cos((u - 0.85) / 0.15 * Math.PI / 2) : 1) + 0.001, R * 0.3 + u * R * 1.5)); }
      const puff = new THREE.LatheGeometry(prof, 36), pp = puff.attributes.position;
      for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i), a = Math.atan2(z, x), k = 1 + 0.06 * Math.cos(a * 12); pp.setX(i, x * k); pp.setZ(i, z * k); }
      puff.computeVertexNormals();
      c.mesh(puff, cloth, g);
      for (const e of c.person.eyes) { e.browY = Math.min(e.browY, R * 1.3); e.brow.position.y = e.browY; }
      c.person.browMax = 0.4;
    },
    none() {},
  },
  face: {
    // A magnificent bushy handlebar moustache (it twitches, and puffs when he blows the whistle).
    moustache(c, { color = '#6a4a2e' } = {}) {
      const { rig, m } = c, R = m.headR, mat = c.mat({ map: fuzzTex(color), roughness: 0.95 });
      const g = new THREE.Group(); g.position.set(0, R * 0.52, R * 0.93); rig.head.add(g);
      for (const s of [-1, 1]) {
        const pts = []; for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push(new THREE.Vector3(s * (0.01 + u * R * 0.55), -Math.sin(u * Math.PI * 0.8) * R * 0.12 + Math.max(0, u - 0.7) * R * 0.5, -u * u * R * 0.25)); }
        c.mesh(taperTube(pts, R * 0.085, R * 0.02, 6), mat, g);
        const curl = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 1.6; curl.push(new THREE.Vector3(s * (R * 0.55 + Math.sin(a) * R * 0.07), R * 0.13 - Math.cos(a) * R * 0.07, -R * 0.25)); }
        c.mesh(taperTube(curl, R * 0.025, R * 0.012, 5), mat, g);
      }
      c.person.moustache = g;
      for (const e of c.person.eyes) e.brow.scale.set(1.6, 1.5, 1.4);   // bushy brows to match
    },
    none() {},
  },
};

const pickOf = (p) => (Array.isArray(p) ? p : [p, {}]);
const PARTS = 14;   // (of them that snow sticks to, and one it doesn't)
const BONES = 64;   // (every Hoo has this many, some idle: one shader for all)
// A piece of a Hoo: a shape, what it's made of, and which joint it hangs on.
class Part extends THREE.Object3D { constructor(geo, mat) { super(); this.geo = geo; this.mat = mat; } }

// The body, dressed, as one mesh, and its joints to move it by.
export class HooBody {
  // spec: { body, outfit, skin, eyes, brow, cheek }; bib: a race number, and its ink.
  constructor(spec, bib = 0, ink = '#c8202a') {
    this.spec = spec;
    const m = this.m = measure(spec.body);
    const mat = (o) => ({ weave: 'plain', a: o.color ?? '#ffffff', b: '#ffffff', rep: [1, 1], ...o.map, rough: o.roughness ?? 0.85, glow: o.glow ?? 0, bare: o.bare || o.glow, double: o.side === THREE.DoubleSide });
    const mesh = (geo, mt, parent) => { const o = new Part(geo, mt); parent.add(o); return o; };
    const skinC = spec.skin ?? '#f2c9a5', skin = mat({ color: skinC, roughness: 0.6 });

    // ---- the rig, laid out from the measurements ----
    const rig = this.rig = {};
    rig.root = this.root = new THREE.Group();
    rig.hips = this.hips = new THREE.Group(); this.hips.position.y = m.hipsY; this.root.add(this.hips);
    rig.torso = this.torso = new THREE.Group(); this.hips.add(this.torso);
    rig.neck = this.neck = new THREE.Group(); this.neck.position.y = m.T * 0.93; this.torso.add(this.neck);
    mesh(new THREE.CylinderGeometry(0.06, 0.075, m.neck + 0.04, 12), skin, this.neck).position.y = m.neck * 0.4;
    rig.head = this.head = new THREE.Group(); this.head.position.y = m.neck + 0.005; this.neck.add(this.head);
    this.arms = [-1, 1].map((s) => {
      const shoulder = new THREE.Group(); shoulder.position.set(s * m.shoulderX, m.shoulderY, 0); this.torso.add(shoulder);
      const elbow = new THREE.Group(); elbow.position.y = -m.upperArm; shoulder.add(elbow);
      const hand = new THREE.Group(); hand.position.y = -m.foreArm; elbow.add(hand);
      return { shoulder, elbow, hand, s };
    });
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * m.hipW, 0, 0); this.hips.add(hip);
      const knee = new THREE.Group(); knee.position.y = -m.thigh; hip.add(knee);
      const ankle = new THREE.Group(); ankle.position.y = -m.shin; knee.add(ankle);
      return { hip, knee, ankle, s };
    });

    // ---- the head and face, the same for every townsperson, sized to the head ----
    const R = m.headR, H = this.head, es = R / 0.21;
    const skull = mesh(new THREE.SphereGeometry(R, 20, 15), skin, H); skull.scale.set(1, 0.94, 0.95); skull.position.y = R * 0.81;
    const cheekMat = mat({ color: '#' + new THREE.Color(skinC).lerp(new THREE.Color(spec.cheek ?? '#ef7f8a'), 0.55).getHexString(), roughness: 0.7 });
    this.cheeks = [-1, 1].map((s) => { const c = mesh(new THREE.CircleGeometry(R * 0.21, 20), cheekMat, H, false); c.position.set(s * R * 0.57, R * 0.57, R * 0.82); c.rotation.y = s * 0.55; return c; });
    mesh(new THREE.SphereGeometry(R * 0.18, 10, 7), mat({ color: shade(skinC, 0.9), roughness: 0.4 }), H).position.set(0, R * 0.71, R * 0.98);
    const white = mat({ color: '#fbfbf6', roughness: 0.25, bare: true }), iris = mat({ color: spec.eyes ?? '#4a8a3a', roughness: 0.3, bare: true }), black = mat({ color: '#111', roughness: 0.5, bare: true }), glint = mat({ color: '#fff', glow: 0.6 }), browMat = mat({ color: spec.brow ?? '#7a4a1c', roughness: 0.8 });
    this.eyes = [-1, 1].map((s) => {
      const eye = new THREE.Group(); eye.position.set(s * R * 0.36, R * 1.02, R * 0.79); eye.scale.setScalar(es); H.add(eye);
      mesh(new THREE.SphereGeometry(0.052, 12, 10), white, eye).scale.set(0.9, 1.1, 0.75);
      const look = new THREE.Group(); eye.add(look);
      const ir = mesh(new THREE.SphereGeometry(0.03, 10, 7), iris, look, false); ir.position.z = 0.03; ir.scale.set(1, 1, 0.5);
      const pu = mesh(new THREE.SphereGeometry(0.017, 8, 6), black, look, false); pu.position.z = 0.043; pu.scale.set(1, 1, 0.4);
      mesh(new THREE.SphereGeometry(0.007, 6, 4), glint, look, false).position.set(-0.01, 0.012, 0.05);
      mesh(new THREE.SphereGeometry(0.0035, 6, 4), glint, look, false).position.set(0.009, -0.008, 0.05);
      const lid = mesh(new THREE.SphereGeometry(0.056, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), skin, eye, false); lid.scale.set(0.92, 1.12, 0.8);
      const lowLid = mesh(new THREE.SphereGeometry(0.055, 12, 5, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), skin, eye, false); lowLid.scale.set(0.92, 1.12, 0.8);
      const brow = mesh(new THREE.CapsuleGeometry(0.012 * es, 0.06 * es, 2, 6), browMat, H, false); brow.rotation.z = Math.PI / 2; brow.position.set(s * R * 0.37, R * 1.38, R * 0.81);
      return { look, lid, lowLid, brow, s, browY: R * 1.38 };
    });
    const dark = mat({ color: '#3a1f1a', roughness: 0.6 });
    const [end, mid, out] = spec.grump ? [0.3, 0.44, 0.12] : [0.52, 0.4, 0];   // (grump: the other way up)
    this.smile = mesh(taperTube([new THREE.Vector3(-R * 0.33, R * end, R * (0.81 + out)), new THREE.Vector3(-R * 0.17, R * mid, R * (0.9 + out)), new THREE.Vector3(R * 0.17, R * mid, R * (0.9 + out)), new THREE.Vector3(R * 0.33, R * end, R * (0.81 + out))], 0.007, 0.007, 6), dark, H, false);
    this.mouth = new THREE.Group(); this.mouth.position.set(0, R * 0.39, R * 0.9); H.add(this.mouth);
    mesh(new THREE.SphereGeometry(R * 0.19, 10, 7), mat({ color: '#5a1a22', roughness: 0.6, bare: true }), this.mouth, false).scale.set(1.1, 1, 0.35);
    mesh(new THREE.SphereGeometry(R * 0.12, 8, 5), mat({ color: '#e05a6a', roughness: 0.5, bare: true }), this.mouth, false).position.set(0, -R * 0.1, 0.006);
    for (const s of [-1, 1]) { const ear = mesh(new THREE.SphereGeometry(R * 0.19, 8, 6), skin, H); ear.position.set(s * R * 0.98, R * 0.81, 0); ear.scale.set(0.5, 1, 0.8); }

    // ---- dressing: the helpers garments build with ----
    this.tails = []; this.poms = []; this.hairLinks = [];
    const c = this.ctx = {
      bib: bib ? mat({ map: bibTex(bib, ink), roughness: 0.7 }) : null,
      m, rig, person: this, mat, mesh,
      // The body's own outline, offset outward: a lathe from the hem to the neck.
      outline: (off, mt) => mesh(new THREE.LatheGeometry(m.prof.map(([r, v]) => new THREE.Vector2(r ? r * m.R + off : 0, v * m.T)), 24), mt, this.torso),
      // Buttons down the front at fractions of the torso height (x: off centre; slant: in to the waist).
      frontButtons: (fr, color, size, x = 0, slant = false) => {
        const bm = mat({ color, roughness: 0.3, metalness: 0.45 });
        for (const f of fr) {
          const y = f * m.T, r = m.rAt(y) + 0.012, xx = x * (slant ? 0.7 + f * 0.5 : 1), z = Math.sqrt(Math.max(0, r * r - xx * xx));
          const b = mesh(new THREE.CylinderGeometry(size, size, 0.016, 16), bm, this.torso); b.position.set(xx, y, z);
          b.lookAt(b.position.clone().multiplyScalar(2).setY(y)); b.rotateX(Math.PI / 2);
        }
      },
      sleeves: (mt, cuff) => {
        for (const a of this.arms) {
          mesh(sleeve(m.upperArm + m.armR * 0.6, m.armR * 1.15, m.armR * 1.02), mt, a.shoulder).position.y = m.armR * 0.6;
          mesh(new THREE.SphereGeometry(m.armR * 1.15, 8, 6), mt, a.shoulder);
          mesh(new THREE.SphereGeometry(m.armR * 1.02, 8, 6), mt, a.elbow);
          mesh(sleeve(m.foreArm - 0.01, m.armR * 1.02, m.armR * 0.95), mt, a.elbow);
          mesh(new THREE.CylinderGeometry(m.armR * 1.08, m.armR * 1.08, 0.04, 14), cuff, a.elbow).position.y = -m.foreArm + 0.03;
        }
      },
      legSleeves: (mt, loose) => {
        for (const l of this.legs) {
          const r = m.legR * loose;
          mesh(sleeve(m.thigh + r * 0.4, r * 1.08, r), mt, l.hip).position.y = r * 0.4;
          mesh(new THREE.SphereGeometry(r, 8, 6), mt, l.knee);
          mesh(sleeve(m.shin, r, r * (loose > 1 ? 1.05 : 0.88)), mt, l.knee);
        }
      },
      boots: (color, curl, gloss = 0.45) => {
        const bm = mat({ color, roughness: gloss, metalness: curl ? 0 : 0.15 }), sole = mat({ color: '#2b1c12', roughness: 0.7 }), sz = 0.9 + 0.1 * m.R / 0.25;
        for (const l of this.legs) {
          const g = new THREE.Group(); g.scale.setScalar(sz); l.ankle.add(g);
          const boot = mesh(new THREE.SphereGeometry(0.075, 10, 7), bm, g); boot.scale.set(0.85, 0.65, 1.5); boot.position.set(0, -0.015, 0.045);
          mesh(new THREE.CylinderGeometry(0.06, 0.055, curl ? 0.07 : 0.11, 14), bm, g).position.y = curl ? 0.02 : 0.04;
          const so = mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.02, 16), sole, g); so.scale.set(1, 1, 1.6); so.position.set(0, -0.055, 0.04);
          if (curl) { const toe = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 1.5; toe.push(new THREE.Vector3(0, 0.05 - Math.cos(a) * 0.06, 0.15 + Math.sin(a) * 0.05 - (i / 10) * 0.02)); } mesh(taperTube(toe, 0.03, 0.008, 6), bm, g); }
        }
      },
      hands: (kind, color) => {
        const hm = kind === 'mitten' ? mat({ map: fuzzTex(color), roughness: 1 }) : mat({ color, roughness: 0.55 });
        const hs = 0.85 + 0.15 * Math.sqrt(m.R / 0.25);
        for (const a of this.arms) {
          const g = new THREE.Group(); g.scale.setScalar(hs); a.hand.add(g);
          const palm = mesh(new THREE.SphereGeometry(0.056, 10, 7), hm, g); palm.scale.set(0.85, 1.05, 0.7); palm.position.y = -0.035;
          const th = mesh(new THREE.CapsuleGeometry(0.019, 0.03, 2, 6), hm, g); th.position.set(-a.s * 0.04, -0.02, 0.025); th.rotation.z = -a.s * 0.7;
          if (kind === 'glove') for (let k = 0; k < 4; k++) { const f = mesh(new THREE.CapsuleGeometry(0.013, 0.04, 2, 5), hm, g); f.position.set((k - 1.5) * 0.022, -0.09, 0.005); f.rotation.x = 0.2; }
        }
      },
      hairCap: (color, bangs) => {
        const hm = mat({ color, roughness: 0.55 }), hd = mat({ color: shade(color, 0.78), roughness: 0.6 });
        const cap = mesh(new THREE.SphereGeometry(R * 1.04, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), hm, H); cap.position.y = R * 0.81; cap.scale.set(1, 0.98, 0.97); cap.rotation.x = -0.18;
        if (bangs) for (let k = 0; k < 7; k++) { const a = -0.9 + (k / 6) * 1.8, bang = []; for (let i = 0; i <= 6; i++) { const u = i / 6; bang.push(new THREE.Vector3(Math.sin(a) * (R * 0.95 - u * 0.02) + u * 0.03, R * 1.43 - u * 0.07 + Math.sin(u * 3) * 0.01, Math.cos(a) * (R * 0.81 + u * 0.03))); } mesh(taperTube(bang, 0.024, 0.006, 5), k % 2 ? hd : hm, H); }
        for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, tuft = mesh(new THREE.ConeGeometry(0.03, 0.09, 6), k % 2 ? hm : hd, H); tuft.position.set(Math.cos(a) * R * 0.43, R * 1.62, Math.sin(a) * R * 0.43 - 0.02); tuft.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); }
        for (const s of [-1, 1]) { const sb = mesh(new THREE.SphereGeometry(R * 0.16, 6, 5), hm, H); sb.position.set(s * R * 0.9, R * 0.95, R * 0.25); sb.scale.set(0.5, 1.3, 0.8); }
      },
      spiral: (color) => {
        const hm = mat({ color, roughness: 0.55 }), hd = mat({ color: shade(color, 0.78), roughness: 0.6 });
        let parent = H;
        const sp = (t0, t1, n) => { const pts = []; for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n, a = t * Math.PI * 2 * 1.6, Rr = 0.035 + 0.055 * Math.sin(Math.PI * Math.min(1, t * 1.2)); pts.push(new THREE.Vector3(Math.cos(a) * Rr, t * 0.42, Math.sin(a) * Rr)); } return pts; };
        const parts = [[0, 0.34], [0.34, 0.68], [0.68, 1]];
        parts.forEach(([t0, t1], k) => {
          const link = new THREE.Group(); link.position.copy(k ? new THREE.Vector3(0, (parts[k - 1][1] - parts[k - 1][0]) * 0.42, 0) : new THREE.Vector3(0, R * 1.71, -0.02)); parent.add(link);
          mesh(taperTube(sp(t0, t1, 10).map((p) => p.sub(new THREE.Vector3(0, t0 * 0.42, 0))), 0.058 - t0 * 0.04, 0.058 - t1 * 0.04, 12), k % 2 ? hd : hm, link);
          this.hairLinks.push({ g: link, x: new Spring(0, 80 - k * 15, 0.3), z: new Spring(0, 80 - k * 15, 0.3), k }); parent = link;
        });
        const curl = []; for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 1.8; curl.push(new THREE.Vector3(Math.cos(a) * 0.05 - 0.05, 0.14 + Math.sin(a) * 0.05, 0)); }
        mesh(taperTube(curl, 0.014, 0.006, 5), hm, parent);
      },
    };
    const o = spec.outfit ?? {};
    for (const slot of ['top', 'legs', 'feet', 'hands', 'neck', 'hair', 'headwear', 'face']) {
      if (!o[slot]) continue;
      const [id, opts] = pickOf(o[slot]);
      (typeof id === 'function' ? id : WARDROBE[slot]?.[id])?.(c, opts);   // (or a garment brought along: pals.js)
    }
    this.belly = rig.belly;
    // The race bib: front and back.
    if (bib) for (const back of spec.bib && !spec.bib[2] ? [0] : [0, Math.PI]) {   // (spec.bib: from how high to how high; and, if there's room for it, whether behind as well)
      const pts = [], [v0, v1] = spec.bib ?? [0.24, 0.7], y0 = m.T * v0, y1 = m.T * v1, wide = 0.12 / m.R; for (let i = 0; i <= 6; i++) { const y = y0 + (y1 - y0) * (i / 6); pts.push(new THREE.Vector2(m.rAt(y) + 0.03 + 0.012 * Math.sin((i / 6) * Math.PI), y)); }
      mesh(new THREE.LatheGeometry(pts, 10, back - wide * 1.5, wide * 3), mat({ map: bibTex(bib, ink), roughness: 0.7 }), this.torso);
    }
    // Seeing stars.
    this.stars = new THREE.Group(); this.stars.position.y = R * 2.1; H.add(this.stars);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; mesh(new THREE.OctahedronGeometry(R * 0.2), mat({ color: '#ffd84a', glow: 1 }), this.stars).position.set(Math.cos(a) * R * 1.25, Math.sin(a * 2) * R * 0.15, Math.sin(a) * R * 1.25); }
    this.weld();
  }

  // Hair of somebody else's making, that swings as a spiral of it does.
  wobble(g) { this.hairLinks.push({ g, x: new Spring(0, 80, 0.3), z: new Spring(0, 80, 0.3), k: 0 }); }

  // Everything made into one mesh. Whatever moves by itself is a joint; the rest is part of the joint it's on.
  weld() {
    const free = new Set([this.smile, this.belly, this.rig.skirt, ...this.cheeks, ...this.eyes.flatMap((e) => [e.lid, e.lowLid, e.brow])].filter(Boolean));
    this.root.updateMatrixWorld(true);
    const caked = this.caked = new Caked(this, this.m), bones = [], V = { position: [], normal: [], uv: [], aColor: [], aColor2: [], aKind: [], aSnow: [] }, skinIndex = [], index = [], v = new THREE.Vector3(), nm = new THREE.Matrix3(), ca = new THREE.Color(), cb = new THREE.Color();
    const go = (o, bone) => {
      if (!o.visible) return;
      if (!o.geo || free.has(o)) { bone = bones.length; bones.push(o); }
      if (o.geo) {
        const g = o.geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, q = o.mat; ca.set(q.a); cb.set(q.b); nm.getNormalMatrix(o.matrixWorld);
        const kind = typeof q.weave === 'number' ? q.weave : WEAVES.indexOf(q.weave), flip = o.matrixWorld.determinant() < 0;
        for (const side of q.double ? [1, -1] : [1]) {
          const at = V.position.length / 3;
          for (let i = 0; i < P.count; i++) {
            v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); V.position.push(v.x, v.y, v.z); V.aSnow.push(...caked.corner(o, v, q.bare));
            v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().multiplyScalar(side); V.normal.push(v.x, v.y, v.z);
            V.uv.push(U ? U.getX(i) * q.rep[0] : 0, U ? U.getY(i) * q.rep[1] : 0); V.aColor.push(ca.r, ca.g, ca.b); V.aColor2.push(cb.r, cb.g, cb.b); V.aKind.push(kind, q.rough, q.glow); skinIndex.push(bone, 0, 0, 0);
          }
          const I = g.index, n = I ? I.count : P.count;
          for (let t = 0; t < n; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => at + (I ? I.getX(t + k) : t + k)); if ((side < 0) !== flip) index.push(a, c, b); else index.push(a, b, c); }
        }
        g.dispose(); o.geo = o.mat = null;
      }
      for (const c of o.children) go(c, bone);
    };
    go(this.root, 0);
    // (Phones allow eight vertex buffers a draw: these share one.)
    const names = [['position', 3], ['normal', 3], ['uv', 2], ['aColor', 3], ['aColor2', 3], ['aKind', 3], ['aSnow', 4], ['skinWeight', 4]], n = V.position.length / 3, stride = names.reduce((s, [, k]) => s + k, 0), data = new Float32Array(n * stride);
    V.skinWeight = skinIndex.map((_, i) => (i % 4 ? 0 : 1));
    const buf = new THREE.InterleavedBuffer(data, stride), g = new THREE.BufferGeometry(); let off = 0;
    for (const [name, k] of names) { for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) data[i * stride + off + j] = V[name][i * k + j]; g.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, k, off)); off += k; }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4)); g.setIndex(index); g.computeBoundingSphere();
    if (bones.length > BONES) console.warn(`a Hoo with ${bones.length} joints`);
    const idle = new THREE.Object3D(); this.root.add(idle); idle.updateMatrixWorld(true); while (bones.length < BONES) bones.push(idle);
    const mesh = this.mesh = new THREE.SkinnedMesh(g, material()); mesh.name = 'hoo'; mesh.caked = caked.packed; mesh.receiveShadow = true; mesh.castShadow = true; this.root.add(mesh);
    mesh.bind(new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert())), new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 2);   // (whatever pose they're in)
    this.tris = index.length / 3;
  }
}
