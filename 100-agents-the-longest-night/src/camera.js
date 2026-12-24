// @module key=cam order=8
// The gameplay camera. Behind the shoulder, orbit by hand or locked on to him.
//
//   READ   cam.yaw            where the camera looks (move the player relative to this; never contains shake)
//          cam.locked         lock-on is on and he can be seen       cam.lockWanted   the player's own choice
//          cam.didCut         true for one frame after a hard cut (motion blur, trails, snowfall: start afresh)
//   LOCK   cam.toggleLock()   cam.setLock(bool)   cam.recenter()
//   FEEL   cam.shake(power 0..1, sec)            cam.shakeAt(pos, power, reach)      fades with distance
//          cam.kick(dir, power)                  one shove along a world direction
//          cam.punch(degrees, sec)               zoom pulse, minus = closer
//          cam.focus({dist, fov, side, el, roll, dur, in, out})    lean in or out for a moment, added to the normal framing
//   CINE   cam.setCine({pos, look, fov, roll, weight})  every frame while a cinematic runs      cam.endCine(blendSeconds)
//          cam.cine({pos, look, fov, roll, toPos, toLook, toFov, dur, in, out})   one simple shot, runs by itself
//
// The camera itself answers to these events, so nobody has to shake for them: player:hurt, player:block, player:guardbreak, player:deflect,
// player:perfect, player:healstart, boss:hurt, boss:stagger, boss:step, boss:phase, impact.
import * as THREE from 'three';
import { settings } from './settings.js';
import { camFadeUniform, camFadeHim, camFadeScene } from './camfade.js';
import { groundHeight } from './world/terrain.js';

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
// Follow something that moves: same distance behind it at 30, 60 and 144 pictures a second, also when they come unevenly.
const chase = (x, from, to, k, dt) => {
  const step = to - from; if (Math.abs(step) > 1.5 || dt < 1e-4) return damp(x, to, k, dt);      // he teleported
  const lag = step / dt / k; return to - (lag + (from - x - lag) * Math.exp(-k * dt));
};
const wrap = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (t) => t * t * (3 - 2 * t);

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const noise = (t, seed) => { const i = Math.floor(t), f = t - i; return lerp(hash(i + seed * 57.3), hash(i + 1 + seed * 57.3), f * f * (3 - 2 * f)); };

// All framing numbers in one place.
const FREE = { dist: 5.2, pivot: 1.5, fov: 54, elMin: -0.42, elMax: 1.12, bias: 0.075 };
const LOCK = { dist: 5.6, distNear: 6.7, pivot: 1.55, fov: 53, fovNear: 58, side: 0.85, height: 2.25, heightNear: 2.7, top: 0.88, bottom: 0.77, nominal: -0.075 };

class Spring {
  constructor(k, d) { this.k = k; this.d = d; this.x = 0; this.v = 0; }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-this.k * this.x - this.d * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  zero() { this.x = this.v = 0; }
}

export default function create(G) {
  const camera = G.camera;
  camera.rotation.order = 'YXZ';
  camera.near = 0.1; camera.far = 1600;
  camera.updateProjectionMatrix();

  // ---- the live rig: what the follow camera is doing right now ----
  let yaw = Math.PI, el = 0.2, bias = FREE.bias, dist = FREE.dist, side = 0, pivotY = FREE.pivot, fov = FREE.fov, pitch = 0;
  let offYaw = 0, offEl = 0, offIdle = 9;          // looking around while locked on; springs back
  let sideWant = 1, sideHold = 0, crowd = 0, lift = 0, airborne = 0;
  const P = new THREE.Vector3(0, 0, 16), B = new THREE.Vector3(0, 0, -8);   // smoothed player and boss
  const P0 = P.clone(), B0 = B.clone();            // where they were one picture ago
  let softness = 13;
  let headY = 4.9, bossSeen = true, lostT = 0;
  let lockWanted = true, locked = true, lockAge = 9;
  let handT = 0, idleLook = 9;

  // ---- feel ----
  const slots = Array.from({ length: 8 }, () => ({ p: 0, t: 1, dur: 1 }));
  const kYaw = new Spring(210, 19), kPitch = new Spring(210, 19), kX = new Spring(170, 17), kY = new Spring(170, 17), kZ = new Spring(170, 17);
  const zoom = new Spring(150, 17);
  const leans = Array.from({ length: 5 }, () => ({ on: false, t: 0, dur: 1, in: 0.15, out: 0.35, dist: 0, fov: 0, side: 0, el: 0, roll: 0 }));
  let shakeMul = 1;
  settings.on?.('camShake', (v) => { shakeMul = v; });
  try { shakeMul = settings.get('camShake') ?? 1; } catch { /* default */ }
  let wide = 1;                                     // the player's own field of view, 1 = as composed
  if (settings.def?.('fov')) settings.on?.('fov', (v) => { wide = clamp(v || 1, 0.8, 1.35); });

  // ---- cinematic override ----
  const cine = { on: false, w: 0, want: 1, fade: 0, fadeDur: 0.6, stale: 0, fov: 45, pos: new THREE.Vector3(), q: new THREE.Quaternion() };
  const own = { on: false, t: 0, dur: 1, in: 0, out: 0.6, a: null };       // cam.cine()
  let didCut = true, dissolving = false;
  const lastPos = new THREE.Vector3(), lastQ = new THREE.Quaternion();

  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), livePos = new THREE.Vector3(), chest = new THREE.Vector3();
  const liveQ = new THREE.Quaternion(), qr = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), m4 = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0), AXZ = new THREE.Vector3(0, 0, 1);

  const vec = (v, out) => (!v ? out : v.isVector3 ? out.copy(v) : Array.isArray(v) ? out.set(v[0], v[1], v[2]) : out.set(v.x || 0, v.y || 0, v.z || 0));
  // The drawn position if there is one (it may be interpolated between two sim steps), else the simulated one.
  const at = (who, out) => {
    const g = who?.group, p = g?.position && g.visible !== false && g.position.lengthSq() > 0 ? g.position : who?.pos;
    if (p && Number.isFinite(p.x + p.y + p.z)) out.copy(p); else if (who === G.boss) out.copy(B); else out.copy(P);
    return out;
  };

  function bossVisible() {
    const b = G.boss;
    if (!b) return false;
    if (b.move?.row?.keepLock) return true;                          // a move that wants you to watch where he went
    if (b.hidden || b.targetable === false || b.group?.visible === false) return false;
    return true;
  }

  function place(hard) {                      // straight behind the player, looking at him
    at(G.player, v1); at(G.boss, v2);
    if (G.player?.pos) { P.copy(v1); P0.copy(v1); }
    if (G.boss?.pos) { B.copy(v2); B0.copy(v2); }
    yaw = Math.atan2(B.x - P.x, B.z - P.z);
    if (Math.hypot(B.x - P.x, B.z - P.z) < 0.5) yaw = G.player?.yaw ?? yaw;
    el = 0.14; bias = 0; pitch = LOCK.nominal; side = LOCK.side * sideWant * 0.6; dist = LOCK.dist; pivotY = LOCK.pivot; fov = LOCK.fov;
    offYaw = offEl = 0; crowd = 0; headY = 4.9; lostT = 0; bossSeen = true;
    if (hard) didCut = true;
  }

  // ---------------------------------------------------------------- feel
  function shake(power = 0.3, dur) {
    if (!(power > 0)) return;
    power = Math.min(1, power);
    dur = dur || 0.18 + power * 0.55;
    let best = slots[0], low = Infinity;
    for (const s of slots) { const left = s.t < s.dur ? s.p * (1 - s.t / s.dur) : -1; if (left < low) { low = left; best = s; } }
    best.p = power; best.t = 0; best.dur = dur;
  }
  function shakeAt(pos, power = 0.4, reach = 14) {
    if (!pos) return shake(power);
    const d = Math.hypot(pos.x - P.x, pos.z - P.z);
    const f = 1 - smooth(reach * 0.25, reach, d);
    if (f > 0.02) shake(power * f);
  }
  function kick(dir, power = 0.3) {
    power *= shakeMul;
    if (!dir) { kPitch.v += power * 1.6; return; }
    vec(dir, v1);
    const l = v1.length(); if (l < 1e-5) return; v1.multiplyScalar(1 / l);
    const r = -v1.x * Math.cos(yaw) + v1.z * Math.sin(yaw);           // to the right of the picture
    kYaw.v -= r * power * 1.5; kPitch.v += v1.y * power * 1.5;
    kX.v += v1.x * power * 3.4; kY.v += v1.y * power * 2.4; kZ.v += v1.z * power * 3.4;
  }
  function punch(deg = -3) { zoom.v += deg * 20; }
  function focus(o = {}) {
    let s = leans.find((x) => !x.on) || leans[0];
    s.on = true; s.t = 0; s.dur = o.dur ?? 0.6; s.in = o.in ?? 0.14; s.out = o.out ?? 0.35;
    s.dist = o.dist || 0; s.fov = o.fov || 0; s.side = o.side || 0; s.el = o.el || 0; s.roll = o.roll || 0;
  }

  // ---------------------------------------------------------------- lock-on
  function setLock(on) {
    lockWanted = !!on;
    if (!lockWanted && locked) { locked = false; unhook(); }
    lockAge = 0;
    G.bus.emit('lock', { on: lockWanted });
  }
  function unhook() {                         // from locked to free without a jump: keep looking exactly where we look now
    const p = pitch - offEl;
    el = clamp(el + offEl, FREE.elMin, FREE.elMax); yaw = wrap(yaw + offYaw); bias = p + el; offYaw = offEl = 0;
  }
  function recenter() { recenterT = 0.35; }
  let recenterT = 0;
  function toggleLock() {
    if (!lockWanted && !bossVisible()) return recenter();
    setLock(!lockWanted);
  }

  // ---------------------------------------------------------------- the follow camera, real seconds
  const view = { aim: 0, pitch: 0, roll: 0 };
  function follow(dt) {
    const pl = G.player, bo = G.boss;
    if (!(P.x + P.y + P.z + B.x + B.z + yaw + el + pitch + dist + side + fov + headY + lift < 1e9)) { lift = 0; P.set(0, 0, 16); B.set(0, 0, -8); P0.copy(P); B0.copy(B); place(true); }   // one bad number must not cost us the picture
    at(pl, v1);
    softness = damp(softness, pl?.state === 'roll' ? 9 : 13, 8, dt);
    P.x = chase(P.x, P0.x, v1.x, softness, dt); P.z = chase(P.z, P0.z, v1.z, softness, dt); P0.copy(v1); P.y = damp(P.y, clamp(v1.y, -0.3, 3), 7, dt);

    const seen = bossVisible();
    if (seen) {
      at(bo, v2);
      if (!bossSeen) lockAge = 0;                                  // he is back from the smoke: turn, don't snap
      B.x = chase(B.x, B0.x, v2.x, 11, dt); B.z = chase(B.z, B0.z, v2.z, 11, dt); B0.copy(v2);
      // his hat. When he bends down the frame stays where it is; when he jumps, or lifts the staff over his head, it opens
      // upwards at once, so you see the blow before it falls. It closes again slowly.
      const lp = bo.headPoint || bo.lockPoint, up = bo.headPoint ? 1.0 : 1.85, air = v2.y > 0.8;
      let top = lp && Number.isFinite(lp.y) && lp.y > 0.2 ? Math.max(v2.y + 4.3, lp.y + up) : v2.y + 4.9;
      const tip = bo.crozier?.tip, m = bo.move;
      if (tip && m && (m.stage === 'windup' || m.stage === 'active') && Math.hypot(tip.x - v2.x, tip.z - v2.z) < 4.5 && tip.y < v2.y + 9) top = Math.max(top, tip.y + 0.35);
      top = clamp(top, 3.0, air ? 12.5 : 9.0);
      headY = damp(headY, top, top > headY ? 9 : 2.6, dt);
      airborne = damp(airborne, air ? 1 : 0, 6, dt);
      lostT = 0;
    } else lostT += dt;
    bossSeen = seen;
    const wasLocked = locked;
    locked = lockWanted && seen;                                   // hidden in smoke or soot: your eyes are your own until he is back
    if (locked !== wasLocked) { lockAge = 0; if (!locked) unhook(); }
    lockAge += dt;

    // hands
    let lx = 0, ly = 0;
    const look = G.input?.takeLook?.();
    if (look && !cine.on) { lx = look.x || 0; ly = look.y || 0; }
    const pad = G.input?.device === 'pad';
    idleLook = Math.abs(lx) + Math.abs(ly) > 1e-4 ? 0 : idleLook + dt;

    const dx = B.x - P.x, dz = B.z - P.z, D = Math.hypot(dx, dz);
    const near = 1 - smooth(1.8, 6.5, D), raised = smooth(5.6, 7.6, headY);
    const settle = smooth(0, 0.35, lockAge);

    let wDist, wFov, wSide, wPivot, wEl;
    if (locked) {
      // turn with him; softer when he is on top of us, and never faster than an eye can follow
      if (D > 0.35) {
        const want = Math.atan2(dx, dz), gain = lerp(2.6, 9.5, smooth(0.9, 4.2, D)) * lerp(0.55, 1, settle);
        const turn = wrap(want - yaw) * (1 - Math.exp(-gain * dt)), cap = lerp(4.2, 7.2, smooth(1, 4, D)) * dt;
        yaw = wrap(yaw + clamp(turn, -cap, cap));
      }
      offIdle = Math.abs(lx) + Math.abs(ly) > 1e-4 ? 0 : offIdle + dt;
      // a glance aside meets more and more resistance: however hard you pull, he never leaves the picture while you are locked on
      const room = (o, d, max) => (o * d > 0 ? Math.max(0, 1 - Math.abs(o) / max) : 1);
      offYaw = clamp(offYaw - lx * 0.8 * room(offYaw, -lx, 0.52), -0.52, 0.52); offEl = clamp(offEl + ly * 0.7 * room(offEl, ly, 0.3), -0.3, 0.3);
      if (offIdle > 0.15) { const k = smooth(0.15, 0.7, offIdle) * 5; offYaw = damp(offYaw, 0, k, dt); offEl = damp(offEl, 0, k, dt); }

      // he shows on the side we run to
      const v = pl?.vel; const vs = v ? -v.x * Math.cos(yaw) + v.z * Math.sin(yaw) : 0;
      sideHold = Math.abs(vs) > 1.4 && Math.sign(vs) !== sideWant ? sideHold + dt : 0;
      if (sideHold > 0.45) { sideWant = Math.sign(vs); sideHold = 0; }

      wDist = lerp(LOCK.dist, LOCK.distNear, near) + clamp(crowd * 8, 0, 2.6);
      wFov = lerp(LOCK.fov, LOCK.fovNear, near) + clamp(crowd * 20, 0, 5);
      wSide = LOCK.side * sideWant; wPivot = LOCK.pivot;
      wEl = Math.asin(clamp((lerp(LOCK.height, LOCK.heightNear, near) - LOCK.pivot) / wDist, -0.9, 0.9));
    } else {
      yaw = wrap(yaw - lx); el = clamp(el + ly, FREE.elMin, FREE.elMax);
      if (recenterT > 0 && pl) { recenterT -= dt; yaw = wrap(yaw + wrap((pl.yaw ?? yaw) - yaw) * (1 - Math.exp(-14 * dt))); el = damp(el, 0.2, 10, dt); }
      // on a stick the camera drifts along behind you, so you rarely have to steer it
      const v = pl?.vel;
      if (pad && v && idleLook > 0.7) {
        const vs = -v.x * Math.cos(yaw) + v.z * Math.sin(yaw);
        yaw = wrap(yaw - clamp(vs, -6, 6) * 0.11 * smooth(0.7, 1.6, idleLook) * dt);
      }
      wDist = FREE.dist + smooth(0.45, 1.1, el) * 1.2; wFov = FREE.fov; wSide = 0; wPivot = FREE.pivot; wEl = el; crowd = 0;
    }
    const v = pl?.vel, speed = v ? Math.hypot(v.x, v.z) : 0;
    const run = smooth(5.6, 7.4, speed);
    wFov += run * 4; wDist += run * 0.35;

    // leaning in and out
    let lRoll = 0;
    for (const s of leans) {
      if (!s.on) continue;
      s.t += dt; if (s.t >= s.dur) { s.on = false; continue; }
      const w = ease(clamp(s.t / s.in, 0, 1)) * ease(clamp((s.dur - s.t) / s.out, 0, 1));
      wDist += s.dist * w; wFov += s.fov * w; wSide += s.side * sideWant * w; wEl += s.el * w; lRoll += s.roll * w;
    }

    const kd = locked ? (crowd > 0.03 && wDist > dist ? 9 : 5) : 7;            // room for a raised staff comes quickly, going back is slow
    dist = damp(dist, Math.max(1.6, wDist), kd, dt); fov = damp(fov, wFov, 7, dt);
    side = damp(side, wSide, 1.9, dt); pivotY = damp(pivotY, wPivot, 5, dt);
    if (locked) el = damp(el, wEl, 5, dt);

    // position
    const y2 = yaw + offYaw, e2 = clamp(el + offEl, FREE.elMin, FREE.elMax);
    const fx = Math.sin(y2), fz = Math.cos(y2), rx = -fz, rz = fx;
    const piv = P.y + pivotY;
    let d = dist;
    const floor = P.y + 0.38;
    if (piv + Math.sin(e2) * d < floor) d = Math.max(1.3, (floor - piv) / Math.min(-0.02, Math.sin(e2)));   // slide along the snow, don't dig
    const flat = Math.cos(e2) * d;
    livePos.set(P.x - fx * flat + rx * side, Math.max(floor, piv + Math.sin(e2) * d), P.z - fz * flat + rz * side);
    const drift = groundHeight(livePos.x, livePos.z) + 0.5;                       // over the snowdrifts outside the ring
    lift = damp(lift, Math.max(0, drift - livePos.y), 8, dt); livePos.y += lift;

    // where to look
    let aim = y2;
    if (locked) {
      // up and down: his head under the top edge, your boots above the bottom edge
      const cb = Math.max(1, Math.hypot(B.x - livePos.x, B.z - livePos.z)), half = fov * wide * 0.5 * DEG;
      const hi = Math.atan2(headY - livePos.y, cb) - LOCK.top * half, lo = Math.atan2(P.y - livePos.y, Math.max(1, flat)) + LOCK.bottom * half;
      let want;
      if (hi <= lo) { want = clamp(LOCK.nominal, hi, lo); crowd = damp(crowd, 0, 2.5, dt); }
      else { want = lo + Math.min(lerp(0.12, 0.24, Math.max(airborne, raised * 0.7)), (hi - lo) * lerp(0.6, 0.85, Math.max(airborne, raised))); crowd = damp(crowd, Math.min(0.32, hi - lo), 7, dt); }
      pitch = damp(pitch, want, lerp(3.5, want > pitch ? 11 : 6.5, settle), dt);
      // left and right: between you and him, closer to him
      const mx = lerp(P.x, B.x, 0.72) - livePos.x, mz = lerp(P.z, B.z, 0.72) - livePos.z;
      if (mx * mx + mz * mz > 1) aim = y2 + clamp(wrap(Math.atan2(mx, mz) - yaw), -0.3, 0.3) * settle * smooth(1.2, 3, D);
      bias = pitch + el;
    } else {
      bias = damp(bias, FREE.bias, 5, dt);
      pitch = -el + bias;
    }
    view.aim = aim; view.pitch = pitch - (locked ? offEl : 0); view.roll = lRoll;
    return view;
  }

  // title, and whatever has no cinematic of its own
  function drift(dt, kind) {
    handT += dt;
    if (kind === 'title') {
      const a = Math.sin(handT * 0.05) * 0.45;
      livePos.set(Math.sin(a) * 19, 2.3 + Math.sin(handT * 0.11) * 0.4, Math.cos(a) * 19);
      fov = 38;
      v1.set(0, 5.4, -14);
    } else {
      const a = yaw + Math.PI + handT * 0.12;
      at(kind === 'won' ? G.boss : G.player, v2);
      const r = 5.5 + Math.min(4, handT * 0.35);
      livePos.set(v2.x + Math.sin(a) * r, v2.y + 1.6 + Math.min(3.5, handT * 0.4), v2.z + Math.cos(a) * r);
      fov = damp(fov, 44, 1.2, dt);
      v1.set(v2.x, v2.y + 0.7, v2.z);
    }
    m4.lookAt(livePos, v1, UP); liveQ.setFromRotationMatrix(m4);
  }

  // ---------------------------------------------------------------- cinematics
  function setCine(o) {
    if (!o) return;
    vec(o.pos, v1); vec(o.look, v2);
    if (v1.distanceToSquared(v2) < 1e-6) v2.z += 0.01;
    m4.lookAt(v1, v2, UP);
    qr.setFromRotationMatrix(m4);
    if (!cine.on) { cine.on = true; }
    cine.pos.copy(v1); cine.q.copy(qr);
    if (o.roll) cine.q.multiply(qr.setFromAxisAngle(AXZ, o.roll));
    cine.fov = o.fov || 45; cine.want = o.weight ?? 1; cine.w = cine.want; cine.fade = 0; cine.stale = 0;
  }
  function endCine(blend = 0.8) {
    own.on = false;
    if (!cine.on && cine.w <= 0) return;
    cine.on = false; cine.fadeDur = Math.max(0, blend); cine.fade = cine.fadeDur; cine.from = cine.w;
    if (!blend) { cine.w = 0; didCut = true; }
  }
  function oneShot(o) {
    own.on = true; own.t = 0; own.dur = o.dur ?? 2; own.in = o.in ?? 0; own.out = o.out ?? 0.6;
    own.a = { p0: vec(o.pos, new THREE.Vector3()), l0: vec(o.look, new THREE.Vector3()), f0: o.fov || 45, roll: o.roll || 0 };
    own.a.p1 = o.toPos ? vec(o.toPos, new THREE.Vector3()) : own.a.p0; own.a.l1 = o.toLook ? vec(o.toLook, new THREE.Vector3()) : own.a.l0; own.a.f1 = o.toFov || own.a.f0;
  }
  const s0 = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 45, roll: 0, weight: 1 };

  // ---------------------------------------------------------------- once per drawn frame, after everybody has moved
  function late() {
    if (G.paused) return;
    const dt = Math.min(0.1, G.rdt || 1 / 60), st = G.state;
    const inFight = st === 'fight' || st === 'transition' || st === 'intro';
    let r = null;

    if (own.on) {
      own.t += dt;
      const u = ease(clamp(own.t / own.dur, 0, 1)), a = own.a;
      s0.pos.lerpVectors(a.p0, a.p1, u); s0.look.lerpVectors(a.l0, a.l1, u); s0.fov = lerp(a.f0, a.f1, u); s0.roll = a.roll;
      s0.weight = own.in > 0 ? ease(clamp(own.t / own.in, 0, 1)) : 1;
      setCine(s0);
      if (own.t >= own.dur) endCine(own.out);
    }

    if (inFight) { handT = 0; r = follow(dt); }
    else { G.input?.takeLook?.(); drift(dt, st === 'title' || st === 'boot' ? 'title' : st); }

    if (r) { eul.set(r.pitch, r.aim + Math.PI, r.roll); liveQ.setFromEuler(eul); }

    // cinematic on top. If one dies without saying goodbye, the player still gets the camera back.
    if (cine.on) { cine.stale += dt; if (cine.stale > 0.35) endCine(0.5); }
    else if (cine.w > 0) {
      cine.fade -= dt;
      cine.w = cine.fadeDur > 0 ? (cine.from ?? 1) * ease(clamp(cine.fade / cine.fadeDur, 0, 1)) : 0;
    }
    const w = clamp(cine.w, 0, 1);
    camera.position.copy(livePos); camera.quaternion.copy(liveQ);
    if (w > 0) { camera.position.lerp(cine.pos, w); camera.quaternion.slerp(cine.q, w); }
    // shake: many small shocks become one, felt squared. It lies on top of everything, cinematics too (a little calmer there)
    let big = 0, rest = 0;
    for (const s of slots) {
      if (s.t >= s.dur) continue;
      s.t += dt; const x = s.p * Math.max(0, 1 - s.t / s.dur);
      if (x > big) { rest += big; big = x; } else rest += x;
    }
    const tr = Math.min(1, big + rest * 0.35), a = tr * tr * shakeMul * lerp(1, 0.65, w), t = G.rtime * 21, calm = 0.0022 * (1 - w);   // a held camera is never dead still
    eul.y = a * 0.042 * noise(t, 1) + kYaw.step(dt) + calm * noise(G.rtime * 0.5, 7);
    eul.x = a * 0.042 * noise(t, 2) + kPitch.step(dt) + calm * noise(G.rtime * 0.45, 8);
    eul.z = a * 0.05 * noise(t * 0.8, 3);
    camera.quaternion.multiply(qr.setFromEuler(eul));
    const near = w > 0.5 ? 0.6 : 1;
    camera.position.x += (a * 0.10 * noise(t, 4) + kX.step(dt)) * near; camera.position.z += (a * 0.10 * noise(t, 6) + kZ.step(dt)) * near;
    camera.position.y += (a * 0.10 * noise(t, 5) + kY.step(dt)) * near; if (w < 0.5) camera.position.y = Math.max(0.3, camera.position.y);
    else { const low = groundHeight(camera.position.x, camera.position.z) + 0.12 - camera.position.y; if (low > 0 && low < 2.5) camera.position.y += low; }   // a scene's lens never dips under the snow either

    let f = clamp(lerp(fov * wide + zoom.step(dt), cine.fov, w), 12, 100);
    if (camera.aspect < 1.6) f = clamp(2 * Math.atan(Math.tan(f * 0.5 * DEG) * 1.6 / camera.aspect) / DEG, 12, 110);   // narrow windows: keep the width of the picture
    if (Math.abs(f - camera.fov) > 0.004) { camera.fov = f; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();

    if (camera.position.distanceToSquared(lastPos) > 9 || Math.abs(camera.quaternion.dot(lastQ)) < 0.90) didCut = true;
    lastPos.copy(camera.position); lastQ.copy(camera.quaternion);
    api.didCut = didCut; didCut = false;

    // things between the lens and the player dissolve (see camfade.js)
    const c = camFadeUniform.value;
    if (inFight && w < 0.5) { at(G.player, chest); chest.y += 1.05; chest.applyMatrix4(camera.matrixWorldInverse); c.set(chest.x, chest.y, chest.z, 0.85); }
    else c.w = 0;
    const h = camFadeHim.value;                                     // and scenery that hides him
    if (bossSeen && G.boss?.lockPoint) { chest.copy(G.boss.lockPoint).applyMatrix4(camera.matrixWorldInverse); if (chest.z < -1.5) h.set(chest.x, chest.y, chest.z, 2.1); else h.w = 0; } else h.w = 0;
  }

  // ---------------------------------------------------------------- what the fight does to the camera
  const on = (name, fn) => G.bus.on(name, fn);
  on('player:hurt', (e = {}) => { const h = clamp((e.dmg || 20) / 40, 0.3, 1); shake(0.32 + h * 0.36); kick(e.dir, 0.35 + h * 0.6); punch(1.5 + h * 2.5); });
  on('player:deflect', (e = {}) => { shake(0.35, 0.22); punch(-3.4); if (e.dir) kick(e.dir, 0.4); else { v2.set(-Math.sin(yaw), 0.15, -Math.cos(yaw)); kick(v2, 0.45); } });
  on('player:block', (e = {}) => { shake(0.28, 0.2); kick(e.dir, 0.4); });
  on('player:guardbreak', (e = {}) => { shake(0.5, 0.3); kick(e.dir, 0.8); punch(3); });
  on('player:perfect', () => { focus({ dist: -0.7, fov: -5, dur: 0.55, in: 0.05, out: 0.4 }); });
  on('player:healstart', () => { focus({ dist: -0.75, fov: -3, dur: 1.3, in: 0.4, out: 0.5 }); });
  on('boss:hurt', (e = {}) => {
    if (e.crit) { shake(0.6, 0.45); kick(e.dir, 0.9); punch(-4); return; }
    shake(e.heavy ? 0.32 : 0.18, e.heavy ? 0.26 : 0.16); kick(e.dir, e.heavy ? 0.42 : 0.2);
  });
  on('boss:stagger', () => { shake(0.5, 0.4); focus({ dist: -0.9, fov: -5, dur: 1.5, in: 0.12, out: 0.8 }); });
  // he takes a deep swing: the picture breathes in with him, and lets go when the blow falls
  on('boss:move', (e = {}) => { const w = e.windup || 0; if (w >= 0.95 && !cine.on) focus({ dist: -0.3, fov: -3, dur: Math.min(2.4, w) + 0.08, in: Math.min(2.4, w) * 0.85, out: 0.1 }); });
  on('player:charged', () => { punch(-1.6); });
  on('player:riposte', () => { focus({ dist: -2.1, fov: -9, side: 0.75, el: -0.07, dur: 1.75, in: 0.22, out: 0.55 }); });   // close, over the shoulder, while the blade goes in
  on('boss:step', (e = {}) => { shakeAt(e.pos, 0.17 * (e.weight ?? 1), 11); });
  on('impact', (e = {}) => { const p = clamp(e.power ?? 0.6, 0, 1); shakeAt(e.pos, 0.3 + p * 0.5, 9 + p * 13); if (p > 0.5 && e.pos && Math.hypot(e.pos.x - P.x, e.pos.z - P.z) < 9) { kPitch.v -= p * 0.55 * shakeMul; kY.v += p * 0.9 * shakeMul; } });
  on('player:teleport', () => { if (cine.on || cine.w > 0.5) place(false); });     // moved while a cinematic runs: stand right for the hand-back
  on('boss:phase', () => { shake(0.7, 1.1); });

  const api = {
    get yaw() { return wrap(yaw + offYaw); },
    get locked() { return locked; }, get lockWanted() { return lockWanted; },
    get cineOn() { return cine.on || cine.w > 0.5; },
    get pitch() { return pitch; }, get dist() { return dist; }, camera, didCut: false,
    setLock, toggleLock, recenter, shake, shakeAt, kick, punch, focus, setCine, endCine, cine: oneShot, place,
    fixed() { if ((G.state === 'fight' || G.state === 'transition') && !cine.on && G.input?.take?.('lock')) toggleLock(); },
    late,
    reset() {
      if (!dissolving) { dissolving = true; try { camFadeScene(G.scene, [G.player?.group, G.snow?.object, G.snow?.mesh].filter(Boolean)); } catch (e) { console.warn('camfade', e); } }
      for (const s of slots) s.t = s.dur; for (const s of leans) s.on = false;
      kYaw.zero(); kPitch.zero(); kX.zero(); kY.zero(); kZ.zero(); zoom.zero();
      own.on = false; if (cine.w > 0 || cine.on) endCine(0);
      sideWant = 1; lockAge = 9; locked = lockWanted; place(true);
    },
    state(now, prev) {
      handT = 0;
      if (now === 'intro' || (now === 'fight' && prev !== 'intro' && prev !== 'transition')) { if (G.attempt <= 1) lockWanted = true; place(true); }
    },
  };
  return api;
}
