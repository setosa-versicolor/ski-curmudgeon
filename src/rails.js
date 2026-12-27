// Rails and boxes: things to slide along. (Where each one is: mountain.js; how it looks: park.js.)
//
// He gets on by riding up the little ramp in front of one, or by hopping on from beside it; close
// enough is good enough, and he's drawn in to it. On it he runs along it, faster downhill, slower
// up. He has to keep his balance: whichever way he's tipping he tips faster and faster, and steering
// the other way brings him back. Tip too far and he slips off to that side (no harm done, but it's
// the end of the slide). Forward or back turns him across it, a boardslide: worth twice as much, and
// twice as wobbly. Off the end, or with a hop, he's in the air, and may spin or flip.
import { clamp, wrap } from './util3d.js';

const G = 20, SCRAPE = 0.4, SCRAPE_ACROSS = 1.6, POP = 4.6;
// How fast a tip grows (a rail, a box; × ACROSS sideways), how fast steering corrects it, how much
// the thing itself wobbles him, and how near (m) he has to come to be caught.
const TIP = 1.35, TIP_BOX = 0.8, ACROSS = 1.35, CORRECT = 2.5, WOBBLE = 0.28, CATCH = 0.95;

// Where a point is along rail r (u) and off to its left (w).
const on = (r, x, y) => { const dx = x - r.x, dy = y - r.y; return { u: dx * r.hx + dy * r.hy, w: -dx * r.hy + dy * r.hx }; };

export class Grind {
  // skis: the Skis these are ridden on. (onCatch(rail), onLeave({ rail, t, dist, across, slipped }).)
  constructor(skis) { this.skis = skis; }
  get rails() { return this.skis.ctx.L.run.rails; }

  // Skiing up to a rail's ramp more or less in line: how fast to turn (rad/s) to meet it squarely.
  guide(s) {
    const v = Math.hypot(s.vx, s.vy); if (v < 4) return 0;
    for (const r of this.rails) {
      if (!r.ramp) continue;
      const { u, w } = on(r, s.x, s.y), off = wrap(s.h - r.heading);
      if (u < -r.ramp - 16 || u > 0 || Math.abs(w) > 2.4 || Math.abs(off) > 0.5) continue;
      const turn = clamp((off + Math.atan(w * 0.22)) * 5, -1.6, 1.6);
      return turn * s.steer < -0.6 ? turn * 0.4 : turn;   // (steering away: his choice)
    }
    return 0;
  }

  // In the air, coming down on one? (z0: how high he was a moment ago.)
  catches(s, z0) {
    if ((s.noRail ?? 0) > 0 || Math.abs(wrap(s.flip)) > 0.8) return false;
    for (const r of this.rails) {
      const { u, w } = on(r, s.x, s.y);
      if (u < -0.2 || u > r.len - 0.6 || Math.abs(w) > CATCH + r.half) continue;
      const top = r.z(u), v = s.vx * r.hx + s.vy * r.hy, side = -s.vx * r.hy + s.vy * r.hx;
      if (s.z > top + 0.06 || z0 < top - 0.3 || s.vz - v * r.slope(u) > 0.8 || Math.abs(v) < 2 || Math.abs(side) > 7) continue;
      this.mount(s, r, u, w, v, side);
      return true;
    }
    return false;
  }

  mount(s, r, u, w, v, side) {
    const way = Math.sign(v), along = way > 0 ? r.heading : wrap(r.heading + Math.PI);
    // (Facing whichever way along it he's nearer to: backwards will do.)
    const h = Math.abs(wrap(s.h - along)) < Math.PI / 2 ? along : wrap(along + Math.PI);
    s.slide = wrap(s.h - h); s.h = h; s.flip = wrap(s.flip);
    s.rail = { r, u, w, v, tip: clamp(w * 0.28 + side * 0.05 + s.slide * 0.12, -0.6, 0.6), t: 0, from: u, across: 0, seed: Math.random() * 6 };
    s.air = false; s.held = s.fwd; this.place(s);
    this.onCatch?.(r, Math.abs(v));
  }

  // A moment on a rail.
  sub(s, dt) {
    const g = s.rail, { r } = g, slope = r.slope(g.u), sideways = Math.min(1, Math.abs(s.slide) / 1.2);
    g.t += dt; g.across += sideways > 0.7 ? dt : 0;
    g.v += (-G * slope / (1 + slope * slope) - Math.sign(g.v) * (SCRAPE + SCRAPE_ACROSS * sideways)) * dt;
    g.u += g.v * dt; g.w *= Math.exp(-dt * 14);
    // (Tipping: + to his left.)
    const facing = Math.cos(s.h - Math.atan2(r.hy, r.hx)) >= 0 ? 1 : -1;
    g.tip += (g.tip * (r.box ? TIP_BOX : TIP) * (1 + (ACROSS - 1) * sideways) + WOBBLE * Math.sin(g.t * 3.3 + g.seed) * (r.box ? 0.5 : 1) - CORRECT * s.steer * facing) * dt;
    // Turned across it, or back in line. (The key he came up the ramp holding doesn't count.)
    if (!s.fwd) s.held = false;
    const want = s.fwd && !s.held ? 1.5 : s.back ? -1.5 : 0; s.slide += (want - s.slide) * Math.min(1, dt * 9);
    s.roll += (-g.tip * facing * 0.6 - s.roll) * Math.min(1, dt * 10);
    s.pitch += (Math.atan(-slope) * facing * 0.5 - s.pitch) * Math.min(1, dt * 10);
    if (Math.abs(g.tip) > 1) { this.leave(s, 0.6, Math.sign(g.tip) * 2.2, true); return; }
    if (g.u > r.len || g.u < 0 || Math.abs(g.v) < 1) { this.leave(s, 0, 0); return; }
    this.place(s);
  }
  place(s) {
    const { r, u, w, v } = s.rail;
    s.x = r.x + r.hx * u - r.hy * w; s.y = r.y + r.hy * u + r.hx * w; s.z = r.z(u);
    s.vx = r.hx * v; s.vy = r.hy * v; s.vz = v * r.slope(u); s.skid = 0; s.lat = 0; s.w = 0; s.bank = 0;
  }
  hop(s) { this.leave(s, POP, 0); }

  leave(s, up, side, slipped = false) {
    const g = s.rail, { r } = g;
    g.u = clamp(g.u, 0, r.len); this.place(s);
    s.vx -= r.hy * side; s.vy += r.hx * side; s.vz += up;
    s.rail = null; s.air = true; s.noRail = slipped ? 0.5 : 0.12;
    s.takeoff = { x: s.x, y: s.y, z: s.z, sp: Math.abs(g.v) }; s.airT = 0; s.spinAcc = 0; s.flipAcc = 0;
    s.held = s.fwd; s.turning = Math.sign(s.steer);
    this.onLeave?.({ rail: r, t: g.t, dist: Math.abs(g.u - g.from), across: g.across, slipped });
  }

  // On the snow, into the side of one: more or less along it, he hops up on it; square into it, he
  // bounces over (hard into a tall one, that's a crash); else it turns him along itself.
  blocks(s, x0, y0) {
    for (const r of this.rails) {
      const a = on(r, x0, y0), b = on(r, s.x, s.y);
      if (b.u < 0 || b.u > r.len - 0.1) continue;
      const wide = r.half + 0.28; if (Math.abs(b.w) > wide && a.w * b.w > 0) continue;
      const over = r.z(b.u) - s.z; if (over < 0.2 || over > 1.9) continue;   // (on top of it, or room to pass under)
      const way = a.w >= 0 ? 1 : -1, v = s.vx * r.hx + s.vy * r.hy, side = -s.vx * r.hy + s.vy * r.hx;
      if (over < 1 && b.u < r.len - 2 && Math.abs(v) > 3 && Math.abs(side) < Math.abs(v) * 0.6 && !(s.noRail > 0)) { this.mount(s, r, b.u, way * 0.3, v, side); return false; }
      if (Math.abs(side) > 6) {
        if (over > 0.8 && Math.abs(side) > 11) return true;
        s.z += over + 0.05; s.vz = 1.5; s.vx *= 0.85; s.vy *= 0.85; s.air = true; s.noRail = 0.3; this.skis.leftSnow(); return false;   // (a bump, and over it)
      }
      s.x += -r.hy * (way * wide - b.w); s.y += r.hx * (way * wide - b.w);
      if (side * way < 0) { s.vx += r.hy * side; s.vy -= r.hx * side; }
      return false;
    }
    return false;
  }
}
