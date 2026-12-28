# The music

Five recordings, one for each kind of course, made with Google's Lyria 4 from the game's own tunes (the versions the game
first had, played by sampled instruments, are in the git history before "The real recordings"). The game (src/music.js) plays
each in pieces a few bars long that join up without a seam, with the drums in a layer of their own.

To put in a new recording, make a folder with each one as `<tune>.wav` (44.1 kHz) and `bars.json`, the time of every bar line
(this folder's has the ones in use; a beat tracker such as `beat_this` finds them), then from here:

    python3 split.py <folder> 4 hoot      # takes the drums out (demucs)
    python3 cut.py <folder> ../..         # the pieces, the endings and src/score.js; then npm run stamp

`MAP` in `cut.py` says where in each recording things happen: where a go can start, where it goes round again, the quiet bars
for waiting about, the northern lights, the ending.

Last Light's own landing and fall are `hush.py` (made the same way). The trick parks' landing, and the
horns for each grab, are `horns.py`. The other falls ("wah, wah, wah"), the shrugs and the crash of a landing are from `sting.py`, played through sampled instruments by
`band.py` (it borrows players from `grump.py` and `hoot.py`; `attack.py` and then `balance.py grump`, `balance.py sting` once before
`render.py sting '' '' -x ../../music/sting`). It needs `fluidsynth`, `ffmpeg` and the packages `musescore-general-soundfont-lossless` and
`fluid-soundfont-gm`. The instruments are from the MuseScore_General SoundFont (S. Christian Collins; MIT licence), made from
FluidR3 (Frank Wen; MIT) and others.
