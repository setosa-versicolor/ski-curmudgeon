// The Bad Idea: every way down it that's named can be skied, and the ones that look as if they might go but don't, don't (src/face.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMountain } from '../src/mountain.js';
import { Skis } from '../src/skis.js';
import { Wild } from '../src/wild.js';
import { Lines } from '../src/face.js';
import { strike } from '../src/scout.js';

const L = buildMountain(JSON.parse(readFileSync(new URL('../courses/the-bad-idea.json', import.meta.url)))), R = L.run, face = L.ravine.face;
for (const [s, a, r] of L.ravine.rocks) { const [x, y] = R.at(s, R.centre(s) + a); L.addObstacle({ x, y, z: L.terrainHeight(x, y), r: r * 0.86, h: r * 1.3, trunk: r * 0.7, rock: true }); }

// Down it (as if it weren't tipped: face.js) by way of [how far down, how far across, how fast (km/h; null: as fast as it goes)], from the first of them, at that speed, till `until`.
let wild = null;
function ski(down, until = R.finish, loose = false) {
  const way = down.map(([s, a, v]) => [face.up(s, a), a, v]), [[s0, a0, v0]] = way, player = { pos: {}, keys: new Set(), stick: { x: 0, y: 0 }, hv: {}, surf: L.surfaces, rig: { land() {} }, jumpHeld: false }, got = { made: [], crash: null, deep: 0 };
  const [x, y] = R.at(s0, R.centre(s0) + a0), h = R.headingAt(s0) + Math.atan((R.centre(s0 + 1) - R.centre(s0 - 1)) / 2); player.pos.z = L.terrainHeight(x, y);
  const k = Object.assign(Object.create(Skis.prototype), { ctx: { player, L, puffs: { burst() {}, spawn() {} } }, skis: [], poles: [], loose: [], pose() {}, effects() {}, crash(why) { got.crash = why; this.on = false; } }), lines = new Lines(face, (l) => got.made.push(l.name));
  k.equip(x, y, h); const sl = k.slopeAt(x, y, k.s.z); k.s.vx = (Math.cos(h) * v0) / 3.6; k.s.vy = (Math.sin(h) * v0) / 3.6; k.s.vz = sl.x * k.s.vx + sl.y * k.s.vy;
  if (loose) { const ctx = { L, player, sound: null, toast() {}, puffs: { burst() {} } }; wild ??= new Wild(ctx, { skis: k }); wild.ctx = ctx; wild.run = { skis: k }; wild.reset(); }
  for (let t = 0, i = 1; t < 120 && k.on; t += 1 / 60) {
    const s = k.s, f = R.frame(s.x, s.y), v = Math.hypot(s.vx, s.vy); lines.step(f.s, f.w - R.centre(f.s), true, s.air); if (face.down(f.s, f.w - R.centre(f.s)) > until || f.s > R.finish) break;
    while (i < way.length - 1 && f.s > way[i][0]) i++; const [ts, ta, kmh] = way[i], [ps, pa] = way[i - 1], look = f.s + Math.max(6, v * 0.55), next = way[i + 1];
    const a = look >= ts && next ? ta + (next[1] - ta) * Math.min(1, (look - ts) / (next[0] - ts)) : pa + (ta - pa) * Math.max(0, Math.min(1, (look - ps) / (ts - ps))), [tx, ty] = R.at(look, R.centre(look) + a), d = Math.atan2(ty - s.y, tx - s.x) - s.h;
    player.stick.x = s.air ? 0 : -Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(d), Math.cos(d)))); player.keys.clear(); if (!s.air) { if (kmh !== null && v * 3.6 > kmh + 4) player.keys.add('KeyS'); else if (kmh === null || v * 3.6 < kmh - 4) player.keys.add('KeyW'); }
    k.step(1 / 60); if (loose && k.on) { player.pos = { x: k.s.x, y: k.s.y, z: k.s.z }; wild.update(1 / 60); got.deep = Math.max(got.deep, L.flowAt(k.s.x, k.s.y).h); }
  }
  const f = R.frame(k.s.x, k.s.y); return Object.assign(got, { s: face.down(f.s, f.w - R.centre(f.s)) });
}
const over = (at, a, kmh, until) => ski([[at - 50, a, kmh], [at + 8, a, kmh], [until + 20, a, 50]], until), says = (r) => `${r.crash ?? 'down'} at ${r.s.toFixed(0)}: ${r.made.join(', ')}`;
const goes = (name, r) => assert.ok(!r.crash && r.made.includes(name), `${name}: ${says(r)}`), doesnt = (what, r) => assert.ok(r.crash, `${what}: ${says(r)}`);

test('it is steep: 38° and more, all the way to below the last cliffs', () => {
  for (const [from, to] of [[60, 380], [460, 690]]) { const z = (s) => L.terrainHeight(...R.at(s, R.centre(s))), deg = (Math.atan((z(from) - z(to)) / (to - from)) * 180) / Math.PI; assert.ok(deg > 38, `${from}–${to}: ${deg.toFixed(0)}°`); }
});
test('the first cliffs: the slot if he keeps his speed down, the small drop if he doesn’t, and the big one flat out', () => {
  for (const v of [30, 45, 60]) goes('The Keyhole', over(170, -34, v, 235)); assert.ok(!over(170, -34, 95, 235).made.length, 'too fast, he’s off the shoulder above it and in the air');
  for (const v of [60, 75]) goes('Granny Drop', over(170, 25, v, 235)); for (const v of [20, 35]) doesnt(`Granny Drop at ${v}`, over(170, 25, v, 235));
  for (const v of [78, 90]) goes('The Widowmaker', over(182, 0, v, 245)); for (const v of [25, 45, 60]) doesnt(`The Widowmaker at ${v}`, over(182, 0, v, 245));
});
test('anywhere else along them, it’s rocks, though it looks as if it might go', () => {
  for (const a of [-38, -20, -16, 12, 47, 50]) for (const v of [30, 60, 80]) doesnt(`${a} across at ${v}`, over(170, a, v, 240));
});
test('the gap: anything short of flat out is short; and there’s a way across at a crawl', () => {
  const gap = (v) => ski([[400, -2, v], [428, -2, v], [500, -2, 55]], 490);
  for (const v of [76, 82, 88]) goes('Mind the Gap', gap(v)); for (const v of [20, 35, 60]) doesnt(`the gap at ${v}`, gap(v, 0));
  goes('Tightrope', ski([[400, 5.6, 25], [460, 5.6, 25], [500, 0, 40]], 480));
  const short = gap(35), [x, y] = R.at(434, R.centre(434)); assert.ok(face.pit(434, 0) && !face.pit(434, 5.6) && !face.pit(420, 0) && short.s < 450, `${short.s}`); assert.ok(L.terrainHeight(x, y) < L.terrainHeight(...R.at(420, R.centre(420))) - 25);
});
test('the last cliffs: a slot, a drop with some speed, and a bigger one with more', () => {
  for (const v of [30, 45, 60]) goes('The Back Stairs', over(652, -27, v, 712)); for (const v of [60, 75]) goes('Soft Landing', over(652, 4, v, 712)); for (const v of [20, 32]) doesnt(`Soft Landing at ${v}`, over(652, 4, v, 712));
  for (const v of [75, 85]) goes('The Last Resort', over(660, 32, v, 716)); for (const v of [20, 40]) doesnt(`The Last Resort at ${v}`, over(660, 32, v, 716));
  for (const a of [-46, -12, 17, 44]) for (const v of [30, 60]) doesnt(`${a} across at ${v}`, over(652, a, v, 712));
});
// The ways through the lower half, each [how far down, how far across].
const LOWER = {
  Hopscotch: [[765, 0], [945, 2]], 'The Zigzag': [[770, -14], [785, -26], [800, -29], [816, -28], [830, -6], [843, 17], [858, 23], [872, 8], [893, -27], [908, -30], [940, -22]],
  'The Dogleg': [[960, 0], [985, 12], [1030, 30], [1068, 29], [1078, 31], [1104, 49], [1140, 54], [1172, 46]], 'The Chimney': [[960, 0], [985, -10], [1030, -22], [1075, -31], [1120, -45], [1165, -51]],
  'The Knife': [[1205, 14], [1218, 14], [1250, 7], [1286, -8], [1310, 0], [1332, 7], [1357, 4], [1384, -1], [1440, -1]], 'The Back Door': [[1205, -14], [1230, -16], [1282, -23], [1340, -19], [1384, -21.5], [1440, -21]], 'Round the Back': [[1200, 44], [1215, 47], [1240, 50], [1290, 66], [1335, 64], [1385, 56], [1440, 56]],
}, by = (name, v) => LOWER[name].map(([s, a]) => [s, a, v]);
test('the glacier: over the crevasses fast, or round them on the snow between', () => {
  for (const v of [72, 80, 88]) goes('Hopscotch', ski(by('Hopscotch', v), 942)); for (const v of [20, 35, 50]) doesnt(`the crevasses at ${v}`, ski(by('Hopscotch', v), 942));
  for (const v of [20, 35, 50]) goes('The Zigzag', ski(by('The Zigzag', v), 942));
  assert.ok(face.pit(907, 0) && !face.pit(907, -27)); const [x, y] = R.at(903.6, R.centre(903.6)); assert.ok(L.iceAt(x, y) + L.sheerAt(x, y) > 0.5, 'it’s ice');
});
test('three chutes through the buttresses: one bends, one has a step in it and won’t be rushed, and the wide one down the middle is a trap', () => {
  for (const v of [25, 45, 65]) goes('The Dogleg', ski(by('The Dogleg', v), 1205)); for (const v of [25, 40, 55]) goes('The Chimney', ski([...by('The Chimney', v), [1210, -34, 30]], 1205));
  for (const v of [80, 95]) doesnt(`The Chimney at ${v}`, ski([...by('The Chimney', v), [1210, -34, 30]], 1205));
  for (const v of [20, 35, 50, 65, 80, 95]) doesnt(`down the middle at ${v}`, ski([[985, 0, v], [1040, 1, v], [1100, 9, v], [1170, 4, v], [1210, 6, v]], 1212));
});
test('the knife-edge, and off the end of it with speed enough; the slot beside it; the way round; and on its other side, rocks', () => {
  for (const v of [55, 62, 70]) { const r = ski(by('The Knife', v), 1450); goes('The Knife', r); goes('The Long Goodbye', r); } for (const a of [0, 2]) doesnt('off the end at a crawl', over(1384, a, 18, 1445));
  for (const v of [25, 45, 65]) goes('The Back Door', ski(by('The Back Door', v), 1450)); for (const v of [55, 65]) goes('Round the Back', ski(by('Round the Back', v), 1450)); doesnt('Round the Back at 28', ski(by('Round the Back', 28), 1450));
  for (const a of [-30, -12, 14, 24]) for (const v of [30, 55, 80]) doesnt(`${a} across at ${v}`, over(1384, a, v, 1445));
});
test('fallen, he’s put back above what he fell at, on snow, with every way still open', () => {
  assert.ok(face.backs.length >= 3); for (const b of face.backs) { const [x, y] = R.at(b.at, R.centre(b.at) + b.across); assert.ok(b.at < b.from && L.rockAt(x, y) < 0.1 && !face.pit(b.at, b.across) && L.slopeAt(x, y) < 1.25, `${b.at}`); }
  const { at, across } = face.backs.at(-1); for (const [name, i] of [['The Knife', 2], ['The Back Door', 2], ['Round the Back', 2]]) goes(name, ski([[at, across, 6], ...by(name, name === 'Round the Back' ? 58 : 35).slice(i)], 1450));
});
test('it’s not too much for the graphics card: the snow map is one picture, 4096 high at most', () => { assert.ok(L.ravine.ny + (R.bounds.bottom + 110 + 60) / 2 + 12 < 4096, `${L.ravine.ny}`); });
test('and there’s nothing dug into it: no trench, with a wall along both sides, but for the crack through the buttresses', () => {
  for (const s of [110, 250, 540, 740, 965, 1480]) { const z = (w) => L.terrainHeight(...R.at(s, w)) - L.landHeight(...R.at(s, w)); let wall = 0; for (let w = -60; w < 60; w += 0.5) wall = Math.max(wall, Math.abs(z(w + 0.5) - z(w)) / 0.5); assert.ok(wall < 2, `${s}: ${wall.toFixed(1)}`); }
});
test('from the top to the bottom, by any of the ways put together, with the slope coming down after him', () => {
  const A = { 'The Keyhole': [[100, -34, 43], [140, -34, 32], [235, -34, 43]], 'Granny Drop': [[80, 24, 40], [150, 25, 62], [177, 25, 62], [235, 25, 50]], 'The Widowmaker': [[130, 0, null], [184, 0, null], [250, 0, 50]] };
  const B = { Tightrope: [[330, 0, 43], [385, 0, 32], [415, 5.6, 29], [455, 5.6, 29]], 'Mind the Gap': [[330, 0, 68], [380, 0, 72], [400, 0, null], [430, 0, null], [490, 0, 58]] };
  const C = { 'The Back Stairs': [[525, -27, 47], [660, -27, 50], [720, -27, 72]], 'Soft Landing': [[525, -1.5, 60], [610, -1.5, 60], [655, 4, 60], [720, 4, 79]], 'The Last Resort': [[590, 24, 60], [630, 32, 76], [662, 32, 76], [720, 30, 78]] };
  const D = ['Hopscotch', 'The Zigzag'], E = ['The Dogleg', 'The Chimney', 'The Dogleg'], F = ['The Knife', 'The Back Door', 'Round the Back'];
  const a = Object.keys(A), b = Object.keys(B); Object.keys(C).forEach((c, i) => { const r = ski([[34, 0, 0], ...A[a[i]], [300, 0, 50], ...B[b[i % 2]], ...C[c], ...by(D[i % 2], i % 2 ? 64 : 76), ...by(E[i], 48), ...by(F[i], 58), [1520, 0, null]], R.finish, true); for (const name of [a[i], b[i % 2], c, D[i % 2], E[i], F[i]]) goes(name, r); });
});
test('on the ribs the loose snow goes by on both sides; down in a hollow, more often than not, it has him', () => {
  // (How it comes down is by chance: the same chances every time here, and a few goes at each.)
  const chance = Math.random; let seed = 7; Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try {
    const goes = (a) => Array.from({ length: 6 }, () => ski([[540, a, 30], [640, a, 30]], 634, true)), rib = goes(-1.5), hollow = goes(-20);
    assert.ok(rib.every((r) => !r.crash && r.deep < 0.4), `rib: ${rib.map((r) => `${r.crash} ${r.deep.toFixed(2)}`)}`);
    assert.ok(hollow.filter((r) => r.crash === 'slide').length >= 3, `hollow: ${hollow.map((r) => `${r.crash} ${r.deep.toFixed(2)}`)}`);
  } finally { Math.random = chance; }
});
test('a way down only counts skied: not fallen down, nor walked', () => {
  const told = [], q = new Lines(face, (l) => told.push(l.name)), down = (up, air = false) => { q.reset(); for (let s = 160; s < 250; s++) q.step(s, -34, up(s), air); };
  down((s) => s < 200); down(() => false); down(() => true, true); assert.deepEqual(told, []); down(() => true); assert.deepEqual(told, ['The Keyhole']);
});
test('a flag goes where he points, from across the valley', () => {
  const [ex, ey] = R.at(R.finish * 1.8, -430), ez = L.landHeight(...R.at(R.finish * 0.5, 0)) + 40; for (const [s, a] of [[178, -34], [425, 5.6], [640, 30], [890, -27], [1210, 9]]) { const [x, y] = R.at(s, R.centre(s) + a), z = L.terrainHeight(x, y), d = Math.hypot(x - ex, y - ey, z - ez), hit = strike(L, ex, ey, ez, (x - ex) / d, (y - ey) / d, (z - ez) / d); assert.ok(hit && Math.hypot(hit[0] - x, hit[1] - y) < 6, `${s}: ${hit}`); }
});
