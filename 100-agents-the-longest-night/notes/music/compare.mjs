// Old against new version of a battle piece, bar by bar: is the full mix still the same, and what is left when only the low strings play?
//   node notes/music/compare.mjs p1 /path/to/old/folder
import { readFileSync } from 'node:fs'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
const run = promisify(execFile), [name, old] = process.argv.slice(2), DIR = new URL('../../assets/music/', import.meta.url).pathname, SR = 16000;
const m = JSON.parse(readFileSync(DIR + name + '.json', 'utf8')), stems = Object.entries(m.stems), bar = m.beatsPerBar * 60 / m.bpm;
const dec = async (f) => { const { stdout } = await run('ffmpeg', ['-v', 'error', '-threads', '1', '-i', f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { encoding: 'buffer', maxBuffer: 1 << 28 }); return new Float32Array(stdout.buffer, stdout.byteOffset, stdout.length >> 2); };
const A = {}, B = {}; await Promise.all(stems.flatMap(([k, f]) => [dec(old + '/' + f).then((x) => (A[k] = x)), dec(DIR + f).then((x) => (B[k] = x))]));
const db = (e) => 10 * Math.log10(e + 1e-12), sum = (S, ks, b) => { const i0 = Math.round((m.pad + b * bar) * SR), n = Math.round(bar * SR); let e = 0; for (let i = i0; i < i0 + n; i++) { let v = 0; for (const k of ks) v += S[k]?.[i] || 0; e += v * v; } return db(e / n); };
const all = stems.map(([k]) => k), low = all.filter((k) => k === 'bed' || k === 'base'); let worst = 0, line = '';
for (let b = 0; b < m.bars; b++) { const d = sum(B, all, b) - sum(A, all, b); if (Math.abs(d) > Math.abs(worst)) worst = d; if (b % 8 === 0) line += `\n bar ${String(b).padStart(2)}: `; line += `${d >= 0 ? '+' : ''}${d.toFixed(1)}/${sum(A, low, b).toFixed(0)}>${sum(B, low, b).toFixed(0)}  `; }
console.log('per bar: change of the full mix in dB / low strings alone old>new in dB' + line); console.log('largest change of the full mix: ' + worst.toFixed(1) + ' dB');
