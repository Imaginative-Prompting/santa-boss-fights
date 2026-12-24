// THE LONGEST NIGHT: how Saint Nicholas walks.
// One procedural gait for every direction, every speed and turning on the spot. His boots are locked to the
// snow in world space, so they never slide, and the crozier is his third leg: it is planted with the left boot.
// Pure maths, no three.js, no DOM: runs in node too. No allocation while it runs.
// Character space: +Z forward, +Y up, his left = +X. World: forward = (sin yaw, 0, cos yaw).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sat = (v) => clamp(v, 0, 1);
const smooth = (t) => { t = sat(t); return t * t * (3 - 2 * t); };
const smoother = (t) => { t = sat(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const frac = (v) => v - Math.floor(v);
const wrap = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
const damp = (a, b, k, dt) => lerp(b, a, Math.exp(-k * dt));

export const GAIT = {
  stance: 0.45,                 // sideways distance of each boot from the middle
  staffX: -1.16, staffZ: 0.58,  // where the butt of the crozier likes to stand (character space)
  staffLen: 2.1,                // fist to butt along the shaft (the fist slides up 0.6 m, see `slide`)
  dragX: -1.16, dragZ: -0.34, dragLen: 2.6,        // the fist while the hook trails behind him, and how far behind it the hook lies
};

// How he moves at a given speed (m/s): [speed, seconds per two steps, share of the cycle a boot is down, lift of the
// boot, hips lowered by, up-down of the body, side sway, lean forward (rad)]
const TABLE = [
  [0.0, 1.66, 0.68, 0.13, 0.10, 0.018, 0.085, 0.02],
  [1.2, 1.56, 0.64, 0.17, 0.13, 0.030, 0.115, 0.05],
  [2.3, 1.26, 0.60, 0.24, 0.19, 0.046, 0.120, 0.09],
  [3.8, 1.02, 0.50, 0.34, 0.26, 0.075, 0.090, 0.24],
  [5.6, 0.88, 0.40, 0.46, 0.32, 0.115, 0.060, 0.40],
  [8.0, 0.74, 0.34, 0.55, 0.35, 0.130, 0.050, 0.50],
];
const row = new Float64Array(8);
function lookup(speed) {
  let i = 0;
  while (i < TABLE.length - 2 && speed > TABLE[i + 1][0]) i++;
  const a = TABLE[i], b = TABLE[i + 1], t = sat((speed - a[0]) / (b[0] - a[0]));
  for (let k = 0; k < 8; k++) row[k] = lerp(a[k], b[k], t);
  return row;
}

const makeFoot = (side) => ({
  side,                       // +1 left, -1 right
  x: 0, z: 0, yaw: 0,         // where it stands in the world
  fx: 0, fz: 0, fyaw: 0,      // where the running step started
  swing: false, t: 0, dur: 1, lift: 0.2,
  lx: 0, ly: 0, lz: 0, lyaw: 0, pitch: 0,           // result, character space; ly = sole above the snow, pitch + = heel up
  load: 1,                    // 0 in the air .. 1 carries him
});

export function createGait(events = {}) {
  const L = makeFoot(1), R = makeFoot(-1), feet = [L, R];
  const staff = { x: 0, z: 0, fx: 0, fz: 0, swing: false, t: 0, dur: 1, y: 0, lx: 0, ly: 0, lz: 0 };
  const g = {
    L, R, staff,
    x: 0, z: 0, yaw: 0,
    vx: 0, vz: 0, yawRate: 0,     // smoothed, world
    ax: 0, az: 0,                 // smoothed acceleration, character space
    side: 0, fwd: 0, speed: 0,    // character space velocity
    cycle: 0, moving: 0, run: 0, warm: 0,
    // set from outside (steps.js): how he feels about you
    wide: 0,                      // 0..1 the wide, staggered stance of phase 2
    limp: 0,                      // 0..1 badly hurt: the right leg gives, the crozier becomes a crutch again
    tilt: 0, puff: 0, shake: 0,   // head cocked (deg), chest out (deg), a silent chuckle (0..1)
    dragTo: 0, drag: 0,           // 1 = he lets the hook of the crozier trail through the snow behind him; drag = how far he is there
    hookX: 0, hookZ: 0, hookA: 0.25,                  // where the hook lies in the world, and its angle behind him (0 = straight back, + = out to his right)
    lastStep: 0, idleT: 0,
    // what the pose builder reads
    bob: 0, sway: 0, hipYaw: 0, hipRoll: 0, drop: 0, lean: 0, leanSide: 0, jolt: 0, breath: 0,
    ready: false,
  };
  const home = { x: 0, z: 0 };

  function toWorld(lx, lz, yaw, out) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    out.x = lx * c + lz * s; out.z = -lx * s + lz * c;
    return out;
  }

  // feetAt = [lx, lz, rx, rz, lyaw, ryaw] in the world: boots some attack has left somewhere; he steps home from there
  function reset(x, z, yaw, feetAt) {
    g.x = x; g.z = z; g.yaw = yaw;
    g.vx = g.vz = g.yawRate = g.ax = g.az = g.side = g.fwd = g.speed = 0;
    g.cycle = 0; g.moving = 0; g.run = 0; g.warm = 0; g.jolt = 0; g.lastStep = 0; g.idleT = 0;
    for (const f of feet) {
      toWorld(f.side * (GAIT.stance + g.wide * 0.09), f.side * (0.1 + g.wide * 0.2), yaw, home);
      f.x = x + home.x; f.z = z + home.z; f.yaw = yaw + f.side * 0.2;
      f.swing = false; f.t = 0; f.load = 1;
    }
    if (feetAt) { L.x = feetAt[0]; L.z = feetAt[1]; R.x = feetAt[2]; R.z = feetAt[3]; L.yaw = feetAt[4]; R.yaw = feetAt[5]; }
    toWorld(GAIT.staffX, GAIT.staffZ, yaw, home);
    staff.x = x + home.x; staff.z = z + home.z; staff.swing = false; staff.y = 0;
    g.drag = 0; g.hookA = 0.25;
    g.ready = true;
  }

  // the hook on its long shaft follows his fist the way a trailer follows a cart
  function trail(dt, s, c) {
    g.drag = damp(g.drag, g.dragTo, g.dragTo > g.drag ? 5 : 9, dt);
    const fx = g.x + GAIT.dragX * c + GAIT.dragZ * s, fz = g.z - GAIT.dragX * s + GAIT.dragZ * c;
    if (g.drag > 0.02) {
      const wx = g.hookX - fx, wz = g.hookZ - fz;                            // fist to hook, seen by him
      const a = Math.atan2(-(wx * c - wz * s), -(wx * s + wz * c));
      g.hookA = clamp(a, 0.06, 0.95);
    } else g.hookA = damp(g.hookA, 0.25, 6, dt);
    const lx = -Math.sin(g.hookA) * GAIT.dragLen, lz = -Math.cos(g.hookA) * GAIT.dragLen;
    g.hookX = fx + lx * c + lz * s; g.hookZ = fz - lx * s + lz * c;
  }

  function lift(f, dur, height) {
    f.swing = true; f.t = 0; f.dur = dur; f.lift = height;
    f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw;
  }

  function plant(f, x, z, yaw, weight) {
    f.x = x; f.z = z; f.yaw = yaw; f.swing = false; f.t = 0;
    g.jolt = Math.max(g.jolt, weight);
    g.lastStep = 0;
    if (events.step) events.step(f.side > 0 ? 'L' : 'R', x, z, weight);
  }

  // where this boot should come down if it lands in `ahead` seconds
  function landing(f, ahead, travel, out) {
    const y = g.yaw + g.yawRate * (ahead + travel * 0.5);
    const cross = clamp(-g.side * f.side * 0.10, -0.16, 0.2);          // strafing: trailing boot closes up
    toWorld(f.side * (GAIT.stance + g.wide * 0.09 - g.run * 0.16 - cross), f.side * (0.1 + g.wide * 0.2) * (1 - g.moving), y, out);
    out.x += g.x + g.vx * (ahead + travel * 0.5);
    out.z += g.z + g.vz * (ahead + travel * 0.5);
    return y + f.side * (0.2 - g.run * 0.12);
  }

  const spot = { x: 0, z: 0 };

  function update(dt, x, z, yaw) {
    if (!g.ready) reset(x, z, yaw);
    if (dt <= 0) { local(); return g; }
    // velocities, measured from what really happened to him
    let mvx = (x - g.x) / dt, mvz = (z - g.z) / dt, myr = wrap(yaw - g.yaw) / dt;
    if (mvx * mvx + mvz * mvz > 900) { reset(x, z, yaw); mvx = mvz = myr = 0; }     // teleported
    g.x = x; g.z = z; g.yaw = yaw;
    const ovx = g.vx, ovz = g.vz;
    g.vx = damp(g.vx, mvx, 11, dt); g.vz = damp(g.vz, mvz, 11, dt); g.yawRate = damp(g.yawRate, myr, 9, dt);
    const s = Math.sin(yaw), c = Math.cos(yaw);
    g.side = g.vx * c - g.vz * s; g.fwd = g.vx * s + g.vz * c;
    g.speed = Math.hypot(g.vx, g.vz);
    const awx = (g.vx - ovx) / dt, awz = (g.vz - ovz) / dt;
    g.ax = damp(g.ax, clamp(awx * c - awz * s, -12, 12), 6, dt);
    g.az = damp(g.az, clamp(awx * s + awz * c, -12, 12), 6, dt);

    const turning = Math.abs(g.yawRate) > 0.55;
    const effective = Math.max(g.speed, Math.abs(g.yawRate) * 0.75);
    const want = effective > 0.22 ? 1 : 0;
    g.moving = damp(g.moving, want, want ? 9 : 5, dt);
    g.run = damp(g.run, smooth((g.speed - 2.7) / 2.2), 6, dt);
    g.warm = want ? damp(g.warm, 1, 2.4, dt) : damp(g.warm, 0, 6, dt);
    const lat = Math.abs(g.side) / Math.max(0.5, g.speed);               // sideways and backwards: shorter, quicker steps
    const p = lookup(effective), T = p[1] * (1 - 0.26 * lat) * (g.fwd < -0.3 ? 0.88 : 1), duty = p[2];
    g.idleT = want ? 0 : g.idleT + dt;
    g.lastStep += dt;

    if (want) {
      const before = g.cycle;
      // start with the boot that is furthest behind, so the first step is never a stumble
      if (g.moving < 0.12 && !L.swing && !R.swing) {
        const behind = (f) => (g.x - f.x) * g.vx + (g.z - f.z) * g.vz + Math.abs(wrap(g.yaw - f.yaw)) * 0.3;
        g.cycle = behind(L) > behind(R) ? duty : duty + 0.5;
      }
      const bad = g.limp * (g.cycle > 0.5 && g.cycle < 0.5 + duty ? 0.28 : -0.16);     // hurries off the bad leg
      g.cycle = frac(g.cycle + (dt / T) * (1 + 0.75 * (1 - g.warm)) * (1 + bad));      // the first steps come quicker
      for (const f of feet) {
        const ph = f.side > 0 ? g.cycle : frac(g.cycle + 0.5);
        const air = (1 - duty) * T;
        if (!f.swing && ph >= duty && before !== g.cycle) lift(f, air, p[3]);
        if (f.swing) {
          f.dur = Math.max(0.12, air);
          f.t = Math.max(f.t + dt / f.dur, ph >= duty ? (ph - duty) / (1 - duty) : 1);
        }
      }
    } else {
      // standing: one boot at a time goes back under him when it is out of place
      let worst = null, wd = 0;
      for (const f of feet) {
        if (f.swing) { f.t += dt / f.dur; continue; }
        const ty = landing(f, 0, 0, spot);
        const d = Math.hypot(spot.x - f.x, spot.z - f.z) + Math.abs(wrap(ty - f.yaw)) * 0.45;
        if (d > wd) { wd = d; worst = f; }
      }
      if (worst && wd > 0.26 && !L.swing && !R.swing && g.lastStep > 0.12) lift(worst, 0.46, 0.13 + Math.min(0.12, wd * 0.12));
    }

    for (const f of feet) {
      if (!f.swing) { f.load = damp(f.load, 1, 18, dt); continue; }
      const left = Math.max(0, (1 - f.t) * f.dur);
      const ty = landing(f, left, duty * T * g.moving, spot);
      if (f.t >= 1) {
        plant(f, spot.x, spot.z, ty, want ? lerp(0.45, 1, sat(g.speed / 5.6)) : 0.35);
        continue;
      }
      const e = smooth(f.t);
      f.x = lerp(f.fx, spot.x, e); f.z = lerp(f.fz, spot.z, e); f.yaw = f.fyaw + wrap(ty - f.fyaw) * e;
      f.load = damp(f.load, 0, 14, dt);
    }

    // the crozier walks with the left boot
    const sph = g.cycle, sduty = Math.min(0.62, duty + 0.02);
    const sy = g.yaw + g.yawRate * 0.25;
    if (staff.swing) {
      staff.t += dt / staff.dur;
      toWorld(GAIT.staffX, GAIT.staffZ + clamp(g.fwd, -1, 2.4) * 0.24, sy, spot);
      const lead = Math.max(0, (1 - staff.t) * staff.dur) + 0.22 * g.moving;
      spot.x += g.x + g.vx * lead; spot.z += g.z + g.vz * lead;
      const e = smoother(staff.t);
      staff.x = lerp(staff.fx, spot.x, e); staff.z = lerp(staff.fz, spot.z, e);
      staff.y = Math.sin(Math.PI * sat(staff.t)) * 0.34;
      if (staff.t >= 1) {
        staff.swing = false; staff.y = 0;
        if (g.run < 0.4 && events.staff) events.staff(staff.x, staff.z, want ? 0.6 : 0.4);
      }
    } else {
      toWorld(GAIT.staffX, GAIT.staffZ, g.yaw, spot);
      const off = Math.hypot(g.x + spot.x - staff.x, g.z + spot.z - staff.z);
      if ((want && sph >= sduty && off > 0.3) || off > 1.05) {
        staff.swing = true; staff.t = 0; staff.fx = staff.x; staff.fz = staff.z;
        staff.dur = want ? Math.max(0.26, (1 - sduty) * T) : 0.5;
      }
    }

    // the body over the boots
    const a = g.cycle * TAU, m = g.moving;
    const mid = duty * 0.5 * TAU;                                       // left boot carries him around this angle
    const slow = 1 - g.run;
    g.drop = damp(g.drop, lerp(0.05, p[4], m), 8, dt);
    // walking: highest over the standing leg. running: lowest there
    g.bob = damp(g.bob, Math.cos(2 * (a - mid)) * p[5] * (slow - g.run) * m, 30, dt);
    const loadL = L.load, loadR = R.load, sum = loadL + loadR + 1e-4;
    const over = ((L.x * loadL + R.x * loadR) / sum - g.x) * c - ((L.z * loadL + R.z * loadR) / sum - g.z) * s;
    g.sway = damp(g.sway, clamp(over * 0.34, -0.2, 0.2) * lerp(1, 0.5, g.run), 9, dt);
    g.hipRoll = damp(g.hipRoll, Math.cos(a - mid) * lerp(0.05, 0.075, g.run) * m, 20, dt);
    const alongL = ((L.x - g.x) * s + (L.z - g.z) * c), alongR = ((R.x - g.x) * s + (R.z - g.z) * c);
    g.hipYaw = damp(g.hipYaw, clamp((alongR - alongL) * 0.13, -0.24, 0.24), 14, dt);
    g.lean = damp(g.lean, clamp(p[7] * clamp(g.fwd / Math.max(0.6, g.speed), -0.35, 1) * m + g.az * 0.018, -0.2, 0.6), 7, dt);
    g.leanSide = damp(g.leanSide, clamp(g.side * 0.035 + g.ax * 0.014 + g.yawRate * g.fwd * 0.012, -0.16, 0.16), 6, dt);
    g.jolt = damp(g.jolt, 0, 9, dt);
    trail(dt, s, c);
    local();
    return g;
  }

  // world → character space, plus the roll of the boot from heel to toe
  function local() {
    const s = Math.sin(g.yaw), c = Math.cos(g.yaw);
    for (const f of feet) {
      const dx = f.x - g.x, dz = f.z - g.z;
      f.lx = dx * c - dz * s; f.lz = dx * s + dz * c;
      f.lyaw = wrap(f.yaw - g.yaw);
      if (f.swing) {
        const t = sat(f.t), up = Math.sin(Math.PI * Math.pow(t, 0.8));
        f.ly = up * f.lift;
        const walk = clamp(g.fwd / 2, -1, 1);
        // heel comes up first, toes come up before the heel lands
        f.pitch = (t < 0.45 ? smooth(1 - t / 0.45) * 0.62 : -smooth((t - 0.45) / 0.55) * 0.34) * walk;
      } else {
        const behind = clamp((-f.lz - 0.42) / 0.7, 0, 1) * g.moving;
        f.pitch = damp(f.pitch, behind * 0.6, 20, 1 / 60);
        f.ly = 0;
      }
    }
    const sx = staff.x - g.x, sz = staff.z - g.z;
    staff.lx = sx * c - sz * s; staff.lz = sx * s + sz * c; staff.ly = staff.y;
  }

  g.reset = reset; g.update = update; g.events = events; g.fresh = () => createGait();
  return g;
}

// the one Saint Nicholas in the game (steps.js listens to his events)
export const gait = createGait({ step: null, staff: null });
