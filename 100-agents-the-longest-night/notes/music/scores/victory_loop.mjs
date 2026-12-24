// S72. Under the NICE screen: the mended music box, a harp, the child, all in D major. 16 bars = 40 s, seamless.
const SPB = 60 / 72, at = (bar, q = 0) => bar * 3 + q;
const M1 = [[0, 62, 1], [1, 69, 1], [2, 71, 1], [3, 67, 1], [4, 69, 2], [6, 66, 1], [7, 64, 1], [8, 61, 1], [9, 62, 3]];
const M2 = [[12, 66, 1], [13, 74, 1], [14, 76, 1], [15, 73, 1], [16, 74, 2], [18, 71, 1], [19, 69, 1], [20, 67, 1], [21, 66, 2], [23, 64, 1]];
const M3 = [[12, 66, 1], [13, 74, 1], [14, 76, 1], [15, 73, 1], [16, 74, 2], [18, 71, 1], [19, 67, 1], [20, 64, 1], [21, 62, 3]];
const CH = ['D', 'G', 'A7', 'D', 'Bm', 'G', 'Em', 'A7', 'D', 'G', 'A7', 'Bm', 'Bm', 'G', 'Gm', 'D'];
const N = { D: [50, 57, 62, 66], G: [43, 55, 59, 62], A7: [45, 55, 61, 64], Bm: [47, 54, 59, 62], Em: [40, 55, 59, 64], Gm: [43, 55, 58, 64] };
const hum = (i) => [0, .012, -.01, .006, -.004, .014, -.012, .008][i & 7];
const box = [...M1, ...M2].map(([b, m, d], i) => [b + hum(i), m + 12, d, .6 + .06 * (b % 3 === 0)]).concat([...M1, ...M2].filter(([b]) => b % 3 === 0).map(([b, m, d]) => [b + .02, m + 24, d, .2, { mech: 0 }]));
const low = CH.flatMap((c, k) => { const v = N[c]; return (k < 8 ? [1, 2, 3, 2, 3] : [3, 2, 3]).map((p, i) => [at(k, k < 8 ? .5 + i * .5 : 1 + i * .5) + hum(i + k), v[p] + 12, .5, .3 - .05 * (k > 7), { mech: .3 }]); });
const sing = (bar, notes, vow, vel) => { const o = notes[0][0], l = notes.at(-1); return [at(bar) + o, notes[0][1], l[0] + l[2] - o, vel, { line: notes.map(([b, m, d], i) => [(b - o) * SPB, m, d * SPB * (vow[i][1] || 1), vow[i][0]]) }]; };
export default {
  name: 'victory_loop', bpm: 72, beatsPerBar: 3, bars: 16, loop: true, levels: { full: -20 }, wet: 1, hall: { low: 5, mid: 4.2, high: 2 }, quality: 4,
  eq: { full: [['hs', 4500, .7, 2.5]] },
  chords: CH.map((c, k) => [at(k), c]),
  stems: { full: [
    { inst: 'musicBox', gain: .62, pan: .06, rev: .32, human: .003, notes: box }, { inst: 'musicBox', gain: .5, pan: -.15, rev: .35, human: .003, notes: low },
    { inst: 'treble', gain: .43, pan: -.05, rev: .7, human: 0, notes: [sing(8, M1, [['oo'], ['oo'], ['ah'], ['oh'], ['oo', .93], ['oh'], ['oo'], ['oo'], ['oo', .86]], .6), sing(8, M3, [['oo'], ['ah'], ['ah'], ['oh'], ['ah', .93], ['oh'], ['oh'], ['oo'], ['oo', .9]], .66)] },
    { inst: 'harp', gain: .5, pan: .35, rev: .4, notes: CH.flatMap((c, k) => { const v = [N[c][0], ...N[c].slice(1), N[c][2] + 12, N[c][3] + 12]; return (k < 8 ? [[0, 0]] : [[0, 0], [.5, 1], [1, 2], [1.5, 3], [2, 4], [2.5, 3]]).map(([q, p]) => [at(k, q), v[p], 2, q ? .42 : .55]); }) },
    { inst: 'basses', gain: .8, pan: .2, rev: .3, notes: CH.map((c, k) => [at(k), N[c][0] - (N[c][0] > 45 ? 12 : 0), 3.1, k < 8 ? .3 : .36, { att: .35 }]) },
    { inst: 'cellos', gain: .8, pan: .28, rev: .4, notes: CH.map((c, k) => [at(k), N[c][1], 3.1, k < 8 ? .24 : .3, { att: .4 }]) },
    { inst: 'violas', gain: .5, pan: .1, rev: .45, notes: CH.map((c, k) => [at(k), N[c][2], 3.1, k < 8 ? .22 : .28, { att: .45 }]) },
    { inst: 'violins', gain: .6, pan: -.3, rev: .5, notes: [8, 9, 10, 11, 12, 13, 14, 15].map((k) => [at(k), N[CH[k]][3] + 12, 3.1, .22, { att: .6 }]) },
    { inst: 'choirWomen', gain: .42, pan: -.1, rev: .8, notes: [4, 5, 6, 7, 12, 13, 14, 15].flatMap((k) => [N[CH[k]][2], N[CH[k]][3]].map((m) => [at(k), m + (m < 60 ? 12 : 0), 3.1, .28, { syl: 'u', att: .5 }])) },
    { inst: 'glock', gain: .5, pan: .3, rev: .6, notes: [[at(3, 1), 86, 1, .3], [at(3, 2), 90, 1, .3], [at(7, 2), 85, 1, .3], [at(11, 1), 83, 1, .3], [at(11, 2), 90, 1, .3], [at(15, 1), 86, 1, .3], [at(15, 2), 93, 1, .3]] },
    { inst: 'sleighBell', gain: .36, pan: .4, rev: .4, notes: [...Array(48)].map((_, i) => [i, 72, .4, i % 3 ? .2 : .32]) },
    { inst: 'churchBell', gain: .4, pan: -.35, rev: .9, notes: [[0, 50, 6, .4], [at(8), 50, 6, .4]] },
  ] },
};
