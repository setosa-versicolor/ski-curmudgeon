// The tunnel under the glacier: its roof, the ice it's made of, and its icicles; and the seracs, towers of ice, that stand about on
// the glacier above it.
import * as THREE from 'three/webgpu';
import { vec3, float, vec4, mix, smoothstep, mx_noise_float, positionWorld, normalWorldGeometry, cameraViewMatrix, normalize, attribute, varying, cameraPosition, dot, reference } from 'three/tsl';
import { SNOW_UNIFORMS } from './snow/look.js';
import { iceShine } from './snow/ice.js';

const G = 16, V = (x, y, z) => new THREE.Vector3(x, z, -y);

// Glacier ice, old and deep: blue, bluer the thicker it is, with light coming down through it (aGlow), bands of dirt and bubbles, and
// scalloped by the wind that blows through. Snow lies on whatever of it faces up.
export function glacierMaterial({ glow = null } = {}) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.32, side: THREE.DoubleSide }), p = positionWorld, N = normalize(normalWorldGeometry), night = reference('value', 'float', SNOW_UNIFORMS.uNight);
  const broad = mx_noise_float(p.mul(0.16)), dents = mx_noise_float(p.mul(vec3(0.75, 1.2, 0.75))), fine = mx_noise_float(p.mul(3.1).add(7)), band = mx_noise_float(vec3(p.x.mul(0.05), p.y.mul(0.9).add(broad.mul(2.4)), p.z.mul(0.05))), snow = smoothstep(0.45, 0.75, N.y.add(fine.mul(0.12)));
  const split = mix(float(1), smoothstep(0, 0.12, mx_noise_float(p.mul(vec3(0.5, 0.09, 0.13)).add(vec3(dents.mul(0.2), fine.mul(0.04), 3))).abs()), smoothstep(0.05, 0.4, broad));   // (cracks, down through it)
  const light = glow ? varying(attribute(glow, 'float')) : float(0.35), milk = smoothstep(0.1, 0.5, band);
  const ice = mix(vec3(0.12, 0.29, 0.44), vec3(0.6, 0.77, 0.87), milk.mul(0.45).add(dents.mul(0.4)).add(fine.mul(0.22)).add(0.4).clamp(0, 1)).mul(split.mul(0.4).add(0.6));
  m.colorNode = mix(ice, vec3(0.95, 0.97, 1), snow);
  const n = normalize(N.add(vec3(dents, fine.mul(0.4), mx_noise_float(p.mul(0.75).add(19))).mul(0.42)).add(vec3(fine, 0, mx_noise_float(p.mul(3.1).add(31))).mul(0.1)));
  m.normalNode = cameraViewMatrix.mul(vec4(n, 0)).xyz;
  const rim = float(1).sub(dot(n, normalize(cameraPosition.sub(p))).abs()).pow(2.5);
  m.emissiveNode = vec3(0.05, 0.2, 0.34).mul(light.mul(smoothstep(-0.5, 0.6, broad.add(dents.mul(0.4))).mul(0.9).add(0.35))).add(vec3(0.1, 0.3, 0.45).mul(rim).mul(light.mul(0.5).add(0.12))).mul(mix(float(1), float(0.22), night)).add(iceShine(n, float(0.35)).sky.mul(0.25)).mul(snow.oneMinus());
  m.roughnessNode = mix(float(0.3), float(0.9), snow);
  return m;
}

export function cave(L, lite) {
  const C = L.ravine, T = C.roof, R = L.run, out = new THREE.Group(), st = lite ? 2.2 : 1.4, ns = Math.round((T.to - T.from) / st), nw = 26, pos = [], glow = [], idx = [];
  const at = (j, i) => { const s = T.from + 0.01 + ((T.to - T.from - 0.02) * j) / ns, a = (i / nw) * 2 - 1, w = R.centre(s) + a * 1.45 * (C.half(s) + 5), [x, y] = R.at(s, w); return { s, x, y, a, under: L.roofAt(x, y), top: L.landHeight(x, y) + 0.3 + 1.6 * (1 - a * a) }; };
  // Its underside, then the glacier's top, then the faces at either end, between the two.
  const put = (x, y, z, g) => { pos.push(x, z, -y); glow.push(g); return pos.length / 3 - 1; }, bright = (s) => 0.28 + 1.1 * Math.exp(-(s - T.from) / 11) + 1.3 * Math.exp(-(T.to - s) / 12) + [0.33, 0.62].reduce((b, k) => b + 1.2 * Math.exp(-(((s - T.from - (T.to - T.from) * k) / 5) ** 2)), 0);
  const quads = (rows, cols, f, down = false) => { const id = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) id.push(f(j, i)); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = j * (cols + 1) + i, t = [q, q + cols + 1, q + 1, q + 1, q + cols + 1, q + cols + 2]; if (down) t.reverse(); idx.push(...t.map((k) => id[k])); } };
  quads(ns, nw, (j, i) => { const o = at(j, i); return put(o.x, o.y, o.under, bright(o.s)); }, true);
  // (Its top goes on over the rims either side, or the sun would shine in under its edges: the mountain itself throws no shade.)
  quads(ns, nw + 8, (j, i) => {
    if (i >= 4 && i <= nw + 4) { const o = at(j, i - 4); return put(o.x, o.y, Math.max(o.top, o.under + 1), 0.4); }
    const o = at(j, i < 4 ? 0 : nw), h = R.headingAt(o.s), far = (i < 4 ? i - 4 : i - nw - 4) * 7, x = o.x - Math.sin(h) * far, y = o.y + Math.cos(h) * far; return put(x, y, L.landHeight(x, y) + 0.32, 0.4);
  });
  for (const j of [0, ns]) quads(7, nw, (k, i) => { const o = at(j, i), u = k / 7, h = R.headingAt(o.s), lean = (j ? 1 : -1) * (1.3 * Math.sin(u * 3.1) + 0.8 * Math.sin(i * 1.7 + u * 5) * Math.sin(u * Math.PI)); return put(o.x + Math.cos(h) * lean, o.y + Math.sin(h) * lean, o.under + (Math.max(o.top, o.under + 1) - o.under) * u, 0.3 + 0.7 * (1 - u) ** 2); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, glacierMaterial({ glow: 'aGlow' })); m.castShadow = m.receiveShadow = true; m.name = 'tunnel'; out.add(m);
  return out;
}

// Towers of ice, split off the glacier where it bends: [s, across, how big]. Hit one, and it's as hard as rock.
export function seracs(L, rand) {
  const R = L.run, C = L.ravine, shapes = Array.from({ length: 4 }, () => {
    const g = new THREE.BoxGeometry(1, 1, 1, 5, 8, 5).toNonIndexed(), P = g.attributes.position, a = rand() * 9, b = rand() * 9, tip = 0.45 + rand() * 0.35;
    for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i) + 0.5, z = P.getZ(i); const k = 1 - (1 - tip) * Math.max(0, y) ** 1.4; x = x * k + 0.13 * y + 0.07 * Math.sin(y * 9 + a + z * 4); z = z * k + 0.07 * Math.sin(y * 7 + b + x * 5); y += (y > 0.9 ? 0.22 * x + 0.12 * Math.sin(z * 9 + a) : 0); P.setXYZ(i, x, y, z); }
    g.computeVertexNormals(); return g;
  }), out = new THREE.Group(), lists = shapes.map(() => []);
  C.seracs.forEach(([s, across, big], i) => {
    const [x, y] = R.at(s, R.centre(s) + across), z = L.terrainHeight(x, y), tall = big * (1.6 + rand() * 0.9), wide = big * (0.8 + rand() * 0.35);
    lists[i % 4].push(new THREE.Matrix4().compose(V(x, y, z - 0.5), new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.16, rand() * 6.283, (rand() - 0.5) * 0.16)), new THREE.Vector3(wide, tall + 0.5, wide)));
    L.addObstacle({ x, y, z, r: wide * 0.58, h: tall, trunk: wide * 0.5, rock: true, ice: true });
  });
  const mat = glacierMaterial(); shapes.forEach((g, k) => { if (!lists[k].length) return; const m = new THREE.InstancedMesh(g, mat, lists[k].length); lists[k].forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = m.receiveShadow = true; m.name = 'seracs'; out.add(m); });
  return out;
}

// Icicles hanging from the roof. As he comes up on them some work loose, tremble a moment, and drop.
export class Icicles {
  constructor(L, rand) {
    const C = L.ravine, T = C.roof, R = L.run; this.L = L; this.list = [];
    for (let s = T.from + 6; s < T.to - 2; s += 1.15) for (let n = 0; n < 2; n++) {
      const across = (rand() * 2 - 1) * (C.half(s) + 1.5), [x, y] = R.at(s + rand(), R.centre(s) + across), z = L.roofAt(x, y); if (z === null) continue;
      const floor = L.terrainHeight(x, y), loose = Math.abs(across) < C.half(s) && rand() < 0.3, long = loose ? 1.6 + rand() * 1.3 : 0.5 + rand() ** 2 * 2.8; if (z - long < floor + 3.2) continue;
      this.list.push({ s, x, y, top: z + 0.25, floor, long, r: 0.09 + long * 0.075, turn: rand() * 6.3, loose, early: 0.75 + rand() * 0.5 });
    }
    this.reset();
  }
  reset() { for (const i of this.list) Object.assign(i, { t: 0, z: i.top, v: 0, state: 'up' }); this.changed = true; }
  update(dt, me) {
    for (const i of this.list) {
      if (!i.loose || i.state === 'gone') continue; const d = Math.hypot(i.x - me.x, i.y - me.y);
      if (i.state === 'up') { if (d < 6 + me.v * 1.25 * i.early && me.z < i.top) { i.state = 'shaking'; i.t = 0; } continue; }
      this.changed = true; i.t += dt;
      if (i.state === 'shaking') { if (i.t > 0.4) { i.state = 'falling'; this.onFall?.(i, d); } continue; }
      i.v += G * dt; i.z -= i.v * dt; const tip = i.z - i.long;
      if (d < i.r + 0.42 && tip < me.z + 1.7 && i.z > me.z + 0.3) { i.state = 'gone'; this.onHit?.(i); this.onSmash?.(i, d); } else if (tip < i.floor) { i.state = 'gone'; this.onSmash?.(i, d); }
    }
  }
}
export class IciclesLook {
  constructor(ice, scene) {
    this.ice = ice; const g = new THREE.CylinderGeometry(1, 0.06, 1, 9, 7).translate(0, -0.5, 0), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = (1 + 0.16 * Math.sin(y * 19)) * (0.35 + 0.65 * Math.max(0, 1 + y) ** 1.4); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } g.computeVertexNormals();
    const m = this.mesh = new THREE.InstancedMesh(g, glacierMaterial(), ice.list.length); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = true; m.name = 'icicles'; scene.add(m); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.update();
  }
  update() {
    if (!this.ice.changed) return; this.ice.changed = false;
    this.ice.list.forEach((i, n) => { const w = i.state === 'shaking' ? 0.05 * Math.sin(i.t * 70) : 0, k = i.state === 'gone' ? 0 : 1; this.mesh.setMatrixAt(n, this.m.compose(this.p.set(i.x, i.z, -i.y), this.q.setFromEuler(this.e.set(w, i.turn, w * 0.7)), this.s.set(i.r * k, i.long * k, i.r * k))); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
