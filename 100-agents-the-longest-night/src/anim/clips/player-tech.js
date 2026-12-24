// @clips player
// Rolling out of a fall. The forward roll passes through both of these poses anyway (hands in the snow, then flat on the back),
// so he joins it there: no getting up first. tech_b = he lay on his back, tech_f = on his face.
import defense from './player-defense.js';

const roll = defense.roll, TOTAL = roll.dur ?? .64;
// clip time -> time in the roll: starts at `at`, slow for a moment (he pulls his knees in), then catches up
const join = (at) => (t) => { const u = Math.min(1, Math.max(0, t / TOTAL)); return at + (TOTAL - at) * (u + .22 * Math.sin(Math.PI * 2 * u) * -.5 * (1 - u)); };
const from = (at, events) => { const map = join(at), fn = (t, ctx) => (roll.fn ?? roll.sample)(map(t), ctx); return { dur: TOTAL, loop: false, fn, sample: fn, events }; };

export default {
  tech_b: from(.245, [[.03, 'back'], [.20, 'foot', { foot: 'R', hard: 1 }], [.36, 'foot', { foot: 'L', hard: .7 }], [.46, 'cancel']]),
  tech_f: from(.125, [[.03, 'touch'], [.24, 'back'], [.36, 'foot', { foot: 'R', hard: 1 }], [.46, 'foot', { foot: 'L', hard: .7 }], [.46, 'cancel']]),
};
