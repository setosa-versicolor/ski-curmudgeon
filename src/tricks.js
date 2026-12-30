import { GrabChain } from './freestyle.js';
// Points for tricks. Each jump and each rail is worth something; done one soon after another they
// make a combo, all of it multiplied by how many there are. It's his once he's skied on a moment
// without a crash; crash, and the combo's gone.
const LINK = 2.2;   // how long on plain snow (s) before a combo is counted up

const num = (n) => Math.round(n).toLocaleString('en-US');

export class Tricks {
  // worth: how much a grab counts for (all of it in a halfpipe; less where there are rails to be had as well).
  // steady: the same four grabs all the time (freestyle.js).
  constructor(toast, worth = 1, steady = false) { this.toast = toast; this.worth = worth; this.steady = steady; this.reset(); }
  reset() { this.chain = new GrabChain(this.steady); this.total = 0; this.list = []; this.t = 0; }
  get held() { return this.chain.points * this.worth; }
  get pending() { return this.list.reduce((n, t) => n + t.points, 0); }

  add(name, points) {
    this.list.push({ name, points: Math.round(points / 10) * 10 }); this.t = 0;
    const n = this.list.length; this.onAdd?.(name, this.list[n - 1].points);
    this.toast({ kind: 'trick', title: name, points: `+${num(this.list[n - 1].points)}`, tag: n > 1 ? `Combo ×${n}` : null });
  }
  // A jump landed (or come down on a rail). a: from skis.js's onLand; name: its spins and flips. (The grabs: chain.)
  air(a, name, spins, flips) {
    const { chain, held } = this; this.chain = new GrabChain(this.steady);
    name = [name, ...chain.told].filter(Boolean).join(' + ');
    if (!name && (a.t < 0.7 || a.hop)) return;   // (hop: only a tap of the button)
    const half = spins / 180;
    this.add(name ? name[0].toUpperCase() + name.slice(1) : 'Big air', held + a.t * 100 + 50 * half * (half + 1) + 400 * flips * (flips + 1) / 2);
  }
  rail(g) {
    if (g.dist < 3) return;
    const across = g.across > g.t * 0.4, half = Math.round(Math.abs(g.turned) / Math.PI);   // (half: half turns made along it)
    this.add(`${across ? 'Boardslide' : g.rail.box ? 'Box' : 'Rail'}${half ? ` ${half * 180}` : ''}${g.slipped ? ', nearly' : g.dist > 20 ? ', the long one' : ''}`, (g.dist * 15 + g.across * 250 + 100 * half * (half + 1)) * (g.slipped ? 0.5 : 1));
  }
  // busy: in the air or on a rail.
  update(dt, busy) {
    if (!this.list.length || busy) return;
    if ((this.t += dt) > LINK) this.bank();
  }
  bank() {
    const n = this.list.length; if (!n) return;
    const got = this.pending * n; this.total += got; this.list = []; this.t = 0;
    if (n > 1) this.toast({ kind: 'trick', title: `Combo ×${n}`, points: `+${num(got)}` });
  }
  crash() { this.chain = new GrabChain(this.steady); const lost = this.pending * this.list.length; this.list = []; return lost; }
  get label() { const n = this.list.length; return `${num(this.total)}${n ? ` + ${num(this.pending)}${n > 1 ? ` ×${n}` : ''}` : ''}`; }
}
export { num };
