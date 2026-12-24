// S72: loudness of every TRACK of a score by section, so gains can be set by data (nobody here can listen).
//   node notes/music/balance.mjs title [barsPerBlock=4] [stem]     dB (unweighted-ish LUFS, dry, gain included). Runs the tracks in parallel, ~3 s.
import { readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import * as M from './mixlib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), SR = 48000, [name, per = '4', stemArg, idx] = process.argv.slice(2);
const score = (await import(pathToFileURL(path.join(HERE, 'scores', name + '.mjs')).href)).default;
const spb = 60 / score.bpm, bpb = score.beatsPerBar || 4, blocks = Math.ceil(score.bars / +per), secs = +per * bpb * spb;
const list = Object.entries(score.stems).flatMap(([s, tr]) => (stemArg && stemArg !== '-' && s !== stemArg ? [] : tr.map((t, i) => [s, i, t])));
if (idx === undefined) {
  const J = 8, out = []; await Promise.all(Array.from({ length: J }, (_, j) => new Promise((ok) => { const c = spawn(process.execPath, [fileURLToPath(import.meta.url), name, per, stemArg || '-', `${j}/${J}`]); let o = ''; c.stdout.on('data', (d) => (o += d)); c.stderr.on('data', (d) => (o += d)); c.on('close', () => { out.push(...o.trim().split('\n').filter(Boolean)); ok(); }); })));
  out.sort((a, b) => parseInt(a) - parseInt(b)); console.log('bars'.padEnd(32) + Array.from({ length: blocks }, (_, b) => String(b * +per).padStart(6)).join('')); out.forEach((l) => console.log(l)); process.exit();
}
const [j, J] = idx.split('/').map(Number), reg = {};
for (const f of readdirSync(path.join(HERE, 'inst')).filter((f) => f.endsWith('.mjs'))) try { Object.assign(reg, await import(pathToFileURL(path.join(HERE, 'inst', f)).href)); } catch (e) { if (!j) console.log('999 broken: ' + f + ' ' + e.message); }
list.forEach(([s, i, tr], k) => {
  if (k % J !== j) return; const fn = reg[tr.inst]; if (!fn) return console.log(`${k} ${s}/${tr.inst} MISSING`);
  const N = Math.round(score.bars * bpb * spb * SR), L = new Float32Array(N), R = new Float32Array(N), g = tr.gain ?? 1, cache = new Map(); let c = 0;
  for (const [beat, midi, dur, vel = .7, over] of tr.notes) { const o = { seed: 1 + (c++ % 4), ...(tr.opts || {}), ...(over || {}) }, key = [midi, dur, vel.toFixed(2), JSON.stringify(o)].join(); let b = cache.get(key); if (!b) cache.set(key, (b = fn(SR, midi, dur * spb, vel, o))); const l = b.L || b, r = b.R || b, s0 = Math.round((beat * spb - (b.pre || 0)) * SR); for (let q = 0; q < l.length; q++) { let z = (s0 + q) % N; if (z < 0) z += N; if (!score.loop && s0 + q >= N) break; L[z] += l[q] * g; R[z] += r[q] * g; } }
  const lu = M.lufs(L, R).blocks, row = []; for (let b = 0; b < blocks; b++) { const x = lu.slice(Math.floor(b * secs / .1), Math.floor((b + 1) * secs / .1)); const e = 10 * Math.log10(x.reduce((a, v) => a + 10 ** (v / 10), 0) / Math.max(1, x.length) + 1e-9); row.push(e < -75 ? '    ..' : e.toFixed(0).padStart(6)); }
  console.log(`${String(k).padStart(2)} ${(s + '/' + tr.inst).padEnd(22)} g${g.toFixed(2)} ` + row.join(''));
});
