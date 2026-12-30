// Bruno: the biggest curmudgeon there is, most of it below the chest. Somebody moved his chair, once. It wasn't far. Now he takes it with him.
//
// The green of a pine wood with nobody in it. He starts small, at the top, with a head like a pebble, and goes on getting wider all the
// way down. A ginger beard as far as his belt, which something's moved into (he hasn't noticed; it seems rude to say). A lumberjack's
// shirt that used to reach, braces, cord trousers, boots. And, roped to his back where he can keep an eye on it, the chair.
//
// Chuck's joints, as Gert's are (gert.js), and then somewhat enlarged, all of him (size: character.js). What he's made with: tailor.js. His head: sdf.js.
import * as THREE from 'three';
import { CharacterRig, mat, limb, undercoat, leather, strandGeometry, furMaterial, footClumps, grow } from './character.js';
import { rgb, add, stitches, tube, ring, ball, shell, at, cord, hand as bareHand, CLOTH, seam, band, stitching, sphereAt, snowball, eyes, joined } from './tailor.js';
import { BRUNO, brunoField, sculpt, sphere, ss } from './sdf.js';
import { toGeometry } from './lod.js';

export const BRUNOS = { size: 1.16, green: '#2a6848', ginger: '#d0641c', red: '#c22a25', black: '#1d1a20', brace: '#f0b429', cords: '#6b4a2e', boot: '#b8742e', cream: '#f3ead2', teal: '#1f8f9c', pine: '#e0ad66' };
const QUIRKS = { idle: ['grumble', 'sniff', 'lookback', 'yawn', 'grumble', 'lookback', 'tap'], walk: ['lookback', 'grumble', 'sneeze'], wade: ['headshake', 'sneeze', 'fling'], run: ['lookback'] };
const DOWN = new THREE.Vector3(0, -1, 0), OUT = { [-1]: new THREE.Vector3(-0.85, 0.3, 0.3).normalize(), 1: new THREE.Vector3(0.85, 0.3, 0.3).normalize() };

// Where there's hair on his head (> 0): none on top; a fringe of it round the back; and the beard, from in front of his ears.
const fringe = (x, y, z) => Math.min(0.235 - 0.25 * Math.max(0, z + 0.02) - y + 0.02 * Math.sin(x * 40), y - 0.05, 0.05 - z);
const bearded = (x, y, z) => Math.min(0.055 + 0.13 * ss(0.075, 0.15, Math.abs(x)) - y, z + 0.045);

export function brunoHead(size) {
  const geo = toGeometry(sculpt('bruno', size)), F = brunoField(), pos = geo.attributes.position.array, n = pos.length / 3, col = new Float32Array(n * 3), aNose = new Float32Array(n);
  const green = rgb(BRUNOS.green), pale = rgb('#6fae83'), rosy = rgb('#d3664c'), hair = rgb('#b04e12');
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], p = F.parts(x, y, z), c = [...green], to = (t, w) => { for (let k = 0; k < 3; k++) c[k] += (t[k] - c[k]) * w; };
    to(pale, 0.45 * ss(0.06, 0.15, z) + 0.25 * ss(0.33, 0.385, y)); for (const s of [-1, 1]) to(rosy, 0.5 * ss(0.05, 0.01, Math.hypot(x - s * 0.108, y - 0.155, (z - 0.14) * 0.8)));
    let sock = 0; for (const e of BRUNO.eyes) sock = Math.max(sock, ss(0.024, 0.003, sphere(x, y, z, e.c, e.r))); for (let k = 0; k < 3; k++) c[k] *= 1 - sock * 0.45;
    const wn = ss(0.012, -0.003, p.dn); to(rosy, wn * 0.85); to(hair, Math.max(ss(-0.006, 0.01, fringe(x, y, z)), ss(-0.004, 0.01, bearded(x, y, z))) * (1 - wn));
    to([0.03, 0.012, 0.01], ss(0.014, 0.005, p.dm)); col.set(c, i * 3); aNose[i] = wn;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aNose', new THREE.BufferAttribute(aNose, 1)); return geo;
}

const bump = (d, w) => Math.exp(-(d * d) / (w * w)), wrap = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
// All of him, from under the seat of his trousers to his neck: [height, how far out to the side, to the front, how far forward].
const BODY = [[-0.4, 0.04, 0.04, 0], [-0.37, 0.27, 0.24, 0], [-0.28, 0.43, 0.37, 0.005], [-0.14, 0.535, 0.475, 0.02], [0.0, 0.58, 0.54, 0.04], [0.13, 0.575, 0.55, 0.05], [0.28, 0.505, 0.485, 0.045], [0.43, 0.41, 0.39, 0.025], [0.57, 0.335, 0.31, 0.005], [0.69, 0.265, 0.245, 0], [0.78, 0.195, 0.19, 0.005], [0.84, 0.165, 0.165, 0.01]];
const bodyAt = (y, a, off = 0) => { const [w, d, z] = at(BODY, y), r = 1 / Math.hypot(Math.sin(a) / w, Math.cos(a) / d) + off; return [Math.sin(a) * r, y, Math.cos(a) * r + z]; };
// The shirt: hung from his shoulders, pulled tight over the middle, and given up on at the front. (The fourth: darker in a crease.)
const hem = (a) => -0.2 + 0.2 * ss(1.5, 0.25, wrap(a)) + 0.03 * ss(2.2, 3.1, wrap(a)) + 0.008 * Math.sin(a * 7);
const shirtAt = (y, a, off = 0) => {
  const b = wrap(a), c = 0.008 * Math.sin(a * 13 + 1.5 * Math.sin(a * 5)) * ss(-0.02, -0.16, y) + 0.007 * Math.sin(y * 44 - b * 9) * bump(b - 1.25, 0.5) * bump(y - 0.4, 0.16) + 0.006 * Math.sin(y * 38 + b * 6 + Math.sin(a * 2)) * bump(b - 2.5, 0.6) * bump(y - 0.33, 0.2) + 0.005 * Math.sin(b * 22 - y * 14) * bump(b - 0.3, 0.3) * bump(y - 0.06, 0.12);
  const p = bodyAt(y, a, 0.024 + c + 0.014 * ss(0.05, 0, y - hem(a)) - 0.034 * ss(waist(a) + 0.03, waist(a) - 0.03, y) * ss(1.5, 2.0, b) + off); p.push(1 + Math.max(-0.36, Math.min(0.05, c * 42 - 0.05))); return p;
};
// His trousers, round the middle, up to where the belly starts.
const waist = (a) => -0.1 - 0.075 * ss(1.7, 0.2, wrap(a));
const seatAt = (y, a, off = 0) => { const c = 0.007 * Math.sin(a * 11 + 2 * Math.sin(a * 3)) * ss(-0.12, -0.2, y) * ss(-0.36, -0.26, y), p = bodyAt(y, a, 0.02 + 0.012 * ss(1.4, 2.0, wrap(a)) + c + off); p.push(1 + Math.max(-0.3, Math.min(0.06, c * 34 - 0.03))); return p; };
// A length of trouser leg, from the top down: r0 round at the top, r1 at the bottom, all in folds.
const legOf = (r0, r1, top, len, s, k = 1, seed = 0) => shell((u, a) => { const y = top - len * (1 - u), end = Math.sqrt(Math.min(1, (1 - u) * 5)), c = k * (0.013 * Math.sin(y * 52 + 2.2 * Math.sin(a + seed) + a * s) * (0.35 + 0.65 * ss(0.75, 0.1, u)) + 0.006 * Math.sin(a * 5 + y * 20 + seed)), r = (r1 + (r0 - r1) * u + c) * end; return [Math.sin(a) * r, y, Math.cos(a) * r, 1 + Math.max(-0.34, Math.min(0.06, c * 26 - 0.06))]; }, { rows: 34, seg: 48 });
// A lock of hair, thick in the middle and gone at the end: through pts, r at its thickest.
const lock = (pts, r, n = 22, peak = 0.35) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, 1, 10), P = g.attributes.position, c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); for (let i = 0; i <= n; i++) { const t = i / n, m = c.getPointAt(t), k = r * (t < peak ? 0.55 + 0.45 * Math.sin((t / peak) * Math.PI / 2) : Math.pow(Math.cos(((t - peak) / (1 - peak)) * Math.PI / 2), 0.8) + 0.02); for (let j = 0; j <= 10; j++) { const q = i * 11 + j; P.setXYZ(q, m.x + (P.getX(q) - m.x) * k, m.y + (P.getY(q) - m.y) * k, m.z + (P.getZ(q) - m.z) * k); } } g.computeVertexNormals(); return g; };
// A length of beard, L long, hung from y = 0: half as wide as w(u), half as thick as d(u) (u: 0 at the end, 1 at the top); in locks, that wander.
const beardOf = (L, w, d, over = 0.05, seed = 0) => shell((u, a) => {
  const y = over - (L + over) * (1 - u), way = a + 0.35 * Math.sin(y * 13 + seed) * Math.sin(a) + 0.16 * Math.sin(y * 21 + a * 2 + seed), g = Math.abs(Math.sin(way * 6.5)), k = 0.8 + 0.2 * Math.pow(g, 0.6), end = Math.sqrt(Math.min(1, (1 - u) * 6)), W = w(u) * end, D = d(u) * end;
  return [Math.sin(a) * W * k + 0.02 * Math.sin(y * 9 + seed) * (1 - u), y - (1 - u) ** 4 * 0.07 * (1 - g), Math.cos(a) * D * k, 0.5 + 0.5 * Math.pow(g, 0.8)];
}, { rows: 44, seg: 104 });

let checks = null;   // Red and black, as big as your hand: where they cross, in between.
const CHECK = () => checks ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = BRUNOS.red; g.fillRect(0, 0, 128, 128); for (const [x, y, w, h] of [[0, 0, 64, 128], [0, 0, 128, 64]]) { g.fillStyle = 'rgba(24,18,24,0.62)'; g.fillRect(x, y, w, h); } g.fillStyle = BRUNOS.black; g.fillRect(0, 0, 64, 64); g.lineWidth = 1; for (let k = -128; k < 128; k += 4) { g.strokeStyle = k % 8 ? 'rgba(0,0,0,0.13)' : 'rgba(255,170,150,0.1)'; g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 128, 128); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 0.17, 1 / 0.17); t.anisotropy = 8; return t; })();

// The beard, how it hangs when he's stood about: out over his chest, then down over the rest of him. (Less than that, and it'd be inside him.)
const HANG = [-0.6, -0.36];

export class BrunoRig extends CharacterRig {
  build(furScale) {
    this.size = BRUNOS.size; this.headAt = [0, 0.8, 0.055]; this.girths = [[-0.05, 0.55], [0.15, 0.58], [0.38, 0.46], [0.6, 0.33]]; this.armOut = 0.58; this.lampAt = [0, 0.285, -0.005]; this.lampSize = 0.64; this.quirks = QUIRKS;
    const strand = strandGeometry('#1c4a32', '#5a9a72'), ginger = strandGeometry('#9c3f0a', '#f59a3c');
    const furMat = furMaterial(this.uniforms), headFur = furMaterial(this.headU), coat = undercoat(), hide = leather(), NS = (k) => new THREE.Vector2(k, k), skin = mat(BRUNOS.green, { map: coat.map, normalMap: coat.normal, normalScale: NS(0.5), roughness: 0.8 }), face = mat('#ffffff', { vertexColors: true, roughness: 0.75 });
    const flannel = CLOTH.flannel(), rib = CLOTH.rib(), web = CLOTH.duck(), braid = CLOTH.braid(), pine = CLOTH.pine(), V = stitches();
    const shirt = mat('#ffffff', { map: CHECK(), normalMap: flannel.normalMap, normalScale: NS(0.8), roughness: 0.95, vertexColors: true, side: THREE.DoubleSide }), cords = mat(BRUNOS.cords, { ...rib, normalScale: NS(1), roughness: 0.92, vertexColors: true, side: THREE.DoubleSide }), brace = mat(BRUNOS.brace, { ...web, normalScale: NS(0.9), roughness: 0.8, side: THREE.DoubleSide });
    const boot = mat('#a9682a', { normalMap: hide.normal, normalScale: NS(0.35), roughness: 0.55 }), dark = mat('#4a2812', { normalMap: hide.normal, normalScale: NS(0.35), roughness: 0.6 }), sole = mat('#241a14', { roughness: 0.85 }), welt = mat('#e8cf9a', { roughness: 0.8 }), lace = mat('#d8322c', { ...braid, normalScale: NS(1), roughness: 0.85 }), wool = mat(BRUNOS.cream, { map: V, roughness: 1 }), band2 = mat(BRUNOS.red, { map: V, roughness: 1 });
    const brass = mat('#d8a23a', { metalness: 0.7, roughness: 0.3 }), rope = mat('#d9bd86', { ...braid, normalScale: NS(1.3), roughness: 0.95 }), thread = mat('#fff0c8', { roughness: 0.8 }), nail = mat('#cfc79a', { roughness: 0.4 }), wood = mat(BRUNOS.pine, { ...pine, normalScale: NS(0.6), roughness: 0.55 }), teal = mat(BRUNOS.teal, { map: V, roughness: 1 }), twig = mat('#6a4526', { roughness: 0.95 });
    const mane = mat('#c05a18', { roughness: 0.9, vertexColors: true });
    this.skinMats = [skin, face, furMat, headFur, mane]; this.bare = [skin, face, boot];
    const own = (o) => { o.userData.own = true; return o; }, fur = (...a) => own(grow(...a)), coatOf = { material: furMat, strand }, beardly = { material: headFur, strand: ginger }, turn = (t) => -Math.PI + t * Math.PI * 2, facing = (a) => [Math.sin(a), 0, Math.cos(a)];

    // ---- the whole of him ----
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.96; this.root.add(hips);
    const torso = this.torso = new THREE.Group(); torso.rotation.x = 0.16; hips.add(torso);
    // (What's showing: a strip of him, between the shirt and the trousers. It's got a belly button in it.)
    const middle = shell((u, a) => { const y = -0.26 + 0.34 * u, [x, , z] = bodyAt(y, a, 0.004), dip = 0.05 * bump(Math.hypot(wrap(a) * 0.55, y + 0.075), 0.026); return [x, y, z - dip]; }, { rows: 40, seg: 150 }); add(torso, middle, skin);
    add(torso, new THREE.SphereGeometry(0.022, 12, 8), mat('#17402b', { roughness: 0.9 }), 0, -0.075, bodyAt(-0.075, 0)[2] - 0.036);
    fur(torso, middle, Math.round(900 * furScale), { ...coatOf, len: [0.02, 0.036], lie: 0.8, skip: (p) => p.z < 0.12 || p.y > 0.03 || Math.hypot(p.x, p.y + 0.075) < 0.045 }); fur(torso, middle, Math.round(170 * furScale), { material: furMat, strand: ginger, len: [0.022, 0.04], lie: 0.72, skip: (p) => p.z < 0.2 || Math.abs(p.x) > 0.075 || p.y > 0.02 || Math.hypot(p.x, p.y + 0.075) < 0.036 });
    add(torso, shell((u, a) => { const y0 = hem(a); return shirtAt(y0 + (0.8 - y0) * u, a); }, { rows: 64, seg: 128 }), shirt);
    { const S = seam((t) => shirtAt(hem(turn(t)) + 0.004, turn(t), 0.001).slice(0, 3), (t) => facing(turn(t)), 170, true); add(torso, band(S, 0.012, 0.012, { closed: true }), shirt.clone()).material.vertexColors = false; add(torso, stitching(seam((t) => shirtAt(hem(turn(t)) + 0.026, turn(t), 0.0005).slice(0, 3), (t) => facing(turn(t)), 170, true), { closed: true, long: 0.011, gap: 0.008, thick: 0.003 }), thread); }
    // Down the front, buttons, doing their best. (There was one more.)
    { const w = 0.055, front = (u, a) => { const y0 = hem(0); return shirtAt(y0 + (0.72 - y0) * u, a, 0.006).slice(0, 3); }; add(torso, shell(front, { rows: 30, seg: 6, from: -w * 1.05, wide: w * 2.1 }), shirt.clone()).material.vertexColors = false; const horn = mat('#f3e2b8', { roughness: 0.35 });
      for (const s of [-1, 1]) add(torso, stitching(seam((t) => { const y = 0.01 + 0.7 * t; return shirtAt(y, s * w * 0.82, 0.0075).slice(0, 3); }, () => [0, 0, 1], 50), { long: 0.01, gap: 0.008, thick: 0.003 }), thread);
      for (const y of [0.17, 0.31, 0.45]) { const p = shirtAt(y, 0, 0.012), q = shirtAt(y + 0.02, 0, 0.012), b = add(torso, new THREE.CylinderGeometry(0.02, 0.022, 0.01, 20), horn, ...p.slice(0, 3)); b.rotation.x = Math.PI / 2 - Math.atan2(p[2] - q[2], 0.02); } }
    // A collar, two points of it, mostly lost to the beard; and a pocket with a biscuit in, for later.
    add(torso, tube([[0.178, 0.75], [0.2, 0.735], [0.232, 0.7], [0.244, 0.698], [0.222, 0.745], [0.19, 0.8], [0.17, 0.802]], { seg: 56 }), shirt.clone(), 0, 0.012, 0.006).material.vertexColors = false;
    { const c = 0.98, w = 0.21, box = (y0, y1, off, m) => { const o = add(torso, shell((u, a) => shirtAt(y0 + (y1 - y0) * u, a, off * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.8)) + 0.003).slice(0, 3), { rows: 12, seg: 14, from: c - w, wide: w * 2 }), m); return o; }; const plain = shirt.clone(); plain.vertexColors = false; box(0.3, 0.44, 0.018, plain); const e = (t) => shirtAt(0.44, c - w + 2 * w * t, 0.012).slice(0, 3); add(torso, band(seam(e, () => facing(c), 14), 0.022, 0.009), plain); add(torso, stitching(seam(e, () => facing(c), 14), { shift: 0.006, lift: 0.006, long: 0.01, gap: 0.007 }), thread);
      const [x, y, z] = shirtAt(0.45, c, 0.004), b = add(torso, new THREE.CylinderGeometry(0.044, 0.044, 0.014, 22), mat('#d9a45c', { roughness: 0.9 }), x, y + 0.006, z); b.rotation.set(Math.PI / 2, 0, -c, 'ZXY'); b.rotation.set(1.35, 0, 0); b.rotation.order = 'YXZ'; b.rotation.y = c; for (const [u, v] of [[0, 0.02], [0.018, -0.004], [-0.02, 0.0], [0.004, -0.022]]) add(b, new THREE.SphereGeometry(0.0055, 8, 6), twig, u, 0.007, v); }

    // ---- trousers: cord, and up to a point ----
    add(torso, shell((u, a) => { const y1 = waist(a); return seatAt(-0.4 + (y1 + 0.4) * u, a); }, { rows: 30, seg: 110 }), cords);
    { const S = seam((t) => seatAt(waist(turn(t)) - 0.012, turn(t), 0.004).slice(0, 3), (t) => facing(turn(t)), 150, true); add(torso, band(S, 0.052, 0.014, { closed: true }), cords.clone()).material.vertexColors = false; for (const k of [-1, 1]) add(torso, stitching(S, { closed: true, shift: k * 0.019, lift: 0.0072, long: 0.012, gap: 0.009, thick: 0.0032 }), thread); }
    // Braces: over his shoulders, and buttoned to the trousers, which is all that's keeping them there.
    for (const s of [-1, 1]) for (const back of [0, 1]) {
      const way = (t) => (back ? Math.PI - s * (0.62 - 0.12 * t) : s * (0.62 + 0.1 * t + 0.25 * t ** 3)), y = (t) => (back ? -0.07 : -0.145) + (0.77 - (back ? -0.07 : -0.145)) * t, off = back ? 0.03 : 0.032, P = (t) => { const a = way(t), h = y(t), k = ss(-0.03, 0.03, h - hem(a)); return bodyAt(h, a, off + 0.026 * k - 0.004).slice(0, 3); };
      const S = seam(P, (t) => { const a = way(t); return [Math.sin(a), 0.25, Math.cos(a)]; }, 44); add(torso, band(S, 0.062, 0.009), brace); for (const e of [-1, 1]) add(torso, stitching(S, { shift: e * 0.024, lift: 0.0048, long: 0.012, gap: 0.009, thick: 0.0034 }), lace);
      const tab = seam((t) => { const a = way(0); return bodyAt(y(0) + 0.045 - 0.085 * t, a, off + 0.006 + 0.004 * Math.sin(t * 3)).slice(0, 3); }, () => facing(way(0)), 8); add(torso, band(tab, 0.046, 0.011), dark); const [bx, by, bz] = bodyAt(y(0) - 0.02, way(0), off + 0.014); const b = add(torso, new THREE.CylinderGeometry(0.0145, 0.016, 0.01, 18).rotateX(Math.PI / 2), brass, bx, by, bz); b.rotation.y = way(0);
      if (!back) { const [x, h, z] = P(0.16), k = new THREE.Group(); k.position.set(x, h, z); k.rotation.y = way(0.16); torso.add(k); for (const q of [-1, 1]) add(k, new THREE.BoxGeometry(0.076, 0.009, 0.012), brass, 0, q * 0.021, 0.007); for (const q of [-1, 1]) add(k, new THREE.BoxGeometry(0.009, 0.05, 0.012), brass, q * 0.036, 0, 0.007); }
    }

    // ---- the chair ----
    // (It faces out behind him, as if you might like to sit down. Don't.)
    const chair = this.chair = new THREE.Group(); chair.position.set(0, 0.155, -0.562); chair.rotation.x = 0.31; torso.add(chair); this.rattle = { x: 0, v: 0, z: 0, w: 0 };
    { const round = (r0, r1, len, x, y, z, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(r1, r0, len, 14), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len, uv.getX(i) * 0.12); const o = add(chair, g, wood, x, y, z); o.rotation.set(rx, 0, rz); return o; };
      const plank = (w, h, d, x, y, z, m = wood) => { const g = new THREE.BoxGeometry(w, h, d, 8, 1, 1), P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) { const k = 1 - (2 * P.getX(i) / w) ** 2; P.setZ(i, P.getZ(i) + 0.03 * k); uv.setXY(i, P.getX(i) + y, P.getY(i) + P.getZ(i)); } g.computeVertexNormals(); return add(chair, g, m, x, y, z); };
      for (const s of [-1, 1]) {
        round(0.021, 0.018, 0.86, s * 0.192, 0.1, -0.02); add(chair, ball(0.027, 1, 1.15, 1, 16), wood, s * 0.192, 0.54, -0.02); round(0.017, 0.0225, 0.35, s * 0.2, -0.155, -0.335, -0.05, s * -0.03); round(0.013, 0.013, 0.3, s * 0.195, -0.19, -0.18, Math.PI / 2);
        for (const y of [0.42, 0.1]) for (const k of [-0.012, 0.002, 0.016]) add(chair, new THREE.TorusGeometry(0.0255, 0.0085, 7, 18).rotateX(Math.PI / 2), rope, s * 0.192, y + k, -0.02);   // (tied on)
      }
      round(0.013, 0.013, 0.39, 0, -0.14, -0.337, 0, Math.PI / 2); round(0.013, 0.013, 0.38, 0, -0.21, -0.02, 0, Math.PI / 2);
      { const g = new THREE.BoxGeometry(0.45, 0.034, 0.36, 10, 1, 8), P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setX(i, x * (1 - 0.07 * (z / 0.36 + 0.5))); P.setY(i, P.getY(i) - (P.getY(i) > 0 ? 0.008 * bump(Math.hypot(Math.abs(x) - 0.09, z + 0.01), 0.09) : 0)); uv.setXY(i, x, z + P.getY(i)); } g.computeVertexNormals(); add(chair, g, wood, 0, 0.02, -0.18); }
      plank(0.36, 0.05, 0.016, 0, 0.17, -0.02); plank(0.36, 0.05, 0.016, 0, 0.27, -0.02); plank(0.37, 0.135, 0.018, 0, 0.43, -0.02);
      // Whose it is, burnt into it with a poker.
      const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = '900 150px "Arial Black", Impact, system-ui, sans-serif'; g.strokeStyle = 'rgba(120,60,15,0.55)'; g.lineWidth = 16; g.strokeText('MINE', 256, 104, 460); g.fillStyle = '#35160a'; g.fillText('MINE', 256, 104, 460);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const sign = new THREE.PlaneGeometry(0.31, 0.116, 8, 1).rotateY(Math.PI), P = sign.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, 0.03 * (1 - (2 * P.getX(i) / 0.37) ** 2) - 0.0115); sign.computeVertexNormals(); add(chair, sign, mat('#ffffff', { map: t, transparent: true, alphaTest: 0.2, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.43, -0.02);
      // A cushion, knitted. (Gert owed him one.)
      const cg = ball(0.2, 1, 0.24, 0.84, 34), Q = cg.attributes.position; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), k = Math.pow(Math.max(Math.abs(x) / 0.2, Math.abs(z) / 0.168, 0.01), 0.0); void k; const a = Math.atan2(z / 0.84, x), sq = 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 3.4) + Math.pow(Math.abs(Math.sin(a)), 3.4), 1 / 3.4); Q.setXYZ(i, x * sq * 0.98, y * (1 - 0.55 * bump(Math.hypot(x, z), 0.045)), z * sq * 0.98); } cg.computeVertexNormals(); add(chair, cg, teal, 0, 0.075, -0.185);
      add(chair, new THREE.CylinderGeometry(0.018, 0.018, 0.008, 16), mat(BRUNOS.brace, { roughness: 0.4 }), 0, 0.104, -0.185); for (const s of [-1, 1]) for (const e of [-1, 1]) add(chair, cord([[s * 0.165, 0.07, -0.04], [s * 0.19 + e * 0.018, 0.075, -0.052], [s * 0.2 + e * 0.03, 0.03, -0.06], [s * 0.2 + e * 0.022, -0.03 - e * 0.01, -0.05]], 0.0055, 12), teal); }
    // And what holds it on: round and round, and one of his knots.
    for (const [y, w] of [[0.5, 0], [0.485, 0.02], [0.245, 0], [0.228, -0.02]]) { const loop = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2, b = wrap(a), p = shirtAt(y - 0.035 * Math.cos(a) + w * Math.sin(a * 2) * 0.4, a, 0.03 - 0.018 * ss(1.1, 0.5, b)); return [p[0], p[1], p[2] - 0.05 * ss(2.4, 2.8, b)]; }); add(torso, cord(loop, 0.0125, 130, true), rope); }

    // ---- the head, such as it is ----
    const head = this.head = new THREE.Group(); head.position.set(...this.headAt); torso.add(head);
    const headGeo = brunoHead(2), skull = add(head, headGeo, face), F = brunoField();
    this.other = { part: 'bruno', head: brunoHead, skull, wool: [[wool, [BRUNOS.cream]], [band2, [BRUNOS.red]], [teal, [BRUNOS.teal]]], cloth: [[shirt, 0.6, '#ff9c84'], [cords, 0.7, '#d9a878'], [brace, 0.3, '#fff0b0']], eyes: [], sheen: [0.08, 0.2, 0.13], iris: [[0.62, 0.42, 0.1], [0.28, 0.14, 0.03]] };
    const bone = mat('#fff0c6', { roughness: 0.35 }), tuskG = new THREE.ConeGeometry(0.016, 0.085, 10); tuskG.translate(0, 0.02, 0); BRUNO.tusks.forEach(([x, y, z]) => { const t = add(head, tuskG, bone, x * 0.9, y - 0.03, z + 0.052); t.rotation.set(0.1, 0, -Math.sign(x) * 0.16); });
    eyes(this, BRUNO, { iris: '#c9952a', shut: [0.16, 0.24], tilt: 0.3, lid: skin }); this.ears = [];
    for (const s of [-1, 1]) {
      // Brows: a pair of small ginger animals. Ears: two buttons.
      const brow = add(head, new THREE.CapsuleGeometry(0.024, 0.075, 5, 12), mane.clone(), s * 0.074, 0.287, 0.142); brow.material.vertexColors = false; brow.rotation.set(0, s * 0.42, Math.PI / 2 + s * 0.24); fur(brow, brow.geometry, Math.round(230 * furScale), { ...beardly, len: [0.035, 0.062], lie: 0.78, lock: 5, mess: 0.7, comb: () => OUT[s] });
      const pivot = new THREE.Group(); pivot.position.set(s * 0.163, 0.205, -0.025); pivot.rotation.y = s * 0.5; head.add(pivot); add(pivot, ball(0.047, 0.45, 1.05, 0.9, 18), skin, s * 0.014, 0, 0); add(pivot, ball(0.029, 0.4, 1, 0.9, 14), mat('#a8705e', { roughness: 0.7 }), s * 0.026, 0, 0.008); this.ears.push({ pivot, side: s, b: 0, bv: 0, e: 0, ev: 0 });
    }
    fur(head, headGeo, Math.round(260 * furScale), { ...beardly, len: [0.035, 0.06], lie: 0.78, lock: 5, comb: () => DOWN, skip: (p) => bearded(p.x, p.y, p.z) < 0.004 || p.y < 0.06 || Math.abs(p.x) < 0.1 });   // sideburns
    // A fringe, round the back; and on top, the three that stayed.
    fur(head, headGeo, Math.round(1100 * furScale), { ...beardly, len: [0.045, 0.085], lie: 0.62, lock: 5, comb: () => DOWN, skip: (p) => fringe(p.x, p.y, p.z) < 0.004 });
    for (const [x, z, t] of [[-0.016, 0.0, -0.6], [0.008, -0.02, 0.35], [0.024, 0.012, 1.1]]) add(head, lock([[x, 0.37, z], [x + t * 0.008, 0.41, z + 0.004], [x + t * 0.034, 0.436, z + 0.014], [x + t * 0.062, 0.428, z + 0.032]], 0.0048, 18, 0.2), mane.clone()).material.vertexColors = false;
    fur(head, headGeo, Math.round(360 * furScale), { material: headFur, strand, len: [0.01, 0.018], lie: 0.7, lock: 4, skip: (p) => { if (fringe(p.x, p.y, p.z) > -0.012 || bearded(p.x, p.y, p.z) > -0.01 || p.y > 0.3 || p.y < 0.02) return true; const q = F.parts(p.x, p.y, p.z); return q.dn < 0.014 || BRUNO.eyes.some((e) => sphere(p.x, p.y, p.z, e.c, e.r) < 0.018); } });

    // ---- the beard ----
    // What's on his chin goes where his chin goes: from ear to ear, and well out.
    const chin = shell((u, a) => { const b = Math.abs(a), y1 = 0.046 + 0.145 * ss(0.6, 1.5, b), y0 = -0.17 + 0.09 * ss(0.7, 1.9, b), y = y0 + (y1 - y0) * u, way = a * 8 + 0.8 * Math.sin(y * 22 + a * 3), g = Math.abs(Math.sin(way)), out = 0.012 + (0.075 - 0.03 * ss(0.8, 1.9, b)) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.88)), 0.7) + 0.017 * g * (1 - Math.pow(Math.abs(u * 2 - 1), 4)), r = 1 / Math.hypot(Math.sin(a) / 0.158, Math.cos(a) / 0.148) + out; return [Math.sin(a) * r, y, Math.cos(a) * r * 1.02 + 0.006, 0.5 + 0.5 * g]; }, { rows: 26, seg: 96, from: -1.95, wide: 3.9 }); mane.side = THREE.DoubleSide; add(head, chin, mane);
    fur(head, chin, Math.round(2300 * furScale), { ...beardly, len: [0.07, 0.13], lie: 0.82, lock: 6, comb: (p) => this.v3.set(p.x * 0.9, -1, 0.35).normalize(), skip: (p, n) => n.z < -0.55 && p.z > 0 });
    // The moustache: over his mouth, out past his cheeks, and up at the ends (that's not him smiling).
    for (const s of [-1, 1]) { const m = lock([[s * 0.004, 0.112, 0.206], [s * 0.05, 0.1, 0.216], [s * 0.112, 0.066, 0.196], [s * 0.172, 0.062, 0.158], [s * 0.212, 0.1, 0.134], [s * 0.208, 0.136, 0.13]], 0.041, 26, 0.3); add(head, m, mane.clone()).material.vertexColors = false; fur(head, m, Math.round(640 * furScale), { ...beardly, len: [0.04, 0.07], lie: 0.9, lock: 5, mess: 0.5, comb: (p) => this.v3.set(s, p.x * s < 0.1 ? -0.55 : p.x * s < 0.17 ? 0.05 : 1.6, p.x * s < 0.17 ? -0.3 : 0).normalize() }); }
    // The rest hangs down his front in two lengths, and goes its own way.
    const fall = this.fall = [new THREE.Group(), new THREE.Group()]; fall[0].position.set(this.headAt[0], this.headAt[1] - 0.07, this.headAt[2] + 0.17); fall[0].rotation.x = HANG[0]; torso.add(fall[0]); fall[1].position.set(0, -0.33, 0.012); fall[1].rotation.x = HANG[1] - HANG[0]; fall[0].add(fall[1]); this.hang = [0, 1].map((i) => ({ x: HANG[i], v: 0, z: 0, w: 0 }));
    const upper = beardOf(0.42, (u) => 0.15 + 0.075 * Math.sin(Math.PI * Math.min(1, 0.25 + 0.6 * (1 - u))), () => 0.085, 0.08), lower = beardOf(0.5, (u) => 0.222 * Math.pow(Math.sin(Math.PI * 0.5 * Math.min(1, 0.05 + u * 1.15)), 0.55), (u) => 0.03 + 0.05 * ss(0, 0.5, u), 0.06, 1.7);
    for (const [i, g, n, o] of [[0, upper, 2300, 0.1], [1, lower, 2500, 0.14]]) { add(fall[i], g, mane); fur(fall[i], g, Math.round(n * furScale), { ...beardly, len: [0.08, 0.1 + o * 0.45], lie: 0.86, lock: 7, comb: (p) => this.v3.set(p.x * 0.7 + 0.35 * Math.sin(p.y * 17 + p.x * 9 + i), -1, 0.12).normalize(), skip: (p) => p.z < -0.02 }); }
    // Twigs; half a fir cone; and somebody in a nest.
    for (const [i, x, y, z, a, b, L] of [[0, 0.13, -0.18, 0.1, 0.9, 0.5, 0.14], [1, -0.07, -0.2, 0.085, -0.7, 0.4, 0.16], [1, 0.1, -0.06, 0.09, 1.2, 0.3, 0.11]]) { const t = new THREE.Group(); t.position.set(x, y, z); t.rotation.set(b, 0, a); fall[i].add(t); add(t, new THREE.CylinderGeometry(0.004, 0.0065, L, 7), twig); add(t, new THREE.CylinderGeometry(0.0025, 0.004, L * 0.4, 6), twig, 0.016, L * 0.18, 0.004).rotation.z = -0.8; }
    { const nest = new THREE.Group(); nest.position.set(-0.105, -0.17, 0.098); nest.rotation.set(0.5, -0.2, 0.05); fall[0].add(nest); for (let k = 0; k < 26; k++) { const a = k * 2.4, r = 0.05 + 0.012 * Math.sin(k * 5.1), o = add(nest, new THREE.CylinderGeometry(0.0035, 0.0045, 0.075, 5), k % 3 ? twig : rope, Math.cos(a) * r, -0.012 + 0.026 * ((k * 7) % 5) / 5, Math.sin(a) * r); o.rotation.set(Math.PI / 2 + 0.3 * Math.sin(k * 3.7), 0, -a + 0.35 * Math.sin(k * 1.9), 'XZY'); }
      const bird = this.bird = new THREE.Group(); nest.add(bird); const blue = mat('#3f9be0', { roughness: 0.8 }), yellow = mat('#ffdc4a', { roughness: 0.8 }), white = mat('#fbfbf4', { roughness: 0.8 }), ink = mat('#16161c', { roughness: 0.3 });
      add(bird, ball(0.036, 0.95, 1.05, 1.05, 16), yellow, 0, 0.02, 0); add(bird, ball(0.031, 1, 0.92, 1, 16), white, 0, 0.062, 0.004); const cap = add(bird, new THREE.SphereGeometry(0.0325, 16, 8, 0, Math.PI * 2, 0, 1.12), blue, 0, 0.0635, 0.003); cap.rotation.x = -0.18; for (const s of [-1, 1]) { add(bird, new THREE.SphereGeometry(0.0058, 8, 6), ink, s * 0.0165, 0.066, 0.0285); add(bird, ball(0.024, 0.4, 0.8, 1.2, 12), blue, s * 0.033, 0.022, -0.006); } const beak = add(bird, new THREE.ConeGeometry(0.007, 0.02, 8), ink, 0, 0.057, 0.042); beak.rotation.x = Math.PI / 2; bird.userData.at = 0; }

    this.bodySpheres = [sphereAt(torso, 0, 0.05, 0.03, 0.57), sphereAt(torso, 0, 0.5, 0.0, 0.38), sphereAt(head, 0, 0.18, 0.02, 0.22)];

    // ---- arms: sleeves rolled up. He's always just about to do something ----
    this.arms = [-1, 1].map((s) => {
      const shoulder = new THREE.Group(); shoulder.position.set(s * 0.33, 0.66, 0); torso.add(shoulder); const sleeve = legOf(0.15, 0.142, 0.13, 0.58, s, 0.75, 1 + s); add(shoulder, sleeve, shirt);
      const elbow = new THREE.Group(); elbow.position.y = -0.48; shoulder.add(elbow); add(elbow, tube([[0.1, -0.1], [0.136, -0.102], [0.148, -0.085], [0.149, -0.04], [0.142, -0.02], [0.15, -0.012], [0.151, 0.03], [0.142, 0.046], [0.1, 0.048]], { seg: 40 }), shirt.clone()).material.vertexColors = false;
      const fore = limb(0.112, 0.078, 0.38, skin, 0.22); elbow.add(fore); fur(elbow, fore.geometry, Math.round(620 * furScale), { ...coatOf, len: [0.022, 0.038], lie: 0.8, skip: (p) => p.y > -0.1 }); fur(elbow, fore.geometry, Math.round(300 * furScale), { material: furMat, strand: ginger, len: [0.024, 0.042], lie: 0.8, skip: (p) => p.y > -0.12 || p.y < -0.33 || p.x * s < 0.01 });
      const { hand, fingers } = bareHand(elbow, s, skin, nail, { palm: [1.3, 1.25, 0.95], thick: 1.5, spread: 0.05 }); shoulder.rotation.z = s * 0.12; if (s > 0) snowball(this, hand); return { shoulder, elbow, hand, fingers, side: s, curl: 0.4 };
    });

    // ---- legs, two, short ----
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * 0.17, 0, 0); hip.rotation.order = 'ZXY'; hips.add(hip); add(hip, legOf(0.235, 0.178, 0.02, 0.56, s, 1, s), cords);
      const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee); add(knee, legOf(0.184, 0.158, 0.13, 0.34, -s, 1, 3 + s), cords); add(knee, tube([[0.13, -0.235], [0.166, -0.236], [0.174, -0.225], [0.174, -0.165], [0.166, -0.152], [0.14, -0.15]], { seg: 44 }), cords.clone()).material.vertexColors = false;
      if (s > 0) { const f = (u, a) => { const y = -0.07 + 0.15 * u, r = 0.196 + 0.004 * Math.sin(a * 9); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, p = add(knee, shell(f, { rows: 10, seg: 16, from: -0.42, wide: 0.8 }), shirt.clone()); p.material.vertexColors = false; const e = (t) => { const q = t * 4, i = Math.floor(q) % 4, w = q - Math.floor(q), [u, v] = [[w, 0], [1, w], [1 - w, 1], [0, 1 - w]][i]; return f(0.07 + 0.86 * v, -0.38 + 0.72 * u); }; add(knee, stitching(seam(e, () => [0, 0, 1], 64, true), { long: 0.018, gap: 0.012, thick: 0.006, lift: 0.003, closed: true }), brace); }
      // Socks, turned over the top of the boots; boots, for standing in rivers in.
      add(knee, tube([[0.12, -0.34], [0.126, -0.27], [0.126, -0.2]], { seg: 32 }), wool); add(knee, ring(0.127, 0.03), wool, 0, -0.29, 0); add(knee, ring(0.131, 0.0275), band2, 0, -0.262, 0);
      const ankle = new THREE.Group(); ankle.position.y = -0.45; knee.add(ankle); add(ankle, tube([[0.118, -0.05], [0.121, 0.02], [0.124, 0.08], [0.13, 0.13], [0.124, 0.138], [0.11, 0.136]], { seg: 36 }), boot); { const back = seam((t) => { const y = 0.13 - 0.16 * t; return [0, y, -0.1235 - 0.004 * t]; }, () => [0, 0, -1], 10); add(ankle, band(back, 0.034, 0.008), dark); for (const e of [-1, 1]) add(ankle, stitching(back, { shift: e * 0.012, lift: 0.0045, long: 0.01, gap: 0.007, thick: 0.003 }), welt); add(ankle, cord([[-0.012, 0.128, -0.128], [-0.011, 0.165, -0.138], [0.011, 0.165, -0.138], [0.012, 0.128, -0.128]], 0.006, 14), lace); const cup = ball(0.112, 1.1, 0.62, 1.05, 24); add(ankle, cup, dark, 0, -0.012, -0.022); }
      add(ankle, tube([[0.1235, 0.098], [0.1325, 0.1], [0.1345, 0.13], [0.127, 0.136]], { seg: 36 }), dark);
      const foot = new THREE.SphereGeometry(0.112, 26, 18); foot.scale(1.16, 0.82, 1.84); foot.translate(0, -0.002, 0.1); add(ankle, foot, boot); const slab = (h, k, y, m) => { const g = new THREE.CylinderGeometry(0.114 * k, 0.117 * k, h, 34); g.scale(1.12, 1, 1.78); g.translate(0, y, 0.096); return add(ankle, g, m); }; slab(0.012, 1.03, -0.04, welt); slab(0.036, 1.02, -0.062, sole);
      for (let i = 0; i < 5; i++) { const y = 0.106 - i * 0.02, z = [0.124, 0.127, 0.134, 0.15, 0.172][i], w = 0.05 - i * 0.002; add(ankle, cord([[-w, y, z - 0.028], [-w * 0.4, y - 0.004, z + 0.002], [w * 0.4, y - 0.014, z + 0.004], [w, y - 0.018, z - 0.026]], 0.0062, 10), lace); for (const e of [-1, 1]) add(ankle, ball(0.0088, 1, 1, 0.8, 8), brass, e * w, y - (e > 0 ? 0.018 : 0), z - 0.026); }
      for (const e of [-1, 1]) { const l = add(ankle, new THREE.TorusGeometry(0.024, 0.006, 7, 18), lace, e * 0.026, 0.112, 0.136); l.scale.set(1.2, 0.72, 1); l.rotation.z = e * -0.4; add(ankle, cord([[0, 0.112, 0.138], [e * 0.018, 0.085, 0.15], [e * 0.034, 0.062, 0.152]], 0.0056, 8), lace); }
      const toes = new THREE.Group(); toes.position.set(0, -0.03, 0.27); ankle.add(toes); add(toes, ball(0.108, 1.12, 0.74, 0.84), dark, 0, 0.018, -0.006); const tip = (h, k, y, m) => { const g = new THREE.CylinderGeometry(0.112 * k, 0.115 * k, h, 32); g.scale(1.1, 1, 0.84); return add(toes, g, m, 0, y, 0.0); }; tip(0.012, 1.03, -0.01, welt); tip(0.036, 1.02, -0.032, sole);
      const clumps = footClumps(); ankle.add(clumps); return { hip, knee, ankle, toes, side: s, clumps, toe: 0 };
    });
    joined(this.root, new Set([brace, dark, sole, welt, lace, brass, rope, thread, wood, twig, boot]));
  }
  get v3() { return this.tmp3 ??= new THREE.Vector3(); }
  sticking() {
    const { head, torso } = this;
    return [[head, 0.03, 0.37, 0.0, 0.07, 0.15], [head, -0.12, 0.3, 0.06, 0.05, 0.55], [head, 0.0, 0.2, 0.25, 0.04, 0.75], [this.fall[0], 0.08, -0.12, 0.1, 0.09, 0.3], [this.fall[1], -0.06, -0.16, 0.08, 0.09, 0.5], [torso, -0.35, 0.62, 0.02, 0.12, 0.25], [torso, 0.36, 0.6, -0.03, 0.11, 0.4], [torso, 0.42, 0.2, 0.36, 0.12, 0.35], [torso, -0.4, 0.05, 0.4, 0.12, 0.65], [torso, 0.44, 0.2, -0.34, 0.12, 0.5], [this.chair, 0.08, 0.1, -0.24, 0.1, 0.4], [this.chair, -0.1, 0.5, -0.02, 0.07, 0.7],
      ...this.arms.map((arm, i) => [arm.elbow, 0, -0.18, 0.09, 0.07, 0.45 + i * 0.3]), ...this.legs.map((leg, i) => [leg.knee, 0, -0.05, 0.16, 0.08, 0.3 + i * 0.35])];
  }
  setNight(on) { for (const m of this.skinMats) m.emissive.set(on ? '#0d2a1c' : '#000000'); }
  // The beard goes where it's pulled and where it's blown (not through him, though); the chair rattles; and the lodger keeps its head down when it's windy.
  secondary(dt, apparent) {
    super.secondary(dt, apparent); const h = Math.min(dt, 1 / 30), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), [a, b] = this.ears, t = this.t; for (const e of this.ears) e.pivot.rotation.set(0, e.side * 0.5, 0);
    const q = (this.qIn ??= new THREE.Quaternion()), w = (this.windIn ??= new THREE.Vector3()), g = (this.downIn ??= new THREE.Vector3()); this.torso.getWorldQuaternion(q).invert(); w.copy(apparent).applyQuaternion(q); g.set(0, -1, 0).applyQuaternion(q); const v = w.length(), k = v / 150, fx = g.x + w.x * k, fy = g.y + w.y * k, fz = g.z + w.z * k, blow = clamp(v / 18, 0, 1);
    const turn = this.head.rotation; let up = 0, over = 0;
    this.hang.forEach((s, i) => {
      const want = clamp(Math.atan2(-fz, -fy), -2.3, HANG[i]), side = clamp(fx * 0.8, -0.6, 0.6) + blow * (0.05 + 0.07 * i) * Math.sin(t * (8.5 + i * 2.6) - i * 1.5);   // (straight down, or the way it's blown)
      s.v += ((70 - i * 15) * (want - s.x) - (9 - i * 2) * s.v - (a.b + b.b) * (3 + i * 5)) * h; s.x += s.v * h; if (s.x > HANG[i]) { s.x = HANG[i]; s.v = Math.min(0, s.v) * -0.2; } s.w += ((60 - i * 15) * (side - s.z) - (7 - i * 1.5) * s.w) * h; s.z = clamp(s.z + s.w * h, -0.7, 0.7);
      this.fall[i].rotation.set(s.x - up, i ? 0 : turn.y * 0.45, s.z - over); up = s.x; over = s.z;
    });
    const R = this.rattle; R.v += (-260 * R.x - 9 * R.v - (a.b + b.b) * 26) * h; R.x = clamp(R.x + R.v * h, -0.02, 0.1); R.w += (-240 * R.z - 9 * R.w + (b.b - a.b) * 22) * h; R.z = clamp(R.z + R.w * h, -0.09, 0.09); this.chair.rotation.set(0.31 - R.x, 0, R.z);
    const B = this.bird, u = B.userData, calm = v < 5 && !this.falling ? 1 : 0; u.at += (calm - u.at) * Math.min(1, h * (calm ? 1.6 : 12)); B.position.y = -0.062 + 0.062 * u.at + 0.004 * Math.sin(t * 5.1) * u.at; B.rotation.set(0, 0.7 * Math.sign(Math.sin(t * 0.9)) * ss(0.1, 0.35, Math.abs(Math.sin(t * 0.9))) * u.at, 0);
  }
}
