// Pip: the smallest curmudgeon, and by some way the loudest. She's nearly three hundred. Everyone still asks her where her mum is.
//
// The green of a lime sherbet, what you can see of it. Whoever dressed her thought she'd be cold: a quilted snowsuit so stuffed that her
// arms won't go down, mittens, moon boots, and a bobble hat meant for somebody four times the size, which comes down to her eyes and
// stays there. She was on reins, too. She isn't now: they're still on her, and flap.
//
// Chuck's joints, as Gert's are (gert.js), but a good deal nearer together: she's built his size here, like everybody else, and then
// shrunk, all of her (size: character.js). What she's made with: tailor.js. Her head: sdf.js.
import * as THREE from 'three';
import { CharacterRig, mat, undercoat, strandGeometry, furMaterial, footClumps, grow } from './character.js';
import { rgb, add, stitches, tube, ring, ball, shell, at, CLOTH, seam, band, stitching, sphereAt, snowball, eyes, leaf } from './tailor.js';
import { PIP, pipField, sculpt, sphere, ss } from './sdf.js';
import { toGeometry } from './lod.js';

export const PIPS = { size: 0.58, green: '#9fdc2c', suit: '#e8407f', hat: '#ffcb2b', cream: '#fff3d6', teal: '#12a9ad' };
const QUIRKS = { idle: ['tap', 'drum', 'grumble', 'tap', 'sniff', 'lookback', 'drum'], walk: ['lookback', 'sneeze', 'grumble'], wade: ['fling', 'headshake', 'fling'], run: ['lookback'] };
const REST = [0.5, -0.02, -0.3, -0.34, -0.12, 0];   // (how the reins hang: out over her behind, and down)
const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);

export function pipHead(size) {
  const geo = toGeometry(sculpt('pip', size)), F = pipField(), pos = geo.attributes.position.array, n = pos.length / 3, col = new Float32Array(n * 3), aNose = new Float32Array(n);
  const green = rgb(PIPS.green), pale = rgb('#d3f27e'), rosy = rgb('#ff5648'), deep = rgb('#6fae1c');
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], p = F.parts(x, y, z), c = [...green], to = (t, w) => { for (let k = 0; k < 3; k++) c[k] += (t[k] - c[k]) * w; };
    to(pale, 0.6 * ss(0.14, 0.27, z) * ss(0.15, 0.05, y)); to(deep, 0.5 * ss(0.26, 0.36, y));
    for (const s of [-1, 1]) to(rosy, 0.62 * ss(0.1, 0.015, Math.hypot(x - s * 0.225, y - 0.092, (z - 0.245) * 0.7)));   // out in it since breakfast
    let sock = 0; for (const e of PIP.eyes) sock = Math.max(sock, ss(0.03, 0.003, sphere(x, y, z, e.c, e.r))); for (let k = 0; k < 3; k++) c[k] *= 1 - sock * 0.4;
    const wn = ss(0.013, -0.003, p.dn); to(rosy, wn * 0.9);
    for (let k = 0; k < 3; k++) c[k] *= 1 - 0.3 * ss(0.028, 0.011, p.dm); to([0.05, 0.03, 0.02], ss(0.016, 0.005, p.dm)); col.set(c, i * 3); aNose[i] = wn;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aNose', new THREE.BufferAttribute(aNose, 1)); return geo;
}

// Quilting. How full it is at y, between one row of stitching and the next (0 to 1), and puckered where it's sewn.
const ROW = 0.14, FIRST = -0.3, full = (y, row = ROW, first = FIRST) => Math.pow(Math.abs(Math.sin(((y - first) / row) * Math.PI)), 0.55), pucker = (a, y) => 0.007 * Math.sin(a * 21 + y * 40) + 0.004 * Math.sin(a * 37 - y * 25);
// The suit, with her in it somewhere: [height, how far out to the side, to the front, how far forward].
const SUIT = [[-0.36, 0.05, 0.05, 0], [-0.34, 0.24, 0.22, 0], [-0.27, 0.38, 0.345, 0], [-0.12, 0.455, 0.42, 0.005], [0.06, 0.485, 0.455, 0.012], [0.24, 0.47, 0.44, 0.012], [0.42, 0.42, 0.39, 0.005], [0.58, 0.345, 0.32, 0], [0.7, 0.26, 0.25, 0], [0.8, 0.2, 0.2, 0.01]];
const suitAt = (y, a, off = 0) => {
  const [w, d, z] = at(SUIT, y), near = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), q = full(y), k = ss(0.02, 0.2, near), r = 1 / Math.hypot(Math.sin(a) / w, Math.cos(a) / d) + (0.05 * q + (1 - q) * pucker(a, y)) * k + 0.012 * (1 - k) + off;
  return [Math.sin(a) * r, y, Math.cos(a) * r + z, 0.58 + 0.42 * Math.pow(q, 0.7) * k + 0.3 * (1 - k)];
};
// A length of quilted sleeve (or leg), closed at both ends, n puffs of it, from the top down: r0 round at the top, r1 at the bottom.
const quilted = (r0, r1, top, len, n, fat = 0.028) => shell((u, a) => { const y = top - len * (1 - u), q = full(u, 1 / n, 0), end = Math.sqrt(Math.min(1, Math.min(u, 1 - u) * n * 3)), r = (r1 + (r0 - r1) * u + fat * q + (1 - q) * pucker(a, y) * 0.7) * end; return [Math.sin(a) * r, y, Math.cos(a) * r, 0.58 + 0.42 * Math.pow(q, 0.7)]; }, { rows: n * 14, seg: 40 });

// Fluff: a ring of it, all lumps.
const fluffy = (R, r) => { const g = new THREE.TorusGeometry(R, r, 16, Math.max(40, Math.round(R * 330))).rotateX(Math.PI / 2), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = r * 0.11 * (Math.sin(x * 71 + y * 53) + Math.sin(z * 67 - y * 61 + 2) + Math.sin((x - z) * 97)); P.setXYZ(i, x + N.getX(i) * k, y + N.getY(i) * k, z + N.getZ(i) * k); } g.computeVertexNormals(); return g; };

// (White all over, to go in a material with colours of its own.)
const tint = (g) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };

// The hat: how far round it is at v (0 at the brim, 1 at the bobble), and where. (It goes up, thinks better of it, and slumps.)
const brim = (a) => 0.158 + 0.118 * Math.cos(a) + 0.012 * Math.cos(2 * a);
const hatAt = (v, a, off = 0) => {
  const h = 0.47 * v - 0.05 * Math.sin(a - 0.5) * v * v * 0.6 + 0.03 * Math.cos(a) * v * v, r = Math.sqrt(Math.max(0, 1 - Math.pow(v, 2.6))) * (1 + 0.06 * Math.sin(v * 3)) + 0.035 * Math.sin(v * 9) * ss(0.25, 0.5, v) * ss(1, 0.8, v), k = ss(0, 0.75, v), lean = v * v;
  return [Math.sin(a) * ((0.352 * r + off)) + 0.1 * lean, (brim(a) + (0.2 - brim(a)) * k) + h + (v > 0.45 ? 0.012 * Math.sin(a * 3 + 1) * ss(0.45, 0.7, v) * (1 - v) : 0), Math.cos(a) * (0.345 * r + off) - 0.012 - 0.2 * lean];
};

export class PipRig extends CharacterRig {
  build(furScale) {
    this.size = PIPS.size; this.headAt = [0, 0.8, 0.07]; this.girths = [[-0.05, 0.45], [0.15, 0.47], [0.38, 0.42], [0.6, 0.33]]; this.armOut = 1.36; this.lampAt = [0, 0.4, 0.0]; this.lampSize = 1.16; this.quirks = QUIRKS;
    const strand = strandGeometry('#93c926', '#e4fb9c'), tuft = strandGeometry('#4d7d0e', '#8fc72a'), fluff = strandGeometry('#ff9ac4', '#fff2f7'), yarn = strandGeometry('#0b7d84', '#43d3d0');
    const furMat = furMaterial(this.uniforms), headFur = furMaterial(this.headU), coat = undercoat(), skin = mat(PIPS.green, { map: coat.map, normalMap: coat.normal, normalScale: new THREE.Vector2(0.5, 0.5) }), face = mat('#ffffff', { vertexColors: true, roughness: 0.8 });
    const nylon = CLOTH.nylon(), rib = CLOTH.rib(), web = CLOTH.duck(), NS = (k) => new THREE.Vector2(k, k), V = stitches();
    const suit = mat(PIPS.suit, { ...nylon, normalScale: NS(0.55), roughness: 0.42, vertexColors: true }), thread = mat('#a81f55', { roughness: 0.8 }), cuff = mat(PIPS.teal, { ...rib, normalScale: NS(0.9), roughness: 0.95 });
    const boot = mat(PIPS.teal, { ...nylon, normalScale: NS(0.4), roughness: 0.38, vertexColors: true }), sole = mat('#fdf7ea', { roughness: 0.75 }), cord = mat(PIPS.hat, { roughness: 0.8 }), strap = mat('#ffd23a', { ...web, normalScale: NS(0.8), roughness: 0.8, side: THREE.DoubleSide });
    const hatty = mat('#ffffff', { map: stitches([PIPS.hat, PIPS.cream]), roughness: 1, side: THREE.DoubleSide }), yellow = mat(PIPS.hat, { map: V, roughness: 1 }), teal = mat(PIPS.teal, { map: V, roughness: 1 }), woolly = mat('#f2abc6', { roughness: 1 }), steel = mat('#d9dee3', { metalness: 0.8, roughness: 0.3 }), plaster = mat('#f0a878', { roughness: 0.85 });
    this.skinMats = [skin, face, furMat, headFur]; this.bare = [skin, face, boot];
    const own = (o) => { o.userData.own = true; return o; }, fur = (...a) => own(grow(...a)), out = (p, n) => n, headOf = { material: headFur, strand };

    // ---- the snowsuit ----
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.96; this.root.add(hips);
    const torso = this.torso = new THREE.Group(); torso.rotation.x = 0.16; hips.add(torso);
    add(torso, shell((u, a) => suitAt(-0.36 + 1.16 * u, a), { rows: 112, seg: 88 }), suit);
    for (let y = FIRST + ROW; y < 0.72; y += ROW) add(torso, stitching(seam((t) => suitAt(y, 0.13 + t * (2 * Math.PI - 0.26)).slice(0, 3), (t) => { const a = 0.13 + t * (2 * Math.PI - 0.26); return [Math.sin(a), 0, Math.cos(a)]; }, 120), { long: 0.013, gap: 0.009, thick: 0.004, lift: 0.002 }), thread);
    // The zip: right up to the chin, with a ring to pull that somebody else is meant to pull.
    { const S = seam((t) => suitAt(-0.2 + 0.95 * t, 0, 0.004).slice(0, 3), () => [0, 0, 1], 60); add(torso, band(S, 0.062, 0.012), cuff); add(torso, stitching(S, { long: 0.0065, gap: 0.0055, thick: 0.02, lift: 0.0065 }), steel); for (const s of [-1, 1]) add(torso, stitching(S, { shift: s * 0.024, long: 0.012, gap: 0.009, thick: 0.004, lift: 0.0062 }), cord);
      const p = S[54].p, g = new THREE.Group(); g.position.set(p.x, p.y, p.z + 0.016); g.rotation.x = -0.35; torso.add(g); add(g, new THREE.BoxGeometry(0.022, 0.034, 0.014), steel); add(g, new THREE.TorusGeometry(0.036, 0.0085, 10, 26), cord, 0, -0.048, 0.006); }
    // Fluff round the neck.
    { const c = fluffy(0.258, 0.07), o = add(torso, c, woolly, 0, 0.742, 0.018); o.rotation.x = 0.2; fur(o, c, Math.round(3400 * furScale), { material: furMat, strand: fluff, len: [0.055, 0.095], lie: 0.12, lock: 5, comb: out }); }
    // Pockets, one either side, zipped, with things in them.
    for (const s of [-1, 1]) { const a = (t) => s * (0.5 + 0.42 * t), S = seam((t) => suitAt(0.02 + 0.1 * t, a(t), 0.012).slice(0, 3), (t) => [Math.sin(a(t)), 0, Math.cos(a(t))], 20); add(torso, band(S, 0.03, 0.012), cuff); add(torso, stitching(S, { long: 0.006, gap: 0.005, thick: 0.011, lift: 0.0062 }), steel); }
    // The reins: a belt under her arms, a strap over each shoulder; and behind, what's left of the bit somebody was holding.
    { const Y = 0.4, round = (t) => t * 2 * Math.PI, P = (y, a, o = 0.03) => { const [w, d, z] = at(SUIT, y), r = 1 / Math.hypot(Math.sin(a) / w, Math.cos(a) / d) + o; return [Math.sin(a) * r, y, Math.cos(a) * r + z]; };   // (pulled tight: over the puffs, and in along a seam)
      const B = seam((t) => P(Y, round(t)), (t) => [Math.sin(round(t)), 0, Math.cos(round(t))], 96, true); add(torso, band(B, 0.062, 0.011, { closed: true }), strap); for (const s of [-1, 1]) add(torso, stitching(B, { shift: s * 0.023, long: 0.012, gap: 0.008, thick: 0.004, lift: 0.0058, closed: true }), thread);
      for (const s of [-1, 1]) for (const back of [0, 1]) { const f = (t) => { const y = Y + (0.7 - Y) * t, a0 = 0.5 - 0.1 * t + 0.42 * Math.pow(t, 3); return P(y, back ? Math.PI + s * a0 * 0.72 : s * a0, 0.058 - 0.026 * ss(0.12, 0, t)); }, S = seam(f, (t) => { const [x, , z] = f(t); return [x, 0.25, z]; }, 26); add(torso, band(S, 0.052, 0.01), strap); for (const e of [-1, 1]) add(torso, stitching(S, { shift: e * 0.019, long: 0.012, gap: 0.008, thick: 0.004, lift: 0.0053 }), thread); }
      // (A bell on the front. So they'd know where she was.)
      const [x, y, z] = P(Y, 0.0, 0.05), b = new THREE.Group(); b.position.set(x, y - 0.03, z); torso.add(b); const brass = mat('#e0a92e', { metalness: 0.75, roughness: 0.28 }); add(b, ball(0.04, 1, 1, 1, 20), brass); add(b, new THREE.TorusGeometry(0.0405, 0.005, 8, 26).rotateX(Math.PI / 2), brass); add(b, new THREE.BoxGeometry(0.05, 0.007, 0.012), mat('#20160c'), 0, -0.012, 0.034); add(b, new THREE.TorusGeometry(0.013, 0.004, 6, 14), steel, 0, 0.046, 0);
      const [bx, by, bz] = P(Y, Math.PI, 0.042); add(torso, new THREE.TorusGeometry(0.036, 0.008, 8, 22), steel, bx, by - 0.02, bz);
      this.rein = []; let on = torso, p = [bx, by - 0.045, bz - 0.004]; const L = 0.145;
      for (let i = 0; i < 6; i++) { const g = new THREE.Group(); g.position.set(...p); on.add(g); const S = seam((t) => [0, -t * L, 0], () => [0, 0, -1], 4); add(g, band(S, 0.05, 0.009), strap); for (const e of [-1, 1]) add(g, stitching(S, { shift: e * 0.018, long: 0.012, gap: 0.008, thick: 0.004, lift: 0.005 }), thread);
        if (i === 5) for (let k = -3; k <= 3; k++) add(g, new THREE.CapsuleGeometry(0.0032, 0.03 + 0.012 * ((k * k * 7) % 3), 3, 6), cord, k * 0.007, -L - 0.012, 0).rotation.z = k * 0.09;   // (chewed through)
        this.rein.push({ g, x: 0, v: 0, z: 0, vz: 0 }); on = g; p = [0, -L, 0]; }
    }
    // Sat down in it once too often: a patch.
    { const c = 2.62, y0 = -0.13, f = (u, a) => suitAt(y0 - 0.085 + 0.17 * u, a, 0.011).slice(0, 3); add(torso, shell(f, { rows: 14, seg: 14, from: c - 0.2, wide: 0.4 }), teal); const e = (t) => { const q = t * 4, i = Math.floor(q) % 4, w = q - Math.floor(q), [u, v] = [[w, 0], [1, w], [1 - w, 1], [0, 1 - w]][i]; return f(0.06 + 0.88 * v, c - 0.18 + 0.36 * u); }; add(torso, stitching(seam(e, () => [Math.sin(c), 0, Math.cos(c)], 64, true), { long: 0.018, gap: 0.013, thick: 0.007, lift: 0.004, closed: true }), cord); }

    // ---- the head ----
    const head = this.head = new THREE.Group(); head.position.set(...this.headAt); torso.add(head);
    const headGeo = pipHead(2), skull = add(head, headGeo, face), F = pipField();
    this.other = { part: 'pip', head: pipHead, skull, wool: [[hatty, [PIPS.hat, PIPS.cream]], [yellow, [PIPS.hat]], [teal, [PIPS.teal]]], cloth: [[suit, 0.5, '#ffb6d3'], [boot, 0.4, '#a8fff4'], [cuff, 0.5, '#8ff0ea'], [strap, 0.3, '#fff0b0']], eyes: [], sheen: [0.22, 0.3, 0.08], iris: [[0.95, 0.42, 0.08], [0.45, 0.12, 0.03]] };
    const bone = mat('#fff3cf', { roughness: 0.35 }), tuskG = new THREE.ConeGeometry(0.016, 0.052, 10); tuskG.translate(0, 0.008, 0); PIP.tusks.forEach(([x, y, z], i) => { const t = add(head, tuskG, bone, x, y - (i ? 0.012 : 0), z); t.rotation.set(0.12, 0, -Math.sign(x) * 0.1); if (i) t.scale.setScalar(0.55); });
    eyes(this, PIP, { iris: '#ee7414', shut: [0.2, 0.12], tilt: 0.36, lid: skin, big: 0.86 });
    this.ears = [];
    for (const s of [-1, 1]) {
      // Ears: what the hat rests on.
      const pivot = new THREE.Group(); pivot.position.set(s * 0.305, 0.135, -0.03); head.add(pivot); const earG = leaf(0.082, 0.27, 0.028), ear = add(pivot, earG, skin); ear.rotation.set(-0.05, s * -0.3, s * -1.68); add(ear, leaf(0.053, 0.21, 0.015, 0.019), this.earInner ??= mat('#e88a78', { roughness: 0.7 }), 0, 0.02, 0);
      fur(ear, earG, Math.round(130 * furScale), { ...headOf, len: [0.018, 0.034], lie: 0.5, comb: () => UP, skip: (p, n) => n.z > 0.3 && Math.abs(p.x) < 0.045 }); this.ears.push({ pivot, side: s, b: 0, bv: 0, e: 0, ev: 0 });
    }
    const bare = (p) => { const q = F.parts(p.x, p.y, p.z); return q.dn < 0.014 || q.dm < 0.026 || p.y < -0.12 || p.y > brim(Math.atan2(p.x, p.z)) + 0.03 || PIP.eyes.some((e) => sphere(p.x, p.y, p.z, e.c, e.r) < 0.02); };
    fur(head, headGeo, Math.round((furScale > 1 ? 3400 : 1000) * furScale), { ...headOf, len: [0.012, 0.026], lie: 0.62, lock: 4, skip: bare });
    // A bit of hair that got left out.
    fur(head, headGeo, Math.round(170 * furScale), { material: headFur, strand: tuft, len: [0.07, 0.12], lie: 0.62, lock: 6, mess: 0.8, comb: () => DOWN, skip: (p) => p.z < 0.2 || Math.abs(p.x - 0.01) > 0.06 || p.y < 0.29 || p.y > 0.35 });
    fur(head, headGeo, Math.round(260 * furScale), { material: headFur, strand: tuft, len: [0.08, 0.13], lie: 0.6, lock: 5, comb: () => DOWN, skip: (p) => p.z > -0.1 || p.y > 0.09 || p.y < 0.0 });
    // A plaster. (You should see the tree.)
    { const stick = (w, h, off) => shell((u, a) => { const e = 1 - Math.pow(Math.abs(a), 6) * 0.5, p = a * w, q = (u * 2 - 1) * h * e, th = 0.72 + (p * 0.85 - q * 0.52) / 0.3, y = 0.085 + p * 0.52 + q * 0.85; let r = 0.5; const c = Math.sin(th), k = Math.cos(th); while (r > 0.1 && F.f(c * r, y, k * r) > off) r -= 0.0015; return [c * r, y, k * r]; }, { rows: 8, seg: 20, from: -1, wide: 2, plain: true });
      const p = add(head, stick(0.066, 0.024, 0.005), plaster), q = add(head, stick(0.024, 0.021, 0.0085), mat('#ffe3c4', { roughness: 0.95, side: THREE.DoubleSide })); p.material.side = THREE.DoubleSide; void q; }

    // ---- the hat ----
    const hat = this.hat = new THREE.Group(); head.add(hat); hat.userData.hat = true;
    add(hat, shell((u, a) => hatAt(u * 0.995, a), { rows: 56, seg: 72 }), hatty);
    // Turned up at the brim, in rib: thick as your arm.
    add(hat, shell((u, a) => { const t = u * Math.PI * 2, x = Math.cos(t), y = Math.sin(t), rib = 0.007 * Math.abs(Math.sin(a * 26)) * (x > 0 ? 1 : 0), k = 0.064 + 0.064 * Math.sign(y) * Math.pow(Math.abs(y), 0.75), [hx, , hz] = hatAt(0.12, a), l = Math.hypot(hx, hz + 0.012), o = 0.022 + (0.032 + rib) * Math.sign(x) * Math.pow(Math.abs(x), 0.6); return [hx + (hx / l) * o, brim(a) + k * 1.05 - 0.008, hz + ((hz + 0.012) / l) * o]; }, { rows: 26, seg: 208 }), yellow);
    // And the bobble. (Somebody unpicked a jumper for it.)
    const bobble = this.bobble = new THREE.Group(); { const [x, y, z] = hatAt(1, 0); bobble.position.set(x, y - 0.01, z); } hat.add(bobble); this.bob = { x: 0, v: 0, z: 0, w: 0 };
    const pom = ball(0.145, 1, 0.94, 1, 26); pom.translate(0, 0.125, 0); add(bobble, pom, mat('#0f9096', { roughness: 1 })); fur(bobble, pom, Math.round(2400 * furScale), { material: headFur, strand: yarn, len: [0.055, 0.092], lie: 0, lock: 6, mess: 0.6, comb: out });

    this.bodySpheres = [sphereAt(torso, 0, 0.08, 0, 0.47), sphereAt(torso, 0, 0.46, 0.0, 0.4), sphereAt(head, 0, 0.24, 0.0, 0.34)];

    // ---- arms: they don't go down ----
    this.arms = [-1, 1].map((s) => {
      const shoulder = new THREE.Group(); shoulder.position.set(s * 0.33, 0.66, 0); torso.add(shoulder); add(shoulder, quilted(0.158, 0.14, 0.14, 0.59, 4, 0.04), suit);
      const elbow = new THREE.Group(); elbow.position.y = -0.48; shoulder.add(elbow); add(elbow, tint(ball(0.158)), suit); add(elbow, quilted(0.138, 0.11, 0.1, 0.46, 3, 0.038), suit); add(elbow, tube([[0.07, -0.42], [0.09, -0.415], [0.094, -0.38], [0.088, -0.34], [0.07, -0.33]], { seg: 32 }), cuff);
      const hand = new THREE.Group(); hand.position.y = -0.47; hand.rotation.y = -s * 1.2; elbow.add(hand); add(hand, ball(0.108, 1, 1.08, 0.84), teal, 0, -0.015, 0);
      { const thumb = add(hand, new THREE.CapsuleGeometry(0.035, 0.05, 6, 14), teal, -s * 0.088, -0.03, 0.035); thumb.rotation.set(-0.5, 0, -s * 0.6); }
      { const c = fluffy(0.084, 0.036), o = add(hand, c, woolly, 0, 0.075, 0); fur(o, c, Math.round(560 * furScale), { material: furMat, strand: fluff, len: [0.035, 0.06], lie: 0.1, comb: out }); }
      const root = new THREE.Group(); root.position.set(0, -0.085, 0.01); root.rotation.x = -0.25; hand.add(root); add(root, ball(0.094, 1, 0.95, 0.78), teal, 0, -0.02, 0); const knuckle = new THREE.Group(); knuckle.position.y = -0.06; root.add(knuckle); add(knuckle, ball(0.082, 1, 0.95, 0.8), teal, 0, -0.02, 0);
      shoulder.rotation.z = s * 0.12; if (s > 0) snowball(this, hand); return { shoulder, elbow, hand, fingers: [{ root, knuckle, base: root.rotation.x }], side: s, curl: 0.4 };
    });

    // ---- legs, and moon boots ----
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * 0.17, 0, 0); hip.rotation.order = 'ZXY'; hips.add(hip); add(hip, quilted(0.168, 0.15, 0.06, 0.6, 4, 0.036), suit);
      const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee); add(knee, tint(ball(0.168)), suit); add(knee, quilted(0.146, 0.132, 0.1, 0.36, 2, 0.034), suit);
      // (Boots: two fat rolls of nylon, a cord round the top in a bow, and soles like slices of bread.)
      add(knee, quilted(0.128, 0.128, -0.14, 0.3, 2, 0.032), boot); { const c = fluffy(0.15, 0.046), o = add(knee, c, woolly, 0, -0.17, 0); fur(o, c, Math.round(900 * furScale), { material: furMat, strand: fluff, len: [0.045, 0.075], lie: 0.1, comb: out }); }
      add(knee, new THREE.TorusGeometry(0.139, 0.009, 8, 36).rotateX(Math.PI / 2), cord, 0, -0.29, 0); for (const e of [-1, 1]) { const l = add(knee, new THREE.TorusGeometry(0.026, 0.007, 7, 18), cord, e * 0.026, -0.3, 0.146); l.scale.set(1.15, 0.7, 1); l.rotation.z = e * -0.35; const t = add(knee, new THREE.CapsuleGeometry(0.0065, 0.06, 4, 8), cord, e * 0.022, -0.335, 0.153); t.rotation.set(-0.12, 0, e * 0.35); }
      const ankle = new THREE.Group(); ankle.position.y = -0.45; knee.add(ankle);
      const foot = new THREE.SphereGeometry(0.118, 26, 18); foot.scale(1.14, 0.74, 1.72); foot.translate(0, 0.006, 0.098); add(ankle, tint(foot), boot);
      const under = new THREE.CylinderGeometry(0.118, 0.12, 0.044, 32); under.scale(1.1, 1, 1.66); under.translate(0, -0.06, 0.096); add(ankle, under, sole); const line = new THREE.TorusGeometry(0.1215, 0.0042, 6, 40).rotateX(Math.PI / 2); line.scale(1.1, 1, 1.66); line.translate(0, -0.058, 0.096); add(ankle, line, suit.clone()).material.vertexColors = false;
      const toes = new THREE.Group(); toes.position.set(0, -0.03, 0.27); ankle.add(toes); add(toes, tint(ball(0.112, 1.1, 0.68, 0.72)), boot, 0, 0.02, -0.02); const cap = new THREE.CylinderGeometry(0.114, 0.116, 0.044, 32); cap.scale(1.08, 1, 0.78); add(toes, cap, sole, 0, -0.03, -0.01);
      const clumps = footClumps(); ankle.add(clumps); return { hip, knee, ankle, toes, side: s, clumps, toe: 0 };
    });
  }
  sticking() {
    const { head, torso, bobble } = this;
    return [[bobble, 0.03, 0.27, 0.02, 0.1, 0.15], [head, -0.18, 0.5, 0.18, 0.08, 0.55], [head, 0.2, 0.42, -0.2, 0.08, 0.3], [torso, -0.36, 0.6, 0.04, 0.11, 0.25], [torso, 0.36, 0.58, -0.03, 0.1, 0.4], [torso, 0.2, 0.36, 0.38, 0.11, 0.35], [torso, -0.2, 0.08, 0.44, 0.11, 0.65], [torso, 0.16, 0.42, -0.38, 0.12, 0.5], [torso, -0.24, -0.06, -0.4, 0.1, 0.85],
      ...this.arms.map((arm, i) => [arm.elbow, 0, -0.16, 0.12, 0.07, 0.45 + i * 0.3]), ...this.legs.map((leg, i) => [leg.knee, 0, -0.06, 0.16, 0.08, 0.3 + i * 0.35])];
  }
  setNight(on) { for (const m of this.skinMats) m.emissive.set(on ? '#22330a' : '#000000'); }
  // What won't keep still: the bobble, a beat behind her head and then well past it; and the reins, streaming out behind.
  secondary(dt, apparent) {
    super.secondary(dt, apparent); const h = Math.min(dt, 1 / 30), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), [a, b] = this.ears, B = this.bob;
    B.v += (-95 * B.x - 6.5 * B.v - (a.b + b.b) * 34) * h; B.x = clamp(B.x + B.v * h, -0.75, 0.75); B.w += (-95 * B.z - 6.5 * B.w + (b.b - a.b) * 30 + (a.e + b.e) * 9) * h; B.z = clamp(B.z + B.w * h, -0.6, 0.6);
    this.bobble.rotation.set(B.x - 0.1, 0, B.z - 0.12); this.bobble.scale.y = 1 + clamp((a.e + b.e) * 0.08, -0.12, 0.12);
    // (Which way's the wind on her back? In her own frame: it lifts them, and shakes them about.)
    const w = this.windIn ??= new THREE.Vector3(), q = this.qIn ??= new THREE.Quaternion(); w.copy(apparent).applyQuaternion(this.torso.getWorldQuaternion(q).invert()); const v = Math.hypot(w.x, w.z), lift = clamp(v / 15, 0, 1), t = this.t; let sum = 0;
    this.rein.forEach((r, i) => { const want = REST[i] * (1 - lift) + (lift * 1.35 * Math.max(0, -w.z / (v || 1)) - sum) * 0.55 + lift * 0.22 * Math.sin(t * (9 + lift * 9) - i * 1.25) * (0.4 + i * 0.2), side = -clamp(w.x / 14, -0.5, 0.5) * 0.3 + lift * 0.1 * Math.sin(t * 7.3 - i);
      r.v += (150 * (want - r.x) - 15 * r.v) * h; r.x += r.v * h; r.vz += (120 * (side - r.z) - 13 * r.vz) * h; r.z += r.vz * h; sum += r.x; r.g.rotation.set(r.x, 0, r.z); });
  }
}
