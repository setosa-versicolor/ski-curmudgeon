// Snow with real layers and real physics, worked out on the graphics card (WebGPU's compute shaders: pack.wgsl.js).
//
// The snow that's lying: 64 m of it round him in 12.5 cm squares, each with four layers by weight, powder, settled
// snow, firm snow and ice, begun from how the course's snow lies (layers.js). Then it's physics:
//   - his skis and his body press on it: a layer pressed harder than it can bear packs down into the next, for good
//   - skidding scrapes the loose snow off, and shaves the firm snow and the ice, and throws it
//   - loose snow on a slope holds by friction and by its bond to what's under it. Cut that and it slides, and on ice
//     a whole slab goes, pulling its neighbours with it; it runs down, and heaps up where it stops
// Snow in the air: thousands of grains, each with its own weight, that collide, cling, pack down where they're
// squeezed, bounce off him, and are lying snow again where they land. None is made or lost.
//
// Then a few numbers come back, for a patch of snow just ahead of him: how much loose snow there is, how icy it is
// under that, and which way it's sliding. That's what he skis on (skis.js). (They're a few frames old when they
// get here, which is why it's ahead.) Without WebGPU there's none of this: the snow is as layers.js has it.
//
// After Cordonnier et al. 2018 for the layers (see layers.js), and for the grains and how snow packs down, Goswami,
// Nordin and Nylen, "Iterative discrete element solver for efficient snow simulation" (EGPGV 2022).
import { lit as inLight } from '../gpufx.js';
import * as THREE from 'three/webgpu';
import { instancedArray, instanceIndex, atan, sin, vec2, vec3, vec4, float, uv, length, smoothstep, hash, positionView, reference, Fn } from 'three/tsl';
import * as S from './pack.wgsl.js';

const { N, CELL, SIDE, TOOLS, PROBES, BUCKETS, SLOTS } = S, AREA = N * CELL, G = 20;
const STEP = 1 / 110, MOST = 4;            // (each step this long, or thereabouts; and never more than this many a frame)
const ALONG = 9, ACROSS = 3, WIDE = 0.45;  // (the patch he feels: so many spots along by so many across, this far apart across)
const TREACLE = 0.3;                       // (s: what comes back is no use older than this)

export async function makePack(renderer, map, L, { lite = false, slide = null } = {}) {
  const backend = renderer.backend, device = backend.device, GRAINS = lite ? 6144 : 12288;
  const { STORAGE, UNIFORM, COPY_DST, COPY_SRC, MAP_READ } = GPUBufferUsage;
  // (Anything here this machine's graphics won't have: then there's none of it, and gpu.js goes on without.)
  device.pushErrorScope('out-of-memory'); device.pushErrorScope('validation');
  // Made by three.js, as it draws them: the picture of the snow (how much higher it is than it's drawn at rest, how icy,
  // how loose, how fast it's sliding), and where the grains are.
  const tex = new THREE.StorageTexture(N, N);
  tex.type = THREE.HalfFloatType; tex.format = THREE.RGBAFormat; tex.generateMipmaps = false;
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const where = instancedArray(GRAINS, 'vec4');
  renderer.compute(Fn(() => { where.element(instanceIndex).assign(vec4(0)); })().compute(GRAINS));
  renderer.initTexture(tex); renderer.initTexture(map.tex); if (slide) renderer.initTexture(slide.tex);
  const handle = (t) => backend.get(t).texture;

  const buffer = (size, usage = STORAGE) => device.createBuffer({ size, usage: usage | COPY_DST | COPY_SRC });
  const cells = N * N, B = {
    mass: buffer(cells * 16), velA: buffer(cells * 16), velB: buffer(cells * 16), base: buffer(cells * 16), flux: buffer(cells * 16), tile: buffer(cells * 4), drop: buffer(cells * 8),
    pos: backend.get(where.value).buffer, grains: buffer(GRAINS * 32), guess: buffer(GRAINS * 16), shift: buffer(GRAINS * 16), count: buffer(BUCKETS * 4), slots: buffer(BUCKETS * SLOTS * 4),
    tally: buffer(16), felt: buffer((PROBES * 2 + 1) * 16),
  };
  // The course's own snow, by its layers (powder, settled, firm, ice), a little uneven, as snow is.
  // (A ravine has no such grid: its snow is as deep as the snow map says, and icy where that does.)
  const Y = L.layers ?? { ns: 2, nw: 2, dw: 1, P: [0, 0, 0, 0], U: [0, 0, 0, 0], S: [0, 0, 0, 0], C: [0, 0, 0, 0], bump: [0, 0, 0, 0] }, lay = new Float32Array(Y.ns * Y.nw * 4);
  const fill = (a, b) => { for (let k = a; k < b; k++) { const u = 0.7 + 0.6 * Y.bump[k]; lay[k * 4] = Y.P[k] * u; lay[k * 4 + 1] = Y.U[k] * u; lay[k * 4 + 2] = Y.S[k]; lay[k * 4 + 3] = Y.C[k] * u; } };
  fill(0, Y.ns * Y.nw);
  B.layers = buffer(lay.byteLength); device.queue.writeBuffer(B.layers, 0, lay);
  const course = new Float32Array(8 + 24 * 8), patches = [map.coarse, ...map.fine].slice(0, 24);
  course.set([patches.length, L.layers ? 0 : 1, 0, 0, Y.ns, Y.nw, Y.dw, L.layers ? 1 : 0]);
  patches.forEach((p, i) => course.set([p.x0, p.y0, p.s, p.row0, p.nx, p.ny, p.col0, 0], 8 + i * 8));
  if (slide) B.slid = buffer(16, UNIFORM);
  B.course = buffer(course.byteLength, UNIFORM); device.queue.writeBuffer(B.course, 0, course);

  // ---------- the passes ----------
  const WORLD = 80 + TOOLS * 48 + PROBES * 16, worlds = [0, 1].map(() => buffer(WORLD, UNIFORM));
  const world = new ArrayBuffer(WORLD), F = new Float32Array(world), I = new Int32Array(world), U = new Uint32Array(world);
  const buf = (b) => ({ buffer: b });
  const pass = (code, names) => {
    const pipe = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
    const entries = names.map((n, i) => ({ binding: i + 1, resource: n === 'map' ? handle(map.tex).createView() : n === 'slide' ? handle(slide.tex).createView() : n === 'out' ? handle(tex).createView({ dimension: '2d', baseMipLevel: 0, mipLevelCount: 1 }) : buf(B[n]) }));
    return { pipe, groups: worlds.map((w) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: code === S.CLEAR ? entries : [{ binding: 0, resource: buf(w) }, ...entries] })) };
  };
  const P = {
    renew: pass(S.RENEW, ['mass', 'velA', 'base', 'tile', 'drop', 'layers', 'course', 'map', 'out']),
    press: pass(S.PRESS, ['mass', 'velA', 'base', 'drop', 'pos', 'grains', 'tally']),
    force: pass(S.FORCE, ['mass', 'velA', 'base', 'velB']), flux: pass(S.FLUX, ['mass', 'velB', 'flux', 'base']), move: pass(S.MOVE, ['mass', 'velA', 'velB', 'flux', 'base', 'out']),
    clear: pass(S.CLEAR, ['count']), guess: pass(S.GUESS, ['pos', 'grains', 'guess', 'count', 'slots']), solve: pass(S.SOLVE, ['guess', 'grains', 'count', 'slots', 'shift']),
    shift: pass(S.SHIFT, ['guess', 'shift']), settle: pass(S.SETTLE, ['pos', 'grains', 'guess', 'shift', 'mass', 'base', 'drop', 'tally']),
    slide: slide && pass(S.SLIDE, ['mass', 'velA', 'base', 'pos', 'grains', 'tally', 'slide', 'slid']),
    feel: pass(S.FEEL, ['mass', 'velA', 'base', 'tally', 'felt']),
  };

  for (const wrong of await Promise.all([device.popErrorScope(), device.popErrorScope()])) if (wrong) { for (const [k, b] of Object.entries(B)) if (k !== 'pos') b.destroy(); throw new Error(wrong.message); }

  // ---------- what comes back ----------
  const SIZE = (PROBES * 2 + 1) * 16, spare = Array.from({ length: 4 }, () => device.createBuffer({ size: SIZE, usage: MAP_READ | COPY_DST }));
  let latest = null, sent = 0, clock = 0, rx = 1e9, rz = 1e9, epoch = 0;
  const lateness = { sum: 0, n: 0 };
  const read = (b, spot) => {
    b.mapAsync(GPUMapMode.READ).then(() => {
      const d = new Float32Array(b.getMappedRange().slice(0)); b.unmap(); spare.push(b);
      if (spot.epoch !== epoch || spot.no < (latest?.no ?? 0)) return;
      lateness.sum += clock - spot.t; lateness.n++; latest = { ...spot, d };
    }).catch(() => {});   // (the graphics are gone: main.js sees to that)
  };
  const out = { ice: 0, loose: 0, under: 0, deep: 0, up: 0, vx: 0, vy: 0, live: true };
  // The snow at (x, y), as he last felt it; null if he hasn't, lately.
  const at = (x, y) => {
    const q = latest; if (!q || clock - q.t > TREACLE) return null;
    const dx = x - q.x, dy = y - q.y, a = (dx * q.fx + dy * q.fy) / q.gap + 1, c = (-dx * q.fy + dy * q.fx) / WIDE + 1;
    if (a < 0 || a > ALONG - 1 || c < -0.6 || c > ACROSS - 0.4) return null;
    const i = Math.min(ALONG - 2, Math.floor(a)), j = Math.max(0, Math.min(ACROSS - 2, Math.floor(c))), u = a - i, v = Math.max(0, Math.min(1, c - j)), d = q.d;
    const mix = (n) => { const g = (e, f) => d[((i + e) * ACROSS + j + f) * 8 + n]; return (g(0, 0) * (1 - v) + g(0, 1) * v) * (1 - u) + (g(1, 0) * (1 - v) + g(1, 1) * v) * u; };
    out.up = mix(0); out.deep = mix(1); out.ice = mix(2); out.loose = Math.max(0, Math.min(1, (out.deep - 0.035) / 0.095)) * mix(3); out.under = Math.max(0, Math.min(1, (mix(7) - 55) / 70)); out.vx = mix(4); out.vy = -mix(5);
    return out;
  };

  // ---------- a frame of it ----------
  let frame = 0, dirtyT = 0, slid = false;
  // me: three.js { x, y, z }, moving at (vx, vz); tools: what's in the snow or the grains' way (see tools(), below).
  const update = (dt, me, tools, wind) => {
    if (dt <= 0) return;
    clock += dt; frame++;
    // (How he's polished it, run after run, for when he comes round again.)
    if ((dirtyT += dt) > 1 && Y.touched) {
      dirtyT = 0; const [a, b] = Y.touched; Y.touched = null; fill(a * Y.nw, (b + 1) * Y.nw);
      device.queue.writeBuffer(B.layers, a * Y.nw * 16, lay, a * Y.nw * 4, (b + 1 - a) * Y.nw * 4);
    }
    const steps = Math.max(1, Math.min(MOST, Math.round(dt / STEP))), cx = Math.floor(me.x / CELL), cz = Math.floor(me.z / CELL);
    F.set([me.x, me.y, me.z, dt / steps, wind.x, wind.y, wind.z, G], 0);
    U.set([Math.min(TOOLS, tools.length), frame, GRAINS, 1], 8); F[12] = dt; I.set([cx - SIDE / 2, cz - SIDE / 2, cx, cz], 16);
    tools.slice(0, TOOLS).forEach((t, i) => F.set(t, 20 + i * 12));
    // The patch he'll feel: from a little behind him to where he'll be by the time it's any use, and on a bit.
    const sp = Math.hypot(me.vx, me.vz), fx = sp > 1 ? me.vx / sp : me.fx, fz = sp > 1 ? me.vz / sp : me.fz, gap = Math.max(0.35, (sp * 0.24 + 1) / (ALONG - 2));
    for (let i = 0; i < ALONG; i++) for (let j = 0; j < ACROSS; j++) { const a = (i - 1) * gap, c = (j - 1) * WIDE; F.set([me.x + fx * a + fz * c, me.z + fz * a - fx * c], 20 + TOOLS * 12 + (i * ACROSS + j) * 4); }
    device.queue.writeBuffer(worlds[0], 0, world); U[11] = 0; device.queue.writeBuffer(worlds[1], 0, world);

    const enc = device.createCommandEncoder(), run = enc.beginComputePass();
    const go = (p, w, n) => { run.setPipeline(p.pipe); run.setBindGroup(0, p.groups[w]); run.dispatchWorkgroups(...n); };
    const ALL = [N / 8, N / 8], ROUND = [SIDE / 8, SIDE / 8], EACH = [GRAINS / 64];
    if (Math.hypot(me.x - rx, me.z - rz) > 1) { rx = me.x; rz = me.z; go(P.renew, 0, ALL); }
    // (A slide, coming through: slide.js has the whole of it, and here it stirs up the snow round him.)
    if (slide?.used || slid) { slid = !!slide.used; device.queue.writeBuffer(B.slid, 0, new Float32Array([slide.at.value.x, slide.at.value.y, slide.N, slide.used ? 1 : 0])); go(P.slide, 0, ROUND); }
    for (let k = 0; k < steps; k++) {
      const w = k ? 1 : 0;
      go(P.press, w, ROUND); go(P.force, w, ROUND); go(P.flux, w, ROUND); go(P.move, w, ROUND);
      go(P.clear, w, [BUCKETS / 64]); go(P.guess, w, EACH); go(P.solve, w, EACH); go(P.shift, w, EACH); go(P.solve, w, EACH); go(P.shift, w, EACH); go(P.settle, w, EACH);
    }
    go(P.feel, 0, [PROBES + 1]); run.end();
    const b = spare.pop();
    if (b) enc.copyBufferToBuffer(B.felt, 0, b, 0, SIZE);
    device.queue.submit([enc.finish()]);
    if (b) read(b, { no: ++sent, t: clock, epoch, x: me.x, y: -me.z, fx, fy: -fz, gap });
  };
  // Whisked off somewhere else: what he last felt isn't there.
  const forget = () => { epoch++; latest = null; };

  return { tex, size: AREA, where, count: GRAINS, update, at, forget, lateness, get latest() { return latest; }, buffers: B, device };
}

// What's in the snow's way: { on his skis } two skis, pressing, and himself, for the grains to hit; off them, his limbs.
// Each: one end, its radius; the other end, its kind (1 a ski, 2 body, 3 only in the grains' way); its velocity, and how
// hard it presses (kPa). In three.js's coordinates.
export function packTools() {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), was = new Map();
  return (dt, player, skis, contact) => {
    const out = [];
    if (skis.on) {
      was.clear();
      const s = skis.s, m = player.model;
      if (!s.air && !s.rail) for (const k of skis.skis) {
        a.set(0, 0, 0.68).applyQuaternion(k.quaternion).add(k.position); b.set(0, 0, -0.74).applyQuaternion(k.quaternion).add(k.position);
        // (Flat, his weight's over the whole of both skis; edging, or skidding, along the thin edge of them.)
        const edge = Math.min(1, s.skid * 0.8 + Math.abs(s.lat) * 0.35 + s.plough * 0.5), P = 6.5 * Math.min(3, s.N ?? 1) * (1 + 7 * edge);
        out.push([a.x, a.y - 0.15, a.z, 0.085 + 0.05 * edge, b.x, b.y - 0.15, b.z, 1, s.vx, s.vz, -s.vy, P]);
      }
      // Just come down hard: the whole of him goes into it.
      if (s.plop > 0) out.push([s.x, m.position.y + 0.12, -s.y, 0.3 + 0.35 * s.plopK, s.x + 0.01, m.position.y + 0.12, -s.y, 2, s.vx * 0.7, s.vz * 0.7, -s.vy * 0.7, 6 + 16 * s.plopK]);
      a.set(0, 0.35, 0).applyQuaternion(m.quaternion).add(m.position); b.set(0, 1.35, 0.1).applyQuaternion(m.quaternion).add(m.position);
      out.push([a.x, a.y, a.z, 0.27, b.x, b.y, b.z, 3, s.vx, s.vz, -s.vy, 0]);
      return out;
    }
    for (const p of contact.parts) {
      const u = p.pts[0], v = p.pts[p.n], x = (u.x + v.x) / 2, y = (u.y + v.y) / 2, z = (u.z + v.z) / 2, w = was.get(p);
      const vel = w && Math.hypot(x - w[0], z - w[2]) < 3 ? [(x - w[0]) / dt, (y - w[1]) / dt, (z - w[2]) / dt] : [0, 0, 0]; was.set(p, [x, y, z]);
      out.push([u.x, u.y, u.z, p.r0, v.x, v.y, v.z, 2, ...vel, 2.5 + Math.min(12, Math.abs(vel[1]) * 1.5)]);
    }
    return out;
  };
}

// The grains, as they're drawn: little white lumps.
export function grainSprites(pack, uniforms) {
  const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const p = pack.where.toAttribute(), seed = hash(float(instanceIndex).add(7)), q = uv().sub(0.5), turn = atan(q.y, q.x).add(seed.mul(40));
  // (Broken bits of snow: no two alike, and none of them round.)
  const d = length(q.mul(vec2(seed.mul(0.5).add(1), 1))).mul(float(1).add(sin(turn.mul(3)).mul(0.16)).add(sin(turn.mul(5).add(seed.mul(9))).mul(0.12)).add(sin(turn.mul(2)).mul(0.14)));
  mat.positionNode = p.xyz;
  mat.scaleNode = p.w.mul(seed.mul(0.8).add(1.7));
  const lit = smoothstep(0.1, 0.9, uv().y).mul(0.3).add(0.72).add(seed.mul(0.05));   // (lit from above)
  mat.colorNode = inLight(reference('value', 'color', uniforms.uColor), p.xyz).mul(vec3(lit.mul(0.98), lit, lit.mul(1.02)));
  mat.opacityNode = smoothstep(0.42, 0.3, d).mul(0.95).mul(smoothstep(0.15, 0.7, positionView.z.negate()));
  const sp = new THREE.Sprite(mat); sp.count = pack.count; sp.frustumCulled = false;
  return sp;
}
