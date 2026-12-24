// @clips boss
// He kneels in the snow with his back to the gate and writes. Then he hears you.
const kneel = {
  hip: [0, -1.04, -.05], hipR: [16, 0, 0], spine: [18, 0, 0], chest: [24, -6, 0], head: [16, -4, 3],
  fL: [.44, 0, -.80, 6, 62], fR: [-.46, 0, -.74, -8, 62], kL: [.18, -1, 1], kR: [-.18, -1, 1],
  hL: [.86, .86, .86], fistL: .35, hR: [-.12, .40, 1.40], tip: [-.35, 1, -.45], fistR: .9, clR: [.04, .10], clL: [0, .04], look: 0, jaw: 0,
};
const stand = {
  hip: [0, -.06, 0], hipR: [2, 8, 0], spine: [3, 0, 0], chest: [6, 4, 0], head: [4, -6, 0],
  fL: [.50, 0, .22, 12], fR: [-.50, 0, -.22, -18], kL: null, kR: null,
  hL: [1.02, 1.92, .34], fistL: 1, hR: [-1.10, 2.12, .62], tip: [-.04, 1, .05], fistR: 1, clR: [0, 0], clL: [0, 0], slide: -.6,
};

// Where his fist is while he writes, in his own space. The intro moves it along the line, so that pen and ink agree.
export const pen = { x: -.42, y: .52, z: 1.14 };

export default {
  // breathing, and small strokes of the pen
  introWrite: {
    dur: 4.0, loop: true,
    fn: (t) => {
      const b = Math.sin(t * Math.PI / 2), c = Math.sin(t * Math.PI + .8);
      return { ...kneel, hip: [0, -1.04 + .012 * b, -.05], chest: [24 - 1.3 * b, -6 + .8 * c, 0], head: [16 + 1.2 * c, -5 + 12 * (pen.x + .42), 3 - b],
        hR: [pen.x, pen.y, pen.z], hL: [.86, .86 + .012 * b, .86] };
    },
  },
  // the pen lifts. Nothing moves. Then the head comes up, and round.
  introStop: {
    dur: 5.0, loop: false,
    keys: [
      { t: 0, ...kneel, hR: [-.74, .52, 1.14] },
      { t: .22, hR: [-.74, .70, 1.10], e: 'stop' },
      { t: 1.0, chest: [23, -6, 0] },
      { t: 1.9, head: [-4, -4, 0], chest: [15, -8, 0], spine: [14, -2, 0], hR: [-.66, .82, 1.10], e: 'stop' },
      { t: 2.3 },
      { t: 3.4, head: [0, 33, -7], chest: [10, 20, 0], spine: [11, 10, 0], hipR: [14, 4, 0], hR: [-.52, .88, 1.08], hL: [.92, 1.02, .72], e: 'stop' },
      { t: 5.0, head: [3, 38, -9], chest: [11, 22, 0] },
    ],
    events: [[.2, 'pen'], [2.4, 'neck']],
  },
  // He takes the crozier that stands beside him, and gets up. It takes a while; there is a lot of him.
  // (his half turn is done by the intro itself: yaw follows the feet keyed here)
  introRise: {
    dur: 6.6, loop: false,
    keys: [
      { t: 0, ...kneel, hip: [0, -1.0, -.02], hipR: [12, 2, 0], spine: [12, 6, 0], chest: [12, 14, 0], head: [6, 22, -6],
        hR: [-1.24, 1.42, .52], tip: [0, 1, .02], slide: 0, fistR: .6, hL: [.80, 1.02, .66], fistL: .4 },
      { t: .5, hR: [-1.22, 1.44, .52], fistR: 1, clR: [.12, .05], e: 'stop' },
      { t: .9, hip: [.04, -.98, .06], chest: [20, 4, 3], head: [16, 10, 0], hL: [.62, 1.0, .74] },
      // the left foot comes forward and takes the weight
      { t: 1.35, hip: [.10, -.92, .10], fL: [.52, .22, -.10, 8, 10], hipR: [20, -2, 0], hR: [-1.12, 1.58, .62] },
      { t: 1.7, hip: [.12, -.86, .16], fL: [.54, 0, .52, 10, 0], hL: [.66, 1.34, .82], kL: [.2, .1, 1], e: 'stop' },
      { t: 2.5, hip: [.10, -.46, .16], hipR: [26, -6, 0], spine: [18, 2, 0], chest: [22, 0, 2], head: [16, 0, 0], hR: [-1.12, 1.92, .66], slide: -.35,
        fR: [-.50, .16, -.40, -10, 30], kR: [-.2, .1, 1], hL: [.92, 1.52, .70] },
      { t: 2.9, fR: [-.54, 0, -.04, -16, 0], hip: [0, -.36, .06] },
      // turning, step by step
      { t: 3.1, fL: [.54, .20, .16, 16, 0], hip: [-.10, -.26, .02], hipR: [18, 6, 0], chest: [18, 6, 0], head: [10, 14, 0], hR: [-1.14, 2.0, .64], slide: -.55 },
      { t: 3.32, fL: [.52, 0, .24, 12, 0], hip: [.02, -.22, .02] },
      { t: 3.55, fR: [-.52, .16, -.12, -16, 0], hip: [.10, -.16, 0], hL: [1.04, 1.8, .4], fistL: 1 },
      { t: 3.8, ...stand, hip: [0, -.12, 0], hipR: [10, 6, 0], spine: [8, 0, 0], chest: [12, 4, 0], head: [10, -6, 0], e: 'auto' },
      // full height: the whole mountain unrolls, but his eyes stay on you
      { t: 4.42, hip: [0, .06, -.04], hipR: [-2, 4, 0], spine: [-3, 0, 0], chest: [-7, -4, 0], head: [15, 4, 0], hR: [-1.06, 2.92, .50], tip: [-.06, 1, -.06], clR: [.16, 0], hL: [1.22, 1.96, .10], e: 'stop' },
      { t: 5.1, hR: [-1.06, 3.0, .50], chest: [-10, -4, 0], head: [13, 5, 0] },
      // and the crozier goes into the ground (5.25)
      { t: 5.25, hip: [0, -.20, .08], hipR: [8, 6, 0], spine: [6, 0, 0], chest: [14, 4, 0], head: [8, -4, 0], hR: [-1.10, 2.02, .66], tip: [-.02, 1, .03], clR: [0, 0], hL: [1.10, 1.84, .30], e: 'hit' },
      { t: 5.6, hip: [0, -.14, .05], chest: [10, 4, 0] },
      { t: 6.6, ...stand, e: 'stop' },
    ],
    events: [[.45, 'grip'], [1.7, 'step', { foot: 'L' }], [2.9, 'step', { foot: 'R' }], [3.32, 'step', { foot: 'L' }], [3.8, 'step', { foot: 'R' }], [5.25, 'plant']],
  },
};
