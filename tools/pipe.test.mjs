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
