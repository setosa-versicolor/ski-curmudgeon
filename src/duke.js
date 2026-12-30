// Duke: the curmudgeon who used to take P.E., and never stopped. Nobody asked him to help. He's helping.
//
// Bottle green, and most of it shoulder: a back like a barn door going down to not much of a waist, arms he can't quite put down by
// his sides, a jaw to match. A flat top with a fade, kept with a spirit level. A vest that says what he thinks, shorts whatever the
// weather, a whistle, and socks pulled up.
//
// Chuck's joints underneath, as Gert's are (gert.js), so he skis as they do. What he's made with: tailor.js. His head: sdf.js.
import * as THREE from 'three';
import { CharacterRig, mat, limb, undercoat, strandGeometry, furMaterial, footClumps, grow } from './character.js';
import { rgb, add, tube, ball, shell, at, curve, hand as bareHand, sphereAt, snowball, eyes, CLOTH, seam, band, stitching, cord, joined } from './tailor.js';
import { DUKE, dukeField, sculpt, sphere, ss } from './sdf.js';
import { toGeometry } from './lod.js';

const GREEN = '#2f6e3a', HAIR = '#6b2f12', VEST = '#ef7a1a', SHORTS = '#2a3557', WHITE = '#f3f0e6';
const QUIRKS = { idle: ['tap', 'grumble', 'drum', 'look', 'sniff', 'grumble', 'lookback', 'tap'], walk: ['lookback', 'grumble', 'sneeze'], wade: ['headshake', 'fling', 'sneeze'], run: ['lookback'] };
const UP = new THREE.Vector3(0, 1, 0), OUT = { [-1]: new THREE.Vector3(-0.9, 0.35, 0.2).normalize(), 1: new THREE.Vector3(0.9, 0.35, 0.2).normalize() };

// The fade: how much hair there is (0 to 1). None by the ears, all of it at the top; and a line at the front and temples you could rule by.
const fade = (x, y, z) => Math.max(ss(0.378, 0.386, y + 0.02 * ss(0.1, 0.16, Math.abs(x))), ss(0.072, 0.064, z) * ss(0.17, 0.37, y) * 0.96);

export function dukeHead(size) {
  const geo = toGeometry(sculpt('duke', size)), F = dukeField(), pos = geo.attributes.position.array, n = pos.length / 3, col = new Float32Array(n * 3), aNose = new Float32Array(n);
  const green = rgb(GREEN), pale = rgb('#5c9a55'), rosy = rgb('#96604a'), hair = rgb(HAIR), stubble = rgb('#1d3a24');
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], p = F.parts(x, y, z), c = [...green], to = (t, w) => { for (let k = 0; k < 3; k++) c[k] += (t[k] - c[k]) * w; };
    to(pale, 0.4 * ss(0.1, 0.2, z) * ss(0.4, 0.2, y));
    to(stubble, 0.6 * ss(0.135, 0.085, y) * ss(-0.075, -0.03, y) * ss(-0.03, 0.05, z));                             // five o'clock shadow. It's ten in the morning
    let sock = 0; for (const e of DUKE.eyes) sock = Math.max(sock, ss(0.028, 0.004, sphere(x, y, z, e.c, e.r))); for (let k = 0; k < 3; k++) c[k] *= 1 - sock * 0.45;
    const wn = ss(0.012, -0.002, p.dn); to(rosy, wn * 0.7);
    for (let k = 0; k < 3; k++) c[k] *= 1 - 0.35 * ss(0.026, 0.01, p.dm); to([0.018, 0.02, 0.014], ss(0.015, 0.005, p.dm));
    to(hair, fade(x, y, z)); col.set(c, i * 3); aNose[i] = wn;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aNose', new THREE.BufferAttribute(aNose, 1)); return geo;
}

// His body: [height, how far out to the side, how far out to the front and back], and on that, the muscles.
const BODY = [[-0.2, 0.245, 0.185], [-0.06, 0.262, 0.2], [0.08, 0.252, 0.19], [0.24, 0.292, 0.205], [0.4, 0.372, 0.238], [0.54, 0.425, 0.255], [0.66, 0.415, 0.235], [0.745, 0.33, 0.2], [0.8, 0.235, 0.17], [0.86, 0.17, 0.145]];
const bump = (d, w) => Math.exp(-(d * d) / (w * w));
const skinAt = (y, a, off = 0, k = 1) => {   // (k: how much of the muscle shows through what's over it)
  const [w, d] = at(BODY, y), b = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), f = Math.PI - b;                                                      // (b: round from the front; f: from the back)
  let m = 0.052 * bump(b - 0.52, 0.42) * ss(0.4, 0.475, y) * ss(0.7, 0.58, y);                                       // two pecs, with an edge under them
  m += 0.011 * bump(b - 0.24, 0.17) * (0.5 + 0.5 * Math.cos((y - 0.31) * 50)) * ss(0.02, 0.1, y) * ss(0.42, 0.37, y); // a stomach like a tray of buns
  m += 0.03 * bump(f - 0.95, 0.42) * ss(0.16, 0.36, y) * ss(0.66, 0.5, y) + 0.034 * bump(f - 0.42, 0.34) * ss(0.42, 0.58, y) * ss(0.8, 0.68, y);   // his back: wings, and a yoke
  m -= 0.022 * bump(f, 0.13) * ss(-0.05, 0.1, y) * ss(0.78, 0.6, y) + 0.012 * bump(b, 0.09) * ss(0.05, 0.12, y) * ss(0.7, 0.62, y);                 // a groove down it, and one down the front
  const r = 1 / Math.hypot(Math.sin(a) / w, Math.cos(a) / d) + m * k + off; return [Math.sin(a) * r, y, Math.cos(a) * r];
};
// The top edge of his vest, all the way round: up to the straps, down under the arms, scooped at the back.
const neckline = (a) => { const b = Math.abs(a); return b < 0.78 ? 0.58 + 0.235 * ss(0.1, 0.72, b) : b < 2.36 ? 0.815 - 0.365 * ss(0.84, 1.42, b) * ss(2.3, 1.74, b) : 0.815 - 0.13 * ss(2.42, 2.95, b); };

// The vest on him: looser than he is, bloused where it's tucked in, and creased where it pulls. (The fourth: darker down in a crease.)
const vestAt = (y, a, off = 0) => {
  const b = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), f = Math.PI - b, p = skinAt(y, a, 0, 0.62);
  const crease = 0.0075 * bump(y - 0.075, 0.095) * Math.sin(a * 15 + 1.7 * Math.sin(a * 4)) + 0.0052 * Math.sin(y * 46 + b * 10) * bump(b - 1.02, 0.4) * bump(y - 0.27, 0.14) + 0.0055 * Math.sin(y * 42 - f * 9 + Math.sin(a * 2)) * bump(f - 0.55, 0.5) * bump(y - 0.2, 0.13) + 0.003 * Math.sin(b * 16 - y * 22) * bump(b - 0.62, 0.3) * ss(0.56, 0.72, y);
  const r = Math.hypot(p[0], p[2]), k = (r + 0.027 + 0.016 * bump(y - 0.115, 0.04) - 0.045 * ss(0.1, 0.06, y) + crease * ss(0.05, 0.12, y) + off) / r; return [p[0] * k, y, p[2] * k, 1 + Math.max(-0.34, Math.min(0.06, crease * 46 - 0.05))];
};
// His shorts, round the middle: [height, side, front]. And one leg of them, round his hip: flared, fluted, and slit up the outside.
const SEAT = [[-0.215, 0.03, 0.03], [-0.2, 0.1, 0.09], [-0.155, 0.19, 0.15], [-0.09, 0.262, 0.2], [-0.02, 0.3, 0.232], [0.06, 0.297, 0.23]];
const seatAt = (y, a, off = 0) => { const [w, d] = at(SEAT, y), c = 0.0065 * Math.sin(a * 13 + 2 * Math.sin(a * 3)) * ss(0.05, -0.03, y) * ss(-0.18, -0.08, y), r = 1 / Math.hypot(Math.sin(a) / w, Math.cos(a) / d) + c + off; return [Math.sin(a) * r, y, Math.cos(a) * r, 1 + Math.max(-0.3, Math.min(0.08, c * 40 - 0.03))]; };
const LEG = [[-0.29, 0.204], [-0.2, 0.196], [-0.1, 0.18], [-0.02, 0.156], [0.06, 0.1]];
const legAt = (s, u, a, off = 0) => {
  const side = Math.atan2(Math.sin(a - (s * Math.PI) / 2), Math.cos(a - (s * Math.PI) / 2)), slit = bump(side, 0.13), low = -0.285 + 0.062 * slit + 0.006 * Math.sin(a * 2 + s), y = low + (0.06 - low) * u, c = (0.0095 * Math.sin(a * 5 + s * 1.3 + 1.4 * Math.sin(a * 2 + y * 6)) + 0.004 * Math.sin(a * 11 - y * 20)) * ss(0.02, -0.2, y);
  const r = at(LEG, y)[0] + c + off + 0.01 * slit * (1 - u) ** 3; return [Math.sin(a) * r, y, Math.cos(a) * r * 0.98, 1 + Math.max(-0.32, Math.min(0.08, c * 28 - 0.04))];
};

// The badge on his ankles: the mountain, with him on top of it.
let crest = null; const CREST = () => crest ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128); g.strokeStyle = SHORTS; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); g.fillStyle = VEST; g.beginPath(); g.moveTo(24, 92); g.lineTo(64, 28); g.lineTo(104, 92); g.fill(); g.fillStyle = WHITE; g.beginPath(); g.moveTo(64, 28); g.lineTo(78, 51); g.lineTo(68, 47); g.lineTo(62, 55); g.lineTo(50, 50); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return mat('#ffffff', { map: t, roughness: 0.6 }); })();

export class DukeRig extends CharacterRig {
  build(furScale) {
    this.headAt = [0, 0.88, 0.06]; this.girths = [[0.0, 0.26], [0.22, 0.29], [0.45, 0.4], [0.66, 0.41]]; this.armOut = 0.34; this.lampAt = [0, 0.335, 0.0]; this.lampSize = 0.76; this.quirks = QUIRKS;
    const strand = strandGeometry('#17401f', '#5d9d4e'), dark = strandGeometry('#451c0a', '#c9702c');
    const furMat = furMaterial(this.uniforms), headFur = furMaterial(this.headU), coat = undercoat(), skin = mat(GREEN, { map: coat.map, normalMap: coat.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.75 }), face = mat('#ffffff', { vertexColors: true, roughness: 0.75 });
    const airtex = CLOTH.airtex(), rib = CLOTH.rib(), nylon = CLOTH.nylon(), duck = CLOTH.duck(), terry = CLOTH.terry(), braid = CLOTH.braid(), N = (k) => ({ normalScale: new THREE.Vector2(k, k) });
    const vest = mat(VEST, { ...airtex, ...N(0.9), roughness: 0.88, vertexColors: true, side: THREE.DoubleSide }), panel = mat(SHORTS, { ...airtex, ...N(0.9), roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }), shorts = mat(SHORTS, { ...nylon, ...N(0.7), roughness: 0.58, vertexColors: true, side: THREE.DoubleSide }), stripe = mat(WHITE, { ...nylon, ...N(0.8), roughness: 0.5, vertexColors: true });
    const white = mat(WHITE, { ...rib, ...N(1), roughness: 0.95 }), orange = mat(VEST, { ...rib, ...N(1), roughness: 0.95 }), towel = mat(WHITE, { ...terry, ...N(1.2), roughness: 1 }), towelling = mat(VEST, { ...terry, ...N(1.2), roughness: 1 }), string = mat(WHITE, { ...braid, ...N(1), roughness: 0.85 }), lanyard = mat('#c8202a', { ...braid, ...N(1), roughness: 0.75 }), thread = mat('#fff3d6', { roughness: 0.8 }), blue = mat('#8fa0cf', { roughness: 0.8 }), nail = mat('#d8cf9e', { roughness: 0.4 });
    const shoe = mat('#39415a', { ...duck, ...N(1.1), roughness: 0.9 }), rubber = mat('#efece0', { roughness: 0.55 }), tyre = mat('#b98a4e', { roughness: 0.8 }), ridge = mat('#d9d4c2', { roughness: 0.6 }), steel = mat('#e3e7ea', { metalness: 0.45, roughness: 0.22 }), pit = mat('#15161a', { roughness: 0.9 });
    this.skinMats = [skin, face, furMat, headFur]; this.bare = [skin, face];
    const coatOf = { material: furMat, strand }, hairOf = { material: headFur, strand: dark }, own = (o) => { o.userData.own = true; return o; }, fur = (...a) => own(grow(...a));

    // ---- the body of the man ----
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.96; this.root.add(hips);
    const torso = this.torso = new THREE.Group(); torso.rotation.x = 0.16; hips.add(torso);
    add(torso, shell((u, a) => skinAt(0.01 + 0.85 * u, a), { rows: 38, seg: 80 }), skin);
    // The vest: airtex, a dark panel down each side with piping either edge of it, ribbing round the neck and arms, and all of it sewn.
    const hem = -0.1, up = (a, u) => hem + (neckline(a) - hem) * u, turn = (t) => -Math.PI + t * Math.PI * 2, outward = (at) => (y, a) => { const e = 0.004, [x0, , z0] = at(y, a - e), [x1, , z1] = at(y, a + e), [x2, y2, z2] = at(y + e, a), [x3, y3, z3] = at(y - e, a); return new THREE.Vector3(x1 - x0, 0, z1 - z0).cross(new THREE.Vector3(x2 - x3, y2 - y3, z2 - z3)).negate().toArray(); }, away = outward(vestAt);
    add(torso, shell((u, a) => vestAt(up(a, u), a), { rows: 38, seg: 112 }), vest);
    for (const s of [-1, 1]) {
      const mid = s * 1.6, half = 0.27; add(torso, shell((u, a) => vestAt(up(a, u), a, 0.0022), { rows: 28, seg: 10, from: mid - half, wide: half * 2 }), panel);
      for (const k of [-1, 1]) { const a = mid + k * half, S = seam((t) => vestAt(up(a, t * 0.985), a, 0.003), (t) => away(up(a, t * 0.985), a), 44); add(torso, band(S, 0.011, 0.008), string); add(torso, stitching(S, { shift: k * 0.0125 * -1 }), thread); }
    }
    const round = seam((t) => vestAt(neckline(turn(t)), turn(t), 0.002), (t) => away(neckline(turn(t)), turn(t)), 150, true); add(torso, band(round, 0.03, 0.013, { closed: true }), white);
    for (const k of [-1, 1]) add(torso, stitching(round, { closed: true, shift: k * 0.0105, lift: 0.0062 }), towelling); add(torso, stitching(round, { closed: true, shift: 0.0215, lift: 0.001 }), thread); add(torso, stitching(round, { closed: true, shift: -0.0215, lift: 0.001 }), thread);
    // On the back of it, his whole philosophy: in twill, cut out and sewn on. On the front, his name, in case he's lost.
    const twill = (W, H, text, font, edge) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = font;
      const put = (how) => { how === 'fill' ? g.fillText(text, W / 2, H * 0.53, W * 0.86) : g.strokeText(text, W / 2, H * 0.53, W * 0.86); };
      g.strokeStyle = SHORTS; g.lineWidth = edge * 2; put(); g.strokeStyle = g.fillStyle = WHITE; g.lineWidth = edge * 0.5; put(); put('fill');
      g.globalCompositeOperation = 'source-atop'; g.lineWidth = 1.4; g.strokeStyle = 'rgba(40,40,60,0.16)'; for (let k = -H; k < W; k += 5) { g.beginPath(); g.moveTo(k, H); g.lineTo(k + H, 0); g.stroke(); }
      g.setLineDash([edge * 0.42, edge * 0.3]); g.lineWidth = edge * 0.24; g.strokeStyle = '#c9c2ae'; g.save(); g.beginPath(); put(); g.restore(); g.setLineDash([]); g.globalCompositeOperation = 'source-over';
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return mat('#ffffff', { map: t, transparent: true, alphaTest: 0.35, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2 }); };
    const patch = (y0, y1, mid, wide, m) => add(torso, shell((u, a) => vestAt(y0 + (y1 - y0) * u, a, 0.0045).slice(0, 3), { rows: 16, seg: 24, from: mid - wide / 2, wide, plain: true }), m);
    patch(0.3, 0.59, Math.PI, 1.62, twill(1024, 512, 'NO.', '900 430px "Arial Black", Impact, system-ui, sans-serif', 26)); patch(0.478, 0.545, 0.66, 0.42, twill(512, 192, 'DUKE', '900 128px "Arial Black", Impact, system-ui, sans-serif', 14));

    // The shorts: nylon, with gathered elastic round the top, and a cord he's tied in a bow (his mother showed him).
    add(torso, shell((u, a) => seatAt(-0.215 + 0.265 * u, a), { rows: 16, seg: 84 }), shorts);
    const waist = (y, a, off = 0) => { const [x, , z] = seatAt(0.05, a, 0.009 + 0.003 * Math.sin(a * 58) * (1 - 0.4 * Math.abs(y - 0.055) / 0.035) + 0.006 * bump(y - 0.055, 0.034) + off); return [x, y, z]; };
    add(torso, shell((u, a) => waist(0.018 + 0.074 * u, a), { rows: 6, seg: 232 }), white); add(torso, shell((u, a) => waist(0.045 + 0.02 * u, a, 0.0018), { rows: 1, seg: 232 }), orange);
    for (const y of [0.0275, 0.0825]) add(torso, stitching(seam((t) => waist(y, turn(t), -0.001), (t) => [Math.sin(turn(t)), 0, Math.cos(turn(t))], 480, true), { closed: true }), blue);
    { const [, y, z] = waist(0.05, 0, 0.012), tie = (pts, r = 0.0075) => add(torso, cord(pts.map(([a, b, c]) => [a, y + b, z + c]), r, 16), string); add(torso, ball(0.0145, 1.2, 0.9, 0.9, 12), string, 0, y - 0.004, z + 0.006);
      for (const s of [-1, 1]) { tie([[0, -0.004, 0.006], [s * 0.03, 0.016, 0.018], [s * 0.066, 0.006, 0.016], [s * 0.07, -0.022, 0.014], [s * 0.034, -0.02, 0.017], [0, -0.006, 0.008]]); tie([[0, -0.006, 0.006], [s * 0.014, -0.035, 0.024], [s * (0.03 + 0.006 * s), -0.066, 0.03], [s * 0.034, -0.092 - 0.012 * s, 0.03]]); const tip = add(torso, new THREE.CylinderGeometry(0.0082, 0.0072, 0.026, 10), rubber, s * 0.034, y - 0.105 - 0.012 * s, z + 0.0295); tip.rotation.x = 0.1; } }

    // The whistle, on its cord, where it bounces: a pea in it, a slot in the top, a mouthpiece he's chewed.
    const loop = [[-2.75, 0.79], [-2.0, 0.812], [-0.95, 0.797], [-0.42, 0.64], [-0.1, 0.45], [0.1, 0.45], [0.42, 0.64], [0.95, 0.797], [2.0, 0.812], [2.75, 0.79]].map(([a, y]) => vestAt(y, a, 0.013).slice(0, 3)); add(torso, cord(loop, 0.0085, 110, true), lanyard);
    const whistle = this.whistle = new THREE.Group(); whistle.position.set(...vestAt(0.445, 0, 0.016).slice(0, 3)); torso.add(whistle);
    { const drum = add(whistle, new THREE.CylinderGeometry(0.034, 0.034, 0.034, 28), steel, 0, -0.05, 0.02); drum.rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const side = add(whistle, new THREE.TorusGeometry(0.03, 0.0045, 8, 28), steel, s * 0.017, -0.05, 0.02); side.rotation.y = Math.PI / 2; } add(whistle, new THREE.SphereGeometry(0.012, 12, 8), tyre, 0, -0.034, 0.024);
      const beak = add(whistle, new THREE.BoxGeometry(0.034, 0.018, 0.058), steel, 0, -0.024, 0.062); beak.rotation.x = 0.06; add(whistle, new THREE.BoxGeometry(0.026, 0.004, 0.014), pit, 0, -0.0145, 0.04); add(whistle, new THREE.BoxGeometry(0.026, 0.008, 0.004), pit, 0, -0.0255, 0.0905); add(whistle, new THREE.TorusGeometry(0.0125, 0.0036, 8, 18), steel, 0, -0.006, 0.004); }

    // ---- the head ----
    const head = this.head = new THREE.Group(); head.position.set(...this.headAt); torso.add(head);
    const headGeo = dukeHead(2), skull = add(head, headGeo, face), F = dukeField(); this.other = { part: 'duke', head: dukeHead, skull, wool: [], cloth: [[vest, 0.35, '#ffc08a'], [panel, 0.15, '#7f95d8'], [shorts, 0.22, '#7f95d8'], [stripe, 0.3, '#ffffff'], [white, 0.4, '#ffffff'], [orange, 0.4, '#ffc890'], [towel, 1, '#ffffff'], [towelling, 1, '#ffcf9a'], [shoe, 0.35, '#9aa6c4']], eyes: [], sheen: [0.08, 0.17, 0.08], iris: [[0.35, 0.2, 0.07], [0.12, 0.06, 0.02]] };
    const tuskG = new THREE.ConeGeometry(0.0135, 0.05, 10); tuskG.translate(0, 0.012, 0); for (const [x, y, z] of DUKE.tusks) { const t = add(head, tuskG, mat('#f1e6c0', { roughness: 0.35 }), x, y, z); t.rotation.set(0.1, 0, Math.sign(x) * -0.1); }
    eyes(this, DUKE, { iris: '#7a5524', shut: [0.1, 0.18], tilt: 0.34, lid: skin }); this.ears = [];
    // One brow, as near as makes no difference; and ears that have been in a few scrums.
    for (const s of [-1, 1]) {
      const brow = add(head, new THREE.CapsuleGeometry(0.02, 0.095, 4, 10), mat(HAIR), s * 0.077, 0.314, 0.19); brow.rotation.set(0, s * 0.35, Math.PI / 2 + s * 0.26); fur(brow, brow.geometry, Math.round(110 * furScale), { ...hairOf, len: [0.028, 0.045], lie: 0.55, lock: 4, comb: () => OUT[s] });
      const pivot = new THREE.Group(); pivot.position.set(s * 0.196, 0.235, -0.025); pivot.rotation.y = s * 0.5; head.add(pivot);
      add(pivot, ball(0.052, 0.42, 1.1, 0.85, 18), skin, s * 0.014, 0, 0); const curl = add(pivot, new THREE.TorusGeometry(0.037, 0.0135, 8, 20, 4.6), skin, s * 0.032, 0.006, 0); curl.rotation.set(0, Math.PI / 2, 0.4); add(pivot, ball(0.018, 0.6, 1, 1, 10), skin, s * 0.026, -0.044, 0.006);
      this.ears.push({ pivot, side: s, b: 0, bv: 0, e: 0, ev: 0 });
    }
    // The flat top: every hair on end, and all of them the same height, whatever height they start from.
    const T = DUKE.top, bristle = (n, o) => fur(head, headGeo, Math.round(n * furScale), { ...hairOf, lock: 5, mess: 0.3, comb: () => UP, ...o });
    bristle(1500, { len: [0.034, 0.042], lie: 0.96, skip: (p) => p.y < T - 0.012 }); bristle(520, { len: [0.035, 0.05], lie: 0.92, skip: (p) => p.y < T - 0.12 || p.y > T - 0.035 });
    fur(head, headGeo, Math.round(420 * furScale), { material: headFur, strand, len: [0.01, 0.018], lie: 0.7, lock: 4, skip: (p) => { if (fade(p.x, p.y, p.z) > 0.02 || p.y < -0.1) return true; const q = F.parts(p.x, p.y, p.z); return q.dn < 0.014 || q.dm < 0.024 || DUKE.eyes.some((e) => sphere(p.x, p.y, p.z, e.c, e.r) < 0.018); } });
    this.bodySpheres = [sphereAt(torso, 0, 0.12, 0, 0.28), sphereAt(torso, 0, 0.52, 0.0, 0.38), sphereAt(head, 0, 0.22, 0.02, 0.27)];

    // ---- the arms ----
    this.arms = [-1, 1].map((s) => {
      const shoulder = new THREE.Group(); shoulder.position.set(s * 0.38, 0.685, -0.005); torso.add(shoulder);
      add(shoulder, ball(0.158, 0.98, 1.08, 1.02), skin, -s * 0.012, -0.012, 0);                                                                       // a cannonball
      const upper = limb(0.112, 0.082, 0.4, skin, 0.12); shoulder.add(upper); add(shoulder, ball(0.094, 0.9, 1.5, 0.95), skin, 0, -0.235, 0.034); add(shoulder, ball(0.09, 0.95, 1.6, 0.85), skin, 0, -0.21, -0.032);
      fur(shoulder, upper.geometry, Math.round(150 * furScale), { ...coatOf, len: [0.02, 0.036], lie: 0.75 });
      const elbow = new THREE.Group(); elbow.position.y = -0.48; shoulder.add(elbow); const fore = limb(0.09, 0.06, 0.37, skin, 0.3); elbow.add(fore); fur(elbow, fore.geometry, Math.round(260 * furScale), { ...coatOf, len: [0.026, 0.045], lie: 0.72 });
      add(elbow, tube([[0.066, -0.428], [0.078, -0.427], [0.084, -0.417], [0.085, -0.385], [0.084, -0.345], [0.077, -0.334], [0.066, -0.333]], { seg: 32 }), towel); add(elbow, tube([[0.084, -0.401], [0.0875, -0.397], [0.088, -0.381], [0.0875, -0.366], [0.084, -0.362]], { seg: 32 }), towelling);   // sweatbands. (He's never been seen to)
      const { hand, fingers } = bareHand(elbow, s, skin, nail, { palm: [1.18, 1.22, 0.88], thick: 1.36, spread: 0.045 }); shoulder.rotation.z = s * 0.12; if (s > 0) snowball(this, hand);
      return { shoulder, elbow, hand, fingers, side: s, curl: 0.4 };
    });

    // ---- and the legs: he does do legs ----
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * 0.17, 0, 0); hip.rotation.order = 'ZXY'; hips.add(hip);
      const thigh = limb(0.142, 0.094, 0.38, skin, 0.1); hip.add(thigh); fur(hip, thigh.geometry, Math.round(260 * furScale), { ...coatOf, len: [0.024, 0.042], lie: 0.74, skip: (p) => p.y > -0.2 });
      add(hip, shell((u, a) => legAt(s, u, a), { rows: 18, seg: 64, from: -Math.PI + (s * Math.PI) / 2 }), shorts);
      const way = (s * Math.PI) / 2, facing = (t) => { const a = way - Math.PI + t * Math.PI * 2; return [Math.sin(a), 0.1, Math.cos(a)]; }, brim = seam((t) => legAt(s, 0, way - Math.PI + t * Math.PI * 2).slice(0, 3), facing, 80, true); add(hip, band(brim, 0.014, 0.0085, { closed: true }), string); const above = seam((t) => legAt(s, 0.062, way - Math.PI + t * Math.PI * 2, 0.001).slice(0, 3), facing, 160, true); add(hip, stitching(above, { closed: true }), blue);
      for (const k of [-1, 1]) { const mid = way + k * 0.215; add(hip, shell((u, a) => legAt(s, 0.03 + 0.93 * u, a, 0.0028), { rows: 24, seg: 6, from: mid - 0.075, wide: 0.15 }), stripe); for (const e of [-1, 1]) add(hip, stitching(seam((t) => legAt(s, 0.04 + 0.9 * t, mid + e * 0.062, 0.003).slice(0, 3), () => [Math.sin(mid), 0, Math.cos(mid)], 30), {}), towelling); }   // two stripes down each side, either side of the slit
      const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee); add(knee, ball(0.088, 1, 1, 0.8), skin, 0, 0.01, 0.028);
      const shin = limb(0.092, 0.066, 0.34, skin, 0.12); knee.add(shin); add(knee, ball(0.086, 0.92, 1.6, 0.9), skin, 0, -0.15, -0.032);
      // Socks: ribbed, pulled up, turned over at the top, and already on their way down again.
      const calf = [[-0.44, 0.078], [-0.34, 0.083], [-0.26, 0.098], [-0.2, 0.103], [-0.15, 0.101]], sock = (y0, y1, off, n = 26, slump = 1) => tube(Array.from({ length: n + 1 }, (_, i) => { const y = y0 + ((y1 - y0) * i) / n; return [at(calf, y)[0] + off + slump * 0.0055 * Math.sin(y * 150) * ss(-0.29, -0.38, y), y]; }), { deep: 1.05, seg: 32 });
      add(knee, sock(-0.44, -0.16, 0), white, 0, 0, -0.01); add(knee, tube([[0.103, -0.206], [0.111, -0.202], [0.113, -0.182], [0.111, -0.16], [0.105, -0.151], [0.088, -0.153]], { deep: 1.05, seg: 32 }), white, 0, 0, -0.01);
      for (const y of [-0.232, -0.262]) add(knee, sock(y - 0.0085, y + 0.0085, 0.0022, 4, 0), orange, 0, 0, -0.01);
      // High tops: canvas, laced to the top, rubber at the toe, gum underneath.
      const ankle = new THREE.Group(); ankle.position.y = -0.45; knee.add(ankle);
      add(ankle, tube([[0.106, -0.05], [0.107, 0.0], [0.105, 0.05], [0.104, 0.095]], { seg: 36 }), shoe); add(ankle, tube([[0.103, 0.088], [0.111, 0.091], [0.114, 0.1], [0.11, 0.11], [0.098, 0.112]], { seg: 36 }), white);
      const top = seam((t) => [Math.sin(t * 6.283) * 0.1055, 0.078, Math.cos(t * 6.283) * 0.1055], (t) => [Math.sin(t * 6.283), 0, Math.cos(t * 6.283)], 60, true); add(ankle, stitching(top, { closed: true }), thread);
      const flat = (g, y) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < y) P.setY(i, y); return g; };   // (it stops at the sole)
      add(ankle, flat(ball(0.1, 1.16, 0.9, 1.95, 28).translate(0, -0.012, 0.1), -0.06), shoe); const slab = (h, k, y, m) => { const g = new THREE.CylinderGeometry(0.104 * k, 0.107 * k, h, 36); g.scale(1.12, 1, 1.88); g.translate(0, y, 0.095); return add(ankle, g, m); }; slab(0.034, 1, -0.05, rubber); slab(0.008, 1.012, -0.05, orange); slab(0.012, 1.004, -0.073, tyre);
      { const heel = add(ankle, new THREE.CapsuleGeometry(0.014, 0.09, 6, 12), orange, 0, 0.022, -0.106); heel.scale.set(1.2, 1, 0.45); }
      // The tongue, and the laces across it (over: a spot on top of his foot, and so far above it).
      const over = (x, z, up = 0) => { const n = new THREE.Vector3(x / 0.0135, 0, (z - 0.1) / 0.038), y = 0.09 * Math.sqrt(Math.max(0, 1 - (x / 0.116) ** 2 - ((z - 0.1) / 0.195) ** 2)); n.y = y / 0.0081; n.normalize(); return { n, p: [x + n.x * up, y - 0.012 + n.y * up, z + n.z * up] }; };
      add(ankle, shell((u, a) => over(a, 0.1 + 0.125 * u, 0.0035 * Math.sqrt(Math.max(0, 1 - (a / 0.03) ** 2))).p, { rows: 14, seg: 14, from: 0.03, wide: -0.06 }), orange);
      const rows = [0.122, 0.145, 0.168, 0.191, 0.213], hole = new THREE.TorusGeometry(0.0062, 0.0026, 4, 10), out = new THREE.Vector3(0, 0, 1);
      for (const k of [-1, 1]) { rows.forEach((z, i) => { const { n, p } = over(k * 0.037, z, 0.001); add(ankle, hole, steel, ...p).quaternion.setFromUnitVectors(out, n); if (i < 4) add(ankle, cord([over(k * 0.037, z, 0.001).p, over(k * 0.024, z + 0.004, 0.0075).p, over(0, z + 0.0115, k > 0 ? 0.0125 : 0.0085).p, over(-k * 0.024, z + 0.019, 0.0075).p, over(-k * 0.037, z + 0.023, 0.001).p], 0.0056, 8), string); });
        add(ankle, stitching(seam((t) => over(k * 0.05, 0.1 + 0.125 * t).p, (t) => over(k * 0.05, 0.1 + 0.125 * t).n.toArray(), 24)), thread);
        const y = (x, z, up) => over(k * x, z, up).p; add(ankle, cord([y(0, 0.128, 0.016), y(0.026, 0.12, 0.03), y(0.06, 0.128, 0.024), y(0.062, 0.15, 0.018), y(0.03, 0.146, 0.02), y(0, 0.132, 0.017)], 0.0056, 14), string); add(ankle, cord([y(0, 0.13, 0.016), y(0.018, 0.156, 0.022), y(0.046, 0.176, 0.012), y(0.06, 0.196, 0.008)], 0.0056, 8), string); }
      add(ankle, ball(0.0105), string, ...over(0, 0.13, 0.017).p);
      { const o = new THREE.Group(); o.position.set(s * 0.106, 0.036, -0.004); o.rotation.y = (s * Math.PI) / 2; ankle.add(o); add(o, new THREE.CylinderGeometry(0.031, 0.031, 0.006, 28).rotateX(Math.PI / 2), rubber); add(o, new THREE.CircleGeometry(0.0295, 28), CREST(), 0, 0, 0.0036); }
      const toes = new THREE.Group(); toes.position.set(0, -0.03, 0.27); ankle.add(toes); add(toes, flat(ball(0.1, 1.12, 0.62, 0.9), -0.035), rubber, 0, 0.0, 0.012);
      const tip = (h, k, y, m) => { const g = new THREE.CylinderGeometry(0.104 * k, 0.107 * k, h, 32); g.scale(1.1, 1, 0.88); return add(toes, g, m, 0, y, 0.012); }; tip(0.034, 1, -0.02, rubber); tip(0.008, 1.015, -0.02, orange); tip(0.012, 1.004, -0.043, tyre);
      for (let i = 0; i < 3; i++) { const y = 0.03 - i * 0.0085, k = Math.sqrt(1 - (y / 0.062) ** 2), o = add(toes, new THREE.TorusGeometry(0.1, 0.0036, 6, 26, Math.PI * 0.6).rotateZ(Math.PI * 0.2).rotateX(Math.PI / 2), ridge, 0, y, 0.012); o.scale.set(1.12 * k, 1, 0.9 * k); }
      const clumps = footClumps(); ankle.add(clumps); return { hip, knee, ankle, toes, side: s, clumps, toe: 0 };
    });
    joined(this.root, new Set([vest, panel, shorts, stripe, white, orange, towel, towelling, string, thread, blue, shoe, rubber, tyre, ridge, steel, pit]));
  }
  sticking() {
    const { head, torso } = this;
    return [[head, 0.02, 0.56, 0.0, 0.11, 0.15], [head, -0.1, 0.55, 0.1, 0.07, 0.5], [head, 0.07, 0.05, 0.2, 0.045, 0.75], [torso, -0.33, 0.72, 0.0, 0.12, 0.25], [torso, 0.34, 0.71, -0.03, 0.11, 0.4], [torso, 0.15, 0.55, 0.3, 0.11, 0.35], [torso, -0.12, 0.14, 0.2, 0.09, 0.65], [torso, 0.16, 0.62, -0.28, 0.12, 0.5], [torso, -0.12, 0.05, -0.2, 0.09, 0.85],
      ...this.arms.map((arm, i) => [arm.elbow, 0, -0.15, 0.09, 0.07, 0.45 + i * 0.3]), ...this.legs.map((leg, i) => [leg.knee, 0, -0.05, 0.1, 0.08, 0.3 + i * 0.35])];
  }
  setNight(on) { for (const m of this.skinMats) m.emissive.set(on ? '#0d2a18' : '#000000'); }
  // Nothing on him so much as wobbles, except the whistle.
  secondary(dt, apparent) { super.secondary(dt, apparent); const [a, b] = this.ears; for (const e of this.ears) e.pivot.rotation.set(0, e.side * 0.5, 0); this.whistle.rotation.set(-Math.max(-0.1, (a.b + b.b) * 0.6), 0, (b.b - a.b) * 0.5); }
}
