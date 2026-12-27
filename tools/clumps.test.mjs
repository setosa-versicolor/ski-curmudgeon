// Lumps of snow rolling (src/snow/clumps.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Clumps } from '../src/snow/clumps.js';

test('one rolls down a hill: faster and faster, turning as fast as it goes', () => {
  const C = new Clumps({ floor: (x) => -0.5 * x }), b = C.add({ x: 0, y: 0, z: 2, r: 1 }); for (let i = 0; i < 180; i++) C.update(1 / 60);
  const v = Math.hypot(b.vx, b.vz); assert.ok(v > 6 && v < 30, `speed ${v}`); assert.ok(Math.abs(b.w[1] / v - 1) < 0.12, `spin ${b.w[1]} speed ${v}`); assert.ok(Math.abs(b.y) < 1e-6);
});
test('one knocks into another, and it goes off', () => {
  const C = new Clumps({ floor: () => 0 }), a = C.add({ x: 0, y: 0, z: 0.86, vx: 10, r: 1 }), b = C.add({ x: 4, y: 0, z: 0.86, r: 1, rest: true }); let most = 0, left = 9; for (let i = 0; i < 40; i++) { C.update(1 / 60); if (b.vx > most) { most = b.vx; left = a.vx; } }
  assert.ok(most > 3.2 && left < 3, `${left} ${most}`); assert.ok(b.x > a.x + 1.7 && b.vx > 1 && Math.abs(b.w[1] - b.vx) < 0.1);
});
test('into the far wall of a crevasse: it falls in, it is never thrown up out of it', () => {
  for (const fps of [60, 30]) { const C = new Clumps({ floor: (x) => (x > 20 && x < 32 ? -17 : 0) }); for (let i = 0; i < 30; i++) C.add({ x: Math.random() * 8, y: i * 3, z: 1.5, vx: 14 + Math.random() * 8, r: 0.5 + Math.random() * 1.8 }); let top = 0; for (let i = 0; i < fps * 6; i++) { C.update(1 / fps); for (const b of C.list) if (b.x > 20) top = Math.max(top, b.z - b.r); } assert.ok(top < 2.5, `up at ${top}`); assert.ok(C.list.filter((b) => b.z < -8).length > 8); }
});
test('too hard a landing breaks one up', () => { const C = new Clumps({ floor: () => 0 }); C.add({ x: 0, y: 0, z: 25, r: 1.5 }); for (let i = 0; i < 200; i++) C.update(1 / 60); assert.ok(C.list.length >= 3); });

test('an avalanche keeps its lumps going, at 30 frames a second too, and drops them all in the crevasse', async () => {
  const { Avalanche } = await import('../src/avalanche.js'), h = (x) => 600 - x * 0.7 - 8 * (x > 200) - 17 * (x > 402 && x < 417), run = { centre: () => 0, at: (s, w) => [s, w], frame: (x, y) => ({ s: x, w: y }), headingAt: () => 0 };
  const A = new Avalanche({ terrainHeight: h, run, ravine: { gaps: [{ at: 402, wide: 15 }] } }, { from: 0, stop: 401, pace: 21, gap: [[0, 50]] }); A.start(); let least = 99, broke = 0; A.lumps.onBreak = () => broke++;
  for (let i = 0; i < 30 * 30; i++) { A.update(1 / 30, { s: 60 + i * 0.75, w: 0 }); if (i > 90 && !A.poured) least = Math.min(least, A.lumps.list.length); assert.ok(A.lumps.list.every((b) => Number.isFinite(b.x + b.vx + b.z + b.w[0]) && b.x < 417 + b.r + 1.5)); }
  assert.ok(least > 35, `only ${least}`); assert.ok(broke > 0); assert.ok(A.poured > 5);
});
