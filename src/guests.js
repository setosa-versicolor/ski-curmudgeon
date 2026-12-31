// A race against friends: race.js's, with them in it in place of some of the Hoos. Each is whoever they've chosen to be, on every
// screen (cast.js; how they look: pals.js). (Where they are: friends.js.)
//
// It's run by the relay's clock, not by how fast this machine can draw. Everybody skis on their own screen, and whatever happens to
// them happens there, at once: into a wall, a friend or a Hoo. Whoever they run into is told (bump), and feels it too.
//
// What nobody skis is the same for all of them. Whatever goes by chance goes by chance once, by when the race began (rand); what
// swings and turns goes by the clock. And one of them has the rest on their machine: the Hoos who are left, and whatever's after
// everybody (the avalanche, the canyon, the giant's head). They say where all that is, some times a second; if they fall quiet,
// or go home, somebody else takes it on from where it had got to.
import { Follow, tell, HOO } from './friends.js';
import { FIELD, CHUCK_MASS } from './race.js';
import { castOf } from './cast.js';
import { clamp, rng } from './util3d.js';

const SPACE = 1.5;       // how far apart they line up (m)
const HOP = 0.45;        // back into their skis (s)
const PULL = 2.5;        // knocked down, they tumble here as they will; but over toward where they've got to on their own screen
const TELLS = 12;        // how often the Hoos are told of (a second)
const SILENT = 0.8, NEXT = 0.35;   // nothing heard of them for so long (s): somebody else has them; and how much longer each waits than the one before
const APART = 3;         // where it goes by points they're off one after another, so many seconds between them: everybody has a clear run at the first jump
const FAR = 90;          // (whoever's so far behind isn't waited for (m))
const TOPPLE = 4.2;      // (race.js's)
const SLAB = 1 << 15;    // (among the walls and trees that have gone: it's the snow itself. No course has so many of them)
const QUIET = { burst() {}, spawn() {} }, STATES = ['on', 'tip', 'fall', 'roll', 'gone'];

export class Guests {
  // clock: the relay's (ms). dress(r, who): what makes a racer look like somebody (or, null, like the Hoo they were). say(bytes): to the others.
  constructor(race, clock, dress = () => {}, say = () => {}) {
    Object.assign(this, { race, clock, dress, say }); this.at = null; this.n = 0; this.gate = 0; this.slot = 0; this.fresh = true; this.pals = []; this.lend(); race.guests = this;
    // (Who what's coming is meant for. lead: whoever's in front; rear: the last of those farther down than s; mark: whose turn it is, if they're not far behind.)
    const live = (r) => !r.finished && !r.out, people = () => [race.chuck, ...this.pals].filter(live), last = (a, b) => (b.s < a.s ? b : a);
    this.prey = {
      lead: () => people().reduce((a, b) => (a && a.s >= b.s ? a : b), null) ?? race.chuck,
      rear: (s) => { const them = people().filter((r) => r.s > s); return them.length ? them.reduce(last) : this.prey.lead(); },
      mark: (g) => { const all = [race.chuck, ...this.pals].sort((a, b) => this.place(a) - this.place(b)), r = all[(g.i + this.turn) % all.length], them = all.filter((q) => live(q) && q.s < g.from + 2), first = them.reduce((a, b) => (a && a.s >= b.s ? a : b), null); return !first ? race.chuck : them.includes(r) && r.s > first.s - FAR ? r : first; },
    };
    this.field([]);
  }
  place(r) { return r.chuck ? this.slot : r.i; }
  // (Nobody's telling anybody anything.)
  lend() { this.mine = false; this.term = 0; this.toldAt = -99; this.heardAt = -99; this.resting = false; this.known = 0; this.wasT = -99; }
  // The Hoos have their race back.
  off() {
    const { race } = this; race.guests = null; for (const r of race.bots) { this.asHoo(r); r.far = false; } race.racers = race.bots; race.all = [race.chuck, ...race.bots];
  }
  asHoo(r) { r.friend = false; r.up = undefined; r.name = FIELD[r.i].name; r.mass = r.weighs ?? r.mass; this.dress(r, null); }
  // Who's in it; the rest of the Hoos are at home.
  field(racers) {
    const { race } = this; race.racers = racers; race.all = [race.chuck, ...racers];
    for (const r of race.bots) if (!racers.includes(r)) race.hide(r);
  }

  // They're off in a moment. room: the race, as the relay tells it; slot: which of them is him.
  begin({ n, at, racers }, slot) { this.seat(racers, slot, `${n} ${at}`); this.n = n; this.at = at; this.lag = this.race.points ? APART * this.turnOf(slot, n) : 0; if (this.order[0] === slot) this.take(); }
  // Nobody's off anywhere yet: who's there so far, at the gate. (Drawn for the first time now, and not as they set off: that can take seconds.)
  gather(racers, slot) { this.seat(racers, slot, 'waiting'); this.at = null; for (const r of this.race.racers) r.skis.pose(0.016); }
  seat(racers, slot, chance) {
    this.lend(); this.lag = 0; this.slot = slot; this.fresh = true; const rand = this.rand = rng(chance), place = (i) => (i - (racers.length - 1) / 2) * SPACE; this.gate = place(racers.findIndex((r) => r.slot === slot));
    const { race } = this, them = racers.map((o, i) => ({ o, w: place(i) })).filter(({ o }) => o.slot !== slot && race.bots[o.slot]);
    this.turn = Math.floor(rand() * 7); this.order = racers.map((r) => r.slot);
    for (const { o, w } of them) this.ready(race.bots[o.slot], o, w);
    // The Hoos who are left, either side of them.
    // (On a course that's only for friends they stay at home.)
    const hoos = race.only ? [] : race.bots.filter((r) => !racers.some((o) => o.slot === r.i)).map((r) => [rand(), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => r);
    hoos.forEach((r, i) => { r.weighs ??= r.mass; this.asHoo(r); race.gate(r, ((racers.length + 1) / 2 + Math.floor(i / 2)) * SPACE * (i % 2 ? 1 : -1)); this.away(r); });
    this.pals = them.map(({ o }) => race.bots[o.slot]); this.hoos = hoos; this.field([...this.pals, ...hoos]);
    // (To begin with, whoever's first on the list has them: begin.)
    const all = [...racers].map((o) => (o.slot === slot ? race.chuck : race.bots[o.slot])); this.yodeller = all[Math.floor(rand() * all.length)];
  }
  ready(r, o, w) {
    r.weighs ??= r.mass; this.dress(r, castOf(o.who).id); r.name = o.name || castOf(o.who).name; this.race.gate(r, w); r.score = 0; r.friend = r.up = true; r.mass = CHUCK_MASS; this.away(r);
  }
  // On somebody else's screen.
  away(r) { const { L } = this.race; r.far = true; r.follow = new Follow((a, b) => L.terrainHeight(a, b)); r.mute = r.touched = r.mineT = r.heardT = -99; }
  // Chuck's at the gate. (Or back at it, with the race going on without him.)
  line() {
    const { race } = this, R = race.L.run; Object.assign(race.chuck, { wobble: 0, s: R.top, kept: R.top, finished: null, rank: null, score: 0, downed: 0, cool: 0, out: null, outT: 0 });
    if (this.fresh) { this.fresh = false; race.world({ rand: this.rand ?? Math.random, clock: () => Math.max(0, race.t), prey: this.prey }); race.yodeller = race.slide ? this.yodeller ?? race.chuck : null; }
    race.late = race.slide ? 1.5 : 0; race.done = 0; race.t = this.own; race.lit = race.t > 0 ? 3 : 0; race.place = race.all.length; race.hold(race.t < 0);
  }
  // Since the off (s). (No race: as if it were for ever about to start.)
  time() { return this.at === null ? -99 : (this.clock() - this.at) / 1000; }
  // Since he was off himself: that's what counts for him. (time() is the same for all of them.)
  get own() { return this.at === null ? -99 : this.time() - this.lag; }
  // Whose turn it is to go, 0 first. (Somebody else goes first the next time.)
  turnOf(slot, n) { return (this.order.indexOf(slot) + n) % this.order.length; }
  // How far down they are, taking one with another; and who's nearest to s.
  middle() { const all = [this.race.chuck, ...this.pals].filter((r) => !r.out); return all.length ? all.reduce((a, r) => a + r.s, 0) / all.length : this.race.chuck.s; }
  nearest(s) { return [this.race.chuck, ...this.pals].filter((r) => !r.out).reduce((a, r) => (Math.abs(r.s - s) < Math.abs(a.s - s) ? r : a), this.race.chuck); }

  heard(p) { const r = this.pals.find((q) => q.i === p.slot); if (!r || r.out === 'gone' || r.out === 'out') return; r.follow.heard(p, this.time()); if (p.lost && !r.out && this.race.slide) this.race.swallow(r, p.lost); }
  // What the relay has written down: who's home, who's given up, and who's gone.
  told({ racers }) {
    const news = [], { race } = this; for (const o of racers) {
      const r = this.pals.find((q) => q.i === o.slot); if (!r) continue; const was = r.out, home = r.finished, lost = was === 'slide' || was === 'gap';
      r.finished = o.time; if (o.time != null) r.score = o.points ?? 0; r.out = o.time != null ? null : lost ? was : o.out ? 'out' : o.here ? null : 'gone';
      if (r.out === 'gone' && was !== 'gone') { this.race.hide(r); news.push(`${r.name} has gone.`); }
      if (was === 'gone' && r.out !== 'gone') this.ready(r, o, r.w ?? 0);
      if (r.finished && !home) news.push(race.points ? `${r.name} is down, with ${r.score.toLocaleString('en-US')} points!` : `${r.name} is home!`);
    }
    this.rank(); return news;
  }
  rank() { this.race.rank(); }

  // ---------- the Hoos, and what's after everybody ----------
  // Every frame: is it his to look after? And if it is, it's time it was told. (resting: he's done, and gone; they're somebody else's.)
  update() {
    if (this.at === null || this.resting || this.race.only) return; const { race } = this, t = race.t, F = race.falls;
    // (He's been away: it's all moved on.)
    if (this.mine && t - this.wasT > 1 && this.wasT > -90) this.give(); this.wasT = t;
    if (!this.mine && t > -1.5 && t - Math.max(this.heardAt, -2.5) > SILENT + NEXT * this.order.indexOf(this.slot)) this.take();
    if (F) { const gone = this.gone(); if (gone & ~this.known) { this.known |= gone; this.say(tell('gone', { n: this.n, falls: gone })); } }
    if (this.mine && t - this.toldAt > 1 / TELLS - 0.006) { this.toldAt = t; this.say(tell('world', this.world())); }
  }
  rest() { if (this.mine) this.give(); this.resting = true; }
  take() { this.mine = true; this.term = (this.term + 1) & 255; this.toldAt = -99; for (const r of this.hoos) r.far = false; }
  give() { this.mine = false; this.heardAt = this.race.t; for (const r of this.hoos) this.away(r); }
  gone() { return this.race.falls.groups.reduce((a, g) => a | (g.kind !== 'canyon' && g.state !== 'up' ? 1 << g.i : 0), 0); }
  world() {
    const { race } = this, A = race.slide, C = race.falls?.groups.find((g) => g.kind === 'canyon'), h = race.chaser?.head, D = race.traps?.all('doors')[0];
    return { n: this.n, term: this.term, t: race.t, falls: race.falls ? this.gone() : 0, doors: D ? D.list.reduce((a, d) => a | (d.state === 'gone' ? 1 << d.i : 0), 0) : 0,
      after: [A?.s, A?.v, ['up', 'going', 'done'].indexOf(C?.state), C?.front, C?.v, STATES.indexOf(h?.state), h?.s, h?.w, h?.z, h?.v, h?.up, h?.r].map((v) => v ?? 0),
      hoos: this.hoos.map((r) => { const s = r.skis.s, on = r.state === 'ski' || r.state === 'perch'; return { i: r.i, finished: r.finished, lost: r.out, on, ...(on ? s : { x: r.x, y: r.y, z: r.z, h: s?.h ?? 0 }), pole: on && s.pole?.k ? s.pole.t : null }; }) };
  }
  // Something somebody's said (friends.js: told()).
  hear(m) {
    if (this.at === null || this.resting || m.n !== (this.n & 255)) return; const { race } = this, t = this.time();
    if (m.kind === 'score') { const r = this.pals.find((q) => q.i === m.slot); if (r && !r.finished) r.score = m.points; return; }
    if (m.kind === 'gone') { if (m.falls & SLAB) race.ctx.onSlab?.(this.pals.find((r) => r.i === m.slot)); else this.fell(m.falls); } else if (m.kind === 'bump') this.bumped(m);
    else if (m.kind === 'world') {
      // (Two of them at it: whoever took it on last has it.)
      if (this.mine) { const newer = (m.term - this.term + 256) % 256; if (!(newer === 0 ? m.slot < this.slot : newer < 128)) return; this.give(); }
      else if (t - this.heardAt < SILENT && (this.term - m.term + 256) % 256 > 0 && (this.term - m.term + 256) % 256 < 128) return;
      this.term = m.term; this.heardAt = t; this.fell(m.falls);
      for (const p of m.hoos) { const r = this.hoos.find((q) => q.i === p.slot); if (!r?.far) continue; r.follow.heard({ ...p, t: m.t }, t); if (p.finished && !r.finished) { r.finished = p.finished; this.rank(); } if (p.lost && !r.out && race.slide) race.swallow(r, p.lost); }
      this.after(m, clamp(t - m.t, 0, 0.5));
    }
  }
  // He's set the whole slope off (wild.js): it comes down for everybody.
  slab() { if (this.at !== null && !this.resting) this.say(tell('gone', { n: this.n, falls: SLAB })); }
  fell(falls) { this.known |= falls; const F = this.race.falls; if (F) for (const g of F.groups) if (g.kind !== 'canyon' && (falls & (1 << g.i))) F.loose(g); }
  // Where whatever's after them had got to, on the screen that has it, late seconds ago.
  after({ after: q, doors }, late) {
    const { race } = this, A = race.slide, C = race.falls?.groups.find((g) => g.kind === 'canyon'), G = race.chaser, D = race.traps?.all('doors')[0], ease = (is, was, far) => (Math.abs(was - is) > far ? was : is + (was - is) * 0.3);
    if (A?.on) { A.s = Math.min(A.stop, ease(A.s, q[0] + q[1] * late, 25)); A.v = ease(A.v, q[1], 15); }
    if (C && q[2] > 0 && C.state !== 'done') { if (C.state === 'up') { C.state = 'going'; C.front = q[3]; C.v = q[4]; race.falls.on.go?.(C); } C.front = ease(C.front, q[3] + q[4] * late, 12); C.v = ease(C.v, q[4], 9); if (q[2] === 2) C.front = Math.max(C.front, C.to); }
    if (D) for (const d of D.list) if (doors & (1 << d.i) && d.state !== 'gone') { if (d.ice) D.shatter(d); else { d.state = 'gone'; D.changed = true; } }
    if (G) {
      const h = G.head, is = STATES.indexOf(h.state), [, , , , , st, s, w, z, v, up, r] = q; if (st < is || st === 0) return;
      if (st === 4) { if (is < 4) { if (is === 3) G.burst(...race.L.run.at(h.s, h.w)); h.state = 'gone'; G.changed = true; } return; }
      if (st > is) { Object.assign(h, { state: STATES[st], t: 0, s: s + v * late, w, z, v, up, r, hop: 0, air: 0 }); G.changed = true; if (st === 3) G.roll.on = true; return; }
      if (st > 1) { h.s = ease(h.s, s + v * late, 9); h.v = ease(h.v, v, 9); h.w = ease(h.w, w, 6); h.r = r; if (st === 2) { h.up = up - 24 * late; h.z = ease(h.z, z + up * late, 6); } }
    }
  }

  // ---------- into each other ----------
  // He's run into somebody who's on another screen, that way from him. mine, theirs: [how much faster it leaves each going (m/s), how hard it was].
  // (Neither: he's landed on them.) → false: that's been felt already.
  bump(r, nx = 0, ny = 0, mine = null, theirs = null) {
    const { race } = this, me = race.chuck, t = race.t, hard = theirs?.[1] ?? 9; if (t < r.touched) return false; r.touched = t + (hard > 2.5 ? 0.45 : 0.16); if (hard > 1.2) r.mineT = t + 1.3;
    let over = false;
    if (!r.friend) {
      // (A Hoo goes over here at once, and there as soon as it's heard.)
      if (r.state === 'ski') { r.wobble += theirs ? hard / (TOPPLE * (race.low(me) ? 0.75 : 1)) : 1; r.hoo?.knock(hard, nx, ny); if (r.wobble >= 1) { over = true; this.over(r, nx, ny, hard, true); r.mute = t + 0.9; } else if (hard > 1.2) race.shout(r, 'oi'); }
      else if (theirs) race.push(r, nx, ny, ...theirs, me);
    } else if (r.state === 'ski') r.hoo?.knock(hard, nx, ny);
    this.say(tell('bump', { n: this.n, to: r.friend ? r.i : HOO + r.i, nx, ny, dv: Math.min(30, theirs?.[0] ?? 0), hard: Math.min(60, hard), over, flat: !theirs }));
    if (mine) race.push(me, -nx, -ny, ...mine, r); return true;
  }
  over(r, nx, ny, hard, his) { r.byChuck = his; r.blow = { nx, ny, hard }; r.skis.crash('hoo'); }
  // Somebody says they've run into him; or into a Hoo that's his to look after.
  bumped({ slot, to, nx, ny, dv, hard, over, flat }) {
    const { race } = this, t = race.t, by = this.pals.find((r) => r.i === slot); if (!by || race.held) return;
    if (to === this.slot) {
      const me = race.chuck; if (t < by.touched || Math.hypot(by.x - me.x, by.y - me.y) > 16) return; by.touched = t + (hard > 2.5 ? 0.45 : 0.16);
      race.ctx.sound?.bump(Math.min(1, hard / 10)); if (hard > 2) race.ctx.puffs.burst(me.x, -me.y, me.z + 0.7, Math.round(Math.min(40, hard * 4)), Math.min(1.2, 0.3 + hard / 14));
      if (!flat) race.push(me, nx, ny, dv, hard, by); else if (me.up) { race.ctx.sound?.boing(1); me.skis.crash('pal'); race.ctx.onHit?.('hoo', by); }
      return;
    }
    const r = this.mine && this.hoos.find((q) => q.i === to - HOO); if (!r || r.out) return;
    if (r.state === 'ski' && (over || flat)) this.over(r, nx, ny, hard, false); else race.push(r, nx, ny, dv, hard, by);
  }

  // One of them, this frame.
  step(r, dt) {
    if (r.out === 'gone') return;
    const { race } = this, { ctx, L } = race, R = L.run, sk = r.skis, s = sk.s, me = race.chuck, t = this.time(); r.follow.ease(dt); r.wobble = Math.max(0, r.wobble - 0.9 * dt); const p = t < r.mute ? null : r.follow.at(t);
    // (In the avalanche, and up out of it again: that's the same wherever it's seen from.)
    if (r.state === 'swept' || r.state === 'gone' || r.state === 'perch' || (r.out && r.out !== 'out' && r.state === 'hop')) { race.racer(r, dt); r.up = false; return; }
    if (r.friend) r.up = r.state === 'ski';
    if (r.state === 'down') {
      race.racer(r, dt); if (p && !p.on && r.state === 'down') { const k = Math.min(1, dt * PULL); race.shift(r, (p.x - r.x) * k, (p.y - r.y) * k); }
      if (p?.on && r.t > 0.5) { if (r.state === 'down') { r.rag.active = false; r.hoo?.sit(r.x, r.y, L); } this.up(r, p); }
      return;
    }
    r.near = Math.hypot(r.x - me.x, r.y - me.y); sk.ctx.trail = r.near < 26 ? ctx.trail : null; sk.ctx.puffs = r.near < 90 ? ctx.puffs : QUIET; sk.real = !!ctx.L.pack; if (sk.loose.length) sk.updateLoose(dt);
    if (r.state === 'ski') {
      if (p) {
        const air = s.air, fall = s.vz; this.put(s, p, dt);
        // (Off their feet: and if he's just run into them, that's his doing.)
        if (!p.on) { r.byChuck = race.t < r.mineT; r.mineT = -99; r.up = false; sk.crash('edge'); return; }
        if (air && !s.air) r.hoo?.land(Math.max(0, -fall)); if (r.finished && Math.hypot(s.vx, s.vy) < 3) r.hoo?.cheer(r.rank);
        r.x = s.x; r.y = s.y; r.z = s.z; r.vx = s.vx; r.vy = s.vy; r.vz = s.air ? s.vz : 0; sk.effects(dt);
      }
      sk.pose(dt);
    } else if (r.state === 'sit' || r.state === 'walk') {
      // (Where they've to find their own skis, they're up once they're really off to look for them: sat: where they were when they sat up.)
      const far = p ? Math.hypot(p.x - r.x, p.y - r.y) : 0;
      if (p?.on) this.up(r, p);
      else if (r.state === 'sit') { r.hoo?.dazed(dt); if (p && (r.t === 0 || !r.sat)) r.sat = { x: p.x, y: p.y }; r.t += dt; if (ctx.L.course.search && r.t > 0.7 && p && Math.hypot(p.x - r.sat.x, p.y - r.sat.y) > 0.7) { r.state = 'walk'; r.pace = 0; } }
      else { const k = far > 12 ? 1 : Math.min(1, dt * 6), dx = (p ? p.x - r.x : 0) * k, dy = (p ? p.y - r.y : 0) * k; r.x += dx; r.y += dy; r.z = L.terrainHeight(r.x, r.y) + L.snowDepthAt(r.x, r.y) * 0.45; r.pace += ((k < 1 ? Math.hypot(dx, dy) / Math.max(dt, 1e-3) : 0) - r.pace) * Math.min(1, dt * 6); r.hoo?.walk(dt, r, r.pace, Math.atan2(dy, dx)); }
    } else if (r.state === 'hop') {
      const to = p ?? r.hopTo; r.t += dt; const k = Math.min(1, r.t / r.hopFor), a = r.from; r.x = a.x + (to.x - a.x) * k; r.y = a.y + (to.y - a.y) * k; r.z = a.z + (to.z - a.z) * k + 3.6 * k * (1 - k);
      r.hoo?.hop(dt, k, r, to.h ?? 0);
      if (k === 1) { r.state = 'ski'; r.wobble = 0; r.player.pos = { x: r.x, y: r.y, z: r.z }; sk.equip(r.x, r.y, to.h ?? 0); }
    }
    const f = R.frame(r.x, r.y); r.s = f.s; r.w = f.w;
  }
  up(r, p) { r.state = 'hop'; r.t = 0; r.from = { x: r.x, y: r.y, z: r.z }; r.hopTo = { x: p.x, y: p.y, z: p.z, h: p.h ?? 0 }; r.hopFor = HOP; r.vx = r.vy = r.vz = 0; r.skis.clearLoose(); }
  // (Where he is, just so; how he's leaning, over a few frames: it's only heard so often.)
  put(s, p, dt) {
    for (const k of ['x', 'y', 'z', 'h', 'vx', 'vy', 'vz', 'flip', 'air', 'airT']) s[k] = p[k];
    const q = Math.min(1, dt * 14); for (const k of ['pitch', 'roll', 'steer', 'tuck', 'lat', 'plough', 'skid']) s[k] += (p[k] - s[k]) * q;
    s.pole = p.pole != null && p.pole < 0.62 ? { t: p.pole, k: 1 } : null;
  }

  // Where Chuck is, to be told to them. (still: he's staying there.)
  where(player, still = false) {
    const { skis, out } = this.race.chuck, t = this.time(), s = skis.s;
    if (skis.on) return { ...s, t, on: true, lost: out, pole: s.pole?.k ? s.pole.t : null, ...(still ? { vx: 0, vy: 0, vz: 0, air: false } : null) };
    const c = player.tumble && player.rag?.c; return { t, on: false, lost: out, x: c ? c.x : player.pos.x, y: c ? -c.z : player.pos.y, z: c ? c.y - 0.5 : player.pos.z, vx: 0, vy: 0, vz: 0, h: s?.h ?? 0 };
  }
}
