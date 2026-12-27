import * as THREE from 'three';

// Falling snow and ground spindrift. Each flake has a random seed; its position is a closed-form
// function of time, the wind's accumulated offset (so gusts shove every flake together) and its
// own flutter, wrapping round the camera, so there's always snow wherever you look. Here are the
// seeds and the settings; gpufx.js draws them.
//   fall  : the main snowfall, in a mix of sizes; the weather sets how many are falling
//   near  : a few big, soft, out-of-focus flakes drifting right past the camera
//   drift : spindrift racing along the ground in strong wind
function makePoints(count, box, defines) {
  const geo = new THREE.BufferGeometry();
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const uniforms = {
    uTime: { value: 0 }, uGust: { value: 0 }, uGround: { value: 0 }, uFall: { value: 1 },
    uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() },   // (uWind: how far the wind has carried things; uVel: its velocity now)
    uBox: { value: box }, uColor: { value: new THREE.Color('#ffffff') },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, defines });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { pts, uniforms };
}

export class Flakes {
  constructor(wind, { flakes = 16000, drift = 12000, near = 500 } = {}) {
    this.wind = wind;
    this.fall = makePoints(flakes, new THREE.Vector3(70, 45, 70), {});
    this.near = makePoints(near, new THREE.Vector3(14, 10, 14), { NEAR: 1 });
    this.drift = makePoints(drift, new THREE.Vector3(44, 1.8, 44), { DRIFT: 1 });
    this.group = new THREE.Group();
    this.group.add(this.fall.pts, this.near.pts, this.drift.pts);
    this.t = 0;
  }

  update(dt, camera, groundZ, night) {
    this.t += dt;
    for (const u of [this.fall.uniforms, this.near.uniforms, this.drift.uniforms]) {
      u.uTime.value = this.t;
      u.uGust.value = this.wind.gust;
      u.uFall.value = this.wind.snowfall ?? 1;
      u.uGround.value = groundZ;
      u.uCam.value.copy(camera.position);
      u.uWind.value.copy(this.wind.offset); u.uVel.value.copy(this.wind.vec);
      u.uColor.value.set(night ? '#dfe8ff' : '#ffffff');
    }
  }
}
