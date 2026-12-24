// S72. TITLE: 'The Longest Night'. A hand winds a music box; it plays; a child answers from the dark; the whole church wakes;
// the box runs down, stops on the leading tone, and is wound up again. 36 bars of 3/4 at 72 = 90 s, seamless.
const BPM = 72, SPB = 60 / BPM, at = (bar, q = 0) => bar * 3 + q;
// ---- melodies: [beatFromStart, midi, dur]
const MOTIF = [[0, 62, 1], [1, 69, 1], [2, 70, 1], [3, 67, 1], [4, 69, 2], [6, 65, 1], [7, 64, 1], [8, 61, 1], [9, 62, 3]];
const ANSWER = [[12, 65, 1], [13, 72, 1], [14, 74, 1], [15, 70, 1], [16, 72, 2], [18, 69, 1], [19, 67, 1], [20, 64, 1], [21, 65, 2], [23, 64, 1]];
const TUNE = [...MOTIF, ...ANSWER];
// one chord per bar of the 8-bar tune (bass, then the notes above it)
const H = [[50, [57, 62, 65]], [55, [58, 62, 67]], [57, [61, 64, 67]], [50, [57, 62, 65]], [53, [57, 60, 65]], [46, [58, 62, 65]], [48, [58, 64, 67]], [53, [57, 60, 65]]];
const box = [], boxLow = [], spark = [];
const human = (i) => [0, .012, -.01, .006, -.004, .014, -.012, .008][i & 7];
function boxTune(bar, notes, up, vel, shape = (b) => b, cents = () => 0) {
  notes.forEach(([b, m, d], i) => {
    const t = at(bar) + shape(b) + human(i), v = vel * (0.86 + 0.14 * Math.cos((b % 3) * 2.1)) * (m > 68 ? 1 : .92);
    box.push([t, m + up, d, v, { cents: cents(b) }]);
    if (d >= 1.5 || b % 3 === 0) box.push([t + .02, m + up + 12, d, v * .3, { mech: 0, cents: cents(b) }]);
  });
}
function boxArp(bar, k, vel, pat = [0, 1, 2, 3, 2, 1], shape = (b) => b, base = 12) {
  const [b, c] = H[k], v = [b, ...c]; pat.forEach((p, i) => { if (p < 0) return; boxLow.push([at(bar) + shape((bar % 100) * 0 + i * .5) + human(i + 3), v[p] + base, .5, vel * (i ? .62 : 1) * (.94 + .06 * (i & 1)), { mech: .35 }]); });
}
// A1, bars 2-9: the box alone
boxTune(2, TUNE, 12, .72); for (let k = 0; k < 8; k++) boxArp(2 + k, k, .36, k === 7 ? [0, 1, 2, 3, -1, 1] : undefined);
// A2, bars 10-17: the child sings, the box only glitters above
for (let k = 0; k < 8; k++) { const c = H[k][1]; [[1.5, 2], [2, 1], [2.5, 0]].forEach(([q, i], j) => spark.push([at(10 + k, q) + human(k + j), c[i] + 24, .5, .2 + .04 * j + .012 * k, { mech: .2 }])); }
// A3, bars 26-33: the church is gone, the box again; from bar 30 the spring runs out
boxTune(26, MOTIF, 12, .62); for (let k = 0; k < 4; k++) boxArp(26 + k, k, .3);
const slow = (b) => b + .052 * b * b, flat = (b) => -(b * b) * .28;
boxTune(30, MOTIF.slice(0, 8), 12, .56, slow, flat);
[[0, 50], [.5, 57], [1.5, 62], [3, 55], [4, 62], [6, 57]].forEach(([b, m], i) => boxLow.push([at(30) + slow(b) + human(i), m + 12, 1, .25 - .02 * i, { mech: .4, cents: flat(b) }]));

// ---- the child (two breaths of eight bars) and a hum when everything has fallen away
const sing = (bar, notes, vow, vel, tr = 0) => { const t0 = notes[0][0] * SPB; return [at(bar, notes[0][0]), notes[0][1] + tr, (notes.at(-1)[0] + notes.at(-1)[2] - notes[0][0]), vel, { line: notes.map(([b, m, d], i) => [b * SPB - t0, m + tr, d * SPB * (vow[i][1] || 1), vow[i][0], vow[i][2] ?? 1]) }]; };
const V = (s) => s.split(' ').map((x) => [x]);
const child = [
  sing(6, ANSWER.map(([b, m, d]) => [b - 12, m, d]).slice(0, 9), [['mm'], ['oo'], ['oo'], ['oo'], ['oo', .92], ['oo'], ['oo'], ['mm'], ['mm', .8]], .42), // joins in, half to itself
  sing(10, MOTIF, [['oo'], ['oo'], ['ah'], ['oh'], ['oo', .93], ['oh'], ['oo'], ['oo'], ['oo', .86]], .62),
  sing(14, ANSWER.slice(0, 9), [['oo'], ['ah'], ['ah'], ['oh'], ['ah', .93], ['oh'], ['oh'], ['oo'], ['oo', .95]], .7),
  sing(26, [[0, 62, 2], [2, 70, 1], [3, 67, 1], [4, 69, 1.9]], V('mm mm mm mm mm'), .3),
];
// ---- bars 18-25: the whole church, 'Sancte Nicolae'
const SOP = [[0, 69, 2, 'sanc'], [2, 74, 1, 'te'], [3, 77, 2, 'ni'], [5, 76, 1, 'co'], [6, 74, 1, 'la'], [7, 70, 1, 'a'], [8, 74, 1, 'e'], [9, 74, 1, 'sanc'], [10, 73, 1.9, 'a'],
  [12, 74, 2, 'sanc'], [14, 77, 1, 'te'], [15, 79, 2, 'ni'], [17, 77, 1, 'co'], [18, 76, 2, 'la'], [20, 73, 1, 'a'], [21, 69, 2.6, 'e']];
const LOW = { // per bar: bass, tenor, alto
  B: [50, 46, 43, 45, 46, 43, 45, 45], T: [57, 53, 55, 52, 53, 58, 55, 52], A: [65, 62, 58, 64, 62, 63, 64, 61] };
const SYL = [['sanc', 'te'], ['ni', 'co'], ['la', 'e'], ['sanc', null], ['sanc', 'te'], ['ni', 'co'], ['la', null], ['e', null]];
const dyn = [.5, .56, .56, .6, .68, .82, .92, .7];
const part = (row) => row.flatMap((m, k) => { const [a, b] = SYL[k], v = dyn[k]; return b ? [[at(18 + k), m, 1.95, v, { syl: a }], [at(18 + k, 2), m, 1, v * .92, { syl: b, from: m }]] : [[at(18 + k), m, k === 7 ? 2.6 : 2.95, v, { syl: a, ...(k === 7 ? { vel2: .12, rel: 1.4 } : k === 6 ? { vel2: 1 } : {}) }]]; });
const sop = SOP.map(([b, m, d, syl], i) => [at(18, b), m, d, dyn[Math.floor(b / 3)] * 1.02, { syl, ...(i === SOP.length - 1 ? { vel2: .12, rel: 1.4 } : {}), ...(syl === 'a' ? { from: SOP[i - 1][1] } : {}) }]);
// ---- strings
const pad = (bar, k, vel, d = 3, o) => H[k][1].map((m) => [at(bar), m, d + .15, vel, o]);
const LOWS = [38, 43, 45, 38, 41, 46, 48, 41]; // basses, bars 10-17
const vio = [[0, 81, 2], [2, 86, 1], [3, 89, 2], [5, 88, 1], [6, 86, 1], [7, 82, 1], [8, 86, 1], [9, 86, 1], [10, 85, 2], [12, 86, 2], [14, 89, 1], [15, 91, 2], [17, 89, 1], [18, 88, 2], [20, 85, 1], [21, 81, 2.6]];
export default {
  name: 'title', bpm: BPM, beatsPerBar: 3, bars: 36, loop: true, levels: { full: -19 }, eq: { full: [['hs', 4500, .7, 3], ['peak', 320, .8, -1.5]] }, wet: 1.05, hall: { low: 5.2, mid: 4.2, high: 1.7 }, quality: 4,
  chords: [[0, 'Dm'], ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [2, 10].map((s) => [at(s + k), ['Dm', 'Gm', 'A7', 'Dm', 'F', 'Bb', 'C7', 'F'][k]])), ...['Dm', 'Bb', 'Gm', 'A', 'Bb', 'Eb', 'A7', 'A'].map((c, k) => [at(18 + k), c]), [at(26), 'Dm'], [at(27), 'Gm'], [at(28), 'A7'], [at(29), 'Dm'], [at(30), 'Dm'], [at(32), 'A7'], [at(34), 'Dm']].sort((a, b) => a[0] - b[0]),
  stems: { full: [
    { inst: 'windup', gain: .95, pan: .12, rev: .16, human: 0, notes: [[.35, 60, 3.9, .8, { turns: 3 }]] },
    { inst: 'musicBox', gain: .62, pan: .06, rev: .3, human: .003, notes: box },
    { inst: 'musicBox', gain: .5, pan: -.12, rev: .3, human: .003, notes: boxLow },
    { inst: 'musicBox', gain: .5, pan: .3, rev: .6, human: .004, notes: spark },
    { inst: 'treble', gain: .43, pan: -.05, rev: .75, human: 0, notes: child },
    { inst: 'harp', gain: .42, pan: .35, rev: .4, notes: [10, 11, 12, 13, 14, 15, 16, 17].flatMap((b, k) => { const [r, c] = H[k], v = [LOWS[k], r, ...c, c[1] + 12]; return [0, 1, 2, 3, 4, 3].map((p, i) => [at(b, i * .5), v[p === 0 ? 0 : p], 1.5, (.42 + .02 * k) * (i ? .72 : 1)]); })
      .concat([18, 19, 20, 21, 22, 23, 24].flatMap((b, k) => [0, 1, 2, 3, 4, 5].map((i) => [at(b, i * .5), [LOW.B[k], LOW.T[k], LOW.A[k], LOW.T[k] + 12, LOW.A[k] + 12, LOW.T[k] + 12][i], 1.5, .5 + .04 * k]))) },
    // the ground: always there, hardly moving
    { inst: 'basses', gain: .8, pan: .25, rev: .3, notes: [[at(34), 38, 9.5, .3, { att: 3, rel: 1.2, seed: 1 }], [at(1), 38, 12.4, .3, { att: 1, rel: 1.4, seed: 2 }], [at(5), 38, 3.2, .27, { att: 1.2, rel: .8, seed: 3 }], [at(6), 41, 3.1, .27, { att: .5 }], [at(7), 34, 3.1, .29, { att: .5 }], [at(8), 36, 3.1, .31, { att: .5 }], [at(9), 41, 2, .3, { att: .5 }], [at(9, 2), 33, 1.1, .32, { att: .3 }],
      ...LOWS.map((m, k) => [at(10 + k), m, 3.1, .42 + .015 * k]), ...LOW.B.map((m, k) => [at(18 + k), m - (m > 43 ? 12 : 0), k === 7 ? 3.6 : 3.1, dyn[k] * .95, k === 7 ? { vel2: .2, rel: 1.6 } : {}]), [at(26), 38, 9.3, .24, { att: 1.4, rel: 2 }]] },
    { inst: 'cellos', gain: .7, pan: .3, rev: .35, notes: [[at(34), 45, 9.5, .22, { att: 3.5, rel: 1.2 }], [at(1), 45, 12.4, .22, { att: 1.5, rel: 1.5 }], [at(5), 45, 3.1, .2, { att: 1, rel: .8 }], [at(6), 48, 3.1, .22, { att: .6 }], [at(7), 46, 3.1, .23, { att: .6 }], [at(8), 48, 3.1, .25, { att: .6 }], [at(9), 53, 2, .25, { att: .6 }], [at(9, 2), 45, 1.1, .26, { att: .3 }],
      ...H.map(([m], k) => [at(10 + k), m, 3.1, .36 + .02 * k]), ...LOW.B.map((m, k) => [at(18 + k), m, k === 7 ? 3.4 : 3.1, dyn[k], k === 7 ? { vel2: .15, rel: 1.6 } : {}])] },
    { inst: 'violas', gain: .52, pan: .12, rev: .45, notes: [...[6, 7, 8, 9].map((b, i) => [at(b), [57, 58, 58, 57][i], 3.1, .22, { att: .7 }]), ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => pad(10 + k, k, .27 + .014 * k, 3, { att: .45 }).slice(0, 2)), ...LOW.T.map((m, k) => [at(18 + k), m, k === 7 ? 3.2 : 3.1, dyn[k] * .85, k === 7 ? { vel2: .15, rel: 1.6 } : {}])] },
    { inst: 'violins', gain: .72, pan: -.35, rev: .5, notes: [...[14, 15, 16, 17].map((b, i) => [at(b), [69, 70, 70, 69][i], 3.1, .24 + .03 * i, { att: .6 }]), ...vio.map(([b, m, d], i) => [at(18, b), m, d + .08, dyn[Math.floor(b / 3)] * .9, i === vio.length - 1 ? { vel2: .1, rel: 1.6 } : i && vio[i - 1][0] % 3 !== 2 ? { from: vio[i - 1][1] } : {}])] },
    { inst: 'choirWomen', gain: .46, pan: -.1, rev: .7, notes: [[at(8), 64, 3.1, .2, { syl: 'u', att: .9 }], [at(8), 67, 3.1, .18, { syl: 'u', att: .9 }], [at(9), 65, 2, .2, { syl: 'u', att: .6 }], [at(9, 2), 64, 1.1, .2, { syl: 'u', from: 65 }], ...[14, 15, 16, 17].flatMap((b, i) => [[at(b), [65, 65, 64, 65][i], b === 17 ? 2 : 3.1, .3 + .04 * i, { syl: 'u', att: .5 }], ...(b === 17 ? [[at(17, 2), 64, 1.05, .42, { syl: 'u', from: 65 }]] : []), [at(b), [69, 70, 70, 69][i], 3.1, .27 + .04 * i, { syl: 'u', att: .5 }]])] },
    { inst: 'choirS', gain: .62, pan: -.3, rev: .65, notes: sop }, { inst: 'choirA', gain: .8, pan: .25, rev: .65, notes: part(LOW.A) },
    { inst: 'choirT', gain: .85, pan: -.15, rev: .65, notes: part(LOW.T) }, { inst: 'choirB', gain: .95, pan: .15, rev: .6, notes: part(LOW.B) },
    { inst: 'organ', gain: .4, pan: 0, rev: .6, notes: LOW.B.map((m, k) => [at(18 + k), m - 12 < 31 ? m : m - 12, k === 7 ? 2.4 : 3.02, dyn[k] * .8, { stops: 'pedal' }]).concat([22, 23, 24].flatMap((b, i) => [LOW.T[4 + i], LOW.A[4 + i]].map((m) => [at(b), m, 3, .5 + .1 * i, { stops: 'flutes' }]))) },
    { inst: 'horn', gain: .52, pan: -.4, rev: .6, notes: [[at(22), 58, 3, .45], [at(23), 63, 3, .62], [at(24), 61, 2.9, .7, { cresc: .5 }], [at(22), 53, 3, .45], [at(23), 55, 3, .6], [at(24), 57, 2.9, .7, { cresc: .5 }]] },
    { inst: 'timpani', gain: .9, pan: .1, rev: .4, notes: [[at(18), 38, 1, .5], [at(20), 43, 1, .45], [at(21), 45, 3, .45, { roll: true, from: .15 }], [at(22), 46, 1, .6], [at(23), 43, 1, .72], [at(24), 45, 3, .85, { roll: true, from: .3 }], [at(25), 45, 1, .8]] },
    { inst: 'cymbal', gain: .5, pan: .2, rev: .5, notes: [[at(22), 60, 3, .5, { kind: 'swell' }], [at(23), 60, 6, .6, { kind: 'swell' }]] },
    { inst: 'sleighBell', gain: .4, pan: .4, rev: .4, notes: [...Array(24)].map((_, i) => [at(18, i), 72, .5, (i % 3 ? .3 : .5) + .012 * i]).filter((n) => n[0] < at(25, 1)) },
    { inst: 'churchBell', gain: .7, pan: -.35, rev: .85, notes: [[0, 50, 6, .56], [at(18), 50, 6, .55], [at(22), 46, 6, .5], [at(25), 45, 6, .62], [at(34), 38, 6, .3]] },
    { inst: 'glassHarp', gain: .3, pan: .2, rev: .8, notes: [[at(6), 81, 5.5, .35], [at(8), 84, 5, .3], [at(26), 81, 8, .3], [at(30), 86, 5.6, .26, { attack: 2 }], [at(32), 85, 6, .24, { attack: 1.2 }]] },
  ] },
};
