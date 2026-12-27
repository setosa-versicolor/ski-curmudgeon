// The grain of things, close up: rock, and wind-worn snow. Each is one square that repeats without a seam, drawn once by the
// graphics card at load, first how high it stands at each spot, then which way that makes it lean. It shrinks smoothly with
// distance (mipmaps), so it's sharp underfoot and doesn't crawl far off, and costs a few lookups where noise worked out
// afresh at every pixel cost a lot more, for less to see. (Ice has its own: snow/ice.js.)
//
//   ROCK   blocks, split along joints of three sizes, each face tilted its own way; grit; dark cracks between
//   SNOW   what the wind leaves on it: long low drifts with a sharp edge, ripples across the wind, and crust
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uv, texture, textureLevel, mix, smoothstep, floor, fract, sin, dot, min, clamp, mod, abs, length, select } from 'three/tsl';

const hash = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), hash22 = (p) => vec2(hash(p), hash(p.add(vec2(19.7, 7.3))));
// Smooth noise, -1..1, n lumps across the square each way, repeating.
const lumps = (r, n) => {
  const N = vec2(...n), p = r.mul(N), i = floor(p), f = fract(p), u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)), at = (a, b) => hash(mod(i.add(vec2(a, b)), N).add(n[0] * 0.37 + n[1]));
  return mix(mix(at(0, 0), at(1, 0), u.x), mix(at(0, 1), at(1, 1), u.x), u.y).mul(2).sub(1);
};
// Broken into blocks, n across the square each way: x: how high the face stands (-1..1), each tilted its own way; y: how far from the joint.
const blocks = (r, n, tilt) => {
  const N = vec2(...n), p = r.mul(N), i = floor(p), f = fract(p); let a = float(9), b = float(9), h = float(0);
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
    const o = vec2(x, y), id = mod(i.add(o), N), q = o.add(hash22(id).mul(0.86).add(0.07)).sub(f).toVar(), d = abs(q.x).add(abs(q.y)).mul(0.6).add(length(q).mul(0.4)).toVar(), t = hash22(id.add(5.3)).sub(0.5), was = a;
    h = select(d.lessThan(was), hash(id.add(11.1)).mul(2).sub(1).add(dot(q, t).mul(tilt)), h); a = min(a, d).toVar(); b = select(d.lessThan(was), was, min(b, d)).toVar(); h = h.toVar();
  }
  return vec2(h, b.sub(a));
};

// `high(r)`: vec2(how high it stands (m) at r, 0 to 1 across a square `size` m wide; something else to keep). Comes back as a
// texture: which way it leans (r, g: slopes, up to `lean`), how high (b, 0 to 1 over `tall` m, darker in hollows), and that something else (a).
function square(renderer, res, { size, high, lean, tall, aniso }) {
  const target = (type, o) => new THREE.RenderTarget(res, res, { depthBuffer: false, type, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  const a = target(THREE.HalfFloatType, {}), b = target(THREE.UnsignedByteType, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: aniso });
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1)), cam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, -1, 1), was = renderer.getRenderTarget(), r = vec2(uv().x, uv().y.oneMinus()); quad.frustumCulled = false; scene.add(quad);   // (drawn with v up, read top-down)
  const draw = (to, node) => { const m = quad.material = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending }); m.outputNode = node; renderer.setRenderTarget(to); renderer.render(scene, cam); m.dispose(); };
  draw(a, Fn(() => { const h = high(r).toVar(); return vec4(h.x, h.y, 0, 1); })());
  const at = (x, y) => textureLevel(a.texture, r.add(vec2(x / res, y / res)), 0), step = (2 * size) / res;
  draw(b, Fn(() => {
    const h = at(0, 0).toVar(), s = vec2(at(1.5, 0.5).x.add(at(1.5, -0.5).x).sub(at(-1.5, 0.5).x).sub(at(-1.5, -0.5).x), at(0.5, 1.5).x.add(at(-0.5, 1.5).x).sub(at(0.5, -1.5).x).sub(at(-0.5, -1.5).x)).div(step * 3).div(lean);
    let round = float(0); for (const d of [7, 19]) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) round = round.add(at(x * d, y * d).x);
    return vec4(clamp(s, -1, 1).mul(0.5).add(0.5), clamp(h.x.div(tall).mul(0.5).add(h.x.sub(round.div(8)).div(tall)).add(0.5), 0, 1), h.y);
  })());
  renderer.setRenderTarget(was); quad.geometry.dispose(); a.dispose();
  return b.texture;
}

const ROCK = 6, ROCK_LEAN = 1.5, SNOW = 5, SNOW_LEAN = 0.6;   // (m, how wide a square is; how steep the steepest it can show)
let rockTex = null, snowTex = null;
export function drawGrain(renderer, { lite = false, rock = false } = {}) {
  const res = lite ? 512 : 1024, aniso = lite ? 1 : 8;
  snowTex ??= square(renderer, res, { size: SNOW, lean: SNOW_LEAN, tall: 0.05, aniso, high: (r0) => {
    const r = r0.add(vec2(lumps(r0, [3, 4]), lumps(r0, [4, 3])).mul(0.02)), drift = (n, k) => { const v = lumps(r.add(vec2(0, k)), n).abs().oneMinus(); return v.mul(v).mul(v); };
    const some = smoothstep(-0.35, 0.5, lumps(r0, [3, 3])), rip = smoothstep(-0.2, 0.55, lumps(r0.add(0.37), [4, 4]));
    const h = drift([3, 9], 0).mul(0.02).add(drift([6, 19], 0.31).mul(0.013)).mul(some.mul(0.8).add(0.2)).add(lumps(vec2(r.x.add(lumps(r0, [5, 9]).mul(0.02)), r.y), [31, 6]).mul(0.0042).mul(rip)).add(lumps(r0, [71, 67]).mul(0.0011)).add(lumps(r0, [190, 197]).mul(0.0008));
    return vec2(h, lumps(r0, [97, 89]).mul(0.5).add(lumps(r0, [233, 229]).mul(0.5)).mul(0.5).add(0.5));
  } });
  if (rock) rockTex ??= square(renderer, res, { size: ROCK, lean: ROCK_LEAN, tall: 0.34, aniso, high: (r0) => {
    const r = r0.add(vec2(lumps(r0, [7, 8]), lumps(r0, [8, 7])).mul(0.018)).add(vec2(lumps(r0, [23, 21]), lumps(r0, [19, 26])).mul(0.006)).add(vec2(lumps(r0, [71, 67]), lumps(r0, [59, 73])).mul(0.0016));
    const A = blocks(r, [3, 4], 2.3).toVar(), B = blocks(r.add(0.13), [7, 12], 2.2).toVar(), C = blocks(r, [21, 33], 2.0).toVar(), grit = lumps(r0, [90, 97]).mul(0.6).add(lumps(r0, [201, 193]).mul(0.4));
    const gape = (n, k) => smoothstep(-0.1, 0.5, lumps(r0.add(k), n)), joint = (q, w, k) => smoothstep(0, w, q.y).oneMinus().mul(k).oneMinus();   // (each joint opens up only in places)
    const split = joint(A, 0.03, gape([5, 4], 0.2)).mul(joint(B, 0.04, gape([7, 6], 0.6).mul(0.7))).mul(joint(C, 0.06, gape([9, 11], 0.4).mul(0.4)));
    return vec2(A.x.mul(0.15).add(B.x.mul(0.062)).add(C.x.mul(0.018)).add(grit.mul(0.0055)).add(lumps(r0, [5, 6]).mul(0.03)).sub(split.oneMinus().mul(0.03)), split.mul(grit.mul(0.16).add(0.84)));
  } });
}

const at = (tex, q) => texture(tex, q), lean = (t, k) => t.xy.mul(2).sub(1).mul(k);

// ---------- rock ----------
// At p (world, m), facing n: read from the three sides, as much from each as it faces that way. push: how its grain turns the
// normal; high: how proud it stands; open: 0 down in a crack.
export function rockGrain(p, n) {
  const w0 = abs(n).pow(4), w = w0.div(w0.x.add(w0.y).add(w0.z)).toVar();
  const side = (size, turn) => {
    const X = at(rockTex, vec2(p.z, p.y.negate()).div(size).add(turn)).toVar(), Y = at(rockTex, vec2(p.x, p.z).div(size).add(turn * 1.7)).toVar(), Z = at(rockTex, vec2(p.x, p.y.negate()).div(size).add(turn * 2.3)).toVar(), lx = lean(X, ROCK_LEAN), ly = lean(Y, ROCK_LEAN), lz = lean(Z, ROCK_LEAN);
    return { push: vec3(0, lx.y, lx.x.negate()).mul(w.x).add(vec3(ly.x.negate(), 0, ly.y.negate()).mul(w.y)).add(vec3(lz.x.negate(), lz.y, 0).mul(w.z)), high: X.z.mul(w.x).add(Y.z.mul(w.y)).add(Z.z.mul(w.z)), open: X.w.mul(w.x).add(Y.w.mul(w.y)).add(Z.w.mul(w.z)) };
  };
  const near = side(ROCK, 0), big = side(ROCK * 4.3, 0.37);
  return { push: near.push.mul(0.7).add(big.push.mul(0.7)), high: near.high.mul(0.45).add(big.high.mul(0.55)), open: near.open.mul(big.open.mul(0.45).add(0.55)), ledge: near.push.y.mul(0.45).add(big.push.y.mul(0.3)), near, big };
}

// ---------- snow ----------
const WIND = [Math.cos(0.7), Math.sin(0.7)];   // (which way it blows, over the ground)
// At q (world x, z). lean: how it slopes, as metres up a metre in x and in z; hollow: 0 to 1; crust: -1 to 1, fine.
export function snowGrain(q) {
  const [c, s] = WIND, turn = (a, b) => vec2(a.x.mul(b[0]).add(a.y.mul(b[1])), a.y.mul(b[0]).sub(a.x.mul(b[1]))), back = (a, b) => vec2(a.x.mul(b[0]).sub(a.y.mul(b[1])), a.y.mul(b[0]).add(a.x.mul(b[1])));
  const one = [c, s], two = [Math.cos(0.95), Math.sin(0.95)];
  const fine = at(snowTex, turn(q, one).div(SNOW)).toVar(), broad = at(snowTex, turn(q, two).div(SNOW * 5.3).add(0.29)).toVar();
  const much = smoothstep(0.3, 0.75, broad.z.add(broad.w.sub(0.5).mul(0.3))).mul(0.75).add(0.25);   // (some of it's smooth)
  return { lean: back(lean(fine, SNOW_LEAN), one).mul(much).add(back(lean(broad, SNOW_LEAN), two).mul(1.1)), hollow: smoothstep(0.52, 0.2, fine.z).mul(much).mul(0.6).add(smoothstep(0.5, 0.25, broad.z).mul(0.5)), crust: fine.w.mul(2).sub(1) };
}
