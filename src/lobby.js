// Playing with friends: the lobby, and the card for it. One of them opens it, and sends the others a link; whoever opens that is in, and stays
// in, whichever courses they go down, till he says he's leaving or hasn't been heard of for AWAY. On a course they can go down together it's where
// they gather: when anyone says so they're all off, and afterwards it's back here. On any other he's by himself (solo), and they're still there to
// go back to. (The line between them: friends.js. The race: guests.js. Who's in, and where they all are: relay/.)
import { Friends, SAYS, newRoom, isRoom, pack, unpack, tell, told } from './friends.js';
import { Guests } from './guests.js';
import { castOf, portrait } from './cast.js';
import { clock } from './run.js';
import { num } from './tricks.js';
import { Vector3 } from 'three';

// Every course is a page of its own, so who he is in there is written down: { code, key, at, alone (the course he's gone down by himself) }.
// (In this tab; and on this device, for when the tab's gone.)
const MINE = 'skicurmudgeon.lobby', NAME = 'skicurmudgeon.name', $ = (id) => document.getElementById(id);
const SKIS = ['#2f6bd0', '#1f2f5c', '#7a4a9e', '#e07a2e', '#e98aa8', '#f2c14e', '#7a5a3a'];   // (each place's: hoo.js)
const LONGEST = 300000;   // (relay/rules.js's)
const AWAY = 900000;         // nobody at the screen for so long (ms), and he's left. (relay/rules.js's: that's for whoever's out of touch)
const COMING = 60000;        // how long they'd wait for somebody on their way from another course (ms)
const MOVE = 15000;          // and how long he has to look at how it went, before he's off after them (ms)
const PATIENCE = 10000;   // how long anyone's waited for (ms): they may have put their phone down
const recall = (code) => { for (const store of ['sessionStorage', 'localStorage']) try { const m = JSON.parse(globalThis[store].getItem(MINE) ?? 'null'); if (m && isRoom(m.code) && (!code || m.code === code)) return m; } catch { /* private mode */ } return null; };
// The lobby he was in a moment ago, if he's not left it. (null: none)
export const lately = () => { const m = recall(); return m && Date.now() - m.at < AWAY ? m.code : null; };
// Is he on this course by himself, with the others still there?
export const alone = (code, id) => !!code && recall(code)?.alone === id;
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class Lobby {
  // show(id): that card, or none. tap(el, fn): a button. relay: another one than the real one, for trying things out.
  // tidy(): everyone's skis put where they are. (The game does it as it goes; behind this card it isn't going.)
  // scout: { look(), stop() }: to look the mountain over from there, where there's a face to find a way down (scout.js).
  // dress: pals.js. course: { id, name }: the one he's on. known(id): can friends go down it together? called(id): its name. go(id, code): there, with that lot. change(): to pick another.
  // solo: there's no racing anyone from here. onOn(): he's in, or out.
  constructor({ run, player, camera, show, results, toast, tap, tidy, dress, touch, relay, course, known, called, go, change, solo = false, onOn = () => {}, scout = null }) {
    Object.assign(this, { run, player, camera, show, results, toast, tidy, dress, touch, relay, course, known, called, go, change, solo, onOn, scout }); this.looking = false; $('lScout').hidden = !scout; this.next = null; this.told = null; this.comingAt = null; this.touchedAt = Date.now();
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { this.touchedAt = Date.now(); }, true); $('lAlone').hidden = !solo; tap($('lAlone'), () => this.aside());
    // (waiting: at the gate, behind the card. set: who's there, in short; ready: whom each of the others has ready, that way; drawn: how often it's all been drawn since that changed.)
    this.waiting = false; this.set = null; this.ready = new Map(); this.drawn = 0; this.quick = 0; this.lateAt = null; this.fates = new Map();
    document.addEventListener('visibilitychange', () => { if (!this.line) return; this.drawn = this.quick = 0; if (!this.solo) this.tell(false); }); this.line = null; this.racing = false; this.n = 0; this.how = 'off'; this.saidAt = 0; this.tags = new Map(); this.v = new Vector3();
    const name = $('lName'); try { name.value = localStorage.getItem(NAME) ?? ''; } catch { /* private mode */ }
    // (What's typed here isn't for the skis.)
    for (const ev of ['keydown', 'keyup']) name.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && (e.key === 'Enter' || e.key === 'Escape')) name.blur(); });
    name.addEventListener('change', () => { try { localStorage.setItem(NAME, name.value); } catch { /* private mode */ } this.line?.call(name.value); });
    tap($('lSend'), () => this.send()); tap($('lStart'), () => { if ($('lStart').disabled) return; if (solo) change(); else this.line?.start(); }); tap($('lLeave'), () => this.leave()); tap($('lScout'), () => this.look()); tap($('lCourse'), () => { if (!$('lCourse').disabled) change(); }); $('lCourse').hidden = solo; $('lCourse').firstElementChild.textContent = course.name;
    setInterval(() => {
      if (!this.line || this.racing) return; this.fill(); if (this.how === 'on' && Date.now() - this.mine.at > 20000) this.note();
      if (this.waiting && !this.looking && Date.now() - this.touchedAt > AWAY) {
        // (Told when he's back, not while there's nobody looking.)
        this.leave(); this.change(); addEventListener('pointerdown', () => this.over('You’d been gone a quarter of an hour, so you’ve left your friends’ lobby.'), { once: true, capture: true });
      }
    }, 1000);
  }
  get on() { return !!this.line; }
  // (Is it points that count here?)
  get points() { return !this.solo && !!this.run.race.points; }
  get link() { const u = new URL(location.pathname, location.origin); u.searchParams.set('course', this.line.room?.course?.id ?? this.course.id); u.searchParams.set('room', this.line.code); return u.href; }

  // In: to one he's been asked to, or a new one. (quiet: he's there, but by himself for now.)
  open(code = null, quiet = false) {
    if (!this.line) {
      const fresh = !isRoom(code), was = fresh ? null : recall(code); this.mine = { code: fresh ? newRoom() : code, key: was?.key, alone: quiet ? this.course.id : null }; this.touchedAt = Date.now(); this.n = 0; this.how = 'off'; this.guests = null;
      this.line = new Friends(this.mine.code, $('lName').value, this.run.ctx.me.id, { who: (room) => this.who(room), at: (bytes) => this.heard(bytes), line: (how) => { this.how = how; this.fill(); } }, this.relay, { key: was?.key, keep: (key) => { this.mine.key = key; this.note(); }, at: this.course.id, alone: this.solo });
      if (!this.solo) this.guests = new Guests(this.run.race, () => this.line?.now ?? 0, this.dress, (bytes) => this.line?.say(bytes)); this.address(this.line.code); if (!quiet) this.run.toTop(true); this.onOn();
    }
    if (!quiet) this.gather();
  }
  note() { this.mine.at = Date.now(); for (const store of ['sessionStorage', 'localStorage']) try { globalThis[store].setItem(MINE, JSON.stringify(this.mine)); } catch { /* private mode */ } }
  heard(bytes) { if (this.solo) return; const p = unpack(bytes), m = p ? null : told(bytes); if (p) this.guests?.heard(p); else if (m?.kind === 'ready') { this.ready.set(m.slot, m.yes ? m.n : null); this.fill(); } else if (m) this.guests?.hear(m); }

  // ---------- another course ----------
  // (Nor for ever: the relay will have another race begun after so long, whoever's still out there.)
  get busy() { const R = this.line?.room?.race; return !!R && !R.over && this.line.now < R.at + LONGEST; }
  // He's picked one: everybody there. (Whoever's still on their way down this one, once they're down.)
  take(id) { if (!this.line?.open) return; this.eager = true; this.line.take(id); }
  // Is he where the others are? If not, after them: at once from this card; when he's down, from a race; and in a while, if he's looking at how it went.
  // (By himself somewhere, he's told, and left to it.)
  follow() {
    const to = this.line?.room?.course?.id, away = !!to && this.known(to) && (this.solo || to !== this.course.id); if (!away) { this.next = this.told = null; clearTimeout(this.going); this.going = null; return; }
    const news = this.told !== to && !this.eager; this.told = to; this.next = to;
    if (this.eager || this.waiting) { this.move(to); return; }
    if (news) this.over(this.solo ? `Your friends are at ${this.called(to)}.` : `Next up: ${this.called(to)}!`); if (!this.solo && !this.racing) this.going ??= setTimeout(() => { this.going = null; if (this.next && !this.racing) this.move(this.next); }, MOVE);
  }
  // (In front of whatever card's up.)
  over(text) { const e = $('toast'); this.toast(text); e.classList.add('over'); clearTimeout(this.under); this.under = setTimeout(() => e.classList.remove('over'), 5000); }
  // There, with them; or somewhere by himself.
  move(id) { if (this.looking) this.scout.stop(); this.line.moving(); this.leaveFor(id, null); }
  alone(id) { this.leaveFor(id, id); }
  leaveFor(id, by) { if (this.gone) return; this.gone = true; clearTimeout(this.going); this.mine.alone = by; this.note(); this.go(id, this.line.code); }

  // He's somebody else now.
  be(who) { this.line?.be(who.id); this.fill(); }
  // On with it by himself: they'll be there.
  aside() { this.waiting = false; this.show(null); }
  // Back to the others. (In the middle of a race: he's had enough of it.)
  gather() {
    if (this.solo) { this.waiting = true; this.touchedAt = Date.now(); this.fill(); this.show('lobby'); this.follow(); return; }
    if (this.racing) { this.line.out(this.n); this.stop(); } this.fates = new Map(this.guests.pals.map((r) => [r.i, r.out])); this.waiting = true; this.set = null; this.run.toTop(true); this.lineUp(); this.tidy(); this.fill(); this.show('lobby'); this.results.hide(); this.follow();
  }
  // Off to look the mountain over; and back. (The others are asked to wait for him: as long as they'd wait for anyone.)
  look() { if (!this.waiting || this.looking) return; this.looking = true; if (this.line?.open) this.tell(false); this.scout.look(); }
  looked() { if (!this.looking) return; this.looking = false; this.drawn = this.quick = 0; this.fill(); this.show('lobby'); }
  // Whoever's there, at the gate; and it's not off till all of them have been drawn on everybody's screen.
  lineUp() {
    const all = this.line?.room?.players, slot = this.line?.slot; if (!this.waiting || !all?.some((p) => p.slot === slot)) return;
    const set = all.reduce((a, p) => { for (const c of `${p.slot}${p.who} `) a = (a * 31 + c.charCodeAt(0)) & 0xffff; return a; }, 7) & 255; if (set === this.set) return;
    this.set = set; this.drawn = this.quick = 0; this.ready.delete(slot); this.guests.gather(all, slot); this.all(false); this.run.toTop(true); this.tidy();
  }
  // (Drawn, wherever they are: out of sight they'd be left for later.)
  all(culled) { for (const r of this.guests.race.racers) r.hoo?.root.traverse((o) => { if (!o.isMesh) return; o.userData.culled ??= o.frustumCulled; o.frustumCulled = culled && o.userData.culled; }); }
  tell(yes) { this.ready.set(this.line.slot, yes ? this.set : null); this.line.say(tell('ready', { n: this.set ?? 0, yes })); this.fill(); }
  // Every frame drawn behind the card. (The first with somebody new in it may take seconds. After a few quick ones, that's that.)
  idle() {
    if (!this.waiting || this.set === null || this.looking) return; const now = performance.now(), took = now - (this.idleAt ?? now); this.idleAt = now;
    this.drawn++; this.quick = took < 150 ? this.quick + 1 : 0; if (this.ready.get(this.line.slot) === this.set || !(this.drawn > 5 && (this.quick > 2 || this.drawn > 12))) return;
    this.all(true); this.tell(true);
  }
  leave() {
    for (const store of ['sessionStorage', 'localStorage']) try { globalThis[store].removeItem(MINE); } catch { /* private mode */ } clearTimeout(this.going); this.going = this.next = null;
    if (this.solo) { this.waiting = false; this.line?.leave(); this.line = null; this.address(null); this.show(null); this.onOn(); return; }
    if (this.run.race.only) { this.line?.leave(); this.go(this.course.id); return; }   // (it's no race without them: afresh, by himself)
    if (this.waiting) this.all(true); this.waiting = false; this.stop(); this.line?.leave(); this.line = null; this.guests?.off(); this.guests = null; this.address(null); this.run.toTop(true); this.show(null); this.onOn();
  }
  stop() { this.racing = false; this.guests?.rest(); if (this.line) this.line.steady = false; for (const e of this.tags.values()) e.remove(); this.tags.clear(); }
  // (On the address too: loaded again, he's back with them.)
  address(code) { const u = new URL(location.href); if (code) { u.searchParams.set('course', this.course.id); u.searchParams.set('room', code); } else u.searchParams.delete('room'); history.replaceState(null, '', u); }

  async send() {
    const url = this.link, b = $('lSend');
    if (this.touch && navigator.share) { try { await navigator.share({ title: 'Ski Curmudgeon', text: this.solo ? 'Come skiing with me!' : this.points ? `Beat my score on ${this.course.name}!` : `Race me down ${this.course.name}!`, url }); } catch { /* thought better of it */ } return; }
    try { await navigator.clipboard.writeText(url); b.textContent = 'Copied! Now send it'; } catch { getSelection().selectAllChildren($('lLink')); b.textContent = 'Copy it from here'; }
    clearTimeout(this.said); this.said = setTimeout(() => { b.textContent = this.sendWord; }, 2500);
  }
  get sendWord() { return this.touch && navigator.share ? 'Send the link' : 'Copy the link'; }

  // Something's changed: who's there, or how the race is going.
  who(room) {
    this.follow(); if (this.solo) { this.fill(); return; }
    const R = room.race, me = R?.racers.find((r) => r.slot === this.line.slot);
    if (R && me && R.n !== this.n && !R.over && (R.course ?? this.course.id) === this.course.id && me.time == null && !me.out && this.line.now < R.at + 2000) {
      if (this.looking) this.scout.stop(); if (this.waiting) this.all(true); this.waiting = false; this.n = R.n; this.racing = this.line.steady = true; this.guests.begin(R, me.slot); $('lName').blur(); this.show(null); this.results.hide(); this.run.toTop(true);
    }
    if (R && R.n === this.n && !this.waiting) { for (const line of this.guests.told(R)) if (this.racing && !this.run.end) this.toast(line); this.run.settle(); this.results.again(this.run.end); }
    // (Whoever's new hasn't heard who's ready.)
    if (this.waiting) { const was = this.set; this.lineUp(); if (was === this.set && this.ready.get(this.line.slot) === was) this.tell(true); }
    this.fill();
  }
  // Over the line; or he cut through the woods, and it doesn't count.
  home(end) { if (!this.racing) return; const { race } = this.run, me = race.chuck; if (end.cut && !race.points) this.line.out(this.n); else this.line.home(this.n, me.finished, race.points ? me.score : null); }
  // The avalanche has him, or the crevasse. (over: it's been long enough.)
  lost(over) { if (over) this.gather(); else if (this.racing) this.line.out(this.n); }
  // And that's him done, as far as the others can see.
  done() { if (!this.racing) return; this.line.say(pack(this.guests.where(this.player, true))); this.stop(); this.follow(); }

  // The card, as things are.
  fill() {
    const { line, solo } = this; if (!line) return; const room = this.how === 'on' ? line.room : null, R = room?.race, busy = this.busy, up = room?.players ?? [], slot = line.slot, now = performance.now();
    const all = [...up, ...(room?.away ?? []).map((p) => ({ ...p, away: true }))].sort((a, b) => a.slot - b.slot), called = (p) => p.name || castOf(p.who).name;
    // (On their way: they've set off after the others, or are about to. Whoever's only out of touch isn't waited for.)
    const racer = (p) => R?.racers.find((q) => q.slot === p.slot), out = (p) => { const r = racer(p); return busy && !!r && r.here && r.time == null && !r.out; }, coming = all.filter((p) => p.away && p.slot !== slot && (p.moving ? p.left == null || line.now - p.left < COMING : p.on && !p.alone && !out(p)));
    this.comingAt = coming.length ? this.comingAt ?? now : null; const held = coming.length > 0 && now - this.comingAt < COMING;
    const late = busy ? [] : up.filter((p) => this.ready.get(p.slot) !== this.set); this.lateAt = late.length ? this.lateAt ?? now : null; const slow = late.length > 0 && up.length > 1 && now - this.lateAt < PATIENCE, wait = !busy && (held || slow);
    $('lCourse').disabled = !room;
    $('lSay').textContent = this.how === 'full' ? 'That lobby’s full: seven’s the most it’ll take.' : !room ? 'Finding the others…' : all.length < 2 ? 'Send a friend the link. When they open it they’re in, and you stay together from one course to the next.' : solo ? 'Everybody here? Pick a course, and you all go. You stay together till somebody leaves.' : busy ? 'They’re on their way down. You’re in the next one.'
      : held ? `${coming.length > 1 ? 'The others are' : `${called(coming[0])} is`} on the way here.` : up.length < 2 ? 'Nobody else is here just now. They’ll turn up when they’re back.' : slow ? `Everybody here? Waiting for ${late.length > 1 ? 'everyone' : late[0].slot === slot ? 'your screen' : called(late[0])} to be ready.` : 'Everybody here? Then whoever’s quickest starts it.';
    $('lLink').textContent = this.link.replace(/^https?:\/\//, ''); if (!$('lSend').textContent) $('lSend').textContent = this.sendWord;
    const best = (R?.racers ?? []).filter((r) => r.points != null).sort((a, b) => b.points - a.points || a.time - b.time)[0];
    const rows = all.map((p) => {
      const r = racer(p), me = p.slot === slot, did = out(p) ? 'racing' : p.alone && !me ? (solo && p.on === this.course.id ? '' : `on ${this.called(p.on)}`) : p.away && !me ? (coming.includes(p) ? 'on the way' : 'away') : !r || R.course && R.course !== this.course.id ? '' : r.time != null ? (r.points != null ? `${num(r.points)} points${R.over && r === best ? ', the winner' : ''}` : clock(r.time, 2)) : r.out ? this.run.lostTo(this.fates.get(p.slot) ?? 'out') : R && r.here ? 'still out there' : '';
      const c = me ? this.run.ctx.me : castOf(p.who), li = make('li', `${me ? 'me' : ''}${p.away && !me ? ' away' : ''}`), pic = make('i'), who = make('b', '', me ? 'You' : p.name || c.name); pic.innerHTML = portrait(c.id); pic.style.background = SKIS[p.slot];
      if (me || p.name) who.append(make('small', '', `as ${c.name}`)); li.append(pic, who, make('span', '', did)); return li;
    });
    $('lWho').replaceChildren(...rows); const go = $('lStart'); go.disabled = !room || (!solo && (busy || up.length < 2 || wait)); go.textContent = solo ? 'Pick a course' : busy ? (this.points ? 'They’re at it…' : 'Racing…') : wait ? 'Getting ready…' : R?.over && R.course === this.course.id && up.length > 1 ? (this.points ? 'Go again' : 'Race again') : this.points ? 'Start' : 'Start the race';
  }

  // Every frame of a race: say where he is, now and then; and names over the others' heads.
  step() {
    if (!this.racing) return; const now = performance.now();
    if (now - this.saidAt > 1000 / SAYS - 6) { this.saidAt = now; this.line.say(pack(this.guests.where(this.player))); }
    // (And what he's got, as soon as it's any more; and now and then in case that got lost.)
    if (this.points) { const n = Math.round(this.run.race.chuck.score ?? 0); if (n !== this.toldOf || now - this.toldAt > 2000) { this.toldOf = n; this.toldAt = now; this.line.say(tell('score', { n: this.n, points: n })); } }
    for (const r of this.guests.pals) {
      let e = this.tags.get(r); if (!e) { e = make('div', 'who', r.name); document.body.append(e); this.tags.set(r, e); }
      const v = this.v.set(r.x, r.z + 2.5, -r.y).project(this.camera), far = Math.hypot(r.x - this.player.pos.x, r.y - this.player.pos.y), big = this.run.race.only, seen = !r.out && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && far < (big ? 700 : 140);
      // (On a whole mountain they're soon a long way off.)
      if (big) { const text = far > 60 ? `${r.name} ${Math.round(far / 10) * 10} m` : r.name; if (e.textContent !== text) e.textContent = text; }
      e.style.visibility = seen ? '' : 'hidden'; if (seen) { e.style.opacity = far > 100 ? 0.6 : 1; e.style.transform = `translate(${((v.x + 1) * innerWidth / 2).toFixed(1)}px,${((1 - v.y) * innerHeight / 2).toFixed(1)}px) translate(-50%,-100%)`; }
    }
  }
}
