// Olga: as wide as she's deep, near enough, and about as easy to knock over as a wardrobe. She won this in 1974, and nobody remembers.
//
// The green of deep water. She's still in the suit: chocolate, with stripes, and flares you could camp in; it's got what she won across the
// back, in case. Her medal, which she's never been seen without. A headband. And two thick blonde plaits, which hang down her back until she
// gets going, and then fly straight out behind her.
//
// Chuck's joints, as Gert's are (gert.js). What she's made with: tailor.js. Her head: sdf.js.
import * as THREE from 'three';
import { CharacterRig, mat, undercoat, leather, strandGeometry, furMaterial, footClumps, grow } from './character.js';
import { rgb, add, stitches, tube, ring, ball, shell, at, cord, hand as bareHand, CLOTH, seam, band, stitching, sphereAt, snowball, eyes, leaf, joined } from './tailor.js';
import { OLGA, olgaField, sculpt, sphere, ss } from './sdf.js';
import { toGeometry } from './lod.js';

export const OLGAS = { green: '#17807c', blonde: '#ffce66', dark: '#c27430', suit: '#7d3c26', cream: '#fff0cf', gold: '#f4b02e', orange: '#ee7420', red: '#c8351d', boot: '#e2571c' };
const QUIRKS = { idle: ['sniff', 'lookback', 'grumble', 'tap', 'yawn', 'lookback'], walk: ['grumble', 'lookback', 'sneeze'], wade: ['headshake', 'fling', 'headshake'], run: ['lookback'] };
const UP = new THREE.Vector3(0, 1, 0), bump = (d, w) => Math.exp(-(d * d) / (w * w)), wrap = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), facing = (a) => [Math.sin(a), 0, Math.cos(a)], turn = (t) => -Math.PI + t * Math.PI * 2;
// How far out from (0, y, 0) towards a, tipped up by e, before you're off out of her head.
const reach = (F, a, y, e, off) => { let r0 = 0.08, r1 = 0.46; const c = Math.cos(e), x = Math.sin(a) * c, u = Math.sin(e), z = Math.cos(a) * c; for (let i = 0; i < 15; i++) { const r = (r0 + r1) / 2; if (F.f(x * r, y + u * r, z * r) < off) r0 = r; else r1 = r; } return [x * r0, y + u * r0, z * r0]; };

// (Where her goggles were. All winter, every winter.)
const goggled = (x, y, z) => ss(0.0, 0.012, Math.min(0.182 - Math.abs(x), y - 0.193 - 0.02 * bump(x, 0.04), 0.33 - y, z - 0.05));
export function olgaHead(size) {
  const geo = toGeometry(sculpt('olga', size)), F = olgaField(), pos = geo.attributes.position.array, n = pos.length / 3, col = new Float32Array(n * 3), aNose = new Float32Array(n);
  const green = rgb(OLGAS.green), brown = rgb('#0f6a68'), pale = rgb('#7cc7b4'), rosy = rgb('#f0765a');
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], p = F.parts(x, y, z), c = [...green], to = (t, w) => { for (let k = 0; k < 3; k++) c[k] += (t[k] - c[k]) * w; };
    to(brown, 0.5 * ss(0.12, -0.05, y)); to(pale, 0.7 * goggled(x, y, z));
    let sock = 0; for (const e of OLGA.eyes) sock = Math.max(sock, ss(0.022, 0.003, sphere(x, y, z, e.c, e.r))); for (let k = 0; k < 3; k++) c[k] *= 1 - sock * 0.4;
    const wn = ss(0.012, -0.003, p.dn); to(rosy, wn * 0.8); for (let k = 0; k < 3; k++) c[k] *= 1 - 0.35 * ss(0.006, 0, p.dl);
    to([0.02, 0.03, 0.03], ss(0.014, 0.005, p.dm)); col.set(c, i * 3); aNose[i] = wn;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aNose', new THREE.BufferAttribute(aNose, 1)); return geo;
}

// The suit, down to where the legs start: [height, how far out to the side, to the front, how far forward, how square].
const SUIT = [[-0.33, 0.04, 0.04, 0, 2], [-0.31, 0.24, 0.2, 0, 2.4], [-0.23, 0.345, 0.28, -0.005, 3], [-0.09, 0.368, 0.302, -0.005, 3.2], [0.02, 0.352, 0.282, 0.002, 3.2], [0.18, 0.358, 0.288, 0.01, 3.3], [0.36, 0.378, 0.3, 0.016, 3.4], [0.52, 0.394, 0.29, 0.012, 3.4], [0.63, 0.392, 0.258, 0.002, 3.1], [0.71, 0.36, 0.215, -0.002, 2.5], [0.77, 0.225, 0.178, 0.004, 2.2], [0.82, 0.162, 0.155, 0.01, 2]];
const suitAt = (y, a, off = 0) => {
  const [w, d, z, n] = at(SUIT, y), b = wrap(a), r = 1 / Math.pow(Math.pow(Math.abs(Math.sin(a)) / w, n) + Math.pow(Math.abs(Math.cos(a)) / d, n), 1 / n);
  const c = 0.0045 * Math.sin(y * 72 + 2 * Math.sin(a * 2.5)) * bump(y - 0.045, 0.06) + 0.005 * Math.sin(y * 40 - b * 8) * bump(b - 1.5, 0.5) * bump(y - 0.42, 0.14) + 0.004 * Math.sin(y * 46 + b * 7) * bump(b - 2.6, 0.5) * bump(y + 0.14, 0.08);
  return [Math.sin(a) * (r + c + off), y, Math.cos(a) * (r + c + off) + z, 1 + Math.max(-0.3, Math.min(0.05, c * 46 - 0.04))];
};
// The stripes go round her in a V, before and behind: where the bottom of them is.
const vee = (a) => 0.33 + 0.2 * Math.min(wrap(a), Math.PI - wrap(a)) / (Math.PI / 2), WIDE = 0.176;
// A length of sleeve, or of leg: how big round it is down a table of [height, …round it, …how much more of that's on the outside], with folds. top: closed over there.
const lengthOf = (table, s, { top = 9, cap = 0.05, folds = 1, seed = 0 } = {}) => (y, a, off = 0) => {
  const [r0, more] = at(table, y), c = folds * (0.007 * Math.sin(y * 58 + 2.1 * Math.sin(a + seed)) * bump(y + 0.02, 0.09) + 0.004 * Math.sin(a * 5 + y * 17 + seed)), r = (r0 + more * (0.5 + 0.5 * Math.sin(a) * s) + c + off) * Math.sqrt(Math.max(0, Math.min(1, (top - y) / cap)));
  return [Math.sin(a) * r, y, Math.cos(a) * r, 1 + Math.max(-0.32, Math.min(0.05, c * 34 - 0.04))];
};
const run = (f, y0, y1, o = {}, off = 0) => shell((u, a) => f(y0 + (y1 - y0) * u, a, off), { rows: 30, seg: 48, ...o });
// The same with the stripes on: across it (from one side of it to the other), or up it.
const striped = (g, rows, seg, up, k = 1) => { const uv = g.attributes.uv; for (let i = 0; i <= seg; i++) for (let j = 0; j <= rows; j++) uv.setXY(i * (rows + 1) + j, up ? j / rows : i / seg, (up ? i / seg : j / rows) * k); return g; };

let four = null;   // The stripes: four of them, sewn side by side.
const STRIPES = () => four ??= (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); [OLGAS.red, OLGAS.orange, OLGAS.gold, OLGAS.cream].forEach((q, i) => { g.fillStyle = q; g.fillRect(i * 64, 0, 64, 64); }); for (let x = 0; x < 256; x += 4) { g.fillStyle = 'rgba(60,20,0,0.10)'; g.fillRect(x, 0, 1.5, 64); } for (let y = 0; y < 64; y += 4) { g.fillStyle = 'rgba(60,20,0,0.05)'; g.fillRect(0, y, 256, 1.5); } for (const x of [0, 64, 128, 192, 256]) { g.fillStyle = 'rgba(50,15,5,0.5)'; g.fillRect(x - 1.5, 0, 3, 64); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
const drawn = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; f(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---------- a plait ----------
// Three thick locks over and under each other, a bobble, and what's left over. It hangs from her head (anchors: where from; which way's across; which
// way it leaves by), is blown about, and lies on her or on the snow: a string of points, and the whole plait bent along it.
const LINKS = 10, LONG = 0.84, PITCH = 0.25, FAT = 0.075;
class Plait {
  constructor(material, s) {
    const at = [], nor = [], col = [], uv = [], idx = [], hair = new THREE.Color(OLGAS.blonde), deep = new THREE.Color(OLGAS.dark), red = new THREE.Color(OLGAS.red), v = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3();
    const lock = (P, R, rows, around, tint, flat = 1) => { const k0 = at.length / 3; for (let i = 0; i <= rows; i++) { const u = i / rows; P(u, v); P(Math.min(1, u + 0.004), t); P(Math.max(0, u - 0.004), b); t.sub(b).normalize(); n.set(0, 0, 1).addScaledVector(t, -t.z).normalize(); b.crossVectors(t, n); for (let j = 0; j <= around; j++) { const a = (j / around) * Math.PI * 2, g = Math.abs(Math.sin(a * 3.5 + u * 9)), r = R(u) * (0.88 + 0.12 * Math.sqrt(g)), x = Math.cos(a), z = Math.sin(a) * flat; at.push(v.x + (b.x * x + n.x * z) * r, v.y + (b.y * x + n.y * z) * r, v.z + (b.z * x + n.z * z) * r); nor.push(b.x * x + n.x * z, b.y * x + n.y * z, b.z * x + n.z * z); const q = tint(u, g); col.push(q.r, q.g, q.b); uv.push((j / around) * 0.4, u * rows * 0.012); } } for (let i = 0; i < rows; i++) for (let j = 0; j < around; j++) { const a = k0 + i * (around + 1) + j, c = a + around + 1; idx.push(a, a + 1, c, c, a + 1, c + 1); } };
    const C = new THREE.Color(), end = 0.845, slim = (y) => 1 - 0.3 * ss(0.1, end, y), shade = (u, g) => C.copy(deep).lerp(hair, g);
    for (let k = 0; k < 3; k++) { const f = (u) => s * (u * end * LONG / PITCH + k / 3) * Math.PI * 2; lock((u, o) => o.set(Math.sin(f(u)) * FAT * 0.56 * slim(u), u * end * LONG, Math.sin(f(u) * 2) * FAT * 0.34 * slim(u)), (u) => FAT * 0.6 * slim(u) * (0.75 + 0.25 * ss(0, 0.06, u)) * (1 - 0.35 * ss(0.94, 1, u)), 62, 9, shade, 0.82); }
    for (const d of [0, 0.022]) lock((u, o) => o.set(Math.sin(u * Math.PI * 2) * FAT * 0.52, end * LONG - 0.012 + d, Math.cos(u * Math.PI * 2) * FAT * 0.46), () => 0.0145, 18, 6, () => C.copy(red));
    for (let k = 0; k < 9; k++) { const a = k * 2.4, w = k ? 0.026 : 0, L = LONG * (1 - end) * (0.86 + 0.3 * ((k * 5) % 7) / 7); lock((u, o) => o.set(Math.sin(a) * w * (0.7 + 1.5 * u - 0.9 * u * u), end * LONG + 0.012 + u * L, Math.cos(a) * w * (0.7 + 1.5 * u - 0.9 * u * u)), (u) => 0.021 * (0.7 + 0.5 * Math.sin(u * 2.4)) * Math.sqrt(1.001 - u), 9, 6, shade); }
    this.at = Float32Array.from(at); this.nor = Float32Array.from(nor); const G = new THREE.BufferGeometry(), dyn = (k, a) => { const q = new THREE.BufferAttribute(Float32Array.from(a), 3).setUsage(THREE.DynamicDrawUsage); q.told = true; G.setAttribute(k, q); return q; };
    this.P = dyn('position', at); this.N = dyn('normal', nor); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx); this.mesh = new THREE.Mesh(G, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    const V = () => Array.from({ length: LINKS + 1 }, () => new THREE.Vector3()); this.p = V(); this.o = V(); this.drawn = V(); this.ax = V(); this.way = V(); this.up = V(); this.ready = false; this.t = s; this.seg = LONG / LINKS;
  }
  update(dt, [root, across, out], wind, body, ground = -Infinity) {
    if (!(dt > 0)) return; const { p, o, seg } = this, d = this.d ??= new THREE.Vector3(), first = this.first ??= new THREE.Vector3();
    first.copy(out).sub(root).setLength(seg); if (this.ready && root.distanceToSquared(p[0]) > 9) this.ready = false;
    if (!this.ready) { p.forEach((q, i) => { q.copy(root).addScaledVector(first, Math.min(1, i) + 0.35 * i); q.y -= seg * 0.8 * i; o[i].copy(q); }); this.ready = true; }
    const steps = 3, h = Math.min(dt, 1 / 30) / steps, blow = wind.length();
    for (let s = 0; s < steps; s++) {
      this.t += h;
      for (let i = 1; i <= LINKS; i++) { const q = p[i], w = o[i], f = (i / LINKS) * blow * 0.42, k = 1.25; d.copy(q).sub(w).divideScalar(h); const ax = k * (wind.x - d.x) + Math.sin(this.t * 10 + i * 0.8) * f, ay = -9.8 + k * (wind.y - d.y) + Math.sin(this.t * 8.3 + i * 0.9) * f * 0.8, az = k * (wind.z - d.z) + Math.cos(this.t * 9.1 + i * 0.75) * f; w.copy(q); q.set(q.x + (d.x + ax * h) * h, q.y + (d.y + ay * h) * h, q.z + (d.z + az * h) * h); }
      for (let it = 0; it < 7; it++) {
        p[0].copy(root); p[1].copy(root).add(first);
        for (let i = 1; i < LINKS; i++) { d.copy(p[i + 1]).sub(p[i]); const l = d.length() || 1e-6, k = (l - seg) / l, a = i > 1 ? 0.5 : 0; p[i].addScaledVector(d, k * a); p[i + 1].addScaledVector(d, -k * (1 - a)); }
        for (let i = 0; i < LINKS - 1; i++) { d.copy(p[i + 2]).sub(p[i]); const l = d.length() || 1e-6, near = seg * 1.86; if (l < near) { const k = (l - near) / l, a = i > 1 ? 0.5 : 0; p[i].addScaledVector(d, k * a); p[i + 2].addScaledVector(d, -k * (1 - a)); } }   // (it won't fold up)
        for (let i = 2; i <= LINKS; i++) { const q = p[i]; for (const b of body) { d.copy(q).sub(b.c); const l = d.length(), r = b.r + FAT * 0.8; if (l < r && l > 1e-6) q.addScaledVector(d, (r - l) / l); } if (q.y < ground + FAT * 0.7) { q.y = ground + FAT * 0.7; o[i].x += (q.x - o[i].x) * 0.25; o[i].z += (q.z - o[i].z) * 0.25; o[i].y = q.y; } }
      }
    }
    p[0].copy(root); p[1].copy(root).add(first); this.draw(across);
  }
  // Bent along its points. (And only if it's moved.)
  draw(across) {
    const { p, drawn: was, way, ax, up, at, nor, seg } = this; if (p.every((q, i) => q.distanceToSquared(was[i]) < 1e-7)) return; p.forEach((q, i) => was[i].copy(q));
    for (let i = 0; i <= LINKS; i++) { way[i].copy(p[Math.min(LINKS, i + 1)]).sub(p[Math.max(0, i - 1)]).normalize(); (i ? ax[i].copy(ax[i - 1]) : ax[0].copy(across).sub(p[0])).addScaledVector(way[i], -ax[i].dot(way[i])).normalize(); up[i].crossVectors(ax[i], way[i]); }
    const P = this.P.array, N = this.N.array, L = (a, b, u) => a + (b - a) * u;
    for (let k = 0; k < at.length; k += 3) {
      const s = at[k + 1] / seg, i = Math.max(0, Math.min(LINKS - 1, Math.floor(s))), u = s - i, j = i + 1, x = at[k], z = at[k + 2], a = ax[i], b = ax[j], c = up[i], e = up[j], f = way[i], g = way[j], u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = (u3 - 2 * u2 + u) * seg, h2 = 1 - h0, h3 = (u3 - u2) * seg, out = u > 1 ? (u - 1) * seg : 0, h = u > 1 ? 0 : 1, nx = nor[k], ny = nor[k + 1], nz = nor[k + 2];
      for (const q of 'xyz') { const m = q === 'x' ? 0 : q === 'y' ? 1 : 2, A = L(a[q], b[q], Math.min(1, u)), C = L(c[q], e[q], Math.min(1, u)), W = L(f[q], g[q], Math.min(1, u)); P[k + m] = (h ? h0 * p[i][q] + h1 * f[q] + h2 * p[j][q] + h3 * g[q] : p[j][q] + g[q] * out) + A * x + C * z; N[k + m] = A * nx + W * ny + C * nz; }
    }
    this.P.needsUpdate = this.N.needsUpdate = true;
  }
}

export class OlgaRig extends CharacterRig {
  build(furScale) {
    this.headAt = [0, 0.835, 0.045]; this.girths = [[-0.05, 0.34], [0.15, 0.33], [0.38, 0.35], [0.6, 0.33]]; this.armOut = 0.36; this.lampAt = [0, 0.358, 0.004]; this.lampSize = 0.69; this.quirks = QUIRKS;
    const strand = strandGeometry('#0f5f5c', '#4fb5a8'), blonde = strandGeometry('#d9a044', '#fff2c4');
    const furMat = furMaterial(this.uniforms), headFur = furMaterial(this.headU), coat = undercoat(), hide = leather(), NS = (k) => new THREE.Vector2(k, k), skin = mat(OLGAS.green, { map: coat.map, normalMap: coat.normal, normalScale: NS(0.5), roughness: 0.8 }), face = mat('#ffffff', { vertexColors: true, roughness: 0.72 });
    const nylon = CLOTH.nylon(), rib = CLOTH.rib(), V = stitches(), suitOf = (c, o) => mat(c, { ...nylon, normalScale: NS(0.4), roughness: 0.5, side: THREE.DoubleSide, ...o });
    const suit = suitOf(OLGAS.suit, { vertexColors: true }), plain = suitOf(OLGAS.suit), stripes = mat('#ffffff', { map: STRIPES(), roughness: 0.55, vertexColors: true, side: THREE.DoubleSide }), ribbed = mat(OLGAS.gold, { ...rib, normalScale: NS(1), roughness: 0.9 }), belt = mat(OLGAS.cream, { ...rib, normalScale: NS(0.7), roughness: 0.8 }), thread = mat(OLGAS.gold, { roughness: 0.75 });
    const orange = mat(OLGAS.orange, { map: V, roughness: 1 }), cream = mat(OLGAS.cream, { map: V, roughness: 1 }), glove = mat(OLGAS.cream, { normalMap: hide.normal, normalScale: NS(0.4), roughness: 0.6 }), boot = mat(OLGAS.boot, { roughness: 0.32 }), sole = mat('#2a1a16', { roughness: 0.8 }), steel = mat('#dfe3e6', { metalness: 0.8, roughness: 0.28 }), gilt = mat('#f2b632', { metalness: 0.75, roughness: 0.26 }), mane = mat('#ffffff', { map: coat.map, normalMap: coat.normal, normalScale: NS(0.7), roughness: 0.62, vertexColors: true, side: THREE.DoubleSide });
    this.skinMats = [skin, face, furMat, headFur, mane];
    const own = (o) => { o.userData.own = true; return o; }, fur = (...a) => own(grow(...a)), golden = { material: headFur, strand: blonde };

    // ---- the suit ----
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.96; this.root.add(hips);
    const torso = this.torso = new THREE.Group(); torso.rotation.x = 0.16; hips.add(torso);
    add(torso, run(suitAt, -0.33, 0.82, { rows: 84, seg: 112 }), suit);
    add(torso, striped(shell((u, a) => suitAt(vee(a) + WIDE * u, a, 0.0035), { rows: 12, seg: 144 }), 12, 144, true, 22), stripes);
    for (const k of [-0.012, WIDE + 0.012]) add(torso, stitching(seam((t) => suitAt(vee(turn(t)) + k, turn(t), 0.001).slice(0, 3), (t) => facing(turn(t)), 170, true), { closed: true, long: 0.012, gap: 0.009, thick: 0.0034 }), thread);
    // A belt, with a buckle on it like a saucer.
    { const S = seam((t) => suitAt(-0.005, turn(t), 0.006).slice(0, 3), (t) => facing(turn(t)), 120, true); add(torso, band(S, 0.066, 0.014, { closed: true }), belt); for (const k of [-1, 1]) add(torso, stitching(S, { closed: true, shift: k * 0.024, lift: 0.0074, long: 0.012, gap: 0.009, thick: 0.0034 }), thread);
      const [, y, z] = suitAt(-0.005, 0, 0.018), b = new THREE.Group(); b.position.set(0, y, z); torso.add(b); add(b, new THREE.CylinderGeometry(0.056, 0.058, 0.012, 36).rotateX(Math.PI / 2), gilt); add(b, new THREE.TorusGeometry(0.052, 0.007, 8, 36), gilt, 0, 0, 0.006); add(b, new THREE.TorusGeometry(0.03, 0.006, 8, 30), mat(OLGAS.red, { roughness: 0.4 }), 0, 0, 0.007); }
    // The zip, with a ring to it; a roll-neck, rolled; and a pocket each side.
    { const S = seam((t) => suitAt(0.03 + 0.77 * t, 0, 0.006).slice(0, 3), () => [0, 0, 1], 50); add(torso, band(S, 0.034, 0.007), plain); add(torso, stitching(S, { long: 0.006, gap: 0.0055, thick: 0.013, lift: 0.004 }), steel); const p = S[40].p; add(torso, new THREE.TorusGeometry(0.026, 0.0062, 8, 24), gilt, p.x, p.y - 0.03, p.z + 0.012); }
    add(torso, tube([[0.17, -0.06], [0.2, -0.045], [0.208, -0.018], [0.196, 0.002], [0.206, 0.012], [0.21, 0.044], [0.196, 0.068], [0.168, 0.066], [0.156, 0.03]], { seg: 52 }), ribbed, 0, 0.795, 0.0).rotation.x = 0.22;
    for (const s of [-1, 1]) { const a = (t) => s * (0.46 + 0.32 * t), S = seam((t) => suitAt(0.21 - 0.12 * t, a(t), 0.004).slice(0, 3), (t) => facing(a(t)), 18); add(torso, band(S, 0.02, 0.008), belt); add(torso, stitching(S, { long: 0.005, gap: 0.0045, thick: 0.008, lift: 0.0042 }), steel); add(torso, new THREE.TorusGeometry(0.012, 0.0036, 6, 16), gilt, S[2].p.x, S[2].p.y - 0.014, S[2].p.z + 0.008); }
    // And across the back of it, what she won, and when.
    { const t = drawn(512, 256, (g) => { g.fillStyle = OLGAS.cream; g.strokeStyle = 'rgba(30,8,4,0.8)'; g.lineWidth = 10; g.font = '900 66px "Arial Black", Impact, system-ui, sans-serif'; g.strokeText('CHAMPION', 256, 46, 480); g.fillText('CHAMPION', 256, 46, 480); g.font = '900 176px "Arial Black", Impact, system-ui, sans-serif'; g.strokeText('1974', 256, 168, 470); g.fillStyle = OLGAS.gold; g.fillText('1974', 256, 168, 470); });
      const w = 0.9, G = shell((u, a) => suitAt(0.048 + 0.27 * u, a, 0.005).slice(0, 3), { rows: 12, seg: 30, from: Math.PI - w, wide: w * 2 }), uv = G.attributes.uv; for (let i = 0; i <= 30; i++) for (let j = 0; j <= 12; j++) uv.setXY(i * 13 + j, i / 30, j / 12); add(torso, G, mat('#ffffff', { map: t, transparent: true, alphaTest: 0.25, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 })); }

    // ---- the medal ----
    const medal = this.medal = new THREE.Group(); medal.position.set(0, 0.76, 0.15); torso.add(medal); this.sway = { x: 0, v: 0, z: 0, w: 0 };
    { const z = (y) => suitAt(y, 0.12, 0.016)[2] - 0.15, S = (s) => { const f = (t) => { const y = 0.79 - 0.35 * t, x = s * 0.135 * (1 - t) ** 0.9; return [x, y - 0.76, y > 0.74 ? 0.045 + (0.79 - y) * 0.6 : z(y) + 0.012 * bump(y - 0.7, 0.05)]; }; return seam(f, () => [0, 0.3, 1], 26); };
      for (const s of [-1, 1]) add(medal, band(S(s), 0.04, 0.005), mat(s < 0 ? OLGAS.cream : OLGAS.red, { ...rib, normalScale: NS(0.5), roughness: 0.75 }));
      const face1 = drawn(256, 256, (g) => { g.fillStyle = '#f4b933'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#a56a10'; g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke(); g.fillStyle = '#8a540a'; for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const a = 0.35 + i * 0.3, x = 128 + s * Math.sin(Math.PI - a) * 82, y = 128 - Math.cos(Math.PI - a) * 82; g.save(); g.translate(x, y); g.rotate(s * (Math.PI - a) + s * 0.6); g.beginPath(); g.ellipse(0, 0, 7, 17, 0, 0, 7); g.fill(); g.restore(); } g.font = '900 128px "Arial Black", Impact, system-ui, sans-serif'; g.fillText('1', 128, 118); g.font = '900 34px "Arial Black", Impact, system-ui, sans-serif'; g.fillText('1974', 128, 186); });
      const d = new THREE.Group(); d.position.set(0, 0.395 - 0.76 - 0.03, z(0.38) + 0.012); medal.add(d); add(d, new THREE.CylinderGeometry(0.078, 0.078, 0.014, 44).rotateX(Math.PI / 2), gilt); add(d, new THREE.TorusGeometry(0.076, 0.0075, 8, 44), gilt); add(d, new THREE.CircleGeometry(0.071, 40), mat('#ffffff', { map: face1, metalness: 0.35, roughness: 0.32 }), 0, 0, 0.0078); add(d, new THREE.TorusGeometry(0.018, 0.005, 6, 18), gilt, 0, 0.088, 0); }

    // ---- the head ----
    const head = this.head = new THREE.Group(); head.position.set(...this.headAt); torso.add(head);
    const headGeo = olgaHead(2), skull = add(head, headGeo, face), F = olgaField();
    this.other = { part: 'olga', head: olgaHead, skull, wool: [[orange, [OLGAS.orange]], [cream, [OLGAS.cream]]], cloth: [[suit, 0.45, '#e08a5c'], [plain, 0.45, '#e08a5c'], [ribbed, 0.4, '#fff0b0'], [belt, 0.3, '#ffffff']], eyes: [], sheen: [0.06, 0.24, 0.22], iris: [[0.28, 0.62, 0.86], [0.06, 0.2, 0.36]] };
    const bone = mat('#fff3cf', { roughness: 0.35 }), tuskG = new THREE.ConeGeometry(0.017, 0.062, 10); tuskG.translate(0, 0.012, 0); OLGA.tusks.forEach(([x, y, z]) => { const t = add(head, tuskG, bone, x, y, z); t.rotation.set(0.1, 0, -Math.sign(x) * 0.12); });
    eyes(this, OLGA, { iris: '#4fa8d8', shut: [0.1, 0.18], tilt: 0.36, lid: skin }); this.ears = [];
    for (const s of [-1, 1]) {
      // Brows: level. She's not angry. She's disappointed.
      const brow = add(head, new THREE.CapsuleGeometry(0.02, 0.085, 5, 12), mat(OLGAS.blonde, { roughness: 0.9 }), s * 0.096, 0.31, 0.208); brow.rotation.set(0, s * 0.2, Math.PI / 2 + s * 0.2); fur(brow, brow.geometry, Math.round(150 * furScale), { ...golden, len: [0.02, 0.034], lie: 0.9, lock: 4, mess: 0.3, comb: () => this.v3.set(0, -s, 0.15).normalize() });
      const pivot = new THREE.Group(); pivot.position.set(s * 0.2, 0.185, -0.02); head.add(pivot); const earG = leaf(0.062, 0.19, 0.026), ear = add(pivot, earG, skin); ear.rotation.set(-0.1, s * -0.35, s * -1.62); add(ear, leaf(0.039, 0.145, 0.014, 0.018), this.earInner ??= mat('#b9786a', { roughness: 0.7 }), 0, 0.016, 0);
      fur(ear, earG, Math.round(90 * furScale), { material: headFur, strand, len: [0.014, 0.026], lie: 0.5, comb: () => UP, skip: (p, n) => n.z > 0.3 && Math.abs(p.x) < 0.035 }); this.ears.push({ pivot, side: s, b: 0, bv: 0, e: 0, ev: 0 });
      add(ear, new THREE.SphereGeometry(0.014, 12, 9), gilt, s * -0.034, 0.05, 0.024);
    }
    const bare = (p) => { const q = F.parts(p.x, p.y, p.z); return q.dn < 0.014 || q.dm < 0.024 || p.y < -0.03 || p.y > 0.31 || p.z < -0.04 || goggled(p.x, p.y, p.z) > 0.1 || OLGA.eyes.some((e) => sphere(p.x, p.y, p.z, e.c, e.r) < 0.02); };
    fur(head, headGeo, Math.round((furScale > 1 ? 1500 : 500) * furScale), { material: headFur, strand, len: [0.008, 0.016], lie: 0.72, lock: 4, skip: bare });

    // ---- her hair ----
    // Parted down the middle, right to the back of her neck, and pulled tight into where each plait starts.
    const ROOT = [0.196, 0.13, -0.105], HAIR = rgb(OLGAS.blonde), DEEP = rgb(OLGAS.dark), line = (b) => 0.62 - 0.22 * ss(0.5, 1.2, b) - 0.42 * ss(1.15, 1.75, b) - 0.5 * ss(1.7, 2.4, b);
    const cap = shell((u, a) => { const e0 = line(wrap(a)), e = e0 + (Math.PI / 2 - e0) * u, [x0, y0, z0] = reach(F, a, 0.2, e, 0), way = Math.atan2(y0 - ROOT[1], z0 - ROOT[2]), g = Math.pow(Math.abs(Math.sin(way * 17 + 0.5 * Math.sin(way * 5))), 0.6), part = bump(x0, 0.011) * (1 - ss(0.03, 0.0, u)), [x, y, z] = reach(F, a, 0.2, e, (0.008 + 0.016 * ss(0, 0.12, u) + 0.0045 * g) * (1 - 0.75 * part)); return [x, y, z, g * (1 - 0.8 * part)]; }, { rows: 44, seg: 150 });
    const dye = (g) => { const c = g.attributes.color ?? g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)).attributes.color; for (let i = 0; i < c.count; i++) { const k = c.getX(i); c.setXYZ(i, ...HAIR.map((v, q) => DEEP[q] + (v - DEEP[q]) * k)); }; return g; };
    add(head, dye(cap), mane); const pull = (p) => this.v3.set((p.x < 0 ? -1 : 1) * ROOT[0] * 1.15 - p.x, ROOT[1] - p.y, ROOT[2] - p.z).normalize();
    fur(head, cap, Math.round(1500 * furScale), { ...golden, len: [0.045, 0.085], lie: 0.93, lock: 5, mess: 0.22, comb: pull, skip: (p) => Math.abs(p.x) < 0.012 || (p.z > 0.02 && p.y < 0.4) });
    for (const s of [-1, 1]) add(head, dye(ball(0.064, 0.95, 1.05, 0.95, 20)), mane, s * ROOT[0], ROOT[1], ROOT[2]);
    // The headband: three stripes of it, over her ears and round the back.
    { const mid = (a) => 0.374 - 0.095 * ss(0.5, 2.6, wrap(a)), W = 0.031; [-1, 0, 1].forEach((k) => add(head, shell((u, a) => { const y = mid(a) + (k + u - 0.5) * W, e = (y - mid(a)) / (1.5 * W); return reach(F, a, y, 0, 0.031 + 0.012 * Math.sqrt(Math.max(0, 1 - e * e)) + (k ? 0 : 0.0015)); }, { rows: 8, seg: 96 }), k ? orange : cream)); }

    this.bodySpheres = [sphereAt(torso, 0, 0.06, 0, 0.31), sphereAt(torso, 0, 0.45, 0.01, 0.32), sphereAt(head, 0, 0.19, 0.0, 0.225), ...[-1, 1].flatMap((s) => [sphereAt(torso, s * 0.2, 0.58, 0.0, 0.225), sphereAt(torso, s * 0.17, 0.26, 0.0, 0.27), sphereAt(torso, s * 0.16, -0.1, 0, 0.27)])];
    // The plaits.
    this.tails = [-1, 1].map((s) => new Plait(mane, s)); for (const t of this.tails) this.clothGroup.add(t.mesh);
    this.anchors = [-1, 1].map((s) => [[s * 0.21, 0.13, -0.118], [s * 0.21 + 0.1, 0.13, -0.118 + s * 0.03], [s * 0.255, 0.055, -0.175]].map((p) => { const o = new THREE.Object3D(); o.position.set(...p); head.add(o); return o; }));

    // ---- arms ----
    this.arms = [-1, 1].map((s) => {
      const shoulder = new THREE.Group(); shoulder.position.set(s * 0.345, 0.65, 0); torso.add(shoulder); const up = lengthOf([[-0.5, 0.108, 0], [-0.3, 0.117, 0], [-0.1, 0.134, 0], [0.12, 0.142, 0]], s, { top: 0.115, cap: 0.12, seed: s }); add(shoulder, run(up, -0.5, 0.1149), suit);
      add(shoulder, striped(run(up, -0.29, -0.29 + WIDE * 0.86, { rows: 12, seg: 48 }, 0.0035), 12, 48, true, 8), stripes);
      const elbow = new THREE.Group(); elbow.position.y = -0.48; shoulder.add(elbow); add(elbow, ball(0.109), plain); add(elbow, run(lengthOf([[-0.4, 0.084, 0], [-0.2, 0.1, 0], [0.03, 0.111, 0]], s, { seed: 2 + s }), -0.38, 0.03), suit);
      // Gloves: cream, padded, and up over her cuffs.
      const cuff = tube([[0.075, -0.435], [0.084, -0.43], [0.098, -0.37], [0.11, -0.31], [0.106, -0.3], [0.09, -0.31]], { seg: 40 }); add(elbow, cuff, glove); add(elbow, striped(shell((u, a) => { const y = -0.385 + 0.056 * u, r = 0.0985 + (y + 0.37) * 0.2 + 0.0015; return [Math.sin(a) * r, y, Math.cos(a) * r, 1]; }, { rows: 4, seg: 40 }), 4, 40, true, 6), stripes);
      const { hand, fingers } = bareHand(elbow, s, glove, glove, { palm: [1.22, 1.2, 0.95], thick: 1.5, spread: 0.046 }); shoulder.rotation.z = s * 0.12; if (s > 0) snowball(this, hand); return { shoulder, elbow, hand, fingers, side: s, curl: 0.4 };
    });

    // ---- legs: flares ----
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * 0.17, 0, 0); hip.rotation.order = 'ZXY'; hips.add(hip); const thigh = lengthOf([[-0.5, 0.142, 0], [-0.3, 0.158, 0], [-0.1, 0.176, 0], [0.05, 0.178, 0]], s, { top: 0.05, seed: s, folds: 0.8 }), side = (f, y0, y1, w, rows = 26) => striped(run(f, y0, y1, { rows, seg: 16, from: s * Math.PI / 2 - w, wide: w * 2 }, 0.0035), rows, 16, false, 9); add(hip, run(thigh, -0.5, 0.0499), suit); add(hip, side(thigh, -0.49, 0.0, 0.56), stripes);
      const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee); add(knee, ball(0.142), plain);
      const shin = lengthOf([[-0.415, 0.155, 0.085], [-0.34, 0.151, 0.066], [-0.22, 0.142, 0.03], [-0.1, 0.136, 0.006], [0.03, 0.143, 0]], s, { seed: 3 + s, folds: 0.9 }); add(knee, run(shin, -0.415, 0.03, { rows: 36, seg: 56 }), suit); add(knee, side(shin, -0.412, 0.03, 0.56), stripes);
      { const S = seam((t) => shin(-0.413, turn(t), 0.001).slice(0, 3), (t) => facing(turn(t)), 80, true); add(knee, band(S, 0.014, 0.01, { closed: true }), plain); add(knee, stitching(seam((t) => shin(-0.388, turn(t), 0.004).slice(0, 3), (t) => facing(turn(t)), 80, true), { closed: true, long: 0.012, gap: 0.009, thick: 0.0034 }), thread); }
      // (Padded at the knee, in ribs.)
      add(knee, shell((u, a) => { const y = -0.09 + 0.18 * u, e = 1 - Math.pow(Math.abs(a) / 0.72, 4), r = 0.142 + 0.02 * Math.abs(Math.sin(u * Math.PI * 5)) * e * Math.sqrt(Math.sin(Math.PI * Math.min(0.98, 0.02 + u))) + 0.002; return [Math.sin(a) * r, y, Math.cos(a) * r, 0.62 + 0.38 * Math.abs(Math.sin(u * Math.PI * 5))]; }, { rows: 40, seg: 22, from: -0.72, wide: 1.44 }), suit);
      // Boots: orange, plastic, with clips.
      const ankle = new THREE.Group(); ankle.position.y = -0.45; knee.add(ankle); add(ankle, tube([[0.112, -0.04], [0.116, 0.03], [0.119, 0.14], [0.11, 0.15]], { seg: 36 }), boot);
      const foot = new THREE.SphereGeometry(0.108, 26, 18); foot.scale(1.14, 0.8, 1.84); foot.translate(0, -0.002, 0.1); add(ankle, foot, boot); const slab = (h, k, y, m) => { const g = new THREE.CylinderGeometry(0.111 * k, 0.114 * k, h, 34); g.scale(1.12, 1, 1.76); g.translate(0, y, 0.096); return add(ankle, g, m); }; slab(0.014, 1.02, -0.042, glove); slab(0.034, 1.01, -0.062, sole);
      for (const [z, y] of [[0.14, 0.062], [0.2, 0.04]]) { add(ankle, cord([[-s * 0.1, y - 0.035, z - 0.02], [-s * 0.05, y + 0.012, z], [0, y + 0.024, z + 0.004], [s * 0.06, y + 0.008, z], [s * 0.112, y - 0.04, z - 0.02]], 0.008, 16), sole); add(ankle, new THREE.BoxGeometry(0.014, 0.044, 0.026), steel, s * 0.108, y - 0.018, z - 0.012).rotation.z = s * 0.6; }
      const toes = new THREE.Group(); toes.position.set(0, -0.03, 0.27); ankle.add(toes); add(toes, ball(0.105, 1.1, 0.72, 0.8), boot, 0, 0.018, -0.008); const tip = (h, k, y, m) => { const g = new THREE.CylinderGeometry(0.109 * k, 0.112 * k, h, 32); g.scale(1.1, 1, 0.82); return add(toes, g, m, 0, y, 0); }; tip(0.014, 1.02, -0.012, glove); tip(0.034, 1.01, -0.032, sole);
      const clumps = footClumps(); ankle.add(clumps); return { hip, knee, ankle, toes, side: s, clumps, toe: 0 };
    });
    joined(this.root, new Set([suit, plain, stripes, thread, belt, gilt, steel, glove, boot, sole]));
  }
  get v3() { return this.tmp3 ??= new THREE.Vector3(); }
  sticking() {
    const { head, torso } = this;
    return [[head, 0.03, 0.44, 0.0, 0.1, 0.15], [head, -0.14, 0.4, 0.1, 0.06, 0.55], [head, 0.02, 0.19, 0.26, 0.045, 0.75], [torso, -0.33, 0.68, 0.02, 0.11, 0.25], [torso, 0.33, 0.67, -0.03, 0.1, 0.4], [torso, 0.16, 0.42, 0.29, 0.12, 0.35], [torso, -0.18, 0.16, 0.28, 0.1, 0.65], [torso, 0.14, 0.5, -0.28, 0.12, 0.5], [torso, -0.2, -0.08, -0.28, 0.1, 0.85],
      ...this.arms.map((arm, i) => [arm.elbow, 0, -0.18, 0.1, 0.07, 0.45 + i * 0.3]), ...this.legs.map((leg, i) => [leg.knee, 0, -0.14, 0.14, 0.08, 0.3 + i * 0.35])];
  }
  setNight(on) { for (const m of this.skinMats) m.emissive.set(on ? '#07302e' : '#000000'); }
  // The medal swings, and clonks her on the chest.
  secondary(dt, apparent) {
    super.secondary(dt, apparent); const h = Math.min(dt, 1 / 30), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), [a, b] = this.ears, S = this.sway, q = (this.qIn ??= new THREE.Quaternion()), w = (this.windIn ??= new THREE.Vector3()), g = (this.downIn ??= new THREE.Vector3());
    this.torso.getWorldQuaternion(q).invert(); w.copy(apparent).applyQuaternion(q); g.set(0, -1, 0).applyQuaternion(q); const k = w.length() / 260, x = g.x + w.x * k, y = g.y + w.y * k, z = g.z + w.z * k;
    S.v += (90 * (clamp(Math.atan2(-z, -y), -1.6, 0.02) - S.x) - 6 * S.v - (a.b + b.b) * 26) * h; S.x += S.v * h; if (S.x > 0) { S.x = 0; S.v = Math.min(0, S.v) * -0.35; } if (S.x < -1.7) { S.x = -1.7; S.v = 0; } S.w += (80 * (clamp(x * 0.8, -0.5, 0.5) - S.z) - 5 * S.w + (b.b - a.b) * 14) * h; S.z = clamp(S.z + S.w * h, -0.5, 0.5); this.medal.rotation.set(S.x, 0, S.z);
  }
}
