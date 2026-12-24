// The controls for both devices, drawn like a plate in an old book. Press anything: it is inked on the page and named.
// Plain library file; src/ui/pause.js opens it, from the pause menu and from the title.
// A name on the page can be clicked (or picked with the arrow keys / the d-pad) to give it another key or button: the page redraws itself.
//   const page = createControls(G, host);  page.open(onClose);  page.close();  page.update(realDt)
import { el, css, openMenu } from './ui.js';
import { makePaper } from './paper.js';
import { ornament, frame } from './icons.js';

const U = (text) => text.replace(/(-?\d*\.?\d+)u\b/g, 'calc(var(--u) * $1)');

// What every action is called here and how it is used. Which keys and buttons do it comes from the input module (binds()).
const ACTIONS = {
  move: ['Walk', 'He is slower than you are. Use it.'],
  look: ['Look', 'While you are locked on, the view keeps him in front of you.'],
  attack: ['Swing', 'Three in a row. The third is slow and strong.'],
  heavy: ['Heavy swing', 'Hold it for more. It breaks his stance.'],
  guard: ['Guard', 'Raise it just before a blow lands and you turn it aside.'],
  dodge: ['Roll', 'Through the blow, not away from it.'],
  sprint: ['Run', 'Hold it while you walk. It costs breath.'],
  heal: ['Drink', 'Cocoa. It takes a moment, and he knows it.'],
  lock: ['Lock on', 'Keeps your eyes on him. Press again to let go.'],
  interact: ['Use', 'Only when there is something to use.'],
  pause: ['Pause', 'The night waits.'],
};

const PAD_IDS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'LS', 'RS', 'UP', 'DOWN', 'LEFT', 'RIGHT'];

// Used until (or unless) the input module hands over its own table.
const DEFAULT_BINDS = {
  attack: { kb: ['Mouse0', 'KeyJ'], pad: ['RB'] },
  heavy: { kb: ['KeyF', 'KeyK'], pad: ['RT'] },
  guard: { kb: ['Mouse2', 'KeyL'], pad: ['LB'] },
  dodge: { kb: ['Space'], pad: ['B'] },
  sprint: { kb: ['ShiftLeft', 'ShiftRight'], pad: [] },
  heal: { kb: ['KeyR'], pad: ['X'] },
  lock: { kb: ['KeyQ', 'Mouse1'], pad: ['RS'] },
  pause: { kb: ['Escape'], pad: ['MENU'] },
};

/** Whatever shape the input module keeps its bindings in, turn it into { action: { kb: [code], pad: [id] } }. */
function normalise(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  const padName = (b) => {
    if (typeof b === 'number') return PAD_IDS[b];
    const s = String(b).toUpperCase();
    return { START: 'MENU', BACK: 'VIEW', SELECT: 'VIEW', R3: 'RS', L3: 'LS', RSB: 'RS', LSB: 'LS', L1: 'LB', R1: 'RB', L2: 'LT', R2: 'RT', DUP: 'UP', DDOWN: 'DOWN' }[s] || s;
  };
  const keyName = (k) => {
    const s = String(k);
    const m = { LMB: 'Mouse0', MMB: 'Mouse1', RMB: 'Mouse2', MOUSE0: 'Mouse0', MOUSE1: 'Mouse1', MOUSE2: 'Mouse2' }[s.toUpperCase()];
    return m || s;
  };
  for (const [action, b] of Object.entries(raw)) {
    if (!ACTIONS[action] || !b) continue;
    const kb = [].concat(b.kb ?? b.keys ?? b.key ?? b.keyboard ?? [], b.mouse ?? []).filter((k) => k != null);
    const pad = [].concat(b.pad ?? b.buttons ?? b.button ?? b.gamepad ?? []).filter((k) => k != null);
    out[action] = { kb: kb.map((k) => (typeof k === 'number' ? 'Mouse' + k : keyName(k))), pad: pad.map(padName) };
  }
  return Object.keys(out).length >= 4 ? out : null;
}

css('controls', U(`
.ctl { position: absolute; inset: 0; display: grid; place-items: center; opacity: 0; visibility: hidden; transition: opacity .2s, visibility 0s .2s; pointer-events: none; }
.ctl.on { opacity: 1; visibility: visible; transition: opacity .2s; }
.ctl-sheet { position: relative; width: 1660u; height: 900u; transform: translateY(46u) rotate(-.7deg); transition: transform .5s var(--slow); filter: drop-shadow(0 18u 40u #000c); }
.ctl.on .ctl-sheet { transform: none; }
.ctl-sheet > canvas, .ctl-sheet > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.ctl-sheet .orn-frame { color: #4a3018; opacity: .8; }
.ctl-rule { position: absolute; left: 50%; top: 104u; transform: translateX(-50%); color: #3a2614; }
.ctl-sheet svg { overflow: visible; color: var(--ink); }
.ctl-sheet text { fill: currentColor; }
.ctl-sheet .ttl { font-family: var(--f-display, var(--font-display)); font-weight: 700; font-size: 66px; text-anchor: middle; }
.ctl-sheet .fig { font-family: var(--font-text); font-style: italic; font-size: 25px; text-anchor: middle; }
.ctl-sheet .aid { font-family: var(--font-text); font-size: 21px; text-anchor: middle; opacity: .82; }
.ctl-sheet .lab { transition: color .35s; }
.ctl-sheet .lab.free { pointer-events: auto; cursor: pointer; }
.ctl-sheet .lab .hit { fill: #0000; opacity: 1; transform: none; transition: none; }
.ctl-sheet .lab.free:hover, .ctl-sheet .lab.pick { color: #6b3d06; }
.ctl-sheet .lab.free:hover .ink, .ctl-sheet .lab.pick .ink { opacity: .8; transform: none; }
.ctl-sheet .lab.ask { color: #7c1512; animation: ctl-ask 1s ease-in-out infinite; }
@keyframes ctl-ask { 50% { opacity: .45; } }
.ctl-sheet .lab text { font-family: var(--f-caps, var(--font-text)); font-size: 29px; letter-spacing: .04em; }
.ctl-sheet .lab .sub { font-family: var(--font-text); font-size: 21px; letter-spacing: 0; opacity: .85; }
.ctl-sheet .lab path { fill: none; stroke: currentColor; stroke-width: 1.4; opacity: .75; transition: stroke-width .25s, opacity .25s; }
.ctl-sheet .lab circle { fill: currentColor; }
.ctl-sheet .lab rect { fill: currentColor; opacity: 0; transform-box: fill-box; transform-origin: 0 50%; transform: scaleX(0); transition: transform .28s var(--slow), opacity .4s; }
.ctl-sheet .lab.on { color: #7c1512; transition: color .04s; }
.ctl-sheet .lab.on path { stroke-width: 3; opacity: 1; transition: none; }
.ctl-sheet .lab.on rect { opacity: 1; transform: none; }
.ctl-sheet .k .f { fill: #1a141000; stroke: currentColor; transition: fill .45s; }
.ctl-sheet .k .g { fill: none; stroke: currentColor; }
.ctl-sheet .k text { font-family: var(--f-small, var(--font-text)); font-size: 20px; text-anchor: middle; transition: fill .4s; }
.ctl-sheet .k { opacity: .4; }
.ctl-sheet .k.used { opacity: 1; }
.ctl-sheet .k.used .f { fill: #1a14101c; }
.ctl-sheet .k.on { opacity: 1; }
.ctl-sheet .k.on .f { fill: #1a1410; transition: fill .03s; }
.ctl-sheet .k.on text, .ctl-sheet .k.on .mark { fill: #eadfbf; stroke: #eadfbf; transition: fill .03s; }
.ctl-sheet .k.on text { stroke: none; }
.ctl-sheet .mark { fill: none; stroke: currentColor; stroke-width: 2.6; }
.ctl-sheet .half { transition: opacity .35s; }
.ctl-sheet .half.dim { opacity: .66; }
.ctl-say { position: absolute; left: 0; right: 0; bottom: 48u; text-align: center; color: var(--ink); font-family: var(--font-text); font-size: 28u; line-height: 1.2; white-space: nowrap; }
.ctl-say b { font-weight: 400; font-family: var(--f-caps, var(--font-text)); font-size: 34u; letter-spacing: .05em; color: #7c1512; margin-right: 14u; }
.ctl-foot { position: absolute; left: 0; right: 0; bottom: 24u; display: flex; justify-content: center; gap: 60u; }
.ctl-back { position: relative; font-family: var(--f-caps, var(--font-text)); font-size: 28u; letter-spacing: .08em; padding: 6u 34u; white-space: nowrap; }
.ctl-back + .ctl-back { pointer-events: auto; cursor: pointer; color: #b5ae9f; }
.ctl-back + .ctl-back:hover, .ctl-back.pick { color: var(--gold-hi) !important; }
.ctl-back i { position: absolute; left: 12%; right: 12%; bottom: 0; height: 2u; background: var(--gold-lt); transform: scaleX(0); transform-origin: 0 50%; }
`));

// ------------------------------------------------------------------ the drawing
const KX = 236, KY = 268, KU = 50, CUT = 324;
const LEGEND = { Escape: 'Esc', Tab: 'Tab', CapsLock: 'Caps', ShiftLeft: 'Shift', ControlLeft: 'Ctrl', MetaLeft: '', AltLeft: 'Alt', Space: '', Backquote: '`' };
const KEYS = [
  // code, column, row, width (in key widths); row 0 sits a little apart
  ['Escape', 0, 0, 1], ['F1', 2, 0, 1], ['F2', 3, 0, 1], ['F3', 4, 0, 1], ['F4', 5, 0, 1],
  ['Backquote', 0, 1, 1], ['Digit1', 1, 1, 1], ['Digit2', 2, 1, 1], ['Digit3', 3, 1, 1], ['Digit4', 4, 1, 1], ['Digit5', 5, 1, 1], ['Digit6', 6, 1, 1], ['Digit7', 7, 1, 1],
  ['Tab', 0, 2, 1.5], ['KeyQ', 1.5, 2, 1], ['KeyW', 2.5, 2, 1], ['KeyE', 3.5, 2, 1], ['KeyR', 4.5, 2, 1], ['KeyT', 5.5, 2, 1], ['KeyY', 6.5, 2, 1],
  ['CapsLock', 0, 3, 1.75], ['KeyA', 1.75, 3, 1], ['KeyS', 2.75, 3, 1], ['KeyD', 3.75, 3, 1], ['KeyF', 4.75, 3, 1], ['KeyG', 5.75, 3, 1], ['KeyH', 6.75, 3, 1],
  ['ShiftLeft', 0, 4, 2.25], ['KeyZ', 2.25, 4, 1], ['KeyX', 3.25, 4, 1], ['KeyC', 4.25, 4, 1], ['KeyV', 5.25, 4, 1], ['KeyB', 6.25, 4, 1], ['KeyN', 7.25, 4, 1],
  ['ControlLeft', 0, 5, 1.25], ['MetaLeft', 1.25, 5, 1.25], ['AltLeft', 2.5, 5, 1.25], ['Space', 3.75, 5, 6],
];
const keyBox = (code) => {
  const k = KEYS.find((q) => q[0] === code);
  if (!k) return null;
  const [, c, r, w] = k;
  return { x: KX + c * KU, y: KY + r * KU + (r ? 12 : 0), w: w * KU - 5, h: KU - 5 };
};
const BODY = 'M176 92C210 84 250 88 272 96L368 96C390 88 430 84 464 92C506 100 536 122 550 160C574 222 598 300 602 352C605 394 584 420 556 416C524 412 500 372 474 340C456 318 432 306 404 306L236 306C208 306 184 318 166 340C140 372 116 412 84 416C56 420 35 394 38 352C42 300 66 222 90 160C104 122 134 100 176 92Z';
const PX = 985, PY = 300, PS = 0.68;
const at = (x, y) => [PX + x * PS, PY + y * PS];
const MX = 676, MY = 352;

function drawing(used, legend) {
  const s = [];
  const put = (t) => s.push(t);
  put(`<defs>
    <pattern id="ctl-h" width="5.2" height="5.2" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 0V6" stroke="#1a1410" stroke-width="1.5" opacity=".62"/></pattern>
    <pattern id="ctl-x" width="4.6" height="4.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-42)"><path d="M0 0V6" stroke="#1a1410" stroke-width="1.3" opacity=".6"/></pattern>
    <path id="ctl-body" d="${BODY}"/>
    <path id="ctl-mouse" d="M55 0C88 0 108 22 108 62V122C108 158 86 180 55 180C24 180 2 158 2 122V62C2 22 22 0 55 0Z"/>
    <mask id="ctl-m1"><rect x="-50" y="-50" width="760" height="560" fill="#fff"/><use href="#ctl-body" transform="translate(-15,-20)" fill="#000"/></mask>
    <mask id="ctl-m2"><rect x="-50" y="-50" width="760" height="560" fill="#fff"/><use href="#ctl-body" transform="translate(-7,-9)" fill="#000"/></mask>
    <mask id="ctl-m3"><rect x="-30" y="-30" width="200" height="260" fill="#fff"/><use href="#ctl-mouse" transform="translate(-11,-12)" fill="#000"/></mask>
    <clipPath id="ctl-cut"><path d="M${KX - 20} ${KY - 20}H${KX + CUT}C${KX + CUT + 16} ${KY + 40} ${KX + CUT - 16} ${KY + 80} ${KX + CUT + 4} ${KY + 130}S${KX + CUT - 14} ${KY + 220} ${KX + CUT + 6} ${KY + 268}S${KX + CUT - 6} ${KY + 310} ${KX + CUT} ${KY + 340}H${KX - 20}Z"/></clipPath>
    <filter id="ctl-w" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="5"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter>
  </defs>`);

  // title and rules
  put('<text class="ttl" x="830" y="98">Controls</text>');
  put('<g filter="url(#ctl-w)" fill="none" stroke="currentColor"><path d="M893 196V716" stroke-width="1.2" opacity=".5"/><path d="M893 440l7 9-7 9-7-9Z" fill="currentColor" stroke="none"/></g>');

  // ---------- keyboard
  put('<g class="half" data-half="kbm">');
  put('<g clip-path="url(#ctl-cut)"><g filter="url(#ctl-w)">');
  for (const [code, , , w] of KEYS) {
    const b = keyBox(code);
    const label = code in LEGEND ? LEGEND[code] : /^Key/.test(code) ? legend(code) : code.replace(/^Digit/, '');
    const isUsed = used.has(code);
    put(`<g class="k${isUsed ? ' used' : ''}" data-c="${code}"><rect class="f" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="7" stroke-width="${isUsed ? 2.6 : 1.8}"/><rect class="g" x="${b.x + 5}" y="${b.y + 3}" width="${b.w - 10}" height="${b.h - 11}" rx="5" stroke-width="1.1"/><text x="${b.x + (w > 3 ? 60 : b.w / 2)}" y="${b.y + 26}" ${label.length > 3 ? 'style="font-size:17px"' : ''}>${label}</text></g>`);
  }
  put('</g></g>');
  put(`<path filter="url(#ctl-w)" d="M${KX + CUT} ${KY - 14}C${KX + CUT + 16} ${KY + 40} ${KX + CUT - 16} ${KY + 80} ${KX + CUT + 4} ${KY + 130}S${KX + CUT - 14} ${KY + 220} ${KX + CUT + 6} ${KY + 268}S${KX + CUT - 6} ${KY + 310} ${KX + CUT} ${KY + 326}" fill="none" stroke="currentColor" stroke-width="2"/>`);

  // ---------- mouse
  put(`<g transform="translate(${MX},${MY})"><g data-mouse filter="url(#ctl-w)">
    <path d="M55 0C55 -26 78 -34 74 -62C71 -84 52 -92 56 -116" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <use href="#ctl-mouse" fill="#fff4d62e" stroke="currentColor" stroke-width="3"/>
    <use href="#ctl-mouse" fill="url(#ctl-h)" mask="url(#ctl-m3)"/>
    <g class="k used" data-c="Mouse0"><path class="f" stroke-width="2" d="M55 0C22 0 2 22 2 62V74C20 81 38 83 55 83Z"/></g>
    <g class="k used" data-c="Mouse2"><path class="f" stroke-width="2" d="M55 0C88 0 108 22 108 62V74C90 81 72 83 55 83Z"/></g>
    <g class="k used" data-c="Mouse1"><rect class="f" style="fill:#e2d3a8" x="47" y="22" width="16" height="38" rx="8" stroke-width="2.2"/><path class="g" d="M50 32h10M50 41h10M50 50h10" stroke-width="1.3" data-wheel/></g>
  </g><g fill="none" stroke="currentColor" stroke-width="2.4" data-look><path d="M-14 116l-10 10 10 10"/><path d="M124 116l10 10-10 10"/><path d="M45 196l10 10 10-10"/></g></g>`);
  put('</g>');

  // ---------- controller
  const c2 = (id, x, y, r, inner) => `<g class="k${used.has('pad:' + id) ? ' used' : ''}" data-c="pad:${id}"><circle class="f" cx="${x}" cy="${y}" r="${r}" stroke-width="2.6"/>${inner}</g>`;
  put('<g class="half" data-half="pad">');
  put(`<g transform="translate(${PX},${PY}) scale(${PS})"><g filter="url(#ctl-w)">
    <g class="k${used.has('pad:LT') ? ' used' : ''}" data-c="pad:LT"><path class="f" stroke-width="3" d="M128 64C132 30 158 14 192 19C206 22 209 42 208 55C176 51 150 54 128 64Z"/><text x="172" y="46" style="font-size:20px">LT</text></g>
    <g class="k${used.has('pad:RT') ? ' used' : ''}" data-c="pad:RT"><path class="f" stroke-width="3" d="M512 64C508 30 482 14 448 19C434 22 431 42 432 55C464 51 490 54 512 64Z"/><text x="468" y="46" style="font-size:20px">RT</text></g>
    <g class="k${used.has('pad:LB') ? ' used' : ''}" data-c="pad:LB"><path class="f" stroke-width="3" d="M104 106C114 76 168 58 246 68L250 88C196 80 146 84 118 112Z"/><text x="186" y="83" style="font-size:19px">LB</text></g>
    <g class="k${used.has('pad:RB') ? ' used' : ''}" data-c="pad:RB"><path class="f" stroke-width="3" d="M536 106C526 76 472 58 394 68L390 88C444 80 494 84 522 112Z"/><text x="454" y="83" style="font-size:19px">RB</text></g>
    <use href="#ctl-body" fill="#efe0b8" stroke="currentColor" stroke-width="4.4"/>
    <use href="#ctl-body" fill="url(#ctl-h)" mask="url(#ctl-m1)"/>
    <use href="#ctl-body" fill="url(#ctl-x)" mask="url(#ctl-m2)"/>
    <path d="M190 108C216 102 246 104 268 112L372 112C394 104 424 102 450 108" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".6"/>
    <path d="M78 246C66 290 58 326 60 352M562 246C574 290 582 326 580 352" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".5"/>
    <circle cx="320" cy="134" r="15" fill="none" stroke="currentColor" stroke-width="2"/><path d="M320 125l5 9-5 9-5-9Z" fill="currentColor"/>
    <path class="g" d="M225 229h38v-0h0v38h-38Z" fill="none" stroke="none"/>
    ${c2('VIEW', 286, 170, 10, '')}${c2('MENU', 354, 170, 10, '<path class="mark" style="stroke-width:1.8" d="M349 166.500h10M349 170h10M349 173.500h10"/>')}
    <circle cx="190" cy="170" r="39" fill="#1a14100f" stroke="currentColor" stroke-width="2.6"/><circle cx="396" cy="250" r="39" fill="#1a14100f" stroke="currentColor" stroke-width="2.6"/>
    <circle cx="244" cy="250" r="39" fill="none" stroke="currentColor" stroke-width="1.6"/>
    <g data-stick="0">${c2('LS', 190, 170, 28, '<circle class="g mark" cx="190" cy="170" r="19" style="stroke-width:1.5"/>')}</g>
    <g data-stick="1">${c2('RS', 396, 250, 28, '<circle class="g mark" cx="396" cy="250" r="19" style="stroke-width:1.5"/>')}</g>
    <g class="k" data-c="pad:UP"><path class="f" stroke-width="2" d="M235 241V221q0-4 4-4h10q4 0 4 4V241l-9 9Z"/></g>
    <g class="k" data-c="pad:DOWN"><path class="f" stroke-width="2" d="M235 259V279q0 4 4 4h10q4 0 4-4V259l-9-9Z"/></g>
    <g class="k" data-c="pad:LEFT"><path class="f" stroke-width="2" d="M235 241H215q-4 0-4 4v10q0 4 4 4H235l9-9Z"/></g>
    <g class="k" data-c="pad:RIGHT"><path class="f" stroke-width="2" d="M253 241H273q4 0 4 4v10q0 4-4 4H253l-9-9Z"/></g>
    ${['Y,452,138', 'X,420,170', 'B,484,170', 'A,452,202'].map((q) => {
      const [id, x, y] = q.split(',');
      const shape = { A: `M${+x - 7} ${+y - 7}l14 14m0-14l-14 14`, B: `M${+x - 8} ${y}a8 8 0 1 0 16 0a8 8 0 1 0-16 0`, X: `M${+x - 7} ${+y - 7}h14v14h-14Z`, Y: `M${x} ${+y - 9}l9 15h-18Z` }[id];
      return c2(id, x, y, 16.5, `<text data-xb x="${x}" y="${+y + 7}" style="font-size:21px">${id}</text><path data-ps class="mark" style="display:none" d="${shape}"/>`);
    }).join('')}
  </g></g>`);
  put('</g>');
  return s.join('');
}

// Where the names stand. from = point on the drawing, via = bend, to = end of the line, side = which way the words run.
function labels(binds, keyName) {
  const c = (code, dx = 0.5, dy = 0.5) => { const b = keyBox(code); return b && [b.x + b.w * dx, b.y + b.h * dy]; };
  const has = (action, code) => binds[action] && (binds[action].kb.includes(code) || binds[action].pad.includes(code));
  const list = [];
  const add = (half, action, from, pts, side, sub = '') => { if (from) list.push({ half, action, from, pts, side, sub }); };
  // Around the keyboard: keys at its left edge are named on the left, the upper rows above it, the lower rows below it.
  const left = [], top = [], bottom = [];
  const width = (l) => Math.max(ACTIONS[l.action][0].length * 16, (l.sub || '').length * 10) + 26;
  for (const [action, b] of Object.entries(binds)) {
    const code = b.kb[0];
    if (!code || code === 'Mouse0' || code === 'Mouse2') continue;
    if (action === 'sprint' && binds.dodge?.kb.includes(code)) continue; // one key for both: told on the roll
    const k = KEYS.find((q) => q[0] === code), box = k && keyBox(code);
    const l = { half: 'kbm', action, side: '', pts: [], from: null, sub: b.kb.includes('Mouse1') && code !== 'Mouse1' ? 'or press the wheel' : action === 'heavy' && has('attack', 'Mouse0') ? 'or hold swing' : action === 'sprint' ? 'hold' : action === 'dodge' && has('sprint', code) ? 'hold to run' : '' };
    if (code === 'Mouse1') { l.from = [MX + 55, MY + 24]; l.want = MX - 60; l.half = 'kbm'; top.push(l); }
    else if (!box || box.x > KX + CUT - 26) { l.sub = keyName(code); l.want = 560; bottom.push(l); } // not on the drawn part of the keyboard: say it in words
    else if (k[1] < 0.5) { l.from = [box.x, box.y + box.h / 2]; l.want = l.from[1]; left.push(l); }
    else {
      const x = Math.min(box.x + box.w / 2, KX + CUT - 40);
      l.want = x;
      if (k[2] < 3) { l.from = [x, box.y]; top.push(l); } else { l.from = [x, box.y + box.h]; bottom.push(l); }
    }
    list.push(l);
  }
  const moveKey = keyBox('KeyA');
  const walk = { half: 'kbm', action: 'move', from: [moveKey.x, moveKey.y + moveKey.h / 2], want: moveKey.y + moveKey.h / 2, pts: [], sub: '' };
  left.push(walk); list.push(walk);
  left.sort((a, b) => a.want - b.want);
  let y = 0;
  for (const l of left) { y = Math.max(l.want + (l.want > 470 ? 8 : 0), y); l.pts = [[218, y]]; l.side = 'end'; y += l.sub ? 72 : 50; }
  const spread = (row, lo, hi, at, side) => {
    row.sort((a, b) => a.want - b.want);
    let x = lo;
    for (const l of row) { const w = width(l); l.x = Math.max(l.want, x + w / 2); x = l.x + w / 2; }
    x = hi;
    for (const l of [...row].reverse()) { const w = width(l); l.x = Math.min(l.x, x - w / 2); x = l.x - w / 2; }
    for (const l of row) { l.pts = [[l.x, at]]; l.side = side; }
  };
  spread(top, 214, 590, 236, 'middle-up');
  spread(bottom, 214, bottom.some((l) => l.action === 'dodge' && l.sub) ? 680 : 640, 628, 'middle-down'); // a wider word moves to the right, so the next line stays clear of the letters
  const m = { Mouse0: [[MX + 28, MY + 40], [[MX - 8, MY - 64]], 'end-up'], Mouse2: [[MX + 82, MY + 40], [[MX + 112, MY - 64]], 'start-up'] };
  for (const [action, b] of Object.entries(binds)) for (const code of ['Mouse0', 'Mouse2']) if (b.kb[0] === code) add('kbm', action, ...m[code]);
  list.push({ half: 'kbm', action: 'look', from: null, pts: [[MX + 55, MY + 222]], side: 'middle-down', sub: '' });
  // controller
  const q = {
    LT: [at(150, 40), [[998, 312]], 'end'], LB: [at(130, 90), [[998, 364]], 'end'], RT: [at(494, 40), [[1418, 316]], 'start'], RB: [at(512, 90), [[1418, 364]], 'start'],
    B: [at(500, 170), [[1418, 416]], 'start'], A: [at(458, 218), [at(500, 252), [1418, 478]], 'start'], X: [at(416, 154), [[1296, 262]], 'middle-up'], Y: [at(452, 122), [[1380, 262]], 'middle-up'],
    MENU: [at(354, 160), [[1186, 262]], 'middle-up'], VIEW: [at(286, 160), [[1090, 262]], 'middle-up'], LS: [at(162, 170), [[998, 424]], 'end'], UP: [at(238, 222), [at(150, 262), [998, 492]], 'end'], LEFT: [at(214, 250), [[998, 530]], 'end'], DOWN: [at(238, 280), [[998, 568]], 'end'], RIGHT: [at(272, 256), [[1190, 588]], 'middle-down'], RS: [at(424, 256), [at(486, 306), [1418, 536]], 'start'],
  };
  for (const [action, b] of Object.entries(binds)) {
    for (const id of b.pad.slice(0, 1)) {
      if (id === 'RS' || (action === 'sprint' && binds.dodge?.pad.includes(id))) continue; // told on the stick and on the roll button
      if (q[id]) add('pad', action, ...q[id], action === 'dodge' && has('sprint', id) ? 'hold to run' : '');
    }
  }
  add('pad', 'move', ...q.LS, has('sprint', 'LS') ? 'press: run' : '');
  add('pad', 'look', ...q.RS, has('lock', 'RS') ? 'press to lock on' : '');
  return list;
}

function drawLabels(list) {
  return list.map((l) => {
    const name = ACTIONS[l.action][0];
    const end = l.pts[l.pts.length - 1];
    const dir = l.side.split('-');
    const up = dir[1] === 'up', down = dir[1] === 'down';
    const anchor = dir[0];
    const tx = end[0] + (anchor === 'end' && !up ? -10 : anchor === 'start' && !up ? 10 : 0);
    const ty = up ? end[1] - (l.sub ? 34 : 12) : down ? end[1] + 30 : end[1] + 9;
    const w = name.length * 14.5;
    const ux = anchor === 'end' ? tx - w : anchor === 'middle' ? tx - w / 2 : tx;
    const line = l.from ? `<path d="M${l.from.map((n) => n.toFixed(1))}L${l.pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}"/><circle cx="${l.from[0].toFixed(1)}" cy="${l.from[1].toFixed(1)}" r="3.6"/>` : '';
    return `<g class="lab${['move', 'look', 'pause'].includes(l.action) ? '' : ' free'}" data-half="${l.half}" data-act="${l.action}">${line}<text x="${tx}" y="${ty}" text-anchor="${anchor}">${name}</text><rect class="ink" x="${ux.toFixed(1)}" y="${ty + 7}" width="${w.toFixed(1)}" height="2.6"/><rect class="hit" x="${ux.toFixed(1)}" y="${ty - 28}" width="${w.toFixed(1)}" height="${l.sub ? 60 : 40}"/>${l.sub ? `<text class="sub" x="${tx}" y="${ty + 24}" text-anchor="${anchor}">${l.sub}</text>` : ''}</g>`;
  }).join('');
}

// ------------------------------------------------------------------ the page
export function createControls(G, host) {
  const page = el('section', 'ctl', host);
  const sheet = el('div', 'ctl-sheet', page);
  const foot = el('div', 'ctl-foot', page);
  const back = el('div', 'ctl-back', foot, 'Back');
  const reset = el('div', 'ctl-back', foot, 'Reset the keys');
  const ring = el('i', '', back);
  let say = null, svg = null, menu = null, done = null, isOpen = false;
  let standard = '';
  let binds = DEFAULT_BINDS, acts = new Map(), parts = new Map();
  let holdB = 0, padFresh = false, talk = 0, wheel = 0, mx = 0, my = 0, lastDevice = '';
  const down = new Map(); // control id -> true while it is held

  const IDLE = 'Press any key or button to see what it does. Pick a name to change it.';
  let pick = -1, asking = null, stopAsking = null, changed = false;
  const nameKey = (code) => { try { return G.input.labelOf('kb', code) || code; } catch { return code; } };

  // what the arrow keys and the d-pad go through: the names of that half, then "Reset" if there is something to reset
  const free = (half) => [...svg.querySelectorAll(`.lab.free[data-half="${half}"]`), ...(changed ? [reset] : [])];
  const unpick = () => { pick = -1; page.querySelectorAll('.pick').forEach((n) => n.classList.remove('pick')); };
  function putBack() {
    G.input?.resetBindings?.();
    changed = false; reset.style.display = 'none';
    build(); fit();
    say.textContent = 'Every key is back where it was.'; talk = 4;
    G.bus?.emit('ui:toggle', {});
  }
  reset.addEventListener('click', () => { if (!asking) putBack(); });
  function choose(half, by) {
    const list = free(half);
    if (!list.length || asking) return;
    pick = (pick + by + list.length * 2) % list.length;
    page.querySelectorAll('.pick').forEach((n) => n.classList.remove('pick'));
    list[pick].classList.add('pick');
    G.bus?.emit('ui:move', {});
  }
  /** Waits for the next key or button and gives it to the action. */
  function ask(node) {
    if (node === reset) return putBack();
    if (!node || asking || !G.input?.capture) return;
    const action = node.dataset.act;
    asking = node;
    node.classList.add('ask');
    say.textContent = '';
    el('b', '', say, ACTIONS[action][0]);
    say.append('Press the new key or button. Esc leaves it as it is.');
    G.bus?.emit('ui:ok', {});
    // one frame later, or the press that chose the name would be the answer
    const t = setTimeout(() => {
      stopAsking = G.input.capture(({ device, code }) => {
        const name = ACTIONS[action][0];
        endAsk();
        if (code === 'Escape' || code === 'START') { say.textContent = IDLE; return; }
        // A click on another name or on a button of this page means that name or button, not "put it on the left mouse button".
        if (code === 'Mouse0' && under?.closest?.('.lab.free, .ctl-back')) { say.textContent = IDLE; quietUntil = 0; return; }
        const ok = G.input.rebind(action, device === 'pad' ? 'pad' : 'kb', code);
        G.bus?.emit(ok ? 'ui:toggle' : 'ui:deny', {});
        if (ok) { build(); fit(); changed = true; reset.style.display = ''; }
        say.textContent = '';
        el('b', '', say, name);
        say.append(ok ? `is on ${(device === 'pad' ? G.input.labelOf('pad', code) : nameKey(code)) || code} now.` : 'cannot go there. The browser keeps that key for itself.');
        talk = 4;
      });
    }, 160);
    stopAsking = () => clearTimeout(t);
  }
  function endAsk() {
    stopAsking?.(); stopAsking = null;
    asking?.classList.remove('ask'); asking = null; unpick();
    quietUntil = performance.now() + 250;
  }
  function fit() {
    svg.querySelectorAll('.lab').forEach((n) => { // the ink line under a name is as long as the name
      const b = n.querySelector('text').getBBox();
      n.querySelectorAll('rect').forEach((r) => { r.setAttribute('x', b.x.toFixed(1)); r.setAttribute('width', b.width.toFixed(1)); });
    });
    lastDevice = '';
  }
  let paper = null;
  let quietUntil = 0, holdRun = [], heldFor = 0, under = null; // under = what the pointer is over
  const place = (node, value) => { if (node && node.__at !== value) { node.__at = value; node.setAttribute('transform', value); } };

  function build() {
    binds = normalise(G.input?.bindings || G.input?.binds || G.input?.map) || DEFAULT_BINDS;
    acts = new Map();
    const link = (id, action) => acts.set(id, [...(acts.get(id) || []), action]);
    holdRun = [];
    for (const [action, b] of Object.entries(binds)) {
      for (const [dev, pre] of [['kb', ''], ['pad', 'pad:']]) for (const k of b[dev]) {
        if (action === 'sprint' && binds.dodge?.[dev].includes(k)) holdRun.push(pre + k); // the same key: a tap rolls, holding it runs
        else link(pre + k, action);
      }
    }
    link('hold', 'sprint');
    const live = G.input?.bindings;
    for (const [m, k] of [['forward', 'KeyW'], ['left', 'KeyA'], ['back', 'KeyS'], ['right', 'KeyD']]) for (const code of live?.[m]?.kb || [k]) if (!acts.has(code)) link(code, 'move');
    link('look', 'look'); link('stick0', 'move'); link('stick1', 'look');
    const used = new Set(acts.keys());
    used.add('pad:LS'); used.add('pad:RS');
    sheet.textContent = '';
    paper = paper || makePaper(740, 401, { seed: 21, torn: 6.5, light: [0.5, 0.42, 0.68] }); // the sheet stays, only the drawing on it changes
    sheet.appendChild(paper);
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 1660 900');
    const jkl = ['attack', 'heavy', 'guard'].map((a) => binds[a]?.kb.find((k) => /^Key[JKL]$/.test(k))?.slice(3));
    const aid = jkl.every(Boolean) ? `<text class="aid" x="470" y="766">No mouse? ${jkl[0]} swings, ${jkl[1]} swings hard, ${jkl[2]} guards, the arrow keys look.</text>` : '';
    svg.innerHTML = drawing(used, (code) => { try { return G.input.labelOf('kb', code) || code.slice(3); } catch { return code.slice(3); } }) + drawLabels(labels(binds, nameKey)) + '<text class="fig" x="470" y="732">Fig. 1. The keyboard and the mouse</text><text class="fig" x="1236" y="732">Fig. 2. The controller</text>' + aid;
    sheet.appendChild(svg);
    el('div', 'ctl-rule', sheet).innerHTML = ornament('divider', { width: 620, motif: 'star' });
    frame(sheet, { size: 150, inset: 44, opacity: 0.8 });
    say = el('div', 'ctl-say', sheet, IDLE);
    parts = new Map();
    svg.querySelectorAll('[data-c]').forEach((n) => parts.set(n.dataset.c, n));
    svg.querySelectorAll('.lab.free').forEach((n) => n.addEventListener('click', (e) => { e.stopPropagation(); ask(n); }));
    pick = -1;
  }

  function name(actions) {
    const a = ACTIONS[actions[0]];
    if (!a) return;
    say.textContent = '';
    el('b', '', say, a[0]);
    say.append(a[1]);
    talk = 5;
  }
  function press(id, on) {
    if (on === down.has(id)) return;
    if (on) down.set(id, true); else down.delete(id);
    parts.get(id)?.classList.toggle('on', on);
    const actions = acts.get(id);
    if (!actions) return;
    for (const a of actions) {
      const still = [...down.keys()].some((k) => acts.get(k)?.includes(a));
      svg.querySelectorAll(`[data-act="${a}"]`).forEach((n) => n.classList.toggle('on', still));
    }
    if (on && performance.now() > quietUntil) name(actions); // the press that has just been given to an action keeps its own answer on the page
  }
  const letGo = () => { heldFor = 0; for (const id of [...down.keys()]) press(id, false); };

  const onKey = (e) => {
    const on = e.type === 'keydown';
    if (on && e.repeat) return;
    if (on && !asking && performance.now() > quietUntil) {
      const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code];
      if (by) { choose('kbm', by); return; }
      if (e.code === 'Enter' && pick >= 0) { ask(free('kbm')[pick]); return; }
    }
    press(e.code === 'ShiftRight' ? 'ShiftLeft' : e.code, on);
  };
  const onMouse = (e) => {
    const on = e.type === 'mousedown';
    if (on && !asking) unpick(); // the mouse takes over from the arrow keys, or a click on "Back" would still mean the picked name
    press('Mouse' + e.button, on);
  };
  const onMove = (e) => { under = e.target; mx = Math.max(-1, Math.min(1, mx + (e.movementX || 0) / 90)); my = Math.max(-1, Math.min(1, my + (e.movementY || 0) / 90)); };
  const onWheel = (e) => { wheel += Math.sign(e.deltaY); };
  const LISTEN = [['keydown', onKey], ['keyup', onKey], ['mousedown', onMouse], ['mouseup', onMouse], ['pointermove', onMove], ['wheel', onWheel], ['blur', letGo]];

  function pads() {
    try { return [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected !== false); } catch { return []; }
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    endAsk();
    unpick();
    page.classList.remove('on');
    for (const [n, fn] of LISTEN) window.removeEventListener(n, fn, true);
    letGo();
    menu?.close(); menu = null;
    const fn = done; done = null;
    fn?.();
  }

  return {
    get isOpen() { return isOpen; },
    async init() { try { standard = JSON.stringify(normalise((await import('../input.js')).DEFAULT_BINDINGS)); } catch { /* no input module: nothing to reset */ } },
    get ready() { return !!svg; },
    build,
    open(onClose) {
      if (isOpen) return;
      if (!svg) build();
      changed = JSON.stringify(normalise(G.input?.bindings)) !== standard;
      reset.style.display = changed ? '' : 'none';
      isOpen = true; done = onClose; holdB = 0; padFresh = true; talk = 0; mx = my = 0;
      say.textContent = IDLE;
      page.classList.add('on');
      fit();
      for (const [n, fn] of LISTEN) window.addEventListener(n, fn, { capture: true, passive: true });
      menu = openMenu({
        // Enter and A belong to a picked name first, and Space and A want to be tried out: only a click or Enter leaves.
        items: [{ el: back, onSelect: () => { if (!asking && pick < 0 && performance.now() > quietUntil && !pads().some((p) => p.buttons[0]?.pressed) && !G.input?.isDown?.('Space')) close(); } }],
        // On a controller B is also "dodge" and wants to be tried out here, so it has to be held to leave.
        onBack: () => { if (!asking && performance.now() > quietUntil && !pads().some((p) => p.buttons[1]?.pressed)) close(); },
      });
    },
    close,
    update(dt) {
      if (!isOpen) return;
      const list = pads();
      const pad = list.find((p) => p.index === G.input?.sticks?.index) || list[0]; // some computers list a dead one first: take the one the game listens to
      if (pad) {
        // buttons already down when the page opens don't count
        if (padFresh && pad.buttons.some((b) => b.pressed)) return;
        padFresh = false;
        const was = new Set(down.keys());
        pad.buttons.forEach((b, i) => { if (PAD_IDS[i]) press('pad:' + PAD_IDS[i], b.pressed || b.value > 0.4); });
        const fresh = (id) => down.has('pad:' + id) && !was.has('pad:' + id);
        if (!asking && performance.now() > quietUntil) {
          if (fresh('DOWN') || fresh('RIGHT')) choose('pad', 1);
          else if (fresh('UP') || fresh('LEFT')) choose('pad', -1);
          else if (fresh('A') && pick >= 0) ask(free('pad')[pick]);
        }
        for (const i of [0, 1]) {
          const x = pad.axes[i * 2] || 0, y = pad.axes[i * 2 + 1] || 0;
          place(svg.querySelector(`[data-stick="${i}"]`), `translate(${(x * 13).toFixed(1)},${(y * 13).toFixed(1)})`);
          press('stick' + i, Math.hypot(x, y) > 0.45);
        }
        const shapes = /054c|sony|playstation|dualsense|dualshock/i.test(pad.id || '');
        if (svg.dataset.shapes !== String(shapes)) {
          svg.dataset.shapes = shapes;
          svg.querySelectorAll('[data-ps]').forEach((n) => { n.style.display = shapes ? '' : 'none'; });
          svg.querySelectorAll('[data-xb]').forEach((n) => { n.style.display = shapes ? 'none' : ''; });
        }
        holdB = pad.buttons[1]?.pressed ? holdB + dt : Math.max(0, holdB - dt * 3);
        ring.style.transform = `scaleX(${Math.min(1, Math.max(0, (holdB - 0.12) / 0.5)).toFixed(3)})`;
        if (holdB > 0.62 && !asking) { G.bus?.emit('ui:back', {}); close(); return; }
      }
      heldFor = holdRun.some((id) => down.has(id)) ? heldFor + dt : 0;
      press('hold', heldFor > 0.22);
      // the drawn mouse moves with yours
      mx *= Math.exp(-dt * 7); my *= Math.exp(-dt * 7);
      place(svg.querySelector('[data-mouse]'), `translate(${(mx * 16).toFixed(1)},${(my * 14).toFixed(1)}) rotate(${(mx * 5).toFixed(1)} 55 90)`);
      press('look', Math.hypot(mx, my) > 0.5 || (down.has('look') && Math.hypot(mx, my) > 0.18));
      if (wheel) place(svg.querySelector('[data-wheel]'), `translate(0,${((wheel * 3) % 9).toFixed(1)})`);
      const dev = G.input?.device || 'kbm';
      if (dev !== lastDevice) {
        lastDevice = dev;
        svg.querySelectorAll('[data-half]').forEach((n) => n.classList.toggle('dim', (n.dataset.half === 'pad') !== (dev === 'pad')));
        back.firstChild.textContent = dev === 'pad' ? 'Hold B to go back' : 'Back';
      }
      if (talk > 0 && !down.size) { talk -= dt; if (talk <= 0) say.textContent = IDLE; }
    },
  };
}
