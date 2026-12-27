// What the game says to him while he skis: messages, each sort with a look of its own, and the plate along the top.
//
//   shout    a word or two, yelled: THWACK! GO! (big lettering, no box)
//   note     something to know, on a slip of paper
//   trick    a trick's name, what it was worth, how long and how far
//   wipe     how a crash went
//   result   how the whole run went: stays up longest
//
// A plain string is a shout if it reads like one, and a note if it doesn't. Anything else is
// { kind, title, big, text, points, tag, rows: [[what, how much]], news: [records broken], hint }.
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const SHOUT = 30;
const cut = (t) => t && String(t).replace(/×/g, 'x');   // (the lettering has no ×)
const loud = (t) => t.length <= SHOUT && /[!…]$/.test(t) && !/^…t/.test(t);

const parts = {
  shout(m) { const b = make('b', 'shout', m.title); b.dataset.t = m.title; b.style.setProperty('--long', Math.max(6, ...m.title.split(' ').map((w) => w.length), m.title.length / 2.2)); return [b]; },   // (as big as it'll go)
  note: (m) => [make('p', '', m.text)],
  trick: (m) => [make('b', 'name', cut(m.title)), m.points && make('span', 'points', m.points), m.text && make('p', '', m.text)],
  wipe: (m) => [make('b', 'name', m.title), m.text && make('p', '', m.text)],
  result: (m) => [make('b', 'name', m.title), m.big && make('span', 'big', m.big), m.text && make('p', '', m.text)],
};
function extras({ rows = [], tag, news = [], hint }) {
  const out = [], list = rows.filter((r) => r && r[1]);
  if (list.length) { const d = make('dl'); for (const [what, much] of list) { const c = make('div'); c.append(make('dd', '', much), make('dt', '', what)); d.append(c); } out.push(d); }
  if (tag) out.push(make('span', 'tag', cut(tag)));
  if (news.length) { const n = make('div', 'news'); n.append(make('b', '', `New record${news.length > 1 ? 's' : ''}`), make('span', '', news.join(', '))); out.push(n); }
  if (hint) out.push(make('p', 'hint', hint));
  return out;
}

export function makeToast(el) {
  let timer = 0, kind = '';
  const off = () => el.classList.remove('on');
  const toast = (m) => {
    if (typeof m === 'string') m = loud(m) ? { kind: 'shout', title: m } : { kind: 'note', text: m };
    kind = m.kind; const box = make('div', kind); box.append(...parts[kind](m).filter(Boolean), ...extras(m));
    el.replaceChildren(box); el.classList.add('on');
    clearTimeout(timer); timer = setTimeout(off, kind === 'result' ? 11000 : Math.max(1700, el.textContent.length * 60));
  };
  // (He's off to the top for another go: how the last one went can come down.)
  toast.clear = () => { if (kind === 'result' || kind === 'wipe') { clearTimeout(timer); off(); } };
  return toast;
}

// The plate along the top: its label's parts (between the dots) side by side, his speed the biggest.
// (Written to only where it's changed: each write makes the browser lay the page out again.)
export function makePlate(el) {
  const cells = []; let was = '';
  return (label) => {
    if (label === was) return; was = label;
    const all = label.split(' · ');
    all.forEach((t, i) => {
      const c = cells[i] ??= { box: el.appendChild(make('span')), t: null, n: null };
      if (c.t === t) return;
      const speed = /^(\d+) km\/h$/.exec(t);
      if (speed) { if (!c.n) { c.n = make('b'); c.box.replaceChildren(c.n, make('i', '', 'km/h')); c.box.className = 'speed'; } c.n.textContent = speed[1]; }
      else { c.n = null; c.box.className = ''; c.box.textContent = t; }
      c.t = t;
    });
    while (cells.length > all.length) cells.pop().box.remove();
  };
}
