// Tumbledown's dangers: walls of snow cut either side of the run that come down across it, and dead trees that crack through
// at the foot and fall. (How they look: topplelook.js.)
//
// Each is a stiff thing standing on its foot, and falls the way one does: slowly at first, faster the farther over it is (the
// taller, the slower). A tree comes down on whatever's there, the bank or the floor, bounces, and lies: to be jumped, gone
// round its tip, or ducked under where the bank holds it up. A slab of snow breaks up where it hits, into blocks as heavy as
// they look, each thrown the way that bit of it was going; from there they bounce, roll and knock into each other (snow/clumps.js).
//
// What's decided here is only when each lets go: so long before somebody gets there that it lands about as they do.
//
//   falls   [{ kind: 'wall', from, to (s), side: 1 his left, -1 his right, high, thick, out: how far from the middle it stands,
//              when: how long before he's there it lands (s; less than 0: as he goes under it), order: 1 from the top down, -1 up,
//              first: true if it's whoever's in front it's meant for, not him },
//            { kind: 'tree', at, side, out, len, r (its radius), turn: degrees off square across, + downhill, lean, when, first },
//            { kind: 'canyon', from, to, high, thick, out: walls both sides, that go one after another from the top, close behind
//              him; speed: [at first, later] (m/s), lead: how far behind him they start (m) }]
import { Clumps } from './snow/clumps.js';

const G = 16, STEP = 0.14, WARN = 1.3, NUDGE = 0.25, SLAB = 3.4, WEAR = 2, STUMP = 0.55, TALL = 1.75, DUCK = 0.65;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (k) => (Math.random() * 2 - 1) * k;

export class Falls {
  // rand: how they stand, the same every time. When they go, and how they break, never is.
  constructor(L, rand, { many = 150, coarse = false } = {}) {
    this.L = L; this.coarse = coarse; this.on = {}; this.groups = []; this.slabs = []; this.trees = [];
    this.clumps = new Clumps({ floor: (x, y) => L.terrainHeight(x, y) + 0.05, things: (x, y) => L.obstaclesNear?.(x, y) ?? [], max: many, big: 2, tough: 11 });
    for (const c of L.course.falls ?? []) {
      const g = { c, kind: c.kind, slabs: [], trees: [], from: c.from ?? c.at, to: c.to ?? c.at, side: c.side ?? 0, i: this.groups.length }; this.groups.push(g);
      if (c.kind === 'tree') { this.tree(g, c, rand); continue; }
      for (const side of c.kind === 'canyon' ? [1, -1] : [c.side]) {
        const n = Math.max(1, Math.round((c.to - c.from) / SLAB)), wide = (c.to - c.from) / n;
        for (let i = 0; i < n; i++) {
          const s = c.from + (i + 0.5) * wide, f = this.frame(s, side, c.out), high = c.high * (0.84 + 0.3 * rand());
          const q = { ...f, g, s, i: this.slabs.length, n: i, side, high, thick: (c.thick ?? 1.2) * (0.85 + 0.3 * rand()), wide: wide * (1 + (0.05 * c.out) / 10), lean: 0.03 + 0.05 * rand(), turn: rand() };
          q.falls = fallTime(q.lean, NUDGE, high); g.slabs.push(q); this.slabs.push(q);
        }
      }
      g.falls = g.slabs.reduce((a, q) => a + q.falls, 0) / g.slabs.length;
    }
    this.reset();
  }
  // Where something stands: n points in over the run, t along it.
  frame(s, side, out, turn = 0) {
    const R = this.L.run, [x, y] = R.at(s, side * out), h = R.headingAt(s), a = h - side * (Math.PI / 2 - turn);
    return { x, y, z: this.L.terrainHeight(x, y), nx: Math.cos(a), ny: Math.sin(a), tx: Math.cos(h), ty: Math.sin(h) };
  }
  tree(g, c, rand) {
    const f = this.frame(c.at, c.side, c.out, ((c.turn ?? 0) * Math.PI) / 180), q = { ...f, g, s: c.at, side: c.side, i: this.trees.length, len: c.len, r: c.r ?? 0.48, lean: c.lean ?? 0.16, turn: rand() };
    q.z += STUMP; q.falls = fallTime(q.lean, NUDGE, q.len); g.falls = q.falls; g.trees.push(q); this.trees.push(q);
  }
  // rand: when they'll go. prey: who they're meant for (race.js's HIM: him; or, racing friends, guests.js's).
  reset(rand = Math.random, prey = null) {
    this.prey = prey;
    for (const g of this.groups) Object.assign(g, { state: 'up', warned: 0, when: (g.c.when ?? 0.2) + (rand() * 2 - 1) * 0.22, front: null, v: 0 });
    for (const q of this.slabs) Object.assign(q, { state: 'up', a: q.lean, w: 0, due: null, crack: 0, late: rand() });
    for (const q of this.trees) Object.assign(q, { state: 'up', a: q.lean, w: 0, due: null, crack: 0, bounced: 0 });
    this.clumps.reset(); this.changed = true; this.t = 0;
  }

  // all: everyone racing (race.js), him among them (me).
  update(dt, all, me) {
    this.t += dt;
    for (const g of this.groups) if (g.kind === 'canyon' ? g.state !== 'done' : g.state === 'up') this.watch(g, dt, all, me);
    for (const q of this.slabs) this.slab(q, dt, all);
    for (const q of this.trees) this.trunk(q, dt, all);
    this.clumps.update(dt); this.bowl(all);
    // (Cut snow doesn't last, rolling: it wears away, and crumbles. Lying, it stays, for whoever's next.)
    const B = this.clumps.list; for (let i = B.length - 1; i >= 0; i--) { const b = B[i]; if (!b.rest && b.t > WEAR) b.r *= Math.exp(-0.3 * dt); if (b.r < 0.24 || b.t > WEAR * 4) { this.on.crumble?.(b); B.splice(i, 1); } }
  }

  // Is it time?
  watch(g, dt, all, me) {
    if (g.kind === 'canyon') return this.chase(g, dt, me);
    let soon = Infinity;
    for (const r of g.c.first ? all : [this.prey?.mark(g) ?? me]) { if (r.s === undefined || r.finished || r.out || !(r.chuck ? r.up : r.state === 'ski')) continue; const gap = g.from - r.s; if (gap > -2) soon = Math.min(soon, gap / Math.max(9, Math.hypot(r.vx, r.vy))); }
    const left = soon - g.falls - g.when; if (left > WARN) return;
    if (!g.warned) { g.warned = 1; this.on.warn?.(g); }
    for (const q of [...g.slabs, ...g.trees]) { q.crack = Math.max(q.crack, clamp(1 - left / WARN, 0, 1) * 0.6); q.a = q.lean + 0.006 * Math.sin(this.t * 31 + q.i); this.changed = true; }
    if (left <= 0) this.loose(g);
  }
  // There it goes.
  loose(g) {
    if (g.state !== 'up') return; g.state = 'going'; this.on.go?.(g); const n = g.slabs.length;
    for (const q of g.trees) q.due = 0; g.slabs.forEach((q, i) => { q.due = ((g.c.order ?? 1) > 0 ? i : n - 1 - i) * STEP + q.late * 0.06; });
  }
  // The walls going one after another, from the top, a wave of it behind him. (front: where it has got to; each lets go so as to land as it gets there.)
  chase(g, dt, him) {
    const { from, to, speed, lead } = g.c, P = this.prey, me = g.state === 'up' ? P?.lead() ?? him : P?.rear(g.front) ?? him;
    if (g.state === 'up') { if (!me.up || me.s < from - 2 || me.s > to) return; g.state = 'going'; g.front = (P?.rear(me.s - 40) ?? me).s - lead; g.v = speed[0]; this.on.go?.(g); }
    // (It keeps up with him, near enough to be heard, but if he dawdles it has him.)
    const ahead = me.s - g.front; g.v += (speed[1] - g.v) * Math.min(1, dt * 0.6); g.front += g.v * (me.up ? clamp(1 + (ahead - lead) / 14, 1, 1.8) : 1) * dt;
    for (const q of g.slabs) if (q.due === null && q.state === 'up') { const left = (q.s - g.front - (q.turn > 0.87 ? 24 : 0)) / g.v - q.falls;   // (a few can't wait)
      if (left < WARN) { q.crack = Math.max(q.crack, 0.6 * (1 - left / WARN)); this.changed = true; } if (left <= 0) q.due = q.late * 0.08; }
    if (g.front > to + 10) g.state = 'done';
  }

  slab(q, dt, all) {
    if (q.state === 'gone') return;
    if (q.due !== null && q.state === 'up' && (q.due -= dt) <= 0) { q.state = 'fall'; q.w = NUDGE; q.crack = 1; this.on.crack?.(q); }
    if (q.state === 'fall') {
      this.changed = true; q.w += 1.5 * (G / q.high) * Math.sin(q.a) * dt; q.a += q.w * dt; const S = Math.sin(q.a), C = Math.cos(q.a);
      if (q.a > 1.9 || [0.5, 0.75, 1].some((k) => { const r = q.high * k; return q.z + r * C - q.thick * 0.35 * S < this.L.terrainHeight(q.x + q.nx * r * S, q.y + q.ny * r * S) + 0.1; })) { this.under(q, all); this.shatter(q); return; }
    }
    this.under(q, all);
  }
  // Who's under it, or running into it?
  under(q, all) {
    const S = Math.sin(q.a), C = Math.cos(q.a), half = q.thick / 2;
    for (const r of all) {
      if (r.out || r.x === undefined) continue; const dx = r.x - q.x, dy = r.y - q.y; if (Math.abs(dx) > 14 || Math.abs(dy) > 14) continue;
      const b = dx * q.tx + dy * q.ty; if (Math.abs(b) > q.wide / 2 + 0.25) continue; const a = dx * q.nx + dy * q.ny;
      if (q.a < 0.3) {   // (still more or less upright: a wall, to run into)
        const mid = Math.tan(q.a) * Math.max(0, r.z - q.z), d = a - mid; if (Math.abs(d) > half + 0.45 || r.z > q.z + q.high) continue;
        const v = r.vx * q.nx + r.vy * q.ny; if (v * d < 0) this.on.hit?.(r, 'wall', q, Math.abs(v)); const out = Math.sign(d || 1) * (half + 0.46) - d; this.on.push?.(r, q.nx * out, q.ny * out, q.nx * Math.sign(d || 1), q.ny * Math.sign(d || 1)); continue;
      }
      if (a < -half || a > q.high * S + half * C) continue; const low = q.z + (a * C - half) / S;   // (its underside, over him)
      if (r.z + tall(r) > low && r.z < low + q.thick / S) this.on.hit?.(r, 'slab', q, q.w * a);
    }
  }
  shatter(q) {
    q.state = 'gone'; this.changed = true; const S = Math.sin(q.a), C = Math.cos(q.a), L = this.L, big = this.coarse ? 1.95 : 1.75, up = Math.max(2, Math.round(q.high / big)), n = this.coarse ? 1 : 2; let hardest = 0;
    for (let i = 0; i < up; i++) for (let j = 0; j < n; j++) {
      const r = ((i + 0.5 + rnd(0.25)) / up) * q.high, b = ((j + 0.5) / n - 0.5) * q.wide + rnd(0.4), v = q.w * r, x = q.x + q.nx * r * S + q.tx * b, y = q.y + q.ny * r * S + q.ty * b, size = big * (0.28 + 0.24 * Math.random()); hardest = Math.max(hardest, v);
      // (Going the way that bit of it was, less what the snow took; and squeezed out sideways, down the hill more than up it.)
      this.clumps.add({ x, y, z: Math.max(q.z + r * C, L.terrainHeight(x, y) + size * 0.8), r: size, vx: q.nx * v * (C * 0.6 + 0.12) + q.tx * (2.5 + rnd(3)), vy: q.ny * v * (C * 0.6 + 0.12) + q.ty * (2.5 + rnd(3)), vz: 0.6 + Math.random() * v * 0.22 });
    }
    for (const k of [0.35, 0.75]) { const x = q.x + q.nx * q.high * S * k, y = q.y + q.ny * q.high * S * k; this.on.smash?.(q, x, y, L.terrainHeight(x, y), hardest); }
  }

  trunk(q, dt, all) {
    if (q.state === 'gone') return;
    if (q.due !== null && q.state === 'up' && (q.due -= dt) <= 0) { q.state = 'fall'; q.w = NUDGE; q.crack = 1; this.on.crack?.(q); }
    if (q.state === 'fall') {
      this.changed = true; q.w += 1.5 * (G / q.len) * Math.sin(q.a) * dt; const was = q.a; q.a += q.w * dt;
      let hit = 0; const S = Math.sin(q.a), C = Math.cos(q.a);
      for (let i = 2; i <= 8; i++) { const r = (q.len * i) / 8; if (q.z + r * C - q.r * 0.8 < this.L.terrainHeight(q.x + q.nx * r * S, q.y + q.ny * r * S) + 0.08) hit = r; }
      if (hit) {
        const sp = q.w * hit; q.a = was; if (!q.bounced++) this.on.land?.(q, q.x + q.nx * hit * S, q.y + q.ny * hit * S, sp);
        q.w = sp > 1.6 && q.bounced < 5 ? -0.24 * q.w : 0; if (!q.w) q.state = 'down';
      }
    }
    // Who's in its way, or it in theirs? (Along the way they've come this frame: at speed that's farther than it's thick.)
    const S = Math.sin(q.a), C = Math.cos(q.a), long = q.len * S, px = -q.ny, py = q.nx;
    for (const r of all) {
      if (r.out || r.x === undefined) continue; const dx = r.x - q.x, dy = r.y - q.y; if (Math.hypot(dx, dy) > q.len + 3) continue;
      const n = Math.min(4, 1 + Math.floor((Math.hypot(r.vx, r.vy) * dt) / 0.3)), reach = q.r + 0.32;
      for (let i = 0; i < n; i++) {
        const t = (-dt * i) / n, ex = dx + r.vx * t, ey = dy + r.vy * t, a = ex * q.nx + ey * q.ny, b = ex * px + ey * py; if (Math.abs(b) > reach || a < -reach || a > long + 0.2) continue;
        const mid = q.z + (S > 0.05 ? (Math.max(0, a) * C) / S : 0), z = r.z - (r.vz ?? 0) * -t; if (q.a > 0.3 && (z > mid + q.r * 0.5 || z + tall(r) < mid - q.r)) continue;
        const v = r.vx * px + r.vy * py, side = Math.sign(b || -v || 1), fast = q.state === 'fall' && q.w * a > 4; if (q.a > 0.3 && !fast && Math.abs(v) < 5) break;   // (slowly, he clambers over it)
        if (v * side < 0 || fast) this.on.hit?.(r, q.a > 0.3 ? 'trunk' : 'tree', q, fast ? 99 : Math.abs(v));
        // (It was rotten: whoever runs into it goes through it, and it's no trouble to the next.)
        if (q.state === 'down') { q.state = 'gone'; this.changed = true; this.on.split?.(q, r.x, r.y, r.z); break; }
        this.on.push?.(r, px * side * (reach + 0.02 - Math.abs(b)), py * side * (reach + 0.02 - Math.abs(b)), px * side, py * side); break;
      }
    }
  }

  // The blocks: a big one bowls whoever it meets over; a small one he smashes through, and it slows him.
  bowl(all) {
    const list = this.clumps.list;
    for (let i = list.length - 1; i >= 0; i--) { const b = list[i]; if (b.r < 0.3) continue;
      for (const r of all) {
        if (r.out || r.x === undefined || Math.abs(b.x - r.x) > b.r + 0.5 || Math.hypot(b.x - r.x, b.y - r.y) > b.r + 0.4 || Math.abs(b.z - (r.z + 0.7)) > b.r + 0.7) continue;
        if (this.on.block?.(r, b, Math.hypot(b.vx - r.vx, b.vy - r.vy, b.vz - (r.vz ?? 0)))) { list.splice(i, 1); break; }
      }
    }
  }

  // For the Hoos: what's coming up within `far` metres of (s, w), and what to do about it. null, or { to: which way out
  // across the run to be, now: how far off (m), jump: true if it's to be jumped, dash: flat out }.
  ahead(s, w, far, blind = null) {
    const F = this.L.run.track?.floor ?? 7; let best = null; const say = (o) => { if (!best || o.now < best.now) best = o; };
    for (const g of this.groups) {
      if (g.to < s - 1 || g.from > s + far || blind?.has(g.i)) continue; const now = Math.max(0, g.from - s);
      if (g.kind === 'canyon') { if (g.state !== 'done') say({ to: clamp(w, -1.2, 1.2), now: now + 6, dash: true }); }
      else if (g.kind === 'wall') { if ((g.state === 'going' || g.warned) && g.slabs.some((q) => q.state !== 'gone')) say({ to: -g.side * F * 0.62, now }); }
      else if ((g.state === 'going' || g.warned) && g.trees[0].state !== 'gone') { const q = g.trees[0], a = Math.max(q.a, 1.2), tip = this.L.run.frame(q.x + q.nx * q.len * Math.sin(a), q.y + q.ny * q.len * Math.sin(a)), room = F + 1.5 + q.side * tip.w; say(room > 2.6 && Math.abs(tip.w - w) < far * 0.5 ? { to: tip.w - q.side * 1.5, now } : { to: w, now: Math.max(0, tip.s + ((w - tip.w) / ((q.side * q.g.c.out - tip.w) || 1)) * (q.s - tip.s) - s), jump: true }); }
    }
    for (const b of this.clumps.list) if (b.r > 0.6) { const f = this.L.run.frame(b.x, b.y), now = f.s - s; if (now > 1 && now < far * 0.7 && Math.abs(f.w - w) < b.r + 0.8) say({ to: f.w + (f.w > w ? -1 : 1) * (b.r + 1.1), now }); }
    return best;
  }
}
const tall = (r) => (r.chuck ? !r.up : r.state !== 'ski') ? 0.8 : TALL - DUCK * (r.skis.s.tuck ?? 0);
// How long something `long` metres tall takes to fall flat, from leaning by a, pushed at w.
export function fallTime(a, w, long) { let t = 0; for (; a < 1.45 && t < 9; t += 1 / 120) { w += (1.5 * (G / long) * Math.sin(a)) / 120; a += w / 120; } return t; }
