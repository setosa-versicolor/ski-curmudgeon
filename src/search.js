// The back country: fall over, and nobody hands him his skis back. He's to have his fall, get up, and walk to something of his
// (a ski or a pole: any one of them will do) before he can clip in again. (On a course with `search`. Elsewhere: run.js, canClipIn.)
//
// He mostly ends up well below where his things did, now and then down a cliff from the lot of them. So as he gets up, it's
// seen what he could walk to; and if none of it's near enough, something of his has come down the hill after him.
import * as THREE from 'three';

const REACH = 1.4;                   // near enough to pick up (m)
const NEAR = 22, FAR = 40;           // as he gets up, there's something no farther than this (m); and if he's getting nowhere, than that
const BROUGHT = [8, 16];             // what's come down after him lies this far from him
const LOST = 7;                      // no nearer to it in this long (s): is there still a way to it? And twice that: never mind if there is, he's not finding it
const CELL = 0.8, STEP = 0.7, DROP = 2.5;   // how the ground's looked over: every so often (m); how steep he can climb (cornerwise too, so less than chuck.js lets him straight on), and what he won't step off
// (On a face as steep as The Bad Idea's, `search` says how much steeper he can climb, and how much farther he has to: { climb, near, brought }.)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), R2 = Math.SQRT1_2;
const ARROWS = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'];

export class Search {
  // ctx: SkiRun's. skis: skis.js's (loose: what's flown off him).
  constructor(ctx, skis) { const own = ctx.L.course?.search; Object.assign(this, { ctx, skis, climb: own?.climb ?? STEP, near: own?.near ?? NEAR, brought: own?.brought ?? BROUGHT }); skis.showy = true;
    // Over the nearest of them, to be seen from a way off.
    const g = new THREE.ConeGeometry(0.3, 0.62, 4); g.rotateX(Math.PI);
    this.mark = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#ff5a1f', emissive: '#ff4a10', emissiveIntensity: 0.7, roughness: 0.6 })); this.mark.visible = false; ctx.scene.add(this.mark);
    this.lost();
  }
  // He's just come off them.
  lost() { this.got = this.target = null; this.up = false; this.best = Infinity; this.t = this.stalls = 0; }
  // (Over the line, none of it matters.)
  rest() { this.ctx.player.hurry = this.mark.visible = false; }
  get looking() { return !this.skis.on && !this.got && this.skis.loose.length > 0; }

  // Everywhere he could walk to from where he is, as far as `far`, and pretty well straight: not the long way round a cliff.
  // (n: how many steps it takes.)
  ground(far) {
    const { player } = this.ctx, { x, y, z } = player.pos, cells = [{ x, y, z, i: 0, j: 0, n: 0 }], seen = new Set(['0,0']);
    for (let q = 0; q < cells.length; q++) {
      const c = cells[q];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const i = c.i + di, j = c.j + dj, k = `${i},${j}`; if (seen.has(k) || Math.hypot(i, j) * CELL > far) continue;
        const g = player.groundAt(x + i * CELL, y + j * CELL, c.z);
        if (g === null || g - c.z > 0.12 + CELL * this.climb || g < c.z - DROP) continue;   // (there may be another way round to it)
        seen.add(k); cells.push({ x: x + i * CELL, y: y + j * CELL, z: g, i, j, n: c.n + 1 });
      }
    }
    return cells.filter((c) => c.n <= (Math.abs(c.i) + Math.abs(c.j)) * 1.25 + 3);
  }
  // What's he to look for? If there's no getting to any of it, the nearest is brought to where he can. True if it was.
  // (bring: whether there is or not.)
  look(far, bring = false) {
    const { pos } = this.ctx.player, cells = this.ground(far), all = this.skis.loose, off = (it, c) => Math.hypot(it.p.x - c.x, -it.p.z - c.y);
    for (const it of all) it.ok = !bring && cells.some((c) => off(it, c) < REACH * 0.85 && Math.abs(it.p.y - c.z) < DROP);
    this.t = 0;
    if (all.some((it) => it.ok)) return false;
    const it = all.reduce((a, b) => (off(b, pos) < off(a, pos) ? b : a)), away = (c) => Math.hypot(c.x - pos.x, c.y - pos.y);
    const [least, most] = bring ? BROUGHT : this.brought, good = cells.filter((c) => away(c) > least && away(c) < most);   // (he's had trouble enough: near him)
    const to = good.length ? good.reduce((a, b) => (off(it, b) < off(it, a) ? b : a)) : cells.reduce((a, b) => (away(b) > away(a) ? b : a));
    // (Standing up out of the snow.)
    const g = this.skis.surface(to.x, to.y, to.z + 1) ?? to.z; it.p.set(to.x, g + (it.pole ? 0.85 : 0.45), -to.y); this.stand(it, Math.random() * 6.28); it.low = it.p.y; it.rest = it.ok = true;
    this.best = Infinity; this.stalls = 0; return true;
  }
  // Upright: a ski tip up, a pole grip up. (yaw: which way it faces.)
  stand(it, yaw) {
    const s = Math.sin(yaw / 2), c = Math.cos(yaw / 2);
    if (it.pole) it.q.set(0, s, 0, c); else it.q.set(-c * R2, s * R2, s * R2, c * R2);
    it.mesh.position.copy(it.p); it.mesh.quaternion.copy(it.q);
  }

  update(dt) {
    const { player, L, toast, sound } = this.ctx, { skis } = this, P = player.pos;
    player.hurry = this.looking && !player.tumble; this.mark.visible = false;   // (hurry: no dawdling)
    if (skis.on) { if (this.got || this.up) this.lost(); return; }
    // (What's come down on top of his things, they're on top of.)
    if (L.flowAt) for (const it of skis.loose) if (it.rest && it !== this.got) { it.low ??= it.p.y; it.p.y = it.low + Math.max(0, L.flowAt(it.p.x, -it.p.z).up); it.mesh.position.copy(it.p); }
    if (this.got) {
      const arm = player.rig.arms?.at(-1); if (!arm?.hand) return;
      arm.hand.getWorldPosition(this.got.p); this.stand(this.got, player.heading + Math.PI / 2); return;
    }
    if (!this.looking) return;
    if (player.tumble) { this.up = false; this.target = null; return; }
    if (!this.up) {
      if (skis.loose.some((it) => !it.rest && it.t < 15)) return;   // (still coming down)
      this.up = true; this.best = Infinity; this.stalls = 0; for (const it of skis.loose) it.rest = true;
      this.look(this.near); this.falls = (this.falls ?? 0) + 1;
      toast(this.falls === 1 ? 'Where’s my stuff?! Go and find a ski, or a pole.' : this.falls % 2 ? 'Oh, for… Where did it all go?' : 'Now where are my skis?');
    }
    const far = (it) => Math.hypot(it.p.x - P.x, -it.p.z - P.y);
    const it = this.target = skis.loose.filter((q) => q.ok).reduce((a, b) => (a && far(a) <= far(b) ? a : b), null), d = this.d = far(it);
    if (d < REACH && Math.abs(it.p.y - P.z) < DROP) {
      this.got = it; this.target = null; player.hurry = false; sound?.mark('gate');
      toast(it.pole ? 'Found a pole! That’ll do.' : 'Found a ski! That’ll do.'); return;
    }
    const m = this.mark, bob = this.bob = (this.bob ?? 0) + dt; m.visible = true; m.position.set(it.p.x, it.p.y + 1.7 + 0.14 * Math.sin(bob * 4), it.p.z); m.rotation.y = bob * 1.6;
    // Getting nowhere: he may have dropped down something he can't get back up.
    if (d < this.best - 1) { this.best = d; this.t = this.stalls = 0; } else if ((this.t += dt) > LOST && player.onGround && this.look(Math.max(FAR, this.near), ++this.stalls > 1)) toast('Something came sliding down after you.');
  }

  // For the plate along the top: what's nearest, which way (as the camera looks), and how far.
  get label() {
    const it = this.target; if (!it) return 'Where’s my stuff?';
    const { pos, yaw } = this.ctx.player, a = wrap(Math.atan2(-it.p.z - pos.y, it.p.x - pos.x) - yaw);
    return `${it.pole ? 'Pole' : 'Ski'} ${ARROWS[(Math.round(a / (Math.PI / 4)) + 8) % 8]} ${Math.max(1, Math.round(this.d))} m`;
  }
}
