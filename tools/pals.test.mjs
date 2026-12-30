// Several friends on each of the races, each on a screen of their own (src/guests.js), with what's said between them late and out of step:
// is it the same race on all of them? The Hoos' own skiing stands in for the friends'.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pack, unpack, tell, told, SAYS } from '../src/friends.js';
import { buildMountain } from '../src/mountain.js';
import { Race } from '../src/race.js';
import { Guests } from '../src/guests.js';

const course = (id) => buildMountain(JSON.parse(readFileSync(new URL(`../courses/${id}.json`, import.meta.url)))), DT = 1 / 60;

// One of them: a race, and somebody in it who can ski, fall over and get up again.
function screen(L, slot, clock, say) {
  const player = { keys: new Set(), stick: { x: 0, y: 0 }, pos: { x: 0, y: 0, z: 0 }, hv: { x: 0, y: 0 }, vel: { x: 0, y: 0, z: 0 }, tumble: null, rag: null }, hits = [];
  const ctx = { L, player, puffs: { burst() {}, spawn() {} }, trail: null, sound: null, toast() {}, onHit: (what, by) => hits.push([what, by?.name]) };
  const own = new Race({ ...ctx }, { on: false, s: {} }), him = own.bots[slot], skis = him.skis, race = new Race(ctx, skis), guests = new Guests(race, clock, () => {}, say), wits = { ...him, i: 7, lane: slot - 1, lag: 0, form: 1, pushy: 0, slip: 0, blurT: 0, seekT: 0, route: 0, chasing: 0, cool: 0, to: 0, bold: 0, t: 0, unseen: new Set(), blind: new Set() };
  const P = him.player; P.stumble = () => { const s = skis.s; player.tumble = { t: 0 }; player.rag = { c: { x: s.x, y: s.z + 0.5, z: -s.y } }; player.vel = { x: s.vx * 0.6, y: 0, z: -s.vy * 0.6 }; };
  const go = (dt) => {
    if (race.held) return; const me = race.chuck; if (me.out) { skis.unequip(); return; }
    if (player.tumble) { const c = player.rag.c, v = player.vel; player.tumble.t += dt; c.x += v.x * dt; c.z += v.z * dt; c.y = L.terrainHeight(c.x, -c.z) + 0.5; v.x *= 1 - dt; v.z *= 1 - dt; player.pos = { x: c.x, y: -c.z, z: c.y - 0.5 }; if (player.tumble.t > 2) { player.tumble = null; const f = L.run.frame(player.pos.x, player.pos.y), k = L.run.track?.floor ?? 20, at = race.traps?.clear(f.s) ?? f.s, [x, y] = L.run.at(at, Math.max(-k + 0.6, Math.min(k - 0.6, f.w))); P.pos = player.pos = { x, y, z: L.terrainHeight(x, y) }; skis.equip(x, y, L.run.headingAt(at)); wits.to = race.chuck.w = f.w; } return; }
    P.keys.clear(); P.stick.x = P.stick.y = 0; if (me.finished) P.stick.y = -1; else race.think(wits, dt); skis.step(dt);
  };
  return { race, guests, skis, player, hits, go, slot, P, start: () => { const w = guests.gate, [x, y] = L.run.at(L.run.top, w); P.pos = player.pos = { x, y, z: L.terrainHeight(x, y) }; wits.to = w; skis.equip(x, y, L.run.headingAt(L.run.top)); race.line(); } };
}
// The lot of them, for so long. each(screens, t): every frame. off(slot, t): that one's screen's asleep.
function racing(L, many, long, each = () => {}, { off = () => false, slots = [...Array(many).keys()] } = {}) {
  let now = 0; const post = [], screens = []; let bytes = 0;
  const send = (slot) => (b) => { const c = new Uint8Array(b.slice(0)); c[0] = slot; bytes = Math.max(bytes, c.length); for (const s of screens) if (s.slot !== slot) { const last = post.filter((p) => p.to === s && p.from === slot).reduce((a, p) => Math.max(a, p.at), 0); post.push({ at: Math.max(last, now + 60 + Math.random() * 90), to: s, from: slot, b: c.buffer }); } };
  for (const slot of slots) screens.push(screen(L, slot, () => now, send(slot)));
  const list = slots.map((slot) => ({ slot, name: `P${slot}`, time: null, out: false, here: true }));
  for (const s of screens) { s.guests.begin({ n: 3, at: 3800, racers: list }, s.slot); s.start(); s.say = send(s.slot); s.saidAt = 0; }
  for (let f = 0; f < (long + 3.8) * 60; f++) {
    now += DT * 1000; const t = (now - 3800) / 1000;
    for (const s of screens) {
      if (off(s.slot, t)) continue;
      for (let i = 0; i < post.length; i++) if (post[i].to === s && post[i].at <= now) { const [{ b }] = post.splice(i--, 1), p = unpack(b); if (p) s.guests.heard(p); else { const m = told(b); assert.ok(m); s.guests.hear(m); } }
      s.go(DT); s.race.update(DT);
      if (now - s.saidAt > 1000 / SAYS - 6) { s.saidAt = now; s.say(pack(s.guests.where(s.player))); }
      const me = s.race.chuck, o = list.find((q) => q.slot === s.slot); if ((me.finished && o.time == null) || (me.out && !o.out)) { o.time = me.finished ?? null; o.out = !!me.out; for (const q of screens) q.guests.told({ racers: list.map((r) => ({ ...r })) }); }
    }
    each(screens, t);
  }
  return { screens, bytes };
}
const at = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(a.length * q)], say = (s) => console.log(`# ${s}`);

test('what’s said comes out as it went in; nonsense doesn’t', () => {
  const hoo = { i: 5, finished: null, lost: 'gap', on: true, x: 1.5, y: 2, z: 3, vx: 1, vy: 0, vz: 0, h: 1 }, w = told(tell('world', { n: 259, term: 7, t: 12.5, falls: 5, doors: 2, after: [1, 2, 3], hoos: [hoo, { ...hoo, i: 6, finished: 50.25, lost: null }] }));
  assert.deepEqual([w.kind, w.n, w.term, w.t, w.falls, w.doors, w.after[2], w.after[9], w.hoos.length, w.hoos[0].slot, w.hoos[0].lost, w.hoos[0].finished, w.hoos[1].finished, w.hoos[1].x], ['world', 3, 7, 12.5, 5, 2, 3, 0, 2, 5, 'gap', null, 50.25, 1.5]);
  const b = told(tell('bump', { n: 1, to: 18, nx: 0.6, ny: -0.8, dv: 3, hard: 5, over: true })); assert.ok(b.to === 18 && b.over && !b.flat && b.dv === 3 && Math.abs(b.ny + 0.8) < 1e-6); assert.equal(told(tell('bump', { n: 1, to: 1, nx: 9, ny: 0, dv: 3, hard: 5 })), null);
  assert.equal(told(tell('course', { at: 1.7e12, id: 'tumbledown' })).id, 'tumbledown'); assert.deepEqual([true, false].map((yes) => { const m = told(tell('ready', { n: 77, yes })); return [m.kind, m.n, m.yes]; }), [['ready', 77, true], ['ready', 77, false]]); assert.equal(told(tell('gone', { n: 1, falls: 1025 })).falls, 1025); assert.equal(told(new ArrayBuffer(53)), null); assert.equal(told(new ArrayBuffer(20)), null); assert.equal(told(tell('world', { n: 1, term: 0, t: 0, falls: 0, doors: 0, after: [], hoos: [hoo] }).slice(0, 90)), null);
});

for (const [id, long] of [['the-hootenanny', 62], ['tumbledown', 75], ['the-rigmarole', 180], ['the-big-whoomph', 60]]) test(`${id}: three friends and four Hoos, the same on every screen`, () => {
  const L = course(id), hoos = [], pals = [], hosts = [], swings = [], turns = [], heads = [], snow = [], went = new Map();
  const { screens, bytes } = racing(L, 3, long, (S, t) => {
    if (t < 1) return; const [a, ...rest] = S, host = S.find((s) => s.guests.mine); hosts.push(S.filter((s) => s.guests.mine).length);
    for (const s of S) for (const g of s.race.falls?.groups ?? []) if (g.state !== 'up') { const k = `${g.i} ${g.kind}`; if (!went.has(k)) went.set(k, []); const w = went.get(k); w[s.slot] ??= t; }
    for (const s of S) if (host && s !== host) for (const r of s.guests.hoos) { const o = host.race.bots[r.i]; if (r.state === 'ski' && o.state === 'ski') hoos.push(Math.hypot(r.x - o.x, r.y - o.y)); }
    for (const s of S) for (const r of s.guests.pals) { const o = S.find((q) => q.slot === r.i).race.chuck; if (r.state === 'ski' && o.up) pals.push(Math.hypot(r.x - o.x, r.y - o.y)); }
    for (const s of rest) {
      const T = s.race.traps, U = a.race.traps; if (T) { T.all('baubles').forEach((q, i) => q.list.forEach((b, j) => swings.push(Math.abs(b.a - U.all('baubles')[i].list[j].a)))); T.all('sweeper').forEach((q, i) => turns.push(Math.abs(q.a - U.all('sweeper')[i].a))); const h = s.race.chaser.head, k = a.race.chaser.head; if (h.state === 'roll' && k.state === 'roll') heads.push(Math.hypot(h.s - k.s, h.w - k.w)); }
      const A = s.race.slide; if (A?.on && a.race.slide.on) snow.push(Math.abs(A.s - a.race.slide.s));
    }
  });
  const spread = [...went.values()].map((w) => Math.max(...[0, 1, 2].map((i) => w[i] ?? 999)) - Math.min(...[0, 1, 2].map((i) => w[i] ?? 999))), [a] = screens;
  say(`${id}: Hoos out by ${at(hoos, 0.5).toFixed(2)} / ${at(hoos, 0.95).toFixed(2)} m, friends ${at(pals, 0.5).toFixed(2)} / ${at(pals, 0.95).toFixed(2)} m; ${went.size} things fell, within ${Math.max(0, ...spread).toFixed(2)} s; ${bytes} bytes; heads ${at(heads, 0.95)?.toFixed(2)}, snow ${at(snow, 0.95)?.toFixed(2)}`);
  for (const s of screens) say(`  ${s.slot}: home ${s.race.chuck.finished?.toFixed(1) ?? s.race.chuck.out}, ${s.race.all.map((r) => `${r.chuck ? 'me' : r.name.split(' ').pop()} ${r.finished?.toFixed(1) ?? r.out ?? Math.round(r.s)}`).join(', ')}; ${s.hits.length} hits`);
  assert.ok(bytes <= 640); assert.ok(hosts.every((n) => n === 1), 'one of them has the Hoos'); assert.ok(at(hoos, 0.5) < 0.5 && at(hoos, 0.95) < 2, 'the Hoos'); assert.ok(at(pals, 0.5) < 0.5 && at(pals, 0.95) < 2, 'each other');
  assert.ok(spread.every((d) => d < 0.4), `everything falls together: ${spread}`); if (id === 'tumbledown') assert.ok(went.size >= 8); if (swings.length) assert.ok(at(swings, 1 - 1e-9) < 1e-6 && at(turns, 1 - 1e-9) < 1e-6, 'what swings and turns');
  if (heads.length) assert.ok(at(heads, 0.95) < 3, 'the giant’s head'); if (snow.length) assert.ok(at(snow, 0.95) < 3, 'the avalanche');
  for (const s of screens) for (const r of a.guests.hoos) { const q = s.race.bots[r.i]; if (r.finished > long - 1) continue; if (r.finished) assert.ok(Math.abs(q.finished - r.finished) < 0.05, `${r.name} is home everywhere`); else assert.equal(q.out, r.out); }
  // (One of the stand-ins may have got himself stuck somewhere.)
  assert.ok(screens.filter((s) => s.race.chuck.finished || s.race.chuck.out).length >= 2, 'they get there');
});

test('waiting at the gate, everyone who’s there is there, and nothing’s off; then it’s the race', () => {
  const L = course('the-hootenanny'); let now = 1000; const s = screen(L, 1, () => now, () => {}), who = [0, 1, 4].map((slot) => ({ slot, who: 'gert', name: '' })); s.guests.gather(who.slice(0, 2), 1); s.start();
  assert.ok(s.race.held); assert.equal(s.guests.pals.length, 1); s.guests.gather(who, 1); s.start(); assert.deepEqual(s.guests.pals.map((r) => r.i), [0, 4]); assert.equal(s.race.racers.length, 6);
  for (let i = 0; i < 200; i++) { now += 50; s.race.update(0.05); } assert.ok(s.race.held && !s.guests.mine); assert.ok(s.race.racers.every((r) => r.s < L.run.top + 1));
  s.guests.begin({ n: 1, at: now + 3800, racers: who }, 1); s.start(); assert.ok(s.race.held); now += 4000; s.race.update(0.016); assert.ok(!s.race.held);
});

// Two of them, put so, and going so till they touch. (a, b: [how far down, how far across, how fast down, how fast across].)
const stand = (L, s) => { if (!s.player.tumble) return; s.player.tumble = null; s.P.pos = s.player.pos; s.skis.equip(s.player.pos.x, s.player.pos.y, 0); };
const LINE = 60;   // (straight, thereabouts)
function put(L, s, [at, w, u, side], free) {
  let q = at, v = w; stand(L, s); s.guests.pals.forEach((r) => { r.touched = -99; }); s.race.chuck.wobble = 0;
  s.go = (dt) => { if (free() || s.player.tumble) { s.P.keys.clear(); s.P.stick.x = 0; s.P.stick.y = 0; if (!s.player.tumble) s.skis.step(dt); return; } q += u * dt; v += side * dt; const [x, y] = L.run.at(q, v), h = L.run.headingAt(q); Object.assign(s.skis.s, { x, y, z: L.terrainHeight(x, y), h, air: false, vx: Math.cos(h) * u - Math.sin(h) * side, vy: Math.sin(h) * u + Math.cos(h) * side, vz: 0 }); s.P.pos = s.player.pos = { x, y, z: s.skis.s.z }; };
}
function meet(L, one, two, long = 2) {
  const felt = [[], []]; let on = false, near = 99;
  const { screens } = racing(L, 2, 6 + long, (S, t) => {
    if (on) { const [a, b] = S.map((s) => s.race.chuck); if (t > 6.5) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)); return; }
    if (t > 6) { on = true; for (const s of S) { const push = s.race.push.bind(s.race); s.race.push = (r, nx, ny, dv, hard, by) => { if (r.chuck && by?.friend) felt[s.slot].push({ t: s.race.t, dv, hard }); push(r, nx, ny, dv, hard, by); }; } put(L, S[0], one, () => felt[0].length); put(L, S[1], two, () => felt[1].length); }
  });
  return { felt, screens, near };
}
test('friends can’t ski through each other: one leans on the other, and both feel it, once, each on their own screen', () => {
  const L = course('the-hootenanny'); let closest = 9, worst = 0, uneven = 0; const all = [];
  for (let i = 0; i < 8; i++) {
    const v = 4 + i * 0.3, { felt, near } = meet(L, [LINE, -0.6 - v * 0.6, 12, v], [LINE, 1, 12, 0]), hard = felt.map((f) => f.filter((q) => q.hard > 2.5)); all.push(hard.map((f) => f.length)); closest = Math.min(closest, near);
    if (hard[0].length && hard[1].length) { worst = Math.max(worst, Math.abs(hard[0][0].t - hard[1][0].t)); uneven = Math.max(uneven, Math.abs(hard[0][0].dv - hard[1][0].dv)); }
  }
  say(`hard knocks felt by each: ${all.map((q) => q.join('+')).join(' ')}; within ${worst.toFixed(2)} s of each other, and ${uneven.toFixed(1)} m/s; no nearer than ${closest.toFixed(2)} m`);
  assert.ok(all.filter(([a, b]) => a === 1 && b === 1).length >= 6, 'both, and once'); assert.ok(worst < 0.3 && uneven < 1.5); assert.ok(closest > 0.5, 'not in the same place');
});
test('one skis into another who’s all but standing still: over they go, but not through', () => {
  const L = course('the-hootenanny'); let over = 0, through = 0, closest = 9; for (let i = 0; i < 6; i++) { const { screens, felt, near } = meet(L, [LINE, 0, 19, 0], [LINE + 14, 0.2, 3, 0], 1.9); closest = Math.min(closest, near); if (screens[1].player.tumble) over++; if (!felt[0].length || !felt[1].length) through++; }
  say(`the one in front went over ${over} times in 6; skied through ${through}; no nearer than ${closest.toFixed(2)} m`); assert.ok(through <= 1 && closest > 0.6); assert.ok(over >= 4);   // (a Hoo may have had one of them first)
});
test('a Hoo run into on one screen goes over on all of them', () => {
  const L = course('the-hootenanny'); let seen = 0; const all = [];
  for (let i = 0; i < 40 && all.length < 6; i++) {
    let hoo = null, hit = 0; const down = [0, 0], me = i % 2;   // (run into by whoever has the Hoos, and by whoever hasn't)
    racing(L, 2, 11, (S, t) => {
      const s = S[me]; if (t > 7 && hoo === null) { hoo = s.guests.hoos.filter((q) => q.state === 'ski' && q.s < s.race.chuck.s + 60).sort((a, b) => b.s - a.s)[0]?.i ?? null; if (hoo === null) return; const r = s.race.bots[hoo]; let gap = 5; stand(L, s); s.guests.hoos.forEach((q) => { q.touched = -99; }); s.go = (dt) => { if (s.player.tumble) return; const v = Math.hypot(r.vx, r.vy); if (hit) { s.skis.step(dt); return; } gap -= 8 * dt; const h = Math.atan2(r.vy, r.vx), x = r.x - Math.cos(h) * gap, y = r.y - Math.sin(h) * gap; Object.assign(s.skis.s, { x, y, z: L.terrainHeight(x, y), h, air: false, vx: Math.cos(h) * (v + 8), vy: Math.sin(h) * (v + 8), vz: 0 }); if (r.state !== 'ski' || gap < -1) { hit = t; } }; }
      if (hoo !== null) S.forEach((q, k) => { if (q.race.bots[hoo].state === 'down') down[k]++; });
    });
    if (!hit) continue;   // (somebody else got in the way)
    all.push(down); if (down[0] > 10 && down[1] > 10) seen++;
  }
  say(`Hoos knocked over: seen on both screens ${seen} times in 6 (${all.map((d) => d.join('+')).join(' ')} frames)`); assert.ok(all.length === 6 && seen >= 5);
});
for (const id of ['the-hootenanny', 'the-big-whoomph']) test(`${id}: whoever has the Hoos drops out of it, and somebody else has them; and they’re back, and there’s only one of them at it`, () => {
  // (Where he is, not how far down the course: lying inside a bend, a foot one way or the other can be fifty metres of that.)
  const L = course(id), out = (slot, t) => slot === 0 && t > 12 && t < 19, own = [], jolt = []; let last = null, gap = 0, two = 0;
  const { screens } = racing(L, 3, 45, (S, t) => { const has = S.filter((s) => s.guests.mine && !out(s.slot, t)).map((s) => s.slot); if (t > 1 && !has.length) gap += DT; if (has.length > 1) two += DT; own.push(has[0]); const h = S[1].guests.hoos[0], q = S[1].race.slide ? [S[1].race.slide.s] : [h.x, h.y, h.z]; if (last && t > 1) jolt.push(Math.hypot(...q.map((v, i) => v - last[i]))); last = q; }, { off: out });
  say(`${id}: nobody had them for ${gap.toFixed(2)} s, two for ${two.toFixed(2)} s; from ${own[600]} to ${own[15 * 60 + 228]}, and at the end ${own.at(-1)}; most it jumped ${Math.max(...jolt).toFixed(2)} m`);
  assert.ok(gap > 0.5 && gap < 1.6 && two < 0.5); assert.equal(own[15 * 60 + 228], 1); assert.ok(Math.max(...jolt) < 3); assert.equal(screens.filter((s) => s.guests.mine).length, 1);
});
