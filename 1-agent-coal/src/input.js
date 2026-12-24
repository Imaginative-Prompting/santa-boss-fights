// Keyboard + mouse and gamepad, folded into one set of actions with a short memory (so an early press still counts).
const KEY = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'roll', ShiftLeft: 'run', ShiftRight: 'run', KeyR: 'heal', KeyE: 'heavy', KeyQ: 'lock', Tab: 'lock', KeyF: 'guard', Escape: 'pause', Enter: 'ok' };
const PAD = { 0: 'ok', 1: 'roll', 2: 'heal', 3: 'heavy', 4: 'guard', 5: 'light', 6: 'guard', 7: 'heavy', 9: 'pause', 11: 'lock', 12: 'mu', 13: 'md', 14: 'ml', 15: 'mr' };
export class Input {
  constructor(el) {
    this.el = el; this.h = {}; this.k = {}; this.p = {}; this.buf = {}; this.t = 0; this.mx = this.my = 0; this.pad = false; this.lx = this.ly = this.rx = this.ry = 0; this.heldAt = {}; this.wheel = 0; this.any = 0;
    const set = (a, v, src) => { const o = this.h[a]; src[a] = v; this.h[a] = !!(this.k[a] || this.p[a]); if (this.h[a] && !o) { this.buf[a] = this.t; this.heldAt[a] = this.t; this.any = this.t; this.on && this.on(a); } }; this.set = set;
    addEventListener('keydown', e => { const a = KEY[e.code]; if (a || e.code === 'Tab' || e.code === 'Space') e.preventDefault(); if (e.repeat) return; this.pad = false; if (a) set(a, true, this.k); else this.any = this.t; }); addEventListener('keyup', e => { const a = KEY[e.code]; if (a) set(a, false, this.k); });
    addEventListener('mousedown', e => { this.pad = false; if (e.target.closest && e.target.closest('.menu')) return; const a = ['light', 'lock', 'guard'][e.button]; if (a) set(a, true, this.k); if (e.button === 1) e.preventDefault(); }); addEventListener('mouseup', e => { const a = ['light', 'lock', 'guard'][e.button]; if (a) set(a, false, this.k); }); addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (document.pointerLockElement) { this.mx += e.movementX; this.my += e.movementY; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.pad = false; } }); addEventListener('blur', () => { for (const a in this.k) set(a, false, this.k); });
  }
  poll(dt) {
    this.t += dt; const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(x => x && x.connected && x.buttons.length > 9); this.g = g; let lx = 0, ly = 0; this.rx = this.ry = 0;
    if (g) { const dz = (x, y) => { const l = Math.hypot(x, y); if (l < .16) return [0, 0]; const k = Math.min(1, (l - .16) / .8) / l; return [x * k, y * k]; }; [lx, ly] = dz(g.axes[0], g.axes[1]);[this.rx, this.ry] = dz(g.axes[2], g.axes[3]); const now = {}; for (const i in PAD) { const b = g.buttons[i]; if (b && (b.pressed || b.value > .4)) now[PAD[i]] = true; } now.run = g.buttons[1] && g.buttons[1].pressed && this.t - (this.heldAt.roll || 0) > .22; if (lx || ly || this.rx || this.ry || Object.keys(now).some(k => now[k])) this.pad = true; for (const a of new Set([...Object.values(PAD), 'run'])) if (!!now[a] !== !!this.p[a]) this.set(a, !!now[a], this.p); const dirs = { mu: ly < -.6, md: ly > .6, ml: lx < -.6, mr: lx > .6 }; for (const d in dirs) if (dirs[d] !== !!this['_' + d]) { this['_' + d] = dirs[d]; if (dirs[d]) this.on && this.on(d); } } else if (Object.keys(this.p).length) { for (const a in this.p) if (this.p[a]) this.set(a, false, this.p); this.p = {}; }
    const kx = (this.h.r ? 1 : 0) - (this.h.l ? 1 : 0), ky = (this.h.d ? 1 : 0) - (this.h.u ? 1 : 0); if (kx || ky) { const l = Math.hypot(kx, ky); lx = kx / l; ly = ky / l; } this.lx = lx; this.ly = ly;
  }
  take(a, win = .22) { if (this.buf[a] !== undefined && this.t - this.buf[a] <= win) { this.buf[a] = undefined; return true; } return false; }
  clear() { this.buf = {}; }
  rumble(s, w, ms) { const v = this.g && this.pad && this.g.vibrationActuator; if (v && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: w }).catch(() => { }); }
}
