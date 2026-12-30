// How breaking snow looks (what it does: lips.js, slide.js): the lips and bridges, whole and falling; the blocks they break into;
// the moving snow itself, for the snow cover to rise and churn by (SlideMap); and the powder that flies up off it.
import * as THREE from 'three/webgpu';
import { uniform, vec2, vec3, float, vec4, textureLevel, mix, smoothstep, mx_noise_float, positionWorld, normalWorldGeometry, cameraViewMatrix, normalize, bool, clamp as clampN, interleavedGradientNoise, screenCoordinate } from 'three/tsl';
import { Powder, U } from './cloud.js';
import { Lips } from './lips.js';
import { facing } from './clumps.js';
import { chunkGeometry } from '../util3d.js';


// The moving snow round him, as a picture for the graphics card: how much higher the snow stands than it did (m), how deep what's
// moving is, and which way it's going. 128 m of it, a metre to a square, following him about.
export class SlideMap {
  constructor(slide) {
    const N = this.N = 128, t = this.tex = new THREE.DataTexture(new Uint16Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.slide = slide; this.at = uniform(new THREE.Vector2()); this.on = uniform(0); this.time = uniform(0); this.used = false;
  }
  update(dt, px, py) {
    const S = this.slide, N = this.N; this.time.value += dt;
    if (!S.touched.size) { if (this.used) { this.tex.image.data.fill(0); this.tex.needsUpdate = true; this.used = false; this.on.value = 0; } return; }
    const i0 = Math.round(px - S.x0) - N / 2, j0 = Math.round(py - S.y0) - N / 2, still = !S.live.length;
    if (still && this.still && this.used && i0 === this.i0 && j0 === this.j0) return;   // (just as it was: nothing's moved, nor has he)
    this.still = still; this.i0 = i0; this.j0 = j0;
    this.used = true; this.on.value = 1; const d = this.tex.image.data, H = THREE.DataUtils.toHalfFloat; this.at.value.set(S.x0 + i0, S.y0 + j0);
    for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q += 4) {
      const a = i0 + i, b = j0 + j; if (a < 0 || b < 0 || a >= S.nx || b >= S.ny) { d[q] = d[q + 1] = d[q + 2] = d[q + 3] = 0; continue; }
      const k = b * S.nx + a, h = S.h[k], up = S.X[k] + h; if (!up && !h) { d[q] = d[q + 1] = d[q + 2] = d[q + 3] = 0; continue; }
      d[q] = H(up); d[q + 1] = H(h); d[q + 2] = H(S.u[k]); d[q + 3] = H(S.v[k]);
    }
    this.tex.needsUpdate = true;
  }
  // In a shader: at three.js (x, z), as above. (soft: rounded between the squares, not straight from one to the next.)
  read(xz, soft = false) {
    const N = this.N, p = vec2(xz.x.sub(this.at.x), xz.y.negate().sub(this.at.y)), edge = p.sub(N / 2).abs(), fade = float(1).sub(smoothstep(54, 62, edge.x.max(edge.y))).mul(this.on), T = (q) => textureLevel(this.tex, q.div(N), 0);
    if (!soft) return T(p).mul(fade);
    const st = p.sub(0.5), i = st.floor(), f = st.sub(i), f2 = f.mul(f), f3 = f2.mul(f), w0 = float(1).sub(f).pow(3).div(6), w1 = f3.mul(3).sub(f2.mul(6)).add(4).div(6), w3 = f3.div(6), g0 = w0.add(w1), g1 = float(1).sub(g0), h0 = i.sub(0.5).add(w1.div(g0)), h1 = i.add(1.5).add(w3.div(g1));
    return T(h0).mul(g0.x).add(T(vec2(h1.x, h0.y)).mul(g1.x)).mul(g0.y).add(T(vec2(h0.x, h1.y)).mul(g0.x).add(T(h1).mul(g1.x)).mul(g1.y)).mul(fade);
  }
}

// Nothing broken off hides Chuck: what's between him and the camera is seen through, in a fine sieve.
const EYE = uniform(new THREE.Vector3()), HIM = uniform(new THREE.Vector3());
export function seeThrough(m) {
  const d = HIM.sub(EYE), q = positionWorld.sub(EYE), t = q.dot(d).div(d.dot(d).max(0.01)), off = q.sub(d.mul(clampN(t, 0, 1))).length();
  const solid = smoothstep(0.9, 2.1, off).max(smoothstep(0.86, 0.97, t));
  m.maskNode = solid.greaterThan(interleavedGradientNoise(screenCoordinate.xy).mul(0.96).add(0.02)); m.maskShadowNode = bool(true); return m;
}

// Wind-packed snow, seen from any side: white on top, blue underneath, where the light comes through it.
// (at: where each bit of it is, for its grain to keep to, if it's something that moves.)
export function packed({ glow = 0.16, sieve = true, at = positionWorld } = {}) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 }), p = at, up = smoothstep(-0.5, 0.75, normalWorldGeometry.y), a = mx_noise_float(p.mul(1.4)), b = mx_noise_float(p.mul(vec3(4.2, 7, 4.2)).add(5));
  m.colorNode = mix(vec3(0.6, 0.75, 0.93), vec3(0.96, 0.975, 1), up).mul(a.mul(0.06).add(b.mul(0.05)).add(0.97));
  m.normalNode = cameraViewMatrix.mul(vec4(normalize(normalWorldGeometry.add(vec3(a.add(b), b.mul(0.5), mx_noise_float(p.mul(2.3).add(11)).add(b.negate())).mul(0.16))), 0)).xyz;
  m.emissiveNode = vec3(0.24, 0.5, 0.95).mul(up.oneMinus()).mul(glow).mul(mix(float(1), float(0.12), U('uNight')));
  return sieve ? seeThrough(m) : m;
}

// Nothing broken off hides Chuck: where the camera is, and where he is, this frame.
export function mind(camera, me) { EYE.value.copy(camera.position); if (me) HIM.value.copy(me); HIM.value.y += 0.6; }

// The blocks it all breaks into (clumps.js).
export class Blocks {
  constructor(clumps, lite, mat = packed({ glow: 0.06 })) {
    let seed = 7; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    this.clumps = clumps; const m = this.mesh = new THREE.InstancedMesh(chunkGeometry(rand, { fine: lite ? 4 : 7 }), mat, clumps.max); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 1; m.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0));
    this.mx = new THREE.Matrix4(); this.qt = new THREE.Quaternion(); this.w = new THREE.Vector3(); this.sc = new THREE.Vector3();
  }
  update() {
    const B = this.clumps.list; this.mesh.count = B.length;
    // (A piece of a slab to begin with; the rounder, the farther it's rolled.)
    B.forEach((b, i) => { const k = Math.exp(-b.run / 30); this.mesh.setMatrixAt(i, this.mx.compose(this.w.set(b.x, b.z, -b.y), facing(b, this.qt), this.sc.set(b.r * (1 + 0.12 * k), b.r * (1 - 0.38 * k * ((b.seed * 0.37) % 1)), b.r * (1 + k * (0.4 * ((b.seed * 0.61) % 1) - 0.2))))); });
    if (B.length) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class LipsLook {
  constructor(L, lips, slide, scene, { lite }) {
    Object.assign(this, { L, lips, slide, lite }); const g = this.group = new THREE.Group(); this.night = 0;
    // ---------- the slabs ----------
    // Each a slice of the same shape: along its top from behind its root to its curling tip, and back underneath. (Its ends are closed: broken, they show.)
    const S = lips.slabs, PTS = this.PTS = 12, V = PTS * 4, pos = this.pos = new Float32Array(S.length * V * 3), nor = this.nor = new Float32Array(S.length * V * 3), idx = [];
    S.forEach((q, s) => { const o = s * V; for (let i = 0; i < PTS; i++) { const j = (i + 1) % PTS; idx.push(o + i, o + j, o + PTS + i, o + j, o + PTS + j, o + PTS + i); } for (let i = 1; i < PTS - 1; i++) idx.push(o + 2 * PTS, o + 2 * PTS + i + 1, o + 2 * PTS + i, o + 3 * PTS, o + 3 * PTS + i, o + 3 * PTS + i + 1); });
    const G = this.geo = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage)); G.attributes.position.told = G.attributes.normal.told = true; G.setIndex(idx);
    const mat = packed(); mat.side = THREE.DoubleSide; const m = new THREE.Mesh(G, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = 'lips'; g.add(m); this.was = S.map(() => ''); this.shape();
    // ---------- the blocks ----------
    this.blocks = new Blocks(lips.clumps, lite); g.add(this.blocks.mesh);
    // ---------- the powder ----------
    this.map = new SlideMap(slide); this.powder = new Powder(L, lite ? 80 : 150, lite); g.add(this.powder.mesh);
    scene.add(g);
  }
  profile(q, o) {   // [metres out, up] round one end of it
    if (q.row.kind === 'bridge') { const h = o / 2, t = q.thick; return [[-h, -0.35], [-h * 0.9, -0.05], [-h * 0.5, 0], [0, 0], [h * 0.5, 0], [h * 0.9, -0.05], [h, -0.35], [h * 0.8, -t * 0.7], [h * 0.4, -t], [0, -t * 0.9], [-h * 0.4, -t], [-h * 0.8, -t * 0.7]]; }
    const t = q.thick, r = (a) => Lips.rise({ ...q, out: o }, a);
    return [[-1.2, -0.12], [-0.4, 0.03], [o * 0.3, r(o * 0.3)], [o * 0.6, r(o * 0.6)], [o * 0.82, r(o * 0.82)], [o * 0.96, r(o * 0.96)], [o, r(o) - 0.12], [o * 0.93, r(o) - 0.34 - t * 0.08], [o * 0.7, -t * 0.42], [o * 0.4, -t * 0.72], [0.1, -t * 1.05], [-1.2, -t * 1.3]];
  }
  shape() {
    const { pos, nor, PTS } = this, V = PTS * 4; let any = false;
    this.lips.slabs.forEach((q, s) => {
      const key = q.state === 'up' ? `u${q.sag.toFixed(3)}` : q.state === 'gone' ? 'g' : `${q.t}`; if (key === this.was[s]) return; this.was[s] = key; any = true;
      const o = s * V * 3; if (q.state === 'gone') { pos.fill(0, o, o + V * 3); for (let i = 0; i < V; i++) { pos[o + i * 3] = q.x; pos[o + i * 3 + 1] = q.z - 3; pos[o + i * 3 + 2] = -q.y; } return; }
      const lean = q.state === 'up' ? q.sag : q.lean + 0.1, c = Math.cos(lean), n = Math.sin(lean), along = [(q.b.x - q.a.x) / q.wide, (q.b.y - q.a.y) / q.wide], mid = q.back ? 0 : q.out / 2;
      [q.a, q.b].forEach((e, end) => {
        const P = this.profile(q, e.o);
        for (let i = 0; i < PTS; i++) {
          let [a, z] = P[i]; const [a0, z0] = P[(i + PTS - 1) % PTS], [a1, z1] = P[(i + 1) % PTS]; let na = -(z1 - z0), nz = a1 - a0; const l = Math.hypot(na, nz) || 1; na /= l; nz /= l;
          let ox, oy, oz;
          if (q.p) { const u = a - mid, w = z + q.thick * 0.4, A = u * c + w * n, Z = -u * n + w * c, side = (end ? 0.5 : -0.5) * q.wide; ox = q.p.x + q.dx * A + along[0] * side; oy = q.p.y + q.dy * A + along[1] * side; oz = q.p.z + Z; }
          else { const A = a * c + z * n, Z = -a * n + z * c; ox = e.x + q.dx * A; oy = e.y + q.dy * A; oz = e.z + Z; }
          const N = [q.dx * (na * c + nz * n), -na * n + nz * c, -q.dy * (na * c + nz * n)];
          for (const [row, nn] of [[end, N], [2 + end, [along[0] * (end ? 1 : -1), 0, -along[1] * (end ? 1 : -1)]]]) { const k = o + (row * PTS + i) * 3; pos[k] = ox; pos[k + 1] = oz; pos[k + 2] = -oy; nor[k] = nn[0]; nor[k + 1] = nn[1]; nor[k + 2] = nn[2]; }
        }
      });
    });
    if (any) this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
  puff(...a) { this.powder.puff(...a); }
  burst(x, y, z, k) { this.powder.burst(x, y, z, k); }

  update(dt, camera, me = null) {   // (me: his place, three.js coordinates)
    mind(camera, me);
    if (this.lips.changed) { this.lips.changed = false; this.shape(); }
    this.blocks.update();
    // Off the fast snow, powder boils up: the faster, the more.
    const F = this.slide.fast; this.owed = Math.min(6, (this.owed ?? 0) + dt * Math.min(this.lite ? 16 : 28, F.length * 0.3));
    while (this.owed >= 1 && F.length) { this.owed--; const k = F[Math.floor(Math.random() * F.length)], S = this.slide, [x, y] = S.where(k), u = S.u[k], v = S.v[k], s = Math.hypot(u, v), q = this.L.terrainHeight(x, y) + S.X[k] + S.h[k]; if (Math.random() * 14 < s) this.puff(x + Math.random() - 0.5, y + Math.random() - 0.5, q + 0.4, u * 0.85, v * 0.85, null, 0.7 + Math.min(2, s * 0.08 + S.h[k] * 0.9) * (0.5 + 0.7 * Math.random()), 1.1 + Math.random() * 1.3); }
    this.powder.update(dt, camera);
  }
}
