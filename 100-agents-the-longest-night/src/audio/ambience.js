// The night itself: wind, ice, timber, bells, the workshop behind its walls, the small folk at the windows.
// Baked offline by notes/audio/bake.mjs into assets/sfx/ambience.* ; src/audio/worldsound.js plays it.
import * as A from './ambience_dsp.js';

const out = (s) => (s.ch.length > 1 ? { L: s.ch[0], R: s.ch[1] } : s.ch[0]);
const mono = (s) => {
  if (s.ch.length < 2) return s.ch[0];
  const [a, b] = s.ch, o = new Float32Array(a.length);
  for (let i = 0; i < o.length; i++) o[i] = (a[i] + b[i]) * 0.7071;
  return o;
};
const sealed = (s, asMono = false) => (asMono ? mono(s) : out(s));   // these loops already close perfectly: 'seamless'
const seed = (base, i) => base + i * 1013;
const loop = (level, pcm, more = {}) => ({ dur: 10, n: 1, level, bus: 'ambience', send: 0, ch: 2, loop: true, seamless: true, prio: 1, pcm, ...more });
const shot = (level, n, pcm, more = {}) => ({ dur: 6, n, level, bus: 'ambience', send: 0.1, ch: 1, prio: 5, pcm, ...more });

export const kbps = { 1: 72, 2: 112 };   // dark, noisy, far away: more bits would buy nothing

export const recipes = {
  // ---- beds
  'amb.wind.low': loop(-22, (sr) => sealed(A.windLow(sr)), { seamless: false }),
  'amb.wind.mid': loop(-23, (sr) => sealed(A.windMid(sr))),
  'amb.wind.gust': loop(-21, (sr) => sealed(A.windGust(sr))),
  'amb.wind.sing': loop(-27, (sr) => sealed(A.windSing(sr))),       // towers and chimneys whistle D and A
  'amb.candles': loop(-26, (sr) => sealed(A.candleLoop(sr), true), { ch: 1 }),
  'amb.fire': loop(-21, (sr) => sealed(A.fireLoop(sr)), { seamless: false }),
  'amb.workshop': loop(-24, (sr) => sealed(A.workshopLoop(sr), true), { ch: 1 }),
  'amb.whispers': loop(-27, (sr) => sealed(A.whisperLoop(sr))),
  'amb.sleigh': loop(-26, (sr) => sealed(A.sleighLoop(141, sr), true), { ch: 1 }),
  // ---- things that move
  'amb.creak': shot(-25, 3, (sr, i) => mono(A.creak(seed(111, i), { dur: 1.3 + 0.35 * i, r0: 12 + 3 * i, r1: 34 + 11 * i, pitch: [1, 0.78, 1.22, 0.9][i % 4] }, sr))),
  'amb.chain': shot(-27, 3, (sr, i) => mono(A.chain(seed(131, i), sr))),
  'amb.garland': shot(-26, 3, (sr, i) => mono(A.jingle(seed(121, i), { count: 16 + 8 * i, spread: 0.45 + 0.16 * i }, sr)), { bus: 'world' }),
  'amb.glass': shot(-25, 2, (sr, i) => mono(A.windowRattle(seed(151, i), sr)), { bus: 'world' }),
  'amb.snowslide': shot(-19, 2, (sr, i) => mono(A.snowSlide(seed(161, i), sr)), { bus: 'world' }),
  'amb.ice.crack': shot(-19, 3, (sr, i) => mono(A.iceCrack(seed(171, i), { deep: 0.35 + 0.15 * i }, sr)), { bus: 'world' }),
  'amb.ice.groan': shot(-23, 2, (sr, i) => mono(A.iceGroan(seed(181, i), sr)), { bus: 'world' }),
  'amb.rush': shot(-19, 2, (sr, i) => out(A.windRush(seed(221, i), sr)), { ch: 2 }),
  // ---- far away
  'amb.avalanche': shot(-17, 1, (sr) => out(A.avalanche(241, sr)), { ch: 2, dur: 10 }),
  'amb.bell': shot(-21, 1, (sr) => mono(A.towerBell(146.83, sr)), { dur: 10 }),
  'amb.howl': shot(-26, 2, (sr, i) => mono(A.howl(seed(191, i), sr)), { dur: 8 }),
  'amb.reindeer': shot(-26, 2, (sr, i) => mono(A.reindeerCall(seed(201, i), sr))),
  'amb.robin': shot(-25, 3, (sr, i) => mono(A.robin(seed(211, i), sr))),
  // ---- the small folk at the windows, watching you
  'crowd.gasp': shot(-19, 3, (sr, i) => mono(A.crowdGasp(seed(61, i), sr)), { prio: 3, bus: 'world' }),
  'crowd.ooh': shot(-20, 3, (sr, i) => mono(A.crowdOoh(seed(71, i), sr)), { prio: 3, bus: 'world' }),
  'crowd.fear': shot(-20, 2, (sr, i) => mono(A.crowdFear(seed(81, i), sr)), { prio: 3, bus: 'world' }),
  'crowd.giggle': shot(-21, 2, (sr, i) => mono(A.crowdGiggle(seed(91, i), sr)), { prio: 3, bus: 'world' }),
  'crowd.shush': shot(-21, 2, (sr, i) => mono(A.crowdShush(seed(231, i), sr)), { prio: 3, bus: 'world' }),
  'crowd.hey': shot(-17, 2, (sr, i) => mono(A.elfHey(seed(251, i), sr)), { prio: 3, bus: 'world' }),
  'crowd.cheer': shot(-19, 1, (sr, i) => out(A.crowdCheer(seed(101, i), sr)), { ch: 2, bus: 'world' }),
};
