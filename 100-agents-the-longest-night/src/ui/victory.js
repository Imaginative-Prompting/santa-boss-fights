// @module key=victory order=60
// NICE. The last page of the list, over the live sunrise.
//   1. The last name on the list is his own. The quill writes it; then the word, first in red clay, then in gold leaf.
//      The light on the gold is a candle that follows your hand (mouse, or right stick).
//   2. Your own list is read once more. What you did badly is struck out in gold, what you did well gets a tick.
//   3. The parcel he held out to you. You open it. What is inside depends on how you fought (gifts.js).
// Starts on the bus event 'won:show' (src/cine/kill.js), or by itself if that never comes. Any button hurries it along.
//
import { layer, el, css, openMenu, ui } from './ui.js';
import './glyphs.js';   // <k-glyph>
import { createVictoryGL, wordMapSteps } from './victory_gl.js';
import { chooseGift, keepGift, ownedGifts, SHELF, GIFTS } from './gifts.js';

const u = (n) => `calc(var(--u) * ${n})`;

css('victory', `
.ui-victory { opacity: 0; visibility: hidden; transition: opacity .7s ease, visibility 0s .7s; }
.ui-victory.on { opacity: 1; visibility: visible; transition: opacity .9s ease; }
.victory-shade { position: absolute; inset: 0; opacity: 0; transition: opacity 1.6s ease; pointer-events: none; }
.victory-shade.on { opacity: 1; }
.victory-band { transition-duration: 1s; background: linear-gradient(180deg, rgba(10,14,34,0) 2%, rgba(10,14,34,.24) 16%, rgba(10,14,34,.32) 27%, rgba(10,14,34,.24) 38%, rgba(10,14,34,0) 56%); }
.victory-name { background: radial-gradient(ellipse 46% 27% at 50% 29%, rgba(10,14,34,.18), rgba(10,14,34,.14) 45%, rgba(10,14,34,0) 100%); transition-duration: .9s; }
.victory-band, .victory-name { -webkit-mask-image: radial-gradient(circle at 51.3% 36%, rgba(0,0,0,.15) 0 2.5%, #000 17%); mask-image: radial-gradient(circle at 51.3% 36%, rgba(0,0,0,.15) 0 2.5%, #000 17%); }   /* the sun burns through */
.victory-page { background:
  radial-gradient(ellipse 62% 40% at 50% 26%, rgba(10,14,34,.22), rgba(10,14,34,0) 75%),
  linear-gradient(180deg, rgba(10,14,34,0) 43%, rgba(9,12,29,.60) 56%, rgba(8,11,25,.80) 72%, rgba(7,9,20,.90) 100%); transition-duration: 2.2s; }
.ui-victory canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.victory-stage { position: absolute; left: 50%; top: 50%; width: ${u(1920)}; height: ${u(1080)}; transform: translate(-50%, -50%); pointer-events: none; }
.victory-stage > * { position: absolute; }
.victory-t { opacity: 0; transform: translateY(${u(10)}); transition: opacity .9s ease, transform 1.1s cubic-bezier(.2,.7,.2,1); }
.victory-t.on { opacity: 1; transform: none; }
.victory-label { font: 400 ${u(23)}/1.2 var(--font-label, var(--font-text)); letter-spacing: .07em; color: var(--gold-hi, #ffd9a0); text-shadow: 0 0 ${u(12)} #05070d, 0 0 ${u(3)} #05070d; }
.victory-last { left: 0; width: 100%; top: ${u(236)}; text-align: center; font-size: ${u(36)}; text-shadow: 0 0 .5em rgba(5,7,13,.9), 0 0 .15em #05070d; }
.ui-victory canvas.victory-dark { filter: drop-shadow(0 0 ${u(3)} rgba(5,7,13,.95)) drop-shadow(0 0 ${u(12)} rgba(5,7,13,.75)); }   /* his name stands right before the sun */
.victory-line { left: 0; width: 100%; top: ${u(490)}; text-align: center; font: italic 400 ${u(34)}/1.3 var(--font-text); color: #f3e6c8; text-shadow: 0 0 ${u(16)} #05070d, 0 0 ${u(4)} #05070d; }
.victory-plain { left: 0; width: 100%; top: ${u(110)}; text-align: center; font: 700 ${u(330)}/1 var(--font-display); color: #e9b65a; text-shadow: 0 0 ${u(40)} rgba(226,150,60,.5); }
.victory-gift { left: ${u(1372)}; top: ${u(584)}; width: ${u(400)}; }
.victory-gift h3 { margin: ${u(4)} 0 ${u(10)}; font: 700 ${u(46)}/1.02 var(--font-display); color: var(--gold-hi, #ffe3a0); text-shadow: 0 0 ${u(18)} rgba(226,150,60,.45); }
.victory-gift p { margin: 0; text-wrap: pretty; font: 400 ${u(25)}/1.36 var(--font-text); color: #e9dcc0; }
.victory-shelf { left: ${u(1372)}; top: ${u(818)}; width: ${u(480)}; }
.victory-shelf .row { display: flex; gap: ${u(6)}; margin-left: ${u(-6)}; }
.victory-slot { position: relative; width: ${u(46)}; height: ${u(46)}; }
.victory-slot img { position: absolute; inset: ${u(-6)}; width: ${u(58)}; height: ${u(58)}; }
.victory-slot:not(.have)::after { content: ''; position: absolute; left: 50%; top: 50%; width: ${u(8)}; height: ${u(8)}; margin: ${u(-4)}; border: 1px solid rgba(226,182,90,.55); transform: rotate(45deg); }
.victory-shelf p { margin: ${u(2)} 0 0; font: italic 400 ${u(22)}/1.3 var(--font-text); color: #b9ab8c; white-space: nowrap; }
.victory-stats { left: ${u(100)}; right: ${u(100)}; top: ${u(928)}; display: flex; justify-content: center; }
.victory-stats div { padding: 0 ${u(28)}; text-align: center; border-left: 1px solid rgba(226,182,90,.22); }
.victory-stats div:first-child { border-left: 0; }
.victory-stats span { display: block; font: 400 ${u(22)}/1.2 var(--font-label, var(--font-text)); letter-spacing: .05em; color: #b9ab8c; white-space: nowrap; }
.victory-stats b { display: block; font: 400 ${u(27)}/1.25 var(--font-text); color: #f3e6c8; white-space: nowrap; }
.victory-menu { left: 0; width: 100%; top: ${u(1004)}; display: flex; justify-content: center; gap: ${u(64)}; }
.victory-menu.open { top: ${u(898)}; left: ${u(946)}; width: ${u(420)}; }
.victory-btn k-glyph { margin-right: ${u(12)}; }
.victory-turn { left: ${u(946)}; top: ${u(888)}; width: ${u(420)}; text-align: center; font: italic 400 ${u(22)}/1.4 var(--font-text); color: #b9ab8c; }
.victory-turn k-glyph { margin-right: ${u(8)}; }
.victory-letter { position: absolute; inset: 0; opacity: 0; visibility: hidden; transition: opacity .45s ease, visibility 0s .45s; background: rgba(5,7,13,.62); }
.victory-letter.on { opacity: 1; visibility: visible; transition: opacity .45s ease; }
.victory-letter canvas { inset: auto; left: 50%; top: 47%; width: ${u(980)}; height: ${u(690)}; transform: translate(-50%, -46%) rotate(-1.1deg); filter: drop-shadow(0 ${u(18)} ${u(40)} rgba(0,0,0,.7)); transition: transform .6s cubic-bezier(.2,.8,.2,1); }
.victory-letter.on canvas { transform: translate(-50%, -50%) rotate(-.6deg); }
.victory-letter .victory-menu { position: absolute; opacity: 1; transform: none; bottom: ${u(34)}; top: auto; }
.victory-btn { pointer-events: auto; cursor: pointer; padding: ${u(8)} ${u(26)}; font: 400 ${u(30)}/1.2 var(--font-label, var(--font-text)); letter-spacing: .06em; color: #cbbd9c; text-shadow: 0 0 ${u(10)} #05070d; transition: color .18s, text-shadow .18s, opacity .5s; white-space: nowrap; }
.victory-btn.ui-focus { color: #ffe3a0; text-shadow: 0 0 ${u(18)} rgba(255,180,90,.65), 0 0 ${u(4)} #05070d; }
.victory-hand { pointer-events: auto; cursor: grab; left: ${u(968)}; top: ${u(540)}; width: ${u(376)}; height: ${u(376)}; border-radius: 50%; }
.victory-hand:active { cursor: grabbing; }
`);

// where things stand on the 1920 x 1080 page
const WORD = { x: 960, y: 276, cap: 214 }, PARCEL = { x: 1156, y: 716, size: 420 };
const LIST = { x: 330, y: 604, step: 54, size: 29, max: 5, width: 540 };
const IVORY = '#efe2c4', GILT = '#e8b45c';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const clock = (s) => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };   // rounded like the statistics below it

export default function create(G) {
  const root = layer('victory');
  let gl = null, quill = null, text = null, stampsOf = null, built = null;
  let scribe = null, menu = null, on = false, wait = 0;
  let T = 0, beats = [], stage = '', gift = null, data = null, inkIdle = 0, inkDirty = true, inkK = 0;
  const pointer = { x: 700, y: 250, tx: 700, ty: 250, last: -99, drag: false, px: 0, py: 0 };
  const word = { from: 1e9, done: false }, item = { yaw: 0.5, pitch: 0, vy: 0, vp: 0, poke: 0, pokeTo: 0, appear: 0, alpha: 0, which: 'box', openAt: -1, snapped: false };
  const pads = new Map();
  let ox = 0, oy = 0, scratchAt = 0, inkFade = 1, inkFadeTo = 1, letterMenu = null, touchedAt = -99, sharp = 1.5, slow = 0, job = null, noGL = false, noWord = false, calm = 0, falls = 0, loaded = false;

  // ------------------------------------------------------------------------------------------------ the page
  const shade1 = el('div', 'victory-shade victory-band', root), shadeName = el('div', 'victory-shade victory-name', root), shade2 = el('div', 'victory-shade victory-page', root);
  const glCanvas = el('canvas', '', root), inkCanvas = el('canvas', '', root), ink = inkCanvas.getContext('2d');
  const page = el('div', 'victory-stage', root);
  const last = el('div', 'victory-t victory-label victory-last', page);
  const plain = el('div', 'victory-t victory-plain', page, 'Nice');   // only if there is no WebGL to paint it with
  const line = el('div', 'victory-t victory-line', page);
  const giftBox = el('div', 'victory-t victory-gift', page);
  const giftLabel = el('div', 'victory-label', giftBox), giftName = el('h3', '', giftBox), giftText = el('p', '', giftBox);
  const shelf = el('div', 'victory-t victory-shelf', page), stats = el('div', 'victory-t victory-stats', page);
  const turn = el('div', 'victory-t victory-turn', page), hand = el('div', 'victory-hand', page), buttons = el('div', 'victory-t victory-menu', page);
  const texts = [last, plain, line, giftBox, shelf, stats, turn, buttons];
  turn.innerHTML = '<k-glyph action="look"></k-glyph>';
  const turnText = el('span', '', turn); let lastDevice = null;
  const letter = el('div', 'victory-letter', root);

  // The tune of this night, in the morning's key. When you died it broke off before the last note. Turning the music box finishes it.
  const MOTIF = [74, 81, 83, 79, 81, 78, 76, 73, 74]; let note = 0, wound = 0, tuneTo = 0;
  function pluck(midi, vol = 0.15) {
    const A = G.audio, ctx = A?.ctx; if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, f = 440 * 2 ** ((midi - 69) / 12), out = ctx.createGain();
    out.gain.value = vol; out.connect(A.buses?.ui || ctx.destination);
    for (const [r, g, d] of [[1, 1, 1.9], [2.004, 0.34, 0.9], [3.93, 0.2, 0.38], [6.3, 0.1, 0.12]]) {
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.frequency.value = f * r; e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(e).connect(out); o.start(t); o.stop(t + d + 0.02);
      if (r === 1) o.onended = () => out.disconnect();
    }
  }
  const TOUCH = { orange: ['player.leather', 0.5], top: ['player.skid', 0.35], soldier: ['button', 0.9], cup: ['player.flask.gulp', 0.7], horse: ['amb.creak', 0.8], tumbler: ['bell.jingle', 0.5], candle: ['fireSwing', 0.12], coal: ['debrisTick', 0.9] };
  function touched() {
    if (gift.id === 'musicbox' && T < tuneTo) return;
    item.poke = 1;
    if (gift.id === 'musicbox') { tuneTo = T + 2.8; for (let i = 0; i < MOTIF.length; i++) after(0.05 + i * 0.27 + (i > 7 ? 0.2 : 0), () => pluck(MOTIF[i])); note = 0; return; }
    const t = TOUCH[gift.id]; if (t) play(t[0], { gain: t[1] });
  }

  const play = (name, o) => { try { G.audio?.play?.(name, o); } catch { /* silence is better than a crash here */ } };
  const has = (name) => { try { return !!G.audio?.has?.(name); } catch { return false; } };
  const first = (names, o) => { for (const n of names) if (has(n)) return play(n, o); };

  function size() {
    if (!on) { if (G.state !== 'won') for (const c of [glCanvas, inkCanvas]) if (c.width !== 8) c.width = c.height = 8; return; }   // no memory while nobody looks
    const dpr = Math.min(ui.dpr, G.quality === 'high' ? 1.5 : 1, sharp), w = Math.round(ui.w * dpr), h = Math.round(ui.h * dpr);
    if (glCanvas.width !== w || glCanvas.height !== h) { glCanvas.width = w; glCanvas.height = h; }
    if (inkCanvas.width !== w || inkCanvas.height !== h) { inkCanvas.width = w; inkCanvas.height = h; inkDirty = true; }
    inkK = ui.u * dpr;
    ox = (ui.w / ui.u - 1920) / 2; oy = (ui.h / ui.u - 1080) / 2;
  }

  // ------------------------------------------------------------------------------------------------ before it is needed
  async function load() {
    const get = (p) => import(p).catch((err) => { G.report?.('ui/victory', err); return null; });
    const [q, t, c] = await Promise.all([get('./quill.js'), get('../text.js'), get('./calligraphy.js')]);
    quill = q; text = t; stampsOf = c?.wordStamps || null; loaded = true;
  }

  /** The word's relief map: how far each point is from the edge, and when the pen gets there. */
  function* wordJob() {
    const MAP = 136;                        // map pixels per capital height
    let s;
    try { s = stampsOf('Nice', MAP); } catch (err) { G.report?.('ui/victory', err); }
    if (!s) { noWord = true; return; }
    const pad = Math.round(MAP * 0.55), w = Math.ceil(s.width + pad * 2), h = Math.ceil(s.height + pad * 2);
    const stamps = s.stamps.map((p) => ({ ...p, x: p.x + pad, y: p.y + pad, thick: MAP * 0.052 }));
    yield;
    const data = yield* wordMapSteps(stamps, w, h);
    gl.setWord(data, w, h);
    const k = WORD.cap / MAP;
    built = { w, h, k, stamps, wPage: w * k, hPage: h * k };
  }
  /** Costs the loading nothing: one small step per frame while the title is up. all = finish it now. */
  function quietWork(all) {
    try {
      if (!gl && !noGL) { gl = createVictoryGL(glCanvas); noGL = !gl; if (!all) return; }
      if (!gl || built || noWord) return;
      job = job || wordJob();
      do { if (job.next().done) job = null; } while (all && job);
    } catch (err) { job = null; noWord = true; G.report?.('ui/victory', err); }
  }
  /** Where the pen is at time t of the word, on the page. */
  function nibAt(t) {
    const S = built.stamps; let a = 0, b = S.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (S[m].t < t) a = m + 1; else b = m; }
    return [WORD.x + (S[a].x - built.w / 2) * built.k, WORD.y + (S[a].y - built.h / 2) * built.k];
  }

  // ------------------------------------------------------------------------------------------------ what happened tonight
  function collect() {
    const st = { ...(G.stats || {}) }, entries = (() => { try { return G.list?.entries?.() || []; } catch { return []; } })();
    const by = Object.fromEntries(entries.map((e) => [e.key, e]));
    const count = (k) => by[k]?.count || 0, time = clock(st.time || 0), number = text?.number;
    const ctx = { ...st, entries, attempt: G.attempt || 1, practice: !!G.practice };
    let v = null;
    try { v = text?.verdict?.(ctx); } catch (err) { G.report?.('ui/victory', err); }
    v = v || { sub: 'The longest night is over.', line: 'Nice, in the end. It was the end that counted.', last: { name: 'Nicholas' }, rows: [['By the clock', time]], again: 'Another night', home: 'Go home' };
    const say = (e) => { try { return text?.entry?.(e.key, { n: e.count || 1 }) || e.text; } catch { return e.text; } };
    const bad = entries.filter((e) => !e.good).sort((a, b) => b.count - a.count).slice(0, 3);
    const good = entries.filter((e) => e.good).sort((a, b) => b.count - a.count).slice(0, LIST.max - bad.length);
    const lines = [...bad, ...good].map((e) => ({ text: String(say(e)).replace(/[’]/g, "'"), good: e.good, note: e.good ? '' : e.struck ? (text?.amend?.(e.key) || 'no longer.') : 'forgiven.' }));
    if (lines.length < 2) lines.push({ text: 'Came alone, in the dark.', good: true, note: '' });
    return { stats: st, verdict: v, lines, gift: chooseGift({ stats: st, attempt: falls + 1, practice: ctx.practice, count, time, ...(number ? { number } : {}) }), practice: ctx.practice };
  }

  // ------------------------------------------------------------------------------------------------ how it goes
  function show() {
    if (on) return;
    on = true; T = 0; stage = 'word'; scratchAt = touchedAt = -99; tuneTo = 0;
    size();
    quietWork(true);
    data = collect(); gift = data.gift;
    gl?.setGift('box'); gl?.setGift(gift.id);
    Object.assign(word, { from: 1e9, done: false });
    Object.assign(item, { yaw: 0.55, pitch: 0, vy: 0, vp: 0, poke: 0, pokeTo: 0, appear: 0, alpha: 0, which: 'box', openAt: -1, snapped: false }); slow = 0;
    Object.assign(pointer, { x: 620, y: 200, last: -99, drag: false });
    texts.forEach((t) => t.classList.remove('on'));
    for (const s of [shade1, shadeName, shade2]) s.classList.remove('on');
    hand.style.display = 'none'; buttons.textContent = '';
    if (quill) {
      scribe = quill.createScribe({ width: 1920, height: 1080, scale: inkK, quill: 230, onScratch: () => { if (T - scratchAt > 0.9) { scratchAt = T; play('quill.write', { gain: 0.5, from: Math.random() * 1.5, fade: 0.05 }); } } });
      Object.assign(scribe.shine, { rgb: [255, 214, 140], life: 1.5, add: true });
    }
    inkDirty = true; inkFade = inkFadeTo = 1;

    last.textContent = data.practice ? 'You dreamed that the last name was his own.' : 'The last name on the list was his own.';
    line.textContent = data.verdict.line;
    root.classList.add('on');

    beats = [
      [0.00, () => { shade1.classList.add('on'); shadeName.classList.add('on'); inkCanvas.classList.add('victory-dark'); }],
      [0.35, () => last.classList.add('on')],
      [1.15, () => scribe?.write(data.verdict.last?.name || 'Nicholas', { x: 960, y: 372, size: 74, align: 'center', color: IVORY, duration: 1.2 })],
      [3.65, () => { last.classList.remove('on'); inkFadeTo = 0; }],   // his name stands for a good second
      [4.15, () => { shadeName.classList.remove('on'); inkCanvas.classList.remove('victory-dark'); }],
      [4.15, () => { word.from = T; if (!gl || !built) plain.classList.add('on'); G.bus.emit('victory:word'); play('quill.stroke', { gain: 0.9 }); play('quill.write', { gain: 0.7, delay: 0.35 }); }],
      [6.30, () => { word.done = true; G.bus.emit('victory:gold'); first(['stamp.nice', 'list.nice'], { gain: 1 }); }],
      [6.55, () => { line.classList.add('on'); shade2.classList.add('on'); }],
      [7.40, () => { stage = 'list'; writeList(); }],
    ];
  }

  function writeList() {
    if (!scribe) return parcel();
    scribe.finish(); scribe.clear(); inkFade = inkFadeTo = 1; inkDirty = true;
    const name = data.verdict.last?.name || 'Nicholas';
    const rows = [...data.lines, { text: name + '.', good: true, note: '' }];
    const fit = (t) => { const w = quill.measure(t, LIST.size); return w > LIST.width ? LIST.size * LIST.width / w : LIST.size; };
    const put = (l, i, speed) => scribe.write(l.text, { x: LIST.x, y: LIST.y + i * LIST.step, size: fit(l.text), color: IVORY, speed });
    const ids = data.lines.map((l, i) => put(l, i, 6.5));
    data.lines.forEach((l, i) => {
      if (l.good) scribe.tick(ids[i], { color: GILT, speed: 2.6, onStart: () => play('quill.tally', { gain: 0.8 }), onDone: () => play('list.nice', { gain: 0.3 }) });
      else {
        scribe.strike(ids[i], { color: GILT, speed: 4.4, onStart: () => play('quill.strike', { gain: 0.8 }) });
        scribe.write(l.note, { x: LIST.x + quill.measure(l.text, fit(l.text)) + 32, y: LIST.y + i * LIST.step, size: 20, color: GILT, speed: 6 });
      }
    });
    // and the last line, slower: his own
    const lastId = put(rows[rows.length - 1], rows.length - 1, 2.6);
    scribe.tick(lastId, { color: GILT, speed: 1.5, delay: 0.25, onStart: () => play('quill.tally', { gain: 0.8 }), onDone: () => { play('list.nice', { gain: 0.6 }); if (stage === 'list') after(0.5, parcel); } });
  }

  function setMenu(items, cls = '', delay = 380) {
    menu?.close(); buttons.textContent = ''; buttons.className = `victory-t victory-menu ${cls}`;
    menu = openMenu({
      columns: items.length, delay, start: 0,
      items: items.map(([label, fn, key]) => { const b = el('div', 'victory-btn', buttons, label); if (key) b.insertAdjacentHTML('afterbegin', `<k-glyph action="${key}"></k-glyph>`); return { el: b, onSelect: fn }; }),
    });
    requestAnimationFrame(() => buttons.classList.add('on'));
  }

  function parcel() {
    if (stage !== 'list') return;                    // already on the table, or already open
    stage = 'parcel'; item.alpha = 0.001; hand.style.display = '';
    giftLabel.textContent = 'He had this with him, all night.'; giftName.textContent = ''; giftText.textContent = '';
    giftBox.classList.add('on');
    setMenu([['Open it', open, 'confirm']], 'open');
  }

  function open() {
    if (stage !== 'parcel') return;
    stage = 'opening'; item.openAt = T; item.pokeTo = 1; menu?.close(); menu = null; buttons.classList.remove('on'); giftBox.classList.remove('on');
    keepGift(gift.id); G.bus.emit('victory:open', { gift: gift.id }); play('paper.open', { gain: 1 }); play('seal.break', { gain: 0.6, delay: 0.1 }); play('bell.jingle', { gain: 0.5, delay: 0.45 });
    try { G.input?.rumble?.('light'); } catch { /* no pad */ }
  }

  function reveal() {
    stage = 'done'; item.which = gift.id; item.shownAt = T; item.poke = item.pokeTo = 0; item.appear = 0.12; item.yaw = -1.1; item.vy = 0.9; note = 0; wound = 0;
    G.bus.emit('victory:gift', { gift: gift.id }); play('list.nice', { gain: 0.9 });
    giftLabel.textContent = data.practice ? 'He left you' : 'For you'; giftName.textContent = gift.name; giftText.textContent = gift.text;
    giftBox.classList.add('on');
    drawShelf(); stats.textContent = '';
    for (const [label, value] of data.verdict.rows || []) { const d = el('div', '', stats); el('span', '', d, label); el('b', '', d, value === 'No' ? 'None' : value); }
    after(0.5, () => { shelf.classList.add('on'); stats.classList.add('on'); turn.classList.add('on'); });
    after(0.7, mainMenu);
  }

  function mainMenu() {
    if (stage !== 'done') return;
    const { again = 'Another night', home = 'Go home' } = data.verdict;
    setMenu(data.practice
      ? [['Now awake', () => leave(() => G.start?.({ practice: false }))], ['Dream it again', () => leave(() => G.restart?.())], [home, () => leave(() => G.toTitle?.())]]
      : [[again, () => leave(() => { G.attempt = 0; G.restart?.(); })], ...(quill && data.verdict.letter ? [['A letter came', readLetter]] : []), [home, () => leave(() => G.toTitle?.())]], '', 1100);   // whoever is still hammering the button gets to see the gift first
  }

  // Wren writes again, the morning after. A child's hand: bigger, and it wanders.
  function readLetter() {
    const L = data.verdict.letter, k = Math.min(2, inkK), W = 980, H = 690;
    letter.textContent = '';
    const c = el('canvas', '', letter); c.width = Math.round(W * k); c.height = Math.round(H * k);
    const g = c.getContext('2d'); g.drawImage(quill.paintParchment(W, H, { seed: 11, edge: 9, burn: 0.42 }), 0, 0, c.width, c.height);
    const child = quill.createScribe({ width: W, height: H, scale: k, quill: 200, wobble: 2.3 });
    let y = 128; const size = 30, put = (t, x, s = size) => { child.write(String(t).replace(/[\u2019]/g, "'"), { x, y, size: s, color: '#241208', weight: 1.15 }); };
    put(L.open, 96, 33); y += 70;
    for (const para of L.body) for (const row of quill.wrap(para, size, W - 210)) { put(row, 104); y += 53; }
    y += 22; put(L.close, 560, 28);
    child.finish(); g.setTransform(k, 0, 0, k, 0, 0); child.draw(g, { quill: false });
    play('paper.open', { gain: 0.9 }); letter.classList.add('on'); buttons.classList.remove('on');
    const row = el('div', 'victory-menu', letter), b = el('div', 'victory-btn', row, 'Fold it up'); b.insertAdjacentHTML('afterbegin', '<k-glyph action="back"></k-glyph>');
    const shut = () => { if (!letterMenu) return; letterMenu.close(); letterMenu = null; play('paper.close', { gain: 0.8 }); letter.classList.remove('on'); buttons.classList.add('on'); setTimeout(() => { if (!letterMenu) letter.textContent = ''; }, 600); };
    letterMenu = openMenu({ delay: 300, items: [{ el: b, onSelect: shut }], onBack: shut });
  }

  function drawShelf() {
    shelf.textContent = '';
    const have = ownedGifts(), row = el('div', 'row', shelf); let n = 0; const open_ = [];
    for (const id of SHELF) {
      const slot = el('div', 'victory-slot', row);
      if (have[id]?.n) { n++; slot.classList.add('have'); if (have[id].pic) el('img', '', slot).src = have[id].pic; } else open_.push(id);
    }
    const next = open_.length ? GIFTS[open_[(G.attempt + n) % open_.length]].hint : '';
    el('p', '', shelf, n === SHELF.length ? 'Every gift I had. The sack is empty.' : `I still have something ${next}.`);
  }

  const after = (sec, fn) => { beats.push([T + sec, fn]); };
  function leave(fn) { if (stage === 'leaving') return; stage = 'leaving'; menu?.close(); menu = null; fn(); setTimeout(() => { if (stage === 'leaving') hide(); }, 700); }

  function hide() {
    if (!on) return;
    on = false; stage = ''; beats = []; letterMenu?.close(); letterMenu = null; letter.classList.remove('on'); menu?.close(); menu = null; setTimeout(() => { if (!on) letter.textContent = ''; }, 600);
    root.classList.remove('on'); texts.forEach((t) => t.classList.remove('on')); hand.style.display = 'none'; inkCanvas.classList.remove('victory-dark');
    scribe = null; setTimeout(size, 900);
  }

  /** He is dead, his last words take a while: enough time to make the gift. */
  function prepare() {
    try {
      if (loaded) quietWork(false);
      data = collect(); gl?.setGift('box'); gl?.setGift(data.gift.id);
    } catch (err) { G.report?.('ui/victory', err); }
  }

  /** Someone is in a hurry: everything up to the parcel stands at once. */
  function hurry() {
    if (!on || T < 0.9) return;
    if (stage !== 'word' && stage !== 'list') return;
    const rest = beats; beats = [];
    for (const [, fn] of rest) fn();
    word.from = Math.min(word.from, T - 3); word.done = true; inkFade = inkFadeTo = 1;
    scribe?.finish(); inkDirty = true;
    if (stage === 'list') parcel();
  }

  // ------------------------------------------------------------------------------------------------ hands
  addEventListener('pointermove', (e) => {
    if (!on) return;
    pointer.tx = e.clientX / ui.u - ox; pointer.ty = e.clientY / ui.u - oy; pointer.last = G.rtime || T;
    if (pointer.drag) { item.vy += (e.clientX - pointer.px) / ui.u * 0.055; item.vp += (e.clientY - pointer.py) / ui.u * 0.030; pointer.px = e.clientX; pointer.py = e.clientY; }
  });
  hand.addEventListener('pointerdown', (e) => { try { hand.setPointerCapture(e.pointerId); } catch { /* a drag inside the window still works */ } pointer.drag = true; pointer.moved = 0; pointer.px = e.clientX; pointer.py = e.clientY; pointer.at = T; e.stopPropagation(); if (stage === 'parcel') open(); });
  addEventListener('pointerup', () => { if (pointer.drag && T - pointer.at < 0.22 && stage === 'done' && item.poke < 0.5) touched(); pointer.drag = false; });
  addEventListener('pointercancel', () => { pointer.drag = false; });
  addEventListener('pointerdown', () => hurry());
  addEventListener('keydown', (e) => { if (!e.repeat) hurry(); });

  function readPads(dt) {
    let list = []; try { list = navigator.getGamepads?.() || []; } catch { /* not allowed */ }
    for (const p of list) {
      if (!p) continue;
      const down = p.buttons.some((b) => b.pressed), was = pads.get(p.index); pads.set(p.index, down);
      if (down && was === false) hurry();
      const mine = G.input?.sticks?.index; if (mine !== undefined && mine !== null && p.index !== mine) continue;   // a dead pad in another slot must not turn the gift
      const x = p.axes[2] || 0, y = p.axes[3] || 0, m = Math.hypot(x, y);
      if (m > 0.18) {
        if (stage === 'done' || stage === 'parcel') { item.vy += x * dt * 9; item.vp += y * dt * 5; } else { pointer.tx = 960 + x * 700; pointer.ty = 300 + y * 260; pointer.last = G.rtime || T; }
      }
      if (stage === 'done' && p.buttons[3]?.pressed && item.poke < 0.5) touched();
    }
  }

  // ------------------------------------------------------------------------------------------------ every frame
  const S = { ox: 0, oy: 0, k: 1, time: 0, wordX: 0, wordY: 0, wordH: 0, wordAlpha: 0, write: 0, leaf: 0, glow: 0, lightX: 0, lightY: 0, dust: 0, nibX: 0, nibY: 0, burst: 0,
    gift: 'box', giftX: 0, giftY: 0, giftSize: 0, giftAlpha: 0, giftAppear: 0, giftYaw: 0, giftPitch: 0, giftPoke: 0 };

  function frame(dt) {
    T += dt; size();
    for (let i = 0; i < beats.length; i++) if (beats[i][0] <= T) { const [b] = beats.splice(i, 1); i--; b[1](); if (!on) return; }
    readPads(dt);
    if (G.input?.device !== lastDevice) { lastDevice = G.input?.device; turnText.textContent = lastDevice === 'pad' ? 'turn it' : 'drag to turn it'; }

    // the candle: in your hand, or wandering by itself when you let go
    if ((G.rtime || T) - pointer.last > 3) { pointer.tx = 960 + Math.sin(T * 0.42) * 560; pointer.ty = 230 + Math.sin(T * 0.63 + 1) * 130; }
    const f = 1 - Math.exp(-dt * 7); pointer.x += (pointer.tx - pointer.x) * f; pointer.y += (pointer.ty - pointer.y) * f;

    if (gl) paint(dt); else if (stage === 'opening' && T - item.openAt > 0.6) reveal();
    writeOn(dt);
  }

  function paint(dt) {
    S.k = inkK; S.ox = ox; S.oy = oy; S.time = T; S.lightX = pointer.x; S.lightY = pointer.y;
    const w = T - word.from;
    if (built) {
      S.wordX = WORD.x; S.wordY = WORD.y; S.wordH = built.hPage; S.wordAlpha = w > -0.05 ? 1 : 0;
      S.write = clamp01(w / 1.45) * 1.06; S.leaf = clamp01((w - 0.42) / 1.65) * 1.22;
      const flash = Math.exp(-Math.pow((w - 2.15) / 0.28, 2));
      S.glow = 0.30 * ease(w / 2.2) + flash * 0.85;
      if (w > 0 && w < 2.3) { const [nx, ny] = nibAt(clamp01((w - 0.42) / 1.55)); S.nibX = nx; S.nibY = ny; S.burst = ease((w - 0.35) * 4) * (1 - ease((w - 1.8) * 2)); } else S.burst = -1;
    }
    S.dust = 0.85 * ease((T - 0.5) / 2);

    // the thing in your hand
    if (item.alpha > 0) {
      slow = Math.max(0, slow + (dt > 0.024 ? dt : -dt)); if (slow > 1.2 && sharp > 0.8) { sharp = Math.max(0.8, Math.min(sharp, ui.dpr) - 0.25); slow = 0; }
      item.alpha = Math.min(1, item.alpha + dt * 1.4);
      if (item.which === 'musicbox' && Math.abs(item.vy) > 0.5) { wound += Math.abs(item.vy * dt); if (wound > 0.42) { wound = 0; pluck(MOTIF[note++ % MOTIF.length]); } }
      item.yaw += item.vy * dt; item.pitch += item.vp * dt; item.vy *= Math.exp(-dt * 2.6); item.vp *= Math.exp(-dt * 3.4);
      if (Math.abs(item.vy) > 0.3 || pointer.drag) touchedAt = T;
      if (item.which !== 'box' && T - touchedAt > 2.5) item.yaw += (Math.round(item.yaw / 6.2832) * 6.2832 - item.yaw) * (1 - Math.exp(-dt * 0.9));
      item.pitch += (0 - item.pitch) * (1 - Math.exp(-dt * (pointer.drag ? 0.6 : 2.4))); item.pitch = Math.max(-0.75, Math.min(0.75, item.pitch));
      if (item.which === 'box') { item.poke += (item.pokeTo - item.poke) * (1 - Math.exp(-dt * 5.5)); item.appear = ease(item.alpha) * 0.25 + 0.75; } else { item.poke *= Math.exp(-dt * 0.9); item.appear += (1 - item.appear) * (1 - Math.exp(-dt * 4.2)); }
      if (stage === 'opening' && T - item.openAt > 1.0 && gl.giftReady(gift.id)) reveal();
      else if (stage === 'opening' && T - item.openAt > 5) reveal();
      S.gift = item.which; S.giftX = PARCEL.x; S.giftY = PARCEL.y; S.giftSize = PARCEL.size; S.giftAlpha = item.alpha; S.giftAppear = Math.min(1, item.appear); S.giftYaw = item.yaw + (item.which === 'box' ? 0 : 0.42 * Math.sin((T - item.shownAt) * 0.55)); S.giftPitch = item.pitch; S.giftPoke = item.poke;
    } else S.giftAlpha = 0;
    gl.draw(S);
    if (stage === 'done' && !item.snapped && item.appear > 0.995 && gl.giftReady(gift.id)) { item.snapped = true; try { keepGift(gift.id, gl.snapGift(S)); drawShelf(); } catch { /* no picture on the shelf then */ } }
  }

  function writeOn(dt) {
    if (scribe) {
      const busy = scribe.busy; scribe.update(dt);
      inkIdle = busy ? 0 : inkIdle + dt;
      if (inkFade !== inkFadeTo) { inkFade += Math.sign(inkFadeTo - inkFade) * Math.min(Math.abs(inkFadeTo - inkFade), dt * 2.4); inkDirty = true; }
      if (busy || inkIdle < 2 || inkDirty) {
        inkDirty = false;
        ink.setTransform(1, 0, 0, 1, 0, 0); ink.clearRect(0, 0, inkCanvas.width, inkCanvas.height);
        ink.setTransform(inkK, 0, 0, inkK, ox * inkK, oy * inkK);
        if (inkFade > 0) scribe.draw(ink, { alpha: inkFade });
      }
    }
  }

  G.bus.on('won:show', () => show());
  G.bus.on('kill:knees', prepare);
  G.bus.on('player:death', () => { if (G.state !== 'won' && !G.practice) falls++; });

  return {
    async init() {
      await load(); size();
    },
    update() {
      const dt = Math.min(0.05, G.rdt || 1 / 60);
      if (on) { if (!G.paused) frame(dt); return; }
      if (!built && loaded && (G.state === 'title' || G.state === 'won') && ++calm > 90) quietWork(false);
      if (G.state === 'won') { wait += dt; if (wait > 38) { wait = 0; G.bus.emit('won:show', { skipped: true }); } } else wait = 0;
    },
    reset() { hide(); wait = 0; if (G.attempt <= 1) falls = 0; },
    state(now) { if (now !== 'won') { hide(); wait = 0; } },
    /** For test pages and the curious: shows the screen now. */
    show, hide, hurry, get showing() { return on; }, get stage() { return stage; },
  };
}
