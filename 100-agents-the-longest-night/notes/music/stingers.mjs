// Bakes the reactive one-shots (S75) into one sprite: assets/music/stingers.mp3 + stingers.json, played by src/audio/music.js.
//   node notes/music/stingers.mjs            bake all, print a table        node notes/music/stingers.mjs tutti   only look at these (nothing is written)
import { readdirSync, writeFileSync, readFileSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as M from './mixlib.mjs';
const { SR } = M, HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.resolve(HERE, '../../assets/music');
const only = isMainThread ? process.argv[2] : null, reg = {}, bad = [];
for (const f of readdirSync(path.join(HERE, 'inst')).filter(f => f.endsWith('.mjs'))) {
  try { for (const [k, v] of Object.entries(await import(pathToFileURL(path.join(HERE, 'inst', f)).href))) if (typeof v === 'function') reg[k] = v; } catch (e) { bad.push(f + ': ' + e.message.split('\n')[0]); }
}
if (bad.length && isMainThread) console.log('!! ' + bad.join(' | '));

// an item: name, length s, level (dB, loudest 50 ms), notes [inst, t, midi, dur, vel, gain, pan, opts], extras
const items = [];
const add = (name, len, level, notes, x = {}) => items.push({ name, len, level, notes, rev: 0.3, ...x });
// --- single notes, pitch-shifted at most 3-4 semitones by the game
for (const m of [47, 53, 59, 65, 71]) add('bell', 3.4, -16, [['tubularBell', 0, m, 2.4, .8, 1, 0], ['tubularBell', 0.004, m + 12, 1.6, .4, .3, .1]], { midi: m, rev: .35 });
for (const m of [49, 55, 61, 67, 73, 79, 85]) add('pluck', 1.5, -18, [['harp', 0, m, 1.1, .85, 1, -.1], ['celesta', 0.002, m + (m < 60 ? 12 : 0), .9, .55, .38, .15], ...(m < 70 ? [['cellos', 0, m - (m > 58 ? 12 : 0), .16, .7, .55, .1, { art: 'pizz' }]] : [])], { midi: m, rev: .28 });
for (const m of [82, 88, 94]) add('box', 1.8, -20, [['musicBox', 0, m, 1.4, .75, 1, 0]], { midi: m, rev: .25 });
// --- the whole orchestra on one chord, for roots around D
const chord = { tuttiMin: 3, tuttiMaj: 4 };
for (const [name, third] of Object.entries(chord)) for (const r of [47, 51, 55]) {
  const n = [];
  for (const [m, v, p] of [[r - 12, 1, .2], [r, 1, -.2], [r + 7, .9, .25], [r + 12, .9, -.1]]) n.push(['trombone', 0, m, .75, v, .55, p, { fall: .05 }]);
  for (const [m, p] of [[r + 7, -.45], [r + 12 + third, -.3], [r + 19, -.5]]) n.push(['horn', 0, m, .8, 1, .5, p]);
  for (const [m, p] of [[r + 24, .35], [r + 24 + third, .5]]) n.push(['trumpet', 0.004, m, .5, .9, .34, p]);
  for (const [m, i] of [[r - 12, 'basses'], [r, 'cellos'], [r + 12, 'violas'], [r + 24, 'violins'], [r + 24 + third, 'violins'], [r + 31, 'violins']]) n.push([i, 0, m, .7, 1, .5, i === 'violins' ? -.4 : .35, { art: 'marc' }]);
  for (const [m, i] of [[r, 'choirMen'], [r + 7, 'choirMen'], [r + 12 + third, 'choirWomen'], [r + 24, 'choirWomen']]) n.push([i, 0, m, 1.0, 1, .5, 0, { syl: 'ha' }]);
  n.push(['timpani', 0, r - 12 < 38 ? r : r - 12, 1.2, 1, .9, -.1], ['bassDrum', 0, 36, 1.2, 1, .8, 0], ['taiko', 0, 40, .8, 1, .8, .1], ['cymbal', 0, 60, 2.2, .85, .4, .2, { kind: 'crash' }], ['tubularBell', 0, r + 12, 2, .8, .35, .3]);
  add(name, 3.6, -8.5, n, { midi: r, rev: .42 });
}
// --- a swell whose top is exactly at 2.5 s: started so that the top meets the blow
add('riser', 2.95, -11, [
  ['cymbalSwell', 0, 60, 2.5, .9, .75, .1], ['tamtam', .6, 40, 2, .35, .3, -.2],
  ['trombone', .4, 38, 2.1, 1, .6, .25, { cresc: 1 }], ['trombone', .4, 45, 2.1, 1, .45, .3, { cresc: 1 }],
  ['basses', 0, 38, 2.5, 1, .6, .3, { art: 'trem', vel2: 1 }], ['cellos', 0, 45, 2.5, 1, .6, .2, { art: 'trem' }],
  ['violins', 0, 74, 2.5, .8, .35, -.35, { art: 'trem' }], ['stringRiser', 0, 57, 2.5, .8, .5, 0, { to: 81 }],
  ['timpani', .5, 38, 2.0, 1, .8, 0, { roll: true, from: .1 }], ['choirMen', .7, 50, 1.8, .9, .4, 0, { syl: 'a', vel2: 1 }],
], { peak: 2.5, swell: true, rev: .22 });
// --- the great wound: sky falls on him
add('crit', 3.2, -7.5, [
  ['bassDrum', 0, 34, 1.6, 1, 1, 0], ['taiko', 0, 38, 1, 1, .9, -.2], ['taiko', .012, 45, .8, 1, .7, .3], ['anvil', 0, 62, 1, 1, .5, .15], ['tamtam', 0, 40, 2.5, .9, .5, -.1],
  ['cymbal', 0, 60, 2, 1, .45, .1, { kind: 'crash' }], ['choirMen', 0, 50, .5, 1, .9, 0, { syl: 'ha' }], ['choirMen', 0, 57, .5, 1, .7, 0, { syl: 'ha' }], ['choirWomen', 0, 74, .5, 1, .5, 0, { syl: 'ha' }],
  ['trombone', 0, 26 + 12, .6, 1, .6, .2, { fall: .3 }], ['timpani', 0, 38, 1.4, 1, .8, 0, { hard: true }], ['churchBell', 0, 50, 2.6, .8, .4, 0],
], { rev: .4 });
// --- you got it wrong: a cluster that makes you wince
add('sour', 1.5, -13, [
  ...[62, 63, 68, 69].map((m, i) => ['violas', i * .004, m, .14, 1, .5, -.4 + i * .2, { art: 'stac' }]), ...[74, 75, 81].map((m, i) => ['violins', i * .005, m, .13, .9, .35, .3 - i * .2, { art: 'pont' }]),
  ['trombone', 0, 44, .22, 1, .6, .2, { stac: true }], ['trombone', .003, 45, .22, 1, .5, .3, { stac: true }], ['taikoRim', 0, 48, .2, .9, .4, 0], ['bassDrum', 0, 36, .5, .7, .6, 0],
], { rev: .3 });
// --- cocoa: the only warm sound of the night. Root, fifth and ninth, no third: it is at home in minor and major alike
for (const r of [47, 51, 55]) add('warm', 3.0, -17, [
  ...[[r, .5], [r + 7, .5], [r + 12, .45], [r + 14, .3]].map(([m, g], i) => [m < 60 ? 'cellos' : 'violas', .02 * i, m, 1.7, .5, g, -.2 + i * .12, { art: 'flaut', att: .35 }]),
  ...[r + 19, r + 24, r + 26].map((m, i) => ['choirWomen', .05 + i * .05, m, 1.5, .5, i === 2 ? .28 : .4, 0, { syl: 'u', att: .3 }]), ...[24, 31, 36, 38].map((d, i) => ['celesta', .06 + i * .11, r + d, 1, .5, .35, -.3 + i * .2]),
  ['horn', .05, r + 7, 1.5, .4, .4, -.3],
], { midi: r, rev: .45 });
// --- he kneels, everyone holds their breath
add('gasp', 2.6, -16, [['revSwell', 0, 62, 1.1, .8, .6, 0], ['violins', .2, 86, 2.1, .4, .5, -.4, { art: 'harm' }], ['violins', .2, 93, 2.1, .35, .35, .4, { art: 'harm' }], ['whisper', .15, 62, 1.3, .8, .6, 0, { syl: 'ha' }], ['basses', .1, 38, 2, .4, .5, .2, { art: 'trem' }]], { rev: .45 });
// --- your own heart: audible on a laptop, so it has a body at 150-300 Hz
add('heart', .95, -14, [['bassDrum', 0, 38, .3, .8, 1, 0], ['taiko', .003, 45, .2, .45, .5, 0], ['bassDrum', .27, 36, .3, .55, .8, 0], ['taiko', .273, 43, .2, .3, .35, 0]], { rev: .1 });
// --- the last blow, then nothing
add('final', 4.6, -8, [
  ['bassDrum', 0, 33, 2, 1, 1, 0], ['taiko', 0, 38, 1, 1, .8, 0], ['churchBell', 0, 38, 4, 1, .8, 0], ['churchBell', 0, 50, 4, .8, .5, .1], ['tamtam', 0, 38, 4, .9, .55, 0], ['timpani', 0, 38, 2, 1, .7, 0],
  ['choirMen', 0, 50, .35, 1, .7, 0, { syl: 'ha' }], ['choirWomen', 0, 69, .35, 1, .5, 0, { syl: 'ha' }], ['cymbal', 0, 60, 2.5, 1, .4, 0, { kind: 'crash' }],
], { rev: .55 });
// --- on your feet again
add('start', 2.2, -11, [
  ['timpani', 0, 38, .3, .8, .9, 0, { hard: true }], ['timpani', .238, 45, .3, .85, .8, 0, { hard: true }], ['timpani', .476, 38, 1.2, 1, 1, 0, { hard: true }], ['bassDrum', .476, 36, 1, 1, .8, 0], ['taiko', .476, 40, .8, 1, .7, .1],
  ['trombone', .476, 38, .7, 1, .5, .2, { fall: .1 }], ['trombone', .476, 45, .7, 1, .4, .3], ['horn', .476, 57, .7, 1, .4, -.3], ['sleighBell', .476, 60, .4, .8, .4, .2], ['cymbal', .476, 60, 1.4, .7, .3, 0, { kind: 'crash' }],
], { rev: .35 });

// --- the choir passes judgement the moment a line is written, on the chord that is sounding: MALUS / BONUS; and LIBER (= free, = book) when a line is struck out
for (const r of [47, 51, 55]) {
  add('malus', 2.3, -14.5, [
    ...[[r + 1, r, 1, 0], [r + 8, r + 7, .8, .1]].flatMap(([a, b, g, p]) => [['choirMen', 0, a, .24, .9, g, p, { syl: 'ma', rel: .08 }], ['choirMen', .27, b, .85, 1, g, p, { syl: 'lus', from: a, vel2: .45, rel: .3 }]]),
    ['whisper', 0, 57, .22, 1, .5, -.5, { syl: 'ma' }], ['whisper', .27, 57, .5, 1, .5, .5, { syl: 'lus' }], ['basses', .27, r - 12 < 38 ? r : r - 12, .8, .8, .5, .2, { art: 'marc' }], ['churchBell', .27, r, 1.6, .5, .22, 0],
  ], { midi: r, rev: .5 });
  add('bonus', 2.3, -16, [
    ...[[r + 19, r + 24, 1, 0], [r + 12, r + 19, .7, -.1]].flatMap(([a, b, g, p]) => [['choirWomen', 0, a, .24, .7, g, p, { syl: 'bo', rel: .08 }], ['choirWomen', .27, b, .95, .75, g, p, { syl: 'nus', from: a, vel2: .35, rel: .35 }]]),
    ...[24, 31, 36].map((d, i) => ['celesta', .27 + i * .1, r + d, .8, .5, .35, -.3 + i * .3]), ['violins', .27, r + 31, 1.1, .4, .3, -.4, { art: 'flaut', att: .15 }],
  ], { midi: r, rev: .55 });
  add('liber', 3.2, -14.5, [
    ...[[r + 12, r + 19, .8, 0], [r + 19, r + 24, .8, .1], [r + 7, r + 12, .6, -.1]].flatMap(([a, b, g, p]) => [['choirAll', 0, a, .3, .75, g, p, { syl: 'li', rel: .1 }], ['choirAll', .34, b, 1.5, .95, g, p, { syl: 'ber', from: a, vel2: .3, rel: .5 }]]),
    ['harp', .3, r + 12, 1.4, .7, .5, -.2], ['harp', .37, r + 19, 1.4, .7, .5, 0], ['harp', .44, r + 24, 1.6, .75, .5, .2], ['tubularBell', .34, r + 24, 2, .5, .3, .2], ['cellos', .34, r, 1.4, .6, .45, .2],
  ], { midi: r, rev: .55 });
}

const missing = new Set(), irA = M.hallIR({ seed: 7, len: 3 }), irB = M.hallIR({ seed: 8, len: 3 });
const loud = (L, R) => { const w = SR / 20 | 0; let best = 0; for (let s = 0; s + w <= L.length; s += w >> 1) { let e = 0; for (let i = s; i < s + w; i++) e += L[i] * L[i] + R[i] * R[i]; if (e > best) best = e; } return 10 * Math.log10(best / (2 * w) + 1e-12); };
function bake(it) {
  const N = Math.round(it.len * SR), L = new Float32Array(N), R = new Float32Array(N), sL = new Float32Array(N), sR = new Float32Array(N);
  for (const [inst, t, midi, dur, vel, gain = 1, pan = 0, o = {}] of it.notes) {
    const fn = reg[inst]; if (!fn) { missing.add(inst); continue; }
    let b; try { b = fn(SR, midi, dur, vel, { seed: 3, ...o }); } catch (e) { missing.add(inst + ' threw ' + e.message); continue; }
    const l = b.L || b, r = b.R || b, s = Math.round((t - (it.peak ? 0 : (b.pre || 0))) * SR), pl = Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2 * gain, pr = Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2 * gain;
    for (let i = Math.max(0, -s); i < l.length && s + i < N; i++) { const x = l[i] * pl, y = r[i] * pr; L[s + i] += x; R[s + i] += y; sL[s + i] += x * it.rev; sR[s + i] += y * it.rev; }
  }
  M.runBiquad(sL, M.biquad('hp', 110, .6)); M.runBiquad(sR, M.biquad('hp', 110, .6));
  M.convolveAdd(sL, irA[0], irA[1].map(v => v * .45), L, R, 1, false); M.convolveAdd(sR, irB[0].map(v => v * .45), irB[1], L, R, 1, false);
  M.runBiquad(L, M.biquad('hp', 30, .707)); M.runBiquad(R, M.biquad('hp', 30, .707));
  if (it.swell) for (let i = 0; i < N; i++) { const t = i / SR, k = t < it.peak ? Math.pow(t / it.peak, 1.6) : Math.exp(-(t - it.peak) / .09); L[i] *= k; R[i] *= k; }
  const g = Math.pow(10, (it.level - loud(L, R)) / 20); for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
  const red = M.limit(L, R, .92, false), f = Math.min(N, Math.round(SR * Math.min(.5, it.len * .3)));
  for (let i = 0; i < f; i++) { const k = i / f; L[N - 1 - i] *= k; R[N - 1 - i] *= k; } for (let i = 0; i < 32; i++) { L[i] *= i / 32; R[i] *= i / 32; }
  return { L, R, red };
}
// workers: each bakes the items it is given and sends the sound back
if (!isMainThread) {
  for (const i of workerData.jobs) { const b = bake(items[i]); parentPort.postMessage({ i, ...b, missing: [...missing] }, [b.L.buffer, b.R.buffer]); }
  process.exit(0);
}
// cache: an item is only made again when its notes, the baker's sound or the instruments changed
const CACHE = path.join(process.env.TMPDIR || '/tmp', 'sting-cache'); mkdirSync(CACHE, { recursive: true });
const instKey = createHash('sha1'); for (const f of readdirSync(path.join(HERE, 'inst')).sort()) instKey.update(readFileSync(path.join(HERE, 'inst', f))); instKey.update(bake.toString()); const IK = instKey.digest('hex');
const keyOf = it => path.join(CACHE, createHash('sha1').update(IK + JSON.stringify(it)).digest('hex') + '.f32');
const t0 = Date.now(), gap = Math.round(.06 * SR), list = only ? items.filter(i => i.name.startsWith(only)) : items;
const out = new Map(); for (const it of list) { const f = keyOf(it); if (existsSync(f)) { const b = readFileSync(f), a = new Float32Array(b.buffer, b.byteOffset, b.length / 4), n = (a.length - 1) / 2; out.set(items.indexOf(it), { L: a.slice(0, n), R: a.slice(n, 2 * n), red: a[2 * n] }); } }
const todo = list.filter(it => !out.has(items.indexOf(it)));
const THREADS = Math.min(8, todo.length), jobs = Array.from({ length: THREADS }, () => []);
[...todo].sort((a, b) => b.notes.length - a.notes.length).forEach((it, k) => jobs[k % THREADS].push(items.indexOf(it)));
await Promise.all(jobs.map(j => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: j } }); w.on('message', m => { out.set(m.i, m); const a = new Float32Array(m.L.length * 2 + 1); a.set(m.L, 0); a.set(m.R, m.L.length); a[a.length - 1] = m.red; writeFileSync(keyOf(items[m.i]), Buffer.from(a.buffer)); m.missing.forEach(x => missing.add(x)); }); w.on('error', no); w.on('exit', ok); })));
const done = list.map(it => ({ it, ...out.get(items.indexOf(it)) }));
const total = done.reduce((s, d) => s + d.L.length + gap, gap), L = new Float32Array(total), R = new Float32Array(total), index = {}; let at = gap;
for (const d of done) {
  L.set(d.L, at); R.set(d.R, at); const e = { off: +(at / SR).toFixed(5), dur: +(d.L.length / SR).toFixed(4) }; if (d.it.midi) e.midi = d.it.midi; if (d.it.peak) e.peak = d.it.peak;
  const n = d.it.name; if (index[n] || d.it.midi) (index[n] ??= []).push(e); else index[n] = e; at += d.L.length + gap;
  const st = M.stats(d.L, d.R); let on = 0; const p = Math.pow(10, st.peak / 20) * .1; while (on < d.L.length && Math.abs(d.L[on]) < p && Math.abs(d.R[on]) < p) on++;
  console.log(`${n.padEnd(9)}${String(d.it.midi ?? '').padEnd(4)} loud ${loud(d.L, d.R).toFixed(1)}  peak ${st.peak.toFixed(1)}  limiter ${d.red.toFixed(1)}  onset ${(on / SR * 1000).toFixed(0)} ms  ${st.bal}${st.nan ? '  !! NaN' : ''}`);
}
if (missing.size) console.log('!! missing: ' + [...missing].join(', '));
if (!only) {
  M.writeMp3(path.join(OUT, 'stingers.mp3'), L, R, 4);
  writeFileSync(path.join(OUT, 'stingers.json'), JSON.stringify({ file: 'stingers.mp3', sampleRate: SR, samples: total, fileSeconds: total / SR, items: index }));
  console.log(`${(total / SR).toFixed(1)} s, ${(statSync(path.join(OUT, 'stingers.mp3')).size / 1e6).toFixed(2)} MB`);
}
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
