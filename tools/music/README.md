# The band

The game's music is written as text (one file per tune), played through sampled instruments, mixed, and
saved as MP3s in `music/`. The game (src/music.js) puts them together as it goes.

- `band.py`: the players, the rooms and the mixing desk. `mel()` explains how a line is written down.
- `grump.py` Chuck's tune, a sulky swing; `hoot.py` the Hoos' polka; `outlaw.py` the back country;
  `funk.py` the trick parks; `night.py` Last Light. `sting.py`: endings, falls and the crash of a landing.

To change something (needs `fluidsynth`, `ffmpeg`, the `musescore-general-soundfont-lossless` and `fluid-soundfont-gm` packages, and
Python with `numpy scipy soundfile pyloudnorm pedalboard mido librosa`), from this folder:

    mkdir -p cache out
    python3 attack.py                                        # how quickly each instrument speaks (once)
    python3 balance.py hoot                                  # sets every part to the loudness LEVEL gives it
    python3 render.py hoot                                   # out/hoot-full.wav, to listen to
    python3 render.py hoot '' '' -x ../../music/hoot         # the MP3s the game plays
    python3 score.py ../..                                   # tells the game (src/score.js); then npm run stamp

`balance.py` also keeps what it worked out for `render.py`, and `sting.py` borrows the grump's players, so balance `grump` first.

The tunes are the game's own. The instruments are from the MuseScore_General SoundFont (S. Christian Collins; MIT licence),
made from FluidR3 (Frank Wen; MIT) and others.
