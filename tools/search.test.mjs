// The back country: after a fall he has to get up and find a ski or a pole before he can clip in again (src/search.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { Search } from '../src/search.js';
import { SkiRun } from '../src/run.js';
import { Player } from '../src/chuck.js';

// Him on some ground (height(x, y)), with his things lying at `at`, [x, y, a pole?] each.
function fallen(at, height = () => 0, trees = []) {
  const said = [], player = Object.assign(Object.create(Player.prototype), { pos: { x: 0, y: 0, z: height(0, 0) }, yaw: 0, heading: 0, onGround: true, tumble: { t: 0 }, rig: { arms: [] },
    L: { surfaces: (x, y) => [height(x, y)], terrainHeight: height, obstaclesNear: () => trees } });
  const loose = at.map(([x, y, pole = false]) => ({ mesh: new THREE.Object3D(), p: new THREE.Vector3(x, height(x, y), -y), q: new THREE.Quaternion(), pole, rest: true, t: 1 }));
  const skis = { on: false, loose, surface: height }, ctx = { player, L: { run: {} }, toast: (m) => said.push(m), scene: { add() {} } }, search = new Search(ctx, skis);
  const run = Object.assign(Object.create(SkiRun.prototype), { ctx, skis, search, done: false });
  // Straight for what he's told to look for, at 4 m/s.
  const walk = (secs, still = false) => { for (let t = 0; t < secs && !search.got; t += 1 / 30) { const it = search.target; if (it && !still) { const dx = it.p.x - player.pos.x, dy = -it.p.z - player.pos.y, d = Math.hypot(dx, dy) || 1, x = player.pos.x + dx / d * 4 / 30, y = player.pos.y + dy / d * 4 / 30, g = player.groundAt(x, y, player.pos.z); if (g !== null) player.pos = { x, y, z: g }; } search.update(1 / 30); } };
  const away = (it) => Math.hypot(it.p.x - player.pos.x, -it.p.z - player.pos.y);
  return { player, search, skis, run, said, walk, away };
}

test('only the back country, and the big mountain: races, parks and the rest are as they were', () => {
  const list = JSON.parse(readFileSync(new URL('../courses/index.json', import.meta.url)));
  for (const c of list) { const { search } = JSON.parse(readFileSync(new URL(`../courses/${c.id}.json`, import.meta.url))); assert.equal(!!search, /back country|big mountain/i.test(c.kind), c.name); }
  const { run, player } = fallen([[9, 0]]); run.search = null; player.tumble = { t: 2 }; player.rag = { landed: true }; assert.ok(run.canClipIn, 'elsewhere, before he is up');
});
test('no clipping in while he falls, nor when he is up, till he has found something', () => {
  for (const pole of [false, true]) {
    const { run, search, player, walk, said } = fallen([[9, 0, pole], [18, 4]]);
    player.tumble.t = 9; player.rag = { landed: true, stage: 'lie' }; search.update(0.1); assert.ok(!run.canClipIn, 'lying there'); assert.ok(!player.hurry);
    player.tumble = null; assert.ok(!run.canClipIn, 'up'); search.update(0.1); assert.ok(!run.canClipIn && player.hurry && search.mark.visible);
    assert.equal(search.label, `${pole ? 'Pole' : 'Ski'} ↑ 9 m`);
    walk(1); assert.ok(!run.canClipIn, 'on his way'); walk(4); assert.ok(run.canClipIn, 'found it'); assert.match(said.at(-1), pole ? /pole/ : /ski/); assert.ok(!player.hurry);
    search.update(0.1); assert.ok(!search.mark.visible);
    search.lost(); player.tumble = { t: 0 }; assert.ok(!run.canClipIn, 'and all over again next time');
  }
});
test('over the line he is let off', () => { const { run, player } = fallen([[9, 0]]); player.tumble = null; run.done = true; assert.ok(run.canClipIn); });
test('the arrow points to it as he looks', () => {
  for (const [x, y, arrow] of [[9, 0, '↑'], [0, 9, '←'], [0, -9, '→'], [-9, 0, '↓'], [7, 7, '↖'], [-7, -7, '↘']]) { const { search, player } = fallen([[x, y]]); player.tumble = null; search.update(0.1); assert.ok(search.label.includes(arrow), `${x}, ${y}: ${search.label}`); }
});
test('all of it up a cliff, or miles off: something is within reach all the same', () => {
  const cliff = (x) => (x > 4 ? 30 : 0);
  for (const [at, height] of [[[[8, 0], [9, 3]], cliff], [[[60, 0], [50, 9]], () => 0], [[[15, 0]], (x) => Math.max(0, x) * 2]]) {
    const { search, player, walk, away } = fallen(at, height); player.tumble = null; search.update(0.1);
    assert.ok(away(search.target) > 5 && away(search.target) < 17, `${away(search.target)} m`); walk(8); assert.ok(search.got);
  }
});
test('getting nowhere, he is helped out', () => {
  const { search, player, said, walk } = fallen([[9, 0]]); player.tumble = null; walk(6, true); assert.equal(said.length, 1); walk(12, true); assert.match(said.at(-1), /sliding down/); assert.ok(!search.got); walk(8); assert.ok(search.got);
});
test('up again in the middle of a tree, he is put out beside it', () => {
  const tree = { x: 0.2, y: 0, z: 0, h: 9, trunk: 0.4, r: 1 }, { player } = fallen([], () => 0, [tree]);
  assert.equal(player.groundAt(0, 0, 0), null); player.clearOf(); assert.ok(player.groundAt(player.pos.x, player.pos.y, 0) !== null); assert.ok(Math.hypot(player.pos.x, player.pos.y) < 1.3);
});
