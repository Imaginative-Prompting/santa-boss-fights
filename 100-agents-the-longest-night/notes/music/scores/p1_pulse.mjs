// P1 PULSE stem: sleigh bells, timpani, taiko, rims, bass drum, snare, anvil, cymbals, tamtam. Owned by S74 (split out of p1.mjs).
// at(bar, eighth) -> beat; H[bar*2 + half] = {sym, bass, pcs}; near(pc, lo) = lowest midi of that pitch class from lo up
//
//   A  0-7   a sleigh far away, one drum             A' 8-15  the drum starts to walk
//   B  16-31 broad, under the hymn, then heavier     C  32-47 a heart, a clock, bells coming closer
//   D  48-63 the giant dances: 6/8 stomp, every 4th bar three against two       E  64-71 three-four, climbing, STOP, three knocks, again
const cat = (...a) => a.flat();
// one bar = 12 sixteenths:  X accent   x strong   o soft   . ghost   - rest
const LEVEL = { X: 1, x: 0.8, o: 0.55, '.': 0.32 };

export const makePulse = ({ at, each, near, H }) => {
  const line = (b, pat, midi, v, dur = 0.5) => { const p = pat.replace(/[ |]/g, ''), o = []; for (let i = 0; i < 12; i++) if (LEVEL[p[i]]) o.push([at(b, i / 2), midi, dur, Math.min(1, v * LEVEL[p[i]])]); return o; };
  const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
  const sec = (b) => (b < 8 ? 'A' : b < 16 ? 'A2' : b < 32 ? 'B' : b < 48 ? 'C' : b < 64 ? 'D' : 'E');
  const hemi = (b) => sec(b) === 'D' && b % 4 === 3;

  // ---- the sleigh: a trot (long short long short), so you always hear him coming
  const bells = each(0, 72, (b) => {
    const s = sec(b);
    if (b === 71) return line(b, 'X--- --------', 84, 0.9, 0.5);
    if (s === 'A') return line(b, 'x---o-x---o-', 84, lerp(0.42, 0.62, b / 7), 0.22);
    if (s === 'A2') return line(b, 'X-.-o-x-.-o-', 84, 0.6, 0.22);
    if (s === 'B') return line(b, b < 24 ? 'X---o-x---o-' : 'X-o-o-x-o-o-', 84, b < 24 ? 0.56 : 0.66, 0.22);
    if (s === 'C') return b >= 46 ? line(b, 'X-o-x-X-o-x-', 84, 0.5 + (b - 46) * 0.2, 0.22) : line(b, b < 40 ? 'x-----o-----' : 'x---.-o---.-', 84, lerp(0.34, 0.56, (b - 34) / 12), 0.22);
    if (s === 'D') return line(b, hemi(b) ? 'X-o-X-o-X-o-' : 'X-o-x-X-o-x-', 84, 0.84, 0.25);
    return line(b, b < 67 ? 'X---o---o---' : 'X-o-x-o-x-o-', 84, lerp(0.5, 0.9, (b - 64) / 6), 0.22);
  });

  // ---- three sizes of taiko
  const big = each(0, 72, (b) => { // the one you feel
    const s = sec(b), v = (p, x) => line(b, p, 38, x, 1);
    if (b === 71) return v('X-----------', 1);
    if (s === 'A') return b === 7 ? [] : b % 4 === 0 ? v('X-----------', b ? 0.82 : 1) : b % 2 === 0 ? v('x-----------', 0.62) : [];
    if (s === 'A2') return b === 15 ? v('X-----------', 0.8) : v(b % 2 ? 'X---------o-' : 'X-----------', 0.76);
    if (s === 'B') return b === 31 ? v('X--------xxX', 0.95) : b < 24 ? v(b % 2 ? 'X---------o-' : 'X-----------', 0.82) : v(b % 2 ? 'X-----x---o-' : 'X-----x-----', 0.92);
    if (s === 'C') return b >= 46 ? [] : v('x-o---------', lerp(0.40, 0.58, (b - 36) / 10)); // lub-dub
    if (s === 'D') return v(hemi(b) ? 'X---X---X---' : b % 2 ? 'X-----X---o-' : 'X-----x-----', 1);
    return v(b < 66 ? 'X-----------' : b < 68 ? 'X---o---o---' : b === 70 ? 'X---X---X-X-' : 'X---x---x---', lerp(0.72, 1, (b - 64) / 5));
  });
  const mid = each(0, 72, (b) => {
    const s = sec(b), v = (p, x) => line(b, p, 43, x, 1);
    if (b === 71) return [...v('X-----------', 0.95), [at(71, 3), 43, 1, 0.66], [at(71, 4), 43, 1, 0.8], [at(71, 5), 43, 1, 0.98]];
    if (s === 'A') return b === 7 ? v('------o-x-X-', 0.78) : b % 2 ? v('------o---x-', 0.58) : [];
    if (s === 'A2') return b === 15 ? v('----o-x-x-X-', 0.86) : v(b % 4 === 3 ? '------x-o-x-' : '------x---o-', 0.64);
    if (s === 'B') return b === 23 ? v('------X-o-X-', 0.86) : b === 31 ? v('------XxX---', 0.95) : b < 24 ? v(b === 19 ? '------x-o-x-' : '------x-----', 0.62) : v(b === 27 ? '----o-X-x-X-' : '----o-----x-', 0.72);
    if (s === 'C') return b === 47 ? v('X---x---x-xX', 0.78) : [];
    if (s === 'D') return v(b === 55 || b === 63 ? '--x---x-xXxX' : hemi(b) ? '--x---x---x-' : '----o-----X-', 0.8);
    return v(b < 66 ? '----o---o---' : b < 69 ? '--.-x-.-x-o-' : '--o-X-o-X-xX', lerp(0.55, 0.95, (b - 64) / 6));
  });
  const small = each(0, 72, (b) => {
    const s = sec(b), v = (p, x) => line(b, p, 50, x, 1);
    if (b === 71) return [[at(71, 4), 50, 1, 0.55], [at(71, 5), 50, 1, 0.72], [at(71, 5.5), 50, 1, 0.8]];
    if (s === 'A') return b === 7 ? v('---------o-x', 0.62) : [];
    if (s === 'A2') return b === 15 ? v('-------oxoxX', 0.75) : b % 4 === 3 ? v('-------.-o.o', 0.55) : [];
    if (s === 'B') return b === 23 ? v('---------oxX', 0.74) : b === 31 ? v('--xXx-------', 0.9) : b >= 24 ? v(b === 27 ? '--.----o-oxo' : '--.-----.-.-', 0.6) : [];
    if (s === 'C') return b === 47 ? v('------o-oxXX', 0.8) : [];
    if (s === 'D') return v(b === 55 || b === 63 ? '--xx--xxXxXX' : hemi(b) ? '--xo--xo--xo' : b % 4 === 2 ? '--o-x---o-xx' : '--o-----o-.-', 0.66);
    return b < 68 ? [] : b < 70 ? v('--.o-.o.-.oo', lerp(0.55, 0.8, b - 68)) : v('oooxoooxxxXX', 0.86);
  });
  // ---- wood: the rims, and in the hush a clock on the workshop wall
  const rims = each(0, 71, (b) => {
    const s = sec(b), v = (p, x) => line(b, p, 60, x, 0.2);
    if (s === 'A') return b >= 4 && b < 7 ? v('--.-----.---', 0.6) : [];
    if (s === 'A2') return b === 15 ? [] : v('--o-.---o-.-', 0.5);
    if (s === 'B') return b >= 24 && b !== 31 ? v('--o-o---o-o-', 0.46) : [];
    if (s === 'C') return b < 46 ? v(b % 2 ? '------o-----' : 'x-----------', 0.34) : [];
    if (s === 'D') return v(hemi(b) ? 'X-..x-..x-..' : '--x-x---x-x-', 0.55);
    return v(b < 67 ? '--o---o---o-' : 'x-o-x-o-x-o-', lerp(0.42, 0.7, (b - 64) / 6));
  });

  // ---- timpani follow the harmony
  const timpani = each(0, 72, (b) => {
    const a = near(H[b * 2].bass, 38), c = near(H[b * 2 + 1].bass, 38), f = a >= 43 ? a - 5 : a + 7, s = sec(b), t = (list) => list.map(([e, m, d, v]) => [at(b, e), m, d, v]);
    if (b === 71) return t([[0, 45, 0.4, 1], [3, 45, 0.4, 0.68], [4, 45, 0.4, 0.8], [5, 45, 0.4, 0.96]]);
    if (s === 'E') return b === 70 ? t([[0, 45, 0.5, 0.95]]) : t([[0, 45, 0.7, lerp(0.55, 0.95, (b - 64) / 6)], [2, 45, 0.4, lerp(0.38, 0.75, (b - 64) / 6)], [4, 45, 0.4, lerp(0.42, 0.85, (b - 64) / 6)], ...(b >= 67 ? [[5, 45, 0.3, lerp(0.4, 0.7, (b - 67) / 3)]] : [])]);
    if (s === 'D') return hemi(b) ? t([[0, a, 0.7, 1], [2, a, 0.7, 0.9], [4, c, 0.7, 0.96]]) : t([[0, a, 0.8, 0.96], [2, a, 0.3, 0.5], [3, c, 0.8, 0.84], [5, b % 2 ? f : c, 0.3, 0.64]]);
    if (s === 'C') return b % 4 === 0 && b < 44 ? t([[0, a, 1.2, 0.36]]) : [];
    if (s === 'B') return b === 31 ? t([[0, a, 0.8, 0.9], [3, c, 0.5, 0.7], [4, c, 0.4, 0.75], [5, c, 0.4, 0.85]]) : t([[0, a, 1.2, b < 24 ? 0.72 : 0.84], ...(b % 2 ? [[3, c, 0.5, 0.52], [5, c, 0.4, 0.6]] : b >= 24 ? [[3, c, 0.6, 0.55]] : [])]);
    if (b === 7) return t([[0, a, 0.8, 0.6], [3, 45, 0.4, 0.6], [4, 45, 0.4, 0.72], [5, 45, 0.4, 0.86]]);
    return t([[0, a, 1.1, b % 4 === 0 ? 0.88 : 0.62], ...(b % 4 === 3 ? [[3, a, 0.4, 0.55], [5, a, 0.4, 0.68]] : b % 2 ? [[5, a, 0.5, 0.46]] : [])]);
  });
  const timpRolls = [[at(15), 45, 2.9, 0.66, { roll: true }], [at(45), 45, 8.9, 0.85, { roll: true, from: 0.04 }], [at(70, 1), 45, 2.4, 1, { roll: true, from: 0.45 }]];

  const D = [...Array(16).keys()].map((i) => 48 + i);
  return [
    { inst: 'sleighBell', gain: 0.92, pan: -0.28, rev: 0.25, human: 0.004, notes: bells },
    { inst: 'timpani', gain: 0.7, pan: 0.12, rev: 0.3, human: 0.002, opts: { hard: true }, notes: cat(timpani, timpRolls) },
    { inst: 'taiko', gain: 0.92, pan: 0, rev: 0.3, human: 0.002, notes: big },
    { inst: 'taiko', gain: 0.74, pan: 0.22, rev: 0.3, human: 0.003, notes: mid },
    { inst: 'taiko', gain: 0.6, pan: -0.25, rev: 0.32, human: 0.003, notes: small },
    { inst: 'taikoRim', gain: 1.15, pan: 0.38, rev: 0.35, human: 0.003, notes: rims },
    { inst: 'bassDrum', gain: 0.75, pan: 0, rev: 0.35, human: 0, notes: cat([[0, 1], [4, 0.6], [8, 0.8], [12, 0.55], [16, 0.95], [20, 0.65], [24, 0.95], [28, 0.7], [32, 0.4], [64, 0.85], [66, 0.7], [68, 0.8], [69, 0.7], [70, 0.9], [71, 1]].map(([b, v]) => [at(b), 28, 2, v]),
      D.map((b) => [at(b), 28, 2, b % 4 ? 0.8 : 1]), D.filter(hemi).flatMap((b) => [[at(b, 2), 28, 1, 0.7], [at(b, 4), 28, 1, 0.8]])) },
    { inst: 'snare', gain: 0.72, pan: -0.12, rev: 0.4, human: 0.002, notes: cat(D.flatMap((b) => line(b, hemi(b) ? 'X-ooX-ooX-oo' : b % 2 ? '--o-x---o-xo' : '--o-x---o-x-', 60, 0.62, 0.15)),
      [[at(23), 60, 2.95, 0.42, { roll: true }], [at(46), 60, 5.95, 0.8, { roll: true, from: 0.05 }], [at(69), 60, 5.9, 0.95, { roll: true, from: 0.12 }]]) },
    { inst: 'anvil', gain: 0.4, pan: 0.45, rev: 0.45, human: 0.002, notes: cat(D.flatMap((b) => (hemi(b) ? line(b, 'X---x---x---', 74, 0.72) : cat(line(b, '------X-----', 74, 0.7), b % 2 ? line(b, '----------o-', 81, 0.7) : []))), [68, 69, 70].flatMap((b) => line(b, 'X---x---x---', 74, 0.45 + (b - 68) * 0.13)), [[at(71), 69, 0.8, 0.85]]) },
    { inst: 'crash', gain: 0.62, pan: -0.2, rev: 0.4, human: 0, notes: [[0, 0.85], [16, 0.66], [24, 0.58], [48, 1], [52, 0.5], [56, 0.85], [60, 0.55], [64, 0.6], [71, 0.95]].map(([b, v]) => [at(b), 60, b === 71 ? 1.2 : 3, v]) },
    { inst: 'cymbalSwell', gain: 0.46, pan: 0.15, rev: 0.35, human: 0, notes: [[at(6), 60, 6, 0.38], [at(14), 60, 6, 0.6], [at(22, 3), 60, 4.5, 0.45], [at(45), 60, 9, 0.88], [at(54), 60, 6, 0.6], [at(68), 60, 9, 0.92]] },
    { inst: 'tamtam', gain: 0.42, pan: 0.2, rev: 0.5, human: 0, notes: [[at(0), 36, 6, 0.75], [at(32), 36, 6, 0.34], [at(48), 36, 6, 0.9]] },
  ];
};
