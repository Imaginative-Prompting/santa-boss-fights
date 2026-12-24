// The intro scene, 25 s, scored to the picture. Beats = seconds.
//  0.0 sky | 5.2 the knight comes out of the fog | 10.0 the list | 14.6 the pen stops: silence | 16.4 he speaks | 18.4 the grip | 19.1 he rises | 23.65 THE PLANT | 25.0 fight
// The nine notes of 'The Longest Night' are heard four times: a child, footsteps, a music box that breaks off, and then all of them while he gets up. The ninth note IS the plant.
const M = [62, 69, 70, 67, 69, 65, 64, 61, 62], q = 0.5055, R = 19.2, P = 23.75;      // rise: nine notes, one every q, the long fifth takes two
const at = [0, 1, 2, 3, 4, 6, 7, 8, 9].map((x) => R + x * q), dur = [1, 1, 1, 1, 2, 1, 1, 1].map((x) => x * q);
const text = ['sanc', 'te', 'ni', 'co', 'la', 'e', 've', 'nit'];
const line = (oct, v0, v1, o = {}) => M.slice(0, 8).map((m, i) => [at[i], m + oct, dur[i] * 0.98, v0 + (v1 - v0) * i / 7, typeof o === 'function' ? o(i) : o]);
const chordsAt = [[0, [38, 45, 50]], [3, [43, 50, 55]], [4, [45, 49, 52]], [6, [46, 50, 53]], [7, [45, 52, 55]], [9, null]];
const block = (oct, v0, v1, o = {}) => chordsAt.slice(0, -1).flatMap(([b, c], i) => c.map((m) => [R + b * q, m + oct, (chordsAt[i + 1][0] - b) * q * 0.98, v0 + (v1 - v0) * i / 4, o]));
const ost = []; for (let i = 0; i < 18; i++) { const b = i / 2, c = chordsAt.filter((x) => x[0] <= b && x[1]).pop()[1]; ost.push([R + b * q, c[[0, 1, 2, 1][i % 4]], q * 0.45, 0.25 + 0.65 * i / 17]); }
const steps = [[5.2, 38], [6.0, 45], [6.8, 46], [7.6, 43], [8.4, 45], [9.2, 41]];      // the theme as footsteps in the snow
const names = ['no', 'men', 'tu', 'um', 'scrip', 'tum', 'est', 'ni', 'he', 'mi', 'ra', 'sa', 'lo', 'an', 'na'];
const whispers = []; for (let i = 0; i < 26; i++) whispers.push([10.15 + i * 0.163 + ((i * 37) % 11) * 0.012, i % 2 ? 64 : 52, 0.3 + (i % 3) * 0.08, 0.25 + 0.3 * i / 26, { syl: names[(i * 7) % names.length], fx: true }]);
export default {
  name: 'intro', bpm: 60, beatsPerBar: 1, bars: 25, loop: false, tail: 5, wet: 1.2, hall: { low: 5.5, mid: 4.4, high: 1.9 }, levels: { full: -17.5 },
  gates: [[14.54, 15.8, 0.14]], chords: [[0, 'Dm'], [6.8, 'Bb'], [7.6, 'Gm'], [8.4, 'A7'], [10, 'Dm'], [R + 3 * q, 'Gm'], [R + 4 * q, 'A7'], [R + 6 * q, 'Bb'], [R + 7 * q, 'A7'], [P, 'Dm']],
  stems: { full: [
    // ---- the sky
    { inst: 'churchBell', gain: 0.5, pan: 0.2, rev: 1, notes: [[0.5, 38, 4, 0.3], [5.2, 38, 4, 0.35]] },
    { inst: 'basses', gain: 0.8, pan: -0.1, rev: 0.4, notes: [[0.2, 26, 5.6, 0.2, { vel2: 0.35, att: 1.6, rel: 0.8 }], [0.8, 33, 5.0, 0.15, { vel2: 0.3, att: 1.6, rel: 0.8 }]] },
    { inst: 'violins', gain: 0.45, pan: -0.3, rev: 0.8, opts: { art: 'harm' }, notes: [[0.6, 81, 5.0, 0.25, { att: 1.5, rel: 1 }], [1.6, 86, 4.2, 0.2, { att: 1.5, rel: 1 }]] },
    { inst: 'treble', gain: 0.75, pan: 0.05, rev: 0.9, notes: [[1.0, 74, 0.82, 0.45, { syl: 'u' }], [1.82, 81, 0.82, 0.55, { syl: 'u', from: 74 }], [2.64, 82, 0.82, 0.55, { syl: 'u', from: 81 }], [3.46, 79, 0.82, 0.5, { syl: 'u', from: 82 }], [4.28, 81, 1.9, 0.5, { syl: 'u', from: 79 }]] },
    // ---- the knight: footsteps, and how big the thing out there is
    { inst: 'bassesPizz', gain: 0.9, pan: -0.15, rev: 0.4, notes: steps.map(([b, m], i) => [b, m - 12 < 28 ? m : m - 12, 0.6, 0.45 + i * 0.05]) },
    { inst: 'harp', gain: 0.6, pan: 0.3, rev: 0.6, notes: steps.map(([b, m], i) => [b, m + 12, 1.4, 0.45 + i * 0.05]) },
    { inst: 'violas', gain: 0.6, pan: 0.2, rev: 0.5, opts: { art: 'trem' }, notes: [[5.4, 62, 1.4, 0.15, { vel2: 0.25, att: 0.6 }], [6.8, 62, 0.8, 0.25], [7.6, 62, 0.8, 0.3], [8.4, 61, 1.5, 0.35, { vel2: 0.6 }], [5.4, 65, 2.2, 0.12, { vel2: 0.25, att: 0.6 }], [7.6, 67, 0.8, 0.3], [8.4, 67, 1.5, 0.35, { vel2: 0.6 }]] },
    { inst: 'choirMen', gain: 0.8, pan: -0.1, rev: 0.7, notes: [[6.8, 46, 0.8, 0.2, { syl: 'm', att: 0.3 }], [7.6, 43, 0.8, 0.3, { syl: 'm', from: 46 }], [8.4, 45, 1.5, 0.35, { syl: 'o', vel2: 0.8 }], [8.4, 52, 1.5, 0.3, { syl: 'o', vel2: 0.75 }]] },
    { inst: 'choirWomen', gain: 0.6, pan: 0.15, rev: 0.8, notes: [[8.4, 69, 1.5, 0.15, { syl: 'o', vel2: 0.65, att: 0.4 }], [8.4, 73, 1.5, 0.12, { syl: 'o', vel2: 0.6, att: 0.4 }]] },
    // ---- the list: whispered names, a music box that never gets to the end of the tune
    { inst: 'violins', gain: 0.4, pan: 0.3, rev: 0.7, opts: { art: 'harm' }, notes: [[10.0, 81, 4.6, 0.25, { att: 0.5 }], [12.6, 82, 2.0, 0.12, { vel2: 0.5, att: 0.7 }]] },
    { inst: 'whisper', gain: 0.55, pan: 0, rev: 0.5, notes: whispers },
    { inst: 'musicBox', gain: 0.7, pan: 0.25, rev: 0.5, human: 0.012, notes: [[10.5, 74, 1, 0.5], [11.05, 81, 1, 0.5], [11.6, 82, 1, 0.55], [12.15, 79, 1, 0.5], [12.7, 81, 1.2, 0.5], [13.8, 77, 1, 0.45], [14.35, 76, 0.5, 0.4]] },
    { inst: 'cellos', gain: 0.5, pan: 0.1, rev: 0.5, opts: { art: 'pont' }, notes: [[12.6, 38, 1.9, 0.12, { vel2: 0.6, att: 0.5 }]] },
    // ---- 14.6 silence. 15.8 he has noticed you. 16.4 he speaks: almost nothing under the voice
    { inst: 'choirB', gain: 0.6, pan: 0, rev: 0.6, notes: [[15.9, 38, 2.5, 0.15, { syl: 'm', vel2: 0.35, att: 0.7 }]] },
    { inst: 'timpani', gain: 0.7, pan: 0.1, rev: 0.5, notes: [[16.0, 38, 0.8, 0.22], [16.3, 38, 0.8, 0.16], [17.2, 38, 0.8, 0.25], [17.5, 38, 0.8, 0.18], [18.5, 38, 0.6, 0.7], [21.2, 45, P - 21.25, 0.95, { roll: true, from: 0.05 }]] },
    // ---- 18.4 the fist closes
    { inst: 'tuba', gain: 0.8, pan: 0.1, rev: 0.4, notes: [[18.5, 26 + 12, 0.68, 0.8, { cresc: 0.9 }]] },
    { inst: 'cellos', gain: 0.8, pan: 0.15, rev: 0.4, notes: [[18.5, 38, 0.68, 0.3, { vel2: 1, art: 'trem' }], [18.5, 39, 0.68, 0.2, { vel2: 0.9, art: 'trem' }]] },
    { inst: 'chain', gain: 0.35, pan: -0.2, rev: 0.4, notes: [[18.55, 60, 0.5, 0.6, { fx: true }]] },
    // ---- 19.1 he gets up: the whole theme
    { inst: 'choirMen', gain: 1.0, pan: -0.15, rev: 0.7, notes: line(-12, 0.4, 0.95, (i) => ({ syl: text[i] })) },
    { inst: 'choirWomen', gain: 0.8, pan: 0.15, rev: 0.7, notes: line(0, 0.25, 0.95, (i) => ({ syl: text[i] })).concat(line(12, 0.3, 1, (i) => ({ syl: text[i] })).slice(4)) },
    { inst: 'horn', gain: 0.75, pan: -0.35, rev: 0.6, notes: line(0, 0.45, 1) },
    { inst: 'trombone', gain: 0.65, pan: 0.3, rev: 0.5, notes: block(0, 0.35, 0.9) },
    { inst: 'violas', gain: 0.5, pan: 0.2, rev: 0.4, opts: { art: 'trem' }, notes: block(12, 0.3, 0.9) },
    { inst: 'violins', gain: 0.65, pan: -0.25, rev: 0.5, opts: { art: 'trem' }, notes: line(12, 0.2, 1) },
    { inst: 'cellosSpic', gain: 0.8, pan: 0.15, rev: 0.3, notes: ost },
    { inst: 'bassesSpic', gain: 0.7, pan: -0.05, rev: 0.3, notes: ost.map(([b, m, d, v]) => [b, m > 40 ? m - 12 : m, d, v]) },
    { inst: 'taiko', gain: 0.7, pan: 0, rev: 0.4, human: 0.002, notes: [0, 3, 4, 6, 7, 7.5, 8, 8.33, 8.67].map((b, i) => [R + b * q, 38, 0.6, 0.35 + i * 0.07]) },
    { inst: 'cymbalSwell', gain: 0.5, pan: -0.2, rev: 0.4, notes: [[P - 2.2, 60, 2.2, 0.9, { fx: true }]] },
    { inst: 'organ', gain: 0.5, pan: 0, rev: 0.4, opts: { stops: 'pedal' }, notes: [[R, 26, 4 * q, 0.5], [R + 4 * q, 33, 2 * q, 0.6], [R + 6 * q, 34, q, 0.7], [R + 7 * q, 33, 2 * q, 0.8]] },
    // ---- 23.65 the plant
    { inst: 'bassDrum', gain: 1.2, rev: 0.6, human: 0, notes: [[P, 30, 2, 1]] },
    { inst: 'taiko', gain: 1.1, rev: 0.5, human: 0, notes: [[P, 34, 1.5, 1]] },
    { inst: 'tamtam', gain: 0.7, pan: 0.1, rev: 0.5, human: 0, notes: [[P, 40, 4, 1]] },
    { inst: 'crash', gain: 0.5, pan: -0.2, rev: 0.5, human: 0, notes: [[P, 60, 3, 0.9, { fx: true }]] },
    { inst: 'churchBell', gain: 0.9, pan: 0.15, rev: 0.8, human: 0, notes: [[P, 38, 5, 1]] },
    { inst: 'tubularBell', gain: 0.6, pan: -0.2, rev: 0.7, human: 0, notes: [[P, 62, 4, 0.9], [P, 50, 4, 0.8]] },
    { inst: 'organ', gain: 0.75, rev: 0.7, human: 0.002, notes: [26, 38, 45, 50, 53, 57, 62].map((m) => [P, m, 1.9, 0.9]) },
    { inst: 'lowBrass', gain: 0.8, pan: 0.2, rev: 0.6, human: 0.003, notes: [[P, 38, 1.7, 1]] },
    { inst: 'horn', gain: 0.7, pan: -0.3, rev: 0.6, human: 0.003, notes: [[P, 62, 1.8, 1], [P, 57, 1.8, 0.95], [P, 53, 1.8, 0.9]] },
    { inst: 'trumpet', gain: 0.45, pan: 0.25, rev: 0.6, human: 0.003, notes: [[P, 74, 1.6, 0.95], [P, 69, 1.6, 0.9]] },
    { inst: 'choirMen', gain: 0.95, pan: -0.15, rev: 0.8, notes: [[P, 50, 2.3, 1, { syl: 'nox' }], [P, 57, 2.3, 0.95, { syl: 'nox' }]] },
    { inst: 'choirWomen', gain: 0.85, pan: 0.15, rev: 0.8, notes: [[P, 74, 2.3, 1, { syl: 'nox' }], [P, 69, 2.3, 0.95, { syl: 'nox' }], [P, 77, 2.3, 0.9, { syl: 'nox' }]] },
    { inst: 'violins', gain: 0.6, pan: -0.3, rev: 0.5, notes: [[P, 86, 2.2, 1, { art: 'trem' }], [P, 74, 2.2, 1, { art: 'trem' }]] },
    { inst: 'basses', gain: 0.8, pan: 0, rev: 0.4, notes: [[P, 26, 2.2, 1, { art: 'marc' }], [P, 38, 2.2, 0.9, { art: 'marc' }]] },
  ] },
};
