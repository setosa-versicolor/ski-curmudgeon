// A data file (JSON), over a phone's signal: a request that fails, or goes quiet for a while, is asked again, twice.
// (Slow is fine, as long as something keeps coming.) After that it's an error index.html knows for a download gone
// wrong (__loadFailed): the page tries again by itself.
export async function getJson(url, { tries = 3, patience = 12000 } = {}) {
  for (let n = 1; ; n++) {
    const stop = new AbortController(); let t = 0; const alive = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), patience); window.__flight?.alive(); };
    try {
      alive();
      const r = await fetch(url, { signal: stop.signal, ...(n > 1 ? { cache: 'reload' } : {}) });
      if (!r.ok) throw new Error(`status ${r.status}`);
      const parts = [], from = r.body.getReader();
      for (;;) { const { done, value } = await from.read(); if (done) break; parts.push(value); alive(); }
      return JSON.parse(await new Blob(parts).text());
    } catch (e) {
      if (n >= tries) throw new Error(`Download failed: ${url.replace(/\?.*/, '')} (${stop.signal.aborted ? 'no answer' : e.message})`);
      await new Promise((r) => setTimeout(r, 700 * n));
    } finally { clearTimeout(t); }
  }
}
