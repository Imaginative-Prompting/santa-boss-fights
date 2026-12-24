// Every shipped piece: loop seams (does the end run into the beginning?), peak, DC, silence at the end of one-shots.   node notes/music/seams.mjs [name ...]
import { readFileSync, readdirSync } from 'node:fs'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
const run = promisify(execFile), DIR = new URL('../../assets/music/', import.meta.url).pathname, only = process.argv.slice(2);
const dec = async (f) => { const { stdout } = await run('ffmpeg', ['-v', 'error', '-threads', '1', '-i', DIR + f, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { encoding: 'buffer', maxBuffer: 1 << 28 }); return new Float32Array(stdout.buffer, stdout.byteOffset, stdout.length >> 2); };
const jobs = []; for (const j of readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'stingers.json')) { const m = JSON.parse(readFileSync(DIR + j)); if (only.length && !only.includes(m.name)) continue; for (const [k, f] of Object.entries(m.stems)) jobs.push([m, k, f]); }
const db = (x) => (20 * Math.log10(x + 1e-9)).toFixed(1).padStart(6); let bad = 0;
async function one([m, k, f]) {
  const x = await dec(f), sr = 48000; let peak = 0, dc = 0; for (const v of x) { peak = Math.max(peak, Math.abs(v)); dc += v; } dc /= x.length; let note = '';
  if (m.loop) { const a = Math.round(m.loopStart * sr), b = Math.round(m.loopEnd * sr), w = 2400; let d = 0, e = 0, jump = 0, usual = 0;
    for (let i = -w; i < w; i++) { d += (x[a + i] - x[b + i]) ** 2; e += x[a + i] ** 2 + x[b + i] ** 2; } jump = Math.abs(x[b - 1] - x[a]); for (let i = b - w; i < b; i++) usual = Math.max(usual, Math.abs(x[i] - x[i - 1]));
    const err = Math.sqrt(2 * d / (e + 1e-12)), q = e / (4 * w) < 1e-8; note = `seam: difference ${(100 * err).toFixed(1)} %  step ${jump.toFixed(4)} (usual ${usual.toFixed(4)})${q ? ' (silent there)' : ''}`; if (!q && (err > 0.25 || jump > usual * 1.5 + 0.002)) { note += '   <-- CHECK'; bad++; }
  } else { const n = Math.round(0.05 * sr); let e = 0; for (let i = x.length - n - 1200; i < x.length - 1200; i++) e = Math.max(e, Math.abs(x[i])); note = `last 50 ms peak ${db(e)} dB`; if (e > 0.01) { note += '   <-- ends too early'; bad++; } }
  if (peak > 0.999) { note += '   <-- clips'; bad++; } if (Math.abs(dc) > 0.003) { note += '   <-- DC ' + dc.toFixed(4); bad++; }
  console.log(`${f.padEnd(26)} ${(x.length / sr).toFixed(2).padStart(6)} s  peak ${db(peak)} dB  ${note}`);
}
let i = 0; await Promise.all([0, 1, 2].map(async () => { while (i < jobs.length) await one(jobs[i++]); })); console.log(bad ? bad + ' to look at' : 'all clean');
