// Runs src/audio/music.js in node against a fake WebAudio and the real files, through a whole evening: title, intro, fight, phase 2, death, retry, kill.
//   node notes/music/test_runtime.mjs     (about 2 s, no browser, no slot)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), M = path.join(ROOT, 'assets/music');
const errs = []; const bad = m => { if (!errs.includes(m)) errs.push(m); };
// durations of all mp3 files, one ffprobe each, in parallel would be nicer but this takes < 1 s
const dur = {}; for (const f of readdirSync(M).filter(f => f.endsWith('.mp3'))) dur[f] = +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(M, f)]).stdout.toString();
let T = 0; const started = [], playing = new Set(); const sounding = () => [...playing].filter(s => s.buffer.file !== 'stingers.mp3' && T >= s.t && (s.end === undefined ? s.loop || T < s.t + s.buffer.duration : T < s.end));
class Param { constructor(v) { this.value = v; } chk(...a) { for (const x of a) if (!Number.isFinite(x)) bad('non-finite value in automation: ' + new Error().stack.split('\n')[3]); }
  setValueAtTime(v, t) { this.chk(v, t); this.value = v; return this; } linearRampToValueAtTime(v, t) { this.chk(v, t); this.value = v; return this; }
  exponentialRampToValueAtTime(v, t) { this.chk(v, t); if (v <= 0) bad('exponential ramp to 0'); this.value = v; return this; } setTargetAtTime(v, t, c) { this.chk(v, t, c); this.value = v; return this; } cancelScheduledValues() { return this; } }
class Node_ { connect(n) { if (!n) bad('connect to nothing ' + new Error().stack.split('\n')[2]); return n; } disconnect() {} }
class Src extends Node_ { constructor() { super(); this.playbackRate = new Param(1); this.frequency = new Param(1); }
  start(t = 0, off = 0, len) { if (![t, off].every(Number.isFinite) || off < 0) bad(`bad start(${t}, ${off}, ${len})`); if (this.buffer && off > this.buffer.duration) bad(`start beyond the end: ${off} > ${this.buffer.duration}`); if (this.buffer?.file && this.buffer.file !== 'stingers.mp3') started.push([+T.toFixed(2), this.buffer.file, +t.toFixed(3), +off.toFixed(3)]); this.on = true; this.t = t; if (this.buffer) playing.add(this); }
  stop(t = T) { if (!this.on) bad('stop before start'); this.end = Math.max(t, T); const f = this.onended; if (f) queueMicrotask(f); } }
class Ctx { constructor() { this.sampleRate = 48000; this.state = 'running'; this.destination = new Node_(); } get currentTime() { return T; }
  createGain() { const n = new Node_(); n.gain = new Param(1); return n; } createBiquadFilter() { const n = new Node_(); n.frequency = new Param(350); n.Q = new Param(1); return n; } createDelay() { const n = new Node_(); n.delayTime = new Param(0); return n; }
  createStereoPanner() { const n = new Node_(); n.pan = new Param(0); return n; } createBufferSource() { return new Src(); } createOscillator() { return new Src(); }
  async decodeAudioData(b) { return { duration: dur[b.file], file: b.file }; } }
globalThis.window = globalThis; globalThis.OfflineAudioContext = Ctx;
globalThis.fetch = async u => { const f = path.basename(new URL(u).pathname), p = path.join(M, f); if (!existsSync(p)) return { ok: false, status: 404 }; return { ok: true, json: async () => JSON.parse(readFileSync(p)), arrayBuffer: async () => ({ file: f }) }; };
// a minimal G
const map = new Map(), G = { state: 'boot', time: 0, rdt: 1 / 60, stateTime: 0, speed: 1, audio: { ctx: null, buses: {} }, player: { pos: { x: 0, z: 4 }, hp: 100, maxHp: 100 }, boss: { pos: { x: 0, z: 0 }, hp: 1000, maxHp: 1000, phase: 1, move: null },
  bus: { on(n, f) { (map.get(n) || map.set(n, []).get(n)).push(f); }, emit(n, p = {}) { for (const f of map.get(n) || []) f(p); } }, after(s, f) { timers.push([T + s, f]); } }, timers = [];
const mod = (await import(pathToFileURL(path.join(ROOT, 'src/audio/music.js')).href)).default(G);
const con = (await import(pathToFileURL(path.join(ROOT, 'src/audio/conductor.js')).href)).default(G); G.music = mod; G.conductor = con; G.rtime = 0;
const set = s => { const p = G.state; G.state = s; G.stateTime = 0; mod.state(s, p); con.state?.(s, p); };
const realTimeout = setTimeout; globalThis.setTimeout = (f, ms) => { timers.push([T + ms / 1000, f]); return 0; };
const run = async sec => { const e = T + sec; while (T < e) { T += 1 / 60; G.time += 1 / 60; G.stateTime += 1 / 60; for (const t of [...timers]) if (t[0] <= T) { timers.splice(timers.indexOf(t), 1); t[1](); } G.rtime += 1 / 60; mod.update(1 / 60); con.update?.(1 / 60); } await new Promise(r => realTimeout(r, 0)); };
const say = l => { const d = mod.debug(); console.log(`${T.toFixed(1).padStart(6)}s  ${l.padEnd(30)} ${String(d.section).padEnd(13)} over:${String(d.over).padEnd(6)} level ${String(d.level).padEnd(5)} ${JSON.stringify(d.gains)}`); return d; };
const want = (c, m) => { if (!c) bad('EXPECTED ' + m); };
const E = (n, p) => G.bus.emit(n, p);
await mod.init(); await new Promise(r => realTimeout(r, 60));
console.log('loaded', mod.debug().loaded.join('  '));
set('title'); await run(.5); want(!mod.debug().section, 'silence before the first click'); E('begin'); await run(.2); await new Promise(r => realTimeout(r, 80)); console.log('after the first press', mod.debug().loaded.join('  '), 'kit', mod.debug().kit);
G.audio.ctx = new Ctx(); await run(1); want(say('first click').section === 'title', 'title after the click');
mod.reset?.(); E('reset'); set('intro'); E('cine:intro', { beat: 'sky', t: 0 }); await run(10); say('intro 10 s'); E('cine:intro', { beat: 'list', t: 10 }); await run(15); E('cine:intro', { beat: 'end', t: 25 }); set('fight'); await run(.5); want(say('intro over, fight').section === 'p1', 'p1 after the intro');
await run(7); say('nothing happens'); G.boss.move = {};
for (let i = 0; i < 9; i++) { E('boss:move', { id: 'x', windup: i % 3 ? .6 : 1.4 }); await run(.5); E('player:deflect', {}); E('boss:hurt', { dmg: 20, heavy: i % 2 }); await run(.4); }
want(say('nine deflects').gains.brass > .9, 'brass after nine deflects'); E('boss:stagger'); await run(.5); want(say('stagger').gains.pulse < .1, 'silence on stagger'); E('boss:hurt', { dmg: 90, crit: true }); await run(1); say('riposte');
// the salute: only the low strings, then the first blow lets everybody in; the same with treachery, in both orders of the events
E('bow:knight', {}); await run(1); want(say('bow').level !== undefined && (mod.debug().gains.pulse ?? 0) < 0.01, 'no drums while they bow'); E('bow:returned', { first: true }); await run(3); E('boss:hurt', { dmg: 30, heavy: false }); await run(0.6); want(say('first blow').gains.pulse > 0.9, 'the first blow brings the orchestra in');
E('bow:knight', {}); await run(2.6); E('bow:returned', {}); E('bow:broken', {}); E('boss:hurt', { dmg: 150, crit: true }); await run(0.5); want(mod.debug().S.bow === 0 && !mod.debug().S.bowed, 'treachery ends the salute');
E('bow:knight', {}); await run(1); E('boss:move', { id: 'x', windup: 0.6 }); await run(0.6); want(mod.debug().S.bow === 0, 'his attack ends the salute');
for (let i = 1; i < 4; i++) { E('player:deflect', { chain: i }); await run(0.5); E('gift:rally', { rally: i }); await run(0.6); } E('gift:returned', { rally: 3, total: 1 }); await run(0.5); want(say('the present comes back').level > 0.9, 'a rally ends with everybody');
G.boss.move = null; G.player.pos.z = 20; await run(6); say('running away'); G.player.pos.z = 3; G.player.hp = 15; E('player:hurt', { dmg: 40 }); E('list:entry', { key: 'panic', text: 'x', count: 1, good: false }); E('list:entry', { key: 'x', good: true }); E('player:perfect'); E('player:heal'); E('boss:write'); E('list:counter'); E('list:strike'); E('elves:brave', { level: 2 }); E('offering:seen'); await run(1.5); want(say('he sees the cup').gains.pulse < .1, 'calm'); E('offering:drink'); await run(2); want(say('he drinks').section === 'cup', 'the cup has its own music'); await run(5); E('offering:done'); await run(2); await run(3); want(say('nearly dead').gains.choir > .7, 'choir near death');
G.paused = true; await run(1); G.paused = false;
want(mod.jump(48), 'jump works'); await run(1.5); { const b = mod.now().bar; want(b >= 48 && b <= 50, 'bar 48 after the jump, got ' + b); } say('jump to bar 48');
set('dead'); E('player:death'); await run(3); want(sounding().filter(x => x.buffer.file.startsWith('death')).length === 1, 'the death cue exactly once'); want(say('dead').section === 'death', 'death cue'); G.player.hp = 100; mod.reset?.(); E('reset'); G.state = 'restart'; set('fight'); await run(.3); { const d = say('retry'); want(d.section === 'p1' && d.pos < .4, 'p1 from the top at once'); }
await run(5); G.boss.phase = 2; set('transition'); E('p2:start', { full: true }); await run(3); G.paused = true; await run(4); want(say('paused in the scene').section === null, 'cue held while paused'); G.paused = false; await run(.2); want(Math.abs(mod.now().sec - 3.2) < .1, 'cue goes on where it was, got ' + mod.now().sec); await run(1.5); want(say('he speaks').section === 'trans', 'low D while he speaks'); E('p2:eat', { full: true }); await run(.3); want(sounding().filter(x => !x.buffer.file.startsWith('p1')).length === 0, 'silence while he bites'); await run(.4); E('p2:dark', { full: true }); await run(1.5); want(say('the lights go out').section === 'trans_dark', 'dark cue'); E('p2:ignite', { full: true }); await run(.6); say('he burns'); { const n = sounding().map(x => x.buffer.file).join(' '); want(n.includes('trans_rise') && n.includes('trans_dark'), 'riser over the dark, got ' + n); } await run(.7); want(!sounding().some(x => /trans_dark/.test(x.buffer.file)), 'dark stops before the roar'); E('p2:roar', {}); set('fight'); await run(1); { const d = say('roar'); want(d.section === 'p2' && d.gains.high > .9, 'p2 with everything'); }
await run(20); say('p2 calm'); if (mod.replace('reading')) { await run(5); say('reading'); mod.back(36); await run(1); want(mod.now().bar === 36, 'back at bar 36, got ' + mod.now().bar); say('back'); } if (mod.overlay('hunt')) { await run(5); say('hunt'); mod.overlay('hunt', false); await run(1); }
set('won'); E('boss:death'); await run(12.7); say('his last words'); want(say('last words').section === 'epilogue', 'the epilogue waits for his last words'); E('kill:letgo'); await run(2.8); say('he has let go'); E('kill:dawn', { skipped: false }); await run(20); want(say('dawn').section === 'victory', 'victory'); await run(8); say('victory + 28 s'); E('reset'); set('title'); await run(1); want(say('title again').section === 'title', 'title again');
// ten deaths and restarts as fast as a furious player can press the button: nothing may pile up
G.boss.phase = 1; G.boss.hp = 1000; E('reset'); set('intro'); set('fight'); await run(1);
for (let i = 0; i < 10; i++) { G.attempt++; set('dead'); E('player:death'); await run(.25 + i * .05); mod.reset?.(); con.reset?.(); E('reset'); G.state = 'restart'; set('fight'); await run(.3 + (i % 3) * .2); }
await run(2.5); { const n = sounding().map(s => s.buffer.file); console.log('sounding 2.5 s after ten restarts: ' + n.join(' ')); want(n.length === 6 && n.every(f => f.startsWith('p1_')), 'only the six p1 stems sounding, got ' + n.length); }
set('won'); E('boss:death'); await run(1); E('kill:dawn', { skipped: true }); await run(1.5); { const n = sounding().map(s => s.buffer.file); want(n.length === 1 && n[0] === 'victory_full.mp3', 'only victory after a skip, got ' + n.join(' ')); }
console.log('\nstems started [when, file, at, offset]'); for (const s of started) console.log('  ' + s.join('  '));
console.log(errs.length ? '\nPROBLEMS\n  ' + errs.join('\n  ') : '\nALL GOOD'); process.exit(errs.length ? 1 : 0);
