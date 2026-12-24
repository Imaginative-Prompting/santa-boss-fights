// Renders his sentences off the main thread, so a line never costs a frame.
import { plan, speak, STYLES, loudest } from './synth.js';
self.onmessage = (e) => {
  const { id, text, style, seed, pace = 1 } = e.data;
  try {
    const s0 = STYLES[style] || STYLES.saint, st = pace === 1 ? s0 : { ...s0, rate: s0.rate * pace }, r = speak(plan(text, st), st, { seed });
    const hop = Math.round(r.sr / 60), n = Math.ceil(r.L.length / hop), env = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop, k = 0; k < hop && j < r.L.length; j++, k++) s += r.L[j] * r.L[j]; env[i] = Math.sqrt(s / hop); }
    const rms = loudest(r.L, r.sr, 0.3);
    self.postMessage({ id, L: r.L, R: r.R, sr: r.sr, env, rms }, [r.L.buffer, r.R.buffer, env.buffer]);
  } catch (err) { self.postMessage({ id, error: String(err) }); }
};
