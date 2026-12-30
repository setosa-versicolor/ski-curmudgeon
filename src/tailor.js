// What the other curmudgeons are made with (gert.js, duke.js, mort.js, pip.js, bruno.js, olga.js): knitting and cloth by the metre, bodies of any shape, hands, eyes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, capsule } from './character.js';
import { canvasTexture } from './util3d.js';

export const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const add = (parent, geo, material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, material); o.position.set(x, y, z); parent.add(o); return o; };
export const curve = (pts, r, n = 16, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), closed), n, r, 8, closed);
export const sphereAt = (parent, x, y, z, r) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return { o, r }; };

// Knitting: rows of V's, in greys, for whatever colour the wool is. Or in stripes, eight rows of each colour.
export function stitches(stripes = ['#ffffff']) {
  const H = 64 * stripes.length, t = canvasTexture(64, H, (g, w, h) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let y = -8; y < h + 8; y += 8) for (let x = 0; x < w; x += 16) for (const [dy, c, lw] of [[1.5, '#6a6a6a', 6], [0, '#ffffff', 4.4]]) {
      g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x + 2.5, y + dy); g.lineTo(x + 8, y + 7 + dy); g.lineTo(x + 13.5, y + dy); g.stroke();
    }
    if (stripes.length > 1) { g.globalCompositeOperation = 'multiply'; stripes.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, h - 64 * (i + 1), w, 64); }); g.globalCompositeOperation = 'source-over'; }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 0.084, 1 / (0.064 * stripes.length)); return t;   // (four stitches across the picture, and eight rows up it, as in chuckscarf.js)
}
// A length of knitting made round: pts, [radius, height] from the bottom up; deep: how deep it is for its width. Its uv are in metres.
export function tube(pts, { deep = 1, from = 0, wide = Math.PI * 2, seg = 48 } = {}) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, from, wide), uv = g.attributes.uv, R = Math.max(...pts.map((p) => p[0]));
  let len = 0; const along = pts.map((p, i) => (len += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * R * wide, along[i % pts.length]);
  g.scale(1, 1, deep); g.computeVertexNormals(); return g;
}
export const ring = (R, r, deep = 1) => { const g = new THREE.TorusGeometry(R, r, 14, 48), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 2 * Math.PI * r, uv.getX(i) * 2 * Math.PI * R); g.rotateX(Math.PI / 2); g.scale(1, 1, deep); g.computeVertexNormals(); return g; };
export const ball = (r, sx = 1, sy = 1, sz = 1, seg = 28) => { const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), uv = g.attributes.uv; g.scale(sx, sy, sz); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.28 * r, uv.getY(i) * 3.14 * r); g.computeVertexNormals(); return g; };
// A limb's uv, in metres too.
export const metres = (o, r, len) => { const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.28 * r, uv.getY(i) * len); return o; };

// A skin of any shape: fn(u, a) → [x, y, z], u from 0 at the bottom to 1 at the top, a the way it faces (0: front); and if there's a fourth, how light it is (for a material with vertexColors). (Joined up at the back.)
export function shell(fn, { rows = 24, seg = 64, from = -Math.PI, wide = Math.PI * 2, plain = false } = {}) {
  const g = new THREE.LatheGeometry(Array.from({ length: rows + 1 }, (_, j) => new THREE.Vector2(1, j)), seg, from, wide), P = g.attributes.position, uv = g.attributes.uv, n = rows + 1;
  let shade = null;
  for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) { const [x, y, z, k] = fn(j / rows, from + (i / seg) * wide), q = i * n + j; P.setXYZ(q, x, y, z); if (k !== undefined) (shade ??= new Float32Array(P.count * 3)).fill(k, q * 3, q * 3 + 3); }
  if (shade) g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  if (!plain) { const R = Math.max(...Array.from({ length: P.count }, (_, k) => Math.abs(P.getX(k)))) || 0.2; for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) uv.setXY(i * n + j, (from + (i / seg) * wide) * R, P.getY(i * n + j)); }
  g.computeVertexNormals(); if (wide > 6.28) { const N = g.attributes.normal, last = seg * n; for (let j = 0; j < n; j++) { const v = new THREE.Vector3(N.getX(j) + N.getX(last + j), N.getY(j) + N.getY(last + j), N.getZ(j) + N.getZ(last + j)).normalize(); N.setXYZ(j, v.x, v.y, v.z); N.setXYZ(last + j, v.x, v.y, v.z); } }
  return g;
}
// Down a table of [height, …widths]: what they are at y, smoothly.
export function at(table, y) {
  let i = 1; while (i < table.length - 1 && y > table[i][0]) i++;
  const a = table[i - 1], b = table[i], t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))), p = table[i - 2] ?? a, q = table[i + 1] ?? b;
  return a.slice(1).map((v, k) => { k++; const m0 = ((b[k] - p[k]) / (b[0] - p[0])) * (b[0] - a[0]), m1 = ((q[k] - a[k]) / (q[0] - a[0])) * (b[0] - a[0]), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1; });
}

// A bare hand on the end of an arm (s: which side): thick: its fingers, for Chuck's; long: how long they are.
export function hand(elbow, s, skin, nail, { palm = [1, 1.2, 0.7], thick = 1, long = 1, spread = 0.035 } = {}) {
  const h = new THREE.Group(); h.position.y = -0.47; h.rotation.y = -s * 1.2; elbow.add(h); add(h, ball(0.07, ...palm, 20), skin);
  const fingers = [], bit = (r, len) => { const o = capsule(r * thick, len * long, '#fff'); o.material = skin; return o; };
  for (let f = -1; f <= 1; f++) {
    const root = new THREE.Group(); root.position.set(f * spread, -0.05 * palm[1], 0.01); root.rotation.set(-0.35 + Math.abs(f) * 0.1, 0, f * 0.18); h.add(root); root.add(bit(0.022, 0.07));
    const knuckle = new THREE.Group(); knuckle.position.y = -0.082 * long; root.add(knuckle); knuckle.add(bit(0.02, 0.065));
    const n = add(knuckle, new THREE.SphereGeometry(0.0125 * thick, 8, 6), nail, 0, -0.072 * long, -0.012 * thick); n.scale.set(1, 1.3, 0.5);
    fingers.push({ root, knuckle, base: root.rotation.x });
  }
  const thumb = add(h, new THREE.CapsuleGeometry(0.021 * thick, 0.05 * long, 6, 12), skin, -s * 0.068 * palm[0], -0.025, 0.035); thumb.rotation.set(-0.5, 0, -s * 0.55);
  return { hand: h, fingers };
}
export const snowball = (rig, h) => { const b = rig.ball = add(h, new THREE.SphereGeometry(0.09, 12, 10), mat('#f6f9ff', { roughness: 0.8 }), 0, -0.11, 0.06); b.visible = false; };

// Eyes, in their sockets, and their lids. field: where they are (sdf.js). shut: how far the left and right lids are down.
export function eyes(rig, field, { iris, shut, tilt = 0.22, lid: skin, big = 1 }) {
  const irisMat = mat(iris, { roughness: 0.35 }), pupilMat = mat('#0f0d12', { roughness: 0.2 }), white = mat('#f3f0e2', { roughness: 0.3 }), glint = new THREE.MeshBasicMaterial({ color: '#fffbe8' }), { head } = rig, out = rig.other.eyes; rig.lids = [];
  for (const e of field.eyes) {
    const s = e.side, k = (e.r / 0.062) * big, eye = add(head, new THREE.SphereGeometry(e.r, 20, 14), white, ...e.c), look = new THREE.Group(); look.position.copy(eye.position); look.rotation.set(0.05, -s * 0.12, 0); head.add(look);
    const bits = [add(look, new THREE.SphereGeometry(0.034 * k, 16, 10), irisMat, 0, 0, e.r - 0.006), add(look, new THREE.SphereGeometry(0.019 * k, 14, 8), pupilMat, 0, 0, e.r + 0.002), add(look, new THREE.SphereGeometry(0.0065 * k, 6, 4), glint, -0.01 * k, 0.012 * k, e.r + 0.008)];
    bits[0].scale.z = bits[1].scale.z = 0.4; out.push({ eye, look, bits, r: e.r });
    const lid = add(head, new THREE.SphereGeometry(e.r + 0.006, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), skin, ...e.c); lid.userData.base = shut[s < 0 ? 0 : 1]; lid.rotation.set(lid.userData.base, 0, s * tilt); rig.lids.push(lid);
  }
}
// An ear, pointed: w wide, l long, d thick.
export const leaf = (w, l, d, z = 0) => { const G = new THREE.SphereGeometry(1, 22, 16), P = G.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = (y + 1) / 2, wide = Math.sin(Math.PI * Math.pow(Math.min(1, k * 0.94 + 0.03), 0.62)) / Math.max(0.12, Math.sqrt(1 - y * y)); P.setXYZ(i, P.getX(i) * w * wide, k * l, P.getZ(i) * d + z - 0.05 * k * k); } G.computeVertexNormals(); return G; };

// ---------- cloth ----------
// A bit of cloth that repeats: size, metres across; draw(g, W, r): its height, in greys, white highest (r: a random number). deep: how far
// the light finds the bumps; dark: how dark it goes between them. → what to give mat().
function cloth(size, W, draw, { deep = 2, dark = 0.4 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d', { willReadFrequently: true }); let seed = 7177; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, W); draw(g, W, r); const src = g.getImageData(0, 0, W, W), h = (x, y) => src.data[(((y + W) % W) * W + ((x + W) % W)) * 4] / 255;
  const n = document.createElement('canvas'); n.width = n.height = W; const ng = n.getContext('2d'), nd = ng.createImageData(W, W), cd = g.createImageData(W, W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * deep, dy = (h(x, y + 1) - h(x, y - 1)) * deep, l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4, v = (1 - dark + dark * h(x, y)) * 255;
    nd.data[i] = (-dx / l * 0.5 + 0.5) * 255; nd.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; nd.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; nd.data[i + 3] = 255; cd.data[i] = cd.data[i + 1] = cd.data[i + 2] = v; cd.data[i + 3] = 255;
  }
  ng.putImageData(nd, 0, 0); g.putImageData(cd, 0, 0); const map = new THREE.CanvasTexture(c), normalMap = new THREE.CanvasTexture(n); map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size, 1 / size); t.anisotropy = 8; } return { map, normalMap };
}
const grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;
export const CLOTH = {
  // A P.E. vest: all little holes.
  airtex: () => cloth(0.052, 128, (g, W) => {
    for (let y = 0; y < W; y += 4) for (let x = 0; x < W; x += 4) { g.fillStyle = grey(205 + 36 * ((x / 4 + y / 4) % 2)); g.fillRect(x, y, 4, 4); }
    for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) { const x = (i + (j & 1 ? 0.5 : 0)) * 32 + 16, y = j * 32 + 16, q = g.createRadialGradient(x, y, 0, x, y, 13); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(0.58, 'rgba(12,12,12,1)'); q.addColorStop(0.74, 'rgba(255,255,255,0.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); }
  }, { deep: 1.7, dark: 0.62 }),
  // Ribbing: cuffs, bindings, socks, elastic.
  rib: () => cloth(0.036, 64, (g, W) => { for (let x = 0; x < W; x++) { g.fillStyle = grey(70 + 185 * Math.pow(Math.abs(Math.sin((x / 16) * Math.PI)), 0.7)); g.fillRect(x, 0, 1, W); } g.fillStyle = 'rgba(0,0,0,0.13)'; for (let y = 0; y < W; y += 4) g.fillRect(0, y, W, 1.4); }, { deep: 1.5, dark: 0.45 }),
  // Nylon: a fine slant to it, and creases from the bag it lives in.
  nylon: () => cloth(0.2, 256, (g, W, r) => {
    g.fillStyle = grey(190); g.fillRect(0, 0, W, W); g.lineCap = 'round';
    for (let k = 0; k < 46; k++) { const x = r() * W, y = r() * W, a = r() * 6.28, L = 22 + r() * 70, w = 3 + r() * 9, up = r() < 0.5; for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) for (let q = 3; q > 0; q--) { g.strokeStyle = up ? 'rgba(255,255,255,0.10)' : 'rgba(60,60,60,0.10)'; g.lineWidth = (w * q) / 2; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * L * 0.5 + 6, y + oy + Math.sin(a) * L * 0.5 - 6, x + ox + Math.cos(a) * L, y + oy + Math.sin(a) * L); g.stroke(); } }
    g.strokeStyle = 'rgba(0,0,0,0.10)'; g.lineWidth = 1.2; for (let k = -W; k < W * 2; k += 4) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + W, W); g.stroke(); }
  }, { deep: 2.4, dark: 0.34 }),
  // Canvas: over one, under one.
  duck: () => cloth(0.034, 128, (g, W) => { for (let y = 0; y < W; y += 8) for (let x = 0; x < W; x += 8) { const over = (x + y) / 8 % 2, q = over ? g.createLinearGradient(x, 0, x + 8, 0) : g.createLinearGradient(0, y, 0, y + 8); q.addColorStop(0, grey(40)); q.addColorStop(0.5, grey(over ? 255 : 205)); q.addColorStop(1, grey(40)); g.fillStyle = q; g.fillRect(x, y, 8, 8); } }, { deep: 1.4, dark: 0.5 }),
  // Towelling: loops, thousands of them.
  terry: () => cloth(0.044, 128, (g, W, r) => { g.fillStyle = grey(60); g.fillRect(0, 0, W, W); for (let k = 0; k < 1500; k++) { const x = r() * W, y = r() * W, v = 120 + r() * 135; for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) { g.strokeStyle = grey(v); g.lineWidth = 2; g.beginPath(); g.arc(x + ox, y + oy, 3, r() * 0.2 + 3.1, 6.4); g.stroke(); } } }, { deep: 1.8, dark: 0.5 }),
  // Flannel: a slant to it, and brushed.
  flannel: () => cloth(0.06, 128, (g, W, r) => { g.fillStyle = grey(170); g.fillRect(0, 0, W, W); g.lineWidth = 2.6; for (let k = -W; k < W * 2; k += 8) { g.strokeStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.moveTo(k, 0); g.lineTo(k + W, W); g.stroke(); } for (let k = 0; k < 900; k++) { const x = r() * W, y = r() * W, a = r() * 6.28, v = r() < 0.5 ? 40 : 255; g.strokeStyle = `rgba(${v},${v},${v},0.3)`; g.lineWidth = 1.1; for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * 6, y + oy + Math.sin(a) * 6); g.stroke(); } } }, { deep: 1.3, dark: 0.3 }),
  // Pine, planed: grain, and a knot or two.
  pine: () => cloth(0.3, 256, (g, W, r) => { g.fillStyle = grey(215); g.fillRect(0, 0, W, W); for (let y = 0; y < W; y += 3 + r() * 5) { g.strokeStyle = `rgba(60,60,60,${0.12 + r() * 0.3})`; g.lineWidth = 0.8 + r() * 1.8; g.beginPath(); for (let x = -8; x <= W + 8; x += 8) { const b = 14 * Math.exp(-(((x - 150) / 34) ** 2)) * Math.sign(y - 118) * Math.exp(-(((y - 118) / 60) ** 2)); g.lineTo(x, y + b + 2.4 * Math.sin((x / W) * 6.283 + y)); } g.stroke(); } g.fillStyle = 'rgba(40,40,40,0.75)'; g.beginPath(); g.ellipse(150, 118, 13, 7, 0, 0, 7); g.fill(); }, { deep: 0.8, dark: 0.6 }),
  // Cord: plaited.
  braid: () => cloth(0.02, 64, (g, W) => { g.fillStyle = grey(50); g.fillRect(0, 0, W, W); g.lineCap = 'round'; for (let y = -16; y < W + 16; y += 16) for (let x = 0; x < W; x += 32) for (const s of [0, 1]) { g.strokeStyle = grey(235); g.lineWidth = 9; g.beginPath(); g.moveTo(x + (s ? 30 : 2), y + (s ? 8 : 0)); g.lineTo(x + 16, y + 9 + (s ? 8 : 0)); g.stroke(); } }, { deep: 1.6, dark: 0.55 }),
};
// Along an edge on something (P(t), t from 0 to 1): where it is, which way it runs, which way's out, and which way's across.
export function seam(P, out, n, closed = false) {
  const at = Array.from({ length: closed ? n : n + 1 }, (_, i) => new THREE.Vector3(...P(i / n))), N = at.length;
  return at.map((p, i) => { const a = at[closed ? (i - 1 + N) % N : Math.max(0, i - 1)], b = at[closed ? (i + 1) % N : Math.min(N - 1, i + 1)], along = b.clone().sub(a).normalize(), o = new THREE.Vector3(...out(i / n)).normalize(), across = new THREE.Vector3().crossVectors(o, along).normalize(); return { p, along, out: new THREE.Vector3().crossVectors(along, across).normalize(), across }; });
}
// A band sewn along it: w wide, h thick. (shift: how far across from the edge.)
export function band(S, w, h, { closed = false, shift = 0, lift = 0 } = {}) {
  const M = 8, pos = [], uv = [], idx = [], N = S.length; let len = 0; const rows = closed ? N + 1 : N;
  for (let i = 0; i < rows; i++) { const { p, across, out } = S[i % N]; if (i) len += p.distanceTo(S[(i - 1) % N].p); for (let j = 0; j <= M; j++) { const t = (j / M) * Math.PI * 2, x = Math.cos(t), y = Math.sin(t), X = Math.sign(x) * Math.pow(Math.abs(x), 0.7) * w / 2 + shift, Y = Math.sign(y) * Math.pow(Math.abs(y), 0.8) * h / 2 + lift; pos.push(p.x + across.x * X + out.x * Y, p.y + across.y * X + out.y * Y, p.z + across.z * X + out.z * Y); uv.push(len, (j / M) * 2 * (w + h)); } }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// And the stitches that hold it on: each long, and as far apart again by gap.
export function stitching(S, { shift = 0, lift = 0.001, long = 0.0085, gap = 0.0055, thick = 0.0024, closed = false } = {}) {
  const pos = [], nor = [], idx = [], T = closed ? [...S, S[0]] : S, q = new THREE.Vector3(); let due = gap, len = 0;
  for (let i = 1; i < T.length; i++) {
    const a = T[i - 1], b = T[i], L = a.p.distanceTo(b.p); if (L < 1e-5) continue;
    while (due <= len + L) { const { across, out } = b, along = b.p.clone().sub(a.p).divideScalar(L), m = a.p.clone().addScaledVector(along, due - len).addScaledVector(across, shift).addScaledVector(out, lift), k = pos.length / 3;
      for (const [x, y, z] of [[-1, -1, 0], [-0.55, -0.8, 1], [0.55, -0.8, 1], [1, -1, 0], [-1, 1, 0], [-0.55, 0.8, 1], [0.55, 0.8, 1], [1, 1, 0]]) { q.copy(m).addScaledVector(along, (x * long) / 2).addScaledVector(across, (y * thick) / 2).addScaledVector(out, z * thick * 0.7); pos.push(q.x, q.y, q.z); q.copy(out).addScaledVector(across, y * 0.5).addScaledVector(along, x * 0.3).normalize(); nor.push(q.x, q.y, q.z); }
      for (const f of [[0, 1, 4], [4, 1, 5], [1, 2, 5], [5, 2, 6], [2, 3, 6], [6, 3, 7]]) idx.push(...f.map((v) => v + k)); due += long + gap; }
    len += L;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); return g;
}
// A cord's uv, in metres.
export const cord = (pts, r, n = 24, closed = false) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), g = new THREE.TubeGeometry(c, n, r, 6, closed), uv = g.attributes.uv, L = c.getLength(); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.02, uv.getX(i) * L); return g; };
// All of what's on him in these materials, joined up: one thing to draw for each part of him and each material, not one for every lace.
export function joined(root, mats) {
  const lots = new Map(); root.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !mats.has(o.material) || o.children.length) return; const k = o.parent; if (!lots.has(k)) lots.set(k, new Map()); const m = lots.get(k); m.set(o.material, [...(m.get(o.material) ?? []), o]); });
  for (const [parent, by] of lots) for (const [m, list] of by) { if (list.length < 2) continue;
    const tinted = list.some((o) => o.geometry.attributes.color), geos = list.map((o) => { o.updateMatrix(); const g = new THREE.BufferGeometry(), src = o.geometry; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, src.attributes[k].clone()); if (tinted) g.setAttribute('color', src.attributes.color?.clone() ?? new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 3).fill(1), 3)); g.setIndex(src.index ? [...src.index.array] : Array.from({ length: src.attributes.position.count }, (_, i) => i)); return g.applyMatrix4(o.matrix); });
    const one = new THREE.Mesh(mergeGeometries(geos), m); one.castShadow = list.some((o) => o.castShadow); one.receiveShadow = list.some((o) => o.receiveShadow); for (const o of list) parent.remove(o); parent.add(one); }
}
