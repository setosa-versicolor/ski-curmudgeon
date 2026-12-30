// The WebGPU renderer. It uses three.js's node system (TSL) for materials and post-processing; on
// browsers without WebGPU it falls back to WebGL 2 by itself.
import * as THREE from 'three/webgpu';
import { pass, max, floor, screenCoordinate, vec2, screenSize, vec3, vec4, float, uniform, Fn, mix, smoothstep, length, dot, renderOutput, hash, screenUV, time, convertToTexture } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';

// iPhones sometimes hand a page graphics that don't work from the start: every buffer comes back empty,
// with no error, usually because a page before it hasn't let go of its own yet. The game then stopped
// at the first thing it uploaded ("Range consisting of offset and length are out of bounds").
function gpuWorks(device) {
  try {
    const b = device.createBuffer({ size: 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST, mappedAtCreation: true });
    const ok = b.getMappedRange().byteLength === 4;
    b.destroy();
    return ok;
  } catch { return false; }
}

export async function makeGpuRenderer(canvas, { lite }) {
  // (window.__gpuStart, in index.html: has loading failed on this phone's graphics already, more than once?)
  const forceWebGL = !!window.__gpuStart?.simple;
  let renderer;
  for (let i = 0; ; i++) {
    renderer = await newRenderer(canvas, forceWebGL);
    const device = renderer.backend?.isWebGPUBackend ? renderer.backend.device : null;
    if (!device || gpuWorks(device)) break;
    // Broken: give the last page a moment to let go, and ask for another.
    device.destroy();
    if (i === 3) throw new Error('WebGPU: this phone’s graphics gave only empty buffers');
    await new Promise((r) => setTimeout(r, 400 * 2 ** i));
  }
  // Let go of the graphics on the way out, rather than whenever the phone gets round to it: hundreds of MB
  // that the next page (this one reloaded, say) may need. Brought back with the Back button, load afresh.
  const device = renderer.backend?.isWebGPUBackend ? renderer.backend.device : null;
  if (device) {
    addEventListener('pagehide', () => { renderer.released = true; device.destroy(); });
    addEventListener('pageshow', () => { if (renderer.released) location.reload(); });
    renderer.onDeviceLost = (i) => { console.warn('GPU lost', i?.message); window.__loadFailed?.(new Error('WebGPU device lost: ' + (i?.message || i?.reason))); };   // (while loading; main.js takes over from there)
  }
  return renderer;
}

async function newRenderer(canvas, forceWebGL) {
  // (The game is drawn with 4 samples a pixel, in makeGpuPost. The canvas itself only ever gets the
  // finished picture, one full-screen triangle: there, more samples and a depth buffer are wasted.)
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, depth: false, alpha: false, forceWebGL });
  await renderer.init();
  renderer.isGPU = true;
  renderer.backendName = renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL 2 (fallback)';
  return renderer;
}

// Where each of an instanced mesh's copies goes (every tuft of fur, every tree) is sent to the graphics card once, and again when it's changed.
// three.js sends the lot every frame, changed or not: 2 MB of it, a couple of thousand buffers a second, which is a good way to have a
// phone shut the page's graphics down.
export function sendOnce(renderer, scene) {
  const B = renderer.backend; if (!B?.isWebGPUBackend) return;
  const whose = new WeakMap(), sent = new WeakMap(), send = B.updateBinding.bind(B);
  B.updateBinding = (binding) => {
    const a = binding.isNodeUniformBuffer && binding.buffer; if (!a || a.byteLength < 2048) { send(binding); return; }
    // (Instances, or something else that's nobody's business to skip.)
    if (!whose.has(a)) { whose.set(a, null); scene.traverse((o) => { if (o.isInstancedMesh && !whose.get(o.instanceMatrix.array)) whose.set(o.instanceMatrix.array, o.instanceMatrix); }); }
    const at = whose.get(a); if (!at) { send(binding); return; }
    const buffer = B.get(binding).buffer, was = sent.get(binding); if (was?.buffer === buffer && was.version === at.version && was.at === at) return;
    send(binding); sent.set(binding, { buffer, version: at.version, at });
  };
  // (And whatever's marked as changing goes every frame as well. told: only when it says it has.)
  const again = B.updateAttribute.bind(B); B.updateAttribute = (a) => { if (a.told && sent.get(a) === a.version) return; again(a); sent.set(a, a.version); };
}

// Ambient occlusion, bloom, tone mapping, then the storybook grade (as in post.js).
export function makeGpuPost(renderer, scene, camera, { lite = false } = {}) {
  const Pipeline = THREE.RenderPipeline ?? THREE.PostProcessing;
  const pipe = new Pipeline(renderer);
  pipe.outputColorTransform = false;   // tone mapping is done in the graph, before the grade
  const scenePass = pass(scene, camera, { samples: 4 });
  const color = scenePass.getTextureNode('output');
  let lit = color;
  let aoPass = null;
  if (!lite && !new URLSearchParams(location.search).has('noao')) {
    // Normals rebuilt from depth: transparent sprites (flakes, smoke) write no depth, so they
    // can't cast AO (a normal buffer would take their square outlines).
    aoPass = ao(scenePass.getTextureNode('depth'), null, camera);
    aoPass.radius.value = 1.4; aoPass.thickness.value = 1.2; aoPass.distanceExponent.value = 1.6;
    // (On steep snow it now and then gets a lone pixel badly wrong, a black speck: none is much darker than
    // those round it.)
    const T = aoPass.getTextureNode(), px = vec2(1).div(screenSize), near = [[1.5, 0.5], [-1.5, -0.5], [-0.5, 1.5], [0.5, -1.5]].map(([a, b]) => T.sample(screenUV.add(px.mul(vec2(a, b)))).r);
    const round = near.reduce((a, b) => a.add(b)).div(4), most = near.reduce((a, b) => max(a, b));
    lit = vec4(color.rgb.mul(mix(float(1), max(T.r, mix(round, most, 0.5).sub(0.06)), 0.85)), color.a);
  }
  const uNight = uniform(1);
  const bloomPass = bloom(lit, 0.5, 0.42, 2.6);
  // By day the glow is a faint 0.05 over only the very brightest spots, too little to see, so its
  // passes (a bright pass and ten blurs) are skipped then, and its stale image is weighted out.
  const uBloom = uniform(1), runBloom = bloomPass.updateBefore.bind(bloomPass);
  bloomPass.updateBefore = (frame) => { if (uBloom.value) runBloom(frame); };
  const graded = Fn(() => {
    const c = renderOutput(lit.add(bloomPass.mul(uBloom))).rgb.toVar();
    const l = dot(c, vec3(0.299, 0.587, 0.114));
    const shadowTint = mix(vec3(0.94, 0.97, 1.06), vec3(0.86, 0.93, 1.12), uNight);
    const lightTint = mix(vec3(1.03, 1.0, 0.96), vec3(1.06, 1.0, 0.9), uNight);
    c.mulAssign(mix(shadowTint, lightTint, smoothstep(0.15, 0.75, l)));
    c.assign(mix(vec3(l), c, float(1.12).sub(smoothstep(0.75, 1.0, l).mul(0.08))));
    const d = screenUV.sub(0.5);
    c.mulAssign(mix(float(1), float(1).sub(mix(float(0.22), float(0.32), uNight)), smoothstep(0.3, 0.85, length(d).mul(1.35))));
    // (A fine grain, a number for each pixel. `hash` takes a whole number: given two, it used only the first, and drew every column alike.)
    c.addAssign(hash(floor(screenCoordinate.y).mul(8192).add(floor(screenCoordinate.x)).add(floor(time.fract().mul(61)).mul(977))).sub(0.5).mul(0.012));
    return vec4(c.clamp(0, 1), 1);
  })();
  // Smooth the edges last (SMAA; the cheaper FXAA on phones), so fine detail doesn't shimmer.
  const noAA = new URLSearchParams(location.search).has('noaa');
  // (The graded image is already display-ready, 0 to 1, so the copy the smoothing reads is 8 bits
  // a channel, as the screen is, and has no depth buffer: half the memory traffic of the default.)
  const gradedTex = () => convertToTexture(graded, null, null, { type: THREE.UnsignedByteType, depthBuffer: false });
  pipe.outputNode = noAA ? graded : lite ? fxaa(gradedTex()) : smaa(gradedTex());
  // Unlit glowing materials, driven brighter at night so only they bloom (as in post.js).
  const glowMats = new Map();
  const collect = () => scene.traverse((o) => { const m = o.material; if (o.isMesh && m?.isMeshBasicMaterial && m.fog !== false && !m.map && !m.transparent && !glowMats.has(m)) glowMats.set(m, m.color.clone()); });
  collect();
  return {
    enabled: true,
    render() { pipe.render(); },
    setSize() {},
    setNight(on) {
      uNight.value = on ? 1 : 0;
      uBloom.value = on ? 1 : 0;
      bloomPass.strength.value = on ? 0.5 : 0.05;
      bloomPass.threshold.value = on ? 2.6 : 3.2;
      bloomPass.radius.value = on ? 0.42 : 0.35;
      collect();
      for (const [m, c] of glowMats) m.color.copy(c).multiplyScalar(on ? 2.9 : 1);
    },
  };
}

// Swap the game's custom materials for their node versions (gpumats.js), once per material.
export async function convertMaterials(scene) {
  const M = await import('./gpumats.js'), Tr = await import('./gputrees.js');
  const cache = new Map();
  const conv = (mat) => {
    if (!mat || mat.isNodeMaterial) return mat;
    if (cache.has(mat)) return cache.get(mat);
    let out = mat;
    if (mat.userData?.snowLook) out = M.snowNodeMaterial(mat);
    else if (mat.userData?.dye) out = M.dyeNodeMaterial(mat);
    else if (mat.userData?.peaks) out = M.peakNodeMaterial(mat);
    else if (mat.userData?.rock) out = M.rockNodeMaterial(mat);
    else if (mat.userData?.tree) out = Tr.treeNodeMaterial(mat);
    else if (mat.userData?.fur) out = M.furNodeMaterial(mat);
    else if (mat.userData?.skinSnow) out = M.skinSnowNodeMaterial(mat);
    cache.set(mat, out);
    return out;
  };
  scene.traverse((o) => { if (o.material?.userData?.fur) M.prepFurMesh(o); });
  scene.traverse((o) => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material); });
  return cache.size;
}

// The footprint map, the snow cover that follows Chuck, and the snowfall (gpusnow.js).
export async function gpuSnow(L, trail, scene, renderer, { lite, puffs, slide = null }) {
  const S = await import('./gpusnow.js');
  const map = S.bakeSnowMap(L), { iceTexture } = await import('./snow/ice.js');
  // On a course with its snow in layers, or in a ravine's deep snow, with WebGPU: the snow's own physics (snow/pack.js).
  let pack = null, tools = null;
  if ((L.layers || L.ravine) && renderer.backend.isWebGPUBackend && !new URLSearchParams(location.search).has('nopack')) {
    try {
      const K = await import('./snow/pack.js');
      pack = L.pack = await K.makePack(renderer, map, L, { lite, slide }); tools = K.packTools();
      scene.add(K.grainSprites(pack, puffs.uniforms));
    } catch (e) { console.warn('snow physics unavailable:', e); pack = L.pack = null; }
  }
  const cover = S.makeSnowCover(map, trail, { lite, rocky: !!L.ravine && !L.layers, pack, slide, ice: L.layers || L.ravine ? iceTexture(renderer, { lite }) : null });
  scene.add(cover.mesh);
  // Falling snow worked out on the GPU, in place of the main sprite flakes (the soft near ones and the
  // spindrift along the ground stay).
  let main = null, fall = null;
  scene.traverse((o) => { const d = o.material?.defines ?? {}; if (o.isPoints && o.material?.uniforms?.uFall && !('NEAR' in d) && !('DRIFT' in d)) main = o; });
  if (main && !new URLSearchParams(location.search).has('nocompute')) {
    try {
      fall = S.makeComputeSnow(map, main.material.uniforms, { count: lite ? 9000 : 22000 });
      scene.add(fall.mesh);
      if (main.userData.portedTo) main.userData.portedTo.visible = false;
    } catch (e) { console.warn('compute snow unavailable:', e); fall = null; }
  }
  return {
    // Where Chuck is (three.js x, z), and the time since the last frame.
    // (him: { player, skis, contact, wind }.)
    update(x, z, dt, him) {
      if (pack && him) {
        const { player: p, skis } = him, v = skis.on ? { x: skis.s.vx, y: skis.s.vy } : p.hv, h = p.heading;
        pack.update(dt, { x, y: p.pos.z, z, vx: v.x, vz: -v.y, fx: Math.cos(h), fz: -Math.sin(h) }, tools(dt, p, skis, him.contact), him.wind.vec);
      }
      cover.update(x, z);
      if (!fall) return;
      try { fall.update(renderer, dt); } catch (e) { console.warn('compute snow failed:', e); fall.mesh.visible = false; fall = null; }
    },
  };
}
