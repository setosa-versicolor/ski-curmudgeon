// Who you can be (src/cast.js): every one of them is on the same joints, so skis, falls and is seen by friends as well as Chuck does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// (Somewhere for their knitting to be drawn.)
const page = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), own = { createImageData: page, getImageData: (x, y, w, h) => page(w, h), measureText: () => ({ width: 1 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => null };
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => new Proxy({}, { get: (o, k) => own[k] ?? o[k] ?? (() => {}) }) }) };
const THREE = await import('three/webgpu'), { CAST, castOf, rigFor } = await import('../src/cast.js'), { Ragdoll } = await import('../src/ragdoll.js'), { lookOf } = await import('../src/pals.js'), { HooBody } = await import('../src/hoobody.js');
const rigs = await Promise.all(CAST.map((c) => rigFor(c, { lite: true }))); for (const r of rigs) assert.ok(r.caked.parts.every((p) => [p.low, p.high].every((v) => v.toArray().every((k) => k === 0))), 'snow on them from the start');
const JOINTS = ['hips', 'torso'];   // (and their limbs. A head's wherever it suits them: headAt)

test('each has a name, a portrait, skis and a look of their own', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'); assert.equal(CAST[0].id, 'chuck'); assert.equal(castOf('nobody').id, 'chuck'); assert.equal(castOf(null).id, 'chuck');
  for (const c of CAST) { assert.match(c.id, /^[a-z]{1,12}$/); assert.ok(html.includes(`<symbol id="${c.id}"`), c.id); assert.ok(c.name && c.about); }
  for (const k of ['name', 'about']) assert.equal(new Set(CAST.map((c) => c[k])).size, CAST.length); assert.equal(new Set(CAST.map((c) => c.skis[0])).size, CAST.length); assert.equal(new Set(CAST.map((c) => lookOf(c.id))).size, CAST.length);
});
test('they’re all on Chuck’s joints', () => {
  const at = (r) => { r.root.updateMatrixWorld(true); return [...JOINTS.map((j) => r[j]).filter(Boolean), ...r.legs.flatMap((l) => [l.hip, l.knee, l.ankle]), ...r.arms.flatMap((a) => [a.shoulder, a.elbow])].filter(Boolean).map((o) => o.getWorldPosition(new THREE.Vector3())); };
  const him = at(rigs[0]); assert.ok(him.length >= 12, `${him.length} joints`); for (const [i, r] of rigs.entries()) at(r).forEach((p, j) => assert.ok(p.divideScalar(r.size).distanceTo(him[j]) < 0.06, `${CAST[i].name}'s joint ${j} is ${p.distanceTo(him[j]).toFixed(2)} m out`));
});
test('they fall over, and stay on the snow and in one piece', () => {
  for (const [i, r] of rigs.entries()) {
    const rag = new Ragdoll(r); r.root.position.set(0, 1, 0); r.root.updateMatrixWorld(true);
    // (Point 8's not part of him: it's out in front of his belly, to say which way that faces.)
    rag.start({ vel: new THREE.Vector3(6, 2, 1), ground: () => 0, spin: new THREE.Vector3(1, 2, 3) });
    for (let f = 0; f < 60 * 12 && rag.active; f++) { rag.step(1 / 60); rag.p.forEach((p, k) => assert.ok(Number.isFinite(p.x + p.y + p.z) && (p.y > -0.06 || k === 8), `${CAST[i].name}'s point ${k} at ${p.y}, ${f}`)); r.root.updateMatrixWorld(true); }
    assert.ok(!rag.active, `${CAST[i].name} got up`); for (const l of r.legs) assert.ok(Math.abs(l.knee.getWorldPosition(new THREE.Vector3()).distanceTo(l.ankle.getWorldPosition(new THREE.Vector3())) - 0.45 * r.size) < 0.02);
  }
});
test('somebody small stands on the snow, keeps her feet where she put them, and falls no bigger than she is', () => {
  const r = rigs[CAST.findIndex((c) => c.id === 'pip')], v = new THREE.Vector3(); assert.ok(r.size < 0.7); r.root.position.set(0, 0, 0); r.root.quaternion.identity(); r.gait.ready = false;
  let x = 0, was = null, slip = 0, n = 0; const go = (moving) => { x += moving ? 2 / 60 : 0; r.root.position.set(x, 0, 0); r.root.rotation.set(0, Math.PI / 2, 0); r.animate(1 / 60, { moving, run: false, onGround: true, slide: 0, speed: moving ? 2 : 0, vx: moving ? 2 : 0, vy: 0, vz: 0, heading: 0, pos: { x, y: 0, z: 0 }, rootZ: 0, depth: 0, look: 0, accF: 0, accL: 0, ground: () => 0, mood: {}, belly: 0, quirks: false, throwT: -1 }); r.root.updateMatrixWorld(true); };
  for (let i = 0; i < 90; i++) go(false); for (const l of r.legs) { const y = l.ankle.getWorldPosition(v).y; assert.ok(y > 0.03 && y < 0.09, `ankle at ${y}`); }
  for (let i = 0; i < 240; i++) { go(true); r.gait.feet.forEach((f, k) => { const at = r.legs[k].ankle.getWorldPosition(new THREE.Vector3()); if (f.planted && f.heel < 0.05 && was?.[k] && i > 60) { slip = Math.max(slip, Math.abs(at.x - was[k].x)); n++; } (was ??= [])[k] = f.planted && f.heel < 0.05 ? at : null; }); } assert.ok(n > 40 && slip < 0.02, `slid ${slip.toFixed(3)} in ${n}`);
  // (Let go upside down, high up: she's where she was, then comes down and lies on the snow, not in it or over it.)
  const rag = new Ragdoll(r); r.root.position.set(0, 3, 0); r.root.rotation.set(2.6, 0, 0); r.root.updateMatrixWorld(true); const from = r.hips.getWorldPosition(new THREE.Vector3()); rag.start({ vel: new THREE.Vector3(4, 0, 0), ground: () => 0, trip: false }); rag.step(1 / 60); rag.apply(); assert.ok(r.hips.getWorldPosition(v).distanceTo(from) < 0.2, `jumped ${v.distanceTo(from)}`);
  let low = 9; for (let f = 0; f < 60 * 3; f++) { rag.step(1 / 60); rag.apply(); } low = r.hips.getWorldPosition(v).y; assert.ok(low > 0.08 && low < 0.45, `lies at ${low}`);
});
test('covered in snow after a fall: all they have on, but not their eyes', () => {
  { const r = rigs[0], { ring, knot } = r.scarfParts; r.setCover(0.88); for (const o of [ring, knot, ...r.tails.map((t) => t.mesh)]) assert.equal(o.material.userData.skinSnow?.value, 0.88, 'Chuck’s scarf stays clean'); r.setCover(0); }
  for (const [i, r] of rigs.entries()) if (r.other) {
    const eyes = new Set(r.other.eyes.flatMap((e) => [e.eye, ...e.bits])); let n = 0; r.setCover(0.88);
    r.root.traverse((o) => { const m = o.material; if (!m?.isMeshStandardMaterial || m.transparent || r.clodMats.includes(m)) return; if (eyes.has(o)) assert.ok(!m.userData.skinSnow, `${CAST[i].name}'s eyes`); else { n++; assert.equal((m.userData.skinSnow ?? m.userData.fur?.uCover)?.value, 0.88, `${CAST[i].name}: something ${m.color.getHexString()} stays clean`); } });
    assert.ok(n > 20 && r.clumps.every((c) => c.mesh.visible === (c.th < 0.88))); r.setCover(0);
  }
});
test('snow sticks where they hit the ground, and comes off again', () => {
  const sum = (v) => v.x + v.y + v.z + v.w, down = new THREE.Vector3(0, -1, 0);
  for (const [i, r] of rigs.entries()) {
    const { caked } = r, { low, high } = caked.torso, lie = (x) => { r.setCover(0); r.root.position.set(0, 1, 0); r.root.rotation.set(x, 0, 0); r.root.updateMatrixWorld(true); caked.press(caked.lying, down, 0.9, 0.1); r.snowedOn(); }, name = CAST[i].name;
    lie(Math.PI / 2); assert.ok(low.x > 0.8 && high.x > 0.8 && low.y < 0.05 && high.y < 0.05, `${name}, on their front: ${low.toArray()}`); assert.ok(r.cover > 0.8);
    lie(-Math.PI / 2); assert.ok(low.y > 0.8 && low.x < 0.05, `${name}, on their back: ${low.toArray()}`);
    assert.ok(caked.at(caked.torso, { x: 0, y: 0.4, z: -0.3 }) > 0.8 && caked.at(caked.torso, { x: 0, y: 0.4, z: 0.3 }) < 0.05); assert.equal(caked.points.length, new Ragdoll(r).p.length);
    // (Spray gets everywhere; and it's all gone in a while stood about, and sooner on the move.)
    caked.dust(0.36); assert.ok(caked.parts.every((p) => sum(p.low) >= 1.44 - 1e-9)); const long = (v) => { r.setCover(0.9); let t = 0; while (r.cover > 0 && t < 60) { r.wearSnow(0.1, v); t += 0.1; } return t; };
    const stood = long(0), off = long(14); assert.ok(stood > 12 && stood < 20 && off > 5 && off < 10, `${name}: ${stood}, ${off} s`); assert.ok(r.clumps.every((c) => !c.mesh.visible));
  }
});
test('and friends see them, in one light mesh', () => { for (const c of CAST) { const h = new HooBody(lookOf(c.id), 1); assert.ok(h.mesh.isSkinnedMesh); assert.ok(h.tris > 3000 && h.tris < 16000, `${c.name}: ${h.tris}`); } });
