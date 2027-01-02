# Ski Curmudgeon

Chuck, a green curmudgeon on red skis, against the mountain. A plain web page: no build step, no
game engine beyond [three.js](https://threejs.org), which comes from a CDN.

**Playing:** steer with A/D (or the left half of a touch screen), W to lean in and tuck, S to snowplough, Space
to jump: a tap is a quick hop (over a log, onto a rail), and held it's a high one, all of it within a quarter of a second. In the air, A/D spins and W/S flips. He needn't come down perfectly straight (forwards or backwards), but within about 35°, or a little more off a quick hop: sideways, he falls. (Off a rail he's let off. A turn he's in the middle of as he hops isn't a spin: let go and steer again.) After a wipeout, E clips back into the skis (no need to wait till he's up, but in the back country: see below); R goes back
to the top (in a race, Reset: back on the course, about where he was, from a standstill). N turns day to night, and C (or the skier button) picks the course.

**Poling:** on the snow, tap Shift or J (or the Pole button, which is Grab in the air) to push with both poles.
Tap again just as his hands come back up and each push is stronger; hold it for a steady plod. It's worth most
when he's slow, nothing much over 85 km/h, and he can't tuck meanwhile. (Not in the halfpipe, where he has no poles.)

**Grabs:** on a proper jump, four buttons come up (or press 1 to 4): hold one for a grab, and go from one to another. They're always
the same four, but in Neon Gully, where they change as he spins and flips, 28 in all. Holding on through a turn, or the right ones in a row, earns a bonus. Shift or J
(or the Grab button) does one of them too, on any jump.

**Rails and logs:** ski on at the flagged end, or hop on. Nothing pulls him
to one: line it up yourself. On it, steering turns him, right round if you like, but tips him over that way
too; steer back to right him (the bar at the top) before he falls off. Losing it while he's sideways usually means a
crash. Space hops off. In Candy Cane Park, slides, turns, tricks and grabs score points.

**Music:** five recordings, one for each kind of course: swing, polka, a western, funk, and a winter night for Last Light. The
music follows him: bigger and brighter the faster he goes, a rumble in the air, back with a crash when he lands, and rude when
he falls over. In Candy Cane Park and Neon Gully the air opens it out instead: the bass drops away and it echoes, the horns shout at
each grab, and the bass comes back as he lands. (On or off in Settings. How it works: `tools/music`.)

**Racing:** in The Hootenanny seven Hoos start alongside him. Steer into one to shove them: once unsteadies them,
twice (or one good hit) bowls them over. Hit one too fast and he goes down too. Landing on one is a springboard. Once down, they gather below the finish to cheer, like skittles. After a crash
he's back in his skis as soon as he's stopped sliding (or sooner, with E or Skis on). Cutting through the woods costs him his place.

**Playing with friends:** *Play with friends*, where you pick a course, opens a lobby. Send them the link: whoever opens it is in, up to seven, each on their own screen, and you all stay together
from one course to the next. *Pick a course* (or *Change*, or the courses after a race) takes everybody there; whoever's still on their way down follows when they're down. Any of them can be
gone down together: anyone there can start it, and everyone's off at once. On the trick courses (Candy Cane Park, Neon Gully and Apex Line) it goes by points, not by who's first (`points`, in the course's `pals`): the plate says how he stands as he goes, nobody's won till everybody's
down. There they're off three seconds apart (`APART`, in `src/guests.js`), somebody else first each time, for a clear run at the first jump. (As many points as each other: whoever was quicker down.) And any of them can be skied alone, with the lobby still there: the gold
button at the top goes back to it, wherever they've got to. Nobody's out of it till they press *Leave*, or haven't been heard of for a quarter of an hour (`AWAY`, in `relay/rules.js` and `src/lobby.js`):
a locked phone or a closed tab only shows them as away, and the game opened again on that device offers the way back.
Hoos fill the places that are left. Friends are as solid as anyone: shove them, bowl them over, land on them. Walls, baubles, doors and the avalanche do the same on
everyone's screen, and come down for the lot of you. It can't start till everyone's screen is ready. The race doesn't stop for a menu.
(Times and places against friends aren't kept as records. Points are.)
The ones that aren't races (`pals`, in the course and in `courses/index.json`) are a race only with friends in it, and there are no Hoos. In a race there's no going back to the top: out of a crevasse on The Groaner he's put back above it, with room for a run at it;
and lost in the dark on Last Light, at the last torch he passed. There the others are seen by the lamps they carry, and torches flare as they go by. The Groaner's bridges and overhangs bear everybody's weight: somebody ahead may have brought one down.
They can look The Bad Idea over from where they gather. Fallen in the back country, they've still
to walk to their skis (Reset won't do instead, for the first 15 seconds), and are seen to; and when one of them sets the slope off, it comes down on everybody's screen. After five minutes the rest can start again without whoever's still up there.

**The Big Whoomph:** a race against the Hoos and an avalanche. One of them yodels, the mountain lets go, and it's
every skier for himself down an open face, any line you like. The avalanche never drops far behind, and surges past on both sides to
hem him in: a fall costs most of his lead, a slow one the race. Hoos you knock down may not get up in time. At the
bottom, jump the crevasse (from 60 km/h or so): the avalanche can't.

**Tumbledown:** a race down a course that's falling to bits. Walls of snow crack across the foot and topple over the track: keep to the
other side. Dead trees (the ones with orange paint) come down across it: jump them, go round the tip, or tuck and duck under. The
bends are sheet ice, but for a strip of snow that grips, inside or out: take that, or slide, and steer the other way before he spins
right round. The walls down the last straight all go, one after another, close behind him: don't stop.

**The Rigmarole:** the longest race, and somebody has booby-trapped it. In order: a crowd of snowmen (go through them, they're counted);
giant baubles swinging across the track; candy-cane poles going round, to be hopped; a wall and some trees, as on Tumbledown; then banks of
snow funnel him into a corridor with three jumps, and a wall of snow behind each. One is snow all through: he smashes it, and down it comes. The
other two are ice underneath, and he doesn't. Which is which changes every time and nothing gives it away, though the Hoos will hang back to
see what becomes of him. (Cracked ice shatters after a moment, so nobody's stuck.) Then jaws of ice, snow cannons over sheet ice, and a giant
snowman to be skied through, whose head comes off and rolls after him all the way to the last jump. (Fall behind and the Hoos ease off, but not for ever: every fall, they wait for him less.)

**The back country:** in Grumble Gulch and The Groaner, and on The Bad Idea, a fall has to be paid for. He has all of it, gets up, and walks (well, stamps) to one of his skis
or poles; any one will do, and then he can clip in. There's a marker over the nearest, and the arrow at the top points to it, with how far it is. The clock doesn't wait. If there's no
getting to any of it, something slides down after him. (`search` in the course file, and `src/search.js`.)

**The Bad Idea:** a whole mountain, a mile and a half of it and 2,200 m from top to bottom, at 40° and thereabouts (50° in the couloir). It starts from across the valley: look it over (drag, zoom), and plant up to fourteen flags, for from
above all there is to see of a cliff is where the snow stops. Then ski it. Anywhere but on a way that goes he comes down on bare rock, and that's that, though the snow leads him to it (`swells`) and some of it looks as if it might go. Whoever sticks to the middle has it hard, all the way: the easy ways round are 40 m and more off to one side or the other, and have to be looked for. From the top:
The whole of that side of the mountain is made the same way, with cliffs, crevasses and woods going on well past where he can ski, so it doesn't look like one chute; out on the snow, canes with orange
flags mark the edges. Past those he's off the mountain, and sent back up.

- **The summit:** over the cornice at 40 km/h or more, or through the notch in it.
- **The staircase:** three drops in a row, each to one side of the last, all of them at 45 km/h or more; or by the slots at the side.
- **The ice:** he can't steer much on it, so the lane has to be picked before it. The one straight ahead ends in rocks.
- **The gorge:** on to the rock in the middle of it at 70 km/h, and straight off again; or along a ledge.
- **Two bands of cliffs,** each with a narrow slot through it, a drop that wants 55 km/h and one that wants 70. Between them, a couloir, then **a gap:** nothing under 70 clears it. There's another couloir, narrower and well off to the side, with a fin of snow across its gap, not much wider than he is. Then **ribs,** and the slope above them letting go: stay up on a rib, or outrun it.
- **The glacier:** three rows of crevasses across it. Jump them all at 65 km/h or more, or find the snow between them (at 60 or so too, if the slope's on his heels).
- **Three chutes:** one bends, one has a step in it that won't be rushed, and the wide one down the middle ends in the air, over rocks. Which he takes says what he can get to after it.
- **The knife-edge,** and off the end of it; or a way round it on each side, for whoever saw them in time.
- **The woods:** two ways through the trees, and a cliff in the middle of them. (A third way in stops at it.)
- **The last gorge:** right across. 30 m wide where he comes to it with any speed (70 km/h and more), and half that where he doesn't. Jump it and he comes down hard, but for a great pile of snow across from the middle, which goes up like a bomb when he lands in it.

Fallen, he's put back above what he fell at. Twenty-nine ways down have names, told once skied, and kept. V (or the binoculars) looks it over again. (The face's own places are counted from `zero`, not from the summit: see `src/face.js`.)

**Last Light:** pitch dark, but for the lamp on his head and a line of torches. The lamp burns down, and its light draws in; ski
close by a torch to light it afresh. Let it go out, and he has four seconds to get to one before it's back to the top. Read the ice by its glint, and listen: the wind howls over a drop. Where the torches come to
an end, jump. (It's always night there, so there's no button for it.)

## Running it

    npm run serve        # then open http://localhost:8000

On GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

**After changing any code or data, run `npm run stamp`** and commit `index.html` with the change. It
stamps every file's address with a version, so a returning player never gets a mix of old and new.
`npm run check` says whether it's up to date.

**Who you can be:** Chuck; Gert, short, round and in a cardigan; Duke, all shoulders and a flat top; Mort, thin, tired and mostly head; Pip, knee-high, in a snowsuit so stuffed her arms won't go down; Bruno, enormous, bearded to the belt, with his chair roped to his back so nobody can move it; or Olga, square, in the flares and plaits she won in in 1974, with the medal, in case it comes up. All as cross as each other. You're asked once; after that it's the face at the top of the course wall, *Who you are*
in the settings, or in the card where friends gather. They ski exactly the same, so a race is fair. Another one: a line in `src/cast.js`, a rig on Chuck's joints
(built his size, then shrunk or enlarged: `size`; as `src/gert.js`, `src/duke.js`, `src/mort.js`, `src/pip.js`, `src/bruno.js` and `src/olga.js` are, made with `src/tailor.js`; the head in `src/sdf.js`), a portrait in `index.html`, how friends see them in `src/pals.js`; `node --test tools/cast.test.mjs` checks they'll stand, fall and get up.

**The relay**, for racing friends, isn't on GitHub Pages, and pushing doesn't change it. After changing anything in `relay/`, put it up from that folder with
`npx wrangler deploy`. It only answers the game's own page and `localhost` (`HOMES` in `worker.js`), and its address is `RELAY` in `src/friends.js`: change both for a
copy of your own. To try a change first, `npx wrangler dev` there, and open the game with `&relay=local`. If it's ever down, only racing friends stops working.

## How it's laid out

| | |
|---|---|
| `courses/*.json` | A course: the mountain's shape, the line down it, berms, jumps, rails, a ravine, powder, trees, banner. `src/mountain.js` explains each part. `courses/index.json` lists them for the picker. |
| `src/main.js` | The entry point: sets everything up and runs the loop. |
| `src/mountain.js` | Turns a course into ground: heights, snow depth, slopes, what's in the way. |
| `src/dig.js` | Works out a ravine's or a face's ground in several workers at once while the graphics start, and hands it to `mountain.js`. If they can't, `mountain.js` does it itself. `node --test tools/dig.test.mjs` checks it's the same ground. |
| `src/rng.js` | Random numbers from a seed (apart from `util3d.js`, so that the ground needs no three.js). |
| `src/scenery.js` | Trees, jump markings and poles, rails, cliffs and boulders, the banner, far peaks, sky. |
| `src/hud.js` | What the game says while he skis: messages (shouts, notes, tricks, wipeouts, the finish, each with a look of its own) and the plate along the top with his speed. |
| `src/story.js` | What happened on the way down: his line, his best jump, his worst falls; what it was worth (medals: `medals` in `courses/index.json`, three times, three scores or three counts of gates, gold first; a race's go to its first three); and what he has to say about it. |
| `src/results.js`, `src/runmap.js`, `src/confetti.js` | The finish: paper in the air; then the sheet with a map of the mountain, drawn from the real one, and his line running down it again. From there he goes again, or (or if he does nothing) on to the courses. When it comes up is in `run.js` (`after`): a few seconds after the line (in a race, time enough to hit some Hoos). |
| `src/posters.js`, `ui/` | The courses' posters, for the card they're picked from (cut-paper pictures, as SVG; a new course needs one, and a `kind` and `medals` in `courses/index.json`), and the lettering (Londrina Solid, SIL Open Font License). The rest of the menus' looks are in `index.html`. |
| `tools/card.mjs`, `ui/card.png`, `ui/icon-*.png` | The picture shown when the game's link is sent to someone, the icons for a browser's tab and a phone's home screen, and what draws them. |
| `src/town.js`, `backdrop/` | Hooville in the distance: a flat picture of each building, and of its lit windows. |
| `src/run.js` | A run: start, finish, bounds, wipeouts, records. |
| `src/skis.js` | The skiing itself: edges, carving, air, grabs, rails and logs, landings, crashes, gear flying. The numbers at the top set the feel. |
| `src/race.js` | A race: the Hoos' own steering, everyone bumping into everyone, who's in front. Who they are and how good is `FIELD`. |
| `src/cast.js`, `src/gert.js`, `src/duke.js`, `src/mort.js`, `src/pip.js`, `src/bruno.js`, `src/olga.js`, `src/caked.js` (the snow a fall leaves on them, and where), `src/tailor.js`, `src/castreal.js`, `src/pals.js` | Who you can be, and picking; everyone but Chuck, and what they're made with; the same in the full look; and how friends see each of them, built like a Hoo. |
| `src/lobby.js`, `src/guests.js`, `src/friends.js` | Playing with friends: the lobby, which they stay in from course to course, and the names over their heads; friends in a race in place of the Hoos; and the line to them, with how each is shown where he is by now, not where he was when he said so. |
| `relay/` | What joins them up: a small server on Cloudflare (a Worker, with a Durable Object for each room), as GitHub Pages can only hand out files. It keeps who's in, and which course they're all at. `rules.js` has who gets in, how long they're kept a place, and what counts as a race. |
| `src/avalanche.js`, `src/avalanchelook.js` | The avalanche in a race: where its front is and how fast it comes, and the lumps of snow it drives along; and the cloud and mist it's drawn as. |
| `src/snow/clumps.js` | Lumps of snow as real things: they fall, roll, spin, knock into each other, grow and break up. The avalanche's lumps and the billows of its cloud, and the blocks on The Groaner. Each of those only nudges them to keep up. |
| `src/snow/balls.js`, `src/snow/ballslook.js` | Deep snow clumping: lumps come off his skis, off a hard landing, and off steep banks as he goes by, roll down as real things, pick up snow as they go, leave a groove, and burst on whatever they hit hard. |
| `src/topple.js`, `src/topplelook.js` | Tumbledown: the walls of snow and dead trees that fall across the track, by their own weight, and what they break into; and how they look. |
| `src/traps.js`, `src/trapslook.js` | The Rigmarole's contraptions: where each is, what it's doing, who's run into it, and what the Hoos make of it; and how they look. What it does to whoever's hit is `rigging()` in `race.js`. |
| `src/lamp.js`, `src/lamplook.js` | Last Light: his lamp, the torches and the northern lights; and how they look. |
| `src/search.js` | The back country: finding a ski or a pole after a fall. |
| `src/face.js`, `src/scout.js` | The Bad Idea: the cliffs, the ways through them, the gap and the rubble (`ravine.face` in the course file: each part is explained there), and which ways he's taken; looking it over beforehand, and his flags. |
| `src/massif.js` | The Bad Idea's mountain: its summits, ridges, gullies and beds of rock (`mountain.massif` in the course file; `open` is how far the face the run's on goes on to each side). |
| `src/wild.js` | The back country (The Groaner; the ribs on The Bad Idea): snow that breaks off and comes down, and what it does to Chuck: rides under him, sweeps him away, flattens him. |
| `src/snow/lips.js`, `src/snow/slide.js`, `src/snow/lipslook.js`, `src/snow/cloud.js` | Its physics: lips and bridges of snow, each slab breaking when it bears more than it can, the crack running on along the row; then the slide, an avalanche model (friction and drag after Voellmy) worked out in 1 m squares over the whole ravine, on the processor. It digs up snow, finds its own way down and comes to rest in heaps. Near Chuck it drives the graphics card's snow (`pack.js`). And how all that's drawn. |
| `src/cave.js` | The ice tunnel, its icicles, and the towers of ice on the glacier. |
| `src/hoo.js`, `src/hoobody.js`, `src/hoorag.js` | The Hoos who race: how they move; how they're built and dressed (each one mesh); and their ragdoll when they're knocked down. |
| `src/rails.js`, `src/park.js`, `src/tricks.js` | A park's rails and boxes: how they ride, how they look; and the points for tricks and combos. |
| `src/chuck.js`, `character.js`, `locomotion.js`, `ragdoll.js` | Chuck on foot, his body, how he moves, how he falls; and the camera. |
| `src/chuckreal*.js`, `chuckhead.js`, `chuckhands.js`, `chuckscarf.js` | His detailed look, used wherever WebGPU runs. |
| `src/snow/`, `src/gpusnow.js` | Snow: how it settles, tracks pressed into it, wind, flakes, spray. |
| `src/snow/layers.js` | What kind of snow lies where on a packed course: ice, firm or loose, worked out by a few storms, the wind and skiers, then worn by Chuck. After Cordonnier et al. 2018, [Interactive Generation of Time-evolving, Snow-Covered Landscapes with Avalanches](https://hal.archives-ouvertes.fr/hal-01736971). |
| `src/net.js` | Gets the data files, asking again if one fails or goes quiet. What to do when a download fails altogether or gets stuck is in `index.html` (`netFailed`): the page loads again by itself, twice, then at a tap. |
| `src/grain.js` | The grain of rock and of wind-worn snow, up close: two squares that repeat without a seam, drawn once by the graphics card at load. `gpumats.js` makes cliffs, boulders and sprayed-on dye lines of it, `gpusnow.js` the snow underfoot and the ridges a groomer leaves. |
| `src/snow/ice.js` | How ice looks: a square of scraped grain, cracks and trapped air drawn once by the graphics card, bent into the surface, with what it mirrors of the sky and the sun flashing off its ridges. |
| `src/snow/pack.js`, `pack.wgsl.js` | The snow’s physics on those courses and in a ravine, run on the graphics card (WebGPU): four layers that pack down, scrape off, break away in slabs and slide, thousands of colliding grains in the air, and what he feels of it read back into the skiing. Dropping into deep powder punches a hole in it. Without WebGPU the snow stays as `layers.js` lays it. After Goswami, Nordin and Nylén 2022, [Iterative discrete element solver for efficient snow simulation](https://www.diva-portal.org/smash/get/diva2:1669837/FULLTEXT01.pdf). `?nopack` turns it off. |
| `src/gpu*.js`, `chunks.js`, `weld.js`, `shadowlod.js` | Drawing, and keeping memory low enough for a phone. |
| `src/lod.js` | Simpler trees, rocks and Chuck parts farther off, where the difference is under a dot of the picture. |
| `src/sdf.js` | The shapes of Chuck's head, hands and feet. Also the worker that sculpts them while the rest loads. |

## Making a course

Copy `courses/the-bobbin.json`, give it a new `id` (the same as its file name), and add it to
`courses/index.json`. The line is drawn like a toy track: `[60]` is 60 m straight on, `[24, -90]` a
right turn of 90 degrees on a 24 m radius (+ is left). With a `track`, every turn gets its berm by
itself, the sharper the turn the higher the wall; the higher up it, the icier. Speed is what puts him on
the walls, so the hill wants to be steep: he needs about 90 km/h round a 24 m turn to ride at 45
degrees. `rolls` are humps across the straights that throw him. Two rules: keep the radius at 20 m or more, or the
banks on the inside of the turn run into each other; and leave 6 to 10 m straight between opposite
turns. Then `npm run stamp`, and open it with `?course=its-id`.

For a park, see `courses/candy-cane-park.json`: a straight line, a packed lane (`park`), `kickers` with a
`deck` and a landing (`run`), and `rails`. A course with a `park` is scored instead of timed;
one with a `race` (`field`: how many; `patience`: how many falls before they stop holding back for him, if they ever do) has Hoos to beat. For an open face with an avalanche down it, see
`courses/the-big-whoomph.json`: a wide `ravine` with a crevasse (`gaps`), and an `avalanche` (where it starts and stops, its
`pace`, and how much of a lead it allows him by how far down he is: `gap`). For a ridge with a drop either side, spines, a glacier,
a tunnel, and snow that breaks off, see `courses/the-groaner.json`: `lips` hang from a ridge's `edge` or a wall's `rim`, `bridges` cross the
`gaps`; `near` is how close to breaking each is (0.84: a hard landing nearby, or him on it for a second or two).
For a run in the dark, see `courses/last-light.json`: `night` has the `torches` (how far down, how far left of the middle), the `way` past them (no trees
grow on it) and where the northern `lights` come out, just over the edge of a drop.
For a track with things coming down on it, see `courses/tumbledown.json`: `falls` has the walls, trees and the canyon, and how soon before he's
there each lands (`when`); `track.slicks` lays sheet ice, and `track.slippery` lets his skis swing round on it. `light` gives a course its own daylight.
For one with contraptions, see `courses/the-rigmarole.json`: `traps` lists them, in any order and as many as you like, each on a straight (what each takes is at the
top of `src/traps.js`). Three `kickers` go with the three walls (`doors`), one to a lane.

Settings on the address: `?course=the-bobbin`, `?play` skips the how-to card, `?mode=night`, `?wind=0..1`, `?snow=0..1`,
`?lite` / `?full` for the phone or the desktop version, `?dpr=1` to fix the sharpness, `?timing` for
how long loading took, `?crashlog` for saved crash reports.

## Where it came from

Split from Hooville (`setosa-versicolor/Whoville`) at commit `85fc0ed`: the skiing, Chuck and the
snow were copied and cut down, and the two have gone their own ways since. The backdrop's pictures
were taken from Hooville's own houses.

## Neon Gully

Open the course picker with C or the skier button, or visit `/?course=neon-gully`.
Steer with A/D or the left stick. Ride straight anywhere on the flat, or steer into a
12 m wall. Release to coast or steer across on landing. Tuck for more height.
Tap Jump (or Space) on the climb for an extra kick. Brake to slow down.

After takeoff, release and press A/D to spin or W/S to flip. Combine both for a cork.
On touchscreens use the stick and slide your other thumb between the four moves.

Land with your skis along the way you're going, forwards or backwards, and right way up. Backwards, he rides
out backwards, and stays that way till you turn him round in the air. Stop spinning on the way down and he brings himself round, if he's within
about 60° of straight (75° for a flip) and there's time: it takes most of half a second. Sideways, or still spinning, he falls.
(`NEAR_SPIN`, `NEAR_FLIP`, `SETTLE` and `LET_GO` in `src/skis.js`.)

Press when the pose you want appears. Hold for 0.15 seconds to score, keep holding
to carry that pose through a rotation, or release and press again for a new move.

| Position at press | 1 · top left | 2 · top right | 3 · bottom left | 4 · bottom right |
|---|---|---|---|---|
| Straight | Nose | Tail | Safety | Double Japan |
| Sideways | Mute | Stale Tail | Spread Eagle | Cross Nose |
| Reverse | Switch Nose | Switch Tail | Rocket | Double Tail |
| Front flip | Double Nose | Bow | Pike | Octopus |
| Backflip | Truck Driver | Venom | Daffy | Back Scratch |
| Inverted | Claw | Scorpion | Starfish | Double Cross |
| Spin + flip | Corkscrew | Pretzel | Tornado | Twister |

### In-air combos

Confirm a move in each position in order, during one jump. Only distinct moves increase
the variety score. Each named bonus pays once per jump.

| Bonus | Sequence |
|---|---|
| Tip to Tail | Nose → Tail |
| Around the World | Straight → Sideways → Reverse |
| Unwind | Reverse → Sideways → Straight |
| Solar Eclipse | Front → Inverted |
| Moonwalk | Back → Inverted |
| Blender | Cork → Inverted |
| Rebound | Inverted → Straight |
| Full Orbit | Straight → Inverted → Straight |

Two-step sequences earn 500 points. Three steps earn 750. For hold bonuses, start a
move early. Spin 180° or 360° for Wrap, flip 180° for Overhead or 360° for Loop,
turn 90° on both axes for Gyro, or hold for a full second for Locked In.

Land cleanly to link jumps. A crash costs the pending combo. Cruise on the snow for
2.2 seconds or finish the run to bank it.

Run `node --test tools/grabs.test.mjs` to check grab scoring, `tools/lamp.test.mjs` and `tools/topple.test.mjs` for Last Light's and Tumbledown's rules, `tools/traps.test.mjs` for The Rigmarole's.
