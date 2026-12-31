// Racing friends: who gets into a room (relay/rules.js), what's sent (src/friends.js), and a race seen from another screen
// (src/guests.js), on The Hootenanny itself with the Hoos' own skiing to stand in for the friends'.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOST, LEAD, LONGEST, AWAY, tidy, cast, place, still, atGate, seat, newRace, over, came, view } from '../relay/rules.js';
import { Follow, pack, unpack, newRoom, isRoom, tell, told } from '../src/friends.js';
import { buildMountain } from '../src/mountain.js';
import { SkiRun } from '../src/run.js';
import { Race } from '../src/race.js';
import { Guests } from '../src/guests.js';

const who = (...slots) => slots.map((slot) => ({ key: `k${slot}`, slot, name: `N${slot}` }));

test('a name is short, and there’s nothing in it that can’t be seen', () => {
  assert.equal(tidy('  Sam \n  the\u202E Great\u0000 and Terrible '), 'Sam the Great an'); assert.equal(tidy(null), ''); assert.equal([...tidy('⛷️'.repeat(30))].length <= 16, true);
});
test('seven get in, each in a place of their own; the eighth doesn’t', () => {
  const here = []; for (let i = 0; i < MOST; i++) { const slot = seat(here, null, `k${i}`, null, 0); assert.equal(slot, i); here.push({ key: `k${i}`, slot, name: '' }); }
  assert.equal(seat(here, null, 'late', null, 0), null); assert.equal(seat(here.slice(1), null, 'late', null, 0), 0);
});
test('somebody whose line drops mid-race has their place kept, till it’s over', () => {
  const race = newRace(who(0, 1, 2), 1, 1000), here = who(0, 2);
  assert.equal(seat(here, race, 'new', null, 2000), 3); assert.equal(seat(here, race, 'k1', null, 2000), 1);
  for (const r of race.racers) r.time = 50; assert.equal(seat(here, race, 'new', null, 60000), 1);
});
test('a race is over when everyone’s down, given up or gone; or it’s been far too long', () => {
  const race = newRace(who(0, 1, 2), 1, LEAD), here = who(0, 1, 2); assert.ok(over(null, here, 0)); assert.ok(!over(race, here, 5000));
  race.racers[0].time = 48; race.racers[1].out = true; assert.ok(!over(race, here, 60000)); assert.ok(over(race, who(0, 1), 60000)); assert.ok(over(race, here, LEAD + LONGEST + 1));
});
test('nobody’s told anybody’s key', () => { assert.ok(!JSON.stringify(view(who(0, 1), newRace(who(0, 1), 1, 0), 0)).includes('"k')); });
test('they stay together from course to course: who’s at the gate, who’s elsewhere, and who’s only out of touch', () => {
  assert.deepEqual(['tumbledown', 'the-bad-idea', 'No', '-x', '<b>', 'x'.repeat(41), null, 7].map(place), ['tumbledown', 'the-bad-idea', null, null, null, null, null, null]);
  const course = { id: 'tumbledown', at: 1 }, [a, b, c, d, old] = who(0, 1, 2, 3, 4); Object.assign(a, { on: 'tumbledown' }); Object.assign(b, { on: 'the-hootenanny' }); Object.assign(c, { on: 'the-bobbin', alone: true }); Object.assign(d, { on: 'tumbledown', moving: true });
  assert.deepEqual([a, b, c, d, old].map((o) => atGate(o, course)), [true, false, false, false, true]);   // (an old page doesn't say where it is)
  const v = view([a, b, c, d, old], null, 5000, [{ ...who(5)[0], left: 4000, moving: true }], course), s = JSON.stringify(v); assert.deepEqual(v.players.map((p) => p.slot), [0, 4]); assert.deepEqual(v.away.map((p) => [p.slot, p.on, p.alone, p.moving, p.left]), [[1, 'the-hootenanny', false, false, null], [2, 'the-bobbin', true, false, null], [3, 'tumbledown', false, true, null], [5, null, false, true, 4000]]);
  assert.ok(!s.includes('"k') && v.course.id === 'tumbledown'); assert.equal(newRace([a], 1, 0, course).course, 'tumbledown'); assert.equal(newRace([a], 1, 0).course, null);
});
test('out of touch, they keep their place for a quarter of an hour, and no longer', () => {
  const away = [{ key: 'a', slot: 0, left: 1000 }, { key: 'b', slot: 1, left: 60000 }]; assert.equal(still(away, AWAY).length, 2); assert.deepEqual(still(away, AWAY + 1000).map((o) => o.key), ['b']); assert.equal(still(away, AWAY + 60000).length, 0);
  assert.equal(Number(/const AWAY = (\d+);/.exec(readFileSync(new URL('../src/lobby.js', import.meta.url), 'utf8'))[1]), AWAY);
});
test('everyone’s told who everyone is, before a race and in it; a name nobody could have is nobody’s', () => {
  assert.deepEqual(['gert', 'Gert', 'g'.repeat(13), '<b>', null, 7, ''].map(cast), ['gert', '', '', '', '', '', '']);
  const here = who(0, 1).map((p, i) => ({ ...p, who: ['chuck', 'gert'][i] })), v = view(here, newRace(here, 1, 0), 0); assert.deepEqual([v.players, v.race.racers].map((l) => l.map((p) => p.who)), [['chuck', 'gert'], ['chuck', 'gert']]);
});
test('a room’s code is one the relay will take', () => { for (let i = 0; i < 50; i++) assert.ok(isRoom(newRoom())); assert.ok(!isRoom('new') && !isRoom(null)); });
test('where he is goes into bytes and comes out again; nonsense doesn’t', () => {
  const p = { t: 12.5, x: -301.25, y: 88.5, z: 412.75, vx: 20, vy: -8, vz: -3, h: 2.5, flip: -7, pitch: 0.2, roll: -0.4, steer: -1, tuck: 0.5, lat: 3, plough: 0, skid: 0.33, airT: 1.2, pole: 0.31, on: true, air: true }, q = unpack(pack(p));
  for (const k of ['t', 'x', 'y', 'z', 'vx', 'h', 'flip', 'airT', 'pole', 'skid']) assert.ok(Math.abs(p[k] - q[k]) < 0.021, k); assert.ok(q.on && q.air && Math.abs(q.lat - 1.27) < 0.01);
  assert.equal(unpack(pack({ ...p, pole: null })).pole, null); assert.equal(unpack(new ArrayBuffer(9)), null); assert.equal(unpack(pack({ ...p, x: NaN })), null); assert.equal(unpack(pack({ ...p, y: 1e9 })), null);
  assert.ok(pack(p).byteLength <= 128);
});

test('the courses to race friends on are the ones that are races, or say they can be', () => {
  for (const c of JSON.parse(readFileSync(new URL('../courses/index.json', import.meta.url)))) { const own = JSON.parse(readFileSync(new URL(`../courses/${c.id}.json`, import.meta.url))); assert.equal(!!c.race, !!own.race, c.id); assert.equal(!!c.pals, !!own.pals, c.id); assert.ok(!(c.race && c.pals), c.id); }
});
test('wherever friends can go down it together, all seven stand level at the gate; and a crevasse is no place to be left', () => {
  const all = JSON.parse(readFileSync(new URL('../courses/index.json', import.meta.url))).filter((c) => c.pals); assert.equal(all.length, 9); assert.deepEqual(all.filter((c) => c.kind && JSON.parse(readFileSync(new URL(`../courses/${c.id}.json`, import.meta.url))).pals.points).map((c) => c.id).sort(), ['apex-line', 'candy-cane-park', 'neon-gully']);
  for (const { id } of all.filter((c) => c.id !== 'the-bad-idea')) {
    const own = JSON.parse(readFileSync(new URL(`../courses/${id}.json`, import.meta.url))), M = buildMountain({ ...own, race: { ...own.pals, only: true } }), R = M.run, c = R.centre?.(R.top) ?? 0;
    const z = [-4.5, -3, -1.5, 0, 1.5, 3, 4.5].map((w) => M.terrainHeight(...R.at(R.top, c + w))); assert.ok(Math.max(...z) - Math.min(...z) < 0.5, `${id} ${z}`);
    const at = (s) => { const w = R.centre(s), [x, y] = R.at(s, w); return SkiRun.prototype.holed.call({ ctx: { L: M, player: { pos: { x, y, z: M.terrainHeight(x, y) } } }, race: {} }, s, w); };
    for (const g of M.ravine?.gaps ?? []) { assert.ok(at(g.at + g.wide / 2), `${id} ${g.at}`); assert.ok(!at(g.at - 4) && !at(g.at + g.wide + 4)); assert.ok(g.back >= 20, 'room for a run at it'); }
  }
});

// ---------- the race ----------
const L = buildMountain(JSON.parse(readFileSync(new URL('../courses/the-hootenanny.json', import.meta.url))));
const nobody = () => ({ keys: new Set(), stick: { x: 0, y: 0 }, pos: { x: 0, y: 0, z: 0 }, hv: { x: 0, y: 0 }, vel: { x: 0, y: 0, z: 0 }, tumble: null });
const ctx = () => ({ L, player: nobody(), puffs: { burst() {}, spawn() {} }, trail: null, sound: null, toast() {} });
const chuck = () => ({ on: false, held: false, s: {} });
const seen = (r) => (r.state === 'ski' ? { ...r.skis.s, on: true, pole: null } : { on: false, x: r.x, y: r.y, z: r.z, h: 0 });

test('friends are seen where they are, a tenth of a second and more away, and with some of it lost; falls and all', () => {
  const real = new Race(ctx(), chuck()); real.line();
  const race = new Race(ctx(), chuck()), guests = new Guests(race, () => now), post = []; let now = 0;
  const list = [0, 1, 2, 3].map((slot) => ({ slot, name: slot === 2 ? 'Sam' : '', time: null, out: false, here: true })); guests.begin({ n: 1, at: 3000, racers: list }, 3); race.line();
  assert.equal(race.racers.length, 6); assert.deepEqual(race.racers.slice(3).map((r) => r.name).sort(), ['Baker Figgy', 'Little Bo Bobble', 'Uncle Umber']); assert.equal(race.racers[2].name, 'Sam'); assert.equal(race.racers[0].name, 'Chuck'); assert.ok(race.held);
  // (To line their clocks up: both go off at 3 s.)
  real.t = -3; const off = [], jolts = []; let falls = 0, up = 0, sent = 0; const last = new Map();
  for (let f = 0; f < 60 * 75; f++) {
    const dt = 1 / 60; now += dt * 1000; const t = (now - 3000) / 1000; real.update(dt); race.chuck.s = 2000; real.chuck.s = 500;   // (nobody to wait for, or chase)
    if (f === 60 * 20) real.racers[1].skis.crash('edge');
    if (f % 4 === 0) for (const r of real.racers.slice(0, 3)) { sent++; if (Math.random() > 0.05) post.push({ at: now + 90 + Math.random() * 60, b: pack({ ...seen(r), t }), i: r.i }); }
    for (let i = post.length - 1; i >= 0; i--) if (post[i].at <= now) { const p = unpack(post[i].b); p.slot = post[i].i; guests.heard(p); post.splice(i, 1); }
    race.update(dt);
    guests.pals.forEach((r, i) => {
      const o = real.racers[i]; if (r.state !== 'ski') { falls++; last.delete(r); return; }
      if (t > 1 && o.state === 'ski') { up++; off.push(Math.hypot(r.x - o.x, r.y - o.y, r.z - o.z)); }
      const was = last.get(r); if (was && t > 1 && o.state === 'ski') jolts.push(Math.hypot(r.x - was.x, r.y - was.y) - Math.hypot(o.x - was.ox, o.y - was.oy)); last.set(r, { x: r.x, y: r.y, ox: o.x, oy: o.y });
    });
  }
  const at = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(a.length * q)], j = jolts.map(Math.abs);
  console.log(`# out by: middling ${at(off, 0.5).toFixed(2)} m, 95 in 100 ${at(off, 0.95).toFixed(2)} m, 99 in 100 ${at(off, 0.99).toFixed(2)} m; a frame's jolt, 99 in 100: ${at(j, 0.99).toFixed(3)} m`);
  assert.ok(at(off, 0.5) < 0.35 && at(off, 0.95) < 1.2, 'where they are'); assert.ok(at(j, 0.99) < 0.25, 'smoothly'); assert.ok(falls > 30, 'the fall was seen'); assert.ok(guests.pals.every((r) => r.s > L.run.finish - 5), 'all the way down');
});
test('who won is by the times, whoever’s are heard of first; and the Hoos have their race back after', () => {
  let now = 0; const race = new Race(ctx(), chuck()), guests = new Guests(race, () => now), list = [0, 1, 2].map((slot) => ({ slot, name: 'ABC'[slot], time: null, out: false, here: true })), at = 1000;
  guests.begin({ n: 1, at, racers: list }, 0); race.line(); now = 60000; race.t = 59; race.chuck.finished = 50.2; guests.rank(); assert.equal(race.result().place, 1);
  list[1].time = 50.1; assert.deepEqual(guests.told({ racers: list }), ['B is home!']); assert.equal(race.result().place, 2); assert.equal(race.result().winner.name, 'B');
  list[2].here = false; assert.deepEqual(guests.told({ racers: list }), ['C has gone.']); assert.deepEqual(guests.told({ racers: list }), []); assert.equal(race.racers[1].out, 'gone');
  guests.off(); race.line(); assert.equal(race.racers.length, 7); assert.equal(race.racers[1].name, 'Officer Bristle'); assert.ok(race.racers.every((r) => r.state === 'ski' && !r.finished));
});
test('what they came home with: a time, and points where it goes by those; nothing that can’t be', () => {
  assert.deepEqual(came({ time: 50.12345 }, 51), { time: 50.123, points: null }); assert.deepEqual(came({ time: 7, points: 0 }, 7), { time: 7, points: 0 }); assert.deepEqual(came({ time: 3, points: 12350 }, 4), { time: 3, points: 12350 });
  for (const m of [{ time: 3 }, { time: 60 }, { time: 'x' }, { time: 7, points: -1 }, { time: 7, points: 1.5 }, { time: 7, points: 1e9 }, { time: 7, points: 'lots' }]) assert.equal(came(m, 51), null, JSON.stringify(m));
  const b = tell('score', { n: 259, points: 1234560 }); new Uint8Array(b)[0] = 4; assert.deepEqual(told(b), { kind: 'score', slot: 4, n: 3, points: 1234560 });
});
test('where it goes by points the most of them wins, whoever’s down first; and nobody has till everybody’s down', () => {
  let now = 0; const P = buildMountain({ ...JSON.parse(readFileSync(new URL('../courses/candy-cane-park.json', import.meta.url))), race: { field: 7, points: true, only: true } }), race = new Race({ ...ctx(), L: P }, chuck()), guests = new Guests(race, () => now), list = [0, 1, 2, 3].map((slot) => ({ slot, name: 'ABCD'[slot], time: null, points: null, out: false, here: true }));
  guests.begin({ n: 1, at: 1000, racers: list }, 0); race.line(); now = 41000; const says = (slot, points) => { const b = tell('score', { n: 1, points }); new Uint8Array(b)[0] = slot; guests.hear(told(b)); }, me = race.chuck, end = {}, run = Object.assign(Object.create(SkiRun.prototype), { ctx: {}, race, end });
  // (As they go: where he comes among them.)
  me.score = 500; says(1, 900); says(2, 100); race.update(1 / 60); assert.equal(race.place, 2); says(1, 300); race.update(1 / 60); assert.equal(race.place, 1);
  // (Over the line isn't home: that's for him to say, once his last trick's counted.)
  me.s = P.run.finish + 5; race.update(1 / 60); assert.equal(me.finished, null); race.home(800); end.show = String; run.settle(); assert.equal(end.title, 'Down!'); assert.equal(end.medal, 0); assert.match(end.notes[0], /^3 of them are still at it/);
  Object.assign(list[1], { time: 45, points: 2000 }); list[2].out = true; assert.deepEqual(guests.told({ racers: list }), ['B is down, with 2,000 points!']); run.settle(); assert.deepEqual(end.notes, ['D is still at it.', 'B is in front so far.']);
  Object.assign(list[3], { time: 60, points: 800 }); guests.told({ racers: list }); run.settle(); assert.equal(end.title, '2nd of 4'); assert.deepEqual(end.notes.filter(Boolean), ['B won it by 1,200 points.']); assert.deepEqual(end.board.map((r) => r.slice(0, 2)), [['1  B', '2000'], ['2  You', '800'], ['3  D', '800'], ['4  C', 'gave up']]);
});
test('where it goes by points they’re off one after another, somebody else first the next time; elsewhere all at once', () => {
  const off = (conf, n) => [0, 2, 5].map((slot) => { let now = 1000; const P = conf ? Object.assign(Object.create(L), { course: { ...L.course, race: { ...L.course.race, ...conf } } }) : L, race = new Race({ ...ctx(), L: P }, chuck()), guests = new Guests(race, () => now); guests.begin({ n, at: 5000, racers: [0, 2, 5].map((s) => ({ slot: s, name: '', time: null, out: false, here: true })) }, slot); race.line(); assert.ok(race.held); while (race.held && now < 60000) { now += 50; race.update(0.05); } assert.ok(race.t < 0.06); return Math.round((now - 5000) / 1000); });
  assert.deepEqual(off(null, 1), [0, 0, 0]); assert.deepEqual(off({ points: true, only: true }, 1), [3, 6, 0]); assert.deepEqual(off({ points: true, only: true }, 2), [6, 0, 3]);
});
test('friends are whoever they said, or Chuck if this game doesn’t know them; and the Hoos are themselves again after', () => {
  const worn = new Map(), race = new Race(ctx(), chuck()), guests = new Guests(race, () => 0, (r, id) => worn.set(r.i, id)), list = ['', 'gert', 'somebodynew', 'chuck'].map((w, slot) => ({ slot, who: w, name: '', time: null, out: false, here: true }));
  guests.begin({ n: 1, at: 1000, racers: list }, 3); assert.deepEqual([...worn].filter(([, w]) => w), [[0, 'chuck'], [1, 'gert'], [2, 'chuck']]); assert.deepEqual(guests.pals.map((r) => r.name), ['Chuck', 'Gert', 'Chuck']);
  guests.off(); assert.ok([...worn.values()].every((w) => w === null)); assert.equal(race.bots[1].name, 'Officer Bristle');
});

test('the Hoos wait for him less with every fall, where the course says so; never for that with friends, nor anywhere else', () => {
  const wait = (patience, falls, guests = null) => Object.assign(Object.create(Race.prototype), { L: { course: { race: { patience } } }, chuck: { falls }, guests }).wait;
  assert.ok(wait(6, 0) > wait(6, 3) && wait(6, 3) > 0); assert.equal(wait(6, 6), 0); assert.equal(wait(6, 20), 0);
  assert.equal(wait(undefined, 20), wait(6, 0)); assert.equal(wait(6, 20, {}), wait(6, 0));
});

// ---------- The Bad Idea, with friends ----------
const big = JSON.parse(readFileSync(new URL('../courses/the-bad-idea.json', import.meta.url))), M = buildMountain({ ...big, race: { ...big.pals, only: true } });
const onFace = () => ({ L: M, player: nobody(), puffs: { burst() {}, spawn() {} }, trail: null, sound: null, toast() {} }), four = [0, 1, 2, 3].map((slot) => ({ slot, name: `N${slot}`, time: null, out: false, here: true }));

test('on a course that’s only for friends there are no Hoos, before they come or after; and all of them stand level at the gate', () => {
  const race = new Race(onFace(), chuck()); race.line(); race.update(1 / 60); assert.equal(race.racers.length, 0); assert.equal(race.all.length, 1);
  const guests = new Guests(race, () => 0); guests.begin({ n: 1, at: 3000, racers: four }, 1); race.line(); assert.deepEqual(race.racers.map((r) => r.name), ['N0', 'N2', 'N3']); assert.equal(guests.hoos.length, 0);
  const z = race.racers.map((r) => r.z); assert.ok(Math.max(...z) - Math.min(...z) < 0.5, `${z}`);
});
test('a friend who falls there is seen to walk to their skis, and go on; and one gone over an edge isn’t drawn down the rock', () => {
  let now = 3000; const race = new Race(onFace(), chuck()), said = [], guests = new Guests(race, () => now, () => {}, (b) => said.push(b)); guests.begin({ n: 1, at: 0, racers: four }, 1); race.line(); race.hold(false);
  const r = race.racers[0], R = M.run, at = (s, w, on) => { const [x, y] = R.at(s, R.centre(s) + w); return { slot: 0, on, air: false, lost: null, t: guests.time(), x, y, z: M.terrainHeight(x, y), vx: 0, vy: 0, vz: 0, h: R.headingAt(s), flip: 0, pitch: 0, roll: 0, steer: 0, tuck: 0, lat: 0, plough: 0, skid: 0, airT: 0, pole: null }; }, seen = new Set();
  const go = (secs, where) => { for (let i = 0; i < secs * 60; i++) { now += 1000 / 60; if (i % 4 === 0) guests.heard(where(i / 60)); guests.step(r, 1 / 60); seen.add(r.state); } };
  go(1, () => at(300, 0, true)); assert.equal(r.state, 'ski'); go(7, () => at(305, 0, false)); assert.equal(r.state, 'sit');
  go(6, (t) => at(305 - t * 1.5, 0, false)); assert.equal(r.state, 'walk'); assert.ok(Math.hypot(r.x - at(296, 0).x, r.y - at(296, 0).y) < 1.5); go(1, () => at(296, 0, true)); assert.equal(r.state, 'ski'); assert.ok(seen.has('hop'));
  // (No Hoos to tell of: nobody's to say anything about them.)
  guests.update(); assert.equal(said.length, 0);
  // (6 m of cliff between where he was and where he'd be by now.)
  const f = new Follow((x) => (x > 1 ? -30 : 0)); f.heard({ ...at(300, 0, true), t: 0, x: 0, y: 0, z: 0, vx: 20 }, 0); assert.ok(f.at(0.1).z > -5);
});
test('whoever sets the slope off there, sets it off for all of them', () => {
  let heard = null; const a = new Guests(new Race(onFace(), chuck()), () => 9000, () => {}, (b) => { heard = b; }), c = onFace(), b = new Guests(new Race(c, chuck()), () => 9000); let by = null; c.onSlab = (r) => { by = r; };
  a.begin({ n: 3, at: 0, racers: four }, 2); b.begin({ n: 3, at: 0, racers: four }, 0); heard = null; a.slab(); assert.ok(heard); new Uint8Array(heard)[0] = 2; b.hear(told(heard)); assert.equal(by?.name, 'N2');
});
