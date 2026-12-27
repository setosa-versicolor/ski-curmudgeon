// The same thing made more than once, from fine to simple, and whichever is simplest without its showing is
// the one drawn. Each knows how far (m) it strays from the finest; it'll do once that comes to less than PX dots of
// the picture. So near things are as fine as they ever were, on any screen, and a far forest costs a fraction.
import * as THREE from 'three';

const PX = 0.7, sets = [], v = new THREE.Vector3();

// objects: finest first. strays: how far each is off (the first, 0). at: a point (Vector3), or a thing whose place it goes by.
// reach: how far from there the nearest part of it may be. (All are left showing till the first look, so that they're all made ready.)
export function levels(objects, strays, at, reach = 0) { if (objects.length > 1) sets.push({ objects, strays, at, reach, now: -1 }); }

// height: of the picture, in its own dots.
export function pickLevels(camera, height) {
  const per = height / (2 * Math.tan((camera.fov * Math.PI) / 360));   // (dots to the metre, a metre off)
  for (const s of sets) {
    const p = s.at.isVector3 ? s.at : v.setFromMatrixPosition(s.at.matrixWorld), d = Math.max(0.1, p.distanceTo(camera.position) - s.reach);
    let k = 0; for (let i = s.objects.length - 1; i > 0; i--) if (s.strays[i] * per < PX * d * (i <= s.now ? 1.1 : 1)) { k = i; break; }   // (a little slow to change back, so it doesn't flicker between two)
    if (k !== s.now) { s.now = k; s.objects.forEach((o, i) => { o.visible = i === k; }); }
  }
}

// Plain arrays (from sdf.js, which may have been a worker) as a geometry.
export function toGeometry({ pos, nrm, idx }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
