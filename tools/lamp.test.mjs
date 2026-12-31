// Last Light's lamp and torches (src/lamp.js), without a mountain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Lamp, offTheLine, BURN, DARK, AGAIN } from '../src/lamp.js';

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
test('burnt down, it goes out: a few seconds to get to a torch, and saved if he does', () => {
  const { lamp, said, go } = setUp(); let lost = 0; lamp.onLost = () => lost++; go(1, 40, 40, 5); assert.ok(lamp.out && lamp.level === 0 && lamp.bright === 0 && !lamp.lost); assert.equal(said.filter((t) => /going out/.test(t)).length, 1); assert.equal(said.filter((t) => /Lamp’s out/.test(t)).length, 1);
  go(48, 50, 3); assert.ok(!lamp.out && lamp.level > 0.9 && lamp.bright > 0.9 && lost === 0); assert.equal(said.at(-1), 'Just in time!');
});
test('too long in the dark and that is it, once; but not while he is in the air, nor lying in the snow', () => {
  const { lamp, go } = setUp(); let lost = 0; lamp.onLost = () => lost++; const on = (t, more) => { for (let i = 0; i < t * 60; i++) lamp.update(1 / 60, { x: 30, y: 40, z: 0, v: 5, vx: 5, vy: 0, air: false, ...more }, 30); };
  on(5, { down: true }); assert.equal(lamp.level, 1, 'it does not burn while he is down'); on(1 / BURN + 0.1); assert.ok(lamp.out); on(DARK - 0.3); assert.equal(lost, 0); on(3, { down: true }); assert.equal(lost, 0);
  on(1, { air: true }); assert.equal(lost, 0); on(0.1); assert.equal(lost, 1); go(50, 55, 3); on(2); assert.ok(lost === 1 && lamp.lost && lamp.level === 0); lamp.reset(); assert.ok(!lamp.lost && !lamp.out && lamp.level === 1);
});
test('back in his skis after a fall, there is enough of it to get going by', () => { const { lamp, go } = setUp(); go(1, 40, 40, 5); assert.ok(lamp.out); lamp.again(); assert.ok(!lamp.out && lamp.level === AGAIN); lamp.level = 0.9; lamp.again(); assert.equal(lamp.level, 0.9); });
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
test('with friends: a torch flares as one goes by, and is still his to light; time doesn’t slow; and lost, he’s lit again at the last one he passed', () => {
  const { lamp, go } = setUp(), flared = []; lamp.onFlare = (t) => flared.push(t.s); lamp.ctx.L.course.race = { only: true };
  lamp.passed({ x: 50, y: 2, z: 0 }); lamp.passed({ x: 51, y: 2, z: 0 }); assert.deepEqual(flared, [50]); assert.equal(lamp.count, 0); go(1, 52, 2); assert.equal(lamp.count, 2);
  go(52, 88, 40, 3); assert.ok(lamp.lost); assert.equal(lamp.last.s, 50); lamp.relight(); assert.ok(!lamp.lost && !lamp.out && lamp.level === 1);
  go(99, 102, 0, 10, { air: true }); assert.ok(lamp.lights); assert.equal(lamp.pace, 1);
});
test('skied into, a torch bends over and springs back up', () => {
  const { lamp, go } = setUp(); go(15, 21, 0, 15); const t = lamp.torches[0]; assert.ok(Math.abs(t.lean) > 0.1);
  for (let i = 0; i < 400; i++) lamp.update(1 / 60, { x: 60, y: 30, z: 0, v: 0, vx: 0, vy: 0, air: false }, 25); assert.equal(t.lean, 0);
});
test('how far off the line of torches', () => { const T = [[0, 0], [10, 0], [20, 10]]; assert.equal(offTheLine(T, 5, 3), 3); assert.equal(offTheLine(T, -4, 0), 4); assert.ok(offTheLine(T, 15, 5) < 1e-9); });
test('on Last Light the lamp is half gone by the next torch, and as good as out if he misses one', () => {
  const N = JSON.parse(readFileSync(new URL('../courses/last-light.json', import.meta.url))).night, S = [...new Set([N.banner, ...N.torches.map((t) => t[0]).filter((s) => s > N.banner + 5 && s < N.lights)])];
  const left = (m, v) => 1 - (m / v) * BURN; for (let i = 1; i < S.length; i++) { const k = left(S[i] - S[i - 1] - 8, 18); assert.ok(k > 0.35 && k < 0.7, `${S[i]}: ${k}`); if (i > 1) assert.ok(left(S[i] - S[i - 2] - 8, 18) < 0.12, `missing ${S[i - 1]}`); if (i > 1) assert.ok((S[i] - S[i - 2] - 6) / 18 < 1 / BURN + DARK - 1, `one missed is not the end of it: ${S[i - 1]}`); if (i > 2) assert.ok((S[i] - S[i - 3] - 6) / 18 > 1 / BURN + DARK - 1.2, `two missed (nearly always) is: ${S[i]}`); }
  for (const [s, a] of N.torches) assert.ok(offTheLine(N.way, s, a) < 0.01, `${s} is off the way`);
});
