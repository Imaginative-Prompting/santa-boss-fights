// @module key=bossSound order=52
// The sound of Saint Nicholas, live. He is audible before he is visible: bells for a windup, a bright note if your blade can
// answer it, a cracked church bell if it can't, wool and iron on the way, and the ground at the end of it.
// Every cue is read from the move table and fired by the move's own clock, so hitstop, slow motion and feints stay in time.

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// names by what they mean; the first one that exists is played
const SWING = ['crozierSwing'], SWING_HEAVY = ['crozierSwingHeavy', 'crozierSwing'], SPIN = ['crozierSpin', 'crozierSwingHeavy', 'crozierSwing'];
const THRUST = ['crozierThrust', 'crozierSwing'], SLAM = ['crozierSlam'], SLAM_BIG = ['crozierSlamBig', 'crozierSlam'], FIRE_SWING = ['fireSwing'], FIRE_SLAM = ['fireSlam', 'crozierSlam'];

// what the table can't know: [time, name(s), gain, rate]
const EXTRA = {
  cz_slam: [[0.5, 'bossBelt', 1, 0.9], [0.95, 'crozierLift', 1.2, 0.9]],
  cz_hook: [[0.2, 'crozierLift', 1.4, 1], [1.0, 'crozierPlant', 0.35, 1.2]],
  cz_javelin: [[0.15, 'crozierLift', 1.4, 1.1], [0.45, 'bossBelt', 1.1, 1]],
  cz_golf: [[0.12, 'crozierPlant', 0.4, 1.1]],
  cz_third: [[0.35, 'bossBelt', 1, 1]],
  sk_slam: [[0.12, 'sackStruggle', 1.3, 1], [0.3, 'bossBelt', 1.3, 0.85], [1.75, 'sackStruggle', 1.6, 1.05], [2.2, 'sackStruggle', 1.1, 0.95]],
  bd_stomp: [[0.28, 'sackBells', 1, 1.3]],
  bd_shoulder: [[0.04, 'bossStepHeavy', 0.6, 1.1]],
  grab_take: [[0.28, 'bossBelt', 1.3, 0.85], [0.42, 'crozierLift', 1.3, 0.82], [0.5, 'bossCoat', 1.6, 0.85]],   // he lifts you off the ground
  p2_beard: [[0.33, 'bossCoatSpin', 1.2, 1.1], [0.36, 'fireSwing', 1.15, 0.86]],                    // the burning beard goes round
  sk_torn: [[2.34, 'bossCoat', 1.8, 0.85], [2.42, 'bossBellsHard', 1.1, 0.8]],                       // he looks at the hole, then at you, then he roars
};

export default function create(G) {
  const A = () => G.audio;
  const first = (names) => { if (typeof names === 'string') return names; for (const n of names) if (A()?.has?.(n)) return n; return names[0]; };
  let hushT = -9;                                                        // after a warning nothing on him may ring: 0.45 s
  const RINGS = /^(bossBells|bossBellsHard|sackBells|sackStruggle|bossBelt)$/;
  function play(names, o) { const n = first(names); if (G.time < hushT && RINGS.test(n)) return null; return A()?.play?.(n, o); }
  const at = (gain = 1, rate = 1, more) => ({ pos: G.boss?.pos, follow: true, near: 9, gain, rate, ...more });
  const sackPos = () => G.sack?.center || G.boss?.sack?.pos || G.boss?.pos;
  const live = () => G.state === 'fight' || G.state === 'transition' || G.state === 'intro' || G.state === 'dead';

  // ------------------------------------------------------------------------------ cues of a move
  const books = new Map();
  function cuesFor(row) {
    let out = books.get(row); if (out) return out; out = [];
    const cue = (t, names, gain = 1, rate = 1, o) => out.push({ t: Math.max(0, t), names, gain, rate, o });
    const hits = row.hits || [], lead = hits.length ? hits[0].t0 : row.windup ?? row.dur, slow = lead >= 0.95;
    cue(0, 'bossCoat', 1.1);
    cue(0.03, 'bossBellsHard', slow ? 0.95 : 0.7, slow ? 0.95 : 1.07);
    if (slow) cue(lead * 0.42, 'bossBelt', 1, 0.9);
    for (const h of hits) {
      const heavy = h.weight !== 'light', kind = typeof h.shape === 'string' ? h.shape : h.shape?.k || h.shape?.type;
      if (kind === 'crozier' || kind === 'staff') {
        if (h.t1 - h.t0 > 0.34) { cue(h.t0 - 0.18, SPIN, 1, 1, { swing: true }); cue(h.t0 - 0.2, 'bossCoatSpin', 1.1); }
        else { cue(h.t0 - 0.18, heavy ? SWING_HEAVY : SWING, 1, 1, { swing: true }); cue(h.t0 - 0.2, 'bossCoat', heavy ? 1.6 : 1.2, heavy ? 0.9 : 1.05); }
      } else if (kind === 'sack') { if (row.file !== 'sack') cue(h.t0 - 0.42, 'sackSwing', heavy ? 1.2 : 1, heavy ? 0.9 : 1.05, { sack: true }); cue(h.t0 - 0.3, 'bossCoat', 1.4); }
      else if (kind === 'box') { if (row.file === 'crozier') cue(h.t0 - 0.18, THRUST, 1, 1, { swing: true }); else cue(h.t0 - 0.2, 'bossCoatSpin', 0.9, 1.4); }
      else if (kind === 'cone' && row.file === 'p2combos' && row.id !== 'p2_beard') {      // the short end of the staff, or a backhand: only where no full swing sounds already
        if (!hits.some((q) => q.shape === 'crozier' && Math.abs(q.t0 - h.t0) < 0.1)) { cue(h.t0 - 0.18, SWING, 0.95, 1.08, { swing: true }); cue(h.t0 - 0.2, 'bossCoat', 1.2, 1.1); }
      }
      else if (kind === 'disc' && row.id === 'p2_twelve') { cue(h.t0 - 0.2, SWING_HEAVY, 1.15, 0.84, { swing: true }); cue(h.t0 - 0.26, 'bossCoat', 1.7, 0.85); }   // TWELVE comes down
      else if (kind === 'disc' && row.file === 'body') cue(h.t0 - 0.2, 'bossCoat', 1.6, 0.9);
      else if (kind === 'line') { cue(h.t0 - 0.05, 'bossStepHeavy', 0.9, 0.8); cue(h.t0, 'bossCoatSpin', 1.2, 0.8); }
    }
    for (const r of row.root || []) {
      const d = typeof r.fwd === 'function' ? 3 : Math.abs(r.fwd || 0) + Math.abs(typeof r.side === 'number' ? r.side : 0); if (d < 0.4) continue;
      cue(r.t1 - 0.05, d > 0.85 ? 'bossStepHeavy' : 'bossStep', clamp(0.5 + d * 0.13, 0.5, 1), 1, { step: true });
      if (d > 2.4) cue(r.t0, 'bossJump', 0.45, 1.25, { from: 0.15 });
    }
    for (const [t, n, g, rt] of EXTRA[row.id] || []) cue(t, n, g, rt, /^sack/.test(n) ? { sack: true } : null);
    for (const c of row.sfx || []) cue(c.t, c.name, c.gain, c.rate, c);
    out.sort((a, b) => a.t - b.t); books.set(row, out); return out;
  }
  let move = null, cues = null, idx = 0, gone = false, settle = 0;       // settle: the sack is being put back in its place, nobody shook it
  function fire(c) {
    const o = c.o, p2 = G.boss.phase === 2;
    // you broke the hook off: what is left is lighter and cuts the air higher. you cut the sack open: it has less in it now
    const less = o?.swing && G.crozier?.broken ? 1 : o?.sack ? 0.8 * (G.boss.sackTorn || 0) : 0;
    play(c.names, { pos: o?.sack ? sackPos() : G.boss.pos, follow: true, near: 9, gain: c.gain * (1 - 0.16 * less), rate: c.rate * (1 + 0.17 * less), from: o?.from });
    if (p2 && o?.swing && A()?.has?.(FIRE_SWING[0])) play(FIRE_SWING, at(0.8 * c.gain, c.rate));
    if (p2 && o?.step) play('p2StepSizzle', at(0.55));
  }
  function ground(names, gain, pos) {
    play(names === SLAM && gain > 0.95 ? SLAM_BIG : names, { pos, near: 10, gain });
    if (gain > 0.8) play('bossLand', { pos, near: 10, gain: 0.32 * gain, rate: 1.12 });
  }

  // ------------------------------------------------------------------------------ things that never stop sounding
  const loops = {};
  function loop(name, gain, rate = 1, pos = G.boss?.pos) {
    let l = loops[name];
    if (!l) { if (gain < 0.02 || !pos || !A()?.loop) return; l = loops[name] = { h: A().loop(name, { gain, rate, pos, follow: true, near: 8, fade: 0.25 }), p: { gain, rate }, idle: 0 }; }
    l.p.gain = Math.max(0.0001, gain); l.p.rate = rate; l.h.set(l.p);
    if (gain >= 0.02) l.idle = 0; else if (++l.idle > 240) { l.h.stop(0.3); delete loops[name]; }
  }
  function hush(fade = 0.25) { for (const n of Object.keys(loops)) { loops[n].h.stop(fade); delete loops[n]; } scrape = drag = furnace = 0; }
  const ends = [{ x: 0, z: 0, ok: false }, { x: 0, z: 0, ok: false }];
  let scrape = 0, drag = 0, furnace = 0, gape = 0, sx = 0, sz = 0, sOk = false, stepN = 0, moodT = 4;

  function body(dt) {
    const b = G.boss, on = live() && !b.dead && !b.hidden, k = 1 - Math.exp(-dt * 9);
    // iron on stone: whichever end of the staff touches the ground and moves
    let v = 0; const c = b.crozier;
    if (c?.base && c?.tip) for (let i = 0; i < 2; i++) {
      const p = i ? c.tip : c.base, e = ends[i];
      if (e.ok && p.y < 0.34 && dt > 0) { const s = Math.hypot(p.x - e.x, p.z - e.z) / dt; if (s < 60 && s > v) v = s; }
      e.x = p.x; e.z = p.z; e.ok = true;
    }
    scrape += ((on ? smooth(0.9, 8, v) : 0) - scrape) * k; loop('crozierDrag', scrape * 1.5, (0.85 + 0.35 * smooth(1, 14, v)) * (G.crozier?.broken ? 1.14 : 1));
    // the sack
    const s = sackPos(); let sv = 0;
    if (s) { if (sOk && dt > 0) sv = Math.hypot(s.x - sx, s.z - sz) / dt; sx = s.x; sz = s.z; sOk = true; }
    const mouth = +G.sack?.open || 0; if (on && mouth > 0.25 && gape <= 0.25) { play('sackStruggle', { pos: s, follow: true, near: 9, gain: 1.7, rate: 0.9, gap: 1.6 }); play('bossCoat', { pos: s, near: 9, gain: 1.3, rate: 0.75 }); } gape = mouth;   // whenever its mouth opens, something in there wakes up
    const low = (s?.y ?? 0) < 1.35; drag += ((on && low && sv < 40 ? smooth(0.25, 2.6, sv) : 0) - drag) * k; const torn = b.sackTorn || 0; loop('sackDrag', drag * (1 - 0.3 * torn), (0.84 + 0.1 * Math.min(3, sv)) * (1 + 0.15 * torn), s);
    // the fire inside him: roars up when he moves to hurt you
    const hot = b.phase === 2 && on && (G.state !== 'transition' || G.phase2?.t === undefined || lit); const st = b.move?.stage;
    furnace += ((hot ? (st === 'windup' ? 0.8 : st === 'active' ? 0.95 : st === 'recover' || b.staggered ? 0.32 : 0.5) : 0) - furnace) * (1 - Math.exp(-dt * 4)); loop('p2Body', furnace, 0.9 + 0.2 * furnace);
    // left alone he still breathes, creaks, and carries something that isn't dead yet
    if (on && !b.move && G.state === 'fight') { moodT -= dt; if (moodT <= 0) { moodT = 3.5 + 4 * Math.random(); const r = Math.random(); if (r < 0.4) play('sackStruggle', { pos: s, follow: true, near: 8, gain: 0.9 }); else if (r < 0.7) play('bossBelt', at(0.9)); else if (b.phase === 2) play('p2Breath', at(0.7)); else play('bossBells', at(1)); } }
  }

  // ------------------------------------------------------------------------------ what happens to him, and what he does to the ground
  const on = (n, f) => G.bus.on(n, (e) => { if (A()) f(e || {}); });
  on('boss:step', (e) => {
    const w = e.weight ?? 1, p = { x: e.pos.x, y: 0, z: e.pos.z }; stepN++;
    play(w > 1.05 ? 'bossStepHeavy' : 'bossStep', { pos: p, near: 9, gain: w > 1.05 ? 0.75 : 0.75 + 0.35 * w });
    if (stepN & 1) play('bossBells', { pos: p, near: 8, gain: 0.2 + 0.2 * w, delay: 0.03, gap: 0.5 });
    if (stepN & 1) play('bossCoat', at(0.6));
    if (G.boss?.phase === 2) play('p2StepSizzle', { pos: p, near: 8, gain: 0.6, delay: 0.05 });
  });
  on('boss:staff', (e) => play('crozierPlant', { pos: { x: e.pos.x, y: 0, z: e.pos.z }, near: 8, gain: 0.16 + (e.power || 0.1) * 0.8, rate: 1.08, gap: 0.2 }));
  on('impact', (e) => {
    const p = clamp(e.power ?? 0.6, 0, 1.4), pos = e.pos ? { x: e.pos.x, y: e.pos.y || 0, z: e.pos.z } : G.boss?.pos;
    if (e.kind === 'sack') { play('sackThud', { pos, near: 10, gain: 0.6 + 0.5 * p, rate: 1 + 0.12 * (G.boss?.sackTorn || 0) }); if (p > 0.7) play('bossLand', { pos, near: 10, gain: 0.35 * p, rate: 1.1 }); }
    else if (e.kind === 'foot') { play('bossStepHeavy', { pos, near: 10, gain: 0.8 + 0.5 * p, rate: 0.92 }); if (p > 0.6) play('bossLand', { pos, near: 10, gain: 0.3 * p, rate: 1.2 }); }
    else if (e.kind === 'body') play('bossLand', { pos, near: 12, gain: 0.3 + 0.6 * p });
    else if (e.kind === 'crozier') ground(G.boss?.phase === 2 ? FIRE_SLAM : SLAM, 0.6 + 0.45 * p, pos);
    else if (e.kind === 'gift') play('gift.blast', { pos, near: 10, gain: 0.7 + 0.4 * p });
    else if (e.kind === 'coal') play('coalExplode', { pos, near: 10, gain: 0.7 + 0.4 * p });
  });
  // the star that flashes on his weapon has a voice: high = press guard now, low = leave
  on('boss:tell', (e) => { hushT = G.time + 0.45; play(e.kind === 'red' ? 'tellRed' : 'tellGold', { pos: G.boss?.headPoint || G.boss?.pos, follow: true, near: 14, gain: e.kind === 'red' ? 1 : 1.1, exact: true, gap: 0.12 }); });
  on('sack:jingle', (e) => { const l = e.level ?? 0.5; if (l > 0.55 && !gone && settle <= 0) play('sackBells', { pos: e.pos, near: 8, gain: 0.55 * l, gap: 1.7 }); });   // now and then: all the time it is a carpet, and the warnings drown in it
  on('hat:kick', (e) => play('bossCoat', { pos: e.pos, near: 6, gain: 0.8, rate: 1.45 }));   // a soft flop of wet felt
  on('sack:impact', (e) => { const k = clamp(((e.speed || 0) - 3) / 7); if (k > 0 && !gone && settle <= 0) play('sackThud', { pos: e.pos, near: 9, gain: 0.15 + 0.5 * k, rate: 1.05, gap: 0.5 }); });
  on('sack:burst', (e) => play('sackBurst', { pos: e.pos, near: 16, gain: 1 }));
  on('boss:hurt', (e) => {
    const pos = e.pos || G.boss?.lockPoint, o = (gain, rate = 1) => ({ pos, near: 9, gain, rate });
    if (e.dead) { play('killBlow', o(1)); return; }                       // the last one: a bell, and nothing else
    if (e.buffed) play('hitGolden', o(1));                                 // the blow a perfect dodge earned
    if (e.part === 'sack') { play(['hitSack', 'hitFlesh'], o(1)); play('sackStruggle', o(1.8, 1.1)); }
    else if (e.part === 'crozier' || e.part === 'staff') play(['hitIron', 'ironRing'], o(1));
    else if (e.crit) play(['hitCrit', 'hitFleshHeavy', 'hitFlesh'], o(1.1));
    else { const hot = G.boss?.phase === 2; play(e.heavy ? [hot ? 'hitEmberHeavy' : 'hitFleshHeavy', 'hitFleshHeavy'] : [hot ? 'hitEmber' : 'hitFlesh', 'hitFlesh'], o(1)); }
    play('bossCoat', o(1.2)); play('bossBells', at(e.heavy || e.crit ? 0.8 : 0.5, 1, { gap: 0.35 }));
  });
  on('crozier:mended', (e) => play('crozierMend', { pos: e.pos || G.boss?.pos, near: 12, gain: 1 }));
  on('scrape', (e) => { if (e.hot || G.boss?.phase === 2) play('p2StepSizzle', { pos: e.pos, near: 8, gain: 0.45, rate: 1.2, gap: 0.3 }); });   // the scraping itself is a loop, above
  on('boss:stagger', () => { play('postureBreak', at(1)); play('bossBellsHard', at(1.1, 0.85)); play('bossCoat', at(1.8, 0.85)); });
  on('boss:clip', (e) => { if (e.name === 'knee') play('bossKnee', at(/^break_fall/.test(e.clip || '') ? 1 : 0.7)); });   // boots and staff of the fall come as boss:step / boss:staff
  on('boss:rise', () => { play('bossBelt', at(1.5, 0.85)); play('bossCoat', at(1.5, 0.9, { delay: 0.35 })); play('bossBells', at(1.4, 0.95, { delay: 0.5 })); });
  on('boss:armor', () => play('bossBellsHard', at(1.2, 0.8)));
  on('boss:held', () => { play('crozierGrip', at(1.5, 1.12)); play('bossCoat', at(1.3, 0.8)); });   // you rolled too early, and he has seen you do it before: the fist closes, the blow waits
  on('boss:inhale', (e) => play('p2Breath', at(1.7, clamp(0.72 / (e.dur || 0.72), 0.5, 1.5))));
  on('boss:breath', () => play('p2IgniteShort', at(0.75, 1.05, { from: 0.37 })));
  on('boss:teleport', () => { sOk = false; ends[0].ok = ends[1].ok = false; });

  // half way: the coal. (words and the roar itself come from his voice)
  let lit = false; const scene = [];
  const p2 = (n, o) => { const h = play(n, o); if (h) scene.push(h); };
  on('p2:start', () => { scene.length = 0; lit = false; play('bossBellsHard', at(1.1, 0.85)); play('bossCoat', at(1.8, 0.85)); });   // his knee comes with the clip
  on('p2:reach', (e) => { if (e.skipped) return; const s = { pos: e.pos, near: 14 }; p2('sackStruggle', { ...s, gain: 2 }); p2('bossCoat', { ...s, gain: 1.6 }); p2('sackStruggle', { ...s, gain: 1.6, rate: 1.1, delay: 0.55 }); });
  on('p2:eat', (e) => { if (e.skipped) return; p2('coalBite', { pos: e.pos, near: 14, gain: 1.25, send: 0.04 }); if (e.full) p2('swallow', { pos: e.pos, near: 14, gain: 1.2, delay: 0.5, send: 0.04 }); });
  on('p2:dark', (e) => { if (!e.skipped) p2('p2Dark', { gain: e.full ? 1.1 : 0.8 }); });
  on('p2:ignite', (e) => { if (e.skipped) return; if (e.full) { p2('p2Ignite', { gain: 1 }); p2('boneStrain', { pos: e.pos, near: 14, gain: 1 }); } else p2('p2IgniteShort', { gain: 0.95 }); });
  on('p2:antlers', (e) => { if (!e.skipped) p2('antlerBurst', { pos: e.pos, near: 16, gain: 1.1 }); });
  on('p2:roar', (e) => { lit = true; if (e.skipped) { for (const h of scene) h.stop?.(0.15); play('p2IgniteShort', { gain: 0.8, from: 0.38 }); } });
  on('p2:end', () => { lit = true; });

  // the end of him. (his last words, the bells of the cathedral and the crowd are others')
  on('kill:gift', (e) => play('kill.gift', { pos: e.pos, near: 14, gain: 1.2 }));
  on('kill:letgo', () => { gone = true; play('kill.melt', { gain: 1 }); });   // from here on his sack is scenery: the dawn moves it into the picture, and that must not ring
  on('kill:hat', (e) => play('kill.hat', { pos: e.pos, near: 14, gain: 1.1 }));

  const api = {
    play, cuesFor, get quiet() { return G.time < hushT; },
    fixed() {
      const b = G.boss; if (!b || !A()) return;
      const m = b.move;
      if (m !== move) { move = m; idx = 0; cues = m?.row ? cuesFor(m.row) : null; if (cues && m.t > 0.12) while (idx < cues.length && cues[idx].t < m.t - 0.12) idx++; }
      while (cues && idx < cues.length && m.t >= cues[idx].t) { const c = cues[idx++]; try { fire(c); } catch (e) { G.report?.('bossSound', e); } }
    },
    update(dt) { if (settle > 0) settle -= dt; if (G.boss?.pos && A()?.ready && dt > 0) body(dt); },
    reset() { move = null; cues = null; idx = 0; lit = gone = false; settle = 0.7; gape = 0; hushT = -9; sOk = false; ends[0].ok = ends[1].ok = false; hush(0.15); },
    state(now) { if (now === 'won' || now === 'title') hush(now === 'won' ? 1.2 : 0.3); },
  };
  return api;
}
