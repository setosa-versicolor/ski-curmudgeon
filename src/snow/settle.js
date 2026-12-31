// Snow that settles the way snow does: simulated once, at load, on the snow map (gpusnow.js).
//
//   1. SNOWFALL ON THE WIND  every patch of open ground gets a fall of snow, less where it's
//      exposed and more downwind of whatever shelters it, so drifts build in the lee of things,
//      with a gentle unevenness over it all.
//   2. SLIDING  snow can't stand steeper than its angle of repose (~35°): wherever the surface is
//      steeper than that, the loose snow slides to the lower neighbours, over and over until it
//      all comes to rest, heaped up at the foot, every crest and edge rounded over. A thin coat
//      clings where it fell.
//
// What's packed hard (the jumps) keeps its depth, and neither sheds snow nor takes it.
// Nor, if some is laid already (laid), does what the map says is (its fourth number: a ravine's floor,
// ledges and drifts, worked out in mountain.js, where the skis need to know them too).
//
// data: the snow map (RGBA floats per cell: ground height, snow depth, rock, settled), W its row length; sec: the
// section to settle ({ x0, y0, s, nx, ny, row0, col0 }).
const SHELTER_REACH = 30;       // how far upwind (m) something can shelter a spot
const FALL = 0.4;               // the snowfall on open, level ground (m)
const COAT = 0.06;              // what clings even to the steepest bank

// A smooth hash noise, 0..1, at world (x, y).
// (Its sines are the slow part, and the same few corners are asked for over and over: the latest are kept.)
const HI = new Int32Array(4096).fill(0x7fffffff), HJ = new Int32Array(4096), HV = new Float64Array(4096);
const h2 = (i, j) => {
  const k = (Math.imul(i, 73) + Math.imul(j, 1181)) & 4095; if (HI[k] === i && HJ[k] === j) return HV[k];
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; HI[k] = i; HJ[k] = j; return (HV[k] = s - Math.floor(s));
};
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
}
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// Where in the snow map each part goes. (Returns how wide, and how high, that makes it.)
const HIGHEST = 4096, LAP = 6;
export function layOut(parts) {
  if (parts.reduce((n, p) => n + p.ny, 0) > HIGHEST) {
    const i = parts.reduce((b, p, k) => (p.ny > parts[b].ny ? k : b), 0), p = parts[i], n = Math.ceil((p.ny + LAP) / 2);   // (its halves overlap, or there'd be a seam between them)
    parts.splice(i, 1); let row = 0; for (const q of parts) { q.row0 = row; q.col0 = 2 * p.nx; row += q.ny; }
    parts.push({ ...p, ny: n, row0: 0, col0: 0 }, { ...p, y0: p.y0 + (p.ny - n) * p.s, ny: n, row0: 0, col0: p.nx });
  } else { let row = 0; for (const q of parts) { q.row0 = row; q.col0 = 0; row += q.ny; } }
  return [Math.max(...parts.map((p) => p.col0 + p.nx)), Math.max(...parts.map((p) => p.row0 + p.ny))];
}

export function settleSnow(data, W, sec, { wind = 200, repose = 0.7, iters = 3000, laid = false } = {}) {
  const { x0, y0, s, nx, ny, row0 = 0, col0 = 0 } = sec, N = nx * ny;
  const t0 = performance.now();
  const at = (i, j) => ((row0 + j) * W + col0 + i) * 4;
  const g = new Float32Array(N), d = new Float32Array(N), kind = new Uint8Array(N), OPEN = 0, FIXED = 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, q = at(i, j);
    g[k] = data[q]; d[k] = data[q + 1];
    kind[k] = d[k] < 0.101 || (laid && data[q + 3]) ? FIXED : OPEN;   // (a little over: 0.1 comes out of the map as 0.100000001)
  }
  // 1. Snowfall on the wind. Shelter: the steepest rise of anything upwind, as seen from here.
  const wa = (wind * Math.PI) / 180, ux = -Math.cos(wa), uy = -Math.sin(wa);   // (upwind)
  const steps = Math.ceil(SHELTER_REACH / s);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (kind[k] !== OPEN) continue;
    // (Measured against the hillside's own slope here, so a smooth slope facing away from the
    // wind isn't a lee: only what stands up out of it, a wall, a ridge, makes a drift.)
    const gi = Math.round(i + ux), gj = Math.round(j + uy);
    let grade = gi >= 0 && gj >= 0 && gi < nx && gj < ny ? (g[gj * nx + gi] - g[k]) / s : 0;
    if (Math.abs(grade) * s > 0.5) grade = 0;   // (a step, not a slope)
    let a = 0;
    for (let n = 1; n <= steps; n++) {
      const r = n * s, ii = Math.round(i + (ux * r) / s), jj = Math.round(j + (uy * r) / s);
      if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) break;
      const rise = (g[jj * nx + ii] - g[k] - grade * r - 0.3) / r;
      if (rise > a) a = rise;
    }
    // Exposed: a little less than the fall. In the lee of something: up to ~2.5×, most just behind it.
    const lee = 0.85 + 1.6 * smooth(0.35, 2.0, a);
    const x = x0 + i * s, y = y0 + j * s;
    const wob = 0.9 + 0.13 * noise(x / 9, y / 9) + 0.07 * noise(x / 3.5 + 17, y / 3.5);
    d[k] = Math.max(FALL * lee * wob, d[k]);   // (a builder's drift or ploughed bank, if it's deeper)
  }
  // 2. Sliding, to rest. Loose snow (all but the coat) moves from each cell to its lower
  // neighbours wherever the surface between them is steeper than repose, in proportion to how
  // much steeper.
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([di, dj]) => ({ o: dj * nx + di, di, dj, lim: repose * s * Math.hypot(di, dj) }));
  const delta = new Float32Array(N), ex = new Float32Array(8), OFF = Int32Array.from(NB, (n) => n.o), LIM = Float64Array.from(NB, (n) => n.lim);
  // (Only the cells still on the move, and their neighbours, are looked at each round.)
  for (let i = 0; i < nx; i++) { kind[i] = kind[N - nx + i] = FIXED; }   // (the map's edge stays put)
  for (let j = 0; j < ny; j++) { kind[j * nx] = kind[j * nx + nx - 1] = FIXED; }
  let list = new Int32Array(N), len = 0;
  for (let k = 0; k < N; k++) if (kind[k] === OPEN) list[len++] = k;
  const stamp = new Int32Array(N).fill(-1), touched = new Int32Array(N);
  let moved = 0, it = 0;
  for (; it < iters && len; it++) {
    let nt = 0;
    for (let q = 0; q < len; q++) {
      const k = list[q];
      if (kind[k] !== OPEN) continue;
      const loose = d[k] - COAT; if (loose <= 1e-4) continue;
      const hk = g[k] + d[k];
      let sum = 0, most = 0;
      for (let n = 0; n < 8; n++) {
        const m = k + OFF[n];
        if (kind[m] === FIXED) { ex[n] = 0; continue; }
        const e = hk - (g[m] + d[m]) - LIM[n];
        ex[n] = e > 0 ? e : 0; sum += ex[n]; if (ex[n] > most) most = ex[n];
      }
      if (most < 0.004) continue;   // (near enough at rest)
      const take = Math.min(loose, most * 0.5);
      delta[k] -= take; if (stamp[k] !== it) { stamp[k] = it; touched[nt++] = k; }
      for (let n = 0; n < 8; n++) if (ex[n] > 0) { const m = k + OFF[n]; delta[m] += (take * ex[n]) / sum; if (stamp[m] !== it) { stamp[m] = it; touched[nt++] = m; } }
      moved += take * s * s;
    }
    // Apply the round's moves; wake whatever changed and its neighbours (their slopes changed too).
    len = 0; const mark = -2 - it;
    for (let q = 0; q < nt; q++) {
      const k = touched[q];
      d[k] += delta[k]; delta[k] = 0;
      for (let n = -1; n < 8; n++) { const m = n < 0 ? k : k + OFF[n]; if (kind[m] === OPEN && stamp[m] !== mark) { stamp[m] = mark; list[len++] = m; } }
    }
  }

  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (kind[k] !== FIXED) data[at(i, j) + 1] = d[k]; }
  return { ms: Math.round(performance.now() - t0), iters: it, moved: Math.round(moved) };
}
