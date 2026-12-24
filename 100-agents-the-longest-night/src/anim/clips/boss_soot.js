// @clips boss
// Phase 2, travelling by chimney. Same clock as the moves of the same name in src/boss/moves/soot.js.
// The staff goes up before his face, a finger is laid to the nose, he nods, and he is gone.

const STANCE = {
  hip: [0, -0.26, 0.02], hipR: [10, -12, 0], spine: [10, 4, 0], chest: [17, 8, 0], head: [-22, 4, 0],
  fL: [0.52, 0, 0.34, 14], fR: [-0.54, 0, -0.3, -22], hR: [-1.1, 2.0, 0.62], tip: [0.45, 1, -0.3], slide: 0,
  hL: [1.05, 1.75, -0.3], fistR: 1, fistL: 0.8, jaw: 4, clL: [0, 0], clR: [0, 0], root: [0, 0, 0, 0], look: 0.6,
};
// staff upright in front of the face, thumb and finger at the nose
const SALUTE = {
  hip: [0, -0.04, 0], hipR: [0, -4, 0], spine: [-2, 2, 0], chest: [-6, 6, -2], head: [4, 6, 5],
  hR: [-0.26, 3.5, 0.98], tip: [0.04, 1, 0.02], slide: -0.35, hL: [0.98, 1.72, -0.16], fistR: 0.72, clR: [0.05, 0.05], jaw: 0, look: 0.9,
};
const NOD = { hip: [0, -0.16, 0.04], spine: [4, 2, 0], chest: [8, 4, 0], head: [27, 4, 0], hR: [-0.24, 3.24, 1.08], look: 0.2 };
// folds up, then shoots into the sky
const FOLD = { hip: [0, -0.8, 0], hipR: [12, 0, 0], spine: [12, 0, 0], chest: [16, 0, 0], head: [22, 0, 0], hR: [-0.62, 2.0, 1.62], tip: [0.06, 1, 0.22], hL: [1.2, 1.35, 0.45] };
const SHOOT = { hip: [0, 0.1, 0], hipR: [-6, 0, 0], spine: [-8, 0, 0], chest: [-14, 0, 0], head: [-24, 0, 0], hR: [-0.7, 4.3, 0.75], tip: [0, 1, 0.05], slide: 0, hL: [1.15, 2.6, 0.3], fL: [0.2, 0.2, -0.1, 0, 55], fR: [-0.2, 0.35, -0.2, 0, 60], look: 0 };

export default {
  // ------------------------------------------------------------------------------------------------
  // soot step: gone, and behind you with the staff already over his left shoulder
  soot_step: {
    dur: 2.75,
    keys: [
      { t: 0, ...STANCE },
      { t: 0.26, ...SALUTE, e: 'stop' },
      { t: 0.42, ...NOD },
      { t: 0.60, ...FOLD },
      // not seen from here ...
      { t: 0.90, hip: [0.05, -0.40, -0.2], hipR: [8, 40, 0], spine: [8, 14, 0], chest: [10, 26, 4], head: [-14, -44, 0],
        hR: [0.62, 2.95, 0.72], tip: [0.72, 0.62, -0.5], slide: 0, hL: [1.35, 1.9, -0.7], fL: [0.62, 0, -0.42, 48], fR: [-0.46, 0, 0.42, 4], fistR: 1, clR: [0.05, 0.12], jaw: 10, root: [0, 0, 0, 0], look: 0.3, e: 'stop' },
      // ... to here: he rises out of the soot while he coils
      { t: 1.38, hip: [0.1, -0.28, -0.32], hipR: [4, 54, 0], spine: [4, 20, 0], chest: [4, 34, 6], head: [-10, -62, 0], hR: [0.86, 3.12, 0.36], tip: [0.66, 0.56, -0.86], e: 'stop' },
      { t: 1.56, hip: [0.06, -0.34, -0.2], hipR: [6, 34, 0], hR: [0.78, 2.9, 0.62], tip: [0.8, 0.3, -0.7], look: 0 },
      { t: 1.70, hip: [-0.05, -0.52, 0.34], hipR: [14, -2, 0], spine: [12, -4, 0], chest: [16, -4, 0], head: [-14, 4, 0], hR: [-0.1, 2.15, 1.62], tip: [0.28, -0.34, 1], slide: 0.45, jaw: 22 },
      { t: 1.82, hip: [-0.16, -0.50, 0.42], hipR: [12, -38, 0], spine: [10, -14, 0], chest: [12, -24, 0], head: [-12, 24, 0], hR: [-1.6, 2.2, 0.95], tip: [-1, -0.22, 0.34], slide: 0.75 },
      { t: 2.02, hip: [-0.2, -0.44, 0.38], hipR: [10, -52, 0], spine: [8, -18, 0], chest: [10, -30, 0], head: [-14, 34, 0], hR: [-1.9, 2.4, 0.35], tip: [-0.95, 0.1, -0.5], slide: 0.7, jaw: 6, look: 0.3, e: 'stop' },
      { t: 2.40, hip: [-0.08, -0.38, 0.2], hipR: [10, -34, 0], spine: [9, -6, 0], chest: [13, -12, 0], head: [-18, 18, 0], hR: [-1.55, 2.3, 0.6], tip: [-0.5, 0.75, -0.3], slide: 0.25, look: 0.5 },
      { t: 2.75, ...STANCE, e: 'stop' },
    ],
    events: [[0.26, 'nose'], [0.44, 'soot'], [1.40, 'glint'], [1.60, 'whoosh', { heavy: 1 }]],
  },

  // ------------------------------------------------------------------------------------------------
  // up as a column of soot; comes down hook first and has to wrench the staff out of the ice
  chimney_dive: {
    dur: 4.3,
    keys: [
      { t: 0, ...STANCE },
      { t: 0.32, ...SALUTE, e: 'stop' },
      { t: 0.48, ...NOD },
      { t: 0.64, ...FOLD },
      { t: 0.78, ...SHOOT },
      // falling: staff straight down in front of him, knees drawn up, coat and beard torn upwards
      { t: 1.10, hip: [0, 0, 0], hipR: [20, 0, 0], spine: [16, 0, 0], chest: [22, 0, 0], head: [16, 0, 0], hR: [-0.22, 3.55, 1.12], tip: [0.02, -1, 0.12], slide: 0.1, hL: [1.35, 4.1, -0.55],
        fL: [0.42, 0.95, 0.35, 10, 25], fR: [-0.5, 1.35, -0.15, -10, 40], fistR: 1, jaw: 26, clR: [0.1, 0.1], look: 0, e: 'stop' },
      { t: 2.46, hR: [-0.22, 3.7, 1.1] },
      { t: 2.52, hip: [0, -0.98, 0.16], hipR: [30, 0, 0], spine: [22, 0, 0], chest: [28, -4, 0], head: [-26, 0, 0], hR: [-0.3, 1.72, 1.5], tip: [0.02, -1, 0.3], slide: 0.35, hL: [1.62, 1.35, -0.7],
        fL: [0.86, 0, 0.62, 24, 0], fR: [-0.84, 0, -0.42, -34, 14], jaw: 30, clR: [0, 0.05], e: 'hit' },
      { t: 2.68, hip: [0, -0.84, 0.12], spine: [18, 0, 0], chest: [22, -4, 0], jaw: 14 },
      { t: 2.96, hip: [0.02, -0.90, 0.1], head: [-6, 10, 0], jaw: 8, look: 0.4, e: 'stop' },
      // pulls once: it does not move
      { t: 3.22, hip: [0.08, -0.62, -0.2], hipR: [16, 8, 4], spine: [6, 2, 0], chest: [8, -2, 4], head: [2, -6, 4], hR: [-0.34, 1.95, 1.42], jaw: 0, look: 0.2 },
      { t: 3.40, hip: [0.02, -0.80, 0.02], hipR: [24, 2, 0], chest: [18, -2, 0], hR: [-0.3, 1.78, 1.48], jaw: 12, e: 'stop' },
      // pulls twice: out it comes
      { t: 3.66, hip: [0.1, -0.48, -0.34], hipR: [6, 14, 4], spine: [-2, 6, 0], chest: [-6, 8, 4], head: [2, -10, 0], hR: [-0.55, 2.5, 1.2], tip: [-0.1, -0.4, 1], slide: 0.1, jaw: 18 },
      { t: 3.88, hip: [0.04, -0.34, -0.16], hipR: [8, 0, 0], chest: [6, 4, 0], hR: [-1.0, 2.5, 0.85], tip: [0.1, 0.9, 0.5], fL: [0.62, 0, 0.4, 18, 0], fR: [-0.6, 0, -0.34, -26, 0] },
      { t: 4.3, ...STANCE, e: 'stop' },
    ],
    events: [[0.32, 'nose'], [0.62, 'soot'], [2.52, 'impact', { at: 'tip' }], [3.62, 'pull']],
  },

  // ------------------------------------------------------------------------------------------------
  // three chimneys: out of the right one in one leap, sweeping
  three_chimneys: {
    dur: 5.95,
    keys: [
      { t: 0, ...STANCE },
      { t: 0.32, ...SALUTE, e: 'stop' },
      { t: 0.48, ...NOD },
      { t: 0.64, ...FOLD },
      { t: 0.78, ...SHOOT },
      { t: 3.35, hip: [0, -0.7, 0], hipR: [10, -20, 0], spine: [8, -6, 0], chest: [10, -8, 0], head: [-26, 0, 0], hR: [-0.62, 4.0, 0.25], tip: [-0.1, 1, -0.2], hL: [0.7, 2.0, 0.2],
        fL: [0.3, 0, 0.1, 5, 0], fR: [-0.3, 0, -0.1, -5, 0], jaw: 20, look: 0, e: 'stop' },
      { t: 3.61, hip: [0, 0.02, 0.05], hipR: [-4, -26, 0], spine: [-6, -8, 0], chest: [-14, -14, 0], head: [-6, 26, 0], hR: [-0.85, 4.65, -0.1], tip: [-0.35, 0.9, -0.55], hL: [1.55, 2.3, 0.1],
        fL: [0.4, 0.3, -0.2, 10, 45], fR: [-0.42, 0.5, -0.5, -10, 55] },
      { t: 3.97, hip: [0, 0.02, 0], hipR: [2, -48, 0], spine: [2, -16, 0], chest: [-4, -28, 0], head: [8, 58, 0], hR: [-1.5, 3.7, -0.55], tip: [-0.7, 0.32, -0.95], hL: [1.2, 2.35, 1.35],
        fL: [0.5, 0.75, 0.5, 12, 10], fR: [-0.5, 0.55, -0.55, -20, 45], jaw: 28 },
      { t: 4.19, hip: [0, -0.46, 0.18], hipR: [12, -30, 0], spine: [10, -12, 0], chest: [12, -22, 0], head: [-10, 40, 0], hR: [-1.75, 2.45, 0.55], tip: [-1, -0.1, -0.15], slide: 0.45, hL: [1.45, 1.8, 0.95], fL: [0.7, 0, 0.72, 20, 0], fR: [-0.66, 0, -0.5, -34, 20], e: 'auto' },
      { t: 4.29, hip: [0.04, -0.64, 0.34], hipR: [18, 6, 0], spine: [14, 4, 0], chest: [18, 6, 0], head: [-18, 0, 0], hR: [-0.42, 2.1, 1.72], tip: [-0.05, -0.32, 1], slide: 0.6, hL: [1.6, 1.7, -0.1] },
      { t: 4.41, hip: [0.14, -0.62, 0.36], hipR: [14, 40, 0], spine: [12, 14, 0], chest: [14, 24, 0], head: [-16, -26, 0], hR: [0.78, 2.2, 1.5], tip: [1, -0.2, 0.42], slide: 0.7, hL: [1.0, 1.75, -1.15], jaw: 14 },
      { t: 4.65, hip: [0.18, -0.58, 0.3], hipR: [14, 54, 0], spine: [12, 18, 0], chest: [16, 28, 0], head: [-16, -40, 0], hR: [1.05, 2.3, 1.2], tip: [1, 0.05, -0.1], slide: 0.6, hL: [0.8, 1.75, -1.3], jaw: 8, look: 0.2, e: 'stop' },
      { t: 4.87, hip: [0.1, -0.56, 0.2], hipR: [18, 24, 0], spine: [15, 8, 0], chest: [20, 12, 0], head: [-4, -16, 0], hR: [0.25, 2.2, 1.6], tip: [0.75, 0.8, 0.1], slide: 0.1, hL: [1.2, 1.6, -0.7] },
      // spent: leans on the staff, breathes smoke
      { t: 5.07, hip: [0.02, -0.52, 0.1], hipR: [22, 0, 0], spine: [18, 0, 0], chest: [24, 0, 0], head: [6, 0, 0], hR: [-0.75, 1.9, 1.05], tip: [0.12, 1, -0.05], slide: -0.5, hL: [1.15, 1.45, 0.0], jaw: 18, look: 0.4, e: 'stop' },
      { t: 5.45, hip: [0.02, -0.46, 0.08], spine: [14, 0, 0], chest: [18, 0, 0], jaw: 8 },
      { t: 5.95, ...STANCE, e: 'stop' },
    ],
    events: [[0.32, 'nose'], [0.62, 'soot'], [3.61, 'erupt'], [4.15, 'whoosh', { heavy: 1 }]],
  },

  // ------------------------------------------------------------------------------------------------
  // you broke the right one: he sits in the stump up to the belly, and he does not fit
  chimney_stuck: {
    dur: 4.5,
    keys: [
      { t: 0, ...STANCE, root: [0, -1.12, 0, 0], hip: [0, 0.1, 0], hipR: [-8, 0, 0], spine: [-10, 0, 0], chest: [-22, 0, 0], head: [-18, 0, 0], hR: [-1.5, 4.3, 0.2], tip: [-0.8, 0.9, -0.3], hL: [1.5, 4.0, 0.3],
        fL: [0.34, 0, 0.1, 8], fR: [-0.34, 0, -0.1, -8], jaw: 34, look: 0 },
      { t: 0.30, hip: [0, -0.12, 0.05], hipR: [10, 4, 0], spine: [16, 4, 0], chest: [26, 6, 0], head: [10, 0, 0], hR: [-1.5, 2.55, 0.95], tip: [-1, 0.3, 0.45], hL: [1.42, 2.4, 0.95], jaw: 16, e: 'hit' },
      { t: 0.62, hip: [0, -0.08, 0.02], head: [-4, 14, 0], jaw: 6, look: 0.4 },
      // pushes himself up on the rim, belly holds, falls back. Three times, each angrier
      { t: 0.98, hip: [0, 0.16, 0], hipR: [2, -4, 2], spine: [2, -4, 0], chest: [4, -6, 4], head: [-14, 0, 6], hR: [-1.4, 2.42, 0.78], hL: [1.36, 2.36, 0.8], clL: [0.1, 0], clR: [0.1, 0], jaw: 2 },
      { t: 1.18, hip: [0, -0.14, 0.05], hipR: [12, 2, 0], spine: [16, 2, 0], chest: [24, 2, 0], head: [6, 0, 0], clL: [0, 0], clR: [0, 0], jaw: 22, e: 'hit' },
      { t: 1.46, hipR: [8, 22, 5], spine: [10, 14, 0], chest: [14, 20, 6], head: [-8, 18, 0], hL: [1.5, 2.5, 0.2], jaw: 8 },
      { t: 1.72, hipR: [8, -22, -5], spine: [10, -14, 0], chest: [14, -20, -6], head: [-8, -18, 0], hR: [-1.55, 2.6, 0.3], hL: [1.34, 2.4, 0.95], jaw: 14 },
      { t: 2.06, hip: [0, 0.2, -0.02], hipR: [0, 0, 0], spine: [-2, 0, 0], chest: [-2, 0, 0], head: [-20, 0, -6], hR: [-1.4, 2.42, 0.78], hL: [1.36, 2.36, 0.8], clL: [0.12, 0], clR: [0.12, 0], jaw: 4 },
      { t: 2.26, hip: [0, -0.16, 0.06], hipR: [14, 0, 0], spine: [18, 0, 0], chest: [28, 0, 0], head: [14, 0, 0], clL: [0, 0], clR: [0, 0], jaw: 26, e: 'hit' },
      // goes quite still. Then he looks at you
      { t: 2.72, chest: [24, 0, 0], head: [16, 0, 0], jaw: 2, look: 0, e: 'stop' },
      { t: 3.06, chest: [18, 0, 0], head: [-16, 0, 0], jaw: 0, look: 1, e: 'stop' },
      { t: 3.44, hip: [0, -0.36, 0.06], hipR: [16, 0, 0], spine: [20, 0, 0], chest: [28, 0, 0], head: [-8, 0, 0], hR: [-1.0, 2.2, 0.95], tip: [-0.5, 0.9, 0.4], hL: [0.95, 2.1, 0.95], jaw: 0, look: 0.6, e: 'stop' },
      { t: 3.62, root: [0, 0, 0, 0], hip: [0, 0.04, 0], hipR: [-10, 0, 0], spine: [-14, 0, 0], chest: [-26, 0, 0], head: [-20, 0, 0], hR: [-1.72, 3.5, 0.3], tip: [-0.7, 1, 0.2], hL: [1.7, 3.3, 0.2], jaw: 38,
        fL: [0.62, 0, 0.3, 18], fR: [-0.62, 0, -0.2, -24], look: 0, e: 'hit' },
      { t: 3.94, chest: [-18, 0, 0], jaw: 26 },
      { t: 4.2, hip: [0, -0.1, 0], hipR: [2, -6, 0], spine: [0, 2, 0], chest: [0, 4, 0], head: [-20, 2, 0], hR: [-1.45, 2.7, 0.6], tip: [-0.2, 1, 0.0], hL: [1.4, 2.4, -0.1], jaw: 14 },
      { t: 4.5, ...STANCE, e: 'stop' },
    ],
    events: [[0.3, 'thud'], [1.18, 'thud'], [2.26, 'thud'], [3.62, 'burst']],
  },
};
