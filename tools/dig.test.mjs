// A mountain dug by several workers (src/dig.js) is the same mountain: node --test tools/dig.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { buildMountain } from '../src/mountain.js';
import { script, FILES } from '../src/dig.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'), code = script(FILES.map((f) => read(`src/${f}`)));
const courses = readdirSync(new URL('../courses/', import.meta.url)).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => JSON.parse(read(`courses/${f}`))).filter((c) => c.ravine);
// A worker, as the page would have it.
function worker() {
  const out = [], self = { postMessage: (m) => out.push(m) }; runInNewContext(code, { self, console });
  return (data) => { self.onmessage({ data }); return out.pop(); };
}

test('the files a worker is sent are all that the mountain is made from', () => {
  for (const f of FILES) for (const [, from] of read(`src/${f}`).matchAll(/from '([^']+)'/g)) { const at = FILES.findIndex((g) => g.endsWith(from.replace(/^(\.\.?\/)+/, ''))); assert.ok(at >= 0 && at < FILES.indexOf(f), `${f} needs ${from} before it`); }
  assert.ok(courses.length >= 5);
});

for (const course of courses) test(`${course.id}: a worker's rows are the page's own`, () => {
  const ask = worker(), { rows } = ask({ course }), set = buildMountain(course, false), [nx, ny] = rows.ravine;
  // (A few rows here and there, each in a different band from the one it's checked against.)
  for (const at of [0, 0.31, 0.62, 1]) {
    const from = Math.min(ny - 12, Math.floor(at * ny)), { got } = ask({ kind: 'ravine', from, to: from + 12 }), own = set.ravine.dig(from + 4, from + 7);
    for (const [k, A] of Object.entries(own)) if (A) assert.deepEqual(Array.from(got[k].slice(4 * nx, 7 * nx)), Array.from(A), `${k}, row ${from + 4}`); else assert.ok(!got[k]);
  }
  const from = Math.floor(rows.land[1] / 2), { got } = ask({ kind: 'land', from, to: from + 4 });
  assert.deepEqual(Array.from(got.land), Array.from(set.coarse.land(from, from + 4)));
});
