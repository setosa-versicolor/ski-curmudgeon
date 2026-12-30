// What's sent to the graphics card, and when (src/gpu.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { sendOnce } from '../src/gpu.js';

test('instances are sent once, and again when they change; everything else, every time', () => {
  const sent = [], data = new Map(), backend = { isWebGPUBackend: true, get: (b) => data.get(b), updateBinding: (b) => { sent.push(b); }, updateAttribute: (a) => { sent.push(a); } };
  const scene = new THREE.Scene(), m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 100), bind = (buffer) => { const b = { isNodeUniformBuffer: true, buffer }; data.set(b, { buffer: {} }); return b; };
  sendOnce({ backend }, scene); scene.add(m); const fur = bind(m.instanceMatrix.array), other = bind(new Float32Array(1600)), small = bind(new Float32Array(16)), n = (b) => sent.filter((q) => q === b).length, frame = () => { for (const b of [fur, other, small]) backend.updateBinding(b); };
  frame(); frame(); frame(); assert.deepEqual([n(fur), n(other), n(small)], [1, 3, 3]);
  m.instanceMatrix.needsUpdate = true; frame(); frame(); assert.equal(n(fur), 2);
  data.set(fur, { buffer: {} }); frame(); frame(); assert.equal(n(fur), 3);   // (its place on the card was made again: empty)
  const two = bind(m.instanceMatrix.array); backend.updateBinding(two); backend.updateBinding(two); assert.equal(n(two), 1);   // (his shadow has its own)
  const a = new THREE.BufferAttribute(new Float32Array(3), 3), b = new THREE.BufferAttribute(new Float32Array(3), 3); a.told = true;
  for (let i = 0; i < 3; i++) { backend.updateAttribute(a); backend.updateAttribute(b); } assert.deepEqual([n(a), n(b)], [1, 3]); a.needsUpdate = true; backend.updateAttribute(a); assert.equal(n(a), 2);
});
