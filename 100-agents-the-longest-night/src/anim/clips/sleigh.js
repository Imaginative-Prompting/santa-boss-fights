// @clips boss
// THE WILD HUNT: he drags himself upright, whistles through two fingers, throws the crozier up like a conductor,
// and brings it down on every beat towards the place his team comes from. sl_broken: the beat hits back.
const STAND = { fL: [0.52, 0, 0.34, 14], fR: [-0.54, 0, -0.3, -22] };
export default {
  sl_hunt: {
    dur: 9.7, loop: false,
    keys: [
      { t: 0, hip: [0, -0.26, 0.02], hipR: [10, -12, 0], spine: [10, 4, 0], chest: [17, 8, 0], head: [-22, 4, 0], ...STAND, hR: [-1.1, 2.0, 0.62], tip: [0.45, 1, -0.3], slide: 0, hL: [1.05, 1.75, -0.3], look: 0.5 },
      // two steps back, the staff planted, the head thrown back: he calls them by their old names, and it comes out as a whistle
      { t: 0.22, hip: [0, -0.2, -0.1], fR: [-0.56, 0.3, -0.7, -24], hR: [-1.12, 2.05, 0.68], tip: [0.36, 1, -0.24], slide: -0.15 },
      { t: 0.42, hip: [0, -0.08, -0.14], hipR: [0, -6, 0], spine: [-6, 2, 0], chest: [-12, 4, 0], head: [-34, 4, 0], fR: [-0.56, 0, -0.86, -24], hL: [1.45, 1.95, -0.55], clL: [0.05, -0.1], hR: [-1.15, 2.15, 0.72], tip: [0.16, 1, -0.12], slide: -0.4, jaw: 13, look: 0, e: 'stop' },
      { t: 0.84, hip: [0, -0.04, -0.14], chest: [-15, 2, 0], head: [-38, 2, 0], hL: [1.5, 2.05, -0.5], jaw: 15 },
      // the crozier goes up with the whole body behind it
      { t: 0.98, hip: [0, 0.04, -0.05], hipR: [-3, -8, 0], chest: [-14, -2, 0], head: [-26, 4, 0], hR: [-1.35, 3.5, 0.75], tip: [0.12, 1, -0.1] },
      { t: 1.14, hip: [0, 0.1, 0], hipR: [-6, -10, 0], spine: [-8, -4, 0], chest: [-15, -8, 0], head: [-20, 6, 0], hR: [-0.95, 4.75, 0.35], tip: [0.12, 1, -0.12], slide: -0.3, hL: [1.62, 2.35, 0.0], clR: [0.2, 0], jaw: 4, e: 'hit' },
      { t: 1.9, hip: [0, 0.06, 0], chest: [-12, 0, 0], hR: [-0.85, 4.65, 0.4], tip: [0.02, 1, -0.05], hL: [1.66, 2.45, 0.1], jaw: 0 },
      // beat one: straight over his shoulder, they come from behind him
      { t: 2.3, hip: [0, -0.16, 0.18], hipR: [8, 10, 0], spine: [8, 6, 0], chest: [16, 14, 0], head: [-12, -4, 0], hR: [-0.75, 3.1, 1.55], tip: [0.1, 0.34, 1], slide: 0.1, hL: [1.35, 1.9, -0.6], clR: [0, 0.12], e: 'hit' },
      { t: 2.95, hip: [0, -0.12, 0.16], chest: [13, 11, 0], hR: [-0.78, 3.05, 1.5] },
      // gathers the second pass with a wide arc to his right
      { t: 3.45, hip: [-0.06, 0, 0], hipR: [0, -22, 0], spine: [-2, -10, 0], chest: [-6, -22, -4], head: [-10, 24, 0], hR: [-1.75, 3.5, -0.2], tip: [-0.7, 0.8, -0.3], slide: -0.1, hL: [1.45, 2.2, 0.5], look: 0.7, e: 'stop' },
      { t: 4.15, hR: [-1.7, 3.75, -0.15], tip: [-0.6, 0.9, -0.2] },
      { t: 4.33, hipR: [5, 2, 0], chest: [6, 8, 0], hR: [-0.6, 3.4, 1.62], tip: [0.05, 0.75, 0.75] },
      { t: 4.5, hip: [0.08, -0.2, 0.16], hipR: [8, 20, 0], spine: [6, 10, 0], chest: [12, 26, 4], head: [-12, -18, 0], hR: [0.35, 3.0, 1.62], tip: [0.75, 0.3, 0.7], slide: 0.15, hL: [1.6, 2.3, -0.5], e: 'hit' },
      { t: 5.2, hR: [0.25, 2.95, 1.6], chest: [10, 22, 3] },
      // both arms up and out: two teams at once
      { t: 5.75, hip: [0, 0.12, -0.04], hipR: [-8, 0, 0], spine: [-8, 0, 0], chest: [-18, 0, 0], head: [-14, 0, 0], hR: [-1.72, 4.1, 0.3], tip: [-0.55, 1, -0.05], slide: -0.35, hL: [1.86, 3.5, 0.3], clR: [0.2, 0], clL: [0.2, 0], look: 0.6, e: 'stop' },
      { t: 6.55, hip: [0, 0.14, -0.06], chest: [-20, 0, 0], hR: [-1.7, 4.2, 0.2], hL: [1.84, 3.62, 0.2] },
      // and crosses them in front of his chest
      { t: 6.88, hip: [0, 0, 0.1], hipR: [4, 0, 0], spine: [2, 0, 0], chest: [2, 0, 0], hR: [-1.0, 3.55, 1.25], tip: [0.35, 0.85, 0.5], slide: -0.2, hL: [1.35, 2.9, 1.15], clR: [0.1, 0.05], clL: [0.1, 0.05] },
      { t: 7.2, hip: [0, -0.24, 0.2], hipR: [12, 0, 0], spine: [10, 0, 0], chest: [24, 0, 0], head: [-20, 0, 0], hR: [0.3, 2.9, 1.45], tip: [0.95, 0.35, 0.35], slide: 0, hL: [0.55, 2.35, 1.45], clR: [0, 0.1], clL: [0, 0.1], e: 'hit' },
      { t: 8.2, hip: [0, -0.2, 0.18], chest: [20, 2, 0], hR: [0.2, 2.85, 1.4] },
      // spent: he leans on the staff and breathes
      { t: 8.75, hip: [0, -0.42, 0.16], hipR: [14, -8, 0], spine: [14, 2, 0], chest: [26, 4, 0], head: [6, 0, 0], hR: [-0.8, 2.15, 1.05], tip: [0.05, 1, -0.05], slide: -0.55, hL: [0.98, 1.6, 0.2], look: 0.1 },
      { t: 9.2, hip: [0, -0.38, 0.14], chest: [22, 4, 0], head: [2, 2, 0] },
      { t: 9.7, hip: [0, -0.26, 0.02], hipR: [10, -12, 0], spine: [10, 4, 0], chest: [17, 8, 0], head: [-22, 4, 0], ...STAND, hR: [-1.1, 2.0, 0.62], tip: [0.45, 1, -0.3], slide: 0, hL: [1.05, 1.75, -0.3], look: 0.6, e: 'stop' },
    ],
    events: [[0.42, 'whistle'], [1.14, 'whoosh'], [2.3, 'whoosh'], [4.5, 'whoosh'], [7.2, 'whoosh']],
  },
  // runs to his right instead of his left
  sl_hunt_r: {
    dur: 9.7, loop: false,
    keys: [
      { t: 0, hip: [0, -0.26, 0.02], hipR: [10, -12, 0], spine: [10, 4, 0], chest: [17, 8, 0], head: [-22, 4, 0], ...STAND, hR: [-1.1, 2.0, 0.62], tip: [0.45, 1, -0.3], slide: 0, hL: [1.05, 1.75, -0.3], look: 0.5 },
      // two steps back, the staff planted, the head thrown back: he calls them by their old names, and it comes out as a whistle
      { t: 0.22, hip: [0, -0.2, -0.1], fR: [-0.56, 0.3, -0.7, -24], hR: [-1.12, 2.05, 0.68], tip: [0.36, 1, -0.24], slide: -0.15 },
      { t: 0.42, hip: [0, -0.08, -0.14], hipR: [0, -6, 0], spine: [-6, 2, 0], chest: [-12, 4, 0], head: [-34, 4, 0], fR: [-0.56, 0, -0.86, -24], hL: [1.45, 1.95, -0.55], clL: [0.05, -0.1], hR: [-1.15, 2.15, 0.72], tip: [0.16, 1, -0.12], slide: -0.4, jaw: 13, look: 0, e: 'stop' },
      { t: 0.84, hip: [0, -0.04, -0.14], chest: [-15, 2, 0], head: [-38, 2, 0], hL: [1.5, 2.05, -0.5], jaw: 15 },
      // the crozier goes up with the whole body behind it
      { t: 0.98, hip: [0, 0.04, -0.05], hipR: [-3, -8, 0], chest: [-14, -2, 0], head: [-26, 4, 0], hR: [-1.35, 3.5, 0.75], tip: [0.12, 1, -0.1] },
      { t: 1.14, hip: [0, 0.1, 0], hipR: [-6, -10, 0], spine: [-8, -4, 0], chest: [-15, -8, 0], head: [-20, 6, 0], hR: [-0.95, 4.75, 0.35], tip: [0.12, 1, -0.12], slide: -0.3, hL: [1.62, 2.35, 0.0], clR: [0.2, 0], jaw: 4, e: 'hit' },
      { t: 1.9, hip: [0, 0.06, 0], chest: [-12, 0, 0], hR: [-0.85, 4.65, 0.4], tip: [0.02, 1, -0.05], hL: [1.66, 2.45, 0.1], jaw: 0 },
      // beat one: straight over his shoulder, they come from behind him
      { t: 2.3, hip: [0, -0.16, 0.18], hipR: [8, 10, 0], spine: [8, 6, 0], chest: [16, 14, 0], head: [-12, -4, 0], hR: [-0.75, 3.1, 1.55], tip: [0.1, 0.34, 1], slide: 0.1, hL: [1.35, 1.9, -0.6], clR: [0, 0.12], e: 'hit' },
      { t: 2.95, hip: [0, -0.12, 0.16], chest: [13, 11, 0], hR: [-0.78, 3.05, 1.5] },
      // the second pass runs the other way: he gathers it across his chest and throws it out with the back of the hand
      { t: 3.45, hip: [0.06, -0.04, 0.06], hipR: [2, 22, 0], spine: [0, 10, 0], chest: [4, 24, 4], head: [-12, -20, 0], hR: [0.3, 3.05, 1.45], tip: [0.62, 0.95, 0.1], slide: -0.1, hL: [1.5, 2.1, -0.3], look: 0.7, e: 'stop' },
      { t: 4.15, chest: [2, 28, 4], hR: [0.36, 3.2, 1.4], tip: [0.66, 0.95, 0.02] },
      { t: 4.34, hipR: [6, -4, 0], chest: [8, 0, 0], hR: [-0.75, 3.35, 1.6], tip: [0.05, 0.75, 0.75] },
      { t: 4.52, hip: [-0.08, -0.2, 0.12], hipR: [8, -22, 0], spine: [6, -10, 0], chest: [10, -24, -4], head: [-12, 22, 0], hR: [-1.95, 3.1, 0.75], tip: [-0.95, 0.3, 0.45], slide: 0.15, hL: [1.35, 2.2, 0.2], e: 'hit' },
      { t: 5.2, hR: [-1.9, 3.02, 0.78], chest: [8, -20, -3] },
      // both arms up and out: two teams at once
      { t: 5.75, hip: [0, 0.12, -0.04], hipR: [-8, 0, 0], spine: [-8, 0, 0], chest: [-18, 0, 0], head: [-14, 0, 0], hR: [-1.72, 4.1, 0.3], tip: [-0.55, 1, -0.05], slide: -0.35, hL: [1.86, 3.5, 0.3], clR: [0.2, 0], clL: [0.2, 0], look: 0.6, e: 'stop' },
      { t: 6.55, hip: [0, 0.14, -0.06], chest: [-20, 0, 0], hR: [-1.7, 4.2, 0.2], hL: [1.84, 3.62, 0.2] },
      // and crosses them in front of his chest
      { t: 6.88, hip: [0, 0, 0.1], hipR: [4, 0, 0], spine: [2, 0, 0], chest: [2, 0, 0], hR: [-1.0, 3.55, 1.25], tip: [0.35, 0.85, 0.5], slide: -0.2, hL: [1.35, 2.9, 1.15], clR: [0.1, 0.05], clL: [0.1, 0.05] },
      { t: 7.2, hip: [0, -0.24, 0.2], hipR: [12, 0, 0], spine: [10, 0, 0], chest: [24, 0, 0], head: [-20, 0, 0], hR: [0.3, 2.9, 1.45], tip: [0.95, 0.35, 0.35], slide: 0, hL: [0.55, 2.35, 1.45], clR: [0, 0.1], clL: [0, 0.1], e: 'hit' },
      { t: 8.2, hip: [0, -0.2, 0.18], chest: [20, 2, 0], hR: [0.2, 2.85, 1.4] },
      // spent: he leans on the staff and breathes
      { t: 8.75, hip: [0, -0.42, 0.16], hipR: [14, -8, 0], spine: [14, 2, 0], chest: [26, 4, 0], head: [6, 0, 0], hR: [-0.8, 2.15, 1.05], tip: [0.05, 1, -0.05], slide: -0.55, hL: [0.98, 1.6, 0.2], look: 0.1 },
      { t: 9.2, hip: [0, -0.38, 0.14], chest: [22, 4, 0], head: [2, 2, 0] },
      { t: 9.7, hip: [0, -0.26, 0.02], hipR: [10, -12, 0], spine: [10, 4, 0], chest: [17, 8, 0], head: [-22, 4, 0], ...STAND, hR: [-1.1, 2.0, 0.62], tip: [0.45, 1, -0.3], slide: 0, hL: [1.05, 1.75, -0.3], look: 0.6, e: 'stop' },
    ],
    events: [[0.42, 'whistle'], [1.14, 'whoosh'], [2.3, 'whoosh'], [4.5, 'whoosh'], [7.2, 'whoosh']],
  },
  sl_broken: {
    dur: 1.4, loop: false,
    keys: [
      { t: 0, hip: [0, 0, 0], chest: [-6, 0, 0], ...STAND, hR: [-1.3, 3.6, 0.6], tip: [-0.2, 1, 0], hL: [1.3, 2.6, 0.5] },
      { t: 0.18, hip: [0, -0.1, -0.35], hipR: [-10, 14, 0], spine: [-12, 8, 0], chest: [-30, 14, 8], head: [-24, 0, 0], hR: [-1.9, 3.7, -0.5], tip: [-0.7, 0.6, -0.6], hL: [1.75, 3.3, -0.3], fistL: 0, fR: [-0.6, 0.2, -0.75, -26], jaw: 24, look: 0, e: 'hit' },
      { t: 0.4, hip: [0, -0.34, -0.42], chest: [-12, 8, 4], fR: [-0.6, 0, -0.76, -26], hR: [-1.6, 2.6, 0], hL: [1.5, 2.2, 0.2] },
      { t: 0.8, hip: [0, -0.5, -0.2], hipR: [14, 0, 0], spine: [16, 0, 0], chest: [28, 0, 0], head: [8, 0, 0], hR: [-0.95, 2.1, 0.95], tip: [0.05, 1, 0], slide: -0.5, hL: [0.75, 1.7, 0.75], jaw: 8 },
      { t: 1.4, hip: [0, -0.26, 0.02], hipR: [10, -12, 0], spine: [10, 4, 0], chest: [17, 8, 0], head: [-22, 4, 0], ...STAND, hR: [-1.1, 2.0, 0.62], tip: [0.45, 1, -0.3], slide: 0, hL: [1.05, 1.75, -0.3], jaw: 0, look: 0.6, e: 'stop' },
    ],
  },
};
