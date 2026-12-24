// PHASE 1: "He Keeps a List". A dark carol in 6/8, D minor, one eighth = 0.2 s, one bar = 1.2 s, 72 bars (86.4 s loop).
//   A  0-7   he waits: low ostinato, horns call the motif          A' 8-15  the monks' chant takes the tune
//   B  16-31 the great hymn: full choir over the strings           C  32-47 hush: the music box remembers it
//   D  48-63 tutti: chant + descant + brass + tower bells          E  64-71 dominant pedal, the bar tilts into 3/4 (phase 2 is coming), breath, again
import { makePulse } from './p1_pulse.mjs';
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const N = (s) => { const m = /^([A-G])([#b]*)(-?\d)$/.exec(s); if (!m) throw new Error('note? ' + s); let v = PC[m[1]] + 12 * (+m[3] + 1); for (const c of m[2]) v += c === '#' ? 1 : -1; return v; };
const Q = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], dim: [0, 3, 6], m7b5: [0, 3, 6, 10], sus4: [0, 5, 7], m6: [0, 3, 7, 9] };
const chord = (sym) => { const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(sym), p = (x) => ((PC[x[0]] + (x[1] === '#' ? 1 : x[1] === 'b' ? -1 : 0)) + 12) % 12; if (!m || !Q[m[2]]) throw new Error('chord? ' + sym); const r = p(m[1]); return { sym, r, pcs: Q[m[2]].map((i) => (r + i) % 12), bass: m[3] ? p(m[3]) : r }; };

// ---- harmony, one entry per bar, two halves split by |
const BARS = [
  /* A  */ 'Dm', 'Dm', 'Bb/D', 'A7/C#', 'Dm|Gm/D', 'A7/C#|A7', 'Bb|A7/C#', 'Dm',
  /* A' */ 'Dm|Gm/Bb', 'F/A', 'Bb|A7/C#', 'Dm|Dm/C', 'Bb|C', 'Dm', 'Gm|Em7b5', 'A|A7/G',
  /* B  */ 'Dm/F|Dm', 'Dm/C', 'Bb', 'F/A', 'Gm', 'Dm/F', 'Em7b5', 'A|A7/C#', 'Dm', 'F', 'C/E', 'Eb/G', 'Dm/A', 'Bb', 'Em7b5/G', 'A7',
  /* C  */ 'Dm', 'A7/D', 'A7/D', 'Dm', 'Bb/D|C/D', 'Dm', 'Gm/D|Edim/D', 'A/E|A7/C#', 'Bbm|Ebm/Bb', 'Bbm', 'Dm/A|Gm/Bb', 'Dm/A', 'Gm', 'Em7b5/G', 'Asus4', 'A7',
  /* D  */ 'Dm|Gm/Bb', 'F/A|F', 'Bb|A7/C#', 'Dm|Bb', 'Bb|C', 'Dm', 'Gm/Bb|Em7b5', 'D7/A|D7/F#', 'Gm|Cm/Eb', 'Bb/D|Bb', 'Gm/D|D7', 'Eb', 'Eb|F', 'Gm|A/C#', 'Dm/F|Em7b5/G', 'A7',
  /* E  */ 'A7', 'Bb/A', 'A7', 'Gm/A', 'A7', 'Bb/A', 'A7', 'A7',
];
const H = BARS.flatMap((b) => { const [a, c] = b.split('|'); return [chord(a), chord(c || a)]; }); // one per half bar
const at = (bar, e = 0) => bar * 3 + e * 0.5; // bar + eighths -> quarter beats
const near = (pc, lo) => { let m = lo; while (((m % 12) + 12) % 12 !== pc) m++; return m; }; // lowest note of that name from lo up
const up = (c, lo, n) => { const b = near(c.bass, lo), t = [b]; for (let m = b + 3; t.length < n; m++) if (c.pcs.includes(m % 12)) t.push(m); return t; };

// ---- melody writer: 'D4:2 A4:1' = note:eighths, r = rest, ! = accent, < = swell; bars are checked
function mel(bar, str, vel = 0.7, { tr = 0, syl = null, leg = 0.98, opts = null, end = null } = {}) {
  const out = []; let e = 0, k = 0;
  for (const tok of str.trim().split(/\s+/)) {
    if (tok === '|') { if (Math.abs(e % 6) > 1e-6) throw new Error(`p1 bar ${bar}: '${str}' off the bar line at ${e}`); continue; }
    const m = /^([A-Gr][#b]*\d?):([\d.]+)([!<]*)$/.exec(tok); if (!m) throw new Error('p1 token ' + tok); const d = +m[2];
    if (m[1] !== 'r') { const o = { ...(opts || {}) }; if (syl) o.syl = syl[k % syl.length]; if (m[3].includes('<')) o.vel2 = Math.min(1, vel * 1.5); const v = Math.min(1, (end == null ? vel : vel + (end - vel) * Math.min(1, e / 48)) * (m[3].includes('!') ? 1.18 : 1)); out.push([at(bar, e), N(m[1]) + tr, d * 0.5 * leg, v, o]); k++; }
    e += d;
  }
  return out;
}
const cat = (...a) => a.flat();
const each = (from, to, fn) => { const o = []; for (let b = from; b < to; b++) o.push(...(fn(b) || [])); return o; };

// ---- the tunes
const MOTIF = 'D4:2 A4:1 Bb4:2 G4:1 | A4:6 | F4:2 E4:1 C#4:2 E4:1 | D4:6';
const ANSWER = 'D4:2 A4:1 Bb4:2 C5:1 | D5:6 | Bb4:2 A4:1 G4:2 E4:1 | A4:6';
const HYMN1 = 'A4:3 D5:3 | D5:2 E5:1 F5:3 | F5:3 D5:3 | C5:6 | Bb4:3 G4:3 | A4:2 G4:1 F4:3 | G4:3 Bb4:3 | A4:6';
const HYMN2 = 'A4:3 D5:3 | F5:2 G5:1 A5:3! | G5:3 E5:3 | G5:2 F5:1 Eb5:3 | F5:3 D5:3 | D5:2 C5:1 Bb4:3 | Bb4:2 A4:1 G4:3 | A4:3 C#5:3';
const HIGH = 'G4:2 D5:1 Eb5:2 C5:1 | D5:6 | Bb4:2 A4:1 F#4:2 A4:1 | G4:6 | G4:2 Bb4:1 A4:2 C5:1 | Bb4:2 D5:1 C#5:2 E5:1 | D5:2 F5:1 E5:2 G5:1 | A5:6!';
const T_MOTIF = ['sanc', 'te', 'ni', 'ko', 'la', 'skrip', 'tum', 'est', 'no', 'men'];
const T_ANSW = ['ve', 'nit', 'nok', 'tis', 'rex', 'no', 'men', 'tu', 'um', 'est'];
const T_HYMN = ['ve', 'nit', 'nox', 'lon', 'ga', 'si', 'ne', 'lux', 'in', 'no', 'mi', 'ne', 'tu', 'um', 'est'];

// =============================================================== BED: always on, must be able to stand alone
const ost = each(0, 72, (b) => { // the cellos' ostinato, six eighths a bar
  const o = [], A = b < 8, C = b >= 32 && b < 48, D = b >= 48 && b < 64, Ee = b >= 64;
  if (b === 71) return [[at(71), N('A2'), 0.4, 0.95], [at(71), N('A3'), 0.4, 0.8]];
  for (let h = 0; h < 2; h++) {
    const c = H[b * 2 + h], t = up(c, 38, 6); let p;
    if (Ee) p = h ? [t[0] + (b % 2 ? 0 : 1), t[0], t[1]] : [t[0], t[0], t[0]];
    else if (D) p = h ? [t[0], t[0], t[3]] : [t[0], t[0], t[2]];
    else if (C) p = h ? [t[3], t[2], t[1]] : [t[0], t[2], t[3]];
    else if (A && c.sym === 'Dm') p = h ? [t[0], t[2], b % 2 ? t[3] : t[2] + 1] : [t[0], t[2], t[2] + 1]; // D A Bb: the motif is already in the engine room
    else p = h ? [t[4], t[3], t[2]] : [t[0], t[2], t[3]];
    const v = C ? 0.42 : D ? 0.86 : Ee ? 0.6 + 0.05 * (b - 64) : A ? 0.68 : 0.72;
    p.forEach((m, i) => o.push([at(b, h * 3 + i), m, 0.42, v * (Ee ? ((h * 3 + i) % 2 ? 0.72 : 1) : i ? 0.74 : h ? 0.92 : 1.05)]));
  }
  return o;
});
const bassLine = each(0, 72, (b) => {
  if (b === 71) return [[at(71), N('A1'), 0.5, 1]];
  const a = H[b * 2], c = H[b * 2 + 1], C = b >= 32 && b < 48, D = b >= 48 && b < 64, v = C ? 0.42 : D ? 0.9 : 0.68, lo = 26;
  return a.bass === c.bass ? [[at(b), near(a.bass, lo), 2.95, v]] : [[at(b), near(a.bass, lo), 1.45, v], [at(b, 3), near(c.bass, lo), 1.45, v * 0.92]];
});
const pah = each(4, 64, (b) => { // violas: the two light beats of the waltz
  if (b >= 32 && b < 48) return []; const o = [], D = b >= 48;
  for (let h = 0; h < 2; h++) { const c = H[b * 2 + h], t = []; for (let m = 55; t.length < 2; m++) if (c.pcs.includes(m % 12) && (m % 12) !== c.bass) t.push(m); for (const i of [1, 2]) for (const m of t) o.push([at(b, h * 3 + i), m, 0.36, (D ? 0.66 : 0.46) * (i === 1 ? 1 : 0.8)]); }
  return o;
});
const pad = (from, to, v, lo = 53, n = 3) => { // quiet held chords, close position
  const o = []; for (let h = from * 2; h < to * 2; h++) { const c = H[h]; if (h % 2 && H[h - 1].sym === c.sym) continue; const same = !(h % 2) && H[h + 1].sym === c.sym, t = []; for (let m = lo; t.length < n; m++) if (c.pcs.includes(m % 12)) t.push(m); for (const m of t) o.push([h * 1.5, m, same ? 3.05 : 1.55, v]); }
  return o;
};
const phrase = (bar, str, vel, vowels) => { const ns = mel(bar, str, vel, { leg: 1 }), t0 = ns[0][0], sec = 0.4; const L = ns.map(([t, m, d], i) => [(t - t0) * sec, m, d * sec, vowels[i % vowels.length], 1]); const last = ns[ns.length - 1]; return [t0, ns[0][1], last[0] + last[2] - t0, vel, { line: L }]; };
const bed = [
  { inst: 'cellos', gain: 0.95, pan: 0.25, rev: 0.22, opts: { art: 'spic' }, notes: ost.filter((n) => n[0] < at(32) || n[0] >= at(48)) },
  { inst: 'cellos', gain: 0.9, pan: 0.25, rev: 0.3, opts: { art: 'pizz' }, notes: ost.filter((n) => n[0] >= at(32) && n[0] < at(48)) },
  { inst: 'basses', gain: 0.95, pan: 0.4, rev: 0.22, opts: { art: 'sus', att: 0.03 }, notes: bassLine },
  { inst: 'basses', gain: 0.8, pan: 0.4, rev: 0.2, opts: { art: 'spic' }, notes: ost.filter((n) => (n[0] < at(32) || n[0] >= at(48)) && Math.abs(n[0] / 1.5 % 1) < 0.01).map(([t, m, d, v]) => [t, m - 12, d, v]) },
  { inst: 'violas', gain: 0.62, pan: 0.05, rev: 0.28, opts: { art: 'spic' }, notes: pah },
  { inst: 'violas', gain: 0.4, pan: 0.0, rev: 0.45, opts: { art: 'sus' }, notes: cat(pad(8, 32, 0.4), pad(48, 64, 0.55), pad(36, 48, 0.32, 55, 2)) },
  // the tune is always there, even when only this layer plays
  { inst: 'cellos', gain: 0.85, pan: 0.15, rev: 0.35, opts: { art: 'sus' }, notes: cat(mel(4, MOTIF, 0.7, { tr: -12 }), mel(16, HYMN1, 0.66, { tr: -12 }), mel(24, HYMN2, 0.76, { tr: -12 }), mel(56, HIGH, 0.85, { tr: -12 })) },
  { inst: 'organ', gain: 0.34, pan: 0, rev: 0.5, opts: { stops: 'pedal' }, notes: cat([[at(32), N('D2'), 20.9, 0.5], [at(39), N('A1'), 2.9, 0.5], [at(40), N('Bb1'), 5.9, 0.5], [at(42), N('A1'), 1.45, 0.5], [at(42, 3), N('Bb1'), 1.45, 0.5], [at(43), N('A1'), 2.9, 0.5], [at(44), N('G1'), 5.9, 0.5], [at(46), N('A1'), 5.9, 0.55], [at(64), N('A1'), 20.9, 0.7], [at(0), N('D2'), 5.9, 0.6]]) },
  { inst: 'churchBell', gain: 0.4, pan: -0.35, rev: 0.7, notes: [[at(0), N('D3'), 6, 0.85], [at(32), N('D3'), 6, 0.55], [at(40), N('Bb2'), 6, 0.45], [at(48), N('D3'), 6, 0.9]] },
  // the quiet part is the music box and one child's voice: in the layer that never fades, so a player who runs away to rest hears them
  { inst: 'musicBox', gain: 0.58, pan: 0.1, rev: 0.5, human: 0.009, notes: cat(mel(32, MOTIF, 0.72, { tr: 12 }), mel(36, ANSWER, 0.72, { tr: 12 }), mel(40, 'Bb4:2 F5:1 Gb5:2 Eb5:1 | F5:6', 0.66, { tr: 12 }), mel(42, 'D5:2 A5:1 Bb5:2 G5:1 | A5:6', 0.72, { tr: 12 }), mel(44, 'Bb5:2 A5:1 G5:3 | Bb5:2 G5:1 E5:3 | D5:3 E5:3 | C#5:6', 0.66, { tr: 12 })) },
  { inst: 'treble', gain: 0.34, pan: -0.05, rev: 0.75, human: 0, notes: [phrase(36, 'D5:6 | F5:6 | G5:3 E5:3 | A5:6', 0.5, ['oo']), phrase(40, 'Bb4:2 F5:1 Gb5:2 Eb5:1 | F5:5.5', 0.62, ['oo', 'ah', 'oo', 'oo', 'ah']), phrase(42, 'D5:2 A5:1 Bb5:2 G5:1 | A5:5.5', 0.7, ['oo', 'ah', 'ah', 'oo', 'ah']), phrase(44, 'Bb5:2 A5:1 G5:3 | Bb5:2 G5:1 E5:3 | D5:3 E5:3 | C#5:5.5', 0.66, ['ah', 'ah', 'oo', 'ah', 'oo', 'oo', 'oo', 'oo', 'oo'])] },
];

// =============================================================== PULSE: see p1_pulse.mjs
const pulse = makePulse({ at, each, near, H });

// a run that arrives on the next downbeat: evenly filled from eighth e to the bar line
const sweep = (bar, e, names, v0, v1) => { const n = names.split(' '), st = (6 - e) / n.length; return n.map((x, i) => [at(bar, e + i * st), N(x), st * 0.5 * 1.1, v0 + (v1 - v0) * i / (n.length - 1)]); };
// one breath for the solo treble: the whole phrase as a legato line, in seconds

// =============================================================== LEAD: high strings, music box, celesta
const run = each(48, 63, (b) => { const o = []; for (let h = 0; h < 2; h++) { const c = H[b * 2 + h], t = []; for (let m = 74; t.length < 6; m++) if (c.pcs.includes(m % 12)) t.push(m); const p = (b * 2 + h) % 2 ? [4, 3, 2, 3, 1, 2] : [0, 1, 2, 1, 3, 2]; p.forEach((i, k) => o.push([at(b, h * 3 + k * 0.5), t[i], 0.2, k ? 0.5 : 0.8])); } return o; });
const lead = [
  { inst: 'violins', gain: 0.42, pan: -0.35, rev: 0.45, opts: { art: 'trem' }, notes: cat(mel(0, 'A5:6 | Bb5:3 A5:3 | F5:6 | E5:3 G5:3', 0.42), mel(4, 'F5:3 G5:3 | G5:3 E5:3 | F5:3 G5:3 | A5:6', 0.46), mel(64, 'E5:6 | F5:6 | G5:6 | Bb5:6 | C#6:6 | D6:6 | E6:3 G6:3<', 0.55, { end: 0.9 })) },
  { inst: 'violins', gain: 0.62, pan: -0.35, rev: 0.4, opts: { art: 'sus' }, notes: cat(mel(8, 'A5:3 G5:3 | F5:6 | D5:3 E5:3 | F5:3 D5:3 | D5:3 E5:3 | F5:3 A5:3 | Bb5:3 G5:3 | A5:3 C#6:3', 0.58, { end: 0.78 }), mel(16, HYMN1, 0.72, { tr: 12 }), mel(24, HYMN2, 0.84, { tr: 12 }), mel(56, HIGH, 0.9, { tr: 12 })) },
  { inst: 'violins', gain: 0.5, pan: -0.1, rev: 0.4, opts: { art: 'sus', seed: 9 }, notes: cat(mel(16, HYMN1, 0.66), mel(24, HYMN2, 0.8), mel(48, 'F5:3 G5:3 | A5:6 | F5:3 G5:3 | F5:6 | F5:3 G5:3 | A5:3 F5:3 | G5:3 D5:3 | F#5:6', 0.82)) },
  { inst: 'violins', gain: 0.36, pan: -0.5, rev: 0.3, opts: { art: 'spic' }, notes: cat(run, each(8, 16, (b) => { const o = []; for (let h = 0; h < 2; h++) { const c = H[b * 2 + h], t = []; for (let m = 69; t.length < 4; m++) if (c.pcs.includes(m % 12)) t.push(m); [t[0], t[1], t[2]].forEach((m, i) => o.push([at(b, h * 3 + i), m, 0.36, i ? 0.42 : 0.6])); } return o; })) },
  { inst: 'violas', gain: 0.4, pan: 0.15, rev: 0.4, opts: { art: 'sus' }, notes: cat(mel(24, 'F4:6 | A4:3 C5:3 | C5:3 G4:3 | Bb4:6 | A4:6 | F4:6 | E4:6 | E4:3 G4:3', 0.68)) },
  { inst: 'celesta', gain: 0.3, pan: -0.15, rev: 0.55, human: 0.01, notes: cat(each(32, 47, (b) => { const o = []; for (let h = 0; h < 2; h++) { const c = H[b * 2 + h], t = []; for (let m = 62; t.length < 4; m++) if (c.pcs.includes(m % 12)) t.push(m); [0, 2, 1].forEach((i, k) => k && o.push([at(b, h * 3 + k), t[i] + 12, 0.45, 0.4])); } return o; })) },
  { inst: 'soloViolin', gain: 0.34, pan: -0.2, rev: 0.6, opts: { art: 'sus' }, notes: cat(mel(36, 'F5:3 E5:3 | A5:6 | G5:3 Bb5:3 | A5:3 G5:3', 0.46), mel(44, 'G5:6 | Bb5:3 E5:3 | D5:6 | C#5:6<', 0.5, { end: 0.72 })) },
  { inst: 'violins', gain: 0.22, pan: 0, rev: 0.6, opts: { art: 'harm' }, notes: [[at(32), N('D6'), 11.8, 0.4], [at(36), N('D6'), 11.8, 0.4], [at(42), N('A5'), 5.9, 0.4]] },
  { inst: 'violins', gain: 0.4, pan: -0.3, rev: 0.4, human: 0.003, opts: { art: 'stac' }, notes: cat(
    sweep(15, 3, 'A4 B4 C#5 D5 E5 F5 G5 G#5', 0.5, 0.95), sweep(23, 3, 'E5 F5 G5 A5 B5 C#6 D6 E6', 0.5, 0.95),
    sweep(47, 0, 'A4 B4 C#5 D5 E5 F5 G5 A5 G5 A5 B5 C#6 D6 E6 F6 G6', 0.4, 1), sweep(55, 3, 'D5 E5 F#5 G5 A5 Bb5 C6 D6', 0.6, 1), sweep(63, 2, 'A6 G6 F6 E6 D6 C#6 Bb5 A5 G5 F5 E5 C#5', 0.95, 0.7)) },
  { inst: 'stringRiser', gain: 0.34, pan: -0.1, rev: 0.5, human: 0, notes: [[at(46), 57, 5.95, 0.6, { to: 81 }], [at(69), 57, 5.95, 0.85, { to: 86 }]] },
  { inst: 'revSwell', gain: 0.4, pan: 0, rev: 0.5, human: 0, notes: [[at(30), 50, 6, 0.6, { chord: [50, 57, 62, 65, 69] }], [at(14.5), 50, 4.5, 0.45, { chord: [57, 61, 64, 69] }]] },
  { inst: 'windup', gain: 0.5, pan: 0.3, rev: 0.4, human: 0, notes: [[at(30, 3), 60, 4.2, 0.6, { turns: 3 }]] },
  { inst: 'harp', gain: 0.32, pan: 0.35, rev: 0.5, human: 0.004, notes: cat(each(40, 46, (b) => { const t = up(H[b * 2], 46, 6); return t.map((m, i) => [at(b, i), m, 1.2, 0.5 - i * 0.03]); }), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [at(15, 2 + i * 0.5), [57, 61, 64, 69, 73, 76, 81, 85][i], 0.9, 0.42 + i * 0.04])) },
];

// =============================================================== CHOIR
const S1 = mel(16, HYMN1, 0.72, { syl: T_HYMN }), S2 = mel(24, HYMN2, 0.86, { syl: T_HYMN.slice(7).concat(T_HYMN) }), S3 = mel(56, HIGH, 0.95, { syl: [...T_MOTIF, 'gra', 'ti', 'a', 'no', 'bis', 'mi', 'se', 're', 're', 'no', 'bis', 'a'] });
const sylAt = (() => { const m = new Map(); for (const n of [...S1, ...S2, ...S3]) m.set(n[0].toFixed(2), n[4].syl); return (t) => m.get(t.toFixed(2)); })();
const words = (notes) => notes.map(([t, m, d, v, o]) => [t, m, d, v, { ...o, syl: sylAt(t) || 'a' }]); // the inner voices speak with the sopranos
const chant = (from, rows) => rows.flatMap(([n, v, syl], i) => [0, 2, 4].map((e, k) => [at(from + i, e), N(n), 0.62, v * (k ? 0.88 : 1), { syl: syl[k], rel: 0.09 }]));
const SY = [['skrip', 'tum', 'est'], ['skrip', 'tum', 'est'], ['in', 'li', 'bro'], ['in', 'li', 'bro'], ['no', 'men', 'tu'], ['no', 'men', 'tu'], ['ni', 'ko', 'la']];
const cv = [0.56, 0.62, 0.68, 0.75, 0.83, 0.91, 1];
const choir = [
  { inst: 'choirT', gain: 0.85, pan: 0.25, rev: 0.5, notes: cat(mel(8, MOTIF, 0.62, { tr: -12, syl: T_MOTIF }), mel(12, ANSWER, 0.74, { tr: -12, syl: T_ANSW, end: 0.84 }),
    words(mel(16, 'D4:6 | A3:6 | D4:6 | C4:6 | D4:3 Bb3:3 | A3:6 | Bb3:3 D4:3 | C#4:6', 0.62)), words(mel(24, 'D4:6 | C4:3 F4:3 | E4:3 G4:3 | Eb4:6 | D4:3 F4:3 | D4:6 | D4:3 Bb3:3 | C#4:3 E4:3', 0.76)),
    mel(48, MOTIF, 0.95, { syl: T_MOTIF }), mel(52, 'D4:2 A3:1 Bb3:2 C4:1 | D4:6 | Bb3:2 A3:1 G3:2 E3:1 | A3:3 D4:3', 0.95, { syl: T_ANSW }), words(mel(56, 'Bb3:3 C4:3 | Bb3:6 | Bb3:3 C4:3 | Bb3:6 | Bb3:3 C4:3 | D4:3 E4:3 | D4:3 D4:3 | G4:6', 0.9)),
    chant(64, [['A3', cv[0], SY[0]], ['Bb3', cv[1], SY[1]], ['A3', cv[2], SY[2]], ['Bb3', cv[3], SY[3]], ['C#4', cv[4], SY[4]], ['D4', cv[5], SY[5]], ['E4', cv[6], SY[6]]]), [[at(71), N('G4'), 0.55, 1, { syl: 'e', rel: 0.08 }]]) },
  { inst: 'choirB', gain: 0.95, pan: 0.4, rev: 0.45, notes: cat(mel(8, MOTIF, 0.64, { tr: -12, syl: T_MOTIF }), mel(12, 'Bb2:3 C3:3 | D3:6 | G2:3 E3:3 | A2:6', 0.76, { syl: ['ve', 'nox', 'rex', 'no', 'tu', 'est'] }),
    words(mel(16, 'D3:6 | C3:6 | Bb2:6 | A2:6 | G2:6 | F2:6 | E2:6 | A2:6', 0.72)), words(mel(24, 'D3:6 | F3:6 | E3:6 | G3:6 | A2:6 | Bb2:6 | G2:6 | A2:6', 0.84)),
    mel(48, MOTIF, 0.95, { tr: -12, syl: T_MOTIF }), mel(52, 'Bb2:3 C3:3 | D3:6 | Bb2:3 E3:3 | A2:3 F#3:3', 0.95, { syl: ['ve', 'nok', 'rex', 'no', 'tu', 'est', 'a'] }), words(mel(56, 'G2:3 Eb3:3 | D3:3 Bb2:3 | D3:6 | Eb3:6 | Eb3:3 F3:3 | G3:3 C#3:3 | F3:3 G3:3 | A2:6', 0.95)),
    chant(64, SY.map((s, i) => ['A2', cv[i] * 1.02, s])), [[at(71), N('A2'), 0.55, 1, { syl: 'e', rel: 0.08 }]]) },
  { inst: 'choirA', gain: 0.8, pan: -0.15, rev: 0.5, notes: cat(mel(12, 'D4:2 A4:1 Bb4:2 C5:1 | D5:6 | Bb4:2 A4:1 G4:2 E4:1 | A4:6<', 0.62, { syl: T_ANSW, end: 0.75 }),
    words(mel(16, 'F4:6 | A4:3 F4:3 | Bb4:3 F4:3 | F4:6 | G4:3 D4:3 | D4:6 | E4:6 | E4:6', 0.6)), words(mel(24, 'F4:6 | A4:3 C5:3 | C5:3 G4:3 | Bb4:6 | A4:6 | F4:6 | E4:6 | E4:3 G4:3', 0.74)),
    mel(36, 'D4:3 C4:3 | D4:6 | D4:3 Bb3:3 | C#4:3 E4:3 | F4:3 Gb4:3 | F4:6 | A4:3 Bb4:3 | A4:6 | G4:6 | G4:6 | E4:6< | G4:6<', 0.26, { opts: { syl: 'u' }, end: 0.5 }),
    mel(48, MOTIF, 0.92, { syl: T_MOTIF }), mel(52, ANSWER, 0.92, { syl: T_ANSW }), words(mel(56, 'D4:3 G4:3 | F4:6 | D4:6 | Eb4:6 | Eb4:3 F4:3 | G4:3 A4:3 | A4:3 Bb4:3 | C#5:6', 0.88)),
    mel(64, 'C#4:6 | D4:6 | E4:6 | G4:6 | A4:6 | Bb4:6 | C#5:6', 0.5, { opts: { syl: 'a' }, end: 1 }), [[at(71), N('C#5'), 0.55, 1, { syl: 'e', rel: 0.08 }]]) },
  { inst: 'choirS', gain: 0.8, pan: -0.35, rev: 0.55, notes: cat(S1, S2,
    mel(36, 'F4:3 E4:3 | F4:6 | G4:3 Bb4:3 | A4:3 C#5:3 | Db5:3 Eb5:3 | Db5:6 | D5:3 D5:3 | F5:6 | D5:6 | Bb4:6 | D5:6< | C#5:6<', 0.26, { opts: { syl: 'u' }, end: 0.5 }),
    mel(48, 'F5:3 G5:3 | A5:6 | F5:3 G5:3 | F5:6 | F5:3 G5:3 | A5:3 F5:3 | G5:3 D5:3 | F#5:6', 0.92, { syl: ['sanc', 'te', 'la', 'skrip', 'est', 'no', 've', 'nok', 'rex', 'ti', 'no', 'tu', 'est'] }), S3,
    mel(64, 'E4:6 | F4:6 | G4:6 | Bb4:6 | C#5:6 | D5:6 | E5:3 G5:3', 0.5, { opts: { syl: 'a' }, end: 1 }), [[at(71), N('E5'), 0.55, 1, { syl: 'e', rel: 0.08 }]]) },
  { inst: 'whisper', gain: 0.9, pan: 0, rev: 0.4, notes: cat(chant(64, SY.slice(0, 6).map((s, i) => [i % 2 ? 'A4' : 'A3', 0.75, s])), chant(34, [['A3', 0.42, SY[0]], ['A3', 0.42, SY[2]]]), chant(42, [['A3', 0.46, SY[4]], ['A3', 0.46, SY[6]]])) },
];

// =============================================================== BRASS: + organ tutti + tower bells
const blocks = (from, to, v, lo, n) => { const o = []; for (let h = from * 2; h < to * 2; h++) { const c = H[h], t = []; for (let m = lo; t.length < n; m++) if (c.pcs.includes(m % 12)) t.push(m); for (const m of t) o.push([h * 1.5, m, 1.42, v * (h % 2 ? 0.88 : 1)]); } return o; };
const roots = (from, to, v, lo) => { const o = []; for (let h = from * 2; h < to * 2; h++) o.push([h * 1.5, near(H[h].bass, lo), 1.42, v * (h % 2 ? 0.88 : 1)]); return o; };
const stabs = (rows) => rows.flatMap(([b, ns, v]) => [0, 2, 4].flatMap((e, k) => ns.split(' ').map((n) => [at(b, e), N(n), 0.45, v * (k ? 0.85 : 1), { stac: true }])));
const brass = [
  { inst: 'horn', gain: 0.85, pan: -0.35, rev: 0.5, notes: cat([[at(0), N('D3'), 2.9, 0.75, { cresc: 0 }], [at(2), N('D3'), 2.9, 0.55], [at(3), N('C#3'), 1.45, 0.55], [at(3, 3), N('E3'), 1.45, 0.62]], mel(4, MOTIF, 0.7), mel(8, 'F3:3 G3:3 | F3:6 | F3:3 G3:3 | F3:6 | F3:3 G3:3 | A3:6 | Bb3:3 G3:3 | A3:3 C#4:3', 0.5, { end: 0.75 }),
    mel(16, 'D4:6 | C4:6 | Bb3:3 D4:3 | C4:6 | D4:3 Bb3:3 | A3:6 | Bb3:3 G3:3 | A3:3 C#4:3', 0.55), mel(24, 'D4:6 | C4:3 F4:3 | E4:3 C4:3 | Eb4:3 G4:3 | F4:3 D4:3 | D4:6 | E4:3 D4:3 | C#4:3 E4:3', 0.75), mel(48, MOTIF, 0.92), mel(52, ANSWER, 0.92), mel(56, 'G4:2 D5:1 Eb5:2 C5:1 | D5:6 | Bb4:2 A4:1 F#4:2 A4:1 | G4:6 | G3:2 Bb3:1 A3:2 C4:1 | Bb3:2 D4:1 C#4:2 E4:1 | D4:2 F4:1 E4:2 G4:1 | A4:6!', 0.95)) },
  { inst: 'trombone', gain: 0.42, pan: 0.3, rev: 0.4, notes: cat(blocks(12, 15, 0.5, 50, 3), blocks(24, 31, 0.6, 50, 3), blocks(48, 63, 0.86, 50, 3), [[at(63), N('G3'), 2.9, 1], [at(63), N('C#4'), 2.9, 1], [at(63), N('E4'), 2.9, 1]]) },
  { inst: 'lowBrass', gain: 0.6, pan: 0.2, rev: 0.38, notes: cat([[at(0), N('D2'), 1.4, 0.95], [at(4), N('D2'), 1.4, 0.7]], roots(12, 15, 0.6, 38), [[at(15), N('A2'), 2.9, 0.7]], roots(24, 32, 0.66, 38), roots(48, 64, 0.95, 38), stabs([[64, 'A2', 0.8], [65, 'A2', 0.68], [66, 'A2', 0.74], [67, 'A2', 0.8], [68, 'A2', 0.86], [69, 'A2', 0.92], [70, 'A2', 1]]), [[at(71), N('A2'), 0.5, 1, { stac: true }]]) },
  { inst: 'trombone', gain: 0.5, pan: 0.35, rev: 0.4, notes: cat(stabs([[66, 'G3 C#4', 0.6], [67, 'G3 D4', 0.68], [68, 'G3 C#4 E4', 0.78], [69, 'Bb3 D4 F4', 0.88], [70, 'G3 C#4 E4', 1]]), [[at(71), N('G3'), 0.5, 1, { stac: true }], [at(71), N('C#4'), 0.5, 1, { stac: true }], [at(71), N('E4'), 0.5, 1, { stac: true }]]) },
  { inst: 'trumpet', gain: 0.8, pan: 0.05, rev: 0.45, notes: cat(mel(25, 'F4:2 G4:1 A4:3! | G4:3 E4:3 | G4:2 F4:1 Eb4:3 | F4:3 D4:3', 0.7), mel(52, 'F4:3 G4:3 | A4:3 F4:3 | G4:6 | F#4:6', 0.8), mel(56, HIGH, 0.92), stabs([[69, 'D4 F4', 0.75], [70, 'E4 G4', 0.95]]), [[at(71), N('A4'), 0.5, 1, { stac: true }]]) },
  { inst: 'organ', gain: 0.42, pan: 0, rev: 0.55, opts: { stops: 'plenum' }, notes: cat(blocks(48, 63, 0.85, 62, 4), roots(48, 63, 0.95, 38), roots(48, 63, 0.9, 26), ['A1', 'A2', 'G3', 'C#4', 'E4', 'A4', 'C#5'].map((n) => [at(63), N(n), 2.9, 0.95]), blocks(24, 32, 0.45, 62, 3)) },
  { inst: 'tubularBell', gain: 0.6, pan: -0.15, rev: 0.6, notes: cat([[at(0), N('D4'), 5, 0.8]], [[at(16), N('D4'), 4, 0.6], [at(20), N('G4'), 2.8, 0.5, { damp: true }], [at(24), N('D4'), 2.9, 0.7, { damp: true }], [at(28), N('A4'), 2.8, 0.6, { damp: true }]], mel(48, MOTIF, 0.85), mel(52, ANSWER, 0.85), mel(56, 'G4:6 | D5:6 | Bb4:3 F#4:3 | G4:6 | G4:3 A4:3 | Bb4:3 C#5:3 | D5:3 E5:3 | A4:6', 0.85)) },
];

const clean = (s) => s.replace(/\/.*/, '').replace('m7b5', 'dim').replace('sus4', '');
const chords = []; H.forEach((c, i) => { const s = clean(c.sym); if (!chords.length || chords[chords.length - 1][1] !== s) chords.push([i * 1.5, s]); });
export default {
  name: 'p1', bpm: 150, beatsPerBar: 3, bars: 72, loop: true, chords, motif: [62, 69, 70, 67, 69, 65, 64, 61, 62],
  meta: { felt: '6/8', sections: { A: 0, A2: 8, B: 16, C: 32, D: 48, E: 64 } },
  levels: { bed: -19.55, lead: -22, choir: -20.6 }, // these keep every other section exactly where it was mixed
  stems: { bed, pulse, lead, choir, brass },
};
export { H, BARS };
