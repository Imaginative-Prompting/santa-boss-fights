// He roars: one enormous blow on top of the first bar of the P2 loop. Always played at p2:roar, skipped scene or not. Beats = seconds.
export default {
  name: 'roar', bpm: 60, beatsPerBar: 1, bars: 3, loop: false, tail: 4, wet: 1.2, hall: { low: 5.5, mid: 4.2, high: 1.8 }, levels: { full: -17 }, chords: [[0, 'Dm']],
  stems: { full: [
    { inst: 'bassDrum', gain: 1.1, rev: 0.6, human: 0, notes: [[0, 30, 2, 1], [0.6, 30, 1.5, 0.6]] },
    { inst: 'taiko', gain: 1.0, rev: 0.5, human: 0, notes: [[0, 36, 1.5, 1], [0.6, 38, 1, 0.7], [0.8, 38, 1, 0.8], [1.0, 38, 1, 0.9]] },
    { inst: 'tamtam', gain: 0.7, pan: 0.1, rev: 0.4, human: 0, notes: [[0, 40, 3, 1]] },
    { inst: 'crash', gain: 0.5, pan: -0.2, rev: 0.4, human: 0, notes: [[0, 60, 2, 1]] },
    { inst: 'churchBell', gain: 0.8, pan: 0.15, rev: 0.7, human: 0, notes: [[0, 38, 3, 1], [0, 26, 3, 0.8]] },
    { inst: 'lowBrass', gain: 0.9, pan: 0.15, rev: 0.5, human: 0.003, notes: [[0, 38, 1.7, 1, { fall: 0.4 }], [0, 45, 1.7, 1, { fall: 0.4 }]] },
    { inst: 'horn', gain: 0.8, pan: -0.25, rev: 0.6, human: 0.003, notes: [[0, 62, 1.7, 1], [0, 57, 1.7, 1], [0, 53, 1.7, 1]] },
    { inst: 'choirMen', gain: 0.9, pan: -0.1, rev: 0.7, notes: [[0, 50, 2.2, 1, { syl: 'nox' }], [0, 57, 2.2, 1, { syl: 'nox' }]] },
    { inst: 'choirWomen', gain: 0.8, pan: 0.1, rev: 0.7, notes: [[0, 74, 2.2, 1, { syl: 'nox' }], [0, 77, 2.2, 1, { syl: 'nox' }], [0, 69, 2.2, 0.9, { syl: 'nox' }]] },
    { inst: 'anvil', gain: 0.5, pan: 0.3, rev: 0.5, human: 0, notes: [[0, 62, 1, 1]] },
  ] },
};
