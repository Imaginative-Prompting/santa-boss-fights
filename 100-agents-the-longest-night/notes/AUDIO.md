# AUDIO CONTRACT (S63)   -   everything is synthesized, nothing is loaded
Idea: you write RECIPES. A node script BAKES each recipe, measures its loudness, sets it to your `level` and packs it into a
sprite the game loads; playing it later costs one buffer source. So a recipe may use
as many nodes as it likes (layer 5-10 things: transient + body + tail), and nothing can clip or be too loud by accident.

## How it fits together
 src/audio/sfx/*.js, boss_foley.js, ambience.js   RECIPES (never loaded by the game)  --node notes/audio/bake.mjs X --ship-->  assets/sfx/X.mp3 + X.json
 notes/music/scores + inst                        scores and instruments              --node notes/music/render.mjs-------->  assets/music/*.mp3 + *.json
 src/audio/engine.js  G.audio   mixer, sprites, distance + pan + air, courtyard reverb, slow motion, pause, sliders, limiter
 src/audio/map.js               how the mix breathes: what steps back for a tell, a deflect, a hit
 src/audio/player_live.js  boss_live.js  impacts_live.js  ambience_live.js   game events -> sounds, loops driven by speed, wind, phase
 src/audio/voice.js + voice/    he really speaks: any English sentence -> phonemes -> throat model, in a worker
 src/audio/music.js             stems faded by the fight, stingers in the key of the moment
 LISTEN WITHOUT EARS: node notes/audio/bake.mjs NAME --png (one sound) | node notes/audioqa/names.mjs (missing names) |
 node --import ./notes/audio/softaudio.mjs notes/headless.mjs 12 (the whole mix of a fight, level of every bus per second, wav)

## A sound file
    export const recipes = {
      'sword.swing': {
        dur: 0.5,        // seconds to bake, tail included
        n: 4,            // variants (played in shuffled turn, never the same twice in a row)
        level: -16,      // loudness (dB, loudest 50 ms RMS). -8 giant slam, -12 big hit, -16 normal, -22 detail, -30 barely there
        bus: 'player',   // player | boss | voice | world | ambience | ui | music
        send: 0.25,      // how much goes into the big courtyard reverb, 0..1  (so bake DRY)
        ch: 1,           // 1 = mono (anything with a place in the world), 2 = stereo
        loop: false,     // true: a seamless loop (engine crossfades the seam; dur 4-10 s)
        prio: 2,         // 0 baked first ... 9 last
        make(S, i) {     // S = toolkit (below), i = variant number
          const n = S.noise('white'), bp = S.filter('bandpass', 700, 1.4), g = S.env([[0,0],[.09,1],[.4,0]]);
          S.ramp(bp.frequency, [[0,500],[.12,2600*S.rnd(.9,1.1)],[.4,400]]);
          S.chain(n, bp, g, S.out);
        },
      },
    };
## Toolkit S  (time always starts at 0; all sources are started for you)
 S.osc(type, freq, {t=0, stop, detune})   'sine' 'triangle' 'sawtooth' 'square'
 S.noise('white'|'pink'|'brown'|'crackle')   endless, starts at a random place      S.hz(midi)   S.rnd(a,b)   S.pick(array)
 S.gain(v)   S.filter(type, freq, q, gain)   S.pan(x)   S.delay(sec)
 S.env([[t,v],[t,v],...], 'exp'|'lin')  -> gain node with that envelope (exp default)      S.ramp(param, [[t,v],...], 'exp'|'lin')
 S.drive(amount, 'soft'|'hard'|'fold')   waveshaper                      S.comb(freq, feedback, damp)   ringing tube/string
 S.verb(seconds, damp, wet)  small baked room for things that need their own space
 S.modal([[freq, decay, gain], ...], exciter='click'|'noise'|node)  -> node: struck metal, ice, wood, glass, bells
 S.fm(freq, ratio, index, [[t,v]...indexEnv])  -> node               S.pluck(freq, decaySec, bright 0..1)  -> node (string)
 S.voice(freq|[[t,f],...], [[t,'ah'|'oh'|'oo'|'eh'|'ee'|'mm'|'uh'],...], {size=1 (1.35 = giant), breath, rough})  -> node: throat+formants
 S.samples((t, n) => value)  -> node: your own math, sample by sample (keep it short)
 S.chain(a, b, c, ...) connects in a row, returns the last      S.mix(a, b, ...) -> gain node      S.at(t, fn) shifts: fn(S2) starts at time t
 S.out   the output.  S.ctx the OfflineAudioContext if you need raw nodes.  S.dur
## Playing (game side)
 G.audio.play('swingLight', {pos:{x,y,z}, follow, near:7, gain:1, rate:1, pan, delay, from, variant, exact, send, gap}) -> {stop(fade), set({gain,rate,pos}), dur}
 G.audio.loop('amb.wind.low', {gain, pos})  same handle, may be asked for before the first click      G.audio.has(name)
 G.audio.duck(bus, dB, attack, hold, release)   .hush(sec) no small jingles   .muffle(0..1, sec)   .volume('master'|'music'|'sfx'|'voice', 0..1)
 Sound wakes with the first click or key, or with a controller's button where the page may make sound (engine.js, padWake); elsewhere soundhint.js asks for one click.
 Unknown names are silently skipped (and listed in G.audio.missing), so nothing ever breaks the game.
