// Skiing a course: down it as often as you like, crashing as spectacularly as you can. Starts at
// the top on skis. After a wipeout: clip back in where you are, or back to the top. Records (the
// longest flight, the biggest spin, the longest tumble…) are kept on this device.
import { Skis } from './skis.js';
import { Tricks, num } from './tricks.js';
import { Race, ordinal } from './race.js';
import { Wild } from './wild.js';
import { Lamp } from './lamp.js';
import { Snowballs } from './snow/balls.js';

const LIE = 1.2;   // how long a crash plays (s) before he can be sent back to the top, or put his skis back on
const RECORDS = 'skicurmudgeon.records';
// How a crash is told: shouted as it happens, and afterwards.
const CRASHES = {
  tree: ['THWACK!', 'Into a tree'], rock: ['CRUNCH!', 'Into a boulder'], cliff: ['SMACK!', 'Into the cliff'], rail: ['CLANG!', 'Into the side of a rail'],
  hard: ['SPLAT!', 'Landed too hard'], flip: ['Upside down!', 'Landed upside down'], grab: ['Let go!', 'Landed holding his skis'], across: ['Sideways!', 'Landed sideways'],
  hoo: ['OOF!', 'Into a Hoo'], avalanche: ['SWALLOWED!', 'Swallowed by the avalanche'],
  ice: ['CLONK!', 'Into a tower of ice'], slide: ['SWEPT AWAY!', 'Swept away by the snow'], block: ['BONK!', 'Flattened by mountain'], icicle: ['TINKLE!', 'Under a falling icicle'],
  slab: ['SMASHED!', 'Flattened by a wall'], timber: ['TIMBER!', 'Flattened by a tree'], trunk: ['THWACK!', 'Into a fallen tree'],
  edge: ['Caught an edge!', 'Caught an edge'],
};
const crashOf = (c) => CRASHES[c.ice ? 'ice' : c.why] ?? CRASHES[c.air?.crash] ?? CRASHES.edge;
export const records = () => { try { return JSON.parse(localStorage.getItem(RECORDS) ?? '{}') ?? {}; } catch { return {}; } };
export const clock = (t, digits = 1) => `${Math.floor(t / 60)}:${(t % 60).toFixed(digits).padStart(digits ? 3 + digits : 2, '0')}`;

export class SkiRun {
  // ctx: { L, scene, player, puffs, trail, sound, toast, fade, touch, makeHoo, lite }
  constructor(ctx) {
    this.ctx = ctx;
    this.skis = new Skis(ctx);
    this.rec = records();
    this.tricks = ctx.L.run.park ? new Tricks(ctx.toast) : null;   // (in a park, tricks score)
    if (ctx.L.course.race) {
      this.race = new Race(ctx, this.skis, ctx.makeHoo);
      const A = this.race.slide;
      ctx.onLight = (n) => { if (A) ctx.toast(['GO! GO! GO!', '…HOOOO!', '…hee…', `${this.race.yodeller.name}: Yo-de-lay…`][n]); else if (n) ctx.toast(`${n}…`); else ctx.toast('GO!'); };
      // (The avalanche: loose, or somebody's in it, or down the crevasse.)
      ctx.onSlide = (how, r) => { if (how === 'loose') ctx.toast('WHOOMPH!'); else if (r.chuck) this.swallowed(how); else if (!this.race.chuck.out) ctx.toast(how === 'gap' ? `${r.name} fell short!` : `${r.name} got swallowed!`); };
      ctx.onHit = (what, hoo) => { if (what === 'down') { const n = this.race.bowled(); ctx.toast(n === this.race.racers.length ? 'STRIKE! The whole lot of them!' : n > 1 ? `${n} Hoos bowled over!` : `${hoo.name} is down!`); } else if (what === 'bounce') ctx.toast(`BOING! Off ${hoo.name}!`); };
    }
    // Walls and trees coming down (topple.js): shouted, the first few times. And his skis letting go on the ice.
    if (this.race?.falls) {
      this.told = {}; const say = (k, ...lines) => { const n = this.told[k] = (this.told[k] ?? 0) + 1; if (n <= lines.length && this.skis.on) ctx.toast(lines[n - 1]); };
      ctx.onFall = (how, g) => { const d = g.from - this.race.chuck.s; if (d < -5 || d > 90) return; if (how === 'go') g.kind === 'canyon' ? say('canyon', 'It’s all coming down! GO!') : g.kind === 'tree' ? say('tree', 'TIMBER!', 'TIMBER!', 'TIMBER!') : say('wall', `Wall coming down! Keep ${g.side > 0 ? 'right' : 'left'}!`, `Keep ${g.side > 0 ? 'right' : 'left'}!`, 'Look out!'); };
      this.skis.onSpin = () => { ctx.sound?.scrape(1); say('spin', 'WHOA! Round he goes!', 'WHOA!', 'WHOA!'); }; this.say = say;
    }
    if (ctx.L.course.night) this.lamp = new Lamp(ctx);   // (in the dark)
    if (ctx.L.ravine?.lips) this.wild = new Wild(ctx, this);   // (snow that comes down on him)
    // Deep snow clumps, and rolls (snow/balls.js).
    if (ctx.L.course.powder.depth >= 0.5) {
      const B = this.balls = new Snowballs(ctx.L, { trail: ctx.trail, many: ctx.lite ? 50 : 90, most: ctx.lite ? 3 : 6, big: this.wild ? 0.85 : 0.6, seeds: (ctx.L.course.balls ?? 1) * (ctx.lite ? 2.2 : 3.4) });
      this.skis.onShove = (dt, load) => B.kicked(dt, this.skis.s, load);
      B.on.hit = (b, sp) => { if (sp < 3) return; ctx.sound?.bump(Math.min(0.7, b.r * sp / 9)); const s = this.skis.s; if (this.skis.on) { const k = Math.min(0.2, b.r * b.r * 0.5); s.vx += (b.vx - s.vx) * k; s.vy += (b.vy - s.vy) * k; } if (b.r > 0.3) ctx.player.camShake = Math.max(ctx.player.camShake ?? 0, Math.min(0.5, b.r * sp / 16)); B.burst(b); };
    }
    this.skis.onLand = (a) => { this.wild?.landed(a); if (a.into < -4) this.balls?.landed(this.skis.s, Math.min(1, (-a.into - 4) / 11)); this.landed(a); };
    this.skis.grind.onLeave = (g) => { ctx.onRail?.(false); this.tricks?.rail(g); };
    this.skis.grind.onCatch = (r) => { ctx.onRail?.(true, r); if (!this.railed) { this.railed = true; ctx.toast('Steer to turn, but it tips him over: steer back before he falls!'); } };
    this.skis.onCrash = (c) => {
      ctx.onRail?.(false); this.lost = this.tricks?.crash() ?? 0;
      this.wipe = { ...c, from: { x: c.x, y: c.y } }; this.crashes++;
      if (c.why !== 'avalanche') ctx.toast(crashOf(c)[0]);   // (that one has its own: swallowed)
    };
  }

  // Back to the top of the run, on skis. (quiet: at once, without fading out first.) Asked for in the
  // first moments of a crash, it waits till he's had them, then goes, however long he'd have lain there.
  toTop(quiet = false) {
    const { player, L, fade } = this.ctx, R = L.run;
    if (player.tumble && player.tumble.t < LIE && !quiet) { this.wantTop = true; return false; }
    this.wantTop = false;
    const go = () => {
      if (this.wipe && !this.wipe.told) this.tellWipe(true);
      player.cutTumble(); this.ctx.toast.clear?.();
      this.wild?.reset(); this.lamp?.reset(); this.balls?.reset(); this.skis.unequip(); this.tricks?.reset(); this.wipe = null; this.crashes = 0; this.fastest = 0; this.done = false; this.time = null; this.cut = false; this.kept = R.top; this.sent = false;
      const [x, y] = R.at(R.top);
      player.spawn(x, y, (R.headingAt(R.top) * 180) / Math.PI);
      this.skis.equip(x, y, R.headingAt(R.top));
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
    const { player, L, toast, touch } = this.ctx, R = L.run;
    this.skis.updateLoose(dt);
    if (this.wantTop && !(player.tumble?.t < LIE)) this.toTop();
    if (this.say && this.skis.on && this.skis.s.slip > 0.4 && !this.skis.s.spun) this.say('slip', 'He’s sliding! Steer the other way!');
    this.race?.update(dt); this.wild?.update(dt); if (this.balls) this.roll(dt);
    // With an avalanche: a look back up at it before the off, and again from the far side of the crevasse, once he's slowed down.
    const A = this.race?.slide, me = this.race?.chuck;
    if (A) {
      player.lookBack = this.race.held ? (this.race.t < -0.75 ? 1 : 0) : !this.done && player.tumble && !me.out ? (A.near < 75 ? 1 : 0) : me.out ? player.lookBack : this.done && me.finished && A.poured < 8 && (!this.skis.on || Math.hypot(this.skis.s.vx, this.skis.s.vy) < 9) ? 1 : 0;
      player.camHold = me.out === 'gap' ? L.terrainHeight(...R.at(A.stop - 2, 0)) + 4 : null;
      if (A.on && A.near < 45 && !this.done) player.camShake = Math.max(player.camShake ?? 0, 0.55 * (1 - Math.max(0, A.near) / 45));
      if (me.out && me.outT > 3.6 && !this.wantTop && !this.sent) { this.sent = true; this.toTop(); }
    }
    const { s, w } = R.frame(player.pos.x, player.pos.y);
    if (this.lamp) { const k = this.skis.s, on = this.skis.on, vx = on ? k.vx : player.hv.x, vy = on ? k.vy : player.hv.y; this.lamp.update(dt, { x: player.pos.x, y: player.pos.y, z: on ? k.z : player.pos.z, v: Math.hypot(vx, vy), vx, vy, air: on && k.air }, s, real); }
    // The clock: from the banner to the finish, falls and all. (On a track, going round through the
    // woods to come out much farther down doesn't count.)
    // (In a race, from the off.)
    if (this.race) { if (!this.done) this.time = this.race.t > 0 ? this.race.t : null; }
    else if (this.time === null) { if (this.skis.on && s > (L.course.banner?.at ?? R.top + 5)) this.time = 0; } else if (!this.done) this.time += dt;
    if (R.track && this.onTrack(s, w)) { if (s > this.kept + 70) this.cut = true; this.kept = Math.max(this.kept, s); }
    if (this.tricks && !this.done) this.tricks.update(dt, this.skis.on && (this.skis.s.air || !!this.skis.s.rail));
    if (this.skis.on) {
      this.fastest = Math.max(this.fastest, Math.hypot(this.skis.s.vx, this.skis.s.vy));
      if (!this.done && s > R.finish && this.tricks && !this.skis.s.air) {
        this.done = true; this.tricks.bank();
        const best = this.record(`score.${L.course.id}`, this.tricks.total, 'best score');
        toast({ kind: 'result', title: 'Down!', big: num(this.tricks.total), text: 'points', rows: [!best && this.rec[`score.${L.course.id}`] && ['your best', num(this.rec[`score.${L.course.id}`])]], news: best ? [best] : [], hint: `${touch ? 'Tap Top' : 'Press R'} to go again` });
      } else if (this.race && !this.done && s > R.finish) this.home();
      else if (!this.done && s > R.finish && !this.tricks) {
        this.done = true;
        const kmh = Math.round(this.fastest * 3.6), news = [!this.cut && this.time && this.record(`time.${L.course.id}`, +this.time.toFixed(2), 'fastest time', true), this.record('speed', kmh, 'top speed'), this.lamp && this.record('torches', this.lamp.count, 'most torches'), this.wild && this.record('tonnes', this.wild.tonnes, 'most snow brought down')].filter(Boolean);
        toast({ kind: 'result', title: this.crashes ? 'Down!' : 'Down in one piece!', big: this.cut ? null : clock(this.time ?? 0), text: this.cut ? 'No time: you cut through the woods.' : null, rows: [['km/h top speed', kmh], this.crashes && [`wipeout${this.crashes > 1 ? 's' : ''}`, this.crashes], this.wild?.tonnes && ['tonnes of snow brought down', num(this.wild.tonnes)], this.lamp && [`of ${this.lamp.torches.length} torches`, this.lamp.count]], news, hint: `${touch ? 'Tap Top' : 'Press R'} to go again` });
      }
    }
    // Too far off, or at the foot of the mountain: back up he goes.
    // (In a ravine, over its rim and out of it is off the run too.)
    const stay = R.bounds.stay, out = stay && s > stay.from && s < stay.to && Math.abs(w - R.centre(s)) > stay.side;
    if ((s > R.bounds.bottom || Math.abs(w) > R.bounds.side || out) && !player.tumble && performance.now() > (this.sentAt ?? 0) + 1500) {
      this.sentAt = performance.now();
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
  // Caught by the avalanche, or down the crevasse: that's it, this time. (Back to the top by itself, in a moment.)
  swallowed(how) {
    const { L, player, toast } = this.ctx, race = this.race, left = Math.max(0, Math.round((L.ravine.gaps?.[0].at ?? L.run.finish) - race.chuck.s)), at = Math.round(race.chuck.s - L.run.top);
    this.done = true; if (!player.tumble) player.stumble('trip'); if (this.wipe) this.wipe.told = true;
    const best = this.record(`far.${L.course.id}`, at, 'farthest yet');
    toast({ kind: 'wipe', title: how === 'gap' ? 'Down the crevasse!' : 'Swallowed!', text: how === 'gap' ? 'Take it faster than that.' : `${left} m from safety.`, rows: [[`of ${race.all.length}`, ordinal(race.place)]], news: best ? [best] : [] });
  }
  // Over the line, in a race.
  home() {
    const { L, toast, touch } = this.ctx, race = this.race, id = L.course.id;
    this.done = true; const { place, of, downed, winner, by, lost } = race.result(), kmh = Math.round(this.fastest * 3.6);
    const news = this.cut ? [] : [this.record(`place.${id}`, place, 'best place', true), this.record(`time.${id}`, +race.chuck.finished.toFixed(2), 'fastest time', true), this.record('speed', kmh, 'top speed'), this.record('bowled', downed, 'most Hoos knocked down')].filter(Boolean);
    toast({
      kind: 'result', title: this.cut ? 'Disqualified!' : place === 1 ? 'You win!' : `${ordinal(place)} of ${of}`, big: this.cut ? null : clock(race.chuck.finished),
      text: this.cut ? 'You cut through the woods.' : place === 1 ? null : `${winner.name} won it by ${by.toFixed(1)} s.`,
      rows: [['km/h top speed', kmh], [`Hoo${downed > 1 ? 's' : ''} knocked down`, downed], ['swallowed', lost]], news, hint: `${touch ? 'Tap Top' : 'Press R'} to race again`,
    });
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
    if (this.tricks) {
      const spins = Math.round(Math.abs(a.spin) / Math.PI) * 180, flips = Math.round(Math.abs(a.flips) / (Math.PI * 2));
      const trick = [spins >= 180 ? `${spins}` : '', flips ? `${flips > 1 ? (flips === 2 ? 'double ' : 'triple ') : ''}${a.flips > 0 ? 'front' : 'back'}flip` : ''].filter(Boolean).join(' ');
      const grabs = a.line.flatMap((l) => l.grabs), held = [...new Set(grabs.map((g) => g.name))].join(' to ');
      this.tricks.air(a, held ? (trick ? `${trick} ${held}` : `${held} grab`) : trick, spins, flips, grabs);
      for (const g of grabs) this.record('grab', +g.t.toFixed(1));
      if (a.t >= 0.45) { this.record('air', +a.t.toFixed(2)); this.record('jump', +a.dist.toFixed(1)); if (spins) this.record('spin', spins); if (flips) this.record('flips', flips); }
      return;
    }
    const spinOf = (l) => Math.round(Math.abs(l.spin) / Math.PI) * 180, flipsOf = (l) => Math.round(Math.abs(l.flips) / (Math.PI * 2));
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
      const spins = spinOf(l), flips = flipsOf(l), turns = [flips ? `${flips > 1 ? (flips === 2 ? 'double ' : 'triple ') : ''}${l.flips > 0 ? 'front' : 'back'}flip` : '', spins >= 180 ? `${spins}` : ''].filter(Boolean);
      const held = [...new Set(l.grabs.map((g) => g.name))], what = [...turns, held.length ? held.join(' to ') + (turns.length ? '' : ' grab') : ''].filter(Boolean).join(' ');
      if (what) names.push(what);
      if (spins) best('spin', spins, 'biggest spin');
      if (flips) best('flips', flips, 'most flips');
      for (const g of l.grabs) best('grab', +g.t.toFixed(1), 'longest grab');
    }
    if (a.t >= 0.45) { best('air', +a.t.toFixed(2), 'most air'); best('jump', +a.dist.toFixed(1), 'longest jump'); }
    const trick = names.join(' + ');
    if (!trick && a.t <= 0.9) return;
    this.ctx.toast({ kind: 'trick', title: trick ? trick[0].toUpperCase() + trick.slice(1) : 'Big air', rows: slid ? [] : [['s', a.t.toFixed(1)], ['m', a.dist.toFixed(0)]], tag: a.into < -10 ? 'Stomped it!' : null, news: [...news] });
  }

  onTrack(s, w) { const T = this.ctx.L.run.track; return Math.abs(w) < T.bank(s, w < 0 ? -1 : 1).lip + 2; }

  // A new best? (Saved; returns its name for the toast. low: the less the better.)
  record(key, value, name, low = false) {
    if (low ? value >= (this.rec[key] ?? Infinity) : !(value > (this.rec[key] ?? 0))) return null;
    this.rec[key] = value; try { localStorage.setItem(RECORDS, JSON.stringify(this.rec)); } catch { /* private mode */ }
    return name;
  }

  // His speed, along the top (or, off his skis, his records).
  meter() {
    const s = this.skis.s, { L } = this.ctx;
    // (How near it is, on the bar.)
    if (this.race?.slide && !this.race.held && !this.done) { const n = this.race, d = Math.max(0, Math.round(n.slide.near)); return { label: `${ordinal(n.place)} of ${n.all.length} · AVALANCHE ${d} m · ${this.skis.on ? `${Math.round(Math.hypot(s.vx, s.vy) * 3.6)} km/h` : 'DOWN!'}`, value: 1 - d / 75, warn: d < 28, alarm: true }; }
    if (this.race?.chuck.out) return { label: `${ordinal(this.race.place)} of ${this.race.all.length} · ${this.race.chuck.out === 'gap' ? 'DOWN THE CREVASSE' : 'SWALLOWED'}`, value: 1, warn: true, alarm: true };
    if (this.race && !this.skis.on && this.time !== null) return { label: `${ordinal(this.race.place)} of ${this.race.all.length} · ${clock(this.time, 0)} · DOWN!`, value: 0, warn: false };
    if (this.race?.held) return { label: this.race.slide ? (this.race.slide.on ? 'AVALANCHE!' : 'Quiet, everyone…') : 'On your marks…', value: 0, warn: false };
    if (this.skis.on) {
      const sp = Math.hypot(s.vx, s.vy), m = s.rail;
      // On a rail: which way he's tipping, on the bar.
      if (m && this.tricks) return { label: `${this.tricks.label} · ${Math.abs(Math.sin(m.rel)) > 0.7 ? 'BOARDSLIDE' : m.r.box ? 'BOX' : 'RAIL'}`, value: 0, tip: -m.bal, warn: Math.abs(m.bal) > 0.6 };
      if (m) return { label: `${m.r.kind.toUpperCase()} ${Math.abs(m.u - m.from).toFixed(0)} m · balance`, value: 0, tip: -m.bal, warn: Math.abs(m.bal) > 0.6 };
      if (this.tricks) return { label: `${this.tricks.label} · ${Math.round(sp * 3.6)} km/h${s.air ? ` · AIR ${s.airT.toFixed(1)} s` : ''}`, value: sp / 30, warn: false };
      if (s.grab?.k === 1) return { label: `${s.grab.g.name.toUpperCase()} GRAB ${s.grab.t.toFixed(1)} s`, value: sp / 30, warn: false };
      if (s.slip > 0.3 && this.race) return { label: `${ordinal(this.race.place)} of ${this.race.all.length} · ${s.spun ? 'SPINNING!' : 'SLIDING!'}`, value: 0, tip: s.spun ? 0 : Math.sign(s.yaw || 1) * -s.slip, warn: s.slip > 0.55 };
      if (this.race) { const n = this.race; return { label: this.cut ? 'Cut through the woods: no place' : `${ordinal(n.place)} of ${n.all.length}${this.time !== null ? ' · ' + clock(this.time, this.done ? 1 : 0) : ''} · ${Math.round(sp * 3.6)} km/h${s.air ? ` · AIR ${s.airT.toFixed(1)} s` : ''}`, value: sp / 32, warn: false }; }
      if (this.lamp && !this.lamp.lights) { const k = this.lamp.level; return { label: `${this.time !== null ? clock(this.time, 0) + ' · ' : ''}${Math.round(sp * 3.6)} km/h · ${k < 0.3 ? 'FIND A TORCH!' : `LAMP ${Math.round(k * 100)}%`}`, value: k, warn: k < 0.3, alarm: k < 0.3 }; }
      return { label: `${this.time !== null ? clock(this.time, this.done ? 1 : 0) + ' · ' : ''}${Math.round(sp * 3.6)} km/h${s.air ? ` · AIRBORNE ${s.airT.toFixed(1)} s` : s.sliding > 0.8 ? ' · SLIDE!' : s.ice > 0.5 ? ' · ICE' : ''}`, value: sp / (L.run.track ? 36 : 30), warn: L.run.track ? s.ice > 0.5 || s.sliding > 0.8 : sp > 22 };
    }
    const r = this.rec;
    return { label: `Best: ${r.air ? `${r.air} s of air` : 'no air yet'}${r.wipeout ? ` · ${r.wipeout.toFixed(0)} m tumble` : ''}${r.spin ? ` · ${r.spin}°` : ''}${r.rail ? ` · ${r.rail} m slide` : ''}`, value: 0, warn: false, rest: true };
  }

  // Off his skis, he can clip back in as soon as the worst is over: no need to lie there, or get up first.
  // (But not in mid-air, off a cliff, nor while a slide's still carrying him off.)
  get canClipIn() {
    const { player, L } = this.ctx, T = player.tumble, g = player.rag;
    if (this.skis.on || this.race?.chuck.out) return false;
    if (!T) return true;
    if (T.t <= LIE) return false;
    if (this.race) return true;
    if (!g.landed && g.stage !== 'lie' && g.stage !== 'getup') return false;
    const f = L.flowAt?.(player.pos.x, player.pos.y); return !(f?.h > 0.15 && Math.hypot(f.u, f.v) > 2);
  }
  clipIn() {
    const { player, L, fade, toast } = this.ctx, R = L.run;
    if (!this.canClipIn) return;
    const early = !!player.tumble;
    if (early) { if (this.wipe && !this.wipe.told) this.tellWipe(true); player.cutTumble(); }
    const { s, w } = R.frame(player.pos.x, player.pos.y);
    if (!R.track || s < 0 || s > R.finish) {
      this.skis.unequip(); const h = (this.race || early) && s < R.finish ? R.headingAt(s) + Math.atan((R.centre(s + 3) - R.centre(s - 3)) / 6) : player.heading;   // (not up yet, he has no way he's facing: down the run, or the way the ravine winds)
      this.skis.equip(player.pos.x, player.pos.y, h);
      if (this.race?.slide && s < R.finish) { this.skis.s.vx = Math.cos(h) * 6; this.skis.s.vy = Math.sin(h) * 6; }   // (no time to lose)
      return;
    }
    // On a track he sets off down it; and from over the banks in the woods, he's put back on it.
    if (this.onTrack(s, w)) { this.skis.unequip(); this.skis.equip(player.pos.x, player.pos.y, R.headingAt(s)); return; }
    fade(() => {
      if (!this.canClipIn) return;
      const back = Math.min(s, this.kept), [x, y] = R.at(back), h = R.headingAt(back);
      this.skis.unequip(); player.spawn(x, y, (h * 180) / Math.PI); this.skis.equip(x, y, h);
      toast('Back on the track.');
    });
  }
}
