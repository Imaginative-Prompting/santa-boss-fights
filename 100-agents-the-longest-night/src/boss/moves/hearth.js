// Phase 2: he comes through the fire. The hearth you came in by has been burning since the coal; it is a chimney, and
// chimneys are how he travels. A finger to the nose, he is soot, the soot runs to the fireplace; the fire sinks, a figure
// grows in it, then it roars and he strides out with the staff already swinging.
//   hearth_door   when you settle down beside it (once a fight for certain, later by the dice), and whenever you try to leave by it (world/gate.js)
// Times are seconds inside the clip of the same name (src/anim/clips/boss_hearth.js).
import * as THREE from 'three';
import { G } from '../../core/game.js';
import { GATE } from '../../world/layout.js';

const P = new THREE.Vector3(), D = new THREE.Vector3(), from = new THREE.Vector3(), done = new Set();
const MOUTH = new THREE.Vector3(GATE.x, 0, GATE.z - 1.1);            // he stands in the opening here
const GONE = 0.60, OUT = 1.74, HIT = 2.46, FAR = 25.6;
const FIRST = 60;                                                    // stand by the hearth and he answers it soon, once; later it is one move of many
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const cue = (t, at, key, fn) => { if (t >= at && !done.has(key)) { done.add(key); fn(); } };
const snd = (name, pos, gain = 1, rate = 1) => G.audio?.play?.(name, { pos: pos ? { x: pos.x, y: pos.y, z: pos.z } : undefined, gain, rate });
const fade = (v) => G.bossMaterials?.set?.({ dissolve: v });

let line = null, spoken = false, first = true, rate = 1, last = -99;
import('../../text.js').then((m) => { line = m.line; }).catch(() => {});

function speak() {
  if (spoken) return;
  spoken = true;
  let l = null; try { l = line?.('hearth', { phase: 2 }); } catch { /* the words are optional */ }
  G.bus.emit('boss:say', l?.text ? { ...l, key: 'hearth' } : { text: 'They always left a fire burning for me.', voice: 'fire', key: 'hearth' });
}

/** He may stand outside the ring only while he comes out of the hearth; afterwards the ring closes round him softly. */
function letBackIn() {
  const b = G.boss; if (!b?.pos || b.move?.id === row.id) return;
  const r = Math.hypot(b.pos.x, b.pos.z);
  if (r <= 22.02) { b.maxR = null; return; }
  b.maxR = r - 0.045; b.stepBy?.(0, 0, true);
  G.after?.(1 / 60, letBackIn);
}

function whole(b) {
  fade(0);
  if (b) { b.hidden = false; b.invuln = false; b.solid = true; b.pos.y = 0; }
}
G.bus.on('reset', () => { spoken = false; first = true; last = -99; row.start.weight = FIRST; if (G.boss) G.boss.maxR = null; });

const near = (c) => {
  const p = G.player?.pos, b = c.boss?.pos; if (!p || !b || !G.gate?.omen || G.time - last < 42) return false;      // never twice in a row, whoever called him
  const d = Math.hypot(p.x - MOUTH.x, p.z - MOUTH.z);                 // as far as two strides and the staff reach, no further
  return d > 2.6 && d < 10 && Math.hypot(b.x - GATE.x, b.z - GATE.z) > 4.5;     // he follows you there, so 'far away' would be never
};

const row = {
  id: 'hearth_door', name: 'Through the Fire', keepLock: true, clip: 'hearth_door', phase: [2], dur: 3.55, windup: HIT, maxR: FAR,
  hits: [{ t0: HIT, t1: HIT + 0.20, shape: 'crozier', dmg: 28, posture: 20, weight: 'heavy', parry: true, block: true, dodge: 'roll' }],
  root: [
    { t0: OUT + 0.06, t1: OUT + 0.40, fwd: (c) => clamp(c.dist - 2.9, 0.4, 2.6) },   // up to a staff's length, never past you
    { t0: HIT - 0.26, t1: HIT + 0.10, fwd: (c) => clamp(c.dist - 2.7, 0, 2.8) },
  ],
  track: [{ t0: 0, t1: 0.4, rate: 160 }, { t0: OUT, t1: HIT - 0.22, rate: 200 }],
  start: { phase: [2], range: [3, 26], arc: 180, weight: FIRST, cooldown: 42, when: near },
  tags: ['gapclose', 'healpunish'],
  on: {
    start(c, m) { done.clear(); last = G.time; rate = m?.speed || 1; from.copy(c.boss.pos); c.boss.maxR = FAR; row.start.weight = first ? 4 : 2.5; first = false; },
    update(c, t) {
      const b = c.boss;
      cue(t, 0.24, 'nose', () => {
        const h = b.headPoint || b.lockPoint;
        P.set(h.x + Math.sin(b.yaw) * 0.55, h.y + 0.05, h.z + Math.cos(b.yaw) * 0.55);
        G.fx?.burst?.('embers', P, { n: 9, speed: 1.4, size: 0.8 }); G.lights?.flash?.(P, 0xff8a3a, 26, 0.35, 6); snd('hitEmber', P, 0.5);
      });
      cue(t, 0.42, 'vanish', () => { b.invuln = true; snd('sootVanish', b.pos); G.soot?.vanish?.(b.pos, { h: 4.3, dur: GONE - 0.42 }); });
      if (t < GONE) { fade(smooth(0.42, GONE, t)); return; }
      cue(t, GONE, 'gone', () => {
        b.hidden = true; b.solid = false; from.copy(b.pos);
        G.gate?.omen?.((OUT - GONE) / rate); snd('chimneyRumble', MOUTH, 1.1);
        G.soot?.dash?.(b.pos, MOUTH, 0.5);
      });
      if (t < OUT) {                                        // the soot runs to the hearth, and the camera's lock goes with it
        const k = smooth(GONE, GONE + 0.5, t);
        D.set(MOUTH.x - from.x, 0, MOUTH.z - from.z);
        P.set(from.x + D.x * k, 0.5, from.z + D.z * k);
        if (k < 1) { G.trails?.point?.('soot_dash', P, 1.3, { style: 'soot' }); if (Math.hypot(P.x, P.z) < 23.5) G.snow?.stamp?.(P.x, P.z, 0.5, 0.05); }
        b.pos.set(P.x, 0, P.z);
        cue(t, OUT - 0.62, 'word', speak);
        return;
      }
      cue(t, OUT, 'out', () => {
        const p = G.player?.pos || from;
        b.teleport(MOUTH.x, MOUTH.z, Math.atan2(p.x - MOUTH.x, p.z - MOUTH.z));
        b.hidden = false; b.solid = true;
        G.gate?.burst?.(); snd('sootAppear', b.pos, 1.1); snd('fireSlam', b.pos);
        G.fire?.burst?.(P.set(MOUTH.x, 1.8, MOUTH.z - 0.6), 1);
        G.bus.emit('impact', { pos: MOUTH.clone(), r: 3.4, power: 0.75, kind: 'body' });
        G.cam?.shake?.(0.4, 0.5); G.input?.rumble?.('boom');
      });
      if (!done.has('whole')) fade(1 - smooth(OUT, OUT + 0.24, t));
      cue(t, OUT + 0.24, 'whole', () => { fade(0); b.invuln = false; });
    },
    end(c) { whole(c.boss); letBackIn(); },
  },
};

export default [row];
