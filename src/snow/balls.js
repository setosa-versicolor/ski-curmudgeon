// Deep snow that clumps: bits knocked loose, by his skis, by his landing, or let go by a steep bank as he comes by, that roll away
// down the hill and pick up snow as they go. Each is a thing (clumps.js): a bit that finds a steep enough slope and deep enough
// snow ends up a boulder, one that doesn't stops where it is, and one that hits something hard is bits again.
//
// How it grows: rolling ds, a ball r in radius takes up a layer LAYER thick off a strip a bit wider than itself. That's spread
// over the whole of it, so dr = LAYER * 1.2 r ds / (4 pi r^2): fast while it's small, slower and slower as it gets big. How
// sticky each is differs, and there's nothing to pick up where the snow's thin, or it's ice. What it takes leaves a groove.
import { Clumps } from './clumps.js';

const LAYER = 0.055, LEAST = 0.05, REACH = 75, FELT = 26;   // (m: how thick a layer sticks; smaller than this it's only spray; farther from him than this it's let go; and how near him its groove is drawn)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export class Snowballs {
  // big: how big one can get (m). many: how many at once. seeds: how many the slopes round him let go, a second, at a good speed. most: how many bits of groove a frame.
  constructor(L, { trail = null, many = 90, big = 0.6, seeds = 3, most = 6, rand = Math.random } = {}) {
    Object.assign(this, { L, trail, seeds, most, rand }); this.on = {}; this.sieve = !!L.ravine?.lips; this.owed = 0; this.skied = 0; this.cuts = 0;
    this.clumps = new Clumps({ floor: (x, y) => this.floor(x, y), things: (x, y) => L.obstaclesNear?.(x, y) ?? [], max: many, big, tough: 7, crumble: 0.24, gather: (b, ds) => this.gather(b, ds) });
    this.clumps.onBreak = (b, sp) => this.on.burst?.(b, sp);
  }
  get list() { return this.clumps.list; }
  reset() { this.clumps.reset(); this.owed = this.skied = 0; }

  floor(x, y) { return this.L.terrainHeight(x, y) + this.L.snowDepthAt(x, y) * 0.86 + Math.max(0, this.L.slide?.at(x, y).up ?? 0); }
  // How much there is to stick, here (0 to 1).
  sticks(x, y) { return smooth(0.28, 0.65, this.L.snowDepthAt(x, y)) * (1 - (this.L.iceAt?.(x, y) ?? 0)) * (1 - (this.L.rockAt?.(x, y) ?? 0)); }
  gather(b, ds) {
    const k = this.sticks(b.x, b.y); return (LAYER * k * (b.sticky ?? 1) * 1.2 * ds) / (4 * Math.PI * b.r);
  }
  // Down the hill from here: [x, y, how steep].
  fall(x, y) { const e = 1, T = this.L.terrainHeight, gx = (T(x + e, y) - T(x - e, y)) / (2 * e), gy = (T(x, y + e) - T(x, y - e)) / (2 * e), g = Math.hypot(gx, gy) || 1e-6; return [-gx / g, -gy / g, g]; }
  // One comes loose here, going (vx, vy) along the snow, and vz up off it.
  seed(x, y, vx, vy, vz, r, up = 0.1) { const [dx, dy, g] = this.fall(x, y); return this.clumps.add({ x, y, z: this.floor(x, y) + r + up, vx, vy, vz: vz - g * (dx * vx + dy * vy), r, sticky: 0.35 + 1.25 * this.rand() ** 1.5, life: 0 }); }

  // Off his skis: as they shove the snow aside, some of it comes away in lumps, going much as he is. (load: how hard they're shoving: skis.js.)
  // A clean carve (a load of a half or less) hardly loosens any; a hard skid, or ploughing in, does.
  kicked(dt, s, load) {
    const sp = Math.hypot(s.vx, s.vy), k = this.sticks(s.x, s.y); if (sp < 4 || k < 0.2) return;
    this.skied += dt * k * Math.min(8, 0.4 + load * 3.2 * smooth(0.1, 1.3, load)) * clamp(sp / 14, 0.3, 1.2);
    while (this.skied >= 1) { this.skied--; const fx = Math.cos(s.h), fy = Math.sin(s.h), out = -Math.sign(s.lat || this.rand() - 0.5), ahead = 0.3 + this.rand() * 0.9, side = out * (0.35 + this.rand() * 0.4), go = 0.55 + 0.5 * this.rand(), kick = out * (0.6 + load * 2.2) * (0.4 + this.rand());
      this.seed(s.x + fx * ahead - fy * side, s.y + fy * ahead + fx * side, s.vx * go - fy * kick, s.vy * go + fx * kick, 0.6 + this.rand() * (1 + load * 1.6), LEAST + 0.02 + 0.09 * this.rand() ** 2); }
  }
  // He's come down hard here: a ring of it. (k: 0 to 1.)
  landed(s, k) {
    const q = this.sticks(s.x, s.y), n = Math.round((2 + 8.5 * k) * q);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + this.rand(), v = 1.5 + 4.5 * k * this.rand(); this.seed(s.x + Math.cos(a) * 0.8, s.y + Math.sin(a) * 0.8, s.vx * (0.5 + 0.4 * this.rand()) + Math.cos(a) * v, s.vy * (0.5 + 0.4 * this.rand()) + Math.sin(a) * v, 1.5 + 3 * k * this.rand(), LEAST + 0.03 + 0.14 * k * this.rand() ** 1.5, 0.3); }
  }
  // The banks round him, ready to go: steep, and deep in snow. Some let go as he comes tearing along.
  shed(dt, me) {
    if (me.v < 5 || !this.seeds) return; this.owed = Math.min(3, this.owed + dt * this.seeds * clamp(me.v / 16, 0.3, 1.3));
    while (this.owed >= 1) { this.owed--;
      for (let i = 0; i < 6; i++) {
        const a = Math.atan2(me.vy, me.vx) + (this.rand() - 0.5) * 1.9, d = 14 + this.rand() * 44, x = me.x + Math.cos(a) * d, y = me.y + Math.sin(a) * d; if (this.sticks(x, y) < 0.6) continue;
        const [dx, dy, g] = this.fall(x, y); if (g < 0.62 || g > 1.9 || this.rand() > smooth(0.5, 1.05, g)) continue;
        // (Two or three from the same spot, as often as not.)
        for (let j = 0, n = 1 + Math.floor(this.rand() * 2.6); j < n; j++) this.seed(x + (this.rand() - 0.5) * 2.2, y + (this.rand() - 0.5) * 2.2, dx * (2 + this.rand() * 2), dy * (2 + this.rand() * 2), 0.3, LEAST + 0.05 + 0.13 * this.rand(), 0.02); break;
      } }
  }

  // me: { x, y, z, vx, vy, v }.
  update(dt, me) {
    if (dt <= 0) return; this.shed(dt, me); const L = this.list; if (!L.length) return;
    this.clumps.update(dt); this.cuts = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const b = L[i], d = Math.hypot(b.x - me.x, b.y - me.y); b.still = b.rest ? (b.still ?? 0) + dt : 0;
      // (Gone out of sight, or only a crumb and lying still: it's snow like the rest again.)
      if (d > REACH || !Number.isFinite(b.z) || b.t > 40 || (b.r < 0.14 && b.still > 1.5)) { L.splice(i, 1); continue; }
      if (b.down && d < FELT && b.r > 0.08) this.groove(b); else b.cut = null;
      if (!b.hit && b.r > 0.16 && d < b.r + 0.4 && Math.abs(b.z - me.z - 0.6) < b.r + 0.8) { b.hit = true; this.on.hit?.(b, Math.hypot(b.vx - me.vx, b.vy - me.vy)); }
    }
  }
  groove(b) {
    const c = b.cut; if (!c) { b.cut = [b.x, b.y]; return; } const go = Math.hypot(b.x - c[0], b.y - c[1]); if (go < 0.3 + b.r * 0.7 || this.cuts >= this.most) return;
    b.cut = [b.x, b.y]; if (go > 3) return; this.cuts++; this.trail?.furrow(c[0], -c[1], b.x, -b.y, b.r * 0.95, clamp(0.12 + b.r * 0.6, 0, 0.5) * this.sticks(b.x, b.y), 0.16);
  }
  // It bursts on him.
  burst(b) { const i = this.list.indexOf(b); if (i >= 0) { this.on.burst?.(b, 8); this.list.splice(i, 1); } }
}
