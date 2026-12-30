// The Rigmarole's contraptions (src/traps.js), on a plain slope.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Traps } from '../src/traps.js';
import { Clumps } from '../src/snow/clumps.js';

const DOORS = { kind: 'doors', at: 100, gap: 6, high: 7.5, lanes: [-5.07, 0, 5.07] };
const make = (traps) => { const h = (x) => (400 - x) * 0.5, L = { course: { traps }, terrainHeight: h }; L.run = { at: (s, w) => [s, w], frame: (x, y) => ({ s: x, w: y }), headingAt: () => 0 }; const lumps = () => new Clumps({ floor: h, max: 60 }), T = new Traps(L, seeded(), { blocks: lumps(), ice: lumps() }); T.hits = []; for (const k of ['snowman', 'bauble', 'swept', 'post', 'through', 'smack', 'shatter', 'jaw', 'squeeze', 'gun', 'off', 'landed', 'rolled', 'burst']) T.on[k] = (q, r) => { T.hits.push(k); if (r?.chuck && ['bauble', 'swept', 'post', 'smack', 'jaw', 'squeeze', 'rolled'].includes(k)) { r.up = false; r.vx = 0; } }; T.on.shove = (r, dx, dy) => { r.x += dx; r.y += dy; }; return T; };
const seeded = () => { let n = 7; return () => (n = (n * 16807) % 2147483647) / 2147483647; };
const skier = (s, w, v = 18) => ({ chuck: true, up: true, x: s, y: w, z: (400 - s) * 0.5, s, w, vx: v, vy: 0, vz: 0, hop: 0, skis: { on: true, s: { tuck: 0 } } });
const step = (T, me, dt = 1 / 60) => { me.x += me.vx * dt; me.y += me.vy * dt; me.s = me.x; me.w = me.y; me.z = (400 - me.x) * 0.5 + me.hop; T.blocks.update(dt); T.update(dt, [me], me); };
const go = (T, me, secs, each = () => {}, fps = 60) => { for (let t = 0; t < secs; t += 1 / fps) { each(t); step(T, me, 1 / fps); } return T.hits; };

test('one wall of the three is snow, and it is as likely to be any of them', () => {
  const T = make([DOORS]), [D] = T.list, n = [0, 0, 0]; for (let i = 0; i < 900; i++) { T.reset(); assert.equal(D.list.filter((d) => !d.ice).length, 1); assert.ok(D.list.every((d) => d.state === 'up')); n[D.safe]++; } assert.ok(n.every((k) => k > 230), `${n}`);
});
test('snow: straight through, hardly slower, and the whole wall comes down', () => {
  for (const fps of [60, 20]) { const T = make([DOORS]), [D] = T.list, me = skier(70, D.list[D.safe].w), hits = go(T, me, 3, () => {}, fps); assert.deepEqual(hits, ['through']); assert.ok(me.up && me.s > 110 && me.vx > 15, `${me.s} ${me.vx}`); assert.equal(D.list[D.safe].state, 'gone'); assert.ok(T.blocks.list.length > 18, `${T.blocks.list.length} lumps`); assert.ok(D.list.every((d) => d.i === D.safe || d.state === 'up')); }
});
test('ice: he stops dead in front of it, and in a while it shatters, so nobody is stuck', () => {
  for (const fps of [60, 20]) for (const off of [1, 2]) { const T = make([DOORS]), [D] = T.list, d = D.list[(D.safe + off) % 3], me = skier(70, d.w, 26); go(T, me, 2.4, () => {}, fps); assert.deepEqual(T.hits, ['smack']); assert.ok(!me.up && me.s < D.wall, `${me.s}`); assert.equal(d.state, 'bare'); go(T, me, 3); assert.equal(d.state, 'gone'); assert.ok(T.hits.includes('shatter') && T.ice.list.length > 8); me.up = true; me.vx = 10; go(T, me, 2); assert.ok(me.s > D.wall + 4); }
});
test('the corridor keeps him in, and the fins keep him in his lane', () => {
  const T = make([DOORS]), me = skier(30, 12, 18); me.vy = 2; go(T, me, 2.6, () => { assert.ok(Math.abs(me.w) < 14); }); assert.ok(Math.abs(me.w) < 7.3, `${me.w}`);
  const D = T.list[0], lane = skier(84, 0.5, 18); lane.vy = 6; for (let t = 0; t < 0.9; t += 1 / 60) step(T, lane); assert.ok(lane.w < 2.6, `${lane.w}`); assert.ok(D);
});
test('the Hoos hang back till he has gone first; but not for ever; then go by what he found', () => {
  const T = make([DOORS]), [D] = T.list, me = skier(20, 0, 0), hoo = { i: 1, s: 48, w: 0, unseen: new Set() }; T.update(1 / 60, [me], me); assert.ok(D.ahead(48, 0, hoo, 10).stop); T.t += 30; assert.ok(!D.ahead(48, 0, hoo, 10).stop);
  T.reset(); T.me = me; D.list[D.safe].state = 'gone'; me.s = 90; assert.ok(Math.abs(D.ahead(50, 0, { i: 2 }, 10).to - D.list[D.safe].w) < 0.01);
});
test('snowmen burst, and only slow him a little; each one once', () => {
  const T = make([{ kind: 'snowmen', from: 60, to: 90, count: 9 }]), [S] = T.list; assert.equal(S.list.length, 9); const q = S.list[4], me = skier(q.s - 20, q.w); go(T, me, 3); assert.ok(q.gone && me.up && me.flattened >= 1); assert.equal(me.flattened, S.list.filter((k) => k.gone).length); T.reset(); assert.ok(S.list.every((k) => !k.gone));
});
test('a bauble keeps swinging as far as it did, and knocks down whoever is under it', () => {
  const T = make([{ kind: 'baubles', at: [100], arm: 9, r: 1.6, swing: 0.95 }]), [B] = T.list, b = B.list[0], me = skier(0, 0, 0); let most = 0; go(T, me, 40, (t) => { if (t > 30) most = Math.max(most, Math.abs(b.a)); }); assert.ok(most > 0.8 && most < 1.1, `${most}`);
  const you = skier(100, 0, 0); go(T, you, 3); assert.ok(T.hits.includes('bauble')); const hi = B.then(b, 0.5); for (let t = 0; t < 0.5; t += 1 / 60) T.update(1 / 60, [me], me); assert.ok(Math.abs(B.place(b).w - hi) < 0.6);
});
test('a pole has him off his feet, unless he hops it; at any frame rate', () => {
  for (const fps of [60, 20]) for (const [hop, what] of [[0, true], [1, false]]) { const T = make([{ kind: 'sweeper', at: 100, arms: 3, len: 7, high: 0.6, speed: 1.2 }]), me = skier(97, 4, 0); me.stood = me.was = undefined; T.t = 5; me.was = true; me.hop = hop; go(T, me, 3, () => {}, fps); assert.equal(T.hits.includes('swept'), what, `${fps} ${hop}`); }
});
test('jaws: shut on him he is spat out; open, he is through', () => {
  const J = { kind: 'jaws', at: [100], deep: 2.4, high: 4.4, period: 3.4 }; let T = make([J]), me = skier(100, 3, 0); me.was = true; go(T, me, 3.6); assert.ok(T.hits.includes('squeeze') && me.s >= 100);
  let through = 0, bit = 0; for (let i = 0; i < 40; i++) { T = make([J]); me = skier(70, 0.5, 20); me.was = true; go(T, me, 3); if (me.up) through++; else bit++; } assert.ok(through > 15 && bit > 1, `${through} through, ${bit} bitten`);
});
test('a cannon blows him across, away from it', () => {
  const T = make([{ kind: 'guns', at: [[100, 1]], push: 15, period: 2.3 }]), me = skier(100, 0, 0); go(T, me, 2.4); assert.ok(me.w < -2, `${me.w}`);
});
test('the giant: his head comes down behind him, never on him, chases him, and is snow by the end; stop, and it has him', () => {
  const C = { kind: 'giant', at: 100, to: 300, r: 3, lead: 4, speed: [17, 22.5] };
  for (const v of [16, 24, 30]) { const T = make([C]), [Q] = T.list, me = skier(40, 0, v); let near = 99; go(T, me, 250 / v + 4, () => { if (Q.roll.on) near = Math.min(near, me.s - Q.head.s); }); assert.ok(T.hits.includes('landed') && T.hits.includes('burst'), `${v}: ${T.hits}`); if (v > 20) assert.ok(me.up && near > 6 && near < 20, `${v}: ${near}`); assert.equal(Q.head.state, 'gone'); }
  const T = make([C]), me = skier(40, 0, 20); go(T, me, 20, () => { if (me.s > 180) me.vx = 0; }); assert.ok(T.hits.includes('rolled'));
});
