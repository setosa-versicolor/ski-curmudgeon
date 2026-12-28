// The music: one tune, dressed five ways (score.js), played by a band that follows the skiing. Each tune is
// a handful of sections, each recorded as three layers that fit together: the bed (bass, chords, a brush on
// a drum), the tune, and the band (drums and brass). The bed always plays. The tune joins in once he's off,
// the band the faster he goes. In the air it all drops away to a rumble, and it's back with a crash as he
// lands. If he falls the record winds down, and the band has something to say about it; crossing the line,
// it ends properly. Sections follow each other on the beat, each ringing on over the start of the next.
import { PRE, STING, TUNES } from './score.js';

const KEY = 'skicurmudgeon.music', LOUD = 0.82, OPEN = 18000;
const RATE = 32000;            // (unpacked at this many samples a second: a third less memory than usual, and nobody can hear it)
const AHEAD = 3;               // seconds before a section ends that the next is lined up
const TICK = 200, SOON = PRE + 0.04; // ms between looks at the clock; and the least notice a sound needs
const HUSH = 12;               // seconds after one fall when another gets no wah-wah-wah
const LATE = 2 ** (1 / 12);    // the end of a race: up a semitone, and that much quicker
const step = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// How loud each layer should be, how muffled it all is, and how loud altogether. s: see update().
export function levels(s) {
  if (s.done) return { bed: 0.75, tune: 0.35, band: 0, cut: 5000, all: 0.6 };
  if (s.rest) return { bed: 0.75, tune: 0, band: 0, cut: 1100, all: 0.5 };
  if (s.held) return { bed: 0.8, tune: 0, band: 0, cut: 2500, all: 0.8 };
  const up = s.air && s.airT > 0.35 ? step(0.35, 0.8, s.airT) : 0, dark = s.lamp == null ? 1 : 0.15 + 0.85 * step(0.05, 0.45, s.lamp);
  const band = Math.max(step(9, 19, s.v), s.race ? 0.4 : 0, s.danger ?? 0) * dark;
  return { bed: 1, tune: dark * (s.slip ? 0.6 : 1), band: band * (1 - 0.9 * up), cut: OPEN * (520 / OPEN) ** up, all: 1 - 0.15 * up };
}

export class Music {
  // sound: audio.js's (the same audio context, and its Sound switch). name: which tune.
  constructor(sound, name, { fetcher = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${r.status} ${u}`); return r.arrayBuffer(); }), timer = true } = {}) {
    Object.assign(this, { sound, name, T: TUNES[name], fetcher });
    try { this.on = localStorage.getItem(KEY) !== '0'; } catch { this.on = true; }
    this.raw = new Map(); this.bufs = new Map(); this.playing = []; this.now = {}; this.s = { rest: true, v: 0 };
    this.mode = 'off'; this.i = 0; this.next = 0; this.fellAt = -99;
    this.secs = (this.T.beats * 60) / this.T.bpm; this.bar = (this.T.bar * 60) / this.T.bpm;
    if (timer) this.timer = setInterval(() => this.tick(), TICK);   // (its own clock: behind a card the game draws nothing)
  }
  get key() { return this.T.key; }   // (the note it's all built on, Hz: for bells that ring along with it)
  get ctx() { return this.sound.ctx; }
  get live() { return this.on && this.sound.ready && !!this.out; }
  setOn(v) {
    this.on = v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private mode */ }
    if (!v) { this.stop(0.15); this.mode = 'off'; }
  }

  // ---------- the desk ----------
  wire() {
    const c = this.ctx; if (this.out || !c) return !!this.out;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(this.sound.master);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = OPEN; this.lp.Q.value = 0.6; this.lp.connect(this.out);
    this.side = c.createGain(); this.side.gain.value = LOUD; this.side.connect(this.sound.master);   // (endings and crashes: never muffled)
    this.stem = {}; for (const k of ['bed', 'tune', 'band']) { const g = this.stem[k] = c.createGain(); g.gain.value = 0; g.connect(this.lp); }
    return true;
  }
  // (Only told when it's changed enough to hear: these are asked every frame.)
  to(key, param, v, tc) { const was = this.now[key]; if (was !== undefined && Math.abs(v - was) < 0.02 * Math.max(0.05, Math.abs(was))) return; this.now[key] = v; param.setTargetAtTime(v, this.ctx.currentTime, tc); }

  // ---------- the records ----------
  files(sec) { return sec.includes('_') || sec === 'hit' ? [['all', `music/sting/${sec}-all.mp3?v=${STING}`]] : this.T.parts[sec].map((k) => [k, `music/${this.name}/${sec}-${k}.mp3?v=${this.T.v}`]); }
  // A section, unpacked and ready (or, for now, null). Kept packed for good; unpacked only while it's wanted.
  get(sec) {
    const b = this.bufs.get(sec); if (b) return b.ready ? b.parts : null;
    const e = { ready: false, parts: {} }; this.bufs.set(sec, e);
    const OC = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
    Promise.all(this.files(sec).map(async ([k, url]) => {
      if (!this.raw.has(url)) this.raw.set(url, await this.fetcher(url));
      const data = this.raw.get(url).slice(0); let dec = this.ctx; try { dec = new OC(2, 1, RATE); } catch { /* as it comes, then */ }
      e.parts[k] = await new Promise((ok, no) => { const p = dec.decodeAudioData(data, ok, no); p?.then?.(ok, no); });
    })).then(() => { e.ready = true; }, () => { setTimeout(() => this.bufs.delete(sec), 4000); });   // (no signal: tried again in a while)
    return null;
  }
  // Before he sets off: what he'll set off to. (Nothing's heard till the first tap, but it can be ready for it.)
  warm() { if (this.on) { this.get(this.T.quiet); this.get(this.T.form[0]); } }
  forget() { const keep = new Set([...this.playing.map((p) => p.sec), this.order?.[this.i % this.order.length], `win_${this.name}`, `meh_${this.name}`, `fall_${this.name}`, 'hit', ...(this.cued ?? []), ...(this.s.rest || this.s.held ? [this.T.form[0]] : [])]); for (const [k, b] of this.bufs) if (b.ready && !keep.has(k)) this.bufs.delete(k); }

  // Sets a section going, its first beat at time t.
  play(sec, t, { rate = 1, side = false, gain = 1 } = {}) {
    const parts = this.get(sec); if (!parts) return null;
    const c = this.ctx, start = t - PRE / rate, late = Math.max(0, c.currentTime - start), p = { sec, t, end: t + this.secs / rate, rate, side, gain, src: [] };
    for (const [k, buffer] of Object.entries(parts)) {
      const n = c.createBufferSource(), g = c.createGain(); n.buffer = buffer; n.playbackRate.value = rate; g.gain.value = gain;
      n.connect(g).connect(side ? this.side : this.stem[k]); n.start(Math.max(start, c.currentTime), late * rate); p.src.push({ n, g });
      n.onended = () => { if ((p.left = (p.left ?? p.src.length) - 1) <= 0) this.playing = this.playing.filter((q) => q !== p); };
    }
    this.playing.push(p); return p;
  }
  stop(over = 0.1, at = this.ctx?.currentTime) {
    for (const p of this.playing) if (!p.over) { p.over = true; for (const { n, g } of p.src) { g.gain.setValueAtTime(p.gain, at); g.gain.linearRampToValueAtTime(0, at + over); n.stop(at + over + 0.02); } }
  }
  // Like a hand on the record.
  wind() {
    const t = this.ctx.currentTime, d = 0.75;
    for (const p of this.playing) if (!p.over && !p.side) { p.over = true; for (const { n, g } of p.src) { n.playbackRate.setValueAtTime(p.rate, t); n.playbackRate.linearRampToValueAtTime(0.05, t + d); g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(1, t + d * 0.6); g.gain.linearRampToValueAtTime(0, t + d); n.stop(t + d + 0.02); } }
  }

  // ---------- what's played when ----------
  go(order, mode, t = this.ctx.currentTime + SOON, i = 0) { this.order = order; this.mode = mode; this.i = i; this.next = t; }
  tick() {
    if (!this.on || !this.sound.ready || !this.wire()) return;
    const now = this.ctx.currentTime;
    if (this.mode === 'off') this.go(this.s.rest || this.s.held ? [this.T.quiet] : this.T.form, this.s.rest ? 'rest' : 'run');
    if (this.mode === 'down' || !this.order) return;
    if (this.s.held) this.get(this.T.form[0]);
    for (const s of ['hit', `fall_${this.name}`, `win_${this.name}`, `meh_${this.name}`]) if (this.mode !== 'rest') this.get(s);
    if (this.cued && this.cued.every((s) => this.get(s))) {
      // (Something's happened that has music of its own: in with it on the next bar.)
      const p = this.playing.findLast((q) => !q.over && !q.side && q.t <= now), bar = p ? this.bar / p.rate : 0, t = p ? p.t + Math.ceil((now + SOON + 0.1 - p.t) / bar) * bar : now + SOON;
      this.stop(0.09, t - 0.03); this.go([...this.cued, ...this.T.form], this.mode, t); this.cued = null;
    }
    const sec = this.order[this.i % this.order.length], ready = this.get(sec);
    if (now < this.next - AHEAD || !ready) return;
    const t = Math.max(this.next, now + SOON), rate = this.s.late && this.mode === 'run' ? LATE : 1, p = this.play(sec, t, { rate });
    this.next = p.end; this.i++; this.forget(); this.get(this.order[this.i % this.order.length]);
  }
  cue(secs) { if (secs && this.mode === 'run') { this.cued = secs; secs.forEach((s) => this.get(s)); } }

  // Each frame, how he's doing. s: { rest: behind a card, done: over the line, n: which go this is, held: waiting for
  // the off, v: m/s, air, airT, down: off his skis, slip, race, late: nearly there, danger: 0..1, lamp: 0..1 or null, lights }
  update(s) {
    const was = this.s; this.s = s;
    if (!this.on || !this.sound.ready || !this.wire()) return;
    const now = this.ctx.currentTime;
    // From the top (or the off): from the top of the tune.
    if (this.mode !== 'off' && !s.rest && !s.done && (s.n !== was.n || (was.held && !s.held) || this.mode === 'rest')) {
      this.stop(0.12); this.cued = null; this.fellAt = -99; this.go(s.held ? [this.T.quiet] : this.T.form, 'run'); this.tick();
    }
    if (this.mode === 'run' && !s.done) {
      if (s.down && !was.down && !s.held) {
        if (now - this.fellAt > HUSH) { this.fellAt = now; this.wind(); this.mode = 'down'; this.upAt = now + (s.race ? 2.2 : 4.6); this.play(`fall_${this.name}`, now + 0.55, { side: true }); }
      }
      if (s.lights && !was.lights) this.cue(this.T.lights);
      if (was.air && !s.air && was.airT > 0.9 && !s.down) this.play('hit', now + 0.01, { side: true, gain: Math.min(1, 0.35 + was.airT * 0.25) });
    }
    if (this.mode === 'down' && !s.down && now > this.upAt) this.go(this.T.form, 'run', now + SOON, this.i);
    this.mix(s);
  }
  mix(s) {
    const L = levels({ ...s, slip: s.slip || (s.down && this.mode === 'run') }), quick = s.air ? 0.1 : 0.03;
    for (const k of ['bed', 'tune', 'band']) this.to(k, this.stem[k].gain, L[k], s.air || L[k] < (this.now[k] ?? 0) - 0.5 ? 0.12 : k === 'band' && !s.rest ? (L[k] > (this.now[k] ?? 0) ? 0.35 : 0.9) : 0.3);
    this.to('cut', this.lp.frequency, L.cut, s.rest ? 0.25 : quick); this.to('all', this.out.gain, L.all * LOUD, s.rest ? 0.3 : 0.08);
  }
  // Over the line. k: 0 only down, up to 3 a win. (False: no band here, so somebody else had better.)
  finish(k) {
    if (!this.live || this.mode === 'off') return false;
    const now = this.ctx.currentTime; this.cued = null; this.stop(0.1);
    if (!this.play(`${k ? 'win' : 'meh'}_${this.name}`, now + SOON, { side: true })) return false;
    this.go([this.T.quiet], 'end', now + (k ? 5.4 : 4.4)); return true;
  }
}
