// The mountain and the run down it, built from a course file (courses/*.json).
//
// Course coordinates: x east, y north, z up, in metres. Along the run, s is metres down it from the
// top of its line and w metres across it (+ to the skier's left).
//
//   mountain  the peak: where it is, how high, how far it spreads and how sharply it rises, and
//             the level shelf cut into its summit
//   line      the way down: straight, from one point (s = 0) to another; or winding, { from,
//             heading (degrees, anticlockwise from east), legs }, each leg [length] straight on or
//             [radius, degrees] round a turn (+ to the left)
//   track     (for a winding line) the banked track cut along it: a flat floor (metres each side of
//             the line), and round the outside of each turn a wall curving up (wall: its radius) to
//             a lip (metres out from the floor), all cut a little into the hill (sink)
//   start     where he sets off (s), and finish, where the slope runs out onto the flat
//   bounds    how far he may go before he's brought back to the top
//   powder    how deep the deep snow is, and where it fades in and out
//   kickers   the jumps, each a ramp curving up out of the slope to its lip (at: s, across: w)
//   trees     the forest: how many, how wide a way it leaves for the run (clear: metres each side
//             of the line), the band of it (from s to s, side: metres out) whose trees he can ski
//             into, and a view kept open through it (from one point to another); and woods, thicker
//             ones along the track (gap: about how far apart, deep: how far out they go)
//   banner    the sign across the run
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };

export function buildMountain(course) {
  const M = course.mountain, [px, py] = M.peak, S = M.shelf;
  const L = { course };

  // The bare mountain, before anything's built on it.
  const bare = (x, y) => {
    let h = M.height * Math.pow(Math.max(0, 1 - Math.hypot(x - px, y - py) / M.radius), M.steepness);
    if (S) { const d = Math.hypot(x - S.at[0], y - S.at[1]); if (d < S.outer) { const u = smooth(S.inner, S.outer, d); h = S.z * (1 - u) + h * u; } }
    return h;
  };

  // ---------- the run ----------
  const line = course.line.legs ? windingLine(course.line) : straightLine(course.line);
  const R = L.run = { ...line, top: course.start, finish: course.finish, bounds: course.bounds };   // (len, frame, at, headingAt)
  const track = course.track ? buildTrack(R, course.track, bare) : null;
  R.track = track;
  const land = track ? track.height : bare;

  // Each jump: a ramp curving up from the slope until its lip is nearly level, wide enough to aim
  // for, with a steep back face. You fly off the lip and come down on the open slope below, softly
  // if it matches your fall. (K: how far the ramp has to turn up from the slope's own fall; H: how
  // high that puts the lip above the slope.)
  R.kickers = course.kickers.map((k) => {
    const [lx, ly] = R.at(k.at, k.across), h = R.headingAt(k.at), dx = Math.cos(h), dy = Math.sin(h), fall = (land(lx + dx, ly + dy) - land(lx - dx, ly - dy)) / 2, K = k.lipSlope - fall;
    return { ...k, x: lx, y: ly, heading: h, K, H: (K * k.ramp) / 2 };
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
    if (track) deep *= 1 - track.packed(s, w);
    return deep;
  };

  // ---------- what everything else asks of it ----------
  L.landHeight = land;                                           // (without the jumps)
  // How far he's in a banked track (0 to 1): there the wall itself turns him (skis.js).
  L.bermAt = track ? (x, y) => { const { s, w } = R.frame(x, y); return track.packed(s, w); } : () => 0;
  L.terrainHeight = (x, y) => land(x, y) + R.bump(x, y);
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
  const OPEN = 0.4, PACKED = 0.1;
  L.snowDepthAt = (x, y) => {
    const b = R.bump(x, y);
    if (b > 0 && !track) return OPEN - 0.3 * smooth(0, 0.6, b);
    const d = OPEN + (P.depth - OPEN) * R.powder(x, y);
    if (!track) return d;
    const { s, w } = R.frame(x, y); return d + (PACKED - d) * track.packed(s, w);   // (the track, jumps and all, is packed hard)
  };
  return L;
}

// ---------- the line ----------
// Each kind: { len, frame(x, y) -> { s, w }, at(s, w) -> [x, y], headingAt(s) }. (Straight on past
// both ends.)
function straightLine([[ax, ay], [bx, by]]) {
  const len = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / len, dy = (by - ay) / len, heading = Math.atan2(dy, dx);
  return {
    len, headingAt: () => heading,
    frame: (x, y) => ({ s: (x - ax) * dx + (y - ay) * dy, w: -(x - ax) * dy + (y - ay) * dx }),
    at: (s, w = 0) => [ax + dx * s - dy * w, ay + dy * s + dx * w],
  };
}

function windingLine({ from, heading, legs, ease = 14 }) {
  // How sharply it bends (1/radius, + to the left) at every metre, eased in and out of each turn.
  const sharp = [];
  for (const [a, deg] of legs) {
    const n = Math.round(deg === undefined ? a : a * Math.abs(deg) * Math.PI / 180);
    for (let i = 0; i < n; i++) sharp.push(deg === undefined ? 0 : (deg * Math.PI / 180) / n);
  }
  const len = sharp.length, K = new Float64Array(len + 1), X = new Float64Array(len + 1), Y = new Float64Array(len + 1), H = new Float64Array(len + 1);
  for (let i = 0; i <= len; i++) { let sum = 0, all = 0; for (let j = -ease; j <= ease; j++) { const u = 1 - Math.abs(j) / (ease + 1); sum += u * (sharp[i + j] ?? 0); all += u; } K[i] = sum / all; }
  X[0] = from[0]; Y[0] = from[1]; H[0] = heading * Math.PI / 180;
  for (let i = 1; i <= len; i++) {
    H[i] = H[i - 1] + (K[i - 1] + K[i]) / 2;
    const h = (H[i - 1] + H[i]) / 2; X[i] = X[i - 1] + Math.cos(h); Y[i] = Y[i - 1] + Math.sin(h);
  }
  // Which metre of it is nearest: a table for every 8 m square round about, then a walk from there.
  const C = 8, PAD = 200, x0 = Math.min(...X) - PAD, y0 = Math.min(...Y) - PAD, nx = Math.ceil((Math.max(...X) + PAD - x0) / C), ny = Math.ceil((Math.max(...Y) + PAD - y0) / C);
  const near = new Uint16Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * C, y = y0 + (j + 0.5) * C; let best = Infinity;
    for (let k = 0; k <= len; k += 4) { const d = (X[k] - x) ** 2 + (Y[k] - y) ** 2; if (d < best) { best = d; near[j * nx + i] = k; } }
  }
  const cell = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v / C)));
  let lx = NaN, ly = NaN, last = null;   // (asked for the same spot several times running)
  const frame = (x, y) => {
    if (x === lx && y === ly) return last;
    let i = near[cell(y - y0, ny) * nx + cell(x - x0, nx)], d = (X[i] - x) ** 2 + (Y[i] - y) ** 2;
    for (;;) {
      const a = i > 0 ? (X[i - 1] - x) ** 2 + (Y[i - 1] - y) ** 2 : Infinity, b = i < len ? (X[i + 1] - x) ** 2 + (Y[i + 1] - y) ** 2 : Infinity;
      if (a < d && a <= b) { i--; d = a; } else if (b < d) { i++; d = b; } else break;
    }
    // Then exactly: along the arc through that metre, to where the line is square to (x, y).
    const k = K[i]; let s = 0, w = 0;
    for (let n = 0; n < 3; n++) {
      const h = H[i] + k * s, c = Math.cos(h), q = Math.sin(h), hm = H[i] + k * s / 2, ex = x - X[i] - Math.cos(hm) * s, ey = y - Y[i] - Math.sin(hm) * s;
      w = -ex * q + ey * c; if (n < 2) s += (ex * c + ey * q) / Math.max(0.2, 1 - k * w);
      if (i > 0 && i < len) s = Math.max(-1, Math.min(1, s));
    }
    lx = x; ly = y;
    return (last = { s: i + s, w });
  };
  const mid = (A, s) => { const i = Math.max(0, Math.min(len - 1, Math.floor(s))), u = Math.max(0, Math.min(1, s - i)); return A[i] * (1 - u) + A[i + 1] * u; };
  const headingAt = (s) => mid(H, s);
  return {
    len, frame, headingAt, bendAt: (s) => (s < 0 || s > len ? 0 : mid(K, s)),
    at: (s, w = 0) => { const h = headingAt(s), over = s < 0 ? s : s > len ? s - len : 0; return [mid(X, s) + Math.cos(h) * over - Math.sin(h) * w, mid(Y, s) + Math.sin(h) * over + Math.cos(h) * w]; },
  };
}

// ---------- the banked track ----------
// A trough cut down the line. Its floor is level across, whatever the hill does beside it; round
// the outside of each turn the snow curves up into a wall (a berm), the steeper the farther up it
// you ride, so the faster you come the higher you're carried; then over the lip and back to the
// hill. The sharper the turn the higher the wall; along the straights there's only a low bank.
function buildTrack(R, T, bare) {
  const n = R.len, z = new Float64Array(n + 1), FULL = 1 / 24, LOW = 0.14, INNER = 4;   // (FULL: a bend this sharp has the whole wall)
  const raw = Array.from({ length: n + 1 }, (_, i) => bare(...R.at(i)));
  for (let i = 0; i <= n; i++) { let sum = 0, all = 0; for (let j = -20; j <= 20; j++) { const u = 1 - Math.abs(j) / 21; if (raw[i + j] === undefined) continue; sum += u * raw[i + j]; all += u; } z[i] = sum / all; }
  const floorAt = (s) => { const i = Math.max(0, Math.min(n - 1, Math.floor(s))); return z[i] + (z[i + 1] - z[i]) * (s - i); };
  const there = (s) => smooth(0, 25, s) * (1 - smooth(n - 45, n - 5, s));   // (it comes out of the hill at the top and runs out onto the flat)
  // The bank on one side (side: +1 his left, -1 his right) at s: how much of the wall, and how far out its lip.
  const bank = (s, side) => { const e = clamp01((-side * R.bendAt(s)) / FULL); return { much: LOW + (1 - LOW) * e, lip: T.floor + INNER + (T.lip - INNER) * e, e }; };
  const section = (s, w) => {
    const { much, lip, e } = bank(s, w < 0 ? -1 : 1), a = Math.abs(w), u = Math.max(0, Math.min(a, lip) - T.floor);
    let h = (much * u * u) / (2 * T.wall);
    if (a > lip) h += ((much * u) / T.wall) * 1.2 * (1 - Math.exp((lip - a) / 1.2));   // (rounded over)
    return { h, lip, out: 9 + 5 * e };
  };
  return {
    floor: T.floor, bank,
    reach: T.floor + T.lip + 15,
    packed: (s, w) => { const a = Math.abs(w); if (a > T.floor + T.lip + 4 || s < 0 || s > n) return 0; return there(s) * (1 - smooth(1.4, 3.4, a - bank(s, w < 0 ? -1 : 1).lip)); },
    height: (x, y) => {
      const { s, w } = R.frame(x, y), a = Math.abs(w), h0 = bare(x, y);
      if (a > T.floor + T.lip + 15 || s <= 0 || s >= n) return h0;
      const { h, lip, out } = section(s, w), k = there(s) * (1 - smooth(lip + 0.6, lip + 0.6 + out, a));
      return k > 0 ? h0 + (floorAt(s) - T.sink + h - h0) * k : h0;
    },
  };
}
