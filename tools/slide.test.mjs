// Snow on the move (src/snow/slide.js) and what breaks off (src/snow/lips.js), on a plain slope.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SnowSlide } from '../src/snow/slide.js';
import { Lips, overSnow } from '../src/snow/lips.js';

// A slope 60 m long that runs out onto the flat, with half a metre of snow on it (flat: none).
const hill = (deep = 0.5) => {
  const h = (x, y) => Math.max(0, 60 - x) * 0.8, L = { terrainHeight: h, snowDepthAt: () => deep, iceAt: () => 0, rockAt: () => 0, landHeight: h, surfaces: (x, y) => [h(x, y)], snowAt: () => ({ ice: 0, loose: 0 }) };
  L.run = { frame: (x, y) => ({ s: x, w: y }), at: (s, w) => [s, w], headingAt: () => 0, centre: () => 0 };
  L.ravine = { x0: -10, y0: -40, s: 0.5, nx: 401, ny: 161, half: () => 6, band: { side: 38 } };
  return L;
};
const lying = (S) => { let sum = 0; for (let k = 0; k < S.X.length; k++) sum += S.X[k] + S.h[k]; return sum; };

test('a slide runs down, takes snow along, stops on the flat, and loses none', () => {
  const S = new SnowSlide(hill()); S.pour(10, 0, 40, 0, 0, 3); let fastest = 0;
  for (let i = 0; i < 60 * 40; i++) { S.update(1 / 60); for (const k of S.fast) fastest = Math.max(fastest, Math.hypot(S.u[k], S.v[k])); }
  assert.ok(fastest > 7, `fastest ${fastest}`); assert.ok(S.volume > 60, `volume ${S.volume}`);
  assert.equal(S.live.length, 0); assert.ok(Math.abs(lying(S) - 40) < 0.5, `lying ${lying(S)}`);
  let far = 0, sum = 0; for (let k = 0; k < S.X.length; k++) if (S.X[k] > 0.05) { sum += S.X[k]; far += S.X[k] * S.where(k)[0]; }
  assert.ok(far / sum > 50, `came to rest round ${far / sum}`);
  S.reset(); assert.equal(lying(S), 0);
});

test('the same at 30 frames a second as at 60', () => {
  const at = (fps) => { const S = new SnowSlide(hill()); S.pour(10, 0, 40, 0, 0, 3); for (let i = 0; i < fps * 6; i++) S.update(1 / fps); return S.volume; };
  assert.ok(Math.abs(at(30) / at(60) - 1) < 0.12);
});

test('a bridge stands by itself, and goes once he is on it', () => {
  const make = () => { const L = hill(); L.ravine.gaps = [{ at: 30, wide: 9 }]; L.ravine.bridges = [{ gap: 0, across: 0, half: 1.6, thick: 1.4, near: 0.86 }]; const S = new SnowSlide(L), B = new Lips(L, S, () => 0.5); overSnow(L, S, B); return { L, S, B }; };
  const a = make(); for (let i = 0; i < 60 * 30; i++) a.B.update(1 / 60, { x: 0, y: 0, z: 50, v: 0, on: true });
  assert.equal(a.B.broke, 0);
  const b = make(), up = Math.max(...b.L.surfaces(33, 0)); assert.ok(b.B.under(33, 0));
  for (let i = 0; i < 60 * 5; i++) { b.B.update(1 / 60, { x: 33, y: 0, z: up, v: 0, on: true }); b.S.update(1 / 60); }
  assert.ok(b.B.broke > 3); assert.equal(b.B.under(33, 0), null); assert.ok(b.S.poured > 0);
  // (Or a friend is, and he's nowhere near. But not if they're only passing over it.)
  const far = { x: -200, y: 0, z: 50, v: 0, on: true }, c = make(), d = make(); for (let i = 0; i < 60 * 5; i++) { c.B.update(1 / 60, far, [{ x: 33, y: 0, z: up, v: 0, on: true }]); d.B.update(1 / 60, far, [{ x: 33, y: 0, z: up + 4, v: 0, on: false }]); }
  assert.ok(c.B.broke > 3); assert.equal(c.B.riding, null); assert.equal(d.B.broke, 0);
});

test('snow running on ahead of him, out of reach, never heaps up where it stops being followed', () => {
  for (const at of [-60, 40]) for (const way of [1, -1]) {   // (far below him, and near; and running up the squares' numbers, and down them)
    const h = (x) => 400 - way * x * 0.7, L = { ...hill(), terrainHeight: h, landHeight: h }; const S = new SnowSlide(L); let deep = 0; const from = way > 0 ? 2 : 180;
    for (let i = 0; i < 30 * 25; i++) { if (i < 30 * 18) S.pour(from, 0, 6, way * 8, 0, 3); S.update(1 / 30, { x: from + way * at, y: 0 }); for (let k = 0; k < S.X.length; k++) deep = Math.max(deep, S.X[k] + S.h[k]); }
    assert.ok(S.volume > 1000); assert.ok(deep < 6, `deepest ${deep}`);
  }
});
