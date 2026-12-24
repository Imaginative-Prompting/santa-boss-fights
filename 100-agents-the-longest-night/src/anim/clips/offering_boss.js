// @clips boss
// The cup in the snow. What he does when somebody has left one out for him (src/boss/offering.js drives these).
// The cup stands 1.5 m ahead of him, a little to his right; the crozier is left standing in the snow while he kneels.
const STAND = {
  hip: [0, -.06, 0], hipR: [2, -8, 0], spine: [4, 2, 0], chest: [8, 4, 0], head: [-8, 2, 0], jaw: 0,
  hR: [-1.12, 2.08, .55], tip: [0, 1, 0], edge: [0, 0, 1], slide: -.6, fistR: 1, clR: [0, 0], two: null,
  hL: [.98, 1.8, -.34], tipL: [0, 1, 0], edgeL: [0, 0, 1], fistL: .85, clL: [-.03, 0],
  fL: [.44, 0, .16, 12], fR: [-.46, 0, -.14, -16], look: 0,
};
const STAND2 = {
  ...STAND, hip: [0, -.26, .02], hipR: [10, -12, 0], spine: [10, 4, 0], chest: [17, 8, 0], head: [-22, 4, 0], jaw: 6,
  hR: [-1.1, 2.0, .62], tip: [.45, 1, -.3], slide: 0, hL: [1.05, 1.75, -.3],
  fL: [.52, 0, .34, 14], fR: [-.54, 0, -.3, -22],
};
const DOWN = { fL: [.5, 0, .62, 14], fR: [-.44, 0, -1.0, -8, 58], hL: [1.12, 1.08, .3], tipL: [.08, 1, .05], clL: [-.09, .04] };
const OPEN = { tip: [1, .1, .25], edge: [0, -1, .25] };            // the open hand comes down on the cup from above
const HOLD = { tip: [.35, 1, .1], edge: [.15, -.1, 1] };           // and holds it upright between finger and thumb

export default {
  // He has seen it. Nobody has ever left one out for him: he does not know what to do with his hands.
  offer_notice: {
    dur: 1.5,
    keys: [
      { t: 0, ...STAND, look: .4 },
      { t: .38, hip: [0, -.02, -.1], hipR: [-3, -4, 0], spine: [-2, 1, 0], chest: [-2, 2, 0], head: [6, -3, -4], hR: [-1.14, 2.12, .5], e: 'stop' },
      { t: .95, hip: [0, -.03, -.08], hipR: [-1, -4, 0], spine: [2, 1, 0], chest: [4, 2, 0], head: [16, -3, 7], jaw: 5 },
      { t: 1.5, ...STAND, head: [14, 0, 5], jaw: 0, e: 'stop' } ],
  },
  offer_drink: {
    dur: 9.0,
    keys: [
      { t: 0, ...STAND, head: [22, -4, 3] },
      { t: .6, chest: [12, 3, 0], head: [30, -6, 5], e: 'stop' },
      // the crozier goes into the snow, and the hand lets go of it
      { t: .95, hip: [0, -.02, 0], hR: [-1.14, 2.34, .58], chest: [6, 2, 0], head: [14, -14, 2], clR: [.1, .02], e: 'stop' },
      { t: 1.14, hip: [0, -.12, .02], hR: [-1.15, 1.99, .6], chest: [13, 4, 0], clR: [-.02, .04], e: 'hit' },
      { t: 1.4, e: 'stop' },
      { t: 1.62, hR: [-1.16, 2.02, .66], fistR: .1, head: [26, -4, 4] },
      { t: 1.9, hip: [0, -.2, .02], hR: [-1.0, 1.9, .95], ...OPEN, fistR: 0, slide: 0, clR: [0, .04], fR: [-.46, .1, -.6, -12, 24] },
      // down on one knee, slowly, like the old man he is
      { t: 2.75, ...DOWN, hip: [-.04, -.98, .04], hipR: [24, -6, -2], spine: [20, -2, -2], chest: [22, -6, -3], head: [12, 0, 4], hR: [-.46, .86, 1.5], fistR: .05, clR: [.02, .1] },
      { t: 3.2, hip: [-.03, -1.06, .12], hipR: [31, -6, -2], spine: [23, -2, -2], chest: [27, -8, -3], head: [6, 2, 4], hR: [-.27, .3, 1.55], fistR: .1, clR: [0, .14], e: 'stop' },
      { t: 3.42, fistR: .55 },
      // up to his face. It is very small. He looks into it for a while
      { t: 4.2, hip: [-.05, -.93, -.04], hipR: [14, -6, -2], spine: [11, -2, -1], chest: [14, -3, -2], head: [22, -5, 3], hR: [-.26, 2.0, 1.24], ...HOLD, clR: [.06, .06], jaw: 0 },
      { t: 4.85, head: [25, -6, 6], hR: [-.25, 2.03, 1.22], chest: [12, -3, -2], e: 'stop' },
      // and drinks
      { t: 5.4, hipR: [9, -6, -1], spine: [5, -1, -1], chest: [2, -2, -1], head: [-22, -3, 2], hR: [-.13, 2.57, .86], tip: [.3, .8, -.55], jaw: 12, clR: [.12, .04] },
      { t: 6.3, hipR: [7, -6, -1], spine: [2, -1, -1], chest: [-4, -2, -1], head: [-33, -3, 2], hR: [-.12, 2.72, .72], tip: [.3, .6, -.8], jaw: 15, e: 'stop' },
      { t: 6.75, hipR: [14, -6, -2], spine: [10, -2, -1], chest: [12, -3, -2], head: [4, -3, 3], hR: [-.24, 2.02, 1.18], ...HOLD, jaw: 10, clR: [.02, .06] },
      { t: 7.2, chest: [17, -3, -2], head: [16, -4, 5], jaw: 2, e: 'stop' },
      // puts it back exactly where it stood
      { t: 7.75, hip: [-.03, -1.05, .12], hipR: [30, -6, -2], spine: [22, -2, -2], chest: [26, -8, -3], head: [8, 2, 4], hR: [-.27, .31, 1.54], ...OPEN, fistR: .5, clR: [0, .14], e: 'stop' },
      { t: 7.95, fistR: 0 },
      { t: 8.4, hip: [.04, -.5, .1], hipR: [18, -8, 0], spine: [11, 0, 0], chest: [13, 2, 0], head: [2, -10, 0], hR: [-1.02, 1.55, .82], tip: [0, 1, 0], edge: [0, 0, 1], fistR: 0, clR: [0, .06], fR: [-.46, .1, -.5, -12, 30], hL: [1.1, 1.5, .1] },
      { t: 8.7, hip: [0, -.14, .02], hipR: [4, -8, 0], spine: [5, 2, 0], chest: [9, 4, 0], hR: [-1.15, 2.0, .6], slide: -.6, fistR: 1, fL: [.46, 0, .2, 12], fR: [-.46, 0, -.14, -16, 0], hL: [.98, 1.8, -.3] },
      { t: 9.0, ...STAND, look: .5, e: 'stop' } ],
    events: [[1.14, 'plant'], [1.66, 'letgo'], [2.8, 'knee'], [3.42, 'grab'], [5.35, 'sip'], [6.9, 'breath'], [7.8, 'set'], [8.68, 'take']],
  },
  // He remembers what happened the last time.
  offer_crush: {
    dur: 2.2,
    keys: [
      { t: 0, ...STAND, head: [22, -4, 3] },
      { t: .7, chest: [14, 3, 0], head: [30, -4, 0], e: 'stop' },
      { t: 1.12, hip: [0, 0, -.06], hipR: [-4, -12, 0], spine: [-2, -2, 0], chest: [-4, -10, 2], head: [18, 6, 0], hR: [-.62, 2.78, .98], tip: [-.12, 1, -.2], clR: [.16, .04], e: 'stop' },
      { t: 1.28, hip: [0, -.2, .14], hipR: [12, 2, 0], spine: [10, 2, 0], chest: [18, 6, 0], head: [12, -4, 0], hR: [-.34, 2.02, 1.36], tip: [-.05, 1, -.06], slide: -.55, clR: [-.04, .1], e: 'hit' },
      { t: 1.62, chest: [16, 6, 0], head: [-12, -2, 0], e: 'stop' },
      { t: 2.2, ...STAND, look: .8, e: 'stop' } ],
    events: [[1.28, 'smash']],
  },
  // Phase 2: it boils away before he can touch it, and he sees that it does.
  offer_boil: {
    dur: 3.0,
    keys: [
      { t: 0, ...STAND2, head: [10, 0, 4] },
      { t: .7, hip: [0, -.5, .16], hipR: [20, -8, 0], spine: [16, 2, 0], chest: [24, 4, 0], head: [2, -2, 6], jaw: 3, hL: [1.0, 1.4, .3], e: 'stop' },
      { t: 1.5, hip: [0, -.54, .18], chest: [26, 4, 0], head: [6, -3, 9], jaw: 8 },
      { t: 2.1, hip: [0, -.4, .02], hipR: [8, -10, 0], spine: [8, 3, 0], chest: [10, 6, 0], head: [22, 2, 0], jaw: 0, e: 'stop' },
      { t: 2.45, hip: [0, -.2, -.1], hipR: [-4, -12, 0], spine: [-6, 4, 0], chest: [-14, 8, 0], head: [-30, 4, 0], jaw: 26, hR: [-1.4, 2.4, .3], hL: [1.4, 2.2, -.1], clR: [.12, 0], clL: [.1, 0] },
      { t: 3.0, ...STAND2, look: .8, e: 'stop' } ],
    events: [[.75, 'boil'], [2.3, 'roar']],
  },
  // The blow that would have killed you stops a hand's width from your face.
  offer_spare: {
    dur: 2.5,
    keys: [
      { t: 0, ...STAND, hip: [0, -.2, .2], hipR: [12, 4, 0], spine: [8, 4, 0], chest: [14, 10, 0], head: [-6, -8, 0], hR: [-.42, 1.95, 1.5], tip: [.06, -.22, 1], slide: 0, fL: [.46, 0, .5, 10], fR: [-.5, 0, -.42, -20], look: .8, e: 'stop' },
      { t: .5, hR: [-.43, 1.97, 1.48], chest: [13, 10, 0], e: 'stop' },
      { t: 1.15, hR: [-.41, 1.94, 1.5], chest: [15, 10, 0], head: [2, -6, 5], e: 'stop' },
      { t: 1.8, hip: [0, -.12, .05], hipR: [3, -6, 0], spine: [4, 1, 0], chest: [6, 2, 0], head: [-2, 0, 3], hR: [-1.05, 2.3, .8], tip: [-.1, 1, .25], slide: -.3, fL: [.45, 0, .3, 12], fR: [-.47, 0, -.24, -16] },
      { t: 2.5, ...STAND, look: .8, e: 'stop' } ],
    events: [[0, 'stop'], [2.0, 'cancel']],
  },
};
