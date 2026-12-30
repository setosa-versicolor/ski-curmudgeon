// Rails and boxes: things to slide along. (Where each one is: mountain.js; how it looks: park.js.)
//
// Nothing draws him to one: he has to ride up the little ramp in front of it straight and in the middle,
// or hop on from beside it, and come down with his skis over it. On it he runs along it, faster
// downhill, slower up. Steering turns him, all the way round if he likes, but it costs him his balance:
// see balance(). Too far over and he's off that side. Across it's a boardslide: worth more, and
// twice as wobbly. Off the end, or with a hop, he's in the air, and may spin or flip.
import { clamp, wrap, smoothstep } from './util3d.js';

const G = 20, SCRAPE = 0.4, SCRAPE_ACROSS = 1.6;
// How near its edge (m) his feet have to come down to be on one.
const CATCH = 0.44;
// Balance: how fast a lean grows (a rail or log; a box), how strongly steering rights him, how much steering
// pulls him over when he's turning, how fast he turns (rad/s), and how much worse it all is sideways on.
const TIP = 4.5, TIP_BOX = 2.4, RIGHT = 7.5, PULL = 2, TURN = 4.4, ACROSS = 0.35;

// Keeping his balance on a rail, a box or a log (here, and on the open hill's: skis.js). m: bal, how far over
// he is (-1 to 1, + to his left as he goes; past that, he's off), and balV, how fast it's going; rel, how far
// he's turned from the way he's going, and turn, how fast. Leaning, he leans faster and faster. Steering turns
// him, and pulls him over the way he turns; steer against a lean, and it goes to righting him instead.
export function balance(s, m, dt, box = false, wobble = m.t * 5.1) {
  const against = smoothstep(0, 0.22, m.bal * Math.sign(s.steer)), side = Math.abs(Math.sin(m.rel));
  m.turn += (-s.steer * TURN * (1 - 0.85 * against) - m.turn) * Math.min(1, dt * 12);
  m.rel = wrap(m.rel + m.turn * dt); m.turned += m.turn * dt;
  m.balV += (m.bal * (box ? TIP_BOX : TIP) * (1 + ACROSS * side) + (box ? 0.35 : 0.7) * Math.sin(wobble) * Math.min(1, m.t * 2) - s.steer * (PULL + (RIGHT - PULL) * against) - m.balV * 0.9) * dt;
  m.bal += m.balV * dt;
  if (side > 0.7) m.across += dt;
  return side;
}

// Where a point is along rail r (u) and off to its left (w).
const on = (r, x, y) => { const dx = x - r.x, dy = y - r.y; return { u: dx * r.hx + dy * r.hy, w: -dx * r.hy + dy * r.hx }; };

export class Grind {
  // skis: the Skis these are ridden on. (onCatch(rail), onLeave({ rail, t, dist, across, slipped }).)
  constructor(skis) { this.skis = skis; }
  get rails() { return this.skis.ctx.L.run.rails; }

  // In the air, coming down on one? (z0: how high he was a moment ago.)
  catches(s, z0) {
    const strict = this.skis.expert;
    if ((s.noRail ?? 0) > 0 || Math.abs(wrap(s.flip)) > 0.8) return false;
    for (const r of this.rails) {
      const { u, w } = on(r, s.x, s.y);
      if (u < -0.2 || u > r.len - 0.6 || Math.abs(w) > (strict ? 0.06 : CATCH) + r.half) continue;
      const top = r.z(u), v = s.vx * r.hx + s.vy * r.hy, side = -s.vx * r.hy + s.vy * r.hx;
      if (s.z > top + (strict ? 0 : 0.06) || z0 < top - (strict ? 0 : 0.3) || s.vz - v * r.slope(u) > (strict ? 0 : 0.8) || Math.abs(v) < 2 || Math.abs(side) > Math.abs(v) * (strict ? 0.15 : 0.7)) continue;
      this.mount(s, r, u, w, v, side);
      return true;
    }
    return false;
  }

  mount(s, r, u, w, v, side) {
    const way = Math.sign(v), go = way > 0 ? r.heading : wrap(r.heading + Math.PI);
    s.flip = wrap(s.flip);
    s.rail = { r, u, w, v, way, go, rel: wrap(s.h - go), turn: 0, turned: 0, bal: way * clamp(w * 0.5, -0.25, 0.25), balV: way * side * 0.12, t: 0, from: u, across: 0, seed: Math.random() * 6 };
    s.air = false; s.square = false; this.place(s);
    this.onCatch?.(r, Math.abs(v));
  }

  // A moment on a rail.
  sub(s, dt) {
    const g = s.rail, { r } = g, slope = r.slope(g.u);
    g.t += dt;
    const sideways = balance(s, g, dt, r.box, g.t * 5.1 + g.seed);
    g.v += (-G * slope / (1 + slope * slope) - Math.sign(g.v) * (SCRAPE + SCRAPE_ACROSS * sideways)) * dt;
    // (His feet shift toward the side he's going over.)
    g.u += g.v * dt; g.w += (clamp(g.bal, -1, 1) * g.way * r.half * 0.8 - g.w) * Math.min(1, dt * 11);
    s.h = wrap(g.go + g.rel);
    s.roll += (-g.bal * 0.45 * Math.cos(g.rel) - s.roll) * Math.min(1, dt * 10);
    s.pitch += (Math.atan(-slope * g.way) * Math.cos(g.rel) * 0.5 - s.pitch) * Math.min(1, dt * 10);
    s.flip += -s.flip * Math.min(1, dt * 10);
    if (Math.abs(g.bal) > 1) { this.leave(s, 0.6, Math.sign(g.bal) * g.way * 2.2, 'slipped'); return; }
    if (g.u > r.len || g.u < 0 || Math.abs(g.v) < 1) { this.leave(s, 0, 0, 'end'); return; }
    this.place(s);
  }
  place(s) {
    const { r, u, w, v } = s.rail;
    s.x = r.x + r.hx * u - r.hy * w; s.y = r.y + r.hy * u + r.hx * w; s.z = r.z(u);
    s.vx = r.hx * v; s.vy = r.hy * v; s.vz = v * r.slope(u); s.skid = 0; s.lat = 0; s.w = 0; s.bank = 0;
  }
  hop(s, up) { this.leave(s, up, 0, 'hop'); }

  leave(s, up, side, why) {
    const g = s.rail, { r } = g, slipped = why === 'slipped';
    g.u = clamp(g.u, 0, r.len); this.place(s);
    if (slipped) { const out = Math.sign(side) * (r.half + 0.3) - g.w; s.x -= r.hy * out; s.y += r.hx * out; }
    s.vx -= r.hy * side; s.vy += r.hx * side; s.vz += up;
    s.rail = null; s.noRail = slipped ? 0.5 : 0.12;
    this.skis.takeOff(); s.railed = true; s.through = 0; s.held = s.fwd; s.turning = 0;
    // (Riding off, his skis come back round under him; losing it while he's turned across it, they don't.)
    s.square = !slipped || Math.abs(Math.sin(g.rel)) < 0.6; s.balancing = why !== 'hop';
    this.onLeave?.({ rail: r, t: g.t, dist: Math.abs(g.u - g.from), across: g.across, turned: g.turned, slipped });
  }

  // On the snow, into the side of one: it turns him along itself; square into it, he bounces over (hard
  // into a tall one, that's a crash). (To get on from the side, he has to hop.)
  blocks(s, x0, y0) {
    for (const r of this.rails) {
      const a = on(r, x0, y0), b = on(r, s.x, s.y);
      if (b.u < 0 || b.u > r.len - 0.1) continue;
      const wide = r.half + 0.28; if (Math.abs(b.w) > wide && a.w * b.w > 0) continue;
      const over = r.z(b.u) - s.z; if (over < 0.2 || over > 1.9) continue;   // (on top of it, or room to pass under)
      const way = a.w >= 0 ? 1 : -1, side = -s.vx * r.hy + s.vy * r.hx;
      if (Math.abs(side) > 6) {
        if (over > 0.8 && Math.abs(side) > 11) return true;
        s.z += over + 0.05; s.vx *= 0.85; s.vy *= 0.85; s.vz = s.vz * 0.85 + 2; s.noRail = 0.3; this.skis.takeOff(); return false;   // (a bump, and over it)
      }
      s.x += -r.hy * (way * wide - b.w); s.y += r.hx * (way * wide - b.w);
      if (side * way < 0) { s.vx += r.hy * side; s.vy -= r.hx * side; }
      return false;
    }
    return false;
  }
}
