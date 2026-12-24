// Phase change, second part: starts at p2:dark. The candles go out one by one; the theme runs away faster and faster and never reaches its last note. Holds up to 5 s.
export default {
  name: 'trans_dark', bpm: 60, beatsPerBar: 1, bars: 5, loop: false, tail: 0.8, wet: 1.2, hall: { low: 5.2, mid: 4.2, high: 1.6 }, levels: { full: -20 }, chords: [[0, 'Dm']],
  stems: { full: [
    { inst: 'organ', gain: 0.55, rev: 0.3, opts: { stops: 'pedal' }, notes: [[0, 26, 5, 0.45], [0.8, 38, 4.2, 0.4]] },
    { inst: 'celesta', gain: 0.45, pan: 0.4, rev: 0.8, human: 0, notes: [[0.05, 86, 0.3, 0.5], [0.32, 81, 0.3, 0.45], [0.56, 82, 0.3, 0.45], [0.77, 79, 0.3, 0.5], [0.95, 81, 0.3, 0.5], [1.11, 77, 0.3, 0.55], [1.25, 76, 0.3, 0.55], [1.37, 73, 0.3, 0.6]] },
    { inst: 'choirMen', gain: 0.8, pan: -0.1, rev: 0.6, notes: [[0.2, 38, 4.8, 0.15, { syl: 'm', vel2: 0.75, att: 0.5 }], [0.6, 45, 4.4, 0.15, { syl: 'm', vel2: 0.75, att: 0.4 }]] },
    { inst: 'timpani', gain: 0.6, pan: 0.1, rev: 0.4, notes: [[0.6, 38, 4.2, 0.6, { roll: true, from: 0.05 }]] },
    { inst: 'cellos', gain: 0.5, pan: 0.15, rev: 0.4, opts: { art: 'trem' }, notes: [[0.9, 38, 4, 0.15, { vel2: 0.6 }], [1.2, 39, 3.7, 0.1, { vel2: 0.55 }]] },
  ] },
};
