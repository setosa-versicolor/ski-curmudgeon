// Tumbledown's walls and trees (src/topple.js), on a plain slope.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Falls, fallTime } from '../src/topple.js';

const slope = (falls) => { const h = (x) => (200 - x) * 0.5, L = { course: { falls }, terrainHeight: h, obstaclesNear: () => [] }; L.run = { track: { floor: 7.5 }, at: (s, w) => [s, w], frame: (x, y) => ({ s: x, w: y }), headingAt: () => 0 }; return L; };
const skier = (s, w, v = 18) => ({ chuck: true, up: true, x: s, y: w, z: (200 - s) * 0.5, s, w, vx: v, vy: 0, vz: -v / 2, skis: { on: true, s: { tuck: 0 } } });
const ski = (F, me, secs, fps = 60) => { const hits = []; F.on.hit = (r, what, q, sp) => hits.push(what); F.on.block = () => false; for (let t = 0; t < secs; t += 1 / fps) { me.x += me.vx / fps; me.s = me.x; me.z = (200 - me.x) * 0.5; F.update(1 / fps, [me], me); } return hits; };
const WALL = { kind: 'wall', from: 80, to: 100, side: 1, high: 9, thick: 1.2, out: 10.5, when: 0 }, TREE = { kind: 'tree', at: 90, side: 1, out: 11, len: 16, when: 0.5 };

test('it takes as long to fall as it ought to, a taller one longer', () => {
  assert.ok(fallTime(0.05, 0.25, 9) > 1 && fallTime(0.05, 0.25, 9) < 2.6); assert.ok(fallTime(0.05, 0.25, 16) > fallTime(0.05, 0.25, 9));
});
test('a wall stands till he comes, lands about as he gets there, and misses whoever is on the far side', () => {
  const F = new Falls(slope([WALL]), () => 0.5), me = skier(0, -4); let broke = null; F.on.smash = () => { broke ??= me.s; };
  assert.ok(F.slabs.every((q) => q.state === 'up')); const hits = ski(F, me, 6.5);
  assert.ok(broke > 60 && broke < 95, `broke with him at ${broke}`); assert.ok(F.slabs.every((q) => q.state === 'gone')); assert.ok(!hits.includes('slab'), `${hits}`); assert.ok(F.clumps.list.length > 20);
});
test('and flattens whoever stays under it', () => {
  let n = 0; for (let k = 0; k < 8; k++) { const F = new Falls(slope([WALL]), () => 0.5); F.groups[0].when = 0; if (ski(F, skier(0, 5), 6.5).includes('slab')) n++; } assert.ok(n >= 5, `${n} of 8`);
});
test('a tree comes down across, bounces, and lies on the snow, there to be jumped, or run into and broken', () => {
  for (const [up, what] of [[0, true], [2.2, false]]) {
    const F = new Falls(slope([TREE]), () => 0.5), me = skier(0, 2); F.groups[0].when = 0.9; const hits = []; F.on.hit = (r, w) => hits.push(w);
    for (let t = 0; t < 7; t += 1 / 60) { me.x += me.vx / 60; me.s = me.x; me.z = (200 - me.x) * 0.5 + (Math.abs(me.x - 90) < 8 ? up : 0); F.update(1 / 60, [me], me); }
    const q = F.trees[0]; assert.equal(q.state, what ? 'gone' : 'down'); assert.ok(q.bounced > (what ? 0 : 1) && q.a > 1.2 && q.a < 1.8, `angle ${q.a}`); assert.equal(hits.length > 0, what, `${up}: ${hits}`);
  }
});
test('the canyon comes down behind him, never in front; and catches him if he stops', () => {
  const C = { kind: 'canyon', from: 60, to: 180, high: 9, out: 10.8, speed: [15, 21], lead: 11 };
  let F = new Falls(slope([C]), () => 0.5), me = skier(0, 0, 24), first = Infinity; F.on.smash = (q) => { first = Math.min(first, me.s - q.s); }; let hits = ski(F, me, 14);
  assert.ok(first > 0, `one came down ${-first} m in front`); assert.ok(!hits.includes('slab')); assert.ok(F.slabs.every((q) => q.state === 'gone'));
  F = new Falls(slope([C]), () => 0.5); me = skier(0, 3, 20); F.on.hit = (r, w) => { hits.push(w); }; hits = []; for (let t = 0; t < 12; t += 1 / 60) { if (me.x > 100) me.vx = 0; me.x += me.vx / 60; me.s = me.x; me.z = (200 - me.x) * 0.5; F.update(1 / 60, [me], me); } assert.ok(hits.includes('slab'));
});
test('for the Hoos: the other side of a wall, over a tree, up the middle of the canyon', () => {
  const F = new Falls(slope([WALL, { ...TREE, at: 130, len: 22 }, { kind: 'canyon', from: 170, to: 190, high: 9, out: 10.8, speed: [15, 21], lead: 11 }]), () => 0.5); F.groups[0].warned = F.groups[1].warned = 1;
  assert.ok(F.ahead(60, 3, 40).to < -3); assert.ok(F.ahead(110, 0, 40).jump); assert.ok(F.ahead(150, 6, 40).dash && F.ahead(150, 6, 40).to < 2); assert.equal(F.ahead(60, 3, 40, new Set([0])), null);
});
