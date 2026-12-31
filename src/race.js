// A race: Chuck and a field of Hoos, side by side from a gate, first down wins.
//
// The Hoos ski for real: each on the same skis as his (skis.js), on the same snow, steering by what lies ahead
// (think()). Nobody's on rails. They pick their own lines, tuck, brake for the bends as late as they dare, go
// round whoever's in the way (or don't), and fall now and then by themselves.
//
// Everyone's solid. Bump somebody and you both feel it, by how fast you met and how heavy you are; a shove
// unsteadies them, and two in a row, or one good hit, and they go down: a ragdoll (hoorag.js), skis everywhere.
// Hit hard enough yourself and so do you. A Hoo who's down is in the way, and can be hit again. They sit up seeing
// stars, hop back into their skis, and come after you.
//
// On a course with an avalanche (avalanche.js) it's down behind them all: whoever it catches, or who falls short of the
// crevasse at the end, is out. (They're all right: they pop up out of the snow when it's over.)
import { Vector3 } from 'three';
import { Skis } from './skis.js';
import { HooRag } from './hoorag.js';
import { Avalanche } from './avalanche.js';
import { Falls } from './topple.js';
import { Traps } from './traps.js';
import { Clumps } from './snow/clumps.js';
import { clamp, wrap, rng } from './util3d.js';

const LATE = 1.5;               // with an avalanche: how long before the off it breaks loose (s)
const COUNT = 0.75;            // (seconds between the lights at the start)
const SPACE = 1.4;             // how far apart they line up (m)
const WIDE = 0.42, CHUCK_WIDE = 0.55, TALL = 1.7, CHUCK_TALL = 2;   // (how much room each takes up)
const BOUNCE = 0.45;           // how much of the speed they met at sends them apart again
// A knock of so many m/s sends a Hoo over; Chuck's heavier, and used to it. (Less adds up, and wears off: STEADY, a second.)
const TOPPLE = 4.2, CHUCK_TOPPLE = 13, PAL_TOPPLE = 7.5, STEADY = 0.9;   // (PAL: him, by a friend; they're as heavy as he is)
export const CHUCK_MASS = 1.7;
// How fast they'll go flat out, and round a bend of 33 m radius (m/s): the least of them, how much skill adds, and trying hard.
const DARE = [13, 13.5, 5], BEND = [11.5, 10, 3];
const WAITS = 1.7;                // how far they'll ease off, at most, to let him catch up
const SWEPT = 2.2;                // swallowed: how long till there's nothing more to be seen of them (s)
const STUN = 0.9, UP = 0.75;    // sitting there seeing stars, and hopping back up (s)
// Where they gather once they're down, in the order they come in: how far past the finish, and across (m). Like skittles.
const CROWD = [[54, -2.4], [54, 0], [54, 2.4], [51.6, -1.2], [51.6, 1.2], [49.2, 0], [49.2, 2.4]];
const ORD = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
export { ORD as ordinal };

// Who's racing. skill: how fast they'll take a bend, and how well they keep to their line (0 to 1); nerve: how much
// they tuck; pushy: how much they'd rather shove than go round (0 to 1). (How they look: hoo.js.)
export const FIELD = [
  { name: 'Postie Pip', skill: 1, nerve: 1, pushy: 0.2 },
  { name: 'Officer Bristle', skill: 0.9, nerve: 0.9, pushy: 0.9 },
  { name: 'Granny Tinsel', skill: 0.96, nerve: 0.95, pushy: 0.7 },
  { name: 'Mabel Mittens', skill: 0.88, nerve: 0.9, pushy: 0.1 },
  { name: 'Baker Figgy', skill: 0.8, nerve: 0.8, pushy: 0.5 },
  { name: 'Little Bo Bobble', skill: 0.74, nerve: 1, pushy: 0.3 },
  { name: 'Uncle Umber', skill: 0.66, nerve: 0.7, pushy: 0 },
];

// A Hoo's skis: Chuck's, but drawn by hoo.js, and leaving only light tracks.
class HooSkis extends Skis {
  constructor(ctx, gear, racer) { super(ctx, gear); this.racer = racer; this.steps = 3; this.easygoing = true; }   // (easygoing: come down crooked off a hop, they're let off it)
  pose(dt) { const s = this.s, P = this.ctx.player; P.pos = { x: s.x, y: s.y, z: s.z }; this.racer.hoo?.ski(dt, this); }
  effects() {
    const s = this.s, { trail, puffs } = this.ctx, sp = Math.hypot(s.vx, s.vy);
    if (s.air) { this.trk = null; return; }
    const t = this.trk, moved = t ? Math.hypot(s.x - t.x, s.y - t.y) : 0;
    if (!t || moved > 3 || !trail) this.trk = { x: s.x, y: s.y };
    else if (moved > 0.5) {
      const lx = -Math.sin(s.h) * 0.16, ly = Math.cos(s.h) * 0.16, sk = Math.min(1, s.skid), soft = 1 - 0.8 * (s.ice ?? 0);
      for (const k of [-1, 1]) trail.furrow(t.x + lx * k, -(t.y + ly * k), s.x + lx * k, -(s.y + ly * k), 0.13 + 0.25 * sk, (0.3 + 0.25 * sk) * soft, this.real ? 0 : 0.25 * soft);
      this.trk = { x: s.x, y: s.y };
    }
    const load = (Math.abs(s.lat) * 0.6 + s.skid * 1.5 + s.plough * 0.6) * (1 - 0.7 * (s.ice ?? 0)), n = Math.min(5, Math.round(load * (1 + sp / 9) * (0.5 + Math.random())));
    if (sp > 3) for (let i = 0, out = -Math.sign(s.lat || 1); i < n; i++) {
      const fx = Math.cos(s.h), fy = Math.sin(s.h), kick = (1.5 + load * 2.5) * (0.5 + Math.random());
      puffs.spawn(s.x - fx * 0.6, s.z + 0.08, -(s.y - fy * 0.6), -fx * sp * 0.2 - fy * out * kick, 1.2 + Math.random() * (1.5 + load * 2), fy * sp * 0.2 - fx * out * kick, 0.7 + Math.random() * 0.8, 0.08 + Math.random() * 0.12, 0.45, 2.5, 1.5);
    }
  }
}
const QUIET = { burst() {}, spawn() {} };

export class Race {
  // ctx: run.js's. skis: Chuck's. make(spec, i): a Hoo to be seen (hoo.js), or nothing (in tests).
  constructor(ctx, skis, make = null) {
    this.ctx = ctx; this.chuck = { chuck: true, name: ctx.me?.name ?? 'Chuck', skis, mass: CHUCK_MASS, wobble: 0, s: 0, finished: null };
    // (The snow as it lay: what's under them isn't on the graphics card's patch round Chuck.)
    const L = this.L = Object.create(ctx.L); L.pack = null; if (L.layers) L.snowAt = (x, y) => L.layers.at(x, y);
    this.racers = FIELD.slice(0, ctx.L.course.race.field).map((spec, i) => {
      const hoo = make?.(spec, i) ?? null, r = { ...spec, i, hoo, mass: hoo ? 0.75 + 0.35 * hoo.girth : 1, state: 'ski' };
      const gear = hoo?.gear ?? { skis: [thing(), thing()], poles: [thing(), thing()] };
      const player = { keys: new Set(), stick: { x: 0, y: 0 }, pos: { x: 0, y: 0, z: 0 }, hv: {}, model: { quaternion: { set() {} } }, rig: { land: (v) => r.hoo?.land(v) }, surf: (x, y) => L.surfaces(x, y), stumble: () => this.fall(r) };
      r.player = player; r.skis = new HooSkis({ L, scene: null, player, puffs: QUIET, trail: null, sound: null }, gear, r);
      r.rag = new HooRag(hoo?.m ?? BODY, hoo?.scale ?? 1.35);
      return r;
    });
    // (only: friends, and nobody else. Till they're there he's by himself.)
    this.only = !!ctx.L.course.race.only; this.points = !!ctx.L.course.race.points;   // (points: the most of them wins, however long it takes; and nobody's in anybody's way)
     this.bots = this.racers; if (this.only) { for (const r of this.bots) this.hide(r); this.racers = []; } this.guests = null;   // (guests: friends, in place of the Hoos: guests.js)
    this.all = [this.chuck, ...this.racers];
    this.slide = ctx.L.course.avalanche ? new Avalanche(ctx.L, ctx.L.course.avalanche) : null;
    this.falls = ctx.L.course.falls || ctx.L.course.traps ? this.tumbling(new Falls(ctx.L, rng(`${ctx.L.course.id} falls`), ctx.lite ? { many: 84, coarse: true } : {})) : null;
    this.traps = ctx.L.course.traps ? this.rigging(new Traps(ctx.L, rng(`${ctx.L.course.id} traps`), { blocks: this.falls.clumps, ice: new Clumps({ floor: (x, y) => ctx.L.terrainHeight(x, y) + 0.05, max: ctx.lite ? 26 : 48, big: 2, tough: 9, crumble: 0.45 }), coarse: !!ctx.lite })) : null;
    this.chaser = this.traps?.all('giant')[0] ?? null;   // (the snowball)
    this.v = new Vector3(); this.w = new Vector3();
  }

  // Everyone back to the gate. Chuck's in the middle of it (run.js has put him there).
  line() {
    if (this.guests) { this.guests.line(); return; }
    const R = this.L.run, n = this.racers.length, order = [...this.racers].sort(() => Math.random() - 0.5);
    order.forEach((r, i) => {
      this.gate(r, (Math.floor(i / 2) + 1) * SPACE * (i % 2 ? 1 : -1));
    });
    Object.assign(this.chuck, { wobble: 0, s: R.top, kept: R.top, finished: null, downed: 0, falls: 0, cool: 0, out: null, outT: 0 });
    this.world(); this.yodeller = this.slide ? this.racers[Math.floor(Math.random() * n)] : null; if (this.yodeller?.hoo) this.yodeller.hoo.yodel = 0;
    this.late = this.slide ? LATE : 0; this.t = -COUNT * 3 - 0.4 - this.late; this.lit = 0; this.place = Math.ceil((n + 1) / 2); this.done = 0; this.hold(true);
  }
  // How much the Hoos hold back for him when he's behind. (A course's `race.patience`: so many falls and they've stopped waiting. Friends they always wait for.)
  get wait() { const most = this.L.course.race.patience; return most && !this.guests ? WAITS * Math.max(0, 1 - this.chuck.falls / most) : WAITS; }
  hide(r) { r.rag.active = false; r.skis.unequip(); if (r.hoo) r.hoo.root.visible = false; }
  // Somebody at the gate, so far across it.
  gate(r, w) {
    const R = this.L.run, [x, y] = R.at(R.top, w), h = R.headingAt(R.top), z = this.L.terrainHeight(x, y);
    r.player.pos = { x, y, z }; r.rag.active = false; r.player.ride = null; r.skis.clearLoose(); r.skis.equip(x, y, h);
    Object.assign(r, { state: 'ski', w, s: R.top, kept: R.top, lane: w * 0.75, to: w, x, y, z, vx: 0, vy: 0, vz: 0, lx: x, ly: y, lz: z, wobble: 0, finished: null, rank: null, falls: 0, bowledAt: -99, cool: 0, slip: 0, t: 0, blurT: 0, perch: undefined, spot: null, parked: false, lag: 0.05 + Math.random() * 0.4, form: 0.97 + Math.random() * 0.06, chasing: 0, blow: null, byChuck: false });
    r.out = null; r.route = 0; r.seekT = 0; if (r.hoo) r.hoo.root.visible = true; r.hoo?.reset();
    // (Nobody sees everything coming.)
    r.blind = this.falls ? new Set(this.falls.groups.filter(() => Math.random() < 0.05 + 0.4 * (1.15 - r.skill)).map((g) => g.i)) : null;
  }
  // Everything that comes down, goes round or comes after them, as it was. (as: guests.js, so it goes the same for all of them.)
  world(as = {}) {
    const R = this.L.run; this.falls?.reset(as.rand, as.prey); this.traps?.reset(as); this.slide?.reset(as.rand); this.lost = 0;
    if (this.traps) for (const r of this.all) Object.assign(r, { ps: R.top, pw: r.w ?? 0, door: undefined, bold: 0, swept: 0, flattened: 0, stood: undefined, unseen: r.chuck ? null : new Set(this.traps.list.filter(() => Math.random() < 0.08 + 0.7 * (1.1 - r.skill)).map((q) => q.i)) });
  }
  hold(on) { this.held = on; for (const r of this.all) r.skis.held = on; }

  update(dt) {
    const { ctx } = this, R = this.L.run;
    // Three, two, one…
    this.t = this.guests ? this.guests.time() : this.t + dt; this.guests?.update(dt);
    if (this.t < 0) { const k = Math.min(3, Math.floor((this.t + this.late + COUNT * 3) / COUNT) + 1); if (k > this.lit && this.t + this.late > -COUNT * 3) { this.lit = k; if (this.slide) this.yodel(k); else ctx.sound?.light(false); ctx.onLight?.(4 - k); } }
    else if (this.held) { this.hold(false); if (this.slide) { for (const r of this.racers) if (r.hoo) r.hoo.yodel = 0; } else ctx.sound?.light(true); ctx.onLight?.(0); }
    // Where everyone is.
    const me = this.chuck, P = ctx.player, tumbling = !!P.tumble;
    if (tumbling) { const g = P.rag; me.x = g.c.x; me.y = -g.c.z; me.z = P.pos.z; me.vx = P.vel.x; me.vy = -P.vel.z; me.vz = 0; }
    else if (me.skis.on) { const s = me.skis.s; me.x = s.x; me.y = s.y; me.z = s.z; me.vx = s.vx; me.vy = s.vy; me.vz = s.air ? s.vz : 0; }
    else { me.x = P.pos.x; me.y = P.pos.y; me.z = P.pos.z; me.vx = P.hv?.x ?? 0; me.vy = P.hv?.y ?? 0; me.vz = 0; }
    me.up = me.skis.on && !tumbling; { const f = R.frame(me.x, me.y); me.s = f.s; me.w = f.w; }
    if (me.up || tumbling) me.kept = Math.max(me.kept, Math.min(me.s, me.kept + 60 * dt + 1));
    // (Whom the Hoos keep up with: him, or the lot of them.)
    this.pace = this.guests?.middle() ?? me.s;
    if (this.slide) this.sweep(dt);
    for (const r of this.racers) if (r.far) this.guests.step(r, dt); else this.racer(r, dt);
    if (this.falls && this.t > 0) this.falls.update(dt, this.all, me);
    if (this.traps && this.t > 0) this.traps.update(dt, this.all, me);
    if (!this.held && !this.points) this.collide();
    this.mark();
    // Who's over the line, and who's in front.
    // (Friends say so themselves: only their own screen knows to the hundredth.)
    if (!this.points) for (const r of this.all) if (!r.far && !r.finished && !r.out && r.s > R.finish && this.t > 0) { r.finished = this.t; r.rank = ++this.done; this.guests?.rank(); }
    this.place = this.points ? 1 + this.racers.filter((r) => (r.finished || !r.out) && (r.score ?? 0) > (me.score ?? 0)).length : me.finished ? me.rank : 1 + this.racers.filter((r) => r.finished || (!r.out && (me.out || r.s > me.s))).length;
  }

  // ---------- the avalanche ----------
  // Somebody can't help themselves. (k: how far through it they've got.)
  yodel(k) { const r = this.yodeller; if (r.hoo) r.hoo.yodel = k; this.ctx.sound?.yodel(k, r.hoo?.pitch ?? 1); }
  // It comes on, and takes whoever it reaches.
  sweep(dt) {
    const A = this.slide, me = this.chuck, L = this.L;
    if (!A.on && this.t > 0.1 - LATE) { A.start(); this.ctx.sound?.whoomph(); this.ctx.onSlide?.('loose'); this.ctx.player.camShake = 1.2; }
    const prey = this.guests?.prey.rear(A.s) ?? me; A.update(dt, prey, !prey.up, me);
    for (const r of this.all) {
      if (r.out || r.far) continue;
      if (this.t > 0 && r.s < A.at(r.w) + 0.5 && r.s < A.stop) this.swallow(r, 'slide');
      else for (const g of L.ravine?.gaps ?? []) if (r.s > g.at && r.s < g.at + g.wide && r.z < L.terrainHeight(...L.run.at(g.at + g.wide + 0.6, r.w)) - 1.2) this.swallow(r, 'gap');
    }
    // Its lumps, bounding along: into anybody, they bowl them over. (A small one, or one hardly faster than they're going, only shoves.)
    if (this.t > 0) for (const b of A.lumps.list) { if (b.r < 0.45 || b.rest) continue; for (const r of this.all) {
      if (r.out || b.hit === r || Math.abs(b.x - r.x) > b.r + 0.5 || Math.hypot(b.x - r.x, b.y - r.y) > b.r + 0.45 || Math.abs(b.z - (r.z + 0.7)) > b.r + 0.7) continue;
      if (r.far) continue; b.hit = r; const dx = b.vx - r.vx, dy = b.vy - r.vy, sp = Math.hypot(dx, dy); const sk = r.skis; if (r.chuck) { this.ctx.sound?.bump(Math.min(1, sp / 14)); this.ctx.player.camShake = Math.max(this.ctx.player.camShake ?? 0, Math.min(1, sp / 12)); } else if (r.state !== 'ski') continue;
      if (!sk.on) continue; if (b.r > 0.75 && sp > 6.5) { sk.crash('block'); if (!r.chuck) this.shout(r, 'yelp'); } else { const k = Math.min(0.4, b.r * b.r * 0.6); sk.s.vx += dx * k; sk.s.vy += dy * k; r.wobble += 0.25; }
    } }
    // (Carried along in it, over and over. Down a crevasse, he only falls.)
    if (me.out) {
      me.outT += dt; const P = this.ctx.player, g = P.rag, v = A.v * 0.9;
      if (me.out === 'slide' && P.tumble && g?.q && !g.driven) { const h = g.h ?? 1 / 240, k = Math.min(1, dt * 5) * h, up = Math.sin(me.outT * 5) * 4 * dt * h; for (const q of g.q) { q.x -= (Math.cos(L.run.headingAt(me.s)) * v - P.vel.x) * k; q.z -= (-Math.sin(L.run.headingAt(me.s)) * v - P.vel.z) * k; q.y -= up; } }
    }
    // Over, and a while since: up they come.
    if (A.poured > 3.5) for (const r of this.racers) if (r.out && r.state === 'gone' && A.poured > 3.5 + r.i * 0.35) this.popUp(r);
  }
  swallow(r, how) {
    r.out = how; if (r.chuck || !r.friend) this.lost++;
    if (r.chuck) { r.outT = 0; if (r.skis.on) r.skis.crash('avalanche'); this.ctx.onSlide?.(how, r); return; }
    this.shout(r, 'yelp'); this.ctx.onSlide?.(how, r);
    if (r.state === 'ski') r.skis.crash('avalanche');
    else if (r.state !== 'down') this.go(r, 0, 0, 2);
    r.state = 'swept'; r.t = 0;
  }
  popUp(r) {
    const A = this.slide, R = this.L.run, n = this.racers.filter((o) => o.perch !== undefined && o.out).length, w = R.centre(A.stop) + (n % 2 ? 1 : -1) * (2 + 2.2 * Math.floor(n / 2)), s = A.stop - 5 - (n % 3), [x, y] = R.at(s, w), z = this.L.terrainHeight(x, y) + 1;
    r.perch = n; r.state = 'hop'; r.t = 0; r.from = { x, y, z: z - 2.4 }; r.hopTo = { x, y, z, h: R.headingAt(s) + (w > 0 ? 0.5 : -0.5) }; r.hopFor = 0.8; if (r.hoo) { r.hoo.root.visible = true; r.hoo.sit(x, y, this.L); } r.skis.clearLoose(); this.ctx.puffs.burst(x, -y, z + 0.3, 30, 1); this.shout(r, 'oi');
  }

  // ---------- walls and trees coming down (topple.js) ----------
  tumbling(F) {
    const { ctx } = this, P = ctx.player, me = this.chuck, L = this.L, near = (q) => clamp(1.15 - Math.hypot(q.x - me.x, q.y - me.y) / 75, 0, 1), shake = (k) => { P.camShake = Math.max(P.camShake ?? 0, k); };
    // (Over he goes, whoever he is. For him it counts how he went; a Hoo yelps.)
    const down = (r, why) => { if (r.far) return; if (r.chuck ? !r.up || !r.skis.on : r.state !== 'ski') return; r.skis.crash(why); if (r.chuck) { r.up = false; shake(1); } };
    F.on.warn = (g) => { const q = g.slabs[0] ?? g.trees[0]; ctx.sound?.groan(near(q)); ctx.onFall?.('warn', g); };
    F.on.go = (g) => ctx.onFall?.('go', g);
    F.on.crack = (q) => { const k = near(q); ctx.sound?.crack(k); shake(0.4 * k); };
    F.on.smash = (q, x, y, z, sp) => { const k = near({ x, y }); ctx.sound?.crump(k * Math.min(1, sp / 12)); shake(0.9 * k * k); this.look?.burst(x, y, z, 1.1); };
    F.on.land = (q, x, y, sp) => { const k = near({ x, y }); ctx.sound?.thud(k); ctx.sound?.crump(k * 0.8); shake(0.8 * k * k); this.look?.landed(q, sp); };
    F.on.split = (q, x, y, z) => { ctx.sound?.crack(near({ x, y })); this.look?.split(q, x, y, z); };
    F.on.crumble = (b) => { if (near(b) > 0.4) ctx.puffs.burst(b.x, -b.y, b.z, 6, 0.6); };
    F.on.push = (r, dx, dy, nx, ny) => { if (r.far) return; this.shift(r, dx, dy); if (r.chuck ? r.up : r.state === 'ski') { const s = r.skis.s, v = s.vx * nx + s.vy * ny; if (v < 0) { s.vx -= nx * v * 1.2; s.vy -= ny * v * 1.2; } } };
    // (r.far: whatever happens to them happens on their own screen. Here it's only seen.)
    F.on.hit = (r, what, q, sp) => {
      if (r.far) return;
      if (what === 'slab') { if (r.chuck ? !r.up : r.state !== 'ski') { this.push(r, q.nx, q.ny, 1.5, 4); return; } down(r, 'slab'); }
      else if (sp > (what === 'wall' ? 7 : 5)) down(r, what === 'wall' ? 'slab' : sp === 99 ? 'timber' : 'trunk');
      else if (r.chuck && sp > 2) { ctx.sound?.bump(sp / 8); shake(sp / 10); }
    };
    // (True: he's gone through it, and it's in bits.)
    F.on.block = (r, b, sp) => {
      if (r.chuck ? !r.up : r.state !== 'ski') return false;
      if (r.far) { if (r.near < 60) this.look?.burst(b.x, b.y, b.z - 0.5, b.r * 0.4); return true; }
      if (this.t < (r.bold ?? 0)) return false;   // (he's just come through a wall with it: it's going his way)
      if (r.chuck) { ctx.sound?.bump(Math.min(1, sp / 14)); shake(Math.min(1, (sp * b.r) / 12)); }
      // (A big one in front of him has him over; one that comes up behind only shoves him along.)
      if (b.r > 0.8 && sp > 10 && (b.x - r.x) * r.vx + (b.y - r.y) * r.vy > 0) { down(r, 'block'); return true; }
      const s = r.skis.s, k = Math.min(0.4, b.r * b.r * 0.5); s.vx += (b.vx - s.vx) * k; s.vy += (b.vy - s.vy) * k; r.wobble += 0.2; if ((r.near ?? 0) < 60) { ctx.puffs.burst(b.x, -b.y, b.z, Math.round(16 + b.r * 40), 0.8 + b.r); this.look?.burst(b.x, b.y, b.z - 0.5, b.r * 0.4); } return true;
    };
    return F;
  }

  // ---------- the contraptions (traps.js) ----------
  rigging(T) {
    const { ctx } = this, P = ctx.player, me = this.chuck, L = this.L, say = (what, q, r) => ctx.onTrap?.(what, q, r);
    const near = (x, y) => clamp(1.15 - Math.hypot(x - me.x, y - me.y) / 70, 0, 1), shake = (k) => { P.camShake = Math.max(P.camShake ?? 0, k); }, burst = (x, y, z, k) => this.look?.burst(x, y, z, k);
    // (why: what he went into. n, into: the way it faces, for something that stops him dead.)
    const down = (r, why, n = null, into = 0) => { if (r.far) return; if (r.chuck ? !r.up || !r.skis.on : r.state !== 'ski') return; if (n) r.skis.hit = { nx: n[0], ny: n[1], into }; r.skis.crash(why); if (r.chuck) { r.up = false; shake(1); } };
    // (Somebody far away's in the same trouble for as long as it takes to hear that they're out of it: once is enough.)
    const again = (r) => { if (!r.far) return false; if (this.t < (r.heardT ?? -9)) return true; r.heardT = this.t + 0.8; return false; };
    T.on.shove = (r, dx, dy) => this.shift(r, dx, dy);
    T.on.kick = (r, x, y) => { if (r.chuck ? r.up : r.state === 'ski') { r.skis.s.vx += x; r.skis.s.vy += y; } };
    T.on.nudge = (r, ds, dw, k) => { if (r.far) return; const [x, y] = T.way(r.s, ds, dw); this.push(r, x, y, k, 1); };
    T.on.hold = (r, s, way) => { if (!r.far) this.stopAt(r, s, way); };
    // (Along a wall: it turns him, and takes a little. Straight into it, it's a wall.)
    T.on.scrape = (r, ds, dw, into) => {
      if (r.far) return;
      const [nx, ny] = T.way(r.s, ds, dw), s = r.skis.s; if (into > 9.5) { down(r, 'slab', null); return; } const v = s.vx * nx + s.vy * ny; if (v < 0.4) { s.vx += nx * (0.4 - v); s.vy += ny * (0.4 - v); } s.h += wrap(L.run.headingAt(r.s) - s.h) * 0.25; r.vx = s.vx; r.vy = s.vy;
      if (into > 2) { if (r.chuck) { ctx.sound?.scrape(into / 9); shake(into / 14); } if ((r.near ?? 0) < 60) ctx.puffs.burst(r.x - nx * 0.5, -(r.y - ny * 0.5), r.z + 0.6, 8 + Math.round(into * 3), 0.6); }
    };
    T.on.snowman = (q, r, sp) => { const k = near(q.x, q.y), s = r.skis.s; s.vx *= 0.96; s.vy *= 0.96; if (k > 0.2) { ctx.puffs.burst(q.x, -q.y, q.z + 0.8, 26, 1); burst(q.x, q.y, q.z, 0.35); } if (r.chuck) { ctx.sound?.crump(0.5); ctx.sound?.bump(Math.min(1, sp / 22)); shake(0.35); } say('snowman', q, r); };
    T.on.bauble = (b, r, into) => { if (again(r)) return; const k = near(b.x, b.y); ctx.sound?.bong(k * Math.min(1, into / 14), b.i); if (r.chuck) shake(Math.min(1, into / 12)); if (into > 6.5) down(r, 'bauble'); else r.wobble += 0.3; };
    T.on.swept = (q, r) => { ctx.sound?.boing(near(q.x, q.y)); down(r, 'sweep'); };
    T.on.post = (q, r, ns, nw, into) => { if (into > 5) down(r, 'post', T.way(r.s, ns, nw), into); else { const [x, y] = T.way(r.s, ns, nw); T.on.kick(r, x * into * 1.3, y * into * 1.3); } };
    T.on.near = (q) => say('near', q); T.on.choose = (q) => say('choose', q);
    T.on.through = (d, r, u, q) => {
      const k = near(d.x, d.y); ctx.sound?.crump(k); ctx.sound?.whumph(k); for (const w of [-1.6, 0, 1.6]) for (const h of [0.5, 3, 5.5]) { const [x, y] = L.run.at(d.s + 0.5, d.w + w); burst(x, y, d.z + h - 0.5, 0.9); if (k > 0.2) ctx.puffs.burst(x, -y, d.z + h, 34, 1.7); }
      if (r.chuck) { shake(0.9); ctx.sound?.bump(1); } say('through', d, r);
    };
    T.on.bare = (d) => { const k = near(d.x, d.y); ctx.sound?.crack(k); for (const h of [0.4, 2.4, 4.6]) { const [x, y] = L.run.at(d.s - 1, d.w); burst(x, y, d.z + h, 0.5); if (k > 0.2) ctx.puffs.burst(x, -y, d.z + h, 30, 1.2); } };
    T.on.smack = (d, r, u) => { if (again(r)) return; const n = T.way(r.s, -1, 0); if (r.chuck || r.near < 60) { ctx.sound?.thud(near(d.x, d.y)); ctx.sound?.tinkle(near(d.x, d.y) * 0.7); } if (u > 4) down(r, 'icewall', n, u); else if (u > 0) T.on.kick(r, n[0] * u * 1.3, n[1] * u * 1.3); say('smack', d, r); };
    T.on.shatter = (d) => { const k = near(d.x, d.y); ctx.sound?.crack(k); for (let i = 0; i < 3; i++) ctx.sound?.tinkle(k); shake(0.5 * k * k); if (k > 0.2) for (const h of [1, 3.5, 6]) ctx.puffs.burst(d.x, -d.y, d.z + h, 22, 1.2); };
    T.on.shut = (j) => { const k = near(j.x, j.y); ctx.sound?.thud(k); ctx.sound?.crack(k * 0.55); shake(0.5 * k * k); if (k > 0.3) ctx.puffs.burst(j.x, -j.y, j.z + 1.5, 24, 1.1); };
    T.on.jaw = (j, r, u) => { const n = T.way(r.s, -1, 0); if (u > 5) down(r, 'jaws', n, u); else if (u > 0) T.on.kick(r, n[0] * u * 1.3, n[1] * u * 1.3); };
    T.on.squeeze = (j, r) => { if (again(r)) return; ctx.sound?.boing(near(j.x, j.y)); down(r, 'squeeze'); };
    T.on.gun = (g) => ctx.sound?.gun(near(g.x, g.y));
    // (With friends it may be somebody else he's coming down on.)
    const by = (x, y) => (this.guests ? near(x, y) : 1);
    T.on.creak = (g) => { const k = by(g.x, g.y); ctx.sound?.groan(k); shake(0.25 * k); if (k > 0.3) say('creak', g); };
    T.on.off = (g) => { const k = by(g.x, g.y); ctx.sound?.crack(k); shake(0.5 * k); };
    T.on.landed = (g, x, y) => { const k = by(x, y); if (!this.guests || (k > 0.2 && me.s > g.head.s)) say('head', g); if (k > 0.1) ctx.sound?.whoomph(); shake(k); for (let i = 0; i < 4; i++) burst(x, y, L.terrainHeight(x, y), 1.4); };
    T.on.bound = (g, x, y, v) => { const k = by(x, y); ctx.sound?.crump(k * Math.min(1, v / 8)); shake(k * Math.min(0.7, v / 12)); burst(x, y, L.terrainHeight(x, y), 0.8); };
    T.on.rolling = (g, x, y, dt) => { shake(0.42 * clamp(1 - g.roll.near / 26, 0, 1)); if (Math.random() < dt * 16) burst(x, y, L.terrainHeight(x, y) - 0.3, 0.3); };
    T.on.rolled = (g, r) => { if (again(r)) return; ctx.sound?.crump(near(r.x, r.y)); down(r, 'ball'); };
    T.on.burst = (g, x, y) => { const z = L.terrainHeight(x, y); if (by(x, y) > 0.1) ctx.sound?.whoomph(); shake(0.8 * near(x, y)); for (let i = 0; i < 7; i++) burst(x + (i - 3) * 1.1, y, z + (i % 3) * 2, 1.6); ctx.puffs.burst(x, -y, z + 3, 160, 2.4); say('burst', g); };
    return T;
  }
  // Somebody lying about, up against a wall right across the run at s (way: -1, he's above it): that's as far as he goes.
  stopAt(r, at, way) {
    const R = this.L.run, [x0, y0] = R.at(at, 0), h = R.headingAt(at), nx = Math.cos(h) * way, ny = Math.sin(h) * way, ROOM = 0.25;
    const fix = (p, q) => { const d = (p.x - x0) * nx + (-p.z - y0) * ny - ROOM; if (d >= 0) return; p.x -= nx * d; p.z += ny * d; const v = (p.x - q.x) * nx - (p.z - q.z) * ny; if (v < 0) { q.x += nx * v; q.z -= ny * v; } };
    const g = r.chuck ? this.ctx.player.rag : r.rag; if (r.chuck) { if (this.ctx.player.tumble && g?.q && !g.driven) for (let i = 0; i < g.p.length; i++) fix(g.p[i], g.q[i]); return; }
    if (r.state !== 'down') return; const p = {}, q = {}; for (let i = 0; i < g.p.length; i += 3) { p.x = g.p[i]; p.z = g.p[i + 2]; q.x = g.q[i]; q.z = g.q[i + 2]; fix(p, q); g.p[i] = p.x; g.p[i + 2] = p.z; g.q[i] = q.x; g.q[i + 2] = q.z; }
  }

  // One Hoo, this frame.
  racer(r, dt) {
    const { ctx, L } = this, me = this.chuck, R = L.run, sk = r.skis, s = sk.s, near = Math.hypot((r.x ?? s.x) - me.x, (r.y ?? s.y) - me.y);
    r.near = near; r.cool -= dt; r.wobble = Math.max(0, r.wobble - STEADY * dt);
    // (Tracks only within reach of the snow round Chuck, and spray only where he can see it.)
    sk.ctx.trail = near < 26 ? ctx.trail : null; sk.ctx.puffs = near < 90 ? ctx.puffs : QUIET; sk.real = !!ctx.L.pack;
    if (sk.loose.length) sk.updateLoose(dt);
    if (r.state === 'ski') {
      if (!sk.held) this.think(r, dt);
      sk.step(dt); if (r.state !== 'ski') return;
      r.x = s.x; r.y = s.y; r.z = s.z; r.vx = s.vx; r.vy = s.vy; r.vz = s.air ? s.vz : 0;
    } else if (r.state === 'perch') { r.vx = r.vy = r.vz = 0; r.hoo?.cheer(9); s.vx = s.vy = 0; sk.pose(dt);
    } else if (r.state === 'gone') { return;
    } else if (r.state === 'swept') {
      // (Rolled along in the thick of it, up and down.)
      const g = r.rag, h = R.headingAt(r.s ?? 0), v = r.out === 'slide' ? this.slide.v * 0.9 : 0, k = Math.min(1, dt * 6), rise = r.out === 'slide' ? 1.2 + 1.2 * Math.sin(r.t * 5 + r.i) : 0;
      if (v) g.kick((Math.cos(h) * v - g.v.x) * k, 0, (-Math.sin(h) * v - g.v.z) * k);
      g.step(dt, (x, z) => L.terrainHeight(x, -z) + rise, []);
      r.x = g.c.x; r.y = -g.c.z; r.z = g.c.y - 0.5; r.vx = g.v.x; r.vy = -g.v.z; r.vz = g.v.y; r.t += dt; r.hoo?.tumble(dt, g, 1);
      if (r.t > SWEPT) { r.state = 'gone'; g.active = false; sk.clearLoose(); if (r.hoo) r.hoo.root.visible = false; for (const m of [...sk.skis, ...sk.poles]) m.visible = false; return; }
    } else if (r.state === 'down') {
      const g = r.rag, spots = L.obstaclesNear(g.c.x, -g.c.z);
      g.step(dt, (x, z) => L.terrainHeight(x, -z) + L.snowDepthAt(x, -z) * 0.55, spots);
      r.x = g.c.x; r.y = -g.c.z; r.z = g.c.y - 0.5; r.vx = g.v.x; r.vy = -g.v.z; r.vz = g.v.y; r.t += dt;
      const sp = g.v.length();
      if (g.hit > 3 && near < 90 && (r.puffT = (r.puffT ?? 0) - dt) <= 0) { r.puffT = 0.12; ctx.puffs.burst(r.x, -r.y, L.terrainHeight(r.x, r.y) + 0.2, Math.round(Math.min(45, 8 + g.hit * 3)), Math.min(1.4, 0.4 + g.hit / 14)); if (near < 40) ctx.sound?.thud(Math.min(1, g.hit / 12) * (1 - near / 50)); }
      if (sk.ctx.trail && sp > 1 && g.c.y - L.terrainHeight(r.x, r.y) < 0.9 && (r.markT = (r.markT ?? 0) + sp * dt) > 0.5) { r.markT = 0; ctx.trail.furrow(r.x - g.v.x * 0.04, g.c.z - g.v.z * 0.04, r.x, g.c.z, 0.7, 0.7, 0.4); }
      r.hoo?.tumble(dt, g, L.snowDepthAt(r.x, r.y));
      if (g.still > 0.35 || r.t > 6) { g.active = false; r.state = 'sit'; r.t = 0; r.vx = r.vy = r.vz = 0; r.hoo?.sit(r.x, r.y, L); }
    } else if (r.state === 'sit') {
      r.t += dt; r.hoo?.dazed(dt);
      if (r.t > (this.slide ? STUN * 0.3 : STUN)) {
        // Up, and in one hop back into the skis; over the bank, back onto the course.
        r.state = 'hop'; r.t = 0; const f = R.frame(r.x, r.y), at = clamp(this.traps?.clear(f.s) ?? f.s, R.top, R.finish + 80), T = R.track, w = T ? clamp(f.w, -T.floor + 0.6, T.floor - 0.6) : f.w, [x, y] = R.at(at, w);
        r.from = { x: r.x, y: r.y, z: r.z }; r.hopTo = { x, y, z: L.terrainHeight(x, y) + 0.15, h: R.headingAt(at) }; r.hopFor = UP + Math.hypot(x - r.x, y - r.y) * 0.05; sk.clearLoose();
      }
    } else if (r.state === 'hop') {
      r.t += dt; const k = Math.min(1, r.t / r.hopFor), a = r.from, b = r.hopTo, far = Math.hypot(b.x - a.x, b.y - a.y);
      r.x = a.x + (b.x - a.x) * k; r.y = a.y + (b.y - a.y) * k; r.z = a.z + (b.z - a.z) * k + (0.9 + far * 0.12) * 4 * k * (1 - k);
      r.hoo?.hop(dt, k, r, b.h);
      if (k === 1 && r.out) { r.state = 'perch'; r.player.pos = { x: b.x, y: b.y, z: b.z }; sk.equip(b.x, b.y, b.h); s.z = b.z - 0.1; }
      else if (k === 1) { r.state = 'ski'; r.player.pos = { x: b.x, y: b.y, z: b.z }; sk.equip(b.x, b.y, b.h); sk.s.vx = Math.cos(b.h) * 3; sk.s.vy = Math.sin(b.h) * 3; r.wobble = 0; r.chasing = 6; r.cool = 0.6; if (near < 60) ctx.puffs.burst(r.x, -r.y, b.z, 14, 0.6); }
    }
    const f = R.frame(r.x, r.y); r.s = f.s; r.w = f.w;
  }

  // Where to put the skis. (Sets the stick, as a thumb would.)
  think(r, dt) {
    const { L } = this, R = L.run, s = r.skis.s, st = r.player.stick, k = r.player.keys, v = Math.hypot(s.vx, s.vy), T = R.track;
    r.t += dt; r.chasing = Math.max(0, r.chasing - dt); k.clear();
    if (this.t < r.lag) { st.x = st.y = 0; return; }
    const { s: at, w } = R.frame(s.x, s.y);
    if (s.air) { st.x = st.y = 0; return; }
    if (!r.finished && !T && L.ravine) return this.pick(r, dt, at, w, v);
    if (r.finished) {
      // Down: over to the others below the finish, and stop there to cheer whoever's still coming. (Mind out.)
      r.spot ??= CROWD[this.racers.filter((o) => o.spot).length % CROWD.length];
      const left = R.finish + r.spot[0] - at, look = clamp(v * 0.45, 3, 10), most = Math.sqrt(14 * Math.max(0, left)) + 0.4;
      if (left < 0.7) r.parked = true;
      // (A hockey stop, better than a snowplough can do: hard on the edges, and round across the slope.)
      const slow = r.parked ? Math.exp(-7 * dt) : v > most ? Math.max(most / v, 1 - 18 * dt / v) : 1; s.vx *= slow; s.vy *= slow;
      if (r.parked) { st.x = 0; st.y = -1; if (v < 3) { s.h += wrap(R.headingAt(at) + (r.spot[1] > 0 ? 1.4 : -1.4) - s.h) * Math.min(1, dt * 5); r.hoo?.cheer(r.rank); } return; }
      const [px, py] = R.at(at + look, w + clamp(r.spot[1] - w, -look * 0.6, look * 0.6)), off = wrap(Math.atan2(py - s.y, px - s.x) - (v > 3 ? Math.atan2(s.vy, s.vx) : s.h));
      st.x = clamp(-off * 3.5, -1, 1); st.y = v > most - 1 ? -1 : 0; if (v < 4 && left > 4) k.add('KeyJ'); return;
    }
    // The bend ahead, and how far out round it this one likes to go: up the wall, the faster the farther.
    const look = clamp(v * 0.5, 5, 15), bend = R.bendAt?.(at + look * 0.8) ?? 0, sharp = Math.min(1, Math.abs(bend) * 32), out = T ? T.floor - 0.8 : 5;
    r.blurT -= dt; if (r.blurT <= 0) { r.blurT = 0.6 + Math.random() * 1.4; r.slip = (Math.random() - 0.5) * 3.2 * (1.15 - r.skill); if (Math.random() < 0.3) r.lane = clamp(r.lane + (Math.random() - 0.5) * 3, -3.8, 3.8); }
    let to = r.lane * (1 - 0.45 * sharp) + r.slip - Math.sign(bend) * sharp * (0.6 + 2.6 * clamp((v - 14) / 14, 0, 1));
    // Somebody in the way? Round them, on whichever side there's more room. (Or, if it's him, and they're that sort…)
    let shove = false;
    for (const o of this.all) {
      if (o === r || o.finished) continue;
      const ds = o.s - at, dw = o.w - w, ov = (o.vx * s.vx + o.vy * s.vy) / (v || 1), still = o.state !== 'ski' && !o.up;
      if ((o.chuck || o.friend) && r.pushy > 0.4 && o.up && Math.abs(ds) < 3.5 && Math.abs(dw) < 3.4 && r.cool <= 0 && Math.sin(this.t * 0.9 + r.i * 2.1) > 1 - r.pushy * 1.3) { to = o.w; shove = true; break; }
      if (ds < 0.3 || ds > (still ? 4 + v * 0.9 : 9) || Math.abs(dw) > 1.6 || v - ov < (still ? 0 : 0.6)) continue;
      const side = Math.abs(o.w) > out - 1.4 ? -Math.sign(o.w) : dw === 0 ? (r.i % 2 ? 1 : -1) : -Math.sign(dw);
      to = o.w + side * 2; break;
    }
    // Something coming down across the way, or lying there? The way round it; or over it, at the last moment.
    let see = this.falls && !shove ? this.falls.ahead(at, w, 9 + v * 1.7, r.blind) : null;
    if (this.traps) { const o = this.traps.ahead(at, w, 12 + v * 2.2, r, v); if (o && (!see || o.now < see.now || o.stop)) see = o; }
    // (Told to wait: over to the side, and stop.)
    if (see?.stop) { const left = see.stop - at, most = Math.sqrt(12 * Math.max(0, left)) + (left > 0.3 ? 0.5 : 0); if (v > most) { const k = Math.max(most / v, 1 - (20 * dt) / v, 0); s.vx *= k; s.vy *= k; } if (left < 0.6) { st.x = 0; st.y = -1; r.hoo?.cheer(9); return; } }
    if (see) { to = see.to; r.dash = !!see.dash; if (see.jump && see.now < 1.2 + v * 0.3 && !s.air) r.skis.popReq = 'high'; } else r.dash = false;
    to = clamp(to, -out - (sharp > 0.4 ? 2.5 : 0), out + (sharp > 0.4 ? 2.5 : 0));
    r.to += (to - r.to) * Math.min(1, dt * (shove || see?.exact ? 7 : 3));
    const [px, py] = R.at(at + look, r.to), want = Math.atan2(py - s.y, px - s.x), off = wrap(want - Math.atan2(s.vy, s.vx || 1e-3)), offH = wrap(want - s.h);
    st.x = clamp(-(v > 4 ? 0.65 * off + 0.35 * offH : offH) * 4.2, -1, 1);
    // How fast can the next stretch be taken? (And flat out, how fast do they dare?)
    let most = 0; for (let d = 4; d < 8 + v * 1.1; d += 4) most = Math.max(most, Math.abs(R.bendAt?.(at + d) ?? 0) * (1 - 0.25 * d / (8 + v * 1.1)));
    // (They pull themselves together when he's well ahead, and look round for him when they are: the race stays a race.)
    const push = clamp((this.pace - at) / 45, -this.wait, 1.5) + (r.chasing > 0 ? 0.3 : 0), dare = DARE[0] + DARE[1] * r.skill * r.form + DARE[2] * push;
    if (T?.slippery) for (const q of T.slicks) if (at > q.from - 8 - v && at < q.to && r.to > q.across[0] - 1 && r.to < q.across[1] + 1) most = Math.max(most * 1.5, 0.012);   // (gently, over the ice)
    const can = Math.min(dare + 1.5, (BEND[0] + BEND[1] * r.skill * r.form + BEND[2] * push) * Math.sqrt(0.03 / Math.max(most, 1e-4)));
    if (r.dash) { st.y = v < 27 ? 1 : 0; return; }
    if (see?.slow) { st.y = v > 7 ? -1 : 0; if (v > 9) { const q = Math.max(0, 1 - (9 * dt) / v); s.vx *= q; s.vy *= q; } return; }
    st.y = v > can + 5 ? -1 : v > can + 2 ? -0.6 : v < Math.min(can, dare) && r.nerve > 0.4 + 0.5 * Math.abs(st.x) ? 1 : 0;
    if (v < 11 && Math.abs(st.x) < 0.5) { k.add('KeyJ'); st.y = 0; }
  }

  // The same on an open face: nothing says which way to go, so they look ahead down a fan of ways and take the clearest.
  pick(r, dt, at, w, v) {
    const { L, slide: A } = this, R = L.run, s = r.skis.s, st = r.player.stick, k = r.player.keys, half = L.ravine.half, look = clamp(v * 0.7, 7, 18), far = 10 + v * 1.45;
    r.blurT -= dt; if (r.blurT <= 0) { r.blurT = 1 + Math.random() * 2; r.route = clamp(r.route + (Math.random() - 0.5) * 0.9, -0.7, 0.7); r.slip = (Math.random() - 0.5) * 2.4 * (1.15 - r.skill); }
    // (Whoever's by him, and that sort, leans on him.)
    const me = this.guests?.nearest(at) ?? this.chuck, shove = r.pushy > 0.4 && me.up && Math.abs(me.s - at) < 3.5 && Math.abs(me.w - w) < 3.4 && r.cool <= 0 && Math.sin(this.t * 0.9 + r.i * 2.1) > 1 - r.pushy * 1.3;
    if ((r.seekT -= dt) <= 0) {
      r.seekT = 0.12 + Math.random() * 0.06;
      const like = R.centre(at + far) + r.route * half(at + far); let best = 1e9, to = w; r.tight = 0;
      for (let i = -6; i <= 6; i++) {
        const c = w + Math.sign(i) * (i * i * 0.42 + Math.abs(i) * 0.6); let hard = 0, cost = Math.abs(c - w) * 0.16 + Math.abs(c - like) * 0.12;
        for (let d = 3; d < far; d += 2) {
          const q = at + d, cw = w + (c - w) * Math.min(1, d / look), [x, y] = R.at(q, cw), near = 1.5 - d / far, room = half(q) - 1.5 - Math.abs(cw - R.centre(q));
          if (room < 0) cost += Math.min(6, -room) * 1.2 * near;
          for (const o of L.obstaclesNear(x, y)) { const e = Math.hypot(o.x - x, o.y - y) - o.r - 0.6; if (e < 1.5) hard += (e < 0 ? 30 : 7 * (1 - e / 1.5)) * near; }
          if (A && A.at(cw) > q - 7) cost += 14 * near;
        }
        for (const o of this.all) if (o !== r && !o.out && !o.finished) { const ds = o.s - at, still = o.state !== 'ski' && !o.up; if (ds > 0.3 && ds < (still ? far : 10) && Math.abs(o.w - c) < 1.5) cost += still ? 12 : 4 * (1 - r.pushy * 0.6); }
        cost += hard; if (cost < best) { best = cost; to = c; r.tight = hard; }
      }
      r.want = to;
    }
    const to = shove ? me.w : r.want + r.slip * Math.min(1, 6 / (1 + r.tight));
    r.to += (to - r.to) * Math.min(1, dt * 8);
    const [px, py] = R.at(at + look, r.to), want = Math.atan2(py - s.y, px - s.x), off = wrap(want - Math.atan2(s.vy, s.vx || 1e-3)), offH = wrap(want - s.h);
    st.x = clamp(-(v > 4 ? 0.65 * off + 0.35 * offH : offH) * 4, -1, 1);
    // (Flat out, but for the trees; and nobody brakes for the crevasse.)
    const push = clamp((this.pace - at) / 45, -this.wait, 1.5) + (r.chasing > 0 ? 0.6 : 0) + (A && at - A.at(w) < 32 ? 0.9 : 0), leap = L.ravine.gaps?.[0], jump = leap && at > leap.at - 130 && at < leap.at + 5;
    const can = Math.max(jump ? 24 : 0, (DARE[0] + DARE[1] * r.skill * r.form + DARE[2] * push) * (r.tight > 12 && !jump ? 0.8 : 1));
    st.y = v > can + 5 ? -1 : v > can + 2 ? -0.6 : v < can && (jump || r.nerve > 0.4 + 0.5 * Math.abs(st.x)) ? 1 : 0;
    if (v < 11 && Math.abs(st.x) < 0.5) { k.add('KeyJ'); st.y = 0; }
  }

  // ---------- bumping into each other ----------
  collide() {
    const { all } = this;
    for (const r of all) if (!(Math.hypot(r.x - r.lx, r.y - r.ly) < 4)) { r.lx = r.x; r.ly = r.y; r.lz = r.z; }   // (just put here, not come here)
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j]; if (a.state === 'hop' || b.state === 'hop' || a.out || b.out) continue;
      // (Racing friends: whoever's on their own screen feels it there, at once, and tells the rest: guests.js. Two who are both elsewhere are none of this one's business.)
      const other = a.far || b.far; if (other && !a.chuck) continue;
      const ra = this.wide(a), rb = this.wide(b), reach = ra + rb; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), dz = b.z - a.z, gone = 0;
      // Did they meet on the way here? (Going past somebody standing still it's a metre or more a frame: looked at only where
      // he ends up, he'd be through them, or half through, and out the other side.)
      const ox = b.lx - a.lx, oy = b.ly - a.ly, mx = dx - ox, my = dy - oy, mm = mx * mx + my * my, cc = ox * ox + oy * oy - reach * reach, bb = ox * mx + oy * my;
      if (mm > 0.01 && mm < 16 && cc > 0 && bb < 0 && bb * bb > mm * cc) {
        const u = (-bb - Math.sqrt(bb * bb - mm * cc)) / mm;
        if (u <= 1) { const oz = b.lz - a.lz; gone = 1; dx = ox + mx * u; dy = oy + my * u; dz = oz + (dz - oz) * u; d = reach - 1e-6; }
      }
      if (d > reach || dz > (a.chuck || a.friend ? CHUCK_TALL : TALL) * (this.low(a) ? 0.45 : 1) || -dz > TALL * (this.low(b) ? 0.45 : 1)) continue;
      // Down on top of somebody: they're flattened, and it's a springboard.
      const top = dz < -0.7 && a.vz < b.vz - 1.5 ? [a, b] : dz > 0.7 && b.vz < a.vz - 1.5 ? [b, a] : null;
      if (top && top[0].skis.on && top[0].skis.s.air) { if (!top[0].friend) this.squash(...top); continue; }
      const nx = d > 1e-3 ? dx / d : 1, ny = d > 1e-3 ? dy / d : 0, into = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, over = reach - d;
      const ma = 1 / this.mass(a), mb = 1 / this.mass(b), all_ = ma + mb;
      // (Put where they'd be, just touching.)
      const sx = gone ? a.x + nx * reach - b.x : nx * over, sy = gone ? a.y + ny * reach - b.y : ny * over;
      if (other) { const k = b.friend && b.up ? ma / all_ : 1; this.shift(a, -sx * k, -sy * k); }   // (a's him: he's always first)
      else { this.shift(a, -sx * ma / all_, -sy * ma / all_); this.shift(b, sx * mb / all_, sy * mb / all_); }
      if (into <= 0) continue;
      const J = (1 + BOUNCE) * into / all_, ka = J * ma, kb = J * mb;
      // (Shoulder to shoulder there's more in it than how fast they met: whoever's steering into it is leaning too.)
      const lean = (r, s) => { const q = r.skis; if (!q.on || q.s.air) return 0; const side = -Math.sin(q.s.h) * nx + Math.cos(q.s.h) * ny; return Math.max(0, -q.s.steer * side * s) * 1.6; };
      const la = lean(a, 1), lb = lean(b, -1);
      if (other) { if (!this.guests.bump(b, nx, ny, [ka + lb * ma, into + lb], [kb + la * mb, into + la])) continue; }
      else { this.push(a, -nx, -ny, ka + lb * ma, into + lb, b); this.push(b, nx, ny, kb + la * mb, into + la, a); }
      const hit = into + la + lb;
      if (hit > 1 && (a.chuck || b.chuck || Math.min(a.near ?? 99, b.near ?? 99) < 30)) this.ctx.sound?.bump(Math.min(1, hit / 10) * (a.chuck || b.chuck ? 1 : 0.4));
      if (hit > 2) this.ctx.puffs.burst((a.x + b.x) / 2, -(a.y + b.y) / 2, (a.z + b.z) / 2 + 0.7, Math.round(Math.min(40, hit * 4)), Math.min(1.2, 0.3 + hit / 14));
    }
  }
  // (Where everyone was, for the next frame.)
  mark() { for (const r of this.all) { r.lx = r.x; r.ly = r.y; r.lz = r.z; } }
  wide(r) { return r.chuck || r.friend ? CHUCK_WIDE : r.state === 'ski' ? WIDE : 0.5; }
  low(r) { return r.chuck ? !!this.ctx.player.tumble : r.state !== 'ski' && r.state !== 'walk'; }
  mass(r) { return r.chuck && !r.up && !this.ctx.player.tumble ? 6 : r.mass; }
  shift(r, dx, dy) {
    if (r.chuck ? r.up : r.state === 'ski') { r.skis.s.x += dx; r.skis.s.y += dy; }
    else if (r.state === 'down') { const g = r.rag; for (let i = 0; i < g.p.length; i += 3) { g.p[i] += dx; g.q[i] += dx; g.p[i + 2] -= dy; g.q[i + 2] -= dy; } }
    r.x += dx; r.y += dy;
  }
  // Knocked: dv m/s the way (nx, ny). hard: how hard, from what (by).
  push(r, nx, ny, dv, hard, by) {
    if (r.state === 'sit') { if (hard > 3) { r.state = 'down'; r.t = 0; this.go(r, nx * dv, ny * dv, 2); } return; }
    if (r.state === 'down') { r.rag.kick(nx * dv, 0.25 * dv, -ny * dv); r.t = Math.min(r.t, 2); r.vx += nx * dv; r.vy += ny * dv; return; }
    if (r.chuck && !r.up) { const g = this.ctx.player.rag; if (this.ctx.player.tumble && g.q && !g.driven) for (const q of g.q) { q.x -= nx * dv * (g.h ?? 1 / 240); q.z += ny * dv * (g.h ?? 1 / 240); } return; }
    const s = r.skis.s; s.vx += nx * dv; s.vy += ny * dv; r.vx = s.vx; r.vy = s.vy;
    // (Somebody he's just sent flying, flying into somebody else: that's his doing too.)
    const his = !!by && (by.chuck || by.friend || (by.state === 'down' && this.t - by.bowledAt < 3));
    // (Among themselves they're used to elbows, all the more so at the start, where nobody goes over.)
    if (!r.chuck && !his && this.t < (this.slide ? 7 : 4)) return;
    const limit = r.chuck ? (by?.friend ? PAL_TOPPLE : CHUCK_TOPPLE) : his ? TOPPLE : TOPPLE * 1.7, low = by && this.low(by) ? 0.75 : 1;   // (somebody lying in the snow is easier to trip over)
    r.wobble += hard / (limit * low) * (s.air ? 1.3 : 1); r.hoo?.knock(hard, nx, ny);
    if (r.chuck) { const P = this.ctx.player; P.camShake = Math.max(P.camShake ?? 0, Math.min(0.8, hard / 12)); if (r.wobble >= 1) { r.wobble = 0; r.skis.crash(by?.friend ? 'pal' : 'hoo'); this.ctx.onHit?.('hoo', by); } return; }
    if (r.wobble >= 1) { r.byChuck = his && !by.friend; r.blow = { nx, ny, hard }; r.skis.crash('hoo'); }
    else if (by?.chuck && hard > 1.2) this.shout(r, 'oi');
  }
  // Landed on from above.
  squash(a, b) {
    if (b.far) { if (!this.guests.bump(b)) return; }
    const s = a.skis.s; if (!a.far) { s.vz = Math.max(5.5, -s.vz * 0.55); s.z = Math.max(s.z, b.z + 1.2); a.z = s.z; a.vz = s.vz; } if (a.chuck) this.ctx.onHit?.('bounce', b);
    this.ctx.sound?.boing(a.chuck || b.chuck ? 1 : 0.3); this.ctx.puffs.burst(b.x, -b.y, b.z + 0.3, 40, 1);
    if (b.chuck) { if (b.up) { b.skis.crash('hoo'); this.ctx.onHit?.('hoo', a); } } else if (b.state === 'ski' && !b.far) { b.byChuck = !!a.chuck; b.blow = { nx: 0, ny: 0, hard: 6 }; b.skis.crash('hoo'); }
  }
  // A Hoo comes off their skis, for whatever reason: the skis go flying, and so do they.
  fall(r) {
    const s = r.skis.s, b = r.blow, why = r.skis.crashed?.why, hv = r.player.hv; r.blow = null;
    r.player.ride?.thrown?.(); r.player.ride = null; r.falls++; r.state = 'down'; r.t = 0; r.wobble = 0;
    if (r.byChuck) { r.byChuck = false; this.chuck.downed++; r.bowledAt = this.t; this.ctx.onHit?.('down', r); }
    this.shout(r, 'yelp');
    // (Tripped, their feet stop and the rest of them carries on over; hit from one side, they spin away from it.)
    const sp = Math.hypot(s.vx, s.vy) || 1, up = why === 'tree' || why === 'rock' ? 2 : 1.5 + (b ? Math.min(3.5, b.hard * 0.35) : 1);
    const vx = why === 'hoo' ? s.vx : hv.x, vy = why === 'hoo' ? s.vy : hv.y, over = 3 + Math.min(7, sp * 0.3);
    // (Turning about a line across the way they're going: over they go, head first.)
    this.w.set(-s.vy / sp * over, 0, -s.vx / sp * over); if (b) this.w.y += (Math.random() < 0.5 ? -1 : 1) * Math.min(9, b.hard); else this.w.y += (Math.random() - 0.5) * 6;
    if (b && b.hard > 3) { this.w.x -= b.ny * b.hard * 0.8; this.w.z -= b.nx * b.hard * 0.8; }
    // (On down the slope, with a hop: level, they'd sail out over it.)
    const g = r.skis.slopeAt(s.x, s.y, s.z); this.v.set(vx, (s.air ? s.vz : g.x * vx + g.y * vy) + up, -vy);
    r.rag.start({ rig: r.hoo?.rig ?? null, pos: r.hoo ? null : new Vector3(s.x, s.z, -s.y), yaw: s.h + Math.PI / 2, vel: this.v, spin: this.w }); r.hoo?.fell();
    r.x = s.x; r.y = s.y; r.z = s.z; r.vx = vx; r.vy = vy; r.vz = up;
  }
  go(r, vx, vy, up) { r.rag.start({ rig: r.hoo?.rig ?? null, pos: r.hoo ? null : new Vector3(r.x, r.z, -r.y), vel: this.v.set(vx, up, -vy), spin: this.w.set((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6) }); r.hoo?.fell(); }
  shout(r, what) { if (r.near < 45) this.ctx.sound?.hoo(what, (1 - r.near / 50) * 0.9, r.hoo?.pitch ?? 1); }

  // How many he's sent flying in the last few seconds.
  bowled() { return this.racers.filter((r) => r.state === 'down' && this.t - r.bowledAt < 3).length; }

  // He's down, with so many points.
  home(score) { const me = this.chuck; me.finished = Math.max(this.t, 0.01); me.score = score; this.rank(); }
  // Who's ahead of whom, of those who are down. (As many points: whoever was down first.)
  order(a, b) { return (this.points ? (b.score ?? 0) - (a.score ?? 0) : 0) || a.finished - b.finished; }
  rank() { this.all.filter((r) => r.finished).sort((a, b) => this.order(a, b)).forEach((r, i) => { r.rank = i + 1; }); }
  // Whoever's still to come.
  get awaited() { return this.racers.filter((r) => !r.finished && !r.out); }
  // How it ended, for him.
  result() { const me = this.chuck, first = this.racers.filter((r) => r.finished).sort((a, b) => this.order(a, b))[0]; return { lost: this.racers.filter((r) => r.out).length, place: me.rank, of: this.all.length, downed: me.downed, winner: first ?? null, by: !first ? 0 : this.points ? first.score - me.score : me.finished - first.finished }; }
}
// (Stand-ins, for tests.)
const thing = () => ({ position: { copy() {}, clone: () => new Vector3() }, quaternion: { copy() {}, clone: () => ({ setFromUnitVectors() {}, premultiply() {}, setFromEuler() {} }) }, visible: false });
const BODY = { thigh: 0.21, shin: 0.19, foot: 0.06, R: 0.25, T: 0.54, upperArm: 0.22, foreArm: 0.21, armR: 0.05, legR: 0.045, headR: 0.21, neck: 0.08, hipW: 0.11, hipsY: 0.46, shoulderY: 0.42, shoulderX: 0.21 };
