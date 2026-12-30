// Gert: the other curmudgeon. She knitted Chuck's scarf, and has regretted it ever since.
//
// She's nothing like him to look at. He's a long thin stoop of shaggy yellow-green; she's as broad as she's high,
// short-furred and the green of the sea in winter, with no neck to speak of:
//
//   HEAD      a toad's, wide at the jowls (sdf.js), a tusk at each corner of a mouth that turns down right across it. Round
//             glasses as thick as jam jars; bushy silver brows over them; pointed ears that stick straight out, a hoop in each.
//   HAIR      silver, scraped up into a bun as big as a pudding, with her needles kept in it.
//   CLOTHES   a cardigan she knitted herself, heather purple with cream bands, and cream mittens; bed socks; hobnail boots.
//
// But underneath she's Chuck's joints, the same lengths apart (character.js), so whatever he can do on skis, or off them, she can.
// Two looks, as he has: this one, and with WebGPU the same with real wool, hair and glass (realizeGert, gertreal.js).
import * as THREE from 'three';
import { CharacterRig, mat, limb, undercoat, leather, strandGeometry, furMaterial, footClumps, grow } from './character.js';
import { canvasTexture } from './util3d.js';
import { GERT, gertField, sculpt, sphere, ss } from './sdf.js';
import { toGeometry } from './lod.js';

export const WOOL = { heather: '#7d52ad', cream: '#efe3c8' };
const GREEN = '#3f8a5c', SILVER = '#d3d7da', BRASS = '#c99a3c';
const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const BUN = new THREE.Vector3(0, 0.47, -0.075);   // (where the bun sits, in the head's own space)
const QUIRKS = { idle: ['tap', 'drum', 'grumble', 'yawn', 'sniff', 'lookback', 'tap', 'grumble'], walk: ['lookback', 'sneeze', 'grumble'], wade: ['headshake', 'fling', 'sneeze'], run: ['lookback'] };

// Her hair's edge: silver above it, green below (> 0: hair).
const hairline = (x, y, z) => y - 0.33 - 0.5 * z + 0.35 * Math.max(0, -z - 0.04) - 0.08 * Math.abs(x);

// Her head, coloured in: size as in sdf.js. (aNose: how much of the nose each point is, for its shine.)
export function gertHead(size) {
  const geo = toGeometry(sculpt('gert', size)), F = gertField(), pos = geo.attributes.position.array, n = pos.length / 3, col = new Float32Array(n * 3), aNose = new Float32Array(n);
  const green = rgb(GREEN), pale = rgb('#74b892'), rosy = rgb('#c4685c'), hair = rgb('#b9bfc4'), mole = rgb('#5a3a2c');
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], p = F.parts(x, y, z), c = [...green], to = (t, w) => { for (let k = 0; k < 3; k++) c[k] += (t[k] - c[k]) * w; };
    to(pale, 0.55 * ss(0.12, 0.24, z) * ss(0.16, 0.06, y));                                        // paler round the mouth and chin
    let sock = 0; for (const e of GERT.eyes) sock = Math.max(sock, ss(0.035, 0.004, sphere(x, y, z, e.c, e.r)));
    for (const s of [-1, 1]) to(rosy, 0.6 * ss(0.075, 0.02, sphere(x, y, z, [s * 0.225, 0.155, 0.215], 0.02)));   // red in the cheeks: it's the cold
    for (let k = 0; k < 3; k++) c[k] *= 1 - sock * 0.4;
    const wn = ss(0.012, -0.002, p.dn); to(rosy, wn * 0.75);
    to(mole, ss(0.012, 0.002, sphere(x, y, z, [0.17, 0.02, 0.232], 0.015)));
    for (let k = 0; k < 3; k++) c[k] *= 1 - 0.35 * ss(0.03, 0.012, p.dm);
    to([0.02, 0.02, 0.016], ss(0.017, 0.006, p.dm));
    to(hair, ss(-0.012, 0.012, hairline(x, y, z)));
    col.set(c, i * 3); aNose[i] = wn;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aNose', new THREE.BufferAttribute(aNose, 1));
  return geo;
}

// Knitting: rows of V's, in greys, for whatever colour the wool is.
function stitches() {
  const t = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let y = -8; y < h + 8; y += 8) for (let x = 0; x < w; x += 16) for (const [dy, c, lw] of [[1.5, '#6a6a6a', 6], [0, '#ffffff', 4.4]]) {
      g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x + 2.5, y + dy); g.lineTo(x + 8, y + 7 + dy); g.lineTo(x + 13.5, y + dy); g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// A length of knitting made round: pts, [radius, height] from the bottom up; deep: how deep it is for its width. Its uv are in metres.
function tube(pts, { deep = 1, from = 0, wide = Math.PI * 2, seg = 48 } = {}) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, from, wide), uv = g.attributes.uv, R = Math.max(...pts.map((p) => p[0]));
  let len = 0; const along = pts.map((p, i) => (len += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * R * wide, along[i % pts.length]);
  g.scale(1, 1, deep); g.computeVertexNormals(); return g;
}
const ring = (R, r, deep = 1) => { const g = new THREE.TorusGeometry(R, r, 14, 48), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 2 * Math.PI * r, uv.getX(i) * 2 * Math.PI * R); g.rotateX(Math.PI / 2); g.scale(1, 1, deep); g.computeVertexNormals(); return g; };
const ball = (r, sx = 1, sy = 1, sz = 1, seg = 28) => { const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), uv = g.attributes.uv; g.scale(sx, sy, sz); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.28 * r, uv.getY(i) * 3.14 * r); g.computeVertexNormals(); return g; };

const DEEPNESS = 0.8;
// The cardigan's outline: [radius, height] from under the hem to the collar.
const BODY = [[0.06, -0.17], [0.4, -0.2], [0.47, -0.215], [0.492, -0.17], [0.505, -0.06], [0.512, 0.08], [0.5, 0.24], [0.465, 0.4], [0.415, 0.54], [0.35, 0.66], [0.27, 0.755], [0.2, 0.8]];

export class GertRig extends CharacterRig {
  build(furScale) {
    this.headAt = [0, 0.725, 0.09]; this.girths = [[-0.05, 0.47], [0.15, 0.48], [0.38, 0.44], [0.6, 0.34]]; this.armOut = 0.34; this.lampAt = [0, 0.4, 0.01]; this.lampSize = 0.88; this.quirks = QUIRKS;
    const strand = strandGeometry('#22603f', '#8ecb9c'), grey = strandGeometry('#aab0b5', '#fafbfb');
    const furMat = furMaterial(this.uniforms), headFur = furMaterial(this.headU);
    const coat = undercoat(), hide = leather(), skin = mat(GREEN, { map: coat.map, normalMap: coat.normal, normalScale: new THREE.Vector2(0.9, 0.9) });
    const face = mat('#ffffff', { vertexColors: true, roughness: 0.8 }), silver = mat(SILVER, { map: coat.map, normalMap: coat.normal, roughness: 0.7 });
    const boot = mat('#4a2c1c', { map: hide.map, normalMap: hide.normal, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.55 }), sole = mat('#1c1512', { roughness: 0.8 });
    const brass = mat(BRASS, { metalness: 0.75, roughness: 0.32 }), horn = mat('#3a1f14', { roughness: 0.3 }), wood = mat('#d9a866', { roughness: 0.5 });
    const V = stitches(); V.repeat.set(1 / 0.084, 1 / 0.064);   // (four stitches across the picture, and eight rows up it, as in chuckscarf.js)
    const wool = (hex) => mat(hex, { map: V, roughness: 1 }), heather = wool(WOOL.heather), cream = wool(WOOL.cream);
    this.skinMats = [skin, face, furMat, headFur]; this.bare = [skin, face, boot];
    const coatOf = { material: furMat, strand }, headOf = { material: headFur, strand }, hairOf = { material: headFur, strand: grey };
    const add = (parent, geo, material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, material); o.position.set(x, y, z); parent.add(o); return o; };
    const own = (o) => { o.userData.own = true; return o; }, fur = (...a) => own(grow(...a));

    // ---- the cardigan, with her in it ----
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.96; this.root.add(hips);
    const torso = this.torso = new THREE.Group(); torso.rotation.x = 0.16; hips.add(torso);
    add(torso, tube(BODY, { deep: DEEPNESS, seg: 72 }), heather);
    // Its hem and collar, and down the front the band with the buttons on (a biscuit each, by the size of them).
    const at = (y) => { for (let i = 3; i < BODY.length; i++) if (y <= BODY[i][1]) { const [r0, y0] = BODY[i - 1], [r1, y1] = BODY[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return 0.2; };
    add(torso, ring(0.472, 0.042, DEEPNESS), cream, 0, -0.18, 0);
    { const c = add(torso, ring(0.235, 0.06, 0.95), cream, 0, 0.765, 0.03); c.rotation.x = 0.16; }
    add(torso, tube(BODY.slice(3, 11).map(([r, y]) => [r + 0.013, y]), { deep: DEEPNESS, from: -0.1, wide: 0.2, seg: 8 }), cream);
    for (const y of [0.0, 0.17, 0.34, 0.5]) {
      const z = (at(y) + 0.02) * DEEPNESS, b = add(torso, new THREE.CylinderGeometry(0.036, 0.04, 0.02, 24), horn, 0, y, z), slope = (at(y + 0.03) - at(y - 0.03)) / 0.06 * DEEPNESS;
      b.rotation.x = Math.PI / 2 + Math.atan(slope); for (const s of [-1, 1]) add(b, new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8), cream, s * 0.011, 0.011, 0);
    }
    // Two pockets, sagging with humbugs.
    for (const s of [-1, 1]) {
      const p = [-0.13, -0.09, 0, 0.07, 0.1].map((y, i) => [at(y) + [0.004, 0.02, 0.03, 0.022, 0.014][i], y]); add(torso, tube(p, { deep: DEEPNESS, from: s * 0.62 - 0.21, wide: 0.42, seg: 12 }), heather);
      add(torso, tube([[at(0.075) + 0.026, 0.075], [at(0.1) + 0.032, 0.095], [at(0.12) + 0.022, 0.118]], { deep: DEEPNESS, from: s * 0.62 - 0.22, wide: 0.44, seg: 12 }), cream);
    }

    // ---- the head ----
    const head = this.head = new THREE.Group(); head.position.set(...this.headAt); torso.add(head);
    const headGeo = gertHead(2), skull = add(head, headGeo, face), F = gertField(); this.gert = { skull, wool: { heather, cream }, eyes: [] };
    const tuskG = new THREE.ConeGeometry(0.017, 0.07, 10); tuskG.translate(0, 0.02, 0);
    for (const [x, y, z] of GERT.tusks) { const t = add(head, tuskG, mat('#f1e6c0', { roughness: 0.35 }), x, y, z); t.rotation.set(0.12, 0, Math.sign(x) * -0.12); }
    // Eyes: small and beady, half shut. (She's seen you.)
    const irisMat = mat('#6d4a86', { roughness: 0.35 }), pupilMat = mat('#0f0d12', { roughness: 0.2 }), white = mat('#f3f0e2', { roughness: 0.3 }), glint = new THREE.MeshBasicMaterial({ color: '#fffbe8' });
    this.lids = []; this.ears = [];
    const rim = new THREE.TorusGeometry(0.106, 0.0135, 12, 44), pane = new THREE.SphereGeometry(0.2, 24, 8, 0, Math.PI * 2, 0, Math.asin(0.106 / 0.2)); pane.rotateX(Math.PI / 2); pane.translate(0, 0, -0.17);
    const glass = this.gert.glass = new THREE.MeshStandardMaterial({ color: '#e6f4ff', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false });
    const specs = new THREE.Group(); specs.position.set(0, 0.268, 0.302); specs.rotation.x = 0.05; head.add(specs);
    const bridge = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.026, 0.02, 0.004], [0, 0.036, 0.012], [0.026, 0.02, 0.004]].map((p) => new THREE.Vector3(...p))), 10, 0.011, 8); add(specs, bridge, brass);
    for (const e of GERT.eyes) {
      const s = e.side, eye = add(head, new THREE.SphereGeometry(e.r, 20, 14), white, ...e.c), look = new THREE.Group(); look.position.copy(eye.position); look.rotation.set(0.05, -s * 0.12, 0); head.add(look);
      const bits = [add(look, new THREE.SphereGeometry(0.034, 16, 10), irisMat, 0, 0, e.r - 0.006), add(look, new THREE.SphereGeometry(0.019, 14, 8), pupilMat, 0, 0, e.r + 0.002), add(look, new THREE.SphereGeometry(0.0065, 6, 4), glint, -0.01, 0.012, e.r + 0.008)];
      bits[0].scale.z = bits[1].scale.z = 0.4; this.gert.eyes.push({ eye, look, bits, r: e.r });
      const lid = add(head, new THREE.SphereGeometry(e.r + 0.006, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), skin, ...e.c); lid.userData.base = s < 0 ? 0.24 : 0.04; lid.rotation.set(lid.userData.base, 0, s * 0.22); this.lids.push(lid);
      // Brows: silver, bristling, right down on the glasses.
      const brow = add(head, new THREE.CapsuleGeometry(0.026, 0.12, 4, 10), silver, s * 0.125, 0.392, 0.236); brow.rotation.set(0, s * 0.45, Math.PI / 2 + s * 0.24);
      fur(brow, brow.geometry, Math.round(130 * furScale), { ...hairOf, len: [0.045, 0.085], lie: 0.35, lock: 4, comb: () => OUT[s] });
      // The glasses: a rim and a thick pane each, and an arm back over the ear.
      const g = new THREE.Group(); g.position.set(s * 0.13, 0, 0); g.rotation.y = s * 0.16; specs.add(g); add(g, rim, brass); add(g, pane, glass).renderOrder = 2;
      add(specs, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[s * 0.232, 0.01, -0.02], [s * 0.3, 0.02, -0.12], [s * 0.318, 0.015, -0.27]].map((p) => new THREE.Vector3(...p))), 12, 0.009, 8), brass);
      // Ears: a leaf each, pointed, straight out sideways; paler in the cup; and a brass hoop.
      const pivot = new THREE.Group(); pivot.position.set(s * 0.275, 0.235, -0.03); head.add(pivot);
      const leaf = (w, l, d, z) => { const G = new THREE.SphereGeometry(1, 22, 16), P = G.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = (y + 1) / 2, wide = Math.sin(Math.PI * Math.pow(Math.min(1, k * 0.94 + 0.03), 0.62)) / Math.max(0.12, Math.sqrt(1 - y * y)); P.setXYZ(i, P.getX(i) * w * wide, k * l, P.getZ(i) * d + z - 0.05 * k * k); } G.computeVertexNormals(); return G; };
      const earG = leaf(0.085, 0.27, 0.03, 0), ear = add(pivot, earG, skin); ear.rotation.set(-0.1, s * -0.25, s * -1.32); add(ear, leaf(0.055, 0.21, 0.016, 0.02), this.earInner ??= mat('#a8766a', { roughness: 0.7 }), 0, 0.018, 0);
      fur(ear, earG, Math.round(110 * furScale), { ...headOf, len: [0.018, 0.034], lie: 0.5, comb: () => UP, skip: (p, n) => n.z > 0.3 && Math.abs(p.x) < 0.045 });
      fur(ear, earG, Math.round(16 * furScale), { ...hairOf, len: [0.04, 0.07], lie: 0.4, comb: () => UP, skip: (p) => p.y < 0.225 });
      const hang = new THREE.Group(); hang.position.set(s * 0.1, -0.055, 0.01); pivot.add(hang); const hoop = add(hang, new THREE.TorusGeometry(0.042, 0.0075, 8, 26), brass, 0, -0.04, 0); hoop.rotation.y = 0.5;
      this.ears.push({ pivot, hang, side: s, b: 0, bv: 0, e: 0, ev: 0 });
    }
    // Short fur on her face and neck: not on her nose, her eyes or her mouth.
    const bare = (p) => { if (hairline(p.x, p.y, p.z) > -0.01) return true; const q = F.parts(p.x, p.y, p.z); return q.dn < 0.014 || q.dm < 0.026 || GERT.eyes.some((e) => sphere(p.x, p.y, p.z, e.c, e.r) < 0.02); };
    fur(head, headGeo, Math.round((furScale > 1 ? 3600 : 900) * furScale), { ...headOf, len: [0.014, 0.028], lie: 0.62, lock: 4, skip: (p) => bare(p) || p.y < -0.08 });
    // Her hair, all of it scraped up and back to the bun.
    const v = new THREE.Vector3(), up = (p, n) => { v.set(BUN.x - p.x, BUN.y + 0.02 - p.y, BUN.z - p.z).normalize(); return v.addScaledVector(n, -v.dot(n)).normalize(); };   // (over the curve of her head, not through it)
    fur(head, headGeo, Math.round(950 * furScale), { ...hairOf, len: [0.08, 0.14], lie: 0.74, comb: up, skip: (p) => hairline(p.x, p.y, p.z) < 0.004 });
    const bun = this.bun = new THREE.Group(); bun.position.copy(BUN); bun.rotation.x = -0.12; head.add(bun);
    const pud = new THREE.SphereGeometry(0.165, 26, 18); pud.scale(1.08, 0.86, 1.08); pud.translate(0, 0.115, 0); add(bun, pud, silver);
    fur(bun, pud, Math.round(1000 * furScale), { ...hairOf, len: [0.06, 0.12], lie: 0.74, lock: 6, comb: (p) => v.set(-p.z, 0.05, p.x).normalize(), skip: (p) => p.y < 0.0 });
    { const tie = add(bun, ring(0.12, 0.026), heather, 0, 0.0, 0); tie.name = 'tie'; }
    // Her needles, and what's got to be the smallest scarf in the world still on them.
    const shaft = new THREE.CylinderGeometry(0.0095, 0.0095, 0.62, 10), tip = new THREE.ConeGeometry(0.0095, 0.045, 10), knob = new THREE.SphereGeometry(0.026, 14, 10), knobs = mat('#2a9fb8', { roughness: 0.3 });
    for (const s of [-1, 1]) { const n = new THREE.Group(); n.position.set(s * 0.012, 0.125, 0.012 * s - 0.02); n.rotation.set(0.12 * s, 0, s * 1.02); bun.add(n); add(n, shaft, wood); add(n, tip, wood, 0, -0.33, 0).rotation.x = Math.PI; add(n, knob, knobs, 0, 0.315, 0); }

    const sphereAt = (parent, x, y, z, r) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return { o, r }; };
    this.bodySpheres = [sphereAt(torso, 0, 0.12, 0, 0.47), sphereAt(torso, 0, 0.52, 0.02, 0.38), sphereAt(head, 0, 0.2, 0.02, 0.32)];

    // ---- arms: thick sleeves, and mittens ----
    this.arms = [-1, 1].map((s) => {
      const shoulder = new THREE.Group(); shoulder.position.set(s * 0.34, 0.66, 0); torso.add(shoulder);
      const metres = (o, r, len) => { const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.28 * r, uv.getY(i) * len); return o; };
      shoulder.add(metres(limb(0.128, 0.104, 0.4, heather), 0.115, 0.55));
      const elbow = new THREE.Group(); elbow.position.y = -0.48; shoulder.add(elbow); elbow.add(metres(limb(0.106, 0.086, 0.34, heather, 0.1), 0.095, 0.48));
      add(elbow, ring(0.082, 0.03), cream, 0, -0.37, 0);
      const hand = new THREE.Group(); hand.position.y = -0.47; hand.rotation.y = -s * 1.2; elbow.add(hand);
      add(hand, ball(0.086, 1, 1.12, 0.74), cream, 0, -0.01, 0);
      { const thumb = add(hand, new THREE.CapsuleGeometry(0.03, 0.05, 6, 12), cream, -s * 0.078, -0.03, 0.035); thumb.rotation.set(-0.5, 0, -s * 0.55); }
      const root = new THREE.Group(); root.position.set(0, -0.075, 0.01); root.rotation.x = -0.25; hand.add(root); add(root, ball(0.076, 1, 0.95, 0.68), cream, 0, -0.02, 0);
      const knuckle = new THREE.Group(); knuckle.position.y = -0.06; root.add(knuckle); add(knuckle, ball(0.066, 1, 0.95, 0.7), cream, 0, -0.02, 0);
      shoulder.rotation.z = s * 0.12;
      if (s > 0) { const b = this.ball = add(hand, new THREE.SphereGeometry(0.09, 12, 10), mat('#f6f9ff', { roughness: 0.8 }), 0, -0.11, 0.06); b.visible = false; }
      return { shoulder, elbow, hand, fingers: [{ root, knuckle, base: root.rotation.x }], side: s, curl: 0.4 };
    });

    // ---- legs: stout, in bed socks and boots ----
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * 0.17, 0, 0); hip.rotation.order = 'ZXY'; hips.add(hip);
      const thigh = limb(0.135, 0.108, 0.36, skin); hip.add(thigh); fur(hip, thigh.geometry, Math.round(480 * furScale), { ...coatOf, len: [0.03, 0.055], lie: 0.7 });
      const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee);
      const shin = limb(0.11, 0.088, 0.34, skin, 0.14); knee.add(shin); fur(knee, shin.geometry, Math.round(300 * furScale), { ...coatOf, len: [0.03, 0.055], lie: 0.7, skip: (p) => p.y < -0.2 });
      add(knee, tube([[0.112, -0.41], [0.118, -0.32], [0.124, -0.24], [0.126, -0.19]], { seg: 32 }), cream); add(knee, ring(0.118, 0.034), cream, 0, -0.18, 0);
      const ankle = new THREE.Group(); ankle.position.y = -0.45; knee.add(ankle);
      add(ankle, tube([[0.108, -0.05], [0.112, 0.02], [0.128, 0.07], [0.118, 0.075]], { seg: 28 }), boot);
      const foot = new THREE.SphereGeometry(0.1, 22, 16); foot.scale(1.2, 0.72, 1.95); foot.translate(0, -0.012, 0.1); add(ankle, foot, boot);
      const under = new THREE.CylinderGeometry(0.1, 0.104, 0.026, 28); under.scale(1.16, 1, 1.9); under.translate(0, -0.066, 0.095); add(ankle, under, sole);
      for (let i = 0; i < 4; i++) add(ankle, new THREE.CapsuleGeometry(0.0065, 0.055, 3, 6), cream, 0, 0.058 - i * 0.012, 0.126 + i * 0.026).rotation.z = Math.PI / 2 + (i % 2 ? 0.25 : -0.25);   // (laces)
      const toes = new THREE.Group(); toes.position.set(0, -0.03, 0.27); ankle.add(toes);
      add(toes, ball(0.1, 1.16, 0.66, 0.92), boot, 0, 0.008, 0.012); const cap = new THREE.CylinderGeometry(0.1, 0.104, 0.026, 28); cap.scale(1.14, 1, 0.9); add(toes, cap, sole, 0, -0.036, 0.012);
      const clumps = footClumps(); ankle.add(clumps);
      return { hip, knee, ankle, toes, side: s, clumps, toe: 0 };
    });
  }
  sticking() {
    const { head, torso, bun } = this;
    return [[bun, 0.02, 0.24, 0.02, 0.12, 0.15], [head, -0.16, 0.42, 0.14, 0.07, 0.55], [head, 0.1, 0.13, 0.34, 0.05, 0.75], [torso, -0.33, 0.66, 0.04, 0.12, 0.25], [torso, 0.34, 0.64, -0.03, 0.11, 0.4],
      [torso, 0.14, 0.4, 0.36, 0.13, 0.35], [torso, -0.17, 0.12, 0.38, 0.11, 0.65], [torso, 0.12, 0.42, -0.35, 0.13, 0.5], [torso, -0.2, 0.0, -0.36, 0.1, 0.85],
      ...this.arms.map((arm, i) => [arm.elbow, 0, -0.2, 0.09, 0.07, 0.45 + i * 0.3]), ...this.legs.map((leg, i) => [leg.knee, 0, -0.12, 0.11, 0.08, 0.3 + i * 0.35])];
  }
  // Night: a lift in her own green. (Her hair and face by less.)
  setNight(on) { for (const m of this.skinMats) m.emissive.set(on ? '#0f2f24' : '#000000'); }
  // What hangs on her: the ears stiffer than his, her hoops swinging under them, and the bun, which has a life of its own.
  secondary(dt, apparent) {
    super.secondary(dt, apparent);
    const [a, b] = this.ears; for (const e of this.ears) { e.pivot.rotation.set(0, e.side * e.b * 0.35, e.side * e.e * 0.4); e.hang.rotation.set(-e.b * 0.9, 0, -e.side * e.e * 0.4); }
    this.bun.rotation.set(-0.12 - (a.b + b.b) * 0.16, 0, (b.b - a.b) * 0.14); this.bun.scale.y = 1 + (a.e + b.e) * 0.07;
  }
}
const UP = new THREE.Vector3(0, 1, 0), OUT = { [-1]: new THREE.Vector3(-0.8, 0.5, 0.2).normalize(), 1: new THREE.Vector3(0.8, 0.5, 0.2).normalize() };
