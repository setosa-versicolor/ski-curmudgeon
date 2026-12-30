// How Tumbledown's walls and trees look (what they do: topple.js): walls of snow cut straight down, a winter's storms showing in
// layers, cracking across the foot before they go; and dead trees, grey and bare, a band of orange paint round each.
import * as THREE from 'three/webgpu';
import { vec3, float, vec4, mix, smoothstep, mx_noise_float, positionGeometry, normalWorldGeometry, cameraViewMatrix, normalize, instancedBufferAttribute, varying } from 'three/tsl';
import { Blocks, mind, seeThrough } from './snow/lipslook.js';
import { Powder, inst, U } from './snow/cloud.js';
import { geo, tint, rng } from './util3d.js';

// A slab: a metre each way, its foot at y = 0; its face hacked a little rough, its top drifted over.
function slabGeometry() {
  const g = new THREE.BoxGeometry(1, 1, 1, 5, 14, 3), P = g.attributes.position, S = Math.sin; g.translate(0, 0.5, 0);
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const n = S(x * 9 + y * 23) * S(z * 7 + y * 11 + 1), e = S(x * 17 + 2) * S(y * 31 + z * 5);
    z *= 1 + 0.12 * n + 0.06 * e + 0.16 * (1 - y); if (y > 0.99) { y += 0.035 * (1 - 4 * z * z * 0.6) + 0.022 * S(x * 8 + 1); z *= 1.16; } else y += 0.012 * n;
    x *= 1 + 0.015 * e; P.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g;
}
// A dead tree, a metre long and a metre thick, its foot at y = 0 (scaled to size): its trunk, the stubs of its branches, and
// where it's giving way. And the stump it leaves.
function snag(rand) {
  const p = [], bark = '#7d756c', wood = '#e2c79a', trunk = new THREE.CylinderGeometry(0.34, 1, 1, 9, 12); trunk.translate(0, 0.5, 0);
  { const P = trunk.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 + 0.12 * Math.sin(a * 3 + y * 9) + 0.07 * Math.sin(a * 5 - y * 21); P.setXYZ(i, P.getX(i) * k + 0.25 * Math.sin(y * 5), y, P.getZ(i) * k + 0.2 * Math.sin(y * 7 + 1)); } trunk.computeVertexNormals(); }
  p.push(tint(trunk, bark));
  const band = new THREE.CylinderGeometry(1.0, 1.04, 0.022, 9, 1, true); band.translate(0.12, 0.15, 0.2); p.push(tint(band, '#ff6a13')); const two = band.clone(); two.translate(0, 0.04, 0); p.push(tint(two, '#ff6a13'));
  // (Its branches: broken off short low down, long and crooked higher up. As long as they'd be on a tree 16 m tall and half a metre thick.)
  const limb = (y, a, long, thick, tilt, x0 = 0, z0 = 0, dark = false) => { const b = new THREE.CylinderGeometry(thick * 0.35, thick, long, 5, 2); b.translate(0, long / 2, 0); { const P = b.attributes.position; for (let k = 0; k < P.count; k++) if (Math.abs(P.getY(k) - long / 2) < 1e-3) P.setZ(k, P.getZ(k) + long * 0.09); } b.rotateZ(-tilt); b.rotateY(a); b.scale(1, 1 / 32, 1); b.translate(x0 + 0.25 * Math.sin(y * 5), y, z0 + 0.2 * Math.sin(y * 7 + 1)); p.push(tint(b, dark ? '#5f5750' : bark)); };
  for (let i = 0; i < 24; i++) {
    const u = (i + rand() * 0.8) / 24, y = 0.2 + 0.77 * u, a = i * 2.4 + rand(), long = u < 0.25 ? 1 + 1.4 * rand() : (6.6 - 4.4 * u) * (0.55 + 0.6 * rand()), tilt = 0.95 + rand() * 0.45, ax = Math.cos(a), az = -Math.sin(a); limb(y, a, long, 0.36 - 0.18 * u, tilt, 0, 0, i % 3 === 0);
    if (long > 2.4) { const m = long * 0.55, S = Math.sin(tilt); limb(y + (m * Math.cos(tilt)) / 32, a + 0.8 - 1.6 * (i % 2), long * 0.45, 0.15, tilt + 0.2, ax * m * S, az * m * S);
      const c = new THREE.SphereGeometry(1, 6, 4); c.scale(long * 0.24, 0.0075, 0.3); c.rotateY(a); c.translate(ax * m * S * 0.9 + 0.25 * Math.sin(y * 5), y + (m * 0.9 * Math.cos(tilt)) / 32 + 0.008, az * m * S * 0.9 + 0.2 * Math.sin(y * 7 + 1)); p.push(tint(c, '#f4f8ff')); }
  }
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283, c = new THREE.ConeGeometry(0.3, 0.05, 4); c.translate(Math.cos(a) * 0.62, 0.0 + 0.008 * (i % 3), Math.sin(a) * 0.62); c.rotateX(0); p.push(tint(c, wood)); }
  return geo(p);
}
function stump() {
  const p = [], s = new THREE.CylinderGeometry(1, 1.35, 1, 9); s.translate(0, -0.5, 0); p.push(tint(s, '#6d655d'));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, c = new THREE.ConeGeometry(0.28, 0.5 + 0.3 * (i % 3), 4); c.translate(Math.cos(a) * 0.66, 0.15, Math.sin(a) * 0.66); p.push(tint(c, '#e2c79a')); }
  return geo(p);
}

// So many walls of it. how: each one's height, a seed, and how cracked it is. (The Rigmarole's three are the same: trapslook.js.)
export function slabs(N) {
  const how = inst(N, 4), H = instancedBufferAttribute(how), mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 }), o = positionGeometry.mul(vec3(3.4, 1, 1.2)), up = o.y.mul(H.x), at = vec3(o.x, up, o.z).add(vec3(H.y.mul(31), 0, H.y.mul(17)));   // (how: height, a seed, how cracked)
  const P = varying(at), crack = varying(H.z), n = varying(normalWorldGeometry);
  const wavy = P.y.add(mx_noise_float(P.mul(vec3(0.5, 0.25, 0.5))).mul(0.35)), storm = mx_noise_float(vec3(wavy.mul(1.9), H.y.mul(5), 3)), thin = mx_noise_float(vec3(wavy.mul(6.5), 9, H.y.mul(3))), fine = mx_noise_float(P.mul(vec3(3, 5, 3)));
  const line = smoothstep(0.1, 0.42, thin), low = smoothstep(4.5, 0, P.y), top = smoothstep(0.45, 0.8, n.y);
  // (The crack: a jagged line low across it, opening; and finer ones up from it.)
  const jag = P.y.sub(1.25).add(mx_noise_float(vec3(P.x.mul(1.6), P.z, 7)).mul(0.9)).add(mx_noise_float(vec3(P.x.mul(6), P.z, 1)).mul(0.22)), split = smoothstep(crack.mul(0.13), crack.mul(0.13).sub(0.05), jag.abs()).mul(smoothstep(0.02, 0.1, crack));
  const side = P.x.add(mx_noise_float(vec3(P.y.mul(1.2), 5, P.z)).mul(1.3)), rise = smoothstep(crack.mul(0.05), 0, side.abs()).mul(smoothstep(crack.mul(6), crack.mul(2), P.y)).mul(smoothstep(0.3, 0.6, crack));
  const snow = mix(vec3(0.86, 0.915, 0.985), vec3(0.97, 0.985, 1), storm.mul(0.6).add(0.5).clamp(0, 1)), old = mix(snow, vec3(0.6, 0.76, 0.93), low.mul(0.6)), face = mix(old, vec3(0.55, 0.69, 0.86), line.mul(0.55)).mul(fine.mul(0.07).add(1));
  const gap = split.max(rise).clamp(0, 1); mat.colorNode = mix(mix(face, vec3(0.97, 0.985, 1), top), vec3(0.09, 0.2, 0.36), gap);
  mat.normalNode = cameraViewMatrix.mul(vec4(normalize(n.add(vec3(fine, storm.mul(0.8).add(thin.mul(0.7)), fine.negate()).mul(0.17))), 0)).xyz;
  mat.emissiveNode = vec3(0.24, 0.5, 0.95).mul(low.mul(0.14).add(line.mul(0.03))).mul(top.oneMinus()).mul(mix(float(1), float(0.12), U('uNight')));
  const walls = new THREE.InstancedMesh(slabGeometry(), seeThrough(mat), N); walls.name = 'walls'; walls.castShadow = walls.receiveShadow = true; walls.frustumCulled = false; walls.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return { walls, how };
}

export class FallsLook {
  constructor(L, falls, scene, { lite }) {
    Object.assign(this, { L, falls, lite }); const g = this.group = new THREE.Group(), N = Math.max(1, falls.slabs.length), M = Math.max(1, falls.trees.length); g.name = 'falls';
    // ---------- the walls ----------
    const { walls, how } = slabs(N); this.walls = walls; this.how = how; g.add(walls);
    // ---------- the trees ----------
    const r = rng('snags'), wood = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9 });
    const trees = this.trees = new THREE.InstancedMesh(snag(r), seeThrough(wood), M); trees.name = 'snags'; trees.castShadow = trees.receiveShadow = true; trees.frustumCulled = false; trees.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(trees);
    const stumps = new THREE.InstancedMesh(stump(), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9 }), M); stumps.castShadow = stumps.receiveShadow = true; g.add(stumps); this.mx = new THREE.Matrix4(); this.X = new THREE.Vector3(); this.Y = new THREE.Vector3(); this.Z = new THREE.Vector3();
    falls.trees.forEach((q, i) => stumps.setMatrixAt(i, this.mx.makeScale(q.r, 0.75, q.r).setPosition(q.x, q.z, -q.y))); if (!falls.trees.length) stumps.visible = trees.visible = false; stumps.computeBoundingSphere();
    this.blocks = new Blocks(falls.clumps, lite); this.powder = new Powder(L, lite ? 72 : 150, lite); g.add(this.blocks.mesh, this.powder.mesh); this.was = []; falls.changed = true; this.place(); scene.add(g);
  }
  burst(x, y, z, k) { this.powder.burst(x, y, z, k); }
  // A tree down: snow flies up all along it.
  landed(q, sp) { const S = Math.sin(q.a), k = Math.min(1, sp / 10); for (let r = 3; r < q.len; r += this.lite ? 4 : 2.2) { const x = q.x + q.nx * r * S, y = q.y + q.ny * r * S; this.powder.burst(x, y, this.L.terrainHeight(x, y) - 0.2, 0.22 * k * (0.5 + r / q.len)); } }

  // Run into: it goes in bits, and splinters fly.
  split(q, x, y, z) { const S = Math.sin(q.a); for (let r = 2; r < q.len; r += 2.5) { const px = q.x + q.nx * r * S, py = q.y + q.ny * r * S; this.powder.burst(px, py, this.L.terrainHeight(px, py), 0.2); } this.powder.burst(x, y, z, 0.8); }

  // Each stood on its foot, leaning as far as it's gone.
  place() {
    const F = this.falls; if (!F.changed) return; F.changed = false; const { mx, X, Y, Z } = this, h = this.how.array; let any = false;
    const put = (mesh, i, q, w, l, d, sunk) => {
      const S = Math.sin(q.a), C = Math.cos(q.a); Y.set(q.nx * S, C, -q.ny * S); Z.set(q.nx * C, -S, -q.ny * C); X.crossVectors(Y, Z); if (q.turn > 0.5) { X.negate(); Z.negate(); }
      mx.makeBasis(X, Y, Z).scale(this.sc ??= new THREE.Vector3()).setPosition(q.x - Y.x * sunk, q.z - Y.y * sunk, -q.y - Y.z * sunk); mesh.setMatrixAt(i, mx); mesh.instanceMatrix.needsUpdate = true;
    };
    F.slabs.forEach((q, i) => { const key = `${q.state === 'gone'}${q.a.toFixed(4)}${q.crack.toFixed(2)}`; if (key === this.was[i]) return; this.was[i] = key; any = true; (this.sc ??= new THREE.Vector3()).set(...(q.state === 'gone' ? [0, 0, 0] : [q.wide, q.high + 0.7, q.thick])); put(this.walls, i, q, 0, 0, 0, 0.7); h[i * 4] = q.high; h[i * 4 + 1] = (q.i * 0.377) % 1; h[i * 4 + 2] = q.crack; });
    if (any) this.how.needsUpdate = true;
    F.trees.forEach((q, i) => { (this.sc ??= new THREE.Vector3()).set(...(q.state === 'gone' ? [0, 0, 0] : [q.r, q.len, q.r])); put(this.trees, i, q, 0, 0, 0, 0); });
  }
  update(dt, camera, me) {
    mind(camera, me); this.place(); this.blocks.update();
    // (Powder streaming off each wall as it comes over.)
    for (const q of this.falls.slabs) if (q.state === 'fall' && Math.random() < dt * (this.lite ? 5 : 11)) { const r = q.high * (0.5 + 0.5 * Math.random()), S = Math.sin(q.a), C = Math.cos(q.a), b = (Math.random() - 0.5) * q.wide; this.powder.puff(q.x + q.nx * r * S + q.tx * b, q.y + q.ny * r * S + q.ty * b, q.z + r * C, q.nx * q.w * r * 0.3, q.ny * q.w * r * 0.3, -0.5, 0.9 + Math.random() * 0.9, 1 + Math.random() * 0.8); }
    this.powder.update(dt, camera);
  }
}
