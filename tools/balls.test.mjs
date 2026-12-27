// Snowballs forming in deep snow (src/snow/balls.js), on a plain slope that runs out onto the flat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Snowballs } from '../src/snow/balls.js';

const hill = (deep = 0.9, ice = 0, at = 60) => ({ terrainHeight: (x) => Math.max(0, at - x) * 0.7, snowDepthAt: () => deep, iceAt: () => ice, rockAt: () => 0 });
const roll = (L, secs, fps = 60, r = 0.12) => { const B = new Snowballs(L, { seeds: 0, big: 0.8, rand: () => 0.5 }), b = B.seed(0, 0, 3, 0, 0, r); let most = 0, up = 0; for (let i = 0; i < secs * fps; i++) { B.update(1 / fps, { x: b.x, y: 6, z: 0, v: 0 }); most = Math.max(most, b.r); up = Math.max(up, b.z - b.r - B.floor(b.x, b.y)); } return { B, b, most, up }; };

test('one rolls down through deep snow and grows, without leaping about', () => {
  const { b, up } = roll(hill(), 5); assert.ok(b.x > 15, `went ${b.x}`); assert.ok(b.r > 0.3 && b.r <= 0.85, `r ${b.r}`); assert.ok(up < 0.6, `up ${up}`);
});
test('none of that where the snow is thin, or it is ice', () => {
  for (const L of [hill(0.15), hill(0.9, 1)]) assert.ok(Math.abs(roll(L, 5).b.r - 0.12) < 1e-6);
});
test('it grows as much at 30 frames a second as at 60', () => {
  const at = (fps) => roll(hill(), 4, fps).b.r; assert.ok(Math.abs(at(30) / at(60) - 1) < 0.1, `${at(30)} ${at(60)}`);
});
test('out on the flat it comes to rest; crumbs and far ones are let go', () => {
  const L = hill(0.9, 0, 25), { b } = roll(L, 25); assert.ok(b.rest, `still going ${b.vx}`);
  const B = new Snowballs(L, { seeds: 0 }); B.seed(40, 0, 0, 0, 0, 0.07); B.seed(44, 0, 0, 0, 0, 0.4); B.seed(200, 0, 0, 0, 0, 0.4); for (let i = 0; i < 300; i++) B.update(1 / 60, { x: 40, y: 8, z: 0, v: 0 });
  assert.equal(B.list.length, 1);
});
test('never more of them than there may be, however hard he skis, and none left at the top again', () => {
  const B = new Snowballs(hill(), { many: 30, seeds: 5 }); for (let i = 0; i < 600; i++) { B.kicked(1 / 60, { x: 5, y: 0, vx: 15, vy: 0, h: 0, lat: 2 }, 3); if (i % 60 === 0) B.landed({ x: 5, y: 0, vx: 15, vy: 0 }, 1); B.update(1 / 60, { x: 5, y: 0, z: 40, vx: 15, vy: 0, v: 15 }); assert.ok(B.list.length <= 30); assert.ok(B.list.every((b) => Number.isFinite(b.x + b.y + b.z + b.r + b.vx))); }
  assert.ok(B.list.length > 10); B.reset(); assert.equal(B.list.length, 0);
});
test('a clean carve loosens few; a hard skid, many', () => {
  const n = (load) => { let c = 0; const B = new Snowballs(hill(), { seeds: 0 }), seed = B.seed; B.seed = function (...a) { c++; return seed.apply(this, a); }; for (let i = 0; i < 600; i++) B.kicked(1 / 60, { x: 5, y: 0, vx: 14, vy: 0, h: 0, lat: 0.3 }, load); return c; };
  assert.ok(n(0.35) <= 8, `carving ${n(0.35)}`); assert.ok(n(1.6) > 5 * n(0.35), `skidding ${n(1.6)}`);
});
