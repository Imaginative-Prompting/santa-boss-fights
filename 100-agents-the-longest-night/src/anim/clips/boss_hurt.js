// @clips boss
// Boss: everything that is done TO him. Flinches, the bounced weapon, the broken stance, the deep thrust,
// the coal (phase 2) and the end. Clip format: see the animator. Metres, seconds, degrees.

// ---- shared poses ---------------------------------------------------------------------------------------------
const STAND = {   // = where the idle stands: the crozier planted as a staff, the left arm dragged back by the sack
  hip: [0, -.06, 0], hipR: [2, -8, 0], spine: [4, 2, 0], chest: [8, 4, 0], head: [-8, 2, 0], jaw: 0,
  hR: [-1.12, 2.08, .55], tip: [0, 1, 0], edge: [0, 0, 1], slide: -.6, fistR: 1, clR: [0, 0], two: null,
  hL: [.98, 1.8, -.34], tipL: [0, 1, 0], edgeL: [0, 0, 1], fistL: .85, clL: [-.03, 0],
  fL: [.44, 0, .16, 12], fR: [-.46, 0, -.14, -16], look: .6,
};
// phase 2: lower, wider, hunched like something that wants to run at you, the crozier carried
const STAND2 = {
  ...STAND, hip: [0, -.26, .02], hipR: [10, -12, 0], spine: [10, 4, 0], chest: [17, 8, 0], head: [-22, 4, 0], jaw: 6,
  hR: [-1.1, 2.0, .62], tip: [.45, 1, -.3], slide: 0, hL: [1.05, 1.75, -.3],
  fL: [.52, 0, .34, 14], fR: [-.54, 0, -.3, -22],
};
// on one knee, all of his weight on the crozier
const KNEEL = {
  hip: [-.05, -.9, -.06], hipR: [17, -8, -3], spine: [15, -2, -2], chest: [21, -5, -3], head: [-4, 3, 5], jaw: 9,
  hR: [-.78, 1.72, 1.14], tip: [.02, 1, .03], edge: [0, 0, 1], slide: -.30, fistR: 1, clR: [.1, .06], two: null,
  hL: [1.16, 1.12, .44], tipL: [.08, 1, .05], edgeL: [0, 0, 1], fistL: .85, clL: [-.09, .04],
  fL: [.48, 0, .74, 12], fR: [-.42, 0, -.92, -8, 58], look: 0,
};
// on both knees, sitting back, nothing left in his hands
const KNEES = {
  hip: [0, -1.06, -.24], hipR: [5, 0, 0], spine: [9, 0, 1], chest: [12, 2, 2], head: [-16, 0, -3], jaw: 5,
  hR: [-.94, .98, .2], tip: [.2, .3, 1], edge: [0, -1, .3], slide: 0, fistR: .22, clR: [-.08, .02], two: null,
  hL: [.96, 1.0, .22], tipL: [-.2, .3, 1], edgeL: [0, -1, .3], fistL: .2, clL: [-.09, .02],
  fL: [.36, 0, -.95, 6, 74], fR: [-.38, 0, -1.0, -8, 74], look: .5,
};
const PALM_UP = { tipL: [1, .12, .1], edgeL: [0, .15, 1] };
const IN_SACK = { tipL: [0, .1, 1], edgeL: [.1, -1, .1] };          // fingers down

// phase 2: the coal
const REACH = { hip: [.05, -.93, -.04], hipR: [16, 6, -6], spine: [14, 8, -6], chest: [18, 16, -10], head: [2, 22, -6], jaw: 3, hR: [-.80, 1.74, 1.10], slide: -.3, hL: [1.12, .74, .42], ...IN_SACK, fistL: .15, clL: [-.14, .08], clR: [.1, .04] };
const COAL = { hip: [-.04, -.88, -.1], hipR: [8, -6, -2], spine: [6, 0, -2], chest: [9, 4, -2], head: [15, 7, 2], jaw: 2, hR: [-.86, 1.78, 1.08], slide: -.36, hL: [.24, 2.2, 1.08], ...PALM_UP, fistL: .45, clL: [.02, .06], clR: [.08, .02], look: 0 };
const BITE = { hip: [-.04, -.88, -.08], hipR: [8, -4, -1], spine: [6, 0, 0], chest: [10, 2, 0], head: [-8, -2, 0], jaw: 38, hL: [.12, 2.55, 1.0], fistL: .5, clL: [.08, .08] };
const CURL = { hip: [0, -.97, .02], hipR: [20, -4, 0], spine: [20, 0, 0], chest: [31, 0, 0], head: [22, 0, 3], jaw: 12, hR: [-.78, 1.68, 1.08], slide: -.26, hL: [.36, 1.42, .78], fistL: .8, tipL: [0, 1, .2], edgeL: [-1, 0, .2], clL: [.12, .14], clR: [.14, .1], look: 0 };
const BURST = { hip: [0, -.5, 0], hipR: [-4, -4, 0], spine: [-10, 0, 0], chest: [-18, 0, 0], head: [-36, 0, 0], jaw: 42, hR: [-1.6, 3.0, .45], tip: [-.45, 1, .1], slide: -.3, hL: [1.65, 2.85, .5], fistL: .05, tipL: [.4, .6, .6], edgeL: [1, 0, .2], fR: [-.5, .12, -.72, -18, 36], clL: [.1, -.08], clR: [.1, -.08] };
const ROAR = { hip: [0, -.18, .1], hipR: [-7, -6, 0], spine: [-12, 0, 0], chest: [-20, 0, 0], head: [-34, 0, 0], jaw: 46, hR: [-2.05, 3.05, -.1], tip: [-.42, 1, -.12], slide: -.3, hL: [2.1, 2.95, -.05], fistL: .05, tipL: [.1, 1, .3], edgeL: [1, 0, .1], fL: [.5, 0, .74, 14], fR: [-.58, 0, -.42, -24, 0], clL: [.12, -.1], clR: [.12, -.1], look: 0 };
// the second half of the roar: his face comes down to you, the fire still in his mouth
const ROAR2 = { ...ROAR, hip: [0, -.22, .2], hipR: [-5, -6, 0], spine: [-8, 0, 0], chest: [-13, 0, 0], head: [-7, 0, 0], jaw: 48 };
// the crown breaks out: chest proud, brow to the lens, arms wide and low, nothing in front of head and antlers
const STAG = { hip: [0, -.3, .06], hipR: [2, -3, 0], spine: [-6, 0, 0], chest: [-10, 0, 0], head: [24, 0, 0], jaw: 46, hR: [-1.98, 2.12, -.12], tip: [-.52, 1, -.16], slide: -.3, hL: [1.98, 2.02, -.12], fistL: .08, tipL: [.45, .75, .5], edgeL: [.8, -.6, .2], fL: [.5, 0, .74, 14], fR: [-.58, 0, -.42, -24, 0], clL: [.02, -.12], clR: [.02, -.12], look: 0 };
const HEAVE = { hip: [0, -.36, .16], hipR: [10, -8, 0], spine: [12, 0, 0], chest: [18, 2, 0], head: [2, 0, 3], jaw: 14, hR: [-1.2, 2.0, .7], tip: [.1, 1, -.05], slide: -.5, hL: [1.12, 1.55, .3], fistL: .3, tipL: [0, 1, .2], edgeL: [.2, -1, .3], clL: [.02, .05], clR: [.05, .05] };

// a body that shakes around one pose: a row of keys
function tremble(t0, t1, pose, amp, step = .075) {
  const out = [], n = Math.round((t1 - t0) / step);
  for (let i = 0; i <= n; i++) {
    const s = i & 1 ? 1 : -1, k = (f) => s * amp * (.6 + .4 * Math.sin(i * f));
    out.push({
      ...pose, t: +(t0 + (t1 - t0) * i / n).toFixed(3),
      chest: [pose.chest[0] + k(1.3), pose.chest[1] + k(2.1) * .5, pose.chest[2] + k(.7) * .6],
      head: [pose.head[0] - k(1.7) * 1.2, pose.head[1] + k(2.9), pose.head[2] + k(1.1) * .7],
    });
  }
  return out;
}

// ---- a hit that stops him (only when he is not swinging) ------------------------------------------------------
// the side is where the blow comes FROM
const hurt = (a, b) => ({
  dur: .62,
  keys: [
    { t: 0, ...STAND },
    { t: .09, ...a, e: 'hit' },
    { t: .27, ...b },
    { t: .62, ...STAND, e: 'stop' },
  ],
  events: [[.02, 'grunt', { power: .5 }]],
});

const CLIPS = {
  hurt_front: hurt(
    { hip: [0, -.1, -.2], hipR: [-6, -6, 1], spine: [-7, 3, 1], chest: [-13, 6, 3], head: [-20, 4, 4], jaw: 14, hR: [-1.3, 2.15, .4], tip: [-.14, 1, -.08], hL: [1.4, 2.12, .1], look: 0 },
    { hip: [-.02, -.18, -.26], hipR: [6, -10, 0], spine: [8, 0, 0], chest: [13, 0, -2], head: [10, 0, -2], jaw: 5, hR: [-1.1, 1.9, .55], fR: [-.5, 0, -.52, -22] }),
  hurt_back: hurt(
    { hip: [0, -.12, .2], hipR: [14, -8, 0], spine: [-6, 0, 0], chest: [-12, 2, 0], head: [-24, 0, 0], jaw: 14, hR: [-1.35, 2.1, .3], tip: [-.1, 1, .15], hL: [1.45, 2.05, 0], clL: [.05, -.1], clR: [.05, -.1], look: 0 },
    { hip: [.02, -.2, .3], hipR: [12, -10, 0], spine: [10, 2, 0], chest: [14, 4, 0], head: [6, 0, 0], jaw: 5, fL: [.46, 0, .52, 10] }),
  hurt_left: hurt(
    { hip: [-.2, -.1, -.03], hipR: [0, -16, 7], spine: [0, -4, 8], chest: [2, -12, 12], head: [2, -14, 14], jaw: 12, hR: [-1.45, 2.0, .3], tip: [-.2, 1, .05], hL: [1.05, 2.3, .55], look: 0 },
    { hip: [-.18, -.2, -.02], hipR: [6, -12, 2], spine: [6, 0, 1], chest: [10, 2, -3], head: [6, 6, -4], jaw: 4, fR: [-.68, 0, -.28, -24] }),
  hurt_right: hurt(
    { hip: [.2, -.1, -.03], hipR: [0, 2, -7], spine: [0, 8, -8], chest: [2, 18, -12], head: [2, 16, -14], jaw: 12, hR: [-1.0, 2.3, .72], tip: [.18, 1, .05], hL: [1.5, 1.95, .1], look: 0 },
    { hip: [.18, -.2, -.02], hipR: [6, -4, -2], spine: [6, 2, -1], chest: [10, 6, 3], head: [6, -4, 4], jaw: 4, fL: [.68, 0, .3, 14] }),

  // ---- the player's deflect threw his weapon back ---------------------------------------------------------------
  // These run on top of the swing (upper body only) and end thrown back: the runtime blends into the move again.
  // forehand (right to left) bounced: the arm flies out to his right
  recoil_light: {
    dur: .3,
    keys: [
      { t: 0, ...STAND, hR: [-.7, 2.3, 1.2], tip: [.1, .5, 1], chest: [6, 0, 0], look: 0 },
      { t: .1, hip: [-.04, -.05, -.16], hipR: [-4, -18, 3], spine: [-6, -8, 3], chest: [-12, -24, 6], head: [-4, 14, 4], jaw: 12, hR: [-1.7, 2.85, .35], tip: [-.8, .9, -.1], hL: [1.25, 2.2, .5], clR: [.12, -.1], e: 'hit' },
      { t: .26, hip: [-.03, -.16, -.24], hipR: [2, -16, 2], spine: [0, -5, 1], chest: [-2, -16, 2], head: [0, 10, 0], jaw: 6, hR: [-1.72, 2.4, .3], tip: [-.7, .9, .1], hL: [1.3, 1.95, .4], fR: [-.52, 0, -.5, -26], clR: [.03, -.04] } ],
    events: [[.02, 'grunt', { power: .4 }]],
  },
  // backhand (left to right) bounced: the arm is thrown across his chest
  recoil_light_b: {
    dur: .3,
    keys: [
      { t: 0, ...STAND, hR: [-.7, 2.3, 1.2], tip: [-.3, .5, 1], chest: [6, 0, 0], look: 0 },
      { t: .1, hip: [.05, -.06, -.14], hipR: [-3, 14, -3], spine: [-5, 8, -3], chest: [-9, 24, -6], head: [-3, -12, -4], jaw: 12, hR: [.05, 2.75, .95], tip: [.9, .8, .1], hL: [1.6, 2.3, -.15], clR: [.1, .14], e: 'hit' },
      { t: .26, hip: [.04, -.16, -.2], hipR: [2, 10, -2], spine: [0, 5, -1], chest: [0, 16, -2], head: [0, -8, 0], jaw: 6, hR: [-.12, 2.4, .98], tip: [.75, .9, .15], hL: [1.55, 2.0, -.05], fL: [.5, 0, .02, 16] } ],
    events: [[.02, 'grunt', { power: .4 }]],
  },
  // from above, or a thrust: thrown back up
  recoil_over: {
    dur: .32,
    keys: [
      { t: 0, ...STAND, hR: [-.6, 2.4, 1.3], tip: [.05, .4, 1], slide: 0, chest: [10, 0, 0], look: 0 },
      { t: .1, hip: [0, -.04, -.2], hipR: [-7, -6, 1], spine: [-9, -3, 1], chest: [-17, -8, 3], head: [-10, 6, 3], jaw: 15, hR: [-1.05, 3.7, .25], tip: [-.2, 1, -.45], slide: 0, hL: [1.4, 2.35, -.1], clR: [.2, -.08], e: 'hit' },
      { t: .28, hip: [0, -.14, -.28], hipR: [-1, -8, 1], spine: [-4, -3, 1], chest: [-8, -8, 1], head: [-2, 5, 1], jaw: 7, hR: [-1.2, 3.3, .2], tip: [-.25, 1, -.4], hL: [1.35, 2.05, -.05], fR: [-.5, 0, -.5, -24], clR: [.1, -.04] } ],
    events: [[.02, 'grunt', { power: .5 }]],
  },
  // the sack hits your blade and swings back at him
  recoil_sack: {
    dur: .38,
    keys: [
      { t: 0, ...STAND, hL: [.8, 2.2, 1.2], chest: [8, -14, 0], look: 0 },
      { t: .12, hip: [.05, -.06, -.18], hipR: [-4, 16, -3], spine: [-6, 9, -3], chest: [-11, 24, -7], head: [-4, -14, -4], jaw: 13, hL: [1.85, 2.75, .1], tipL: [-.5, .8, .4], hR: [-1.0, 2.4, .7], clL: [.12, -.1], e: 'hit' },
      { t: .34, hip: [.04, -.18, -.24], hipR: [2, 12, -2], spine: [0, 6, -1], chest: [-2, 16, -3], head: [0, -8, -1], jaw: 6, hL: [1.75, 2.1, -.25], tipL: [-.1, 1, .2], fL: [.52, 0, -.1, 16], clL: [0, -.04] } ],
    events: [[.02, 'grunt', { power: .5 }]],
  },
  // a heavy blow deflected: his whole front stands open and he has to catch himself
  recoil_heavy: {
    dur: .5,
    keys: [
      { t: 0, ...STAND, hR: [-.5, 2.2, 1.3], tip: [.1, .3, 1], chest: [12, 0, 0], look: 0 },
      { t: .12, hip: [0, 0, -.22], hipR: [-10, -8, 2], spine: [-12, -5, 2], chest: [-22, -12, 5], head: [-14, 6, 5], jaw: 22, hR: [-1.35, 3.75, -.1], tip: [-.3, .9, -.8], hL: [1.6, 2.7, -.1], clR: [.2, -.12], clL: [.1, -.1], fR: [-.5, .16, -.55, -24, 20], e: 'hit' },
      { t: .34, hip: [-.03, -.16, -.5], hipR: [-6, -10, 2], spine: [-7, -5, 1], chest: [-14, -12, 2], head: [-4, 6, 2], jaw: 14, hR: [-1.6, 3.35, -.35], tip: [-.45, .7, -1], hL: [1.7, 2.35, -.1], fR: [-.52, 0, -1.0, -28] },
      { t: .5, chest: [-10, -12, 1], head: [-1, 6, 1], jaw: 9, hR: [-1.62, 3.15, -.25], tip: [-.5, .8, -.85] } ],
    events: [[.03, 'grunt', { power: .7 }]],
  },

  // ---- stance broken ------------------------------------------------------------------------------------------
  // he reels, lurches onto his left foot, the right knee gives: down, on the crozier
  break_fall: {
    dur: 1.05,
    keys: [
      { t: 0, ...STAND, hip: [0, -.05, -.08], hipR: [-5, 2, 3], spine: [-6, 5, 2], chest: [-10, 12, 5], head: [-14, 8, 6], jaw: 14, hR: [-1.45, 2.6, .05], tip: [-.4, 1, -.3], hL: [1.5, 2.25, 0], look: 0 },
      { t: .16, hip: [.03, -.02, -.3], hipR: [-10, 8, 5], spine: [-11, 8, 3], chest: [-19, 19, 8], head: [-26, 12, 10], jaw: 24, hR: [-1.72, 3.05, -.45], tip: [-.7, .8, -.5], hL: [1.72, 2.65, -.2], clR: [.12, -.1], clL: [.1, -.1], fR: [-.5, .2, -.58, -24, 22] },
      { t: .36, hip: [-.05, -.24, -.46], hipR: [-2, 0, -2], spine: [2, 0, -2], chest: [2, -4, -4], head: [-2, 0, -4], jaw: 12, hR: [-1.35, 2.75, .3], tip: [-.2, 1, -.2], hL: [1.55, 2.1, .15], fR: [-.5, 0, -1.0, -26, 12], fL: [.47, .14, .4, 10, -8], clR: [.04, 0], clL: [0, 0] },
      { t: .56, hip: [-.03, -.5, -.24], hipR: [9, -5, -3], spine: [9, -2, -3], chest: [14, -6, -4], head: [12, -2, -3], jaw: 8, hR: [-.66, 2.1, .98], tip: [.07, 1, 0], slide: -.55, hL: [1.35, 1.6, .35], fR: [-.45, 0, -.96, -14, 38], fL: [.48, 0, .74, 12] },
      { t: .74, hip: [-.05, -.9, -.08], hipR: [15, -8, -3], spine: [13, -2, -2], chest: [20, -5, -3], head: [20, 2, 2], jaw: 16, hR: [-.82, 1.74, 1.13], slide: -.32, hL: [1.2, 1.1, .42], fR: [-.42, 0, -.92, -8, 58], clR: [.12, .06], clL: [-.09, .04], e: 'hit' },
      { t: .9, hip: [-.05, -.97, -.03], hipR: [21, -8, -4], spine: [19, -2, -3], chest: [27, -5, -4], head: [18, 2, 5], jaw: 6, hR: [-.79, 1.66, 1.16], slide: -.24, hL: [1.16, 1.02, .46] },
      { t: 1.05, ...KNEEL, e: 'stop' } ],
    events: [[.02, 'grunt', { power: 1 }], [.34, 'step', { foot: 'R', weight: 1 }], [.55, 'step', { foot: 'L', weight: 1 }], [.56, 'butt', { at: 'butt' }], [.74, 'knee', { foot: 'R', weight: 1 }]],
  },
  break_loop: {
    dur: 2.2, loop: true,
    keys: [
      { t: 0, ...KNEEL, e: 'stop' },
      { t: .55, hip: [-.05, -.87, -.07], hipR: [15, -8, -3], spine: [12, -2, -2], chest: [14, -5, -3], head: [-10, 6, 4], jaw: 17, clL: [-.02, .02], clR: [.17, .05], hL: [1.17, 1.17, .42], e: 'stop' },
      { t: 1.12, hip: [-.06, -.925, -.05], hipR: [18, -8, -3], spine: [16, -2, -3], chest: [23, -5, -4], head: [6, 0, 6], jaw: 7, clL: [-.1, .05], clR: [.09, .07], hL: [1.15, 1.09, .45], e: 'stop' },
      { t: 1.6, hip: [-.05, -.88, -.06], hipR: [16, -8, -3], spine: [13, -2, -2], chest: [16, -4, -3], head: [-12, -5, 4], jaw: 15, clL: [-.04, .03], clR: [.15, .05], hL: [1.17, 1.15, .43], e: 'stop' },
      { t: 2.2, ...KNEEL, e: 'stop' } ],
    events: [[.1, 'inhale'], [.62, 'exhale'], [1.2, 'inhale'], [1.68, 'exhale']],
  },
  break_rise: {
    dur: 1.2,
    keys: [
      { t: 0, ...KNEEL },
      { t: .18, hip: [-.03, -.96, .02], hipR: [22, -8, -3], spine: [18, -2, -2], chest: [25, -4, -2], head: [-16, 2, 2], jaw: 4, hR: [-.80, 1.68, 1.16], slide: -.26, clL: [-.05, .05], e: 'stop' },
      { t: .44, hip: [.06, -.52, .2], hipR: [24, -8, 0], spine: [13, 0, 0], chest: [16, 0, 0], head: [-22, 0, 0], jaw: 18, hR: [-.52, 1.98, 1.1], slide: -.52, hL: [1.15, 1.5, .3], fR: [-.44, 0, -.86, -12, 50], clR: [.14, .06] },
      { t: .66, hip: [.12, -.24, .24], hipR: [12, -10, 1], spine: [7, 2, 0], chest: [9, 3, 0], head: [-10, 8, 0], jaw: 10, hR: [-.8, 2.08, .95], slide: -.6, tip: [.03, 1, 0], hL: [1.08, 1.8, 0], fR: [-.46, .18, -.3, -16, 22], clR: [.04, .02] },
      { t: .84, hip: [.02, -.18, .22], hipR: [5, -10, 0], spine: [5, 1, 0], chest: [8, 2, 0], head: [-4, -15, 3], jaw: 4, hR: [-1.05, 2.06, .82], hL: [1.0, 1.82, -.1], fR: [-.48, 0, .06, -18, 0] },
      { t: 1.0, hip: [0, -.1, .24], head: [-6, 13, -3], hR: [-1.1, 2.08, .84] },
      { t: 1.2, ...STAND, hip: [0, -.06, .28], hR: [-1.12, 2.08, .83], hL: [.98, 1.8, -.06], fL: [.48, 0, .74, 12], fR: [-.48, 0, .06, -18], e: 'stop' } ],
    events: [[.26, 'growl', { power: .7 }], [.83, 'step', { foot: 'R', weight: 1 }], [.95, 'cancel']],
  },
  // starts the moment your blade lands: in at 0, turned round in the wound at .27, torn out at .62
  riposte_hit: {
    dur: 1.6,
    keys: [
      { t: 0, ...KNEEL, chest: [12, -5, -3], head: [-6, 3, 4], jaw: 14 },
      { t: .07, hip: [-.05, -.86, -.2], hipR: [6, -8, -2], spine: [1, -2, -2], chest: [-8, -3, -2], head: [-28, 4, 6], jaw: 36, hR: [-.98, 1.86, 1.00], slide: -.44, hL: [1.4, 1.75, .3], fistL: .4, clR: [.2, -.04], clL: [.14, -.06], e: 'hit' },
      { t: .22, hip: [-.05, -.9, -.17], hipR: [9, -8, -3], spine: [7, -2, -3], chest: [5, -4, -4], head: [12, 2, 3], jaw: 24, hR: [-.92, 1.78, 1.04], slide: -.36, hL: [1.02, 1.75, .8], fistL: .3, clL: [.06, .04] },
      { t: .31, hip: [-.09, -.88, -.18], hipR: [7, -13, 3], spine: [2, -8, 4], chest: [-4, -14, 7], head: [-16, -12, 9], jaw: 40, hL: [.84, 1.84, .92], clR: [.24, .02], e: 'hit' },
      { t: .46, hip: [-.05, -.91, -.15], hipR: [10, -8, -2], spine: [8, -3, -2], chest: [7, -5, -3], head: [15, 2, 4], jaw: 20, hL: [.8, 1.74, .98], clR: [.14, .04] },
      { t: .59, chest: [4, -4, -4], head: [10, 4, 2], jaw: 16, hL: [.8, 1.76, 1.0] },
      { t: .67, hip: [-.06, -.95, .07], hipR: [24, -8, -4], spine: [21, -2, -4], chest: [29, -6, -5], head: [0, 4, 9], jaw: 36, hR: [-.76, 1.64, 1.22], slide: -.22, hL: [1.02, 1.25, .8], clR: [.08, .1], clL: [-.06, .1], e: 'hit' },
      { t: .95, hip: [-.06, -.99, 0], hipR: [21, -8, -4], spine: [20, -2, -3], chest: [28, -5, -4], head: [22, 0, 6], jaw: 8, hL: [1.12, 1.02, .5], fistL: .85 },
      { t: 1.25, hip: [-.06, -.96, -.02], chest: [24, -5, -4], head: [8, 2, 6], jaw: 15 },
      { t: 1.6, ...KNEEL, e: 'stop' } ],
    events: [[0, 'stab', { at: 'chest' }], [.02, 'scream', { power: 1 }], [.27, 'twist', { at: 'chest' }], [.62, 'rip', { at: 'chest' }], [.64, 'grunt', { power: 1 }]],
  },

  // the same thrust, but you stand behind him: it drives him forward and up, he claws for the blade over his shoulder
  riposte_back: {
    dur: 1.6,
    keys: [
      { t: 0, ...KNEEL, chest: [18, -5, -3], head: [-8, 3, 4], jaw: 14 },
      { t: .07, hip: [-.03, -.84, .14], hipR: [14, -4, 0], spine: [-8, 0, 0], chest: [-16, 4, 2], head: [-34, -4, -4], jaw: 38, hR: [-.86, 1.9, 1.2], slide: -.48, hL: [1.46, 1.36, .42], fistL: .5, clR: [.18, -.1], clL: [.16, -.12], e: 'hit' },
      { t: .22, hip: [-.04, -.88, .1], hipR: [16, -4, 1], spine: [2, 2, 2], chest: [-4, 10, 4], head: [-8, 24, 6], jaw: 24, hR: [-.84, 1.8, 1.16], slide: -.38, hL: [1.46, 1.44, .12], fistL: .4, clL: [.2, -.06] },
      { t: .31, hip: [0, -.86, .13], hipR: [13, 4, -4], spine: [-5, 8, -4], chest: [-13, 18, -6], head: [-26, 18, -8], jaw: 40, hL: [1.36, 1.46, -.26], clL: [.26, -.14], e: 'hit' },
      { t: .46, hip: [-.03, -.89, .1], hipR: [16, 0, 0], spine: [2, 6, 0], chest: [-2, 16, 0], head: [-6, 30, 4], jaw: 20, hL: [1.28, 1.42, -.4] },
      { t: .59, chest: [-4, 18, -1], head: [-8, 34, 6], jaw: 15, hL: [1.26, 1.42, -.42] },
      { t: .67, hip: [-.03, -.84, -.12], hipR: [2, -4, 0], spine: [-6, 0, 0], chest: [-14, 2, 2], head: [-30, 4, 4], jaw: 38, hR: [-.9, 1.94, 1.08], slide: -.52, hL: [1.44, 1.4, .2], e: 'hit' },
      { t: .84, hip: [-.06, -.96, .08], hipR: [22, -8, -4], spine: [20, -2, -4], chest: [27, -6, -5], head: [12, 2, 8], jaw: 12, hR: [-.78, 1.66, 1.2], slide: -.24, hL: [1.1, 1.1, .62], fistL: .6, clR: [.08, .1], clL: [-.06, .1] },
      { t: 1.15, hip: [-.06, -.98, 0], hipR: [21, -8, -4], spine: [19, -2, -3], chest: [27, -5, -4], head: [16, 0, 6], jaw: 8, hL: [1.12, 1.02, .5], fistL: .85 },
      { t: 1.6, ...KNEEL, e: 'stop' } ],
    events: [[0, 'stab', { at: 'chest' }], [.02, 'scream', { power: 1 }], [.27, 'twist', { at: 'chest' }], [.62, 'rip', { at: 'chest' }], [.64, 'grunt', { power: 1 }]],
  },

  // ---- phase 2: he eats the coal that was meant for you ---------------------------------------------------------
  // the whole scene (11.6 s)
  p2_full: {
    dur: 11.6,
    keys: [
      { t: 0, ...STAND, hip: [0, -.06, -.06], hipR: [-4, 2, 2], spine: [-5, 4, 2], chest: [-9, 10, 4], head: [-14, 6, 5], jaw: 12, hR: [-1.38, 2.5, .15], tip: [-.32, 1, -.22], slide: -.5, hL: [1.35, 2.1, -.2], look: 0 },
      { t: .2, hip: [.03, -.04, -.28], hipR: [-9, 6, 4], spine: [-10, 7, 3], chest: [-17, 17, 7], head: [-24, 10, 9], jaw: 24, hR: [-1.62, 2.85, -.25], tip: [-.55, .9, -.4], hL: [1.55, 2.45, -.25], fR: [-.5, .18, -.55, -24, 20] },
      { t: .42, hip: [-.05, -.24, -.44], hipR: [-2, 0, -2], spine: [2, 0, -2], chest: [2, -4, -4], head: [-6, 0, -4], jaw: 12, hR: [-1.3, 2.65, .3], tip: [-.18, 1, -.18], hL: [1.45, 2.05, .1], fR: [-.5, 0, -1.0, -26, 12], fL: [.46, .14, .42, 12, -8] },
      { t: .64, hip: [-.03, -.52, -.24], hipR: [9, -5, -3], spine: [9, -2, -3], chest: [14, -6, -4], head: [2, -2, -3], jaw: 8, hR: [-.66, 2.08, .98], tip: [.07, 1, 0], slide: -.54, hL: [1.32, 1.6, .3], fR: [-.45, 0, -.96, -14, 38], fL: [.48, 0, .74, 12] },
      { t: .84, hip: [-.05, -.9, -.08], hipR: [15, -8, -3], spine: [13, -2, -2], chest: [20, -5, -3], head: [6, 2, 2], jaw: 16, hR: [-.82, 1.74, 1.13], slide: -.32, hL: [1.2, 1.2, .4], fR: [-.42, 0, -.92, -8, 58], clR: [.12, .06], clL: [-.09, .04], e: 'hit' },
      { t: 1.0, hip: [-.05, -.97, -.03], hipR: [20, -8, -4], spine: [18, -2, -3], chest: [25, -5, -4], head: [12, 2, 5], jaw: 6, hR: [-.79, 1.67, 1.16], slide: -.25, hL: [1.17, 1.1, .44] },
      { t: 1.26, ...KNEEL, head: [-2, 20, 0], chest: [19, 4, -5], hL: [1.12, 1.3, .3], fistL: .3 },
      { t: 1.5, ...REACH },
      { t: 1.72, chest: [20, 18, -12], hL: [1.22, .62, .3], head: [4, 26, -8] },
      { t: 1.95, chest: [17, 15, -11], hL: [1.06, .58, .48], head: [0, 18, -4] },
      { t: 2.2, chest: [19, 17, -12], hL: [1.14, .54, .38], fistL: .9, head: [3, 24, -6], e: 'stop' },
      { t: 2.46, hip: [0, -.9, -.06], hipR: [12, 0, -4], spine: [10, 4, -4], chest: [13, 10, -6], head: [10, 20, -2], hL: [.92, 1.2, .8], tipL: [.5, .3, 1], edgeL: [0, -.4, 1], fistL: .6, clL: [-.04, .06] },
      { t: 2.9, ...COAL, e: 'stop' },
      { t: 3.35, chest: [11, 3, -2], head: [17, 4, -3], hL: [.22, 2.16, 1.1], fistL: .3 },
      { t: 3.7, hipR: [11, -4, -1], spine: [8, 0, -1], chest: [13, 2, -1], head: [-10, 0, 3], hL: [.14, 2.14, 1.52], fistL: .15, clL: [.0, .14], look: 1, e: 'stop' },
      { t: 4.12, chest: [14, 3, -1], head: [-12, 1, 6], hL: [.14, 2.17, 1.54], look: 1 },
      { t: 4.4, ...BITE, jaw: 14, hL: [.13, 2.44, 1.12], look: .2 },
      { t: 4.52, ...BITE, look: 0 },
      { t: 4.6, chest: [14, 2, 0], head: [12, -2, 0], jaw: 5, hL: [.12, 2.5, 1.0], e: 'hit' },
      { t: 4.72, head: [0, -20, 9], chest: [9, -4, 2], jaw: 8, hL: [.36, 2.22, 1.18] },
      { t: 4.86, head: [3, -11, 5], jaw: 15 },
      { t: 4.98, jaw: 3, head: [6, -8, 4] },
      { t: 5.1, jaw: 13, head: [2, -4, 2] },
      { t: 5.22, jaw: 2, head: [5, -2, 2], hL: [.62, 1.85, 1.0] },
      { t: 5.46, hip: [-.04, -.89, -.08], chest: [9, 0, 0], head: [-14, 0, 0], jaw: 0, hL: [.86, 1.4, .66], fistL: .45, tipL: [0, .3, 1], edgeL: [0, -1, .2], clL: [-.04, .04], e: 'stop' },
      { t: 6.0, hip: [-.04, -.91, -.06], chest: [13, 0, 1], head: [0, 0, 2], hL: [.9, 1.22, .56], e: 'stop' },
      { t: 6.16, hip: [-.02, -.94, -.02], hipR: [15, -4, 0], spine: [14, 0, 0], chest: [24, 0, 0], head: [12, 0, 4], jaw: 10, hL: [.42, 1.6, .84], fistL: .8, tipL: [0, 1, .2], edgeL: [-1, 0, .2], clL: [.08, .1], e: 'hit' },
      { t: 6.5, ...CURL, chest: [28, 0, 0], e: 'stop' },
      { t: 6.62, hip: [0, -.88, -.12], hipR: [4, -4, 0], spine: [0, 0, 0], chest: [-6, 0, 2], head: [-20, 0, 5], jaw: 30, hR: [-.96, 1.86, 1.02], slide: -.44, hL: [.5, 1.85, .7], e: 'hit' },
      { t: 6.82, ...CURL, hip: [0, -.93, -.02], chest: [22, 0, -2], head: [10, 0, -3], jaw: 16 },
      ...tremble(6.96, 7.34, CURL, 1.6),
      { t: 7.44, ...CURL, hip: [0, -1.0, .04], chest: [35, 0, 0], head: [28, 0, 0], jaw: 2, e: 'stop' },
      { t: 7.62, ...BURST, e: 'hit' },
      { t: 7.7, chest: [-20, 0, 0], head: [-40, 0, 0] },
      { t: 7.92, ...STAG, chest: [-7, 0, 0], head: [31, 0, 0], e: 'hit' },
      ...tremble(8.0, 8.44, STAG, 1.7),
      { t: 8.52, ...STAG, hip: [0, -.38, .1], spine: [-3, 0, 0], chest: [-4, 0, 0], head: [30, 0, 0], jaw: 34, e: 'stop' },
      { t: 8.68, ...ROAR, chest: [-22, 0, 0], head: [-38, 0, 0], e: 'hit' },
      ...tremble(8.76, 9.2, ROAR, 1.9),
      { t: 9.42, ...ROAR2 },
      ...tremble(9.49, 9.63, ROAR2, 2.1),
      { t: 9.92, ...HEAVE },
      { t: 10.14, ...HEAVE, hip: [0, -.3, .14], spine: [9, 0, 0], chest: [13, 2, 0], head: [6, 0, 5], jaw: 20, clL: [.08, .04], clR: [.1, .04], e: 'stop' },
      { t: 10.46, ...HEAVE, head: [-24, 0, 7], jaw: 5, look: 1, e: 'stop' },
      { t: 10.86, ...HEAVE, chest: [19, 6, -3], head: [-25, -2, 8], jaw: 7, hL: [1.12, 1.2, .1], fistL: .1, tipL: [0, .3, 1], edgeL: [0, -1, 0], look: 1 },
      { t: 11.06, chest: [20, 9, -5], hL: [1.1, 1.05, -.06], fistL: 1, tipL: [0, 1, .3], edgeL: [0, -.3, 1], fL: [.51, .12, .52, 14, 8] },
      { t: 11.24, hip: [0, -.3, .06], fL: [.52, 0, .34, 14, 0], hL: [1.12, 1.5, -.25] },
      { t: 11.6, ...STAND2, fR: [-.58, 0, -.42, -24], look: 1, e: 'stop' } ],
    events: [[.02, 'grunt', { power: 1 }], [.4, 'step', { foot: 'R', weight: 1 }], [.63, 'butt', { at: 'butt' }], [.84, 'knee', { foot: 'R', weight: 1 }], [1.3, 'sack_let_go'], [1.5, 'hand_in_sack'], [2.3, 'coal_out'],
      [4.6, 'bite'], [4.98, 'chew'], [5.22, 'chew'], [5.42, 'swallow'], [6.16, 'spasm'], [6.62, 'ignite'], [7.6, 'antlers'], [7.88, 'roar'], [10.46, 'look'], [11.06, 'sack_grab'], [11.24, 'step', { foot: 'L', weight: .6 }]],
  },
  // the same in 3.6 s, in the middle of the fight
  p2_short: {
    dur: 3.6,
    keys: [
      { t: 0, ...STAND, hip: [0, -.12, -.12], hipR: [-6, 2, 2], spine: [-8, 4, 2], chest: [-13, 12, 5], head: [-20, 8, 6], jaw: 20, hR: [-1.4, 2.5, .1], tip: [-.3, 1, -.2], slide: -.5, hL: [1.4, 2.0, -.1], fR: [-.5, .14, -.5, -22, 20], look: 0 },
      { t: .14, hip: [-.04, -.42, -.24], hipR: [6, -4, -2], spine: [6, 0, -2], chest: [8, -2, -3], head: [-2, 0, -2], jaw: 10, hR: [-.8, 2.15, .85], tip: [.04, 1, 0], slide: -.58, hL: [1.3, 1.6, .2], fR: [-.46, 0, -.96, -16, 34], fL: [.48, .1, .5, 12] },
      { t: .28, ...KNEEL, hip: [-.05, -.94, -.05], chest: [22, 6, -5], head: [2, 14, 0], hL: [1.14, 1.1, .4], fistL: .3, e: 'hit' },
      { t: .44, ...REACH, hL: [1.14, .6, .4] },
      { t: .55, hL: [1.12, .54, .4], fistL: .9, e: 'stop' },
      { t: .64, hip: [0, -.9, -.06], hipR: [12, 0, -4], spine: [10, 4, -4], chest: [13, 10, -6], head: [8, 16, -2], hL: [.86, 1.35, .86], tipL: [.5, .3, 1], edgeL: [0, -.4, 1], fistL: .6 },
      { t: .78, ...COAL, e: 'stop' },
      { t: .93, ...BITE },
      { t: 1.0, chest: [14, 2, 0], head: [12, -2, 0], jaw: 5, hL: [.12, 2.5, 1.0], e: 'hit' },
      { t: 1.1, head: [0, -20, 9], chest: [9, -4, 2], jaw: 9, hL: [.4, 2.1, 1.16] },
      { t: 1.2, head: [4, -6, 4], jaw: 2, hL: [.62, 1.8, .95] },
      { t: 1.36, ...CURL, chest: [24, 0, 0], head: [10, 0, 2], jaw: 2, e: 'stop' },
      { t: 1.5, hip: [0, -.88, -.12], hipR: [4, -4, 0], spine: [0, 0, 0], chest: [-6, 0, 2], head: [-20, 0, 5], jaw: 30, hR: [-.96, 1.86, 1.02], slide: -.44, hL: [.5, 1.85, .7], e: 'hit' },
      { t: 1.64, ...CURL, chest: [28, 0, 0] },
      { t: 1.76, ...CURL, hip: [0, -1.0, .04], chest: [35, 0, 0], head: [28, 0, 0], jaw: 2, e: 'stop' },
      { t: 1.9, ...BURST, e: 'hit' },
      { t: 2.04, ...ROAR },
      { t: 2.27, ...ROAR2 },
      ...tremble(2.34, 2.78, ROAR2, 2.1),
      { t: 2.96, ...HEAVE },
      { t: 3.2, ...HEAVE, chest: [19, 6, -3], head: [-24, -2, 8], jaw: 6, hL: [1.1, 1.05, -.02], fistL: 1, look: 1 },
      { t: 3.36, hip: [0, -.3, .06], fL: [.51, .1, .5, 14, 8], hL: [1.1, 1.4, -.2], tipL: [0, 1, 0] },
      { t: 3.6, ...STAND2, fR: [-.58, 0, -.42, -24], look: 1, e: 'stop' } ],
    events: [[.02, 'grunt', { power: 1 }], [.14, 'butt', { at: 'butt' }], [.28, 'knee', { foot: 'R', weight: 1 }], [.38, 'sack_let_go'], [.44, 'hand_in_sack'], [.66, 'coal_out'], [1.0, 'bite'], [1.2, 'swallow'], [1.5, 'ignite'], [1.9, 'antlers'], [1.98, 'roar'], [3.2, 'look'], [3.2, 'sack_grab'], [3.56, 'step', { foot: 'L', weight: .6 }]],
  },

  // ---- the end ---------------------------------------------------------------------------------------------------
  // the last blow: he holds on to the crozier, the hand slides down the shaft and lets go, both knees give
  death_stagger: {
    dur: 2.5,
    keys: [
      { t: 0, ...STAND, hip: [0, -.08, -.1], hipR: [-6, 0, 2], spine: [-8, 4, 2], chest: [-14, 10, 4], head: [-20, 6, 6], jaw: 26, hR: [-1.4, 2.5, .1], tip: [-.3, 1, -.2], slide: -.5, hL: [1.45, 2.2, -.1], look: 0 },
      { t: .22, hip: [.02, -.06, -.34], hipR: [-11, 4, 4], spine: [-12, 6, 3], chest: [-20, 16, 7], head: [-28, 10, 10], jaw: 34, hR: [-1.55, 2.8, -.2], tip: [-.45, 1, -.3], hL: [1.6, 2.5, -.2], fR: [-.5, .18, -.6, -24, 20] },
      { t: .46, hip: [-.08, -.22, -.46], hipR: [2, -4, 2], spine: [6, 0, 2], chest: [10, -6, 4], head: [4, 0, 2], jaw: 16, hR: [-1.05, 2.12, .66], tip: [.03, 1, .02], slide: -.56, hL: [1.4, 1.9, .05], fR: [-.5, 0, -1.0, -26, 12], clR: [.16, .04] },
      { t: .68, hip: [-.12, -.42, -.38], hipR: [8, -6, 4], spine: [10, -2, 3], chest: [16, -8, 5], head: [10, 0, 5], jaw: 9, hR: [-1.04, 1.86, .67], slide: -.3, hL: [1.28, 1.6, .1] },
      { t: .9, hip: [-.1, -.48, -.36], hipR: [9, -4, 3], spine: [10, 0, 2], chest: [15, -4, 4], head: [2, 2, 4], jaw: 12, hR: [-1.02, 1.52, .68], slide: .04, fistR: .4, hL: [1.24, 1.55, .12], clR: [-.02, .04] },
      { t: 1.12, hip: [-.02, -.36, -.36], hipR: [2, 4, -1], spine: [2, 2, -1], chest: [2, 6, -2], head: [-10, 4, -2], jaw: 16, hR: [-1.2, 1.35, .3], tip: [0, .4, 1], edge: [0, -1, .3], slide: 0, fistR: .15, hL: [1.2, 1.5, .15], fistL: .6, fL: [.43, .16, -.4, 10, 16] },
      { t: 1.36, hip: [.02, -.5, -.3], hipR: [-2, 2, -1], spine: [-2, 0, 0], chest: [-4, 2, 0], head: [-18, 2, 0], jaw: 18, hR: [-1.3, 1.5, .1], hL: [1.25, 1.5, .1], fistL: .12, tipL: [-.1, .4, 1], edgeL: [.2, -1, .3], fL: [.38, 0, -.95, 8, 24], fR: [-.42, 0, -1.0, -12, 30] },
      { t: 1.7, hip: [0, -.9, .02], hipR: [6, 0, 0], spine: [6, 0, 0], chest: [8, 0, 0], head: [4, 0, 0], jaw: 22, hR: [-1.2, 1.55, .15], hL: [1.2, 1.55, .2], fL: [.36, 0, -.95, 6, 74], fR: [-.38, 0, -1.0, -8, 74], e: 'hit' },
      { t: 1.88, hip: [0, -1.12, -.28], hipR: [14, 0, 1], spine: [15, 0, 2], chest: [21, 0, 3], head: [16, 0, -4], jaw: 6, hR: [-1.0, .88, .3], hL: [1.0, .9, .34], clL: [-.12, .06], clR: [-.12, .06] },
      { t: 2.5, ...KNEES, e: 'stop' } ],
    events: [[.02, 'grunt', { power: 1 }], [.44, 'step', { foot: 'R', weight: 1 }], [.46, 'butt', { at: 'butt' }], [.9, 'crozier_let_go'], [1.2, 'sack_let_go'], [1.34, 'step', { foot: 'L', weight: .7 }], [1.7, 'knees', { weight: 2 }]],
  },
  // the same end, begun on his knee: he tries once more to stand up on the crozier, and the hand opens
  death_stagger_low: {
    dur: 2.5,
    keys: [
      { t: 0, ...KNEEL, chest: [12, -5, -3], head: [-12, 3, 4], jaw: 20 },
      { t: .1, hip: [-.04, -.84, -.16], hipR: [4, -4, 0], spine: [-6, 0, 0], chest: [-12, 4, 2], head: [-30, -2, 4], jaw: 36, hR: [-.86, 1.9, 1.08], slide: -.48, hL: [1.4, 1.36, .32], clR: [.16, -.06], clL: [.06, -.06], e: 'hit' },
      { t: .36, hip: [-.05, -.95, -.04], hipR: [20, -8, -4], spine: [18, -2, -3], chest: [25, -5, -4], head: [14, 4, 6], jaw: 9, hR: [-.79, 1.67, 1.16], slide: -.25, hL: [1.17, 1.1, .46], clR: [.1, .06], clL: [-.09, .04] },
      { t: .5, hip: [-.05, -.93, -.03], head: [6, 4, 6], jaw: 12, e: 'stop' },
      { t: .74, hip: [-.03, -.58, .02], hipR: [12, -6, -2], spine: [10, -2, -2], chest: [15, -4, -3], head: [-8, 2, 5], jaw: 20, hR: [-.82, 2.0, 1.06], slide: -.58, hL: [1.2, 1.32, .4], fR: [-.42, 0, -.86, -10, 36], clR: [.16, .02] },
      { t: .9, hip: [-.03, -.53, .02], hipR: [11, -5, -2], spine: [9, -1, -1], chest: [13, -3, -2], head: [-14, 2, 4], jaw: 24, hR: [-.84, 1.86, 1.02], slide: -.4, fistR: .4, clR: [.06, .04] },
      { t: 1.12, hip: [.02, -.62, -.06], hipR: [6, 2, -1], spine: [4, 2, -1], chest: [4, 4, -1], head: [-16, 3, 0], jaw: 16, hR: [-1.08, 1.45, .55], tip: [0, .4, 1], edge: [0, -1, .3], slide: 0, fistR: .15, hL: [1.2, 1.4, .3], fistL: .5, clR: [-.02, .04], fL: [.46, .12, .22, 12, 22] },
      { t: 1.36, hip: [.02, -.68, -.14], hipR: [0, 2, -1], spine: [0, 0, 0], chest: [-3, 2, 0], head: [-20, 2, 0], jaw: 18, hR: [-1.28, 1.5, .16], hL: [1.24, 1.48, .14], fistL: .12, tipL: [-.1, .4, 1], edgeL: [.2, -1, .3], fL: [.4, .08, -.5, 8, 50], fR: [-.4, 0, -.96, -10, 52] },
      { t: 1.7, hip: [0, -.9, .02], hipR: [6, 0, 0], spine: [6, 0, 0], chest: [8, 0, 0], head: [4, 0, 0], jaw: 22, hR: [-1.2, 1.55, .15], hL: [1.2, 1.55, .2], fL: [.36, 0, -.95, 6, 74], fR: [-.38, 0, -1.0, -8, 74], e: 'hit' },
      { t: 1.88, hip: [0, -1.12, -.28], hipR: [14, 0, 1], spine: [15, 0, 2], chest: [21, 0, 3], head: [16, 0, -4], jaw: 6, hR: [-1.0, .88, .3], hL: [1.0, .9, .34], clL: [-.12, .06], clR: [-.12, .06] },
      { t: 2.5, ...KNEES, e: 'stop' } ],
    events: [[.02, 'grunt', { power: 1 }], [.4, 'exhale'], [.6, 'grunt', { power: .7 }], [.9, 'crozier_let_go'], [1.2, 'sack_let_go'], [1.7, 'knees', { weight: 2 }]],
  },
  death_kneel: {
    dur: 4, loop: true,
    keys: [
      { t: 0, ...KNEES, e: 'stop' },
      { t: 1.5, hip: [0, -1.04, -.23], spine: [6, 0, 1], chest: [6, 2, 2], head: [-15, 2, -2], jaw: 9, clL: [-.03, 0], clR: [-.02, 0], hL: [.97, 1.04, .2], hR: [-.95, 1.02, .18], e: 'stop' },
      { t: 3.1, hip: [0, -1.075, -.25], spine: [10, 0, 1], chest: [14, 2, 2], head: [-14, -2, -4], jaw: 4, clL: [-.11, .03], clR: [-.1, .03], e: 'stop' },
      { t: 4, ...KNEES, e: 'stop' } ],
    events: [[.2, 'inhale'], [1.7, 'exhale']],
  },
  // the left hand opens and holds something out to you, then the head sinks
  death_bow: {
    dur: 2,
    keys: [
      { t: 0, ...KNEES },
      { t: .3, chest: [7, 4, 1], head: [-17, 2, -1], hL: [.98, 1.06, .3], jaw: 7 },
      { t: .75, hipR: [7, -2, 0], spine: [11, -2, 0], chest: [14, -4, -1], head: [-10, 3, 0], hL: [.78, 1.2, .95], tipL: [.6, .3, .7], edgeL: [-.2, -.4, 1], fistL: .3, clL: [-.04, .12] },
      { t: 1.15, hipR: [9, -3, 0], spine: [13, -3, 0], chest: [17, -6, -1], head: [-12, 5, 2], jaw: 4, hL: [.3, 1.32, 1.46], ...PALM_UP, fistL: .05, clL: [.02, .24], e: 'stop' },
      { t: 1.4, head: [-10, 5, 3], hL: [.3, 1.3, 1.47] },
      { t: 2, hipR: [10, -3, 0], spine: [16, -3, 0], chest: [22, -6, 0], head: [20, 5, 7], jaw: 2, hL: [.3, 1.22, 1.44], clR: [-.12, .05], e: 'stop' } ],
    events: [[.3, 'inhale'], [1.15, 'gift'], [1.5, 'exhale']],
  },
};

// ---- the change of shape, begun on his knee ---------------------------------------------------------------------
// The blow that turns the fight often lands while he is already down. Then he must not stand up first: the blow, two breaths,
// and from the hand in the sack on it is the same scene to the tick.
const LOW = (jolt, sag) => [
  { t: 0, ...KNEEL, chest: [13, -5, -3], head: [-11, 3, 4], jaw: 16 },
  { t: jolt, hip: [-.04, -.84, -.16], hipR: [4, -4, 0], spine: [-6, 0, 0], chest: [-13, 4, 2], head: [-32, -2, 4], jaw: 38, hR: [-.86, 1.9, 1.08], slide: -.48, hL: [1.4, 1.36, .32], clR: [.16, -.06], clL: [.06, -.06], e: 'hit' },
  { t: sag, hip: [-.05, -.97, -.03], hipR: [21, -8, -4], spine: [19, -2, -3], chest: [27, -5, -4], head: [16, 3, 6], jaw: 8, hR: [-.79, 1.67, 1.16], slide: -.25, hL: [1.17, 1.1, .46], clR: [.1, .06], clL: [-.09, .04] },
];
const from = (clip, t, keys, events) => ({ dur: clip.dur, keys: [...keys, ...clip.keys.filter((k) => k.t >= t)], events: [...events, ...clip.events.filter((e) => e[0] >= t)] });
CLIPS.p2_full_low = from(CLIPS.p2_full, 1.26, [...LOW(.09, .36),
  { t: .72, hip: [-.05, -.94, -.04], spine: [16, -2, -3], chest: [22, -5, -3], head: [8, 2, 5], jaw: 14, e: 'stop' },
  { t: 1.02, hip: [-.05, -.96, -.04], spine: [17, -2, -3], chest: [24, -4, -4], head: [9, 6, 3], jaw: 8 }],
[[.02, 'grunt', { power: 1 }], [.42, 'exhale'], [.95, 'exhale']]);
CLIPS.p2_short_low = from(CLIPS.p2_short, .28, LOW(.08, .2).slice(0, 2), [[.02, 'grunt', { power: 1 }]]);
CLIPS.p2_short_low.events = CLIPS.p2_short_low.events.filter((e) => e[1] !== 'knee');

export default CLIPS;
