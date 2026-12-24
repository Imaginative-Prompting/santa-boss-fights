// The score renderer: score data + our own instruments -> stems (mp3) + assets/music/<score>.json
//   node notes/music/render.mjs p1            all stems in parallel, then measures the full mix
//   node notes/music/render.mjs p1 choir      one stem            node notes/music/render.mjs p1 --only json
//   score.mono:true | ['stem'] writes one channel (half the file, half the memory in the browser)
//   score.gates:[[7.6,8.4,.06]] cuts everything (hall too) dead between two moments (seconds)
//   options: --bars 0-8 (hear/measure only these bars -> $TMPDIR, nothing in assets is touched)   --dry (no reverb)   --wav (also keep a wav in $TMPDIR)
import { readdirSync, writeFileSync, readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import * as M from './mixlib.mjs';
const { SR } = M, HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.resolve(HERE, '../../assets/music'); mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2), flag = (n) => args.includes(n), val = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const pos = args.filter((a, i) => !a.startsWith('--') && !['--bars', '--only'].includes(args[i - 1])), name = pos[0], stemArg = pos[1];
if (!name) { console.log('usage: node notes/music/render.mjs <score> [stem] [--bars a-b] [--dry] [--wav]'); process.exit(1); }
const score = (await import(pathToFileURL(path.join(HERE, 'scores', name + '.mjs')).href)).default;
const spb = 60 / score.bpm, bpb = score.beatsPerBar || 4, PAD = 1.0, TMP = process.env.TMPDIR || '/tmp';
const range = val('--bars')?.split('-').map(Number), totalBeats = score.bars * bpb, loopLen = Math.round(totalBeats * spb * SR), loop = score.loop !== false && !range;
// where everything sits in the mix, before the runtime faders (LUFS per stem); a score can say levels:{bed:-21}
const LEVELS = { base: -21, bed: -21, pulse: -22, lead: -21, choir: -20, brass: -19.5, high: -20, full: -16, ...(score.levels || {}) };

function writeJson() {
  const stems = {}; for (const s of Object.keys(score.stems)) stems[s] = `${name}_${s}.mp3`;
  const lead = loop ? PAD : 0;
  const j = { name, bpm: score.bpm, beatsPerBar: bpb, bars: score.bars, loop: loop, seconds: loopLen / SR, loopStart: lead, loopEnd: lead + loopLen / SR, pad: lead, samples: loopLen, sampleRate: SR, tail: loop ? 1 : (score.tail ?? 4), stems, chords: score.chords || [], motif: score.motif || [62, 69, 70, 67, 69, 65, 64, 61, 62], meta: score.meta || {} };
  writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(j)); return j;
}
if (val('--only') === 'json') { writeJson(); console.log('json written'); process.exit(0); }

if (!stemArg) { // conductor: one process per stem
  const t0 = Date.now(), names = Object.keys(score.stems);
  const res = await Promise.all(names.map((s) => new Promise((ok) => { const c = spawn(process.execPath, [fileURLToPath(import.meta.url), name, s, '--raw', ...args.filter((a) => a !== name)], { stdio: ['ignore', 'pipe', 'pipe'] }); let o = ''; c.stdout.on('data', (d) => o += d); c.stderr.on('data', (d) => o += d); c.on('close', (code) => { process.stdout.write(o); ok(code); }); })));
  if (!range) writeJson();
  // the full mix, all faders up: what the player hears at the peak of the fight
  let L = null, R = null; for (const s of names) { const f = path.join(TMP, `raw_${name}_${s}.f32`); if (!existsSync(f)) continue; const b = readFileSync(f), a = new Float32Array(b.buffer, b.byteOffset, b.length / 4), n = a.length / 2; L ??= new Float32Array(n); R ??= new Float32Array(n); for (let i = 0; i < n; i++) { L[i] += a[i]; R[i] += a[i + n]; } }
  if (L) { const st = M.stats(L, R), lu = M.lufs(L, R); console.log(`FULL MIX ${name}: ${(L.length / SR).toFixed(1)} s  peak ${st.peak.toFixed(1)} dBFS  loudness ${lu.I.toFixed(1)} LUFS (max ${lu.max.toFixed(1)})  balance ${st.bal}`);
    const per = 8 * bpb * spb, row = []; for (let t = 0; t < L.length / SR; t += per) { const a = Math.floor(t / 0.1), b = Math.min(lu.blocks.length, Math.floor((t + per) / 0.1)); let m = 0, c = 0; for (let i = a; i < b; i++) { m += Math.pow(10, lu.blocks[i] / 10); c++; } if (c) row.push((10 * Math.log10(m / c)).toFixed(0)); } console.log('loudness per 8 bars: ' + row.join(' '));
    M.writeMp3(range ? path.join(TMP, `${name}_part.mp3`) : path.join(TMP, `${name}_mix.mp3`), L, R, 3); console.log('mix for checking: ' + path.join(TMP, range ? `${name}_part.mp3` : `${name}_mix.mp3`)); }
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s` + (res.some((c) => c) ? '  !! a stem failed' : '')); process.exit(res.some((c) => c) ? 1 : 0);
}

// ---------- one stem ----------
const reg = {}; const instDir = path.join(HERE, 'inst'), broken = [];
for (const f of readdirSync(instDir).filter((f) => f.endsWith('.mjs')).sort((a, b) => (a === 'basic.mjs' ? -1 : b === 'basic.mjs' ? 1 : a < b ? -1 : 1))) { try { const m = await import(pathToFileURL(path.join(instDir, f)).href); for (const [k, v] of Object.entries(m)) if (typeof v === 'function') reg[k] = v; } catch (e) { broken.push(f + ': ' + e.message.split('\n')[0]); } }
const tracks = score.stems[stemArg]; if (!tracks) { console.log('no stem ' + stemArg); process.exit(1); }
const t00 = Date.now(), tail = loop ? 0 : Math.round((score.tail ?? 4) * SR), b0 = range ? range[0] * bpb : 0, b1 = range ? range[1] * bpb : totalBeats;
const N = loop ? loopLen : Math.round((b1 - b0) * spb * SR) + tail, L = new Float32Array(N), R = new Float32Array(N), sL = new Float32Array(N), sR = new Float32Array(N), missing = new Set(), cache = new Map(); let count = 0;
const fallback = (sr, midi, dur, vel) => { const f = 440 * 2 ** ((midi - 69) / 12), n = Math.floor((dur + 0.3) * sr), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / sr, e = Math.min(1, t / 0.02) * Math.exp(-t * 1.2) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.3) : 1); o[i] = 0.3 * vel * e * (Math.sin(6.2832 * f * t) + 0.4 * Math.sin(12.566 * f * t) + 0.2 * Math.sin(18.85 * f * t)); } return o; };
let ti = 0;
for (const tr of tracks) {
  const rnd = M.rng(1000 + ti++ * 77 + stemArg.length), fn = reg[tr.inst] || (missing.add(tr.inst), fallback), gain = tr.gain ?? 1, pan = tr.pan ?? 0, rev = tr.rev ?? 0.3, human = tr.human ?? 0.006;
  const pl = Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2, pr = Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2; let k = 0;
  for (const nt of tr.notes) {
    const [beat, midi, dur, vel = 0.7, over] = nt; if (beat < b0 || beat >= b1) continue; k++;
    const vj = Math.round(Math.max(0.02, Math.min(1, vel * (1 + (rnd() - 0.5) * 0.08))) * 24) / 24, opts = { seed: 1 + (k % 4), ...(tr.opts || {}), ...(over || {}) };
    const key = tr.inst + '|' + midi + '|' + dur + '|' + vj + '|' + JSON.stringify(opts); let buf = cache.get(key);
    if (!buf) { try { buf = fn(SR, midi, dur * spb, vj, opts); } catch (e) { missing.add(tr.inst + ' threw: ' + e.message); buf = fallback(SR, midi, dur * spb, vj); } if (cache.size < 600) cache.set(key, buf); }
    const a = buf.L || buf, b = buf.R || buf, pre = buf.pre || 0; let s = Math.round(((beat - b0) * spb - pre + (rnd() - 0.5) * 2 * human) * SR);
    if (!loop && s < 0) s = 0; count++;
    const gl = gain * pl, gr = gain * pr, len = a.length;
    for (let i = 0; i < len; i++) { let j = s + i; if (loop) { j %= N; if (j < 0) j += N; } else if (j >= N) break; const x = a[i] * gl, y = b[i] * gr; L[j] += x; R[j] += y; sL[j] += x * rev; sR[j] += y * rev; }
  }
}
const tSynth = Date.now();
if (!flag('--dry')) {
  // true stereo hall: each side has its own pair of responses
  const warm = SR; M.runBiquad(sL, M.biquad('hp', 90, 0.6), loop ? warm : 0); M.runBiquad(sR, M.biquad('hp', 90, 0.6), loop ? warm : 0);
  const [a, b] = M.hallIR({ seed: 7, ...(score.hall || {}) }), [c, d] = M.hallIR({ seed: 8, ...(score.hall || {}) }); const g = score.wet ?? 1.0, c2 = 0.45;
  const mixA = a.map((v, i) => v + 0), rA = b.map((v, i) => v * c2), lB = c.map((v, i) => v * c2), mixB = d;
  M.convolveAdd(sL, mixA, rA, L, R, g, loop); M.convolveAdd(sR, lB, mixB, L, R, g, loop);
}
// master of the stem: rumble filter, loudness, gentle glue, limiter
const w = loop ? SR : 0; for (const x of [L, R]) { M.runBiquad(x, M.biquad('hp', 28, 0.707), w); for (const e of (score.eq?.[stemArg] || [])) M.runBiquad(x, M.biquad(...e), w); }
let st = M.stats(L, R); const lu0 = M.lufs(L, R), target = LEVELS[stemArg] ?? -20; const g = Math.pow(10, (target - lu0.I) / 20); if (isFinite(g) && lu0.I > -90) for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
for (const [a, b, fade = 0.05] of score.gates || []) { const A = Math.round(a * SR), B = Math.round(b * SR), F = Math.round(fade * SR); for (let i = A; i < Math.min(N, B); i++) { const k = Math.max(0, 1 - (i - A) / F) ** 2; L[i] *= k; R[i] *= k; } } // hard cuts: [from, to, fadeSeconds]
const red = M.limit(L, R, stemArg === 'full' ? 0.89 : 0.6, loop); if (!loop) { const f = Math.min(N, Math.round(SR * 0.8)); for (let i = 0; i < f; i++) { const k = i / f; L[N - 1 - i] *= k; R[N - 1 - i] *= k; } }
st = M.stats(L, R); const lu = M.lufs(L, R);
if (flag('--raw')) { const b = new Float32Array(N * 2); b.set(L, 0); b.set(R, N); writeFileSync(path.join(TMP, `raw_${name}_${stemArg}.f32`), Buffer.from(b.buffer)); }
let info = '';
if (!range) {
  let l = L, r = R; if (loop) { const p = Math.round(PAD * SR); l = new Float32Array(N + 2 * p); r = new Float32Array(N + 2 * p); l.set(L, p); r.set(R, p); for (let i = 0; i < p; i++) { l[i] = L[N - p + i]; r[i] = R[N - p + i]; l[N + p + i] = L[i]; r[N + p + i] = R[i]; } }
  const f = path.join(OUT, `${name}_${stemArg}.mp3`); M.writeMp3(f, l, r, score.quality ?? 5, score.mono === true || !!score.mono?.includes?.(stemArg)); info = (statSync(f).size / 1e6).toFixed(2) + ' MB'; if (flag('--wav')) M.writeWav(path.join(TMP, `${name}_${stemArg}.wav`), l, r); writeJson();
} else if (!flag('--raw')) { M.writeMp3(path.join(TMP, `${name}_${stemArg}_part.mp3`), L, R, 3); }
console.log(`${name}/${stemArg}: ${count} notes, peak ${st.peak.toFixed(1)} dBFS, loudness ${lu.I.toFixed(1)} LUFS (raw ${lu0.I.toFixed(1)}, max ${lu.max.toFixed(1)}), limiter ${red.toFixed(1)} dB, balance ${st.bal}${st.nan ? '  !! NaN ' + st.nan : ''}${Math.abs(st.dc) > 0.001 ? '  !! DC' : ''}  ${info}  [synth ${((tSynth - t00) / 1000).toFixed(1)} s, total ${((Date.now() - t00) / 1000).toFixed(1)} s]` + (missing.size ? `\n   !! missing instruments (simple tone used): ${[...missing].join(', ')}` : '') + (broken.length ? `\n   !! instrument files that do not load: ${broken.join(' | ')}` : ''));
