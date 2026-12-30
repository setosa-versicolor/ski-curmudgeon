// Headless runs using the production slope, controls, takeoffs and landings.
// Only the renderer is stubbed. Run with Node 22.15+.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const hook = registerHooks({
  resolve(id, context, next) {
    if (id === 'three' || id.startsWith('three/')) {
      return { shortCircuit: true, url: 'data:text/javascript,export const mergeGeometries=null' };
    }
    return next(id, context);
  },
});
const { buildMountain } = await import('../src/mountain.js');
const { Skis } = await import('../src/skis.js');
hook.deregister();
const L = buildMountain(JSON.parse(readFileSync(new URL('../courses/neon-gully.json', import.meta.url))));
const R = L.run;

test('both lips rise 12 metres above the floor', () => {
  for (const down of [60, 400, 800]) {
    const height = w => L.terrainHeight(...R.at(down, w));
    for (const w of [-R.pipe.lip, R.pipe.lip]) assert.ok(Math.abs(height(w) - height(0) - 12) < 0.01);
  }
});

function ride(fps, steer) {
  const player = { pos: { z: 500 }, keys: new Set(), stick: { x: 0, y: 0 },
    surf: L.surfaces, hv: {}, rig: { land() {} }, stumble() { assert.fail('unexpected crash'); } };
  const jumps = [];
  const skis = Object.assign(Object.create(Skis.prototype), {
    park: true, ctx: { player, L, puffs: { burst() {} } }, skis: [], poles: [],
    pose() {}, effects() {}, onLand(a) {
      const { x, y } = this.s;
      const inset = R.pipe.lip - Math.abs(R.frame(x, y).w);
      assert.ok(inset >= 1 && inset <= 2, 'landing inset ' + inset);
      jumps.push(a.t);
    },
  });
  skis.equip(...R.at(R.top, 2), R.headingAt(R.top));
  for (let i = 0; i < 180 * fps; i++) {
    const s = skis.s, { s: down, w } = R.frame(s.x, s.y);
    if (down >= R.finish) return { jumps, w };
    player.keys.clear();
    if (!s.air) steer(player, jumps.length, down);
    skis.step(1 / fps);
  }
  assert.fail('did not finish');
}

for (const fps of [20, 60, 120]) {
  test('neutral and brake keep the chosen offset at ' + fps + ' fps', () => {
    for (const input of [() => {}, p => p.keys.add('KeyS')]) {
      const { jumps, w } = ride(fps, input);
      assert.equal(jumps.length, 0);
      assert.ok(Math.abs(w - 2) < 0.01);
    }
  });
  test('a single approach never starts an automatic sequence at ' + fps + ' fps', () => {
    const { jumps } = ride(fps, (p, n, down) => {
      if (!n && down > 60) p.keys.add('KeyA');
    });
    assert.equal(jumps.length, 1);
  });
  test('alternating stick input links wall launches at ' + fps + ' fps', () => {
    const { jumps } = ride(fps, (p, n, down) => {
      p.stick.x = down > 60 && down < 740 ? (n % 2 ? 1 : -1) : 0;
    });
    assert.ok(jumps.length >= 8);
  });
}

function touchdown(w, spin, flip, impact = 8) {
  const [x, y] = R.at(200, w), slope = w ? 2 : 0;
  const s = { x, y, vx: 0, vy: -16, vz: -impact * Math.hypot(1, slope),
    h: -Math.PI / 2 + spin, spinAcc: spin, flip, flipAcc: flip, airT: 2, line: [] };
  const skis = Object.assign(Object.create(Skis.prototype), {
    s, ctx: { L, player: { rig: { land() {} } }, puffs: { burst() {} } },
    slopeAt: () => ({ x: slope, y: 0 }), crash() {},
  });
  skis.land(L.terrainHeight(x, y));
  return skis.lastAir.crash;
}

test('small misses get wall-only forgiveness, larger misses still crash', () => {
  for (const w of [-13, 13]) {
    assert.equal(touchdown(w, Math.PI + 0.65, 0), undefined);
    assert.equal(touchdown(w, Math.PI + 0.69, 0), 'across');
    assert.equal(touchdown(w, Math.PI / 2, 0), 'across');
    assert.equal(touchdown(w, 0, 0.83), undefined);
    assert.equal(touchdown(w, 0, 0.87), 'flip');
    assert.equal(touchdown(w, 0, Math.PI), 'flip');
    assert.equal(touchdown(w, 0, 0, 18), 'hard');
  }
  assert.equal(touchdown(0, Math.PI + 0.65, 0), 'across');
  assert.equal(touchdown(0, 0, 0.83), 'flip');
});

// Up the wall and off it. off: how far he's turned (or, flip, flipped) at the moment he stops, early (s) before he'd be down.
// Then ridden on for a while, with his skis' angle to the way he's going all along.
const FLIGHT = {};
function fly(fps, off = 0, early = 0, flip = false, then = () => {}) {
  const player = { pos: { z: 500 }, keys: new Set(), stick: { x: 0, y: 0 }, surf: L.surfaces, hv: {}, rig: { land() {} }, stumble() {} };
  const lands = [], angles = []; let crash = null, letGo = false;
  const k = Object.assign(Object.create(Skis.prototype), { park: true, ctx: { player, L, puffs: { burst() {} } }, skis: [], poles: [], pose() {}, effects() {},
    onLand(a) { lands.push(a); }, crash(why) { crash = this.lastAir?.crash ?? why; this.on = false; } });
  k.equip(...R.at(R.top, 2), R.headingAt(R.top));
  for (let i = 0; i < 30 * fps && k.on; i++) {
    const s = k.s, down = R.frame(s.x, s.y).s;
    player.keys.clear();
    if (!lands.length) {
      if (!s.air) { if (down > 60) player.keys.add('KeyA'); }
      else if (off && !letGo) {
        if (s.airT >= FLIGHT.t - early) { letGo = true; if (flip) s.flip = s.flipAcc = off; else { s.h -= off - s.spinAcc; s.spinAcc = off; } }
        s.idle = 0;
      }
    } else if (then(k, player, lands) === false) break;
    k.step(1 / fps);
    if (k.on && lands.length && !s.air) angles.push(Math.cos(s.h - Math.atan2(s.vy, s.vx)));
  }
  return { crash, lands, angles };
}
FLIGHT.t = fly(60, 0, 0, false, () => false).lands[0].t;
const deg = Math.PI / 180, briefly = (n) => (k, p, lands) => (k.count = (k.count ?? 0) + 1) < n;

test('stop spinning near enough and early enough, and he comes round to land', () => {
  for (const fps of [30, 60, 120]) for (const [off, flip] of [[180 + 55, false], [180 - 55, false], [-360 - 55, false], [360 + 70, true], [-360 + 70, true]])
    assert.equal(fly(fps, off * deg, 0.7, flip, briefly(1)).crash, null, `${off} at ${fps} fps`);
});
test('sideways, half over, or let go too late, he still falls', () => {
  for (const early of [0.1, 0.7]) {
    assert.equal(fly(60, 90 * deg, early).crash, 'across');
    assert.equal(fly(60, 180 * deg, early, true).crash, 'flip');
  }
  assert.equal(fly(60, 235 * deg, 0.1).crash, 'across');
  assert.equal(fly(60, 430 * deg, 0.1, true).crash, 'flip');
});
test('nothing brings him round while he is still spinning', () => {
  const s = { idle: 0, spinAcc: 3, h: 0, flip: 0.5, flipAcc: 0.5 };
  Skis.prototype.settle.call({ s }, 0.1, 0);
  assert.deepEqual(s, { idle: 0, spinAcc: 3, h: 0, flip: 0.5, flipAcc: 0.5 });
});
test('landed backwards he rides out backwards, off the next wall too, and a 180 turns him forwards again', () => {
  for (const fps of [20, 60, 120]) {
    const back = fly(fps, Math.PI, 0.7, false, briefly(fps * 1.5));
    assert.equal(back.crash, null);
    assert.ok(back.angles.length > fps && back.angles.every((c) => c < -0.75), 'stays backwards');
    // (Up the other wall and off it: straight, then with a half turn.)
    for (const turn of [0, Math.PI]) {
      let turned = false, n = 0, last = null;
      const r = fly(fps, Math.PI, 0.7, false, (k, p, lands) => {
        const s = k.s;
        if (lands.length === 1) { if (!s.air) p.keys.add('KeyD'); else if (!turned && s.airT > 0.6) { turned = true; s.h -= turn; s.spinAcc += turn; } }
        else { last = Math.cos(s.h - Math.atan2(s.vy, s.vx)); if (++n > fps / 2) return false; }
      });
      assert.equal(r.crash, null); assert.equal(r.lands.length, 2);
      assert.ok(turn ? last > 0.9 : last < -0.9, `turned ${turn}: ${last}`);
    }
  }
});
