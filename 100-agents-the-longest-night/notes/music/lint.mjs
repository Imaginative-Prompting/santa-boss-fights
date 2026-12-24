// Nobody can listen to the score here, so this reads it: wrong notes, clashes, ranges, holes, density.
//   node notes/music/lint.mjs p1            problems + one line per bar       node notes/music/lint.mjs p1 --tune lead  the top line of a stem as note names
import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), name = process.argv[2], tuneOf = process.argv.includes('--tune') ? process.argv[process.argv.indexOf('--tune') + 1] : null;
const score = (await import(pathToFileURL(path.join(HERE, 'scores', name + '.mjs')).href)).default, bpb = score.beatsPerBar || 4, total = score.bars * bpb;
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, NN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'], nn = (m) => NN[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
export function chordPcs(sym) { const m = /^([A-G])([#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(sym || ''); if (!m) return null; const r = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12, q = m[3]; let iv = /^(m(?!aj)|min|-)/.test(q) ? [0, 3, 7] : /dim|o/.test(q) ? [0, 3, 6] : /aug|\+/.test(q) ? [0, 4, 8] : /sus4/.test(q) ? [0, 5, 7] : /sus2/.test(q) ? [0, 2, 7] : /5$/.test(q) && !/b5/.test(q) ? [0, 7] : [0, 4, 7]; if (/maj7/.test(q)) iv.push(11); else if (/dim7|o7/.test(q)) iv.push(9); else if (/7|9/.test(q)) iv.push(10); if (/6/.test(q)) iv.push(9); if (/9/.test(q)) iv.push(/b9/.test(q) ? 1 : 2); const s = new Set(iv.map((x) => (r + x) % 12)); if (m[4]) s.add((PC[m[4][0]] + (m[4][1] === '#' ? 1 : m[4][1] === 'b' ? 11 : 0)) % 12); return s; }
const RANGE = [[/bass(es|Sus|Pizz)|^basses/i, 24, 60], [/cello/i, 36, 81], [/viola/i, 48, 88], [/violin/i, 55, 100], [/choirS|treble/, 57, 84], [/choirA/, 53, 77], [/choirT/, 46, 70], [/choirB/, 36, 64], [/choirMen/, 36, 70], [/choirWomen/, 53, 84], [/horn/i, 34, 77], [/trombone/i, 28, 72], [/trumpet/i, 52, 86], [/tuba/i, 22, 58], [/timpani/i, 36, 62], [/glock/i, 72, 108], [/celesta|musicBox/i, 55, 108]];
const UNPITCHED = /crash|sleigh|taiko|drum|snare|cymbal|anvil|tamtam|whisper|riser|cluster|fall|click|ratchet|wind|swell|chain|fx/i;
const all = []; for (const [s, trs] of Object.entries(score.stems)) for (const t of trs) for (const n of t.notes) all.push({ s, inst: t.inst, b: n[0], m: n[1], d: n[2], v: (n[3] ?? 0.7) * (t.gain ?? 1), un: UNPITCHED.test(t.inst) || n[4]?.fx || t.opts?.fx });
const probs = [];
for (const n of all) { if (!isFinite(n.b) || !isFinite(n.m) || !(n.d > 0) || !isFinite(n.v)) probs.push(`broken note ${JSON.stringify(n)}`); if (n.b < 0 || n.b >= total) probs.push(`${n.s}/${n.inst} note at beat ${n.b} is outside 0..${total}`); if (!n.un) { const r = RANGE.find((r) => r[0].test(n.inst)); if (r && (n.m < r[1] || n.m > r[2])) probs.push(`bar ${Math.floor(n.b / bpb)} ${n.s}/${n.inst} ${nn(n.m)} is out of its range`); } }
const ch = (score.chords || []).map(([b, c]) => [b, c]).sort((a, b) => a[0] - b[0]); const isBars = ch.length > 3 && ch[ch.length - 1][0] <= score.bars && ch.length > score.bars / 3 && ch[1][0] - ch[0][0] === 1;
const at = (b) => { let r = null; for (const [x, c] of ch) if (x * (isBars ? bpb : 1) <= b + 1e-6) r = c; return r; };
let out = []; const step = 0.5;
for (let bar = 0; bar < score.bars; bar++) {
  const cl = new Map(), nct = new Map(); let dens = 0, pcs = new Set(); for (const n of all) if (n.b >= bar * bpb && n.b < (bar + 1) * bpb) dens++;
  for (let b = bar * bpb; b < (bar + 1) * bpb; b += step) {
    const snd = all.filter((n) => !n.un && n.b <= b + 0.02 && n.b + n.d > b + 0.3), c = chordPcs(at(b)); for (const n of snd) pcs.add(((n.m % 12) + 12) % 12);
    if (c) for (const n of snd) if (!c.has(((n.m % 12) + 12) % 12)) { const k = n.s + '/' + n.inst + ' ' + nn(n.m) + ' over ' + at(b); nct.set(k, (nct.get(k) || 0) + step); }
    for (let i = 0; i < snd.length; i++) for (let j = i + 1; j < snd.length; j++) { const a = snd[i], d = snd[j]; if (a.v < 0.12 || d.v < 0.12) continue; const iv = Math.abs(a.m - d.m); if (iv === 1 || iv === 13) { const k = `${a.s}/${a.inst} ${nn(a.m)} x ${d.s}/${d.inst} ${nn(d.m)}`; cl.set(k, (cl.get(k) || 0) + step); } }
  }
  const bad = [...cl].filter(([, t]) => t >= 1), long = [...nct].filter(([, t]) => t >= 1.5);
  if (bad.length) probs.push(`bar ${bar} CLASH (semitone held): ${bad.slice(0, 4).map(([k, t]) => k + ' ' + t + ' beats').join(' | ')}`);
  if (long.length) probs.push(`bar ${bar} not in the chord: ${long.slice(0, 5).map(([k, t]) => k + ' ' + t + ' b').join(' | ')}`);
  const syms = [...new Set(Array.from({ length: bpb * 2 }, (_, i) => at(bar * bpb + i / 2)))].join(' '); out.push(`${String(bar).padStart(3)} ${syms.padEnd(12)} ${String(dens).padStart(3)} notes  ${Object.keys(score.stems).map((s) => s[0] + ':' + all.filter((n) => n.s === s && n.b >= bar * bpb && n.b < (bar + 1) * bpb).length).join(' ').padEnd(34)} ${[...pcs].sort((a, b) => a - b).map((p) => NN[p]).join(' ')}`);
}
for (const s of Object.keys(score.stems)) { let hole = 0; for (let bar = 0; bar <= score.bars; bar++) { const on = bar < score.bars && all.some((n) => n.s === s && n.b < (bar + 1) * bpb && n.b + n.d > bar * bpb); if (!on) hole++; else { if (hole >= 4) probs.push(`stem ${s} is silent for ${hole} bars before bar ${bar}`); hole = 0; } if (bar === score.bars && hole > 4) probs.push(`stem ${s} is silent for the last ${hole - 1} bars`); } }
if (!ch.length) probs.push('no chords:[...] line: stingers will not know the key');
if (tuneOf) { const ns = all.filter((n) => n.s === tuneOf && !n.un).sort((a, b) => a.b - b.b || b.m - a.m), top = []; for (const n of ns) if (!top.length || n.b > top[top.length - 1].b + 0.01) top.push(n); let l = ''; let last = -1; for (const n of top) { const bar = Math.floor(n.b / bpb); if (bar !== last) { l += (bar % 4 === 0 ? '\n' + String(bar).padStart(3) + ' ' + String(at(n.b) || '').padEnd(5) : '') + ' | '; last = bar; } l += nn(n.m) + '(' + n.d + ') '; } console.log(l); }
else { console.log(out.join('\n')); console.log(`\n${all.length} notes, ${probs.length} remarks`); console.log(probs.slice(0, 60).join('\n')); }
