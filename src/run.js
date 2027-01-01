// Skiing a course: down it as often as you like, crashing as spectacularly as you can. Starts at
// the top on skis. After a wipeout: clip back in where you are, or back to the top. Records (the
// longest flight, the biggest spin, the longest tumble…) are kept on this device.
import { GateRun, GATE_POINTS, trickName, spinOf, flipOf } from './challenge.js';
import { Skis } from './skis.js';
import { Tricks, num } from './tricks.js';
import { GrabChain } from './freestyle.js';
import { Race, ordinal } from './race.js';
import { Wild } from './wild.js';
import { Lines } from './face.js';
import { clamp } from './util3d.js';
import { Lamp, DARK } from './lamp.js';
import { Search } from './search.js';
import { Snowballs } from './snow/balls.js';
import { Story, medalFor, nextMedal, grumble, MEDALS, SKI, AIR, RAIL, FALL } from './story.js';

const LIE = 1.2;   // how long a crash plays (s) before he can be sent back to the top, or put his skis back on
const HOPELESS = 15;           // against friends: so long off his skis (s), and he can ask to be put back without them
// Over the line: how slow time goes for a moment, and for how long (s, by the clock on the wall). Then he glides to a stop, and
// the results come up. That's STAY after the line, whatever he's doing; in a race FUN: time to ski on into some Hoos.
const SLOW = 0.32, SLOWED = 0.55, EASED = 1.3, STAY = 4.5, FUN = 5;
const RECORDS = 'skicurmudgeon.records';
// How a crash is told: shouted as it happens, and afterwards.
const CRASHES = {
  tree: ['THWACK!', 'Into a tree'], rock: ['CRUNCH!', 'Into a boulder'], cliff: ['SMACK!', 'Into the cliff'], rail: ['CLANG!', 'Into the side of a rail'],
  hard: ['SPLAT!', 'Landed too hard'], flip: ['Upside down!', 'Landed upside down'], across: ['Sideways!', 'Landed sideways'],
  hoo: ['OOF!', 'Into a Hoo'], pal: ['OOF!', 'Into a friend'], avalanche: ['SWALLOWED!', 'Swallowed by the avalanche'],
  ice: ['CLONK!', 'Into a tower of ice'], slide: ['SWEPT AWAY!', 'Swept away by the snow'], block: ['BONK!', 'Flattened by mountain'], icicle: ['TINKLE!', 'Under a falling icicle'],
  slab: ['SMASHED!', 'Flattened by a wall'], timber: ['TIMBER!', 'Flattened by a tree'], trunk: ['THWACK!', 'Into a fallen tree'],
  icewall: ['CLANG! ICE!', 'Into a wall of ice'], bauble: ['BONG!', 'Under a bauble'], sweep: ['SWEPT OFF YOUR FEET!', 'Tripped by a pole'], post: ['DOINK!', 'Into a post'], jaws: ['CHOMP!', 'Into the jaws'], squeeze: ['SQUISH!', 'Spat out by the jaws'], ball: ['STEAMROLLERED!', 'Rolled flat by a snowman’s head'],
  scree: ['CRUNCH! ROCKS!', 'Landed on the rocks'],
  pit: ['MIND THE GAP!', 'Down the hole'],
  dark: ['LIGHTS OUT!', 'Lost in the dark'],
  edge: ['Caught an edge!', 'Caught an edge'],
};
const crashOf = (c) => CRASHES[c.pit ? 'pit' : c.ice ? 'ice' : c.why] ?? CRASHES[c.air?.crash] ?? CRASHES.edge;
// (The Bad Idea has been made longer, twice: his best time down a shorter one is kept, but it's not one to beat now.)
export const records = () => { try { const r = JSON.parse(localStorage.getItem(RECORDS) ?? '{}') ?? {}, id = 'time.the-bad-idea', LONG = 2550; if (r[`${id}.long`] !== LONG) { if (r[id]) { r[`${id}.short`] = Math.min(r[id], r[`${id}.short`] ?? Infinity); delete r[id]; } r[`${id}.long`] = LONG; localStorage.setItem(RECORDS, JSON.stringify(r)); } return r; } catch { return {}; } };
export const clock = (t, digits = 1) => `${Math.floor(t / 60)}:${(t % 60).toFixed(digits).padStart(digits ? 3 + digits : 2, '0')}`;

export class SkiRun {
  // ctx: { L, scene, player, puffs, trail, sound, toast, fade, touch, makeHoo, lite, goals (what its medals take),
  //        onHome(end), onResults(end): he's over the line; and it's time to show how he did; onOut(over): against friends,
  //        he's in the avalanche, or down the crevasse (over: and that's been looked at long enough) }
  constructor(ctx) {
    this.ctx = ctx;
    this.skis = new Skis(ctx); if (ctx.me) this.be(ctx.me);
    this.rec = records(); this.story = new Story();
    this.tricks = ctx.L.run.park ? new Tricks(ctx.toast, ctx.L.run.pipe ? 1 : 0.5, !ctx.L.run.pipe) : null;   // (in a park, tricks score)
    if (this.tricks) this.tricks.onAdd = (name, points) => { if (!this.done) this.story.mark('trick', points, name, `+${num(points)}`, { best: true }); };
    if (ctx.L.course.race) {
      this.race = new Race(ctx, this.skis, ctx.makeHoo);
      const A = this.race.slide;
      ctx.onLight = (n) => { if (A) ctx.toast(['GO! GO! GO!', '…HOOOO!', '…hee…', `${this.race.yodeller.name}: Yo-de-lay…`][n]); else if (n) ctx.toast(`${n}…`); else ctx.toast('GO!'); };
      // (The avalanche: loose, or somebody's in it, or down the crevasse.)
      ctx.onSlide = (how, r) => { if (how === 'loose') ctx.toast('WHOOMPH!'); else if (r.chuck) this.swallowed(how); else if (!this.race.chuck.out) ctx.toast(how === 'gap' ? `${r.name} fell short!` : `${r.name} got swallowed!`); };
      ctx.onHit = (what, hoo) => { if (what === 'down') { const n = this.race.bowled(); if (!this.end) this.story.mark('hoo', n, n > 1 ? `${n} ${this.lot} bowled over` : `${hoo.name} down`); ctx.toast(n === this.race.racers.length ? 'STRIKE! The whole lot of them!' : n > 1 ? `${n} ${this.lot} bowled over!` : `${hoo.name} is down!`); } else if (what === 'bounce') ctx.toast(`BOING! Off ${hoo.name}!`); };
    }
    // Walls and trees coming down (topple.js): shouted, the first few times. And his skis letting go on the ice.
    if (this.race?.falls) {
      this.told = {}; const say = (k, ...lines) => { const n = this.told[k] = (this.told[k] ?? 0) + 1; if (n <= lines.length && lines[n - 1] && this.skis.on) ctx.toast(lines[n - 1]); };
      ctx.onFall = (how, g) => { const d = g.from - this.race.chuck.s; if (d < -5 || d > 90) return; if (how === 'go') g.kind === 'canyon' ? say('canyon', 'It’s all coming down! GO!') : g.kind === 'tree' ? say('tree', 'TIMBER!', 'TIMBER!', 'TIMBER!') : say('wall', `Wall coming down! Keep ${g.side > 0 ? 'right' : 'left'}!`, `Keep ${g.side > 0 ? 'right' : 'left'}!`, 'Look out!'); };
      // The Rigmarole's contraptions (traps.js).
      ctx.onTrap = (what, q, r) => {
        const me = this.race.chuck, n = me.flattened; if (this.done && what !== 'burst') return;
        if (what === 'snowman') { if (r.chuck) say(`man${n}`, n === 1 ? 'Sorry, snowman!' : n === 3 ? 'Three of them! Not one bit sorry.' : n === 6 ? 'SIX SNOWMEN! Monster!' : null); }
        else if (what === 'near') { const line = { snowmen: 'A crowd! Straight through ’em!', baubles: 'Mind the baubles!', sweeper: 'JUMP the poles!', jaws: 'Time it… don’t get bitten!', guns: 'Snow cannons! Lean into it!', giant: 'Through the middle of him!' }[q.kind]; if (line) say(q.kind, line); }
        else if (what === 'choose') say('choose', 'One’s snow. Two are ICE. Pick one!');
        else if (what === 'through') { if (r.chuck) { this.story.mark('trick', 1, 'Picked the right wall'); ctx.toast(q.by === r ? 'CRASH! Straight through!' : 'Through!'); } else if (me.s < q.s) ctx.toast(`${r.name} found the snow!`); }
        else if (what === 'smack') { if (!r.chuck && me.s < q.s - 25 && me.s > q.s - 120) say(`smack${q.i}`, `${r.name} found some ice!`); }
        else if (what === 'creak') say('creak', 'Creeeak… is he coming apart?');
        else if (what === 'head') ctx.toast('RUN!');   // (not till it's down: he's looking back at it)
      };
      this.skis.onSpin = () => { ctx.sound?.scrape(1); say('spin', 'WHOA! Round we go!', 'WHOA!', 'WHOA!'); }; this.say = say;
    }
    if (ctx.L.course.night) { this.lamp = new Lamp(ctx); this.lamp.onLost = () => this.blackout(); }   // (in the dark)
    if (ctx.L.ravine?.lips) this.wild = new Wild(ctx, this);   // (snow that comes down on him)
    if (ctx.L.ravine?.face) this.lines = new Lines(ctx.L.ravine.face, (l) => this.found(l));   // (the ways down it he's found)
    if (ctx.L.course.search) this.search = new Search(ctx, this.skis);   // (his things, to be found after a fall)
    // Deep snow clumps, and rolls (snow/balls.js).
    if (ctx.L.course.powder.depth >= 0.5) {
      const B = this.balls = new Snowballs(ctx.L, { trail: ctx.trail, many: ctx.lite ? 50 : 90, most: ctx.lite ? 3 : 6, big: this.wild ? 0.85 : 0.6, seeds: (ctx.L.course.balls ?? 1) * (ctx.lite ? 1.6 : 2.4) });
      this.skis.onShove = (dt, load) => B.kicked(dt, this.skis.s, load);
      B.on.hit = (b, sp) => { if (sp < 3) return; ctx.sound?.bump(Math.min(0.7, b.r * sp / 9)); const s = this.skis.s; if (this.skis.on) { const k = Math.min(0.2, b.r * b.r * 0.5); s.vx += (b.vx - s.vx) * k; s.vy += (b.vy - s.vy) * k; } if (b.r > 0.3) ctx.player.camShake = Math.max(ctx.player.camShake ?? 0, Math.min(0.5, b.r * sp / 16)); B.burst(b); };
    }
    this.skis.onLand = (a) => { this.wild?.landed(a); if (a.into < -4) this.balls?.landed(this.skis.s, Math.min(1, (-a.into - 4) / 11) + 1.2 * (a.pile ?? 0)); this.landed(a); };
    this.skis.onPile = () => this.balls?.landed(this.skis.s, 1.6);
    this.skis.grind.onLeave = (g) => { ctx.onRail?.(false); this.tricks?.rail(g); };
    this.skis.grind.onCatch = (r) => { ctx.onRail?.(true, r); if (!this.railed) { this.railed = true; ctx.toast('Steer to turn, but it tips you over: steer back before you fall!'); } };
    this.skis.onCrash = (c) => {
      if (this.lines) { const { s, w } = ctx.L.run.frame(c.x, c.y); c.pit = !!ctx.L.ravine.face.pit(s, w - ctx.L.run.centre(s)); }
      this.search?.lost(); ctx.onRail?.(false); this.lost = this.tricks?.crash() ?? 0; this.ownChain = null;
      this.wipe = { ...c, from: { x: c.x, y: c.y } }; this.crashes++; if (this.race && !this.done) this.race.chuck.falls++; if (!this.done) this.story.mark('wipe', c.sp ?? 0, crashOf(c)[1]);
      if (c.why !== 'avalanche') ctx.toast(crashOf(c)[0]);   // (that one has its own: swallowed)
    };
  }

  // In a race there's no going back to the top: he's put back on the course, about where he is, from a standstill. It's what's done
  // with him, too, when he's somewhere he can't ski out of. (In the middle of a crash: once he's had the best of it, as for the top.)
  // Where he's to find his own skis after a fall, that's not the way round it: not till he's looked a good while. (gone: he's off the mountain, so it's that or nothing.)
  reset(gone = false) {
    const { player } = this.ctx, { race } = this; if (this.putting || this.end || race.held || race.chuck.out || this.lamp?.lost) return;
    if (!gone && this.search && !this.skis.on && !this.search.got && this.offT < HOPELESS) { this.ctx.toast(`Find your skis first! (Or give it ${Math.ceil(HOPELESS - this.offT)} s.)`); return; }
    if (player.tumble && player.tumble.t < LIE) { this.wantReset = true; return; } this.wantReset = false; this.putting = true;
    this.ctx.fade(() => { this.putting = false; if (!this.end && !race.held && !race.chuck.out) this.putBack(); });
  }
  // (to: just there, { s, w }.)
  putBack(to = null) {
    const { player, L, toast } = this.ctx, R = L.run, { race } = this, me = race?.chuck; if (this.wipe && !this.wipe.told) this.tellWipe(true); player.cutTumble();
    const { s, w: w0 } = R.frame(player.pos.x, player.pos.y), F = L.ravine?.face, down = F ? F.down(s, w0 - R.centre(s)) : s, zone = F?.backs.find((b) => down > b.from && down < b.to), kept = L.ravine?.face ? s : R.track || !race ? this.kept : me.kept, hole = [...(L.ravine?.gaps ?? []), ...(L.ravine?.face?.chasms ?? [])].find((g) => down > g.at - 8 && down < g.at + g.wide + 3 && (g.side == null || Math.abs(w0 - R.centre(s) - (g.across ?? 0)) < g.side + 8)), from = clamp(Math.min(s, kept, zone ? F.up(zone.at, zone.across) : Infinity, hole ? hole.at + (F?.zero ?? 0) - (hole.back ?? 8) : Infinity, this.astray && F ? s - 40 : Infinity), R.top, R.finish - 2), at = to ? to.s : race?.traps?.clear(from) ?? from, mid = to ? to.w : R.track ? 0 : (R.centre?.(at) ?? 0) + (zone?.across ?? (hole?.plank ? hole.across : 0));
    // (Not into a tree: where it's clear, as near the middle as can be.)
    let w = mid; for (let i = 0; i < 24; i++) { const c = mid + Math.ceil(i / 2) * (i % 2 ? 1 : -1), [x, y] = R.at(at, c); if (L.obstaclesNear(x, y).every((o) => Math.hypot(o.x - x, o.y - y) > o.r + 1.2)) { w = c; break; } if (R.track && i > 6) break; }
    this.lamp?.again(); this.astray = false;   // (off the side of a face, he's back a bit higher: it's no way round a cliff)
    const [x, y] = R.at(at, w), h = R.headingAt(at) + (R.track ? 0 : Math.atan((R.centre(at + 3) - R.centre(at - 3)) / 6));
    this.skis.unequip(); player.spawn(x, y, (h * 180) / Math.PI); this.skis.equip(x, y, h); if (me) { me.wobble = 0; me.lx = x; me.ly = y; }
    if (race?.slide) { this.skis.s.vx = Math.cos(h) * 6; this.skis.s.vy = Math.sin(h) * 6; }   // (no time to lose)
    toast(to ? 'Back at the last torch.' : R.track ? 'Back on the track.' : 'Back on the run.');
  }
  // Down a hole there's no skiing out of. (By himself, out of a crevasse is back to the top. In a race there's no going back there.)
  holed(s, w) {
    const { L, player } = this.ctx, V = L.ravine, R = L.run; if (V?.face) return V.face.pit(s, w - R.centre(s)); if (!this.race || this.race.slide) return false;
    return !!V?.gaps?.some((g) => s > g.at - 1 && s < g.at + g.wide + 1 && player.pos.z < L.terrainHeight(...R.at(g.at + g.wide + 1.5, w)) - 1.5);
  }
  // Back to the top of the run, on skis. (quiet: at once, without fading out first.) Asked for in the
  // first moments of a crash, it waits till he's had them, then goes, however long he'd have lain there.
  get lot() { return this.race?.guests ? 'of them' : 'Hoos'; }
  toTop(quiet = false) {
    const { player, L, fade } = this.ctx, R = L.run;
    if (player.tumble && player.tumble.t < LIE && !quiet) { this.wantTop = true; return false; }
    this.wantTop = this.wantReset = this.putting = false;
    const go = () => {
      if (this.wipe && !this.wipe.told) this.tellWipe(true);
      player.cutTumble(); this.ctx.toast.clear?.();
      this.wild?.reset(); this.lines?.reset(); this.lamp?.reset(); this.balls?.reset(); this.skis.unequip(); this.tricks?.reset(); this.ownChain = null; this.wipe = null; this.crashes = 0; this.fastest = 0; this.done = false; this.time = null; this.cut = false; this.kept = R.top; this.sent = false;
      this.goes = (this.goes ?? 0) + 1; this.story.reset(); this.end = null; this.shown = false; this.homeT = 0; this.skis.cheer = 0; this.leapt = null; player.lookBack = 0; player.proud = false;
      if (L.course.challenge) this.challenge = new GateRun(L.course);
      const [x, y] = R.at(R.top, this.race?.guests?.gate ?? 0);
      player.spawn(x, y, (R.headingAt(R.top) * 180) / Math.PI);
      this.skis.equip(x, y, R.headingAt(R.top)); player.rig.clean?.();
      this.race?.line(); if (this.told) this.told = this.told.slip ? { slip: 1 } : {};
    };
    if (quiet) go(); else fade(go);
    return true;
  }

  // The lumps in the deep snow; and what he sends rolling as he tumbles.
  roll(dt) {
    const { player } = this.ctx, P = player.pos, v = this.skis.on ? this.skis.s : { vx: player.hv.x, vy: player.hv.y }, sp = Math.hypot(v.vx, v.vy);
    if (player.tumble && sp > 4) this.balls.kicked(dt, { x: P.x, y: P.y, vx: v.vx, vy: v.vy, h: Math.atan2(v.vy, v.vx), lat: 0 }, 1.6);
    if (player.tumble) this.balls.clumps.part(P.x, P.y, P.z, 0.8, dt);
    this.balls.update(dt, { x: P.x, y: P.y, z: P.z, vx: v.vx, vy: v.vy, v: sp });
  }

  // (real: seconds as the clock on the wall has them, where time's been slowed.)
  update(dt, real = dt) {
    const { player, L, toast } = this.ctx, R = L.run;
    this.offT = this.skis.on ? 0 : (this.offT ?? 0) + dt; this.skis.updateLoose(dt); if (!this.done) this.search?.update(dt); else if (this.search) this.search.rest();
    if (this.wantTop && !(player.tumble?.t < LIE)) this.toTop();
    if (this.wantReset && !(player.tumble?.t < LIE)) this.reset();
    if (this.say && this.skis.on && this.skis.s.slip > 0.4 && !this.skis.s.spun) this.say('slip', 'Sliding! Steer the other way!');
    if (this.race?.points && !this.done) this.race.chuck.score = this.tricks.total;
    this.race?.update(dt); this.wild?.update(dt); if (this.balls) this.roll(dt);
    // With an avalanche: a look back up at it before the off, and again from the far side of the crevasse, once he's slowed down.
    const A = this.race?.slide, me = this.race?.chuck;
    if (A) {
      player.lookBack = this.race.held ? (this.race.t < -0.75 ? 1 : 0) : !this.done && player.tumble && !me.out ? (A.near < 75 ? 1 : 0) : me.out ? player.lookBack : this.done && me.finished && A.poured < 8 && (!this.skis.on || Math.hypot(this.skis.s.vx, this.skis.s.vy) < 9) ? 1 : 0;
      player.camHold = me.out === 'gap' ? L.terrainHeight(...R.at(A.stop - 2, 0)) + 4 : null;
      if (A.on && A.near < 45 && !this.done) player.camShake = Math.max(player.camShake ?? 0, 0.55 * (1 - Math.max(0, A.near) / 45));
      if (me.out && me.outT > 3.6 && !this.wantTop && !this.sent) { this.sent = true; if (this.race.guests) this.ctx.onOut?.(true); else this.toTop(); }
    }
    // (The giant's head, coming down behind him: a glance back at it.)
    const H = this.race?.chaser?.head; if (H && !this.done) player.lookBack = H.state === 'fall' && H.t > 0.35 && H.t < 1.5 && this.skis.on && (!this.race.guests || (me.s > H.s && me.s < H.s + 90)) ? 1 : 0;
    const { s, w } = R.frame(player.pos.x, player.pos.y);
    if (this.lines && !this.done) this.lines.step(s, w - R.centre(s), this.skis.on, this.skis.on && this.skis.s.air);
    if (this.end) this.after(dt, real, s);
    else if (!this.done && !this.race?.held) { const on = this.skis.on, k = on ? this.skis.s : { vx: player.hv.x, vy: player.hv.y }; this.story.step(player.pos.x, player.pos.y, Math.hypot(k.vx, k.vy), !on ? FALL : k.air ? AIR : k.rail ? RAIL : SKI); }
    if (this.lamp) { const k = this.skis.s, on = this.skis.on, vx = on ? k.vx : player.hv.x, vy = on ? k.vy : player.hv.y; this.lamp.update(dt, { x: player.pos.x, y: player.pos.y, z: on ? k.z : player.pos.z, v: Math.hypot(vx, vy), vx, vy, air: on && k.air, down: !!player.tumble }, s, real); }
    if (this.lamp?.lost && (this.lostT += real) > 3 && !this.wantTop && !this.sent) {
      this.sent = true; if (!this.race) this.toTop();
      else this.ctx.fade(() => { this.sent = false; if (this.end || !this.lamp.lost) return; const t = this.lamp.last; this.lamp.relight(); this.putBack(t ? { s: t.s, w: R.centre(t.s) + t.a - 1.5 * (Math.sign(t.a) || 1) } : { s: R.top, w: R.centre(R.top) }); });
    }
    if (this.lamp && this.race) { this.lamp.others = (this.race.guests?.pals ?? []).filter((r) => r.out !== 'gone'); for (const r of this.lamp.others) if (r.up) this.lamp.passed(r); }
    if (this.lamp?.lights) this.leapt ??= this.story.pts.length - 1;   // (where the northern lights came out)
    // The clock: from the banner to the finish, falls and all. (On a track, going round through the
    // woods to come out much farther down doesn't count.)
    // (In a race, from the off.)
    if (this.challenge) {
      const c = this.challenge, before = c.cleared;
      c.step(s, w, dt, this.skis.on, this.skis.s?.air, this.skis.s);
      this.time = c.time;
      if (c.cleared > before) {
        this.tricks.total += (c.cleared - before) * GATE_POINTS;
        toast({ kind: 'trick', title: `Gate ${c.cleared} of ${c.gates.length}`, points: `+${GATE_POINTS}` });
        this.ctx.sound?.mark('gate');
      }
      if (!this.done && c.finished) {
        this.cut = !!c.failure;
        this.home();
      }
    } else if (this.race) { if (!this.done) this.time = this.race.t > 0 ? this.race.t : null; }
    else if (this.time === null) { if (this.skis.on && s > (L.course.banner?.at ?? R.top + 5)) this.time = 0; } else if (!this.done) this.time += dt;
    if (R.track && this.onTrack(s, w)) { if (s > this.kept + 70) this.cut = true; this.kept = Math.max(this.kept, s); }
    if (this.tricks && !this.done) this.tricks.update(dt, this.skis.on && (this.skis.s.air || !!this.skis.s.rail));
    if (this.skis.on) {
      this.fastest = Math.max(this.fastest, Math.hypot(this.skis.s.vx, this.skis.s.vy));
      if (!this.challenge && !this.done && s > R.finish && !(this.tricks && this.skis.s.air)) this.home();
    }
    // Too far off, or at the foot of the mountain: back up he goes.
    // (In a ravine, over its rim and out of it is off the run too.)
    // (Stood down in a hole on his skis, there's no way on: back above it.)
    if ((this.lines || this.race) && this.skis?.on && !this.putting && !this.race?.held) { const v = this.skis.s; this.stuck = Math.hypot(v.vx, v.vy) < 2 && this.holed(s, w) ? (this.stuck ?? 0) + 1 : 0; if (this.stuck > 50) { this.stuck = 0; this.putting = true; this.ctx.fade(() => { this.putting = false; this.putBack(); }); } }
    const stay = R.bounds.stay, out = stay && s > stay.from && s < stay.to && Math.abs(w - R.centre(s)) > stay.side;
    if ((s > R.bounds.bottom || Math.abs(w) > R.bounds.side || out) && !player.tumble && performance.now() > (this.sentAt ?? 0) + 1500) {
      this.sentAt = performance.now(); if (this.end) { this.results(); return; }
      if (this.race && !this.race.held && !this.race.chuck.out) { this.astray = true; this.reset(true); return; }
      toast(s > R.bounds.bottom ? 'That’s the end of the snow. Back to the top!' : out ? 'Down the ravine, not round it! Back to the top.' : 'Off the mountain! Back to the top.');
      this.toTop();
    }
    // After a wipeout: once he's come to rest, how it went.
    const c = this.wipe;
    if (c && !c.told && (!player.tumble || player.rag?.stage === 'lie' || player.rag?.stage === 'getup')) {
      this.tellWipe();
    }
    // (In a race he's straight up again and back into his skis, once he's stopped.)
    if (this.race?.t > 0 && this.canClipIn && !(c && !c.told)) this.clipIn();
  }
  // A way down that goes: he's just been down it. (Kept, by name.)
  found(l) {
    const { L, toast, sound } = this.ctx, all = L.ravine.face.lines, id = L.course.id, news = this.record(`line.${id}.${l.name}`, 1, 'new way down'), n = all.filter((q) => this.rec[`line.${id}.${q.name}`]).length;
    this.story.mark('trick', news ? 2 : 1, l.name); sound?.mark?.('gate'); toast({ kind: 'trick', title: l.name, rows: [[`of ${all.length} ways`, n]], news: news ? [news] : [] });
  }
  get ways() { const { L } = this.ctx; return (L.ravine?.face?.lines ?? []).map((l) => [l.name, !!this.rec[`line.${L.course.id}.${l.name}`]]); }
  // Caught by the avalanche, or down the crevasse: that's it, this time. (Back to the top by itself, in a moment.)
  swallowed(how) {
    const { L, player, toast } = this.ctx, race = this.race, left = Math.max(0, Math.round((L.ravine.gaps?.[0].at ?? L.run.finish) - race.chuck.s)), at = Math.round(race.chuck.s - L.run.top);
    this.done = true; if (!player.tumble) player.stumble('trip'); if (this.wipe) this.wipe.told = true; if (race.guests) this.ctx.onOut?.(false);
    const best = this.record(`far.${L.course.id}`, at, 'farthest yet');
    toast({ kind: 'wipe', title: how === 'gap' ? 'Down the crevasse!' : 'Swallowed!', text: how === 'gap' ? 'Take it faster than that.' : `${left} m from safety.`, rows: [[`of ${race.all.length}`, ordinal(race.place)]], news: best ? [best] : [] });
  }
  // His lamp's been out too long: that's it, this time. (Back to the top by itself, in a moment. Against friends, only to the last torch: they're not waiting.)
  blackout() {
    const { L, player, toast } = this.ctx, { lamp } = this, at = Math.round(lamp.s - L.run.top);
    this.done = !this.race; this.lostT = 0; if (this.skis.on) this.skis.crash('dark'); else if (!player.tumble) player.stumble('trip'); if (this.wipe) this.wipe.told = true;
    if (this.race) { toast({ kind: 'wipe', title: 'Lights out!', text: 'Back to the last torch with you.', rows: [], news: [] }); return; }
    const best = this.record(`far.${L.course.id}`, at, 'farthest yet');
    toast({ kind: 'wipe', title: 'Lights out!', text: 'Too long in the dark.', rows: [['m down', at], [`of ${lamp.torches.length} torches`, lamp.count]], news: best ? [best] : [] });
  }
  // Over the line: how it went. (say, notes, rows: for the results, results.js.)
  home() {
    const { L, toast, sound, goals } = this.ctx, race = this.race, id = L.course.id, kmh = Math.round(this.fastest * 3.6), cut = this.cut, rec = { ...this.rec };
    this.done = true; this.homeT = this.quiet = 0;
    const pals = race?.guests, points = !!race?.points, score = this.tricks ? (this.tricks.bank(), this.tricks.total) : null; if (points) race.home(score);   // (points: however it ended, it's what he has)
    const q = race?.result(), time = this.tricks || cut ? null : race ? race.chuck.finished : this.time, place = q && (!cut || points) ? q.place : null, gates = this.challenge?.cleared, first = !pals && !(this.tricks ? rec[`score.${id}`] : rec[`time.${id}`]);
    const news = [!pals && !cut && place && this.record(`place.${id}`, place, 'best place', true), !pals && time && this.record(`time.${id}`, +time.toFixed(2), 'fastest time', true), !cut && score && this.record(`score.${id}`, score, 'best score'), gates && this.record(`gates.${id}`, gates, 'most gates'), this.record('speed', kmh, 'top speed'), this.lamp && this.record(`torches.${this.lamp.torches.length}`, this.lamp.count, 'most torches'), this.wild && this.record('tonnes', this.wild.tonnes, 'most snow brought down')].filter(Boolean);
    const medal = cut && !gates ? 0 : medalFor(goals, { place, time, score, gates }), next = (cut && !this.challenge) || race ? null : nextMedal(goals, medal), was = rec[`time.${id}`], best = !pals && !first && !cut && (this.tricks ? score > rec[`score.${id}`] : time < was);
    const show = this.tricks ? (v) => num(v) : (v) => clock(v, 2), fell = this.crashes;
    if (this.lamp?.lights) this.story.mark('lights', 1, 'Northern lights', '', { i: this.leapt ?? 0 });
    this.end = {
      race: !!race, pals: !!pals, course: L.course.name, medal, place, cut, first, best, value: cut && !points ? null : time ?? score, show, unit: this.tricks ? 'points' : '', kmh, news: first ? [] : news,
      title: cut ? 'Disqualified!' : race ? (place === 1 ? 'You win!' : `${ordinal(place)} of ${q.of}`) : fell ? 'Down!' : 'In one piece!',
      say: grumble({ cut, place, of: q?.of, medal, falls: fell, first, best }),
      notes: [cut && 'You cut through the woods: no time.', place > 1 && `${q.winner.name} won it by ${q.by.toFixed(1)} s.`, !cut && first && !race && 'First time down!',
        !pals && !cut && !first && (this.tricks ? (best ? `${num(score - rec[`score.${id}`])} more than ever before!` : `Your best: ${num(rec[`score.${id}`])}`) : best ? `${(was - time).toFixed(2)} s faster than ever!` : `${(time - was).toFixed(2)} s off your best`),
        next && `${next.name}: ${this.challenge ? `${next.at} gates` : show(next.at).replace(/\.00$/, '')}`],
      rows: this.sums(),
    };
    if (this.challenge) {
      const c = this.challenge;
      this.end.title = c.failure || 'All gates clear!';
      this.end.say = cut ? 'Back to the top for another shot.' : 'All five tricks landed!';
      this.end.notes = [`${c.cleared}/${c.gates.length} gates in ${c.time.toFixed(2)} s`, ...(cut ? [`Do each trick, or better, and land in blue.`, this.end.notes.at(-1)] : this.end.notes)];
    }
    // (Friends: with one of them right there it's too close to call, till the others' screens have had their say.)
    if (pals) this.settle(); const close = pals && !cut && !points && race.racers.some((r) => !r.out && (r.finished ? Math.abs(r.finished - time) < 0.4 : r.s > L.run.finish - 12));
    toast({ kind: 'home', title: this.challenge?.failure || (points && race.awaited.length ? 'FINISH!' : close ? 'PHOTO FINISH!' : cut && !points ? 'Shortcut!' : place === 1 ? 'YOU WIN!' : place ? `${ordinal(place)}!` : 'FINISH!'), big: this.end.value != null ? show(this.end.value) + (this.tricks ? ' points' : '') : null });
    sound?.finish(points ? (this.end.waiting ? 1 : this.end.medal) : cut ? 0 : place === 1 ? 3 : this.end.medal); this.skis.cheer = !cut && (this.end.medal || best || !fell) ? 1 : 0; this.ctx.onHome?.(this.end);
  }
  // Who he is. (me: cast.js.)
  be(me) { this.ctx.me = me; this.skis.paint(me.skis); if (this.race) this.race.chuck.name = me.name; }
  // Against friends, how it went: as far as it's known yet. (The last of them isn't given a medal for it.)
  settle() {
    const { end, race } = this; if (!end || !race?.guests || (end.cut && !race.points)) return; const q = race.result(), n = q.place; if (race.points) { this.tally(q); return; }
    end.place = n; end.medal = n < q.of && n < 4 ? 4 - n : 0; end.title = n === 1 ? 'You win!' : `${ordinal(n)} of ${q.of}`; end.say = n === 1 ? 'Nobody beats me down my own mountain.' : 'I let them have that one.';
    end.notes = [n > 1 && `${q.winner.name} won it by ${q.by.toFixed(2)} s.`]; end.board = this.board();
  }
  // Where it goes by points, nobody's won till everybody's down.
  tally(q) {
    const { end, race } = this, n = q.place, them = race.awaited, who = them.map((r) => r.name), was = end.waiting, why = this.challenge?.failure; end.waiting = who.length; end.place = n; end.board = this.board();
    const by = q.winner && (q.by ? `${q.winner.name} won it by ${num(q.by)} points.` : `${q.winner.name} got just as many, and was quicker about it.`);
    if (who.length) Object.assign(end, { medal: 0, title: why || 'Down!', say: 'Let’s see them beat that.', notes: [`${who.length > 2 ? `${who.length} of them are` : `${who.join(' and ')} ${who.length > 1 ? 'are' : 'is'}`} still at it.`, q.winner && (n === 1 ? 'You’re in front so far.' : `${q.winner.name} is in front so far.`)] });
    else Object.assign(end, { medal: n < q.of && n < 4 ? 4 - n : 0, title: n === 1 ? 'You win!' : `${ordinal(n)} of ${q.of}`, say: n === 1 ? 'And they say I’ve no style.' : 'The judges are blind.', notes: [n > 1 && by, why] });
    if (was && !who.length) this.ctx.sound?.finish(end.medal);
  }
  // How they all came in.
  lostTo(out) { return out === 'gap' ? 'down the crevasse' : out === 'slide' || this.race.slide ? 'swallowed' : 'gave up'; }
  board() { const { race, end } = this, pals = race.guests; return [...race.all].sort((a, b) => (!!b.finished - !!a.finished) || (a.finished ? race.order(a, b) : 0)).map((r) => [pals && r.chuck ? 'You' : r.name, r.finished ? (race.points ? r.score : r.finished) : null, r.chuck, pals && r.out]).map(([who, t, me, out], i) => [`${i + 1}  ${who}`, t != null ? end.show(t) : out ? this.lostTo(out) : 'still out there', me]); }
  // Since then: he glides to a stop by himself, if he's let; and when he's done, how it went.
  after(dt, real, s) {
    if (this.shown) return; const { player, toast } = this.ctx, k = this.skis.s, on = this.skis.on, st = player.stick, was = this.homeT; this.homeT += real;
    const busy = Math.hypot(st.x, st.y) > 0.15 || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some((q) => player.keys.has(q)); this.quiet = busy ? 0 : this.quiet + real;
    const v = on ? Math.hypot(k.vx, k.vy) : Math.hypot(player.hv.x, player.hv.y), R = this.ctx.L.run, race = this.race;
    // (In a race, on into any Hoos who are down already; or else he pulls up short of where they gather, with all of them to aim at.)
    const ahead = race?.racers.some((r) => r.finished && r.s > s + 1 && r.state !== 'down');
    if (on && !k.air && this.quiet > 0.6 && this.homeT > 1.2 && (!race || race.points || s > R.finish + 62 || (s > R.finish + 6 && !ahead))) { const slow = v < 1 ? Math.exp(-7 * dt) : Math.max(0, 1 - ((race ? 20 : 7.5) * dt) / v); k.vx *= slow; k.vy *= slow; k.plough = Math.min(1, k.plough + dt * 9); }
    // The camera comes round, to look back up at what he's skied.
    player.proud = !race?.slide; if (!race?.slide) player.lookBack = on && this.quiet > 0.8 && (race ? v < 1.5 && this.homeT > 3.5 : v < 8 || this.homeT > 3) ? 1 : 0;
    if (race && !race.guests && was < 1.9 && this.homeT >= 1.9) toast('Mind the Hoos! Or don’t.');
    if (this.homeT > (race ? FUN : STAY)) this.results();
  }
  // How slow time's going (1: as usual).
  get pace() { const t = this.homeT, slow = this.end && !this.shown && t < EASED ? (t < SLOWED ? SLOW : SLOW + (1 - SLOW) * ((t - SLOWED) / (EASED - SLOWED)) ** 2) : 1; return Math.min(slow, this.lamp?.pace ?? 1); }
  // What it came to.
  sums() {
    const { race } = this, downed = race?.chuck.downed ?? 0;
    return [[`wipeout${this.crashes > 1 ? 's' : ''}`, this.crashes], race && [race.guests ? 'knocked down' : `Hoo${downed > 1 ? 's' : ''} knocked down`, downed], race?.traps && [`snow${race.chuck.flattened > 1 ? 'men' : 'man'} flattened`, race.chuck.flattened], race && ['swallowed', race.result().lost], this.lines && [`of ${this.ways.length} ways down found`, this.ways.filter(([, on]) => on).length], this.wild && ['tonnes of snow brought down', num(this.wild.tonnes)], this.lamp && [`of ${this.lamp.torches.length} torches lit`, this.lamp.count]].filter((q) => q && q[1] && q[1] !== '0');
  }
  // Time to show him. (With whatever he's done to the Hoos since.)
  results() {
    if (!this.end || this.shown) return; this.shown = true; const { end, race } = this, downed = race?.chuck.downed ?? 0, bowled = race && this.record('bowled', downed, 'most Hoos knocked down');
    if (this.wipe && !this.wipe.told) this.tellWipe(true); if (bowled && !end.first) end.news.push(bowled); this.ctx.toast.clear?.();
    end.marks = this.story.tell(end.kmh);
    end.rows = this.sums();
    // (How they all came in; or what the medals take, and where he comes among them. Only shown where there's room.)
    const G = this.ctx.goals, c = this.challenge, list = G && !c && end.value != null ? [...(G.time ?? G.score).map((g, i) => [MEDALS[3 - i], g, false]), [this.ctx.me?.name ?? 'Chuck', end.value, true]].sort((a, b) => (G.time ? a[1] - b[1] : b[1] - a[1])) : [];
    end.board = race?.points ? this.board() : c ? [[this.ctx.me?.name ?? 'Chuck', c.cleared, true], ...G.gates.map((g, i) => [MEDALS[3 - i], g, false])].sort((a, b) => b[1] - a[1]).map(([who, n, me]) => [who, `${n} gate${n === 1 ? '' : 's'}`, me]) : end.cut ? [] : race ? this.board() : list.map(([who, t, me]) => [who, end.show(t), me]);
    this.ctx.onResults?.(end);
  }
  // (quiet: only into the records.)
  tellWipe(quiet = false) {
    const { player, toast } = this.ctx, c = this.wipe;
    c.told = true;
    const tumbled = Math.hypot(player.pos.x - c.from.x, player.pos.y - c.from.y), kmh = Math.round(c.sp * 3.6);
    const what = crashOf(c)[1];
    let news = [this.record('wipeout', tumbled, 'longest tumble'), this.record('crashSpeed', kmh, 'fastest crash')].filter(Boolean);
    if (news.length > 1) news = ['longest', 'fastest'];   // (short enough for one line)
    // (Short: on a phone it shares the screen with him. The buttons say how to go on there.)
    if (!quiet) toast({ kind: 'wipe', title: 'Wipeout!', text: what, rows: [['km/h', kmh], ['m tumble', tumbled.toFixed(0)], this.lost && ['pts lost', num(this.lost)]], news });
  }

  // Down on the snow again: everything he strung together on the way (a.line: spells in the air, and
  // rails), named, with any records.
  landed(a) {
    if (this.done && this.tricks) return;
    if (!this.done && a.t >= 0.8 && !a.hop) this.story.flew(a.t, a.dist);
    if (this.tricks) {
      const spins = Math.abs(spinOf(a.spin)), flips = Math.abs(flipOf(a.flips)) / 360;
      const trick = [spins >= 180 ? `${spins}` : '', flips ? `${flips > 1 ? (flips === 2 ? 'double ' : 'triple ') : ''}${a.flips > 0 ? 'front' : 'back'}flip` : ''].filter(Boolean).join(' ');
      if (this.chain.longest) this.record('grab', +this.chain.longest.toFixed(1));
      this.tricks.air(a, trick, spins, flips);
      if (a.t >= 0.45) { this.record('air', +a.t.toFixed(2)); this.record('jump', +a.dist.toFixed(1)); if (spins) this.record('spin', spins); if (flips) this.record('flips', flips); }
      return;
    }
    const names = [], news = new Set(), best = (...r) => { const n = this.record(...r); if (n) news.add(n); };
    let slid = false;
    for (const l of a.line) {
      if (l.rail) {
        // (Slipping onto one for a moment isn't a trick.)
        if (l.len < 2) continue;
        slid = true;
        names.push(`${l.rail} ${l.across ? 'slide' : 'ride'} ${l.len.toFixed(0)} m${Math.abs(l.turned) > 2.6 ? ` with a ${Math.round(Math.abs(l.turned) / Math.PI) * 180}` : ''}${l.fell ? ' (fell off)' : ''}`);
        best('rail', +l.len.toFixed(1), 'longest slide');
        continue;
      }
      const spins = Math.abs(spinOf(l.spin)), flips = Math.abs(flipOf(l.flips)) / 360, turns = [flips ? `${flips > 1 ? (flips === 2 ? 'double ' : 'triple ') : ''}${l.flips > 0 ? 'front' : 'back'}flip` : '', spins >= 180 ? `${spins}` : ''].filter(Boolean);
      if (turns.length) names.push(turns.join(' '));
      if (spins) best('spin', spins, 'biggest spin');
      if (flips) best('flips', flips, 'most flips');
    }
    names.push(...this.chain.told); if (this.chain.longest) best('grab', +this.chain.longest.toFixed(1), 'longest grab'); this.ownChain = null;
    if (a.t >= 0.45) { best('air', +a.t.toFixed(2), 'most air'); best('jump', +a.dist.toFixed(1), 'longest jump'); }
    const trick = names.join(' + ');
    if (!trick && (a.t <= 0.9 || a.hop)) return;
    this.ctx.toast({ kind: 'trick', title: trick ? trick[0].toUpperCase() + trick.slice(1) : 'Big air', rows: slid ? [] : [['s', a.t.toFixed(1)], ['m', a.dist.toFixed(0)]], tag: a.into < -10 ? 'Stomped it!' : null, news: [...news] });
  }

  // His grabs, this time up.
  get chain() { return this.tricks?.chain ?? (this.ownChain ??= new GrabChain(!this.ctx.L.run.pipe)); }

  onTrack(s, w) { const T = this.ctx.L.run.track; return Math.abs(w) < T.bank(s, w < 0 ? -1 : 1).lip + 2; }

  // A new best? (Saved; returns its name for the toast. low: the less the better.)
  record(key, value, name, low = false) {
    if (low ? value >= (this.rec[key] ?? Infinity) : !(value > (this.rec[key] ?? 0))) return null;
    this.rec[key] = value; try { localStorage.setItem(RECORDS, JSON.stringify(this.rec)); } catch { /* private mode */ }
    return name;
  }

  // His speed, along the top (or, off his skis, his records).
  meter() {
    const s = this.skis.s, { L, player } = this.ctx, timed = this.time !== null ? `${this.race ? `${ordinal(this.race.place)} of ${this.race.all.length}` : clock(this.time, 0)} · ` : '';
    // (How near it is, on the bar.)
    if (this.race?.points && this.race.held) { const t = -this.race.t; return { label: t > 3.5 && t < 60 ? `You’re off in ${Math.ceil(t)} s` : 'On your marks…', value: 0, warn: false }; }
    if (this.challenge) {
      const c = this.challenge, gate = c.gates[c.cleared];
      const delta = gate ? gate.across - c.w : 0;
      const line = !gate ? 'Finish' : Math.abs(delta) <= gate.gate * 0.65 ? 'Ahead' : delta > 0 ? 'Left' : 'Right';
      const angle = gate?.flip ? s.flipAcc : s.spinAcc;
      const deg = Math.round(angle * 180 / Math.PI), cue = c.pending ? `${gate?.flip || Math.abs(deg) < 10 ? '' : deg < 0 ? '← ' : '→ '}${Math.abs(deg)}°${c.grabbed ? ' ✓ grab' : ''}` : line;
      const task = gate ? ` · G${c.cleared + 1}  ${trickName(gate)}` : '';
      const speed = this.skis.on ? `${Math.round(Math.hypot(s.vx, s.vy) * 3.6)} km/h` : 'DOWN!';
      const rail = this.skis.on && s.rail;
      return { label: `${this.race?.points ? `${ordinal(this.race.place)} of ${this.race.all.length} · ` : ''}${speed} · ${c.failure || cue}${c.failure ? '' : task} · ${this.tricks.label} pts`, value: c.cleared / c.gates.length, tip: rail ? -rail.bal : undefined, warn: !!rail && Math.abs(rail.bal) > 0.6 };
    }
    if (this.race?.slide && !this.race.held && !this.done) { const n = this.race, d = Math.max(0, Math.round(n.slide.near)); return { label: `${ordinal(n.place)} of ${n.all.length} · AVALANCHE ${d} m · ${this.skis.on ? `${Math.round(Math.hypot(s.vx, s.vy) * 3.6)} km/h` : 'DOWN!'}`, value: 1 - d / 75, warn: d < 28, alarm: true }; }
    if (this.race?.chaser?.roll.on && this.race.chaser.head.state === 'roll' && !this.done) { const n = this.race, d = Math.round(n.chaser.roll.near); return { label: `${ordinal(n.place)} of ${n.all.length} · SNOWBALL ${d} m · ${this.skis.on ? `${Math.round(Math.hypot(s.vx, s.vy) * 3.6)} km/h` : 'DOWN!'}`, value: 1 - d / 40, warn: d < 12, alarm: true }; }
    if (this.race?.chuck.out) return { label: `${ordinal(this.race.place)} of ${this.race.all.length} · ${this.race.chuck.out === 'gap' ? 'DOWN THE CREVASSE' : 'SWALLOWED'}`, value: 1, warn: true, alarm: true };
    if (this.race && !this.skis.on && this.time !== null && !(this.search && !this.done && !player.tumble && (this.search.got || this.search.looking))) return { label: `${ordinal(this.race.place)} of ${this.race.all.length} · ${clock(this.time, 0)} · DOWN!`, value: 0, warn: false };
    if (this.race?.held) return { label: this.race.slide ? (this.race.slide.on ? 'AVALANCHE!' : 'Quiet, everyone…') : 'On your marks…', value: 0, warn: false };
    if (this.lamp?.lost) return { label: 'LIGHTS OUT', value: 0, warn: true, alarm: true };
    if (this.lamp?.out && !player.tumble) return { label: `GET TO A TORCH! ${this.lamp.dark.toFixed(1)} s`, value: this.lamp.dark / DARK, warn: true, alarm: true };
    if (this.skis.on) {
      const sp = Math.hypot(s.vx, s.vy), m = s.rail;
      // On a rail: which way he's tipping, on the bar.
      if (m && this.tricks) return { label: `${this.tricks.label} · ${Math.abs(Math.sin(m.rel)) > 0.7 ? 'BOARDSLIDE' : m.r.box ? 'BOX' : 'RAIL'}`, value: 0, tip: -m.bal, warn: Math.abs(m.bal) > 0.6 };
      if (m) return { label: `${m.r.kind.toUpperCase()} ${Math.abs(m.u - m.from).toFixed(0)} m · balance`, value: 0, tip: -m.bal, warn: Math.abs(m.bal) > 0.6 };
      if (this.tricks) return { label: `${this.race?.points ? `${ordinal(this.race.place)} of ${this.race.all.length} · ` : ''}${this.tricks.label} · ${Math.round(sp * 3.6)} km/h${s.air ? ` · AIR ${s.airT.toFixed(1)} s` : ''}`, value: sp / 30, warn: false };
      if (s.slip > 0.3 && this.race) return { label: `${ordinal(this.race.place)} of ${this.race.all.length} · ${s.spun ? 'SPINNING!' : 'SLIDING!'}`, value: 0, tip: s.spun ? 0 : Math.sign(s.yaw || 1) * -s.slip, warn: s.slip > 0.55 };
      if (this.race) { const n = this.race; return { label: this.cut ? 'Cut through the woods: no place' : `${ordinal(n.place)} of ${n.all.length}${this.time !== null ? ' · ' + clock(this.time, this.done ? 1 : 0) : ''} · ${Math.round(sp * 3.6)} km/h${s.air ? ` · AIR ${s.airT.toFixed(1)} s` : ''}`, value: sp / 32, warn: false }; }
      if (this.lamp && !this.lamp.lights) { const k = this.lamp.level; return { label: `${this.time !== null ? clock(this.time, 0) + ' · ' : ''}${Math.round(sp * 3.6)} km/h · ${k < 0.3 ? 'FIND A TORCH!' : `LAMP ${Math.round(k * 100)}%`}`, value: k, warn: k < 0.3, alarm: k < 0.3 }; }
      return { label: `${this.time !== null ? clock(this.time, this.done ? 1 : 0) + ' · ' : ''}${Math.round(sp * 3.6)} km/h${s.air ? ` · AIRBORNE ${s.airT.toFixed(1)} s` : s.sliding > 0.8 ? ' · SLIDE!' : s.ice > 0.5 ? ' · ICE' : ''}`, value: sp / (L.run.track ? 36 : 30), warn: L.run.track ? s.ice > 0.5 || s.sliding > 0.8 : sp > 22 };
    }
    if (this.search?.got && !this.done) return { label: `${timed}Got a ${this.search.got.pole ? 'pole' : 'ski'}!`, value: 1, warn: false };
    if (this.search?.looking && !player.tumble && !this.done) return { label: `${timed}${this.search.label}`, value: this.search.target ? 1 - this.search.d / 30 : 0, warn: false };
    const r = this.rec;
    return { label: `Best: ${r.air ? `${r.air} s of air` : 'no air yet'}${r.wipeout ? ` · ${r.wipeout.toFixed(0)} m tumble` : ''}${r.spin ? ` · ${r.spin}°` : ''}${r.rail ? ` · ${r.rail} m slide` : ''}`, value: 0, warn: false, rest: true };
  }

  // Off his skis, he can clip back in as soon as the worst is over: no need to lie there, or get up first.
  // (But not in mid-air, off a cliff, nor while a slide's still carrying him off. And in the back country, only once he's up, and
  // has found something of his: search.js.)
  get canClipIn() {
    const { player, L } = this.ctx, T = player.tumble, g = player.rag;
    if (this.skis.on || this.race?.chuck.out || this.lamp?.lost) return false;
    if (this.search && !this.done) return !T && !this.search.looking;
    if (!T) return true;
    if (T.t <= LIE) return false;
    if (this.race) return true;
    if (!g.landed && g.stage !== 'lie' && g.stage !== 'getup') return false;
    const f = L.flowAt?.(player.pos.x, player.pos.y); return !(f?.h > 0.15 && Math.hypot(f.u, f.v) > 2);
  }
  clipIn() {
    const { player, L, fade } = this.ctx, R = L.run;
    if (!this.canClipIn) return; this.lamp?.again();
    const early = !!player.tumble;
    if (early) { if (this.wipe && !this.wipe.told) this.tellWipe(true); player.cutTumble(); }
    const { s, w } = R.frame(player.pos.x, player.pos.y);
    if (this.holed(s, w)) { fade(() => { if (this.canClipIn) this.putBack(); }); return; }   // (there's no skiing out of there)
    if (!R.track || s < 0 || s > R.finish) {
      this.skis.unequip(); const h = (this.race || early || this.search) && s < R.finish ? R.headingAt(s) + Math.atan((R.centre(s + 3) - R.centre(s - 3)) / 6) : player.heading;   // (not up yet, he has no way he's facing: down the run, or the way the ravine winds)
      this.skis.equip(player.pos.x, player.pos.y, h);
      if (this.race?.slide && s < R.finish) { this.skis.s.vx = Math.cos(h) * 6; this.skis.s.vy = Math.sin(h) * 6; }   // (no time to lose)
      return;
    }
    // On a track he sets off down it; and from over the banks in the woods, he's put back on it.
    if (this.onTrack(s, w)) { this.skis.unequip(); this.skis.equip(player.pos.x, player.pos.y, R.headingAt(s)); return; }
    fade(() => {
      if (!this.canClipIn) return;
      this.putBack();
    });
  }
}
