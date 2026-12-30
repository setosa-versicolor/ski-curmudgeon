// Chuck's sculpted parts, as shapes: signed distance fields, blended softly into one another, and turned into a
// mesh (surface nets). What they're made of is in chuckhead.js and chuckhands.js.
//
// It takes a second or two of sums, so it's done off to one side: this file is also the worker that does it, begun
// as soon as the page is, while the mountain's being heaped up (sculpt, below). So it imports nothing.

export const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export function ellipsoid(x, y, z, c, r) {
  const px = x - c[0], py = y - c[1], pz = z - c[2];
  const k0 = len3(px / r[0], py / r[1], pz / r[2]), k1 = len3(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(...r);
}
export const sphere = (x, y, z, c, r) => len3(x - c[0], y - c[1], z - c[2]) - r;
export function segment(x, y, z, a, b, r) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return len3(px - bx * h, py - by * h, pz - bz * h) - r;
}
export function torus(x, y, z, c, axis, R, r) {
  const qx = x - c[0], qy = y - c[1], qz = z - c[2], h = qx * axis[0] + qy * axis[1] + qz * axis[2];
  const rad = len3(qx - axis[0] * h, qy - axis[1] * h, qz - axis[2] * h);
  return Math.hypot(rad - R, h) - r;
}
export function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
export const smax = (a, b, k) => -smin(-a, -b, k);
export const norm = (v) => { const l = len3(...v); return v.map((c) => c / l); };

// A capsule that tapers from radius r0 at a to r1 at b.
export function cone(x, y, z, a, b, r0, r1) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return len3(px - bx * h, py - by * h, pz - bz * h) - (r0 + (r1 - r0) * h);
}
export const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- meshing (surface nets) ----------
// A vertex in each grid cell the surface passes through, at the mean of its edge crossings, then
// pulled onto the surface; a quad across each grid edge the surface crosses.
export function surfaceNets(f, min, max, h) {
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const F = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  // Only the cells near the surface need the exact distance; the rest just need to know inside or
  // out. So in blocks of B: far from the surface at its middle (by twice the way to its corners, as
  // these distances are approximate), a block takes that one value throughout.
  const B = 4, mid = (B - 1) / 2, far = Math.sqrt(3) * mid * h * 2;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const m = f(min[0] + (i0 + mid) * h, min[1] + (j0 + mid) * h, min[2] + (k0 + mid) * h), skip = Math.abs(m) > far;
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) F[at(i, j, k)] = skip ? m : f(min[0] + i * h, min[1] + j * h, min[2] + k * h);
  }
  const cellV = new Int32Array(nx * ny * nz).fill(-1), pos = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8), near = corners.map(([a, b, c]) => at(a, b, c));
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0; const o = at(i, j, k);
    for (let c = 0; c < 8; c++) { v[c] = F[o + near[c]]; if (v[c] < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]), A = corners[a], B = corners[b];
      sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; n++;
    }
    cellV[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / n) * h, min[1] + (j + sy / n) * h, min[2] + (k + sz / n) * h);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, d, c, a, c, b); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s0 = F[at(i, j, k)] < 0;
    // x edge: cells round it in y and z
    if (i < nx - 1 && s0 !== (F[at(i + 1, j, k)] < 0)) quad(cellV[at(i, j, k)], cellV[at(i, j - 1, k)], cellV[at(i, j - 1, k - 1)], cellV[at(i, j, k - 1)], !s0);
    if (j < ny - 1 && s0 !== (F[at(i, j + 1, k)] < 0)) quad(cellV[at(i, j, k)], cellV[at(i, j, k - 1)], cellV[at(i - 1, j, k - 1)], cellV[at(i - 1, j, k)], !s0);
    if (k < nz - 1 && s0 !== (F[at(i, j, k + 1)] < 0)) quad(cellV[at(i, j, k)], cellV[at(i - 1, j, k)], cellV[at(i - 1, j - 1, k)], cellV[at(i, j - 1, k)], !s0);
  }
  // Onto the surface (one Newton step along the gradient), with normals from the gradient.
  const nrm = new Float32Array(pos.length), e = h * 0.5;
  for (let p = 0; p < pos.length; p += 3) {
    for (let it = 0; it < 2; it++) {
      const x = pos[p], y = pos[p + 1], z = pos[p + 2];
      const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
      const gl = len3(gx, gy, gz) || 1, d = f(x, y, z);
      const step = Math.max(-h, Math.min(h, d)) / gl;
      if (it === 0) { pos[p] -= gx * step; pos[p + 1] -= gy * step; pos[p + 2] -= gz * step; }
      nrm[p] = gx / gl; nrm[p + 1] = gy / gl; nrm[p + 2] = gz / gl;
    }
  }
  return { pos: Float32Array.from(pos), nrm, idx: pos.length / 3 > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx) };
}

// ---------- his head ----------
// The head's shape, in the head's own space (y up, z out of his face). eyes: [{ c, r, side }],
// brows: [{ a, b }] (the ends of each brow), from the rig, so the sculpt fits his eyes and brows.
export function headField(eyes, brows) {
  const nose = { c: [0, 0.198, 0.345], r: [0.07, 0.053, 0.058] }, lump = { c: [0.042, 0.172, 0.372], r: 0.026 };
  // The frown: a crease from corner to corner, lower on his left.
  const mouth = [[-0.135, 0.045, 0.262], [-0.07, 0.074, 0.314], [0, 0.082, 0.328], [0.07, 0.079, 0.318], [0.14, 0.06, 0.27]];
  const rims = eyes.map((e) => { const axis = norm([e.side * 0.35, 0.05, 1]); return { ...e, axis, rc: e.c.map((v, i) => v + axis[i] * e.r * 0.25) }; });
  const parts = (x, y, z) => {
    let d = ellipsoid(x, y, z, [0, 0.25, -0.01], [0.255, 0.275, 0.255]);                        // skull
    d = smin(d, ellipsoid(x, y, z, [0, 0.12, 0.06], [0.258, 0.165, 0.235]), 0.09);               // jowls
    d = smin(d, ellipsoid(x, y, z, [0, 0.12, 0.19], [0.17, 0.105, 0.15]), 0.06);                 // muzzle
    d = smin(d, ellipsoid(x, y, z, [0, -0.04, -0.01], [0.16, 0.13, 0.16]), 0.08);                // neck
    for (const b of brows) d = smin(d, segment(x, y, z, b.a, b.b, 0.04), 0.05);                  // brow ridge
    for (const e of rims) {
      d = smin(d, ellipsoid(x, y, z, [e.c[0] + e.side * 0.005, e.c[1] - 0.056, e.c[2] + 0.03], [0.072, 0.03, 0.042]), 0.03);   // bag under the eye
      d = smin(d, torus(x, y, z, e.rc, e.axis, e.r * 0.97, 0.013), 0.02);                          // puffy rim
    }
    for (const e of eyes) d = smax(d, -(sphere(x, y, z, e.c, e.r + 0.004)), 0.016);               // socket
    d = smin(d, ellipsoid(x, y, z, [0.012, 0.054, 0.302], [0.088, 0.03, 0.036]), 0.025);          // pouty lower lip
    let dm = 1e9;
    for (let i = 0; i < mouth.length - 1; i++) dm = Math.min(dm, segment(x, y, z, mouth[i], mouth[i + 1], 0));
    d = smax(d, -(dm - 0.008), 0.01);                                                            // frown
    const dn = smin(ellipsoid(x, y, z, nose.c, nose.r), sphere(x, y, z, lump.c, lump.r), 0.02);
    d = smin(d, dn, 0.016);                                                                        // nose
    return { d, dn, dm };
  };
  return { f: (x, y, z) => parts(x, y, z).d, parts, nose };
}

// ---------- Gert's head (gert.js) ----------
// As broad as it's high, like a toad's: jowls out past her ears, apple cheeks, a snub of a nose, small eyes set in deep
// behind her glasses, and a mouth turned down right across it, with a tusk at either end.
export const GERT = {
  eyes: [-1, 1].map((side) => ({ c: [side * 0.12, 0.268, 0.218], r: 0.062, side })),
  tusks: [-1, 1].map((side) => [side * 0.118, 0.066, 0.298]),
};
export function gertField() {
  const nose = { c: [0, 0.196, 0.318], r: [0.052, 0.04, 0.046] }, { eyes } = GERT;
  const mouth = [[-0.215, 0.012, 0.2], [-0.16, 0.058, 0.262], [-0.08, 0.09, 0.304], [0, 0.1, 0.318], [0.08, 0.09, 0.304], [0.16, 0.058, 0.262], [0.215, 0.012, 0.2]];
  const parts = (x, y, z) => {
    let d = ellipsoid(x, y, z, [0, 0.235, -0.02], [0.29, 0.255, 0.262]);                            // skull
    d = smin(d, ellipsoid(x, y, z, [0, 0.075, 0.03], [0.345, 0.165, 0.25]), 0.11);                   // jowls
    d = smin(d, ellipsoid(x, y, z, [0, 0.1, 0.17], [0.215, 0.1, 0.142]), 0.07);                      // muzzle
    d = smin(d, ellipsoid(x, y, z, [0, -0.1, -0.02], [0.23, 0.14, 0.2]), 0.1);                       // what neck there is
    for (const e of eyes) {
      const s = e.side;
      d = smin(d, sphere(x, y, z, [s * 0.205, 0.16, 0.172], 0.078), 0.05);                           // apple cheeks
      d = smin(d, segment(x, y, z, [s * 0.03, 0.325, 0.235], [s * 0.2, 0.352, 0.165], 0.04), 0.05);   // brow ridge
      d = smin(d, ellipsoid(x, y, z, [s * 0.122, 0.212, 0.235], [0.06, 0.022, 0.032]), 0.03);          // bags under her eyes
      d = smin(d, sphere(x, y, z, [s * 0.036, 0.188, 0.312], 0.026), 0.018);                          // nostrils
    }
    for (const e of eyes) d = smax(d, -(sphere(x, y, z, e.c, e.r + 0.004)), 0.016);                    // sockets
    d = smin(d, ellipsoid(x, y, z, [0, 0.055, 0.28], [0.125, 0.03, 0.045]), 0.03);                     // lower lip
    d = smin(d, ellipsoid(x, y, z, [0, -0.02, 0.225], [0.09, 0.055, 0.06]), 0.05);                     // chin
    let dm = 1e9;
    for (let i = 0; i < mouth.length - 1; i++) dm = Math.min(dm, segment(x, y, z, mouth[i], mouth[i + 1], 0));
    d = smax(d, -(dm - 0.009), 0.012);
    const dn = ellipsoid(x, y, z, nose.c, nose.r);
    d = smin(d, dn, 0.02);
    d = smin(d, sphere(x, y, z, [0.17, 0.02, 0.232], 0.015), 0.008);                                   // a mole
    return { d, dn, dm };
  };
  return { f: (x, y, z) => parts(x, y, z).d, parts, nose };
}

// A box with its edges rounded off: h, half its size each way; r of that, the rounding.
export function box(x, y, z, c, h, r) { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return len3(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; }
const along = (x, y, z, pts) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segment(x, y, z, pts[i], pts[i + 1], 0)); return d; };
// ---------- Duke's head (duke.js) ----------
// Built like an anvil: a jaw as wide as his skull, a chin with a dent in it, one brow right across, a nose that's been broken, a
// neck as wide as his head. And his hair, which is part of it: flat enough on top to stand a mug on.
export const DUKE = { eyes: [-1, 1].map((side) => ({ c: [side * 0.083, 0.243, 0.165], r: 0.045, side })), tusks: [[-0.062, 0.098, 0.216], [0.062, 0.098, 0.216]], top: 0.545 };
export function dukeField() {
  const nose = { c: [0.006, 0.185, 0.232], r: [0.052, 0.036, 0.044] }, { eyes } = DUKE, mouth = [[-0.108, 0.056, 0.178], [-0.055, 0.076, 0.212], [0, 0.081, 0.222], [0.055, 0.076, 0.212], [0.112, 0.05, 0.176]];
  const parts = (x, y, z) => {
    let d = ellipsoid(x, y, z, [0, 0.27, -0.02], [0.195, 0.19, 0.212]);                                                       // skull
    d = smin(d, box(x, y, z, [0, 0.09, 0.045], [0.172, 0.105, 0.14], 0.06), 0.07);                                             // jaw
    d = smin(d, cone(x, y, z, [0, -0.2, -0.05], [0, 0.1, -0.035], 0.2, 0.158), 0.05);                                          // neck
    for (const s of [-1, 1]) { d = smin(d, segment(x, y, z, [s * 0.15, 0.1, -0.02], [s * 0.05, -0.17, 0.085], 0.03), 0.04); d = smin(d, sphere(x, y, z, [s * 0.128, 0.187, 0.135], 0.045), 0.045); d = smin(d, ellipsoid(x, y, z, [s * 0.082, 0.193, 0.18], [0.045, 0.014, 0.022]), 0.022); }   // cords in it; cheekbones; bags
    d = smin(d, box(x, y, z, [0, 0.005, 0.168], [0.088, 0.05, 0.048], 0.04), 0.035); d = smax(d, -segment(x, y, z, [0, 0.02, 0.232], [0, -0.03, 0.226], 0.008), 0.016);   // chin, dented
    d = smin(d, segment(x, y, z, [-0.135, 0.31, 0.15], [0.135, 0.31, 0.15], 0.046), 0.035);                                    // brow
    for (const e of eyes) d = smax(d, -(sphere(x, y, z, e.c, e.r + 0.004)), 0.012);
    d = smin(d, ellipsoid(x, y, z, [0, 0.05, 0.205], [0.082, 0.024, 0.03]), 0.024);                                           // lower lip, out further than the top one
    const dm = along(x, y, z, mouth); d = smax(d, -(dm - 0.008), 0.01);
    const dn = ellipsoid(x, y, z, nose.c, nose.r); d = smin(d, segment(x, y, z, [-0.008, 0.29, 0.182], [0.013, 0.225, 0.222], 0.021), 0.022); d = smin(d, dn, 0.018); for (const s of [-1, 1]) d = smin(d, sphere(x, y, z, [0.006 + s * 0.04, 0.178, 0.222], 0.023), 0.014);
    d = smin(d, smax(box(x, y, z, [0, 0.42, -0.025], [0.178 + 0.12 * (y - 0.4), 0.16, 0.192 + 0.06 * (y - 0.4)], 0.045), y - DUKE.top, 0.014), 0.02);   // the flat top
    return { d, dn, dm };
  };
  return { f: (x, y, z) => parts(x, y, z).d, parts, nose };
}
// ---------- Mort's head (mort.js) ----------
// All length: a high dome, hollow cheeks, and a face that goes on down to a chin well below where you'd expect one, with a drip of a
// nose hung in the middle and bags under his eyes you could pack for a week. On a neck like a broom handle.
export const MORT = { eyes: [-1, 1].map((side) => ({ c: [side * 0.066, 0.398, 0.12], r: 0.05, side })), tusks: [[0.04, 0.083, 0.146]] };
export function mortField() {
  const nose = { c: [0, 0.232, 0.232], r: [0.036, 0.046, 0.038] }, { eyes } = MORT, mouth = [[-0.074, 0.042, 0.112], [-0.045, 0.072, 0.138], [0, 0.086, 0.15], [0.045, 0.072, 0.138], [0.074, 0.042, 0.112]];
  const parts = (x, y, z) => {
    let d = ellipsoid(x, y, z, [0, 0.485, -0.025], [0.156, 0.19, 0.176]);                                                     // dome
    d = smin(d, cone(x, y, z, [0, 0.42, -0.005], [0, 0.07, 0.045], 0.138, 0.088), 0.07);                                       // face, and more face
    d = smin(d, ellipsoid(x, y, z, [0, -0.025, 0.085], [0.06, 0.07, 0.058]), 0.06);                                            // chin
    for (const s of [-1, 1]) {
      d = smax(d, -ellipsoid(x, y, z, [s * 0.152, 0.2, 0.09], [0.05, 0.11, 0.075]), 0.07); d = smin(d, sphere(x, y, z, [s * 0.098, 0.315, 0.09], 0.036), 0.05);   // hollow under the cheekbones
      d = smin(d, segment(x, y, z, [s * 0.022, 0.478, 0.142], [s * 0.125, 0.442, 0.098], 0.026), 0.035);                       // brows, at the slope of a roof
    }
    d = smin(d, cone(x, y, z, [0, -0.2, -0.09], [0, 0.12, -0.03], 0.062, 0.064), 0.05); d = smin(d, sphere(x, y, z, [0, -0.1, 0.018], 0.024), 0.03);   // neck; what goes up and down in it
    for (const e of eyes) d = smax(d, -(sphere(x, y, z, e.c, e.r + 0.004)), 0.012);
    for (const s of [-1, 1]) for (const [dy, dz, w] of [[-0.052, 0.034, 0.046], [-0.078, 0.022, 0.04]]) d = smin(d, ellipsoid(x, y, z, [s * 0.066, 0.398 + dy, 0.12 + dz], [w, 0.015, 0.02]), 0.014);   // bags, and bags under those
    d = smin(d, ellipsoid(x, y, z, [0, 0.046, 0.13], [0.046, 0.018, 0.022]), 0.02);
    const dm = along(x, y, z, mouth); d = smax(d, -(dm - 0.007), 0.009);
    const dn = ellipsoid(x, y, z, nose.c, nose.r); d = smin(d, cone(x, y, z, [0, 0.42, 0.14], [0, 0.26, 0.215], 0.018, 0.03), 0.026); d = smin(d, dn, 0.02); for (const s of [-1, 1]) d = smin(d, sphere(x, y, z, [s * 0.03, 0.234, 0.212], 0.019), 0.014);
    return { d, dn, dm };
  };
  return { f: (x, y, z) => parts(x, y, z).d, parts, nose };
}
// ---------- Pip's head (pip.js) ----------
// A pudding: round, and most of it cheek. Eyes too big for it, a button of a nose gone red, and a bottom lip that's been stuck out
// since breakfast. One tusk's come through. (Everything above her eyes is hat.)
export const PIP = { eyes: [-1, 1].map((side) => ({ c: [side * 0.128, 0.222, 0.226], r: 0.09, side })), tusks: [[-0.062, 0.066, 0.302], [0.058, 0.06, 0.303]] };
export function pipField() {
  const nose = { c: [0, 0.158, 0.336], r: [0.043, 0.036, 0.038] }, { eyes } = PIP, mouth = [[-0.135, -0.008, 0.262], [-0.105, 0.03, 0.28], [-0.055, 0.062, 0.288], [0, 0.071, 0.292], [0.055, 0.062, 0.288], [0.105, 0.03, 0.28], [0.135, -0.008, 0.262]];
  const parts = (x, y, z) => {
    let d = ellipsoid(x, y, z, [0, 0.25, -0.02], [0.325, 0.29, 0.3]);                                                        // skull
    d = smin(d, ellipsoid(x, y, z, [0, 0.045, 0.085], [0.25, 0.15, 0.205]), 0.09);                                             // jaw, such as it is
    for (const e of eyes) {
      const s = e.side; d = smin(d, sphere(x, y, z, [s * 0.205, 0.092, 0.155], 0.118), 0.05);                                // cheeks
      d = smin(d, segment(x, y, z, [s * 0.03, 0.29, 0.285], [s * 0.21, 0.35, 0.2], 0.04), 0.04);                             // a frown, going up under the hat
      d = smin(d, ellipsoid(x, y, z, [s * 0.125, 0.132, 0.255], [0.075, 0.02, 0.035]), 0.03);
    }
    d = smin(d, ellipsoid(x, y, z, [0, -0.12, -0.02], [0.18, 0.13, 0.17]), 0.08);
    for (const e of eyes) d = smax(d, -(sphere(x, y, z, e.c, e.r + 0.004)), 0.014);
    d = smin(d, ellipsoid(x, y, z, [0, 0.011, 0.284], [0.09, 0.027, 0.045]), 0.024); d = smin(d, ellipsoid(x, y, z, [0, -0.05, 0.22], [0.085, 0.045, 0.055]), 0.05);   // the lip; a chin, all puckered
    const dm = along(x, y, z, mouth); d = smax(d, -(dm - 0.0115), 0.009);
    const dn = ellipsoid(x, y, z, nose.c, nose.r); d = smin(d, dn, 0.02);
    return { d, dn, dm };
  };
  return { f: (x, y, z) => parts(x, y, z).d, parts, nose };
}

// ---------- Bruno's head (bruno.js) ----------
// About right for somebody half his size: a bald pebble, set down on a neck as wide as it is. A potato of a nose, two small eyes with a
// shelf over them to keep the snow off, and from there on down it's beard.
export const BRUNO = { eyes: [-1, 1].map((side) => ({ c: [side * 0.066, 0.222, 0.128], r: 0.042, side })), tusks: [[-0.056, 0.082, 0.182], [0.056, 0.082, 0.182]] };
export function brunoField() {
  const nose = { c: [0, 0.166, 0.206], r: [0.062, 0.05, 0.056] }, { eyes } = BRUNO, mouth = [[-0.07, 0.05, 0.142], [-0.035, 0.066, 0.158], [0, 0.071, 0.163], [0.035, 0.066, 0.158], [0.07, 0.05, 0.142]];
  const parts = (x, y, z) => {
    let d = ellipsoid(x, y, z, [0, 0.215, -0.015], [0.165, 0.172, 0.17]);                                                       // skull
    d = smin(d, ellipsoid(x, y, z, [0, 0.08, 0.02], [0.155, 0.11, 0.14]), 0.06);                                                // jaw, he supposes
    d = smin(d, cone(x, y, z, [0, -0.22, -0.05], [0, 0.05, -0.03], 0.2, 0.145), 0.06);                                          // neck
    for (const [y0, r] of [[0.075, 0.026], [0.01, 0.03]]) d = smin(d, torus(x, y, z, [0, y0, -0.035], [0, 1, 0.12], 0.128, r), 0.02);   // rolls of it, at the back
    for (const s of [-1, 1]) { d = smin(d, sphere(x, y, z, [s * 0.103, 0.158, 0.098], 0.056), 0.04); d = smin(d, ellipsoid(x, y, z, [s * 0.066, 0.174, 0.148], [0.04, 0.014, 0.02]), 0.02); }
    d = smin(d, segment(x, y, z, [-0.115, 0.276, 0.112], [0.115, 0.276, 0.112], 0.036), 0.035);                                  // the shelf
    for (const e of eyes) d = smax(d, -(sphere(x, y, z, e.c, e.r + 0.004)), 0.011);
    d = smin(d, ellipsoid(x, y, z, [0, 0.046, 0.15], [0.056, 0.018, 0.024]), 0.02);
    const dm = along(x, y, z, mouth); d = smax(d, -(dm - 0.007), 0.009);
    let dn = ellipsoid(x, y, z, nose.c, nose.r); dn = smin(dn, sphere(x, y, z, [0.02, 0.182, 0.24], 0.024), 0.02); for (const s of [-1, 1]) dn = smin(dn, sphere(x, y, z, [s * 0.046, 0.15, 0.192], 0.028), 0.018); d = smin(d, dn, 0.018);
    return { d, dn, dm };
  };
  return { f: (x, y, z) => parts(x, y, z).d, parts, nose };
}

// ---------- Olga's head (olga.js) ----------
// Square: a block, with the corners taken off by the weather. Jaw as wide as her cheekbones, a chin to open doors with, a long straight nose and a
// long straight mouth. Lines at the corners of her eyes, from forty winters of looking into the sun; none of them's from laughing.
export const OLGA = { eyes: [-1, 1].map((side) => ({ c: [side * 0.096, 0.25, 0.166], r: 0.05, side })), tusks: [[-0.082, 0.078, 0.214], [0.082, 0.078, 0.214]] };
export function olgaField() {
  const nose = { c: [0, 0.176, 0.258], r: [0.046, 0.036, 0.042] }, { eyes } = OLGA, mouth = [[-0.128, 0.052, 0.186], [-0.09, 0.07, 0.207], [-0.045, 0.077, 0.216], [0.045, 0.077, 0.216], [0.09, 0.07, 0.207], [0.128, 0.052, 0.186]];
  const lines = [-1, 1].flatMap((s) => [...[[0.262, 0.286], [0.244, 0.25], [0.226, 0.214]].map(([a, b]) => [[s * 0.156, a, 0.176], [s * 0.192, b, 0.146]]), [[s * 0.062, 0.166, 0.226], [s * 0.128, 0.085, 0.206]]]);
  const parts = (x, y, z) => {
    let d = box(x, y, z, [0, 0.205, -0.008], [0.206, 0.225, 0.192], 0.125);                                                    // the block
    d = smin(d, box(x, y, z, [0, 0.08, 0.036], [0.199, 0.115, 0.165], 0.065), 0.06);                                             // jaw
    d = smin(d, cone(x, y, z, [0, -0.2, -0.04], [0, 0.06, -0.025], 0.15, 0.142), 0.05);                                         // neck
    d = smin(d, box(x, y, z, [0, 0.0, 0.17], [0.078, 0.046, 0.046], 0.036), 0.04);                                              // chin
    for (const s of [-1, 1]) { d = smin(d, ellipsoid(x, y, z, [s * 0.152, 0.176, 0.142], [0.058, 0.04, 0.056]), 0.045); d = smin(d, ellipsoid(x, y, z, [s * 0.096, 0.196, 0.186], [0.05, 0.013, 0.02]), 0.02); }   // cheekbones; bags
    d = smin(d, segment(x, y, z, [-0.145, 0.312, 0.162], [0.145, 0.312, 0.162], 0.034), 0.035);                                  // brow
    for (const e of eyes) d = smax(d, -(sphere(x, y, z, e.c, e.r + 0.004)), 0.012);
    let dl = 1e9; for (const [a, b] of lines) dl = Math.min(dl, segment(x, y, z, a, b, 0.003)); d = smax(d, -dl, 0.008);
    d = smin(d, ellipsoid(x, y, z, [0, 0.05, 0.198], [0.084, 0.017, 0.024]), 0.02);
    const dm = along(x, y, z, mouth); d = smax(d, -(dm - 0.007), 0.009);
    let dn = ellipsoid(x, y, z, nose.c, nose.r); for (const s of [-1, 1]) dn = smin(dn, sphere(x, y, z, [s * 0.034, 0.168, 0.24], 0.023), 0.014); d = smin(d, segment(x, y, z, [0, 0.296, 0.186], [0, 0.2, 0.25], 0.022), 0.024); d = smin(d, dn, 0.018);
    return { d, dn, dm, dl };
  };
  return { f: (x, y, z) => parts(x, y, z).d, parts, nose };
}

// ---------- his hands and feet (each part in its joint's own space) ----------
// Three toes (toes space: hinged at the ball), each chubby with a pad beneath.
export const TOES = [-1, 0, 1].map((t) => [t * 0.056, -0.002, 0.066 - Math.abs(t) * 0.028]);
function palmField() {
  const knuck = [-1, 0, 1].map((f) => [f * 0.036, -0.058, 0.004]);
  const f = (x, y, z) => {
    let d = ellipsoid(x, y, z, [0, -0.012, 0], [0.07, 0.078, 0.042]);
    d = smin(d, ellipsoid(x, y, z, [0, -0.045, 0.002], [0.078, 0.032, 0.04]), 0.03);       // broad across the knuckles
    for (const k of knuck) d = smin(d, sphere(x, y, z, k, 0.027), 0.02);                     // knuckles
    d = smin(d, ellipsoid(x, y, z, [0, 0.05, -0.004], [0.045, 0.05, 0.035]), 0.04);           // wrist
    d = smin(d, ellipsoid(x, y, z, [0, -0.02, 0.026], [0.056, 0.05, 0.022]), 0.02);          // the palm's pad
    return d;
  };
  return [f, [-0.11, -0.11, -0.08], [0.11, 0.14, 0.08], 0.0028];
}
function fingerField(first) {
  const L = first ? 0.082 : 0.068, r0 = first ? 0.024 : 0.021, r1 = first ? 0.021 : 0.016;
  const f = (x, y, z) => {
    let d = cone(x, y, z, [0, 0.004, 0], [0, -L, 0], r0, r1);
    d = smin(d, ellipsoid(x, y, z, [0, -L * 0.5, 0.01], [r0 * 0.78, L * 0.4, r0 * 0.6]), 0.012);   // the fleshy pad
    d = smin(d, sphere(x, y, z, [0, -0.002, -0.006], r0 * 0.95), 0.01);                         // knuckle
    if (!first) d = smin(d, ellipsoid(x, y, z, [0, -L - 0.004, 0.006], [0.019, 0.02, 0.017]), 0.012);   // fingertip pad
    return d;
  };
  return [f, [-0.04, -L - 0.04, -0.04], [0.04, 0.035, 0.045], 0.0018];
}
function footField() {
  const f = (x, y, z) => {
    let d = ellipsoid(x, y, z, [0, -0.025, 0.1], [0.095, 0.058, 0.19]);
    d = smin(d, ellipsoid(x, y, z, [0, -0.035, -0.06], [0.07, 0.05, 0.065]), 0.04);           // heel
    d = smin(d, ellipsoid(x, y, z, [0, -0.04, 0.23], [0.112, 0.045, 0.075]), 0.05);           // the ball, broad
    d = smin(d, ellipsoid(x, y, z, [0, 0.035, 0], [0.062, 0.08, 0.062]), 0.05);               // ankle
    d = smax(d, -0.078 - y, 0.012);                                                            // flat sole
    d = smax(d, -(ellipsoid(x, y, z, [0, -0.1, 0.09], [0.05, 0.04, 0.09])), 0.02);            // arch
    return d;
  };
  return [f, [-0.14, -0.1, -0.15], [0.14, 0.13, 0.34], 0.0035];
}
function toesField() {
  const f = (x, y, z) => {
    let d = 1e9;
    for (const c of TOES) {
      let e = ellipsoid(x, y, z, c, [0.042, 0.034, 0.06]);
      e = smin(e, ellipsoid(x, y, z, [c[0], c[1] - 0.014, c[2] + 0.01], [0.034, 0.022, 0.045]), 0.012);   // pad
      d = smin(d, e, 0.012);
    }
    d = smin(d, ellipsoid(x, y, z, [0, -0.005, -0.01], [0.1, 0.035, 0.04]), 0.03);   // (joined back into the ball)
    return smax(d, -0.052 - y, 0.008);
  };
  return [f, [-0.13, -0.07, -0.07], [0.13, 0.06, 0.16], 0.0026];
}

// ---------- the sculpting ----------
// Where his eyes and brows are on the rig (character.js), so his head can be begun before he's built. (chuckhead.js
// checks: if he's been changed since, it's done again to fit.)
export const FACE = {
  eyes: [{ c: [-0.108, 0.295, 0.215], r: 0.08424000000000001, side: -1 }, { c: [0.108, 0.295, 0.215], r: 0.078, side: 1 }],
  brows: [{ a: [-0.04529975008331845, 0.3990099950011903, 0.22499999999999995], b: [-0.16470024991668153, 0.4109900049988098, 0.225] }, { a: [0.16232018934753634, 0.40273121239968024, 0.22500000000000012], b: [0.04767981065246364, 0.3672687876003198, 0.22500000000000006] }],
};
const PARTS = {
  head: (face = FACE) => [headField(face.eyes, face.brows).f, [-0.32, -0.17, -0.3], [0.32, 0.58, 0.46], 0.0055],
  gert: () => [gertField().f, [-0.4, -0.26, -0.33], [0.4, 0.54, 0.42], 0.0065],
  duke: () => [dukeField().f, [-0.27, -0.24, -0.29], [0.27, 0.6, 0.32], 0.0055], mort: () => [mortField().f, [-0.2, -0.24, -0.24], [0.2, 0.7, 0.3], 0.005], pip: () => [pipField().f, [-0.37, -0.29, -0.36], [0.37, 0.58, 0.41], 0.0065],
  bruno: () => [brunoField().f, [-0.24, -0.26, -0.27], [0.24, 0.43, 0.3], 0.005], olga: () => [olgaField().f, [-0.26, -0.26, -0.26], [0.26, 0.48, 0.34], 0.0055],
  palm: palmField, finger: () => fingerField(true), fingertip: () => fingerField(false), foot: footField, toes: toesField,
};
// Each comes in three sizes of grain: as fine as it gets, then coarser, for when he's a few metres off (lod.js); and how
// far (m) each strays from the finest, about a third of its grain.
export const SIZES = [1, 2, 4];
export const strays = (part) => { const h = PARTS[part]()[3]; return SIZES.map((size) => (size === 1 ? 0 : 0.38 * h * size)); };
const make = (part, size, face) => { const [f, min, max, h] = PARTS[part](face); return surfaceNets(f, min, max, h * size); };

// (Shared out so that each worker has about as much to do: the head at its finest is half of it.)
const JOBS = { ...Object.fromEntries(['gert', 'duke', 'mort', 'pip', 'bruno', 'olga'].map((who) => [who, [[who, 1], [who, 2]]])), head: [['head', 1]], hands: [['palm', 1], ['finger', 1], ['fingertip', 1], ['head', 2]], feet: [['foot', 1], ['toes', 1], ...['palm', 'finger', 'fingertip', 'foot', 'toes'].flatMap((p) => [[p, 2], [p, 4]])] };
const inWorker = 'WorkerGlobalScope' in globalThis && typeof document === 'undefined', ready = new Map();
if (inWorker) { for (const [part, size] of JOBS[self.name]) { const g = make(part, size); postMessage({ part, size, g }, [g.pos.buffer, g.nrm.buffer, g.idx.buffer]); } postMessage(null); }

// Begin, off to one side. Resolves when it's all done, or when it's clear that it won't be. (who: whose; cast.js.)
export function startSculpting(who = 'chuck') {
  return Promise.all(Object.keys(JOBS).filter((name) => (who in JOBS ? name === who : !(name in PARTS) || name === 'head')).map((name) => new Promise((done) => {
    let w; const end = () => { clearTimeout(t); w?.terminate(); done(); }, t = setTimeout(end, 8000);
    try { w = new Worker(import.meta.url, { type: 'module', name }); } catch { end(); return; }
    w.onmessage = ({ data: d }) => { if (d) ready.set(d.part + d.size, d.g); else end(); };
    w.onerror = end;
  })));
}
// A part, as plain arrays: from the worker if it's done it, or else worked out here and now.
export function sculpt(part, size = 1, face = null) { return (!face && ready.get(part + size)) || make(part, size, face ?? undefined); }
