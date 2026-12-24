// Player locomotion: one continuous gait for every direction and speed. No clips, no switching.
// The distance travelled drives the step cycle, planted feet are pinned to the world, so feet never slide.
// Pure JS: no three.js, no DOM, nothing is allocated per tick. Metres, seconds; angles in the pose are degrees.
//
//   const gait = createGait({ onStep });
//   gait.update(dt, { x, z, yaw, vx, vz, locked, sprint, stamina01, hp01, active });   // every fixed tick
//   gait.resync(anim);    // once, when an action clip hands the body back
//   gait.pose             // pose in the clip channels of notes/ANIM.md

const PI = Math.PI, TAU = PI * 2, DEG = 180 / PI;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t) => t * t * (3 - 2 * t);
const wrap = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const frac = (x) => x - Math.floor(x);

// value table: [x0,y0, x1,y1, ...]
function table(t, x) {
  if (x <= t[0]) return t[1];
  for (let i = 2; i < t.length; i += 2) {
    if (x <= t[i]) return lerp(t[i - 1], t[i + 1], (x - t[i - 2]) / (t[i] - t[i - 2]));
  }
  return t[t.length - 1];
}

// ---- the character's measurements (player rig) ----
const HIP_X = 0.10, HIP_Y = 0.92, ANKLE_Y = 0.09, LEG = 0.831;
const REACH = LEG * 0.992;

// ---- how a step looks at a given speed (m/s) ----
const STRIDE = [0, 0.72, 1, 1.02, 2.2, 1.5, 3.3, 2.12, 4.8, 2.78, 7.0, 3.9, 9, 4.7]; // metres per full cycle (two steps)
const DUTY = [0, 0.7, 1, 0.65, 2.2, 0.57, 3.2, 0.44, 4.8, 0.335, 7.0, 0.238, 9, 0.21]; // share of the cycle a foot is on the ground
const AHEAD = [0, 0.5, 2.2, 0.47, 4.8, 0.41, 7, 0.41]; // where the ground contact lies: 0.5 = centred under the hip

// ---- stances, in the frame of the body. Feet: x, z, yaw (deg) ----
export const STANCE = {
  relaxed: {
    L: [0.13, 0.04, 10], R: [-0.13, -0.05, -16], hipY: -0.03, hipYaw: -4, chestYaw: -3,
    hR: [-0.30, 0.84, 0.10], tip: [-0.18, -0.42, 0.89], hL: [0.30, 0.84, 0.04],
  },
  // left alone for a while he plants the sword and leans on it
  rest: { hR: [-0.03, 1.245, 0.36], tip: [0.02, -0.945, 0.335], hL: [0.0, 1.40, 0.30] }, // (written for a chest that leans 16 deg: the blade stands upright)
  guard: {
    L: [0.14, 0.20, 8], R: [-0.17, -0.20, -38], hipY: -0.075, hipYaw: -18, chestYaw: -16,
    hR: [-0.07, 1.10, 0.34], tip: [0.05, 0.60, 0.80], two: -0.15,
  },
};

function makeFoot(side) {
  return {
    side, // +1 left, -1 right
    down: true,
    wx: side * 0.13, wz: 0, wyaw: 0, // on the ground, world
    sx: 0, sz: 0, syaw: 0, // where it lifted off
    u: 0, us: 0, dur: 0.24, gaitStep: false, lift: 0.08, // the swing
    h: 0, pitch: 0, p0: 0, // sole height, heel up (+) / toes up (-), pitch at lift-off
    tx: 0, tz: 0, tyaw: 0, err: 0, // where it wants to be
    ph: 0,
  };
}

export function createGait(opts = {}) {
  const onStep = opts.onStep || null;
  const ground = opts.ground || null; // (x, z) => ground height, optional

  const L = makeFoot(1), R = makeFoot(-1), feet = [L, R];
  const ev = { foot: 'L', pos: { x: 0, y: 0, z: 0 }, speed: 0, strength: 0 };

  const s = {
    ready: false, x: 0, z: 0, yaw: 0, vx: 0, vz: 0,
    phase: 0, gs: 0, moving: false, hipYaw: 0, dir: 0, dirF: 1, dirS: 0,
    ax: 0, az: 0, yawRate: 0,
    lock: 0, run: 0, sprint: 0, walk: 0, move: 0, tired: 0, hurt: 0,
    leanP: 0, leanPv: 0, leanR: 0, leanRv: 0, sink: 0, sinkV: 0, hipY: STANCE.relaxed.hipY,
    breath: 0, still: 0, clock: 0, back: false, rest: 0, threat: 0, anim: null, windX: 0, windZ: 0, duck: 0,
    lagX: 0, lagY: 0, lagZ: 0, lagVx: 0, lagVy: 0, lagVz: 0,
    tip: [-0.18, -0.42, 0.89], hR: [-0.3, 0.84, 0.1], hL: [0.3, 0.84, 0.04],
  };

  const pose = {
    hip: [0, -0.03, 0], hipR: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0],
    hRc: [-0.3, 0.84, 0.1], tipc: [-0.18, -0.42, 0.89], hLc: [0.3, 0.84, 0.04], tipLc: [0.1, 0.1, 1],
    fL: [0.13, 0, 0.04, 10, 0], fR: [-0.13, 0, -0.05, -16, 0],
    clL: [0, 0], clR: [0, 0], fistL: 0.45, fistR: 1, look: 0.6,
  };

  // ------------------------------------------------------------------ feet
  function plant(f, strength) {
    f.down = true; f.h = 0; f.u = 0;
    if (s.active) emit(f, f.wx, f.wz, strength);
  }
  function emit(f, x, z, strength) {
    if (!onStep) return;
    ev.foot = f.side > 0 ? 'L' : 'R';
    ev.pos.x = x; ev.pos.z = z; ev.pos.y = ground ? ground(x, z) : 0;
    ev.speed = Math.hypot(s.vx, s.vz); ev.strength = strength;
    onStep(ev);
  }
  // while an action clip moves the legs (swing, roll, hit, get-up): report the feet that really come down on screen
  function watchClip(dt) {
    const bp = s.anim && s.anim.body && s.anim.body.p;
    if (!bp || !bp.footL) return;
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    for (let i = 0; i < 2; i++) {
      const f = feet[i], b = i ? bp.footR : bp.footL, y = b[1];
      if (f.seen !== undefined) {
        const v = (f.seen - y) / dt;
        if (v > 0.25) f.fall = Math.max(f.fall || 0, v);
        if (y > 0.17) f.air = true;
        else if (f.air && y < 0.125) {
          f.air = false;
          emit(f, s.x + b[0] * c + b[2] * n, s.z - b[0] * n + b[2] * c, clamp(0.35 + (f.fall || 0) * 0.16, 0.35, 1));
          f.fall = 0;
        }
      }
      f.seen = y;
    }
  }
  function lift(f, gaitStep, u0, dur, height) {
    f.down = false; f.gaitStep = gaitStep; f.us = u0; f.u = 0; f.dur = dur; f.lift = height;
    f.sx = f.wx; f.sz = f.wz; f.syaw = f.wyaw; f.p0 = f.pitch;
  }

  // the foot's angle while it carries weight (q 0..1) and while it swings (u 0..1), by direction of travel
  function stancePitch(q, wf, wb, ws) {
    const strike = wf * (s.walk * -17 + s.run * -7 + s.sprint * 5) + wb * 20 + ws * 9;
    const push = wf * (s.walk * 36 + s.run * 50 + s.sprint * 58) + wb * -7 + ws * 17;
    const a = 1 - ease(sat(q / (wb > 0.5 ? 0.34 : 0.2)));
    const b = sat((q - 0.48) / 0.52);
    return strike * a + push * b * b * (1.6 - 0.6 * b);
  }
  function swingPitch(f, wf, wb, ws) {
    const u = f.u;
    const strike = wf * (s.walk * -17 + s.run * -7 + s.sprint * 5) + wb * 20 + ws * 9;
    const peak = wf * (s.walk * 50 + s.run * 74 + s.sprint * 86) + wb * 26 + ws * 24;
    const late = wf * (s.walk * -20 + s.run * -13 + s.sprint * -6) + wb * 22 + ws * 6;
    if (u < 0.26) return lerp(f.p0, peak, ease(u / 0.26));
    if (u < 0.8) return lerp(peak, late, ease((u - 0.26) / 0.54));
    return lerp(late, strike, ease((u - 0.8) / 0.2));
  }

  const heelUp = (behind) => ss(0.24, 0.58, behind) * 48; // a foot far behind the body stands on its toes

  function gaitFeet(dt, speed) {
    const gs = s.gs;
    // direction of travel seen from the hips: forward / back / side shares
    const cosr = s.dirF, sinr = s.dirS;
    const wf = cosr > 0 ? cosr * cosr : 0, wb = cosr < 0 ? cosr * cosr : 0, ws = sinr * sinr;
    const stride = table(STRIDE, lerp(gs, speed, 0.65)) * (1 - 0.2 * ws - 0.3 * wb);
    const duty = table(DUTY, lerp(gs, speed, 0.65 * (1 - wf))) + 0.05 * ws + 0.03 * wb;
    s.phase = frac(s.phase + (speed * dt) / stride);
    const T = stride / Math.max(speed, 0.35);
    const ahead = (table(AHEAD, gs) * wf + (ws + wb) * 0.5) * Math.min(1, 0.2 + 0.8 * gs / Math.max(speed, 0.3)); // while he picks up speed the steps are short
    const hipW = s.yaw + s.hipYaw;

    for (let i = 0; i < 2; i++) {
      const f = feet[i], ph = frac(s.phase + (i ? 0.5 : 0));
      const wrapped = ph < f.ph - 0.5;
      f.ph = ph;
      // seconds until this foot lands (0 = it lands on this tick)
      const rem = f.down || f.gaitStep ? (wrapped && !f.down ? 0 : (1 - ph) * T) : Math.max(0, (1 - f.u) * f.dur - dt);
      const yawAt = hipW + clamp(s.yawRate * rem, -0.5, 0.5);
      // feet close in under the body the faster it goes; on side steps one passes in front of the other
      const hx = f.side * (lerp(0.115, 0.055, s.run + s.sprint) + 0.03 * ws + 0.02 * s.lock * s.walk);
      const hz = f.side * 0.075 * ws * (s.lock > 0.5 ? 1 : 0.6);
      const c = Math.cos(yawAt), n = Math.sin(yawAt);
      const lead = rem + duty * T * ahead;
      const tx = s.x + s.vx * lead + hx * c + hz * n;
      const tz = s.z + s.vz * lead - hx * n + hz * c;
      const tyaw = yawAt + f.side * (lerp(7, 2, s.run) / DEG) * (1 - 0.5 * wb);

      if (f.down) {
        const rx = f.wx - s.x, rz = f.wz - s.z;
        const trail = -(rx * s.vx + rz * s.vz) / Math.max(speed, 0.3); // how far the body has left it behind
        if (rx * rx + rz * rz > 0.42 - 0.13 * wb - 0.1 * ws && ph < duty) { // the body has run away from it (sudden turn): a quick catching step
          lift(f, false, 0, 0.15, 0.09); f.carry = 0; f.tx = tx; f.tz = tz; f.tyaw = tyaw;
        } else if (ph > duty && ph < 0.93) {
          lift(f, true, ph, 0, wf * (s.walk * 0.05 + s.run * 0.2 + s.sprint * 0.3) + wb * 0.085 + ws * (0.07 + 0.04 * s.run));
          f.tx = tx; f.tz = tz; f.tyaw = tyaw;
        } else {
          const q = sat(ph / duty);
          f.pitch = damp(f.pitch, Math.max(stancePitch(q, wf, wb, ws), (wf + ws * 0.6) * heelUp(trail)), 38, dt);
          f.h = 0;
        }
      }
      if (!f.down) {
        if (f.gaitStep) {
          if (wrapped || ph < f.us - 0.02) { f.u = 1; } else f.u = sat((ph - f.us) / Math.max(1 - f.us, 0.05));
        } else {
          f.u = Math.min(1, f.u + dt / f.dur);
        }
        const k = 1 - Math.exp(-26 * dt);
        f.tx += (tx - f.tx) * k; f.tz += (tz - f.tz) * k; f.tyaw += wrap(tyaw - f.tyaw) * k;
        f.lift = damp(f.lift, wf * (s.walk * 0.05 + s.run * 0.2 + s.sprint * 0.3) + wb * 0.085 + ws * (0.07 + 0.04 * s.run), 8, dt);
        swing(f);
        f.pitch = damp(f.pitch, swingPitch(f, wf, wb, ws), 42, dt);
        if (f.u >= 1) plant(f, clamp(0.25 + speed * 0.11, 0.25, 1));
      }
    }
    s.duty = duty;
  }

  function swing(f) {
    const k = ease(f.u);
    f.wx = lerp(f.sx, f.tx, k); f.wz = lerp(f.sz, f.tz, k);
    f.wyaw = f.syaw + wrap(f.tyaw - f.syaw) * k;
    f.h = f.lift * Math.sin(PI * Math.pow(f.u, 0.8)) * (f.u < 1 ? 1 : 0);
  }

  // standing: a foot that is out of place steps home, one at a time
  function standFeet(dt) {
    const g = s.lock;
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    let busy = false;
    for (let i = 0; i < 2; i++) {
      const f = feet[i], A = i ? STANCE.relaxed.R : STANCE.relaxed.L, B = i ? STANCE.guard.R : STANCE.guard.L;
      const lx = lerp(A[0], B[0], g), lz = lerp(A[1], B[1], g);
      const tx = s.x + lx * c + lz * n, tz = s.z - lx * n + lz * c;
      const tyaw = s.yaw + lerp(A[2], B[2], g) / DEG;
      f.err = Math.hypot(f.wx - tx, f.wz - tz) + Math.abs(wrap(f.wyaw - tyaw)) * 0.16;
      if (!f.down) {
        if (f.gaitStep) { // caught in mid-stride: bring it down where it belongs
          f.sx = f.wx; f.sz = f.wz; f.syaw = f.wyaw; f.p0 = f.pitch;
          f.carry = f.h; f.gaitStep = false; f.u = 0; f.dur = 0.17; f.lift = 0.03;
          f.tx = tx; f.tz = tz; f.tyaw = tyaw;
        }
        f.u = Math.min(1, f.u + dt / f.dur);
        const k = 1 - Math.exp(-30 * dt);
        f.tx += (tx - f.tx) * k; f.tz += (tz - f.tz) * k; f.tyaw += wrap(tyaw - f.tyaw) * k;
        swing(f);
        f.h += (f.carry || 0) * (1 - ease(f.u));
        const up = f.u < 0.35 ? ease(f.u / 0.35) : 1 - ease((f.u - 0.35) / 0.65);
        f.pitch = lerp(f.p0, 0, ease(sat(f.u * 1.6))) + 20 * up;
        if (f.u >= 1) { f.carry = 0; f.pitch = 0; plant(f, 0.28); } else busy = true;
      } else {
        const dx = f.wx - tx, dz = f.wz - tz; // from its place, in the frame of the body: behind him or out to the side, but not in front
        f.pitch = damp(f.pitch, heelUp(Math.max(-(dx * n + dz * c), Math.abs(dx * c - dz * n))), 24, dt); f.h = 0;
      }
    }
    if (busy) return;
    const f = L.err > R.err ? L : R;
    if (f.err > 0.085) {
      lift(f, false, 0, clamp(0.27 - f.err * 0.12, 0.16, 0.26), 0.035 + 0.11 * Math.min(f.err, 0.5));
      f.carry = 0; f.tx = f.wx; f.tz = f.wz; f.tyaw = f.wyaw;
    }
  }

  // ------------------------------------------------------------------ tick
  function update(dt, i) {
    if (!(dt > 0)) return pose;
    if (dt > 0.05) dt = 0.05;
    if (!s.ready || Math.hypot(i.x - s.x, i.z - s.z) > 2.5) place(i.x, i.z, i.yaw);

    const active = i.active !== false;
    s.active = active;
    const speed = Math.hypot(i.vx, i.vz);
    s.clock += dt;
    s.yawRate = damp(s.yawRate, wrap(i.yaw - s.yaw) / dt, 14, dt);
    // acceleration in the frame of the body, smoothed: this is what the body leans into
    const c = Math.cos(i.yaw), n = Math.sin(i.yaw);
    const awx = clamp((i.vx - s.vx) / dt, -60, 60), awz = clamp((i.vz - s.vz) / dt, -60, 60);
    s.ax = damp(s.ax, awx * c - awz * n, 11, dt);
    s.az = damp(s.az, awx * n + awz * c, 11, dt);
    s.x = i.x; s.z = i.z; s.yaw = i.yaw; s.vx = i.vx; s.vz = i.vz;

    s.lock = damp(s.lock, i.locked && !i.sprint ? 1 : 0, 9, dt);
    s.tired = damp(s.tired, ss(0.55, 0.05, i.stamina01 ?? 1), 2.2, dt);
    s.hurt = damp(s.hurt, ss(0.4, 0.15, i.hp01 ?? 1), 3, dt);

    // local direction of travel; the hips turn into it, the chest stays on the enemy
    const lx = i.vx * c - i.vz * n, lz = i.vx * n + i.vz * c; // +x = to its left
    s.gs = damp(s.gs, speed, speed > s.gs ? 9 : 12, dt);
    s.moving = speed > 0.3;
    let want = 0;
    if (s.moving) {
      const th = Math.atan2(lx, lz), a = Math.abs(th);
      if (s.back ? a < 1.62 : a > 1.92) s.back = !s.back;
      const rel = s.back ? wrap(th + PI) : th;
      want = clamp(rel, -0.86, 0.86) * ss(0.4, 2.4, s.gs);
    }
    s.hipYaw = damp(s.hipYaw, want, 12, dt);
    if (s.moving) {
      // smoothed as an ANGLE: a vector filter gets stuck when the new direction is exactly the opposite of the old one
      const th = wrap(Math.atan2(lx, lz) - s.hipYaw);
      s.dir = !s.wasMoving || s.gs < 0.8 ? th : wrap(s.dir + wrap(th - s.dir) * (1 - Math.exp(-18 * dt)));
      s.dirF = Math.cos(s.dir); s.dirS = Math.sin(s.dir);
    }
    s.sprint = ss(5.0, 6.7, s.gs);
    s.run = ss(2.3, 3.9, s.gs) * (1 - s.sprint);
    s.walk = 1 - s.run - s.sprint;
    s.move = ss(0.15, 1.5, s.gs);

    if (s.moving) {
      if (!s.wasMoving) startStep();
      s.still = 0;
      gaitFeet(dt, speed);
    } else {
      s.still += dt;
      standFeet(dt);
    }
    s.wasMoving = s.moving;
    if (active) L.seen = R.seen = undefined; else watchClip(dt);
    s.threat = damp(s.threat, sat(i.threat || 0), 7, dt);
    s.duck = damp(s.duck, 0, 5.5, dt);
    // nobody around, nothing to do: he leans on his sword. Any input ends it at once
    const lazy = active && !s.moving && !i.locked && s.still > 4.5 && !(i.threat > 0) ? 1 : 0;
    s.rest = lazy ? Math.min(1, s.rest + dt / 1.3) : damp(s.rest, 0, 13, dt);
    body(dt, speed);
    return pose;
  }

  // first step from standing: the foot that lags behind goes first
  function startStep() {
    if (!L.down || !R.down) {
      if (L.down === R.down) return;
      const f = L.down ? R : L; // it is in the air already: the clock starts with it, so the other one follows at once
      s.phase = frac((f === L ? 0.93 : 1.43) - (1 - f.u) * 0.12); L.ph = s.phase; R.ph = frac(s.phase + 0.5);
      return;
    }
    const l = (L.wx - s.x) * s.vx + (L.wz - s.z) * s.vz, r = (R.wx - s.x) * s.vx + (R.wz - s.z) * s.vz;
    const duty = table(DUTY, s.gs);
    s.phase = l <= r ? frac(duty + 0.02) : frac(duty + 0.52);
    L.ph = s.phase; R.ph = frac(s.phase + 0.5);
  }

  // ------------------------------------------------------------------ body
  function spring(key, vel, target, w, z, dt) {
    s[vel] += (w * w * (target - s[key]) - 2 * z * w * s[vel]) * dt;
    s[key] += s[vel] * dt;
  }

  function body(dt, speed) {
    const p = s.phase, d = s.duty || 0.5, lk = s.lock, mv = s.move, w = s.walk * mv, r = s.run, sp = s.sprint, rs = r + sp;
    const A = STANCE.relaxed, B = STANCE.guard;
    const wb = s.dirF < 0 ? s.dirF * s.dirF : 0, ws = s.dirS * s.dirS;
    const idle = 1 - mv;

    // breathing: calm at rest, heaving when the stamina is gone
    if (s.led > 0) s.led -= dt; // somebody else sets the pace (the visible breath): the chest follows
    else s.breath = frac(s.breath + dt * lerp(0.27, 0.8, Math.max(s.tired, s.hurt * 0.5)));
    const br = Math.sin(TAU * s.breath), brA = lerp(1, 3, s.tired) * lerp(1, 0.6, rs);
    const t = s.clock;
    const sway = (Math.sin(t * 0.83) + 0.6 * Math.sin(t * 0.47 + 1.3)) * idle;

    const limp = s.hurt * (w + 0.55 * r); // the right leg does not want to carry him any more
    const bob = lk * idle * Math.sin(t * 3.1), drift = lk * idle; // on guard he is never quite still
    const rest = ease(s.rest) * idle * (1 - lk);
    // lean into the acceleration, with a little overshoot when stopping
    // and against the wind (its velocity, turned into the frame of the body)
    const cw = Math.cos(s.yaw), nw = Math.sin(s.yaw), wx = s.windX * cw - s.windZ * nw, wz = s.windX * nw + s.windZ * cw;
    spring('leanP', 'leanPv', clamp(s.az * 0.5, -13, 15) - clamp(wz * 0.5, -4.5, 4.5), 15, 0.55, dt);
    spring('leanR', 'leanRv', clamp(-s.ax * 0.42, -12, 12) + clamp(wx * 0.5, -4.5, 4.5), 15, 0.6, dt);
    spring('sink', 'sinkV', clamp((Math.abs(s.az) + Math.abs(s.ax)) * 0.0021, 0, 0.055), 17, 0.6, dt);

    const c1 = Math.cos(TAU * p), cm = Math.cos(TAU * (p - d * 0.5)), c2 = Math.cos(2 * TAU * (p - d * 0.5));

    // pelvis
    let hy = lerp(A.hipY, B.hipY, lk) * idle + mv * (s.walk * lerp(-0.05, -0.085, lk) + r * lerp(-0.085, -0.1, lk) + sp * -0.105)
      + (w * 0.012 - r * 0.036 - sp * 0.042) * c2 - s.sink - s.tired * 0.02 * idle + br * 0.0025 * brA * idle
      - limp * Math.max(0, -cm) * 0.055 - s.threat * 0.035 * idle + bob * 0.006 - s.duck * 0.07;
    const hx = (w * 0.024 + rs * 0.013) * cm + sway * 0.009 - idle * (1 - lk) * 0.022;
    const hz = mv * (s.walk * 0.01 + r * 0.035 + sp * 0.06) * (s.dirF > 0 ? s.dirF : 0) - wb * 0.03 + clamp(s.az * 0.0012, -0.04, 0.03);

    // never stretch a standing leg
    const yawH = s.hipYaw;
    let cap = 9;
    for (let k = 0; k < 2; k++) {
      const f = feet[k];
      toLocal(f.wx, f.wz);
      const air = f.down ? 0 : 1 - Math.max((1 - ss(0, 0.4, f.u)) * s.walk, ss(0.5, 0.98, f.u)); // reckon with a foot before it lands, let go of it slowly
      if (air >= 1) continue;
      const jx = hx + f.side * HIP_X * Math.cos(yawH), jz = hz - f.side * HIP_X * Math.sin(yawH);
      const a = Math.max(0, f.pitch) / DEG; // heel up: the ankle comes forward and up over the toes
      const fx = Math.sin(f.wyaw - s.yaw), fz = Math.cos(f.wyaw - s.yaw);
      const fwd = 0.065 * Math.sin(a) + 0.135 * (1 - Math.cos(a)), up = 0.135 * Math.sin(a) - 0.065 * (1 - Math.cos(a));
      const dx = tl[0] + fx * fwd - jx, dz = tl[1] + fz * fwd - jz;
      const flat2 = dx * dx + dz * dz, lim = REACH * REACH - flat2;
      const top = (lim > 0.09 ? Math.sqrt(lim) : 0.3) + ANKLE_Y + up + f.h - HIP_Y + air * 0.2;
      if (top < cap) cap = top;
    }
    if (cap < 9) { // soft minimum
      const e = hy - cap, soft = 0.018;
      if (e > soft) hy = cap; else if (e > -soft) { const q = (e + soft) / (2 * soft); hy -= q * q * soft; }
    }
    s.hipY = damp(s.hipY, clamp(hy, -0.2, 0.03), hy < s.hipY ? 34 : 24, dt);

    const lean = mv * (s.walk * 3.5 + r * 12 + sp * 20) * (s.dirF > 0 ? s.dirF : s.dirF * 0.55);
    const leanS = mv * (r * 6 + s.walk * 2) * Math.sin(Math.atan2(s.dirS, s.dirF) + s.hipYaw) * (lk > 0.5 ? 1 : 0.4);
    const pitch = lean + s.leanP, roll = -leanS + s.leanR + clamp(-s.yawRate * speed * 0.16, -9, 9);

    pose.hip[0] = hx; pose.hip[1] = s.hipY; pose.hip[2] = hz;
    const hipYaw = s.hipYaw * DEG + idle * lerp(A.hipYaw, B.hipYaw, lk);
    const twist = (w * 7 + r * 9 + sp * 11) * (1 - 0.6 * ws);
    pose.hipR[0] = pitch * 0.45 + sp * 3 + lk * 2;
    pose.hipR[1] = hipYaw - twist * c1;
    pose.hipR[2] = roll * 0.4 + (w * 3.2 + r * 4 + sp * 4.5) * cm - sway * 0.8 - idle * (1 - lk) * (2.4 - 1.6 * rest) + limp * Math.max(0, -cm) * 5;

    // chest: faces the enemy when locked on, counters the pelvis when running
    const chestYaw = lerp(A.chestYaw, B.chestYaw, lk) * lerp(1, lk, mv) + s.hipYaw * DEG * lerp(0.75, 0.16, lk) + (w * 5 + r * 9 + sp * 12) * (1 - 0.5 * lk) * c1;
    const tw = chestYaw - hipYaw + twist * c1 * 0.4;
    const hunch = s.tired * (9 * idle + 3) + s.hurt * 5 * (1 - rs) + lk * (13 - 4 * mv) + (1 - lk) * (7 * idle + 2 * w);
    pose.spine[0] = pitch * 0.3 + hunch * 0.6 + br * 0.4 * brA + limp * Math.max(0, -cm) * 5 + rest * 4 + s.threat * 3 * idle + s.duck * 7;
    pose.spine[1] = tw * 0.45;
    pose.spine[2] = roll * 0.3 - (w * 2.4 + rs * 2.6) * cm;
    pose.chest[0] = pitch * 0.25 + hunch * 0.4 + rest * 5 + s.duck * 8 - br * 1.1 * brA + rs * 1.6 * c2;
    pose.chest[1] = tw * 0.55;
    pose.chest[2] = roll * 0.3 - (w * 1.6 + rs * 2.2) * cm + sway * 0.5 + idle * (1 - lk) * 1.6;
    // the head stays level and looks where it goes
    const look = idle * (1 - lk) * (1 - 0.7 * rest) * Math.sin(t * 0.31) * Math.sin(t * 0.13 + 2) * 16;
    pose.head[0] = -(pitch * 0.8 + hunch * 0.72) + s.tired * 5 * idle + (1 - lk) * idle * 5 + lk * 2 + rest * 7 - s.threat * 3 * idle + s.duck * 9 + br * 0.5 * brA - rs * 1.2 * c2;
    pose.head[1] = -chestYaw * 0.92 + look;
    pose.head[2] = -roll * 0.75;
    pose.look = lerp(0.35 - 0.2 * rest, 0.75, lk);

    arms(dt, c1, c2, br, brA, idle, w, r, sp, lk, rest, drift, t);

    writeFoot(L, pose.fL); writeFoot(R, pose.fR);
  }

  // ------------------------------------------------------------------ arms and blade
  const goal = [0, 0, 0], gtip = [0, 0, 0], gl = [0, 0, 0];
  function arms(dt, c1, c2, br, brA, idle, w, r, sp, lk, rest, drift, t) {
    const A = STANCE.relaxed, B = STANCE.guard, C = STANCE.rest, free = 1 - lk;
    const rs = r + sp;
    // right hand: hangs loose with the blade low, trails it behind when running, up in the plow guard when locked on
    const sw = c1 * (w * 0.07 + r * 0.12 + sp * 0.17);
    const hx = -0.30 * (1 - rs) + -0.335 * r + -0.30 * sp;
    const hy = 0.84 * (1 - rs) + 0.93 * r + 0.985 * sp;
    const hz = 0.10 * (1 - rs) + -0.02 * r + -0.20 * sp;
    const gb = r * 0.05 + sp * 0.09; // the guard rides lower on the run
    goal[0] = lerp(hx, B.hR[0] - 0.05 * rs, lk) + 0.02 * sw;
    goal[1] = lerp(hy + Math.abs(sw) * 0.14, B.hR[1] - gb, lk) + br * 0.004 * brA - s.tired * 0.05 * lk;
    goal[2] = lerp(hz + sw, B.hR[2] - 0.03 * rs + sw * 0.18, lk);
    const tx = A.tip[0] * (1 - rs) - 0.44 * r - 0.30 * sp;
    const ty = (A.tip[1] - s.tired * 0.22) * (1 - rs) - 0.44 * r - 0.62 * sp;
    const tz = A.tip[2] * (1 - rs) - 0.84 * r - 0.94 * sp;
    gtip[0] = lerp(tx, B.tip[0] - 0.12 * rs, lk) + 0.05 * c1 * (rs * free);
    gtip[1] = lerp(ty + 0.10 * c1 * rs, B.tip[1] + 0.06 * rs - s.tired * 0.2, lk) + 0.012 * br * brA;
    gtip[2] = lerp(tz, B.tip[2], lk);

    // on guard the point wanders in a slow figure of eight; when he winds up, it comes up to meet him
    const th = s.threat * lk * idle;
    goal[0] += drift * 0.010 * Math.sin(t * 1.7); goal[1] += drift * 0.012 * Math.sin(t * 2.3 + 1) + th * 0.07; goal[2] += drift * 0.010 * Math.sin(t * 1.1) - th * 0.05;
    gtip[0] += drift * 0.055 * Math.sin(t * 1.15) + th * 0.10; gtip[1] += drift * 0.035 * Math.sin(t * 2.3) + th * 0.32;
    if (rest > 0) for (let i = 0; i < 3; i++) { goal[i] = lerp(goal[i], C.hR[i], rest); gtip[i] = lerp(gtip[i], C.tip[i], rest); }

    // left hand: swings against the legs when free, holds the pommel end in guard
    const ls = -c1, f = 0.5 + 0.5 * ls;
    const lx = lerp(0.30, lerp(0.29, 0.14, f), rs) - 0.02 * ls * w;
    const ly = lerp(0.84 + 0.02 * Math.abs(ls) * w, lerp(1.03, 1.20 + 0.03 * sp, f), rs);
    const lz = lerp(0.04 + ls * 0.13 * w, lerp(-0.20 - 0.05 * sp, 0.33 + 0.04 * sp, f), rs);
    gl[0] = lx; gl[1] = ly; gl[2] = lz;
    const rib = s.hurt * free * (1 - rs); // badly wounded: the hand presses the ribs
    gl[0] = lerp(gl[0], 0.02, rib); gl[1] = lerp(gl[1], 1.09, rib); gl[2] = lerp(gl[2], 0.2, rib);

    if (rest > 0) for (let i = 0; i < 3; i++) gl[i] = lerp(gl[i], C.hL[i], rest);
    const kr = 1 - Math.exp(-16 * dt), kl = 1 - Math.exp(-18 * dt);
    for (let i = 0; i < 3; i++) {
      s.hR[i] += (goal[i] - s.hR[i]) * kr; s.tip[i] += (gtip[i] - s.tip[i]) * kr; s.hL[i] += (gl[i] - s.hL[i]) * kl;
    }
    // weight: the hands and the blade lag behind sudden changes of speed
    const kx = clamp(-s.ax * 0.0032, -0.07, 0.07), kz = clamp(-s.az * 0.0032, -0.08, 0.08), ky = clamp(s.sinkV * 0.05, -0.03, 0.03);
    s.lagVx += (260 * (kx - s.lagX) - 17 * s.lagVx) * dt; s.lagX += s.lagVx * dt;
    s.lagVy += (260 * (ky - s.lagY) - 17 * s.lagVy) * dt; s.lagY += s.lagVy * dt;
    s.lagVz += (260 * (kz - s.lagZ) - 17 * s.lagVz) * dt; s.lagZ += s.lagVz * dt;

    const m = 1 / (Math.hypot(s.tip[0], s.tip[1], s.tip[2]) || 1);
    const h = pose.hRc, k = pose.tipc, l = pose.hLc, q = pose.tipLc;
    h[0] = s.hR[0] + s.lagX * 0.8; h[1] = s.hR[1] + s.lagY + 0.008 * c2 * rs; h[2] = s.hR[2] + s.lagZ * 0.8;
    k[0] = s.tip[0] * m + s.lagX * 1.6; k[1] = s.tip[1] * m + s.lagY; k[2] = s.tip[2] * m + s.lagZ * 1.2;
    const kn = 1 / (Math.hypot(k[0], k[1], k[2]) || 1);
    k[0] *= kn; k[1] *= kn; k[2] *= kn;
    const g = ease(sat((lk - 0.25) / 0.7)), two = B.two;
    l[0] = lerp(s.hL[0] + s.lagX, h[0] + k[0] * two, g);
    l[1] = lerp(s.hL[1] + s.lagY, h[1] + k[1] * two, g);
    l[2] = lerp(s.hL[2] + s.lagZ, h[2] + k[2] * two, g);
    q[0] = lerp(0.1 - 0.25 * rs, k[0], g); q[1] = lerp(0.12 + 0.75 * rs, k[1], g); q[2] = lerp(0.98 - 0.4 * rs, k[2], g);
    if (rest > 0) { q[0] = lerp(q[0], k[0], rest); q[1] = lerp(q[1], k[1], rest); q[2] = lerp(q[2], k[2], rest); }
    pose.fistL = lerp(0.42 + 0.35 * rs + 0.2 * s.hurt + 0.4 * rest, 1, g);
    pose.clR[0] = 0.004 * br * brA + 0.012 * lk; pose.clR[1] = 0.022 * c1 * rs + 0.02 * lk;
    pose.clL[0] = 0.004 * br * brA + 0.008 * lk; pose.clL[1] = -0.022 * c1 * rs + 0.05 * g;
  }

  // ------------------------------------------------------------------ helpers
  const tl = [0, 0];
  function toLocal(wx, wz) {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), dx = wx - s.x, dz = wz - s.z;
    tl[0] = dx * c - dz * n; tl[1] = dx * n + dz * c;
    return tl;
  }
  function writeFoot(f, out) {
    toLocal(f.wx, f.wz);
    out[0] = tl[0]; out[1] = f.h + (ground ? ground(f.wx, f.wz) : 0); out[2] = tl[1];
    out[3] = wrap(f.wyaw - s.yaw) * DEG; out[4] = f.pitch;
  }

  // put both feet into stance at once (spawn, teleport, restart)
  function place(x, z, yaw) {
    s.ready = true; s.x = x; s.z = z; s.yaw = yaw; s.vx = s.vz = 0; s.gs = 0; s.moving = s.wasMoving = false;
    s.ax = s.az = s.yawRate = 0; s.leanP = s.leanPv = s.leanR = s.leanRv = s.sink = s.sinkV = 0; s.hipYaw = 0; s.back = false;
    s.lagX = s.lagY = s.lagZ = s.lagVx = s.lagVy = s.lagVz = 0; s.dir = 0; s.dirF = 1; s.dirS = 0;
    const c = Math.cos(yaw), n = Math.sin(yaw), g = s.lock;
    for (let k = 0; k < 2; k++) {
      const f = feet[k], A = k ? STANCE.relaxed.R : STANCE.relaxed.L, B = k ? STANCE.guard.R : STANCE.guard.L;
      const lx = lerp(A[0], B[0], g), lz = lerp(A[1], B[1], g);
      f.wx = x + lx * c + lz * n; f.wz = z - lx * n + lz * c; f.wyaw = yaw + lerp(A[2], B[2], g) / DEG;
      f.down = true; f.h = 0; f.pitch = 0; f.u = 0; f.carry = 0; f.gaitStep = false;
    }
  }

  // an action clip hands the body back: keep the feet where they are on screen
  function resync(anim) {
    for (let k = 0; k < 2; k++) {
      const f = feet[k], b = anim && anim.bone ? anim.bone(k ? 'footR' : 'footL') : null;
      if (!b || !b.p) continue;
      const q = b.q || [0, 0, 0, 1];
      const y = Math.atan2(2 * (q[0] * q[2] + q[1] * q[3]), 1 - 2 * (q[0] * q[0] + q[1] * q[1]));
      f.wx = b.p[0] + Math.sin(y) * 0.01; f.wz = b.p[2] + Math.cos(y) * 0.01; f.wyaw = y;
      f.pitch = 0; f.carry = 0; f.gaitStep = false;
      const air = b.p[1] - ANKLE_Y;
      if (air > 0.05) { // still in the air: let it come down
        f.down = false; f.sx = f.wx; f.sz = f.wz; f.syaw = f.wyaw; f.p0 = 0; f.u = 0; f.dur = 0.15; f.lift = 0.02;
        f.carry = air; f.tx = f.wx; f.tz = f.wz; f.tyaw = f.wyaw; f.h = air;
      } else { f.down = true; f.h = 0; }
    }
    s.wasMoving = false;
    s.still = 0; s.anim = anim || s.anim;
  }

  // the ground shook (0..1): the knees take it up, the blade dips and comes back
  function jolt(power) {
    const k = sat(power); s.sinkV = Math.min(2.2, s.sinkV + k * 1.7); s.lagVy -= k * 1.5; s.still = 0;
  }
  // iron passed close over him (0..1): the head goes down between the shoulders
  function duck(power) { s.duck = Math.max(s.duck, sat(power)); s.still = 0; }
  function wind(x, z) { s.windX += (x - s.windX) * 0.08; s.windZ += (z - s.windZ) * 0.08; }

  // the chest follows a breath somebody else draws: phase 0..1, breathing out from 0 to `out`
  function breathe(phase, out = 0.42) {
    s.breath = phase < out ? 0.25 + (phase / out) * 0.5 : frac(0.75 + ((phase - out) / (1 - out)) * 0.5);
    s.led = 0.1;
  }

  return { update, resync, place, breathe, jolt, duck, wind, pose, state: s, feet: { L, R }, reset: place };
}

export default createGait;
