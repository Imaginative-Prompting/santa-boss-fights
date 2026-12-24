// rig.js - animation core: pose channels, clips, easing, blending, two-bone IK.
// Knows nothing about a particular skeleton: santaAnim.js puts a skeleton on top of it.
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const Q = () => new THREE.Quaternion();
export const D2R = Math.PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

export const EASE = {
  l: (u) => u,                                   // even
  s: (u) => u * u * (3 - 2 * u),                 // soft both ends
  i: (u) => u * u, ii: (u) => u * u * u,         // accelerate (into a hit)
  o: (u) => 1 - (1 - u) * (1 - u), oo: (u) => 1 - Math.pow(1 - u, 3.5), // decelerate (follow-through)
  b: (u) => { const c = 1.4, v = u - 1; return 1 + (c + 1) * v * v * v + c * v * v; }, // overshoot, settle
  e: (u) => (u >= 1 ? 1 : 1 - Math.pow(2, -9 * u) * Math.cos(u * 11)), // rattle, settle
  h: (u) => (u < 1 ? 0 : 1),
};

// ---- channel kinds: v vector, a point moving on arcs round the shoulders, d direction, f number, r angle in degrees
const _a = V(), _b = V(), _ax = V(), _q = Q();
export function slerpDir(out, a, b, u) {
  const d = clamp(a.dot(b), -1, 1);
  if (d > 0.9995) return out.lerpVectors(a, b, u).normalize();
  _ax.crossVectors(a, b); if (_ax.lengthSq() < 1e-6) _ax.set(0, 1, 0); _ax.normalize();
  _q.setFromAxisAngle(_ax, Math.acos(d) * u); return out.copy(a).applyQuaternion(_q);
}
export function mixCh(type, out, a, b, u, piv) {
  if (type === 'd') { _a.copy(a).normalize(); _b.copy(b).normalize(); return slerpDir(out, _a, _b, u); }
  if (type === 'a') {
    _a.copy(a); _a.y -= piv; _b.copy(b); _b.y -= piv; const la = _a.length() || 1e-4, lb = _b.length() || 1e-4;
    slerpDir(out, _a.divideScalar(la), _b.divideScalar(lb), u).multiplyScalar(la + (lb - la) * u); out.y += piv; return out;
  }
  return out.lerpVectors(a, b, u);
}

// a POSE is { channel: Vector3 | number }. CH = { channel: kind }
export function newPose(CH, defaults) { const p = {}; for (const k in CH) p[k] = CH[k] === 'f' ? (defaults[k] || 0) : V(...(defaults[k] || [0, 0, 0])); return p; }
export function copyPose(CH, o, p) { for (const k in CH) if (CH[k] === 'f') o[k] = p[k]; else o[k].copy(p[k]); return o; }
export function mixPose(CH, o, a, b, u, piv, only) { for (const k in CH) { if (only && !only[k]) continue; const t = CH[k]; if (t === 'f') o[k] = a[k] + (b[k] - a[k]) * u; else mixCh(t, o[k], a[k], b[k], u, piv); } return o; }

// CLIP { dur, loop, base:{}, keys:[{t, e:ease, es:{channel:ease}, channel:value...}], ev:[[t, name, data]] }
// a channel that a key leaves out is interpolated straight over it; base = values of channels that no key mentions
// 'hold' = { channel: seconds }: such a channel keeps its value and changes only in the last so many seconds before the next key
export function compileClip(CH, c, name, base, hold = {}) {
  c.name = name; c.tracks = {}; c.ev = (c.ev || []).slice().sort((a, b) => a[0] - b[0]);
  const own = c.base || {}, bp = { ...(base || {}), ...own };
  const mk = (k, v) => (CH[k] === 'f' ? v : V(...v));
  for (const k in CH) {
    const ks = c.keys.filter((q) => q[k] !== undefined).map((q) => ({ t: q.t, e: EASE[(q.es && q.es[k]) || q.e || 's'], v: mk(k, q[k]) }));
    if (!ks.length && bp[k] !== undefined) ks.push({ t: 0, e: EASE.l, v: mk(k, bp[k]) });
    if (!c.loop && own[k] !== undefined && ks.length && ks[0].t > 0) ks.unshift({ t: 0, e: EASE.l, v: mk(k, own[k]) });
    if (hold[k]) for (let i = ks.length - 1; i > 0; i--) if (ks[i].t - ks[i - 1].t > hold[k] + 0.02) ks.splice(i, 0, { t: ks[i].t - hold[k], e: EASE.l, v: ks[i - 1].v });
    if (ks.length) c.tracks[k] = ks;
  }
  if (c.dur === undefined) c.dur = c.keys[c.keys.length - 1].t;
  return c;
}
function evalTrack(ks, type, t, out, piv, from, hold) {
  const n = ks.length; let i = 0; while (i < n && ks[i].t <= t) i++;
  if (i === 0) { // before the first key: on the way there from the pose in which the clip was started
    if (from === undefined) return type === 'f' ? ks[0].v : out.copy(ks[0].v);
    const t1 = ks[0].t, t0 = hold && t1 > hold ? t1 - hold : 0, u = ks[0].e(clamp((t - t0) / (t1 - t0), 0, 1));
    return type === 'f' ? from + (ks[0].v - from) * u : mixCh(type, out, from, ks[0].v, u, piv);
  }
  if (i === n) return type === 'f' ? ks[n - 1].v : out.copy(ks[n - 1].v);
  const a = ks[i - 1], b = ks[i], u = b.e((t - a.t) / (b.t - a.t));
  return type === 'f' ? a.v + (b.v - a.v) * u : mixCh(type, out, a.v, b.v, u, piv);
}
export function evalClip(CH, c, t, pose, piv, lag, from, hold = {}) {
  for (const k in c.tracks) {
    const tt = Math.max(0, t + (c.loop || !lag ? 0 : lag[k] || 0));
    const r = evalTrack(c.tracks[k], CH[k], tt, pose[k], piv, from && !c.loop ? from[k] : undefined, hold[k]); if (CH[k] === 'f') pose[k] = r;
  }
  return pose;
}

// ---- rotations
const M4 = new THREE.Matrix4(), _x = V(), _y = V(), _z = V();
/** rotation whose X axis is x and whose Y axis comes as close to yHint as it can */
export function basisQ(out, x, yHint) {
  _x.copy(x).normalize(); _z.crossVectors(_x, yHint);
  if (_z.lengthSq() < 1e-8) _z.crossVectors(_x, Math.abs(_x.y) < 0.9 ? _y.set(0, 1, 0) : _y.set(1, 0, 0));
  _z.normalize(); _y.crossVectors(_z, _x); return out.setFromRotationMatrix(M4.makeBasis(_x, _y, _z));
}
/** a limb of two bones. d1/d2: its two bones at rest, flex: the way the lower one folds at rest */
export function makeLimb(d1, d2, flex) { return { l1: d1.length(), l2: d2.length(), i1: basisQ(Q(), d1, flex).invert(), i2: basisQ(Q(), d2, flex).invert() }; }
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), t6 = V();
/** the unit vector 'want' (square to the unit axis), but turned round the axis no further than 'max' radians away from 'prev': joints never flip over */
export function swivel(out, want, prev, axis, max) {
  const p = t5.copy(prev).addScaledVector(axis, -prev.dot(axis)); if (p.lengthSq() < 1e-4) return out.copy(want); p.normalize();
  const a = Math.atan2(axis.dot(t6.crossVectors(p, want)), p.dot(want)); return out.copy(p).applyAxisAngle(axis, clamp(a, -max, max));
}
/** S start, T target (is pulled into reach), pole: where the middle joint should point. Writes world rotations qa, qb and the middle joint.
 *  st = { on, prev, p } (optional) keeps the middle joint from flipping when the limb passes through the direction of its pole */
export function solveLimb(limb, S, T, pole, qa, qb, mid, st, dt) {
  const { l1, l2, i1, i2 } = limb, t = t1.subVectors(T, S); let d = t.length() || 1e-4; t.divideScalar(d);
  const max = (l1 + l2) * 0.997; d = clamp(d, Math.abs(l1 - l2) + 0.12 * l1, max); T.copy(S).addScaledVector(t, d);
  const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
  const pp = t2.copy(pole).addScaledVector(t, -pole.dot(t)); if (pp.lengthSq() < 1e-6) pp.set(0.01, -1, 0.02).addScaledVector(t, t.y); const str = pp.length() / (pole.length() || 1); pp.normalize();
  if (st) { if (st.on) swivel(pp, pp, st.prev, t, dt * (3 + 22 * Math.min(1, str))); st.p.copy(pp); }
  mid.copy(S).addScaledVector(t, l1 * ca).addScaledVector(pp, l1 * sa);
  const n = t3.crossVectors(t, pp); // the plane in which the limb bends: safe at every angle, also when it is folded up tight
  t4.subVectors(mid, S); basisQ(qa, t4, t5.crossVectors(t4, n)).multiply(i1); t4.subVectors(T, mid); basisQ(qb, t4, t5.crossVectors(t4, n)).multiply(i2);
}
