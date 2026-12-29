import * as THREE from 'three';
import { V } from './util3d.js';

export class Gates {
  constructor(course) {
    this.jumps = course.kickers;
    this.limit = course.challenge.limit;
    this.reset();
  }
  reset() { this.index = 0; this.flying = this.grab = this.landed = false; }
  check(s, w, air, grab, time, on) {
    if (!on) return 'Stay on your skis';
    if (time > this.limit) return 'Out of time';
    const j = this.jumps[this.index];
    if (!j) return;
    const d = s - j.at, side = Math.abs(w - j.across);
    if (d < -3) return;
    if (!this.landed) {
      if (!this.flying && air && d < 3 && side <= j.half) this.flying = true;
      if (this.flying && air && grab) this.grab = true;
      if (!this.flying && d > 3) return 'Missed the lip';
      if (d > j.long) return 'Long · brake earlier';
      if (this.flying && !air) {
        if (d < j.short) return 'Short · carry more speed';
        if (side > j.half) return 'Outside the landing';
        if (j.grab && !this.grab) return 'Try any grab in the air';
        this.landed = true;
      }
    }
    if (d >= j.long + 6) {
      if (side > j.gate || air || !this.landed) return 'Missed the gate';
      this.index++;
      this.flying = this.grab = this.landed = false;
    }
  }
}

export function stadium(L, scene, camera, run) {
  const gates = run.gates, R = L.run;
  const point = (s, w, h) => {
    const [x, y] = R.at(s, w);
    return V(x, y, L.terrainHeight(x, y) + L.snowDepthAt(x, y) + h);
  };
  const navy = 0x102044, hot = 0xff315b, blue = 0x008fd9, white = 0xffffff;
  const cube = new THREE.BoxGeometry(), paints = new Map();
  function bar(a, b, width, depth, color) {
    if (!paints.has(color)) paints.set(color, new THREE.MeshStandardMaterial({color}));
    const m = new THREE.Mesh(cube, paints.get(color));
    m.position.lerpVectors(a, b, .5);
    m.scale.set(width, depth, a.distanceTo(b));
    m.lookAt(b); m.castShadow = true; scene.add(m);
  }
  for (const sign of [-1, 1]) {
    const edge = sign * 14;
    for (let s = 56; s < 590; s += 9) {
      bar(point(s,edge,.55),point(s+9,edge,.55),.24,1.25,s%36===20 ? hot : navy);
      bar(point(s,edge,1.21),point(s+9,edge,1.21),.26,.09,white);
    }
    for (const j of gates.jumps) {
      const w = j.across, at = j.at, g = at + j.long + 6, post = w + sign*j.gate;
      const color = j.grab ? hot : blue;
      bar(point(g,post,-.2),point(g,post,4.8),.24,.24,navy);
      bar(point(g,post+sign*.51,.55),point(g,post+sign*.51,4.6),1,.24,color);
      for (const h of [3.7,4.1]) bar(point(g,post+sign*.51,h),point(g,post+sign*.51,h+.15),1.02,.27,white);
      for (const d of [0,j.short,j.long]) {
        bar(point(at+d,w,.08),point(at+d,w+sign*j.half,.08),.09,.46,d===0 ? navy : color);
      }
      for(let d=-j.ramp; d<0; d++)
        bar(point(at+d,w+sign*j.half,.09),point(at+d+1,w+sign*j.half,.09),.28,.12,color);
      const tower = at+10;
      bar(point(tower,edge,0),point(tower,edge,10),.25,.25,navy);
      for(let i=-1;i<=1;i++) bar(point(tower,edge+i,9),point(tower,edge+i,10),.9,.45,white);
    }
  }
  document.body.classList.add('apex');
  const panel = document.createElement('button');
  panel.style.cssText = 'position:fixed;top:calc(78px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:#0a193dee;color:white;border:0;border-left:5px solid #ff315b;padding:10px 14px;font:bold 13px system-ui;letter-spacing:1px;white-space:nowrap;z-index:5';
  document.body.append(panel);
  let preview = 0;
  panel.onclick = () => { preview = 9; };
  return (dt, paused) => {
    panel.hidden = paused || run.done;
    if (panel.hidden) return false;
    if (preview < 9) {
      const t = preview / 9, s = 35 + 548*t;
      camera.position.copy(point(s-34, 12*Math.sin(7*t), 26-13*t));
      camera.lookAt(point(s+24, 0, 1));
      panel.textContent = 'APEX LINE   /   COURSE PREVIEW   ›   SKIP';
      preview += dt;
      return true;
    }
    panel.style.pointerEvents = 'none';
    const j = gates.jumps[gates.index];
    panel.textContent = run.retry ? run.reason : (j ? (gates.index+1)+'/4  ·  '+(gates.landed ? 'GATE' : j.grab && !gates.grab ? 'HOLD A GRAB' : 'LAND IN BLUE') : 'FINISH')+'   /   '+Math.max(0,gates.limit-run.time).toFixed(1)+' s';
    if (j?.grab && gates.grab && !gates.landed) panel.textContent = 'GRAB ✓  ·  LAND IN RED';
    return false;
  };
}
