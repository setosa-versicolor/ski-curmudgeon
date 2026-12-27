// Snow on the move: a slide, worked out for real over the whole of a ravine, in 1 m squares.
//
// Each square knows how deep the snow moving over it is, and which way it's going. The hill pulls it down; it rubs along the
// ground (Coulomb), and against itself, harder the faster and the thinner it runs (Voellmy: the two terms the models used for
// real avalanches have); it runs from where it stands higher to where it's lower; it digs up loose snow it passes over and
// takes that along; and where it's too slow and the ground's too flat to keep it going, it stops, and lies there in a heap.
// None is made or lost. Nothing here is told where to go: it finds its own way down the ground there is.
//
// The same sums as the snow round him has (pack.wgsl.js), but over hundreds of metres, and here rather than on the graphics
// card, since what it does to him mustn't be late, or missing where there's no WebGPU. (Only squares with moving snow in
// them, and their neighbours, are worked on.)
const B = 8, G = 20, STEP = 1 / 72;
const RUB = 0.4, DRAG = 0.004, DIG = 0.005, STOP = 0.7, FAR = 125, MOST = 1500, STEEP = 1.3, PIT = 3.5, LID = 8;   // (friction; drag, for a metre's depth; how fast it digs, /m; slower than this (m/s) it may come to rest; farther from him than this, it's over; with this much of it moving (m3), it digs no more; a heap steeper than this (m/m) can't stand; and a crevasse never fills up more than this (m), nor anywhere else more than this)

export class SnowSlide {
  // dig, most, lid, rub: DIG, MOST, LID and RUB, if not as above.
  constructor(L, { dig = DIG, most = MOST, lid = LID, rub = RUB } = {}) {
    Object.assign(this, { digs: dig, most, lid, rub }); const V = L.ravine; this.L = L; this.x0 = V.x0; this.y0 = V.y0;
    const nx = this.nx = Math.ceil(((V.nx - 1) * V.s) / B) * B, ny = this.ny = Math.ceil(((V.ny - 1) * V.s) / B) * B, n = nx * ny, f = () => new Float32Array(n);
    this.bx = nx / B; this.by = ny / B;
    // Z: the snow as it lay (its top); X: how much higher (or lower) that is now; E: how much of it there is to dig up.
    this.Z = f(); this.X = f(); this.E = f(); this.E0 = f(); this.h = f(); this.u = f(); this.v = f(); this.fx = f(); this.fy = f(); this.nu = f(); this.nv = f(); this.nh = f();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = this.x0 + i + 0.5, y = this.y0 + j + 0.5, d = L.snowDepthAt(x, y);
      this.Z[k] = L.terrainHeight(x, y) + d; this.E0[k] = Math.max(0, Math.min(0.45, (d - 0.25) * 0.5)) * (1 - L.iceAt(x, y));
    }
    this.pit = this.pits(); this.E.set(this.E0); this.on = new Uint8Array(this.bx * this.by); this.touched = new Set(); this.live = []; this.volume = 0; this.moving = 0; this.poured = 0; this.fast = [];
    this.out = { h: 0, u: 0, v: 0, up: 0 };
  }
  // The squares down in a crevasse: a good way below the ground on both sides of them, up the run and down it. (Snow that goes
  // down there is gone: there's always room for more.)
  pits() {
    const out = new Uint8Array(this.nx * this.ny), { L, nx, Z } = this, R = L.run;
    for (const g of L.ravine.gaps ?? []) for (let s = g.at - 8; s < g.at + g.wide + 8; s += 0.5) for (let a = -L.ravine.band.side; a < L.ravine.band.side; a += 0.5) {
      const top = (d) => { const [x, y] = R.at(s + d, a), i = Math.floor(x - this.x0), j = Math.floor(y - this.y0); return i > 0 && j > 0 && i < nx - 1 && j < this.ny - 1 ? j * nx + i : -1; }, k = top(0); if (k < 0 || out[k]) continue;
      let up = -1e9, down = -1e9; for (let d = 2; d <= g.wide + 5; d += 2) { const p = top(-d), q = top(d); if (p >= 0) up = Math.max(up, Z[p]); if (q >= 0) down = Math.max(down, Z[q]); }
      if (Math.min(up, down) - Z[k] > 3) out[k] = 1;
    }
    return out;
  }
  reset() {
    for (const b of this.touched) this.each(b, (k) => { this.X[k] = this.h[k] = this.u[k] = this.v[k] = this.fx[k] = this.fy[k] = 0; this.E[k] = this.E0[k]; });
    this.touched.clear(); this.live = []; this.on.fill(0); this.volume = this.moving = this.poured = 0; this.fast = [];
  }
  each(b, f) { const i0 = (b % this.bx) * B, j0 = Math.floor(b / this.bx) * B; for (let j = j0; j < j0 + B; j++) for (let i = i0, k = j * this.nx + i0; i < i0 + B; i++, k++) f(k, i, j); }

  // Snow comes down here: so many cubic metres of it, going (vx, vy), over about r metres round.
  pour(x, y, volume, vx = 0, vy = 0, r = 1.5) {
    const ci = x - this.x0 - 0.5, cj = y - this.y0 - 0.5, list = []; let all = 0;
    for (let j = Math.ceil(cj - r); j <= cj + r; j++) for (let i = Math.ceil(ci - r); i <= ci + r; i++) {
      if (i < 1 || j < 1 || i >= this.nx - 1 || j >= this.ny - 1) continue;
      const w = 1.05 - Math.hypot(i - ci, j - cj) / r; if (w > 0) { list.push([j * this.nx + i, w]); all += w; this.wake(i, j); }
    }
    for (const [k, w] of list) { const dh = (volume * w) / all, h = this.h[k] + dh; this.u[k] = (this.u[k] * this.h[k] + vx * dh) / h; this.v[k] = (this.v[k] * this.h[k] + vy * dh) / h; this.h[k] = h; }
    if (list.length) { this.volume += volume; this.poured += volume; }
  }
  wake(i, j) { const b = Math.floor(j / B) * this.bx + Math.floor(i / B); if (!this.on[b]) { this.on[b] = 1; this.live.push(b); this.touched.add(b); } }

  // (me: where he is. What's long since gone by, or far off below, is let lie: nobody's there to see it, and it all takes working out.)
  update(dt, me = null) {
    this.me = me;
    if (!this.live.length) { this.moving = 0; if (this.fast.length) this.fast = []; return; }
    const n = Math.max(1, Math.min(4, Math.ceil(dt / STEP - 0.2)));
    for (let i = 0; i < n; i++) this.step(dt / n);
  }
  step(dt) {
    const { nx, ny, bx, by, Z, X, E, h, u, v, fx, fy, nu, nv, nh, on } = this, lim = 0.42 / dt;
    // Which squares: those with snow moving, and the ones next to them. (on: 2 is one too far from him: what runs into it has gone on
    // down out of sight. It must not stop there: the next lot would stop on top of it, and the next, and it'd be up in the sky in no time.)
    const wet = [], m = this.me, far = (p, q) => m && Math.hypot(this.x0 + (p + 0.5) * B - m.x, this.y0 + (q + 0.5) * B - m.y) >= FAR;
    for (const b of this.live) { let any = false; if (!far(b % bx, Math.floor(b / bx))) this.each(b, (k) => { if (h[k] > 0.004) any = true; }); if (any) wet.push(b); else { const keep = on[b] === 1; on[b] = 0; this.each(b, (k) => { if (keep) X[k] += Math.min(h[k], 1.2); h[k] = u[k] = v[k] = fx[k] = fy[k] = 0; }); } }
    this.live = wet.slice();
    for (const b of wet) { const p = b % bx, q = Math.floor(b / bx); for (let d = -1; d < 2; d++) for (let e = -1; e < 2; e++) { const a = p + e, c = q + d; if (a >= 0 && c >= 0 && a < bx && c < by && !on[c * bx + a]) { on[c * bx + a] = far(a, c) ? 2 : 1; this.live.push(c * bx + a); this.touched.add(c * bx + a); } } }
    const live = this.live, top = (k) => Z[k] + X[k] + h[k];
    // What pushes it, and what holds it back.
    for (const b of live) this.each(b, (k, i, j) => {
      const H = h[k]; if (H < 0.002 || i < 1 || j < 1 || i > nx - 2 || j > ny - 2) { nu[k] = nv[k] = 0; return; }
      let gx = (top(k + 1) - top(k - 1)) / 2, gy = (top(k + nx) - top(k - nx)) / 2; const g = Math.hypot(gx, gy); if (g > 2.2) { gx *= 2.2 / g; gy *= 2.2 / g; }
      const q = 1 + Math.min(g, 2.2) ** 2; let a = u[k] - (G * gx / q) * dt, c = v[k] - (G * gy / q) * dt; const s = Math.hypot(a, c);
      const keep = Math.max(0, s - (this.rub * G / Math.sqrt(q)) * dt) / Math.max(s, 1e-6) / (1 + (DRAG / Math.max(0.2, Math.min(1.4, H))) * s * dt);
      a *= keep; c *= keep; nu[k] = Math.max(-lim, Math.min(lim, a)); nv[k] = Math.max(-lim, Math.min(lim, c));
    });
    // What crosses from each into the next.
    for (const b of live) this.each(b, (k, i, j) => {
      if (i > nx - 2 || j > ny - 2) { fx[k] = fy[k] = 0; return; }
      const both = h[k] + h[k + 1], a = both > 0.002 ? (nu[k] * h[k] + nu[k + 1] * h[k + 1]) / both : 0; fx[k] = a * dt * (a > 0 ? h[k] : h[k + 1]);
      const two = h[k] + h[k + nx], c = two > 0.002 ? (nv[k] * h[k] + nv[k + nx] * h[k + nx]) / two : 0; fy[k] = c * dt * (c > 0 ? h[k] : h[k + nx]);
    });
    let moving = 0; const fast = [], dig = this.moving < this.most, DIGS = this.digs, HIGH = this.lid, RUBS = this.rub;
    for (const b of live) this.each(b, (k, i, j) => {
      if (i < 1 || j < 1) { nh[k] = 0; return; }
      const L = fx[k - 1], R = fx[k], D = fy[k - nx], U = fy[k], inL = L > 0 ? L : 0, inR = R < 0 ? -R : 0, inD = D > 0 ? D : 0, inU = U < 0 ? -U : 0, came = inL + inR + inD + inU;
      const now = Math.max(0, h[k] + L - R + D - U), stay = Math.max(0, now - came), all = stay + came;
      nh[k] = now;
      if (all > 1e-6) { u[k] = (stay * nu[k] + inL * nu[k - 1] + inR * nu[k + 1] + inD * nu[k - nx] + inU * nu[k + nx]) / all; v[k] = (stay * nv[k] + inL * nv[k - 1] + inR * nv[k + 1] + inD * nv[k - nx] + inU * nv[k + nx]) / all; } else u[k] = v[k] = 0;
    });
    for (const b of live) this.each(b, (k, i, j) => {
      let H = nh[k]; const s = Math.hypot(u[k], v[k]);
      if (H > 0.05 && s > 3 && E[k] > 0 && dig) { const e = Math.min(E[k], DIGS * s * s * dt * Math.min(1, H * 2)); E[k] -= e; X[k] -= e; H += e; u[k] *= nh[k] / H; v[k] *= nh[k] / H; this.volume += e; }
      else if (H > 0 && s < STOP && i > 0 && j > 0 && i < nx - 1 && j < ny - 1) { const g = Math.hypot(Z[k + 1] + X[k + 1] - Z[k - 1] - X[k - 1], Z[k + nx] + X[k + nx] - Z[k - nx] - X[k - nx]) / 2; if (g < RUBS * 2.2) { const e = H < 0.03 ? H : H * Math.min(1, dt * 1.6); X[k] += e; H -= e; } }
      // Lying steeper than snow can, it's off again.
      if (X[k] > 0.5 && i > 0 && j > 0 && i < nx - 1 && j < ny - 1) { const drop = Z[k] + X[k] - Math.min(Z[k + 1] + X[k + 1], Z[k - 1] + X[k - 1], Z[k + nx] + X[k + nx], Z[k - nx] + X[k - nx]) - STEEP; if (drop > 0) { const e = Math.min(X[k], drop * 0.5) * Math.min(1, dt * 6); X[k] -= e; H += e; } }
      const lid = this.pit[k] ? Math.min(PIT, HIGH) : HIGH; if (X[k] + H > lid) { X[k] = Math.min(X[k], lid); H = lid - X[k]; }
      h[k] = H; if (s > 2) moving += H; if (s > 5 && H > 0.12) fast.push(k);
    });
    this.moving = moving; this.fast = fast;
  }

  // At (x, y): how deep the moving snow is, which way it's going, and how much higher the snow stands than it did. (Reused.)
  at(x, y) {
    const o = this.out, a = x - this.x0 - 0.5, b = y - this.y0 - 0.5, i = Math.floor(a), j = Math.floor(b), nx = this.nx;
    if (!this.touched.size || i < 0 || j < 0 || i > nx - 2 || j > this.ny - 2) { o.h = o.u = o.v = o.up = 0; return o; }
    const k = j * nx + i, p = a - i, q = b - j, w0 = (1 - p) * (1 - q), w1 = p * (1 - q), w2 = (1 - p) * q, w3 = p * q, { h, u, v, X } = this, m = (A) => A[k] * w0 + A[k + 1] * w1 + A[k + nx] * w2 + A[k + nx + 1] * w3;
    o.h = m(h); o.up = m(X) + o.h; const H = Math.max(1e-4, o.h);
    o.u = (h[k] * u[k] * w0 + h[k + 1] * u[k + 1] * w1 + h[k + nx] * u[k + nx] * w2 + h[k + nx + 1] * u[k + nx + 1] * w3) / H; o.v = (h[k] * v[k] * w0 + h[k + 1] * v[k + 1] * w1 + h[k + nx] * v[k + nx] * w2 + h[k + nx + 1] * v[k + nx + 1] * w3) / H;
    return o;
  }
  // A square of it, by its number: [x, y].
  where(k) { return [this.x0 + (k % this.nx) + 0.5, this.y0 + Math.floor(k / this.nx) + 0.5]; }
}
