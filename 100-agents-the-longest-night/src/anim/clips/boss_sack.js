// @clips boss
// Clips for the attacks with the sack (phase 1). Times match src/boss/moves/sack.js.
// The sack hangs from the left fist; bag(x,y,z) is the direction in which it lies as seen from the fist.
const bag = (x, y, z) => [-x, -y, -z];

const BAG_LEN = 1.1; // fist to the centre of the bag

// Keys for a bag that is stuck in the snow at C: the fist may move, the bag may not.
function stuck(C, toward) {
  const d = [toward[0] - C[0], toward[1] - C[1], toward[2] - C[2]];
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const u = [d[0] / l, d[1] / l, d[2] / l];
  return { hL: [C[0] + u[0] * BAG_LEN, C[1] + u[1] * BAG_LEN, C[2] + u[2] * BAG_LEN], tipL: u };
}

// The stance every sack move starts from and comes back to: bag at his left side, staff as a third leg.
const guard = {
  hip: [0, -0.08, 0], hipR: [2, -4, 0], spine: [5, 2, 0], chest: [8, 3, 0], head: [-8, 2, 0],
  hR: [-1.12, 2.08, 0.55], tip: [0, 1, 0], slide: -0.6, hL: [1.0, 1.8, -0.3], tipL: bag(0.08, -1, -0.16),
  fL: [0.45, 0, 0.18, 12, 0], fR: [-0.47, 0, -0.16, -16, 0], fistL: 1, look: 0.6, jaw: 0, clL: [0, 0], clR: [0, 0],
};

// Heavy strides from a to b: one foot in front, one behind, the hips fall into every step.
function run(a, b, steps = 5) {
  const out = [], d = (b - a) / steps;
  for (let i = 0; i < steps; i++) {
    const t = a + d * i, right = i % 2 === 0;
    const swing = right ? 'fR' : 'fL', stand = right ? 'fL' : 'fR', x = right ? -0.44 : 0.46;
    out.push({ t: +(t + d * 0.5).toFixed(3), hip: [0.02, -0.38, 0.1], hipR: [22, right ? 16 : 28, right ? -3 : 3], [swing]: [x, 0.36, 0.1, right ? -4 : 8, 22], [stand]: [-x, 0, -0.1, right ? 8 : -4, 4], hR: [-1.15, 1.76, right ? 0.3 : 0.5] });
    if (i < steps - 1) out.push({ t: +(t + d).toFixed(3), hip: [0.02, -0.52, 0.12], [swing]: [x, 0, 0.78, right ? -4 : 8, -8], [stand]: [-x, 0.12, -0.85, right ? 8 : -4, 52], hR: [-1.15, 1.72, right ? 0.15 : 0.7] });
  }
  return out;
}

const SLAM = [0.28, 0.72, 3.25];     // where the bag lands, seen from where he ends up

// The rest of a clip from `from` on, as a clip of its own: the first pose is held for `hold` seconds.
function tail(clip, from, hold, skipTo = from) {
  const start = { t: 0 };
  for (const k of clip.keys) if (k.t <= from + 1e-6) for (const n in k) if (n !== 't' && n !== 'e') start[n] = k[n];
  start.e = 'stop';
  const shift = hold - skipTo, z0 = start.root ? start.root[2] : 0, moved = (k) => (k.root ? { root: [k.root[0], k.root[1], k.root[2] - z0, k.root[3]] } : null);
  // what is skipped still counts: channels that only changed in between keep their last value
  const gap = {}; for (const k of clip.keys) if (k.t > from + 1e-6 && k.t < skipTo - 1e-6) for (const n in k) if (n !== 't' && n !== 'e') gap[n] = k[n];
  const rest = clip.keys.filter((k) => k.t > from + 1e-6 && k.t >= skipTo - 1e-6).map((k, i) => (i ? k : { ...gap, ...k })).map((k) => ({ ...k, ...moved(k), t: +(k.t + shift).toFixed(3) }));
  return { dur: +(clip.dur + shift).toFixed(3), keys: [{ ...start, ...moved(start) }, ...rest], events: (clip.events || []).filter((e) => e[0] > skipTo).map((e) => [e[0] + shift, ...e.slice(1)]) };
}

const clips = {
  // ------------------------------------------------------------------ overhead slam
  sk_slam: {
    dur: 3.35,
    keys: [
      { t: 0, ...guard, root: [0, 0, 0, 0] },
      // left foot goes back, the whole body winds up around it, the bag trails behind
      { t: 0.16, hip: [0.06, -0.26, -0.1], hipR: [5, 24, 2], chest: [12, 6, 3], hL: [1.5, 1.5, -0.5], tipL: bag(0.2, -0.8, -0.5), fL: [0.56, 0.2, -0.1, 28, 14] },
      { t: 0.38, hip: [0.16, -0.44, -0.3], hipR: [8, 36, 3], spine: [10, 12, 0], chest: [15, 20, 7], head: [-20, -48, 0], hR: [-0.62, 2.15, 1.3], tip: [-0.12, 1, 0.3], hL: [1.55, 1.32, -1.2], tipL: bag(0.3, -0.42, -0.86), fL: [0.6, 0, -0.62, 42, 0], fR: [-0.5, 0, 0.12, -4, 0], e: 'stop' },
      // the heave: legs first, then the back, the bag last
      { t: 0.62, hip: [0.06, -0.16, -0.24], hipR: [-2, 20, -6], spine: [-4, 6, -4], chest: [-8, 8, -8], head: [-2, -26, 4], hR: [-1.1, 2.2, 1.0], tip: [-0.05, 1, 0.12], hL: [2.05, 3.35, -0.95], tipL: bag(0.45, -0.8, -0.4), clL: [0.08, 0] },
      { t: 0.86, hip: [-0.02, -0.02, -0.2], hipR: [-8, 4, 0], spine: [-8, 0, 0], chest: [-18, -2, 0], head: [16, -4, 0], hR: [-1.35, 2.35, 0.7], tip: [-0.2, 1, 0.05], hL: [0.75, 4.95, -0.6], tipL: bag(0.25, 0.1, -1), clL: [0.16, 0], fR: [-0.5, 0.16, 0.35, -6, -12] },
      // one beat too long
      { t: 1.0, hip: [0, 0, -0.26], hipR: [-10, 2, 0], chest: [-23, -3, 0], hL: [0.62, 5.0, -0.72], tipL: bag(0.05, 0.55, -0.85), fR: [-0.48, 0.3, 0.5, -4, -18], e: 'stop' },
      { t: 1.1, hip: [0, -0.02, -0.28], hipR: [-11, 1, 0], chest: [-26, -3, 0], hL: [0.6, 4.96, -0.8], tipL: bag(0.02, 0.42, -0.92), root: [0, 0, 0.1, 0], look: 0, e: 'stop' },
      // down
      { t: 1.21, hip: [0, -0.24, 0.12], hipR: [6, -6, 0], spine: [12, -2, 0], chest: [14, -6, 0], head: [-10, 0, 0], hR: [-1.5, 2.5, -0.1], tip: [-0.35, 1, -0.3], hL: [0.5, 4.1, 1.35], tipL: bag(0, 0.95, 0.1), fR: [-0.46, 0.12, 0.9, -4, -10], fL: [0.6, 0, -0.85, 40, 20], root: [0, 0, 0.6, 0] },
      { t: 1.28, hip: [0, -0.64, 0.46], hipR: [18, -12, 0], spine: [18, -2, 0], chest: [26, -8, 0], head: [-34, 6, 0], hR: [-1.6, 2.3, -0.45], tip: [-0.5, 1, -0.45], ...stuck(SLAM, [0.36, 1.5, 2.2]), fR: [-0.46, 0, 0.95, -4, 0], fL: [0.6, 0, -0.95, 40, 38], clL: [0, 0.12], jaw: 16, root: [0, 0, 1.0, 0], e: 'hit' },
      { t: 1.36, hip: [0, -0.74, 0.46], hipR: [21, -12, 0], chest: [30, -8, 0], head: [-38, 6, 0], ...stuck(SLAM, [0.36, 1.4, 2.25]), e: 'stop' },
      { t: 1.62, hip: [0.02, -0.56, 0.36], hipR: [14, -10, 0], chest: [22, -4, 0], head: [-24, 4, 0], hR: [-1.35, 2.05, 0.6], tip: [-0.1, 1, 0.1], ...stuck(SLAM, [0.36, 1.6, 2.25]), fL: [0.6, 0, -0.8, 38, 12], jaw: 4, look: 0.3 },
      // first pull: nothing moves but him
      { t: 1.8, hip: [0.04, -0.5, 0.05], hipR: [4, -4, 0], spine: [8, 0, 0], chest: [10, 6, 0], head: [-6, 0, 0], ...stuck(SLAM, [0.46, 1.8, 2.0]), clL: [0, 0.22], e: 'hit' },
      { t: 1.98, hip: [0.02, -0.54, 0.28], hipR: [12, -8, 0], chest: [20, -2, 0], head: [2, 4, 0], ...stuck(SLAM, [0.36, 1.6, 2.2]) },
      // second pull: whole weight, right hand leans on the staff
      { t: 2.22, hip: [0.06, -0.56, -0.12], hipR: [-6, 4, 0], spine: [2, 2, 0], chest: [2, 14, 0], head: [-2, -6, 0], hR: [-1.15, 1.9, 0.95], tip: [0.12, 1, -0.1], ...stuck(SLAM, [0.52, 1.95, 1.9]), clL: [0, 0.26], fL: [0.6, 0, -0.8, 40, 0], jaw: 8, e: 'hit' },
      { t: 2.42, hip: [0.04, -0.6, 0.1], hipR: [4, 0, 0], chest: [12, 6, 0], ...stuck(SLAM, [0.42, 1.7, 2.1]), jaw: 0 },
      // it comes free all at once and he has to catch himself
      { t: 2.64, hip: [0.1, -0.3, -0.34], hipR: [-10, 26, 0], spine: [-6, 8, 0], chest: [-14, 22, -6], head: [6, -34, 0], hL: [1.5, 2.6, -0.1], tipL: bag(-0.1, -0.35, 0.95), clL: [0.05, 0], fR: [-0.5, 0.14, 0.4, -10, -8], root: [0, 0, 0.9, 0] },
      { t: 2.86, hip: [0.12, -0.36, -0.1], hipR: [2, 34, 2], spine: [6, 6, 0], chest: [8, 12, 2], head: [-10, -36, 0], hR: [-1.05, 2.05, 0.95], hL: [1.55, 1.75, -0.5], tipL: bag(0.35, -0.85, -0.4), fR: [-0.54, 0, -0.3, -26, 0], fL: [0.54, 0, -0.35, 26, 0], root: [0, 0, 0.55, 0] },
      { t: 3.05, fL: [0.52, 0.12, 0.05, 22, 6] },
      { t: 3.35, ...guard, root: [0, 0, 0.5, 0], e: 'stop' },
    ],
    events: [[0.3, 'drag'], [0.5, 'heave'], [1.1, 'whoosh'], [1.28, 'impact', { at: 'sack' }], [1.8, 'tug'], [2.22, 'tug'], [2.6, 'free'], [3.0, 'cancel']],
  },

  // ------------------------------------------------------------------ whirl: close first, then wide
  sk_whirl: {
    dur: 3.35,
    keys: [
      { t: 0, ...guard, root: [0, 0, 0, 0] },
      { t: 0.3, hip: [0.1, -0.4, -0.05], hipR: [8, 34, 2], spine: [8, 14, 0], chest: [10, 22, 4], head: [-10, -44, 0], hR: [-0.8, 2.8, 1.2], tip: [-0.6, 0.85, 0.25], slide: 0.35, hL: [1.5, 1.55, -0.95], tipL: bag(0.35, -0.6, -0.7), fL: [0.62, 0, 0.1, 40, 0], fR: [-0.58, 0, 0.1, -8, 0] },
      { t: 0.62, hip: [0.14, -0.52, -0.08], hipR: [10, 46, 3], spine: [8, 18, 0], chest: [10, 28, 6], head: [-8, -62, 0], hR: [-0.75, 3.2, 1.2], tip: [-0.75, 0.75, 0.2], slide: 0.6, hL: [1.05, 1.45, -1.35], tipL: bag(0.1, -0.35, -0.9), look: 0.4, e: 'stop' },
      // first turn: the bag close to his hip
      { t: 0.8, hip: [0.05, -0.44, 0], hipR: [4, 10, -3], spine: [6, 4, 0], chest: [6, 6, -4], head: [-4, -20, 0], hR: [-1.2, 3.6, 0.5], tip: [-0.7, 0.9, -0.2], hL: [1.15, 1.62, -0.3], tipL: bag(0.62, -0.62, -0.45), fR: [-0.55, 0.12, -0.2, -40, 20], root: [0, 0, 0, -30], look: 0 },
      { t: 1.0, hipR: [2, -6, -4], chest: [4, -8, -6], head: [0, 6, 0], hL: [1.15, 1.6, 0.12], tipL: bag(0.7, -0.66, -0.2), fR: [-0.55, 0, 0.2, -20, 0], fL: [0.6, 0.05, 0.1, 20, 30], root: [0, 0, 0.1, -130] },
      { t: 1.22, hL: [1.45, 1.8, 0.2], tipL: bag(0.86, -0.45, -0.22), fL: [0.62, 0.14, 0.2, 0, 10], fR: [-0.5, 0, 0, -50, 0], root: [0, 0, 0.2, -270] },
      // second turn: arm out, the bag flies wide and rises
      { t: 1.44, hip: [-0.06, -0.3, 0], hipR: [0, -10, -9], spine: [2, -4, -4], chest: [0, -12, -10], hR: [-1.55, 3.5, 0.2], tip: [-0.9, 0.75, 0], hL: [2.3, 2.25, 0.5], tipL: bag(1, -0.22, -0.12), clL: [0, 0.1], fL: [0.6, 0, 0.25, 10, 0], fR: [-0.55, 0.16, 0.1, -30, 12], root: [0, 0, 0.3, -390] },
      { t: 1.68, hL: [2.3, 2.3, 0.72], tipL: bag(1, -0.18, -0.02), fR: [-0.6, 0, 0.35, -10, 0], fL: [0.58, 0.14, -0.05, 20, 24], root: [0, 0, 0.4, -540] },
      { t: 1.9, hip: [-0.04, -0.4, 0.1], hipR: [4, -20, -4], spine: [6, -8, 0], chest: [6, -22, -4], head: [0, 24, 0], hR: [-1.72, 3.05, 0.35], tip: [-0.6, 1, 0], hL: [1.75, 2.0, 1.35], tipL: bag(0.7, -0.35, 0.6), fL: [0.62, 0, 0.45, 16, 0], fR: [-0.6, 0, -0.1, -30, 0], root: [0, 0, 0.5, -672] },
      // the bag keeps going and takes him with it
      { t: 2.1, hip: [-0.18, -0.56, 0.14], hipR: [12, -38, 6], spine: [10, -14, 4], chest: [16, -30, 8], head: [6, 30, 6], hR: [-1.62, 2.35, 0.35], tip: [-0.3, 1, 0.05], slide: 0, hL: [0.1, 1.55, 1.75], tipL: bag(-0.75, -0.6, 0.35), clL: [0, 0.2], jaw: 10, root: [0, 0, 0.5, -715], e: 'stop' },
      { t: 2.45, hip: [-0.1, -0.44, 0.06], hipR: [16, -20, 8], chest: [20, -10, 6], head: [16, 8, 10], hR: [-1.3, 2.05, 0.6], tip: [-0.08, 1, 0.05], slide: -0.55, hL: [0.7, 1.5, 1.25], tipL: bag(-0.1, -1, 0.1), fR: [-0.66, 0.1, 0.1, -30, 0], jaw: 14, root: [0, 0, 0.5, -720] },
      { t: 2.75, hip: [0.1, -0.4, 0], hipR: [14, 4, -5], chest: [16, 0, -4], head: [8, -6, -8], fR: [-0.58, 0, -0.3, -28, 0], hL: [1.05, 1.6, 0.6], tipL: bag(0.05, -1, -0.02), jaw: 8 },
      { t: 3.05, hip: [0.02, -0.26, 0], hipR: [6, 12, 0], chest: [10, -4, 0], head: [-2, -8, 2], jaw: 2, look: 0.4 },
      { t: 3.35, ...guard, root: [0, 0, 0.5, -720], e: 'stop' },
    ],
    events: [[0.2, 'drag'], [0.66, 'whoosh'], [1.3, 'whoosh'], [1.72, 'whoosh'], [2.05, 'thud'], [2.4, 'dizzy'], [3.0, 'cancel']],
  },

  // ------------------------------------------------------------------ drag and heave: he runs, the bag ploughs the snow behind him
  sk_heave: {
    dur: 3.05,
    keys: [
      { t: 0, ...guard },
      { t: 0.22, hip: [0.05, -0.36, -0.12], hipR: [10, 26, 0], spine: [12, 8, 0], chest: [14, 10, 4], head: [-22, -36, 0], hR: [-1.0, 1.9, 0.9], tip: [-0.3, 0.8, -0.5], slide: -0.2, hL: [1.3, 1.4, -0.8], tipL: bag(0.2, -0.45, -0.88), fL: [0.5, 0, 0.1, 20, 0], fR: [-0.5, 0, -0.35, -20, 10] },
      { t: 0.44, hip: [0.06, -0.52, -0.1], hipR: [18, 30, 0], spine: [16, 8, 0], chest: [16, 10, 4], head: [-40, -40, 0], hR: [-1.05, 1.7, 0.6], tip: [-0.35, 0.5, -0.88], slide: 0, hL: [1.05, 1.2, -1.05], tipL: bag(0.12, -0.42, -0.9), fR: [-0.48, 0, -0.5, -16, 26], look: 0.8, e: 'stop' },
      ...run(0.44, 1.38),
      // plants the right foot, and everything he has goes into the bag
      { t: 1.4, hip: [0.04, -0.62, 0.02], hipR: [16, 36, 4], spine: [14, 14, 0], chest: [16, 24, 6], head: [-30, -56, 0], hR: [-1.0, 1.9, 0.9], tip: [-0.5, 0.8, -0.2], hL: [1.2, 1.22, -1.15], tipL: bag(0.3, -0.42, -0.86), fR: [-0.46, 0, 0.85, 4, 0], fL: [0.5, 0.05, -0.55, 24, 34], look: 0 },
      { t: 1.54, hip: [0.02, -0.52, 0.2], hipR: [10, 8, 2], spine: [10, 2, 0], chest: [10, 2, 0], head: [-16, -8, 0], hR: [-1.45, 2.2, 0.3], tip: [-0.7, 0.8, -0.3], hL: [1.35, 1.2, 0.95], tipL: bag(0.5, -0.5, -0.1), fL: [0.52, 0, -0.6, 28, 28] },
      { t: 1.63, hip: [-0.06, -0.3, 0.32], hipR: [0, -22, -4], spine: [0, -8, -2], chest: [-6, -16, -6], head: [4, 24, 0], hR: [-1.6, 2.45, -0.3], tip: [-0.75, 0.75, -0.5], hL: [0.12, 1.62, 2.0], tipL: bag(0.05, -0.48, 0.95), clL: [0, 0.22], fL: [0.54, 0, -0.55, 10, 40], jaw: 14 },
      { t: 1.73, hip: [-0.12, -0.12, 0.28], hipR: [-8, -40, -6], spine: [-6, -14, -4], chest: [-14, -26, -8], head: [10, 40, 0], hL: [-0.72, 3.15, 1.45], tipL: bag(-0.6, 0.3, 0.75), clL: [0.12, 0.14], fL: [0.56, 0, -0.4, -6, 44] },
      { t: 1.9, hip: [-0.1, -0.1, 0.16], hipR: [-12, -44, -4], chest: [-20, -24, -6], head: [16, 40, 0], hL: [-0.15, 4.8, 0.1], tipL: bag(-0.4, 0.55, -0.75), jaw: 6, e: 'stop' },
      // the weight comes back down on him
      { t: 2.04, hip: [-0.04, -0.2, 0.08], hipR: [-3, -32, -1], chest: [-6, -16, -1], head: [4, 28, 0], hL: [0.95, 4.55, 0.25], tipL: bag(0.35, 0.1, -0.75) },
      { t: 2.18, hip: [0.02, -0.36, 0.02], hipR: [6, -16, 2], spine: [8, -4, 0], chest: [10, -8, 4], head: [-8, 16, 0], hR: [-1.3, 2.1, 0.55], tip: [-0.1, 1, 0.05], slide: -0.5, hL: [1.55, 3.3, 0.5], tipL: bag(0.7, -0.6, -0.1), clL: [0, 0], fL: [0.56, 0.1, -0.2, 14, 8], fR: [-0.5, 0, 0.6, -6, 0] },
      { t: 2.46, hip: [0.12, -0.5, 0], hipR: [12, 8, 6], chest: [16, 2, 8], head: [-6, -6, 0], hL: [1.5, 1.75, 0.2], tipL: bag(0.2, -1, -0.05), fL: [0.56, 0, 0.05, 20, 0], jaw: 10 },
      { t: 2.74, hip: [0.04, -0.3, 0], hipR: [6, 12, 2], chest: [11, -2, 2], fR: [-0.54, 0.12, 0.1, -20, 0], jaw: 2, look: 0.4 },
      { t: 3.05, ...guard, e: 'stop' },
    ],
    events: [[0.3, 'drag'], [1.4, 'step'], [1.52, 'whoosh'], [2.4, 'thud'], [2.8, 'cancel']],
  },

  // ------------------------------------------------------------------ shake-out: empties the bag like a bucket, three times, then looks inside
  sk_shake: {
    dur: 4.1,
    keys: [
      { t: 0, ...guard },
      { t: 0.42, hip: [0.12, -0.34, -0.14], hipR: [4, 34, 2], spine: [6, 10, 0], chest: [6, 18, 4], head: [-8, -46, 0], hR: [-0.9, 2.1, 1.05], hL: [1.75, 2.0, -0.7], tipL: bag(0.4, -0.7, -0.6), fL: [0.56, 0, -0.1, 34, 0], fR: [-0.52, 0, 0.1, -10, 0], e: 'stop' },
      // left to right
      { t: 0.68, hip: [0.02, -0.3, 0.12], hipR: [8, 6, 0], chest: [10, 0, 0], hL: [1.35, 1.9, 1.35], tipL: bag(0.5, -0.65, 0.35), head: [-8, -8, 0], look: 0.2 },
      { t: 0.82, hip: [-0.06, -0.28, 0.18], hipR: [4, -20, -2], spine: [4, -8, 0], chest: [2, -18, 0], head: [-2, 30, 0], hL: [0.1, 2.35, 1.8], tipL: bag(-0.25, 0.05, 1), clL: [0, 0.18], fistL: 0.35 },
      { t: 1.02, hip: [-0.12, -0.32, 0.12], hipR: [2, -34, -2], chest: [2, -26, 2], hL: [-0.65, 2.5, 1.35], tipL: bag(-0.95, 0.05, 0.3), e: 'stop' },
      // right to left
      { t: 1.26, hip: [0, -0.3, 0.16], hipR: [6, -4, 0], chest: [8, -6, 0], head: [-6, 4, 0], hL: [0.35, 2.05, 1.85], tipL: bag(-0.6, -0.3, 0.75) },
      { t: 1.4, hip: [0.1, -0.26, 0.12], hipR: [2, 22, 2], spine: [4, 8, 0], chest: [2, 18, 2], head: [-4, -34, 0], hL: [1.6, 2.4, 1.4], tipL: bag(0.55, 0.1, 0.85) },
      { t: 1.62, hip: [0.14, -0.3, -0.06], hipR: [-2, 38, 2], chest: [-2, 24, 2], hL: [2.2, 2.7, -0.2], tipL: bag(0.7, -0.35, -0.6), e: 'stop' },
      // and the rest of it, high
      { t: 1.86, hip: [0.02, -0.1, -0.16], hipR: [-8, 14, 0], spine: [-6, 4, 0], chest: [-16, 6, -2], head: [12, -14, 0], hL: [1.0, 4.85, -0.55], tipL: bag(0.2, 0.2, -0.95), clL: [0.16, 0] },
      { t: 2.04, hip: [-0.02, -0.34, 0.28], hipR: [10, -8, 0], spine: [10, -2, 0], chest: [14, -6, 0], head: [-18, 8, 0], hL: [0.5, 3.75, 1.75], tipL: bag(-0.05, 0.6, 0.85), clL: [0.05, 0.16], fR: [-0.5, 0, 0.55, -6, 0], fL: [0.56, 0, -0.35, 30, 26], jaw: 14, e: 'hit' },
      { t: 2.3, hip: [-0.02, -0.38, 0.26], hipR: [12, -10, 0], hL: [0.45, 2.75, 2.0], tipL: bag(-0.05, -0.75, 0.5), jaw: 4 },
      // is that all? he holds the mouth of the bag to his face
      { t: 2.7, hip: [0.04, -0.3, 0.02], hipR: [6, 6, 2], spine: [10, 4, 0], chest: [18, 6, 4], head: [26, 14, 6], hR: [-1.2, 2.05, 0.7], hL: [0.55, 3.15, 1.15], tipL: bag(0.12, -1, 0.1), clL: [0.06, 0.05], fL: [0.54, 0, -0.1, 26, 0], fistL: 0.5, look: 0, e: 'stop' },
      { t: 2.88, hL: [0.6, 3.3, 1.1], tipL: bag(0.2, -1, 0.02) },
      { t: 3.0, hL: [0.55, 3.08, 1.18], tipL: bag(0.02, -1, 0.12) },
      { t: 3.12, hL: [0.6, 3.3, 1.1], tipL: bag(0.2, -1, 0.02) },
      { t: 3.24, hL: [0.55, 3.1, 1.16], tipL: bag(0.04, -1, 0.1), head: [32, 12, 10] },
      { t: 3.55, head: [6, -6, 0], hipR: [4, 10, 0], chest: [10, 0, 0], hL: [0.95, 2.5, 0.8], tipL: bag(0.12, -1, 0), look: 0.6 },
      { t: 4.1, ...guard, e: 'stop' },
    ],
    events: [[0.3, 'drag'], [0.72, 'whoosh'], [0.82, 'spill', { n: 3, side: -1 }], [1.3, 'whoosh'], [1.4, 'spill', { n: 3, side: 1 }], [1.95, 'whoosh'], [2.04, 'spill', { n: 5, side: 0 }], [2.7, 'peek'], [3.7, 'cancel']],
  },

  // ------------------------------------------------------------------ off the shoulder: for whoever hides behind his back
  sk_drop: {
    dur: 2.0,
    keys: [
      { t: 0, ...guard },
      { t: 0.3, hip: [0.06, -0.3, 0.1], hipR: [10, 4, 2], spine: [10, 0, 0], chest: [12, -4, 0], head: [-4, 40, 8], hR: [-1.15, 1.95, 0.9], hL: [1.2, 2.7, 1.2], tipL: bag(0.2, -0.85, 0.35), fL: [0.54, 0, 0.45, 18, 0] },
      { t: 0.5, hip: [0.02, -0.06, 0.12], hipR: [2, -4, -2], spine: [0, -2, 0], chest: [-4, -8, -4], head: [2, 56, 6], hL: [0.75, 4.75, 0.5], tipL: bag(0.1, 0.45, 0.8), clL: [0.16, 0] },
      { t: 0.6, hip: [0.02, -0.04, 0.12], hL: [0.72, 4.85, 0.25], tipL: bag(0.05, 0.85, 0.35), look: 0, e: 'stop' },
      { t: 0.69, hip: [0.02, -0.16, -0.04], hipR: [-6, 6, 0], chest: [-14, 4, 0], hL: [0.95, 4.35, -0.95], tipL: bag(0.05, 0.6, -0.75) },
      { t: 0.76, hip: [0.03, -0.38, -0.2], hipR: [-9, 11, 1], chest: [-10, 10, 2], hL: [1.05, 3.1, -1.5], tipL: bag(-0.05, -0.35, -0.9) },
      { t: 0.82, hip: [0.04, -0.6, -0.34], hipR: [-10, 14, 2], spine: [4, 4, 0], chest: [-4, 14, 4], head: [-4, 40, 10], hR: [-1.05, 2.1, 1.05], hL: [0.75, 1.78, -1.35], tipL: bag(-0.22, -1, -0.5), clL: [-0.05, -0.12], fL: [0.56, 0, 0.35, 22, -6], fR: [-0.54, 0, -0.5, -30, 0], jaw: 12, e: 'hit' },
      { t: 0.92, hip: [0.04, -0.68, -0.36], hL: [0.75, 1.68, -1.35], tipL: bag(-0.22, -0.95, -0.5), e: 'stop' },
      { t: 1.15, hip: [0.05, -0.5, -0.24], hipR: [2, 22, 2], spine: [8, 6, 0], chest: [8, 16, 4], head: [-6, 20, 6], hL: [1.05, 1.8, -1.1], tipL: bag(0.02, -1, -0.3), jaw: 4 },
      { t: 1.55, hip: [0.06, -0.36, -0.06], hipR: [4, 20, 2], chest: [10, 4, 2], head: [-6, -14, 0], hL: [1.35, 1.72, -0.5], tipL: bag(0.12, -1, -0.2), jaw: 0, look: 0.5 },
      { t: 2.0, ...guard, e: 'stop' },
    ],
    events: [[0.2, 'heave'], [0.62, 'whoosh'], [0.82, 'impact', { at: 'sack' }], [1.6, 'cancel']],
  },

  // ------------------------------------------------------------------ the bag is torn: he looks at the hole, then at you
  sk_torn: {
    dur: 3.4,
    keys: [
      { t: 0, hip: [0.04, -0.58, 0.2], hipR: [10, -4, 0], spine: [14, 0, 0], chest: [18, 0, 0], head: [-10, 2, 0], hR: [-1.3, 2.05, 0.65], tip: [-0.08, 1, 0.08], ...stuck(SLAM, [0.42, 1.7, 2.15]), fR: [-0.46, 0, 0.95, -4, 0], fL: [0.6, 0, -0.8, 38, 8], fistL: 1, look: 0 },
      // it gives way
      { t: 0.18, hip: [0.06, -0.4, -0.2], hipR: [-6, 6, 0], spine: [0, 2, 0], chest: [-4, 10, -4], head: [8, -4, -4], hL: [0.8, 2.5, 1.25], tipL: bag(-0.05, -0.8, 0.6), jaw: 18, e: 'hit' },
      { t: 0.5, hip: [0.02, -0.34, -0.02], hipR: [8, 2, 2], spine: [12, 0, 0], chest: [20, 2, 2], head: [22, 8, 4], hL: [0.62, 2.95, 1.3], tipL: bag(0.05, -1, 0.1), fL: [0.58, 0, -0.45, 32, 0], fR: [-0.5, 0, 0.6, -6, 0], jaw: 6, e: 'stop' },
      { t: 1.0, hip: [0.03, -0.38, 0.02], chest: [23, 0, 2], head: [28, 12, 8], hL: [0.6, 2.85, 1.35], tipL: bag(0.12, -1, 0.14) },
      { t: 1.5, hip: [0.02, -0.38, 0.02], head: [26, 4, -4], jaw: 2, e: 'stop' },
      // slowly, up to you
      { t: 1.95, hip: [0.02, -0.34, 0], hipR: [8, 4, 0], chest: [16, 0, 0], head: [-10, -4, 0], hL: [0.95, 2.4, 0.95], look: 0.9, e: 'stop' },
      { t: 2.3, hip: [0.04, -0.46, -0.12], hipR: [4, 10, 0], spine: [6, 2, 0], chest: [2, 4, 0], head: [-6, -10, 0], hR: [-1.5, 2.3, 0.45], tip: [-0.3, 1, 0], hL: [1.5, 2.0, 0.35], tipL: bag(0.2, -1, 0) },
      { t: 2.5, hip: [0, -0.2, 0.18], hipR: [6, 4, 0], spine: [-6, 0, 0], chest: [-14, 0, 0], head: [-2, -4, 0], hR: [-1.75, 2.6, 0.5], tip: [-0.5, 1, 0.15], hL: [1.8, 2.15, 0.3], tipL: bag(0.4, -0.9, 0), clL: [0.1, 0], clR: [0.1, 0], jaw: 34, e: 'hit' },
      { t: 2.95, hip: [0, -0.24, 0.16], chest: [-10, 0, 0], jaw: 28 },
      { t: 3.4, ...guard, e: 'stop' },
    ],
    events: [[0.05, 'tear'], [1.6, 'line'], [2.42, 'roar'], [3.0, 'cancel']],
  },
};

// from the top of the swing: he holds it until you have finished rolling, or brings it down a second time after the heave
clips.sk_slam_late = tail(clips.sk_slam, 1.0, 0.55);

// he has emptied the bag at you and nothing came out: straight to the look inside, and he takes his time
clips.sk_empty = tail(clips.sk_shake, 1.02, 0.7, 2.7);
clips.sk_empty.dur = +(clips.sk_empty.dur + 0.5).toFixed(3);
for (const k of clips.sk_empty.keys.slice(-2)) k.t = +(k.t + 0.5).toFixed(3);

export default clips;
