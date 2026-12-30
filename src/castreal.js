// Whoever isn't Chuck, where there's WebGPU: their heads as finely as they're sculpted, wool with every stitch in it, eyes that shine, and
// glass in any glasses. (What to do it to is rig.other: gert.js, duke.js, mort.js, pip.js, bruno.js. Chuck's: chuckrealize.js.)
import * as THREE from 'three/webgpu';
import { uv, vec3, float, normalView, positionViewDirection } from 'three/tsl';
import { knitMaterial } from './chuckscarf.js';
import { headMaterial, eyeMaterial } from './chuckhead.js';
import { withSnowCover } from './chuckreal.js';
import { strays } from './sdf.js';
import { levels } from './lod.js';

export function realizeOther(rig) {
  const { part, head: sculpted, skull, wool, eyes, glass, sheen, iris } = rig.other, { head } = rig;
  // The head: this fine near to, and as it was from further off.
  const m = withSnowCover(headMaterial(sheen), rig.coverU), fine = new THREE.Mesh(sculpted(1), m); fine.castShadow = fine.receiveShadow = true; head.add(fine);
  skull.material = m; levels([fine, skull], strays(part).slice(0, 2), head);
  // Wool: in one colour, or in stripes of two.
  const now = new Map(wool.map(([was, hex]) => { const c = hex.map((h) => new THREE.Color(h)); return [was, knitMaterial(uv(), c.length > 1 ? 0.064 : 1, { colours: [c[0], c.at(-1)], lift: 0.0045 })]; }));
  // Other cloth: with the light caught in the nap of it (how much, and what colour).
  for (const [was, much, hex] of rig.other.cloth ?? []) { const n = new THREE.MeshPhysicalNodeMaterial({ color: was.color, map: was.map, normalMap: was.normalMap, normalScale: was.normalScale, roughness: was.roughness, side: was.side, vertexColors: was.vertexColors, sheen: much, sheenRoughness: 0.45, sheenColor: new THREE.Color(hex) }); now.set(was, n); }
  // Eyes, and what they're seen through.
  const eyeM = eyeMaterial(...iris);
  for (const e of eyes) { for (const o of [e.eye, ...e.bits]) o.visible = false; e.look.add(new THREE.Mesh(new THREE.SphereGeometry(e.r, 40, 28), eyeM)); }
  if (glass) {
    const pane = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.03, metalness: 0 }); now.set(glass, pane);
    pane.colorNode = vec3(0.9, 0.97, 1); pane.opacityNode = float(1).sub(normalView.dot(positionViewDirection).abs()).pow(2).mul(0.55).add(0.07); pane.clearcoatNode = float(1); pane.clearcoatRoughnessNode = float(0.02);
  }
  rig.root.traverse((o) => { if (now.has(o.material)) o.material = now.get(o.material); });
}
