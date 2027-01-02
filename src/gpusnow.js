// Snow, worked out on the GPU:
//
//   SNOW MAP     baked once at load: for every spot on the run, the ground's height and how deep the
//                snow lies on it.
//   SNOW COVER   one mesh that follows the skier (fine near him, coarse far away) whose vertex
//                shader lifts it to ground + snow depth, pressed down by tracks and prints from the
//                trail map. The ground's own mesh takes over ~90 m out.
//   SNOWFALL     tens of thousands of flakes simulated by a compute shader: carried by the wind,
//                tossed by swirling turbulence and gusts, each with its own fall speed; they land
//                on the snow surface and are reborn above. (Where compute isn't available the
//                sprite flakes from gpufx.js stay.)
import * as THREE from 'three/webgpu';
import {
  Fn, vec2, vec3, vec4, float, int, ivec2, uniform, reference, attribute, textureLoad, textureLevel, positionGeometry, modelWorldMatrix, positionWorld, cameraPosition, mix, smoothstep, floor, fract, clamp, max, min, abs, exp, length, normalize, step, mod, varying, property, output, If, select, transformNormalToView, fwidth, sin, dFdx, dFdy, cross, positionView, cameraWorldMatrix, instancedArray, instanceIndex, hash, mx_noise_vec3, mx_noise_float, uv,
} from 'three/tsl';
import { sparkle, rockLook, SNOW_GRAIN, snowTone } from './gpumats.js';
import { snowGrain } from './grain.js';
import { SNOW_UNIFORMS } from './snow/look.js';
import { iceLook, iceShine } from './snow/ice.js';
import { lit } from './gpufx.js';
import { settleSnow, layOut } from './snow/settle.js';

// ---------- the snow map ----------
// A coarse map (2 m; 1 m where there's a banked track to draw) over everywhere he can ski to, and a fine
// patch (0.5 m) over each jump, so its lip stays sharp, and over a ravine. All in one texture, one above
// the other (a very long ravine in two halves, side by side: 4096 is as high as some phones go): ground height, snow depth, and in a ravine, bare rock (0 to 1; to 2, with no snow lying on it) or ice (0 to -1).
function bake(L, { x0, y0, s, nx, ny, row0, col0 }, data, W) {
  const V = L.ravine, G = V?.grids, plain = !L.layers && !L.run.features.length;
  // (Over a ravine it's the ravine's own grid, so there it's only to be copied.)
  if (G && plain && x0 === V.x0 && y0 === V.y0 && s === V.s && nx === V.nx && ny === V.ny) {
    for (let j = 0, q = 0; j < ny; j++) for (let i = 0, k = ((row0 + j) * W + col0) * 4; i < nx; i++, q++, k += 4) { data[k] = G.H[q]; data[k + 1] = G.D[q]; data[k + 2] = G.K[q] * (1 + (G.U ? G.U[q] : 0)) - G.I[q]; data[k + 3] = 1; }
    // (But for where a slab hangs over it, lips.js: that's snow, not the rock below. Only the squares with a slab in them need looking at.)
    for (const c of L.lips?.cells.keys() ?? []) {
      const [cx, cy] = c.split(',').map(Number), from = (c, o) => Math.max(0, Math.ceil((c * 4 - o) / s)), to = (c, o, n) => Math.min(n, Math.ceil(((c + 1) * 4 - o) / s));
      for (let j = from(cy, y0); j < to(cy, y0, ny); j++) for (let i = from(cx, x0); i < to(cx, x0, nx); i++) { const q = j * nx + i; if (G.K[q] && !L.rockAt(x0 + i * s, y0 + j * s)) data[((row0 + j) * W + col0 + i) * 4 + 2] = 0 - G.I[q]; }
    }
    return { x0, y0, s, nx, ny, row0, col0 };
  }
  const C = L.coarse, known = plain && V && x0 === C.x0 && y0 === C.y0 && s === C.s ? C.known : null;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * s, y = y0 + j * s, k = ((row0 + j) * W + col0 + i) * 4;
    data[k] = known && !V.inside(x, y) ? known[j * nx + i] : L.groundSurface(x, y);
    data[k + 1] = L.snowDepthAt(x, y);
    if (L.layers) { const f = L.run.frame(x, y); data[k + 2] = f.s; data[k + 3] = f.w; }   // (where that is along the run, for looking up its layers)
    else { const rock = L.rockAt(x, y); data[k + 2] = (rock && rock * (1 + L.bareAt(x, y))) - L.iceAt(x, y); data[k + 3] = L.ravine?.inside(x, y) ? 1 : 0; }   // (a ravine's snow lies as it is: see settle.js)
  }
  return { x0, y0, s, nx, ny, row0, col0 };
}
// (In a park, one long patch over the whole lane.)
function parkPatch(R) {
  const pts = []; for (let s = R.top; s <= R.finish; s += 10) for (const w of [-1, 1]) pts.push(R.at(s, w * (R.park.half + 1)));
  const S = 0.5, lo = (k) => Math.floor(Math.min(...pts.map((p) => p[k]))), hi = (k) => Math.ceil(Math.max(...pts.map((p) => p[k])));
  return { x0: lo(0), y0: lo(1), s: S, nx: (hi(0) - lo(0)) / S + 1, ny: (hi(1) - lo(1)) / S + 1 };
}
export function bakeSnowMap(L) {
  const R = L.run, { x0, y0, s: S, nx, ny } = L.coarse, PATCH = 77;
  const parts = [{ x0, y0, s: S, nx, ny }, ...(R.park ? [parkPatch(R)] : R.kickers.map((k) => ({ x0: Math.round(k.x) - 16, y0: Math.round(k.y) - 16, s: 0.5, nx: PATCH, ny: PATCH }))), ...(L.ravine ? [(({ x0, y0, s, nx, ny }) => ({ x0, y0, s, nx, ny }))(L.ravine)] : [])];
  const [W, H] = layOut(parts), data = new Float32Array(W * H * 4);
  // (On a mountain steeper than loose snow would lie on, it's stuck there all the same, or it would all come down.)
  const { height, radius, steepness } = L.course.mountain, repose = Math.max(0.7, L.layers || L.ravine ? (height * steepness) / radius + 0.3 : 0);
  let ms = 0;
  const [coarse, ...fine] = parts.map((p) => {
    const sec = bake(L, p, data, W);
    ms += settleSnow(data, W, sec, { repose, laid: !L.layers }).ms;   // (the snow settles: drifts on the wind, slides off the steep places)
    return sec;
  });
  console.log(`snow settled: ${ms} ms`);
  L.coarse.known = null; if (L.ravine) L.ravine.grids = null;   // (done with)
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  // What kind of snow it is (snow/layers.js), as he wears it: red ice, green loose.
  let layers = null;
  if (L.layers) {
    const Y = L.layers, t = new THREE.DataTexture(Y.look, Y.nw, Y.ns, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    layers = { tex: t, at: (s, w) => textureLevel(t, vec2(w.div(Y.dw).add(Y.nw / 2).div(Y.nw), s.add(0.5).div(Y.ns)), 0), update() { if (Y.dirty) { Y.dirty = false; t.needsUpdate = true; } } };
  }
  return { tex, coarse, fine, layers };
}

// Bilinear sample of the map at three.js (x, z) (world y = -z), by hand (float textures need
// not be filterable everywhere): a jump's fine patch inside its bounds, the coarse part beyond.
function mapSampler({ tex, coarse: C, fine }) {
  return (xz) => {
    const wx = xz.x, wy = xz.y.negate();
    const v4 = (P) => vec4(P.x0, P.y0, P.s, P.row0), v2 = (P) => vec3(P.nx, P.ny, P.col0);
    let o = v4(C), n = v2(C);
    for (const P of fine) {
      const inP = step(P.x0 + P.s, wx).mul(step(wx, P.x0 + (P.nx - 2) * P.s)).mul(step(P.y0 + P.s, wy)).mul(step(wy, P.y0 + (P.ny - 2) * P.s)).greaterThan(0.5);
      o = select(inP, v4(P), o); n = select(inP, v2(P), n);
    }
    const fx = clamp(wx.sub(o.x).div(o.z), 0, n.x.sub(1.001)), fy = clamp(wy.sub(o.y).div(o.z), 0, n.y.sub(1.001));
    const i = floor(fx), j = floor(fy), u = fx.sub(i), v = fy.sub(j);
    const at = (di, dj) => textureLoad(tex, ivec2(int(i).add(di).add(int(n.z)), int(j).add(dj).add(int(o.w))));
    return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
  };
}

// Snow heaped up in the trail map's G (×0.22 m): rims and clumps up to 1.5, more where sliding snow
// piles up (and below 0, snow that slid away).
const GMAX = 6;

// ---------- loose snow, live ----------
// Round Chuck, disturbed snow keeps moving after it's disturbed: wherever the snow surface (the
// settled snow, pressed down by prints and heaped up by rims, as the cover draws it) stands
// steeper than snow can hold, loose snow slides from the higher cell to the lower. The walls of
// a trench he ploughs slump into it, tall rims and flung clumps crumble, a dropped clump spreads,
// and snow knocked loose on a slope runs downhill.
//
// How much it holds depends on its age (the trail map's B: 1 where anything was just pressed or
// heaped, fading over half a minute, see makeRefill). Old snow has set: it's sticky and holds a
// steep wall. Freshly stirred-up snow is loose powder that barely sticks and slumps to about 36°.
// And snow that is already moving (A) keeps going down to a shallower slope (~27°) than it would
// start from: so a slide that starts on a slope runs on down it, carrying its freshness along,
// instead of stopping at the first cell. Steepness is judged on the surface smoothed over a few
// cells, so the small lumps in a rim survive and only real slopes give way.
//
// It works on the trail map itself, a pass that reads it and writes a copy, which is then copied
// back (so everything reading the trail map keeps reading the same texture). Each pass moves snow
// between each cell and its eight neighbours, in amounts worked out the same way from both sides,
// so none is made or lost. Snow that arrives in a pressed cell fills the print first, then heaps
// up; snow that leaves lowers the surface (G below 0), and what's left there can slide on. Only
// in a square ~26 m across round him, and only for a
// few seconds after something disturbed the snow.
function makeSlump(sample, trail, player) {
  const { size, res } = trail, texel = size / res;
  const PASSES = 2, RATE = 0.04, HALF = 13, R0 = 10, R1 = 12.5;   // (RATE: slow enough to see it slide, over a second or so)
  const rt = new THREE.RenderTarget(res, res, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  // (The trail map is drawn with v up and read top-down: a cell drawn at q is read at flip(q).
  // The pass draws a square round him, so a cell's own spot comes from where it's drawn.)
  const flip = (q) => vec2(q.x, float(1).sub(q.y));
  const q = positionWorld.xy, inv = 1 / res;
  const read = (t, di, dj) => textureLevel(t, flip(q.add(vec2(di * inv, dj * inv))), 0);
  // Where this cell is in the world: the copy of it (the map repeats every `size` m) nearest him.
  const near = (w, c) => w.add(floor(c.sub(w).div(size).add(0.5)).mul(size));
  const xz = vec2(near(q.x.mul(size), player.x), near(q.y.mul(size), player.y));
  const m = sample(xz), d = max(m.y, 0.05);
  // The settled snow's own slope, so it leans the right way on a hillside.
  const e = 0.5, base = (o) => { const s2 = sample(xz.add(o)); return s2.x.add(s2.y); };
  const gx = base(vec2(e, 0)).sub(base(vec2(-e, 0))).div(2 * e), gz = base(vec2(0, e)).sub(base(vec2(0, -e))).div(2 * e);
  // A cell's surface (relative to here), and how much of its snow is loose (heaped-up snow, and
  // unpressed snow above a thin clinging coat; pressed snow stays put).
  // (G below 0 is snow that slid away from here: dug out, not pressed, so what's left is as loose
  // as before. It refills like a print.)
  const gLo = d.div(-0.22);
  const surf = (t, di, dj) => gx.mul(di * texel).add(gz.mul(dj * texel)).sub(d.mul(clamp(t.x, 0, 1)).mul(0.85)).add(clamp(t.y, gLo, GMAX).mul(0.22));
  // (The settled snow under the surface only where something stirred it up itself, B near 1:
  // snow sliding through, which arrives less fresh, see `carried`, runs over it without digging
  // it out, or a slide would gouge a channel all the way down a slope.)
  const loose = (t) => clamp(t.y, 0, GMAX).mul(0.22).add(max(d.mul(float(1).sub(clamp(t.x, 0, 1).mul(0.85))).add(min(t.y, 0).mul(0.22)).mul(smoothstep(0.2, 0.03, t.x)).sub(0.05), 0).mul(smoothstep(0.7, 0.9, t.z)));
  // The 5×5 cells round this one, and the surface smoothed over 3×3 at each of the middle nine.
  const T = {}, H = {};
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { T[`${i},${j}`] = read(trail.texture, i, j); H[`${i},${j}`] = surf(T[`${i},${j}`], i, j); }
  const sm = (i, j) => { let sum = float(0); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) sum = sum.add(H[`${i + a},${j + b}`]); return sum.div(9); };
  const c = T['0,0'], hc = sm(0, 0), lc = loose(c).mul(0.125);
  let gain = float(0), moved = float(0), carried = c.z;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const n = T[`${di},${dj}`], hn = sm(di, dj);
    // What holds between the two: the fresher, and the more on the move, of the two decides (so
    // both cells agree on it).
    const fr = smoothstep(0, 0.6, max(c.z, n.z)), mv = max(c.w, n.w).mul(fr);
    const repose = mix(mix(float(0.95), float(0.72), fr), float(0.5), mv), cohesion = mix(float(0.07), float(0.006), fr);
    const lim = repose.mul(texel * Math.hypot(di, dj)).add(cohesion);
    // (Downhill on the surface itself, and on the smoothed surface too, so a lump doesn't count as
    // a slope; never on the smoothed surface alone, which can lean the other way: snow then ran
    // uphill into a cell that only looked lower, and grew spikes.)
    const hr = H['0,0'], hrn = H[`${di},${dj}`];
    const out = min(min(max(hr.sub(hrn).sub(lim), 0), max(hc.sub(hn).sub(lim), 0)).mul(RATE), lc);             // from here to there
    const inn = min(min(max(hrn.sub(hr).sub(lim), 0), max(hn.sub(hc).sub(lim), 0)).mul(RATE), loose(n).mul(0.125));   // from there to here
    gain = gain.add(inn).sub(out); moved = moved.add(inn).add(out);
    carried = max(carried, select(inn.greaterThan(1e-4), min(n.z, 0.6), float(0)));   // (arriving snow is loose too)
  }
  const fade = float(1).sub(smoothstep(R0, R1, length(xz.sub(player))));
  gain = gain.mul(fade);
  // Into the books: arriving snow fills the print first, then heaps up; leaving snow lowers it.
  const R = clamp(c.x, 0, 1), G = clamp(c.y, gLo, GMAX), up = max(gain, 0), down = max(gain.negate(), 0);
  const fill = min(up, R.mul(d).mul(0.85));
  const R2 = R.sub(fill.div(d.mul(0.85))), G2 = clamp(G.add(up.sub(fill).sub(down).div(0.22)), gLo, GMAX);
  // Moving: kept up while snow passes through, else it comes to rest in a fraction of a second.
  const W2 = max(c.w.mul(0.985), smoothstep(0.0002, 0.0016, moved.mul(fade)));
  // A square round him, drawn once for each copy of it the repeating map needs.
  const span = (2 * HALF) / size;
  const pass = (colorNode) => {
    const mat = new THREE.MeshBasicNodeMaterial({ blending: THREE.NoBlending, depthTest: false, depthWrite: false });
    mat.outputNode = colorNode;   // (written as is: as a colour, the dug-out snow's G below 0 came out as 0)
    const scene = new THREE.Scene(), geo = new THREE.PlaneGeometry(1, 1);
    for (let k = 0; k < 4; k++) { const quad = new THREE.Mesh(geo, mat); quad.scale.set(span, span, 1); quad.frustumCulled = false; scene.add(quad); }
    return scene;
  };
  const relax = pass(vec4(R2, G2, max(carried, c.z), W2));
  const back = pass(textureLevel(rt.texture, flip(q), 0));
  const cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  const place = (scene, u, v) => {
    // (One copy where he is; others across whichever edges of the map the square crosses.)
    const us = [u, u < span / 2 ? u + 1 : u > 1 - span / 2 ? u - 1 : null], vs = [v, v < span / 2 ? v + 1 : v > 1 - span / 2 ? v - 1 : null];
    let k = 0;
    for (const a of us) for (const b of vs) { const quad = scene.children[k++]; quad.visible = a !== null && b !== null; if (quad.visible) quad.position.set(a, b, 0); }
  };
  return (renderer) => {
    const u = ((player.value.x / size) % 1 + 1) % 1, v = ((player.value.y / size) % 1 + 1) % 1;
    place(relax, u, v); place(back, u, v);
    const prev = renderer.getRenderTarget();
    for (let i = 0; i < PASSES; i++) {
      renderer.setRenderTarget(rt); renderer.render(relax, cam);
      renderer.setRenderTarget(trail.rt); renderer.render(back, cam);
    }
    renderer.setRenderTarget(prev);
  };
}

// ---------- snow refilling prints ----------
// Fresh snow slowly fills every print and trench back in, and the wind wears heaps down. Not
// evenly: where it's sheltered (the deep drifts in the lee of things, see settle.js)
// snow piles in faster and the wind barely touches the heaps; out in the open, on the windswept
// spots with only a thin layer, prints fill slowly and heaps blow away. And it all fills faster
// while it snows hard. Stirred-up snow sets over about half a minute (B), and stops moving (A).
function makeRefill(sample, trail, player) {
  const { size } = trail;
  const q = positionWorld.xy, uDT = uniform(0), uFall = uniform(0.5);
  const near = (w, c) => w.add(floor(c.sub(w).div(size).add(0.5)).mul(size));
  const xz = vec2(near(q.x.mul(size), player.x), near(q.y.mul(size), player.y));
  const shelter = smoothstep(0.35, 0.8, sample(xz).y);
  const k = (rate) => float(1).sub(exp(uDT.mul(rate).negate()));
  const mat = trail.decayMat;
  mat.colorNode = vec4(k(mix(float(0.5), float(2.2), shelter).mul(uFall.mul(1.2).add(0.4))), k(mix(float(2.5), float(0.7), shelter)), k(6), k(400));
  mat.uniforms.uDT = uDT; mat.uniforms.uFall = uFall;
  mat.needsUpdate = true;
}

// ---------- the snow cover ----------
export function makeSnowCover(map, trail, { lite = false, rocky = false, pack = null, ice: iceTex = null, slide = null } = {}) {
  // Square grids nested round the player, each twice as coarse as the one inside it: 6 cm apart
  // round him, 2 m at the rim. Each moves with him in steps of two of its own cells, so every
  // vertex stands on a fixed spot in the world (on the snow map's own corners, from 1 m down), and
  // the shape they make holds still as he moves. (One warped grid that slid along with him changed
  // its shape where the ground is steep: the snow's edge along every wall flickered.)
  const H = lite ? 40 : 56, FINE = 1 / 16, LEVELS = 6, RIM = 92;   // (H: cells from the middle to the edge of each, a multiple of 4)
  const levels = [];
  for (let l = 0; l < LEVELS; l++) {
    const s = FINE * 2 ** l, h = l === LEVELS - 1 ? RIM / s : H, n = 2 * h + 1;
    const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), spacing = new Float32Array(n * n).fill(s);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const k = (b * n + a) * 3; pos[k] = (a - h) * s; pos[k + 2] = (b - h) * s; nor[k + 1] = 1; }
    // On the outer edge only every other vertex is used, those the next grid out has too, so there
    // are no cracks between them.
    const id = (a, b) => { if (a === 0 || a === 2 * h) b -= b % 2; if (b === 0 || b === 2 * h) a -= a % 2; return b * n + a; };
    // The hole where the finer grid lies: that can be one cell over either way, so there's a list of
    // triangles for each of the four cases, one after another. (Split along the same diagonal as
    // the ground: see L.terrainHeight.)
    const idx = [], starts = [];
    for (const [ox, oz] of l ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]]) {
      starts.push(idx.length);
      const x0 = h - H / 2 + ox, z0 = h - H / 2 + oz;
      for (let b = 0; b < 2 * h; b++) for (let a = 0; a < 2 * h; a++) {
        if (l && a >= x0 && a < x0 + H && b >= z0 && b < z0 + H) continue;
        const A = id(a, b), B = id(a + 1, b), C = id(a, b + 1), D = id(a + 1, b + 1);
        if (A !== C && C !== D && A !== D) idx.push(A, C, D);
        if (A !== D && D !== B && A !== B) idx.push(A, D, B);
      }
    }
    starts.push(idx.length);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    // How far apart the vertices are (m): the trail map is averaged over that much for the mesh's
    // shape (see trailSoft), else a print's edge running across the coarser grids is snapped to
    // them, a staircase of steps.
    g.setAttribute('aSpacing', new THREE.BufferAttribute(spacing, 1));
    g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    levels.push({ s, g, starts });
  }
  const player = uniform(new THREE.Vector2());
  const sample = mapSampler(map);
  const size = trail.size, tex = trail.texture;
  if (!pack && !/[?&]slump=0/.test(location.search)) trail.slump = makeSlump(sample, trail, player);
  makeRefill(sample, trail, player);
  const trailAt = (xz) => textureLevel(tex, vec2(xz.x.div(size), float(1).sub(xz.y.div(size))), 0);
  // The shape the mesh takes: the trail softened over a few centimetres, as loose snow slumps.
  // The walls of a print then lean a little, so the mesh follows them smoothly, without the
  // sawtooth a sheer cliff leaves between its vertices.
  // Where the vertices are farther apart than that, it's averaged over the gap between them (a
  // 3×3 tent), so an edge becomes a smooth ramp between vertices instead of steps along the grid.
  // (The pixels still shade every print's edge crisply, from the trail map itself.)
  // (Eased toward the next grid's spacing near each grid's edge, so they meet without a seam.)
  const xz = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz, own = attribute('aSpacing', 'float');
  const away = abs(xz.sub(player)), reach = own.mul(H);
  const gap = own.mul(clamp(max(away.x, away.y).sub(reach.mul(0.7)).div(reach.mul(0.3).sub(own.mul(2))), 0, 1).add(1));
  const sr = max(float(0.07), gap.mul(0.5));
  const trailSoft = (xz) => {
    let sum = trailAt(xz).mul(4);
    for (const [a, b, w] of [[1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]]) sum = sum.add(trailAt(xz.add(vec2(sr.mul(a), sr.mul(b)))).mul(w));
    return sum.div(16);
  };
  // The snow as its physics has it (snow/pack.js), over 60 m or so round him: how much higher it stands than
  // it's drawn here (x), how icy (y), how loose (z).
  const packAt = (p) => textureLevel(pack.tex, p.div(pack.size), 0), fadePack = (p) => float(1).sub(smoothstep(24, 30, length(p.sub(player))));
  const packSoft = (p) => {
    let sum = packAt(p).x.mul(4);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sum = sum.add(packAt(p.add(vec2(sr.mul(a), sr.mul(b)))).x);
    return sum.div(8).mul(fadePack(p));
  };
  const fadeFar = (xz) => smoothstep(60, 90, length(xz.sub(player)));
  const fadeTrail = (xz) => float(1).sub(smoothstep(22, 30, length(xz.sub(player))));
  // The smooth shape of the snow, for the vertex normal: taken a map cell apart, so the slope
  // eases across cells instead of jumping at their edges (that drew the grid as creases).
  // Footprints add their own slope per pixel, below.
  const base = (m, q) => m.x.add(m.y).sub(fadeFar(q).mul(m.y.add(0.35)));   // far away it tucks under the ground's own snow
  // (Taken farther apart out where the vertices are, so it's as smooth as the shape they make.)
  const e = max(float(1.0), gap);
  const round = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => { const q = xz.add(vec2(e.mul(a), e.mul(b))), m = sample(q).toVar(); return { h: base(m, q), sw: m.zw }; }); let [hL, hR, hD, hU] = round.map((r) => r.h);
  // Where snow has slid, or is sliding (snow/slide.js): how much higher it stands, and lumps in it, that travel with it.
  // (The lumps: noise carried along by the snow; two lots of it, taking turns, so it never gets drawn out into streaks. Once it's stopped, so must
  // they: half of each, for good. Taking turns still, the whole heap crawled about.)
  const churn = (q, S) => {
    const t = slide.time.mul(0.9), flow = vec2(S.z, S.w.negate()), going = smoothstep(0.3, 2, length(flow)), n = (k) => { const f = fract(t.add(k)); return mx_noise_float(vec3(q.sub(flow.mul(f.sub(0.5)).div(0.9)).mul(0.62), k * 17 + 3)).mul(mix(float(0.5), abs(f.sub(0.5)).mul(2).oneMinus(), going)); };
    return n(0).add(n(0.5)).mul(clamp(abs(S.x).mul(0.45), 0, 0.42));
  };
  const heaped = (q) => { const S = slide.read(q, true).toVar(); return S.x.add(churn(q, S)); };
  if (slide) { hL = hL.add(heaped(xz.add(vec2(e.negate(), 0)))); hR = hR.add(heaped(xz.add(vec2(e, 0)))); hD = hD.add(heaped(xz.add(vec2(0, e.negate())))); hU = hU.add(heaped(xz.add(vec2(0, e)))); }
  const objN = normalize(vec3(hL.sub(hR), e.mul(2), hD.sub(hU)));
  const m0 = sample(xz), ft0 = fadeTrail(xz), t0 = trailSoft(xz);
  const d0 = m0.y;
  const hSlid = slide ? heaped(xz) : float(0), hBase = m0.x.add(d0).add(hSlid).sub(fadeFar(xz).mul(d0.add(0.35)));   // (the surface before anything pressed into it)
  // Pressed down by prints (to 15% of the depth at most), pushed up by rims and mounds.
  // (G below 0: snow that slid away, see makeSlump.)
  const hP = pack ? packSoft(xz) : float(0);
  const hC = hBase.add(hP).sub(d0.max(0).mul(clamp(t0.r, 0, 1)).mul(0.85).mul(ft0)).add(clamp(t0.g, d0.max(0).div(-0.22), GMAX).mul(0.22).mul(ft0));
  // How pressed the snow is here, how heaped up, and how deep; and the normal (x and z, y rebuilt below).
  const vPack = varying(vec3(t0.r.mul(ft0), t0.g.mul(ft0), d0.max(0))), vNS = varying(vec2(objN.x, objN.z)), vRock = varying(m0.z);
  const vPress = vPack.x, vRim = vPack.y, vDepth = vPack.z;

  const mat = new THREE.MeshStandardNodeMaterial({ color: '#f7faff', roughness: 0.9 });
  mat.positionNode = vec3(positionGeometry.x, hC, positionGeometry.z);
  // Footprints shade per pixel: the trail's slope read straight from the map, added to the
  // smooth terrain normal from the vertices (crisp prints, whatever the mesh density).
  // Read smoothly (a cubic B-spline, from four filtered taps): plain filtering is flat within each
  // map texel, so its slope jumps at their edges, and a print's wall crossing the texels at a slant
  // lit up as a sawtooth of facets along it.
  const res = trail.res;
  const bspline = (p) => {
    const st = p.mul(res).sub(0.5), i = floor(st), f = st.sub(i), f2 = f.mul(f), f3 = f2.mul(f);
    const w0 = float(1).sub(f).pow(3).div(6), w1 = f3.mul(3).sub(f2.mul(6)).add(4).div(6);
    const w2 = f3.mul(-3).add(f2.mul(3)).add(f.mul(3)).add(1).div(6), w3 = f3.div(6);
    const g0 = w0.add(w1), g1 = w2.add(w3);
    const h0 = i.sub(0.5).add(w1.div(g0)).div(res), h1 = i.add(1.5).add(w3.div(g1)).div(res);
    const T = (x, y) => textureLevel(tex, vec2(x, y), 0);
    return T(h0.x, h0.y).mul(g0.x).add(T(h1.x, h0.y).mul(g1.x)).mul(g0.y).add(T(h0.x, h1.y).mul(g0.x).add(T(h1.x, h1.y).mul(g1.x)).mul(g1.y));
  };
  const pxH = (q) => { const t = bspline(vec2(q.x.div(size), float(1).sub(q.y.div(size)))); return clamp(t.g, vPack.z.div(-0.22), GMAX).mul(0.22).sub(clamp(t.r, 0, 1).mul(0.85).mul(vPack.z)); };
  const pe = 0.05, wq = positionWorld.xz, ftp = fadeTrail(wq);
  let gx = pxH(wq.add(vec2(pe, 0))).sub(pxH(wq.sub(vec2(pe, 0)))).div(2 * pe).mul(ftp);
  let gz = pxH(wq.add(vec2(0, pe))).sub(pxH(wq.sub(vec2(0, pe)))).div(2 * pe).mul(ftp);
  if (pack) {
    const c = pack.size / pack.tex.image.width, up = (x, z) => packAt(wq.add(vec2(x, z))).x, f = fadePack(wq).div(2 * c);
    gx = gx.add(up(c, 0).sub(up(-c, 0)).mul(f)); gz = gz.add(up(0, c).sub(up(0, -c)).mul(f));
  }
  const vN = vec3(vNS.x, float(1).sub(vNS.x.mul(vNS.x)).sub(vNS.y.mul(vNS.y)).max(0.04).sqrt(), vNS.y);
  // (Bare rock, on a course that has some.)
  const rock = rocky ? rockLook(positionWorld, vN, vRock.max(0), cameraWorldMatrix.mul(vec4(cross(dFdx(positionView), dFdy(positionView)), 0)).xyz) : null;
  // Ice, on a course that has some: how much of it there is here, what sort of loose snow, and how the ice looks (snow/ice.js).
  let ice = null, loose = null, lumps = null, sw = null, turn = null;
  if (iceTex) {
    // (Where that is along the run and across it, and how that changes in x and in z, so its streaks run down the run.)
    sw = map.layers ? varying(m0.zw) : vec2(wq.y, wq.x); turn = (a, b) => varying(b.sw.sub(a.sw).div(e.mul(2)).yx);
    const far = map.layers ? map.layers.at(sw.x, sw.y).xy : vec2(clamp(vRock.negate(), 0, 1), 0), y = pack ? mix(far, packAt(wq).yz, fadePack(wq)) : far;
    const grain = mx_noise_float(vec3(wq.mul(1.1), 3)); lumps = mx_noise_float(vec3(wq.mul(4.5), 7));
    ice = iceLook(iceTex, { p: sw.yx, dx: map.layers ? turn(round[0], round[1]) : vec2(1, 0), dz: map.layers ? turn(round[2], round[3]) : vec2(0, 1), n: vN, patchy: mx_noise_float(vec3(wq.mul(0.19), 11)) });
    ice.k = smoothstep(0.25, 0.8, y.x.add(ice.streak.mul(0.12)).add(grain.mul(0.14)).sub(ice.frost.mul(0.12))).toVar(); loose = smoothstep(0.2, 0.8, y.y.add(grain.mul(0.25)));
    gx = gx.add(ice.lean.x.mul(ice.k)); gz = gz.add(ice.lean.y.mul(ice.k));
  }
  // (And its broken lumps, close up. Rock with enough snow heaped over it is snow.)
  const slid = slide ? slide.read(wq).toVar() : null;
  if (slide) {
    const rough = Fn(() => {
      const g = vec2(0).toVar(), k = clamp(abs(slid.x).mul(1.6), 0, 1).toVar();
      If(k.greaterThan(0.02), () => { const c = 0.12, f = fract(slide.time.mul(0.9)), at = wq.sub(vec2(slid.z, slid.w.negate()).mul(f.sub(0.5)).div(0.9)), n = (a, b) => { const p = at.add(vec2(a, b)), v = mx_noise_float(vec3(p.mul(1.7), 5)); return v.abs().add(mx_noise_float(vec3(p.mul(4.1), 9)).mul(0.35)); }, h = n(0, 0); g.assign(vec2(n(c, 0).sub(h), n(0, c).sub(h)).div(c).mul(k).mul(0.24)); });
      return g;
    })();
    gx = gx.add(rough.x); gz = gz.add(rough.y);
    const bury = smoothstep(0.1, 0.4, slid.x).oneMinus(); if (rock) rock.k = rock.k.mul(bury).toVar(); if (ice) ice.k = ice.k.mul(bury).toVar();
  }
  // What the wind has left on the snow (grain.js), where nothing's been over it since; and where a piste machine has, what that
  // leaves: fine ridges all down the run, and an edge between one pass and the next.
  const smoothed = float(1).sub(smoothstep(0.22, 0.3, vDepth)), fresh = clamp(vPress, 0, 1).oneMinus().mul(ice ? ice.k.oneMinus() : float(1)).toVar(), grain = snowGrain(wq);
  const worn = fresh.mul(smoothed.mul(0.6).oneMinus()).mul(slid ? clamp(abs(slid.x).mul(2), 0, 0.8).oneMinus() : float(1)).mul(SNOW_GRAIN).toVar();
  gx = gx.add(grain.lean.x.mul(worn)); gz = gz.add(grain.lean.y.mul(worn));
  let lane = null;
  if (sw && map.layers) {
    const RIDGE = 0.12, PASS = 3.7, w = sw.y, ph = w.div(RIDGE), see = smoothstep(0.42, 0.12, fwidth(ph)), q = fract(w.div(PASS).add(0.5)).sub(0.5), from = q.abs().sub(0.5).abs().mul(PASS), wide = fwidth(w).max(0.03);
    const kept = fresh.mul(smoothed).mul(loose.mul(0.85).oneMinus()).mul(smoothstep(-0.5, 0.15, lumps.mul(0.5).add(grain.crust.mul(0.2)).add(mx_noise_float(vec3(wq.mul(0.23), 21))))).toVar();
    const up = sin(ph.mul(6.2832)).mul(0.27).mul(see).add(smoothstep(wide.mul(2).add(0.05), 0, from).mul(q.sign()).mul(-0.4)).mul(kept), dx = turn(round[0], round[1]).x, dz = turn(round[2], round[3]).x;
    gx = gx.add(up.mul(dx)); gz = gz.add(up.mul(dz));
    // (One pass up the hill, the next one down it: each lies its own way to the light.)
    lane = { kept, tone: smoothstep(-0.04, 0.04, sin(w.div(PASS).mul(3.14159).add(1.5708))).sub(0.5).mul(kept), dark: smoothstep(wide.mul(2).add(0.07), 0, from).mul(kept) };
  }
  const objNormal = normalize(vN.div(vN.y.max(0.2)).sub(vec3(gx, 0, gz)));
  mat.normalNode = transformNormalToView(rock ? normalize(mix(objNormal, vN.add(rock.bump), rock.k)) : objNormal);
  // The cut sides of prints and trenches: snow seen side-on, a little bluer and dimmer than the top.
  const cut = smoothstep(0.8, 3.0, length(vec2(gx, gz)));
  const wp = positionWorld;
  const pr = clamp(vPress, 0, 1);
  // Where it's packed thin (the jumps), a little greyer than the powder.
  const packed = float(1).sub(smoothstep(0.22, 0.3, vDepth));
  let col = vec3(0.97, 0.98, 1.0).mul(mix(vec3(1), vec3(0.86, 0.88, 0.94), packed.mul(0.6)));
  col = col.mul(mix(vec3(1), snowTone(grain), worn)); if (lane) col = col.mul(lane.tone.mul(0.055).add(1)).mul(mix(vec3(1), vec3(0.89, 0.92, 0.965), lane.dark));
  col = mix(col, vec3(0.52, 0.62, 0.86), pr.mul(0.85)).mul(float(1).sub(pr.mul(0.25))).mul(clamp(vRim, 0, 1).mul(0.06).add(1));
  col = mix(col, col.mul(vec3(0.84, 0.89, 0.98)), cut.mul(0.7));
  if (rock) col = mix(col, rock.color, rock.k);
  mat.roughnessNode = float(0.9);
  let glint = float(1);
  if (ice) {
    col = mix(col, vec3(1.0, 1.0, 1.0).mul(lumps.mul(0.1).add(0.96)), loose.mul(float(1).sub(pr)));
    col = mix(col, ice.color, ice.k);
    mat.roughnessNode = mix(float(0.9), ice.rough, ice.k);
    glint = float(1).sub(ice.k.mul(0.6));
  }
  mat.colorNode = col;
  if (new URLSearchParams(location.search).has('snowdbg')) { mat.colorNode = vec3(vPress, vRim, varying(fadeTrail(xz))); mat.emissiveNode = mat.colorNode; }
  else mat.emissiveNode = sparkle(wp, glint.mul(rock ? pr.oneMinus().mul(rock.k.oneMinus()) : pr.oneMinus()).mul(mix(float(1), float(0.25), reference('value', 'float', SNOW_UNIFORMS.uNight))));
  if (ice) {
    const shine = iceShine(objNormal, ice.frost, normalize(vN.div(vN.y.max(0.2)).sub(vec3(ice.lean.x, 0, ice.lean.y).mul(3))), vN), k = rock ? ice.k.mul(rock.k.oneMinus()) : ice.k;
    mat.emissiveNode = mat.emissiveNode.add(shine.sky.mul(k));
    // (The sun flashes off it only where it's not in the shade: that comes out of the lighting, so it's added after.)
    const lit = property('vec3', 'iceLit');
    mat.receivedShadowNode = Fn(([s]) => { lit.assign(vec3(s)); return s; });
    mat.outputNode = vec4(output.rgb.add(shine.sun.mul(k).mul(lit)), output.a);
  }
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;

  const group = new THREE.Group();
  for (const l of levels) {
    l.mesh = new THREE.Mesh(l.g, mat); l.mesh.frustumCulled = false; l.mesh.receiveShadow = true;
    group.add(l.mesh);
  }
  let ticks = 0;
  const update = (px, pz) => {
    // Centred on the player (not the camera: swinging the camera round him would change the snow).
    player.value.set(px, pz);
    if (map.layers && ++ticks % 20 === 0) map.layers.update();
    levels.forEach(({ s, g, starts, mesh }, l) => {
      const at = (v, step) => Math.floor(v / step) * step, x = at(px, 2 * s), z = at(pz, 2 * s);
      mesh.position.set(x, 0, z);
      // Which way over the finer grid is, so its hole goes there.
      const v = l ? Math.round((at(px, s) - x) / s) + 2 * Math.round((at(pz, s) - z) / s) : 0;
      g.setDrawRange(starts[v], starts[v + 1] - starts[v]);
    });
  };
  update(0, 0);
  return { mesh: group, update };
}

// ---------- snowfall on the GPU ----------
// U: the uniforms of the game's main flake set (time, wind, gust, camera, box, how much is falling).
export function makeComputeSnow(map, U, { count = 60000 } = {}) {
  const pos = instancedArray(count, 'vec3'), vel = instancedArray(count, 'vec3');
  const uTime = reference('value', 'float', U.uTime), uGust = reference('value', 'float', U.uGust), uFall = reference('value', 'float', U.uFall);
  const uCam = reference('value', 'vec3', U.uCam), uWind = reference('value', 'vec3', U.uWind), uVel = reference('value', 'vec3', U.uVel);   // (how far the wind has blown; how fast it blows now)
  const box = vec3(80, 46, 80), dt = uniform(0.016);
  const sample = mapSampler(map);
  const idx = float(instanceIndex);
  const rnd = (k) => hash(idx.mul(1.37).add(k));
  const init = Fn(() => {
    pos.element(instanceIndex).assign(uCam.add(vec3(rnd(1), rnd(2), rnd(3)).sub(0.5).mul(box)));
    vel.element(instanceIndex).assign(vec3(0));
  })().compute(count);
  const update = Fn(() => {
    const p = pos.element(instanceIndex), v = vel.element(instanceIndex);
    const h0 = rnd(0), fall = h0.mul(0.9).add(0.55);
    // Swirling turbulence that drifts with the wind, stronger in gusts.
    const turb = mx_noise_vec3(p.mul(0.09).add(vec3(uTime.mul(0.15), uTime.mul(0.05), 0)).sub(uWind.mul(0.06))).mul(uGust.mul(2.2).add(0.7));
    const target = uVel.mul(rnd(7).mul(0.35).add(0.7)).add(turb).add(vec3(0, fall.negate(), 0));
    v.assign(v.add(target.sub(v).mul(float(1).sub(exp(dt.mul(-2.5))))));
    p.assign(p.add(v.mul(dt)));
    // Keep each flake within the box round the camera (wrap sideways).
    const rel = p.sub(uCam);
    p.x.assign(uCam.x.add(mod(rel.x.add(box.x.mul(0.5)), box.x).sub(box.x.mul(0.5))));
    p.z.assign(uCam.z.add(mod(rel.z.add(box.z.mul(0.5)), box.z).sub(box.z.mul(0.5))));
    // Landed on the snow (or fell out of the box): born again up top.
    const m = sample(p.xz), ground = m.x.add(m.y);
    If(p.y.lessThan(ground).or(p.y.lessThan(uCam.y.sub(box.y.mul(0.5)))), () => {
      p.assign(vec3(uCam.x.add(rnd(fract(uTime.mul(0.37)).mul(977).add(11)).sub(0.5).mul(box.x)), uCam.y.add(box.y.mul(0.5)), uCam.z.add(rnd(fract(uTime.mul(0.29)).mul(911).add(23)).sub(0.5).mul(box.z))));
      v.assign(vec3(0));
    });
  })().compute(count);

  const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  mat.positionNode = pos.toAttribute();
  const k = hash(float(instanceIndex).add(31));
  mat.scaleNode = float(0.03).add(k.mul(0.035)).add(k.pow(10).mul(0.05));
  const d = length(uv().sub(0.5));
  const shown = step(hash(float(instanceIndex).add(53)), uFall);
  const depthCam = length(positionWorld.sub(cameraPosition));
  mat.colorNode = lit(vec3(1), pos.toAttribute());
  mat.opacityNode = smoothstep(0.5, 0.12, d).mul(shown).mul(0.75).mul(smoothstep(0.3, 1.5, depthCam));
  const sprite = new THREE.Sprite(mat);
  sprite.count = count; sprite.frustumCulled = false;
  let inited = false;
  return {
    mesh: sprite,
    update(renderer, delta) {
      if (!inited) { renderer.compute(init); inited = true; }
      dt.value = Math.min(delta, 0.05);
      renderer.compute(update);
    },
  };
}
