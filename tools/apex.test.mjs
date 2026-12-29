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
  for (const g of c.gates) c.step(g.at, g.across, 8, true);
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
  c.step(g.at + 1, g.across + 2 * g.gate, 0.1, true);
  c.step(g.at - 1, g.across, 1, true);
  c.step(g.at + 1, g.across, 1, true);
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
