// Ice, as the snow cover wears it (gpusnow.js): hard, scraped and a little see-through, and it catches the light.
//
//   GRAIN   one square of it, TILE metres across, drawn once by the graphics card at load: which way each spot
//           leans (ridges scraped down the hill, wind-worn scallops, pits), the cracks in it, and where it's
//           milky with trapped air. It repeats without a seam, and shrinks smoothly far off, so it doesn't crawl.
//   LOOK    at each pixel: the grain bends the surface; the cracks and the milk lie a few centimetres down, so
//           they slide under it as he goes by; frost dusts it here and there.
//   SHINE   what it mirrors, more the flatter you look along it: the sky overhead, the bright haze low down, the
//           snow below, and the glare round the sun. (The sun itself three.js does, from how rough it is.)
import * as THREE from 'three/webgpu';
import {
  Fn, vec2, vec3, vec4, float, uv, texture, reference, positionWorld, cameraPosition, mix, smoothstep, floor, fract, sin, dot, min, max, clamp, mod, pow, length, normalize, reflect, select,
} from 'three/tsl';
import { SNOW_UNIFORMS } from './look.js';

const TILE = 3, LEAN = 0.9;   // (m; the steepest lean it can hold)
// What ice is from too far off to see its grain (linear; snow is about 0.96 all through).
export const ICE_FAR = [0.38, 0.54, 0.66];

// ---------- the grain ----------
const hash = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
const hash22 = (p) => vec2(hash(p), hash(p.add(vec2(19.7, 7.3))));
// Smooth noise, -1..1, `n` lumps across the square (across, along), repeating.
const lumps = (r, n) => {
  const N = vec2(...n), p = r.mul(N), i = floor(p), f = fract(p), u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10));
  const at = (a, b) => hash(mod(i.add(vec2(a, b)), N).add(n[0] * 0.37 + n[1]));
  return mix(mix(at(0, 0), at(1, 0), u.x), mix(at(0, 1), at(1, 1), u.x), u.y).mul(2).sub(1);
};
// How high it stands at r (0..1 across it and along the hill).
const height = Fn(([r]) => {
  const bend = lumps(r, [3, 4]).mul(0.012), q = vec2(r.x.add(bend), r.y);
  const scraped = lumps(q, [26, 2]).mul(0.4).add(lumps(q, [61, 5]).mul(0.24)).add(lumps(q, [140, 11]).mul(0.1));
  const scallops = lumps(r, [6, 9]).mul(0.8).add(lumps(r, [13, 21]).mul(0.42));
  const pits = smoothstep(0.55, 0.9, lumps(r, [37, 41])).mul(-0.22);
  return scraped.add(scallops).add(pits);
});
// How near a crack: between one plate and the next.
const cracks = (r, n) => {
  const N = vec2(...n), p = r.mul(N).add(vec2(lumps(r, [9, 8]), lumps(r, [8, 9])).mul(0.16)), i = floor(p), f = fract(p);
  let a = float(9), b = float(9);
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
    const o = vec2(x, y), d = length(o.add(hash22(mod(i.add(o), N)).mul(0.8).add(0.1)).sub(f)), was = a;
    a = min(a, d); b = select(d.lessThan(was), was, min(b, d));
  }
  return b.sub(a);
};
export function iceTexture(renderer, { lite = false } = {}) {
  const RES = lite ? 512 : 1024;
  const rt = new THREE.RenderTarget(RES, RES, { depthBuffer: false, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, anisotropy: lite ? 4 : 8 });
  const mat = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  mat.outputNode = Fn(() => {
    const r = vec2(uv().x, uv().y.oneMinus()), e = 1 / 512, HIGH = 0.036 / TILE;   // (drawn with v up, read top-down; HIGH: how tall it all is, over the square)
    const lean = vec2(height(r.add(vec2(e, 0))).sub(height(r.sub(vec2(e, 0)))), height(r.add(vec2(0, e))).sub(height(r.sub(vec2(0, e))))).mul(HIGH / (2 * e) / LEAN);
    // (A few hairline cracks, that start and stop, and long scratches down the hill.)
    const vein = smoothstep(0.022, 0, cracks(r, [3, 2])).mul(smoothstep(0.05, 0.5, lumps(r, [5, 4]))).mul(0.8).max(smoothstep(0.86, 0.97, lumps(vec2(r.x.add(r.y.mul(2)), r.y), [170, 3])).mul(0.45));
    const milk = lumps(r, [8, 5]).mul(0.4).add(lumps(r, [17, 9]).mul(0.35)).add(lumps(r, [41, 23]).mul(0.25)).mul(0.5).add(0.5);
    const air = smoothstep(0.62, 0.95, lumps(r, [90, 83])).mul(smoothstep(-0.1, 0.5, lumps(r, [5, 6])));
    return vec4(lean.mul(0.5).add(0.5), vein.max(air.mul(0.6)), milk);
  })();
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat), was = renderer.getRenderTarget(); quad.frustumCulled = false; scene.add(quad);
  renderer.setRenderTarget(rt); renderer.render(scene, new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, -1, 1)); renderer.setRenderTarget(was);
  quad.geometry.dispose(); mat.dispose();
  return rt.texture;
}

// ---------- how it looks ----------
// p: where on it (m: across, along the hill); dx, dz: how p changes from one metre to the next, in x and in z; n: which
// way the snow faces (world); patchy: slow noise over it all, -1..1. Returns its colour, how it leans (as a slope in x and z), how rough it is, how dusted with
// frost (0 to 1), and the streaks in it, -1 to 1.
export function iceLook(tex, { p, dx, dz, n, patchy }) {
  const at = (q) => texture(tex, q), toEye = cameraPosition.sub(positionWorld), far = length(toEye), eye = toEye.div(far);
  const q = p.div(TILE), fine = at(q).toVar(), broad = at(vec2(q.x.mul(0.83).add(q.y.mul(0.2)), q.y.mul(0.79).sub(q.x.mul(0.21))).mul(0.23)).toVar();
  // (Under the surface: seen through it, so along the line of sight, bent.)
  const sink = eye.sub(n.mul(dot(eye, n))).div(max(dot(eye, n), 0.25)).mul(0.055), under = at(q.sub(dx.mul(sink.x).add(dz.mul(sink.z)).div(TILE)).mul(1.13).add(0.41)).toVar();
  const lean = fine.xy.mul(2).sub(1).mul(LEAN).add(broad.xy.mul(2).sub(1).mul(LEAN * 0.7));
  const cloud = broad.w.add(patchy.mul(0.3)), frost = smoothstep(0.5, 0.8, cloud.add(fine.w.sub(0.5).mul(0.6))).mul(0.75);
  let col = mix(vec3(0.15, 0.27, 0.36), vec3(0.42, 0.56, 0.655), smoothstep(0.25, 0.75, under.w.mul(0.45).add(cloud.mul(0.55))));
  col = mix(col, vec3(0.72, 0.84, 0.92), under.z.mul(0.7));
  col = mix(col, vec3(0.78, 0.85, 0.91), frost);
  const near = float(1).sub(smoothstep(25, 80, far));
  return {
    color: col, frost, streak: fine.x.sub(0.5).add(broad.x.sub(0.5)).mul(3),
    lean: vec2(dx.dot(lean), dz.dot(lean)).mul(near), near,
    rough: mix(float(0.17), float(0.5), smoothstep(8, 70, far)).add(frost.mul(0.4)),
  };
}
// Anything else that shines on it, on a course that has it (lamplook.js, before anything's made): given which way it faces (N), its little
// edges (facet), the way to the eye, what it mirrors (R) and how frosted it is, the light to add.
export const ICE_LIGHT = { add: null };
// What it mirrors, seen here with its surface facing N (world): as light, to add: the sky, and
// (where no shadow falls) the sun. frost: how dull it is; facet: which
// way its sharpest little edges face there, that flash as they turn the sun his way.
const uSky = reference('value', 'color', SNOW_UNIFORMS.uSky), uSunCol = reference('value', 'color', SNOW_UNIFORMS.uSunCol), uSunDir = reference('value', 'vec3', SNOW_UNIFORMS.uSunDir);
// (smooth: which way it faces without its grain.)
export function iceShine(N, frost, facet = null, smooth = N) {
  const eye = normalize(cameraPosition.sub(positionWorld)), R = reflect(eye.negate(), N);
  const haze = mix(uSky, vec3(length(uSky).mul(0.62)), 0.6).mul(1.25), sky = mix(haze, uSky.mul(0.55), smoothstep(0.05, 0.6, R.y)), all = mix(sky, haze.mul(0.42), smoothstep(-0.05, -0.5, R.y));
  const glare = max(dot(R, uSunDir), 0), sun = uSunCol.mul(pow(glare, 12).mul(0.35).add(pow(glare, 90).mul(1.6)));
  const much = pow(clamp(dot(N, eye), 0, 1).oneMinus(), 2.6).mul(0.6).add(0.12);
  const dull = float(1).sub(frost.mul(0.75));
  let flash = sun.mul(much);
  if (facet) flash = flash.add(uSunCol.mul(pow(max(dot(facet, normalize(eye.add(uSunDir))), 0), 90).mul(1.8)));
  const more = ICE_LIGHT.add?.({ N, facet: facet ?? N, eye, R: reflect(eye.negate(), normalize(mix(N, smooth, 0.8))), frost }); if (more) return { sky: all.mul(much).add(more.mul(much.mul(1.2).add(0.12))).mul(dull), sun: flash.mul(dull).mul(smoothstep(0, 0.2, dot(N, uSunDir))) };
  return { sky: all.mul(much).mul(dull), sun: flash.mul(dull).mul(smoothstep(0, 0.2, dot(N, uSunDir))) };
}
