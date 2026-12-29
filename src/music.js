// The music: a recording for each kind of course (score.js), that follows the skiing. Each is kept in pieces a few
// bars long, cut on the beat, that join up again without a seam; and in two layers, the drums and everything
// else. The faster he goes the brighter and bigger it gets, and up come the drums. In the air it all drops away to a rumble, and it's back with a crash
// as he lands. If he falls the record winds down, and it picks up again at the next piece when he does; crossing the
// line, it goes to its own last bars.
import { PRE, STING, TUNES } from './score.js';

const KEY = 'skicurmudgeon.music', LOUD = 0.75, OPEN = 18000, LOW = 20;
const RATE = 32000;            // (unpacked at this many samples a second: a third less memory than usual, and nobody can hear it)
const AHEAD = 3;               // seconds before a piece ends that the next is lined up
const TICK = 200, SOON = PRE + 0.04; // ms between looks at the clock; and the least notice a sound needs
const HUSH = 12;               // seconds after one fall when another gets no wah-wah-wah
const LATE = 2 ** (1 / 12);    // the end of a race: up a semitone, and that much quicker
const step = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// How loud the drums (and the rest) should be, how muffled it all is, and how loud altogether. s: see update().
export function levels(s) {
  if (s.done) return { rest: 1, drums: 0.35, cut: 4000, all: 0.5 };
  if (s.rest) return { rest: 1, drums: 0.3, cut: 1100, all: 0.55 };
  if (s.held) return { rest: 1, drums: 0.3, cut: 1800, all: 0.7 };
  // (On a course that's all jumps, the air's where it's at. Up there the whole band's playing, but the bottom drops out of
  // it, more the longer he's up, and it echoes round the walls; and as he lands, down comes the bass.)
  if (s.fly) { const up = s.air ? step(0.25, 1.3, s.airT) : 0, go = Math.max(step(7, 17, s.v), s.air ? 1 : 0); return { rest: 1, drums: 0.3 + 0.7 * go, cut: OPEN * 0.36 ** (1 - go), low: LOW * (330 / LOW) ** up, echo: 0.4 * up, all: (0.7 + 0.3 * go) * (1 + 0.3 * up) * (s.slip ? 0.7 : 1) }; }   // (a bit louder up there: it'd sound quieter, with no bass)
  const up = s.air && s.airT > 0.35 ? step(0.35, 0.8, s.airT) : 0, dark = s.lamp == null ? 0 : 1 - step(0.05, 0.45, s.lamp);
  const go = Math.max(step(7, 17, s.v), s.race ? 0.6 : 0, s.danger ?? 0);
  // (Never quite none of them: what's left has holes where they were.)
  return { rest: 1, drums: (0.3 + 0.7 * go) * (1 - 0.7 * up), cut: OPEN * 0.36 ** (1 - go) * (520 / OPEN) ** up * 0.06 ** dark, all: (0.7 + 0.3 * go) * (1 - 0.15 * up) * (1 - 0.35 * dark) * (s.out ? 0.45 : 1) * (s.slip ? 0.7 : 1) };
}

export class Music {
  // sound: audio.js's (the same audio context, and its Sound switch). name: which tune.
  constructor(sound, name, { fetcher = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${r.status} ${u}`); return r.arrayBuffer(); }), timer = true } = {}) {
    Object.assign(this, { sound, name, T: TUNES[name], fetcher });
    try { this.on = localStorage.getItem(KEY) !== '0'; } catch { this.on = true; }
    this.raw = new Map(); this.bufs = new Map(); this.playing = []; this.now = {}; this.s = { rest: true, v: 0 };
    this.mode = 'off'; this.i = 0; this.next = 0; this.fellAt = -99; this.goes = 0;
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
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = OPEN; this.lp.Q.value = 0.6;
    if (this.T.fly) {
      this.hp = c.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = LOW; this.hp.Q.value = 0.7; this.lp.connect(this.hp); this.hp.connect(this.out);
      // (The echo: three sixteenths late, each time round a bit duller.)
      const d = c.createDelay(1), f = c.createGain(), b = c.createBiquadFilter(); this.echo = c.createGain(); this.echo.gain.value = 0; d.delayTime.value = this.T.beat * 0.75; f.gain.value = 0.42; b.type = 'bandpass'; b.frequency.value = 1400; b.Q.value = 0.4;
      this.hp.connect(this.echo); this.echo.connect(d); d.connect(b); b.connect(f); f.connect(d); b.connect(this.out);
    } else this.lp.connect(this.out);
    this.side = c.createGain(); this.side.gain.value = LOUD; this.side.connect(this.sound.master);   // (endings and crashes: never muffled)
    this.stem = {}; for (const k of ['rest', 'drums']) { const g = this.stem[k] = c.createGain(); g.gain.value = 0; g.connect(this.lp); }
    return true;
  }
  // (Only told when it's changed enough to hear: these are asked every frame.)
  to(key, param, v, tc) { const was = this.now[key]; if (was !== undefined && Math.abs(v - was) < 0.02 * Math.max(0.05, Math.abs(was))) return; this.now[key] = v; param.setTargetAtTime(v, this.ctx.currentTime, tc); }

  // ---------- the records ----------
  files(i) { return typeof i === 'string' ? [['all', `music/sting/${i}-all.mp3?v=${STING}`]] : this.T.parts.map((k) => [k, `music/${this.name}/${String(i).padStart(2, '0')}-${k}.mp3?v=${this.T.v}`]); }
  // A piece, unpacked and ready (or, for now, null). Kept packed for good; unpacked only while it's wanted.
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
  warm() { if (this.on) { this.get(this.T.quiet[0]); this.get(this.top); } }
  get top() { return this.T.starts[this.goes % this.T.starts.length]; }   // (not always from the beginning: most runs are over before the half of it)
  get stings() { return [...['win', 'meh', 'fall', 'hit'].map((k) => this.sting(k)), ...this.stabs]; }
  // Grabs, on a course that's all jumps: the horns shout, on the beat (or near enough: a sixteenth of a bar), higher each time.
  stab(n) {
    const k = this.T.stabs; if (!k || !this.live || this.mode !== 'run') return;
    const p = this.playing.findLast((q) => !q.over && !q.side); this.play(this.stabs[Math.min(n, k - 1)], this.bar(16, 0.01), { side: true, rate: p?.rate ?? 1, gain: 0.8 });
  }
  get stabs() { return Array.from({ length: this.T.stabs ?? 0 }, (_, i) => `stab${i}_${this.name}`); }
  sting(k) { return k === 'hit' && !this.T.own?.includes(k) ? k : `${k}_${this.name}`; }   // (some land with a sound of their own)
  forget() { const keep = new Set([...this.playing.map((p) => p.sec), this.i, this.T.quiet[0], this.top, ...this.stings, this.cued, this.T.lights]); for (const [k, b] of this.bufs) if (b.ready && !keep.has(k)) this.bufs.delete(k); }

  // Sets a piece going, its first beat at time t.
  play(sec, t, { rate = 1, side = false, gain = 1 } = {}) {
    const parts = this.get(sec); if (!parts) return null;
    const c = this.ctx, start = t - PRE / rate, late = Math.max(0, c.currentTime - start), p = { sec, t, end: t + (this.T.pieces[sec]?.d ?? 0) / rate, rate, side, gain, src: [] };
    for (const [k, buffer] of Object.entries(parts)) {
      const n = c.createBufferSource(), g = c.createGain(); n.buffer = buffer; n.playbackRate.value = rate; g.gain.value = gain;
      n.connect(g).connect(side ? this.side : this.stem[k] ?? this.stem.rest); n.start(Math.max(start, c.currentTime), late * rate); p.src.push({ n, g });
      n.onended = () => { if ((p.left = (p.left ?? p.src.length) - 1) <= 0) this.playing = this.playing.filter((q) => q !== p); };
    }
    this.playing.push(p); return p;
  }
  stop(over = 0.1, at = this.ctx?.currentTime, all = true) {
    for (const p of this.playing) if (!p.over && (all || !p.side)) { p.over = true; for (const { n, g } of p.src) { g.gain.setValueAtTime(p.gain, at); g.gain.linearRampToValueAtTime(0, at + over); n.stop(at + over + 0.02); } }
  }
  // Like a hand on the record.
  wind() {
    const t = this.ctx.currentTime, d = 0.75;
    for (const p of this.playing) if (!p.over && !p.side) { p.over = true; for (const { n, g } of p.src) { n.playbackRate.setValueAtTime(p.rate, t); n.playbackRate.linearRampToValueAtTime(0.05, t + d); g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(1, t + d * 0.6); g.gain.linearRampToValueAtTime(0, t + d); n.stop(t + d + 0.02); } }
  }

  // ---------- what's played when ----------
  go(i, mode, t = this.ctx.currentTime + SOON) { this.i = i; this.mode = mode; this.next = t; }
  // What comes after a piece: the next one, or back round. (Quietly, waiting about, it's the same few bars.)
  after(i) { const T = this.T, [a, b] = this.mode === 'run' && !this.s.held ? T.loops.find((l) => i <= l[1]) ?? T.loops.at(-1) : T.quiet; return i === b || i + 1 >= T.pieces.length ? a : i + 1; }
  // The next bar line (or, by: 4, the next beat) that there's time to do something on.
  bar(by = 1, soon = SOON) {
    const now = this.ctx.currentTime, p = this.playing.findLast((q) => !q.over && !q.side && q.t <= now); if (!p) return now + soon;
    const at = [p.t, ...this.T.pieces[p.sec].bars.map((b) => p.t + b / p.rate), p.end];
    for (let i = 1; i < at.length; i++) for (let k = 1; k <= by; k++) { const t = at[i - 1] + ((at[i] - at[i - 1]) * k) / by; if (t > now + soon) return t; }
    return now + soon;
  }
  tick() {
    if (!this.on || !this.sound.ready || !this.wire()) return;
    const now = this.ctx.currentTime, idle = this.s.rest || this.s.held;
    if (this.mode === 'off') this.go(idle ? this.T.quiet[0] : this.top, this.s.rest ? 'rest' : 'run');
    if (this.mode === 'down') return;
    if (idle) this.get(this.top); else if (this.T.lights > this.i) this.get(this.T.lights);
    if (this.mode !== 'rest') for (const s of this.stings) this.get(s);
    if (this.cued != null && this.get(this.cued)) {
      // (Something's happened that has music of its own: on to it at the next bar.)
      const t = this.bar(1, SOON + 0.1);
      this.stop(0.02, t - 0.01, false); this.go(this.cued, this.mode, t); this.cued = null;
    }
    if (now < this.next - AHEAD || !this.get(this.i)) return;
    const t = Math.max(this.next, now + SOON), p = this.play(this.i, t, { rate: this.s.late && this.mode === 'run' ? LATE : 1 });
    this.next = p.end; this.i = this.after(this.i); this.get(this.i); this.forget();
  }
  cue(i) { if (i != null && this.mode === 'run') { this.cued = i; this.get(i); } }

  // Each frame, how he's doing. s: { rest: behind a card, done: over the line, n: which go this is, held: waiting for
  // the off, v: m/s, air, airT, down: off his skis, slip, race, late: nearly there, danger: 0..1, lamp: 0..1 or null, lights }
  update(s) {
    const was = this.s; this.s = s;
    if (!this.on || !this.sound.ready || !this.wire()) return;
    const now = this.ctx.currentTime;
    // From the top (or the off): from the top of the tune.
    if (this.mode !== 'off' && !s.rest && !s.done && (s.n !== was.n || (was.held && !s.held) || this.mode === 'rest')) {
      this.stop(0.12); this.cued = null; this.fellAt = -99; if (s.held) this.go(this.T.quiet[0], 'run'); else { this.go(this.top, 'run'); this.goes++; } this.tick();
    }
    if (this.mode === 'run' && !s.done) {
      if (s.down && !was.down && !s.held) {
        if (now - this.fellAt > HUSH) { this.fellAt = now; this.wind(); this.mode = 'down'; this.upAt = now + (s.race ? 2.2 : 4.6); this.play(this.sting('fall'), now + 0.55, { side: true }); }
      }
      if (s.lights && !was.lights) this.cue(this.T.lights);
      if (was.air && !s.air && was.airT > 0.9 && !s.down) this.play(this.sting('hit'), now + 0.01, { side: true, gain: Math.min(1, 0.35 + was.airT * 0.25) });
    }
    if (this.mode === 'down' && !s.down && now > this.upAt) this.go(this.i, 'run', now + SOON);
    this.mix(s);
  }
  mix(s) {
    const L = levels({ ...s, fly: this.T.fly, slip: s.slip || (s.down && this.mode === 'run') }), quick = s.air ? 0.1 : 0.03;
    this.to('rest', this.stem.rest.gain, L.rest, 0.3); this.to('drums', this.stem.drums.gain, L.drums, s.air ? 0.12 : L.drums > (this.now.drums ?? 0) ? 0.35 : 0.9);
    if (this.hp) { this.to('low', this.hp.frequency, L.low ?? LOW, s.air ? 0.12 : 0.012); this.to('echo', this.echo.gain, L.echo ?? 0, s.air ? 0.15 : 0.03); }
    this.to('cut', this.lp.frequency, L.cut, s.rest ? 0.25 : quick); this.to('all', this.out.gain, L.all * LOUD, s.rest ? 0.3 : 0.08);
  }
  // Over the line. k: 0 only down, up to 3 a win. (False: no music here, so somebody else had better.)
  finish(k) {
    if (!this.live || this.mode === 'off') return false;
    const what = this.sting(k ? 'win' : 'meh'), t = this.bar(4), rate = this.playing.findLast((q) => !q.over && !q.side)?.rate ?? 1; this.cued = null;
    if (!this.get(what)) { this.stop(0.1); return false; }
    this.stop(0.02, t - 0.01); this.play(what, t, { side: true, rate });   // (on the beat, so it's the same band finishing the tune)
    this.go(this.T.quiet[0], 'end', t + (k ? this.T.end / rate : 4.4)); return true;
  }
}
