// The jump: tapped, a quick hop; held, a high one (src/skis.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMountain } from '../src/mountain.js';
import { Skis } from '../src/skis.js';
import { Grind } from '../src/rails.js';

const course = (id) => buildMountain(JSON.parse(readFileSync(new URL(`../courses/${id}.json`, import.meta.url))));
const RUN = course('curmudgeon-run'), PARK = course('candy-cane-park');

// Skiing down course L from s, w at v (m/s): Jump goes down after `wait` s, for `hold` s. How high he gets off the snow, for how long, and onto what.
function jump(L, s0, w, v, hold, { fps = 60, wait = 0.1, whole = false, high = false } = {}) {
  const R = L.run, player = { pos: {}, keys: new Set(), stick: { x: 0, y: 0 }, hv: {}, surf: L.surfaces, rig: { land() {} }, jumpHeld: false }, got = { top: 0, air: 0, crash: null, rail: null };
  const [x, y] = R.at(s0, w), h = R.headingAt(s0), fall = (L.terrainHeight(x + Math.cos(h), y + Math.sin(h)) - L.terrainHeight(x - Math.cos(h), y - Math.sin(h))) / 2;
  player.pos.z = L.terrainHeight(x, y);
  const k = Object.assign(Object.create(Skis.prototype), { park: !!R.park, ctx: { player, L, puffs: { burst() {}, spawn() {} } }, skis: [], poles: [], loose: [], pose() {}, effects() {}, crash(why) { got.crash = why; this.on = false; } });
  if (k.park) { k.grind = new Grind(k); k.grind.onCatch = (r) => { got.rail = r; }; }
  k.equip(x, y, h); Object.assign(k.s, { vx: Math.cos(h) * v, vy: Math.sin(h) * v, vz: fall * v });
  let t = 0, down = false, up = false; const rest = k.s.z - L.terrainHeight(x, y);
  for (; t < 6 && k.on && !got.rail; t += 1 / fps) {
    if (!down && t >= wait && (whole || !k.s.air)) { down = t + 1e-9; if (high) k.popReq = 'high'; else { player.jumpHeld = hold > 0; player.ride.jump(); } }
    if (down && t - down >= hold) player.jumpHeld = false;
    k.step(1 / fps); if (!down) continue;
    if (k.s.air) { up = true; got.air += 1 / fps; got.top = Math.max(got.top, k.s.z - L.terrainHeight(k.s.x, k.s.y) - rest); } else if (up) break;
  }
  return got;
}

test('a tap is a hop, low and quick, however fast he goes; held, as high as ever', () => {
  for (const v of [4, 12, 20]) for (const s of [150, 420]) {
    const tap = jump(RUN, s, 0, v, 0.08), held = jump(RUN, s, 0, v, 0.5), ever = jump(RUN, s, 0, v, 0, { high: true });
    assert.ok(tap.top > 0.9 && tap.top < 1.7 && tap.air < 1, `tap at ${v}: ${tap.top.toFixed(2)} m, ${tap.air.toFixed(2)} s`);
    assert.ok(Math.abs(held.top / ever.top - 1) < 0.08, `held at ${v}: ${held.top.toFixed(2)} m, was ${ever.top.toFixed(2)}`);
    if (v > 10) assert.ok(held.top > tap.top * 2);
  }
});
test('it builds up fast: all of it in a quarter of a second, and more the longer he holds', () => {
  const at = [0, 0.14, 0.17, 0.2, 0.26, 0.6].map((q) => jump(RUN, 150, 0, 15, q).top);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] > at[i - 1] - 0.01, at.map((q) => q.toFixed(2)).join(' '));
  assert.ok(at[4] > at[5] * 0.97);
});
test('the same jump at any frame rate', () => {
  for (const q of [0.05, 0.5]) { const [a, b, c] = [30, 60, 120].map((fps) => jump(RUN, 150, 0, 15, q, { fps }).top); assert.ok(Math.abs(a / b - 1) < 0.12 && Math.abs(c / b - 1) < 0.12, `${q}: ${a} ${b} ${c}`); }
});
test('a tap beside a rail puts him on it, with metres to spare', () => {
  let on = 0, n = 0;
  for (const r of PARK.run.rails.filter((q) => q.up.every((u) => u <= 0.7)).slice(0, 5)) for (const lead of [-2, 3, 7]) { n++; if (jump(PARK, r.at - lead, r.across, 12, 0.08, { wait: 0 }).rail) on++; }
  assert.ok(on === n, `${on} of ${n}`);
});

// Coming down turned `off` degrees from the way he's going, having spun himself all of that (or own) in the air.
const GULCH = course('grumble-gulch');
function down(L, off, { t = 0.7, own = off, quick = false, railed = false, easygoing = false } = {}) {
  const R = L.run, at = R.top + 60, [x, y] = R.at(at, R.centre?.(at) ?? 0), dir = R.headingAt(at), a = (off * Math.PI) / 180;
  const s = { x, y, vx: 9 * Math.cos(dir), vy: 9 * Math.sin(dir), h: dir - a, spinAcc: a, own: Math.abs((own * Math.PI) / 180), flip: 0, flipAcc: 0, airT: t, quick, railed, line: [] };
  const k = Object.assign(Object.create(Skis.prototype), { s, easygoing, ctx: { L, player: { surf: L.surfaces, rig: { land() {} } }, puffs: { burst() {}, spawn() {} } }, crash() {} }), sl = k.slopeAt(x, y, L.terrainHeight(x, y)); s.vz = sl.x * s.vx + sl.y * s.vy - 3;
  k.land(L.terrainHeight(x, y)); const left = Math.abs(Math.atan2(Math.sin(s.h - dir), Math.cos(s.h - dir)));
  return k.lastAir.crash ?? Math.round((left * 180) / Math.PI);
}
test('spun sideways off a jump he falls, short hop or long, on any course', () => {
  for (const L of [RUN, PARK, GULCH]) for (const off of [60, 90, 120, -90, 270]) for (const o of [{ t: 0.4, quick: true }, { t: 0.8, quick: true }, { t: 0.55 }, { t: 1.5 }]) assert.equal(down(L, off, o), 'across', `${off} degrees, ${JSON.stringify(o)}`);
});
test('he needn’t be perfectly straight, and nobody straightens him: forwards or backwards, he comes down as he is', () => {
  for (const L of [RUN, PARK, GULCH]) for (const t of [0.5, 1.5]) for (const off of [0, 30, 150, 180]) assert.equal(down(L, off, { t }), off);
  assert.equal(down(RUN, 41, { t: 0.7, quick: true }), 41); assert.equal(down(RUN, 41, { t: 1.5 }), 'across');
});
test('off a rail sideways he’s let off, and over a bump, or in the middle of a skid; and so are the Hoos', () => {
  assert.equal(down(PARK, 90, { own: 0, railed: true }), 0); assert.equal(down(PARK, 90, { own: 90, railed: true }), 'across', 'but not if he spins off it');
  assert.equal(down(RUN, 90, { t: 0.1 }), 90); assert.equal(down(RUN, 80, { t: 0.4, own: 5 }), 80);
  assert.equal(down(RUN, 90, { t: 0.7, quick: true, easygoing: true }), 0);
});
test('a hop in the middle of a turn, stick held over, isn’t a spin; steering afresh in the air is', () => {
  for (const L of [RUN, GULCH]) for (const fresh of [false, true]) {
    const R = L.run, player = { pos: {}, keys: new Set(), stick: { x: 0, y: 0 }, hv: {}, surf: L.surfaces, rig: { land() {} }, jumpHeld: false };
    const s0 = L === RUN ? 420 : 500, [x, y] = R.at(s0, R.centre?.(s0) ?? 0), h = R.headingAt(s0); player.pos.z = L.terrainHeight(x, y); let end = null, spun = 0;
    const k = Object.assign(Object.create(Skis.prototype), { park: false, ctx: { player, L, puffs: { burst() {}, spawn() {} } }, skis: [], poles: [], loose: [], pose() {}, effects() {}, onLand(a) { if (a.t > 0.2) { end = 'ok'; spun = a.spin; } }, crash() { end = 'fell'; spun = this.s.spinAcc; this.on = false; } });
    k.equip(x, y, h); k.s.vx = 9 * Math.cos(h); k.s.vy = 9 * Math.sin(h);
    for (let i = 0; i < 180 && !end; i++) { if (i === 20) { assert.ok(!k.s.air); player.ride.jump(); } player.stick.x = i < 8 ? 0 : fresh ? (k.s.air && k.s.airT > 0.05 ? 0.9 : 0) : 0.9; k.step(1 / 60); }
    if (fresh) assert.ok(Math.abs(spun) > 1, `spun ${spun}`); else { assert.equal(end, 'ok'); assert.ok(Math.abs(spun) < 0.6, `spun ${spun}`); }
  }
});
