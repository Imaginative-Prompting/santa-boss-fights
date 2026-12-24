// @module key=pause order=80
// Pause, settings and controls. By candlelight: a burning candle stands by the entry you are on and moves with you,
// a switch is a candle that is lit or snuffed. Beside the menu lies what he has written about you so far.
//   G.pause.isOpen                      G.pause.addItem({ label, note, when, onSelect })   another entry in the pause menu
//   const back = G.pause.stepAside()    hides the menu, the game stays paused; back() shows it again
//   G.pause.openSettings(onClose)       G.pause.openControls(onClose)                       the same pages, from the title
// Who pauses the game: src/input.js (Esc, Start, lost focus) calls G.setPaused(true); this file answers the 'pause' event.
import { layer, el, css, openMenu, ui } from './ui.js';
import { settings } from '../settings.js';
import { createCandle } from './flame.js';
import { makePaper } from './paper.js';
import { createControls } from './controls.js';
import { glyph } from './glyphs.js';
import { ornament } from './icons.js';
import { ITEMS as LORE } from '../text.js';

const U = (text) => text.replace(/(-?\d*\.?\d+)u\b/g, 'calc(var(--u) * $1)');

css('pause', U(`
/* nothing else is on the screen while one of these pages is */
#ui.ps-open > .ui-layer { opacity: 0 !important; transition: opacity .16s; }
#ui.ps-open > .ui-pause, #ui.ps-open > .ui-fade, #ui.ps-open > .ui-load { opacity: 1 !important; }
.ps { position: absolute; inset: 0; opacity: 0; visibility: hidden; transition: opacity .16s, visibility 0s .16s; }
.ps.on { opacity: 1; visibility: visible; transition: opacity .16s; }
.ps-shade { position: absolute; inset: 0; pointer-events: auto; background: linear-gradient(90deg, #04060cf2 0%, #04060ce0 34%, #04060c8c 62%, #04060c59 100%); }
.ps-dark { position: absolute; inset: 0; background: #04060ca6; opacity: 0; transition: opacity .25s; }
.ps[data-page=menu] .ps-dark { opacity: .55; }
.ps[data-page=controls] .ps-dark { opacity: 1; }
.ps-glow { position: absolute; left: 0; top: 0; width: 1100u; height: 1100u; margin: -550u 0 0 -550u; will-change: transform;
  background: radial-gradient(closest-side, #ff9a3c30, #ff8a2c14 38%, #ff7a1c00 72%); mix-blend-mode: screen; }
.ps-page { position: absolute; inset: 0; opacity: 0; visibility: hidden; transform: translateX(-26u); transition: opacity .16s, transform .3s var(--slow), visibility 0s .16s; }
.ps[data-page=menu] .ps-page.menu, .ps[data-page=settings] .ps-page.settings { opacity: 1; visibility: visible; transform: none; transition: opacity .2s, transform .3s var(--slow); }
/* a closed page is really gone: without this it would lie over the title unseen and take the clicks meant for its menu */
.ps:not(.on) .ps-page.menu, .ps:not(.on) .ps-page.settings { visibility: hidden; transition: visibility 0s .16s; }
.ps:not(.on), .ps:not(.on) * { pointer-events: none !important; }
.ps h2 { position: absolute; left: 236u; margin: 0; font-family: var(--f-display, var(--font-display)); font-weight: 700; font-size: 92u; line-height: 1; color: var(--bone); text-shadow: var(--shadow); }
.ps-page.menu h2 { top: 168u; }
.ps-orn { position: absolute; left: 232u; top: 322u; color: var(--gold); opacity: .85; }
.ps-page.settings h2 { top: 96u; font-size: 76u; }
.ps-under { position: absolute; left: 240u; top: 274u; font-style: italic; font-size: 27u; color: #b9b2a2; white-space: nowrap; }
.ps-left { position: absolute; left: 236u; top: 396u; }
.ps-items { display: flex; flex-direction: column; align-items: flex-start; }
.ps-item { font-family: var(--f-caps, var(--font-text)); font-size: 43u; line-height: 1; letter-spacing: .05em; padding: 10.5u 40u 10.5u 4u; white-space: nowrap; }
.ps-item.ui-focus { transform: translateX(14u); }
.ps-item.sure { color: #ffb08a; }
.ps-note { position: absolute; left: 240u; font-size: 26u; color: #c9c1b0; white-space: nowrap; min-height: 34u; }
.ps-page.menu .ps-note { position: relative; left: 4u; margin-top: 24u; line-height: 1.32; }
.ps-items.many .ps-item { padding-top: 9u; padding-bottom: 9u; font-size: 40u; }
.ps-note b { font-weight: 400; font-family: var(--f-caps, var(--font-text)); font-size: 28u; letter-spacing: .06em; color: var(--gold-lt); margin-right: 16u; }
.ps-note i { color: #9d9788; }
.ps-note p { margin: 5u 0 0; font-size: 24u; }
.ps-page.settings .ps-note { position: relative; left: 4u; margin-top: 24u; }
.ps-candle { position: absolute; left: 0; top: 0; width: 74u; height: 128u; margin: -98u 0 0 -37u; will-change: transform; }
.ps-candle canvas { width: 100%; height: 100%; display: block; }
.ps-keys { position: absolute; left: 240u; bottom: 62u; display: flex; gap: 44u; font-family: var(--f-caps, var(--font-text)); font-size: 25u; letter-spacing: .06em; color: #b5ae9f; }
.ps-keys span { display: inline-flex; align-items: center; gap: 12u; pointer-events: auto; cursor: pointer; }
.ps-keys span:hover { color: var(--gold-hi); }
.ps[data-page=controls] .ps-keys, .ps[data-page=controls] .ps-candle, .ps[data-page=controls] .ps-glow { opacity: 0; pointer-events: none; }

/* what he has written */
.ps-list { position: absolute; right: 148u; top: 118u; width: 610u; height: 830u; transform: rotate(1.3deg); filter: drop-shadow(0 22u 44u #000d); }
.ps-list > canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.ps-list div { position: absolute; left: 74u; right: 62u; top: 74u; bottom: 60u; color: var(--ink); font-family: var(--font-hand); overflow: hidden; }
.ps-list h3 { margin: 0 0 6u; font-weight: 400; font-size: 60u; line-height: 1.1; }
.ps-list hr { border: 0; height: 2u; margin: 0 0 20u; background: linear-gradient(90deg, #1a1410cc, #1a141000); }
.ps-list p { position: relative; margin: 0; font-size: 42u; line-height: 1.24; padding: 5u 0; display: flex; align-items: center; gap: 18u; clip-path: inset(-20% 100% -20% 0); }
.ps.on .ps-list p { animation: ps-write .5s cubic-bezier(.4,.1,.6,.9) forwards; }
@keyframes ps-write { to { clip-path: inset(-20% -5% -20% 0); } }
.ps-list p.good { color: #6d4508; }
.ps-list p.out { color: #1a141099; }
.ps-list p.out::after { content: ''; position: absolute; left: -4u; right: 30%; top: 54%; height: 3u; background: #1a1410cc; transform: rotate(-.8deg); border-radius: 50%; }
.ps-list svg { height: 34u; flex: none; overflow: visible; }
.ps-list small { position: absolute; left: 0; right: 0; bottom: 0; font-family: var(--font-text); font-style: italic; font-size: 24u; line-height: 1.3; color: #3a2a1c; }

/* settings */
.ps-tabs { position: absolute; left: 232u; top: 204u; display: flex; align-items: center; gap: 10u; font-family: var(--f-caps, var(--font-text)); font-size: 31u; letter-spacing: .06em; }
.ps-tabs b { font-weight: 400; padding: 8u 20u 12u; color: #a8a295; pointer-events: auto; cursor: pointer; position: relative; transition: color .15s; }
.ps-tabs b:hover { color: var(--bone); }
.ps-tabs b.on { color: var(--gold-hi); }
.ps-tabs b::after { content: ''; position: absolute; left: 20u; right: 20u; bottom: 2u; height: 2u; background: var(--gold-lt); transform: scaleX(0); transition: transform .25s var(--slow); }
.ps-tabs b.on::after { transform: none; }
.ps-tabs i { font-style: normal; font-size: 26u; opacity: .85; pointer-events: auto; cursor: pointer; }
.ps-sheet { position: absolute; left: 236u; top: 292u; width: 1010u; }
.ps-rows.many .ps-row { height: 64u; }
.ps-row { display: flex; align-items: center; height: 74u; border-bottom: 1px solid #c8b98f1f; font-size: 31u; transition: color .15s, opacity .15s, border-color .15s; }
.ps-row.ui-item { opacity: .86; }
.ps-row.ui-focus { border-color: #e2b65a66; }
.ps-row > span:first-child { flex: 0 0 390u; padding-left: 4u; transition: transform .25s var(--slow); white-space: nowrap; }
.ps-row.ui-focus > span:first-child { transform: translateX(14u); }
.ps-ctl { flex: 1; display: flex; align-items: center; justify-content: flex-start; height: 100%; }
.ps-val { font-family: var(--f-small, var(--font-text)); font-size: 29u; width: 110u; text-align: right; font-variant-numeric: lining-nums tabular-nums; }
.ps-sl { position: relative; flex: 1; height: 100%; cursor: ew-resize; touch-action: none; }
.ps-sl::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: 2u; margin-top: -1u; background: #cfc6b247; }
.ps-sl i { position: absolute; left: 0; top: 50%; height: 4u; margin-top: -2u; width: 100%; background: linear-gradient(90deg, #8a6a34, #ffd9a0); transform-origin: 0 50%; opacity: .75; }
.ps-sl u { position: absolute; top: 50%; width: 17u; height: 17u; margin: -8.5u 0 0 -8.5u; background: #d9c9a2; transform: rotate(45deg); transition: background .15s, box-shadow .2s; }
.ps-row.ui-focus .ps-sl i { opacity: 1; }
.ps-row.ui-focus .ps-sl u { background: #fff0cf; box-shadow: 0 0 18u 3u #ffb45ab0; }
.ps-opts { display: flex; gap: 6u; font-size: 28u; }
.ps-opts em { font-style: normal; padding: 6u 13u; color: #a9a294; cursor: pointer; position: relative; white-space: nowrap; font-family: var(--f-small, var(--font-text)); }
.ps-opts em:hover { color: var(--bone); }
.ps-opts em.on { color: var(--gold-hi); }
.ps-opts em.on::after { content: ''; position: absolute; left: 13u; right: 13u; bottom: 3u; height: 2u; background: var(--gold-lt); }
.ps-tog { display: flex; align-items: center; gap: 14u; height: 100%; }
.ps-tog canvas { width: 50u; height: 78u; margin-top: -20u; }
.ps-tog span { font-family: var(--f-small, var(--font-text)); font-size: 29u; }
.ps-extra { justify-content: flex-start; }
@keyframes ps-shake { 0%,100% { transform: none; } 12% { transform: translate(calc(var(--amt) * 22u), calc(var(--amt) * -13u)); } 28% { transform: translate(calc(var(--amt) * -18u), calc(var(--amt) * 11u)); } 46% { transform: translate(calc(var(--amt) * 11u), calc(var(--amt) * 8u)); } 66% { transform: translate(calc(var(--amt) * -6u), calc(var(--amt) * -4u)); } }
.ps-page.settings.shake { animation: ps-shake .42s linear; }
`));

// In every menu the pointer is his quill, nib first. (In the fight src/input.js hides it: body has cursor none then.)
css('quill-cursor', `body { cursor: url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2738%27 height=%2738%27 viewBox=%270 0 40 40%27%3E%3Cpath d=%27M9 6.5C17 5.5 25 9 30 16.5L26.8 17.2L32 20.5C35 26 36.5 31.5 37 37.5C31 37 26 35.5 21 32.5L21.6 29.4L17 29.8C9.500 25 5.5 17 6.5 9Z%27 fill=%27%23f0e6cc%27 stroke=%27%23140c05%27 stroke-width=%271.6%27 stroke-linejoin=%27round%27/%3E%3Cpath d=%27M14 13.500L22 11M19.500 19L27 17M25 24.500L32.500 23.500M13.500 14L11 22M19 19.500L17 27M24.500 25L23.500 32.500%27 stroke=%27%23b09a6c%27 stroke-width=%271.1%27 fill=%27none%27 stroke-linecap=%27round%27/%3E%3Cpath d=%27M6 6L35.500 36%27 fill=%27none%27 stroke=%27%238a6228%27 stroke-width=%271.7%27 stroke-linecap=%27round%27/%3E%3Cpath d=%27M2 2L11.500 7L7 11.500Z%27 fill=%27%23e2b65a%27 stroke=%27%23140c05%27 stroke-width=%271.3%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E") 2 2, auto; }
#ui .ui-item, #ui [class$="-keys"] span, #ui .ps-tabs b, #ui .ps-tabs i, #ui .ps-opts em, #ui .ctl-back, #ui .lab.free { cursor: inherit; }`);

const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const tally = (n) => {
  // one stroke per time, every fifth across the four before it
  let d = '', x = 4;
  for (let i = 1; i <= Math.min(n, 15); i++) {
    if (i % 5 === 0) { d += `M${x - 34} 27L${x + 1} 7`; x += 12; } else { d += `M${x} 4q2 13 ${i % 2 ? -1 : 1} 27`; x += 8.5; }
  }
  return `<svg viewBox="0 0 ${x + 6} 34"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"/></svg>`;
};

export default function create(G) {
  const root = layer('pause');
  const box = el('div', 'ps', root);
  el('div', 'ps-shade', box);
  el('div', 'ps-dark', box);
  const glow = el('div', 'ps-glow', box);
  const pMenu = el('section', 'ps-page menu', box);
  const pSet = el('section', 'ps-page settings', box);
  const holder = el('div', 'ps-candle', box);
  const candle = createCandle({ wax: 24, seed: 3 });
  holder.appendChild(candle.el);
  const keys = el('div', 'ps-keys', box);
  const controls = createControls(G, box);

  let page = null;          // null | 'menu' | 'settings' | 'controls'
  let fromTitle = null;     // the title's callback when a page was opened from there
  let menu = null, menuAt = 0, tab = 0, sure = null, closedAt = -1e9;
  let settingsBefore = false; // the controls were opened from the settings page: go back there
  let spot = null;          // element the candle stands beside
  let cx = 200, cy = 500, cvx = 0, cvy = 0, placed = false;
  const extra = [];         // entries other modules added
  let rows = [];            // drawn settings rows
  const emit = (name) => G.bus.emit(name, {});

  // ------------------------------------------------------------------ pause menu
  el('h2', '', pMenu, 'Paused');
  const under = el('div', 'ps-under', pMenu);
  el('div', 'ps-orn', pMenu).innerHTML = ornament('divider', { width: 470, motif: 'flake' });
  const left = el('div', 'ps-left', pMenu);
  const itemsBox = el('div', 'ps-items', left);
  const note = el('div', 'ps-note', left);
  const list = el('div', 'ps-list', pMenu);
  const written = el('div');

  // While the candle stands at Resume, the text of something you carry (or something of his) lies under the menu: another one each time.
  let loreAt = -1;
  function nextLore() {
    if (!LORE?.length) return;
    const want = G.boss?.phase === 2 ? LORE.findIndex((x) => /coal/i.test(x.name)) : -1;
    loreAt = want >= 0 && !nextLore.coal ? (nextLore.coal = true, want) : (loreAt + 1) % LORE.length;
  }
  function lore() {
    const x = LORE?.[loreAt];
    note.textContent = '';
    if (!x) return;
    el('b', '', note, x.name);
    el('i', '', note, x.kind);
    for (const t of x.text) el('p', '', note, t);
  }

  const notes = ['He has put down the quill. He is waiting.', 'The snow has stopped in the air.', 'He will write this down.'];
  let noteAt = 0;

  const ITEMS = [
    { label: 'Resume', lore: true, onSelect: () => resume() },
    { label: 'Controls', note: 'Keyboard and mouse, or a controller.', onSelect: () => show('controls') },
    { label: 'Settings', note: 'Picture, sound, controls, comfort.', onSelect: () => show('settings') },
    { extra: true },
    { label: 'Restart the fight', note: 'The fight begins again from the first blow.', ask: 'Restart? Press again', onSelect: () => { leave(); G.restart(); } },
    { label: 'Quit to the title', note: 'This attempt ends here.', ask: 'Quit? Press again', onSelect: () => { leave(); G.toTitle(); } },
  ];

  function menuItems() {
    itemsBox.textContent = '';
    const out = [];
    for (const it of ITEMS) for (const x of it.extra ? extra.filter((e) => !e.when || e.when()) : [it]) {
      const label = typeof x.label === 'function' ? x.label() : x.label;
      const node = el('div', 'ps-item', itemsBox, label);
      out.push({ el: node, item: x, label, onSelect: () => {
        if (x.ask && sure !== node) { calm(); sure = node; node.textContent = x.ask; node.classList.add('sure'); candle.flare(0.8); return; }
        calm();
        x.onSelect();
      } });
    }
    itemsBox.classList.toggle('many', out.length > 6);
    return out;
  }
  function calm() {
    if (!sure) return;
    sure.textContent = sure.dataset.label || '';
    sure.classList.remove('sure');
    sure = null;
  }

  function writeList() {
    written.textContent = '';
    if (!written.parentNode) { list.appendChild(makePaper(380, 517, { seed: 4, torn: 8, light: [-0.05, 0.5, 1.15] })); list.appendChild(written); }
    const n = G.attempt || 1;
    el('h3', '', written, G.practice ? 'A dream' : n < NTH.length ? `The ${NTH[n]} night` : `Night ${n}`);
    el('hr', '', written);
    let all = [];
    try { all = G.list?.entries?.() || []; } catch { /* the list is not up: an empty page */ }
    all = all.filter((e) => e && e.text).slice(-9);
    all.forEach((e, i) => {
      const p = el('p', e.struck ? 'out' : e.good ? 'good' : '', written, e.text);
      if (e.count > 1 && !e.struck) p.insertAdjacentHTML('beforeend', tally(e.count));
      p.style.animationDelay = 0.12 + i * 0.13 + 's';
    });
    if (!all.length) el('p', '', written, 'Nothing yet.').style.animationDelay = '.15s';
    const habits = G.list?.HABITS; // only a habit has an answer, and only a habit can be struck out: a cut beard stays cut
    const foot = !all.length ? 'He is still watching how you fight.'
      : all.some((e) => !e.good && !e.struck && (!habits || habits[e.key]?.tags?.length)) ? 'What stands here, he answers. Stop doing it and he strikes it out.' : 'He has nothing to answer tonight.';
    el('small', '', written, foot);
  }

  // ------------------------------------------------------------------ settings
  el('h2', '', pSet, 'Settings');
  const tabs = el('div', 'ps-tabs', pSet);
  const sheet = el('div', 'ps-sheet', pSet);
  const rowsBox = el('div', 'ps-rows', sheet);
  const help = el('div', 'ps-note', sheet);
  const lead = el('i', '', tabs);
  lead.appendChild(glyph('tabL'));
  lead.addEventListener('click', () => turn(-1));
  const tabEls = settings.groups.map((g, i) => {
    const b = el('b', '', tabs, g.label);
    b.addEventListener('click', () => { if (tab !== i) turn(i - tab); });
    return b;
  });
  const trail = el('i', '', tabs);
  trail.appendChild(glyph('tabR'));
  trail.addEventListener('click', () => turn(1));

  function turn(by) {
    const n = settings.groups.length;
    tab = (tab + by + n) % n;
    emit('ui:tab');
    drawTab(0);
  }

  function makeRow(d) {
    const row = el('div', 'ps-row', rowsBox);
    el('span', '', row, d.label);
    const ctl = el('div', 'ps-ctl', row);
    const r = { el: row, d, draw() {} };
    const stop = (e) => e.stopPropagation();
    if (d.type === 'slider') {
      const bar = el('div', 'ps-sl', ctl), fill = el('i', '', bar), knob = el('u', '', bar), val = el('div', 'ps-val', ctl);
      r.draw = () => { const f = settings.fraction(d.key); fill.style.transform = `scaleX(${f})`; knob.style.left = f * 100 + '%'; val.textContent = settings.text(d.key); };
      let drag = false;
      const slide = (e) => { const b = bar.getBoundingClientRect(); settings.set(d.key, d.min + Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * (d.max - d.min)); };
      bar.addEventListener('pointerdown', (e) => { drag = true; try { bar.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } slide(e); });
      bar.addEventListener('pointermove', (e) => { if (drag) slide(e); });
      bar.addEventListener('pointerup', () => { drag = false; });
      bar.addEventListener('pointercancel', () => { drag = false; });
      bar.addEventListener('click', stop);
      r.onLeft = () => settings.step(d.key, -1);
      r.onRight = () => settings.step(d.key, 1);
    } else if (d.type === 'choice') {
      const opts = el('div', 'ps-opts', ctl);
      const ems = d.options.map((o) => {
        const m = el('em', '', opts, o.label);
        m.addEventListener('click', (e) => { stop(e); settings.set(d.key, o.value); });
        return m;
      });
      r.draw = () => { const v = settings.get(d.key); ems.forEach((m, i) => m.classList.toggle('on', d.options[i].value === v)); };
      r.onLeft = () => settings.step(d.key, -1);
      r.onRight = r.onSelect = () => settings.step(d.key, 1);
    } else {
      const t = el('div', 'ps-tog', ctl);
      r.candle = createCandle({ wax: 30, lit: settings.get(d.key) });
      t.appendChild(r.candle.el);
      const word = el('span', '', t);
      r.candle.set(settings.get(d.key));
      r.draw = () => { r.candle.lit = settings.get(d.key); word.textContent = settings.text(d.key); };
      r.onLeft = r.onRight = r.onSelect = () => settings.step(d.key, 1);
    }
    r.draw();
    return r;
  }

  function drawTab(at) {
    const g = settings.groups[tab];
    tabEls.forEach((b, i) => b.classList.toggle('on', i === tab));
    rowsBox.textContent = '';
    rows = settings.schema.filter((d) => d.group === g.id).map(makeRow);
    const plain = (label, noteText, onSelect) => {
      const row = el('div', 'ps-row ps-extra', rowsBox);
      el('span', '', row, label);
      rows.push({ el: row, d: { help: noteText }, draw() {}, onSelect });
    };
    if (g.id === 'controls') plain('Show the controls', 'Every key and button, for both devices.', () => show('controls'));
    plain('Back to the defaults', 'Only for this page.', () => { settings.reset(g.id); candle.flare(1); });
    rowsBox.classList.toggle('many', rows.length > 7); // the longest page still ends above the hints
    if (menu) menu.setItems ? menu.setItems(rows, false) : menu.refresh(rows);
    menu?.focus(at, true);
  }

  // A setting answers at once with what it does.
  settings.on('*', (key, v) => {
    for (const r of rows) if (r.d.key === key) r.draw();
    if (page !== 'settings') return;
    const d = settings.def(key);
    emit(d?.type === 'toggle' ? 'ui:toggle' : 'ui:slider');
    if (d?.type !== 'toggle') candle.lean(0.25 * (Math.random() - 0.5));
    if (key === 'camShake') {
      pSet.classList.remove('shake');
      void pSet.offsetWidth;
      pSet.style.setProperty('--amt', v);
      if (v > 0) pSet.classList.add('shake');
    } else if (key === 'rumble') G.input?.rumble?.('hit');
  });

  // ------------------------------------------------------------------ the row of keys at the bottom
  // They follow the row you are on: a slider is moved with left and right, a switch is pressed.
  let keysFor = '';
  function drawKeys(kind = 'choose') {
    const key = page + kind;
    if (key === keysFor) return;
    keysFor = key;
    keys.textContent = '';
    const add = (names, text, fn) => { const s = el('span', '', keys); for (const n of names) s.appendChild(glyph(n)); s.append(text); s.addEventListener('click', fn); };
    if (kind === 'slider' || kind === 'choice') add(['left', 'right'], 'Change', () => menu?.nav('right'));
    else add(['confirm'], kind === 'toggle' ? 'Switch' : 'Choose', () => menu?.nav('confirm'));
    add(['back'], page === 'menu' ? 'Resume' : 'Back', () => menu?.nav('back'));
  }

  // ------------------------------------------------------------------ pages
  function stand(node) { spot = node; }

  function show(next) {
    const prev = page;
    if (prev === 'menu') menuAt = menu?.index ?? 0;
    if (prev === 'settings' && next === 'controls') settingsBefore = true;
    calm();
    menu?.close(); menu = null;
    page = next;
    box.dataset.page = next;
    box.classList.add('on');
    root.parentNode.classList.add('ps-open');
    if (next === 'menu') drawKeys();

    if (next === 'menu') {
      under.textContent = notes[noteAt];
      const items = menuItems();
      items.forEach((i) => { i.el.dataset.label = i.label; });
      menu = openMenu({
        items, start: Math.min(menuAt, items.length - 1),
        onFocus: (i, it) => { if (sure && sure !== it.el) calm(); if (it.item.lore) lore(); else note.textContent = it.item.note || ''; stand(it.el); },
        onBack: () => (sure ? calm() : resume()),
      });
    } else if (next === 'settings') {
      drawTab(0);
      menu = openMenu({ items: rows, start: 0, onFocus: (i, r) => { help.textContent = r.d.help || ''; stand(r.el); drawKeys(r.d.type); }, onTab: turn, onBack: back });
    } else {
      controls.open(() => { if (page === 'controls') back(); });
    }
  }

  function back() {
    if (page === 'controls' && settingsBefore) { settingsBefore = false; show('settings'); return; }
    if (fromTitle) { const fn = fromTitle; fromTitle = null; hide(); fn(); return; }
    show('menu');
  }

  function hide() {
    calm();
    menu?.close(); menu = null;
    if (page === 'controls') { page = null; controls.close(); }
    page = null;
    settingsBefore = false;
    placed = false;
    closedAt = performance.now();
    box.classList.remove('on');
    root.parentNode.classList.remove('ps-open');
  }
  function leave() { hide(); if (G.paused) G.setPaused(false); }
  function resume() {
    if (performance.now() - closedAt < 200) return;
    emit('ui:resume');
    leave();
    if (G.state === 'fight') G.slowmo?.(0.35, 0.45); // nobody dies to unpausing
  }

  G.bus.on('pause', ({ paused }) => {
    if (paused && !page) { noteAt = (noteAt + 1) % notes.length; menuAt = 0; writeList(); nextLore(); show('menu'); emit('ui:pause'); }
    else if (!paused && page && !fromTitle) hide();
  });
  // A cable came out or a battery is empty: say so, the hints below have just changed to the keyboard.
  G.input?.on?.('pause', (why) => { if (why === 'unplugged' && page === 'menu') under.textContent = 'Your controller has gone quiet. Press a button on it, or Enter.'; });
  G.input?.on?.('nav', (d) => { if (d === 'start' && page && page !== 'controls' && !fromTitle && performance.now() - closedAt > 200) resume(); });

  return {
    get isOpen() { return page !== null; },
    get page() { return page; },
    addItem(item) { extra.push(item); return () => { const i = extra.indexOf(item); if (i >= 0) extra.splice(i, 1); }; },
    /** Hides the menu while the game stays paused (photo mode). Call what it returns to bring the menu back. */
    stepAside() {
      const at = page === 'menu' ? menu?.index ?? 0 : 0;
      let gone = !!page && !fromTitle;
      if (gone) hide();
      return () => { if (gone && G.paused && !page) { menuAt = at; show('menu'); } gone = false; };
    },
    openSettings(onClose) { if (page) return; fromTitle = onClose || (() => {}); show('settings'); },
    openControls(onClose) { if (page) return; fromTitle = onClose || (() => {}); show('controls'); },
    // Called once the first page is up and waits for its reader. A page that is opened earlier makes its own paper.
    async init() {
      const breathe = () => new Promise((done) => setTimeout(done, 0));
      controls.init();
      await breathe();
      if (!written.parentNode) writeList();
      await breathe();
      if (!controls.ready) controls.build();
    },
    state(now) {
      if (page && !G.paused && !(now === 'title' && fromTitle)) hide();
    },
    update() {
      if (!page) return;
      const dt = Math.min(0.05, G.rdt || 1 / 60);
      if (page === 'controls') { controls.update(dt); return; }
      if (spot) {
        // the candle slides to its place like something held in a hand; the flame lags behind
        const b = spot.getBoundingClientRect();
        const u = ui.u || 1;
        const tx = b.left - 40 * u, ty = b.top + b.height * 0.5 + 12 * u;
        if (!placed) { cx = tx; cy = ty; cvx = cvy = 0; placed = true; candle.set(false); candle.lit = true; }
        const k = 420, c = 36;
        for (let i = 0; i < 2; i++) {
          const h = dt / 2;
          cvx += ((tx - cx) * k - cvx * c) * h; cx += cvx * h;
          cvy += ((ty - cy) * k - cvy * c) * h; cy += cvy * h;
        }
        if (Math.abs(cvy) > 60 * u) candle.lean(Math.sign(cvy) * Math.min(1, Math.abs(cvy) / (900 * u)) * dt * 9);
        holder.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`;
        glow.style.transform = `translate(${cx.toFixed(1)}px,${(cy - 40 * u).toFixed(1)}px)`;
        glow.style.opacity = (0.86 + 0.14 * Math.sin((G.rtime || 0) * 9) * Math.sin((G.rtime || 0) * 5.3)).toFixed(3);
      }
      candle.update(dt);
      for (const r of rows) if (page === 'settings' && r.candle) r.candle.update(dt);
    },
  };
}
