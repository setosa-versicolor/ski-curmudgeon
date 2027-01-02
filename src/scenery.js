// Everything standing on and round the mountain: the snowy ground far off, each jump with its dye
// lines, poles and flags, each berm with its own, the rails, a ravine's cliffs and boulders, the banners over the start and the finish, the
// forest, the far peaks, moon and stars.
import { cave, seracs } from './cave.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, rng, tint, clean, geo, canvasTexture, chunkGeometry } from './util3d.js';
import { applySnowLook } from './snow/look.js';
import { chunkInstanced } from './chunks.js';
import { park } from './park.js';
import { buildApex } from './apex.js';
import { offTheLine } from './lamp.js';
import { bends } from './face.js';

export function buildScenery(L, { lite }) {
  const scene = new THREE.Group(), snow = applySnowLook(), rand = rng(L.course.trees.seed);
  const { list, near } = treePlan(L, rand, lite);
  scene.add(ground(L, snow, lite), kickers(L, snow), rails(L), plant(list, rand), L.course.mountain.massif ? ranges(L, lite) : mountains(rand, lite));
  if (L.ravine) scene.add(cliffs(L, lite), boulders(L, rng(`${L.course.id} rocks`), lite));
  if (L.ravine?.face && L.course.mountain.massif?.open) scene.add(edges(L));
  if (L.course.mountain.crags) scene.add(crags(L, rng(`${L.course.id} crags`), lite));
  if (L.ravine?.roof) scene.add(cave(L, lite));
  if (L.ravine?.seracs) scene.add(seracs(L, rng(`${L.course.id} seracs`)));
  if (L.run.track) scene.add(berms(L));
  if (L.run.park && L.run.rails.length) scene.add(park(L));
  if (L.course.id === 'apex-line') buildApex(L, scene);
  if (L.run.pipe) scene.add(pipeMarkers(L));
  if (L.course.id !== 'apex-line') {
    for (const b of [L.course.banner, ...(L.course.signs ?? [])]) if (b) scene.add(banner(L, b));
    scene.add(banner(L, { at: L.run.finish, text: 'FINISH' }));
  }
  return { group: scene, trees: near, sky: sky() };
}

// The ground, coarsely, out to the far peaks. (Close by, the snow cover is drawn over it: gpusnow.js.)
function ground(L, snow, lite) {
  // (Farther out behind a mountain that stands farther back.)
  const SIZE = 4600, N = lite ? 300 : 460, back = Math.max(0, Math.ceil(((L.course.mountain.peak[1] + 0.45 * L.course.mountain.radius - SIZE / 2) * N) / SIZE)) * (L.course.mountain.massif ? 1 : 0), plane = new THREE.PlaneGeometry(SIZE, SIZE + (back * SIZE) / N, N, N + back).rotateX(-Math.PI / 2).translate(0, 0, (-back * SIZE) / N / 2), P = plane.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, L.landHeight(P.getX(i), -P.getZ(i)));
  const packed = L.run.track || L.run.park, g = packed ? finer(L, plane, SIZE / N, lite ? 9 : 8) : plane;
  g.computeVertexNormals();
  // (Left open over a ravine, which cliffs() draws: this would lie across the top of it like a lid.)
  let shown = null;
  if (L.ravine) {
    const R = L.run, b = ravineBox(L), F = L.course.mountain.massif && flankBox(L), hole = (i) => { const x = P.getX(i), y = -P.getZ(i), { s, w } = R.frame(x, y); return (s > b.from && s < b.to && Math.abs(w) < b.side) || (F && x > F.x0 && x < F.x1 && y > F.y0 && y < F.y1); };
    const I = g.index.array, keep = [];
    for (let t = 0; t < I.length; t += 3) if (!(hole(I[t]) && hole(I[t + 1]) && hole(I[t + 2]))) keep.push(I[t], I[t + 1], I[t + 2]);
    g.setIndex(keep); shown = new Uint8Array(P.count); for (const i of keep) shown[i] = 1;
  }
  // (The ice shows from up the run.)
  let mat = snow;
  // (A mountain with ridges is bare rock where they're steepest.)
  if (L.course.mountain.massif) {
    const q = g.attributes.position, r = new Float32Array(q.count);
    for (let i = 0; i < q.count; i++) if (!shown || shown[i]) r[i] = L.cragAt(q.getX(i), -q.getZ(i));
    g.setAttribute('aRock', new THREE.BufferAttribute(r, 1)); mat = new THREE.MeshStandardMaterial({ roughness: 0.95, userData: { rock: 'ground' } });
  }
  if (packed) {
    const q = g.attributes.position, c = new Float32Array(q.count * 3);
    for (let i = 0; i < q.count; i++) { const { ice } = L.snowAt(q.getX(i), -q.getZ(i)); c[i * 3] = 1 - 0.55 * ice; c[i * 3 + 1] = 1 - 0.38 * ice; c[i * 3 + 2] = 1 - 0.27 * ice; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); mat = applySnowLook(new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.95, vertexColors: true }));
  }
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'ground'; if (L.course.mountain.massif) m.add(flank(L, mat, lite));
  return m;
}
// A mountain with ridges and gullies (massif.js), more finely than the rest of the ground: out to where it's lower, or a long way off.
const flankBox = (L) => { const [x, y] = L.course.mountain.peak, r = L.course.mountain.radius; return { x0: x - r * 0.62, x1: x + r * 0.62, y0: y - r * 0.92, y1: y + r * 0.2 }; };
function flank(L, mat, lite) {
  const B = flankBox(L), c = lite ? 11 : 7.5, wide = L.course.mountain.massif.open;
  // (Finer across the face the run's on, coarser round the back and far out: x and y, each in lines.)
  const lines = (a, b, fine) => { const at = [a]; while (at.at(-1) < b) at.push(at.at(-1) + (wide ? fine(at.at(-1)) : c)); if (wide) at[at.length - 1] = b; return at; }, [px, py] = L.course.mountain.peak;
  const X = lines(B.x0, B.x1, (x) => (lite ? 8.5 : 5.2) * (1 + 0.004 * Math.max(0, Math.abs(x - px) - 560))), Y = lines(-B.y1, -B.y0, (y) => (y < -py ? 2 * c : lite ? 8.5 : 5.6)), nx = X.length - 1, ny = Y.length - 1, pos = new Float32Array((nx + 1) * (ny + 1) * 3), rock = new Float32Array((nx + 1) * (ny + 1)), idx = [], R = L.run, b = ravineBox(L), litter = L.ravine?.face?.litter;
  for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) { const x = X[i], y = -Y[j]; pos[k * 3] = x; pos[k * 3 + 1] = L.landHeight(x, y); pos[k * 3 + 2] = -y; }
  // (How steep it is, from the points round about: rock, or snow.)
  for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) { const i0 = Math.max(0, i - 1), i1 = Math.min(nx, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(ny, j + 1), z = (a, q) => pos[(q * (nx + 1) + a) * 3 + 1]; rock[k] = L.cragOf(Math.hypot((z(i1, j) - z(i0, j)) / (X[i1] - X[i0]), (z(i, j1) - z(i, j0)) / (Y[j1] - Y[j0]))); if (litter) { const { s, w } = R.frame(X[i], -Y[j]); if (L.beyond(s, w)) { const q = litter(s, w - R.centre(s)); rock[k] = q < 0 ? q : Math.max(rock[k], q); } } }
  const hole = (k) => { const { s, w } = R.frame(pos[k * 3], -pos[k * 3 + 2]); return s > b.from && s < b.to && Math.abs(w) < b.side; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i, q = k + nx + 1; if (hole(k) && hole(k + 1) && hole(q) && hole(q + 1)) continue; idx.push(k, q, k + 1, k + 1, q, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aRock', new THREE.BufferAttribute(rock, 1)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((nx + 1) * (ny + 1) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'flank'; return m;
}
// The same ground with each square (cell m wide) that a banked track, or a park's lane, touches cut into n × n, fine
// enough for its berms. (There it lies a little low, under the snow cover, which cuts the corners of
// a lip differently.)
function finer(L, plane, cell, n) {
  const R = L.run, reach = R.track ? R.track.reach : R.park.half + 10, P = plane.attributes.position, I = plane.index.array, pos = Array.from(P.array), idx = [], at = new Map(), fine = new Set();
  const key = (x, z) => `${Math.round((x * n) / cell)},${Math.round((z * n) / cell)}`;
  for (let i = 0; i < P.count; i++) at.set(key(P.getX(i), P.getZ(i)), i);
  const touches = (x, z) => { const { s, w } = R.frame(x, -z); return s > -cell && s < R.len + cell && Math.abs(w) < reach + cell * 0.71; };
  const cells = [];
  for (let q = 0; q < I.length; q += 6) {   // (two triangles to a square)
    const c = [...I.subarray(q, q + 6)], x0 = Math.min(...c.map((i) => P.getX(i))), z0 = Math.min(...c.map((i) => P.getZ(i)));
    if (touches(x0 + cell / 2, z0 + cell / 2)) { cells.push([x0, z0]); fine.add(key(x0, z0)); } else idx.push(...c);
  }
  const low = (x, y) => { const { s, w } = R.frame(x, y); return s < 0 || s > R.len ? 0 : 0.3 * Math.max(0, Math.min(1, (reach - Math.abs(w)) / 6)); };
  for (const [x0, z0] of cells) {
    const id = (a, b) => {
      const x = x0 + (a * cell) / n, z = z0 + (b * cell) / n, k = key(x, z); let i = at.get(k);
      if (i !== undefined) return i;
      // (On an edge shared with a whole square, it keeps to that square's straight edge: no cracks.)
      const h = (u, v) => P.getY(at.get(key(x0 + u * cell, z0 + v * cell)));
      let y = null;
      if ((a === 0 || a === n) && !fine.has(key(x0 + (a ? cell : -cell), z0))) y = h(a / n, 0) + (h(a / n, 1) - h(a / n, 0)) * (b / n);
      if ((b === 0 || b === n) && !fine.has(key(x0, z0 + (b ? cell : -cell)))) y = h(0, b / n) + (h(1, b / n) - h(0, b / n)) * (a / n);
      i = pos.length / 3; pos.push(x, y ?? (R.park ? L.terrainHeight : L.landHeight)(x, -z) - low(x, -z), z); at.set(k, i);
      return i;
    };
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const A = id(a, b), B = id(a + 1, b), C = id(a, b + 1), D = id(a + 1, b + 1); idx.push(A, C, B, C, D, B); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  // (Normals go by the triangles' area: the big ones round the edge don't matter much there.)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}

// A ribbon between pairs of points. (Its uv: across it, 0 to 1, and metres along.)
function strip(pairs) {
  const pos = [], idx = [], uv = []; let far = 0;
  pairs.forEach(([a, b], i) => { if (i) far += a.distanceTo(pairs[i - 1][0]); uv.push(0, far, 1, far); pos.push(...a.toArray(), ...b.toArray()); if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------- a ravine ----------
// What cliffs() draws: past the finely worked-out band all round, by more than one square of the ground.
const ravineBox = (L) => { const B = L.ravine.band; return { from: B.from - 22, to: B.to + 22, side: B.side + 22 }; };

// Its walls and floor. (Close by, the snow cover is drawn over this.)
function cliffs(L, lite) {
  const R = L.run, B = L.ravine.band, b = ravineBox(L), st = lite ? 2 : 1, out0 = L.ravine.face ? 66 : b.side, cols = [], ns = Math.round((b.to - b.from) / st), pos = [], rock = [], idx = [];
  for (let w = -b.side; w < b.side - 0.01; w += st * (Math.abs(w + st) > out0 ? 2 : 1)) cols.push(w); cols.push(b.side); const nw = cols.length - 1;   // (coarser far out on a face)
  for (let j = 0; j <= ns; j++) for (let i = 0; i <= nw; i++) {
    const w = cols[i], [x, y] = R.at(b.from + j * st, w), out = Math.max(0, Math.min(1, (Math.abs(w) - B.side + 40) / 30)), k = Math.max(L.rockAt(x, y), L.ravine.face && out ? L.cragAt(x, y) * out : 0);
    pos.push(x, L.terrainHeight(x, y) - 0.03 - 0.25 * k, -y); rock.push(k * (1 + L.bareAt(x, y)) - L.iceAt(x, y));   // (its rock sunk a little, or it would show in patches through the finer cover)
  }
  for (let j = 0; j < ns; j++) for (let i = 0; i < nw; i++) { const q = j * (nw + 1) + i; idx.push(q, q + nw + 1, q + 1, q + 1, q + nw + 1, q + nw + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRock', new THREE.Float32BufferAttribute(rock, 1)); g.setIndex(idx); g.computeVertexNormals();
  // (Seen from afar, it has the same streaks of light and shade down it as the gullies to either side: it's so nearly flat, it'd stand out.)
  if (L.streaks) { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) { const k = L.streaks(pos[i * 3], -pos[i * 3 + 2]) * (1 - Math.min(1, Math.abs(rock[i]))) * N.getY(i); if (k) { const x = N.getX(i) - k, y = N.getY(i), z = N.getZ(i), n = Math.hypot(x, y, z); N.setXYZ(i, x / n, y / n, z / n); } } }
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.95, userData: { rock: 'ground' } }));
  m.castShadow = m.receiveShadow = true; m.name = 'ravine';
  return m;
}

// The boulders on its floor (where the course puts them), and outcrops, only to look at, breaking out of
// its walls and standing along its rim.
// And at the edge of each drop, a red flag either side, to be seen in time from above it.
function boulders(L, rand, lite) {
  const R = L.run, C = L.ravine, shape = { cuts: 22, near: 0.58, far: 0.85, hard: 40, rough: 1.3 }, tapes = Array.from({ length: 5 }, () => []), kinds = tapes.map((tape) => chunkGeometry(() => { const q = rand(); tape.push(q); return q; }, { ...shape, fine: lite ? 5 : 9 })), lists = kinds.map(() => []), out = new THREE.Group();
  const put = (x, y, r, sink, tall) => lists[Math.floor(rand() * kinds.length)].push({ x, y, z: L.terrainHeight(x, y) + r * (tall * 0.86 - sink), r, tall, a: rand() * 6.283, lean: (rand() - 0.5) * 0.35 });
  for (const [s, across, r] of C.rocks) {
    const [x, y] = R.at(s, R.centre(s) + across), z = L.terrainHeight(x, y), tall = 0.8 + rand() * 0.25;
    put(x, y, r, 0.25, tall);
    L.addObstacle({ x, y, z, r: r * 0.86, h: r * (tall * 1.7 - 0.25), trunk: r * 0.7, rock: true });
  }
  for (const k of C.face?.marks ?? []) out.add(mark(L, k, rand));
  const pole = new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.6 }), red = new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.8 });
  for (const d of C.drops) for (const side of [-1, 1]) {
    const across = side * (C.half(d.at) + 0.5), [x, y] = R.at(d.at - 1 - across * (R.centre(d.at + 0.5) - R.centre(d.at - 0.5)), R.centre(d.at) + across), z = L.terrainHeight(x, y);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6).translate(0, 1.5, 0), pole), f = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.04).translate(0.58, 2.6, 0), red);
    p.position.copy(V(x, y, z)); f.position.copy(p.position); f.rotation.y = R.headingAt(d.at) + Math.PI / 2 + (side > 0 ? 0 : Math.PI); p.castShadow = f.castShadow = true; out.add(p, f);
    L.addObstacle({ x, y, z, r: 0.12, h: 3, trunk: 0.05, pole: true });
  }
  for (let s = C.band.from + 45; s < C.band.to - 45; s += 2.2) for (const side of [-1, 1]) {
    if (rand() < 0.25 || C.depth(s) < 3) continue;
    if (C.crest(s) > 1 || (C.roof && s > C.roof.from - 8 && s < C.roof.to + 8)) continue;
    const r = 0.8 + rand() ** 2 * 2.4, w = R.centre(s) + side * (C.half(s) + 6.5 + r + rand() * 7), [x, y] = R.at(s, w);
    put(x, y, r, 0.75 + rand() * 0.4, 0.9 + rand() * 0.9);
    L.addObstacle({ x, y, z: L.terrainHeight(x, y), r: r * 0.7, h: r * 0.8, trunk: r * 0.5, rock: true });
  }
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, userData: { rock: 'all' } }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  kinds.forEach((g, k) => {
    if (!lists[k].length) return;
    const [plain, plainer] = [3, 1].map((fine) => { let i = 0; return chunkGeometry(() => tapes[k][i++], { ...shape, fine }); });   // (the same rock, cut the same way)
    g.userData.shadowAs = plain.userData.shadowAs = plainer;
    const mesh = new THREE.InstancedMesh(g, mat, lists[k].length);
    lists[k].forEach((o, i) => { q.setFromEuler(e.set(o.lean, o.a, o.lean * 0.6)); mesh.setMatrixAt(i, m.compose(V(o.x, o.y, o.z), q, new THREE.Vector3(o.r, o.r * o.tall, o.r))); });
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(chunkInstanced(mesh, { maxPer: 60, simpler: [{ geometry: plain, stray: 0.025 }, { geometry: plainer, stray: 0.09 }] }));
  });
  return out;
}

// ---------- rails ----------
// Steel ones, painted, on posts; and logs, fallen trees with their stubs of branches still on. Built
// lying along +z, their tops at y = 0, then stood where they go.
function rails(L) {
  if (L.run.park) return new THREE.Group();   // (a park's are another sort: park.js)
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

// (Sprayed on: ragged at the edges, and taking the grain of the snow. dye: how much it glows, by day and by night: gpumats.js.)
const sprayed = (color, glow = [0, 0]) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, userData: { dye: glow } });
const dye = sprayed('#2f6fe0');
const RED = sprayed('#d8262c');   // (the lips of berms: blue there is ice)
const ORANGE = new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.6 }), WHITE = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.6 });

// The jumps: each drawn finely (the coarse ground can't), with dye lines, orange and white marker
// poles down to it and flags at its lip.
function kickers(L, snow) {
  const R = L.run, out = new THREE.Group();
  const flagMat = new THREE.MeshStandardMaterial({ color: '#e63946', side: THREE.DoubleSide, roughness: 0.8 });
  const poleGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.8, 6).translate(0, 0.9, 0);
  const flagGeo = new THREE.BufferGeometry(); flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.75, 0, 0, 1.35, 0, 0.55, 1.55, 0], 3)); flagGeo.computeVertexNormals();
  let poles = 0;
  for (const k of R.kickers) {
    // For seeing it from up the run (close by, the snow cover draws it, tracks and all; in a park, the ground's fine enough).
    if (!R.park) {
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
    const knuckle = []; if (k.deck) for (let w = -k.half; w <= k.half + 1e-6; w += 0.4) knuckle.push([top(k.at + k.deck, w), top(k.at + k.deck + 0.3, w)]);   // (where a table's landing begins)
    for (const pairs of [across, ...sides, ...(k.deck ? [knuckle] : [])]) { const m = new THREE.Mesh(strip(pairs), dye); m.receiveShadow = true; out.add(m); }
    const pole = (s, w, flag) => {
      const [x, y] = R.at(s, w + k.across), z = L.terrainHeight(x, y), p = new THREE.Mesh(poleGeo, poles++ % 2 ? WHITE : ORANGE);
      p.position.copy(V(x, y, z)); p.castShadow = true; out.add(p);
      if (flag) { const f = new THREE.Mesh(flagGeo, flagMat); f.position.copy(p.position); f.rotation.y = k.heading + Math.PI / 2 + (w > 0 ? 0 : Math.PI); out.add(f); }   // (flying outward)
      L.addObstacle({ x, y, z, r: 0.22, h: 1.8, trunk: 0.05, pole: true });
    };
    for (const side of [-1, 1]) {
      for (const u of [-24, -18, -12, -6]) if (-u <= (k.runIn ?? 24)) pole(k.at + u, side * (k.half + 1.2), false);   // the run-in, funnelling to the ramp
      if (L.course.id !== 'apex-line' && k.flags !== false) pole(k.at, side * (k.half + 0.7), true);                                             // the lip
    }
  }
  return out;
}

// A different colour for each wall so you can find your landing mid-spin. The chevrons
// point up to the launch edge. Batch each side into a single draw, including the deck fins.
function pipeMarkers(L) {
  const R = L.run, { lip, end } = R.pipe, out = new THREE.Group();
  for (const side of [-1, 1]) {
    const parts = [], fins = [], colour = side > 0 ? '#ff247b' : '#008fff';
    const top = (s, w, lift = 0.1) => {
      const [x, y] = R.at(s, w * side);
      return V(x, y, L.terrainHeight(x, y) + L.snowDepthAt(x, y) + lift);
    };
    const line = [];
    for (let s = R.top; s <= end; s += 2) line.push([top(s, lip - 0.55), top(s, lip - 0.22)]);
    parts.push(strip(line));
    for (let s = R.top + 16; s <= end - 4; s += 24) {
      for (const band of [2.2, 3.6]) {
        const arrow = [];
        for (let j = -8; j <= 8; j++) {
          const w = lip - band - Math.abs(j) * 0.16;
          arrow.push([top(s + j / 2, w), top(s + j / 2, w + 0.46)]);
        }
        parts.push(strip(arrow));
      }
      for (let j = 0; j < 3; j++) {
        const w = lip + 2 + j * 0.6, h = 4.5 - j;
        fins.push(strip([[top(s, w, -0.2), top(s, w + 0.4, -0.2)],
          [top(s + 1, w, h), top(s + 1, w + 0.4, h - 0.6)]]));
      }
    }
    const mat = new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.45, roughness: 0.45, side: THREE.DoubleSide });
    out.add(new THREE.Mesh(mergeGeometries(parts), sprayed(colour, [0.3, 0.85])), new THREE.Mesh(mergeGeometries(fins), mat));
  }
  return out;
}

// The berms: a dye line round each lip, so a wall reads from up the track (white on white
// otherwise), and boards along the top with an arrow the way it turns.
function berms(L) {
  const R = L.run, T = R.track, out = new THREE.Group(), boards = [], posts = [];
  const top = (s, w) => { const [x, y] = R.at(s, w); return V(x, y, L.terrainHeight(x, y) + L.snowDepthAt(x, y) + 0.15); };
  for (const side of [-1, 1]) {
    let pairs = [], since = 99;
    const done = () => { if (pairs.length > 2) { const m = new THREE.Mesh(strip(pairs), RED); m.receiveShadow = true; out.add(m); } pairs = []; };
    for (let s = 20; s < R.len - 45; s++) {
      const { e, lip } = T.bank(s, side);
      if (e < 0.25) { done(); since = 99; continue; }
      const a = top(s, side * (lip - 0.4)), b = top(s, side * (lip - 0.7)); pairs.push(side > 0 ? [a, b] : [b, a]);
      if (e < 0.6 || ++since < 9) continue;
      since = 0;
      // (Each faces back up the track, to whoever's coming.)
      const [x, y] = R.at(s, side * (lip + 1.5)), z = L.terrainHeight(x, y), h = R.headingAt(s - 12), g = new THREE.PlaneGeometry(1.7, 1.05), left = side < 0;
      if (left) { const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, 1 - u.getX(i)); }
      const p = V(x, y, z);
      boards.push(g.rotateY(h - Math.PI / 2).translate(p.x, p.y + 2.05, p.z));
      for (const d of [-0.6, 0.6]) posts.push(new THREE.CylinderGeometry(0.045, 0.045, 2.6, 6).translate(d, 1.1, -0.05).rotateY(h - Math.PI / 2).translate(p.x, p.y, p.z));
      L.addObstacle({ x, y, z, r: 0.5, h: 2.6, trunk: 0.3, pole: true });
    }
    done();
  }
  // (Drawn pointing right.)
  const tex = canvasTexture(170, 105, (c, w, h) => {
    c.fillStyle = '#b8262a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff3c4'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10);
    c.lineWidth = 15; c.lineJoin = 'miter'; for (const x of [42, 84]) { c.beginPath(); c.moveTo(x, 24); c.lineTo(x + 34, h / 2); c.lineTo(x, h - 24); c.stroke(); }
  });
  if (boards.length) {
    const m = new THREE.Mesh(mergeGeometries(boards), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 })), p = new THREE.Mesh(mergeGeometries(posts), ORANGE);
    m.castShadow = p.castShadow = true; out.add(m, p);
  }
  return out;
}

// Where a run's only part of a face that goes on much the same past it (mountain.massif.open): canes along both its sides, striped, with a scrap of orange cloth, a little
// inside where he'd be sent back. (Nothing to be hit.) From across the valley they can't be seen.
function edges(L) {
  const R = L.run, at = [], out = new THREE.Group(), out0 = R.bounds.side - 7; out.name = 'edges';
  for (let s = R.top + 6, i = 0; s < R.finish; s += 17, i++) for (const side of [-1, 1]) { const [x, y] = R.at(s + side * 4, side * (out0 + 2 * Math.sin(i * 2.3 + side))); if (L.slopeAt(x, y) < 1.7 && !L.ravine.face.pit(s, side * out0 - R.centre(s))) at.push([x, y, side, i]); }
  const cane = new THREE.CylinderGeometry(0.05, 0.065, 3.4, 6, 6).translate(0, 1.5, 0), c = new Float32Array(cane.attributes.position.count * 3), P = cane.attributes.position; for (let i = 0; i < P.count; i++) { const o = Math.round((P.getY(i) + 0.2) / 0.567) % 2; c.set(o ? [1, 0.3, 0.04] : [0.09, 0.07, 0.1], i * 3); } cane.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const rag = new THREE.PlaneGeometry(0.95, 0.62, 4, 1), Q = rag.attributes.position; for (let i = 0; i < Q.count; i++) Q.setZ(i, 0.09 * Math.sin((Q.getX(i) + 0.47) * 5)); rag.translate(0.5, 2.8, 0); rag.computeVertexNormals();
  const poles = new THREE.InstancedMesh(cane, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), at.length), rags = new THREE.InstancedMesh(rag, new THREE.MeshStandardMaterial({ color: '#ff5a14', emissive: '#ff5a14', emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.8 }), at.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  at.forEach(([x, y, side, i], k) => { q.setFromEuler(e.set(0.05 * Math.sin(i * 1.7), side > 0 ? 0.35 * Math.sin(i) : Math.PI + 0.35 * Math.sin(i), 0.07 * Math.sin(i * 2.9))); m.compose(V(x, y, L.terrainHeight(x, y) + 0.1), q, new THREE.Vector3(1, 1, 1)); poles.setMatrixAt(k, m); rags.setMatrixAt(k, m); });
  poles.castShadow = true; out.add(chunkInstanced(poles, { maxPer: 40 }), chunkInstanced(rags, { maxPer: 40 })); return out;
}

// Rocks sticking out of the mountain, off to the sides of the run: only to look at, but near it, they're there to be hit.
function crags(L, rand, lite) {
  const M = L.course.mountain, R = L.run, out = new THREE.Group(), lists = [[], [], []];
  for (let i = 0; i < 9000 && lists.flat().length < M.crags; i++) {
    const t = (rand() - 0.5) * 5.4, d = 25 + rand() ** 1.25 * M.radius * 0.62, x = M.peak[0] + Math.sin(t) * d, y = M.peak[1] - Math.cos(t) * d, { s, w } = R.frame(x, y), r = (3 + rand() ** 3 * 17) * (d < 90 ? 0.5 : 1);
    if (s > -8 && s < R.finish + 90 && Math.abs(w - R.centre(s)) < (s < 26 ? 14 : 66) + r * 1.4) continue;
    const e = 9, up = (a, b) => L.landHeight(x + a, y + b), hollow = (up(e, 0) + up(-e, 0) + up(0, e) + up(0, -e)) / 4 - up(0, 0); if (hollow > 0.25) continue;   // (on the spurs, not in the gullies)
    const g = lite ? 15 : 10, z = Math.min(L.terrainHeight(x, y), (L.landHeight(x + g, y) + L.landHeight(x - g, y) + L.landHeight(x, y + g) + L.landHeight(x, y - g)) / 4);   // (as the ground's drawn, from so far off, a sharp ridge is lower)
    lists[i % 3].push([x, y, z - r * 0.42, r, 0.75 + rand() * 0.9, t]); if (Math.abs(w) < 110) L.addObstacle({ x, y, z: L.terrainHeight(x, y), r: r * 0.8, h: r, trunk: r * 0.6, rock: true });
  }
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, userData: { rock: 'all' } }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const l of lists) { if (!l.length) continue; const mesh = new THREE.InstancedMesh(chunkGeometry(rand, { cuts: 24, near: 0.5, far: 0.85, hard: 40, rough: 1.4, fine: lite ? 4 : 6 }), mat, l.length); l.forEach(([x, y, z, r, tall, t], i) => { q.setFromEuler(e.set(0.35, -t + (rand() - 0.5) * 0.8, (rand() - 0.5) * 0.4)); mesh.setMatrixAt(i, m.compose(V(x, y, z), q, new THREE.Vector3(r * 0.8, r * tall, r * 1.5))); }); mesh.castShadow = mesh.receiveShadow = true; out.add(chunkInstanced(mesh, { maxPer: 60 })); }
  return out;
}

// Something to steer by, at the edge of a cliff (face.js): a dead tree, or a pile of stones.
function mark(L, { at, across, kind }, rand) {
  const R = L.run, [x, y] = R.at(at, R.centre(at) + across), z = L.terrainHeight(x, y), up = L.snowDepthAt(x, y), parts = [];
  if (kind === 'cairn') {
    let h = up - 0.35; for (const [i, r] of [0.95, 0.78, 0.6, 0.44, 0.27].entries()) { parts.push(tint(chunkGeometry(rand, { fine: 3 }).scale(r * 1.15, r * 0.62, r).rotateY(rand() * 6).translate((rand() - 0.5) * 0.16, h + r * 0.5, (rand() - 0.5) * 0.16), ['#5b5049', '#6b5f55', '#4d453f'][i % 3])); h += r * 0.86; }
    L.addObstacle({ x, y, z, r: 0.8, h: h + 0.2, trunk: 0.6, rock: true });
  } else {
    // (Leaning out over the drop, its branches all blown one way.)
    const H = 7.5, limb = (a, b, r0, r1) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 7).translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return tint(g.translate(a.x, a.y, a.z), '#3d2f29'); };
    const spine = [0, 0.3, 0.6, 0.85, 1].map((u) => new THREE.Vector3(0.5 * Math.sin(u * 5 + across), u * H - 0.5, 1.5 * u * u)); for (let i = 0; i < 4; i++) parts.push(limb(spine[i], spine[i + 1], 0.3 - i * 0.065, 0.24 - i * 0.065));
    for (let i = 0; i < 11; i++) { const u = 0.3 + i * 0.062, k = u * 4, j = Math.min(3, Math.floor(k)), a = spine[j].clone().lerp(spine[j + 1], Math.min(1, k - j)), t = i * 2.4, l = (1.25 - u) * 2.4; parts.push(limb(a, a.clone().add(new THREE.Vector3(Math.cos(t) * l, l * 0.25, Math.sin(t) * l * 0.6 + l * 0.35)), 0.09, 0.025)); }
    L.addObstacle({ x, y, z, r: 0.45, h: H, trunk: 0.3 });
  }
  const m = new THREE.Mesh(geo(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.position.copy(V(x, y, z)); m.castShadow = m.receiveShadow = true; m.name = kind; return m;
}

// The banner across the run, high over the snow (the deep powder stands a metre over the ground),
// so he can ski under it, hopping, without going through.
function banner(L, { at, text, half: wide = 6 }) {
  const R = L.run, g = new THREE.Group(), half = R.pipe ? R.pipe.lip + 1 : wide, ends = [-half, half].map((w) => R.at(at, w));
  let snowTop = -Infinity;
  for (let w = -half; w <= half; w += 0.5) { const [x, y] = R.at(at, w); snowTop = Math.max(snowTop, L.terrainHeight(x, y) + L.snowDepthAt(x, y)); }
  const H = R.pipe ? 3.5 : 1.8, bottom = snowTop + 3.6;
  for (const [x, y] of ends) {
    const base = L.terrainHeight(x, y) - 0.3, len = bottom + H + 0.2 - base;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, len, 8).translate(0, len / 2, 0), ORANGE);
    p.position.copy(V(x, y, base)); p.castShadow = true; g.add(p);
  }
  const tex = canvasTexture(640, 100, (c, w, h) => {
    c.fillStyle = R.pipe ? '#191643' : '#b8262a'; c.fillRect(0, 0, w, h); c.strokeStyle = R.pipe ? '#ff247b' : '#fff3c4'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#fff3c4'; c.font = R.pipe ? 'italic 900 64px sans-serif' : 'bold 56px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 3, w - 40);
  });
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 0.6, H), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 }));
  ban.position.copy(V((ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2, bottom + H / 2)); ban.rotation.y = R.headingAt(at) - Math.PI / 2; g.add(ban);   // (facing up the run)
  return g;
}

// Three kinds of tree, so the forest doesn't read as wallpaper: classic three-tier firs, tall slim
// spruces, and short, round, snow-heavy pines. r, canopy: how near is a hit, how far the lowest
// branches reach. (Texture coordinates are kept: gputrees.js uses them to find each cone's rim.)
const KINDS = [
  { tiers: [[3.2, 5, 1.5], [2.5, 4.4, 4.5], [1.7, 3.6, 7.2]], green: '#3e6b52', snow: '#e9f1f4', r: 1.7, canopy: 3.2 },
  { tiers: [[2.2, 4, 1.5], [1.8, 3.8, 4.2], [1.4, 3.4, 6.8], [1.0, 3.0, 9.2]], green: '#2f5c48', snow: '#e4eef2', r: 1.15, canopy: 2.2 },
  { tiers: [[3.6, 3.6, 1.2], [2.6, 3.2, 3.4]], green: '#4a7a55', snow: '#f2f7fa', r: 1.9, canopy: 3.6 },
  { fir: true, r: 0.8, canopy: 4.5 },
];

// Close to the pipe each bough has its own silhouette and casts a cut-out shadow.
// Paint one spray of needles, growing from the top of the texture towards the tip.
// The left strip is bark for the trunk, so the whole tree shares one material.
function fir() {
  const rand = rng('frost');
  const map = canvasTexture(512, 512, (c) => {
    const stroke = (x, y, u, v, width, colour) => {
      c.strokeStyle = colour; c.lineWidth = width;
      c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke();
    };
    c.fillStyle = '#402e2b'; c.fillRect(0, 0, 64, 512);
    for (let i = 0; i < 240; i++) {
      const x = rand() * 64, y = rand() * 512;
      stroke(x, y, x + 2, y + rand() * 100, 2, rand() < 0.5 ? '#281c23' : '#71554d');
    }
    stroke(288, 0, 288, 465, 12, '#342e26');
    for (let y = 430; y >= 0; y -= 9) for (const side of [-1, 1]) {
      const size = (1 - y / 580) * (0.67 + rand() * 0.33);
      const dx = side * 192 * size, dy = 152 * size;
      stroke(288, y, 288 + dx, y + dy, 8, '#122c26');
      const frost = rand() < 0.28;
      for (let j = 0; j < 60; j++) {
        const t = rand(), x = 288 + t * dx, v = y + t * dy;
        const colour = frost && rand() < t ? '#c2d7ec' : rand() < 0.5 ? '#204338' : '#416252';
        stroke(x, v, x + side * rand() * 36, v + (rand() - 0.2) * 52, 2 + rand() * 4, colour);
      }
    }
  });
  map.anisotropy = 2;
  const trunk = new THREE.CylinderGeometry(0.055, 0.39, 19, 8).translate(0, 8.5, 0);
  const bark = trunk.attributes.uv;
  for (let i = 0; i < bark.count; i++) bark.setX(i, 0.02 + bark.getX(i) * 0.08);
  const parts = [trunk];
  // Spiral around the trunk. Fold each spray along its spine so its tips droop.
  for (let i = 0; i < 86; i++) {
    const t = i / 86, size = (1 - t ** 1.8) * (0.74 + rand() * 0.26) + 0.08;
    const b = new THREE.PlaneGeometry(4 * size, 1, 2, 1), { position, uv } = b.attributes;
    for (let j = 0; j < position.count; j++) {
      const tip = 1 - uv.getY(j);
      position.setY(j, 5 + t * 13 - size * (tip * (2.7 + rand()) + Math.abs(uv.getX(j) - 0.5) * 3.2));
      position.setZ(j, tip * 4.5 * size);
      uv.setX(j, 0.14 + uv.getX(j) * 0.845);
    }
    b.computeVertexNormals();
    parts.push(b.rotateY(2.4 * i + rand() * 0.35));
  }
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.38, roughness: 0.95 }));
}

// (n: how many sides its cones have; fewer, farther off.)
function treeGeometry({ tiers, green, snow }, n = 12) {
  const parts = [], add = (g, col) => { tint(g, col); parts.push(g.index ? g.toNonIndexed() : g); };
  tiers.forEach(([r, h, y], i) => {
    add(new THREE.ConeGeometry(r, h, n, n < 12 ? 1 : 2, true).translate(0, y + h / 2 - 1, 0), i === tiers.length - 1 ? '#f6fbff' : snow);
    add(new THREE.ConeGeometry(r * 0.92, h * 0.6, n).translate(0, y + h * 0.2 - 1.2, 0), green);
  });
  add(new THREE.CylinderGeometry(0.3, 0.4, 2, Math.max(4, n / 2), 1, n < 12).translate(0, 0.5, 0), '#5b3d27');
  return mergeGeometries(parts);
}
const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, userData: { tree: true } });

// Trees standing at [x, y, z, scale, kind], each with its own squash, lean and shade.
export function plant(list, rand) {
  const g = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  KINDS.forEach((kind, k) => {
    const of = list.filter((t) => t[4] === k); if (!of.length) return;
    const pine = kind.fir ? fir() : null, fine = pine ? null : treeGeometry(kind), wide = pine ? 0 : kind.tiers[0][0];
    // (Fewer sides draw a cone's outline in by half of 1 - cos(180°/n), on average.)
    const simpler = pine ? [] : [8, 6].map((n) => ({ geometry: treeGeometry(kind, n), stray: (wide * (1 - Math.cos(Math.PI / n))) / 2 }));
    if (fine) fine.userData.shadowAs = simpler[0].geometry;
    const mesh = new THREE.InstancedMesh(pine?.geometry ?? fine, pine?.material ?? treeMat, of.length);
    mesh.receiveShadow = !!pine;
    of.forEach(([x, y, z, s], i) => {
      e.set((rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08); q.setFromEuler(e);
      m.compose(V(x, y, z - 0.2), q, new THREE.Vector3(s * (0.9 + rand() * 0.2), s * (0.85 + rand() * 0.6), s * (0.9 + rand() * 0.2)));
      mesh.setMatrixAt(i, m);
      const sh = 0.88 + rand() * 0.2; mesh.setColorAt(i, new THREE.Color(sh, sh * (0.97 + rand() * 0.06), sh));
    });
    mesh.castShadow = true;
    g.add(chunkInstanced(mesh, { simpler }));   // (in tiles of a few hundred trees, so the ones out of view aren't drawn)
  });
  return g;
}

// Where every tree stands. Those he could ski into are put in his way (L.addObstacle).
export function treePlan(L, rand, lite) {
  const R = L.run, T = L.course.trees, count = lite ? Math.round(T.count * 0.43) : T.count, TOWN = 229;
  const clearing = (x, y) => Math.sin(x * 0.011 + 1.3) * Math.sin(y * 0.013 + 0.7) + 0.4 * Math.sin(x * 0.031 - y * 0.027) > 0.75;
  const [[vx, vy], [tx, ty]] = T.view, vl = Math.hypot(tx - vx, ty - vy), ux = (tx - vx) / vl, uy = (ty - vy) / vl;
  const list = [], near = [], clear = Array.isArray(T.clear) ? bends(T.clear) : () => T.clear;
  const add = (x, y, sc, k, s, w) => {
    const z = L.ravine?.inside(x, y) ? L.terrainHeight(x, y) : L.landHeight(x, y);
    list.push([x, y, z, sc, k]);
    if (s > T.band[0] && s < T.band[1] && Math.abs(w) < R.bounds.side) {
      near.push([x, -y, z, sc]);   // (for the clumps of snow the wind shakes off them)
      if (Math.abs(w) < T.side) L.addObstacle({ x, y, z, r: KINDS[k].r * sc, canopy: KINDS[k].canopy * sc, trunk: 0.4 * sc, h: (KINDS[k].fir ? 18 : 9) * sc });
    }
  };
  // The woods along a track or a park: close set, right up to the back of its banks, but never leaning over
  // it. (The same ones on a phone: they're part of the course.)
  if (T.woods) {
    const { gap, deep } = T.woods, own = rng(T.seed + ' woods');
    for (let s0 = T.band[0]; s0 < T.band[1]; s0 += gap) for (const side of [-1, 1]) for (let out = 0; out < deep; out += gap) {
      const k = R.pipe || L.course.id === 'apex-line' ? 3 : own() < 0.45 ? 0 : own() < 0.7 ? 1 : 2;
      const sc = 0.65 + own() * 0.75, room = (T.rooms ?? []).reduce((m, [a, b, wide]) => (s0 > a - gap && s0 < b ? Math.max(m, wide) : m), 0), edge = L.course.id === 'apex-line' ? 34 : R.pipe ? R.pipe.lip + 5 : Math.max(R.edgeAt(s0, side), room) + 3.7 + KINDS[k].canopy * sc;
      const [x, y] = R.at(s0 + own() * gap, side * (edge + out + own() * gap)), { s, w } = R.frame(x, y);
      if (own() < (R.pipe ? 0.045 : 0.12) + 0.45 * (out / deep)) continue;   // (thinning out behind)
      // (Round the inside of a turn, or beside the next one, that may be nearer the track than it set out to be.)
      if ((!R.pipe && Math.abs(w) < R.edgeAt(s, Math.sign(w)) + 3.5 + KINDS[k].canopy * sc) || s < T.band[0] || s > T.band[1]) continue;
      if (list.some((t) => Math.abs(t[0] - x) < gap * 0.6 && Math.abs(t[1] - y) < gap * 0.6)) continue;
      add(x, y, sc, k, s, w);
    }
  }
  // Glades: firs standing about on a ravine's floor, with room to turn between them, but no way straight through.
  // (Not on rock or ice, nor in the way of a log, nor just over, or just under, a drop or a rock to jump off.)
  if (T.glades) {
    const V = L.ravine, own = rng(T.seed + ' glades');
    for (const { from, to, gap, ways = [], room, out } of T.glades) for (let s0 = from, row = 0; s0 < to; s0 += gap, row++) for (let wide = out ?? V.half(s0), w0 = -wide + (row % 2) * gap / 2; w0 < wide; w0 += gap) {
      const s = s0 + (own() - 0.5) * gap * 0.5, w = w0 + (own() - 0.5) * gap * 0.5, [x, y] = R.at(s, R.centre(s) + w), k = own() < 0.6 ? 0 : own() < 0.6 ? 1 : 2, far = out ? Math.max(0, (Math.abs(w) - 40) / (out - 40)) : 0, sc = 0.55 + own() * (0.5 + 1.3 * far);
      // (A wood that goes on past the run's edges has none of its own: it straggles out, up the hill and to the sides.)
      if (out && own() < 0.75 * far ** 2 + 0.95 * Math.max(0, 1 - (s - from) / (46 + 40 * Math.sin(w * 0.043 + 1) + 22 * Math.sin(w * 0.117)))) continue;
      if (ways.some((q) => Math.abs(w - bends(q)(V.face ? V.face.down(s, w) + V.face.zero : s)) < room + KINDS[k].r * sc)) continue;
      if (L.course.night && offTheLine(L.course.night.way, s, w) < 3 + KINDS[k].r * sc) continue;   // (there's a way through)
      if (own() < 0.12 || L.rockAt(x, y) > 0.1 || L.iceAt(x, y) > 0.1 || V.drops.some((d) => s > d.at - 16 && s < d.at + 34)) continue;
      if ((V.ledges ?? []).some((l) => s > l.at - l.run - 5 && s < l.at + 24 && Math.abs(w - l.across) < l.half + 2.4) || V.rocks.some(([a, b, r]) => Math.hypot(s - a, w - b) < r + 2)) continue;
      if (R.rails.some((r) => { const u = (x - r.x) * r.dx + (y - r.y) * r.dy; return u > -14 && u < r.len + 12 && Math.abs(-(x - r.x) * r.dy + (y - r.y) * r.dx) < 3; })) continue;
      add(x, y, sc, k, s, R.centre(s) + w);
    }
  }
  // The same wood going on out across the mountain, past where he can go: thinner the higher, in stands with open snow between.
  if (T.beyond) {
    const { from, to, gap, side: near0, out } = T.beyond, own = rng(T.seed + ' beyond'), step = lite ? gap * 1.35 : gap;
    for (let s0 = from; s0 < to; s0 += step) for (let w0 = -out; w0 < out; w0 += step) {
      const s = s0 + (own() - 0.5) * step, w = w0 + (own() - 0.5) * step, k = own() < 0.6 ? 0 : own() < 0.6 ? 1 : 2, sc = 0.6 + own() ** 1.4 * (0.75 + 0.7 * Math.min(1, Math.abs(w0) / 400)), luck = own(); if (Math.abs(w) < near0) continue;
      const high = (s - from) / (to - from) + 0.16 * Math.sin(w * 0.019 + 2) + 0.1 * Math.sin(w * 0.053), stand = 0.55 + 0.45 * Math.sin(w * 0.023 + 1.7 * Math.sin(s * 0.013)) * Math.sin(s * 0.027 + w * 0.006 + 1);
      if (luck > Math.min(1, high * 1.7) * stand * (1 - 0.72 * Math.min(1, (Math.abs(w) - near0) / (out - near0)) ** 0.7)) continue; const [x, y] = R.at(s, w); if (L.cragAt(x, y) > 0.15 || Math.hypot(x, y) < TOWN) continue;
      add(x, y, sc, k, s, w);
    }
  }
  const woods = T.woods ? T.woods.deep + 14 : 0;
  for (let i = 0, wild = 0; i < 30000 && wild < count; i++) {
    const a = rand() * Math.PI * 2, r = 225 + Math.pow(rand(), 0.9) * 1600, x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (rand() < Math.max(0, (r - 700) / 1400) * 0.6) continue;   // (thinner toward the horizon)
    if (r < TOWN || clearing(x, y)) continue;
    const { s, w } = R.frame(x, y);
    if (s > -30 && s < R.len + 60 && Math.abs(w - R.centre(s)) < clear(s)) continue;
    if (woods && s > T.band[0] && s < T.band[1] && Math.abs(w) < woods) continue;
    if (T.top && L.landHeight(x, y) > T.top * (0.55 + 0.45 * rand())) continue;   // (no trees grow higher than that)
    // From the foot of the run the town shows over the treetops.
    const along = (x - vx) * ux + (y - vy) * uy, across = Math.abs((x - vx) * uy - (y - vy) * ux);
    if (along > 12 && along < vl - 150 && across < 30 + along * 0.32 && rand() < 0.88) continue;
    const k = rand() < 0.5 ? 0 : rand() < 0.6 ? 1 : 2, sc = 0.8 + Math.pow(rand(), 1.5) * 1.9;
    add(x, y, sc, k, s, w); wild++;
  }
  return { list, near };
}

// The far peaks: ridges and gullies running down from a crooked top. (Where rock shows through: gpumats.js.)
function mountains(rand, lite) {
  const parts = [], S = Math.sin, AROUND = lite ? 36 : 56, UP = lite ? 8 : 16;
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2, r = 2300 + rand() * 900, h = 400 + rand() * 700, w = h * (0.5 + rand() * 0.4), sides = 5 + Math.floor(rand() * 3), turn = rand() * 6.28; rand();
    const g = new THREE.CylinderGeometry(0, 1, 1, AROUND, UP, true), P = g.attributes.position;
    for (let k = 0; k < P.count; k++) {
      const down = 0.5 - P.getY(k), q = Math.atan2(P.getZ(k), P.getX(k)) + turn, bent = q + 0.22 * S(down * 7 + i) + 0.1 * S(down * 17 + i * 2);
      const ridge = 1 - Math.abs(S((bent * sides) / 2)) * 1.1, small = 1 - Math.abs(S(bent * sides * 1.5 + 1.3 * S(down * 9 + i))) * 1.6, out = w * down * (1 + 0.3 * ridge + 0.1 * small);
      P.setXYZ(k, Math.cos(q - turn) * out + 0.1 * w * S(down * 5 + i) * (1 - down), (1 - down) * h * (1 + 0.05 * small * down) + 14 * S(q * 9 + down * 21) * down, Math.sin(q - turn) * out);
    }
    g.computeVertexNormals(); parts.push(clean(g.translate(Math.cos(a) * r, -20, -Math.sin(a) * r)));
  }
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ roughness: 1, userData: { peaks: true } }));
}

// Round about a mountain as high as that, he can see over the first of them, and the next: so it's mountains all the way out, one land with valleys
// and ridges in it, till it's lost in the haze (gpumats.js). A ring round the valley, in finer steps close to than far off.
function ranges(L, lite) {
  const [px, py] = L.course.mountain.peak, S = 2300, back = py + 0.45 * L.course.mountain.radius, MID = 700, IN = 1900, OUT = 10500, AROUND = lite ? 230 : 380, ROWS = lite ? 58 : 92;
  const seed = rng(`${L.course.id} ranges`), lot = Float32Array.from({ length: 4096 }, seed), dot = (i, j) => lot[((i * 73 + j * 1571) & 4095)], ease = (u) => u * u * (3 - 2 * u);
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), a = dot(i, j), b = dot(i, j + 1); return (a + (dot(i + 1, j) - a) * u) * (1 - v) + (b + (dot(i + 1, j + 1) - b) * u) * v; };
  const rise = (a, b, v) => ease(Math.max(0, Math.min(1, (v - a) / (b - a))));
  // How much higher it is there than the land that's there already.
  const high = (x, y, r) => {
    const u = x + 420 * (n(x / 900 + 7, y / 900) - 0.5), v = y + 420 * (n(x / 900, y / 900 + 31) - 0.5), up = rise(2000, 3500, r + 900 * (n(x / 1100 + 50, y / 1100) - 0.5)) * rise(2050, 3100, Math.hypot(x - px, y - py)); if (up <= 0) return 0;
    let sum = 0, w = 1, f = 1 / 1700, a = 1; for (let k = 0; k < 6; k++) { const q = Math.max(0, 1.05 - Math.hypot(2 * n(u * f + k * 17, v * f + k * 9) - 1, 0.05 + 0.03 * k)) ** 1.45; sum += q * w * a; w = Math.min(0.8, q * 1.25); f *= 2.13; a *= 0.5; }
    return up * (20 + sum * 820 * (0.55 + 0.8 * n(x / 2600 + 3, y / 2600 + 80)));
  };
  const pos = new Float32Array((AROUND + 1) * (ROWS + 1) * 3), bare = new Uint8Array((AROUND + 1) * (ROWS + 1)), idx = [];
  for (let j = 0, k = 0; j <= ROWS; j++) for (let i = 0; i <= AROUND; i++, k++) {
    const r = IN * (OUT / IN) ** (j / ROWS), a = ((i % AROUND) + (j % 2) * 0.5) * ((Math.PI * 2) / AROUND), x = Math.cos(a) * r, y = MID + Math.sin(a) * r, h = high(x, y, r), inside = Math.abs(x) < S - 60 && y > -S + 60 && y < back - 60;
    // (Where there's nothing of it, the ground's there: under that it goes, and out of the way.)
    bare[k] = inside && h < 1 ? 1 : 0; pos[k * 3] = x; pos[k * 3 + 1] = L.landHeight(x, y) + h - (inside ? Math.max(0, 14 - h * 0.4) : 0); pos[k * 3 + 2] = -y;
  }
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < AROUND; i++) { const k = j * (AROUND + 1) + i, q = k + AROUND + 1; for (const t of j % 2 ? [[k, q + 1, k + 1], [k, q, q + 1]] : [[k, q, k + 1], [k + 1, q, q + 1]]) if (!t.every((c) => bare[c])) idx.push(...t); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  // (Where the ring's ends meet, they're to face the same way.)
  const N = g.attributes.normal; for (let j = 0; j <= ROWS; j++) { const a = j * (AROUND + 1), b = a + AROUND, v = [0, 1, 2].map((c) => N.array[a * 3 + c] + N.array[b * 3 + c]), l = Math.hypot(...v) || 1; for (const e of [a, b]) N.setXYZ(e, v[0] / l, v[1] / l, v[2] / l); }
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 1, userData: { peaks: true, haze: [5400, 8500] } })); m.name = 'ranges'; return m;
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
