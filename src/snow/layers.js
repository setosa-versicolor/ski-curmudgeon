// What kind of snow lies where: the snowpack as four layers, after Cordonnier et al., "Interactive
// Generation of Time-evolving, Snow-Covered Landscapes with Avalanches" (Eurographics 2018):
//
//   compacted  icy, squeezed hard: fast, and skis hardly hold on it
//   stable     firm and settled: skis grip it best
//   unstable   settled, but barely holding: the first skier through it breaks it up
//   powder     loose on top: blows about, slides off whatever's steep, and slows skis down
//
// A course's snow goes through a few storms at load. Each lays down powder. The wind strips it off the
// crests, leaving a hard shell, and drops it in the hollows. What's too steep to hold it sheds it. Then
// skiers come through, turning unstable snow into stable, and stable into compacted, wherever they
// ride, and throwing the loose snow off to the inside of their turns. So the tops of the berms end up
// ice, the middle of the wall firm, and the scraped-off snow lies in a heap round the inside. And it goes on
// as he skis: his own line is polished, run after run.
//
// Kept on a grid along the run: 1 m of s by 0.25 m of w.
import { rng } from '../util3d.js';

const DW = 0.25, STORMS = 3, SKIERS = 40, FRESH = 0.01, SLAB_DEEP = 0.12;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };

export function snowLayers(L) {
  const R = L.run, T = R.track, half = T ? T.reach - 8 : R.park.half + 2, nw = 2 * Math.ceil(half / DW) + 1, ns = Math.ceil(R.len) + 1, N = ns * nw, mid = (nw - 1) / 2;
  const C = new Float32Array(N), S = new Float32Array(N).fill(0.12), U = new Float32Array(N), P = new Float32Array(N), z = new Float32Array(N), inside = new Uint8Array(N);
  const rand = rng(L.course.id + ' snow'), t0 = Date.now();
  for (let i = 0; i < ns; i++) for (let j = 0; j < nw; j++) { const [x, y] = R.at(i, (j - mid) * DW), k = i * nw + j; z[k] = L.terrainHeight(x, y); inside[k] = L.packedAt(x, y) > 0.3 ? 1 : 0; }
  // Across the run at each spot: how steep it is (+ rising to his left), and how much of a crest (+) or a hollow (-).
  const lean = new Float32Array(N), crest = new Float32Array(N);
  for (let i = 0; i < ns; i++) for (let j = 4; j < nw - 4; j++) { const k = i * nw + j; lean[k] = (z[k + 1] - z[k - 1]) / (2 * DW); crest[k] = (2 * z[k] - z[k - 4] - z[k + 4]) / (16 * DW * DW); }

  // (Smoothed across a metre or so: where a slope only bends, all along one line, that's no crest.)
  for (let pass = 0; pass < 2; pass++) { const was = crest.slice(); for (let i = 0; i < ns; i++) for (let j = 4; j < nw - 4; j++) { const k = i * nw + j; crest[k] = (was[k - 2] + was[k - 1] + was[k] + was[k + 1] + was[k + 2]) / 5; } }

  // A skier down the run: how far out across it he rides at each s.
  const lines = R.park ? [...R.features.map((f) => [f.at, f.across])] : null;
  const ride = (nerve) => {
    let w = (rand() - 0.5) * 3; const pick = rand();
    // (In a park each wanders his own way between one thing and the next; in a pipe, from wall to wall.)
    const roam = T ? 0 : R.pipe ? (R.pipe.floor + 4) * (0.35 + 0.65 * rand()) : 0.5 + 5 * rand(), long = T ? 1 : 9 + 16 * rand(), from = T ? 0 : rand() * 6.283;
    return (s) => {
      let to = 0;
      if (T) { const b = R.bendAt(s + 3), side = b > 0 ? -1 : 1, { lip, e } = T.bank(s, side); to = side * e * nerve * (lip - 0.3); }
      else { const near = lines.filter(([at]) => at > s - 4 && at < s + 45); to = roam * Math.sin(s / long + from); if (near.length) to = near[Math.floor(pick * near.length)][1] + (to / 5) * 0.4; }
      return (w += (to - w) * 0.16);
    };
  };
  const press = (k, much, packs = 0.0012) => {
    const u = Math.min(U[k], 0.05 * much); U[k] -= u; S[k] += u;
    if (u < 0.05 * much) { const c = Math.min(S[k], packs * much); S[k] -= c; C[k] += c; }
  };
  // (How readily each spot sheds its powder, and its soft snow: the same every time.)
  const down = new Int8Array(N), sheds = new Float64Array(N), drops = new Float64Array(N);
  for (let k = 0; k < N; k++) { const steep = Math.abs(lean[k]); down[k] = lean[k] > 0 ? -1 : 1; sheds[k] = 0.5 * smooth(0.45, 0.9, steep) + 0.4 * smooth(0.02, 0.2, crest[k]); drops[k] = smooth(0.8, 1.3, steep); }
  for (let storm = 0; storm < STORMS; storm++) {
    for (let k = 0; k < N; k++) { P[k] += 0.03; U[k] += P[k] * 0.4; P[k] *= 0.6; }
    for (let pass = 0; pass < 24; pass++) for (let i = 0; i < ns; i++) for (let q = 1; q < nw - 1; q++) {
      const k = i * nw + (pass % 2 ? q : nw - 1 - q); if (!sheds[k] && !drops[k]) continue;
      const off = P[k] * sheds[k], fall = U[k] * 0.3 * drops[k];
      P[k] -= off; U[k] -= fall; P[k + down[k]] += off + fall;
    }
    for (let n = 0; n < SKIERS; n++) {
      const at = ride(0.35 + 0.6 * rand());
      for (let i = 4; i < ns; i++) {
        const w = at(i), j = Math.round(w / DW) + mid;
        for (let q = -2; q <= 2; q++) {
          const c = j + q; if (c < 3 || c > nw - 4) continue;
          const k = i * nw + c, much = 1 - Math.abs(q) / 3, off = P[k] * 0.35 * much, down = Math.abs(lean[k]) > 0.1 ? (lean[k] > 0 ? -1 : 1) : q < 0 ? -1 : 1;
          P[k] -= off; P[k + 3 * down] += off; press(k, much);
        }
      }
    }
    // The piste crew's been through too: the floor's firm, but for what lies round the inside of the turns.
    for (let i = 0; i < ns; i++) for (let j = 0; j < nw; j++) {
      const w = (j - mid) * DW, b = T ? R.bendAt(i) : 0, k = i * nw + j, keep = T ? smooth(0.2, 1.6, w * Math.sign(b)) * smooth(0.012, 0.03, Math.abs(b)) : 0.25;
      const u = (P[k] + U[k]) * (1 - keep) * (1 - smooth(0.3, 0.7, Math.abs(lean[k]))); if (u > 0) { const q = u / (P[k] + U[k]); P[k] *= 1 - q; U[k] *= 1 - q; S[k] += u; }
    }
    // The wind's hard shell on the crests; and what faces the sky steeply thaws by day and freezes by night.
    for (let k = 0; k < N; k++) { const c = Math.min(S[k], 0.05 * smooth(0.95, 1.5, Math.abs(lean[k])) + 0.05 * smooth(0.03, 0.2, crest[k])); S[k] -= c; C[k] += c; }
  }

  // What's on top, as he feels it: ice and loose snow, each 0 to 1. A little uneven, as snow is.
  // (under: ice, whether or not there's loose snow lying on it.)
  const ice = new Float32Array(N), loose = new Float32Array(N), under = new Float32Array(N), look = new Uint8Array(N * 4);
  const bump = new Float32Array(N); { const h = rng(L.course.id + ' patches'), G = 6, a = Array.from({ length: (Math.ceil(ns / G) + 2) * (nw + 2) }, () => h());
    const M = Math.ceil(nw / G) + 2, v = (i, j) => a[i * M + j];
    for (let i = 0; i < ns; i++) for (let j = 0; j < nw; j++) { const p = i / G, q = j / G, m = Math.floor(p), n = Math.floor(q), u = smooth(0, 1, p - m), t = smooth(0, 1, q - n); bump[i * nw + j] = (v(m, n) * (1 - u) + v(m + 1, n) * u) * (1 - t) + (v(m, n + 1) * (1 - u) + v(m + 1, n + 1) * u) * t; } }
  // Last night's snow: a few centimetres everywhere but where the wind keeps the ice bare; and in places along the
  // tops of the berms, blown in over the ice, a slab: it holds till somebody cuts it.
  const SLAB = 14, high = Array.from({ length: Math.ceil(ns / SLAB) + 2 }, () => rand());
  for (let i = 0; i < ns; i++) for (let j = 0; j < nw; j++) {
    const k = i * nw + j; if (!inside[k]) continue;
    const g = i / SLAB, n = Math.floor(g), here = high[n] + (high[n + 1] - high[n]) * smooth(0, 1, g - n), icy = smooth(0.05, 0.1, C[k]);
    P[k] += FRESH * bump[k] * 2 * (1 - icy);
    if (T) U[k] += SLAB_DEEP * smooth(0.55, 0.7, here + (bump[k] - 0.5) * 0.2) * smooth(0.95, 1.2, Math.abs(lean[k]));
  }
  // Where the course has it polished right down (track.slicks: [{ from, to (s), across: [w, w] }]): sheet ice, with an uneven edge.
  for (const q of T?.slicks ?? []) for (let i = Math.max(0, q.from - 4); i < Math.min(ns, q.to + 4); i++) for (let j = 0; j < nw; j++) {
    const k = i * nw + j, w = (j - mid) * DW, e = (bump[k] - 0.5) * 2.4, on = inside[k] * smooth(-1, 0.6, i - q.from + e) * smooth(-1, 0.6, q.to - i + e) * smooth(-0.5, 0.5, w - q.across[0] + e * 0.6) * smooth(-0.5, 0.5, q.across[1] - w + e * 0.6);
    if (on) { C[k] = Math.max(C[k], 0.24 * on); P[k] *= 1 - on; U[k] *= 1 - on; }
  }
  const show = (k) => {
    const cover = P[k] + U[k];
    loose[k] = inside[k] * smooth(0.035, 0.13, cover * (0.7 + 0.6 * bump[k]));
    under[k] = inside[k] * smooth(0.07, 0.15, C[k] * (0.7 + 0.6 * bump[k])); ice[k] = under[k] * (1 - smooth(0.01, 0.05, cover));
    look[k * 4] = ice[k] * 255; look[k * 4 + 1] = loose[k] * 255; look[k * 4 + 3] = 255;
  };
  for (let k = 0; k < N; k++) show(k);
  console.log(`snow layers: ${Date.now() - t0} ms`);

  const out = { ice: 0, loose: 0, under: 0 };
  const at = (x, y) => {
    const { s, w } = R.frame(x, y), i = Math.floor(s), q = w / DW + mid, j = Math.floor(q);
    out.ice = out.loose = out.under = 0;
    if (i < 0 || j < 0 || i >= ns - 1 || j >= nw - 1) return out;
    const u = s - i, v = q - j, k = i * nw + j;
    for (const [m, f] of [[k, (1 - u) * (1 - v)], [k + 1, (1 - u) * v], [k + nw, u * (1 - v)], [k + nw + 1, u * v]]) { out.ice += ice[m] * f; out.loose += loose[m] * f; out.under += under[m] * f; }
    return out;
  };
  return {
    look, ns, nw, dw: DW, C, S, U, P, bump, ice, loose, at, dirty: false, touched: null,   // (touched: the first and last metre he's changed since pack.js last looked)
    // He skis over a spot, from (x0, y0): its snow's pressed, and the loose stuff thrown downhill
    // (scrape: 0 to 1, skidding), which shaves ice off too.
    ridden(x, y, scrape) {
      const { s, w } = R.frame(x, y), i = Math.round(s), j = Math.round(w / DW) + mid;
      if (i < 1 || i > ns - 2 || i === this.was) return; this.was = i;
      for (let q = -2; q <= 2; q++) {
        const c = j + q; if (c < 3 || c > nw - 4) continue;
        const k = i * nw + c, much = 1 - Math.abs(q) / 3, off = P[k] * (0.3 + 0.5 * scrape) * much, down = Math.abs(lean[k]) > 0.1 ? (lean[k] > 0 ? -1 : 1) : q < 0 ? -1 : 1;
        const shaved = Math.min(C[k], 0.012 * scrape * much); C[k] -= shaved;
        P[k] -= off; P[k + 3 * down] += off + shaved; press(k, much, 0.006); show(k); show(k + 3 * down);
      }
      this.dirty = true; this.touched = [Math.min(i, this.touched?.[0] ?? i), Math.max(i, this.touched?.[1] ?? i)];
    },
  };
}
