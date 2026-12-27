// Hooville, far below: only a backdrop. Every building is a flat picture of itself as seen from the
// mountain (backdrop/town-day.webp), with a second picture of its lit windows for the night
// (town-night.webp), standing on a coarse model of the hill (town.json); then the street lamps, the
// clock tower on the summit, the great tree in the square and a few firs. Made once from Hooville
// itself, so there's none of its houses' geometry here, and nobody can get near enough to tell.
import { getJson } from './net.js';
import * as THREE from 'three';
import { rng, tint, geo } from './util3d.js';
import { applySnowLook } from './snow/look.js';
import { plant } from './scenery.js';

// load(path): the address of a file of the game's (with its version tag).
export async function buildTown(load) {
  const T = await getJson(load('backdrop/town.json'));
  // (Its pictures are the biggest thing to download. They're given a moment; if they're slow the skiing starts
  // without them, and the houses turn up when they do.)
  const [day, night] = [0, 1].map(() => { const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  const picture = async (t, f) => { for (let n = 1; ; n++) try { t.image = await new THREE.ImageLoader().loadAsync(load(f) + (n > 1 ? `&again=${n}` : '')); t.needsUpdate = true; return; } catch (e) { if (n >= 5) throw e; await new Promise((r) => setTimeout(r, 2000 * n)); } };
  const pictures = Promise.all([picture(day, 'backdrop/town-day.webp'), picture(night, 'backdrop/town-night.webp')]);
  const group = new THREE.Group(); group.name = 'town';

  // ---------- the hill, and the frozen river round its foot ----------
  const { step, half, z } = T.hill, n = (2 * half) / step, g = new THREE.PlaneGeometry(2 * half, 2 * half, n, n).rotateX(-Math.PI / 2), P = g.attributes.position;
  const hill = (x, y) => {
    const u = Math.min(n - 1e-6, Math.max(0, (x + half) / step)), v = Math.min(n - 1e-6, Math.max(0, (y + half) / step)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * (n + 1) + i;
    return (z[q] * (1 - a) + z[q + 1] * a) * (1 - b) + (z[q + n + 1] * (1 - a) + z[q + n + 2] * a) * b;
  };
  for (let i = 0; i < P.count; i++) { const h = hill(P.getX(i), -P.getZ(i)); P.setY(i, h < 0.3 ? -2 : h + 0.3); }   // (flat ground: left to the ground itself)
  g.computeVertexNormals();
  group.add(new THREE.Mesh(g, applySnowLook()));
  const river = new THREE.Mesh(new THREE.RingGeometry(T.river.r - T.river.half, T.river.r + T.river.half, 64, 1, T.river.from, T.river.to - T.river.from).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a9cde6', roughness: 0.35 }));
  river.position.y = 0.6; group.add(river);

  // ---------- the buildings ----------
  // Each stands upright, facing the mountain. (Lit as if it leaned back to the sky a little, all over
  // alike: their own light and shade is in the pictures.)
  const pos = [], uv = [], nor = [], idx = [], [ex, ez] = T.eye;
  T.lots.forEach(([x, y, zz, w, h, b], i) => {
    const l = Math.hypot(ex - x, ez - zz), nx = (ex - x) / l, nz = (ez - zz) / l, q = pos.length / 3;
    const c = i % T.cols, r = Math.floor(i / T.cols), px = 0.5 / (T.cols * T.tile[0]), py = 0.5 / (T.rows * T.tile[1]);
    for (const [sx, sy] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      pos.push(x + nz * sx * w, y + b + sy * h, zz - nx * sx * w);   // (its right, seen from the mountain)
      uv.push((c + sx + 0.5) / T.cols + (sx < 0 ? px : -px), 1 - (r + 1 - sy) / T.rows + (sy ? -py : py));
      nor.push(nx * 0.7, 0.7, nz * 0.7);
    }
    idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
  });
  const cards = new THREE.BufferGeometry();
  cards.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cards.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); cards.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); cards.setIndex(idx);
  // (The pictures hold half the brightness they were taken at, with room for the snow; and they were
  // taken already lit, so by day they're to come out just as they are.)
  const wall = new THREE.MeshLambertMaterial({ color: new THREE.Color(2.4, 2.4, 2.4), map: day, alphaTest: 0.4, emissive: '#ffffff', emissiveMap: night, emissiveIntensity: 0 });
  const houses = new THREE.Mesh(cards, wall); houses.visible = false; group.add(houses);
  const come = pictures.then(() => { houses.visible = true; }, () => console.warn('The town’s pictures didn’t download: no houses this time.'));

  // ---------- the clock tower and the great tree ----------
  const at = T.summit, parts = [], lit = [];
  const add = (gm, color, y) => parts.push(tint(gm.translate(at[0], at[2] + y, -at[1]), color));
  add(new THREE.CylinderGeometry(15, 17, 12, 32), '#c9575c', 6); add(new THREE.CylinderGeometry(15.8, 15.8, 1, 32), '#fff3e6', 12);
  add(new THREE.CylinderGeometry(6.5, 9, 26, 24), '#f2a596', 25); add(new THREE.CylinderGeometry(8.5, 6.5, 6, 24), '#c9575c', 41);
  add(new THREE.SphereGeometry(7.5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.4, 1), '#b8434f', 44);
  add(new THREE.ConeGeometry(1.2, 9, 8), '#f4c542', 58);
  for (const [y, r, m] of [[16, 9.0, 6], [24, 8.4, 6], [32, 7.8, 6]]) for (let i = 0; i < m; i++) {
    const a = (i / m) * Math.PI * 2 + 0.3, w = new THREE.PlaneGeometry(1.4, 2.6).rotateY(Math.PI / 2 - a).translate(at[0] + Math.cos(a) * r, at[2] + y + 2, -at[1] + Math.sin(a) * r);
    lit.push(tint(w, '#ffd27a'));
  }
  const face = new THREE.CircleGeometry(3.4, 24).rotateY(Math.atan2(ex - at[0], ez + at[1])).translate(at[0] + ((ex - at[0]) / Math.hypot(ex - at[0], ez + at[1])) * 8.6, at[2] + 41.3, -at[1] + ((ez + at[1]) / Math.hypot(ex - at[0], ez + at[1])) * 8.6);
  lit.push(tint(face, '#fff0c0'));
  const rand = rng('hooville'), firs = [];
  const [tx, ty] = T.tree;
  for (let k = 0; k < 9; k++) {   // (tier on tier of boughs, each with its snow)
    const y = 3.5 + k * 3, r = 11.5 * Math.pow(1 - k / 9.3, 0.92);
    parts.push(tint(new THREE.ConeGeometry(r, 5.4, 14, 1, true).rotateY(k).translate(tx, y + 2.6, -ty), '#2f7d46'));
    parts.push(tint(new THREE.ConeGeometry(r * 0.8, 3.9, 14, 1, true).rotateY(k).translate(tx, y + 3.7, -ty), '#eef5fa'));
  }
  for (let i = 0; i < 170; i++) { const a = rand() * 6.283, h = rand(), r = 11.8 * Math.pow(1 - h * 0.96, 0.92); lit.push(tint(new THREE.OctahedronGeometry(0.32).translate(tx + Math.cos(a) * r, 3.8 + h * 27, -ty + Math.sin(a) * r), ['#ff5a4a', '#ffd15a', '#5ad1ff', '#7dff7a', '#ff7ad9'][i % 5])); }
  lit.push(tint(new THREE.OctahedronGeometry(1.6).translate(tx, 32.5, -ty), '#ffe27a'));
  group.add(new THREE.Mesh(geo(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));

  // ---------- by night: the lamps, and the lights on the tower and the tree ----------
  const lamp = new THREE.OctahedronGeometry(0.75), lamps = new THREE.InstancedMesh(lamp, new THREE.MeshBasicMaterial({ color: '#ffb45c' }), T.lamps.length), m = new THREE.Matrix4();
  T.lamps.forEach(([x, y, zz], i) => lamps.setMatrixAt(i, m.makeTranslation(x, y, zz)));
  const bulbs = new THREE.Mesh(geo(lit), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  group.add(lamps, bulbs);

  // ---------- firs on the hillside, between the houses ----------
  const clump = (x, y) => Math.sin(x * 0.07 + 2.1) * Math.sin(y * 0.06 - 0.4) + 0.5 * Math.sin((x + y) * 0.13) > 0.15;
  for (let i = 0; i < 1600 && firs.length < 260; i++) {
    const a = rand() * Math.PI * 2, r = 30 + Math.sqrt(rand()) * 140, x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (!clump(x, y) || T.lots.some((l) => Math.hypot(l[0] - x, -l[2] - y) < l[3] * 0.5 + 1.5)) continue;
    firs.push([x, y, hill(x, y) + 0.3, 0.45 + rand() * 0.55, rand() < 0.55 ? 1 : rand() < 0.5 ? 0 : 2]);
  }
  group.add(plant(firs, rand));

  await Promise.race([come, new Promise((r) => setTimeout(r, 3000))]);
  return { group, setNight(on) { lamps.visible = on; bulbs.visible = on; wall.emissiveIntensity = on ? 3 : 0; } };
}
