// The snow's physics, as it runs on the graphics card (pack.js sets it going, and says what it's all for).
// All in three.js's coordinates: x and z along the ground, y up; metres, seconds, kilograms.
export const N = 512, CELL = 0.125, SIDE = 208, TOOLS = 14, PROBES = 27, BUCKETS = 16384, SLOTS = 4, LID = 1.8;   // (cells a side in all, how big each is, and how many a side are worked on round him; and no heap's ever higher than LID, m, over the snow as it lay)

const COMMON = /* wgsl */`
const N = ${N}; const CELL = ${CELL}; const SIDE = ${SIDE}u; const BUCKETS = ${BUCKETS}u; const SLOTS = ${SLOTS}u; const LID = ${LID};
// How dense each layer is (kg/m3): powder, settled, firm, ice. And how hard it must be pressed (kPa) before it
// gives and packs down into the next: Goswami et al.'s threshold, which grows with e^(density / 100).
const RHO = vec4f(100., 220., 400., 880.);
const HOLDS = vec4f(1., 3.32, 20.1, 2440.);
struct Tool { a: vec4f, b: vec4f, v: vec4f }   // one end (and radius), the other (and kind: 1 a ski, 2 his body, 3 only in the grains' way), its speed (and how hard it presses, kPa)
struct World {
  me: vec4f,      // where he is; and the time step
  wind: vec4f,    // and gravity
  n: vec4u,       // how many tools; frame; grains; is it a new frame (1) or a later step of the same one (0)
  more: vec4f,    // how long the whole frame is
  corner: vec4i,  // the first cell of the square worked on; his own cell
  tools: array<Tool, ${TOOLS}>,
  probes: array<vec4f, ${PROBES}>,
}
@group(0) @binding(0) var<uniform> W: World;
fn wrap(c: vec2i) -> vec2u { return vec2u(((c % N) + N) % N); }
fn cellOf(c: vec2i) -> u32 { let q = wrap(c); return q.y * u32(N) + q.x; }
fn thick(m: vec4f) -> f32 { return dot(m, 1. / RHO); }
fn icy(m: vec4f) -> f32 { return smoothstep(55., 125., m.w); }
fn rand(s: u32) -> f32 { var h = s * 747796405u + 2891336453u; h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; return f32((h >> 22u) ^ h) / 4294967295.; }
// The nearest way from p to the segment a-b, seen from above: how far along it, 0 to 1.
fn alongIt(p: vec2f, a: vec2f, b: vec2f) -> f32 { let d = b - a; return clamp(dot(p - a, d) / max(dot(d, d), 1e-6), 0., 1.); }
`;

// ---------- new ground ----------
// The map covers the 64 m round him, and repeats: as he goes, the cells he's left behind are used again for
// what's coming up, with the snow as it lies there, from the course (snow/layers.js) or, off it, as deep as it is.
export const RENEW = COMMON + /* wgsl */`
struct Patch { o: vec4f, n: vec4f }
struct Course { count: vec4f, grid: vec4f, patches: array<Patch, 24> }   // (patches of the snow map, and is it a ravine; the layers' grid: along, across, cell across, on or not)
@group(0) @binding(1) var<storage, read_write> mass: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> velA: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> base: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> tile: array<u32>;
@group(0) @binding(5) var<storage, read_write> drop: array<vec2u>;
@group(0) @binding(6) var<storage, read> layers: array<vec4f>;
@group(0) @binding(7) var<uniform> C: Course;
@group(0) @binding(8) var map: texture_2d<f32>;
@group(0) @binding(9) var out: texture_storage_2d<rgba16float, write>;
fn ground(p: vec2f) -> vec4f {
  var k = 0;
  for (var i = 1; i < i32(C.count.x); i++) { let q = C.patches[i]; let g = (p - q.o.xy) / q.o.z; if (g.x > 1. && g.y > 1. && g.x < q.n.x - 2. && g.y < q.n.y - 2.) { k = i; } }
  let q = C.patches[k]; let g = clamp((p - q.o.xy) / q.o.z, vec2f(0.), q.n.xy - 1.001); let i = vec2i(floor(g)); let f = fract(g); let r = vec2i(i32(q.n.z), i32(q.o.w));
  return mix(mix(textureLoad(map, i + r, 0), textureLoad(map, i + r + vec2i(1, 0), 0), f.x), mix(textureLoad(map, i + r + vec2i(0, 1), 0), textureLoad(map, i + r + vec2i(1, 1), 0), f.x), f.y);
}
fn layerAt(s: f32, w: f32) -> vec4f {
  let g = vec2f(s, w / C.grid.z + (C.grid.y - 1.) / 2.); if (g.x < 0. || g.y < 0. || g.x >= C.grid.x - 1. || g.y >= C.grid.y - 1.) { return vec4f(0., 0., 0.12, 0.); }
  let i = vec2u(floor(g)); let f = fract(g); let n = u32(C.grid.y); let k = i.x * n + i.y;
  return mix(mix(layers[k], layers[k + 1u], f.y), mix(layers[k + n], layers[k + n + 1u], f.y), f.x);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let q = vec2i(id.xy); let c = q + N * vec2i(round(vec2f(W.corner.zw - q) / f32(N)));   // (which of its copies is nearest him)
  let t = (c - q) / N; let key = 0x80000000u | (u32(t.x & 0x7fff) << 16u) | u32(t.y & 0xffff);
  let k = id.y * u32(N) + id.x; if (tile[k] == key) { return; }
  let p = (vec2f(c) + 0.5) * CELL; let g = ground(vec2f(p.x, -p.y));
  let packed = C.grid.w * (1. - smoothstep(0.11, 0.3, g.y));
  let iced = C.count.y * clamp(-g.z, 0., 1.);   // (in a ravine the map says where it's ice)
  let lay = mix(mix(vec4f(0.4, 0.3, 0.3, 0.) * g.y, layerAt(g.z, g.w), packed), vec4f(0.006, 0.004, 0.02, max(0.14, g.y)), iced);
  let m = lay * RHO;
  tile[k] = key; mass[k] = m; velA[k] = vec4f(0., 0., 1., 0.); drop[k] = vec2u(0u);
  // (The surface as it's drawn; and how thick the snow is for that. On a packed course the loose snow lies on top of what's drawn.)
  let over = packed * (lay.x + lay.y);
  base[k] = vec4f(g.x + g.y, thick(m) - over, max(packed, iced), 0.);
  textureStore(out, id.xy, vec4f(over, icy(m) * (1. - smoothstep(0.012, 0.05, over)) * max(packed, iced), smoothstep(0.035, 0.13, over) * packed, 0.));
}`;

// ---------- a slide comes through ----------
// The slide itself, all of it, is slide.js's. Where it runs over the snow round him it lifts the surface by as much as it's deep,
// cuts the snow under it loose and takes that along, and throws grains up off its top.
export const SLIDE = COMMON + /* wgsl */`
@group(0) @binding(1) var<storage, read_write> mass: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> velA: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> base: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> pos: array<vec4f>;
struct Grain { v: vec4f, i: vec4f }
@group(0) @binding(5) var<storage, read_write> grains: array<Grain>;
@group(0) @binding(6) var<storage, read_write> tally: array<atomic<i32>>;
@group(0) @binding(7) var slide: texture_2d<f32>;
@group(0) @binding(8) var<uniform> A: vec4f;   // where its corner is (x, y), how many squares a side, is there any
fn at(p: vec2f) -> vec4f {
  let g = p - A.xy - 0.5; if (A.w < 0.5 || g.x < 0. || g.y < 0. || g.x > A.z - 2. || g.y > A.z - 2.) { return vec4f(0.); }
  let i = vec2i(floor(g)); let f = fract(g);
  return mix(mix(textureLoad(slide, i, 0), textureLoad(slide, i + vec2i(1, 0), 0), f.x), mix(textureLoad(slide, i + vec2i(0, 1), 0), textureLoad(slide, i + vec2i(1, 1), 0), f.x), f.y);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= SIDE || id.y >= SIDE) { return; }
  let c = W.corner.xy + vec2i(id.xy); let k = cellOf(c); let p = (vec2f(c) + 0.5) * CELL; let S = at(vec2f(p.x, -p.y)); let b = base[k];
  base[k] = vec4f(b.x + S.x - b.w, b.yz, S.x);
  if (S.y < 0.03) { return; }
  let vel = vec2f(S.z, -S.w); let speed = length(vel); let deep = clamp(S.y / 0.3, 0., 1.); let v = velA[k];
  velA[k] = vec4f(mix(v.xy, vel, deep * 0.35), v.z * (1. - deep), v.w);
  let seed = k * 37u + W.n.y * 6151u; if (speed < 2. || rand(seed) > speed * deep * W.more.x * 0.055) { return; }
  var m = mass[k]; let have = (m.x + m.y) * CELL * CELL; let kg = min(have * 0.5, 0.02 + 0.05 * rand(seed + 1u)); if (kg < 0.004) { return; }
  m = vec4f(m.xy * (1. - kg / have), m.zw); mass[k] = m;
  let j = u32(atomicAdd(&tally[0], 1)) % W.n.z; let r = clamp(pow(kg / (4.19 * 260.), 1. / 3.), 0.012, 0.05); let top = b.x + S.x - b.w + thick(m) - b.y;
  pos[j] = vec4f(p.x, top + r + 0.1, p.y, r);
  grains[j] = Grain(vec4f(vel.x * 1.05 + (rand(seed + 2u) - 0.5) * speed * 0.5, 1. + rand(seed + 3u) * min(6., speed * 0.45), vel.y * 1.05 + (rand(seed + 4u) - 0.5) * speed * 0.5, kg), vec4f(0., 0., r, 0.));
}`;

// ---------- skis and falling grains meet the snow that's lying ----------
export const PRESS = COMMON + /* wgsl */`
@group(0) @binding(1) var<storage, read_write> mass: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> velA: array<vec4f>;
@group(0) @binding(3) var<storage, read> base: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> drop: array<array<atomic<u32>, 2>>;
@group(0) @binding(5) var<storage, read_write> pos: array<vec4f>;
struct Grain { v: vec4f, i: vec4f }
@group(0) @binding(6) var<storage, read_write> grains: array<Grain>;
@group(0) @binding(7) var<storage, read_write> tally: array<atomic<i32>>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= SIDE || id.y >= SIDE) { return; }
  let c = W.corner.xy + vec2i(id.xy); let k = cellOf(c); var m = mass[k]; var v = velA[k]; let b = base[k]; let dt = W.more.x;
  // What's landed here since: loose, and no part of any slab.
  let fell = vec2f(f32(atomicExchange(&drop[k][0], 0u)), f32(atomicExchange(&drop[k][1], 0u))) * (1e-5 / (CELL * CELL));
  if (fell.x + fell.y > 0.) { let was = m.x + m.y; m = vec4f(m.xy + fell, m.zw); v.z *= was / max(1e-6, m.x + m.y); }
  let p = (vec2f(c) + 0.5) * CELL;
  if (W.n.w == 1u) { for (var i = 0u; i < W.n.x; i++) {
    let T = W.tools[i]; if (T.b.w > 2.5) { continue; }
    let t = alongIt(p, T.a.xz, T.b.xz); let q = mix(T.a.xyz, T.b.xyz, t); let far = distance(p, q.xz); let r = T.a.w;
    let on = 1. - smoothstep(max(0., r - CELL * 0.5), r + CELL * 0.5, far); if (on <= 0.) { continue; }
    let top = b.x + thick(m) - b.y; let sole = select(q.y, q.y - sqrt(max(0., r * r - far * far)), T.b.w > 1.5);
    if (sole > top + 0.08) { continue; }
    let P = T.v.w; let vel = T.v.xz; let speed = length(vel);
    // Squeezed: each layer that can't bear it packs down into the next. (Firm snow turns to ice only pressed hard, and
    // little by little: so ice comes where everyone leans on the same turn.)
    let give = clamp((P - HOLDS) / HOLDS, vec4f(0.), vec4f(1.)) * on;
    let a = m.x * give.x; let s = (m.y + a) * give.y * 0.8; let f = min(m.z, m.z * clamp((P - HOLDS.z) / HOLDS.z, 0., 1.) * on * dt * 1.2);
    m = vec4f(m.x - a, m.y + a - s, m.z + s - f, m.w + f);
    // Cut: how far it's moved across itself is what it scrapes off; straight along, a ski hardly stirs it.
    let len = T.b.xz - T.a.xz; let ax = select(vec2f(0.), normalize(len), T.b.w < 1.5 && dot(len, len) > 1e-4);
    let along = dot(vel, ax) * ax; let across = vel - along; let skid = length(across);
    let cut = on * clamp((skid * 1.3 + length(along) * 0.05) * dt / (2. * r), 0., 0.85);
    let shaved = vec2f(min(m.z, on * skid * dt * 0.10 * P), min(m.w, on * skid * dt * 0.02 * P));
    let up = m.xy * cut; let off = up.x + up.y + shaved.x + shaved.y; m = vec4f(m.xy - up, m.zw - shaved);
    if (on > 0.3) { v.z = min(v.z, 1. - clamp(cut * 6. + give.y, 0., 1.)); }
    let kg = off * CELL * CELL;
    if (speed > 2.5 && kg > 1e-5) {
      // Off it flies, as grains: a few to a cell, thrown the way it was scraped.
      let want = kg / 0.012; let seed = k * 31u + W.n.y * 7919u + i * 101u; let many = min(5u, u32(want + rand(seed)));
      if (many == 0u) { m.x += off; } else { for (var g = 0u; g < many; g++) {
        let e = seed + g * 13u; let one = kg / f32(many); let j = u32(atomicAdd(&tally[0], 1)) % W.n.z; let r0 = clamp(pow(one / (4.19 * mix(130., 420., rand(e + 9u))), 1. / 3.), 0.009, 0.045);
        let kick = 0.4 + 0.9 * rand(e + 1u); let fan = (vec2f(rand(e + 2u), rand(e + 3u)) - 0.5) * (1. + speed * 0.09);
        let fly = across * kick * 0.9 + along * 0.2 * rand(e + 4u) + fan;
        pos[j] = vec4f(p.x + (rand(e + 5u) - 0.5) * CELL, top + r0 + 0.05 * rand(e + 6u), p.y + (rand(e + 7u) - 0.5) * CELL, r0);
        grains[j] = Grain(vec4f(fly.x, 0.5 + (0.3 + 0.45 * rand(e + 8u)) * min(9., skid * 0.8 + speed * 0.06), fly.y, one), vec4f(0., 0., r0, 0.));
      } }
    } else if (off > 0.) { m.x += off; v = vec4f(mix(v.xy, vel * 0.8, min(1., cut * 2.)), 0., v.w); }
    // His body shoves what it doesn't throw.
    if (T.b.w > 1.5) { let sunk = clamp((top - sole) / 0.25, 0., 1.) * on; v = vec4f(mix(v.xy, vel * 0.8, sunk * 0.6), v.z * (1. - sunk), v.w); }
  } }
  mass[k] = m; velA[k] = v;
}`;

// ---------- the snow that's lying: does it hold, or slide? ----------
// What's loose or barely settled lies on what's firm. The hill pulls it down; friction, and what bond it has with the
// snow under it (hardly any, on ice), hold it. Past that it breaks away; and where a slab lies on ice, its breaking
// pulls its neighbours loose too. Once sliding, it slides as long as the hill pulls harder than it rubs.
export const FORCE = COMMON + /* wgsl */`
@group(0) @binding(1) var<storage, read> mass: array<vec4f>;
@group(0) @binding(2) var<storage, read> velA: array<vec4f>;
@group(0) @binding(3) var<storage, read> base: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> velB: array<vec4f>;
fn top(c: vec2i) -> f32 { let k = cellOf(c); return base[k].x + thick(mass[k]) - base[k].y; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= SIDE || id.y >= SIDE) { return; }
  let c = W.corner.xy + vec2i(id.xy); let k = cellOf(c); let m = mass[k]; var v = velA[k]; let dt = W.me.w; let G = W.wind.w;
  let loose = m.x + m.y;
  let edge = min(min(id.x, id.y), min(SIDE - 1u - id.x, SIDE - 1u - id.y));
  if (loose < 0.02 || edge < 2u) { velB[k] = vec4f(0., 0., v.z, 0.); return; }
  let g = vec2f(top(c + vec2i(1, 0)) - top(c - vec2i(1, 0)), top(c + vec2i(0, 1)) - top(c - vec2i(0, 1))) / (2. * CELL);
  let steep = length(g); let q = sqrt(1. + steep * steep); let ice = icy(m); let speed = length(v.xy);
  let press = G * loose / q; let pull = press * steep;
  if (ice > 0.3 && steep > 0.7 && v.z > 0.05) {
    var going = 0.; for (var i = 0; i < 4; i++) { let n = velA[cellOf(c + select(vec2i((i - 1) * 2 - 3, 0), vec2i(0, i * 2 - 1), i < 2))]; going = max(going, step(n.z, 0.1)); }
    v.z *= 1. - going;   // (the crack runs through it a square a step: about 15 m/s)
  }
  let bond = mix(620., 330., ice) * v.z;
  // (Whatever's lain there undisturbed has stood up to everything so far.)
  if (speed < 0.03 && (v.z > 0.95 || pull < 0.78 * press + bond)) { velB[k] = vec4f(0., 0., min(1., v.z + dt * 0.04), 0.); return; }
  // (However steep, it's pushed back at least as hard as on a slope of 50 degrees. By the slope alone, a heap pushed back less the steeper
  // it stood: once past that, whatever ran into it stayed, and it shot up into the sky.)
  var u = v.xy - G * g / (1. + min(steep * steep, 1.7)) * dt; let s = length(u);
  let rub = (mix(0.5, 0.3, ice) * G / q + 0.35 * s * s) * dt;
  u *= max(0., s - rub) / max(s, 1e-5);
  let most = 0.42 * CELL / dt; u *= min(1., most / max(length(u), 1e-5));
  velB[k] = vec4f(u, v.z * exp(-dt * 20.), 1.);
}`;

// What crosses each cell's far edges in a step, taken from whichever side it comes from.
export const FLUX = COMMON + /* wgsl */`
@group(0) @binding(1) var<storage, read> mass: array<vec4f>;
@group(0) @binding(2) var<storage, read> velB: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> flux: array<vec4f>;
@group(0) @binding(4) var<storage, read> base: array<vec4f>;
fn top(k: u32) -> f32 { return base[k].x + thick(mass[k]) - base[k].y; }
// (Uphill, or up onto a heap, only as far as its speed takes it.)
fn over(v: f32, a: u32, b: u32) -> vec2f {
  let go = clamp(v * W.me.w / CELL, -0.24, 0.24); let src = select(b, a, go > 0.); let dst = select(a, b, go > 0.);
  return go * mass[src].xy * clamp((top(src) - top(dst) + v * v / (2. * W.wind.w)) / 0.04 + 1., 0., 1.);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= SIDE || id.y >= SIDE) { return; }
  let c = W.corner.xy + vec2i(id.xy); let k = cellOf(c); let l = u32(cellOf(c + vec2i(1, 0))); let t = cellOf(c + vec2i(0, 1));
  if (id.x == SIDE - 1u || id.y == SIDE - 1u) { flux[k] = vec4f(0.); return; }
  flux[k] = vec4f(over(0.5 * (velB[k].x + velB[l].x), k, l), over(0.5 * (velB[k].y + velB[t].y), k, t));
}`;
export const MOVE = COMMON + /* wgsl */`
@group(0) @binding(1) var<storage, read_write> mass: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> velA: array<vec4f>;
@group(0) @binding(3) var<storage, read> velB: array<vec4f>;
@group(0) @binding(4) var<storage, read> flux: array<vec4f>;
@group(0) @binding(5) var<storage, read> base: array<vec4f>;
@group(0) @binding(6) var out: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= SIDE || id.y >= SIDE) { return; }
  let c = W.corner.xy + vec2i(id.xy); let k = cellOf(c); var m = mass[k]; let v = velB[k];
  let l = cellOf(c - vec2i(1, 0)); let t = cellOf(c - vec2i(0, 1)); let r = cellOf(c + vec2i(1, 0)); let u = cellOf(c + vec2i(0, 1));
  let L = select(flux[l].xy, vec2f(0.), id.x == 0u); let D = select(flux[t].zw, vec2f(0.), id.y == 0u); let R = flux[k].xy; let U = flux[k].zw;
  let now = max(vec2f(0.), m.xy + L + D - R - U);
  // Its speed: its own, and that of what's come in.
  let i = vec4f(max(0., L.x + L.y), max(0., -(R.x + R.y)), max(0., D.x + D.y), max(0., -(U.x + U.y))); let came = i.x + i.y + i.z + i.w; let stay = max(0., now.x + now.y - came);
  let w = (stay * v.xyz + i.x * velB[l].xyz + i.y * velB[r].xyz + i.z * velB[t].xyz + i.w * velB[u].xyz) / max(1e-5, stay + came);
  // At the edge of the square nothing heaps up: what gets there has gone on, out of his reach. (Stopped there, it was a dam.)
  let b = base[k]; let edge = min(min(id.x, id.y), min(SIDE - 1u - id.x, SIDE - 1u - id.y)); let was = thick(m); let firm = m.z / RHO.z + m.w / RHO.w;
  let most = select(b.y + LID, max(was, b.y), edge < 3u); let bulk = now.x / RHO.x + now.y / RHO.y;
  m = vec4f(now * clamp((most - firm) / max(bulk, 1e-6), 0., 1.), m.zw); mass[k] = m; velA[k] = vec4f(w, v.w);
  let h = thick(m) - b.y; let lies = m.x / RHO.x + m.y / RHO.y;
  textureStore(out, wrap(c), vec4f(h, icy(m) * (1. - smoothstep(0.012, 0.05, lies)) * b.z, smoothstep(0.035, 0.13, lies) * b.z, length(w.xy)));
}`;

// ---------- snow on the move: grains ----------
// After Goswami, Nordin and Nylen, "Iterative discrete element solver for efficient snow simulation" (EGPGV 2022). Each
// grain is a little ball of snow, soft and airy (100 kg/m3) or squeezed small (up to 800): grains push apart where they
// overlap, cling where they touch, and pack down for good where they're pressed harder than snow that dense can bear.
// Where they'll be is guessed, then put right a few times over, so long steps hold steady.
const GRAINS = COMMON + /* wgsl */`
struct Grain { v: vec4f, i: vec4f }   // speed and mass; how long at rest, age, its size before it was squeezed, how pressed
const WIDE = 0.115;
fn box(p: vec3f) -> vec3i { return vec3i(floor(p / WIDE)); }
fn bucket(b: vec3i) -> u32 { let h = (u32(b.x) * 73856093u) ^ (u32(b.y) * 19349663u) ^ (u32(b.z) * 83492791u); return (h ^ (h >> 15u)) % BUCKETS; }
`;
export const GUESS = GRAINS + /* wgsl */`
@group(0) @binding(1) var<storage, read> pos: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> grains: array<Grain>;
@group(0) @binding(3) var<storage, read_write> guess: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> count: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> slots: array<u32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x; if (k >= W.n.z) { return; } let p = pos[k]; if (p.w <= 0.) { guess[k] = vec4f(0.); return; }
  var g = grains[k]; let dt = W.me.w; let air = W.wind.xyz - g.v.xyz; let s = length(air);
  g.v = vec4f(g.v.xyz + (vec3f(0., -W.wind.w * 0.62, 0.) + air * min(20., 0.028 * s / max(0.01, p.w))) * dt, g.v.w); grains[k] = g;
  let to = vec4f(p.xyz + g.v.xyz * dt, p.w); guess[k] = to;
  let b = bucket(box(to.xyz)); let n = atomicAdd(&count[b], 1u); if (n < SLOTS) { slots[b * SLOTS + n] = k; }
}`;
export const CLEAR = COMMON + /* wgsl */`
@group(0) @binding(1) var<storage, read_write> count: array<atomic<u32>>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) { atomicStore(&count[id.x], 0u); }`;
export const SOLVE = GRAINS + /* wgsl */`
@group(0) @binding(1) var<storage, read> guess: array<vec4f>;
@group(0) @binding(2) var<storage, read> grains: array<Grain>;
@group(0) @binding(3) var<storage, read> count: array<u32>;
@group(0) @binding(4) var<storage, read> slots: array<u32>;
@group(0) @binding(5) var<storage, read_write> shift: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x; if (k >= W.n.z) { return; } let p = guess[k]; if (p.w <= 0.) { return; }
  let me = grains[k]; let b = box(p.xyz); var by = vec3f(0.); var press = 0.; var touching = 0.;
  for (var i = 0; i < 27; i++) {
    let q = bucket(b + vec3i(i % 3 - 1, (i / 3) % 3 - 1, i / 9 - 1)); let n = min(SLOTS, count[q]);
    for (var j = 0u; j < n; j++) {
      let o = slots[q * SLOTS + j]; if (o == k) { continue; } let r = guess[o]; let d = p.xyz - r.xyz; let far = length(d); let R = p.w + r.w;
      if (far > R * 1.15 || far < 1e-5) { continue; }
      let other = grains[o]; let share = other.v.w / (me.v.w + other.v.w); let to = d / far; let deep = R - far;
      // Pushed apart where they overlap (the harder packed, the stiffer); held together where they only just part.
      let hard = clamp(1. - p.w / max(me.i.z, 1e-4), 0., 0.5) * 2.;
      by += to * deep * share * select(0.22, mix(0.55, 0.9, hard), deep > 0.);
      let slip = other.v.xyz - me.v.xyz; by += (slip - dot(slip, to) * to) * share * W.me.w * 0.25;
      press += max(0., deep) / R; touching += 1.;
    }
  }
  shift[k] = vec4f(by / max(1., touching * 0.6), press);
}`;
const SURFACE = /* wgsl */`
fn top(c: vec2i) -> f32 { let k = cellOf(c); return base[k].x + thick(mass[k]) - base[k].y; }
fn surface(p: vec2f) -> vec3f {   // (how high the snow is there, and how it slopes)
  let g = p / CELL - 0.5; let i = vec2i(floor(g)); let f = fract(g); let a = top(i); let b = top(i + vec2i(1, 0)); let c = top(i + vec2i(0, 1)); let d = top(i + vec2i(1, 1));
  return vec3f(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), mix(b - a, d - c, f.y) / CELL, mix(c - a, d - b, f.x) / CELL);
}`;
export const SHIFT = GRAINS + /* wgsl */`
@group(0) @binding(1) var<storage, read_write> guess: array<vec4f>;
@group(0) @binding(2) var<storage, read> shift: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) { let k = id.x; if (k >= W.n.z || guess[k].w <= 0.) { return; } guess[k] = vec4f(guess[k].xyz + shift[k].xyz, guess[k].w); }`;
export const SETTLE = GRAINS + /* wgsl */`
@group(0) @binding(1) var<storage, read_write> pos: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> grains: array<Grain>;
@group(0) @binding(3) var<storage, read> guess: array<vec4f>;
@group(0) @binding(4) var<storage, read> shift: array<vec4f>;
@group(0) @binding(5) var<storage, read> mass: array<vec4f>;
@group(0) @binding(6) var<storage, read> base: array<vec4f>;
@group(0) @binding(7) var<storage, read_write> drop: array<array<atomic<u32>, 2>>;
@group(0) @binding(8) var<storage, read_write> tally: array<atomic<i32>>;
${SURFACE}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x; if (k >= W.n.z) { return; } let was = pos[k]; if (was.w <= 0.) { return; }
  var g = grains[k]; let dt = W.me.w; var p = guess[k].xyz; var r = was.w;
  if (distance(p.xz, W.me.xz) > 30.) { pos[k] = vec4f(0.); return; }
  // Him in the way: pushed out of him, and he feels the knock.
  for (var i = 0u; i < W.n.x; i++) {
    let T = W.tools[i]; if (T.b.w < 1.5) { continue; }
    let d = T.b.xyz - T.a.xyz; let q = T.a.xyz + d * clamp(dot(p - T.a.xyz, d) / max(dot(d, d), 1e-6), 0., 1.); let o = p - q; let far = length(o); let R = T.a.w + r;
    if (far < R && far > 1e-4) { let out = o / far * (R - far); p += out; let hit = out / dt * g.v.w * 0.3; for (var a = 0u; a < 3u; a++) { atomicAdd(&tally[1u + a], i32(clamp(-hit[a], -8., 8.) * 1000.)); } }
  }
  var v = (p - was.xyz) / dt; let fast = length(v); if (fast > 30.) { v *= 30. / fast; }
  let s = surface(p.xz); g.i.y += dt;
  if (p.y < s.x + r * 0.7) {
    let n = normalize(vec3f(-s.y, 1., -s.z)); p.y = s.x + r * 0.7; let into = dot(v, n);
    if (into < 0.) { let along = v - into * n; let a = length(along); v = along * max(0., 1. - (0.55 * -into + W.wind.w * 0.5 * dt) / max(a, 1e-4)) - n * into * 0.08; }
    g.i.x += dt * select(0.25, 1., length(v) < 1.6);
  } else { g.i.x = max(0., g.i.x - dt); }
  // Packed down for good, where it's pressed harder than snow that dense bears.
  let rho = 100. * pow(g.i.z / max(r, 1e-4), 3.); let bears = 0.05 + (exp(rho / 100. - 1.) - 1.) / 2981. * 2.;
  if (shift[k].w > bears) { r = max(g.i.z * 0.52, r * (1. - 1.5 * dt)); } g.i.w = shift[k].w;
  // Come to rest: it's lying snow again.
  if (g.i.x > 0.1 || g.i.y > 5.) {
    let c = cellOf(vec2i(floor(p.xz / CELL))); atomicAdd(&drop[c][select(0u, 1u, rho > 160.)], u32(g.v.w * 1e5)); pos[k] = vec4f(0.); return;
  }
  g.v = vec4f(v, g.v.w); grains[k] = g; pos[k] = vec4f(p, r);
}`;

// ---------- what he feels ----------
// At a few spots round and ahead of him: how much higher the snow is than it's drawn at rest, how thick the loose snow
// lies, how icy it is under that; and which way it's sliding, and whether it's his to slip on. Read back a few frames later.
export const FEEL = COMMON + /* wgsl */`
@group(0) @binding(1) var<storage, read> mass: array<vec4f>;
@group(0) @binding(2) var<storage, read> velA: array<vec4f>;
@group(0) @binding(3) var<storage, read> base: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> tally: array<atomic<i32>>;
@group(0) @binding(5) var<storage, read_write> felt: array<vec4f>;
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x == ${PROBES}u) { felt[${PROBES * 2}] = vec4f(f32(atomicExchange(&tally[1], 0)), f32(atomicExchange(&tally[2], 0)), f32(atomicExchange(&tally[3], 0)), f32(atomicLoad(&tally[0]))) * vec4f(.001, .001, .001, 1.); return; }
  let c = vec2i(floor(W.probes[id.x].xy / CELL)); var a = vec4f(0.); var b = vec4f(0.);
  for (var i = 0; i < 9; i++) { let k = cellOf(c + vec2i(i % 3 - 1, i / 3 - 1)); let m = mass[k]; let v = velA[k]; let h = m.x / RHO.x + m.y / RHO.y;
    a += vec4f(thick(m) - base[k].y, h, icy(m) * (1. - smoothstep(0.012, 0.05, h)), base[k].z) / 9.; b += vec4f(v.xy * min(1., h / 0.04), v.z, m.w) / 9.; }
  felt[id.x * 2u] = a; felt[id.x * 2u + 1u] = b;
}`;
