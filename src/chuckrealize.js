// Chuck, realistic: the whole look at once (the game on desktops, and the design studio).
//   chuckhead.js   his head sculpted: shape, skin, glassy eyes, brows, cupped ears, face fur
//   chuckhands.js  his hands and feet sculpted, with claws and pads
//   chuckscarf.js  his scarf knitted, with thick tails
//   chuckreal.js   hair-card fur and the olive grade (and the studio's lighting)
// Wherever the WebGPU renderer runs (phones too, the same look); where the browser has no
// WebGPU and the renderer falls back to WebGL 2, or with the old WebGL renderer, he keeps the
// game's simpler model.
import { prepRealFur, realFurMaterial, realSkinMaterial } from './chuckreal.js';
import { sculptHead } from './chuckhead.js';
import { sculptHandsFeet } from './chuckhands.js';
export { startSculpting } from './sdf.js';
import { knitScarf } from './chuckscarf.js';
import { clodNodeMaterial, skinSnowNodeMaterial } from './gpumats.js';

// His coat's density for this look (the rig is built with it: new CharacterRig({ fur: REAL_FUR })).
export const REAL_FUR = 1.8;

// Make the rig realistic, swapping its materials for WebGPU node materials. Call before the
// scene's own material conversion (which then leaves him be). lamps: the lamp uniforms for the
// fur's night backlight (as furNodeMaterial takes). furShadows: whether the fur casts shadows
// too (the studio's soft shadows; the game leaves them to the body, as before).
export function realizeChuck(rig, { furScale = REAL_FUR, lamps = null, head = true, hands = true, scarf = true, furShadows = false } = {}) {
  if (head) sculptHead(rig, { furScale });
  if (hands) sculptHandsFeet(rig, { furScale });
  if (scarf) {
    const knit = knitScarf(rig), wind = rig.updateWind.bind(rig);
    rig.updateWind = (...a) => { wind(...a); knit.update(); };   // (thick tails follow the cloth)
  }
  finish(rig, lamps, furShadows);
}
// And anyone: whoever it is, as real as they get. (All but Chuck: castreal.js.)
export async function realize(rig) {
  if (!rig.other) { realizeChuck(rig); return; }
  (await import('./castreal.js')).realizeOther(rig); finish(rig);
}
// What's left as the game made it: fur, skin and the snow on them.
function finish(rig, lamps = null, furShadows = false) {
  const conv = new Map(), clod = clodNodeMaterial(rig.clodMats[0]);
  rig.root.traverse((o) => {
    const m = o.material; if (!m || m.isNodeMaterial) return;
    if (rig.clodMats.includes(m)) o.material = clod;
    else if (m.userData?.fur) {
      const color = o.userData.furColor, own = !!o.userData.own, key = color ? m.uuid + color.join() : own ? m.uuid + 'own' : m;
      prepRealFur(o, { len: color || own ? 1.3 : 1.55 });
      if (!conv.has(key)) conv.set(key, realFurMaterial(m, { color, lamps, own }));
      o.material = conv.get(key);
    } else if (m.userData?.skinSnow) {
      if (!conv.has(m)) { const skin = skinSnowNodeMaterial(m); conv.set(m, rig.other ? skin : realSkinMaterial(skin)); }
      o.material = conv.get(m);
    }
  });
  for (const g of [rig.root, rig.clothGroup]) g.traverse((o) => { if (o.isMesh && (furShadows || !o.isInstancedMesh)) { o.castShadow = true; o.receiveShadow = true; } });
}
