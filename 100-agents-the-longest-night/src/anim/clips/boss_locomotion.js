// @clips boss
// Saint Nicholas between his attacks: standing, breathing, walking, stalking, charging in, turning, and what he does
// when he has time for you: laughing, writing your name down, beckoning, pointing, thudding the crozier.
// 'loco' is one living pose for everything that is not an attack (see src/boss/gait.js: his boots never slide).
import { gait, GAIT } from '../../boss/gait.js';

const DEG = 180 / Math.PI, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// one pose object, reused: no garbage while he walks
const make = () => ({
  hip: [0, 0, 0], hipR: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0],
  hR: [0, 0, 0], tip: [0, 1, 0], edge: [0, 0, 1], slide: 0, hL: [0, 0, 0], two: null,
  fL: [0, 0, 0, 0, 0], fR: [0, 0, 0, 0, 0],
  clL: [0, 0], clR: [0, 0], fistL: 0.9, fistR: 1, jaw: 0, look: 0.85, root: null,
});
const set3 = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };

// g = gait state, p2 = 0 patient judge .. 1 burning beast, time = seconds, mood = 0 calm .. 1 furious
export function bodyPose(g, p2, time, mood, o) {
  const m = g.moving, run = g.run, still = 1 - m;
  // breath: a slow giant's in phase 1, a bellows in phase 2
  const rate = lerp(4.3, 2.05, p2) - mood * 0.5;
  const br = Math.sin((time / rate) * TAU), heave = lerp(1, 2.5, p2) * (1 + mood * 0.5);
  // standing he shifts his weight now and then, never on a beat
  const shift = Math.tanh((Math.sin(time * 0.61) + 0.55 * Math.sin(time * 0.97 + 1.3)) * 1.5) * still;
  const twitch = p2 * Math.max(0, Math.sin(time * 1.9) * Math.sin(time * 0.83 + 2) - 0.72) * 3.2;

  const hy = g.hipYaw * DEG, hr = g.hipRoll * DEG, ln = g.lean * DEG, ls = g.leanSide * DEG;
  const hunch = p2 * lerp(1, 0.55, run);
  // the bad leg: the right one gives way each time it has to carry him
  const lm = g.limp, give = lm * m * Math.pow(Math.max(0, -Math.cos((g.cycle - 0.3) * TAU)), 1.5);

  set3(o.hip,
    g.sway + shift * 0.115,
    -g.drop + g.bob - g.jolt * 0.055 - 0.02 - 0.15 * hunch - give * 0.10 - lm * 0.05 + br * 0.016 * heave - Math.abs(shift) * 0.03,
    0.02 + 0.05 * hunch + g.lean * 0.22 - (g.az > 0 ? 0 : g.az * 0.004));
  set3(o.hipR, 2 + ln * 0.34 + 8 * hunch + give * 5, hy - lerp(8, 12, p2) * still, hr + shift * 3.2 + give * 6);
  set3(o.spine, 4 + ln * 0.36 + 6 * hunch + g.jolt * 2.2, -hy * 0.6 + 2 * still, -hr * 1.0 - ls * 0.5 - shift * 2.8);
  set3(o.chest,
    8 + ln * 0.30 + 9 * hunch - br * (2.3 + lm * 2) * heave + g.jolt * 2.0 + give * 7 + lm * 4 - g.puff + g.shake * Math.sin(time * 26) * 2.2,
    -hy * 1.15 + lerp(4, 8, p2) * still + twitch * 3,
    -hr * 0.9 - ls * 0.5 - shift * 2.2 - 2.5 + give * 3 + lm * 3);                      // the sack pulls his left shoulder down
  set3(o.head, -8 - ln * 0.72 - 13 * hunch + br * 1.0 * heave - g.jolt * 2.5 - give * 5 - g.puff * 0.5, hy * 0.5 + twitch * -5, hr * 0.5 + shift * 2.4 + twitch * 4 + g.tilt);
  o.look = lerp(0.9, 0.75, run);

  // shoulders rise with the breath, and sit high in phase 2
  o.clL[0] = -0.05 + br * 0.032 * heave + 0.05 * p2 + g.shake * Math.sin(time * 26) * 0.02; o.clL[1] = -0.05 - run * 0.05;
  o.clR[0] = 0.02 + br * 0.032 * heave + 0.07 * p2; o.clR[1] = 0.04;

  // right hand. (a) crozier planted in the snow: the fist rides over the butt that stands still in the world
  const st = g.staff, swing = Math.sin(g.cycle * TAU);
  const wantX = -1.10 + g.sway * 0.5, wantZ = 0.50 + swing * 0.10 * m + g.lean * 0.5;
  let dx = wantX - st.lx, dz = wantZ - st.lz, d = Math.hypot(dx, dz);
  const far = 1.15; if (d > far) { dx *= far / d; dz *= far / d; d = far; }
  const up = Math.sqrt(GAIT.staffLen * GAIT.staffLen - d * d);
  const ax = st.lx + dx, ay = st.ly + up, az = st.lz + dz;
  // (b) carried ready in phase 2, (c) trailing behind him when he charges in
  const cx = lerp(-1.12, -1.24, run), cy = lerp(1.98, 1.92, run) + br * 0.02 * heave + g.bob * 0.8 - g.jolt * 0.06;
  const cz = lerp(0.62, -0.30, run) + swing * 0.06 * m;
  const carry = sat(Math.max(p2 * (1 - lm * 0.9), run * 1.6));
  set3(o.hR, lerp(ax, cx, carry), lerp(ay, cy, carry), lerp(az, cz, carry));
  const tx = lerp(0.46, -0.42, run), ty = lerp(1.0, 0.62, run), tz = lerp(-0.30, -1.0, run);
  set3(o.tip, lerp(dx / GAIT.staffLen, tx, carry), lerp(up / GAIT.staffLen, ty, carry), lerp(dz / GAIT.staffLen, tz, carry));
  o.slide = lerp(-0.6, 0, carry);
  set3(o.edge, 0.25, 0, 1);
  // (d) phase 2, coming for you from far away: the hook trails through the snow behind him, flat on its side
  const dg = g.drag * g.drag * (3 - 2 * g.drag);
  if (dg > 0.001) {
    const y = 1.62 + br * 0.015 * heave + g.bob * 0.5 - g.jolt * 0.04, drop = y + 0.07, reach = Math.sqrt(2.9 * 2.9 - drop * drop);
    set3(o.hR, lerp(o.hR[0], GAIT.dragX, dg), lerp(o.hR[1], y, dg), lerp(o.hR[2], GAIT.dragZ + swing * 0.05 * m, dg));
    set3(o.tip, lerp(o.tip[0], -Math.sin(g.hookA) * reach / 2.9, dg), lerp(o.tip[1], -drop / 2.9, dg), lerp(o.tip[2], -Math.cos(g.hookA) * reach / 2.9, dg));
    o.slide = lerp(o.slide, 0, dg);
    set3(o.edge, lerp(0.25, -1, dg), 0, lerp(1, 0.25, dg));
    o.chest[1] -= 7 * dg; o.chest[2] += 3 * dg; o.head[1] += 6 * dg; o.clR[0] -= 0.09 * dg;                  // the iron is heavy
  }

  // left hand: the sack is heavy, it pulls the arm down and back and arrives late
  set3(o.hL,
    lerp(1.0, 1.06, m) + g.sway * 0.4 - g.leanSide * 0.5 - g.yawRate * 0.05,
    1.80 - 0.06 * m - 0.05 * p2 + g.bob * 0.6 + br * 0.014 * heave - g.jolt * 0.05,
    lerp(-0.34, -0.56, m) - run * 0.18 - swing * 0.07 * m);
  o.fistL = 0.95;

  for (let i = 0; i < 2; i++) {
    const f = i ? g.R : g.L, t = i ? o.fR : o.fL;
    t[0] = f.lx; t[1] = f.ly; t[2] = f.lz; t[3] = f.lyaw * DEG; t[4] = f.pitch * DEG;
  }
  // phase 2 breathes through the mouth
  o.jaw = 2 + p2 * (5 + Math.max(0, br) * 6) + mood * 4 + run * 5;
  return o;
}

// ---- live: every clip name below is the same body, so changing between them never pops
const live = make(), at = { x: 0, z: 0, yaw: 0, phase: 1, dt: 0, tick: 0, frame: 0, mood: 0 };
let lastTick = -1, lastFrame = -1, clock = 0, blend = 0, mood = 0;
function loco(t, ctx) {
  const h = gait.host && gait.host(at) ? at : ctx && ctx.x !== undefined ? ctx : null;   // host: steps.js, inside the game
  if (!h) return demo(ctx, t);
  if (h.tick !== lastTick || h.frame !== lastFrame) {
    const gap = h.tick - lastTick > 3;                              // an attack was playing: start again from his boots
    if (gap || h.tick !== lastTick || h.idle) {
      const dt = Math.min(0.05, h.dt || 1 / 60);
      gait.wide = blend;
      if (gap || h.tick < lastTick || !gait.ready) gait.reset(h.x, h.z, h.yaw, gait.feetNow ? gait.feetNow() : null);
      gait.update(dt, h.x, h.z, h.yaw);
      clock += dt;
      blend += ((h.phase >= 2 ? 1 : 0) - blend) * (1 - Math.exp(-3 * dt));
      mood += ((h.mood || 0) - mood) * (1 - Math.exp(-2 * dt));
    }
    lastTick = h.tick; lastFrame = h.frame;
  }
  return bodyPose(gait, blend, clock, mood, live);
}

// ---- for the previewers: walks along by itself from t = 0 (strip.mjs has no boss to ask)
function demo(ctx, t) {
  const g = gait.fresh(), v = { vx: 0, vz: 0, turn: 0, phase: 1, ...ctx };
  let x = 0, z = 0, yaw = 0;
  g.wide = v.phase >= 2 ? 1 : 0; g.limp = v.limp || 0;
  g.reset(0, 0, 0);
  const n = Math.round((t + 1.2) * 60);
  for (let i = 0; i < n; i++) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    x += (v.vx * c + v.vz * s) / 60; z += (-v.vx * s + v.vz * c) / 60; yaw += v.turn / 60;
    g.update(1 / 60, x, z, yaw);
  }
  return bodyPose(g, v.phase >= 2 ? 1 : 0, t, v.mood || 0, make());
}
const show = (ctx, dur) => ({ dur, loop: true, fn: (t) => demo(ctx, t) });

const L = { fn: loco, loop: true, dur: 4 };

// the stance every attack starts from and returns to
const P1 = {
  hip: [0, -0.06, 0], hipR: [2, -8, 0], spine: [4, 2, 0], chest: [8, 4, -2.5], head: [-8, 2, 0],
  fL: [0.45, 0, 0.1, 11, 0], fR: [-0.45, 0, -0.1, -11, 0],
  hR: [-1.12, 2.08, 0.55], tip: [0, 1, 0], edge: [0.25, 0, 1], slide: -0.6, hL: [1.0, 1.8, -0.34], fistL: 0.95, jaw: 2, look: 0.9,
};
export const STANCE1 = P1;

// ---- when he has time for you -----------------------------------------------------------------------------------
// HO. HO. HO. Three slow ones, from the bottom of a very old chest.
const laugh = {
  dur: 3.3, keys: [
    { t: 0, ...P1 },
    { t: 0.42, hip: [0.02, 0.02, -0.06], hipR: [-6, -8, 0], spine: [-6, 2, 0], chest: [-13, 6, -3], head: [-17, 4, 5], clL: [0.05, 0], clR: [0.09, 0.02], jaw: 6, look: 0.4, e: 'stop' },
    { t: 0.55, hip: [0.02, -0.11, 0.05], chest: [10, 4, -2], head: [-6, 2, 4], clL: [-0.06, 0], clR: [-0.02, 0.02], hR: [-1.12, 2.04, 0.57], jaw: 30, e: 'hit' },
    { t: 0.92, hip: [0.02, -0.03, 0], chest: [-6, 5, -3], head: [-14, 4, 6], clL: [0.02, 0], clR: [0.06, 0.02], jaw: 9 },
    { t: 1.13, hip: [0.02, -0.12, 0.05], chest: [11, 3, -2], head: [-5, 0, 5], clL: [-0.06, 0], clR: [-0.02, 0.02], jaw: 31, e: 'hit' },
    { t: 1.52, hip: [0.03, -0.02, -0.02], chest: [-8, 6, -3], head: [-15, 5, 8], clL: [0.03, 0], clR: [0.07, 0.02], jaw: 9 },
    { t: 1.74, hip: [0.03, -0.17, 0.09], spine: [4, 2, 0], chest: [17, 2, -2], head: [-2, 0, 7], clL: [-0.07, 0], clR: [-0.03, 0.02], jaw: 34, e: 'hit' },
    { t: 2.35, hip: [0, -0.12, 0.08], hipR: [3, -8, 0], chest: [19, 3, -2], head: [-13, 2, 9], jaw: 7, look: 0.8, e: 'stop' },
    { t: 3.3, ...P1, clL: [-0.05, -0.05], clR: [0.02, 0.04], e: 'stop' },
  ],
  events: [[0.55, 'ho', { n: 1 }], [1.13, 'ho', { n: 2 }], [1.74, 'ho', { n: 3 }]],
};

// He turns the crozier round and writes in the snow with its hook, then draws a line under it. The hook passes exactly
// where src/boss/snowscript.js carves the letters: u = 0 first letter .. 1 last letter, three metres further to his left.
// (hand 2.3 m up, 2.9 m of crozier: the hook touches the snow 1.8 m in front of the hand)
const W = (t, u, z, y = 2.24, o) => {
  const x = -1.1 + 2.3 * u;
  return { t, hR: [-0.9 + x * 0.42, y, 0.98 + z * 0.6], tip: [0.06 + x * 0.95, -2.18, 1.72], edge: [1, 0, 0.3], chest: [19, -13 + 26 * u, 0], ...o };
};
// n strokes up and down while the hand travels from the first letter to the last
const scribble = (t0, dur, n, headAt) => Array.from({ length: n }, (_, i) => W(t0 + dur * (i + 1) / n, (i + 1) / n, i % 2 ? 0 : 0.3, 2.24, { head: headAt((i + 1) / n) }));

const write_name = {
  dur: 4.2, keys: [
    { t: 0, ...P1 },
    { t: 0.34, hip: [-0.03, -0.06, -0.06], chest: [0, -14, 0], head: [-2, 0, 0], hR: [-1.25, 2.75, 0.6], tip: [-0.5, 1, 0.45], slide: -0.2, look: 0.5 },
    { t: 0.62, hip: [-0.02, -0.1, 0.03], chest: [12, -13, 0], head: [6, 0, 0], hR: [-1.2, 2.72, 1.0], tip: [-0.6, 0.05, 1], slide: 0, look: 0.2 },
    W(0.86, 0, 0, 2.27, { hip: [-0.03, -0.17, 0.1], hipR: [7, -8, 0], spine: [8, 0, 0], head: [15, -6, 4], look: 0, e: 'stop' }),
    ...scribble(0.86, 1.5, 11, (u) => [15, -6 + 12 * u, 4 + 4 * u]),
    W(2.52, 0.97, 0, 2.46, { hip: [0.04, -0.17, 0.1], e: 'stop' }),                       // lifts, comes back ...
    W(2.70, 1, 0.4, 2.22, { e: 'stop' }),
    W(3.02, 0, 0.4, 2.22, { head: [13, -8, 6], e: 'hit' }),                              // ... and underlines it
    { t: 3.28, head: [2, 0, 9], look: 0.7, e: 'stop' },                                  // looks from the word to you
    { t: 3.64, hip: [0, -0.08, 0], hipR: [3, -8, 0], spine: [4, 2, 0], chest: [6, -6, -2], head: [-6, 2, 4], hR: [-1.2, 2.6, 0.95], tip: [-0.35, 0.5, 1], slide: -0.3 },
    { t: 4.2, ...P1, e: 'stop' },
  ],
  events: [[0.86, 'write', { on: true }], [2.36, 'write', { on: false }], [2.70, 'write', { on: true }], [3.02, 'write', { on: false }]],
};

// In the middle of the fight he only has time for one word, and never quite takes his eyes off you.
const write_list = {
  dur: 2.3, keys: [
    { t: 0, ...P1 },
    { t: 0.26, hip: [-0.02, -0.08, -0.03], chest: [2, -13, 0], head: [-4, 2, 0], hR: [-1.25, 2.8, 0.8], tip: [-0.5, 0.6, 1], slide: 0, look: 0.6 },
    W(0.52, 0, 0, 2.26, { hip: [-0.03, -0.18, 0.1], hipR: [7, -8, 0], spine: [8, 0, 0], head: [9, -4, 4], look: 0.25, e: 'stop' }),
    ...scribble(0.52, 0.82, 6, (u) => [8, -4 + 8 * u, 4 + 4 * u]),
    W(1.40, 1, 0.2, 2.4, { hip: [0.04, -0.17, 0.1] }),
    W(1.46, 1, 0.4, 2.22, { e: 'stop' }),
    W(1.66, 0, 0.4, 2.22, { head: [2, -6, 8], look: 0.6, e: 'hit' }),
    { t: 1.82, head: [-4, 0, 9], look: 0.9 },
    { t: 2.3, ...P1, e: 'stop' },
  ],
  events: [[0.52, 'write', { on: true }], [1.34, 'write', { on: false }], [1.46, 'write', { on: true }], [1.66, 'write', { on: false }]],
};

// The hook says: come here. Twice.
const beckon = {
  dur: 1.8, keys: [
    { t: 0, ...P1 },
    { t: 0.34, hip: [0, -0.08, 0.05], hipR: [4, -14, 0], chest: [8, -12, 0], head: [-8, 8, -6], hR: [-0.95, 2.6, 1.15], tip: [0.12, 0.28, 1], edge: [0.9, -0.3, 0], slide: 0.1, e: 'stop' },
    { t: 0.58, hR: [-1.05, 2.45, 0.35], tip: [0.12, 0.75, 1], chest: [2, -20, 0], head: [-10, 12, -8] },
    { t: 0.82, hR: [-0.95, 2.6, 1.12], tip: [0.12, 0.28, 1], chest: [8, -12, 0], head: [-8, 8, -6] },
    { t: 1.08, hR: [-1.08, 2.45, 0.25], tip: [0.12, 0.85, 1], chest: [0, -22, 0], head: [-11, 13, -9], e: 'stop' },
    { t: 1.28 },
    { t: 1.8, ...P1, e: 'stop' },
  ],
};

// The whole length of the crozier, straight at your face. He does not blink.
const point = {
  dur: 1.8, keys: [
    { t: 0, ...P1 },
    { t: 0.3, hip: [0, -0.04, -0.08], hipR: [0, -20, 0], chest: [0, -18, 0], head: [-6, 26, 0], hR: [-1.15, 2.8, 0.1], tip: [-0.1, 0.8, 1], slide: 0 },
    { t: 0.52, hip: [0, -0.12, 0.14], hipR: [6, -2, 0], chest: [12, 8, 0], head: [-10, -4, -5], hR: [-0.62, 3.0, 1.42], tip: [0.16, -0.3, 1], slide: 0.1, clR: [0.05, 0.12], e: 'hit' },
    { t: 0.8, head: [-10, -4, -7], hR: [-0.68, 2.99, 1.26], tip: [0.14, -0.2, 1], e: 'stop' },      // yes. You.
    { t: 0.91, chest: [15, 9, 0], head: [-7, -4, -9], hR: [-0.6, 2.96, 1.46], tip: [0.16, -0.32, 1], e: 'hit' },
    { t: 1.2, head: [-8, -4, -9], hR: [-0.62, 2.97, 1.42], e: 'stop' },
    { t: 1.46, hip: [0, -0.08, 0.04], chest: [6, -6, -1], hR: [-1.22, 2.75, 1.0], tip: [-0.12, 0.55, 1], slide: -0.2 },
    { t: 1.8, ...P1, clR: [0.02, 0.04], e: 'stop' },
  ],
  events: [[0.52, 'point']],
};

// You fought well. He knows it, and he is sorry.
const nod = {
  dur: 3.6, keys: [
    { t: 0, ...P1 },
    { t: 0.5, chest: [4, 3, -2], head: [-12, 1, 0], look: 0.9, e: 'stop' },
    { t: 1.5, hip: [0, -0.13, 0.05], hipR: [5, -8, 0], spine: [9, 2, 0], chest: [20, 3, -2], head: [24, 0, 2], hR: [-1.05, 2.06, 0.66], tip: [0.05, 1, -0.08], clL: [-0.08, 0.02], clR: [-0.05, 0.05], look: 0, jaw: 0, e: 'stop' },
    { t: 2.35 },
    { t: 3.6, ...P1, clL: [-0.05, -0.05], clR: [0.02, 0.04], e: 'stop' },
  ],
};

// Get on with it: the crozier comes down on the stone, twice, and the snow jumps.
const tap = {
  dur: 1.75, keys: [
    { t: 0, ...P1 },
    { t: 0.36, hip: [0, 0, 0], chest: [2, 2, -3], head: [-10, 2, 3], hR: [-1.12, 2.62, 0.55], clR: [0.09, 0.03], e: 'stop' },
    { t: 0.48, hip: [0, -0.13, 0.02], chest: [13, 4, -2], head: [-6, 2, 3], hR: [-1.12, 2.1, 0.55], clR: [-0.02, 0.03], e: 'hit' },
    { t: 0.62 },
    { t: 0.88, hip: [0, 0.01, 0], chest: [1, 2, -3], head: [-11, 2, 5], hR: [-1.12, 2.78, 0.55], clR: [0.1, 0.03], e: 'stop' },
    { t: 1.0, hip: [0, -0.18, 0.03], chest: [16, 4, -2], head: [-5, 2, 5], hR: [-1.12, 2.1, 0.55], clR: [-0.03, 0.03], e: 'hit' },
    { t: 1.2 },
    { t: 1.75, ...P1, clR: [0.02, 0.04], e: 'stop' },
  ],
  events: [[0.48, 'staff', { power: 0.35 }], [1.0, 'staff', { power: 0.55 }]],
};

export default {
  loco: L, move: { ...L }, idle: { ...L }, idle2: { ...L }, walk: { ...L }, run: { ...L },
  laugh, write_list, write_name, beckon, point, tap, nod,

  // previews only: node notes/strip.mjs show_walk
  show_idle: show({}, 4.3), show_idle2: show({ phase: 2 }, 2.05),
  show_walk: show({ vz: 2.3 }, 1.38), show_walk2: show({ vz: 2.3, phase: 2 }, 1.38),
  show_back: show({ vz: -1.7 }, 1.5), show_strafe: show({ vx: 1.7 }, 1.5), show_run: show({ vz: 5.6 }, 0.92),
  show_turn: show({ turn: 1.9 }, 1.3), show_limp: show({ vz: 2.0, phase: 2, limp: 1 }, 1.4),
};
