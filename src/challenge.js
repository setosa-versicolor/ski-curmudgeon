// Course coordinates are metres downhill (s) and to the skier's left (w).
export const GATE_POINTS = 100;
const HELD = 0.15 - 1e-9;   // (s: as long as it takes to count as a grab at all, freestyle.js)
const degrees = radians => radians * 180 / Math.PI;
export function trickName(g) {
  const turn = g.flip ? '↓ Backflip' : (g.spin < 0 ? '← ' : '→ ') + Math.abs(g.spin) + '°';
  return turn + (g.grab ? ' + ' + g.grab : '');
}

// What a jump's spin and flip come to, in degrees, + or -: to the nearest half turn, and the nearest whole flip. It's what a trick's called
// by (run.js), and what a gate goes by: so if it says 360, it's a 360. (He lands by the way he's going, not the way he set off, so
// he can come down dead straight with the counter some way off it.)
export const spinOf = radians => Math.round(radians / Math.PI) * 180;
export const flipOf = radians => Math.round(radians / (Math.PI * 2)) * 360;
// As far as he was asked to, that way? (Farther still is all to the good.)
const enough = (did, asked) => !asked || did * Math.sign(asked) >= Math.abs(asked);

export class GateRun {
  constructor(course) {
    this.gates = course.kickers.filter(k => k.gate > 0);
    this.limit = course.challenge.limit;
    this.start = course.banner.at;
    this.finish = course.finish;
    this.s = course.start;
    this.w = this.cleared = 0;
    this.time = null;
    this.pending = false;
    this.failure = '';
    this.finished = false;
  }

  resetHold() {
    this.hold = 0;
    this.startAngle = null;
  }

  // A tap or a pose after the rotation ends cannot satisfy a combo. (Other grabs, before it or after, are his own affair.)
  trackGrab(g, state, dt) {
    if (!g.grab || this.grabbed) return;
    if (state.grab !== g.grab) return this.resetHold();
    const target = g.flip || g.spin;
    const angle = degrees(g.flip ? state.flipAcc : state.spinAcc) * Math.sign(target);
    this.startAngle ??= angle;
    this.hold += dt;
    this.grabbed = this.hold >= HELD && angle - this.startAngle >= 60;
  }

  // Interpolate crossings so the gate edge and deadline work even at low frame rates.
  step(s, w, dt, skiing, air, state) {
    if (this.finished) return;
    const fraction = at => (at - this.s) / (s - this.s);
    const finish = s >= this.finish && skiing;
    const until = finish && this.s < this.finish ? fraction(this.finish) : 1;
    if (this.time !== null) this.time += dt * until;
    else if (s >= this.start) this.time = dt * (until - fraction(this.start));

    // A gate only scores on touchdown. Allow for takeoff a frame past the lip.
    const g = this.gates[this.cleared], number = this.cleared + 1;
    if (g && !this.pending && s >= g.at) {
      const atLip = this.w + (w - this.w) * fraction(g.at);
      if (!skiing || Math.abs(atLip - g.across) > g.gate) this.failure = `Missed gate ${number}`;
      else { this.pending = true; this.launched = this.grabbed = false; this.resetHold(); }
    }
    if (this.pending) {
      const distance = s - g.at;
      this.launched ||= air;
      if (air && state) this.trackGrab(g, state, dt);
      if (!skiing) this.failure = `Crashed on jump ${number}`;
      else if (distance > g.long) this.failure = `Jump ${number} too long`;
      else if (!air && distance > 1) {
        if (!this.launched || distance < g.short) this.failure = `Jump ${number} too short`;
        else if (Math.abs(w - g.across) > g.gate) this.failure = `Outside landing ${number}`;
        else if (!state || !enough(spinOf(state.spinAcc), g.spin) || !enough(flipOf(state.flipAcc), g.flip))
          // (All of it, but the other way: say so, or it looks as if he's been robbed.)
          this.failure = state && enough(-spinOf(state.spinAcc), g.spin) && enough(-flipOf(state.flipAcc), g.flip) ? `Wrong way: ${trickName(g)}` : `Needed ${trickName(g)}`;
        else if (g.grab && !this.grabbed) this.failure = `Hold ${g.grab} while rotating`;
        else { this.cleared++; this.pending = false; }
      }
    }
    if (this.time > this.limit + 1e-9) this.failure ||= 'Time up';
    this.finished = finish || !!this.failure;
    this.s = s;
    this.w = w;
  }
}
