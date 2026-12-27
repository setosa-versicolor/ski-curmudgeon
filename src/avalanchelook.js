// How the avalanche looks (what it does: avalanche.js).
//
// A powder cloud, built like a real one: at its foot small lobes burst out of the snow, swell, get overrun by the next and
// roll back up over themselves. Each lobe is a ball, pushed about in the vertex shader into a cauliflower, lit by the sun,
// soft round its edge. They're sorted by hand, far to near, every frame. In front of them blocks of snow bounce along, and
// a mist runs ahead. When it reaches Chuck's eyes there's nothing but white (veil).
import * as THREE from 'three/webgpu';
import { instancedBufferAttribute, vec3, uv, mix, smoothstep, length, mx_noise_float, cameraPosition, positionWorld } from 'three/tsl';
import { puffballs, inst, U } from './snow/cloud.js';
import { clodGeometry } from './snowcoat.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const DEEP = 30, WIDE = 66;     // how far back it's drawn from its front, and how far across (m)

export class AvalancheLook {
  constructor(L, slide, scene, { lite, puffs }) {
    Object.assign(this, { L, slide, puffs }); const N = this.N = lite ? 120 : 210; this.group = new THREE.Group(); this.t = 0;
    // ---------- the cloud ----------
    const ball = puffballs(N, lite), m = this.cloud = ball.mesh; this.P = ball.P; this.I = ball.I; m.name = 'avalanche';
    this.lobes = Array.from({ length: N }, (_, i) => ({ u: (i + Math.random()) / N, age: Math.random(), rate: 0.32 + Math.random() * 0.22, seed: Math.random(), big: Math.random(), d: 0, x: 0, y: 0, z: 0, r: 0, a: 0, k: 1 }));
    this.order = this.lobes.slice();
    // ---------- the mist ahead of it ----------
    const M = this.M = lite ? 50 : 90, mp = this.mp = inst(M, 4), ma = this.ma = inst(M, 2), a = instancedBufferAttribute(ma), mist = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
    mist.positionNode = instancedBufferAttribute(mp).xyz; mist.scaleNode = instancedBufferAttribute(mp).w;
    const c = uv().sub(0.5), wisp = mx_noise_float(vec3(uv().mul(3.2), a.y.mul(40)));
    mist.colorNode = mix(vec3(0.97, 0.98, 1.0), vec3(0.05, 0.075, 0.2), U('uNight')); mist.opacityNode = smoothstep(0.5, 0.05, length(c).add(wisp.mul(0.13))).mul(a.x).mul(smoothstep(1, 9, cameraPosition.distance(positionWorld)));
    const sp = this.mist = new THREE.Sprite(mist); sp.count = M; sp.frustumCulled = false; sp.renderOrder = 5;
    this.wisps = Array.from({ length: M }, (_, i) => ({ u: (i + Math.random()) / M, age: Math.random(), rate: 0.7 + Math.random() * 0.7, seed: Math.random() }));
    // ---------- blocks ----------
    const B = this.B = lite ? 36 : 64, bm = this.blocks = new THREE.InstancedMesh(clodGeometry(1, [1, 0.8, 1.1], 3.3, 8), new THREE.MeshStandardNodeMaterial({ color: '#eef4ff', roughness: 0.95 }), B);
    bm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bm.castShadow = !lite; bm.frustumCulled = false; bm.name = 'avalanche blocks';
    this.stones = Array.from({ length: B }, (_, i) => ({ u: (i + Math.random()) / B, r: 0.25 + 1.1 * Math.random() ** 2.5, t: Math.random() * 9, hop: 0.6 + Math.random() * 0.7, off: Math.random() * 5 - 1.5, spin: 3 + Math.random() * 6, rest: null }));
    this.mx = new THREE.Matrix4(); this.qt = new THREE.Quaternion(); this.eu = new THREE.Euler(); this.pv = new THREE.Vector3(); this.sv = new THREE.Vector3();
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

  update(dt, camera, night) {
    const A = this.slide; this.group.visible = A.on;
    if (!A.on) { this.setVeil(0); for (const b of this.stones) b.rest = null; return; }
    this.t += dt; this.trace();
    const grow = smooth(0, 1.6, A.t), fade = 1 - smooth(5, 13, A.poured), cam = camera.position, moving = clamp(A.v / 20, 0.25, 1.2) * (A.poured ? Math.max(0.25, 1 - A.poured * 0.2) : 1);
    for (const b of this.lobes) {
      b.age += b.rate * moving * dt; if (b.age >= 1) { b.age -= 1; b.u = Math.random(); b.seed = Math.random(); b.big = Math.random(); }
      const k = b.age, back = -1.5 + DEEP * k ** 1.25; this.on(b.u, back, b);
      const r = (1.6 + (5.5 + 5 * b.big) * smooth(0, 0.55, k)) * (0.35 + 0.65 * grow) * (0.4 + 0.6 * fade);
      b.r = r; b.k = 0.8 + 0.15 * b.big; b.y = b.g + r * 0.35 + (1 + 9.5 * smooth(0.05, 0.75, k)) * grow * (0.3 + 0.7 * fade);
      b.a = smooth(0, 0.06, k) * (1 - smooth(0.82, 1, k)) * fade; b.d = (b.x - cam.x) ** 2 + (b.y - cam.y) ** 2 + (b.z - cam.z) ** 2;
    }
    this.order.sort((a, b) => b.d - a.d);
    const P = this.P.array, I = this.I.array; this.order.forEach((b, i) => { P[i * 4] = b.x; P[i * 4 + 1] = b.y; P[i * 4 + 2] = b.z; P[i * 4 + 3] = b.r; I[i * 4] = b.seed; I[i * 4 + 1] = b.age; I[i * 4 + 2] = b.a; I[i * 4 + 3] = b.k; });
    const mp = this.mp.array, ma = this.ma.array, o = this.tmp ??= {};
    this.wisps.forEach((q, i) => {
      q.age += q.rate * dt; if (q.age >= 1) { q.age -= 1; q.u = Math.random(); q.seed = Math.random(); }
      const k = q.age; this.on(q.u, 4 - (A.poured ? 26 : 13) * k, o); mp[i * 4] = o.x; mp[i * 4 + 1] = o.g + 1.2 + 3.5 * k + (A.poured && o.s > A.stop ? 12 * (1 - k) : 0); mp[i * 4 + 2] = o.z; mp[i * 4 + 3] = (4 + 9 * k) * (0.4 + 0.6 * grow); ma[i * 2] = 0.24 * smooth(0, 0.2, k) * (1 - smooth(0.35, 1, k)) * fade; ma[i * 2 + 1] = q.seed;
    });
    for (const a of [this.P, this.I, this.mp, this.ma]) a.needsUpdate = true;
    // Blocks, bounding along at its foot; at the end they pile up along the lip, and some go over.
    this.stones.forEach((b, i) => {
      b.t += dt * moving * 2; const h = Math.abs(Math.sin(b.t * b.hop)); this.on(b.u, b.off - 2.5, o); let y = o.g + b.r * 0.6 + h * 2.4 * b.hop * moving;
      if (A.poured > 0.6 + b.u * 2) { b.rest ??= { ...o, y: o.g + b.r * 0.35 }; o.x = b.rest.x; o.z = b.rest.z; y = b.rest.y; } else { b.rest = null; b.a = b.t * b.spin * 0.3; }
      this.qt.setFromEuler(this.eu.set(b.a ?? 0, i, (b.a ?? 0) * 0.6)); this.blocks.setMatrixAt(i, this.mx.compose(this.pv.set(o.x, y, o.z), this.qt, this.sv.setScalar(b.r * grow * smooth(2, 8, Math.hypot(o.x - cam.x, y - cam.y, o.z - cam.z)))));
    });
    this.blocks.instanceMatrix.needsUpdate = true;
    // Snow over the camera.
    const f = this.L.run.frame(cam.x, -cam.z), into = A.at(f.w) - f.s, high = cam.y - this.L.terrainHeight(cam.x, -cam.z);
    this.setVeil(smooth(1, 9, into) * (1 - smooth(14, 22, high)) * fade * 0.96, night);
  }
  setVeil(v, night) { v = Math.round(v * 50) / 50; if (v === this.shown && night === this.dark) return; this.shown = v; this.dark = night; this.veil.style.opacity = v; this.veil.style.background = night ? '#26366f' : '#eaf1fb'; }
}
