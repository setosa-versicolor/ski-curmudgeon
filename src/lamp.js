// Last Light: a run skied in the dark, by the lamp on his head. A line of torches marks the way. The lamp burns down,
// and its light draws in, till he skis close by a torch: that lights it afresh. Burnt right down, it's out, and he has a few
// seconds in the dark to get to a torch; or that's it, and back to the top he goes (run.js). A drop he hears before he can see it.
// Where the torches come to an end he jumps, and the northern lights come out. (How it all looks: lamplook.js.)
//
// A course has it with `night`:
//   torches  [s, metres left of the middle of the way down, big: how much bigger than the others, if it is]
//   way      the same, for the line down that's kept clear of trees (the torches stand along it, far enough apart that the lamp's
//            half gone by the next, and all but out if he misses one)
//   lights   how far down the northern lights come out (s): just over the edge of a drop, so he's in the air; time slows a little for it
//   banner   where the lamp starts to burn down (s)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export const REACH = 5.5, BURN = 1 / 7.5, KNOCK = 0.55;   // (how near lights the lamp, m; how much of it burns away each second; how near knocks a torch over)
export const DARK = 4, AGAIN = 0.6;                    // (how long he lasts with the lamp out, s; how much of it there is, at least, when he's back in his skis after a fall)
const HEAR = 85, SLOW = 0.45, SLOWED = 1.5;            // (from how far off he hears a drop, m; how slow time goes at the leap, and for how long)

// How far (s, a: across) lies from the way: nothing grows there (scenery.js).
export function offTheLine(way, s, a) {
  let best = Infinity;
  for (let i = 1; i < way.length; i++) {
    const [s0, a0] = way[i - 1], [s1, a1] = way[i], u = clamp(((s - s0) * (s1 - s0) + (a - a0) * (a1 - a0)) / ((s1 - s0) ** 2 + (a1 - a0) ** 2 || 1), 0, 1);
    best = Math.min(best, Math.hypot(s - s0 - u * (s1 - s0), a - a0 - u * (a1 - a0)));
  }
  return best;
}

export class Lamp {
  // ctx: SkiRun's.
  constructor(ctx) {
    this.ctx = ctx; const { L } = ctx, R = L.run, N = this.N = L.course.night;
    this.torches = N.torches.map(([s, a, big = 1]) => { const [x, y] = R.at(s, R.centre(s) + a); return { s, a, big, x, y, z: L.terrainHeight(x, y) + L.snowDepthAt(x, y), lit: false, flare: 0, lean: 0, leanV: 0, way: 0 }; });
    const V = L.ravine; this.drops = V.drops.map((d) => ({ at: d.at, high: typeof d.height === 'number' ? d.height : Math.max(...d.height.map((h) => h[1])) }));
    this.others = [];   // (his friends, with lamps of their own)
    this.reset();
  }
  reset() {
    this.level = 1; this.count = 0; this.lights = false; this.aurora = 0; this.slowT = 0; this.leapt = false; this.hear = 0; this.told = {}; this.out = this.lost = false; this.dark = DARK; this.beat = this.thump = this.s = 0;
    for (const t of this.torches) { t.lit = t.seen = false; t.flare = 0; t.lean = 0; t.leanV = 0; }
  }
  // How much slower than usual time goes (1: not).
  get pace() { return this.slowT > 0 ? 1 - (1 - SLOW) * Math.min(1, this.slowT / 0.4, (SLOWED - this.slowT) / 0.12 + 0.1) : 1; }
  // How well he can see by it (0 to 1): most of it till it's nearly out, then a flicker; and then nothing.
  get bright() { if (this.out) return 0; const k = this.level; return 0.16 + 0.84 * smooth(0, 0.65, k); }

  say(key, what) { if (!this.told[key]) { this.told[key] = true; this.ctx.toast(what); } }

  // Lost in the dark, but there are others to catch up with: he's back at the last torch he came past, and it's lit afresh (run.js).
  relight() { this.level = 1; this.out = this.lost = false; this.dark = DARK; }
  get last() { return this.torches.filter((t) => t.s <= this.s).reduce((a, b) => (a && a.s >= b.s ? a : b), null); }
  // Whoever else is out there: a torch flares as they go by. (him: { x, y, z })
  passed(him) { for (const t of this.torches) if (!t.lit && !t.seen && Math.hypot(t.x - him.x, t.y - him.y) < REACH && Math.abs(him.z - t.z) < 6) { t.seen = true; t.flare = 1; this.onFlare?.(t); } }
  // Back in his skis after a fall: he's had no chance to look for a torch, so it's not as good as over.
  again() { if (!this.lights && !this.lost) { this.level = Math.max(this.level, AGAIN); this.out = false; } }
  // Out: his heart in his ears, quicker and quicker, till he's at a torch, or it's too late. (Not in mid-air: there may be one where he lands.)
  outage(dt, real, p) {
    const { sound, toast } = this.ctx;
    if (!this.out) { if (this.level > 0) return; this.out = true; this.dark = DARK; this.beat = 0.35; sound?.snuff(); toast('Lamp’s out! Get to a torch!'); }
    if (this.level > 0) { this.out = false; sound?.flare(1.4); toast('Just in time!'); return; }
    if (p.down) return;
    this.dark = Math.max(0, this.dark - dt); const k = 1 - this.dark / DARK;
    if ((this.beat -= real) <= 0) { this.beat = 0.85 - 0.45 * k; this.thump = 1; sound?.heart(0.55 + 0.45 * k); }
    if (this.dark === 0 && !p.air) { this.lost = true; this.onLost?.(); }
  }

  // p: where he is, and how fast { x, y, z, v, vx, vy, air, down: tumbling, or lying there (it doesn't burn meanwhile) }; s: how far down; real: seconds as the clock on the wall has them.
  update(dt, p, s, real = dt) {
    const { sound } = this.ctx; this.s = s; this.thump = Math.max(0, this.thump - real * 3.5);
    if (s > (this.N.banner ?? 0) && !this.lights && !p.down) this.level = Math.max(0, this.level - BURN * dt);
    for (const t of this.torches) {
      t.flare = Math.max(0, t.flare - dt * 1.1);
      if (t.lean || t.leanV) { t.leanV += (-60 * t.lean - 3.2 * t.leanV) * dt; t.lean += t.leanV * dt; if (Math.abs(t.lean) + Math.abs(t.leanV) < 0.01) t.lean = t.leanV = 0; }
      if (Math.abs(t.s - s) > 14) continue;
      const d = Math.hypot(t.x - p.x, t.y - p.y), up = p.z - t.z;
      if (d < REACH && up < 6 && up > -4) {
        if (!t.lit) { t.lit = true; t.flare = 1; this.count++; sound?.flare(this.lights ? 0.5 : 1); this.onFlare?.(t); }
        if (!this.lights && !this.lost) this.level = Math.min(1, this.level + dt * 5);
      }
      // (Skied into, it bends over and springs back.)
      if (d < KNOCK && up < 2 && !t.lean && p.v > 2) { t.way = Math.atan2(p.vy, p.vx); t.leanV = Math.min(11, 3 + p.v * 0.4); sound?.bump(0.3); }
    }
    if (this.level < 0.3 && this.level > 0 && !this.lights) this.say('low', 'Your lamp’s going out! Find a torch!');
    // The wind over the next drop: louder the nearer, and the higher it is.
    let hear = 0; for (const d of this.drops) { const to = d.at - s; if (to > -1 && to < HEAR && !(p.air && to < 3)) hear = Math.max(hear, (1 - to / HEAR) ** 1.6 * clamp(d.high / 9, 0.35, 1)); }
    this.hear = this.lights ? hear * 0.3 : hear; if (this.hear > 0.12) this.say('hear', 'Hear that howl? There’s a drop ahead.');
    // And there they are.
    if (!this.lights && !this.lost && s > this.N.lights) {
      this.lights = true; this.out = false; this.level = 1; sound?.aurora(); this.ctx.toast('The northern lights!');
    }
    if (!this.lights && !this.lost) this.outage(dt, real, p);
    if (this.lights && !this.leapt && p.air && s < this.N.lights + 25) { this.leapt = true; if (!this.ctx.L.course.race) this.slowT = SLOWED; }   // (with friends there's one clock for all of them, and it doesn't slow)
    if (this.slowT > 0) this.slowT = p.air ? Math.max(0, this.slowT - real) : Math.min(this.slowT, Math.max(0, this.slowT - real * 4));
    this.ctx.player.lookUp = this.lights ? (this.slowT > 0 || (p.air && s < this.N.lights + 60) ? 1 : 0.4) : 0;   // (the camera takes in the sky)
    if (this.lights) this.aurora = Math.min(1, this.aurora + real / 2.6);
  }
}
