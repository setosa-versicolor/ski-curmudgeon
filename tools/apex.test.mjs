import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GateRun, GATE_POINTS } from '../src/challenge.js';
import { medalFor } from '../src/story.js';

const read = name => JSON.parse(readFileSync(new URL(`../courses/${name}.json`, import.meta.url)));
const course = read('apex-line'), goals = read('index').find(c => c.id === course.id).medals;

test('all four gates and a finish on the deadline earn bronze without tricks', () => {
  const c = new GateRun(course);
  c.step(course.banner.at, 0, 12, true);
  assert.equal(c.time, 0);
  for (const g of c.gates) {
    c.step(g.at, g.across, 3, true, true);
    c.step(g.at + g.short, g.across, 2, true, false);
  }
  assert.equal(c.finished, false);
  c.step(course.finish, 0, c.limit - c.time, true);
  assert.equal(c.finished, true);
  assert.equal(c.failure, '');
  assert.equal(c.cleared, 4);
  assert.equal(medalFor(goals, {score: c.cleared * GATE_POINTS}), 1);
});

test('check the gate edge at the lip, and count it only once', () => {
  const c = new GateRun(course), g = c.gates[0];
  c.step(g.at - 1, g.across, 6, true);
  c.step(g.at + 1, g.across + 2 * g.gate, 0.1, true, true);
  c.step(g.at - 1, g.across, 1, true);
  c.step(g.at + 1, g.across, 1, true);
  assert.equal(c.cleared, 0);
  c.step(g.at + g.long, g.across, 2, true, false);
  assert.equal(c.cleared, 1);
  assert.equal(c.failure, '');
});

test('missing a gate or tumbling across it ends the attempt', () => {
  for (const skiing of [true, false]) {
    const c = new GateRun(course), g = c.gates[0];
    c.step(g.at, g.across + (skiing ? g.gate + 0.01 : 0), 7, skiing);
    assert.equal(c.failure, 'Missed gate 1');
    assert.equal(c.finished, true);
    assert.equal(c.cleared, 0);
  }
});

test('clock starts at the banner and keeps running through crashes', () => {
  const c = new GateRun(course);
  c.step(course.banner.at + course.banner.at - course.start, 0, 2, true);
  assert.equal(c.time, 1);
  c.step(c.s, 0, c.limit, false);
  assert.equal(c.failure, 'Time up');
  assert.equal(c.finished, true);
});

import { buildMountain } from '../src/mountain.js';
import { Skis } from '../src/skis.js';
import { Grind } from '../src/rails.js';

const L = buildMountain(course), R = L.run;
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));

// Drive only the stick. Use the real snow, takeoff, spin and touchdown physics.
function ride(fps, rotation, steer = true) {
  const c = new GateRun(course), jumps = [];
  const [x, y] = R.at(R.top, 0), h = R.headingAt(R.top);
  const player = { pos: {z: L.terrainHeight(x, y)}, keys: new Set(), stick: {x: 0, y: 0},
    hv: {}, surf: L.surfaces, rig: { land() {} } };
  const k = Object.assign(Object.create(Skis.prototype), {
    park: true, ctx: { player, L, puffs: { burst() {}, spawn() {} } },
    skis: [], poles: [], loose: [], pose() {}, effects() {}, crash() { this.on = false; }
  });
  k.grind = new Grind(k);
  k.equip(x, y, h);
  const a = k.s;
  for (let i = 0; i < fps * 30 && k.on && !c.finished; i++) {
    const target = c.gates[c.cleared]?.across ?? 0;
    const heading = Math.atan2(Math.sin(a.h - h), Math.cos(a.h - h));
    const error = clamp((target - c.w) / 13, 0.48) - heading + a.steer * 0.15;
    const air = a.air;
    if (steer) player.stick.x = air ? Number(a.spinAcc < rotation - 0.73) : clamp(-error * 3, 1);
    k.step(1 / fps);
    const { s, w } = R.frame(a.x, a.y);
    c.step(s, w, 1 / fps, k.on, a.air);
    if (air && !a.air) jumps.push(k.lastAir);
  }
  return { c, jumps };
}

test('straight lining fails and an unfinished quarter turn crashes', () => {
  assert.equal(ride(60, 0, false).c.failure, 'Missed gate 1');
  assert.equal(ride(60, Math.PI / 2).c.failure, 'Crashed on jump 1');
});

for (const fps of [30, 60]) test(`four clean 360s within the clock at ${fps} fps`, () => {
  const { c, jumps } = ride(fps, Math.PI * 2);
  assert.equal(c.failure, '');
  assert.ok(c.finished && c.cleared === 4);
  assert.equal(jumps.length, 4);
  for (const j of jumps) assert.ok(j.t > 2 && Math.abs(j.spin - Math.PI * 2) < 0.3);
});

test('Apex rail needs a centered approach along the steel', () => {
  const grind = new Grind({ctx: { L }, expert: true}), r = R.rails.find(r => !r.box);
  function catchAt(offset, side) {
    const z = r.z(4);
    return grind.catches({ x: r.x + offset, y: r.y - 4, z: z - 0.01,
      vx: side, vy: -20, vz: -15, flip: 0, h: r.heading }, z + 0.1);
  }
  assert.equal(catchAt(0.2, 0), false);
  assert.equal(catchAt(0, 4), false);
  assert.equal(catchAt(0, 0), true);
});

test('short, long and off-center landings earn no gate credit', () => {
  const g = course.kickers[0];
  for (const [distance, offset] of [[g.short - 1, 0], [g.long + 1, 0], [g.short, g.gate + 0.1]]) {
    const c = new GateRun(course);
    c.step(g.at, g.across, 4, true, true);
    c.step(g.at + distance, g.across + offset, 2, true, false);
    assert.ok(c.failure);
    assert.equal(c.cleared, 0);
  }
});
