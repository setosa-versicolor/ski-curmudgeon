// Lumps of snow, as things: each a ball with a weight, a speed and a spin. It falls, lands, bounces, and rolls, turning because
// the ground drags at its underside (not because it's told to); it knocks into the others and they into it, spins them, climbs
// over them; it picks up snow as it goes and gets bigger; and if it lands too hard it breaks up into smaller ones.
//
//   floor(x, y)     how high the ground is (course coordinates, z up)
//   things(x, y)    trees and rocks near there: [{ x, y, z, h, trunk }]
//   push(b, dt)     anything else that moves one (snow running round it, an avalanche hurrying it on)
//   gather(b, m)    how much bigger rolling m metres makes one (without it: b.grow, a metre)
//   onBreak(b, speed), onLand(b, speed)
//
// One is { x, y, z, vx, vy, vz, r, soft (0: a hard block; 1: churned-up snow, that others sink into), q (how it's turned),
// w (its spin, rad/s), rest, t (age), run (how far it's rolled, m) }.
const FALL = 16, MU = 0.4, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Clumps {
  constructor({ floor, things = null, push = null, max = 96, big = 2.4, tough = 12, crumble = 0.85, gather = null }) { Object.assign(this, { floor, things, push, max, big, tough, crumble, gather }); this.list = []; this.onBreak = this.onLand = null; }
  reset() { this.list.length = 0; }
  // (Full up: the one that's lain longest makes room; if none is lying, no.)
  add(b) {
    if (this.list.length >= this.max) { const i = this.list.findIndex((o) => o.rest); if (i < 0) return null; this.list.splice(i, 1); }
    const a = Math.random() * 6.283, c = Math.random() * 2 - 1, n = Math.sqrt(1 - c * c), h = Math.random() * 3; const o = { vx: 0, vy: 0, vz: 0, soft: 0, grow: 0, run: 0, w: [0, 0, 0], rest: false, t: 0, seed: Math.random() * 97, down: false, ...b }; o.q ??= [Math.sin(h) * n * Math.cos(a), Math.sin(h) * n * Math.sin(a), Math.sin(h) * c, Math.cos(h)];   // (turned any old way)
    this.list.push(o); return o;
  }

  update(dt) { const n = Math.min(3, Math.max(1, Math.ceil(dt * 60 - 0.3))); for (let i = 0; i < n; i++) this.step(dt / n); }
  step(dt) {
    const L = this.list, broken = [];
    for (const b of L) {
      this.push?.(b, dt); if (b.rest) continue;
      b.t += dt; b.vz -= FALL * dt; const sp = Math.hypot(b.vx, b.vy, b.vz); if (sp > 45) { const k = 45 / sp; b.vx *= k; b.vy *= k; b.vz *= k; }
      const x0 = b.x, y0 = b.y; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      this.ground(b, x0, y0, dt, broken); if (this.things && !b.soft) this.standing(b, broken); turn(b, dt);
    }
    this.meet(dt);
    for (const [b, sp] of broken) this.smash(b, sp);
  }

  // The ground: it holds it up, and drags at its underside, which is what sets it rolling.
  ground(b, x0, y0, dt, broken) {
    const g = this.floor(b.x, b.y), lie = b.r * (0.86 - 0.3 * b.soft); b.down = false; if (b.z - lie > g) { b.ox = b.x; b.oy = b.y; return; }
    // (Shoved right inside a wall by the others: back to where it last was in the open.)
    if (g - b.z > b.r + 1.5 && b.ox !== undefined && Math.hypot(b.x - b.ox, b.y - b.oy) < 6 && this.floor(b.ox, b.oy) < g - b.r - 1) { b.x = b.ox; b.y = b.oy; b.vx *= -0.2; b.vy *= -0.2; const o = this.floor(b.x, b.y) + lie; if (b.z < o) { b.z = o; b.vz = Math.max(0, b.vz); b.down = true; } return; }
    // (Straight into a wall, the far side of a crevasse or the foot of a cliff: it stops against it. It isn't to come out on top.)
    if (g - b.z > b.r * 0.5 + 0.4 && g - this.floor(x0, y0) > Math.hypot(b.x - x0, b.y - y0) * 2.5) { b.x = x0; b.y = y0; b.vx *= -0.25; b.vy *= -0.25; const g0 = this.floor(x0, y0) + lie; if (b.z < g0) { b.z = g0; b.vz = Math.max(0, b.vz); b.down = true; } return; }
    const e = Math.max(0.5, b.r * 0.6), gx = clamp((this.floor(b.x + e, b.y) - this.floor(b.x - e, b.y)) / (2 * e), -2.5, 2.5), gy = clamp((this.floor(b.x, b.y + e) - this.floor(b.x, b.y - e)) / (2 * e), -2.5, 2.5), k = 1 / Math.sqrt(1 + gx * gx + gy * gy), nx = -gx * k, ny = -gy * k, nz = k;
    b.z = Math.min(g + lie, b.z + Math.max(0.02, 14 * dt)); b.down = true; b.ox = b.x; b.oy = b.y;
    const into = b.vx * nx + b.vy * ny + b.vz * nz; let jn = FALL * nz * dt;
    if (into < 0) {
      const bounce = into < -2.5 ? (b.soft ? 0.1 : 0.26) : 0, j = -into * (1 + bounce); b.vx += nx * j; b.vy += ny * j; b.vz += nz * j; jn += j;
      if (into < -4) this.onLand?.(b, -into); if (!b.soft && b.r > this.crumble && -into > this.tough) { broken.push([b, -into]); return; }
    }
    drag(b, -nx, -ny, -nz, MU * jn, 0, 0, 0);
    // Snow gives under it: that slows it, the slower it's going the more it tells. And some sticks.
    const sp = Math.hypot(b.vx, b.vy, b.vz), slow = Math.max(0, 1 - (0.5 / Math.max(0.6, b.r) + 0.05 * sp / (1 + b.r)) * dt); b.vx *= slow; b.vy *= slow; for (let i = 0; i < 3; i++) b.w[i] *= slow;
    b.run += sp * dt; if (b.r < this.big) { if (this.gather) b.r += this.gather(b, sp * dt); else if (b.grow) b.r += b.grow * sp * dt; }
    if (!b.soft && sp < 0.8 && k > 0.86) { b.rest = true; b.vx = b.vy = b.vz = 0; b.w[0] = b.w[1] = b.w[2] = 0; }
  }

  // Trees and rocks don't give.
  standing(b, broken) {
    for (const t of this.things(b.x, b.y)) {
      if (b.z - b.r > (t.z ?? 0) + (t.h ?? 0)) continue; const dx = b.x - t.x, dy = b.y - t.y, d = Math.hypot(dx, dy) || 1e-3, need = b.r * 0.8 + (t.trunk ?? t.r ?? 0.4); if (d > need) continue;
      const nx = dx / d, ny = dy / d, into = b.vx * nx + b.vy * ny; b.x = t.x + nx * need; b.y = t.y + ny * need; if (into >= 0) continue;
      b.vx -= nx * into * 1.35; b.vy -= ny * into * 1.35; if (b.r > this.crumble && -into > this.tough * 0.8) { broken.push([b, -into]); return; }
    }
  }

  // Each other.
  meet(dt) {
    // (In order along x: then only the next few along need looking at.)
    const L = this.list.slice(), n = L.length; let widest = 0; for (const b of L) widest = Math.max(widest, b.r); L.sort((a, b) => a.x - b.x);
    for (let i = 0; i < n; i++) { const a = L[i], end = a.x + (a.r + widest) * 1.05; for (let j = i + 1; j < n && L[j].x < end; j++) {
      const b = L[j], dx = b.x - a.x, far = a.r + b.r; if (dx > far || dx < -far) continue; const dy = b.y - a.y; if (dy > far || dy < -far || (a.rest && b.rest)) continue;
      const dz = b.z - a.z, soft = Math.max(a.soft, b.soft), need = far * (1 - 0.42 * soft), dd = dx * dx + dy * dy + dz * dz; if (dd > need * need || dd < 1e-6) continue;
      const d = Math.sqrt(dd), nx = dx / d, ny = dy / d, nz = dz / d, ma = a.r ** 3, mb = b.r ** 3, wa = mb / (ma + mb), wb = 1 - wa, out = (need - d) * (soft ? Math.min(0.5, 5 * dt) : 0.6);
      a.x -= nx * out * wa; a.y -= ny * out * wa; a.z -= nz * out * wa; b.x += nx * out * wb; b.y += ny * out * wb; b.z += nz * out * wb;
      const into = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz; if (into >= 0) continue; if (into < -0.8) a.rest = b.rest = false;
      const J = -into * (soft ? 0.6 : 1.3); a.vx -= nx * J * wa; a.vy -= ny * J * wa; a.vz -= nz * J * wa; b.vx += nx * J * wb; b.vy += ny * J * wb; b.vz += nz * J * wb;
      // (They rub: each sets the other turning.)
      const ax = a.vx + (a.w[1] * nz - a.w[2] * ny) * a.r, ay = a.vy + (a.w[2] * nx - a.w[0] * nz) * a.r, az = a.vz + (a.w[0] * ny - a.w[1] * nx) * a.r, bx = b.vx - (b.w[1] * nz - b.w[2] * ny) * b.r, by = b.vy - (b.w[2] * nx - b.w[0] * nz) * b.r, bz = b.vz - (b.w[0] * ny - b.w[1] * nx) * b.r;
      drag(a, nx, ny, nz, 0.4 * J * wa, bx, by, bz, wa); drag(b, -nx, -ny, -nz, 0.4 * J * wb, ax, ay, az, wb);
    } }
  }

  // Something's lying here, that they roll up against and round, not over: shoved out to `room` metres from it.
  part(x, y, z, room, dt) {
    for (const b of this.list) { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1e-3, need = room + b.r; if (d > need || Math.abs(b.z - z) > b.r + 2) continue; const k = Math.min(1, dt * 7) * (need - d) / d; b.x += dx * k; b.y += dy * k; const into = (b.vx * dx + b.vy * dy) / d; if (into < 0) { b.vx -= (dx / d) * into; b.vy -= (dy / d) * into; } b.rest = false; }
  }

  // Too hard a landing: in pieces.
  smash(b, sp) {
    const i = this.list.indexOf(b); if (i < 0) return; this.onBreak?.(b, sp); this.list.splice(i, 1); const n = 3 + Math.floor(Math.random() * 2);
    for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + Math.random(), c = Math.cos(a), s = Math.sin(a), v = 1 + sp * 0.2 * Math.random(); this.add({ ...b, q: undefined, hit: null, t: 0.3, seed: Math.random() * 97, x: b.x + c * b.r * 0.5, y: b.y + s * b.r * 0.5, z: b.z + 0.1 + Math.random() * 0.3, vx: b.vx * 0.85 + c * v, vy: b.vy * 0.85 + s * v, vz: Math.max(0, b.vz) + 1 + Math.random() * sp * 0.22, r: b.r * (0.42 + 0.22 * Math.random()), w: b.w.slice() }); }
  }
}

// Something drags at its surface, on the side (nx, ny, nz) is towards, itself going (ux, uy, uz): it takes up that speed there, by going and
// by turning (a ball: two parts to five), as far as the grip (m/s) allows.
function drag(b, nx, ny, nz, grip, ux, uy, uz, share = 1) {
  const r = b.r, w = b.w; let x = b.vx + (w[1] * nz - w[2] * ny) * r - ux, y = b.vy + (w[2] * nx - w[0] * nz) * r - uy, z = b.vz + (w[0] * ny - w[1] * nx) * r - uz; const n = x * nx + y * ny + z * nz; x -= n * nx; y -= n * ny; z -= n * nz;
  const s = Math.hypot(x, y, z); if (s < 1e-5) return; const j = -Math.min(grip, (s * 2 * share) / 7) / s; x *= j; y *= j; z *= j; b.vx += x; b.vy += y; b.vz += z;
  const k = 2.5 / r; w[0] += (ny * z - nz * y) * k; w[1] += (nz * x - nx * z) * k; w[2] += (nx * y - ny * x) * k; const f = Math.hypot(w[0], w[1], w[2]); if (f > 30) for (let i = 0; i < 3; i++) w[i] *= 30 / f;
}
function turn(b, dt) {
  const [x, y, z, w] = b.q, a = b.w[0] * dt * 0.5, c = b.w[1] * dt * 0.5, d = b.w[2] * dt * 0.5, q = b.q; q[0] = x + a * w + c * z - d * y; q[1] = y + c * w + d * x - a * z; q[2] = z + d * w + a * y - c * x; q[3] = w - a * x - c * y - d * z;
  const n = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= n; q[1] *= n; q[2] *= n; q[3] *= n;
}
// How it's turned, for three.js (y up).
export const facing = (b, out) => out.set(b.q[0], b.q[2], -b.q[1], b.q[3]);
