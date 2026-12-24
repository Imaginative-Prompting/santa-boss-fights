// He drinks your cocoa. The only warm music in the whole fight: the Longest Night in D major, for one music box, a harp and a far-off child.
// Beats = seconds. 0 he plants the staff and kneels | 5.35 the sip | 7.8 he sets the cup down | then the fight comes back.
const T = [[0.7, 62], [1.4, 69], [2.1, 71], [2.8, 67], [3.5, 69], [5.35, 66], [6.15, 64], [6.95, 61], [7.8, 62]];      // B natural and F sharp: for once he is just an old man with a warm cup
const pads = [[1.2, 0.9 + 1.3, [50, 57, 66]], [3.5, 1.8, [45, 57, 64]], [5.35, 0.8, [50, 57, 66]], [6.15, 1.6, [45, 55, 61]], [7.8, 2.4, [50, 57, 66]]];
export default {
  name: 'cup', bpm: 60, beatsPerBar: 1, bars: 10, loop: false, tail: 3, wet: 1.15, hall: { low: 4.8, mid: 4.2, high: 2.2 }, levels: { full: -23 }, chords: [[0, 'D'], [2.1, 'G'], [3.5, 'A7'], [5.35, 'D'], [6.15, 'A7'], [7.8, 'D']],
  stems: { full: [
    { inst: 'musicBox', gain: 0.9, pan: 0.12, rev: 0.45, human: 0.015, notes: T.map(([b, m], i) => [b, m + 12, 1.6, i === 4 || i === 8 ? 0.42 : 0.55]).concat([[3.5, 69, 1.4, 0.25], [7.8, 66, 1.6, 0.3], [8.35, 81, 1.2, 0.22], [8.9, 86, 1.4, 0.2]]) },
    { inst: 'harp', gain: 0.55, pan: 0.35, rev: 0.5, human: 0.012, notes: [[0.7, 50, 2.6, 0.4], [2.1, 43, 1.6, 0.35], [2.8, 55, 1.2, 0.3], [3.5, 45, 2, 0.4], [4.1, 52, 1.2, 0.25], [4.6, 57, 1.2, 0.25], [5.35, 38, 2.4, 0.5], [5.5, 50, 2, 0.35], [5.65, 57, 2, 0.35], [5.8, 62, 2, 0.35], [5.95, 66, 2, 0.35], [6.95, 45, 1.2, 0.35], [7.8, 38, 3, 0.45], [7.95, 50, 3, 0.3], [8.1, 57, 3, 0.3], [8.25, 66, 3, 0.28]] },
    { inst: 'treble', gain: 0.5, pan: -0.1, rev: 1, notes: [[5.35, 66 + 12, 0.8, 0.4, { vowel: 'oo' }], [6.15, 64 + 12, 0.8, 0.38, { vowel: 'oo' }], [6.95, 61 + 12, 0.85, 0.38, { vowel: 'oo' }], [7.8, 62 + 12, 1.9, 0.36, { vowel: 'oo' }]] },
    { inst: 'cellos', gain: 0.6, pan: 0.2, rev: 0.5, notes: pads.map(([b, d, c]) => [b, c[0], d, 0.2, { att: 0.5, rel: 0.6 }]) },
    { inst: 'violas', gain: 0.5, pan: 0.05, rev: 0.6, notes: pads.map(([b, d, c]) => [b, c[1], d, 0.18, { att: 0.6, rel: 0.6 }]) },
    { inst: 'violins', gain: 0.4, pan: -0.3, rev: 0.7, notes: pads.map(([b, d, c]) => [b, c[2], d, 0.16, { att: 0.6, rel: 0.7, art: 'flaut' }]) },
    { inst: 'choirWomen', gain: 0.4, pan: -0.15, rev: 0.9, notes: [[5.35, 69, 0.8, 0.15, { syl: 'u', att: 0.4 }], [6.15, 67, 1.6, 0.15, { syl: 'u', att: 0.3 }], [7.8, 66, 2, 0.15, { syl: 'u', att: 0.4 }]] },
    { inst: 'churchBell', gain: 0.25, pan: -0.4, rev: 1, notes: [[7.8, 50, 3, 0.25]] },
  ] },
};
