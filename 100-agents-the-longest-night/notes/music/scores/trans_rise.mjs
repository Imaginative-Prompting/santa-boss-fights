// Phase change, third part: starts at p2:ignite, 1.3 s before he roars. One second of everything rushing upwards, a hard stop, 0.3 s of air.
export default {
  name: 'trans_rise', bpm: 60, beatsPerBar: 1, bars: 2, loop: false, tail: 0.2, wet: 1.1, levels: { full: -15 }, gates: [[1.0, 3, 0.07]], chords: [[0, 'Dm']],
  stems: { full: [
    { inst: 'choirWomen', gain: 0.9, pan: 0.1, rev: 0.7, notes: [[0, 69, 1.1, 0.2, { syl: 'a', vel2: 1, att: 0.15 }], [0.1, 70, 1.0, 0.18, { syl: 'a', vel2: 1, att: 0.2 }], [0.2, 73, 0.9, 0.18, { syl: 'a', vel2: 1, att: 0.2 }], [0.3, 75, 0.8, 0.18, { syl: 'a', vel2: 1, att: 0.2 }]] },
    { inst: 'choirMen', gain: 0.8, pan: -0.1, rev: 0.6, notes: [[0, 50, 1.1, 0.3, { syl: 'a', vel2: 1, att: 0.15 }], [0, 57, 1.1, 0.3, { syl: 'a', vel2: 1, att: 0.15 }]] },
    { inst: 'stringRiser', gain: 0.9, rev: 0.5, notes: [[0, 50, 1.05, 0.95, { to: 86, fx: true }]] },
    { inst: 'violins', gain: 0.6, pan: -0.3, rev: 0.5, opts: { art: 'trem' }, notes: [[0, 74, 1.1, 0.25, { vel2: 1 }], [0.15, 75, 1.0, 0.25, { vel2: 1 }]] },
    { inst: 'timpani', gain: 0.9, pan: 0.1, rev: 0.4, notes: [[0, 38, 1.05, 1, { roll: true, from: 0.2 }]] },
    { inst: 'taiko', gain: 0.8, pan: -0.1, rev: 0.4, notes: [[0, 38, 1.05, 1, { roll: true, from: 0.15 }]] },
    { inst: 'cymbalSwell', gain: 0.6, pan: 0.2, rev: 0.4, notes: [[0, 60, 1.0, 0.95]] },
    { inst: 'revSwell', gain: 0.6, rev: 0.3, notes: [[0, 50, 1.0, 0.95, { fx: true }]] },
    { inst: 'horn', gain: 0.7, pan: -0.3, rev: 0.5, notes: [[0, 50, 1.0, 0.95, { cresc: 0.8 }], [0, 51, 1.0, 0.85, { cresc: 0.8 }]] },
    { inst: 'organ', gain: 0.5, rev: 0.4, opts: { stops: 'pedal' }, notes: [[0, 26, 1.0, 0.7]] },
  ] },
};
