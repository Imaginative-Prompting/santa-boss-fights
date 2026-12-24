// Phase 1 staff attacks: what he does, when it hurts, and what he makes of what you do.
// Times are seconds inside the clip of the same name (src/anim/clips/boss-crozier-p1.js);
// `node notes/bossclips/verify.mjs` checks that the hook really is where the hit windows say.
//
// The idea: every string has ONE moment where he looks at what you just did and picks the ending.
import { G } from '../../core/game.js';

const D = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mem = (c) => (c.boss.moveMem ||= {});
const cue = (c, t, at, key, fn) => { const m = mem(c); if (t >= at && !m[key]) { m[key] = true; fn(); } };

// a spot in his own space (x = his left, z = ahead of him) on the snow
const spot = (c, x, z, y = 0.05) => {
  const s = Math.sin(c.boss.yaw), k = Math.cos(c.boss.yaw), p = c.boss.pos;
  return { x: p.x + x * k + z * s, y, z: p.z - x * s + z * k };
};
const hookSpot = (c) => { const w = c.boss.crozier?.tip; return w ? { x: w.x, y: 0.05, z: w.z } : spot(c, -0.2, 4); };

// the hook bites into the ground: one message, and snow, light, sound, camera and wind all answer it
function strike(c, power, r) {
  const p = hookSpot(c), b = c.boss.crozier?.base;
  G.bus.emit('impact', { pos: p, r, power, kind: 'crozier' });
  if (b) G.snowfx?.slamLine?.(b, p, power * 0.8);
}

// the hook close above the snow tears it up
const last = { x: 0, z: 0, id: '', due: 0 }, at = { x: 0, y: 0, z: 0 }, vel = [0, 0];
function plough(c, dt, amount) {
  const w = c.boss.crozier?.tip; if (!w || !(dt > 0)) return;
  const id = c.boss.move?.id || '';
  if (last.id === id && w.y < 1.15) {
    const vx = (w.x - last.x) / dt, vz = (w.z - last.z) / dt, v = Math.hypot(vx, vz), k = v > 16 ? 16 / v : 1;
    last.due = Math.min(2, last.due + dt * 60);                 // sixty puffs a second at most, on every screen
    if (v > 1 && v < 160 && last.due > 0.98) { last.due = Math.max(0, last.due - 1); at.x = w.x; at.z = w.z; vel[0] = vx * k; vel[1] = vz * k; G.snowfx?.drag?.(at, vel, amount); }
  }
  last.x = w.x; last.z = w.z; last.id = id;
}

// end of the two sweeps: what are you doing right now?
function pickEnding(c) {
  if (c.boss.gentle?.()) return null;                          // the first minute of your first night: two strokes, no tricks
  if (c.healing) return 'cz_javelin';
  if (c.behind) return c.dist < 4.2 ? 'cz_spin' : null;
  if (c.dist > 6.4) return 'cz_javelin';
  // Already swinging at him? One bold cut is yours. Who never stops cutting is walked over.
  if (c.attacking && c.dist < 3.4) return c.rng() < (G.list?.active?.('greed') ? 0.9 : 0.25) ? 'bd_shoulder' : null;
  if (c.dist < 5.4) return c.rng() < 0.74 ? 'cz_third' : null;
  return null;                                                 // sometimes two strokes are just two strokes
}

// top of the held slam: rolled too early? Then he simply waits a little longer. (Not twice: he may already have let it hang.)
let hungAt = -9;
G.bus?.on?.('boss:held', () => { hungAt = G.time; });
function pickBreath(c) {
  if (c.behind && c.dist < 3.6) return 'cz_spin';
  return c.rolling && G.time - hungAt > 1.4 ? 'cz_slam_late' : null;
}

// was it your guard that sent his hook away?
let turnedAside = -9;
G.bus?.on?.('player:deflect', (e) => { if (e?.moveId === 'cz_hook') turnedAside = G.time; });
G.bus?.on?.('reset', () => { turnedAside = hungAt = -9; last.id = ''; });      // a new attempt starts its clock at zero

// one full turn to his right, fast in the middle (degrees at time t)
const TURN = [[0, 0], [.52, 0], [.66, -14], [.76, -62], [1.10, -338], [1.24, -360]];
function turnAt(t) {
  if (t <= TURN[0][0]) return 0;
  for (let i = 1; i < TURN.length; i++) if (t <= TURN[i][0]) { const [a, x] = TURN[i - 1], [b, y] = TURN[i]; return x + (y - x) * (t - a) / (b - a); }
  return -360;
}

// where his staff hand is while he turns (degrees from straight ahead, - = his right): it hurts when it passes you, not before
const armAt = (t) => -34 - 45 * clamp((t - 0.70) / 0.13, 0, 1);

// he steps up to striking distance and no further: you should see the swing, not his belt
const stepTo = (d, max) => (c) => clamp(c.dist - d, 0, max);

// the overhead blow is aimed: he steps so that the hook, not his boots, comes down on you
const reachFor = (c) => clamp(c.dist - 3.5, 0, 2.6);

const slamHits = (t) => [
  { t0: t - 0.05, t1: t + 0.09, shape: 'crozier', dmg: 34, posture: 0, weight: 'heavy', parry: false, block: true, dodge: 'side', once: 'slam' },
  { t0: t, t1: t + 0.13, shape: { k: 'disc', off: [-0.1, 0, 3.9], r: 1.85, h: 1.3 }, dmg: 26, posture: 0, weight: 'heavy', parry: false, block: true, dodge: 'side', once: 'slam' },
];

export default [
  {
    id: 'cz_sweep2', name: 'Two Strokes of the Pen', clip: 'cz_sweep2', dur: 3.0, windup: 0.80,
    hits: [
      { t0: 0.80, t1: 1.06, shape: 'crozier', dmg: 20, posture: 12, weight: 'light', parry: true, block: true, dodge: 'roll' },
      { t0: 1.66, t1: 1.92, shape: 'crozier', dmg: 22, posture: 14, weight: 'light', parry: true, block: true, dodge: 'roll' },
    ],
    root: [{ t0: 0.48, t1: 0.86, fwd: stepTo(2.8, 1.9) }, { t0: 1.34, t1: 1.72, fwd: stepTo(2.8, 1.7) }],
    track: [{ t0: 0.0, t1: 0.60, rate: 200 }, { t0: 1.10, t1: 1.46, rate: 170 }],
    start: { phase: [1, 2], range: [1.6, 5.4], arc: 70, weight: 10, cooldown: 3.0 },
    tags: ['rightcatch'],
    branch: [{ at: 2.10, pick: pickEnding }],
    on: { update(c, t, dt) { if ((t > 0.76 && t < 1.1) || (t > 1.62 && t < 1.96)) plough(c, dt, 1); } },
  },
  {
    // he turns his shoulder to you, staff over the left one; the second stroke rises from the snow
    id: 'cz_back2', name: 'The Other Cheek', clip: 'cz_back2', dur: 2.95, windup: 0.85,
    hits: [
      { t0: 0.85, t1: 1.11, shape: 'crozier', dmg: 22, posture: 14, weight: 'light', parry: true, block: true, dodge: 'roll' },
      { t0: 1.75, t1: 1.99, shape: 'crozier', dmg: 24, posture: 16, weight: 'light', parry: true, block: true, dodge: 'roll' },
    ],
    root: [{ t0: 0.54, t1: 0.92, fwd: stepTo(2.8, 1.9) }, { t0: 1.42, t1: 1.80, fwd: stepTo(2.8, 1.7) }],
    track: [{ t0: 0.0, t1: 0.64, rate: 200 }, { t0: 1.14, t1: 1.55, rate: 170 }],
    start: { phase: [1, 2], range: [1.6, 5.4], arc: 70, weight: 7, cooldown: 4.0 },
    tags: ['leftcatch'],
    on: { update(c, t, dt) { if ((t > 0.8 && t < 1.15) || (t > 1.70 && t < 1.95)) plough(c, dt, 1); } },
  },
  {
    // only ever follows the two sweeps: up, up ... and down much later than your thumb wants
    id: 'cz_third', name: 'And One for Last', clip: 'cz_third', dur: 2.6, windup: 1.02,
    hits: slamHits(1.02).map((h) => ({ ...h, dmg: h.dmg - 2 })),
    root: [{ t0: 0.62, t1: 0.98, fwd: reachFor }],
    track: [{ t0: 0.0, t1: 0.80, rate: 190 }],
    start: { phase: [1, 2], range: [0, 6], arc: 80, weight: 0, cooldown: 0 },
    tags: ['rollcatch', 'slow'],
    on: { update(c, t) { cue(c, t, 1.02, 'hit', () => strike(c, 0.85, 2.0)); } },
  },
  {
    id: 'cz_slam', name: 'The Held Breath', clip: 'cz_slam', dur: 3.1, windup: 1.34,
    hits: slamHits(1.34),
    root: [{ t0: 0.94, t1: 1.30, fwd: reachFor }],
    track: [{ t0: 0.0, t1: 1.12, rate: 180 }],
    start: { phase: [1, 2], range: [2.0, 6.4], arc: 60, weight: 8, cooldown: 6.0 },
    tags: ['rollcatch', 'slow'],
    branch: [{ at: 1.08, pick: pickBreath }],
    on: { update(c, t) { cue(c, t, 1.34, 'hit', () => strike(c, 1, 2.2)); } },
  },
  {
    id: 'cz_slam_late', name: 'The Held Breath, Held Longer', clip: 'cz_slam_late', dur: 2.6, windup: 0.78,
    hits: slamHits(0.78),
    root: [{ t0: 0.38, t1: 0.74, fwd: (c) => clamp(c.dist - 3.5, 0.3, 3.8) }],   // he comes down where you ended up
    track: [{ t0: 0.0, t1: 0.58, rate: 220 }],
    start: { phase: [1, 2], range: [2.4, 6.4], arc: 60, weight: 0, cooldown: 0 },
    tags: ['rollcatch', 'slow'],
    on: { update(c, t) { cue(c, t, 0.78, 'hit', () => strike(c, 1, 2.2)); } },
  },
  {
    // the hook goes out PAST you (that part is harmless) and comes back for you from behind: step aside, or roll toward him
    id: 'cz_hook', name: 'Come Here, Child', clip: 'cz_hook', dur: 2.9, windup: 1.42,
    hits: [
      { t0: 1.42, t1: 1.66, shape: 'crozier', r: 0.62, dmg: 14, posture: 8, weight: 'pull', parry: true, block: false, dodge: 'roll', knock: 'pull' },
    ],
    root: [{ t0: 0.70, t1: 1.02, fwd: stepTo(3.2, 1.3) }],
    track: [{ t0: 0.0, t1: 0.74, rate: 200 }],
    start: { phase: [1], range: [2.8, 7.0], arc: 45, weight: 9, cooldown: 11.0 },
    tags: ['gapclose', 'healpunish'],
    branch: [{ at: 1.64, pick: () => (G.time - turnedAside < 0.9 ? 'cz_hook_lost' : null) }],
    chain: [{ to: 'cz_stomp', at: 1.86, when: (c) => c.landed && c.dist < 4.2 }],
    on: {
      update(c, t, dt) {
        cue(c, t, 1.03, 'out', () => { const p = hookSpot(c); G.snowfx?.footPuff?.(p, 0.7); });
        if (t > 1.42 && t < 1.7) plough(c, dt, 1);
        // caught: you come along, and end up on your knees where his boot wants you
        const p = c.player;
        if (c.landed && t < 1.86 && p?.pos && p.hp > 0 && p.state !== 'roll' && p.state !== 'backstep') {
          const to = spot(c, -0.35, 1.95, 0), dx = to.x - p.pos.x, dz = to.z - p.pos.z, d = Math.hypot(dx, dz);
          const step = Math.min(d, 17 * dt);
          if (d > 0.02) { p.pos.x += dx / d * step; p.pos.z += dz / d * step; }
        }
      },
    },
  },
  {
    // you turned it aside while he was pulling with all his weight: he goes over backwards. Yours for two seconds
    id: 'cz_hook_lost', name: 'He Lost His Footing', clip: 'cz_hook_lost', dur: 3.0, windup: 0.86,
    hits: [], root: [], track: [{ t0: 2.3, t1: 2.9, rate: 90 }], open: [0.25, 2.5],
    start: { phase: [1], range: [0, 9], arc: 180, weight: 0, cooldown: 0 },
    tags: ['open'],
    on: {
      update(c, t) {
        cue(c, t, 0.87, 'knee', () => G.bus.emit('impact', { pos: spot(c, -0.45, -1.35), r: 1.1, power: 0.55, kind: 'body' }));
      },
    },
  },
  {
    // what the hook was for. Late enough that a player who wants out gets out
    id: 'cz_stomp', name: 'Stay', clip: 'cz_stomp', dur: 1.9, windup: 0.74,
    hits: [
      { t0: 0.74, t1: 0.88, shape: { k: 'disc', off: [-0.38, 0, 1.45], r: 1.6, h: 1.4 }, dmg: 24, posture: 0, weight: 'heavy', parry: false, block: true, dodge: 'roll' },
    ],
    root: [{ t0: 0.40, t1: 0.74, fwd: 0.5 }],
    track: [{ t0: 0.0, t1: 0.54, rate: 170 }],
    start: { phase: [1], range: [0, 2.6], arc: 60, weight: 0, cooldown: 6.0 },
    tags: [],
    on: { update(c, t) { cue(c, t, 0.75, 'hit', () => G.bus.emit('impact', { pos: spot(c, -0.38, 1.25), r: 1.7, power: 0.7, kind: 'foot' })); } },
  },
  {
    // spike end over the shoulder: then he covers the whole distance in one stride
    id: 'cz_javelin', name: 'The Long Way to You', clip: 'cz_javelin', dur: 2.6, windup: 1.00,
    hits: [
      { t0: 1.00, t1: 1.15, shape: { k: 'box', off: [-0.2, 0, 1.95], hx: 0.8, hz: 1.45, h: 3.0, tied: true }, dmg: 28, posture: 16, weight: 'heavy', parry: true, block: true, dodge: 'side' },
    ],
    root: [{ t0: 0.70, t1: 1.04, fwd: (c) => clamp(c.dist - 2.4, 0.6, 7.5) }],
    track: [{ t0: 0.0, t1: 0.78, rate: 210 }],
    start: { phase: [1, 2], range: [5.4, 11], arc: 40, weight: 9, cooldown: 5.0 },
    tags: ['gapclose', 'healpunish'],
    on: {
      update(c, t) {
        cue(c, t, 1.12, 'hit', () => G.bus.emit('impact', { pos: spot(c, -0.28, 2.9), r: 1.4, power: 0.75, kind: 'crozier' }));
      },
    },
  },
  {
    // somebody lives behind his back. He looks over the shoulder first; that is the warning
    id: 'cz_spin', name: 'Eyes in the Back of His Head', clip: 'cz_spin', dur: 2.3, windup: 0.72,
    hits: [
      { t0: 0.72, t1: 1.14, shape: 'crozier', dmg: 24, posture: 16, weight: 'heavy', parry: true, block: true, dodge: 'roll', fromBehind: true, once: 'spin' },
      // his arm and elbow, for whoever stands so close that the staff goes over them
      { t0: 0.72, t1: 1.10, shape: { k: 'cone', off: [0, 0, 0], r: 2.15, arc: 20, h: 2.4, yaw: () => (G.boss?.yaw || 0) + armAt(G.boss?.move?.t ?? 1) * D }, dmg: 24, posture: 16, weight: 'heavy', parry: true, block: true, dodge: 'roll', fromBehind: true, once: 'spin' },
    ],
    root: [], track: [], yawAt: turnAt,
    start: { phase: [1, 2], range: [0, 4.4], arc: 180, minArc: 100, weight: 9, cooldown: 4.0 },
    tags: ['backguard'],
    on: {
      start(c) { mem(c).yaw = c.boss.yaw; mem(c).turned = 0; },
      update(c, t, dt) {
        const m = mem(c), a = turnAt(t);
        c.boss.yaw += (a - (m.turned || 0)) * D; m.turned = a;
        if (t > 0.74 && t < 1.2) plough(c, dt, 1);
      },
    },
  },
  {
    // the hook ploughs back through the snow, then up: throws a wall of it down the line you stand on
    id: 'cz_golf', name: 'Off the List', clip: 'cz_golf', dur: 2.6, windup: 0.92,
    hits: [
      { t0: 0.92, t1: 1.14, shape: 'crozier', dmg: 26, posture: 0, weight: 'heavy', parry: false, block: true, dodge: 'side', once: 'golf' },
      { t0: 1.08, t1: 1.95, shape: { k: 'line', off: [0, 0, 2.4], half: 0.95, speed: 17, len: 14 }, dmg: 20, posture: 0, weight: 'heavy', parry: false, block: true, dodge: 'side', once: 'golf' },
    ],
    root: [{ t0: 0.62, t1: 1.00, fwd: stepTo(3.4, 0.9) }],
    track: [{ t0: 0.0, t1: 0.80, rate: 180 }],
    start: { phase: [1, 2], range: [3.2, 12], arc: 45, weight: 6, cooldown: 7.0 },
    tags: ['healpunish', 'zone'],
    on: {
      update(c, t, dt) {
        if (t > 0.2 && t < 1.12) plough(c, dt, t < 0.85 ? 1 : 3);
        cue(c, t, 1.07, 'throw', () => { const p = spot(c, -0.1, 3.2); G.snowfx?.slamLine?.(spot(c, -0.3, 1.8), p, 0.7); G.cam?.shakeAt?.(p, 0.3, 16); });
      },
    },
  },
];
