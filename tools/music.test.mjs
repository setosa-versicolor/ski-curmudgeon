// The band (src/music.js), against a pretend sound card: sections back to back on the beat, falls, landings, endings.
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
  createBiquadFilter() { return node({ frequency: param(), Q: param() }); }
  createBufferSource() { const n = node({ playbackRate: param(1), start: (t, off) => { n.at = t; n.off = off; this.started.push(n); }, stop: (t) => { n.stopAt = t; } }); return n; }
}
globalThis.OfflineAudioContext = class { decodeAudioData(d) { return Promise.resolve({ url: d.url }); } };
const settle = () => new Promise((r) => setTimeout(r, 0));
async function band(name = 'hoot') {
  const card = new Card(), sound = { ctx: card, ready: true, master: node() }, asked = [], fetcher = async (url) => { asked.push(url); return { url, slice() { return this; } }; };
  const m = new Music(sound, name, { fetcher, timer: false }); m.asked = asked; m.on = true;
  // (Runs the clock on, looking in as the real one does; what's playing ends when it should.)
  m.run = async (secs, s) => { for (let t = 0; t < secs; t += 0.05) { card.currentTime += 0.05; m.update({ v: 0, airT: 0, n: 1, lamp: null, ...s }); m.tick(); m.playing = m.playing.filter((p) => card.currentTime < p.end + 3 && !(p.src[0].n.stopAt < card.currentTime)); await settle(); } };
  return { m, card, songs: () => card.started.filter((n) => !n.buffer.url.includes('sting')), stings: () => card.started.filter((n) => n.buffer.url.includes('sting')).map((n) => n.buffer.url.match(/sting\/([a-z]+)/)[1]) };
}
test('every course has a tune, and every tune all its recordings', () => {
  for (const c of JSON.parse(readFileSync(new URL('../courses/index.json', import.meta.url)))) assert.ok(TUNES[JSON.parse(readFileSync(new URL(`../courses/${c.id}.json`, import.meta.url))).music], c.id);
  for (const [name, T] of Object.entries(TUNES)) {
    for (const s of [...T.form, ...(T.lights ?? []), T.quiet]) { assert.ok(T.parts[s].includes('bed'), `${name} ${s}`); for (const k of T.parts[s]) assert.ok(existsSync(new URL(`../music/${name}/${s}-${k}.mp3`, import.meta.url))); }
    for (const s of ['win', 'meh', 'fall']) assert.ok(existsSync(new URL(`../music/sting/${s}_${name}-all.mp3`, import.meta.url)));
  }
});
test('sections follow each other exactly on the beat, all their layers together', async () => {
  for (const name of Object.keys(TUNES)) {
    const { m, songs } = await band(name); await m.run(1, { rest: true }); await m.run(60, { v: 20 });
    const at = [...new Set(songs().filter((n) => !n.stopAt).map((n) => n.at.toFixed(4)))].map(Number), secs = (TUNES[name].beats * 60) / TUNES[name].bpm;
    assert.ok(at.length >= 4, name); for (let i = 1; i < at.length; i++) assert.ok(Math.abs(at[i] - at[i - 1] - secs) < 1e-3, `${name}: ${at}`);
    for (const t of at) assert.equal(songs().filter((n) => n.at.toFixed(4) === t.toFixed(4) && !n.stopAt).length, 3);
    assert.ok(songs().every((n) => n.off === 0), 'nothing cut off at the front'); assert.ok(m.bufs.size <= 8, `${m.bufs.size} unpacked at once`);
  }
});
test('the faster he goes the more of the band there is; in the air it drops away, and behind a card it is hushed', () => {
  const at = (s) => levels({ v: 0, airT: 0, lamp: null, ...s });
  assert.equal(at({ v: 5 }).band, 0); assert.ok(at({ v: 14 }).band > 0.3 && at({ v: 14 }).band < 0.8); assert.equal(at({ v: 25 }).band, 1); assert.equal(at({ v: 5 }).tune, 1);
  assert.equal(at({ v: 25, air: true, airT: 0.3 }).cut, 18000, 'a hop is nothing'); const up = at({ v: 25, air: true, airT: 1 }); assert.ok(up.cut < 600 && up.band < 0.2);
  assert.ok(at({ v: 3, race: true }).band > 0.3); assert.equal(at({ v: 3, danger: 1 }).band, 1);
  assert.ok(at({ v: 25, lamp: 0 }).tune < 0.2 && at({ v: 25, lamp: 1 }).tune === 1, 'as the lamp dies, so does the tune'); assert.equal(at({ rest: true, v: 25 }).band, 0);
});
test('a fall winds the record down, says so once, and picks the tune up again when he does; another soon after goes unremarked', async () => {
  const { m, card, songs, stings } = await band(); await m.run(1, { rest: true }); await m.run(20, { v: 20 });
  const t = card.currentTime; await m.run(3, { down: true }); assert.deepEqual(stings(), ['fall']); assert.ok(songs().filter((n) => !(n.stopAt <= t + 1)).every((n) => n.at + 17 < t || n.stopAt), 'nothing plays on');
  const n = songs().length; await m.run(3, { v: 3 }); assert.ok(songs().length > n && songs().at(-1).at > t + 4.5); await m.run(1, { down: true }); assert.equal(stings().length, 1); assert.equal(m.mode, 'run');
  await m.run(12, { v: 20 }); await m.run(1, { down: true }); assert.equal(stings().length, 2);
});
test('a long flight lands with a crash, a hop without one', async () => {
  const { m, stings } = await band('grump'); await m.run(1, { rest: true }); await m.run(5, { v: 20 }); await m.run(0.4, { v: 20, air: true, airT: 0.4 }); await m.run(1, { v: 20 }); assert.deepEqual(stings(), []);
  await m.run(0.4, { v: 20, air: true, airT: 1.4 }); await m.run(1, { v: 20 }); assert.deepEqual(stings(), ['hit']);
});
test('it ends properly over the line, then plays quietly; and starts afresh from the top', async () => {
  for (const [k, what] of [[3, 'win'], [0, 'meh']]) {
    const { m, card, songs, stings } = await band('outlaw'); await m.run(1, { rest: true }); await m.run(9, { v: 20 }); assert.equal(m.finish(k), true); const t = card.currentTime, n = songs().length;
    await m.run(8, { v: 5, done: true }); assert.deepEqual(stings(), [what]); const after = songs().slice(n); assert.ok(after.length && after.every((x) => x.buffer.url.includes(`/${TUNES.outlaw.quiet}-`) && x.at > t + 4));
    await m.run(2, { v: 5, n: 2 }); assert.ok(songs().at(-1).buffer.url.includes(`/${TUNES.outlaw.form[0]}-`));
  }
});
test('a race: hushed till the off, then the top of the tune on it; up a semitone near the end', async () => {
  const { m, card, songs } = await band(); await m.run(6, { race: true, held: true }); assert.ok(songs().every((n) => n.buffer.url.includes(`/${TUNES.hoot.quiet}-`)));
  const t = card.currentTime; await m.run(1, { race: true, v: 2 }); const first = songs().filter((n) => n.at > t - PRE); assert.ok(first[0].buffer.url.includes('/A1-') && first[0].at + PRE - t < 0.3);
  await m.run(20, { race: true, v: 20, late: true }); assert.ok(Math.abs(songs().at(-1).playbackRate.value - 2 ** (1 / 12)) < 1e-6);
});
test('the northern lights have music of their own, in on the next bar', async () => {
  const { m, card, songs } = await band('night'); await m.run(1, { rest: true }); await m.run(5, { v: 15, lamp: 1 }); const began = songs().findLast((n) => !n.stopAt).at + PRE, t = card.currentTime;
  await m.run(4, { v: 15, lamp: 1, lights: true }); const L = songs().find((n) => n.buffer.url.includes('/L1-')), bar = 180 / TUNES.night.bpm, k = (L.at + PRE - began) / bar; assert.ok(Math.abs(k - Math.round(k)) < 1e-3, `${k} bars in`); assert.ok(L.at + PRE - t < bar + 0.6);
});
test('no signal, no music, and no harm; switched off, nothing is asked for', async () => {
  const { m, card } = await band(); m.fetcher = async () => { throw new Error('offline'); }; await m.run(2, { v: 20 }); assert.equal(card.started.length, 0); assert.equal(m.finish(3), false);
  const b = await band(); b.m.on = false; await b.m.run(2, { v: 20 }); assert.equal(b.m.asked.length, 0); assert.equal(b.m.finish(3), false);
});
