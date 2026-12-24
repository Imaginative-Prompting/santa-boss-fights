# Sound

Everything is synthesised by this project's own code. No samples, no recordings.

| What | Made by | Lands in |
| --- | --- | --- |
| 90 effects, 228 takes | `python3 tools/audio/sfx.py` (about 7 s) | `assets/audio/sfx.ogg`, `.mp3`, `.json` |
| Score: menu, intro, death, win, and three stems for each of the three phases | `JOBS=4 python3 tools/audio/music.py [cue ...]` (about 30 s) | `assets/audio/<cue>.ogg`, `.mp3` |
| Santa's voice | live in the browser, `src/audio/voice.js` in a worker | nothing on disk |

Needs python3 with numpy and scipy, and ffmpeg for the two file formats.

## How the game drives it (`src/audio.js`)

- **The score follows the fight.** `intensity()` is how dangerous it is, *flow* is how well the player does: hits, deflects,
  perfect dodges and ripostes raise it, being hurt drops it. The second and third stem come in with it.
  Every new attempt enters phase 1 at another place in the music.
- **Sounds are in key.** Effects with `key` in `sfx.json` are bent to the chord that is playing.
- **His swings are timed to the blow**, not to the start of the move: `_swings()` reads the clip and its hit times.
- **He can say any sentence.** `say(text, { mood })` with the moods calm, angry, whisper, roar. Words he should pronounce
  in a special way go in `src/audio/lexicon.js` (ARPABET); everything else follows the spelling rules there.
- **The world closes around the player**: muffled inside the sack, bent in slow motion, a heartbeat under a third of health,
  frozen in the pause.
- **Small speakers**: `small()` in `sfx.py` repeats in overtones what a laptop cannot play below 200 Hz.

## Levels

A fight measures between -16 and -14 LUFS with peaks under -2 dBFS. `TRIM` at the top of `audio.js` balances music, effects and voice.
