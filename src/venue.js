// Apex Line. Place everything in course coordinates, outside the packed lane.
// Batch the fence panels and instance the crowd so each person costs no draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, canvasTexture, rng } from './util3d.js';

const ink = '#0c213b', blue = '#0084cf', ice = '#effaff';

function artwork(title, background, accent) {
  return canvasTexture(1024, 192, (c, w, h) => {
    c.fillStyle = background;
    c.fillRect(0, 0, w, h);
    c.fillStyle = accent;
    c.fillRect(0, h - 9, w, 9);
    for (const x of [0, 54, 108, 884, 938, 992]) {
      c.beginPath();
      c.moveTo(x - 38, h); c.lineTo(x + 36, 0);
      c.lineTo(x + 76, 0); c.lineTo(x + 2, h); c.fill();
    }
    c.fillStyle = ice;
    c.textAlign = 'center';
    c.font = 'italic 1000 124px sans-serif';
    c.fillText(title, 512, 138, 640);
  });
}

export function venue(L, scene) {
  const R = L.run, random = rng('apex-final');
  function at(s, w, lift = 0) {
    const [x, y] = R.at(s, w);
    return V(x, y, L.terrainHeight(x, y) + L.snowDepthAt(x, y) + lift);
  }
  const blocks = [], rounds = [];
  const part = (list, p, x, y, z, colour, angle = 0) => {
    const m = new THREE.Matrix4().makeRotationZ(angle);
    m.scale(new THREE.Vector3(x, y, z)).setPosition(p);
    list.push([m, colour]);
  };
  const box = (...args) => part(blocks, ...args);
  function spectator(s, w) {
    const p = at(s, w), size = 0.86 + 0.21 * random();
    const jacket = [ink, '#ff5425', '#364555', '#f5ac15', '#275493', '#119f91', '#9a2552', ice][Math.floor(random() * 8)];
    const point = (x, h) => p.clone().add(new THREE.Vector3(x, h * size, 0));
    for (const side of [-1, 1]) {
      box(point(0, 0.41).add(new THREE.Vector3(0,0,side * 0.1)), 0.22, size * 0.91, 0.17, ink);
      const up = random() > 0.73;
      box(point(-Math.sign(w) * 0.18, up ? 1.62 : 1.16).add(new THREE.Vector3(0,0,side * 0.26)),
        0.16, size * 0.65, 0.16, jacket, Math.sign(w) * (up ? 0.42 : -0.55));
    }
    part(rounds, point(0, 1.14), 0.52, size * 0.91, 0.64, jacket);
    part(rounds, point(0, 1.7), 0.36, size * 0.4, 0.36, random() > 0.65 ? ice : ink);
    box(point(-Math.sign(w) * 0.16, 1.7), 0.08, 0.11, 0.28, '#78bbdd');
  }
  const panels = [[], [], []];
  for (const side of [-1, 1]) {
    const w = side * 14;
    // Lattice towers on the outside of each crowd pocket.
    for (const s of [...R.kickers.map(k => k.at + 9), R.finish]) {
      const base = at(s, side * 17.5, -0.4);
      const offset = (x, y) => base.clone().add(new THREE.Vector3(x, y, 0));
      for (const sign of [-1, 1]) {
        box(offset(sign * 0.38, 5.5), 0.11, 11, 0.17, '#53667a');
        for (let j = 0; j < 10; j++) box(offset(0, j + 0.5), 0.065, 1.23, 0.1, '#728298', sign * 0.65);
      }
      box(offset(0, 11), 3.2, 1.6, 0.4, ink);
      for (const x of [-1.14,-0.38,0.38,1.14]) for (const y of [10.62,11.38]) {
        const lamp = offset(x, y);
        lamp.z -= 0.23;
        box(lamp, 0.65, 0.62, 0.12, ice);
      }
    }
    for (let s = R.top - 8, i = 0; s < R.finish + 24; s += 7, i++) {
      const p = at(s, w, -0.18), q = at(s + 7, w, -0.18);
      const g = new THREE.PlaneGeometry(1, 1);
      const [left, right] = side > 0 ? [p, q] : [q, p];
      [left, right, left, right].forEach((v, j) => g.attributes.position.setXYZ(j, v.x, v.y + (j < 2 ? 1.43 : 0), v.z));
      g.computeVertexNormals();
      panels[i % 3].push(g);
      box(at(s, w, 0.5), 0.09, 1.75, 0.09, ink);
      // Groups at the takeoffs, landings and finish, with open sightlines in between.
      if (s < 64 || s > 550 || R.kickers.some(k => Math.abs(s - k.at - 5) < 19)) {
        for (let n = 0; n < 8; n++) spectator(s + n * 0.85 + random() * 0.24, w + side * (0.75 + random() * 0.7));
      }
    }
  }
  const signs = [['APEX LINE', ink, blue], ['NORTH / 09', blue, ink], ['RIDGE CO.', '#172e43', '#ff5d36']];
  signs.forEach(([title, bg, accent], i) => {
    const fence = new THREE.Mesh(mergeGeometries(panels[i]), new THREE.MeshStandardMaterial({
      map: artwork(title, bg, accent), side: THREE.DoubleSide
    }));
    fence.receiveShadow = fence.castShadow = true;
    scene.add(fence);
  });
  for (const [s, title] of [[L.course.banner.at, 'APEX LINE'], [R.finish, 'FINISH']]) {
    const top = at(s, 0, 5.8);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(19, 3.4),
      new THREE.MeshStandardMaterial({ map: artwork(title, ink, blue), side: THREE.DoubleSide }));
    face.rotation.y = R.headingAt(s) - Math.PI / 2;
    face.position.copy(top);
    face.castShadow = true;
    scene.add(face);
    for (const side of [-1, 1]) {
      const foot = at(s, side * 9.5, -0.45), h = top.y - foot.y + 1.7;
      box(foot.clone().setY(foot.y + h / 2), 0.84, h, 0.84, ink);
      box(foot.clone().setY(foot.y + 1.65), 1.05, 3.3, 1.05, blue);
    }
  }
  for (const [parts, geom] of [[blocks, new THREE.BoxGeometry()], [rounds, new THREE.SphereGeometry(0.5, 7, 5)]]) {
    const mesh = new THREE.InstancedMesh(geom, new THREE.MeshStandardMaterial(), parts.length);
    parts.forEach(([m, col], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, new THREE.Color(col)); });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}
