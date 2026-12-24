// The column takes him: his own hall is on your side. Starts ON the crash (bus column:trap), 0.2 s grid (a beat = 0.4 s).
// 0 the blow | 0.8 'fi-' Bb | 1.4 '-at' C | 2.0 'LUX!' D major, all the bells | rings out over his 3.6 s on the ground
const N = { D: 38 };
const ch = (t, d, v, S, A, T, B, syl) => [[t, S, d, v, { syl }], [t, A, d, v, { syl }], [t, T, d, v, { syl }], [t, B, d, v, { syl }]];
const V = [ch(2, 1.4, 0.9, 77, 70, 65, 46, 'fi'), ch(3.5, 1.4, 0.95, 79, 72, 64, 48, 'at'), ch(5, 5.6, 1, 81, 74, 66, 50, 'luks')];
const voice = (i) => V.map((c) => c[i]);
const chords = [[2, 1.35, [46, 58, 62, 65, 70]], [3.5, 1.35, [48, 60, 64, 67, 72]], [5, 5.2, [50, 57, 62, 66, 69, 74]]];
const all = (v, lo = 0, hi = 127, tr = 0) => chords.flatMap(([t, d, ns], k) => ns.filter((m) => m >= lo && m <= hi).map((m) => [t, m + tr, d, v * (0.9 + 0.05 * k)]));
export default {
  name: 'trap', bpm: 150, beatsPerBar: 3, bars: 4, loop: false, tail: 3, wet: 1.1, levels: { full: -15 }, chords: [[0, 'Dm'], [2, 'Bb'], [3.5, 'C'], [5, 'D']],
  stems: { full: [
    { inst: 'lowBrass', gain: 0.9, pan: 0.2, rev: 0.4, human: 0, notes: [[0, N.D, 0.6, 1, { stac: true }], [2, 46, 1.35, 0.85], [3.5, 48, 1.35, 0.9], [5, 50, 5, 0.95]] },
    { inst: 'trombone', gain: 0.6, pan: 0.3, rev: 0.4, human: 0, notes: [[0, 50, 1.3, 0.95, { fall: 0.5 }], [0, 57, 1.3, 0.9, { fall: 0.5 }], [0, 63, 1.3, 0.85, { fall: 0.5 }], ...all(0.8, 57, 66)] },
    { inst: 'stringFall', gain: 0.5, pan: -0.2, rev: 0.5, human: 0, notes: [[0, 86, 1.9, 0.9, { to: 50 }]] },
    { inst: 'basses', gain: 0.8, pan: 0.35, rev: 0.3, opts: { art: 'marc' }, notes: [[0, 26, 1.5, 1], [2, 34, 1.4, 0.8], [3.5, 36, 1.4, 0.85], [5, 26, 5.2, 0.95]] },
    { inst: 'violins', gain: 0.6, pan: -0.35, rev: 0.45, opts: { art: 'trem' }, notes: [[2, 77, 1.4, 0.7], [2, 82, 1.4, 0.7], [3.5, 79, 1.4, 0.78], [3.5, 84, 1.4, 0.78], [5, 81, 5.2, 0.9], [5, 86, 5.2, 0.9]] },
    { inst: 'choirS', gain: 0.85, pan: -0.35, rev: 0.6, notes: voice(0) }, { inst: 'choirA', gain: 0.8, pan: -0.12, rev: 0.6, notes: voice(1) },
    { inst: 'choirT', gain: 0.85, pan: 0.2, rev: 0.6, notes: voice(2) }, { inst: 'choirB', gain: 0.95, pan: 0.4, rev: 0.55, notes: voice(3) },
    { inst: 'trumpet', gain: 0.75, pan: 0.1, rev: 0.5, notes: [[2, 70, 1.35, 0.85], [2, 65, 1.35, 0.8], [3.5, 72, 1.35, 0.9], [3.5, 67, 1.35, 0.85], [5, 74, 4.8, 1], [5, 69, 4.8, 0.9], [5, 66, 4.8, 0.9]] },
    { inst: 'horn', gain: 0.8, pan: -0.3, rev: 0.5, notes: all(0.9, 58, 70) },
    { inst: 'organ', gain: 0.38, pan: 0, rev: 0.6, opts: { stops: 'plenum' }, notes: [...all(0.8), [5, 38, 5.2, 0.9]] },
    { inst: 'tubularBell', gain: 0.8, pan: -0.15, rev: 0.6, human: 0.003, notes: [[5, 74, 5, 0.95], [5.5, 69, 4, 0.7], [6, 78, 4, 0.75], [6.5, 81, 4, 0.7], [7.5, 74, 4, 0.8], [8, 69, 4, 0.6]] },
    { inst: 'glock', gain: 0.45, pan: 0.35, rev: 0.6, human: 0.003, notes: [74, 78, 81, 86, 90, 93, 98, 93, 90, 86].map((m, i) => [5 + i * 0.25, m, 1, 0.75 - i * 0.03]) },
    { inst: 'sleighBell', gain: 0.8, pan: -0.3, rev: 0.35, human: 0.004, notes: Array.from({ length: 16 }, (_, i) => [5 + i * 0.25, 84, 0.2, i % 2 ? 0.4 : 0.8 - i * 0.03]) },
    { inst: 'timpani', gain: 0.95, pan: 0.1, rev: 0.35, human: 0, opts: { hard: true }, notes: [[0, 38, 2, 1], [2, 46, 1, 0.8], [3.5, 48, 1, 0.85], [4.5, 45, 0.4, 0.8], [5, 38, 3.5, 0.9, { roll: true, from: 0.9 }]] },
    { inst: 'taiko', gain: 0.9, pan: 0, rev: 0.35, human: 0, notes: [[0, 38, 1, 1], [0.15, 43, 1, 0.8], [2, 43, 1, 0.7], [3.5, 43, 1, 0.8], [4.5, 45, 1, 0.7], [4.75, 45, 1, 0.8], [5, 38, 1, 1]] },
    { inst: 'bassDrum', gain: 0.8, pan: 0, rev: 0.4, human: 0, notes: [[0, 28, 2, 1], [5, 28, 2, 1]] },
    { inst: 'tamtam', gain: 0.5, pan: 0.2, rev: 0.5, human: 0, notes: [[0, 36, 6, 0.9]] }, { inst: 'crash', gain: 0.6, pan: -0.2, rev: 0.45, human: 0, notes: [[5, 60, 4, 1]] },
    { inst: 'cymbalSwell', gain: 0.5, pan: 0.15, rev: 0.4, human: 0, notes: [[2.5, 60, 2.5, 0.8]] },
  ] },
};
