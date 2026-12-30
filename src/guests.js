// A race against friends: race.js's, with them in it in place of the Hoos. Each is whoever they've chosen to be, on every screen
// (cast.js; how they look: pals.js). (Where they are: friends.js.)
//
// It's run by the relay's clock, not by how fast this machine can draw. And they go through each other, for now:
// a shove has to be the same on both their screens.
import { Follow } from './friends.js';
import { FIELD } from './race.js';
import { castOf } from './cast.js';

const SPACE = 1.5;       // how far apart they line up (m)
const HOP = 0.45;        // back into their skis (s)
const PULL = 2.5;        // knocked down, they tumble here as they will; but over toward where they've got to on their own screen
const QUIET = { burst() {}, spawn() {} };

export class Guests {
  // clock: the relay's (ms). dress(r, who): what makes a racer look like somebody (or, null, like the Hoo they were).
  constructor(race, clock, dress = () => {}) { this.dress = dress; this.race = race; this.clock = clock; this.at = null; this.n = 0; this.gate = 0; race.guests = this; this.field([]); }
  // The Hoos have their race back.
  off() { const { race } = this; race.guests = null; for (const r of race.bots) { r.name = FIELD[r.i].name; this.dress(r, null); } race.racers = race.bots; race.all = [race.chuck, ...race.bots]; }
  // Who's in it; the rest of the Hoos are at home.
  field(racers) {
    const { race } = this; race.racers = racers; race.all = [race.chuck, ...racers];
    for (const r of race.bots) if (!racers.includes(r)) this.hide(r);
  }
  hide(r) { r.rag.active = false; r.skis.unequip(); if (r.hoo) r.hoo.root.visible = false; }

  // They're off in a moment. room: the race, as the relay tells it; slot: which of them is him.
  begin({ n, at, racers }, slot) {
    this.n = n; this.at = at; const place = (i) => (i - (racers.length - 1) / 2) * SPACE; this.gate = place(racers.findIndex((r) => r.slot === slot));
    const { race } = this, them = racers.map((o, i) => ({ o, w: place(i) })).filter(({ o }) => o.slot !== slot && race.bots[o.slot]);
    for (const { o, w } of them) this.ready(race.bots[o.slot], o, w);
    this.field(them.map(({ o }) => race.bots[o.slot]));
  }
  ready(r, o, w) {
    const { race } = this, { L } = race, R = L.run, [x, y] = R.at(R.top, w), h = R.headingAt(R.top), z = L.terrainHeight(x, y);
    this.dress(r, castOf(o.who).id); r.name = o.name || castOf(o.who).name; r.player.pos = { x, y, z }; r.rag.active = false; r.player.ride = null; r.skis.clearLoose(); r.skis.equip(x, y, h);
    Object.assign(r, { state: 'ski', w, s: R.top, x, y, z: r.skis.s.z, vx: 0, vy: 0, vz: 0, wobble: 0, finished: null, rank: null, falls: 0, bowledAt: -99, cool: 0, t: 0, perch: undefined, blow: null, byChuck: false, out: null, follow: new Follow((a, b) => L.terrainHeight(a, b)) });
    if (r.hoo) { r.hoo.root.visible = true; r.hoo.reset(); }
  }
  // Chuck's at the gate. (Or back at it, with the race going on without him.)
  line() {
    const { race } = this, R = race.L.run; Object.assign(race.chuck, { wobble: 0, s: R.top, kept: R.top, finished: null, rank: null, downed: 0, cool: 0, out: null, outT: 0 });
    race.late = 0; race.lost = 0; race.done = 0; race.t = this.time(); race.lit = race.t > 0 ? 3 : 0; race.place = race.all.length; race.hold(race.t < 0);
  }
  // Since the off (s). (No race: as if it were for ever about to start.)
  time() { return this.at === null ? -99 : (this.clock() - this.at) / 1000; }

  heard(p) { const r = this.race.racers.find((q) => q.i === p.slot); if (r && !r.out) r.follow.heard(p, this.time()); }
  // What the relay has written down: who's home, who's given up, and who's gone.
  told({ racers }) {
    const news = []; for (const o of racers) {
      const r = this.race.racers.find((q) => q.i === o.slot); if (!r) continue; const was = r.out, home = r.finished;
      r.finished = o.time; r.out = o.time != null ? null : o.out ? 'out' : o.here ? null : 'gone';
      if (r.out === 'gone' && was !== 'gone') { this.hide(r); news.push(`${r.name} has gone.`); }
      if (was === 'gone' && r.out !== 'gone') this.ready(r, o, r.w ?? 0);
      if (r.finished && !home) news.push(`${r.name} is down!`);
    }
    this.rank(); return news;
  }
  rank() { this.race.all.filter((r) => r.finished).sort((a, b) => a.finished - b.finished).forEach((r, i) => { r.rank = i + 1; }); }

  // One of them, this frame.
  step(r, dt) {
    if (r.out === 'gone') return;
    const { race } = this, { ctx, L } = race, R = L.run, sk = r.skis, s = sk.s, me = race.chuck; r.follow.ease(dt); const p = r.follow.at(this.time());
    if (r.state === 'down') {
      race.racer(r, dt); if (p && !p.on && r.state === 'down') { const k = Math.min(1, dt * PULL); race.shift(r, (p.x - r.x) * k, (p.y - r.y) * k); }
      if (p?.on && r.t > 0.5) { if (r.state === 'down') { r.rag.active = false; r.hoo?.sit(r.x, r.y, L); } this.up(r); }
      return;
    }
    r.near = Math.hypot(r.x - me.x, r.y - me.y); sk.ctx.trail = r.near < 26 ? ctx.trail : null; sk.ctx.puffs = r.near < 90 ? ctx.puffs : QUIET; sk.real = !!ctx.L.pack; if (sk.loose.length) sk.updateLoose(dt);
    if (r.state === 'ski') {
      if (p) {
        const air = s.air, fall = s.vz; this.put(s, p, dt); if (!p.on) { sk.crash('edge'); return; }
        if (air && !s.air) r.hoo?.land(Math.max(0, -fall)); if (r.finished && Math.hypot(s.vx, s.vy) < 3) r.hoo?.cheer(r.rank);
        r.x = s.x; r.y = s.y; r.z = s.z; r.vx = s.vx; r.vy = s.vy; r.vz = s.air ? s.vz : 0; sk.effects(dt);
      }
      sk.pose(dt);
    } else if (r.state === 'sit') { r.hoo?.dazed(dt); if (p?.on) this.up(r);
    } else if (r.state === 'hop') {
      const to = p ?? r.from; r.t += dt; const k = Math.min(1, r.t / HOP), a = r.from; r.x = a.x + (to.x - a.x) * k; r.y = a.y + (to.y - a.y) * k; r.z = a.z + (to.z - a.z) * k + 3.6 * k * (1 - k);
      r.hoo?.hop(dt, k, r, to.h ?? 0);
      if (k === 1) { r.state = 'ski'; r.wobble = 0; r.player.pos = { x: r.x, y: r.y, z: r.z }; sk.equip(r.x, r.y, to.h ?? 0); }
    }
    const f = R.frame(r.x, r.y); r.s = f.s; r.w = f.w;
  }
  up(r) { r.state = 'hop'; r.t = 0; r.from = { x: r.x, y: r.y, z: r.z }; r.vx = r.vy = r.vz = 0; r.skis.clearLoose(); }
  // (Where he is, just so; how he's leaning, over a few frames: it's only heard so often.)
  put(s, p, dt) {
    for (const k of ['x', 'y', 'z', 'h', 'vx', 'vy', 'vz', 'flip', 'air', 'airT']) s[k] = p[k];
    const q = Math.min(1, dt * 14); for (const k of ['pitch', 'roll', 'steer', 'tuck', 'lat', 'plough', 'skid']) s[k] += (p[k] - s[k]) * q;
    s.pole = p.pole != null && p.pole < 0.62 ? { t: p.pole, k: 1 } : null;
  }

  // Where Chuck is, to be told to them. (still: he's staying there.)
  where(player, still = false) {
    const { skis } = this.race.chuck, t = this.time(), s = skis.s;
    if (skis.on) return { ...s, t, on: true, pole: s.pole?.k ? s.pole.t : null, ...(still ? { vx: 0, vy: 0, vz: 0, air: false } : null) };
    const c = player.tumble && player.rag?.c; return { t, on: false, x: c ? c.x : player.pos.x, y: c ? -c.z : player.pos.y, z: c ? c.y - 0.5 : player.pos.z, vx: 0, vy: 0, vz: 0, h: s?.h ?? 0 };
  }
}
