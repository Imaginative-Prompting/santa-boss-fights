// THE TWELVE DAYS: replaces the phase 2 piece while he counts to twelve. The orchestra plays exactly his hits, so the
// pattern can be learned by ear: a stab = a blow, and in the pauses the clock ticks and the strings hold their breath.
// Hits (eighths after ONE, same list as TWELVE in src/anim/clips/boss_p2combos.js): 0 3 6 | 12 13 | 16 22 | 25 26 | 32 33 | 40
// 150 bpm, 6 bars + tail. ONE = beat 0. Then the conductor goes back to p2, bar 36 (tutti).
const HIT = [0, 3, 6, 12, 13, 16, 22, 25, 26, 32, 33, 40], q = 0.5;
// top note climbs D minor step by step; chord under each stroke [bass, inner notes...]
const TOP = [62, 64, 65, 67, 69, 70, 72, 73, 74, 76, 77, 81];
const CH = [[38, 50, 57], [37, 49, 57], [41, 53, 57], [43, 55, 58], [45, 53, 57], [46, 58, 62], [48, 55, 64], [45, 61, 64], [38, 62, 65], [40, 64, 67], [41, 65, 69], [38, 62, 69]];
const LAT = ['u', 'du', 'tres', 'kwat', 'kwin', 'seks', 'sep', 'ok', 'no', 'de', 'un', 'dah'];
const T = {}, add = (id, ...n) => (T[id] ||= []).push(...n);
HIT.forEach((e, i) => {
  const b = e * q, last = i === 11, big = last || i === 5, v = last ? 1 : 0.72 + i * 0.024, d = last ? 5 : big ? 0.9 : 0.34, top = TOP[i], [bass, ...inn] = CH[i];
  const o = last ? {} : { stac: true };
  add('trumpets', [b, top, d, v, o], [b, top - (last ? 12 : 5), d, v * 0.85, o]);
  if (last) add('trumpets', [b, 74, d, 1, o]);
  add('horns', ...inn.map((m) => [b, m + (m < 55 ? 12 : 0), d, v, o]));
  add('trombones', [b, bass + 12, d, v, o], [b, bass, d, v, o]);
  add('tuba', [b, bass - (bass > 40 ? 12 : 0), d, v, o]);
  const sy = { syl: LAT[i], cons: 0.7, att: 0.015, rel: last ? 0.8 : 0.1, tight: 0.8 };
  add('S', [b, top < 62 ? 62 : top, last ? 5 : big ? 0.9 : 0.42, v, sy]); add('A', [b, Math.max(55, top - 5 > 74 ? top - 12 : top - 5), last ? 5 : 0.42, v * 0.9, sy]);
  add('Tn', [b, inn[0] < 50 ? inn[0] + 12 : inn[0] > 68 ? inn[0] - 12 : inn[0], last ? 5 : 0.42, v, sy]); add('B', [b, bass, last ? 5 : 0.42, v, sy]);
  if (last) { add('S', [b, 74, 5, 1, sy]); add('A', [b, 65, 5, 0.95, sy]); }
  add('strings', [b, bass + 12, 0.4, v], [b, bass + 19, 0.4, v * 0.9]); add('basses', [b, bass - (bass > 43 ? 12 : 0), last ? 3 : 0.5, v]);
  add('violins', [b, top + 12, 0.3, v], [b, top, 0.3, v]);
  add('taiko', [b, 36, 2, Math.min(1, v + 0.1)], [b + 0.012, 43, 2, v]); add('bassDrum', [b, 24, 2, big ? 1 : 0.75]);
  add('timp', [b, ((bass - 38 + 120) % 12) + 38, 1.5, v]); add('anvil', [b, 76 + (i % 2) * 3, 1, 0.45 + i * 0.03]);
  add('tower', [b, 50, 4, last ? 1 : 0.5 + i * 0.02]); add('tubular', [b, top, 3, 0.6 + i * 0.03]);          // midnight: twelve strokes
  if (big) add('crash', [b, 60, 3, last ? 1 : 0.6]);
});
// between the blows: the clock, a hot wire of tremolo, a drum roll that leans into the next stroke
for (let e = 0; e < 40; e++) { const hit = HIT.includes(e); if (!hit) add('sleigh', [e * q, 84, 0.3, e % 2 ? 0.34 : 0.5]); if (!hit && e % 2 === 0) add('rim', [e * q, 52, 0.2, 0.3 + e * 0.006]); }
for (const [a, b, m] of [[6.6, 12, 74], [16.8, 22, 75], [26.6, 32, 77]]) { add('trem', [a * q, m, (b - a) * q - 0.05, 0.28, { vel2: 0.75 }], [a * q, m + 3, (b - a) * q - 0.05, 0.26, { vel2: 0.7 }]); add('roll', [a * q, 45, (b - a) * q - 0.06, 0.62]); }
add('riser', [33.8 * q, 57, 5.9 * q, 1, { to: 93 }]); add('roll', [34 * q, 45, 5.7 * q, 1]); add('snare', [35 * q, 60, 4.7 * q, 0.9]); add('swell', [32 * q + 0.8, 60, 8 * q - 0.8, 1, { kind: 'swell' }]);
add('drone', [0, 26, 20, 0.7], [0, 38, 20, 0.5]);
add('tamtam', [20, 36, 7, 1]); add('fall', [20.1, 93, 2.6, 0.7, { to: 60 }]);
const t = (inst, id, gain, pan, rev, opts = {}, human) => ({ inst, id, gain, pan, rev, opts, ...(human === undefined ? {} : { human }), notes: T[id] || [] });
export default {
  name: 'twelve', title: 'The Twelve Days', bpm: 150, beatsPerBar: 4, bars: 6, loop: false, tail: 3.2, levels: { full: -14 },
  meta: { hits: HIT, back: 36, for: 'p2_twelve' },
  chords: [[0, 'Dm'], [6, 'Gm'], [8, 'Bb'], [11, 'C'], [12.5, 'A7'], [13, 'Dm'], [16, 'Edim'], [16.5, 'F'], [20, 'Dm']],
  eq: { full: [['peak', 300, 1, -2], ['hs', 5000, 0.7, 2.5]] },
  stems: { full: [
    t('trumpet', 'trumpets', 0.62, 0.12, 0.36, {}, 0.003), t('horn', 'horns', 0.7, -0.25, 0.4, {}, 0.003), t('trombone', 'trombones', 0.72, 0.3, 0.32, {}, 0.003), t('tuba', 'tuba', 0.55, 0.15, 0.3, {}, 0.003),
    t('choirS', 'S', 0.8, -0.35, 0.5), t('choirA', 'A', 0.9, 0.3, 0.5), t('choirT', 'Tn', 1.1, -0.15, 0.45), t('choirB', 'B', 1.2, 0.2, 0.42),
    t('cellos', 'strings', 1.1, 0.25, 0.25, { art: 'marc' }, 0.003), t('basses', 'basses', 1.0, 0.35, 0.22, { art: 'marc' }, 0.003), t('violins', 'violins', 0.8, -0.45, 0.3, { art: 'marc' }, 0.003),
    t('violins', 'trem', 0.5, -0.4, 0.4, { art: 'trem' }), t('basses', 'drone', 1.2, 0.2, 0.3, { art: 'sus' }),
    t('taiko', 'taiko', 0.95, 0, 0.3, {}, 0), t('bassDrum', 'bassDrum', 0.9, 0, 0.3, {}, 0), t('timpani', 'timp', 0.6, -0.1, 0.35, {}, 0), t('timpani', 'roll', 0.9, -0.1, 0.35, { roll: true, from: 0.12 }, 0), t('snare', 'snare', 0.9, -0.15, 0.3, { roll: true, from: 0.1 }, 0),
    t('anvil', 'anvil', 0.8, 0.45, 0.4, {}, 0), t('sleighBell', 'sleigh', 1.0, -0.3, 0.2), t('taikoRim', 'rim', 0.5, 0.3, 0.25),
    t('churchBell', 'tower', 0.9, 0, 0.5, {}, 0), t('tubularBell', 'tubular', 0.75, 0.35, 0.45, {}, 0),
    t('cymbal', 'crash', 1.4, 0.2, 0.35, { kind: 'crash' }, 0), t('cymbal', 'swell', 1.2, -0.2, 0.35, { kind: 'swell' }, 0), t('tamtam', 'tamtam', 1, 0, 0.45, {}, 0),
    t('stringRiser', 'riser', 0.7, -0.2, 0.4), t('stringFall', 'fall', 0.5, -0.2, 0.5),
  ] },
};
