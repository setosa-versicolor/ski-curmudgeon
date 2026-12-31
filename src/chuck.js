import * as THREE from 'three';
import { clamp, V } from './util3d.js';
import { Ragdoll } from './ragdoll.js';
import { SPRAY } from './caked.js';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const SKI_G = 16;   // (gravity thrown off his skis: the same as in the air on them, skis.js)
const SPIN = 10;    // how fast that sends him head over heels, at most (rad/s)

// Third-person controller: Chuck on foot (between crashing and clipping back in), his tumbles, and
// the camera. On skis, `ride` (skis.js) moves and poses him instead.
const STEADY = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');   // (whoever's asked their machine for less movement: the camera doesn't shake)
export class Player {
  // rig: whoever he is (cast.js).
  constructor(L, camera, dom, rig) {
    Object.assign(this, { L, camera, dom });
    this.wind = null;               // set by main: drives fur and scarf
    this.vel = new THREE.Vector3();  // three.js m/s, for the scarf's apparent wind
    this.pos = { x: 0, y: 0, z: 0 };
    this.vz = 0; this.onGround = true;
    this.heading = 0;         // world angle Chuck faces
    this.yaw = 0; this.pitch = 0.35; this.dist = 11;
    this.keys = new Set();
    this.camPos = new THREE.Vector3();
    this.onStep = null;   // (x, y, z, heading, side, running) when a foot plants
    this.onLand = null;   // (x, y, z, impactSpeed) after a jump or fall
    this.onMove = null;   // (x, y, z, heading, dist) every frame he moves
    this.tumble = null;
    this.hv = { x: 0, y: 0 }; this.skidT = 0; this.sliding = false;
    this.stick = { x: 0, y: 0 };   // analog input from the touch thumbstick (y = forward)
    this.touchMode = false;          // camera swings behind him as he walks
    this.lastLook = 0; this.jumpQueued = false;
    this.pressJump = false; this.holdBlock = false;
    this.dive = null;               // a belly slide he chose: { ground, t } (see slideStep)
    this.crouchT = 0;
    // Where a foot rests at (x, y): the walkable surface near his own height (never down a
    // drop he's standing at the edge of), sunk to the bottom of its print.
    this.footGround = (x, y) => {
      let g = -Infinity;
      for (const h of this.surf(x, y)) if (h <= this.pos.z + 1.1 && h > g) g = h;
      if (g < this.pos.z - 0.7) g = this.pos.z;
      return g + this.snowAt(x, y) * 0.15;
    };               // winding up a jump
    this.turnLook = 0;              // how far the way he wants to go is from where he faces (look() is the camera)
    this.prevHv = { x: 0, y: 0 }; this.acc = { f: 0, l: 0 };
    this.be(rig);
    this.bindInput();
  }
  // Him from now on. (Not in the middle of a tumble.)
  be(rig) {
    this.rig = rig; this.model = rig.root; this.rag = null;
    // Footprints come from the gait, where each foot actually lands.
    const Z = rig.size;   // (the gait's worked out at Chuck's size: character.js, animate)
    rig.gait.onFootDown = (x, y, z, heading, side, run) => {
      if (!this.tumble && !this.sliding) this.onStep?.((x + Math.cos(heading) * 0.12) * Z, (y + Math.sin(heading) * 0.12) * Z, z * Z, heading, side, run);
    };
  }

  spawn(x, y, facingDeg) {
    const s = this.surf(x, y);
    this.pos = { x, y, z: Math.max(...s) };
    this.vz = 0; if (this.hv) { this.hv.x = this.hv.y = 0; }
    this.dive = null;
    this.heading = (facingDeg * Math.PI) / 180;
    this.yaw = this.heading;
    this.snapCamera = true;
    for (const t of this.rig.tails) t.ready = false;   // re-hang the scarf, don’t drag it across the mountain
  }

  bindInput() {
    addEventListener('keydown', (e) => { if (e.target.closest?.('.overlay.on button:focus-visible')) return;   // (a button on a card, reached with Tab: the key's for that)
      this.keys.add(e.code); if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.jump(); } });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space') this.holdBlock = false; });
    addEventListener('blur', () => this.keys.clear());
    // Mouse look (touch is handled in touch.js). Pointer events, so taps on a phone
    // don't also arrive here as mouse drags.
    let dragging = false, lx = 0, ly = 0;
    this.dom.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { dragging = true; lx = e.clientX; ly = e.clientY; } });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') dragging = false; });
    this.dom.addEventListener('dblclick', () => { if (!this.touchMode) this.dom.requestPointerLock?.(); });
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const locked = document.pointerLockElement === this.dom;
      if (!locked && !dragging) return;
      const dx = locked ? e.movementX : e.clientX - lx, dy = locked ? e.movementY : e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      this.look(dx * 0.004, dy * 0.004);
    });
    this.dom.addEventListener('wheel', (e) => { this.zoom(1 + Math.sign(e.deltaY) * 0.1); e.preventDefault(); }, { passive: false });
  }

  look(dYaw, dPitch) {
    this.yaw -= dYaw;
    this.pitch = Math.max(-0.2, Math.min(1.35, this.pitch + dPitch));
    this.lastLook = performance.now();
  }
  zoom(factor) { this.dist = Math.max(4, Math.min(60, this.dist * factor)); }
  // The jump button: on the ground, a jump; in the air, a dive into a belly slide; while sliding, get up.
  jump() { if (this.ride?.jump) { this.ride.jump(); return; } this.pressJump = true; }
  // Still down? (On skis, that's a higher jump: skis.js. holdJump: the button on the screen.)
  get jumpHeld() { return this.keys.has('Space') || !!this.holdJump; }
  // What the jump button would do now (its label).
  get jumpAction() { return this.dive ? 'up' : !this.onGround && !this.tumble && !this.ride ? 'slide' : 'jump'; }
  startDive() {
    this.dive = { ground: false, t: 0 };
    // A little lunge forward, along the way he's going (or facing, if he went straight up).
    const sp = Math.hypot(this.hv.x, this.hv.y), dir = sp > 1 ? Math.atan2(this.hv.y, this.hv.x) : this.heading;
    this.hv.x += Math.cos(dir) * 2.2; this.hv.y += Math.sin(dir) * 2.2; this.heading = dir;
    this.vz = Math.max(this.vz, 0) + 1.2;
    this.rig.react?.('smug');
  }
  endDive() { if (!this.dive) return; this.dive = null; this.skidT = Math.max(this.skidT, 0.25); }
  // On his tummy: gravity pulls him down any slope; snow rubs him to a stop on the flat (a short
  // way) but not down a real slope, so he rides it to the bottom. Steering only bends his course.
  // Returns false when the slide is over.
  slideStep(dt, fwd, strafe, depth) {
    const D = this.dive; D.t += dt;
    const P = this.pos, z = P.z, e = 0.6;
    const h = (x, y) => { let g = -Infinity; for (const v of this.surf(x, y)) if (v <= z + 1.1 && v > g) g = v; return g > -Infinity ? g : z; };
    const gx = (h(P.x + e, P.y) - h(P.x - e, P.y)) / (2 * e), gy = (h(P.x, P.y + e) - h(P.x, P.y - e)) / (2 * e);
    let sp = Math.hypot(this.hv.x, this.hv.y);
    if (sp < 0.05) return false;
    let ux = this.hv.x / sp, uy = this.hv.y / sp;
    // Steering: lean to bend his path (slowly: he's a toboggan, not a car).
    if (fwd || strafe) {
      const want = Math.atan2(fwd * Math.sin(this.yaw) - strafe * Math.cos(this.yaw), fwd * Math.cos(this.yaw) + strafe * Math.sin(this.yaw));
      const cur = Math.atan2(uy, ux), d = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
      // Pulling right round, back up the hill (or back on the flat): he digs in and gets up.
      if (Math.abs(d) > 2.1 && Math.cos(want) * gx + Math.sin(want) * gy > -0.03 && D.t > 0.25) return false;
      const a = cur + Math.max(-1.8 * dt, Math.min(1.8 * dt, d));
      ux = Math.cos(a); uy = Math.sin(a);
    }
    const down = -(gx * ux + gy * uy);                 // how steeply his way goes downhill (rise per metre, + = down)
    if (D.t > 0.4 && down < -0.12) return false;      // turned back uphill: he stops and gets up
    // Gravity along the slope (all of it, so a slope can also turn him), and the rub of the snow.
    const ax = -gx * 13, ay = -gy * 13;
    const flat = 1 - Math.max(0, Math.min(1, (down - 0.04) / 0.11));
    const rub = 1.8 + flat * 3.5 + Math.max(0, depth - 0.3) * 3;
    let vx = ux * sp + ax * dt, vy = uy * sp + ay * dt;
    sp = Math.hypot(vx, vy);
    const ns = Math.min(19, Math.max(0, sp - rub * dt));
    if (sp > 1e-4) { vx *= ns / sp; vy *= ns / sp; }
    this.hv.x = vx; this.hv.y = vy;
    if (ns < 1.3) return false;
    const hd = Math.atan2(vy, vx), dh = Math.atan2(Math.sin(hd - this.heading), Math.cos(hd - this.heading));
    this.heading += dh * Math.min(1, dt * 8);
    return true;
  }

  surf(x, y) { return this.L.surfaces(x, y); }
  snowAt(x, y) { return this.L.snowDepthAt(x, y); }

  // Can Chuck stand at (x, y) when his feet are at height z?
  groundAt(x, y, z) {
    const ok = this.surf(x, y).filter((h) => h <= z + 1.1);
    if (!ok.length) return null;          // too steep a step
    for (const t of this.L.obstaclesNear(x, y)) if (z < t.z + t.h && Math.hypot(x - t.x, y - t.y) < t.trunk + 0.4) return null;
    return Math.max(...ok);
  }

  // (In a tunnel, by its roof too.)
  blocksCamera(x, y, z) { const up = this.L.flowAt?.(x, y).up ?? 0; if (z < this.L.terrainHeight(x, y) + 0.5 + (up > 0.1 ? up + this.snowAt(x, y) * 0.9 : 0)) return true; const r = this.L.roofAt(x, y); return r !== null && z > r - 0.6 && z < r + 9; }

  // ---------- lying on the snow ----------
  // Lying on his front (belly-sliding, or tumbled), his body follows the ground under it rather
  // than lying level: tipped down a slope and across it, resting on the snow all along its length
  // (pushed up over a bump and dropping back onto it after), ploughing a little way into powder, with
  // a faint judder as it scrapes along. reach: how far his body stretches ahead of his feet (m);
  // rest: how high his feet's end rides above the snow. Returns { q } the tilt from upright
  // (three.js), { n } the ground's normal, { up } how far to lift him along it.
  lieOnGround(dt, reach, rest, speed) {
    const P = this.pos, ch = Math.cos(this.heading), sh = Math.sin(this.heading);
    const g = (d, s = 0) => {
      const x = P.x + ch * d - sh * s, y = P.y + sh * d + ch * s, top = P.z + 0.9 + Math.max(0, d) * 0.3;
      let best = -Infinity; for (const v of this.surf(x, y)) if (v <= top && v > best) best = v;
      return (best > -Infinity ? best : P.z) + this.snowAt(x, y) * 0.6;   // (on the snow, ploughed a little way into it)
    };
    const ds = [0, reach * 0.35, reach * 0.7, reach], hs = ds.map((d) => g(d));
    // The slope along him (a best fit through the samples) and across him.
    let fwd = 0;
    if (reach > 0.2) { const md = ds.reduce((a, b) => a + b) / 4, mh = hs.reduce((a, b) => a + b) / 4; let cv = 0, vr = 0; ds.forEach((d, i) => { cv += (d - md) * (hs[i] - mh); vr += (d - md) ** 2; }); fwd = cv / vr; }
    const across = (g(reach * 0.5, 0.35) - g(reach * 0.5, -0.35)) / 0.7;
    const clampS = (v) => Math.max(-1.2, Math.min(1.2, v));
    const G = this.lay ??= { f: clampS(fwd), l: clampS(across), fv: 0, lv: 0, up: rest, uv: 0, q: new THREE.Quaternion(), n: new THREE.Vector3() };
    const k = 170, c = 24;
    G.fv += (k * (clampS(fwd) - G.f) - c * G.fv) * dt; G.f += G.fv * dt;
    G.lv += (k * (clampS(across) - G.l) - c * G.lv) * dt; G.l += G.lv * dt;
    // The ground's tilt under him: its gradient (world) to a normal (three.js: x, up, -y).
    const gx = G.f * ch - G.l * sh, gy = G.f * sh + G.l * ch;
    G.n.set(-gx, 1, gy).normalize();
    G.q.setFromUnitVectors(UP, G.n);
    // Bumps: where the snow under him rises above the tilted plane through his feet, he rides up.
    let bump = 0; ds.forEach((d, i) => { bump = Math.max(bump, hs[i] - (hs[0] + G.f * d)); });
    const want = rest + (hs[0] - P.z) + Math.min(0.6, bump);
    // Held up by the snow, dropping back onto it under gravity.
    G.uv -= 16 * dt; G.up += G.uv * dt;
    if (G.up <= want) { G.up = want; G.uv = Math.max(0, G.uv); }
    const jud = Math.sin(this.rig.t * 23) * Math.sin(this.rig.t * 9.7) * 0.012 * Math.min(1, speed / 6);
    G.out = { q: G.q, n: G.n, up: G.up + jud };
    return G.out;
  }

  // Belly-sliding: his body (tipped forward about his feet, which ride at the snow) on the ground.
  // (Relative to where the model stands: his feet sink a little into powder, see rootZ.)
  bellyLay(dt, speed, depth) {
    const L = this.lieOnGround(dt, 1.25 * this.rig.size, 0.24 * this.rig.size, speed);
    return { q: L.q, n: L.n, up: L.up - depth * 0.15 + (1 - this.rig.size) * Math.min(depth, 0.7) * 0.6 };   // (somebody small hardly sinks, or you'd lose them)
  }

  update(dt) {
    if (this.tumble || this.ride) this.pressJump = false;
    if (this.tumble) { this.updateTumble(dt); return; }
    // On skis: they move him, poses him and drives the camera.
    if (this.ride) {
      this.dive = null; this.ride.step(dt); const v = Math.hypot(this.hv.x, this.hv.y);
      this.rig.wearSnow(dt, v); if (v > 1) this.rig.snow = Math.max(0, this.rig.snow - dt * (0.05 + v * 0.01)); return;
    }
    if (this.model.quaternion.x || this.model.quaternion.z) this.model.quaternion.set(0, 0, 0, 1);
    if (!this.belly && !(this.rig.S?.belly.v > 0.01)) this.lay = null;
    const k = this.keys;
    let fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    // Thumbstick: how far you push sets the pace; all the way out is a run.
    const mag = Math.min(1, Math.hypot(this.stick.x, this.stick.y));
    const usingStick = mag > 0.12;
    if (usingStick) { fwd = this.stick.y; strafe = this.stick.x; }
    let run = k.has('ShiftLeft') || k.has('ShiftRight') || mag > 0.92 || (this.hurry && !usingStick);   // (hurry: search.js)
    // Deep powder slows him down.
    const depth = this.snowAt(this.pos.x, this.pos.y);
    let speed = (run ? 11 : 2.5) * (1 - 0.32 * Math.max(0, Math.min(1, (depth - 0.2) / 0.2))) * (1 - 0.45 * Math.max(0, Math.min(1, (depth - 0.55) / 0.5))) * (usingStick && !run ? Math.max(0.35, mag / 0.92) : 1);
    // (Up a mountain face, it's a slog: search.js.)
    if (this.L.ravine?.face && this.onGround && Math.hypot(this.hv.x, this.hv.y) > 0.3) { const v = Math.hypot(this.hv.x, this.hv.y), up = this.L.terrainHeight(this.pos.x + this.hv.x / v, this.pos.y + this.hv.y / v) - this.L.terrainHeight(this.pos.x, this.pos.y); speed /= 1 + 1.6 * Math.max(0, Math.min(1.5, up)); }
    const wasOnGround = this.onGround, vzBefore = this.vz;
    const x0 = this.pos.x, y0 = this.pos.y;
    // Momentum: he has a horizontal velocity that steers toward where you push, with a grip
    // that depends on the surface. In the air there's only a
    // little control, and for a moment after landing the grip is weak, so he skids.
    let tx = 0, ty = 0;
    if (fwd || strafe) {
      const dir = Math.atan2(fwd * Math.sin(this.yaw) - strafe * Math.cos(this.yaw), fwd * Math.cos(this.yaw) + strafe * Math.sin(this.yaw));
      tx = Math.cos(dir) * speed; ty = Math.sin(dir) * speed;
      let d = dir - this.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 12);
      this.turnLook = d;
    } else this.turnLook = 0;
    this.skidT = Math.max(0, (this.skidT ?? 0) - dt);
    if (this.dive?.ground && this.onGround) {
      // Belly-sliding: his own momentum, not his feet.
      if (!this.slideStep(dt, fwd, strafe, depth)) this.endDive();
    } else {
      let grip = !this.onGround ? 0.8 : 12 - Math.min(5, depth * 14);
      if (this.onGround && this.skidT > 0) grip *= 0.16;
      if (this.dive) grip = 0.3;   // (diving: committed to it)
      const kGrip = 1 - Math.exp(-grip * dt);
      this.hv.x += (tx - this.hv.x) * kGrip;
      this.hv.y += (ty - this.hv.y) * kGrip;
    }
    let moving = false;
    const hsp = Math.hypot(this.hv.x, this.hv.y);
    if (hsp > 0.02) {
      const nx = this.pos.x + this.hv.x * dt, ny = this.pos.y + this.hv.y * dt;
      // Try the full move, then slide along each axis (dropping the blocked component).
      let done = false;
      for (const [mx, my, kx, ky] of [[nx, ny, 1, 1], [nx, this.pos.y, 1, 0], [this.pos.x, ny, 0, 1]]) {
        const gNext = this.groundAt(mx, my, this.pos.z);
        if (gNext === null) continue;
        const stepLen = Math.hypot(mx - this.pos.x, my - this.pos.y) || 1e-6;
        // Too steep to climb.
        if (this.onGround && gNext - this.pos.z > 0.12 + stepLen * 1.25) continue;
        // Ledge guard: walking won't take you off a big drop (look a little ahead); jumping will.
        if (this.onGround) {
          const ux = (mx - this.pos.x) / stepLen, uy = (my - this.pos.y) / stepLen;
          const ok = this.surf(mx + ux * 0.9, my + uy * 0.9).filter((h) => h <= this.pos.z + 1.1);
          const ahead = Math.max(...ok, -50);
          if (this.dive) { if (gNext < this.pos.z - 4) continue; }   // (belly-sliding: down steep slopes, but not off a cliff)
          else if (gNext < this.pos.z - 2.5 || ahead < this.pos.z - 2.5) continue;
        }
        {
          this.pos.x = mx; this.pos.y = my; this.hv.x *= kx; this.hv.y *= ky; done = true; break;
        }
      }
      if (!done) { this.hv.x *= 0.2; this.hv.y *= 0.2; if (this.dive?.ground) this.endDive(); }   // (a slide ends against a wall)
      moving = done && (fwd !== 0 || strafe !== 0);
    }
    if (this.onGround && depth > 0.3 && hsp > 7.5 && Math.random() < dt * 0.12) { this.tripNext = true; }
    // Sliding: carried along faster than his feet are going (after a landing).
    const sliding = this.onGround && hsp > 1.4 && (this.skidT > 0 || !!this.dive);
    this.sliding = sliding;
    // Belly-slide: skidding fast down a steep snowy slope, he flops
    // onto his tummy and toboggans; he pops back up when he slows.
    {
      const fast = Math.hypot(this.hv.x, this.hv.y);
      const want = sliding && fast > 7 && this.L.slopeAt(this.pos.x, this.pos.y) > 0.3;
      this.belly = want || !!this.dive ? true : this.belly && sliding && fast > 2.2;
    }
    if (sliding) {
      this.slideDist = (this.slideDist ?? 0) + hsp * dt;
      if (this.slideDist > 0.3) { this.slideDist = 0; this.onSlide?.(this.pos.x, this.pos.y, this.pos.z, Math.atan2(this.hv.y, this.hv.x), hsp); }
    }
    // Vertical: gravity toward the highest surface underfoot.
    const g = Math.max(-5, ...this.surf(this.pos.x, this.pos.y).filter((h) => h <= this.pos.z + 1.1));
    // The jump button: get up from a slide, dive from the air, or jump.
    if (this.pressJump) {
      this.pressJump = false;
      if (this.dive) { this.endDive(); this.holdBlock = true; }
      else if (this.jumpAction === 'slide' && this.crouchT === 0) this.startDive();
      else this.jumpQueued = true;
    }
    // Jumping: a quick crouch to wind up (under a tenth of a second), then the spring.
    if (((k.has('Space') && !this.holdBlock) || this.jumpQueued) && this.onGround && this.crouchT === 0 && !this.dive) this.crouchT = 0.075;
    this.jumpQueued = false;
    if (this.crouchT > 0) {
      this.crouchT = Math.max(0, this.crouchT - dt);
      if (this.crouchT === 0 && this.onGround) { this.vz = 7.5; this.onGround = false; this.onJump?.(); }
    }
    // On touch, the camera drifts round behind him while he walks forward.
    if (this.touchMode && moving && fwd > 0.2 && performance.now() - this.lastLook > 700) {
      const d = Math.atan2(Math.sin(this.heading - this.yaw), Math.cos(this.heading - this.yaw));
      this.yaw += d * Math.min(1, dt * 1.4 * fwd);
    }
    this.vz -= 22 * dt;
    this.pos.z += this.vz * dt;
    let hardLanding = false;
    if (this.pos.z <= g) {
      this.pos.z = g; this.vz = 0; this.onGround = true;
      if (!wasOnGround && vzBefore < -4) this.onLand?.(this.pos.x, this.pos.y, g, -vzBefore);
      if (!wasOnGround && vzBefore < -2) { this.rig.land(-vzBefore); this.camShake = Math.max(this.camShake ?? 0, Math.min(1, (-vzBefore - 4) / 10)); }
      if (!wasOnGround && this.dive) {
        // Landing a dive: onto his tummy and away, never slower than a good shove.
        this.dive.ground = true; this.dive.t = 0;
        const hs = Math.hypot(this.hv.x, this.hv.y), dir = hs > 0.5 ? Math.atan2(this.hv.y, this.hv.x) : this.heading, ns = Math.max(hs, 6.5);
        this.hv.x = Math.cos(dir) * ns; this.hv.y = Math.sin(dir) * ns;
        this.onLand?.(this.pos.x, this.pos.y, g, Math.max(4.5, -vzBefore));
      } else if (!wasOnGround) {
        const hs = Math.hypot(this.hv.x, this.hv.y), dd = this.snowAt(this.pos.x, this.pos.y);
        this.skidT = Math.min(0.7, 0.15 + hs * 0.035);
        // Speed and depth decide: packed snow skids; deep powder at speed trips him.
        if (dd > 0.15 && hs > 4.5 && Math.random() < Math.min(0.95, (hs - 4.5) / 4 + (dd - 0.15) * 2.5)) hardLanding = true;
      }
      // Falling too fast always knocks him over.
      // (A dive lands on his tummy, which takes a much bigger drop.)
      if (!wasOnGround && vzBefore < (this.dive ? -17 : -11)) hardLanding = true;
    }
    else if (this.onGround && this.vz <= 0 && this.pos.z - g < (this.dive?.ground ? 0.7 + Math.hypot(this.hv.x, this.hv.y) * dt * 3 : 0.7)) { this.pos.z = g; this.vz = 0; } // walking down slopes and stairs (and belly-sliding down steep ones)
    else this.onGround = false;

    const moved = Math.hypot(this.pos.x - x0, this.pos.y - y0);
    if (moved > 0) this.onMove?.(this.pos.x, this.pos.y, this.pos.z, this.heading, moved);
    if (hardLanding) { this.endDive(); this.vzLanding = vzBefore; this.stumble(vzBefore < -11 ? 'fall' : 'trip'); this.vzLanding = 0; return; }
    if (this.tripNext) { this.tripNext = false; this.stumble('trip'); return; }

    // Model: its face points along three.js +z, so turn it to the heading.
    // His feet sink to the bottom of his own footprints.
    const rootZ = this.pos.z + depth * 0.15;
    this.model.position.copy(V(this.pos.x, this.pos.y, rootZ));
    this.model.rotation.y = this.heading + Math.PI / 2;
    // His acceleration, along his heading and to his left (lightly smoothed): he leans into it.
    if (dt > 0) {
      const ax = (this.hv.x - this.prevHv.x) / dt, ay = (this.hv.y - this.prevHv.y) / dt, ch = Math.cos(this.heading), sh = Math.sin(this.heading);
      const kA = Math.min(1, dt * 12);
      this.acc.f += (ax * ch + ay * sh - this.acc.f) * kA;
      this.acc.l += (-ax * sh + ay * ch - this.acc.l) * kA;
    }
    this.prevHv.x = this.hv.x; this.prevHv.y = this.hv.y;
    // Snow settles on him while he stands still; when he sets off, he shakes it off.
    const snowfall = this.wind?.snowfall ?? 0.5;
    if (!moving) this.rig.snow = Math.min(1, this.rig.snow + dt * (0.01 + 0.05 * snowfall));
    else if (this.rig.snow > 0.18 && this.rig.shakeT === 0) { this.rig.shakeT = 0.7; this.onShake?.(this.pos.x, this.pos.y, this.pos.z, this.rig.snow); }
    if (this.rig.shakeT > 0) this.rig.snow = Math.max(0, this.rig.snow - dt * 2.2);
    else if (moving) this.rig.snow = Math.max(0, this.rig.snow - dt * 0.05);
    if (this.belly && this.onGround && hsp > 1) { const deep = this.snowAt(this.pos.x, this.pos.y); if (deep > 0.03) { this.rig.caked.press(this.rig.caked.lying, DOWN, 0.75, deep); this.rig.snowedOn(); } }   // (on his front, on his front)
    this.rig.wearSnow(dt, hsp);
    // Snow clumps on his feet in powder.
    this.rig.footSnow = Math.max(0, Math.min(1, (this.rig.footSnow ?? 0) + dt * (moving && depth > 0.3 ? 0.25 * depth : -0.12)));
    this.breathT = (this.breathT ?? 1) - dt;
    if (this.breathT <= 0) { this.breathT = 2.2 + Math.random() * 1.2; this.onBreath?.(this.rig.mouthWorld(), this.heading); }
    this.rig.animate(dt, {
      moving: hsp > 0.4 && !this.sliding, run, onGround: this.onGround, slide: this.sliding ? Math.min(1, hsp / 6) : 0,
      speed: hsp, vx: this.hv.x, vy: this.hv.y, vz: this.vz, heading: this.heading, pos: this.pos, rootZ, depth, look: this.turnLook,
      accF: this.acc.f, accL: this.acc.l, crouch: this.crouchT > 0 ? 1 : 0, ground: this.footGround, mood: this.mood, belly: this.belly ? 1 : 0, onIce: false, throwT: -1, quirks: true,
      lay: this.belly || this.rig.S?.belly.v > 0.01 ? this.bellyLay(dt, hsp, depth) : null,
    });
    this.vel.set(this.hv.x, this.vz, -this.hv.y);
    if (this.wind) this.rig.updateWind(dt, this.wind.vec, this.vel, this.wind.gust, rootZ);

    this.updateCamera(dt);
  }

  // ---------- tumbles ----------
  // reason: 'fall' (landed too hard) or 'trip'. vz: how fast he's going up (m/s; down, less than 0), off his skis.
  stumble(reason, vz = null) {
    if (this.tumble) return;
    this.dive = null;
    const skiing = !!this.ride;
    if (this.ride) { const r = this.ride; this.ride = null; r.thrown?.(reason); }
    const sp = Math.hypot(this.hv.x, this.hv.y);
    const v = Math.max(4.5, sp * 0.95), dirT = sp > 0.5 ? Math.atan2(this.hv.y, this.hv.x) : this.heading;
    this.heading = dirT;
    // A physical fall (ragdoll.js): his body carries on as a body does. Tripped, a foot catches and
    // he pitches over it; from too high, his legs fold under him.
    // (On a slope he goes on down it: started off level, he'd sail out over the snow as it dropped away below him.)
    const drop = this.onGround ? Math.min(0, this.vzLanding ?? 0) : Math.min(0, this.vz), hard = reason === 'fall' && drop < -8;
    const e = 0.4, cx = Math.cos(dirT), cy = Math.sin(dirT), along = (this.L.terrainHeight(this.pos.x + cx * e, this.pos.y + cy * e) - this.L.terrainHeight(this.pos.x - cx * e, this.pos.y - cy * e)) / (2 * e) * v;
    const vy = vz ?? (hard ? drop : this.onGround ? along : 0);
    this.rig.quirk = null; this.rig.shakeT = 0;
    this.rag ??= new Ragdoll(this.rig);
    this.rag.mu = 1 + Math.min(0.6, this.snowAt(this.pos.x, this.pos.y));
    this.rag.g = skiing ? SKI_G : 9.81;   // (off his skis he falls as fast as he does on them)
    this.ragGround(true);
    this.model.position.copy(V(this.pos.x, this.pos.y, this.pos.z)); this.model.updateMatrixWorld(true);
    // (Off his skis at speed he goes head over heels, and round a bit too.)
    const over = skiing ? Math.min(SPIN, v * 0.45) : 0, spin = over > 3 ? new THREE.Vector3(-cy * over, (Math.random() - 0.5) * over, -cx * over) : null;
    this.tumble = { t: 0, reason, furrow: 0, rested: false };
    this.rag.start({ vel: new THREE.Vector3(cx * v, vy, -cy * v), ground: this.ragGround(), trip: !hard, push: null, spin, pose: 'brace',
      fromGravity: hard && !skiing ? 22 : null, give: hard ? 0.15 : null,
      onImpact: (c, speed) => { this.rig.caked.dust(SPRAY); this.rig.snowedOn(); this.onTumbleImpact?.(c.x, -c.z, this.pos.z, speed); } });
    this.onTumble?.(reason);
  }

  // Out of a tumble at once, wherever it's got to (he's about to be put somewhere else).
  cutTumble() {
    if (!this.tumble) return;
    this.rag.handBack(); this.rig.endFlop();
    this.tumble = null; this.lay = null;
    this.model.quaternion.set(0, 0, 0, 1);
  }

  // The ground for the ragdoll (three.js coordinates: (x, z) -> height), into the powder a little
  // way. Looked up at the corners of 20 cm squares, once a frame, and smooth in between: in steps, each
  // would kick him upward as he slid into it. fresh: start a new frame's lookups.
  ragGround(fresh = false) {
    if (fresh || !this.ragG) {
      const cache = new Map(), S = 0.2;
      const at = (i, j) => {
        const k = i * 1000003 + j; let h = cache.get(k);
        if (h === undefined) { const x = i * S, y = -j * S; const f = this.L.flowAt?.(x, y).up ?? 0;   // (snow that has come down bears him up: he's rolled along on top of it, not under it)
          h = (this.L.lyingAt ?? this.L.terrainHeight)(x, y) + this.snowAt(x, y) * (0.5 + 0.45 * Math.min(1, Math.max(0, f) / 0.4)); cache.set(k, h); }
        return h;
      };
      this.ragG = (x, z) => {
        const i = Math.floor(x / S), j = Math.floor(z / S), u = x / S - i, v = z / S - j;
        return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
      };
    }
    return this.ragG;
  }
  // Got up in the middle of a tree (or a post, or a boulder)? Out beside it, the nearest way: in there, he couldn't take a step.
  clearOf() {
    const P = this.pos, free = (x, y) => this.groundAt(x, y, this.L.terrainHeight(P.x, P.y)) !== null; if (free(P.x, P.y)) return;
    for (let r = 0.2; r < 5; r += 0.2) for (let k = 0; k < 16; k++) { const a = this.heading + (k * Math.PI) / 8, x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r; if (free(x, y)) { P.x = x; P.y = y; return; } }
  }
  // Is he up against a tree (or a boulder) at (x, y)?
  inTree(x, y, z) { for (const t of this.L.obstaclesNear(x, y)) if (z < t.z + t.h && Math.hypot(x - t.x, y - t.y) < t.trunk + 0.4) return true; return false; }

  // A ragdoll tumble, each frame: the simulation, his model posed from it, and the game's view of
  // him (where he is, the trail he ploughs, the print he leaves) until he's back on his feet.
  updateTumble(dt) {
    const T = this.tumble, R = this.rag;
    T.t += dt;
    const before = R.c.clone(), flow = this.L.flowAt?.(this.pos.x, this.pos.y);
    // (A slide takes him along, rolling him over, and won't let him up till it's done with him.)
    if (flow?.h > 0.15) { const k = Math.min(1, flow.h / 0.6), s = Math.hypot(flow.u, flow.v); R.carry(flow.u, -flow.v, s * 0.12 * Math.sin(T.t * 7), Math.min(1, dt * 5 * k)); T.swept = (T.swept ?? 0) + s * dt; if (s > 2 && R.stage === 'lie') R.stageT = 0; }
    this.ragGround(true); R.ground = this.ragGround();
    R.step(dt);
    // Trees stop him (the ragdoll knows only the ground).
    // If his middle has gone into something, the whole of him goes back, his slide stopped.
    const cx = R.c.x, cy = -R.c.z;
    if (this.inTree(cx, cy, this.pos.z) && !this.inTree(before.x, -before.z, this.pos.z)) {
      const dx = before.x - R.c.x, dz = before.z - R.c.z;
      for (let i = 0; i < R.p.length; i++) { R.p[i].x += dx; R.p[i].z += dz; R.q[i].x = R.p[i].x; R.q[i].z = R.p[i].z; }
      R.c.x += dx; R.c.z += dz;
    }
    R.apply();
    // Snow sticks to whatever of him has touched it: more, the harder; and further round him, the deeper it is.
    { const deep = this.snowAt(R.c.x, -R.c.z), c = this.rig.caked; if (!R.driven) R.marks((i, v) => c.press(c.points[i], DOWN, Math.min(0.96, 0.66 + v * 0.035), deep)); this.rig.snowedOn(); }
    // Where he is: over his middle (the camera follows that).
    const { up } = R.axes();
    const hd = new THREE.Vector3(up.x, 0, up.z);
    if (hd.lengthSq() > 1e-4) hd.normalize();
    const px = R.c.x, py = -R.c.z, g = this.ragGround()(R.c.x, R.c.z);
    this.pos.x = px; this.pos.y = py; this.pos.z = (this.L.lyingAt ?? this.L.terrainHeight)(px, py);
    const sp = Math.hypot(R.c.x - before.x, R.c.z - before.z) / Math.max(dt, 1e-3);
    // The groove he ploughs sliding on his front, and the print where he stops. (The game's
    // trail hooks take his feet and heading, his body lying 1.1 m ahead of them.)
    const lying = R.stage === 'down' || R.stage === 'lie';
    const heading = Math.atan2(-hd.z, hd.x), fx = px - Math.cos(heading) * 1.1, fy = py - Math.sin(heading) * 1.1;
    if (lying && R.bodyTouch && sp > 0.3) {
      T.furrow += sp * dt;
      if (T.furrow > 0.15) { T.furrow = 0; this.onTumbleSlide?.(fx, fy, this.pos.z, heading, sp); }
    }
    if (!T.rested && R.stage === 'lie') { T.rested = true; this.onTumbleRest?.(fx, fy, this.pos.z, heading); }
    void g;
    if (!R.active) {
      // Up again: back to his own feet, facing the way he got up facing.
      const st = R.standing();
      R.handBack(); this.rig.endFlop();
      this.pos.x = st.x; this.pos.y = -st.z; this.clearOf();
      this.pos.z = this.L.terrainHeight(this.pos.x, this.pos.y);
      this.heading = Math.atan2(-Math.cos(st.yaw), Math.sin(st.yaw));
      this.hv.x = this.hv.y = 0; this.vz = 0; this.tumble = null; this.lay = null;
      this.model.quaternion.set(0, 0, 0, 1);
      this.model.position.copy(V(this.pos.x, this.pos.y, this.pos.z));
      this.model.rotation.y = this.heading + Math.PI / 2;
      const r = Math.random();
      if (r < 0.45) { this.rig.shakeT = 0.7; this.onShake?.(this.pos.x, this.pos.y, this.pos.z, 0.8); }
      else this.rig.startQuirk(r < 0.75 ? 'brush' : 'dizzy');
      this.rig.caked.shed(0.85); this.rig.snowedOn();
      this.onGetUp?.();
    }
    this.lay = null;
    this.onGround = true;
    this.vel.set(sp * hd.x, 0, sp * hd.z);
    if (this.wind) this.rig.updateWind(dt, this.wind.vec, this.vel, this.wind.gust, this.pos.z);
    this.updateCamera(dt);
  }

  updateCamera(dt) {
    // Camera: behind and above, kept above the ground. It looks a little ahead of him the way
    // he's going, eases out into a wider, lower framing when he's been standing a while, chases
    // him closer and lower on skis, and gives a little shake on hard landings.
    const k = Math.min(1, dt * 2.5), cs = (this.camS ??= { lx: 0, ly: 0, rest: 0, ski: 0, tilt: 0 });
    // (lookBack: from in front of him, low, looking back up the hill at what's coming; or, with proud, at him.)
    const yaw0 = this.yaw; cs.back = this.snapCamera ? this.lookBack ?? 0 : clamp((cs.back ?? 0) + Math.sign((this.lookBack ?? 0) - (cs.back ?? 0)) * dt * 1.5, 0, 1);
    const back = cs.back * cs.back * (3 - 2 * cs.back); if (back) this.yaw += Math.PI * back;
    const hs = Math.hypot(this.hv.x, this.hv.y), lead = Math.min(2.4, hs * 0.3);
    cs.lx += ((hs > 0.3 ? (this.hv.x / hs) * lead : 0) - cs.lx) * k;
    cs.ly += ((hs > 0.3 ? (this.hv.y / hs) * lead : 0) - cs.ly) * k;
    this.stillT = hs < 0.3 && this.onGround ? (this.stillT ?? 0) + dt : 0;
    cs.rest += ((this.stillT > 3 ? 1 : 0) - cs.rest) * Math.min(1, dt * 0.6);
    cs.ski += ((this.ride ? 1 : 0) - cs.ski) * Math.min(1, dt * 2);
    // (Skiing down something steep, higher, as the course asks: how much the ground falls away the way it's looking.)
    const T = this.ride ? this.L.tiltAt?.(this.pos.x, this.pos.y) ?? this.L.course.camera?.tilt ?? 0 : 0, down = (d) => this.L.terrainHeight(this.pos.x + Math.cos(this.yaw) * d, this.pos.y + Math.sin(this.yaw) * d);
    cs.tilt += ((T && T * Math.max(0, Math.atan((down(-3) - down(9)) / 12))) - cs.tilt) * k;
    // Frame the tucked body instead of the space above the skier.
    cs.focus = (cs.focus ?? 0) + ((this.ride && this.grabFocus ? 1 : 0) - (cs.focus ?? 0)) * (1 - Math.exp(-8 * dt));
    // (Somebody small: lower, and nearer.)
    const wee = 1 - this.rig.size, lookH = (2.2 - 0.64 * cs.focus - 0.3 * cs.rest) * (1 - 0.5 * wee), baseDist = this.dist, basePitch = this.pitch;
    this.dist = baseDist * (1 - 0.45 * wee) * (1 + 0.15 * cs.rest - 0.38 * cs.ski);
    // (lookUp: something to see in the sky.)
    cs.up = this.snapCamera ? this.lookUp ?? 0 : (cs.up ?? 0) + ((this.lookUp ?? 0) - (cs.up ?? 0)) * Math.min(1, dt * 2.2);
    this.pitch = basePitch - 0.08 * cs.rest - 0.1 * cs.ski + cs.tilt - 0.3 * cs.up;
    // The faster he skis, the wider the view (and the nearer the camera, to match); on a wall, it leans
    // with him; down a steep place it looks down the hill, not out over it.
    const skiing = cs.ski * (this.ride ? 1 : 0), fast = Math.max(0, Math.min(1, (hs - 9) / 23));
    cs.fast = (cs.fast ?? 0) + (fast * skiing - (cs.fast ?? 0)) * Math.min(1, dt * 2);
    cs.lean = (cs.lean ?? 0) + ((this.lean ?? 0) * skiing - (cs.lean ?? 0)) * Math.min(1, dt * 4);
    this.dist *= 1 - 0.2 * cs.fast - 0.14 * cs.focus;
    const fov = (this.baseFov ?? 60) + 20 * cs.fast;
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    cs.steep = (cs.steep ?? 0) + ((this.L.layers && hs > 3 ? Math.max(0, Math.min(0.8, -this.vz / hs)) * skiing : 0) - (cs.steep ?? 0)) * Math.min(1, dt * 1.5);
    this.pitch += 0.5 * cs.steep;
    // (Down among snow that's come down with him: from higher up, or what's heaped round him hides him.)
    cs.heaped = (cs.heaped ?? 0) + ((this.tumble && this.L.lyingAt ? 1 : 0) - (cs.heaped ?? 0)) * Math.min(1, dt * 2.5); this.pitch += 0.55 * cs.heaped; this.dist *= 1 - 0.12 * cs.heaped;
    const him = this.proud ? 1 : 0; if (back) { this.pitch += (-0.42 + 0.46 * him - this.pitch) * back; this.dist *= 1 + 0.3 * back; }
    const target = V(this.pos.x + cs.lx, this.pos.y + cs.ly, this.pos.z + lookH - 1.3 * cs.steep + (3 - 2.7 * him) * back - 1.3 * cs.heaped + 1.5 * cs.up);
    // Pull the camera in front of any ground between it and Chuck, or swing it up over that first,
    // so it doesn't end up in his fur.
    const tx0 = this.pos.x + cs.lx * 0.5, ty0 = this.pos.y + cs.ly * 0.5, tz0 = this.pos.z + lookH;
    const clearFrac = (pitch) => {
      const cx = this.pos.x - Math.cos(this.yaw) * Math.cos(pitch) * this.dist;
      const cy = this.pos.y - Math.sin(this.yaw) * Math.cos(pitch) * this.dist;
      const cz = tz0 + Math.sin(pitch) * this.dist;
      let f = 1;
      for (let s = 1; s <= 24; s++) {
        const u = s / 24, x = tx0 + (cx - tx0) * u, y = ty0 + (cy - ty0) * u, z = tz0 + (cz - tz0) * u;
        if (this.blocksCamera(x, y, z)) { f = Math.max(0.12, (s - 1.5) / 24); break; }
      }
      return { f, cx, cy, cz };
    };
    let best = clearFrac(this.pitch);
    for (const lift of [0.35, 0.7, 1.1]) {
      if (best.f > 0.6) break;
      const alt = clearFrac(Math.min(1.35, this.pitch + lift));
      if (alt.f > best.f + 0.15) best = alt;
    }
    const { f, cx, cy, cz } = best;
    const fx = tx0 + (cx - tx0) * f, fy = ty0 + (cy - ty0) * f;
    let fz = tz0 + (cz - tz0) * f;
    { const r = this.L.roofAt(fx, fy); if (r !== null && fz < r + 5) fz = Math.min(fz, r - 0.8); }
    fz = Math.max(fz, (this.L.lyingAt ?? this.L.terrainHeight)(fx, fy) + 1.2 + 1.3 * Math.min(1, Math.max(0, this.L.flowAt?.(fx, fy).up ?? 0) / 0.5));   // (over a slide's heaps, clear of the loose snow on top of them too: pack.js)
    const want = V(fx, fy, fz);
    // (camHold: it stays up here, at least this high, watching him drop out of reach.)
    if (this.camHold != null && !this.snapCamera) { want.copy(cs.held ??= this.camPos.clone()); want.y = Math.max(want.y, this.camHold); } else cs.held = null;
    if (this.snapCamera) { this.camPos.copy(want); this.snapCamera = false; }
    this.camPos.lerp(want, Math.min(1, dt * 10));
    this.dist = baseDist; this.pitch = basePitch; this.yaw = yaw0;       // (the player's own zoom and tilt stay theirs)
    this.camera.position.copy(this.camPos);
    if (this.camShake > 0) {
      const a = STEADY?.matches ? 0 : this.camShake * 0.12, t = performance.now() / 1000;
      this.camera.position.x += Math.sin(t * 47) * a; this.camera.position.y += Math.sin(t * 61 + 1) * a;
      this.camShake = Math.max(0, this.camShake - dt * 3);
    }
    this.camera.lookAt(target);
    if (Math.abs(cs.lean) > 1e-3) this.camera.rotateZ(cs.lean);
  }
}
