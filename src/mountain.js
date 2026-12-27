// The mountain and the run down it, built from a course file (courses/*.json).
//
// Course coordinates: x east, y north, z up, in metres. Along the run, s is metres down it from the
// top of its line and w metres across it (+ to the skier's left).
//
//   mountain  the peak: where it is, how high, how far it spreads and how sharply it rises, and
//             the level shelf cut into its summit
//   line      the way down (a straight one, for now): its first point is s = 0
//   start     where he sets off (s), and finish, where the slope runs out onto the flat
//   bounds    how far he may go before he's brought back to the top
//   powder    how deep the deep snow is, and where it fades in and out
//   kickers   the jumps, each a ramp curving up out of the slope to its lip (at: s, across: w)
//   rails     things to slide along: { kind: 'rail' (steel) or 'log', at, across (its upper end), len,
//             up: how high each end's top stands over the snow, turn: degrees off the way down }
//   ravine    a gorge cut into the mountain, see carve() below. Down it, `across` is measured from
//             the middle of its winding floor
//   trees     the forest: how many, how wide a way it leaves for the run (clear: metres each side
//             of the line), the band of it (from s to s, side: metres out) whose trees he can ski
//             into, and a view kept open through it (from one point to another)
//   banner    the sign across the run
//   camera    { tilt }: how far the camera rises with the slope as he skis (0 to 1), to see over the
//             edge of it to what's in the way
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
// A smooth way through [s, value] points, level at each of them.
const through = (pts) => (s) => {
  if (s <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (s < pts[i][0]) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * smooth(pts[i - 1][0], pts[i][0], s);
  return pts[pts.length - 1][1];
};
// Smooth noise, 0 to 1.
const h2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
};

// A ravine cut into the bare mountain (land), winding down it.
//
//   path     its floor's middle, [s, w] points: it swings from one to the next
//   depth    how deep the floor lies under the mountainside, [s, metres] points (0: open slope)
//   half     how far the floor reaches each side of its middle, [s, metres] points
//   drops    cliffs across the floor: { at, height, run: how long the ground flattens out before it }.
//            The floor stands a little proud before each one and lies low after it
//   rocks    boulders on the floor: [s, across, radius]
//   band     how much of the mountain is worked out finely: { from, to (s), side (metres) }
//
// The floor curls up at its edges into banks he can ride; above them it's cliff, in ledges, to the rim.
// All of it is worked out once, on a grid CELL apart, and read back from there between the points: so
// what he skis on is exactly what the snow map (gpusnow.js) draws. Returns { inside, height, snow, rock }.
const CELL = 0.5, BANK = 3, BANK_UP = 0.2, CLIFF = 2.6;
function carve(V, R, land) {
  const depth = through(V.depth), half = through(V.half), B = V.band;
  const drops = V.drops.map((d) => {
    const w = R.centre(d.at), t = (R.centre(d.at + 0.5) - R.centre(d.at - 0.5)), n = Math.hypot(1, t);
    return { ...d, u: (s, a) => ((s - d.at) + (a - w) * t) / n };   // (metres past its lip, which lies square across the way down)
  });
  // How each drop shifts the floor: up to 40% of it by the lip, all of it down the face, and what's
  // left made good further on, well after he has landed on the slope below.
  const step = (d, u) => (u < -d.run ? 0 : u <= 0 ? 0.4 * d.height * ((u + d.run) / d.run) ** 2 : u < 1 ? d.height * (0.4 - u) : -0.6 * d.height * (1 - smooth(30, 80, u)));
  const shape = (x, y) => {
    const { s, w } = R.frame(x, y), D = depth(s), top = land(x, y);
    if (D <= 0.01) return top;
    const c = R.centre(s), tilt = Math.hypot(1, R.centre(s + 0.5) - R.centre(s - 0.5));
    let floor = land(...R.at(s, c)) - D;
    for (const d of drops) floor += step(d, d.u(s, w));
    // Out from the edge of the floor (which wanders): the bank, then the cliff.
    const t = Math.abs(w - c) / tilt - half(s) - 2.4 * noise(x / 9, y / 9);
    let up = 0;
    if (t > BANK) { const h = CLIFF * (t - BANK); up = BANK_UP * BANK * BANK + h + 0.55 * Math.sin(h * 1.5) + (noise(x / 2.3 + 40, y / 2.3) - 0.5) * 1.6 * smooth(0, 3, h); } else if (t > 0) up = BANK_UP * t * t;
    // (The rim, rounded off.)
    const wall = floor + up, k = 1.2, q = clamp01(0.5 + (top - wall) / (2 * k));
    return top + (wall - top) * q - k * q * (1 - q);
  };
  const ends = [B.from, B.to].flatMap((s) => [-B.side, B.side].map((w) => R.at(s, w)));
  const lo = (k) => Math.floor(Math.min(...ends.map((p) => p[k]))), hi = (k) => Math.ceil(Math.max(...ends.map((p) => p[k])));
  const x0 = lo(0), y0 = lo(1), nx = (hi(0) - x0) / CELL + 1, ny = (hi(1) - y0) / CELL + 1;
  const H = new Float32Array(nx * ny), D = new Float32Array(nx * ny), K = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = shape(x0 + i * CELL, y0 + j * CELL);
  // Snow lies where it isn't too steep to (deep below each drop, where it has drifted; thin at its
  // lip); the rest is bare rock.
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = x0 + i * CELL, y = y0 + j * CELL, { s, w } = R.frame(x, y);
    const at = (a, b) => H[Math.min(ny - 1, Math.max(0, j + b)) * nx + Math.min(nx - 1, Math.max(0, i + a))];
    const steep = Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)) / (2 * CELL);
    K[k] = depth(s) > 0.01 ? smooth(1.25, 1.7, steep + (noise(x / 1.7, y / 1.7) - 0.5) * 0.3) : 0;
    let deep = 0.4;
    const a = Math.abs(w - R.centre(s));
    for (const d of drops) { const u = d.u(s, w); if (a < half(s) + 4) deep += 0.55 * smooth(2, 7, u) * (1 - smooth(34, 48, u)); }
    D[k] = deep * (1 - K[k]);
  }
  const read = (A) => (x, y) => {
    const u = (x - x0) / CELL, v = (y - y0) / CELL, i = Math.min(nx - 2, Math.floor(u)), j = Math.min(ny - 2, Math.floor(v)), a = u - i, b = v - j, q = j * nx + i;
    return (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + nx] * (1 - a) + A[q + nx + 1] * a) * b;
  };
  const x1 = x0 + (nx - 1) * CELL, y1 = y0 + (ny - 1) * CELL;
  return { x0, y0, s: CELL, nx, ny, half, depth, inside: (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1, height: read(H), snow: read(D), rock: read(K) };
}

export function buildMountain(course) {
  const M = course.mountain, [px, py] = M.peak, S = M.shelf;
  const L = { course };

  // The bare mountain, before anything's built on it.
  const land = (x, y) => {
    let h = M.height * Math.pow(Math.max(0, 1 - Math.hypot(x - px, y - py) / M.radius), M.steepness);
    if (S) { const d = Math.hypot(x - S.at[0], y - S.at[1]); if (d < S.outer) { const u = smooth(S.inner, S.outer, d); h = S.z * (1 - u) + h * u; } }
    return h;
  };

  // ---------- the run ----------
  const [[ax, ay], [bx, by]] = course.line, len = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / len, dy = (by - ay) / len;
  const V = course.ravine;
  const R = L.run = { len, top: course.start, finish: course.finish, bounds: course.bounds, heading: Math.atan2(dy, dx) };   // (heading: downhill)
  R.frame = (x, y) => ({ s: (x - ax) * dx + (y - ay) * dy, w: -(x - ax) * dy + (y - ay) * dx });
  R.at = (s, w = 0) => [ax + dx * s - dy * w, ay + dy * s + dx * w];
  R.centre = V ? through(V.path) : () => 0;   // (the middle of the way down: w, at s)

  // Each jump: a ramp curving up from the slope until its lip is nearly level, wide enough to aim
  // for, with a steep back face. You fly off the lip and come down on the open slope below, softly
  // if it matches your fall. (K: how far the ramp has to turn up from the slope's own fall; H: how
  // high that puts the lip above the slope.)
  R.kickers = course.kickers.map((k) => {
    const [lx, ly] = R.at(k.at, k.across), fall = (land(lx + dx, ly + dy) - land(lx - dx, ly - dy)) / 2, K = k.lipSlope - fall;
    return { ...k, x: lx, y: ly, K, H: (K * k.ramp) / 2 };
  });
  const bumpOf = (k, s, w) => {
    const u = s - k.at, a = Math.abs(w - k.across);
    if (u < -k.ramp || u > k.back || a > k.half + k.edge) return 0;
    return (u <= 0 ? (k.K * (u + k.ramp) ** 2) / (2 * k.ramp) : k.H * (1 - u / k.back) ** 2) * (1 - smooth(k.half, k.half + k.edge, a));
  };
  R.bump = (x, y) => { const { s, w } = R.frame(x, y); let h = 0; for (const k of R.kickers) h = Math.max(h, bumpOf(k, s, w)); return h; };

  // Deep powder (0 to 1) down the face, fading out above the start, below the last of the slope and
  // off to the sides. The run-in to each jump is groomed, back to ordinary snow, so the ramp rises
  // out of it cleanly and throws you instead of tripping you at its foot.
  const P = course.powder;
  R.powder = (x, y) => {
    const { s, w } = R.frame(x, y), a = Math.abs(w);
    if (s < P.from[0] || s > P.to[1] || a > P.side[1]) return 0;
    let deep = smooth(...P.from, s) * (1 - smooth(...P.to, s)) * (1 - smooth(...P.side, a));
    for (const k of R.kickers) deep *= 1 - smooth(k.at - k.groom, k.at - k.groom + 30, s) * (1 - smooth(k.at + k.back + 2, k.at + k.back + 12, s)) * (1 - smooth(k.half + 3, k.half + 8, Math.abs(w - k.across)));
    return deep;
  };

  // ---------- what everything else asks of it ----------
  L.landHeight = land;                                           // (without the jumps, or the ravine)
  const cut = L.ravine = V ? { ...V, ...carve(V, R, land) } : null;
  L.terrainHeight = (x, y) => (cut?.inside(x, y) ? cut.height(x, y) : land(x, y)) + R.bump(x, y);
  L.rockAt = (x, y) => (cut?.inside(x, y) ? cut.rock(x, y) : 0);   // (bare rock underfoot: 0 to 1)
  L.groundSurface = L.topSurface = L.terrainHeight;
  L.surfaces = (x, y) => [L.terrainHeight(x, y)];
  // What stands in the way, by 8 m squares: each { x, y, z, r: how near is a hit, h: how tall,
  // trunk: how near he can stand, canopy }. (scenery.js puts the trees and the poles in.)
  const cells = new Map(), NONE = [];
  L.addObstacle = (o) => {
    const reach = o.r + 1;
    for (let i = Math.floor((o.x - reach) / 8); i <= Math.floor((o.x + reach) / 8); i++) for (let j = Math.floor((o.y - reach) / 8); j <= Math.floor((o.y + reach) / 8); j++) {
      const k = `${i},${j}`; if (cells.has(k)) cells.get(k).push(o); else cells.set(k, [o]);
    }
  };
  L.obstaclesNear = (x, y) => cells.get(`${Math.floor(x / 8)},${Math.floor(y / 8)}`) ?? NONE;
  L.slopeAt = (x, y) => Math.hypot(L.terrainHeight(x + 0.5, y) - L.terrainHeight(x - 0.5, y), L.terrainHeight(x, y + 0.5) - L.terrainHeight(x, y - 0.5));
  // How deep the snow lies (m): deep down the run, packed hard on a jump (so its shape is crisp),
  // easing out into the powder round it.
  const OPEN = 0.4;
  L.snowDepthAt = (x, y) => {
    const b = R.bump(x, y);
    if (b > 0) return OPEN - 0.3 * smooth(0, 0.6, b);
    if (cut?.inside(x, y)) return cut.snow(x, y);
    return OPEN + (P.depth - OPEN) * R.powder(x, y);
  };
  // The rails: each a straight line from (x, y, z) at its upper end, along (dx, dy), falling `slope` a
  // metre over its `len`. z is its top, where the skis go.
  R.rails = (course.rails ?? []).map((r) => {
    const [x, y] = R.at(r.at, R.centre(r.at) + r.across), dir = R.heading + ((r.turn ?? 0) * Math.PI) / 180, rx = Math.cos(dir), ry = Math.sin(dir);
    const ex = x + rx * r.len, ey = y + ry * r.len, top = (a, b) => L.terrainHeight(a, b) + L.snowDepthAt(a, b), z = top(x, y) + r.up[0], slope = (top(ex, ey) + r.up[1] - z) / r.len;
    return { ...r, x, y, z, dir, dx: rx, dy: ry, slope };
  });
  return L;
}
