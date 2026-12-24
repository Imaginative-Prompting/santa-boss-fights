// The elves sing for you, phase 2. A children's descant on the harmony of p2.mjs, same length, silent when they are afraid.
// The crowd whispers 'malus aut bonus'. They answer: bonus.
const at = (b, e = 0) => b * 4 + e * 0.5;
const W = 'non es so lus lux in nok te sur ge sur ge'.split(' ');
// [bar, eighth, eighths, midi, second voice or 0, syllable?]
const A1 = [[8, 0, 8, 81, 0], [9, 0, 3, 82, 0], [9, 3, 5, 81, 0], [10, 0, 3, 77, 0], [10, 3, 5, 76, 0], [11, 0, 8, 74, 0]];
const A2 = [[12, 0, 8, 81, 0], [13, 0, 3, 79, 0], [13, 3, 5, 81, 0], [14, 0, 3, 86, 0], [14, 3, 5, 85, 0], [15, 0, 8, 86, 0], [16, 0, 8, 85, 0], [17, 0, 3, 87, 0], [17, 3, 5, 85, 0], [18, 0, 3, 86, 0], [18, 3, 5, 85, 0], [19, 0, 3, 86, 0], [19, 3, 3, 81, 0], [19, 6, 2, 82, 0]];
const B = [[20, 0, 6, 81, 77], [20, 6, 2, 82, 77], [21, 0, 3, 82, 79], [21, 3, 5, 81, 77], [22, 0, 6, 84, 80], [22, 6, 2, 85, 80], [23, 0, 3, 85, 82], [23, 3, 5, 84, 80], [24, 0, 6, 87, 83], [24, 6, 2, 88, 83], [25, 0, 3, 88, 85], [25, 3, 5, 87, 83], [26, 0, 8, 88, 83], [27, 0, 4, 88, 81], [27, 4, 4, 85, 81]];
const HUSH = [[30, 4, 2, 82, 0, 'bo'], [30, 6, 8, 81, 0, 'nus'], [32, 4, 2, 77, 0, 'bo'], [32, 6, 8, 76, 0, 'nus'], [34, 0, 8, 86, 77, 'bo'], [35, 0, 4, 86, 81, 'nus'], [35, 4, 4, 85, 81, 'bo']];
const D = [[36, 0, 8, 86, 81], [37, 0, 3, 87, 82], [37, 3, 5, 86, 81], [38, 0, 3, 86, 82], [38, 3, 5, 85, 81], [39, 0, 3, 86, 81], [39, 3, 5, 88, 84], [40, 0, 3, 89, 82], [40, 3, 3, 89, 81], [40, 6, 2, 88, 84], [41, 0, 3, 86, 82], [41, 3, 5, 89, 86], [42, 0, 3, 87, 82], [42, 3, 3, 86, 82], [42, 6, 2, 85, 82], [43, 0, 4, 86, 81], [43, 4, 4, 85, 81]];
const one = [], two = [];
function put(list, vel, end = vel, opts = {}) {
  let k = 0; for (const [b, e, l, m, m2, syl] of list) {
    const v = vel + (end - vel) * k / Math.max(1, list.length - 1), o = { syl: syl || W[k % W.length], ...opts }; k++;
    one.push([at(b, e), m, l * 0.5 * 0.97, v, o]); if (m2) two.push([at(b, e), m2, l * 0.5 * 0.97, v * 0.85, o]);
  }
}
put(A1, 0.42, 0.55); put(A2, 0.75, 0.85); put(B, 0.7, 0.95); put(HUSH, 0.4, 0.6, { att: 0.12, rel: 0.4 }); put(D, 0.95, 1);
const kid = { tract: 1.17, vib: 0.3, breath: 0.4, n: 7, bright: 0.9, width: 0.7 };
export default {
  name: 'p2_elves', bpm: 150, beatsPerBar: 4, bars: 48, loop: true, mono: true, levels: { full: -21.5 }, wet: 1.15,
  eq: { full: [['hp', 260, 0.7, 0], ['hs', 5200, 0.7, 3]] }, chords: [[0, 'Dm']],
  stems: { full: [
    { inst: 'choirS', gain: 0.8, pan: -0.45, rev: 0.7, human: 0.012, opts: { ...kid }, notes: one },
    { inst: 'choirS', gain: 0.7, pan: 0.5, rev: 0.75, human: 0.016, opts: { ...kid, tract: 1.23 }, notes: one.map(([t, m, d, v, o]) => [t + 0.02, m, d, v * 0.92, o]) },
    { inst: 'choirS', gain: 0.6, pan: 0.05, rev: 0.65, human: 0.012, opts: { ...kid, tract: 1.12 }, notes: two },
  ] },
};
