// @module key=combat order=35
// One place decides every hit: who was struck, what the answer was worth, what it costs and how it feels.
// Runs after the player and the boss have moved and posed, so weapons are where you see them.
// Hitstop and slow motion are given here; camera and controller answer the events sent from here by themselves.
// Nothing here touches the page or WebGL: whole fights can run without a screen.
import * as THREE from 'three';
import { TUNING as T } from './tuning.js';

const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- geometry ----------
const _d1 = V(), _d2 = V(), _r = V();
let segS = 0; // where on the first segment the closest point lies, 0..1
/** Closest points of two segments. Returns the squared distance, writes the points into c1 and c2. */
export function segSeg(p1, q1, p2, q2, c1, c2) {
  _d1.subVectors(q1, p1); _d2.subVectors(q2, p2); _r.subVectors(p1, p2);
  const a = _d1.lengthSq(), e = _d2.lengthSq(), f = _d2.dot(_r);
  let s = 0, t = 0;
  if (a > 1e-9 || e > 1e-9) {
    if (a <= 1e-9) t = clamp(f / e, 0, 1);
    else {
      const c = _d1.dot(_r);
      if (e <= 1e-9) s = clamp(-c / a, 0, 1);
      else {
        const b = _d1.dot(_d2), den = a * e - b * b;
        s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0;
        t = (b * s + f) / e;
        if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
        else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
      }
    }
  }
  segS = s;
  c1.copy(_d1).multiplyScalar(s).add(p1); c2.copy(_d2).multiplyScalar(t).add(p2);
  return c1.distanceToSquared(c2);
}
const val = (x) => (typeof x === 'function' ? x() : x);
const angDiff = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

export default function create(G) {
  const emit = (n, p) => G.bus?.emit?.(n, p);
  const M = () => T.combat;

  // ---------- state ----------
  const active = [];              // attacks whose window is open
  const cap = { a: V(), b: V(), r: 0.35 };      // where the player can be hit
  const ghost = { a: V(), b: V(), r: 0.35, on: false }; // where he stood when the roll began
  const lastPos = V();
  let mercyT = 0, regenWait = 0, poiseWait = 0, staggerT = 0, restT = 0, invulnBoss = false, playerDead = false, bossDead = false;
  let rollT = 99, wasRoll = false, prevRollT = 99, guardT = 99, wasGuard = false, prevGuardT = 99, spam = 0, sinceGuard = 99, chainT = 0, flow = 0;
  let recentHitT = 9;

  const events = [];              // the last 200 things that happened, for tests and the coach
  const note = (type, d = {}) => { events.push({ t: G.time || 0, type, ...d }); if (events.length > 200) events.splice(0, 50); };

  const P = () => G.player, B = () => G.boss;
  const fwd = (o, out) => out.set(Math.sin(o.yaw || 0), 0, Math.cos(o.yaw || 0));

  const rumble = (s, w, ms) => { if (G.settings?.rumble !== false) G.input?.rumble?.(s, w, ms); };
  const shake = (p, d) => G.cam?.shake?.(p, d);
  const kick = (dir, p) => G.cam?.kick?.(dir, p);

  // ---------- reading the player ----------
  const isRolling = (p) => /roll|dodge|backstep/i.test(p.state || '') && !/attack/i.test(p.state || '');
  const guardUp = (p) => !!(p.guard ?? p.guarding ?? p.deflecting);

  function trackPlayer(p, dt) {
    // roll clock: the player's own if he keeps one, else counted from the first i-frame of the roll
    if (typeof p.rollT === 'number') rollT = p.rollT;
    else { const now = isRolling(p); rollT = now && !wasRoll ? 0 : rollT + dt; wasRoll = now; }
    if (rollT < prevRollT - 1e-6 && rollT < 0.1) { // a roll has just begun: remember where he stood
      ghost.on = true;
      ghost.a.set(lastPos.x, lastPos.y + 0.35, lastPos.z); ghost.b.set(lastPos.x, lastPos.y + 1.45, lastPos.z); ghost.r = 0.34;
    }
    prevRollT = rollT;
    if (rollT > M().perfectWindow + 0.03) ghost.on = false;

    // guard clock, and the price of mashing it
    const g = guardUp(p);
    const own = typeof p.guardT === 'number';
    const pressed = own ? (g && p.guardT < prevGuardT - 1e-6) || (g && !wasGuard) : g && !wasGuard;
    sinceGuard += dt;
    if (pressed) { spam = sinceGuard < M().deflectSpamReset ? Math.min(spam + 1, M().deflectSpam.length - 1) : 0; sinceGuard = 0; }
    guardT = own ? p.guardT : pressed ? 0 : guardT + dt;
    prevGuardT = own ? p.guardT : guardT; wasGuard = g;

    // the body: upright, or a ball in the snow while rolling
    const low = isRolling(p) && rollT < 0.45;
    cap.r = (p.hurtR ?? 0.3);
    cap.a.set(p.pos.x, p.pos.y + cap.r, p.pos.z);
    cap.b.set(p.pos.x, p.pos.y + (low ? 0.75 : 1.5), p.pos.z);
    lastPos.copy(p.pos);
  }

  // ---------- shapes ----------
  // dist(atk, capsule) → how far the volume is from the capsule's skin (<= 0 touches); writes the contact into hitPos.
  const hitPos = V(), hitDir = V();
  const A = V(), B2 = V(), c1 = V(), c2 = V(), tmp = V(), tmp2 = V(), best1 = V(), best2 = V();

  function sample(atk) { // where the volume is now
    const s = atk.shape;
    if (s.k === 'seg') {
      atk.a1.copy(val(s.a)); atk.b1.copy(val(s.b));
      if (s.reach) { tmp.subVectors(atk.b1, atk.a1).setLength(s.reach); atk.b1.add(tmp); }
    } else if (s.k === 'sphere') { atk.a1.copy(val(s.p)); atk.b1.copy(atk.a1); }
    if (atk.fresh) { atk.a0.copy(atk.a1); atk.b0.copy(atk.b1); atk.fresh = false; }
  }

  function dist(atk, c) {
    const s = atk.shape;
    if (s.k === 'seg') {
      const r = s.r ?? 0.3, rTip = s.rTip ?? r;
      const travel = Math.max(atk.a0.distanceTo(atk.a1), atk.b0.distanceTo(atk.b1));
      const n = clamp(Math.ceil(travel / 0.22), 1, 14);
      let best = Infinity;
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        A.lerpVectors(atk.a0, atk.a1, k); B2.lerpVectors(atk.b0, atk.b1, k);
        const d = Math.sqrt(segSeg(A, B2, c.a, c.b, c1, c2)) - (r + (rTip - r) * segS) - c.r;
        if (d < best) { best = d; best1.copy(c1); best2.copy(c2); tmp.lerpVectors(atk.a0, atk.b0, segS); tmp2.lerpVectors(atk.a1, atk.b1, segS); if (d <= 0) break; }
      }
      hitDir.subVectors(tmp2, tmp);
      contact(c); return best;
    }
    if (s.k === 'sphere') {
      const d = Math.sqrt(segSeg(atk.a0, atk.a1, c.a, c.b, c1, c2)) - s.r - c.r;
      best1.copy(c1); best2.copy(c2); hitDir.subVectors(atk.a1, atk.a0); contact(c); return d;
    }
    // everything below lies on the ground: a flat shape with a height
    const o = val(s.c), px = c.a.x - o.x, pz = c.a.z - o.z, flat = Math.hypot(px, pz) || 1e-6;
    const over = c.a.y - c.r - (o.y || 0) - (s.h ?? 1.6); // > 0: his feet are above it
    hitDir.set(px / flat, 0, pz / flat);
    let d;
    if (s.k === 'disc') d = flat - s.r - c.r;
    else if (s.k === 'ring') {
      const r0 = atk.ringR0, r1 = atk.ringR, half = (s.w ?? 0.9) / 2;
      if (s.arc != null && Math.abs(angDiff(Math.atan2(px, pz) - (val(s.yaw) || 0))) > s.arc / 2) return 9;
      d = Math.max(flat - r1, r0 - flat) - half - c.r * 0.5;
    } else if (s.k === 'cone') {
      const off = Math.abs(angDiff(Math.atan2(px, pz) - (val(s.yaw) || 0))) - s.arc / 2;
      d = Math.max(flat - s.r, (s.r0 ?? 0) - flat, off > 0 ? Math.sin(Math.min(off, Math.PI / 2)) * flat : -1) - c.r;
    } else if (s.k === 'box' || s.k === 'wave') {
      const y = val(s.yaw) || 0, sn = Math.sin(y), cs = Math.cos(y);
      const lx = px * cs - pz * sn; let lz = px * sn + pz * cs, hz = s.hz;
      if (s.k === 'wave') { const z1 = (s.speed || 14) * atk.t, z0 = Math.max(0, z1 - (s.speed || 14) / 60); lz -= (z0 + z1) / 2; hz = (z1 - z0) / 2 + 0.45; hitDir.set(sn, 0, cs); }
      const ex = Math.abs(lx) - s.hx, ez = Math.abs(lz) - hz;
      d = (ex > 0 && ez > 0 ? Math.hypot(ex, ez) : Math.max(ex, ez)) - c.r;
    } else return 9;
    hitPos.set(c.a.x - (px / flat) * c.r, clamp((o.y || 0) + 0.7, c.a.y, c.b.y), c.a.z - (pz / flat) * c.r);
    return Math.max(d, over);
  }
  function contact(c) { // the point on the victim's skin that faces the weapon
    tmp.subVectors(best1, best2);
    const l = tmp.length();
    if (l > 1e-4) hitPos.copy(best2).addScaledVector(tmp, Math.min(1, c.r / l)); else hitPos.copy(best1);
  }

  // ---------- opening attacks ----------
  const WEIGHTS = { light: 1, pull: 1, heavy: 2, launch: 3, grab: 4 };
  function weightOf(s) {
    if (WEIGHTS[s.weight]) return s.weight;
    const k = s.knock ?? s.weight;
    if (WEIGHTS[k]) return k;
    if (typeof k === 'string') return /grab/i.test(k) ? 'grab' : /launch|down|fly|up/i.test(k) ? 'launch' : /heavy|big|back/i.test(k) ? 'heavy' : 'light';
    if (typeof k === 'number') return k >= 6 ? 'launch' : k >= 3 ? 'heavy' : 'light';
    return (s.dmg || 0) >= 28 ? 'heavy' : 'light';
  }

  const shared = { key: '', t: 0, done: false, inst: null };
  function attack(spec) {
    if (!spec.placed && spec.from !== 'player' && (typeof spec.shape === 'string' || spec.shape?.off || spec.shape?.half)) return bossHit(spec.move || { id: spec.moveId ?? spec.id }, spec);
    const s = spec.shape || {};
    const atk = {
      id: spec.id ?? spec.moveId ?? 'hit', from: spec.from || 'boss', dmg: spec.dmg || 0, posture: spec.posture ?? spec.poise ?? 0,
      weight: weightOf(spec), heavy: !!spec.heavy, charged: !!spec.charged, dur: spec.dur ?? 0.15, t: 0, shape: s, move: spec.move || null,
      deflectable: spec.deflectable ?? spec.parry ?? true, blockable: spec.blockable ?? spec.block ?? true,
      onHit: spec.onHit, src: spec.src, kind: spec.kind || spec.id, owner: spec.owner || null,
      a0: V(), b0: V(), a1: V(), b1: V(), fresh: true, live: true, done: false, dodged: false, near: Infinity, hits: 0,
      ringR: s.r0 ?? 0.4, ringR0: s.r0 ?? 0.4, struck: null, once: spec.once || null, knock: spec.knock, dodge: spec.dodge, last: !!spec.last, fire: !!spec.fire,
      end() { atk.live = false; },
    };
    if (s.k === 'ring' && spec.dur == null) atk.dur = ((s.r1 ?? 10) - (s.r0 ?? 0.4)) / (s.speed || 10);
    if (s.k === 'wave' && spec.dur == null) atk.dur = (s.len || 10) / (s.speed || 14);
    if (atk.once) { // hits that belong to one blow land once between them
      const inst = B()?.move || null;   // the same move started again is a new blow
      if (shared.key !== atk.id + atk.once || shared.inst !== inst || (G.time || 0) - shared.t > 2.5) { shared.key = atk.id + atk.once; shared.inst = inst; shared.done = false; }
      shared.t = G.time || 0; atk.group = shared.key;
    }
    active.push(atk);
    return atk;
  }

  const at = V();
  function around(b, off, out) { // a spot given in his own space: x = his left, z = ahead
    const y = b.yaw || 0, s = Math.sin(y), c = Math.cos(y), ox = off?.[0] || 0, oy = off?.[1] || 0, oz = off?.[2] || 0;
    return out.set(b.pos.x + ox * c + oz * s, oy, b.pos.z - ox * s + oz * c);
  }
  /** Opens one row of a boss move's hits[] as a live attack. */
  function bossHit(move, hit = {}, o = {}) {
    const b = B(); if (!b) return null;
    const raw = hit.shape, len = hit.len ?? hit.r ?? 3, name = typeof raw === 'string' ? raw : raw?.k;
    let shape;
    if (raw && typeof raw === 'object') {
      shape = { ...raw };
      const off = shape.off ?? hit.off, half = shape.half;
      if (shape.yaw === undefined) shape.yaw = b.yaw || 0;
      if (shape.k === 'sphere' && !shape.p) shape.p = () => around(b, off, at);
      else if (shape.k === 'line') { // a wave that runs away from him, or the whole lane at once
        const w = typeof half === 'number' ? half : shape.r ?? 0.9, l = shape.len ?? 8;
        shape.hx = shape.hx ?? w; shape.h = shape.h ?? 1.2;
        if (shape.speed) { shape.k = 'wave'; shape.len = l; shape.c = around(b, off, V()); }
        else { shape.k = 'box'; shape.hz = l / 2; shape.c = around(b, [off?.[0] || 0, off?.[1] || 0, (off?.[2] || 0) + l / 2], V()); }
      } else if (shape.c === undefined && !shape.p && !shape.a) shape.c = shape.tied || shape.k === 'cone' ? () => around(b, off, at) : around(b, off, V());
      if (shape.k === 'box' && Array.isArray(half)) { shape.hx = half[0]; shape.hz = half[2] ?? half[1]; shape.h = half[2] !== undefined ? half[1] * 2 : 1.8; }
      if (shape.k === 'cone') { if (shape.arc > 7) shape.arc *= DEG; if (raw.yaw === undefined) shape.yaw = () => b.yaw || 0; shape.r = shape.r ?? shape.len ?? 5; }
      if (shape.k === 'ring') { shape.r1 = shape.r1 ?? shape.r ?? shape.len ?? 8; }
    } else if (name === 'sack') shape = { k: 'sphere', p: () => b.sack?.pos || b.sack?.center || around(b, [1.2, 1.2, 1.5], at), r: hit.r ?? b.sack?.r ?? 0.95 };
    else if (name === 'antlers' || name === 'head') shape = { k: 'sphere', p: () => b.antlers?.pos || b.headPos || around(b, [0, 1.6, 1.8], at), r: hit.r ?? 1.0 };
    else if (name === 'foot' || name === 'hand' || name === 'body') {
      const o = hit.off || (name === 'foot' ? [-0.4, 0.3, 1.2] : name === 'hand' ? [0.8, 1.4, 1.8] : [0, 1.5, 0.4]);
      shape = { k: 'sphere', p: () => around(b, o, at), r: hit.r ?? (name === 'body' ? 1.4 : 0.7) };
    } else if (name === 'circle' || name === 'disc') shape = { k: 'disc', c: around(b, hit.off, V()), r: hit.r ?? 2.5, h: hit.h ?? 1.6 };
    else if (name === 'cone') { const a = hit.arc ?? 90; shape = { k: 'cone', c: around(b, hit.off, V()), yaw: b.yaw || 0, arc: a > 7 ? a * DEG : a, r: len, r0: hit.r0, h: hit.h ?? 2.2 }; }
    else if (name === 'line' || name === 'box') {
      const o = hit.off || [0, 0, 0];
      shape = { k: 'box', c: around(b, [o[0], o[1], o[2] + len / 2], V()), yaw: b.yaw || 0, hx: hit.w ? hit.w / 2 : Math.min(hit.r ?? 0.9, 3), hz: len / 2, h: hit.h ?? 1.8 };
    } else if (name === 'ring') shape = { k: 'ring', c: around(b, hit.off, V()), r0: hit.r0 ?? 0.6, r1: hit.r1 ?? hit.len ?? hit.r ?? 10, speed: hit.speed ?? (hit.dur ? ((hit.r1 ?? hit.r ?? 10) - (hit.r0 ?? 0.6)) / hit.dur : 10), w: hit.w ?? 0.9, h: hit.h ?? 0.7 };
    else shape = { // the crozier itself, thicker at the hook
      k: 'seg', a: () => b.crozier?.base || around(b, [-0.6, 1.6, 0.8], at), b: () => b.crozier?.tip || around(b, [-0.3, 0.8, 4], tmp2), r: hit.r ? Math.min(hit.r, 0.6) * 0.6 : 0.2, rTip: hit.r ? Math.min(hit.r, 0.8) : 0.42,
    };
    const own = shape.k === 'seg' || shape.k === 'sphere' || shape.k === 'cone' || shape.tied;   // part of him: ends with the move
    return attack({
      ...hit, placed: true, from: 'boss', id: move?.id ?? move, move: own || hit.tied ? move : null, shape,
      dur: shape.k === 'ring' || shape.k === 'wave' ? undefined : hit.t0 === undefined && hit.dur ? hit.dur : Math.max(1 / 60, ((hit.t1 ?? (hit.t0 || 0) + 0.15) - (hit.t0 || 0)) / (o.speed || 1)),
      deflectable: hit.deflectable ?? hit.parry ?? move?.deflectable ?? (shape.k === 'seg' || shape.k === 'sphere'),
      blockable: hit.blockable ?? hit.block ?? move?.blockable ?? weightOf(hit) !== 'grab',
    });
  }
  /** The player's blade starts to cut. */
  function swing(o = {}) {
    const p = P(), w = o.blade || p.sword;
    const mine = attack({
      from: 'player', id: o.id || 'light', dmg: o.dmg ?? 20, posture: o.poise ?? o.posture ?? 7, dur: o.dur ?? 0.12, heavy: !!o.heavy, charged: !!o.charged, kind: o.kind || o.id, onHit: o.onHit,
      shape: { k: 'seg', a: () => w?.base || at.set(p.pos.x, 1.2, p.pos.z), b: () => w?.tip || at.set(p.pos.x + Math.sin(p.yaw) * 1.7, 1.2, p.pos.z + Math.cos(p.yaw) * 1.7), r: o.r ?? 0.2, reach: o.reach ?? (o.blade ? 0 : 0.28) },
    });
    if (o.id === 'heavyRelease') { fall = mine; fallT = 0; }
    return mine;
  }

  // ---------- the player is struck ----------
  const face = V(), toSrc = V();
  function resultFor(s) {
    const p = P();
    if (!p || playerDead || bossDead || p.hp <= 0) return 'none';
    if (p.invulnerable || G.phase2?.playerSafe) return 'none';
    if (p.iframes || p.iframe) return rollT <= M().perfectWindow ? 'perfect' : 'dodged';
    if (mercyT > 0) return 'mercy';
    // a long sweep takes a while to come round: what counts is the guard going up as the blow begins to cut
    const late = s.move && s.t ? Math.min(s.t, 0.22) : 0, turns = s.deflectable && guardT <= M().deflectWindow * M().deflectSpam[spam] + late;
    // and a quick tap is as good as a long hold: the press decides, not the finger that has already let go
    if (guardUp(p) || (turns && p.state === 'idle')) {
      const src = val(s.src) || (s.from === 'boss' && B()?.pos) || s.pos;
      fwd(p, face); toSrc.set(src.x - p.pos.x, 0, src.z - p.pos.z);
      const front = toSrc.lengthSq() < 0.05 || face.dot(toSrc.normalize()) > Math.cos((M().guardArc / 2) * DEG);
      if (front) {
        if (turns) return 'deflected';
        if (s.blockable && guardUp(p)) return 'blocked';
      }
    }
    return 'hit';
  }

  function strikePlayer(s, res) { // s: {id, dmg, weight, posture, deflectable, blockable}, uses hitPos / hitDir
    const p = P(), b = B(), pos = hitPos.clone(), H = M().hitstop;
    let dir = V(p.pos.x - (b?.pos.x ?? 0), 0, p.pos.z - (b?.pos.z ?? 0));
    if (s.dir) dir.copy(s.dir); else { dir.normalize(); tmp.copy(hitDir).setY(0); if (tmp.lengthSq() > 1e-4) dir.addScaledVector(tmp.normalize(), 0.7); }
    dir.y = 0; if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
    const hit = { result: res, dmg: 0, moveId: s.id, id: s.id, weight: s.weight, heavy: s.weight !== 'light' && s.weight !== 'pull', pos, dir, dead: false, source: s.kind, knock: s.knock, from: s.from, fire: !!s.fire };
    const during = p.state;

    if (res === 'perfect') {
      ghost.on = false;
      p.stamina = Math.min(p.maxStamina || T.player.stamina, p.stamina + M().perfectStamina); regenWait = 0;
      api.buffT = M().perfectBuffTime;
      G.slowmo?.(M().perfectSlow, M().perfectSlowTime);
      note('perfectDodge', { move: s.id, ms: Math.round(rollT * 1000) });
      emit('player:perfect', { moveId: s.id, pos, dir, ms: Math.round(rollT * 1000) });
      p.hurt?.(hit);
      return hit;
    }
    if (res === 'dodged') { note('dodge', { move: s.id }); emit('player:dodge', { moveId: s.id, pos, ms: Math.round(rollT * 1000) }); return hit; }

    if (res === 'deflected') {
      hit.result = 'deflect';
      api.deflectChain++; flow = chainT > 0 ? flow + 1 : 1; chainT = 7; api.counterT = T.player.moves?.counter?.window ?? 0.55;
      p.stamina = Math.min(p.maxStamina || T.player.stamina, p.stamina + M().deflectStamina); regenWait = Math.min(regenWait, 0.1);
      G.hitstop?.(H.deflect * (s.weight === 'light' ? 1 : 1.3));
      spam = 0; sinceGuard = 99; // a clean deflect is never counted as mashing
      note('deflect', { move: s.id, ms: Math.round(guardT * 1000), chain: api.deflectChain });
      emit('player:deflect', { moveId: s.id, pos, dir, chain: api.deflectChain, heavy: hit.heavy, ms: Math.round(guardT * 1000) });
      p.hurt?.(hit);
      if (s.melee) {
        b?.hurt?.({ ...hit, result: 'deflected', last: s.last });
        poiseDamage(M().deflectPosture * (s.weight === 'light' ? 1 : 1.35) * (1 + Math.min(flow - 1, 4) * 0.08), pos, 'deflect');
      }
      return hit;
    }

    const mul = s.from === 'boss' ? (b?.phase >= 2 ? T.boss.dmgMul?.p2 : T.boss.dmgMul?.p1) ?? 1 : 1;
    let dmg = s.dmg * mul;
    if (res === 'blocked') {
      const cost = dmg * M().blockStamina;
      if (!api.godStamina) p.stamina = Math.max(0, p.stamina - cost);
      regenWait = T.player.staminaDelay + 0.15; dmg *= M().blockChip;
      const broke = p.stamina <= 0;
      if (broke) { api.deflectChain = 0; chainT = 0; }
      hit.result = broke ? 'guardbreak' : 'block';
      dmg = Math.min(dmg, Math.max(0, p.hp - 1)); // a held guard never kills
      hit.dmg = dmg; p.hp -= dmg;
      mercyT = broke ? 0.35 : 0.12;
      G.hitstop?.(broke ? H.playerHurt : H.light); shake(broke ? 0.5 : 0.28, 0.2); kick(dir, broke ? 0.5 : 0.3); rumble(broke ? 0.9 : 0.5, 0.4, broke ? 220 : 100);
      note(broke ? 'guardbreak' : 'block', { move: s.id, dmg });
      emit(broke ? 'player:guardbreak' : 'player:block', { moveId: s.id, dmg, pos, dir, weight: s.weight, heavy: hit.heavy });
      p.hurt?.(hit);
      return hit;
    }

    // it lands
    hit.result = s.weight === 'grab' ? 'grab' : 'hit';
    api.deflectChain = 0; chainT = 0; api.counterT = 0; api.buffT = 0;
    let saved = false, spared = false;
    if (p.hp - dmg <= 0 && G.practice) { saved = true; dmg = Math.max(0, p.hp - (T.practice?.minHp ?? 1)); }
    else if (p.hp - dmg <= 0 && s.from === 'boss' && G.offering?.spare?.(s)) { spared = true; dmg = Math.max(0, p.hp - 1); } // once, when he owes a mercy
    else if (p.hp - dmg <= 0 && p.hp > 34 && s.weight !== 'grab') dmg = p.hp - 1; // nobody dies from a third of a bar in one blow
    p.hp = Math.max(0, p.hp - dmg); hit.dmg = dmg;
    const h = T.player.hurt;
    mercyT = !hit.heavy ? h.mercy : s.weight === 'heavy' ? Math.max(h.heavy + 0.3, h.mercy) : h.knockdown + h.getup + h.mercyGetup;
    if (spared) mercyT = Math.max(mercyT, 1.6);
    recentHitT = 0;
    regenWait = Math.max(regenWait, 0.25);
    const big = hit.heavy;
    G.hitstop?.(big ? H.playerHeavy : H.playerHurt);
    note('playerHit', { move: s.id, dmg, hp: p.hp, during });
    if (p.hp <= 0) { hit.dead = playerDead = true; active.length = 0; }
    emit('player:hurt', { dmg, moveId: s.id, pos, dir, weight: s.weight, heavy: big, hp: p.hp, during, dead: hit.dead, fire: hit.fire });
    p.hurt?.(hit);
    if (s.from === 'boss') b?.hurt?.({ ...hit, result: 'landed' });
    if (saved) emit('practice:saved', { moveId: s.id });
    if (hit.dead) { G.slowmo?.(0.35, 0.7); emit('player:death', { moveId: s.id, pos, dir, weight: s.weight }); }
    return hit;
  }

  /** One blow at the player that somebody else has already measured (projectiles, sleigh, dives). */
  function hitPlayer(s) {
    const p = P(); if (!p) return 'none';
    const spec = { deflectable: true, blockable: true, from: 'boss', melee: false, ...s, id: s.id ?? s.moveId ?? 'hit', weight: weightOf(s) };
    if (s.pos) hitPos.copy(s.pos); else hitPos.set(p.pos.x, p.pos.y + 1.1, p.pos.z);
    spec.pos = hitPos; spec.src = s.src || s.pos || null; hitDir.set(0, 0, 0);
    const res = resultFor(spec);
    if (res === 'none' || res === 'mercy') return res === 'mercy' ? 'dodged' : 'none';
    const hit = strikePlayer(spec, res);
    return hit.dead ? 'dead' : hit.result === 'guardbreak' ? 'blocked' : res;
  }

  // ---------- the boss is struck ----------
  const PART = { head: 1.25, sack: 0.25 };
  function strikeBoss(s, part, box) {
    const p = P(), b = B(), pos = hitPos.clone(), H = M().hitstop;
    const dir = V().copy(s.dir || hitDir); if (dir.lengthSq() < 1e-6) fwd(p, dir); dir.normalize();
    const hit = { result: 'hit', id: s.id, moveId: s.id, kind: s.kind, dmg: 0, poise: 0, part, pos, dir, heavy: s.heavy, crit: !!s.crit, dead: false };
    const kneels = !!G.phase2?.kneeling;   // he eats his coal in front of you: greed is allowed, up to a point
    if (bossDead || playerDead || (invulnBoss && !kneels) || b.invuln || b.hidden || G.phase2?.bossInvulnerable) { hit.result = 'none'; return hit; }
    fwd(b, face); toSrc.set(p.pos.x - b.pos.x, 0, p.pos.z - b.pos.z).normalize();
    const back = face.dot(toSrc) < -0.35, stag = staggerT > 0;
    const early = b.move?.stage === 'windup' && !s.crit;
    let mul = (box?.mul ?? PART[part] ?? 1) * (stag && !s.crit ? T.boss.staggerDmgMul ?? 1 : 1) * (back && !s.crit ? M().backBonus : 1);
    let poise = s.posture;
    const buffed = api.buffT > 0 && s.from === 'player' && !s.crit;
    if (buffed) { mul *= M().perfectBuff; poise *= 1.6; api.buffT = 0; }
    if (s.from === 'player' && !s.crit) mul *= G.fire?.bladeMul ?? 1; // a blade drawn through his fire burns for a while
    // his elves sewed up the cuts of your last attempt: a blade that finds an old seam tears it open again
    const seam = !s.crit && s.from === 'player' && part !== 'sack' && !!G.bossDamage?.openSeam?.(pos);
    if (seam) { mul *= M().seamBonus ?? 1.35; poise *= 1.4; hit.seam = true; }
    let dmg = Math.round(s.dmg * mul);
    const max = b.maxHp || T.boss.hp, floor = b.phase >= 2 ? 0 : Math.round(max * (T.boss.phase2At - (kneels ? 0.06 : 0)));
    let turn = false;
    if (b.hp - dmg <= floor) { if (floor > 0) { turn = !kneels; dmg = Math.max(0, b.hp - floor); } else { bossDead = hit.dead = true; dmg = b.hp; } }
    b.hp = Math.max(0, b.hp - dmg);
    if (b.wounds && part in b.wounds) b.wounds[part] += dmg / max; // where you cut him decides how he moves
    hit.dmg = dmg; hit.back = back; hit.buffed = buffed; hit.windup = early;

    const lvl = s.crit ? 3 : s.heavy ? (s.charged || s.posture >= 30 ? 2 : 1) : 0;
    G.hitstop?.(s.quiet ? 0 : [H.light, H.heavy, H.charged, H.crit][lvl] * (buffed ? 1.4 : 1));
    note('bossHit', { id: s.id, dmg, part, hp: b.hp, crit: hit.crit });
    emit('boss:hurt', { dmg, pos, dir, part, heavy: s.heavy, crit: hit.crit, id: s.id, kind: s.kind, level: lvl, buffed, back, windup: early, seam, hp: b.hp, dead: hit.dead });

    if (hit.dead) {
      active.length = 0; staggerT = 0; api.staggered = false; hit.result = 'dead';
      b.hurt?.(hit); emit('boss:death', { pos, dir, id: s.id });
      return hit;
    }
    if (turn) {
      invulnBoss = true; staggerT = 0; api.staggered = false; endBoss();
      hit.result = 'phase'; b.hurt?.(hit); note('phase', { n: 2 }); // boss.js sees the half-empty bar and starts the change
      return hit;
    }
    hit.result = s.crit ? 'riposte' : 'hit';
    b.hurt?.(hit);
    if (!s.crit && !kneels) poiseDamage(poise, pos, s.id);
    return hit;
  }

  function poiseDamage(n, pos, by, sec = 0) {
    const b = B(); if (!b || n <= 0 || staggerT > 0 || restT > 0 || invulnBoss || b.invuln || b.hidden || bossDead || b.asleep) return;
    poiseWait = T.boss.postureRegenDelay;
    b.poise = Math.max(0, (b.poise ?? T.boss.posture) - n);
    if (b.poise > 0) return;
    staggerT = sec || T.boss.staggerTime; api.staggered = b.staggered = true; endBoss();
    G.hitstop?.(M().hitstop.crit); G.slowmo?.(0.4, 0.45);
    note('stagger', { by });
    b.hurt?.({ result: 'stagger', dmg: 0, pos: pos.clone(), dir: fwd(b, V()).negate(), by, dur: staggerT });
    emit('boss:stagger', { pos: pos.clone(), by, dur: staggerT });
  }
  function endStagger(why) {
    const b = B(); staggerT = 0; restT = 4; api.staggered = false;
    // every time he gets up he stands a little firmer; a new fight and his second shape set it back
    if (b) {
      const top = b.maxPoise || (b.phase >= 2 ? T.boss.postureP2 : T.boss.posture);
      b.poise = b.poiseMax = b.maxPoise = Math.round(top * (1 + (T.boss.postureGrow ?? 0)));
    }
    note('recover', { why }); emit('boss:recovered', { why });
  }
  /** One blow at him that somebody else has already measured (a gift batted back). */
  function hitBoss(s) {
    const b = B(); if (!b) return 'none';
    if (s.pos) hitPos.copy(s.pos); else hitPos.copy(b.lockPoint || at.set(b.pos.x, 2.9, b.pos.z)); hitDir.set(0, 0, 0);
    return strikeBoss({ from: 'world', kind: s.kind || s.id, ...s, posture: s.poise ?? s.posture ?? 0, heavy: s.heavy ?? true }, s.part || 'body').result;
  }
  function endBoss() { for (const a of active) if (a.from === 'boss' && a.move) a.live = false; }

  const bodyBox = [{ a: V(), b: V(), r: 0.95, part: 'body' }];
  function boxesOf(b) {
    if (b.hurtboxes?.length) return b.hurtboxes;
    bodyBox[0].a.set(b.pos.x, 0.95, b.pos.z); bodyBox[0].b.set(b.pos.x, 3.2, b.pos.z);
    return bodyBox;
  }

  // ---------- steel on iron ----------
  // A heavy blow thrown into his swing meets the crozier itself: nobody is hurt, his stance pays for it.
  // His coat often stops the blade before it can find the staff, so the clock decides as well: a blow that could be deflected
  // and that arrives, from the front, while the heavy swing is coming down has met it. One heavy swing stops one blow.
  const LEAD = 0.05, TAIL = 0.06;
  let fall = null, fallT = 99;                  // the heavy swing that came down last, and how long ago
  function steelFor(his) {
    if (!his.deflectable || !his.move) return null;
    const p = P(), m = p.move, src = val(his.src) || B()?.pos || his.pos;
    const now = fall && !fall.met && fallT <= fall.dur + TAIL, soon = !now && p.moveId === 'heavyRelease' && m && p.moveT < m.hit0 && p.moveT >= m.hit0 - LEAD;
    if (!now && !soon) return null;
    fwd(p, face); toSrc.set(src.x - p.pos.x, 0, src.z - p.pos.z);
    if (toSrc.lengthSq() > 0.05 && face.dot(toSrc.normalize()) < Math.cos((M().guardArc / 2) * DEG)) return null;
    return now ? fall : { id: 'heavyRelease', charged: p.charge >= 1 };
  }
  const kA = V(), kB = V();
  function clashes() {
    for (const mine of active) {
      if (mine.from !== 'player' || !mine.heavy || mine.done || !mine.live || mine.shape.k !== 'seg') continue;
      for (const his of active) {
        if (his.from !== 'boss' || !his.move || his.done || !his.live || !his.deflectable || his.shape.k !== 'seg') continue;
        const hr = (his.shape.r ?? 0.3) + (his.shape.rTip ?? 0.3), mr = mine.shape.r ?? 0.2;
        kA.copy(val(his.shape.a)); kB.copy(val(his.shape.b));
        // where the staff was a step ago, where it is now, and half way between
        let met = false;
        for (let i = 0; i < 3 && !met; i++) {
          const k = i / 2;
          A.lerpVectors(his.a1, kA, k); B2.lerpVectors(his.b1, kB, k);
          met = Math.sqrt(segSeg(A, B2, val(mine.shape.a), val(mine.shape.b), c1, c2)) < hr * 0.5 + mr + 0.1;
        }
        if (!met) continue;
        hitPos.addVectors(c1, c2).multiplyScalar(0.5); hitDir.subVectors(kB, his.b1);
        mine.done = his.done = true; mine.hits++; his.hits++;
        if (his.group && shared.key === his.group) shared.done = true;
        clash(mine, his);
        return;
      }
    }
  }
  function clash(mine, his) {
    const p = P(), b = B(), pos = hitPos.clone(), full = mine.charged, H = M().hitstop;
    const dir = V(p.pos.x - b.pos.x, 0, p.pos.z - b.pos.z).normalize();
    mercyT = Math.max(mercyT, 0.3);
    G.hitstop?.(H.deflect * (full ? 2 : 1.5));
    note('clash', { move: his.id, by: mine.id, full });
    const e = { moveId: his.id, id: mine.id, pos, dir, heavy: true, full, clash: true, chain: ++api.deflectChain, ms: 0 };
    flow = chainT > 0 ? flow + 1 : 1; chainT = 7;
    emit('player:clash', e); emit('player:deflect', e);
    p.hurt?.({ result: 'deflect', dmg: 0, moveId: his.id, id: his.id, weight: full ? 'light' : 'heavy', heavy: true, pos, dir, clash: true });
    b.hurt?.({ result: 'deflected', dmg: 0, moveId: his.id, id: his.id, weight: 'heavy', heavy: true, pos, dir, clash: true, last: full });
    poiseDamage(M().deflectPosture * (full ? 2.4 : 1.4), pos, 'clash');
  }

  // ---------- one step of the fight ----------
  function run(atk, dt) {
    const p = P(), b = B();
    // his own weapon stops hurting the moment he stops that move
    if (atk.move && b && 'move' in b && atk.t > 0) { const id = b.move?.id; if (id !== undefined ? id !== atk.id : !b.move) { atk.live = false; } }
    if (!atk.live) return close(atk);
    if (atk.group && shared.key === atk.group && shared.done) atk.done = true;
    const s = atk.shape;
    atk.a0.copy(atk.a1); atk.b0.copy(atk.b1);
    if (s.k === 'ring') { atk.ringR0 = atk.ringR; atk.ringR += (s.speed || 10) * dt; }
    sample(atk);

    if (atk.from === 'player') {
      if (b && !atk.done && !b.hidden && !b.invuln) { // soot cannot be cut
        let pick = null, pd = 0, pm = -1, kx = 0, ky = 0, kz = 0, dx = 0, dy = 0, dz = 0;
        for (const box of boxesOf(b)) {
          const d = dist(atk, box);
          if (d > 0) continue;
          const m = box.mul ?? PART[box.part] ?? 1;
          if (m > pm || (m === pm && d < pd)) { pick = box; pd = d; pm = m; kx = hitPos.x; ky = hitPos.y; kz = hitPos.z; dx = hitDir.x; dy = hitDir.y; dz = hitDir.z; }
        }
        if (pick) {
          hitPos.set(kx, ky, kz); hitDir.set(dx, dy, dz);
          atk.done = true; atk.hits++;
          const hit = strikeBoss(atk, pick.part || 'body', pick);
          atk.struck = hit; atk.onHit?.(hit.result, hit);
        }
      }
    } else if (p && !atk.done) {
      const d = dist(atk, cap);
      atk.near = Math.min(atk.near, d);
      let touch = d <= 0;
      if (!touch && ghost.on && rollT <= M().perfectWindow && !(atk.dodged)) { // he left the spot just in time: that counts
        const hx = hitPos.clone(), hd = hitDir.clone();
        if (dist(atk, ghost) <= 0) { finish(atk, 'perfect'); return; }
        hitPos.copy(hx); hitDir.copy(hd);
      }
      if (touch) {
        atk.pos = hitPos;
        const res = resultFor(atk), mine = res === 'hit' ? steelFor(atk) : null;
        if (mine) {
          atk.done = mine.done = mine.met = true; atk.hits++;
          if (atk.group && shared.key === atk.group) shared.done = true;
          const w = p.blade || p.sword; if (w?.base && w?.tip) hitPos.lerpVectors(w.base, w.tip, 0.6);
          clash(mine, atk);
        }
        else if (res === 'dodged') {
          // a blow you rolled through is over for you; only what stays (fire, a long charge) can still catch you standing up in it
          if (atk.shape.k === 'seg' || atk.shape.k === 'sphere' || atk.shape.k === 'ring' || atk.shape.k === 'wave' || atk.dur < 0.6) atk.done = true;
          if (!atk.dodged) { atk.dodged = true; strikePlayer(atk, 'dodged'); atk.onHit?.('dodged', null); }
        }
        else if (res === 'mercy') atk.done = true;
        else if (res !== 'none') finish(atk, res);
      }
    }
    if (!atk.live) return;
    atk.t += dt;
    if (atk.t >= atk.dur - 1e-6) { atk.live = false; close(atk); }
  }
  function finish(atk, res) {
    atk.done = true; atk.hits++;
    if (atk.group && shared.key === atk.group) shared.done = true;
    atk.melee = atk.move != null || atk.shape.k === 'seg';
    const hit = strikePlayer(atk, res);
    atk.struck = hit; atk.onHit?.(res, hit);
  }
  function close(atk) {
    if (atk.closed) return; atk.closed = true;
    if (atk.from === 'player') { if (!atk.hits) { note('whiff', { id: atk.id }); emit('player:whiff', { id: atk.id }); } return; }
    // it went past him by a hand's width and he never needed the roll: good footwork is worth noticing
    if (!atk.hits && !atk.done && !atk.dodged && atk.near > 0 && atk.near < 0.55 && (atk.shape.k === 'seg' || atk.shape.k === 'sphere') && recentHitT > 1) {
      note('graze', { move: atk.id, near: atk.near }); emit('player:graze', { moveId: atk.id, near: atk.near });
    }
  }

  function vitals(p, b, dt) {
    mercyT = Math.max(0, mercyT - dt); recentHitT += dt;
    api.buffT = Math.max(0, api.buffT - dt); api.counterT = Math.max(0, api.counterT - dt);
    fallT += dt;
    // the streak (his song, note by note) lasts until he hits you; only the extra harm to his stance needs deflects in quick succession
    if (chainT > 0) chainT -= dt;
    if (p) {
      const top = p.maxStamina || T.player.stamina;
      if (api.godStamina) p.stamina = top;
      else if (regenWait > 0) regenWait -= dt;
      else if (p.stamina < top) p.stamina = Math.min(top, p.stamina + T.player.staminaRegen * (guardUp(p) ? T.player.regenGuardMul : 1) * dt);
    }
    if (b) {
      if (restT > 0) restT -= dt;
      if (staggerT > 0) { if (!(p?.invulnerable) && (staggerT -= dt) <= 0) endStagger('time'); }
      else if (poiseWait > 0) poiseWait -= dt;
      else { const top = b.maxPoise || T.boss.posture; if (b.poise < top) b.poise = Math.min(top, b.poise + T.boss.postureRegen * dt); }
      // he can be hurt again as soon as he fights on in his second shape
      if (invulnBoss && b.phase >= 2 && G.state === 'fight' && b.move) invulnBoss = false;
    }
  }

  // a fall caught with a roll puts you back in the fight at once, so the grace period ends with it
  G.bus?.on?.('player:tech', () => { mercyT = Math.min(mercyT, 0.3); });

  const api = {
    active, events, segSeg,
    staggered: false, buffT: 0, counterT: 0, deflectChain: 0, godStamina: false,
    attack, bossHit, swing, hitPlayer, hitBoss,
    get mercy() { return mercyT; }, get bossInvulnerable() { return invulnBoss; }, set bossInvulnerable(v) { invulnBoss = !!v; },
    get staggerLeft() { return staggerT; },
    /** How long before a hit the guard may go up and still turn it away, right now. */
    get deflectWindow() { return M().deflectWindow * M().deflectSpam[spam]; },

    // ---------- stamina and cocoa ----------
    /** Pay for an action. Any stamina at all is enough; what is missing makes the breath come back later. */
    spend(cost) {
      const p = P(); if (!p) return false;
      if (api.godStamina) return true;
      if (p.stamina <= 0.5) { emit('player:exhausted', {}); return false; }
      const debt = Math.max(0, cost - p.stamina);
      p.stamina = Math.max(0, p.stamina - cost);
      regenWait = p.stamina <= 0 ? T.player.staminaDelayEmpty + (debt / T.player.staminaRegen) * 0.5 : T.player.staminaDelay;
      return true;
    },
    /** Running costs by the second. false = out of breath. */
    drain(n) {
      const p = P(); if (!p) return false;
      if (api.godStamina) return true;
      p.stamina = Math.max(0, p.stamina - n); regenWait = Math.max(regenWait, p.stamina <= 0 ? T.player.staminaDelayEmpty : 0.25);
      if (p.stamina <= 0) emit('player:exhausted', {});
      return p.stamina > 0;
    },
    drink() {
      const p = P(); if (!p || playerDead || !(p.flasks > 0)) return false;
      if (!(G.practice && T.practice?.flasks === Infinity)) p.flasks--;
      const was = p.hp; p.hp = Math.min(p.maxHp || T.player.hp, p.hp + T.player.heal.amount);
      note('heal', { hp: p.hp }); emit('player:heal', { amount: p.hp - was, hp: p.hp, flasks: p.flasks, pos: p.pos });
      return true;
    },

    // ---------- the stab at a kneeling giant ----------
    canRiposte() {
      const p = P(), b = B();
      if (!p || !b || !(staggerT > 0.25) || bossDead) return false;
      toSrc.set(b.pos.x - p.pos.x, 0, b.pos.z - p.pos.z);
      const d = toSrc.length(); if (d > (T.player.moves.riposte?.range ?? 3.4) + 0.2) return false;
      return d < 0.5 || fwd(p, face).dot(toSrc.divideScalar(d)) > 0.2;
    },
    riposteHit(o = {}) {
      const b = B(), p = P(); if (!b || !p) return null;
      hitPos.copy(p.sword?.tip || b.lockPoint || b.pos); hitDir.copy(fwd(p, face));
      const hit = strikeBoss({ from: 'player', id: 'riposte', kind: 'riposte', dmg: o.dmg ?? T.player.moves.riposte.dmg, posture: 0, heavy: true, crit: true }, 'body', null);
      if (hit.result === 'riposte') { emit('boss:riposte', { dmg: hit.dmg, pos: hit.pos, dir: hit.dir }); endStagger('riposte'); }
      return hit;
    },
    /** He stands again: from here on his stance can be worn down anew. */
    staggerDone() { if (staggerT > 0) endStagger('time'); restT = 0; const b = B(); if (b) b.staggered = false; },
    /** He goes down on one knee, whatever the reason (a falling column, thin ice). sec: how long, else as usual. True if it worked. */
    breakPoise(by = 'script', sec = 0) { const b = B(); if (!b || staggerT > 0) return false; poiseDamage(1e6, b.lockPoint || b.pos, by, sec); return staggerT > 0; },
    phaseDone() {
      invulnBoss = false; poiseWait = 0; const b = B();
      if (b) b.poise = b.poiseMax = b.maxPoise = T.boss.postureP2 ?? T.boss.posture;
    },
    cancel(from) { for (const a of active) if (!from || a.from === from) a.live = false; },

    fixed(dt) {
      const p = P(), b = B();
      if (p?.pos) trackPlayer(p, dt);
      vitals(p, b, dt);
      if (!p?.pos) return;
      if (active.length > 1) clashes();
      for (let i = 0; i < active.length; i++) { const a = active[i]; if (a) run(a, dt); }
      for (let i = active.length - 1; i >= 0; i--) if (!active[i].live) { close(active[i]); active.splice(i, 1); }
    },

    reset() {
      active.length = 0; shared.key = ''; shared.inst = null; shared.done = false; mercyT = regenWait = poiseWait = staggerT = restT = 0; invulnBoss = playerDead = bossDead = false;
      rollT = prevRollT = guardT = prevGuardT = sinceGuard = 99; wasRoll = wasGuard = false; spam = 0; ghost.on = false; chainT = 0; recentHitT = 9; fall = null; fallT = 99;
      api.staggered = false; api.buffT = api.counterT = 0; api.deflectChain = 0;
      const p = P(), b = B();
      if (p) { p.maxHp = p.hp = T.player.hp; p.maxStamina = p.stamina = T.player.stamina; p.flasks = T.player.heal.flasks; p.pos && lastPos.copy(p.pos); }
      if (b) { b.maxHp = b.hp = T.boss.hp; b.poiseMax = b.maxPoise = b.poise = T.boss.posture; b.staggered = false; b.wounds = { body: 0, head: 0, legs: 0, arms: 0 }; }
    },
  };
  return api;
}
