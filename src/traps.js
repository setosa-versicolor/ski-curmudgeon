// The Rigmarole's contraptions: everything on the way down that somebody has gone to the trouble of building. (How they look: trapslook.js.)
//
// Each stands on a straight, and is worked out in the run's own terms: s metres down it, w metres to the skier's left. What's decided
// here is where everything is and who's run into it; what that does to them is race.js's business (on: rigging()). The snow they break
// up into is topple.js's blocks.
//
//   traps   [{ kind: 'snowmen', from, to (s), count: a crowd of them, to be gone through },
//            { kind: 'baubles', at: [s, …], arm: how long a rope, r: how big, swing: how far over they go (radians) },
//            { kind: 'sweeper', at, arms: how many, len, high: over the snow, speed (rad/s; less than 0: the other way): poles going round a post },
//            { kind: 'doors', at: where the three jumps' lips are, lanes: [w, w, w], gap: from lip to wall, high: a corridor, three jumps,
//              and a wall of snow beyond each. Two are ice underneath, which two being anyone's guess, and a new one every time },
//            { kind: 'jaws', at: [s, …], deep, high, period (s), lag: how much later each shuts than the one before }: blocks of ice that meet in the middle,
//            { kind: 'guns', at: [[s, side], …], push (m/s2), period: snow cannons, that blow him across },
//            { kind: 'giant', at, to, r, lead, speed: [at first, later] }: a snowman to be skied through, whose head comes off, and after him, as far as to]
const BEAT = 1 / 60, G = 16, HALF = 0.42, TALL = 1.75, DUCK = 0.65, BROAD = 7.6;   // (HALF: half how wide a skier is; BROAD: half the corridor)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (k) => (Math.random() * 2 - 1) * k, mod = (v, n) => ((v % n) + n) % n;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const up = (r) => !r.out && (r.chuck ? r.up : r.state === 'ski');
const lying = (r) => !r.out && r.x !== undefined && (r.chuck ? !r.up : r.state === 'down' || r.state === 'sit');
const tall = (r) => TALL - DUCK * (r.skis?.s.tuck ?? 0);

// Walls either side, closer and closer together: points, [s, how far out]. Whoever's between them stays there.
class Chute {
  constructor(T, pts, high) { Object.assign(this, { T, pts, high, from: pts[0][0], to: pts.at(-1)[0] }); }
  half(s) { const P = this.pts; let i = 1; while (i < P.length - 1 && s > P[i][0]) i++; const [a, u] = P[i - 1], [b, v] = P[i]; return u + (v - u) * clamp((s - a) / (b - a), 0, 1); }
  keep(r) {
    if (r.s < this.from || r.s > this.to || Math.abs(r.w) > this.half(r.s) + 2.5) return;
    const over = Math.abs(r.w) + HALF - this.half(r.s); if (over <= 0) return;
    const side = Math.sign(r.w), into = this.T.along(r).v * side; this.T.shove(r, 0, -side * over); if (into > 1) this.T.on.scrape?.(r, 0, -side, into);
  }
}

// ---------- a crowd of snowmen ----------
class Snowmen {
  constructor(T, c, rand) {
    this.T = T; this.from = c.from; this.to = c.to; this.list = [];
    for (let n = 0; n < c.count * 30 && this.list.length < c.count; n++) {
      const s = c.from + rand() * (c.to - c.from), w = (rand() * 2 - 1) * 6.2, big = 0.8 + rand() * 0.45; if (this.list.some((q) => Math.hypot(q.s - s, q.w - w) < 3)) continue;
      this.list.push({ s, w, big, turn: (rand() - 0.5) * 1.1, hat: this.list.length % 4, ...T.at(s, w) });
    }
  }
  reset() { for (const q of this.list) q.gone = false; this.changed = true; }
  update(dt, all) {
    for (const r of all) {
      if (!up(r) || r.s < this.from - 3 || r.s > this.to + 3) continue;
      for (const q of this.list) {
        if (q.gone || q.s < r.ps - 1.5 || q.s > r.s + 1.5 || r.z > q.z + 1.9 * q.big) continue;
        const k = clamp((q.s - r.ps) / (r.s - r.ps || 1), 0, 1), dw = r.pw + (r.w - r.pw) * k - q.w, ds = r.ps + (r.s - r.ps) * k - q.s; if (Math.hypot(ds, dw) > 0.55 * q.big + HALF) continue;
        const { u, v } = this.T.along(r), sp = Math.hypot(u, v); if (sp < 1.5) continue;
        q.gone = this.changed = true; r.flattened = (r.flattened ?? 0) + 1;
        for (const [h, size] of [[0.4, 0.46], [1.05, 0.36], [1.6, 0.27]]) this.T.chunk(q.s + 0.3, q.w + rnd(0.2), q.z + h * q.big, size * q.big, u * (0.75 + rnd(0.2)), v * 0.6 + rnd(3) - Math.sign(dw) * 1.5, 1.5 + h * 2 + rnd(1));
        this.T.on.snowman?.(q, r, sp);
      }
    }
  }
}

// ---------- baubles ----------
// Each a weight on a rope. It swings as one does, and something (a Hoo with too much time) keeps it going.
class Baubles {
  constructor(T, c) {
    Object.assign(this, { T, c, arm: c.arm ?? 9, r: c.r ?? 1.6, swing: c.swing ?? 0.95 }); this.from = c.at[0] - 2; this.to = c.at.at(-1) + 2; this.pivot = this.arm + this.r + 0.4;
    this.list = c.at.map((s, i) => ({ s, i, ...T.at(s, 0) }));
  }
  reset() { for (const b of this.list) { const p = this.T.rand() * 6.283; b.a = this.swing * Math.sin(p); b.v = this.swing * Math.sqrt(G / this.arm) * Math.cos(p); b.rung = 0; b.n = 0; b.beat = [b.a, b.v]; } }
  swung(a, v, h) { const most = (2 * G / this.arm) * (1 - Math.cos(this.swing)); v -= (G / this.arm) * Math.sin(a) * h; a += v * h; return [a, v * (1 + clamp((most - v * v - (2 * G / this.arm) * (1 - Math.cos(a))) / most, -1, 1) * 0.8 * h)]; }
  // (By the clock, not by how they've been knocked: the same on everyone's screen.)
  tick(b) { for (const n = Math.floor(this.T.t / BEAT); b.n < n; b.n++) b.beat = this.swung(...b.beat, BEAT); [b.a, b.v] = this.swung(...b.beat, Math.max(0, this.T.t - b.n * BEAT)); }
  place(b, a = b.a) { return { w: this.arm * Math.sin(a), z: b.z + this.pivot - this.arm * Math.cos(a) }; }
  // Where it'll be t seconds from now.
  then(b, t) { let { a, v } = b; const n = Math.max(1, Math.ceil(t / 0.08)), h = t / n; for (let i = 0; i < n; i++) { v -= (G / this.arm) * Math.sin(a) * h; a += v * h; } return this.arm * Math.sin(a); }
  update(dt, all) {
    const most = (2 * G / this.arm) * (1 - Math.cos(this.swing));
    for (const b of this.list) {
      if (this.T.clock) this.tick(b);
      else {
        const n = Math.ceil(dt / 0.02), h = dt / n; for (let i = 0; i < n; i++) { b.v -= (G / this.arm) * Math.sin(b.a) * h; b.a += b.v * h; }
        const has = b.v * b.v + (2 * G / this.arm) * (1 - Math.cos(b.a)); b.v *= 1 + clamp((most - has) / most, -1, 1) * 0.8 * dt;
      }
      b.rung = Math.max(0, b.rung - dt);
      const { w, z } = this.place(b), bv = b.v * this.arm * Math.cos(b.a);
      for (const r of all) {
        if (!up(r) || b.s < r.ps - this.r - 1 || b.s > r.s + this.r + 1) continue;
        const k = clamp((b.s - r.ps) / (r.s - r.ps || 1), 0, 1), ds = r.ps + (r.s - r.ps) * k - b.s, dw = r.pw + (r.w - r.pw) * k - w, dz = clamp(z, r.z, r.z + tall(r)) - z, d = Math.hypot(ds, dw, dz); if (d > this.r + HALF) continue;
        const flat = Math.hypot(ds, dw) || 1e-3, ns = ds / flat, nw = dw / flat, { u, v } = this.T.along(r), into = -(u * ns + (v - bv) * nw); this.T.shove(r, ns * (this.r + HALF - d), nw * (this.r + HALF - d)); if (into <= 0.5) continue;
        if (!this.T.clock) b.v -= (into * nw * 0.35) / this.arm; b.rung = 1.2; this.T.kick(r, ns * into * 1.15, nw * into * 1.15); this.T.on.bauble?.(b, r, into, w, z);
      }
    }
  }
  ahead(s, w, r, v) {
    const b = this.list.find((q) => q.s > s + 0.5); if (!b) return null; const there = this.then(b, Math.min(2.5, (b.s - s) / Math.max(6, v)));
    let to = 0, best = 1e9; for (const c of [w, -5.6, -3.4, 0, 3.4, 5.6]) { const cost = Math.abs(c - w) + Math.max(0, this.r + 1.5 - Math.abs(c - there)) * 9; if (cost < best) { best = cost; to = c; } } return { to, now: b.s - s };
  }
}

// ---------- poles going round a post ----------
class Sweeper {
  constructor(T, c) { Object.assign(this, { T, c, at: c.at, arms: c.arms ?? 3, len: c.len ?? 7.2, high: c.high ?? 0.6, speed: c.speed ?? 1.25 }); this.from = c.at - this.len; this.to = c.at + this.len; Object.assign(this, T.at(c.at, 0)); }
  reset() { this.a = this.from0 = this.T.rand() * 6.283; }
  // How far (radians) from the nearest arm the way (ds, dw) from the post is, with the arms at a: + the arm's yet to come to it.
  off(ds, dw, a) { const gap = 6.2832 / this.arms, q = mod(Math.atan2(dw, ds) - a, gap); return this.speed > 0 ? (q > gap / 2 ? q - gap : q) : q > gap / 2 ? gap - q : -q; }
  update(dt, all) {
    const was = this.a; this.a = this.T.clock ? this.from0 + this.speed * this.T.t : this.a + this.speed * dt;
    for (const r of all) {
      if (r.x === undefined || r.out) continue; const ds = r.s - this.at, dw = r.w, d = Math.hypot(ds, dw); if (d > this.len + 0.3 || d < 0.01) continue;
      const feet = r.z - this.T.L.terrainHeight(r.x, r.y), ns = ds / d, nw = dw / d, turn = Math.sign(this.speed), before = this.off(r.ps - this.at, r.pw, was) * Math.hypot(r.ps - this.at, r.pw), now = this.off(ds, dw, this.a) * d;
      if (d < 0.5 + HALF && feet < 1.9) { const { u, v } = this.T.along(r), into = -(u * ns + v * nw); this.T.shove(r, ns * (0.92 - d), nw * (0.92 - d)); if (up(r) && into > 1) this.T.on.post?.(this, r, ns, nw, into); continue; }
      const near = Math.abs(now) < 0.16 + HALF * 0.8 || (before * now < 0 && Math.abs(before) < 1.6 && Math.abs(now) < 1.6); if (!near) continue;
      if (lying(r)) { if (feet < 1) this.T.on.nudge?.(r, -nw * turn, ns * turn, 0.35); continue; }
      if (!up(r) || feet > this.high + 0.14 || r.swept > this.T.t) continue;
      if (this.T.fresh(r)) { r.swept = this.T.t + 1; this.T.kick(r, 4, 0); continue; }
      r.swept = this.T.t + 0.8; const sp = Math.abs(this.speed) * d; this.T.kick(r, -nw * turn * sp, ns * turn * sp); this.T.on.swept?.(this, r, sp);
    }
  }
  ahead(s, w, r, v) {
    const gap = this.at - s; if (gap < -this.len - 1) return null;
    if (gap < this.len + v * 0.4) for (const t of [0.14, 0.22, 0.3]) { const ds = s + v * t - this.at, d = Math.hypot(ds, w); if (d < this.len + 0.3 && Math.abs(this.off(ds, w, this.a + this.speed * t)) * d < 1) return { to: w, now: 0, jump: true }; }
    return { to: Math.abs(w) < 2.6 ? (w < 0 || (w === 0 && r.i % 2) ? -3.4 : 3.4) : clamp(w, -5.4, 5.4), now: Math.max(0, gap - this.len) };
  }
}

// ---------- three doors ----------
const COAT = 0.6, STANDS = 2.3, WAIT = 28;   // (how long cracked ice stands before it goes, s; and how long the Hoos will hang about for him to go first: long enough that he nearly always gets to choose)
class Doors {
  constructor(T, c) {
    Object.assign(this, { T, c, at: c.at, wall: c.at + (c.gap ?? 6), high: c.high ?? 7.5, wide: (2 * BROAD) / 3, line: c.at - 47 }); this.from = c.at - 78; this.to = this.wall + 2;
    this.chute = new Chute(T, [[this.from, 13.4], [c.at - 44, BROAD], [this.wall + 1.2, BROAD]], 6);
    this.fins = [-1, 1].map((k) => ({ w: (k * this.wide) / 2, from: c.at - 15, to: this.wall - 0.6, high: 2.7 }));
    this.list = c.lanes.map((_, i) => { const w = (i - 1) * this.wide; return { i, w, s: this.wall, ...T.at(this.wall, w) }; });
  }
  reset() { this.safe = Math.floor(this.T.rand() * 3); for (const d of this.list) Object.assign(d, { ice: d.i !== this.safe, state: 'up', t: 0, by: null }); this.queue = []; this.since = null; this.told = false; this.changed = true; }
  solid(d) { return d.state !== 'gone'; }
  update(dt, all, me) {
    if (!this.told && me.up && me.s > this.from - 12 && me.s < this.at) { this.told = true; this.T.on.choose?.(this); }
    for (const d of this.list) if (d.state === 'bare' && (d.t += dt) > STANDS) this.shatter(d);
    for (const r of all) {
      if (r.x === undefined || r.out || r.s < this.from - 2 || r.ps > this.to + 1) continue;
      if (up(r)) { this.chute.keep(r); for (const f of this.fins) this.fin(r, f); }
      const face = this.wall - 0.6 - HALF; if (r.s < face || r.ps > this.wall || Math.abs(r.w) > BROAD + 1) continue;
      const d = this.list[clamp(Math.floor(r.w / this.wide + 1.5), 0, 2)]; if (!this.solid(d) || r.z > d.z + this.high) continue;
      if (lying(r)) { this.T.on.hold?.(r, this.wall - 0.6, -1); continue; } if (!up(r)) continue;
      const { u } = this.T.along(r);
      if (d.ice) { this.T.shove(r, face - r.s, 0); this.smack(d, r, u); } else this.smash(d, r, u);
    }
  }
  // Between the lanes: a fin of snow, with a prow that turns him one way or the other.
  fin(r, f) {
    if (r.s < f.from - 0.6 || r.s > f.to || r.z > this.T.L.terrainHeight(r.x, r.y) + f.high) return; const half = 0.3 * smooth(f.from - 0.6, f.from + 3, r.s) + 0.05 + HALF, d = r.w - f.w; if (Math.abs(d) > half) return;
    const side = Math.sign(d || (r.i % 2 ? 1 : -1)), v = this.T.along(r).v * side; this.T.shove(r, 0, side * (half - Math.abs(d))); if (v < 0.5) this.T.on.scrape?.(r, 0, side, Math.max(1.01, -v));
  }
  // Pure snow: straight through it, and down it all comes.
  smash(d, r, u) {
    const T = this.T, h0 = r.z + 0.9 - d.z, w0 = r.w - d.w, cols = T.coarse ? 3 : 4, rows = T.coarse ? 5 : 7; d.state = 'gone'; d.by = r; this.changed = true; r.bold = T.t + 1.6;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const h = ((i + 0.5 + rnd(0.3)) / rows) * this.high, b = ((j + 0.5) / cols - 0.5) * this.wide + rnd(0.3), dh = h - h0, db = b - w0, far = Math.hypot(dh, db), k = Math.exp(-far / 2.1); if (far < 0.8) continue;
      // (The nearer to where he went through, the more of his speed it gets; the rest has only lost what held it up.)
      T.chunk(d.s + rnd(0.4), d.w + b, d.z + h, (T.coarse ? 0.58 : 0.46) + rnd(0.16), u * (0.12 + 0.75 * k) + rnd(1.6), (db / (far || 1)) * k * 7 + rnd(1.3), (dh > 0 ? 5 : 1.5) * k + rnd(1));
    }
    T.kick(r, -u * 0.08, 0); T.on.through?.(d, r, u, this);
  }
  // Ice: they stop; it doesn't. The snow drops off the front of it, so everyone can see what it was.
  smack(d, r, u) {
    if (d.state === 'up') {
      d.state = 'bare'; d.t = 0; d.by = r; d.hit = { w: r.w - d.w, h: clamp(r.z + 0.9 - d.z, 0.5, this.high - 1) }; this.changed = true;
      for (let i = 0, n = this.T.coarse ? 7 : 12; i < n; i++) this.T.chunk(d.s - COAT - 0.3, d.w + rnd(this.wide * 0.45), d.z + 0.6 + Math.random() * (this.high - 1), 0.3 + Math.random() * 0.2, -1.5 - Math.random() * 2, rnd(1.5), rnd(1));
      this.T.on.bare?.(d, r, u, this);
    }
    this.T.on.smack?.(d, r, u);
  }
  // Cracked right through, and going.
  shatter(d) {
    d.state = 'gone'; this.changed = true; const n = this.T.coarse ? 12 : 22;
    for (let i = 0; i < n; i++) this.T.shard(d.s + rnd(0.4), d.w + rnd(this.wide * 0.45), d.z + 0.5 + (i / n) * (this.high - 0.8), 0.3 + Math.random() * 0.4, 2 + Math.random() * 5, rnd(3), rnd(2));
    this.T.on.shatter?.(d, this);
  }
  // Nobody wants to be the first to find out. If he's on his way they stop short of it, either side, and let him; then they go by what became of him.
  ahead(s, w, r, v) {
    if (s > this.wall + 1) return null; const me = this.T.prey?.lead() ?? this.T.me, T = this.T.t;
    if (s < this.line + 1) {
      if (s > this.line - 60) this.since ??= T; const coming = !me.finished && !me.out && me.s < this.at - 20, first = this.list.every((d) => d.state === 'up');
      if (coming && first && (this.since === null || T - this.since < WAIT) && me.s < s + 25) { let n = this.queue.indexOf(r); if (n < 0 && s > this.line - 60) { n = this.queue.length; this.queue.push(r); } if (n >= 0) return { to: (n % 2 ? -1 : 1) * 5.6, now: 0, stop: this.line - Math.floor(n / 2) * 2.4 }; }
    }
    let d = this.list[r.door ??= Math.floor(Math.random() * 3)];
    if (s < this.at - 21) { const open = this.list.filter((q) => q.state === 'gone'), left = this.list.filter((q) => q.state === 'up'); if (d.state !== 'gone' && open.length) d = open.sort((a, b) => Math.abs(a.w - w) - Math.abs(b.w - w))[0]; else if (d.state === 'bare' && left.length) d = left[r.i % left.length]; r.door = d.i; }
    return { to: d.w, now: Math.max(0, this.at - 40 - s), exact: true };
  }
}

// ---------- jaws ----------
const OPEN = 6.7;
class Jaws {
  constructor(T, c) { Object.assign(this, { T, c, deep: c.deep ?? 2.4, high: c.high ?? 4.4, period: c.period ?? 3.4 }); this.from = c.at[0] - this.deep; this.to = c.at.at(-1) + this.deep; this.list = c.at.map((s, i) => ({ s, i, ...T.at(s, 0) })); }
  reset() { this.start = this.T.rand(); for (const j of this.list) { j.gap = OPEN; j.shut = false; } }
  // How far each block's face stands from the middle, t seconds from now. Open, a shudder, shut faster and faster, and slowly back.
  gap(j, t = 0) { const p = mod(this.start + (this.T.t + t) / this.period - j.i * (this.c.lag ?? 0.4), 1); return p < 0.44 ? OPEN - (p > 0.36 ? 0.09 * Math.sin(p * 400) : 0) : p < 0.62 ? OPEN * (1 - ((p - 0.44) / 0.18) ** 2.4) : p < 0.69 ? 0 : OPEN * smooth(0.69, 0.98, p); }
  update(dt, all) {
    for (const j of this.list) {
      const was = j.gap, g = j.gap = this.gap(j), front = j.s - this.deep / 2 - HALF, back = j.s + this.deep / 2 + HALF, v = (g - was) / dt; if (g < 0.02 && !j.shut) { j.shut = true; this.T.on.shut?.(j); } if (g > 1) j.shut = false;
      for (const r of all) {
        if (r.x === undefined || r.out || r.s < front || r.ps > back || Math.abs(r.w) < g - HALF || Math.abs(r.w) > 15 || r.z > j.z + this.high + 0.5) continue; const side = Math.sign(r.w || 1);
        if (lying(r)) { this.T.on.nudge?.(r, 1, 0, 0.8); continue; } if (!up(r)) continue; const { u } = this.T.along(r);
        if (r.ps <= front + 0.05) { this.T.shove(r, front - r.s, 0); this.T.on.jaw?.(j, r, u); }   // (into the front of one)
        else if (v < -2 && g < 3) { this.T.kick(r, 6, -side * 1.5); if (!this.T.fresh(r)) this.T.on.squeeze?.(j, r); }        // (caught between the two: he comes out like a pip)
        else this.T.shove(r, 0, -side * Math.min(0.5, Math.abs(r.w) - g + HALF));
      }
    }
  }
  ahead(s, w, r, v) {
    const j = this.list.find((q) => q.s + 1 > s); if (!j) return null; const far = j.s - s, g = Math.min(this.gap(j, far / Math.max(5, v)), this.gap(j, (far + 2) / Math.max(5, v)));
    return { to: clamp(w, -Math.max(0.3, g - 2.4), Math.max(0.3, g - 2.4)), now: far, slow: g < 2 && far < 26 && far > 2 };
  }
}

// ---------- snow cannons ----------
class Guns {
  constructor(T, c) { Object.assign(this, { T, c, push: c.push ?? 15, period: c.period ?? 2.3 }); this.from = c.at[0][0] - 4; this.to = c.at.at(-1)[0] + 4; this.list = c.at.map(([s, side], i) => ({ s, side, i, k: 0, ...T.at(s, side * 11.2) })); }
  reset() { for (const g of this.list) { g.p = this.T.rand(); g.k = 0; } }
  update(dt, all) {
    for (const g of this.list) {
      const p = mod(g.p + this.T.t / this.period, 1), was = g.k; g.k = smooth(0, 0.08, p) * (1 - smooth(0.6, 0.72, p)); if (g.k > 0.1 && was <= 0.1) this.T.on.gun?.(g);
      if (g.k > 0) for (const r of all) {
        if (r.x === undefined || r.out) continue; const k = g.k * (1 - smooth(2, 4.2, Math.abs(r.s - g.s))) * (1 - 0.45 * smooth(0, 18, Math.abs(r.w - g.side * 11))) * (1 - smooth(4, 7, r.z - g.z + 1)); if (k <= 0.01) continue;
        if (up(r)) { this.T.shove(r, 0, -g.side * k * 3.4 * dt); this.T.kick(r, 0, -g.side * k * this.push * dt); } else if (lying(r)) this.T.on.nudge?.(r, 0, -g.side, k * this.push * dt * 0.5);
      }
    }
  }
  ahead(s, w) { const g = this.list.find((q) => q.s > s); return g ? { to: clamp(g.side * 2.6, -4, 4), now: g.s - s + 4 } : null; }
}

// ---------- the giant ----------
// (HEAD: how high over the snow the middle of his head is. BELLY: half how wide the way through him is; LONG: half how far through.)
export const GIANT = { HEAD: 19.4, BELLY: 5.4, LONG: 7.4 };
const DROP = 24;   // (how his head falls: a good deal faster than anything ought to, or he'd be home before it landed)
class Giant {
  constructor(T, c) {
    Object.assign(this, { T, c, at: c.at, from: c.at - 36, to: c.to, r0: c.r ?? 3, lead: c.lead ?? 10, speed: c.speed ?? [17, 22.5], ...T.at(c.at, 0) });
    this.chute = new Chute(T, [[this.from, 13], [c.at - GIANT.LONG - 1, GIANT.BELLY], [c.at + GIANT.LONG, GIANT.BELLY]], 4.5);
  }
  reset() { this.head = { state: 'on', s: this.at, w: 0, z: this.z + GIANT.HEAD, r: this.r0, turn: 0, side: 0, t: 0, v: 0 }; this.roll = { on: false, near: 99, poured: 0, t: 0 }; this.changed = true; }
  update(dt, all, me) {
    const h = this.head, T = this.T, L = T.L; for (const r of all) if (up(r) && r.s > this.from && r.s < this.chute.to) this.chute.keep(r);
    if (h.state === 'gone') { if (this.roll.on && (this.roll.poured += dt * 3) > 7) this.roll.on = false; return; }
    // (With friends: it's whoever's first that brings it down; and it's after whoever's last of those just ahead of it.)
    const P = T.prey, lead = P?.lead() ?? me, last = h.state === 'on' ? lead : P?.rear(h.state === 'tip' || h.state === 'fall' ? lead.s - 45 : h.s) ?? me;
    if (h.state === 'on') { if (lead.up && lead.s > this.at - 28 && lead.s < this.to - 60) { h.state = 'tip'; h.t = 0; T.on.creak?.(this); } return; }
    h.t += dt; this.changed = true; let bound = 0;
    if (h.state === 'tip') {
      h.turn = 0.05 * Math.sin(h.t * 13) + Math.min(0.3, h.t * 0.16); h.side = 0.04 * Math.sin(h.t * 9 + 1); if (!lead.up || lead.s < this.at + GIANT.LONG + 1.5) return;
      // (Off it comes. It lands behind him, however fast he's going.)
      const u = Math.max(6, T.along(last).u); let time = 1.8, to = 0; h.up = 2.5;
      for (let i = 0; i < 5; i++) { to = clamp(last.s + u * time - 14, this.at + 13, this.at + 78); time = (h.up + Math.sqrt(h.up * h.up + 2 * DROP * Math.max(1, h.z - L.terrainHeight(...T.R.at(to, 0)) - h.r))) / DROP; }
      h.v = (to - h.s) / time; h.state = 'fall'; h.t = 0; T.on.off?.(this);
    }
    h.s += h.v * dt; h.turn += (h.v / h.r) * dt; const [x, y] = T.R.at(h.s, h.w), floor = L.terrainHeight(x, y) + h.r * 0.94;
    if (h.state === 'fall') { h.up -= DROP * dt; h.z += h.up * dt; if (h.z <= floor) { h.z = floor; h.state = 'roll'; h.hop = 4; h.v = Math.max(clamp(h.v, 9, this.speed[0]), last.up ? T.along(last).u * 0.92 : 0); T.on.landed?.(this, x, y); this.roll.on = true; } return; }
    // Rolling: it keeps up, picks up snow, and leans the way he goes, but not as quick on its feet as he is.
    const ahead = last.s - h.s - h.r; h.v += (this.speed[1] * (last.up && !last.finished ? clamp(1 + (ahead - this.lead) / 16, 0.92, 1.7) : 1) - h.v) * Math.min(1, dt * 2.6); h.r = Math.min(this.r0 * 1.28, h.r + h.v * dt * 0.0045);
    h.w = clamp(h.w + clamp((last.up ? last.w : 0) - h.w + 1.6 * Math.sin(h.t * 1.7), -1.5, 1.5) * 1.5 * dt, -4.6, 4.6);
    if (h.hop > 0 || h.air > 0) { h.air = Math.max(0, (h.air ?? 0) + h.hop * dt); h.hop -= G * dt; if (!h.air) { bound = -h.hop; h.hop = bound > 3 ? bound * 0.35 : 0; } } h.z = floor + (h.air ?? 0); if (bound > 2) T.on.bound?.(this, x, y, bound);
    this.roll.t += dt; this.roll.near = !P ? Math.abs(ahead) : me.s > h.s ? Math.max(0, me.s - h.s - h.r) : 99;
    for (const r of all) {
      if (r.x === undefined || r.out || r.z > h.z + h.r * 0.8) continue; const ds = r.s - h.s, dw = r.w - h.w; if (Math.hypot(ds, dw) > h.r * 0.93 + HALF) continue;
      if (up(r)) { T.kick(r, Math.max(0, h.v - T.along(r).u) * 0.7, Math.sign(dw) * 3); T.on.rolled?.(this, r); } else if (lying(r) && ds > -1) T.on.nudge?.(r, 0.5, Math.sign(dw || 1), 1.2);
    }
    T.on.rolling?.(this, x, y, dt); if (h.s > this.to) this.burst(x, y);
  }
  burst(x, y) {
    const h = this.head, n = this.T.coarse ? 22 : 40; h.state = 'gone'; this.changed = true;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, c = Math.random() * 1.6 - 0.6, q = Math.sqrt(Math.max(0, 1 - c * c)) * h.r * 0.8; this.T.chunk(h.s + q * Math.cos(a), h.w + q * Math.sin(a), h.z + c * h.r * 0.8, 0.4 + Math.random() * 0.45, h.v * 0.55 + Math.cos(a) * 5, Math.sin(a) * 7, 4 + c * 5 + rnd(2)); }
    this.T.on.burst?.(this, x, y);
  }
  ahead(s, w, r, v) {
    const h = this.head, rolling = h.state === 'roll' || h.state === 'fall'; if (s > this.at + GIANT.LONG) return rolling && s > h.s - 2 && s < h.s + 55 ? { to: s < h.s + 14 ? (w > h.w ? 1 : -1) * 5.8 : w, now: 3, dash: true } : null;
    return { to: clamp(w, -3.4, 3.4), now: Math.max(0, this.from - s), exact: true };
  }
}

const KINDS = { snowmen: Snowmen, baubles: Baubles, sweeper: Sweeper, doors: Doors, jaws: Jaws, guns: Guns, giant: Giant };

export class Traps {
  // rand: how they stand, the same every time. What they do, and which doors are ice, never is. blocks, ice: lumps of snow, and of ice (snow/clumps.js).
  constructor(L, rand, { blocks, ice, coarse = false }) {
    Object.assign(this, { L, R: L.run, blocks, ice, coarse, on: {}, t: 0, me: null, rand: Math.random, clock: null, prey: null });
    this.list = L.course.traps.map((c, i) => Object.assign(new KINDS[c.kind](this, c, rand), { kind: c.kind, i })); this.reset();
  }
  all(kind) { return this.list.filter((q) => q.kind === kind); }
  // rand, clock, prey: racing friends (guests.js), how it'll all go this time, the time since the off, and who it's meant for: the same for everyone.
  reset({ rand = Math.random, clock = null, prey = null } = {}) { Object.assign(this, { rand, clock, prey }); this.t = 0; this.ice.reset(); for (const q of this.list) { q.warned = false; q.reset(); } }
  at(s, w) { const [x, y] = this.R.at(s, w); return { x, y, z: this.L.terrainHeight(x, y) }; }

  // all: everyone racing (race.js), him among them (me). (ps, pw: where each was last time.)
  update(dt, all, me) {
    this.t = this.clock ? this.clock() : this.t + dt; this.me = me;
    for (const r of all) { if (up(r)) { if (!r.was) r.stood = this.t > 1 ? this.t : -9; } r.was = up(r); }
    for (const r of all) if (r.s !== undefined && !(Math.abs(r.s - r.ps) < 5)) { r.ps = r.s; r.pw = r.w; }
    for (const q of this.list) { if (!q.warned && me.up && me.s > q.from - 38 && me.s < q.from) { q.warned = true; this.on.near?.(q); } q.update(dt, all, me); }
    this.ice.update(dt); for (const r of all) { r.ps = r.s; r.pw = r.w; }
  }

  // Only just back on his skis: he's shoved on out of the way, not knocked down again.
  fresh(r) { return this.t - (r.stood ?? -9) < 1.8; }
  // Somewhere near s to put somebody back on their skis: past whatever's going round, or shutting, there.
  clear(s) { for (const q of this.list) { if (q.kind === 'sweeper' && Math.abs(s - q.at) < q.len + 2) return q.at + q.len + 2; if (q.kind === 'jaws') for (const j of q.list) if (s > j.s - 5 && s < j.s + 4) return j.s + 4; } return s; }

  // How fast somebody's going down the run (u), and to the left across it (v).
  along(r) { const h = this.R.headingAt(r.s), c = Math.cos(h), n = Math.sin(h); return { u: r.vx * c + r.vy * n, v: r.vy * c - r.vx * n }; }
  // From down the run and across it to course coordinates.
  way(s, ds, dw) { const h = this.R.headingAt(s), c = Math.cos(h), n = Math.sin(h); return [ds * c - dw * n, ds * n + dw * c]; }
  // Put somewhere else; and given a push (m/s).
  // (r.far: it's on somebody else's screen that that's decided.)
  shove(r, ds, dw) { if (r.far) return; r.s += ds; r.w += dw; this.on.shove?.(r, ...this.way(r.s, ds, dw)); }
  kick(r, du, dv) { if (r.far) return; const [x, y] = this.way(r.s, du, dv); r.vx += x; r.vy += y; this.on.kick?.(r, x, y); }
  lump(to, s, w, z, r, u, v, vz) { const [x, y] = this.R.at(s, w), [vx, vy] = this.way(s, u, v); return to.add({ x, y, z: Math.max(z, this.L.terrainHeight(x, y) + r * 0.8), r, vx, vy, vz }); }
  chunk(...a) { return this.lump(this.blocks, ...a); }
  shard(...a) { return this.lump(this.ice, ...a); }

  // For the Hoos: what's coming up within `far` metres of (s, w), and what to do about it, as topple.js has it; or besides,
  // stop: where to wait, slow: brake, exact: just there, not thereabouts.
  ahead(s, w, far, r, v) {
    let best = null; for (const q of this.list) { if (!q.ahead || q.to < s - 1 || q.from > s + far || (r.unseen?.has(q.i) && q.kind !== 'doors' && q.kind !== 'giant')) continue; const o = q.ahead(s, w, r, v); if (o && (!best || o.now < best.now)) best = o; }
    return best;
  }
}
