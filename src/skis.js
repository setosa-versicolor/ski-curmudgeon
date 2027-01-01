import * as THREE from 'three';
import { V, tint, clamp, wrap, geo, smoothstep } from './util3d.js';
import { Grind, balance } from './rails.js';

// =====================================================================================
// Skiing. (The mountain, the run and its jumps: mountain.js.)
//
// The skis are a body on two long edges: the slope pulls
// them along, the edges grip sideways only as hard as friction allows, so a turn taken too hard
// skids, spraying snow (and turning across the hill is how you slow down). Hold back to snowplough;
// forward to tuck (less drag, wider turns); tap Jump for a quick hop, hold it for a high one. Off a crest or the jump's lip
// you fly: steer to spin, forward and back to flip. Land with your skis along the way you're going,
// right way up, and not too hard, and you ski away. In the air there are grabs (freestyle.js; and
// main.js, updateGrab). Come down on a rail or a log, or ski on at its end, and you slide along it: steering turns you, at a cost in balance, until
// it ends, you hop off, or you fall off. Otherwise, and into a tree, you crash: the
// ragdoll takes over (chuck.js), and skis and poles go flying ("yard sale"). Then clip back in
// where you are, or go back to the top.
// =====================================================================================
const G = 20, AIR_G = 16, MU = 0.05, POWDER_MU = 0.05, PLOUGH = 0.5, DRAG = 0.014, DRAG_TUCK = 0.009, AIR_DRAG = 0.002, VMAX = 40;
// Edge grip (× the weight), the carve's radius and quickest turn, the turn on the spot, spin and
// flip rates in the air (rad/s), the hardest landing he can ski away from (m/s into the slope),
// and the pop.
const EDGE = 1.25, R_CARVE = 7, TURN_MAX = 2.6, PIVOT = 1.6, SPIN = 5.5, FLIP = 4.6, CRASH_INTO = 14, CRASH_PACKED = 16.5, POP = 4.6;
// A jump: he's off the snow at once, at QUICK (m/s, up from the snow as it falls away) or so much of the whole jump if that's less
// (FLAT, or RISING off a ramp); and if the button's still down, between these two moments (s) it grows into a high one.
const QUICK = 6.5, FLAT = 0.8, RISING = 0.6, GROW = [0.1, 0.25];
// (Pressed this much (s) too late, just off a lip, or too soon, just before he's down: it still counts.)
const NEARLY = 0.12;
// In a berm the turn is his to make: the wall only gives his edges something to push against, and nudges
// him round a little (WALL_TURN: how much of the turn it makes by itself). Steer too little, or too late,
// and he rides up it and off over the top. (WALL_STEER: how fast he turns there, rad/s.)
// (Down in the track, between berms, or in a park, steering is calmer than on the open hill: it's narrow.
// In a park, when he isn't steering, the skis ease round to run along the lane.)
const WALL_TURN = 0.25, WALL_STEER = 2.2, TRACK_STEER = 1.7, TRACK_EASE = 0.9, TRACK_DRAG = 0.6;   // (and the air holds him back less: it's a fast place)
// Snow by its layers (snow/layers.js). Ice: next to no friction, but the edges hardly hold, and answer
// slowly. Loose snow: slow going.
const ICE_MU = 0.012, ICE_EDGE = 0.3, ICE_STEER = 0.6, LOOSE_MU = 0.11;
// Live snow (snow/pack.js): how hard deep loose snow is to plough through (/m, a metre of it), and how much of it he sinks into.
const DEEP = 0.09, SINK = 0.7;
// Dropping into snow deeper than CUSHION (m) is softer by up to this much more (m/s), over the next half metre; he goes in up to here (m).
const CUSHION = 0.8, SOFTER = 9, PLOP = 0.75;
// Poling: a stroke is a reach forward, a push and a swing back up (s, up to the end of each); how much speed a good
// one's worth (m/s) from slow, and between which speeds that fades to nothing; in good time, up to three better
// strokes running, each by so much; and just holding the button, a steady plod.
const REACH = 0.1, PUSH = 0.34, STROKE = 0.62, SHOVE = 2.4, POLE_FADE = [6, 26], RHYTHM = 0.12, PLOD = 0.85;
const GAP = 0.16;   // each ski this far out from his middle
// Landing crooked: this far (rad) off the way he's going, forwards or backwards, and he's over; off a short hop, a little more. Not
// if it's only a bump (s in the air), nor if he was skidding as he left the snow and has hardly turned himself since.
const CROOKED = 0.62, CROOKED_HOP = 0.75, BUMP = 0.25, SKID = 0.6, HARDLY = 0.35;
// A turn he's in the middle of as he takes off isn't a spin: not till he lets go and steers again, or he's been up this long (s; a quick hop, all of it).
const THROUGH = 0.6, THROUGH_HOP = 1;
// Letting go on ice (on a course whose track is slippery): once his skis point off the way he's going, his tails want to come
// round, the harder the farther off they are (SWING, /s2) against what steadies them (HOLD, /s). Past LOST (rad) they're gone,
// and round he spins (TWIRL, rad/s) till he's facing down the run again; or off the ice sideways, onto snow that grips, and over.
const SWING = 8.5, HOLD = 2.6, LOST = 1.15, TWIRL = 6.8;
const LIFT = 1.0;   // he rides this far up the snow's depth (at speed skis plane on top, so you can see them)
// Into a cliff faster than this (m/s, square on) and he's over; slower, he's turned aside.
const WALL = 7;
// What stops him dead, and throws him back the way it faces (this.hit: { nx, ny, into }): a cliff; or some of The Rigmarole's contraptions (traps.js).
const STONY = 4.5;   // the hardest he can come down on bare rock (m/s, into the slope)
const DEAD = new Set(['cliff', 'icewall', 'jaws', 'post']);
// Rails: how near its line he has to come down (and how near he's drawn in toward it), friction along
// it with the skis lengthways and across. (Balance: rails.js.)
const RAIL_CATCH = 0.5, RAIL_PULL = 1.3, RAIL_MU = 0.02, RAIL_MU_ACROSS = 0.05;
// Coming down in the halfpipe, once he's stopped spinning and flipping, he brings himself round for the landing: skis along the
// way he's going, forwards or backwards, and right way up. Only if he's near enough already (NEAR: how far off, rad), and only so
// fast (SETTLE, rad/s), getting going between these two moments (s) after he lets go: too far round, or too late, and it won't save him.
const NEAR_SPIN = 1.05, NEAR_FLIP = 1.3, SETTLE = 2.4, LET_GO = [0.05, 0.3];
const STEER_EASE = 9;   // (how quickly the steering answers, /s)
const lerp = (a, b, t) => a + (b - a) * t;

// A ski: +z toward the tip, its sole at y = 0 under the boot. A pole: hanging down -y from the grip.
export function skiGeometry(red = '#d62828', white = '#f1faee') {
  const p = [];
  const board = new THREE.BoxGeometry(0.085, 0.024, 1.36); board.translate(0, 0.012, -0.04); p.push(tint(board, red));
  const stripe = new THREE.BoxGeometry(0.03, 0.004, 1.2); stripe.translate(0, 0.026, -0.04); p.push(tint(stripe, white));
  // The tip curls up; the tail, a little.
  for (let k = 0; k < 5; k++) {
    const a = ((k + 1) / 5) * 1.0, r = 0.14, seg = new THREE.BoxGeometry(0.085, 0.022, 0.05);
    seg.rotateX(-a); seg.translate(0, 0.012 + r - Math.cos(a) * r, 0.64 + Math.sin(a) * r); p.push(tint(seg, k === 4 ? white : red));
  }
  const tail = new THREE.BoxGeometry(0.085, 0.022, 0.08); tail.rotateX(0.35); tail.translate(0, 0.024, -0.75); p.push(tint(tail, red));
  const bind = new THREE.BoxGeometry(0.1, 0.05, 0.32); bind.translate(0, 0.045, 0); p.push(tint(bind, '#26262b'));
  return geo(p);
}
export function poleGeometry() {
  const p = [];
  const shaft = new THREE.CylinderGeometry(0.011, 0.008, 1.12, 6); shaft.translate(0, -0.56, 0); p.push(tint(shaft, '#c9ccd1'));
  const grip = new THREE.CylinderGeometry(0.022, 0.02, 0.15, 8); grip.translate(0, -0.03, 0); p.push(tint(grip, '#1b1b1f'));
  const basket = new THREE.TorusGeometry(0.05, 0.008, 4, 12); basket.rotateX(Math.PI / 2); basket.translate(0, -1.0, 0); p.push(tint(basket, '#d62828'));
  return geo(p);
}

export class Skis {
  // ctx: { L, scene, player, puffs, trail }
  // (gear: his skis and poles, if somebody else is drawing them: race.js.)
  constructor(ctx, gear = null) {
    this.ctx = ctx;
    if (gear) { this.skis = gear.skis; this.poles = gear.poles; } else this.makeGear();
    this.loose = [];
    this.park = !!ctx.L.run.park; this.grind = new Grind(this);   // (a park's rails)
    this.on = false;
    this.tmpQ = new THREE.Quaternion(); this.tmpE = new THREE.Euler(0, 0, 0, 'YXZ'); this.tmpV = new THREE.Vector3(); this.tmpM = new THREE.Matrix4();
  }
  makeGear() {
    const { ctx } = this;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05 });
    const sg = skiGeometry(), pg = poleGeometry();
    this.skis = [0, 1].map(() => { const m = new THREE.Mesh(sg, mat); m.castShadow = true; m.visible = false; ctx.scene.add(m); return m; });
    this.poles = [0, 1].map(() => { const m = new THREE.Mesh(pg, mat); m.castShadow = true; m.visible = false; ctx.scene.add(m); return m; });
  }

  // In other colours: [the ski, its stripe].
  paint(colours) { const was = this.skis[0].geometry, now = skiGeometry(...colours); for (const m of this.skis) m.geometry = now; was.dispose(); }

  // The snow he'd ride on at (x, y), from about height z: the highest surface not above his
  // knees, plus as much of the snow's depth as holds him up.
  ground(x, y, z) { const ok = this.ctx.player.surf(x, y).filter((h) => h <= z + 1.1); return ok.length ? Math.max(...ok) : null; }
  // (On a packed track they ride just clear of the snow as it's drawn; in deep powder they sink in some, down into the trench they cut: about as deep as it's pressed.)
  surface(x, y, z) { const g = this.ground(x, y, z); if (g === null) return null; const d = this.ctx.L.snowDepthAt(x, y); return g + d * LIFT - Math.max(0, d - 0.4) * 0.45 + this.ctx.L.packedAt(x, y) * 0.06; }
  slopeAt(x, y, z) {
    const g = (a, b) => this.surface(a, b, z + 0.5) ?? z;
    return { x: (g(x + 0.5, y) - g(x - 0.5, y)), y: (g(x, y + 0.5) - g(x, y - 0.5)) };
  }

  // Clip in at (x, y), facing h (layout radians).
  equip(x, y, h) {
    const { player } = this.ctx;
    const z = this.surface(x, y, player.pos.z + 2) ?? player.pos.z;
    this.s = { x, y, z, h, vx: 0, vy: 0, vz: 0, air: false, steer: 0, tuck: 0, lean: 0, plough: 0, pitch: 0, roll: 0, flip: 0, spinAcc: 0, flipAcc: 0, airT: 0, skid: 0, lat: 0, w: 0, takeoff: null, grab: null, rail: null, square: false, balancing: false, line: [] };
    this.expert = !!this.ctx.L.run.park?.expert;
    if (this.expert && this.ctx.L.run.frame(x, y).s <= this.ctx.L.run.top + 0.1) {
      this.s.vx = 12 * Math.cos(h); this.s.vy = 12 * Math.sin(h);
      this.s.vz = 12 * ((this.surface(x + Math.cos(h), y + Math.sin(h), z) ?? z) - z);
    }
    this.on = true; this.trk = null; this.popReq = false; this.ctx.L.pack?.forget();
    for (const m of [...this.skis, ...this.poles]) m.visible = true;
    player.ride = { step: (dt) => this.step(dt), thrown: (why) => this.thrown(why), jump: () => { this.popReq = true; } };
    player.heading = h; player.yaw = h; player.hv.x = player.hv.y = 0; player.vz = 0;
  }
  // Off (to the menu, or before going back to the top): gear put away, nothing flying.
  unequip() {
    const { player } = this.ctx;
    if (player.ride && this.on) { player.ride = null; player.model.quaternion.set(0, 0, 0, 1); }
    this.on = false; this.ctx.sound?.grind(0);
    for (const m of [...this.skis, ...this.poles]) m.visible = false;
    this.clearLoose();
  }
  clearLoose() { for (const it of this.loose) it.mesh.visible = false; this.loose = []; }

  step(dt) {
    const { player } = this.ctx, s = this.s, k = player.keys;
    if (this.held) { this.popReq = false; this.pose(dt); return; }   // (at the gate, waiting for the off: race.js)
    let steer = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let fwd = k.has('KeyW') || k.has('ArrowUp'), back = k.has('KeyS') || k.has('ArrowDown');
    if (Math.hypot(player.stick.x, player.stick.y) > 0.15) { steer = clamp(player.stick.x * 1.3, -1, 1); fwd = player.stick.y > 0.4; back = player.stick.y < -0.4; }
    s.steer += (steer - s.steer) * Math.min(1, dt * STEER_EASE);
    s.tuck += ((fwd && !s.air && !s.pole?.k ? 1 : 0) - s.tuck) * Math.min(1, dt * 5);
    s.lean += ((fwd && !s.pole?.k ? 1 : 0) - s.lean) * Math.min(1, dt * 8);   // (how far he leans into it, to look at: in the air too, on his way over)
    s.plough += ((back && !s.air ? 1 : 0) - s.plough) * Math.min(1, dt * 6);
    s.plop = Math.max(0, (s.plop ?? 0) - dt); if (!s.air) s.sunk = (s.sunk ?? 0) * Math.exp(-dt * 1.9);
    s.fwd = fwd; s.back = back; s.noRail = Math.max(0, (s.noRail ?? 0) - dt);
    // (On a track, or in a park, he is often tucked, or still turning, as he comes to a jump: that's no
    // front flip until released. Expert parks allow steering through the lip to start a spin.)
    const track = !!(this.ctx.L.run.track || this.ctx.L.run.park), way = Math.abs(steer) > 0.3 ? Math.sign(steer) : 0;
    if (s.rail) s.turning = 0; else if (!s.air) { s.held = track && fwd; s.turning = track && !this.expert ? Math.sign(s.steer) : 0; }
    else { if (!fwd) s.held = false; if (s.turning && !way) { s.turning = 0; s.steer = 0; } }
    if (s.through && (!s.air || way !== s.through || s.airT > (s.quick ? THROUGH_HOP : THROUGH))) { if (s.air && way !== s.through) s.steer = 0; s.through = 0; s.windT = s.airT; }
    const run = this.ctx.L.run;
    if (run.pipe) {
      if (!s.air) s.heldBack = back;
      else if (!back) s.heldBack = false;
      // Pop on the transition: save the push for the instant we leave the lip.
      if (this.popReq && !s.air) {
        const { s: down, w } = run.frame(s.x, s.y);
        if (down < run.finish && Math.abs(w) > run.pipe.floor) {
          s.pump = down < run.pipe.end && w * s.cross > 0; this.popReq = false;
        }
      }
    }
    const flipIn = s.air ? (fwd && !s.held ? 1 : 0) - (back && !s.heldBack ? 1 : 0) : 0;
    s.idle = !s.air || flipIn || Math.abs(steer) > 0.2 ? 0 : (s.idle ?? 0) + dt;   // (how long since he last spun or flipped himself)
    if (this.popReq) {
      const whole = this.popReq === 'high', late = s.air && !run.pipe && !s.hopped && s.airT < NEARLY, wait = s.air && !late && !whole && !run.pipe && (this.popT = (this.popT ?? 0) + dt) < NEARLY;
      if (!wait) { this.popReq = false; this.popT = 0; }   // (race.js's Hoos: no button to hold)
      if (whole && !s.rail) { if (!s.air) { s.vz = POP + Math.max(0, s.vz); s.z += 0.05; this.takeOff(); } }
      else if (s.rail) { const up = POP * RISING; if (this.park) this.grind.hop(s, up); else { this.offRail('hop'); s.vz += up; } this.spring(up, POP); }
      else if (!s.air || late) { const from = s.vz, high = POP + Math.max(0, -from), up = Math.min(QUICK, high * (from > 1 ? RISING : FLAT)); s.vz += up; s.z += 0.05; this.takeOff(); this.spring(up, high); }
    }
    if (s.spring) this.growing(dt);
    const pad = k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyJ') || !!player.grabHeld, spent = this.poling(dt, pad);
    this.reaching = pad && !spent;   // (the Grab button held: main.js says what he does)
    const n = this.steps ?? 4, h = dt / n;   // (race.js's Hoos make do with fewer)
    for (let i = 0; i < n && this.on; i++) this.sub(h, flipIn, fwd);
    if (!this.on) return;
    this.hitTrees();
    if (!this.on) return;
    if (s.air) s.airT += dt;
    this.effects(dt);
    this.pose(dt);
  }

  // Just jumped, at up (m/s): the button may yet make it as high as a jump at `high`.
  spring(up, high) { const s = this.s; s.spring = { t: 0, up, high, from: s.vz - up, z: s.z }; s.quick = s.hopped = true; if (!s.turning && !s.railed) s.through = this.turningNow(); }
  // Which way he's steering, if he is.
  turningNow() { const { steer } = this.s; return !this.expert && !this.ctx.L.run.pipe && Math.abs(steer) > 0.3 ? Math.sign(steer) : 0; }
  // On a packed course, or down a ravine, a spin has to be meant: it winds up, and left alone he comes round straight.
  get steady() { return !!(this.ctx.L.layers || this.ctx.L.ravine); }
  growing(dt) {
    const s = this.s, p = s.spring, { from, high } = p; p.t += dt;
    if (s.rail || !this.ctx.player.jumpHeld) { s.spring = null; return; }
    const k = smoothstep(GROW[0], GROW[1], p.t); if (k > 0.3 && s.quick) { s.quick = false; if (!this.steady) s.through = 0; }
    // (The snow came up to meet him first, on a ramp: all of it now.)
    if (!s.air) { s.vz = POP + Math.max(0, s.vz); s.z += 0.05; s.spring = null; this.takeOff(); s.hopped = true; return; }
    // (To where the whole jump would have taken him, from as high as he's got by now.)
    const whole = Math.sqrt(Math.max(0, high * high - 2 * AIR_G * (s.z - p.z - from * p.t)));
    if (k > 0) s.vz = from + lerp(p.up - AIR_G * p.t, whole, k); if (k >= 1) s.spring = null;
  }

  // Off the ground (or a rail) and into the air.
  takeOff() {
    const s = this.s;
    s.yaw = 0; s.spun = null; s.slip = 0; s.quick = s.hopped = false;
    s.air = true; s.takeoff = { x: s.x, y: s.y, z: s.z, sp: Math.hypot(s.vx, s.vy) };
    s.railed = false; s.own = s.windT = 0; s.through = this.steady && !s.turning ? this.turningNow() : 0;   // (railed: this was off a rail. own: how far he's spun himself)
    s.airT = 0; s.spinAcc = 0; s.flipAcc = 0; s.vg = undefined; s.bent = 0;
  }

  // Poling, on the snow: each press is a push with both poles (held, one after another). Pressed again just as his
  // hands come back up, he's in his rhythm, and pushes harder; hammering at it only breaks it. Standing up to pole
  // he's out of his tuck. No use going fast: the poles can't keep up.
  // (s.pole: t, how far through the stroke; k, how strong; next: pressed for another. True if the button's
  // been held for poling, so it's no grab when he takes off.)
  poling(dt, held) {
    const s = this.s, { player } = this.ctx, tap = (held && !this.padWas) || !!player.grabTap, sp = Math.hypot(s.vx, s.vy);
    this.padWas = held; player.grabTap = false;
    this.padT = held ? (this.padT ?? 0) + dt : 0; if (!held) this.spent = false;
    s.shove = 0; s.poleT = (s.poleT ?? 9) + dt;   // (poleT: since the last stroke ended)
    if (s.air || s.rail || s.plough > 0.5 || this.ctx.L.run.pipe) { s.pole = null; s.beat = 0; return this.spent; }
    const can = sp < POLE_FADE[1]; let p = s.pole;
    if (p) {
      if (tap) { if (p.t > STROKE * 0.65) p.next = true; else if (p.t > 0.08) s.beat = 0; }
      if ((p.t += dt) >= STROKE) { s.pole = null; s.poleT = p.t - STROKE; if (p.next && can) this.stroke(1); }
    } else if (tap && can) this.stroke(1);
    if (!s.pole && held && can && this.padT > 0.2) { s.beat = 0; this.stroke(PLOD); }
    // (Pushing off with the poles from a standstill, going forward: as it was, but now he's seen to do it.)
    if (!s.pole && s.fwd && sp < 3) { s.beat = 0; this.stroke(0); }
    if ((p = s.pole) && p.k && held && this.padT > 0.35) this.spent = true;
    // The push itself: it builds and dies away, and is worth SHOVE in all. Ice and deep snow give the poles less
    // to push on, and hard over in a turn there's less of him to spare.
    if (p?.k && p.t > REACH && p.t < PUSH) {
      const { ice, loose } = this.ctx.L.snowAt(s.x, s.y), firm = lerp(1, 0.55, ice) * lerp(1, 0.8, loose) * (this.ctx.L.snowDepthAt(s.x, s.y) > 0.3 ? 0.75 : 1);
      s.shove = SHOVE * p.k * firm * (1 - smoothstep(...POLE_FADE, sp)) * (1 - 0.6 * Math.min(1, Math.abs(s.lat))) * (Math.PI / 2 / (PUSH - REACH)) * Math.sin(Math.PI * (p.t - REACH) / (PUSH - REACH));
    }
    return this.spent;
  }
  stroke(k) { const s = this.s; if (k === 1) { s.beat = s.poleT < 0.18 ? Math.min(3, (s.beat ?? 0) + 1) : 0; k += RHYTHM * s.beat; } s.pole = { t: 0, k, next: false, planted: false }; }

  // How long he's got in the air, if nothing gets in the way (s; up to 2).
  aloft() {
    const s = this.s; if (!s.air) return 0;
    for (let t = 0.1; t < 2; t += 0.1) if (s.z + s.vz * t - (AIR_G * t * t) / 2 <= (this.surface(s.x + s.vx * t, s.y + s.vy * t, s.z) ?? -Infinity)) return t;
    return 2;
  }

  // Resolve speed along the fall line and across the curved snow surface.
  // There is no preferred lateral position or next wall.
  pipeStep(dt, run) {
    const s = this.s, P = run.pipe, { s: down, w } = run.frame(s.x, s.y);
    const h = run.headingAt(down), dx = Math.cos(h), dy = Math.sin(h);
    const v = s.vx * dx + s.vy * dy;
    const speed = lerp(v, 17 + 4 * s.tuck - 11 * s.plough, dt * 0.8);
    const wall = Math.sign(w), a = Math.abs(w);
    const rise = clamp((a - P.floor) / (P.lip - P.floor), 0, 1);
    const slope = wall * 2 * P.height * rise / (P.lip - P.floor)
      * (1 - smoothstep(P.end, P.end + 60, down));
    const stretch = Math.hypot(1, slope);
    // Project gravity onto the wall. Edge grip fades on the steep face,
    // so momentum carries a carve up and gravity brings it back down.
    const grip = 1 - smoothstep(0.25, 1.45, Math.abs(slope));
    const target = -s.steer * Math.min(26 + 2 * s.tuck, speed * 3.2) * (1 - 0.8 * s.plough);
    let lateral = s.lateral ?? (s.vy * dx - s.vx * dy) * stretch;
    lateral += (target - lateral) * grip * (2.6 + 3 * Math.abs(s.steer)) * dt;
    lateral -= (G * slope / stretch + 3 * s.plough * lateral) * dt;
    s.lateral = lateral;
    s.cross = lateral / stretch;
    const nw = w + s.cross * dt;
    const [x, y] = run.at(down + speed * dt, nw);
    const g = this.surface(x, y, s.z);
    if (g === null) { this.crash('wall'); return; }
    s.vx = speed * dx - s.cross * dy; s.vy = speed * dy + s.cross * dx;
    s.vz = (g - s.z) / dt; s.x = x; s.y = y; s.z = g;
    // (Landed backwards, he rides backwards, till he next turns round in the air: so his tips and his left are the other way about.)
    const way = s.fakie ? -1 : 1;
    s.h += wrap(Math.atan2(s.vy, s.vx) + (s.fakie ? Math.PI : 0) - s.h) * Math.min(1, dt * 12);
    s.pitch = way * Math.atan2(-s.vz, Math.hypot(speed, s.cross));
    s.bank = way * Math.atan(slope); s.roll = lerp(s.roll, s.bank, dt * 10);
    s.lat = -s.bank; s.flip *= Math.exp(-10 * dt);
    if (a <= P.floor || wall * lateral <= 0) s.pump = false;
    // Leave just inside the rim so both skis come down on the steep face.
    // Tilt the launch slightly inward. No further course correction in flight.
    if (a >= P.lip - 0.15 && wall * lateral > 0 && down < P.end) {
      const fall = this.surface(x + dx, y + dy, g) - g;
      // A forceful carve earns more hang time. Ease the kick as the landing flattens.
      const kick = Math.min(22, Math.hypot(10, 1.15 * lateral) + (s.pump ? 4 : 0))
        * (1 - 0.6 * smoothstep(P.end - 65, P.end, down));
      // Scale the impulse by estimated flight time so a big air still
      // lands high on the wall. Limit the nudge on short runout hops.
      const inward = wall * Math.min(0.9, 1.3 * AIR_G / (2 * kick));
      s.vx = speed * dx + inward * dy;
      s.vy = speed * dy - inward * dx;
      s.vz = speed * fall + kick;
      s.lateral = s.cross = 0; s.pump = false;
      this.takeOff();
    }
  }

  // Bringing himself round for the landing (NEAR_SPIN and the rest, above). coast: how much farther round he'll go yet by himself.
  settle(dt, coast) {
    const s = this.s, most = SETTLE * smoothstep(...LET_GO, s.idle) * dt; if (!most) return;
    const x = s.spinAcc + coast, off = x - Math.PI * Math.round(x / Math.PI), over = wrap(s.flip);
    if (Math.abs(off) < NEAR_SPIN) { const d = clamp(off, -most, most); s.spinAcc -= d; s.h += d; }
    if (Math.abs(over) < NEAR_FLIP) { const d = clamp(over, -most, most); s.flip -= d; s.flipAcc -= d; }
  }

  sub(dt, flipIn, push) {
    const s = this.s;
    const run = this.ctx.L.run;
    if (run.pipe && !s.air && run.frame(s.x, s.y).s < run.finish) {
      this.pipeStep(dt, run); return;
    }
    if (s.rail) { if (this.park) this.grind.sub(s, dt); else this.slideRail(dt); return; }
    const fx = Math.cos(s.h), fy = Math.sin(s.h), x0 = s.x, y0 = s.y, z0 = s.z;
    if (!s.air) {
      let v = s.vx * fx + s.vy * fy, u = -s.vx * fy + s.vy * fx;   // along the skis, and sideways (+ = to his left)
      const g0 = this.surface(s.x, s.y, s.z) ?? s.z;
      const ga = this.surface(s.x + fx * 0.8, s.y + fy * 0.8, s.z) ?? g0, gb = this.surface(s.x - fx * 0.8, s.y - fy * 0.8, s.z) ?? g0;
      const gl = this.surface(s.x - fy * 0.5, s.y + fx * 0.5, s.z) ?? g0, gr = this.surface(s.x + fy * 0.5, s.y - fx * 0.5, s.z) ?? g0;
      const along = clamp((ga - gb) / 1.6, -1.5, 1.5), side = clamp((gl - gr) / 1.0, -2.6, 2.6), q = 1 + along * along + side * side;
      // On the wall of a berm (berm: 0 to 1), the turn presses him into the snow, so his edges hold
      // however fast he comes; and the wall turns him, as it would a marble: the higher up it (the
      // steeper) the tighter.
      const track = this.ctx.L.bermAt(s.x, s.y), lane = this.ctx.L.run.park ? this.ctx.L.packedAt(s.x, s.y) : track, berm = track * smoothstep(0.08, 0.35, Math.abs(side));
      const N = (G + berm * Math.max(0, side * v * s.w)) / Math.sqrt(q);
      const powder = this.ctx.L.snowDepthAt(s.x, s.y) > 0.3, snow = this.ctx.L.snowAt(s.x, s.y), { ice, loose } = snow, slick = Math.max(ice, loose * (snow.under ?? 0));   // (slick: loose snow lying on ice shears off it as soon as an edge pushes on it)
      s.ice = ice; s.loose = loose; s.side = side; s.N = N / G;
      // The snow under him may be on the move itself (a slide): it's across that that he slips and grips, so it
      // takes him along. (snow/pack.js.) And deep loose snow has to be shoved out of the way, harder the faster he goes.
      const cv = snow.live ? snow.vx * fx + snow.vy * fy : 0, cu = snow.live ? -snow.vx * fy + snow.vy * fx : 0,
        // (Deep powder he planes over, on a course that says how hard that is; but not while he's still down in it from a drop.)
        plane = this.ctx.L.course.powder.drag, bog = plane && powder ? plane * Math.max(0, this.ctx.L.snowDepthAt(s.x, s.y) - 0.4) + 0.035 * (s.sunk ?? 0) : snow.live ? Math.min(0.5, snow.deep) * DEEP : 0;
      v -= cv; u -= cu; s.sliding = snow.live ? Math.hypot(snow.vx, snow.vy) : 0; s.up = snow.live ? snow.up - (plane && powder ? 0 : snow.deep * SINK) : 0; s.bog = bog * v * v;
      // Steering: the skis bend into an arc, tighter slow than fast; tucked, wider; in powder, slower.
      const sp = Math.abs(v), R = R_CARVE * (1 + 0.6 * s.tuck);
      const own = Math.max(PIVOT, Math.min(sp / R, TURN_MAX)) * (powder ? 0.85 : 1), wall = clamp((G * side) / Math.max(7, sp), -2, 2) * WALL_TURN * Math.sign(v || 1);
      const slippery = this.ctx.L.run.track?.slippery;
      const w = s.steer * lerp(1, ICE_STEER, ice) * lerp(own, lerp(Math.min(own, TRACK_STEER), WALL_STEER, berm), lane) + wall * berm + (this.ctx.L.run.park ? lane * TRACK_EASE * (1 - Math.abs(s.steer)) * Math.sin(s.h - this.ctx.L.run.headingAt(this.ctx.L.run.frame(s.x, s.y).s)) : 0);
      if (slippery) this.swing(s, dt, ice, Math.atan2(-u, v), Math.hypot(u, v)); if (!this.on) return;
      s.h -= (s.spun ? 0 : w) * dt; s.w = w;
      // Along the skis: the slope, the air (less tucked), and friction (more in powder, much more
      // ploughing), which only ever slows them, down to a stop.
      const fric = (lerp(MU, ICE_MU, ice) + (powder ? POWDER_MU : 0) + LOOSE_MU * loose + s.plough * PLOUGH * lerp(1, 0.4, ice)) * Math.min(N, 2 * G);
      let a = -G * along / q - lerp(DRAG, DRAG_TUCK, s.tuck) * (this.expert ? 0.39 : lerp(1, TRACK_DRAG, track)) * v * Math.abs(v) - bog * v * Math.abs(v);
      if (push && Math.abs(v) < 3) a += 3.5;   // (a shove with the poles to get going)
      if (s.shove) a += s.shove;
      if (Math.abs(v) < 0.3 && !push && !s.shove && Math.abs(a) <= fric) v = 0;
      else { v += a * dt; v = Math.sign(v) * Math.max(0, Math.abs(v) - fric * dt); }
      v = clamp(v, -VMAX, VMAX);
      // Sideways: a side slope pulls; the edges cancel sideways sliding, by at most grip × weight
      // each second. Beyond that they skid.
      u -= G * side / q * dt;
      const grip = (EDGE * lerp(1, ICE_EDGE, slick) + s.plough * 0.4) * N * dt;
      s.skid = Math.max(0, Math.abs(u) - grip) / dt * 0.02;   // (how hard it's skidding, for the spray)
      u = Math.sign(u) * Math.max(0, Math.abs(u) - grip);
      v += cv; u += cu;
      s.lat = clamp((v * w) / G, -1.3, 1.3);
      s.pitch += (Math.atan(-along) - s.pitch) * Math.min(1, dt * 12);
      // (He leans into his turns; on a berm, square to the wall, or thereabouts.)
      s.bank = berm * Math.atan(side);
      s.roll += (lerp(Math.atan(side) * 0.5 + Math.atan(s.lat) * 0.85, (Math.atan(side) + Math.atan(s.lat)) * 0.5, berm) - s.roll) * Math.min(1, dt * 8);
      s.flip += (0 - s.flip) * Math.min(1, dt * 10);
      s.vx = v * fx - u * fy; s.vy = v * fy + u * fx;
    } else {
      // In the air: carried on; steer spins him, forward and back flip him. His body keeps its
      // own pitch otherwise (the skis dip to follow his path).
      const sp = Math.hypot(s.vx, s.vy), k = 1 - AIR_DRAG * sp * dt;
      s.vx *= k; s.vy *= k;
      // (Tucked up in a grab, he spins a little faster. Off the end of a rail sideways, he brings his
      // skis back round the way he's going, unless he steers: afresh, that is, or on and on. Steering he
      // was only keeping his balance with, as the rail ran out, isn't the start of a spin.)
      if (Math.abs(s.steer) < 0.2) s.balancing = false;
      if (Math.abs(s.steer) > 0.35 && (!s.balancing || s.airT > 0.3)) s.square = false;
      const { steady } = this, easy = this.expert ? smoothstep(0, 0.12, s.airT) : steady || s.windT ? smoothstep(0.05, 0.4, s.airT - (s.windT ?? 0)) : 1;   // (on a packed course, or down a ravine, a spin winds up, so a nudge at the lip isn't one)
      const rate = this.expert ? 1.38 : run.pipe ? (s.grab ? 1.55 : 1.32) : 1;
      const spin = s.square || s.turning || s.through ? 0 : s.steer * SPIN * rate * easy * (s.grab && !run.pipe ? 1.15 : 1) * dt; s.h -= spin; s.spinAcc += spin; s.own = (s.own ?? 0) + Math.abs(spin);
      if (s.square && sp > 1) s.h += this.offLine(Math.atan2(s.vy, s.vx)) * Math.min(1, dt * 14);
      // (There too, left alone, his skis come round to the way he's flying, or square backwards. Off a hop as well, still in his turn.)
      if (!this.expert && !run.pipe && ((steady && (Math.abs(s.steer) < 0.25 || s.turning)) || s.through) && sp > 4) { const off = wrap(s.h - Math.atan2(s.vy, s.vx)), to = (Math.abs(off) > Math.PI / 2 ? wrap(off - Math.PI) : off) * Math.min(1, dt * 3.5); s.h -= to; s.spinAcc += to; }
      // Square up to the line of flight, leaving deliberate spins intact.
      if (run.pipe) {
        s.h += wrap(Math.atan2(s.vy, s.vx) + (s.fakie ? Math.PI : 0) - s.spinAcc - s.h) * dt * 6;
        if (s.vz < 0) this.settle(dt, s.steer * SPIN * rate / STEER_EASE);
      }
      const fl = flipIn * FLIP * rate * dt; s.flip += fl; s.flipAcc += fl;
      s.pitch += (Math.atan2(-s.vz, Math.max(4, sp)) * 0.6 * (run.pipe ? Math.cos(s.h - Math.atan2(s.vy, s.vx)) : 1) - s.pitch) * Math.min(1, dt * 3);
      s.roll += (0 - s.roll) * Math.min(1, dt * 4);
    }
    const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;
    const g = this.surface(nx, ny, s.z);
    if (g === null) { this.crash('wall'); return; }   // (into a wall: the summit's rocks)
    // Rock faces: he doesn't ski up them.
    if (g > s.z - 0.4 && this.ctx.L.rockAt(nx, ny) + this.ctx.L.sheerAt(nx, ny) > 0.5 && this.cliff(nx, ny, g)) return;
    s.x = nx; s.y = ny;
    if (!this.park && this.ctx.L.run.rails.length && this.meetRail(dt)) return;
    if (s.air) {
      s.vz -= AIR_G * dt; s.z += s.vz * dt;
      if (this.park && this.ctx.L.run.rails.length && this.grind.catches(s, z0)) { this.touchRail(); return; }
      if (s.z <= g) this.land(g);
    } else {
      // On the snow it follows the snow, until the snow falls away faster than he would fall
      // (off a crest or the jump's lip): then he flies, keeping the way he was going.
      const fall = s.z + s.vz * dt - 0.5 * AIR_G * dt * dt;
      // (Over the last metre to a cliff's edge he keeps the fall he came to it with, and leaves the snow
      // as soon as it curves away: held to the first of the rock face, he'd be flung down it.)
      const sp = Math.hypot(s.vx, s.vy), ax = nx + (s.vx / (sp || 1)) * 1.2, ay = ny + (s.vy / (sp || 1)) * 1.2;
      const edge = sp > 1.5 && this.ctx.L.rockAt(ax, ay) + this.ctx.L.sheerAt(ax, ay) > 0.3 && (this.surface(ax, ay, s.z) ?? g) < g - 1.3;
      // (Over a smooth crest the snow only ever drops away a little at a time: there it's how fast it
      // bends down under him that throws him.)
      const vg = (g - s.z) / dt, was = s.vg ?? vg; s.bent = s.vg === undefined ? 0 : lerp(s.bent, (vg - s.vg) / dt, Math.min(1, dt * 30)); s.vg = vg;
      if (this.ctx.L.layers && s.bent < -AIR_G * 1.1 && Math.abs(s.side) < 0.4 && sp > 10) { s.z = Math.max(g, s.z + was * dt); s.vz = was; this.takeOff(); }
      else if ((g < fall - 0.04 && g < s.z - 0.02) || (edge && g < fall)) { s.z = fall; s.vz -= AIR_G * dt; this.takeOff(); }
      else { if (!edge) s.vz = (s.vz * 0.5 + ((g - s.z) / dt) * 0.5); s.z = g; }
      // (Or he comes down short of a great pile of snow, and goes tearing into it.)
      if (!s.blown && sp > 12) { const k = this.ctx.L.ravine?.face?.piled?.(this.ctx.L.run.frame(s.x, s.y)) ?? 0; if (k > 0.5) { this.explode(Math.min(1, sp / 22), g); this.onPile?.(); } }
      if (this.park && this.ctx.L.run.rails.length && this.grind.blocks(s, x0, y0)) this.crash('rail');
    }
  }

  // His tails coming round on ice. off: how far his skis point to the left of the way he's going.
  // (slip: how far gone he is, 0 to 1, for his arms and what's told him.)
  swing(s, dt, ice, off, sp) {
    const slick = smoothstep(0.25, 0.7, ice); s.yaw ??= 0;
    if (s.spun) {
      s.yaw += (s.spun.way * TWIRL - s.yaw) * Math.min(1, dt * 6); s.spun.turned += Math.abs(s.yaw) * dt; s.h += s.yaw * dt; s.slip = 1;
      if (slick < 0.3 && sp > 17 && Math.abs(Math.sin(off)) > 0.85) { s.spun = null; s.yaw = 0; this.crash('edge'); return; }
      if (sp < 3 || (s.spun.turned > 3.6 && Math.abs(off) < 0.35)) { s.spun = null; s.yaw = 0; s.steer = 0; }
      return;
    }
    s.yaw += SWING * slick * Math.sin(off) * Math.min(1, sp / 15) * dt; s.yaw *= Math.exp(-lerp(12, HOLD, slick) * dt); s.h += s.yaw * dt;
    s.slip = slick * Math.min(1, Math.abs(off) / LOST) * Math.min(1, sp / 8);
    if (slick > 0.5 && sp > 7 && Math.abs(off) > LOST && Math.abs(off) < 2.4) { s.spun = { way: Math.sign(off), turned: Math.abs(off) }; this.onSpin?.(); }
  }

  // How far his skis are from lying along dir, forwards or backwards (whichever's nearer), as a turn.
  offLine(dir) { const d = wrap(dir - this.s.h); return Math.abs(d) > Math.PI / 2 ? wrap(d + Math.PI) : d; }

  // At a rock face at (x, y), which stands at g there: true if it stops him going there. Square on and
  // fast, he crashes into it; otherwise it turns him aside, scraping along it. (Going down one, off a
  // drop, it's nothing to him.)
  cliff(x, y, g) {
    const s = this.s, L = this.ctx.L, e = 0.6;
    const gx = (L.terrainHeight(x + e, y) - L.terrainHeight(x - e, y)) / (2 * e), gy = (L.terrainHeight(x, y + e) - L.terrainHeight(x, y - e)) / (2 * e), gl = Math.hypot(gx, gy);
    if (gl < 1) return false;
    const nx = -gx / gl, ny = -gy / gl, into = -(s.vx * nx + s.vy * ny);   // (n: straight out from the face)
    if (into <= 0 || (s.air && s.z > g)) return false;
    if (into > WALL) { this.hit = { nx, ny, into }; this.crash('cliff'); return true; }
    s.vx = (s.vx + nx * into * 1.3) * 0.97; s.vy = (s.vy + ny * into * 1.3) * 0.97;
    if (s.air) s.vz = Math.min(s.vz, 0);
    if (into > 1.5) {
      const { player, puffs, sound } = this.ctx;
      puffs.burst(x, -y, s.z + 0.3, 8, 0.3 + into * 0.06); sound?.scrape(into / WALL);
      player.camShake = Math.max(player.camShake ?? 0, into / WALL * 0.6);
    }
    return true;
  }

  // ---------- rails ----------
  // Is there a rail to catch here? In the air, coming down onto one; on the snow, skiing on at its
  // end. True if he's on it, or has crashed into the side of it.
  meetRail(dt) {
    const s = this.s, sp = Math.hypot(s.vx, s.vy), now = this.railT = (this.railT ?? 0) + dt;
    for (const r of this.ctx.L.run.rails) {
      const ox = s.x - r.x, oy = s.y - r.y, u = ox * r.dx + oy * r.dy;
      if (u < -3 || u > r.len + 0.5) continue;
      const w = -ox * r.dy + oy * r.dx, a = Math.abs(w);   // (how far off its line, + to its left)
      if (a > RAIL_PULL) continue;
      if (r === this.lastRail && now - this.leftRail < 0.3) continue;
      const top = r.z + r.slope * u, over = s.z - top, along = s.vx * r.dx + s.vy * r.dy, off = -s.vx * r.dy + s.vy * r.dx;
      const toward = Math.abs(along) > 2.5 && Math.abs(off) < Math.abs(along) * 0.7, on = u > -0.3 && u < r.len - 0.3;
      if (s.air) {
        const sinking = s.vz - r.slope * along;   // (toward it, or away)
        if (!toward) { if (on && a < 0.25 && over < -0.1 && over > -0.8 && sp > 5) { this.crash('rail'); return true; } continue; }   // (feet first into the side of it)
        if (sinking > 1) continue;
        // (Drawn in over it a little as he comes down, so it needn't be hit to the centimetre.)
        if (over > 0 && over < 1.6 && u > -2) { const pull = -Math.sign(w) * Math.min(a, 3.2 * dt); s.x -= r.dy * pull; s.y += r.dx * pull; const k = Math.min(1, dt * 5) * off; s.vx += r.dy * k; s.vy -= r.dx * k; }
        if (on && a < RAIL_CATCH && over < 0.04 && over > -0.4 && Math.abs(wrap(s.flip)) < 0.8) { this.ontoRail(r, u, w, along, off, -sinking); return true; }
      } else if (on && a < RAIL_CATCH && toward) {
        // On the snow: up onto it where it lies low, if his skis point along it.
        if (over > -0.45 && Math.abs(this.offLine(r.dir)) < 0.6) { this.ontoRail(r, u, w, along, off, 0); return true; }
      }
      // Into the side of it, too high to ski over.
      if (!s.air && on && a < 0.3 && over < (toward ? -0.45 : -0.22) && over > -1.9) {
        if (sp > 5) { this.crash('rail'); return true; }
        const out = Math.sign(w || 1) * (0.32 - a); s.x -= r.dy * out; s.y += r.dx * out; s.vx += off * r.dy; s.vy -= off * r.dx;
      }
    }
    return false;
  }

  // On, turned however he came to it. bal: how far
  // he's tipped (-1 .. 1, + to his left as he goes), going over at either end.
  ontoRail(r, u, w, along, off, impact) {
    const s = this.s, way = Math.sign(along), { player, sound } = this.ctx;
    const go = way > 0 ? r.dir : r.dir + Math.PI;
    if (s.air) this.noteAir();
    s.grab = null;
    s.rail = { r, u, v: along, way, go, rel: wrap(s.h - go), turn: 0, turned: 0, across: 0, bal: way * (w / RAIL_CATCH) * 0.25, balV: way * off * 0.12, from: u, dz: s.z - (r.z + r.slope * u), t: 0 };
    s.air = false; s.flip = wrap(s.flip); s.skid = 0; s.bank = 0; s.square = false;
    player.rig.land(Math.min(8, impact)); player.camShake = Math.max(player.camShake ?? 0, Math.min(0.5, impact / 14));
    sound?.railOn(r.kind, Math.min(1, 0.3 + impact / 10));
  }

  slideRail(dt) {
    const s = this.s, m = s.rail, r = m.r;
    m.t += dt;
    const q = 1 + r.slope * r.slope, N = G / Math.sqrt(q);
    m.v += (-G * r.slope / q - DRAG * m.v * Math.abs(m.v)) * dt;
    m.v -= Math.sign(m.v) * Math.min(Math.abs(m.v), lerp(RAIL_MU, RAIL_MU_ACROSS, Math.abs(Math.sin(m.rel))) * N * dt);
    m.u += m.v * dt;
    balance(s, m, dt, false, m.t * 5.1 + r.at);
    m.dz *= Math.exp(-dt * 14);
    s.h = wrap(m.go + m.rel);
    s.x = r.x + r.dx * m.u; s.y = r.y + r.dy * m.u; s.z = r.z + r.slope * m.u + m.dz;
    s.vx = r.dx * m.v; s.vy = r.dy * m.v; s.vz = r.slope * m.v;
    s.roll += (-m.bal * 0.45 * Math.cos(m.rel) - s.roll) * Math.min(1, dt * 10); s.pitch += (-Math.atan(r.slope) * Math.cos(m.rel) - s.pitch) * Math.min(1, dt * 12);
    s.flip += -s.flip * Math.min(1, dt * 10); s.lat = 0; s.skid = 0;
    if (m.u > r.len || m.u < -0.3) this.offRail('end');
    else if (Math.abs(m.bal) > 1 || Math.abs(m.v) < 0.8 || Math.sign(m.v) !== m.way) this.offRail('fell');
  }

  // Off it: at its end, hopping, or over the side.
  offRail(why) {
    const s = this.s, m = s.rail, r = m.r;
    s.rail = null; this.lastRail = r; this.leftRail = this.railT = (this.railT ?? 0);
    s.line.push({ rail: r.kind, len: Math.abs(m.u - m.from), across: m.across > m.t * 0.4, turned: m.turned, fell: why === 'fell' });
    if (why === 'fell') {
      const side = Math.sign(m.bal || 1) * m.way, k = 0.45;
      s.x -= r.dy * side * k; s.y += r.dx * side * k; s.vx -= r.dy * side * 1.6; s.vy += r.dx * side * 1.6;
    }
    s.z += 0.03; this.takeOff(); s.railed = true; s.through = 0; s.square = why !== 'fell' || Math.abs(Math.sin(m.rel)) < 0.6; s.balancing = why !== 'hop';
  }

  // What he did in the air, added to the line of tricks he's stringing together (air, rail, air…).
  noteAir() { const s = this.s; s.grab = null; s.line.push({ t: s.airT, spin: s.spinAcc, flips: s.flipAcc }); }

  // Down on a park's rail: the end of a jump too.
  touchRail() {
    const s = this.s, t = s.takeoff;
    this.lastAir = { t: s.airT, dist: t ? Math.hypot(s.x - t.x, s.y - t.y) : 0, spin: s.spinAcc, flips: s.flipAcc, into: 0, hop: s.quick, rail: true, at: Date.now() };
    this.noteAir(); this.lastAir.line = s.line; s.line = [];
    this.ctx.player.rig.land(2);
    this.onLand?.(this.lastAir);
  }

  // Touchdown. What hurts is the speed into the slope, not the speed down: onto a downhill that
  // matches the fall it's soft. Skis across the way he's going, or upside down, and he's over.
  land(g) {
    const s = this.s, { player, puffs, sound } = this.ctx;
    const sl = this.slopeAt(s.x, s.y, g), gz = sl.x * s.vx + sl.y * s.vy, n = Math.sqrt(1 + sl.x * sl.x + sl.y * sl.y);
    const pipe = this.ctx.L.run.pipe;
    const offset = pipe && Math.abs(this.ctx.L.run.frame(s.x, s.y).w);
    const onWall = pipe && offset > pipe.floor && offset < pipe.lip && n > 1.3;
    // Only steep transitions soften the impact and allow another three degrees.
    const tolerance = onWall ? 0.05 : 0;
    const into = (s.vz - gz) / n * (onWall ? 0.96 : 1);   // (negative: into the slope)
    const sp = Math.hypot(s.vx, s.vy), dir = Math.atan2(s.vy, s.vx), d = Math.abs(wrap(s.h - dir)), across = Math.min(d, Math.PI - d);
    const flipOff = Math.abs(wrap(s.flip));
    const t = s.takeoff, flown = t ? Math.hypot(s.x - t.x, s.y - t.y) : 0;
    this.lastAir = { t: s.airT, dist: flown, spin: s.spinAcc, flips: s.flipAcc, into, hop: s.quick, at: Date.now() };
    s.z = g;
    const packed = !!this.ctx.L.layers, hardest = this.expert ? 23 : packed ? CRASH_PACKED : CRASH_INTO + 2.5 * clamp((this.ctx.L.snowDepthAt(s.x, s.y) - 0.4) / 0.5, 0, 1) + (this.ctx.L.ravine ? SOFTER * clamp((this.ctx.L.snowDepthAt(s.x, s.y) - CUSHION) / 0.5, 0, 1) : 0) + (this.ctx.L.flowAt ? 7 * clamp(this.ctx.L.flowAt(s.x, s.y).up / 0.8, 0, 1) : 0);   // (deep powder's softer)
    const flipLimit = this.expert ? 0.56 : 0.8 + tolerance;
    // (Off a rail he may come down any way round he was on it. The Hoos are let off more: race.js.)
    const own = s.own ?? Math.abs(s.spinAcc), letOff = this.easygoing ? (s.quick && s.airT < 1) || (this.steady && (s.airT < 0.6 || Math.abs(s.spinAcc) < 1.2))
      : s.airT < BUMP || (own < HARDLY && s.airT < SKID) || (s.railed && own < 1.2);
    const crooked = this.expert ? across > 0.4 : across > (s.quick && !this.easygoing && !pipe ? CROOKED_HOP : CROOKED) + tolerance && !letOff;
    // (On bare rock, under a cliff (face.js), there's no coming down at all, but off the least little hop.)
    const F = this.ctx.L.ravine?.face, rocky = F && into < -STONY && this.ctx.L.rockAt(s.x, s.y) > 0.5 && F.rubbly(this.ctx.L.run.frame(s.x, s.y)) > 0.5;
    { const k = F?.piled && into < -4 ? (F.piled(this.ctx.L.run.frame(s.x, s.y)) > 0.2) * clamp((-into - 4) / 9, 0, 1) : 0; if (k > 0.2) { this.lastAir.pile = k; this.explode(k, g); } }   // (on his feet or not)
    if (rocky) { this.lastAir.crash = 'scree'; this.crash('scree', s.vz); return; }
    if (into < -hardest || (sp > 4 && crooked) || flipOff > flipLimit) {
      this.lastAir.crash = into < -hardest ? 'hard' : flipOff > flipLimit ? 'flip' : 'across';
      this.crash(into < -hardest ? 'hard' : 'land', s.vz);
      return;
    }
    player.rig.land(-into); player.camShake = Math.max(player.camShake ?? 0, Math.min(1, -into / 14));
    { const df = Math.max(1, this.ctx.L.snowDepthAt(s.x, s.y) / 0.4);   // (deep powder: an explosion of it)
      if (into < -3) puffs.burst(s.x, -s.y, g + 0.1 + (df - 1) * 0.15, Math.round((10 + -into * 4) * df), (0.6 + -into / 12) * Math.sqrt(df)); }
    // Into deep powder off a drop: in up to his middle, and up and out of it again as he skis on.
    if (this.ctx.L.ravine && into < -4) {
      const d = this.ctx.L.snowDepthAt(s.x, s.y);
      s.plopK = clamp((-into - 4) / 9, 0, 1) * clamp((d - 0.6) / 0.6, 0, 1); s.sunk = Math.min(PLOP, d - 0.3) * s.plopK; s.plop = 0.16;
      if (s.plopK > 0.25) { sound?.whumph(s.plopK); for (let i = 0, n = Math.round(130 * s.plopK); i < n; i++) { const a = Math.random() * 6.283, o = 1.5 + Math.random() * 4.5 * s.plopK; puffs.spawn(s.x + Math.cos(a) * 0.4, g + 0.2, -s.y - Math.sin(a) * 0.4, s.vx * 0.8 + Math.cos(a) * o, 2 + Math.random() * 5 * s.plopK, -s.vy * 0.8 - Math.sin(a) * o, 1.2 + Math.random() * 1.6, 0.18 + Math.random() * 0.34, 0.5, 1.6, 2.4); } }
    }
    if (across > CROOKED && (s.railed || this.easygoing)) s.h = wrap(d > Math.PI / 2 ? dir + Math.PI : dir);   // (off a rail, come down across: the snow turns him straight. Otherwise he comes down as he is, and skids)
    const keep = 1 - Math.min(0.3, -into * 0.015);
    if (this.ctx.L.run.pipe) {
      // Keep the component of impact velocity tangent to the landing wall.
      s.fakie = d > Math.PI / 2;
      const run = this.ctx.L.run, h = run.headingAt(run.frame(s.x, s.y).s);
      const crossSlope = sl.y * Math.cos(h) - sl.x * Math.sin(h);
      const crossSpeed = s.vy * Math.cos(h) - s.vx * Math.sin(h);
      s.lateral = keep * (crossSpeed * Math.hypot(1, crossSlope) + into * crossSlope);
    }
    s.vx *= keep; s.vy *= keep; s.vz = gz * keep; s.air = false;
    s.flip = wrap(s.flip); s.square = false;
    this.noteAir(); this.lastAir.line = s.line; s.line = [];
    this.onLand?.(this.lastAir);
  }

  // Into a great pile of snow (a drift with `pile`: face.js), and up it goes: a column of it straight up, and a skirt of it out all round and on ahead of him. k: 0 to 1.
  explode(k, g) {
    const s = this.s, { puffs, sound, player } = this.ctx; s.blown = true;   // (once is enough)
    const n = Math.round(Math.min(700, (puffs.max ?? 0) * 0.14) * k);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, tall = i % 3 === 0, o = (tall ? 2.5 : 9) * Math.sqrt(Math.random()) * k, on = 0.25 + Math.random() * 0.7, r = Math.random() * 1.6;
      puffs.spawn(s.x + Math.cos(a) * r, g + 0.3, -s.y - Math.sin(a) * r, s.vx * on + Math.cos(a) * o, (tall ? 7 + Math.random() * 9 : 2 + Math.random() * 6) * k, -s.vy * on - Math.sin(a) * o, 1.6 + Math.random() * 2.2, 0.25 + Math.random() * 0.6, 0.6, 3.2, 1.3);
    }
    sound?.whumph(1.6 * k); sound?.crump?.(k); player.camShake = Math.max(player.camShake ?? 0, k);
  }

  // Into a tree (or a marker pole): at any speed worth the name, he's stopped dead and over.
  hitTrees() {
    const s = this.s;
    if (s.rail) return;
    for (const t of this.ctx.L.obstaclesNear(s.x, s.y)) {
      const dx = s.x - t.x, dy = s.y - t.y, d = Math.hypot(dx, dy);
      if (d > t.r + 0.25 || s.z > t.z + t.h) continue;
      if (t.rock && d > t.r * Math.sqrt(1 - Math.max(0, (s.z - t.z) / t.h) ** 2) + 0.15) continue;   // (a boulder's narrower toward its top)
      const sp = Math.hypot(s.vx, s.vy);
      if (sp > 5) { this.hit = t; this.crash(t.rock ? 'rock' : 'tree'); return; }
      // (Slowly: just stopped against it.)
      const nx = dx / (d || 1), ny = dy / (d || 1), vin = s.vx * nx + s.vy * ny;
      if (vin < 0) { s.vx -= vin * nx; s.vy -= vin * ny; }
      s.x = t.x + nx * (t.r + 0.25); s.y = t.y + ny * (t.r + 0.25);
    }
  }

  crash(why, vz = 0) {
    const s = this.s, { player } = this.ctx;
    this.crashed = { why, ice: why === 'rock' && this.hit?.ice, sp: Math.hypot(s.vx, s.vy), x: s.x, y: s.y, at: Date.now(), air: this.lastAir && Date.now() - this.lastAir.at < 200 ? this.lastAir : null };
    if (why === 'tree' || why === 'rock') {
      // Glancing off to the side he hit it on, out from under its branches: straight back, he'd
      // only slide down into the tree well and lie hidden there.
      const t = this.hit, sp = Math.hypot(s.vx, s.vy) || 1, fx = s.vx / sp, fy = s.vy / sp;
      const side = ((s.x - t.x) * -fy + (s.y - t.y) * fx) >= 0 ? 1 : -1, lx = -fy * side, ly = fx * side;
      const out = (t.canopy ?? t.r) + 0.9;
      s.x = t.x + lx * out - fx * 0.6; s.y = t.y + ly * out - fy * 0.6;
      s.z = this.surface(s.x, s.y, s.z + 2) ?? s.z;
      player.hv.x = lx * 3 - s.vx * 0.12; player.hv.y = ly * 3 - s.vy * 0.12;
    }
    // (Into a cliff: thrown back off it, still going whatever way he was going along it. Into the side of
    // a rail: it takes most of his speed, and he goes over it.)
    else if (DEAD.has(why)) { const { nx, ny, into } = this.hit; player.hv.x = (s.vx + nx * into) * 0.5 + nx * 3; player.hv.y = (s.vy + ny * into) * 0.5 + ny * 3; }
    else if (why === 'rail') { player.hv.x = s.vx * 0.5; player.hv.y = s.vy * 0.5; }
    else { player.hv.x = s.vx; player.hv.y = s.vy; }
    player.pos = { x: s.x, y: s.y, z: s.z };
    player.onGround = !s.air || (why !== 'tree' && why !== 'rock');
    player.vz = s.vz;
    // (In the air he keeps the fall or the climb he has; on the snow he follows it. Stopped by something, he only comes down.)
    const stopped = why === 'tree' || why === 'rock' || why === 'rail' || DEAD.has(why), up = s.air ? (stopped ? Math.min(0, s.vz) : s.vz) : null;
    if (why === 'hard') { player.vzLanding = vz; player.stumble('fall', up); player.vzLanding = 0; }
    else player.stumble('trip', up);
    this.onCrash?.(this.crashed);
  }

  // Thrown off: skis and poles go flying, each its own way, and come down in the snow (a ski
  // stuck upright, as often as not).
  thrown() {
    const s = this.s;
    this.on = false; s.rail = s.grab = null; this.ctx.sound?.grind(0);
    const base = new THREE.Vector3(s.vx, s.vz, -s.vy).multiplyScalar(['tree', 'rock'].includes(this.crashed?.why) || DEAD.has(this.crashed?.why) ? 0.15 : 0.65);
    for (const m of [...this.skis, ...this.poles]) {
      const pole = this.poles.includes(m), r = () => Math.random() - 0.5;
      const v = base.clone().add(new THREE.Vector3(r() * 5, 2.5 + Math.random() * 4, r() * 5));
      const w = new THREE.Vector3(r(), r(), r()).normalize().multiplyScalar(6 + Math.random() * 10);
      this.loose.push({ mesh: m, p: m.position.clone(), q: m.quaternion.clone(), v, w, pole, rest: false, t: 0 });
    }
  }
  // The gear flying and settling.
  updateLoose(dt) {
    const { puffs, trail } = this.ctx, q = this.tmpQ;
    for (const it of this.loose) {
      if (it.rest) continue;
      it.t += dt;
      it.v.y -= AIR_G * dt; it.p.addScaledVector(it.v, dt);
      const wl = it.w.length(); if (wl > 1e-3) { q.setFromAxisAngle(this.tmpV.copy(it.w).divideScalar(wl), wl * dt); it.q.premultiply(q); }
      const g = this.surface(it.p.x, -it.p.z, it.p.y + 1) ?? it.p.y;
      if (it.p.y <= g + 0.02) {
        const sp = it.v.length();
        // Its long axis: a ski's tip (+z), a pole's tip (-y).
        const axis = this.tmpV.set(0, it.pole ? -1 : 0, it.pole ? 0 : 1).applyQuaternion(it.q);
        const spear = sp > 4 && axis.dot(it.v) / sp > 0.6 && axis.y < -0.45;
        if (spear || (this.showy && it.t > 0.3 && sp < 4) || (it.t > 0.3 && sp > 6 && Math.random() < 0.25 && !it.pole)) {
          // Speared into the snow, standing up out of it.
          const up = new THREE.Vector3(0, 1, 0), along = axis.clone(); if (!spear) along.set(it.v.x * 0.2, -1, it.v.z * 0.2).normalize();
          it.q.setFromUnitVectors(it.pole ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 0, 1), along);
          it.p.y = g + (this.showy ? (it.pole ? 0.9 : 0.3) : it.pole ? 0.55 : -0.45); void up;   // (showy: well up out of it, to be found by. search.js)
          it.rest = true;
        } else {
          it.p.y = g + 0.02;
          it.v.y = Math.abs(it.v.y) * 0.25; it.v.x *= 0.55; it.v.z *= 0.55; it.w.multiplyScalar(0.5);
          if (it.v.length() < 1.2) {
            // Lying flat on the snow, the way it was pointing.
            const fwd = this.tmpV.set(0, 0, 1).applyQuaternion(it.q); const yaw = Math.atan2(fwd.x, fwd.z);
            it.q.setFromEuler(this.tmpE.set(0, it.pole ? 0 : yaw, it.pole ? Math.PI / 2 : 0, 'YXZ'));
            if (it.pole) it.q.premultiply(q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
            it.p.y = g + (it.pole ? 0.02 : 0);
            it.rest = true;
          }
        }
        if (sp > 2.5) {
          puffs.burst(it.p.x, it.p.z, g + 0.05, Math.round(Math.min(18, sp * 2)), 0.4 + sp / 20);
          trail?.stamp(it.p.x, it.p.z, Math.atan2(-it.v.z, it.v.x), it.pole ? 0.2 : 0.5, 0.18, 0.5, 0.4, { boot: true });
        }
      }
      it.mesh.position.copy(it.p); it.mesh.quaternion.copy(it.q);
    }
  }

  // Tracks, spray and powder.
  effects(dt) {
    const s = this.s, { L, trail, puffs } = this.ctx;
    const sp = Math.hypot(s.vx, s.vy);
    if (!this.park) this.ctx.sound?.grind(s.rail ? Math.min(1, sp / 18) : 0, s.rail?.r.kind);
    if (s.rail) {
      // Along a rail: snow (and, off a log, bits of bark) scraped from under his skis.
      this.trk = null;
      if (Math.random() < dt * (30 + 40 * Math.abs(Math.sin(s.rail.rel)))) puffs.spawn(s.x, s.z + 0.05, -s.y, s.vx * 0.4 + (Math.random() - 0.5) * 2, 0.6 + Math.random() * 1.6, -s.vy * 0.4 + (Math.random() - 0.5) * 2, 0.5 + Math.random() * 0.5, 0.04 + Math.random() * 0.05, 0.85, 7, 0.6);
      return;
    }
    // Two grooves, one under each ski (wider and deeper skidding, scraped into a fan ploughing).
    if (!s.air && !s.rail && trail) {
      const t = this.trk;
      const feet = this.skiSpots();
      if (t && Math.hypot(s.x - t.x, s.y - t.y) < 3) {
        if (Math.hypot(s.x - t.x, s.y - t.y) > 0.3) {
          const d = L.snowDepthAt(s.x, s.y), sk = Math.min(1, s.skid), soft = 1 - 0.8 * (s.ice ?? 0);
          if (d > 0.05) for (let i = 0; i < 2; i++) {
            const a = t.feet[i], b = feet[i];
            trail.furrow(a.x, -a.y, b.x, -b.y, 0.13 + 0.25 * sk + 0.12 * s.plough, (0.32 + 0.25 * sk) * soft, L.pack ? 0 : (0.28 + 0.4 * sk) * soft);   // (what's shoved aside is real: snow/pack.js)
          }
          L.layers?.ridden(s.x, s.y, sk);
          this.trk = { x: s.x, y: s.y, feet };
        }
      } else this.trk = { x: s.x, y: s.y, feet };
    } else if (s.air) this.trk = null;
    if (s.rail) {
      // On a rail: a glint of ice scraped off it.
      this.trk = null;
      if (Math.random() < 0.6) puffs.spawn(s.x, s.z + 0.05, -s.y, -s.vx * 0.1 + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 1.5, s.vy * 0.1 + (Math.random() - 0.5) * 2, 0.35, 0.03 + Math.random() * 0.03, 0.9, 8, 0.5);
      return;
    }
    if (s.air || sp < 2) return;
    // Spray: thrown out from the outside ski's tail as he carves, a wall of it skidding;
    // ploughing, from both tips; and a plume of powder kicked up behind him in the deep stuff.
    const fx = Math.cos(s.h), fy = Math.sin(s.h), lx = -fy, ly = fx;
    const depth = L.snowDepthAt(s.x, s.y), powder = depth > 0.3;
    const load = (Math.abs(s.lat) + s.skid * 1.5 + s.plough * 0.6) * (1 - 0.75 * (s.ice ?? 0)) + 1.2 * (s.loose ?? 0) + 4 * (s.sunk ?? 0);   // (little comes off ice; loose snow flies)
    const deep = Math.max(1, depth / 0.4), top = s.z + Math.max(0, depth - 0.4) * 0.45;   // (the snow's top, over his sunk skis)
    this.onShove?.(dt, load);
    const nSpray = Math.min(16, Math.round((load * (2 + sp / 6) + (powder ? (sp / 10) * deep : 0)) * (1 + Math.random())));
    const out = -Math.sign(s.lat || 1);   // (to his left +1: the outside of a right turn)
    for (let i = 0; i < nSpray; i++) {
      const fine = Math.random() < 0.55, tail = Math.random() < 0.75;
      if (L.pack && !fine) continue;   // (the lumps are real snow there: snow/pack.js. This is only the dust.)
      const ox = s.x - fx * (tail ? 0.6 : -0.6) + lx * out * GAP, oy = s.y - fy * (tail ? 0.6 : -0.6) + ly * out * GAP;
      const kick = (1.5 + load * 3) * (0.5 + Math.random()), back = sp * (0.15 + 0.2 * Math.random());
      const vx = -fx * back + lx * out * kick + (Math.random() - 0.5) * 1.2, vy = -fy * back + ly * out * kick + (Math.random() - 0.5) * 1.2;
      puffs.spawn(ox, top + 0.08, -oy, vx, 1.2 + Math.random() * (1.5 + load * 2.5), -vy,
        fine ? 1.4 + Math.random() * 1.6 : 0.6 + Math.random() * 0.5, fine ? 0.12 + Math.random() * 0.14 : 0.05 + Math.random() * 0.05,
        fine ? 0.38 : 0.9, fine ? 0.8 : 7, fine ? 2.2 : 0.6);
    }
  }

  // Where each ski is on the snow: [right, left] (the gait's sides -1, +1), ploughing tips in.
  skiSpots() {
    const s = this.s, h = s.h, fx = Math.cos(h), fy = Math.sin(h), lx = -fy, ly = fx;
    return [-1, 1].map((side) => ({ x: s.x + lx * side * (GAP + 0.1 * s.plough), y: s.y + ly * side * (GAP + 0.1 * s.plough), yaw: h - side * 0.32 * s.plough }));
  }

  // Skis, Chuck and his poles, posed for this frame; then the camera.
  pose(dt) {
    const s = this.s, { player } = this.ctx, m = player.model, E = this.tmpE, Z = player.rig.size;
    for (const o of [...this.skis, ...this.poles]) o.scale.setScalar(Z);   // (as long as they are tall)
    const sp = Math.hypot(s.vx, s.vy);
    const spots = this.skiSpots(), feet = [];
    // His body: over the skis, tipped down the slope (a skier stands square to the hill) and into
    // his turns; in the air, spinning and flipping.
    // (Along a rail or a log: its own line. grinding: on a park's, rails.js.)
    const grinding = this.park && !!s.rail, rl = this.park ? null : s.rail, rail = rl?.r, up = (p) => s.z + rail.slope * ((p.x - s.x) * rail.dx + (p.y - s.y) * rail.dy);
    // (Up over what's heaped there, live: snow/pack.js.)
    s.heap = (s.heap ?? 0) + ((s.air || s.rail ? 0 : clamp(s.up ?? 0, -0.12, 0.4)) - (s.heap ?? 0)) * Math.min(1, dt * 14);
    s.deepK = (s.deepK ?? 0) + ((s.air || s.rail ? 0 : s.sunk ?? 0) - (s.deepK ?? 0)) * Math.min(1, dt * 22);
    const zs = spots.map((p) => (s.air || grinding ? s.z : rail ? up(p) : (this.surface(p.x, p.y, s.z) ?? s.z)));
    const z0 = (s.air || s.rail ? s.z : Math.min(...zs)) + s.heap - s.deepK;
    // (Upright on the snow; in the air, tipped with his flight and flipping. The tip eases in and out
    // at takeoff and landing; a flip's leftover settles as he rides away.)
    this.airK = (this.airK ?? 0) + ((s.air ? 1 : 0) - (this.airK ?? 0)) * Math.min(1, dt * 8);
    const bodyPitch = s.flip + s.pitch * 0.5 * this.airK + (s.rail ? s.rail.bal * 0.45 * Math.sin(s.rail.rel) : 0);   // (going over sideways on a rail, he tips forward or back)
    m.rotation.order = 'YXZ';
    m.position.copy(V(s.x, s.y, z0 + 0.03));
    // Bank off axis during combined spins and flips, unwinding on a full turn.
    const cork = s.air
      ? 0.85 * Math.sin(s.spinAcc) * Math.sin(s.flipAcc * 0.5) : 0;
    m.rotation.set(bodyPitch, s.h + Math.PI / 2, s.air ? s.roll + cork : s.roll * 0.8);
    // (Turning about his middle, as a body in the air does, not about his boots: the model's origin
    // is at his feet, so it's swung round the point PIVOT above them. On the snow, as it was.)
    if (Math.abs(bodyPitch) > 1e-4 || (s.air && Math.abs(s.roll) > 1e-4)) {
      const k = Math.min(1, Math.max(this.airK, Math.abs(s.flip))), up = this.tmpV.set(0, 0.9 * k * Z, 0);
      m.position.add(up).sub(up.clone().applyEuler(m.rotation));
    }
    m.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const ski = this.skis[i], side = i === 0 ? -1 : 1, p = spots[i];
      if (s.air) {
        // Bound to his boots: they go where his body goes.
        ski.position.set(side * GAP, -0.03, 0).applyMatrix4(m.matrixWorld); ski.quaternion.copy(m.quaternion);
        feet.push(this.footFrom(ski, 0));
      } else if (grinding) {
        // On the rail: along it, or flat across it.
        const { r, u } = s.rail, a = Math.atan(r.slope(u)), rel = p.yaw - r.heading, along = (p.x - s.x) * r.hx + (p.y - s.y) * r.hy;
        ski.position.copy(V(p.x, p.y, s.z + 0.02 + along * Math.tan(a)));
        ski.quaternion.setFromEuler(E.set(-a * Math.cos(rel), p.yaw + Math.PI / 2, -a * Math.sin(rel), 'YXZ'));
        feet.push(this.footFrom(ski, -a * Math.cos(rel) - bodyPitch));
      } else {
        // On the snow, each on its own bit of it, edged a little into the turn.
        const at = (d) => { const x = p.x + Math.cos(p.yaw) * d, y = p.y + Math.sin(p.yaw) * d; return rail ? up({ x, y }) : this.surface(x, y, zs[i]) ?? zs[i]; };
        const z = zs[i], ahead = at(0.6), behind = at(-0.6);
        const pitch = Math.atan2(behind - ahead, 1.2);
        ski.position.copy(V(p.x, p.y, z + s.heap - s.deepK)); if (rail) ski.updateMatrixWorld();
        ski.quaternion.setFromEuler(E.set(pitch, p.yaw + Math.PI / 2, (s.bank ?? 0) + (s.roll - (s.bank ?? 0)) * 0.35, 'YXZ'));
        feet.push(this.footFrom(ski, pitch - bodyPitch));
      }
    }
    // (Where his feet are, for the camera and the snow.)
    player.pos = { x: s.x, y: s.y, z: z0 };
    player.heading = s.h; player.hv.x = s.vx; player.hv.y = s.vy; player.vz = s.vz; player.onGround = !s.air;
    const run = this.ctx.L.run;
    const dir = run.pipe ? run.headingAt(run.frame(s.x, s.y).s) : sp > 2 ? Math.atan2(s.vy, s.vx) : s.h;
    player.yaw += wrap(dir - player.yaw) * Math.min(1, dt * 2.5);
    const accF = -G * s.pitch * 0.2;
    // Poling: where in the stroke he is, for his arms and back (0 to 1: hands up in front, to right back behind).
    const st = !s.air && !s.rail ? s.pole : null, ease = (a, b, x) => smoothstep(a, b, x);
    this.poleK = (this.poleK ?? 0) + ((st ? 1 : 0) - (this.poleK ?? 0)) * Math.min(1, dt * (st ? 30 : 9));
    if (st) this.sweep = st.t < REACH ? (this.sweep ?? 0.5) * (1 - ease(0, REACH, st.t)) : st.t < PUSH ? ease(REACH, PUSH, st.t) : 1 - 0.75 * ease(PUSH, STROKE, st.t);
    const planted = st && st.t >= REACH && st.t < PUSH + 0.05;
    player.rig.animate(dt, {
      pole: this.poleK > 0.01 ? { k: this.poleK, sweep: this.sweep } : null,
      moving: false, run: false, onGround: !s.air && !grinding, slide: 0, speed: sp, vx: s.vx, vy: s.vy, vz: s.vz, heading: s.h, pos: player.pos, rootZ: m.position.y, depth: 0,
      look: s.fakie && !s.air ? 1.25 : s.steer * 0.45, accF,   // (backwards: over his shoulder)
      accL: -s.lat * G * 0.5, crouch: s.air ? 0.35 : grinding ? 0.6 : rail ? 0.75 : 0.4 + 0.7 * s.tuck + 0.15 * Math.abs(s.lat), tuck: s.tuck, lean: s.lean, quirks: sp < 1,
      ground: player.footGround, mood: {}, belly: 0, grip: 0, onIce: false, throwT: -1, skiFeet: feet, bodyPitch,
      cheer: this.cheerK = (this.cheerK ?? 0) + ((s.air || s.rail ? 0 : this.cheer ?? 0) - (this.cheerK ?? 0)) * Math.min(1, dt * 6),
      balance: this.balK = (this.balK ?? 0) + ((s.rail ? 1 : smoothstep(0.3, 0.7, s.slip ?? 0)) - (this.balK ?? 0)) * Math.min(1, dt * 8), tip: s.rail ? s.rail.bal * Math.cos(s.rail.rel) : (s.slip ?? 0) > 0.3 ? clamp((s.yaw ?? 0) * 0.35, -0.8, 0.8) : 0,
    });
    player.rig.poseGrab?.(dt, s, this.skis);
    player.grabFocus = s.air && !!s.grab;
    // Poles: from each hand, down and back (the baskets trailing), swinging out in the air.
    m.updateMatrixWorld(true);
    const hand = new THREE.Vector3(), mq = m.quaternion;
    for (const arm of player.rig.arms) {
      const pole = this.poles[arm.side < 0 ? 0 : 1];
      arm.hand.getWorldPosition(hand);
      const outSide = this.tmpV.copy(hand).sub(m.position).applyQuaternion(this.tmpQ.copy(mq).invert()).x >= 0 ? 1 : -1;
      const dirL = new THREE.Vector3(outSide * (s.air ? 0.5 : 0.18), -1, (s.air ? -0.2 : -0.55) - 0.6 * s.lean).normalize().applyQuaternion(mq);
      if (this.cheerK > 0.01) dirL.lerp(this.tmpV.set(outSide * 0.62, 0.78, 0.1).applyQuaternion(mq), this.cheerK).normalize();   // (up in the air with his fists)
      if (this.poleK > 0.01) {
        // Planted, a pole leans back just as far as keeps its basket on the snow as he goes by; swung forward again after.
        const fx = Math.cos(s.h), fy = Math.sin(s.h); let lean = 0.9;
        for (let i = 0; i < 2; i++) { const d = Math.sin(lean) * Z, g = (this.surface(hand.x - fx * d, -hand.z - fy * d, s.z) ?? s.z) + (s.heap ?? 0); lean = Math.acos(clamp((hand.y - g) / Z, 0.15, 0.995)); }
        const to = planted ? lean : 0.35 + 0.9 * (this.sweep ?? 0.5), w = this.poleK;
        dirL.multiplyScalar(1 - w).add(new THREE.Vector3(-fx * Math.sin(to), -Math.cos(to), fy * Math.sin(to)).multiplyScalar(w)).normalize();
        if (st && st.t >= REACH && !st.planted) {
          if (arm === player.rig.arms.at(-1)) { st.planted = true; if (st.k) this.ctx.sound?.pole(s.ice ?? 0, st.k); }
          const at = dirL.clone().multiplyScalar(Z).add(hand);
          this.ctx.trail?.stamp(at.x, at.z, s.h, 0.17, 0.15, 0.7 * (1 - 0.6 * (s.ice ?? 0)), 0.15, { boot: true });
          for (let i = 0; i < 5; i++) this.ctx.puffs.spawn(at.x, at.y + 0.04, at.z, s.vx * 0.3 + (Math.random() - 0.5) * 1.4, 0.7 + Math.random() * 1.2, -s.vy * 0.3 + (Math.random() - 0.5) * 1.4, 0.4 + Math.random() * 0.4, 0.04 + Math.random() * 0.07, 0.7, 5, 1);
        }
      }
      pole.visible = !run.pipe;  // Free both hands for the park.
      pole.position.copy(hand);
      pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dirL);
    }
    player.vel.set(s.vx, s.vz, -s.vy);
    if (player.wind) player.rig.updateWind(dt, player.wind.vec, player.vel, player.wind.gust, s.z);
    player.lean = s.air || s.rail ? 0 : -(s.bank ?? 0) * (s.fakie ? -0.42 : 0.42);   // (the camera's, on a wall)
    if (!s.air && (s.ice ?? 0) > 0.5 && sp > 8) player.camShake = Math.max(player.camShake ?? 0, 0.16);   // (ice rattles)
    player.updateCamera(dt);
  }
  // A boot on a ski: its binding, in course coordinates, and the sole's pitch to his body.
  footFrom(ski, pitch) {
    const p = this.tmpV.set(0, 0.03, 0).applyQuaternion(ski.quaternion).add(ski.position);
    return { x: p.x, y: -p.z, z: p.y, pitch };
  }
}
