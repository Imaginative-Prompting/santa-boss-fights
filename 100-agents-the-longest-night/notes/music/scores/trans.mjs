// Phase change, full scene, first part: starts at p2:start, is cut dead by p2:eat whenever that comes. Beats = seconds.
// 2.4 the coal comes out of the sack: one far bell, and the basses bow a low D that lasts as long as he needs to speak.
export default {
  name: 'trans', bpm: 60, beatsPerBar: 1, bars: 13, loop: false, tail: 1, wet: 1.25, hall: { low: 5.2, mid: 4.2, high: 1.6 }, levels: { full: -23 }, chords: [[0, 'Dm']],
  stems: { full: [
    { inst: 'churchBell', gain: 0.6, pan: 0.15, rev: 0.9, notes: [[2.4, 38, 2.2, 0.4]] },
    { inst: 'basses', gain: 0.9, pan: -0.15, rev: 0.4, notes: [[2.4, 26, 5.4, 0.3, { vel2: 0.42, att: 0.5, rel: 0.7 }], [7.2, 26, 5.6, 0.32, { vel2: 0.45, att: 0.7, rel: 0.5 }]] },
    { inst: 'cellos', gain: 0.45, pan: 0.1, rev: 0.5, notes: [[2.7, 38, 5.2, 0.16, { vel2: 0.3, art: 'pont', att: 0.8, rel: 0.6 }], [5.0, 39, 3.6, 0.08, { vel2: 0.26, art: 'pont', att: 1.2, rel: 0.6 }], [7.4, 38, 5.2, 0.2, { vel2: 0.34, art: 'pont', att: 0.8 }]] },
  ] },
};
