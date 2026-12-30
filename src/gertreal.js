// Gert, where there's WebGPU: her head as finely as it's sculpted, wool with every stitch in it, hair like hair, and glass in her glasses.
import * as THREE from 'three/webgpu';
import { uv, vec3, float, normalView, positionViewDirection } from 'three/tsl';
import { gertHead, WOOL } from './gert.js';
import { grow, strandGeometry } from './character.js';
import { knitMaterial } from './chuckscarf.js';
import { headMaterial, eyeMaterial } from './chuckhead.js';
import { withSnowCover } from './chuckreal.js';
import { strays } from './sdf.js';
import { levels } from './lod.js';

export function realizeGert(rig) {
  const { skull, wool, eyes, glass } = rig.gert, head = rig.head;
  // Her head: this fine near to, and as it was from further off.
  const m = withSnowCover(headMaterial([0.12, 0.26, 0.2]), rig.coverU), fine = new THREE.Mesh(gertHead(1), m); fine.castShadow = fine.receiveShadow = true; head.add(fine);
  skull.material = m; levels([fine, skull], strays('gert').slice(0, 2), head);
  // Wool.
  const knit = Object.fromEntries(Object.entries(WOOL).map(([k, hex]) => { const c = new THREE.Color(hex); return [k, knitMaterial(uv(), 1, { colours: [c, c], lift: 0.0045 })]; }));
  rig.root.traverse((o) => { for (const k in wool) if (o.material === wool[k]) o.material = knit[k]; });
  // Eyes, and what she sees out of them through.
  const eyeM = eyeMaterial([0.42, 0.2, 0.55], [0.12, 0.05, 0.2]);
  for (const e of eyes) { for (const o of [e.eye, ...e.bits]) o.visible = false; e.look.add(new THREE.Mesh(new THREE.SphereGeometry(e.r, 40, 28), eyeM)); }
  const pane = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.03, metalness: 0 });
  pane.colorNode = vec3(0.9, 0.97, 1); pane.opacityNode = float(1).sub(normalView.dot(positionViewDirection).abs()).pow(2).mul(0.55).add(0.07); pane.clearcoatNode = float(1); pane.clearcoatRoughnessNode = float(0.02);
  rig.root.traverse((o) => { if (o.material === glass) o.material = pane; });
}
