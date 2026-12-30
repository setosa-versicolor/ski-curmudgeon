// Who you can be (src/cast.js): every one of them is on the same joints, so skis, falls and is seen by friends as well as Chuck does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// (Somewhere for their knitting to be drawn.)
const page = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), own = { createImageData: page, getImageData: (x, y, w, h) => page(w, h), measureText: () => ({ width: 1 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => null };
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => new Proxy({}, { get: (o, k) => own[k] ?? o[k] ?? (() => {}) }) }) };
const THREE = await import('three/webgpu'), { CAST, castOf, rigFor } = await import('../src/cast.js'), { Ragdoll } = await import('../src/ragdoll.js'), { lookOf } = await import('../src/pals.js'), { HooBody } = await import('../src/hoobody.js');
const rigs = await Promise.all(CAST.map((c) => rigFor(c, { lite: true })));
const JOINTS = ['hips', 'torso'];   // (and their limbs. A head's wherever it suits them: headAt)

test('each has a name, a portrait, skis and a look of their own', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'); assert.equal(CAST[0].id, 'chuck'); assert.equal(castOf('nobody').id, 'chuck'); assert.equal(castOf(null).id, 'chuck');
  for (const c of CAST) { assert.match(c.id, /^[a-z]{1,12}$/); assert.ok(html.includes(`<symbol id="${c.id}"`), c.id); assert.ok(c.name && c.about); }
  for (const k of ['name', 'about']) assert.equal(new Set(CAST.map((c) => c[k])).size, CAST.length); assert.equal(new Set(CAST.map((c) => c.skis[0])).size, CAST.length); assert.equal(new Set(CAST.map((c) => lookOf(c.id))).size, CAST.length);
});
test('they’re all on Chuck’s joints', () => {
  const at = (r) => { r.root.updateMatrixWorld(true); return [...JOINTS.map((j) => r[j]).filter(Boolean), ...r.legs.flatMap((l) => [l.hip, l.knee, l.ankle]), ...r.arms.flatMap((a) => [a.shoulder, a.elbow])].filter(Boolean).map((o) => o.getWorldPosition(new THREE.Vector3())); };
  const him = at(rigs[0]); assert.ok(him.length >= 12, `${him.length} joints`); for (const [i, r] of rigs.entries()) at(r).forEach((p, j) => assert.ok(p.distanceTo(him[j]) < 0.06, `${CAST[i].name}'s joint ${j} is ${p.distanceTo(him[j]).toFixed(2)} m out`));
});
test('they fall over, and stay on the snow and in one piece', () => {
  for (const [i, r] of rigs.entries()) {
    const rag = new Ragdoll(r); r.root.position.set(0, 1, 0); r.root.updateMatrixWorld(true);
    // (Point 8's not part of him: it's out in front of his belly, to say which way that faces.)
    rag.start({ vel: new THREE.Vector3(6, 2, 1), ground: () => 0, spin: new THREE.Vector3(1, 2, 3) });
    for (let f = 0; f < 60 * 12 && rag.active; f++) { rag.step(1 / 60); rag.p.forEach((p, k) => assert.ok(Number.isFinite(p.x + p.y + p.z) && (p.y > -0.06 || k === 8), `${CAST[i].name}'s point ${k} at ${p.y}, ${f}`)); r.root.updateMatrixWorld(true); }
    assert.ok(!rag.active, `${CAST[i].name} got up`); for (const l of r.legs) assert.ok(Math.abs(l.knee.getWorldPosition(new THREE.Vector3()).distanceTo(l.ankle.getWorldPosition(new THREE.Vector3())) - 0.45) < 0.02);
  }
});
test('and friends see them, in one light mesh', () => { for (const c of CAST) { const h = new HooBody(lookOf(c.id), 1); assert.ok(h.mesh.isSkinnedMesh); assert.ok(h.tris > 3000 && h.tris < 16000, `${c.name}: ${h.tris}`); } });
