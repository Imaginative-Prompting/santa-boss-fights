// @clips player
// The knight's bow before the first blow (src/boss/courtesy.js): blade to the face, blade aside, hand to the heart.
const FREE = { hip: [0, -.05, 0], hipR: [2, -8, 0], spine: [3, 2, 0], chest: [3, 4, 0], head: [0, 2, 0], look: .7,
  hR: [-.34, .92, .16], tip: [-.35, -.62, .7], fistR: 1, two: null, hL: [.32, .94, .12], fistL: .4, fL: [.13, 0, .1, 8, 0], fR: [-.15, 0, -.12, -24, 0] };
export default {
  bow: {
    dur: 2.15,
    keys: [
      { t: 0, ...FREE },
      { t: .22, hip: [0, -.03, 0], hR: [-.36, 1.02, .34], tip: [-.35, .55, .75], fR: [-.13, .05, -.06, -14, 8] },
      { t: .46, hip: [0, -.02, 0], hipR: [0, 0, 0], spine: [0, 0, 0], chest: [-3, 0, 0], head: [2, 0, 0], look: .3, hR: [-.05, 1.24, .33], tip: [0, 1, .05], edge: [0, 0, 1], hL: [.31, .92, .06], fL: [.1, 0, .04, 8, 0], fR: [-.1, 0, .0, -12, 0], e: 'stop' },
      { t: .72, chest: [-4, 0, 0], hR: [-.05, 1.25, .32], e: 'stop' },
      { t: .98, hR: [-.4, 1.12, .3], tip: [-.55, .35, .75], edge: [-.5, 0, .6], hL: [.24, 1.12, .28], fistL: .25, look: 0, fR: [-.11, .04, -.12, -16, 6] },
      { t: 1.24, hip: [0, -.07, -.11], hipR: [13, 0, 0], spine: [13, 0, 0], chest: [18, 0, 0], head: [20, 0, 0], hR: [-.52, .84, .2], tip: [-.62, -.45, .5], hL: [.07, 1.07, .36], fL: [.1, 0, .08, 8, 0], fR: [-.11, 0, -.2, -18, 0], e: 'stop' },
      { t: 1.66, hip: [0, -.08, -.12], hipR: [14, 0, 0], head: [23, 0, 0], e: 'stop' },
      { t: 2.15, ...FREE, e: 'stop' } ],
    events: [[.98, 'whoosh'], [1.75, 'cancel']],
  },
};
