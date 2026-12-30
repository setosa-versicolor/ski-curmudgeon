// The story of a run, for when he's down: the way he came, how fast, where he flew and where he fell; and what it was worth.
// (Kept as he goes by run.js, drawn by runmap.js, shown by results.js.)
//
// Medals: a race's go to the first three home. For the rest, courses/index.json says what each takes: `medals: { time: [gold, silver,
// bronze] }` (s), or `{ score: [...] }`, or `{ gates: [...] }`: how many cleared, whether or not he got to the end.
export const SKI = 0, AIR = 1, RAIL = 2, FALL = 3;
const GAP = 2.5, JUMP = 25;   // (m: how far apart the points of his line are; farther than this in one go, he's been carried there)
export const MEDALS = ['', 'Bronze', 'Silver', 'Gold'];

export class Story {
  constructor() { this.reset(); }
  reset() { this.pts = []; this.marks = []; this.top = null; }

  // Each frame: where he is, how fast (m/s), and how (SKI, AIR, RAIL, FALL).
  step(x, y, v, how) {
    const P = this.pts, l = P.at(-1), d = l ? Math.hypot(x - l.x, y - l.y) : Infinity;
    if (d >= GAP || (how !== l.how && d > 0.4)) P.push({ x, y, v, how, cut: !!l && d > JUMP });
    if (how !== FALL && !(v <= this.top?.v)) this.top = { v, i: Math.max(0, P.length - 1) };
  }
  // Something worth a mark on the map, where he is now. kind: 'wipe', 'air', 'trick', 'hoo', 'lights'; worth: which of a kind to
  // keep, if there's only room for some. (best: only ever one of these.)
  mark(kind, worth, text, sub = '', { best = false, i = this.pts.length - 1 } = {}) {
    if (i < 0) return;
    if (best) { const was = this.marks.findIndex((m) => m.kind === kind); if (was >= 0) { if (this.marks[was].worth >= worth) return; this.marks.splice(was, 1); } }
    this.marks.push({ kind, worth, text, sub, i });
  }
  // Down from a jump: the middle of it is where the mark goes.
  flew(t, dist) {
    const P = this.pts; let j = P.length - 1; while (j > 0 && P[j].how === AIR) j--;
    this.mark('air', t, `${t.toFixed(1)} s of air`, `${dist.toFixed(0)} m`, { best: true, i: Math.round((j + P.length - 1) / 2) });
  }
  // Those to show, in the order he came to them. (The rest of his falls get a cross, and no words.)
  tell(kmh, most = 7) {
    const by = (k, n) => this.marks.filter((m) => m.kind === k).sort((a, b) => b.worth - a.worth).slice(0, n);
    const list = [...by('trick', 1), ...by('lights', 1), ...by('air', 1), ...by('wipe', 3), ...by('hoo', 2)].slice(0, most - 1);
    if (this.top) list.push({ kind: 'top', worth: this.top.v, i: this.top.i, text: `${kmh} km/h`, sub: 'top speed' });
    for (const m of this.marks) if (m.kind === 'wipe' && !list.includes(m)) list.push({ ...m, text: '', sub: '' });
    return list.sort((a, b) => a.i - b.i);
  }
}

// What a run earns: 3 gold, 2 silver, 1 bronze, 0 nothing. goals: the course's `medals`; got: { place, time, score, gates }, or his records.
export function medalFor(goals, { place, time, score, gates = 0 }) {
  if (place) return Math.max(0, 4 - place);
  if (goals?.gates) return goals.gates.filter((g) => gates >= g).length;
  if (goals?.score) return score ? goals.score.filter((g) => score >= g).length : 0;
  return goals?.time && time ? goals.time.filter((g) => time <= g).length : 0;
}
// And what the next one up takes. (null: there's none.)
export function nextMedal(goals, medal) {
  const all = goals?.time ?? goals?.score ?? goals?.gates; if (medal >= 3 || !all) return null;
  return { name: MEDALS[medal + 1], at: all[2 - medal] };
}

// What he has to say about it. e: how it went (run.js); luck: 0 to 1.
export function grumble({ cut, place, of, medal, falls, first, best }, luck = Math.random()) {
  const say = (...l) => l[Math.min(l.length - 1, Math.floor(luck * l.length))];
  if (cut) return say('I know a shortcut when I see one.', 'The trees were in my way.');
  if (place === 1) return say('Obviously.', 'Was there ever any doubt?', 'Tell the Hoos I said ha.');
  if (place && place === of) return say('I was letting them win.', 'Somebody had to be last.');
  if (falls >= 4) return say('The mountain started it.', 'I meant to do every one of those.', 'I’ve bruises on my bruises.');
  if (place) return say('They cheated.', 'I was admiring the view.', 'Next time, no mercy.');
  if (medal === 3) return say('Fine. That was good.', 'Don’t make a fuss.', 'I almost smiled.');
  if (first) return say('So that’s what’s down here.', 'One down. Hmph.', 'I’ve had worse mornings.');
  if (best) return say('Faster than the last fool. Me.', 'Hmph. Not bad.', 'Write that one down.');
  if (falls) return say('Snow. Everywhere. Even there.', 'Nobody saw that, right?', 'It’s supposed to hurt a bit.');
  return say('Not a hair out of place. Hmph.', 'I’ve had worse Tuesdays.', 'Is there any soup?');
}
