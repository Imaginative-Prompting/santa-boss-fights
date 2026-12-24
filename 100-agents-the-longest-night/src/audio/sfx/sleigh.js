// The Wild Hunt: the whistle, the harness bells, thirty-two hooves, the pass, the break. Recipes for src/audio/engine.js.
const BELL = [[1, 1, 1], [2.76, 0.6, 0.55], [5.4, 0.35, 0.32], [8.9, 0.2, 0.16]];
const jingle = (S, t, f, g) => { for (const [r, d, a] of BELL) { const o = S.osc('sine', f * r * S.rnd(0.995, 1.005), { t, stop: t + 0.5 * d + 0.05 }); S.chain(o, S.env([[0, 0.0001], [t, 0.0001], [t + 0.003, a * g], [t + 0.42 * d, 0.0001]]), S.out); } };

export const recipes = {
  // two fingers and a dead man's breath: it falls, then climbs, then hangs
  'sleigh.whistle': {
    dur: 2.2, n: 1, level: -14, bus: 'boss', send: 0.6, ch: 1, prio: 5,
    make(S) {
      const curve = [[0, 1500], [0.1, 1980], [0.32, 1240], [0.5, 1260], [0.86, 2520], [1.25, 2440], [1.55, 2300]];
      for (const [mul, g] of [[1, 0.5], [2.003, 0.1], [0.5, 0.05]]) { const o = S.osc('sine', 1500 * mul, { stop: 1.7 }); S.ramp(o.frequency, curve.map(([t, f]) => [t, f * mul])); S.chain(o, S.env([[0, 0.0001], [0.04, g], [0.3, g * 0.6], [0.42, g * 0.3], [0.6, g], [1.3, g * 0.8], [1.6, 0.0001]]), S.out); }
      const n = S.noise('white'), bp = S.filter('bandpass', 1500, 9); S.ramp(bp.frequency, curve); S.chain(n, bp, S.env([[0, 0.0001], [0.03, 0.5], [0.4, 0.16], [0.6, 0.4], [1.3, 0.3], [1.6, 0.0001]]), S.out);
    },
  },
  // harness bells shaken at the gallop, far and cold
  'sleigh.bells': {
    dur: 4.2, n: 2, level: -19, bus: 'world', send: 0.5, ch: 1, prio: 6,
    make(S) {
      const step = 1 / 3.7 / 2;
      for (let k = 0; k * step < 3.7; k++) { const t = k * step + S.rnd(0, 0.012), up = Math.min(1, 0.25 + t * 0.5) * (k % 2 ? 0.6 : 1); for (let j = 0; j < 4; j++) jingle(S, t + S.rnd(0, 0.03), S.pick([1865, 2093, 2349, 2637, 3136]) * S.rnd(0.98, 1.02), 0.09 * up); }
      const n = S.noise('white'), hp = S.filter('highpass', 6200, 0.7), pts = [[0, 0.0001]]; for (let k = 0; k * step < 3.7; k++) { const t = k * step + 0.005; pts.push([t, 0.07], [t + step * 0.8, 0.004]); } pts.push([4.1, 0.0001]); S.chain(n, hp, S.env(pts, 'lin'), S.out);
    },
  },
  // a team at full gallop on frozen ground
  'sleigh.gallop': {
    dur: 4.2, n: 2, level: -13, bus: 'world', send: 0.3, ch: 1, prio: 6,
    make(S) {
      const cyc = 1 / 3.7;
      for (let c = 0; c * cyc < 3.8; c++) for (const [o, f] of [[0, 62], [0.09, 70], [0.43, 54], [0.55, 60]]) {
        const t = (c + o) * cyc + S.rnd(0, 0.016), g = 0.55 * Math.min(1, 0.2 + t * 0.55) * S.rnd(0.7, 1), k = S.osc('sine', f * 2.2, { t, stop: t + 0.2 }); S.ramp(k.frequency, [[0, f * 2.2], [t, f * 2.2], [t + 0.06, f]]);
        S.chain(k, S.env([[0, 0.0001], [t, 0.0001], [t + 0.004, g], [t + 0.16, 0.0001]]), S.out);
        S.chain(S.noise('brown'), S.filter('bandpass', S.rnd(500, 1100), 0.9), S.env([[0, 0.0001], [t, 0.0001], [t + 0.004, g * 0.9], [t + 0.07, 0.0001]]), S.out);
      }
      S.chain(S.noise('brown'), S.filter('lowpass', 90, 0.8), S.env([[0, 0.0001], [1.6, 0.5], [3.4, 0.6], [4.1, 0.0001]]), S.out);
    },
  },
  // it goes over you: swell for 0.42 s, the blow of air, then the runners screaming away
  'sleigh.pass': {
    dur: 2.2, n: 2, level: -9, bus: 'boss', send: 0.45, ch: 2, prio: 4,
    make(S) {
      const w = S.noise('white'), lp = S.filter('lowpass', 300, 0.8); S.ramp(lp.frequency, [[0, 240], [0.42, 5200], [0.62, 1500], [2.0, 260]]); S.chain(w, lp, S.env([[0, 0.0001], [0.3, 0.25], [0.44, 1], [0.9, 0.35], [2.1, 0.0001]]), S.out);
      const sub = S.osc('sine', 70, { stop: 1.4 }); S.ramp(sub.frequency, [[0, 52], [0.42, 84], [1.3, 34]]); S.chain(sub, S.env([[0, 0.0001], [0.42, 0.9], [1.35, 0.0001]]), S.drive(2, 'soft'), S.out);
      const run = S.noise('pink'), bp = S.filter('bandpass', 1800, 14); S.ramp(bp.frequency, [[0, 1500], [0.42, 2700], [0.75, 1900], [1.8, 1150]]); S.chain(run, bp, S.env([[0, 0.0001], [0.4, 0.8], [0.7, 1.4], [1.8, 0.0001]]), S.out);
      for (let k = 0; k < 9; k++) { const t = 0.3 + k * 0.066, f = S.rnd(60, 95), o = S.osc('sine', f * 2, { t, stop: t + 0.2 }); S.ramp(o.frequency, [[0, f * 2], [t, f * 2], [t + 0.05, f]]); S.chain(o, S.env([[0, 0.0001], [t, 0.0001], [t + 0.004, 0.75], [t + 0.15, 0.0001]]), S.out); jingle(S, t + 0.02, S.pick([1865, 2093, 2349, 2637]) * (t < 0.5 ? 1.05 : 0.94), 0.13); }
    },
  },
  // the lead pair breaks on your blade: bell metal, ice, a hundred harness bells falling
  'sleigh.break': {
    dur: 3.2, n: 1, level: -8, bus: 'boss', send: 0.6, ch: 2, prio: 4,
    make(S) {
      S.chain(S.modal([[196, 2.6, 0.9], [294, 2.1, 0.6], [523, 1.6, 0.55], [831, 1.2, 0.4], [1310, 0.8, 0.35], [2230, 0.5, 0.25]], 'click'), S.gain(0.9), S.out);
      const o = S.osc('sine', 110, { stop: 0.9 }); S.ramp(o.frequency, [[0, 150], [0.12, 58], [0.8, 32]]); S.chain(o, S.env([[0, 1], [0.85, 0.0001]]), S.drive(3, 'soft'), S.out);
      S.chain(S.noise('white'), S.filter('highpass', 1800, 0.7), S.env([[0, 0.9], [0.05, 0.4], [0.6, 0.0001]]), S.out);
      const f = S.noise('brown'), lp = S.filter('lowpass', 1400, 0.7); S.ramp(lp.frequency, [[0, 2600], [1.6, 160]]); S.chain(f, lp, S.env([[0, 0.0001], [0.06, 0.9], [1.7, 0.0001]]), S.out);
      for (let k = 0; k < 34; k++) jingle(S, 0.1 + 1.9 * Math.pow(S.rnd(0, 1), 1.5), S.rnd(1700, 4200), 0.16 * S.rnd(0.4, 1));
    },
  },
};
