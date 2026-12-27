import * as THREE from 'three';
import { V, tint, clamp, wrap, geo, smoothstep } from './util3d.js';
import { Grind } from './rails.js';

// =====================================================================================
// Skiing. (The mountain, the run and its jumps: mountain.js.)
//
// The skis are a body on two long edges: the slope pulls
// them along, the edges grip sideways only as hard as friction allows, so a turn taken too hard
// skids, spraying snow (and turning across the hill is how you slow down). Hold back to snowplough;
// forward to tuck (less drag, wider turns); Jump pops a little hop. Off a crest or the jump's lip
// you fly: steer to spin, forward and back to flip. Land with your skis along the way you're going,
// right way up, and not too hard, and you ski away. Otherwise, and into a tree, you crash: the
// ragdoll takes over (chuck.js), and skis and poles go flying ("yard sale"). Then clip back in
// where you are, or go back to the top.
// =====================================================================================
const G = 20, AIR_G = 16, MU = 0.05, POWDER_MU = 0.05, PLOUGH = 0.5, DRAG = 0.014, DRAG_TUCK = 0.009, AIR_DRAG = 0.002, VMAX = 40;
// Edge grip (× the weight), the carve's radius and quickest turn, the turn on the spot, spin and
// flip rates in the air (rad/s), the hardest landing he can ski away from (m/s into the slope),
// and the pop.
const EDGE = 1.25, R_CARVE = 7, TURN_MAX = 2.6, PIVOT = 1.6, SPIN = 5.5, FLIP = 4.6, CRASH_INTO = 14, CRASH_PACKED = 16.5, POP = 4.6;
// In a berm: how much of the turn the wall itself makes, and how fast steering turns him on top of
// that (rad/s): into the turn for a lower, tighter line, away from it to ride up the wall.
// (Down in the track, between berms, or in a park, steering is calmer than on the open hill: it's narrow. And when he
// isn't steering, the skis ease round to run along it, as in a groove.)
const WALL_TURN = 0.85, WALL_HOLD = 1.3, WALL_STEER = 1.15, TRACK_STEER = 1.5, TRACK_EASE = 0.9, TRACK_DRAG = 0.72;   // (and the air holds him back less: it's a fast place)
// Snow by its layers (snow/layers.js). Ice: next to no friction, but the edges hardly hold, and answer
// slowly. Loose snow: slow going.
const ICE_MU = 0.012, ICE_EDGE = 0.3, ICE_STEER = 0.6, LOOSE_MU = 0.11;
const GAP = 0.16;   // each ski this far out from his middle
const LIFT = 1.0;   // he rides this far up the snow's depth (at speed skis plane on top, so you can see them)
const lerp = (a, b, t) => a + (b - a) * t;

// A ski: +z toward the tip, its sole at y = 0 under the boot. A pole: hanging down -y from the grip.
function skiGeometry() {
  const p = [], red = '#d62828', white = '#f1faee';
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
function poleGeometry() {
  const p = [];
  const shaft = new THREE.CylinderGeometry(0.011, 0.008, 1.12, 6); shaft.translate(0, -0.56, 0); p.push(tint(shaft, '#c9ccd1'));
  const grip = new THREE.CylinderGeometry(0.022, 0.02, 0.15, 8); grip.translate(0, -0.03, 0); p.push(tint(grip, '#1b1b1f'));
  const basket = new THREE.TorusGeometry(0.05, 0.008, 4, 12); basket.rotateX(Math.PI / 2); basket.translate(0, -1.0, 0); p.push(tint(basket, '#d62828'));
  return geo(p);
}

export class Skis {
  // ctx: { L, scene, player, puffs, trail }
  constructor(ctx) {
    this.ctx = ctx;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05 });
    const sg = skiGeometry(), pg = poleGeometry();
    this.skis = [0, 1].map(() => { const m = new THREE.Mesh(sg, mat); m.castShadow = true; m.visible = false; ctx.scene.add(m); return m; });
    this.poles = [0, 1].map(() => { const m = new THREE.Mesh(pg, mat); m.castShadow = true; m.visible = false; ctx.scene.add(m); return m; });
    this.loose = [];
    this.grind = new Grind(this);   // (rails)
    this.on = false;
    this.tmpQ = new THREE.Quaternion(); this.tmpE = new THREE.Euler(0, 0, 0, 'YXZ'); this.tmpV = new THREE.Vector3(); this.tmpM = new THREE.Matrix4();
  }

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
    this.s = { x, y, z, h, vx: 0, vy: 0, vz: 0, air: false, steer: 0, tuck: 0, plough: 0, pitch: 0, roll: 0, flip: 0, spinAcc: 0, flipAcc: 0, airT: 0, skid: 0, lat: 0, w: 0, takeoff: null, rail: null, slide: 0 };
    this.on = true; this.trk = null; this.popReq = false;
    for (const m of [...this.skis, ...this.poles]) m.visible = true;
    player.ride = { step: (dt) => this.step(dt), thrown: (why) => this.thrown(why), jump: () => { this.popReq = true; } };
    player.heading = h; player.yaw = h; player.hv.x = player.hv.y = 0; player.vz = 0;
  }
  // Off (to the menu, or before going back to the top): gear put away, nothing flying.
  unequip() {
    const { player } = this.ctx;
    if (player.ride && this.on) { player.ride = null; player.model.quaternion.set(0, 0, 0, 1); }
    this.on = false;
    for (const m of [...this.skis, ...this.poles]) m.visible = false;
    this.clearLoose();
  }
  clearLoose() { for (const it of this.loose) it.mesh.visible = false; this.loose = []; }

  step(dt) {
    const { player } = this.ctx, s = this.s, k = player.keys;
    let steer = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let fwd = k.has('KeyW') || k.has('ArrowUp'), back = k.has('KeyS') || k.has('ArrowDown');
    if (Math.hypot(player.stick.x, player.stick.y) > 0.15) { steer = clamp(player.stick.x * 1.3, -1, 1); fwd = player.stick.y > 0.4; back = player.stick.y < -0.4; }
    s.steer += (steer - s.steer) * Math.min(1, dt * 9);
    s.tuck += ((fwd && !s.air ? 1 : 0) - s.tuck) * Math.min(1, dt * 5);
    s.plough += ((back && !s.air ? 1 : 0) - s.plough) * Math.min(1, dt * 6);
    s.fwd = fwd; s.back = back; s.noRail = Math.max(0, (s.noRail ?? 0) - dt);
    // (On a track, or in a park, he's often tucked, or still turning, as he comes to a jump: that's no
    // front flip, or spin, until it's let go and pressed again.)
    const track = !!(this.ctx.L.run.track || this.ctx.L.run.park), way = Math.abs(steer) > 0.3 ? Math.sign(steer) : 0;
    if (s.rail) s.turning = 0; else if (!s.air) { s.held = track && fwd; s.turning = track ? Math.sign(s.steer) : 0; }
    else { if (!fwd) s.held = false; if (s.turning && !way) { s.turning = 0; s.steer = 0; } }
    const flipIn = s.air ? (fwd && !s.held ? 1 : 0) - (back ? 1 : 0) : 0;
    if (this.popReq) { this.popReq = false; if (s.rail) this.grind.hop(s); else if (!s.air) { s.vz = POP + Math.max(0, s.vz); s.air = true; s.z += 0.05; this.leftSnow(); } }
    const n = 4, h = dt / n;
    for (let i = 0; i < n && this.on; i++) this.sub(h, flipIn, fwd);
    if (!this.on) return;
    this.hitTrees();
    if (!this.on) return;
    if (s.air) s.airT += dt;
    this.effects(dt);
    this.pose(dt);
  }

  sub(dt, flipIn, push) {
    const s = this.s;
    if (s.rail) { this.grind.sub(s, dt); return; }
    if (s.slide) s.slide = Math.abs(s.slide) < 0.01 ? 0 : s.slide * Math.exp(-dt * 9);   // (straightening up after a boardslide)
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
      const powder = this.ctx.L.snowDepthAt(s.x, s.y) > 0.3, { ice, loose } = this.ctx.L.snowAt(s.x, s.y);
      s.ice = ice; s.loose = loose; s.side = side;
      // Steering: the skis bend into an arc, tighter slow than fast; tucked, wider; in powder, slower.
      const sp = Math.abs(v), R = R_CARVE * (1 + 0.6 * s.tuck);
      const own = Math.max(PIVOT, Math.min(sp / R, TURN_MAX)) * (powder ? 0.85 : 1), wall = clamp((G * side) / Math.max(7, sp), -2, 2) * WALL_TURN * Math.sign(v || 1);
      // (Near the top of a wall it turns him back in harder, unless he means to go over.)
      let hold = 0;
      if (track && berm) {
        const T = this.ctx.L.run.track, f = this.ctx.L.run.frame(s.x, s.y), way = Math.sign(f.w), lip = T.bank(f.s, way).lip;
        if (Math.sign(side) === way && s.steer * way > -0.3) hold = way * berm * WALL_HOLD * smoothstep(lip - 3, lip - 0.4, Math.abs(f.w)) * smoothstep(-0.12, 0.06, way * wrap(s.h - this.ctx.L.run.headingAt(f.s)));
      }
      const w = hold + s.steer * lerp(1, ICE_STEER, ice) * lerp(own, lerp(Math.min(own, TRACK_STEER), WALL_STEER, berm), lane) + wall * berm + (lane ? lane * TRACK_EASE * (1 - Math.abs(s.steer)) * Math.sin(s.h - this.ctx.L.run.headingAt(this.ctx.L.run.frame(s.x, s.y).s)) : 0);
      s.h -= (w + (this.ctx.L.run.rails.length ? this.grind.guide(s) : 0)) * dt; s.w = w;
      // Along the skis: the slope, the air (less tucked), and friction (more in powder, much more
      // ploughing), which only ever slows them, down to a stop.
      const fric = (lerp(MU, ICE_MU, ice) + (powder ? POWDER_MU : 0) + LOOSE_MU * loose + s.plough * PLOUGH * lerp(1, 0.4, ice)) * Math.min(N, 2 * G);
      let a = -G * along / q - lerp(DRAG, DRAG_TUCK, s.tuck) * lerp(1, TRACK_DRAG, track) * v * Math.abs(v);
      if (push && Math.abs(v) < 3) a += 3.5;   // (a shove with the poles to get going)
      if (Math.abs(v) < 0.3 && !push && Math.abs(a) <= fric) v = 0;
      else { v += a * dt; v = Math.sign(v) * Math.max(0, Math.abs(v) - fric * dt); }
      v = clamp(v, -VMAX, VMAX);
      // Sideways: a side slope pulls; the edges cancel sideways sliding, by at most grip × weight
      // each second. Beyond that they skid.
      u -= G * side / q * dt;
      const grip = (EDGE * lerp(1, ICE_EDGE, ice) + s.plough * 0.4) * N * dt;
      s.skid = Math.max(0, Math.abs(u) - grip) / dt * 0.02;   // (how hard it's skidding, for the spray)
      u = Math.sign(u) * Math.max(0, Math.abs(u) - grip);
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
      const easy = this.ctx.L.layers ? smoothstep(0.05, 0.4, s.airT) : 1;   // (on a packed course a spin winds up, so a nudge at the lip isn't one)
      const spin = s.turning ? 0 : s.steer * SPIN * easy * dt; s.h -= spin; s.spinAcc += spin;
      // (On a packed course, left alone, his skis come round to the way he's flying, or square backwards.)
      if (this.ctx.L.layers && Math.abs(s.steer) < 0.25 && sp > 4) { const off = wrap(s.h - Math.atan2(s.vy, s.vx)), to = (Math.abs(off) > Math.PI / 2 ? wrap(off - Math.PI) : off) * Math.min(1, dt * 3.5); s.h -= to; s.spinAcc += to; }
      const fl = flipIn * FLIP * dt; s.flip += fl; s.flipAcc += fl;
      s.pitch += (Math.atan2(-s.vz, Math.max(4, sp)) * 0.6 - s.pitch) * Math.min(1, dt * 3);
      s.roll += (0 - s.roll) * Math.min(1, dt * 4);
    }
    const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;
    const g = this.surface(nx, ny, s.z);
    if (g === null) { this.crash('wall'); return; }   // (into a wall: the summit's rocks)
    s.x = nx; s.y = ny;
    if (s.air) {
      s.vz -= AIR_G * dt; s.z += s.vz * dt;
      if (this.ctx.L.run.rails.length && this.grind.catches(s, z0)) { this.touchRail(); return; }
      if (s.z <= g) this.land(g);
    } else {
      // On the snow it follows the snow, until the snow falls away faster than he would fall
      // (off a crest or the jump's lip): then he flies, keeping the way he was going.
      const fall = s.z + s.vz * dt - 0.5 * AIR_G * dt * dt;
      // (Over a smooth crest the snow only ever drops away a little at a time: there it's how fast it
      // bends down under him that throws him.)
      const vg = (g - s.z) / dt, was = s.vg ?? vg; s.bent = s.vg === undefined ? 0 : lerp(s.bent, (vg - s.vg) / dt, Math.min(1, dt * 30)); s.vg = vg;
      if (this.ctx.L.layers && s.bent < -AIR_G * 1.1 && Math.abs(s.side) < 0.4 && Math.hypot(s.vx, s.vy) > 10) { s.air = true; s.z = Math.max(g, s.z + was * dt); s.vz = was; this.leftSnow(); }
      else if (g < fall - 0.04 && g < s.z - 0.02) {
        s.air = true; s.z = fall; s.vz -= AIR_G * dt; this.leftSnow();
      } else { s.vz = (s.vz * 0.5 + ((g - s.z) / dt) * 0.5); s.z = g; }
      if (this.ctx.L.run.rails.length && this.grind.blocks(s, x0, y0)) this.crash('rail');
    }
  }

  leftSnow() { const s = this.s; s.takeoff = { x: s.x, y: s.y, z: s.z, sp: Math.hypot(s.vx, s.vy) }; s.airT = 0; s.spinAcc = 0; s.flipAcc = 0; s.vg = undefined; s.bent = 0; }

  // Down on a rail: the end of a jump too.
  touchRail() {
    const s = this.s, t = s.takeoff;
    this.lastAir = { t: s.airT, dist: t ? Math.hypot(s.x - t.x, s.y - t.y) : 0, spin: s.spinAcc, flips: s.flipAcc, into: 0, rail: true, at: Date.now() };
    this.ctx.player.rig.land(2);
    this.onLand?.(this.lastAir);
  }

  // Touchdown. What hurts is the speed into the slope, not the speed down: onto a downhill that
  // matches the fall it's soft. Skis across the way he's going, or upside down, and he's over.
  land(g) {
    const s = this.s, { player, puffs } = this.ctx;
    const sl = this.slopeAt(s.x, s.y, g), gz = sl.x * s.vx + sl.y * s.vy, n = Math.sqrt(1 + sl.x * sl.x + sl.y * sl.y);
    const into = (s.vz - gz) / n;   // (negative: into the slope)
    const sp = Math.hypot(s.vx, s.vy), dir = Math.atan2(s.vy, s.vx), d = Math.abs(wrap(s.h - dir)), across = Math.min(d, Math.PI - d);
    const flipOff = Math.abs(wrap(s.flip));
    const t = s.takeoff, flown = t ? Math.hypot(s.x - t.x, s.y - t.y) : 0;
    this.lastAir = { t: s.airT, dist: flown, spin: s.spinAcc, flips: s.flipAcc, into, at: Date.now() };
    s.z = g;
    const most = this.ctx.L.layers ? CRASH_PACKED : CRASH_INTO;
    if (into < -most || (sp > 4 && across > 0.62 && !(this.ctx.L.layers && (s.airT < 0.6 || Math.abs(s.spinAcc) < 1.2))) || flipOff > 0.8) {
      this.lastAir.crash = into < -most ? 'hard' : flipOff > 0.8 ? 'flip' : 'across';
      this.crash(into < -most ? 'hard' : 'land', s.vz);
      return;
    }
    player.rig.land(-into); player.camShake = Math.max(player.camShake ?? 0, Math.min(1, -into / 14));
    { const df = Math.max(1, this.ctx.L.snowDepthAt(s.x, s.y) / 0.4);   // (deep powder: an explosion of it)
      if (into < -3) puffs.burst(s.x, -s.y, g + 0.1 + (df - 1) * 0.15, Math.round((10 + -into * 4) * df), (0.6 + -into / 12) * Math.sqrt(df)); }
    if (across > 0.62) s.h = wrap(d > Math.PI / 2 ? dir + Math.PI : dir);   // (a little hop, or a nudge, come down crooked: the snow turns them straight)
    const keep = 1 - Math.min(0.3, -into * 0.015);
    s.vx *= keep; s.vy *= keep; s.vz = gz * keep; s.air = false;
    s.flip = wrap(s.flip);
    this.onLand?.(this.lastAir);
  }

  // Into a tree (or a marker pole): at any speed worth the name, he's stopped dead and over.
  hitTrees() {
    const s = this.s;
    for (const t of this.ctx.L.obstaclesNear(s.x, s.y)) {
      const dx = s.x - t.x, dy = s.y - t.y, d = Math.hypot(dx, dy);
      if (d > t.r + 0.25 || s.z > t.z + t.h) continue;
      const sp = Math.hypot(s.vx, s.vy);
      if (sp > 5) { this.hit = t; this.crash('tree'); return; }
      // (Slowly: just stopped against it.)
      const nx = dx / (d || 1), ny = dy / (d || 1), vin = s.vx * nx + s.vy * ny;
      if (vin < 0) { s.vx -= vin * nx; s.vy -= vin * ny; }
      s.x = t.x + nx * (t.r + 0.25); s.y = t.y + ny * (t.r + 0.25);
    }
  }

  crash(why, vz = 0) {
    const s = this.s, { player } = this.ctx;
    this.crashed = { why, sp: Math.hypot(s.vx, s.vy), x: s.x, y: s.y, at: Date.now(), air: this.lastAir && Date.now() - this.lastAir.at < 200 ? this.lastAir : null };
    if (why === 'tree') {
      // Glancing off to the side he hit it on, out from under its branches: straight back, he'd
      // only slide down into the tree well and lie hidden there.
      const t = this.hit, sp = Math.hypot(s.vx, s.vy) || 1, fx = s.vx / sp, fy = s.vy / sp;
      const side = ((s.x - t.x) * -fy + (s.y - t.y) * fx) >= 0 ? 1 : -1, lx = -fy * side, ly = fx * side;
      const out = (t.canopy ?? t.r) + 0.9;
      s.x = t.x + lx * out - fx * 0.6; s.y = t.y + ly * out - fy * 0.6;
      s.z = this.surface(s.x, s.y, s.z + 2) ?? s.z;
      player.hv.x = lx * 3 - s.vx * 0.12; player.hv.y = ly * 3 - s.vy * 0.12;
    }
    else { player.hv.x = s.vx; player.hv.y = s.vy; }
    player.pos = { x: s.x, y: s.y, z: s.z };
    player.onGround = !s.air || why !== 'tree';
    player.vz = s.vz;
    if (why === 'hard') { player.vzLanding = vz; player.stumble('fall'); player.vzLanding = 0; }
    else player.stumble('trip');
    this.onCrash?.(this.crashed);
  }

  // Thrown off: skis and poles go flying, each its own way, and come down in the snow (a ski
  // stuck upright, as often as not).
  thrown() {
    const s = this.s;
    this.on = false;
    const base = new THREE.Vector3(s.vx, s.vz, -s.vy).multiplyScalar(this.crashed?.why === 'tree' ? 0.15 : 0.65);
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
        if (spear || (it.t > 0.3 && sp > 6 && Math.random() < 0.25 && !it.pole)) {
          // Speared into the snow, standing up out of it.
          const up = new THREE.Vector3(0, 1, 0), along = axis.clone(); if (!spear) along.set(it.v.x * 0.2, -1, it.v.z * 0.2).normalize();
          it.q.setFromUnitVectors(it.pole ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 0, 1), along);
          it.p.y = g - (it.pole ? 0 : 0.45) + (it.pole ? 0.55 : 0); void up;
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
    // Two grooves, one under each ski (wider and deeper skidding, scraped into a fan ploughing).
    if (!s.air && !s.rail && trail) {
      const t = this.trk;
      const feet = this.skiSpots();
      if (t && Math.hypot(s.x - t.x, s.y - t.y) < 3) {
        if (Math.hypot(s.x - t.x, s.y - t.y) > 0.3) {
          const d = L.snowDepthAt(s.x, s.y), sk = Math.min(1, s.skid), soft = 1 - 0.8 * (s.ice ?? 0);
          if (d > 0.05) for (let i = 0; i < 2; i++) {
            const a = t.feet[i], b = feet[i];
            trail.furrow(a.x, -a.y, b.x, -b.y, 0.13 + 0.25 * sk + 0.12 * s.plough, (0.32 + 0.25 * sk) * soft, (0.28 + 0.4 * sk) * soft);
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
    const load = (Math.abs(s.lat) + s.skid * 1.5 + s.plough * 0.6) * (1 - 0.75 * (s.ice ?? 0)) + 1.2 * (s.loose ?? 0);   // (little comes off ice; loose snow flies)
    const deep = Math.max(1, depth / 0.4), top = s.z + Math.max(0, depth - 0.4) * 0.45;   // (the snow's top, over his sunk skis)
    const nSpray = Math.min(16, Math.round((load * (2 + sp / 6) + (powder ? (sp / 10) * deep : 0)) * (1 + Math.random())));
    const out = -Math.sign(s.lat || 1);   // (to his left +1: the outside of a right turn)
    for (let i = 0; i < nSpray; i++) {
      const fine = Math.random() < 0.55, tail = Math.random() < 0.75;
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
    const s = this.s, h = s.h + s.slide, fx = Math.cos(h), fy = Math.sin(h), lx = -fy, ly = fx;
    return [-1, 1].map((side) => ({ x: s.x + lx * side * (GAP + 0.1 * s.plough), y: s.y + ly * side * (GAP + 0.1 * s.plough), yaw: h - side * 0.32 * s.plough }));
  }

  // Skis, Chuck and his poles, posed for this frame; then the camera.
  pose(dt) {
    const s = this.s, { player } = this.ctx, m = player.model, E = this.tmpE;
    const sp = Math.hypot(s.vx, s.vy);
    const spots = this.skiSpots(), feet = [];
    // His body: over the skis, tipped down the slope (a skier stands square to the hill) and into
    // his turns; in the air, spinning and flipping.
    const zs = spots.map((p) => (s.air || s.rail ? s.z : this.surface(p.x, p.y, s.z) ?? s.z));
    const z0 = s.air || s.rail ? s.z : Math.min(...zs);
    // (Upright on the snow; in the air, tipped with his flight and flipping. The tip eases in and out
    // at takeoff and landing; a flip's leftover settles as he rides away.)
    this.airK = (this.airK ?? 0) + ((s.air ? 1 : 0) - (this.airK ?? 0)) * Math.min(1, dt * 8);
    const bodyPitch = s.flip + s.pitch * 0.5 * this.airK;
    m.rotation.order = 'YXZ';
    m.position.copy(V(s.x, s.y, z0 + 0.03));
    m.rotation.set(bodyPitch, s.h + s.slide + Math.PI / 2, s.air ? s.roll : s.roll * 0.8);
    // (Turning about his middle, as a body in the air does, not about his boots: the model's origin
    // is at his feet, so it's swung round the point PIVOT above them. On the snow, as it was.)
    if (Math.abs(bodyPitch) > 1e-4 || (s.air && Math.abs(s.roll) > 1e-4)) {
      const k = Math.min(1, Math.max(this.airK, Math.abs(s.flip))), up = this.tmpV.set(0, 0.9 * k, 0);
      m.position.add(up).sub(up.clone().applyEuler(m.rotation));
    }
    m.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const ski = this.skis[i], side = i === 0 ? -1 : 1, p = spots[i];
      if (s.air) {
        // Bound to his boots: they go where his body goes.
        ski.position.set(side * GAP, -0.03, 0).applyMatrix4(m.matrixWorld);
        ski.quaternion.copy(m.quaternion);
        feet.push(this.footFrom(ski, 0));
      } else if (s.rail) {
        // On the rail: along it, or flat across it.
        const { r, u } = s.rail, a = Math.atan(r.slope(u)), rel = p.yaw - r.heading, along = (p.x - s.x) * r.hx + (p.y - s.y) * r.hy;
        ski.position.copy(V(p.x, p.y, s.z + 0.02 + along * Math.tan(a)));
        ski.quaternion.setFromEuler(E.set(-a * Math.cos(rel), p.yaw + Math.PI / 2, -a * Math.sin(rel), 'YXZ'));
        feet.push(this.footFrom(ski, -a * Math.cos(rel) - bodyPitch));
      } else {
        // On the snow, each on its own bit of it, edged a little into the turn.
        const z = zs[i], ahead = this.surface(p.x + Math.cos(p.yaw) * 0.6, p.y + Math.sin(p.yaw) * 0.6, z) ?? z;
        const behind = this.surface(p.x - Math.cos(p.yaw) * 0.6, p.y - Math.sin(p.yaw) * 0.6, z) ?? z;
        const pitch = Math.atan2(behind - ahead, 1.2);
        ski.position.copy(V(p.x, p.y, z));
        ski.quaternion.setFromEuler(E.set(pitch, p.yaw + Math.PI / 2, (s.bank ?? 0) + (s.roll - (s.bank ?? 0)) * 0.35, 'YXZ'));
        feet.push(this.footFrom(ski, pitch - bodyPitch));
      }
    }
    // (Where his feet are, for the camera and the snow.)
    player.pos = { x: s.x, y: s.y, z: z0 };
    player.heading = s.h; player.hv.x = s.vx; player.hv.y = s.vy; player.vz = s.vz; player.onGround = !s.air;
    const dir = sp > 2 ? Math.atan2(s.vy, s.vx) : s.h;
    player.yaw += wrap(dir - player.yaw) * Math.min(1, dt * 2.5);
    const accF = -G * s.pitch * 0.2;
    player.rig.animate(dt, {
      moving: false, run: false, onGround: !s.air && !s.rail, slide: 0, speed: sp, vx: s.vx, vy: s.vy, vz: s.vz, heading: s.h + s.slide, pos: player.pos, rootZ: m.position.y, depth: 0,
      look: s.steer * 0.45, accF, accL: -s.lat * G * 0.5, crouch: s.rail ? 0.6 : s.air ? 0.35 : 0.4 + 0.5 * s.tuck + 0.15 * Math.abs(s.lat), tuck: s.tuck,
      ground: player.footGround, mood: {}, belly: 0, grip: 0, onIce: false, throwT: -1, skiFeet: feet, bodyPitch,
    });
    // Poles: from each hand, down and back (the baskets trailing), swinging out in the air.
    m.updateMatrixWorld(true);
    const hand = new THREE.Vector3(), mq = m.quaternion;
    for (const arm of player.rig.arms) {
      const pole = this.poles[arm.side < 0 ? 0 : 1];
      arm.hand.getWorldPosition(hand);
      const outSide = this.tmpV.copy(hand).sub(m.position).applyQuaternion(this.tmpQ.copy(mq).invert()).x >= 0 ? 1 : -1;
      const dirL = new THREE.Vector3(outSide * (s.air ? 0.5 : 0.18), -1, s.air ? -0.2 : -0.55 - 0.25 * s.tuck).normalize().applyQuaternion(mq);
      pole.position.copy(hand);
      pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dirL);
    }
    player.vel.set(s.vx, s.vz, -s.vy);
    if (player.wind) player.rig.updateWind(dt, player.wind.vec, player.vel, player.wind.gust, s.z);
    player.lean = s.air || s.rail ? 0 : -(s.bank ?? 0) * 0.42;   // (the camera's, on a wall)
    if (!s.air && (s.ice ?? 0) > 0.5 && sp > 8) player.camShake = Math.max(player.camShake ?? 0, 0.16);   // (ice rattles)
    player.updateCamera(dt);
  }
  // A boot on a ski: its binding, in course coordinates, and the sole's pitch to his body.
  footFrom(ski, pitch) {
    const p = this.tmpV.set(0, 0.03, 0).applyQuaternion(ski.quaternion).add(ski.position);
    return { x: p.x, y: -p.z, z: p.y, pitch };
  }
}
