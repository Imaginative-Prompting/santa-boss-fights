// OLD NICK: everything drawn over the picture. Title, menus, controls, HUD, subtitles, the List, death and victory.
// Plain DOM: only transforms and opacity move during the fight, so it costs the frame almost nothing.
// Menus read keyboard, mouse and controller by themselves; the game only listens to the events (ui.on).

import { createCoach } from './coach.js';

const SAVE = 'oldnick.ui.1';
const DEFAULTS = { master: 0.9, music: 0.75, sfx: 0.9, voice: 1, quality: 'auto', shake: 1, sens: 0.5, invertY: false, subtitles: true, hints: true };
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const ROMAN = ['', 'I', 'II', 'III'];

// ───────────────────────────────────────────────────────── small drawings
const TICK = '<svg class="tick" viewBox="0 0 100 100"><path pathLength="1" d="M12 56 C22 62 30 74 37 86 C48 58 66 30 92 10"/></svg>';
const RULE = '<svg class="rule" viewBox="0 0 700 16" preserveAspectRatio="none"><path d="M0 8 L310 6.6 L310 9.4 Z M700 8 L390 6.6 L390 9.4 Z" fill="#a99a76"/><path d="M350 0 L360 8 L350 16 L340 8 Z M326 4 L331 8 L326 12 L321 8 Z M374 4 L379 8 L374 12 L369 8 Z" fill="#c9b88e"/></svg>';
const FEATHER = '<svg class="quill" viewBox="0 0 90 150"><path d="M4 148 C14 108 30 72 52 42 C62 28 74 13 86 2 C89 30 82 62 62 86 C52 98 36 107 25 111 C18 122 11 136 7 147 Z" fill="#efe7d6"/><path d="M52 42 C62 28 74 13 86 2 C89 30 82 62 62 86 L56 82 L60 74 L48 78 L56 64 L42 70 L52 56 Z" fill="#b9ac97" opacity=".8"/><path d="M4 148 C18 106 42 58 82 8" fill="none" stroke="#6f5c45" stroke-width="2.2"/><path d="M3 149 L9 136 L12 138 Z" fill="#1c120b"/></svg>';
const MUG = '<svg viewBox="0 0 100 100"><g class="steam" fill="none" stroke="#efe8da" stroke-width="3" stroke-linecap="round" opacity=".6"><path d="M36 24 C30 16 42 13 36 4"/><path d="M52 22 C46 14 58 11 52 2"/></g><path d="M18 32 H70 L66 90 Q44 98 22 90 Z" fill="#3b4148"/><path d="M18 32 H34 L35 92 Q27 92 22 90 Z" fill="#6d7680"/><path d="M60 32 H70 L66 90 Q62 92 58 92.500 Z" fill="#23272c"/><path d="M69 42 C92 38 92 76 67 72" fill="none" stroke="#59616a" stroke-width="6"/><ellipse cx="44" cy="32" rx="26" ry="7.500" fill="#8c959e"/><ellipse cx="44" cy="33" rx="22.500" ry="5.600" fill="#4b2714"/><ellipse cx="40" cy="32" rx="10" ry="2.400" fill="#8d5630"/><path d="M20 58 H68 M21 66 H67.500" stroke="#a5120d" stroke-width="4"/></svg>';
const LANTERN = '<svg viewBox="0 0 100 100"><path d="M50 6 C40 6 38 14 42 18 H58 C62 14 60 6 50 6 Z" fill="none" stroke="#b89a5c" stroke-width="4"/><path d="M34 22 H66 L70 30 H30 Z" fill="#8a7142"/><path class="glass" d="M33 32 H67 L63 78 H37 Z" fill="#3a2a16"/><path class="flame" d="M50 40 C60 52 60 62 50 72 C40 62 41 52 50 40 Z" fill="#ffb14a"/><path d="M33 32 L37 78 M67 32 L63 78 M50 32 V78" stroke="#6b5631" stroke-width="3"/><path d="M34 78 H66 L69 88 H31 Z" fill="#8a7142"/></svg>';
const mouse = (b) => `<svg class="mouse" viewBox="0 0 60 82"><rect x="4" y="4" width="52" height="74" rx="26" fill="rgba(18,18,20,.75)" stroke="#cfc5ae" stroke-width="3.500"/>${b === 'l' ? '<path d="M6 34 V30 A24 24 0 0 1 28 6 V34 Z" fill="#c9301f"/>' : ''}${b === 'r' ? '<path d="M54 34 V30 A24 24 0 0 0 32 6 V34 Z" fill="#c9301f"/>' : ''}<path d="M30 5 V34 M5 35 H55" stroke="#cfc5ae" stroke-width="3"/><rect x="26" y="14" width="8" height="15" rx="4" fill="${b === 'm' ? '#c9301f' : '#cfc5ae'}"/>${b === 'move' ? '<path d="M30 44 V70 M17 57 H43 M30 44 l-4 5 M30 44 l4 5 M30 70 l-4 -5 M30 70 l4 -5 M17 57 l5 -4 M17 57 l5 4 M43 57 l-5 -4 M43 57 l-5 4" stroke="#f3ead4" stroke-width="2.600" fill="none"/>' : ''}</svg>`;
const key = (t) => `<span class="key">${t}</span>`;
const btn = (t) => `<span class="btn">${t}</span>`;
const wide = (t) => `<span class="btn wide">${t}</span>`;
const stick = (t) => `<span class="btn stick">${t}</span>`;

const GLYPH = {
  move: { kbm: key('W') + key('A') + key('S') + key('D'), pad: stick('L') },
  look: { kbm: mouse('move'), pad: stick('R') },
  light: { kbm: mouse('l'), pad: wide('RB') },
  heavy: { kbm: mouse('r'), pad: wide('RT') },
  dodge: { kbm: key('Space'), pad: btn('B') },
  sprint: { kbm: key('Shift'), pad: 'hold ' + btn('B') },
  guard: { kbm: key('Q'), pad: wide('LB') },
  art: { kbm: key('F'), pad: wide('LT') },
  flask: { kbm: key('R'), pad: btn('X') },
  lock: { kbm: key('Tab'), pad: stick('R') + '<span>press</span>' },
  pause: { kbm: key('Esc'), pad: wide('START') },
  confirm: { kbm: key('Enter'), pad: btn('A') },
  back: { kbm: key('Esc'), pad: btn('B') },
  skip: { kbm: key('Space'), pad: btn('A') },
};
const CONTROLS = [
  ['Move', '', 'move'], ['Look around', '', 'look'], ['Light attack', '', 'light'], ['Heavy attack', 'hold to charge', 'heavy'],
  ['Dodge', 'through the blow, not away from it', 'dodge'], ['Sprint', 'hold', 'sprint'], ['Guard', 'at the last instant: deflect', 'guard'],
  ['Lantern burst', 'when it burns bright', 'art'], ['Drink cocoa', 'heals', 'flask'], ['Lock on', '', 'lock'], ['Pause', '', 'pause'],
];

// ───────────────────────────────────────────────────────── parchment, made from noise
function parchment(w, h, seed, edge = 9, ring = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const P = new Float32Array(65536); for (let i = 0; i < 65536; i++) P[i] = rnd();
  const vn = (x, y) => { const X = Math.floor(x), Y = Math.floor(y); let u = x - X, v = y - Y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = X & 255, b = (X + 1) & 255, e = (Y & 255) << 8, f = ((Y + 1) & 255) << 8; const p = P[a + e], q = P[b + e], r = P[a + f], t = P[b + f]; return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v; };
  const fbm = (x, y, o) => { let a = 0.5, r = 0, n = 0; for (let i = 0; i < o; i++) { r += a * vn(x, y); n += a; a *= 0.5; x = x * 2.03 + 17; y = y * 2.03 + 9; } return r / n; };
  const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const rx = w * (0.62 + rnd() * 0.2), ry = h * (0.2 + rnd() * 0.5), rr = 40 + rnd() * 8;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const ex = Math.min(x, w - 1 - x), ey = Math.min(y, h - 1 - y);
    const dd = Math.min(ex, ey) - (fbm(x * 0.05, y * 0.05, 3) * edge + vn(x * 0.33, y * 0.33) * 2);
    const al = ss(0, 1.5, dd);
    if (al <= 0) continue;
    const n = fbm(x * 0.012 + 3, y * 0.012, 4), f = vn(x * 0.4, y * 1.1) * 0.5 + vn(x * 1.3, y * 0.35) * 0.5;
    let l = 0.86 + (n - 0.5) * 0.42 + (f - 0.5) * 0.09;
    const burn = ss(-2, 24, dd); l *= 0.38 + 0.62 * burn;
    if (ring) { const q = Math.hypot(x - rx, (y - ry) * 1.04), a = Math.exp(-((q - rr) * (q - rr)) / 7) * ss(0.25, 0.75, fbm(x * 0.05, y * 0.05 + 40, 2)); l *= 1 - 0.27 * a; }
    const k = Math.abs(((y / h) * 3 + 0.02) % 1 - 0.5) * 2; const kk = (1 - k) * 90; l *= 1 - 0.07 * Math.exp(-kk * kk);
    d[i] = 233 * l; d[i + 1] = 210 * l * (0.95 + 0.05 * burn); d[i + 2] = 166 * l * (0.86 + 0.14 * burn); d[i + 3] = 255 * al;
  }
  g.putImageData(img, 0, 0);
  return `url(${c.toDataURL()})`;
}

export function createUI({ root = document.body, audio = null } = {}) {
  if (!document.querySelector('link[href*="ui.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./ui.css', import.meta.url).href; document.head.appendChild(l); }
  const h = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
  const esc = (t) => String(t ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const ui = h('div', '', root); ui.id = 'ui';

  // saved things
  let save = { opt: {}, learned: {}, deaths: 0, wins: 0, best: 0, worst: null };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(SAVE) || '{}')); } catch { /* private window: play without memory */ }
  const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* same */ } };
  const options = Object.assign({}, DEFAULTS, save.opt);
  const L = {};
  const on = (n, f) => { (L[n] ||= []).push(f); return api; };
  const emit = (n, d = {}) => { for (const f of L[n] || []) { try { f(d); } catch (e) { console.error('[ui]', n, e); } } };
  const snd = (n, o) => { try { if (audio && audio.play) audio.play(n, o); } catch { /* sound never stops a menu */ } };
  let gestures = 0;
  const wake = () => { if (gestures++ < 4) { try { if (audio && audio.init) audio.init(); } catch { /* same */ } } };

  // paper is made once, off the first frame
  const paperTall = parchment(390, 420, 7, 10), paperSlip = parchment(420, 132, 21, 7, false);

  // ─────────────────────────────────────────────────────── screens
  const S = {};
  const screen = (n, cls = '') => (S[n] = h('div', `screen ${n} ${cls}`, ui));
  let cur = 'none', active = null, panel = null, device = 'kbm', shownAt = 0, practice = false, state = null;
  const now = () => performance.now() / 1000;                             // menus run on the real clock, not on frames
  const devEls = [];                     // elements whose glyphs follow the device in use
  const G = (a, d = device) => (GLYPH[a] ? GLYPH[a][d] : esc(a));
  const dev = (el, f) => { devEls.push([el, f]); el.innerHTML = f(device); return el; };
  const fill = (s, d = device) => String(s).replace(/\{(\w+)\}/g, (_, a) => G(a, d));

  // loading
  screen('loading');
  const load = h('div', 'mid', S.loading, `<svg class="flake" viewBox="-50 -50 100 100"><g stroke="#e9dfc8" stroke-width="2.200" stroke-linecap="round" fill="none">${[0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a})"><path d="M0 0 V-44 M0 -16 L-9 -25 M0 -16 L9 -25 M0 -28 L-8 -36 M0 -28 L8 -36"/></g>`).join('')}</g></svg><p>He is lighting the candles.</p><div class="track"><i></i></div>`);
  const loadBar = load.querySelector('.track i');

  // title
  screen('title', 'menuish');
  h('div', 'logo', S.title, `<div class="w saint"><b>SAINT</b></div><svg class="strike" viewBox="0 0 430 80"><path pathLength="1" stroke-width="10" d="M2 48 C70 30 150 54 226 36 S360 32 426 40"/><path pathLength="1" stroke-width="6" d="M404 54 C300 46 190 64 34 58"/></svg><div class="w old">Old</div><div class="w nick">NICK</div>`);
  h('div', 'tagline', S.title, 'He keeps a list. You are on it.');
  const mTitle = makeMenu(S.title, [
    { label: 'Face him', sub: 'the fight', act: () => { snd('ui_start'); emit('start', { practice: false }); } },
    { label: 'Practice', sub: 'the whole fight, and you cannot die', act: () => { snd('ui_start'); emit('start', { practice: true }); } },
    { label: 'Controls', sub: 'keyboard, mouse and controller', act: () => openPanel('controls') },
    { label: 'Options', sub: '', act: () => openPanel('options') },
  ]);
  const record = h('div', 'slip record on', S.title); record.style.backgroundImage = paperSlip; record.style.display = 'none';
  dev(h('div', 'foot', S.title), (d) => `<span>${d === 'pad' ? stick('L') : key('↑') + key('↓')} choose</span><span>${G('confirm', d)} accept</span>`);

  const mute = h('div', 'unmute', S.title, 'Click once, or press a key, for sound');

  // cinematic
  screen('intro');
  const bars = h('div', 'bars', S.intro, '<i></i><i></i>');
  const skip = dev(h('div', 'skip', S.intro), (d) => `${G('skip', d)} skip`);

  // hud
  screen('hud');
  const hurt = h('div', 'hurt', S.hud);
  const vit = h('div', 'vit', S.hud, '<div class="bar hp"><i class="lag"></i><i class="gain"></i><i class="fill"></i></div><div class="bar st"><i class="fill"></i></div>');
  const hpF = vit.querySelector('.hp .fill'), hpL = vit.querySelector('.hp .lag'), hpG = vit.querySelector('.hp .gain'), stB = vit.querySelector('.st'), stF = stB.querySelector('.fill');
  const flask = h('div', 'flask', S.hud, MUG + '<b>4</b>'); const flaskN = flask.querySelector('b');
  dev(h('span', 'k', flask), (d) => G('flask', d));
  const lamp = h('div', 'flask lamp', S.hud, `<svg class="ringsvg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="rgba(8,8,10,.55)" stroke="#3b3426" stroke-width="5"/><circle class="arc" cx="50" cy="50" r="46" fill="none" stroke="#ffb14a" stroke-width="5" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" transform="rotate(-90 50 50)"/></svg>${LANTERN}`);
  const lampArc = lamp.querySelector('.arc'); dev(h('span', 'k', lamp), (d) => G('art', d));
  const boss = h('div', 'boss', S.hud, '<div class="nm"><span>Saint Nicholas, Keeper of the List</span><span class="dmg"></span></div><div class="bar"><i class="lag"></i><i class="fill"></i><span class="notch" style="left:62%"></span><span class="notch" style="left:28%"></span></div><div class="pos"><i></i></div>');
  const bN = boss.querySelector('.nm span'), bD = boss.querySelector('.dmg'), bF = boss.querySelector('.fill'), bL = boss.querySelector('.lag'), bP = boss.querySelector('.pos'), bPi = bP.querySelector('i');
  const lock = h('div', 'lock', S.hud, '<i></i>');
  const prac = h('div', 'prac', S.hud, 'Practice<em>tonight you cannot die</em>');
  
  const coach = createCoach({ parent: S.hud, game: () => window.G });

  // these float over every screen of the fight, the cutscenes too
  const over = h('div', 'over', ui);
  const slip = h('div', 'slip', over); slip.style.backgroundImage = paperSlip;
  const prompt = h('div', 'prompt', over); let promptText = null;
  const sub = h('div', 'sub', over);
  const intro = h('div', 'card big', over);
  const phase = h('div', 'card phase', over);

  // pause
  screen('pause', 'menuish');
  h('h2', '', S.pause, 'Paused'); h('p', '', S.pause, 'He can wait. He has had practice.');
  const PM = [
    { label: 'Back to him', act: () => { snd('ui_back'); emit('resume'); } },
    { label: 'From the beginning', act: () => { snd('ui_start'); emit('restart'); } },
    { label: 'Go to part', kind: 'choice', opts: [1, 2, 3], show: (v) => ROMAN[v], get: () => phasePick, set: (v) => { phasePick = v; }, act: () => { snd('ui_start'); emit('phase', { phase: phasePick }); }, only: () => practice },
    { label: 'Controls', act: () => openPanel('controls') },
    { label: 'Options', act: () => openPanel('options') },
    { label: 'Leave the churchyard', sub: 'to the title', act: () => { snd('ui_back'); emit('quit'); } },
  ];
  let phasePick = 1;
  const mPause = makeMenu(S.pause, PM); mPause.back = () => { snd('ui_back'); emit('resume'); };
  const pauseScroll = h('div', 'scroll', S.pause); pauseScroll.style.backgroundImage = paperTall;

  // death
  screen('death');
  h('div', 'verdict', S.death, '<span>NAUGHTY</span>');
  const judge = h('div', 'judge', S.death);
  const deathScroll = h('div', 'scroll', S.death); deathScroll.style.backgroundImage = paperTall;
  dev(h('div', 'again', S.death), (d) => `${d === 'pad' ? btn('A') : key('Any key')} <span>face him again</span>`);

  // victory
  screen('victory', 'menuish');
  h('div', 'verdict', S.victory, '<span>NICE</span>');
  const judgeW = h('div', 'judge', S.victory);
  const winScroll = h('div', 'scroll', S.victory); winScroll.style.backgroundImage = paperTall;
  const mWin = makeMenu(S.victory, [{ label: 'Face him again', act: () => { snd('ui_start'); emit('restart'); } }, { label: 'Go home', act: () => { snd('ui_back'); emit('quit'); } }]);
  mWin.horizontal = true;

  // panels
  const controls = h('div', 'panel', ui);
  h('h2', '', controls, 'Controls'); controls.insertAdjacentHTML('beforeend', RULE);
  const grid = h('div', 'ctl', controls);
  const cols = ['kbm', 'pad'].map((d) => h('div', 'col', grid, `<h3>${d === 'kbm' ? 'Keyboard and mouse' : 'Controller'}</h3>` + CONTROLS.map(([l, n, a]) => `<div class="row">${l}${n ? `<em>${n}</em>` : ''}<span class="k">${GLYPH[a][d]}</span></div>`).join('')));
  h('div', 'nomouse', controls, `No mouse? ${key('J')} light ${key('K')} heavy ${key('L')} guard, and ${key('Tab')} keeps him in view`);
  dev(h('div', 'panelfoot', controls), (d) => `<span>${G('back', d)} back</span>`);

  const optPanel = h('div', 'panel', ui);
  h('h2', '', optPanel, 'Options'); optPanel.insertAdjacentHTML('beforeend', RULE);
  const slider = (k, label) => ({ k, label, kind: 'slider' });
  const OPT = [
    slider('master', 'Volume'), slider('music', 'Music'), slider('sfx', 'Effects'), slider('voice', 'His voice'),
    slider('sens', 'Camera speed'), { k: 'invertY', label: 'Invert camera height', kind: 'toggle' }, slider('shake', 'Camera shake'),
    { k: 'full', label: 'Full screen', kind: 'toggle' },
    { k: 'quality', label: 'Picture', kind: 'choice', opts: ['auto', 'low', 'medium', 'high'], show: (v) => ({ auto: 'Fit to this computer', low: 'Fast', medium: 'Balanced', high: 'Beautiful' }[v]) },
    { k: 'subtitles', label: 'Subtitles', kind: 'toggle' }, { k: 'hints', label: 'Button hints', kind: 'toggle' },
  ];
  const mOpt = { box: h('div', 'opts', optPanel), items: OPT, rows: [], idx: 0, back: closePanel };
  OPT.forEach((o, i) => {
    o.get = () => o.k === 'full' ? !!document.fullscreenElement : options[o.k]; o.set = (v) => { if (o.k === 'full') return fullscreen(v); options[o.k] = v; save.opt[o.k] = v; persist(); emit('option', { key: o.k, value: v }); if (o.k === 'hints') refreshHints(); };
    const r = h('div', 'oi', mOpt.box); mOpt.rows.push(r);
    r.addEventListener('pointerenter', () => { if (active === mOpt) select(mOpt, i); });
    r.addEventListener('pointerdown', (e) => {
      if (active !== mOpt) return; select(mOpt, i);
      const trk = r.querySelector('.trk');
      if (trk) { const mv = (ev) => { const b = trk.getBoundingClientRect(); o.set(Math.round(clamp((ev.clientX - b.left) / b.width) * 20) / 20); paintOpt(o, r); }; mv(e); const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); snd('ui_move'); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); } else adjust(e.target.classList.contains('l') ? -1 : 1, true);
    });
    paintOpt(o, r);
  });
  dev(h('div', 'panelfoot', optPanel), (d) => `<span>${d === 'pad' ? stick('L') : key('←') + key('→')} change</span><span>${G('back', d)} back</span>`);
  const fade = h('div', 'fade', ui);
  function fullscreen(v) {
    try { if (v) { const p = document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (p && p.then) p.then(() => { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {}); }).catch(() => {}); } else if (document.fullscreenElement) document.exitFullscreen(); } catch { /* not allowed here */ }
  }
  document.addEventListener('fullscreenchange', () => { const i = OPT.findIndex((o) => o.k === 'full'); paintOpt(OPT[i], mOpt.rows[i]); });

  function paintOpt(o, r) {
    const v = o.get();
    r.innerHTML = `<b>${o.label}</b>` + (o.kind === 'slider' ? `<span class="val"><span class="trk"><i style="transform:scaleX(${v})"></i><u style="left:${v * 100}%"></u></span><span class="num">${Math.round(v * 100)}</span></span>` : `<span class="val"><span class="arr l">‹</span><span>${o.kind === 'toggle' ? (v ? 'On' : 'Off') : o.show(v)}</span><span class="arr r">›</span></span>`);
  }

  // ─────────────────────────────────────────────────────── menus
  function makeMenu(parent, items) {
    const m = { box: h('div', 'menu', parent), items, rows: [], idx: 0, back: null, horizontal: false };
    items.forEach((it, i) => {
      const r = h('div', 'mi', m.box); m.rows.push(r); paintItem(it, r);
      r.addEventListener('pointerenter', () => { if (active === m) select(m, i); });
      r.addEventListener('click', (e) => { if (active !== m) return; select(m, i, true); if (it.kind === 'choice' && e.target.classList.contains('arr')) adjust(e.target.classList.contains('l') ? -1 : 1); else confirm(); });
    });
    m.rows[0].classList.add('sel');
    return m;
  }
  function paintItem(it, r) { r.innerHTML = TICK + it.label + (it.kind === 'choice' ? ` <span class="arr l">‹</span> ${it.show(it.get())} <span class="arr r">›</span>` : '') + (it.sub ? `<small>${it.sub}</small>` : ''); }
  function visible(m, i) { const it = m.items[i]; return !it.only || it.only(); }
  function select(m, i, quiet) { if (i === m.idx && m.rows[i].classList.contains('sel')) return; m.rows[m.idx].classList.remove('sel'); m.idx = i; m.rows[i].classList.add('sel'); if (!quiet) snd('ui_move'); }
  function step(d) { const m = active; if (!m) return; let i = m.idx; do { i = (i + d + m.items.length) % m.items.length; } while (!visible(m, i)); select(m, i); }
  function adjust(d, click) {
    const m = active; if (!m) return; const o = m.items[m.idx]; if (!o.kind) return;
    let v = o.get();
    if (o.kind === 'slider') v = clamp(Math.round((v + d * 0.05) * 20) / 20); else if (o.kind === 'toggle') v = !v; else { const k = o.opts.indexOf(v); v = o.opts[(k + d + o.opts.length) % o.opts.length]; }
    o.set(v); if (m === mOpt) paintOpt(o, m.rows[m.idx]); else paintItem(o, m.rows[m.idx]);
    if (!click || o.kind !== 'slider') snd('ui_move');
  }
  function confirm() { const m = active; if (!m) return; const it = m.items[m.idx]; if (m === mOpt) { if (it.kind !== 'slider') adjust(1); return; } if (it.act) { if (!/start|back/.test(String(it.act))) snd('ui_select'); it.act(); } }
  function openPanel(n) { panel = n; snd('ui_select'); ui.classList.add('paneled'); controls.classList.toggle('on', n === 'controls'); optPanel.classList.toggle('on', n === 'options'); if (n === 'controls') { active = { items: [], rows: [], back: closePanel }; paintCols(); } else { active = mOpt; select(mOpt, 0, true); } }
  function closePanel() { if (!panel) return; panel = null; snd('ui_back'); ui.classList.remove('paneled'); controls.classList.remove('on'); optPanel.classList.remove('on'); active = cur === 'pause' ? mPause : cur === 'title' ? mTitle : null; }
  function paintCols() { cols[0].classList.toggle('off', device === 'pad'); cols[1].classList.toggle('off', device !== 'pad'); }

  /** one place for every menu press, whatever it was pressed on */
  function nav(k) {
    const since = now() - shownAt;
    if (cur === 'death') { if (since > 0.65 && k !== 'up' && k !== 'down' && k !== 'left' && k !== 'right') { shownAt = 1e9; snd('ui_start'); emit('restart'); } return; }
    if (cur === 'intro') { if (k === 'ok' || k === 'back') emit('skip'); return; }
    if (!active || since < 0.12) return;
    if (cur === 'victory' && since < 1.6) return;
    if (k === 'up') { if (active.items.length && !active.horizontal) step(-1); }
    else if (k === 'down') { if (active.items.length && !active.horizontal) step(1); }
    else if (k === 'left' || k === 'right') { if (active.horizontal) step(k === 'left' ? -1 : 1); else if (active.items.length) adjust(k === 'left' ? -1 : 1); }
    else if (k === 'ok') { if (active.items.length) confirm(); else if (active.back) active.back(); }
    else if (k === 'back' && active.back) active.back();
  }
  const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', KeyE: 'ok', Escape: 'back', Backspace: 'back' };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    wake(); setDevice('kbm');
    if (cur === 'hud') return;
    if (e.repeat && !/Arrow|Key[WASD]/.test(e.code)) return;
    const k = KEYS[e.code]; if (k) nav(k); else if (cur === 'death' && !/Shift|Control|Alt|Meta/.test(e.code)) nav('ok');
  });
  addEventListener('pointerdown', (e) => { wake(); setDevice('kbm'); if (cur === 'death') nav('ok'); });
  let mx = 0, my = 0;
  addEventListener('pointermove', (e) => { if (Math.abs(e.screenX - mx) + Math.abs(e.screenY - my) > 6 && cur !== 'hud') setDevice('kbm'); mx = e.screenX; my = e.screenY; });

  // controller
  const was = []; let rep = 0, dir = '';
  function pollPad(dt) {
    let p = null; try { for (const q of navigator.getGamepads ? navigator.getGamepads() : []) if (q && q.connected && (!p || (p.mapping !== 'standard' && q.mapping === 'standard'))) p = q; } catch { return; }
    if (!p) return;
    const hit = []; p.buttons.forEach((b, i) => { const v = b.pressed || b.value > 0.4; if (v && !was[i]) hit.push(i); was[i] = v; });
    const x = p.axes[0] || 0, y = p.axes[1] || 0;
    let d = was[12] || y < -0.55 ? 'up' : was[13] || y > 0.55 ? 'down' : was[14] || x < -0.55 ? 'left' : was[15] || x > 0.55 ? 'right' : '';
    if (hit.length || d) { wake(); setDevice('pad'); }
    if (cur === 'hud') { dir = d; return; }
    if (d !== dir) { dir = d; rep = 0.38; if (d) nav(d); } else if (d) { rep -= dt; if (rep <= 0) { rep = 0.12; nav(d); } }
    for (const i of hit) { if (i === 0) nav('ok'); else if (i === 1) nav('back'); else if (i === 9) nav(cur === 'pause' ? 'back' : 'ok'); else if (cur === 'death' && i < 8) nav('ok'); }
  }
  function setDevice(d) { if (d === device) return; device = d; for (const [el, f] of devEls) el.innerHTML = f(d); if (promptText) prompt.innerHTML = fill(promptText); paintCols(); ui.classList.toggle('hidecursor', d === 'pad'); }

  function refreshHints() { if (!options.hints) { prompt.classList.remove('on'); promptText = null; } }

  // ─────────────────────────────────────────────────────── the List
  function writeLine(parent, cls, text, delay, speed = 0.03) { const e = h('div', `wl ${cls}`, parent, esc(text)); const d = Math.max(0.28, String(text).length * speed); e.style.setProperty('--d', d + 's'); e.style.setProperty('--w', delay + 's'); e.classList.add('go'); return [e, delay + d]; }
  function fit(e, max) { const w = e.scrollWidth; if (w > max) { const f = parseFloat(getComputedStyle(e).fontSize); e.style.fontSize = Math.max(f * 0.55, f * max / w) + 'px'; } }
  function tally(n, delay = 0, step = 0.13) {
    n = Math.max(1, Math.round(n || 1)); const shown = Math.min(n, 15); let p = '', x = 6, k = 0;
    for (let i = 0; i < shown; i++) { const w = (delay + i * step).toFixed(2); if (i % 5 === 4) { p += `<path pathLength="1" style="animation-delay:${w}s" d="M${x - 44} 26 L${x + 1} 5"/>`; x += 14; } else { p += `<path pathLength="1" style="animation-delay:${w}s" d="M${x} ${4 + (i * 7) % 3} L${x - 2 + (i * 5) % 4} 28"/>`; x += 10; } k++; }
    if (n > shown) { const m = '+' + (n - shown); p += `<text x="${x}" y="27" style="animation-delay:${(delay + shown * step).toFixed(2)}s">${m}</text>`; x += 12 + m.length * 13; }        // more than fifteen: the rest as a number
    return `<svg class="tally go" viewBox="0 0 ${x + 2} 32" style="width:${(x + 2) / 10}rem">${p}</svg>`;
  }
  const queue = []; let slipT = 0, slipId = null, slipCount = 0;
  function note(n) {
    if (!n || !(n.text || n.title)) return api;
    if (slipId && n.id === slipId && slipT > 0.4) { slipCount = n.count || slipCount + 1; const tl = slip.querySelector('.tl'); if (tl) tl.innerHTML = tally(slipCount, 0, 0.02); slipT = Math.max(slipT, 1.6); snd('list_line'); return api; }
    const q = queue.find((o) => o.id === n.id); if (q) Object.assign(q, n); else if (queue.length < 3) queue.push(n);
    return api;
  }
  /** a habit is broken: the old line comes back and he crosses it out in front of you */
  function showStruck(n) {
    slip.innerHTML = ''; slipId = 'struck'; h('div', 'hd', slip, 'Struck from the List');
    const w = h('div', 'cross', slip), e = h('div', 'tx', w, esc(n.text || n.title)); w.insertAdjacentHTML('beforeend', '<svg class="strike go" viewBox="0 0 400 34" preserveAspectRatio="none"><path pathLength="1" d="M2 20 C90 12 180 26 260 15 S370 14 398 18"/><path pathLength="1" d="M394 26 C300 16 160 30 12 24"/></svg>');
    fit(e, slip.clientWidth * 0.82); slip.classList.add('on'); snd('list_unroll', { vol: 0.5 }); snd('list_line', { delay: 0.55 }); slipT = 3;
  }
  function showSlip(n) {
    if (n.struck) return showStruck(n);
    slip.innerHTML = ''; slipId = n.id; slipCount = n.count || 1;
    const good = n.naughty === false || n.good === true;
    h('div', 'hd', slip, `${good ? 'Nice' : 'Naughty'}${n.title ? ': ' + esc(cap(n.title)) : ''}`);
    let end; const [a, e1] = writeLine(slip, 'tx', n.text || n.title, 0.3); end = e1; const lines = [[a, 0.3, e1]];
    if (n.adapt) { const [b, e2] = writeLine(slip, 'ad', n.adapt, e1 + 0.12); end = e2; lines.push([b, e1 + 0.12, e2]); }
    h('div', 'tl' + (good ? ' good' : ''), slip, tally(slipCount, end + 0.05, 0.07));
    slip.classList.add('on'); snd('list_unroll', { vol: 0.6 }); snd('list_write', { delay: 0.3 });
    slip.insertAdjacentHTML('beforeend', FEATHER); const q = slip.lastElementChild;
    const max = slip.clientWidth * 0.82; for (const [e] of lines) fit(e, max);
    if (good) slip.querySelectorAll('.ad').forEach((e) => { e.style.color = '#6b4a08'; });
    const fr = []; const total = end + 0.25;
    for (const [e, s0, s1] of lines) { const x = e.offsetLeft, y = e.offsetTop + e.offsetHeight * 0.74, w = e.offsetWidth, c = 14; for (let i = 0; i <= c; i++) { const p = i / c; fr.push({ offset: clamp((s0 + (s1 - s0) * p) / total), opacity: 1, transform: `translate(${x + w * p}px,${y + Math.sin(i * 2.3) * 5}px) rotate(${10 + Math.sin(i * 1.9) * 6}deg)` }); } }
    fr.unshift({ offset: 0, opacity: 0, transform: fr[0].transform }); fr.push({ offset: 1, opacity: 0, transform: fr[fr.length - 1].transform + ' translate(4rem,-3rem)' });
    try { q.animate(fr, { duration: total * 1000, fill: 'both' }); } catch { q.remove(); }
    slipT = end + (queue.length ? 1.0 : 2.4);
  }
  const cap = (s) => { s = String(s).toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
  const norm = (list) => (Array.isArray(list) ? list : []).filter((e) => e && (e.text || e.title)).map((e) => ({ ...e, text: e.text || e.line || e.title, good: e.good === true || e.naughty === false }));

  function fillScroll(box, list, { title = 'The List', max = 4, start = 0.8, strike = false, empty = 'Nothing yet. He is patient.', stats = null, sign = true, fast = 0.017 } = {}) {
    box.innerHTML = `<h4>${title}</h4>`; let w = start; const rows = norm(list).slice(0, max), fits = [];
    if (!rows.length) h('div', 'none', box, empty);
    rows.forEach((r, i) => {
      const e = h('div', 'e', box), tx = h('div', 't', e);
      const [a, e1] = writeLine(tx, 'tx', r.text, w, fast); fits.push([a, tx]); let end = e1;
      if (r.adapt && !strike && !r.struck) { const [b, e2] = writeLine(tx, 'ad', r.adapt, e1, fast); fits.push([b, tx]); end = e2; if (r.good) b.style.color = '#6b4a08'; }
      if (r.count > 0) h('div', 'tl' + (r.good ? ' good' : ''), e, tally(r.count, end, 0.03));
      if ((strike && !r.good) || r.struck) { e.insertAdjacentHTML('beforeend', '<svg class="strike go" viewBox="0 0 400 34" preserveAspectRatio="none"><path pathLength="1" d="M2 20 C90 12 180 26 260 15 S370 14 398 18"/></svg>'); e.lastElementChild.style.setProperty('--w', (strike ? start + 1.5 + i * 0.3 : end + 0.2) + 's'); }
      w += (end - w) * 0.55;
    });
    if (stats) h('div', 'stats', box, stats.map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join(''));
    if (sign) h('div', 'sig', box, 'S. Nicholas');
    requestAnimationFrame(() => { for (const [a, tx] of fits) fit(a, tx.clientWidth); box.querySelectorAll('.strike').forEach((k) => { const a = k.parentNode.querySelector('.tx'); if (a) k.style.width = a.offsetWidth + 14 + 'px'; }); });
  }
  const time = (s) => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function paintRecord() {
    if (!save.deaths && !save.wins) { record.style.display = 'none'; return; }
    record.style.display = ''; const d = save.deaths, w = save.wins;
    record.innerHTML = `<div class="hd">The List remembers you</div><div class="wl go tx" style="--d:.9s;--w:3.7s">${w ? `Beat me ${w === 1 ? 'once' : w + ' times'}. ${save.best ? 'Best: ' + time(save.best) + '.' : ''}` : `Died here ${d === 1 ? 'once' : d + ' times'}.`}</div>${save.worst ? `<div class="wl go ad" style="--d:.8s;--w:4.6s">${esc(save.worst)}</div>` : ''}`;
    requestAnimationFrame(() => record.querySelectorAll('.wl').forEach((e) => fit(e, record.clientWidth * 0.82)));
  }

  // ─────────────────────────────────────────────────────── the frame
  let namePh = 0;
  function nameFor(ph) {
    if (ph === namePh) return; const first = !namePh; namePh = ph;
    if (ph < 3) { bN.innerHTML = ph === 2 ? 'Saint Nicholas, the Judge of Winter' : 'Saint Nicholas, Keeper of the List'; return; }
    bN.innerHTML = '<span class="was">Saint Nicholas<svg viewBox="0 0 300 30" preserveAspectRatio="none"><path pathLength="1" d="M2 17 C60 9 120 22 180 13 S270 12 298 16"/></svg></span> <span class="now">Old Nick</span>';
    if (!first) snd('list_write', { vol: 0.9 });
  }
  let hp = -1, hpLag = 1, hpWait = 0, st = -1, fl = -1, bh = -1, bLag = 1, bWait = 0, combo = 0, comboT = 0, posv = -1, emb = -1, hurtV = 0, subT = 0, hitT = 0;
  const setX = (e, v) => { e.style.transform = `scaleX(${v.toFixed(4)})`; };
  function resetHud() { coach.reset(); namePh = 0; hp = st = fl = bh = posv = emb = -1; hpLag = bLag = 1; combo = 0; comboT = 0; hurtV = 0; bD.classList.remove('on'); queue.length = 0; slipT = 0; slipId = null; slip.classList.remove('on'); boss.classList.remove('hit', 'hithard', 'broke'); hurt.style.opacity = 0; }
  let lastT = now();
  function update(dt, s) {
    const rn = now(); dt = Math.min(0.3, Math.max(0, rn - lastT)); lastT = rn;        // voice, ink and CSS run on the wall clock, so do these timers
    pollPad(dt); state = s || state;
    if (subT > 0 && (subT -= dt) <= 0) sub.classList.remove('on');
    if (cur === 'title') { const c = audio && audio.ctx; mute.classList.toggle('on', !!c && c.state !== 'running' && device === 'pad'); }
    if (slipT > 0) { if ((slipT -= dt) <= 0) { slip.classList.remove('on'); slipId = null; slipT = -0.45; } } else if (slipT < 0) slipT = Math.min(0, slipT + dt);
    if (slipT === 0 && queue.length && cur === 'hud') showSlip(queue.shift());
    if (!s) return;
    if (s.practice !== undefined && s.practice !== practice) { practice = !!s.practice; prac.classList.toggle('on', practice); }
    coach.update(dt, practice && cur === 'hud' && options.hints);
    if (cur !== 'hud') return;
    const p = s.player, b = s.boss;
    if (p && p.hpMax) {
      const v = clamp(p.hp / p.hpMax);
      if (hp < 0) { hp = hpLag = v; setX(hpF, v); setX(hpL, v); setX(hpG, v); }
      if (Math.abs(v - hp) > 1e-4) { if (v < hp - 0.004) { hpWait = 0.55; hurtV = Math.min(1, 0.35 + (hp - v) * 2.4); } hp = v; setX(hpF, v); setX(hpG, v); vit.classList.toggle('low', v > 0 && v < 0.3); }
      if (hpWait > 0) hpWait -= dt; else if (hpLag > hp) { hpLag = Math.max(hp, hpLag - dt * (0.35 + (hpLag - hp))); setX(hpL, hpLag); } else if (hpLag < hp) { hpLag = hp; setX(hpL, hp); }
      const sv = clamp((p.st || 0) / (p.stMax || 1)); if (Math.abs(sv - st) > 0.002) { if (sv <= 0.01 && st > 0.01) { stB.classList.add('dry'); } else if (sv > 0.25) stB.classList.remove('dry'); st = sv; setX(stF, sv); }
      if (p.flasks !== undefined && p.flasks !== fl) { if (fl >= 0 && p.flasks < fl) { flask.classList.remove('sip'); void flask.offsetWidth; flask.classList.add('sip'); } fl = p.flasks; flaskN.textContent = fl; flask.classList.toggle('none', fl <= 0); }
      const ev = p.ember === undefined ? -1 : clamp(p.ember / (p.emberMax || (p.ember > 1 ? 100 : 1))); if (Math.abs(ev - emb) > 0.004) { emb = ev; lampArc.setAttribute('stroke-dashoffset', 1 - ev); lamp.classList.toggle('full', ev >= 0.995); lamp.style.display = ''; }
    }
    if (hurtV > 0) { hurtV = Math.max(0, hurtV - dt * 2.2); hurt.style.opacity = hurtV.toFixed(3); }
    if (b && b.hpMax) {
      nameFor(b.phase >= 3 ? 3 : b.phase >= 2 ? 2 : 1);
      const v = clamp(b.hp / b.hpMax);
      if (bh < 0) { bh = bLag = v; setX(bF, v); setX(bL, v); }
      if (Math.abs(v - bh) > 1e-5) {
        if (v < bh) { const dmg = (bh - v) * b.hpMax; combo = comboT > 0 ? combo + dmg : dmg; comboT = 1.7; bWait = 0.75; bD.textContent = Math.round(combo); bD.classList.add('on'); boss.classList.remove('hit', 'hithard'); void boss.offsetWidth; boss.classList.add(bh - v > 0.035 ? 'hithard' : 'hit'); }
        bh = v; setX(bF, v);
      }
      if (comboT > 0 && (comboT -= dt) <= 0) bD.classList.remove('on');
      if (bWait > 0) bWait -= dt; else if (bLag > bh) { bLag = Math.max(bh, bLag - dt * (0.16 + (bLag - bh))); setX(bL, bLag); } else if (bLag < bh) { bLag = bh; setX(bL, bh); }
      const pv = b.staggered ? 1 : clamp((b.posture || 0) / (b.postureMax || 1)); if (Math.abs(pv - posv) > 0.003) { posv = pv; setX(bPi, pv); bP.classList.toggle('on', pv > 0.02); bP.classList.toggle('hot', pv > 0.72); }
    }
    const l = s.lock; if (l) { lock.classList.toggle('on', !!l.on); if (l.on) lock.style.transform = `translate3d(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px,0)`; }
  }

  // ─────────────────────────────────────────────────────── what the game calls
  function show(n) {
    if (n === 'none') n = '';
    const cine = n === 'cine'; if (cine) n = 'intro';
    const prev = cur; cur = cine ? 'cine' : n || 'none'; shownAt = now(); ui.classList.remove('paneled'); panel = null; controls.classList.remove('on'); optPanel.classList.remove('on');
    for (const k in S) S[k].classList.toggle('on', k === n);
    ui.classList.toggle('paused', n === 'pause'); ui.classList.toggle('cine', n === 'intro'); ui.classList.toggle('inhud', n === 'hud'); bars.classList.toggle('on', n === 'intro'); skip.classList.toggle('on', n === 'intro' && !cine);
    active = n === 'title' ? mTitle : n === 'pause' ? mPause : n === 'victory' ? mWin : null;
    if (n !== 'hud' && n !== 'pause') { sub.classList.remove('on'); subT = 0; }
    if (n === 'title') { if (prev !== 'loading' && prev !== 'none') S.title.classList.add('fast'); paintRecord(); select(mTitle, 0, true); resetHud(); boss.classList.remove('on'); sub.classList.remove('on'); }
    if (n === 'hud') { boss.classList.add('on'); refreshHints(); if (prev !== 'pause' && prev !== 'cine') resetHud(); }
    if (n === 'pause') { PM.forEach((it, i) => { mPause.rows[i].style.display = !it.only || it.only() ? '' : 'none'; }); select(mPause, 0, true); fillScroll(pauseScroll, pauseList(), { title: 'What he knows about you', max: 7, start: 0.1, fast: 0.008, empty: 'Nothing yet. Give him a minute.' }); }
    if (n !== 'hud' && n !== 'intro' && n !== 'pause') { prompt.classList.remove('on'); promptText = null; slip.classList.remove('on'); slipId = null; slipT = 0; queue.length = 0; }
    return api;
  }
  let entriesFn = null; const pauseList = () => { try { return entriesFn ? entriesFn() : []; } catch { return []; } };

  const api = {
    el: ui, options, on, show, update, note, strike(n) { if (n && (n.text || n.title)) { const i = queue.findIndex((o) => o.id === n.id); if (i >= 0) queue.splice(i, 1); queue.unshift({ ...n, id: 'struck:' + n.id, struck: true }); } return api; }, screen: () => cur,
    /** where the pause page gets the List from: a function that returns entries */
    setEntries(f) { entriesFn = typeof f === 'function' ? f : () => f; return api; },
    progress(v) { setX(loadBar, clamp(v)); return api; },
    subtitle(text, { who = '', secs } = {}) { if (!options.subtitles || !text) { sub.classList.remove('on'); return api; } sub.innerHTML = `<em>${esc(text)}</em>`; sub.classList.add('on'); subT = secs || clamp(1.2 + String(text).length * 0.055, 1.8, 7); return api; },
    bossIntro(name = 'Saint Nicholas', line = 'Keeper of the List', secs = 4.2) { intro.innerHTML = `<h1>${esc(name)}</h1>${RULE}<p>${esc(line)}</p>`; card(intro, secs); return api; },
    phaseCard(text, secs = 3.2) { phase.innerHTML = `<h1>${esc(text)}</h1>`; card(phase, secs); return api; },
    prompt(html) { if (!options.hints && !/kneels|knees/.test(html || '')) html = null; if (html === promptText) return api; promptText = html || null; if (html) prompt.innerHTML = fill(html); prompt.classList.toggle('on', !!html); return api; },
    broke() { boss.classList.remove('broke'); void boss.offsetWidth; boss.classList.add('broke'); return api; },
    death({ entries = [], time: secs = 0, attempt = 0, bossPct = 1, line = '' } = {}) {
      show('death'); snd('naughty'); save.deaths++; const e = norm(entries); const worst = e.find((x) => !x.good); if (worst) save.worst = worst.text; persist();
      judge.textContent = line || (bossPct < 0.15 ? 'So close. He almost put down his pen.' : 'He wrote your name down before you fell.');
      fillScroll(deathScroll, entries, { title: `Tonight${attempt ? ', attempt ' + attempt : ''}`, max: 4, start: 0.85, stats: [['you lasted', time(secs)], ['of him was left', Math.max(1, Math.round(clamp(bossPct > 1 ? bossPct / 100 : bossPct) * 100)) + '%']], sign: false, empty: 'Hardly long enough to write about.' });
      setTimeout(() => { if (cur === 'death') snd('list_write', { vol: 0.8 }); }, 850); return api;
    },
    victory({ entries = [], time: secs = 0, attempts = 1, hits = 0, line = '' } = {}) {
      show('victory'); snd('nice'); if (!practice) { save.wins++; if (secs && (!save.best || secs < save.best)) save.best = secs; persist(); }
      judgeW.textContent = line || 'He crosses out every line but your name.';
      fillScroll(winScroll, entries, { title: 'The List', max: 4, start: 1.7, strike: true, stats: [['the fight', time(secs)], ['attempts', attempts], ['blows taken', hits]], empty: 'Not one word against you.' }); select(mWin, 0, true);
      setTimeout(() => { if (cur === 'victory') snd('list_write'); }, 1700); return api;
    },
    fade(v, secs = 0.4) { fade.style.transition = `opacity ${secs}s`; fade.style.opacity = v; return api; },
    setDevice, isMenu: () => !!active || cur === 'death',
  };
  let cardT = 0;
  function card(e, secs) { ui.classList.add('carded'); clearTimeout(cardT); cardT = setTimeout(() => ui.classList.remove('carded'), secs * 850); e.style.setProperty('--t', secs + 's'); e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
  refreshHints();
  return api;
}
