// How a park's rails and boxes look: candy-striped tubes and gift-box slides on legs, a dye line up each
// ramp, and a big candy cane either side of where you get on. (How they ride: rails.js.)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, canvasTexture } from './util3d.js';

const STEP = 0.5;   // (m, between the points each is drawn through)

export function park(L) {
  const competition = L.course.id === 'apex-line';
  const out = new THREE.Group(), tubes = [], tops = [], sides = [], legs = [], canes = [], lines = [];
  const stripes = canvasTexture(64, 64, (c, w, h) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8232a';
    for (const x of [-w, 0, w]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w / 2, 0); c.lineTo(x + w * 1.5, h); c.lineTo(x + w, h); c.fill(); }
  });
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
  // A tube through points (three.js), its stripes winding once every `turn` metres.
  const tube = (pts, r, turn = 0.55) => {
    const curve = new THREE.CatmullRomCurve3(pts), len = curve.getLength(), g = new THREE.TubeGeometry(curve, Math.max(4, pts.length * 2), r, 8), u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setX(i, (u.getX(i) * len) / turn);
    return g;
  };
  for (const r of L.run.rails) {
    const at = (u, w = 0, dz = 0) => V(r.x + r.hx * u - r.hy * w, r.y + r.hy * u + r.hx * w, r.z(u) + dz), n = Math.ceil(r.len / STEP), us = Array.from({ length: n + 1 }, (_, i) => (r.len * i) / n);
    if (r.box) {
      // A slab 0.6 m wide: a candy edge each side, a smooth top between.
      const pos = [], idx = [], P = us.flatMap((u) => [at(u, r.half, -0.02), at(u, -r.half, -0.02), at(u, r.half, -0.2), at(u, -r.half, -0.2)]);
      for (const p of P) pos.push(p.x, p.y, p.z);
      const quad = (list, a, b, c, d) => list.push(a, b, c, b, d, c), side = [];
      for (let i = 0; i < n; i++) { const a = i * 4, b = a + 4; quad(idx, a, a + 1, b, b + 1); quad(side, a + 2, a, b + 2, b); quad(side, a + 1, a + 3, b + 1, b + 3); }
      quad(side, 0, 2, 1, 3); quad(side, n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3);
      for (const [list, to] of [[idx, tops], [side, sides]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(list); const f = g.toNonIndexed(); f.computeVertexNormals(); to.push(f); }
      for (const s of [-1, 1]) tubes.push(tube(us.map((u) => at(u, s * r.half, -0.02)), 0.035));
    } else tubes.push(tube(us.map((u) => at(u, 0, -r.half)), r.half));
    // Legs, a pair every few metres, down into the snow.
    for (let u = 0.6; u < r.len; u += Math.min(3.2, r.len - 1.2)) for (const s of [-1, 1]) {
      const top = at(u, s * r.half * 0.7, -0.08), foot = at(u, s * (r.half + 0.16)); foot.y = L.terrainHeight(foot.x, -foot.z) - 0.2;
      const len = top.distanceTo(foot), g = new THREE.CylinderGeometry(0.028, 0.035, len, 6);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize())); g.translate((top.x + foot.x) / 2, (top.y + foot.y) / 2, (top.z + foot.z) / 2); legs.push(g);
      if (r.len < 2) break;
    }
    if (!r.ramp) continue;
    // Blue dye round the ramp up to it, and the canes: over head height, hooks outward, so they mark it from up the run.
    const snow = (u, w) => { const p = at(u, w); p.y = L.terrainHeight(p.x, -p.z) + L.snowDepthAt(p.x, -p.z) + 0.04; return p; };
    for (const s of [-1, 1]) for (let u = -r.ramp + 0.5; u < -0.9; u += 0.5) lines.push([snow(u, s * 1.05), snow(u, s * 0.9), snow(u + 0.5, s * 1.05), snow(u + 0.5, s * 0.9)]);
    if (competition) continue;
    for (const s of [-1, 1]) {
      const [x, y] = [r.x - r.hx * 1 - r.hy * s * 1.75, r.y - r.hy * 1 + r.hx * s * 1.75], z = L.terrainHeight(x, y), o = [-r.hy * s, r.hx * s];   // (o: outward)
      const pt = (a, h) => V(x + o[0] * a, y + o[1] * a, z + h), hook = Array.from({ length: 7 }, (_, i) => { const q = Math.PI - (i / 6) * Math.PI * 1.08; return pt(0.36 + 0.36 * Math.cos(q), 2.1 + 0.36 * Math.sin(q)); });
      canes.push(tube([pt(0, -0.3), pt(0, 0.7), pt(0, 1.5), ...hook], 0.085, 0.5));
      L.addObstacle({ x, y, z, r: 0.2, h: 2.4, trunk: 0.1, pole: true });
    }
  }
  const add = (list, mat) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = true; out.add(m); };
  const S = (o) => new THREE.MeshStandardMaterial(o);
  add([...tubes, ...canes], S({ ...(competition ? { color: '#0074bd' } : { map: stripes }), roughness: 0.25, metalness: 0.1 }));
  add(tops, S({ color: competition ? '#cadae7' : '#1f8a5b', roughness: 0.3, side: THREE.DoubleSide }));
  add(sides, S({ color: competition ? '#0067b0' : '#b8262a', roughness: 0.6, side: THREE.DoubleSide }));
  add(legs, S({ color: '#5d6570', roughness: 0.5, metalness: 0.5 }));
  if (lines.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lines.flatMap(([a, b, c, d]) => [a, b, c, b, d, c].flatMap((p) => [p.x, p.y, p.z])), 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, S({ color: '#2f6fe0', roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; out.add(m);
  }
  return out;
}
