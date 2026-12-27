// Paper thrown up at the finish: scraps in Chuck's colours, fired out of either side of the gate, turning over as they come down.
import * as THREE from 'three/webgpu';
const COLOURS = ['#f2b33d', '#d3242f', '#86c04f', '#fff6e3', '#8d63d2', '#3f9fd0'], G = 9.8, LIFE = 6;

export class Confetti {
  constructor(L, scene, { lite }) {
    this.L = L; const N = this.N = lite ? 170 : 320, g = new THREE.PlaneGeometry(0.17, 0.27), m = this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), N), c = new THREE.Color();
    this.bits = Array.from({ length: N }, (_, i) => { m.setColorAt(i, c.set(COLOURS[i % COLOURS.length])); return { t: LIFE }; }); this.next = 0;
    m.name = 'confetti'; m.frustumCulled = false; m.userData.noChunk = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(); this.Z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) m.setMatrixAt(i, this.Z); scene.add(m);   // (shown, though there's nothing to see, till it's all been drawn once: then clear())
  }
  clear() { for (const b of this.bits) b.t = LIFE; this.mesh.visible = false; }
  // A cannon: n scraps from (x, y, z), thrown the way of (vx, vy, vz), m/s.
  fire(n, x, y, z, vx, vy, vz) {
    const sp = Math.hypot(vx, vy, vz) * 0.33, r = () => (Math.random() + Math.random() - 1) * sp;
    for (let i = 0; i < n; i++) { const b = this.bits[this.next = (this.next + 1) % this.N], k = 0.55 + 0.6 * Math.random(); Object.assign(b, { t: Math.random() * 0.5, x, y, z, vx: vx * k + r(), vy: vy * k + r(), vz: vz * k + r(), a: Math.random() * 6, b: Math.random() * 6, wa: 4 + Math.random() * 9, wb: (Math.random() - 0.5) * 9 }); }
    this.mesh.visible = true;
  }
  update(dt) {
    const { mesh: m, M, Q, E, P, S } = this; if (!m.visible || !dt) return; let any = false;
    this.bits.forEach((b, i) => {
      if (b.t >= LIFE) { m.setMatrixAt(i, this.Z); return; } any = true; b.t += dt;
      // (Light: soon stopped by the air, then fluttering down, till it lies on the snow.)
      { const d = Math.exp(-dt * 1.7); b.vx *= d; b.vy *= d; b.vz = b.vz * d - G * 0.36 * dt * (b.vz > 0 ? 2 : 1); b.vz = Math.max(b.vz, -1.9); b.x += (b.vx + 0.7 * Math.sin(b.a)) * dt; b.y += (b.vy + 0.7 * Math.cos(b.b)) * dt; b.z += b.vz * dt; b.a += b.wa * dt; b.b += b.wb * dt; if (b.vz < 0) { const g = this.L.terrainHeight(b.x, b.y) + this.L.snowDepthAt(b.x, b.y) + 0.03; if (b.z < g) { b.z = g; b.t = Math.max(b.t, LIFE - 2); b.wa = b.wb = b.vx = b.vy = b.vz = 0; } } }
      const k = Math.min(1, (LIFE - b.t) * 2); M.compose(P.set(b.x, b.z, -b.y), Q.setFromEuler(E.set(b.a, b.b, 0)), S.set(k, k, k)); m.setMatrixAt(i, M);
    });
    m.instanceMatrix.needsUpdate = true; if (!any) m.visible = false;
  }
}
