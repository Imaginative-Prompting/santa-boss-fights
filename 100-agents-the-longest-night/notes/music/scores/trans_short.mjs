// Phase change on a retry: 1.9 s until he roars. Beats = seconds.
export default {
  name: 'trans_short', bpm: 60, beatsPerBar: 1, bars: 2, loop: false, tail: 0.5, wet: 1.1, levels: { full: -16 }, gates: [[1.8, 3, 0.06]], chords: [[0, 'Dm']],
  stems: { full: [
    { inst: 'bassDrum', gain: 0.8, rev: 0.6, notes: [[0, 36, 1, 0.8]] },
    { inst: 'churchBell', gain: 0.4, pan: 0.15, rev: 0.8, notes: [[0, 38, 1.6, 0.4]] },
    { inst: 'organ', gain: 0.5, rev: 0.3, opts: { stops: 'pedal' }, notes: [[0.5, 26, 1.3, 0.5]] },
    { inst: 'choirMen', gain: 0.8, pan: -0.1, rev: 0.6, notes: [[0.7, 38, 1.1, 0.15, { syl: 'm', vel2: 0.9, att: 0.3 }], [0.9, 45, 0.9, 0.15, { syl: 'm', vel2: 0.9, att: 0.3 }]] },
    { inst: 'choirWomen', gain: 0.9, pan: 0.1, rev: 0.7, notes: [[0.9, 69, 0.9, 0.12, { syl: 'a', vel2: 1, att: 0.25 }], [1.0, 70, 0.8, 0.12, { syl: 'a', vel2: 1, att: 0.25 }], [1.1, 75, 0.7, 0.12, { syl: 'a', vel2: 1, att: 0.2 }]] },
    { inst: 'stringRiser', gain: 0.8, rev: 0.5, notes: [[0.8, 50, 1.0, 0.9, { to: 86, fx: true }]] },
    { inst: 'timpani', gain: 0.8, pan: 0.1, rev: 0.4, notes: [[0.6, 38, 1.2, 1, { roll: true, from: 0.03 }]] },
    { inst: 'cymbalSwell', gain: 0.6, pan: 0.2, rev: 0.4, notes: [[0.6, 60, 1.2, 0.9]] },
    { inst: 'revSwell', gain: 0.6, rev: 0.3, notes: [[0.8, 50, 1.0, 0.9, { fx: true }]] },
    { inst: 'horn', gain: 0.6, pan: -0.3, rev: 0.5, notes: [[1.0, 50, 0.8, 0.9, { cresc: 0.95 }], [1.0, 51, 0.8, 0.8, { cresc: 0.95 }]] },
  ] },
};
