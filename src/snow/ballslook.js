// How the lumps that form in deep snow look (what they do: balls.js): rough balls of snow, each turned as it has rolled.
import * as THREE from 'three/webgpu';
import { clodGeometry } from '../snowcoat.js';
import { packed } from './lipslook.js';
import { facing } from './clumps.js';

export class BallsLook {
  constructor(balls, scene, { lite, puffs }) {
    this.balls = balls; const m = this.mesh = new THREE.InstancedMesh(clodGeometry(1, [1, 0.9, 1.05], 5.1, lite ? 7 : 10), packed({ glow: 0.07, sieve: balls.sieve }), balls.clumps.max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'snowballs'; m.count = 1; m.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); scene.add(m);
    this.mx = new THREE.Matrix4(); this.qt = new THREE.Quaternion(); this.at = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.had = 1;
    balls.on.burst = (b, sp) => { const c = this.cam; if (c && Math.hypot(b.x - c.x, -b.y - c.z) < 60) puffs.burst(b.x, -b.y, b.z, Math.round(4 + b.r * 26), 0.4 + b.r * 0.9); };
  }
  update(camera) {
    this.cam = camera.position; const B = this.balls.list; if (!B.length && !this.had) return; this.had = B.length; this.mesh.visible = B.length > 0; this.mesh.count = Math.max(1, B.length);
    // (The rounder, the farther it's rolled.)
    B.forEach((b, i) => { const k = 0.34 * Math.exp(-b.run / 14), r = b.r * Math.min(1, 0.4 + b.t * 5); this.mesh.setMatrixAt(i, this.mx.compose(this.at.set(b.x, b.z, -b.y), facing(b, this.qt), this.sc.set(r * (1 + k * 0.5), r * (1 - k * ((b.seed * 0.37) % 1)), r * (1 - k * ((b.seed * 0.61) % 1))))); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
