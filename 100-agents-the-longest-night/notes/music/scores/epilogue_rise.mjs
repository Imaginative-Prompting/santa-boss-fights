// S72. EPILOGUE_RISE: he lets go (t=0) → sunrise (t=2.8 s). Everyone from the sack, rising over a dominant that only 'victory' answers.
const BPM = 72, b = (t) => t * BPM / 60, GO = 0, DAWN = b(2.8), d = DAWN - GO;
const scale = [45, 47, 49, 52, 55, 57, 59, 61, 64, 67, 69, 71, 73, 76, 79, 81, 83, 85, 88, 91, 93]; // A9: no semitones, so it can all ring
export default {
  name: 'epilogue_rise', bpm: BPM, beatsPerBar: 3, bars: 1, loop: false, tail: 3.6, levels: { full: -17 }, wet: 1.1, hall: { low: 5.6, mid: 4.4, high: 1.8 }, quality: 4,
  eq: { full: [['hs', 4500, .7, 3]] },
  chords: [[GO, 'A7']],
  stems: { full: [
    { inst: 'timpani', gain: .8, rev: .5, human: 0, notes: [[GO + .5, 45, d - .5, .75, { roll: true, from: .06 }]] },
    { inst: 'basses', gain: .9, pan: .2, rev: .35, human: 0, notes: [[GO, 33, d + .1, .3, { vel2: .95, att: .3, rel: .7 }]] },
    { inst: 'violas', gain: .5, pan: .25, rev: .5, notes: [[GO, 55, d + .1, .24, { vel2: .85, att: .4, rel: .8 }], [GO, 52, d + .1, .24, { vel2: .85, att: .4, rel: .8 }]] },
    { inst: 'violins', gain: .62, pan: -.3, rev: .55, notes: [[GO, 76, d / 2 + .05, .2, { art: 'trem', vel2: .5 }], [GO + d / 2, 79, d / 4 + .05, .5, { art: 'trem', vel2: .7 }], [GO + d * .75, 81, d / 4 + .1, .7, { art: 'trem', vel2: 1, rel: .5 }], [GO, 69, d + .1, .2, { art: 'trem', vel2: .85, rel: .5 }]] },
    // everyone from the sack, rising
    { inst: 'choirWomen', gain: 1.1, pan: -.1, rev: .8, human: .01, notes: [[GO, 69, d / 4, .28, { syl: 'u', vel2: .4, att: .5 }], [GO + d / 4, 71, d / 4, .42, { syl: 'o', from: 69, vel2: .55 }], [GO + d / 2, 73, d / 4, .56, { syl: 'a', from: 71, vel2: .7 }], [GO + d * .75, 76, d / 4 + .1, .72, { syl: 'a', from: 73, vel2: 1, rel: .7 }]] },
    { inst: 'choirWomen', gain: .6, pan: .2, rev: .8, human: .01, notes: [[GO, 64, d + .1, .24, { syl: 'a', vel2: .9, att: .6, rel: .7 }], [GO, 67, d + .1, .2, { syl: 'a', vel2: .85, att: .8, rel: .7 }]] },
    { inst: 'choirMen', gain: .75, pan: .1, rev: .75, human: .01, notes: [[GO, 45, d + .1, .22, { syl: 'a', vel2: .95, att: .6, rel: .7 }], [GO, 52, d + .1, .22, { syl: 'a', vel2: .9, att: .6, rel: .7 }]] },
    { inst: 'harp', gain: .55, pan: .3, rev: .5, human: .002, notes: scale.map((m, i) => { const u = i / (scale.length - 1); return [GO + .3 + (d - .36) * (1 - (1 - u) ** 1.35 * 1) , m, 1.6, .34 + .5 * u]; }) },
    { inst: 'cymbal', gain: 1.0, pan: .15, rev: .4, human: 0, notes: [[DAWN - 2.6, 60, 2.6, .8, { kind: 'swell' }]] },
    { inst: 'revSwell', gain: .8, rev: .2, human: 0, notes: [[GO + .4, 57, d - .4, .75, { chord: [45, 57, 61, 64, 67, 69] }]] },
    { inst: 'sleighBell', gain: .3, pan: -.3, rev: .5, notes: [0, .5, 1, 1.5, 2, 2.5, 3].map((q, i) => [GO + q, 72, .4, .16 + .08 * i]) },
  ] },
};
