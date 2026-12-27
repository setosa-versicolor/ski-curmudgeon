// Skiing a course: down it as often as you like, crashing as spectacularly as you can. Starts at
// the top on skis. After a wipeout: clip back in where you are, or back to the top. Records (the
// longest flight, the biggest spin, the longest tumble…) are kept on this device.
import { Skis } from './skis.js';

const RECORDS = 'skicurmudgeon.records';

export class SkiRun {
  // ctx: { L, scene, player, puffs, trail, toast, fade, touch }
  constructor(ctx) {
    this.ctx = ctx;
    this.skis = new Skis(ctx);
    try { this.rec = JSON.parse(localStorage.getItem(RECORDS) ?? '{}') ?? {}; } catch { this.rec = {}; }
    this.skis.onLand = (a) => this.landed(a);
    this.skis.onCrash = (c) => {
      this.wipe = { ...c, from: { x: c.x, y: c.y } }; this.crashes++;
      ctx.toast(c.why === 'tree' ? 'THWACK!' : c.why === 'hard' ? 'SPLAT!' : c.air?.crash === 'flip' ? 'Upside down!' : c.air ? 'Sideways!' : 'Caught an edge!');
    };
  }

  // Back to the top of the run, on skis. (quiet: at once, without fading out first.)
  toTop(quiet = false) {
    const { player, L, fade } = this.ctx, R = L.run;
    if (player.tumble && !quiet) return false;
    const go = () => {
      if (player.tumble && !quiet) return;
      this.skis.unequip(); this.wipe = null; this.crashes = 0; this.fastest = 0; this.done = false;
      const [x, y] = R.at(R.top);
      player.spawn(x, y, (R.heading * 180) / Math.PI);
      this.skis.equip(x, y, R.heading);
    };
    if (quiet) go(); else fade(go);
    return true;
  }

  update(dt) {
    const { player, L, toast, touch } = this.ctx, R = L.run;
    this.skis.updateLoose(dt);
    const { s, w } = R.frame(player.pos.x, player.pos.y);
    if (this.skis.on) {
      this.fastest = Math.max(this.fastest, Math.hypot(this.skis.s.vx, this.skis.s.vy));
      if (!this.done && s > R.finish) {
        this.done = true;
        const kmh = Math.round(this.fastest * 3.6), best = this.record('speed', kmh, 'top speed');
        toast(`${this.crashes ? `Down, with ${this.crashes} wipeout${this.crashes > 1 ? 's' : ''}` : 'All the way down in one piece'}! Top speed ${kmh} km/h.${best ? ' New record!' : ''} ${touch ? 'Tap Top' : 'Press R'} to go again.`);
      }
    }
    // Too far off, or at the foot of the mountain: back up he goes.
    if ((s > R.bounds.bottom || Math.abs(w) > R.bounds.side) && !player.tumble && performance.now() > (this.sentAt ?? 0) + 1500) {
      this.sentAt = performance.now();
      toast(s > R.bounds.bottom ? 'That’s the end of the snow. Back to the top!' : 'Off the mountain! Back to the top.');
      this.toTop();
    }
    // After a wipeout: once he's come to rest, how it went.
    const c = this.wipe;
    if (c && !c.told && (!player.tumble || player.rag?.stage === 'lie' || player.rag?.stage === 'getup')) {
      c.told = true;
      const tumbled = Math.hypot(player.pos.x - c.from.x, player.pos.y - c.from.y), kmh = Math.round(c.sp * 3.6);
      const what = c.why === 'tree' ? 'Into a tree' : c.why === 'hard' ? 'Landed too hard' : c.air?.crash === 'flip' ? 'Landed upside down' : c.air ? 'Landed sideways' : 'Caught an edge';
      const news = [this.record('wipeout', tumbled, 'longest tumble'), this.record('crashSpeed', kmh, 'fastest crash')].filter(Boolean);
      // (Short: on a phone it shares the screen with him. The buttons say how to go on there.)
      toast(`WIPEOUT! ${what} at ${kmh} km/h, tumbled ${tumbled.toFixed(0)} m.${news.length ? ` New record: ${news.join(', ')}!` : ''}${touch ? '' : ' E: skis on, R: top.'}`);
    }
  }

  landed(a) {
    if (a.t < 0.45) return;
    const spins = Math.round(Math.abs(a.spin) / Math.PI) * 180, flips = Math.round(Math.abs(a.flips) / (Math.PI * 2));
    const trick = [spins >= 180 ? `${spins}` : '', flips ? `${flips > 1 ? (flips === 2 ? 'double ' : 'triple ') : ''}${a.flips > 0 ? 'front' : 'back'}flip` : ''].filter(Boolean).join(' ');
    const news = [this.record('air', +a.t.toFixed(2), 'most air'), this.record('jump', +a.dist.toFixed(1), 'longest jump'), spins && this.record('spin', spins, 'biggest spin'), flips && this.record('flips', flips, 'most flips')].filter(Boolean);
    if (a.t > 0.9 || trick) this.ctx.toast(`${trick ? trick.toUpperCase() + '! ' : ''}${a.t.toFixed(1)} s, ${a.dist.toFixed(0)} m.${a.into < -10 ? ' Stomped it!' : ''}${news.length ? ` New record: ${news.join(', ')}!` : ''}`);
  }

  // A new best? (Saved; returns its name for the toast.)
  record(key, value, name) {
    if (!(value > (this.rec[key] ?? 0))) return null;
    this.rec[key] = value; try { localStorage.setItem(RECORDS, JSON.stringify(this.rec)); } catch { /* private mode */ }
    return name;
  }

  // His speed, along the top (or, off his skis, his records).
  meter() {
    const s = this.skis.s;
    if (this.skis.on) {
      const sp = Math.hypot(s.vx, s.vy);
      return { label: `${Math.round(sp * 3.6)} km/h${s.air ? ` · AIRBORNE ${s.airT.toFixed(1)} s` : ''}`, value: sp / 30, warn: sp > 22 };
    }
    const r = this.rec;
    return { label: `Best: ${r.air ? `${r.air} s of air` : 'no air yet'}${r.wipeout ? ` · ${r.wipeout.toFixed(0)} m tumble` : ''}${r.spin ? ` · ${r.spin}°` : ''}`, value: 0, warn: false };
  }

  // Off his skis and on his feet: he can clip back in.
  get canClipIn() { return !this.skis.on && !this.ctx.player.tumble; }
  clipIn() {
    const { player } = this.ctx;
    if (!this.canClipIn) return;
    this.skis.unequip();
    this.skis.equip(player.pos.x, player.pos.y, player.heading);
  }
}
