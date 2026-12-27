// An avalanche, coming down the run after everybody in a race. (How it looks: avalanchelook.js.)
//
// It has a front: how far down the run it has got, at each distance across. The middle of it keeps some way behind Chuck,
// closer the farther down they are: it hurries when he gets away from it, and holds back a little (never much) when it's
// nearly on him. Down either side of the face it runs ahead, in a tongue that surges and falls back, so he sees it coming
// and the way down narrows. Whoever it reaches is swallowed. It ends in the crevasse: it can't jump.
//
//   from   where it breaks loose (s)
//   stop   where it ends (s): the near lip of the crevasse
//   pace   how fast it comes, by itself (m/s)
//   gap    how far behind him it would like to be, [s, metres] points
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const PULL = 0.3, SLOW = 9, FAST = 13;   // how hard it works at that, and how much slower and faster than its pace it may go
const IN = [36, 19], EDGE = 15;           // its tongues: how near the middle they come (m: fallen back, and surging), and how they round off
const AHEAD = [4, 66];                   // and how far past him they get (m)

export class Avalanche {
  constructor(L, conf) { Object.assign(this, conf); this.L = L; this.reset(); }
  reset() {
    this.on = false; this.t = 0; this.s = this.from; this.v = 0; this.poured = 0; this.near = 1e3;
    this.sides = [0, 1].map(() => ({ reach: 0, inner: IN[0], phase: Math.random() * 6.28, rate: 0.55 + Math.random() * 0.25 }));
  }
  start() { this.on = true; }

  // me: { s, w }: him. down: he's off his skis.
  update(dt, me, down = false) {
    if (!this.on) return;
    this.t += dt;
    const want = this.gapAt(me.s), gap = me.s - this.s;
    const go = clamp(this.pace + (gap - want) * PULL, this.pace - SLOW, this.pace + FAST) - (down && gap < 45 ? 3 : 0);
    // (It takes a moment to get going.)
    this.v += clamp(go - this.v, -14 * dt, 8 * dt);
    if (this.s < this.stop) this.s = Math.min(this.stop, this.s + this.v * dt); else this.poured += dt;
    // The tongues: level with him and past him, now one side, now the other, once it's well under way.
    const under = smooth(5, 11, this.t);
    for (const q of this.sides) { const k = 0.5 + 0.5 * Math.sin(this.t * q.rate + q.phase); q.reach += (under * (Math.max(0, gap) + AHEAD[0] + (AHEAD[1] - AHEAD[0]) * k) - q.reach) * Math.min(1, dt * 0.9); q.inner = IN[0] + (IN[1] - IN[0]) * k * under; }
    this.near = me.s - this.at(me.w);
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
