// Cache-busting for GitHub Pages (which tells browsers to reuse files for 10 minutes).
// Writes a version hash of all game code + data into index.html's import map, so every
// module is fetched as `src/x.js?v=<hash>`: a reloaded page never mixes new and old files.
//   node tools/stamp.mjs          update index.html
//   node tools/stamp.mjs --check  exit 1 if index.html is out of date
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(join(ROOT, 'src')).filter((f) => f.endsWith('.js')).sort();
const data = ['courses', 'backdrop'].flatMap((d) => walk(join(ROOT, d))).sort();
const hash = createHash('sha256');
for (const f of [...files, ...data]) hash.update(relative(ROOT, f)).update(readFileSync(f));
const v = hash.digest('hex').slice(0, 10);

const THREE_V = '0.187.0';
const CDN = `https://cdn.jsdelivr.net/npm/three@${THREE_V}`;
// (The minified files, less than half the download. They import the full-size core and tsl files
// by name, so those names are pointed at the minified ones as well.)
const imports = {
  // (Everything asks for the same one: 'three' by itself would bring in the old WebGL renderer as well, which nothing here uses.)
  three: `${CDN}/build/three.webgpu.min.js`,
  'three/webgpu': `${CDN}/build/three.webgpu.min.js`,
  'three/tsl': `${CDN}/build/three.tsl.min.js`,
  [`${CDN}/build/three.core.js`]: `${CDN}/build/three.core.min.js`,
  [`${CDN}/build/three.tsl.js`]: `${CDN}/build/three.tsl.min.js`,
  'three/addons/': `${CDN}/examples/jsm/`,
};
for (const f of files) { const rel = './' + relative(ROOT, f); imports[rel] = `${rel}?v=${v}`; }
const map = `<script type="importmap">\n${JSON.stringify({ imports }, null, 2)}\n</script>`;

// Everything the game will import, asked for at once. (Otherwise the browser finds out about each file
// only when it has read the one that imports it: a round trip to the server for every level of that.)
const seen = new Set(), addons = new Set();
const visit = (f) => {
  if (seen.has(f)) return;
  seen.add(f);
  for (const [, spec] of readFileSync(f, 'utf8').matchAll(/(?:from |import\(|import )'([^']+)'/g)) {
    if (spec.startsWith('three/addons/')) addons.add(imports['three/addons/'] + spec.slice('three/addons/'.length));
    else if (spec.startsWith('.')) visit(join(dirname(f), spec));
  }
};
visit(join(ROOT, 'src/main.js'));
const build = ['webgpu', 'tsl', 'core'].map((n) => `${CDN}/build/three.${n}.min.js`);
// (Not the courses themselves: only one of them will be wanted.)
const preload = `<!-- preload -->\n${[...build, ...addons, ...[...seen].map((f) => `./${relative(ROOT, f)}?v=${v}`)].map((u) => `<link rel="modulepreload" href="${u}">`).join('\n')}\n${data.filter((f) => !/courses\/(?!index)/.test(f)).map((f) => `<link rel="preload" as="${f.endsWith('.webp') ? 'image" fetchpriority="low' : 'fetch'}" crossorigin href="${relative(ROOT, f)}?v=${v}">`).join('\n')}\n<!-- /preload -->`;

const htmlPath = join(ROOT, 'index.html');
const html = readFileSync(htmlPath, 'utf8');
const next = html
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, map)
  .replace(/<!-- preload -->[\s\S]*?<!-- \/preload -->/, preload)
  .replace(/<script type="module" src="[^"]*"><\/script>/, `<script type="module" src="./src/main.js?v=${v}"></script>`);
if (process.argv.includes('--check')) {
  if (next !== html) { console.error(`index.html is not stamped for the current code (v=${v}). Run: node tools/stamp.mjs`); process.exit(1); }
  console.log(`stamp OK (v=${v})`);
} else {
  writeFileSync(htmlPath, next);
  console.log(`stamped v=${v} for ${files.length} modules`);
}
