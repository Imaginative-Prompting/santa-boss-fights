// OLD NICK - hero animation. Everything is solved from intent: where the grip is, where the blade points, where the feet stand.
// Clips are spline keys over those channels, arms and legs are IK, transitions are inertial (momentum carries over), feet lock to the snow.
import * as THREE from 'three';
import { HERO, SPEED } from './heroMoves.js';
import { CLIPS, CH, N, BASE, RELAX } from './heroClips.js';

const D = Math.PI / 180, TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = a => ((a + 540) % 360 + 360) % 360 - 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const UPPER = new Float32Array(N); for (let i = CH.spine; i < CH.fL; i++) UPPER[i] = 1; for (let i = CH.sP; i < N; i++) UPPER[i] = 1;
const LEG = [.43, .4002], ARM = [.285, .25], ANKLE = .09, GRIP = [.03, .085];

export function createHeroAnim(hero, { bus } = {}) {
  const B = hero.bones, rest = hero.bind;
  const cur = new Float32Array(N), tgt = new Float32Array(N), off = new Float32Array(N), vel = new Float32Array(N), prev = new Float32Array(N), tmp = new Float32Array(N), ov = new Float32Array(N), loc = new Float32Array(N), out = new Float32Array(N);
  let clip = null, name = null, t = 0, speed = 1, fadeW = 14, looping = false;
  let ovName = null, ovT = 0, ovW = 0, ovLast = null, phase = 0, moveW = 0, lockW = 1, sprintW = 0, time = 0, charge = 0, kindle = 0, tired = 0, hurtW = 0;
  const loco = { x: 0, z: 0, speed: 0, locked: false, sprint: false, turn: 0, exhausted: false, hurt: 0 }, sm = { x: 0, z: 0, turn: 0, ax: 0, az: 0 };
  const look = { on: false, p: V(), yaw: 0, pitch: 0, w: 0 };
  let hipYawS = 0;
  const flinch = { x: 0, z: 0, vx: 0, vz: 0 }, sway = { x: 0, y: 0, vx: 0, vy: 0 };
  const feet = [0, 1].map(i => ({ i, side: i ? 'R' : 'L', mode: 'free', P: V(), from: V(), t: 0, dur: .17, cool: 0, drag: 0, yaw: 0, init: false, air: false, out: V(), outYaw: 0, pitch: 0 }));
  const lamp = { p: V(), v: V(), init: false }, lastPos = V(), gq = Q(), gqi = Q();

  // ------------------------------------------------------------ spline sampling
  function sample(c, time_, o) {
    for (let ch = 0; ch < N; ch++) {
      const k = c.tracks[ch]; if (!k) { o[ch] = BASE[ch]; continue; } const n = k.length / 3; if (time_ <= k[0]) { o[ch] = k[1]; continue; } if (time_ >= k[(n - 1) * 3]) { o[ch] = k[(n - 1) * 3 + 1]; continue; }
      let i = 0; while (i < n - 2 && time_ > k[(i + 1) * 3]) i++; const a = i * 3, h = k[a + 3] - k[a], s = (time_ - k[a]) / h, s2 = s * s, s3 = s2 * s;
      o[ch] = (2 * s3 - 3 * s2 + 1) * k[a + 1] + (s3 - 2 * s2 + s) * h * k[a + 2] + (-2 * s3 + 3 * s2) * k[a + 4] + (s3 - s2) * h * k[a + 5];
    }
  }
  // ------------------------------------------------------------ locomotion: feet follow the ground exactly, the body rides on them
  // badly hurt: he folds over the wound, the off hand leaves the grip and presses on his ribs
  let wound = 0;
  function wounded(o) { const k = wound * (1 - sprintW * .7); if (k < .01) return; const pu = Math.sin(time * 3.1) * .5 + .5; o[CH.two] *= 1 - k; const set = (ch, x) => { o[ch] = lerp(o[ch], x, k); }; set(CH.lP, .06); set(CH.lP + 1, 1.09 + pu * .008); set(CH.lP + 2, .275); set(CH.lD, -.85); set(CH.lD + 1, .35); set(CH.lD + 2, .35); o[CH.spine] += 7 * k; o[CH.chest] += (7 + 2.5 * pu) * k; o[CH.chest + 2] -= 5 * k; o[CH.head] -= 5 * k; o[CH.H + 1] -= .035 * k; o[CH.sP + 1] -= .07 * k; o[CH.sD + 1] -= .30 * k; }
  function locomotion(o, dt) { locomotion0(o, dt); wounded(o); }
  function locomotion0(o, dt) {
    const v = Math.hypot(sm.x, sm.z), w = moveW, g = lockW, sp = sprintW;
    for (let i = 0; i < N; i++) o[i] = lerp(RELAX[i], BASE[i], g);
    const br = Math.sin(time * (1.7 + tired * 2.6)), br2 = Math.sin(time * .83 + 1); o[CH.H + 1] += br * (.004 + tired * .008); o[CH.chest] += br * (1.0 + tired * 3.2) + tired * 9; o[CH.sP + 1] += br * (.006 + .010 * tired) - tired * .10; o[CH.sP] += br2 * .008; o[CH.lP + 1] += br * .006; o[CH.H] += br2 * .010 * (1 - w); o[CH.hips + 2] += br2 * .8; o[CH.head] += tired * 8;
    if (w < .004) return;
    const run = smooth(2.2, 4.6, v), T = lerp(lerp(.84, .61, run), .50, sp), duty = lerp(lerp(.57, .35, run), .27, sp), dx = v > .05 ? sm.x / v : 0, dz = v > .05 ? sm.z / v : 1; phase = (phase + dt / T) % 1;
    const back = dz < -.2 ? 1 : 0, A = Math.min(.62, v * duty * T * .5), side = Math.abs(dx), hipWant = clamp(Math.atan2(dx, Math.max(.25, Math.abs(dz))) / D, -48, 48) * (back ? -1 : 1) * (g > .5 ? .72 : .9); hipYawS += (hipWant - hipYawS) * (1 - Math.exp(-dt * 9)); const hipYaw = hipYawS;
    const base = [.105, -.105];
    for (let k = 0; k < 2; k++) {
      const F = k ? CH.fR : CH.fL, ph = (phase + k * .5) % 1; let s, lift = 0, pitch = 0;
      if (ph < duty) { const q = ph / duty; s = 1 - 2 * q; pitch = back ? 26 * (1 - smooth(0, .45, q)) - 8 * smooth(.6, 1, q) : -14 * (1 - smooth(0, .22, q)) * (1 - run * .5) + smooth(.55, 1, q) * lerp(30, 42, run); }
      else { const q = (ph - duty) / (1 - duty), e = q * q * (3 - 2 * q); s = -1 + 2 * (e * 1.0 + .08 * Math.sin(q * TAU)); lift = Math.sin(Math.min(1, q * 1.08) * Math.PI) * lerp(.075, lerp(.17, .30, sp), run) * (back ? .6 : 1); if (!back) lift += Math.exp(-(((q - .28) / .2) ** 2)) * lerp(0, .13, run); pitch = back ? lerp(-8, 26, q) : lerp(lerp(30, 42, run), -14 * (1 - run * .5), smooth(0, 1, q)) + 30 * run * Math.exp(-(((q - .3) / .22) ** 2)); }
      const cross = (1 - side) * lerp(1, .55, run), fy = hipYaw * .8;
      o[F] = lerp(o[F], base[k] * cross + (g > .5 ? base[k] * side * .9 : base[k] * side * .5) + dx * A * s, w); o[F + 1] = lerp(o[F + 1], dz * A * s + (k ? -.03 : .03) * g * side, w); o[F + 2] = lerp(o[F + 2], lift, w); o[F + 3] = lerp(o[F + 3], fy + (k ? -6 : 6), w); o[F + 4] = lerp(o[F + 4], pitch * (1 - side * .55), w);
    }
    const c1 = Math.cos((phase - duty * .5) * TAU), c2 = Math.cos((phase - duty * .5) * 2 * TAU), s1 = Math.sin((phase - duty * .5) * TAU), bob = lerp(.016, lerp(.030, .042, sp), run), lean = lerp(lerp(3, 9, run), 19, sp) * dz;
    const add = (ch, x) => { o[ch] += x * w; }, set = (ch, x) => { o[ch] = lerp(o[ch], x, w); };
    set(CH.H + 1, -lerp(.035, lerp(.075, .085, sp), run) - g * .018 - c2 * bob * lerp(-1, 1, smooth(.2, .7, run)) * .9); add(CH.H, c1 * .020 * (1 - run * .4)); set(CH.H + 2, .015 * dz);
    set(CH.hips, lean * .45); set(CH.hips + 1, hipYaw + s1 * lerp(6, 11, run) * dz); set(CH.hips + 2, c1 * lerp(2.5, 4, run) - dx * lerp(2, 6, run)); set(CH.spine, lean * .40 + 3); set(CH.spine + 1, -hipYaw * .55 - s1 * lerp(6, 13, run) * dz - 3 * g); set(CH.spine + 2, -c1 * 2.5); set(CH.chest, lean * .25 + 2 + c2 * 1.6); set(CH.chest + 1, -hipYaw * .40 - s1 * lerp(4, 9, run) * dz - 2 * g); set(CH.head + 1, (g > .5 ? 8 : 0) * (1 - run)); set(CH.head, -lean * .8 + 1);
    // arms: the sword trails low in a run, stays between him and the boss when locked on
    const sw = s1 * dz, r2 = run * (1 - g * .72); 
    const tx = -.40 - .02 * sw, ty = .93 + .035 * Math.abs(sw) + sp * .05, tz = -.05 - .15 * sw - sp * .10;
    set(CH.sP, lerp(o[CH.sP], tx, Math.max(r2, sp))); set(CH.sP + 1, lerp(o[CH.sP + 1] + c2 * .012 * run, ty, Math.max(r2, sp))); set(CH.sP + 2, lerp(o[CH.sP + 2] - .02 * sw, tz, Math.max(r2, sp)));
    const dr = Math.max(r2, sp); o[CH.sD] = lerp(o[CH.sD], -.42, w * dr); o[CH.sD + 1] = lerp(o[CH.sD + 1], -.30 - .10 * sw, w * dr); o[CH.sD + 2] = lerp(o[CH.sD + 2], -.86, w * dr); o[CH.two] = lerp(o[CH.two], 0, w * Math.max(dr, run * .0));
    if (dr > .01 || g < .5) { const q = w * Math.max(dr, 1 - g); o[CH.lP] = lerp(o[CH.lP], .27 - .05 * run - .03 * sw, q); o[CH.lP + 1] = lerp(o[CH.lP + 1], lerp(.90, 1.06, run) + .05 * sw * run, q); o[CH.lP + 2] = lerp(o[CH.lP + 2], .10 + lerp(.13, .24, run) * sw, q); o[CH.lD + 1] = lerp(o[CH.lD + 1], .25 * run, q); }
  }
  // ------------------------------------------------------------ control
  let begin = function (blend) { fadeW = 5.2 / Math.max(.03, blend); evaluate(0); for (let i = 0; i < N; i++) { let d = cur[i] - tgt[i]; if (i === CH.R || i === CH.Ry) d = wrap(d); off[i] = d; vel[i] = clamp(vel[i], -60 * (i >= CH.hips && i < CH.fL ? 12 : 1), 60 * (i >= CH.hips && i < CH.fL ? 12 : 1)); } cur.set(tgt); };
  function play(n, o = {}) {
    if (!n) { if (clip) { clip = null; name = null; begin(o.fade ?? .2); } return; }
    const c = CLIPS[n]; if (!c) { console.warn('[heroAnim] no clip', n); return; }
    const same = name === n && looping; if (same) return; clip = c; name = n; if (n === 'knockdown') hero.addSnow(.2); if (n === 'death') hero.life = 0; speed = (o.speed ?? 1) * (o.dur && HERO[n] ? HERO[n].dur / o.dur : 1); t = o.start || 0; looping = !!c.loop; begin(o.fade ?? .08); if (c.free) for (const f of feet) f.mode = 'free';
  }
  function overlay(n) { if (n === ovName) return; ovName = n; if (n) { if (ovLast !== n || ovW < .05) ovT = 0; ovLast = n; } }
  // ------------------------------------------------------------ target pose of this frame
  function evaluate(dt) {
    locomotion(loc, dt);
    if (clip) {
      let tt = t; if (clip.loop && t > clip.dur) tt = clip.loopFrom + (t - clip.loopFrom) % (clip.dur - clip.loopFrom); sample(clip, tt, tgt); if (clip.live) clip.live(tgt, t, { charge, time });
      if (clip.walk && moveW > .01) for (let i = 0; i < N; i++) if (!UPPER[i]) tgt[i] = lerp(tgt[i], loc[i] + (i === CH.H + 1 ? -.07 : 0), moveW);
    } else tgt.set(loc);
    if (ovW > .001 && ovLast && (!clip || clip.walk)) { const c = CLIPS[ovLast]; let tt = ovT; if (c.loop && tt > c.dur) tt = c.loopFrom + (tt - c.loopFrom) % (c.dur - c.loopFrom); sample(c, tt, ov); if (c.live) c.live(ov, ovT, { charge, time }); const k = ovW * ovW * (3 - 2 * ovW); for (let i = 0; i < N; i++) { let u = UPPER[i]; if (!u && !clip) u = (1 - moveW) * (i < CH.spine || i >= CH.fL ? 1 : 0); if (i === CH.H + 1 && moveW > .01) { tgt[i] -= .05 * k * moveW * (c.crouch || 0); continue; } tgt[i] = lerp(tgt[i], ov[i], k * u); } }
  }
  // ------------------------------------------------------------ solver, in hero space
  const q0 = Q(), q1 = Q(), q2 = Q(), qa = Q(), m0 = new THREE.Matrix4(), e0 = new THREE.Euler(), WQ = {}, WP = {}, a0 = V(), a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), bx = V(), by = V(), bz = V(), piv = V(), RQ = Q();
  for (const b in B) { WQ[b] = Q(); WP[b] = V(); }
  const eul = (x, y, z, q) => q.setFromEuler(e0.set(x * D, y * D, z * D, 'YXZ'));
  const PARENT = {}; for (const b of hero.list) PARENT[b.name] = b.parent && b.parent.isBone ? b.parent.name : null;
  function fk(b, q) { const p = PARENT[b]; B[b].quaternion.copy(q); WQ[b].copy(WQ[p]).multiply(q); WP[b].copy(B[b].position).applyQuaternion(WQ[p]).add(WP[p]); }
  function world(b, q) { const p = PARENT[b]; WQ[b].copy(q); B[b].quaternion.copy(qa.copy(WQ[p]).invert().multiply(q)); WP[b].copy(B[b].position).applyQuaternion(WQ[p]).add(WP[p]); }
  function pos(b) { const p = PARENT[b]; return WP[b].copy(B[b].position).applyQuaternion(WQ[p]).add(WP[p]); }
  const basis = (yAxis, zHint, q) => { by.copy(yAxis).normalize(); bz.copy(zHint).addScaledVector(by, -zHint.dot(by)); if (bz.lengthSq() < 1e-6) bz.set(.01, 0, 1).addScaledVector(by, -by.z); bz.normalize(); bx.crossVectors(by, bz); return q.setFromRotationMatrix(m0.makeBasis(bx, by, bz)); };
  const hingeBasis = (yAxis, xAxis, q) => { by.copy(yAxis).normalize(); bx.copy(xAxis).addScaledVector(by, -xAxis.dot(by)).normalize(); bz.crossVectors(bx, by); return q.setFromRotationMatrix(m0.makeBasis(bx, by, bz)); };
  /** two-bone limb. pole = where the joint points. zs = +1 joint in front (knee), -1 joint behind (elbow) */
  function limb(up, low, len, T, pole, zs, twist) {
    const S = pos(up), d = a0.copy(T).sub(S); let L = d.length(); const mx = (len[0] + len[1]) * .9985; L = clamp(L, .12, mx); d.normalize(); const cosA = clamp((len[0] * len[0] + L * L - len[1] * len[1]) / (2 * len[0] * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const pp = a1.copy(pole).addScaledVector(d, -pole.dot(d)); if (pp.lengthSq() < 1e-5) pp.set(0, 0, zs).addScaledVector(d, -d.z * zs); pp.normalize();
    const E = a2.copy(S).addScaledVector(d, len[0] * cosA).addScaledVector(pp, len[0] * sinA), W = a3.copy(S).addScaledVector(d, L), hinge = a4.crossVectors(d, pp).normalize().multiplyScalar(-zs);
    world(up, hingeBasis(a5.copy(S).sub(E), hinge, q0)); hingeBasis(a5.copy(E).sub(W), hinge, q0); if (twist) q0.multiply(q1.setFromAxisAngle(Y, twist)); world(low, q0); return W;
  }
  // joints never flip: a perpendicular direction is carried along with its axis and may only turn so fast towards where it wants to be
  const ST = {}, sq = Q(), sv = V(), sw = V(); let stepDt = 1 / 60, calm = false;
  function steer(key, axis, target, rate, out_) {
    const st = ST[key] || (ST[key] = { on: false, a: V(), v: V() }), tl = target.length(); sw.copy(target).addScaledVector(axis, -target.dot(axis)); const conf = Math.min(1, sw.length() / Math.max(1e-5, tl) * 2.2);
    if (!st.on) { if (sw.lengthSq() < 1e-8) sw.set(axis.y, axis.z, axis.x).addScaledVector(axis, -(axis.y * axis.x + axis.z * axis.y + axis.x * axis.z)); st.v.copy(sw).normalize(); st.a.copy(axis); st.on = true; return out_.copy(st.v); }
    sv.copy(st.v).applyQuaternion(sq.setFromUnitVectors(st.a, axis)); sv.addScaledVector(axis, -sv.dot(axis)).normalize();
    if (sw.lengthSq() > 1e-8) { sw.normalize(); const c = sv.dot(sw); const cr = (sv.y * sw.z - sv.z * sw.y) * axis.x + (sv.z * sw.x - sv.x * sw.z) * axis.y + (sv.x * sw.y - sv.y * sw.x) * axis.z, an = Math.atan2(cr, c), mx = rate * D * stepDt * conf; sv.applyQuaternion(sq.setFromAxisAngle(axis, clamp(an * .7, -mx, mx))); }
    return out_.copy(sv).normalize();
  }
  const keep = (key, axis, v) => { const st = ST[key]; st.a.copy(axis); st.v.copy(v); };
  function aim(key, target, rate) { // a direction that may only swing so fast
    const st = ST[key] || (ST[key] = { on: false, v: V() }); if (!st.on) { st.v.copy(target); st.on = true; return target; }
    const an = st.v.angleTo(target), mx = rate * D * stepDt; if (an > 1e-4) { sw.crossVectors(st.v, target); if (sw.lengthSq() < 1e-8) sw.set(0, 1, 0).cross(st.v); st.v.applyQuaternion(sq.setFromAxisAngle(sw.normalize(), Math.min(an, mx))).normalize(); } return target.copy(st.v);
  }
  function arm(k, P, dir, elbow, w) { // k 'L'|'R': put the fist on P with the thumb side along dir
    const s = k === 'L' ? 1 : -1, S = pos('upArm' + k).clone(), W = V().copy(P), hq = Q(), fdir = V(), nd = V().copy(dir).normalize(), ax = V().copy(P).sub(S).normalize(), pole = V(s * .55, -.75, -.45).applyAxisAngle(ax, elbow * D * s).applyQuaternion(q2.copy(WQ.chest).slerp(q1.identity(), .35)), ps = V(), hy = V();
    const axd = V();
    for (let it = 0; it < 3; it++) { axd.copy(W).sub(S); if (axd.lengthSq() < 1e-4) axd.copy(ax); axd.normalize(); steer('el' + k, axd, pole, 1000, ps); limb('upArm' + k, 'foreArm' + k, ARM, W, ps, -1, 0); fdir.copy(WP['foreArm' + k]).sub(it ? W : P).normalize(); steer('ha' + k, nd, fdir, 1300, hy); by.copy(hy); bz.copy(nd); bx.crossVectors(by, bz).normalize(); by.crossVectors(bz, bx); hq.setFromRotationMatrix(m0.makeBasis(bx, by, bz)); W.set(-s * GRIP[0], -GRIP[1], 0).applyQuaternion(hq).negate().add(P); }
    keep('ha' + k, nd, hy); axd.copy(W).sub(S); if (axd.lengthSq() > 1e-4) { axd.normalize(); steer('el' + k, axd, pole, 1000, ps); keep('el' + k, axd, ps); }
    // the forearm carries half of the wrist's twist, unwrapped so it never jumps
    q1.copy(WQ['foreArm' + k]).invert().multiply(hq); let tw = 2 * Math.atan2(q1.y, q1.w); const st = ST['ha' + k], pt = st.tw || 0; tw = pt + (((tw - pt + Math.PI) % TAU + TAU) % TAU - Math.PI); if (Math.abs(tw) > 3.5) tw -= Math.sign(tw) * TAU * (Math.abs(tw) > 4.4 ? 1 : 0); const mt = 1500 * D * stepDt; st.tw = pt + clamp(tw - pt, -mt, mt); limb('upArm' + k, 'foreArm' + k, ARM, W, ps, -1, st.tw * .55); world('hand' + k, hq); pos('prop' + k); void w;
  }
  const lift = V(), tq = Q();
  let grip = 0;
  function solve(dt) {
    stepDt = Math.max(dt, 1 / 400);
    const o = out, crouch = 0; void crouch;
    // body tumble: everything the clip asks for turns with it
    RQ.setFromEuler(e0.set(o[CH.R] * D, o[CH.Ry] * D, 0, 'YXZ')); piv.set(o[CH.H], .96 + o[CH.H + 1], o[CH.H + 2]);
    const tumble = Math.abs(wrap(o[CH.R])) > 3, spun = Math.abs(wrap(o[CH.Ry])) > 2;
    // feet first: they decide how deep the hips sink
    const g = hero.group; gq.copy(g.quaternion); gqi.copy(gq).invert();
    for (const f of feet) {
      const F = f.i ? CH.fR : CH.fL, pitch = o[F + 4], want = a0.set(o[F], ANKLE + o[F + 2] + Math.max(0, Math.sin(pitch * D)) * .118 + Math.max(0, -Math.sin(pitch * D)) * .02, o[F + 1]); if (tumble || spun) want.sub(piv).applyQuaternion(RQ).add(piv);
      const yaw = o[F + 3] + (spun ? o[CH.Ry] : 0); const wd = a1.copy(want).applyQuaternion(gq).add(g.position); f.cool -= dt; f.drag *= Math.exp(-dt * 9);
      const lockable = !tumble && !spun && o[F + 2] < .02 && !(clip && clip.free) && (moveW < .12 || clip || ovW > .5) && moveW < .5; const gy = Math.atan2(2 * (gq.w * gq.y), 1 - 2 * gq.y * gq.y) / D; let extra = 0;
      if (!f.init) { f.P.copy(wd); f.yaw = yaw + gy; f.init = true; f.mode = 'free'; }
      if (!lockable) { if (f.mode !== 'free') { f.mode = 'free'; f.from.copy(f.P).sub(wd); f.t = 0; } f.t += dt; const k = Math.exp(-f.t * 16); f.P.copy(wd).addScaledVector(f.from, k); f.yaw = yaw + gy; const air = o[F + 2] > .02; if (f.air && !air && !tumble && dt > 0) contact(f); f.air = air; }
      else if (f.mode === 'free') { if (f.air && dt > 0) contact(f); f.air = false; f.mode = 'lock'; f.P.y = 0; f.cool = .05; }
      if (f.mode === 'lock') {
        const ex = wd.x - f.P.x, ez = wd.z - f.P.z, e = Math.hypot(ex, ez), ya = Math.abs(wrap(yaw + gy - f.yaw)), other = feet[1 - f.i]; f.P.y = wd.y - g.position.y + g.position.y;
        if (e > .58) { f.P.x += ex / e * (e - .58); f.P.z += ez / e * (e - .58); f.drag = 1; }
        if ((e > .13 || ya > 24) && other.mode !== 'step' && f.cool < 0 && !(clip && clip.plant && t > clip.plant[0] && t < clip.plant[1])) { f.mode = 'step'; f.t = 0; f.from.copy(f.P); f.dur = lerp(.20, .13, clamp(e * 2)); f.fy = f.yaw; }
      } else if (f.mode === 'step') {
        f.t += dt / f.dur; const k = clamp(f.t), s = k * k * (3 - 2 * k); f.P.x = lerp(f.from.x, wd.x, s); f.P.z = lerp(f.from.z, wd.z, s); f.yaw = f.fy + wrap(yaw + gy - f.fy) * s; extra = Math.sin(k * Math.PI) * .065; f.P.y = wd.y; if (f.t >= 1) { f.mode = 'lock'; f.cool = .07; contact(f); }
      }
      f.out.copy(f.P).sub(g.position).applyQuaternion(gqi); if (f.mode === 'lock' || f.mode === 'step') f.out.y = want.y + extra; f.outYaw = f.yaw - gy; f.pitch = pitch + f.drag * 34 + extra * 260; if (f.drag > .02) f.out.y += Math.sin(f.drag * 34 * D) * .118;
    }
    // pelvis: sink until both feet can be reached
    eul(o[CH.hips], o[CH.hips + 1], o[CH.hips + 2], q0); q0.premultiply(RQ); let drop = 0;
    for (const f of feet) { const h = a0.set(.095 * (f.i ? -1 : 1), -.04, 0).applyQuaternion(q0).add(piv), dx = f.out.x - h.x, dz = f.out.z - h.z, hd = Math.hypot(dx, dz), mx = (LEG[0] + LEG[1]) * .992, need = f.out.y + Math.sqrt(Math.max(.01, mx * mx - Math.min(hd, mx * .97) ** 2)); drop = Math.max(drop, h.y - need); }
    solve.drop = lerp(solve.drop || 0, clamp(drop, 0, .4), 1 - Math.exp(-dt * 30)); piv.y -= Math.max(solve.drop, clamp(drop, 0, .4) - .03);
    B.hips.position.copy(piv); WP.hips.copy(piv); WQ.hips.copy(q0); B.hips.quaternion.copy(q0);
    fk('spine', eul(o[CH.spine] + flinch.x * .5, o[CH.spine + 1], o[CH.spine + 2] + flinch.z * .5, q0)); fk('chest', eul(o[CH.chest] + flinch.x * .5, o[CH.chest + 1], o[CH.chest + 2] + flinch.z * .5, q0));
    fk('neck', eul(o[CH.head] * .4 - flinch.x * .5, o[CH.head + 1] * .4 + look.yaw * .35, o[CH.head + 2] * .4, q0)); fk('head', eul(o[CH.head] * .6 + look.pitch + sway.x, o[CH.head + 1] * .6 + look.yaw * .65 + sway.y, o[CH.head + 2] * .6, q0));
    fk('clavL', eul(0, o[CH.clL + 1], o[CH.clL], q0)); fk('clavR', eul(0, -o[CH.clR + 1], -o[CH.clR], q0));
    if (tumble) { a0.set(0, .13, .02).applyQuaternion(WQ.head).add(WP.head); const up = Math.min(.4, .125 - a0.y); if (up > 0) { piv.y += up; B.hips.position.y += up; for (const b of ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'clavR']) WP[b].y += up; for (const f of feet) f.out.y += up; } }   // upside down: the helmet stays out of the ground
    // legs
    for (const f of feet) { const k = f.side, s = f.i ? -1 : 1, yq = tq.setFromAxisAngle(Y, f.outYaw * D), pole = a5.set(s * .10, .10, 1); if (tumble) pole.applyQuaternion(RQ); else pole.applyQuaternion(yq).lerp(lift.set(s * .1, 0, 1).applyQuaternion(WQ.hips), .45); limb('thigh' + k, 'shin' + k, LEG, f.out.clone(), pole.clone(), 1, 0); eul(clamp(f.pitch, -40, 100), 0, 0, q0); if (tumble) q0.premultiply(RQ); else q0.premultiply(yq); world('foot' + k, q0); B['toe' + k].quaternion.setFromAxisAngle(X, -clamp(f.pitch, 0, 60) * .85 * D); }
    // sword arm, then the off hand (on the grip, or on its own errand)
    const P = V(o[CH.sP], o[CH.sP + 1], o[CH.sP + 2]), d = V(o[CH.sD], o[CH.sD + 1], o[CH.sD + 2]).normalize(), sink = -(solve.drop || 0) * .7; P.y += sink + sway.vyv; if (tumble || spun) { P.sub(piv).applyQuaternion(RQ).add(piv); d.applyQuaternion(RQ); }
    arm('R', P, d, o[CH.elR]); const hR = V().copy(WP.propR); d.set(0, 0, 1).applyQuaternion(WQ.propR.copy(WQ.handR));
    const L = V(o[CH.lP], o[CH.lP + 1] + sink, o[CH.lP + 2]), ld = V(o[CH.lD], o[CH.lD + 1], o[CH.lD + 2]).normalize(); if (tumble || spun) { L.sub(piv).applyQuaternion(RQ).add(piv); ld.applyQuaternion(RQ); }
    const two = smooth(.25, .85, o[CH.two]); if (two > .001 || grip > .001) { const gp = hR.addScaledVector(d, -.098), far = gp.distanceTo(pos('upArmL')); grip += clamp(two * smooth(.66, .60, far) - grip, -stepDt * 9, stepDt * 9); L.lerp(gp, grip * grip * (3 - 2 * grip)); if (grip > .5) ld.copy(d); }
    aim('ldir', ld, 1100);
    arm('L', L, ld, o[CH.elL]);
    lampAndFlask(o, dt);
  }
  sway.vyv = 0;
  // ------------------------------------------------------------ the lantern is a pendulum, the canteen travels to the hand
  const LEN = .15, la = V(), lb = V(), hq = Q(), gm = new THREE.Matrix4();
  function lampAndFlask(o, dt) {
    const g = hero.group; g.updateMatrix(); gm.copy(g.matrix); const k = smooth(.1, .9, o[CH.lan]); la.copy(rest.lantern).sub(rest.hips).applyQuaternion(WQ.hips).add(WP.hips); lb.set(-.0, -.095, .0).applyQuaternion(WQ.handL).add(WP.handL); la.lerp(lb, k); const A = la.clone().applyMatrix4(gm);
    if (!lamp.init || lamp.p.distanceTo(A) > 1.5) { lamp.p.copy(A).y -= LEN; lamp.v.set(0, 0, 0); lamp.init = true; }
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let i = 0; i < n && h > 0; i++) { lamp.v.y -= 9.8 * h; lamp.v.multiplyScalar(Math.exp(-h * 1.5)); lamp.p.addScaledVector(lamp.v, h); lb.copy(lamp.p).sub(A); const l = lb.length() || 1; lb.multiplyScalar(1 / l); const vr = lamp.v.dot(lb); lamp.v.addScaledVector(lb, -vr); lamp.p.copy(A).addScaledVector(lb, LEN); }
    // keep it out of the thigh
    lb.copy(lamp.p).sub(A).applyQuaternion(gqi); if (k < .5) { const inn = la.clone().add(lb).sub(WP.hips).applyQuaternion(q0.copy(WQ.hips).invert()); if (inn.x < .215 && inn.y > -.5) { lb.add(a0.set(.215 - inn.x, 0, 0).applyQuaternion(WQ.hips)); lb.setLength(LEN); lamp.p.copy(lb).applyQuaternion(gq).add(A); } }
    basis(lb.negate(), a0.set(0, 0, 1).applyQuaternion(WQ.hips), hq); q0.copy(WQ.hips).invert(); B.lantern.quaternion.copy(q0).multiply(hq); B.lantern.position.copy(la).sub(WP.hips).applyQuaternion(q0);
    const f = smooth(.15, .85, o[CH.fla]); la.copy(rest.flask).sub(rest.hips); if (f > .001) { lb.set(-.04, -.10, .02).applyQuaternion(WQ.handL).add(WP.handL).sub(WP.hips).applyQuaternion(q0); la.lerp(lb, f); hq.copy(q0).multiply(WQ.handL).multiply(q1.setFromEuler(e0.set(-1.9, 0, 0))); B.flask.quaternion.identity().slerp(hq, f); } else B.flask.quaternion.identity(); B.flask.position.copy(la);
  }
  function contact(f) { const run = Math.hypot(sm.x, sm.z) > 3; if (api.onStep) { a0.set(0, -ANKLE + .01, .04).applyQuaternion(gq); a0.add(f.P); a0.y = hero.group.position.y; try { api.onStep(f.side, a0.clone(), run); } catch (e) { void e; } } }

  const api = {
    name: null, onStep: null, reportsSteps: true, sword: { base: hero.swordBase, tip: hero.swordTip }, hero, get time() { return t; }, clips: Object.keys(CLIPS),
    play, overlay,
    locomotion(v, o = {}) { if (typeof v === 'number') { v = { x: arguments[0], z: arguments[1] }; o = { speed: arguments[2], locked: arguments[3], sprint: arguments[4] }; } loco.x = v.x || 0; loco.z = v.z || 0; loco.locked = !!o.locked; loco.sprint = !!o.sprint; loco.turn = o.turn || 0; loco.exhausted = !!o.exhausted; if (o.hurt !== undefined) hero.life = clamp(+o.hurt || 0); },
    lookAt(p) { look.on = !!p; if (p) look.p.copy(p); }, setCharge(x) { charge = x; }, setKindle(x) { kindle = x; },
    /** a blow lands on him: dir in world space (where it pushes him), k 0..1 */
    flinch(dir, k = 1) { const l = a0.copy(dir).setY(0).normalize().applyQuaternion(gqi.copy(hero.group.quaternion).invert()); flinch.vx += l.z * 420 * k; flinch.vz -= l.x * 420 * k; },
    reset() { clip = null; name = null; api.name = null; ovName = null; ovW = 0; t = 0; off.fill(0); vel.fill(0); charge = kindle = 0; moveW = 0; wound = 0; hipYawS = 0; grip = 0; sm.x = sm.z = 0; loco.x = loco.z = 0; lockW = 1; tired = 0; solve.drop = 0; for (const f of feet) { f.init = false; f.mode = 'free'; f.from.set(0, 0, 0); f.t = 9; } lamp.init = false; for (const k in ST) { ST[k].on = false; ST[k].tw = 0; } flinch.x = flinch.z = flinch.vx = flinch.vz = 0; evaluate(0); cur.set(tgt); out.set(tgt); prev.set(tgt); hero.reset && hero.reset(); solve(1 / 60); hero.group.updateMatrixWorld(true); },
    update(dt) {
      const real = dt; dt = Math.min(dt, .05); time += dt; const k = 1 - Math.exp(-dt * 11), px = sm.x, pz = sm.z; sm.x += (loco.x - sm.x) * k; sm.z += (loco.z - sm.z) * k; sm.turn += (loco.turn - sm.turn) * k; if (dt > 0) { sm.ax += (((sm.x - px) / dt) - sm.ax) * Math.min(1, dt * 7); sm.az += (((sm.z - pz) / dt) - sm.az) * Math.min(1, dt * 7); }
      moveW = smooth(.15, 1.1, Math.hypot(sm.x, sm.z)); lockW += ((loco.locked ? 1 : 0) - lockW) * Math.min(1, dt * 6); sprintW += ((loco.sprint ? 1 : 0) * smooth(4.5, 6.5, Math.hypot(sm.x, sm.z)) - sprintW) * Math.min(1, dt * 7); wound += ((hero.life < .34 && hero.life > 0 ? 1 : 0) - wound) * Math.min(1, dt * 2.5); tired += ((loco.exhausted ? 1 : wound * .45) - tired) * Math.min(1, dt * 3);
      if (clip) { t += dt * speed; if (!clip.loop && t >= clip.dur && !clip.hold) { clip = null; name = null; begin(.22); } }
      if (ovName) { ovT += dt; ovW = Math.min(1, ovW + dt / (ovName === 'guard' ? .085 : .14)); const c = CLIPS[ovName]; if (!c.loop && ovT > c.dur) ovName = null; } else ovW = Math.max(0, ovW - dt / .16);
      evaluate(dt);
      // inertial blending: what's left of the old motion rings out critically damped
      if (dt > 0) { const e = Math.exp(-fadeW * dt); for (let i = 0; i < N; i++) { const j = vel[i] + fadeW * off[i]; const x = (off[i] + j * dt) * e; vel[i] = (vel[i] - fadeW * j * dt) * e; off[i] = x; } }
      for (let i = 0; i < N; i++) { cur[i] = tgt[i] + off[i]; out[i] = cur[i]; }
      if (dt > 0) for (let i = 0; i < N; i++) { let d = cur[i] - prev[i]; if (i === CH.R || i === CH.Ry) d = wrap(d); tmp[i] = d / dt; prev[i] = cur[i]; } if (dt > 0) api._v = tmp;
      if (!clip || clip.walk) { out[CH.hips] += clamp(sm.az * .55, -9, 12) * (1 - sprintW * .4); out[CH.hips + 2] += clamp(-sm.ax * .5 - sm.turn * 2.2 * moveW, -11, 11); }
      // springs: blows, head lag
      const n = 3, h = dt / n; for (let i = 0; i < n && h > 0; i++) { flinch.vx += (-190 * flinch.x - 17 * flinch.vx) * h; flinch.x += flinch.vx * h; flinch.vz += (-190 * flinch.z - 17 * flinch.vz) * h; flinch.z += flinch.vz * h; } flinch.x = clamp(flinch.x, -26, 26); flinch.z = clamp(flinch.z, -26, 26);
      // eyes on the boss
      let ty = 0, tp = 0; if (look.on && !(clip && clip.nolook)) { a0.copy(look.p).sub(hero.group.position); a0.y -= 1.6; a0.applyQuaternion(gqi.copy(hero.group.quaternion).invert()); const body = out[CH.hips + 1] + out[CH.spine + 1] + out[CH.chest + 1] + out[CH.head + 1]; const yw = Math.atan2(a0.x, a0.z) / D; if (Math.abs(yw) < 115) { ty = clamp(wrap(yw - body), -62, 62); tp = clamp(-Math.atan2(a0.y, Math.hypot(a0.x, a0.z)) / D - (out[CH.hips] + out[CH.spine] + out[CH.chest]) * .55, -34, 26); } } const lk = 1 - Math.exp(-dt * 8); look.yaw += (ty - look.yaw) * lk; look.pitch += (tp - look.pitch) * lk;
      solve(dt); hero.charge = charge; hero.fire = kindle; api.name = name || (ovName || null); lastPos.copy(hero.group.position); void real;
    },
  };
  // velocity bookkeeping for the inertial blend: begin() reads the speed of the pose itself
  const begin0 = begin; begin = function (blend) { if (api._v) for (let i = 0; i < N; i++) vel[i] = api._v[i]; const before = Float32Array.from(vel); begin0(blend); if (clip) { const a = new Float32Array(N), b = new Float32Array(N); sample(clip, t, a); sample(clip, t + .01, b); for (let i = 0; i < N; i++) vel[i] = before[i] - (b[i] - a[i]) / .01 * speed; } for (let i = 0; i < N; i++) vel[i] = clamp(vel[i], -Math.abs(off[i]) * 22 - 1.5, Math.abs(off[i]) * 22 + 1.5); }; // eslint-disable-line no-func-assign
  if (bus) {
    // snow clings to him after a roll or a fall, blows make him flinch, the lantern answers
    bus.on('p:dodge', d => { hero.addSnow(d && d.step ? .03 : .10); if (d && d.perfect) hero.flare = .7; });
    bus.on('p:hitBoss', d => { hero.addBlood(d && (d.kind === 'riposte' || d.kind === 'charged') ? .10 : .035); });
    bus.on('p:hurt', d => { hero.flash(1); if (d && d.dir && d.dir.isVector3) api.flinch(d.dir, .8); }); bus.on('p:block', d => { if (d && d.dir && d.dir.isVector3) api.flinch(d.dir, .45); }); bus.on('p:deflect', () => { hero.flare = .9; }); bus.on('p:healed', () => { hero.flare = 1.1; }); bus.on('p:art', () => { hero.flare = 2.2; });
  }
  hero.anim = api; api.reset(); return api;
}
