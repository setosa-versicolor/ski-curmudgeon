// Who's in, who's only away for a bit, and what counts as a race: worker.js's rules, by themselves so they can be tested (tools/friends.test.mjs).
export const MOST = 7;               // (as many as there are places for: the Hoos', src/hoo.js)
export const ROOM = /^[a-z]{6}$/;    // an invitation's code
export const LEAD = 3800;            // from "start" to the off (ms): time for everyone to hear, then three, two, one
export const LONGEST = 300000;       // whoever isn't down by then isn't coming (ms)
export const AWAY = 900000;          // out of touch for so long (ms), and they've left. (src/lobby.js has it too)

// A name as it'll be shown: short, on one line, nothing in it that isn't seen.
export const tidy = (name) => [...String(name ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();

// Which curmudgeon they are: whatever the game calls them. (It knows who there is; this doesn't need to.)
export const cast = (who) => (/^[a-z]{1,12}$/.test(who ?? '') ? who : '');

// Which course: whatever the game calls it.
export const place = (id) => (/^[a-z][a-z0-9-]{0,39}$/.test(id ?? '') ? id : null);

// Whoever's line has gone, without a word that they were leaving: they keep their place. But not for ever.
export const still = (away, now) => away.filter((o) => now - o.left < AWAY);
// Ready to be raced against: where the others are, and not off on a course by themselves. (An older page doesn't say where it is.)
export const atGate = (o, course) => !o.alone && !o.moving && (!o.on || !course || o.on === course.id);

// Which place somebody has, 0 to 6: it's their number, and the colour of their skis. Their own back, if they had one; else the first
// that's free, and not being raced in. (null: there's no room.)
export function seat(here, race, key, had, now) {
  const mine = had ?? race?.racers.find((r) => r.key === key)?.slot, taken = new Set(here.map((o) => o.slot));
  if (mine != null && !taken.has(mine)) return mine;
  if (!over(race, here, now)) for (const r of race.racers) taken.add(r.slot);
  for (let i = 0; i < MOST; i++) if (!taken.has(i)) return i;
  return null;
}

export const newRace = (here, n, at, course = null) => ({ n, at, course: course?.id ?? null, racers: here.map(({ key, page, slot, name, who }) => ({ key, page, slot, name, who, time: null, points: null, out: false })).sort((a, b) => a.slot - b.slot) });
// (Everyone's down, or given up, or gone.)
export const over = (race, here, now) => !race || now > race.at + LONGEST || race.racers.every((r) => r.time != null || r.out || !here.some((o) => o.key === r.key));

// What somebody says they came home with: how long it took (s); and on a course that goes by them, how many points. (null: that can't be. since: how long ago the off was, s.)
export function came({ time, points = null }, since) {
  const t = Number(time), n = points === null ? null : Number(points); if (n !== null && !(Number.isInteger(n) && n >= 0 && n < 1e8)) return null;
  return t > (n === null ? 5 : 1) && t < since + 1.5 ? { time: Math.round(t * 1000) / 1000, points: n } : null;
}

// The room, as everyone in it is told of it. (Never anyone's key.)
//   players  at the gate, or in the race   away  the rest of them: on (the course they're on; null: out of touch, since left), alone, moving (on their way to where the others are)
export const view = (here, race, now, away = [], course = null) => ({
  now, course, away: [...here.filter((o) => !atGate(o, course)).map(({ slot, name, who, on, alone, moving }) => ({ slot, name, who, on: on ?? null, alone: !!alone, moving: !!moving, left: null })), ...away.map(({ slot, name, who, moving, left }) => ({ slot, name, who, on: null, alone: false, moving: !!moving, left }))].sort((a, b) => a.slot - b.slot),
  players: here.filter((o) => atGate(o, course)).map(({ slot, name, who }) => ({ slot, name, who })).sort((a, b) => a.slot - b.slot),
  race: race && { n: race.n, at: race.at, course: race.course ?? null, over: over(race, here, now), racers: race.racers.map(({ key, slot, name, who, time, points, out }) => ({ slot, name, who, time, points: points ?? null, out, here: here.some((o) => o.key === key) })) },
});
