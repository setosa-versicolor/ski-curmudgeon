// Particles: falling flakes, spindrift, puffs of kicked-up snow and Chuck's breath. WebGPU can't
// size points, so the point clouds become instanced camera-facing sprites. Each is found in the
// scene by its material's uniforms, and reads those same uniform objects, which the game updates.
import * as THREE from 'three/webgpu';
import {
  reference, instancedBufferAttribute, vec3, vec4, float, uv, sin, cos, pow, mod, fract, step, smoothstep, abs, max, min, length, mix, positionView, cameraViewMatrix, varying,
} from 'three/tsl';
import { SNOW_LIGHT } from './snow/look.js';

const R = (U, name, type = 'float') => reference('value', type, U[name]);
// A flake's colour, in whatever light there is where it is (where: world), if this course says.
export const lit = (colour, where) => (SNOW_LIGHT.at ? colour.mul(varying(SNOW_LIGHT.at(where))) : colour);
const instAttr = (a) => { const ia = new THREE.InstancedBufferAttribute(a.array, a.itemSize); ia.setUsage(THREE.DynamicDrawUsage); return ia; };

function sprite(mat, count) {
  const sp = new THREE.Sprite(mat);
  sp.count = count; sp.frustumCulled = false;
  return sp;
}

// ---------- falling snow (and the soft near flakes, and ground spindrift) ----------
function flakes(pts) {
  const U = pts.material.uniforms, defs = pts.material.defines ?? {};
  const DRIFT = 'DRIFT' in defs, NEAR = 'NEAR' in defs;
  const seed = instancedBufferAttribute(instAttr(pts.geometry.attributes.aSeed));
  const uTime = R(U, 'uTime'), uGust = R(U, 'uGust'), uGround = R(U, 'uGround'), uFall = R(U, 'uFall');
  const uCam = R(U, 'uCam', 'vec3'), uWind = R(U, 'uWind', 'vec3'), uBox = R(U, 'uBox', 'vec3');
  const ph = seed.x.mul(61).add(seed.z.mul(17));
  let wp, size, alpha, soft = float(NEAR ? 1 : 0);
  if (DRIFT) {
    const px = seed.x.mul(uBox.x).add(uWind.x.mul(seed.w.mul(0.4).add(1.25))).add(sin(uTime.mul(3.1).add(ph)).mul(0.5));
    const pz = seed.z.mul(uBox.z).add(uWind.z.mul(seed.w.mul(0.4).add(1.25))).add(cos(uTime.mul(2.7).add(ph.mul(1.3))).mul(0.5));
    const py = pow(seed.y, 2.2).mul(uBox.y).mul(uGust.add(0.5)).add(abs(sin(uTime.mul(seed.w.mul(3).add(2)).add(ph))).mul(0.25));
    const rx = mod(px.sub(uCam.x).add(uBox.x.mul(0.5)), uBox.x).sub(uBox.x.mul(0.5));
    const rz = mod(pz.sub(uCam.z).add(uBox.z.mul(0.5)), uBox.z).sub(uBox.z.mul(0.5));
    wp = vec3(uCam.x.add(rx), uGround.add(py), uCam.z.add(rz));
    size = seed.y.mul(0.07).add(0.05);
    const edge = float(1).sub(smoothstep(0.3, 0.5, max(abs(rx).div(uBox.x), abs(rz).div(uBox.z))));
    alpha = edge.mul(smoothstep(0.45, 0.85, uGust)).mul(0.6);
  } else {
    let p = seed.xyz.mul(uBox);
    const fall = seed.w.mul(0.9).add(0.6);
    p = p.add(vec3(
      uWind.x.mul(seed.w.mul(0.25).add(0.75)).add(sin(uTime.mul(seed.w.add(0.8)).add(ph)).mul(0.7)).add(sin(uTime.mul(2.3).add(ph.mul(1.7))).mul(0.5).mul(uGust)),
      uTime.mul(fall).negate().add(sin(uTime.mul(1.1).add(ph)).mul(0.3)),
      uWind.z.mul(seed.w.mul(0.25).add(0.75)).add(cos(uTime.mul(seed.y.add(0.6)).add(ph)).mul(0.7)).add(cos(uTime.mul(2.9).add(ph)).mul(0.5).mul(uGust)),
    ));
    const rel = mod(p.sub(uCam).add(uBox.mul(0.5)), uBox).sub(uBox.mul(0.5));
    wp = uCam.add(rel);
    const edge = float(1).sub(smoothstep(0.38, 0.5, max(abs(rel.x).div(uBox.x), max(abs(rel.y).div(uBox.y), abs(rel.z).div(uBox.z)))));
    const k = fract(seed.x.mul(13.7).add(seed.w.mul(3.1)));
    size = NEAR ? seed.y.mul(0.22).add(0.14) : seed.y.mul(0.035).add(0.025).add(pow(k, 6).mul(0.07));
    const shown = step(fract(seed.z.mul(7.31).add(seed.y.mul(2.7))), NEAR ? min(uFall, 0.5) : uFall);   // (never a face full of the near ones)
    alpha = edge.mul(NEAR ? 0.16 : 0.9).mul(shown);
  }
  const vA = varying(alpha), vS = varying(soft);
  const depth = cameraViewMatrix.mul(vec4(wp, 1)).z.negate();
  const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  mat.positionNode = wp;
  mat.scaleNode = size.mul(DRIFT || NEAR ? 1 : 1.6);   // tiny flakes need a pixel or two to read
  const d = length(uv().sub(0.5));
  const a = mix(smoothstep(0.5, 0.12, d), smoothstep(0.5, 0, d).mul(smoothstep(0.5, 0.3, d).mul(0.4).add(0.6)), vS)
    .mul(vA).mul(smoothstep(0.25, 1.2, varying(depth)));
  mat.colorNode = lit(R(U, 'uColor', 'color'), wp);
  mat.opacityNode = a;
  return sprite(mat, pts.geometry.attributes.aSeed.count);
}

// ---------- puffs of kicked-up snow (positions written by the CPU every frame) ----------
function puffs(pts) {
  const U = pts.material.uniforms, g = pts.geometry;
  const src = [g.attributes.position, g.attributes.aSize, g.attributes.aAlpha], inst = src.map(instAttr);
  const [pos, size, alpha] = inst.map((a) => instancedBufferAttribute(a));
  const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  mat.positionNode = pos;
  mat.scaleNode = size;
  const depth = positionView.z.negate();
  const d = length(uv().sub(0.5));
  mat.colorNode = lit(R(U, 'uColor', 'color'), pos);
  // Big puffs of thin powder are soft all through, not discs, and any
  // puff fades away as it comes close enough to fill the view. (See particles.js.)
  const round = smoothstep(0.5, 0.1, d), veil = smoothstep(0.25, 0.5, size).mul(smoothstep(0.8, 0.5, alpha));
  mat.opacityNode = mix(round, round.mul(round), veil).mul(alpha).mul(smoothstep(0.2, 1.0, depth)).mul(smoothstep(0.25, 0.09, size.div(max(depth, 0.01))));
  const sp = sprite(mat, 0);
  const seen = src.map((a) => a.version);
  sp.onBeforeRender = () => {
    sp.count = g.drawRange.count === Infinity ? g.attributes.position.count : g.drawRange.count;
    src.forEach((a, i) => {
      if (a.version === seen[i]) return;
      seen[i] = a.version;
      const b = inst[i]; b.clearUpdateRanges(); b.addUpdateRange(0, sp.count * b.itemSize); b.needsUpdate = true;
    });
  };
  return sp;
}

// Find each effect in the scene and put its sprites in its place.
export function portFx(scene) {
  const swaps = [];
  scene.traverse((o) => {
    const m = o.material;
    if (!m?.isShaderMaterial || m.isNodeMaterial) return;
    const U = m.uniforms ?? {};
    if (o.isPoints && U.uFall) swaps.push([o, flakes(o)]);
    else if (o.isPoints && o.geometry.attributes.aSize) swaps.push([o, puffs(o)]);
  });
  for (const [old, sp] of swaps) { old.parent.add(sp); old.visible = false; old.userData.portedTo = sp; }
  return swaps.length;
}

// ---------- Chuck's breath, fogging in the cold ----------
// A little cloud every few seconds (quicker and bigger when he's running), puffed forward from
// his snout, swelling and drifting with the wind as it fades.
export function breathFx(scene) {
  const N = 32, pos = new Float32Array(N * 3), info = new Float32Array(N * 2);   // info: age 0..1, size
  const parts = Array.from({ length: N }, () => ({ life: 0, age: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0 }));
  const P = new THREE.InstancedBufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const I = new THREE.InstancedBufferAttribute(info, 2).setUsage(THREE.DynamicDrawUsage);
  const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const a = instancedBufferAttribute(I);
  mat.positionNode = instancedBufferAttribute(P);
  mat.scaleNode = a.y.mul(a.x.mul(2.2).add(0.4));
  const d = length(uv().sub(0.5)).mul(2);
  mat.colorNode = lit(vec3(0.93, 0.96, 1.0), instancedBufferAttribute(P));
  mat.opacityNode = float(1).sub(smoothstep(0.2, 1.0, d)).mul(smoothstep(0, 0.12, a.x)).mul(float(1).sub(smoothstep(0.35, 1.0, a.x))).mul(0.5);
  const sp = sprite(mat, N); sp.renderOrder = 3;
  scene.add(sp);
  let next = 1, k = 0;
  return {
    update(dt, player, wind) {
      const speed = Math.hypot(player.hv?.x ?? 0, player.hv?.y ?? 0), run = Math.min(1, speed / 6);
      next -= dt;
      if (next <= 0) {
        next = 2.6 - 1.5 * run + Math.random() * 0.6;
        const h = player.heading, fx = Math.cos(h), fy = Math.sin(h);
        for (let j = 0; j < 5; j++) {
          const p = parts[k]; k = (k + 1) % N;
          // Game coords (x east, y north, z up) to three's (x, z up, -y).
          p.x = player.pos.x + fx * 0.42; p.y = player.pos.z + 1.62; p.z = -(player.pos.y + fy * 0.42);
          const sp2 = 0.5 + Math.random() * 0.4 + run;
          p.vx = fx * sp2 + (Math.random() - 0.5) * 0.25; p.vy = 0.08 + Math.random() * 0.15; p.vz = -fy * sp2 + (Math.random() - 0.5) * 0.25;
          p.age = 0; p.life = 1.4 + Math.random() * 0.8 + run * 0.4; p.s = 0.18 + Math.random() * 0.1 + run * 0.08;
        }
      }
      const wx = wind?.vec?.x ?? 0, wz = wind?.vec?.z ?? 0;
      parts.forEach((p, i) => {
        if (p.age < 1) {
          p.age = Math.min(1, p.age + dt / p.life);
          const drag = Math.exp(-dt * 2.5);
          p.vx = p.vx * drag + wx * 0.08 * dt; p.vz = p.vz * drag + wz * 0.08 * dt; p.vy = p.vy * drag + 0.05 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        }
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        info[i * 2] = p.age; info[i * 2 + 1] = p.age < 1 ? p.s : 0;
      });
      P.needsUpdate = true; I.needsUpdate = true;
    },
  };
}
