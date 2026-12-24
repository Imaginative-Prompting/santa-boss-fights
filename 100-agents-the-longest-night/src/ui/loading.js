// The opening: a letter sealed with red wax. The wax sets while the game loads; the first press breaks the seal,
// he writes to you, and the sheet burns away in front of the title.
//   setProgress(0..1, label)   ready() -> Promise, done when the letter is read or skipped   hide()   fail(text)
// Imported first by boot.js, so it has no imports of its own that must be there (the rest is fetched while it runs).
import { createDesk, ambient, timeline } from './desk.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const outBack = (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);

const css = document.createElement('style');
css.textContent = `
.lt{position:fixed;inset:0;z-index:100;background:#040506;overflow:hidden;cursor:none;transition:background .3s}
.lt canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.lt.burning{background:none;pointer-events:none}
.lt.simple{transition:opacity .9s ease}.lt.simple.gone{opacity:0;pointer-events:none}
.lt-msg{position:absolute;left:0;right:0;bottom:3.6vh;text-align:center;font:400 calc(var(--u,1px)*32)/1.25 "LN Caps","LN Text",Georgia,serif;
  letter-spacing:.09em;color:#ecd6a4;text-shadow:0 0 calc(var(--u,1px)*14) #000,0 1px 2px #000;opacity:0;transition:opacity .45s ease;pointer-events:none}
.lt-msg.on{opacity:1}
.lt-msg small{display:block;margin-top:calc(var(--u,1px)*6);font:italic 400 calc(var(--u,1px)*25)/1.3 "LN Text",Georgia,serif;letter-spacing:.01em;color:#d3bd8d}
.lt-msg.wait{animation:lt-breathe 2.6s ease-in-out infinite}
.lt-msg.corner{left:auto;right:4.2vw;bottom:5vh;text-align:right;font-size:calc(var(--u,1px)*28)}
.lt-msg.fail{opacity:1;animation:none;bottom:3.4vh;padding:0 18vw;text-wrap:balance;font:400 calc(var(--u,1px)*26)/1.5 "LN Text",Georgia,serif;letter-spacing:0;color:#e8dcc0}
.lt.simple .lt-msg.fail{bottom:44vh}
@keyframes lt-breathe{50%{opacity:.68}}
`;
document.head.append(css);
if (!document.querySelector('link[href*="fonts.css"]')) {
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = './vendor/fonts/fonts.css'; document.head.append(link);
}

const root = document.createElement('div'); root.className = 'lt';
let canvas = document.createElement('canvas');
const msg = document.createElement('div'); msg.className = 'lt-msg'; msg.setAttribute('role', 'status');
root.append(canvas, msg);

document.body.append(root);

// The drawing happens in a worker, so it stays smooth while the page is busy; without that, here; without WebGL, not at all.
let desk = null;
function drawHere(why) {
  if (why) { const c = document.createElement('canvas'); canvas.replaceWith(c); canvas = c; }
  try { desk = createDesk(canvas); } catch (err) { console.error(err); desk = null; }
  if (desk) { desk.resize = (w, h) => { canvas.width = w; canvas.height = h; }; if (letter) desk.setInk(letter.canvas, letter.lines); } else root.classList.add('simple');
  resize();
}
function drawAside() {
  if (typeof Worker === 'undefined' || !canvas.transferControlToOffscreen || new URLSearchParams(location.search).has('noworker')) return drawHere();
  let worker, dead = false;
  const giveUp = (why) => { if (dead || !alive) return; dead = true; try { worker?.terminate(); } catch { /* gone */ } drawHere(why || 'worker'); };
  try {
    worker = new Worker(new URL('./desk.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { if (e.data.fail) giveUp(e.data.fail); else desk.ready = true; };
    worker.onerror = (e) => { e.preventDefault?.(); giveUp(e.message); };
    const off = canvas.transferControlToOffscreen();
    worker.postMessage({ canvas: off }, [off]);
  } catch (err) { return giveUp(String(err)); }
  desk = {
    aside: true,
    resize(w, h) { if (!dead) worker.postMessage({ size: [w, h] }); },
    render(v, s) { worker.postMessage({ s }); },
    setInk(c, lines) { createImageBitmap(c, { premultiplyAlpha: 'premultiply' }).then((ink) => worker.postMessage({ ink, lines }, [ink]), () => giveUp('ink')); },
    dispose() { dead = true; worker.terminate(); },
  };
  resize();
}

// what the shader needs, one object that the timeline below writes to
const v = { lx: -.42, ly: .34, lz: .52, fx: 0, fy: 0, T: 0, Flick: 1, In: 0, Prog: 0, Stamp: 0, Break: 0, Flap: 0, Rise: 0, Front: 0, Unfold: 0, Write: 0, Burn: 0, Zoom: 1.04, z: 1.04, Show: 0, Gone: 0 };
let target = 0, last = performance.now();
let phase = 'load', phaseAt = 0, alive = true;       // load, stamp, wait, open, write, read, burn
let aim = null, aimAt = -1e9, shake = 0;
const self = { phase, phaseAt, write: 0, target, aim, shake };          // what the flame needs to know, see ambient()
let waitResolve = null, letter = null, G = null, heldAtStart = null, labels = null;
import('../text.js').then((m) => { labels = m.LOADING; }).catch(() => {});

// ---------------------------------------------------------------- size
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let w = innerWidth * dpr, h = innerHeight * dpr; const k = Math.min(1, 2200 / w);
  desk?.resize?.(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
  if (!document.documentElement.style.getPropertyValue('--u')) root.style.setProperty('--u', Math.min(innerWidth / 1920, innerHeight / 1080) + 'px');
}
addEventListener('resize', resize); drawAside();

// ---------------------------------------------------------------- the candle follows your hand
function onMove(e) {
  const asp = innerWidth / innerHeight;
  aim = { x: (e.clientX / innerWidth * 2 - 1) * asp, y: 1 - e.clientY / innerHeight * 2 }; aimAt = v.T;
}
addEventListener('pointermove', onMove);

function pads() { try { return [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected); } catch { return []; } }
function padPressed() {   // true once per new press
  let down = false;
  for (const p of pads()) if (p.buttons.some((b) => b.pressed || b.value > .5)) down = true;
  if (heldAtStart === null) { heldAtStart = down; return false; }
  const hit = down && !heldAtStart; heldAtStart = down; return hit;
}
function candle(dt) {
  for (const p of pads()) {
    const x = Math.abs(p.axes[0]) > .18 ? p.axes[0] : (Math.abs(p.axes[2] || 0) > .18 ? p.axes[2] : 0);
    const y = Math.abs(p.axes[1]) > .18 ? p.axes[1] : (Math.abs(p.axes[3] || 0) > .18 ? p.axes[3] : 0);
    if (x || y) { aim = { x: clamp(v.lx + x * dt * 12, -1.7, 1.7), y: clamp(v.ly - y * dt * 12, -.95, .95) }; aimAt = v.T; }
  }
  self.phase = phase; self.phaseAt = phaseAt; self.write = v.Write; self.target = target; self.shake = shake;
  self.aim = aim && v.T - aimAt < (phase === 'write' ? 2.5 : 6) ? aim : null;
  ambient(v, dt, self);
}

// ---------------------------------------------------------------- one press, any device
function press(e) {
  if (e && e.type === 'keydown') { if (e.repeat || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key) || /^F\d+$/.test(e.key) || e.metaKey || e.ctrlKey) return; }
  const mute = silent();
  try { G?.audio?.unlock?.(); } catch { /* sound can wait */ }
  if (e && mute && hint && !hint.used) { hint.used = true; return; }       // this click was for the sound, not for the letter
  if (waitResolve) { const r = waitResolve; waitResolve = null; r(e ? (e.type === 'keydown' ? 'keys' : 'mouse') : 'pad'); }
  else if (phase === 'open' || phase === 'write') skip();
  else if (phase === 'read') marks.burnNow = true;
}
addEventListener('keydown', press); addEventListener('pointerdown', press);

// Browsers allow sound only after a click or a key, a controller doesn't count. Whoever plays with one is told, once.
let hint = null;
function silent() { const c = G?.audio?.ctx; return !!G?.audio && (!c || c.state !== 'running'); }
function askForSound() {
  setTimeout(() => {
    if (!silent() || hint) return;
    hint = document.createElement('div'); hint.className = 'lt-sound'; hint.textContent = 'Click once, or press a key, to hear him'; document.body.append(hint);
    const wake = setInterval(() => { if (!silent()) { clearInterval(wake); const h = hint; h.classList.add('gone'); setTimeout(() => { h.remove(); hint = null; soundCss.remove(); }, 600); } }, 120);
  }, 700);
}
const soundCss = document.createElement('style');
soundCss.textContent = `.lt-sound{position:fixed;right:3.2vw;top:2.6vh;z-index:120;text-align:right;pointer-events:none;font:italic 400 calc(var(--u,1px)*25)/1.3 "LN Text",Georgia,serif;color:#ecd6a4;text-shadow:0 0 calc(var(--u,1px)*12) #000,0 1px 2px #000;transition:opacity .5s}.lt-sound.gone{opacity:0}`;
document.head.append(soundCss);

function sound(name, o) {   // the press that breaks the seal is also what allows sound, and that takes the browser a moment
  const until = performance.now() + 450;
  (function go() {
    const audio = G?.audio; if (!audio?.play) return;
    if (audio.ctx?.state === 'running') { try { audio.play(name, o); } catch { /* silent */ } }
    else if (performance.now() < until) setTimeout(go, 8);
  })();
}
function storm(shut) { try { G?.audio?.muffle?.(shut); } catch { /* silent */ } }   // you read indoors; when the sheet burns the night comes in
function say(html, cls = '') { msg.className = 'lt-msg' + (html ? ' on ' : ' ') + cls; if (html) msg.innerHTML = html; }

// ---------------------------------------------------------------- his handwriting: every glyph is drawn once, its colour says WHEN it is written
const PAGE = { w: 1376, h: 1600 };
async function layout(text) {
  const face = '"LN Hand","LN Text",cursive';
  try { await Promise.race([document.fonts.load(`60px ${face}`), new Promise((r) => setTimeout(r, 1500))]); } catch { /* falls back */ }
  const c = document.createElement('canvas'); c.width = PAGE.w; c.height = PAGE.h;
  const g = c.getContext('2d'); g.textBaseline = 'alphabetic';
  const L = 150, R = PAGE.w - 150;
  let size = 76, step = 0, y = 0, time = 0, draw = false; const lines = [], strikes = [];
  const words = (s) => { // "~x y~" = struck out
    const out = []; let struck = false;
    for (const part of s.split('~')) { for (const w of part.split(/\s+/)) if (w) out.push({ w, struck }); struck = !struck; }
    // punctuation after a struck word belongs to it
    return out.reduce((a, x) => { if (/^[.,!?;:]+$/.test(x.w) && a.length) a[a.length - 1].tail = x.w; else a.push(x); return a; }, []);
  };
  const wobble = (i) => Math.sin(i * 12.9898) * 43758.5453 % 1;
  function writeLine(ws, x0, px, speed) {
    g.font = `${px}px ${face}`;
    const n = lines.length, marks = [], strokes = []; let x = x0, t = 0;
    const space = g.measureText(' ').width;
    ws.forEach(({ w, struck, tail }) => {
      const full = w + (tail || ''), sx = x; let done = 0;
      for (let i = 0; i < full.length; i++) {
        const to = g.measureText(full.slice(0, i + 1)).width, cw = to - done, dt = (cw / px) * .080 / speed;
        marks.push({ ch: full[i], x: x + done, w: cw, t, dt }); t += dt; done = to;
        if (/[.,;:!?]/.test(full[i])) t += (/[.!?]/.test(full[i]) ? .24 : .11) / speed;
      }
      if (struck) { t += .22; strokes.push({ a: sx - 8, b: sx + g.measureText(w).width + 10, t, dt: .17 }); if (draw) strikes.push(time + t); t += .36; }
      x += done + space; t += .018 / speed;
    });
    const dur = Math.max(t, .1), G2 = Math.round((n + .5) / 20 * 255);
    const col = (tt, red = 0) => `rgb(${Math.round(clamp(tt / dur) * 255)},${G2},${red})`;      // red: 0 ink, 128 red over ink, 255 red over paper
    if (draw) marks.forEach((m, i) => {
      const gr = g.createLinearGradient(m.x, 0, m.x + Math.max(m.w, 1), 0); gr.addColorStop(0, col(m.t)); gr.addColorStop(1, col(m.t + m.dt));
      const my = y + wobble(i + n * 31) * 2.6 + Math.sin(m.x * .006 + n) * 2;
      g.fillStyle = g.strokeStyle = gr; g.lineWidth = px * .020; g.lineJoin = 'round'; g.fillText(m.ch, m.x, my); g.strokeText(m.ch, m.x, my);
    });
    if (draw) for (const s of strokes) { // the red line through a word
      g.beginPath(); const my = y - px * .24, k = 22;
      for (let i = 0; i <= k; i++) { const f = i / k; g.lineTo(s.a + (s.b - s.a) * f, my + 7 - f * 15 + Math.sin(f * 7 + n) * 2.4 - (2.2 + 2.6 * Math.sin(f * 3.1416) ** .5)); }
      for (let i = k; i >= 0; i--) { const f = i / k; g.lineTo(s.a + (s.b - s.a) * f, my + 7 - f * 15 + Math.sin(f * 7 + n) * 2.4 + (1.6 + 3.2 * Math.sin(f * 3.1416) ** .5)); }
      for (const [mode, red] of [['source-atop', 128], ['destination-over', 255]]) {
        const gr = g.createLinearGradient(s.a, 0, s.b, 0); gr.addColorStop(0, col(s.t, red)); gr.addColorStop(1, col(s.t + s.dt, red));
        g.globalCompositeOperation = mode; g.fillStyle = gr; g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    lines.push({ start: time, dur }); time += dur + .10 / speed; return x;
  }
  function paragraph(s, px, x0 = L, speed = 1) {
    g.font = `${px}px ${face}`; const space = g.measureText(' ').width; let row = [], w = 0, first = true;
    const flush = () => { if (row.length) { writeLine(row, x0, px, speed); y += Math.round(px * 1.36); row = []; w = 0; first = false; } };
    for (const it of words(s)) { const ww = g.measureText(it.w + (it.tail || '')).width; if (row.length && w + ww > R - x0) flush(); row.push(it); w += ww + space; }
    flush(); return first;
  }
  function page(top, on) {
    draw = on; y = top; time = .15; lines.length = 0; step = Math.round(size * 1.36);
    if (text.date) { const px = Math.round(size * .7); g.font = `${px}px ${face}`; const w = g.measureText(text.date).width; writeLine(words(text.date), R - w, px, 1.6); y += Math.round(step * 1.15); }
    if (text.to) { paragraph(text.to, Math.round(size * 1.08), L - 14, 1.1); y += Math.round(step * .26); time += .15; }
    for (const p of text.lines) { paragraph(p, size); y += Math.round(step * .34); time += .22; }
    if (text.sign) { y += Math.round(step * .40); const px = Math.round(size * 1.75); g.font = `${px}px ${face}`; const w = g.measureText(text.sign).width; time += .15; writeLine(words(text.sign), R - w - 70, px, .7); }
    return y;
  }
  // as large as the page allows, then the block in the middle of the sheet
  const FIRST = 200, LAST = PAGE.h - 150;
  while (page(FIRST, false) > LAST && size > 50) size -= 3;
  page(FIRST + Math.round((LAST - y) * .46), true);
  return { canvas: c, lines, strikes, end: time, bottom: y };
}

// ---------------------------------------------------------------- the clock of the whole opening
function frame(now) {
  if (!alive) return;
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, phase === 'load' ? .05 : .5); last = now; phaseAt += dt; shake *= Math.exp(-dt * 9);
  candle(dt); timeline(v, phase, phaseAt, dt);
  const t = phaseAt;
  if (phase === 'stamp') { if (t > .45) go('wait'); }
  else if (phase === 'open') {
    if (t > .28 && !marks.flap) { marks.flap = 1; sound('letter.open'); }
    if (t > 1.15 && !marks.fold) { marks.fold = 1; sound('letter.unfold'); }
    if (letter && marks.hurry) skip(); else if (t > 1.85 && letter) go('write');
  } else if (phase === 'write') {
    if (letter.strikes.length && v.Write > letter.strikes[0]) { letter.strikes.shift(); sound('quill.strike'); }
    if (v.Write > letter.end) { marks.quill?.stop?.(.15); go('read'); }
  } else if (phase === 'burn' && t > 2.4) return end();
  if (padPressed()) press(null);
  desk?.render(v, self);
}
const marks = {};
function go(name) { phase = name; phaseAt = 0; }
requestAnimationFrame((n) => { last = n; frame(n); });

function skip() {   // the first press finishes the writing, the next one burns the sheet
  if (phase === 'open' && !letter) { if (marks.hurry) marks.burnNow = true; marks.hurry = true; return; }     // still unfolding: remembered
  marks.quill?.stop?.(.1); v.Write = Math.max(v.Write, letter.end); marks.skipped = v.T; go('read');
}
const waitPress = () => new Promise((r) => { waitResolve = r; });
function end() {
  alive = false; root.remove(); css.remove(); desk?.dispose();
  removeEventListener('resize', resize); removeEventListener('pointermove', onMove); removeEventListener('keydown', press); removeEventListener('pointerdown', press);
}

// ---------------------------------------------------------------- what boot.js calls
export function setProgress(value) {   // the words come from text.js, the names of modules mean nothing to a player
  target = Math.max(target, clamp(value));
  const text = labels?.[Math.min(labels.length - 1, Math.floor(target * labels.length))];
  if (text && phase === 'load' && v.T > 1 && target < 1 && !msg.classList.contains('fail') && msg.textContent !== text) say(text);
}

export function fail(text) { say('', 'fail'); msg.textContent = text; msg.className = 'lt-msg fail'; }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function dateLine(d) {   // he dates his letters
  const n = d.getDate(), th = n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return `The ${n}${th} of ${MONTHS[d.getMonth()]}`;
}
const memory = {
  read() { try { return JSON.parse(localStorage.getItem('longest-night.letter')) || {}; } catch { return {}; } },
  write(o) { try { localStorage.setItem('longest-night.letter', JSON.stringify(o)); } catch { /* private window */ } },
};

export async function ready() {
  target = 1;
  try { ({ G } = await import('../core/game.js')); G.covered = !!desk; } catch { G = null; }     // nothing behind the sheet needs drawing yet
  if (!desk) {       // no shader: a plain line of text does the same job
    say('Break the seal<small>any key, click or button</small>', 'wait'); requestAnimationFrame(function poll() { if (padPressed()) press(null); if (waitResolve) requestAnimationFrame(poll); });
    await waitPress(); return;
  }
  await until(() => v.Prog > .985); go('stamp'); await until(() => phase === 'wait');
  say('Break the seal<small>any key, click or button</small>', 'wait');
  const from = performance.now(); heldAtStart = null; const device = await waitPress(); const waited = (performance.now() - from) / 1000;
  if (device === 'pad') askForSound();
  storm(.62);
  say(''); shake = 1; go('open'); sound('letter.crack'); G?.input?.rumble?.(.7, .5, 110);
  const past = memory.read();
  const life = G?.list?.memory || {}, now = new Date();
  let text;
  try { text = (await import('../text.js')).LETTER({ waited, device, visits: past.visits || 0, deaths: life.deaths || 0, wins: life.wins || 0, worst: life.worst, date: now }); }
  catch (err) { console.error(err); text = { to: 'To the last name on my list,', lines: ['The door is open. Come.'], sign: 'N.' }; }
  text = { date: dateLine(now), ...text };
  memory.write({ ...past, visits: (past.visits || 0) + 1 });
  letter = await layout(text); desk.setInk(letter.canvas, letter.lines);
  await until(() => phase === 'write' || phase === 'read');
  if (phase === 'write') { try { marks.quill = G?.audio?.loop?.('letter.write', { gain: 1 }); } catch { /* silent */ } }
  await until(() => phase === 'read');
  say('Let it burn<small>any key, click or button</small>', 'corner wait'); if (!marks.burnNow) await waitPress();
  if (G) { G.covered = false; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }
  const key = marks.skipped !== undefined && v.Write < letter.end + 3.5 ? 'letterSkipped' : waited < .8 ? 'sealRushed' : waited > 9 ? 'sealPatient' : 'letterRead';
  remember(key);
}

// What you did with his letter is the first thing he writes down when you stand in front of him.
function remember(key) {
  if (!G?.bus?.on) return;
  let told = false;
  G.bus.on('state', (e) => {
    if (told || (e?.now ?? e) !== 'fight') return;
    told = true; (G.after || ((s, fn) => setTimeout(fn, s * 1000)))(3.2, () => { try { G.list?.note?.(key); } catch { /* he forgets */ } });
  });
}

export function hide() {
  if (phase === 'burn') return;
  say(''); marks.quill?.stop?.(.1); if (G) G.covered = false; storm(0);
  if (!desk || phase === 'load') { root.classList.add('simple', 'gone'); setTimeout(end, 950); return; }
  v.fx = clamp(v.lx, -1.2, 1.2); v.fy = clamp(v.ly, -.8, .8);      // it catches fire where you hold the candle
  root.classList.add('burning'); sound('letter.burn'); go('burn');
}

const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
function until(test) { return new Promise((r) => { const f = () => (test() || !alive ? r() : requestAnimationFrame(f)); f(); }); }
export const debug = { v, go: (p) => go(p), layout, get phase() { return phase; } };
