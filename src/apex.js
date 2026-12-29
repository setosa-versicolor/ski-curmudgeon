import * as THREE from 'three';
import { venue } from './venue.js';
import { V, canvasTexture } from './util3d.js';

const lime = '#75dcff', navy = '#101634';

// The vanes extend outwards so their inner edges delimit the entire scoring gate.
function vane(number, side) {
  return canvasTexture(256, 768, (c, w, h) => {
    c.fillStyle = navy;
    c.fillRect(0, 0, w, h);
    c.fillStyle = lime;
    c.fillRect(0, 0, w, 226);
    c.fillRect(0, h - 24, w, 24);
    c.textAlign = 'center';
    c.fillStyle = navy;
    c.font = 'italic 900 54px sans-serif';
    c.fillText('APEX', 128, 64);
    c.font = 'italic 900 158px sans-serif';
    c.fillText(String(number).padStart(2, '0'), 123, 198, 218);
    c.fillStyle = 'white';
    c.font = 'italic 900 68px sans-serif';
    c.fillText('AIR', 126, 318, 212);
    c.translate(128, 0);
    c.scale(side, 1);
    c.fillStyle = lime;
    for (const y of [365, 563]) {
      c.beginPath();
      c.moveTo(98, y);
      c.lineTo(4, y);
      c.lineTo(-100, y + 79);
      c.lineTo(4, y + 158);
      c.lineTo(98, y + 158);
      c.lineTo(-6, y + 79);
      c.fill();
    }
  });
}

export function buildApex(L, scene) {
  venue(L, scene);
  const R = L.run, dye = [];
  const pole = new THREE.CylinderGeometry(0.05, 0.075, 5.6, 8).translate(0, 2.5, 0);
  const paint = new THREE.MeshBasicMaterial({ color: lime });
  const panel = new THREE.PlaneGeometry(1.5, 4.5);
  for (const [i, k] of R.kickers.entries()) {
    const snow = (u, w) => {
      const [x, y] = R.at(k.at + u, k.across + w);
      return V(x, y, L.terrainHeight(x, y) + L.snowDepthAt(x, y) + 0.045);
    };
    // Sample both edges so markings follow the transition into the runout.
    const stripe = (from, to, edge) => {
      const n = Math.ceil((to - from) / 0.35);
      let [a, b] = edge(from);
      for (let j = 1; j <= n; j++) {
        const [c, d] = edge(from + (to - from) * j / n);
        dye.push(a, b, c, b, d, c);
        a = c; b = d;
      }
    };
    // Blue dye at the lip and along the outside edges of the deck.
    stripe(-k.half, k.half, w => [snow(-0.22, w), snow(0.05, w)]);
    for (const side of [-1, 1]) {
      stripe(-k.ramp, k.deck, u => [snow(u, side * (k.half - 0.25)), snow(u, side * k.half)]);
      const w = side * k.gate;
      const gate = new THREE.Group();
      gate.position.copy(snow(0, w));
      gate.rotation.y = k.heading - Math.PI / 2;
      const mast = new THREE.Mesh(pole, paint);
      mast.castShadow = true;
      const flag = new THREE.Mesh(panel, new THREE.MeshBasicMaterial({
        map: vane(i + 1, -side), side: THREE.DoubleSide
      }));
      flag.position.set(-side * 0.75, 2.95, 0);
      gate.add(mast, flag);
      scene.add(gate);
      for (let u = k.short; u < k.long; u += 3) {
        stripe(u, Math.min(k.long, u + 1.85), s => [snow(s, w - 0.15), snow(s, w + 0.15)]);
      }
    }
    for (const u of [k.short, k.long]) {
      stripe(-k.gate, k.gate, w => [snow(u - 0.23, w), snow(u + 0.23, w)]);
    }
  }
  const marks = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(dye),
    new THREE.MeshBasicMaterial({ color: '#00a6e8', side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  scene.add(marks);
}
