// Keys, mouse and controller buttons, drawn as small engraved plates. Plain library, no @module line.
//
//   import { glyph, glyphHTML } from './glyphs.js';
//   parent.append(glyph('attack'));                          an element that always shows the device in use
//   html = `Press ${glyphHTML('heal')} to drink`;            the same, for innerHTML:  <k-glyph action="heal"></k-glyph>
//   glyph('dodge', { device: 'pad' })                        pinned to one device ('kbm' | 'pad')
//   glyph(null, { key: 'KeyF' })  { mouse: 'left' }  { pad: 'RB' }     one exact control, named as in input.js:
//                                                            LS RS = stick pressed in, LSTICK RSTICK = stick moved
//   glyph(null, { code: 'Mouse0' })                          any code out of input.bindings[action].kb
//   el.lit = true                                            pressed now (glows)
//   el.progress = 0..1                                       hold-to-confirm ring
//   attribute tone="ink"                                     dark lines, for parchment
//
// Size follows font-size: at 1em of text a glyph is 1.6em high and sits centred on the line.
// Actions: attack heavy guard dodge sprint heal lock interact pause · move look · confirm back nav tabL tabR

const GOLD = '#d9b36c';
const live = new Set();
let input = null;
let device = 'kbm';
let padKind = 'xbox';
let layoutMap = null;

/* ------------------------------------------------ what is bound where */

// Used until the input module answers, and for the things it has no action for.
const FALLBACK = {
  kbm: {
    attack: { mouse: 'left' }, heavy: { key: 'KeyF' }, guard: { mouse: 'right' }, dodge: { key: 'Space' }, sprint: { key: 'ShiftLeft' },
    heal: { key: 'KeyR' }, lock: { key: 'KeyQ' }, interact: { key: 'KeyE' }, pause: { key: 'Escape' },
    move: { key: 'KeyW KeyA KeyS KeyD' }, look: { mouse: 'move' },
    confirm: { key: 'Enter' }, back: { key: 'Escape' }, nav: { key: 'ArrowUp ArrowDown' }, tabL: { key: 'KeyQ' }, tabR: { key: 'KeyE' },
    left: { key: 'ArrowLeft' }, right: { key: 'ArrowRight' }, up: { key: 'ArrowUp' }, down: { key: 'ArrowDown' },
  },
  pad: {
    attack: { pad: 'RB' }, heavy: { pad: 'RT' }, guard: { pad: 'LB' }, dodge: { pad: 'B' }, sprint: { pad: 'B' },
    heal: { pad: 'X' }, lock: { pad: 'RS' }, interact: { pad: 'A' }, pause: { pad: 'START' },
    move: { pad: 'LSTICK' }, look: { pad: 'RSTICK' },
    confirm: { pad: 'A' }, back: { pad: 'B' }, nav: { pad: 'DPAD' }, tabL: { pad: 'LB' }, tabR: { pad: 'RB' },
    left: { pad: 'LEFT' }, right: { pad: 'RIGHT' }, up: { pad: 'UP' }, down: { pad: 'DOWN' },
  },
};

// Menu words. The input module has walking directions under some of these names, so they are never looked up there.
const MENU = new Set(['confirm', 'back', 'nav', 'left', 'right', 'up', 'down', 'tabL', 'tabR']);

const KEY_NAMES = {
  Space: 'Space', Escape: 'Esc', Enter: 'Enter', NumpadEnter: 'Enter', Tab: 'Tab', Backspace: 'Back', CapsLock: 'Caps', Delete: 'Del', Insert: 'Ins', Home: 'Home', End: 'End',
  PageUp: 'PgUp', PageDown: 'PgDn', ShiftLeft: 'Shift', ShiftRight: 'Shift', Shift: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', Control: 'Ctrl',
  AltLeft: 'Alt', AltRight: 'Alt', Alt: 'Alt', MetaLeft: 'Cmd', MetaRight: 'Cmd', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'",
  Backquote: '`', Backslash: '\\', Comma: ',', Period: '.', Slash: '/', ' ': 'Space', Esc: 'Esc',
};

/** The letter printed on that key of THIS keyboard (AZERTY, QWERTZ... where the browser tells), else the US one. */
export function keyName(code) {
  if (!code) return '';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  const own = layoutMap && layoutMap.get && layoutMap.get(code);
  if (own) return own.length === 1 ? own.toUpperCase() : own;
  let m;
  if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
  if ((m = /^Digit(\d)$/.exec(code))) return m[1];
  if ((m = /^Numpad(.+)$/.exec(code))) return 'Num ' + m[1];
  return code.length === 1 ? code.toUpperCase() : code;
}

const PAD_ALIAS = {
  SOUTH: 'A', EAST: 'B', WEST: 'X', NORTH: 'Y', CROSS: 'A', CIRCLE: 'B', SQUARE: 'X', TRIANGLE: 'Y', L1: 'LB', R1: 'RB', L2: 'LT', R2: 'RT', L: 'LB', R: 'RB', ZL: 'LT', ZR: 'RT',
  L3: 'LS', R3: 'RS', LSB: 'LS', RSB: 'RS', SELECT: 'BACK', VIEW: 'BACK', SHARE: 'BACK', CREATE: 'BACK', MENU: 'START', OPTIONS: 'START',
  DPADUP: 'UP', DPADDOWN: 'DOWN', DPADLEFT: 'LEFT', DPADRIGHT: 'RIGHT', LEFTSTICK: 'LSTICK', RIGHTSTICK: 'RSTICK',
};
const PAD_INDEX = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'LS', 'RS', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
function padId(id) {
  if (typeof id === 'number') return PAD_INDEX[id] || 'A';
  const s = String(id).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^\d+$/.test(s)) return PAD_INDEX[+s] || 'A';
  return PAD_ALIAS[s] || s;
}

function sniffPad() {
  if (input && input.padConnected && input.padKind) return input.padKind === 'switch' ? 'nin' : input.padKind;
  let pads = [];
  try { pads = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { /* blocked by a permission policy */ }
  const p = pads.find((g) => g && g.connected);
  if (!p) return padKind;
  const id = p.id.toLowerCase();
  if (/054c|dualsense|dualshock|playstation|ps[345]\b|wireless controller/.test(id) && !/xbox/.test(id)) return 'ps';
  if (/057e|nintendo|pro controller|joy-con/.test(id)) return 'nin';
  return 'xbox';
}

/** What the input module says about an action, turned into { key | mouse | pad }. */
function lookup(action, dev) {
  const fb = FALLBACK[dev][action] || null;
  if (!input || !input.glyph || MENU.has(action)) return fb;
  if (action === 'move' && dev === 'kbm') {
    const b = input.bindings;
    return b && b.forward ? { key: ['forward', 'left', 'back', 'right'].map((m) => b[m].kb[0]).join(' ') } : fb;
  }
  try { return fromGlyph(input.glyph(action, dev)) || fb; } catch { return fb; }
}
function fromGlyph(g) {
  if (!g) return null;
  if (g.kind === 'mouse') return { mouse: mouseId(g.id ?? g.text) };
  if (g.kind === 'pad') return { pad: g.id ?? g.text };
  if (g.kind === 'key') return { key: g.id || g.text };
  return null;
}
function mouseId(id) {
  const s = String(id).toLowerCase();
  if (s === '0' || /left|lmb|mouse0|^l$/.test(s)) return 'left';
  if (s === '2' || /right|rmb|mouse2|^r$/.test(s)) return 'right';
  if (s === '1' || /mid|mmb|mouse1|wheel|^m$/.test(s)) return 'middle';
  if (s === '3' || /mouse3|back/.test(s)) return 'side1';
  if (s === '4' || /mouse4|forw/.test(s)) return 'side2';
  return 'move';
}
/** 'Mouse0' → { mouse }, 'KeyJ' → { key } */
const fromCode = (code) => (/^Mouse/.test(code) ? { mouse: mouseId(code) } : { key: code });

/* ------------------------------------------------ drawing */

const n = (v) => +v.toFixed(2);
let ctx2d = null;
function textWidth(text, font, spacing = 0) {
  ctx2d ??= document.createElement('canvas').getContext('2d');
  ctx2d.font = font;
  return ctx2d.measureText(text).width + spacing * text.length;
}

/** A plate with scooped corners, like an engraved label. */
function plate(x, y, w, h, r) {
  return `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${r} ${r} 0 0 0 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}A${r} ${r} 0 0 0 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${r} ${r} 0 0 0 ${n(x)} ${n(y + h - r)}V${n(y + r)}A${r} ${r} 0 0 0 ${n(x + r)} ${n(y)}Z`;
}
const svg = (w, h, body, cls = '') => `<svg class="kg ${cls}" viewBox="0 0 ${n(w)} ${n(h)}" style="width:${n(w / 28.75)}em;height:${n(h / 28.75)}em" aria-hidden="true">${body}</svg>`;
const text = (x, y, size, s, o = '') => `<text x="${n(x)}" y="${n(y)}" font-size="${size}" text-anchor="middle" class="kg-t" ${o}>${s.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;

const ARROWS = { ArrowUp: 0, ArrowRight: 90, ArrowDown: 180, ArrowLeft: 270 };
function drawKey(codes) {
  const parts = String(codes).split(/[\s+]+/).filter(Boolean);
  const H = 40, cells = parts.map((c) => {
    if (c in ARROWS) return { w: 36, arrow: ARROWS[c] };
    const name = keyName(c), short = [...name].length === 1;
    const size = short ? 25 : 21.5;
    const tw = short ? textWidth(name, `500 ${size}px "LN Small"`) : textWidth(name, `400 ${size}px "LN Caps"`, 1);
    return { w: Math.max(short ? 38 : 48, tw + (short ? 17 : 21)), name, size, short };
  });
  if (cells.length > 1) for (const c of cells) if (c.short) c.w = 30;
  const w = cells.reduce((a, c) => a + c.w, 0) + (cells.length > 1 ? 8 : 0);
  let x = 1.5 + (cells.length > 1 ? 4 : 0), inner = '', lines = '';
  cells.forEach((c, i) => {
    const cx = x + c.w / 2;
    if (c.arrow !== undefined) inner += `<path class="kg-f" d="M0-8.5 7 2.5H2.1V8.5H-2.1V2.5H-7Z" transform="translate(${n(cx)} 21) rotate(${c.arrow})"/>`;
    else inner += c.short ? text(cx, 29.6, c.size, c.name) : text(cx + 0.5, 28.2, c.size, c.name, 'letter-spacing="1" style="font-family:var(--font-caps,\'LN Caps\')"');
    x += c.w;
    if (i < cells.length - 1) lines += `M${n(x)} 9V33`;
  });
  return svg(w + 3, 46, `<path class="kg-d" d="${plate(1.5, 5, w, H - 1, 5)}"/><path class="kg-p" d="${plate(1.5, 1.5, w, H - 1.5, 5)}"/><path class="kg-h" d="${plate(4.6, 4.6, w - 6.2, H - 7.7, 4)}${lines}"/>${inner}`, 'kg-key');
}

function drawMouse(id) {
  const body = 'M17 2.5C27 2.5 31.5 9.5 31.5 19V28.5C31.5 38 26 43.5 17 43.5S2.5 38 2.5 28.5V19C2.5 9.5 7 2.5 17 2.5Z';
  const L = 'M15.2 4.4C8.4 5 4.5 10.300 4.400 17.200H15.200Z', R = 'M18.800 4.400C25.600 5 29.500 10.300 29.600 17.200H18.800Z';
  const wheel = '<rect x="14.300" y="7.500" width="5.400" height="9" rx="2.700" class="W"/>';
  const on = (k) => (id === k ? 'kg-on' : 'kg-off');
  let core = `<path class="kg-p" d="${body}"/><path class="${on('left')}" d="${L}"/><path class="${on('right')}" d="${R}"/><path class="kg-l" d="M2.500 19.200H31.500M17 2.500V7.500M17 16.500V19.200"/>${wheel.replace('W', id === 'middle' ? 'kg-on kg-w' : 'kg-w')}`;
  if (id === 'side1' || id === 'side2') core += `<path class="kg-f" d="M0 ${id === 'side1' ? 27 : 21}h3.400v5.500H0Z"/>`;
  if (id !== 'move') return svg(34, 46, core, 'kg-mouse');
  const tip = 'M0-5 5 3H-5Z';
  const a = [[28, 3.6, 0], [28, 42.4, 180], [6, 23, 270], [50, 23, 90]].map(([x, y, r]) => `<path class="kg-f" d="${tip}" transform="translate(${x} ${y}) rotate(${r}) scale(.72)"/>`).join('');
  return svg(56, 46, `<g transform="translate(16.800 8.600) scale(.66 .626)">${core}</g>${a}`, 'kg-mouse');
}

const FACE_TINT = { xbox: { A: '#b5cf9a', B: '#e3a08c', X: '#a5c1e4', Y: '#ecca78' }, ps: { A: '#a9c3e6', B: '#e3a08c', X: '#dfaecb', Y: '#a8d3bd' }, nin: {} };
const PS_SHAPE = {
  A: '<path class="kg-s" d="M14.500 14.500 29.500 29.500M29.500 14.500 14.500 29.500"/>',
  B: '<circle class="kg-s" cx="22" cy="22" r="8.800"/>',
  X: '<path class="kg-s" d="M14.200 14.200H29.800V29.800H14.200Z"/>',
  Y: '<path class="kg-s" d="M22 11.800 31.200 27.800H12.800Z"/>',
};
const NIN_FACE = { A: 'B', B: 'A', X: 'Y', Y: 'X' };
const NAMES = {
  xbox: { LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT' },
  ps: { LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2' },
  nin: { LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR' },
};

function drawPad(rawId, kind = padKind) {
  const id = padId(rawId);
  if (/^[ABXY]$/.test(id)) {
    const tint = (FACE_TINT[kind] || {})[id];
    const mark = kind === 'ps' ? PS_SHAPE[id] : text(22, 30.6, 25, kind === 'nin' ? NIN_FACE[id] : id, 'font-weight="600"');
    return svg(44, 46, `<circle class="kg-d" cx="22" cy="25" r="19.500"/><circle class="kg-p" cx="22" cy="22" r="20"/><circle class="kg-h" cx="22" cy="22" r="16.600"/><g ${tint ? `style="--kg-tint:${tint}"` : ''}>${mark}</g>`, 'kg-face');
  }
  if (id === 'LB' || id === 'RB') {
    const flip = id === 'LB' ? ' transform="matrix(-1 0 0 1 58 0)"' : '';
    return svg(58, 46, `<g${flip}><path class="kg-d" d="M2.500 40V17C2.500 12 6 9.500 11 9.500H38C49 9.500 55.500 16 55.500 27V40Z"/><path class="kg-p" d="M2.500 36.500V14C2.500 9 6 6.500 11 6.500H38C49 6.500 55.500 13 55.500 24V36.500Z"/><path class="kg-h" d="M5.700 33.300V14.500C5.700 11.300 8 9.700 11.500 9.700H37.500C47 9.700 52.300 15 52.300 24.500V33.300Z"/></g>${text(id === 'LB' ? 30 : 28, 29.4, 20, NAMES[kind][id], 'font-weight="600"')}`, 'kg-bump');
  }
  if (id === 'LT' || id === 'RT') {
    const flip = id === 'LT' ? ' transform="matrix(-1 0 0 1 48 0)"' : '';
    return svg(48, 46, `<g${flip}><path class="kg-p" d="M3 43.500V19C3 8 9.500 2 20 2H25C38 2 45 11 45 24V43.500Z"/><path class="kg-h" d="M6.200 40.300V19.500C6.200 10 11.500 5.200 20.500 5.200H24.500C36 5.200 41.800 13 41.800 24.500V40.300Z"/><path class="kg-l" d="M3 37.500C16 34.500 32 34.500 45 37.500" opacity=".6"/></g>${text(24, 29.4, 20, NAMES[kind][id], 'font-weight="600"')}`, 'kg-trig');
  }
  if (id === 'LS' || id === 'RS' || id === 'LSTICK' || id === 'RSTICK') {
    const press = id.length === 2, side = id[0];
    const tip = 'M0-4.200 4.600 2.400H-4.600Z';
    const extra = press
      ? '<path class="kg-f" d="M23 13.500 18.400 6.500H27.600Z"/>'
      : [[23, 5.7, 0], [40.3, 23, 90], [23, 40.3, 180], [5.7, 23, 270]].map(([x, y, r]) => `<path class="kg-f" d="${tip}" transform="translate(${x} ${y}) rotate(${r}) scale(.8)"/>`).join('');
    return svg(46, 46, `<circle class="kg-p" cx="23" cy="23" r="21.500"/><circle class="${press ? 'kg-on' : 'kg-cap'}" cx="23" cy="${press ? 25.5 : 23}" r="11.800"/>${extra}${text(23, press ? 32.3 : 29.6, 19, kind === 'ps' && press ? side + '3' : side, `font-weight="600"${press ? ' style="fill:var(--kg-dark)"' : ''}${kind === 'ps' && press ? ' textLength="16" lengthAdjust="spacingAndGlyphs"' : ''}`)}`, 'kg-stick');
  }
  if (/^(UP|DOWN|LEFT|RIGHT|DPAD)$/.test(id)) {
    const arm = 'M16.200 16.800V5.200C16.200 3.600 17 2.800 18.600 2.800H25.400C27 2.800 27.800 3.600 27.800 5.200V16.800L22 22.600Z';
    const rot = { UP: 0, RIGHT: 90, DOWN: 180, LEFT: 270 };
    const cross = 'M15 2H29V15H42V29H29V42H15V29H2V15H15Z';
    const lit = id === 'DPAD' ? '' : `<path class="kg-on" d="${arm}" transform="rotate(${rot[id]} 22 22)"/>`;
    const tips = [0, 90, 180, 270].map((r) => `<path class="kg-f" d="M22 6.500 25.600 12H18.400Z" transform="rotate(${r} 22 22)" opacity="${id === 'DPAD' ? 1 : rot[id] === r ? 0 : 0.4}"/>`).join('');
    return svg(44, 46, `<path class="kg-p" stroke-linejoin="round" d="${cross}"/>${lit}${tips}`, 'kg-dpad');
  }
  if (id === 'START' || id === 'BACK') {
    const mark = id === 'START' ? '<path class="kg-s" d="M15 16.500H29M15 22H29M15 27.500H29" stroke-width="2.200"/>' : '<path class="kg-s" d="M14.500 14.500H24.500V24.500H14.500ZM19.500 24.500V29.500H29.500V19.500H24.500" stroke-width="2.100"/>';
    return svg(44, 46, `<circle class="kg-d" cx="22" cy="25" r="16.500"/><circle class="kg-p" cx="22" cy="22" r="17"/>${mark}`, 'kg-start');
  }
  return drawKey(id);
}

/** Markup of one control, for people who build their own SVG or HTML. what = { key } | { mouse } | { pad } */
export function draw(what, kind) {
  if (!what) return '';
  if (what.mouse !== undefined && what.mouse !== null) return drawMouse(mouseId(what.mouse));
  if (what.pad !== undefined && what.pad !== null) return String(what.pad).split(/[\s+]+/).map((p) => drawPad(p, kind)).join('');
  return drawKey(what.key ?? '');
}

/* ------------------------------------------------ the element */

const CSS = `
k-glyph{display:inline-flex;align-items:center;gap:.14em;vertical-align:middle;position:relative;top:-.06em;line-height:0;white-space:nowrap;
  --kg-line:var(--kg-gold,${GOLD});--kg-face:rgba(12,17,27,.86);--kg-dark:#0c111b;--kg-text:#f3e7c9;transition:filter .12s linear,transform .12s ease-out}
k-glyph[tone=ink]{--kg-line:#3a2414;--kg-face:rgba(255,246,220,.28);--kg-dark:#efe0ba;--kg-text:#24140a}
k-glyph .kg{display:block;overflow:visible;flex:none}
k-glyph .kg-p{fill:var(--kg-face);stroke:var(--kg-line);stroke-width:1.7}
k-glyph .kg-d{fill:var(--kg-face);stroke:var(--kg-line);stroke-width:1.2;opacity:.55}
k-glyph .kg-h{fill:none;stroke:var(--kg-line);stroke-width:.8;opacity:.42}
k-glyph .kg-l{fill:none;stroke:var(--kg-line);stroke-width:1.5}
k-glyph .kg-f{fill:var(--kg-line)}
k-glyph .kg-on{fill:var(--kg-line)}
k-glyph .kg-off{fill:var(--kg-line);opacity:.08}
k-glyph .kg-w{stroke:var(--kg-line);stroke-width:1.4;fill:var(--kg-dark)}
k-glyph .kg-w.kg-on{fill:var(--kg-line)}
k-glyph .kg-cap{fill:var(--kg-dark);stroke:var(--kg-line);stroke-width:1.3}
k-glyph .kg-s{fill:none;stroke:var(--kg-tint,var(--kg-text));stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}
k-glyph .kg-t{fill:var(--kg-tint,var(--kg-text));font-family:var(--font-small,"LN Small",Georgia,serif);font-weight:500}
k-glyph[tone=ink] .kg-t,k-glyph[tone=ink] .kg-s{--kg-tint:var(--kg-text)}
k-glyph.lit{--kg-face:rgba(236,190,98,.92);--kg-text:#1a1008;--kg-line:#ffe6ae;--kg-dark:#1a1008;transform:translateY(.05em);filter:drop-shadow(0 0 .35em rgba(255,196,96,.75))}
k-glyph.lit .kg-t,k-glyph.lit .kg-s{--kg-tint:#1a1008}
k-glyph .kg-ring{position:absolute;left:50%;top:50%;width:2.35em;height:2.35em;margin:-1.175em 0 0 -1.175em;transform:rotate(-90deg);overflow:visible;pointer-events:none}
k-glyph .kg-ring circle{fill:none;stroke-width:3;stroke:var(--kg-line)}
k-glyph .kg-ring circle:first-child{opacity:.2}
`;
function addCSS() {
  if (typeof document === 'undefined' || document.getElementById('kg-css')) return;
  const s = document.createElement('style');
  s.id = 'kg-css';
  s.textContent = CSS;
  document.head.append(s);
}

const Base = typeof HTMLElement === 'undefined' ? class {} : HTMLElement;
export class KGlyph extends Base {
  static observedAttributes = ['action', 'device', 'key', 'mouse', 'pad', 'code', 'kind'];
  connectedCallback() { live.add(this); this.draw(); }
  disconnectedCallback() { live.delete(this); }
  attributeChangedCallback() { if (this.isConnected) this.draw(); }
  draw() {
    const get = (a) => this.getAttribute(a);
    const pinned = get('device');
    const dev = pinned === 'pad' ? 'pad' : pinned ? 'kbm' : device;
    let what = null;
    if (get('key')) what = { key: get('key') };
    else if (get('mouse')) what = { mouse: get('mouse') };
    else if (get('pad')) what = { pad: get('pad') };
    else if (get('code')) what = fromCode(get('code'));
    else what = lookup(get('action'), dev);
    const kind = get('kind') || padKind;
    const html = draw(what, kind);
    if (html === this._html) return;
    this._html = html;
    this.innerHTML = html;
    this._ring = null;
    if (this._progress) this.progress = this._progress;
    if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label', label(get('action'), dev, what));
  }
  set lit(on) { this.classList.toggle('lit', !!on); }
  get lit() { return this.classList.contains('lit'); }
  /** 0..1: a ring that fills while a button is being held. 0 hides it. */
  set progress(v) {
    this._progress = v = Math.max(0, Math.min(1, v || 0));
    if (!this._ring) {
      if (!v) return;
      this.insertAdjacentHTML('beforeend', '<svg class="kg-ring" viewBox="0 0 60 60"><circle cx="30" cy="30" r="27"/><circle cx="30" cy="30" r="27" pathLength="100" stroke-dasharray="0 100"/></svg>');
      this._ring = this.lastElementChild;
    }
    this._ring.style.opacity = v ? 1 : 0;
    this._ring.lastElementChild.setAttribute('stroke-dasharray', `${(v * 100).toFixed(1)} 100`);
  }
  get progress() { return this._progress || 0; }
}

function label(action, dev, what) {
  if (!what) return action || '';
  if (what.key) return String(what.key).split(/[\s+]+/).map(keyName).join(' ');
  if (what.mouse) return { left: 'Left mouse button', right: 'Right mouse button', middle: 'Mouse wheel', move: 'Mouse' }[mouseId(what.mouse)] || 'Mouse button';
  return String(what.pad);
}

/** glyph('attack') → element that shows the right control and changes by itself with the device. */
export function glyph(action, opts = {}) {
  const el = document.createElement('k-glyph');
  if (action) el.setAttribute('action', action);
  for (const a of ['device', 'key', 'mouse', 'pad', 'code', 'kind', 'tone']) if (opts[a] !== undefined) el.setAttribute(a, opts[a]);
  return el;
}
/** The same as markup, for template strings. */
export function glyphHTML(action, opts = {}) {
  const at = ['device', 'key', 'mouse', 'pad', 'code', 'kind', 'tone'].filter((a) => opts[a] !== undefined).map((a) => ` ${a}="${opts[a]}"`).join('');
  return `<k-glyph${action ? ` action="${action}"` : ''}${at}></k-glyph>`;
}
/** 'kbm' | 'pad', and 'xbox' | 'ps' | 'nin'. */
export const currentDevice = () => device;
export const currentPadKind = () => padKind;

export function refreshGlyphs() { for (const el of live) el.draw(); }
function setDevice(d) {
  const next = d === 'pad' || d === true || (d && d.pad) ? 'pad' : 'kbm';
  const kind = sniffPad();
  if (next === device && kind === padKind) return;
  device = next;
  padKind = kind;
  refreshGlyphs();
}

/* ------------------------------------------------ start */

if (typeof window !== 'undefined') {
  addCSS();
  if (!customElements.get('k-glyph')) customElements.define('k-glyph', KGlyph);
  import('../input.js').then((m) => {
    input = m.input || m.default || null;
    if (!input) return;
    if (input.on) for (const [name, fn] of [['device', setDevice], ['bindings', refreshGlyphs]]) { try { input.on(name, fn); } catch { /* an older input.js */ } }
    setDevice(input.device);
    refreshGlyphs();
  }).catch(() => { /* default bindings are drawn */ });
  window.addEventListener('gamepadconnected', () => { padKind = sniffPad(); refreshGlyphs(); });
  // Widths depend on the real fonts, letters on the real keyboard.
  if (document.fonts) Promise.all([document.fonts.load('500 20px "LN Small"'), document.fonts.load('20px "LN Caps"')]).then(refreshGlyphs, () => {});
  try {
    const kb = navigator.keyboard;
    if (kb && kb.getLayoutMap) kb.getLayoutMap().then((m) => { layoutMap = m; refreshGlyphs(); }, () => {});
  } catch { /* US names */ }
}
