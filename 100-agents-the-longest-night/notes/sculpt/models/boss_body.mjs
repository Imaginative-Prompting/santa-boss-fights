// Saint Nicholas, body: torso coat, sleeves, fur mantle + cuffs, stole, sleigh-bell strap, belt, gloves, legs, boots.
// Everything is a signed distance field in metres, bind pose (A-pose), facing +Z, his left = +X. No skirt here (cloth.js), no head, no beard.
// ---------- tiny vector + sdf kit ----------
const V = (x, y, z) => [x, y, z];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => a + (b - a) * t;
const mixv = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const bump = (x, c, w) => { const t = (x - c) / w; return Math.exp(-t * t); };
// value noise, cheap and deterministic
const hash = (i, j, k) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, z) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t, h = hash;
  return l(l(l(h(i, j, k), h(i + 1, j, k), u), l(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), l(l(h(i, j, k + 1), h(i + 1, j, k + 1), u), l(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
};
const fbm = (x, y, z) => noise(x, y, z) * 0.6 + noise(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.15;
const fold = ph => Math.abs(Math.sin(ph * .5)) ** .8 * 1.6 - 1.05;                                   // cloth: round ridges, pinched valleys
const segT = (p, a, b) => { const ab = sub(b, a); return clamp(dot(sub(p, a), ab) / dot(ab, ab)); };
const capsule = (p, a, b, ra, rb) => { const t = segT(p, a, b); const q = add(a, sub(b, a), t); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - mix(ra, rb, t); };
const ell = (x, y, z, rx, ry, rz) => { const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
const rbox = (x, y, z, hx, hy, hz, r) => { const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r, c = Math.abs(z) - hz + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r; };
// profile through control points, monotone-ish smooth (Catmull-Rom on uneven knots)
const profile = pts => y => {
  const n = pts.length; if (y <= pts[0][0]) return pts[0].slice(1); if (y >= pts[n - 1][0]) return pts[n - 1].slice(1);
  let i = 0; while (y > pts[i + 1][0]) i++; const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)], h = p2[0] - p1[0], t = (y - p1[0]) / h, r = [];
  for (let c = 1; c < p1.length; c++) { const m1 = (p2[c] - p0[c]) / Math.max(1e-6, p2[0] - p0[0]) * h, m2 = (p3[c] - p1[c]) / Math.max(1e-6, p3[0] - p1[0]) * h, t2 = t * t, t3 = t2 * t; r.push((2 * t3 - 3 * t2 + 1) * p1[c] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[c] + (t3 - t2) * m2); }
  return r;
};

// ---------- the skeleton (contracts §5); the pipeline's B wins if it has the joint ----------
const REST = { hips: [0, 2.05, 0], spine: [0, 2.45, -.02], chest: [0, 2.95, -.04], neck: [0, 3.5, .02], head: [0, 3.7, .08], clavL: [.25, 3.35, 0], upperArmL: [.72, 3.32, -.02], foreArmL: [1.22, 2.72, 0], handL: [1.66, 2.15, .06], thighL: [.32, 1.95, 0], shinL: [.36, 1.05, .03], footL: [.38, .22, -.02], toeL: [.38, .08, .28] };

// torso cross sections: y, rx, rz, centre z   (belly low, barrel chest, sloping shoulders)
const TORSO = profile([[1.96, .585, .50, .03], [2.05, .60, .53, .04], [2.16, .625, .565, .055], [2.36, .725, .70, .115], [2.58, .775, .725, .125], [2.86, .79, .665, .085], [3.10, .80, .59, .035], [3.32, .75, .50, -.01], [3.50, .60, .42, -.02], [3.64, .40, .34, .0], [3.76, .28, .28, .03]]);
export const torso = (x, y, z) => {
  const [rx, rz, cz] = TORSO(y); const zz = z - cz, k0 = Math.hypot(x / rx, zz / rz), k1 = Math.hypot(x / (rx * rx), zz / (rz * rz)); let d = k1 < 1e-6 ? -Math.min(rx, rz) : k0 * (k0 - 1) / k1;
  d *= 0.93; d = smin(d, ell(x, y - 3.36, z + .25, .60, .40, .30), .24);                              // hunched back
  return smax(smax(d, 1.99 - y, .05), y - 3.70, .06);
};
// long gravity folds in heavy velvet: pulled in at the belt, hanging from the shoulders, crumpled under the arms
const torsoFolds = (x, y, z) => {
  const a = Math.atan2(x, z - .04), up = sst(2.2, 2.55, y), belt = bump(y, 2.27, .16), side = Math.abs(Math.sin(a)) ** 1.5;
  const ca = Math.cos(a), sa = Math.sin(a), q = noise(sa * 2.4, y * 1.6, ca * 2.4), q2 = noise(sa * 3.1 + 5, y * 1.1, ca * 3.1);   // seamless round the body
  let d = belt * .052 * fold(a * 16 + 2.2 * Math.sin(a * 3 + y * 2) + q * 4) * (.65 + .5 * q2);
  d += up * .036 * (.25 + .75 * side) * fold(a * 8 + y * 2.6 + q * 5) * (.7 + .5 * q2) * (1 - .4 * bump(y, 2.27, .16));
  d += .036 * bump(y, 2.86, .22) * side * fold(y * 19 + Math.abs(a) * 6 + q * 4);
  return d + .010 * fbm(x * 2.6, y * 2.0, z * 2.6);
};
// a sleeve: arm axis a>e>w, wide, sagging at the elbow, crumpled rings, flaring to the cuff
const sleeve = (B, sx) => {
  const a = B.upperArmL, e = B.foreArmL, w = B.handL, m = p => [p[0] * sx, p[1], p[2]]; const A = m(a), E = m(e), W = m(w), fd = norm(sub(W, E)), end = add(E, fd, Math.hypot(...sub(W, E)) - .10);
  const sag = [E[0] - sx * .02, E[1] - .085, E[2] - .03];
  return (x, y, z) => {
    const p = [x, y, z]; let d = ell(x - A[0] + sx * .02, y - A[1] - .03, z - A[2], .425, .405, .43);                       // the huge rounded shoulder
    d = smin(d, capsule(p, A, E, .375, .312), .10); d = smin(d, capsule(p, E, end, .305, .300), .07); d = smin(d, Math.hypot(x - sag[0], y - sag[1], z - sag[2]) - .285, .12);
    const t1 = dot(sub(p, A), norm(sub(E, A))), L1 = Math.hypot(...sub(E, A)), t2 = dot(sub(p, E), fd), L2 = Math.hypot(...sub(W, E)); const u1 = clamp(t1 / L1), u2 = clamp(t2 / L2), q1 = mixv(A, E, u1), q2 = mixv(E, W, u2), e1 = Math.exp(-14 * Math.hypot(x - q1[0], y - q1[1], z - q1[2])), e2 = Math.exp(-14 * Math.hypot(x - q2[0], y - q2[1], z - q2[2])), k2 = e2 / (e1 + e2 + 1e-12), u = u1 * (1 - k2) + (1 + u2) * k2, cy = q1[1] * (1 - k2) + q2[1] * k2, cz = q1[2] * (1 - k2) + q2[2] * k2;
    const rl = Math.hypot(z - cz, y - cy) + 1e-6, sn = (z - cz) / rl, cs = (y - cy) / rl, n = noise(u * 4 + sx * 3, sn * 1.6, cs * 1.6), lean = sn * 1.5 + cs * .8;                  // rings that lean and wander
    let f = .062 * bump(u, 1.02, .30) * fold(u * 27 + lean * 1.5 + n * 3.2) * (.75 - .4 * cs) + .042 * bump(u, 1.66, .22) * fold(u * 36 - lean * 1.3 + n * 3) + .036 * bump(u, .50, .22) * fold(u * 17 + lean * 2.2 + n * 3.4);
    f += .009 * fbm(x * 2.8 + 9, y * 2.8, z * 2.8); d -= f;
    return smax(d, dot(sub(p, end), fd) - .0, .05);
  };
};

// ---------- hands: neutral wrist, fist closed round a shaft (hole r .075) ----------
// frame in the bind pose: d = away from the forearm, g = shaft direction (thumb side, forward), n = palm normal
export const handFrame = (B, sx) => { const m = p => [p[0] * sx, p[1], p[2]], d = norm(sub(m(B.handL), m(B.foreArmL))); let g = [0, 0, 1]; g = norm(add(g, d, -dot(g, d))); let n = cross(g, d); if (n[0] * sx > 0) n = n.map(v => -v); return { o: m(B.handL), d, g, n, grip: add(m(B.handL), d, .24) }; };
const hand = (B, sx, part) => {   // part 'palm' = glove + thumb, 'fingers' = the four fingers: two closed shapes, so nothing tears when the fist opens
  const F = handFrame(B, sx), P = (a, b, c) => add(add(add(F.grip, F.d, a), F.g, b), F.n, c), seg = []; // a: away from the arm, b: thumb side, c: palm side
  const R = .146;                                                                                          // finger path radius round the shaft (shaft .075 + finger .06, squeezed)
  for (let i = 0; i < 4; i++) { const b = .187 - i * .127, len = [1, 1.05, 1.0, .88][i], r = [.084, .087, .083, .074][i]; const at = (deg, k = 1) => { const q = deg * Math.PI / 180; return P(Math.cos(q) * R * k * (1.05), b + (i - 1.5) * -.004, Math.sin(q) * R * k); };
    // knuckle on the back of the hand, over the front, tucked under into the palm
    const pts = [at(-118, 1.12), at(-52, 1.20), at(16 * len, 1.13), at(82 * len, 1.02), at(140 * len, .93)]; for (let j = 0; j < 4; j++) seg.push([pts[j], pts[j + 1], r * [1.12, 1.04, .98, .92][j], r * [1.04, .98, .92, .84][j], j]); }
  const th = [P(-.17, .19, -.03), P(-.08, .315, .06), P(.055, .312, .150), P(.170, .250, .160)]; const thr = [.114, .106, .096, .082];
  return (x, y, z) => {
    const p = [x, y, z], q = sub(p, F.grip), a = dot(q, F.d), b = dot(q, F.g), c = dot(q, F.n); if (Math.hypot(a, b, c) > .72) return Math.hypot(a, b, c) - .6;
    let fd = 9; for (const s of seg) fd = Math.min(fd, capsule(p, s[0], s[1], s[2], s[3])); const hole = .073 - Math.hypot(a, c);
    if (part === 'fingers') return smax(fd, hole, .012);
    let dd = rbox(a + .10, b - .005, c + .148, .20, .280, .10, .088);                                       // back of the hand + palm slab
    dd = smin(dd, rbox(a + .205, b, c + .02, .10, .225, .13, .09), .08); dd = smin(dd, capsule(p, add(F.o, F.d, -.16), P(-.15, 0, -.06), .175, .168), .09);
    let t = 9; for (let i = 0; i < 3; i++) t = smin(t, capsule(p, th[i], th[i + 1], thr[i], thr[i + 1]), .02);
    dd = smin(dd, t, .045);
    const kn = Math.max(0, 1 - Math.hypot(a - .035, c + .21) / .13); dd -= .013 * kn * Math.cos((b - .187) * 49.5);                // knuckle row
    dd -= .0045 * Math.sin(a * 90 + noise(a * 14, b * 14, c * 14) * 3) * bump(a, -.2, .1);                          // creases at the wrist
    return smax(dd, hole, .012);
  };
};
// finger weight: 0 at the knuckles, 1 past them (polar angle round the shaft: -118 knuckle .. 0 front .. +140 tucked)
export const fingerW = (B, sx) => { const F = handFrame(B, sx); return (x, y, z) => { const q = sub([x, y, z], F.grip); let th = Math.atan2(dot(q, F.n), dot(q, F.d)) * 57.3; if (th < -155) th += 360; return sst(-96, -44, th); }; };

// ---------- legs ----------
const legs = B => (x, y, z) => {
  const s = x < 0 ? -1 : 1, X = x * s, T = B.thighL, K = B.shinL, F = B.footL, p = [X, y, z]; let d = capsule(p, [T[0] - .02, T[1] + .06, T[2]], K, .285, .205); d = smin(d, capsule(p, K, [F[0], .72, F[2]], .20, .19), .08);
  d = smin(d, ell(X - .0, y - 2.0, z - .01, .56, .24, .42), .16);
  const u = (T[1] - y), ang = Math.atan2(z, X - .33); d -= .020 * bump(y, 1.05, .16) * Math.sin(y * 38 + ang * 1.6 + noise(X * 4, y * 5, z * 4) * 2.5) + .012 * bump(y, 1.62, .3) * Math.sin(ang * 6 + y * 8 + s) + .010 * fbm(X * 4, y * 3, z * 4 + s * 5) + u * 0;
  return smax(d, .60 - y, .03);
};
const boot = B => (x, y, z) => {
  const s = x < 0 ? -1 : 1, X = x * s - B.footL[0], Z = z - B.footL[2]; const cz = -.01;
  let d = Math.hypot(X / 1.0, (Z - cz) / 1.06) - profileBoot(y); d = smax(smax(d, y - .93, .03), .08 - y, .05) * .96;
  const foot = smin(ell(X, y - .13, Z - .14, .165, .155, .34), ell(X - s * 0, y - .125, Z - .34, .185, .150, .20), .10); d = smin(d, foot, .10);
  d = smin(d, ell(X, y - .13, Z + .14, .150, .15, .13), .08);
  const ang = Math.atan2(Z, X); d -= .022 * bump(y, .36, .10) * Math.sin(y * 52 + Math.sin(ang) * 2.6 + noise(X * 6, y * 6, Z * 6 + s) * 1.6) + .008 * fbm(X * 6 + s * 3, y * 6, Z * 6) + .008 * bump(y, .70, .1) * Math.sin(ang * 5 + y * 9);
  return smax(d, .055 - y, .02);
};
const profileBoot = (() => { const f = profile([[.0, .15], [.22, .165], [.40, .175], [.62, .218], [.80, .244], [.95, .258]]); return y => f(y)[0]; })();

// ---------- ellipse-following helpers for things worn on the torso ----------
const ring = (y, a, out = 0) => { const [rx, rz, cz] = TORSO(y), s = Math.sin(a), c = Math.cos(a), r = 1 / Math.hypot(s / (rx + out), c / (rz + out)); return [s * r, y, cz + c * r]; };

export default {
  rig: 'boss', cell: 0.018, tris: 52000,
  build(k, B0) {
    const B = {}; for (const n in REST) B[n] = (B0 && B0[n]) || REST[n];
    const arm = sx => sx > 0 ? 'L' : 'R';
    // smooth weights along the spine; shoulders lean to clavicle/arm
    const torsoW = (x, y, z) => { const h = 1 - sst(2.10, 2.45, y), c = sst(2.55, 3.05, y), nk = sst(3.52, 3.68, y) * .6, sp = Math.max(0, 1 - h - c), S = x < 0 ? 'R' : 'L', ax = Math.abs(x), sh = sst(.38, .80, ax) * sst(2.75, 3.15, y); const w = { hips: h, spine: sp, chest: c * (1 - nk) * (1 - sh), neck: c * nk * (1 - sh) }; w['clav' + S] = c * sh * .75; w['upperArm' + S] = c * sh * .25; const bl = .85 * sst(.10, .62, z ?? 0) * Math.exp(-(((y - 2.50) / .34) ** 2)) * Math.exp(-((x / .60) ** 2)); if (bl > .01) { for (const n in w) w[n] *= 1 - bl; w.belly = bl; } return w; };
    const armW = sx => { const S = arm(sx), A = V(B.upperArmL[0] * sx, B.upperArmL[1], B.upperArmL[2]), E = V(B.foreArmL[0] * sx, B.foreArmL[1], B.foreArmL[2]), ab = norm(sub(E, A)), L = Math.hypot(...sub(E, A)), fd = norm(sub(V(B.handL[0] * sx, B.handL[1], B.handL[2]), E));
      return (x, y, z) => { const p = [x, y, z], t = dot(sub(p, A), ab), bend = dot(sub(p, E), norm(add(ab, fd))); const f = sst(-.17, .17, bend), sh = 1 - sst(-.22, .20, t), w = {}; w['foreArm' + S] = f; w['upperArm' + S] = (1 - f) * (1 - sh); w['clav' + S] = (1 - f) * sh * .62; w.chest = (1 - f) * sh * .38; return w; }; };
    const legW = (x, y) => { const S = x < 0 ? 'R' : 'L', kn = 1 - sst(.92, 1.18, y), hp = sst(1.80, 2.12, y) , mid = 1 - sst(.02, .16, Math.abs(x)); const w = {}; w.hips = Math.max(hp, mid * sst(1.6, 1.9, y)); const r = 1 - w.hips; w['shin' + S] = r * kn; w['thigh' + S] = r * (1 - kn); return w; };
    const bootW = (x, y, z) => { const S = x < 0 ? 'R' : 'L', ft = 1 - sst(.20, .40, y), toe = sst(.20, .34, z - B.footL[2]) * ft, w = {}; w['shin' + S] = 1 - ft; w['foot' + S] = ft - toe; w['toe' + S] = toe; return w; };

    // ----- the coat -----
    const velvet = (x, y, z) => { const n = fbm(x * 1.6, y * 1.4, z * 1.6), low = 1 - sst(2.1, 2.9, y); const fo = torsoFolds(x, y, z), arm_ = sst(.95, 1.6, Math.abs(x)), v = clamp(1 + n * .20 - low * .16 - arm_ * .22 + (Math.abs(x) < .8 ? clamp(fo * 14, -.45, .15) : 0), .35, 1.25); return [.342 * v, .0072 * v + .006 * low, .0144 * v + .007 * low]; };
    const coat = k.part('coat', { color: '#9E1420', rough: .92, metal: 0, smooth: .09, mat: 'coat', cell: .017 });
    coat.sdf((x, y, z) => torso(x, y, z) - torsoFolds(x, y, z), [-1.0, 1.94, -.85], [1.0, 3.80, .95], { bone: torsoW, color: velvet });
    for (const sx of [1, -1]) { const S = sleeve(B, sx); coat.sdf(S, sx > 0 ? [.22, 1.70, -.62] : [-2.10, 1.70, -.62], sx > 0 ? [2.10, 3.90, .66] : [-.22, 3.90, .66], { bone: armW(sx), color: velvet }); }

    // ----- fur: mantle over the shoulders, front band, cuffs, boot tops -----
    const clump = (x, y, z, s = 1) => .022 * noise(x * 9 * s, y * 7 * s, z * 9 * s) + .012 * noise(x * 19 * s, y * 15 * s, z * 19 * s);
    const tuft = (x, y, z, s) => { const n = noise(x * 5.2 * s + 3, y * 4.4 * s, z * 5.2 * s), m = noise(x * 11 * s, y * 9 * s + 4, z * 11 * s); return .038 * n + .020 * (1 - Math.abs(m) * 2) + .010 * noise(x * 23, y * 19, z * 23) - .03 * sst(.45, .75, noise(x * 3.1 + 11, y * 3.1, z * 3.1)); };
    const grade = (lo, hi) => (x, y, z) => { const n = tuft(x, y, z, 1), v = clamp(.52 + n * 9 + .5 * fbm(x * 2.2, y * 2.2, z * 2.2) + .25 * noise(x * 30, y * 9, z * 30)), g = v * v * (3 - 2 * v); return [mix(lo[0], hi[0], g), mix(lo[1], hi[1], g), mix(lo[2], hi[2], g)]; };
    const furCol = grade([.27, .255, .23], [.56, .53, .46]), wolfC = grade([.088, .078, .070], [.36, .335, .285]);                    // #8F8B82..#C5C0B4 cuffs, #54504C..#A29D92 wolf pelt
    const wolf = (x, y, z) => { const c = wolfC(x, y, z), up = sst(3.55, 3.95, y) * clamp(.5 + 3 * noise(x * 7, y * 7, z * 7)); return [mix(c[0], .50, up * .55), mix(c[1], .52, up * .55), mix(c[2], .56, up * .55)]; };   // frost only on the topmost tufts
    const fur = k.part('fur', { tris: 14000, color: furCol, rough: 1, metal: 0, smooth: .05, mat: 'fur', cell: .018 });
    const SL = sleeve(B, 1), SR = sleeve(B, -1);
    const vee = (x, y, z) => z < -.05 ? -1 : (.35 * sst(2.55, 3.30, y) + .02 * noise(y * 9, 3, 1) - Math.abs(x)) * .92 - sst(.16, -.05, z) * .6;
    const pelt = (x, y, z) => {                                       // hugs coat + shoulders like a bearskin, ends in a torn, combed edge; plunges to a V on the chest
      const dy = y - 3.70, dz = z, r = Math.hypot(x, dy, dz), a = Math.atan2(x, dz), ca = Math.cos(a), sa = Math.sin(a), f = Math.max(0, ca), bk = Math.max(0, -ca); const base = smin(torso(x, y, z), x > 0 ? SL(x, y, z) : SR(x, y, z), .22);
      const comb = noise(sa * 5.5 + 2, r * 1.6, ca * 5.5), fine = noise(sa * 15, r * 2.6, ca * 15), rag = .095 * comb + .075 * fine - .17 * sst(.30, .65, noise(sa * 3.7 + 8, 1.5, ca * 3.7)), Rb = .99 + .20 * Math.abs(sa) ** 3 + .10 * bk - .10 * f ** 2 + .12 * f ** 12 + rag;
      const t = r / Rb, thick = .125 + .085 * sst(.35, .85, t) + .040 * comb + .022 * fine + .012 * noise(x * 24, y * 20, z * 24) + .05 * bk * (1 - t) - .05 * f;
      return smax(smax(base - thick, (r - Rb) * .92, .13), vee(x, y, z), .10) * .88;
    };
    const collar = (x, y, z) => {                                     // rises behind his head, closes under the beard
      const a = Math.atan2(x, z + .02), f = Math.cos(a), front = Math.max(0, f), bk = Math.max(0, -f), s = Math.sin(a), Y = 3.63 - .24 * front ** 2 + .24 * bk ** 1.2, rr = 1 / Math.hypot(s / .53, f / .45), dr = Math.hypot(x, z + .02) - rr, dy = y - Y;
      return smax(Math.hypot(dr * .92 + dy * .28, dy * .78 - dr * .2) - .150 - .035 * bk - .025 * Math.sin(a * 6 + 1.7 * Math.sin(a * 3)) - tuft(x, y, z, 1), vee(x, y, z), .10);
    };
    const mantleW = (x, y, z) => { const S = x < 0 ? 'R' : 'L', ax = Math.abs(x), cl = sst(.30, .66, ax), up = sst(.62, 1.18, ax) * .36, w = { chest: 1 - cl }; w['clav' + S] = cl * (1 - up); w['upperArm' + S] = cl * up; return w; };
    fur.sdf(pelt, [-1.50, 2.45, -1.05], [1.50, 4.10, 1.10], { bone: mantleW, color: wolf });
    fur.sdf(collar, [-.82, 3.08, -.82], [.82, 4.22, .76], { color: wolf, bone: (x, y, z) => { const n = sst(3.6, 3.85, y) * .35; return { chest: 1 - n, neck: n }; } });
    const band = (x, y, z) => { const p = ring(clamp(y, 2.02, 3.2), 0, .015); return (Math.hypot(Math.max(0, Math.abs(x + .02 * Math.sin(y * 3)) - .045), (z - p[2]) * .9) - .058 - clump(x, y, z, 1.2) * .8) * .9; };
    fur.sdf((x, y, z) => smax(smax(band(x, y, z), 2.26 - y, .03), y - 2.44, .09), [-.2, 2.2, .3], [.2, 2.52, .98], { bone: torsoW });
    for (const sx of [1, -1]) { const F = handFrame(B, sx), c = add(F.o, F.d, -.150), S = arm(sx);                     // cuffs: fat doughnuts, slightly crooked
      fur.sdf((x, y, z) => { const q = sub([x, y, z], c), t = dot(q, F.d) + .02 * sx * dot(q, F.g), r = Math.hypot(dot(q, F.g), dot(q, F.n)); const an = Math.atan2(dot(q, F.g), dot(q, F.n)); return Math.hypot(Math.max(0, Math.abs(t) - .08), r - .25) - .145 - .02 * Math.sin(an * 5 + sx + 1.5 * Math.sin(an * 2)) - tuft(x, y, z, 1); }, add(c, V(.56, .56, .56), -1), add(c, V(.56, .56, .56)), { bone: { ['foreArm' + S]: .9, ['hand' + S]: .1 } }); }
    fur.sdf((x, y, z) => { const s = x < 0 ? -1 : 1, X = x * s - B.footL[0], Z = z - B.footL[2] + .01, r = Math.hypot(X, Z), an = Math.atan2(Z, X); return Math.hypot(r - .215, (y - .855 - .015 * Math.sin(an * 3 + s)) * .72) - .056 - .008 * Math.sin(an * 5 + 1.2 * Math.sin(an * 2)) - tuft(x, y, z, 1.1) * .5; }, [-.80, .72, -.45], [.80, 1.10, .45], { bone: (x) => ({ ['shin' + (x < 0 ? 'R' : 'L')]: 1 }) });

    // ----- bishop's stole: two embroidered bands from the neck to the belt -----
    const stoleX = y => .235 + .10 * sst(2.3, 3.0, y) + .03 * Math.sin(y * 2.4);
    const stole = k.part('stole', { color: '#6d5227', rough: .6, metal: .35, smooth: .015, mat: 'gold', cell: .015 });
    const stoleD = (x, y, z) => { const X = Math.abs(x), u = X - stoleX(y), base = torso(x, y, z) - torsoFolds(x, y, z) * .5 - .034; let relief = 0; const v = ((y - 2.2) / .20) % 1 - .5, cu = u / .1, cv = v * 2; relief = .008 * (Math.abs(Math.abs(cu) - .82) < .1 ? 1 : 0) + .010 * sst(.16, .04, Math.abs(Math.abs(cu) + Math.abs(cv) - .55)) + .012 * sst(.20, .08, Math.hypot(cu, cv)); return smax(smax(smax(Math.abs(base + .012) - .020 - relief, Math.abs(u) - .102, .012), 2.22 - y, .02), y - 3.30, .02) * .85; };
    stole.sdf((x, y, z) => z < 0 ? .4 - z * .2 : stoleD(x, y, z), [-.52, 2.18, .20], [.52, 3.36, .98], { bone: torsoW, color: (x, y, z) => { const u = (Math.abs(x) - stoleX(y)) / .1, v = (((y - 2.2) / .20) % 1 - .5) * 2, on = Math.abs(Math.abs(u) - .82) < .13 || Math.abs(Math.abs(u) + Math.abs(v) - .55) < .15 || Math.hypot(u, v) < .18; return on ? [.52, .31, .085] : [.11, .012, .018]; } });

    // ----- belt, buckle, sleigh-bell strap -----
    const leather = k.part('leather', { color: '#1D1714', rough: .5, metal: 0, smooth: .012, mat: 'leather', cell: .016 });
    const beltD = (x, y, z) => { const [rx, rz, cz] = TORSO(2.16), zz = z - cz, X = rx + .055, Z = rz + .055, k0 = Math.hypot(x / X, zz / Z), k1 = Math.hypot(x / (X * X), zz / (Z * Z)), r = k0 * (k0 - 1) / k1, a = Math.atan2(x, zz), dy = y - 2.16 - .018 * Math.sin(a + .6) - .03 * Math.max(0, Math.cos(a)) ** 2 * -1; const edge = .007 * (sst(.06, .085, Math.abs(dy)) - sst(.10, .112, Math.abs(dy))); return smax(Math.abs(r) - .032 - edge - .004 * noise(x * 7, y * 7, z * 7), Math.abs(dy) - .118, .018); };
    leather.sdf(beltD, [-.85, 1.96, -.72], [.85, 2.36, .86], { bone: { hips: 1 } });
    // the strap runs from his right shoulder across chest and back to the left hip
    const strapN = norm([.70, .72, .0]), strapO = V(.02, 2.86, 0); const strapD = (x, y, z) => { const s = dot(sub([x, y, z], strapO), strapN) - .02 * Math.sin(x * 4), b = torso(x, y, z) - torsoFolds(x, y, z) * .4 - .045; return smax(Math.abs(b) - .022, Math.abs(s) - .072, .014); };
    leather.sdf((x, y, z) => smax(strapD(x, y, z), 2.2 - y, .02), [-.95, 2.15, -.85], [.95, 3.62, .98], { bone: torsoW });
    const iron = k.part('iron', { color: '#3A3E48', rough: .42, metal: .9, smooth: .010, mat: 'iron', cell: .011 }), bz = TORSO(2.16)[1] + TORSO(2.16)[2] + .085;
    iron.sdf((x, y, z) => { const Y = y - 2.145, Z = z - bz + .10 * x * x, o = rbox(x, Y, Z, .205, .165, .034, .03), i = rbox(x, Y, Z, .135, .095, .09, .02); let d = smax(o, -i, .014); d = smin(d, rbox(x - .045, Y, Z - .018, .125, .020, .018, .016), .01); return d - .005 * noise(x * 22, y * 22, z * 22); }, [-.26, 1.95, bz - .14], [.26, 2.34, bz + .14], { bone: { hips: 1 } });
    const brass = k.part('brass', { color: '#B5853A', rough: .38, metal: 1, smooth: .008, mat: 'gold', cell: .011 });
    const bell = (c, out, r, bone) => { const up = norm(out), sl = norm(cross(up, Math.abs(up[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), s2 = cross(up, sl); brass.sdf((x, y, z) => { const q = sub([x, y, z], c), h = dot(q, up), a = dot(q, sl), b = dot(q, s2), R = Math.hypot(q[0], q[1], q[2]); let d = Math.abs(R - r + .006) - .009; d = smin(d, Math.hypot(Math.hypot(a, b) - r * .99, h) - .010, .012); const slit = Math.min(Math.max(Math.abs(a) - .010, Math.abs(b) - r * .72), Math.max(Math.abs(b) - .010, Math.abs(a) - r * .72)); if (h > 0) d = smax(d, -slit, .006); return d; }, add(c, V(r, r, r), -1.35), add(c, V(r, r, r), 1.35), { bone, color: [.46, .245, .055] }); };
    // bells along the strap: march round the torso in the strap's plane
    for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2 + .16; if (Math.abs(Math.sin(a / 2)) < .30) continue; let y = 2.86, p; for (let j = 0; j < 14; j++) { p = ring(clamp(y, 2.2, 3.5), a); y = strapO[1] - (p[0] - strapO[0]) * strapN[0] / strapN[1]; } if (y < 2.36 || y > 3.24) continue; const nrm = norm([torso(p[0] + .01, y, p[2]) - torso(p[0] - .01, y, p[2]), torso(p[0], y + .01, p[2]) - torso(p[0], y - .01, p[2]), torso(p[0], y, p[2] + .01) - torso(p[0], y, p[2] - .01)]); let c = V(p[0], y, p[2]); for (let j = 0; j < 4; j++) c = add(c, nrm, .115 - torso(...c)); bell(c, nrm, .066 + .010 * Math.sin(i * 2.4), torsoW(c[0], c[1], c[2])); }

    // ----- THE LIST: a parchment roll strapped across the small of his back, its loose end hanging, full of names -----
    const roll = k.part('scroll', { color: '#C9B48A', rough: .85, metal: 0, smooth: .012, mat: 'plain', cell: .013 }), rc = V(.02, 1.985, -.735), ink = [.045, .028, .02], paper = (x, y, z) => { const v = .85 + .3 * fbm(x * 5, y * 5, z * 5); return [.44 * v, .335 * v, .175 * v]; };
    roll.sdf((x, y, z) => { const X = x - rc[0], Y = y - rc[1] - .02 * Math.sin(X * 2.2), Z = z - rc[2], r = Math.hypot(Y, Z), a = Math.atan2(Y, Z), sp = Math.abs(((r - a * .0045) / .028 % 1 + 1) % 1 - .5) * .028; return smax(r - .118 - .006 * noise(X * 6, a * 1.2, 2), Math.abs(X) - .50 - .012 * noise(r * 30, a, 4) + (r < .11 ? .010 * sst(.006, .0, sp) : 0), .012); }, [-.54, 1.82, -.90], [.58, 2.15, -.58], { bone: { hips: 1 }, color: (x, y, z) => { const X = Math.abs(x - rc[0]); return X > .488 && Math.hypot(y - rc[1], z - rc[2]) < .1 ? [.20, .14, .07] : paper(x, y, z); } });
    // (its loose end is a live page with your own entries on it: src/boss/backlist.js)
    for (const X of [-.30, .30]) { leather.sdf((x, y, z) => { const r = Math.hypot(y - rc[1] - .02 * Math.sin(X * 2.2), z - rc[2]); return smax(Math.abs(r - .130) - .012, Math.abs(x - rc[0] - X) - .032, .008); }, [rc[0] + X - .05, 1.82, -.90], [rc[0] + X + .05, 2.15, -.56], { bone: { hips: 1 } }); leather.capsule([rc[0] + X, 2.20, -.60], [rc[0] + X, 2.07, -.69], .026, .022, { bone: { hips: 1 } }); }
    for (const X of [-.545, .545]) { iron.sphere([rc[0] + X * 1.03, rc[1], rc[2]], .036, { bone: { hips: 1 } }); iron.cylinder([rc[0] + X * .94, rc[1], rc[2]], [rc[0] + X * 1.02, rc[1], rc[2]], .022, .006, { bone: { hips: 1 } }); }
    // the keys to every house: an iron ring on the right hip
    { const o = V(-.665, 1.965, .345), H = { bone: { coatSR: 1 } }; iron.torus(o, .088, .011, { ...H, rot: [0, 28, 90] }); leather.capsule([-.61, 2.16, .33], [-.655, 2.05, .345], .030, .024, { bone: { hips: 1 } });
      for (let i = 0; i < 5; i++) { const a = -.62 + i * .31, t = V(Math.sin(a) * .06, -Math.cos(a) * .088, Math.sin(a) * .11), p = add(o, t), L = .20 + .035 * ((i * 7) % 4), e = add(p, norm(V(-.10 + .03 * i, -1, Math.sin(a) * .45)), L), dir = norm(sub(e, p)), side = norm(cross(dir, V(1, 0, .3))); iron.capsule(add(p, dir, .035), e, .0105, .0105, H); iron.torus(add(p, dir, .012), .028, .0085, { ...H, rot: [i * 21, 25, 90] }); for (const q of [.0, .035]) iron.capsule(add(e, dir, -q), add(add(e, dir, -q), side, .045 - q * .4), .0095, .0095, H); } }
    // studs round the belt
    for (let i = 0; i < 26; i++) { const a = (i + .5) / 26 * Math.PI * 2; if (Math.cos(a) > .93) continue; const [rx, rz, cz] = TORSO(2.16), X = rx + .088, Z = rz + .088, r = 1 / Math.hypot(Math.sin(a) / X, Math.cos(a) / Z), y = 2.16 + .018 * Math.sin(a + .6) - .03 * Math.max(0, Math.cos(a)) ** 2; brass.ellipsoid([Math.sin(a) * r, y, cz + Math.cos(a) * r], [.021, .021, .021], { bone: { hips: 1 } }); }

    // ----- gloves -----
    for (const sx of [1, -1]) { const S = arm(sx), F = handFrame(B, sx), leather = { color: '#1D1714', rough: .52, metal: 0, smooth: .02, mat: 'leather', cell: .012 }; const c = add(F.o, F.d, .16), fw = fingerW(B, sx); const lo = add(c, V(.56, .56, .56), -1), hi = add(c, V(.56, .56, .56));
      k.part('glove' + S, leather).sdf(hand(B, sx, 'palm'), lo, hi, { bone: { ['hand' + S]: 1 } });
      k.part('fingers' + S, leather).sdf(hand(B, sx, 'fingers'), lo, hi, { bone: (x, y, z) => { const w = fw(x, y, z); return { ['hand' + S]: 1 - w, ['fingers' + S]: w }; } }); }

    { const F = handFrame(B, -1), P = (a, b, c) => add(add(add(F.grip, F.d, a), F.g, b), F.n, c), c = P(.127, .060, -.088), ax = add(F.d.map(v => v * .272), F.n, .962), out = add(F.d.map(v => v * .962), F.n, -.272), R = { bone: { fingersR: 1 } };
      brass.sdf((x, y, z) => { const q = sub([x, y, z], c), h = dot(q, ax), r = Math.hypot(...sub(q, ax.map(v => v * h))); return Math.hypot(Math.max(0, Math.abs(h) - .018), r - .090) - .013; }, add(c, V(.16, .16, .16), -1), add(c, V(.16, .16, .16)), R);
      brass.ellipsoid(add(c, out, .098), [.042, .042, .042], R); k.part('stone', { color: '#7a0d18', rough: .12, metal: 0, smooth: .004, mat: 'candy', pattern: 0, cell: .007 }).ellipsoid(add(c, out, .124), [.031, .031, .031], R); }

    // ----- legs + boots -----
    const wool = k.part('trousers', { color: '#22202a', rough: .95, metal: 0, smooth: .06, mat: 'cloth', cell: .026 });
    wool.sdf(legs(B), [-.75, .58, -.55], [.75, 2.30, .55], { bone: legW });
    const boots = k.part('boots', { color: '#1D1714', rough: .5, metal: 0, smooth: .02, mat: 'leather', cell: .017 });
    boots.sdf(boot(B), [-.70, .03, -.38], [.70, .97, .62], { bone: bootW, color: (x, y, z) => { const w = .8 + .35 * fbm(x * 7, y * 5, z * 7), sn = 1 - sst(.05, .22, y); return [.013 * w + .05 * sn, .0095 * w + .06 * sn, .0075 * w + .085 * sn]; } });
    for (const y of [.235, .56]) boots.sdf((x, Y, z) => { const s = x < 0 ? -1 : 1, X = x * s - B.footL[0], Z = z - B.footL[2] + .01, r = Math.hypot(X, Z * .95), tl = y < .3 ? (Z - .02) * -.35 : Z * .10; return smax(Math.abs(r - profileBoot(y) - .020) - .014, Math.abs(Y - y - tl) - .038, .010); }, [-.75, y - .18, -.40], [.75, y + .18, .40], { bone: bootW });
    const shod = (x, y, z) => { const s = x < 0 ? -1 : 1, X = x * s - B.footL[0], Z = z - B.footL[2]; const foot = smin(ell(X, y - .13, Z - .14, .165, .155, .34), ell(X, y - .125, Z - .34, .185, .150, .20), .10), w = .37 + .05 * Math.cos(X * 9); let cap = smax(Math.abs(foot - .006) - .013 - .0022 * bump(Math.abs(X), 0, .03) - .008 * bump(Z, w + .03, .014) - .003 * noise(X * 34, y * 34, Z * 34), w - Z, .010); // toe cap
      const o = smin(ell(X, 0, Z - .14, .178, 1, .35), ell(X, 0, Z - .34, .20, 1, .21), .08), o2 = ell(X, 0, Z + .13, .165, 1, .15); const sole = smax(smin(o, o2, .05), Math.abs(y - .048) - .032, .012); let d = Math.min(smax(cap, .05 - y, .01), sole); return d; };
    iron.sdf(shod, [-.68, -.01, -.36], [.68, .34, .64], { bone: bootW, color: (x, y, z) => { const n = fbm(x * 9, y * 9, z * 9), v = clamp(.62 + n * .8, .3, 1.2), ru = clamp(n * 2 - .1) * .5; return [.030 * v + .05 * ru, .032 * v + .018 * ru, .040 * v + .006 * ru]; } });
    for (const sx of [1, -1]) for (const [y, zf] of [[.235, .195], [.56, .235]]) { const c = V(sx * B.footL[0] + sx * .10, y + (y < .3 ? -.05 : .02), B.footL[2] + zf * .93); iron.sdf((x, Y, z) => { const X = x - c[0], q = Y - c[1], Z = z - c[2] + (X * sx) * .55; return smax(rbox(X, q, Z, .058, .055, .016, .012), -rbox(X, q, Z, .034, .031, .05, .008), .006); }, add(c, V(.1, .1, .1), -1), add(c, V(.1, .1, .1)), { bone: bootW }); }
  },
};
