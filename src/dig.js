// A big mountain worked out by several hands at once. Its ravine or its face is a grid of millions of points (carve(), mountain.js):
// seconds of sums, all of them while the page stands still, if it does them itself. So it's shared out, a few rows at a time, among
// workers, and the page gets on with starting the graphics. Each row's the same whoever works it out (`dig`, in carve()): to the last bit.
//
// (A worker knows nothing of the page's import map, which says which version of each file to have, so by itself it might get an old one.
// It's sent what the page has got instead: these files, each put in a function of its own, as one script.)
export const FILES = ['rng.js', 'face.js', 'massif.js', 'snow/layers.js', 'mountain.js'];   // (each after the ones it needs)
const last = (path) => path.split('/').at(-1);

// codes: what's in each of FILES.
export function script(codes) {
  return ['const $ = {};', ...codes.map((code, i) => {
    const names = [...code.matchAll(/^export (?:const|let|function|class) (\w+)/gm)].map((m) => m[1]);
    const body = code.replace(/^import \{([^}]+)\} from '([^']+)';/gm, (_, what, from) => `const {${what.replace(/ as /g, ': ')}} = $[${JSON.stringify(last(from))}];`).replace(/^export /gm, '');
    return `$[${JSON.stringify(last(FILES[i]))}] = (() => {\n${body}\nreturn { ${names.join(', ')} };\n})();`;
  }), `(${hand})();`].join('\n');
}
// What each worker does. First it's told the course, and says how many rows there are; then it's asked for some of them, time after time.
/* global $ */
function hand() {
  let L = null;
  self.onmessage = ({ data: { course, kind, from, to } }) => {
    if (course) { L = $['mountain.js'].buildMountain(course, false); self.postMessage({ rows: { ravine: [L.ravine.nx, L.ravine.ny], land: [L.coarse.nx, L.coarse.ny] } }); return; }
    const got = kind === 'ravine' ? L.ravine.dig(from, to) : { land: L.coarse.land(from, to) };
    self.postMessage({ kind, from, got }, Object.values(got).filter(Boolean).map((A) => A.buffer));
  };
}

// The grids for buildMountain(course, …), or null if there are none to make, or it can't be done (then it makes them itself). on: told how far it's got, 0 to 1. lite: on a phone, fewer hands (each takes memory).
export async function dig(course, { lite = false, on = () => {} } = {}) {
  if (!course.ravine || typeof Worker === 'undefined') return null;
  const hands = []; let url = null, stuck = 0;
  try {
    const codes = await Promise.all(FILES.map(async (f) => { const r = await fetch(new URL(f + new URL(import.meta.url).search, import.meta.url)); if (!r.ok) throw new Error(`${f}: status ${r.status}`); return r.text(); }));
    url = URL.createObjectURL(new Blob([script(codes)], { type: 'text/javascript' }));
    return await new Promise((done, fail) => {
      const grids = {}, jobs = []; let size = null, left = 0, all = 0;
      const alive = () => { clearTimeout(stuck); stuck = setTimeout(() => fail(new Error('no answer')), 10000); }; alive();
      const next = (w) => { const job = jobs.shift(); if (job) w.postMessage(job); };
      for (let i = 0, n = Math.max(2, Math.min(lite ? 4 : 6, navigator.hardwareConcurrency || 4)); i < n; i++) {
        const w = new Worker(url); hands.push(w); w.onerror = (e) => { e.preventDefault?.(); fail(new Error(e.message || 'a worker failed')); };
        w.onmessage = ({ data: { rows, kind, from, got } }) => {
          alive();
          if (rows && !size) { size = rows; for (const [k, step] of [['ravine', 96], ['land', 160]]) for (let j = 0; j < rows[k][1]; j += step) jobs.push({ kind: k, from: j, to: Math.min(rows[k][1], j + step) }); all = left = jobs.length; }
          if (got) {
            const [nx, ny] = size[kind]; for (const [k, A] of Object.entries(got)) if (A) (grids[k] ??= new Float32Array(nx * ny)).set(A, from * nx); else grids[k] = null;
            on(1 - --left / all); if (!left) { done(grids); return; }
          }
          next(w);
        };
        w.postMessage({ course });
      }
    });
  } catch (e) { console.warn('digging it here instead:', e); return null; } finally { clearTimeout(stuck); for (const w of hands) w.terminate(); if (url) URL.revokeObjectURL(url); }
}
