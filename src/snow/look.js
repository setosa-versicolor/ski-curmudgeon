import * as THREE from 'three';

// What every snowy surface shares. The look itself is in gpumats.js (snowNodeMaterial) and
// gpusnow.js (the deformable cover round Chuck).
export const SNOW_UNIFORMS = {
  uNight: { value: 0 },   // 0 by day, 1 at night
};

// Give an ordinary MeshStandardMaterial the snow look (gpu.js swaps it for the node version).
export function applySnowLook(mat = new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.95 })) {
  mat.userData.snowLook = true;
  return mat;
}
