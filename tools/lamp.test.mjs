// Last Light's lamp and torches (src/lamp.js), without a mountain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Lamp, offTheLine, BURN } from '../src/lamp.js';

const setUp = () => {
  const said = [], L = { course: { night: { torches: [[20, 0], [50, 3], [90, 0]], lights: 100, banner: 0 } }, terrainHeight: () => 0, snowDepthAt: () => 0, ravine: { drops: [{ at: 100, height: 20 }] } };
  L.run = { at: (s, w) => [s, w], centre: () => 0 };
  const lamp = new Lamp({ L, toast: (t) => said.push(t), player: {} });
  const go = (from, to, w, v = 10, more = {}) => { for (let s = from; s < to; s += v / 60) lamp.update(1 / 60, { x: s, y: w, z: 0, v, vx: v, vy: 0, air: false, ...more }, s); };
  return { lamp, said, go };
};

test('it burns down away from the torches, and a torch lights it afresh', () => {
  const { lamp, go } = setUp();
  go(1, 12, 10); assert.ok(Math.abs(lamp.level - (1 - 1.1 * BURN)) < 0.02, `level ${lamp.level}`); assert.equal(lamp.count, 0);
  go(12, 25, 2); assert.equal(lamp.count, 1); assert.ok(lamp.level > 0.95);
  go(25, 14, 2); go(14, 25, 2); assert.equal(lamp.count, 1, 'the same torch counts once');
});
test('nearly out, he is told once, and it never leaves him quite blind', () => {
  const { lamp, said, go } = setUp(); go(1, 95, 40, 5);
  assert.equal(lamp.level, 0); assert.ok(lamp.bright > 0.1); assert.equal(said.filter((t) => /going out/.test(t)).length, 1);
});
test('a drop is heard from a way off, louder the nearer', () => {
  const { lamp, go } = setUp(); go(5, 10, 0); assert.equal(lamp.hear, 0); go(10, 60, 0); const far = lamp.hear; go(60, 95, 0); assert.ok(far > 0.1 && lamp.hear > far * 2);
});
test('over the edge the northern lights come out, time slows a while, and it all starts again at the top', () => {
  const { lamp, go } = setUp(); go(80, 101, 0); assert.ok(!lamp.lights || lamp.aurora < 0.1);
  go(101, 102, 0, 10, { air: true }); assert.ok(lamp.lights && lamp.pace < 0.7, `pace ${lamp.pace}`);
  for (let i = 0; i < 200; i++) lamp.update(1 / 60, { x: 130, y: 0, z: 0, v: 10, vx: 10, vy: 0, air: true }, 130);
  assert.equal(lamp.pace, 1); assert.equal(lamp.aurora, 1); assert.equal(lamp.level, 1);
  lamp.reset(); assert.ok(!lamp.lights && lamp.aurora === 0 && lamp.count === 0 && lamp.torches.every((t) => !t.lit));
});
test('skied into, a torch bends over and springs back up', () => {
  const { lamp, go } = setUp(); go(15, 21, 0, 15); const t = lamp.torches[0]; assert.ok(Math.abs(t.lean) > 0.1);
  for (let i = 0; i < 400; i++) lamp.update(1 / 60, { x: 60, y: 30, z: 0, v: 0, vx: 0, vy: 0, air: false }, 25); assert.equal(t.lean, 0);
});
test('how far off the line of torches', () => { const T = [[0, 0], [10, 0], [20, 10]]; assert.equal(offTheLine(T, 5, 3), 3); assert.equal(offTheLine(T, -4, 0), 4); assert.ok(offTheLine(T, 15, 5) < 1e-9); });
test('on Last Light the lamp is half gone by the next torch, and as good as out if he misses one', () => {
  const N = JSON.parse(readFileSync(new URL('../courses/last-light.json', import.meta.url))).night, S = [...new Set([N.banner, ...N.torches.map((t) => t[0]).filter((s) => s > N.banner + 5 && s < N.lights)])];
  const left = (m, v) => 1 - (m / v) * BURN; for (let i = 1; i < S.length; i++) { const k = left(S[i] - S[i - 1] - 8, 18); assert.ok(k > 0.35 && k < 0.7, `${S[i]}: ${k}`); if (i > 1) assert.ok(left(S[i] - S[i - 2] - 8, 18) < 0.12, `missing ${S[i - 1]}`); }
  for (const [s, a] of N.torches) assert.ok(offTheLine(N.way, s, a) < 0.01, `${s} is off the way`);
});
