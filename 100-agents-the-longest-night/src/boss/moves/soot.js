// Phase 2: he travels by chimney. A finger laid to the nose, a nod, and he is soot.
//   soot_step       behind you. His answer to drinking and running
//   chimney_dive    straight up, and down again on the spot that has been following you
//   three_chimneys  three chimneys break out of the snow, one of them has a fire in it. Strike that one first and he is stuck
//   chimney_stuck   what you get for looking closely
// Times are seconds inside the clip of the same name (src/anim/clips/boss_soot.js).
import * as THREE from 'three';
import { G } from '../../core/game.js';

const P = new THREE.Vector3(), Q = new THREE.Vector3(), D = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// memory of the move that is running
const S = {
  done: new Set(), to: new THREE.Vector3(), mark: new THREE.Vector3(), from: new THREE.Vector3(), land: new THREE.Vector3(),
  chim: [], real: null, swing: 0, struck: -1, wrong: 0, handover: false, asked: 0, marked: false, print: 0,
};
let swings = 0, cutsUntil = 0;
G.bus.on('player:swing', (e) => { swings++; cutsUntil = G.time + (e?.dur || 0.12) + 0.03; });
G.bus.on('reset', () => { clean(null, true); S.asked = 0; });

const cue = (t, at, key, fn) => { if (t >= at && !S.done.has(key)) { S.done.add(key); fn(); } };
const snd = (name, pos, gain = 1, rate = 1) => G.audio?.play?.(name, { pos: pos ? { x: pos.x, y: pos.y, z: pos.z } : undefined, gain, rate });
const say = (text, voice = 'calm') => G.bus.emit('boss:say', { text, voice });
const fade = (v) => G.bossMaterials?.set?.({ dissolve: v });
const player = () => G.player?.pos || P.set(0, 0, 0);

function inside(v, r = 20.5) { const l = Math.hypot(v.x, v.z); if (l > r) { v.x *= r / l; v.z *= r / l; } return v; }
const faceTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

function begin(c) {
  S.done.clear(); S.handover = false; S.wrong = 0; S.struck = swings; S.marked = false; S.print = 0;
  c.boss.solid = true;
}

/** Whatever happens to the move, he is whole and solid again afterwards. */
function clean(b, all) {
  fade(0);
  if (b) { b.hidden = false; b.invuln = false; b.solid = true; b.pos.y = 0; }
  if (S.marked) { G.chimneys?.unmark?.(0, all ? 0 : 0.6); S.marked = false; }
  if (all) { S.chim.length = 0; S.real = null; }
}

// ---------------------------------------------------------------- going and coming
function nose(c) {                                        // the tell: a small light where the finger touches
  const h = c.boss.headPoint || c.boss.lockPoint;
  P.set(h.x + Math.sin(c.boss.yaw) * 0.55, h.y + 0.05, h.z + Math.cos(c.boss.yaw) * 0.55);
  G.fx?.burst?.('embers', P, { n: 9, speed: 1.4, size: 0.8 });
  G.lights?.flash?.(P, 0xff8a3a, 26, 0.35, 6);
  snd('hitEmber', P, 0.5);                                // not the red warning: what follows may well be turned aside
}

function goUp(c, t, t0, t1, up) {                         // he falls apart from the feet up
  const b = c.boss;
  cue(t, t0, 'vanish', () => {
    b.invuln = true;
    snd('sootVanish', b.pos);
    if (up && G.soot?.rise) G.soot.rise(b.pos, 0.7);
    if (G.soot?.vanish) G.soot.vanish(b.pos, { h: 4.3, dur: t1 - t0 });
    else G.fx?.burst?.('soot', P.set(b.pos.x, 1.8, b.pos.z), { n: 40, speed: 3, size: 1.4 });
  });
  if (!S.done.has('gone')) fade(smooth(t0, t1, t));
  cue(t, t1, 'gone', () => {
    b.hidden = true; b.solid = false;
    if (!G.soot) G.fx?.burst?.('embers', P.set(b.pos.x, 2.4, b.pos.z), { n: 26, speed: 4 });
    G.snow?.stamp?.(b.pos.x, b.pos.z, 1.2, 0.1);
  });
}

function comeBack(c, t, t0, dur) {
  if (t >= t0 && !S.done.has('whole')) fade(1 - smooth(t0, t0 + dur, t));
  cue(t, t0 + dur, 'whole', () => { fade(0); c.boss.invuln = false; });
}

// A free place at the player's back, to one side of the lens: you see him step out of it at the edge of the picture.
function behindPlayer(out, dist) {
  const p = player(), look = G.cam?.yaw ?? G.player?.yaw ?? 0, first = S.side || 1;
  for (const a of [1.75, -1.75, 1.45, -1.45, 2.05, -2.05, 1.1, -1.1, 0.6, -0.6]) {
    const w = look - a * first;
    out.set(p.x + Math.sin(w) * dist, 0, p.z + Math.cos(w) * dist);
    if (Math.hypot(out.x, out.z) < 21) return out;
  }
  return inside(out);
}

function impact(pos, r, power, kind) {
  G.bus.emit('impact', { pos: pos.clone(), r, power, kind });
  G.lights?.flash?.(P.set(pos.x, 1.6, pos.z), 0xff6a1e, 190 * power, 0.55, 16);
}

// ---------------------------------------------------------------- the three chimneys
/** Three places in a wide arc ahead of you, all of them on the screen, inside the ring and never on top of you. */
function placeChimneys() {
  const p = player(), look = G.cam?.yaw ?? G.player?.yaw ?? 0;
  let best = look, R = 6.6, found = false;
  const at = (dir, k, r, out) => out.set(p.x + Math.sin(dir + (k - 1) * 1.02) * r, 0, p.z + Math.cos(dir + (k - 1) * 1.02) * r);
  for (const r of [6.6, 5.8, 5.0]) {                     // straight ahead if there is room, else turned as little as possible
    for (let i = 0; i < 19 && !found; i++) {
      const dir = look + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35;
      if ([0, 1, 2].every((k) => Math.hypot(at(dir, k, r, Q).x, Q.z) < 21.5)) { best = dir; R = r; found = true; }
    }
    if (found) break;
  }
  const real = Math.floor(G.rng() * 3) % 3;
  S.chim.length = 0;
  for (let k = 0; k < 3; k++) {
    at(best, k, R + (k === 1 ? 0.7 : 0), Q);
    const c = G.chimneys?.spawn?.(Q.x, Q.z, { yaw: Math.atan2(p.x - Q.x, p.z - Q.z) + (k - 1) * 0.16, real: k === real, delay: k * 0.11 });
    if (c) S.chim.push(c);
  }
  S.real = S.chim[real] || null;
  G.cam?.focus?.({ dist: 2.2, fov: 6, dur: 3.0 });        // a step back, so that all three fit
}

/** Your blade against the bricks. */
function strikeChimney(c) {
  if (S.struck === swings || !G.chimneys?.struck) return false;
  if (G.time > cutsUntil) return false;                     // only while the blade really cuts
  const hit = G.chimneys.struck();
  if (!hit || !S.chim.includes(hit) || hit.state === 'stump') return false;
  S.struck = swings;
  const p = player(); D.set(hit.x - p.x, 0, hit.z - p.z).normalize();
  if (hit === S.real) {
    G.chimneys.blast(hit, { dir: D, power: 1.15, keep: 4 });
    G.hitstop?.(0.12); G.slowmo?.(0.35, 0.5);
    snd('brickSmash', P.set(hit.x, 1.6, hit.z)); snd('perfectDodge', null, 0.7);
    G.lights?.flash?.(P, 0xffb45a, 160, 0.6, 14);
    G.cam?.focus?.({ dist: -0.7, fov: -5, dur: 1.0 });
    G.bus.emit('chimney:right', { pos: P.clone() });       // his list writes it down
    S.handover = true;
    c.boss.start('chimney_stuck');
    return true;
  }
  S.wrong++;
  P.set(hit.x, 1.5, hit.z);
  G.chimneys.burst(hit, { power: 1 });
  if (G.magic?.explode) G.magic.explode(P, { kind: 'coal', r: 2.6, power: 0.8 }); else G.fire?.burst?.(P, 0.8);
  snd('coalExplode', P);
  G.combat?.hitPlayer?.({ id: 'three_chimneys', dmg: 12, weight: 'light', pos: P.clone(), dir: D.clone().negate(), deflectable: false, blockable: true, fire: true });
  G.list?.note?.('guess');
  G.bus.emit('chimney:wrong', { pos: P.clone() });
  if (S.wrong === 1) say('No.');
  return false;
}

const UP = 3.61, DOWN = UP + 0.60;                       // three chimneys: he breaks out / lands. Time enough to look, run and strike
const RING = 2.96;                                        // when the fire leaves the place where he came down

export default [
  // --------------------------------------------------------------------------------------------
  {
    id: 'soot_step', name: 'A Finger to His Nose', clip: 'soot_step', phase: [2], dur: 2.75, windup: 1.66,
    hits: [
      { t0: 1.66, t1: 1.86, shape: 'crozier', dmg: 26, posture: 18, weight: 'heavy', parry: true, block: true, dodge: 'roll' },
    ],
    root: [{ t0: 1.50, t1: 1.76, fwd: (c) => clamp(c.dist - 2.4, 0.2, 2.2) }],
    track: [{ t0: 0, t1: 0.4, rate: 160 }, { t0: 0.98, t1: 1.44, rate: 210 }],
    start: { phase: [2], range: [4.5, 26], arc: 180, weight: 5, cooldown: 9 },
    tags: ['healpunish', 'gapclose'],
    chain: [{ to: 'cz_sweep2', at: 2.35, p: 0.35, when: (c) => c.dist < 5 && !c.behind }],
    on: {
      start(c) { begin(c); S.from.copy(c.boss.pos); S.side = G.rng() < 0.5 ? -1 : 1; },
      update(c, t, dt) {
        const b = c.boss;
        cue(t, 0.24, 'nose', () => nose(c));
        goUp(c, t, 0.42, 0.60, false);
        if (t >= 0.60 && t < 0.98) {                     // the soot runs round you, low over the snow: you can see where to
          if (t < 0.84) behindPlayer(S.to, 3.3);
          const p = player();
          D.set(S.to.x - S.from.x, 0, S.to.z - S.from.z).normalize();
          const bulge = 2.4 * (Math.sign((S.to.x - p.x) * D.z - (S.to.z - p.z) * D.x) || 1);
          cue(t, 0.60, 'dash', () => { S.from.copy(b.pos); G.soot?.dash?.(b.pos, S.to, 0.36, { side: bulge }); });
          const k = smooth(0.60, 0.97, t), side = bulge * Math.sin(k * Math.PI);
          P.lerpVectors(S.from, S.to, k); P.x += D.z * side; P.z -= D.x * side; P.y = 0.5;
          G.trails?.point?.('soot_dash', P, 1.3, { style: 'soot' });
          if (t >= S.print) { S.print = t + 0.03; if (Math.hypot(P.x - p.x, P.z - p.z) < 14) G.snow?.stamp?.(P.x, P.z, 0.5, 0.05); }   // same track at any frame rate
          b.pos.set(P.x, 0, P.z);                        // the camera's lock goes along with it
        }
        cue(t, 0.98, 'appear', () => {
          b.teleport(S.to.x, S.to.z, faceTo(S.to, player()));
          b.hidden = false; b.solid = true;
          snd('sootAppear', b.pos, 1.1);
          G.soot?.appear?.(b.pos, { h: 4.3, r: 1.4 });
        });
        comeBack(c, t, 0.98, 0.26);
      },
      end(c) { clean(c.boss); },
    },
  },

  // --------------------------------------------------------------------------------------------
  {
    id: 'chimney_dive', name: 'Up the Chimney He Rose', clip: 'chimney_dive', phase: [2], dur: 4.3, windup: 2.52,
    hits: [
      { t0: 2.52, t1: 2.64, shape: { k: 'disc', off: [0, 0, 0.8], r: 3.1, h: 2.4 }, dmg: 38, posture: 30, weight: 'launch', parry: false, block: false, dodge: 'far', once: 'dive' },
      { t0: RING, t1: RING + 1.0, shape: { k: 'ring', off: [0, 0, 0.8], r0: 1.6, r1: 10.5, speed: 9.5, w: 0.7, h: 0.9 }, dmg: 18, posture: 12, weight: 'heavy', parry: false, block: true, dodge: 'roll', once: 'dive', fire: true },   // half a beat after the blow: time for a second roll
    ],
    root: [], track: [{ t0: 0, t1: 0.45, rate: 160 }],
    start: { phase: [2], range: [2.5, 26], arc: 180, weight: 5, cooldown: 14 },
    tags: ['rollcatch', 'slow', 'zone'], open: [2.75, 4.2],
    on: {
      start(c) { begin(c); },
      update(c, t, dt) {
        const b = c.boss, p = player();
        cue(t, 0.30, 'nose', () => nose(c));
        goUp(c, t, 0.58, 0.80, true);
        if (t < 0.80) return;

        // the spot follows you, a little slower than you can run ...
        cue(t, 0.86, 'mark', () => { S.mark.set(b.pos.x + (p.x - b.pos.x) * 0.55, 0, b.pos.z + (p.z - b.pos.z) * 0.55); S.marked = true; snd('chimneyRumble', S.mark, 0.9); });
        if (t >= 0.86 && t < 2.05) {
          D.set(p.x - S.mark.x, 0, p.z - S.mark.z);
          const d = D.length(), v = Math.min(d * 6.5, t < 1.2 ? 24 : 6.6);
          if (d > 1e-3) S.mark.addScaledVector(D, (v * dt) / d);
          inside(S.mark, 21);
          b.pos.set(S.mark.x, 0, S.mark.z);
        }
        cue(t, 1.02, 'fall', () => snd('chimneyDive', S.mark));       // its blow is at 1.5 s
        cue(t, 2.05, 'lock', () => {                                    // ... and stops. Now you go
          b.teleport(S.mark.x, S.mark.z, faceTo(S.mark, p));
          snd('tellRed', S.mark, 0.9);
          G.input?.rumble?.(0.15, 0.5, 120);
        });
        if (t < 2.52) G.chimneys?.mark?.(0, S.mark.x + Math.sin(b.yaw) * 0.8 * smooth(2.05, 2.2, t), S.mark.z + Math.cos(b.yaw) * 0.8 * smooth(2.05, 2.2, t), 3.5, 0.12 + 0.88 * smooth(0.86, 2.5, t), smooth(2.03, 2.16, t));

        cue(t, 1.30, 'above', () => G.soot?.dive?.(S.mark, 1.22, { follow: () => S.mark }));      // soot sifts down on the spot: look up
        if (t >= 2.26 && t < 2.52) {
          cue(t, 2.26, 'seen', () => { b.hidden = false; fade(0); });
          const k = (t - 2.26) / 0.26; b.pos.y = 24 * (1 - k * k) * (1 - k * 0.15);
        }
        cue(t, 2.52, 'land', () => {
          b.pos.y = 0; b.solid = true; b.invuln = false; S.done.add('whole');
          S.land.set(b.pos.x + Math.sin(b.yaw) * 0.8, 0, b.pos.z + Math.cos(b.yaw) * 0.8);
          impact(S.land, 3.2, 1, 'dive');
          snd('chimneyImpact', S.land);
          G.soot?.land?.(S.land, 3.2);
          G.magic?.explode?.(P.set(S.land.x, 0.4, S.land.z), { kind: 'coal', r: 3.1, power: 1 });
        });
        cue(t, RING, 'ring', () => {                        // with the blow of the same moment, never without it
          G.fire?.ring?.({ pos: S.land.clone(), r0: 1.6, r1: 10.5, speed: 9.5, h: 1.1 });
          snd('fireSwing', S.land);
          G.chimneys?.unmark?.(0, 2.8); S.marked = false;     // the cracks stay lit until it goes
        });
        cue(t, 3.62, 'pull', () => { G.fx?.burst?.('ice', S.land, { n: 14, speed: 4 }); snd('ironRing', S.land, 0.6); });
      },
      end(c) { clean(c.boss); },
    },
  },

  // --------------------------------------------------------------------------------------------
  {
    id: 'three_chimneys', name: 'Three Chimneys', clip: 'three_chimneys', phase: [2], dur: 5.95, windup: DOWN,
    hits: [
      { t0: DOWN, t1: DOWN + 0.22, shape: 'crozier', dmg: 32, posture: 24, weight: 'heavy', parry: true, block: true, dodge: 'roll' },
    ],
    root: [], track: [{ t0: 0, t1: 0.45, rate: 160 }],
    start: { phase: [2], range: [0, 26], arc: 180, weight: 3, cooldown: 34 },
    tags: ['zone', 'slow'], open: [4.6, 5.85],
    on: {
      start(c) { begin(c); S.chim.length = 0; S.real = null; S.asked++; },
      update(c, t, dt) {
        const b = c.boss;
        cue(t, 0.16, 'word', () => { if (S.asked === 1) say('Which one?'); });
        cue(t, 0.30, 'nose', () => nose(c));
        goUp(c, t, 0.58, 0.80, true);
        cue(t, 0.84, 'chimneys', placeChimneys);
        if (!S.real) return;
        if (t >= 0.84 && t < UP - 0.06) { b.pos.x += (S.real.x * 0.35 + player().x * 0.65 - b.pos.x) * Math.min(1, dt * 3); b.pos.z += (S.real.z * 0.35 + player().z * 0.65 - b.pos.z) * Math.min(1, dt * 3); }

        // all three smoke. One of them has a fire in it, and somebody large
        cue(t, 1.52, 'glow', () => { for (const k of S.chim) G.chimneys.glow(k, k === S.real ? 1.7 : 0.1); });
        for (const [at, key] of [[1.72, 'r1'], [2.34, 'r2'], [2.92, 'r3'], [3.34, 'r4']]) cue(t, at, key, () => {
          S.real.shake = 0.05 + (at - 1.5) * 0.04;
          P.set(S.real.x, (G.chimneys?.TOP ?? 3.6) - 0.1, S.real.z);
          snd('hitStone', P, 0.7, 0.55); G.soot?.puff?.(P, 1.5, { heat: 1.2, n: 2 });
          if (key === 'r1' || key === 'r3') snd('voice.ho.quick', P, 0.9, 0.8);          // you can hear which one, too
          G.fx?.burst?.('embers', P, { n: 16, speed: 4 });
        });
        if (t > 1.3 && t < UP && strikeChimney(c)) return;

        cue(t, UP, 'erupt', () => {
          S.from.set(S.real.x, 0, S.real.z);
          b.teleport(S.from.x, S.from.z, faceTo(S.from, player()));
          b.hidden = false; b.invuln = true; fade(0); S.done.add('whole');
          if (S.real.state !== 'gone' && S.real.state !== 'none') G.chimneys.blast(S.real, { power: 1.1, keep: 5 });
          snd('sootAppear', S.from, 1.2); snd('brickSmash', S.from);
          G.soot?.appear?.(P.set(S.from.x, 2.6, S.from.z), { h: 3, r: 1.6 });
          G.lights?.flash?.(P, 0xff6a1e, 150, 0.6, 14);
          G.cam?.shake?.(0.5, 0.4);
        });
        if (t >= UP && t < DOWN) {                      // one leap out of it, down in front of you
          const p = player();
          if (t < DOWN - 0.24) {
            D.set(S.from.x - p.x, 0, S.from.z - p.z); const d = D.length() || 1;
            S.land.set(p.x + (D.x / d) * 2.9, 0, p.z + (D.z / d) * 2.9); inside(S.land, 21.5);
            b.yaw = faceTo(S.from, p);
          }
          const k = smooth(UP, DOWN, t) * 0.5 + ((t - UP) / (DOWN - UP)) * 0.5;
          b.pos.x = S.from.x + (S.land.x - S.from.x) * k; b.pos.z = S.from.z + (S.land.z - S.from.z) * k;
          b.pos.y = 2.2 * (1 - k) + 4.0 * 2.9 * k * (1 - k) * 0.55;
          G.trails?.point?.('soot_leap', P.set(b.pos.x, b.pos.y + 1.6, b.pos.z), 1.6, { style: 'soot' });
        }
        cue(t, DOWN, 'land', () => {
          b.pos.y = 0; b.solid = true; b.invuln = false;
          impact(b.pos, 2.4, 0.6, 'body');
        });
        cue(t, 4.70, 'over', () => { S.chim.forEach((k, i) => (k === S.real ? G.chimneys.burst(k, { power: 0.5 }) : G.chimneys.sink(k, i * 0.18))); });
      },
      end(c) {
        if (S.handover) { fade(0); return; }             // the stump and he belong to the next move now
        if (!S.done.has('over')) for (const k of S.chim) G.chimneys?.sink?.(k);
        clean(c.boss);
      },
    },
  },

  // --------------------------------------------------------------------------------------------
  {
    id: 'chimney_stuck', name: 'He Does Not Fit', clip: 'chimney_stuck', phase: [2], dur: 4.5, windup: 3.62, fade: 0,
    hits: [
      { t0: 3.62, t1: 3.76, shape: { k: 'disc', off: [0, 0, 0], r: 3.3, h: 2.2 }, dmg: 16, posture: 10, weight: 'heavy', parry: false, block: true, dodge: 'far' },
    ],
    root: [], track: [],
    start: { phase: [2], range: [0, 0], arc: 0, weight: 0, cooldown: 0 },
    tags: ['stuck'], open: [0.1, 3.4],
    on: {
      start(c) {
        S.done.clear(); S.handover = false;
        const b = c.boss, k = S.real;
        if (k) b.teleport(k.x, k.z, faceTo(k, player()));
        b.hidden = false; b.invuln = false; b.solid = false; b.pos.y = 0; fade(0);
        S.chim.forEach((o, i) => { if (o !== k) G.chimneys?.sink?.(o, 0.3 + i * 0.2); });
        if (k) G.chimneys?.glow?.(k, 0.5);
        b.stuck = true;
      },
      update(c, t) {
        const k = S.real, b = c.boss;
        P.set(b.pos.x, 1.3, b.pos.z);
        for (const [at, key] of [[0.30, 's1'], [1.18, 's2'], [2.26, 's3']]) cue(t, at, key, () => {
          if (k) k.shake = 0.06;
          snd('hitStone', P, 0.8, 0.6); G.soot?.puff?.(P, 1.4, { heat: 0.6, n: 2 }); G.fx?.burst?.('stone', P, { n: 8, speed: 3 });
          G.cam?.shake?.(0.15, 0.2);
        });
        cue(t, 3.10, 'word', () => say(S.asked > 1 ? 'Again.' : 'You looked.', 'stern'));
        cue(t, 3.40, 'warn', () => { if (k) { k.shake = 0.14; G.chimneys?.glow?.(k, 2.2); } snd('tellRed', P); });
        cue(t, 3.62, 'out', () => {
          b.stuck = false; b.solid = true;
          if (k) G.chimneys?.burst?.(k, { power: 1.35 });
          impact(b.pos, 3.3, 0.8, 'body'); snd('brickSmash', P);
          G.magic?.nova?.(P, { r: 3.6, dur: 0.45, kind: 'soot' });
        });
      },
      end(c) {
        c.boss.stuck = false;
        if (S.real && !S.done.has('out')) G.chimneys?.burst?.(S.real, { power: 0.8 });
        S.chim.length = 0; S.real = null;
        clean(c.boss);
      },
    },
  },
];
