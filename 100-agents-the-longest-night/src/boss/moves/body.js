// What he does when you stand too close, too long: the heel, the shoulder. And in phase 2: his breath.
// Short, readable, each one the answer to one habit. Times = time in the clip of the same name (src/anim/clips/boss_body.js).
import { G } from '../../core/game.js';

const at = (c, x, y, z) => {   // boss space -> world
  const s = Math.sin(c.boss.yaw), k = Math.cos(c.boss.yaw), p = c.boss.pos;
  return { x: p.x + x * k + z * s, y, z: p.z - x * s + z * k };
};

// run fn once, when the move passes `when`
const once = (c, t, dt, when, fn) => { if (t >= when && t - dt < when) fn(); };

// the breath: he turns his head from his right to his left, the fire goes with it
const BREATH = { t0: 1.02, t1: 2.34, from: -58, to: 58, r: 8.2, arc: 36 };
const breathYaw = (t) => {
  const k = Math.max(0, Math.min(1, (t - BREATH.t0) / (BREATH.t1 - BREATH.t0)));
  return BREATH.from + (BREATH.to - BREATH.from) * k;
};
const breathHits = [{   // one hit that travels with the fire: roll through it once, or stand where it has already been
  t0: BREATH.t0, t1: BREATH.t1,
  shape: { k: 'cone', off: [0, 0, 0.6], yaw: () => G.boss?.breath?.yaw ?? G.boss?.yaw ?? 0, arc: BREATH.arc, r: BREATH.r, h: 2.6 },
  dmg: 25, posture: 0, weight: 'heavy', parry: false, block: true, dodge: 'roll', fire: true, len: BREATH.r,
}];

export default [
  {
    // you hug his back: he looks over his shoulder first (that is the warning), then the heel
    id: 'bd_kick', name: 'The Mule', dur: 1.62, windup: 0.62,
    hits: [{
      t0: 0.62, t1: 0.76, shape: { k: 'box', off: [-0.3, 0, -1.2], hx: 0.9, hz: 0.95, h: 2.4, tied: true },
      dmg: 22, posture: 14, weight: 'launch', parry: true, block: true, dodge: 'roll', fromBehind: true,
    }],
    root: [{ t0: 0.52, t1: 0.68, fwd: -0.45 }, { t0: 0.86, t1: 1.25, fwd: 0.6 }],
    track: [],
    start: { phase: [1], range: [0, 2.9], arc: 180, minArc: 112, weight: 6, cooldown: 4.5 },
    tags: ['backguard'],
    on: {
      update(c, t, dt) {
        once(c, t, dt, 0.64, () => {
          const p = at(c, -0.36, 1.1, -2.2);
          G.fx?.burst?.('snow', { x: p.x, y: 0.2, z: p.z }, { n: 26, speed: 7, size: 0.9, dir: [-Math.sin(c.boss.yaw), 0.35, -Math.cos(c.boss.yaw)] });
        });
      },
    },
  },
  {
    // one swing too many: he simply takes it, and walks through you
    id: 'bd_shoulder', name: 'No More Pushing', dur: 1.85, windup: 0.60,
    hits: [{
      t0: 0.60, t1: 0.86, shape: { k: 'disc', off: [0.1, 0, 0.8], r: 1.2, h: 3.2 },
      dmg: 21, posture: 18, weight: 'launch', parry: false, block: true, dodge: 'roll',
    }],
    root: [{ t0: 0.50, t1: 0.88, fwd: 3.4 }],
    track: [{ t0: 0, t1: 0.42, rate: 215 }],
    armor: [0, 0.90],
    start: { phase: [1, 2], range: [0, 4.6], arc: 60, weight: 1.6, cooldown: 7 },
    tags: ['armor', 'frontguard', 'healpunish'],
    on: {
      start(c) { G.bus?.emit('boss:armor', { on: true, dur: 0.9 }); },
      update(c, t, dt) {
        once(c, t, dt, 0.62, () => {
          const p = at(c, 0, 0.2, 0.6);
          G.fx?.burst?.('snow', p, { n: 34, speed: 6, size: 1.1, dir: [Math.sin(c.boss.yaw), 0.3, Math.cos(c.boss.yaw)] });
        });
      },
    },
  },
  {
    // PHASE 2. He breathes in: chest, beard, eyes grow bright. Then fire, from his right to his left.
    // The answer is to go where the fire has already been, or through it with one roll. Behind him it is warm and safe.
    id: 'p2_breath', name: 'What Coal Is For', dur: 3.35, windup: BREATH.t0,
    hits: breathHits,
    root: [],
    track: [{ t0: 0, t1: 0.80, rate: 130 }],
    start: { phase: [2, 2], range: [1.5, 8.5], arc: 60, weight: 4, cooldown: 13 },
    tags: ['zone', 'frontguard', 'slow'],
    open: [2.45, 3.25],
    on: {
      start(c) {
        G.bus?.emit('boss:inhale', { dur: BREATH.t0 });
        c.boss.breath = { on: false, yaw: c.boss.yaw + (BREATH.from * Math.PI) / 180, k: 0 };
      },
      update(c, t, dt) {
        const b = c.boss.breath || (c.boss.breath = {});
        b.k = Math.min(1, t / BREATH.t0);
        b.on = t >= BREATH.t0 - 0.04 && t < BREATH.t1;
        b.yaw = c.boss.yaw + (breathYaw(t) * Math.PI) / 180;
        once(c, t, dt, BREATH.t0 - 0.05, () => {
          G.bus?.emit('boss:breath', { dur: BREATH.t1 - BREATH.t0, r: BREATH.r });
          const from = () => mouth(c), dir = () => {
            const y = c.boss.breath.yaw, d = 0.42;   // down at the ground some metres ahead
            return { x: Math.sin(y) * (1 - d * 0.25), y: -d, z: Math.cos(y) * (1 - d * 0.25) };
          };
          G.fire?.breath?.(from, dir, { dur: BREATH.t1 - BREATH.t0 + 0.05, len: BREATH.r + 0.6, spread: 0.32 });
        });
      },
      end(c) { if (c.boss.breath) { c.boss.breath.on = false; c.boss.breath.k = 0; } },
    },
  },
];

function mouth(c) {
  const h = c.boss.rig?.bone?.('head') || c.boss.anim?.bone?.('head');
  if (h?.p) {
    const y = c.boss.breath?.yaw ?? c.boss.yaw;
    return { x: h.p[0] + Math.sin(y) * 0.45, y: h.p[1] + 0.02, z: h.p[2] + Math.cos(y) * 0.45 };
  }
  return at(c, 0, 3.1, 0.9);
}
