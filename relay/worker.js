// The relay: what friends racing each other are joined up by. (The game itself is only files, on GitHub Pages.)
// It runs on Cloudflare, a Room for each invitation, and does as little as it can: it knows who's there, says
// when they're off, passes on where each of them is, and writes down when they're home. src/friends.js is the
// other end of it.
//
// What's said (JSON), to it:   { t: 'name', name } · { t: 'who', who } · { t: 'start' } · { t: 'home', n, time } · { t: 'out', n } · { t: 'clock', c }
// and by it:                   { t: 'hi', slot } · { t: 'who', … } (room(), below: all there is to know, whenever any of it
//                              changes) · { t: 'clock', c, now }
// A room's for as long as they like, whichever courses they go down: { t: 'course', id } takes everyone there, { t: 'moving' } is somebody on
// their way (every course is a page of its own, so their line drops), and { t: 'bye' } is the only way to leave at once. Anyone else whose line
// drops keeps their place a good while (AWAY).
// Anything in bytes is where somebody is, or the Hoos are, or who's bumped into whom (src/friends.js): passed on to the others as it is, but for the first byte, whose it is.
import { DurableObject } from 'cloudflare:workers';
import { ROOM, LEAD, tidy, cast, place, still, atGate, newRace, seat, over, view } from './rules.js';

const HOMES = [/^https:\/\/setosa-versicolor\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const BYTES = 640, WORDS = 400, RATE = 90;   // (the longest it'll pass on, or read; and how many a second from any one of them)
const QUIET = 50000;                         // nothing heard for so long (ms): they've gone, whatever their connection says

export default {
  async fetch(req, env) {
    const url = new URL(req.url), code = /^\/room\/([a-z]+)$/.exec(url.pathname)?.[1];
    if (!code || !ROOM.test(code)) return new Response('Ski Curmudgeon’s relay. Nothing to see here.\n', { status: url.pathname === '/' ? 200 : 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (!HOMES.some((h) => h.test(req.headers.get('Origin') ?? ''))) return new Response('Not from here', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sent = new Map();
    // (It's put to sleep between races, and wakes with nothing but what was written down.)
    ctx.blockConcurrencyWhile(async () => { this.race = (await ctx.storage.get('race')) ?? null; this.away = (await ctx.storage.get('away')) ?? []; this.course = (await ctx.storage.get('course')) ?? null; });
  }

  // key: who it is. Only they know their own, so they can have their place back, if their connection drops or they go to another course.
  // page: which page of theirs. (Another one than was racing: that's him out of the race.) on: which course it's on; alone: by himself.
  // stay: they'll say so when they leave. (Not said by a page from before there was a lobby: once gone, those are gone.)
  async fetch(req) {
    const url = new URL(req.url), key = url.searchParams.get('key') ?? '', name = tidy(url.searchParams.get('name')), who = cast(url.searchParams.get('who')), page = (url.searchParams.get('page') ?? '').slice(0, 40), on = place(url.searchParams.get('on')), alone = url.searchParams.has('alone'), stay = url.searchParams.has('stay');
    if (!/^[a-z0-9]{16,40}$/.test(key)) return new Response('Who?', { status: 400 });
    const now = Date.now(); this.sweep(now);
    let slot = null;
    for (const [ws, me] of this.here()) if (me.key === key) { slot = me.slot; this.drop(ws, 'Elsewhere'); }
    slot ??= this.away.find((o) => o.key === key)?.slot ?? null; let away = still(this.away, now).filter((o) => o.key !== key); const all = this.here().map(([, me]) => me);
    if (!all.length && !away.length) this.course = null;   // (nobody left: it's wherever the next one is)
    // (Full? Then whoever's been out of touch the longest makes room.)
    const sit = () => seat([...all, ...away], this.race, key, slot, now); let sat = sit(); while (sat === null && away.length) { const old = away.reduce((a, b) => (b.left < a.left ? b : a)); away = away.filter((o) => o !== old); sat = sit(); } slot = sat;
    await this.gone(away); if (!this.course && on && !alone && slot !== null) await this.goTo(on, now);
    const him = this.race?.racers.find((r) => r.key === key); if (him && (him.page ?? page) !== page && him.time == null && !him.out) { him.out = true; await this.keep(this.race); }
    const { 0: theirs, 1: mine } = new WebSocketPair(); this.ctx.acceptWebSocket(mine);
    // (Said to them, not refused: a page can't see why it's been refused.)
    if (slot === null) { mine.close(4001, 'Full'); return new Response(null, { status: 101, webSocket: theirs }); }
    mine.serializeAttachment({ key, page, slot, name, who, on, alone, stay, seen: now });
    mine.send(JSON.stringify({ t: 'hi', slot })); this.tell();
    return new Response(null, { status: 101, webSocket: theirs });
  }

  here() { return this.ctx.getWebSockets().map((ws) => [ws, ws.deserializeAttachment()]).filter(([, me]) => me && !me.gone); }
  // (left: they said so. Else they've only lost touch.)
  drop(ws, why, left = false) { const me = ws.deserializeAttachment(); if (me && !me.gone && me.stay && !left && why !== 'Elsewhere') { const { key, slot, name, who, moving } = me; this.gone([...this.away.filter((o) => o.key !== key), { key, slot, name, who, moving: !!moving, left: Date.now() }]); } if (me) ws.serializeAttachment({ ...me, gone: true }); this.sent.delete(ws); try { ws.close(4000, why); } catch { /* gone already */ } }
  sweep(now) { let any = false; const away = still(this.away, now); if (away.length !== this.away.length) { this.gone(away); any = true; } for (const [ws, me] of this.here()) if (now - me.seen > QUIET) { this.drop(ws, 'Gone quiet'); any = true; } return any; }
  tell() { const text = JSON.stringify({ t: 'who', ...view(this.here().map(([, me]) => me), this.race, Date.now(), this.away, this.course) }); for (const [ws] of this.here()) try { ws.send(text); } catch { /* going */ } }
  async keep(race) { this.race = race; await this.ctx.storage.put('race', race); }
  async gone(away) { this.away = away; await this.ctx.storage.put('away', away); }
  async goTo(id, at) { this.course = { id, at }; await this.ctx.storage.put('course', this.course); }

  async webSocketMessage(ws, data) {
    const me = ws.deserializeAttachment(), now = Date.now(); if (!me || me.gone) return;
    // (Far more than the game would ever send: somebody else's idea of fun.)
    const q = this.sent.get(ws) ?? { at: now, n: 0 }; if (now - q.at > 1000) { q.at = now; q.n = 0; } this.sent.set(ws, q); if (++q.n > RATE) { this.drop(ws, 'Too much'); this.tell(); return; }
    if (typeof data !== 'string') {
      if (data.byteLength < 2 || data.byteLength > BYTES) return;
      new Uint8Array(data)[0] = me.slot;
      for (const [o, him] of this.here()) if (him.slot !== me.slot) try { o.send(data); } catch { /* going */ }
      return;
    }
    if (data.length > WORDS) return; let m; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object') return;
    const race = this.race, him = race?.racers.find((r) => r.key === me.key);
    if (m.t === 'clock') { ws.serializeAttachment({ ...me, seen: now }); ws.send(JSON.stringify({ t: 'clock', c: Number(m.c) || 0, now })); if (this.sweep(now)) this.tell(); return; }
    if (m.t === 'name') { ws.serializeAttachment({ ...me, seen: now, name: tidy(m.name) }); this.tell(); return; }
    if (m.t === 'who') { ws.serializeAttachment({ ...me, seen: now, who: cast(m.who) }); this.tell(); return; }
    if (m.t === 'bye') { this.drop(ws, 'Bye', true); this.tell(); return; }
    if (m.t === 'moving') { ws.serializeAttachment({ ...me, seen: now, moving: true }); this.tell(); return; }
    if (m.t === 'course') { const id = place(m.id); if (id) await this.goTo(id, now); this.tell(); return; }
    if (m.t === 'start') {
      this.sweep(now); const all = this.here().map(([, o]) => o), up = all.filter((o) => atGate(o, this.course)); if (up.length < 2 || !over(race, all, now)) { this.tell(); return; }
      await this.keep(newRace(up, (race?.n ?? 0) + 1, now + LEAD, this.course)); this.tell(); return;
    }
    if (!him || m.n !== race.n || him.time != null || him.out) return;
    if (m.t === 'home') { const t = Number(m.time); if (!(t > 5 && t < (now - race.at) / 1000 + 1.5)) return; him.time = Math.round(t * 1000) / 1000; await this.keep(race); this.tell(); }
    if (m.t === 'out') { him.out = true; await this.keep(race); this.tell(); }
  }
  webSocketClose(ws) { const me = ws.deserializeAttachment(); if (me && !me.gone) { this.drop(ws, 'Bye'); this.tell(); } }
  webSocketError(ws) { this.webSocketClose(ws); }
}
