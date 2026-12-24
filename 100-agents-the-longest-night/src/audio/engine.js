// @module key=audio order=5
// Mixer and sound player. Every sound was synthesized by our own recipes (src/audio/**, baked by notes/audio/bake.mjs) into the sprites
// in assets/sfx. This file loads them, puts them in the world, and shapes the whole mix by what happens in the fight.
import { settings } from '../settings.js';
import wireEvents from './map.js';

const ALIASES = {};                                 // other names for the same sound
import('./aliases.js').then((m) => Object.assign(ALIASES, m.ALIASES || m.default), () => {});
const DIR = new URL('../../assets/sfx/', import.meta.url).href;
const BUSES = { player: .8, boss: .78, voice: .6, world: .74, ambience: .72, ui: .85, music: 1.2, sting: 1.05 };
// the same blow announced by two modules is still one blow: the first one is the one in time
const GAP = { fireSwing: .14, crozierSwing: .12, crozierSwingHeavy: .14, crozierSpin: .3, fireSlam: .12, crozierSlam: .12, crozierSlamBig: .12, sackThud: .12, sackSwing: .15, bossLand: .12, bossStepHeavy: .1, tellRed: .25, tellGold: .12, hitFlesh: .05, hitFleshHeavy: .06, killBlow: 1, postureBreak: .5,
  // small bells and cloth: now and then they are him, all the time they are a carpet
  bossBells: .35, sackBells: .5, 'bell.jingle': .5, bossCoat: .12, sackStruggle: .4, debrisTick: .05, 'player.armor': .1 };
const few = (globalThis.navigator?.hardwareConcurrency || 8) <= 4;          // a small processor gets a shorter echo and fewer sounds at once
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const db = (d) => Math.pow(10, d / 20);

export default function create(G) {
  const sounds = new Map(), missing = new Map(), voices = new Set(), lastPlay = new Map();
  const buses = {}, duckers = {}, sends = {}, ducks = {};
  let ctx = null, trim, master, limiter, muffler, verb, verbIn, worldIn, listener = { x: 0, y: 2, z: 0, rx: 1, rz: 0 };
  let ready = false, slow = 0, unlocked = false, gestureT = -1e9;
  const muf = { want: 0, now: 0, hold: 0 }, waiting = [];

  // ------------------------------------------------------------------------------------------------ the graph
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || ctx) return;
    try { ctx = new AC({ latencyHint: 'interactive', sampleRate: 48000 }); } catch { try { ctx = new AC(); } catch { return; } }
    master = ctx.createGain();
    // Glue + safety: a gentle compressor for the big moments, then a hard one as limiter, so ten things at once never clip.
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -16; glue.knee.value = 12; glue.ratio.value = 2.2; glue.attack.value = .012; glue.release.value = .22;
    limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -4; limiter.knee.value = 2; limiter.ratio.value = 20; limiter.attack.value = .001; limiter.release.value = .09;
    trim = ctx.createGain(); trim.gain.value = .72;
    master.connect(glue).connect(limiter).connect(trim).connect(ctx.destination);
    // Everything that happens in the arena runs through one low-pass: near death, slow motion and the inside of the sack close it.
    muffler = ctx.createBiquadFilter(); muffler.type = 'lowpass'; muffler.frequency.value = 20000; muffler.Q.value = .5; muffler.connect(master);
    worldIn = ctx.createGain(); worldIn.connect(muffler);
    for (const [k, v] of Object.entries(BUSES)) {
      const g = ctx.createGain(), d = ctx.createGain(); g.gain.value = v; g.connect(d);
      d.connect(k === 'ui' || k === 'music' || k === 'sting' ? master : worldIn); buses[k] = g; duckers[k] = d; g._base = v;
    }
    // one way into the courtyard per bus, behind its volume slider: at 0 the echo is silent too
    verbIn = ctx.createGain(); for (const k of Object.keys(BUSES)) { sends[k] = ctx.createGain(); sends[k].connect(verbIn); }
    // The courtyard: stone walls, a cathedral front, and snow that swallows the highs.
    verb = ctx.createConvolver(); verb.normalize = false; verb.buffer = courtyard(few ? 1.7 : 2.6);
    const vh = ctx.createBiquadFilter(); vh.type = 'highpass'; vh.frequency.value = 140; const vo = ctx.createGain(); vo.gain.value = .9;
    verbIn.connect(vh).connect(verb).connect(vo).connect(worldIn);
    for (const [k, key] of [['music', 'volMusic'], ['sfx', 'volSfx'], ['voice', 'volVoice'], ['master', 'volMaster']]) settings.on?.(key, (v) => api.volume(k, v));
    buildDone();
  }
  function courtyard(sec) {
    const sr = ctx.sampleRate, n = Math.floor(sec * sr), b = ctx.createBuffer(2, n, sr);
    let seed = 7; const r = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed / 2147483648; }, fall = Math.exp(-6.9 / sec / sr);      // (made at the first click: it has to be quick)
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0, env = 1;
      for (let i = 0; i < n; i++) { const t = i / sr, a = .1 + .82 * Math.min(1, t / 1.1); lp += (r() - lp) * (1 - a * .93); d[i] = lp * env * Math.min(1, t / .045) * (1.4 + t * 1.8); env *= fall; }
      // first echoes: wall behind you, columns, the cathedral front 50 m away
      for (const [t, g] of [[.019, .3], [.031, .26], [.047, .22], [.071, .2], [.103, .14], [.151, .12], [.293, .15], [.318, .09]]) { const k = Math.floor((t + c * .0013 * (1 + t * 9)) * sr); for (let j = 0; j < 60; j++) if (k + j < n) d[k + j] += g * r() * Math.exp(-j / 14); }
      let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; const k = .62 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= k;
    }
    return b;
  }

  // ------------------------------------------------------------------------------------------------ loading
  // Behind the loading screen only the menu sounds are fetched and unpacked: everything else waits until the title stands, so it never
  // competes with what the first picture needs.
  const fetches = []; let openRest; const rest = new Promise((r) => { openRest = r; }); setTimeout(() => openRest(), 9000);
  async function fetchAll() {
    let list = [];
    try { list = await (await fetch(DIR + 'index.json')).json(); } catch { return; }
    for (const f of list) { const name = f.replace('.json', ''), get = async () => {
      try {
        const info = await (await fetch(DIR + f)).json();
        return await Promise.all(Object.entries(info.sprites).map(async ([ch, file]) => ({ info, ch: +ch, data: await (await fetch(DIR + file)).arrayBuffer() })));
      } catch (e) { G.report?.('audio:' + f, e); return []; }
    }; fetches.push({ name, done: name === 'ui' ? get() : rest.then(get) }); }
  }
  // What is needed first is unpacked first; every sound plays as soon as its own file is ready.
  const FIRST = ['ui', 'extras', 'voice', 'player', 'impacts', 'boss-foley', 'bells', 'ambience', 'sleigh'];
  // Dark, noisy files hold nothing above 12-16 kHz: unpacking them at a lower rate keeps the sound and saves a hundred megabytes of memory.
  const RATE = { ambience: 24000, 'boss-foley': 32000, voice: 32000, sleigh: 32000, player: 32000, extras: 32000, bells: 32000 };
  let buildDone; const built = new Promise((r) => { buildDone = r; });
  async function unpack(name, data) {                 // an offline context may do this before the first click, on its own thread
    try { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; return await new O(1, 1, RATE[name] || 48000).decodeAudioData(data.slice(0)); } catch { /* an older browser: the real context, once there is one */ }
    await built; return ctx.decodeAudioData(data);
  }
  async function decodeAll() {
    const rank = (n) => { const i = FIRST.indexOf(n); return i < 0 ? 99 : i; };
    fetches.sort((x, y) => rank(x.name) - rank(y.name));
    let next = 0;
    const work = async () => { while (next < fetches.length) { const f = fetches[next++]; for (const { info, ch, data } of (await f.done) || []) { try { add(info, ch, await unpack(f.name, data)); } catch (e) { G.report?.('audio:decode ' + f.name, e); } } f.done = null; } };
    await fetching; await Promise.all([work(), work(), work()]);
    ready = true; for (const w of waiting.splice(0)) w();
  }
  function add(info, ch, buf) {
    // The sprite starts with a click at info.mark. Where we find it tells us how much this browser's decoder shifted the file.
    const d = buf.getChannelData(0); let at = 0, best = 0; const end = Math.min(d.length, Math.floor(buf.sampleRate * .3)); for (let i = 0; i < end; i++) { const a = Math.abs(d[i]); if (a > best) { best = a; at = i; } }
    const shift = best > .2 ? at / buf.sampleRate - info.mark : 0;
    for (const [name, s] of Object.entries(info.sounds)) if (s.ch === ch) sounds.set(name, { name, buf, bus: s.bus, send: s.send, loop: !!s.loop, near: s.near || 0, g: s.g, s: s.s.map(([a, l]) => [a + shift, l]), last: -1 });
  }
  const fetching = fetchAll(); decodeAll();

  // ------------------------------------------------------------------------------------------------ playing
  const dead = { stop() {}, set() {}, playing: false, dur: 0 };
  function route(v, o, S) {
    // source -> gain -> (distance low-pass) -> panner -> bus, plus a send to the courtyard
    const bus = buses[o.bus || S.bus] || buses.world; let head = v.gain;
    if (o.pos) {
      v.lp = ctx.createBiquadFilter(); v.lp.type = 'lowpass'; v.lp.Q.value = .4; v.pan = ctx.createStereoPanner(); v.att = ctx.createGain(); v.pos = { x: o.pos.x, y: o.pos.y || 0, z: o.pos.z };
      v.follow = o.follow ? o.pos : null; v.near = o.near || S.near || 7; head.connect(v.lp).connect(v.att).connect(v.pan).connect(bus); place(v, true); head = v.pan;
    } else if (o.pan) { v.pan = ctx.createStereoPanner(); v.pan.pan.value = clamp(o.pan, -1, 1); head.connect(v.pan).connect(bus); head = v.pan; } else head.connect(bus);
    const send = o.send ?? S.send; if (send > .01 && S.bus !== 'ui' && S.bus !== 'music') { v.send = ctx.createGain(); v.send.gain.value = send; head.connect(v.send).connect(sends[o.bus || S.bus] || verbIn); }
  }
  function place(v, now) {
    if (v.follow) { v.pos.x = v.follow.x; v.pos.y = v.follow.y || 0; v.pos.z = v.follow.z; }
    const dx = v.pos.x - listener.x, dy = v.pos.y - listener.y, dz = v.pos.z - listener.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || .001;
    const a = d <= v.near ? 1 : Math.pow(v.near / d, .9), pan = clamp((dx * listener.rx + dz * listener.rz) / Math.max(d, 2.5), -1, 1) * .72, f = clamp(19000 * Math.pow(v.near / Math.max(d, v.near), 1.15), 900, 19000);
    if (now) { v.att.gain.value = a; v.pan.pan.value = pan; v.lp.frequency.value = f; v.a = a; v.p = pan; }
    else if (Math.abs(a - v.a) > .01 || Math.abs(pan - v.p) > .01) { v.a = a; v.p = pan; const t = ctx.currentTime; v.att.gain.setTargetAtTime(a, t, .04); v.pan.pan.setTargetAtTime(pan, t, .04); v.lp.frequency.setTargetAtTime(f, t, .06); }
  }
  const SMALL = new Set(['bossBells', 'sackBells', 'bell.jingle', 'bossBelt', 'chain.rattle', 'player.armor', 'amb.garland', 'amb.chain']); let hushT = 0;
  const find = (n) => sounds.get(n) || sounds.get(ALIASES[n]);
  function play(name, o = {}) {
    // the very click that wakes the sound up may already have one: the context needs a few milliseconds more
    if (!ctx || (ctx.state !== 'running' && performance.now() - gestureT > 700)) return dead;
    const S = find(name); if (!S) { if (!ready) return dead; missing.set(name, (missing.get(name) || 0) + 1); return dead; }
    const t = ctx.currentTime, loop = o.loop ?? false;
    if (!loop && t - (lastPlay.get(name) ?? -1) < (o.gap ?? GAP[name] ?? .035)) return dead;          // two of the same in one frame only sound louder, not better
    if (t < hushT && SMALL.has(name)) return dead;
    lastPlay.set(name, t);
    if (voices.size > (few ? 38 : 56) && !loop) { let q = null; for (const v of voices) if (!v.loop && v.bus !== 'voice' && (!q || v.end < q.end)) q = v; q?.handle.stop(.03); }
    let k = o.variant !== undefined ? o.variant % S.s.length : S.s.length > 1 ? Math.floor(Math.random() * (S.s.length - 1)) : 0; if (o.variant === undefined && S.s.length > 1 && k >= S.last && S.last >= 0) k++; k %= S.s.length; S.last = k;
    const [at, len] = S.s[k], src = ctx.createBufferSource(), v = { name, bus: S.bus, src, loop, rate: (o.rate || 1) * (o.exact || loop || S.bus === 'ui' ? 1 : .975 + Math.random() * .05), base: S.g[k], vol: o.gain ?? 1, world: S.bus !== 'ui' && S.bus !== 'music' };
    src.buffer = S.buf; v.gain = ctx.createGain(); src.connect(v.gain); src.playbackRate.value = v.rate * (v.world ? 1 - slow * .38 : 1);
    const g = v.base * v.vol, when = t + Math.max(0, o.delay || 0);
    if (loop) { src.loop = true; src.loopStart = at; src.loopEnd = at + len; v.gain.gain.setValueAtTime(0.0001, when); v.gain.gain.linearRampToValueAtTime(Math.max(.0001, g), when + (o.fade ?? .4)); src.start(when, at + Math.random() * len * .9); v.end = Infinity; }
    else { const from = clamp(o.from || 0, 0, len * .95); if (o.fade || from) { v.gain.gain.setValueAtTime(0, when); v.gain.gain.linearRampToValueAtTime(g, when + (o.fade || .004)); } else v.gain.gain.value = g; src.start(when, at + from, len - from); v.end = when + (len - from) / v.rate; }
    route(v, o, S); voices.add(v);
    const done = () => { if (v.over) return; v.over = true; voices.delete(v); v.gain.disconnect(); v.pan?.disconnect(); v.lp?.disconnect(); v.att?.disconnect(); v.send?.disconnect(); };
    src.onended = done;
    v.handle = {
      dur: len / v.rate, get playing() { return !v.over; },
      stop(fade = .08) { if (v.over || v.stopping) return; v.stopping = true; const n = ctx.currentTime; v.gain.gain.cancelScheduledValues(n); v.gain.gain.setTargetAtTime(0, n, Math.max(.004, fade / 3)); try { src.stop(n + fade + .02); } catch { done(); } },
      set({ gain, rate, pos } = {}) { if (v.over || v.stopping) return; const n = ctx.currentTime; if (gain !== undefined && Math.abs(gain - v.vol) > .004) { v.vol = gain; v.gain.gain.cancelScheduledValues(n); v.gain.gain.setTargetAtTime(v.base * gain, n, .06); } if (rate !== undefined && Math.abs(rate - v.rate) > .003) { v.rate = rate; src.playbackRate.setTargetAtTime(rate * (v.world ? 1 - slow * .38 : 1), n, .05); } if (pos && v.pos && !v.follow) { v.pos.x = pos.x; v.pos.y = pos.y || 0; v.pos.z = pos.z; } },
    };
    return v.handle;
  }
  // Pause: what sounds in the arena stops where it is, like the picture, and goes on from there. Wind, music and menus live on.
  let frozen = false, frozeAt = 0;
  function freeze(on) {
    if (on === frozen) return; frozen = on;
    const t = ctx.currentTime, gone = t - frozeAt; if (on) frozeAt = t;
    for (const v of voices) {
      if (!v.world || v.bus === 'ambience' || v.over || v.stopping) continue;
      v.src.playbackRate.cancelScheduledValues(t); v.src.playbackRate.setValueAtTime(on ? 0 : v.rate * (1 - slow * .38), t);
      if (!on && v.end !== Infinity) v.end += gone;
    }
  }
  // A loop survives being asked for before the first click: it starts as soon as sound is allowed.
  function loop(name, o = {}) {
    let h = null, off = false, want = { gain: o.gain ?? 1, rate: o.rate ?? 1, pos: o.pos };
    const go = () => { if (off || (h && h !== dead)) return true; if (!find(name) && !ready) return false; h = play(name, { ...o, ...want, loop: true }); return h !== dead || ready; };
    if (!ctx || ctx.state !== 'running' || !go()) later.add(go);
    return { get playing() { return !off; }, set(p) { Object.assign(want, p); if (h && h !== dead) h.set(p); }, stop(f = .3) { off = true; later.delete(go); h?.stop(f); } };
  }
  const later = new Set();

  function unlock() {
    if (!ctx) build(); if (!ctx) return;
    if (ctx.state !== 'running') { try { const p = ctx.resume(); p?.catch?.(() => {}); } catch {} }
    unlocked = true;
  }
  for (const e of ['pointerdown', 'keydown', 'touchstart', 'mousedown', 'click']) window.addEventListener(e, () => { gestureT = performance.now(); unlock(); }, { capture: true, passive: true });
  // Somebody who only ever touches a controller. Some browsers count its buttons as permission and say so, some pages may make sound anyway:
  // a context that is thrown away again finds that out. The real one is never made too early, for while it may not run it would hoard every
  // sound and let them all go at the first click. Where nothing helps, soundhint.js asks for that click.
  let asked = 0, probe = null, probeT = 0, tries = 0;
  const pressed = () => { try { for (const p of navigator.getGamepads?.() || []) if (p?.buttons?.some((b) => b.pressed)) return true; } catch {} return false; };
  const padWake = setInterval(() => {
    if (ctx?.state === 'running') { clearInterval(padWake); probe?.close?.()?.catch?.(() => {}); return; }
    const t = performance.now(), wake = () => { if (!asked) gestureT = t; asked = t; unlock(); };
    if (navigator.userActivation?.hasBeenActive) { if (!asked || t - asked > 1000) wake(); return; }
    if (probe) { const free = probe.state === 'running'; if (free || t - probeT > 500) { probe.close?.()?.catch?.(() => {}); probe = null; if (free) wake(); } return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (ctx || !AC || tries > 2 || !pressed()) return;
    tries++; probeT = t; try { probe = new AC(); } catch { probe = null; }
  }, 40);
  document.addEventListener('visibilitychange', () => { if (!ctx || !unlocked) return; if (document.hidden) ctx.suspend?.(); else ctx.resume?.(); });

  const user = { master: 1, music: 1, sfx: 1, voice: 1 };
  const api = {
    get ctx() { return ctx; }, buses, get now() { return ctx ? ctx.currentTime : 0; }, get ready() { return ready; }, get music() { return G.music; }, missing, sounds, voices,
    get verb() { return sends.voice || verbIn; }, get out() { return trim; },
    unlock, play, loop, has: (n) => !!find(n),
    whenReady(fn) { if (ready) fn(); else waiting.push(fn); },
    /** A spoken line. One at a time: a new line cuts the old one short. */
    say(id, o = {}) { if (G.voice?.say && !find(id) && !find('voice.' + id)) return G.voice.say(id, o); const n = find('voice.' + id) ? 'voice.' + id : id; api._line?.stop(.12); const h = play(n, { bus: 'voice', send: .3, exact: true, ...o }); api._line = h; if (h.dur) { api.duck('music', -5, .08, h.dur, .5); } return { duration: h.dur, stop: h.stop, playing: h !== dead }; },
    async load(url) { if (!ctx) return null; const r = await fetch(url); return ctx.decodeAudioData(await r.arrayBuffer()); },
    // The deepest duck that is still running wins: a parry in the middle of his sentence doesn't lift the music back over his words.
    duck(bus, dB, attack = .02, hold = .1, release = .4) {
      const d = duckers[bus]; if (!d || !ctx) return;
      const t = ctx.currentTime, list = ducks[bus] ||= [];
      for (let i = list.length - 1; i >= 0; i--) if (list[i].until <= t) list.splice(i, 1);
      list.push({ g: db(dB), until: t + attack + hold, release }); list.sort((a, b) => a.until - b.until);
      d.gain.cancelScheduledValues(t); let at = t, tau = Math.max(.003, attack / 3);
      for (let i = 0; i <= list.length; i++) {
        let g = 1; for (let k = i; k < list.length; k++) g = Math.min(g, list[k].g);
        d.gain.setTargetAtTime(g, at, tau);
        if (i < list.length) { at = list[i].until; tau = Math.max(.02, list[i].release / 3); }
      }
    },
    hush(sec) { if (ctx) hushT = ctx.currentTime + sec; },
    muffle(x, sec = 0) { muf.want = clamp(x, 0, 1); muf.hold = sec; },
    slowmo(x) { api._slow = clamp(x, 0, 1); },
    volume(k, v) {
      user[k] = clamp(+v || 0, 0, 1); if (!ctx) return; const t = ctx.currentTime, set = (n, x) => n.gain.setTargetAtTime(x, t, .03), sq = (x) => x * x;
      if (k === 'master') set(master, sq(user.master)); else for (const b of k === 'sfx' ? ['player', 'boss', 'world', 'ambience', 'ui'] : k === 'music' ? ['music', 'sting'] : [k]) if (buses[b]) { set(buses[b], buses[b]._base * sq(user[k])); set(sends[b], sq(user[k])); }
    },
    stopAll(fade = .15, keep = 'ui') { for (const v of [...voices]) if (v.bus !== keep && !v.loop) v.handle.stop(fade); },
    update() {
      if (!ctx) return;
      if (ctx.state !== 'running') { if (G.input?.device === 'pad') unlock(); return; }
      if (later.size && (G.frame & 7) === 0) for (const f of [...later]) if (f()) later.delete(f);
      freeze(!!G.paused);
      const dt = G.rdt || 1 / 60, cam = G.camera, p = G.player?.pos;
      if (cam) { const e = cam.matrixWorld.elements; const cx = e[12], cy = e[13], cz = e[14], k = p && (G.state === 'fight' || G.state === 'transition') ? .55 : 0; listener.x = cx + ((p?.x || 0) - cx) * k; listener.y = cy + ((p?.y || 0) + 1.6 - cy) * k; listener.z = cz + ((p?.z || 0) - cz) * k; const l = Math.hypot(e[0], e[2]) || 1; listener.rx = e[0] / l; listener.rz = e[2] / l; }
      let n = G.frame; for (const v of voices) if (v.att && (++n % 3) === 0 && (v.loop || v.follow || v.end - ctx.currentTime > .15)) place(v, false);
      // slow motion: the world drops in pitch and goes under water; music and menus stay dry
      const ts = (G.timeScale ?? 1) / (G.speed || 1), w = api._slow ?? (ts > .025 && ts < .9 ? 1 - ts : ts <= .025 ? slow : 0);   // (the slower practice night is not slow motion; a hitstop changes nothing)
      const s1 = slow + (w - slow) * Math.min(1, dt * (w > slow ? 22 : 7));
      if (Math.abs(s1 - slow) > .003) { slow = s1; const t = ctx.currentTime; for (const v of voices) if (v.world) v.src.playbackRate.setTargetAtTime(v.rate * (1 - slow * .38), t, .02); } else slow = s1;
      if (muf.hold > 0 && (muf.hold -= dt) <= 0) muf.want = 0;
      const m = Math.max(muf.want, slow * .55, G.paused ? .8 : 0); if (Math.abs(m - muf.now) > .002) { muf.now += (m - muf.now) * Math.min(1, dt * 9); muffler.frequency.setTargetAtTime(20000 * Math.pow(.022, muf.now), ctx.currentTime, .02); }
      events?.update?.(dt);
    },
    reset() { api._slow = undefined; muf.want = 0; for (const k in ducks) ducks[k].length = 0; api.stopAll(.2); events?.reset?.(); },
    state(now, prev) { openRest(); events?.state?.(now, prev); },
  };
  // The loading screen only waits for the menu sounds; the rest arrives while the title is on.
  api.init = async () => { await Promise.race([fetching.then(() => fetches.find((f) => f.name === 'ui')?.done), new Promise((r) => setTimeout(r, 3000))]); };
  let events = null; try { events = wireEvents(G, api); } catch (e) { G.report?.('audio:map', e); }
  return api;
}
