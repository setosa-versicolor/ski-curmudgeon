// The snow a fall leaves on a Hoo, or on a friend (a Hoo dressed as somebody: src/pals.js): on whatever hit the ground, and gone again after a while.
import test from 'node:test';
import assert from 'node:assert/strict';
// (Only as much of a page as the textures are drawn on.)
const pen = () => new Proxy({}, { get: (o, k) => o[k] ?? (k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => pen()), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ getContext: pen, style: {} }), createElementNS: () => ({ style: {} }), querySelector: () => null }; globalThis.location ??= { search: '', href: 'http://localhost/' };
const THREE = await import('three/webgpu'), { Hoo, HooGear } = await import('../src/hoo.js'), { HooRag } = await import('../src/hoorag.js'), { lookOf } = await import('../src/pals.js'), { CAST } = await import('../src/cast.js');

const scene = new THREE.Scene(), gear = new HooGear(scene, 8), flat = { terrainHeight: () => 0, snowDepthAt: () => 0.3 };
const skis = () => { const two = () => [0, 1].map(() => new THREE.Object3D()); return { s: { x: 0, y: 0, z: 0, h: 0, vx: 8, vy: 0, vz: 0, air: false, airT: 0, lat: 0, tuck: 0, plough: 0, steer: 0, pitch: 0, flip: 0, roll: 0 }, held: false, skis: two(), poles: two() }; };
const all = [['a Hoo', () => new Hoo(0, scene, gear)], ...CAST.map((c, i) => [c.name, () => new Hoo(i % 7, scene, null, lookOf(c.id), gear.sets[0])])];
// Dropped flat: on their face (1), or their back (-1), as they are just after they land. (Left there, most would roll over.)
const drop = (h, way) => { h.reset(); h.ski(1 / 60, skis()); h.root.position.set(0, 1.2, 0); h.root.rotation.set(way * Math.PI / 2, 0, 0); const g = new HooRag(h.m, h.scale); g.start({ rig: h.rig, vel: new THREE.Vector3(), spin: new THREE.Vector3() }); for (let t = 0; t < 0.6; t += 1 / 60) { g.step(1 / 60, () => 0, []); h.tumble(1 / 60, g, 0.1); } };

for (const [name, make] of all) test(`${name} gets snowy, where they landed, and it comes off again`, () => {
  const h = make(), sk = skis(), c = h.caked; h.ski(1 / 60, sk); assert.equal(c.most, 0); assert.ok(h.mesh.caked.every((v) => v === 0), 'clean to begin with');
  for (const way of [-1, 1]) { drop(h, way); const [on, off] = way > 0 ? ['x', 'y'] : ['y', 'x'], most = c.torso.low[on] + c.torso.high[on], least = c.torso.low[off] + c.torso.high[off]; assert.ok(c.most > 0.6, `snow on them: ${c.most}`); assert.ok(most > least * 1.3, `${way > 0 ? 'face down' : 'on their back'}: ${most.toFixed(2)} on that side, ${least.toFixed(2)} on the other`); }
  assert.ok(Math.abs(Math.max(...h.mesh.caked) - c.most) < 1e-6, 'and it’s what’s drawn'); assert.ok(h.mesh.caked.slice(-8).every((v) => v === 0), 'none in their eyes');
  const was = c.most; h.sit(0, 0, flat); h.dazed(1 / 60); h.hop(1 / 60, 0, { x: 0, y: 0, z: 0, skis: sk }, 0); assert.ok(c.most < was, 'some’s shaken off getting up');
  let t = 0; while (c.most > 0 && t < 30) { h.ski(1 / 60, sk); t += 1 / 60; } assert.ok(t > 4 && t < 16, `gone in ${t.toFixed(1)} s`); assert.ok(h.mesh.caked.every((v) => v === 0));
  drop(h, 1); h.reset(); assert.ok(h.mesh.caked.every((v) => v === 0), 'and a new race starts clean');
});
test('every corner of them knows where it is', () => {
  const h = all[0][1](), a = h.mesh.geometry.attributes.aSnow, n = h.caked.parts.length, seen = new Set(); for (let i = 0; i < a.count; i++) { const p = a.getX(i), up = a.getY(i), r = Math.hypot(a.getZ(i), a.getW(i)); seen.add(p); assert.ok(Number.isInteger(p) && p >= 0 && p <= n && up >= 0 && up <= 1 && r <= 1.0001, `${p} ${up} ${r}`); } assert.ok(seen.has(n) && seen.size >= n - 1, [...seen].join());
});
