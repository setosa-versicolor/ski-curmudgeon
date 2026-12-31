// A mountain that isn't a cone (a course's `mountain.massif`): each of its summits a horn of flat faces, meeting along sharp ridges, no two of them as
// steep; the lesser summits stand on the shoulders of the great one; gullies run down every face, and beds of harder rock across them all, tipped to one side.
// The face the run goes down is one of them, and is left alone: what's on that is its own (face.js).
//
//   summits  [{ at: [x, y], down: how far down the mountain its top is as if it were so far from the peak (m), faces: [[which way it faces: degrees, 0 down
//            the run, + to the skier's left, how steep: 1 the same as the run]] }], the first of them the peak
//   rough    how deep the gullies are (m), and beds: how far apart (m), how high (m), and how tipped (metres down for each across)
//   run      how wide a way it leaves for the run each side of its middle, [s, metres]; open: { left, right }, the same, for how far the face the run's on goes on
//            that side before the next one meets it (without: about as far as that). There it has gullies and beds as the rest do, but not near the run.
const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };

// noise: (x, y) to 0…1; middle, wide: the run's middle, and how wide a way to leave (functions of s). Returns { far(x, y): how far down the mountain that is, as metres
// from the peak; rough(x, y, h): how much higher (or lower) the ground is there than that makes it, h }.
export function buildMassif(M, noise, middle, wide, open = null) {
  const G = M.massif, [px, py] = M.peak, n0 = (x, y) => noise(x, y) - 0.5, edge = (v) => 1 - Math.abs(2 * v - 1);
  const tops = G.summits.map(({ at, down, faces }) => ({ x: at[0], y: at[1], down, faces: faces.map(([deg, k]) => { const a = (deg * Math.PI) / 180; return { x: Math.sin(a) * k, y: -Math.cos(a) * k, k }; }) }));
  const ours = { x: 0, y: -1, k: 1 };   // (the face the run's on)
  let best = null, lead = 0, clear = 0, over = 0, off = 0;   // (which face the last place asked of is on, how clear it is of the next one, of the next summit's, and of the run)
  const far = (x, y) => {
    const s = py - y, a = x - px - middle(s), side = open && (a > 0 ? open.left : open.right); off = Math.abs(a); const w = side ? side(s) * (0.72 + 0.4 * noise(s / 150, a > 0 ? 4 : 19) + 0.16 * noise(s / 38, a > 0 ? 8 : 33)) : wide(s) * (1 + 1.5 * smooth(120, 300, s) * smooth(0.3, 0.8, noise(s / 74, a > 0 ? 4 : 19)) + 0.12 * smooth(100, 160, s) * noise(s / 17, a > 0 ? 8 : 33)); over = s < -4 ? 1 : side ? smooth(w, w * 1.45 + 30, off) : smooth(w, w * 1.1 + 40, off); if (!over) { best = null; return Math.max(0, s); }
    // (Its ridges wander.)
    const u = x + over * (70 * n0(x / 330 + 3, y / 330) + 26 * n0(x / 105, y / 105 + 8)), v = y + over * (70 * n0(x / 330 + 60, y / 330 + 7) + 26 * n0(x / 105 + 30, y / 105)); let d = Infinity, next = Infinity;
    for (const t of tops) { let a = -Infinity, b = -Infinity, f = null; for (const q of t.faces) { const m = (u - t.x) * q.x + (v - t.y) * q.y; if (m > a) { b = a; a = m; f = q; } else if (m > b) b = m; } a = Math.max(0, a) + t.down; if (a < d) { next = d; d = a; best = f; lead = a - t.down - b; } else if (a < next) next = a; } clear = next - d;
    return over < 1 ? Math.max(0, s) * (1 - over) + d * over : d;
  };
  // Gullies: down the face, not across it, with sharp spurs between.
  const gully = (f, x, y) => {
    const t = (x * -f.y + y * f.x) / f.k, w = (x * f.x + y * f.y) / f.k, s = f.x * 7, g = edge(noise(t / 105 + s + 0.9 * n0(w / 190, s), w / 620 + 9)), g2 = edge(noise(t / 37 + s + 0.8 * n0(w / 80, s + 5), w / 230)), g3 = edge(noise(t / 14 + s, w / 75 + 3));
    return (g - 0.55) * 1.0 + (g2 - 0.5) * 0.45 + (g3 - 0.5) * 0.14;
  };
  // The beds: a cliff at the front of each, a ledge along its top. (much: 0 to 1)
  const bed = (x, y, h, much) => {
    if (much <= 0) return 0; const { apart, high, tip } = G.beds, q = (h + tip * (x - px) + 46 * n0(x / 210, y / 210 + 4) + 14 * n0(x / 46, y / 46)) / apart, i = Math.floor(q), f = q - i;
    return much ** 0.4 * high * (0.6 + 0.9 * noise(i * 3.7, 2)) * smooth(0.52, 0.7, noise(x / 170 + i * 5.3, y / 300 + i)) * ((f < 0.22 ? f / 0.22 : (1 - f) / 0.78) - 0.4);
  };
  // (Less of all that at the very top, and low down.)
  const much = (d, h) => smooth(0, 170, d) * (0.4 * smooth(40, 330, h) + 0.6 * smooth(250, 1050, h));
  // (Straight after far(), of the same place.)
  const rough = (x, y, h, d) => {
    if (h < 40 || (!best && !open)) return 0; const lowest = much(d, h), low = over * lowest, near = open ? (1 - over) * smooth(100, 270, off) * lowest : 0; let up = near ? near * G.rough * 0.8 * gully(ours, x, y) : 0;
    if (!best) return up + bed(x, y, h, near);
    // (None where one face meets the next: theirs don't match.)
    up += G.rough * low * smooth(0, 42, lead) * smooth(0, 42, clear) * gully(best, x, y);
    // The crest of a ridge stands proud, in teeth.
    up += low * 26 * smooth(46, 0, lead) * smooth(0, 42, clear) * (0.35 + noise(x / 48, y / 48));
    return up + bed(x, y, h, low + near);
  };
  // (open: how far the place far() was last asked of is on the run's own face, 0 to 1)
  // (streaks: how much steeper across the run's own face its gullies would make it, where they're left out for the run)
  const streaks = (x, y, h) => { const d = far(x, y); return (1 - over) * (1 - smooth(100, 270, off)) * much(d, h) * G.rough * 0.8 * (gully(ours, x + 3, y) - gully(ours, x - 3, y)) / 6; };
  return { far, rough, streaks, open: (x, y) => { far(x, y); return open ? 1 - over : 0; } };
}
