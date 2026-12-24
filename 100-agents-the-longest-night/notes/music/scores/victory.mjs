// S72. VICTORY, 'NICE': sample 0 = the sun comes over the mountains. His motif in D major, and this time it reaches its last note.
// 10 bars = 25.0 s, then victory_loop takes over on the bar line while this one rings out.
const at = (bar, q = 0) => bar * 3 + q;
const MEL = [[0, 62, 1, 'sanc'], [1, 69, 1, 'te'], [2, 71, 1, 'ni'], [3, 67, 1, 'co'], [4, 69, 2, 'la'], [6, 66, 1, 'e'], [7, 64, 1, 'luks'], [8, 61, 1, 'in'], [9, 62, 2, 'no'], [11, 64, 1, 'kte'],
  [12, 66, 1, 've'], [13, 74, 1, 'nit'], [14, 76, 1, 'luks'], [15, 73, 1, 'in'], [16, 74, 2, 'no'], [18, 71, 1, 'kte'], [19, 74, 1, 've'], [20, 78, 1, 'nit'], [21, 79, 2, 'lu'], [23, 76, 1, 'u'], [24, 74, 5.4, 'a']];
//            D             G             A7/C#         D  (Bm)       Bm            G             Em7           Gm6           D             D
const B = [38, 43, 37, 38, 35, 43, 40, 43, 38, 38];
const C = [[50, 57, 66], [47, 55, 62], [49, 55, 64], [50, 57, 66], [47, 54, 62], [47, 55, 62], [47, 55, 64], [46, 55, 62], [50, 57, 66], [50, 57, 66]];
const dyn = [1, .86, .8, .8, .74, .82, .9, 1, 1, .5], V = (b) => dyn[Math.floor(b / 3)];
const line = (up, k, o = () => ({})) => MEL.map(([b, m, d, syl], i) => [b, m + up, d + (i === MEL.length - 1 ? 0 : .06), Math.min(1, V(b) * k), { ...o(syl, i), ...(i === MEL.length - 1 ? { vel2: .3, rel: 1.6 } : {}) }]);
const chord = (i, k, o = {}, bars = [0, 1, 2, 3, 4, 5, 6, 7]) => bars.map((b) => [at(b), C[b][i], 3.06, dyn[b] * k, o]).concat([[at(8), C[8][i], 5.4, k, { ...o, vel2: .3, rel: 1.6 }]]);
const PEAL = [[74, 69, 62], [67, 71, 74], [69, 64, 69], [74, 69, 62], [71, 74, 62], [67, 71, 74], [64, 67, 64], [67, 74, 67], [74, 69, 62], [62, 69, 74]];
export default {
  name: 'victory', bpm: 72, beatsPerBar: 3, bars: 10, loop: false, tail: 6, levels: { full: -14.5 }, wet: 1, hall: { low: 5.4, mid: 4.4, high: 2 }, quality: 3,
  eq: { full: [['hs', 4500, .7, 2.5], ['peak', 280, .8, -1.5]] },
  chords: ['D', 'G', 'A7', 'D', 'Bm', 'G', 'Em', 'Gm', 'D', 'D'].map((c, i) => [at(i), c]),
  stems: { full: [
    { inst: 'violins', gain: .8, pan: -.35, rev: .4, notes: line(12, .95, () => ({ att: .05 })) },
    { inst: 'violins', gain: .4, pan: -.2, rev: .4, notes: line(0, .8, () => ({ att: .05 })) },
    { inst: 'choirS', gain: .7, pan: -.25, rev: .55, notes: line(0, .95, (s) => ({ syl: s })) },
    { inst: 'choirA', gain: .85, pan: .25, rev: .55, notes: chord(2, .9, { syl: 'a' }) }, { inst: 'choirT', gain: .9, pan: -.1, rev: .55, notes: chord(1, .9, { syl: 'a' }) }, { inst: 'choirB', gain: .95, pan: .1, rev: .5, notes: chord(0, .9, { syl: 'a' }) },
    { inst: 'horn', gain: .8, pan: -.4, rev: .55, notes: line(0, .82).map((n) => (n[0] >= 18 ? [n[0], n[1] - 12, ...n.slice(2)] : n)) }, { inst: 'trumpet', gain: .42, pan: .3, rev: .5, notes: MEL.filter(([b]) => b >= 18).map(([b, m, d]) => [b, m, d + .04, V(b) * .72, b === 24 ? { vel2: .25, rel: 1.2 } : {}]).concat([[0, 74, 2.8, .8, { vel2: .4 }], [0, 69, 2.8, .7, { vel2: .4 }]]) },
    { inst: 'trombone', gain: .4, pan: .25, rev: .5, notes: chord(1, .72) }, { inst: 'lowBrass', gain: .5, pan: .15, rev: .45, notes: B.slice(0, 9).map((m, b) => [at(b), m, b === 8 ? 5 : 2.95, dyn[b] * .78, b === 8 ? { vel2: .3 } : {}]) },
    { inst: 'organ', gain: .4, rev: .6, human: 0, notes: B.slice(0, 9).map((m, b) => [at(b), m < 36 ? m : m - 12, b === 8 ? 5 : 3, dyn[b] * .85, { stops: 'pedal' }]).concat([0, 7, 8].flatMap((b) => [...C[b], C[b][0] + 24].map((m) => [at(b), m, b === 8 ? 4.6 : 3, .72]))) },
    { inst: 'basses', gain: .85, pan: .25, rev: .3, notes: B.slice(0, 9).map((m, b) => [at(b), m, b === 8 ? 5.6 : 3.05, dyn[b] * .9, b === 8 ? { vel2: .3, rel: 1.4 } : {}]) },
    { inst: 'cellos', gain: .95, pan: .3, rev: .35, notes: [0, 1, 2, 3, 4, 5, 6, 7].flatMap((b) => [0, 1, 2, 3, 2, 1].map((p, i) => [at(b, i / 2), [B[b] + 12, C[b][1], C[b][2], C[b][1] + 12][p], .55, dyn[b] * (i ? .62 : .85)])).concat([[at(8), 50, 5.6, .85, { vel2: .3, rel: 1.4 }]]) },
    { inst: 'violas', gain: .36, pan: .12, rev: .4, notes: [...chord(2, .7, { art: 'trem' }), ...chord(1, .6, { art: 'trem' })] },
    { inst: 'harp', gain: .6, pan: .38, rev: .35, notes: [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((b) => { const v = [B[b] + 12, C[b][1], C[b][2], C[b][1] + 12, C[b][2] + 12, C[b][1] + 24]; return [0, 1, 2, 3, 4, 5, 4, 3, 4, 3, 2, 1].map((p, i) => [at(b, i / 4), v[p], i > 7 ? .5 : 1.2, dyn[b] * (i % 4 ? .5 : .7)]); }) },
    { inst: 'tubularBell', gain: .85, pan: -.2, rev: .5, human: .008, notes: PEAL.flatMap((p, b) => p.map((m, q) => [at(b, q), m, b === 8 ? 5 : 1.6, (q ? .5 : .72) * (b === 9 ? .5 : 1) * (.7 + .3 * dyn[b])])) },
    { inst: 'churchBell', gain: 1, pan: .1, rev: .6, human: 0, notes: [[0, 50, 6, .85], [at(4), 47, 6, .55], [at(8), 50, 8, .95], [at(8), 38, 8, .6]] },
    { inst: 'glock', gain: .65, pan: .3, rev: .5, notes: line(24, .5).slice(0, 20) },
    { inst: 'timpani', gain: .85, pan: .05, rev: .35, human: 0, notes: [[0, 38, 2, 1], [at(1), 43, 1, .6], [at(2), 45, 1, .6], [at(3), 38, 1, .65], [at(3, 2), 45, 1, .5], [at(4), 47, 1, .55], [at(5), 43, 1, .65], [at(6), 40, 1, .7], [at(7), 43, 2.9, .95, { roll: true, from: .3 }], [at(8), 38, 2, 1], [at(8, 3), 38, 2.4, .35, { roll: true, from: .3 }]] },
    { inst: 'bassDrum', gain: .7, rev: .35, human: 0, notes: [[0, 36, 2, .95], [at(8), 36, 2, 1]] },
    { inst: 'cymbal', gain: 1.05, pan: .2, rev: .35, human: 0, notes: [[0, 60, 6, .9, { kind: 'crash' }], [at(4), 60, 3, .4, { kind: 'crash' }], [at(6), 60, 6, .75, { kind: 'swell' }], [at(8), 60, 6, 1, { kind: 'crash' }]] },
    { inst: 'sleighBell', gain: .7, pan: .35, rev: .35, notes: [...Array(54)].map((_, i) => [i / 2, 72, .4, (i % 6 === 0 ? .62 : i % 2 ? .28 : .42) * (i > 47 ? .6 : 1)]) },
    { inst: 'musicBox', gain: .8, pan: .05, rev: .45, human: .003, notes: [[at(9), 86, 1, .5], [at(9, 1), 81, 1, .46], [at(9, 2), 78, 1, .46]] },
  ] },
};
