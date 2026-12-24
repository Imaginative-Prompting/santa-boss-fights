// @module key=music order=55
// The orchestra watches the fight. Four sample-locked stems (base, pulse, choir, high) are faded by what the two of
// you are doing, and everything the player does well or badly is answered by a note that is in tune with the chord
// that is sounding at that moment:
//   clean hits climb the chord · deflects ring out the Saint's own theme on bells, note by note · a perfect dodge
//   stops the orchestra's breath · a stagger silences it · low health locks a heartbeat to the beat · dying winds it down.
const DIR = new URL('../../assets/music/', import.meta.url);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const db = d => Math.pow(10, d / 20);
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// 'The Longest Night', the theme of the boss. Consecutive deflects play it.
export const MOTIF = [62, 69, 70, 67, 69, 65, 64, 61, 62];

const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const SHAPE = { maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], dim7: [0, 3, 6, 9], dom: [0, 4, 7, 10], sus: [0, 5, 7], five: [0, 7] };
function parseChord(c, meta) {
  let beat, root, q;
  if (typeof c[1] === 'string') {                        // [beat, 'Bbm7']
    const m = /^([A-G][b#]?)(.*)$/.exec(c[1]);
    if (!m) return null;
    const r = m[2].split('/')[0];
    beat = c[0]; root = PC[m[1]];
    q = /^dim7|^o7/.test(r) ? 'dim7' : /^dim|^o|^°/.test(r) ? 'dim' : /^m(?!aj)|^-/.test(r) ? 'min' : /^sus/.test(r) ? 'sus' : /^5/.test(r) ? 'five' : /^7/.test(r) ? 'dom' : 'maj';
    return { beat, root, q, pcs: SHAPE[q].map(x => (x + root) % 12) };
  }
  beat = c[0] * meta.beatsPerBar + (c[1] || 0);          // [bar, beat, rootMidi, [midis], 'min']
  root = ((c[2] % 12) + 12) % 12; q = SHAPE[c[4]] ? c[4] : 'min';
  const pcs = Array.isArray(c[3]) && c[3].length ? [...new Set(c[3].map(m => ((m % 12) + 12) % 12))] : SHAPE[q].map(x => (x + root) % 12);
  return { beat, root, q, pcs };
}
const ALT = { trans_short: 'trans', epilogue: '', victory_loop: '' };     // what to play when a piece is not there
const D_MINOR = { beat: 0, root: 2, q: 'min', pcs: [2, 5, 9] };

export default function create(G) {
  let ctx = null, master, veil, veil2, duckG, lp, stingG, wet;
  const sections = new Map();
  let cur = null, want = null, begun = false, killed = false, held = null;
  const overs = new Map();                               // pieces that lie on top of the running one: name -> piece
  let kit = null, kitBuf = null;                         // baked stingers: one sprite + index
  const live = new Set();                                // running one-shots
  const S = { heat: 0, busy: 0, engaged: false, flee: 0, hush: 0, blaze: 0, knock: 0, breath: 0, danger: 0, push: null,
    hits: 0, hitT: -9, chain: 0, chainT: -9, box: 0, busyT: 0, fightT: 0, riser: null, naughty: 0, calm: 0, ease: 0, staged: false, answerT: -9, staggerHit: null, wordT: -99, boxT: -99, bow: 0, bowed: false };
  const target = {};                                     // last scheduled value of every gain
  const api = { MOTIF, level: 0, beatPulse: 0, barPulse: 0 };

  // ---------------------------------------------------------------- graph
  const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  function boot() {
    if (ctx) return true;
    const A = G.audio, c = A && (A.ctx || A.context || A.audio?.ctx);
    if (!c) return false;
    ctx = c;
    const b = A.buses?.music || A.audio?.buses?.music || (typeof A.bus === 'function' ? A.bus('music') : A.bus?.music) || c.destination;
    const sb = A.buses?.sting || b;
    master = gain(1); veil = ctx.createBiquadFilter(); veil.type = 'lowpass'; veil.frequency.value = 20000; veil.Q.value = 0.3;
    duckG = gain(1); lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = 0.5;
    stingG = gain(0.9);
    veil2 = ctx.createBiquadFilter(); veil2.type = 'lowpass'; veil2.frequency.value = 20000; veil2.Q.value = 0.3;
    lp.connect(duckG); duckG.connect(master); master.connect(veil); veil.connect(b); stingG.connect(veil2); veil2.connect(sb);
    // a small tail for notes that are made live
    wet = gain(0.35);
    const d1 = ctx.createDelay(1), d2 = ctx.createDelay(1), f1 = gain(0.42), f2 = gain(0.38), soft = ctx.createBiquadFilter();
    d1.delayTime.value = 0.119; d2.delayTime.value = 0.198; soft.type = 'lowpass'; soft.frequency.value = 3200;
    wet.connect(soft); soft.connect(d1); soft.connect(d2); d1.connect(f1); f1.connect(d2); d2.connect(f2); f2.connect(d1);
    d1.connect(stingG); d2.connect(stingG);
    return true;
  }
  // smooth, cheap automation: only touches the parameter when the goal really moved
  function glide(key, param, v, tau) {
    const last = target[key];
    if (last !== undefined && Math.abs(last - v) < 0.004 * Math.max(1, Math.abs(v))) return;
    target[key] = v;
    param.setTargetAtTime(v, ctx.currentTime, Math.max(0.005, tau));
  }

  // ---------------------------------------------------------------- loading
  function prep(m, name) {
    m.bpm = m.bpm || 126; m.beatsPerBar = m.beatsPerBar || 4; m.spb = 60 / m.bpm;
    m.loops = m.loop !== false && m.loop !== 0 && !m.oneShot;
    m.len = m.loopSec || m.loopSeconds || (typeof m.loop === 'number' ? m.loop : 0) || m.seconds || m.length || (m.bars || 0) * m.beatsPerBar * m.spb;
    m.pad = m.pad ?? m.loopStart ?? 0;
    m.beats = m.len / m.spb;
    m.file = m.loops ? m.len + 2 * m.pad : m.len + (m.tail || 0);
    m.ch = (m.chords || []).map(c => parseChord(c, m)).filter(Boolean).sort((a, b) => a.beat - b.beat);
    if (!m.stems) m.stems = {};
    if (Array.isArray(m.stems)) m.stems = Object.fromEntries(m.stems.map(s => (typeof s === 'string' ? [s, `${name}_${s}.mp3`] : [s.name, s.file])));
    return m;
  }
  // AudioBuffers may be decoded by an offline context, which needs no click: music is ready the moment sound is allowed.
  // Memory: low strings hold nothing above 10 kHz and voices and brass nothing above 15, so those are kept at a lower rate.
  const ELVES = new Set(['p1', 'p2']);                  // pieces the children sing over
  const RATE = { elves: 32000, base: 24000, bed: 24000, lead: 32000, choir: 32000, high: 32000, brass: 32000 };
  const dec = {};
  const decode = (data, rate = 48000) => {
    if (!dec[rate]) {
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; let c = null;
      try { c = O ? new O(2, 1, rate) : null; } catch (e) { /* this browser does not like the rate */ }
      dec[rate] = c || (O ? new O(2, 1, 48000) : ctx);
    }
    return dec[rate].decodeAudioData(data);
  };
  function load(name) {
    let s = sections.get(name);
    if (s) return s.p;
    s = { name, ok: false, buf: {}, meta: null }; sections.set(name, s);
    s.p = (async () => {
      try {
        const r = await fetch(new URL(name + '.json', DIR));
        if (!r.ok) throw new Error(r.status);
        s.meta = prep(await r.json(), name);
        if (s.meta.meta?.elves || ELVES.has(name)) s.meta.stems.elves = name + '_elves_full.mp3';
        await Promise.all(Object.entries(s.meta.stems).map(async ([k, f]) => {
          try {
            const file = typeof f === 'string' ? f : f.file;
            const a = await fetch(new URL(file.replace(/^.*assets\/music\//, ''), DIR));
            if (a.ok) s.buf[k] = await decode(await a.arrayBuffer(), RATE[k] || 48000);
          } catch (e) { /* a missing stem is just a quieter orchestra */ }
        }));
        s.ok = Object.keys(s.buf).length > 0;
        if (s.ok && want && want.name === name) start(name, want.o);
      } catch (e) { s.missing = true; if (want && want.name === name) { want = null; if (ALT[name]) api.set(ALT[name]); } }
      return s;
    })();
    return s.p;
  }
  // Decoded music is big, so a piece is fetched when the evening gets near it and the title is let go once the fight is on.
  const SCENES = ['trap', 'bell', 'morning', 'reading', 'hunt', 'twelve'];
  function stage(n) {
    if (n === 1) load('p1').then(() => load('cup')).then(() => Promise.all(['p2', 'trans', 'trans_dark', 'trans_rise', 'trans_short', 'roar'].map(load))).then(() => Promise.all(SCENES.map(load)));
    if (n === 2) load('p2').then(() => Promise.all(SCENES.map(load))).then(() => Promise.all(['epilogue', 'epilogue_rise', 'victory'].map(load))).then(() => load('victory_loop'));
  }
  const drop = names => setTimeout(() => { for (const k of names) if (sections.get(k)?.ok && cur?.name !== k && want?.name !== k && !overs.has(k)) sections.delete(k); }, 8000);
  async function loadKit() {
    if (kit) return;
    try {
      const r = await fetch(new URL('stingers.json', DIR));
      if (!r.ok) return;
      const k = await r.json();
      kitBuf = await decode(await (await fetch(new URL(k.file, DIR))).arrayBuffer());
      k.shift = codecShift(kitBuf, k.fileSeconds, k.sampleRate);
      kit = k;
    } catch (e) { kit = null; }
  }
  // Some browsers keep the silent samples an mp3 encoder puts in front, some cut them. The length tells which.
  function codecShift(buf, seconds, sr = 48000) { return seconds && buf.duration - seconds > 0.012 ? 1105 / sr : 0; }

  // ---------------------------------------------------------------- sections
  // o: at (context time) · sec / from (offset in seconds / beats) · fade (in) · xfade (out of the old one) · ring (let the old one
  // ring out by itself) · over (lay it on top, the running piece stays the clock) · gains {stem: first level}
  function start(name, o = {}) {
    if (!boot()) { if (!o.over) want = { name, o }; return null; }
    const s = sections.get(name);
    if (!s || !s.ok) {
      if (s?.missing) { if (ALT[name]) return start(ALT[name], o); return null; }
      if (!o.over) { want = { name, o }; if (cur && cur.name !== name) stop(cur, { fade: o.xfade ?? 0.6 }); }
      load(name);
      return null;
    }
    if (!o.over) want = null;
    const m = s.meta, t = Math.max(ctx.currentTime + 0.02, o.at || 0), from = o.sec ?? (o.from || 0) * m.spb;
    const p = { name, m, t0: t - from, v: {}, g: gain(1), end: m.loops ? Infinity : t + m.file - from };
    p.g.connect(lp);
    if (o.fade) { p.g.gain.setValueAtTime(0.0001, t); p.g.gain.exponentialRampToValueAtTime(1, t + o.fade); }
    else if (m.loops || from) { p.g.gain.setValueAtTime(0, t); p.g.gain.linearRampToValueAtTime(1, t + 0.005); }       // no click when we enter in the middle of a sound
    for (const k in s.buf) {
      const b = s.buf[k], shift = codecShift(b, m.file, m.sampleRate), src = ctx.createBufferSource(), g = gain(0);
      src.buffer = b;
      if (m.loops) { src.loop = true; src.loopStart = m.pad + shift; src.loopEnd = m.pad + shift + m.len; }
      src.connect(g); g.connect(p.g);
      const v0 = k === 'elves' ? 0 : o.gains?.[k] ?? (o.gains?.['*'] ?? (k === 'full' || k === 'base' || k === 'bed' ? 1 : 0));
      g.gain.value = v0; target[name + k] = v0;
      src.start(t, Math.min(m.pad + shift + from, b.duration - 0.01));
      p.v[k] = { src, g };
    }
    if (o.over) { if (overs.has(name)) stop(overs.get(name), { at: t, fade: 0.1 }); overs.set(name, p); return p; }
    if (cur) { if (o.ring && !cur.m.loops) cur.dead = true; else stop(cur, { at: t, fade: o.xfade ?? 0.08 }); }
    cur = p; api.section = name;
    if (name === 'intro' || name === 'p1') stage(1);
    if (name === 'p1') drop(['title', 'intro', ...(healed() ? [] : ['victory_loop'])]);
    if (name === 'p2') { stage(2); drop(['title', 'intro', 'cup', 'trans', 'trans_dark', 'trans_rise']); }
    return p;
  }
  function stop(p, { at = 0, fade = 0.08, tape = 0 } = {}) {
    if (!p || p.dead) return;
    p.dead = true;
    const t = Math.max(ctx.currentTime, at), g = p.g.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t);
    if (tape) {                                          // the machine runs down
      for (const k in p.v) { const r = p.v[k].src.playbackRate; r.setValueAtTime(1, t); r.exponentialRampToValueAtTime(0.22, t + tape); }
      g.linearRampToValueAtTime(0.75, t + tape * 0.6); g.linearRampToValueAtTime(0, t + tape);
    } else g.linearRampToValueAtTime(0, t + fade);
    const end = t + Math.max(fade, tape) + 0.05;
    for (const k in p.v) { try { p.v[k].src.stop(end); } catch (e) { /* already stopped */ } }
    if (cur === p) { cur = null; api.section = null; } if (overs.get(p.name) === p) overs.delete(p.name);
  }

  // ---------------------------------------------------------------- clock
  function now(t = ctx ? ctx.currentTime : 0) {
    if (!cur) return { t, beat: 0, bar: 0, beatInBar: 0, chord: D_MINOR, section: null };
    const m = cur.m;
    let b = (t - cur.t0) / m.spb;
    if (b < 0) b = 0;
    const abs = b;
    if (m.loops && m.beats) b %= m.beats;
    let ch = m.ch[0] || D_MINOR;
    for (let i = 0; i < m.ch.length && m.ch[i].beat <= b + 0.02; i++) ch = m.ch[i];
    return { t, beat: b, abs, bar: Math.floor(b / m.beatsPerBar), beatInBar: b % m.beatsPerBar, chord: ch, section: cur.name, sec: Math.max(0, t - cur.t0), barSec: m.beatsPerBar * m.spb };
  }
  // the next moment on a grid of `div` beats, never closer than `lead` seconds
  function nextBeat(div = 1, lead = 0.02) {
    if (!ctx) return 0;
    if (!cur) return ctx.currentTime + lead;
    const g = cur.m.spb * div, x = ctx.currentTime + lead - cur.t0;
    return cur.t0 + Math.ceil(x / g) * g;
  }
  const nextBar = lead => nextBeat(cur ? cur.m.beatsPerBar : 1, lead);
  // chord tones from midi `lo` upwards
  function tones(lo, n, chord = now().chord) {
    const out = [];
    for (let m = lo; out.length < n && m < 110; m++) if (chord.pcs.includes(m % 12)) out.push(m);
    return out;
  }

  // ---------------------------------------------------------------- one-shots
  function shot(name, { midi, t = 0, gain: v = 1, pan = 0, send = 0, rate = 1, from = 0, dur = 0, fadeIn = 0 } = {}) {
    if (!ctx || !kit || !kit.items[name]) return null;
    let it = kit.items[name];
    if (Array.isArray(it)) {
      it = midi === undefined ? it[(Math.random() * it.length) | 0] : it.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    }
    if (live.size > 40) return null;
    const src = ctx.createBufferSource(), g = gain(v), at = Math.max(ctx.currentTime, t);
    src.buffer = kitBuf;
    src.playbackRate.value = rate * (midi !== undefined && it.midi ? Math.pow(2, (midi - it.midi) / 12) : 1);
    src.connect(g);
    let tail = g;
    if (pan && ctx.createStereoPanner) { tail = ctx.createStereoPanner(); tail.pan.value = pan; g.connect(tail); }
    tail.connect(stingG);
    if (send) { const w = gain(send); tail.connect(w); w.connect(wet); }
    if (fadeIn) { g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(v, at + fadeIn); }
    const len = (dur || it.dur) - from;
    if (len <= 0) return null;
    src.start(at, it.off + kit.shift + from, len);
    const h = { src, g, stop(f = 0.12) { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, f / 3); try { src.stop(n + f * 2); } catch (e) { /* done */ } } };
    live.add(h); src.onended = () => { live.delete(h); g.disconnect(); };
    return h;
  }
  // a struck bell made of sines: used for single notes until (or unless) the baked ones are there
  const PART = [[0.5, 0.30, 1.0], [1, 0.55, 0.8], [1.19, 0.22, 0.45], [2, 0.34, 0.4], [2.74, 0.12, 0.2], [4.07, 0.07, 0.1]];
  function chime(midi, { t = 0, gain: v = 0.2, dur = 2.4, pan = 0, bright = 1 } = {}) {
    if (!ctx || live.size > 40) return;
    const at = Math.max(ctx.currentTime, t), f = hz(midi), g = gain(1), h = {};
    let out = g;
    if (pan && ctx.createStereoPanner) { out = ctx.createStereoPanner(); out.pan.value = pan; g.connect(out); }
    out.connect(stingG); out.connect(wet);
    live.add(h);
    let last = null;
    for (const [r, a, d] of PART) {
      if (f * r > 12000) continue;
      const o = ctx.createOscillator(), e = gain(0);
      o.frequency.value = f * r;
      e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(v * a * (r > 1.5 ? bright : 1), at + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, at + dur * d);
      o.connect(e); e.connect(g); o.start(at); o.stop(at + dur * d + 0.02); if (!last) last = o;
    }
    last.onended = () => { live.delete(h); g.disconnect(); };
  }
  const bell = (midi, o = {}) => shot('bell', { midi, send: 0.2, ...o }) || chime(midi, o);
  const pluck = (midi, o = {}) => shot('pluck', { midi, send: 0.25, ...o }) || chime(midi, { dur: 0.9, bright: 0.4, ...o, gain: (o.gain ?? 1) * 0.2 });
  const box = (midi, o = {}) => shot('box', { midi, send: 0.3, ...o }) || chime(midi, { dur: 1.1, bright: 1.3, ...o, gain: (o.gain ?? 1) * 0.16 });
  const rootOf = c => { const m = 50 + ((c.root + 10) % 12); return m > 56 ? m - 12 : m; };      // the chord's root, near D
  // a full-orchestra hit on whatever chord is sounding
  function tutti(o = {}) {
    const c = o.chord || now().chord;
    return shot(c.q === 'maj' || c.q === 'dom' ? 'tuttiMaj' : 'tuttiMin', { midi: rootOf(c), ...o });
  }
  // the choir says a word on the chord that will be sounding then
  const word = (w, t, v = 1) => shot(w, { midi: rootOf(now(t).chord), t, gain: v });
  const warmth = (o = {}) => shot('warm', { midi: rootOf(now(o.t || undefined).chord), ...o });      // open fifths and a ninth: fits minor and major
  const STING = {
    tutti, bell: o => bell(62, o), crit: o => shot('crit', o), sour: o => shot('sour', o), warm: warmth,
    gasp: o => shot('gasp', o), heart: o => shot('heart', o), final: o => shot('final', o), start: o => shot('start', o), riser: o => shot('riser', o),
  };

  // ---------------------------------------------------------------- what the fight does to the music
  const battle = () => cur && !cur.dead && (cur.name === 'p1' || cur.name === 'p2');
  const inFight = () => G.state === 'fight' && battle();
  const warm = x => { S.heat = clamp(S.heat + x); };
  function dropRiser(f = 0.15) { if (S.riser) { S.riser.stop(f); S.riser = null; } }
  // The engine already makes the music step back on hits. This is only for the few moments that are mine alone.
  function duck(d, hold = 0.25, rel = 0.4) {
    if (!ctx) return;
    const g = duckG.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(db(-d), t, 0.012); g.setTargetAtTime(1, t + hold, rel);
  }
  // a few notes of his theme on the music box, on the beat
  function motif(from, n, { up = 24, good = false, sick = 0, gain: v = 0.5, step = 0.5, pan = 0.4, t = nextBeat(0.5, 0.04) } = {}) {
    const spb = cur ? cur.m.spb : 0.4;
    for (let i = 0; i < n; i++) {
      let m = MOTIF[(from + i) % 9] + up;
      if (good && m % 12 === 5) m++;                     // F becomes F sharp: the major version
      box(m + (Math.random() - 0.5) * 2 * sick, { t: t + i * spb * step * (1 + sick * 0.25 * i), gain: v * (1 - i * 0.07), pan });
    }
  }

  // Comes from the event and from the state, whichever is first: the orchestra runs down under the last blow.
  function die() {
    if (!boot() || cur?.name === 'death' || want?.name === 'death') return;
    dropRiser(); want = null;
    const old = cur; cur = null; if (old) stop(old, { tape: 0.9 });
    start('death', {});
  }
  const answered = () => { S.answerT = G.rtime || 0; S.staggerHit?.stop?.(0.06); S.staggerHit = null; dropRiser(0.05); };

  const on = {
    begin() {
      begun = true; if (G.state === 'title') api.set('title');
      loadKit().then(() => Promise.all(['intro', 'p1', 'death'].map(load)));
    },

    // -------- the two of you
    'boss:move'(e) {
      S.engaged = true; S.busyT = 0.5; S.hush = 0;
      if (S.bow > 0) { S.bow = 0; S.ease = 1; }
      dropRiser();
      const w = (e?.windup || 0) / (G.speed || 1);
      if (w >= 0.95 && inFight()) {                      // big moves: the swell peaks exactly when the blow lands
        const peak = kit?.items.riser?.peak ?? 2.5, lead = Math.min(w, peak);
        S.riser = shot('riser', { from: peak - lead, fadeIn: Math.min(0.35, lead * 0.4), gain: 0.42 });
      }
    },
    'boss:active'() { warm(0.04); S.busyT = 0.6; S.riser = null; },
    'boss:recover'() { S.riser = null; },
    'player:attack'() { S.engaged = true; },
    'player:deflect'(e) {
      if (!boot()) return;
      const t = G.time || 0;
      if (t - S.chainT > 7) S.chain = 0;
      const i = e?.chain ? e.chain - 1 : S.chain; S.chain = i + 1; S.chainT = t; warm(0.16);          // same count as the blade's own ring
      // the bells under your parries are the Saint's own theme: keep deflecting and you play it against him, note by note
      bell(MOTIF[i % 9] - 12, { gain: 0.3 + Math.min(0.4, i * 0.06) });
      if (i >= 2) pluck(MOTIF[i % 9] + 12, { gain: 0.28, pan: 0.2 });
      if (i % 9 === 8) { duck(5, 0.4, 0.4); tutti({ gain: 0.95 }); S.blaze = 8; G.bus.emit('music:motif', {}); }        // his whole theme, played on his own staff
    },
    // a present goes back and forth between you: he answers your note an octave lower, and the last stroke is for the orchestra
    'gift:rally'() { if (inFight()) { warm(0.25); S.blaze = Math.max(S.blaze, 2.5); bell(MOTIF[Math.max(0, S.chain - 1) % 9] - 24, { gain: 0.6, pan: -0.2 }); } },
    'gift:returned'(e) { if (inFight() && e?.rally >= 2) { S.blaze = 5; tutti({ gain: Math.min(1, 0.6 + 0.12 * e.rally) }); } },
    'player:perfect'() {
      if (!boot()) return;
      warm(0.2); S.breath = 0.42;
      const g = tones(69, 7), t = ctx.currentTime + 0.02;
      for (let i = 0; i < g.length; i++) pluck(g[i], { t: t + i * 0.036, gain: 0.92 - i * 0.05, pan: -0.5 + i / 6 });
      bell(g[2] - 12, { t: Math.max(t + 0.26, nextBeat(0.5, 0.2)), gain: 0.7 });
    },
    'boss:hurt'(e) {
      if (!boot()) return;
      if (!S.staged && G.boss?.maxHp && G.boss.hp < G.boss.maxHp * 0.62) { S.staged = true; stage(1); stage(2); }
      const t = G.time || 0;
      if (t - S.hitT > 3.2) S.hits = 0;
      S.hitT = t; S.engaged = true; warm(e?.heavy ? 0.16 : 0.09);
      if (S.bow > 0) { S.bow = 0; if (S.bowed) { S.bowed = false; S.blaze = 6; api.level = 1; tutti({ gain: 0.85 }); } }      // the first blow was yours: everybody comes in on it
      if (e?.crit) { S.hush = 0; S.blaze = 7; shot('crit', { gain: 0.9 }); tutti({ gain: 0.7, t: ctx.currentTime + 0.04 }); return; }
      const line = tones(57, 9), i = Math.min(S.hits, line.length - 1);          // a clean streak climbs the chord
      S.hits++;
      pluck(line[i], { gain: e?.heavy ? 0.7 : 0.5, pan: i % 2 ? 0.15 : -0.15 });
      if (e?.heavy) pluck(line[0] - 12, { gain: 0.7 });
      if (S.hits % 5 === 0) for (const [k, m] of tones(74, 3).entries()) box(m, { t: ctx.currentTime + 0.06 + k * 0.05, gain: 0.5 });
    },
    'boss:stagger'() {
      if (!boot()) return;
      dropRiser(0.05); S.hush = 3.2; S.blaze = 0;
      if ((G.rtime || 0) - S.answerT < 0.8) return;       // the arena has just answered with a piece of its own
      S.staggerHit = tutti({ gain: 0.95 }); shot('gasp', { t: ctx.currentTime + 0.35, gain: 0.7 });
    },
    'player:hurt'(e) {
      if (!boot()) return;
      const k = clamp((e?.dmg || 20) / 45, 0.35, 1);
      S.bow = 0; S.knock = Math.max(S.knock, k); S.chain = 0; S.hits = 0; warm(0.12);
      shot('sour', { gain: 0.6 + 0.5 * k });
    },
    'player:heal'() { if (boot()) warmth({ gain: 0.6 }); },

    // -------- his list
    'list:entry'(e) {
      if (!boot() || !begun || e?.quiet || G.state !== 'fight') return;
      const good = !!e?.good, rt = G.rtime || 0, t = nextBeat(1, 0.05), sing = (e?.isNew !== false && rt - S.wordT > 5) || rt - S.wordT > 25;
      if (!good) S.naughty++;
      // the choir speaks the verdict on something new, then his music box plays on: the more you are on the list, the more out of tune
      if (sing) { S.wordT = rt; word(good ? 'bonus' : 'malus', t, 0.9); } else if (rt - S.boxT < 7) return;
      S.boxT = rt;
      motif((S.box++ * 4) % 8, 4, { good, t: t + (sing && cur ? cur.m.spb : 0) * 2, sick: good ? 0 : Math.min(0.5, 0.05 + S.naughty * 0.03), gain: 1.15 });
    },
    'list:strike'() { if (inFight()) word('liber', nextBeat(1, 0.05), 0.95); },                                                    // crossed out: free
    'list:counter'() { if (inFight()) { bell(50, { t: nextBeat(0.5, 0.02), gain: 0.55, pan: -0.3 }); warm(0.1); } },   // he answers a habit: a toll
    'reading:line'() { if (cur?.name === 'reading') { bell(50, { gain: 0.6 }); shot('tuttiMin', { midi: 50, gain: 0.35 }); } },          // each habit he reads: a blow
    'reading:burn'() { if (cur?.name === 'reading') for (const k in cur.v) glide(cur.name + k, cur.v[k].g.gain, 0.22, 0.25); },             // he breaks down: almost nothing
    'elves:brave'(e) {                                    // his own workers begin to stand with you
      if (!inFight()) return;
      const n = clamp(e?.level || 1, 1, 3), t = nextBeat(1, 0.05);
      warmth({ t, gain: 0.35 + 0.15 * n });
      tones(74, 2 + n).forEach((m, i) => box(m, { t: t + 0.2 + i * 0.2, gain: 0.4, pan: 0.5 - i * 0.25 }));
    },
    'boss:write'() { if (inFight()) motif(0, 9, { gain: 0.95, step: 0.5, pan: 0.2 }); },

    // -------- the arena takes your side: those pieces belong to conductor.js, my own hit on the stagger makes room for them
    'column:trap'() { answered(); },
    'bell:morning'() { answered(); },

    // -------- the salute: while two necks are bent only the low strings play, and his tune, for once, is a greeting
    'bow:knight'() { if (inFight()) { S.bow = 14; S.bowed = false; } },
    'bow:returned'() { if (S.bow > 0) { S.bowed = true; warmth({ t: nextBeat(1, 0.05), gain: 0.5 }); motif(0, 5, { step: 1, up: 12, gain: 0.8, t: nextBeat(3, 0.1) }); } },
    'bow:refused'() { S.bow = 0; },
    'bow:broken'() { S.bow = 0; S.blaze = 8; if (!ctx) return; shot('crit', { gain: 0.8 }); if (S.bowed) { S.bowed = false; tutti({ gain: 0.85 }); } },

    // -------- the cup in the snow (the piece itself: conductor.js)
    'offering:betrayed'() { S.blaze = 9; if (ctx) { const t = ctx.currentTime + 0.5; shot('crit', { t, gain: 0.9 }); tutti({ t: t + 0.03, gain: 0.9, chord: D_MINOR }); } },
    'offering:mercy'() { S.breath = 0.9; if (ctx) shot('gasp', { gain: 0.8 }); },

    // -------- the scenes (src/cine) and their cues
    'cine:intro'(e) {
      if (e.beat === 'end') return;
      const t = e.t || 0;
      if (!cur || cur.name !== 'intro') { if (want?.name !== 'intro') start('intro', { sec: t, xfade: 1.2 }); }
      else if (Math.abs(ctx.currentTime - cur.t0 - t) > 0.4) start('intro', { sec: t, xfade: 0.1 });         // he was held up: catch up
    },
    'p2:start'(e) { dropRiser(0.05); S.hush = S.blaze = 0; start(e.full ? 'trans' : 'trans_short', { xfade: 0.06 }); },
    // the full scene waits for his voice, so its music hangs on the events: a low D while he speaks · nothing while he bites · the
    // lights go out · everything rushes upwards · he roars
    'p2:eat'(e) { if (e.full && !e.skipped && cur?.name === 'trans') stop(cur, { fade: 0.04 }); },
    'p2:dark'(e) { if (e.full && !e.skipped) start('trans_dark', { xfade: 0.04 }); },
    'p2:ignite'(e) {
      if (!e.full || e.skipped || !boot()) return;
      start('trans_rise', { over: true });                // on top of the dark, which stops with it one second later: then 0.3 s of nothing
      if (cur?.name === 'trans_dark') stop(cur, { at: ctx.currentTime + 1, fade: 0.06 });
    },
    'p2:roar'() { api.set('p2'); start('roar', { over: true }); },
    'boss:death'() {
      if (!boot()) return;
      killed = true; dropRiser(0.05); S.hush = S.blaze = 0;
      shot('final', { gain: 0.8 });
      if (sections.get('epilogue')?.ok) start('epilogue', { xfade: 0.05 }); else { want = null; if (cur) stop(cur, { fade: 0.05 }); }
    },
    // his last words take as long as they take, so the great rise hangs on the moment he lets go and lands on the first light
    'kill:letgo'() { if (cur?.name === 'epilogue' && sections.get('epilogue_rise')?.ok) start('epilogue_rise', { xfade: 0.25 }); },
    'kill:dawn'(e) { api.set('victory', undefined, e?.skipped ? { xfade: 0.15 } : { ring: true }); },
    'player:death'() { if (G.state === 'dead' || G.state === 'fight') die(); },      // whoever falls while his scene has begun hears that scene first
    reset() {
      Object.assign(S, { heat: 0, busy: 0, busyT: 0, engaged: false, flee: 0, hush: 0, blaze: 0, knock: 0, breath: 0, danger: 0, hits: 0, chain: 0, hitT: -9, chainT: -9, fightT: 0, naughty: 0, box: 0, calm: 0, ease: 0, staged: false, bow: 0, bowed: false });
      dropRiser(); killed = false; held = null; for (const p of [...overs.values()]) stop(p, { fade: 0.2 });
      for (const h of [...live]) h.stop?.(0.2);
    },
  };
  for (const k in on) G.bus?.on?.(k, on[k]);

  // Game states decide the piece when no scene has done it already.
  function route(now_, prev) {
    if (now_ === 'title') { if (begun) api.set('title'); }
    else if (now_ === 'fight') {
      const p = (G.boss?.phase || 1) >= 2 ? 'p2' : 'p1';
      if (prev === 'transition' && cur && !cur.dead && (cur.name === p || cur.name === 'p2')) return;
      if (prev === 'intro' && p === 'p1') {
        const at = cur?.name === 'intro' && ctx ? ctx.currentTime - cur.t0 : 99, skipped = at < 24;
        api.set('p1', undefined, { ring: !skipped, xfade: 0.15 });
        if (skipped) start('intro', { sec: 23.72, over: true });                    // skipped: straight to the blow of his staff
      } else { api.set(p); if (p === 'p1') shot('start', { gain: 0.75 }); }
    } else if (now_ === 'dead') die();
  }

  // ---------------------------------------------------------------- every frame
  function mix(dt) {
    const pl = G.player, bo = G.boss, p2 = cur.name === 'p2', fight = G.state === 'fight';
    const dist = pl?.pos && bo?.pos ? Math.hypot(pl.pos.x - bo.pos.x, pl.pos.z - bo.pos.z) : 6;
    S.heat *= Math.exp(-dt / 5.5);
    S.busyT = Math.max(0, (S.busyT || 0) - dt);
    S.busy += ((bo?.move || S.busyT > 0 ? 1 : 0) - S.busy) * Math.min(1, dt * 2.5);
    S.flee = dist > 13 && fight ? Math.min(4, S.flee + dt) : Math.max(0, S.flee - dt * 5);
    S.hush = Math.max(0, S.hush - dt); S.blaze = Math.max(0, S.blaze - dt);
    if (fight) S.fightT += dt;
    if (S.fightT > 5) S.engaged = true;
    const hpB = bo?.maxHp ? clamp(bo.hp / bo.maxHp) : 1, hpP = pl?.maxHp ? clamp(pl.hp / pl.maxHp) : 1;
    const done = p2 ? 1 - clamp(hpB / 0.5) : 1 - clamp((hpB - 0.5) / 0.5);         // how far this phase is
    let I = 0.16 + 0.34 * S.heat + 0.16 * S.busy * (1 - smooth(9, 16, dist)) + 0.36 * done + (p2 ? 0.1 : 0);
    if (S.blaze > 0) I = 1;
    if (S.push !== null) I = Math.max(I, S.push);
    I = clamp(I);
    api.level += (I - api.level) * Math.min(1, dt * (I > api.level ? 3 : 0.45));    // quick to rise, slow to forget
    const L = api.level, away = smooth(1.5, 3.5, S.flee), low = fight ? 1 - smooth(0.18, 0.36, hpP) : 0;
    S.danger = low;
    const g = p2
      ? { base: 1, pulse: 0.85 + 0.15 * L, lead: smooth(0.15, 0.4, L), choir: 0.5 + 0.5 * smooth(0.12, 0.5, L), high: smooth(0.32, 0.6, L) }
      : { base: 1, pulse: S.engaged ? 0.6 + 0.4 * smooth(0.18, 0.5, L) : 0, lead: smooth(0.18, 0.4, L), choir: smooth(0.3, 0.52, L), high: smooth(0.5, 0.74, L) };
    // running away: he watches you go, the tune leaves you, only voices and the low strings stay
    g.pulse *= 1 - 0.6 * away; g.lead *= 1 - 0.85 * away; g.high *= 1 - away;
    g.choir = Math.max(g.choir * (1 - 0.5 * away), 0.8 * low, 0.35 * away);
    if (S.hush > 0) { g.base = 0.7; g.pulse = g.lead = g.choir = g.high = 0; }      // he kneels: everybody holds their breath
    if (S.calm > 0) { S.calm -= dt; g.base = 0.7; g.pulse = g.lead = g.choir = g.high = 0; if (S.calm <= 0) S.ease = 2; }
    if (S.bow > 0) { S.bow -= dt; g.base = 0.8; g.pulse = g.lead = g.choir = g.high = 0; }
    // small voices from the windows sing against him, once you have given them reason to hope
    const hope = G.elves?.courage ?? 0;
    g.elves = !fight || S.hush > 0 || S.calm > 0 || S.bow > 0 ? 0 : S.blaze > 0 && hope > 0.6 ? 1 : smooth(0.34, 0.85, hope) * (1 - 0.5 * away);
    S.ease = Math.max(0, S.ease - dt);
    g.bed = g.base; g.brass = g.high;
    for (const k in cur.v) {
      const goal = g[k] ?? 1, up = goal > (target[cur.name + k] ?? 0);
      glide(cur.name + k, cur.v[k].g.gain, goal, S.hush > 0 ? 0.05 : S.calm > 0 || S.bow > 0 ? 0.2 : up ? (S.ease > 0 || k === 'elves' ? 0.8 : 0.2) : k === 'elves' ? 0.2 : 0.9);
    }
  }
  let lastBeat = -1;
  function update(dt) {
    const r = Math.min(0.1, G.rdt || dt || 0.016);
    if (!ctx) { if (!boot()) return; if (want) start(want.name, want.o); }        // first click: whatever should be playing starts now
    // A cue that belongs to a scene stops with the picture and goes on from the same place; the battle loops just move behind a door.
    if (G.paused && cur && !cur.dead && !cur.m.loops && !held) { held = { name: cur.name, sec: ctx.currentTime - cur.t0 }; const p = cur; stop(p, { fade: 0.12 }); }
    else if (!G.paused && held) { const h = held; held = null; if (!cur && !want) start(h.name, { sec: Math.max(0, h.sec), at: ctx.currentTime + Math.max(0, -h.sec), fade: h.sec > 0.1 ? 0.08 : 0, gains: { '*': 1 } }); }
    if (battle()) mix(G.paused ? 0 : r);
    if (cur && cur.end < ctx.currentTime) { cur.dead = true; cur = null; api.section = null; }
    for (const p of overs.values()) if (p.end < ctx.currentTime) overs.delete(p.name);
    if (G.state === 'won' && !cur && !want && (G.stateTime || 0) > (killed ? 40 : 0.8)) api.set('victory');
    // the breath: getting hurt or a perfect dodge closes the filter for a moment, pausing puts the orchestra behind a door
    S.knock = Math.max(0, S.knock - r * 1.25); S.breath = Math.max(0, S.breath - r);
    const f = clamp(20000 * Math.pow(0.028, clamp(S.knock)) * (S.breath > 0 ? 0.045 : 1) * (S.danger > 0.5 ? 0.6 : 1), 260, 20000);
    glide('lp', lp.frequency, f, f < (target.lp || 20000) ? 0.015 : 0.09);
    const v = G.paused ? 420 : 20000;
    glide('veil', veil.frequency, v, 0.08); glide('veil2', veil2.frequency, v, 0.08);
    glide('master', master.gain, G.paused ? 0.55 : 1, 0.1);
    // for lights, candles, elves and the UI: 1 on the beat, falling to 0
    if (cur) {
      const n = now(), b = Math.floor(n.abs || 0);
      if (b !== lastBeat) { lastBeat = b; api.beatPulse = 1; if (Math.floor(n.beatInBar) === 0) api.barPulse = 1; }
    }
    api.beatPulse *= Math.exp(-r * 7); api.barPulse *= Math.exp(-r * 3.2);
  }

  // ---------------------------------------------------------------- for conductor.js: moving inside and around a piece
  const faders = () => Object.fromEntries(Object.keys(cur?.v || {}).map(k => [k, target[cur.name + k] ?? 1]));
  let away_ = null;                                      // the battle piece that waits while another one plays alone
  const conduct = {
    load,
    // the running loop goes on at another bar, from the next bar line on
    jump(bar, { now: soon = false } = {}) {
      if (!cur || cur.dead || !cur.m.loops) return false;
      return !!start(cur.name, { at: soon ? nextBeat(1, 0.03) : nextBar(0.03), from: bar * cur.m.beatsPerBar, gains: faders(), xfade: 0.15 });
    },
    overlay(name, on_ = true, { gain: v = 1 } = {}) {
      const p = overs.get(name);
      if (!on_) { if (p) stop(p, { fade: 0.8 }); return true; }
      if (p) return true;
      return !!start(name, { over: true, at: ctx ? nextBar(0.03) : 0, gains: { '*': v }, fade: 0.25 });
    },
    replace(name, { xfade = 0.3, at } = {}) {
      if (!boot() || !sections.get(name)?.ok) { load(name); return false; }
      if (battle()) away_ = cur.name;
      return !!start(name, { at: at ?? nextBeat(1, 0.03), xfade, gains: { '*': 1 } });
    },
    // soft: the low strings first, the others find their way back by themselves · wait: not before that many seconds
    back(bar = 0, { soft = false, wait = 0 } = {}) {
      const n = away_ || ((G.boss?.phase || 1) >= 2 ? 'p2' : 'p1'); away_ = null;
      const m = sections.get(n)?.meta; if (!m || !ctx) return false;
      S.engaged = true; S.calm = 0;
      if (soft) { S.blaze = 0; S.ease = 2.5; api.level = Math.min(api.level, 0.3); } else { S.blaze = Math.max(S.blaze, 8 * m.beatsPerBar * m.spb); api.level = 1; }
      return !!start(n, { at: nextBeat(1, 0.03 + wait), from: bar * m.beatsPerBar, gains: soft ? { '*': 0, base: 1, bed: 1 } : { '*': 1 }, fade: soft ? 0.8 : 0, xfade: soft ? 1.2 : 0.08 });
    },
    // only the low strings stay, until calm(false) or for some seconds
    calm(on_ = true, sec = 1e9) { if (!on_ && S.calm > 0) S.ease = 2; S.calm = on_ ? sec : 0; },
    // everything silent at once
    cut(sec = 0.5) { duck(80, sec, 0.01); for (const h of [...live]) h.stop?.(0.04); },
  };

  const healed = () => (G.list?.memory?.wins || 0) > 0;
  const HOW = {
    title: { fade: 0.4, xfade: 1.2 }, intro: { xfade: 1.2 }, p1: { xfade: 0.25 }, p2: { xfade: 0.06, gains: { '*': 1 } },
    trans: { xfade: 0.06 }, death: { xfade: 0.3 }, epilogue: { xfade: 0.05 }, victory: { xfade: 0.15 }, victory_loop: { ring: true },
  };
  return Object.assign(api, conduct, {
    // Nothing here holds up the loading screen: the title theme is on its way while the letter is read, everything else waits for the
    // first press ('begin'), when the graphics card has finished its work.
    init() { load(healed() ? 'victory_loop' : 'title'); },
    // title | intro | p1 | trans | p2 | death | epilogue | victory | none
    set(name, intensity, extra) {
      if (typeof intensity === 'number') S.push = clamp(intensity);
      if (name === 'title' && healed()) name = 'victory_loop';                       // once you have won, the title is the healed version
      if (name === 'none') { want = null; if (cur) stop(cur, { fade: 0.8 }); return; }
      if (cur?.name === name && !cur.dead && name !== 'p1' && name !== 'death') return;
      if (name === 'p2') { S.engaged = true; api.level = 1; S.blaze = 12.8; }       // he comes back with everything: eight full bars
      if (name === 'p1') { api.level = 0; S.fightT = 0; extra = { from: (G.conductor?.firstBar?.('p1') || 0) * 3, ...(extra || {}) }; }
      const p = start(name, { ...(HOW[name] || {}), ...(extra || {}) });
      if (p && name === 'victory') {                     // its soft version follows by itself and goes on under the last page
        const s = sections.get('victory_loop'), at = p.t0 + 25;
        const next = () => { if (cur === p && s?.ok) start('victory_loop', { at: Math.max(at, ctx.currentTime), ring: true }); };
        if (s?.ok) setTimeout(next, Math.max(0, (at - ctx.currentTime - 0.6) * 1000)); else load('victory_loop').then(() => setTimeout(next, Math.max(0, (at - ctx.currentTime - 0.6) * 1000)));
      }
    },
    intensity(x) { S.push = x === null || x === undefined ? null : clamp(x); },
    stinger(name, o) { return boot() ? (STING[name] ? STING[name](o || {}) : shot(name, o || {})) : null; },
    note(midi, o) { return boot() ? box(midi, o || {}) : null; },
    now, nextBeat, nextBar, tones, duck, motif,
    deflectMidi: chain => MOTIF[(chain || 0) % 9],
    state: route, update,
    debug: () => ({ ctx: ctx?.state || null, section: cur?.name || null, over: [...overs.keys()].join('+') || null, want: want?.name || null, level: +api.level.toFixed(2), kit: !!kit, live: live.size,
      loaded: [...sections].map(([k, s]) => k + (s.ok ? ':' + Object.keys(s.buf).join('+') : s.missing ? ':missing' : ':loading')),
      gains: cur ? Object.fromEntries(Object.entries(cur.v).map(([k, v]) => [k, +v.g.gain.value.toFixed(2)])) : null,
      pos: cur && ctx ? +(ctx.currentTime - cur.t0).toFixed(2) : null, S: { ...S, riser: !!S.riser } }),
  });
}
