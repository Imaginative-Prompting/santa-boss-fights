// @clips boss
// His own hall comes down on him. column_look: his blow has gone through a candy column, he hears it crack, looks up, and the arm
// comes up too late (plays from the snap, the top lands after about a second). column_down: it lands. Ends in the pose break_loop starts with.

// on one knee, all of his weight on the crozier (the same pose the broken stance uses)
const KNEEL = {
  hip: [-.05, -.9, -.06], hipR: [17, -8, -3], spine: [15, -2, -2], chest: [21, -5, -3], head: [-4, 3, 5], jaw: 9,
  hR: [-.78, 1.72, 1.14], tip: [.02, 1, .03], edge: [0, 0, 1], slide: -.30, fistR: 1, clR: [.1, .06], two: null,
  hL: [1.16, 1.12, .44], tipL: [.08, 1, .05], edgeL: [0, 0, 1], fistL: .85, clL: [-.09, .04],
  fL: [.48, 0, .74, 12], fR: [-.42, 0, -.92, -8, 58], look: 0,
};

export default {
  column_look: {
    dur: 1.0,
    keys: [
      // the blow is stopped dead by something harder than you: the shock runs up his arm
      { t: 0, hip: [0, -.2, .16], hipR: [10, 10, 2], spine: [9, 8, 2], chest: [15, 14, 3], head: [-6, -6, 0], jaw: 8,
        hR: [-.62, 2.2, 1.2], tip: [-.2, .75, .7], edge: [0, 0, 1], slide: -.1, fistR: 1, clR: [.02, .06], two: null,
        hL: [1.05, 1.8, -.1], tipL: [0, 1, 0], edgeL: [0, 0, 1], fistL: .85, clL: [-.03, 0],
        fL: [.46, 0, .52, 12], fR: [-.48, 0, -.34, -18, 14], look: 0 },
      { t: .1, hip: [.02, -.15, -.02], hipR: [2, -4, -2], spine: [0, -6, -2], chest: [-2, -14, -4], head: [4, -4, 4], jaw: 3,
        hR: [-1.15, 2.35, .86], tip: [-.45, 1, .15], slide: -.2, clR: [.12, -.04], hL: [1.18, 1.9, .0], fR: [-.48, 0, -.34, -18, 4] },
      // it cracks above him. He knows that sound
      { t: .27, hip: [.02, -.09, -.05], hipR: [0, -5, -1], spine: [-2, -3, -1], chest: [-5, -7, -2], head: [-13, -4, 2], jaw: 6,
        hR: [-1.2, 2.12, .7], tip: [-.22, 1, .06], slide: -.4, clR: [.02, 0], hL: [1.12, 1.76, .1], e: 'stop' },
      { t: .5, hip: [.03, -.07, -.12], hipR: [-4, -4, 0], spine: [-7, -1, 0], chest: [-14, -2, 0], head: [-34, -2, 2], jaw: 17,
        hR: [-1.24, 2.08, .6], tip: [-.14, 1, 0], slide: -.5, hL: [1.0, 2.1, .52], clL: [.02, .04] },
      // the arm goes up over his face, one step back
      { t: .62, hL: [1.02, 3.0, 1.08], clL: [.08, .08], head: [-33, 4, 5], chest: [-12, 6, 3] },
      { t: .74, hip: [-.05, -.24, -.3], hipR: [-7, 6, 3], spine: [-4, 6, 3], chest: [-7, 14, 6], head: [-24, 12, 9], jaw: 22,
        hR: [-1.34, 2.3, .28], tip: [-.35, 1, -.1], slide: -.4, clR: [.08, -.02],
        hL: [.34, 3.62, 1.02], fistL: .8, clL: [.13, .1],
        fR: [-.52, .16, -.72, -26, 14] },
      { t: 1.0, hip: [-.06, -.42, -.34], hipR: [2, 8, 4], spine: [6, 7, 4], chest: [9, 16, 7], head: [2, 18, 12], jaw: 12,
        hR: [-1.3, 2.18, .4], tip: [-.3, 1, -.05], hL: [.2, 3.42, .9], clL: [.17, .13], fR: [-.52, 0, -.96, -28, 10], e: 'stop' },
    ],
    events: [[.02, 'butt', { at: 'tip' }], [.3, 'gasp', { power: .7 }], [.86, 'step', { foot: 'R', weight: 1 }]],
  },

  column_down: {
    dur: 1.05,
    keys: [
      { t: 0, hip: [-.06, -.46, -.32], hipR: [4, 8, 4], spine: [8, 7, 4], chest: [12, 15, 7], head: [6, 16, 12], jaw: 14,
        hR: [-1.28, 2.14, .44], tip: [-.3, 1, -.05], edge: [0, 0, 1], slide: -.4, fistR: 1, clR: [.1, 0], two: null,
        hL: [.24, 3.34, .88], tipL: [0, 1, 0], edgeL: [0, 0, 1], fistL: .8, clL: [.16, .12],
        fL: [.46, 0, .56, 12], fR: [-.5, 0, -.94, -24, 14], look: 0 },
      // everything at once on neck and shoulders
      { t: .07, hip: [-.04, -.78, -.1], hipR: [22, 2, 0], spine: [24, 2, 1], chest: [37, 4, 2], head: [38, 4, 4], jaw: 34,
        hR: [-1.12, 1.5, 1.0], tip: [-.5, .8, .5], slide: -.3, clR: [-.12, .1],
        hL: [1.0, 1.75, .98], fistL: .6, clL: [-.14, .1], e: 'hit' },
      { t: .2, hip: [-.02, -.66, .02], hipR: [25, -3, -3], spine: [19, -3, -3], chest: [27, -6, -4], head: [20, -10, -5], jaw: 26,
        hR: [-1.0, 1.62, 1.14], tip: [-.25, 1, .3], hL: [1.3, 1.5, .6], fistL: .4, fL: [.5, .1, .66, 14, -6], fR: [-.46, 0, -.93, -16, 34] },
      // the leg goes, the crozier catches him
      { t: .38, hip: [-.07, -.98, -.02], hipR: [23, -9, -4], spine: [20, -4, -3], chest: [30, -7, -4], head: [30, 4, 6], jaw: 14,
        hR: [-.8, 1.62, 1.18], tip: [.03, 1, .06], slide: -.22, clR: [.14, .07], hL: [1.2, 1.0, .5], fistL: .7,
        fL: [.48, 0, .74, 12], fR: [-.42, 0, -.92, -8, 58], e: 'hit' },
      // he shakes it out of his beard
      { t: .54, hip: [-.05, -.93, -.05], hipR: [19, -8, -3], spine: [16, -2, -2], chest: [23, -5, -3], head: [16, 15, -7], jaw: 9, hL: [1.17, 1.08, .46] },
      { t: .67, head: [13, -16, 9], chest: [22, -8, -5], jaw: 11 },
      { t: .8, head: [8, 10, -4], chest: [22, -3, -2], jaw: 8 },
      { t: 1.05, ...KNEEL, e: 'stop' },
    ],
    events: [[.02, 'grunt', { power: 1 }], [.38, 'knee', { foot: 'R', weight: 1 }]],
  },
};
