// What the other curmudgeons are made with (gert.js, duke.js, mort.js): knitting and cloth by the metre, bodies of any shape, hands, eyes.
import * as THREE from 'three';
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

// A skin of any shape: fn(u, a) → [x, y, z], u from 0 at the bottom to 1 at the top, a the way it faces (0: front). (Joined up at the back.)
export function shell(fn, { rows = 24, seg = 64, from = -Math.PI, wide = Math.PI * 2, plain = false } = {}) {
  const g = new THREE.LatheGeometry(Array.from({ length: rows + 1 }, (_, j) => new THREE.Vector2(1, j)), seg, from, wide), P = g.attributes.position, uv = g.attributes.uv, n = rows + 1;
  for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) P.setXYZ(i * n + j, ...fn(j / rows, from + (i / seg) * wide));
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
