// How the avalanche looks (what it does: avalanche.js).
//
// A powder cloud, built like a real one: at its foot small lobes burst out of the snow, swell as they roll, and get overrun by
// the next. Each is a thing with a weight and a spin (snow/clumps.js, soft): it rolls down the ground there is, turned by it, and
// they jostle, sink into and climb over each other: how high they heap up, and how they tumble, comes of that. All they're told
// is to keep up. Drawn, each is a ball, pushed about in the vertex shader into a cauliflower, lit by the sun, soft round its
// edge; sorted by hand, far to near, every frame. The hard lumps in and ahead of them are avalanche.js's own. A mist runs ahead. When it reaches Chuck's eyes there's nothing but white (veil).
import * as THREE from 'three/webgpu';
import { instancedBufferAttribute, vec3, uv, mix, smoothstep, length, mx_noise_float, cameraPosition, positionWorld } from 'three/tsl';
import { puffballs, inst, U } from './snow/cloud.js';
import { clodGeometry } from './snowcoat.js';
import { packed } from './snow/lipslook.js';
import { Clumps, facing } from './snow/clumps.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const DEEP = 30, WIDE = 66;     // how far back it's drawn from its front, and how far across (m)

export class AvalancheLook {
  constructor(L, slide, scene, { lite, puffs }) {
    Object.assign(this, { L, slide, puffs }); const N = this.N = lite ? 120 : 210; this.group = new THREE.Group(); this.t = 0;
    // ---------- the cloud ----------
    const ball = puffballs(N, lite, { rolling: true }), m = this.cloud = ball.mesh; this.P = ball.P; this.I = ball.I; this.Q = ball.Q; m.name = 'avalanche';
    this.balls = new Clumps({ floor: (x, y) => L.terrainHeight(x, y), push: (b, dt) => this.heave(b, dt), max: N, big: 99 });
    this.lobes = Array.from({ length: N }, (_, i) => this.balls.add({ x: 0, y: 0, z: 0, r: 1, soft: 1, u: (i + Math.random()) / N, age: Math.random(), rate: 0.2 + Math.random() * 0.14, big: Math.random(), new: true, d: 0, a: 0, k: 1, at: {} }));
    this.order = this.lobes.slice();
    // ---------- the mist ahead of it ----------
    const M = this.M = lite ? 50 : 90, mp = this.mp = inst(M, 4), ma = this.ma = inst(M, 2), a = instancedBufferAttribute(ma), mist = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
    mist.positionNode = instancedBufferAttribute(mp).xyz; mist.scaleNode = instancedBufferAttribute(mp).w;
    const c = uv().sub(0.5), wisp = mx_noise_float(vec3(uv().mul(3.2), a.y.mul(40)));
    mist.colorNode = mix(vec3(0.97, 0.98, 1.0), vec3(0.05, 0.075, 0.2), U('uNight')); mist.opacityNode = smoothstep(0.5, 0.05, length(c).add(wisp.mul(0.13))).mul(a.x).mul(smoothstep(1, 9, cameraPosition.distance(positionWorld)));
    const sp = this.mist = new THREE.Sprite(mist); sp.count = M; sp.frustumCulled = false; sp.renderOrder = 5;
    this.wisps = Array.from({ length: M }, (_, i) => ({ u: (i + Math.random()) / M, age: Math.random(), rate: 0.7 + Math.random() * 0.7, seed: Math.random() }));
    // ---------- blocks ----------
    const bm = this.blocks = new THREE.InstancedMesh(clodGeometry(1, [1, 0.86, 1.06], 3.3, lite ? 9 : 12), packed({ glow: 0.08, sieve: false }), slide.lumps.max);
    bm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bm.castShadow = true; bm.frustumCulled = false; bm.name = 'avalanche lumps'; bm.count = 0;
    slide.lumps.onBreak = (b, sp) => this.spray(b, 26, 1.1); slide.lumps.onLand = (b, sp) => { if (b.r > 0.6 && sp > 5) this.spray(b, Math.min(16, 4 + sp), 0.7); };
    this.mx = new THREE.Matrix4(); this.qt = new THREE.Quaternion(); this.pv = new THREE.Vector3(); this.sv = new THREE.Vector3();
    this.group.add(m, sp, bm); scene.add(this.group);
    this.line = Array.from({ length: 67 }, () => ({ s: 0, w: 0, l: 0 })); this.veil = document.createElement('div'); this.veil.id = 'veil'; document.body.prepend(this.veil); this.shown = -1;
  }

  // Its front, as a line from one side to the other, measured along: it runs down the tongues' edges as well as across.
  trace() {
    const A = this.slide, Q = this.line, n = Q.length - 1, c = this.L.run.centre(A.s);
    for (let i = 0; i <= n; i++) { const o = Q[i]; o.w = c - WIDE + (2 * WIDE * i) / n; o.s = A.at(o.w); o.l = i ? Q[i - 1].l + Math.hypot(o.w - Q[i - 1].w, o.s - Q[i - 1].s) : 0; }
    this.long = Q[n].l;
  }
  // The point u (0 to 1) of the way along it, and back from it by b metres.
  on(u, b, out) {
    const Q = this.line, l = u * this.long; let i = 1, j = Q.length - 1; while (i < j) { const k = (i + j) >> 1; if (Q[k].l < l) i = k + 1; else j = k; }
    const o = Q[i - 1], p = Q[i], k = clamp((l - o.l) / Math.max(1e-3, p.l - o.l), 0, 1), dw = p.w - o.w, ds = p.s - o.s, q = Math.hypot(dw, ds) || 1;
    const s = o.s + ds * k - (dw / q) * b, w = o.w + dw * k + (ds / q) * b, [x, y] = this.L.run.at(s, w); out.x = x; out.z = -y; out.g = this.L.terrainHeight(x, y); out.s = s; return out;
  }

  // Snow thrown up where a lump lands, or breaks. (Only where he can see it.)
  spray(b, n, k) { const c = this.cam; if (c && Math.hypot(b.x - c.x, -b.y - c.z) < 70) this.puffs?.burst(b.x, -b.y, b.z - b.r * 0.6, Math.round(n), k); }
  // What keeps a lobe with the rest: it's hurried along towards its place, farther back in the cloud the older it is.
  heave(b, dt) {
    const A = this.slide, o = b.at, k = Math.min(1, dt * 2.6), lim = 12, dx = clamp((o.x - b.x) * 1.3, -lim, lim), dy = clamp((-o.z - b.y) * 1.3, -lim, lim), v = A.poured ? 0 : A.v, h = this.dir;
    b.vx += (h.x * v + dx - b.vx) * k; b.vy += (h.y * v + dy - b.vy) * k; if (b.vz > 7) b.vz += (7 - b.vz) * k;
    // (Not out past the front of it, whatever's pushing from behind: that's how far it has got.)
    const f = this.L.run.frame(b.x, b.y), past = f.s + b.r * 0.7 - 3 - A.at(f.w); if (past > 0) { const j = past * Math.min(1, dt * 5); b.x -= h.x * j; b.y -= h.y * j; }
  }

  update(dt, camera, night) {
    const A = this.slide; this.group.visible = A.on;
    if (!A.on) { this.setVeil(0); for (const b of this.lobes) b.new = true; return; }
    this.t += dt; this.trace();
    const grow = smooth(0, 1.6, A.t), fade = 1 - smooth(5, 13, A.poured), cam = camera.position, moving = clamp(A.v / 20, 0.25, 1.2) * (A.poured ? Math.max(0.25, 1 - A.poured * 0.2) : 1);
    this.cam = cam; const h = this.L.run.headingAt(A.s); this.dir = { x: Math.cos(h), y: Math.sin(h) };
    for (const b of this.lobes) {
      b.age += b.rate * moving * dt; if (b.age >= 1) { b.age -= 1; b.u = Math.random(); b.seed = Math.random() * 97; b.big = Math.random(); b.new = true; }
      const k = b.age, r = (1.6 + (5 + 4.4 * b.big) * smooth(0, 0.5, k)) * (0.35 + 0.65 * grow) * (0.4 + 0.6 * fade); this.on(b.u, -1.5 + DEEP * k ** 1.25, b.at);
      b.r = r; if (b.new || Math.hypot(b.at.x - b.x, b.at.z + b.y) > 45) { b.new = false; b.x = b.at.x; b.y = -b.at.z; b.z = b.at.g + r * 0.5 + 6 * smooth(0.1, 0.7, k) * grow; b.vx = this.dir.x * A.v; b.vy = this.dir.y * A.v; b.vz = 0; b.w[0] = b.w[1] = b.w[2] = 0; }
    }
    if (dt > 0) this.balls.update(dt);
    for (const b of this.lobes) { const k = b.age; b.k = 0.86 + 0.1 * b.big; b.a = smooth(0, 0.06, k) * (1 - smooth(0.84, 1, k)) * fade; b.d = (b.x - cam.x) ** 2 + (b.z - cam.y) ** 2 + (-b.y - cam.z) ** 2; }
    this.order.sort((a, b) => b.d - a.d);
    const P = this.P.array, I = this.I.array, Q = this.Q.array; this.order.forEach((b, i) => { P[i * 4] = b.x; P[i * 4 + 1] = b.z; P[i * 4 + 2] = -b.y; P[i * 4 + 3] = b.r; facing(b, this.qt).toArray(Q, i * 4); I[i * 4] = b.seed / 97; I[i * 4 + 1] = b.age; I[i * 4 + 2] = b.a; I[i * 4 + 3] = b.k; });
    const mp = this.mp.array, ma = this.ma.array, o = this.tmp ??= {};
    this.wisps.forEach((q, i) => {
      q.age += q.rate * dt; if (q.age >= 1) { q.age -= 1; q.u = Math.random(); q.seed = Math.random(); }
      const k = q.age; this.on(q.u, 4 - (A.poured ? 26 : 13) * k, o); mp[i * 4] = o.x; mp[i * 4 + 1] = o.g + 1.2 + 3.5 * k + (A.poured && o.s > A.stop ? 12 * (1 - k) : 0); mp[i * 4 + 2] = o.z; mp[i * 4 + 3] = (4 + 9 * k) * (0.4 + 0.6 * grow); ma[i * 2] = 0.24 * smooth(0, 0.2, k) * (1 - smooth(0.35, 1, k)) * fade; ma[i * 2 + 1] = q.seed;
    });
    for (const a of [this.P, this.I, this.Q, this.mp, this.ma]) a.needsUpdate = true;
    // The lumps, as they've rolled. (They come up out of the cloud, small to begin with.)
    const B = A.lumps.list; this.blocks.count = B.length; this.blocks.visible = B.length > 0;
    B.forEach((b, i) => { this.pv.set(b.x, b.z, -b.y); this.blocks.setMatrixAt(i, this.mx.compose(this.pv, facing(b, this.qt), this.sv.setScalar(b.r * smooth(-0.05, 0.4, b.t) * smooth(0.6, 3, this.pv.distanceTo(cam) - b.r)))); });
    this.blocks.instanceMatrix.needsUpdate = true;
    // Snow over the camera.
    const f = this.L.run.frame(cam.x, -cam.z), into = A.at(f.w) - f.s, high = cam.y - this.L.terrainHeight(cam.x, -cam.z);
    this.setVeil(smooth(1, 9, into) * (1 - smooth(14, 22, high)) * fade * 0.96, night);
  }
  setVeil(v, night) { v = Math.round(v * 50) / 50; if (v === this.shown && night === this.dark) return; this.shown = v; this.dark = night; this.veil.style.opacity = v; this.veil.style.background = night ? '#26366f' : '#eaf1fb'; }
}
