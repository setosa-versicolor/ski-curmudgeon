// A powder cloud's lobes: balls of snow in the air, each pushed about in the vertex shader into a cauliflower, lit by the sun,
// soft round its edge. Whoever uses it says where they all are, sorted far to near, every frame: P (x, y, z, how big), I (a seed,
// how far through its life, how solid, how squat).
import * as THREE from 'three/webgpu';
import { reference, instancedBufferAttribute, positionGeometry, normalize, cross, vec3, vec4, float, mix, smoothstep, dot, mx_noise_float, varying, cameraPosition, positionWorld, clamp as clampN } from 'three/tsl';
import { SNOW_UNIFORMS } from './look.js';

export const U = (n, t = 'float') => reference('value', t, SNOW_UNIFORMS[n]);
export const inst = (n, size) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);

// Snow seen through a lot of other snow: white where the sun gets to it, blue in its folds.
const lit = (n, fold) => {
  const sun = dot(n, U('uSunDir', 'vec3')).mul(0.5).add(0.5), up = n.y.mul(0.5).add(0.5), night = U('uNight');
  const shade = mix(vec3(0.3, 0.42, 0.64), vec3(0.012, 0.022, 0.075), night), light = mix(vec3(1.12, 1.1, 1.05), vec3(0.06, 0.09, 0.24), night);
  return mix(shade, light, clampN(sun.mul(0.75).add(up.mul(0.35)).sub(0.12).add(fold.mul(0.55)), 0, 1));
};

// (rolling: how each is turned too, Q (a quaternion, three.js): they're things that roll, and their lumps go round with them.)
const about = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), back = (q) => vec4(q.xyz.negate(), q.w);

export function puffballs(N, lite, { rolling = false } = {}) {
  const Q = rolling ? inst(N, 4) : null, P = inst(N, 4), I = inst(N, 4);   // where, how big; seed, how far through its life, how solid, how squat
  const p = instancedBufferAttribute(P), q = instancedBufferAttribute(I), dir = normalize(positionGeometry), g = new THREE.IcosahedronGeometry(1, lite ? 5 : 8);
  const qt = Q && instancedBufferAttribute(Q), own = Q ? about(back(qt), dir) : dir;   // (own: the direction on the ball itself)
  const roll = q.y.mul(Q ? 0.5 : 1.6), at = own.mul(1.5).add(vec3(q.x.mul(37), q.x.mul(11).sub(roll), q.x.mul(23)));
  const big = mx_noise_float(at), small = mx_noise_float(at.mul(2.6).add(9)), lump = big.mul(0.34).add(small.mul(0.17));
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true }), where = p.xyz.add(dir.mul(float(1).add(lump)).mul(p.w).mul(vec3(1, q.w, 1)));
  mat.positionNode = where;
  // (Which way it faces, from the lumps themselves: the noise again, a little way along.)
  const e = 0.16, d = (v) => mx_noise_float(at.add(v)).mul(0.34).add(mx_noise_float(at.add(v).mul(2.6).add(9)).mul(0.17)).sub(lump).div(e);
  const slope = vec3(d(vec3(e, 0, 0)), d(vec3(0, e, 0)), d(vec3(0, 0, e))), grad = Q ? about(qt, slope) : slope, n = varying(normalize(dir.sub(grad.mul(1.15)))), fold = varying(lump), solid = varying(q.z), dv = varying(dir), age = varying(q.y), seed = varying(q.x);
  const fv = (Q ? varying(own) : dv).mul(4.5).add(vec3(seed.mul(31), age.mul(Q ? -0.8 : -3), 0)), fine = mx_noise_float(fv).add(mx_noise_float(fv.mul(2.7).add(5)).mul(0.6));
  const N1 = normalize(n.add(vec3(fine.mul(0.5), fine.mul(0.35), fine.mul(-0.45))));
  mat.colorNode = lit(N1, fold.mul(1.5).add(fine.mul(0.32)));
  const facing = dot(normalize(cameraPosition.sub(positionWorld)), normalize(dv)).abs();
  mat.opacityNode = smoothstep(0.06, 0.5, facing.add(fine.mul(0.2))).mul(solid).mul(smoothstep(0.6, 5, cameraPosition.distance(positionWorld)));
  const mesh = new THREE.Mesh(g, mat); mesh.count = N; mesh.frustumCulled = false; mesh.renderOrder = 4;
  return { mesh, P, I, Q };
}

// Powder thrown up: so many lobes of it, each going its own way, growing and thinning out.
const smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
export class Powder {
  constructor(L, N, lite) { Object.assign(this, { L, N, lite, next: 0 }); this.ball = puffballs(N, lite); this.mesh = this.ball.mesh; this.puffs = Array.from({ length: N }, () => ({ live: false, d: 0 })); this.order = this.puffs.slice(); }
  // A lobe: where (course coordinates), going how (vz null: it keeps to the ground), how big it grows, for how long.
  puff(x, y, z, vx, vy, vz, r, life) { const b = this.puffs[this.next = (this.next + 1) % this.N]; Object.assign(b, { live: true, x, y, z, vx, vy, vz, r, life, t: 0, seed: Math.random(), flat: 0.75 + Math.random() * 0.2 }); }
  burst(x, y, z, k) { const n = Math.round((this.lite ? 3 : 6) * k + 2); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 2 + Math.random() * 5 * k; this.puff(x + Math.cos(a), y + Math.sin(a), z + 0.5, Math.cos(a) * v, Math.sin(a) * v, 1 + Math.random() * 3, 1.4 + 2.6 * k * Math.random(), 1.3 + Math.random() * 1.4); } }
  update(dt, camera) {
    let any = false; const cam = camera.position;
    for (const b of this.puffs) {
      if (!b.live) { b.d = 1e12; continue; } if ((b.t += dt) > b.life) { b.live = false; b.d = 1e12; continue; } any = true;
      const drag = Math.exp(-dt * 0.9); b.vx *= drag; b.vy *= drag; b.x += b.vx * dt; b.y += b.vy * dt; const k = b.t / b.life, g = this.L.terrainHeight(b.x, b.y);
      if (b.vz === null) b.z = Math.max(b.z + ((g + 0.3 + b.r * (0.35 + 0.8 * k)) - b.z) * Math.min(1, dt * 6), g); else { b.vz *= drag; b.z = Math.max(b.z + (b.vz - 0.6) * dt, g + 0.2); }
      b.d = (b.x - cam.x) ** 2 + (b.z - cam.y) ** 2 + (-b.y - cam.z) ** 2;
    }
    this.mesh.visible = any; if (!any) return;
    this.order.sort((a, b) => b.d - a.d); const P = this.ball.P.array, I = this.ball.I.array;
    this.order.forEach((b, i) => { const k = b.live ? b.t / b.life : 0, o = i * 4; P[o] = b.live ? b.x : 0; P[o + 1] = b.live ? b.z : -1e4; P[o + 2] = b.live ? -b.y : 0; P[o + 3] = b.live ? b.r * (0.4 + 0.75 * smooth(0, 0.6, k)) : 0.001; I[o] = b.seed ?? 0; I[o + 1] = k; I[o + 2] = b.live ? 0.92 * (0.12 + 0.88 * smooth(25, 200, b.d)) * smooth(0, 0.08, k) * (1 - smooth(0.45, 1, k)) : 0; I[o + 3] = b.flat ?? 1; });
    this.ball.P.needsUpdate = this.ball.I.needsUpdate = true;
  }
}
