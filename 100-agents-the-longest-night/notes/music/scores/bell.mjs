// You struck a low bell and the great one answered: he stops, turns, listens (1-2 s). One held breath in open fifths, a far voice begins his theme and does not finish it.
// Starts on bell:struck; everything that matters happens in the first 2 s, the rest is tail and lies well under the returning battle.
export default {
  name: 'bell', bpm: 150, beatsPerBar: 3, bars: 4, loop: false, tail: 3, wet: 1.3, hall: { low: 5, mid: 4.4, high: 2.2 }, levels: { full: -22 }, chords: [[0, 'Dm']],
  stems: { full: [
    { inst: 'glassHarp', gain: 0.7, pan: 0.2, rev: 0.6, human: 0, opts: { attack: 0.12, release: 2.4 }, notes: [[0, 74, 6, 0.6], [0, 81, 6, 0.5], [0, 86, 6, 0.4]] },
    { inst: 'violins', gain: 0.5, pan: -0.35, rev: 0.7, opts: { art: 'harm', att: 0.1, rel: 1.2 }, notes: [[0, 81, 6.5, 0.4], [0, 86, 6.5, 0.4]] },
    { inst: 'choirWomen', gain: 0.5, pan: -0.1, rev: 0.9, notes: [[0, 69, 6, 0.22, { syl: 'u', att: 0.25, rel: 0.8 }], [0, 74, 6, 0.22, { syl: 'u', att: 0.25, rel: 0.8 }]] },
    { inst: 'treble', gain: 0.75, pan: 0.05, rev: 1, human: 0, notes: [[0.5, 74, 5.5, 0.6, { line: [[0, 74, 0.4, 'oo', 1], [0.4, 81, 0.4, 'ah', 1], [0.8, 82, 1.4, 'ah', 0.95]] }]] },
    { inst: 'musicBox', gain: 0.4, pan: 0.3, rev: 0.6, human: 0.006, notes: [[1.5, 86, 2, 0.5], [2.5, 93, 2, 0.45], [3.5, 94, 3, 0.42]] },
    { inst: 'basses', gain: 0.6, pan: 0.3, rev: 0.4, opts: { art: 'sus', att: 0.2, rel: 1 }, notes: [[0, 38, 6, 0.35], [0, 45, 6, 0.25]] },
    { inst: 'churchBell', gain: 0.35, pan: -0.45, rev: 1, human: 0, notes: [[0, 50, 6, 0.5]] },
  ] },
};
