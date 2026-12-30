// Draws ui/card.png, the picture that comes up when the game's link is sent to someone (index.html's og:image); and ui/icon-*.png, for the
// browser's tab and a phone's home screen.
//   node tools/card.mjs      (needs Playwright. After a change, raise the ?v= in index.html: phones keep the old one by its address.)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const root = new URL('../', import.meta.url).pathname;
const chuck = /<symbol id="chuck"[\s\S]*?<\/symbol>/.exec(readFileSync(root + 'index.html', 'utf8'))[0];
const font = readFileSync(root + 'ui/londrina-solid-900.woff2').toString('base64');
const fir = (x, y, h) => [0, 1, 2].map((i) => { const t = y - h * (0.06 + i * 0.26), w = h * (0.3 - i * 0.065), u = h * 0.42; return `<path d="M${x - w} ${t}L${x} ${t - u}L${x + w} ${t}Q${x} ${t + h * 0.05} ${x - w} ${t}Z" fill="#4a1f3f"/><path d="M${x} ${t - u}L${x + w} ${t}Q${x + w * 0.5} ${t + h * 0.03} ${x + w * 0.1} ${t}Z" fill="#6f3152"/><path d="M${x} ${t - u}l${w * 0.42} ${u * 0.42}l${-w * 0.2} ${-u * 0.06}l${-w * 0.16} ${u * 0.12}l${-w * 0.24} ${-u * 0.1}l${-w * 0.24} ${u * 0.04}Z" fill="#fff"/>`; }).join('');
const flakes = [[70, 60, 6], [250, 34, 4], [520, 96, 7], [600, 40, 5], [742, 110, 6], [1130, 60, 7], [1050, 150, 5], [36, 240, 5], [690, 262, 5], [1164, 300, 6], [590, 330, 4], [40, 430, 6], [1010, 40, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('');
const html = `<style>@font-face { font-family: L; src: url(data:font/woff2;base64,${font}); } body { margin: 0; }</style>
<svg width="1200" height="630" viewBox="0 0 1200 630"><defs>${chuck}</defs>
  <path d="M0 0H1200V630H0Z" fill="#f6b73c"/><circle cx="905" cy="215" r="178" fill="#fff3cf"/>
  <g transform="translate(-30 50)"><path d="M-160 560 130 318 470 560Z" fill="#8c3a58"/><path d="M130 318 470 560H190L112 430Z" fill="#b9525c"/><path d="M130 318 238 395 198 388 178 424 142 384 108 428 76 392 34 398Z" fill="#fff6e3"/></g>
  <path d="M250 580 520 352 800 580Z" fill="#a8485f"/><path d="M520 352 800 580H560L498 460Z" fill="#d2685f"/><path d="M520 352 618 432 584 424 566 462 532 416 500 462 470 424 426 432Z" fill="#fff6e3"/>
  <path d="M860 580 1130 290 1400 580Z" fill="#8c3a58"/><path d="M1130 290 1400 580H1160L1108 430Z" fill="#b9525c"/><path d="M1130 290 1240 408 1196 398 1172 440 1138 388 1098 436 1066 392 1034 394Z" fill="#fff6e3"/>
  <path d="M0 520Q300 440 640 520T1200 500V630H0Z" fill="#fffaf0"/><path d="M0 520Q120 488 236 482Q170 550 210 630H0Z" fill="#f1d3bd"/>
  ${fir(60, 560, 130)}${fir(150, 590, 96)}${fir(1150, 570, 140)}${fir(1060, 560, 84)}
  <path d="M420 630Q560 610 640 530L752 546L790 630Z" fill="#f1d3bd"/><path d="M420 630Q560 610 640 530L752 546Q690 610 640 630Z" fill="#fff"/>
  <path d="M690 526Q716 474 770 446" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-dasharray="1 24"/>
  ${flakes}
  <use href="#chuck" x="700" y="42" width="410" height="445" transform="rotate(-13 905 260)"/>
  <g transform="rotate(-4 340 200)" font-family="L" fill="#2e1433" text-anchor="middle"><text x="345" y="172" font-size="190">Ski</text><text x="345" y="314" font-size="146" textLength="610" lengthAdjust="spacingAndGlyphs">Curmudgeon</text></g>
</svg>`;
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.setContent(html); await p.evaluate(() => document.fonts.load('20px L').then(() => document.fonts.ready));
await p.screenshot({ path: root + 'ui/card.png' });
// (Just his face, as big as it'll go: it's seen very small. Phones round the corners off themselves.)
for (const n of [48, 180, 192]) {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<style>body { margin: 0; }</style><svg width="${n}" height="${n}" viewBox="0 0 100 100" style="display:block"><defs>${chuck}</defs><path d="M0 0H100V100H0Z" fill="#f6b73c"/><use href="#chuck" x="-52" y="4" width="200" height="217"/></svg>`);
  await p.screenshot({ path: `${root}ui/icon-${n}.png` });
}
await b.close();
