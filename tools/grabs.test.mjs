import assert from 'node:assert/strict';
import test from 'node:test';
import { Tricks } from '../src/tricks.js';

import { moves, sector, GrabChain } from '../src/freestyle.js';
const grabs = moves.Straight;

test('grabs reward distinct poses and hold time, then bank with rotations', () => {
  const score = new Tricks(() => {});
  for (const grab of grabs) score.chain.update(0.25, grab);
  assert.equal(score.chain.points, 3200);
  score.chain.update(0.25, grabs[0]);
  assert.equal(score.chain.points, 3250);
  score.air({ t: 2 }, '360', 360, 0);
  assert.equal(score.pending, 3750);
  assert.equal(score.chain.points, 0);
  score.bank();
  assert.equal(score.total, 3750);
});

test('in a rail park a grab is worth half as much', () => {
  const s = new Tricks(() => {}, 0.5); s.chain.update(0.25, grabs[0]); assert.equal(s.held, 150); s.air({ t: 1 }, '', 0, 0); assert.equal(s.pending, 250);
});

test('taps do not count and crashes clear unbanked grabs', () => {
  const score = new Tricks(() => {});
  score.chain.update(0.1, grabs[0]);
  score.chain.update(0.1, null);
  score.chain.update(0.1, grabs[0]);
  assert.equal(score.chain.points, 0);
  score.chain.update(0.2, grabs[1]);
  score.air({ t: 1 }, '', 0, 0);
  score.chain.update(0.4, grabs[2]);
  assert.equal(score.crash(), 390);
  assert.equal(score.chain.points + score.pending + score.total, 0);
});

const orientation = (yaw, pitch) => ({ spinAcc: yaw * Math.PI / 180, flipAcc: pitch * Math.PI / 180 });
test('each of the 28 moves can be selected, including on later revolutions', () => {
  const samples = [[0,0],[-90,0],[180,0],[0,90],[0,-90],[10,-180],[-80,70]];
  const selected = new Set();
  samples.forEach(([yaw, pitch], i) => {
    const state = orientation(yaw - 360, pitch + Math.sign(pitch) * 360);
    const row = Object.keys(moves)[i];
    assert.equal(sector(state.spinAcc, state.flipAcc), row);
    for (let k = 0; k < 4; k++) {
      const name = new GrabChain().press(0.2, k, state);
      assert.equal(name, moves[row][k]);
      selected.add(name);
    }
  });
  assert.equal(selected.size, 28);
});
test('steady: the same four grabs whichever way up he is, and the bonuses still go by how he is turned', () => {
  for (const [yaw, pitch] of [[0,0],[-90,0],[180,0],[0,90],[0,-90],[10,-180],[-80,70]])
    for (let k = 0; k < 4; k++) assert.equal(new GrabChain(true).press(0.2, k, orientation(yaw, pitch)), grabs[k]);
  const c = new GrabChain(true);
  c.press(0.2, 0, orientation(0, -90)); c.press(0.2, 1, orientation(0, -180));
  assert.deepEqual([...c.names], ['Nose', 'Tail']);
  assert.ok(c.bonuses.has('Moonwalk') && c.bonuses.has('Inverted'));
  const t = new Tricks(() => {}, 0.5, true);   // (and it stays that way from one jump to the next)
  t.air({ t: 1 }, '', 0, 0); assert.ok(t.chain.steady); t.crash(); assert.ok(t.chain.steady);
});
test('a held move locks, a re-press selects the new orientation, bonuses pay once', () => {
  const c = new GrabChain();
  c.press(0.16, 0, orientation(0, 90));
  assert.equal(c.press(0.2, 0, orientation(0, 180)), 'Double Nose');
  c.press(0.02, null, orientation(0, 180));
  assert.equal(c.press(0.16, 0, orientation(0, 180)), 'Claw');
  assert.equal(c.highlight, 'Solar Eclipse');
  c.press(0.7, 0, orientation(200, 370));
  assert.ok(c.bonuses.has('Gyro') && c.bonuses.has('Overhead'));
  const before = c.points;
  c.press(0.05, 0, orientation(200, 370));
  assert.equal(c.points, before + 10);
});
test('clean linked flights multiply at banking and reset the flight sequence', () => {
  const t = new Tricks(() => {});
  for (let i = 0; i < 2; i++) {
    t.chain.press(0.2, 1, orientation(90, 0));
    t.air({t: 1}, '360', 360, 0);
    assert.equal(t.chain.history.length, 0);
    t.update(1.5, false);
  }
  const pending = t.pending;
  t.update(1, false);
  assert.equal(t.total, pending * 2);
});
test('what a jump was called: its grabs, not too many of them, and the best bonus', () => {
  const c = new GrabChain(); c.press(0.2, 0, orientation(0, 0)); assert.deepEqual(c.told, ['Nose']); c.press(0.5, 1, orientation(0, 0)); assert.deepEqual(c.told, ['Nose', 'Tail', 'Tip to Tail']); assert.equal(c.longest, 0.5);
  c.press(0.2, 2, orientation(0, 0)); c.press(0.2, 3, orientation(0, 0)); assert.deepEqual(c.told, ['Nose', 'Tail', '×4 moves', 'Tip to Tail']);
});
