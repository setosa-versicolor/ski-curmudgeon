// What a run was worth, and what's told of it (src/story.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Story, medalFor, nextMedal, grumble, SKI, AIR, FALL } from '../src/story.js';

const courses = JSON.parse(readFileSync(new URL('../courses/index.json', import.meta.url)));
test('every course has medals to win: a race for its first three, the rest by time or points, harder as they get better', () => {
  for (const c of courses) {
    const own = JSON.parse(readFileSync(new URL(`../courses/${c.id}.json`, import.meta.url)));
    if (own.race) { assert.equal(c.medals, undefined, c.id); continue; }
    const score = !!own.park || !!own.pipe, g = c.medals[own.challenge ? 'gates' : score ? 'score' : 'time']; assert.equal(g.length, 3, c.id); assert.ok(score ? g[0] > g[1] && g[1] > g[2] : g[0] < g[1] && g[1] < g[2], c.id);
  }
});
test('medals', () => {
  const T = { time: [50, 60, 80] }, S = { score: [900, 500, 100] };
  assert.deepEqual([49, 50, 55, 80, 81].map((time) => medalFor(T, { time })), [3, 3, 2, 1, 0]);
  const G = { gates: [5, 4, 2] }; assert.deepEqual([0, 1, 2, 4, 5].map((gates) => medalFor(G, { gates })), [0, 0, 1, 2, 3]); assert.equal(medalFor(G, {}), 0); assert.deepEqual(nextMedal(G, 1), { name: 'Silver', at: 4 });
  assert.deepEqual([1000, 500, 99, 0].map((score) => medalFor(S, { score })), [3, 2, 0, 0]);
  assert.deepEqual([1, 2, 3, 4, 8].map((place) => medalFor(undefined, { place, time: 9 })), [3, 2, 1, 0, 0]);
  assert.equal(medalFor(T, {}), 0); assert.equal(medalFor(undefined, {}), 0);
  assert.deepEqual(nextMedal(T, 0), { name: 'Bronze', at: 80 }); assert.deepEqual(nextMedal(S, 2), { name: 'Gold', at: 900 }); assert.equal(nextMedal(T, 3), null); assert.equal(nextMedal(undefined, 1), null);
});
test('his line: a point every few metres, a gap where he was carried back up, and his top speed', () => {
  const S = new Story(); for (let i = 0; i <= 400; i++) S.step(i * 0.25, 0, i === 200 ? 30 : 10, SKI); assert.ok(S.pts.length > 35 && S.pts.length < 45, `${S.pts.length}`);
  S.step(20, 0, 5, SKI); assert.ok(S.pts.at(-1).cut); assert.equal(S.top.v, 30); assert.ok(Math.abs(S.pts[S.top.i].x - 50) < 3);
  S.step(24, 0, 60, FALL); assert.equal(S.top.v, 30, 'tumbling is no way to be fast'); S.reset(); assert.equal(S.pts.length, 0);
});
test('what is told: his best jump once, in the middle of it; his worst falls named and the rest crossed; in order, and not too many', () => {
  const S = new Story(); for (let i = 0; i < 100; i++) { S.step(i * 3, 0, 10, i > 20 && i < 31 ? AIR : SKI); if (i === 30) { S.flew(1.5, 30); S.flew(0.9, 12); } if (i > 40 && i % 10 === 0) S.mark('wipe', i, `fall ${i}`); }
  S.step(300, 0, 22, SKI); const list = S.tell(79); assert.equal(list.filter((m) => m.kind === 'air').length, 1); assert.ok(Math.abs(list.find((m) => m.kind === 'air').i - 25) <= 1);
  assert.equal(list.filter((m) => m.kind === 'wipe').length, 5); assert.deepEqual(list.filter((m) => m.kind === 'wipe' && m.text).map((m) => m.text), ['fall 70', 'fall 80', 'fall 90']);
  assert.ok(list.every((m, i) => !i || m.i >= list[i - 1].i)); assert.ok(list.filter((m) => m.text).length <= 7); assert.ok(list.some((m) => m.text === '79 km/h'));
});
test('he always has something to say', () => {
  for (const e of [{ cut: true }, { place: 1, of: 8 }, { place: 8, of: 8 }, { place: 3, of: 8 }, { falls: 6 }, { medal: 3 }, { first: true }, { best: true }, { falls: 1 }, {}]) for (const k of [0, 0.5, 0.9999]) assert.ok(grumble({ falls: 0, medal: 0, ...e }, k).length > 5);
});
