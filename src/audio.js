// Sound: everything but the music (music.js) made on the spot with Web Audio (no sound files): crunchy footsteps, thumps,
// whistles, the wind, and the skis on the snow. Browsers (iPhones especially) only let sound start
// from a tap or key press: unlock() runs on the first one. The Sound switch in Settings turns it
// all off and on (remembered).

const KEY = 'skicurmudgeon.sound';
export class Sound {
  constructor() {
    this.ctx = null;
    try { this.on = localStorage.getItem(KEY) !== '0'; } catch { this.on = true; }
    const unlock = () => this.unlock();
    for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, unlock, { capture: true, passive: true });
  }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try { this.ctx = new AC(); } catch { return; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.master.connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = 1; this.sfx.connect(this.master);
      // A couple of seconds of white noise, for crunches, thumps, wind and whooshes.
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      // The wind: noise, low-passed, its gain and pitch wandering.
      const w = c.createBufferSource(); w.buffer = buf; w.loop = true;
      this.windF = c.createBiquadFilter(); this.windF.type = 'lowpass'; this.windF.frequency.value = 500; this.windF.Q.value = 0.7;
      this.windG = c.createGain(); this.windG.gain.value = 0;
      w.connect(this.windF).connect(this.windG).connect(this.master); w.start();
      // Skis along a rail or a log: noise through a narrow band, silent until he's on one.
      const r = c.createBufferSource(); r.buffer = buf; r.loop = true;
      this.railF = c.createBiquadFilter(); this.railF.type = 'bandpass'; this.railF.Q.value = 2.5;
      this.railG = c.createGain(); this.railG.gain.value = 0;
      r.connect(this.railF).connect(this.railG).connect(this.sfx); r.start();
      // On skis: the air rushing past, and the edges on the snow.
      const loop = (type, f, Q, rate) => { const n = c.createBufferSource(), F = c.createBiquadFilter(), G = c.createGain(); n.buffer = buf; n.loop = true; n.playbackRate.value = rate; F.type = type; F.frequency.value = f; F.Q.value = Q; G.gain.value = 0; n.connect(F).connect(G).connect(this.master); n.start(0, Math.random()); return { F, G }; };
      this.rush = loop('bandpass', 400, 0.5, 0.9); this.edge = loop('bandpass', 1500, 0.8, 1);
      this.rumble = loop('lowpass', 130, 0.8, 0.5); this.hiss = loop('bandpass', 900, 0.4, 0.8); this.howl = loop('bandpass', 260, 9, 0.8);
    }
    if (this.ctx.state !== 'running') this.ctx.resume?.().catch(() => {});
  }
  setOn(v) {
    this.on = v;
    try { localStorage.setItem(KEY, v ? '1' : '0'); } catch {}
    if (this.ctx) this.master.gain.setTargetAtTime(v ? 0.8 : 0, this.ctx.currentTime, 0.05);
  }
  // Out of sight (another tab, the phone put away): everything stops till he's back.
  sleep(v) { if (this.ctx) (v ? this.ctx.suspend?.() : this.ctx.resume?.())?.catch?.(() => {}); }
  get ready() { return this.ctx && this.on && this.ctx.state === 'running'; }

  // ---------- building blocks ----------
  burst({ t = 0, dur = 0.1, f = 1200, q = 1, type = 'bandpass', gain = 0.3, attack = 0.004, to = null, rate = 1 }) {
    const c = this.ctx, t0 = c.currentTime + t, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.playbackRate.value = rate;
    fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q;
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    s.connect(fl).connect(g).connect(this.sfx);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
  }
  tone({ t = 0, f = 440, to = null, dur = 0.2, type = 'sine', gain = 0.2, attack = 0.005, out = this.sfx, curve = 'exp' }) {
    const c = this.ctx, t0 = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (to) (curve === 'lin' ? o.frequency.linearRampToValueAtTime(to, t0 + dur) : o.frequency.exponentialRampToValueAtTime(to, t0 + dur));
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }
  bell(t, f, gain = 0.12, dur = 0.9) {
    // A little sleigh bell / glockenspiel: a bright partial or two over the note.
    this.tone({ t, f, dur, gain });
    this.tone({ t, f: f * 2.76, dur: dur * 0.4, gain: gain * 0.4 });
    this.tone({ t, f: f * 5.4, dur: dur * 0.2, gain: gain * 0.2 });
  }

  // ---------- Chuck ----------
  step(run, depth) {
    if (!this.ready) return;
    const v = run ? 1 : 0.7;
    if (depth > 0.25) {
      // Deep powder: no crunch, a soft muffled whumph as the leg sinks in, and a hiss of powder.
      const k = Math.min(1, (depth - 0.25) / 0.4);
      this.burst({ dur: 0.22 + 0.1 * k, f: 260 + Math.random() * 80, q: 0.7, gain: (0.16 + 0.08 * k) * v, type: 'lowpass', attack: 0.03, rate: 0.6 });
      this.tone({ f: 75 + Math.random() * 15, to: 50, dur: 0.16, gain: 0.07 * v, attack: 0.02 });
      this.burst({ t: 0.05, dur: 0.25, f: 900 + Math.random() * 300, to: 500, q: 0.6, gain: 0.03 * v });
    } else if (depth > 0.02) {
      // Crunch: a couple of quick grainy bursts.
      const f = 1400 + Math.random() * 900;
      this.burst({ dur: 0.07 + depth * 0.1, f, q: 0.9, gain: 0.09 * v, rate: 0.8 + Math.random() * 0.4 });
      this.burst({ t: 0.025, dur: 0.06, f: f * 0.6, q: 1.2, gain: 0.05 * v });
    } else this.burst({ dur: 0.05, f: 2600, q: 1.5, gain: 0.05 * v, type: 'highpass' });   // ice: a scuff
  }
  // Wading: the bow wave of powder shoved aside as he plows on (every 0.3 m in deep snow).
  plow(depth) {
    if (!this.ready || Math.random() < 0.4) return;
    const k = Math.min(1, depth / 0.6);
    this.burst({ dur: 0.35, f: 500 + Math.random() * 300, to: 250, q: 0.5, gain: 0.05 + 0.05 * k, type: 'lowpass', attack: 0.08, rate: 0.5 });
  }
  jump() { if (this.ready) { this.burst({ dur: 0.18, f: 600, to: 2200, q: 0.8, gain: 0.05 }); this.tone({ f: 300, to: 520, dur: 0.14, type: 'triangle', gain: 0.04 }); } }
  // The start: a light (a pip), and the last of them (the off).
  light(go) { if (this.ready) this.tone({ f: go ? 1046 : 523, dur: go ? 0.55 : 0.16, type: 'triangle', gain: 0.16, attack: 0.003 }); }
  // Over the line: a fanfare (k: 0 only down, up to 3 a win), and the paper cannons going off.
  finish(k) {
    if (!this.ready) return;
    for (const t of [0, 0.09]) { this.burst({ t, dur: 0.3, f: 900, to: 200, q: 0.5, gain: 0.4, type: 'lowpass', attack: 0.002 }); this.tone({ t, f: 160, to: 48, dur: 0.25, gain: 0.3, attack: 0.002 }); }
    if (this.music?.finish(k)) return;   // (the band has an ending of its own)
    const brass = (t, f, dur, gain = 0.09) => { for (const [m, g] of [[1, 1], [2, 0.5], [3, 0.28]]) this.tone({ t, f: f * m * 0.985, to: f * m, dur, type: m === 1 ? 'sawtooth' : 'triangle', gain: gain * g, attack: 0.02 }); };
    const T = [[0.16, 392, 0.16], [0.32, 392, 0.12], [0.44, 523.25, 0.2], [0.64, 659.25, 0.22]], end = k >= 3 ? 1046.5 : k >= 1 ? 783.99 : 659.25; for (const [t, f, d] of T) brass(t, f, d);
    for (const f of k ? [end / 2, (end / 2) * 1.26, end] : [end / 2, end]) brass(0.88, f, 1.3, 0.075);
    if (k) for (let i = 0; i < 6 + 3 * k; i++) this.bell(1 + i * 0.1, [1046.5, 1318.5, 1568, 2093, 2637][i % 5], 0.045, 0.9);
  }
  // The results: his line being drawn (k: how fast he was), a mark going on it, and a medal landing.
  trace(k) { if (this.ready) this.tone({ f: 300 + 620 * k, dur: 0.05, type: 'triangle', gain: 0.035, attack: 0.002 }); }
  mark(kind) { if (!this.ready) return; if (kind === 'wipe') { this.tone({ f: 200, to: 80, dur: 0.18, gain: 0.25, attack: 0.002 }); this.burst({ dur: 0.12, f: 700, q: 0.7, gain: 0.12 }); } else { this.bell(0, this.music?.live ? this.music.key * (kind === 'top' ? 3 : 2) : kind === 'top' ? 1318.5 : 1046.5, 0.1, 0.5); this.burst({ dur: 0.04, f: 2200, q: 1, gain: 0.07, attack: 0.001 }); } }
  medal(n) { if (!this.ready) return; this.tone({ f: 120, to: 50, dur: 0.22, gain: 0.45, attack: 0.002 }); this.burst({ dur: 0.1, f: 2600, q: 0.8, gain: 0.16, attack: 0.001 }); (this.music?.live ? [1, 1.5, 2, 3, 4].map((m) => m * this.music.key) : [523.25, 659.25, 783.99, 1046.5, 1318.5]).slice(0, n + 2).forEach((f, i) => this.bell(0.08 + i * 0.09, f * 2, 0.09, 1.3)); }
  // Somebody yodelling, in three goes (k: which), each breaking up into falsetto. pitch: whose voice.
  yodel(k, pitch) {
    if (!this.ready) return;
    const p = 330 * pitch, note = (t, f, dur, gain = 0.15) => { for (const [m, g] of [[1, 1], [2, 0.35], [3, 0.12]]) this.tone({ t, f: f * m * 0.97, to: f * m, dur, type: 'triangle', gain: gain * g, attack: 0.025 }); };
    if (k === 1) { note(0, p, 0.22); note(0.2, p * 1.68, 0.2); note(0.4, p * 1.26, 0.3); }
    if (k === 2) { note(0, p, 0.18); note(0.16, p * 2, 0.6, 0.17); }
    if (k === 3) { note(0, p * 1.5, 0.16); note(0.15, p * 2.52, 1.1, 0.2); for (let i = 1; i < 4; i++) note(0.15 + i * 0.36, p * 2.52, 0.7, 0.2 * 0.38 ** i); }   // (and its echo)
  }
  // The snow giving way, all across the mountain.
  whoomph() { if (this.ready) { this.tone({ f: 88, to: 26, dur: 1.4, gain: 0.7, attack: 0.02 }); this.burst({ dur: 1.8, f: 500, to: 70, q: 0.4, gain: 0.6, type: 'lowpass', attack: 0.04 }); this.burst({ dur: 0.12, f: 1800, q: 0.7, gain: 0.25, attack: 0.002 }); } }
  // Snow about to give (k: how near): a long, low, wavering groan. Then the crack of it, running off; and where it lands.
  groan(k) { if (!this.ready || k < 0.03) return; const p = 62 + Math.random() * 16; for (const [m, g] of [[1, 1], [1.51, 0.5], [2.02, 0.35], [3.1, 0.14]]) { this.tone({ f: p * m * 1.25, to: p * m * 0.8, dur: 1.3, type: 'sawtooth', gain: 0.13 * g * k, attack: 0.25 }); this.tone({ t: 0.5, f: p * m * 0.85, to: p * m * 1.12, dur: 0.9, type: 'triangle', gain: 0.2 * g * k, attack: 0.2 }); } for (let i = 0; i < 7; i++) this.burst({ t: 0.2 + i * 0.16 * (0.7 + Math.random() * 0.6), dur: 0.05, f: 700 + Math.random() * 900, q: 4, gain: 0.12 * k }); }
  crack(k) { if (!this.ready || k < 0.03) return; this.burst({ dur: 0.09, f: 2600, to: 900, q: 0.5, gain: 0.65 * k, attack: 0.001 }); this.tone({ f: 190, to: 42, dur: 0.35, gain: 0.5 * k, attack: 0.002 }); for (let i = 1; i < 8; i++) this.burst({ t: i * 0.055 + Math.random() * 0.03, dur: 0.07, f: 1900 - i * 130, q: 1, gain: 0.32 * k * 0.8 ** i, attack: 0.001 }); }
  crump(k) { if (!this.ready || k < 0.05 || this.ctx.currentTime < (this.crumpAt ?? 0)) return; this.crumpAt = this.ctx.currentTime + 0.07; this.tone({ f: 70 + Math.random() * 25, to: 28, dur: 0.5, gain: 0.42 * k, attack: 0.004 }); this.burst({ dur: 0.7, f: 700, to: 120, q: 0.4, gain: 0.34 * k, type: 'lowpass', attack: 0.008 }); }
  // An icicle: working loose (soft), or in bits on the floor.
  tinkle(k, soft = false) { if (this.ready && k > 0.03) for (let i = 0; i < (soft ? 2 : 6); i++) this.tone({ t: i * 0.045 + Math.random() * 0.03, f: 2300 + Math.random() * 3200, dur: soft ? 0.12 : 0.28, gain: (soft ? 0.05 : 0.1) * k, attack: 0.001 }); }
  // A giant bauble, rung (which: each has its own note); and a snow cannon letting go.
  bong(k, which = 0) { if (!this.ready || k < 0.04) return; const f = [196, 233, 262, 311][which % 4]; for (const [m, g, d] of [[1, 0.34, 1.9], [2.02, 0.2, 1.3], [2.74, 0.13, 0.9], [5.2, 0.07, 0.4]]) this.tone({ f: f * m, to: f * m * 0.99, dur: d, gain: g * k, attack: 0.002 }); this.burst({ dur: 0.06, f: 1800, q: 0.8, gain: 0.2 * k, attack: 0.001 }); }
  gun(k) { if (!this.ready || k < 0.05) return; this.burst({ dur: 1.4, f: 700, to: 2100, q: 0.5, gain: 0.2 * k, attack: 0.12 }); this.burst({ dur: 0.25, f: 260, to: 90, q: 0.6, gain: 0.3 * k, type: 'lowpass', attack: 0.004 }); }
  // The avalanche, each frame (avalanche.js; or null): louder the nearer it is.
  roar(A) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.rumble) return;
    const now = this.ctx.currentTime, k = A?.on ? Math.max(0, 1 - Math.max(0, A.near) / 95) * Math.max(0, 1 - A.poured / 7) * Math.min(1, A.t * 1.5) : 0;
    this.rumble.G.gain.setTargetAtTime(0.18 * Math.min(1, k * 4) + 0.75 * k * k, now, 0.15); this.rumble.F.frequency.setTargetAtTime(90 + 170 * k, now, 0.2); this.hiss.G.gain.setTargetAtTime(0.16 * k * k * k, now, 0.15);
  }
  // Wind howling over the edge of a drop he can't see yet (k: how near).
  over(k) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.howl) return;
    const now = this.ctx.currentTime, t = now * 1.7; this.howl.G.gain.setTargetAtTime(k > 0.02 ? 0.25 + 1.6 * k : 0, now, 0.12); this.howl.F.frequency.setTargetAtTime(210 + 190 * k + 45 * Math.sin(t) + 25 * Math.sin(t * 2.7), now, 0.12);
  }
  // A torch flaring up as he goes by; and the northern lights coming out, a great soft chord opening up.
  flare(k) { if (this.ready) { this.burst({ dur: 0.45, f: 300, to: 1500, q: 0.6, gain: 0.24 * k, attack: 0.05 }); this.burst({ t: 0.08, dur: 0.6, f: 2400, to: 700, q: 0.5, gain: 0.06 * k, attack: 0.03 }); this.tone({ f: 392, to: 523, dur: 0.22, type: 'triangle', gain: 0.05 * k, attack: 0.02 }); } }
  // The lamp going out: a fizz and a click. And his heart, how hard (0 to 1). (High enough for a phone to play it.)
  snuff() { if (this.ready) { this.burst({ dur: 0.7, f: 3800, to: 500, q: 0.7, gain: 0.16, attack: 0.01 }); this.burst({ t: 0.05, dur: 0.04, f: 2600, q: 2, gain: 0.14, attack: 0.001 }); this.tone({ f: 330, to: 98, dur: 0.6, type: 'triangle', gain: 0.09, attack: 0.02 }); } }
  heart(k) { if (this.ready) for (const [t, f, g] of [[0, 92, 1], [0.17, 74, 0.7]]) { this.tone({ t, f, to: f * 0.55, dur: 0.17, gain: 0.5 * k * g, attack: 0.006 }); this.tone({ t, f: f * 2, to: f, dur: 0.1, type: 'triangle', gain: 0.17 * k * g, attack: 0.004 }); } }
  aurora() {
    if (!this.ready || this.music?.live) return;   // (the band does this one itself: music.js)
    [[0, 130.8], [0.15, 196], [0.35, 261.6], [0.6, 329.6], [0.9, 392], [1.25, 587.3], [1.6, 784]].forEach(([t, f], i) => { for (const d of [0.997, 1.004]) this.tone({ t, f: f * d, dur: 6.5 - t, type: i < 3 ? 'triangle' : 'sine', gain: 0.055, attack: 1.1 }); });
    for (let i = 0; i < 9; i++) this.bell(1 + i * 0.27 + Math.random() * 0.1, [1046.5, 1174.7, 1318.5, 1568, 2093][Math.floor(Math.random() * 5)], 0.022, 1.6);
  }
  // Skiers knocking into each other, how hard (0 to 1); somebody thrown down in the snow; somebody landed on.
  bump(k) { if (!this.ready || this.ctx.currentTime < (this.bumpAt ?? 0)) return; this.bumpAt = this.ctx.currentTime + 0.09; this.tone({ f: 150 + 40 * Math.random(), to: 60, dur: 0.12 + 0.1 * k, gain: 0.12 + 0.4 * k, attack: 0.002 }); this.burst({ dur: 0.1, f: 900, to: 400, q: 0.7, gain: 0.05 + 0.16 * k, attack: 0.002 }); }
  thud(k) { if (this.ready) { this.tone({ f: 95, to: 45, dur: 0.16, gain: 0.3 * k }); this.burst({ dur: 0.2, f: 600, q: 0.6, gain: 0.16 * k, type: 'lowpass' }); } }
  boing(k) { if (this.ready) for (let i = 0; i < 4; i++) this.tone({ t: i * 0.09, f: 170 + 60 * (i % 2), to: 330 - 40 * i, dur: 0.12, type: 'triangle', gain: (0.22 - 0.045 * i) * k }); }
  // A Hoo's voice: a yelp going down, or an indignant "oi". k: how near; pitch: whose.
  hoo(what, k, pitch) {
    if (!this.ready || k <= 0.02) return;
    const p = 420 * pitch * (0.95 + Math.random() * 0.1);
    if (what === 'yelp') { this.tone({ f: p, to: p * 2.1, dur: 0.16, type: 'triangle', gain: 0.16 * k, attack: 0.01 }); this.tone({ t: 0.15, f: p * 2.1, to: p * 0.8, dur: 0.42, type: 'triangle', gain: 0.18 * k, attack: 0.01 }); }
    else if (this.ctx.currentTime > (this.oiAt ?? 0)) { this.oiAt = this.ctx.currentTime + 0.7; this.tone({ f: p * 0.8, to: p * 1.25, dur: 0.17, type: 'triangle', gain: 0.13 * k, attack: 0.02 }); this.tone({ t: 0.16, f: p * 1.25, to: p, dur: 0.12, type: 'triangle', gain: 0.09 * k, attack: 0.01 }); }
  }
  land(impact) {
    if (!this.ready) return;
    const s = Math.min(1, impact / 12);
    this.tone({ f: 90, to: 45, dur: 0.18 + s * 0.15, gain: 0.25 + s * 0.3 });
    this.burst({ dur: 0.2 + s * 0.2, f: 700, q: 0.6, gain: 0.12 + s * 0.15, type: 'lowpass' });
  }
  // Onto a rail (a clank) or a log (a knock); sliding along it (each frame: how fast, 0 to 1, 0 when
  // he's off); and skis scraping on rock.
  railOn(kind, k) {
    if (!this.ready) return;
    if (kind === 'rail') { for (const [f, g] of [[620, 0.1], [1480, 0.06], [2350, 0.035]]) this.tone({ f, dur: 0.35, gain: g * k, attack: 0.002 }); this.burst({ dur: 0.06, f: 3200, q: 1, gain: 0.12 * k }); }
    else { this.tone({ f: 170, to: 90, dur: 0.12, gain: 0.3 * k, attack: 0.002 }); this.burst({ dur: 0.07, f: 800, q: 1.2, gain: 0.16 * k }); }
  }
  grind(k, kind) {
    if (!this.railG || (!k && !this.grinding)) return;
    this.grinding = k > 0;
    const now = this.ctx.currentTime;
    this.railG.gain.setTargetAtTime(k ? (kind === 'rail' ? 0.09 : 0.16) * (0.35 + 0.65 * k) : 0, now, 0.03);
    if (k) this.railF.frequency.setTargetAtTime(kind === 'rail' ? 1500 + 1700 * k : 380 + 420 * k, now, 0.05);
  }
  // Down into deep snow off a drop: a great soft thump, and the hiss of it settling.
  whumph(k) { if (this.ready) { this.tone({ f: 70, to: 34, dur: 0.35, gain: 0.35 * k, attack: 0.01 }); this.burst({ dur: 0.45, f: 420, to: 160, q: 0.5, gain: 0.3 * k, type: 'lowpass', attack: 0.015 }); this.burst({ t: 0.12, dur: 1.1, f: 2600, to: 900, q: 0.4, gain: 0.05 * k, attack: 0.2 }); } }
  // Hold of his skis (n: how many grabs he's strung together already): a slap of the glove, and whatever the band makes of it.
  grab(n) { if (!this.ready) return; this.burst({ dur: 0.05, f: 1500, q: 1.1, gain: 0.13, attack: 0.001 }); this.tone({ f: 240 + 25 * Math.min(6, n), to: 130, dur: 0.07, type: 'triangle', gain: 0.1, attack: 0.002 }); this.music?.stab(n); }
  // Both poles into the snow: a soft crunch; on ice, a tick.
  pole(ice, k) { if (this.ready) { this.burst({ dur: 0.09, f: 900 + 1800 * ice, q: 0.8, gain: 0.07 * k, attack: 0.004 }); this.burst({ t: 0.05, dur: 0.2, f: 500, to: 1100, q: 0.6, gain: 0.04 * k, attack: 0.05 }); } }
  scrape(k) { if (this.ready) this.burst({ dur: 0.18, f: 1900, to: 900, q: 0.8, gain: 0.08 + 0.14 * k }); }
  tumble() {
    if (!this.ready) return;
    // Whoa… whoops: a slide whistle down (not on a quiet night), then the flop.
    if (!this.hush) this.tone({ f: 900, to: 260, dur: 0.55, type: 'triangle', gain: 0.08 });
    this.tone({ t: 0.5, f: 80, to: 40, dur: 0.3, gain: 0.35 });
    this.burst({ t: 0.5, dur: 0.4, f: 900, q: 0.5, gain: 0.2, type: 'lowpass' });
  }
  // Chuck's quirks: the build-up of a sneeze (ah… ah…), the sneeze, and a big yawn.
  sneezeIn() { if (this.ready) { this.tone({ f: 330, to: 470, dur: 0.32, type: 'triangle', gain: 0.03 }); this.tone({ t: 0.4, f: 360, to: 560, dur: 0.38, type: 'triangle', gain: 0.04 }); } }
  sneeze() { if (this.ready) { this.burst({ dur: 0.28, f: 2600, to: 1200, q: 0.6, gain: 0.22 }); this.tone({ f: 520, to: 190, dur: 0.16, type: 'square', gain: 0.035 }); } }
  yawn() { if (this.ready) { this.tone({ f: 200, to: 290, dur: 0.6, type: 'triangle', gain: 0.05 }); this.tone({ t: 0.6, f: 290, to: 150, dur: 0.8, type: 'triangle', gain: 0.045 }); } }
  // ---------- skiing, each frame ----------
  // s: the skis (skis.js), or null. A rush of air that rises with speed; a soft hiss of snow under the
  // edges, louder the harder he turns; on ice, a hard, high scrape.
  skis(s) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.rush) return;
    const now = this.ctx.currentTime, to = (p, v, t = 0.06) => p.setTargetAtTime(v, now, t);
    const v = s ? Math.hypot(s.vx, s.vy) : 0, k = Math.min(1, v / 32), on = s && !s.air && !s.rail ? 1 : 0, ice = s?.ice ?? 0, hard = s ? Math.min(1, Math.abs(s.lat ?? 0) * 0.5 + (s.skid ?? 0) * 0.5 + s.plough * 0.6) : 0;
    to(this.rush.G.gain, 0.2 * k * k, 0.15); to(this.rush.F.frequency, 250 + 1100 * k, 0.15);
    to(this.edge.G.gain, on * Math.min(1, v / 8) * (0.03 + 0.09 * hard) * (1 + 0.6 * ice));
    to(this.edge.F.frequency, 1100 + 900 * k + 2600 * ice); to(this.edge.F.Q, 0.7 + 3 * ice);
  }
  // Onto a rail (a clang and a long scrape), and off it.
  rail(on, box) {
    if (!this.ready) return;
    this.grindG?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04); this.grindG = null;
    if (!on) return;
    for (const [f, g] of box ? [[190, 0.12], [410, 0.05]] : [[520, 0.07], [1340, 0.05], [2210, 0.03]]) this.tone({ f, to: f * 0.985, dur: 0.35, type: 'triangle', gain: g });
    const c = this.ctx, n = c.createBufferSource(), F = c.createBiquadFilter(), G = c.createGain();
    n.buffer = this.noise; n.loop = true; F.type = 'bandpass'; F.frequency.value = box ? 1300 : 3100; F.Q.value = box ? 1.2 : 5; G.gain.value = 0; G.gain.setTargetAtTime(box ? 0.1 : 0.16, c.currentTime, 0.03);
    n.connect(F).connect(G).connect(this.sfx); n.start(); n.stop(c.currentTime + 12); this.grindG = G;
  }
  // ---------- each frame: the wind ----------
  update(dt, { wind = 0.5 } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx, now = c.currentTime;
    // A soft bed, gusting.
    this.windT = (this.windT ?? 0) + dt;
    const gust = 0.6 + 0.4 * Math.sin(this.windT * 0.37) * Math.sin(this.windT * 0.13 + 1);
    this.windG.gain.setTargetAtTime((0.02 + 0.05 * wind) * gust, now, 0.4);
    this.windF.frequency.setTargetAtTime(300 + 500 * gust * (0.5 + wind), now, 0.5);
  }
}
