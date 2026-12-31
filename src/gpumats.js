// Node (TSL) versions of the game's custom materials, for the WebGPU renderer. They run on
// WebGPU and on its WebGL 2 fallback alike. Each is built from the original material's
// settings, so the game code is unchanged: gpu.js swaps them in after the world is built.
import * as THREE from 'three/webgpu';
import {
  Fn, vec2, vec3, float, texture, reference, positionWorld, cameraPosition, attribute, mix, smoothstep, floor,
  fract, sin, output, dot, abs, min, max, clamp, step, length, normalize, mx_noise_float, materialColor,
  vec4, vertexColor, varying, pow, positionGeometry, If, dFdx, dFdy, cross,
} from 'three/tsl';
import { SNOW_UNIFORMS } from './snow/look.js';
import { uv as uvT, normalMap as normalMapT, positionView, normalView, normalWorldGeometry, faceDirection, sign } from 'three/tsl';
import { ICE_FAR, iceShine } from './snow/ice.js';
import { snowPatch } from './snowcoat.js';
import { rockGrain, snowGrain } from './grain.js';

// ---------- shared helpers ----------
export const hash2 = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));
export const noise2 = Fn(([p]) => mx_noise_float(vec3(p.x, p.y, 0.37)).mul(0.5).add(0.5));
const uNight = reference('value', 'float', SNOW_UNIFORMS.uNight);
// A glitter of ice crystals that twinkles as the view moves.
export const sparkle = Fn(([wp, amount]) => {
  const cell = floor(wp.xz.mul(30));
  const h = hash2(cell);
  const vd = normalize(cameraPosition.sub(wp));
  const tw = hash2(cell.add(floor(vd.xz.mul(11).add(vd.y.mul(6)))));
  const fade = float(1).sub(smoothstep(10, 45, length(cameraPosition.sub(wp))));
  return vec3(1.0, 0.97, 0.9).mul(step(0.991, h).mul(step(0.5, tw)).mul(2.2).mul(fade).mul(amount));
});

// ---------- snow ----------
// How much the wind has worn it (grain.js), as it's drawn everywhere: its slopes, and a little blue down in the hollows.
export const SNOW_GRAIN = 3, snowTone = (g) => mix(vec3(1), vec3(0.6, 0.73, 0.93), g.hollow).mul(g.crust.mul(0.06).add(1));
// The mountain: soft lumps near the camera, and a glitter of ice crystals.
export function snowNodeMaterial(src) {
  const m = new THREE.MeshStandardNodeMaterial();
  copyBasics(m, src);
  const wp = positionWorld, g = snowGrain(wp.xz), N = normalize(normalWorldGeometry);
  m.normalNode = cameraViewMatrix.mul(vec4(normalize(N.sub(vec3(g.lean.x, 0, g.lean.y).mul(SNOW_GRAIN))), 0)).xyz;
  m.colorNode = materialColor.rgb.mul(snowTone(g));
  m.emissiveNode = sparkle(wp, mix(float(1), float(0.25), uNight));
  return m;
}

// ---------- rock ----------
// Cliffs and boulders: grey and brown stone, split into blocks (its grain: grain.js), darker down in its cracks, stained where
// water has run down it, with snow caught on whatever faces up, ledges too. wp: where (world); n: which way it faces (world, any
// length); amount: how much of this is rock at all (2: and swept bare); face: which way the bare surface itself faces, if n is rounded off. Returns its colour, how much of it shows (k), and its grain, as a push to the normal.
export function rockLook(wp, n, amount, face = n) {
  const N = normalize(n), g = rockGrain(wp, normalize(face)), far = length(cameraPosition.sub(wp)), high = g.high.toVar(), push = g.push.toVar();
  const tone = mx_noise_float(wp.mul(vec3(0.045, 0.1, 0.045))).toVar(), open = mix(g.open, float(1), smoothstep(-0.15, 0.4, tone).mul(0.65)).toVar(), stain = mx_noise_float(vec3(wp.x.mul(0.75), wp.y.mul(0.06), wp.z.mul(0.75)));
  let c = mix(vec3(0.125, 0.125, 0.14), vec3(0.36, 0.325, 0.29), smoothstep(0.22, 0.72, high.add(tone.mul(0.3))));
  c = mix(c, vec3(0.30, 0.215, 0.15), smoothstep(0.15, 0.6, tone.add(g.big.high.sub(0.5))).mul(0.45));   // (rusty, here and there)
  c = c.mul(mix(float(0.3), float(1.08), smoothstep(0.15, 0.9, open))).mul(smoothstep(0.1, 0.45, stain).mul(-0.35).add(1));
  // (Ledges hold snow, and cracks a little; its edge with the snow, ragged.)
  const up = N.y.add(g.ledge).clamp(0, 1), dust = smoothstep(0.59, 0.77, up.mul(0.75).add(N.y.mul(0.25)).add(tone.mul(0.12))).mul(smoothstep(1.2, 1.8, amount).mul(0.85).oneMinus());
  const k = smoothstep(0.35, 0.55, amount.add(high.sub(0.5).mul(0.7))).mul(smoothstep(0.02, 0.15, amount)).mul(dust.mul(0.94).oneMinus());
  return { color: c, k, bump: push.mul(float(1).sub(smoothstep(60, 260, far).mul(0.55))), dust };
}
// The ravine seen from beyond the snow cover's reach (attribute aRock: how much of it is rock; below 0, ice), and
// boulders (rock all over).
export function rockNodeMaterial(src) {
  const m = new THREE.MeshStandardNodeMaterial();
  copyBasics(m, src);
  const N = normalWorldGeometry, kind = src.userData.rock === 'ground' ? varying(attribute('aRock', 'float')) : float(1), r = rockLook(positionWorld, N, kind.max(0));
  const ice = src.userData.rock === 'ground' ? smoothstep(0.25, 0.8, kind.negate()) : null;
  m.colorNode = mix(ice ? mix(vec3(0.95, 0.97, 1.0), vec3(...ICE_FAR), ice.mul(0.9)) : vec3(0.95, 0.97, 1.0), r.color, r.k);
  // (Its snow, worn by the wind, as everywhere.)
  const g = src.userData.rock === 'ground' ? snowGrain(positionWorld.xz) : null, bare = r.k.max(ice ?? 0).oneMinus();
  if (g) m.colorNode = m.colorNode.mul(mix(vec3(1), snowTone(g), bare));
  m.normalNode = cameraViewMatrix.mul(vec4(normalize(N.add(r.bump.mul(r.k)).sub(g ? vec3(g.lean.x, 0, g.lean.y).mul(SNOW_GRAIN).mul(bare) : vec3(0))), 0)).xyz;
  m.emissiveNode = sparkle(positionWorld, r.k.oneMinus().mul(mix(float(1), float(0.25), uNight)));
  m.roughnessNode = float(0.93);
  if (ice) { m.emissiveNode = m.emissiveNode.mul(ice.oneMinus()).add(iceShine(normalize(N), float(0.3)).sky.mul(ice)); m.roughnessNode = mix(float(0.93), float(0.55), ice); }
  return m;
}

// The far peaks: rock where they're steep and along their ridges, streaked down with snow.
export function peakNodeMaterial(src) {
  const m = new THREE.MeshStandardNodeMaterial(), p = positionWorld, N = normalize(normalWorldGeometry); copyBasics(m, src);
  const a = mx_noise_float(p.mul(vec3(0.011, 0.0045, 0.011))).toVar(), b = mx_noise_float(p.mul(vec3(0.036, 0.012, 0.036))).toVar(), c = mx_noise_float(p.mul(0.075));
  const k = smoothstep(-0.12, 0.2, a.mul(0.9).add(b.mul(0.55)).add(c.mul(0.22)).sub(N.y.sub(0.5).mul(1.5))).mul(smoothstep(60, 260, p.y).mul(0.7).add(0.3));
  m.colorNode = mix(vec3(0.95, 0.97, 1), mix(vec3(0.17, 0.185, 0.225), vec3(0.34, 0.33, 0.34), smoothstep(-0.4, 0.5, b.add(c.mul(0.5)))), k.mul(0.85));
  // (These run out into the valley floor: down there their snow's the same as the ground's.)
  const H = src.userData.haze, g = H ? snowGrain(p.xz) : null, low = H ? smoothstep(80, 620, p.y).oneMinus().mul(k.oneMinus()) : null; if (H) m.colorNode = m.colorNode.mul(mix(vec3(1), snowTone(g), low));
  m.normalNode = cameraViewMatrix.mul(vec4(normalize(N.add(vec3(b, c.mul(0.5), a.add(c).negate()).mul(H ? k.mul(0.38).add(smoothstep(80, 700, p.y).mul(0.1)) : float(0.5))).sub(H ? vec3(g.lean.x, 0, g.lean.y).mul(low.mul(SNOW_GRAIN)) : vec3(0))), 0)).xyz;
  // (So far off there's nothing but air to be seen: with no end to them, the last are lost in it. haze: from where to where, m.)
  if (H) m.outputNode = vec4(mix(output.rgb, reference('value', 'color', SNOW_UNIFORMS.uAir), smoothstep(H[0], H[1], length(cameraPosition.sub(p)))), output.a);
  return m;
}
// Dye sprayed on the snow (strip in scenery.js: uv.x across the line): thin and speckled toward its edges, and it takes the snow's grain.
export function dyeNodeMaterial(src) {
  const m = new THREE.MeshStandardNodeMaterial(), wp = positionWorld, u = uvT(), g = snowGrain(wp.xz.mul(1.9)), [day, night] = src.userData.dye; copyBasics(m, src);
  const edge = min(u.x, u.x.oneMinus()), blot = mx_noise_float(vec3(wp.xz.mul(2.3), wp.y.mul(2.3))), near = float(1).sub(smoothstep(20, 70, length(cameraPosition.sub(wp))));
  const thick = smoothstep(0, 0.2, edge.add(blot.mul(0.07)).add(g.crust.mul(0.1).mul(near)).sub(0.015)).toVar();
  m.transparent = true; m.depthWrite = false; m.opacityNode = thick.mul(blot.mul(0.16).add(g.crust.mul(0.2).mul(near)).add(0.86)).clamp(0, 1);
  m.colorNode = materialColor.rgb.mul(g.hollow.mul(-0.25).add(1)).mul(g.crust.mul(0.14).add(blot.mul(0.1)).add(1));
  m.normalNode = cameraViewMatrix.mul(vec4(normalize(normalize(normalWorldGeometry).mul(sign(normalWorldGeometry.y)).sub(vec3(g.lean.x, 0, g.lean.y).mul(1.2))), 0)).xyz;
  m.emissiveNode = materialColor.rgb.mul(mix(float(day), float(night), uNight));
  return m;
}

export function copyBasics(m, src) {
  for (const k of ['color', 'roughness', 'metalness', 'vertexColors', 'side', 'transparent', 'opacity', 'depthWrite', 'depthTest',
    'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'fog', 'alphaTest', 'flatShading', 'map']) {
    if (src[k] === undefined) continue;
    if (src[k]?.isColor) m[k].copy(src[k]); else m[k] = src[k];
  }
  m.name = src.name;
}

// ---------- Chuck's fur and his snow coat ----------
// Strands sway downwind, flutter in gusts and catch snow on their tips (as in character.js).
// Per-strand values the GLSL took from instanceMatrix are precomputed into instanced attributes.
import { cameraProjectionMatrix, cameraViewMatrix, cos, uniformArray, Loop, int, instanceColor, uniform, positionLocal } from 'three/tsl';
export function prepFurMesh(mesh) {
  if (!mesh.isInstancedMesh || mesh.geometry.attributes.aLen) return;
  mesh.geometry = mesh.geometry.clone();
  const n = mesh.count, len = new Float32Array(n), up = new Float32Array(n), patch = new Float32Array(n);
  const m4 = new THREE.Matrix4(), e = m4.elements, h = (x, y, z) => { const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < n; i++) {
    mesh.getMatrixAt(i, m4);
    const l = Math.hypot(e[4], e[5], e[6]); len[i] = l; up[i] = e[5] / (l || 1);
    patch[i] = snowPatch(e[12], e[13], e[14]) * 0.85 + h(e[12] * 10, e[13] * 10, e[14] * 10) * 0.15;   // (the skin's patches; each strand a little off)
  }
  mesh.geometry.setAttribute('aLen', new THREE.InstancedBufferAttribute(len, 1));
  mesh.geometry.setAttribute('aUp', new THREE.InstancedBufferAttribute(up, 1));
  mesh.geometry.setAttribute('aPatch', new THREE.InstancedBufferAttribute(patch, 1));
  packFur(mesh.geometry);
}
// WebGPU on phones allows only 8 vertex buffers per draw, and fur reads up to 11 attributes (the
// draw is refused over 8, and the fur not drawn). So the per-vertex attributes share one buffer,
// and the per-strand ones (length, upness, patch) another: 4 buffers with the instance matrix and
// colour.
function packFur(g) {
  const pack = (names, instanced) => {
    const list = names.map((n) => [n, g.attributes[n]]).filter(([, a]) => a && !a.isInterleavedBufferAttribute);
    if (list.length < 2) return;
    const count = list[0][1].count, stride = list.reduce((s, [, a]) => s + a.itemSize, 0), data = new Float32Array(count * stride);
    let off = 0;
    for (const [, a] of list) { for (let i = 0; i < count; i++) for (let k = 0; k < a.itemSize; k++) data[i * stride + off + k] = a.getComponent(i, k); off += a.itemSize; }
    const ib = instanced ? new THREE.InstancedInterleavedBuffer(data, stride, 1) : new THREE.InterleavedBuffer(data, stride);
    off = 0;
    for (const [n, a] of list) { g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, a.itemSize, off)); off += a.itemSize; }
  };
  pack(['position', 'normal', 'uv', 'color', 'aT', 'tangent'], false);
  pack(['aLen', 'aUp', 'aPatch'], true);
}
// How much of a fall's snow there is just here on him (0 to 1): what this part of him has on the side it's on (caked.js). In a vertex.
const covers = new WeakMap();
export function coverOn(U) {
  if (!U.on) return reference('value', 'float', U);
  if (covers.has(U)) return covers.get(U);
  const of = (start, get) => uniform(start).onObjectUpdate(({ object }) => (U.value > 0 ? get(U.on, object) : undefined)), any = reference('value', 'float', U);
  const place = of(new THREE.Matrix4(), (on, o) => on.place(o)), low = of(new THREE.Vector4(), (on, o) => on.partOf(o).low), high = of(new THREE.Vector4(), (on, o) => on.partOf(o).high), ends = of(new THREE.Vector2(0, 1), (on, o) => on.partOf(o).y);
  const p = place.mul(vec4(positionLocal, 1)).xyz, r = length(p.xz), u = p.xz.div(max(r, 0.001)), side = max(vec4(u.y, u.y.negate(), u.x.negate(), u.x), 0), w = mix(vec4(0.25), side.mul(side), clamp(r.div(0.06), 0, 1));
  const c = mix(dot(low, w), dot(high, w), smoothstep(ends.x, ends.y, p.y)).mul(step(0.0001, any)); covers.set(U, c); return c;
}
// lamps: the uniforms holding the lamps nearest the camera (uLamps, uLampCount), for backlight.
// tint: what three then multiplies all this by (each strand's own colour), which snow has to allow for, to be white.
export function furNodeMaterial(src, { lamps = null, tint = vertexColor().rgb.mul(instanceColor) } = {}) {
  const U = src.userData.fur, m = new THREE.MeshStandardNodeMaterial();
  copyBasics(m, src);
  const uWind = reference('value', 'vec3', U.uWind), uTime = reference('value', 'float', U.uTime), uGust = reference('value', 'float', U.uGust);
  const uSnow = reference('value', 'float', U.uSnow), uCover = coverOn(U.uCover);
  const aT = attribute('aT', 'float'), hairLen = attribute('aLen', 'float'), upness = attribute('aUp', 'float'), patchK = attribute('aPatch', 'float');
  const wp = positionWorld, tip = aT.mul(aT);
  const ph = dot(wp, vec3(13.1, 7.7, 5.3));
  const ws = length(uWind), wd = uWind.div(max(ws, 0.01)).mul(step(0.01, ws)), strength = min(ws.div(12), 1);
  let sway = wd.mul(strength).mul(0.55).mul(sin(uTime.mul(uGust.mul(5).add(6)).add(ph)).mul(0.25).add(0.75));
  sway = sway.add(vec3(sin(uTime.mul(2.1).add(ph)), 0, cos(uTime.mul(1.7).add(ph.mul(1.3)))).mul(0.06)).sub(vec3(0, strength.mul(0.12), 0));
  // Inertia: strands lag behind the body's accelerations (character.js secondary()).
  // (?inertia=0 turns this off, for tracking down device-specific problems.)
  if (U.uInertia && new URLSearchParams(location.search).get('inertia') !== '0') sway = sway.add(reference('value', 'vec3', U.uInertia));
  m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(wp.add(sway.mul(tip).mul(hairLen)), 1)));
  let snowy = uSnow.mul(smoothstep(-0.2, 0.7, upness)).mul(smoothstep(0.35, 0.9, aT));
  // (none at all with no cover: the patches under 0.35 started part-frosted)
  const frost = smoothstep(patchK.sub(0.35), patchK.add(0.1), uCover.mul(1.1)).mul(smoothstep(0, 0.05, uCover));
  snowy = max(snowy, frost.mul(mix(0.55, 0.97, smoothstep(0.1, 0.9, aT))));
  // Slush soaks the fur on his feet and lower legs: darker, slicker, clumped.
  const wetK = U.uWet ? reference('value', 'float', U.uWet).mul(float(1).sub(smoothstep(0.15, 0.55, wp.y.sub(reference('value', 'float', U.uFeetY))))) : float(0);
  const snowK = m.snowK = clamp(varying(snowy), 0, 1).mul(float(1).sub(wetK)), white = m.snowWhite = vec3(0.97, 0.98, 1.0).div(max(tint, 0.004));
  m.colorNode = mix(mix(vertexColor().rgb, vertexColor().rgb.mul(0.55), wetK), white, snowK);
  m.roughnessNode = mix(float(0.85), float(0.45), wetK);
  // At night he must read against the dark snow: lamps behind him shine through his fur tips (a
  // warm glowing outline), the moon rims him cool, and a little lift keeps him from going black.
  // Worked out per strand (in the vertex stage), so it's cheap.
  const V = normalize(cameraPosition.sub(wp));
  let glowV = vec3(0);
  if (lamps) {
    const L = uniformArray(lamps.uLamps.value, 'vec3'), count = reference('value', 'float', lamps.uLampCount);
    const sum = Fn(() => {
      const acc = float(0).toVar();
      Loop({ start: int(0), end: count.toInt(), type: 'int', condition: '<' }, ({ i }) => {   // (the lamps there are: none by day)
        const d = L.element(i).sub(wp), dist = length(d), Ld = d.div(dist.max(0.01));
        const back = pow(max(dot(V.negate(), Ld), 0), 4).mul(0.65).add(0.05);
        acc.addAssign(back.div(dist.mul(dist).mul(0.012).add(1)));
      });
      return acc;
    })();
    glowV = vec3(1.0, 0.62, 0.3).mul(sum);
  }
  const MOON = normalize(vec3(-1400, 1500, -3000));
  const moonRim = pow(float(1).sub(max(dot(V, MOON), 0)), 2).mul(0.05);
  const strandGlow = varying(glowV.mul(tip.mul(0.8).add(0.1)).add(vec3(0.55, 0.68, 1.0).mul(moonRim).mul(tip)));
  m.emissiveNode = strandGlow.mul(mix(vertexColor().rgb, vec3(1), 0.3)).mul(uNight).add(vertexColor().rgb.mul(uNight).mul(0.035));
  return m;
}
// Snow caked on his skin as he gets covered (coverU.value from 0 to 1): it lies in the blots of
// snowPatch, more on what faces up, thick with a ragged, crumbling edge, and hides the shine of
// what's under it. Costs next to nothing while there's none on him: the noise is skipped.
const snowPatchT = (p) => {
  const a = sin(p.x.mul(29).add(sin(p.y.mul(19).add(p.z.mul(13))).mul(1.9))), b = sin(p.y.mul(32).add(2).add(sin(p.z.mul(21).add(p.x.mul(15))).mul(1.7))), c = sin(p.z.mul(30).add(4).add(sin(p.x.mul(20).add(p.y.mul(12))).mul(1.8)));
  return smoothstep(0.08, 0.92, a.add(b).add(c).div(6).add(0.5));
};
// (thin: how much less of it holds. Clothes shed a little: enough to see whose they are.)
export const SHED = 0.17;
// (coverU: or how much there is, worked out already: hoobody.js. p: whereabouts on it. Cloth that flaps says so for itself, or the snow would swim about on it.)
export function cakeWithSnow(m, coverU, thin = 0, p = positionGeometry) {
  const cover = varying(coverU.isNode ? coverU : coverOn(coverU));
  const patch = varying(snowPatchT(p));   // (big and smooth: once per corner is enough)
  // x: how much snow (0 to 1), y: its height in metres, z: its grain
  const snow = Fn(() => {
    const o = vec3(0).toVar();
    If(cover.greaterThan(0.001), () => {
      const lumps = mx_noise_float(p.mul(34)), grain = mx_noise_float(p.mul(150));
      const s = cover.mul(1.15).sub(patch.mul(0.85)).add(lumps.mul(0.24)).add(normalWorldGeometry.y.mul(0.1)).sub(thin).toVar();
      // (the height leaves the grain out: finer than a pixel or two, it lit up as squares)
      o.assign(vec3(smoothstep(0, 0.09, s.add(grain.mul(0.12))).mul(smoothstep(0, 0.05, cover)), smoothstep(-0.05, 0.4, s).mul(lumps.mul(0.35).add(1)).mul(0.014), grain));
    });
    return o;
  })().toVar();
  const k = snow.x, bare = float(1).sub(k);
  m.colorNode = mix(m.colorNode, vec3(0.95, 0.97, 1.0).mul(snow.z.mul(0.05).add(0.98)), k.mul(0.96));
  m.roughnessNode = mix(m.roughnessNode ?? float(m.roughness), float(0.95), k);
  for (const n of ['clearcoatNode', 'sheenNode', 'emissiveNode']) if (m[n]) m[n] = m[n].mul(bare);
  m.normalNode = raised(m.normalNode ?? normalView, snow.y);
  return m;
}
// The surface normal N with a height h (metres) on it, from how h changes across the screen.
const raised = (N, h) => {
  const dx = dFdx(positionView), dy = dFdy(positionView), r1 = cross(dy, N), r2 = cross(N, dx), det = dot(dx, r1).mul(faceDirection);
  return normalize(max(abs(det), 1e-9).mul(N).sub(r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(sign(det))));
};
// The clods stuck on him: crumbly all over.
export function clodNodeMaterial(src) {
  const m = new THREE.MeshStandardNodeMaterial(), p = positionGeometry;
  copyBasics(m, src);
  const crumbs = mx_noise_float(p.mul(42)).mul(0.65).add(mx_noise_float(p.mul(95)).mul(0.35)).toVar();
  m.colorNode = materialColor.rgb.mul(smoothstep(-0.5, 0.35, crumbs).mul(0.12).add(0.9));   // (hollows a little darker)
  m.normalNode = raised(normalView, crumbs.mul(0.007));
  return m;
}
// (m: what to make of it, if that's something finer.)
export function skinSnowNodeMaterial(src, m = new THREE.MeshStandardNodeMaterial()) {
  copyBasics(m, src);
  // (Chuck's skin has his undercoat: a fur map and its normal map.)
  let base = materialColor.rgb; const flaps = src.userData.flaps;   // (a scarf's end: [how wide, how long])
  if (flaps) { m.map = null; const t = texture(src.map, uvT()); base = base.mul(t.rgb); m.opacityNode = t.a; } else if (src.map) {
    const { repeat, rotation } = src.map, turned = vec2(uvT().x.mul(Math.cos(rotation)).add(uvT().y.mul(Math.sin(rotation))), uvT().y.mul(Math.cos(rotation)).sub(uvT().x.mul(Math.sin(rotation))));
    const uvR = (rotation ? turned : uvT()).mul(vec2(repeat.x, repeat.y));
    m.map = null;   // (applied here, with its repeat, and turned as it is)
    base = base.mul(texture(src.map, uvR).rgb);
    if (src.normalMap) m.normalNode = normalMapT(texture(src.normalMap, uvR), vec2(src.normalScale.x, src.normalScale.y));
  }
  if (src.vertexColors) { m.vertexColors = false; base = base.mul(vertexColor().rgb); }   // (under the snow, not over it)
  m.colorNode = base;
  return cakeWithSnow(m, src.userData.skinSnow, src.userData.sheds ? SHED : 0, flaps && vec3(uvT().mul(vec2(...flaps)), 0));
}
