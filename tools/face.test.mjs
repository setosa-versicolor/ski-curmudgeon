// The Bad Idea: every way down it that's named can be skied, and the ones that look as if they might go but don't, don't (src/face.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMountain } from '../src/mountain.js';
import { Skis } from '../src/skis.js';
import { Wild } from '../src/wild.js';
import { Lines } from '../src/face.js';
import { strike } from '../src/scout.js';
import { layOut } from '../src/snow/settle.js';
import { treePlan } from '../src/scenery.js';
import { rng } from '../src/util3d.js';

const L = buildMountain(JSON.parse(readFileSync(new URL('../courses/the-bad-idea.json', import.meta.url)))), R = L.run, face = L.ravine.face, Z = face.zero;   // (Z: where the face's own 0 is: face.js)
for (const [s, a, r] of L.ravine.rocks) { const [x, y] = R.at(s, R.centre(s) + a); L.addObstacle({ x, y, z: L.terrainHeight(x, y), r: r * 0.86, h: r * 1.3, trunk: r * 0.7, rock: true }); }
treePlan(L, rng(L.course.trees.seed), false);

// (leap: { at: how far down he presses Jump, hold: and keeps it pressed }.)
// Down it (as if it weren't tipped: face.js) by way of [how far down, how far across, how fast (km/h; null: as fast as it goes)], from the first of them, at that speed, till `until`.
let wild = null;
function ski(down, until = R.finish, loose = false, leap = null) {
  const way = down.map(([s, a, v]) => [face.up(s, a), a, v]), [[s0, a0, v0]] = way, player = { pos: {}, keys: new Set(), stick: { x: 0, y: 0 }, hv: {}, surf: L.surfaces, rig: { land() {} }, jumpHeld: false }, got = { made: [], crash: null, deep: 0 };
  const [x, y] = R.at(s0, R.centre(s0) + a0), h = R.headingAt(s0) + Math.atan((R.centre(s0 + 1) - R.centre(s0 - 1)) / 2); player.pos.z = L.terrainHeight(x, y);
  const k = Object.assign(Object.create(Skis.prototype), { ctx: { player, L, puffs: { burst() {}, spawn() {} } }, skis: [], poles: [], loose: [], pose() {}, effects() {}, crash(why) { got.crash = why; this.on = false; }, onLand(l) { got.pile = Math.max(got.pile ?? 0, l.pile ?? 0); }, onPile() { got.ran = true; } }), lines = new Lines(face, (l) => got.made.push(l.name));
  k.equip(x, y, h); const sl = k.slopeAt(x, y, k.s.z); k.s.vx = (Math.cos(h) * v0) / 3.6; k.s.vy = (Math.sin(h) * v0) / 3.6; k.s.vz = sl.x * k.s.vx + sl.y * k.s.vy;
  if (loose) { const ctx = { L, player, sound: null, toast() {}, puffs: { burst() {} } }; wild ??= new Wild(ctx, { skis: k }); wild.ctx = ctx; wild.run = { skis: k }; wild.reset(); }
  for (let t = 0, i = 1; t < 120 && k.on; t += 1 / 60) {
    const s = k.s, f = R.frame(s.x, s.y), v = Math.hypot(s.vx, s.vy); lines.step(f.s, f.w - R.centre(f.s), true, s.air); if (face.down(f.s, f.w - R.centre(f.s)) > until || f.s > R.finish) break;
    while (i < way.length - 1 && f.s > way[i][0]) i++; const [ts, ta, kmh] = way[i], [ps, pa] = way[i - 1], look = f.s + Math.max(6, v * 0.55), next = way[i + 1];
    const a = look >= ts && next ? ta + (next[1] - ta) * Math.min(1, (look - ts) / (next[0] - ts)) : pa + (ta - pa) * Math.max(0, Math.min(1, (look - ps) / (ts - ps))), [tx, ty] = R.at(look, R.centre(look) + a), d = Math.atan2(ty - s.y, tx - s.x) - s.h;
    player.stick.x = s.air ? 0 : -Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(d), Math.cos(d)))); player.keys.clear(); if (!s.air) { if (kmh !== null && v * 3.6 > kmh + 4) player.keys.add('KeyS'); else if (kmh === null || v * 3.6 < kmh - 4) player.keys.add('KeyW'); }
    if (leap && !s.air && !player.jumpHeld && !k.leapt && face.down(f.s, f.w - R.centre(f.s)) > leap.at) { k.leapt = k.popReq = true; player.jumpHeld = leap.hold; }
    k.step(1 / 60); if (loose && k.on) { player.pos = { x: k.s.x, y: k.s.y, z: k.s.z }; wild.update(1 / 60); got.deep = Math.max(got.deep, L.flowAt(k.s.x, k.s.y).h); }
  }
  const f = R.frame(k.s.x, k.s.y); return Object.assign(got, { s: face.down(f.s, f.w - R.centre(f.s)) });
}
const over = (at, a, kmh, until) => ski([[at - 50, a, kmh], [at + 8, a, kmh], [until + 20, a, 50]], until), says = (r) => `${r.crash ?? 'down'} at ${r.s.toFixed(0)}: ${r.made.join(', ')}`;
const goes = (name, r) => assert.ok(!r.crash && r.made.includes(name), `${name}: ${says(r)}`), doesnt = (what, r) => assert.ok(r.crash, `${what}: ${says(r)}`);

test('it is steep: 38° and more, all the way to below the last cliffs', () => {
  for (const [from, to] of [[60, 600], [680, 1000], [Z + 60, Z + 380], [Z + 460, Z + 690]]) { const z = (s) => L.terrainHeight(...R.at(s, R.centre(s))), deg = (Math.atan((z(from) - z(to)) / (to - from)) * 180) / Math.PI; assert.ok(deg > 38, `${from}–${to}: ${deg.toFixed(0)}°`); }
});
// The new top, and the new bottom.
const TOP = {
  'The Front Door': (v) => [[-628, 0, v], [-598, 0, v], [-545, 14, v], [-510, 24, 40]], 'The Side Door': (v) => [[-640, -40, v], [-622, -43, v], [-600, -44, v], [-555, -44, v], [-500, -30, 40]],
  'The Staircase': (v) => [[-505, -12, v], [-468, -12, v], [-440, -10, v], [-402, 8, v], [-375, 8, v], [-332, -11.5, v], [-280, -11, 40]], 'The Fire Escape': (v) => [[-500, 60, v], [-490, 62, v], [-468, 66, v], [-442, 67, v], [-418, 76.5, v], [-385, 77, v], [-350, 64, v], [-325, 63, v], [-280, 62, v]],
  'Black Ice': (v) => [[-277, -26, v], [-170, -27, v], [-140, -22, v]], 'Cold Feet': (v) => [[-277, 21, v], [-140, 20, v]], 'The Handrail': (v) => [[-277, -43, v], [-165, -43, v], [-135, -34, v]],
  'Stepping Stone': (v) => [[-125, -2, v], [-60, -3, v], [30, -3, 45]], 'The Catwalk': (v) => [[-125, 50, v], [-110, 52.5, v], [-25, 52.5, v], [30, 40, 45]],
}, WOODS = { Timber: (v) => [[1500, 0, v], [1560, 14, v], [1622, 12.5, v], [1660, 10, v], [1712, 2, v]], 'The Deer Path': (v) => [[1500, 44, v], [1556, 66, v], [1590, 91, v], [1622, 98.5, v], [1650, 95, v], [1712, 64, v]], 'The Last Laugh': (v) => [[1712, 1, v], [1750, 1, v], [1850, 1, 50]], 'The Narrows': (v) => [[1712, 60, v], [1750, 60, v], [1850, 45, 50]] };
test('off the summit: over the cornice with some speed, or by the notch in it', () => {
  for (const v of [42, 50, 72]) goes('The Front Door', ski(TOP['The Front Door'](v), -505)); for (const v of [15, 25]) doesnt(`The Front Door at ${v}`, ski(TOP['The Front Door'](v), -505));
  for (const v of [15, 40, 60]) goes('The Side Door', ski(TOP['The Side Door'](v), -505)); for (const a of [-30, -16, 16, 29, 36]) for (const v of [30, 45]) doesnt(`${a} across at ${v}`, over(-600, a, v, -505));
});
test('the staircase: three drops, each to one side of the last, and no slowing down; or round by the slots at the side', () => {
  for (const v of [48, 55, 62]) goes('The Staircase', ski(TOP['The Staircase'](v), -288)); for (const v of [20, 30, 38]) doesnt(`the staircase at ${v}`, ski(TOP['The Staircase'](v), -288)); for (const v of [18, 30, 42]) goes('The Fire Escape', ski(TOP['The Fire Escape'](v), -288));
  for (const a of [-12, 0, 8]) for (const v of [45, 60, 75]) doesnt(`straight down it, ${a} across at ${v}`, ski([[-500, a, v], [-280, a, v]], -285));
});
test('the ice: he’s to pick his lane before it, and the one straight ahead ends in rocks', () => {
  for (const n of ['Black Ice', 'Cold Feet']) for (const v of [30, 50, 70]) goes(n, ski(TOP[n](v), -145)); for (const v of [30, 45]) goes('The Handrail', ski(TOP['The Handrail'](v), -140)); for (const v of [20, 40, 60, 80]) doesnt(`straight on at ${v}`, ski([[-277, 0, v], [-140, 0, v]], -145));
  let ice = 0; for (let s = -240; s < -180; s += 2) { const at = face.up(s, -27), [x, y] = R.at(at, R.centre(at) - 27); ice += L.iceAt(x, y) / 30; } assert.ok(ice > 0.6, `${ice}`);
});
test('the gorge: one jump on to the rock in the middle of it, and another off again; or along the ledge', () => {
  for (const v of [70, 80, 92]) goes('Stepping Stone', ski(TOP['Stepping Stone'](v), 25)); for (const v of [30, 45, 55]) doesnt(`the gorge at ${v}`, ski(TOP['Stepping Stone'](v), 25)); doesnt('beside the rock', ski([[-125, 14, 80], [-30, 14, 80]], 20));
  for (const v of [15, 30, 45]) goes('The Catwalk', ski(TOP['The Catwalk'](v), 20)); for (const a of [20, 27.5, 40]) doesnt(`off the ledge, ${a} across`, ski([[-125, a, 40], [-30, a, 40]], 20));
});
test('the woods: two ways through the trees, and a cliff in the middle of them; and a third way in that stops at it', () => {
  for (const v of [25, 45]) doesnt(`the third at ${v}`, ski([[1500, -14, v], [1560, -38, v], [1590, -26, v], [1622, -32, v], [1712, -32, v]], 1711));
  for (const v of [45, 55, 70]) goes('Timber', ski(WOODS.Timber(v), 1711)); for (const v of [18, 28]) doesnt(`Timber at ${v}`, ski(WOODS.Timber(v), 1711)); for (const v of [20, 38, 50]) goes('The Deer Path', ski(WOODS['The Deer Path'](v), 1711)); for (const a of [-50, -20, 0, 20, 40]) for (const v of [35, 60]) doesnt(`through the trees at ${a}`, ski([[1500, a, v], [1712, a, v]], 1711));
});
test('the last of it: a gorge right across, wide in the middle, narrower where he’s least likely to have any speed', () => {
  for (const v of [82, 90]) goes('The Last Laugh', ski(WOODS['The Last Laugh'](v), 1845)); for (const v of [40, 50, 60]) doesnt(`The Last Laugh at ${v}`, ski(WOODS['The Last Laugh'](v), 1845));
  for (const v of [50, 60]) goes('The Narrows', ski(WOODS['The Narrows'](v), 1845)); for (const v of [20, 30]) doesnt(`The Narrows at ${v}`, ski(WOODS['The Narrows'](v), 1845));
});
test('and jumping it, as anyone would, he lands it: in the great pile of snow across from the middle, with speed enough, and up it goes; there’s none to either side', () => {
  const jump = (a, v, hold) => { let edge = 1725; while (!face.pit(face.up(edge, a), a)) edge += 0.25; return ski([[1712, a, v], [1750, a, v], [1850, a, 50]], 1845, false, { at: edge - v / 36, hold }); };
  for (const hold of [false, true]) { for (const a of [-8, 0, 8]) for (const v of [78, 90]) { const r = jump(a, v, hold); goes('The Last Laugh', r); assert.ok(r.pile > 0.5, `${a} across at ${v}: ${r.pile}`); }
    for (const v of [40, 50]) doesnt(`jumping it at ${v}`, jump(0, v, hold)); for (const a of [-30, -20]) for (const v of [70, 85]) doesnt(`jumping it ${a} across at ${v}`, jump(a, v, hold)); }
  { const r = ski([[1712, 0, 74], [1750, 0, 74], [1850, 0, 50]], 1845); goes('The Last Laugh', r); assert.ok(r.ran && !r.pile, 'just over, and into it'); }   // (not jumped: he comes down short of it)
});
test('from the summit to the finish without stopping, through the new parts', () => {
  const a = ski([[-660, 0, 0], ...TOP['The Front Door'](50).slice(1, 3), [-515, 16, 48], [-490, -4, 50], ...TOP['The Staircase'](55).slice(1, 6), [-300, -12, 45], [-277, -24, 45], [-170, -27, null], [-140, -18, null], ...TOP['Stepping Stone'](80).slice(1), [60, -10, 45]], 55, true); for (const n of ['The Front Door', 'The Staircase', 'Black Ice', 'Stepping Stone']) goes(n, a);
  const b = ski([[1440, 0, 40], [1500, 0, 60], ...WOODS.Timber(null).slice(1), [1750, 1, null], [1860, 1, null]], R.finish, true); for (const n of ['Timber', 'The Last Laugh']) goes(n, b);
  const c = ski([[1440, 0, 40], ...WOODS['The Deer Path'](50), ...WOODS['The Narrows'](50).slice(1)], 1845, true); for (const n of ['The Deer Path', 'The Narrows']) goes(n, c);
});
test('the first cliffs below them: the slot if he keeps his speed down, the small drop if he doesn’t, and the big one flat out', () => {
  for (const v of [30, 45, 60]) goes('The Keyhole', over(180, -88, v, 240));
  for (const v of [60, 75]) goes('Granny Drop', over(170, 25, v, 235)); for (const v of [20, 35]) doesnt(`Granny Drop at ${v}`, over(170, 25, v, 235));
  for (const v of [78, 90]) goes('The Widowmaker', over(182, 0, v, 245)); for (const v of [25, 45, 60]) doesnt(`The Widowmaker at ${v}`, over(182, 0, v, 245));
});
test('anywhere else along them, it’s rocks, though it looks as if it might go', () => {
  for (const a of [-38, -34, -20, -16, 12, 47, 50]) for (const v of [30, 60, 80]) doesnt(`${a} across at ${v}`, over(170, a, v, 240));
});
test('the gap: anything short of flat out is short; and there’s a way across at a crawl', () => {
  const gap = (v) => ski([[400, -2, v], [428, -2, v], [500, -2, 55]], 490);
  for (const v of [76, 82, 88]) goes('Mind the Gap', gap(v)); for (const v of [20, 35, 60]) doesnt(`the gap at ${v}`, gap(v, 0));
  for (const v of [15, 25, 40]) goes('Tightrope', ski([[285, -46, v], [318, -54, v], [350, -67, v], [385, -72, v], [402, -71.4, v], [450, -71.4, v], [500, -55, 40]], 485));
  const short = gap(35), [x, y] = R.at(Z + 434, R.centre(Z + 434)); assert.ok(face.pit(Z + 434, 0) && face.pit(Z + 434, 5.6) && !face.pit(Z + 428, -71.4) && !face.pit(Z + 420, 0) && short.s < 450, `${short.s}`); assert.ok(L.terrainHeight(x, y) < L.terrainHeight(...R.at(Z + 420, R.centre(Z + 420))) - 25);
});
test('the last cliffs: a slot, a drop with some speed, and a bigger one with more', () => {
  for (const v of [30, 45, 60]) goes('The Back Stairs', over(655, 74, v, 716)); for (const v of [60, 75]) goes('Soft Landing', over(652, 4, v, 712)); for (const v of [20, 32]) doesnt(`Soft Landing at ${v}`, over(652, 4, v, 712));
  for (const v of [75, 85]) goes('The Last Resort', over(660, 32, v, 716)); for (const v of [20, 40]) doesnt(`The Last Resort at ${v}`, over(660, 32, v, 716));
  for (const a of [-46, -27, -12, 17, 44]) for (const v of [30, 60]) doesnt(`${a} across at ${v}`, over(652, a, v, 712));
});
// The ways through the lower half, each [how far down, how far across].
const LOWER = {
  Hopscotch: [[765, 0], [945, 2]], 'The Zigzag': [[770, -14], [785, -26], [800, -29], [816, -29], [830, -45], [843, -60], [862, -68], [880, -81], [895, -86], [912, -86], [940, -77]],
  'The Dogleg': [[960, 0], [985, 12], [1030, 30], [1068, 29], [1078, 31], [1104, 49], [1140, 54], [1172, 46]], 'The Chimney': [[960, 0], [985, -10], [1030, -22], [1075, -31], [1120, -45], [1165, -51]],
  'The Knife': [[1205, 14], [1218, 14], [1250, 7], [1286, -8], [1310, 0], [1332, 7], [1357, 4], [1384, -1], [1440, -1]], 'The Back Door': [[1195, -44], [1238, -60], [1290, -77], [1335, -71], [1384, -74], [1450, -74]], 'Round the Back': [[1200, 44], [1215, 47], [1240, 50], [1290, 66], [1335, 64], [1385, 56], [1440, 56]],
}, by = (name, v) => LOWER[name].map(([s, a]) => [s, a, v]);
test('the glacier: over the crevasses fast, or round them on the snow between', () => {
  for (const v of [72, 80, 88]) goes('Hopscotch', ski(by('Hopscotch', v), 942)); for (const v of [20, 35, 50]) doesnt(`the crevasses at ${v}`, ski(by('Hopscotch', v), 942));
  for (const v of [20, 35, 50]) goes('The Zigzag', ski(by('The Zigzag', v), 942));
  assert.ok(face.pit(Z + 907, 0) && !face.pit(Z + 907, -86)); let ice = 0; for (let s = Z + 890; s < Z + 915; s += 0.5) { const [x, y] = R.at(s, R.centre(s)); ice = Math.max(ice, L.iceAt(x, y) + L.sheerAt(x, y)); } assert.ok(ice > 0.5, `${ice}: it’s ice`);
});
test('three chutes through the buttresses: one bends, one has a step in it and won’t be rushed, and the wide one down the middle is a trap', () => {
  for (const v of [25, 45, 65]) goes('The Dogleg', ski(by('The Dogleg', v), 1205)); for (const v of [25, 40, 55]) goes('The Chimney', ski([...by('The Chimney', v), [1210, -34, 30]], 1205));
  for (const v of [80, 95]) doesnt(`The Chimney at ${v}`, ski([...by('The Chimney', v), [1210, -34, 30]], 1205));
  for (const v of [20, 35, 50, 65, 80, 95]) doesnt(`down the middle at ${v}`, ski([[985, 0, v], [1040, 1, v], [1100, 9, v], [1170, 4, v], [1210, 6, v]], 1212));
});
test('the knife-edge, and off the end of it with speed enough; the ways round, one each side; and on its other side, rocks', () => {
  for (const v of [55, 62, 70]) { const r = ski(by('The Knife', v), 1450); goes('The Knife', r); goes('The Long Goodbye', r); } for (const a of [0, 2]) doesnt('off the end at a crawl', over(1384, a, 18, 1445));
  for (const v of [25, 45, 65]) goes('The Back Door', ski(by('The Back Door', v), 1450)); for (const v of [55, 65]) goes('Round the Back', ski(by('Round the Back', v), 1450)); doesnt('Round the Back at 28', ski(by('Round the Back', 28), 1450));
  for (const v of [25, 40, 55]) doesnt(`where the slot looks to be, at ${v}`, over(1384, -21.5, v, 1445));
  for (const a of [-30, -12, 14, 24]) for (const v of [30, 55, 80]) doesnt(`${a} across at ${v}`, over(1384, a, v, 1445));
});
test('fallen, he’s put back above what he fell at, on snow, with more than one way still open', () => {
  assert.ok(face.backs.length >= 3); for (const b of face.backs) { const at = face.up(b.at, b.across), [x, y] = R.at(at, R.centre(at) + b.across); assert.ok(b.at < b.from && L.rockAt(x, y) < 0.1 && !face.pit(at, b.across) && L.slopeAt(x, y) < 1.25, `${b.at}`); }
  const { at, across } = face.backs.at(-1); for (const [name, i] of [['The Knife', 2], ['Round the Back', 2]]) goes(name, ski([[at, across, 6], [1222, 11, 25], ...by(name, name === 'Round the Back' ? 58 : 35).slice(i)], 1450));
});
test('stick to the middle and it’s jumps, all the way; the easy ways round are off to one side or the other, and to be looked for', () => {
  const ways = ['The Side Door', 'The Fire Escape', 'The Catwalk', 'The Keyhole', 'Tightrope', 'The Back Stairs', 'The Zigzag', 'The Back Door', 'The Deer Path'].map((n) => { const [a, b] = face.lines.find((l) => l.name === n).across; return (a + b) / 2; });
  assert.ok(ways.every((a) => Math.abs(a) > 40), `${ways}`); for (const k of [-1, 1]) { const there = ways.filter((a) => a * k > 0); assert.ok(there.length >= 4 && Math.max(...there.map(Math.abs)) - Math.min(...there.map(Math.abs)) > 25, `${there}`); }
  for (const [from, to] of [[-630, -540], [-500, -290], [-277, -145], [-125, 20], [130, 240], [300, 490], [610, 712], [985, 1212], [1500, 1700], [1705, 1845]]) for (const a of [-20, -10, 0, 10, 20]) { const r = ski([[from, a, 28], [to + 20, a, 28]], to); assert.ok(r.crash || r.s < to - 2 || (from === -277 && Math.abs(a) === 20), `${from}, ${a} across: ${says(r)}`); }
});
test('it’s not too much for the graphics card: the snow map is one picture, 4096 high at most, with nothing on top of anything else', () => {
  const parts = [{ x0: 0, y0: 0, s: 2, nx: 262, ny: (R.bounds.bottom + 170) / 2 + 12 }, { ...L.ravine }].map(({ x0, y0, s, nx, ny }) => ({ x0, y0, s, nx, ny })), whole = parts[1], [W, H] = layOut(parts); assert.ok(H <= 4096 && W <= 4096 && W * H < 4.6e6, `${W} × ${H}`);
  for (const p of parts) for (const q of parts) assert.ok(p === q || p.col0 + p.nx <= q.col0 || q.col0 + q.nx <= p.col0 || p.row0 + p.ny <= q.row0 || q.row0 + q.ny <= p.row0);
  const [a, b] = parts.slice(-2); assert.ok(a.y0 === whole.y0 && b.y0 + (b.ny - 1) * b.s === whole.y0 + (whole.ny - 1) * whole.s && a.y0 + (a.ny - 3) * a.s > b.y0 + b.s, 'its two halves overlap');
});
test('and there’s nothing dug into it: no trench, with a wall along both sides, but for the crack through the buttresses', () => {
  for (const s of [180, 410, 540, 735, Z + 110, Z + 250, Z + 540, Z + 740, Z + 965, Z + 1480]) { const z = (w) => L.terrainHeight(...R.at(s, w)) - L.landHeight(...R.at(s, w)), mid = R.centre(s); let wall = 0; for (let w = mid - 40; w < mid + 40; w += 0.5) wall = Math.max(wall, Math.abs(z(w + 0.5) - z(w)) / 0.5); assert.ok(wall < 2, `${s}: ${wall.toFixed(1)}`); }
});
test('from the top to the bottom, by any of the ways put together, with the slope coming down after him', () => {
  const A = { 'The Keyhole': [[60, -20, 40], [110, -76, 40], [135, -88, 40], [245, -88, 40]], 'Granny Drop': [[80, 24, 40], [150, 25, 62], [177, 25, 62], [235, 25, 50]], 'The Widowmaker': [[130, 0, null], [184, 0, null], [250, 0, 50]] };
  const B = { Tightrope: [[318, -54, 30], [350, -67, 30], [385, -72, 30], [402, -71.4, 30], [450, -71.4, 30], [470, -64, 45]], 'Mind the Gap': [[330, 0, 68], [380, 0, 72], [400, 0, null], [430, 0, null], [490, 0, 58]] };
  const C = { 'The Back Stairs': [[505, -30, 65], [545, 24, 65], [590, 66, 65], [625, 74, 65], [720, 74, 72]], 'Soft Landing': [[525, -1.5, 60], [610, -1.5, 60], [655, 4, 60], [720, 4, 79]], 'The Last Resort': [[590, 24, 60], [630, 32, 76], [662, 32, 76], [720, 30, 78]] };
  const D = ['Hopscotch', 'The Zigzag'], E = ['The Dogleg', 'The Chimney', 'The Dogleg'], F = ['The Knife', 'The Back Door', 'Round the Back'];
  const a = Object.keys(A), b = Object.keys(B); Object.keys(C).forEach((c, i) => { const r = ski([[40, 0, 0], ...A[a[i]], [285, i ? 0 : -46, i ? 50 : 32], ...B[b[i % 2]], ...C[c], ...(i ? by(D[i % 2], i === 1 ? 64 : 76) : [[760, 52, 74], [800, 46, 74], [850, 36, 74], [945, 30, 74]]), ...by(E[i], 48).slice(i ? 0 : 1), ...by(F[i], 58), [1500, 0, 60]], 1520, true); for (const name of [a[i], b[i % 2], c, D[i % 2], E[i], F[i]]) goes(name, r); });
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
  const told = [], q = new Lines(face, (l) => told.push(l.name)), down = (up, air = false) => { q.reset(); for (let s = 170; s < 260; s++) q.step(face.up(s, -88), -88, up(s), air); };
  down((s) => s < 200); down(() => false); down(() => true, true); assert.deepEqual(told, []); down(() => true); assert.deepEqual(told, ['The Keyhole']);
});
test('a flag goes where he points, from across the valley', () => {
  const [ex, ey] = R.at(R.finish * 1.8, -430), ez = L.landHeight(...R.at(R.finish * 0.5, 0)) + 40; for (const [s, a] of [[102, 0], [300, 8], [480, 20], [Z + 178, -34], [Z + 640, 30], [Z + 1210, 9], [Z + 1640, 10]]) { const [x, y] = R.at(s, R.centre(s) + a), z = L.terrainHeight(x, y), d = Math.hypot(x - ex, y - ey, z - ez), hit = strike(L, ex, ey, ez, (x - ex) / d, (y - ey) / d, (z - ez) / d); assert.ok(hit && Math.hypot(hit[0] - x, hit[1] - y) < 6, `${s}: ${hit}`); }
});
