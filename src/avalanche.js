// An avalanche, coming down the run after everybody in a race. (How it looks: avalanchelook.js.)
//
// It has a front: how far down the run it has got, at each distance across. The middle of it keeps some way behind Chuck,
// closer the farther down they are: it hurries when he gets away from it, and holds back a little (never much) when it's
// nearly on him. Down either side of the face it runs ahead, in a tongue that surges and falls back, so he sees it coming
// and the way down narrows. Whoever it reaches is swallowed. It ends in the crevasse: it can't jump.
//
// In it, and bounding out ahead of it, are great lumps of snow that really roll (snow/clumps.js): down the ground there is, off the
// drops, into the trees, each other, and whoever's in the way. All the avalanche does is hurry on the ones that lag, and
// hold back a little the ones that get too far ahead.
//
//   from   where it breaks loose (s)
//   stop   where it ends (s): the near lip of the crevasse
//   pace   how fast it comes, by itself (m/s)
//   gap    how far behind him it would like to be, [s, metres] points
import { Clumps } from './snow/clumps.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const PULL = 0.3, SLOW = 9, FAST = 13;   // how hard it works at that, and how much slower and faster than its pace it may go
const IN = [36, 19], EDGE = 15;           // its tongues: how near the middle they come (m: fallen back, and surging), and how they round off
const AHEAD = [4, 66];                   // and how far past him they get (m)
const LUMPS = 46;                        // how many lumps it keeps going

export class Avalanche {
  constructor(L, conf) { Object.assign(this, conf); this.L = L; const V = L.ravine, g = this.crevasse = V?.gaps?.find((q) => q.at >= this.stop - 6 && q.at < this.stop + 12) ?? null; this.over = g ? g.at + g.wide : Infinity;
    this.lumps = new Clumps({ floor: (x, y) => L.terrainHeight(x, y) + 0.25, things: (x, y) => L.obstaclesNear?.(x, y) ?? [], push: (b, dt) => this.hurry(b, dt), max: 84, big: 3.2, tough: 13 }); this.reset();
  }
  // rand: how its tongues come and go. (Racing friends: the same on everyone's screen.)
  reset(rand = Math.random) {
    this.on = false; this.t = 0; this.s = this.from; this.v = 0; this.poured = 0; this.near = 1e3; this.owed = 0; this.lumps.reset();
    this.sides = [0, 1].map(() => ({ reach: 0, inner: IN[0], phase: rand() * 6.28, rate: 0.55 + rand() * 0.25 }));
  }
  start() { this.on = true; }

  // prey: { s, w }: whoever it's after. down: they're off their skis. me: him, if that's somebody else.
  update(dt, prey, down = false, me = prey) {
    if (!this.on) return;
    this.t += dt;
    const want = this.gapAt(prey.s), gap = prey.s - this.s;
    const go = clamp(this.pace + (gap - want) * PULL, this.pace - SLOW, this.pace + FAST) - (down && gap < 45 ? 3 : 0);
    // (It takes a moment to get going.)
    this.v += clamp(go - this.v, -14 * dt, 8 * dt);
    if (this.s < this.stop) this.s = Math.min(this.stop, this.s + this.v * dt); else this.poured += dt;
    // The tongues: level with him and past him, now one side, now the other, once it's well under way.
    const under = smooth(5, 11, this.t);
    for (const q of this.sides) { const k = 0.5 + 0.5 * Math.sin(this.t * q.rate + q.phase); q.reach += (under * (Math.max(0, gap) + AHEAD[0] + (AHEAD[1] - AHEAD[0]) * k) - q.reach) * Math.min(1, dt * 0.9); q.inner = IN[0] + (IN[1] - IN[0]) * k * under; }
    this.near = me.s - this.at(me.w);
    // The lumps. New ones come up out of the cloud, where nobody can see; the ones it's left behind are gone.
    const B = this.lumps, R = this.L.run;
    if (!this.poured && B.list.length < LUMPS) { this.owed = Math.min(4, this.owed + dt * 26); while (this.owed >= 1) { this.owed--; this.lump(); } }
    B.update(dt);
    for (let i = B.list.length - 1; i >= 0; i--) { const b = B.list[i], f = R.frame(b.x, b.y); b.s = f.s; b.across = f.w; if (f.s < this.at(f.w) - 34 || b.t > 40 || !Number.isFinite(b.z) || (this.poured > 14 && b.rest)) B.list.splice(i, 1); }
  }
  // One more: somewhere along the front, just inside it. (off: how far ahead of the front it would like to be; most are in it, some run on out in front.)
  lump() {
    const R = this.L.run, wide = 10 + 32 * smooth(2, 9, this.t), out = Math.random() < 0.42, u = Math.random() * 2 - 1, w = R.centre(this.s) + (out ? Math.sign(u) * (0.35 + 0.65 * Math.abs(u)) : u) * wide, s = Math.min(this.stop - 6, this.at(w) - 5 - Math.random() * 9), [x, y] = R.at(s, w), h = R.headingAt(s), r = 0.6 + 2 * Math.random() ** 1.8, v = this.v * (0.8 + 0.3 * Math.random());
    this.lumps.add({ x, y, z: this.L.terrainHeight(x, y) + r + 0.5, vx: Math.cos(h) * v, vy: Math.sin(h) * v, vz: 1 + Math.random() * 4, r, grow: 0.0035, off: out ? 6 + Math.random() * 14 : -4 + Math.random() * 6, lane: w - R.centre(this.s), s, across: w });
  }
  hurry(b, dt) {
    if (b.rest && this.poured) return; const R = this.L.run, s = b.s ?? 0, h = R.headingAt(s), c = Math.cos(h), n = Math.sin(h), v = b.vx * c + b.vy * n;
    // (Into the crevasse it goes, not over.)
    if (s > this.stop && s < this.over + 4) { const k = s > this.over - b.r - 1.6 && s < this.over + 1 ? Math.max(0, v + 1) : v > 8 ? Math.min(1, dt * 5) * (v - 8) : 0; b.vx -= c * k; b.vy -= n * k; return; }
    if (this.poured > 5) return; b.rest = false;
    const late = (this.poured ? this.stop + 8 : this.at(b.across)) + (b.off ?? 0) - s, want = Math.max(this.poured ? 7 : 5, this.v) + clamp(late * 0.8, -14, 11), k = clamp((want - v) * 1.4, -13, 13) * dt, T = this.L.terrainHeight, g = T(b.x, b.y);
    // (Along the ground, and only on it: pushed straight ahead down a hill, they'd take off. Well up in the air, they're brought down a bit sooner.)
    if (b.z - b.r > g + 1) { if (b.z - b.r > g + 1.8) b.vz -= 20 * dt; if (late < -22) { b.vx += c * Math.min(0, k); b.vy += n * Math.min(0, k); } return; }
    b.vx += c * k; b.vy += n * k; b.vz += (T(b.x + c, b.y + n) - g) * k;
    const side = clamp((R.centre(s) + (b.lane ?? 0) - b.across) * 0.5, -7, 7) * (b.z - b.r > g + 1 ? 0 : dt); b.vx -= n * side; b.vy += c * side;
  }
  gapAt(s) { const G = this.gap; for (let i = 1; i < G.length; i++) if (s < G[i][0]) return G[i - 1][1] + (G[i][1] - G[i - 1][1]) * clamp((s - G[i - 1][0]) / (G[i][0] - G[i - 1][0]), 0, 1); return G[G.length - 1][1]; }

  // How far down the run it has got, this far across.
  at(w) {
    if (!this.on) return this.from - 1e3;
    const c = this.L.run.centre(this.s), a = w - c, t = this.t, q = this.sides[a < 0 ? 0 : 1];
    const ragged = 2.6 * Math.sin(w * 0.17 + t * 0.9) + 1.7 * Math.sin(w * 0.41 - t * 1.7);
    const out = smooth(q.inner, q.inner + EDGE, Math.abs(a));
    return Math.min(this.stop, this.s + ragged - 0.004 * a * a * (1 - out) + q.reach * out);
  }
}
