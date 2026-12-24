// Draws the opening letter on a thread of its own, so the candle keeps burning and the pen keeps writing while the page is
// busy loading the game. loading.js only says what phase it is in; the clock of each phase runs here.
import { createDesk, ambient, timeline } from './desk.js';

let desk = null, canvas = null, last = 0, size = null, phase = 'load', phaseAt = 0;
const v = { lx: -.42, ly: .34, lz: .52, fx: 0, fy: 0, T: 0, Flick: 1, In: 0, Prog: 0, Stamp: 0, Break: 0, Flap: 0, Rise: 0, Front: 0, Unfold: 0, Write: 0, Burn: 0, Zoom: 1.04, z: 1.04, Show: 0, Gone: 0 };
let s = { phase: 'load', phaseAt: 0, write: 0, target: 0, aim: null, shake: 0 };

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
  if (s.phase !== phase) {
    phase = s.phase; phaseAt = s.phaseAt;
    if (phase === 'burn') { v.fx = Math.max(-1.2, Math.min(1.2, v.lx)); v.fy = Math.max(-.8, Math.min(.8, v.ly)); }     // it catches fire where you hold the candle
  } else phaseAt += dt;
  if (s.write > v.Write + .06) v.Write = s.write;
  ambient(v, dt, s); timeline(v, phase, phaseAt, dt);
  if (size) { canvas.width = size[0]; canvas.height = size[1]; size = null; }
  desk.render(v);
}

onmessage = (e) => {
  const m = e.data;
  if (m.size) size = m.size;
  if (m.s) s = m.s;
  if (m.canvas) {
    canvas = m.canvas;
    try { desk = createDesk(canvas); if (!desk) throw new Error('no WebGL 2 in a worker'); } catch (err) { postMessage({ fail: String((err && err.message) || err) }); return; }
    postMessage({ ok: true }); last = performance.now(); requestAnimationFrame(loop);
  }
  if (m.ink && desk) { desk.setInk(m.ink, m.lines); m.ink.close(); }
};
