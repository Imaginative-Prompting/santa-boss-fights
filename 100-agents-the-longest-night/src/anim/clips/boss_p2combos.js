// @clips boss
// Phase 2 combos: the clips. The move data and the branching live in ../moves/p2combos.js.
// Feet are written in "clip space" (as if the character stood still) and bake() subtracts the root motion,
// so planted feet stay planted while he advances.

export const EIGHTH = .2;                // the phase 2 music runs at 150 bpm, the frenzy lands on its grid
const D = Math.PI / 180;

// ---------- poses (all channels, so every key is complete) ----------
const P = {
  guard: { hip: [0, -.22, 0], hipR: [6, -18, 0], spine: [8, -4, 0], chest: [10, -8, 0], head: [-14, 20, 0],
    hR: [-1.3, 2.05, .8], tip: [.05, 1, .3], edge: [0, 0, 1], slide: 0, hL: [1.35, 1.95, .5],
    fL: [.55, 0, .45, 12], fR: [-.55, 0, -.35, -30], jaw: 0, look: .6 },

  // R>L sweep
  rlBack: { slide: 0, hip: [-.14, -.36, -.2], hipR: [0, -40, 0], spine: [6, -14, 0], chest: [2, -30, 6], head: [2, 52, 0],
    hR: [-1.8, 2.7, -.65], tip: [-.5, .42, -.76], edge: [-.8, 0, .55], hL: [1.05, 2.15, 1.05],
    fL: [.5, 0, .55, 0], fR: [-.6, 0, -.45, -52], jaw: 14, look: .1 },
  rlIn: { slide: .3, hip: [0, -.44, .22], hipR: [6, -8, 0], spine: [10, -4, 0], chest: [10, -8, 2], head: [0, 12, 0],
    hR: [-1.55, 1.85, 1.05], tip: [-.9, -.13, .45], edge: [.45, 0, .9], hL: [1.4, 2.0, .5], jaw: 20, look: 0 },
  rlHit: { slide: .4, hip: [.08, -.54, .5], hipR: [8, 22, 0], spine: [10, 8, 0], chest: [12, 18, 0], head: [-4, -16, 0],
    hR: [-.72, 1.6, 1.72], tip: [.12, -.1, 1], edge: [1, 0, -.1], hL: [1.5, 1.9, -.2], jaw: 22, look: 0 },
  rlOut: { slide: .4, hip: [.13, -.5, .5], hipR: [6, 42, 0], spine: [8, 12, 0], chest: [8, 34, -4], head: [-2, -40, 0],
    hR: [.85, 1.85, 1.68], tip: [1, -.03, .12], edge: [.3, 0, -.95], hL: [1.25, 1.95, -.8], jaw: 16, look: 0 },
  rlEnd: { slide: .3, hip: [.14, -.4, .42], hipR: [3, 52, 0], spine: [5, 14, 0], chest: [3, 42, -6], head: [0, -55, 0],
    hR: [1.15, 2.35, .85], tip: [.85, .28, -.45], edge: [-.45, .1, -.88], hL: [1.05, 2.0, -.95], jaw: 8, look: .1 },

  // L>R backhand
  lrBack: { slide: .3, hip: [.14, -.38, .15], hipR: [0, 54, 0], spine: [4, 16, 0], chest: [0, 42, -7], head: [0, -62, 0],
    hR: [1.1, 2.62, .5], tip: [.5, .48, -.72], edge: [.82, 0, .57], hL: [.95, 2.05, -1.0], jaw: 10, look: .1 },
  lrIn: { slide: .5, hip: [.05, -.46, .3], hipR: [6, 15, 0], spine: [8, 6, 0], chest: [8, 12, -2], head: [-2, -18, 0],
    hR: [.95, 1.85, 1.62], tip: [.98, -.1, .2], edge: [-.45, 0, .9], hL: [1.3, 1.95, -.4], jaw: 20, look: 0 },
  lrHit: { slide: .45, hip: [-.05, -.54, .55], hipR: [8, -15, 0], spine: [10, -5, 0], chest: [12, -15, 2], head: [-4, 14, 0],
    hR: [-.82, 1.6, 1.7], tip: [-.12, -.1, 1], edge: [-1, 0, -.15], hL: [1.45, 2.0, .3], jaw: 22, look: 0 },
  lrOut: { slide: .4, hip: [-.12, -.5, .52], hipR: [5, -36, 0], spine: [8, -10, 0], chest: [8, -30, 5], head: [-2, 38, 0],
    hR: [-1.5, 1.88, 1.2], tip: [-.96, -.03, .2], edge: [-.2, 0, -.97], hL: [1.25, 2.1, .95], jaw: 14, look: 0 },
  lrEnd: { slide: .2, hip: [-.12, -.38, .42], hipR: [2, -46, 0], spine: [5, -12, 0], chest: [3, -36, 6], head: [0, 55, 0],
    hR: [-1.8, 2.45, .35], tip: [-.8, .32, -.5], edge: [.5, .1, -.86], hL: [1.1, 2.15, 1.05], jaw: 8, look: .1 },

  // overhead slam
  upBack: { slide: 0, hip: [0, .06, -.25], hipR: [-6, -14, 0], spine: [-8, -5, 0], chest: [-20, -14, 4], head: [22, 14, 0],
    hR: [-.8, 4.78, -.2], tip: [.22, .55, -1], edge: [0, .85, .5], hL: [1.5, 2.35, .9],
    fL: [.52, 0, .5, 5], fR: [-.55, 0, -.45, -36], jaw: 24, look: .2 },
  upDrop: { slide: .1, hip: [0, -.08, .3], hipR: [4, -4, 0], spine: [4, -2, 0], chest: [6, -4, 2], head: [4, 4, 0],
    hR: [-.65, 3.95, 1.15], tip: [.05, .62, 1], edge: [0, -.8, .6], hL: [1.55, 2.2, .3], jaw: 30, look: 0 },
  upHit: { slide: .2, hip: [0, -.8, .78], hipR: [16, 8, 0], spine: [16, 4, 0], chest: [30, 6, 0], head: [-26, 0, 0],
    hR: [-.35, 1.12, 2.1], tip: [0, -.33, 1], edge: [0, -1, -.3], hL: [1.5, 1.8, -.5], jaw: 34, look: 0 },
  upStuck: { slide: .2, hip: [0, -.72, .74], hipR: [14, 6, 0], spine: [15, 4, 0], chest: [26, 5, 0], head: [-20, -4, 0],
    hR: [-.36, 1.22, 2.06], tip: [0, -.33, 1], edge: [0, -1, -.3], hL: [1.45, 1.75, -.35], jaw: 12, look: .2 },

  // crook thrust, staff laid flat at the right hip (the same tell as his phase 1 hook)
  hkBack: { hip: [-.1, -.42, -.42], hipR: [4, -52, 0], spine: [8, -12, 0], chest: [8, -18, 4], head: [0, 62, 0],
    hR: [-1.05, 1.95, -.85], tip: [.12, -.04, 1], edge: [1, 0, 0], slide: -.5, hL: [1.1, 2.3, 1.25],
    fL: [.5, 0, .75, 0], fR: [-.65, 0, -.7, -60], jaw: 6, look: .2 },
  hkHit: { hip: [.1, -.62, .85], hipR: [10, 16, 0], spine: [12, 6, 0], chest: [14, 12, 0], head: [-10, -20, 0],
    hR: [-.35, 1.7, 2.45], tip: [.04, -.12, 1], edge: [1, 0, 0], slide: .45, hL: [1.4, 1.9, -.7], jaw: 24, look: 0 },
  hkPull: { hip: [-.05, -.42, .1], hipR: [2, -28, 0], spine: [6, -10, 0], chest: [4, -20, 4], head: [6, 34, 0],
    hR: [-1.15, 1.75, .35], tip: [.2, -.1, 1], edge: [1, 0, 0], slide: -.3, hL: [1.35, 2.1, .8], jaw: 18, look: .3 },

  // antlers
  goreLow: { hip: [0, -.62, -.12], hipR: [32, 0, 0], spine: [20, 0, 0], chest: [16, 0, 0], head: [-6, 0, 0],
    hR: [-1.65, 1.75, -.85], tip: [-.25, .45, -1], edge: [0, 1, 0], hL: [1.55, 1.7, -.85],
    fL: [.52, 0, .55, 8], fR: [-.52, 0, -.35, -14], jaw: 10, look: 0 },
  goreToss: { hip: [0, -.05, .55], hipR: [-6, 0, 0], spine: [-10, 0, 0], chest: [-20, 0, 0], head: [-38, 0, 0],
    hR: [-1.6, 2.6, .1], tip: [-.4, .7, -.5], edge: [0, 1, 0], hL: [1.6, 2.5, .1], jaw: 34, look: 0 },
};

// ---------- clip builder ----------
// list: [t, pose, {root:z, yaw, up, e, ...channel overrides}]
function bake(dur, list, extra = {}) {
  let rz = 0, yaw = 0, up = 0, fL = null, fR = null;
  const keys = list.map(([t, pose, o = {}]) => {
    const { root, yaw: y, up: u, ...ch } = o;
    if (root !== undefined) rz = root;
    if (y !== undefined) yaw = y;
    if (u !== undefined) up = u;
    const k = { t: +t.toFixed(4), ...pose, ...ch };
    // once he has travelled, only feet written for this very key count; a pose's own feet belong to standing still
    const still = rz === 0 && yaw === 0;
    fL = o.fL ?? (still ? pose.fL : null) ?? fL; fR = o.fR ?? (still ? pose.fR : null) ?? fR;
    // clip space -> character space
    const s = Math.sin(-yaw * D), c = Math.cos(-yaw * D);
    const put = (f) => { const x = f[0], z = f[2] - rz; return [x * c + z * s, f[1], -x * s + z * c, f[3] ?? 0, f[4] ?? 0]; };
    if (fL) k.fL = yaw ? put(fL) : [fL[0], fL[1], fL[2] - rz, fL[3] ?? 0, fL[4] ?? 0];
    if (fR) k.fR = yaw ? put(fR) : [fR[0], fR[1], fR[2] - rz, fR[3] ?? 0, fR[4] ?? 0];
    k.root = [0, up, rz, yaw];
    return k;
  });
  return { dur, loop: false, keys, ...extra };
}
const mix = (a, b, k) => {
  const o = { ...a };
  for (const n in b) o[n] = Array.isArray(b[n]) && Array.isArray(a[n]) ? b[n].map((v, i) => (a[n][i] ?? 0) + (v - (a[n][i] ?? 0)) * k) : (k < .5 ? a[n] ?? b[n] : b[n]);
  return o;
};

// One swing = [keys], centred on T. r0/r1 = root z before and after, step = which foot travels.
const RL = (T, r0, r1, o = {}) => {
  const f0 = o.fR0 ?? [-.6, 0, r0 - .45, -50], f1 = [-.48, 0, r1 + .62, -8], p = o.fL ?? [.5, 0, r0 + .55, 0];
  return [
    [T - .12, P.rlIn, { root: r0 + (r1 - r0) * .45, fL: p, fR: [(f0[0] + f1[0]) / 2, .2, (f0[2] + f1[2]) / 2, -28, 12] }],
    [T, P.rlHit, { root: r0 + (r1 - r0) * .85, fL: p, fR: f1 }],
    [T + .11, P.rlOut, { root: r1, fL: [...p.slice(0, 3), p[3] ?? 0, 18], fR: f1 }],
    [T + .26, P.rlEnd, { root: r1, fL: [...p.slice(0, 3), p[3] ?? 0, 26], fR: f1 }],
  ];
};
const LR = (T, r0, r1, o = {}) => {
  const f0 = o.fL0 ?? [.5, 0, r0 - .3, 20], f1 = [.52, 0, r1 + .68, 6], p = o.fR ?? [-.48, 0, r0 + .5, -8];
  return [
    [T - .12, P.lrIn, { root: r0 + (r1 - r0) * .45, fR: p, fL: [(f0[0] + f1[0]) / 2, .2, (f0[2] + f1[2]) / 2, 14, 12] }],
    [T, P.lrHit, { root: r0 + (r1 - r0) * .85, fR: p, fL: f1 }],
    [T + .11, P.lrOut, { root: r1, fR: [...p.slice(0, 3), p[3] ?? 0, 18], fL: f1 }],
    [T + .26, P.lrEnd, { root: r1, fR: [...p.slice(0, 3), p[3] ?? 0, 26], fL: f1 }],
  ];
};
const SLAM = (T, r0, r1, fl, fr) => {
  const f1 = [.5, 0, r1 + 1.15, 4];
  return [
    [T - .08, P.upDrop, { root: r0 + (r1 - r0) * .5, fL: [.5, .22, (fl[2] + f1[2]) / 2, 5, 8], fR: fr }],
    [T, P.upHit, { root: r1, fL: f1, fR: [...fr.slice(0, 3), fr[3] ?? 0, 24], e: 'hit' }],
    [T + .1, P.upStuck, { root: r1, fL: f1, fR: [...fr.slice(0, 3), fr[3] ?? 0, 22] }],
  ];
};
const recover = (t0, t1, r, fl, fr) => [
  [t0, mix(P.upStuck, P.guard, .4), { root: r, fL: fl, fR: fr }],
  [(t0 + t1) / 2, mix(P.upStuck, P.guard, .8), { root: r, fL: fl, fR: [fr[0], .12, (fr[2] + r - .35) / 2, -20, 8] }],
  [t1, P.guard, { root: r, fL: fl[2] > r + .6 ? [.55, 0, r + .6, 12] : fl, fR: [-.55, 0, r - .35, -30], e: 'stop' }],
];

// ---------- 1. NAUGHTY. NAUGHTY. NAUGHTY. ----------
const TR = { A: .92, B: 1.56 };
const triple = bake(2.1, [
  [0, P.guard],
  [.3, mix(P.guard, P.rlBack, .65), { fL: [.52, 0, .5, 5], fR: [-.58, .1, -.4, -42] }],
  [.56, P.rlBack, { e: 'stop' }],
  [.68, mix(P.rlBack, { hR: [-1.86, 2.8, -.78], chest: [0, -35, 7] }, 1)],
  ...RL(TR.A, 0, .75),
  [1.32, P.lrBack, { root: .75, fL: [.5, 0, .55, 0, 10], fR: [-.48, 0, 1.37, -8], e: 'stop' }],
  ...LR(TR.B, .75, 1.5, { fL0: [.5, 0, .55, 0], fR: [-.48, 0, 1.37, -8] }),
  [2.1, mix(P.lrEnd, P.rlBack, .3), { root: 1.5 }],
]);
const endFeet = { fL: [.52, 0, .68, 6], fR: [-.48, 0, -.13, -8, 26] };
const startEnd = mix(P.lrEnd, P.rlBack, .3);

const tripleSlam = (hold) => bake(2.15 + hold, [
  [0, startEnd, endFeet],
  [.3, mix(startEnd, P.upBack, .75), { fL: endFeet.fL, fR: [-.52, .12, -.3, -24] }],
  [.46, P.upBack, { fL: [.52, 0, .62, 5], e: 'stop' }],
  ...(hold ? [
    [.46 + hold * .5, mix(P.upBack, { hR: [-.86, 4.86, -.34], chest: [-24, -18, 5], head: [26, 16, 6], jaw: 40 }, 1)],
    [.46 + hold, mix(P.upBack, { hR: [-.82, 4.9, -.36], chest: [-25, -17, 4], head: [24, 16, -4], jaw: 44 }, 1)],
  ] : [[.56, mix(P.upBack, { hR: [-.82, 4.84, -.28] }, 1)]]),
  ...SLAM(.72 + hold, 0, .9, [.52, 0, .62], [-.55, 0, -.45, -36]),
  [1.2 + hold, P.upStuck, { root: .9 }],
  ...recover(1.45 + hold, 2.1 + hold, .9, [.5, 0, 2.05, 4], [-.55, 0, -.45, -36, 22]),
]);

// he goes on turning the way the backhand carried him: a full turn, crozier and sack at arm's length
const spinPose = { hip: [0, -.5, 0], hipR: [6, 0, 0], spine: [6, 0, 0], chest: [6, -10, 4], head: [-4, -34, 0],
  hR: [-2.0, 1.7, .2], tip: [-1, -.1, .1], edge: [0, 0, -1], hL: [2.0, 1.95, -.1], jaw: 30, look: 0 };
const tripleSpin = bake(1.95, [
  [0, startEnd, endFeet],
  [.34, mix(startEnd, P.rlBack, .3), { hipR: [0, 34, 0], chest: [2, 30, -4], hR: [-.4, 2.3, 1.5], tip: [.3, .25, .9], edge: [-1, 0, 0], hL: [1.0, 2.0, -.8],
    fL: [.5, 0, .5, 10], fR: [-.5, 0, -.2, -10], e: 'stop' }],
  [.5, spinPose, { yaw: -50, fL: [.42, .06, .4, -40], fR: [-.45, 0, -.2, -50] }],
  [.6, spinPose, { yaw: -165, fL: [.3, .12, .3, -160, 10], fR: [-.4, 0, -.2, -160] }],
  [.7, spinPose, { yaw: -270, fL: [.35, .12, .25, -270], fR: [-.45, .05, -.2, -265, 10] }],
  [.82, spinPose, { yaw: -350, fL: [.5, 0, .4, -345], fR: [-.5, 0, -.25, -375] }],
  [1.05, mix(spinPose, P.guard, .35), { yaw: -372, hip: [-.1, -.55, .1], fL: [.52, 0, .45, -350], fR: [-.52, 0, -.3, -385] }],
  [1.35, mix(spinPose, P.guard, .55), { yaw: -368 }],
  [1.9, P.guard, { yaw: -360, fL: [.55, 0, .45, -348], fR: [-.55, 0, -.35, -390], e: 'stop' }],
]);

// a leap that covers whatever distance the runaway has made (the runner scales root z)
const air = { hip: [0, .1, 0], hipR: [10, -10, 0], spine: [0, -6, 0], chest: [-18, -12, 4], head: [16, 12, 0],
  hR: [-.85, 4.7, -.2], tip: [.2, .6, -1], edge: [0, .85, .5], hL: [1.7, 2.6, .5], jaw: 34, look: .3 };
const tripleLeap = bake(2.5, [
  [0, startEnd, endFeet],
  [.27, { ...P.goreLow, hR: [-1.7, 1.9, -.5], tip: [-.4, .5, -.8], hL: [1.5, 1.8, -.7] }, { fL: [.5, 0, .5, 5], fR: [-.52, 0, -.3, -20], e: 'stop' }],
  [.5, mix(air, P.upBack, .3), { root: .6, up: .55, fL: [.45, .08, .4, 0, 40], fR: [-.45, .08, .1, -10, 45] }],
  [.74, air, { root: 3.2, up: 2.3, fL: [.4, .42, 3.5, 0, 35], fR: [-.5, .66, 2.8, -15, 50] }],
  [.94, mix(air, P.upDrop, .5), { root: 5.4, up: 1.2, fL: [.45, .22, 6.1, 0, 10], fR: [-.5, .3, 5.1, -15, 30] }],
  [1.03, P.upHit, { root: 6, up: 0, fL: [.5, 0, 7.05, 4], fR: [-.6, 0, 5.4, -36, 26], e: 'hit' }],
  [1.14, P.upStuck, { root: 6 }],
  [1.6, P.upStuck, { root: 6 }],
  ...recover(1.85, 2.5, 6, [.5, 0, 7.05, 4], [-.6, 0, 5.4, -36, 26]),
]);

// ---------- 2. the hook ----------
const hook = bake(2.0, [
  [0, P.guard],
  [.34, mix(P.guard, P.hkBack, .7), { fL: [.5, .08, .6, 0], fR: [-.6, 0, -.55, -50] }],
  [.56, P.hkBack, { e: 'stop' }],
  [.74, mix(P.hkBack, { hip: [-.12, -.5, -.52], hR: [-1.05, 1.92, -1.0] }, 1)],
  [.85, P.hkHit, { root: 1.1, fL: [.5, 0, .75, 0, 14], fR: [-.4, 0, 1.75, -14], e: 'hit' }],
  [.98, mix(P.hkHit, { slide: .5 }, 1), { root: 1.15 }],
  [1.18, P.hkPull, { root: 1.0, fL: [.5, 0, .75, 0], fR: [-.45, 0, 1.5, -14], e: 'stop' }],
  [1.45, mix(P.hkPull, P.guard, .4), { root: 1.0 }],
  [2.0, P.guard, { root: 1.0, fL: [.55, 0, 1.5, 12], fR: [-.55, 0, .65, -30], e: 'stop' }],
]);
// caught: he reels you in, ducks, and throws you with the antlers
const hookToss = bake(1.75, [
  [0, P.hkPull, { fL: [.5, 0, -.25, 0], fR: [-.45, 0, .5, -14] }],
  [.28, P.goreLow, { fL: [.52, 0, .4, 6], fR: [-.5, 0, -.45, -16], e: 'stop' }],
  [.4, mix(P.goreLow, { hip: [0, -.72, -.2] }, 1)],
  [.52, P.goreToss, { root: .5, fL: [.52, 0, .7, 6], fR: [-.5, 0, -.3, -16, 30], e: 'hit' }],
  [.75, mix(P.goreToss, { head: [-44, 8, 0] }, 1), { root: .5 }],
  [1.75, P.guard, { root: .5, fL: [.55, 0, .95, 12], fR: [-.55, 0, .15, -30], e: 'stop' }],
]);
// deflected: the point goes into the ice and he has to work it loose
const hookStuck = bake(2.1, [
  [0, P.hkHit, { fL: [.5, 0, -.35, 0, 14], fR: [-.4, 0, .65, -14] }],
  [.16, P.upHit, { hR: [-.4, 1.0, 1.95], tip: [.1, -.45, 1], fL: [.5, 0, -.35, 0, 20], e: 'hit' }],
  [.5, P.upStuck, { hR: [-.4, 1.05, 1.9], tip: [.1, -.45, 1] }],
  [.75, mix(P.upStuck, P.hkPull, .45), { hR: [-.4, 1.1, 1.85], tip: [.12, -.45, 1], hip: [0, -.5, .3] }],
  [.95, P.upStuck, { hR: [-.4, 1.03, 1.92], tip: [.1, -.45, 1] }],
  [1.2, mix(P.upStuck, P.hkPull, .6), { hR: [-.42, 1.12, 1.8], tip: [.12, -.45, 1], hip: [0, -.42, .1], head: [10, 10, 0] }],
  [1.42, mix(P.hkPull, P.guard, .3), { hR: [-1.1, 2.4, 1.1], tip: [.2, .5, 1], fL: [.5, 0, -.35, 0] }],
  [2.1, P.guard, { fL: [.55, 0, .45, 12], fR: [-.55, 0, -.35, -30], e: 'stop' }],
]);

// ---------- 3. antler charge ----------
const goreWind = bake(1.12, [
  [0, P.guard],
  [.2, mix(P.guard, P.goreLow, .5), { fL: [.52, 0, .5, 8], fR: [-.52, .1, .05, -14, 10] }],
  [.37, P.goreLow, { fL: [.52, 0, .5, 8], fR: [-.52, .02, .12, -14, 8] }],
  [.47, mix(P.goreLow, { head: [2, 6, 5], hip: [0, -.66, -.1] }, 1), { fL: [.52, 0, .5, 8], fR: [-.52, .02, -.75, -14, 45] }],
  [.64, mix(P.goreLow, { head: [-10, -4, 0], hip: [0, -.58, -.06] }, 1), { fL: [.52, 0, .5, 8], fR: [-.52, .2, .1, -14, 14] }],
  [.72, P.goreLow, { fL: [.52, 0, .5, 8], fR: [-.52, .02, .14, -14, 8] }],
  [.85, mix(P.goreLow, { head: [4, -6, -5], hip: [0, -.68, -.12] }, 1), { fL: [.52, 0, .5, 8], fR: [-.52, .02, -.8, -14, 48] }],
  [1.02, mix(P.goreLow, { hip: [0, -.74, -.3], head: [6, 0, 0] }, 1), { fL: [.52, 0, .5, 8], fR: [-.52, 0, -.7, -14, 38], e: 'stop' }],
  [1.12, P.goreLow, { fL: [.52, 0, .3, 8, 20], fR: [-.52, .15, -.4, -14, 30] }],
]);
// gallop: long low strides, 2.6 a second. ctx is not needed, t is the phase.
const goreRun = { loop: true, dur: 1 / 2.6, fn: (t) => {
  const a = t * 2.6 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
  const leg = (ph) => { const q = a + ph, z = Math.cos(q) * .95, y = Math.max(0, Math.sin(q)) * .62; return [y, z, Math.max(0, -Math.cos(q)) * 42 + (y > .05 ? 14 : 0)]; };
  const L = leg(0), R = leg(Math.PI * .86);
  return { ...P.goreLow, hip: [0, -.5 + .1 * Math.cos(2 * a), .05], hipR: [34 + 4 * c, 10 * s, 3 * c], spine: [20, -6 * s, 0], chest: [16 - 4 * c, -8 * s, 0], head: [-8 - 5 * c, 0, 0],
    hR: [-1.65, 1.8 + .12 * s, -.8 + .35 * s], hL: [1.6, 1.8 - .12 * s, -.8 - .35 * s],
    fL: [.4, L[0], L[1], 4, L[2]], fR: [-.4, R[0], R[1], -4, R[2]], jaw: 14 };
} };
const goreScoop = bake(1.7, [
  [0, P.goreLow, { fL: [.45, 0, .9, 4], fR: [-.45, .2, -.4, -8, 30] }],
  [.1, mix(P.goreLow, { hip: [0, -.8, .1], head: [10, 0, 0] }, 1), { root: .8, fL: [.45, 0, .9, 4], fR: [-.45, .25, .8, -8, 10] }],
  [.22, P.goreToss, { root: 1.8, fL: [.45, 0, .9, 4, 45], fR: [-.5, 0, 2.5, -10], e: 'hit' }],
  [.42, mix(P.goreToss, { head: [-46, 10, 0], hip: [0, .02, .6] }, 1), { root: 2.2, fL: [.5, 0, 1.4, 8, 20], fR: [-.5, 0, 2.5, -10] }],
  [.8, mix(P.goreToss, P.guard, .6), { root: 2.4, fL: [.52, .1, 2.2, 10], fR: [-.5, 0, 2.5, -14] }],
  [1.7, P.guard, { root: 2.4, fL: [.55, 0, 2.85, 12], fR: [-.55, 0, 2.05, -30], e: 'stop' }],
]);
// antlers in the wood: he shoves, twists, braces a boot against it, tears free
const bent = { hip: [0, -.62, -.25], hipR: [30, 0, 0], spine: [18, 0, 0], chest: [14, 0, 0], head: [-6, 0, 0],
  hR: [-1.5, 1.5, .5], tip: [-.6, .2, -.6], edge: [0, 1, 0], hL: [1.3, 2.1, 1.35], fL: [.6, 0, .35, 20], fR: [-.6, 0, -.65, -30], jaw: 30, look: 0 };
const goreStuck = bake(3.5, [
  [0, P.goreLow, { fL: [.5, 0, .6, 8], fR: [-.5, 0, -.5, -14] }],
  [.07, mix(bent, { hip: [0, -.7, .15], chest: [30, 0, 0], head: [-34, 0, 0] }, 1), { e: 'hit' }],
  [.35, bent],
  [.7, mix(bent, { hip: [.2, -.55, -.45], hipR: [24, 12, 6], chest: [8, 14, 8], head: [-4, -16, -10] }, 1)],
  [.95, bent],
  [1.3, mix(bent, { hip: [-.2, -.52, -.5], hipR: [22, -14, -6], chest: [6, -14, -8], head: [-4, 16, 10] }, 1)],
  [1.55, bent],
  [1.95, mix(bent, { hip: [0, -.42, -.7], hipR: [14, 0, 0], chest: [0, 0, 0], head: [6, 0, 0], jaw: 45 }, 1), { fL: [.45, 1.0, 1.15, 0, -30] }],
  [2.3, mix(bent, { hip: [0, -.5, -.6], chest: [4, 6, 4], head: [2, -8, -6] }, 1), { fL: [.45, 1.0, 1.15, 0, -30] }],
  [2.62, { ...P.goreToss, hip: [0, -.2, -.6] }, { root: -.8, fL: [.5, .1, .2, 8], fR: [-.6, 0, -1.3, -30, 20], e: 'hit' }],
  [2.85, mix(P.goreToss, P.guard, .5), { root: -1.2, fL: [.55, 0, -.5, 10], fR: [-.6, 0, -1.6, -30] }],
  [3.5, P.guard, { root: -1.3, fL: [.55, 0, -.85, 12], fR: [-.55, 0, -1.65, -30], e: 'stop' }],
]);

// ---------- 4. TWELVE DAYS ----------
// 12 hits on the music's grid. Offsets in eighths after ONE.
const W12 = 8 * EIGHTH;
export const TWELVE = [0, 3, 6, 12, 13, 16, 22, 25, 26, 32, 33, 40].map((n) => W12 + n * EIGHTH);
const [h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, h11, h12] = TWELVE;

// staff twirl: the crook cuts down through the front at T, the butt end follows half a turn later
const twirl = (T, r0, r1, side) => {
  const F = { fL: [.5, 0, r0 + .7, 5], fR: [-.5, 0, r0 - .3, -25] };
  const body = (y, z, hr) => ({ hip: [0, -.4, z], hipR: [6, y, 0], spine: [8, y * .3, 0], chest: [10, y * .6, 0], head: [-6, -y, 0], hL: [1.5, 2.0, .3], jaw: 22, look: .2, slide: -.2, ...hr });
  const spin = (deg) => { const q = deg * D; return { tip: [side * .28 * Math.cos(q), Math.sin(q), Math.cos(q)], edge: [0, -Math.cos(q), Math.sin(q)] }; }; // one flat plane, turned a little outward: the long end passes beside him
  return [
    [T - .15, body(-12 * side, .1, { hR: [-.75, 2.7, 1.1], ...spin(130) }), { root: r0, ...F }],
    [T - .07, body(-4 * side, .3, { hR: [-.6, 2.6, 1.5], ...spin(62) }), { root: r0 + (r1 - r0) * .3, ...F }],
    [T, body(6 * side, .5, { hR: [-.5, 2.25, 1.8], ...spin(-12) }), { root: r0 + (r1 - r0) * .6, fL: [.5, .15, r0 + 1.0, 5], fR: F.fR }],
    [T + EIGHTH * .5, body(12 * side, .5, { hR: [-.55, 2.3, 1.75], ...spin(-100) }), { root: r0 + (r1 - r0) * .85, fL: [.5, 0, r1 + .7, 5], fR: F.fR }],
    [T + EIGHTH, body(0, .5, { hR: [-.5, 2.35, 1.75], ...spin(-192), slide: .2 }), { root: r1, fL: [.5, 0, r1 + .7, 5], fR: [-.5, 0, r0 - .3, -25, 20] }],
    [T + EIGHTH + .12, body(-14 * side, .3, { hR: [-.8, 2.6, 1.3], ...spin(-262) }), { root: r1, fL: [.5, 0, r1 + .7, 5], fR: [-.5, .1, r1 - .5, -25] }],
  ];
};
const sky = { hip: [0, .06, 0], hipR: [-4, 0, 0], spine: [-6, 0, 0], chest: [-14, -6, 0], head: [-18, 4, 0], hR: [-.75, 5.0, .15], tip: [0, 1, .05],
  edge: [0, 0, 1], slide: 0, hL: [1.7, 2.7, .3], fL: [.6, 0, .4, 14], fR: [-.6, 0, -.35, -30], jaw: 48, look: .1 };
const F12 = (r) => ({ root: r, fL: [.55, 0, r + .5, 8], fR: [-.55, 0, r - .35, -30] });
const twelve = bake(h12 + 2.6, [
  [0, P.guard],
  [.2, mix(P.guard, sky, .3), { hip: [0, -.45, 0] }],
  [.46, sky, { e: 'stop' }],
  [.98, mix(sky, { chest: [-18, 4, 0], head: [-26, 0, 6], hR: [-.72, 5.06, .1] }, 1)],
  [1.28, P.rlBack, { fL: [.5, 0, .55, 0], fR: [-.6, 0, -.45, -52], e: 'stop' }],
  ...RL(h1, 0, .6),
  [h2 - .22, P.lrBack, { root: .6, fL: [.5, 0, .55, 0, 10], fR: [-.48, 0, 1.22, -8], e: 'stop' }],
  ...LR(h2, .6, 1.2, { fL0: [.5, 0, .55, 0], fR: [-.48, 0, 1.22, -8] }),
  [h3 - .22, P.rlBack, { root: 1.2, fL: [.52, 0, 1.88, 6], fR: [-.48, 0, 1.22, -20, 14], e: 'stop' }],
  ...RL(h3, 1.2, 1.8, { fR0: [-.48, 0, 1.22, -20], fL: [.52, 0, 1.88, 6] }),
  // breath one: he lets the crozier swing round, daring you
  [h3 + .4, { ...mix(P.rlEnd, P.guard, .4), hR: [.15, 2.5, 1.75], tip: [.35, 1, .25], edge: [0, 0, 1] }, F12(1.8)],
  [h3 + .62, { ...mix(P.rlEnd, P.guard, .8), hR: [-.7, 2.4, 1.5], tip: [.1, 1, .25], edge: [0, 0, 1] }, F12(1.8)],
  [h4 - .4, { ...P.guard, hR: [-1.0, 2.6, .9], tip: [-.2, .8, -.6], edge: [0, .6, .8], chest: [2, -14, 0] }, F12(1.8)],
  ...twirl(h4, 1.8, 2.5, 1),
  [h6 - .22, P.upBack, { root: 2.5, fL: [.52, 0, 3.1, 5], fR: [-.55, 0, 2.05, -36], e: 'stop' }],
  ...SLAM(h6, 2.5, 2.9, [.52, 0, 3.1], [-.55, 0, 2.05, -36]),
  [h6 + .42, P.upStuck, { root: 2.9 }],
  [h6 + .62, { ...mix(P.upStuck, P.rlBack, .4), hR: [-1.45, 2.3, 1.2], tip: [-.3, 1, .25], edge: [0, 0, 1] }, { root: 2.9 }],
  [h7 - .42, { ...mix(P.upStuck, P.rlBack, .75), hR: [-1.75, 2.6, .2], tip: [-.55, .8, -.3], edge: [-.5, 0, .8] }, { root: 2.9, fL: [.5, 0, 3.6, 4], fR: [-.58, .12, 2.3, -44] }],
  [h7 - .2, P.rlBack, { root: 2.9, fL: [.5, 0, 3.45, 0], fR: [-.6, 0, 2.45, -52], e: 'stop' }],
  ...RL(h7, 2.9, 3.4),
  // he turns on his heel: the crozier crosses the front, a quarter turn later the sack does, then all the way round
  [h8 - .22, P.lrBack, { root: 3.4, yaw: 28, fL: [.5, 0, 3.9, 20], fR: [-.5, 0, 3.2, 0], e: 'stop' }],
  [h8 - .1, P.lrIn, { yaw: 14, fL: [.5, 0, 3.9, 16], fR: [-.5, .1, 3.3, 0] }],
  [h8, P.lrHit, { yaw: -10, fL: [.5, 0, 3.9, 10], fR: [-.5, .12, 3.4, -20] }],
  [h8 + .1, { ...spinPose, hR: [-1.6, 1.7, .9], tip: [-.8, -.06, .6] }, { yaw: -50, fL: [.42, .1, 3.8, -50], fR: [-.45, 0, 3.3, -50] }],
  [h9, { ...spinPose, hL: [2.0, 1.45, .35], tip: [-1, .1, -.2] }, { yaw: -96, fL: [.3, .12, 3.7, -100], fR: [-.4, 0, 3.2, -90, 10] }],
  [h9 + .15, { ...spinPose, hR: [-1.5, 3.1, .1], tip: [-.4, 1, -.1], hL: [1.8, 1.8, -.3] }, { yaw: -200, fL: [.4, .08, 3.7, -190], fR: [-.45, .05, 3.2, -200, 10] }],
  [h9 + .32, mix({ ...spinPose, hR: [-1.4, 2.9, .3], tip: [-.2, 1, 0] }, P.guard, .3), { yaw: -310, fL: [.5, 0, 3.8, -300], fR: [-.5, 0, 3.1, -320] }],
  [h9 + .5, mix(spinPose, P.guard, .8), { yaw: -352, fL: [.52, 0, 3.85, -345], fR: [-.52, 0, 3.05, -375], hR: [-1.2, 2.5, .8], tip: [-.1, 1, .1] }],
  [h10 - .4, { ...P.guard, hR: [-1.0, 2.6, .9], tip: [-.2, .8, -.6], edge: [0, .6, .8], chest: [2, -14, 0] }, { yaw: -360, fL: [.55, 0, 3.9, -352], fR: [-.55, 0, 3.05, -390] }],
  ...twirl(h10, 3.4, 4.1, 1).map(([t, p, o]) => [t, p, { ...o, yaw: -360 }]),
  // the long held breath before TWELVE
  [h11 + .4, { ...P.goreLow, hR: [-1.7, 1.9, -.5], tip: [-.4, .5, -.8], hL: [1.5, 1.8, -.7] }, { root: 4.1, yaw: -360, fL: [.52, 0, 4.7, 4], fR: [-.52, 0, 3.8, -20], e: 'stop' }],
  [h12 - .8, { ...P.goreLow, hip: [0, -.78, -.1], hR: [-1.75, 1.85, -.6], tip: [-.4, .5, -.8], hL: [1.5, 1.7, -.8] }, { root: 4.1, yaw: -360 }],
  [h12 - .5, mix(air, P.upBack, .3), { root: 4.4, up: .7, fL: [.45, .08, 4.7, 0, 40], fR: [-.45, .08, 4.2, -10, 45] }],
  [h12 - .24, air, { root: 5.3, up: 2.7, fL: [.4, .42, 5.6, 0, 35], fR: [-.5, .66, 4.9, -15, 50] }],
  [h12 - .08, mix(air, P.upDrop, .6), { root: 6.0, up: 1.3, fL: [.45, .22, 6.6, 0, 10], fR: [-.5, .3, 5.7, -15, 30] }],
  [h12, P.upHit, { root: 6.2, up: 0, fL: [.5, 0, 7.25, 4], fR: [-.6, 0, 5.6, -36, 26], e: 'hit' }],
  [h12 + .11, P.upStuck, { root: 6.2 }],
  [h12 + 1.1, mix(P.upStuck, { chest: [30, 5, 0], head: [6, 0, 0], jaw: 30 }, 1), { root: 6.2 }],
  ...recover(h12 + 1.7, h12 + 2.6, 6.2, [.5, 0, 7.25, 4], [-.6, 0, 5.6, -36, 26]),
]);

// ---------- 5. answers to somebody who hugs him ----------
const lash = bake(1.35, [
  [0, P.guard],
  [.3, { ...P.guard, hip: [.1, -.1, -.35], hipR: [-8, 26, 0], spine: [-8, 10, 0], chest: [-14, 24, -6], head: [-30, 34, 12], hR: [-1.7, 2.2, .1], tip: [-.3, 1, -.3], hL: [1.5, 2.1, -.4], jaw: 26, look: 0 },
    { fL: [.55, 0, .45, 14], fR: [-.55, 0, -.4, -30], e: 'stop' }],
  [.48, { ...P.guard, hip: [.12, -.14, -.42], hipR: [-10, 30, 0], spine: [-9, 11, 0], chest: [-16, 27, -8], head: [-36, 38, 14], hR: [-1.72, 2.2, .1], tip: [-.3, 1, -.3], hL: [1.5, 2.1, -.45], jaw: 34, look: 0 }],
  [.6, { ...P.guard, hip: [.05, -.62, .5], hipR: [22, 14, 0], spine: [20, 6, 0], chest: [26, 10, 0], head: [22, 20, 0], hR: [-1.75, 2.0, .2], tip: [-.4, .9, -.4], hL: [1.6, 1.9, .1], jaw: 40, look: 0 }],
  [.72, { ...P.guard, hip: [-.08, -.64, .52], hipR: [22, -18, 0], spine: [20, -8, 0], chest: [26, -16, 0], head: [20, -34, -8], hR: [-1.8, 2.0, .2], tip: [-.4, .9, -.4], hL: [1.6, 1.9, .3], jaw: 40, look: 0 }],
  [.86, { ...P.guard, hip: [-.12, -.5, .4], hipR: [16, -26, 0], spine: [14, -10, 0], chest: [18, -24, 0], head: [8, -40, -10], hR: [-1.8, 2.05, .1], tip: [-.3, 1, -.3], hL: [1.6, 2.0, .5], jaw: 20, look: 0 }],
  [1.35, P.guard, { e: 'stop' }],
]);
export default {
  p2_triple: triple,
  p2_triple_slam: tripleSlam(0),
  p2_triple_hold: tripleSlam(.48),
  p2_triple_spin: tripleSpin,
  p2_triple_leap: tripleLeap,
  p2_hook: hook,
  p2_hook_toss: hookToss,
  p2_hook_stuck: hookStuck,
  p2_gore: goreWind,
  p2_gore_run: goreRun,
  p2_gore_scoop: goreScoop,
  p2_gore_stuck: goreStuck,
  p2_twelve: twelve,
  p2_lash: lash,
};
