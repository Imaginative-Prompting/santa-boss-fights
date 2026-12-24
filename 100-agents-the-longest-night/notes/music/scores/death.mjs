// S72. DEATH, 'NAUGHTY'. t=0 the blow; t=1.667 s (beat 2) the stamp; then the music box plays his motif, running down, sinking out of tune,
// and never reaches the last note. Most players hear only the first three seconds, so those carry the weight.
const BPM = 72, S = 72 / 60, sec = (t) => t * S;
const HIT = 2;
const tune = [[4, 74], [5.02, 81], [6.1, 82], [7.3, 79], [8.65, 81], [11.1, 77], [12.9, 76], [15.1, 73]];
const flat = [0, -4, -10, -19, -31, -48, -70, -98];
export default {
  name: 'death', bpm: BPM, beatsPerBar: 3, bars: 6, loop: false, tail: 3.5, levels: { full: -18 }, wet: 1.1, hall: { low: 6, mid: 4.2, high: 1.4 }, quality: 4,
  eq: { full: [['hs', 4500, .7, 2]] },
  chords: [[0, 'Dm'], [2, 'Dm']],
  stems: { full: [
    // the blow: the floor drops away
    { inst: 'bassDrum', gain: 1, rev: .35, human: 0, notes: [[0, 36, 2, .9], [HIT, 36, 3, 1], [HIT + .02, 36, 3, .8]] },
    { inst: 'taiko', gain: .8, rev: .4, human: .004, notes: [[0, 38, 1, .8], [HIT, 38, 2, 1]] },
    { inst: 'tamtam', gain: .55, pan: -.15, rev: .5, human: 0, notes: [[0, 45, 5, .55], [HIT - .2, 45, 8, .8]] },
    { inst: 'stringFall', gain: .62, pan: -.2, rev: .5, human: 0, notes: [[0, 69, 1.8, .85, { to: 45 }]] },
    { inst: 'stringFall', gain: .5, pan: .25, rev: .5, human: 0, notes: [[.05, 48, 1.8, .8, { to: 30 }]] },
    { inst: 'choirWomen', gain: .55, pan: .1, rev: .7, notes: [[0, 69, 1.7, .75, { syl: 'a', vel2: .2, att: .03, rel: .5 }], [0, 70, 1.7, .7, { syl: 'a', vel2: .2, att: .03, rel: .5 }]] },
    { inst: 'revSwell', gain: .8, rev: .3, human: 0, notes: [[.35, 38, HIT - .35, .8, { chord: [38, 50, 53, 57, 63] }]] },
    // the stamp
    { inst: 'churchBell', gain: 1.05, pan: .05, rev: .7, human: 0, notes: [[HIT, 38, 8, 1], [HIT + 6, 38, 8, .42], [HIT + 12, 38, 6, .26]] },
    { inst: 'lowBrass', gain: .85, pan: .1, rev: .5, human: .004, notes: [[HIT, 38, 3.2, .95, { fall: .1 }]] },
    { inst: 'trombone', gain: .5, pan: -.25, rev: .5, human: .004, notes: [[HIT, 45, 3, .85], [HIT, 51, 3, .8], [HIT, 53, 3, .7]] },
    { inst: 'organ', gain: .5, rev: .7, human: 0, notes: [[HIT, 26, 4.5, .9, { stops: 'pedal' }], [HIT, 38, 4.2, .8], [HIT, 45, 4.2, .7], [HIT, 50, 4.2, .7], [HIT, 53, 4.2, .7]] },
    { inst: 'choirMen', gain: .9, pan: -.05, rev: .7, notes: [[HIT, 38, 5.4, 1, { syl: 'do', vel2: .1, rel: 1.4 }], [HIT, 45, 5.4, .9, { syl: 'do', vel2: .1, rel: 1.4 }], [HIT, 50, 5.4, .9, { syl: 'do', vel2: .1, rel: 1.4 }]] },
    { inst: 'choirWomen', gain: .62, pan: .15, rev: .8, notes: [[HIT, 62, 5.2, .85, { syl: 'do', vel2: .06, rel: 1.6 }], [HIT, 65, 5.2, .8, { syl: 'do', vel2: .06, rel: 1.6 }], [HIT, 69, 5.2, .8, { syl: 'do', vel2: .06, rel: 1.6 }]] },
    // afterwards: cold air under a toy
    { inst: 'basses', gain: .7, pan: .2, rev: .3, notes: [[HIT, 26 + 12, 15.5, .5, { vel2: .16, att: .4, rel: 2.5 }]] },
    { inst: 'cellos', gain: .5, pan: -.25, rev: .5, notes: [[HIT + 2.5, 45, 9, .26, { art: 'pont', att: 2, rel: 2 }], [HIT + 5, 51, 5, .16, { art: 'pont', att: 2, rel: 2 }], [HIT + 11, 50, 6, .2, { art: 'pont', att: 2, rel: 2 }]] },
    { inst: 'choirWomen', gain: .34, pan: -.2, rev: .9, notes: [[7, 57, 5, .24, { syl: 'm', att: 1.4, rel: 1.6 }], [11.5, 58, 5, .24, { syl: 'm', att: 1.4, rel: 2 }]] },
    { inst: 'musicBox', gain: .72, pan: .08, rev: .46, human: 0, notes: tune.flatMap(([b, m], i) => [[b, m, 2, .8 - .04 * i, { cents: flat[i], mech: .8 }], ...(i % 3 === 0 ? [[b + .03, m - 24 + (i === 3 ? 0 : 0), 2, .42 - .03 * i, { cents: flat[i] * 1.1, mech: .3 }]] : [])]) },
    { inst: 'windup', gain: .28, pan: .1, rev: .3, human: 0, notes: [[16.9, 60, 1.1, .5, { turns: 1, clicks: 3 }]] }, // one last slip of the spring
  ] },
};
