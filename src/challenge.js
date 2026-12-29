// Course coordinates are metres downhill (s) and to the skier's left (w).
export const GATE_POINTS = 100;
export class GateRun {
  constructor(course) {
    this.gates = course.kickers.filter(k => k.gate > 0);
    this.limit = course.challenge.limit;
    this.start = course.banner.at;
    this.finish = course.finish;
    this.s = course.start;
    this.w = this.cleared = 0;
    this.time = null;
    this.failure = '';
    this.finished = false;
  }

  // Interpolate crossings so the gate edge and deadline work even at low frame rates.
  step(s, w, dt, skiing) {
    if (this.finished) return;
    const fraction = at => (at - this.s) / (s - this.s);
    const finish = s >= this.finish && skiing;
    const until = finish && this.s < this.finish ? fraction(this.finish) : 1;
    if (this.time !== null) this.time += dt * until;
    else if (s >= this.start) this.time = dt * (until - fraction(this.start));

    while (this.gates[this.cleared]?.at <= s) {
      const g = this.gates[this.cleared];
      const atLip = this.w + (w - this.w) * fraction(g.at);
      if (!skiing || Math.abs(atLip - g.across) > g.gate) {
        this.failure = `Missed gate ${this.cleared + 1}`;
        break;
      }
      this.cleared++;
    }
    if (this.time > this.limit + 1e-9) this.failure ||= 'Time up';
    this.finished = finish || !!this.failure;
    this.s = s;
    this.w = w;
  }
}
