// @module key=conductor order=56
// The conductor. music.js decides how MANY of the orchestra play; this decides WHERE in the piece they are.
// The form follows the fight, always on a bar line: the hush never sits under crossing blades, a riposte brings the
// full orchestra in, the last tenth before he breaks hangs on one long dominant, the hunt rides over everything,
// and when he reads your list aloud the orchestra stops to listen.
const FORM = {
  p1: { A: [0, 8], carol: [8, 16], hymn: [16, 32], hush: [32, 48], tutti: [48, 64], brink: [64, 72] },
  p2: { ignite: [0, 4], march: [4, 12], choir: [12, 20], climb: [20, 28], hush: [28, 32], build: [32, 36], tutti: [36, 44], hammers: [44, 48] },
};
const PEACE = new Set(['notice', 'walking', 'drinking', 'refusing', 'boiling']);        // the cup has him: src/boss/offering.js
const FIRST = [0, 8, 0, 16];                             // later attempts begin further into the piece: nobody hears the same first minute twenty times

export default function create(G) {
  const S = {};
  const clear = () => Object.assign(S, { hot: 0, calm: 0, idle: 0, last: -99, tutti: false, brink: false, final: false, want: null, line: 1, hunt: 0, reading: false, cup: false, lost: 0, cue: null, until: 0 });
  clear();
  const M = () => G.music, want = (part, line = 1) => { S.want = part; S.line = line; };       // a wish waits for its bar line

  function where(n) {
    const f = FORM[n.section]; if (!f) return null;
    for (const k in f) if (n.bar >= f[k][0] && n.bar < f[k][1]) return k;
    return null;
  }
  // go on from another part of the same piece, at the next line of `bars` bars
  function go(part, bars = 1) {
    const m = M(), n = m.now(), f = FORM[n.section]; if (!f || !f[part]) return false;
    if ((n.bar + 1) % bars) return false;                // wait for the end of the phrase
    if (m.jump?.(f[part][0]) === false) return false;
    S.last = G.rtime; S.until = n.t + (n.barSec || 1.6) + 0.1; S.want = null; api.part = part;
    return true;
  }

  function fixedForm(dt) {
    const m = M(); if (!m?.now || !m.jump || G.state !== 'fight') return;
    const n = m.now();
    const b = G.boss, pl = G.player;
    if (S.hunt > 0) { S.hunt -= dt; if (S.hunt <= 0) m.overlay?.('hunt', false); }
    if (S.cue && n.section === S.cue.name && n.sec > S.cue.end) resume();             // the scene is over: the battle comes back in
    if (S.cup && G.offering && !PEACE.has(G.offering.stage)) {                        // he never got to the cup, or something tore him away from it
      S.cup = false; m.calm?.(false);
      if (!FORM[n.section]) { m.back?.(FORM.p1[S.want || 'carol'][0], S.want ? undefined : { soft: true }); S.want = null; return; }
    }
    // whatever goes wrong: a fight without music for three seconds gets its orchestra back
    S.lost = !FORM[n.section] && !S.cue && !S.reading && !S.cup && b && !b.dead && b.hp > 0 && !(pl?.hp <= 0) ? S.lost + dt : 0;
    if (S.lost > 3) { S.lost = 0; m.back?.(b.phase >= 2 ? FORM.p2.march[0] : FORM.p1.carol[0], { soft: true }); return; }
    if (!FORM[n.section] || n.t < S.until) return;
    const p = where(n), hp = b?.maxHp ? b.hp / b.maxHp : 1;
    api.part = p;
    const dist = b?.pos && pl?.pos ? Math.hypot(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z) : 5;
    S.hot = m.level > 0.58 ? S.hot + dt : Math.max(0, S.hot - dt * 2);
    S.idle += dt; S.calm = S.idle > 3 && dist > 8 ? S.calm + dt : 0;
    const rested = G.rtime - S.last > 9;                 // a form needs time to be heard: no jumping about
    if (S.want && S.want !== p && FORM[n.section][S.want]) { go(S.want, S.line); return; }
    S.want = null;
    if (n.section === 'p1') {
      if (!S.brink && hp < 0.56) { S.brink = S.tutti = true; if (p !== 'brink') { want('brink'); return; } }
      else if (!S.tutti && hp < 0.66) { S.tutti = true; if (p !== 'tutti' && p !== 'brink') { want('tutti', 2); return; } }
      if (p === 'brink' && n.bar >= 71 && S.tutti) { go('tutti'); return; }                       // close to the edge there is no way back to the quiet parts
      if (p === 'hush' && S.hot > 2.2 && !S.cup) { go('tutti', 2); return; }
      if (rested && S.calm > 1.5 && !S.tutti && p !== 'hush' && p !== 'A' && go('hush', 2)) S.calm = 0;       // you went away to rest: the music box and one child's voice
    } else {
      if (hp < 0.2) S.final = true;
      if (S.final && !S.reading) { if (p === 'hammers' && n.bar >= 47) go('tutti'); else if (p === 'hush' || p === 'march') go('build'); }
      else if (p === 'hush' && S.hot > 1.6 && n.bar < 30) go('build');
    }
  }

  // A short piece of its own takes the place of the battle and hands it back: cue('trap', 5.2, 'tutti')
  function cue(name, end, part, soft = false) {
    const m = M(), n = m?.now?.(); if (!n || !FORM[n.section]) return false;
    const bar = part ? null : Math.min(FORM[n.section].tutti[0], Math.ceil(n.bar / 4) * 4);     // without a part: go on where we were
    if (m.replace?.(name, { at: n.t + 0.03, xfade: soft ? 0.25 : 0.06 }) === false) return false;
    S.cue = { name, end, part, soft, bar, from: n.section }; return true;
  }
  function resume() {
    const c = S.cue; S.cue = null; if (!c || M()?.now?.().section !== c.name) return;
    const f = FORM[(G.boss?.phase || 1) >= 2 ? 'p2' : 'p1']; M().back?.(c.part ? f[c.part][0] : c.bar || 0, c.soft ? { soft: true } : undefined);
  }

  const on = {
    'boss:hurt'(e) { S.idle = 0; if (e?.crit) want('tutti'); },
    'music:motif'() { want('tutti'); },                  // nine deflects have rung out his whole song: now all of them play it
    'boss:active'() { S.idle = 0; },
    'player:deflect'() { S.idle = 0; },
    'boss:move'(e) {
      if (e?.id === 'p2_twelve') {                       // The Twelve: the whole orchestra IS the move, one stab for every blow
        const m = M(), at = m?.nextBar?.(1.6); if (m?.now?.().section !== 'p2') return;
        if (Math.abs((G.speed ?? 1) - 1) > 0.01) { want('tutti'); return; }          // practice in slow motion: the orchestra cannot follow
        if (m.replace?.('twelve', { at }) !== false) S.cue = { name: 'twelve', end: 8.8, part: 'tutti' }; else want('tutti');
        return;
      }
      if (/^sl_|sleigh/.test(e?.id || '') && M()?.now?.().section === 'p2') { S.hunt = 9.4 / (G.speed || 1); M().overlay?.('hunt', true, { gain: 0.78 }); if (where(M().now()) !== 'tutti') want('tutti'); }        // horns on D and A: they need his home key under them
    },
    'reading:start'() { S.reading = true; if (M()?.replace?.('reading') === false) want('hush'); },
    'reading:end'() { if (!S.reading) return; S.reading = false; S.final = true; const m = M(); if (m?.now?.().section === 'p2' || !m?.back) want('tutti'); else m.back(FORM.p2.tutti[0]); },
    // the cup of cocoa: the only peace in the whole fight
    'offering:seen'() { S.cup = true; M()?.calm?.(true); if (where(M().now()) !== 'hush') want('hush'); },
    'offering:drink'() { S.cup = true; S.want = null; M()?.replace?.('cup', { xfade: 0.7, at: M().now().t + 0.03 }); },
    'offering:done'() { if (!S.cup) return; S.cup = false; M()?.calm?.(false); M()?.back?.(FORM.p1.carol[0], { soft: true }); },
    'offering:betrayed'() { S.cup = false; const m = M(); m?.calm?.(false); m?.cut?.(0.5); if (m?.now?.().section !== 'p1') m?.back?.(FORM.p1.tutti[0], { wait: 0.5 }); else want('tutti'); },
    'offering:refused'() { S.cup = false; M()?.calm?.(false); }, 'offering:boiled'() { S.cup = false; M()?.calm?.(false); },
    'offering:mercy'() { M()?.calm?.(true, 1.6); },
    'boss:end'(e) {
      if (S.cue?.name === 'twelve' && e?.id === 'p2_twelve') resume();
      if (S.hunt > 0 && /^sl_|sleigh/.test(e?.id || '')) S.hunt = Math.min(S.hunt, 0.5);      // broken on your blade: the horns stop too
    },
    'boss:recovered'() { if (S.cue && (S.cue.name === 'trap' || S.cue.name === 'morning')) resume(); },
    // his own hall falls on him · a bell he cannot ignore · all of them: for a moment he believes it is morning
    'column:crack'() { M()?.load?.('trap'); }, 'column:trap'() { if (!cue('trap', 5.4, 'tutti')) want('tutti'); },
    'bell:rung'() { M()?.load?.('bell'); M()?.load?.('morning'); },
    'bell:listen'(e) { const sec = e?.sec || 1.6; if (!cue('bell', sec + 0.2, null, true)) M()?.calm?.(true, sec); },
    'bell:morning'() { if (!cue('morning', 6.5, 'tutti')) M()?.calm?.(true, 3); },
    'crozier:broken'() { M()?.stinger?.('tutti', { gain: 0.8 }); want('tutti'); },
    'p2:start'() { S.cue = S.want = null; S.cup = S.reading = false; M()?.calm?.(false); }, 'boss:death'() { S.cue = null; },
    'boss:stagger'() { if (S.cue?.name === 'twelve') resume(); S.hunt = 0; M()?.overlay?.('hunt', false); },
    reset() { clear(); M()?.overlay?.('hunt', false); },
  };
  for (const k in on) G.bus?.on?.(k, on[k]);

  const api = {
    part: null, FORM,
    firstBar: (piece) => (piece === 'p1' ? FIRST[Math.max(0, (G.attempt || 1) - 1) % FIRST.length] : 0),
    go,
    update() { if (!G.paused) { try { fixedForm(Math.min(0.1, G.rdt || 0.016)); } catch (e) { if (!api.err) { api.err = String(e?.stack || e); console.warn('conductor', e); } } } },
    state(now) { if (now === 'dead' || now === 'won' || now === 'title') { S.hunt = 0; S.cue = null; S.reading = S.cup = false; M()?.overlay?.('hunt', false); } },
    debug: () => ({ part: api.part, ...S }),
  };
  return api;
}
