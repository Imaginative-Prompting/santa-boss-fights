// Turns authored poses (see the channel list below) into bone transforms. Plain arithmetic, no three.js, no DOM.
//
// A pose is written in character space. resolve() makes it absolute, a clip is a list of such poses flattened to numbers
// (monotone cubic curves run through them), blending is a mix of those numbers, and solve() does the inverse kinematics.
import { RIGS } from './rig.js';
export { RIGS };

const D = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------- small vector / quaternion kit ([x,y,z] / [x,y,z,w])
export const qmul = (o, a, b) => {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
  o[0] = aw * bx + ax * bw + ay * bz - az * by;
  o[1] = aw * by - ax * bz + ay * bw + az * bx;
  o[2] = aw * bz + ax * by - ay * bx + az * bw;
  o[3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
};
export const qrot = (o, q, v) => {
  const x = q[0], y = q[1], z = q[2], w = q[3], vx = v[0], vy = v[1], vz = v[2];
  const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  o[0] = vx + w * tx + y * tz - z * ty;
  o[1] = vy + w * ty + z * tx - x * tz;
  o[2] = vz + w * tz + x * ty - y * tx;
  return o;
};
const qinv = (o, q) => { o[0] = -q[0]; o[1] = -q[1]; o[2] = -q[2]; o[3] = q[3]; return o; };
const qnorm = (q) => {
  const l = Math.hypot(q[0], q[1], q[2], q[3]);
  if (l < 1e-9) { q[0] = q[1] = q[2] = 0; q[3] = 1; return q; }
  q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l;
  return q;
};
// yaw, then pitch, then roll (degrees)
export const qeuler = (o, p, y, r) => {
  const cx = Math.cos(p * D / 2), sx = Math.sin(p * D / 2), cy = Math.cos(y * D / 2), sy = Math.sin(y * D / 2), cz = Math.cos(r * D / 2), sz = Math.sin(r * D / 2);
  o[0] = sx * cy * cz + cx * sy * sz;
  o[1] = cx * sy * cz - sx * cy * sz;
  o[2] = cx * cy * sz - sx * sy * cz;
  o[3] = cx * cy * cz + sx * sy * sz;
  return o;
};
const qaxis = (o, x, y, z, a) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
// rotation with the given (orthonormal) columns
const qcols = (o, xx, xy, xz, yx, yy, yz, zx, zy, zz) => {
  const tr = xx + yy + zz;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; o[3] = s / 4; o[0] = (yz - zy) / s; o[1] = (zx - xz) / s; o[2] = (xy - yx) / s; }
  else if (xx > yy && xx > zz) { const s = Math.sqrt(1 + xx - yy - zz) * 2; o[3] = (yz - zy) / s; o[0] = s / 4; o[1] = (yx + xy) / s; o[2] = (zx + xz) / s; }
  else if (yy > zz) { const s = Math.sqrt(1 + yy - xx - zz) * 2; o[3] = (zx - xz) / s; o[0] = (yx + xy) / s; o[1] = s / 4; o[2] = (zy + yz) / s; }
  else { const s = Math.sqrt(1 + zz - xx - yy) * 2; o[3] = (xy - yx) / s; o[0] = (zx + xz) / s; o[1] = (zy + yz) / s; o[2] = s / 4; }
  return o;
};
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
// v without its part along the unit vector n, normalised; false if nothing is left
const ortho = (v, n) => {
  const k = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
  v[0] -= n[0] * k; v[1] -= n[1] * k; v[2] -= n[2] * k;
  const l = Math.hypot(v[0], v[1], v[2]);
  if (l < 1e-4) return false;
  v[0] /= l; v[1] /= l; v[2] /= l;
  return true;
};
// orientation whose axis a points along d and whose axis b (perpendicular) lies towards p. ax = 'yz' (weapon) or 'zy'
const qframeYZ = (o, y, z) => qcols(o, y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0], y[0], y[1], y[2], z[0], z[1], z[2]);

// ---------------------------------------------------------------- channels
const CH = {};
let N = 0;
const def = (name, n) => { CH[name] = N; N += n; };
def('hip', 3); def('hipE', 3); def('hipQ', 4); def('spine', 3); def('chest', 3); def('head', 3);
def('clL', 2); def('clR', 2); def('fist', 2); def('jaw', 1); def('look', 1); def('slide', 1);
def('dR', 4); def('qR', 4); def('autoR', 1);        // hand: direction from the shoulder + distance, weapon orientation, 1 = the wrist picks the roll
def('dL', 4); def('qL', 4); def('autoL', 1); def('two', 2);   // two = [distance on the weapon, 0..1 how much the left hand is on it]
def('aL', 3); def('fqL', 4); def('toeL', 1); def('fyL', 1);   // ankle, foot orientation, toe bend, foot yaw
def('aR', 3); def('fqR', 4); def('toeR', 1); def('fyR', 1);
def('freeR', 1); def('freeL', 1);                  // 1 = nothing was said about the hand's orientation: it hangs naturally
def('kL', 4); def('kR', 4); def('eL', 4); def('eR', 4);   // pole directions + weight
def('root', 4);
export const CHANNELS = CH, CHANNEL_COUNT = N;
const QUATS = [CH.hipQ, CH.qR, CH.qL, CH.fqL, CH.fqR];
const ANGLES = [CH.hipE, CH.hipE + 1, CH.hipE + 2, CH.spine + 1, CH.chest + 1, CH.root + 3, CH.fyL, CH.fyR];
const UPPER = new Uint8Array(N);
for (const [n, c] of [['spine', 3], ['chest', 3], ['head', 3], ['clL', 2], ['clR', 2], ['fist', 2], ['jaw', 1], ['look', 1], ['slide', 1], ['dR', 4], ['qR', 4], ['autoR', 1], ['freeR', 1], ['freeL', 1], ['dL', 4], ['qL', 4], ['autoL', 1], ['two', 2], ['eL', 4], ['eR', 4]]) for (let i = 0; i < c; i++) UPPER[CH[n] + i] = 1;
const LEFT = new Uint8Array(N);
for (const [n, c] of [['clL', 2], ['dL', 4], ['qL', 4], ['autoL', 1], ['freeL', 1], ['two', 2], ['eL', 4]]) for (let i = 0; i < c; i++) LEFT[CH[n] + i] = 1;
LEFT[CH.fist] = 1;
export const MASKS = { upper: UPPER, left: LEFT, all: new Uint8Array(N).fill(1) };

// ---------------------------------------------------------------- torso
const t1 = [0, 0, 0], t2 = [0, 0, 0], t3 = [0, 0, 0], t4 = [0, 0, 0], q1 = [0, 0, 0, 1], q2 = [0, 0, 0, 1], q3 = [0, 0, 0, 1];
export function makeBody(rig) {
  const p = {}, q = {};
  for (const b of rig.bones) { p[b.name] = [...b.rest]; q[b.name] = [0, 0, 0, 1]; }
  return { p, q, gripR: { p: [0, 0, 0], q: [0, 0, 0, 1] }, gripL: { p: [0, 0, 0], q: [0, 0, 0, 1] }, weaponR: { p: [0, 0, 0], q: [0, 0, 0, 1] }, weaponL: { p: [0, 0, 0], q: [0, 0, 0, 1] }, look: [0, 0], sway: [0, 0, 0] };
}
const child = (rig, B, bone, parent) => {
  const o = rig.offsets[bone], p = B.p[bone];
  qrot(p, B.q[parent], o);
  p[0] += B.p[parent][0]; p[1] += B.p[parent][1]; p[2] += B.p[parent][2];
  return p;
};
for (const rig of Object.values(RIGS)) { rig.offsets = {}; for (const b of rig.bones) rig.offsets[b.name] = b.offset; }

// hips, spine, chest and the base of the shoulders. The pelvis sinks by itself when a planted leg would be too short.
function torso(rig, B, F) {
  const hq = B.q.hips, hp = B.p.hips, r = rig.rest.hips;
  qmul(hq, [F[CH.hipQ], F[CH.hipQ + 1], F[CH.hipQ + 2], F[CH.hipQ + 3]], qeuler(q1, F[CH.hipE], F[CH.hipE + 1], F[CH.hipE + 2]));
  qnorm(hq);
  hp[0] = r[0] + F[CH.hip]; hp[1] = r[1] + F[CH.hip + 1]; hp[2] = r[2] + F[CH.hip + 2];
  const L = (rig.leg[0] + rig.leg[1]) * 0.998;
  let drop = 0;
  for (const s of ['L', 'R']) {
    const h = child(rig, B, `thigh${s}`, 'hips'), a = CH[`a${s}`];
    const dx = F[a] - h[0], dy = F[a + 1] - h[1], dz = F[a + 2] - h[2];
    if (dy > 0) continue;
    const flat = dx * dx + dz * dz, max = L * L - flat;
    if (flat + dy * dy > L * L) {
      const planted = clamp(1 - (F[a + 1] - rig.rest.footL[1]) / (0.25 * rig.scale), 0, 1);
      drop = Math.max(drop, planted * (-dy - Math.sqrt(Math.max(max, 0.04))));
    }
  }
  // a leg at full stretch must not throw the pelvis up in the moment its boot leaves the ground: it comes back over a few frames
  B.sink = Math.min(Math.max(drop, B.sunk || 0), 0.45 * rig.scale);
  hp[1] -= B.sink;
  child(rig, B, 'spine', 'hips');
  qmul(B.q.spine, hq, qeuler(q1, F[CH.spine], F[CH.spine + 1], F[CH.spine + 2]));
  child(rig, B, 'chest', 'spine');
  qmul(B.q.chest, B.q.spine, qeuler(q1, F[CH.chest] + B.sway[0], F[CH.chest + 1] + B.sway[1], F[CH.chest + 2] + B.sway[2]));
}
// where the arm would start with a relaxed shoulder: hands are stored relative to this point
function shoulder(rig, B, side, o) {
  const s = rig.rest[`upperArm${side}`], c = rig.rest.chest;
  o[0] = s[0] - c[0]; o[1] = s[1] - c[1]; o[2] = s[2] - c[2];
  qrot(o, B.q.chest, o);
  o[0] += B.p.chest[0]; o[1] += B.p.chest[1]; o[2] += B.p.chest[2];
  return o;
}

// ---------------------------------------------------------------- authored pose -> channels
const scratch = {};
const bodyOf = (rig) => (scratch[rig.name] ??= makeBody(rig));
const put = (F, at, v, n) => { for (let i = 0; i < n; i++) F[at + i] = v ? (v[i] ?? 0) : 0; };

function foot(rig, B, F, side, v, vh, toe) {
  const f = v ?? vh ?? [side === 'L' ? 0.12 : -0.12, 0, 0];
  const yaw = f[3] ?? 0, pitch = f[4] ?? 0;
  const ankle = rig.rest[`foot${side}`], ball = rig.rest[`toe${side}`];
  const q = [0, 0, 0, 1], up = qeuler([0, 0, 0, 1], 0, yaw, 0);
  qeuler(q, pitch, yaw, 0);
  // turn about the ball of the foot (heel up) or about the heel (toes up)
  const piv = pitch >= 0 ? [ball[0] - ankle[0], ball[1], ball[2] - ankle[2]] : [0, 0, -rig.heel * 0.6];
  const p = qrot([0, 0, 0], up, piv);
  const a = qrot([0, 0, 0], q, [-piv[0], ankle[1] - piv[1], -piv[2]]);
  let x = f[0] + p[0] + a[0], y = (f[1] ?? 0) + p[1] + a[1], z = (f[2] ?? 0) + p[2] + a[2];
  if (!v && vh) {     // carried by the pelvis
    const h = rig.rest.hips, o = qrot([0, 0, 0], B.q.hips, [x - h[0], y - h[1], z - h[2]]);
    x = o[0] + B.p.hips[0]; y = o[1] + B.p.hips[1]; z = o[2] + B.p.hips[2];
    qmul(q, B.q.hips, [...q]);
  }
  const A = CH[`a${side}`];
  F[A] = x; F[A + 1] = y; F[A + 2] = z;
  const carriedByHips = !v && vh;
  put(F, CH[`fq${side}`], carriedByHips ? q : qeuler([0, 0, 0, 1], pitch, 0, 0), 4);
  F[CH[`fy${side}`]] = carriedByHips ? 0 : yaw;
  F[CH[`toe${side}`]] = toe ?? (pitch > 0 && (f[1] ?? 0) < 0.15 * rig.scale ? -Math.min(pitch, 60) : 0);
}

function hand(rig, B, F, side, P) {
  const sh = shoulder(rig, B, side, [0, 0, 0]);
  const root = P[`h${side}`], carried = P[`h${side}c`];
  let g;
  if (root) g = [...root];
  else {
    const c = rig.rest.chest, v = carried ?? (side === 'L' ? [0.4 * rig.scale, rig.rest.handL[1], 0.1] : [-0.4 * rig.scale, rig.rest.handR[1], 0.1]);
    g = qrot([0, 0, 0], B.q.chest, [v[0] - c[0], v[1] - c[1], v[2] - c[2]]);
    g[0] += B.p.chest[0]; g[1] += B.p.chest[1]; g[2] += B.p.chest[2];
  }
  const d = [g[0] - sh[0], g[1] - sh[1], g[2] - sh[2]], r = Math.hypot(d[0], d[1], d[2]) || 1e-3;
  const at = CH[`d${side}`];
  F[at] = d[0] / r; F[at + 1] = d[1] / r; F[at + 2] = d[2] / r; F[at + 3] = r;
  // orientation of what the hand holds
  const key = side === 'R' ? 'tip' : 'tipL', ek = side === 'R' ? 'edge' : 'edgeL';
  const w = P[key] ? [...P[key]] : P[`${key}c`] ? qrot([0, 0, 0], B.q.chest, P[`${key}c`]) : null;
  const along = [d[0] / r, d[1] / r, d[2] / r];
  const y = w ? norm(w) : qrot([0, 0, 0], B.q.chest, [0, 0, 1]);
  if (!w) ortho(y, along);
  let z = P[ek] ? [...P[ek]] : [...along];
  const free = !P[ek];
  if (!ortho(z, y)) { z = qrot([0, 0, 0], B.q.chest, [0, -1, 0.2]); if (!ortho(z, y)) { z = [side === 'L' ? 1 : -1, 0, 0]; ortho(z, y); } }
  put(F, CH[`q${side}`], qframeYZ([0, 0, 0, 1], y, z), 4);
  F[CH[`auto${side}`]] = free ? 1 : 0;
  F[CH[`free${side}`]] = w ? 0 : 1;
  return g;
}

// one complete authored pose -> F
export function resolve(rig, P, F = new Float64Array(N)) {
  const B = bodyOf(rig);
  B.sway[0] = B.sway[1] = B.sway[2] = 0;
  put(F, CH.hip, P.hip, 3); put(F, CH.hipE, P.hipR, 3); put(F, CH.hipQ, P.hipQ ?? [0, 0, 0, 1], 4);
  if (P.hipQ) put(F, CH.hipE, null, 3);
  put(F, CH.spine, P.spine, 3); put(F, CH.chest, P.chest, 3); put(F, CH.head, P.head, 3);
  put(F, CH.clL, P.clL, 2); put(F, CH.clR, P.clR, 2);
  F[CH.fist] = P.fistL ?? 0.7; F[CH.fist + 1] = P.fistR ?? 1;
  F[CH.jaw] = P.jaw ?? 0; F[CH.look] = P.look ?? 0.6; F[CH.slide] = P.slide ?? 0;
  put(F, CH.root, P.root, 4);
  // feet that are carried by the pelvis need the pelvis first, planted ones decide how low it is
  F[CH.aL + 1] = F[CH.aR + 1] = 99;
  if (P.fLh || P.fRh) torso(rig, B, F);
  foot(rig, B, F, 'L', P.fL, P.fLh, P.toeL); foot(rig, B, F, 'R', P.fR, P.fRh, P.toeR);
  torso(rig, B, F);
  for (const k of ['kL', 'kR', 'eL', 'eR']) { const v = P[k]; if (v) { const n = norm([...v]); put(F, CH[k], [n[0], n[1], n[2], 1], 4); } else put(F, CH[k], null, 4); }
  const g = hand(rig, B, F, 'R', P);
  if (P.two != null) {    // left hand on the same weapon
    const w = qrot([0, 0, 0], [F[CH.qR], F[CH.qR + 1], F[CH.qR + 2], F[CH.qR + 3]], [0, 1, 0]);
    hand(rig, B, F, 'L', { hL: [g[0] + w[0] * P.two, g[1] + w[1] * P.two, g[2] + w[2] * P.two], tipL: w });
    F[CH.two] = P.two; F[CH.two + 1] = 1;
  } else { hand(rig, B, F, 'L', P); F[CH.two] = 0; F[CH.two + 1] = 0; }
  return F;
}

// ---------------------------------------------------------------- clips
const EXCLUSIVE = { hR: 'hRc', hRc: 'hR', hL: 'hLc', hLc: 'hL', tip: 'tipc', tipc: 'tip', tipL: 'tipLc', tipLc: 'tipL', fL: 'fLh', fLh: 'fL', fR: 'fRh', fRh: 'fR', hipR: 'hipQ', hipQ: 'hipR' };
const RELEASED = { tip: 'edge', tipc: 'edge', tipL: 'edgeL', tipLc: 'edgeL' };   // a new aim forgets the old edge

function compile(rig, clip) {
  const keys = [...clip.keys].sort((a, b) => a.t - b.t);
  const n = keys.length, V = [], T = [], E = [];
  let full = { ...rig.guard };
  for (const k of keys) {
    const next = { ...full };
    for (const [c, v] of Object.entries(k)) {
      if (c === 't' || c === 'e') continue;
      if (EXCLUSIVE[c]) delete next[EXCLUSIVE[c]];
      if (RELEASED[c] && !k[RELEASED[c]]) delete next[RELEASED[c]];
      if ((c === 'hL' || c === 'hLc') && k.two === undefined) delete next.two;
      if (v === null) delete next[c]; else next[c] = v;
    }
    full = next;
    const F = resolve(rig, full);
    if (V.length) align(F, V[V.length - 1]);
    V.push(F); T.push(k.t); E.push(k.e ?? 'auto');
  }
  // slopes on both sides of each key: monotone (never overshoots, a planted foot stays planted), unless the key says otherwise
  const In = [], Out = [];
  for (let i = 0; i < n; i++) {
    const mi = new Float64Array(N), mo = new Float64Array(N), e = E[i];
    for (let c = 0; c < N; c++) {
      const h0 = i > 0 ? T[i] - T[i - 1] : 0, h1 = i < n - 1 ? T[i + 1] - T[i] : 0;
      const d0 = h0 > 1e-6 ? (V[i][c] - V[i - 1][c]) / h0 : 0, d1 = h1 > 1e-6 ? (V[i + 1][c] - V[i][c]) / h1 : 0;
      let a = 0, b = 0;
      if (e === 'auto') { if (d0 * d1 > 0) a = b = (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1); }
      else if (e === 'hit') a = 2 * d0;
      else if (e === 'whip') a = 3 * d0;
      else if (e === 'lin') { a = d0; b = d1; }
      mi[c] = a; mo[c] = b;
    }
    In.push(mi); Out.push(mo);
  }
  // a foot that goes from one place on the ground to another lifts off on the way (drag: true on the key = it really slides)
  const lift = [];
  for (let i = 0; i < n; i++) {
    const l = [0, 0];
    if (i < n - 1 && !keys[i + 1].drag) ['L', 'R'].forEach((s, j) => {
      const a = CH[`a${s}`], low = rig.rest[`foot${s}`][1] + 0.035 * rig.scale, p = V[i], q = V[i + 1];
      if (p[a + 1] > low || q[a + 1] > low) return;
      const d = Math.hypot(q[a] - p[a], q[a + 2] - p[a + 2]) - 0.05 * rig.scale;
      if (d > 0) l[j] = Math.min(0.16 * rig.scale, d * 0.22);
    });
    lift.push(l);
  }
  const dur = clip.dur ?? T[n - 1];
  return { T, V, In, Out, dur, n, lift };
}
// same hemisphere for quaternions
function align(F, to) {
  for (const q of QUATS) if (F[q] * to[q] + F[q + 1] * to[q + 1] + F[q + 2] * to[q + 2] + F[q + 3] * to[q + 3] < 0) { F[q] = -F[q]; F[q + 1] = -F[q + 1]; F[q + 2] = -F[q + 2]; F[q + 3] = -F[q + 3]; }
}

const cache = new WeakMap();
export const compiled = (rig, clip) => { let c = cache.get(clip); if (!c) { c = compile(rig, clip); cache.set(clip, c); } return c; };
export const clipDuration = (rig, clip) => clip.dur ?? (clip.keys ? compiled(rig, clip).dur : 1);

// the channels of a clip at time t
export function evalClip(rig, clip, t, ctx, F = new Float64Array(N)) {
  const fn = clip.fn ?? clip.sample;
  if (fn) return resolve(rig, { ...rig.guard, ...stripGuard(fn.call(clip, t, ctx ?? {})) }, F);
  const c = compiled(rig, clip);
  if (clip.loop && c.dur > 0) t = ((t % c.dur) + c.dur) % c.dur;
  if (t <= c.T[0] || c.n === 1) { F.set(c.V[0]); return F; }
  if (t >= c.T[c.n - 1]) { F.set(c.V[c.n - 1]); return F; }
  let i = 0;
  while (i < c.n - 2 && t >= c.T[i + 1]) i++;
  const h = c.T[i + 1] - c.T[i];
  if (h < 1e-6) { F.set(c.V[i + 1]); return F; }
  const u = (t - c.T[i]) / h, u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = (u3 - 2 * u2 + u) * h, h01 = -2 * u3 + 3 * u2, h11 = (u3 - u2) * h;
  const a = c.V[i], b = c.V[i + 1], ma = c.Out[i], mb = c.In[i + 1];
  for (let k = 0; k < N; k++) F[k] = h00 * a[k] + h10 * ma[k] + h01 * b[k] + h11 * mb[k];
  const l = c.lift[i];
  if (l[0] || l[1]) { const w = 4 * h01 * (1 - h01); F[CH.aL + 1] += l[0] * w; F[CH.aR + 1] += l[1] * w; }
  return F;
}
function stripGuard(P) {      // what a function pose sets must win over the opposite spelling in the guard
  const o = { ...P };
  for (const c of Object.keys(P)) if (EXCLUSIVE[c] && !(EXCLUSIVE[c] in P)) o[EXCLUSIVE[c]] = undefined;
  if (!('two' in P)) o.two = undefined;
  if (!('slide' in P)) o.slide = 0;
  return o;
}

const wrap = (a) => a - 360 * Math.round(a / 360);
// o = a mixed towards b by w (0..1), optionally only the channels of a mask
export function mix(o, a, b, w, mask) {
  for (let k = 0; k < N; k++) o[k] = mask && !mask[k] ? a[k] : a[k] + (b[k] - a[k]) * w;
  for (const k of ANGLES) if (!mask || mask[k]) o[k] = a[k] + wrap(b[k] - a[k]) * w;
  for (const q of QUATS) {
    if (mask && !mask[q]) continue;
    const s = a[q] * b[q] + a[q + 1] * b[q + 1] + a[q + 2] * b[q + 2] + a[q + 3] * b[q + 3] < 0 ? -1 : 1;
    for (let k = q; k < q + 4; k++) o[k] = a[k] * (1 - w) + b[k] * s * w;
  }
  return o;
}

// ---------------------------------------------------------------- inverse kinematics
// two bones from s towards t. Writes the middle joint, returns the reachable end in e.
function limb(s, t, a, b, pole, m, e) {
  const d = t1;
  d[0] = t[0] - s[0]; d[1] = t[1] - s[1]; d[2] = t[2] - s[2];
  let c = Math.hypot(d[0], d[1], d[2]);
  if (c < 1e-5) { d[1] = -1; c = 1; } else { d[0] /= c; d[1] /= c; d[2] /= c; }
  const max = (a + b) * 0.9985, min = Math.abs(a - b) + 0.12 * a;
  c = clamp(c, min, max);
  const x = (a * a - b * b + c * c) / (2 * c), h = Math.sqrt(Math.max(0, a * a - x * x));
  if (!ortho(pole, d)) { pole[0] = 0; pole[1] = 0; pole[2] = 1; if (!ortho(pole, d)) { pole[0] = 1; pole[1] = 0; pole[2] = 0; ortho(pole, d); } }
  for (let i = 0; i < 3; i++) { m[i] = s[i] + d[i] * x + pole[i] * h; e[i] = s[i] + d[i] * c; }
}
// rotation that takes a bone from its rest direction (and rest bend side) to the direction from->to (and bend side pole)
const restFrames = new Map();
function restFrame(rig, a, b, bend) {
  const key = rig.name + a;
  let f = restFrames.get(key);
  if (!f) {
    const A = rig.rest[a], C = rig.rest[b], y = norm([C[0] - A[0], C[1] - A[1], C[2] - A[2]]), z = [...bend];
    ortho(z, y);
    f = qinv([0, 0, 0, 1], qframeYZ([0, 0, 0, 1], y, z));
    restFrames.set(key, f);
  }
  return f;
}
function aim(o, rig, bone, next, bend, from, to, pole) {
  const y = t2, z = t3;
  y[0] = to[0] - from[0]; y[1] = to[1] - from[1]; y[2] = to[2] - from[2]; norm(y);
  z[0] = pole[0]; z[1] = pole[1]; z[2] = pole[2];
  if (!ortho(z, y)) { z[0] = 0; z[1] = 1; z[2] = 0; ortho(z, y); }
  qframeYZ(o, y, z);
  return qmul(o, o, restFrame(rig, bone, next, bend));
}

const ELBOW = [0, 0, -1], KNEE = [0, 0, 1];
// v carried along by the shortest turn from the unit vector a to the unit vector b: a bend direction for every limb direction,
// without the sudden flips a fixed pole has (its only singular spot is straight away from a, where no limb goes)
function transport(o, a, b, v) {
  const c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0];
  const k = (x * v[0] + y * v[1] + z * v[2]) / Math.max(1 + c, 0.02), vx = v[0], vy = v[1], vz = v[2];
  o[0] = vx * c + y * vz - z * vy + x * k; o[1] = vy * c + z * vx - x * vz + y * k; o[2] = vz * c + x * vy - y * vx + z * k;
  return o;
}
const ARM0 = { L: norm([0.25, -0.25, 0.93]), R: norm([-0.25, -0.25, 0.93]) }, ELBOW0 = { L: [0.5, -0.86, -0.1], R: [-0.5, -0.86, -0.1] }, DOWN = [0, -1, 0];
for (const s of ['L', 'R']) ortho(ELBOW0[s], ARM0[s]);
const socketInv = {};
for (const rig of Object.values(RIGS)) for (const s of ['L', 'R']) socketInv[rig.name + s] = qinv([0, 0, 0, 1], qframeYZ([0, 0, 0, 1], rig.grip[s].y, rig.grip[s].d));

const UP = [0, 1, 0], pb = [0, 0, 0], zr = [0, 0, 0], fd = [0, 0, 0], roll = [0, 0, 0, 1];
const G = [0, 0, 0], W = [0, 0, 0], wrist = [0, 0, 0], pole = [0, 0, 0], end = [0, 0, 0], hq = [0, 0, 0, 1], wq = [0, 0, 0, 1], aq = [0, 0, 0, 1];
function arm(rig, B, F, side) {
  const sgn = side === 'L' ? 1 : -1, cl = CH[`cl${side}`], P = B.p, Q = B.q;
  // the collar bone follows a raised or crossing arm
  const dAt = CH[`d${side}`];
  const dx = F[dAt], dy = F[dAt + 1], dz = F[dAt + 2], dl = Math.hypot(dx, dy, dz) || 1, reach = F[dAt + 3];
  const c = rig.rest[`clav${side}`], s = rig.rest[`upperArm${side}`], len = Math.abs(s[0] - c[0]);
  qrot(t4, qinv(q1, Q.chest), [dx / dl, dy / dl, dz / dl]);
  const up = clamp(F[cl] / len + Math.max(0, t4[1] + 0.15) * 0.42, -0.5, 0.8), fw = clamp(F[cl + 1] / len + Math.max(0, t4[2]) * 0.18 + Math.max(0, -sgn * t4[0]) * 0.22, -0.5, 0.7);
  child(rig, B, `clav${side}`, 'chest');
  qmul(Q[`clav${side}`], Q.chest, qmul(q2, qaxis(q2, 0, 0, 1, sgn * up), qaxis(q1, 0, 1, 0, -sgn * fw)));
  const S = child(rig, B, `upperArm${side}`, `clav${side}`);
  // grip target
  shoulder(rig, B, side, G);
  G[0] += (dx / dl) * reach; G[1] += (dy / dl) * reach; G[2] += (dz / dl) * reach;
  const qa = CH[`q${side}`];
  wq[0] = F[qa]; wq[1] = F[qa + 1]; wq[2] = F[qa + 2]; wq[3] = F[qa + 3]; qnorm(wq);
  if (side === 'L' && F[CH.two + 1] > 0) {
    const k = F[CH.two + 1], R = B.gripR;
    qrot(W, R.q, [0, 1, 0]);
    for (let i = 0; i < 3; i++) G[i] += (R.p[i] + W[i] * F[CH.two] - G[i]) * k;
    // its own knuckle direction, around the axis of the weapon
    qrot(t2, wq, UP);
    for (let i = 0; i < 3; i++) t2[i] = t2[i] * (1 - k) + W[i] * k;
    norm(t2); qrot(t3, wq, KNEE);
    if (!ortho(t3, t2)) { qrot(t3, R.q, KNEE); ortho(t3, t2); }
    qframeYZ(wq, t2, t3);
  }
  const auto = F[CH[`auto${side}`]], free = F[CH[`free${side}`]] * (side === 'L' ? 1 - F[CH.two + 1] : 1), g = rig.grip[side], inv = socketInv[rig.name + side];
  const E = P[`foreArm${side}`], pk = CH[`e${side}`], pw = F[pk + 3], most = (46 - 40 * free) * D;
  transport(pb, ARM0[side], t4, ELBOW0[side]);
  qrot(pb, Q.chest, pb);
  if (pw > 0) for (let i = 0; i < 3; i++) pb[i] = pb[i] * (1 - pw) + F[pk + i] * pw;
  qmul(hq, wq, inv);
  for (let it = 0; it < 4; it++) {
    qrot(wrist, hq, g.pos);
    wrist[0] = G[0] - wrist[0]; wrist[1] = G[1] - wrist[1]; wrist[2] = G[2] - wrist[2];
    pole[0] = pb[0]; pole[1] = pb[1]; pole[2] = pb[2];
    limb(S, wrist, rig.arm[0], rig.arm[1], pole, E, end);
    if (it === 3) break;
    // the fist sits around the shaft so that the knuckles point away from the forearm ...
    const f = fd;
    f[0] = end[0] - E[0]; f[1] = end[1] - E[1]; f[2] = end[2] - E[2]; norm(f);
    qrot(W, wq, UP); qrot(zr, wq, KNEE);
    t3[0] = f[0]; t3[1] = f[1]; t3[2] = f[2];
    const kink = 1 - Math.abs(f[0] * W[0] + f[1] * W[1] + f[2] * W[2]);
    let turn = 0;
    if (ortho(t3, W)) {
      const co = zr[0] * t3[0] + zr[1] * t3[1] + zr[2] * t3[2];
      const si = (zr[1] * t3[2] - zr[2] * t3[1]) * W[0] + (zr[2] * t3[0] - zr[0] * t3[2]) * W[1] + (zr[0] * t3[1] - zr[1] * t3[0]) * W[2];
      const a = Math.atan2(si, co), m = Math.abs(a);
      turn = (m < 2 ? a : Math.sign(a) * 2 * (Math.PI - m) / (Math.PI - 2)) * clamp(kink * 7, 0, 1);
    }
    qmul(aq, qaxis(q1, W[0], W[1], W[2], turn), wq);
    if (auto > 0) for (let i = 0; i < 4; i++) roll[i] = wq[i] * (1 - auto) + aq[i] * auto; else for (let i = 0; i < 4; i++) roll[i] = wq[i];
    qmul(hq, aq, inv);
    // ... and a wrist only bends so far: past that the shaft lies slanted in the hand
    qrot(zr, hq, g.d);
    const cb = clamp(zr[0] * f[0] + zr[1] * f[1] + zr[2] * f[2], -1, 1), bend = Math.acos(cb);
    if (bend > most) {
      t3[0] = zr[1] * f[2] - zr[2] * f[1]; t3[1] = zr[2] * f[0] - zr[0] * f[2]; t3[2] = zr[0] * f[1] - zr[1] * f[0];
      const l = Math.hypot(t3[0], t3[1], t3[2]);
      if (l > 1e-4) qmul(hq, qaxis(q1, t3[0] / l, t3[1] / l, t3[2] / l, bend - most), hq);
    }
  }
  for (let i = 0; i < 4; i++) wq[i] = roll[i];
  qnorm(wq); qnorm(hq);
  if (free > 0) {     // an empty hand (or one that just carries) takes its prop along
    qmul(aq, hq, qinv(q1, inv));
    const sg = aq[0] * wq[0] + aq[1] * wq[1] + aq[2] * wq[2] + aq[3] * wq[3] < 0 ? -1 : 1;
    for (let i = 0; i < 4; i++) wq[i] = wq[i] * (1 - free) + aq[i] * sg * free;
    qnorm(wq);
  }
  const H = P[`hand${side}`];
  H[0] = end[0]; H[1] = end[1]; H[2] = end[2];
  aim(Q[`upperArm${side}`], rig, `upperArm${side}`, `foreArm${side}`, ELBOW, S, E, pole);
  const fq = aim(Q[`foreArm${side}`], rig, `foreArm${side}`, `hand${side}`, ELBOW, E, H, pole);
  // half of the hand's roll already happens in the forearm
  qmul(q2, qinv(q1, fq), hq);
  const tw = 2 * Math.atan2(q2[0] * g.d[0] + q2[1] * g.d[1] + q2[2] * g.d[2], q2[3]);
  const tn = tw > Math.PI ? tw - 2 * Math.PI : tw < -Math.PI ? tw + 2 * Math.PI : tw, ta = Math.abs(tn);
  const half = Math.sign(tn) * (ta < 1.9 ? ta * 0.5 : 0.95 * (Math.PI - ta) / (Math.PI - 1.9));     // back to 0 at half a turn: no seam
  qmul(fq, fq, qaxis(q1, g.d[0], g.d[1], g.d[2], half));
  const h = Q[`hand${side}`];
  h[0] = hq[0]; h[1] = hq[1]; h[2] = hq[2]; h[3] = hq[3];
  child(rig, B, `fingers${side}`, `hand${side}`);
  const open = (1 - clamp(F[CH.fist + (side === 'L' ? 0 : 1)], 0, 1)) * 1.25;
  qmul(Q[`fingers${side}`], h, qaxis(q1, g.y[0], g.y[1], g.y[2], sgn * open));
  const grip = side === 'L' ? B.gripL : B.gripR, wp = side === 'L' ? B.weaponL : B.weaponR;
  qrot(grip.p, h, g.pos);
  for (let i = 0; i < 3; i++) grip.p[i] += H[i];
  for (let i = 0; i < 4; i++) { grip.q[i] = wq[i]; wp.q[i] = wq[i]; }
  const sl = side === 'R' ? F[CH.slide] : 0;
  qrot(W, wq, [0, 1, 0]);
  for (let i = 0; i < 3; i++) wp.p[i] = grip.p[i] + W[i] * sl;
}

const ank = [0, 0, 0];
function leg(rig, B, F, side) {
  const sgn = side === 'L' ? 1 : -1, P = B.p, Q = B.q, a = CH[`a${side}`], fqAt = CH[`fq${side}`];
  const S = child(rig, B, `thigh${side}`, 'hips'), K = P[`shin${side}`], A = P[`foot${side}`], fq = Q[`foot${side}`];
  ank[0] = F[a]; ank[1] = F[a + 1]; ank[2] = F[a + 2];
  fq[0] = F[fqAt]; fq[1] = F[fqAt + 1]; fq[2] = F[fqAt + 2]; fq[3] = F[fqAt + 3];
  const fy = F[CH[`fy${side}`]] * D / 2;
  q2[0] = 0; q2[1] = Math.sin(fy); q2[2] = 0; q2[3] = Math.cos(fy);
  qmul(fq, q2, fq); qnorm(fq);
  // knees point between the foot and the pelvis, seen from the pelvis
  qinv(q1, Q.hips);
  qrot(t4, fq, [0.12 * sgn, 0.05, 1]); qrot(t4, q1, t4);
  zr[0] = 0.08 * sgn + t4[0] * 0.5; zr[1] = 0; zr[2] = 0.5 + Math.max(t4[2], 0.1) * 0.5;
  fd[0] = ank[0] - S[0]; fd[1] = ank[1] - S[1]; fd[2] = ank[2] - S[2]; norm(fd); qrot(fd, q1, fd);
  transport(pole, DOWN, fd, zr); qrot(pole, Q.hips, pole);
  const pk = CH[`k${side}`], pw = F[pk + 3];
  if (pw > 0) { norm(pole); for (let i = 0; i < 3; i++) pole[i] = pole[i] * (1 - pw) + F[pk + i] * pw; }
  limb(S, ank, rig.leg[0], rig.leg[1], pole, K, A);
  aim(Q[`thigh${side}`], rig, `thigh${side}`, `shin${side}`, KNEE, S, K, pole);
  aim(Q[`shin${side}`], rig, `shin${side}`, `foot${side}`, KNEE, K, A, pole);
  child(rig, B, `toe${side}`, `foot${side}`);
  qmul(Q[`toe${side}`], fq, qeuler(q1, F[CH[`toe${side}`]], 0, 0));
}

// channels -> world transforms in character space. opt.look = [yaw, pitch] extra head turn in degrees, opt.root applies root motion
export function solvePose(rig, F, opt = {}, B = makeBody(rig)) {
  B.sway[0] = opt.sway ? opt.sway[0] : 0; B.sway[1] = opt.sway ? opt.sway[1] : 0; B.sway[2] = opt.sway ? opt.sway[2] : 0;
  torso(rig, B, F);
  const P = B.p, Q = B.q, ly = opt.look ? opt.look[0] : 0, lp = opt.look ? opt.look[1] : 0;
  child(rig, B, 'neck', 'chest');
  qmul(Q.neck, Q.chest, qeuler(q1, F[CH.head] * 0.4 + lp * 0.4, F[CH.head + 1] * 0.4 + ly * 0.4, F[CH.head + 2] * 0.4));
  child(rig, B, 'head', 'neck');
  qmul(Q.head, Q.neck, qeuler(q1, F[CH.head] * 0.6 + lp * 0.6, F[CH.head + 1] * 0.6 + ly * 0.6, F[CH.head + 2] * 0.6));
  if (P.jaw) { child(rig, B, 'jaw', 'head'); qmul(Q.jaw, Q.head, qeuler(q1, F[CH.jaw], 0, 0)); }
  arm(rig, B, F, 'R'); arm(rig, B, F, 'L');
  leg(rig, B, F, 'L'); leg(rig, B, F, 'R');
  B.lift = F[CH.root + 1];
  if (opt.root) {       // for previews: move the whole figure
    const y = qeuler([0, 0, 0, 1], 0, F[CH.root + 3], 0), x = F[CH.root], h = F[CH.root + 1], z = F[CH.root + 2];
    const go = (p, q) => { qrot(p, y, p); p[0] += x; p[1] += h; p[2] += z; qmul(q, y, [...q]); };
    for (const b of rig.driven) go(P[b], Q[b]);
    for (const w of ['gripR', 'gripL', 'weaponR', 'weaponL']) go(B[w].p, B[w].q);
  }
  return B;
}
const PHYSICS = /^(beard|stache|hat|coat|belly|scroll|keys)/;
for (const rig of Object.values(RIGS)) rig.driven = rig.bones.map((b) => b.name).filter((n) => n !== 'root' && !PHYSICS.test(n));
