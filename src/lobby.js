// Racing friends: the card where they gather. One of them starts it, and sends the others a link; whoever opens it is in.
// When anyone says so they're all off together, and afterwards it's back here. (The line between them: friends.js. The race: guests.js.)
import { Friends, SAYS, newRoom, isRoom, pack, unpack, tell, told } from './friends.js';
import { Guests } from './guests.js';
import { castOf, portrait } from './cast.js';
import { clock } from './run.js';
import { Vector3 } from 'three';

// Which course it's to be is between them, not the relay's: it's in the link, and if somebody changes it the others are told, and
// go there too. (at: when that was, 0 if it's as it was in the link: the latest has it. It's a page for each course, so it's written down.)
const SINCE = 'skicurmudgeon.since', NAME = 'skicurmudgeon.name', $ = (id) => document.getElementById(id);
const SKIS = ['#2f6bd0', '#1f2f5c', '#7a4a9e', '#e07a2e', '#e98aa8', '#f2c14e', '#7a5a3a'];   // (each place's: hoo.js)
const LONGEST = 300000;   // (relay/rules.js's)
const PATIENCE = 10000;   // how long anyone's waited for (ms): they may have put their phone down
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class Lobby {
  // show(id): that card, or none. tap(el, fn): a button. relay: another one than the real one, for trying things out.
  // tidy(): everyone's skis put where they are. (The game does it as it goes; behind this card it isn't going.)
  // scout: { look(), stop() }: to look the mountain over from there, where there's a face to find a way down (scout.js).
  // dress: pals.js. course: { id, name }: the one he's on. known(id): is there such a course? go(id, code): there, with that lot. change(): to pick another.
  constructor({ run, player, camera, show, results, toast, tap, tidy, dress, touch, relay, course, known, go, change, scout = null }) {
    Object.assign(this, { run, player, camera, show, results, toast, tidy, dress, touch, relay, course, known, go, scout }); this.looking = false; $('lScout').hidden = !scout; this.next = null; this.since = 0; this.many = 0;
    // (waiting: at the gate, behind the card. set: who's there, in short; ready: whom each of the others has ready, that way; drawn: how often it's all been drawn since that changed.)
    this.waiting = false; this.set = null; this.ready = new Map(); this.drawn = 0; this.quick = 0; this.lateAt = null; this.fates = new Map();
    document.addEventListener('visibilitychange', () => { if (!this.line) return; this.drawn = this.quick = 0; this.tell(false); }); this.line = null; this.racing = false; this.n = 0; this.how = 'off'; this.saidAt = 0; this.tags = new Map(); this.v = new Vector3();
    const name = $('lName'); try { name.value = localStorage.getItem(NAME) ?? ''; } catch { /* private mode */ }
    // (What's typed here isn't for the skis.)
    for (const ev of ['keydown', 'keyup']) name.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && (e.key === 'Enter' || e.key === 'Escape')) name.blur(); });
    name.addEventListener('change', () => { try { localStorage.setItem(NAME, name.value); } catch { /* private mode */ } this.line?.call(name.value); });
    tap($('lSend'), () => this.send()); tap($('lStart'), () => { if (!$('lStart').disabled) this.line?.start(); }); tap($('lLeave'), () => this.leave()); tap($('lScout'), () => this.look()); tap($('lCourse'), () => { if (!$('lCourse').disabled) change(); }); $('lCourse').firstElementChild.textContent = course.name;
    setInterval(() => { if (this.line && !this.racing) this.fill(); }, 1000);
  }
  get on() { return !!this.line; }
  get link() { const u = new URL(location.pathname, location.origin); u.searchParams.set('course', this.course.id); u.searchParams.set('room', this.line.code); return u.href; }

  // In: to one he's been asked to, or a new one.
  open(code = null) {
    if (!this.line) {
      const fresh = !isRoom(code); this.n = 0; this.how = 'off'; this.guests = null;
      this.line = new Friends(fresh ? newRoom() : code, $('lName').value, this.run.ctx.me.id, { who: (room) => this.who(room), at: (bytes) => this.heard(bytes), line: (how) => { this.how = how; this.fill(); } }, this.relay);
      this.guests = new Guests(this.run.race, () => this.line?.now ?? 0, this.dress, (bytes) => this.line?.say(bytes)); this.since = this.then(this.line.code); this.address(this.line.code); this.run.toTop(true);
    }
    this.gather();
  }
  heard(bytes) { const p = unpack(bytes), m = p ? null : told(bytes); if (p) this.guests?.heard(p); else if (m?.kind === 'course') this.off(m); else if (m?.kind === 'ready') { this.ready.set(m.slot, m.yes ? m.n : null); this.fill(); } else if (m) this.guests?.hear(m); }

  // ---------- another course ----------
  // (Nor for ever: the relay will have another race begun after so long, whoever's still out there.)
  get busy() { const R = this.line?.room?.race; return !!R && !R.over && this.line.now < R.at + LONGEST; }
  then(code) { try { const [c, id, at] = (sessionStorage.getItem(SINCE) ?? '').split(' '); return c === code && id === this.course.id ? +at || 0 : 0; } catch { return 0; } }
  // He's picked one: everybody there. (Not while anyone's still on their way down this one.)
  take(id) { if (!this.line?.open || this.busy || id === this.course.id) return; const at = this.line.now; this.line.say(tell('course', { at, id })); this.move(id, at); }
  // Somebody says that's where they are, or are going.
  off({ slot, at, id }) {
    if (at < this.since || (at === this.since && slot > this.line.slot)) return; if (id === this.course.id) { this.since = at; this.note(id, at); return; } if (!this.known(id)) return;
    if (this.racing) this.next = [id, at]; else this.move(id, at);
  }
  note(id, at) { try { sessionStorage.setItem(SINCE, `${this.line.code} ${id} ${at}`); } catch { /* private mode */ } }
  move(id, at) { if (this.looking) this.scout.stop(); this.note(id, at); this.next = null; this.go(id, this.line.code); }

  // He's somebody else now.
  be(who) { this.line?.be(who.id); this.fill(); }
  // Back to the others. (In the middle of a race: he's had enough of it.)
  gather() { if (this.racing) { this.line.out(this.n); this.stop(); } this.fates = new Map(this.guests.pals.map((r) => [r.i, r.out])); this.waiting = true; this.set = null; this.run.toTop(true); this.lineUp(); this.tidy(); this.fill(); this.show('lobby'); this.results.hide(); if (this.next) this.move(...this.next); }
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
    if (this.run.race.only) { this.line?.leave(); this.go(this.course.id); return; }   // (it's no race without them: afresh, by himself)
    if (this.waiting) this.all(true); this.waiting = false; this.stop(); this.line?.leave(); this.line = null; this.guests?.off(); this.guests = null; this.address(null); this.run.toTop(true); this.show(null);
  }
  stop() { this.racing = false; this.guests?.rest(); if (this.line) this.line.steady = false; for (const e of this.tags.values()) e.remove(); this.tags.clear(); }
  // (On the address too: loaded again, he's back with them.)
  address(code) { const u = new URL(location.href); if (code) { u.searchParams.set('course', this.course.id); u.searchParams.set('room', code); } else u.searchParams.delete('room'); history.replaceState(null, '', u); }

  async send() {
    const url = this.link, b = $('lSend');
    if (this.touch && navigator.share) { try { await navigator.share({ title: 'Ski Curmudgeon', text: `Race me down ${this.course.name}!`, url }); } catch { /* thought better of it */ } return; }
    try { await navigator.clipboard.writeText(url); b.textContent = 'Copied! Now send it'; } catch { getSelection().selectAllChildren($('lLink')); b.textContent = 'Copy it from here'; }
    clearTimeout(this.said); this.said = setTimeout(() => { b.textContent = this.sendWord; }, 2500);
  }
  get sendWord() { return this.touch && navigator.share ? 'Send the link' : 'Copy the link'; }

  // Something's changed: who's there, or how the race is going.
  who(room) {
    // (Somebody new, or back: they may have an old link.)
    if (room.players.length !== this.many) { this.many = room.players.length; if (this.many > 1) this.line.say(tell('course', { at: this.since, id: this.course.id })); }
    const R = room.race, me = R?.racers.find((r) => r.slot === this.line.slot);
    if (R && me && R.n !== this.n && !R.over && me.time == null && !me.out && this.line.now < R.at + 2000) {
      if (this.looking) this.scout.stop(); if (this.waiting) this.all(true); this.waiting = false; this.n = R.n; this.racing = this.line.steady = true; this.guests.begin(R, me.slot); $('lName').blur(); this.show(null); this.results.hide(); this.run.toTop(true);
    }
    if (R && R.n === this.n && !this.waiting) { for (const line of this.guests.told(R)) if (this.racing && !this.run.end) this.toast(line); this.run.settle(); this.results.again(this.run.end); }
    // (Whoever's new hasn't heard who's ready.)
    if (this.waiting) { const was = this.set; this.lineUp(); if (was === this.set && this.ready.get(this.line.slot) === was) this.tell(true); }
    this.fill();
  }
  // Over the line; or he cut through the woods, and it doesn't count.
  home(end) { if (!this.racing) return; if (end.cut) this.line.out(this.n); else this.line.home(this.n, this.run.race.chuck.finished); }
  // The avalanche has him, or the crevasse. (over: it's been long enough.)
  lost(over) { if (over) this.gather(); else if (this.racing) this.line.out(this.n); }
  // And that's him done, as far as the others can see.
  done() { if (!this.racing) return; this.line.say(pack(this.guests.where(this.player, true))); this.stop(); }

  // The card, as things are.
  fill() {
    const { line } = this; if (!line) return; const room = this.how === 'on' ? line.room : null, R = room?.race, busy = this.busy, all = room?.players ?? [], slot = line.slot;
    const late = busy ? [] : all.filter((p) => this.ready.get(p.slot) !== this.set), now = performance.now(); this.lateAt = late.length ? this.lateAt ?? now : null; const wait = late.length > 0 && all.length > 1 && now - this.lateAt < PATIENCE;
    $('lCourse').disabled = !room || busy; $('lSay').textContent = this.how === 'full' ? 'That race is full: seven’s the most it’ll take.' : !room ? 'Finding the others…' : busy ? 'They’re on their way down. You’re in the next one.' : all.length < 2 ? 'Send a friend the link. When they open it, they’ll turn up here.' : wait ? `Everybody here? Waiting for ${late.length > 1 ? 'everyone' : late[0].slot === slot ? 'your screen' : late[0].name || castOf(late[0].who).name} to be ready.` : 'Everybody here? Then whoever’s quickest starts it.';
    $('lLink').textContent = this.link.replace(/^https?:\/\//, ''); if (!$('lSend').textContent) $('lSend').textContent = this.sendWord;
    const rows = all.map((p) => {
      const r = R?.racers.find((q) => q.slot === p.slot), did = !r ? '' : r.time != null ? clock(r.time, 2) : r.out ? this.run.lostTo(this.fates.get(p.slot) ?? 'out') : busy ? 'racing' : R && r.here ? 'still out there' : '', me = p.slot === slot;
      const c = me ? this.run.ctx.me : castOf(p.who), li = make('li', me ? 'me' : ''), pic = make('i'), who = make('b', '', me ? 'You' : p.name || c.name); pic.innerHTML = portrait(c.id); pic.style.background = SKIS[p.slot];
      if (me || p.name) who.append(make('small', '', `as ${c.name}`)); li.append(pic, who, make('span', '', did)); return li;
    });
    $('lWho').replaceChildren(...rows); const go = $('lStart'); go.disabled = !room || busy || all.length < 2 || wait; go.textContent = busy ? 'Racing…' : wait ? 'Getting ready…' : R?.over && all.length > 1 ? 'Race again' : 'Start the race';
  }

  // Every frame of a race: say where he is, now and then; and names over the others' heads.
  step() {
    if (!this.racing) return; const now = performance.now();
    if (now - this.saidAt > 1000 / SAYS - 6) { this.saidAt = now; this.line.say(pack(this.guests.where(this.player))); }
    for (const r of this.guests.pals) {
      let e = this.tags.get(r); if (!e) { e = make('div', 'who', r.name); document.body.append(e); this.tags.set(r, e); }
      const v = this.v.set(r.x, r.z + 2.5, -r.y).project(this.camera), far = Math.hypot(r.x - this.player.pos.x, r.y - this.player.pos.y), big = this.run.race.only, seen = !r.out && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && far < (big ? 700 : 140);
      // (On a whole mountain they're soon a long way off.)
      if (big) { const text = far > 60 ? `${r.name} ${Math.round(far / 10) * 10} m` : r.name; if (e.textContent !== text) e.textContent = text; }
      e.style.visibility = seen ? '' : 'hidden'; if (seen) { e.style.opacity = far > 100 ? 0.6 : 1; e.style.transform = `translate(${((v.x + 1) * innerWidth / 2).toFixed(1)}px,${((1 - v.y) * innerHeight / 2).toFixed(1)}px) translate(-50%,-100%)`; }
    }
  }
}
