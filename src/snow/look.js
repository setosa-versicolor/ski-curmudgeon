import * as THREE from 'three';

// What every snowy surface shares. The look itself is in gpumats.js (snowNodeMaterial) and
// gpusnow.js (the deformable cover round Chuck).
export const SNOW_UNIFORMS = {
  uNight: { value: 0 },   // 0 by day, 1 at night
  uSky: { value: new THREE.Color('#bcdcf5') }, uSunCol: { value: new THREE.Color('#fff1dc') }, uSunDir: { value: new THREE.Vector3(0.45, 0.8, 0.35).normalize() },   // (what ice mirrors: ice.js)
};

// Give an ordinary MeshStandardMaterial the snow look (gpu.js swaps it for the node version).
export function applySnowLook(mat = new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.95 })) {
  mat.userData.snowLook = true;
  return mat;
}
