// THE READING: he unrolls the list and reads your worst habits aloud. He talks over this, so 200-2000 Hz stays thin:
// a deep D under the floor, somebody knocking, a crowd whispering children's names, a music box that knows the tune
// except for one note, and a high D/Eb that closes in on itself a little more with every bar. 8 bars of 4/4 on the phase 2 grid.
let s = 20; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const BARS = 8, B = 4, END = BARS * B;

// --- the floor: two long bows that take over from each other, so the loop has no seam
const basses = [], cellos = [], pedal = [];
for (const h of [0, 16]) {
  basses.push([h, 38, 17, 0.42, { att: 1.2, rel: 1.1 }], [h, 26, 17, 0.5, { att: 1.2, rel: 1.1 }]);
  cellos.push([h, 38, 17, 0.4, { art: 'pont', att: 1.5, rel: 1.2, vib: 0.1 }]);
  pedal.push([h, 26, 16.6, 0.5], [h, 38, 16.6, 0.35]);
}
// --- knocking: a heart, and knuckles on a door. It leans in towards the end of the page
const heart = [], skin = [], knock = [];
for (let b = 0; b < BARS; b++) {
  const g = 0.55 + 0.055 * b, t = b * B;
  for (const h of b >= 6 ? [0, 2] : [0]) {
    heart.push([t + h, 36, 1.2, g], [t + h + 0.62, 34, 1.4, g * 0.72]);
    skin.push([t + h, 43, 0.6, g * 0.55], [t + h + 0.62, 41, 0.6, g * 0.36]);
  }
  if (b % 2 === 1) for (const k of b === 7 ? [2, 2.5, 3, 3.5] : [2.5, 3, 3.5]) knock.push([t + k, 46, 0.3, (b === 7 ? 0.6 : 0.42) + k * 0.05]);
}
// --- the crowd: names, names, names. Closer and more of them every bar, then all at once nothing
const NAMES = 'an na|pe ter|li sa|to mas|ma ri a|no ra|yo han|e va|lu kas|fe liks|klar a|si mon|i da|mat ti|ro sa|ya kob'.split('|').map((n) => n.split(' '));
const near = [], far = []; let n = 0;
for (let b = 0; b < BARS; b++) {
  const many = b === 7 ? 3 : 2 + Math.floor(b * 0.9);
  for (let i = 0; i < many; i++) {
    let t = b * B + (i / many) * B * (b === 7 ? 0.5 : 0.95) + r() * 0.5; const name = NAMES[n++ % NAMES.length], kid = r() < 0.6, v = 0.35 + b * 0.05 + r() * 0.15, track = r() < 0.4 ? near : far;
    name.forEach((syl, k) => { const last = k === name.length - 1, d = last ? 0.75 : 0.42; track.push([t, kid ? 67 : 53, d, v * (k ? 0.8 : 1), { syl, n: track === near ? 1 : 3, seed: 1 + n * 7 + k, tract: kid ? 1.24 : 0.96 }]); t += d; });
  }
}
// --- the music box: D A Bb G A F E C# and then, instead of home, Eb. It is running down
const TUNE = [[0, 86], [2, 93], [4, 94], [6.05, 91], [8.1, 93], [14.1, 89], [16.3, 88], [18.6, 85], [21.2, 87]];
const box = TUNE.map(([t, m], i) => [t, m, 3, i === 8 ? 0.8 : 0.62 - i * 0.015]);
box.push([21.2, 75, 3, 0.4], [27.5, 87, 2, 0.34]); // the wrong note again, as if it had to be sure
// --- the wire: D against Eb, a hair closer every bar
const low = [], high = [];
for (let b = 0; b < BARS; b++) {
  const v = 0.26 + b * 0.055, up = 99 - b * 0.115, was = b ? 99 - (b - 1) * 0.115 : 98.3;
  low.push([b * B, 98, B + 0.6, v, { from: 98, att: 0.5, rel: 0.45 }]); high.push([b * B, up, B + 0.6, v, { from: was, glide: 0.5, att: 0.5, rel: 0.45 }]);
}
export default {
  name: 'reading', bpm: 150, beatsPerBar: B, bars: BARS, loop: true, levels: { full: -20 }, wet: 1.1,
  eq: { full: [['peak', 420, 0.7, -5], ['peak', 1100, 0.8, -4]] },
  chords: [[0, 'Dm']],
  stems: { full: [
    { inst: 'basses', gain: 0.75, pan: 0.15, rev: 0.25, notes: basses },
    { inst: 'cellos', gain: 0.32, pan: -0.2, rev: 0.4, notes: cellos },
    { inst: 'organ', gain: 0.55, rev: 0.3, opts: { stops: 'pedal' }, notes: pedal },
    { inst: 'bassDrum', gain: 0.8, rev: 0.25, human: 0, notes: heart },
    { inst: 'taiko', gain: 0.4, rev: 0.25, human: 0, notes: skin },
    { inst: 'taikoRim', gain: 1.7, pan: 0.45, rev: 0.6, human: 0.004, notes: knock },
    { inst: 'whisper', gain: 1.1, pan: -0.5, rev: 0.12, notes: near.filter((_, i) => i % 2) },
    { inst: 'whisper', gain: 1.1, pan: 0.55, rev: 0.12, notes: near.filter((_, i) => !(i % 2)) },
    { inst: 'whisper', gain: 0.65, pan: 0, rev: 0.6, notes: far },
    { inst: 'musicBox', gain: 0.8, pan: 0.3, rev: 0.4, notes: box },
    { inst: 'violins', gain: 0.52, pan: -0.5, rev: 0.6, opts: { art: 'harm', n: 6, vib: 0 }, notes: low },
    { inst: 'violins', gain: 0.52, pan: 0.5, rev: 0.6, opts: { art: 'harm', n: 6, vib: 0 }, notes: high },
    { inst: 'churchBell', gain: 0.28, rev: 0.7, notes: [[0, 38, 8, 0.5]] },
  ] },
};
