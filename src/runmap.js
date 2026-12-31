// The map of a run, for the results (results.js): the real mountain, seen from the valley and drawn in cut paper, and his way down it.
//
// Seen as a trail map is: down the page is down the hill, evenly, and what stands up out of the slope (cliffs, banks, humps) is pushed
// up the page by how high it stands. Across, it's stretched, or a run a kilometre long and twenty metres wide would be a thread.
// The heights are read a few rows at a time, so it can be made while he's still gliding to a stop.
import { AIR, FALL } from './story.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ABOVE = 55, BELOW = 95, ROOM = 26, NARROW = 62;   // (m: how much of the hill shows above the start and below the finish, and to the sides of him; and at least how far to each side)
const NU = 330, NV = 170, SKY = 0.13, RISE = 0.6, STEP = 16;   // (how finely the hill's read, down and across; how much of the page is sky; how much standing up shows; and a contour every so many metres)

// Each course in its poster's colours: sky, snow in the sun, in the half light, in shadow, rock (dark, lit), firs (dark, lit), a far peak.
const INKS = {
  'curmudgeon-run': ['#f6b73c', '#fffaf0', '#fbe5d2', '#eec6ab', '#a8485f', '#d2685f', '#4a1f3f', '#6f3152', '#d2685f'],
  'grumble-gulch': ['#7cc4c9', '#fafeff', '#dceef1', '#b3d6dd', '#4b2c4a', '#7a4a66', '#1f4b52', '#2f6a6d', '#4d8a97'],
  'the-groaner': ['#123b52', '#f6fefe', '#cfeaf0', '#9ccbd9', '#174a62', '#2f7f98', '#0e3448', '#1c5a75', '#1c5a75'],
  'the-bad-idea': ['#f4d93a', '#fffdf2', '#f3ecd2', '#d9cfa8', '#2f2a35', '#57505f', '#23202b', '#4b4554', '#8b7d5c'],
  'the-bobbin': ['#ef7a52', '#fffaf3', '#fbe0cf', '#eebb9f', '#b9434a', '#d9584d', '#5a2242', '#86355a', '#d9584d'],
  'candy-cane-park': ['#f79bb0', '#ffffff', '#fde4e9', '#f5bfcc', '#c9567c', '#e0718f', '#24705a', '#37936f', '#e0718f'],
  'neon-gully': ['#1d1146', '#efeaff', '#bfb3f7', '#8778e6', '#38246f', '#5d4cc4', '#241454', '#4b318c', '#38246f'],
  'the-hootenanny': ['#3f9fd0', '#ffffff', '#dff0f8', '#afd4e8', '#2a6d9d', '#3a86b5', '#1c6650', '#38a37c', '#2a6d9d'],
  'the-big-whoomph': ['#cf2f33', '#fffaf4', '#fbdccc', '#efae97', '#8e1c2f', '#b5303c', '#571224', '#8e1c2f', '#8e1c2f'],
  'last-light': ['#0b1033', '#c9f2e6', '#7fc7bf', '#3f7f96', '#152a55', '#24497c', '#10183c', '#1d3b6b', '#152a55'],
  'the-rigmarole': ['#23a08c', '#ffffff', '#def5ee', '#aadfd2', '#0f6f66', '#1d887c', '#0b4a4c', '#0f6f66', '#0f6f66'],
  tumbledown: ['#8d63d2', '#ffffff', '#e8e0fc', '#c4b4ef', '#6a45b0', '#8a64d0', '#4b2f8f', '#6a45b0', '#6a45b0'],
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// How fast: blue, then green, gold, red.
const HEAT = ['#2f86d6', '#3fa36b', '#f2b33d', '#ee6a2c', '#d3242f'].map(rgb);
const heat = (k) => { const q = clamp((k - 0.35) / 0.65, 0, 1) * (HEAT.length - 1), i = Math.min(HEAT.length - 2, Math.floor(q)); return `rgb(${HEAT[i].map((c, j) => Math.round(c + (HEAT[i + 1][j] - c) * (q - i))).join()})`; };

export class RunMap {
  // trees: [x, -y, …] of each; pts: his line (story.js); torches: [{ x, y, lit }], if there are any; aspect: the page's width over its height.
  constructor(L, { trees = [], pts = [], torches = [] } = {}) {
    Object.assign(this, { L, trees, pts, torches }); const R = L.run, at = (s) => R.at(s, R.centre?.(s) ?? 0);
    const a = at(R.top), b = at(R.finish), len = this.len = Math.hypot(b[0] - a[0], b[1] - a[1]); this.o = a; this.d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let lo = 0, hi = 0; const take = (x, y) => { const v = this.uv(x, y)[1]; lo = Math.min(lo, v); hi = Math.max(hi, v); };
    for (let s = R.top; s <= R.finish; s += 8) take(...at(s)); for (const p of pts) take(p.x, p.y);
    this.mid = clamp((lo + hi) / 2, -140, 140); this.half = clamp((hi - lo) / 2 + ROOM, NARROW, 260); this.tall = len + ABOVE + BELOW;
    // (The hill's own fall, smoothed: what stands up is what's above that.)
    this.fall = []; for (let u = -ABOVE - 100; u <= len + BELOW + 100; u += 10) this.fall.push(L.terrainHeight(...this.xy(u, clamp(this.along(u), lo, hi)))); this.fall = this.fall.map((_, i, F) => { let n = 0, z = 0; for (let j = Math.max(0, i - 6); j <= Math.min(F.length - 1, i + 6); j++) { z += F[j]; n++; } return z / n; });
    this.H = new Float32Array(NU * NV); this.K = new Float32Array(NU * NV); this.row = 0;
  }
  // How far down (m, from the start) and across (to the reader's right, who's looking up at it) a place is; and back.
  uv(x, y) { const dx = x - this.o[0], dy = y - this.o[1], [a, b] = this.d; return [dx * a + dy * b, -dx * b + dy * a]; }
  xy(u, v) { const [a, b] = this.d; return [this.o[0] + u * a - v * b, this.o[1] + u * b + v * a]; }
  along(u) { const R = this.L.run, s = clamp(R.top + (u / this.len) * (R.finish - R.top), R.top, R.finish), [x, y] = R.at(s, R.centre?.(s) ?? 0); return this.uv(x, y)[1]; }
  base(u) { const q = (u + ABOVE + 100) / 10, i = clamp(Math.floor(q), 0, this.fall.length - 2); return this.fall[i] + (this.fall[i + 1] - this.fall[i]) * (q - i); }
  // Where on the page (0 to 1, across and down) a place is.
  page(x, y) { const [u, v] = this.uv(x, y); return [0.5 + (v - this.mid) / (2 * this.half), this.down(u, this.L.terrainHeight(x, y) - this.base(u))]; }
  down(u, up) { return SKY + ((u + ABOVE) / this.tall) * (1 - SKY) - (clamp(up, -30, 70) * RISE * (1 - SKY)) / this.tall; }

  // Drawn on a canvas (at its own size in dots; dot: how many to one on the page), a bit at a time: work(ms) goes on with it for
  // that long, and says whether it's done.
  on(canvas, dot = 2) { this.job = this.making(canvas, dot); this.done = false; return this; }
  work(ms = Infinity) { const end = performance.now() + ms; while (!this.done) { this.done = !!this.job.next().done; if (performance.now() > end) break; } return this.done; }

  * making(canvas, dot) {
    const { L, H, K } = this;
    while (this.row < NU) {
      const j = this.row++, u = -ABOVE + (j / (NU - 1)) * this.tall, base = this.base(u);
      for (let i = 0; i < NV; i++) { const [x, y] = this.xy(u, this.mid + (i / (NV - 1) * 2 - 1) * this.half); H[j * NV + i] = L.terrainHeight(x, y) - base; K[j * NV + i] = L.rockAt?.(x, y) ?? 0; }
      yield;
    }
    const W = canvas.width, Q = canvas.height, c = canvas.getContext('2d'), ink = INKS[this.L.course.id] ?? INKS['curmudgeon-run'], [sky, , , , , , dark, lit, far] = ink;
    c.fillStyle = sky; c.fillRect(0, 0, W, Q);
    for (const [x, top, w] of [[0.16, 0.035, 0.42], [0.82, 0.02, 0.5], [0.5, 0.06, 0.34]]) { const P = (px, py) => [W * px, Q * py]; c.fillStyle = far; c.beginPath(); c.moveTo(...P(x - w, 0.3)); c.lineTo(...P(x, top)); c.lineTo(...P(x + w, 0.3)); c.fill(); c.fillStyle = ink[1]; c.beginPath(); c.moveTo(...P(x, top)); c.lineTo(...P(x - w * 0.17, top + 0.045)); c.lineTo(...P(x - w * 0.05, top + 0.036)); c.lineTo(...P(x + w * 0.03, top + 0.05)); c.lineTo(...P(x + w * 0.15, top + 0.04)); c.fill(); }
    // The ground: each column of dots from the bottom up, nearest first, so what stands in front hides what's behind.
    const du = this.tall / (NU - 1), dv = (2 * this.half) / (NV - 1), T = new Float32Array(NU * NV), img = c.getImageData(0, 0, W, Q), D = new Uint32Array(img.data.buffer), pack = (h) => { const [r, g, b] = rgb(h); return (255 << 24 | b << 16 | g << 8 | r) >>> 0; };
    const [white, half, shade, rock, rockLit] = ink.slice(1, 6).map(pack);
    for (let j = 0; j < NU; j++) for (let i = 0; i < NV; i++) {
      const k = j * NV + i, gu = (H[Math.min(NU - 1, j + 1) * NV + i] - H[Math.max(0, j - 1) * NV + i]) / (2 * du), gv = (H[j * NV + Math.min(NV - 1, i + 1)] - H[j * NV + Math.max(0, i - 1)]) / (2 * dv);
      T[k] = (0.56 * gv + 0.3 * gu + 0.78) / Math.hypot(1, gu, gv);   // (the sun: low, over the reader's left shoulder)
    }
    const horizon = this.horizon = new Float32Array(W).fill(Q);
    for (let px = 0; px < W; px++) {
      const fi = (px / (W - 1)) * (NV - 1), i = Math.min(NV - 2, Math.floor(fi)), a = fi - i; let top = Q, step = null, line = 0;
      for (let q = Q * 1.15; q > 0 && top > 0; q--) {
        const u = ((q / Q - SKY) / (1 - SKY)) * this.tall - ABOVE; if (u < -ABOVE) break; const fj = clamp(((u + ABOVE) / this.tall) * (NU - 1), 0, NU - 1.001), j = Math.floor(fj), b = fj - j, k = j * NV + i;
        const mix = (F) => (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + NV] * (1 - a) + F[k + NV + 1] * a) * b, y = Math.max(0, Math.round(this.down(u, mix(H)) * Q)); if (y >= top) continue;
        const t = mix(T), z = Math.floor((mix(H) + this.base(u)) / STEP), edge = step !== null && z !== step ? dot * 0.75 : 0; step = z; if (edge) line = edge;   // (a contour)
        const ink = mix(K) > 0.45 ? (t > 0.52 ? rockLit : rock) : line > 0 ? (t > 0.7 ? half : shade) : t > 0.7 ? white : t > 0.52 ? half : shade;
        for (let py = top - 1; py >= y; py--) D[py * W + px] = ink; line -= top - y; top = y;
      }
      horizon[px] = top; if (px % 6 === 5) yield;
    }
    c.putImageData(img, 0, 0);
    // The trees, those farther up first; not so many that they run together, and none where he skied.
    yield; const taken = new Set(), cell = 7 * dot, near = this.pts.filter((_, i) => i % 3 === 0).map((p) => this.page(p.x, p.y)), list = [];
    for (const t of this.trees) {
      const [u, v] = this.uv(t[0], -t[1]); if (u < -ABOVE || u > this.len + BELOW || Math.abs(v - this.mid) > this.half) continue;
      const x = (0.5 + (v - this.mid) / (2 * this.half)) * W, y = this.page(t[0], -t[1])[1] * Q, key = Math.floor(x / cell) * 4096 + Math.floor(y / cell); if (taken.has(key) || y < horizon[Math.min(W - 1, Math.floor(x))]) continue;
      if (near.some(([a, b]) => Math.abs(a * W - x) < 9 * dot && Math.abs(b * Q - y) < 9 * dot)) continue; taken.add(key); list.push([x, y, (8.5 + 4 * ((key * 7919) % 97) / 97) * dot]);
    }
    list.sort((p, q) => p[1] - q[1]); yield;
    for (const [x, y, h] of list) for (const [side, colour] of [[-1, dark], [1, lit]]) { c.fillStyle = colour; c.beginPath(); for (let i = 0; i < 2; i++) { const w = h * (0.34 - i * 0.1), foot = y - i * h * 0.36; c.moveTo(x, foot - h * 0.62); c.lineTo(x + side * w, foot); c.lineTo(x, foot + h * 0.05); } c.fill(); }
    // The torches, those he lit burning; and the banners over the start and the finish.
    for (const t of this.torches) { const [x, y] = this.page(t.x, t.y); c.fillStyle = t.lit ? '#ffb03a' : '#5b6a96'; c.beginPath(); c.arc(x * W, y * Q, (t.lit ? 2.6 : 1.7) * dot, 0, 7); c.fill(); }
    const R = this.L.run, gate = (s, colour) => { const [x, y] = this.page(...R.at(s, R.centre?.(s) ?? 0)), w = 17 * dot, h = 13 * dot, X = x * W, Y = y * Q; c.fillStyle = '#2e1433'; c.fillRect(X - w, Y - h, 1.8 * dot, h); c.fillRect(X + w - 1.8 * dot, Y - h, 1.8 * dot, h); c.fillStyle = colour; c.fillRect(X - w - dot, Y - h - 4 * dot, 2 * w + 2 * dot, 6.5 * dot); };
    gate(R.top + 4, '#5f9e35'); gate(R.finish, '#d3242f');
  }

  // His line on the page: smoothed a little, [x, y] each. And some of it drawn, from one point to another.
  trace() {
    const P = this.pts, G = P.map((p) => this.page(p.x, p.y));
    return this.line = G.map(([x, y], i) => { let n = 2, X = 2 * x, Y = 2 * y; for (const j of [i - 1, i + 1]) if (G[j] && !(P[Math.max(i, j)].cut)) { X += G[j][0]; Y += G[j][1]; n++; } return [X / n, Y / n]; });
  }
  ink(canvas, from, to, fastest, dot = 2) {
    const c = canvas.getContext('2d'), W = canvas.width, Q = canvas.height, { pts: P, line: G } = this; c.lineCap = c.lineJoin = 'round';
    for (let i = Math.max(1, from); i <= to; i++) {
      const p = P[i]; if (p.cut) continue; const [ax, ay] = G[i - 1], [bx, by] = G[i], way = () => { c.beginPath(); c.moveTo(ax * W, ay * Q); c.lineTo(bx * W, by * Q); };
      // (In the air: dots. Tumbling: a scribble.)
      if (p.how === AIR) { if (i % 2) { c.fillStyle = '#2e1433'; c.beginPath(); c.arc(bx * W, by * Q, 3.1 * dot, 0, 7); c.fill(); c.fillStyle = heat(p.v / fastest); c.beginPath(); c.arc(bx * W, by * Q, 1.8 * dot, 0, 7); c.fill(); } continue; }
      if (p.how === FALL) { c.strokeStyle = '#2e1433'; c.lineWidth = 1.7 * dot; c.beginPath(); c.arc(bx * W, by * Q, (2.4 + 1.6 * (i % 3)) * dot, i, i + 5); c.stroke(); continue; }
      c.strokeStyle = heat(p.v / fastest); c.lineWidth = 4 * dot; way(); c.stroke();
      c.globalCompositeOperation = 'destination-over'; c.strokeStyle = '#2e1433'; c.lineWidth = 7 * dot; way(); c.stroke(); c.globalCompositeOperation = 'source-over';
    }
  }
}
