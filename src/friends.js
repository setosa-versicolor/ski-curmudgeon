// Friends, on other screens: the line to them, by way of the relay (relay/worker.js), and where each of them is.
//
// Everybody skis their own Chuck, here, at once; and says where he is SAYS times a second. What's heard from the others is
// a little old by the time it gets here, so it's carried on to now from how fast they were going (Follow), and whatever
// that got wrong is eased out over the next moments, not jumped.
//
// One of them has the Hoos on their machine as well, and whatever's after everybody; and says where all that is (guests.js: World, below).
//
// Everyone goes by the relay's clock: how far off it this one is gets worked out from how long it takes to answer.
import { clamp, wrap } from './util3d.js';

const RELAY = 'wss://ski-curmudgeon-relay.johnston-thayer.workers.dev';
export const SAYS = 15;
const ASK = 20000, AGAIN = [500, 1000, 2000, 4000, 8000];   // (ms: how often the clock's asked for; and how long before trying again, when the line drops)
const LETTERS = 'abcdefghjkmnpqrstuvwxyz';   // (no i, l or o: they get read out)
const any = (n, from) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => from[v % from.length]).join('');
export const newRoom = () => any(6, LETTERS);
export const isRoom = (code) => /^[a-z]{6}$/.test(code ?? '');

export class Friends {
  // on: { who(room): who's there and what's going on, whenever it changes; at(bytes): where somebody is, and the like; line(how): 'on', 'off' (trying again), 'full' }
  // me: { key: who he was here before, if he was; keep(key): it's to be remembered; at: which course he's on; alone: by himself }
  constructor(code, name, who, on, relay = RELAY, me = {}) {
    Object.assign(this, { code, name, who, on, relay, me }); this.page = any(16, LETTERS); this.known(/^[a-z]{24}$/.test(me.key ?? '') ? me.key : null); this.slot = null; this.room = null; this.asked = []; this.skew = null; this.tries = 0; this.shut = false; this.steady = false;
    this.seen = () => { if (!document.hidden && !this.shut) { if (!this.open) this.join(); else this.ask(); } };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.seen);
    this.asking = setInterval(() => { if (!globalThis.document?.hidden) this.ask(); }, ASK); this.join();
  }
  known(key) { this.key = key ?? any(24, LETTERS); this.me.keep?.(this.key); }
  get open() { return this.ws?.readyState === 1; }
  // The relay's clock (ms).
  get now() { return Date.now() + (this.skew ?? 0); }

  join() {
    clearTimeout(this.wait); if (this.shut || this.ws?.readyState === 0 || this.open) return;
    const ws = this.ws = new WebSocket(`${this.relay}/room/${this.code}?key=${this.key}&name=${encodeURIComponent(this.name)}&who=${this.who}&page=${this.page}&stay=1${this.me.at ? `&on=${this.me.at}` : ''}${this.me.alone ? '&alone=1' : ''}`); ws.binaryType = 'arraybuffer';
    ws.onopen = () => { if (ws !== this.ws) return; for (let i = 0; i < 6; i++) setTimeout(() => { if (ws === this.ws) this.ask(); }, i * 180); };
    ws.onmessage = ({ data }) => { if (ws === this.ws) this.hear(data); };
    ws.onclose = (e) => {
      if (ws !== this.ws || this.shut) return; this.ws = null;
      if (e.code === 4001) { this.shut = true; clearInterval(this.asking); this.on.line('full'); return; }
      if (e.code === 4000 && e.reason === 'Elsewhere') this.known(null);   // (the same page open twice: that's two of them)
      this.on.line('off'); this.wait = setTimeout(() => this.join(), AGAIN[Math.min(this.tries++, AGAIN.length - 1)]);
    };
  }
  hear(data) {
    if (typeof data !== 'string') { this.on.at(data); return; }
    let m; try { m = JSON.parse(data); } catch { return; }
    if (m.t === 'hi') { this.slot = m.slot; this.tries = 0; this.on.line('on'); }
    else if (m.t === 'who') { this.skew ??= m.now - Date.now(); this.room = m; this.on.who(m); }
    else if (m.t === 'clock') this.told(m);
  }
  // (The quickest answer's the truest: the less time it was under way, the less there is to guess. Left alone in the middle of a race.)
  told({ c, now }) {
    const back = Date.now(), took = back - c; if (!(took >= 0 && took < 5000)) return;
    this.asked.push({ took, skew: now - (c + back) / 2 }); if (this.asked.length > 12) this.asked.shift();
    if (!this.steady) this.skew = this.asked.reduce((a, b) => (b.took < a.took ? b : a)).skew;
  }
  say(m) { if (this.open) this.ws.send(typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m)); }
  ask() { this.say({ t: 'clock', c: Date.now() }); }
  call(name) { this.name = name; this.say({ t: 'name', name }); }
  be(who) { this.who = who; this.say({ t: 'who', who }); }
  start() { this.say({ t: 'start' }); }
  // (points: where it's them that count.)
  home(n, time, points = null) { this.say({ t: 'home', n, time, ...(points === null ? null : { points }) }); }
  out(n) { this.say({ t: 'out', n }); }
  // They're all to go there; and he's on his way.
  take(id) { this.say({ t: 'course', id }); }
  moving() { this.say({ t: 'moving' }); }
  leave() { this.say({ t: 'bye' }); this.shut = true; clearInterval(this.asking); clearTimeout(this.wait); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.seen); this.ws?.close(1000); this.ws = null; }
}

// ---------- where somebody is, in bytes ----------
// The first is whose it is (the relay fills it in); then what he's up to; then numbers, in full (FULL) and roughly (ROUGH, in hundredths).
const FULL = ['t', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'h', 'flip', 'pitch', 'roll'], ROUGH = ['steer', 'tuck', 'lat', 'plough', 'skid'];
const SIZE = 2 + FULL.length * 4 + ROUGH.length + 2;
// (lost: he's in the avalanche, or down the crevasse.)
const LOST = [null, 'slide', 'gap'];
export function pack(p) {
  const v = new DataView(new ArrayBuffer(SIZE)); v.setUint8(1, (p.on ? 1 : 0) | (p.air ? 2 : 0) | (p.pole != null ? 4 : 0) | (LOST.indexOf(p.lost ?? null) << 3)); let o = 2;
  for (const k of FULL) { v.setFloat32(o, p[k] ?? 0, true); o += 4; }
  for (const k of ROUGH) v.setInt8(o++, Math.round(clamp(p[k] ?? 0, -1.27, 1.27) * 100));
  v.setUint8(o++, Math.round(clamp(p.airT ?? 0, 0, 10) * 25)); v.setUint8(o, Math.round(clamp(p.pole ?? 0, 0, 2.5) * 100)); return v.buffer;
}
// (null: it's not to be made sense of.)
export function unpack(bytes) {
  if (bytes.byteLength !== SIZE) return null; const v = new DataView(bytes), how = v.getUint8(1), p = { slot: v.getUint8(0), on: !!(how & 1), air: !!(how & 2), lost: LOST[(how >> 3) & 3] ?? null }; let o = 2;
  for (const k of FULL) { p[k] = v.getFloat32(o, true); o += 4; if (!(Math.abs(p[k]) < 1e5)) return null; }
  for (const k of ROUGH) p[k] = v.getInt8(o++) / 100;
  p.airT = v.getUint8(o++) / 25; p.pole = how & 4 ? v.getUint8(o) / 100 : null; return p;
}

// ---------- what else there is to say ----------
// The second byte says which; n: which race it's about.
//   world   the Hoos, whatever's after everybody (after: numbers, AFTER of them), which walls and trees have gone (falls), and which doors: from whoever has them
//   bump    somebody's run into somebody: to (their place; a Hoo's is HOO more), which way (nx, ny), how much faster it leaves them going (dv), how hard; over: they're down; flat: he landed on them
//   gone    walls and trees (falls), as soon as they go
//   ready   whether they've got everyone who's there drawn, and are looking (yes); n: who that was, near enough (lobby.js)
//   score   how many points they have so far, where it's points that count
export const AFTER = 14, HOO = 16;
const KIND = { world: 0x81, bump: 0x82, gone: 0x83, ready: 0x85, score: 0x86 }, HEAD = 12 + AFTER * 4, EACH = 5 + SIZE;
export function tell(kind, m) {
  const v = new DataView(new ArrayBuffer(kind === 'world' ? HEAD + EACH * m.hoos.length : kind === 'bump' ? 22 : kind === 'score' ? 8 : 6)); v.setUint8(1, KIND[kind]); v.setUint8(2, m.n & 255);
  if (kind === 'score') v.setUint32(4, m.points, true); if (kind === 'gone') v.setUint16(4, m.falls, true); if (kind === 'ready') v.setUint8(3, m.yes ? 1 : 0);
  if (kind === 'bump') { v.setUint8(3, m.to); v.setUint8(4, (m.over ? 1 : 0) | (m.flat ? 2 : 0)); ['nx', 'ny', 'dv', 'hard'].forEach((k, i) => v.setFloat32(6 + i * 4, m[k] ?? 0, true)); }
  if (kind === 'world') {
    v.setUint8(3, m.term & 255); v.setFloat32(4, m.t, true); v.setUint16(8, m.falls, true); v.setUint8(10, m.doors); v.setUint8(11, m.hoos.length); for (let i = 0; i < AFTER; i++) v.setFloat32(12 + i * 4, m.after[i] ?? 0, true);
    m.hoos.forEach((h, i) => { const o = HEAD + EACH * i; new Uint8Array(v.buffer).set(new Uint8Array(pack({ ...h, t: m.t })), o + 5); v.setUint8(o, h.i); v.setFloat32(o + 1, h.finished ?? 0, true); });
  }
  return v.buffer;
}
// → { kind, slot, … }. (null: it's where somebody is, or nothing to be made sense of.)
export function told(bytes) {
  if (bytes.byteLength < 6 || bytes.byteLength === SIZE) return null; const v = new DataView(bytes), kind = Object.keys(KIND).find((k) => KIND[k] === v.getUint8(1)), size = bytes.byteLength, m = { kind, slot: v.getUint8(0) }; if (!kind) return null;
  m.n = v.getUint8(2); if (kind === 'score') { if (size !== 8) return null; m.points = v.getUint32(4, true); return m; } if (kind === 'gone') { m.falls = v.getUint16(4, true); return m; } if (kind === 'ready') { m.yes = v.getUint8(3) === 1; return m; }
  if (kind === 'bump') { if (size !== 22) return null; m.to = v.getUint8(3); m.over = !!(v.getUint8(4) & 1); m.flat = !!(v.getUint8(4) & 2); ['nx', 'ny', 'dv', 'hard'].forEach((k, i) => { m[k] = v.getFloat32(6 + i * 4, true); }); return Math.hypot(m.nx, m.ny) < 1.1 && m.dv >= 0 && m.dv < 40 && m.hard >= 0 && m.hard < 80 ? m : null; }
  if (size < HEAD || size !== HEAD + EACH * v.getUint8(11)) return null; Object.assign(m, { term: v.getUint8(3), t: v.getFloat32(4, true), falls: v.getUint16(8, true), doors: v.getUint8(10), after: Array.from({ length: AFTER }, (_, i) => v.getFloat32(12 + i * 4, true)), hoos: [] }); if (![m.t, ...m.after].every(Number.isFinite)) return null;
  for (let o = HEAD; o < size; o += EACH) { const p = unpack(bytes.slice(o + 5, o + EACH)); if (!p) return null; p.slot = v.getUint8(o); p.finished = v.getFloat32(o + 1, true) || null; m.hoos.push(p); }
  return m;
}

// ---------- and where he'll have got to since ----------
const FAR = 0.45;          // no guessing further ahead than this (s): then he's left where he'd be
const FALL = 16;           // how fast he falls (skis.js's AIR_G)
const EASE = 9, JUMP = 7;  // how quickly a wrong guess is put right; and one so far out (m) that he's simply put where he is
export class Follow {
  // ground: how high the snow is at (x, y).
  constructor(ground) { this.ground = ground; this.last = null; this.off = { x: 0, y: 0, z: 0, h: 0, flip: 0 }; this.rate = { h: 0, flip: 0, ax: 0, ay: 0 }; }
  // Heard from him. (t: now, as p.t has it.)
  heard(p, t) {
    const was = this.last; if (was && p.t <= was.t) return;   // (old news)
    const shown = was ? this.at(t) : null, dt = was ? p.t - was.t : 9, near = dt < 0.3 && was.on && p.on, R = this.rate;
    R.h = near ? clamp(wrap(p.h - was.h) / dt, -9, 9) : 0; R.flip = near && p.air && was.air ? clamp((p.flip - was.flip) / dt, -9, 9) : 0;
    const curve = near && !p.air && !was.air; R.ax = curve ? clamp((p.vx - was.vx) / dt, -20, 20) : 0; R.ay = curve ? clamp((p.vy - was.vy) / dt, -20, 20) : 0;
    this.last = p; for (const k in this.off) this.off[k] = 0; if (!shown) return;
    const is = this.at(t), o = this.off; o.x = shown.x - is.x; o.y = shown.y - is.y; o.z = shown.z - is.z; o.h = wrap(shown.h - is.h); o.flip = wrap(shown.flip - is.flip);
    if (Math.hypot(o.x, o.y, o.z) > JUMP) for (const k in o) o[k] = 0;
  }
  ease(dt) { const k = Math.exp(-dt * EASE); for (const q in this.off) this.off[q] *= k; }
  // Where he is at t. (null: not a word from him yet.)
  at(t) {
    const p = this.last; if (!p) return null; const { off, rate, ground } = this, late = t - p.t, a = clamp(late, 0, FAR), going = late < FAR * 2 ? 1 : 0;
    const x = p.x + p.vx * a + rate.ax * a * a / 2, y = p.y + p.vy * a + rate.ay * a * a / 2, g = ground(x, y);
    const z = p.air ? Math.max(g, p.z + p.vz * a - FALL * a * a / 2) : p.z + (p.on ? Math.max(g - ground(p.x, p.y), -1.6 * Math.hypot(x - p.x, y - p.y) - FALL * a * a / 2 - 0.3) : 0);   // (over an edge he falls: he doesn't follow the rock down it)
    return { ...p, x: x + off.x, y: y + off.y, z: z + off.z, h: p.h + rate.h * a + off.h, flip: p.flip + rate.flip * a + off.flip, vx: p.vx * going, vy: p.vy * going, vz: p.vz * going, airT: p.airT + (p.air ? a : 0), pole: p.pole != null ? p.pole + a : null, late };
  }
}
