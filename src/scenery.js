// Everything standing on and round the mountain: the snowy ground far off, each jump with its dye
// lines, poles and flags, the rails, a ravine's cliffs and boulders, the banner over the start, the
// forest, the far peaks, moon and stars.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, rng, tint, clean, geo, canvasTexture } from './util3d.js';
import { applySnowLook } from './snow/look.js';
import { chunkInstanced } from './chunks.js';

export function buildScenery(L, { lite }) {
  const scene = new THREE.Group(), snow = applySnowLook(), rand = rng(L.course.trees.seed);
  const { group: trees, near } = forest(L, rand, lite);
  scene.add(ground(L, snow, lite), kickers(L, snow), rails(L), trees, mountains(rand));
  if (L.ravine) scene.add(cliffs(L, lite), boulders(L, rng(`${L.course.id} rocks`)));
  if (L.course.banner) scene.add(banner(L));
  return { group: scene, trees: near, sky: sky() };
}

// The ground, coarsely, out to the far peaks. (Close by, the snow cover is drawn over it: gpusnow.js.)
function ground(L, snow, lite) {
  const SIZE = 4600, N = lite ? 300 : 460, g = new THREE.PlaneGeometry(SIZE, SIZE, N, N).rotateX(-Math.PI / 2), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, L.landHeight(P.getX(i), -P.getZ(i)));
  g.computeVertexNormals();
  // (Left open over a ravine, which cliffs() draws: this would lie across the top of it like a lid.)
  if (L.ravine) {
    const R = L.run, b = ravineBox(L), hole = (i) => { const { s, w } = R.frame(P.getX(i), -P.getZ(i)); return s > b.from && s < b.to && Math.abs(w) < b.side; };
    const I = g.index.array, keep = [];
    for (let t = 0; t < I.length; t += 3) if (!(hole(I[t]) && hole(I[t + 1]) && hole(I[t + 2]))) keep.push(I[t], I[t + 1], I[t + 2]);
    g.setIndex(keep);
  }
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

// ---------- a ravine ----------
// What cliffs() draws: past the finely worked-out band all round, by more than one square of the ground.
const ravineBox = (L) => { const B = L.ravine.band; return { from: B.from - 22, to: B.to + 22, side: B.side + 22 }; };

// Its walls and floor. (Close by, the snow cover is drawn over this.)
function cliffs(L, lite) {
  const R = L.run, b = ravineBox(L), st = lite ? 2 : 1, nw = Math.round((2 * b.side) / st), ns = Math.round((b.to - b.from) / st), pos = [], rock = [], idx = [];
  for (let j = 0; j <= ns; j++) for (let i = 0; i <= nw; i++) {
    const [x, y] = R.at(b.from + j * st, -b.side + i * st), k = L.rockAt(x, y);
    pos.push(x, L.terrainHeight(x, y) - 0.03 - 0.25 * k, -y); rock.push(k);   // (its rock sunk a little, or it would show in patches through the finer cover)
  }
  for (let j = 0; j < ns; j++) for (let i = 0; i < nw; i++) { const q = j * (nw + 1) + i; idx.push(q, q + nw + 1, q + 1, q + 1, q + nw + 1, q + nw + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRock', new THREE.Float32BufferAttribute(rock, 1)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.95, userData: { rock: 'ground' } }));
  m.castShadow = m.receiveShadow = true; m.name = 'ravine';
  return m;
}

// A boulder about 1 m in radius: a ball cut flat on every side by planes, its faces a little rough.
function boulderGeometry(rand) {
  const cuts = Array.from({ length: 22 }, () => { const z = rand() * 2 - 1, a = rand() * 6.283, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a), 0.58 + rand() * 0.27]; });
  const g = new THREE.IcosahedronGeometry(1, 5), P = g.attributes.position, v = new THREE.Vector3();   // (its corners aren't shared: each triangle is lit flat)
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize();
    let r = 1; for (const [a, b, c, d] of cuts) { const k = v.x * a + v.y * b + v.z * c; if (k > 0) r = Math.min(r, d / k); }
    r *= 1 + 0.02 * Math.sin(v.x * 9 + v.y * 5) * Math.sin(v.z * 8 - v.y * 7);
    P.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  g.deleteAttribute('uv'); g.computeVertexNormals();
  return g;
}

// The boulders on its floor (where the course puts them), and outcrops, only to look at, breaking out of
// its walls and standing along its rim.
// And at the edge of each drop, a red flag either side, to be seen in time from above it.
function boulders(L, rand) {
  const R = L.run, C = L.ravine, kinds = Array.from({ length: 5 }, () => boulderGeometry(rand)), lists = kinds.map(() => []), out = new THREE.Group();
  const put = (x, y, r, sink, tall) => lists[Math.floor(rand() * kinds.length)].push({ x, y, z: L.terrainHeight(x, y) + r * (tall * 0.86 - sink), r, tall, a: rand() * 6.283, lean: (rand() - 0.5) * 0.35 });
  for (const [s, across, r] of C.rocks) {
    const [x, y] = R.at(s, R.centre(s) + across), z = L.terrainHeight(x, y), tall = 0.8 + rand() * 0.25;
    put(x, y, r, 0.25, tall);
    L.addObstacle({ x, y, z, r: r * 0.86, h: r * (tall * 1.7 - 0.25), trunk: r * 0.7, rock: true });
  }
  const pole = new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.6 }), red = new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.8 });
  for (const d of C.drops) for (const side of [-1, 1]) {
    const across = side * (C.half(d.at) + 0.5), [x, y] = R.at(d.at - 1 - across * (R.centre(d.at + 0.5) - R.centre(d.at - 0.5)), R.centre(d.at) + across), z = L.terrainHeight(x, y);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6).translate(0, 1.5, 0), pole), f = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.04).translate(0.58, 2.6, 0), red);
    p.position.copy(V(x, y, z)); f.position.copy(p.position); f.rotation.y = R.heading + Math.PI / 2 + (side > 0 ? 0 : Math.PI); p.castShadow = f.castShadow = true; out.add(p, f);
    L.addObstacle({ x, y, z, r: 0.12, h: 3, trunk: 0.05, pole: true });
  }
  for (let s = C.band.from + 45; s < C.band.to - 45; s += 2.2) for (const side of [-1, 1]) {
    if (rand() < 0.25 || C.depth(s) < 3) continue;
    const r = 0.8 + rand() ** 2 * 2.4, w = R.centre(s) + side * (C.half(s) + 6.5 + r + rand() * 7), [x, y] = R.at(s, w);
    put(x, y, r, 0.75 + rand() * 0.4, 0.9 + rand() * 0.9);
    L.addObstacle({ x, y, z: L.terrainHeight(x, y), r: r * 0.7, h: r * 0.8, trunk: r * 0.5, rock: true });
  }
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, userData: { rock: 'all' } }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  kinds.forEach((g, k) => {
    if (!lists[k].length) return;
    const mesh = new THREE.InstancedMesh(g, mat, lists[k].length);
    lists[k].forEach((o, i) => { q.setFromEuler(e.set(o.lean, o.a, o.lean * 0.6)); mesh.setMatrixAt(i, m.compose(V(o.x, o.y, o.z), q, new THREE.Vector3(o.r, o.r * o.tall, o.r))); });
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(chunkInstanced(mesh, { maxPer: 60 }));
  });
  return out;
}

// ---------- rails ----------
// Steel ones, painted, on posts; and logs, fallen trees with their stubs of branches still on. Built
// lying along +z, their tops at y = 0, then stood where they go.
function rails(L) {
  const R = L.run, out = new THREE.Group(), rand = rng(`${L.course.id} rails`), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  for (const r of R.rails) {
    const long = r.len * Math.hypot(1, r.slope), parts = [];
    // How far under the rail the ground is, `u` metres along the way.
    const under = (u) => r.z + r.slope * u - L.terrainHeight(r.x + r.dx * u, r.y + r.dy * u);
    if (r.kind === 'log') {
      const rad = 0.29, g = new THREE.CylinderGeometry(rad, rad * 1.12, long + 0.8, 14, Math.ceil(long * 2)), P = g.attributes.position;
      // (Knotted and not quite straight, but true along its top.)
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.07 * Math.sin(Math.atan2(z, x) * 7 + y * 0.6) + 0.05 * Math.sin(y * 3.1); P.setX(i, x * k); P.setZ(i, z * k); }
      g.rotateX(Math.PI / 2).translate(0, -rad, long / 2); tint(g, '#5d412b');
      const N = g.attributes.normal, C = g.attributes.color, col = new THREE.Color();
      for (let i = 0; i < P.count; i++) {
        const end = Math.abs(N.getZ(i)) > 0.9, sh = 0.75 + 0.5 * Math.abs(Math.sin(Math.atan2(P.getX(i), P.getY(i) + rad) * 9 + P.getZ(i) * 0.4));
        if (end) col.set('#c79d68'); else col.set('#5d412b').multiplyScalar(sh);
        // (Snow lying along its shoulders, worn off the middle of the top.)
        if (!end && N.getY(i) > 0.35 && N.getY(i) < 0.9 && Math.sin(P.getZ(i) * 1.7) + Math.sin(P.getZ(i) * 0.63 + 1) > -0.4) col.set('#eef4fa');
        C.setXYZ(i, col.r, col.g, col.b);
      }
      parts.push(g);
      for (let u = 1.2; u < long - 1; u += 1.6 + rand() * 1.6) {
        const side = rand() < 0.5 ? -1 : 1, n = 0.3 + rand() * 0.45;
        parts.push(tint(new THREE.CylinderGeometry(0.025, 0.055, n, 6).translate(0, n / 2 + rad * 0.8, 0).rotateZ(side * (1.7 + rand() * 0.7)).translate(0, -rad, u), '#4b3423'));
      }
    } else {
      const rad = 0.055;
      parts.push(tint(new THREE.CylinderGeometry(rad, rad, long, 12).rotateX(Math.PI / 2).translate(0, -rad, long / 2), '#ff7a1a'));
      for (const z of [0, long]) parts.push(tint(new THREE.SphereGeometry(rad, 10, 8).translate(0, -rad, z), '#f4f4f4'));
    }
    const m = new THREE.Mesh(geo(parts), mat);
    m.position.copy(V(r.x, r.y, r.z)); m.rotation.set(-Math.atan(r.slope), r.dir + Math.PI / 2, 0, 'YXZ'); m.castShadow = m.receiveShadow = true; out.add(m);
    // (A flag each side of its upper end: end on, coming down to it, there's little else to see.)
    for (const side of [-1, 1]) {
      const x = r.x - r.dy * side * 1.5, y = r.y + r.dx * side * 1.5, z = L.terrainHeight(x, y), h = L.snowDepthAt(x, y) + 1.5;
      const flag = new THREE.CylinderGeometry(0.001, 0.2, 0.6, 3).scale(1, 1, 0.1).rotateZ(-Math.PI / 2).translate(0.3, h - 0.2, 0);
      const p = new THREE.Mesh(geo([tint(new THREE.CylinderGeometry(0.03, 0.03, h, 6).translate(0, h / 2, 0), '#f4f4f4'), tint(flag, '#ff7a1a')]), mat);
      p.position.copy(V(x, y, z)); p.rotation.y = r.dir + Math.PI / 2 + (side > 0 ? 0 : Math.PI); p.castShadow = true; out.add(p);
      L.addObstacle({ x, y, z, r: 0.12, h, trunk: 0.05, pole: true });
    }
    if (r.kind === 'log') continue;
    // (Its posts, upright, down into the ground.)
    const posts = [], n = Math.max(2, Math.round(r.len / 3.5) + 1);
    for (let i = 0; i < n; i++) { const u = 0.5 + ((r.len - 1) * i) / (n - 1), h = under(u) + 0.2; posts.push(tint(new THREE.CylinderGeometry(0.04, 0.04, h, 8).translate(r.dx * u, r.slope * u - 0.06 - h / 2, -r.dy * u), '#3a3f4a')); }
    const p = new THREE.Mesh(geo(posts), mat); p.position.copy(V(r.x, r.y, r.z)); p.castShadow = true; out.add(p);
  }
  return out;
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
    if (s > -30 && s < R.len + 60 && Math.abs(w - R.centre(s)) < T.clear) continue;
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
