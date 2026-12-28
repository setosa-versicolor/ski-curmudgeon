// The band (src/music.js), against a pretend sound card: pieces joined without a seam, falls, landings, endings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { Music, levels } from '../src/music.js';
import { PRE, TUNES } from '../src/score.js';

const param = (v = 0) => ({ value: v, log: [], setTargetAtTime(x) { this.value = x; }, setValueAtTime(x, t) { this.log.push(['set', x, t]); }, linearRampToValueAtTime(x, t) { this.log.push(['ramp', x, t]); } });
const node = (o = {}) => ({ connect(n) { return n; }, ...o });
class Card {
  currentTime = 0; state = 'running'; started = [];
  createGain() { return node({ gain: param(1) }); }
  createDelay() { return node({ delayTime: param() }); }
  createBiquadFilter() { return node({ frequency: param(), Q: param() }); }
  createBufferSource() { const n = node({ playbackRate: param(1), start: (t, off) => { n.at = t; n.off = off; this.started.push(n); }, stop: (t) => { n.stopAt = t; } }); return n; }
}
globalThis.OfflineAudioContext = class { decodeAudioData(d) { return Promise.resolve({ url: d.url }); } };
const piece = (n) => +n.buffer.url.match(/\/(\d\d)-/)[1], within = (n, [a, b]) => piece(n) >= a && piece(n) <= b;
const settle = () => new Promise((r) => setTimeout(r, 0));
async function band(name = 'hoot') {
  const card = new Card(), sound = { ctx: card, ready: true, master: node() }, asked = [], fetcher = async (url) => { asked.push(url); return { url, slice() { return this; } }; };
  const m = new Music(sound, name, { fetcher, timer: false }); m.asked = asked; m.on = true;
  // (Runs the clock on, looking in as the real one does; what's playing ends when it should.)
  m.run = async (secs, s, dt = 0.05) => { for (let t = 0; t < secs; t += dt) { card.currentTime += dt; m.update({ v: 0, airT: 0, n: 1, lamp: null, ...s }); m.tick(); m.playing = m.playing.filter((p) => card.currentTime < p.end + 3 && !(p.src[0].n.stopAt < card.currentTime)); await settle(); } };
  return { m, card, songs: () => card.started.filter((n) => !n.buffer.url.includes('sting')), stings: () => card.started.filter((n) => n.buffer.url.includes('sting')).map((n) => n.buffer.url.match(/sting\/([a-z]+)/)[1]) };
}
test('every course has a tune, and every tune all its recordings', () => {
  for (const c of JSON.parse(readFileSync(new URL('../courses/index.json', import.meta.url)))) assert.ok(TUNES[JSON.parse(readFileSync(new URL(`../courses/${c.id}.json`, import.meta.url))).music], c.id);
  for (const [name, T] of Object.entries(TUNES)) {
    T.pieces.forEach((p, i) => { for (const k of T.parts) assert.ok(existsSync(new URL(`../music/${name}/${String(i).padStart(2, '0')}-${k}.mp3`, import.meta.url)), `${name} ${i}`); assert.ok(p.d > 2 && p.d < 14 && p.bars.every((b, j) => b > (p.bars[j - 1] ?? 0) && b < p.d), `${name} ${i}`); });
    for (const i of [...T.starts, ...T.quiet, ...T.loops.flat(), T.lights ?? 0]) assert.ok(T.pieces[i], `${name} ${i}`);
    for (const s of ['win', 'meh', 'fall']) assert.ok(existsSync(new URL(`../music/sting/${s}_${name}-all.mp3`, import.meta.url)));
  }
});
test('pieces follow each other exactly, both layers together, and go round for as long as he likes', async () => {
  for (const [name, T] of Object.entries(TUNES)) {
    const { m, songs } = await band(name); await m.run(1, { rest: true }); await m.run(T.pieces.slice(0, T.loops[0][1] + 1).reduce((a, q) => a + q.d, 0) + 12, { v: 20 }, 0.2);
    const s = songs().filter((n) => !n.stopAt), at = [...new Set(s.map((n) => n.at.toFixed(4)))].map(Number), which = at.map((t) => piece(s.find((n) => n.at.toFixed(4) === t.toFixed(4))));
    for (let i = 1; i < at.length; i++) assert.ok(Math.abs(at[i] - at[i - 1] - T.pieces[which[i - 1]].d) < 1e-3, `${name} ${i}`);
    for (const t of at) assert.equal(s.filter((n) => n.at.toFixed(4) === t.toFixed(4)).length, T.parts.length);
    for (const u of m.asked) assert.ok(existsSync(new URL(`../${u.split('?')[0]}`, import.meta.url)), u);
    assert.equal(which[0], T.starts[0]); const [a, b] = T.loops[0], k = which.indexOf(b); assert.ok(k > 0 && which[k + 1] === a, `${name}: ${which}`);
    assert.ok(songs().every((n) => n.off === 0), 'nothing cut off at the front'); assert.ok(m.bufs.size <= 11 + (T.stabs ?? 0), `${m.bufs.size} unpacked at once`);
  }
});
test('the faster he goes the more drums there are; in the air it drops away, and behind a card it is hushed', () => {
  const at = (s) => levels({ v: 0, airT: 0, lamp: null, ...s });
  assert.equal(at({ v: 5 }).drums, 0.3); assert.ok(at({ v: 12 }).drums > 0.5 && at({ v: 12 }).drums < 0.9); assert.equal(at({ v: 25 }).drums, 1); assert.equal(at({ v: 25 }).cut, 18000);
  assert.equal(at({ v: 25, air: true, airT: 0.3 }).cut, 18000, 'a hop is nothing'); const up = at({ v: 25, air: true, airT: 1 }); assert.ok(up.cut < 600 && up.drums < 0.4);
  assert.ok(at({ v: 3, race: true }).drums > 0.6); assert.equal(at({ v: 3, danger: 1 }).drums, 1);
  assert.ok(at({ v: 25, lamp: 0 }).cut < 1500 && at({ v: 25, lamp: 1 }).cut === 18000 && at({ v: 3 }).cut > 5000, 'as the lamp dies, so does the music'); assert.ok(at({ rest: true, v: 25 }).cut < 1500 && at({ rest: true, v: 25 }).all < 0.6);
});
test('a fall winds the record down, says so once, and picks the tune up again when he does; another soon after goes unremarked', async () => {
  const { m, card, songs, stings } = await band(); await m.run(1, { rest: true }); await m.run(20, { v: 20 });
  const t = card.currentTime; await m.run(3, { down: true }); assert.deepEqual(stings(), ['fall']); assert.ok(songs().filter((n) => !(n.stopAt <= t + 1)).every((n) => n.at + PRE + TUNES.hoot.pieces[piece(n)].d < t + 0.1 || n.stopAt), 'nothing plays on');
  const n = songs().length; await m.run(3, { v: 3 }); assert.ok(songs().length > n && songs().at(-1).at > t + 4.5); await m.run(1, { down: true }); assert.equal(stings().length, 1); assert.equal(m.mode, 'run');
  await m.run(12, { v: 20 }); await m.run(1, { down: true }); assert.equal(stings().length, 2);
});
test('a long flight lands with a crash, a hop without one', async () => {
  const { m, stings } = await band('grump'); await m.run(1, { rest: true }); await m.run(5, { v: 20 }); await m.run(0.4, { v: 20, air: true, airT: 0.4 }); await m.run(1, { v: 20 }); assert.deepEqual(stings(), []);
  await m.run(0.4, { v: 20, air: true, airT: 1.4 }); await m.run(1, { v: 20 }); assert.deepEqual(stings(), ['hit']);
});
test('each lands with the sound it should: Last Light and the trick parks have their own', async () => {
  for (const name of Object.keys(TUNES)) {
    const { m, card } = await band(name), own = !!TUNES[name].own?.includes('hit'); await m.run(1, { rest: true }); await m.run(5, { v: 20 }); await m.run(0.2, { v: 20, air: true, airT: 1.4 }); await m.run(1, { v: 20 }); await m.run(1, { down: true });
    const got = card.started.map((n) => n.buffer.url).filter((u) => u.includes('sting')).map((u) => u.match(/sting\/(.+)-all/)[1]); assert.deepEqual(got, [own ? `hit_${name}` : 'hit', `fall_${name}`]);
  }
});
test('where it is all jumps the air opens the music out, and each grab has its shout from the horns, higher and higher, in time', async () => {
  const at = (x) => levels({ v: 20, airT: 0, lamp: null, fly: true, ...x }), up = at({ air: true, airT: 1.5 }), down = at({}); assert.equal(up.cut, 18000); assert.equal(up.drums, 1); assert.ok(up.low > 250 && up.echo > 0.3 && up.all > down.all && down.low === 20 && down.echo === 0);
  const { m, card } = await band('funk'); await m.run(1, { rest: true }); await m.run(6, { v: 20 }); const p = m.playing.findLast((q) => !q.side), bars = [0, ...TUNES.funk.pieces[p.sec].bars, TUNES.funk.pieces[p.sec].d], n = card.started.length;
  for (let i = 0; i < 8; i++) { m.stab(i); await m.run(0.3, { v: 20, air: true, airT: 1 }); } const got = card.started.slice(n).filter((q) => q.buffer.url.includes('stab'));
  assert.deepEqual(got.map((q) => +q.buffer.url.match(/stab(\d)/)[1]), [0, 1, 2, 3, 4, 5, 5, 5]);
  const first = got[0].at - got[0].off + PRE - p.t, i = bars.findLastIndex((b) => b <= first + 1e-6), k = ((first - bars[i]) / (bars[i + 1] - bars[i])) * 16; assert.ok(Math.abs(k - Math.round(k)) < 0.01, `${k} sixteenths in`);
  const o = await band('hoot'); await o.m.run(1, { rest: true }); await o.m.run(3, { v: 20 }); const was = o.card.started.length; o.m.stab(0); assert.equal(o.card.started.length, was, 'nowhere else');
});
test('it ends properly over the line, then plays quietly; and starts afresh from the top', async () => {
  for (const [k, what] of [[3, 'win'], [0, 'meh']]) {
    const T = TUNES.outlaw, { m, card, songs, stings } = await band('outlaw'); await m.run(1, { rest: true }); await m.run(9, { v: 20 }); assert.equal(m.finish(k), true); const t = card.currentTime, n = songs().length;
    assert.ok(card.started.at(-1).at + PRE - t < 0.8, 'the ending comes at once, on the beat'); await m.run(T.end + 3, { v: 5, done: true }); assert.deepEqual(stings(), [what]); const after = songs().slice(n); assert.ok(after.length && after.every((x) => within(x, T.quiet) && x.at > t + 3));
    await m.run(2, { v: 5, n: 2 }); assert.equal(piece(songs().at(-1)), T.starts[1], 'a second go sets off somewhere else in the tune');
  }
});
test('a race: hushed till the off, then the top of the tune on it; up a semitone near the end', async () => {
  const { m, card, songs } = await band(); await m.run(6, { race: true, held: true }); assert.ok(songs().every((n) => within(n, TUNES.hoot.quiet)));
  const t = card.currentTime; await m.run(1, { race: true, v: 2 }); const first = songs().filter((n) => n.at > t - PRE && !n.stopAt); assert.ok(piece(first[0]) === TUNES.hoot.starts[0] && first[0].at + PRE - t < 0.35);
  await m.run(20, { race: true, v: 20, late: true }); assert.ok(Math.abs(songs().at(-1).playbackRate.value - 2 ** (1 / 12)) < 1e-6);
});
test('the northern lights have music of their own, in on the next bar, and it stays with them', async () => {
  const T = TUNES.night, { m, card, songs } = await band('night'); await m.run(1, { rest: true }); await m.run(5, { v: 15, lamp: 1 }); const was = songs().findLast((n) => !n.stopAt), began = was.at + PRE, t = card.currentTime, bars = T.pieces[piece(was)].bars;
  await m.run(100, { v: 15, lamp: 1, lights: true }); const L = songs().filter((n) => n.at > t), into = L[0].at + PRE - began;
  assert.equal(piece(L[0]), T.lights); assert.ok([...bars, T.pieces[piece(was)].d].some((b) => Math.abs(b - into) < 1e-3), `${into} s in`); assert.ok(L[0].at + PRE - t < 2.9); assert.ok(L.every((n) => piece(n) >= T.lights));
});
test('no signal, no music, and no harm; switched off, nothing is asked for', async () => {
  const { m, card } = await band(); m.fetcher = async () => { throw new Error('offline'); }; await m.run(2, { v: 20 }); assert.equal(card.started.length, 0); assert.equal(m.finish(3), false);
  const b = await band(); b.m.on = false; await b.m.run(2, { v: 20 }); assert.equal(b.m.asked.length, 0); assert.equal(b.m.finish(3), false);
});
