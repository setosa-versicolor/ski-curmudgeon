// Everything standing on and round the mountain: the snowy ground far off, each jump with its dye
// lines, poles and flags, the banner over the start, the forest, the far peaks, moon and stars.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, rng, tint, clean, canvasTexture } from './util3d.js';
import { applySnowLook } from './snow/look.js';
import { chunkInstanced } from './chunks.js';

export function buildScenery(L, { lite }) {
  const scene = new THREE.Group(), snow = applySnowLook(), rand = rng(L.course.trees.seed);
  const { group: trees, near } = forest(L, rand, lite);
  scene.add(ground(L, snow, lite), kickers(L, snow), trees, mountains(rand));
  if (L.course.banner) scene.add(banner(L));
  return { group: scene, trees: near, sky: sky() };
}

// The ground, coarsely, out to the far peaks. (Close by, the snow cover is drawn over it: gpusnow.js.)
function ground(L, snow, lite) {
  const SIZE = 4600, N = lite ? 300 : 460, g = new THREE.PlaneGeometry(SIZE, SIZE, N, N).rotateX(-Math.PI / 2), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, L.landHeight(P.getX(i), -P.getZ(i)));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, snow); m.receiveShadow = true; m.name = 'ground';
  return m;
}

// A ribbon between pairs of points.
function strip(pairs) {
  const pos = [], idx = [];
  pairs.forEach(([a, b], i) => { pos.push(...a.toArray(), ...b.toArray()); if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const ORANGE = new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.6 }), WHITE = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.6 });

// The jumps: each drawn finely (the coarse ground can't), with dye lines, orange and white marker
// poles down to it and flags at its lip.
function kickers(L, snow) {
  const R = L.run, out = new THREE.Group();
  const dye = new THREE.MeshStandardMaterial({ color: '#2f6fe0', roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const flagMat = new THREE.MeshStandardMaterial({ color: '#e63946', side: THREE.DoubleSide, roughness: 0.8 });
  const poleGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.8, 6).translate(0, 0.9, 0);
  const flagGeo = new THREE.BufferGeometry(); flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.75, 0, 0, 1.35, 0, 0.55, 1.55, 0], 3)); flagGeo.computeVertexNormals();
  let poles = 0;
  for (const k of R.kickers) {
    // For seeing it from up the run (close by, the snow cover draws it, tracks and all).
    {
      const half = 16, st = 0.5, n = Math.round((2 * half) / st), pos = [], idx = [], on = [];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const x = k.x - half + i * st, y = k.y - half + j * st;
        pos.push(x, L.terrainHeight(x, y) - 0.02, -y); on.push(R.bump(x, y) > 0);
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const q = j * (n + 1) + i;
        if ([q, q + 1, q + n + 1, q + n + 2].some((c) => on[c])) idx.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, snow); m.receiveShadow = true; out.add(m);
    }
    // Blue dye lines, as a park crew sprays them: across the lip and up both sides of the ramp, so
    // the jump reads from up the run (white on white otherwise).
    const top = (s, w) => { const [x, y] = R.at(s, w + k.across); return V(x, y, L.terrainHeight(x, y) + L.snowDepthAt(x, y) + 0.02); };
    const across = [], sides = [[], []];
    for (let w = -k.half; w <= k.half + 1e-6; w += 0.4) across.push([top(k.at - 0.55, w), top(k.at - 0.15, w)]);
    for (let s = k.at - k.ramp - 3; s <= k.at - 0.6 + 1e-6; s += 0.5) [-1, 1].forEach((sd, i) => sides[i].push([top(s, sd * k.half + 0.125), top(s, sd * k.half - 0.125)]));
    for (const pairs of [across, ...sides]) { const m = new THREE.Mesh(strip(pairs), dye); m.receiveShadow = true; out.add(m); }
    const pole = (s, w, flag) => {
      const [x, y] = R.at(s, w + k.across), z = L.terrainHeight(x, y), p = new THREE.Mesh(poleGeo, poles++ % 2 ? WHITE : ORANGE);
      p.position.copy(V(x, y, z)); p.castShadow = true; out.add(p);
      if (flag) { const f = new THREE.Mesh(flagGeo, flagMat); f.position.copy(p.position); f.rotation.y = R.heading + Math.PI / 2 + (w > 0 ? 0 : Math.PI); out.add(f); }   // (flying outward)
      L.addObstacle({ x, y, z, r: 0.22, h: 1.8, trunk: 0.05, pole: true });
    };
    for (const side of [-1, 1]) {
      for (const u of [-24, -18, -12, -6]) pole(k.at + u, side * (k.half + 1.2), false);   // the run-in, funnelling to the ramp
      pole(k.at, side * (k.half + 0.7), true);                                             // the lip
    }
  }
  return out;
}

// The banner across the run, high over the snow (the deep powder stands a metre over the ground),
// so he can ski under it, hopping, without going through.
function banner(L) {
  const R = L.run, { at, text } = L.course.banner, g = new THREE.Group(), half = 6, ends = [-half, half].map((w) => R.at(at, w));
  let snowTop = -Infinity;
  for (let w = -half; w <= half; w += 0.5) { const [x, y] = R.at(at, w); snowTop = Math.max(snowTop, L.terrainHeight(x, y) + L.snowDepthAt(x, y)); }
  const H = 1.8, bottom = snowTop + 3.6;
  for (const [x, y] of ends) {
    const base = L.terrainHeight(x, y) - 0.3, len = bottom + H + 0.2 - base;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, len, 8).translate(0, len / 2, 0), ORANGE);
    p.position.copy(V(x, y, base)); p.castShadow = true; g.add(p);
  }
  const tex = canvasTexture(640, 100, (c, w, h) => {
    c.fillStyle = '#b8262a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff3c4'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#fff3c4'; c.font = 'bold 56px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 3, w - 40);
  });
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 0.6, H), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 }));
  ban.position.copy(V((ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2, bottom + H / 2)); ban.rotation.y = R.heading - Math.PI / 2; g.add(ban);   // (facing up the run)
  return g;
}

// Three kinds of tree, so the forest doesn't read as wallpaper: classic three-tier firs, tall slim
// spruces, and short, round, snow-heavy pines. r, canopy: how near is a hit, how far the lowest
// branches reach. (Texture coordinates are kept: gputrees.js uses them to find each cone's rim.)
const KINDS = [
  { tiers: [[3.2, 5, 1.5], [2.5, 4.4, 4.5], [1.7, 3.6, 7.2]], green: '#3e6b52', snow: '#e9f1f4', r: 1.7, canopy: 3.2 },
  { tiers: [[2.2, 4, 1.5], [1.8, 3.8, 4.2], [1.4, 3.4, 6.8], [1.0, 3.0, 9.2]], green: '#2f5c48', snow: '#e4eef2', r: 1.15, canopy: 2.2 },
  { tiers: [[3.6, 3.6, 1.2], [2.6, 3.2, 3.4]], green: '#4a7a55', snow: '#f2f7fa', r: 1.9, canopy: 3.6 },
];
function treeGeometry({ tiers, green, snow }) {
  const parts = [], add = (g, col) => { tint(g, col); parts.push(g.index ? g.toNonIndexed() : g); };
  tiers.forEach(([r, h, y], i) => {
    add(new THREE.ConeGeometry(r, h, 12, 2, true).translate(0, y + h / 2 - 1, 0), i === tiers.length - 1 ? '#f6fbff' : snow);
    add(new THREE.ConeGeometry(r * 0.92, h * 0.6, 12).translate(0, y + h * 0.2 - 1.2, 0), green);
  });
  add(new THREE.CylinderGeometry(0.3, 0.4, 2, 6).translate(0, 0.5, 0), '#5b3d27');
  return mergeGeometries(parts);
}
const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, userData: { tree: true } });

// Trees standing at [x, y, z, scale, kind], each with its own squash, lean and shade.
export function plant(list, rand) {
  const g = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  KINDS.forEach((kind, k) => {
    const of = list.filter((t) => t[4] === k); if (!of.length) return;
    const mesh = new THREE.InstancedMesh(treeGeometry(kind), treeMat, of.length);
    of.forEach(([x, y, z, s], i) => {
      e.set((rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08); q.setFromEuler(e);
      m.compose(V(x, y, z - 0.2), q, new THREE.Vector3(s * (0.9 + rand() * 0.2), s * (0.85 + rand() * 0.6), s * (0.9 + rand() * 0.2)));
      mesh.setMatrixAt(i, m);
      const sh = 0.88 + rand() * 0.2; mesh.setColorAt(i, new THREE.Color(sh, sh * (0.97 + rand() * 0.06), sh));
    });
    mesh.castShadow = true;
    g.add(chunkInstanced(mesh));   // (in tiles of a few hundred trees, so the ones out of view aren't drawn)
  });
  return g;
}

function forest(L, rand, lite) {
  const R = L.run, T = L.course.trees, count = lite ? Math.round(T.count * 0.43) : T.count, TOWN = 229;
  const clearing = (x, y) => Math.sin(x * 0.011 + 1.3) * Math.sin(y * 0.013 + 0.7) + 0.4 * Math.sin(x * 0.031 - y * 0.027) > 0.75;
  const [[vx, vy], [tx, ty]] = T.view, vl = Math.hypot(tx - vx, ty - vy), ux = (tx - vx) / vl, uy = (ty - vy) / vl;
  const list = [], near = [];
  for (let i = 0; i < 30000 && list.length < count; i++) {
    const a = rand() * Math.PI * 2, r = 225 + Math.pow(rand(), 0.9) * 1600, x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (rand() < Math.max(0, (r - 700) / 1400) * 0.6) continue;   // (thinner toward the horizon)
    if (r < TOWN || clearing(x, y)) continue;
    const { s, w } = R.frame(x, y);
    if (s > -30 && s < R.len + 60 && Math.abs(w) < T.clear) continue;
    // From the foot of the run the town shows over the treetops.
    const along = (x - vx) * ux + (y - vy) * uy, across = Math.abs((x - vx) * uy - (y - vy) * ux);
    if (along > 12 && along < vl - 150 && across < 30 + along * 0.32 && rand() < 0.88) continue;
    const k = rand() < 0.5 ? 0 : rand() < 0.6 ? 1 : 2, sc = 0.8 + Math.pow(rand(), 1.5) * 1.9, z = L.landHeight(x, y);
    list.push([x, y, z, sc, k]);
    if (s > T.band[0] && s < T.band[1] && Math.abs(w) < L.run.bounds.side) {
      near.push([x, -y, z, sc]);   // (for the clumps of snow the wind shakes off them)
      if (Math.abs(w) < T.side) L.addObstacle({ x, y, z, r: KINDS[k].r * sc, canopy: KINDS[k].canopy * sc, trunk: 0.4 * sc, h: 9 * sc });
    }
  }
  return { group: plant(list, rand), near };
}

function mountains(rand) {
  const parts = [];
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2, r = 2300 + rand() * 900, h = 400 + rand() * 700, w = h * (0.5 + rand() * 0.4);
    const c = new THREE.ConeGeometry(w, h, 5 + Math.floor(rand() * 3)).rotateY(rand() * 6.28).translate(Math.cos(a) * r, h / 2 - 20, -Math.sin(a) * r);
    parts.push(clean(tint(c, rand() < 0.3 ? '#e7eef8' : '#ffffff')));
  }
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
}

// Moon and stars (by night).
function sky() {
  const g = new THREE.Group(), p = [];
  const moon = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff8e0', fog: false }));
  moon.position.set(-1400, 1500, -3000);
  for (let i = 0; i < 1500; i++) {
    const a = Math.random() * Math.PI * 2, e = 0.15 + Math.random() * 1.3;
    p.push(Math.cos(a) * Math.cos(e) * 6000, Math.sin(e) * 6000, Math.sin(a) * Math.cos(e) * 6000);
  }
  const stars = new THREE.BufferGeometry(); stars.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.add(moon, new THREE.Points(stars, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false })));
  return g;
}
