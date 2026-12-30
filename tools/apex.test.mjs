import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { GateRun, spinOf } from '../src/challenge.js';
import { medalFor } from '../src/story.js';

const read = name => JSON.parse(readFileSync(new URL(`../courses/${name}.json`, import.meta.url)));
const course = read('apex-line'), goals = read('index').find(c => c.id === course.id).medals;

test('five called tricks and a finish, however long he takes, earn the gold', () => {
  const c = new GateRun(course);
  c.step(course.banner.at, 0, 12, true);
  assert.equal(c.time, 0);
  for (const g of c.gates) {
    c.step(g.at, g.across, 3, true, true);
    const state = { spinAcc: 0, flipAcc: 0, grab: g.grab };
    c.step(g.at + 2, g.across, 0.1, true, true, state);
    state.spinAcc = g.spin * Math.PI / 180;
    state.flipAcc = (g.flip ?? 0) * Math.PI / 180;
    c.step(g.at + 35, g.across, 1, true, true, state);
    c.step(g.at + g.short, g.across, 0.9, true, false, state);
  }
  assert.equal(c.finished, false);
  c.step(course.finish, 0, 300, true);
  assert.equal(c.finished, true);
  assert.equal(c.failure, '');
  assert.equal(c.cleared, 5);
  assert.equal(medalFor(goals, {gates: c.cleared}), 3);
});

test('every medal can be won, and a run cut short is worth what he cleared', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(gates => medalFor(goals, {gates})), [0, 0, 1, 1, 2, 3]);
  assert.equal(goals.gates[0], new GateRun(course).gates.length);
});

test('check the gate edge at the lip, and count it only once', () => {
  const c = new GateRun(course), g = c.gates[0];
  c.step(g.at - 1, g.across, 6, true);
  c.step(g.at + 1, g.across + 2 * g.gate, 0.1, true, true);
  c.step(g.at - 1, g.across, 1, true);
  c.step(g.at + 1, g.across, 1, true);
  assert.equal(c.cleared, 0);
  c.step(g.at + g.long, g.across, 2, true, false, {spinAcc: Math.PI * 2, flipAcc: 0});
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

test('clock starts at the banner and keeps running through crashes, but never ends it', () => {
  const c = new GateRun(course);
  c.step(course.banner.at + course.banner.at - course.start, 0, 2, true);
  assert.equal(c.time, 1);
  c.step(c.s, 0, 600, false);
  assert.equal(c.time, 601);
  assert.equal(c.failure, '');
  assert.equal(c.finished, false);
});

import { buildMountain } from '../src/mountain.js';
import { Skis } from '../src/skis.js';
import { Grind } from '../src/rails.js';

const L = buildMountain(course), R = L.run;
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));

import { GrabChain, moves } from '../src/freestyle.js';

// Drive only the stick and grab buttons. Use the real snow, takeoff, spin and touchdown physics.
// (late: how far round he is, in radians, before he takes hold.)
function ride(fps, rotation, steer = true, late = null) {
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
  const a = k.s, chain = new GrabChain(true);
  for (let i = 0; i < fps * 35 && k.on && !c.finished; i++) {
    const target = c.gates[c.cleared]?.across ?? 0;
    const heading = Math.atan2(Math.sin(a.h - h), Math.cos(a.h - h));
    const error = clamp((target - c.w) / 13, 0.48) - heading + a.steer * 0.15;
    const air = a.air;
    const g = c.gates[c.cleared];
    const goal = rotation ?? (g?.spin ?? 0) * Math.PI / 180;
    const reach = late === null ? a.airT > 0.25 && a.airT < 0.8 : Math.max(Math.abs(a.spinAcc), Math.abs(a.flipAcc)) > late;
    const slot = air && g?.grab && reach ? moves.Straight.indexOf(g.grab) : null;
    a.grab = chain.press(1 / fps, slot, a);
    const turn = a.airT > 0.32 && Math.abs(a.spinAcc) < Math.abs(goal) - 0.76;
    if (steer) player.stick.x = air ? (turn ? Math.sign(goal) : 0) : clamp(-error * 3, 1);
    player.stick.y = air && g?.flip && a.airT > 0.32 && a.flipAcc > -6.19 ? -1 : 0;
    k.step(1 / fps);
    const { s, w } = R.frame(a.x, a.y);
    c.step(s, w, 1 / fps, k.on, a.air, a);
    if (air && !a.air) jumps.push(k.lastAir);
  }
  return { c, jumps };
}

test('straight lining fails and an unfinished quarter turn crashes', () => {
  assert.equal(ride(60, 0, false).c.failure, 'Missed gate 1');
  assert.equal(ride(60, Math.PI / 2).c.failure, 'Crashed on jump 1');
});

for (const fps of [30, 60]) test(`five called tricks, top to bottom, at ${fps} fps`, () => {
  const { c, jumps } = ride(fps);
  assert.equal(c.failure, '');
  assert.ok(c.finished && c.cleared === 5);
  assert.equal(jumps.length, 5);
  for (const j of jumps) assert.ok(j.t > 2);
});

test('the called grab can be taken well into the spin: its button never changes', () => {
  const { c } = ride(60, undefined, true, Math.PI / 2);
  assert.equal(c.failure, '');
  assert.equal(c.cleared, 5);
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

test('a clean straight air, the wrong direction and too little rotation fail', () => {
  for (const spin of [0, -2 * Math.PI, -4 * Math.PI, Math.PI]) {
    const c = new GateRun(course), g = c.gates[0];
    c.step(g.at, g.across, 4, true, true);
    c.step(g.at + g.short, g.across, 2, true, false, {spinAcc: spin, flipAcc: 0});
    assert.match(c.failure, spin < 0 ? /Wrong way/ : /Needed/);
    assert.equal(c.cleared, 0);
  }
});

test('the specified grab must overlap the turn in one continuous hold', () => {
  const g = course.kickers[1];
  for (const [grab, duration, arc] of [['Tail', 0.3, 90], ['Nose', 0.1, 90], ['Nose', 0.3, 0], ['Nose', 0.3, -90]]) {
    const c = new GateRun({...course, kickers: [g]});
    const state = {spinAcc: 0, flipAcc: 0, grab};
    c.step(g.at, g.across, 0.01, true, true, state);
    state.spinAcc = -arc * Math.PI / 180;
    c.step(g.at + 5, g.across, duration, true, true, state);
    state.spinAcc = -2 * Math.PI;
    c.step(g.at + g.short, g.across, 2, true, false, state);
    assert.match(c.failure, /Hold Nose/);
  }
});

test('more than was asked for still clears the gate: farther round, a flip as well, other grabs too', () => {
  const turn = Math.PI * 2, by = (k) => course.kickers[k];
  for (const [g, spin, flip, grabs] of [[by(0), 1.5, 0, []], [by(0), 1, -1, []], [by(3), 2.5, 0, ['Tail', 'Safety']], [by(3), 2.5, 0, ['Safety', 'Tail']], [by(2), 0, -2, ['Tail']], [by(2), 1, -1, ['Nose', 'Tail']], [by(4), -2, 0, ['Nose', 'Double Japan', 'Tail']]]) {
    const c = new GateRun({...course, kickers: [g]}), state = {spinAcc: 0, flipAcc: 0, grab: null};
    c.step(g.at, g.across, 0.01, true, true, state);
    grabs.forEach((grab, i) => { for (const part of [0, 1]) {
      state.grab = grab; const k = (i + part) / grabs.length; state.spinAcc = spin * turn * k; state.flipAcc = flip * turn * k;
      c.step(g.at + 5 + i, g.across, 0.3, true, true, state);
    } });
    state.grab = null; state.spinAcc = spin * turn; state.flipAcc = flip * turn;
    c.step(g.at + g.short, g.across, 0.5, true, false, state);
    assert.equal(c.failure, '', `${spin} spins, ${flip} flips, ${grabs}`); assert.equal(c.cleared, 1);
  }
});

test('a gate goes by what the trick is called: if it says 360, landed, it is one', () => {
  for (const g of course.kickers.slice(0, 5)) for (const off of [-80, -45, -23, 0, 23, 45, 80]) {
    const c = new GateRun({...course, kickers: [{...g, grab: undefined}]}), rad = Math.PI / 180, state = {spinAcc: g.spin && Math.sign(g.spin) * (Math.abs(g.spin) + off) * rad, flipAcc: g.flip ? Math.sign(g.flip) * (Math.abs(g.flip) + off) * rad : 0};
    c.step(g.at, g.across, 1, true, true, state); c.step(g.at + g.short, g.across, 1, true, false, state);
    assert.equal(Math.abs(spinOf(state.spinAcc)), Math.abs(g.spin)); assert.equal(c.failure, '', `${off} degrees off ${g.spin || 'a flip'}`);
  }
});

test('on every course the finish comes well before the snow runs out (or he’s sent back to the top short of it)', () => {
  const dir = new URL('../courses/', import.meta.url);
  for (const f of readdirSync(dir)) { const c = JSON.parse(readFileSync(new URL(f, dir))); if (c.bounds && c.finish) assert.ok(c.bounds.bottom > c.finish + 60, `${c.id}: finish ${c.finish}, sent back at ${c.bounds.bottom}`); }
});
