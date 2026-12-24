// All four bells rung: for a moment he believes the night is over and goes down on one knee. His own theme in D major, 'lux orietur' (light shall rise), sung as if it were true.
// Starts on bell:morning. 0-2.4 s the tune, 2.4 s the light, then it fades: it was only a bell.
const TUNE = [[0, 74, 1, 'luks'], [1, 81, 0.5, 'o'], [1.5, 83, 1, 'ri'], [2.5, 79, 0.5, 'e'], [3, 81, 3, 'tur'], [6, 78, 5, 'luks']];
const H = [[0, 1.5, [50, 57, 62, 66, 69]], [1.5, 1.5, [43, 55, 59, 62, 67]], [3, 3, [45, 57, 61, 64, 69]], [6, 5, [38, 50, 57, 62, 66, 69, 74]]];
const lay = (lo, hi, v) => H.flatMap(([t, d, ns]) => ns.filter((m) => m >= lo && m <= hi).map((m) => [t, m, d * 0.99, v * (t >= 6 ? 1.15 : 1)]));
export default {
  name: 'morning', bpm: 150, beatsPerBar: 3, bars: 4, loop: false, tail: 3.5, wet: 1.25, hall: { low: 5, mid: 4.2, high: 2.2 }, levels: { full: -17 }, chords: [[0, 'D'], [1.5, 'G'], [3, 'A'], [6, 'D']],
  stems: { full: [
    { inst: 'choirS', gain: 0.85, pan: -0.3, rev: 0.7, notes: TUNE.map(([t, m, d, syl]) => [t, m, d * 0.98, 0.7, { syl }]) },
    { inst: 'choirA', gain: 0.8, pan: -0.1, rev: 0.7, notes: [[0, 69, 1.5, 0.6, { syl: 'luks' }], [1.5, 71, 1.5, 0.6, { syl: 'ri' }], [3, 73, 3, 0.62, { syl: 'tur' }], [6, 74, 5, 0.7, { syl: 'luks' }]] },
    { inst: 'choirT', gain: 0.85, pan: 0.2, rev: 0.7, notes: [[0, 66, 1.5, 0.6, { syl: 'luks' }], [1.5, 67, 1.5, 0.6, { syl: 'ri' }], [3, 64, 3, 0.62, { syl: 'tur' }], [6, 66, 5, 0.7, { syl: 'luks' }]] },
    { inst: 'choirB', gain: 0.9, pan: 0.35, rev: 0.6, notes: [[0, 50, 1.5, 0.6, { syl: 'luks' }], [1.5, 43, 1.5, 0.6, { syl: 'ri' }], [3, 45, 3, 0.64, { syl: 'tur' }], [6, 50, 5, 0.72, { syl: 'luks' }]] },
    { inst: 'treble', gain: 0.6, pan: 0, rev: 0.9, human: 0, notes: [[0, 74, 11, 0.7, { line: TUNE.map(([t, m, d]) => [t * 0.4, m, d * 0.4, 'ah', 1]) }]] },
    { inst: 'violins', gain: 0.55, pan: -0.35, rev: 0.55, opts: { art: 'sus' }, notes: TUNE.map(([t, m, d]) => [t, m + (t >= 6 ? 12 : 0), d, 0.6]) },
    { inst: 'violas', gain: 0.5, pan: 0.05, rev: 0.55, opts: { art: 'sus', att: 0.12 }, notes: lay(57, 67, 0.45) },
    { inst: 'cellos', gain: 0.6, pan: 0.25, rev: 0.45, opts: { art: 'sus', att: 0.1 }, notes: lay(43, 57, 0.5) },
    { inst: 'basses', gain: 0.6, pan: 0.35, rev: 0.4, opts: { art: 'sus', att: 0.08 }, notes: [[0, 38, 1.5, 0.5], [1.5, 31, 1.5, 0.5], [3, 33, 3, 0.55], [6, 26, 5, 0.6]] },
    { inst: 'horn', gain: 0.6, pan: -0.3, rev: 0.6, notes: [[0, 62, 1.5, 0.5], [1.5, 62, 1.5, 0.5], [3, 61, 3, 0.55], [6, 62, 5, 0.6], [6, 66, 5, 0.6]] },
    { inst: 'organ', gain: 0.3, pan: 0, rev: 0.7, opts: { stops: 'flutes' }, notes: lay(38, 74, 0.6) },
    { inst: 'harp', gain: 0.7, pan: 0.35, rev: 0.6, human: 0.004, notes: [[0, 50], [0.25, 57], [0.5, 62], [0.75, 66], [1, 69], [1.5, 55], [1.75, 62], [2, 67], [2.25, 71], [3, 57], [3.25, 61], [3.5, 64], [3.75, 69], [4, 73], [4.25, 76], [4.5, 81], [4.75, 85], ...[62, 66, 69, 74, 78, 81, 86, 90].map((m, i) => [6 + i * 0.125, m])].map(([t, m]) => [t, m, 2, 0.5]) },
    { inst: 'tubularBell', gain: 0.75, pan: -0.15, rev: 0.7, human: 0.003, notes: [[0, 62, 4, 0.8], [1.5, 67, 4, 0.6], [3, 69, 4, 0.7], [6, 74, 5, 0.85], [6.75, 69, 5, 0.6], [7.5, 78, 5, 0.65], [8.25, 74, 5, 0.6]] },
    { inst: 'churchBell', gain: 0.5, pan: 0.4, rev: 0.8, human: 0, notes: [[0, 50, 8, 0.7], [6, 50, 8, 0.75]] },
    { inst: 'celesta', gain: 0.45, pan: 0.2, rev: 0.6, human: 0.004, notes: [86, 90, 93, 98, 102, 98, 93, 90].map((m, i) => [6 + i * 0.5, m, 1.5, 0.55 - i * 0.04]) },
    { inst: 'cymbalSwell', gain: 0.35, pan: 0.1, rev: 0.5, human: 0, notes: [[3.5, 60, 2.5, 0.6]] },
    { inst: 'timpani', gain: 0.6, pan: 0.1, rev: 0.4, human: 0, notes: [[4.5, 45, 1.5, 0.6, { roll: true }], [6, 38, 2, 0.7]] },
  ] },
};
