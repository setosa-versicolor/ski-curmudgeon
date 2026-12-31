// Looking the face over from across the valley, before going down it: drag to look about, zoom in, and plant flags where they'll be
// wanted. From above, all there is to see of a cliff is where the snow stops, so they're what he steers by: tall, and there all the
// way down. (On a course with a `ravine.face`: face.js. The flags are kept on this device, for as long as it's the same mountain.)
import * as THREE from 'three';

const MOST = 14, TALL = 5.5, COLOURS = ['#e8252f', '#2468d8', '#f5a81c', '#7a2fb5', '#159a54', '#f0489b', '#f26a1b', '#17a9b8', '#7b4a2a', '#23202b', '#8fce1c', '#7a1230', '#1f2f7a', '#ffb48a'], WORDS = ['red', 'blue', 'yellow', 'purple', 'green', 'pink', 'orange', 'turquoise', 'brown', 'black', 'lime', 'maroon', 'navy', 'peach'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// His flags on the mountain.
export class Flags {
  constructor(L, scene) {
    this.L = L; this.key = `skicurmudgeon.flags.${L.course.id}.${L.run.finish}${L.course.mountain.massif ? '.ridged' : ''}`; this.group = new THREE.Group(); this.group.name = 'flags'; scene.add(this.group);
    const pole = new THREE.CylinderGeometry(0.06, 0.08, TALL, 6).translate(0, TALL / 2, 0), dark = new THREE.MeshStandardMaterial({ color: '#241a2b', roughness: 0.7 });
    const s = new THREE.Shape([[0, 0], [2.3, -0.75], [0, -1.5]].map(([x, y]) => new THREE.Vector2(x, y))), cloth = new THREE.ShapeGeometry(s).translate(0.05, TALL - 0.05, 0);
    // (As many as there can be, always there: where there's none, it's down under the snow.)
    this.poles = COLOURS.map((color) => { const g = new THREE.Group(), f = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.8 })), p = new THREE.Mesh(pole, dark); p.castShadow = f.castShadow = true; g.add(p, f); this.group.add(g); return g; });
    let was = null; try { was = JSON.parse(localStorage.getItem(this.key) ?? 'null'); } catch { /* private mode, or not ours */ }
    this.at = COLOURS.map((_, i) => { const q = Array.isArray(was) ? was[i] : null; return Array.isArray(q) && q.length === 2 && q.every(Number.isFinite) && this.onFace(...q) ? q : null; }); this.place();
  }
  onFace(x, y) { const { s, w } = this.L.run.frame(x, y); return s > this.L.run.top + 4 && s < this.L.run.finish && Math.abs(w) < this.L.run.bounds.side - 6; }
  get count() { return this.at.filter(Boolean).length; }
  // (big: how many times life size, to be seen from across the valley.)
  place(big = this.big ?? 1) { this.big = big; this.poles.forEach((g, i) => { const q = this.at[i]; g.visible = !!q; if (q) { g.position.set(q[0], this.L.terrainHeight(...q) - 0.2, -q[1]); g.scale.setScalar(big); } }); }
  keep() { try { localStorage.setItem(this.key, JSON.stringify(this.at)); } catch { /* private mode */ } this.place(); }
  // One here. (Returns what colour; or null: they're all used up.)
  plant(x, y) { const i = this.at.indexOf(null); if (i < 0) return null; this.at[i] = [+x.toFixed(2), +y.toFixed(2)]; this.keep(); return WORDS[i]; }
  pull(i) { this.at[i] = null; this.keep(); }
  clear() { this.at.fill(null); this.keep(); }
}

// Where a ray from (x, y, z) going (dx, dy, dz) comes down on the mountain (layout), or null.
export function strike(L, x, y, z, dx, dy, dz, far = 5000) {
  const over = (d) => z + dz * d - L.terrainHeight(x + dx * d, y + dy * d); let a = 0;
  for (let d = 5; d < far; d += 5) { if (over(d) < 0) { let b = d; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (over(m) < 0) b = m; else a = m; } return [x + dx * b, y + dy * b]; } a = d; }
  return null;
}

// ways: [[name, found]]. go: what the button says that ends it. onStart: he's off. Like startFlyover's (flyover.js): main.js draws, and nothing else goes on, till then.
export function startScout(L, camera, flags, { touch, ways, go: off = 'Drop in', onStart }) {
  const R = L.run, canvas = document.querySelector('canvas'), eye = new THREE.Vector3(), target = new THREE.Vector3(), panel = document.createElement('div'), keys = new Set(), was = { fov: camera.fov, big: 1 };
  { const [x, y] = R.at(R.finish * 1.8, -430); eye.set(x, L.landHeight(...R.at(R.finish * 0.5, 0)) + 40, -y); }
  const toward = (s) => { const [x, y] = R.at(s, R.centre(s) * 0.5), v = new THREE.Vector3(x, L.terrainHeight(x, y), -y).sub(eye); return { yaw: Math.atan2(v.x, -v.z), pitch: Math.atan2(v.y, Math.hypot(v.x, v.z)) }; };
  const top = toward(R.top - 25), foot = toward(R.finish + 25), whole = ((top.pitch - foot.pitch) * 180) / Math.PI, view = { yaw: (top.yaw + foot.yaw) / 2, pitch: (top.pitch + foot.pitch) / 2, fov: whole };
  const found = ways.filter(([, on]) => on).length, esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  panel.id = 'scout';
  panel.innerHTML = `
    <style>
      body:has(#scout) :is(#topbar,#meter,#btnTop,#touch,.touch,#grabHint){visibility:hidden}
      #scout{position:fixed;inset:0;z-index:18;touch-action:none;cursor:crosshair;color:var(--paper)}
      #scout section{position:absolute;left:calc(12px + var(--sl));bottom:calc(12px + var(--sb));width:min(330px,calc(100vw - 24px - var(--sl) - var(--sr)));box-sizing:border-box;background:rgba(46,20,51,.9);border-radius:10px 14px 11px 16px;padding:13px 15px 15px;cursor:default;font-size:14px;line-height:1.35}
      #scout h2{font:var(--cut);font-size:27px;margin:0 0 5px;color:var(--gold)} #scout p{margin:0 0 9px}
      #scout ul{list-style:none;margin:0 0 11px;padding:0;max-height:38vh;overflow-y:auto;touch-action:pan-y;display:flex;flex-wrap:wrap;gap:4px 5px;font-size:12px} #scout li{border:1px solid rgba(255,246,227,.35);border-radius:99px;padding:2px 8px;opacity:.65} #scout li.on{background:var(--paper);color:var(--plum);opacity:1;font-weight:700}
      #scout .row{display:flex;gap:9px} #scout .row button{font-size:20px;min-height:46px} #scout .row [data-do=clear]{flex:0 0 auto;font-size:15px}
      #scout nav{position:absolute;right:calc(14px + var(--sr));top:calc(14px + var(--st));display:grid;gap:9px} #scout nav button{width:46px;height:46px;border-radius:50%;border:2.5px solid var(--paper);background:var(--plum);color:var(--paper);font:700 25px/1 system-ui,sans-serif;cursor:pointer;padding:0 0 3px}
      #scout button:focus-visible{outline:3px solid var(--gold);outline-offset:2px} #scout [disabled]{opacity:.4;cursor:default}
      #scout i{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px;border:2px solid var(--red);border-radius:50%;pointer-events:none;box-shadow:0 0 0 1.5px var(--paper)} #scout i[hidden]{display:none}
      @media (max-height:480px){#scout section{width:270px;padding:9px 12px 11px;font-size:12.5px} #scout ul{display:none} #scout h2{font-size:22px}}
      @media (max-width:560px) and (min-height:481px){#scout ul{display:none}}
    </style>
    <i hidden></i>
    <nav><button data-do="in" aria-label="Zoom in">+</button><button data-do="out" aria-label="Zoom out">−</button></nav>
    <section role="dialog" aria-label="Look the mountain over"><h2>Find a way down</h2>
    <p>${touch ? 'Drag to look about, pinch to zoom.' : 'Drag to look about, scroll to zoom.'} ${touch ? 'Tap' : 'Click'} the mountain to plant a flag you can steer by. <b data-is="left"></b></p>
    <p>${found} of ${ways.length} ways down found.</p>
    <ul>${ways.map(([name, on]) => `<li class="${on ? 'on' : ''}">${on ? esc(name) : '???'}</li>`).join('')}</ul>
    <div class="row"><button data-do="clear">Pull up flags</button><button class="primary" data-do="go">${off}</button></div></section>`;
  document.body.append(panel);
  const $ = (q) => panel.querySelector(q), go = $('[data-do=go]'), aim = $('i'), left = () => { const n = MOST - flags.count; $('[data-is=left]').textContent = n ? `${n} flag${n > 1 ? 's' : ''} left.` : 'No flags left.'; $('[data-do=clear]').disabled = n === MOST; };
  // (Held upright, a phone's screen is a third covered by the panel: the whole mountain's to be seen above that.)
  const under = innerHeight > innerWidth ? Math.min(0.45, (innerHeight - $('section').getBoundingClientRect().top) / innerHeight) : 0, full = whole / (1 - under); view.fov = full; view.pitch -= (((full - whole) / 2) * Math.PI) / 180;
  left(); go.focus({ preventScroll: true });
  function look() {
    view.fov = clamp(view.fov, 3.5, Math.max(full, 20)); view.pitch = clamp(view.pitch, foot.pitch, top.pitch); view.yaw = clamp(view.yaw, top.yaw - 0.3, top.yaw + 0.3);
    camera.position.copy(eye); target.set(eye.x + Math.sin(view.yaw) * Math.cos(view.pitch) * 1000, eye.y + Math.sin(view.pitch) * 1000, eye.z - Math.cos(view.yaw) * Math.cos(view.pitch) * 1000); camera.lookAt(target);
    if (camera.fov !== view.fov) { camera.fov = view.fov; camera.updateProjectionMatrix(); } const big = clamp(view.fov / 9, 1, 3.4); if (Math.abs(big - flags.big) > 0.02) flags.place(big); camera.updateMatrixWorld();
  }
  const per = () => (view.fov * Math.PI) / 180 / innerHeight, turn = (dx, dy) => { view.yaw -= dx * per(); view.pitch += dy * per(); look(); };
  // (Zooming keeps what's under the pointer where it is.)
  function zoom(k, x = innerWidth / 2, y = innerHeight / 2) { const a = per(), dx = x - innerWidth / 2, dy = y - innerHeight / 2; view.fov = clamp(view.fov * k, 3.5, Math.max(full, 20)); const d = a - per(); view.yaw += dx * d; view.pitch -= dy * d; look(); }
  function tap(x, y) {
    const p = new THREE.Vector3(), near = flags.at.map((q, i) => { if (!q) return 1e9; p.set(q[0], flags.poles[i].position.y + TALL * flags.big * 0.6, -q[1]).project(camera); return Math.hypot(((p.x + 1) / 2) * innerWidth - x, ((1 - p.y) / 2) * innerHeight - y); }), i = near.indexOf(Math.min(...near));
    if (near[i] < 20) { flags.pull(i); left(); return; }
    p.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize(); const hit = strike(L, eye.x, -eye.z, eye.y, p.x, -p.z, p.y);
    if (hit && flags.onFace(...hit)) { flags.plant(...hit); left(); }
  }
  const held = new Map(); let moved = 0;
  panel.addEventListener('pointerdown', (e) => { if (e.target !== panel) return; e.preventDefault(); aim.hidden = true; held.set(e.pointerId, [e.clientX, e.clientY]); if (held.size === 1) moved = 0; else moved = 99; panel.setPointerCapture?.(e.pointerId); });
  panel.addEventListener('pointermove', (e) => {
    const p = held.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], apart = () => { const [a, b] = [...held.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    if (held.size === 1) { moved += Math.hypot(dx, dy); if (moved > 7) turn(dx, dy); p[0] = e.clientX; p[1] = e.clientY; return; }
    const [d0, x0, y0] = apart(); p[0] = e.clientX; p[1] = e.clientY; const [d1, x1, y1] = apart(); turn(x1 - x0, y1 - y0); if (d0 > 5 && d1 > 5) zoom(d0 / d1, x1, y1);
  });
  for (const ev of ['pointerup', 'pointercancel']) panel.addEventListener(ev, (e) => { if (!held.delete(e.pointerId)) return; if (ev === 'pointerup' && !held.size && moved < 8) tap(e.clientX, e.clientY); });
  panel.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * 0.0022), e.clientX, e.clientY); }, { passive: false });
  panel.addEventListener('click', (e) => { const what = e.target.closest?.('button')?.dataset.do; if (what === 'in') zoom(0.7); else if (what === 'out') zoom(1 / 0.7); else if (what === 'clear') { flags.clear(); left(); go.focus({ preventScroll: true }); } else if (what === 'go') start(); });
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab') return; e.stopImmediatePropagation(); if (e.type === 'keyup') { keys.delete(e.code); return; }
    const on = document.activeElement, button = panel.contains(on) && on.tagName === 'BUTTON' && on !== go;
    if (/^(Arrow|Key[WASD]$|Equal|Minus|Numpad(Add|Subtract))/.test(e.code)) { e.preventDefault(); keys.add(e.code); aim.hidden = false; }
    else if (e.code === 'KeyF' && !e.repeat) { aim.hidden = false; tap(innerWidth / 2, innerHeight / 2); }
    else if (['Space', 'Enter'].includes(e.code) && !button) { e.preventDefault(); if (!e.repeat) start(); } else if (e.code === 'Escape') start();
  }
  addEventListener('keydown', key, true); addEventListener('keyup', key, true); addEventListener('resize', look);
  function start() { removeEventListener('keydown', key, true); removeEventListener('keyup', key, true); removeEventListener('resize', look); panel.remove(); flags.place(1); camera.fov = was.fov; camera.updateProjectionMatrix(); canvas?.focus?.(); onStart(); }
  look(); let last = performance.now();
  return {
    target, view, look, tap, start, flying: true,
    update() {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (!keys.size) return;
      const k = (...c) => c.some((q) => keys.has(q)), v = innerHeight * 0.7 * dt; turn((k('ArrowLeft', 'KeyA') - k('ArrowRight', 'KeyD')) * v, (k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS')) * v); const z = k('Equal', 'NumpadAdd') - k('Minus', 'NumpadSubtract'); if (z) zoom(Math.exp(-z * dt * 1.3));
    },
  };
}
