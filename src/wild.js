// The back country: a course whose snow can come down on him. The snow moving (snow/slide.js), what breaks off and starts it
// (snow/lips.js), the tunnel's icicles (cave.js), and what all that does to Chuck.
import { SnowSlide } from './snow/slide.js';
import { Lips, overSnow } from './snow/lips.js';
import { Icicles } from './cave.js';
import { rng } from './util3d.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Wild {
  // ctx: SkiRun's. run: the SkiRun.
  constructor(ctx, run) {
    Object.assign(this, { ctx, run }); const { L, sound, toast, player, puffs } = ctx;
    this.slide = new SnowSlide(L, { dig: 0.002, most: 700, rub: 0.5 });   // (heavier going than the Whoomph's: it takes less along with it, and heaps up sooner; and pieces roll down on top, lips.js)
    this.lips = new Lips(L, this.slide, rng(`${L.course.id} lips`)); overSnow(L, this.slide, this.lips); if (ctx.lite) this.lips.clumps.max = 110;
    this.ice = L.ravine.roof ? new Icicles(L, rng(`${L.course.id} icicles`)) : null;
    // (A friend's set the slope off: race.js, guests.js. Down it comes here too, from where they are.)
    ctx.onSlab = (r) => { const B = L.ravine.face?.loose?.slab; if (B && this.slab === null && r && !run.race?.held) this.release(B, r.w, r); };
    this.slab = null; this.roar = { on: false, near: 200, poured: 0, t: 0 }; this.told = {}; this.toss = 0;
    const say = (k, ...lines) => { const n = this.told[k] = (this.told[k] ?? 0) + 1; if (n <= lines.length && (k === 'under' || performance.now() > (this.quiet ?? 0))) { toast(lines[n - 1]); this.quiet = performance.now() + 1100; } }, near = (d) => clamp(1.15 - d / 75, 0, 1);
    this.say = say; const on = this.lips.on;
    on.groan = (q, d) => { sound?.groan(near(d)); if (d < 48) q.row.kind === 'bridge' ? say('sag', 'It’s sagging…') : say('groan', 'Grrrooooan…', '…that didn’t sound good.'); };
    on.crack = (q, d) => { sound?.crack(near(d)); if (d < 60) { player.camShake = Math.max(player.camShake ?? 0, 0.8 * near(d)); if (this.lips.riding?.row === q.row) say('under', 'It’s going! GET OFF!'); else if (q.row.kind === 'rim') say('rim', 'Look out ABOVE!', 'Here comes another!', 'And another!'); else if (q.row.kind === 'bridge') say('bridge', 'There goes the bridge!'); } };
    on.smash = (q, x, y, z, sp) => { const d = Math.hypot(x - player.pos.x, y - player.pos.y); sound?.crump(near(d) * Math.min(1, sp / 14)); for (let i = 0; i < 2 && d < 60; i++) run.balls?.seed(x + (Math.random() - 0.5) * 3, y + (Math.random() - 0.5) * 3, q.v.x + (Math.random() - 0.5) * 5, q.v.y + (Math.random() - 0.5) * 5, 2, 0.1 + 0.15 * Math.random()); this.look?.burst(x, y, z, Math.min(1.6, 0.5 + q.volume * 0.05)); if (d < 60) player.camShake = Math.max(player.camShake ?? 0, 0.7 * near(d)); };
    on.hit = (b) => this.hit(b, Math.hypot(b.vx - this.v.x, b.vy - this.v.y, b.vz - this.v.z), // (A big one he could see coming flattens him; one from behind only shoves him.)
      b.r > 0.85 && (b.x - player.pos.x) * this.v.x + (b.y - player.pos.y) * this.v.y > 0 ? 'block' : null);
    if (this.ice) { this.ice.onFall = (i, d) => sound?.tinkle(0.5 * near(d), true); this.ice.onSmash = (i, d) => { sound?.tinkle(near(d)); puffs.burst(i.x, -i.y, i.floor + 0.2, 10, 0.7); }; this.ice.onHit = (i) => this.hit({ x: i.x, y: i.y, r: 0.4, vx: 0, vy: 0 }, 12, 'icicle'); }
  }
  reset() { this.slide.reset(); this.lips.reset(); this.ice?.reset(); this.told = {}; this.toss = this.owed = this.cutLoose = 0; this.slab = null; }

  // Something's come down on him. (what: a crash, if it's hard enough; null: only a shove.)
  hit(b, sp, what) {
    const { player, sound } = this.ctx, sk = this.run.skis, s = sk.s; sound?.bump(Math.min(1, sp / 14)); player.camShake = Math.max(player.camShake ?? 0, Math.min(1, sp / 12));
    if (!sk.on) return;
    if (what && sp > (what === 'block' ? 11 : 9)) { sk.crash(what); return; }
    const k = Math.min(0.45, b.r * b.r * 0.9); s.vx += (b.vx - s.vx) * k; s.vy += (b.vy - s.vy) * k;
  }

  landed(a) { if (a.into < -7) { const p = this.run.skis.s; this.lips.shake(p.x, p.y, p.z, clamp((-a.into - 3) / 14, 0, 1.4)); } }

  // On a steep face the snow he cuts loose comes down after him: the harder he turns, the more of it. It runs down the hollows,
  // and spares the ribs between them.
  cut(dt, sp) {
    const { player, L } = this.ctx, F = L.ravine.face?.loose, zero = L.ravine.face?.zero ?? 0, s = this.run.skis.s, P = player.pos; if (!F || sp < 3) return;
    const q = L.run.frame(P.x, P.y).s - zero; if (q < F.from || q > F.to) return;
    this.owed = (this.owed ?? 0) + dt * F.much * Math.min(1.6, (sp / 15) * (0.45 + Math.abs(s.steer ?? 0) + (s.plough ?? 0)));
    if (this.slab === null && F.slab && q > F.slab.at) { this.release(F.slab, L.run.frame(P.x, P.y).w); this.run.race?.guests?.slab(); }
    if (this.owed < 0.5) return; const back = 6 + Math.random() * 5; this.slide.pour(P.x - (this.v.x / sp) * back + (Math.random() - 0.5) * 3, P.y - (this.v.y / sp) * back + (Math.random() - 0.5) * 3, this.owed, this.v.x * 0.7, this.v.y * 0.7, 2.6);
    this.cutLoose = (this.cutLoose ?? 0) + this.owed; this.owed = 0; this.say('loose', 'It’s all coming down after you! Get up on a rib!');
  }

  // And before long the whole slope above him goes: down every hollow near him at once.
  // (by: which of his friends did it.)
  release(B, w, by = null) {
    const { L, sound, player } = this.ctx, R = L.run, top = B.from + L.ravine.face.zero, s = top + 22, z = (a) => L.terrainHeight(...R.at(s, a)), from = [];
    for (let a = -L.ravine.half(s) + 3; a < L.ravine.half(s) - 3; a += 0.5) if (z(a) < z(a - 0.5) && z(a) <= z(a + 0.5) && z(a) < Math.max(z(a - 8), z(a + 8)) - 1 && a - (from.at(-1) ?? -99) > 6) from.push(a);
    this.slab = { ...B, from: from.sort((a, b) => Math.abs(a - w) - Math.abs(b - w)).slice(0, this.ctx.lite ? 3 : 4), s: top, t: 0 };
    const far = by ? Math.abs(R.frame(player.pos.x, player.pos.y).s - top) : 0, near = clamp(1.2 - far / 350, 0, 1); sound?.crack?.(near); sound?.crump?.(near); if (near > 0) player.camShake = Math.max(player.camShake ?? 0, near); this.quiet = 0;
    if (by) { if (near > 0) this.ctx.toast?.(`WHOOMPH! ${by.name} set the whole slope off!`); } else this.say('slab', 'WHOOMPH! It’s ALL going! Get up on a rib!', 'There it goes again! Up on a rib!', 'WHOOMPH!');
  }
  slabs(dt) {
    const B = this.slab, R = this.ctx.L.run; if (!B || B.t > B.long) return; B.t += dt; B.owed = (B.owed ?? 0) + dt; if (B.owed < 0.07) return; const h = R.headingAt(B.s);
    for (const w of B.from) { const [x, y] = R.at(B.s + Math.random() * 6, w + (Math.random() - 0.5) * 4), v = B.owed * B.much * Math.min(1, B.t * 3); this.slide.pour(x, y, v, Math.cos(h) * B.fast, Math.sin(h) * B.fast, 3); this.cutLoose = (this.cutLoose ?? 0) + v; }
    B.owed = 0;
  }

  // (His friends: what holds him up has to hold them too, and it comes down after them the same.)
  others() { return (this.run.race?.guests?.pals ?? []).filter((r) => !r.out).map((r) => ({ x: r.x, y: r.y, z: r.z, v: Math.hypot(r.vx, r.vy), on: r.state === 'ski' && !r.skis.s.air })); }

  update(dt) {
    const { player, L } = this.ctx, sk = this.run.skis, s = sk.s, P = player.pos, on = sk.on && !s.air && !s.rail;
    const v = this.v = sk.on ? { x: s.vx, y: s.vy, z: s.vz } : { x: player.hv.x, y: player.hv.y, z: 0 }, sp = Math.hypot(v.x, v.y);
    this.lips.update(dt, this.me = { x: P.x, y: P.y, z: sk.on ? s.z : P.z, v: sp, on: on || (!sk.on && player.onGround), g: on ? clamp(s.N ?? 1, 0.5, 3) : 1 }, this.others());
    if (on) this.cut(dt, sp); this.slabs(dt);
    if (player.tumble) this.lips.clumps.part(P.x, P.y, P.z, 1.1, dt);
    this.slide.update(dt, this.me); this.ice?.update(dt, this.me);
    // The snow running down on him: caught in it, he can ride it out if he goes with it. Across it, or slower than it, it has his feet from under him.
    const f = L.flowAt(P.x, P.y), rel = Math.hypot(f.u - v.x, f.v - v.y);
    if (on && f.h > 0.12) {
      this.say('ride', 'You’re in it! Ride it out!'); this.toss += dt * (Math.min(1.6, f.h) * Math.max(0, rel - 5) / 10 + (f.h > 1.6 ? 0.25 : 0) + (this.slab && f.h > 0.4 ? 1.2 * f.h : 0)); player.camShake = Math.max(player.camShake ?? 0, 0.25 + 0.4 * Math.min(1, this.toss));
      if (this.toss > 1) { this.toss = 0; sk.crash('slide'); }
    } else this.toss = Math.max(0, this.toss - dt * 0.8);
    // How near it is, for the noise it makes.
    let near = 200; const F = this.slide.fast; for (let i = 0, n = Math.min(40, F.length); i < n; i++) { const [x, y] = this.slide.where(F[Math.floor((i * F.length) / n)]); near = Math.min(near, Math.hypot(x - P.x, y - P.y)); }
    const R = this.roar; R.on = F.length > 3; R.t = R.on ? R.t + dt : 0; R.near = Math.max(near, 60 - this.slide.moving * 0.3); if (R.on && near < 28) player.camShake = Math.max(player.camShake ?? 0, 0.45 * (1 - near / 28));
  }
  get tonnes() { return Math.round(this.lips.tonnes + (this.cutLoose ?? 0) * 0.3); }
}
