# Ski Curmudgeon

Chuck, a green curmudgeon on red skis, against the mountain. A plain web page: no build step, no
game engine beyond [three.js](https://threejs.org), which comes from a CDN.

**Playing:** steer with A/D (or the left half of a touch screen), W to tuck, S to snowplough, Space
to hop. In the air, A/D spins and W/S flips. After a wipeout, E clips back into the skis; R goes back
to the top. N turns day to night, and C picks a run: Curmudgeon Run (open powder and a big jump) or
Grumble Gulch (a ravine of cliffs, boulders, drops and fallen logs).

**Grabs:** in the air, hold Shift or J (or the Grab button). Straight, it's a safety; spinning, a mute;
flipping forward, a nose; flipping back, a tail; both at once, a japan. Let go before you land.

**Rails and logs:** ski on at the flagged end, or hop on. Steer as you land on one to slide across it.
Steer against the way you're tipping to keep your balance (the bar at the top); Space hops off.

## Running it

    npm run serve        # then open http://localhost:8000

On GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

**After changing any code or data, run `npm run stamp`** and commit `index.html` with the change. It
stamps every file's address with a version, so a returning player never gets a mix of old and new.
`npm run check` says whether it's up to date.

## How it's laid out

| | |
|---|---|
| `courses/*.json` | A course: the mountain's shape, the line down it, jumps, rails, a ravine, powder, trees, banner. A new one also goes in `COURSES` in `src/main.js` and the run picker in `index.html`. `src/mountain.js` explains each part. |
| `src/main.js` | The entry point: sets everything up and runs the loop. |
| `src/mountain.js` | Turns a course into ground: heights, snow depth, slopes, what's in the way. |
| `src/scenery.js` | Trees, jump markings and poles, rails, cliffs and boulders, the banner, far peaks, sky. |
| `src/town.js`, `backdrop/` | Hooville in the distance: a flat picture of each building, and of its lit windows. |
| `src/run.js` | A run: start, finish, bounds, wipeouts, records. |
| `src/skis.js` | The skiing itself: edges, carving, air, grabs, rails, landings, crashes, gear flying. The numbers at the top set the feel. |
| `src/chuck.js`, `character.js`, `locomotion.js`, `ragdoll.js` | Chuck on foot, his body, how he moves, how he falls; and the camera. |
| `src/chuckreal*.js`, `chuckhead.js`, `chuckhands.js`, `chuckscarf.js` | His detailed look, used wherever WebGPU runs. |
| `src/snow/`, `src/gpusnow.js` | Snow: how it settles, tracks pressed into it, wind, flakes, spray. |
| `src/gpu*.js`, `chunks.js`, `weld.js`, `shadowlod.js` | Drawing, and keeping memory low enough for a phone. |

Settings on the address: `?course=grumble-gulch`, `?play` skips the how-to card, `?mode=night`, `?wind=0..1`, `?snow=0..1`,
`?lite` / `?full` for the phone or the desktop version, `?dpr=1` to fix the sharpness, `?timing` for
how long loading took, `?crashlog` for saved crash reports.

## Where it came from

Split from Hooville (`setosa-versicolor/Whoville`) at commit `85fc0ed`: the skiing, Chuck and the
snow were copied and cut down, and the two have gone their own ways since. The backdrop's pictures
were taken from Hooville's own houses.
