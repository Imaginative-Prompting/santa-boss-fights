// @clips boss
// Phase 2: through the fire. Same clock as src/boss/moves/hearth.js. The gestures are those of the soot step (he has only
// one way of leaving), but he is away for longer and comes back walking: two strides out of the hearth, then the sweep.
import soot from './boss_soot.js';

const step = soot.soot_step, LATE = 0.8;
const key = (t) => step.keys.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
const at = (src, t, more) => ({ ...key(src), ...more, t });

export default {
  hearth_door: {
    dur: step.dur + LATE,
    keys: [
      at(0, 0), at(0.26, 0.26), at(0.42, 0.42), at(0.60, 0.60),
      // out of sight. He stoops under the arch ...
      at(0.90, 1.66, { hip: [0, -0.62, -0.1], hipR: [16, 24, 0], spine: [14, 8, 0], chest: [20, 14, 0], head: [-30, -26, 0], fL: [0.5, 0, 0.42, 12], fR: [-0.48, 0, -0.4, -8], e: undefined }),
      // ... one stride into the open, the staff going up over his left shoulder ...
      at(0.90, 1.96, { hip: [0.02, -0.42, 0.1], hipR: [10, 34, 0], fL: [0.56, 0, -0.3, 30], fR: [-0.46, 0, 0.5, 4], e: undefined }),
      // ... and from here on it is the sweep
      at(1.38, 1.38 + LATE), at(1.56, 1.56 + LATE), at(1.70, 1.70 + LATE), at(1.82, 1.82 + LATE), at(2.02, 2.02 + LATE), at(2.40, 2.40 + LATE), at(2.75, step.dur + LATE),
    ],
    events: [[0.26, 'nose'], [0.44, 'soot'], [1.80, 'thud'], [2.06, 'thud'], [1.40 + LATE, 'glint'], [1.60 + LATE, 'whoosh', { heavy: 1 }]],
  },
};
