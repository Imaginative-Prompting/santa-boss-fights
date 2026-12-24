// Input: keyboard + mouse and any standard-layout controller, folded into one list of actions.
// Everything that reads input asks this object once per frame, after input.update(dt).
//
//   input.move            {x, y}  stick/WASD, camera-relative, length 0..1, y = +1 is forward
//   input.look            {x, y}  camera turn wanted this frame, in radians (x right, y down)
//   input.pressed(a)      went down since the last frame
//   input.held(a)         is down now            input.heldFor(a)  seconds it has been down
//   input.released(a)     went up since the last frame
//   input.device          'kbm' | 'pad'  whatever was touched last (UI shows its glyphs)
//   input.onDevice        callback(device) when it changes
//   input.rumble(strong, weak, ms)

export const ACTIONS = {
  light:   { label: 'Light attack',            keys: ['Mouse0', 'KeyJ'],              pad: [5],  kbm: 'LMB',        padName: 'RB' },
  heavy:   { label: 'Heavy attack (hold: charge)', keys: ['Mouse2', 'KeyK'],          pad: [7],  kbm: 'RMB',        padName: 'RT' },
  dodge:   { label: 'Dodge',                   keys: ['Space'],                       pad: [1],  kbm: 'SPACE',      padName: 'B' },
  sprint:  { label: 'Sprint (hold)',           keys: ['ShiftLeft', 'ShiftRight'],     pad: [10], kbm: 'SHIFT',      padName: 'hold B' },
  guard:   { label: 'Guard (just in time: deflect)', keys: ['KeyQ', 'KeyL', 'Mouse4'], pad: [4], kbm: 'Q',          padName: 'LB' },
  flask:   { label: 'Drink cocoa',             keys: ['KeyR'],                        pad: [2],  kbm: 'R',          padName: 'X' },
  art:     { label: 'Release the lantern',     keys: ['KeyF', 'KeyE', 'Mouse3'],      pad: [6, 3], kbm: 'F',        padName: 'LT' },
  lock:    { label: 'Lock on',                 keys: ['Tab', 'Mouse1', 'KeyC'],       pad: [11], kbm: 'TAB / MMB',  padName: 'R3' },
  pause:   { label: 'Pause',                   keys: ['Escape', 'KeyP'],              pad: [9],  kbm: 'ESC',        padName: 'START' },
  // menus
  menuUp:    { keys: ['ArrowUp', 'KeyW'],    pad: [12] },
  menuDown:  { keys: ['ArrowDown', 'KeyS'],  pad: [13] },
  menuLeft:  { keys: ['ArrowLeft', 'KeyA'],  pad: [14] },
  menuRight: { keys: ['ArrowRight', 'KeyD'], pad: [15] },
  confirm:   { keys: ['Enter', 'NumpadEnter', 'Space'], pad: [0], kbm: 'ENTER', padName: 'A' },
  back:      { keys: ['Escape', 'Backspace'], pad: [1], kbm: 'ESC', padName: 'B' },
  skip:      { keys: ['Enter', 'Space', 'Escape'], pad: [0, 9], kbm: 'SPACE', padName: 'A' },
};

// what the controls screen lists, in order
export const CONTROL_LIST = [
  { label: 'Move',                       kbm: 'W A S D',     pad: 'Left stick' },
  { label: 'Look',                       kbm: 'Mouse',       pad: 'Right stick' },
  { label: 'Light attack',               kbm: 'Left click  /  J',  pad: 'RB' },
  { label: 'Heavy attack (hold to charge)', kbm: 'Right click  /  K', pad: 'RT' },
  { label: 'Dodge',                      kbm: 'Space',       pad: 'B' },
  { label: 'Sprint',                     kbm: 'Shift',       pad: 'hold B  /  L3' },
  { label: 'Guard  (just in time: deflect)', kbm: 'Q  /  L', pad: 'LB' },
  { label: 'Release the lantern',        kbm: 'F',           pad: 'LT  /  Y' },
  { label: 'Drink cocoa',                kbm: 'R',           pad: 'X' },
  { label: 'Lock on',                    kbm: 'Tab  /  Middle click', pad: 'R3' },
  { label: 'Pause',                      kbm: 'Esc  /  P',   pad: 'Start' },
];

const DEAD = 0.16;
const LIVE = 0.94;
const MENU_REPEAT_FIRST = 0.38;
const MENU_REPEAT = 0.12;

export class Input {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.device = 'kbm';
    this.onDevice = null;
    this.onLockLost = null;           // pointer lock was lost while the game wanted it
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.moveLen = 0;
    this.sensitivity = opts.sensitivity ?? 1;
    this.padSensitivity = opts.padSensitivity ?? 1;
    this.invertY = false;
    this.rumbleOn = true;
    this.enabled = true;              // false: gameplay actions read as idle (menus still work)
    this.time = 0;

    this._down = new Set();           // physical keys / mouse buttons that are down
    this._hits = new Set();           // went down since last update, even if already up again
    this._ups = new Set();
    this._mx = 0; this._my = 0;
    this._state = {};
    for (const a in ACTIONS) this._state[a] = { held: false, pressed: false, released: false, since: 0, dur: 0, repeat: 0 };
    this._padPrev = [];
    this._padNow = [];
    this._stickMenu = { x: 0, y: 0 };
    this._wantLock = false;
    this._lockCool = 0;
    this._padLookVel = 0;
    this.pad = null;
    this._sprintToggle = false;

    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey) return;
      if (e.type === 'keydown') {
        if (this._swallow(e.code)) e.preventDefault();
        if (e.repeat) return;
        this._setDevice('kbm');
        this._down.add(e.code); this._hits.add(e.code);
        // after Esc the browser gives the mouse back only on a fresh key or click
        if (this._wantLock && !this.locked && this._lockCool <= 0 && e.code !== 'Escape') this._requestLock();
      } else {
        this._down.delete(e.code); this._ups.add(e.code);
      }
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    addEventListener('mousedown', (e) => {
      this._setDevice('kbm');
      const k = 'Mouse' + e.button;
      this._down.add(k); this._hits.add(k);
      if (e.button === 1 || e.button === 3 || e.button === 4) e.preventDefault();
      if (this._wantLock && !this.locked) this._requestLock();
    });
    addEventListener('mouseup', (e) => {
      const k = 'Mouse' + e.button;
      this._down.delete(k); this._ups.add(k);
      if (e.button === 3 || e.button === 4) e.preventDefault();
    });
    addEventListener('mousemove', (e) => {
      // captured, or wanted but refused (an embedded page, the browser's cool-down after Esc): the mouse still turns the camera
      if (!this.locked && !this._wantLock) return;
      // a few browsers report one absurd jump right after locking: drop those
      const mx = e.movementX || 0, my = e.movementY || 0;
      if (Math.abs(mx) > 700 || Math.abs(my) > 700) return;
      if (Math.abs(mx) + Math.abs(my) > 2) this._setDevice('kbm');
      this._mx += mx; this._my += my;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => this.reset());
    document.addEventListener('pointerlockchange', () => {
      if (!this.locked) {
        this._lockCool = 1.3;
        if (this._wantLock && this.onLockLost) this.onLockLost();
      }
    });
    document.addEventListener('pointerlockerror', () => { this._lockCool = 1.0; });
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  _swallow(code) {
    return code === 'Tab' || code === 'Space' || code === 'Backspace' || code === 'Quote' || code === 'Slash' || code.startsWith('Arrow') || code === 'AltLeft';
  }

  _setDevice(d) {
    if (this.device === d) return;
    this.device = d;
    if (this.onDevice) this.onDevice(d);
  }

  /** true while the fight runs: the mouse belongs to the camera */
  captureMouse(want) {
    this._wantLock = want;
    if (want && !this.locked) this._requestLock();
    if (!want && this.locked) document.exitPointerLock();
  }

  _requestLock() {
    if (!this.canvas.requestPointerLock) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch { /* the browser refused; the next click asks again */ }
  }

  reset() {
    this._down.clear(); this._hits.clear(); this._ups.clear();
    this._mx = this._my = 0;
    this._sprintToggle = false;
    for (const a in this._state) { const s = this._state[a]; s.held = s.pressed = s.released = false; s.dur = 0; }
  }

  /** forget presses that are waiting, e.g. when a menu closes with the attack button */
  flush() {
    this._hits.clear();
    // whatever is still down has been used up by the menu: it counts again only after it was let go
    for (const a in this._state) {
      const s = this._state[a], d = ACTIONS[a];
      s.pressed = s.released = false;
      s.mute = s.held || d.keys.some((k) => this._down.has(k)) || d.pad.some((b) => this._padNow[b]);
    }
  }

  update(dt) {
    this.time += dt;
    this._lockCool = Math.max(0, this._lockCool - dt);
    this._readPad();
    const pad = this._padNow, prev = this._padPrev;

    for (const a in ACTIONS) {
      const def = ACTIONS[a], s = this._state[a];
      let down = false, hit = false;
      for (const k of def.keys) { if (this._down.has(k)) down = true; if (this._hits.has(k)) hit = true; }
      for (const b of def.pad) { if (pad[b]) down = true; if (pad[b] && !prev[b]) hit = true; }
      if (a === 'menuUp') { if (this._stickMenu.y > 0) down = true; }
      else if (a === 'menuDown') { if (this._stickMenu.y < 0) down = true; }
      else if (a === 'menuLeft') { if (this._stickMenu.x < 0) down = true; }
      else if (a === 'menuRight') { if (this._stickMenu.x > 0) down = true; }

      const was = s.held;
      if (s.mute) { if (!down) s.mute = false; down = false; hit = false; }
      s.pressed = hit || (down && !was);
      s.released = (was && !down) || (hit && !down);
      s.held = down;
      s.dur = down ? s.dur + dt : 0;
      if (s.pressed) { s.since = this.time; s.dur = 0; s.repeat = MENU_REPEAT_FIRST; }
      // held menu directions repeat
      if (a.startsWith('menu') && down && !s.pressed) {
        s.repeat -= dt;
        if (s.repeat <= 0) { s.repeat = MENU_REPEAT; s.pressed = true; }
      }
    }

    // move
    let x = 0, y = 0;
    if (this._down.has('KeyD') || this._down.has('ArrowRight')) x += 1;
    if (this._down.has('KeyA') || this._down.has('ArrowLeft')) x -= 1;
    if (this._down.has('KeyW') || this._down.has('ArrowUp')) y += 1;
    if (this._down.has('KeyS') || this._down.has('ArrowDown')) y -= 1;
    let len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; len = 1; }
    if (this._ls && this._ls.len > len) { x = this._ls.x; y = this._ls.y; len = this._ls.len; }
    this.move.x = x; this.move.y = y; this.moveLen = len;

    // L3 toggles sprint until the stick is let go
    if (pad[10] && !prev[10]) this._sprintToggle = !this._sprintToggle;
    if (len < 0.4) this._sprintToggle = false;

    // look
    const ms = 0.00215 * this.sensitivity;
    let lx = this._mx * ms, ly = this._my * ms;
    if (this._rs && this._rs.len > 0) {
      const r = this._rs;
      // full tilt winds up to a faster turn, small tilts stay precise
      this._padLookVel += ((r.len > 0.92 ? 1 : 0) - this._padLookVel) * Math.min(1, dt * 3.5);
      const curve = r.len * r.len * (0.55 + 0.45 * r.len) / r.len;
      const sp = (2.7 + 1.5 * this._padLookVel) * this.padSensitivity * dt;
      lx += r.x * curve * sp; ly += -r.y * curve * sp * 0.68;
    } else this._padLookVel = 0;
    this.look.x = lx; this.look.y = this.invertY ? -ly : ly;
    this._mx = this._my = 0;
    this._hits.clear(); this._ups.clear();
  }

  _readPad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const p of list) if (p && p.connected && (p.mapping === 'standard' || !pad)) { if (!pad || p.mapping === 'standard') pad = p; if (pad.mapping === 'standard') break; }
    this._padPrev = this._padNow;
    this.pad = pad;
    if (!pad) { this._padNow = []; this._ls = this._rs = null; this._stickMenu.x = this._stickMenu.y = 0; return; }
    const now = [];
    let any = false;
    for (let i = 0; i < pad.buttons.length; i++) {
      const b = pad.buttons[i];
      const on = typeof b === 'number' ? b > 0.35 : (b.pressed || b.value > 0.35);
      now[i] = on; if (on) any = true;
    }
    this._padNow = now;
    const ax = pad.axes;
    this._ls = this._stick(ax[0] || 0, -(ax[1] || 0));
    this._rs = this._stick(ax[2] || 0, -(ax[3] || 0));
    if (any || this._ls.len > 0.3 || this._rs.len > 0.3) this._setDevice('pad');
    const sx = this._ls.x, sy = this._ls.y;
    this._stickMenu.x = Math.abs(sx) > 0.55 && Math.abs(sx) > Math.abs(sy) ? Math.sign(sx) : 0;
    this._stickMenu.y = Math.abs(sy) > 0.55 && Math.abs(sy) >= Math.abs(sx) ? Math.sign(sy) : 0;
  }

  _stick(x, y) {
    const l = Math.hypot(x, y);
    if (l < DEAD) return { x: 0, y: 0, len: 0 };
    const n = Math.min(1, (l - DEAD) / (LIVE - DEAD));
    return { x: x / l * n, y: y / l * n, len: n };
  }

  pressed(a) { return this._state[a].pressed; }
  held(a) { return this._state[a].held; }
  released(a) { return this._state[a].released; }
  heldFor(a) { return this._state[a].dur; }

  /** sprint is its own key, L3, or a dodge button that stays down (seconds it has been held) */
  get sprinting() {
    if (this._state.sprint.held && !this._padNow[10]) return true;
    return this._sprintToggle || (this._state.dodge.held && this._state.dodge.dur > 0.24);
  }

  /** label for prompts, for the device in use */
  glyph(a, device = this.device) {
    const d = ACTIONS[a];
    return device === 'pad' ? (d.padName || '') : (d.kbm || '');
  }

  rumble(strong = 0.4, weak = 0.4, ms = 120) {
    if (!this.rumbleOn || this.device !== 'pad' || !this.pad) return;
    const act = this.pad.vibrationActuator;
    if (!act || !act.playEffect) return;
    try {
      const p = act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) });
      if (p && p.catch) p.catch(() => {});
    } catch { /* no rumble on this pad */ }
  }
}
