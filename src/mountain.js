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
//   trees     the forest: how many, how wide a way it leaves for the run (clear: metres each side
//             of the line), the band of it (from s to s, side: metres out) whose trees he can ski
//             into, and a view kept open through it (from one point to another)
//   banner    the sign across the run
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };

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
  const R = L.run = { len, top: course.start, finish: course.finish, bounds: course.bounds, heading: Math.atan2(dy, dx) };   // (heading: downhill)
  R.frame = (x, y) => ({ s: (x - ax) * dx + (y - ay) * dy, w: -(x - ax) * dy + (y - ay) * dx });
  R.at = (s, w = 0) => [ax + dx * s - dy * w, ay + dy * s + dx * w];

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
  L.landHeight = land;                                           // (without the jumps)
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
  const OPEN = 0.4;
  L.snowDepthAt = (x, y) => {
    const b = R.bump(x, y);
    if (b > 0) return OPEN - 0.3 * smooth(0, 0.6, b);
    return OPEN + (P.depth - OPEN) * R.powder(x, y);
  };
  return L;
}
