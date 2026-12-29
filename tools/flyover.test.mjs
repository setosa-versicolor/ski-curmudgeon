import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera } from 'three';
import { buildMountain } from '../src/mountain.js';
import { startFlyover } from '../src/flyover.js';

test('Apex preview clears the snow, gate tops and start arch', t => {
  const L = buildMountain(JSON.parse(readFileSync(new URL('../courses/apex-line.json', import.meta.url))));
  const R = L.run, camera = new PerspectiveCamera();
  const panel = { querySelector: () => panel, focus() {}, style: {} };
  globalThis.document = { body: { append() {} }, createElement: () => panel };
  globalThis.addEventListener = () => {};
  t.after(() => { delete globalThis.document; delete globalThis.addEventListener; });
  const tour = startFlyover(L, camera, false, () => {}, 0);
  for (let i = 0; i < 2000; i++) {
    tour.seek(i / 2000);
    const { x, y, z } = camera.position;
    const { s, w } = R.frame(x, -z);
    const height = y - L.terrainHeight(x, -z) - L.snowDepthAt(x, -z);
    assert.ok(height > 5, 'snow at ' + s);
    if (Math.abs(s - L.course.banner.at) < 1) assert.ok(height > 8);
    for (const k of R.kickers) {
      if (Math.abs(s - k.at) < 1 && Math.abs(Math.abs(w - k.across) - k.gate) < 1.6)
        assert.ok(height > 6.3, 'gate at ' + k.at);
    }
  }
});
