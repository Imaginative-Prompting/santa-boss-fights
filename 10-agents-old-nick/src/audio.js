// OLD NICK - audio engine. Everything heard is synthesised by our own code:
//   tools/audio/*.py render the sound effects and the score into assets/audio,
//   src/audio/voice.js speaks live (formant synthesis, any sentence).
import { planSpeech, speak, VOICE_RATE } from './audio/voice.js';
import { CLIPS } from './moves.js';

const BASE = new URL('../assets/audio/', import.meta.url);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const FLOW = { hit_flesh: 0.05, hit_heavy: 0.1, hit_armor: 0.03, parry: 0.17, perfect_dodge: 0.17, dodge: 0.05, riposte: 0.34, lantern_burst: 0.16, block: -0.04, hero_hurt: -0.45, guard_break: -0.4, hero_death: -1 };
const smooth = (a, b, x) => { const t = clamp((x - a) / Math.max(1e-6, b - a)); return t * t * (3 - 2 * t); };
const RATE = 48000;
const TRIM = { music: 0.68, sfx: 1.15, voice: 0.31 };      // where the three sit against each other when all sliders are equal

class AudioEngine {
  constructor() {
    this.ctx = null; this.ready = false;
    this.vol = { master: 0.9, music: 0.75, sfx: 1, voice: 1 };
    this._bufs = new Map(); this._sfx = null; this._musicDef = null; this._last = {}; this._lastT = {};
    this._warned = new Set(); this._active = new Set(); this._wantMusic = 'none'; this._cur = null;
    this._int = 0.4; this._intS = 0.4; this._time = 1; this._voiceLvl = 0; this._speech = new Map(); this._speechId = 0;
    this._lp = [0, 1.7, 8]; this._lf = [0, 0, -1]; this._windAmt = 0.5; this._duckUntil = 0; this._pauseK = 1;
    this._loading = this._load().catch(e => console.warn('[audio] load', e));
  }

  // ---------------------------------------------------------------- loading
  async _json(n) { const r = await fetch(new URL(n, BASE)); if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); }
  async _buf(n) {
    if (this._bufs.has(n)) return this._bufs.get(n);
    const p = (async () => {
      const r = await fetch(new URL(n, BASE)); if (!r.ok) throw new Error(n + ' ' + r.status);
      const off = new OfflineAudioContext(2, 1, RATE);
      return off.decodeAudioData(await r.arrayBuffer());
    })();
    this._bufs.set(n, p); return p;
  }
  async _bufAlt(a, b) { try { return await this._buf(a); } catch (e) { if (!b) throw e; return this._buf(b); } }   // opus first, mp3 for browsers without it
  async _load() {
    if (typeof OfflineAudioContext === 'undefined') return;
    try {
      const d = await this._json('sfx.json');
      const b = this._sfxBuf = await this._bufAlt(d.file, d.alt), x = b.getChannelData(0); let pk = 0, pi = 0;   // find the sync click: whatever delay a codec adds is taken out
      for (let i = 0; i < b.sampleRate * 0.24; i++) if (Math.abs(x[i]) > pk) { pk = Math.abs(x[i]); pi = i; }
      const sh = pk > 0.2 ? pi / b.sampleRate - d.sync : 0; const seen = new Set();
      for (const k in d.sounds) for (const v of d.sounds[k].v) if (!seen.has(v)) { seen.add(v); v[0] = Math.max(0, v[0] + sh - 0.001); }
      this._sfx = d;
    } catch (e) { console.warn('[audio] sfx missing', e.message); }
    try {
      this._musicDef = await this._json('music.json');
      // the menu and the first phase first, the rest right behind them
      for (const k of ['menu', 'intro', 'phase1', 'death', 'win', 'phase2', 'phase3']) {
        const m = this._musicDef[k]; if (!m) continue;
        m.bufs = await Promise.all(m.stems.map(s => this._bufAlt(s.file, s.alt)));
        if (this.ctx && this._wantMusic === k && (!this._cur || this._cur.name !== k)) this._startMusic(k);
      }
    } catch (e) { console.warn('[audio] music missing', e.message); }
  }

  // ---------------------------------------------------------------- graph
  init() {
    try {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this._loading; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return this._loading;
      const c = this.ctx = new AC({ latencyHint: 'interactive', sampleRate: RATE });
      const g = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
      this.limiter = c.createDynamicsCompressor();
      this.limiter.threshold.value = -5; this.limiter.knee.value = 4; this.limiter.ratio.value = 16;
      this.limiter.attack.value = 0.001; this.limiter.release.value = 0.12; this.out = g(0.72, c.destination); this.limiter.connect(this.out);
      this.master = g(this.vol.master, this.limiter);
      this.world = g(1, this.master);                      // everything that belongs to the fight (muffled on pause)
      this.sfxLP = c.createBiquadFilter(); this.sfxLP.type = 'lowpass'; this.sfxLP.frequency.value = 20000; this.sfxLP.Q.value = 0.3; this.sfxLP.connect(this.world);
      this.sfxBus = g(this.vol.sfx * TRIM.sfx, this.sfxLP);
      this.uiBus = g(this.vol.sfx * 0.8, this.master);
      this.voiceBus = g(this.vol.voice * TRIM.voice, this.world);
      this.musicLP = c.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.musicLP.frequency.value = 20000; this.musicLP.Q.value = 0.4;
      this.musicBus = g(this.vol.music * TRIM.music, this.master); this.musicDuck = g(1, this.musicBus); this.musicLP.connect(this.musicDuck);
      // churchyard reverb: early slaps off the stone, then a long dark tail
      this.rev = c.createConvolver(); this.rev.buffer = this._ir(2.6, 0.55, 5200); this.revOut = g(0.55, this.world); this.rev.connect(this.revOut);
      this.hall = c.createConvolver(); this.hall.buffer = this._ir(4.2, 1.1, 3400); this.hallOut = g(0.9, this.world); this.hall.connect(this.hallOut);
      this._voiceChain(g); this._wind(g);
      if (c.state === 'suspended') c.resume();
      this.ready = true; this._speechBuf('Hm.', 'calm');                 // wakes the voice worker, so that his first word is on time
      const again = () => { if (this.ctx.state !== 'running') this.ctx.resume(); };
      for (const e of ['pointerdown', 'keydown']) addEventListener(e, again, { passive: true });
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.ctx.suspend(); else this.ctx.resume(); });   // no music from a tab nobody looks at
      if (this._wantMusic !== 'none') this._startMusic(this._wantMusic);
    } catch (e) { console.warn('[audio] init', e); }
    return this._loading;
  }
  _ir(len, tail, bright) {
    const c = this.ctx, n = Math.floor(len * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0, lp2 = 0;
      for (let i = 0; i < n; i++) {
        const t = i / c.sampleRate, k = Math.exp(-2 * Math.PI * (bright * Math.exp(-t / (tail * 1.3)) + 350) / c.sampleRate);
        lp = rnd() * (1 - k) + lp * k; lp2 = lp * (1 - k) + lp2 * k;
        d[i] = lp2 * (Math.exp(-t / tail) * 0.9 + Math.exp(-t / (tail * 0.25)) * 0.6) * Math.min(1, t / 0.004);
      }
      for (const [t, a] of [[0.013, 0.5], [0.029, -0.4], [0.047, 0.36], [0.083, 0.3], [0.131, -0.22], [0.19, 0.16]]) {
        const i = Math.floor((t + ch * 0.0037) * c.sampleRate); for (let j = 0; j < 30; j++) d[i + j] += a * Math.exp(-j / 7) * 0.5;
      }
      let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e;
    }
    this.rev && (this.rev.normalize = false);
    return b;
  }
  _voiceChain(g) {
    const c = this.ctx;
    this.voiceIn = g(1);
    const shaper = c.createWaveShaper(), cv = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); } shaper.curve = cv;
    const lo = c.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 170; lo.gain.value = 5;
    const pr = c.createBiquadFilter(); pr.type = 'peaking'; pr.frequency.value = 2300; pr.Q.value = 0.8; pr.gain.value = 5;
    this.voicePan = c.createPanner(); Object.assign(this.voicePan, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 14, rolloffFactor: 0.5, maxDistance: 90 });
    this.voiceIn.connect(shaper); shaper.connect(lo); lo.connect(pr); pr.connect(this.voicePan); this.voicePan.connect(this.voiceBus);
    const send = g(0.2, this.hall); pr.connect(send); this.voiceSend = send;
    this.voiceAn = c.createAnalyser(); this.voiceAn.fftSize = 512; pr.connect(this.voiceAn); this._va = new Float32Array(512);
  }
  _wind(g) {
    const c = this.ctx, n = c.sampleRate * 6, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let a = 0, bb = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = a * 0.985 + w * 0.015; bb = bb * 0.86 + w * 0.14; d[i] = a * 3.2 + bb * 0.35; } for (let i = 0; i < 4800; i++) { const k = i / 4800; d[i] = d[i] * k + d[n - 4800 + i] * (1 - k); } }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = (n - 4800) / c.sampleRate;
    this.windG = g(0, this.world); this.windF = [];
    for (const [f, q, a, pan] of [[210, 0.8, 0.9, 0], [520, 5, 0.55, -0.7], [860, 9, 0.32, 0.75], [1700, 6, 0.13, 0.2]]) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const gg = g(a); const p = c.createStereoPanner(); p.pan.value = pan;
      s.connect(bp); bp.connect(gg); gg.connect(p); p.connect(this.windG); this.windF.push({ bp, f, gg, a, ph: Math.random() * 9 });
    }
    s.start();
  }

  // ---------------------------------------------------------------- the moments the orchestra itself takes part in
  bind(G) {
    if (this._G || !G || !G.bus || !G.bus.on) return; this._G = G; const on = (n, f) => G.bus.on(n, d => { try { f(d || {}); } catch (e) { this._once('on ' + n, e); } }); let roar = 0;
    on('boss:phase', d => { const n = d.phase || d.n || 2; this.wind(n > 2 ? 1 : 0.7); if (d.quiet) return; roar = 0; this.duck(0.86, n === 2 ? 4.3 : 1.25); this.play('clock_chime', { vol: 1.3, pitch: 0.5 }); if (n === 2) this.play('sack_drag', { vol: 0.8, pitch: 0.7 }).stop(3.2); else this.play('church_door', { pos: [0, 4, -26], vol: 1.6, delay: 1.3 }); });   // breath held until the roar
    on('boss:roar', d => { if (d.phase && !roar) { roar = 1; this._duckUntil = 0; this.play('phase_shift'); this.muffle(0.25, 0.6); } });
    on('p:dead', () => { this._flow = 0; });
    // inside the sack: the whole world behind wet cloth
    const sack = k => { const c = this.ctx; if (!c) return; const t = c.currentTime; for (const n of [this.sfxLP, this.musicLP]) { n.frequency.cancelScheduledValues(t); n.frequency.setTargetAtTime(k ? 420 : 20000, t, k ? 0.05 : 0.03); if (k) n.frequency.setTargetAtTime(20000, t + 2.6, 0.1); } };
    on('boss:grab', () => sack(1)); on('boss:ungrab', () => sack(0));
    on('boss:mourn', d => { if ((d.n || 0) >= 3) this._rageT = this.ctx ? this.ctx.currentTime + 22 : 0; });          // the third stone: no more restraint in the orchestra either
    on('deer:broken', d => { this.play('deer_broken', { pos: d.point }); this.duck(0.65, 2.4); });
    // the little clerks behind the fence have opinions
    const clerks = (n, vol, delay) => { const t = this.ctx ? this.ctx.currentTime : 0; if (!this.ctx || t < (this._clT || 0)) return; this._clT = t + 2.4; const a = Math.random() * 6.283; this.play(n, { pos: [Math.sin(a) * 23, 1, Math.cos(a) * 23], vol, delay }); };
    on('p:hurt', d => { if (Math.random() < 0.65) clerks('clerks_giggle', 1 + (d.power || 0) * 0.5, 0.35 + Math.random() * 0.2); });
    on('p:deflect', () => { if (Math.random() < 0.4) clerks('clerks_gasp', 0.9, 0.12); }); on('boss:break', () => { this.play('sting_open'); clerks('clerks_gasp', 1.5, 0.25); });
    // when time bends, so does the sound (and it snaps back)
    on('time:slow', d => { if ((d.scale || 1) > 0.7) return; clearTimeout(this._slowT); this.slowmo(Math.max(0.5, Math.sqrt(d.scale || 0.3))); this._slowT = setTimeout(() => this.slowmo(1), 1000 * (d.secs || 0.4)); });
    on('flow:mode', d => { if (d.mode === 'title') this.wind(0.5); if (d.mode === 'intro' || d.mode === 'fight' && d.prev !== 'paused') this.wind(0.45); if (d.mode === 'won') { this.wind(0.12); this.play('church_door', { pos: [0, 4, -26], vol: 1.3, delay: 3.4 }); } });
  }

  // His weapon is heard BEFORE it lands: the rush of air starts when he lets go and peaks at the blow, whatever delay he put in,
  // and it travels through the stereo field with the weapon itself.
  _swings(t) {
    const G = this._G, A = G && G.santaAnim, b = G && G.boss; if (!A || !A.name || !b || !b.pos) return; const S = this._sw || (this._sw = { name: '', time: 0, done: {}, live: [] });
    const at = n => { const o = G.santa && G.santa.sockets && G.santa.sockets[n]; if (!o || !o.matrixWorld) return null; const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
    for (const w of S.live) { const p = at(w.sock); if (p) w.h.set(p); } S.live = S.live.filter(w => t < w.end);
    const time = A.time || 0, sp = A.speed === undefined ? 1 : A.speed; if (A.name !== S.name || time < S.time - 0.05) { S.name = A.name; S.done = {}; } S.time = time;
    const c = CLIPS[A.name]; if (!c || !c.hits || !c.hits.length || G.mode !== 'fight' || sp < 0.2 || /leap_land/.test(A.name)) return;
    const [h0, h1] = c.hits[0], n = /spin/.test(A.name) ? 2 : 1, cz = /^cz_/.test(A.name), heavy = /slam|overhead|spin|plant/.test(A.name);
    for (let i = 0; i < n; i++) {
      const hit = h0 + (n > 1 ? (h1 - h0) * (0.2 + 0.5 * i) : Math.min(0.07, (h1 - h0) * 0.4)); if (S.done[i] || time < Math.max((c.hold || 0) + 0.004, hit - 0.42) || time > hit + 0.06) continue; S.done[i] = 1;
      const [snd, peak, pitch, vol] = cz ? ['crozier_swing', 0.29, /thrust|hook/.test(A.name) ? 1.18 : heavy ? 0.86 : 1, 1] : /stomp/.test(A.name) ? ['sack_whoosh', 0.4, 0.75, 0.45] : /backhand/.test(A.name) ? ['swing_heavy', 0.23, 0.72, 1.3] : ['sack_whoosh', 0.4, /grab/.test(A.name) ? 1.2 : heavy ? 0.86 : 1, 1];
      const sock = cz ? 'crozierTip' : /backhand/.test(A.name) ? 'handL' : /stomp/.test(A.name) ? 'chest' : 'sackHead', rem = Math.max(0, hit - time) / sp;
      const h = this.play(snd, { pos: at(sock) || b.pos, pitch, vol, skip: Math.max(0, peak - rem * pitch) }); S.live.push({ h, sock, end: t + 0.7 });
    }
  }

  // he breathes. Close by you can hear it, and on his knees he pants
  _breath(t) {
    const G = this._G, A = G && G.santaAnim, b = G && G.boss; if (!A || !b || !b.pos || G.mode !== 'fight' || t < (this._brT || 0)) return; const n = A.name || '', p = G.player && G.player.pos;
    const down = /stagger_loop/.test(n), calm = /^(idle|walk|strafe|back)/.test(n); if (!down && !calm || !p || Math.hypot(p.x - b.pos.x, p.z - b.pos.z) > 11) { this._brT = t + 0.4; return; }
    this._brT = t + (down ? 1.35 : 3.6 + Math.random() * 1.6); this.play('boss_breath', { pos: [b.pos.x, 2.9, b.pos.z], vol: down ? 1.5 : 0.9, pitch: down ? 1.3 : 0.95 + (b.phase || 1) * 0.07 });
  }

  // the cathedral clock creeps to midnight with his wounds, and strikes every quarter of him: one, two, three
  _clock() {
    const G = this._G, b = G && G.boss; if (!b || !b.hpMax || G.mode !== 'fight') { if (G && G.mode !== 'paused') this._q = undefined; return; }
    const q = Math.min(3, Math.floor((1 - b.hp / b.hpMax) * 4)); if (this._q === undefined) { this._q = q; return; } if (q <= this._q) { this._q = q; return; } this._q = q;
    for (let i = 0; i < q; i++) this.play('clock_chime', { delay: 0.6 + i * 1.5 });
  }

  // ---------------------------------------------------------------- frame
  update(dt, camera) {
    const c = this.ctx; if (!c) return;
    try {
      const t = c.currentTime;
      if (!this._G && typeof window !== 'undefined' && window.G) this.bind(window.G);
      this._clock(); this._swings(t); this._breath(t);
      if (this._sfx && t > (this._fireT || 0)) { this._fireT = t + 1.5; this._fires = this._fires || []; [[-8.9, 4.8, -23.2], [8.9, 4.8, -23.2]].forEach((p, i) => { if (!this._active.has(this._fires[i])) this._fires[i] = this.play('fire_loop', { pos: p, vol: 1.3, pitch: 1 - i * 0.07 }); }); }
      if (camera && camera.matrixWorld) {
        const e = camera.matrixWorld.elements, L = c.listener; this._lp = [e[12], e[13], e[14]]; this._lf = [-e[8], -e[9], -e[10]];
        if (L.positionX) {
          L.positionX.value = e[12]; L.positionY.value = e[13]; L.positionZ.value = e[14];
          L.forwardX.value = -e[8]; L.forwardY.value = -e[9]; L.forwardZ.value = -e[10]; L.upX.value = e[4]; L.upY.value = e[5]; L.upZ.value = e[6];
        } else { L.setPosition(e[12], e[13], e[14]); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
      }
      this._flow = (this._flow || 0) * Math.exp(-(dt || 0.016) / 13); const hot = t < (this._rageT || 0) ? 1 : clamp(this._int + this._flow * 0.55);
      this._intS += (hot - this._intS) * (1 - Math.exp(-(dt || 0.016) * (hot > this._intS ? 2.6 : this._flow < 0 ? 2.2 : 0.5)));
      const tick = t - (this._tickT || 0) > 0.05; if (tick) this._tickT = t;
      if (tick && this._cur && this._cur.stems) for (const s of this._cur.stems) if (s.lo !== undefined && t > s.t0) s.lay.gain.setTargetAtTime(smooth(s.lo, s.hi, this._intS) * (1 - (s.floor || 0)) + (s.floor || 0), t, 0.12);
      if (this.voiceAn) {
        this.voiceAn.getFloatTimeDomainData(this._va); let r = 0; for (let i = 0; i < 512; i++) r += this._va[i] * this._va[i];
        r = clamp(Math.sqrt(r / 512) * 3.4); this._voiceLvl += (r - this._voiceLvl) * (r > this._voiceLvl ? 0.55 : 0.22);
      }
      if (!tick) return; const w = this._windAmt, dw = 0.05; this.windG.gain.setTargetAtTime(0.10 + w * 0.34, t, 0.8);
      for (const f of this.windF) { f.ph += dw * (0.25 + w * 0.5); const m = Math.sin(f.ph) * 0.5 + Math.sin(f.ph * 0.37 + 2) * 0.5; f.bp.frequency.setTargetAtTime(f.f * (1 + m * 0.34), t, 0.2); f.gg.gain.setTargetAtTime(f.a * (0.55 + 0.45 * Math.sin(f.ph * 0.61 + f.f)), t, 0.2); }
      const talking = t < this._duckUntil; const want = talking ? this._duckTo : 1;
      this.musicDuck.gain.setTargetAtTime(want * this._pauseK, t, talking ? 0.07 : 0.35);
    } catch (e) { this._once('update', e); }
  }
  _once(k, e) { if (!this._warned.has(k)) { this._warned.add(k); console.warn('[audio]', k, e && e.message || ''); } }

  // ---------------------------------------------------------------- effects
  play(name, o = {}) {
    const none = { stop() {}, set() {} };
    try {
      const c = this.ctx; if (!c || !this._sfx) return none;
      const d = this._sfx.sounds[name]; if (!d) { this._once('unknown sound "' + name + '"'); return none; }
      const now = c.currentTime + (o.delay || 0);
      if (!o.delay && !d.loop && this._lastT[name] !== undefined && now - this._lastT[name] < 0.028) return none; this._lastT[name] = now;
      if (this._active.size > 44) for (const f of this._active) if (!f.loop) { f.stop(0.03); this._active.delete(f); break; }
      if (FLOW[name]) this._flow = clamp((this._flow || 0) + FLOW[name], -0.35, 1);
      if (name === 'naughty' && this._voice) { o = { ...o, vol: (o.vol === undefined ? 1 : o.vol) * 0.6 }; this._voice.g.gain.setTargetAtTime(1.6, c.currentTime, 0.06); }      // he is still reading the verdict: the page lands under his voice, not on it
      let i = Math.floor(Math.random() * d.v.length); if (d.v.length > 1 && i === this._last[name]) i = (i + 1) % d.v.length; this._last[name] = i;
      const [off, len] = d.v[i], s = c.createBufferSource(); s.buffer = this._sfxBuf;
      const tuned = d.key !== undefined ? this._inKey(d.key) : 1;
      const rate = (o.pitch || 1) * tuned * (1 + (Math.random() * 2 - 1) * (d.rnd || 0)); const slow = d.ui ? 1 : this._time;
      s.playbackRate.value = rate * slow;
      const g = c.createGain(); g.gain.value = (o.vol === undefined ? 1 : o.vol) * (d.g || 1) * (d.rnd ? 0.93 + Math.random() * 0.12 : 1); s.connect(g);
      const nodes = [s, g]; let out = g, set = () => {};
      let wet = o.wet !== undefined ? o.wet : (d.wet === undefined ? 0.18 : d.wet);
      const pos = o.pos && (o.pos.isVector3 ? [o.pos.x, o.pos.y, o.pos.z] : Array.isArray(o.pos) ? o.pos : o.pos.x !== undefined ? [o.pos.x, o.pos.y || 0, o.pos.z] : null);
      if (pos && !d.ui && isFinite(pos[0] + pos[1] + pos[2])) {
        const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = d.ref || 7; p.rolloffFactor = 0.75; p.maxDistance = 120;
        const put = q => { if (p.positionX) { p.positionX.value = q[0]; p.positionY.value = q[1]; p.positionZ.value = q[2]; } else p.setPosition(q[0], q[1], q[2]); };
        put(pos); set = q => put(q.isVector3 ? [q.x, q.y, q.z] : q);
        const dist = Math.hypot(pos[0] - this._lp[0], pos[1] - this._lp[1], pos[2] - this._lp[2]); wet *= 1 + dist / 18;
        if (dist > 14) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(1800, 16000 * Math.exp(-(dist - 14) / 26)); g.connect(f); f.connect(p); nodes.push(f); } else g.connect(p);
        nodes.push(p); out = p;
      }
      out.connect(d.ui ? this.uiBus : this.sfxBus);
      if (wet > 0.01) { const w = c.createGain(); w.gain.value = Math.min(1, wet); g.connect(w); w.connect(d.hall ? this.hall : this.rev); nodes.push(w); }
      const sk = Math.min(len * 0.8, o.skip !== undefined ? o.skip : d.skip || 0);
      if (d.loop) { s.loop = true; s.loopStart = off; s.loopEnd = off + len; s.start(now, off); } else { if (sk > 0.004) { const v = g.gain.value; g.gain.setValueAtTime(v * 0.15, now); g.gain.linearRampToValueAtTime(v, now + 0.02); } s.start(now, off + sk, len - sk); }
      const h = { s, rate, ui: !!d.ui, loop: !!d.loop, set, stop: (f = 0.08) => { try { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, Math.max(0.005, f / 3)); s.stop(t + f + 0.05); } catch (_) {} }, vol: v => g.gain.setTargetAtTime(v * (d.g || 1), c.currentTime, 0.05) };
      s.onended = () => { this._active.delete(h); for (const n of nodes) try { n.disconnect(); } catch (_) {} }; this._active.add(h);
      if (d.duck) this.duck(d.duck[0], d.duck[1]);
      if (d.muffle) this.muffle(d.muffle[0] * (o.vol === undefined ? 1 : o.vol), d.muffle[1]);
      return h;
    } catch (e) { this._once('play ' + name, e); return none; }
  }
  // tuned sounds (parry bell, tolls, stingers) are bent onto a note of the chord the score is on right now
  _inKey(k) {
    const m = this._cur; if (!m || !m.def.chords) return 1;
    const t = this.ctx.currentTime - m.t0; if (t < 0) return 1;
    const ch = m.def.chords, L = m.def.loop, pc = ch[Math.floor(((t % L) / L) * ch.length) % ch.length];
    let best = 99; for (const n of pc) for (let o = -24; o <= 24; o += 12) { const x = n + o - k; if (Math.abs(x) < Math.abs(best)) best = x; }
    return Math.pow(2, best / 12);
  }

  // ---------------------------------------------------------------- score
  music(state) { if (state !== this._wantMusic) this._flow = 0; if (state === 'death' || state === 'none') this._rageT = 0; this._wantMusic = state; if (this.ctx) { try { this._startMusic(state); } catch (e) { this._once('music', e); } } }
  intensity(x) { this._int = clamp(+x || 0); }
  _startMusic(name) {
    const c = this.ctx, now = c.currentTime, old = this._cur;
    if (old && old.name === name) return;
    const def = this._musicDef && this._musicDef[name];
    if (name !== 'none' && (!def || !def.bufs)) { if (this._musicDef && !this._musicDef[name]) this._stopMusic(old, now, 1.5); return; }
    let at = now + 0.05;
    if (old && old.def && !old.def.once && name !== 'death' && name !== 'none' && !(/^phase[23]/.test(name))) {                // land on the next bar (or beat) of what is playing
      const q = (name === 'win' ? 1 : (old.def.quant || 4)) * 60 / old.def.bpm, p = (now + 0.08 - old.t0) / q; at = old.t0 + Math.ceil(p) * q; if (at - now > 2.6) at = old.t0 + Math.ceil(p * old.def.beats) / old.def.beats * q; if (at < now + 0.03) at = now + 0.03;
    }
    if (old) this._stopMusic(old, name === 'none' || name === 'death' ? now : at, name === 'death' ? 1.6 : name === 'none' ? 1.2 : 0.5, name === 'death');
    if (name === 'none') { this._cur = null; return; }
    // every new attempt enters the piece at another section: nobody should learn to hate bar one
    let skip = 0; if (name === 'phase1' && def.loop) { const k = old && old.name === 'intro' ? 0 : (this._try = (this._try || 0) + 1); skip = [0, 16, 8, 24][k % 4] * def.beats * 60 / def.bpm; }
    const m = { name, def, t0: at - skip, stems: [] };
    def.stems.forEach((s, i) => {
      const src = c.createBufferSource(); src.buffer = def.bufs[i];
      const pre = def.pre || 0; if (def.loop && !def.once) { src.loop = true; src.loopStart = pre; src.loopEnd = pre + def.loop; }
      const g = c.createGain(); g.gain.value = 0; const lay = c.createGain(); lay.gain.value = s.lo === undefined ? 1 : smooth(s.lo, s.hi, this._intS) * (1 - (s.floor || 0)) + (s.floor || 0);
      src.connect(lay); lay.connect(g); g.connect(this.musicLP);
      const fin = def.fade || 0.02; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(s.g === undefined ? 1 : s.g, at + fin); src.start(at, pre + skip);
      m.stems.push({ src, g, lay, lo: s.lo, hi: s.hi, floor: s.floor, t0: at });
    });
    this.musicLP.frequency.cancelScheduledValues(at); this.musicLP.frequency.setTargetAtTime(20000, at, 0.05);
    this._cur = m;
  }
  _stopMusic(m, at, fade, tape) {
    if (!m || !m.stems) return;
    for (const s of m.stems) { try { s.g.gain.cancelScheduledValues(at); s.g.gain.setTargetAtTime(0, at, fade / 3.2); if (tape) s.src.playbackRate.setTargetAtTime(0.45, at, fade / 2); s.src.stop(at + fade * 1.6 + 0.1); } catch (_) {} }
    this._cur = null;
  }
  // seconds until the next beat of the score (for things that want to land on it), and the bar position 0..1
  beat() { const m = this._cur; if (!m || !this.ctx) return { next: 0, phase: 0, bpm: 0 }; const b = 60 / m.def.bpm, t = this.ctx.currentTime - m.t0; return { next: b - (((t % b) + b) % b), phase: (((t % b) + b) % b) / b, bpm: m.def.bpm }; }

  // ---------------------------------------------------------------- his voice
  _worker() {
    if (this._w !== undefined) return this._w;
    try {
      this._w = new Worker(new URL('./audio/voiceWorker.js', import.meta.url), { type: 'module' });
      this._w.onmessage = e => { const { id, pcm } = e.data, r = this._speech.get(id); if (!r) return; this._speech.delete(id); r.res(this._pcm(pcm)); };
      this._w.onerror = e => { this._once('voice worker', e); this._w = null; for (const r of this._speech.values()) r.res(this._pcm(speak(r.text, r.mood))); this._speech.clear(); };   // no worker: he speaks from the main thread
    } catch (e) { this._once('voice worker', e); this._w = null; }
    return this._w;
  }
  _pcm(x) { const b = new AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: VOICE_RATE }); b.copyToChannel(x, 0); return b; }
  _speechBuf(text, mood) {
    const k = mood + '|' + text; this._sc = this._sc || new Map(); if (this._sc.has(k)) return this._sc.get(k);
    const p = new Promise(res => { const w = this._worker(); if (!w) return res(this._pcm(speak(text, mood))); const id = ++this._speechId; this._speech.set(id, { res, text, mood }); w.postMessage({ id, text, mood }); });
    this._sc.set(k, p); if (this._sc.size > 160) this._sc.delete(this._sc.keys().next().value); return p;
  }
  preload(lines, mood = 'calm') { try { for (const l of lines) typeof l === 'string' ? this._speechBuf(l, mood) : this._speechBuf(l.text, l.mood || mood); } catch (e) { this._once('preload', e); } }
  say(text, o = {}) {
    const mood = o.mood || 'calm'; let duration = 1.2; try { duration = planSpeech(text, mood).duration; } catch (e) { this._once('plan', e); }
    const h = { duration, started: Promise.resolve(false), stop: () => {} };
    if (!this.ctx) return h;
    const gen = this._sayGen = (this._sayGen || 0) + 1;
    h.started = this._speechBuf(text, mood).then(b => {
      const c = this.ctx, t = c.currentTime + (o.delay || 0); if (h.dead || gen !== this._sayGen) return false; this._cut(0.12);
      const s = c.createBufferSource(); s.buffer = b; const g = c.createGain(); g.gain.value = (o.vol === undefined ? 1 : o.vol); s.connect(g); g.connect(this.voiceIn);
      if (o.pos) { const q = o.pos, p = this.voicePan; if (p.positionX) { p.positionX.value = q.x === undefined ? q[0] : q.x; p.positionY.value = q.y === undefined ? q[1] : q.y; p.positionZ.value = q.z === undefined ? q[2] : q.z; } }
      s.start(t); this._voice = { s, g }; this._duckTo = 0.6; this._duckUntil = Math.max(this._duckUntil, t + b.duration - 0.25);
      s.onended = () => { if (this._voice && this._voice.s === s) this._voice = null; try { g.disconnect(); } catch (_) {} };
      return true;
    }).catch(e => { this._once('say', e); return false; });
    h.stop = () => { h.dead = true; this.hush(0.15); };
    return h;
  }
  hush(f = 0.15) { this._sayGen = (this._sayGen || 0) + 1; this._cut(f); }
  _cut(f) { const v = this._voice; if (!v) return; this._voice = null; const t = this.ctx.currentTime; try { v.g.gain.setTargetAtTime(0, t, f / 3); v.s.stop(t + f + 0.05); } catch (_) {} if (this._duckUntil > t + 0.1) this._duckUntil = t + 0.1; }
  voiceMoveTo(q) { const p = this.voicePan; if (p && p.positionX && q) { p.positionX.value = q.x; p.positionY.value = q.y; p.positionZ.value = q.z; } }
  voiceLevel() { return this._voiceLvl; }

  // ---------------------------------------------------------------- mix
  volumes(v = {}) {
    Object.assign(this.vol, v); const c = this.ctx; if (!c) return; const t = c.currentTime, s = (n, x) => n.gain.setTargetAtTime(x, t, 0.03);
    s(this.master, this.vol.master); s(this.musicBus, this.vol.music * TRIM.music); s(this.sfxBus, this.vol.sfx * TRIM.sfx); s(this.uiBus, this.vol.sfx * 0.8); s(this.voiceBus, this.vol.voice * TRIM.voice);
  }
  duck(amount = 0.5, seconds = 0.6) { if (!this.ctx) return; const t = this.ctx.currentTime; if (t < this._duckUntil && this._duckTo < 1 - amount) return; this._duckTo = 1 - clamp(amount); this._duckUntil = Math.max(this._duckUntil, t + seconds); }
  slowmo(scale = 1) {
    this._time = scale; const c = this.ctx; if (!c) return; const t = c.currentTime;
    for (const h of this._active) if (!h.ui) try { h.s.playbackRate.setTargetAtTime(h.rate * scale, t, 0.03); } catch (_) {}
    this.musicLP.frequency.setTargetAtTime(scale < 0.8 ? 500 + scale * 1800 : 20000, t, scale < 0.8 ? 0.04 : 0.18);
  }
  paused(on) {
    const c = this.ctx; if (!c || !!on === !!this._isPaused) return; this._isPaused = !!on; const at = c.currentTime + (on ? 0.07 : 0);
    for (const h of this._active) if (!h.ui) try { h.s.playbackRate.cancelScheduledValues(0); h.s.playbackRate.setValueAtTime(on ? 0 : h.rate * this._time, at); } catch (_) {}
    if (this._voice) try { this._voice.s.playbackRate.setValueAtTime(on ? 0 : 1, at); } catch (_) {}
    if (!on) this._duckUntil += c.currentTime - (this._pausedAt || c.currentTime); else this._pausedAt = c.currentTime;
    this._pauseK = on ? 0.6 : 1; this.world.gain.setTargetAtTime(on ? 0 : 1, c.currentTime, 0.05); this.musicLP.frequency.setTargetAtTime(on ? 1000 : 20000, c.currentTime, 0.08); this.musicDuck.gain.setTargetAtTime(this._pauseK, c.currentTime, 0.1); }
  // the world goes dull for a moment: a heavy blow, a bell too close to the ear
  muffle(amount = 0.6, secs = 0.7) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, f = 20000 * Math.pow(0.03, clamp(amount));
    for (const n of [this.sfxLP, this.musicLP]) { n.frequency.cancelScheduledValues(t); n.frequency.setTargetAtTime(f, t, 0.012); n.frequency.setTargetAtTime(20000, t + secs * 0.35, secs * 0.4); }
  }
  // 0..1, every frame: near death the heart is louder than the orchestra
  health(k) {
    const c = this.ctx; if (!c) return; const low = k > 0 && k < 0.34 ? 1 - k / 0.34 : 0; const t = c.currentTime; this._low = low;
    if (low > 0 && t > (this._beatT || 0)) { this._beatT = t + 1.02 - low * 0.42; this.play('heartbeat', { vol: 0.5 + low * 0.9 }); }
  }
  wind(x) { this._windAmt = clamp(x); }
  stopAll(f = 0.1) { for (const h of [...this._active]) if (!h.ui) h.stop(f); if (this.ctx) this.hush(f); }
}

export const audio = new AudioEngine();
if (typeof window !== 'undefined') window.__audio = audio;
