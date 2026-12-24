// @module key=input order=2
// Input: keyboard + mouse, every standard controller, and a virtual player for tests, all behind one set of actions.
//
//   once per rendered frame, before the simulation:  input.poll(realDt)
//   at the start of every simulation step:           input.tick(dt)            (tick(dt, true) while the step is frozen by hitstop)
//   input.setMode('game')  mouse is locked, actions work          input.setMode('menu')  cursor is free, 'nav' events work
//
// Three promises:
//   1. No press is ever lost (a frame without a simulation step) or seen twice (a frame with two of them).
//   2. A press waits BUFFER seconds for the moment it can be carried out: take(action). The newest press wins: newest([...]).
//   3. What the player touches last is the device everything on screen talks about: device, label(), glyph(), 'device' event.

const BUFFER = 0.22;            // seconds a press stays good
const HOLD_SPRINT = 0.20;       // where dodge and sprint share a button: keep holding it this long to sprint
const MOUSE_RAD = 0.0022;       // radians per pixel at sensitivity 1
const STICK_YAW = 3.3;          // radians per second at full tilt
const STICK_PITCH = 1.9;
const STORE = 'longest-night.bindings.1';

export const ACTIONS = ['attack', 'heavy', 'guard', 'dodge', 'sprint', 'heal', 'lock', 'interact', 'pause'];
export const MOVES = ['forward', 'back', 'left', 'right'];

// Firefox opens its own menu on Shift + right click and does not ask the page. Running with Shift and guarding with the right
// button would do that in the middle of the fight, so there you run by holding the dodge key, as on the controller.
const FIREFOX = typeof navigator !== 'undefined' && /Firefox\//.test(navigator.userAgent || '');

/** action -> { kb: [codes], pad: [buttons] }. 'hold' and 'toggle' say how a button has to be used for it. */
export const DEFAULT_BINDINGS = {
  attack:   { name: 'Attack',         kb: ['Mouse0', 'KeyJ'],           pad: ['RB'] },
  heavy:    { name: 'Heavy attack',   kb: ['KeyF', 'KeyK'],             pad: ['RT', 'Y'] },
  guard:    { name: 'Guard, deflect', kb: ['Mouse2', 'KeyL'],           pad: ['LB', 'LT'] },
  dodge:    { name: 'Dodge',          kb: ['Space'],                    pad: ['B'] },
  sprint:   { name: 'Sprint',         kb: FIREFOX ? ['Space', 'KeyC'] : ['ShiftLeft', 'ShiftRight'],  pad: ['B', 'LS'], style: { B: 'hold', LS: 'toggle', Space: 'hold' } },
  heal:     { name: 'Drink cocoa',    kb: ['KeyR'],                     pad: ['X'] },
  lock:     { name: 'Lock on',        kb: ['KeyQ', 'Mouse1', 'Tab'],    pad: ['RS'] },
  interact: { name: 'Interact',       kb: ['KeyE', 'Enter'],                     pad: ['A'] },
  pause:    { name: 'Pause',          kb: ['Escape', 'KeyP'],           pad: ['START'] },
  forward:  { name: 'Forward',        kb: ['KeyW'],                     pad: ['LSTICK'] },
  back:     { name: 'Back',           kb: ['KeyS'],                     pad: ['LSTICK'] },
  left:     { name: 'Left',           kb: ['KeyA'],                     pad: ['LSTICK'] },
  right:    { name: 'Right',          kb: ['KeyD'],                     pad: ['LSTICK'] },
};

const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'LS', 'RS', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'HOME', 'TOUCH'];

const PAD_LABELS = {
  xbox: { START: 'MENU', BACK: 'VIEW', LS: 'L3', RS: 'R3', UP: 'D-PAD UP', DOWN: 'D-PAD DOWN', LEFT: 'D-PAD LEFT', RIGHT: 'D-PAD RIGHT', LSTICK: 'L STICK', RSTICK: 'R STICK' },
  ps: { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', LS: 'L3', RS: 'R3', START: 'OPTIONS', BACK: 'CREATE', UP: 'D-PAD UP', DOWN: 'D-PAD DOWN', LEFT: 'D-PAD LEFT', RIGHT: 'D-PAD RIGHT', LSTICK: 'L STICK', RSTICK: 'R STICK' },
  switch: { A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', LS: 'L STICK', RS: 'R STICK', START: '+', BACK: '-', UP: 'D-PAD UP', DOWN: 'D-PAD DOWN', LEFT: 'D-PAD LEFT', RIGHT: 'D-PAD RIGHT', LSTICK: 'L STICK', RSTICK: 'R STICK' },
};

const KEY_LABELS = {
  Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'MOUSE 4', Mouse4: 'MOUSE 5', MouseMove: 'MOUSE',
  Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT', ControlLeft: 'CTRL', ControlRight: 'CTRL', AltLeft: 'ALT', AltRight: 'ALT',
  Escape: 'ESC', Enter: 'ENTER', NumpadEnter: 'ENTER', Tab: 'TAB', Backspace: 'BACKSPACE', CapsLock: 'CAPS',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
};

const NAV_KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', Escape: 'back', Backspace: 'back', KeyQ: 'tabL', KeyE: 'tabR',
};
const NAV_PAD = {
  UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right', A: 'confirm', B: 'back', LB: 'tabL', RB: 'tabR', START: 'start', X: 'alt', Y: 'alt2',
};
const REPEATS = new Set(['up', 'down', 'left', 'right']);

// strong motor, weak motor, milliseconds, and how it dies away (1 = straight line, higher = shorter punch)
const RUMBLES = {
  light:   [0.00, 0.35, 70, 1],
  heavy:   [0.45, 0.30, 140, 1.4],
  hit:     [0.35, 0.45, 100, 1.3],
  deflect: [0.55, 0.85, 130, 1.6],
  perfect: [0.80, 1.00, 230, 2],
  hurt:    [0.90, 0.55, 300, 1.4],
  step:    [0.22, 0.00, 90, 1.2],
  roar:    [0.55, 0.75, 1300, 0.7],
  boom:    [1.00, 0.60, 420, 1.6],
  death:   [1.00, 0.40, 1100, 1],
  heal:    [0.00, 0.22, 420, 0.8],
  tick:    [0.00, 0.18, 30, 1],
};

const hasWindow = typeof window !== 'undefined';
const IS_MAC = hasWindow && /Mac/i.test(navigator.platform || navigator.userAgent || '');
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const nowMs = () => performance.now();
const clone = (b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, { ...v, kb: [...v.kb], pad: [...v.pad], ...(v.style ? { style: { ...v.style } } : {}) }]));

// ---------------------------------------------------------------------------------------------------------------------------------

const listeners = { nav: [], pause: [], device: [], any: [], bindings: [] };
const act = {};
for (const a of ACTIONS) {
  act[a] = { src: new Set(), queue: [], down: false, pressed: false, released: false, downAt: -1e9, at: -1e9, eaten: true, order: 0, mx: 0, my: 0, held: false };
}

const cfg = { mouseSens: 1, padSens: 1, invertY: false, invertX: false, rumble: 1, padDeadzone: 0.14 };
const keys = new Set();                 // everything physically down on keyboard and mouse
const muted = new Set();                // was down when the mode changed: ignored until let go
const pad = { index: -1, kind: 'xbox', id: '', connected: false, down: new Set(), since: {}, lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };
const holding = new Map();              // keys with style 'hold' -> when they went down
const moveOrder = [];                   // movement keys in the order they went down: the last one wins over its opposite
const bot = { mx: 0, my: 0, on: false };

let bindings = clone(DEFAULT_BINDINGS);
let kbMap = {}, padMap = {};
let canvas = null, started = false;
let mode = 'menu', device = 'kbm';
let simTime = 0, order = 0;
let lookX = 0, lookY = 0, stickEdge = 0;
let navQuietUntil = 0, navHeld = null, navNext = 0, stickNav = null;
let lastPause = -1e9, lastPoll = -1e9;
let lockedMenu = false, locked = false, rawMouse = !IS_MAC, wantLockUntil = 0, lockTry = 0, lockBusy = false;
let sprintLatch = false;
let captureFn = null, layout = null;
let startConfirms = () => false;        // screens on which START is the same as A
let mouseTravel = 0;
const rumbles = [];
let rumbleSentAt = -1e9, rumbleWas = 0;

function emit(name, ...args) {
  for (const fn of [...listeners[name]]) {
    try { fn(...args); } catch (err) { console.error('[input] listener for ' + name, err); }
  }
}

function buildMaps() {
  kbMap = {}; padMap = {};
  for (const [action, b] of Object.entries(bindings)) {
    for (const code of b.kb) (kbMap[code] = kbMap[code] || []).push(action);
    if (act[action]) for (const btn of b.pad) (padMap[btn] = padMap[btn] || []).push({ action, style: (b.style && b.style[btn]) || 'press' });
  }
}
buildMaps();

function setDevice(d) {
  if (device === d) return;
  device = d;
  emit('device', d, pad.kind);
}

// ------------------------------------------------------------------------------------------------- actions

function press(action, src) {
  const a = act[action];
  if (!a) return;
  a.src.add(src);
  a.queue.push(1);
}

function release(action, src) {
  const a = act[action];
  if (!a || !a.src.delete(src)) return;
  if (!a.src.size) a.queue.push(0);
}

function releaseAll() {
  for (const a of ACTIONS) {
    const s = act[a];
    if (s.src.size) { s.src.clear(); s.queue.push(0); }
  }
  moveOrder.length = 0;
  holding.clear();
  sprintLatch = false;
}

function firePause(why) {
  const t = nowMs();
  if (mode !== 'game' || t - lastPause < 300) return;
  lastPause = t;
  emit('pause', why);
}

function fireNav(dir) {
  if (nowMs() < navQuietUntil) return;
  emit('nav', dir, device);
}

/** One physical button or key goes down. Returns true if the browser should not act on it. */
function physDown(dev, code) {
  if (captureFn) {
    const fn = captureFn;
    captureFn = null;
    muted.add(dev + code);
    fn(dev === 'kb' ? { device: 'kb', code } : { device: 'pad', code });
    return true;
  }
  emit('any', dev === 'kb' ? 'kbm' : 'pad', code);

  if (mode === 'game') {
    if (dev === 'kb') {
      const list = kbMap[code];
      if (!list) return code === 'Tab';
      for (const action of list) {
        if (action === 'pause') firePause('button');
        else if (act[action]) { if (bindings[action].style?.[code] === 'hold') holding.set(code, nowMs()); else press(action, 'kb' + code); }
        else if (MOVES.includes(action)) { const i = moveOrder.indexOf(action); if (i >= 0) moveOrder.splice(i, 1); moveOrder.push(action); }
      }
      return true;
    }
    for (const { action, style } of padMap[code] || []) {
      if (action === 'pause') firePause('button');
      else if (style === 'press') press(action, 'pad' + code);
      else if (style === 'toggle') {
        sprintLatch = !sprintLatch;
        if (sprintLatch) press(action, 'pad' + code); else release(action, 'pad' + code);
      }
      // 'hold' is handled in pollPad, once the button has been down long enough
    }
    return true;
  }

  // menu
  if (dev === 'kb') {
    const dir = NAV_KEYS[code];
    if (!dir) return code === 'Tab';
    // The Esc that opened the pause menu must not close it again.
    if (dir === 'back' && nowMs() - lastPause < 300) return true;
    fireNav(dir);
    if (REPEATS.has(dir)) { navHeld = { dir, dev, code }; navNext = nowMs() + 380; }
    return true;
  }
  let dir = NAV_PAD[code];
  if (dir === 'start' && startConfirms()) dir = 'confirm';
  if (dir) {
    if (dir === 'start' && nowMs() - lastPause < 300) return true;
    fireNav(dir);
    if (REPEATS.has(dir)) { navHeld = { dir, dev, code }; navNext = nowMs() + 380; }
  }
  return true;
}

function physUp(dev, code) {
  muted.delete(dev + code);
  if (navHeld && navHeld.dev === dev && navHeld.code === code) navHeld = null;
  if (dev === 'kb') {
    holding.delete(code);
    for (const action of kbMap[code] || []) {
      if (act[action]) release(action, 'kb' + code);
      else {
        // still held by another key bound to the same direction?
        if (!(bindings[action].kb.some((c) => c !== code && keys.has(c)))) { const i = moveOrder.indexOf(action); if (i >= 0) moveOrder.splice(i, 1); }
      }
    }
    return;
  }
  for (const { action, style } of padMap[code] || []) if (style !== 'toggle') release(action, 'pad' + code);
}

// ------------------------------------------------------------------------------------------------- keyboard and mouse

const isTyping = (e) => {
  const t = e.target;
  return !!(t && (t.isContentEditable || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/.test(t.type))));
};

function onKeyDown(e) {
  if (isTyping(e)) return;
  // Leave the browser its own shortcuts.
  if (e.metaKey || e.ctrlKey || (e.altKey && e.code !== 'AltLeft' && e.code !== 'AltRight')) return;
  if (/^F\d+$/.test(e.code)) return;
  if (e.repeat) { if (mode === 'game' || NAV_KEYS[e.code] || e.code === 'Tab') e.preventDefault(); return; }
  if (keys.has(e.code)) return;
  keys.add(e.code);
  setDevice('kbm');
  if (physDown('kb', e.code)) e.preventDefault();
  if (mode === 'game' && !locked && e.code !== 'Escape') tryLock();
}

function onKeyUp(e) {
  // On a Mac the browser swallows the key-ups of everything that was held together with Cmd.
  if (e.code === 'MetaLeft' || e.code === 'MetaRight') { keys.clear(); releaseAll(); navHeld = null; return; }
  if (!keys.delete(e.code)) return;
  physUp('kb', e.code);
}

function onMouseDown(e) {
  const code = 'Mouse' + e.button;
  if (e.button > 2) e.preventDefault();
  setDevice('kbm');
  if (keys.has(code)) return;
  keys.add(code);
  if (captureFn) { e.preventDefault(); physDown('kb', code); return; }
  if (mode === 'game') {
    e.preventDefault();
    physDown('kb', code);
    if (!locked) tryLock();
  } else {
    emit('any', 'kbm', code);             // menus use ordinary DOM clicks...
    if (lockedMenu && e.button === 0) fireNav('confirm');   // ...except where there is no cursor to click with
  }
}

function onMouseUp(e) {
  const code = 'Mouse' + e.button;
  if (e.button > 2) e.preventDefault();       // the thumb buttons would leave the page in the middle of the fight
  if (keys.delete(code)) physUp('kb', code);
}

function onMouseMove(e) {
  const dx = e.movementX || 0, dy = e.movementY || 0;
  if (!dx && !dy) return;
  if (device !== 'kbm') {
    // A nudge of the desk must not flip all the button pictures.
    mouseTravel += Math.abs(dx) + Math.abs(dy);
    if (mouseTravel > 24) { mouseTravel = 0; setDevice('kbm'); }
  }
  if (mode !== 'game') return;
  // Some systems report one absurd jump when the lock begins.
  const max = innerWidth * 0.4;
  if (Math.abs(dx) > max || Math.abs(dy) > max) return;
  lookX += dx * MOUSE_RAD * cfg.mouseSens * (cfg.invertX ? -1 : 1);
  lookY += dy * MOUSE_RAD * cfg.mouseSens * (cfg.invertY ? -1 : 1);
}

function tryLock() {
  wantLockUntil = nowMs() + 2500;
  attemptLock();
}

/** After Esc a browser refuses the mouse for about a second: keep asking for a while, then wait for the next click. */
async function attemptLock() {
  if (lockBusy || locked || mode !== 'game' || !canvas || !canvas.requestPointerLock) return;
  if (document.hasFocus && !document.hasFocus()) return;
  lockBusy = true;
  lockTry = nowMs();
  try {
    const p = rawMouse ? canvas.requestPointerLock({ unadjustedMovement: true }) : canvas.requestPointerLock();
    if (p && p.then) await p;
  } catch (err) {
    if (err && err.name === 'NotSupportedError') rawMouse = false;
  }
  lockBusy = false;
  if (mode !== 'game' && !lockedMenu && document.pointerLockElement) document.exitPointerLock();
}

function onLockChange() {
  const was = locked;
  locked = !!document.pointerLockElement;
  if (locked) wantLockUntil = 0;
  if (was && !locked && mode === 'game') firePause('mouse');
}

function onBlur() {
  keys.clear(); muted.clear(); navHeld = null;
  releaseAll();
  if (input.autoPause) firePause('focus');
}

// ------------------------------------------------------------------------------------------------- controller

function padKind(id) {
  if (/045e|xbox|xinput|8bitdo/i.test(id)) return 'xbox';         // first: over Bluetooth it is an "Xbox Wireless Controller"
  if (/057e|nintendo|switch|joy-?con/i.test(id)) return 'switch';
  if (/054c|dualsense|dualshock|playstation|^wireless controller/i.test(id)) return 'ps';
  return 'xbox';
}

/** Round dead zone in the middle, small one at the rim (worn sticks never reach 1), straight line between them. */
function stick(x, y, dead, out) {
  const m = Math.hypot(x, y);
  if (m < dead) { out.x = 0; out.y = 0; out.m = 0; return out; }
  const n = clamp((m - dead) / (0.94 - dead), 0, 1);
  out.x = (x / m) * n; out.y = (y / m) * n; out.m = n;
  return out;
}
const L = { x: 0, y: 0, m: 0 }, R = { x: 0, y: 0, m: 0 };

// Some keyboards, wheels and drivers call themselves a gamepad and hold their axes at -1 for ever; pads without a known layout rest
// a trigger there. So a stick counts only once it has been seen at rest. A real one is at rest the first time we look.
const atRest = new Map();
function restOf(p) {
  let a = atRest.get(p.index);
  if (!a || a.id !== p.id) atRest.set(p.index, a = { id: p.id, L: false, R: false });
  if (!a.L && Math.hypot(p.axes[0] || 0, p.axes[1] || 0) < 0.35) a.L = true;
  if (!a.R && Math.hypot(p.axes[2] || 0, p.axes[3] || 0) < 0.35) a.R = true;
  return a;
}

function pickPad() {
  let list;
  try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch { return null; }
  let current = null, busy = null, standard = null, any = null;
  for (const p of list) {
    if (!p || !p.connected || p.buttons.length < 8) continue;
    const rest = restOf(p);
    any = any || p;
    if (p.mapping === 'standard') standard = standard || p;
    if (p.index === pad.index) current = p;
    if (!busy && (p.buttons.some((b) => b.pressed) || (rest.L && Math.hypot(p.axes[0] || 0, p.axes[1] || 0) > 0.6))) busy = p;
  }
  for (const i of atRest.keys()) if (!list[i] || !list[i].connected) atRest.delete(i);
  // The controller in use stays the one in use, unless it rests and another one is being played.
  if (current && (!busy || busy === current || current.buttons.some((b) => b.pressed))) return current;
  return busy || current || standard || any;
}

function pollPad(dt) {
  const p = pickPad();
  if (!p) {
    if (pad.connected) {
      for (const b of [...pad.down]) physUp('pad', b);
      if (sprintLatch) { sprintLatch = false; release('sprint', 'padLS'); }
      pad.connected = false; pad.index = -1; pad.down.clear(); pad.lx = pad.ly = pad.rx = pad.ry = pad.lt = pad.rt = 0;
      stickNav = null; L.x = L.y = L.m = R.x = R.y = R.m = 0;
      // Pulling the plug in the middle of the fight must not cost a life.
      if (device === 'pad') { firePause('unplugged'); setDevice('kbm'); }
    }
    return;
  }
  if (p.index !== pad.index || p.id !== pad.id) {
    pad.index = p.index; pad.id = p.id; pad.kind = padKind(p.id); pad.connected = true;
    if (device === 'pad') emit('device', device, pad.kind);
  }
  pad.connected = true;

  const t = nowMs();
  const n = Math.min(p.buttons.length, PAD_BUTTONS.length);
  for (let i = 0; i < n; i++) {
    const name = PAD_BUTTONS[i], b = p.buttons[i];
    const was = pad.down.has(name);
    const v = b.value || (b.pressed ? 1 : 0);
    if (i === 6) pad.lt = v; else if (i === 7) pad.rt = v;
    // Triggers: go down early, come up with some slack, so they feel like buttons and never flutter.
    const is = i === 6 || i === 7 ? (was ? v > 0.18 : v > 0.32) : b.pressed || v > 0.5;
    if (is && !was) {
      pad.down.add(name); pad.since[name] = t;
      setDevice('pad'); mouseTravel = 0;
      physDown('pad', name);
    } else if (!is && was) {
      pad.down.delete(name);
      physUp('pad', name);
    }
  }

  const rest = restOf(p);
  pad.lx = rest.L ? p.axes[0] || 0 : 0; pad.ly = rest.L ? p.axes[1] || 0 : 0;
  pad.rx = rest.R ? p.axes[2] || 0 : 0; pad.ry = rest.R ? p.axes[3] || 0 : 0;
  stick(pad.lx, pad.ly, Math.max(0.08, cfg.padDeadzone + 0.03), L);
  stick(pad.rx, pad.ry, Math.max(0.06, cfg.padDeadzone), R);
  if (L.m > 0.35 || R.m > 0.35) { setDevice('pad'); mouseTravel = 0; }

  if (mode === 'game') {
    for (const name of pad.down) {
      if (muted.has('pad' + name)) continue;
      for (const { action, style } of padMap[name] || []) {
        if (style === 'hold' && t - pad.since[name] > HOLD_SPRINT * 1000 && !act[action].src.has('pad' + name)) press(action, 'pad' + name);
      }
    }
    if (sprintLatch && L.m < 0.3) { sprintLatch = false; release('sprint', 'padLS'); }
    if (R.m > 0) {
      // Fine near the middle, quick at the rim, and a little quicker still if you keep it there.
      stickEdge = R.m > 0.96 ? Math.min(1, stickEdge + dt / 0.35) : 0;
      const gain = Math.pow(R.m, 1.7) / R.m * (1 + 0.35 * stickEdge) * cfg.padSens * dt;
      lookX += R.x * gain * STICK_YAW * (cfg.invertX ? -1 : 1);
      lookY += R.y * gain * STICK_PITCH * (cfg.invertY ? -1 : 1);
    } else stickEdge = 0;
  } else {
    // The left stick walks through menus: over 0.55 it counts, under 0.35 it has let go.
    const ax = Math.abs(L.x), ay = Math.abs(L.y), m = Math.max(ax, ay);
    if (m < 0.35) { if (navHeld && navHeld.dev === 'stick') navHeld = null; stickNav = null; }
    else if (m > 0.55) {
      const dir = ax > ay ? (L.x > 0 ? 'right' : 'left') : (L.y > 0 ? 'down' : 'up');
      if (dir !== stickNav) { stickNav = dir; fireNav(dir); navHeld = { dir, dev: 'stick', code: '' }; navNext = t + 380; }
    }
  }
}

function pollRumble() {
  const t = nowMs();
  let s = 0, w = 0, g = 0;
  for (let i = rumbles.length - 1; i >= 0; i--) {
    const r = rumbles[i];
    if (!r.t0) r.t0 = t;                 // its time starts when the motor hears of it: a short click needs its full first kick
    const k = (t - r.t0) / r.ms;
    if (k >= 1) { rumbles.splice(i, 1); continue; }
    const e = Math.pow(1 - Math.max(0, k), r.curve);
    s = Math.max(s, r.s * e); w = Math.max(w, r.w * e); g = Math.max(g, r.g * e);
  }
  const level = Math.max(s, w, g);
  if (level < 0.02 && rumbleWas < 0.02) return;
  if (t - rumbleSentAt < 45 && level <= rumbleWas) return;
  rumbleSentAt = t; rumbleWas = level;
  try {
    const p = navigator.getGamepads()[pad.index];
    const motor = p && p.vibrationActuator;
    if (!motor) return;
    const force = { startDelay: 0, duration: 110, strongMagnitude: clamp(s, 0, 1), weakMagnitude: clamp(w, 0, 1) };
    let done;
    if (!motor.playEffect) done = motor.pulse && motor.pulse(level, 110);
    else if (g > 0.02 && motor.effects && motor.effects.includes('trigger-rumble')) {
      done = motor.playEffect('trigger-rumble', { ...force, leftTrigger: 0, rightTrigger: clamp(g, 0, 1) });
    } else done = motor.playEffect('dual-rumble', force);
    if (done && done.catch) done.catch(() => {});
  } catch { /* a controller without motors */ }
}

// ---------------------------------------------------------------------------------------------------------------------------------

const move = { x: 0, y: 0, mag: 0 };
const lookOut = { x: 0, y: 0 };

function updateMove() {
  let x = 0, y = 0;
  for (const m of moveOrder) {                  // later entries overwrite their opposite: last key wins
    if (m === 'left') x = -1; else if (m === 'right') x = 1;
    else if (m === 'forward') y = 1; else if (m === 'back') y = -1;
  }
  let mag = Math.hypot(x, y);
  if (mag > 0) { x /= mag; y /= mag; mag = 1; }
  if (L.m > mag) { x = L.x; y = -L.y; mag = L.m; }
  if (bot.on && Math.hypot(bot.mx, bot.my) > 0) { x = bot.mx; y = bot.my; mag = Math.min(1, Math.hypot(x, y)); }
  if (mode !== 'game') { x = 0; y = 0; mag = 0; }
  move.x = x; move.y = y; move.mag = mag;
}

export const input = {
  /** Turn off for tests that run without focus. */
  autoPause: true,
  move,
  ACTIONS,

  init(el) {
    if (el) canvas = el;
    if (started || !hasWindow) return input;
    started = true;
    canvas = canvas || document.getElementById('game') || document.body;
    const o = { capture: true };
    addEventListener('keydown', onKeyDown, o);
    addEventListener('keyup', onKeyUp, o);
    addEventListener('mousedown', onMouseDown, o);
    addEventListener('mouseup', onMouseUp, o);
    addEventListener('mousemove', onMouseMove, { capture: true, passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault(), o);
    addEventListener('auxclick', (e) => { if (mode === 'game') e.preventDefault(); }, o);
    addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', () => { if (document.hidden) onBlur(); });
    document.addEventListener('pointerlockchange', onLockChange);
    // In full screen Esc shall pause the game, not end the full screen (holding it still does). Chrome and Edge offer that.
    document.addEventListener('fullscreenchange', () => {
      try {
        const k = navigator.keyboard;
        if (!k || !k.lock) return;
        if (document.fullscreenElement) { const p = k.lock(['Escape']); if (p && p.catch) p.catch(() => {}); } else if (k.unlock) k.unlock();
      } catch { /* then Esc does what it does everywhere */ }
    });
    addEventListener('gamepadconnected', () => { lastPoll = Math.min(lastPoll, nowMs() - 1000); });

    try { const saved = JSON.parse(localStorage.getItem(STORE) || 'null'); if (saved) applySaved(saved); } catch { /* private window */ }
    try { navigator.keyboard && navigator.keyboard.getLayoutMap && navigator.keyboard.getLayoutMap().then((m) => { layout = m; emit('bindings'); }).catch(() => {}); } catch { /* not in this browser */ }

    // The settings module is somebody else's; without it the defaults above stay.
    import('./settings.js').then(({ settings }) => {
      if (!settings) return;
      for (const key of Object.keys(cfg)) {
        const set = (v) => { if (v !== undefined && v !== null && !Number.isNaN(v)) cfg[key] = typeof cfg[key] === 'number' ? +v : !!v; };
        try { set(settings.get(key)); settings.on(key, (v) => set(v)); } catch { /* key does not exist there */ }
      }
    }).catch(() => {});

    // Before the game loop runs (loading screen, or a loop that has stopped) controllers still have to work.
    const idle = () => { if (nowMs() - lastPoll > 120) input.poll(1 / 60, true); requestAnimationFrame(idle); };
    requestAnimationFrame(idle);
    return input;
  },

  /** Once per rendered frame. */
  poll(dt = 1 / 60, own = false) {
    if (!own) lastPoll = nowMs();
    if (!hasWindow) return;
    pollPad(Math.min(dt, 0.1));
    for (const [code, t0] of holding) {
      if (nowMs() - t0 < HOLD_SPRINT * 1000) continue;
      holding.delete(code);
      for (const action of kbMap[code] || []) if (bindings[action].style?.[code] === 'hold') press(action, 'kb' + code);
    }
    updateMove();
    pollRumble();
    const t = nowMs();
    // Repeat only what was really held: one long hitch between down and up must not count as holding.
    if (navHeld && mode === 'menu') { navHeld.n = (navHeld.n || 0) + 1; if (t >= navNext && navHeld.n > 5) { navNext = t + 95; fireNav(navHeld.dir); } }
    if (mode === 'game' && !locked && t < wantLockUntil && t - lockTry > 200) attemptLock();
  },

  /** At the start of every simulation step. frozen = true (hitstop): presses are taken in but do not grow old. */
  tick(dt = 1 / 60, frozen = false) {
    if (!frozen) simTime += dt;
    updateMove();
    for (const name of ACTIONS) {
      const a = act[name];
      a.pressed = false; a.released = false;
      for (const e of a.queue) {
        if (e) { a.pressed = true; a.at = simTime; a.downAt = simTime; a.eaten = false; a.order = ++order; a.mx = move.x; a.my = move.y; }
        else a.released = true;
      }
      a.queue.length = 0;
      a.down = a.src.size > 0;
    }
  },

  /** True while the button is down. A tap shorter than a step still counts for one step. */
  held(a) { const s = act[a]; return !!s && (s.down || s.pressed); },
  /** True for exactly one simulation step. Code that runs per frame wants take() instead. */
  pressed(a) { const s = act[a]; return !!s && s.pressed; },
  released(a) { const s = act[a]; return !!s && s.released; },
  heldTime(a) { const s = act[a]; return s && s.down ? simTime - s.downAt : 0; },
  /** Pressed within the last `window` seconds and not used yet. Does not use it up. */
  buffered(a, window = BUFFER) { const s = act[a]; return !!s && !s.eaten && simTime - s.at <= window + 1e-6; },
  /** Same, and uses it up: true exactly once per press. */
  take(a, window = BUFFER) { if (!input.buffered(a, window)) return false; act[a].eaten = true; return true; },
  /** The last thing the player asked for among these actions, or null. */
  newest(list = ACTIONS, window = BUFFER) {
    let best = null, o = -1;
    for (const a of list) if (input.buffered(a, window) && act[a].order > o) { best = a; o = act[a].order; }
    return best;
  },
  /** Seconds (of simulation) since the last press of this action. */
  sincePress(a) { const s = act[a]; return s ? simTime - s.at : Infinity; },
  /** Forget everything that is waiting: one action, or all of them. */
  flush(a) { for (const n of a ? [a] : ACTIONS) if (act[n]) act[n].eaten = true; },

  /** Radians to turn since the last call: x > 0 = to the right, y > 0 = down. */
  takeLook() { lookOut.x = lookX; lookOut.y = lookY; lookX = 0; lookY = 0; return lookOut; },

  get mode() { return mode; },
  get locked() { return locked; },
  setMode(m, { quiet = 0.2, keepLock = false } = {}) {
    lockedMenu = m === 'menu' && keepLock;
    if (m === mode) {
      if (m === 'game') { if (!locked) tryLock(); } else if (!keepLock) input.freeCursor();
      return;
    }
    mode = m;
    lookX = lookY = 0;
    releaseAll();
    input.flush();
    for (const a of ACTIONS) act[a].queue.length = 0;
    navHeld = null; stickNav = L.m > 0.35 ? 'held' : null;
    for (const c of keys) muted.add('kb' + c);
    for (const b of pad.down) muted.add('pad' + b);
    if (m === 'game') {
      document.body.style.cursor = 'none';
      // Keys that are already down keep walking: nobody wants to press W again after a pause.
      for (const mv of MOVES) if (bindings[mv].kb.some((c) => keys.has(c))) moveOrder.push(mv);
      tryLock();
    } else {
      navQuietUntil = nowMs() + quiet * 1000;
      if (!keepLock) input.freeCursor();
    }
  },
  /** Menus with things to click: give the cursor back. */
  freeCursor() {
    if (mode === 'game') return;
    lockedMenu = false;
    wantLockUntil = 0;
    document.body.style.cursor = '';
    if (document.pointerLockElement) document.exitPointerLock();
  },

  /** on('nav', (dir, device)) on('pause', (why)) on('device', (device, padKind)) on('any', (device, code)) on('bindings', ()). Returns a function that ends it. */
  on(name, fn) {
    if (!listeners[name]) throw new Error('input.on: no event called ' + name);
    listeners[name].push(fn);
    return () => { const i = listeners[name].indexOf(fn); if (i >= 0) listeners[name].splice(i, 1); };
  },

  // ----------------------------------------------------------------------------------------------- what to show

  get device() { return device; },
  get padKind() { return pad.kind; },
  get padConnected() { return pad.connected; },
  /** Browsers start sound only after a key or a click; a controller does not count. */
  get canPlaySound() { return !!(navigator.userActivation ? navigator.userActivation.hasBeenActive : true); },

  labelOf(dev, code) {
    if (dev === 'pad') return (PAD_LABELS[pad.kind] || PAD_LABELS.xbox)[code] || code;
    if (KEY_LABELS[code]) return KEY_LABELS[code];
    const mapped = layout && layout.get && layout.get(code);
    if (mapped) return mapped.toUpperCase();
    return code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'NUM ').toUpperCase();
  },
  /** 'LMB', 'SPACE', 'RB', 'R1', ... for the device in use (or for dev = 'kbm' | 'pad'). */
  label(action, dev = device) {
    const g = input.glyph(action, dev);
    return g ? g.text : '';
  },
  /** { kind: 'mouse' | 'key' | 'pad', id: 'Mouse0' | 'KeyF' | 'RB', text, pad: 'xbox' | 'ps' | 'switch', style: 'press' | 'hold' | 'toggle' } */
  glyph(action, dev = device, slot = 0) {
    const b = bindings[action];
    if (action === 'move') return dev === 'pad' ? { kind: 'pad', id: 'LSTICK', text: input.labelOf('pad', 'LSTICK'), pad: pad.kind, style: 'press' }
      : { kind: 'key', id: 'WASD', text: MOVES.map((m) => input.labelOf('kb', bindings[m].kb[0])).filter((v, i, a) => a.indexOf(v) === i).join(''), style: 'press' };
    if (action === 'look') return dev === 'pad' ? { kind: 'pad', id: 'RSTICK', text: input.labelOf('pad', 'RSTICK'), pad: pad.kind, style: 'press' } : { kind: 'mouse', id: 'MouseMove', text: 'MOUSE', style: 'press' };
    if (!b) return null;
    if (dev === 'pad') { const id = b.pad[slot]; return id ? { kind: 'pad', id, text: input.labelOf('pad', id), pad: pad.kind, style: (b.style && b.style[id]) || 'press' } : null; }
    const id = b.kb[slot];
    return id ? { kind: /^Mouse/.test(id) ? 'mouse' : 'key', id, text: input.labelOf('kb', id), style: (b.style && b.style[id]) || 'press' } : null;
  },

  // ----------------------------------------------------------------------------------------------- controls screen

  /** Live data, read only: action -> { name, kb: [codes], pad: [buttons], style }. */
  get bindings() { return bindings; },
  /** Is this key, mouse button ('Mouse0') or controller button ('RB') physically down right now? Works in menus too. */
  isDown(code) { return keys.has(code) || pad.down.has(code); },
  /** Actions whose buttons are physically down right now, in any mode. */
  activeActions() { return Object.keys(bindings).filter((a) => bindings[a].kb.some((c) => keys.has(c)) || bindings[a].pad.some((c) => pad.down.has(c))); },
  sticks: pad,
  /** The next key or button goes to fn({ device: 'kb' | 'pad', code }) and nowhere else. Returns a function that calls it off. */
  capture(fn) { captureFn = fn; return () => { if (captureFn === fn) captureFn = null; }; },
  /** Give an action another key or button. Whatever used it before gets the old one in exchange. */
  rebind(action, dev, code, slot = 0) {
    const b = bindings[action], d = dev === 'pad' ? 'pad' : 'kb';
    if (!b || (d === 'kb' && /^(Escape|Meta|Control|F\d)/.test(code) && action !== 'pause')) return false;
    const old = b[d][slot];
    for (const [name, other] of Object.entries(bindings)) {
      const i = other[d].indexOf(code);
      if (i < 0 || (name === action && i === slot)) continue;
      if (old) {
        other[d][i] = old;
        if (other.style?.[code]) { other.style[old] = other.style[code]; delete other.style[code]; }   // hold stays hold
      } else other[d].splice(i, 1);
    }
    b[d][slot] = code;
    releaseAll(); buildMaps(); save(); emit('bindings');
    return true;
  },
  resetBindings() { bindings = clone(DEFAULT_BINDINGS); releaseAll(); buildMaps(); try { localStorage.removeItem(STORE); } catch { /* private window */ } emit('bindings'); },

  // ----------------------------------------------------------------------------------------------- rumble

  /**
   * rumble('deflect') or rumble(strong 0..1, weak 0..1, milliseconds, curve, trigger 0..1). Several at once: the strongest one is felt.
   * trigger = the small motor under the right trigger, on controllers that have one.
   */
  rumble(a, b, ms, curve = 1.2, trigger = 0) {
    if (device !== 'pad' || !pad.connected || !cfg.rumble) return;
    const p = typeof a === 'string' ? RUMBLES[a] || RUMBLES.light : [a || 0, b === undefined ? a || 0 : b, ms || 120, curve];
    const k = typeof cfg.rumble === 'number' ? cfg.rumble : 1;
    rumbles.push({ s: p[0] * k, w: p[1] * k, g: trigger * k, ms: p[2], curve: p[3], t0: 0 });
    if (rumbles.length > 12) rumbles.shift();
    rumbleSentAt = -1e9;
  },
  stopRumble() { rumbles.length = 0; rumbleWas = 1; rumbleSentAt = -1e9; },

  // ----------------------------------------------------------------------------------------------- a player made of code

  bot: {
    /** Direction in the same frame as input.move; (0, 0) hands it back to the human. */
    move(x, y) { bot.on = true; bot.mx = x; bot.my = y; },
    look(x, y) { lookX += x; lookY += y; },
    hold(a, down = true) { if (down) { if (!act[a].src.has('bot')) press(a, 'bot'); } else release(a, 'bot'); },
    tap(a) { press(a, 'bot'); release(a, 'bot'); },
    nav(dir) { fireNav(dir); },
    pause() { firePause('bot'); },
    stop() { bot.on = false; bot.mx = bot.my = 0; for (const a of ACTIONS) release(a, 'bot'); },
  },

  /** For test scripts. */
  debug() {
    return {
      mode, device, locked, simTime, move: { ...move }, pad: { kind: pad.kind, connected: pad.connected, down: [...pad.down] }, keys: [...keys],
      actions: Object.fromEntries(ACTIONS.map((a) => [a, { down: act[a].down, waiting: input.buffered(a) }])),
    };
  },
};

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(Object.entries(bindings).map(([k, v]) => [k, { kb: v.kb, pad: v.pad, style: v.style }])))); } catch { /* private window */ }
}

function applySaved(saved) {
  for (const [k, v] of Object.entries(saved)) {
    if (!bindings[k] || !v) continue;
    if (Array.isArray(v.kb) && v.kb.length && v.kb.every((c) => typeof c === 'string')) bindings[k].kb = v.kb;
    if (Array.isArray(v.pad) && v.pad.length && v.pad.every((c) => typeof c === 'string')) bindings[k].pad = v.pad;
    if (bindings[k].style && v.style && typeof v.style === 'object') bindings[k].style = v.style;
  }
  buildMaps();
}

// Works from the moment it is imported: the loading screen may already ask for "any key".
if (hasWindow) input.init();

// ------------------------------------------------------------------------------------------------- part of the game

/**
 * What the controls mean in each state of the game, and what the player's hands feel.
 *   fight, intro, transition   actions, mouse locked
 *   dead, won                  'nav' events with the mouse still locked (a click is 'confirm'); 'won:show' frees the cursor
 *   title, paused              'nav' events, free cursor
 */
export default function create(G) {
  input.init(G.canvas);

  const apply = () => {
    if (!G.paused && (G.state === 'fight' || G.state === 'intro' || G.state === 'transition')) input.setMode('game');
    else input.setMode('menu', { keepLock: !G.paused && (G.state === 'dead' || G.state === 'won') });
  };
  input.state = (now) => { apply(); if (now === 'title') input.stopRumble(); };
  input.reset = () => { input.flush(); input.stopRumble(); };
  startConfirms = () => !G.paused && (G.state === 'title' || G.state === 'won');
  G.bus.on('pause', () => { apply(); if (G.paused) input.stopRumble(); });
  G.bus.on('won:show', () => input.freeCursor());
  input.on('pause', () => { if (!G.paused) G.setPaused(true); });
  input.on('device', (d, kind) => G.bus.emit('device', { pad: d === 'pad', kind }));

  // Everything heavy in this fight can be felt. The nearer, the stronger. src/haptics.js does this with far more care;
  // these are the plain version for when it is not there.
  const near = (pos, full, none) => {
    const p = G.player && G.player.pos;
    if (!p || !pos) return 1;
    return 1 - clamp((Math.hypot(pos.x - p.x, pos.z - p.z) - full) / (none - full), 0, 1);
  };
  const felt = (name, k = 1) => { const r = RUMBLES[name]; if (k > 0.05) input.rumble(r[0] * k, r[1] * k, r[2], r[3]); };
  const feel = {
    'boss:hurt': (e) => felt(e && (e.heavy || e.crit) ? 'heavy' : 'hit'),
    'player:deflect': () => felt('deflect'),
    'player:perfect': () => felt('perfect'),
    'player:hurt': (e) => felt('hurt', clamp(0.55 + ((e && e.dmg) || 20) / 60, 0.6, 1.15)),
    'player:death': () => felt('death'),
    'player:heal': () => felt('heal'),
    'player:exhausted': () => felt('light'),
    'boss:step': (e) => felt('step', near(e && e.pos, 3, 16) * ((e && e.weight) || 1)),
    'boss:stagger': () => felt('heavy'),
    'boss:phase': () => felt('roar'),
    'boss:death': () => felt('boom'),
    impact: (e) => felt('boom', near(e && e.pos, 2.5, 18) * clamp((e && e.power) || 0.6, 0, 1)),
  };
  for (const [name, fn] of Object.entries(feel)) G.bus.on(name, (e) => { if (!G.haptics && G.state !== 'title') fn(e); });

  return input;
}
