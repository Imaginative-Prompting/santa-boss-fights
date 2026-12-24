// THE HUNT (S74): the ghost sleigh and his reindeer cross the arena. Four bars, 4/4, 150 bpm, one eighth = 0.2 s, a loop of 6.4 s.
// An overlay: it runs on top of phase 2 whatever chord is sounding, so everything with a pitch is a D or an A.
//   gallop (3+3+2, sixteenth pickups) | a storm of sleigh bells | whips on the turn of the bar | two hunting horns that answer each other
const at = (bar, s = 0) => bar * 4 + s * 0.25;             // bar + sixteenth -> beat
const V = { X: 1, x: 0.8, o: 0.58, '.': 0.34 };
const line = (pats, midi, v, dur = 0.5) => pats.flatMap((p, b) => [...p.replace(/[ |]/g, '')].flatMap((c, i) => (V[c] ? [[at(b, i), midi, dur, Math.min(1, v * V[c])]] : [])));
const four = (p) => [p, p, p, p];

// ta-ta-TAA: the call of a hunt, in fifths and octaves. [sixteenth, length in sixteenths, midi, velocity]
const call = (bar, notes, tr = 0, k = 1, late = 0) => notes.map(([s, d, m, v]) => [at(bar, s + late), m + tr, d * 0.25 * 0.92, Math.min(1, v * k), d <= 2 ? { stac: true } : d >= 6 ? { fall: 0.05 } : {}]);
const CALL = [[0, 2, 62, 0.86], [2, 2, 62, 0.8], [4, 2, 62, 0.86], [6, 6, 69, 1], [12, 2, 62, 0.82], [14, 2, 69, 0.9]];
const HOLD = [[0, 6, 74, 1], [6, 6, 69, 0.95], [12, 4, 62, 0.9]];

export default {
  name: 'hunt', bpm: 150, beatsPerBar: 4, bars: 4, loop: true, wet: 0.7, levels: { full: -19 },
  chords: [[0, 'Dm']],
  stems: {
    full: [
      // hooves: the long foot on 3+3+2, the short ones chase it
      { inst: 'taiko', gain: 0.95, pan: 0, rev: 0.22, human: 0.002, notes: line(['X----- X----- x---', 'X----- X----- x---', 'X----- X----- x---', 'X----- X----- x-x-'], 38, 1, 1) },
      { inst: 'taiko', gain: 0.72, pan: -0.3, rev: 0.22, human: 0.004, notes: line(['--o-xx --o-xx --xx', '--o-xx --o-xx --xx', '--o-xx --o-xx --xx', '--o-xx --o-xx oxxX'], 45, 0.82) },
      { inst: 'taiko', gain: 0.6, pan: 0.32, rev: 0.22, human: 0.004, notes: line(['-.--.o -.--.o -.-o', '-.--.o -.--.o -.-o', '-.--.o -.--.o -.-o', '-.--.o -.--.o xoxo'], 51, 0.85) },
      { inst: 'taikoRim', gain: 0.5, pan: 0.45, rev: 0.25, human: 0.003, notes: line(four('x-oox- x-oox- x-oo'), 60, 0.7, 0.2) },
      { inst: 'taikoRim', gain: 0.42, pan: -0.5, rev: 0.25, human: 0.004, notes: line(four('-o--ox -o--ox -oox'), 60, 0.7, 0.2) },
      { inst: 'bassDrum', gain: 0.6, pan: 0, rev: 0.25, human: 0, notes: [[at(0), 28, 1, 0.95], [at(1), 28, 1, 0.8], [at(2), 28, 1, 0.95], [at(3), 28, 1, 0.8]] },
      // the harness: six animals, all of them shaking
      { inst: 'sleighBell', gain: 1.25, pan: -0.55, rev: 0.28, human: 0.006, notes: line(four('X.o.x. X.o.x. X.o.'), 84, 0.95, 0.3) },
      { inst: 'sleighBell', gain: 1.1, pan: 0.55, rev: 0.28, human: 0.008, notes: line(four('.x.o.x .x.o.x .x.x'), 86, 0.9, 0.3) },
      { inst: 'sleighBell', gain: 0.9, pan: 0, rev: 0.4, human: 0.004, notes: line(four('X----- X----- X---'), 80, 1, 1.4) },
      { inst: 'whip', gain: 0.8, pan: 0.4, rev: 0.5, human: 0, notes: [[at(0, 12), 60, 0.3, 0.8], [at(2, 12), 60, 0.3, 0.8]] },
      { inst: 'whip', gain: 0.9, pan: -0.45, rev: 0.5, human: 0, notes: [[at(1, 6), 60, 0.3, 0.7], [at(3, 6), 60, 0.3, 0.85], [at(3, 14), 60, 0.3, 1]] },
      // horns: the near one calls, the far one answers a bar later from the other side
      { inst: 'horn', gain: 0.95, pan: -0.3, rev: 0.4, human: 0.004, opts: { players: 5 }, notes: [...call(0, CALL), ...call(1, HOLD), ...call(2, CALL, 0, 1), ...call(3, [[0, 6, 81, 1], [6, 10, 74, 1]], 0, 1)] },
      { inst: 'horn', gain: 0.8, pan: -0.15, rev: 0.4, human: 0.004, opts: { players: 4 }, notes: [...call(0, CALL.map(([s, d, m, v]) => [s, d, m === 62 ? 57 : 62, v])), ...call(1, [[0, 6, 62, 0.95], [6, 6, 62, 0.9], [12, 4, 57, 0.85]]), ...call(2, CALL.map(([s, d, m, v]) => [s, d, m === 62 ? 57 : 62, v])), ...call(3, [[0, 6, 69, 1], [6, 10, 69, 1]])] },
      { inst: 'horn', gain: 0.5, pan: 0.6, rev: 0.95, human: 0.012, opts: { players: 3 }, notes: [...call(1, CALL, 0, 0.6), ...call(3, CALL, 0, 0.6)] },
      { inst: 'trombone', gain: 0.5, pan: 0.2, rev: 0.3, human: 0.003, notes: [0, 1, 2, 3].flatMap((b) => [[at(b, 0), 38, 0.4, 0.95, { stac: true }], [at(b, 6), 38, 0.4, 0.85, { stac: true }], [at(b, 12), 45, 0.4, 0.9, { stac: true }]]) },
    ],
  },
};
