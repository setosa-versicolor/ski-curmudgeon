// The curmudgeons as friends see them: built like the Hoos (hoobody.js), one light mesh each, so seven of them racing cost no more than
// the Hoos did, and ski, hop, sit and fall as they do. In shape and colours, the same as they are close to (character.js, gert.js, duke.js, mort.js, pip.js, bruno.js, olga.js).
// Two of the same? Their skis and their numbers tell them apart.
import * as THREE from 'three/webgpu';
import { Hoo } from './hoo.js';
import { HooRag } from './hoorag.js';
import { taperTube, fuzzTex, knitTex, stripeTex, checkTex, mineTex } from './hoobody.js';
import { castOf } from './cast.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Tufts of fur all over a body's outline (n of them), hanging down it.
function tufts(c, n, colours, len, r) {
  const { m, rig } = c, mats = colours.map((q) => c.mat({ map: fuzzTex(q), roughness: 1 }));
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, y = m.T * (0.02 + 0.84 * ((i + 0.5) / n)), R = m.rAt(y) + 0.004; if (Math.abs(Math.sin(a)) * R < 0.21 && y > m.T * 0.2 && y < m.T * 0.84) continue;   // (not through the number)
    const g = new THREE.ConeGeometry(r, len, 5); g.translate(0, -len * 0.42, 0);
    const o = c.mesh(g, mats[i % mats.length], rig.torso); o.position.set(Math.sin(a) * R, y, Math.cos(a) * R); o.rotation.set(-0.34, a, 0, 'YXZ');
  }
}
// Pointed bits standing on a head: from (elevation, round) outward.
function spikes(c, list, mats, len, r) {
  const R = c.m.headR; list.forEach(([up, a], i) => { const d = V(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)), o = c.mesh(new THREE.ConeGeometry(r, len, 5), mats[i % mats.length], c.rig.head); o.position.copy(d).multiplyScalar(R * 0.95 + len * 0.36).add(V(0, R * 0.81, 0)); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.addScaledVector(V(0, 1, -0.4), 0.35).normalize()); });
}
const tusk = (c, x, y, z, len) => { c.mesh(new THREE.ConeGeometry(len * 0.24, len, 6), c.mat({ color: '#f4ead0', roughness: 0.4 }), c.rig.head).position.set(x, y, z); };

const LOOKS = {
  chuck: {
    body: { height: 1.34, girth: 0.94, shape: 'pear', head: 1.02 }, skin: '#5f9a36', eyes: '#a86a1c', brow: '#33501c', cheek: '#5f9a36', grump: true, pitch: 0.7,
    outfit: {
      top: [(c) => { const fur = c.mat({ map: fuzzTex('#5a9433'), roughness: 1 }); c.rig.belly = c.outline(0.004, fur); c.sleeves(fur, fur); tufts(c, 64, ['#4c8229', '#6fae40', '#5f9e35'], 0.13, 0.038); }],
      legs: [(c) => c.legSleeves(c.mat({ map: fuzzTex('#548c2f'), roughness: 1 }), 1.35)],
      feet: [(c) => { const m = c.mat({ color: '#477a28', roughness: 0.8 }); for (const l of c.person.legs) { const f = c.mesh(new THREE.SphereGeometry(0.08, 10, 7), m, l.ankle); f.scale.set(0.95, 0.55, 1.8); f.position.set(0, -0.02, 0.07); for (const t of [-1, 0, 1]) c.mesh(new THREE.SphereGeometry(0.03, 8, 6), m, l.ankle).position.set(t * 0.042, -0.03, 0.2); } }],
      hands: ['gloves', { color: '#477a28' }], neck: ['scarf', { a: '#e0a526', b: '#7b2d5e' }],
      hair: [(c) => { const m = ['#4c8229', '#6fae40', '#5f9e35'].map((q) => c.mat({ map: fuzzTex(q), roughness: 1 })), list = []; for (let i = 0; i < 16; i++) list.push([0.75 + 0.8 * (i / 16), 1.1 + i * 2.4]); spikes(c, list, m, 0.17, 0.035); }],
      face: [(c) => {
        const { rig, m } = c, R = m.headR, skin = c.mat({ map: fuzzTex('#5f9a36'), roughness: 1 }), pink = c.mat({ color: '#c98a80', roughness: 0.7 }), H = rig.head;
        for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * R * 0.86, R * 1.2, -0.02); e.rotation.set(-0.15, 0, -s * 1.15); H.add(e); const o = c.mesh(new THREE.SphereGeometry(1, 10, 8), skin, e); o.scale.set(0.085, 0.17, 0.03); o.position.y = 0.13; const q = c.mesh(new THREE.SphereGeometry(1, 10, 8), pink, e); q.scale.set(0.055, 0.125, 0.014); q.position.set(0, 0.135, 0.023); }
        const mz = c.mesh(new THREE.SphereGeometry(R * 0.55, 12, 8), c.mat({ color: '#6fae42', roughness: 0.9 }), H); mz.scale.set(1.2, 0.62, 0.7); mz.position.set(0, R * 0.46, R * 0.66);
        c.mesh(new THREE.SphereGeometry(R * 0.23, 10, 8), c.mat({ color: '#b5564a', roughness: 0.45 }), H).position.set(0, R * 0.74, R * 1.04); tusk(c, 0.035, R * 0.4, R * 1.03, 0.05);
        for (const e of c.person.eyes) { e.brow.scale.set(2.1, 1.35, 1.8); e.browY = R * 1.3; } c.person.browMax = 0.2;
      }],
    },
  },
  duke: {
    body: { height: 1.22, girth: 1.42, shape: 'vee', head: 1.06, arm: 1.5, leg: 1.35 }, skin: '#2f7a3e', eyes: '#7a5524', brow: '#7a3614', cheek: '#2f7a3e', grump: true, pitch: 0.6,
    outfit: {
      top: [(c) => {
        const { m, rig, person } = c, skin = c.mat({ map: fuzzTex('#2f7a3e'), roughness: 0.9 }), vest = c.mat({ color: '#ef7a1a', roughness: 0.85 }), white = c.mat({ color: '#f3f0e6', roughness: 0.8 }), navy = c.mat({ color: '#2a3557', roughness: 0.7 });
        rig.belly = c.outline(0.004, vest); c.sleeves(skin, white);
        for (const a of person.arms) { c.mesh(new THREE.SphereGeometry(m.armR * 1.75, 12, 9), skin, a.shoulder).scale.set(1, 1.05, 1); const b = c.mesh(new THREE.SphereGeometry(m.armR * 1.28, 10, 8), skin, a.shoulder); b.scale.set(0.95, 1.5, 1.05); b.position.set(0, -m.upperArm * 0.56, 0.012); const f = c.mesh(new THREE.SphereGeometry(m.armR * 1.2, 10, 8), skin, a.elbow); f.scale.set(1, 1.6, 1); f.position.y = -m.foreArm * 0.34; }
        // (His shoulders are bare above the vest: a yoke of him, laid over it, and its piping.)
        const yoke = m.prof.filter(([, v]) => v > 0.8).map(([r, v]) => new THREE.Vector2(r ? r * m.R + 0.012 : 0, v * m.T)); yoke.unshift(new THREE.Vector2(m.rAt(m.T * 0.8) + 0.012, m.T * 0.8)); c.mesh(new THREE.LatheGeometry(yoke, 24), skin, rig.torso);
        const pipe = c.mesh(new THREE.TorusGeometry(m.rAt(m.T * 0.8) + 0.01, 0.014, 6, 26), white, rig.torso); pipe.rotation.x = Math.PI / 2; pipe.position.y = m.T * 0.8;
        const sh = m.prof.filter(([, v]) => v < 0.15).map(([r, v]) => new THREE.Vector2(r ? r * m.R + 0.026 : 0, v * m.T)); c.mesh(new THREE.LatheGeometry(sh, 24), navy, rig.torso); const w = c.mesh(new THREE.TorusGeometry(m.rAt(m.T * 0.06) + 0.02, 0.015, 6, 24), white, rig.torso); w.rotation.x = Math.PI / 2; w.position.y = m.T * 0.06;
      }],
      legs: [(c) => { const { m, person } = c; c.legSleeves(c.mat({ map: fuzzTex('#2f7a3e'), roughness: 0.9 }), 1.35); const navy = c.mat({ color: '#2a3557', roughness: 0.7 }), sock = c.mat({ map: knitTex('#f3f0e6'), roughness: 1 }), orange = c.mat({ color: '#ef7a1a', roughness: 0.9 }); for (const l of person.legs) { c.mesh(new THREE.CylinderGeometry(m.legR * 1.6, m.legR * 1.85, m.thigh * 0.66, 14), navy, l.hip).position.y = -m.thigh * 0.24; c.mesh(new THREE.CylinderGeometry(m.legR * 1.6, m.legR * 1.4, m.shin * 0.66, 14), sock, l.knee).position.y = -m.shin * 0.62; const o = c.mesh(new THREE.TorusGeometry(m.legR * 1.58, 0.011, 6, 18), orange, l.knee); o.rotation.x = Math.PI / 2; o.position.y = -m.shin * 0.4; } }],
      feet: ['shiny', { color: '#23262e' }], hands: ['gloves', { color: '#2b7039' }],
      hair: [(c) => {
        const R = c.m.headR, H = c.rig.head, hair = c.mat({ map: fuzzTex('#8a4218'), roughness: 1 }), fade = c.mat({ map: fuzzTex('#5f5a28'), roughness: 1 });
        // The flat top: a drum with four sides, wider at the top; the fade, a band under it.
        const top = c.mesh(new THREE.CylinderGeometry(R * 1.3, R * 1.16, R * 1.05, 4, 1).rotateY(Math.PI / 4), hair, H); top.position.set(0, R * 1.93, -R * 0.08); const band = c.mesh(new THREE.SphereGeometry(R * 1.035, 18, 8, 0, Math.PI * 2, Math.PI * 0.26, Math.PI * 0.2), fade, H); band.position.set(0, R * 0.81, -R * 0.06); band.rotation.x = -0.3;
      }],
      face: [(c) => {
        const { rig, m } = c, R = m.headR, H = rig.head, skin = c.mat({ color: '#2f7a3e', roughness: 0.7 }), red = c.mat({ color: '#c8202a', roughness: 0.7 }), steel = c.mat({ color: '#e3e7ea', roughness: 0.3 });
        const jaw = c.mesh(new THREE.SphereGeometry(R, 16, 10), skin, H); jaw.scale.set(1.02, 0.56, 0.94); jaw.position.set(0, R * 0.34, R * 0.02); const chin = c.mesh(new THREE.SphereGeometry(R * 0.42, 12, 8), skin, H); chin.scale.set(1.2, 0.66, 0.7); chin.position.set(0, R * 0.12, R * 0.74); const neck = c.mesh(new THREE.CylinderGeometry(R * 0.68, R * 0.86, m.neck + 0.12, 14), skin, H); neck.position.y = -m.neck * 0.45;
        for (const s of [-1, 1]) { const e = c.mesh(new THREE.SphereGeometry(R * 0.2, 8, 7), skin, H); e.scale.set(0.5, 1.1, 0.9); e.position.set(s * R * 1.0, R * 0.86, -0.01); tusk(c, s * R * 0.24, R * 0.48, R * 1.0, 0.045); }
        c.mesh(new THREE.SphereGeometry(R * 0.19, 10, 7), c.mat({ color: '#96604a', roughness: 0.5 }), H).position.set(0.004, R * 0.76, R * 0.98);
        for (const e of c.person.eyes) { e.brow.scale.set(2.3, 1.7, 2); e.browY = R * 1.28; } c.person.browMax = 0.05;
        const pts = [-1, -0.5, 0, 0.5, 1].map((t) => { const y = m.T * (0.52 + 0.42 * Math.abs(t)), r = m.rAt(y) + 0.024, a = t * 0.7; return V(Math.sin(a) * r, y, Math.cos(a) * r); }); c.mesh(taperTube(pts, 0.008, 0.008, 5), red, rig.torso); c.mesh(new THREE.SphereGeometry(0.03, 8, 6), steel, rig.torso).position.set(0, pts[2].y - 0.01, pts[2].z + 0.008);
      }],
    },
  },
  mort: {
    body: { height: 1.62, girth: 0.66, shape: 'slim', head: 0.8, arm: 0.86, leg: 0.9 }, skin: '#9dbb76', eyes: '#6b8a90', brow: '#6d6458', cheek: '#9dbb76', grump: true, pitch: 0.82,
    outfit: {
      top: [(c) => {
        const { m, rig } = c, cream = c.mat({ color: '#f1e8d2', roughness: 0.9 }), blue = c.mat({ map: knitTex('#35609a'), roughness: 1 }); rig.belly = c.outline(0.006, c.mat({ map: stripeTex('#35609a', '#f1e8d2', 9), roughness: 0.95 })); c.sleeves(c.mat({ map: stripeTex('#35609a', '#f1e8d2', 5), roughness: 0.95 }), cream); c.frontButtons([0.8, 0.6, 0.4, 0.2], '#e9e0c4', 0.018);
        const flap = c.mesh(new THREE.CylinderGeometry(m.rAt(m.T * 0.3) + 0.02, m.rAt(m.T * 0.04) + 0.02, m.T * 0.28, 10, 1, true, Math.PI - 0.7, 1.4), blue, rig.torso); flap.position.y = m.T * 0.17; for (const s of [-1, 1]) { const y = m.T * 0.28, r = m.rAt(y) + 0.03, a = Math.PI + s * 0.52; c.mesh(new THREE.SphereGeometry(0.018, 8, 6), cream, rig.torso).position.set(Math.sin(a) * r, y - (s > 0 ? 0 : 0.01), Math.cos(a) * r); }
      }],
      legs: [(c) => c.legSleeves(c.mat({ map: stripeTex('#35609a', '#f1e8d2', 6), roughness: 0.95 }), 1.2)],
      feet: ['shiny', { color: '#8c2f3c' }], hands: ['gloves', { color: '#9dbb76' }],
      face: [(c) => {
        const { rig, m } = c, R = m.headR, H = rig.head, skin = c.mat({ color: '#9dbb76', roughness: 0.7 }), pale = c.mat({ color: '#b3cb8d', roughness: 0.7 }), hair = c.mat({ map: fuzzTex('#6d6458'), roughness: 1 }), pink = c.mat({ color: '#c79a8c', roughness: 0.7 });
        // The rest of his head: a good deal more of it, above and below.
        const dome = c.mesh(new THREE.SphereGeometry(R, 16, 12), pale, H); dome.scale.set(0.93, 1.15, 0.92); dome.position.set(0, R * 1.4, -R * 0.06); const jaw = c.mesh(new THREE.CylinderGeometry(R * 0.86, R * 0.42, R * 1.35, 14), skin, H); jaw.scale.z = 0.9; jaw.position.set(0, R * 0.1, R * 0.12); c.mesh(new THREE.SphereGeometry(R * 0.44, 10, 8), skin, H).position.set(0, -R * 0.56, R * 0.16);
        c.mesh(taperTube([V(0, R * 0.98, R * 0.9), V(0, R * 0.66, R * 1.16), V(0, R * 0.36, R * 1.24)], R * 0.1, R * 0.17, 7), skin, H); c.mesh(new THREE.SphereGeometry(R * 0.2, 10, 8), c.mat({ color: '#c08a80', roughness: 0.5 }), H).position.set(0, R * 0.32, R * 1.24);
        for (const s of [-1, 1]) {
          const e = new THREE.Group(); e.position.set(s * R * 0.86, R * 1.02, -0.02); e.rotation.set(0.1, 0, -s * 2.6); H.add(e); const o = c.mesh(new THREE.ConeGeometry(0.052, 0.26, 10), skin, e); o.scale.z = 0.4; o.position.y = 0.11; const q = c.mesh(new THREE.ConeGeometry(0.033, 0.18, 8), pink, e); q.scale.z = 0.3; q.position.set(0, 0.095, 0.015);
          c.mesh(taperTube([V(0, R * 0.1, R * 1.04), V(s * R * 0.32, R * 0.02, R * 0.98), V(s * R * 0.62, -R * 0.26, R * 0.8)], R * 0.12, R * 0.03, 6), hair, H);
          const bag = c.mesh(new THREE.SphereGeometry(R * 0.24, 8, 6), c.mat({ color: '#7f8f78', roughness: 0.8 }), H); bag.scale.set(1.1, 0.42, 0.5); bag.position.set(s * R * 0.38, R * 0.68, R * 0.82);
        }
        const lock = [-0.9, -0.45, 0, 0.45, 0.85].map((x) => V(x * R * 0.9, R * (1.4 + 1.17 * Math.sqrt(1 - x * x * 0.86)), R * 0.2)); for (const dz of [-0.16, 0, 0.16]) c.mesh(taperTube(lock.map((p) => p.clone().add(V(0, 0, dz * R))), 0.014, 0.005, 5), hair, H);
        for (const e of c.person.eyes) { e.brow.scale.set(1.7, 1.2, 1.6); e.browY = R * 1.34; } c.person.browMax = 0.3;
      }],
    },
  },
  pip: {
    body: { height: 0.5, girth: 0.94, shape: 'round', head: 0.98, arm: 1.6, leg: 1.6 }, skin: '#9fdc2c', eyes: '#ee7414', brow: '#5f9a14', cheek: '#f0704e', grump: true, pitch: 1.75,
    outfit: {
      top: [(c) => {
        const { m, rig, person } = c, suit = c.mat({ color: '#e8407f', roughness: 0.5 }), seam = c.mat({ color: '#a3205a', roughness: 0.8 }), teal = c.mat({ color: '#12a9ad', roughness: 0.8 }), strap = c.mat({ color: '#ffcb2b', roughness: 0.8 }), fluff = c.mat({ map: fuzzTex('#ffc2d8'), roughness: 1 });
        person.armOut = 0.95; person.gearK = 0.6; rig.belly = c.outline(0.004, seam); c.sleeves(seam, fluff);
        // Puffs: a roll of it, and a roll, and a roll.
        const roll = (R, r, parent, y, mt = suit, tall = 1) => { const o = c.mesh(new THREE.TorusGeometry(R, r, 6, R > 0.1 ? 22 : 12), mt, parent); o.rotation.x = Math.PI / 2; o.scale.z = tall; o.position.y = y; return o; };
        for (let i = 0; i < 6; i++) { const y = m.T * (0.02 + 0.155 * i), r = 0.038; roll(Math.max(0.05, m.rAt(y) - 0.012), r, rig.torso, y, suit, 0.92); }
        for (const a of person.arms) { for (let i = 0; i < 3; i++) roll(m.armR * 0.72, m.armR * 0.62, a.shoulder, -m.upperArm * (0.06 + 0.36 * i)); for (let i = 0; i < 2; i++) roll(m.armR * 0.66, m.armR * 0.58, a.elbow, -m.foreArm * (0.2 + 0.36 * i)); roll(m.armR * 0.95, 0.024, a.elbow, -m.foreArm + 0.012, fluff); }
        roll(m.rAt(m.T * 0.86) * 0.96, 0.042, rig.torso, m.T * 0.94, fluff);
        // The zip; the reins, and the end of them, which flaps.
        const front = [0.02, 0.25, 0.5, 0.72, 0.88].map((v) => V(0, m.T * v, m.rAt(m.T * v) + 0.03)); c.mesh(taperTube(front, 0.012, 0.012, 5), teal, rig.torso); roll(m.rAt(m.T * 0.6) + 0.026, 0.012, rig.torso, m.T * 0.6, strap, 1.7);
        for (const s of [-1, 1]) for (const back of [0, Math.PI]) c.mesh(taperTube([0.6, 0.76, 0.92].map((v) => { const r = m.rAt(m.T * v) + 0.034, a = back + s * 0.5; return V(Math.sin(a) * r, m.T * v, Math.cos(a) * r); }), 0.011, 0.011, 5), strap, rig.torso);
        const link = new THREE.Group(); link.position.set(0, m.T * 0.6, -m.rAt(m.T * 0.6) - 0.035); link.rotation.x = 0.35; rig.torso.add(link); person.wobble(link); c.mesh(taperTube([V(0, 0, 0), V(0.01, -0.1, -0.07), V(-0.01, -0.2, -0.09), V(0.012, -0.3, -0.13)], 0.016, 0.013, 5), strap, link);
        c.mesh(new THREE.SphereGeometry(0.022, 9, 7), c.mat({ color: '#d59a26', roughness: 0.3 }), rig.torso).position.set(0, m.T * 0.55, m.rAt(m.T * 0.55) + 0.05);
      }],
      legs: [(c) => { const { m, person } = c, suit = c.mat({ color: '#e8407f', roughness: 0.5 }), teal = c.mat({ color: '#12a9ad', roughness: 0.6 }), fluff = c.mat({ map: fuzzTex('#ffc2d8'), roughness: 1 }); c.legSleeves(c.mat({ color: '#a3205a', roughness: 0.8 }), 1.1); for (const l of person.legs) { for (const y of [0.1, 0.62]) { const o = c.mesh(new THREE.TorusGeometry(m.legR * 0.8, m.legR * 0.62, 7, 16), suit, l.hip); o.rotation.x = Math.PI / 2; o.position.y = -m.thigh * y; } const b = c.mesh(new THREE.CylinderGeometry(m.legR * 1.4, m.legR * 1.5, m.shin * 0.75, 14), teal, l.knee); b.position.y = -m.shin * 0.72; const f = c.mesh(new THREE.TorusGeometry(m.legR * 1.28, 0.024, 6, 16), fluff, l.knee); f.rotation.x = Math.PI / 2; f.position.y = -m.shin * 0.32; } }],
      feet: ['shiny', { color: '#12a9ad' }], hands: ['mittens', { color: '#12a9ad' }],
      hair: [(c) => {
        const { rig, m, person } = c, R = m.headR, H = rig.head, knit = c.mat({ map: stripeTex('#ffcb2b', '#fff3d6', 4), roughness: 1 }), brim = c.mat({ map: knitTex('#ffcb2b'), roughness: 1 }), yarn = c.mat({ map: fuzzTex('#17b3b4'), roughness: 1 }), dark = c.mat({ map: fuzzTex('#0d8c92'), roughness: 1 });
        // The hat, down to her eyes. The bobble's on a wobble.
        const hat = new THREE.Group(); hat.position.set(0, R * 0.98, -R * 0.02); hat.rotation.x = -0.2; H.add(hat); const pts = [[1.13, 0], [1.14, 0.25], [1.08, 0.6], [0.93, 0.95], [0.66, 1.24], [0.34, 1.4], [0, 1.45]].map(([r, y]) => new THREE.Vector2(r * R, y * R)); c.mesh(new THREE.LatheGeometry(pts, 26), knit, hat);
        const b = c.mesh(new THREE.TorusGeometry(R * 1.1, R * 0.17, 8, 28), brim, hat); b.rotation.x = Math.PI / 2; b.scale.z = 1.5; b.position.y = R * 0.1;
        const link = new THREE.Group(); link.position.y = R * 1.36; hat.add(link); person.wobble(link); c.mesh(new THREE.SphereGeometry(R * 0.44, 12, 9), dark, link).position.y = R * 0.36; for (let i = 0; i < 28; i++) { const y = 1 - (2 * (i + 0.5)) / 28, a = i * 2.39996, q = Math.sqrt(1 - y * y), d = V(Math.sin(a) * q, y, Math.cos(a) * q), o = c.mesh(new THREE.ConeGeometry(R * 0.13, R * 0.3, 5), i % 3 ? yarn : dark, link); o.position.copy(d).multiplyScalar(R * 0.5).add(V(0, R * 0.36, 0)); o.quaternion.setFromUnitVectors(V(0, 1, 0), d); }
      }],
      face: [(c) => {
        const { rig, m } = c, R = m.headR, H = rig.head, skin = c.mat({ map: fuzzTex('#9fdc2c'), roughness: 1 }), pink = c.mat({ color: '#e88a78', roughness: 0.7 });
        const jaw = c.mesh(new THREE.SphereGeometry(R, 16, 10), skin, H); jaw.scale.set(1.06, 0.62, 0.95); jaw.position.y = R * 0.46;
        for (const s of [-1, 1]) {
          const ch = c.mesh(new THREE.SphereGeometry(R * 0.36, 10, 8), skin, H); ch.position.set(s * R * 0.62, R * 0.5, R * 0.62);
          const e = new THREE.Group(); e.position.set(s * R * 0.92, R * 0.68, -0.02); e.rotation.set(-0.1, 0, -s * 1.62); H.add(e); const o = c.mesh(new THREE.ConeGeometry(0.066, 0.24, 10), skin, e); o.scale.z = 0.4; o.position.y = 0.1; const q = c.mesh(new THREE.ConeGeometry(0.04, 0.17, 8), pink, e); q.scale.z = 0.3; q.position.set(0, 0.085, 0.02);
        }
        tusk(c, -R * 0.2, R * 0.46, R * 1.02, 0.046); tusk(c, R * 0.2, R * 0.43, R * 1.02, 0.028); c.mesh(new THREE.SphereGeometry(R * 0.15, 10, 7), c.mat({ color: '#f0603f', roughness: 0.45 }), H).position.set(0, R * 0.74, R * 1.02);
        for (const e of c.person.eyes) { e.brow.scale.set(1.9, 1.3, 1.6); e.browY = R * 1.16; } c.person.browMax = -0.2;
      }],
    },
  },
  bruno: {
    body: { height: 1.7, girth: 2.15, shape: 'pear', head: 0.86, arm: 1.55, leg: 2.0 }, skin: '#2f7350', eyes: '#c9952a', brow: '#d0641c', cheek: '#c4685c', grump: true, pitch: 0.5, bib: [0.0, 0.36],
    outfit: {
      top: [(c) => {
        const { m, rig, person } = c, shirt = c.mat({ map: checkTex('#c22a25', '#1d1a20', 13, 7), roughness: 0.95 }), roll = c.mat({ map: checkTex('#c22a25', '#1d1a20', 5, 1), roughness: 0.95 }), skin = c.mat({ map: fuzzTex('#2f7350'), roughness: 0.9 }), cords = c.mat({ color: '#6b4a2e', roughness: 0.95 }), brace = c.mat({ color: '#f0b429', roughness: 0.8 }), wood = c.mat({ color: '#e0ad66', roughness: 0.6 }), rope = c.mat({ color: '#d9bd86', roughness: 0.95 }), teal = c.mat({ map: knitTex('#1f8f9c'), roughness: 1 });
        person.armOut = 0.62; rig.belly = c.outline(0.006, shirt); c.sleeves(c.mat({ map: checkTex('#c22a25', '#1d1a20', 4, 3), roughness: 0.95 }), skin);
        for (const a of person.arms) { const f = c.mesh(new THREE.CylinderGeometry(m.armR * 1.14, m.armR * 1.02, m.foreArm * 0.74, 14), skin, a.elbow); f.position.y = -m.foreArm * 0.62; const o = c.mesh(new THREE.CylinderGeometry(m.armR * 1.34, m.armR * 1.34, m.foreArm * 0.26, 16), roll, a.elbow); o.position.y = -m.foreArm * 0.13; }
        // The seat of his trousers, the top of them, and the braces that hold them up.
        const on = (y, a, off) => { const r = m.rAt(m.T * y) + off; return V(Math.sin(a) * r, m.T * y, Math.cos(a) * r); }, seat = m.prof.filter(([, v]) => v < 0.1).map(([r, v]) => new THREE.Vector2(r ? r * m.R + 0.022 : 0, v * m.T)); c.mesh(new THREE.LatheGeometry(seat, 24), cords, rig.torso); const w = c.mesh(new THREE.TorusGeometry(m.rAt(m.T * 0.07) + 0.014, 0.018, 6, 26), cords, rig.torso); w.rotation.x = Math.PI / 2; w.position.y = m.T * 0.07;
        for (const s of [-1, 1]) for (const back of [0, Math.PI]) c.mesh(taperTube([0.06, 0.24, 0.42, 0.6, 0.78, 0.9].map((y) => on(y, back + s * (0.62 + 0.25 * y * y), 0.012)), 0.018, 0.018, 5), brace, rig.torso);
        // And the chair. His number goes on that, behind.
        const chair = new THREE.Group(), y0 = m.T * 0.2, box = (x, y, z, w, h, d, mt = wood) => { const o = c.mesh(new THREE.BoxGeometry(w, h, d), mt, chair); o.position.set(x, y, z); return o; }; chair.position.set(0, y0, -m.rAt(y0) - 0.04); chair.rotation.x = 0.3; rig.torso.add(chair);
        for (const s of [-1, 1]) { box(s * 0.135, 0.09, 0, 0.03, 0.58, 0.03); box(s * 0.14, -0.095, -0.24, 0.03, 0.22, 0.03); box(s * 0.138, -0.11, -0.12, 0.018, 0.018, 0.22); c.mesh(new THREE.SphereGeometry(0.021, 8, 6), wood, chair).position.set(s * 0.135, 0.39, 0); }
        box(0, 0.02, -0.125, 0.32, 0.028, 0.27); box(0, 0.14, 0, 0.25, 0.034, 0.014); box(0, 0.21, 0, 0.25, 0.034, 0.014); box(0, 0.32, 0, 0.26, 0.105, 0.014); const sign = c.mesh(new THREE.PlaneGeometry(0.24, 0.1), c.mat({ map: mineTex('#e0ad66', '#35160a'), roughness: 0.8 }), chair); sign.position.set(0, 0.32, -0.009); sign.rotation.y = Math.PI;
        const pad = c.mesh(new THREE.SphereGeometry(0.13, 14, 8), teal, chair); pad.scale.set(1.05, 0.24, 0.86); pad.position.set(0, 0.052, -0.125); if (c.bib) { const o = c.mesh(new THREE.PlaneGeometry(0.21, 0.19), c.bib, chair); o.position.set(0, -0.105, -0.262); o.rotation.y = Math.PI; }
        for (const y of [0.3, 0.56]) { const o = c.mesh(new THREE.TorusGeometry(m.rAt(m.T * y) + 0.02, 0.0105, 5, 28), rope, rig.torso); o.rotation.x = Math.PI / 2 + 0.06; o.position.y = m.T * y; }
      }],
      legs: [(c) => { const { m, person } = c, cords = c.mat({ color: '#6b4a2e', roughness: 0.95 }), wool = c.mat({ map: knitTex('#f3ead2'), roughness: 1 }), red = c.mat({ color: '#c22a25', roughness: 0.9 }); c.legSleeves(cords, 1.3); for (const l of person.legs) { c.mesh(new THREE.CylinderGeometry(m.legR * 1.7, m.legR * 1.5, m.thigh, 14), cords, l.hip).position.y = -m.thigh * 0.45; c.mesh(new THREE.CylinderGeometry(m.legR * 1.5, m.legR * 1.4, m.shin * 0.5, 14), cords, l.knee).position.y = -m.shin * 0.16; c.mesh(new THREE.CylinderGeometry(m.legR * 1.58, m.legR * 1.58, m.shin * 0.16, 14), cords, l.knee).position.y = -m.shin * 0.42; for (const [y, mt] of [[0.58, red], [0.7, wool]]) { const o = c.mesh(new THREE.TorusGeometry(m.legR * 1.2, 0.022, 6, 16), mt, l.knee); o.rotation.x = Math.PI / 2; o.position.y = -m.shin * y; } } }],
      feet: ['shiny', { color: '#a9682a' }], hands: ['gloves', { color: '#2f7350' }],
      hair: [(c) => {
        const { rig, m, person } = c, R = m.headR, H = rig.head, hair = c.mat({ map: fuzzTex('#d0641c'), roughness: 1 }), deep = c.mat({ map: fuzzTex('#a84a10'), roughness: 1 }), mats = [hair, deep, hair];
        const lock = (parent, x, y, z, len, r, rx, rz, i) => { const g = new THREE.ConeGeometry(r, len, 6); g.translate(0, -len * 0.42, 0); g.rotateX(0); const o = c.mesh(g, mats[i % 3], parent); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); return o; };
        for (let i = 0; i < 13; i++) { const a = Math.PI + (i / 12 - 0.5) * 3.3; lock(H, Math.sin(a) * R * 0.94, R * (0.72 + 0.1 * (i % 2)), Math.cos(a) * R * 0.9, R * 0.85, R * 0.2, -Math.cos(a) * 0.25, Math.sin(a) * 0.25, i); }   // the fringe
        for (const x of [-0.12, 0.02, 0.14]) c.mesh(taperTube([V(x * R, R * 1.7, 0), V(x * R * 1.6, R * 1.95, 0.01), V(x * R * 3.4, R * 2.02, 0.03)], 0.008, 0.002, 4), hair, H);
        // The beard: what's on his chin, and what hangs off it, which swings.
        const bush = c.mesh(new THREE.SphereGeometry(R, 16, 10), hair, H); bush.scale.set(1.14, 0.62, 0.9); bush.position.set(0, R * 0.12, R * 0.3); for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 3.5; lock(H, Math.sin(a) * R * 1.02, R * (0.2 + 0.42 * Math.abs(i / 5 - 1)), R * 0.2 + Math.cos(a) * R * 0.86, R * 0.95, R * 0.26, -0.3 * Math.cos(a), Math.sin(a) * 0.3, i); }
        const link = new THREE.Group(); link.position.set(0, m.T * 0.82, m.rAt(m.T * 0.76) + 0.01); link.rotation.x = -0.36; rig.torso.add(link); person.wobble(link); person.gearK = 1.14; const L = m.T * 0.6; const mound = c.mesh(new THREE.SphereGeometry(1, 14, 10), hair, rig.torso); mound.scale.set(R * 1.22, R * 0.5, R * 1.05); mound.position.set(0, m.T * 0.88, m.rAt(m.T * 0.86) * 0.86); mound.rotation.x = 0.62; for (let i = 0; i < 7; i++) { const x = (i - 3) / 3; lock(rig.torso, x * R * 1.0, m.T * 0.93 - Math.abs(x) * 0.03, m.rAt(m.T * 0.86) + R * 0.14 * (1 - x * x), R * 1.0, R * 0.26, -0.85, x * 0.12, i); } const drop = c.mesh(new THREE.SphereGeometry(1, 14, 10), hair, link); drop.scale.set(R * 1.12, L * 0.6, R * 0.42); drop.position.y = -L * 0.4;
        for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) { const x = (i - 2.5 + (row % 2) * 0.4) / 2.6, k = 1 - row * row * 0.045; lock(link, x * R * 1.0 * k, -L * (0.02 + row * 0.2), R * 0.43 * Math.sqrt(Math.max(0.1, 1 - x * x * 0.8)), L * 0.4, R * 0.23, 0.1, -x * 0.1, i * 2 + row); }
        const bird = new THREE.Group(); bird.position.set(-R * 0.45, -L * 0.3, R * 0.52); link.add(bird); c.mesh(new THREE.SphereGeometry(0.03, 8, 6), c.mat({ color: '#ffdc4a', roughness: 0.8 }), bird); c.mesh(new THREE.SphereGeometry(0.025, 8, 6), c.mat({ color: '#fbfbf4', roughness: 0.8 }), bird).position.y = 0.036; c.mesh(new THREE.SphereGeometry(0.0262, 8, 4, 0, Math.PI * 2, 0, 1.2), c.mat({ color: '#3f9be0', roughness: 0.8 }), bird).position.y = 0.037; const nest = c.mesh(new THREE.TorusGeometry(0.036, 0.013, 5, 12), c.mat({ map: fuzzTex('#6a4526'), roughness: 1 }), bird); nest.rotation.x = Math.PI / 2; nest.position.y = -0.016;
      }],
      face: [(c) => {
        const { rig, m } = c, R = m.headR, H = rig.head, hair = c.mat({ map: fuzzTex('#dc7426'), roughness: 1 }), rosy = c.mat({ color: '#cf6a52', roughness: 0.5 });
        const n = c.mesh(new THREE.SphereGeometry(R * 0.3, 12, 9), rosy, H); n.scale.set(1.15, 0.9, 1); n.position.set(0, R * 0.74, R * 1.08);
        for (const s of [-1, 1]) { c.mesh(taperTube([V(0, R * 0.5, R * 1.1), V(s * R * 0.4, R * 0.4, R * 1.12), V(s * R * 0.86, R * 0.26, R * 0.88), V(s * R * 1.16, R * 0.5, R * 0.7)], R * 0.24, R * 0.05, 8), hair, H); tusk(c, s * R * 0.3, R * 0.2, R * 1.3, 0.05); }
        for (const e of c.person.eyes) { e.brow.scale.set(2.9, 1.5, 2.6); e.browY = R * 1.36; } c.person.browMax = 0.05;
      }],
    },
  },
  olga: {
    body: { height: 1.26, girth: 1.42, shape: 'block', head: 1.06, arm: 1.32, leg: 1.4 }, skin: '#17807c', eyes: '#4fa8d8', brow: '#ffd265', cheek: '#17807c', grump: true, pitch: 0.95, bib: [0.09, 0.53, true],
    outfit: {
      top: [(c) => {
        const { m, rig, person } = c, brown = c.mat({ color: '#7d3c26', roughness: 0.6 }), cream = c.mat({ color: '#fff0cf', roughness: 0.8 }), gilt = c.mat({ color: '#f2b632', roughness: 0.3 }), four = ['#c8351d', '#ee7420', '#f4b02e', '#fff0cf'].map((q) => c.mat({ color: q, roughness: 0.7 })), on = (y, a, off) => { const r = m.rAt(m.T * y) + off; return V(Math.sin(a) * r, m.T * y, Math.cos(a) * r); };
        rig.belly = c.outline(0.004, brown); c.sleeves(brown, cream);
        // Stripes, in a V before and behind; and round her arms.
        four.forEach((q, i) => { c.mesh(taperTube(Array.from({ length: 17 }, (_, k) => { const a = (k / 16) * Math.PI * 2, b = Math.min(a % Math.PI, Math.PI - (a % Math.PI)); return on(0.56 + 0.052 * i + 0.09 * b, a, 0.024); }), 0.021, 0.021, 4), q, rig.torso); for (const a of person.arms) { const o = c.mesh(new THREE.TorusGeometry(m.armR * 1.1, 0.0145, 4, 14), q, a.shoulder); o.rotation.x = Math.PI / 2; o.position.y = -m.upperArm * (0.78 - 0.13 * i); } });
        for (const a of person.arms) c.mesh(new THREE.SphereGeometry(m.armR * 1.42, 12, 9), brown, a.shoulder);
        const w = c.mesh(new THREE.TorusGeometry(m.rAt(m.T * 0.04) + 0.004, 0.019, 6, 26), cream, rig.torso); w.rotation.x = Math.PI / 2; w.position.y = m.T * 0.04; const neck = c.mesh(new THREE.TorusGeometry(m.rAt(m.T * 0.9) * 0.86, 0.034, 6, 20), c.mat({ map: knitTex('#f4b02e'), roughness: 1 }), rig.torso); neck.rotation.x = Math.PI / 2; neck.position.y = m.T * 0.94;
        // Her medal, over her number.
        for (const s of [-1, 1]) c.mesh(taperTube([on(0.86, s * 0.6, 0.02), on(0.72, s * 0.3, 0.036), on(0.57, 0, 0.05)], 0.011, 0.011, 4), s < 0 ? cream : four[0], rig.torso); const d = c.mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.014, 20), gilt, rig.torso); d.position.copy(on(0.52, 0, 0.062)); d.rotation.x = Math.PI / 2;
      }],
      // Flares.
      legs: [(c) => { const { m, person } = c, brown = c.mat({ color: '#7d3c26', roughness: 0.6 }); c.legSleeves(brown, 1.3); for (const l of person.legs) { c.mesh(new THREE.CylinderGeometry(m.legR * 1.75, m.legR * 1.45, m.thigh, 14), brown, l.hip).position.y = -m.thigh * 0.45; const pts = [[1.5, 0.06], [1.42, -0.2], [1.6, -0.55], [2.15, -1.0]].map(([r, y]) => new THREE.Vector2(r * m.legR, y * m.shin)).reverse(); c.mesh(new THREE.LatheGeometry(pts, 16), brown, l.knee); const s = Math.sign(l.hip.position.x) || 1; ['#c8351d', '#ee7420', '#f4b02e', '#fff0cf'].forEach((q, i) => { const a = (i - 1.5) * 0.24, mt = c.mat({ color: q, roughness: 0.7 }), at = (r, y) => V(s * Math.cos(a) * r * m.legR, y, Math.sin(a) * r * m.legR); c.mesh(taperTube([at(1.52, 0), at(1.44, -m.shin * 0.24), at(1.62, -m.shin * 0.56), at(2.14, -m.shin * 0.99)], 0.0095, 0.015, 4), mt, l.knee); c.mesh(taperTube([at(1.74, 0.01), at(1.48, -m.thigh * 0.92)], 0.0105, 0.0095, 4), mt, l.hip); }); } }],
      feet: ['shiny', { color: '#e2571c' }], hands: ['gloves', { color: '#fff0cf' }],
      hair: [(c) => {
        const { rig, m, person } = c, R = m.headR, H = rig.head, gold = c.mat({ map: fuzzTex('#ffd265'), roughness: 0.9 }), deep = c.mat({ map: fuzzTex('#e2ab45'), roughness: 0.9 }), red = c.mat({ color: '#c8351d', roughness: 0.8 });
        const cap = c.mesh(new THREE.SphereGeometry(R * 1.06, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), gold, H); cap.position.set(0, R * 0.84, -R * 0.04); cap.rotation.x = -0.55; c.mesh(taperTube([0.9, 1.5, 2.1, 2.7, 3.3].map((a) => V(0, R * (0.84 + 1.045 * Math.sin(a)), R * (1.045 * Math.cos(a) - 0.04))), 0.011, 0.011, 4), c.mat({ color: '#c47c28', roughness: 1 }), H);   // (a parting)
        for (const [y, q] of [[1.14, '#ee7420'], [1.25, '#fff0cf'], [1.36, '#ee7420']]) { const o = c.mesh(new THREE.TorusGeometry(R * (1.08 - 0.36 * (y - 1.14)), R * 0.09, 5, 22), c.mat({ map: knitTex(q), roughness: 1 }), H); o.rotation.x = Math.PI / 2 - 0.16; o.position.set(0, R * y, -R * 0.02); }
        // The plaits. They're generally behind her.
        for (const s of [-1, 1]) {
          const out = new THREE.Group(); out.position.set(s * R * 0.84, R * 0.6, -R * 0.62); out.rotation.set(0.72, 0, s * 0.24); H.add(out); const a = new THREE.Group(), b = new THREE.Group(); out.add(a); b.position.y = -R * 1.2; a.add(b); person.wobble(a); person.wobble(b);
          for (let i = 0; i < 10; i++) { const o = c.mesh(new THREE.SphereGeometry(R * 0.22, 7, 5), i % 2 ? deep : gold, i < 5 ? a : b); o.scale.set(1, 1.3, 0.95).multiplyScalar(1 - i * 0.022); o.position.set((i % 2 ? 1 : -1) * R * 0.1, -R * (0.24 * (i % 5) + 0.04), 0); o.rotation.z = (i % 2 ? -1 : 1) * 0.6; }
          const tie = c.mesh(new THREE.TorusGeometry(R * 0.13, R * 0.055, 6, 12), red, b); tie.rotation.x = Math.PI / 2; tie.position.y = -R * 1.2; const end = c.mesh(new THREE.ConeGeometry(R * 0.19, R * 0.5, 7), gold, b); end.position.y = -R * 1.4;
        }
      }],
      face: [(c) => {
        const { rig, m } = c, R = m.headR, H = rig.head, skin = c.mat({ color: '#17807c', roughness: 0.75 }), pink = c.mat({ color: '#b9786a', roughness: 0.7 }), gilt = c.mat({ color: '#f2b632', roughness: 0.3 });
        // (A jaw with corners to it.)
        const g = new THREE.SphereGeometry(1, 14, 9), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 / Math.pow(Math.abs(x) ** 4 + Math.abs(y) ** 4 + Math.abs(z) ** 4, 0.25); P.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals();
        const jaw = c.mesh(g, skin, H); jaw.scale.set(R * 0.92, R * 0.52, R * 0.82); jaw.position.set(0, R * 0.4, R * 0.03); const chin = c.mesh(g.clone(), skin, H); chin.scale.set(R * 0.4, R * 0.2, R * 0.2); chin.position.set(0, R * 0.12, R * 0.74);
        for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * R * 0.92, R * 0.8, -0.02); e.rotation.set(-0.1, 0, -s * 1.62); H.add(e); const o = c.mesh(new THREE.ConeGeometry(0.055, 0.2, 10), skin, e); o.scale.z = 0.4; o.position.y = 0.08; const q = c.mesh(new THREE.ConeGeometry(0.034, 0.14, 8), pink, e); q.scale.z = 0.3; q.position.set(0, 0.07, 0.016); c.mesh(new THREE.SphereGeometry(0.013, 8, 6), gilt, H).position.set(s * R * 1.1, R * 0.66, 0.012); tusk(c, s * R * 0.36, R * 0.44, R * 0.92, 0.056); }
        c.mesh(new THREE.SphereGeometry(R * 0.2, 10, 7), c.mat({ color: '#d9705a', roughness: 0.45 }), H).position.set(0, R * 0.74, R * 1.0); for (const e of c.person.eyes) { e.brow.scale.set(2.3, 1.5, 2.1); e.browY = R * 1.17; } c.person.browMax = -0.02;
      }],
    },
  },
  gert: {
    body: { height: 1.0, girth: 1.62, shape: 'pear', head: 1.28 }, skin: '#4a9668', eyes: '#6d4a86', brow: '#e2e5e7', cheek: '#c4685c', grump: true, pitch: 1.45,
    outfit: {
      top: [(c) => {
        const { m, rig } = c, wool = c.mat({ map: knitTex('#7d52ad'), roughness: 1 }), cream = c.mat({ map: knitTex('#efe3c8'), roughness: 1 }); rig.belly = c.outline(0.006, wool); c.sleeves(wool, cream);
        const hem = c.mesh(new THREE.TorusGeometry(m.rAt(m.T * 0.0) * 1.0 + 0.012, 0.035, 6, 24), cream, rig.torso); hem.rotation.x = Math.PI / 2; hem.position.y = 0; const col = c.mesh(new THREE.TorusGeometry(m.rAt(m.T * 0.85) * 0.92, 0.04, 6, 20), cream, rig.torso); col.rotation.x = Math.PI / 2; col.position.y = m.T * 0.86;
        c.frontButtons([0.76, 0.14], '#3a1f14', 0.034);
      }],
      legs: [(c) => { c.legSleeves(c.mat({ map: fuzzTex('#43895d'), roughness: 1 }), 1.35); const cream = c.mat({ map: knitTex('#efe3c8'), roughness: 1 }); for (const l of c.person.legs) { const o = c.mesh(new THREE.TorusGeometry(c.m.legR * 1.3, 0.024, 6, 16), cream, l.knee); o.rotation.x = Math.PI / 2; o.position.y = -c.m.shin * 0.5; const k = c.mesh(new THREE.CylinderGeometry(c.m.legR * 1.42, c.m.legR * 1.38, c.m.shin * 0.5, 14), cream, l.knee); k.position.y = -c.m.shin * 0.76; } }],
      feet: ['shiny', { color: '#4a2c1c' }], hands: ['mittens', { color: '#efe3c8' }],
      hair: [(c) => {
        const { rig, m } = c, R = m.headR, H = rig.head, silver = c.mat({ map: fuzzTex('#dcdfe2'), roughness: 0.9 }), grey = c.mat({ map: fuzzTex('#bfc4c8'), roughness: 0.9 });
        const cap = c.mesh(new THREE.SphereGeometry(R * 1.04, 20, 11, 0, Math.PI * 2, 0, Math.PI * 0.47), silver, H); cap.position.y = R * 0.81; cap.scale.set(1.02, 0.96, 0.98); cap.rotation.x = -0.42;
        // (The bun wobbles, as hair does here.)
        const link = new THREE.Group(); link.position.set(0, R * 1.62, -R * 0.28); H.add(link); c.person.wobble(link);
        const bun = c.mesh(new THREE.SphereGeometry(R * 0.55, 16, 11), silver, link); bun.scale.set(1.08, 0.88, 1.08); bun.position.y = R * 0.42; const tie = c.mesh(new THREE.TorusGeometry(R * 0.36, 0.022, 6, 18), c.mat({ map: knitTex('#7d52ad'), roughness: 1 }), link); tie.rotation.x = Math.PI / 2; tie.position.y = R * 0.03;
        for (let i = 0; i < 14; i++) { const a = i * 2.4, y = -0.3 + 1.2 * (i / 14), o = c.mesh(new THREE.ConeGeometry(0.022, 0.1, 5), i % 2 ? grey : silver, link), q = Math.sqrt(1 - Math.min(0.95, y * y)) * R * 0.58; o.position.set(Math.sin(a) * q, R * 0.42 + y * R * 0.48, Math.cos(a) * q); o.rotation.set(0.5, a + 0.7, 1.2, 'YXZ'); }
        for (const s of [-1, 1]) { const n = new THREE.Group(); n.position.y = R * 0.46; n.rotation.z = s * 1.0; link.add(n); c.mesh(new THREE.CylinderGeometry(0.009, 0.009, R * 2.3, 6), c.mat({ color: '#d9a866', roughness: 0.5 }), n); c.mesh(new THREE.SphereGeometry(0.026, 8, 6), c.mat({ color: '#2a9fb8', roughness: 0.3 }), n).position.y = R * 1.15; }
      }],
      face: [(c) => {
        const { rig, m } = c, R = m.headR, H = rig.head, skin = c.mat({ map: fuzzTex('#4a9668'), roughness: 1 }), pink = c.mat({ color: '#a8766a', roughness: 0.7 }), brass = c.mat({ color: '#d0a040', roughness: 0.35 });
        const jowl = c.mesh(new THREE.SphereGeometry(R, 16, 10), skin, H); jowl.scale.set(1.14, 0.6, 0.93); jowl.position.y = R * 0.4;
        for (const s of [-1, 1]) {
          const e = new THREE.Group(); e.position.set(s * R * 0.9, R * 0.98, -0.02); e.rotation.set(-0.1, 0, -s * 1.3); H.add(e); const o = c.mesh(new THREE.ConeGeometry(0.075, 0.25, 10), skin, e); o.scale.z = 0.4; o.position.y = 0.1; const q = c.mesh(new THREE.ConeGeometry(0.046, 0.17, 8), pink, e); q.scale.z = 0.3; q.position.set(0, 0.085, 0.022);
          const hoop = c.mesh(new THREE.TorusGeometry(0.036, 0.007, 5, 14), brass, H); hoop.position.set(s * R * 1.22, R * 0.62, 0); hoop.rotation.y = 0.5;
          const rim = c.mesh(new THREE.TorusGeometry(R * 0.33, 0.012, 6, 22), brass, H); rim.position.set(s * R * 0.38, R * 1.0, R * 1.02); rim.rotation.y = s * 0.16; tusk(c, s * R * 0.32, R * 0.44, R * 0.98, 0.058);
        }
        const br = c.mesh(new THREE.CylinderGeometry(0.01, 0.01, R * 0.14, 6), brass, H); br.rotation.z = Math.PI / 2; br.position.set(0, R * 1.05, R * 1.06); c.mesh(new THREE.SphereGeometry(R * 0.17, 10, 7), c.mat({ color: '#c4685c', roughness: 0.45 }), H).position.set(0, R * 0.76, R * 1.0);
        for (const e of c.person.eyes) { e.brow.scale.set(2.3, 1.5, 2.2); e.browY = R * 1.4; } c.person.browMax = 0.15;
      }],
    },
  },
};
export const lookOf = (id) => LOOKS[castOf(id).id] ?? LOOKS.chuck;

// Racers dressed as whoever's in their place, and as the Hoo they were again when that's over (id: null). (Each is kept: they'll be back.)
export function dresser(scene) {
  const kept = new Map();
  return (r, id) => {
    r.own ??= r.hoo; let h = r.own;
    if (id) { const key = `${r.i} ${castOf(id).id}`; h = kept.get(key); if (!h) kept.set(key, h = new Hoo(r.i, scene, null, lookOf(id), r.own.gear)); }
    if (h === r.hoo) return; r.hoo.root.visible = false; r.hoo = h; h.root.visible = false; r.rag = new HooRag(h.m, h.scale);
  };
}
