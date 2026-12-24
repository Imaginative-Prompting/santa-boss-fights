// @clips player
// Ground movement of the player. 'loco' is the one the game uses: it shows the pose of the live gait (src/player/locomotion.js),
// which the controller feeds every tick. The others are the same gait at a constant speed, for previews and menus.
import { createGait } from '../../player/locomotion.js';

const STEP = 1 / 60;
let own = null;

// with a gait in the context: its pose. Without one: run a private gait from what the context says.
function live(t, ctx) {
  if (ctx && ctx.gait) return ctx.gait.pose;
  own = own || { g: createGait(), t: 0, x: 0, z: 0 };
  let dt = t - own.t;
  if (!(dt > 0) || dt > 0.1) dt = STEP;
  own.t = t;
  const yaw = (ctx && ctx.yaw) || 0, lx = (ctx && ctx.vx) || 0, lz = (ctx && ctx.vz) || 0;
  const c = Math.cos(yaw), n = Math.sin(yaw), vx = lx * c + lz * n, vz = -lx * n + lz * c;
  own.x += vx * dt; own.z += vz * dt;
  return own.g.update(dt, { x: own.x, z: own.z, yaw, vx, vz, locked: !!(ctx && ctx.locked), sprint: !!(ctx && ctx.sprint), stamina01: 1, hp01: 1 });
}

// constant movement, repeatable: any time t gives the same picture
function steady(vx, vz, o) {
  let g = null, at = 0, x = 0, z = 0;
  return (t) => {
    if (!g || t < at - 1e-6) {
      g = createGait(); at = 0; x = z = 0;
      for (let i = 0; i < 90; i++) tick();
    }
    while (at < t - 1e-6) { tick(); at += STEP; }
    return g.pose;
  };
  function tick() {
    x += vx * STEP; z += vz * STEP;
    g.update(STEP, { x, z, yaw: 0, vx, vz, locked: !!o.locked, sprint: !!o.sprint, stamina01: o.st ?? 1, hp01: o.hp ?? 1, threat: o.threat || 0 });
  }
}
const at = (vx, vz, dur, o = {}) => ({ dur, loop: true, fn: steady(vx, vz, o) });

export default {
  loco: { dur: 1e6, loop: true, fn: live },
  loco_idle: at(0, 0, 4),
  loco_tired: at(0, 0, 2.4, { st: 0, hp: 0.1 }),
  loco_walk: at(0, 2.2, 0.68),
  loco_run: at(0, 4.8, 0.58),
  loco_sprint: at(0, 7, 0.557, { sprint: true }),
  loco_rest: at(0, 0, 9),
  loco_limp: at(0, 2.2, 0.68, { hp: 0.1 }),
  loco_limp_run: at(0, 4.8, 0.58, { hp: 0.1 }),
  loco_threat: at(0, 0, 2, { locked: true, threat: 1 }),
  loco_guard: at(0, 0, 4, { locked: true }),
  loco_guard_run: at(0, 4.6, 0.58, { locked: true }),
  loco_strafe_l: at(4.4, 0, 0.5, { locked: true }),
  loco_strafe_r: at(-4.4, 0, 0.5, { locked: true }),
  loco_back: at(0, -4, 0.47, { locked: true }),
  loco_back_l: at(2.8, -2.8, 0.47, { locked: true }),
};
