import { trickName } from './challenge.js';
// Sweep along the underlying grade so the camera never bobs over takeoffs.
export function startFlyover(L, camera, touch, onStart, preview) {
  const R = L.run, summit = camera.position.clone(), facing = camera.quaternion.clone();
  const panel = document.createElement('div');
  panel.id = 'flyover';
  panel.innerHTML = `
    <style>
      body:has(#flyover) :is(#topbar,#meter,#btnTop,#touch,#toast,#grabHint){visibility:hidden}
      #flyover{position:fixed;inset:0;z-index:30;color:white;background:linear-gradient(0deg,#10163499,transparent 35%);font:800 12px/1.25 Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase}
      #flyover section{position:absolute;left:calc(5% + var(--sl));bottom:calc(7% + var(--sb));right:calc(5% + var(--sr));display:flex;align-items:end;justify-content:space-between;gap:16px;flex-wrap:wrap}
      #flyover strong{display:block;font:italic 1000 clamp(32px,6.5vw,90px)/1 Arial,sans-serif;letter-spacing:-.065em;margin:8px 0}
      #flyover b,#flyover button{background:#75dcff;color:#101634;padding:6px 10px}
      #flyover span{background:#101634;padding:6px 10px}
      #flyover button{border:0;font:inherit;text-transform:uppercase;letter-spacing:inherit;padding:15px 22px;cursor:pointer;transform:skew(-8deg)}
      #flyover button:hover{background:white}
      #flyover i{position:absolute;bottom:0;width:100%;height:4px;transform-origin:left;background:#75dcff}
    </style>
    <section><div><b>Slopestyle</b><span></span><strong>Apex Line</strong>
    ${R.kickers.length} tricks · Hold grabs while turning · Land in blue · ${L.course.challenge.limit} sec</div>
    <button>Skip preview</button></section><i></i>`;
  document.body.append(panel);
  const button = panel.querySelector('button'), bar = panel.querySelector('i'), label = panel.querySelector('span');
  const hint = touch ? '' : '  ·  Space';
  button.textContent += hint;
  button.focus({ preventScroll: true });
  let progress = 0, held = false, last = null;
  function ready() {
    progress = 1;
    camera.position.copy(summit);
    camera.quaternion.copy(facing);
    panel.querySelector('b').textContent = 'At the summit';
    label.textContent = touch ? 'Stick turns & spins' : 'Turn & spin ← →';
    button.textContent = 'Drop in' + hint;
    bar.hidden = true;
  }
  function advance() {
    if (progress < 1) return ready();
    panel.remove();
    removeEventListener('keydown', key, true);
    onStart();
  }
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation();
    if (['Space', 'Enter', 'Escape'].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) advance();
    }
  }
  addEventListener('keydown', key, true);
  button.onclick = advance;
  const target = camera.position.clone();
  function draw(t) {
    progress = t;
    const phase = t * Math.PI * 2;
    const s = R.top - 22 + (R.finish - R.top - 10) * (t - 0.27 * Math.sin(phase) / (2 * Math.PI));
    const [x, y] = R.at(s, 10 * Math.cos(phase));
    const [u, v] = R.at(s + 34);
    camera.position.set(x, L.landHeight(x, y) + 14 + 14 * (1 - t) ** 8, -y);
    target.set(u, L.landHeight(u, v) + 14, -v);
    camera.lookAt(target);
    camera.rotateZ(0.034 * Math.sin(phase));
    const i = R.kickers.findIndex(k => k.at > s + 5);
    label.textContent = i < 0 ? 'Finish' : `G${i + 1} · ${trickName(R.kickers[i])}`;
    bar.style.transform = `scaleX(${t})`;
  }
  function seek(t) {
    held = true;
    if (progress < 1) draw(Math.max(0, Math.min(0.999, t)));
  }
  if (preview !== null && Number.isFinite(+preview)) seek(+preview);
  else if (matchMedia('(prefers-reduced-motion: reduce)').matches) ready();
  else draw(0);
  return {
    target,
    get flying() { return progress < 1; },
    seek,
    update() {
      if (held || progress >= 1) return;
      const now = performance.now();
      const t = progress + Math.min(250, now - (last ?? now)) / 10000;
      last = now;
      if (t >= 1) ready(); else draw(t);
    },
  };
}
