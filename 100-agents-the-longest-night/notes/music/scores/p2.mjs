// PHASE 2 - "The Coal Burns"
// 4/4, 150 bpm, 48 bars (76.8 s), one eighth = 0.200 s, accents 3+3+2. D minor with the phrygian Eb.
// FORM  bars 0-3 ignition | 4-11 A1 low brass has the motif | 12-19 A2 full choir | 20-27 B motif climbs in minor thirds
//       28-35 C sudden hush: music box, women, then the build | 36-43 D everything | 44-47 four bars of hammer blows, back to 0
// STEMS base = always on | pulse = sleigh bells, hammers, drums, running violas | choir = choir + organ | high = brass, violins, bells
//
// LYRICS (ours): motif, 9 notes = CAR-BO AR-DET IN COR-DE ME-O (the coal burns in my heart)
//   chant = MA-LUS AUT BO-NUS SIS, SCRIP-TUM EST NO-MEN TU-UM (be you naughty or nice, your name is written)
//   climax answer = NON DOR-MIT MA-LUS, NON DOR-MIT RE-US   hammers = IGNIS REX, CINIS REX, CARBO REX VENIT
// Motif "The Longest Night":  D A Bb | G A | F E C# | D   as 3+3+2 | 3+5 | 3+3+2 | 8

const q = 0.5;                                   // one eighth, in beats
const at = (bar, e = 0) => bar * 4 + e * q;      // bar + eighth -> beat
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// small repeatable "human" jitter
let seed = 7171;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const hv = (v, a = 0.05) => clamp(v + (rnd() - 0.5) * 2 * a, 0.05, 1);
const ht = (b, a = 0.012) => Math.max(0, b + (rnd() - 0.5) * 2 * a);

// ---------------------------------------------------------------- harmony
const D = 2, Eb = 3, E = 4, F = 5, Gb = 6, G = 7, Ab = 8, A = 9, Bb = 10, B = 11, C = 0, Db = 1;
const TYPES = { min: [0, 3, 7], maj: [0, 4, 7], dom: [0, 4, 7, 10], dom9: [0, 4, 7, 10, 13], dim7: [0, 3, 6, 9], sus: [0, 5, 7] };
// bar -> [[length in eighths, root, type, bass?], ...]
const dm8 = [[8, D, 'min']];
const phr = [[3, Eb, 'maj'], [5, D, 'min']];
const cad = [[3, Bb, 'maj'], [5, A, 'dom']];
const HARM = [
  /* 0 ignition */ dm8, dm8, [[8, Eb, 'maj', D]], [[3, D, 'min'], [5, A, 'dom9']],
  /* 4 A1 */ dm8, phr, cad, dm8, dm8, phr, cad, dm8,
  /* 12 A2 */ [[6, D, 'min'], [2, Bb, 'maj', D]], phr, cad, dm8, [[6, Bb, 'min'], [2, Gb, 'maj', Bb]], [[3, B, 'maj'], [5, Bb, 'min']], cad, [[3, D, 'min'], [3, D, 'min', F], [2, G, 'min']],
  /* 20 B */ [[6, D, 'min'], [2, Bb, 'maj', D]], [[3, G, 'min'], [5, D, 'min']], [[6, F, 'min'], [2, Db, 'maj', F]], [[3, Bb, 'min'], [5, F, 'min']],
  [[6, Ab, 'min'], [2, E, 'maj', Ab]], [[3, Db, 'min'], [5, Ab, 'min']], [[8, E, 'dom9']], [[8, A, 'dom9']],
  /* 28 C */ dm8, [[4, D, 'min'], [4, Bb, 'maj', D]], [[6, Eb, 'maj', D], [2, D, 'min']], dm8, [[6, Bb, 'maj', D], [2, A, 'dom', C + 1]], [[8, A, 'dom', C + 1]], [[8, Bb, 'maj']], [[4, A, 'sus'], [4, A, 'dom9']],
  /* 36 D */ [[6, D, 'min'], [2, G, 'min']], [[3, Eb, 'maj'], [5, D, 'min', A]], cad, [[3, D, 'min'], [3, C, 'maj'], [2, C, 'maj', E]],
  [[3, Bb, 'maj'], [3, F, 'maj', A], [2, C, 'maj', G]], [[3, G, 'min'], [5, D, 'min', A]], [[3, Eb, 'maj', G], [3, Bb, 'maj', F], [2, E, 'dim7']], [[4, A, 'sus'], [4, A, 'dom9']],
  /* 44 hammers */ [[3, D, 'min'], [3, Eb, 'maj'], [2, D, 'min']], [[3, F, 'min'], [3, Gb, 'maj'], [2, F, 'min']], [[3, Ab, 'min'], [3, A, 'maj'], [2, Ab, 'min']], [[8, A, 'dom9']],
];
// flat list of segments
const SEG = [];
HARM.forEach((bar, b) => { let e = 0; for (const [len, root, type, bass] of bar) { SEG.push({ bar: b, e, len, root, type, bass: bass ?? root, pcs: TYPES[type].map((i) => (root + i) % 12) }); e += len; } });
const segAt = (bar, e) => SEG.find((s) => s.bar === bar && e >= s.e && e < s.e + s.len);
const pcIn = (pc, lo) => { let m = lo - (lo % 12) + pc; while (m < lo) m += 12; return m; };          // lowest midi >= lo with that pitch class
const below = (m, pcs, minGap = 3) => { for (let k = m - minGap; k > 20; k--) if (pcs.includes(((k % 12) + 12) % 12)) return k; return m - 12; };
const isMajor3 = (type) => type === 'maj' || type === 'dom' || type === 'dom9';

// ---------------------------------------------------------------- melody (written at D4 = 62)
// [bar, eighth, length in eighths, midi]
const motif = (bar, tr = 0) => [[bar, 0, 3, 62 + tr], [bar, 3, 3, 69 + tr], [bar, 6, 2, 70 + tr], [bar + 1, 0, 3, 67 + tr], [bar + 1, 3, 5, 69 + tr],
  [bar + 2, 0, 3, 65 + tr], [bar + 2, 3, 3, 64 + tr], [bar + 2, 6, 2, 61 + tr], [bar + 3, 0, 8, 62 + tr]];
const head = (bar, tr = 0) => motif(bar, tr).slice(0, 5);
const tail = (bar, tr = 0) => motif(bar - 2, tr).slice(5);
const A2mel = [...motif(12), ...head(16, -4), ...tail(18)];
const Bmel = [...head(20), ...head(22, 3), ...head(24, 6), [26, 0, 3, 68], [26, 3, 3, 71], [26, 6, 2, 74], [27, 0, 3, 73], [27, 3, 3, 76], [27, 6, 2, 79]];
const Bhigh = Bmel;                              // stays in the written octave: D4 climbs to G5 over eight bars
const Dmel = [...motif(36), [40, 0, 3, 65], [40, 3, 3, 69], [40, 6, 2, 67], [41, 0, 3, 70], [41, 3, 5, 69], [42, 0, 3, 67], [42, 3, 3, 65], [42, 6, 2, 64], [43, 0, 4, 62], [43, 4, 4, 61]];
const Tmel = [[44, 0, 3, 74], [44, 3, 3, 75], [44, 6, 2, 74], [45, 0, 3, 77], [45, 3, 3, 78], [45, 6, 2, 77], [46, 0, 3, 80], [46, 3, 3, 81], [46, 6, 2, 80], [47, 0, 3, 81], [47, 3, 1, 81]];
const mel = (list, tr, vel, legato = 0.96) => list.map(([b, e, l, m]) => [at(b, e), m + tr, l * q * legato, hv(vel, 0.03)]);

// ---------------------------------------------------------------- tracks
const T = {};
const add = (id, ...notes) => { (T[id] ||= []).push(...notes); };

// === BASE: the engine in the cellar. Eighths, root-fifth-octave with the phrygian scratch on 6.
for (let b = 0; b < 48; b++) {
  const hush = b >= 28 && b < 33;
  if (b === 0) continue;                                      // ignition: only the blow and its echo
  if (b >= 44) continue;                                      // hammers written below
  for (let e = 0; e < 8; e++) {
    const s = segAt(b, e), r = pcIn(s.bass, 36);
    const fifth = pcIn((s.root + (s.type === 'dim7' ? 6 : 7)) % 12, r + 1), oct = r + 12;
    const nb = oct + (s.type === 'min' ? 1 : 2);
    const pat = [r, fifth, oct, r, fifth, nb, oct, fifth];
    const acc = e === 0 ? 1 : e === 3 || e === 6 ? 0.9 : 0.62;
    const grow = b < 4 ? 0.55 + b * 0.12 : b >= 36 ? 0.95 : b >= 33 ? 0.6 + (b - 33) * 0.12 : 0.84;
    if (hush) { if (e % 4 === 0) add('cellosPizz', [ht(at(b, e)), r + 12, 0.9, hv(0.5)]); continue; }
    add('cellos', [ht(at(b, e)), pat[e] + (b >= 12 ? 12 : 0) - (pat[e] + 12 > 60 ? 12 : 0), 0.42, hv(acc * grow)]);
    if (e === 0 || e === 3 || e === 6 || b >= 36) add('basses', [ht(at(b, e)), r - (r > 43 ? 12 : 0), e === 0 ? 0.9 : 0.45, hv(acc * grow)]);
  }
}
// long floor under it: basses held + low organ pedal
for (const s of SEG) {
  if (s.bar >= 44) continue;
  const r = pcIn(s.bass, 26);
  add('drone', [at(s.bar, s.e), r, s.len * q + 0.05, s.bar >= 28 && s.bar < 34 ? 0.5 : 0.62]);
}
// tuba doubles the floor when it burns
for (const s of SEG) if ((s.bar >= 4 && s.bar < 28) || (s.bar >= 36 && s.bar < 44)) add('tuba', [at(s.bar, s.e), pcIn(s.bass, 31), s.len * q * 0.92, s.e === 0 ? 0.72 : 0.6]);
// timpani: the footfall of a giant
for (let b = 0; b < 48; b++) {
  const s0 = segAt(b, 0), r = pcIn(s0.bass, 38), r3 = pcIn(segAt(b, 3).bass, 38), a = pcIn((segAt(b, 6).root + 7) % 12, 40);
  if (b === 0) { add('timp', [0, 38, 2, 1], [at(0, 6), 38, 0.5, 0.5], [at(0, 7), 38, 0.5, 0.6]); continue; }
  if (b >= 28 && b < 34) { if (b % 2 === 0) add('timp', [at(b, 0), 38, 2, 0.42], [at(b, 6), 38, 1, 0.26]); continue; }
  if (b === 35) { add('timpRoll', [at(35), 45, 3.95, 0.95]); continue; }
  if (b === 34) { add('timpRoll', [at(34), 46, 3.95, 0.5]); continue; }
  if (b >= 44) continue;
  add('timp', [at(b, 0), r, 1, 0.92], [at(b, 3), r3, 1, 0.66], [at(b, 6), a, 1, 0.7]);
  if (b % 2 === 1) add('timp', [at(b, 7), a, 0.5, 0.6]);
  if (b % 8 === 3) add('timp', [at(b, 4), a, 0.5, 0.5], [at(b, 5), a, 0.5, 0.6]);
}

// === PULSE: sleigh bells instead of a hi-hat, the workshop's anvils as a backbeat, war drums, running violas
for (let b = 0; b < 48; b++) {
  const hush = b >= 28 && b < 32, build = b >= 32 && b < 36, full = b >= 36 && b < 44, ham = b >= 44;
  // sleigh bells: horses at full gallop
  for (let k = 0; k < 16; k++) {
    const e = k / 2, on = e === 0 || e === 3 || e === 6, eighth = k % 2 === 0;
    let v = on ? 0.85 : eighth ? 0.5 : 0.3;
    if (b === 0 && k < 8) continue;
    if (!eighth && !(full || (b >= 16 && b < 28) || (build && b >= 34))) continue;
    if (hush) v *= 0.62;
    if (b === 47 && k >= 8) v = on || eighth ? 0.8 : 0.45;
    add('sleigh', [ht(at(b, e), 0.008), 84, 0.3, hv(v)]);
  }
  // taiko choir
  if (b === 0) { add('taiko', [0, 36, 2, 1], [0.02, 43, 2, 0.95], [at(0, 5), 43, 1, 0.5], [at(0, 6), 43, 1, 0.65], [at(0, 7), 43, 1, 0.8]); }
  else if (hush) { if (b % 2 === 1) add('taiko', [at(b, 6), 36, 1, 0.38], [at(b, 7), 36, 1, 0.3]); }
  else if (build) {
    const n = b < 34 ? 8 : 16;                                 // eighths, then sixteenths: the build
    for (let k = 0; k < n; k++) { const e = (k * 8) / n; add('taiko', [ht(at(b, e)), k % 2 ? 43 : 36, 0.8, hv(0.3 + 0.16 * (b - 32) + (0.12 * k) / n + (e === 0 || e === 3 || e === 6 ? 0.12 : 0))]); }
  } else if (!ham) {
    const G1 = b % 2 === 0;
    for (const [e, v, p] of [[0, 1, 36], [3, 0.92, 36], [6, 0.88, 36], [1.5, 0.42, 43], [2, 0.46, 43], [4.5, 0.42, 43], [5, 0.5, 43], ...(G1 ? [[7, 0.6, 43]] : [[7, 0.68, 43], [7.5, 0.62, 43]])]) add('taiko', [ht(at(b, e)), p, 1, hv(v)]);
    if (b % 4 === 3) for (let k = 0; k < 6; k++) add('taiko', [ht(at(b, 5 + k * 0.5)), 45 - (k % 2) * 2, 0.7, hv(0.55 + k * 0.07)]);
  }
  // the big drum
  if (b === 0) add('bassDrum', [0, 24, 3, 1]);
  else if (!hush && !build && !ham) { add('bassDrum', [at(b, 0), 24, 2, b % 4 === 0 ? 1 : 0.85]); if (b >= 12) add('bassDrum', [at(b, 3), 24, 1, 0.6]); if (full) add('bassDrum', [at(b, 6), 24, 1, 0.65]); }
  // anvils: elves at work, 3 and 6 (the off accents)
  if ((b >= 4 && b < 28) || full) {
    add('anvil', [ht(at(b, 3), 0.006), 76, 1, hv(b < 12 ? 0.62 : 0.72)]);
    if (b % 2 === 1) add('anvil', [ht(at(b, 6), 0.006), 81, 1, hv(0.55)]);
    if (full) add('anvil', [ht(at(b, 5), 0.006), 81, 1, hv(0.4)]);
  }
  // field drums drive A2, B, D
  if ((b >= 12 && b < 28) || full) {
    for (let k = 0; k < 16; k++) { const e = k / 2, on = e === 0 || e === 3 || e === 6; if (!on && (k % 4 === 1) && b % 2 === 0) continue; add('snare', [ht(at(b, e), 0.006), 60, 0.2, hv(on ? 0.62 : 0.24, 0.05)]); }
  }
}
// rolls into the seams
for (const [b, e, len, v] of [[3, 4, 4, 0.5], [11, 4, 4, 0.6], [19, 4, 4, 0.65], [27, 0, 8, 0.8], [35, 0, 8, 0.95], [43, 4, 4, 0.9]]) {
  const n = len * 2 * 2;                                       // 32nds
  for (let k = 0; k < n; k++) add('snare', [ht(at(b, e + (k * len) / n), 0.004), 60, 0.15, hv(v * (0.25 + (0.75 * k) / n), 0.04)]);
}
// running violas: sixteenths, 3+3+2 written into the accents and the top note
for (let b = 2; b < 44; b++) {
  if (b >= 28 && b < 34) continue;
  for (let k = 0; k < 16; k++) {
    const e = k / 2, s = segAt(b, e), third = s.root + TYPES[s.type][1], fifth = s.root + TYPES[s.type][2];
    const lo = pcIn(s.root % 12, 57), t3 = pcIn(third % 12, 60), t5 = pcIn(fifth % 12, 62);
    const cell = [lo, t3, t5, t3, lo, t3, lo, t3, t5, t3, lo, t3, lo, t5, t3, t5];
    const on = e === 0 || e === 3 || e === 6;
    const lvl = b < 4 ? 0.5 : b < 12 ? 0.6 : b >= 34 && b < 36 ? 0.45 + (b - 34) * 0.25 : 0.72;
    add('violas', [ht(at(b, e), 0.008), cell[k], 0.2, hv(on ? lvl * 1.35 : lvl * 0.8)]);
  }
}
// carol ostinato on glockenspiel: still Christmas, and it is wrong
for (let b = 4; b < 44; b++) {
  if (b >= 20 && b < 36) continue;
  for (let e = 0; e < 8; e++) {
    const s = segAt(b, e), M = isMajor3(s.type), base = pcIn(s.root, 82);
    const pat = [12, 11, 12, 7, M ? 9 : 8, 7, M ? 4 : 3, 2];
    if (b < 12 && e % 2 === 1 && e !== 3) continue;
    add('glock', [ht(at(b, e), 0.006), base - 12 + pat[e], 0.4, hv(e === 0 || e === 3 || e === 6 ? 0.6 : 0.36)]);
  }
}

// === CHOIR (four real sections with words)
const W = (t) => t.split(' ');
// men: a chant like hammering, on the accents. MA-LUS AUT BO-NUS SIS SCRIP-TUM EST NO-MEN TUUM
const CHANT = W('ma lus aut bo nus sis skrip tum est no men tum');
for (let b = 4; b < 28; b++) {
  if (b === 26 || b === 27) continue;                         // they join the climb instead
  [0, 3, 6].forEach((e, i) => {
    const s = segAt(b, e), r = pcIn(s.root, 38), v = b < 12 ? 0.78 : 0.72;
    const o = { syl: CHANT[((b - 4) % 4) * 3 + i], cons: 0.7, att: 0.02, rel: 0.09, tight: 0.8 }, d = e === 6 ? 0.62 : 0.8;
    add('chantB', [at(b, e), r, d, hv(v), o]);
    add('chantT', [at(b, e), pcIn((s.root + 7) % 12, 50), d, hv(v * 0.92), o]);
    if (b < 12) add('chantT', [at(b, e), pcIn(s.root, 55), d, hv(v * 0.8), o]);
  });
}
// ignition: the shout, then the sky full of voices
{ const o = { syl: 'dah', att: 0.012, rel: 0.5, cons: 0.7 };
  add('B', [0, 38, 2.6, 1, o], [0, 50, 2.6, 1, o]); add('T', [0, 57, 2.6, 1, o], [0, 62, 2.6, 1, o]);
  add('A', [0, 65, 5.6, 0.86, { syl: 'a' }]); add('S', [0, 74, 5.6, 0.9, { syl: 'a' }], [0, 69, 5.6, 0.8, { syl: 'a' }]);
  add('A', [at(2), 63, 3.9, 0.55, { syl: 'o' }]); add('S', [at(2), 70, 3.9, 0.55, { syl: 'o' }], [at(2), 75, 3.9, 0.5, { syl: 'o' }]);
  add('T', [at(2), 55, 3.9, 0.5, { syl: 'o' }], [at(3, 3), 57, 2.4, 0.7, { syl: 'a', vel2: 1 }]);
  add('A', [at(3), 65, 1.45, 0.6, { syl: 'a' }], [at(3, 3), 64, 2.4, 0.75, { syl: 'a', vel2: 1 }]); add('S', [at(3), 74, 1.45, 0.62, { syl: 'a' }], [at(3, 3), 73, 2.4, 0.8, { syl: 'a', vel2: 1 }], [at(3, 3), 67, 2.4, 0.7, { syl: 'a', vel2: 1 }]); }
// four-part singing under a melody; every part keeps its own line (nearest chord tone, no crossing)
const near = (prev, pcs, lo, hi, avoid) => { let best = null, bd = 99; for (let m = lo; m <= hi; m++) { if (!pcs.includes(m % 12) || avoid.some((x) => Math.abs(x - m) < 3)) continue; const d = Math.abs(m - prev); if (d < bd) { bd = d; best = m; } } return best; };
const satb = (list, tr, v, words, o2 = {}) => {
  let pa = 65, pt = 57, i = 0; const ws = W(words);
  for (const [b, e, l, m0] of list) {
    const m = m0 + tr, s = segAt(b, e), d = l * q * 0.97, syl = ws[i++ % ws.length], o = { syl, cons: 0.85, ...o2 };
    const third = (s.root + TYPES[s.type][1]) % 12, bas = pcIn(s.bass, 38);
    // whoever is free takes the third first
    const need = m % 12 === third ? s.pcs : [third, ...s.pcs];
    let al = near(Math.min(pa, m - 3), m % 12 === third ? s.pcs : [third], 55, Math.min(m - 3, 74), [m]) ?? near(pa, need, 53, Math.max(56, m - 3), [m]) ?? Math.max(53, m - 12);
    let te = near(pt, s.pcs.filter((x) => x !== al % 12 || s.pcs.length < 3), 48, Math.min(al - 3, 68), [al]) ?? pcIn(s.root, 48);
    pa = al; pt = te;
    if (m >= 60) add('S', [at(b, e), m, d, hv(v, 0.02), o]); else add('A', [at(b, e), m, d, hv(v, 0.02), o]);
    if (m > 76) add('S', [at(b, e), m - 12, d, hv(v * 0.7, 0.02), o]);       // second sopranos keep the tune warm
    if (m < 72) add('T', [at(b, e), m > 68 ? m - 12 : m, d, hv(v * 0.8, 0.02), o]);
    add('A', [at(b, e), al, d, hv(v * 0.85, 0.02), o]); add('T', [at(b, e), te, d, hv(v * 0.85, 0.02), o]); add('B', [at(b, e), bas, d, hv(v * 0.9, 0.02), o]);
  }
};
const MOT = 'kar bo ar det in kor de me o';
satb(A2mel, 12, 0.86, MOT + ' ma lus aut bo nus no men tu um');
satb(Bhigh, 0, 0.84, 'ma lus aut bo nus skrip tum est no men tu um in li bro i nis kar bo chi nis');
// hush: women alone, hardly more than breath, the motif at half speed over a music box; the crowd whispers the verdict
const slow = [[28, 0, 6, 62], [28, 6, 6, 69], [29, 4, 4, 70], [30, 0, 6, 67], [30, 6, 10, 69], [32, 0, 6, 65], [32, 6, 6, 64], [33, 4, 4, 61], [34, 0, 8, 62], [35, 0, 8, 61]];
for (const [b, e, l, m] of slow) {
  const s = segAt(b + Math.floor(e / 8), e % 8), al = below(m + 12, s.pcs, 3), v = b < 32 ? 0.4 : b < 34 ? 0.48 : 0.66 + (b - 34) * 0.2, o = { syl: b < 32 ? 'u' : b < 34 ? 'o' : 'a', att: 0.18, rel: 0.4, ...(b >= 33 ? { vel2: Math.min(1, v + 0.2) } : {}) }, d = l * q * 0.99;
  const h = b < 34 ? 'hush' : '';
  add(h + 'S', [at(b, e), m + 12, d, v, o]);
  if (b >= 30) add(h + 'A', [at(b, e), al, d, v * 0.85, o]);
  if (b >= 32) add(h + 'B', [at(b, e), pcIn(s.bass, 38), d, v * 0.9, o]);
  if (b >= 34) add('T', [at(b, e), pcIn(s.pcs[2], 50), d, v * 0.9, o], [at(b, e), pcIn(s.pcs[1], 53), d, v * 0.85, o]);
}
W('ma lus aut bo nus').forEach((w, i) => { for (const [b, v] of [[29, 0.55], [31, 0.75], [33, 0.95]]) add('whisper', [at(b, [0, 1, 3, 5, 6][i]), i % 2 ? 57 : 64, 0.36, v, { syl: w }]); });
satb(Dmel, 12, 1, MOT + ' non dor mit ma lus non dor mit re us', { tight: 0.5 });
// hammers: IGNIS REX, CINIS REX, CARBO REX VENIT
{ const ws = W('i nis reks chi nis reks kar bo reks ve nit'); let i = 0;
  for (const [b, e, l, m] of Tmel) {
    const s = segAt(b, e), last = b === 47 && e === 3, d = last ? 1.5 : l * q * 0.62, o = { syl: ws[i++], cons: 0.75, att: 0.018, rel: last ? 0.5 : 0.12, tight: 0.8 };
    const a1 = below(m, s.pcs, 3), t1 = below(a1, s.pcs, 3);
    add('S', [at(b, e), m, d, 1, o]); add('A', [at(b, e), a1 > 76 ? a1 - 12 : a1, d, 0.95, o]);
    add('T', [at(b, e), t1 > 68 ? t1 - 12 : t1, d, 1, o]); add('B', [at(b, e), pcIn(s.bass, 38), d, 1, o], [at(b, e), pcIn((s.root + 7) % 12, 45), d, 0.9, o]);
  } }
// organ: arrives with the full choir, floods D
for (const s of SEG) {
  const b = s.bar, v = b < 4 ? 0.6 : b >= 36 ? 0.85 : b >= 12 && b < 28 ? 0.6 : b >= 34 && b < 36 ? 0.5 : 0;
  if (!v) continue;
  const d = b >= 44 ? s.len * q * 0.72 : s.len * q * 0.97, lo = pcIn(s.bass, 38);
  if (b === 47) { add('organ', [at(47, 0), 45, 1, 0.9], [at(47, 0), 57, 1, 0.9], [at(47, 0), 61, 1, 0.9], [at(47, 0), 67, 1, 0.9], [at(47, 0), 70, 1, 0.9], [at(47, 3), 45, 1.4, 1], [at(47, 3), 57, 1.4, 1], [at(47, 3), 61, 1.4, 1], [at(47, 3), 67, 1.4, 1]); continue; }
  add('organ', [at(b, s.e), lo, d, v], [at(b, s.e), lo + 12 > 55 ? lo : lo + 12, d, v]);
  for (const pc of s.pcs.slice(0, 4)) add('organ', [at(b, s.e), pcIn(pc, 58), d, v * 0.8]);
}

// === HIGH: brass, burning violins, tower bells
// A1: horns + trombones carry the motif, low and close
add('horns', ...mel(motif(4), 0, 0.8), ...mel(motif(8), 0, 0.88));
add('trombones', ...mel(motif(4), -12, 0.82), ...mel(motif(8), -12, 0.9));
// answers in bar 7 / 11 / 15: falling phrygian fanfare
for (const [b, v] of [[7, 0.7], [11, 0.8], [15, 0.85]]) for (const [e, m] of [[3, 75], [4, 74], [5, 72], [6, 70], [7, 69]]) add('trumpets', [at(b, e), m, 0.42, hv(v), { stac: true }], [at(b, e), m - 5, 0.42, hv(v * 0.85), { stac: true }]);
// A2: brass turns into blows under the choir
for (let b = 12; b < 20; b++) for (const e of [0, 3, 6]) { const s = segAt(b, e); let m = pcIn(s.root, 45); add('trombones', [at(b, e), m, 0.7, hv(0.86), { stac: true }]); let k = m; for (let i = 0; i < 2; i++) { k = pcIn(s.pcs[(i + 1) % s.pcs.length], k + 1); add('trombones', [at(b, e), k, 0.7, hv(0.8), { stac: true }]); } }
add('horns', ...mel(A2mel, 0, 0.8));
// B: horns call, trumpets answer a bar later (the list is read out, name after name)
add('horns', ...mel(Bmel, 0, 0.88).map((n) => (n[1] > 77 ? [n[0], n[1] - 12, n[2], n[3]] : n)));
add('trombones', ...mel(Bmel, -12, 0.86));
for (const [b, tr] of [[21, 0], [23, 3], [25, 6]]) for (const [e, m] of [[3, 69], [4, 70], [5, 72], [6, 74], [7, 75]]) add('trumpets', [at(b, e), m + tr, 0.45, hv(0.66 + (b - 21) * 0.05), { stac: true }]);
add('trumpets', ...mel(Bmel.filter((n) => n[0] >= 26), 0, 0.92));
// build: horns swell on the dominant
add('horns', [at(34), 58, 3.9, 0.55, { cresc: 0.8 }], [at(34), 65, 3.9, 0.55, { cresc: 0.8 }], [at(35), 57, 3.9, 0.8, { cresc: 0.8 }], [at(35), 64, 3.9, 0.8, { cresc: 0.8 }], [at(35), 67, 3.9, 0.8, { cresc: 0.8 }]);
add('trombones', [at(35), 45, 3.9, 0.8, { cresc: 0.8 }], [at(35), 52, 3.9, 0.8, { cresc: 0.8 }]);
// D: trumpets own the tune, horns the inside, trombones the floor
add('trumpets', ...mel(Dmel, 12, 0.95).map((n) => (n[1] > 84 ? [n[0], n[1] - 12, n[2], n[3]] : n)), ...mel(Dmel, 0, 0.85));
for (const [b, e, l, m] of Dmel) { const s = segAt(b, e), h = below(m, s.pcs, 3), h2 = below(h, s.pcs, 3); add('horns', [at(b, e), h, l * q * 0.95, 0.86], [at(b, e), h2, l * q * 0.95, 0.82]); }
for (const s of SEG) if (s.bar >= 36 && s.bar < 44) { const r = pcIn(s.bass, 38); add('trombones', [at(s.bar, s.e), r, s.len * q * 0.93, 0.9], [at(s.bar, s.e), below(r + 13, s.pcs, 1), s.len * q * 0.93, 0.8]); }
// hammers
for (const [b, e, l, m] of Tmel) {
  const s = segAt(b, e), d = b === 47 && e === 3 ? 1.5 : l * q * 0.6, o = { stac: true }, a1 = below(m, s.pcs, 3), t1 = below(a1, s.pcs, 3), r = pcIn(s.bass, 38);
  add('trumpets', [at(b, e), m, d, 1, o], [at(b, e), a1, d, 0.92, o]);
  add('horns', [at(b, e), t1, d, 0.95, o], [at(b, e), below(t1, s.pcs, 3), d, 0.9, o]);
  add('trombones', [at(b, e), r, d, 1, o], [at(b, e), r + 12, d, 0.9, o]);
}
// ignition: brass falls onto D and glows out
add('horns', [0, 57, 5, 0.9], [0, 62, 5, 0.9], [0, 65, 5, 0.85], [at(2), 58, 3.9, 0.6], [at(2), 63, 3.9, 0.6], [at(3), 62, 1.45, 0.6], [at(3, 3), 61, 2.4, 0.85, { cresc: 0.7 }], [at(3, 3), 67, 2.4, 0.8, { cresc: 0.7 }]);
add('trombones', [0, 38, 5, 1], [0, 45, 5, 0.95], [0, 50, 5, 0.95], [at(2), 50, 3.9, 0.6], [at(3, 3), 45, 2.4, 0.85, { cresc: 0.7 }]);

// violins: tremolo smoke, then flames (sixteenth runs), then the tune two octaves up
for (const s of SEG) if (s.bar >= 1 && s.bar < 12) { const t = pcIn(s.pcs[1], 74), u = pcIn(s.pcs[2 % s.pcs.length], 74); add('vlnTrem', [at(s.bar, s.e), t, s.len * q, s.bar < 4 ? 0.35 + s.bar * 0.08 : 0.5], [at(s.bar, s.e), u, s.len * q, s.bar < 4 ? 0.35 + s.bar * 0.08 : 0.5]); }
const scaleOf = (s) => (s.type === 'min' ? [0, 2, 3, 5, 7, 8, 11] : s.type === 'maj' ? [0, 2, 4, 5, 7, 9, 11] : s.type === 'dim7' ? [0, 2, 3, 5, 6, 8, 9] : [0, 1, 4, 5, 7, 8, 10]);
const deg = (s, n, lo) => { const sc = scaleOf(s), L = sc.length; return pcIn(s.root, lo) + sc[((n % L) + L) % L] + 12 * Math.floor(n / L); };
const flame = [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 4, 5, 6, 7], flame2 = [7, 6, 5, 4, 5, 4, 3, 2, 3, 2, 1, 0, 1, 2, 3, 4];
for (let b = 12; b < 28; b++) {
  const odd = b % 2 === 1, sing = b >= 20;
  for (let k = 0; k < 16; k++) {
    const e = k / 2, s = segAt(b, e);
    if (b < 20 && !odd && k < 8) continue;                     // leave the choir's entries free
    add('violins', [ht(at(b, e), 0.006), deg(s, (odd ? flame2 : flame)[k], sing ? 74 : 72), 0.24, hv(k % 6 === 0 ? 0.74 : 0.5)]);
  }
}
for (let b = 26; b < 28; b++) for (let k = 0; k < 16; k++) { const s = segAt(b, k / 2); add('violins', [at(b, k / 2), deg(s, (b - 26) * 7 + Math.floor(k / 2) + (k % 2), 69), 0.22, hv(0.6 + k * 0.015)]); }
// build: tremolo on the chord, then the whole section slides up out of its skin
for (const sg of SEG) if (sg.bar >= 32 && sg.bar < 36) { const v = 0.3 + (sg.bar - 32) * 0.13; for (const pc of sg.pcs.slice(0, 3)) add('vlnTrem', [at(sg.bar, sg.e), pcIn(pc, 69 + (sg.bar - 32) * 2), sg.len * q, v]); }
add('riser', [at(34), 62, 7.9, 0.95, { to: 91 }]);
add('fall', [at(28), 88, 3, 0.75, { to: 57 }], [0, 91, 2.4, 0.8, { to: 62 }]);
// D: tune in octaves + sparks in between
add('vlnSus', ...mel(Dmel, 24, 0.85).map((n) => (n[1] > 94 ? [n[0], n[1] - 12, n[2], n[3]] : n)), ...mel(Dmel, 12, 0.85));
for (let b = 36; b < 44; b++) for (let k = 0; k < 16; k++) { const s = segAt(b, k / 2); add('violins', [ht(at(b, k / 2), 0.006), deg(s, (b % 2 ? flame2 : flame)[k], 74), 0.24, hv(k % 6 === 0 ? 0.7 : 0.48)]); }
for (let b = 44; b < 47; b++) for (let k = 0; k < 16; k++) { const s = segAt(b, k / 2); add('violins', [at(b, k / 2), deg(s, [0, 2, 4, 7, 4, 2, 0, 2, 4, 7, 4, 2, 0, 2, 4, 7][k], 74), 0.22, hv(0.66)]); }
for (let k = 0; k < 8; k++) add('violins', [at(47, 4 + k / 2), 81 + [0, 1, 4, 5, 7, 8, 10, 11][k], 0.22, 0.6 + 0.05 * k]);   // the spark that lights bar 0 again

// tower bells: the hour strikes on the frames, the motif in D
for (const [b, v] of [[0, 1], [4, 0.8], [8, 0.6], [12, 0.85], [16, 0.7], [20, 0.75], [36, 1], [40, 0.85], [44, 0.9]]) add('tower', [at(b), [16].includes(b) ? 41 : 38, 6, v]);
add('tubular', ...motif(36).map(([b, e, l, m]) => [at(b, e), m, 3, 0.72]), ...Dmel.filter((n) => n[0] >= 40 && n[1] === 0).map(([b, e, l, m]) => [at(b, e), m, 3, 0.66]));
for (const b of [28, 30, 32]) add('tubular', [at(b), 62, 5, 0.42]);
for (const [b, e] of [[44, 0], [45, 0], [46, 0], [47, 0]]) add('tubular', [at(b, e), [62, 65, 68, 69][b - 44], 2, 0.8]);
// music box in the hush: a child's bedroom while the house burns
for (const [b, e, l, m] of slow) if (b < 34) add('box', [at(b, e), m + 12, 2, 0.62], [at(b, e), m + 24, 2, 0.4]);
for (let b = 28; b < 34; b++) for (let e = 0; e < 8; e++) { const s = segAt(b, e), base = pcIn(s.root, 74), M = isMajor3(s.type); if (e === 0 || e === 6) continue; add('box', [ht(at(b, e), 0.01), base + [0, 7, 12, M ? 4 : 3, 7, 12, 7, M ? 4 : 3][e], 1, hv(0.32)]); }
// cymbals + tam-tam
for (const [b, v] of [[0, 1], [4, 0.75], [12, 0.85], [20, 0.75], [36, 1], [40, 0.75], [44, 0.85]]) add('crash', [at(b), 60, 4, v]);
for (const [b, e] of [[44, 3], [45, 3], [46, 3], [47, 3]]) add('crash', [at(b, e), 60, 1.2, 0.66]);
add('tamtam', [0, 36, 8, 1], [at(28), 36, 6, 0.4], [at(36), 36, 8, 0.85]);
for (const [b, len, v] of [[3, 4, 0.6], [11, 4, 0.55], [19, 4, 0.6], [34, 8, 0.95], [43, 4, 0.8]]) add('swell', [at(b), 60, len, v, { kind: 'swell' }]);
// hammers in base + pulse so they land even when brass is faded out
for (const [b, e, l] of Tmel) {
  const s = segAt(b, e), r = pcIn(s.bass, 36), last = b === 47 && e === 3;
  add('cellos', [at(b, e), r + 12, last ? 1.4 : l * q * 0.6, 1], [at(b, e), pcIn((s.root + 7) % 12, r + 12), last ? 1.4 : l * q * 0.6, 0.9]);
  add('basses', [at(b, e), r - (r > 43 ? 12 : 0), last ? 1.4 : l * q * 0.7, 1]);
  add('timp', [at(b, e), pcIn(s.bass, 38), 1.2, 1]);
  add('taiko', [at(b, e), 36, 1.5, 1], [at(b, e) + 0.012, 43, 1.5, 0.9]);
  add('bassDrum', [at(b, e), 24, 2, 1]);
  add('anvil', [at(b, e), 76, 1.2, 0.8]);
  if (!last) add('taiko', [at(b, e + l - 1), 43, 0.6, 0.5], [at(b, e + l - 0.5), 43, 0.6, 0.62]);
}
for (let k = 0; k < 8; k++) add('taiko', [at(47, 4 + k / 2), 43 + (k % 2), 0.6, 0.45 + k * 0.07]);
for (let k = 0; k < 4; k++) add('timp', [at(47, 6 + k / 2), 45, 0.4, 0.55 + k * 0.1]);

// ---------------------------------------------------------------- orchestra seating
const t = (inst, id, gain, pan, rev, opts = {}) => ({ inst, id, gain, pan, rev, opts, notes: (T[id] || []).sort((a, b) => a[0] - b[0]) });
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], SUF = { min: 'm', maj: '', dom: '7', dom9: '7b9', dim7: 'dim7', sus: 'sus4' };
const chords = SEG.map((s) => [at(s.bar, s.e), NAMES[s.root] + SUF[s.type] + (s.bass !== s.root ? '/' + NAMES[s.bass] : '')]);

export default {
  name: 'p2', title: 'The Coal Burns', bpm: 150, beatsPerBar: 4, bars: 48, loop: true, tail: 4, chords,
  levels: { base: -21, pulse: -20.5, choir: -19.5, high: -19.5 },
  eq: { base: [['peak', 260, 1, -2]], pulse: [['peak', 300, 0.9, -2.5], ['hs', 5500, 0.7, 2]], choir: [['peak', 350, 1, -2], ['hs', 4500, 0.7, 3]], high: [['peak', 320, 1, -1.5], ['hs', 6000, 0.7, 2]] },
  sections: [[0, 'ignition'], [4, 'A1'], [12, 'A2'], [20, 'B'], [28, 'hush'], [32, 'build'], [36, 'full'], [44, 'hammers']],
  stems: {
    base: [
      t('cellos', 'cellos', 1.2, 0.25, 0.22, { art: 'spic' }),
      t('cellos', 'cellosPizz', 0.6, 0.25, 0.35, { art: 'pizz' }),
      t('basses', 'basses', 1.1, 0.35, 0.2, { art: 'spic' }),
      t('basses', 'drone', 1.5, 0.2, 0.3, { art: 'sus' }),
      t('tuba', 'tuba', 0.55, 0.15, 0.3),
      t('timpani', 'timp', 0.72, -0.1, 0.35),
      t('timpani', 'timpRoll', 1.1, -0.1, 0.35, { roll: true, from: 0.2 }),
    ],
    pulse: [
      t('sleighBell', 'sleigh', 1.25, -0.3, 0.2),
      t('taiko', 'taiko', 0.92, 0, 0.3),
      t('bassDrum', 'bassDrum', 0.85, 0, 0.3),
      t('anvil', 'anvil', 0.95, 0.45, 0.4),
      t('snare', 'snare', 1.0, -0.15, 0.32),
      t('violas', 'violas', 0.72, 0.1, 0.25, { art: 'spic' }),
      t('glock', 'glock', 0.4, -0.4, 0.4),
    ],
    choir: [
      t('choirS', 'S', 0.7, -0.35, 0.5), t('choirA', 'A', 1.05, 0.3, 0.48), t('choirT', 'T', 1, -0.15, 0.44), t('choirB', 'B', 1.05, 0.18, 0.42),
      t('choirT', 'chantT', 1.9, -0.25, 0.36, { n: 14 }), t('choirB', 'chantB', 2.1, 0.25, 0.34, { n: 16 }),
      t('choirS', 'hushS', 0.3, -0.3, 0.7), t('choirA', 'hushA', 0.42, 0.3, 0.7), t('choirB', 'hushB', 0.5, 0.1, 0.6),
      t('whisper', 'whisper', 0.8, 0, 0.3),
      t('organ', 'organ', 0.34, 0, 0.45),
    ],
    high: [
      t('horn', 'horns', 0.8, -0.25, 0.4),
      t('trombone', 'trombones', 0.75, 0.3, 0.34),
      t('trumpet', 'trumpets', 0.6, 0.12, 0.36),
      t('violins', 'violins', 1.05, -0.45, 0.28, { art: 'spic' }),
      t('violins', 'vlnTrem', 0.42, -0.4, 0.4, { art: 'trem' }),
      t('violins', 'vlnSus', 0.6, -0.4, 0.38, { art: 'sus' }),
      t('stringRiser', 'riser', 0.55, -0.2, 0.4), t('stringFall', 'fall', 0.5, -0.2, 0.5),
      t('churchBell', 'tower', 0.95, 0, 0.5),
      t('tubularBell', 'tubular', 0.95, 0.35, 0.45),
      t('musicBox', 'box', 0.36, -0.3, 0.45),
      t('cymbal', 'crash', 1.5, 0.2, 0.35, { kind: 'crash' }),
      t('cymbal', 'swell', 1.1, -0.2, 0.35, { kind: 'swell' }),
      t('tamtam', 'tamtam', 1, 0, 0.45),
    ],
  },
};
