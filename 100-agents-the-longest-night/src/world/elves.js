// @module key=elves order=16
// THE ONES WHO WATCH. His elves, in the lit windows of the workshop and behind the kerb of the ring.
// They are the crowd of this fight and they have one mind: COURAGE. It grows with what you do well and sinks with
// what you do badly. The braver they are, the more of them come out with their lanterns, the later they duck when he
// looks at them. They flinch with you, cheer for you, hide from him, and put out their lights when you fall.
// Owner: elves. 3 draw calls, no lights, no allocation while the game runs.
import * as THREE from 'three';
import { COLUMNS, WALL, SLEIGH, BELL } from './layout.js';
import { groundHeight } from './terrain.js';
import { createWindows, PER_WINDOW } from './elves_windows.js';
import { createVigil } from './elves_vigil.js';
import { createGift } from './elves_gift.js';

// springs of one elf
const Y = 0, LEAN = 1, TURN = 2, PITCH = 3, SWAY = 4, AL = 5, EL = 6, AR = 7, ER = 8, LIGHT = 9, X = 10, NP = 11;
const STIFF = [150, 70, 60, 70, 46, 130, 130, 130, 130, 26, 60];
const DAMP = [17, 11, 12, 13, 6.5, 14, 14, 14, 14, 9, 14];
const GONE = 0, WATCH = 1, TENSE = 2, FLINCH = 3, CHEER = 4, DUCK = 5, PEEK = 6, MOURN = 7, VIGIL = 8, POINT = 9, WORK = 10, TOAST = 11, HOLD = 12, BOW = 13;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export default function create(G) {
  let s = 90210;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

  // ---------- who stands where ----------
  const all = [], ringSpots = [];
  const near = (x, z, o, r) => Math.hypot(x - o.x, z - o.z) < r;
  const angles = COLUMNS.map((c) => Math.atan2(c.x, c.z)).sort((a, b) => a - b);
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i], b = angles[(i + 1) % angles.length] + (i + 1 === angles.length ? Math.PI * 2 : 0);
    if (b - a > 0.62) continue;                                          // the gate and the way to the tree stay free
    for (const f of [0.34, 0.68]) {
      let t = a + (b - a) * (f + (rnd() - 0.5) * 0.1);
      const post = (t / (Math.PI * 2)) * 34 - 0.5, off = post - Math.round(post);          // 34 stone posts on the kerb: never stand right behind one
      if (Math.abs(off) < 0.26) t += ((off < 0 ? -0.3 : 0.3) - off) * (Math.PI * 2) / 34;
      const r = WALL.r + 1.05 + rnd() * 0.35, x = Math.sin(t) * r, z = Math.cos(t) * r;
      if (near(x, z, BELL, 4) || near(x, z, SLEIGH, 7)) continue;
      const ground = groundHeight(x, z);
      ringSpots.push({ x, z, ground, y: Math.max(0.12, ground) + 0.30, yaw: Math.atan2(-x, -z), scale: 1.14 + rnd() * 0.16, seed: rnd() });
    }
  }
  const make = (o) => ({
    mood: GONE, until: 0, next: -1, nextAt: 0, nextDur: 0, safeAt: 0, fear: 0, turnT: 0, pitchT: 0, bodyYaw: o.yaw || 0,
    p: new Float32Array(NP), v: new Float32Array(NP), t: new Float32Array(NP),
    seed: rnd(), rate: 0.8 + rnd() * 0.7, brave: rnd(), droop: rnd() < 0.5 ? -1 : 1, thr: 0, react: 0.06 + rnd() * 0.22, here: false, ...o,
  });

  let win = null, vigil = null, winList = [], winCount = 0;
  const light = [], tally = [];                                          // per window
  const ringOrder = ringSpots.map((_, i) => i).sort(() => rnd() - 0.5);
  ringSpots.forEach((sp, i) => all.push(make({ ring: i, win: -1, x: sp.x, z: sp.z, h: sp.y + 1, yaw: sp.yaw, seed: sp.seed, thr: (ringOrder.indexOf(i) + 0.6) / ringSpots.length })));
  const ringN = all.length;
  vigil = createVigil(ringSpots);
  G.scene.add(vigil.mesh, vigil.cards, vigil.crates);
  const gift = createGift(G, vigil.lamp), hand = new THREE.Vector3(); let thrower = null, throwAt = 0;

  function buildWindows(list) {
    winList = list; const counts = list.map((w, i) => (w.w > 2.2 ? (i % 5 === 3 ? 1 : 2) : 1 + (i % 2)));
    let row = 0;
    list.forEach((w, i) => {
      const n = Math.min(PER_WINDOW, counts[i]);
      for (let k = 0; k < n; k++) {
        const off = n === 1 ? (rnd() - 0.5) * 0.5 : (k - (n - 1) / 2) * w.w * 0.44 + (rnd() - 0.5) * 0.14;
        all.push(make({ ring: -1, win: i, row: row + k, x0: off, x: w.x, z: w.z, h: w.y + w.h * 0.3, yaw: w.yaw || 0, thr: k === 0 ? 0.02 + 0.24 * rnd() : 0.2 + 0.55 * rnd() }));
      }
      row += n; light.push(1); tally.push(0);
    });
    winCount = row; win = createWindows(list, counts, row); G.scene.add(win.mesh);
  }

  // ---------- the crowd's mind ----------
  let now = 0, courage = 0.18, shown = 0.18, terror = 0, coal = 0, coalT = 0, mode = 'work', modeAt = 0, dawn = 0, glow = 1, glowT = 1, away = 0, dark = 0, darkAt = 0, roarAt = -9, dtNow = 0.016, pulse = 0, song = 0, beat = 0, swing = 0, swingTo = 1, lastBar = 0, flipAt = 0;
  const tint = new THREE.Color(), gold = new THREE.Color(0xffb45a), ember = new THREE.Color(0xff5a16);
  const look = { x: 0, y: 1, z: 0 };
  const gain = (v) => { courage = clamp(courage + v, 0.06, 1); };

  function feel(e, mood, delay, dur) { if (e.mood === MOURN && mood !== VIGIL) return; e.next = mood; e.nextAt = now + delay; e.nextDur = dur; }
  /** Everyone present reacts, those closest first: a wave that runs round the ring. share = how many of them. */
  function wave(mood, pos, share, dur, speed = 90, polite = false) {      // polite: never talks over a cheer
    let n = 0;
    for (let i = 0; i < all.length; i++) {
      const e = all[i]; if (!e.here || e.mood === GONE || e.mood === DUCK || (polite && (e.next === CHEER || e.mood === CHEER))) continue;
      if ((e.seed * 7.31 + now * 0.37) % 1 > share) continue;
      const d = pos ? Math.hypot(e.x - pos.x, e.z - pos.z) : 0; n++;
      feel(e, mood, e.react + d / speed, dur * (0.8 + e.seed * 0.5));
    }
    return n;
  }
  const who = (e) => (e && e.pos) || G.player?.pos;

  const on = (n, f) => G.bus.on(n, f);
  on('player:perfect', (e) => { gain(0.065); wave(CHEER, who(e), 0.55, 0.9); });
  on('player:deflect', (e) => { gain(0.04); wave(CHEER, who(e), 0.35, 0.7); });
  on('player:hurt', (e) => { const d = clamp((e.dmg || 20) / 40, 0.4, 1.2); gain(-0.036 * d); wave(FLINCH, who(e), 0.95, 0.9 * d); });
  on('player:healstart', (e) => wave(TOAST, who(e), 0.45, 1.2));
  on('boss:hurt', (e) => { gain((e.dmg || 0) / (G.boss?.maxHp || 2000) * 0.95); if (e.crit || e.heavy) { wave(CHEER, who(e), e.crit ? 0.9 : 0.35, 1); } });
  on('boss:stagger', (e) => { gain(0.07); wave(CHEER, who(e), 1, 1.9); });
  on('list:entry', (e) => { gain(e.good ? 0.05 : -0.035); });
  on('list:strike', () => { gain(0.09); wave(CHEER, null, 0.7, 1.2); });
  on('impact', (e) => { if ((e.power || 0) > 0.6 && e.pos) for (let i = 0; i < all.length; i++) { const k = all[i]; if (k.here && Math.hypot(k.x - e.pos.x, k.z - e.pos.z) < 9) feel(k, DUCK, k.react * 0.4, 0.7); } });
  on('boss:phase', (e) => { if ((e.n || 1) >= 2 && !dark && mode === 'fight') { coalT = 1; terror = 7; for (const k of all) if (k.here) feel(k, DUCK, k.react * 0.7, 2.5 + k.seed * 4); } });
  // He eats the coal: window after window dies, only their eyes are left in the black panes. Then he roars.
  on('p2:dark', (e) => {
    dark = 1; darkAt = now;
    for (const k of all) if (k.here) { if (k.ring >= 0) feel(k, DUCK, k.react, 7); else feel(k, HOLD, k.react, 9); }
    if (e.skipped) light.fill(0);
  });
  on('p2:roar', (e) => {
    dark = 0; coalT = 1; coal = Math.max(coal, 0.75); terror = 5; roarAt = now;
    for (const k of all) if (k.here) feel(k, DUCK, k.react * 0.35, 2 + k.seed * 3);
    if (e.skipped) { coal = 1; light.fill(0.6); }
  });
  // the voices of the small folk live in the ambience; it says 'crowd' at the very moment one starts, and they move with it
  on('crowd', (e) => {
    const k = e.power ?? 0.6, p = G.player?.pos;
    if (e.kind === 'gasp') wave(FLINCH, p, 0.5 + 0.5 * k, 0.6 + 0.5 * k, 90, true);
    else if (e.kind === 'ooh') wave(TENSE, p, 1, 1.1, 90, true);
    else if (e.kind === 'cheer') wave(CHEER, p, 0.6 + 0.4 * k, 1.5 + k, 60);
    else if (e.kind === 'fear') {                                        // the timid hide; those who believe in you stay up and hold their breath
      const hide = (0.35 + 0.6 * k) * clamp(1.3 - shown, 0.15, 1);
      for (const a of all) if (a.here && a.mood !== DUCK) feel(a, a.brave < hide ? DUCK : FLINCH, a.react * 0.6, 0.9 + a.seed * 1.4);
    }
    else if (e.kind === 'giggle') wave(CHEER, p, 0.25, 0.5, 60);
    else if (e.kind === 'shush') wave(HOLD, p, 1, 2.2, 60);
  });
  on('boss:bow', (e) => wave(BOW, who(e), 1, 1.7, 18));                  // he bows to you: they have never seen that, so they do it too
  on('offering:drink', () => { gain(0.12); wave(HOLD, null, 1, 8.5); });  // he kneels and drinks what you left for him. Nobody breathes.
  on('offering:done', () => { gain(0.08); wave(TOAST, null, 1, 1.8); });
  on('offering:betrayed', () => { gain(-0.25); wave(FLINCH, null, 1, 1.4); });
  on('kill:dawn', () => lightAll());
  on('dawn', (e) => { dawn = clamp(e.k || 0, 0, 1); });

  function lightAll() {                                                  // the night is over: every one of them, light after light
    mode = 'won'; coalT = 0; glowT = 1.35; courage = 1; terror = 0;
    for (const e of all) { e.here = true; e.mood = HOLD; const d = Math.hypot(e.x, e.z + 6); e.next = VIGIL; e.nextAt = now + 0.4 + d * 0.045 + e.seed * 0.5; e.nextDur = 1e9; }
  }
  function mourn() {
    mode = 'dead'; const p = G.player?.pos || look;
    for (const e of all) if (e.here) { e.next = MOURN; e.nextDur = 1e9; e.nextAt = now + 0.25 + Math.hypot(e.x - p.x, e.z - p.z) * 0.035 + e.seed * 0.3; }
  }
  function begin() {
    // every night you come back, a few more of them are waiting
    const tries = Math.max(0, (G.attempt || 1) - 1);
    courage = shown = 0.16 + Math.min(0.24, tries * 0.05); terror = 0; coalT = coal = 0; dawn = 0; glowT = 1; dark = 0; roarAt = -9; mode = 'fight'; modeAt = now; level = 0; gift.reset(); thrower = null;
    for (let i = 0; i < winList.length; i++) tally[i] = 0;
    for (let k = 0, left = tries; left > 0 && k < tallyOrder.length; k++) { tally[tallyOrder[k]] = Math.min(5, left); left -= 5; }
    for (const e of all) { e.mood = e.thr < shown ? WATCH : GONE; e.here = e.mood !== GONE; e.next = -1; e.until = 1e9; e.fear = 0; e.safeAt = 0; }
  }
  let tallyOrder = [], level = 0;
  const news = { level: 0, count: 0 };
  const count = () => { let n = 0; for (let i = 0; i < ringN; i++) if (all[i].here) n++; return n; };

  /** Out of cocoa, nearly dead, but they believe in you: the bravest one close to you stands up and throws his flask. */
  function help(boss) {
    const P = G.player;
    if (thrower) {
      if (now >= throwAt) { vigil.lantern(thrower.ring, hand); gift.throw(hand.x, hand.y + 0.3, hand.z); feel(thrower, DUCK, 0.35, 1.6); thrower = null; }
      return;
    }
    if (!gift.wanted(shown)) return;
    let best = null, score = 1e9;
    for (let i = 0; i < ringN; i++) {
      const e = all[i], d = Math.hypot(e.x - P.pos.x, e.z - P.pos.z), b = boss ? Math.hypot(e.x - boss.pos.x, e.z - boss.pos.z) : 99;
      if (b < 8) continue; const c = d - e.brave * 4 - b * 0.25 + (e.here ? 0 : 6); if (c < score) { score = c; best = e; }
    }
    if (best) { best.here = true; thrower = best; throwAt = now + 0.75; feel(best, CHEER, 0, 1.4); }
  }

  // ---------- one elf, one frame ----------
  function pose(e) {
    const t = e.t, o = Math.sin(now * e.rate * 1.7 + e.seed * 40), o2 = Math.sin(now * e.rate * 0.9 + e.seed * 23), ring = e.ring >= 0;
    let y = 0, lean = o2 * 0.025, turn = e.turnT, pitch = e.pitchT, al = 0.62, el = 2.15, ar = 0.62, er = 2.15, li = 0, x = o2 * 0.03, lift = 0, sway = e.droop * 0.5 + o * 0.08;
    switch (e.mood) {
      case GONE: y = -1.9; li = 0; break;
      case WORK: { const b = Math.max(0, Math.sin(now * e.rate * 5.2 + e.seed * 9)); y = -0.05; pitch = 0.55; turn = o2 * 0.5; ar = 1.0 + b * 1.7; er = 0.7; al = 0.5; el = 1.2; li = 0; break; }
      case WATCH: y = o * 0.012 + beat * 0.02 * song; li = 1; lean += turn * 0.05 + swing * 0.10 * song; lift = (0.30 + beat * 0.12) * song; break;
      case TENSE: y = 0.05; li = 1; lean += turn * 0.13; pitch += 0.05; al = 0.72; el = 2.3; ar = 0.72; er = 2.3; lift = 0.12; x += turn * 0.08; break;
      case FLINCH: { const q = Math.sin(now * 38 + e.seed * 9) * 0.02; y = -0.17; lean = -turn * 0.16 + q; pitch = 0.42; turn *= 0.3; al = 0.72; el = 2.95; ar = 0.72; er = 2.95; li = 0.7; lift = 0.5; break; }
      case CHEER: { const j = Math.abs(Math.sin(now * (7.4 + e.seed * 1.6) + e.seed * 6)); y = 0.03 + j * 0.15; al = 2.55 + o * 0.2; el = 0.35 + j * 0.3; ar = 2.55 - o * 0.2; er = 0.35 + j * 0.3; pitch = -0.14; li = 1.25; lift = 1.15 + j * 0.25; sway = e.droop * (0.2 + j * 0.8); break; }
      case DUCK: y = ring ? -1.45 : -1.15; pitch = 0.5; li = 0; lift = -0.2; al = 0.9; el = 2.7; ar = 0.9; er = 2.7; break;
      case PEEK: y = ring ? -0.62 : -0.55; pitch = -0.12; li = 0.25; al = 1.1; el = 1.95; ar = 1.1; er = 1.95; break;
      case MOURN: y = -0.05; pitch = 0.62; turn *= 0.35; lean = 0; al = 0.30; el = 3.75; ar = 0.30; er = 3.75; li = 0; sway = e.droop * 0.95; lift = -0.12; break;
      case VIGIL: y = 0.05 + o * 0.012; pitch = -0.10; li = 1.35; al = 0.32; el = 3.6; ar = 1.0; er = 1.98; lift = 0.95 + o2 * 0.06; break;
      case POINT: { const right = turn > 0; y = 0.08; lean = turn * 0.1; li = 1; if (right) { al = 1.62; el = 0.06; } else { ar = 1.62; er = 0.06; } lift = 0.8; break; }
      case TOAST: y = 0.03; ar = 1.1; er = 1.75; al = 0.4; el = 0.5; li = 1.1; lift = 0.75; pitch = -0.08; break;
      case BOW: y = -0.06; pitch = 0.68; turn *= 0.2; lean = 0; al = 0.30; el = 3.75; ar = 0.30; er = 3.75; li = 0.8; sway = e.droop * 0.9; lift = -0.1; break;
      case HOLD: y = -0.02; li = 0.3; pitch = 0.1; break;
    }
    if (pulse > 0.01) { lean += pulse * 0.05 * e.droop; li *= 1 + pulse * 0.12; }      // they breathe with the music
    if (ring) al = lift;                                                 // ring elves have both hands on the lantern
    t[Y] = y; t[LEAN] = lean; t[TURN] = turn; t[PITCH] = pitch; t[SWAY] = sway; t[AL] = al; t[EL] = el; t[AR] = ar; t[ER] = er; t[LIGHT] = li; t[X] = x;
  }
  function springs(e, dt) {
    const p = e.p, v = e.v, t = e.t, fast = e.mood === DUCK || e.mood === FLINCH ? 1.9 : 1;
    v[SWAY] -= (v[LEAN] * 5 + v[Y] * 1.6 * e.droop + v[TURN] * 0.8) * dt;   // the point of the hat lags behind everything
    for (let i = 0; i < NP; i++) { const k = i === Y ? STIFF[i] * fast : STIFF[i]; v[i] += ((t[i] - p[i]) * k - v[i] * DAMP[i]) * dt; p[i] += v[i] * dt; }
  }
  function choose(e, boss) {
    // where he looks. From a window the ring is far below; at the ring it is all around.
    const dx = look.x - e.x, dz = look.z - e.z, dist = Math.hypot(dx, dz) || 1, rel = wrap(Math.atan2(dx, dz) - e.yaw);
    e.turnT = clamp(e.ring >= 0 ? rel * 0.55 : (Math.sin(rel) * dist) / Math.max(12, Math.cos(rel) * dist) * 2.1, -1, 1);
    e.pitchT = clamp(e.ring >= 0 ? 0.04 : Math.atan2(e.h - look.y, dist) * 0.9, -0.2, 0.55);
    e.relT = rel;
    if (boss?.hidden) e.pitchT = -0.42;                                  // he went up the chimney: everybody looks at the sky
    if (e.next >= 0 && now >= e.nextAt) { e.mood = e.next; e.until = now + e.nextDur; e.next = -1; }
    if (mode === 'won' || mode === 'dead') return;
    if (dark) return;
    if (mode === 'work') { e.here = e.win >= 0; if (e.next < 0) e.mood = e.here ? (e.thr < 0.3 ? WATCH : WORK) : GONE; return; }

    // is there room in his heart for this?
    const wants = e.thr < shown && !(e.win >= 0 && terror > 2.5);
    if (wants !== e.here && e.next < 0) { e.here = wants; e.mood = wants ? PEEK : GONE; e.until = now + (wants ? 0.5 + e.seed * 0.9 : 1e9); }
    if (!e.here) return;
    // fear of HIM: close by, or his eyes on you. Courage shrinks it, and at the very end nobody hides any more.
    let scared = terror > 0 && e.brave < 0.85;
    if (boss) {
      const bx = e.x - boss.pos.x, bz = e.z - boss.pos.z, bd = Math.hypot(bx, bz) || 1, face = (bx * Math.sin(boss.yaw) + bz * Math.cos(boss.yaw)) / bd, k = 1.25 - shown * 0.9 - e.brave * 0.25;
      if (e.ring >= 0) scared = scared || bd < 3.2 + 4.2 * k || (face > 0.93 && bd < 6 + 11 * k);
      else scared = scared || (face > 0.985 - 0.02 * k && k > 0.35 && !boss.move);
    }
    if (scared) { e.safeAt = now + 0.5 + e.seed * 1.1; if (e.mood !== DUCK) { e.fear += 1; if (e.fear > 3 + e.brave * 6) { e.mood = DUCK; e.until = 1e9; e.next = -1; } } return; }
    e.fear = 0;
    if (e.mood === DUCK && now > e.safeAt && (e.until > 1e8 || now > e.until)) { e.mood = PEEK; e.until = now + 0.45 + (1 - e.brave) * 0.9; return; }
    if (now > e.until || (e.mood !== WATCH && e.mood !== TENSE && e.until > 1e8 && e.mood !== DUCK)) { e.mood = WATCH; e.until = 1e9; }
    if (e.mood === WATCH && away > 2.5 && e.brave > 0.55 && e.ring < 0) e.mood = POINT;             // 'he is over THERE'
    if ((e.mood === WATCH || e.mood === TENSE) && boss?.move) e.mood = boss.move.stage === 'windup' ? TENSE : WATCH;
  }

  function write() {
    const flare = 1 + 0.25 * coal; let slot = 0;
    for (let i = 0; i < all.length; i++) {
      const e = all[i], p = e.p;
      if (e.ring >= 0) {
        if (p[Y] < -1.6) continue;                                      // well below the kerb: not drawn at all
        const body = clamp(e.relT || 0, -0.75, 0.75); e.bodyYaw += (e.yaw + body * 0.75 - e.bodyYaw) * 0.06;
        vigil.set(slot++, e.ring, e.bodyYaw, p[Y], p[LEAN] * 0.8, clamp((e.relT || 0) - (e.bodyYaw - e.yaw), -1.1, 1.1) * (e.mood === MOURN ? 0.2 : 0.85), p[PITCH], p[SWAY], p[AL], Math.max(0, p[LIGHT]) * flare);
      } else {
        const a = e.row * 12, q = win.pose, blink = (now * 0.31 * e.rate + e.seed * 9) % 1 < 0.03 ? 0.05 : 1;
        // + 0.24: we see them from far below, so they have to stand high
        q[a] = e.x0 + p[X]; q[a + 1] = p[Y] + 0.24; q[a + 2] = p[LEAN]; q[a + 3] = clamp(p[TURN], -1, 1);
        q[a + 4] = p[PITCH]; q[a + 5] = clamp(p[SWAY], -1.3, 1.3); q[a + 6] = p[AL]; q[a + 7] = p[EL];
        q[a + 8] = p[AR]; q[a + 9] = p[ER]; q[a + 10] = e.mood === VIGIL || e.mood === TOAST ? clamp(p[LIGHT] - 0.15, 0, 1.2) : 0; q[a + 11] = blink;
      }
    }
    vigil.flush(slot);
    if (!win) return;
    for (let i = 0; i < winList.length; i++) {
      const a = i * 4, d = (i * 0.618) % 1;
      let target = glowT * (0.84 + 0.26 * d);
      if (dark) target = now - darkAt > d * 0.7 ? 0 : target;
      else if (mode === 'dead') target = now - modeAt > 0.6 + d * 2.4 ? 0.13 : target;     // window after window goes dark
      else if (now - roarAt < 0.6) target *= 1.15;
      else if (terror > 0) target *= terror > 5.6 - d ? 0.10 : 0.62;
      else if (coal > 0.5) target *= 0.72 + 0.12 * Math.sin(now * 3.1 + i * 2.2) * Math.sin(now * 1.3 + i);
      light[i] += (target - light[i]) * (1 - Math.exp(-dtNow * (dark ? 8 : now - roarAt < 0.6 ? 14 : 4.4)));
      win.state[a] = light[i]; win.state[a + 1] = tally[i]; win.state[a + 2] = Math.max(dark, clamp(terror * 0.4, 0, 1)); win.state[a + 3] = dawn;
    }
    win.uniforms.uCoal.value = coal; win.uniforms.uTime.value = now; win.flush();
    vigil.glowUniforms.uTime.value = now;
  }

  const api = {
    /** 0..1: how brave they are now. Good for music, UI, light. */
    get courage() { return shown; },
    /** how many of the 24 stand at the ring with a light right now */
    get lanterns() { return count(); },
    light: 1, tint, spots: ringSpots,
    init() {
      let list = G.facade?.windows;
      return (list?.length ? Promise.resolve(list) : import('./cathedral-plan.js').then((m) => m.windows)).then((l) => {
        buildWindows(l); const veiled = (w) => (Math.abs(w.x) < 10 ? 1 : 0);              // the great tree stands in front of the middle
        tallyOrder = l.map((_, i) => i).sort((a, b) => veiled(l[a]) - veiled(l[b]) || (l[a].y - l[b].y) || Math.abs(l[a].x) - Math.abs(l[b].x));
        for (const e of all) { choose(e, null); pose(e); e.p.set(e.t); } write();
      });
    },
    reset() { if (G.state !== 'title') begin(); },
    state(st) {
      modeAt = now;
      if (st === 'title') { mode = 'work'; coalT = coal = 0; terror = 0; dawn = 0; glowT = 1; for (const e of all) { e.next = -1; e.until = 0; } }
      else if (st === 'intro') { begin(); wave(TENSE, null, 1, 2); }
      else if (st === 'dead') { modeAt = now; mourn(); }
      else if (st === 'won') { mode = 'won'; for (const e of all) if (e.here) feel(e, HOLD, e.react, 1e9); }
      else if (st === 'fight' && mode !== 'fight') begin();
    },
    update() {
      const dt = G.paused ? 0 : Math.min(G.rdt || 0.016, 0.05); if (!dt) return;
      now += dt; dtNow = dt; pulse = (G.music?.barPulse || 0) * (G.music?.level || 0);
      // once they are brave they sing (the choir is in the score), and all the lanterns sway together, bar by bar
      const bar = G.music?.barPulse || 0; beat = G.music?.beatPulse || 0;
      if ((bar > 0.7 && lastBar < 0.4) || now - flipAt > 3.4) { swingTo = -swingTo; flipAt = now; } lastBar = bar;
      swing += (swingTo - swing) * Math.min(1, dt * 2.1); song = clamp((shown - 0.36) / 0.45, 0, 1);
      const boss = G.boss?.pos && (G.state === 'fight' || G.state === 'transition') ? G.boss : null, P = G.player?.pos;
      const L = boss?.hidden ? boss.pos : P;                              // when he is up in the sky they already know where he will come down: watch their heads
      if (L) { look.x += (L.x - look.x) * Math.min(1, dt * 7); look.z += (L.z - look.z) * Math.min(1, dt * 7); look.y = 1.2; }
      if (terror > 0) terror = Math.max(0, terror - dt);
      coal += (coalT - coal) * Math.min(1, dt * 1.3); shown += (courage - shown) * Math.min(1, dt * 0.9);
      away = boss && P && Math.hypot(P.x - boss.pos.x, P.z - boss.pos.z) > 19 ? away + dt : 0;
      const steps = dt > 0.022 ? 2 : 1, h = dt / steps;
      for (let i = 0; i < all.length; i++) { const e = all[i]; choose(e, boss); pose(e); for (let k = 0; k < steps; k++) springs(e, h); }
      if (mode === 'fight') help(boss); gift.update(dt);
      write();
      if (mode === 'fight') { const lv = shown > 0.86 ? 3 : shown > 0.6 ? 2 : shown > 0.36 ? 1 : 0; if (lv > level) { level = lv; news.level = lv; news.count = count(); G.bus.emit('elves:brave', news); } }
      let l = 0; for (let i = 0; i < light.length; i++) l += light[i];
      api.light = light.length ? l / light.length : 1; tint.copy(gold).lerp(ember, coal * (1 - dawn));
      if (Math.abs(api.light - glow) > 0.01) { glow = api.light; try { G.facade?.setWindows?.(glow); } catch { /* his stone, his rules */ } }
    },
    // for cinematics and tests
    cheer: (pos, share = 1) => wave(CHEER, pos, share, 1.6), flinch: (pos) => wave(FLINCH, pos, 1, 1), lightAll,
    throwFlask() { let best = 0, d = 1e9; for (let i = 0; i < ringN; i++) { const k = Math.hypot(all[i].x - G.player.pos.x, all[i].z - G.player.pos.z); if (k < d) { d = k; best = i; } } vigil.lantern(best, hand); gift.throw(hand.x, hand.y + 0.3, hand.z); },
    setCourage(v) { courage = shown = v; },
    info: () => ({ mode, courage: +courage.toFixed(3), here: all.filter((e) => e.here).length, ring: ringN, windows: winCount, moods: all.reduce((m, e) => { m[e.mood] = (m[e.mood] || 0) + 1; return m; }, {}) }),
  };
  return api;
}
