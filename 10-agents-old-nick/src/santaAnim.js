// santaAnim.js - how Saint Nicholas moves.
// Clips (santaClips.js) say where hips, fists, weapon and boots go; this file blends them, plants the boots in the
// world (they never slide: when the body moves or turns he takes a step), bends arms and legs with IK, adds weight,
// breath, flinches, the look that never leaves the player, and the lag of the sack.
import * as THREE from 'three';
import { SANTA_BONES } from './santaRig.js';
import { CLIPS as MOVES } from './moves.js';
import { V, Q, D2R, clamp, smooth, newPose, copyPose, mixPose, compileClip, evalClip, slerpDir, basisQ, makeLimb, solveLimb, swivel } from './rig.js';
import { SANTA_CLIPS, BASE_SACK, BASE_CZ } from './santaClips.js';

// channels: see santaClips.js for what they mean
export const CH = {
  ry: 'f', hp: 'v', hr: 'v', sp: 'v', ch: 'v', nk: 'v', hd: 'v', hR: 'a', hL: 'a', wR: 'd', wB: 'd', xR: 'v', wL: 'd', kL: 'd', wl: 'f', g2: 'f', gd: 'f',
  eR: 'v', eL: 'v', fL: 'v', fR: 'v', yL: 'f', yR: 'f', pL: 'f', pR: 'f', cR: 'f', cL: 'f', jw: 'f', lk: 'f', cs: 'f', cs2: 'f',
};
const UPPER = { ch: 1, nk: 1, hd: 1, hL: 1, wL: 1, kL: 1, wl: 1, eL: 1, cL: 1, jw: 1, lk: 1, g2: 1, cs2: 1 };
const LAG = { hp: 0.03, hr: 0.035, sp: 0.02, ch: 0.01, wR: -0.01, hd: -0.03, nk: -0.02 }; // hips lead, weapon and head trail
const HOLD = { cs: 0.28, cs2: 0.28, wl: 0.35, g2: 0.40, fL: 0.24, fR: 0.24, yL: 0.24, yR: 0.24, pL: 0.24, pR: 0.24 }; // these change late and quickly, not all the way between two keys
const PIV = 2.45;
const LOCO = { idle: 1, idle2: 1, walk: 1, walk2: 1, run: 1, strafe_l: 1, strafe_r: 1, back: 1 };
const M4 = new THREE.Matrix4();

export function createSantaAnim(model, { bus = null, audio = null } = {}) {
  const B = model.bones, root = model.group || model.root;
  // rest pose of the skeleton
  const bind = {}, off = {}, parent = {};
  for (const [n, p, w] of SANTA_BONES) { bind[n] = V(...w); parent[n] = p; off[n] = p ? V().subVectors(bind[n], bind[p]) : V(...w); }
  const wp = {}, wq = {}; for (const n in bind) { wp[n] = V(); wq[n] = Q(); }
  const has = (n) => !!B[n];
  const fkP = (n) => { const p = parent[n]; wp[n].copy(off[n]).applyQuaternion(wq[p]).add(wp[p]); };
  const setQ = (n, q) => { wq[n].copy(q); if (has(n)) B[n].quaternion.copy(wq[parent[n]]).invert().multiply(q); };
  const setL = (n, q) => { wq[n].multiplyQuaternions(wq[parent[n]], q); if (has(n)) B[n].quaternion.copy(q); };
  const eu = new THREE.Euler(0, 0, 0, 'YXZ'), qt = Q(), qt2 = Q();
  const setE = (n, x, y, z) => { eu.set(x * D2R, y * D2R, z * D2R); setL(n, qt.setFromEuler(eu)); };

  const limbs = {};
  for (const s of ['L', 'R']) {
    limbs['arm' + s] = makeLimb(V().subVectors(bind['fore' + s], bind['arm' + s]), V().subVectors(bind['hand' + s], bind['fore' + s]), V(0, 0, 1));
    limbs['leg' + s] = makeLimb(V().subVectors(bind['shin' + s], bind['leg' + s]), V().subVectors(bind['foot' + s], bind['shin' + s]), V(0, 0, -1));
  }
  const handBasisInv = basisQ(Q(), V(0, 0, 1), V(0, -1, 0)).invert(); // thumb side +Z, fingers -Y
  const LEG = limbs.legL.l1 + limbs.legL.l2;

  let weapon = 'sack';
  // ------------------------------------------------------------------ clips
  // each one is compiled twice: as he moves with the sack and as he moves with the crozier
  const clips = {};
  for (const n in SANTA_CLIPS) {
    const src = SANTA_CLIPS[n], mv = MOVES[n] || {}; clips[n] = {};
    for (const w of ['sack', 'cz']) {
      const pick = (o) => { const { S, C, ...r } = o; return { ...r, ...(w === 'cz' ? C : S) }; };
      const loop = !!(src.loop || mv.loop), flags = { t: 1, e: 1, cs: 1, cs2: 1, g2: 1, wl: 1, ry: 1 };
      const c = { set: w, loop, base: pick(src.base || {}), keys: src.keys.map(pick).filter((q) => loop || q.t > 0 || Object.keys(q).some((k) => !flags[k])), dur: mv.dur || src.dur };
      clips[n][w] = compileClip(CH, c, n, w === 'cz' ? BASE_CZ : BASE_SACK, HOLD);
    }
    clips[n].dur = clips[n].sack.dur;
  }
  const pickClip = (n) => clips[n] && clips[n][SANTA_CLIPS[n].set === 'cz' || weapon === 'crozier' ? 'cz' : 'sack'];
  const DEF = { ...BASE_SACK };
  const cur = newPose(CH, DEF), from = newPose(CH, DEF), tgt = newPose(CH, DEF), upP = newPose(CH, DEF), out = newPose(CH, DEF);

  const A = {
    name: 'idle', time: 0, speed: 1, clips, lookAt: null, pose: out,
    clip: clips.idle.sack, fade: 0, fadeT: 1, up: null, upT: 0, upW: 0, upFade: 0.2,
    done: false, vel: V(), onStep: null, talk: 0,
  };

  A.play = (name, o = {}) => {
    const c = pickClip(name); if (!c) { if (!A.miss) A.miss = {}; if (!A.miss[name]) { A.miss[name] = 1; console.warn('[santaAnim] no clip', name); } return A; }
    if (c.loop && A.name === name && !o.restart) { if (o.speed !== undefined) A.speed = o.speed; return A; }
    copyPose(CH, from, cur); from.ry = ((from.ry + 180) % 360 + 360) % 360 - 180;
    A.prev = A.name; A.name = name; A.clip = c; A.time = o.start || 0; A.speed = o.speed === undefined ? 1 : o.speed;
    A.fade = o.fade === undefined ? 0.15 : o.fade; A.fadeT = 0; A.done = false; reb.on = false;
    if (A.up && !LOCO[name]) A.upOut = 1; // a blow takes the arm back from whatever it was doing
    return A;
  };
  A.playUpper = (name, o = {}) => {
    if (name === 'hurt') { if (tm - lastHurt > 0.12) A.flinch(o.dir, o.power === undefined ? 0.6 : o.power); return A; }
    const c = pickClip(name); if (!c) return A; if (!LOCO[A.name]) return A; A.up = c; A.upName = name; A.upT = 0; A.upOut = 0; A.upRound = 0; A.upK = 1; A.upFade = o.fade || 0.2; A.upSpeed = o.speed || 1; return A;
  };
  A.stopUpper = () => { if (A.up) A.upT = Math.max(A.upT, A.up.dur - A.upFade); };
  // a blow lands: dir = world direction of the blow (optional), power 0..1
  A.flinch = (dir, power = 0.6) => {
    let lx = (Math.random() - 0.5) * 0.8, lz = -1;
    if (dir) { const y = root.rotation.y, c = Math.cos(y), s = Math.sin(y); lx = dir.x * c - dir.z * s; lz = dir.x * s + dir.z * c; }
    fl.vx += lz * 210 * power; fl.vz += -lx * 190 * power; fl.vy += (lx > 0 ? 1 : -1) * 150 * power; const n = Math.hypot(lx, lz) || 1; shake.x = lx / n; shake.z = lz / n; shake.p = Math.max(shake.p, Math.min(1.3, 0.35 + power * 0.8));
  };
  const shake = { x: 0, z: -1, p: 0 }; // while a blow makes the world stand still, his body shudders under it
  // his blow bounces off a deflect: the weapon is thrown back along the way it came
  A.recoil = (power = 1) => { const sp = Math.min(9, swing.length()); if (sp < 0.5) swing.set(0, 1, -1); rcV.copy(swing).normalize().multiplyScalar(-(5 + sp * 0.9) * power); rcV.y += 2.2 * power; fl.vx -= 150 * power; shake.x = 0; shake.z = -1; shake.p = Math.max(shake.p, 0.9 * power); };
  // deflected: the swing runs back the way it came, he hangs there thrown off balance, then goes on from where he is
  const REB = {}; for (const k in CH) if (!/^(ry|[fyp][LR])$/.test(k)) REB[k] = 1; // boots keep their own time
  const reb = { on: false, t: 0, from: 0, to: 0, hold: 0, p: newPose(CH, DEF) };
  A.rebound = (power = 1) => {
    const m = MOVES[A.name], h = m && m.hits && m.hits[0]; if (!h || A.clip.loop || /spin/.test(A.name) || A.time < m.hold || A.time > h[1] + 0.1) return;
    reb.on = true; reb.t = 0; reb.from = A.time; reb.to = A.time + (m.hold + (h[0] - m.hold) * 0.25 - A.time) * power; reb.hold = 0.08 + 0.24 * power; fl.vx -= 130 * power; bob.v -= 0.9 * power;
  };
  let lastHurt = -9; const swing = V(), rc = V(), rcV = V(), lastGrip = V();
  if (bus && bus.on) {
    bus.on('boss:hurt', (e) => { if (!e) return; lastHurt = tm; const k = e.kind === 'light' ? 0.55 : e.crit ? 0 : 1; if (!k) { shake.p = 1.4; shake.x = 0; shake.z = -1; } if (k) A.flinch(e.dir, k * (e.state === 'attack' ? 0.55 : 1)); });
    // he talks with his free hand, but never while he fights or writes
    let g = 0; const G_ANGRY = ['g_point', 'g_open', 'g_point'], G_CALM = ['g_open', 'g_beard', 'g_point'], G_LOW = ['g_beard', 'g_beard', 'g_open'];
    bus.on('boss:say', (e) => { if (!e || !LOCO[A.name] || A.up) return; const m = e.mood, t = String(e.text || ''); if (m === 'roar') return; const n = /come|here|closer|run|far|fetch/i.test(t) ? 'g_beckon' : (m === 'angry' ? G_ANGRY : m === 'whisper' ? G_LOW : G_CALM)[g++ % 3]; A.playUpper(n, { fade: 0.28 }); });
    bus.on('boss:phase', (e) => { A.rage = e && e.phase === 3 ? 1 : e && e.phase === 2 ? 0.4 : 0; });
    bus.on('boss:deflected', () => { A.recoil(1); A.rebound(1); }); bus.on('p:block', () => { A.recoil(0.35); A.rebound(0.3); });
  }
  const fl = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, bob = { y: 0, v: 0 };
  A.jolt = (p) => { bob.v -= p; };

  // ------------------------------------------------------------------ boots
  const mkFoot = (s) => ({ s, pos: V(), yaw: 0, y: 0, pitch: 0, step: 0, dur: 0.3, h: 0.12, sy: 0, from: V(), fy: 0, follow: false, off: V(), offY: 0, want: V(), wy: 0, lift: 0, hist: 0, dy: 0 });
  const turnTo = (f, k) => { f.dy += wrap(f.wy - f.fy - f.dy); f.yaw = f.fy + f.dy * k; }; // follows a body that spins right round without flipping
  const feet = [mkFoot('L'), mkFoot('R')]; let firstFrame = true, gait = 0, gaitW = 0, air = false;
  const lastRoot = V(), lastYaw = { v: 0 }, gv = { yaw: 0 };
  function land(f, power) {
    f.y = 0; f.step = 0; f.follow = false; f.hist = 0; bob.v -= 0.5 * power;
    const e = { side: f.s, pos: V(f.pos.x, root.position.y, f.pos.z), power, yaw: f.yaw };
    if (A.onStep) A.onStep(e); if (bus && !A.mute) bus.emit('boss:step', e);
  }
  const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

  // a boot trails only as far as the leg reaches without pulling him down; after that it is dragged along through the snow
  function drag(f, c, s, dip = 0.09) {
    const o = off['leg' + f.s], lx = o.x + cur.hp.x, lz = o.z + cur.hp.z, jx = root.position.x + lx * c + lz * s, jz = root.position.z - lx * s + lz * c, dx = f.pos.x - jx, dz = f.pos.z - jz, d = Math.hypot(dx, dz);
    const h = bind.hips.y + o.y + cur.hp.y - 0.17 - f.y - Math.sin(clamp(f.pitch, 0, 70) * D2R) * 0.24 - dip, r = Math.sqrt(Math.max(0.2, (LEG * 0.99) ** 2 - h * h)); if (d > r) { f.pos.x = jx + dx * r / d; f.pos.z = jz + dz * r / d; }
  }
  let setOff = false, hurry = 0; const raw = V(); // how fast the brain moves him right now, not smoothed: lunges last a tenth of a second
  function updateFeet(dt, loco) {
    const ryaw = root.rotation.y + tgtRy * D2R, c = Math.cos(ryaw), s = Math.sin(ryaw), rp = root.position;
    for (const f of feet) {
      const p = f.s === 'L' ? cur.fL : cur.fR; f.want.set(rp.x + p.x * c + p.z * s, 0, rp.z - p.x * s + p.z * c);
      f.wy = ryaw + ((f.s === 'L' ? cur.yL : cur.yR)) * D2R; f.lift = p.y; f.pp = f.s === 'L' ? cur.pL : cur.pR;
    }
    if (firstFrame) { for (const f of feet) { f.pos.copy(f.want); f.yaw = f.wy; f.y = f.lift; } }
    const sp = Math.hypot(A.vel.x, A.vel.z), nowAir = rp.y > 0.05;
    if (nowAir) { air = true; for (const f of feet) { f.pos.copy(f.want); f.yaw = f.wy; f.y = f.lift; f.pitch += (f.pp - f.pitch) * Math.min(1, dt * 12); f.step = 0; f.follow = false; } return; }
    if (air) { air = false; for (const f of feet) { f.pos.copy(f.want); f.yaw = f.wy; land(f, 1); } bob.v -= 2.2; }
    // ---- walking: a steady gait driven by how fast the brain moves him
    const walking = loco && sp > 0.25; gaitW += ((walking ? 1 : 0) - gaitW) * Math.min(1, dt * 7);
    if (walking && !setOff) { const b = (f) => f.pos.x * A.vel.x + f.pos.z * A.vel.z; gait = b(feet[0]) <= b(feet[1]) ? 0 : 0.5; hurry = 1; } // sets off with the boot that stands behind, and the first steps are quick
    setOff = walking; hurry = Math.max(0, hurry - dt / 0.7);
    if (walking) {
      const sw = clamp(0.36 + 0.052 * sp, 0.36, 0.66), T = clamp(Math.min(1.52 - 0.112 * sp, 1.55 / (sp * (1 - sw))), 0.46, 1.5), /* never a longer stride than his legs */ run = smooth((sp - 3.2) / 2); const q = 1 + 1.1 * hurry; gait = (gait + dt / T * q) % 1;
      feet.forEach((f, i) => {
        const ph = (gait + (i ? 0.5 : 0)) % 1; f.follow = false;
        if (ph < sw) {
          const u = ph / sw; if (!f.step || !f.g) { f.step = 1e-3; f.g = true; f.from.copy(f.pos); f.fy = f.yaw; f.dy = 0; f.p0 = f.pitch; }
          const rem = ((1 - u) * sw * T + (1 - sw) * T * 0.4) / q, k = smooth(clamp(u * 1.06, 0, 1));
          f.pos.x = f.from.x + (f.want.x + A.vel.x * rem - f.from.x) * k; f.pos.z = f.from.z + (f.want.z + A.vel.z * rem - f.from.z) * k;
          turnTo(f, k); f.y = Math.sin(Math.PI * Math.pow(u, 0.8)) * (0.17 + 0.20 * run); f.pitch = u < 0.4 ? f.p0 + (34 + 30 * run - f.p0) * smooth(u / 0.4) : 34 + 30 * run - (50 + 30 * run) * smooth((u - 0.4) / 0.6); f.u = u;
        } else {
          if (f.step) { f.g = false; land(f, clamp(0.35 + sp * 0.09, 0.3, 1)); }
          const fx = rp.x - f.pos.x, fz = rp.z - f.pos.z, beh = (fx * A.vel.x + fz * A.vel.z) / (sp || 1); // heel lifts as the body passes over
          f.pitch += (clamp((beh - 0.25) * 62, 0, 46) - f.pitch) * Math.min(1, dt * 20); f.y = 0; drag(f, c, s, 0.24);
        }
      });
      return;
    }
    // ---- otherwise: authored steps are followed, everything else stays planted until it is too far off
    const rs = Math.hypot(raw.x, raw.z), fast = !loco && rs > 1.6, ahead = (f) => (f.want.x * raw.x + f.want.z * raw.z) / (rs || 1), front = fast ? (ahead(feet[0]) > ahead(feet[1]) ? feet[0] : feet[1]) : null;
    feet.forEach((f, i) => {
      const o = feet[1 - i], tb = rs > 0.6 ? ((f.want.x - f.pos.x) * raw.x + (f.want.z - f.pos.z) * raw.z) / rs : 0, heel = Math.max(f.pp, clamp((tb - 0.2) * 95, 0, 48)); // left behind: up on the toes
      if (f.g && f.step) { f.g = false; f.follow = false; f.step = 1e-3; f.from.copy(f.pos); f.fy = f.yaw; f.dy = 0; f.sy = f.y; f.fast = false; f.dur = 0.22; } // the gait was cut short: finish the step
      if (f.lift > 0.02) {
        if (!f.follow) { f.follow = true; f.step = 0; f.off.subVectors(f.pos, f.want); f.offY = wrap(f.yaw - f.wy); }
        const k = Math.exp(-dt * 9); f.off.multiplyScalar(k); f.offY *= k; f.pos.addVectors(f.want, f.off); f.yaw = f.wy + f.offY; f.y += (f.lift - f.y) * Math.min(1, dt * 30); f.hist = Math.max(f.hist, f.lift);
        f.pitch += (f.pp - f.pitch) * Math.min(1, dt * 18); drag(f, c, s); return;
      }
      if (f.follow) { land(f, clamp(0.3 + f.hist * 1.6, 0.3, 1)); return; }
      if (f.step) {
        f.step += dt / f.dur; const u = Math.min(1, f.step), k = smooth(u), lead = f.fast ? 0.02 : Math.max(0, 1 - u) * f.dur + 0.06, lv = f.fast ? raw : A.vel;
        f.pos.x = f.from.x + (f.want.x + lv.x * lead - f.from.x) * k; f.pos.z = f.from.z + (f.want.z + lv.z * lead - f.from.z) * k; turnTo(f, k);
        f.y = (f.sy || 0) * (1 - k) + Math.sin(Math.PI * u) * f.h; f.pitch += (Math.sin(Math.PI * u) * 22 + f.pp * u - f.pitch) * Math.min(1, dt * 18); drag(f, c, s);
        if (u >= 1) { f.sy = 0; land(f, 0.3 + f.h); } return;
      }
      f.y = 0; f.pitch += (heel - f.pitch) * Math.min(1, dt * (heel > f.pitch ? 34 : 14)); drag(f, c, s);
      const e = Math.hypot(f.pos.x - f.want.x, f.pos.z - f.want.z), ye = Math.abs(wrap(f.yaw - f.wy)), lim = loco ? 0.24 : fast ? 0.12 : 0.34; if (fast && f !== front && !o.step && !o.follow && e < 1.0) return; // in a lunge the front boot goes first
      if (((e > lim || ye > 0.55) && !(o.step && o.step < 0.75) && !o.follow) || e > 1.0 || ye > 1.5) {
        f.step = 1e-3; f.sy = 0; f.from.copy(f.pos); f.fy = f.yaw; f.dy = 0; f.h = clamp(0.09 + e * 0.12 + ye * 0.03, 0.08, 0.26); f.fast = fast; f.dur = fast ? clamp(0.24 - rs * 0.008, 0.13, 0.22) : clamp(0.34 - e * 0.10 - Math.max(0, ye - 0.6) * 0.12, 0.17, 0.34);
      }
    });
  }

  // ------------------------------------------------------------------ solve
  const look = { yaw: 0, pitch: 0 }, t1 = V(), t2 = V(), t3 = V(), t4 = V(), gR = V(), gL = V(), dR = V(), dL = V(), dB = V(), T = V(), mid = V(), qa = Q(), qb = Q(), qh = Q(), pole = V(), chestM = new THREE.Matrix4(), chestQ = Q(), knee = V(), an = V(), ax = V();
  let tgtRy = 0, tm = 0, spd = 0, breath = 0, bph = 0;
  const sackP = V(), sackV = V(), wNeck = V(), wT = V(); let sackInit = false;

  const armSt = {}; for (const s of ['L', 'R']) armSt[s] = { on: false, prev: V(0, -1, 0), p: V(0, -1, 0), f: V(0, -1, 0), fn: V(0, -1, 0), q: Q() };
  const limQ = (q, prev, max) => { const a = prev.angleTo(q); if (a > max) { qt2.copy(prev).slerp(q, max / a); q.copy(qt2); } };
  function arm(s, grip, dir, fing, w, useSack, curl, dt) {
    const st = armSt[s];
    const C = 'clav' + s, U = 'arm' + s, F = 'fore' + s, H = 'hand' + s, L = limbs[U], m = s === 'L' ? 1 : -1;
    fkP(C); wq[C].copy(wq.chest); fkP(U); t1.subVectors(grip, wp[U]).applyQuaternion(qt2.copy(wq.chest).invert()); const rch = clamp(t1.length() / (L.l1 + L.l2), 0, 1.2); t1.normalize();
    eu.set(0, -m * clamp(t1.z, -0.8, 1) * 17 * rch * D2R, m * clamp(t1.y + 0.45, -0.1, 1.45) * 17 * D2R + (s === 'L' ? 1 : -1) * breath * 0.03); setL(C, qt.setFromEuler(eu)); fkP(U);
    T.copy(grip); pole.copy(s === 'L' ? out.eL : out.eR).applyQuaternion(wq.chest);
    const go = off['grip' + s];
    for (let it = 0; it < 3; it++) {
      if (it) T.copy(grip).sub(t4.copy(go).applyQuaternion(qh));
      solveLimb(L, wp[U], T, pole, qa, qb, mid, st, dt);
      const fd = t2.subVectors(T, mid).normalize();
      if (useSack) { // the fist bends half way towards the pull of the sack
        const bend = Math.acos(clamp(fd.dot(dir), -1, 1)); slerpDir(t3, fd, dir, bend > 0.01 ? Math.min(0.55, 1.15 / bend) : 0); qh.setFromUnitVectors(fd, t3).multiply(qb); if (st.on) limQ(qh, st.q, dt * 24);
      } else {
        const f = t3; if (fing) f.copy(fing); else f.copy(fd).addScaledVector(dir, 0.1);
        f.addScaledVector(dir, -f.dot(dir)); if (f.lengthSq() < 1e-4) f.set(0, -1, 0).addScaledVector(dir, dir.y); f.normalize();
        if (st.on) swivel(f, f, st.f, dir, dt * 20); st.fn.copy(f);
        basisQ(qh, dir, f).multiply(handBasisInv); if (w < 1) { qt.copy(qb).slerp(qh, w); qh.copy(qt); if (st.on) limQ(qh, st.q, dt * 22); }
      }
    }
    if (useSack) st.fn.set(0, -1, 0).applyQuaternion(qh); st.prev.copy(st.p); st.f.copy(st.fn); st.q.copy(qh); st.on = true;
    setQ(U, qa); fkP(F);
    qt.copy(qb).invert().multiply(qh); let ang = 2 * Math.atan2(-qt.y, qt.w); if (ang > Math.PI) ang -= 2 * Math.PI; if (ang < -Math.PI) ang += 2 * Math.PI; // half the twist of the hand goes into the forearm
    qb.multiply(qt.setFromAxisAngle(ax.set(0, -1, 0), ang * 0.5 * (1 - smooth((Math.abs(ang) - 1.9) / 1.2)))); setQ(F, qb); fkP(H); setQ(H, qh); fkP('grip' + s); setL('grip' + s, qt.identity());
    setE('fingers' + s, -curl * 95, 0, 0); if (has('thumb' + s)) setE('thumb' + s, -curl * 40, 0, m * curl * 35);
  }

  function solve(dt) {
    const ryaw = root.rotation.y + out.ry * D2R;
    eu.set(0, out.ry * D2R, 0); B.root.rotation.y = out.ry * D2R; wq.root.identity(); wp.root.set(0, 0, 0);
    // boots in the frame of the root
    const c = Math.cos(ryaw), s = Math.sin(ryaw), rp = root.position;
    for (const f of feet) { const dx = f.pos.x - rp.x, dz = f.pos.z - rp.z; (f.l || (f.l = V())).set(dx * c - dz * s, f.y, dx * s + dz * c); f.ly = wrap(f.yaw - ryaw); }
    // hips: weight goes over the standing leg, height follows what the legs can reach
    const hx = out.hp.x, hz = out.hp.z; let hy = out.hp.y + bob.y;
    if (gaitW > 0.01) {
      const run = smooth((spd - 3.2) / 2), a = gait * Math.PI * 2; // left foot swings in the first half
      out.hp.x += -Math.sin(a) * 0.085 * gaitW * (1 - run * 0.6); hy += (-0.05 - run * 0.10 + Math.cos(a * 2 + 0.6) * (0.028 + run * 0.05)) * gaitW;
      const yw = Math.cos(a + 0.35) * gaitW; out.hr.y += -yw * (5 + run * 9); out.hr.z += Math.sin(a) * 3.2 * gaitW; out.sp.y += yw * (3 + run * 6); out.ch.y += yw * (5 + run * 10); out.ch.z += -Math.sin(a) * 2.6 * gaitW; out.hd.z += Math.sin(a) * 1.5 * gaitW;
      const lf = t1.set(A.vel.x * c - A.vel.z * s, 0, A.vel.x * s + A.vel.z * c); out.sp.x += clamp(lf.z * 2.6, -7, 17) * gaitW; out.sp.z += clamp(-lf.x * 2.2, -7, 7) * gaitW;
      out.hL.z += Math.cos(a + 0.5) * (0.20 + run * 0.34) * gaitW * (1 - out.g2) * (1 - A.upW); out.hL.y += (0.05 + run * 0.34) * gaitW * (1 - out.g2) * (1 - A.upW); if (run > 0) out.eL.z -= run * 0.6;
      if (A.clip.set === 'cz') out.hR.z += -Math.cos(a + 0.5) * 0.10 * gaitW;
    }
    eu.set(out.hr.x * D2R, out.hr.y * D2R, out.hr.z * D2R); qt.setFromEuler(eu);
    let drop = 0;
    for (const f of feet) { t1.copy(off['leg' + f.s]).applyQuaternion(qt); const dx = f.l.x - (t1.x + out.hp.x), dz = f.l.z - (t1.z + out.hp.z), up = Math.sin(clamp(f.pitch, 0, 70) * D2R) * 0.24, h = Math.sqrt(Math.max(0.05, (LEG * 0.992) ** 2 - dx * dx - dz * dz)) + 0.17 + f.y + up - (bind.hips.y + t1.y); if (f.y < 0.12) drop = Math.min(drop, h - hy); }
    A.dropS = (A.dropS || 0) + (drop - (A.dropS || 0)) * (drop < (A.dropS || 0) ? 1 : Math.min(1, dt * 9)); hy += A.dropS;
    wp.hips.set(out.hp.x + 0, bind.hips.y + hy, out.hp.z); if (has('hips')) B.hips.position.copy(wp.hips).sub(bind.root); setL('hips', qt);
    out.hp.x = hx; out.hp.z = hz;
    const br = breath;
    fkP('spine'); setE('spine', out.sp.x + fl.x * 0.45 - br * 0.6, out.sp.y + fl.y * 0.4, out.sp.z + fl.z * 0.45);
    fkP('chest'); setE('chest', out.ch.x + fl.x * 0.55 - br * 1.6, out.ch.y + fl.y * 0.6, out.ch.z + fl.z * 0.55);
    // eyes on the player
    let ty = 0, tp = 0; const la = A.lookAt || (window.G && window.G.player && window.G.player.pos);
    if (la) {
      t1.set(la.x - rp.x, la.y + (la.isEye ? 0 : 1.35) - rp.y, la.z - rp.z); t2.set(t1.x * c - t1.z * s, t1.y, t1.x * s + t1.z * c).sub(wp.chest); t2.y -= 0.7; t2.applyQuaternion(qt2.copy(wq.chest).invert());
      ty = Math.atan2(t2.x, t2.z) / D2R; tp = -Math.atan2(t2.y, Math.hypot(t2.x, t2.z)) / D2R; if (Math.abs(ty) > 115) ty = 0; ty = clamp(ty, -66, 66); tp = clamp(tp, -34, 30);
    }
    const kk = 1 - Math.exp(-dt * 7); look.yaw += (ty * out.lk - look.yaw) * kk; look.pitch += (tp * out.lk - look.pitch) * kk;
    // he may roar at the sky, but whoever stands in front of him must always see a face, not only a beard
    let nx = out.nk.x + look.pitch * 0.4 + fl.x * 0.25, hx1 = out.hd.x + look.pitch * 0.55 - fl.x * 0.35;
    const up = Math.asin(clamp(t1.set(0, 0, 1).applyQuaternion(wq.chest).y, -1, 1)) / D2R - nx - hx1 - 24; if (up > 0) { const cut = up - 9 * (1 - Math.exp(-up / 9)); nx += cut * 0.4; hx1 += cut * 0.6; }
    fkP('neck'); setE('neck', nx, out.nk.y + look.yaw * 0.45, out.nk.z + fl.z * 0.2);
    fkP('head'); setE('head', hx1, out.hd.y + look.yaw * 0.55, out.hd.z + look.yaw * 0.04);
    fkP('jaw'); setE('jaw', out.jw + A.talk * 24, 0, 0);
    // fists: authored in the frame of the root; 'cs' = 1 carries them along with the chest (idle, walk)
    chestQ.copy(wq.chest); const carry = (h, d, k, oh, od) => { if (k > 0.001) { t1.copy(h).sub(bind.chest).applyQuaternion(chestQ).add(wp.chest); oh.lerpVectors(h, t1, k); if (od) { t1.copy(d).normalize(); t2.copy(t1).applyQuaternion(chestQ); od.lerpVectors(t1, t2, k).normalize(); } } else { oh.copy(h); if (od) od.copy(d).normalize(); } };
    carry(out.hR, out.wR, out.cs, gR, dR); carry(out.hL, out.wL, out.cs2, gL, dL);
    const sack = weapon === 'sack';
    if (dt > 0) { rcV.addScaledVector(rc, -150 * dt).multiplyScalar(Math.exp(-13 * dt)); rc.addScaledVector(rcV, dt); if (rc.lengthSq() > 0.5) rc.setLength(0.7); if (!isFinite(rc.x + rcV.x)) { rc.set(0, 0, 0); rcV.set(0, 0, 0); } }
    if (rc.lengthSq() > 1e-5) { gR.add(rc); dR.addScaledVector(rc, 0.75).normalize(); }
    if (A.held > 0.01) { const j = A.held; gR.x += Math.sin(tm * 47) * 0.012 * j; gR.y += Math.sin(tm * 61 + 1) * 0.012 * j; dR.x += Math.sin(tm * 53 + 2) * 0.012 * j; out.ch.y += 0; } // he strains while he holds a blow back
    arm('R', gR, dR, !sack && out.xR.lengthSq() > 0.01 ? out.xR : null, 1, sack, out.cR, dt);
    gR.copy(wp.gripR); if (dt > 0) { t1.subVectors(gR, lastGrip).divideScalar(dt); if (t1.lengthSq() < 900) swing.lerp(t1, 0.4); } lastGrip.copy(gR);
    if (has('sack')) {
      if (sack) {
        qt.copy(wq.gripR); t1.set(0, -1, 0).applyQuaternion(qt); qa.setFromUnitVectors(t1, dR).multiply(qt); fkP('sack'); setQ('sack', qa); fkP('sackBody');
        // the bag itself is a heavy pendulum
        carry(out.hR, out.wB, out.cs, t4, dB); if (out.cs < 0.5) dB.copy(dR);
        M4.compose(rp, qt2.setFromAxisAngle(ax.set(0, 1, 0), ryaw), t4.set(1, 1, 1)); wNeck.copy(wp.sackBody).applyMatrix4(M4); wT.copy(dB).applyQuaternion(qt2).multiplyScalar(0.70).add(wNeck);
        if (!sackInit || sackP.distanceToSquared(wT) > 9) { sackP.copy(wT); sackV.set(0, 0, 0); sackInit = true; }
        if (dt > 0) {
          const n = 2, h = Math.min(dt, 0.034) / n, st = out.cs > 0.5 ? 130 : 1500, dm = out.cs > 0.5 ? 9 : 46;
          for (let i = 0; i < n; i++) { t1.subVectors(wT, sackP).multiplyScalar(st).addScaledVector(sackV, -dm); t1.y -= 6; sackV.addScaledVector(t1, h); sackP.addScaledVector(sackV, h); if (sackP.y < rp.y + 0.46) { sackP.y = rp.y + 0.46; sackV.y = Math.max(0, sackV.y); sackV.multiplyScalar(0.9); } }
        }
        t1.subVectors(sackP, wNeck).normalize().applyQuaternion(qt2.invert()); t2.set(0, -1, 0).applyQuaternion(qa); if (t1.dot(t2) < -0.35) t1.addScaledVector(t2, 1.0).normalize(); qb.setFromUnitVectors(t2, t1).multiply(qa); setQ('sackBody', qb);
      } else { sackInit = false; }
    }
    if (out.g2 > 0.01) { // left hand on the weapon as well
      t4.copy(gR).addScaledVector(dR, out.gd); if (sack) t4.addScaledVector(t1.set(1, 0, 0).applyQuaternion(chestQ), 0.12); gL.lerp(t4, out.g2); dL.lerp(sack ? t1.set(0.4, 0.2, 0.9).applyQuaternion(chestQ).normalize() : dR, out.g2).normalize();
      arm('L', gL, dL, null, sack ? 0.3 : Math.max(out.wl, out.g2), false, Math.max(out.cL, out.g2), dt);
    } else { let k = null; if (out.wl > 0.01) { k = t4.copy(out.kL).applyQuaternion(qt2.identity().slerp(chestQ, out.cs2)).normalize(); k = kLv.copy(k); } arm('L', gL, dL, k, out.wl, false, out.cL, dt); }
    // legs
    for (const f of feet) {
      const L = 'leg' + f.s, K = 'shin' + f.s, F = 'foot' + f.s, m = f.s === 'L' ? 1 : -1; fkP(L);
      eu.set(f.pitch * D2R, f.ly + m * 9 * D2R, 0); qh.setFromEuler(eu); const y = f.ly + m * 9 * D2R, tz = 0.24;
      an.set(0, 0.17, f.pitch > 0 ? -tz : 0).applyQuaternion(qh); const k = f.pitch > 0 ? tz : 0; an.x += f.l.x + Math.sin(y) * k; an.z += f.l.z + Math.cos(y) * k; an.y += f.y;
      pole.set(Math.sin(y) + m * 0.22, 0.06, Math.cos(y)); solveLimb(limbs[L], wp[L], an, pole, qa, qb, knee);
      setQ(L, qa); fkP(K); setQ(K, qb); fkP(F); setQ(F, qh); setE('toe' + f.s, -clamp(f.pitch, 0, 55) * 0.85, 0, 0);
    }
  }
  const kLv = V();
  // follows model.setWeapon by itself; a clip that is running goes on as the version for the other weapon
  A.setWeapon = (w) => { if (w === 'both' || w === 'none') w = weapon; if (w === weapon) return; weapon = w; if (A.name) A.clip = pickClip(A.name); if (A.up) A.up = pickClip(A.upName); };
  if (model.setWeapon) { const o = model.setWeapon; model.setWeapon = function (w, ...r) { A.setWeapon(w); return o.call(this, w, ...r); }; }

  // ------------------------------------------------------------------ frame
  const v1 = V();
  A.update = (dt) => {
    dt = clamp(dt || 0, 0, 0.05); tm += dt;
    const rp = root.position;
    if (firstFrame) { lastRoot.copy(rp); lastYaw.v = root.rotation.y; }
    if (dt > 0) { v1.subVectors(rp, lastRoot).divideScalar(dt); v1.y = 0; if (v1.lengthSq() > 900) { v1.set(0, 0, 0); firstFrame = true; sackInit = false; } raw.copy(v1); A.vel.lerp(v1, 1 - Math.exp(-dt * 12)); lastRoot.copy(rp); }
    spd = Math.hypot(A.vel.x, A.vel.z);
    const c = A.clip, t0 = A.time; A.time += dt * A.speed; if (c.loop) A.time %= c.dur; else if (A.time >= c.dur) { A.time = c.dur; A.done = true; }
    copyPose(CH, tgt, defaultsOf(c)); evalClip(CH, c, A.time, tgt, PIV, LAG, from, HOLD);
    if (reb.on) {
      reb.t += dt * A.speed; const u = Math.min(1, reb.t / 0.15), w = 1 - smooth((reb.t - reb.hold) / 0.42);
      if (w <= 0) reb.on = false; else { copyPose(CH, reb.p, defaultsOf(c)); evalClip(CH, c, reb.from + (reb.to - reb.from) * (1 - Math.pow(1 - u, 3)), reb.p, PIV, LAG, from, HOLD); mixPose(CH, tgt, tgt, reb.p, w, PIV, REB); }
    }
    A.fadeT += dt; const k = A.fade > 0 ? smooth(A.fadeT / A.fade) : 1;
    if (k < 1) mixPose(CH, cur, from, tgt, k, PIV); else copyPose(CH, cur, tgt);
    if (A.up) { // upper body layer
      A.upT += dt * A.upSpeed; const u = A.up, again = SANTA_CLIPS[A.upName].again && !A.upOut; if (again && A.upT >= u.dur) { A.upT -= u.dur; A.upRound = 1; } if (A.upOut) A.upK = Math.max(0, A.upK - dt / 0.13); A.upW = Math.min(A.upRound ? 1 : smooth(A.upT / A.upFade), SANTA_CLIPS[A.upName].again ? 1 : smooth((u.dur - A.upT) / 0.3)) * A.upK; if (A.upOut && A.upK <= 0) A.upT = u.dur; copyPose(CH, upP, defaultsOf(u)); evalClip(CH, u, A.upT, upP, PIV, LAG);
      if (A.upW > 0) mixPose(CH, cur, cur, upP, A.upW, PIV, UPPER); if (A.upT >= u.dur) { A.up = null; A.upW = 0; }
    }
    tgtRy = cur.ry; updateFeet(dt, !!LOCO[A.name]); firstFrame = false;
    for (const f of feet) if (!isFinite(f.pos.x + f.pos.z + f.y + f.yaw + f.pitch)) { f.pos.copy(f.want); f.yaw = f.wy; f.y = 0; f.pitch = 0; f.step = 0; f.follow = false; f.g = false; }
    if (!isFinite(bob.y + bob.v)) bob.y = bob.v = 0; if (!isFinite(fl.x + fl.y + fl.z + fl.vx + fl.vy + fl.vz)) fl.x = fl.y = fl.z = fl.vx = fl.vy = fl.vz = 0; if (!isFinite(look.yaw + look.pitch)) look.yaw = look.pitch = 0;
    if (!isFinite(sackP.x + sackP.y + sackP.z + sackV.x + sackV.y + sackV.z)) { sackInit = false; sackV.set(0, 0, 0); } if (!isFinite(A.vel.x + A.vel.z)) A.vel.set(0, 0, 0); if (!isFinite(A.dropS || 0)) A.dropS = 0;
    copyPose(CH, out, cur);
    A.held = (A.held || 0) + ((A.speed < 0.2 && !c.loop && !A.done ? 1 : 0) - (A.held || 0)) * Math.min(1, dt * 8); if (A.held > 0.01) { const j = A.held * Math.sin(tm * 3.1); out.hp.y -= A.held * 0.05; out.sp.y += j * 1.2; out.ch.x += j * 1.5; }
    // springs: flinch, footfall
    const sp = (o, k1, d1) => { o.v += (-o.y * k1 - o.v * d1) * dt; o.y += o.v * dt; }; sp(bob, 190, 17); bob.y = clamp(bob.y, -0.3, 0.12);
    for (const a of ['x', 'y', 'z']) { fl['v' + a] += (-fl[a] * 260 - fl['v' + a] * 20) * dt; fl[a] = clamp(fl[a] + fl['v' + a] * dt, -22, 22); }
    A.rageS = (A.rageS || 0) + ((A.rage || 0) - (A.rageS || 0)) * Math.min(1, dt); bph += dt * (1.75 + 1.7 * A.rageS); breath = Math.sin(bph) * (0.8 + 0.5 * clamp(spd / 4, 0, 1) + 0.9 * A.rageS); // angrier: faster, deeper breath
    if (LOCO[A.name]) { const w = Math.sin(tm * 0.8); out.hp.x += w * 0.028 * (1 - gaitW); out.hr.z += w * 1.1 * (1 - gaitW); out.ch.z -= w * 1.3 * (1 - gaitW); out.hd.z += Math.sin(tm * 0.53) * 1.6; }
    if (shake.p > 0.02) { const j = Math.sin(performance.now() * 0.2), q = shake.p; out.hp.x += shake.x * q * (0.022 + 0.020 * j); out.hp.z += shake.z * q * (0.022 + 0.020 * j); out.ch.z += -shake.x * q * (1.5 + 2.2 * j); out.ch.x += shake.z * q * (1.2 + 1.8 * j); out.hd.z += q * 2.0 * j; if (dt > 0.003) shake.p *= Math.exp(-dt * 16); }
    let lv = 0; if (audio && audio.voiceLevel) lv = audio.voiceLevel() || 0; A.talk += (clamp(lv * 1.5, 0, 1) - A.talk) * Math.min(1, dt * 26);
    solve(dt);
  };
  const defs = {}; function defaultsOf(c) { const k = c.set === 'cz' ? 'cz' : 'sack'; return defs[k] || (defs[k] = newPose(CH, c.set === 'cz' ? BASE_CZ : BASE_SACK)); }
  A.reset = () => { shake.p = 0; reb.on = false; rc.set(0, 0, 0); rcV.set(0, 0, 0); A.rage = A.rageS = 0; A.lookAt = null; A.name = ''; A.up = null; A.upW = 0; firstFrame = true; sackInit = false; armSt.L.on = armSt.R.on = false; fl.x = fl.y = fl.z = fl.vx = fl.vy = fl.vz = 0; bob.y = bob.v = 0; gait = 0; gaitW = 0; A.vel.set(0, 0, 0); A.speed = 1; A.play('idle', { fade: 0 }); copyPose(CH, cur, tgt); };
  A.feet = feet;
  return A;
}
