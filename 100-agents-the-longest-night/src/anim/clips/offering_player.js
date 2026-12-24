// @clips player
// Setting your cup down in the snow for him. Down on one knee, the sword point out of the way, up again.
const FREE = { hip: [0, -.05, 0], hipR: [2, -8, 0], spine: [3, 2, 0], chest: [3, 4, 0], head: [0, 2, 0], look: .7,
  hR: [-.34, .92, .16], tip: [-.35, -.62, .7], fistR: 1, two: null, hL: [.32, .94, .12], fistL: .4, fL: [.13, 0, .1, 8, 0], fR: [-.15, 0, -.12, -24, 0] };
export default {
  offer: {
    dur: 1.35,
    keys: [
      { t: 0, ...FREE },
      { t: .2, hip: [0, -.16, .02], chest: [10, 12, 0], head: [16, 10, 0], look: 0, hL: [.24, .92, .02], fistL: .9, fR: [-.15, 0, -.3, -20, 24] },
      { t: .56, hip: [0, -.46, .04], hipR: [18, 12, 4], spine: [14, 6, 0], chest: [18, 10, 6], head: [10, 24, 0], hL: [.42, .36, .46], hR: [-.4, .62, -.02], tip: [-.55, -.18, -.8], fL: [.15, 0, .3, 8, 0], fR: [-.15, 0, -.44, -10, 52] },
      { t: .76, hip: [0, -.5, .06], hipR: [21, 14, 6], hL: [.64, .24, .43], e: 'stop' },
      { t: .88, fistL: 0 },
      { t: 1.02, hip: [0, -.42, .03], hL: [.42, .5, .4], head: [-4, 12, 0], look: .4 },
      { t: 1.35, ...FREE, fL: [.13, 0, .16, 8, 0], fR: [-.15, 0, -.1, -24, 0], e: 'stop' } ],
    events: [[.8, 'place'], [1.1, 'cancel']],
  },
};
