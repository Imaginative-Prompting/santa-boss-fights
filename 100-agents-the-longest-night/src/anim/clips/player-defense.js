// @clips player
// Guard, block, deflect, roll, backstep, drink. Format: see the animation notes.
// The sword hand is the right one (-X); the left palm braces the blade in the guard.

const D = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------------------------------------------------------------- small curve + rotation helpers
// smooth curve through [t, value] keys (monotone cubic: never overshoots, so nothing dips under the snow)
function curve(keys) {
  const n = keys.length, T = keys.map(k => k[0]), V = keys.map(k => k[1]), M = new Array(n).fill(0), S = [];
  for (let i = 0; i < n - 1; i++) S.push((V[i + 1] - V[i]) / (T[i + 1] - T[i]));
  for (let i = 1; i < n - 1; i++) if (S[i - 1] * S[i] > 0) { const a = T[i] - T[i - 1], b = T[i + 1] - T[i], w1 = 2 * b + a, w2 = b + 2 * a; M[i] = (w1 + w2) / (w1 / S[i - 1] + w2 / S[i]); }
  M[0] = S[0]; M[n - 1] = S[n - 2];
  return t => {
    if (t <= T[0]) return V[0]; if (t >= T[n - 1]) return V[n - 1];
    let i = 0; while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * V[i] + (u3 - 2 * u2 + u) * h * M[i] + (3 * u2 - 2 * u3) * V[i + 1] + (u3 - u2) * h * M[i + 1];
  };
}
const curve3 = keys => { const c = [1, 2, 3].map(i => curve(keys.map(k => [k[0], k[i]]))); return t => [c[0](t), c[1](t), c[2](t)]; };
const qAxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qRot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// ---------------------------------------------------------------- THE ROLL
// One forward roll over the LEFT shoulder (the lantern hip never touches the ground), sword arm out to the right.
// The body turns once about a tilted axis; that tilt is what makes it a shoulder roll and not a somersault.
const ROLL = .64, RT = .64 / .62, TILT = 30 * D;   // curves below are written on a .62 s ruler
const AX = [Math.cos(TILT), 0, -Math.sin(TILT)];
const rTurn = curve([[0, 12], [.045, 34], [.09, 74], [.14, 124], [.19, 176], [.24, 230], [.29, 286], [.335, 334], [.38, 369], [.44, 389], [.52, 378], [.62, 363]]);
const rBend = curve([[0, 10], [.05, 26], [.10, 48], [.16, 64], [.25, 72], [.33, 62], [.40, 40], [.47, 20], [.55, 11], [.62, 8]]);
const rHead = curve([[0, -4], [.05, 12], [.10, 38], [.16, 50], [.28, 46], [.35, 20], [.42, -14], [.50, -20], [.62, -6]]);
const rHipY = curve([[0, -.075], [.045, -.16], [.09, -.12], [.14, -.17], [.19, -.335], [.24, -.54], [.285, -.685], [.33, -.64], [.38, -.49], [.45, -.30], [.53, -.145], [.62, -.075]]);
const rHipZ = curve([[0, .02], [.09, .12], [.19, .14], [.29, .0], [.36, -.09], [.45, -.05], [.62, 0]]);
// feet. A planted foot stands still in the WORLD: the controller carries him DIST metres in ROLL seconds, fast first, so in his
// own space the foot runs back by the same amount. He pushes off, folds up, and runs the roll out: right, left, right.
// The fold is written in PELVIS space and starts and ends exactly where the planted foot is at that moment. (Times on the ruler.)
const DIST = 4.5, gone = t => { t *= RT; return DIST / ROLL * (1.58 * t - .58 * t * t / ROLL); };
const LIFT_L = .05, LAND_L = .405, LIFT_R = .035, LAND_R = .32;
const back = (z, t0, t) => z - (gone(t) - gone(t0));
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
// [x, height, z, heel up]
const gndL = t => t <= LIFT_L ? [.14, 0, back(.20, 0, t), 52 * smooth(t / LIFT_L)]
  : t <= .54 ? [.15, 0, back(.36, LAND_L, Math.max(t, LAND_L)), -12 * smooth(1 - (t - LAND_L) / .03) + 44 * smooth((t - .47) / .07)]
  : [.14, .09 * Math.sin(Math.PI * clamp((t - .54) / .09, 0, 1)), back(.36, LAND_L, .54) + (.24 - back(.36, LAND_L, .54)) * smooth((t - .54) / .08), 44 * smooth(1 - (t - .54) / .05)];
const gndR = t => t <= LIFT_R ? [-.17, 0, back(-.16, 0, t), 14 + 44 * smooth(t / LIFT_R)]
  : t <= .43 ? [-.15, 0, back(.22, LAND_R, Math.max(t, LAND_R)), 52 * smooth((t - .37) / .06)]
  : t <= .53 ? [-.16, .13 * Math.sin(Math.PI * (t - .43) / .10), back(.22, LAND_R, .43) + (.18 - back(.22, LAND_R, .43)) * smooth((t - .43) / .10), 52 * (1 - smooth((t - .43) / .09))]
  : [-.17, 0, back(.18, .53, t), 12 * smooth((t - .58) / .04)];

// hands: written in chest-carried numbers
const handL = curve3([[0, .20, 1.08, .28], [.05, .23, 1.27, .45], [.10, .21, 1.42, .47], [.17, .21, 1.27, .44], [.26, .21, 1.06, .37], [.34, .27, 1.05, .34], [.42, .40, 1.09, .23], [.50, .26, 1.05, .24], [.57, .04, 1.01, .24], [.62, -.07, 1.01, .225]]);
const handR = curve3([[0, -.20, 1.08, .28], [.05, -.42, 1.18, .30], [.12, -.52, 1.30, .22], [.22, -.52, 1.24, .20], [.32, -.50, 1.12, .20], [.41, -.50, 1.02, .02], [.49, -.38, 1.01, .16], [.56, -.16, 1.07, .32], [.62, -.07, 1.10, .34]]);
// the blade lies along the turning axis (so it neither cuts the ground nor the knight) and comes round into the guard at the end
const bladeOut = curve([[0, 0], [.07, 1], [.36, 1], [.50, 0], [.62, 0]]);
const bladeEnd = curve3([[0, -.10, .34, .94], [.36, -.72, -.06, -.60], [.43, -.86, .06, .16], [.50, -.40, .34, .84], [.56, -.06, .50, .86], [.62, .05, .54, .84]]);

// pelvis at time t (on the .62 s ruler)
const rYaw = curve([[0, -8], [.08, 0], [.42, 0], [.62, -18]]);
const pelvis = t => ({ q: qMul(qAxis(0, 1, 0, rYaw(t) * D), qAxis(AX[0], AX[1], AX[2], rTurn(t) * D)), p: [0, .95 + rHipY(t), rHipZ(t)] });
// sole numbers <-> ankle point, the way the solver reads them (turning about the ball of the foot, or the heel when toes are up)
const ankleOf = (x, y, z, pitch) => {
  const py = pitch >= 0 ? .03 : 0, pz = pitch >= 0 ? .13 : -.042, c = Math.cos(pitch * D), s = Math.sin(pitch * D), oy = .09 - py, oz = -pz;
  return [x, y + py + oy * c - oz * s, z + pz + oy * s + oz * c];
};
const soleOf = (a, pitch) => { const o = ankleOf(0, 0, 0, pitch); return [a[0], a[1] - o[1], a[2] - o[2]]; };
function fold(gnd, t0, t1, mids) {
  const end = t => {
    const g = gnd(t), P = pelvis(t), a = ankleOf(g[0], g[1], g[2], g[3]), v = [a[0] - P.p[0], a[1] - P.p[1], a[2] - P.p[2]];
    return [...qRot([-P.q[0], -P.q[1], -P.q[2], P.q[3]], v), g[3] - ((rTurn(t) + 180) % 360 - 180)];
  };
  const K = [[t0, ...end(t0)], ...mids, [t1, ...end(t1)]];
  return { at: curve3(K), pitch: curve(K.map(k => [k[0], k[4]])) };
}
const foldL = fold(gndL, LIFT_L, LAND_L, [[.12, .15, -.52, -.12, 44], [.19, .15, -.31, .20, 38], [.27, .15, -.27, .29, 28], [.34, .15, -.36, .30, 6]]);
const foldR = fold(gndR, LIFT_R, LAND_R, [[.11, -.14, -.64, -.12, 48], [.18, -.14, -.36, .16, 42], [.25, -.14, -.25, .27, 28], [.29, -.14, -.28, .28, 12]]);

function roll(t) {
  t = clamp(t, 0, ROLL) / RT;
  const { q } = pelvis(t), bend = rBend(t), out = { hip: [0, rHipY(t), rHipZ(t)], hipQ: q };
  const leg = (S, gnd, f, t0, t1) => {
    if (t <= t0 || t >= t1) { const g = gnd(t); out['f' + S] = [g[0], g[1], g[2], S === 'L' ? 6 : t > .43 ? -30 * smooth((t - .43) / .1) : -6, g[3]]; return; }
    const a = f.at(t), h = f.pitch(t), s = soleOf([a[0], a[1] + .95, a[2]], h);
    out[`f${S}h`] = [s[0], s[1], s[2], 0, h]; out['toe' + S] = 0;
  };
  leg('L', gndL, foldL, LIFT_L, LAND_L); leg('R', gndR, foldR, LIFT_R, LAND_R);
  // blade: along the turning axis to the right, leaning a little with the body so the point draws a circle, never into the snow
  const lean = qRot(q, [0, .5, -.35]), side = norm3([-AX[0] + lean[0] * .5, -AX[1] + Math.max(lean[1] * .5, -.02), -AX[2] + lean[2] * .5]);
  out.tip = norm3(lerp3(bladeEnd(t), side, bladeOut(t)));
  out.spine = [bend * .5, 0, 0]; out.chest = [bend * .5, 0, 0]; out.head = [rHead(t), 0, 0]; out.look = t > .40 ? .5 : 0;
  out.hRc = handR(t); out.hLc = handL(t); out.fistR = 1; out.fistL = t > .06 && t < .16 ? .1 : .5;
  return out;
}

// ---------------------------------------------------------------- shared poses
// braced guard: grip at the right, blade nearly level across the face, left palm on the flat of the blade
const GUARD = {
  hip: [.02, -.11, -.03], hipR: [6, -14, 0], spine: [4, 2, 0], chest: [3, 8, 0], head: [2, 4, 0], look: .8,
  hR: [-.34, 1.22, .35], tip: [.84, .46, .26], two: .52, fistL: .15, eR: [-1, -.25, -.3], eL: [1, -.3, -.1], clR: [.01, .02], clL: [.02, .03],
  fL: [.14, 0, .25, 12, 0], fR: [-.16, 0, -.27, -38, 10],
};
// the neutral he fights from (locked on): both hands on the grip, point towards him
const STAND = {
  hip: [0, -.075, 0], hipR: [3, -18, 0], spine: [4, 5, 0], chest: [4, 7, 0], head: [-6, 5, 0], look: .7,
  hRc: [-.07, 1.10, .34], tipc: [.05, .60, .80], two: -.15, fistL: 1, fL: [.14, 0, .20, 8, 0], fR: [-.17, 0, -.20, -38, 8],
};
// keys were timed on another ruler: stretch them
const fit = (keys, k) => keys.map(o => ({ ...o, t: Math.round(o.t * k * 1000) / 1000 }));
const fitE = (ev, k) => ev.map(e => [Math.round(e[0] * k * 1000) / 1000, ...e.slice(1)]);

const HEAL = 1.35;   // drink lands at .70

export default {
  // -------- holding the guard: alive, breathing behind the blade
  guard: {
    dur: 2.4, loop: true,
    keys: [
      { t: 0, ...GUARD },
      { t: .7, hip: [.012, -.122, -.028], hR: [-.337, 1.206, .352], chest: [4.5, 8, .5] },
      { t: 1.3, hip: [0, -.116, -.036], hR: [-.334, 1.213, .346], tip: [.85, .44, .27], chest: [3.5, 7, .8] },
      { t: 1.9, hip: [.01, -.108, -.032], hR: [-.338, 1.224, .348], chest: [2.6, 8, .3] },
      { t: 2.4, ...GUARD },
    ],
  },
  // -------- a blow caught on the held guard: the blade is driven back to the hood, knees give, boots plough back
  guardHit: {
    dur: .30, loop: false,
    keys: [
      { t: 0, ...GUARD, e: 'lin' },
      { t: .035, hip: [.03, -.21, -.10], hipR: [0, -10, 0], spine: [-3, 3, 0], chest: [-5, 10, 2], head: [20, 2, -4], look: .3, hR: [-.31, 1.24, .10], tip: [.93, .26, .20], clR: [.07, -.03], clL: [.08, -.03], fL: [.14, 0, .24, 12, -14], fR: [-.18, 0, -.36, -42, 22], e: 'hit' },
      { t: .07, hip: [.02, -.19, -.08], hR: [-.33, 1.21, .16], tip: [.88, .34, .24], chest: [-2, 9, 0], head: [14, 3, -2] },
      { t: .11, hip: [.03, -.215, -.10], hR: [-.31, 1.23, .12], tip: [.92, .28, .20], chest: [-4, 10, 1], head: [17, 2, -3] },
      { t: .19, hip: [.02, -.17, -.06], hipR: [3, -13, 0], chest: [0, 8, 0], head: [8, 4, 0], look: .8, hR: [-.33, 1.21, .28], tip: [.86, .42, .25], clR: [.02, .01], clL: [.03, .01], fL: [.14, 0, .25, 12, -4] },
      { t: .30, ...GUARD, e: 'stop' },
    ],
    events: [[.035, 'blockImpact']],
  },
  // -------- deflect: t=0 IS the contact (the hitstop freezes it), then the blade throws the blow aside
  deflectR: {      // to his right: one arm throws the blow aside, the open left hand flies out the other way
    dur: .32, loop: false,
    keys: [
      { t: 0, hip: [.01, -.15, .06], hipR: [9, 14, 0], spine: [4, 6, 0], chest: [5, 14, 0], head: [-3, -16, 0], look: .8, hR: [-.03, 1.27, .50], tip: [.30, .88, .36], two: .36, fistL: .2, eR: [-.8, -.4, .1], eL: [1, -.2, 0], clR: [.04, .06], fL: [.14, 0, .28, 12, 0], fR: [-.16, 0, -.28, -38, 26], e: 'lin' },
      { t: .05, hip: [-.03, -.12, .02], hipR: [3, -14, 0], spine: [0, -8, 0], chest: [-3, -20, 2], head: [-4, 20, 0], hR: [-.42, 1.28, .35], tip: [-.44, .85, .30], hL: [.30, 1.42, .40], fistL: 0, eR: [-.7, -.7, -.2], eL: [.9, -.5, -.1], clR: [.03, .02] },
      { t: .11, hip: [-.04, -.12, 0], hipR: [1, -20, 0], chest: [-5, -30, 3], head: [-4, 30, 0], hR: [-.54, 1.19, .20], tip: [-.82, .54, .18], hL: [.52, 1.23, .12], eL: [.6, -.7, -.4], e: 'stop' },
      { t: .16, hR: [-.52, 1.17, .22], tip: [-.72, .62, .24], hL: [.54, 1.12, .02], chest: [-4, -24, 2] },
      { t: .23, hip: [-.01, -.11, -.02], hipR: [4, -17, 0], chest: [0, -6, 1], head: [0, 12, 0], hR: [-.44, 1.16, .30], tip: [-.10, .88, .42], hL: [.38, 1.20, .30], fistL: .1, fR: [-.16, 0, -.27, -38, 12] },
      { t: .32, ...GUARD, two: .48, e: 'stop' },
    ],
    events: [[0, 'deflect', { at: 'blade' }], [.05, 'ring']],
  },
  deflectL: {      // to his left: both hands on the blade, he shoves it past
    dur: .32, loop: false,
    keys: [
      { t: 0, hip: [-.01, -.15, .06], hipR: [9, -16, 0], spine: [4, -6, 0], chest: [5, -12, 0], head: [-3, 18, 0], look: .8, hR: [-.24, 1.22, .44], tip: [-.06, .92, .38], two: .38, fistL: .15, eR: [-1, -.4, -.1], eL: [1, -.2, .1], clL: [.03, .06], fL: [.14, 0, .28, 10, 0], fR: [-.16, 0, -.28, -38, 26], e: 'lin' },
      { t: .05, hip: [.04, -.15, .04], hipR: [6, 10, 0], spine: [2, 8, 0], chest: [1, 20, -2], head: [-2, -20, 0], hR: [-.06, 1.24, .46], tip: [.66, .66, .36], two: .36, eR: [-.8, -.3, .4], eL: [.8, -.6, -.3], clR: [.04, .08] },
      { t: .11, hip: [.05, -.16, .03], hipR: [4, 16, 0], chest: [-1, 28, -4], head: [-4, -30, 0], hR: [.03, 1.20, .40], tip: [.90, .36, .26], two: .32, e: 'stop' },
      { t: .16, hR: [0, 1.21, .40], tip: [.90, .39, .26], chest: [0, 24, -3] },
      { t: .23, hip: [.02, -.12, -.01], hipR: [5, 0, 0], chest: [2, 14, -1], head: [0, -8, 0], hR: [-.18, 1.23, .40], tip: [.88, .43, .25], two: .44, eR: [-.9, -.3, .1], fR: [-.16, 0, -.27, -38, 12] },
      { t: .32, ...GUARD, two: .48, e: 'stop' },
    ],
    events: [[0, 'deflect', { at: 'blade' }], [.05, 'ring']],
  },
  // -------- the roll and the hop back
  roll: { dur: ROLL, loop: false, fn: roll, sample: roll, events: [[.05, 'launch'], [.15, 'touch'], [.27, 'back'], [.335, 'foot', { foot: 'R', hard: 1 }], [.428, 'foot', { foot: 'L', hard: .7 }], [.46, 'cancel'], [.547, 'foot', { foot: 'R', hard: .4 }]] },
  backstep: {
    dur: .42, loop: false,
    keys: fit([
      { t: 0, ...STAND, e: 'lin' },
      { t: .045, hip: [.01, -.22, .05], hipR: [17, -14, 0], spine: [8, 2, 0], head: [-14, 6, 0], hR: [-.12, 1.00, .34], tip: [.10, .60, .80], fL: [.14, 0, .25, 12, 16], fR: [-.15, 0, -.24, -38, 18], drag: true },
      { t: .11, hip: [0, -.02, -.06], hipR: [-6, -18, 0], spine: [-2, 0, 0], chest: [-3, 4, 0], head: [6, 8, 0], hR: [-.21, 1.13, .38], tip: [.50, .72, .48], hL: [.28, 1.10, .26], fistL: .3, fL: [.14, .16, .40, 12, -22], fR: [-.15, .02, -.16, -36, 42] },
      { t: .18, hip: [0, .03, -.05], hipR: [-9, -20, 0], chest: [-4, 4, 0], hR: [-.22, 1.19, .37], tip: [.72, .60, .34], hL: [.49, 1.18, .02], fistL: .1, fL: [.14, .28, .38, 12, -18], fR: [-.16, .13, -.24, -36, 30] },
      { t: .265, hip: [-.01, -.12, -.10], hipR: [2, -20, 0], spine: [4, 0, 0], chest: [2, 4, 0], hR: [-.25, 1.12, .34], tip: [.60, .62, .46], hL: [.50, 1.06, -.04], fL: [.14, .12, .30, 12, -14], fR: [-.17, 0, -.32, -40, 24] },
      { t: .335, hip: [.02, -.25, -.05], hipR: [16, -17, 0], spine: [9, 0, 0], chest: [4, 5, 0], head: [-16, 8, 0], hR: [-.30, .99, .30], tip: [.34, .50, .76], hL: [.42, .92, .14], fL: [.14, 0, .27, 12, 0], fR: [-.17, 0, -.30, -40, 14], drag: true },
      { t: .46, ...STAND, e: 'stop' },
    ], .42 / .46),
    events: fitE([[.05, 'launch'], [.265, 'foot', { foot: 'R' }], [.335, 'foot', { foot: 'L' }], [.32, 'cancel']], .42 / .46),
  },
  // -------- cocoa. Upper body only, so he can keep walking. Hands are carried by the chest.
  heal: {
    dur: HEAL, loop: false,
    keys: fit([
      { t: 0, ...STAND, two: null, fistL: .5, hRc: [-.20, 1.04, .30], tipc: [.0, .40, .90], hLc: [.18, 1.06, .28], tipLc: [0, 1, .2] },
      // seen from behind it has to read at once: the blade goes out and down to his right, the left elbow out under the cape, the hood sinks
      { t: .10, chest: [9, 14, 0], spine: [6, 5, 0], head: [20, 10, 0], look: .2, hRc: [-.44, 1.01, .10], tipc: [-.74, -.50, .44], hLc: [.19, 1.02, .18], tipLc: [0, 1, .15], fistL: .15, eL: [1, .05, -.55], clL: [.05, .05], clR: [.02, 0] },
      { t: .16, chest: [8, 12, 0], head: [18, 9, 0], hLc: [.15, 1.01, .20], eL: [1, -.1, -.55] },
      { t: .22, fistL: 1, hLc: [.14, 1.00, .195] },
      { t: .42, chest: [-1, 6, 0], spine: [1, 2, 0], head: [2, 2, 0], hRc: [-.43, .98, .06], tipc: [-.66, -.60, .45], clL: [.03, .03], hLc: [.10, 1.40, .32], tipLc: [-.1, .92, -.25], eL: [1, -.6, .1] },
      { t: .55, chest: [-5, 2, 0], spine: [-2, 0, 0], head: [-12, 0, 0], look: 0, hLc: [.035, 1.60, .235], tipLc: [-.06, .05, -1], eL: [1, -.35, .25], clL: [.05, .04] },
      { t: .65, chest: [-8, 1, 0], head: [-25, 0, 0], hLc: [.03, 1.635, .225], tipLc: [-.05, -.32, -.94] },
      { t: .72, head: [-23, 0, 0], hLc: [.03, 1.625, .228] },
      { t: .79, chest: [-9, 1, 0], head: [-28, 0, 0], hLc: [.03, 1.645, .222], tipLc: [-.05, -.40, -.91] },
      { t: .86, head: [-26, 0, 0], hLc: [.03, 1.635, .226] },
      { t: .94, chest: [-9, 1, 0], head: [-29, 0, 0], hLc: [.03, 1.648, .22] },
      { t: 1.07, chest: [3, 0, 0], spine: [4, 0, 0], head: [7, -4, 0], look: .4, hLc: [.12, 1.36, .33], tipLc: [0, .98, .1], clL: [0, 0], eL: [1, -.6, .1] },
      { t: 1.25, chest: [5, 8, 0], head: [9, 6, 0], hLc: [.14, 1.00, .195], tipLc: [0, 1, .15], eL: [1, -.5, -.6], hRc: [-.38, 1.00, .12], tipc: [-.40, -.36, .84] },
      { t: 1.32, fistL: .3 },
      { t: 1.45, chest: [4, 7, 0], spine: [4, 5, 0], head: [-6, 5, 0], look: .7, hRc: [-.12, 1.08, .32], tipc: [.03, .55, .84], hLc: [.10, 1.00, .28], e: 'stop' },
    ], HEAL / 1.45),
    events: fitE([[.20, 'flaskOut'], [.55, 'sip'], [.75, 'drink'], [1.08, 'sigh'], [1.28, 'flaskIn']], HEAL / 1.45),
  },
  // -------- the flask is empty: he turns it over, one drop, the head sinks
  healEmpty: {
    dur: .80, loop: false,
    keys: [
      { t: 0, ...STAND, two: null, fistL: .5, hRc: [-.20, 1.04, .30], tipc: [.0, .40, .90], hLc: [.18, 1.06, .28], tipLc: [0, 1, .2] },
      { t: .11, chest: [8, 13, 0], head: [18, 9, 0], look: .1, hRc: [-.43, 1.00, .10], tipc: [-.70, -.52, .46], hLc: [.14, 1.00, .195], fistL: 1, eL: [1, -.1, -.55] },
      { t: .25, chest: [2, 6, 0], head: [6, 10, 0], hLc: [.13, 1.42, .38], tipLc: [-.2, -.95, .1], eL: [1, -.3, .1] },
      { t: .31, hLc: [.13, 1.37, .38] },
      { t: .37, hLc: [.13, 1.43, .38], tipLc: [-.1, -.99, .1] },
      { t: .43, hLc: [.13, 1.37, .38] },
      { t: .52, hLc: [.13, 1.40, .37], head: [12, 9, 0] },
      { t: .64, chest: [10, 6, 0], spine: [7, 0, 0], head: [24, 4, 0], hLc: [.15, 1.16, .30], tipLc: [0, .4, .8], clL: [-.03, 0], clR: [-.03, 0] },
      { t: .80, chest: [3, 6, 0], spine: [4, 2, 0], head: [2, 6, 0], look: .6, hLc: [.20, 1.02, .20], tipLc: [0, 1, .15], hRc: [-.14, 1.07, .32], tipc: [.03, .50, .86], clL: [0, 0], clR: [0, 0], fistL: .5, e: 'stop' },
    ],
    events: [[.10, 'flaskOut'], [.40, 'emptyDrop'], [.72, 'flaskIn']],
  },
};
