import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// World (x east, y north, z up) -> three.js (x, y up, z south).
export const V = (x, y, z = 0) => new THREE.Vector3(x, z, -y);

// Deterministic random numbers from a string seed.
export function rng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Give a geometry a flat vertex color so many parts can be merged into one mesh.
export function tint(geom, color) {
  const c = new THREE.Color(color);
  const n = geom.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geom.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geom;
}

// Keep only the attributes every merged part shares.
export function clean(geom) {
  for (const k of Object.keys(geom.attributes)) if (!['position', 'normal', 'color'].includes(k)) geom.deleteAttribute(k);
  return geom.index ? geom.toNonIndexed() : geom;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Coloured parts, merged into one geometry.
export const geo = (parts) => mergeGeometries(parts.map((g) => clean(g)));

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));   // an angle, to within half a turn
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// A lump about 1 m in radius, cut flat on every side by planes (each `near` to `far` from its middle), its edges knocked off (hard:
// how little), and rough all over. A piece broken off a slab of snow; or, with more cuts and harder edges, a boulder.
export function chunkGeometry(rand, { cuts = 11, near = 0.62, far = 0.86, hard = 18, rough = 1, fine = 7 } = {}) {
  const C = Array.from({ length: cuts }, () => { const z = rand() * 2 - 1, a = rand() * 6.283, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a), near + rand() * (far - near)]; }), S = Math.sin;
  const g = new THREE.IcosahedronGeometry(1, fine), P = g.attributes.position, at = new Map(), pos = [], idx = [], v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize(); const key = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`; let k = at.get(key);
    if (k === undefined) {
      let sum = 1; for (const [a, b, c, d] of C) { const q = v.x * a + v.y * b + v.z * c; if (q > 0) sum += (q / d) ** hard; }   // (the nearest cut, or just inside it where two meet)
      const r = sum ** (-1 / hard) * (1 + rough * (0.035 * S(v.x * 7 + 2 * S(v.y * 5)) * S(v.z * 6 + 1.5 * S(v.x * 4)) + 0.018 * S(v.x * 17 + v.y * 11) * S(v.z * 15 - v.y * 13))); k = pos.length / 3; at.set(key, k); pos.push(v.x * r, v.y * r, v.z * r);
    }
    idx.push(k);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals(); return o;
}
