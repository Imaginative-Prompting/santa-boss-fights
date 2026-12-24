// @clips boss
// He returns the bow (src/boss/courtesy.js). Slowly: he has not been asked to in a very long time. The staff stays planted.
const STAND = {
  hip: [0, -.06, 0], hipR: [2, -8, 0], spine: [4, 2, 0], chest: [8, 4, 0], head: [-8, 2, 0], jaw: 0,
  hR: [-1.12, 2.08, .55], tip: [0, 1, 0], edge: [0, 0, 1], slide: -.6, fistR: 1, clR: [0, 0], two: null,
  hL: [.98, 1.8, -.34], tipL: [0, 1, 0], edgeL: [0, 0, 1], fistL: .85, clL: [-.03, 0],
  fL: [.44, 0, .16, 12], fR: [-.46, 0, -.14, -16], look: 0,
};
export default {
  bow_return: {
    dur: 3.6,
    keys: [
      { t: 0, ...STAND, look: .6 },
      // he stops where he is and looks at you, a little longer than is comfortable
      { t: .5, hip: [0, .0, -.08], hipR: [-3, -4, 0], spine: [-2, 0, 0], chest: [-3, 2, 0], head: [6, 0, -5], hR: [-1.1, 2.14, .52], look: .8, e: 'stop' },
      { t: .95, hip: [0, .01, -.07], head: [4, 0, -6], look: .5 },
      // and then the whole mountain comes down
      { t: 1.75, hip: [0, -.14, -.42], hipR: [17, -2, 0], spine: [15, 0, 0], chest: [19, 1, 0], head: [20, 0, 0], hR: [-1.06, 1.94, .74], tip: [0, 1, 0], hL: [1.02, 1.46, -.12], clL: [-.08, .04], clR: [.05, .05], look: 0, e: 'stop' },
      { t: 2.3, hip: [0, -.16, -.44], hipR: [18, -2, 0], head: [25, 0, 0], hL: [1.02, 1.43, -.1], e: 'stop' },
      { t: 2.85, hip: [0, -.08, -.2], hipR: [8, -4, 0], spine: [8, 1, 0], chest: [10, 2, 0], head: [-10, 0, 0], hR: [-1.1, 2.04, .62], hL: [1.0, 1.66, -.24], look: .5 },
      { t: 3.6, ...STAND, look: .9, e: 'stop' } ],
    events: [[1.75, 'breath']],
  },
};
