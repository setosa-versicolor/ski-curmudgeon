// How Last Light looks (its rules: lamp.js): the dark, the lamp on his head, the torches, and the northern lights.
//
// Cheap enough for a phone: only the lamp is a light of its own (and, on a computer, the torch he's nearest). What
// the torches throw on the snow is worked out once, on a map seen from above, and what the northern lights throw is a
// slow pattern over the ground; both go into the light from the sky that everything is lit by already.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  Fn, vec2, vec3, vec4, float, uniform, uv, attribute, texture, instancedBufferAttribute, positionLocal, positionWorld, positionWorldDirection, cameraPosition, varying, mix, smoothstep, sin, cos, dot, max, min, clamp, exp, pow, length, normalize, fract, abs,
} from 'three/tsl';
import { V, tint } from './util3d.js';
import { SNOW_UNIFORMS, SNOW_LIGHT } from './snow/look.js';
import { ICE_LIGHT } from './snow/ice.js';
import { DARK as LASTS } from './lamp.js';

const CONE = 0.8, SOFT = 1, lerp = THREE.MathUtils.lerp, ease = (k) => k * k * (3 - 2 * k), rgb = (r, g, b) => new THREE.Vector3(r, g, b);
// (Linear: the light there is in the dark, and under the northern lights; the sky.)
const DARK = { sky: rgb(0.0007, 0.0013, 0.0042), haze: rgb(0.0018, 0.0032, 0.0085), air: rgb(0.017, 0.030, 0.070), low: rgb(0.006, 0.010, 0.022), fog: 0.0011 };
const LIT = { sky: rgb(0.0025, 0.010, 0.030), haze: rgb(0.018, 0.070, 0.095), air: rgb(0.030, 0.075, 0.115), low: rgb(0.012, 0.028, 0.045), fog: 0.00052, sun: rgb(0.42, 1.0, 0.72) };
const OTHERS = 6, NEAREST = 2;   // (friends, at most; and how many of them light up the snow they're on)
const FIRE = vec3(1.0, 0.42, 0.11), GREEN = vec3(0.16, 1.0, 0.45), VIOLET = vec3(0.62, 0.20, 1.0), TEAL = vec3(0.08, 0.72, 0.85);

export class LampLook {
  // Before anything's materials are made: they ask here what light there is.
  constructor(L, lamp, { scene, player, hemi, sun, sky, lite }) {
    Object.assign(this, { L, lamp, scene, player, hemi, sun, lite, t: 0 });
    this.uT = uniform(0); this.uK = uniform(0); this.uBright = uniform(1); this.uAir = uniform(DARK.air.clone()); this.uLow = uniform(DARK.low.clone()); this.uSun = uniform(rgb(0, 0, 0));
    this.uAt = uniform(new THREE.Vector3()); this.uDir = uniform(new THREE.Vector3(0, 0, 1)); this.uFlare = uniform(new THREE.Vector4(0, 0, 0, 0));
    sky.children[0].visible = false;   // (no moon tonight)

    // The light from the sky, everywhere: what little there is, the torches', the northern lights'.
    const map = this.torchMap(), { uT, uK } = this;
    const torchlight = (p) => { const m = texture(map.tex, vec2(p.x.sub(map.x0).div(map.w), p.z.sub(map.z0).div(map.h))); return m.x.mul(smoothstep(7, 2.5, abs(p.y.sub(m.y)))).mul(sin(uT.mul(11).add(p.x)).mul(0.05).add(sin(uT.mul(17.3).add(p.z.mul(0.7))).mul(0.05)).add(0.95)); };
    const ripple = (p) => { const a = sin(p.x.mul(0.011).add(p.z.mul(0.0045)).add(uT.mul(0.32)).add(sin(p.z.mul(0.0085).sub(uT.mul(0.21))).mul(1.9))), b = sin(p.x.mul(-0.006).add(p.z.mul(0.013)).sub(uT.mul(0.24)).add(a)); return { much: a.mul(0.5).add(0.5).mul(0.75).add(0.25), hue: b.mul(0.5).add(0.5) }; };
    const glow = (p) => { const r = ripple(p); return mix(GREEN, VIOLET, smoothstep(0.45, 1, r.hue)).mul(r.much).mul(uK).mul(0.27); };
    // (And what spills from his lamp all round him.)
    const near = positionWorld.sub(this.uAt), spill = vec3(1, 0.86, 0.62).mul(this.uBright).mul(0.075).div(dot(near, near).mul(0.045).add(1));
    // (Friends have lamps too: the nearest of them are seen by what they shed. xyz: where; w: how much of it.)
    this.uPals = lamp.ctx.L.course.race ? Array.from({ length: NEAREST }, () => uniform(new THREE.Vector4())) : [];
    const theirs = this.uPals.reduce((sum, u) => { const d = positionWorld.sub(u.xyz); return sum.add(vec3(1, 0.86, 0.62).mul(u.w).mul(0.16).div(dot(d, d).mul(0.09).add(1))); }, vec3(0));
    hemi.colorNode = this.uAir.add(FIRE.mul(torchlight(positionWorld)).mul(1.6)).add(glow(positionWorld)).add(spill).add(theirs);
    hemi.groundColor.setRGB(0, 0, 0); hemi.intensity = 1;
    sun.colorNode = this.uSun;

    // His lamp: a beam that goes where he's going.
    const spot = this.spot = new THREE.SpotLight('#fff0d0', 1, 90, CONE, SOFT, 1.15); spot.castShadow = true;
    spot.shadow.mapSize.set(lite ? 512 : 1024, lite ? 512 : 1024); spot.shadow.camera.near = 1; spot.shadow.camera.far = 70; spot.shadow.bias = -0.002; spot.shadow.normalBias = 0.08; spot.shadow.autoUpdate = false;
    spot.shadow.camera.layers.set(1);   // (only what stands on the mountain throws a shadow in it: not his own snout)
    scene.add(spot, spot.target);
    if (!lite) scene.add(this.fire = new THREE.PointLight('#ff7a2a', 0, 17, 1.4));
    // (The same beam, worked out by hand, for flakes in the air and the glint of ice. far: how much farther a glint carries.)
    const beam = (p, far) => { const d = p.sub(this.uAt), n = length(d).max(0.5), c = dot(d.div(n), this.uDir); return smoothstep(Math.cos(CONE), Math.cos(CONE * (1 - SOFT)), c).mul(this.uBright).div(n.div(far).pow(2).add(1)); };
    SNOW_LIGHT.at = (p) => vec3(0.035, 0.045, 0.075).add(vec3(1, 0.93, 0.8).mul(beam(p, 9)).mul(0.9)).add(FIRE.mul(torchlight(p)).mul(0.5)).add(mix(vec3(0), vec3(0.28, 0.55, 0.52), uK));
    ICE_LIGHT.add = ({ N, facet, eye, R, frost }) => {
      const to = normalize(this.uAt.sub(positionWorld)), half = normalize(eye.add(to)), b = beam(positionWorld, 42);
      const flash = pow(max(dot(facet, half), 0), 26).mul(2.2).add(pow(max(dot(N, half), 0), 7).mul(0.5)).mul(b);
      // (And the northern lights lying in it.)
      const q = R.xz.div(max(R.y, 0).add(0.3)), wave = sin(q.x.mul(2.3).add(q.y.mul(0.8)).add(uT.mul(0.3)).add(sin(q.y.mul(1.9).sub(uT.mul(0.23))).mul(1.5))), band = smoothstep(-0.1, 1, wave), hue = sin(q.x.mul(1.1).sub(q.y.mul(1.4)).add(uT.mul(0.2)));
      return vec3(0.8, 0.95, 1).mul(flash).add(mix(GREEN, VIOLET, smoothstep(0.1, 0.9, hue)).mul(band.mul(2.1).add(0.12)).mul(uK).mul(smoothstep(-0.1, 0.25, R.y))).mul(frost.mul(-0.6).add(1));
    };
    // The sky: darkest overhead, and a haze along the horizon that the far ground fades into.
    this.uTop = uniform(DARK.sky.clone()); this.uHaze = uniform(DARK.haze.clone()); scene.backgroundNode = mix(this.uHaze, this.uTop, smoothstep(-0.02, 0.32, normalize(positionWorldDirection).y));
    this.torches(); this.curtains(); this.onHead();
    lamp.onFlare = (t) => { this.uFlare.value.set(t.x, t.z, -t.y, 1); this.sparks(t); };
  }

  // What the torches throw on the ground, from above: how much (x), and how high up the torch is (y), so what lies
  // far below a drop isn't lit by the ones along its edge.
  torchMap() {
    const T = this.lamp.torches, S = 1.25, PAD = 22, xs = T.map((t) => t.x), zs = T.map((t) => -t.y), x0 = Math.min(...xs) - PAD, z0 = Math.min(...zs) - PAD, w = Math.ceil((Math.max(...xs) + PAD - x0) / S), h = Math.ceil((Math.max(...zs) + PAD - z0) / S);
    const A = new Float32Array(w * h), Y = new Float32Array(w * h), D = new Float32Array(w * h).fill(1e9), out = new Uint16Array(w * h * 2), half = THREE.DataUtils.toHalfFloat;
    for (const t of T) {
      const far = 20 * t.big, i0 = Math.floor((t.x - x0 - 60) / S), j0 = Math.floor((-t.y - z0 - 60) / S), n = Math.ceil(120 / S);
      for (let j = Math.max(0, j0); j < Math.min(h, j0 + n); j++) for (let i = Math.max(0, i0); i < Math.min(w, i0 + n); i++) {
        const d = Math.hypot(x0 + (i + 0.5) * S - t.x, z0 + (j + 0.5) * S + t.y), k = j * w + i;
        if (d < D[k]) { D[k] = d; Y[k] = t.z; }
        if (d < far) A[k] += t.big * (1 - (d / far) ** 2) ** 2 / (1 + (d / 2.6) ** 2);
      }
    }
    for (let k = 0; k < w * h; k++) { const i = k % w, j = (k / w) | 0, edge = i && j && i < w - 1 && j < h - 1; out[k * 2] = half(edge ? A[k] : 0); out[k * 2 + 1] = half(Y[k]); }
    const tex = new THREE.DataTexture(out, w, h, THREE.RGFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    return { tex, x0, z0, w: w * S, h: h * S };
  }

  // The torches: poles with a head bound in rag, and their flames.
  torches() {
    const T = this.lamp.torches, n = T.length, wood = '#5a3a22';
    const g = mergeGeometries([[new THREE.CylinderGeometry(0.045, 0.065, 2.5, 7).translate(0, 0.95, 0), wood], [new THREE.CylinderGeometry(0.13, 0.08, 0.36, 8).translate(0, 2.2, 0), '#2a1a12'], [new THREE.TorusGeometry(0.12, 0.025, 5, 10).rotateX(Math.PI / 2).translate(0, 2.08, 0), '#b8262a']].map(([q, c]) => tint(q, c)));
    const poles = this.poles = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), n); poles.castShadow = true; poles.frustumCulled = false; poles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(poles);
    // Flames, their glow in the air, and sparks: all one lot of little pictures. Where, and how big; what (0 flame, 1 glow, 2 spark), which, and how bright. (And 3: a friend's lamp.)
    const SPARKS = this.lite ? 24 : 48, m = n * 2 + SPARKS + (this.uPals.length ? OTHERS : 0); this.spark = Array.from({ length: SPARKS }, () => ({ t: 1, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 })); this.nextSpark = 0;
    const at = this.at = new THREE.InstancedBufferAttribute(new Float32Array(m * 4), 4).setUsage(THREE.DynamicDrawUsage), what = this.what = new THREE.InstancedBufferAttribute(new Float32Array(m * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const a = instancedBufferAttribute(at), k = varying(instancedBufferAttribute(what)), { uT } = this;
    const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    // (Far off, a torch is never smaller than a dot: it's what he steers by.)
    const far = length(cameraPosition.sub(a.xyz)), near = varying(smoothstep(2.5, 13, far)); mat.positionNode = a.xyz.add(cameraPosition.sub(a.xyz).div(far).mul(k.x.greaterThan(2.5).select(float(0.8), float(0))));   // (a friend's: this side of their head)
    mat.scaleNode = a.w.mul(max(float(1), far.div(k.x.greaterThan(2.5).select(float(38), k.x.greaterThan(0.5).select(float(70), float(130))))));
    mat.colorNode = Fn(() => {
      const p = uv().sub(0.5).mul(2), seed = k.y.mul(7.3), r = length(p);
      // A flame: a teardrop that leans and licks, white-gold inside, red at its tips.
      const up = p.y.mul(0.5).add(0.5), sway = sin(uT.mul(9).add(seed).add(up.mul(4))).mul(0.16).add(sin(uT.mul(15.7).add(seed.mul(1.7)).add(up.mul(8))).mul(0.09)).mul(up), x = p.x.add(sway);
      const lick = sin(uT.mul(13).add(seed.mul(2.3)).sub(up.mul(9)).add(x.mul(5))).mul(0.12), wide = pow(up, 0.45).mul(pow(float(1).sub(up).max(0), 0.75)).mul(1.15).add(0.001), in_ = float(1).sub(abs(x).div(wide.mul(lick.add(1))));
      const body = smoothstep(0, 0.45, in_).mul(smoothstep(0, 0.08, up)), core = smoothstep(0.35, 0.95, in_).mul(smoothstep(0.75, 0.15, up));
      const flame = mix(vec3(1, 0.16, 0.02), vec3(1, 0.55, 0.12), body).mul(body).mul(2.6).add(vec3(1, 0.8, 0.38).mul(core).mul(4.2));
      const halo = FIRE.mul(pow(max(float(1).sub(r), 0), 2.6)).mul(0.34).mul(sin(uT.mul(12).add(seed)).mul(0.08).add(0.92));
      const spark = vec3(1, 0.5, 0.14).mul(smoothstep(1, 0.2, r)).mul(5);
      const lamp = vec3(1, 0.93, 0.78).mul(smoothstep(0.24, 0.1, r).mul(4).add(pow(max(float(1).sub(r), 0), 3).mul(0.5)));
      return k.x.lessThan(0.5).select(flame, k.x.lessThan(1.5).select(halo.mul(near), k.x.lessThan(2.5).select(spark, lamp))).mul(k.z);
    })();
    const s = this.flames = new THREE.Sprite(mat); s.count = m; s.frustumCulled = false; s.renderOrder = 4; this.scene.add(s);
    this.q = new THREE.Quaternion(); this.m = new THREE.Matrix4(); this.axis = new THREE.Vector3(); this.one = new THREE.Vector3(); this.p = new THREE.Vector3();
    this.setTorches(true);
  }
  setTorches(all = false) {
    const T = this.lamp.torches, A = this.at.array, W = this.what.array, n = T.length; let moved = all;
    // (His lamp out, the next torch down the hill swells with every beat of his heart: that way!)
    const L = this.lamp, next = L.out && !L.lost ? T.find((t) => t.s > L.s) : null;
    T.forEach((t, i) => {
      const lean = t.lean, was = t.was; t.was = lean;
      if (all || lean !== was) { moved = true; this.axis.set(Math.sin(t.way), 0, Math.cos(t.way)); this.q.setFromAxisAngle(this.axis, -lean); this.m.compose(this.p.set(t.x, t.z, -t.y), this.q, this.one.setScalar(t.big)); this.poles.setMatrixAt(i, this.m); t.top = this.p.set(0, 2.36, 0).applyMatrix4(this.m).clone(); }
      const f = Math.max(ease(t.flare), next && t.s === next.s ? 0.25 + 0.6 * L.thump : 0), big = t.big * (1 + 1.1 * f);
      A.set([t.top.x, t.top.y + 0.42 * big, t.top.z, 1.05 * big], i * 4); W.set([0, i, 1], i * 3);
      A.set([t.top.x, t.top.y + 0.25 * big, t.top.z, 5.5 * t.big * (1 + 0.7 * f)], (n + i) * 4); W.set([1, i, 1 + 1.3 * f], (n + i) * 3);
    });
    if (moved) this.poles.instanceMatrix.needsUpdate = true;
  }
  sparks(t) { for (let i = 0, n = this.lite ? 10 : 20; i < n; i++) { const q = this.spark[this.nextSpark++ % this.spark.length], a = Math.random() * 6.283, o = Math.random() * 1.6; Object.assign(q, { t: 0, life: 0.5 + Math.random() * 0.9, x: t.top.x, y: t.top.y + 0.3, z: t.top.z, vx: Math.cos(a) * o, vy: 1.5 + Math.random() * 3.5, vz: Math.sin(a) * o }); } }

  // The northern lights: long curtains across the sky, down the mountain from him, folding slowly.
  curtains() {
    const N = 512, d = new Uint8Array(N * 4), noise = (i, n, s) => { const u = (i / N) * n, a = Math.floor(u), f = u - a, h = (q) => { const v = Math.sin((q % n) * 91.7 + s) * 43758.5; return v - Math.floor(v); }; return lerp(h(a), h(a + 1), f * f * (3 - 2 * f)); };
    for (let i = 0; i < N; i++) d.set([255 * noise(i, 24, 1), 255 * noise(i, 90, 2), 255 * noise(i, 7, 3), 255], i * 4);
    const tex = new THREE.DataTexture(d, N, 1); tex.wrapS = THREE.RepeatWrapping; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const h = this.L.run.headingAt(this.L.run.len / 2), parts = [], { uT, uK } = this;
    // [how far off, how low and how high it hangs, which way (from straight down the run), how far round it goes, how bright]
    for (const [i, [r, low, high, turn, wide, bright]] of [[3200, 330, 1500, -0.1, 2.5, 1], [4300, 620, 2300, 0.35, 2.1, 0.8], [2600, 900, 1500, -0.6, 1.9, 0.75], [5200, 420, 2500, 0.0, 2.9, 0.6], [2100, 1300, 1300, 0.5, 2.4, 0.55]].entries()) {
      const M = 96, pos = new Float32Array((M + 1) * 6), st = new Float32Array((M + 1) * 8), idx = [];
      for (let j = 0; j <= M; j++) {
        const u = j / M, a = h + turn + (u - 0.5) * wide, R = r * (1 + 0.16 * Math.sin(u * 7 + i * 2) + 0.06 * Math.sin(u * 19 + i)), x = Math.cos(a) * R, z = -Math.sin(a) * R, y = low + 160 * Math.sin(u * 5 + i * 1.3);
        pos.set([x, y, z, x * 1.05, y + high, z * 1.05], j * 6); st.set([u, 0, i, bright, u, 1, i, bright], j * 8);
        if (j) idx.push(j * 2 - 2, j * 2, j * 2 - 1, j * 2 - 1, j * 2, j * 2 + 1);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCurtain', new THREE.BufferAttribute(st, 4)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(idx); parts.push(g);
    }
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), c = attribute('aCurtain', 'vec4');
    const fold = c.x.mul(13).add(uT.mul(0.17)).add(c.z.mul(2)); mat.positionNode = positionLocal.add(vec3(sin(fold).mul(130), sin(fold.mul(0.6).add(1)).mul(60), cos(fold.mul(1.3)).mul(130)));
    mat.colorNode = Fn(() => {
      const u = c.x, v = c.y, i = c.z.mul(0.37), t = uT.mul(0.006);
      const slow = texture(tex, vec2(u.mul(0.55).add(i).add(t), 0.5)).z, rays = texture(tex, vec2(u.mul(1.6).add(i).sub(t.mul(1.7)), 0.5)).x, fine = texture(tex, vec2(u.mul(2.7).sub(i).add(t.mul(2.6)), 0.5)).y;
      const ray = rays.mul(0.65).add(fine.mul(0.35)), there = smoothstep(0.22, 0.75, slow).mul(smoothstep(0, 0.1, u)).mul(smoothstep(1, 0.9, u));
      // (It opens from below: a line of green that shoots up into rays.)
      const tall = uK.mul(1.15), high = v.div(max(tall.mul(ray.mul(0.9).add(0.35)), 0.02)), body = smoothstep(0, i.mul(0.09).add(0.05), v).mul(exp(high.mul(-2.6))).mul(smoothstep(1.4, 0.6, high));
      const col = mix(mix(GREEN, TEAL, smoothstep(0.1, 0.35, v)), VIOLET, smoothstep(0.2, 0.62, v.add(slow.mul(0.15)))).add(vec3(0.9, 0.15, 0.4).mul(smoothstep(0.07, 0.01, v)).mul(0.5));
      return col.mul(body).mul(there).mul(ray.mul(1.1).add(0.35)).mul(c.w).mul(uK).mul(1.25).mul(smoothstep(0.05, 0.17, normalize(positionWorld.sub(cameraPosition)).y));
    })();
    const m = this.sky = new THREE.Mesh(mergeGeometries(parts), mat); m.frustumCulled = false; m.renderOrder = -1; m.name = 'northern lights'; this.scene.add(m);
  }

  // The lamp itself, on a band round his head.
  // Somebody else's head to go on.
  worn(rig) { this.gear.scale.setScalar(rig.lampSize ?? 1); this.gear.position.set(...(rig.lampAt ?? [0, 0.37, 0])); rig.head.add(this.gear); }
  onHead() {
    const g = this.gear = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.6 }), brass = new THREE.MeshStandardMaterial({ color: '#c08a3a', roughness: 0.35, metalness: 0.6 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.022, 6, 28).rotateX(Math.PI / 2), dark), box = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.11, 14).rotateX(Math.PI / 2), brass);
    this.glass = new THREE.Mesh(new THREE.CircleGeometry(0.062, 16), new THREE.MeshBasicMaterial({ color: '#fff2cf' })); box.position.set(0, 0, 0.32); this.glass.position.set(0, 0, 0.378);
    g.add(band, box, this.glass); g.rotation.x = -0.12; this.worn(this.player.rig);
  }

  // Once the scene's all there: what stands on the mountain throws shadows in his lamp.
  ready(group) { group.traverse((o) => o.layers.enable(1)); this.poles.layers.enable(1); }

  update(dt, renderer) {
    const { lamp, player, L } = this, k = ease(lamp.aurora), run = player.ride, s = run?.s ?? null; this.t += dt;
    this.uT.value = this.t; this.uK.value = k;
    // Which way he's looking: the way he's going, and down the hill as it falls.
    const v = s ? Math.hypot(s.vx, s.vy) : 0, h = s ? (v > 3 ? Math.atan2(s.vy, s.vx) * 1 : s.h) : player.heading, p = player.pos, z = (d) => L.terrainHeight(p.x + Math.cos(h) * d, p.y + Math.sin(h) * d);
    const fall = s?.air ? clampN(s.vz / Math.max(v, 6), -1.1, 0) * 0.6 : Math.max(-1.1, (z(7) - z(-1)) / 8), want = this.want ??= new THREE.Vector3(); want.set(Math.cos(h), fall - 0.05, -Math.sin(h)).normalize();
    const D = this.dir ??= want.clone(); D.lerp(want, 1 - Math.exp(-dt * 9)).normalize();
    const A = player.rig.head.localToWorld(this.uAt.value.set(0, 0.5, 0)); A.addScaledVector(D, 0.95); A.y = Math.max(A.y + 0.15, L.terrainHeight(A.x, -A.z) + 1);
    // (Nearly out, it gutters.)
    const low = 1 - Math.min(1, lamp.level / 0.35), gut = low * (0.25 + 0.25 * Math.sin(this.t * 23) * Math.sin(this.t * 37 + 1) + 0.15 * Math.sin(this.t * 61)); let bright = lamp.bright * (1 - gut) * lerp(1, 0.35, k);
    // (Out: a last splutter or two.)
    if (lamp.out) { const gone = LASTS - lamp.dark; bright = gone < 0.5 && Math.sin(gone * 60) > 0.2 ? 0.14 * (1 - gone / 0.5) : 0; }
    this.uBright.value = bright; this.uDir.value.copy(D);
    const S = this.spot; S.position.copy(A); S.target.position.copy(A).addScaledVector(D, 10); S.intensity = 85 * bright; S.distance = lerp(26, 95, lamp.bright); S.shadow.needsUpdate = k < 1 && !(this.lite && (this.odd = !this.odd));
    this.glass.material.color.setRGB(1, 0.92, 0.74).multiplyScalar((lamp.out ? 0.02 : 0.6) + 5 * bright);
    // The torch he's nearest, for its light on him and the trees (none halfway between two, where it changes over).
    if (this.fire) {
      let a = null, d1 = 1e9, d2 = 1e9; for (const t of lamp.torches) { const d = Math.hypot(t.x - p.x, t.y - p.y); if (d < d1) { d2 = d1; d1 = d; a = t; } else if (d < d2) d2 = d; }
      this.fire.position.set(a.top.x, a.top.y + 0.5, a.top.z); this.fire.intensity = 15 * a.big * Math.min(1, (d2 - d1) / 5) * (1 + 1.6 * ease(a.flare)) * (0.9 + 0.1 * Math.sin(this.t * 19));
    }
    this.setTorches();
    const n = lamp.torches.length * 2; this.spark.forEach((q, i) => { if (q.t < 1) { q.t = Math.min(1, q.t + dt / q.life); q.vy -= 2.2 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; } this.at.array.set([q.x, q.y, q.z, q.t < 1 ? 0.09 * (1 - q.t) + 0.02 : 0], (n + i) * 4); this.what.array.set([2, i, q.t < 1 ? 1 - q.t : 0], (n + i) * 3); });
    // His friends' lamps: a speck of light on each, to be seen from as far off as a torch.
    if (this.uPals.length) {
      const all = lamp.others, h = n + this.spark.length, off = (r) => Math.hypot(r.x - p.x, r.y - p.y), lit = (r) => (r.up ? 1 : 0.5) * (r.hoo?.root.visible === false ? 0 : 1), near = [...all].sort((a, b) => off(a) - off(b));
      for (let i = 0; i < OTHERS; i++) { const r = all[i]; this.at.array.set(r ? [r.x, r.z + (r.up ? 1.7 : 0.8), -r.y, 0.55] : [0, 0, 0, 0], (h + i) * 4); this.what.array.set([3, i, r ? lit(r) : 0], (h + i) * 3); }
      this.uPals.forEach((u, i) => { const r = near[i]; if (r) u.value.set(r.x, r.z + 1.7, -r.y, lit(r) * lerp(1, 0.4, k)); else u.value.set(0, 0, 0, 0); });
    }
    this.at.needsUpdate = this.what.needsUpdate = true;
    // The dark, and the light coming.
    const { scene } = this; this.uTop.value.lerpVectors(DARK.sky, LIT.sky, k); const z1 = this.uHaze.value.lerpVectors(DARK.haze, LIT.haze, k); scene.fog.color.setRGB(z1.x, z1.y, z1.z); scene.fog.density = lerp(DARK.fog, LIT.fog, k);
    this.uAir.value.lerpVectors(DARK.air, LIT.air, k); this.hemi.groundColor.setRGB(lerp(DARK.low.x, LIT.low.x, k), lerp(DARK.low.y, LIT.low.y, k), lerp(DARK.low.z, LIT.low.z, k)); this.hemi.intensity = 1;
    this.uSun.value.copy(LIT.sun).multiplyScalar(0.5 * k); this.sky.visible = k > 0; this.sun.shadow.autoUpdate = !this.lite && k > 0;
    SNOW_UNIFORMS.uSky.value.copy(scene.fog.color); SNOW_UNIFORMS.uSunCol.value.setRGB(...this.uSun.value.toArray());
  }
}
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
