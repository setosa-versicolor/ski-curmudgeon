// Ski Curmudgeon: the page's one entry point. Builds the mountain and everything on it, then runs
// the game: Chuck, his skis, the snow and the weather, day and night, the buttons and settings.
import { sector } from './freestyle.js';
import { num } from './tricks.js';
import * as THREE from 'three';
import { buildMountain } from './mountain.js';
import { dig } from './dig.js';
import { buildScenery } from './scenery.js';
import { buildTown } from './town.js';
import { makeGpuRenderer, makeGpuPost, sendOnce, convertMaterials, gpuSnow } from './gpu.js';
import { portFx, breathFx } from './gpufx.js';
import { warmUp, freeUploaded } from './gpumem.js';
import { lightenShadows } from './shadowlod.js';
import { pickLevels } from './lod.js';
import { chunkStatic } from './chunks.js';
import { weldStatic } from './weld.js';
import { Player } from './chuck.js';
import { SkiRun, records, clock } from './run.js';
import { ordinal } from './race.js';
import { Wind } from './snow/wind.js';
import { TrailMap } from './snow/trail.js';
import { Flakes } from './snow/flakes.js';
import { Particles } from './snow/particles.js';
import { BodyContact } from './snow/contact.js';
import { SNOW_UNIFORMS } from './snow/look.js';
import { getJson } from './net.js';
import { isTouchDevice, blockPageZoom, setupTouch } from './touch.js';
import { Sound } from './audio.js';
import { Music } from './music.js';
import { makeToast, makePlate } from './hud.js';
import { poster, dark, medal } from './posters.js';
import { medalFor, MEDALS } from './story.js';
import { RunMap } from './runmap.js';
import { castOf, chosen as saidWho, choose, rigFor, riders, dressPage } from './cast.js';
import { Results } from './results.js';
import { startFlyover } from './flyover.js';
import { Flags, startScout } from './scout.js';
import { Confetti } from './confetti.js';

blockPageZoom();
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const touch = isTouchDevice();
// Phones and tablets get a lighter version automatically; ?full forces the full one.
const lite = params.has('lite') || (touch && !params.has('full'));

// Same version tag as this module (set by tools/stamp.mjs), so the data is never stale either.
const versioned = (path) => path + new URL(import.meta.url).search;
const loadStep = (t, f) => window.__load?.(t, f) ?? Promise.resolve();

await loadStep('Reading the trail map…', 0.05);
// Which course: ?course=…, or the last one chosen, or the first.
const COURSE = 'skicurmudgeon.course';
const courses = await getJson(versioned('courses/index.json'));
let chosen = params.get('course'); if (!chosen) try { chosen = localStorage.getItem(COURSE); } catch { /* private mode */ }
let dugTo = 0;
const course = await getJson(versioned(`courses/${(courses.find((c) => c.id === chosen) ?? courses[0]).id}.json`));
// (Some are raced with friends, and never by himself. With them it's a race like any other, but for the Hoos: they've more sense. only: race.js.)
// (alone: he's in a lobby, but down this one by himself.)
const { Lobby, lately, alone } = await import('./lobby.js'), byself = alone(params.get('room'), course.id);
if (course.pals && params.get('room') && !byself) course.race = { ...course.pals, only: true };
const digging = dig(course, { lite, on: (k) => { const t = Math.floor(k * 10) / 10; if (t > dugTo) loadStep('Heaping up the mountain…', 0.05 + 0.15 * (dugTo = t)); } });   // (a big one, done off to one side meanwhile)

const canvas = $('game');
const renderer = await makeGpuRenderer(canvas, { lite });
// Chuck's realistic look (chuckrealize.js: sculpted, hair-card fur, knitted scarf) wherever WebGPU
// runs, phones too; where the browser has none and the renderer falls back to WebGL 2, his simpler
// model. ?chuck=game for the simpler one anywhere, ?chuck=real for the realistic one even there.
const realMod = params.get('chuck') === 'real' || (params.get('chuck') !== 'game' && (renderer.backend?.isWebGPUBackend || (course.pipe && !lite))) ? await import('./chuckrealize.js') : null;
let me = castOf(params.get('who') ?? saidWho());   // (who he is. Changed: become(), below)
const sculpted = realMod?.startSculpting(me.id);   // (a second or two of sums, done off to one side meanwhile: sdf.js)
const L = buildMountain(course, await digging);
renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 9000);

// ---------- the mountain ----------
await loadStep('Heaping up the mountain…', 0.2);
const scenery = buildScenery(L, { lite });
await loadStep('Lighting Hooville’s windows…', 0.35);
const town = await buildTown(versioned);
scene.add(scenery.group, scenery.sky, town.group);

// ---------- light: day and night ----------
// (Only the numbers change between them, so switching builds no new shaders.)
const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 10, far: 900 });
const alpine = course.id === 'apex-line';
if (L.run.pipe || alpine) {
  // Concentrate texels in the corridor to resolve branches and Chuck's skis.
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52 });
  sun.shadow.normalBias = 0.045;
}
sun.shadow.bias = L.run.pipe || alpine ? -0.00015 : -0.0008;
scene.add(hemi, sun, sun.target);
scene.background = new THREE.Color(); scene.fog = new THREE.FogExp2('#ffffff', 0);
const MODES = {
  day: alpine ? { sky: '#80bce7', fog: 0.00029, hemi: ['#accfff', '#b6d4fa', 1.28], sun: ['#fff5e4', 3.15], dir: [0.82, 0.74, -0.48], exposure: 1.02 } : L.run.pipe ? { sky: '#94c8ee', fog: 0.0017, hemi: ['#adcaff', '#accaee', 1.18], sun: ['#fff4e1', 3.1], dir: [0.82, 0.66, -0.29], exposure: 1.03 } : { sky: '#bcdcf5', fog: 0.00045, hemi: ['#d8ecff', '#f2ecff', 1.4], sun: ['#fff1dc', 2.4], dir: [0.45, 0.8, 0.35], exposure: 1.05 },
  // Night: dark and blue, so the town's warm windows stand out.
  night: { sky: '#0a1330', fog: 0.0006, hemi: ['#3d5488', '#161c31', 0.5], sun: ['#9db4ff', 0.5], dir: [-0.3, 0.9, 0.4], exposure: 1.2 },
};
if (L.course.light) MODES.day = L.course.light;   // (a course with a time of day of its own)
let night = false;
function setNight(on) {
  night = on;
  const m = MODES[on ? 'night' : 'day'];
  scene.background.set(m.sky); scene.fog.color.set(m.sky); scene.fog.density = m.fog * (L.course.fog ? L.course.fog / 0.00045 : 1);   // (a bigger mountain, thinner air)
  hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2];
  sun.color.set(m.sun[0]); sun.intensity = m.sun[1];
  renderer.toneMappingExposure = m.exposure;
  SNOW_UNIFORMS.uNight.value = on ? 1 : 0;
  SNOW_UNIFORMS.uAir.value.set(m.sky); SNOW_UNIFORMS.uSky.value.set(m.shine ?? m.sky); SNOW_UNIFORMS.uSunCol.value.set(m.sun[0]).multiplyScalar(m.sun[1]); SNOW_UNIFORMS.uSunDir.value.set(...m.dir).normalize();
  scenery.sky.visible = on;
  town.setNight(on); player.rig.setNight(on); post.setNight(on);
  shadowAt = -1e9;
  $('tbNight').firstElementChild.firstElementChild.setAttribute('href', on ? '#i-sun' : '#i-moon');
}
// The shadow map covers the ground round Chuck. On a phone it's redrawn about 30 times a second,
// not every frame: a shadow hardly moves in between. (When he's going so fast that his would trail
// by more than a dot of the map, it's every frame.)
const shadowPos = new THREE.Vector3(1e9, 0, 0);
let shadowAt = -1e9;
if (lite) sun.shadow.autoUpdate = false;
let flyover = null, toScout = false;   // (toScout: he's yet to look the face over, scout.js)
function moveSun() {
  const d = MODES[night ? 'night' : 'day'].dir, p = flyover?.flying ? flyover.target : player.model.position, now = performance.now();
  sun.position.set(p.x + d[0] * 400, p.y + d[1] * 400, p.z + d[2] * 400);
  sun.target.position.copy(p);
  if (lite && (now - shadowAt > 31 || shadowPos.distanceToSquared(p) > 0.07)) { sun.shadow.needsUpdate = true; shadowAt = now; shadowPos.copy(p); }
}

// ---------- the weather, and what it does to the snow ----------
const wind = new Wind();
if (params.has('wind')) wind.override = +params.get('wind');
if (params.has('snow')) wind.snowOverride = +params.get('snow');
const trail = new TrailMap(64, lite ? 512 : 1024);
trail.wind = wind;   // (prints fill faster while it snows hard)
const flakes = new Flakes(wind, lite ? { flakes: 6000, drift: 2500, near: 200 } : {});
const puffs = new Particles(L, wind, trail, lite ? 2500 : 6000);
scene.add(flakes.group, puffs.points);
const confetti = new Confetti(L, scene, { lite });   // (for the finish)

// ---------- Chuck ----------
await loadStep('Waking the curmudgeon…', 0.5);
const rigNow = () => rigFor(me, { lite, fur: realMod ? realMod.REAL_FUR : null }), player = new Player(L, camera, canvas, await rigNow());
player.wind = wind;
scene.add(player.model, player.rig.clothGroup);

const sound = new Sound();   // (starts on the first tap or key press)
sound.hush = !!course.night;
const music = sound.music = new Music(sound, course.music);
let contact = new BodyContact(player.rig, L, trail);
const rnd = Math.random;
player.onJump = () => sound.jump();
// Footprints, and snow kicked up as he goes.
player.onStep = (x, y, z, heading, side, run) => {
  const d = L.snowDepthAt(x, y), j = () => rnd() - 0.5;
  sound.step(run, d);
  // No two prints alike: a little turn of the foot, size and depth; a toed-out stance.
  const Z = player.rig.size; trail.stamp(x, -y, heading + j() * 0.2 + side * 0.12, (run ? 0.62 : 0.5) * Z * (1 + j() * 0.16), 0.26 * Z * (1 + j() * 0.2), 0.9 + j() * 0.2, (0.3 + d * 0.6) * (1 + j() * 0.3), { side, kick: run ? 1 : 0.2 });
  puffs.kick(x, -y, z + d * 0.6, heading, run, Math.round((run ? 12 : 6) * Math.min(2.6, d / 0.25)));   // more spray the deeper it is
};
// Wading: the snow he moves is wherever his body touches it (snow/contact.js), not a set trench.
let plowed = 0;
player.onMove = (x, y, z, heading, dist) => {
  plowed += dist;
  if (plowed < 0.3 || !player.onGround) return;
  plowed = 0;
  const T = contact.touching;
  if (T.leg + T.body + T.arm > 0) sound.plow(L.snowDepthAt(x, y));
};
player.onLand = (x, y, z, impact) => {
  sound.land(impact);
  const s = Math.min(1, impact / 12);
  const Z = player.rig.size; trail.stamp(x, -y, player.heading, (0.9 + s * 0.5) * Z, (0.8 + s * 0.4) * Z, 1, 0.6);
  puffs.burst(x, -y, z + L.snowDepthAt(x, y) * 0.6, Math.round(20 + 40 * s), 0.6 + s);
};
// Skidding: a spray of snow and marks behind his feet. Belly-sliding leaves a body-wide groove.
player.onSlide = (x, y, z, dir, speed) => {
  const d = L.snowDepthAt(x, y), Z = player.rig.size;
  if (player.belly) trail.furrow(x - Math.cos(dir) * 0.4, -(y - Math.sin(dir) * 0.4), x, -y, 0.95 * Z, 0.8, 0.35 + d * 0.6); else trail.stamp(x, -y, dir, 0.9 * Z, 0.55 * Z, 0.75, 0.3 + d * 0.6);
  puffs.kick(x, -y, z + d * 0.5, dir, true, Math.round(4 + speed * 0.8));
};
player.onShake = (x, y, z, amount) => puffs.shakeOff(x, -y, z, amount);
player.onBreath = (mouth, heading) => puffs.breath(mouth, heading, night);
player.onTumble = () => sound.tumble();
player.onTumbleImpact = (x, y, z) => {
  // A belly flop: a big crater and a burst of powder, and he ends up caked in snow.
  const Z = player.rig.size; trail.stamp(x + Math.cos(player.heading) * 0.8 * Z, -(y + Math.sin(player.heading) * 0.8 * Z), player.heading, 2.2 * Z, 1.1 * Z, 1, 1.2);
  puffs.burst(x, -y, z + 0.3, 80, 1.5);
};
// While he slides, his whole body ploughs a groove, centred on his torso, as long as he is.
player.onTumbleSlide = (x, y, z, heading, speed) => {
  const Z = player.rig.size, cx = x + Math.cos(heading) * 1.1 * Z, cy = y + Math.sin(heading) * 1.1 * Z;
  trail.stamp(cx, -cy, heading, 2.3 * Z, 0.9 * Z, 0.85, 0.55);
  if (speed > 0.6 && rnd() < 0.5) puffs.kick(cx + Math.cos(heading) * 1.1, -(cy + Math.sin(heading) * 1.1), z + 0.2, heading, true, 4);
};
// Where he comes to rest: a full body print, a little deeper, with the arms' V ahead.
player.onTumbleRest = (x, y, z, heading) => {
  const Z = player.rig.size, at = (d, side = 0) => [x + (Math.cos(heading) * d - Math.sin(heading) * side) * Z, -(y + (Math.sin(heading) * d + Math.cos(heading) * side) * Z)];
  trail.stamp(...at(1.1), heading, 2.4 * Z, Z, 1, 0.7);
  for (const s of [-1, 1]) trail.stamp(...at(2.35, s * 0.55), heading + s * 0.75, 1.1 * Z, 0.35 * Z, 1, 0.5);
};
// Chuck's quirks (character.js): the sneeze's spray, the powder he flings up, snow dusted off.
const onQuirk = player.rig.onQuirk = (name) => {
  const r = player.rig;
  if (name === 'sneezeIn') sound.sneezeIn();
  if (name === 'yawn') sound.yawn();
  if (name === 'sneeze') {
    sound.sneeze();
    const m = r.mouthWorld(), fx = Math.cos(player.heading), fz = -Math.sin(player.heading);
    for (let k = 0; k < 26; k++) {
      const s = 1.5 + rnd() * 2.5;
      puffs.spawn(m.x, m.y, m.z, fx * s + (rnd() - 0.5) * 1.2, -0.4 + rnd(), fz * s + (rnd() - 0.5) * 1.2, 0.5 + rnd() * 0.6, 0.05 + rnd() * 0.08, night ? 0.3 : 0.45, 2, 2.5);
    }
  }
  if (name === 'fling') {
    // Up it goes, and most of it comes down on him.
    for (const sd of [-1, 1]) {
      const p = r.handWorld(sd);
      for (let k = 0; k < 18; k++) puffs.spawn(p.x, p.y + 0.1, p.z, (rnd() - 0.5) * 2, 3 + rnd() * 2.5, (rnd() - 0.5) * 2, 1.3 + rnd(), 0.08 + rnd() * 0.12, 0.85, 6, 1.0);
    }
    r.snow = Math.min(0.17, r.snow + 0.15);   // (a dusting: under what makes him stop to shake)
    sound.plow(0.7);
  }
  if (name === 'shake') puffs.shakeOff(player.pos.x, -player.pos.y, player.pos.z, 0.2);
  if (name === 'brush' && (r.cover > 0.05 || r.snow > 0.05)) {
    for (const sd of [-1, 1]) { const p = r.handWorld(sd); for (let k = 0; k < 4; k++) puffs.spawn(p.x, p.y, p.z, (rnd() - 0.5) * 1.5, rnd(), (rnd() - 0.5) * 1.5, 0.7, 0.06 + rnd() * 0.06, 0.8, 5, 1.2); }
    r.caked.shed(0.85); r.snowedOn(); r.snow *= 0.8;
  }
};
// Clumps of snow dropping off him as his coat fades.
const onClumpFall = player.rig.onClumpFall = (p) => {
  puffs.spawn(p.x, p.y, p.z, (rnd() - 0.5) * 0.6, 0.3, (rnd() - 0.5) * 0.6, 3, 0.18 + rnd() * 0.1, 0.95, 9.8, 0.2, 0);
  puffs.burst(p.x, p.z, p.y, 6, 0.25);
};

// ---------- on the page ----------
// Per-frame text is written only when it changes (each write makes the browser lay the page out again).
const setText = (id, text) => { const e = $(id); if (e.__text !== text) { e.__text = text; e.textContent = text; } };
const toast = makeToast($('toast')), plate = makePlate($('meterLabel'));
let fading = false;
function fade(fn) {
  if (fading) return; fading = true;
  $('fade').classList.add('on');
  setTimeout(() => { try { fn(); } finally { $('fade').classList.remove('on'); fading = false; } }, 240);
}
const goalsOf = (id) => courses.find((c) => c.id === id)?.medals;
// (The Hoos he races, on a course with a race.)
let hooGear = null, makeHoo = null;
if (L.course.race) { const { Hoo, HooGear } = await import('./hoo.js'); hooGear = new HooGear(scene, L.course.race.field); makeHoo = (spec, i) => new Hoo(i, scene, hooGear); }
const run = new SkiRun({ L, scene, player, lite, puffs, trail, sound, toast, fade, touch, makeHoo, me, goals: goalsOf(course.id), onHome: (end) => { home(end); lobby?.home(end); }, onResults: (end) => { lobby?.done(); show('results'); results.show(end); }, onOut: (over) => lobby?.lost(over), onRail: (on, r) => sound.rail(on, r?.box) });
// (In the dark, by his lamp: before any material's made, so each knows what light there is.)
const lampLook = run.lamp ? new (await import('./lamplook.js')).LampLook(L, run.lamp, { scene, player, hemi, sun, sky: scenery.sky, lite }) : null;


// Grabs, in the air: a button each for four of them, or 1 to 4. In the halfpipe, which four they are goes by how
// far round he's turned and flipped; anywhere else they stay put (freestyle.js). The Grab button (or Shift, or J) is always the third.
// (Touch and keyboard are kept apart, so releasing one finger can't cancel a key.)
const grabPad = $('grabPad'), callout = $('grabCall'), fingers = new Map(), PAD_AIR = 0.75;   // (the pad's not worth bringing up for less than this in the air, s)
let shownRow, padUp = false, lookT = 0, grabbed = 0;
if (alpine) document.body.classList.add('apex');
if (L.run.pipe) { player.dist = 8; document.body.classList.add('pipe'); }
for (let slot = 0; slot < 4; slot++) {
  const b = document.createElement('button');
  b.onpointerdown = e => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    // (As good as landed: too late for a grab. He means the Jump button, that's under here.)
    if (!L.run.pipe && run.skis.on && run.skis.aloft() < 0.2) { player.holdJump = true; player.ride?.jump(); return; }
    fingers.set(e.pointerId, slot);
  };
  // Slide across the pad without lifting the grabbing thumb.
  b.onpointermove = e => {
    if (!fingers.has(e.pointerId)) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    if (hit?.parentElement === grabPad) fingers.set(e.pointerId, [...grabPad.children].indexOf(hit));
  };
  b.onlostpointercapture = e => { fingers.delete(e.pointerId); player.holdJump = false; };
  grabPad.append(b);
}
addEventListener('blur', () => fingers.clear());
function updateGrab(dt) {
  const { skis, chain } = run, s = skis.s, flying = skis.on && s.air && !run.done;
  // (Elsewhere than in a pipe, only for a proper flight; and not while the Jump button's still making it one.)
  if (!flying) { padUp = false; lookT = 0; }
  else if (!padUp && (lookT -= dt) <= 0) { lookT = 0.08; padUp = !!L.run.pipe || (!s.spring && s.airT > 0.1 && skis.aloft() > PAD_AIR - Math.min(0.35, s.airT)); }
  document.body.classList.toggle('flying', padUp);
  const row = flying ? sector(s.spinAcc, s.flipAcc) : 'Straight';
  const key = [...player.keys].reverse().find(k => /^(Digit|Numpad)[1-4]$/.test(k));
  const slot = [...fingers.values()].at(-1) ?? (key ? Number(key.at(-1)) - 1 : skis.reaching && s?.airT > 0.05 ? 2 : null);
  if (s) s.grab = flying ? chain.press(dt, slot, s) : null;
  if (!padUp) fingers.clear();
  // (Each new one he gets hold of: a sound, higher every time.)
  const n = flying ? chain.history.length : 0; if (n > grabbed) sound.grab(n - 1); grabbed = n;
  const labels = chain.offers(row).map((name, i) => flying && i === slot ? s.grab : name);
  const challenge = run.challenge;
  const requested = challenge?.gates[challenge.cleared]?.grab;
  const hint = (chain.steady ? '' : row + '  ·  ') + labels.map((name, i) => (i + 1) + ' ' + name).join('   ');
  if (hint + requested !== shownRow) {
    shownRow = hint + requested;
    $('grabHint').textContent = hint;
    labels.forEach((name, i) => { grabPad.children[i].textContent = name; grabPad.children[i].classList.toggle('requested', !!requested && name === requested); });
  }
  setText('grabCall', flying && s.grab ? s.grab + (run.tricks?.held ? '  +' + num(run.tricks.held) : '') : '');
  setText('grabBonus', flying ? [chain.highlight, chain.names.size > 1 ? chain.names.size + ' moves' : ''].filter(Boolean).join(' · ') : '');
  document.body.classList.toggle('grabbing', !!callout.textContent || !!$('grabBonus').textContent);
}
// Somebody else, from now on (cast.js): made ready behind the card, and swapped for whoever he was. (Asked for another meanwhile: them, after.)
let changing = null, whoFrom = null, closing = false, drawn = null;   // (closing: he's said that's him, and is waiting. drawn: told when the next frame's drawn.)
const openWho = (from = null) => { whoFrom = from; show('who'); };
function become(id) {
  if (lobby?.racing) { toast('Finish the race first.'); return; }
  me = castOf(id); choose(me.id); dressPage(me); closing = false;
  if (me !== run.ctx.me) changing ??= dressed().catch((e) => { console.warn('no change of character:', e); location.reload(); }).finally(() => { changing = null; document.body.classList.remove('dressing'); if (closing) { closing = false; closeCard(); } });   // (remembered, so it'll be them when it's loaded again)
}
async function dressed() {
  // (Seen to be getting on with it all along: how far he's got, and a frame between one bit and the next.)
  const getting = (k) => { document.body.style.setProperty('--ready', k.toFixed(3)); return new Promise((r) => setTimeout(r, 34)); };
  document.body.classList.add('dressing'); await getting(0.04); await getting(0.05);   // (the card first)
  for (let who; (who = me) !== run.ctx.me;) {
    await realMod?.startSculpting(who.id); await getting(0.2); if (who !== me) continue;
    const rig = await rigNow(), its = [rig.root, rig.clothGroup]; await getting(0.3); await realMod?.realize(rig); await getting(0.36); for (const g of its) await convertMaterials(g);
    rig.setNight(night); if (lite) for (const g of its) lightenShadows(g, sun);
    await tryOn(rig, () => who === me, (k) => getting(0.36 + 0.64 * k));
    if (who !== me) { scene.remove(...its); forget(rig); continue; }   // (changed his mind)
    const old = player.rig; if (player.tumble) run.toTop(true);
    Object.assign(rig, { onQuirk, onClumpFall }); rig.root.position.copy(old.root.position); rig.root.quaternion.copy(old.root.quaternion);
    player.be(rig); scene.remove(old.root, old.clothGroup); lampLook?.worn(rig); contact = new BodyContact(rig, L, trail); rig.setNight(night);
    run.be(who); lobby?.be(who); forget(old); shadowAt = -1e9;
  }
}
// The first time anything's drawn, how to draw it has to be worked out, and all of somebody at once is seconds of nothing moving. So they're drawn a
// few materials at a time, a frame each, down under the snow where nobody sees.
async function tryOn(rig, still, step) {
  const its = [rig.root, rig.clothGroup], kinds = new Map(), was = its.map((g) => g.position.clone());
  for (const g of its) g.traverse((o) => { if (!o.material) return; const k = [o.material].flat().map((m) => m.uuid) + Object.keys(o.geometry.attributes).join() + !!o.isInstancedMesh + o.castShadow + o.receiveShadow; if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push([o, o.layers.mask, o.frustumCulled]); o.layers.mask = 0; });
  rig.root.position.copy(player.rig.root.position); for (const g of its) { g.position.y -= 5; scene.add(g); }
  // (As many at once as go by without a hitch: more each time, till one shows, by how much longer a frame took than the quickest has.)
  const all = [...kinds.values()], frame = () => new Promise((r) => { drawn = () => r(performance.now()); }); let many = 1, quick = 1e9, t = await frame();
  for (let n = 0; n < all.length;) {
    if (!still()) return;
    const some = all.slice(n, n += many).flat(); for (const [o, mask] of some) { o.layers.mask = mask; o.frustumCulled = false; }
    shadowAt = -1e9; const at = await frame(), ms = at - t; for (const [o] of some) o.layers.mask = 0;
    t = at; quick = Math.min(quick, ms); many = ms < quick + 60 ? Math.min(6, many * 2) : ms > quick + 150 ? Math.max(1, many >> 1) : many; step(Math.min(1, n / all.length));
  }
  for (const kind of kinds.values()) for (const [o, mask, culled] of kind) { o.layers.mask = mask; o.frustumCulled = culled; }
  its.forEach((g, i) => g.position.copy(was[i]));
}
// (What the one before was made of. Not what's shared: a texture may be.)
function forget(rig) { const gone = new Set(); for (const g of [rig.root, rig.clothGroup]) g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) gone.add(o.geometry); for (const m of [o.material].flat()) if (m) gone.add(m); }); for (const q of gone) q.dispose(); }
let paused = false, carded = false, lobby = null;   // (lobby: racing friends, lobby.js)
const cards = ['settings', 'intro', 'courses', 'results', 'lobby', 'who'];
let covered = 0;   // (when a card that hides the whole game came up. carded: there's one up; paused: and the game's stopped for it. A race against friends stops for nobody.)
const show = (id) => { for (const c of cards) $(c).classList.toggle('on', c === id); carded = !!id; paused = carded && !lobby?.racing; covered = paused && (id === 'courses' || id === 'results') ? performance.now() : 0; const c = id && $(id); if (c && !c.contains(document.activeElement)) { c.tabIndex = -1; c.focus({ preventScroll: true }); } };   // (so Tab goes to what's on it)
function openIntro() { $('ctlTouch').style.display = touch ? '' : 'none'; $('ctlKeys').style.display = touch ? 'none' : ''; show('intro'); }
// The courses to choose from, a poster each. Picking one shows what it's like, and his best on it; then off he goes.
// (Another one is another mountain: the page starts afresh with it, so it's worth a second tap.)
let picked = course.id;
const bestOn = (id) => { const best = records(), t = best[`time.${id}`], place = best[`place.${id}`], pts = best[`score.${id}`]; return pts ? `${num(pts)} points` : best[`gates.${id}`] ? `${best[`gates.${id}`]} of ${goalsOf(id).gates[0]} gates` : t ? `${place ? ordinal(place) + ', ' : ''}${clock(t)}` : ''; };
const medalOn = (id) => { const r = records(); return medalFor(goalsOf(id), { place: r[`place.${id}`], time: r[`time.${id}`], score: r[`score.${id}`], gates: r[`gates.${id}`] ?? (r[`score.${id}`] ? goalsOf(id)?.gates?.[0] : 0) }); };   // (a score there from before gates were counted: he'd done them all)
// (withPals: only the ones that can be raced with friends; and that's what they're picked for.)
let withPals = false;
const together = (c) => !!(c.race || c.pals);   // (friends can go down it together)
const pals = () => { if (lobby.on) { if (picked === course.id && !lobby.solo) lobby.gather(); else lobby.take(picked); } else if (picked === course.id && course.race) lobby.open(); else goTo(picked, 'new'); };
const ski = () => { if (withPals) pals(); else if (picked === course.id && lobby.on && !lobby.solo) lobby.gather(); else if (picked === course.id) { if (lobby.on) lobby.aside(); else closeCard(); run.toTop(); } else if (lobby.on) lobby.alone(picked); else goTo(picked); };
function pick(id) {
  picked = id; const c = courses.find((q) => q.id === id), best = bestOn(id);
  for (const b of $('courseList').children) b.setAttribute('aria-pressed', b.dataset.course === id);
  $('pickName').textContent = c.name; $('pickAbout').textContent = c.about; $('pickBest').textContent = best ? `Your best: ${best}` : 'Not skied yet';
  // (With friends there, wherever it is it's all of them.)
  const on = !!lobby?.on, here = id === course.id, there = here && on && !lobby.solo; $('pickGo').hidden = withPals; $('pickGo').textContent = there ? 'To your friends' : here ? 'Start again' : on ? 'Ski it alone' : 'Ski it';
  $('pickPals').hidden = !together(c) || (there && !withPals); $('pickPals').textContent = !on ? 'With friends' : there ? 'To your friends' : lobby.busy ? 'Everyone here next' : 'Take everyone here';
}
const shown = () => (withPals ? courses.filter(together) : courses);
// (after: he's just been down one, and this is what it was worth: its poster gets a stamp, and the next is picked for him.)
// (friends: the ones for racing friends, or not; as it was, if nobody says.)
function openCourses(after = null, friends = !!lobby?.on) {
  withPals = friends; $('wallTitle').textContent = friends ? 'With friends' : 'Pick a course'; $('wallPals').setAttribute('aria-pressed', friends); $('wallPals').querySelector('use').setAttribute('href', friends ? '#i-peak' : '#i-pals'); $('wallPals').lastElementChild.textContent = friends ? 'On my own' : lobby?.on ? 'With friends' : lately() ? 'Back to your friends' : 'Play with friends';
  const list = $('courseList'); list.textContent = '';
  for (const c of shown()) {
    const b = document.createElement('button'), name = document.createElement('b'), kind = document.createElement('small'), best = bestOn(c.id);
    b.className = dark.has(c.id) ? 'poster dark' : 'poster'; b.dataset.course = c.id; b.innerHTML = poster(c.id); name.textContent = c.name; kind.textContent = c.kind; name.append(kind); b.append(name);
    if (best) { const t = document.createElement('i'); t.textContent = best; b.append(t); }
    { const n = medalOn(c.id); if (n) { const m = document.createElement('span'); m.className = `medal${after && c.id === course.id ? ' new' : ''}`; m.innerHTML = medal(n); m.setAttribute('aria-label', `${MEDALS[n]} medal`); b.append(m); } }
    tapScroll(b, () => { if (picked === c.id) ski(); else pick(c.id); });
    list.append(b);
  }
  const all = shown(), done = courses.filter((c) => bestOn(c.id)), i = all.findIndex((c) => c.id === course.id), round = [...all.slice(i + 1), ...all.slice(0, Math.max(0, i))];
  $('courseTally').textContent = friends ? '' : done.length ? `${done.length} of ${courses.length} skied` : '';
  pick(after ? (round.find((c) => !done.includes(c)) ?? round[0]).id : i < 0 ? all[0].id : course.id); show('courses');
  list.querySelector('[aria-pressed="true"]').scrollIntoView({ block: after ? 'center' : 'nearest' });
}
// Over the line: paper in the air, and the map of his run begun. When he's come to a stop, it's shown (run.js, results.js).
// From there: again, or (or if he does nothing) on to the courses. Either way he's back at the top behind it.
const results = new Results({ sound, on: { again: () => { if (lobby?.on && !lobby.solo) { lobby.gather(); return; } run.toTop(true); show(null); results.hide(); }, courses: () => { run.toTop(true); openCourses(true); results.hide(); } } });
function home(end) {
  const R = L.run, half = (R.pipe?.lip ?? 5) + 1, s = run.skis.s, salvo = (n, at, up, on) => { for (const w of [-half, half]) { const [x, y] = R.at(at, w), h = R.headingAt(at), side = -Math.sign(w) * 3.5; confetti.fire(n, x, y, L.terrainHeight(x, y) + 2.2, Math.cos(h) * on - Math.sin(h) * side, Math.sin(h) * on + Math.cos(h) * side, up); } };
  if (!end.cut) { salvo(lite ? 42 : 80, R.finish + 9, 9, Math.hypot(s.vx, s.vy) * 0.75); if (end.medal || end.best || end.first) setTimeout(() => { if (run.end === end && !run.shown) { salvo(lite ? 42 : 80, R.frame(player.pos.x, player.pos.y).s + 2, 10, 1); } }, 2600); }
  results.prepare(end, new RunMap(L, { trees: scenery.trees, pts: run.story.pts, torches: run.lamp?.torches }));
}
tapScroll($('rAgain'), () => results.on.again());
tapScroll($('rPick'), () => results.on.courses());
function goTo(id, room = null) {
  try { localStorage.setItem(COURSE, id); } catch { /* private mode */ }
  const q = new URLSearchParams(location.search); q.set('course', id);
  if (id === 'apex-line' || id === 'the-bad-idea') q.delete('play');
  q.delete('preview'); q.delete('room'); if (room) q.set('room', room);
  location.search = q;
}
// (In a race it's back onto the course, not to the top of it: run.js.)
if (course.race) { $('btnTop').firstChild.data = 'Reset'; for (const e of document.querySelectorAll('.toTop')) e.textContent = 'back on the course, if you’re stuck'; for (const e of document.querySelectorAll('.topKey')) e.textContent = 'Reset'; }
const actions = { jump: () => { if (!paused) player.jump(); }, skis: () => { if (!paused) run.clipIn(); }, top: () => { if (paused) return; if (run.end) run.results(); else if (run.race) run.reset(); else run.toTop(); }, night: () => { if (!lampLook) setNight(!night); } };
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (carded) {
    // (A button he's got to with Tab: Enter or Space presses it, as anywhere.)
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.overlay.on button:focus-visible')) { if (results.open) results.stay = true; return; }
    if (results.open) { results.stay = true; const k = e.key === 'Enter' || e.key === 'Escape' ? 'courses' : e.code === 'KeyR' ? 'again' : null; if (k) { e.preventDefault(); results.on[k](); } else if (e.key === ' ') results.skip(); return; }
    const open = $('courses').classList.contains('on'), across = open && /^Arrow/.test(e.key) ? getComputedStyle($('courseList')).gridTemplateColumns.split(' ').length : 0;
    const step = across && { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across }[e.key];
    if (step) { e.preventDefault(); const all = shown(), to = all[all.findIndex((c) => c.id === picked) + step]; if (to) { pick(to.id); const b = $('courseList').querySelector('[aria-pressed="true"]'); b.scrollIntoView({ block: 'nearest' }); if ($('courseList').contains(document.activeElement)) b.focus(); } }
    else if (across === 0 && /^Arrow(Left|Right)$/.test(e.key) && $('who').classList.contains('on')) { const all = [...$('whoList').children], i = all.findIndex((b) => b.dataset.who === me.id); const b = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length]; become(b.dataset.who); if ($('whoList').contains(document.activeElement)) b.focus(); }
    else if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); if (open && e.key === 'Enter') ski(); else closeCard(); }
    return;
  }
  if (e.code === 'KeyE') actions.skis();
  if (e.code === 'KeyR') actions.top();
  if (e.code === 'KeyN') actions.night();
  if (e.code === 'KeyC') openCourses();
  if (e.code === 'KeyV') scout();
  if (e.code === 'Slash') openIntro();
});
// Backup: if detection missed a touch screen, switch the touch controls on at the first touch.
let touchReady = false; byKey($('btnTop'), () => actions.top());
const enableTouch = () => { if (!touchReady) { touchReady = true; setupTouch(player, canvas, actions); } };
if (touch) enableTouch();
else {
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') enableTouch(); }, { capture: true });
  // (With a mouse, the Top button by itself.)
  $('btnTop').addEventListener('pointerdown', (e) => { if (!touchReady) { e.preventDefault(); e.stopPropagation(); actions.top(); } });
}
// Buttons act on press, for touch and mouse alike; in a card that may scroll, on release, and only
// if the finger stayed put.
// (byKey: with the keyboard, or read out: a click with no press before it.)
function byKey(el, fn) { el.addEventListener('click', (e) => { if (e.detail === 0) { e.preventDefault(); e.stopPropagation(); fn(); } }); }
function tap(el, fn) { byKey(el, fn); el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }); }
function tapScroll(el, fn) {
  let down = null; byKey(el, fn);
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); down = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointermove', (e) => { if (down?.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) down = null; });
  for (const ev of ['pointercancel', 'pointerleave']) el.addEventListener(ev, () => { down = null; });
  el.addEventListener('pointerup', (e) => { if (down?.id !== e.pointerId) return; down = null; e.preventDefault(); e.stopPropagation(); fn(); });
}
// A face to find a way down: looked over from across the valley first, and again whenever he likes. (From the top, after.)
const flags = L.ravine?.face ? new Flags(L, scene) : null;
// (friends: from where they gather, and back there after. In a race against them there's no stopping to look.)
function scout(friends = false) {
  if (!flags || flyover || carded || paused || (course.race && friends !== true)) return; toScout = false; if (!friends) run.toTop(true); paused = true;
  flyover = startScout(L, camera, flags, { touch, ways: run.ways, go: friends ? 'Back to the others' : 'Drop in', onStart: () => { flyover = null; paused = false; if (friends) lobby.looked(); } });
}
if (flags && !course.race) { $('tbScout').hidden = false; tap($('tbScout'), () => scout()); }
const INTRO = 'skicurmudgeon.intro';
const INTRO_V = '7';   // (how-to card's edition: a new one, with something new to do in it, is shown once more)
const closeCard = () => {
  const up = (id) => $(id).classList.contains('on');
  if (up('who')) { if (changing) { closing = true; return; } choose(me.id); const to = whoFrom; whoFrom = null; if (to) { show(to); return; } }
  if (up('intro')) { try { localStorage.setItem(INTRO, INTRO_V); } catch { /* private mode */ } if (!saidWho() && !asked) { openWho(); return; } }
  if (asked) { const to = asked; asked = null; lobby.open(to, byself); if (byself) show(null); } else if (lobby?.on && !lobby.solo && !lobby.racing && !lobby.waiting) lobby.gather(); else show(lobby?.on && (lobby.solo ? lobby.waiting : !lobby.racing) ? 'lobby' : null);
  if (toScout) scout();
};
tap($('tbNight'), actions.night);
tap($('tbSettings'), () => show('settings'));
tap($('tbCourses'), () => openCourses());
// (With nobody there yet, that's what it's for: the lobby comes first, and then a course.)
tapScroll($('wallPals'), () => { if (lobby.on) openCourses(null, !withPals); else lobby.open(lately()); });
tapScroll($('coursesDone'), closeCard);
tapScroll($('pickGo'), ski);
// Friends (lobby.js): together on any course that's a race, and still there on the others. (?room=…: he's been asked to one. 'new': he's just asked for one.)
let asked = params.get('room');
{ const solo = !course.race || byself, called = (id) => courses.find((c) => c.id === id)?.name ?? 'another course';
lobby = new Lobby({ solo, called, onOn: () => { $('tbPals').hidden = !(solo && lobby.on); }, run, player, camera, show, results, toast, tap: tapScroll, tidy: () => hooGear.sync(), dress: solo ? null : (await import('./pals.js')).dresser(scene), touch, relay: params.get('relay') === 'local' ? 'ws://localhost:8787' : undefined, course, known: (id) => courses.some((c) => c.id === id && together(c)), go: goTo, change: () => openCourses(null, lobby.on), scout: flags && !solo && { look: () => { show(null); scout(true); }, stop: () => flyover?.start() } }); }
tap($('tbPals'), () => { if (!paused && !flyover) lobby.gather(); });
tapScroll($('pickPals'), () => { if (!$('pickPals').disabled) pals(); });
tapScroll($('setSound'), () => { sound.unlock(); sound.setOn(!sound.on); $('setSound').setAttribute('aria-checked', sound.on); });
$('setSound').setAttribute('aria-checked', sound.on);
tapScroll($('setMusic'), () => { sound.unlock(); music.setOn(!music.on); $('setMusic').setAttribute('aria-checked', music.on); });
$('setMusic').setAttribute('aria-checked', music.on);
// (Nobody's looking: nobody's listening either.)
document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));
tapScroll($('setCool'), () => setCool(!coolMode));
tapScroll($('setHelp'), openIntro);
tapScroll($('setWho'), () => openWho('settings'));
tapScroll($('wallWho'), () => openWho('courses'));
tapScroll($('whoDone'), closeCard);
for (const el of document.querySelectorAll('.riders')) riders(el, tapScroll, become);
dressPage(me);
tapScroll($('setDone'), closeCard);
tapScroll($('introOk'), closeCard);
tapScroll($('crashBtn'), () => window.__crashes?.show());
// (The crash reports: only once there are some.)
window.__flightMenu = () => { const n = window.__crashes?.count() ?? 0; $('crashBtn').style.display = n ? '' : 'none'; $('crashCount').textContent = n; };
window.__flightMenu();

// ---------- ready the picture ----------
await loadStep('Grooming the run…', 0.6);
const post = makeGpuPost(renderer, scene, camera, { lite }); sendOnce(renderer, scene);
chunkStatic(scene);                       // (big meshes cut into tiles, so the parts out of view aren't drawn)
await sculpted; await realMod?.realize(player.rig);
(await import('./grain.js')).drawGrain(renderer, { lite, rock: !!L.ravine });
await convertMaterials(scene);
await loadStep('Letting it snow…', 0.75);
portFx(scene);
const breath = breathFx(scene);
// (Snow that breaks off and comes down, where there's some; and the ice.)
let wildLook = null, iceLook = null;
if (run.wild) { wildLook = run.wild.look = new (await import('./snow/lipslook.js')).LipsLook(L, run.wild.lips, run.wild.slide, scene, { lite }); if (run.wild.ice) iceLook = new (await import('./cave.js')).IciclesLook(run.wild.ice, scene); }
const fallsLook = run.race?.falls ? run.race.look = new (await import('./topplelook.js')).FallsLook(L, run.race.falls, scene, { lite }) : null;
const trapsLook = run.race?.traps ? new (await import('./trapslook.js')).TrapsLook(L, run.race.traps, scene, { lite, puffs, powder: fallsLook.powder }) : null;
const ballsLook = run.balls ? new (await import('./snow/ballslook.js')).BallsLook(run.balls, scene, { lite, puffs }) : null;
const snow = await gpuSnow(L, trail, scene, renderer, { lite, puffs, slide: wildLook?.map });
weldStatic(scene);                        // (each distinct vertex stored once)
if (lite) lightenShadows(scene, sun);
if (lampLook) { lampLook.ready(scenery.group); $('tbNight').style.display = 'none'; }   // (it's always night there)
// (The avalanche, where there is one.)
const slideLook = run.race?.slide ? new (await import('./avalanchelook.js')).AvalancheLook(L, run.race.slide, scene, { lite, puffs }) : null;

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = player.baseFov = w / h < 1 ? 72 : 60;   // a wider view on a phone held upright
  camera.updateProjectionMatrix();
}
visualViewport?.addEventListener('resize', resize);
addEventListener('resize', resize);

// ---------- adaptive resolution ----------
// Full sharpness (up to 2 pixels per screen point) whenever the machine keeps up. When a heavy
// stretch holds the frame rate under ~40 fps, the resolution steps down a notch, and steps back up
// once frames are quick again. A notch that proved too slow is only retried after a while, waiting
// longer each time, so it doesn't see-saw. ?dpr=1.5 (or any number) pins the resolution instead.
const DPR_MAX = Math.min(devicePixelRatio, lite ? 1.5 : 2), DPR_MIN = Math.min(DPR_MAX, Math.max(1, DPR_MAX * 0.6));
const dprPinned = Number(params.get('dpr')) > 0 ? Number(params.get('dpr')) : 0;
const res = { dpr: dprPinned || renderer.getPixelRatio(), ft: 1 / 60, slow: 0, fast: 0, hold: 5, last: 0, failed: new Map(), check: null, noDropUntil: 0 };
renderer.setPixelRatio(res.dpr); resize();
function adaptResolution() {
  const now = performance.now(), raw = res.last ? (now - res.last) / 1000 : 0;
  res.last = now;
  if (dprPinned || document.hidden || raw <= 0 || raw > 0.5) return;   // (a hidden tab, or a one-off hitch)
  if ((res.hold -= raw) > 0) return;                                   // settling: just loaded, or just changed
  res.ft += (raw - res.ft) * Math.min(1, raw / 0.75);                  // frame time, smoothed over ~¾ s
  res.slow = res.ft > (coolMode ? 1 / 22 : 1 / 40) ? res.slow + raw : 0;
  res.fast = res.ft < (coolMode ? 1 / 27 : 1 / 52) ? res.fast + raw : 0;
  const set = (v) => {
    res.dpr = Math.round(v * 100) / 100; res.slow = res.fast = 0; res.hold = 2.5; res.ft = coolMode ? 1 / 30 : 1 / 60;
    renderer.setPixelRatio(res.dpr); resize();
  };
  // A step down that didn't make frames quicker (the slowness wasn't from drawing pixels) only
  // blurred the picture: undo it, and don't try again for a minute.
  if (res.check && (res.check.t -= raw) <= 0) {
    const { from, ft } = res.check; res.check = null;
    if (res.ft > ft * 0.9) { res.noDropUntil = now + 60000; set(from); return; }
  }
  if (!res.check && res.slow > 1.5 && res.dpr > DPR_MIN + 0.01 && !(now < res.noDropUntil)) {
    const f = res.failed.get(res.dpr), from = res.dpr, ft = res.ft;
    res.failed.set(res.dpr, { at: now, wait: Math.min(240, f ? f.wait * 2 : 20) });
    set(Math.max(DPR_MIN, res.dpr - 0.25));
    res.check = { from, ft, t: 2 };                                    // judged 2 s after the settling hold
  } else if (res.fast > 4 && res.dpr < DPR_MAX - 0.01) {
    const up = Math.min(DPR_MAX, res.dpr + 0.25), f = res.failed.get(Math.round(up * 100) / 100);
    if (!f || now - f.at > f.wait * 1000) set(up);
  }
}
// Cool mode (in Settings, remembered; on unless turned off on phones): 30 frames a second, about
// half the work, so a phone stays cooler.
const COOL = 'skicurmudgeon.cool30';
let coolMode = false, coolAt = 0;
function setCool(on, keep = true) {
  coolMode = on; res.ft = on ? 1 / 30 : 1 / 60; res.slow = res.fast = 0; res.hold = Math.max(res.hold, 2.5); res.check = null;
  $('setCool').setAttribute('aria-checked', on);
  if (keep) try { localStorage.setItem(COOL, on ? '1' : '0'); } catch { /* private mode */ }
}
{ let v = params.get('cool'); if (v == null) try { v = localStorage.getItem(COOL); } catch { /* private mode */ } setCool(v == null ? lite : v === '1', false); }

// ---------- the loop ----------
const timer = new THREE.Clock();
let skipFrame = false, gpuFails = 0, playing = false;
function frame() {
  if (renderer.released || gpuGone) return;   // (the page is on its way out: gpu.js)
  requestAnimationFrame(frame);
  // Behind a card (dimmed and blurred, the game paused) half the frames are enough. (The resolution
  // isn't judged meanwhile: these gaps aren't slowness.)
  // Quite hidden, there's nothing to draw at all, once it's gone quiet.
  if (covered && !changing && performance.now() - covered > 700) { res.hold = Math.max(res.hold, 1); return; }
  if (paused && !flyover) { res.hold = Math.max(res.hold, 1); if ((skipFrame = !skipFrame) && !changing) return; }
  if (coolMode) { const now = performance.now(); if (now - coolAt < 1000 / 30 - 5) return; coolAt = now; }
  // One bad frame shouldn't stop the game: report it on screen and keep going.
  try { step(); gpuFails = 0; } catch (e) {
    // (Several in a row from the GPU itself: it's gone, and every frame after will fail too.)
    if (window.__gpuTrouble?.(e)) { if (++gpuFails >= 4) { gpuDied(e.message); return; } }
    window.__report?.('Frame error: ' + (e?.message ?? e) + ' @ ' + (e?.stack ?? '').split('\n').slice(1, 3).join(' | '));
  }
}
let jumpLabel = '', treesT = 0, nearTrees = [], sweepT = 0, freedMB = 0;
function step() {
  adaptResolution();
  flyover?.update();
  const real = Math.min(timer.getDelta(), 0.05), dt = real * run.pace;   // (time slows a little over the finish line, and for the northern lights)
  wind.update(dt);
  sound.update(dt, { wind: wind.gust });
  // (A gale makes him shiver; the bright day makes him squint a little.)
  player.mood = { sneak: 0, gaze: null, shiver: Math.max(0, Math.min(1, (wind.gust - 0.55) / 0.3)), squint: night ? 0 : 0.15 };
  if (!paused) { updateGrab(dt); player.update(dt); run.update(dt, real); hooGear?.sync(); lobby?.step(); }
  sound.skis(paused || !run.skis.on ? null : run.skis.s);
  if (player.ride) contact.reset(); else contact.update(player.pos.z);
  slideLook?.update(paused ? 0 : dt, camera, night);
  ballsLook?.update(camera);
  fallsLook?.update(paused ? 0 : dt, camera, player.model.position); trapsLook?.update(paused ? 0 : dt, camera);
  if (wildLook) { wildLook.update(paused ? 0 : dt, camera, player.model.position); wildLook.map.update(paused ? 0 : dt, player.pos.x, player.pos.y); iceLook?.update(); }
  hearing();
  sound.over(paused || !run.lamp ? 0 : run.lamp.hear);
  sound.roar(paused ? null : run.race?.slide ?? run.race?.chaser?.roll ?? run.wild?.roar);
  updatePage();
  // Snow in the air and on the ground.
  const P = player.pos;
  if ((treesT -= dt) <= 0) { treesT = 0.5; const reach = lite ? 45 : 70; nearTrees = scenery.trees.filter((t) => Math.hypot(t[0] - P.x, t[1] + P.y) < reach); }
  puffs.trees(nearTrees, dt);
  puffs.whirls(dt, { x: P.x, z: -P.y });
  puffs.update(dt); puffs.setNight(night); confetti.update(paused ? 0 : dt); if (run.end) results.work(lite ? 3 : 5);
  trail.update(renderer, dt);
  breath.update(dt, player, wind);
  snow.update(P.x, -P.y, dt, paused ? null : { player, skis: run.skis, contact, wind });
  flakes.update(dt, camera, P.z, night);
  moveSun(); lampLook?.update(real);
  pickLevels(camera, canvas.height);
  post.render(); drawn?.(); drawn = null; if (paused) lobby?.idle();
  // Things first drawn just now: let go of their JavaScript copies too (gpumem.js).
  if ((sweepT += dt) > 4) { sweepT = 0; freedMB += freeUploaded(scene, renderer) / 1048576; }
}
// How he's doing, as the band needs to know it (music.js).
function hearing() {
  const on = run.skis.on, s = run.skis.s, R = L.run, race = run.race, A = race?.slide, C = race?.chaser?.roll;
  music.update({ rest: paused, done: !!run.end, n: run.goes, held: !!race?.held, down: !on, v: on ? Math.hypot(s.vx, s.vy) : 0, air: on && s.air, airT: on && s.air ? s.airT : 0, slip: on && s.slip > 0.4,
    race: !!race, late: !!race && race.chuck.s > R.top + (R.finish - R.top) * 0.72, danger: (A?.on || C?.on) && !run.end ? Math.max(0, 1 - Math.max(0, (A ?? C).near) / 70) : 0, lamp: run.lamp ? (run.lamp.lights ? 1 : run.lamp.level) : null, lights: !!run.lamp?.lights, out: !!run.lamp?.out });
}
function updatePage() {
  // The jump button says what it would do: in the air (off his skis) it's a dive into a belly slide.
  const a = run.skis.on ? 'jump' : player.jumpAction;
  if (a !== jumpLabel) { jumpLabel = a; $('btnJump').textContent = a === 'slide' ? 'Slide' : a === 'up' ? 'Get up' : 'Jump'; $('btnJump').classList.toggle('alt', a !== 'jump'); }
  const off = run.canClipIn; document.body.classList.toggle('home', !!run.end); document.body.classList.toggle('alone', !!run.end && !run.end.race);
  $('prompt').classList.toggle('on', off); $('btnSkis').classList.toggle('on', off); $('btnGrab').classList.toggle('on', run.skis.on && !L.run.pipe);
  { const s = run.skis.s, on = run.skis.on && !s.air && !s.rail; setText('btnGrab', on ? 'Pole' : 'Grab'); $('btnGrab').classList.toggle('idle', on && Math.hypot(s.vx, s.vy) > 24); }   // (idle: too fast for poles)
  const m = run.meter();
  plate(m.label);
  const tip = m.tip !== undefined, F = $('meterFill').style; $('meter').classList.toggle('tip', tip);
  F.width = tip ? '' : `${Math.round(Math.max(0, Math.min(1, m.value)) * 100)}%`; F.left = tip ? `${(50 + 48 * Math.max(-1, Math.min(1, m.tip))).toFixed(1)}%` : '';
  $('meter').classList.toggle('rest', !!m.rest); $('meter').classList.toggle('warn', m.warn); $('meter').classList.toggle('alarm', !!(m.warn && (tip || m.alarm)));
}

// ---------- when the phone's graphics give out ----------
// iOS sometimes shuts down a page's graphics (short of memory, or too hot) while the page itself
// lives on: nothing can be drawn again until it's loaded afresh. So reload behind the loading
// screen and start the run again. If it dies again within two minutes, ask first rather than going
// round in circles.
const RESUME = 'skicurmudgeon.resume';
let gpuGone = false;
function gpuDied(why) {
  if (gpuGone || renderer.released) return;
  if (!playing) { window.__loadFailed?.(new Error('WebGPU device lost: ' + why)); return; }   // (still loading: nothing to go back to)
  gpuGone = true;
  let last = null; try { last = JSON.parse(sessionStorage.getItem(RESUME) ?? 'null'); } catch { /* none */ }
  const again = last && Date.now() - last.at < 120000;
  window.__flight?.dead(why);
  try { sessionStorage.setItem(RESUME, JSON.stringify({ at: Date.now(), night })); } catch { /* private mode */ }
  $('errbox')?.remove();
  const el = $('loading'); el.classList.remove('off', 'gone'); el.classList.add('busy');
  $('loadStep').textContent = again ? 'Your phone’s graphics stopped again. Tap to carry on (closing other tabs may help).' : 'Your phone’s graphics stopped. Starting them again…';
  // (Out of sight, wait until he's back: a page reloading in the background is the first a phone closes.)
  const reload = () => { if (!document.hidden) location.reload(); else document.addEventListener('visibilitychange', reload, { once: true }); };
  if (again) el.addEventListener('pointerdown', reload, { once: true });
  else setTimeout(reload, 1200);
}
{ const lost = renderer.onDeviceLost; if (lost) renderer.onDeviceLost = (i) => { if (i?.reason !== 'destroyed') { console.warn('GPU lost', i?.message); gpuDied(i?.message || i?.reason || 'device lost'); } }; }

// ---------- off we go ----------
run.toTop(true);
player.updateCamera(0.016);
setNight(true);   // (by night there's more to draw: made ready now, though he starts by day)
{
  // Draw everything once, a slice a frame, so its shaders are built and its data is on the GPU behind
  // the loading screen, not all at once on the first frame. (A small picture will do: nobody sees it.)
  const dpr = renderer.getPixelRatio();
  renderer.setPixelRatio(Math.min(dpr, 240 / Math.max(innerWidth, innerHeight))); resize();
  const draw = () => { moveSun(); lampLook?.update(0); sun.shadow.needsUpdate = true; post.render(); };
  try {
    if (renderer.backend?.isWebGPUBackend) freedMB = (await warmUp(scene, renderer, draw, (k) => loadStep('Waxing the skis…', 0.85 + 0.15 * k))) / 1048576;
    else draw();
    trail.warmUp(renderer);
  } catch (e) { if (window.__gpuTrouble?.(e)) throw e; window.__report?.('Warm-up error: ' + (e?.message ?? e)); }
  finally { renderer.setPixelRatio(dpr); resize(); }
}
confetti.clear();
// Back after the graphics stopped? (index.html's flight recorder keeps the crash report.)
let back = null;
try { back = JSON.parse(sessionStorage.getItem(RESUME) ?? 'null'); if (back?.used || Date.now() - back?.at > 300000) back = null; if (back) sessionStorage.setItem(RESUME, JSON.stringify({ at: back.at, used: true })); } catch { /* private mode */ }
setNight(params.get('mode') === 'night' || !!back?.night || !!lampLook);
await loadStep('Almost ready…', 1);

// The flight recorder (index.html): what the game is doing, for crash reports.
window.__flightState = () => {
  const i = renderer.info, P = player.pos;
  return { course: course.id, night, paused, lite, gpu: renderer.backendName, skis: run.skis.on, pos: [Math.round(P.x), Math.round(P.y), Math.round(P.z)],
    canvas: `${canvas.width}x${canvas.height}`, dpr: res.dpr, cool: coolMode,
    mem: { geo: i.memory?.geometries, tex: i.memory?.textures, calls: i.render?.calls, tris: i.render?.triangles, freedMB: Math.round(freedMB) } };
};
window.__flight?.phase('playing');
music.warm();
canvas.addEventListener('webglcontextlost', () => window.__flight?.note('WebGL context lost'));
$('loading').classList.add('gone'); setTimeout(() => { if (!gpuGone) $('loading').classList.add('off'); }, 700);

toScout = !!flags && !course.race && !params.has('play') && !back;
let seenIntro = false; try { seenIntro = localStorage.getItem(INTRO) === INTRO_V; } catch { /* private mode */ }
if (back) { toast('Your phone’s graphics stopped, so here’s a fresh start from the top.'); if (asked) closeCard(); }
else if (course.id === 'apex-line' && !course.race && !params.has('play')) {
  paused = true;
  flyover = startFlyover(L, camera, touch, () => { flyover = null; paused = false; }, params.get('preview'));
}
else if (!seenIntro && !params.has('play')) openIntro();   // (?play skips the card)
else if (asked) closeCard();
else if (!saidWho() && !params.has('play') && !params.has('who')) openWho();   // (somebody new to be: once)
else if (window.__crashes?.fresh && !window.__crashes.fresh.dead) toast('Ski Curmudgeon closed unexpectedly last time. A crash report was saved (see Settings).');
if (toScout && !carded) scout();
playing = true;
window.__game = { get flyover() { return flyover; }, post, L, run, player, scene, camera, renderer, wind, trail, puffs, flakes, snow, contact, town, setNight, show, results, confetti, hooGear, become, get me() { return me; }, get changing() { return changing; }, slideLook, wildLook, iceLook, ballsLook, lampLook, lobby, flags, scout };
timer.getDelta();
requestAnimationFrame(frame);
// Loaded, so the next visit starts from scratch again (index.html's __loadFailed).
if (window.__gpuStart?.simple) setTimeout(() => toast('Your phone’s graphics are short of room, so this is a simpler picture. Close some tabs and reload for the full one.'), 2500);
window.__gpuStart?.ok();
