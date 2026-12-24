// @clips boss
// Throwing: presents out of the sack, coal off the hook, glass that sings, the star from the top of the tree.
// Times match the moves of the same name in src/boss/moves/gifts.js.

// how he stands before and after (phase 1: staff planted, sack dragging; phase 2: hunched, prowling)
const P1 = { hip: [0, -.06, 0], hipR: [2, -8, 0], spine: [4, 2, 0], chest: [8, 4, 0], head: [-8, 2, 0], fL: [.44, 0, .16, 12], fR: [-.46, 0, -.14, -16], hR: [-1.12, 2.08, .55], tip: [0, 1, 0], slide: -.6, hL: [.98, 1.8, -.34], look: .6, jaw: 0, fistL: .8 };
const P2 = { hip: [0, -.26, .02], hipR: [10, -12, 0], spine: [10, 4, 0], chest: [17, 8, 0], head: [-22, 4, 0], fL: [.52, 0, .34, 14], fR: [-.54, 0, -.3, -22], hR: [-1.1, 2.0, .62], tip: [.45, 1, -.3], slide: 0, hL: [1.05, 1.75, -.3], look: .6, jaw: 0, fistL: .8 };

// one beat of the conductor's staff: up before it, down on it, up again
const beat = (t, side) => [
  { t: t - .17, hR: [-1.2, 3.35, .25], tip: [-.25 * side, 1, -.35], chest: [-4, -10 + 4 * side, 0], hip: [0, .02, -.08], jaw: 5, e: 'stop' },
  { t, hR: [-.85, 2.95, 1.1], tip: [.25 * side, .75, .9], chest: [12, 4 + 6 * side, 0], hip: [0, -.12, .08], jaw: 17, e: 'hit' },
];

export default {
  // The whole sack swung from behind him, low, and up in front: three presents leave it on the way.
  pj_gifts: {
    dur: 2.7,
    keys: [
      { t: 0, ...P1 },
      { t: .30, hip: [.10, -.16, -.10], hipR: [4, 12, 0], spine: [6, 10, 0], chest: [10, 18, 4], head: [-6, -22, 0], hL: [1.38, 1.62, -.80], hR: [-1.08, 2.10, .70] },
      { t: .64, hip: [.20, -.30, -.26], hipR: [6, 24, 0], spine: [8, 14, 0], chest: [13, 26, 8], head: [-6, -44, 0], hL: [1.30, 1.36, -1.22], e: 'stop' },
      { t: .86, hip: [.22, -.34, -.28], hL: [1.26, 1.30, -1.28], look: 0, e: 'stop' },
      { t: .96, hip: [.06, -.20, .02], hipR: [6, 6, 0], spine: [6, 2, 0], chest: [8, 4, 0], head: [-4, -8, 0], hL: [1.36, 1.72, .42], fL: [.47, .20, .30, 10] },
      { t: 1.06, hip: [-.08, -.08, .32], hipR: [5, -14, 0], spine: [0, -10, 0], chest: [-4, -20, -6], head: [0, 24, 0], hL: [.92, 3.22, 1.36], fL: [.43, 0, .64, 6], jaw: 14, e: 'hit' },
      { t: 1.24, hip: [-.10, -.02, .36], chest: [-9, -30, -8], hL: [.36, 4.08, .92] },
      { t: 1.42, hip: [-.07, -.06, .32], chest: [-3, -24, -5], hL: [.62, 3.62, 1.42] },
      { t: 1.66, hip: [-.04, -.12, .26], chest: [4, -16, -2], head: [-2, 14, 0], hL: [.98, 2.75, 1.25], look: .6, jaw: 4, e: 'stop' },
      { t: 2.10, hip: [0, -.10, .10], hipR: [3, -10, 0], spine: [4, 0, 0], chest: [8, 0, 0], hL: [1.16, 1.95, .35], fL: [.44, .10, .38, 9] },
      { ...P1, t: 2.7, e: 'stop' },
    ],
    events: [[.3, 'whoosh'], [1.04, 'throw']],
  },

  // Black parcel on the hook, over the shoulder, and it is gone: for people who drink cocoa in front of him.
  pj_coal: {
    dur: 2.0,
    keys: [
      { t: 0, ...P1 },
      { t: .18, hip: [.05, -.18, .02], hipR: [4, 12, 0], chest: [12, 14, 2], head: [-8, -14, 0], hR: [-.45, 2.15, 1.40], tip: [.80, -.10, .55], slide: -1.0 },
      { t: .32, hip: [-.02, -.08, -.10], hipR: [0, -6, 0], chest: [0, -6, -2], head: [-4, 6, 0], hR: [-1.45, 2.75, .95], tip: [-.30, .95, .45], slide: -.45 },
      { t: .46, hip: [-.08, .02, -.24], hipR: [-3, -22, 0], spine: [-4, -10, 0], chest: [-12, -24, -4], head: [2, 30, 0], hR: [-1.05, 3.62, -.42], tip: [-.35, .62, -.90], slide: .1, fR: [-.50, 0, -.42, -24], look: 0, e: 'stop' },
      { t: .54, hR: [-1.08, 3.70, -.48], tip: [-.35, .66, -.90], e: 'stop' },
      { t: .63, hip: [0, -.06, .10], hipR: [2, -4, 0], spine: [2, -2, 0], chest: [4, -4, -2], hR: [-1.05, 4.42, .50], tip: [-.20, 1, -.20], fL: [.44, .16, .34, 10] },
      { t: .72, hip: [.05, -.22, .34], hipR: [8, 12, 0], spine: [8, 8, 0], chest: [16, 12, 2], head: [-10, -8, 0], hR: [-.80, 3.72, 1.42], tip: [-.02, .72, 1], fL: [.44, 0, .52, 8], e: 'hit' },
      { t: .92, hip: [.05, -.26, .36], chest: [23, 16, 2], hR: [-.62, 2.55, 1.68], tip: [.12, .06, 1] },
      { t: 1.30, chest: [17, 10, 0], hR: [-.86, 2.25, 1.38], tip: [.05, .45, 1], look: .6, e: 'stop' },
      { ...P1, t: 2.0, e: 'stop' },
    ],
    events: [[.46, 'whoosh'], [.72, 'throw']],
  },

  // He lifts the sack, opens his mouth, and the ornaments come out one by one, each on its own note. Then he conducts.
  pj_volley: {
    dur: 5.4,
    keys: [
      { t: 0, ...P1 },
      { t: .42, hip: [.02, .02, -.10], hipR: [-2, 4, 0], spine: [-4, 4, 0], chest: [-10, 10, -4], head: [-14, 4, 0], hL: [1.42, 3.70, .34], jaw: 12, look: .2, e: 'stop' },
      { t: .90, hip: [.02, .05, -.12], hL: [1.40, 3.86, .30], jaw: 20 },
      { t: 1.40, hip: [0, .03, -.10], hL: [1.44, 3.74, .36], jaw: 14, e: 'stop' },
      ...beat(1.80, 1), ...beat(2.46, -1), ...beat(3.12, 1),
      { t: 3.26, hR: [-1.0, 3.2, .7], tip: [-.2, 1, .1], jaw: 10 },
      { t: 3.37, hR: [-.80, 2.95, 1.12], tip: [-.2, .75, .9], chest: [13, 0, 0], jaw: 18, e: 'hit' },
      ...beat(4.05, 1),
      { t: 4.45, hip: [0, -.14, .06], chest: [12, 4, 0], hL: [1.20, 2.40, .30], hR: [-1.05, 2.40, .80], tip: [0, 1, .3], jaw: 0, look: .6, e: 'stop' },
      { ...P1, t: 5.4, e: 'stop' },
    ],
    events: [[1.80, 'whoosh'], [2.46, 'whoosh'], [3.12, 'whoosh'], [3.37, 'whoosh'], [4.05, 'whoosh']],
  },

  // The crook goes up to the sky and something bright sits down on it.
  pj_star: {
    dur: 5.0,
    keys: [
      { t: 0, ...P2 },
      { t: .56, hip: [0, .06, -.06], hipR: [-4, -4, 0], spine: [-6, 0, 0], chest: [-16, -4, 0], head: [-30, 0, 0], hR: [-.78, 4.52, .12], tip: [.05, 1, -.10], slide: .3, hL: [1.15, 1.7, -.4], look: 0, jaw: 10, e: 'stop' },
      { t: .92, hip: [0, .08, -.08], hR: [-.78, 4.60, .10], e: 'stop' },
      { t: 1.16, hip: [-.16, -.24, -.18], hipR: [4, -30, 0], spine: [4, -14, 0], chest: [6, -34, 4], head: [-8, 50, 0], hR: [-1.55, 2.95, -.42], tip: [-1, .35, -.55], slide: .1, hL: [1.02, 1.75, .30], e: 'stop' },
      { t: 1.24, hR: [-1.56, 2.92, -.46], e: 'stop' },
      { t: 1.33, hip: [-.04, -.26, .10], hipR: [5, -8, 0], spine: [4, -2, 0], chest: [8, -8, 0], hR: [-1.45, 2.72, 1.15], tip: [-1, .22, .75], hL: [1.12, 1.70, 0], fL: [.51, .14, .48, 12] },
      { t: 1.42, hip: [.06, -.26, .30], hipR: [6, 12, 0], spine: [6, 7, 0], chest: [10, 14, 0], head: [-10, -20, 0], hR: [-.45, 2.62, 1.78], tip: [.20, .14, 1], hL: [1.22, 1.62, -.40], fL: [.50, 0, .60, 10], jaw: 20, e: 'hit' },
      { t: 1.66, chest: [12, 26, 0], hR: [.18, 2.70, 1.72], tip: [1, .18, .70], jaw: 6 },
      { t: 2.30, hip: [0, -.20, .10], hipR: [4, -6, 0], spine: [4, 0, 0], chest: [6, -4, 0], head: [-10, 4, 0], hR: [-1.05, 3.05, .92], tip: [0, 1, .40], look: .5, e: 'stop' },
      { t: 3.70, hR: [-1.02, 3.12, .98], hip: [0, -.16, .12], e: 'stop' },
      { t: 3.92, hip: [-.04, -.30, -.20], hipR: [2, -16, 0], chest: [-6, -18, 0], hR: [-1.15, 3.0, .30], tip: [-.1, 1, -.30], fR: [-.54, 0, -.52, -24], e: 'hit' },
      { t: 4.35, hip: [0, -.26, -.10], chest: [10, 0, 0], hR: [-1.30, 2.45, .80], tip: [.05, 1, .05], fR: [-.54, 0, -.42, -23], e: 'stop' },
      { ...P2, t: 5.0, e: 'stop' },
    ],
    events: [[.56, 'whoosh'], [1.36, 'throw'], [3.86, 'catch']],
  },

  // You sent it back. He has seen that before.
  pj_answer: {
    dur: 1.15,
    keys: [
      { t: 0, ...P1, hip: [-.06, -.10, -.06], chest: [4, -14, 0], hR: [-1.35, 2.50, .10], tip: [-.55, .8, -.45], slide: -.2 },
      { t: .18, hip: [-.12, -.18, -.16], hipR: [2, -24, 0], spine: [2, -10, 0], chest: [2, -30, 4], head: [-6, 36, 0], hR: [-1.55, 2.62, -.42], tip: [-.85, .55, -.75], look: 0, e: 'stop' },
      { t: .28, hip: [0, -.18, .10], hipR: [4, -4, 0], spine: [2, 0, 0], chest: [4, -4, 0], hR: [-1.62, 2.82, .92], tip: [-1, .42, .60] },
      { t: .34, hip: [.06, -.16, .24], hipR: [4, 10, 0], spine: [2, 8, 0], chest: [6, 16, 0], head: [-6, -18, 0], hR: [-.50, 2.66, 1.66], tip: [.10, .30, 1], jaw: 16, e: 'hit' },
      { t: .52, hip: [.08, -.14, .22], chest: [4, 30, 0], hR: [.20, 2.95, 1.62], tip: [1, .40, .75], jaw: 4 },
      { t: .80, hR: [-.75, 2.55, 1.30], tip: [.35, 1, .55], chest: [6, 12, 0] },
      { ...P1, t: 1.15, e: 'stop' },
    ],
    events: [[.22, 'whoosh'], [.34, 'impact', { at: 'tip' }]],
  },

  // Everybody gets one. The sack goes straight up and empties itself into the sky.
  pj_rain: {
    dur: 4.6,
    keys: [
      { t: 0, ...P2 },
      { t: .50, hip: [.10, -.52, .04], hipR: [16, 10, 0], spine: [14, 6, 0], chest: [24, 12, 4], head: [-20, -8, 0], hL: [1.10, .95, -.42], hR: [-1.10, 2.0, .80], tip: [0, 1, .15], slide: -.5, look: .2, e: 'stop' },
      { t: .72, hip: [.10, -.56, .02], hL: [1.08, .92, -.44], e: 'stop' },
      { t: .88, hip: [.08, -.26, .06], hipR: [4, 6, 0], spine: [2, 4, 0], chest: [4, 10, 0], hL: [1.42, 2.45, 1.40] },
      { t: 1.02, hip: [.04, .10, .06], hipR: [-4, 2, 0], spine: [-8, 2, 0], chest: [-18, 6, -4], head: [-24, 0, 0], hL: [1.12, 4.42, .62], jaw: 24, look: 0, e: 'hit' },
      { t: 1.35, hip: [.06, .06, .02], hL: [1.18, 4.24, .60], jaw: 16 },
      { t: 1.65, hip: [.02, .11, .05], hL: [1.10, 4.46, .62], jaw: 26 },
      { t: 2.05, hip: [.05, .06, .02], hL: [1.18, 4.28, .60], jaw: 18, e: 'stop' },
      { t: 2.60, hip: [0, -.20, .10], hipR: [8, -6, 0], spine: [8, 2, 0], chest: [12, 4, 0], head: [-18, 2, 0], hL: [1.35, 2.60, .80], hR: [-1.22, 2.02, .85], tip: [.05, 1, .10], jaw: 8, look: .6 },
      { t: 3.0, hL: [1.20, 2.05, .10], hR: [-1.20, 2.0, .78], tip: [.16, 1, .02], slide: -.5 },
      { ...P2, t: 3.5, hR: [-1.16, 2.0, .72], tip: [.22, 1, -.04], slide: -.5, e: 'stop' },
      { t: 4.6 },
    ],
    events: [[.5, 'whoosh'], [1.02, 'throw']],
  },
};
