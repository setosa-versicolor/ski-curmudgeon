// Snow built out over nothing: lips the wind has left hanging from the edge of a ridge or the rim of a wall, and bridges
// across crevasses. Each is a row of slabs, held up only where it joins on, and breaks the way such snow does.
//
// What a slab must bear, at its root: its own weight, out on the end of its own length; his, if he's on it (more, the farther
// out, and the harder he lands); and, when the slab next to it has just gone, its share of that one's. Set against how strong
// it is, no two the same, that's how fast it creeps (load ** CREEP: hardly at all, till it's close to all it can take). As
// it creeps it sags, and groans; then it cracks through, and the crack runs on along the row, or stops at a stronger slab.
// A hard landing, or him tearing past underneath, shakes the ones hanging near.
//
// Broken off, a slab swings down on its root, comes away, and falls. Where it hits it smashes into pieces, that bounce, roll,
// knock into each other, and break up smaller (clumps.js); what's crumbled runs down round them and heaps up (slide.js).
//
//   lips     { from, to (s), side: 1 his left, -1 his right, on: 'edge' (of a ridge, hanging outward) or 'rim' (of a wall,
//            hanging in over him), out: how far, thick, near: how much of its strength it's bearing already (0 to 1) }
//   bridges  { gap: which crevasse (0, 1, ...), across, half, thick, near }
import { Clumps } from './clumps.js';

const SLUFF = 0.8;   // (m3 of loose snow, for each of the slab: it's packed, and broken up it takes more room)
const LONG = 1.6, RHO = 350, G = 20, FALL = 16, CREEP = 18, RATE = 0.55, WEIGHT = 1900;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export class Lips {
  // rand: always the same lips on the same course; how each breaks is up to what he does.
  constructor(L, slide, rand) {
    Object.assign(this, { L, slide }); const V = L.ravine, R = L.run; this.slabs = []; this.rows = []; this.shakes = []; this.on = {};
    this.clumps = new Clumps({ floor: (x, y) => this.floor(x, y), things: (x, y) => L.obstaclesNear?.(x, y) ?? [], push: (b, dt) => this.carry(b, dt), max: 170, big: 2.2 }); this.fallen = 0;
    const skin = (x, y) => L.terrainHeight(x, y) + L.snowDepthAt(x, y);
    for (const c of V.lips ?? []) {
      const n = Math.round((c.to - c.from) / LONG), row = { kind: c.on, slabs: [], groaned: 0, conf: c }, line = [];
      for (let i = 0; i <= n; i++) {
        // Where it joins on: the edge of the ridge, or the top of the wall.
        const s = c.from + ((c.to - c.from) * i) / n, mid = R.centre(s), half = V.half(s); let w = c.on === 'edge' ? half * 0.6 : half + 4;
        const z0 = L.terrainHeight(...R.at(s, mid));
        for (; w < V.band.side - 2; w += 0.25) { const [x, y] = R.at(s, mid + c.side * w), z = L.terrainHeight(x, y); if (c.on === 'edge' ? z < z0 - 0.3 : z > L.landHeight(x, y) - 0.9) break; }
        line.push(w);
      }
      const even = line.map((_, i) => { let a = 0, m = 0; for (let j = -3; j <= 3; j++) if (line[i + j] !== undefined) { a += line[i + j]; m++; } return a / m; });
      const edge = even.map((w, i) => { const s = c.from + ((c.to - c.from) * i) / n, W = R.centre(s) + c.side * w, [x, y] = R.at(s, W), [ix, iy] = R.at(s, W - c.side * (c.on === 'edge' ? 1.2 : -1.2)), k = Math.min(1, Math.min(i, n - i) / 4), o = c.out * (0.35 + 0.65 * k) * (0.82 + 0.3 * Math.sin(i * 0.7 + c.from) * Math.sin(i * 0.31)); return { s, x, y, z: skin(ix, iy), o }; });
      for (let i = 0; i < n; i++) {
        const a = edge[i], b = edge[i + 1], h = R.headingAt(a.s), way = c.on === 'edge' ? c.side : -c.side;
        this.slab(row, { a, b, dx: -Math.sin(h) * way, dy: Math.cos(h) * way, out: (a.o + b.o) / 2, thick: c.thick * (0.85 + 0.3 * rand()), near: clamp((c.near ?? 0.8) + (rand() - 0.5) * 0.16, 0.3, 0.97), wide: Math.hypot(b.x - a.x, b.y - a.y) });
      }
      this.rows.push(row);
    }
    for (const c of V.bridges ?? []) {
      const g = V.gaps[c.gap], n = Math.round((g.wide + 3) / 1.8), row = { kind: 'bridge', slabs: [], groaned: 0, conf: c }, pts = [];
      for (let i = 0; i <= n; i++) { const s = g.at - 1.5 + ((g.wide + 3) * i) / n, w = R.centre(g.at) + c.across, [x, y] = R.at(s, w); pts.push({ s, x, y, z: 0, o: c.half * 2 }); }
      const z0 = skin(pts[0].x, pts[0].y) + 0.02, z1 = skin(pts[n].x, pts[n].y) + 0.05; pts.forEach((p, i) => { const u = i / n; p.z = z0 + (z1 - z0) * u - 0.5 * Math.sin(Math.PI * u); });
      const h = R.headingAt(g.at);
      for (let i = 0; i < n; i++) this.slab(row, { a: pts[i], b: pts[i + 1], dx: -Math.sin(h), dy: Math.cos(h), out: c.half * 2, back: c.half, thick: c.thick, near: c.near ?? 0.82, wide: Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y), span: g.wide });
      this.rows.push(row);
    }
    this.cells = new Map(); this.slabs.forEach((q) => { for (const u of [-0.5, 0, 0.5, 1]) { const e = (q.back ? -q.back : 0) + u * q.out, k = `${Math.floor((q.x + q.dx * e) / 4)},${Math.floor((q.y + q.dy * e) / 4)}`; const l = this.cells.get(k) ?? this.cells.set(k, new Set()).get(k); l.add(q); } });
    this.reset();
  }
  slab(row, q) { Object.assign(q, { row, i: this.slabs.length, n: row.slabs.length, x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2, z: (q.a.z + q.b.z) / 2, back: q.back ?? 0 }); q.volume = q.wide * q.out * q.thick * (row.kind === 'bridge' ? 0.85 : 0.6); row.slabs.push(q); this.slabs.push(q); }
  reset() { for (const q of this.slabs) Object.assign(q, { state: 'up', crept: 0, load: q.near, lean: 0, spin: 0, t: 0, due: null, p: null, sag: 0 }); for (const r of this.rows) { r.groaned = 0; r.went = 0; } this.clumps.reset(); this.shakes = []; this.changed = true; this.broke = this.fallen = 0; }

  // How high a slab's top is, `a` metres out from where it joins on: near level, curling over at its end.
  static rise(q, a) { return q.row.kind === 'bridge' ? 0 : 0.05 + 0.05 * a - 0.35 * smooth(q.out * 0.7, q.out, a) ; }
  // The slab under (x, y) that's still up (rideable: only those he could be on), and its top there.
  under(x, y, z = Infinity) {
    const l = this.cells.get(`${Math.floor(x / 4)},${Math.floor(y / 4)}`); if (!l) return null;
    for (const q of l) {
      if (q.state !== 'up') continue;
      const ox = x - q.x, oy = y - q.y, a = ox * q.dx + oy * q.dy, tx = (q.b.x - q.a.x) / q.wide, ty = (q.b.y - q.a.y) / q.wide, b = (ox - q.dx * a) * tx + (oy - q.dy * a) * ty;
      if (a < -q.back - (q.back ? 0 : 0.6) || a > q.out - q.back || Math.abs(b) > q.wide / 2 + 0.05) continue;
      const u = clamp(b / q.wide + 0.5, 0, 1), top = q.a.z + (q.b.z - q.a.z) * u + Lips.rise(q, Math.max(0, a)) - q.sag * Math.max(0, a); if (top > z) continue;
      return { q, top, a };
    }
    return null;
  }
  // Something shakes the ground here: how hard (1: a landing off a cliff).
  shake(x, y, z, k) { this.shakes.push({ x, y, z, k, t: 0 }); }

  // me: { x, y, z, v (m/s), on: skiing on the snow }. others: the same, whoever's up there with him: it bears their weight too.
  update(dt, me, others = []) {
    for (const k of this.shakes) k.t += dt; this.shakes = this.shakes.filter((k) => k.t < 0.7);
    const on = me.on ? this.under(me.x, me.y, me.z + 0.6) : null; this.riding = on && Math.abs(me.z - on.top) < 0.6 ? on.q : null;
    const up = this.riding ? [{ q: on.q, a: on.a, g: me.g ?? 1 }] : [];
    for (const o of others) { const u = o.on ? this.under(o.x, o.y, o.z + 1) : null; if (u && Math.abs(o.z - u.top) < 1) up.push({ q: u.q, a: u.a, g: 1 }); }
    for (const q of this.slabs) {
      if (q.state === 'up') {
        const d = Math.hypot(q.x - me.x, q.y - me.y); let by = me, near = me.on ? d : Infinity; for (const o of others) { const e = Math.hypot(q.x - o.x, q.y - o.y); if (o.on && e < near) { near = e; by = o; } } if (Math.min(d, near) > 140 && q.due === null && !q.crept && ![-1, 1].some((e) => { const o = q.row.slabs[q.n + e]; return o && o.state !== 'up'; })) continue;
        // What it bears, against what it can.
        let load = q.near; const own = q.span ? RHO * G * q.span ** 2 / (2 * q.thick) : 2 * RHO * G * q.out ** 2 / q.thick;   // (Pa: a beam held at both ends, or at one)
        const his = (arm, g) => (6 * WEIGHT * g * arm) / (q.wide * q.thick ** 2) / own * q.near;
        for (const u of up) if (u.q.row === q.row) { const far = Math.abs(u.q.n - q.n); if (q.span) load += his(q.span / 8, u.g) * 11; else if (far < 3) load += his(Math.max(0.5, u.a), u.g) * [3.2, 1.6, 0.6][far]; }   // (all on two thin skis, that cut into it: worth several times what it would be spread out)
        for (const e of [-1, 1]) { const o = q.row.slabs[q.n + e]; if (o && o.state !== 'up') load *= 1 + 0.12 + 0.36 * Math.exp(-o.t * 1.6); }
        for (const k of this.shakes) load += 0.34 * k.k / (1 + (Math.hypot(q.x - k.x, q.y - k.y) / 34) ** 2);
        // (Him tearing along underneath: the echo of it runs on ahead of him, so it's down by the time he gets there.)
        if (q.row.kind === 'rim' && by.on) load += 0.24 * clamp(by.v / 20, 0, 1.2) * smooth(118, 72, near);
        else if (q.row.kind === 'edge' && by.on) load += 0.1 * clamp(by.v / 20, 0, 1.3) * smooth(32, 12, near);
        // (Left alone, it stands, as it has all winter.)
        q.load = load; if (load > q.near + 0.01) q.crept += Math.min(12, RATE * load ** CREEP) * dt;
        const sag = 0.1 * Math.min(1, q.crept) ** 1.5; if (Math.abs(sag - q.sag) > 0.002) { q.sag = sag; this.changed = true; }
        if (q.crept > 0.22 && !q.row.groaned) { q.row.groaned = 1; this.on.groan?.(q, d); }
        if (q.due !== null && (q.due -= dt) <= 0) q.crept = 1;
        if (q.crept >= 1) this.snap(q, d);
      } else if (q.state === 'falling') {
        q.t += dt; this.changed = true;
        if (!q.p) {   // Swinging down on what's left of its root.
          q.spin += (1.5 * FALL * Math.cos(q.lean) / Math.max(1.5, q.out)) * dt; q.lean += q.spin * dt;
          if (q.lean > 0.38 || q.span) { const r = q.out / 2 - q.back; q.p = { x: q.x + q.dx * r * Math.cos(q.lean), y: q.y + q.dy * r * Math.cos(q.lean), z: q.z - r * Math.sin(q.lean) - q.thick * 0.3 }; q.v = { x: q.dx * (0.8 - r * q.spin * Math.sin(q.lean)), y: q.dy * (0.8 - r * q.spin * Math.sin(q.lean)), z: -r * q.spin * Math.cos(q.lean) }; if (q.span) q.spin = (q.n % 2 ? 1 : -1) * (0.4 + 0.2 * (q.n % 3)); }
        } else {
          q.v.z -= FALL * dt; q.p.x += q.v.x * dt; q.p.y += q.v.y * dt; q.p.z += q.v.z * dt; q.lean += q.spin * dt;
          if (q.p.z < this.floor(q.p.x, q.p.y) + q.thick * 0.35) this.smash(q);
        }
      } else q.t += dt;
    }
    this.roll(dt, me);
  }
  floor(x, y) { return this.L.terrainHeight(x, y) + this.L.snowDepthAt(x, y) * 0.5 + Math.max(0, this.slide.at(x, y).up); }
  snap(q, d) {
    q.state = 'falling'; q.t = 0; this.changed = true; this.broke++; if (!q.row.went++) this.on.crack?.(q, d);
    // (A bridge broken anywhere is held up at neither end: the rest of it follows, from there outward.)
    if (q.span) for (const o of q.row.slabs) if (o.state === 'up' && o.due === null) o.due = 0.05 * Math.abs(o.n - q.n);
  }
  smash(q) {
    q.state = 'gone'; const { x, y, z } = q.p, L = this.L, sp = Math.hypot(q.v.x, q.v.y, q.v.z), e = 1.5;
    // What its fall leaves it with, along the slope there.
    const gx = (L.terrainHeight(x + e, y) - L.terrainHeight(x - e, y)) / (2 * e), gy = (L.terrainHeight(x, y + e) - L.terrainHeight(x, y - e)) / (2 * e), n = Math.sqrt(1 + gx * gx + gy * gy), into = (q.v.z - gx * q.v.x - gy * q.v.y) / n;
    const vx = q.v.x + (gx / n) * into, vy = q.v.y + (gy / n) * into; this.fallen += q.volume; this.slide.pour(x, y, q.volume * SLUFF, vx * 0.8, vy * 0.8, 1 + Math.sqrt(q.wide * q.out) * 0.6);
    // The pieces: as big as its thickness lets them be, till most of it's used up.
    const R = Math.random; let left = q.volume * 0.62;
    for (let i = 0; i < 6 && left > 0.04; i++) { const r = Math.min(Math.cbrt(left * 0.24), q.thick * (0.15 + 0.2 * R())); left -= 4.19 * r ** 3; this.block(x + (R() - 0.5) * q.out, y + (R() - 0.5) * 2.4, z + R() * 1.5, vx * (0.7 + 0.5 * R()) + (R() - 0.5) * 6, vy * (0.7 + 0.5 * R()) + (R() - 0.5) * 6, 1.5 + R() * 4, r, q.row.kind); }
    this.on.smash?.(q, x, y, z, sp);
  }
  block(x, y, z, vx, vy, vz, r, kind) { this.clumps.add({ x, y, z, vx, vy, vz, r, kind, grow: 0.004 }); }
  get blocks() { return this.clumps.list; }
  // The blocks roll by themselves (clumps.js). Snow running round one takes it along, and sets one that's lying off again.
  roll(dt, me) {
    this.me = me; const F = this.L.run.frame(me.x, me.y); this.meS = F.s;
    this.clumps.update(dt);
    for (let i = this.blocks.length - 1; i >= 0; i--) { const b = this.blocks[i];
      if (b.t > 30 || !Number.isFinite(b.z)) { this.blocks.splice(i, 1); continue; }
      // Into him?
      if (b.r > 0.36 && !b.hit && !b.rest) { const dz = b.z - (me.z + 0.7); if (Math.abs(dz) < b.r + 0.7 && Math.hypot(b.x - me.x, b.y - me.y) < b.r + 0.35) { b.hit = true; this.on.hit?.(b); } }
    }
  }
  carry(b, dt) {
    // (What's come off the walls over him is hurried along a bit, down the run, or by the time they'd rolled to the bottom he'd be long gone: till they've about caught him up.)
    if (b.kind === 'rim' && !b.rest && b.t < 12 && b.z - b.r < this.L.terrainHeight(b.x, b.y) + 3) {
      const R = this.L.run, f = R.frame(b.x, b.y), d = this.meS + 18 - f.s; if (d > 0 && d < 130) { const h = R.headingAt(f.s), c = Math.cos(h), n = Math.sin(h), v = b.vx * c + b.vy * n, want = clamp(this.me.v + d * 0.25, 12, 34), k = clamp((want - v) * 2.5, 0, 26) * dt, T = this.L.terrainHeight; if (k > 0) { b.vx += c * k; b.vy += n * k; b.vz += (T(b.x + c, b.y + n) - T(b.x, b.y)) * k; } }
    }
    const f = this.slide.at(b.x, b.y); if (f.h < 0.12) return; const u = f.u, v = f.v; if (b.rest) { if (f.h < 0.25 || Math.hypot(u, v) < 2) return; b.rest = false; }
    if (b.z - b.r > this.floor(b.x, b.y) + 0.3) return; const k = Math.min(1, dt * 3.4 * Math.min(1, f.h / (b.r * 0.8))); b.vx += (u - b.vx) * k; b.vy += (v - b.vy) * k;
  }
  // How much has come down (tonnes).
  get tonnes() { return (this.fallen + this.slide.volume - this.slide.poured) * RHO / 1000; }
}

// Everything that asks the mountain where its surface is, told of what's hanging over it and lying on it.
export function overSnow(L, slide, lips) {
  const ground = L.surfaces, rock = L.rockAt, snow = L.snowAt, height = L.terrainHeight, own = { ice: 0, loose: 0.6, under: 0, deep: 0, up: 0, vx: 0, vy: 0, live: true }, HARD = { ice: 0.12, loose: 0 };
  const stands = (x, y) => { const d = L.snowDepthAt(x, y); return d - Math.max(0, d - 0.4) * 0.45; };   // (as he stands on it: skis.js, surface())
  L.surfaces = (x, y) => { const g = ground(x, y), up = slide.at(x, y).up, q = lips.under(x, y); if (up) g[0] += up; if (q) g.push(q.top - stands(x, y)); return g; };
  L.lyingAt = (x, y) => height(x, y) + Math.max(-0.4, slide.at(x, y).up);
  L.rockAt = (x, y) => (slide.at(x, y).up > 0.25 || lips.under(x, y) ? 0 : rock(x, y));
  L.flowAt = (x, y) => slide.at(x, y);
  L.snowAt = (x, y) => {
    if (lips.riding) return HARD;
    const f = slide.at(x, y); if (f.h < 0.06) return f.up > 0.15 ? HARD : snow(x, y);
    const k = Math.min(1, f.h / 0.3); own.vx = f.u * k; own.vy = f.v * k; own.deep = Math.min(0.5, f.h * 0.6); own.loose = 0.7 * k; return own;
  };
  L.lips = lips; L.slide = slide;
}
