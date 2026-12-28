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
