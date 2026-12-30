// How The Rigmarole's contraptions look (what they do: traps.js): a crowd of snowmen, baubles the size of cars, candy-cane poles going
// round, three walls of snow (or not), jaws of ice, snow cannons, and a snowman you could keep a bus in.
import * as THREE from 'three/webgpu';
import { positionGeometry } from 'three/tsl';
import { Blocks, packed, seeThrough } from './snow/lipslook.js';
import { slabs } from './topplelook.js';
import { glacierMaterial } from './cave.js';
import { GIANT } from './traps.js';
import { V, geo, tint, rng } from './util3d.js';

const RED = '#d8262c', CREAM = '#fff6e8', COAL = '#23222b', CARROT = '#ff7a1a', HATS = ['#2b2a38', '#d8262c', '#2f6fe0', '#2e9e6b'];
const ball = (r, x, y, z, color, n = 16) => tint(new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).translate(x, y, z), color);
// A pole from one place to another, in stripes.
const stripy = (r, len, n, a = RED, b = CREAM) => Array.from({ length: n }, (_, i) => tint(new THREE.CylinderGeometry(r, r, len / n, 14).translate(0, (len / n) * (i + 0.5), 0), i % 2 ? b : a));
// A stick for an arm, from the shoulder out: its twigs too.
function twig(x, y, z, side, k) { const out = [], put = (l, t, x0, y0, tilt) => { const c = new THREE.CylinderGeometry(t * 0.6, t, l, 5).translate(0, l / 2, 0).rotateX(side * tilt).translate(x, y + y0, z + side * x0); out.push(tint(c, '#6b4a34')); }; put(0.75 * k, 0.03 * k, 0, 0, 1.05); put(0.25 * k, 0.018 * k, 0.45 * k, 0.26 * k, 0.4); put(0.22 * k, 0.018 * k, 0.5 * k, 0.29 * k, 1.6); return out; }
// His face, on a head of radius r with its middle at y (he looks the way -x: up the run, at whoever's coming).
function face(r, y) {
  const out = [], on = (a, b, size, color) => out.push(ball(size, -r * 0.97 * Math.cos(a) * Math.cos(b), y + r * 0.97 * Math.sin(a), r * 0.97 * Math.cos(a) * Math.sin(b), color, 8));
  on(0.3, -0.36, r * 0.13, COAL); on(0.3, 0.36, r * 0.13, COAL); for (let i = -2; i <= 2; i++) on(-0.42 + 0.055 * i * i, i * 0.2, r * 0.07, COAL);
  out.push(tint(new THREE.ConeGeometry(r * 0.15, r * 0.95, 8).rotateZ(Math.PI / 2).translate(-r * 1.4, y, 0), CARROT)); return out;
}
// A top hat, its brim at y = 0; r: its brim's radius. (White where it's to be coloured one by one.)
const topper = (r, color = '#ffffff', band = '#ffe9a8') => [tint(new THREE.CylinderGeometry(r, r, r * 0.1, 18), color), tint(new THREE.CylinderGeometry(r * 0.66, r * 0.62, r * 1.05, 18).translate(0, r * 0.55, 0), color), tint(new THREE.CylinderGeometry(r * 0.65, r * 0.65, r * 0.22, 18).translate(0, r * 0.2, 0), band)];
const plain = (o = {}) => new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, ...o });

export class TrapsLook {
  constructor(L, traps, scene, { lite, puffs, powder }) {
    Object.assign(this, { L, T: traps, lite, puffs, powder, hats: [], jobs: [] }); const g = this.group = new THREE.Group(); g.name = 'traps';
    this.mx = new THREE.Matrix4(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.sc = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    this.paint = plain(); this.snow = packed({ glow: 0.1 });
    this.shards = new Blocks(traps.ice, lite, seeThrough(glacierMaterial({ at: positionGeometry.mul(1.7) }))); g.add(this.shards.mesh);
    for (const t of traps.list) this[t.kind](t, g);
    scene.add(g);
  }
  mesh(parts, mat = this.paint) { const m = new THREE.Mesh(Array.isArray(parts) ? geo(parts) : parts, mat); m.castShadow = m.receiveShadow = true; return m; }
  many(geometry, mat, n) { const m = new THREE.InstancedMesh(geometry, mat, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; }
  // Something stood at (s, w), facing down the run: x goes down it, y up, z to the skier's right. (up: over the snow.)
  stand(m, s, w, up = 0) { const [x, y] = this.L.run.at(s, w); m.position.copy(V(x, y, this.L.terrainHeight(x, y) + up)); m.rotation.y = this.L.run.headingAt(s); return m; }
  // How steep the run is at s (as an angle).
  pitch(s) { const T = this.T; return Math.atan((T.at(s + 5, 0).z - T.at(s - 5, 0).z) / 10); }

  // ---------- a crowd of snowmen ----------
  snowmen(t, g) {
    const n = t.list.length, y = [0.42, 1.12, 1.66], body = geo([ball(0.56, 0, y[0], 0, '#ffffff'), ball(0.42, 0, y[1], 0, '#ffffff'), ball(0.31, 0, y[2], 0, '#ffffff'), ...face(0.31, y[2]), ...[0.95, 1.12, 1.29].map((h) => ball(0.045, -0.41 * Math.cos((h - 1.12) * 2), h, 0, COAL, 6)),
      ...twig(0, 1.2, 0.36, 1, 1), ...twig(0, 1.2, -0.36, -1, 1), tint(new THREE.TorusGeometry(0.29, 0.075, 8, 18).rotateX(Math.PI / 2).translate(0, 1.42, 0), RED), tint(new THREE.BoxGeometry(0.07, 0.42, 0.14).rotateZ(-0.12).translate(-0.4, 1.2, 0.16), RED)]);
    const men = this.many(body, plain({ roughness: 0.85 }), n), hats = this.many(geo(topper(0.34)), plain({ roughness: 0.6 }), n), c = new THREE.Color(); t.list.forEach((q, i) => hats.setColorAt(i, c.set(HATS[q.hat]))); g.add(men, hats);
    const base = this.hats.length; t.list.forEach((q) => this.hats.push({ mesh: hats, i: this.hats.length - base, q, state: 'on', size: q.big }));
    this.jobs.push(() => {
      if (!t.changed) return; t.changed = false; men.instanceMatrix.needsUpdate = true;
      t.list.forEach((q, i) => {
        const h = this.hats[base + i], yaw = this.L.run.headingAt(q.s) + q.turn, k = q.gone ? 0 : q.big; men.setMatrixAt(i, this.mx.compose(this.v.set(q.x, q.z - 0.05, -q.y), this.q.setFromAxisAngle(this.up, yaw), this.sc.set(k, k, k)));
        if (!q.gone) this.sit(h, q.x, q.y, q.z + 1.9 * q.big, yaw); else if (h.state === 'on') this.fling(h, 7);
      });
    });
  }
  // A hat, on somebody's head; or off it, and away.
  sit(h, x, y, z, yaw) { Object.assign(h, { state: 'on', x, y, z, yaw, a: 0, b: 0.12 }); this.hat(h); }
  hat(h) { h.mesh.setMatrixAt(h.i, this.mx.compose(this.v.set(h.x, h.z, -h.y), this.q.setFromEuler(this.e.set(h.b, h.yaw, h.a)), this.sc.setScalar(h.size))); h.mesh.instanceMatrix.needsUpdate = true; }
  fling(h, v) { const [x, y] = this.T.way(this.L.run.frame(h.x, h.y).s, 1, 0), r = () => Math.random() - 0.5; Object.assign(h, { state: 'off', vx: x * v + r() * 5, vy: y * v + r() * 5, vz: 6 + Math.random() * 4, wa: r() * 16, wb: r() * 16, wy: r() * 10 }); }
  fly(dt) {
    for (const h of this.hats) if (h.state === 'off') {
      h.vz -= 12 * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.z += h.vz * dt; h.a += h.wa * dt; h.b += h.wb * dt; h.yaw += h.wy * dt; const f = this.L.terrainHeight(h.x, h.y) + 0.1 * h.size;
      if (h.z < f) { h.z = f; if (h.vz < -3) { h.vz *= -0.35; h.vx *= 0.6; h.vy *= 0.6; h.wa *= 0.4; h.wb *= 0.4; } else { h.state = 'down'; h.a = Math.PI * Math.round(h.a / Math.PI) + 0.2; h.b = 0.3; } } this.hat(h);
    }
  }

  // ---------- baubles ----------
  baubles(t, g) {
    const COLS = ['#d3122a', '#1f7fd6', '#e8a714', '#1c9c63'], shine = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.35 }), wide = 11.6;
    for (const b of t.list) {
      const parts = [], one = this.L.run.at(b.s, -wide), two = this.L.run.at(b.s, wide), top = b.z + t.pivot;
      for (const [w, p] of [[-wide, one], [wide, two]]) { const z = this.L.terrainHeight(...p) - 0.6, post = stripy(0.24, top + 0.5 - z, 12); for (const q of post) q.translate(0, z - b.z, -w); parts.push(...post, ball(0.42, 0, top + 0.7 - b.z, -w, '#ffc83d', 12)); this.L.addObstacle({ x: p[0], y: p[1], z: z + 0.6, r: 0.42, h: top - z, trunk: 0.24, pole: true }); }
      const beam = stripy(0.2, wide * 2, 16, '#2e9e6b', CREAM); for (const q of beam) q.rotateX(Math.PI / 2).translate(0, t.pivot, -wide); parts.push(...beam); const frame = this.mesh(parts); this.stand(frame, b.s, 0); g.add(frame);
      // (The bauble hangs from the middle of the beam: turned about there, all of it swings.)
      const col = COLS[b.i % 4], R = t.r, A = t.arm, orb = new THREE.SphereGeometry(R, this.lite ? 60 : 120, this.lite ? 36 : 72), P = orb.attributes.position, C = new Float32Array(P.count * 3), c = new THREE.Color();
      for (let i = 0; i < P.count; i++) { const y = P.getY(i) / R, a = Math.atan2(P.getZ(i), P.getX(i)), zig = Math.abs(((a / 6.2832) * 10 + 10) % 1 - 0.5) * 0.34; c.set(Math.abs(y) < 0.3 ? (Math.abs(y - zig + 0.08) < 0.1 ? CREAM : '#ffd258') : Math.abs(y) < 0.38 ? CREAM : col).toArray(C, i * 3); } orb.setAttribute('color', new THREE.BufferAttribute(C, 3)); orb.translate(0, -A, 0);
      const m = this.mesh([orb, tint(new THREE.CylinderGeometry(R * 0.2, R * 0.24, R * 0.28, 16).translate(0, -A + R * 1.08, 0), '#ffc83d'), tint(new THREE.TorusGeometry(R * 0.14, R * 0.035, 8, 16).translate(0, -A + R * 1.32, 0), '#ffc83d'), tint(new THREE.CylinderGeometry(0.05, 0.05, A - R * 1.35, 6).translate(0, -(A - R * 1.35) / 2, 0), '#5b4636')], seeThrough(shine)), hang = new THREE.Group();
      this.stand(hang, b.s, 0, t.pivot); hang.add(m); g.add(hang); this.jobs.push(() => { m.rotation.set(-b.a, m.rotation.y, 0); if (b.rung > 0) m.rotation.y += 0.03 * b.rung; });   // (left is -z here)
    }
  }

  // ---------- poles going round ----------
  sweeper(t, g) {
    const post = this.mesh([...stripy(0.42, 2.6, 6), ball(0.62, 0, 2.95, 0, '#ffc83d'), tint(new THREE.CylinderGeometry(0.62, 0.7, 0.4, 18).translate(0, t.high, 0), '#3a3f55'), tint(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 14).translate(0, -0.6, 0), RED)]); this.stand(post, t.at, 0); g.add(post);
    // (Each arm lies along the slope: from the post, out to over the snow where its end is.)
    const L = t.len, arm = geo([...stripy(0.15, L - 0.3, 9), ball(0.3, 0, L - 0.2, 0, '#ffc83d', 12)]), arms = this.many(arm, seeThrough(plain({ roughness: 0.4 })), t.arms); g.add(arms); const hub = this.T.at(t.at, 0), a = new THREE.Vector3(hub.x, hub.z + t.high, -hub.y), b = new THREE.Vector3(), d = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    this.jobs.push(() => { for (let i = 0; i < t.arms; i++) { const u = t.a + (i * 6.2832) / t.arms, p = this.T.at(t.at + L * Math.cos(u), L * Math.sin(u)); d.copy(b.set(p.x, p.z + t.high, -p.y)).sub(a).normalize(); arms.setMatrixAt(i, this.mx.compose(a, this.q.setFromUnitVectors(this.up, d), one)); } arms.instanceMatrix.needsUpdate = true; });
  }

  // ---------- banks of snow, narrowing ----------
  // Either side of the way from one place to another, as far out as chute.half says: sheer inside, sloping off behind.
  banks(chute, end = 2.5) {
    const pos = [], idx = [], rand = rng(`banks ${chute.from}`), R = this.L.run, st = this.lite ? 2 : 1.2, n = Math.ceil((chute.to - chute.from) / st), H = chute.high, S = Math.sin;
    for (const side of [-1, 1]) { const o = pos.length / 3; let lump = 0;
      for (let j = 0; j <= n; j++) {
        const s = chute.from + ((chute.to - chute.from) * j) / n, u = Math.min(1, (s - chute.from) / 16, (chute.to - s) / end + 0.2), k = Math.sqrt(Math.max(0.0004, u)) * H * (1 + 0.05 * S(s * 0.7 + side) + 0.035 * S(s * 1.9)); lump += (rand() - 0.5) * 0.16; lump *= 0.7; const half = chute.half(s) + 0.05;
        const foot = this.T.at(s, side * half).z;
        for (const [out, up] of [[lump * 0.3, -0.5], [lump + 0.05, 0.3], [0.1 - lump, 0.62], [0.08 + lump * 0.5, 0.93], [0.4, 1], [1.5, 1.02 + lump * 0.1], [3, 0.72], [5.4, -0.4]]) { const [x, y] = R.at(s, side * (half + Math.max(0, out))), z = out > 1.4 ? this.L.terrainHeight(x, y) : foot; pos.push(x, z + (up < 0 ? up : up * k), -y); }
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < 7; i++) { const a = o + j * 8 + i, b = a + 8; if (side > 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); }
      for (const e of [o, o + n * 8]) for (let i = 1; i < 7; i++) idx.push(e, e + i, e + i + 1);   // (shut at both ends)
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals(); const mat = this.snow; mat.side = THREE.DoubleSide; const m = this.mesh(G, mat); m.name = 'banks'; return m;
  }

  // ---------- three walls ----------
  doors(t, g) {
    g.add(this.banks(t.chute));
    // The fins between the lanes, each a wedge of snow with a pole at its prow.
    for (const f of t.fins) {
      const pos = [], idx = [], n = 12; for (let j = 0; j <= n; j++) { const s = f.from - 0.6 + ((f.to - f.from + 1) * j) / n, k = Math.min(1, j / 4), hw = 0.06 + 0.3 * k, h = f.high * (0.45 + 0.55 * k) * (1 + 0.04 * Math.sin(s * 2.1)), z = this.T.at(s, f.w).z; for (const [a, up] of [[-1.25, -0.4], [-1, 0.5], [-0.75, 0.95], [0, 1.04], [0.75, 0.95], [1, 0.5], [1.25, -0.4]]) { const [x, y] = this.L.run.at(s, f.w - a * hw); pos.push(x, z + (up < 0 ? up : up * h), -y); } }
      for (let j = 0; j < n; j++) for (let i = 0; i < 6; i++) { const a = j * 7 + i, b = a + 7; idx.push(a, b, a + 1, a + 1, b, b + 1); } for (const e of [0, n * 7]) for (let i = 1; i < 6; i++) idx.push(e, e + i, e + i + 1);
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals(); g.add(this.mesh(G, this.snow)); const p = this.mesh([...stripy(0.1, 3.3, 8, '#ff7a1a', '#f4f4f4')]); this.stand(p, f.from - 0.35, f.w, -0.3); g.add(p);
    }
    // The walls themselves: all three alike, whatever's inside. And the ice, which isn't there to be seen till somebody's found it.
    const { walls, how } = slabs(3); walls.material.side = THREE.DoubleSide; g.add(walls); const ice = this.many(new THREE.BoxGeometry(1, 1, 1, 6, 9, 2), seeThrough(glacierMaterial({ at: positionGeometry })), 3), P = ice.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); P.setXYZ(i, x * (1 + 0.16 * Math.sin(y * 13 + z * 9)), y + 0.5, z); } ice.geometry.computeVertexNormals(); ice.material.roughness = 0.2; g.add(ice);
    // (Cracks, out from where he hit it.)
    const rand = rng('star'), star = []; for (let i = 0; i < 13; i++) { let a = (i / 13) * 6.283 + rand() * 0.3, y = 0, z = 0; for (let k = 0; k < 4; k++) { const l = 0.5 + rand() * 0.7, y1 = y + Math.sin(a) * l, z1 = z + Math.cos(a) * l, w = 0.05 * (1 - k * 0.2), nz = -Math.sin(a) * w, ny = Math.cos(a) * w; star.push(0, y - ny, z - nz, 0, y + ny, z + nz, 0, y1, z1); y = y1; z = z1; a += (rand() - 0.5) * 1.1; } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(star, 3)); G.computeVertexNormals(); const cracks = this.many(G, new THREE.MeshStandardNodeMaterial({ color: '#f2fbff', roughness: 0.5, side: THREE.DoubleSide }), 3); cracks.castShadow = false; g.add(cracks);
    const set = (m, i, s, w, z, yaw, x, y, zz) => { const [px, py] = this.L.run.at(s, w); m.setMatrixAt(i, this.mx.compose(this.v.set(px, z, -py), this.q.setFromAxisAngle(this.up, yaw), this.sc.set(x, y, zz))); m.instanceMatrix.needsUpdate = true; };
    this.jobs.push(() => {
      const cracking = t.list.some((d) => d.state === 'bare'); if (!t.changed && !cracking) return; const h = this.L.run.headingAt(t.wall), snow = t.changed; t.changed = false;
      t.list.forEach((d, i) => {
        // (A slab's face is its z: turned to look back up the run. Three seeds: no two of them quite the same, and it says nothing.)
        if (snow) { const k = d.state === 'up' ? 1 : 0; set(walls, i, d.s, d.w, d.z - 0.7, h - Math.PI / 2, t.wide * 0.995 * k, (t.high + 0.7) * k, 1.15 * k); how.array.set([t.high, 0.21 + i * 0.31, 0, 0], i * 4); how.needsUpdate = true; }
        const b = d.state === 'bare' ? 1 : 0, shiver = b * 0.03 * Math.max(0, d.t - 1.3) * Math.sin(d.t * 70); set(ice, i, d.s + shiver, d.w, d.z - 0.7, h, 0.9 * b, (t.high + 0.4) * b, t.wide * 0.97 * b);
        const big = b * Math.min(1.5, 0.35 + d.t * 0.62); set(cracks, i, d.s - 0.56 + shiver, d.w + (d.hit?.w ?? 0), d.z + (d.hit?.h ?? 1), h, 1, big, big);
      });
    });
  }

  // ---------- jaws ----------
  jaws(t, g) {
    const WIDE = 8, high = t.high + 2.6, rows = 8;
    const block = (side) => {
      // (Its face is teeth, up and down it, and the other's fit between them.)
      const G = new THREE.BoxGeometry(t.deep, high, WIDE, 3, rows * 2, 5), P = G.attributes.position; G.translate(0, high / 2 - 2.6, -side * WIDE / 2);
      for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const row = Math.round(((y + 2.6) / high) * rows * 2), face = Math.abs(z) < 0.01; if (face) z = -side * ((row % 2 === (side > 0 ? 0 : 1) ? 0.75 : -0.02)); else { x *= 1 + 0.09 * Math.sin(z * 1.7 + y); y += (row === rows * 2 ? 0.35 * Math.sin(z * 1.3 + x) + 0.06 * Math.abs(z) : 0); } P.setXYZ(i, x, y, z); }
      const flat = G.toNonIndexed(); flat.computeVertexNormals(); return flat;
    }, mats = seeThrough(glacierMaterial({ at: positionGeometry.mul(1.3) })), L = block(1), R = block(-1);
    for (const j of t.list) { const holder = this.stand(new THREE.Group(), j.s, 0), l = this.mesh(L, mats), r = this.mesh(R, mats); for (const m of [l, r]) { m.position.set(0, 0, 0); m.frustumCulled = false; } holder.add(l, r); g.add(holder); this.jobs.push(() => { l.position.z = -j.gap; r.position.z = j.gap; }); }
    // (Black and yellow either side, where they come out of.)
    for (const j of t.list) for (const w of [-7.2, 7.2]) for (const d of [-1, 1]) { const p = this.mesh(stripy(0.09, 1.9, 6, '#ffc83d', '#2b2a38')); this.stand(p, j.s + d * (t.deep / 2 + 0.7), w, -0.2); g.add(p); }
  }

  // ---------- snow cannons ----------
  guns(t, g) {
    for (const u of t.list) {
      const drum = new THREE.CylinderGeometry(0.95, 0.8, 1.7, 22, 1, true).rotateX(Math.PI / 2), grille = new THREE.CylinderGeometry(0.9, 0.9, 0.05, 22).rotateX(Math.PI / 2).translate(0, 0, -0.35), ring = new THREE.TorusGeometry(0.97, 0.1, 8, 24).translate(0, 0, 0.86), nozzles = Array.from({ length: 10 }, (_, i) => tint(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 6).rotateX(Math.PI / 2).translate(0.97 * Math.cos(i * 0.6283), 0.97 * Math.sin(i * 0.6283), 1), '#e8edf5'));
      const head = this.mesh([tint(drum, '#ffb400'), tint(grille, '#23283a'), tint(ring, '#2f6fe0'), ...nozzles, tint(new THREE.CylinderGeometry(0.5, 0.75, 0.6, 18).rotateX(Math.PI / 2).translate(0, 0, -1.05), '#2f6fe0')], (this.metal ??= plain({ roughness: 0.4, side: THREE.DoubleSide }))), fan = this.mesh([0, 1, 2, 3].map((i) => tint(new THREE.BoxGeometry(0.22, 1.7, 0.05).rotateZ((i * Math.PI) / 4), '#c9d2e2')));
      const leg = this.mesh([tint(new THREE.CylinderGeometry(0.14, 0.2, 2.4, 10).translate(0, 0.2, 0), '#3a3f55'), tint(new THREE.BoxGeometry(1.8, 0.16, 1.8).translate(0, -0.1, 0), '#3a3f55'), tint(new THREE.TorusGeometry(0.55, 0.08, 6, 14, Math.PI).rotateZ(Math.PI).translate(0, 1.9, 0), '#3a3f55')]);
      const all = this.stand(new THREE.Group(), u.s, u.side * 11.2, 0.1), top = new THREE.Group(); top.position.y = 2.1; top.rotation.set(u.side > 0 ? 0.16 : -0.16, u.side > 0 ? 0 : Math.PI, 0); if (u.side < 0) top.rotation.set(0.16, Math.PI, 0, 'YXZ'); top.add(head, fan); all.add(leg, top); g.add(all); this.L.addObstacle({ x: u.x, y: u.y, z: u.z, r: 0.9, h: 3, trunk: 0.6, pole: true });
      let owed = 0; this.jobs.push((dt, camera) => {
        fan.rotation.z += dt * (4 + 26 * u.k); if (u.k < 0.05) return; const far = Math.hypot(u.x - camera.position.x, -u.y - camera.position.z); if (far > 110) return; owed += dt * u.k * (this.lite ? 9 : 17);
        const [ax, ay] = this.T.way(u.s, 0, -u.side); while (owed > 1) { owed--; const v = 15 + Math.random() * 7, r = () => (Math.random() - 0.5) * 3; this.powder?.puff(u.x + ax * 1.6, u.y + ay * 1.6, u.z + 2.1, ax * v + r(), ay * v + r(), -0.2 + Math.random() * 0.8, 1 + Math.random() * 0.9, 0.75 + Math.random() * 0.4); for (let i = 0; i < 4; i++) this.puffs?.spawn(u.x + ax * 1.5, u.z + 2 + r() * 0.2, -(u.y + ay * 1.5), ax * v * 1.3 + r(), r() * 0.6, -ay * v * 1.3 + r(), 0.9, 0.05 + Math.random() * 0.09, 0.7, 1.2, 1.5); }
      });
    }
  }

  // ---------- the giant ----------
  giant(t, g) {
    g.add(this.banks(t.chute, 0.5)); const N = this.lite ? 40 : 72, tilt = this.pitch(t.at), RAD = 9.3, BORE = GIANT.BELLY + 0.25, LONG = Math.sqrt(RAD * RAD - BORE * BORE), prof = [], AXIS = 2.1;
    // The bottom of him: a ball with a hole through it, like a bead, the hole lying along the slope.
    for (let i = 0; i <= 10; i++) prof.push(new THREE.Vector2(BORE * (1 + 0.02 * Math.sin(i * 2)), -LONG + (2 * LONG * i) / 10)); const a0 = Math.acos(LONG / RAD); for (let i = 1; i < 22; i++) { const a = a0 + ((Math.PI - 2 * a0) * i) / 22; prof.push(new THREE.Vector2(RAD * Math.sin(a), RAD * Math.cos(a))); } prof.push(prof[0].clone());
    const bead = new THREE.LatheGeometry(prof, N).rotateZ(-Math.PI / 2).rotateZ(tilt).translate(0, AXIS, 0), mat = packed({ glow: 0.13 }); mat.side = THREE.DoubleSide;
    const body = this.stand(new THREE.Group(), t.at, 0), low = this.mesh(bead, mat), mid = this.mesh(new THREE.SphereGeometry(5.3, 40, 28).translate(0, 13.6, 0), mat); body.add(low, mid);
    const bits = []; for (const [y, a] of [[11.7, -0.37], [13.6, 0], [15.4, 0.35]]) bits.push(ball(0.5, -5.25 * Math.cos(a), y, 0, COAL, 12)); bits.push(...twig(0, 14.4, 4.7, 1, 7), ...twig(0, 14.4, -4.7, -1, 7), tint(new THREE.TorusGeometry(2.6, 0.62, 10, 30).rotateX(Math.PI / 2).translate(0, 17.3, 0), RED), ...[0, 1, 2, 3, 4, 5].map((i) => { const a = 0.72 - i * 0.2; return tint(new THREE.BoxGeometry(0.4, 1.12, 1.6).rotateZ(-a).translate(-5.4 * Math.cos(a), 13.6 + 5.4 * Math.sin(a), 0).rotateY(0.4), i % 2 ? CREAM : RED); })); body.add(this.mesh(bits)); g.add(body);
    // His head: it keeps its grain, and its face, as it comes after him.
    const own = packed({ glow: 0.1, at: positionGeometry.mul(1.6), sieve: false }), head = new THREE.Group(), skull = new THREE.SphereGeometry(1, 40, 28), P = skull.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.018 * Math.sin(x * 7 + y * 3) * Math.sin(z * 6) + 0.012 * Math.sin(y * 13 + z * 4); P.setXYZ(i, x * k, y * k, z * k); } skull.computeVertexNormals();
    head.add(this.mesh(skull, own), this.mesh(face(1, 0))); for (const m of head.children) m.frustumCulled = false; g.add(head);
    const hat = this.many(geo(topper(1, COAL, RED)), this.paint, 1), h = { mesh: hat, i: 0, state: 'on', size: t.r0 * 0.86 }; g.add(hat); this.hats.push(h);
    this.jobs.push(() => {
      if (!t.changed) return; t.changed = false; const q = t.head, R = this.L.run, [x, y] = R.at(q.s, q.w), yaw = R.headingAt(q.s), k = q.state === 'gone' ? 0.0001 : q.r; head.position.set(x, q.z, -y); head.scale.setScalar(k); head.quaternion.setFromEuler(this.e.set(q.side, yaw, -q.turn));
      if (q.state === 'on' || q.state === 'tip') { this.sit(h, x + 0.9 * q.turn * q.r * Math.cos(yaw), y + 0.9 * q.turn * q.r * Math.sin(yaw), q.z + q.r * 0.9 * Math.cos(q.turn), yaw); h.a = -q.turn; h.b = 0.08 + q.side; this.hat(h); } else if (h.state === 'on') this.fling(h, 5);
    });
  }

  update(dt, camera) { for (const f of this.jobs) f(dt, camera); this.fly(dt); this.shards.update(); }
}
