// S72. EPILOGUE: from the killing blow (t=0). 2.6 s his knees, 3.4 the face and the cello's one phrase; then he speaks, and nobody knows how long:
// from 8 s on this is only cold air on a D that can stop anywhere up to 36 s. What follows (he lets go → sunrise) is epilogue_rise.
const BPM = 72, b = (t) => t * BPM / 60, KNEES = b(2.6), FACE = b(3.4), END = b(37.4);
// long notes that hand over to each other, so nothing ever starts or stops
const chain = (m, from, len, v, o) => { const out = []; for (let t = from; t < END - 2; t += len) out.push([t, Array.isArray(m) ? m[out.length % m.length] : m, Math.min(len + 1.6, END - t), v, o]); return out; };
const breath = (t, list) => list.map(([dt, m, len, v, o]) => [b(t) + dt, m, len, v, o]);
export default {
  name: 'epilogue', bpm: BPM, beatsPerBar: 3, bars: 15, loop: false, tail: 2, levels: { full: -28 }, wet: 1.1, hall: { low: 5.6, mid: 4.4, high: 1.8 }, quality: 4,
  eq: { full: [['hs', 4500, .7, 3]] },
  chords: [[0, 'Dm'], [b(5.9), 'Gm'], [b(6.73), 'Dm']],
  stems: { full: [
    { inst: 'glassHarp', gain: .3, pan: .1, rev: .8, human: 0, notes: [[b(.5), 93, b(4.5), .3, { attack: 2 }], [b(3), 86, b(6), .26, { attack: 2 }], ...chain([81, 86, 93, 86], b(8.4), 6.4, .25, { attack: 2.4 })] },
    { inst: 'churchBell', gain: 1.0, pan: -.1, rev: .8, human: 0, notes: [[KNEES, 38, 6, .5]] },
    { inst: 'timpani', gain: .8, rev: .5, human: 0, notes: [[KNEES, 38, 2, .5]] },
    { inst: 'basses', gain: .9, pan: .2, rev: .35, human: 0, notes: [[KNEES, 38, b(6.6), .4, { att: .08, vel2: .2, rel: 1.4 }], ...chain(38, b(8.4), 9, .29, { att: 1.4, vel2: .29, rel: 1.6 })] },
    // the old man: one cello, his own tune, only as far as it has an answer; afterwards it only breathes
    { inst: 'soloCello', gain: .85, pan: -.12, rev: .55, human: 0, notes: [[FACE, 50, 1, .5, { att: .14 }], [FACE + 1, 57, 1, .56, { from: 50 }], [FACE + 2, 58, 1, .6, { from: 57 }], [FACE + 3, 55, 1, .5, { from: 58 }], [FACE + 4, 57, 2.2, .46, { from: 55, vel2: .14, rel: 1 }],
      ...breath(10.6, [[0, 53, 1.6, .36, { att: .5 }], [1.6, 52, 2.4, .32, { from: 53, vel2: .06, rel: 1 }]]), ...breath(16.4, [[0, 50, 1.6, .35, { att: .5 }], [1.6, 57, 2.6, .32, { from: 50, vel2: .06, rel: 1 }]]),
      ...breath(22.2, [[0, 53, 1.6, .33, { att: .5 }], [1.6, 52, 2.4, .3, { from: 53, vel2: .06, rel: 1 }]]), ...breath(28, [[0, 50, 1.6, .31, { att: .5 }], [1.6, 57, 2.6, .28, { from: 50, vel2: .06, rel: 1 }]])] },
    { inst: 'violas', gain: .5, pan: .25, rev: .5, notes: [[FACE + 1, 53, 2.1, .2, { att: .8 }], [FACE + 3, 50, 1.1, .22, { att: .4 }], [FACE + 3, 58, 1.1, .2, { att: .4 }], [FACE + 4, 53, 3.4, .2, { att: .4, vel2: .12, rel: 1.4 }], ...chain(50, b(9), 8, .19, { att: 1.8, rel: 1.8 }), ...chain(57, b(11), 8.6, .17, { att: 1.8, rel: 1.8 })] },
    // the present in his hand: a few notes of its music box, far apart
    { inst: 'musicBox', gain: .34, pan: .12, rev: .7, human: 0, notes: [[b(9.6), 86, 2, .54], [b(9.6) + 1.5, 93, 2, .46], [b(14.6), 86, 2, .46], [b(20.4), 81, 2, .44], [b(26), 86, 2, .42], [b(31.6), 93, 2, .38]] },
  ] },
};
