// @module key=voice order=55
// The Saint's voice. He really speaks: any English sentence becomes sound here, a moment after it was decided.
//   G.bus.emit('boss:say', { text, voice })      the usual way: subtitle and voice start together
//   G.voice.say(text, { voice, delay })          -> { dur } at once
//   G.voice.grunt('heavy')                       a breath, a laugh, a cry (see sfx/voice.js)
//   G.voice.level  how loud he is right now   G.voice.mouth  how far open, sound for sound   G.voice.round  lips in a ring (all 0..1)
// He has one mouth: a cry cuts his sentence short, and a sentence waits until the cry is over. When he is cut off, the bus says
// (a line with keep:true is never cut by a mere blow, only by a stagger, a riposte or his death)
//   voice:cut { text, at }   (at = seconds into the line), so that the subtitle can break off at the same word.
import { plan, speak, lips, STYLES } from './voice/synth.js';
import { parseText } from './voice/phonemes.js';

const ALIAS = { calm: 'saint', warm: 'warm', saint: 'saint', p1: 'saint', normal: 'saint', angry: 'rage', loud: 'rage', shout: 'rage', p2: 'fire', burning: 'fire', soft: 'whisper', old: 'frail', dying: 'frail', tired: 'frail', gentle: 'frail' };
const LOUD = { saint: 0.95, warm: 0.85, stern: 1, rage: 1.12, fire: 1.12, whisper: 0.8, frail: 0.8, elf: 0.6, soul: 0.55 };

export default function create(G) {
  let worker = null, nextId = 1, broken = false; const waiting = new Map(), cache = new Map(), durs = new Map();
  let queued = 0, scene = false, keep = false, beats = null, now = null, talkUntil = 0, talkFrom = 0, talking = '', lastGrunt = -9, lastHurt = -9, moan = 0, cry = null, cryUntil = 0, held = false; const lip = { i: 0, open: 0, round: 0 }; const timers = new Set();
  const api = { get remaining() { return Math.max(0, talkUntil - secs(), queued - secs()); }, level: 0, mouth: 0, round: 0, speaking: false };

  try {
    worker = new Worker(new URL('./voice/worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (w) w(e.data.error ? null : e.data); };
    worker.onerror = () => { broken = true; for (const [, w] of waiting) w(null); waiting.clear(); };
  } catch { broken = true; }

  const styleOf = (v) => { v = String(v || '').toLowerCase(); const s = ALIAS[v] || (STYLES[v] ? v : ''); if (s && !((s === 'saint' || s === 'stern') && G.boss?.phase >= 2)) return s; return G.boss?.phase >= 2 ? 'fire' : 'saint'; };
  const secs = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);
  const pace = (style, k) => (k === 1 ? STYLES[style] : { ...STYLES[style], rate: STYLES[style].rate * k });
  function length(text, style, k1 = 1) { const k = style + k1 + '|' + text; let d = durs.get(k); if (!d) { try { d = plan(text, pace(style, k1)); } catch { d = { dur: 1.5, segs: null, words: [] }; } if (durs.size > 60) durs.clear(); durs.set(k, d); } return d; }
  function make(text, style, k1 = 1) {
    const k = style + k1 + '|' + text; const hit = cache.get(k); if (hit) { cache.delete(k); cache.set(k, hit); return hit; }
    const p = new Promise((ok) => {
      const seed = (text.length * 31 + text.charCodeAt(0)) % 997;
      if (!worker || broken) { setTimeout(() => { try { const st = pace(style, k1), r = speak(plan(text, st), st, { seed }); ok({ ...r, env: null, rms: 0.2 }); } catch { ok(null); } }, 0); return; }
      const id = nextId++; waiting.set(id, ok); worker.postMessage({ id, text, style, seed, pace: k1 });
    });
    cache.set(k, p); if (cache.size > 28) cache.delete(cache.keys().next().value);
    return p;
  }
  const pan = () => { const b = G.boss?.pos, c = G.camera; if (!b || !c) return 0; const e = c.matrixWorld.elements, dx = b.x - e[12], dz = b.z - e[14], d = Math.hypot(dx, dz) || 1; return Math.max(-0.45, Math.min(0.45, ((dx * e[0] + dz * e[2]) / d) * 0.55)); };

  // a scene may ask him to be done in `fit` seconds: he hurries a little, never more than a fifth
  const hurry = (text, style, fit) => { const d = length(text, style).dur; return fit && d > fit ? Math.max(0.8, Math.round((50 * fit) / d) / 50) : 1; };

  // a single shouted word ("Seven!") is a beat: leave out the closed lips before it, so that it lands when it was called
  const onset = (pl) => { if (!pl.segs) return 0; const a = pl.segs.find((s) => !s.sil && !s.shut && (s.av > 0 || s.ah > 0 || s.af > 0)), v = pl.segs.find((s) => s.t === 'v'); return Math.max(0, (a?.t0 || 0) - 0.008, (v?.t0 || 0) - 0.07); };

  // when does each written word begin? (one entry per word between spaces)
  function wordTimes(text, pl) { const W = pl.words || [], out = []; let k = 0; for (const w of text.replace(/\*/g, '').trim().split(/\s+/)) { out.push(W[Math.min(k, W.length - 1)]?.t0 ?? 0); let n = 0; try { n = parseText(w).length; } catch { n = 1; } k += n; } return out; }

  const quit = (fade = 0.05) => { hush(fade, true); api.token = null; queued = 0; };
  function hush(fade = 0.07, polite = false) {
    if (!polite && talking && secs() < talkUntil - 0.12) { const at = Math.max(0, secs() - talkFrom); G.bus?.emit('voice:cut', { text: talking, at }); }
    talking = ''; talkUntil = 0; if (!polite) api.token = null; if (!now) return; const { g, src } = now, ctx = g.context; try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.linearRampToValueAtTime(0, ctx.currentTime + fade); src.stop(ctx.currentTime + fade + 0.02); } catch { /* already over */ } now = null; api.speaking = false;
  }

  // Say it. The length comes back at once, the sound follows as soon as his throat is ready (a few hundredths of a second).
  api.say = (text, o = {}) => {
    text = String(text || '').trim(); if (!text) return { dur: 0 };
    const style = styleOf(o.voice), k1 = hurry(text, style, o.fit), pl = length(text, style, k1), skip = /^[A-Za-z]+!$/.test(text) ? onset(pl) : 0, dur = pl.dur - skip, A = G.audio, ctx = A?.ctx, token = {};
    api.token = token; hush(0.09, true); talking = text; talkFrom = secs() + (o.delay || 0); talkUntil = talkFrom + dur;
    if (!ctx || ctx.state === 'closed') return { dur, style, plan: pl };
    const asked = ctx.currentTime;
    make(text, style, k1).then((r) => {
      if (!r || api.token !== token) return;
      const buf = r.buf || (r.buf = (() => { const b = ctx.createBuffer(2, r.L.length, r.sr); b.copyToChannel(r.L, 0); b.copyToChannel(r.R, 1); r.L = r.R = null; return b; })());
      const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); src.buffer = buf;
      const out = A.buses?.voice || A.buses?.sfx || A.master || ctx.destination;
      const target = (o.gain ?? 1) * (LOUD[style] || 1) * 0.30 / Math.max(0.08, r.rms || 0.2); g.gain.value = Math.min(1.6, target);
      p.pan.value = o.pan ?? pan(); src.connect(g); g.connect(p); p.connect(out);
      const rev = A.reverb || A.verb || A.sendIn || A.buses?.reverb; let s = null; if (rev?.connect) { s = ctx.createGain(); s.gain.value = o.send ?? (style === 'frail' ? 0.16 : style === 'fire' ? 0.34 : 0.3); p.connect(s); s.connect(rev); }
      const at = Math.max(ctx.currentTime + 0.005, asked + (o.delay || 0)); src.start(at, skip);
      if (held) src.playbackRate.value = 0; now = { src, g, p, at: at - skip, env: r.env, plan: pl, dur: buf.duration, style, text }; lip.i = 0; api.speaking = true;
      src.onended = () => { try { p.disconnect(); s?.disconnect(); } catch { /* fine */ } if (now?.src === src) { now = null; api.speaking = false; } };
      A.duck?.('music', style === 'whisper' || style === 'frail' ? -7 : -4.5, 0.12, buf.duration * 0.92, 0.7);
    });
    return { dur, style, plan: pl };
  };
  api.length = (text, voice) => length(String(text || ''), styleOf(voice)).dur;
  /** Have a line ready before its moment comes (cinematics: as soon as you know what he will say). */
  api.prepare = (text, voice, fit) => { text = String(text || '').trim(); if (text) { const st = styleOf(voice); make(text, st, hurry(text, st, fit)); } };
  api.stop = hush;

  const play = (name, o) => { try { return G.audio?.play?.(name, o); } catch { return null; } };
  const mouthPos = () => { const b = G.boss?.pos; return b ? { x: b.x, y: (b.y || 0) + 4, z: b.z } : undefined; };
  api.grunt = (kind, o = {}) => { lastGrunt = secs(); beats = BEATS[kind] || null; moan = beats ? 0 : 1; cry?.stop?.(0.06); cry = play('voice.' + kind, { pos: mouthPos(), ...o }); cryUntil = lastGrunt + (cry?.dur || 0); return cry; };
  const BEATS = { laugh: [[0.5, 0.34], [1.08, 0.37], [1.69, 1.0]], 'laugh.fire': [[0.5, 0.34], [1.08, 0.37], [1.69, 1.0]], 'ho.slow': [[0.1, 0.4], [0.78, 0.46], [1.65, 0.98]], 'ho.dark': [[0.1, 0.42], [0.78, 0.46], [1.6, 1.15]],
    'ho.quick': [[0.06, 0.13], [0.29, 0.12], [0.51, 0.13], [0.76, 0.24]], 'ho.last': [[0.15, 0.34], [1.16, 0.42]], carol: [[0.4, 0.2], [0.62, 0.2], [0.84, 0.2], [1.06, 0.2], [1.28, 0.36], [1.8, 0.55], [2.42, 0.55], [3.04, 0.22], [3.3, 0.55], [3.92, 0.9]] }; BEATS['carol.fire'] = BEATS.carol;
  const later = (s, fn) => { const t = setTimeout(() => { timers.delete(t); fn(); }, s * 1000); timers.add(t); return t; };
  const calm = () => { for (const t of timers) clearTimeout(t); timers.clear(); queued = 0; if (next) { next = 0; G.subs?.hide?.(); } };   // a line that never came needs no subtitle either
  const busy = () => secs() < talkUntil;
  const chance = (p) => Math.random() < p;

  // ---- what makes him open his mouth
  const on = (n, f) => G.bus?.on(n, (p) => { try { f(p || {}); } catch (e) { G.errors?.push?.('voice ' + n + ': ' + e.message); } });
  // his own next thought never tears a word in two: a short rest is spoken to the end, a long one breaks off after the word he is in
  let next = 0;
  function rest(left) {
    if (left < 0.9) return left + 0.12;
    const t = secs() - talkFrom; if (t < 0 || !now) return 0;
    const w = (now.plan.words || []).find((x) => x.t0 > t + 0.05); return w ? Math.min(0.6, Math.max(0, w.t0 - t - 0.06)) : 0;
  }
  on('boss:say', (p) => {
    if (!p.text || p.silent) return;
    const bare = String(p.text).trim();                          // a cry is a cry and not a word
    if (/^(a+r?gh|ugh|gah)[!.]*$/i.test(bare)) { quit(); if (secs() - lastHurt > 0.3) { lastHurt = secs(); api.grunt('hurt.heavy'); } return; }
    if (/^hm+[.!]*$/i.test(bare)) { quit(); api.grunt('hm'); return; }
    if (/^h+r+n*g+h*[.!]*$/i.test(bare)) { if (secs() - lastGrunt > 0.6) { quit(); api.grunt('strain'); } return; }
    const wait = Math.max(0, cryUntil - secs() - 0.2); if (wait > 0.05) p.delay = Math.max(p.delay || 0, Math.min(2.6, wait));   // first the cry, then the sentence
    const cine = !!p.cine || /^last/.test(p.key || ''), v = p.mood === 'warm' && p.voice !== 'frail' ? 'warm' : p.voice, left = api.remaining;
    if (cine && scene && left > 0.12 && left < 8) { // in a scene nobody interrupts him, not even he himself: the next line waits for the last one
      const d = left + 0.15, st = styleOf(v), k = hurry(p.text, st, p.cine ? p.dur : 0), pl = length(p.text, st, k); make(String(p.text).trim(), st, k);
      p.delay = d; p.times = wordTimes(p.text, pl); const fit = p.cine ? p.dur : 0; p.dur = Math.max(p.dur || 0, pl.dur + 0.45); queued = secs() + d + pl.dur; later(d, () => { queued = 0; api.say(p.text, { voice: v, fit }); });
      return;
    }
    if (next) { clearTimeout(next); timers.delete(next); next = 0; }
    queued = 0; const now0 = talkUntil - secs(), d = now0 > 0.12 && !/^[A-Za-z]+!$/.test(bare) ? Math.max(rest(now0), p.delay || 0) : 0, fit = p.cine ? p.dur : 0;
    if (d > 0.03) {
      const st = styleOf(v), k = hurry(bare, st, fit), pl = length(bare, st, k); make(bare, st, k);
      p.delay = d; p.times = wordTimes(p.text, pl); if (!(p.dur > pl.dur + 0.35)) p.dur = pl.dur + 0.45; queued = secs() + d + pl.dur;
      next = later(d, () => { next = 0; queued = 0; scene = cine; keep = !!p.keep || cine; api.say(p.text, { voice: v, fit, delay: Math.max(0, Math.min(2.6, cryUntil - secs() - 0.2)) }); });
      return;
    }
    scene = cine; keep = !!p.keep || cine;
    const r = api.say(p.text, { voice: v, delay: p.delay, fit });
    if (!(p.dur > r.dur + 0.35)) p.dur = r.dur + 0.45; p.times = wordTimes(p.text, r.plan);
  });
  const moveOf = () => G.boss?.move || null;
  let spoke = null, swings = 0, carol = null;
  const SONG = 'Who is still awake? You are still awake.'; let sangAt = 0;
  const shutUp = () => { if (carol?.playing) { carol.stop(0.05); G.bus.emit('voice:cut', { text: SONG, at: secs() - sangAt }); } carol = null; };
  const COUNT = ['One!', 'Two!', 'Three!', 'Four!', 'Five!', 'Six!', 'Seven!', 'Eight!', 'Nine!', 'Ten!', 'Eleven!', 'TWELVE!'];
  on('boss:move', (p) => {
    if (p.id === 'p2_twelve') for (const w of COUNT) make(w, 'fire');              // he will have to be on the beat
    spoke = p.id; swings = 0; const w = p.windup || 0;
    // a long breath in is an honest warning: the bigger the breath, the bigger the blow
    if (p.id === 'pj_volley') { // the glass carol: he sings the tune that is about to come at you
      hush(0.1); const fire = G.boss?.phase >= 2; carol = api.grunt(fire ? 'carol.fire' : 'carol', { rate: 1, exact: true }); sangAt = secs();
      G.bus.emit('boss:say', { text: SONG, voice: fire ? 'fire' : 'saint', silent: true, song: true, dur: 5.0, times: [0.36, 0.62, 0.8, 1.06, 1.78, 2.42, 3.0, 3.3] }); return;
    }
    if (w >= 0.95 && w < 3 && !busy() && !CUES[p.id] && !MUTE.test(p.id)) api.grunt('inhale', { gain: Math.min(1, 0.55 + w * 0.3), rate: Math.max(0.8, Math.min(1.25, 1.1 / w)) });
  });
  // The effort starts with the muscle, not with the hit: a moment before the blow you can hear it leave him.
  const LEAD = 0.13;
  function effort(h, id) {
    if (busy() || (carol && carol.playing)) return;                  // he finishes his sentence: only you can cut him short
    if (secs() - lastGrunt < 0.3 && swings > 1) return;
    const dmg = h.dmg || 20, heavy = h.weight === 'heavy' || h.weight === 'grab';
    if (dmg >= 38 || (heavy && dmg >= 30) || /slam|dive|leap|stomp|golf|quake/i.test(id)) api.grunt('grunt.slam'); else if (dmg >= 24 || heavy) api.grunt('grunt.heavy'); else if (chance(0.75)) api.grunt('grunt.light');
  }
  // What single moves do to his throat, by the clock of the move: [seconds, sound, options]
  const SKY = { sky: true, exact: true, send: 0.9, near: 40 };
  const CUES = {
    chimney_dive: [[0.85, 'ho.slow', SKY]],                          // two from the sky, and the third is him
    soot_step: [[0.1, 'ho.quick', {}]], sk_shake: [[0.1, 'ho.quick', {}]],
    cz_slam_late: [[0.06, 'strain', {}]], sk_slam_late: [[0.06, 'strain', {}]],   // the breath is held longer. so is the blow
    p2_gore: [[0, 'charge', {}]], p2_gore_run: [[0, 'roar.short', { gain: 0.75 }]],
    p2_hook_stuck: [[0.35, 'strain', {}], [1.2, 'strain', { rate: 1.06 }]], p2_gore_stuck: [[0.4, 'strain', {}], [1.5, 'strain', { rate: 0.95 }], [2.6, 'strain', { rate: 1.1 }]],
    sk_torn: [[2.42, 'roar.short', { force: true }]],                // what you have done
    chimney_stuck: [[0.28, 'strain', {}], [1.14, 'strain', { rate: 1.08 }], [2.2, 'charge', {}]],
  };
  const MUTE = /^(p2_read|grab_in|grab_take|pj_volley|chimney_stuck|p2_hook_stuck|p2_gore_stuck)/;
  let cur = null, cueI = 0;
  function throat() {
    const m = moveOf(); if (!m) { cur = null; return; }
    if (m !== cur) { cur = m; cueI = 0; swings = 0; }
    const id = String(m.id || spoke || ''), t = m.t || 0, C = CUES[id];
    if (C && cueI < C.length && t >= C[cueI][0]) { const [at, kind, o] = C[cueI++]; if (o.force) quit(); if (t - at < 0.4 && (!busy() || o.sky)) api.grunt(kind, o.sky ? { ...o, pos: { x: G.boss.pos.x, y: 26, z: G.boss.pos.z } } : o); }
    if (MUTE.test(id) || !m.hits) return;
    while (swings < m.hits.length && t >= (m.hits[swings].t0 ?? 99) - LEAD) { const h = m.hits[swings++]; if (t - h.t0 < 0.25) effort(h, id); }
  }
  on('boss:recover', (p) => { const m = moveOf(); if (!busy() && m && secs() - lastGrunt > 0.45 && ((m.row?.open?.[1] ?? 0) - (m.row?.open?.[0] ?? 0) > 1 || (G.boss?.hp || 0) < (G.boss?.maxHp || 1) * 0.35)) later(0.25, () => { if (!busy()) api.grunt('breath', { gain: 0.9 }); }); });   // out of breath: that is your moment
  on('boss:hurt', (p) => {
    if (p.dead || p.part === 'sack' || (G.state && G.state !== 'fight')) return;
    const t = secs(), hard = p.heavy || p.crit || p.dmg > 60; if (t - lastHurt < (hard ? 0.5 : 1.3)) return;
    if (hard) { if (busy() && (keep || t - talkFrom < 0.55)) return; lastHurt = t; if (busy()) hush(0.05); api.grunt('hurt.heavy'); }   // (the first words he may always say)
    else if (!busy() && chance(0.4)) { lastHurt = t; api.grunt('hurt'); }
  });
  on('boss:laugh', () => { quit(); api.grunt(G.boss?.phase >= 2 ? 'laugh.fire' : 'laugh', { exact: true }); });
  on('boss:warn', () => { if (!busy()) api.grunt('warn'); });                              // from outside your picture: never without a sound
  on('boss:held', () => { if (!busy() && secs() - lastGrunt > 0.5) api.grunt('hm'); });   // you rolled too early. he noticed
  on('bauble:silenced', () => { shutUp(); lastHurt = secs(); api.grunt('hurt.heavy'); });
  on('boss:stagger', () => { shutUp(); hush(0.05); lastHurt = secs(); api.grunt('stagger'); });
  on('boss:death', () => { calm(); shutUp(); hush(0.05); api.grunt('death'); });
  on('p2:start', () => { calm(); shutUp(); quit(); api.grunt('hurt.heavy'); });
  on('p2:ignite', () => api.grunt('choke'));
  on('p2:roar', (p) => { quit(); api.grunt(p.full === false ? 'roar.short' : 'roar', { gain: 1.1 }); });
  on('player:death', () => { calm(); shutUp(); quit(0.12); later(0.5, () => { if (!G.speech?.lineOnDeath && (G.state === 'dead' || G.state === 'fight')) api.grunt(G.boss?.phase >= 2 ? 'ho.dark' : 'ho.slow'); }); });
  on('player:exhausted', () => { if (!busy() && secs() - lastGrunt > 4 && chance(0.4)) api.grunt('ho.quick'); });
  let soulAt = -9; on('sack:cry', (p) => { const t = secs(); if (t - soulAt < 1.1 || busy()) return; soulAt = t; play((p.level ?? 0.5) > 0.45 || chance(0.4) ? 'soul.cry' : 'soul.moan', { pos: p.pos, gain: 0.4 + 0.6 * Math.min(1, p.level ?? 0.5) }); });
  // the verdict, whispered by everyone who was read before you
  on('death:word', () => play('soul.naughty', { gain: 2.2, delay: 0.18 }));     // behind the stroke, or nobody would hear them
  on('victory:gold', () => play('soul.nice', { gain: 1.6, delay: 0.16 }));
  on('title:leave', () => play('voice.breath', { gain: 1.25, send: 0.55, rate: 1.12 }));    // it is he who blows the candle out
  on('kill:start', () => later(0.05, () => { for (const l of G.kill?.lines || []) if (l?.text) api.prepare(l.text, 'frail'); }));
  on('kill:letgo', () => later(0.5, () => api.grunt('ho.last')));                    // he tries it once more, and there is only breath
  on('kill:dawn', () => { play('soul.free', { gain: 0.85, delay: 0.3 }); });
  on('reset', () => { calm(); shutUp(); cry?.stop?.(0.05); cryUntil = 0; quit(); lastGrunt = lastHurt = -9; });

  api.reset = () => { calm(); shutUp(); quit(); };
  api.state = (s) => { if (s === 'title') { calm(); shutUp(); quit(0.2); } };
  api.update = () => { // a paused game holds his tongue too
    if (!G.paused && G.state === 'fight') try { throat(); } catch (e) { cur = null; G.report?.('voice', e); }
    const p = !!G.paused; if (p !== held) { held = p; if (now) try { now.src.playbackRate.value = p ? 0 : 1; } catch { /* over */ } }
    if (p) { const d = G.rdt || 0; talkUntil += d; talkFrom += d; if (queued) queued += d; if (now) now.at += d; }
  };
  api.late = () => {
    let lv = 0, op = 0, ro = 0; const ctx = G.audio?.ctx;
    if (now && ctx) { const t = ctx.currentTime - now.at; if (t >= 0 && now.env) lv = Math.min(1, Math.pow((now.env[(t * 60) | 0] || 0) * 2.7, 0.8)); if (t >= 0 && now.plan.segs) { lips(now.plan, t, lip); op = lip.open * (0.35 + 0.65 * lv); ro = lip.round; } if (now.p && (G.frame & 7) === 0) now.p.pan.value += (pan() - now.p.pan.value) * 0.25; }
    const dt = G.rdt || 0.016; moan = Math.max(0, moan - dt * 2.2); lv = Math.max(lv, moan * 0.8);
    if (beats && !now) { const t = secs() - lastGrunt; let more = false; for (const [a, d] of beats) { if (t < a + d) more = true; if (t > a && t < a + d) { const u = (t - a) / d; lv = Math.max(lv, Math.min(1, u / 0.12) * (1 - u * u * 0.85)); ro = 0.6; } } if (!more || !cry?.playing) beats = null; }
    api.level += (lv - api.level) * Math.min(1, dt * (lv > api.level ? 38 : 16)); if (!now) op = api.level;
    api.mouth += (op - api.mouth) * Math.min(1, dt * 26); api.round += (ro - api.round) * Math.min(1, dt * 20);
  };
  api.init = async () => { // warm the machine up, so the first real sentence is as quick as the hundredth
    for (const s of ['The list is long.', 'You are the last name.']) make(s, 'saint'); make('Burn.', 'fire');
  };
  return api;
}
