// The elves sing for you, phase 1. A children's descant on the harmony of p1.mjs, same length, silent when they are afraid.
// 'Non es solus, lux in nocte, surge': you are not alone, light in the night, get up.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const N = (s) => { const m = /^([A-G])([#b]*)(\d)$/.exec(s); let v = PC[m[1]] + 12 * (+m[3] + 1); for (const c of m[2]) v += c === '#' ? 1 : -1; return v; };
const WORDS = 'non es so lus lux in nok te sur ge sur ge'.split(' ');
let w = 0;
function mel(bar, str, vel, { words = true, end = null, opts = {} } = {}) {
  const out = [], n = str.split(/\s+/).filter((t) => t !== '|').length; let e = 0, k = 0, prev = null;
  for (const tok of str.trim().split(/\s+/)) {
    if (tok === '|') { if (e % 6) throw new Error('p1_elves bar ' + bar + ': off the bar line'); continue; }
    const [p, d] = tok.split(':'), len = +d;
    if (p !== 'r') { const v = end == null ? vel : vel + (end - vel) * k / Math.max(1, n - 1); out.push([bar * 3 + e / 2, N(p), len / 2 * 0.97, v, { ...opts, syl: words ? WORDS[w++ % WORDS.length] : 'u', ...(prev && Math.abs(prev - N(p)) < 5 && !words ? { from: prev } : {}) }]); prev = N(p); }
    e += len; k++;
  }
  return out;
}
const start = () => { w = 0; };
start(); const top = [
  // A': only a hum behind the monks
  ...mel(12, 'F5:3 E5:3 | A5:6 | G5:3 Bb5:3 | A5:6', 0.34, { words: false }),
  // B: over the great hymn
  ...mel(16, 'F5:6 | A5:6 | Bb5:3 F5:3 | A5:6 | G5:3 Bb5:3 | A5:6 | Bb5:3 G5:3 | E5:6', 0.6),
  ...mel(24, 'A5:6 | C6:6 | G5:3 C6:3 | Bb5:6 | A5:3 D6:3 | D6:6 | Bb5:3 G5:3 | A5:3 C#6:3', 0.7, { end: 0.85 }),
  // C: silence, the music box is theirs too; then somebody dares
  ...mel(44, 'G5:6 | Bb5:6 | A5:6 | A5:3 C#6:3', 0.36, { words: false, end: 0.62 }),
];
start(); const tutti = [
  // D: his own tune, an octave higher, with their own words
  ...mel(48, 'D5:2 A5:1 Bb5:2 G5:1 | A5:6 | F5:2 E5:1 C#5:2 E5:1 | D5:6', 0.86),
  ...mel(52, 'D5:2 A5:1 Bb5:2 C6:1 | D6:6 | Bb5:2 A5:1 G5:2 E5:1 | A5:6', 0.9),
  ...mel(56, 'Bb5:3 C6:3 | D6:6 | Bb5:3 A5:3 | G5:6 | Bb5:3 C6:3 | D6:3 C#6:3 | D6:3 Bb5:3 | A5:3 C#6:3', 0.92),
  ...mel(70, 'r:6 | A5:3 A5:3', 0.6),
];
start(); const low = [
  ...mel(24, 'F5:6 | A5:6 | E5:3 G5:3 | G5:6 | F5:3 A5:3 | F5:6 | G5:3 E5:3 | E5:3 A5:3', 0.55, { end: 0.7 }),
  ...mel(56, 'G5:3 G5:3 | F5:6 | G5:3 F#5:3 | Eb5:6 | G5:3 A5:3 | Bb5:3 A5:3 | A5:3 G5:3 | G5:3 A5:3', 0.78),
];
const kid = { tract: 1.17, vib: 0.3, breath: 0.4, n: 7, bright: 0.9, width: 0.7 };
export default {
  name: 'p1_elves', bpm: 150, beatsPerBar: 3, bars: 72, loop: true, mono: true, levels: { full: -22 }, wet: 1.15,
  eq: { full: [['hp', 260, 0.7, 0], ['hs', 5200, 0.7, 3]] }, chords: [[0, 'Dm']],
  stems: { full: [
    { inst: 'choirS', gain: 0.8, pan: -0.45, rev: 0.75, human: 0.012, opts: { ...kid }, notes: [...top, ...tutti] },
    { inst: 'choirS', gain: 0.7, pan: 0.5, rev: 0.8, human: 0.016, opts: { ...kid, tract: 1.23 }, notes: [...top, ...tutti].map(([t, m, d, v, o]) => [t + 0.02, m, d, v * 0.92, o]) },
    { inst: 'choirS', gain: 0.6, pan: 0.05, rev: 0.7, human: 0.012, opts: { ...kid, tract: 1.12 }, notes: low },
  ] },
};
