// The mountain and the run down it, built from a course file (courses/*.json).
//
// Course coordinates: x east, y north, z up, in metres. Along the run, s is metres down it from the
// top of its line and w metres across it (+ to the skier's left).
//
//   mountain  the peak: where it is, how high, how far it spreads and how sharply it rises, and
//             the level shelf cut into its summit; crags: how many rocks stick out of it, off to the sides
//   line      the way down: straight, from one point (s = 0) to another; or winding, { from,
//             heading (degrees, anticlockwise from east), legs }, each leg [length] straight on or
//             [radius, degrees] round a turn (+ to the left)
//   track     (for a winding line) the banked track cut along it: a flat floor (metres each side of
//             the line), and round the outside of each turn a wall curving up (wall: its radius) to
//             a lip (metres out from the floor), all cut a little into the hill (sink); rolls,
//             humps across the straights that throw him (at: s, long and high in metres)
//             (full: a turn of this radius, or sharper, gets the whole wall)
//             slicks: sheet ice, [{ from, to (s), across: [from, to] (w) }]; slippery: his skis can swing round and spin him on ice
//   falls     what comes down across the track as he gets there: walls of snow, dead trees (topple.js)
//   traps     contraptions along the way: a crowd of snowmen, swinging baubles, poles going round, three walls of snow of which
//             two are ice, jaws, snow cannons, and a giant whose head comes after him (traps.js)
//   signs     more banners, across it: { at, text, half: how far out its posts are }
//   race      { field }: how many Hoos race him down it, side by side from a gate at the start (race.js)
//   start     where he sets off (s), and finish, where the slope runs out onto the flat
//   search    true (or how: search.js): after a fall he has to walk to one of his skis or poles before he can clip in again (search.js)
//   bounds    how far he may go before he's brought back to the top
//   powder    how deep the deep snow is, and where it fades in and out; drag: how hard it is to plough through
//             (/m, for each metre deeper than 0.4), if it is
//   park      a wide lane packed hard for tricks (half: metres each side of the line); a course with
//             one is scored
//   pipe      a halfpipe in a park: floor and lip are distances from the centre; the walls rise
//             by height from floor to lip and run out over the 60 metres after end
//   kickers   the jumps, each a ramp curving up out of the slope to its lip (at: s, across: w);
//             with a deck, a table: level on past the lip, then a landing ramp (run: how long); flags: false,
//             none at its lip
//   rails     things to slide along: { kind: 'rail' (steel) or 'log', at, across (its upper end), len,
//             up: how high each end's top stands over the snow, turn: degrees off the way down }.
//             In a park they're another sort (rails.js), each from at down the line for len metres: how
//             high it stands over the snow (up: from its start to its end, evenly spaced), ramp: how
//             long a ramp up to it (0: none), box: a wide flat one
//   ravine    a gorge cut into the mountain, see carve() below. Down it, `across` is measured from
//             the middle of its winding floor. (Not together with a track or a park.)
//   trees     the forest: glades, trees standing on a ravine's floor ({ from, to, gap: about how far apart; ways: [[[s, across]]], and room: how far each side of those there are none; out: how far
//             out they go, if it's past the edges of the floor });
//             how many, how wide a way it leaves for the run (clear: metres each side of the line, or [[s, metres]]), the band of it (from s to s, side: metres out) whose trees he can ski
//             into, and a view kept open through it (from one point to another); and woods, thicker
//             ones along the track (gap: about how far apart, deep: how far out they go); rooms, places where they
//             stand farther back ([from, to, how far out])
//   banner    the sign across the run
//   light     what the day's like there, if it's not the usual clear one (main.js, MODES; shine: the sky as ice reflects it)
//   camera    { tilt }: how far the camera rises with the slope as he skis (0 to 1), to see over the
//             edge of it to what's in the way
import { snowLayers } from './snow/layers.js';
import { buildFace } from './face.js';
import { buildMassif } from './massif.js';

const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
// A smooth way through [s, value] points, level at each of them.
const through = (pts) => {
  const n = pts.length, S = Float64Array.from(pts, (p) => p[0]), V = Float64Array.from(pts, (p) => p[1]);
  let i = 1, was = NaN, is = 0;   // (asked for the same place, or one near it, many times running)
  return (s) => {
    if (s === was) return is;
    was = s;
    if (s <= S[0]) return (is = V[0]);
    if (!(s < S[n - 1])) return (is = V[n - 1]);
    if (s < S[i - 1]) i = 1; while (s >= S[i]) i++;
    return (is = V[i - 1] + (V[i] - V[i - 1]) * smooth(S[i - 1], S[i], s));
  };
};
// Smooth noise, 0 to 1.
// (Its sines are the slow part, and the same few corners are asked for over and over: the latest are kept.)
const KEPT = 1 << 14, HI = new Int32Array(KEPT).fill(0x7fffffff), HJ = new Int32Array(KEPT), HV = new Float64Array(KEPT);
const h2 = (i, j) => {
  const k = (Math.imul(i, 73) + Math.imul(j, 1181)) & (KEPT - 1); if (HI[k] === i && HJ[k] === j) return HV[k];
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; HI[k] = i; HJ[k] = j; return (HV[k] = s - Math.floor(s));
};
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
};

// A ravine cut into the bare mountain (land), winding down it.
//
//   path     its floor's middle, [s, w] points: it swings from one to the next
//   depth    how deep the floor lies under the mountainside, [s, metres] points (0: open slope)
//   half     how far the floor reaches each side of its middle, [s, metres] points
//   drops    cliffs across the floor: { at, height, run: how long the ground flattens out before it, deep: how
//            much more snow has drifted in below it }. The floor stands a little proud before each one and lies low
//            after it. (height: a number; or [across, metres] points, higher in one place than another)
//   ledges   rocks to jump off, a few metres wide: { at, across, half, height, run }: snow banked up behind each, and
//            a face in front
//   gaps     crevasses right across, to be jumped: { at, wide, deep, back: how far above it he's put after a fall into it, for a run at it (8), up: how far the snow curls up to its near lip, over
//            `run` metres, fall: how much lower the far side lies }
//            (proud: how much of its height it stands up by, 0.4 if it's not given. keep: what it drops isn't made good further on: he comes down on a slope as steep as the hill.
//            ease: [from, to], how far below it that's made good, if not over the usual 30 to 80 m)
//   ridge    where the way down is the crest of a ridge instead, with a chasm down either side of it: how deep they are,
//            [s, metres] points (0: none)
//   spines   ribs of snow running down the floor, sharp along their tops, a hollow between each and the next: how high,
//            [s, metres] points; and how far apart (every)
//   glacier  true: its crevasses are cut through ice, not rock. seracs: towers of ice standing on it, [s, across, how big]
//   roof     where it's roofed over with a glacier's ice, a tunnel: { from, to, high: above the floor }
//   lips     snow the wind has built out over nothing, from the edge of a ridge or the rim of a wall; bridges, snow
//            across a crevasse. Both can break: see snow/lips.js
//   rolls    how high the snow lies in pillows, soft lumps some 11 m apart, [s, metres] points
//   snow     how deep the snow on the floor is, [s, metres] points (0.4 all the way down, if it's not given)
//   ice      where it's blown and frozen hard: { from, to }, in patches across the floor
//            (or all of it, a sheet this many metres each side of `across`: sheet; ragged: how uneven its edges are, 0 to 1, with snow lying on it here and there)
//   rocks    boulders on the floor: [s, across, radius]
//   band     how much of the mountain is worked out finely: { from, to (s), side (metres) }
//   face     a mountain face to find a way down, not sunk into it at all: cliffs, chasms, rubble, and the ways through them (face.js)
//
// The floor curls up at its edges into banks he can ride; above them it's cliff, in ledges, to the rim.
// All of it is worked out once, on a grid CELL apart, and read back from there between the points: so
// what he skis on is exactly what the snow map (gpusnow.js) draws. Returns { inside, height, snow, rock, ice }.
const CELL = 0.5, BANK = 3, BANK_UP = 0.2, CLIFF = 2.6;
// (open: how far a place beyond its sides is still on the same face, 0 to 1; there it goes on as it does here, but isn't cut into it, nor kept.)
// dug: those grids, if they've been worked out already (dig.js); false: leave them be, they're wanted a few rows at a time (`dig`).
function carve(V, R, land, logs, id, open = null, dug = null) {
  const depth = through(V.depth), half = through(V.half), B = V.band, rolls = through(V.rolls ?? [[0, 0]]), lies = through(V.snow ?? [[0, 0.4]]);
  const face = V.face ? buildFace({ ...V.face, mid: (s) => R.centre(s), open: open && ((s, w) => open(...R.at(s, w))) }, id, noise, B.side, B.to) : null;
  const drops = V.drops.map((d) => {
    const w = R.centre(d.at), t = (R.centre(d.at + 0.5) - R.centre(d.at - 0.5)), n = Math.hypot(1, t);
    return { ...d, high: typeof d.height === 'number' ? () => d.height : through(d.height), u: (s, a) => ((s - d.at) + (a - w) * t) / n };   // (metres past its lip, which lies square across the way down)
  });
  // How each drop shifts the floor: up to 40% of it by the lip, all of it down the face, and what's
  // left made good further on, well after he has landed on the slope below.
  const step = (d, u, h, p = d.proud ?? 0.4) => (u < -d.run ? 0 : u <= 0 ? p * h * ((u + d.run) / d.run) ** 2 : u < 1 ? h * (p - u) : (p - 1) * h * (d.keep ? 1 : 1 - smooth(...(d.ease ?? [30, 80]), u)));
  const gaps = (V.gaps ?? []).map((g) => { const w = R.centre(g.at), t = R.centre(g.at + 0.5) - R.centre(g.at - 0.5), n = Math.hypot(1, t); return { ...g, u: (s, a) => ((s - g.at) + (a - w) * t) / n }; });
  // What a crevasse does to the floor (up to its lip, and lower beyond, made good further on), and the cut itself.
  const lipped = (g, u) => (u < -g.run ? 0 : u <= 0 ? g.up * ((u + g.run) / g.run) ** 2 : u < g.wide / 2 ? g.up : -g.fall * (1 - smooth(20, 70, u - g.wide)));
  const slot = (g, u, w) => g.deep * smooth(0, 0.9, u) * (1 - smooth(g.wide - 0.9, g.wide, u)) * (1 - smooth(B.side - 6, B.side, Math.abs(w)));
  const ledges = (V.ledges ?? []).map((l) => ({ ...l, w: R.centre(l.at) + l.across }));
  const ledge = (l, s, w) => { const u = s - l.at, a = Math.abs(w - l.w); return u < -l.run || u > 0.8 || a > l.half + 1.2 ? 0 : l.height * (u <= 0 ? ((u + l.run) / l.run) ** 2 : 1 - u / 0.8) * (1 - smooth(l.half, l.half + 1.2, a)); };
  // The chasms either side of a ridge: down from its edge (t: metres out from that), across their floor, and up the far wall.
  const crest = through(V.ridge ?? [[0, 0]]), ribs = through(V.spines?.high ?? [[0, 0]]), RIDGE = 1.75, CHASM = 14;
  const chasm = (t, F) => { if (t <= 0) return 0; const foot = F / RIDGE + 1, u = t - foot - CHASM; return -F * (t < foot ? smooth(-foot * 0.25, foot, t) * 1.0 - smooth(-foot * 0.25, foot, 0) * (1 - t / foot) : 1) + (u > 0 ? CLIFF * u + 0.55 * Math.sin(CLIFF * u * 1.5) : u > -5 ? 0.06 * (u + 5) ** 2 : 0); };
  const rib = (s, a) => 1 - Math.abs(Math.sin((Math.PI * (a + 1.1 * Math.sin(s * 0.045) + 0.5 * Math.sin(s * 0.13 + 2))) / V.spines.every));
  const pillow = (x, y) => noise(x / 5.6 + 11, y / 5.6) + 0.5 * noise(x / 3.1, y / 3.1 + 23) - 0.75;
  // (No pillows along a log, nor on the way to it, or he'd be thrown over it.)
  const calm = logs.map((r) => { const [x, y] = R.at(r.at, R.centre(r.at) + r.across), dir = R.headingAt(r.at) + ((r.turn ?? 0) * Math.PI) / 180; return { x, y, dx: Math.cos(dir), dy: Math.sin(dir), len: r.len }; });
  const smoothBy = (x, y) => { let k = 1; for (const r of calm) { const u = (x - r.x) * r.dx + (y - r.y) * r.dy, a = Math.abs((y - r.y) * r.dx - (x - r.x) * r.dy); if (a < 6 && u > -24 && u < r.len + 14) k = Math.min(k, Math.max(smooth(2, 6, a), 1 - smooth(-24, -14, u) * (1 - smooth(r.len + 4, r.len + 14, u)))); } return k; };
  // How icy it is, 0 to 1.
  const frozen = (x, y, s, a, w) => {
    if (!V.ice) return 0; let k = 0, sheet = 0;
    for (const z of V.ice ?? []) { const here = smooth(z.from, z.from + 12, s) * (1 - smooth(z.to - 10, z.to, s)); if (z.ragged) { const g = z.ragged, q = w - z.across + 26 * (noise(x / 24 + 7, y / 24) - 0.5) * g, e = s + 44 * (noise(x / 15, y / 60 + 3) - 0.5) * g; sheet = Math.max(sheet, smooth(z.from, z.from + 9, e) * (1 - smooth(z.to - 9, z.to, e)) * (1 - smooth(z.sheet - 2.5, z.sheet + 1.5, Math.abs(q) + 7 * (noise(x / 5 + 5, y / 9) - 0.5) * g)) * (1 - 0.85 * smooth(0.66, 0.78, 0.7 * noise(x / 6 + 31, y / 17) + 0.3 * noise(x / 2.1, y / 5)))); }
      else if (z.sheet) sheet = Math.max(sheet, here * (1 - smooth(z.sheet - 3, z.sheet + 1.5, Math.abs(w - z.across) + 3 * (noise(x / 7 + 5, y / 7) - 0.5)))); else k = Math.max(k, here); }
    return Math.max(sheet, k && k * (1 - smooth(half(s) - 1, half(s) + 2, a)) * smooth(0.18, 0.42, 0.7 * noise(x / 4.5, y / 11) + 0.3 * noise(x / 1.6 + 9, y / 4)));
  };
  const shape = (x, y) => {
    const { s, w } = R.frame(x, y), D = depth(s), top = land(x, y);
    if (D <= 0.01) return top;
    if (face) { const a = w - R.centre(s), soft = rolls(face.down(s, a)) * (1 - smooth(B.side - 30, B.side - 5, Math.abs(w))) * smooth(B.from, B.from + 25, s); return top + (face.lift(s, a) + (soft && soft * pillow(x, y))) * smooth(B.from, B.from + 30, s) * (1 - smooth(B.to - 45, B.to, s)) - face.cut(s, a); }
    const c = R.centre(s), tilt = Math.hypot(1, R.centre(s + 0.5) - R.centre(s - 0.5));
    let floor = land(...R.at(s, c)) - D;
    for (const d of drops) { const u = d.u(s, w); if (u > -d.run && (d.keep || u < (d.ease?.[1] ?? 80))) floor += step(d, u, d.high(w - c)); }
    for (const l of ledges) floor += ledge(l, s, w);
    let cut = 0; for (const g of gaps) { const u = g.u(s, w + 0.5 * Math.sin(w * 0.31) + 0.35 * Math.sin(w * 0.83 + 1)); floor += lipped(g, g.u(s, w)); cut += slot(g, u, w); }
    const soft = rolls(s); if (soft) floor += soft * pillow(x, y) * smoothBy(x, y);
    const rise = ribs(s); if (rise) floor += rise * rib(s, w - c) * (1 - smooth(half(s) - 3, half(s), Math.abs(w - c)));
    // Out from the edge of the floor (which wanders): the bank, then the cliff.
    const F = crest(s), t = Math.abs(w - c) / tilt - half(s) - (F ? lerp(2.4, 0.7, smooth(0, 3, F)) : 2.4) * noise(x / 9, y / 9);
    let up = 0;
    if (t > BANK) { const h = CLIFF * (t - BANK); up = BANK_UP * BANK * BANK + h + 0.55 * Math.sin(h * 1.5) + (noise(x / 2.3 + 40, y / 2.3) - 0.5) * 1.6 * smooth(0, 3, h); } else if (t > 0) up = BANK_UP * t * t;
    if (F) { up = lerp(up, chasm(t, F), smooth(0, 1.5, F)); floor -= 0.035 * Math.min(Math.abs(w - c) / tilt, half(s)) ** 2 * smooth(0, 6, F); }   // (a ridge's crest is rounded: it tips him off it)
    // (The rim, rounded off.)
    const wall = floor + up, k = 1.2 * smooth(0, 1.5, D) + 0.01, q = clamp01(0.5 + (top - wall) / (2 * k));
    return top + (wall - top) * q - k * q * (1 - q) - cut;
  };
  const ends = [B.from, B.to].flatMap((s) => [-B.side, B.side].map((w) => R.at(s, w)));
  const lo = (k) => Math.floor(Math.min(...ends.map((p) => p[k]))), hi = (k) => Math.ceil(Math.max(...ends.map((p) => p[k])));
  const x0 = lo(0), y0 = lo(1), nx = (hi(0) - x0) / CELL + 1, ny = (hi(1) - y0) / CELL + 1;
  const icy = !!(V.glacier || V.face?.chasms?.some((g) => g.ice));   // (then there's a crevasse's sheer sides to know of as well)
  // (On a face, off to the sides, every other point will do, and what's between them is halfway between: nobody skis there, and there's a lot of it.)
  const offMiddle = (x, y) => { const f = R.frame(x, y); return f.w - R.centre(f.s); }, FINE = 62;
  // Rows `from` up to `to` of the grid: { H: how high, D: how deep in snow, K: bare rock, I: ice, W: sheer ice, U: rubble }. Each row comes out the same whoever works it out, and with whichever others.
  const dig = (from, to) => {
    // (To know how steep a row is takes the ones next to it; and some are only halfway between those.)
    const j0 = Math.max(0, from - 3), j1 = Math.min(ny, to + 3), lo = (k) => Math.max(0, from - k), hi = (k) => Math.min(ny, to + k), N = (j1 - j0) * nx, new32 = () => new Float32Array(N);
    const H = new32(), D = new32(), K = new32(), I = new32(), W = icy ? new32() : null, U = face ? new32() : null, near = face ? new Uint8Array(N) : null;
    if (face) for (let j = j0, q = 0; j < j1; j++) for (let i = 0; i < nx; i++, q++) near[q] = (!(i & 1) && !(j & 1)) || i === nx - 1 || j === ny - 1 || Math.abs(offMiddle(x0 + i * CELL, y0 + j * CELL)) < FINE ? 1 : 0;
    const fine = (i, j) => !face || near[(j - j0) * nx + i] === 1;
    const between = (A, i, j) => { const a = i & 1, b = j & 1, q = (j - j0) * nx + i; return a && b ? (A[q - nx - 1] + A[q - nx + 1] + A[q + nx - 1] + A[q + nx + 1]) / 4 : a ? (A[q - 1] + A[q + 1]) / 2 : (A[q - nx] + A[q + nx]) / 2; };
    for (let j = j0; j < j1; j++) for (let i = 0; i < nx; i++) if (fine(i, j)) H[(j - j0) * nx + i] = shape(x0 + i * CELL, y0 + j * CELL);
    if (face) for (let j = lo(2); j < hi(2); j++) for (let i = 0; i < nx; i++) if (!fine(i, j)) H[(j - j0) * nx + i] = between(H, i, j);
    // Snow lies where it isn't too steep to (deep below each drop, where it has drifted; thin at its
    // lip); the rest is bare rock.
    for (let j = lo(1); j < hi(1); j++) for (let i = 0; i < nx; i++) {
      if (!fine(i, j)) continue; const k = (j - j0) * nx + i, x = x0 + i * CELL, y = y0 + j * CELL, { s, w } = R.frame(x, y);
      const at = (a, b) => H[(Math.min(ny - 1, Math.max(0, j + b)) - j0) * nx + Math.min(nx - 1, Math.max(0, i + a))];
      const steep = Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)) / (2 * CELL);
      K[k] = depth(s) > 0.01 ? smooth(1.25, 1.7, steep + (noise(x / 1.7, y / 1.7) - 0.5) * 0.3) : 0;
      const a = Math.abs(w - R.centre(s));
      if (V.spines && a < half(s)) K[k] *= 1 - 0.95 * smooth(0, 1, ribs(s));   // (the snow clings to them)
      let deep = 0.4 + (lies(face ? face.down(s, w - R.centre(s)) : s) - 0.4) * (1 - smooth(half(s) + 1, half(s) + 5, a));
      for (const d of drops) { const u = d.u(s, w); if (a < half(s) + 4) deep += (d.deep ?? 0.55) * smooth(2, 7, u) * (1 - smooth(34, 48, u)); }
      if (face) { const r = U[k] = face.rubble(s, w - R.centre(s)); deep += face.drift(s, w - R.centre(s)); K[k] = Math.max(K[k] * (1 - 0.9 * face.clings(s, w - R.centre(s))), r, face.stony(s, w - R.centre(s))); }
      { const F = crest(s); if (F > 2) deep = Math.max(deep, 1.5 * smooth(half(s) + F * 0.25, half(s) + F * 0.5, a)); }   // (down in the chasms, drifts to land in)
      for (const l of ledges) { const u = s - l.at; if (Math.abs(w - l.w) < l.half + 2) deep += 0.4 * smooth(1, 4, u) * (1 - smooth(14, 22, u)) - (deep - 0.35) * smooth(-4, -1, u) * (1 - smooth(0, 1, u)); }
      const under = V.roof ? smooth(V.roof.from - 6, V.roof.from + 4, s) * (1 - smooth(V.roof.to - 1, V.roof.to + 3, s)) : 0;   // (in the tunnel the walls are ice too)
      if (under) K[k] *= 1 - under;
      I[k] = depth(s) > 0.01 ? frozen(x, y, s, a, w - R.centre(s)) * (1 - K[k]) : 0;
      if (under) I[k] = Math.max(I[k], under * smooth(half(s) - 0.5, half(s) + 1.5, a));
      // (The sides of a crevasse are the glacier's own ice.)
      if (W && face) { const k1 = face.icy(s, w - R.centre(s)); if (k1) { W[k] = k1 * K[k]; I[k] = Math.max(I[k], k1 * K[k]); K[k] *= 1 - k1; } }
      if (W) for (const g of gaps) { const u = g.u(s, w), k1 = smooth(-1.5, -0.5, u) * (1 - smooth(g.wide + 0.5, g.wide + 1.5, u)); if (k1 && a < half(s) + 8) { W[k] = Math.max(W[k], k1 * K[k]); I[k] = Math.max(I[k], k1 * K[k]); K[k] *= 1 - k1; } }
      D[k] = (deep + (0.14 - deep) * I[k]) * (1 - K[k]);
    }
    if (face) for (let j = from; j < to; j++) for (let i = 0; i < nx; i++) if (!fine(i, j)) { const k = (j - j0) * nx + i; K[k] = between(K, i, j); D[k] = between(D, i, j); if (K[k]) { const { s, w } = R.frame(x0 + i * CELL, y0 + j * CELL); U[k] = face.rubble(s, w - R.centre(s)); } }
    const out = {}; for (const [k, A] of Object.entries({ H, D, K, I, W, U })) out[k] = A && (N === (to - from) * nx ? A : A.slice((from - j0) * nx, (to - j0) * nx)); return out;
  };
  const { H, D, K, I, W, U } = dug ?? (dug === false ? {} : dig(0, ny));
  const read = (A) => (x, y) => {
    const u = (x - x0) / CELL, v = (y - y0) / CELL, i = Math.min(nx - 2, Math.floor(u)), j = Math.min(ny - 2, Math.floor(v)), a = u - i, b = v - j, q = j * nx + i;
    return (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + nx] * (1 - a) + A[q + nx + 1] * a) * b;
  };
  const x1 = x0 + (nx - 1) * CELL, y1 = y0 + (ny - 1) * CELL;
  // The tunnel: how high its roof hangs over (x, y), or null where there's none; and the glacier's top, over that.
  const T = V.roof, mid = (s) => land(...R.at(s, R.centre(s))) - depth(s);
  const roofOver = T ? (x, y, s = R.frame(x, y).s, w = R.frame(x, y).w) => {
    if (s < T.from || s > T.to) return null;
    const a = (w - R.centre(s)) / (half(s) + 5); if (Math.abs(a) > 1.6) return null;
    return mid(s) + T.high * (1 - 0.3 * a * a) + 1.5 * (noise(x / 5.5 + 3, y / 5.5) - 0.5) + 0.7 * (noise(x / 1.9, y / 1.9 + 8) - 0.5);
  } : () => null;
  return { dig, grids: { H, D, K, I, U }, face, roofOver, crest, x0, y0, s: CELL, nx, ny, half, depth, inside: (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1, height: read(H), snow: read(D), rock: read(K), ice: read(I), sheer: W ? read(W) : () => 0 };
}

// (dug: its ravine's grids, if they're ready: dig.js)
export function buildMountain(course, dug = null) {
  const M = course.mountain, [px, py] = M.peak, S = M.shelf;
  const L = { course }, lie = M.lie ? through(M.lie) : null;
  const massif = M.massif ? buildMassif(M, noise, course.ravine ? through(course.ravine.path) : () => 0, through(M.massif.run), M.massif.open && { left: through(M.massif.open.left), right: through(M.massif.open.right) }) : null;   // (a mountain with ridges, and lesser summits: massif.js)

  // The bare mountain, before anything's built on it.
  const bare = (x, y) => {
    const d = massif ? massif.far(x, y) : Math.hypot(x - px, y - py);
    let h = M.height * Math.pow(Math.max(0, 1 - d / M.radius), M.steepness);
    // (lie: where it bulges, or stands back: [how far from the peak, metres higher], for some way each side of the run.)
    if (lie) h += lie(d + 26 * (noise(x / 130, 8.2) - 0.5)) * (1 - smooth(170, 520, Math.abs(x - px)));
    if (massif) h += massif.rough(x, y, h, d);
    if (S) { const d = Math.hypot(x - S.at[0], y - S.at[1]); if (d < S.outer) { const u = smooth(S.inner, S.outer, d); h = S.z * (1 - u) + h * u; } }
    return h;
  };

  // ---------- the run ----------
  const line = course.line.legs ? windingLine(course.line) : straightLine(course.line);
  const R = L.run = { ...line, top: course.start, finish: course.finish, bounds: course.bounds };   // (len, frame, at, headingAt)
  const OPEN = 0.4, PACKED = 0.1;   // (how deep the snow lies: on the open hill, and packed hard)
  const track = course.track ? buildTrack(R, course.track, bare) : null;
  R.track = track;
  const park = R.park = course.park ?? null;
  // How far a spot is in packed snow, 0 to 1: the track, or the park's lane.
  const packed = track ? track.packed : park ? (s, w) => (1 - smooth(park.half - 1, park.half + 3, Math.abs(w))) * smooth(R.top - 40, R.top - 20, s) * (1 - smooth(R.finish + 20, R.finish + 50, s)) : null;
  // How far out the woods begin, on that side.
  R.edgeAt = (s, side) => (track ? track.bank(s, side).lip : park ? park.half + 2 : 0);
  const pipe = R.pipe = course.pipe ?? null;
  const land = track ? track.height : pipe ? buildPipe(R, pipe, bare) : bare;
  const V = course.ravine;
  R.centre = V ? through(V.path) : () => 0;   // (the middle of the way down: w, at s)

  // Each jump: a ramp curving up from the slope until its lip is nearly level, wide enough to aim
  // for, with a steep back face. You fly off the lip and come down on the open slope below, softly
  // if it matches your fall. (K: how far the ramp has to turn up from the slope's own fall; H: how
  // high that puts the lip above the slope.)
  R.kickers = course.kickers.map((k) => {
    const [lx, ly] = R.at(k.at, k.across), h = R.headingAt(k.at), dx = Math.cos(h), dy = Math.sin(h), fall = (land(lx + dx, ly + dy) - land(lx - dx, ly - dy)) / 2, K = k.lipSlope - fall;
    return { ...k, back: k.back ?? k.deck + k.run, x: lx, y: ly, heading: h, K, H: (K * k.ramp) / 2 };
  });
  // A park's rails, and the ramps up to them: a gentle rise that ends along the rail.
  // (Long enough, for how high it goes, that he stays on the snow at speed and skis straight on: a short one throws him over the rail.)
  R.rails = (park && course.rails ? course.rails : []).map((r) => {
    const [x, y] = R.at(r.at, r.across), heading = R.headingAt(r.at), hx = Math.cos(heading), hy = Math.sin(heading), up = r.up, n = up.length - 1;
    const over = (u) => { const q = Math.max(0, Math.min(1, u / r.len)) * n, i = Math.min(n - 1, Math.floor(q)); return n ? up[i] + (up[i + 1] - up[i]) * (q - i) : up[0]; };
    const z = (u) => land(x + hx * u, y + hy * u) + PACKED + over(u);
    return { ...r, x, y, heading, hx, hy, ramp: r.ramp ?? Math.sqrt(6 * r.up[0] / 0.026), half: r.box ? 0.3 : 0.06, z, slope: (u) => (z(u + 0.3) - z(u - 0.3)) / 0.6 };
  });
  const ramps = R.rails.filter((r) => r.ramp).map((r) => { const [x, y] = R.at(r.at - 0.4, r.across); return { at: r.at - 0.4, across: r.across, x, y, heading: r.heading, ramp: r.ramp, back: 0.5, half: 1.1, edge: 0.4, H: r.up[0] + 0.04, gentle: true }; });
  R.features = [...R.kickers, ...ramps];
  const bumpOf = (k, s, w) => {
    const u = s - k.at, a = Math.abs(w - k.across), past = k.deck ? k.deck + k.run : k.back;
    if (u < -k.ramp || u > past || a > k.half + k.edge) return 0;
    if (k.gentle && u <= 0) return k.H * smooth(-k.ramp, 0, u) * (1 - smooth(k.half, k.half + k.edge, a));
    if (k.deck && u > 0) return k.H * (1 - smooth(k.deck, past, u)) * (1 - smooth(k.half, k.half + k.edge, a));
    return (u <= 0 ? (k.K * (u + k.ramp) ** 2) / (2 * k.ramp) : k.H * (1 - u / k.back) ** 2) * (1 - smooth(k.half, k.half + k.edge, a));
  };
  R.bump = (x, y) => { const { s, w } = R.frame(x, y); let h = 0; for (const k of R.features) h = Math.max(h, bumpOf(k, s, w)); return h; };

  // Deep powder (0 to 1) down the face, fading out above the start, below the last of the slope and
  // off to the sides. The run-in to each jump is groomed, back to ordinary snow, so the ramp rises
  // out of it cleanly and throws you instead of tripping you at its foot.
  const P = course.powder;
  R.powder = (x, y) => {
    const { s, w } = R.frame(x, y), a = Math.abs(w);
    if (s < P.from[0] || s > P.to[1] || a > P.side[1]) return 0;
    let deep = smooth(...P.from, s) * (1 - smooth(...P.to, s)) * (1 - smooth(...P.side, a));
    for (const k of R.kickers) deep *= 1 - smooth(k.at - k.groom, k.at - k.groom + 30, s) * (1 - smooth(k.at + k.back + 2, k.at + k.back + 12, s)) * (1 - smooth(k.half + 3, k.half + 8, Math.abs(w - k.across)));
    if (packed) deep *= 1 - packed(s, w);
    return deep;
  };

  // ---------- what everything else asks of it ----------
  L.landHeight = land;                                           // (without the jumps, or the ravine)
  const cut = L.ravine = V ? { ...V, ...carve(V, R, land, L.course.rails ?? [], course.id, massif && M.massif.open ? massif.open : null, dug) } : null;
  // (The face a run's on goes on past the sides of what's worked out finely: its cliffs, its buttresses. Only to look at.)
  L.beyond = () => false; if (massif && M.massif.open) L.streaks = (x, y) => 0.55 * massif.streaks(x, y, land(x, y));
  if (cut?.face && massif && M.massif.open) {
    const B = V.band, W = cut.face.reach; L.beyond = (s, w) => s > B.from && s < B.to && Math.abs(w) > B.side - 0.01 && Math.abs(w) < W;
    L.landHeight = (x, y) => { const { s, w } = R.frame(x, y); return L.beyond(s, w) ? land(x, y) + cut.face.lift(s, w - R.centre(s)) * smooth(B.from, B.from + 30, s) * (1 - smooth(B.to - 45, B.to, s)) : land(x, y); };
  }
  if (cut?.face) { const { up } = cut.face, put = ([s, a, r]) => [up(s, a), a, r]; cut.rocks = [...cut.rocks.map(put), ...cut.face.boulders]; if (cut.seracs) cut.seracs = cut.seracs.map(put); }
  // The snow map's coarse grid (gpusnow.js): from above the start to past where he's turned back, and as far out to the sides, with a margin for how far
  // the snow cover reaches. land: how high the mountainside is at each point of some of its rows, outside the ravine. (That's slow on a big one: dig.js.)
  {
    const B = R.bounds, M = 110, S = R.track ? 1 : 2, ends = []; for (let s = -60; s < B.bottom + M; s += 20) for (const w of [-B.side - M, B.side + M]) ends.push(R.at(s, w)); for (const w of [-B.side - M, B.side + M]) ends.push(R.at(B.bottom + M, w));
    const span = (k) => { const v = ends.map((p) => p[k]), a = Math.floor(Math.min(...v) / S) * S; return [a, Math.ceil((Math.max(...v) - a) / S) + 1]; }, [x0, nx] = span(0), [y0, ny] = span(1);
    L.coarse = { x0, y0, s: S, nx, ny, known: dug ? dug.land : null, land(from, to) { const A = new Float32Array((to - from) * nx); for (let j = from, q = 0; j < to; j++) for (let i = 0; i < nx; i++, q++) { const x = x0 + i * S, y = y0 + j * S; if (!cut?.inside(x, y)) A[q] = L.landHeight(x, y); } return A; } };
  }
  if (dug === false) return L;   // (one of dig.js's workers: that's all it needs, and the rest would ask for what isn't dug yet)
  L.packedAt = packed ? (x, y) => { const { s, w } = R.frame(x, y); return packed(s, w); } : () => 0;
  // How far he's in a banked track (0 to 1): there the wall itself turns him (skis.js).
  L.bermAt = track ? (x, y) => { const { s, w } = R.frame(x, y); return track.packed(s, w); } : () => 0;
  L.terrainHeight = (x, y) => (cut?.inside(x, y) ? cut.height(x, y) : L.landHeight(x, y)) + R.bump(x, y);
  // (Rock on the mountainside at large, where its ridges are steep: only to look at. 0 to 1)
  L.cragOf = (steep) => smooth(1.16, 1.5, steep);
  L.cragAt = (x, y) => { if (!massif) return 0; const e = 5; const { s, w } = R.frame(x, y), z = L.beyond(s, Math.abs(w) - e) ? L.landHeight : land; return Math.max(L.cragOf(Math.hypot(z(x + e, y) - z(x - e, y), z(x, y + e) - z(x, y - e)) / (2 * e)), L.beyond(s, w) ? cut.face.litter(s, w - R.centre(s)) : 0); };
  L.bareAt = (x, y) => (cut?.face && cut.inside(x, y) ? cut.face.rubbly(L.run.frame(x, y)) : 0);   // (and swept bare of snow: rubble)
  L.rockAt = (x, y) => (cut?.inside(x, y) ? cut.rock(x, y) : 0);   // (bare rock underfoot: 0 to 1)
  L.sheerAt = (x, y) => (cut?.inside(x, y) ? cut.sheer(x, y) : 0);  // (a crevasse's sides: ice, but as sheer as rock)
  L.iceAt = (x, y) => (cut?.inside(x, y) ? cut.ice(x, y) : 0);      // (a ravine's: hard blue ice)
  L.roofAt = (x, y) => cut?.roofOver(x, y) ?? null;                      // (a tunnel's: what's over his head)
  L.groundSurface = L.topSurface = L.terrainHeight;
  L.surfaces = (x, y) => [L.terrainHeight(x, y)];
  if (Array.isArray(course.camera?.tilt)) { const tilt = through(course.camera.tilt); L.tiltAt = (x, y) => tilt(R.frame(x, y).s); }   // (how much the camera looks down, along the way: [s, how much])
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
  L.snowDepthAt = (x, y) => {
    const b = R.bump(x, y);
    if (b > 0 && !packed) return OPEN - 0.3 * smooth(0, 0.6, b);
    if (cut?.inside(x, y)) return cut.snow(x, y);
    const d = OPEN + (P.depth - OPEN) * R.powder(x, y);
    if (!packed) return d;
    const { s, w } = R.frame(x, y); return d + (PACKED - d) * packed(s, w);   // (jumps and all)
  };
  // What kind of snow it is, on a packed course (snow/layers.js) or in a ravine: { ice, loose }, each 0 to 1.
  const PLAIN = { ice: 0, loose: 0 };
  L.layers = packed ? snowLayers(L) : null;
  // (On the graphics card, it's as he's really left it, once that comes back: snow/pack.js.)
  L.pack = null;
  const still = { ice: 0, loose: 0 };
  L.snowAt = L.layers ? (x, y) => L.pack?.at(x, y) ?? L.layers.at(x, y) : cut ? (x, y) => { const p = L.pack?.at(x, y); if (p) return p; still.ice = L.iceAt(x, y); return still; } : () => PLAIN;
  // The rails, but for a park's: each a straight line from (x, y, z) at its upper end, along (dx, dy), falling `slope` a
  // metre over its `len`. z is its top, where the skis go.
  if (!park) R.rails = (course.rails ?? []).map((r) => {
    const [x, y] = R.at(r.at, R.centre(r.at) + r.across), dir = R.headingAt(r.at) + ((r.turn ?? 0) * Math.PI) / 180, rx = Math.cos(dir), ry = Math.sin(dir);
    const ex = x + rx * r.len, ey = y + ry * r.len, top = (a, b) => L.terrainHeight(a, b) + L.snowDepthAt(a, b), z = top(x, y) + r.up[0], slope = (top(ex, ey) + r.up[1] - z) / r.len;
    return { ...r, x, y, z, dir, dx: rx, dy: ry, slope };
  });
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
  const cell = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v / C))), CH = H.map(Math.cos), SH = H.map(Math.sin);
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
      const turned = k * s, h = H[i] + turned, c = turned ? Math.cos(h) : CH[i], q = turned ? Math.sin(h) : SH[i], hm = H[i] + turned / 2, ex = x - X[i] - (turned ? Math.cos(hm) : c) * s, ey = y - Y[i] - (turned ? Math.sin(hm) : q) * s;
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

// A level cross-section on the centre line's grade. The parabolic walls meet a flat deck
// at a sharp lip. Behind the decks and beyond the bottom they blend into the open mountain.
function buildPipe(R, pipe, bare) {
  const { floor, lip, height, end } = pipe;
  return (x, y) => {
    const { s, w } = R.frame(x, y), a = Math.abs(w), hill = bare(x, y);
    if (a >= lip + 16 || s <= 0 || s >= end + 60) return hill;
    const blend = smooth(0, R.top, s) * (1 - smooth(end, end + 60, s)) * (1 - smooth(lip + 4, lip + 16, a));
    const wall = height * clamp01((a - floor) / (lip - floor)) ** 2;
    return hill + (bare(...R.at(s)) + wall - hill) * blend;
  };
}

// ---------- the banked track ----------
// A trough cut down the line. Its floor is level across, whatever the hill does beside it; round
// the outside of each turn the snow curves up into a wall (a berm), the steeper the farther up it
// you ride, so the faster you come the higher you're carried; then over the lip and back to the
// hill. The sharper the turn the higher the wall; along the straights the banks are lower, but
// never gone: it's a gully all the way down.
function buildTrack(R, T, bare) {
  const n = R.len, z = new Float64Array(n + 1), FULL = 1 / (T.full ?? 24), LOW = 0.45, INNER = 4.6;   // (FULL: a bend this sharp has the whole wall)
  const raw = Array.from({ length: n + 1 }, (_, i) => bare(...R.at(i)));
  for (let i = 0; i <= n; i++) { let sum = 0, all = 0; for (let j = -20; j <= 20; j++) { const u = 1 - Math.abs(j) / 21; if (raw[i + j] === undefined) continue; sum += u * raw[i + j]; all += u; } z[i] = sum / all; }
  for (const r of T.rolls ?? []) for (let i = Math.max(0, r.at); i <= Math.min(n, r.at + r.long); i++) z[i] += r.high * Math.sin((Math.PI * (i - r.at)) / r.long) ** 2;
  const floorAt = (s) => { const i = Math.max(0, Math.min(n - 1, Math.floor(s))); return z[i] + (z[i + 1] - z[i]) * (s - i); };
  const there = (s) => smooth(0, 25, s) * (1 - smooth(n - 45, n - 5, s));   // (it comes out of the hill at the top and runs out onto the flat)
  // How much of a turn's wall there is on each side, all along: the sharper the turn the more, begun well
  // before it and carried on past its end, so it's still there as he comes down off it.
  const walls = [-1, 1].map((side) => {
    const e = Array.from({ length: n + 1 }, (_, i) => clamp01((-side * R.bendAt(i)) / FULL)), wide = e.map((_, i) => Math.max(...e.slice(Math.max(0, i - 11), i + 7)));
    return Float32Array.from(wide, (_, i) => { let sum = 0, all = 0; for (let j = -9; j <= 9; j++) { const u = 10 - Math.abs(j); sum += u * (wide[i + j] ?? 0); all += u; } return sum / all; });
  });
  // The bank on one side (side: +1 his left, -1 his right) at s: how much of the wall, and how far out its lip.
  const bank = (s, side) => { const E = walls[side < 0 ? 0 : 1], i = Math.max(0, Math.min(n - 1, Math.floor(s))), e = E[i] + (E[i + 1] - E[i]) * clamp01(s - i); return { much: LOW + (1 - LOW) * e, lip: T.floor + INNER + (T.lip - INNER) * e, e }; };
  const section = (s, w) => {
    const { much, lip, e } = bank(s, w < 0 ? -1 : 1), a = Math.abs(w), u = Math.max(0, Math.min(a, lip) - T.floor);
    let h = (much * u * u) / (2 * T.wall);
    if (a > lip) h += ((much * u) / T.wall) * 1.2 * (1 - Math.exp((lip - a) / 1.2));   // (rounded over)
    return { h, lip, out: 9 + 5 * e };
  };
  return {
    floor: T.floor, bank, slicks: T.slicks, slippery: !!T.slippery,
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
