// A mountain face to find a way down: rock standing out of an open snow slope, right across it, and the ways there are through it.
// (A course's `ravine.face`. With one, a ravine isn't sunk into the mountain between walls: carve(), mountain.js, takes the open
// slope and adds what's here. Whether each way goes: tools/face.test.mjs.) Everything is placed by how far down (s) and how far
// across from the middle (a, + to the skier's left; the middle is the ravine's path). Nothing on it is quite straight, or
// evenly spaced, or squared off: it's all pushed about by noise, but not so far as to spoil a way that goes.
//
//   zero    how far down the run everything here is counted from: above that it's below 0. (What's further up can be added to without moving what isn't.)
//   bands   cliffs right across: { at, lip: [[a, m]] how much farther down its edge is there, high: [[a, m]] how high it stands there (0: a
//           way through), run: over how many metres above the edge the ground rises to it, bow: how much of that is near the edge }.
//           The ground stands up to the edge and is back where it was below it: so from above all he sees is the edge
//           (out: how far across it begins to break up, if not two thirds of the way along it)
//   belts   broad belts of buttresses, each with a crack or more through it from top to bottom: { from, to, high, tall: [[a, k]] how much of that it is there; cracks: [{
//           across: [[s, a]] where it goes, half: [[s, m]] how wide it is (each way), floor: [[s, m]] how much lower (or higher) than the open slope its floor is }] }
//   chasms  { at, wide (or [[a, m]], wider in one place than another), deep, up: how far the snow curls up to the near side, over `run` metres, side: how far it goes each way,
//           across: where its middle is, if not on the path; ice: it's a crevasse, in a glacier: blue inside, and pinched out at its ends;
//           bend, slant: how much farther down it is out at its ends, and at its left end than its right (m);
//           plank: { across, half }, a fin of snow left standing across it (there's a dip in the edge at its head: it can be found from above), islands: what's left standing in it: [{ across, half, from, to: how
//           far beyond the near side it reaches (m), up: how far the snow curls up to its lower end, lean: how far across it goes for each metre down }], jag: how far its edges wander, besides (m), back: how far above it he's put back }
//   tilt    how all of it's tipped: [[s, metres farther down for each across]]. Every place in it (but these) is given as if it weren't: down() and up() go between
//   aretes  knife-edges, running down it: { from, to, across: [[s, a]], high: [[s, m]], half: how wide the snow along the top is (each way) }
//   clear   where no lesser cliffs are to stand, off to the sides: [[from, to, a, a]]
//   backs   if he falls between from and to, where he's put back: { from, to, at, across }
//   swells  the lie of the snow, to lead him one way or another: { from, to, across: [[s, a]], wide: how far it goes each way, high: a shoulder (or below 0,
//           a hollow: that's where he'll go if he lets it) }
//   ribs    of snow, running down between hollows: [[a, high, from, to]]
//   rubble  bare rock and boulders: { from, to, across: [a, a], solid: with no tongues of snow up into it, to be lucky on }. Land on it and that's that
//   drifts  deep snow to land in: { from, to, across: [a, a], deep, pile: it goes up like a bomb when he lands in it (0 to 1: how much) }
//           (either: with `of`, a band's number, from and to are how far below its edge)
//   loose   where the snow he cuts loose comes down after him: { from, to, much: m³ a second, at 15 m/s };
//           and slab: { at: once he's this far down, the whole slope above goes; from: where it breaks, much: m³ a second down each
//           hollow, long: for how long (s), fast: how fast it's going (m/s) } (wild.js)
//   lines   the ways down, by name: { name, at, across: [a, a], to: he's made it once he's this far down and still on his skis,
//           by: 'air', only if he's jumping there, or 'snow', only if he isn't; for at least `far` m (or 2) of the next 11 }
//   rifts   crevasses, as in chasms, out where he doesn't go; and a band with `far` is only there
//   marks   things to steer by, standing at an edge where they can be seen from above: { at, across, kind: 'snag' or 'cairn' }
import { rng } from './rng.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
// Straight from each [a, value] to the next: a way through has to have sides to it.
// (Asked for millions of times as the mountain's worked out, mostly near where it was last asked: so it looks there first.)
export const bends = (P) => {
  const n = P.length, X = Float64Array.from(P, (p) => p[0]), Y = Float64Array.from(P, (p) => p[1]); let i = 1;
  return (a) => { if (a <= X[0]) return Y[0]; if (!(a < X[n - 1])) return Y[n - 1]; while (a < X[i - 1]) i--; while (a >= X[i]) i++; return Y[i - 1] + (Y[i] - Y[i - 1]) * ((a - X[i - 1]) / (X[i] - X[i - 1])); };
};

// noise: (x, y) to 0…1. side: how far out it all goes; by there it's back to the open slope.
export function buildFace(F, id, noise, side, end) {
  // Nothing lies square across it: it's all tipped, one way here and another there. (F.tilt.) down: how far down it the place really at s counts as; up: and back.
  // (arm: out past where he goes it's tipped no farther, or it'd fold over on itself.)
  const zero = F.zero ?? 0, tilt = bends(F.tilt ?? [[0, 0]]), arm = (a) => { const m = Math.abs(a) - 120; return m <= 0 ? a : Math.sign(a) * (120 + 60 * (1 - Math.exp(-m / 60))); }, down0 = (s, a) => s - zero + tilt(s - zero) * arm(a), up = (t, a) => { let s = t; for (let i = 0; i < 24; i++) s = t - tilt(s) * arm(a); return s + zero; };
  // (Several things are asked of each place, one after another: it's worked out the once.)
  let ds = NaN, da = NaN, dt = 0; const down = (s, a) => (s === ds && a === da ? dt : (ds = s, da = a, dt = down0(s, a)));
  // reach: how far out from the middle of the mountain it goes on, if it does (F.open: (s, w) how far it's still the same face there, 0 to 1): past where he goes, in the same way
  // but by chance: cliffs that carry on, wander, and break off; more buttresses, and lesser cliffs.
  const open = F.open ?? null, reach = open ? 660 : side, past0 = (a) => smooth(122, 200, Math.abs(a)), ends = (w) => 1 - smooth(reach - 170, reach - 20, Math.abs(w));
  const n0 = (x, y) => noise(x, y) - 0.5, rough2 = (x, y) => n0(x, y) + 0.5 * n0(x * 2.1 + 17, y * 2.1 + 5), spur = (x, y) => 1 - Math.abs(2 * noise(x, y) - 1);
  const bands = (F.bands ?? []).map((b) => ({ bow: 1.7, ...b, lip: bends(b.lip ?? [[0, 0]]), high: bends(b.high), out: b.out ? b.out * 1.6 : Math.max(1, ...b.high.map(([a]) => Math.abs(a))) })), chasms = (F.chasms ?? []).map((c) => (Array.isArray(c.wide) ? { ...c, wide: Math.max(...c.wide.map((p) => p[1])), narrow: bends(c.wide) } : c)).map((g) => ({ across: 0, bend: 0, slant: 0, ...g, lo: g.at - g.run - 6 - (g.jag ?? 0) - Math.abs(g.bend ?? 0) - Math.abs(g.slant ?? 0), hi: g.at + g.wide + 6 + (g.jag ?? 0) + Math.abs(g.bend ?? 0) + Math.abs(g.slant ?? 0) })), swells = (F.swells ?? []).map((q) => ({ ...q, across: bends(q.across) })), rubble = F.rubble ?? [], drifts = F.drifts ?? [], ribs = F.ribs ?? [], belts = (F.belts ?? []).map((b) => ({ ...b, tall: bends(b.tall ?? [[0, 1]]), cracks: b.cracks.map((c) => ({ across: bends(c.across ?? [[0, 0]]), half: bends(c.half), floor: bends(c.floor) })) })), aretes = (F.aretes ?? []).map((r) => ({ ...r, across: bends(r.across), high: bends(r.high) })), mid = (s) => (F.mid ? F.mid(s + zero) : 0);
  // (What lies within how far down, so that the rest needn't be asked.)
  for (const b of bands) { const l = Array.from({ length: 2 * side + 1 }, (_, i) => b.lip(i - side)); b.lo = b.at + Math.min(...l) - b.run - 4; b.hi = b.at + Math.max(...l) + 8; b.wide = open && (b.far || b.high(-1e4) + b.high(1e4) > 0) && b.at + zero > 200; }   // (wide: it goes on past there)
  for (const z of rubble) { const b = z.of == null ? null : bands[z.of]; z.lo = b ? b.lo + b.run + z.from - 6 : z.from - 4; z.hi = b ? b.hi + z.to * 1.35 + 3 : z.to * 1.35 + 3; }
  // (A band's edge strays by no more than 5 m from where it's put, where he can go; and past there nothing drifts.)
  for (const z of drifts) { const b = z.of == null ? null : bands[z.of]; z.lo = b ? b.lo + b.run + z.from - 12 : z.from - 4; z.hi = b ? b.hi + z.to + 12 : z.to + 4; }
  const ribbed = [Math.min(...ribs.map((r) => r[2])), Math.max(...ribs.map((r) => r[3]))];
  // How far past its edge a place is.
  // (The edge at each a is wanted over and over: worked out once, every 0.25 m, and kept.)
  for (const b of bands) { const out = reach + 60, n = Math.ceil(out * 8), lip = new Float32Array(n + 2).fill(NaN); b.edge = (a) => { const u = Math.max(0, Math.min(n, (a + out) * 4)), i = Math.floor(u), at = (j) => { if (lip[j] !== lip[j]) { const q = j / 4 - out, m = open ? past0(q) : 0; lip[j] = b.at + b.lip(q) + (m && m * (130 * n0(q / 150 + b.at, 2.2) + 46 * n0(q / 41 + b.at, 5.5))) + 3 * n0(q / 6.5 + b.at, 3.7) + 1.3 * n0(q / 2.1 + b.at, 8.1); } return lip[j]; }; return at(i) + (at(i + 1) - at(i)) * (u - i); }; }
  const past = (b, s, a) => s - b.edge(a);
  // Its ways through wander as they go up from the edge (not at it, where they're wanted where they are).
  const strays = (b, u, a) => a + 7 * (noise(u / 19 + 50, b.at) - noise(50, b.at)) * smooth(0, 9, -u);
  const inside = (z, s0, a, soft) => { if (a < z.across[0] - soft || a > z.across[1] + soft) return 0; const s = z.of == null ? s0 : past(bands[z.of], s0, a); return smooth(z.from - soft, z.from + soft, s) * (1 - smooth(z.to - soft, z.to + soft, s)) * smooth(z.across[0] - soft, z.across[0] + soft, a) * (1 - smooth(z.across[1] - soft, z.across[1] + soft, a)); };
  // (Scree: solid under the cliff, straggling out in tongues below it, and in from its sides.)
  const rubbleAt = []; for (const z of rubble) for (let k = Math.max(0, Math.floor((z.lo + zero) / 16)); k <= (z.hi + zero) / 16; k++) (rubbleAt[k] ??= []).push(z);   // (which of it lies where, by 16 m: the rest needn't be asked)
  let rs = NaN, ra = NaN, rk = 0; const rough = (s, a) => (s === rs && a === ra ? rk : (rs = s, ra = a, rk = scree(s, a)));
  const scree = (s, a) => {
    let k = 0;
    for (const z of rubbleAt[Math.floor((s + zero) / 16)] ?? []) {
      if (s < z.lo || s > z.hi || a < z.across[0] - 4 || a > z.across[1] + 4) continue;
      if (z.of == null) { const x = (2 * a - z.across[0] - z.across[1]) / (z.across[1] - z.across[0]), y = (2 * s - z.from - z.to) / (z.to - z.from), n = Math.min(1, 9 / (z.across[1] - z.across[0])); k = Math.max(k, smooth(1.08, 0.9, (Math.abs(x) ** 2.4 + Math.abs(y) ** 2.4) ** (1 / 2.4) + (0.35 + 0.5 * n) * n0(a / 6 + z.from, s / 9) + 0.45 * n0(a / 2.4, s / 3.3 + z.to))); continue; }
      const p = past(bands[z.of], s, a); if (p < z.from - 3 || p > z.to * 1.35) continue; const u = (p - z.from) / (z.to - z.from);
      const q = a + 2.4 * smooth(0.15, 0.7, u) * n0(p / 5, z.across[0]) * 2, reach = 0.72 + 1.1 * n0(a / 5.5 + z.across[0], 4.4) + 0.5 * n0(a / 1.9, 9.2), v = u / Math.max(z.solid ? 1 : 0.42, reach + 0.18), wide = Math.min(q - z.across[0], z.across[1] - q);
      k = Math.max(k, smooth(0, 0.05, u) * smooth(-0.8, 0.8, wide) * smooth(0.36, 0.5, 1.2 - v + 0.75 * rough2(a / 2.6, s / 4.4)));
    }
    return k;
  };
  // (m out from the side of one of a belt's cracks, or the nearest of them)
  const beside = (c, i, s, a) => { const d = a - c.across(s); return Math.abs(d) - c.half(s) - 2.6 * n0(s / 8.5, (d > 0 ? 3 : 60) + i * 31) - 1.2 * n0(s / 2.8, (d > 0 ? 9 : 70) + i * 31); };
  const crack = (b, s, a) => { let m = 1e9; for (let i = 0; i < b.cracks.length; i++) m = Math.min(m, beside(b.cracks[i], i, s, a)); return m; };
  const edges = (g, s, a) => {
    if (g.ice) { const d = (a - g.across) / g.side, k = 1 - Math.abs(d) ** 3, at = g.at + g.bend * d * d + g.slant * d + 3 * n0(a / 9 + g.at, 1.3) + 1.2 * n0(a / 2.6, g.at); return k <= 0 ? { u: -1e3, v: -1e3 } : { u: s - at, v: at + g.wide * k + 1.6 * n0(a / 5, g.at + 4) - s, k }; }
    const jag = (g.jag ?? 0) * n0(a / 17 + g.at, 2.6), from = g.at + jag + 5 * n0(a / 7.5 + g.at, 1.3) + 1.6 * n0(a / 2.2, 6.1), to = jag * 0.4 + (g.jag ?? 0) * 0.5 * n0(a / 13, g.at + 8) + g.at + (g.narrow ? g.narrow(a) : g.wide) + 4 * n0(a / 6.5 + g.at, 21.3) + 1.6 * n0(a / 2, 16.1); return { u: s - from, v: to - s }; };
  // (How far on to what's left standing in one, 0 to 1.)
  const isle = (i, u, a) => { const m = (i.from + i.to) / 2, x = (a - i.across - (i.lean ?? 0) * (u - m)) / i.half, y = (u - m) / (i.to - m); return Math.abs(x) > 1.6 || Math.abs(y) > 1.6 ? 0 : smooth(1.12, 0.96, (Math.abs(x) ** 2.6 + Math.abs(y) ** 2.6) ** (1 / 2.6) + 0.42 * n0(a / 4.1 + i.from, u / 4.6) + 0.16 * n0(a / 1.4, u / 1.5)); };
  const cut = (s, a) => { let d = 0; for (const g of chasms) { if (s < g.lo || s > g.hi) continue; const { u, v } = edges(g, s, a); if (u > 0 && v > 0) { const p = g.plank; d = Math.max(d, g.deep * smooth(0, 0.8, u) * smooth(0, 0.9, v) * (g.ice ? 1 : 1 - smooth(g.side - 3, g.side + 4, Math.abs(a - g.across) + 3 * n0(s / 4, 2))) * (p ? smooth(p.half, p.half + 1.1, Math.abs(a - p.across - 1.6 * (noise(u / 6, 40) - 0.5)) + 0.7 * n0(u / 1.7, 44)) : 1) * (g.islands ? 1 - g.islands.reduce((m, i) => Math.max(m, isle(i, u, a)), 0) : 1)); } } return d; };
  const face = {
    loose: F.loose ?? null, lines: F.lines ?? [], marks: F.marks ?? [], backs: F.backs ?? [], bands, chasms, rubble: rough, past,
    // How much higher the ground stands there than the open slope would.
    lift(s, a) {
      const s1 = s;
      const w = a + mid(s), far = Math.abs(w); let up = 0, plain = 1, stands = 0;
      const out = open ? past0(a) : 0;
      for (const belt of belts) { const s = s1 - (out && out * 150 * n0(w / 170 + belt.from, 12)); if (s <= belt.from - 75 || s >= belt.to + 90) continue; const c = crack(belt, s, a), open = smooth(-2, 14, c), on = smooth(belt.from - 40, belt.from + 10, s) * (1 - smooth(belt.to + 10, belt.to + 60, s)); plain *= 1 - on * (1 - open); belt.cracks.forEach((q, i) => { up += q.floor(s) * (1 - smooth(0, 16, beside(q, i, s, a))); }); if (s > belt.from - 70 && s < belt.to + 60 && c > 0) stands = buttress(belt, s, w, c) * belt.tall(a); }
      // The lie of the land: broad spurs and gullies, and lesser ones on them.
      up += plain * (9 * n0(w / 58 + 3, s / 150) + 3.4 * n0(w / 21 + 9, s / 52) * smooth(18, 60, far));
      for (const b of bands) {
        if (out && b.wide ? s < b.lo - 90 || s > b.hi + 90 : s < b.lo || s > b.hi) continue; const h0 = past(b, s, a); if (h0 < -b.run || h0 > 3) continue; const u = h0, q = strays(b, u, a), torn = smooth(b.out * 0.62, b.out, Math.abs(a)), on = b.wide ? out : 0;
        let h = b.high(q) * (1 - torn * smooth(0.35, 0.6, noise(w / 13 + b.at, 2.2))) * (1 + 0.5 * torn * n0(w / 5, 7)) * (1 - on) + (on && on * wider(b, w));
        // (Never let down at the very edge of where he goes, or that'd be a way round.)
        if (b.wide && !b.far) { const m = Math.abs(a), k = smooth(108, 118, m) * (1 - smooth(156, 178, m)); if (k) h = Math.max(h, k * (8.5 + 6 * noise(w / 14 + b.at, 11))); }
        if (h <= 0) continue;
        // (Its face isn't sheer all the way down: here and there it stands on a foot.)
        const foot = smooth(0.52, 0.7, noise(a / 4.4 + b.at, 31)) * 0.35, len = 1 + 1.8 * foot; up += h * (u <= 0 ? ((u + b.run) / b.run) ** b.bow : u < 1 ? 1 - u * (1 - foot) : Math.max(0, foot * (1 - (u - 1) / len)));
      }
      for (const g of chasms) { if (s < g.lo || s > g.hi) continue; const { u, v, k } = edges(g, s, a); if (u > -g.run && v > 0) up += g.up * (g.plank ? 0.2 + 0.8 * smooth(g.plank.half * 0.6, g.plank.half + 2.4, Math.abs(a - g.plank.across)) : 1) * (g.ice ? smooth(0, 0.5, k) : 1 - smooth(g.side - 4, g.side + 6, Math.abs(a - g.across))) * (u <= 0 ? ((u + g.run) / g.run) ** 2 : 1 - u / Math.max(1, u + v)); if (g.islands && u > 0 && v > 0) for (const i of g.islands) up += (i.up ?? 0) * isle(i, u, a) * clamp01((u - i.from) / (i.to - i.from)) ** 2; }
      for (const q of swells) if (s > q.from && s < q.to) { const d = Math.abs(a - q.across(s)) / q.wide, end = Math.min(30, (q.to - q.from) / 2); if (d < 1) up += q.high * (1 - d * d) ** 2 * smooth(q.from, q.from + end, s) * (1 - smooth(q.to - end, q.to, s)); }
      up += rib(s, a) + arete(s, a);
      for (const o of near(s)) up += sill(o, s, a);
      if (out) { for (const o of farther[Math.floor((s + zero) / 16)] ?? none) up += sill(o, s, a); for (const g of rifts) if (s > g.lo && s < g.hi) up -= rift(g, s, a) * g.deep; }
      up += stands; const r = rough(s, a); if (r) up += r * (1.5 * noise(s / 2.1, a / 2.1) + 0.8 * noise(s / 0.9 + 7, a / 0.9) - 0.7);
      const gone = smooth(side - 34, side - 5, far + 16 * n0(s / 24, 5)); return up * (1 - gone * (1 - (open && gone ? open(s + zero, w) * ends(w) : 0)));
    },
    // Scree and bare rock below the cliffs, out where he doesn't go. (0 to 1)
    litter(s, a) { const w = a + mid(s); let k = 0; for (const g of rifts) if (s > g.lo && s < g.hi && rift(g, s, a) > 0.2) return -1; for (const b of bands) if (b.wide) { const p = past(b, s, a); if (p > 0 && p < 60) k = Math.max(k, smooth(5, 12, wider(b, w)) * smooth(0.42, 0.56, 1.05 - p / (14 + 50 * noise(w / 17 + b.at, 4)) + 0.5 * n0(w / 6, s / 11))); } return k * open(s + zero, w) * ends(w); },
    // And how far down it goes, in a chasm.
    cut: (s, a) => cut(s, a),
    // A great pile of it, to go off when he lands in it. (0 to 1)
    piled: ({ s, w }) => { const a = w - mid(s - zero), t = down(s, a); let k = 0; for (const z of drifts) if (z.pile) k = Math.max(k, z.pile * inside(z, t, a, 3)); return k; },
    drift(s, a) { let d = 0; for (const z of drifts) if (s > z.lo && s < z.hi) d = Math.max(d, z.deep * inside(z, s, a, 3)); return d; },
    // Where it's bare rock though it isn't steep: the crests of the buttresses. (0 to 1)
    stony(s, a) { const belt = belts.find((b) => s > b.from - 60 && s < b.to + 60); if (!belt) return 0; const c = crack(belt, s, a), w = a + mid(s); if (c < 2) return 0; const q = w + 9 * n0(s / 26, w / 30); return smooth(3, 9, buttress(belt, s, w, c) * belt.tall(a)) * smooth(0.5, 0.68, spur(q / 8.5, s / 30) * 0.55 + noise(w / 3.6, s / 5.5) * 0.35 + 0.2 * noise(w / 1.3, s / 1.7)); },
    // How far snow clings where it's too steep for it (0 to 1): on the ribs.
    clings: (s, a) => smooth(0.4, 1.4, rib(s, a)),
    // Where the rock's ice instead: in a crevasse. (0 to 1)
    icy(s, a) { let k = 0; for (const g of chasms) if (g.ice && s > g.lo && s < g.hi) { const { u, v } = edges(g, s, a); k = Math.max(k, smooth(-1.6, -0.6, u) * smooth(-1.6, -0.6, v)); } return k; },
    rubbly: ({ s, w }) => { const a = w - mid(s - zero); return rough(down(s, a), a); },
    // Is that down a chasm? (Which one.)
    pit: (s, a) => chasms.find((g) => { const { u, v } = edges(g, s, a); return u > 0 && v > 0 && cut(s, a) > 4; }) ?? null,
  };
  // Lesser cliffs all about, off to the sides, where the rock breaks through: each flush with the snow above it, and sheer below.
  const lone = [], pick = rng(`${id} rocks`), rows = [];
  for (let i = 0; i < 2000 && lone.length < (end - 60) * 0.092; i++) { const s = 34 - zero + pick() * (end - 66), w = (pick() < 0.5 ? -1 : 1) * (47 + pick() ** 0.8 * (side - 54)), high = 2.5 + pick() ** 2 * 9, wide = high * (1.1 + pick() * 1.6) + 3; if (Math.abs(w) - wide < 41 || belts.some((b) => s > b.from - 20 && s < b.to + 25) || (F.clear ?? []).some(([s0, s1, a0, a1]) => s > s0 && s < s1 && w + wide > a0 && w - wide < a1)) continue; lone.push({ s, w, high, wide, run: high * 2.2 + 3, steep: 1 + high * 0.3, lean: (pick() - 0.5) * 1.1 }); }
  // (Where it all goes on, there needn't be so many at the outer edge. Nearer in they stay: they're what he hits when he strays.)
  if (open) { const own = rng(`${id} fewer`); for (let i = lone.length - 1; i >= 0; i--) if (own() < 0.7 && Math.abs(lone[i].w) - lone[i].wide > 88) lone.splice(i, 1); }
  for (const o of lone) for (let k = Math.max(0, Math.floor((o.s + zero - o.run - o.wide * 1.2) / 16)); k <= (o.s + zero + o.steep + o.wide * 1.2) / 16; k++) (rows[k] ??= []).push(o);
  // (And farther out, bigger ones.)
  const farther = [], sill = (o, s, a) => { const d = Math.abs(a - o.w) / o.wide; if (d >= 1) return 0; const u = s - o.s - o.lean * (a - o.w) - o.wide * 0.35 * n0(a / 4.5, o.s) - 1.4 * n0(a / 1.6, o.s), h = o.high * (1 - d * d) * (0.75 + 0.5 * noise(a / 3.4, o.s + 9)); return u > -o.run && u < o.steep ? h * (u <= 0 ? ((u + o.run) / o.run) ** 2 : 1 - u / o.steep) : 0; };
  if (open) { const own = rng(`${id} far rocks`); for (let i = 0; i < (end - 200) * 0.3; i++) { const s = 200 - zero + own() * (end - 260), w = (own() < 0.5 ? -1 : 1) * (150 + own() * (reach - 170)), high = 4 + own() ** 2 * 13, o = { s, w, high, wide: high * (1.2 + own() * 1.9) + 4, run: high * 2.2 + 3, steep: 1 + high * 0.3, lean: (own() - 0.5) * 1.1 }; for (let k = Math.max(0, Math.floor((s + zero - o.run - o.wide * 1.2) / 16)); k <= (s + zero + o.steep + o.wide * 1.2) / 16; k++) (farther[k] ??= []).push(o); } }
  // (How high a cliff stands, out there: in lengths, with ways through between.)
  const wider = (b, w) => 27 * smooth(0.4, 0.62, noise(w / 88 + b.at * 1.7, 3.3)) * (0.55 + 0.7 * noise(w / 19 + b.at, 8));
  const rifts = open ? (F.rifts ?? []).map((g) => ({ ice: true, bend: 0, slant: 0, ...g, lo: g.at - 40, hi: g.at + g.wide + 40 })) : [], rift = (g, s, a) => { const { u, v } = edges(g, s, a); return u > 0 && v > 0 ? smooth(0, 3, u) * smooth(0, 3, v) : 0; };
  const none = [], near = (s) => rows[Math.floor((s + zero) / 16)] ?? none;
  // The buttresses: a jumble of spurs and gullies, up out of the slope in steps, and off again lower down in others. c: m from the crack.
  function buttress(belt, s, w, c) {
    const near = smooth(26, 8, c), q = w + 9 * n0(s / 26, w / 30), r = spur(q / 21 + 4, s / 95) * 0.7 + spur(q / 8.5, s / 42) * 0.3, top = belt.from + 60 * n0(q / 27, 1.1) + 20 * n0(q / 6.5, 2.7) - 14 * near;
    const tall = belt.high * (0.42 + 0.75 * r) * (1 - near) + belt.high * (0.8 + 0.35 * r) * near; let h = 0;
    for (const [i, part] of [0.3, 0.42, 0.28].entries()) { const foot = belt.to + (i - 1) * 17 + 34 * n0(q / 23 + i * 7, 11 + i) + 14 * n0(q / 6 + i * 5, 13 + i) + 8 * near, head = top + i * 15; if (foot > head) h += tall * part * smooth(head, head + 24, s) * (1 - smooth(foot, foot + 5 + 5 * noise(q / 9, i * 9), s)); }
    return h * (1 - (1 - clamp01(c / 8)) ** 1.7) * (open ? 1 - smooth(side - 60, side, Math.abs(w)) * (1 - 1.3 * smooth(0.38, 0.74, noise(w / 74 + belt.from, s / 160 + 6.6))) : 1 - 0.8 * smooth(side - 48, side - 14, Math.abs(w)));
  }
  // The ribs: each its own height and length, none dead straight, sharp along the top.
  function rib(s, w) {
    if (s < ribbed[0] || s > ribbed[1]) return 0; let top = 0; for (let i = 0; i < ribs.length; i++) { const [a, high, from, to] = ribs[i];
      if (s < from || s > to) continue; const c = a + 11 * n0(s / 34, i * 3.3) + 2.5 * n0(s / 9, i * 5.7) + (s - 575) * (a * 0.0016 + 0.28 * n0(i * 1.7, 8)), d = Math.abs(w - c) / ((4.6 + high * 0.62) * (0.7 + 0.6 * smooth(from, to, s))); if (d >= 1) continue;
      top = Math.max(top, high * (1 - d) ** 1.2 * smooth(from, from + 26, s) * (1 - smooth(to - 28, to, s)) * (0.85 + 0.4 * n0(s / 12, i * 5.1)));
    }
    return top;
  }
  // A knife-edge: rounded snow along the top, falling away to rock either side.
  function arete(s, a) {
    let top = 0; for (const [i, r] of aretes.entries()) {
      if (s < r.from || s > r.to + 12) continue; const h = r.high(s) * (1 + 0.16 * n0(s / 17, i * 7)), c = r.across(s), d = Math.abs(a - c) - r.half - (0.8 + r.half * 0.25) * n0(s / 6.5, i * 9 + (a > c ? 2 : 5)); if (h <= 0 || d > h * 1.2) continue;
      top = Math.max(top, h * (d <= 0 ? 1 : Math.max(0, 1 - (d * 1.95 * (1 - 0.2 * smooth(0.5, 5, d) * smooth(0.3, 0.75, spur(s / 27 + i * 5 + (a > c ? 7 : 0), 3 + d / 40)))  + 0.9 * smooth(0, 3, d) * n0(s / 3.1, d / 2.6 + i * 3)) / h) ** 1.12) - 0.05 * Math.min(Math.abs(a - c), r.half + 1) ** 2 * smooth(0, 4, h));
    }
    return Math.max(0, top);
  }
  // The boulders lying in the rubble: [s, a, radius], the same every time.
  // (Each patch by its own chances: one can be changed without shuffling the boulders in all the rest.)
  face.boulders = []; let rand = null;
  for (const z of rubble) { rand = rng(`${id} rubble ${z.of ?? 'x'} ${z.across}`); for (let s = z.from + 1, end = z.of == null ? z.to : z.to * 1.15; s < end; s += 4.4) for (let a = z.across[0] + 1; a < z.across[1] - 0.5; a += 4.6) { const q = rand(), r = 0.7 + rand() ** 2 * 1.3, w = a + (rand() - 0.5) * 3.8, b = bands[z.of], p = s + rand() * 3.6 + (b ? b.at + b.lip(w) : 0); if (q > 0.3 && w > z.across[0] + r * 0.6 && w < z.across[1] - r * 0.6 && rough(p, w) > 0.6) face.boulders.push([up(p, w), w, r]); } }
  for (const k of ['lift', 'drift', 'stony', 'clings', 'icy', 'pit', 'rubble', 'cut']) { const f = face[k]; face[k] = (s, a) => f(down(s, a), a); }
  { const f = face.litter; face.litter = (s, a) => f(down(s, a), a); }
  return Object.assign(face, { zero, reach, down, up, marks: face.marks.map((m) => ({ ...m, at: up(m.at, m.across) })) });
}

// Which ways he takes, as he goes. (told: called with each of them he makes.)
export class Lines {
  constructor(face, told) { this.face = face; this.told = told; this.reset(); }
  reset() { this.on = []; this.was = null; this.gone = new Map(); this.made = new Set(); }
  // s, a: where he is; up: on his skis; air: and off the snow.
  step(s, a, up, air) {
    s = this.face.down?.(s, a) ?? s; const { was } = this; this.was = s; if (!up) { this.on = []; this.gone.clear(); return; }
    // (He's on one once he's been so far across its edge as he should: a few metres of it on the snow, or in the air.)
    if (was !== null && s > was && s - was < 6) for (const l of this.face.lines) if (s >= l.at && s < l.at + 11 && a >= l.across[0] && a <= l.across[1] && !this.made.has(l.name) && !this.on.includes(l) && (!l.by || (l.by === 'air') === !!air)) { const n = (this.gone.get(l) ?? 0) + s - was; this.gone.set(l, n); if (n > (l.far ?? 2)) this.on.push(l); }
    for (const l of this.on) if (s >= l.to && !air) { this.made.add(l.name); this.told(l); } this.on = this.on.filter((l) => !this.made.has(l.name));
  }
}
