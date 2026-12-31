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

// Down it by way of [how far down, how far across, how fast (km/h; null: as fast as it goes)], from the first of them, at that speed, till `until`.
let wild = null;
function ski(way, until = R.finish, loose = false) {
  const [[s0, a0, v0]] = way, player = { pos: {}, keys: new Set(), stick: { x: 0, y: 0 }, hv: {}, surf: L.surfaces, rig: { land() {} }, jumpHeld: false }, got = { made: [], crash: null, deep: 0 };
  const [x, y] = R.at(s0, R.centre(s0) + a0), h = R.headingAt(s0); player.pos.z = L.terrainHeight(x, y);
  const k = Object.assign(Object.create(Skis.prototype), { ctx: { player, L, puffs: { burst() {}, spawn() {} } }, skis: [], poles: [], loose: [], pose() {}, effects() {}, crash(why) { got.crash = why; this.on = false; } }), lines = new Lines(face, (l) => got.made.push(l.name));
  k.equip(x, y, h); const sl = k.slopeAt(x, y, k.s.z); k.s.vx = (Math.cos(h) * v0) / 3.6; k.s.vy = (Math.sin(h) * v0) / 3.6; k.s.vz = sl.x * k.s.vx + sl.y * k.s.vy;
  if (loose) { const ctx = { L, player, sound: null, toast() {}, puffs: { burst() {} } }; wild ??= new Wild(ctx, { skis: k }); wild.ctx = ctx; wild.run = { skis: k }; wild.reset(); }
  for (let t = 0, i = 1; t < 120 && k.on; t += 1 / 60) {
    const s = k.s, f = R.frame(s.x, s.y), v = Math.hypot(s.vx, s.vy); lines.step(f.s, f.w - R.centre(f.s), true, s.air); if (f.s > until) break;
    while (i < way.length - 1 && f.s > way[i][0]) i++; const [ts, ta, kmh] = way[i], [ps, pa] = way[i - 1], look = f.s + Math.max(6, v * 0.55), next = way[i + 1];
    const a = look >= ts && next ? ta + (next[1] - ta) * Math.min(1, (look - ts) / (next[0] - ts)) : pa + (ta - pa) * Math.max(0, Math.min(1, (look - ps) / (ts - ps))), [tx, ty] = R.at(look, R.centre(look) + a), d = Math.atan2(ty - s.y, tx - s.x) - s.h;
    player.stick.x = s.air ? 0 : -Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(d), Math.cos(d)))); player.keys.clear(); if (!s.air) { if (kmh !== null && v * 3.6 > kmh + 4) player.keys.add('KeyS'); else if (kmh === null || v * 3.6 < kmh - 4) player.keys.add('KeyW'); }
    k.step(1 / 60); if (loose && k.on) { player.pos = { x: k.s.x, y: k.s.y, z: k.s.z }; wild.update(1 / 60); got.deep = Math.max(got.deep, L.flowAt(k.s.x, k.s.y).h); }
  }
  return Object.assign(got, { s: R.frame(k.s.x, k.s.y).s });
}
const over = (at, a, kmh, until) => ski([[at - 50, a, kmh], [at + 8, a, kmh], [until + 20, a, 50]], until), says = (r) => `${r.crash ?? 'down'} at ${r.s.toFixed(0)}: ${r.made.join(', ')}`;
const goes = (name, r) => assert.ok(!r.crash && r.made.includes(name), `${name}: ${says(r)}`), doesnt = (what, r) => assert.ok(r.crash, `${what}: ${says(r)}`);

test('it is steep: 38° and more, all the way to below the last cliffs', () => {
  for (const [from, to] of [[60, 380], [460, 690]]) { const z = (s) => L.terrainHeight(...R.at(s, R.centre(s))), deg = (Math.atan((z(from) - z(to)) / (to - from)) * 180) / Math.PI; assert.ok(deg > 38, `${from}–${to}: ${deg.toFixed(0)}°`); }
});
test('the first cliffs: the slot and the small drop at any speed, the big one only fast', () => {
  for (const v of [30, 45, 60]) { goes('The Keyhole', over(170, -34, v, 235)); goes('Granny Drop', over(170, 25, v, 235)); }
  for (const v of [50, 65, 80]) goes('The Widowmaker', over(182, -2, v, 245));
  for (const v of [15, 25]) doesnt(`The Widowmaker at ${v}`, over(182, -2, v, 245));
});
test('anywhere else along them, it’s rocks', () => {
  for (const a of [-46, -20, -14, 12, 38, 44]) for (const v of [30, 60, 80]) doesnt(`${a} across at ${v}`, over(170, a, v, 240));
});
test('the gap: too slow is short, too fast is too far, and in between it goes; and there’s a way across at a crawl', () => {
  const gap = (v) => ski([[400, -2, v], [428, -2, v], [500, -2, 55]], 490);
  for (const v of [58, 66, 75]) goes('Mind the Gap', gap(v)); for (const v of [20, 35, 105]) doesnt(`the gap at ${v}`, gap(v, 0));
  goes('Tightrope', ski([[400, 5.6, 25], [450, 5.6, 25], [500, 0, 40]], 480));
  const short = gap(35), [x, y] = R.at(434, R.centre(434)); assert.ok(face.pit(434, 0) && !face.pit(434, 5.6) && !face.pit(420, 0) && short.s < 450, `${short.s}`); assert.ok(L.terrainHeight(x, y) < L.terrainHeight(...R.at(420, R.centre(420))) - 25);
});
test('the last cliffs: a slot, a drop at any speed, and a bigger one only fast', () => {
  for (const v of [30, 45, 60]) { goes('The Back Stairs', over(652, -27, v, 712)); goes('Soft Landing', over(652, 3, v, 712)); }
  for (const v of [50, 65, 80]) goes('The Last Resort', over(660, 32, v, 716)); for (const v of [15, 20]) doesnt(`The Last Resort at ${v}`, over(660, 32, v, 716));
  for (const a of [-44, -12, 18, 44]) for (const v of [30, 60]) doesnt(`${a} across at ${v}`, over(652, a, v, 712));
});
test('and there’s nothing dug into it: no trench, with a wall along both sides, but for the crack through the buttresses', () => {
  for (const s of [110, 250, 540, 740, 800]) { const z = (w) => L.terrainHeight(...R.at(s, w)) - L.landHeight(...R.at(s, w)); let wall = 0; for (let w = -60; w < 60; w += 0.5) wall = Math.max(wall, Math.abs(z(w + 0.5) - z(w)) / 0.5); assert.ok(wall < 1.7, `${s}: ${wall.toFixed(1)}`); }
});
test('from the top to the bottom, by any of the ways put together, with the slope coming down after him', () => {
  const A = { 'The Keyhole': [[100, -34, 43], [140, -34, 32], [235, -34, 43]], 'Granny Drop': [[150, 25, 43], [235, 25, 50]], 'The Widowmaker': [[130, -2, 65], [184, -2, 63], [250, 0, 50]] };
  const B = { Tightrope: [[330, 0, 43], [385, 0, 32], [415, 5.6, 29], [455, 5.6, 29]], 'Mind the Gap': [[330, 0, 50], [400, 0, 61], [430, 0, 61], [490, 0, 58]] };
  const C = { 'The Back Stairs': [[525, -27, 47], [660, -27, 50], [720, -27, 72]], 'Soft Landing': [[525, -1.5, 54], [610, -1.5, 54], [655, 2, 54], [720, 3, 79]], 'The Last Resort': [[590, 20, 50], [630, 32, 54], [662, 32, 58], [720, 30, 72]] };
  const a = Object.keys(A), b = Object.keys(B); Object.keys(C).forEach((c, i) => { const r = ski([[34, 0, 0], ...A[a[i]], [300, 0, 50], ...B[b[i % 2]], ...C[c], [820, 0, null]], R.finish, true); for (const name of [a[i], b[i % 2], c]) goes(name, r); });
});
test('on the ribs the loose snow goes by on both sides; down in a hollow, more often than not, it has him', () => {
  // (How it comes down is by chance: the same chances every time here, and a few goes at each.)
  const chance = Math.random; let seed = 7; Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try {
    const goes = (a) => Array.from({ length: 6 }, () => ski([[540, a, 30], [640, a, 30]], 634, true)), rib = goes(-1.5), hollow = goes(-32);
    assert.ok(rib.every((r) => !r.crash && r.deep < 0.4), `rib: ${rib.map((r) => `${r.crash} ${r.deep.toFixed(2)}`)}`);
    assert.ok(hollow.filter((r) => r.crash === 'slide').length >= 3, `hollow: ${hollow.map((r) => `${r.crash} ${r.deep.toFixed(2)}`)}`);
  } finally { Math.random = chance; }
});
test('a way down only counts skied: not fallen down, nor walked', () => {
  const told = [], q = new Lines(face, (l) => told.push(l.name)), down = (up, air = false) => { q.reset(); for (let s = 160; s < 250; s++) q.step(s, -34, up(s), air); };
  down((s) => s < 200); down(() => false); down(() => true, true); assert.deepEqual(told, []); down(() => true); assert.deepEqual(told, ['The Keyhole']);
});
test('a flag goes where he points, from across the valley', () => {
  const [ex, ey] = R.at(1480, -40), ez = 700; for (const [s, a] of [[160, -34], [425, 5.6], [640, 30]]) { const [x, y] = R.at(s, R.centre(s) + a), z = L.terrainHeight(x, y), d = Math.hypot(x - ex, y - ey, z - ez), hit = strike(L, ex, ey, ez, (x - ex) / d, (y - ey) / d, (z - ez) / d); assert.ok(hit && Math.hypot(hit[0] - x, hit[1] - y) < 6, `${s}: ${hit}`); }
});
