import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMountain } from '../src/mountain.js';
import { Skis } from '../src/skis.js';
import { Grind } from '../src/rails.js';
import { Gates } from '../src/apex.js';

const course = JSON.parse(readFileSync(new URL('../courses/apex-line.json', import.meta.url)));

test('all four landings and the finish are reachable', () => {
  const L = buildMountain(course), R = L.run, gates = new Gates(course);
  const [x, y] = R.at(R.top);
  const player = {
    pos: { z: L.terrainHeight(x, y) }, keys: new Set(), stick: { x: 0, y: 0 },
    hv: {}, surf: L.surfaces, rig: { land() {} }, jumpHeld: false
  };
  const k = Object.assign(Object.create(Skis.prototype), {
    park: true, ctx: { player, L, puffs: { burst() {}, spawn() {} } },
    skis: [], poles: [], loose: [], pose() {}, effects() {}, crash(why) { assert.fail(why); }
  });
  k.grind = new Grind(k);
  k.equip(x, y, R.headingAt(R.top));
  let start = null;
  for (let i = 0; i < 3000; i++) {
    const j = gates.jumps[gates.index], p = k.s, { s, w } = R.frame(p.x, p.y);
    if (start === null && s >= course.banner.at) start = i;
    const delta = (j?.across ?? 0) - w;
    player.stick.x = p.air ? 0 : Math.max(-1, Math.min(1, -.11 * delta + .19 * p.vx));
    player.stick.y = !p.air && Math.abs(p.vy) > 24 ? -1 : 0;
    // Exercise the actual ski physics, substituting a held grab for the touch UI.
    const time = start === null ? 0 : (i - start) / 60;
    assert.equal(gates.check(s, w, p.air, p.airT > .2 && j?.grab, time, k.on), undefined);
    if (s > R.finish) {
      assert.equal(gates.index, 4);
      assert.ok(time < gates.limit);
      return;
    }
    k.step(1 / 60);
  }
  assert.fail('did not finish');
});

test('rejects missed lips, short and long landings, missed gates, missing grabs and timeouts', () => {
  const g = new Gates(course);
  const step = (d, air=false, side=0) => {
    const j = g.jumps[g.index];
    return g.check(j.at+d,j.across+side,air,false,10,true);
  };
  assert.match(step(5), /lip/);
  step(0,true);
  assert.match(step(8), /Short/);
  assert.match(step(45), /Long/);
  assert.equal(step(27), undefined);
  assert.match(step(46,false,6), /gate/);
  g.reset();
  g.index=1;
  step(0,true);
  assert.match(step(29), /grab/);
  assert.match(g.check(54,0,false,false,33,true), /time/);
});
