// Who's in, and what counts as a race: worker.js's rules, by themselves so they can be tested (tools/friends.test.mjs).
export const MOST = 7;               // (as many as there are places for: the Hoos', src/hoo.js)
export const ROOM = /^[a-z]{6}$/;    // an invitation's code
export const LEAD = 3800;            // from "start" to the off (ms): time for everyone to hear, then three, two, one
export const LONGEST = 180000;       // whoever isn't down by then isn't coming (ms)

// A name as it'll be shown: short, on one line, nothing in it that isn't seen.
export const tidy = (name) => [...String(name ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();

// Which curmudgeon they are: whatever the game calls them. (It knows who there is; this doesn't need to.)
export const cast = (who) => (/^[a-z]{1,12}$/.test(who ?? '') ? who : '');

// Which place somebody has, 0 to 6: it's their number, and the colour of their skis. Their own back, if they had one; else the first
// that's free, and not being raced in. (null: there's no room.)
export function seat(here, race, key, had, now) {
  const mine = had ?? race?.racers.find((r) => r.key === key)?.slot, taken = new Set(here.map((o) => o.slot));
  if (mine != null && !taken.has(mine)) return mine;
  if (!over(race, here, now)) for (const r of race.racers) taken.add(r.slot);
  for (let i = 0; i < MOST; i++) if (!taken.has(i)) return i;
  return null;
}

export const newRace = (here, n, at) => ({ n, at, racers: here.map(({ key, slot, name, who }) => ({ key, slot, name, who, time: null, out: false })).sort((a, b) => a.slot - b.slot) });
// (Everyone's down, or given up, or gone.)
export const over = (race, here, now) => !race || now > race.at + LONGEST || race.racers.every((r) => r.time != null || r.out || !here.some((o) => o.key === r.key));

// The room, as everyone in it is told of it. (Never anyone's key.)
export const view = (here, race, now) => ({
  now, players: here.map(({ slot, name, who }) => ({ slot, name, who })).sort((a, b) => a.slot - b.slot),
  race: race && { n: race.n, at: race.at, over: over(race, here, now), racers: race.racers.map(({ key, slot, name, who, time, out }) => ({ slot, name, who, time, out, here: here.some((o) => o.key === key) })) },
});
