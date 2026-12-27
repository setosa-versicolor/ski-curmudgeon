// The results: what he comes to when he's down. The mountain on a sheet of paper, his line running down it again with a mark
// wherever something happened (runmap.js), his time counting up, a medal if he earned one; and where to next. Left alone,
// it goes on to the courses by itself.
import { medal } from './posters.js';
import { MEDALS } from './story.js';

const RUN = 4.2, OUT = 0.9, ZOOM = 2, WAIT = 25;   // (s: his line drawn, and the map drawing back to show all of it; how close it follows him; and how long till it goes on by itself)
const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class Results {
  // on: { again(), courses() }.
  constructor({ sound, on }) {
    Object.assign(this, { sound, on, el: $('results'), box: $('rMap'), cam: $('rCam'), tags: $('rTags'), rider: $('rRider') }); [this.land, this.way] = this.cam.children;
    // (Anywhere on the map: straight to the end. And anything at all: he's here, so it stays.)
    this.box.addEventListener('pointerdown', () => this.skip()); this.el.addEventListener('pointerdown', () => { this.stay = true; $('rPick').classList.remove('going'); }, true);
    addEventListener('resize', () => { if (this.open) { this.size(); this.map.work(); this.drawn = 0; this.ink(this.at ?? 0); this.place(); this.frame(); } });
  }

  // He's over the line: the map's begun, while he's still gliding to a stop. (work: some more of it, each frame.)
  prepare(end, map) { this.map = map; this.fill(end); this.el.classList.add('ready'); this.size(); }
  work(ms) { if (this.map && !this.open) this.map.work(ms); }
  size() {
    const w = this.w = this.box.clientWidth, h = this.h = this.box.clientHeight, dot = this.dot = 2; for (const c of [this.land, this.way]) { c.width = Math.round(w * dot); c.height = Math.round(h * dot); }
    this.map.on(this.land, dot);
  }

  // end: how it went (run.js).
  fill(end) {
    this.end = end; $('rTitle').textContent = end.title; $('rSay').textContent = `“${end.say}”`; $('rCourse').textContent = end.course;
    this.big(1); $('rBig').hidden = end.value == null; $('rUnit').textContent = end.value == null ? '' : end.unit; $('rNote').replaceChildren(...end.notes.filter(Boolean).map((t) => make('span', '', t)));
    $('rMedal').innerHTML = end.medal ? medal(end.medal) : ''; $('rMedal').setAttribute('aria-label', end.medal ? `${MEDALS[end.medal]} medal` : '');
    $('rRows').replaceChildren(...end.rows.filter((q) => q && q[1]).map(([what, much]) => { const d = make('div'); d.append(make('dd', '', much), make('dt', '', what)); return d; }));
    $('rBoard').replaceChildren(...(end.board ?? []).map(([what, much, me]) => { const d = make('li', me ? 'me' : ''); d.append(make('b', '', what), make('span', '', much)); return d; }));
    $('rNews').textContent = end.news.length ? `New record${end.news.length > 1 ? 's' : ''}: ${end.news.join(', ')}` : ''; $('rAgain').textContent = end.race ? 'Race again' : 'Ski it again';
  }
  big(k) { const { value, show } = this.end; if (value != null) $('rBig').textContent = show(value * k); }

  show(end) {
    // (If there's more to say than there was at the line, the map has less room.)
    this.fill(end); this.el.classList.add('ready'); if (this.box.clientWidth !== this.w || this.box.clientHeight !== this.h) this.size(); this.open = true; this.stay = false; this.t = 0; this.drawn = 0; this.said = 0; this.ended = false; this.map.work();
    const P = this.map.pts, n = this.n = P.length - 1; this.map.trace(); this.fastest = Math.max(12, this.map.top ?? 0, ...P.map((p) => p.v));
    // (When he gets to each point: not as fast as he did, but slower where he was slower, a little.)
    this.when = [0]; for (let i = 1; i <= n; i++) this.when.push(this.when[i - 1] + (P[i].cut ? 0 : 1 / (0.55 + P[i].v / this.fastest))); const all = this.when[n] || 1; this.when = this.when.map((q) => q / all);
    this.tags.replaceChildren(); this.marks = end.marks.map((m) => { const e = make('div', `mark ${m.kind}`), dot = make('i'); e.append(dot); if (m.text) { const b = make('span', '', m.text); if (m.sub) b.append(make('small', '', m.sub)); e.append(b); } this.tags.append(e); return { ...m, el: e, label: e.querySelector('span'), on: false }; });
    const E = this.el.classList; E.remove('ready', 'medal', 'told', 'going'); $('rPick').classList.remove('going'); E.add('on'); this.big(0); this.place();
    this.last = performance.now(); if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.skip();
    const go = () => { if (!this.open) return; const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.t += dt; this.frame(dt); requestAnimationFrame(go); }; requestAnimationFrame(go);
  }
  hide() { this.open = false; this.map = null; this.el.classList.remove('on', 'ready'); this.tags.replaceChildren(); for (const c of [this.land, this.way]) c.width = c.height = 1; }
  skip() { if (this.t < RUN + 0.4) this.t = RUN + 0.4 + OUT; }

  // Where the words go: beside their marks, on the side with room, none on top of another.
  place() {
    const G = this.map.line, { w, h } = this, key = $('rKey'), used = [{ x: key.offsetLeft, y: key.offsetTop, a: key.offsetWidth, b: key.offsetHeight }]; if (!G?.length) return; let last = 1;
    for (const m of this.marks) {
      m.x = G[m.i][0] * w; m.y = G[m.i][1] * h; if (!m.label) continue; const a = m.label.offsetWidth, b = m.label.offsetHeight, room = (s) => (s > 0 ? w - m.x : m.x) - a - 20;
      let best = null; for (const s of [-last, last]) for (let k = 0; k < 9; k++) { const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 13, x = clamp(s > 0 ? m.x + 18 : m.x - 18 - a, 5, w - a - 5), y = clamp(m.y + off - b / 2, 5, h - b - 5);
        let cost = Math.abs(off) * 0.6 + (room(s) < 0 ? 60 : 0) + (s === last ? 6 : 0); for (const q of used) { const ox = Math.min(x + a, q.x + q.a) - Math.max(x, q.x) + 5, oy = Math.min(y + b, q.y + q.b) - Math.max(y, q.y) + 4; if (ox > 0 && oy > 0) cost += 60 + ox * oy; }
        for (const o of this.marks) if (o !== m && o.x > x - 5 && o.x < x + a + 5 && o.y > y - 5 && o.y < y + b + 5) cost += 50;
        if (!best || cost < best.cost) best = { cost, x, y, a, b, s }; }
      used.push(best); last = best.s; m.dx = best.x - m.x; m.dy = best.y - m.y; m.label.style.translate = `${m.dx.toFixed(1)}px ${m.dy.toFixed(1)}px`;
      // (The thread from it to its mark.)
      const tx = best.s > 0 ? m.dx : m.dx + a, ty = m.dy + b / 2, i = m.el.firstChild; i.style.setProperty('--len', `${Math.max(0, Math.hypot(tx, ty)).toFixed(1)}px`); i.style.setProperty('--way', `${Math.atan2(ty, tx).toFixed(3)}rad`);
    }
  }
  ink(to) { if (to > this.drawn) { this.map.ink(this.way, this.drawn + 1, to, this.fastest, this.dot); this.drawn = to; } }

  frame(dt = 0) {
    const { w, h, n, when } = this, G = this.map.line, t = this.t - 0.4, k = clamp(t / RUN, 0, 1); if (!G?.length) return;
    // How far he's got; and the map: close in and following him, then drawing back.
    const q = 0.5 * k + 0.5 * ease(k); let i = this.at ?? 0; if (i > n || when[i] > q) i = 0; while (i < n && when[i + 1] <= q) i++; this.at = i; this.ink(i);
    const u = i < n ? clamp((q - when[i]) / Math.max(1e-6, when[i + 1] - when[i]), 0, 1) : 0, o = G[Math.min(n, i + 1)], x = G[i][0] + (o[0] - G[i][0]) * u, y = G[i][1] + (o[1] - G[i][1]) * u;
    const z = 1 + (ZOOM - 1) * (1 - ease((t - RUN + 0.25) / OUT)), X = clamp(w / 2 - z * x * w, w - z * w, 0), Y = clamp(h * 0.48 - z * y * h, h - z * h, 0); this.cam.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) scale(${z.toFixed(4)})`;
    this.rider.style.transform = `translate(${(X + z * x * w).toFixed(1)}px,${(Y + z * y * h).toFixed(1)}px)`; this.rider.classList.toggle('down', this.map.pts[i].how === 3 && k < 1);
    for (const m of this.marks) {
      m.el.style.transform = `translate(${(X + z * m.x).toFixed(1)}px,${(Y + z * m.y).toFixed(1)}px)`;
      if (!m.on && (i >= m.i || k >= 1)) { m.on = true; m.el.classList.add('on'); if (m.text || k < 1) this.sound?.mark(m.kind); }
    }
    if (k > 0 && k < 1 && (this.tick = (this.tick ?? 0) - dt) <= 0) { this.tick = 0.075; this.sound?.trace(this.map.pts[i].v / this.fastest); }
    // Then his time, counting up; what he won; and all the rest of it.
    const c = clamp((t - RUN - 0.35) / 0.75, 0, 1); this.big(1 - (1 - c) ** 3); if (c > 0 && c < 1 && Math.floor(c * 12) > this.said) { this.said = Math.floor(c * 12); this.sound?.trace(c); }
    if (!this.ended && t > RUN + 1.15) { this.ended = true; this.el.classList.add('told'); if (this.end.medal) { this.el.classList.add('medal'); this.sound?.medal(this.end.medal); } else this.sound?.mark('top'); }
    // Nobody there? On to the courses.
    if (this.ended && !this.stay) { $('rPick').style.setProperty('--wait', `${WAIT}s`); $('rPick').classList.add('going'); if (t > RUN + 1.2 + WAIT) { this.stay = true; this.on.courses(); } }
  }
}
