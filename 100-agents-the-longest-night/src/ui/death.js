// @module key=death order=64
// NAUGHTY. The word is written over the world in wet ink, its last stroke becomes the night itself: a line from dusk to
// dawn, burning gold as far as you got, with a scratch for every earlier attempt. Under it his quill writes down what he saw
// you do in this life. Any button: black ink closes over everything and drains away from the next attempt, which is already
// running. Without a button the same happens by itself.
import { layer, el, css, ui, onScale } from './ui.js';
import { createInkScreen } from './calligraphy.js';

// Real seconds since the last hit.
const PEN = 0.86;         // the pen touches the page
const LETTERS = 0.81;     // ... so that the long last stroke cracks at 1.667 s, on the second blow of the music
const SLASH = 0.30;
const LINES = 2.05;       // the small handwriting begins
const PRESS = 0.9;        // from here on any button counts
const AUTO = 6.2;         // nobody pressed anything
const CLOSE = 0.2;        // black ink over everything
const OPEN = 0.55;        // and away again
const STORE = 'tln.nights';

// The page for the small handwriting, in design pixels (1920 x 1080).
const PAGE = { x: 880, y: 440, w: 1000, h: 520 };
const FIRST = { x: 158, y: 312, step: 54, size: 34 };

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function readNights() { try { const a = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'number' && x >= 0 && x <= 1) : []; } catch { return []; } }
function writeNights(a) { try { localStorage.setItem(STORE, JSON.stringify(a.slice(-40))); } catch { /* private window */ } }

export default function create(G) {
  css('death', `
    .death { opacity: 1; }
    .death canvas { position: absolute; display: block; }
    .death-ink { inset: 0; width: 100%; height: 100%; }
    .death-words { position: absolute; inset: 0; }
    .death-words > * { position: absolute; opacity: 0; transition: opacity .6s; }
    .death-words.on > .in { opacity: 1; }
    .death-end { font-family: var(--font-caps); font-size: calc(var(--u) * 22); letter-spacing: .12em; color: #9fb0cf; text-shadow: var(--shadow); transform: translate(-50%, 0); white-space: nowrap; }
    .death-dawn { color: var(--gold); text-shadow: 0 0 calc(var(--u) * 14) #ffb45a66, var(--shadow); }
    .death-close { white-space: nowrap; text-align: center; transform: translateX(-50%); font-size: calc(var(--u) * 26); line-height: 1.2; color: #e9dcc0; text-shadow: 0 0 calc(var(--u) * 12) #000, var(--shadow); }
    .death-how { font-style: italic; }
    .death-close b { font-weight: 400; color: var(--gold-hi); text-shadow: 0 0 calc(var(--u) * 16) #ffb45a99, var(--shadow); }
    .death-marks { left: 0; top: 0; width: 100%; height: 100%; overflow: visible; }
    .death-word { display: none; left: 0; right: 0; top: 21%; text-align: center; font: 700 calc(var(--u) * 250)/1 var(--font-display); color: var(--blood); text-shadow: 0 0 calc(var(--u) * 40) #000, var(--shadow); }
    .death-plain .death-word { display: block; }
    .death-plain .death-ink { visibility: hidden; }
    .death-foot { left: 0; right: 0; bottom: calc(var(--u) * 34); text-align: center; }
    .death-cause { font-family: var(--font-caps); font-size: calc(var(--u) * 24); letter-spacing: .08em; color: var(--gold-lt); }
    .death-hint { font-size: calc(var(--u) * 32); color: #f0e8d6; margin-top: calc(var(--u) * 2); text-shadow: 0 0 calc(var(--u) * 14) #000, var(--shadow); }
    .death-keys { font-family: var(--font-caps); font-size: calc(var(--u) * 23); letter-spacing: .08em; color: #cfc6b2; margin-top: calc(var(--u) * 14); text-shadow: var(--shadow); }
    .death-keys span { margin: 0 calc(var(--u) * 24); white-space: nowrap; }
    .death-keys span:last-child { opacity: .62; }
    .death-keys k-glyph { margin-right: calc(var(--u) * 10); }
    #ui.on-death .subs-line { --u: calc(1rem / 16); }
    #ui.on-death.said .ui-subs { z-index: 41 !important; }
  `);
  const root = layer('death');
  root.classList.add('death'); root.hidden = true;
  const inkCanvas = el('canvas', 'death-ink', root), hand = el('canvas', 'death-hand', root), words = el('div', 'death-words', root);
  const dusk = el('div', 'death-end', words), dawn = el('div', 'death-end death-dawn', words), close = el('div', 'death-close', words);
  const marks = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); marks.setAttribute('class', 'death-marks'); words.appendChild(marks);
  const word = el('div', 'death-word in', words, 'Naughty');
  const cause = el('div', 'death-cause', close), how = el('div', 'death-how', close);
  const foot = el('div', 'death-foot', words), hint = el('div', 'death-hint', foot), keys = el('div', 'death-keys', foot);

  let ink = null, scribe = null, pageCtx = null, text = null, moves = null, habits = null, rect = null;
  let on = false, T = 0, stage = '', stageT = 0, flood = 0, got = 0, best = 0, record = false, shotKind = 'fair', lastMove = '', written = false, slashed = false, sized = '', life = 0, home = false;
  let lines = [], pen = null;

  // 1152 x design pixels wide, a little above the middle: the same scale as everything else, whatever the window's shape.
  const wordRect = () => ink.rect(0.5, 0.5 + (0.128 * 1080 * ui.u) / innerHeight, (1152 * ui.u) / innerWidth);
  function fit() {
    const top = G.quality === 'low' ? 0.8 : G.quality === 'medium' ? 1 : 1.5, k = Math.min(devicePixelRatio || 1, top);
    if (ink) { ink.resize(Math.max(320, Math.round(innerWidth * k)), Math.max(180, Math.round(innerHeight * k))); rect = wordRect(); }
    const s = ui.u * Math.min(2, devicePixelRatio || 1), key = `${innerWidth}x${innerHeight}x${s}`;
    if (key === sized) return; sized = key;
    // On other shapes than 16:9 the page stays beside the middle.
    const left = innerWidth / 2 + (PAGE.x - 960) * ui.u, y0 = innerHeight / 2 + (PAGE.y - 540) * ui.u;
    hand.style.cssText = `left:${left}px;top:${y0}px;width:${PAGE.w * ui.u}px;height:${PAGE.h * ui.u}px`;
    hand.width = Math.ceil(PAGE.w * s); hand.height = Math.ceil(PAGE.h * s);
    pageCtx = hand.getContext('2d'); pageCtx.setTransform(s, 0, 0, s, 0, 0);
    scribe?.resize(PAGE.w, PAGE.h, s);
    if (on) place();
  }

  // ---------- the night line: where things stand on it ----------
  const lineX = (k) => (ink ? ink.xAt(rect, k) * innerWidth : innerWidth / 2 + (k - 0.5) * 1150 * ui.u);
  const lineY = () => (ink ? (1 - ink.yAt(rect, ink.layout.tail.y)) * innerHeight : innerHeight * 0.56);
  function place() {
    const y = lineY(), u = ui.u, x0 = lineX(0), x1 = lineX(1), head = lineX(got);
    dusk.style.left = `${x0 + 4 * u}px`; dusk.style.top = dawn.style.top = `${y + 15 * u}px`; dawn.style.left = `${x1 - 10 * u}px`;
    close.style.left = `${clamp(head, innerWidth / 2 - 330 * u, innerWidth / 2 + 330 * u)}px`; close.style.top = `${y + 22 * u}px`;
    const near = (x) => Math.abs(x - parseFloat(close.style.left)) < 330 * u;
    dusk.style.visibility = near(x0) ? 'hidden' : ''; dawn.style.visibility = near(x1) ? 'hidden' : '';
    // one scratch per earlier night, the best one longer, and a small diamond at midnight (his second half)
    let s = ''; const old = readNights().slice(0, -1).slice(-24), top = old.length ? Math.max(...old) : -1;
    old.forEach((k, i) => { const b = k === top, x = lineX(k) + ((i * 7) % 5 - 2) * 0.5 * u, h = (b ? 21 : 11) * u, a = (b ? 0.95 : 0.34 + (0.3 * i) / old.length).toFixed(2); s += `<path d="M${(x + 1.6 * u).toFixed(1)} ${(y - 8 * u - h).toFixed(1)} L${x.toFixed(1)} ${(y - 9 * u).toFixed(1)}" stroke="${b ? '#ffd9a0' : '#d8cdb4'}" stroke-opacity="${a}" stroke-width="${((b ? 2.4 : 1.7) * u).toFixed(2)}" stroke-linecap="round"/>`; });
    const m = lineX(0.5), d = 5.5 * u, my = y - 16 * u; s += `<path d="M${m} ${my - d * 1.5} L${m + d} ${my} L${m} ${my + d * 1.5} L${m - d} ${my} Z" fill="${got >= 0.5 ? '#ff7a2a' : 'none'}" stroke="${got >= 0.5 ? '#ffb070' : '#a9a08c'}" stroke-width="${1.4 * u}"/>`;
    if (!ink) s += `<path d="M${x0} ${y} L${x1} ${y}" stroke="#8c1a1c" stroke-width="${5 * u}"/><path d="M${x0} ${y} L${head} ${y}" stroke="#ffb45a" stroke-width="${5 * u}"/>`;
    marks.innerHTML = s;
  }

  // ---------- what he saw ----------
  function gather() {
    let all = [];
    try { all = (G.list?.entries?.() || []).filter((e) => e && e.text && (e.count > 0 || e.struck)); } catch { all = []; }
    const bad = all.filter((e) => !e.good && !e.struck).sort((a, b) => (b.level || 0) - (a.level || 0) || b.count - a.count);
    const struck = all.filter((e) => e.struck), good = all.filter((e) => e.good).sort((a, b) => b.count - a.count);
    // Two things to be ashamed of, and if there is any, one that he liked or one that you gave up.
    const out = bad.slice(0, good.length || struck.length ? 2 : 3);
    if (good.length) out.push(good[0]); if (out.length < 3 && struck.length) out.push(struck[0]); if (out.length < 3 && good[1]) out.push(good[1]);
    return { list: out, worst: bad[0]?.key || null };
  }
  const moveName = (id) => { const m = moves?.[id] || G.boss?.moves?.()?.[id]; return (m && m.name && m.name !== id && /^[A-Z]/.test(m.name)) ? m.name : ''; };

  // He writes numbers in words. (In this typeface "1 percent" reads like "I percent".)
  const spelled = (s) => String(s || '').replace(/(^|[.] )(\d+)/g, (m, lead, d) => { const w = text?.number?.(+d) || d; return lead + w[0].toUpperCase() + w.slice(1); });

  // The same advice twice is a reminder, three times is noise: then he tells you something else.
  const told = new Map(); let tip = 0;
  function advice(ep) {
    const pool = [ep.secret, ep.hint, ep.habitHint], tips = text?.TIPS || [];
    for (let i = 0; i < tips.length; i++) pool.push(tips[(tip + i) % tips.length]);
    const h = pool.find((x) => x && (told.get(x) || 0) < 2) || ep.hint || '';
    if (tips.includes(h)) tip = (tips.indexOf(h) + 1) % tips.length;
    told.set(h, (told.get(h) || 0) + 1);
    return h;
  }

  function begin() {
    root.classList.toggle('death-plain', !ink);
    on = true; T = 0; shotKind = 'fair'; stage = 'write'; stageT = 0; flood = 0; home = false; written = slashed = false; life++;
    const b = G.boss, hp = b && b.maxHp ? clamp(b.hp / b.maxHp) : 1;
    got = clamp(1 - hp, 0.004, 0.996);
    const nights = readNights(); best = nights.length ? Math.max(...nights) : 0; record = nights.length > 0 && got > best + 0.012;
    nights.push(+got.toFixed(4)); writeNights(nights);
    const { list, worst } = gather(); lines = list;
    let ep = null;
    try { ep = text?.epitaph?.({ moveId: lastMove, moveName: moveName(lastMove), kind: shotKind, habit: worst, bossHp: hp, attempt: G.attempt, phase: b?.phase || 1 }); } catch (e) { G.report?.('ui/death:text', e); }
    ep = ep || { cause: 'Struck down', hint: 'Watch his hands. Everything he does, he does slowly first.', close: `He had ${Math.max(1, Math.round(hp * 100))} of a hundred left.`, retry: 'Get up', leave: 'Go home' };
    cause.textContent = ep.cause || ''; hint.textContent = advice(ep);
    how.innerHTML = ''; if (record) el('b', '', how, 'Closer than ever. ');
    how.appendChild(document.createTextNode(spelled(ep.close)));
    dusk.textContent = 'dusk'; dawn.textContent = 'dawn';
    keys.innerHTML = `<span><k-glyph action="confirm"></k-glyph>${ep.retry || 'Get up'}</span><span><k-glyph action="pause"></k-glyph>${ep.leave || 'Go home'}</span>`;
    words.style.opacity = ''; words.classList.remove('on'); for (const n of [dusk, dawn, close, marks, foot]) n.classList.remove('in');
    scribe?.clear(); pageCtx?.clearRect(0, 0, PAGE.w, PAGE.h);
    fit(); place();
    root.hidden = false; ui.root.classList.add('on-death', 'said');       // his spoken line keeps to the size of this page and stands on its shade, not under it
  }

  function writeLines() {
    written = true;
    if (!scribe) return;
    if (!lines.length) { const id = scribe.write('Nothing to say for yourself.', { x: FIRST.x, y: FIRST.y, size: FIRST.size, color: '#d9cfb8', speed: 3.4 }); scribe.underline(id, { speed: 3 }); return; }
    lines.forEach((e, i) => {
      const color = e.good ? '#f0b95c' : e.struck ? '#8f8a80' : '#e6dcc6';
      const id = scribe.write(habits?.[e.key]?.text || e.text, { x: FIRST.x, y: FIRST.y + i * FIRST.step, size: FIRST.size, color, speed: 4.2 });
      if (e.struck) scribe.strike(id, { color: '#b3242a', speed: 3.4 });
      else if (e.good) scribe.tick(id, { color: '#f0b95c', speed: 3.2 });
      else if (e.count > 1) scribe.tally(id, Math.min(10, e.count), { color: '#d02c30', speed: 3.6 });
    });
  }

  function leave(toTitle) {
    if (!on || stage !== 'write') return;
    home = !!toTitle; stage = 'close'; stageT = 0; ui.root.classList.remove('said');        // ... until the ink closes over it too
    hush(); play(toTitle ? 'ui.back' : 'ui.ok');
  }
  const play = (name, o) => { try { return G.audio?.play?.(name, o || {}); } catch { return null; } };
  function scratch(gain, rate) { hush(); try { pen = G.audio?.loop ? G.audio.loop('quill.write', { gain, rate }) : play('quill.write', { gain, rate }); } catch { pen = null; } }
  function hush() { try { pen?.stop?.(0.06); } catch { /* already silent */ } pen = null; }
  function over() { hush(); root.style.background = ''; on = false; stage = ''; root.hidden = true; ui.root.classList.remove('on-death', 'said'); ink?.clear(); }

  G.bus.on('player:hurt', (e) => { if (e?.moveId) lastMove = e.moveId; });
  G.bus.on('death:shot', (e) => {
    if (!e?.kind) return; shotKind = e.kind;
    if (on && stage === 'write' && text?.epitaph) { try { cause.textContent = text.epitaph({ moveId: lastMove, moveName: moveName(lastMove), kind: shotKind }).cause || cause.textContent; } catch { /* keep the first one */ } }
  });

  return {
    get active() { return on; },
    retry: () => leave(false),
    async init() {
      G.input?.on?.('any', (device, code) => {
        if (!on || stage !== 'write' || T < PRESS) return;
        const c = String(code || '').replace(/^(kb|pad)/, '');
        leave(c === 'Escape' || c === 'START' || c === 'BACK');
      });
      const make = () => { try { ink = createInkScreen(inkCanvas, { word: 'Naughty', dur: LETTERS, tailDur: SLASH }); } catch (e) { ink = null; G.report?.('ui/death:ink', e); } };
      make();
      inkCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ink = null; root.classList.add('death-plain'); });
      inkCanvas.addEventListener('webglcontextrestored', () => { make(); fit(); root.classList.toggle('death-plain', !ink); });
      const load = (p) => p.catch((e) => { G.report?.('ui/death', e); return null; });
      const [q, t, m] = await Promise.all([load(import('./quill.js')), load(import('../text.js')), load(import('../boss/movebook.js')), load(import('./glyphs.js')), load(import('../boss/list.js')).then((l) => { habits = l?.HABITS || null; })]);
      text = t; moves = m?.MOVES || null;
      if (q?.createScribe) {
        scribe = q.createScribe({ width: PAGE.w, height: PAGE.h, scale: ui.u * Math.min(2, devicePixelRatio || 1), quill: 210 });
        if (scribe.shine) { scribe.shine.rgb = [255, 226, 176]; scribe.shine.add = true; }
      }
      onScale(fit); fit();
      // Once around with everything on, so that nothing has to be compiled at the first death.
      if (ink) { ink.render({ t: 1.5, time: 1, dark: 1, got: 0.5, head: 1, flood: 0.3, rect }); ink.clear(); }
    },
    state(now, prev) {
      if (now === 'dead') begin();
      else if (on && stage !== 'open') { if (now === 'fight') { stage = 'open'; stageT = 0; flood = Math.max(flood, 0.55); words.classList.remove('on'); } else over(); }
    },
    update() {
      if (!on) return;
      const dt = Math.min(0.1, G.rdt || 0.016); T += dt; stageT += dt;
      let fade = 1, dark = 0.55 * smooth(0.45, 1.4, T) + 0.45 * smooth(2.3, 3.0, T);
      if (shotKind === 'sack') dark *= 0.35;             // it is night in there already, and something is looking at you
      if (stage === 'write') {
        if (T > PEN - 0.05 && !words.classList.contains('on')) { words.classList.add('on'); scratch(1.5, 0.82); }
        if (!slashed && T >= PEN + LETTERS) { slashed = true; hush(); play('stamp.naughty'); G.bus.emit('death:word'); play('quill.strike', { gain: 1.3, rate: 0.8 }); marks.classList.add('in'); dusk.classList.add('in'); dawn.classList.add('in'); }
        if (T > 2.0) close.classList.add('in');
        if (T > 1.1) foot.classList.add('in');
        if (!written && T >= LINES) writeLines();
        if (T >= AUTO && !document.hidden && !G.params?.has?.('hold')) leave(false);        // ?hold: for taking pictures
      }
      if (stage === 'close') {
        flood = clamp(stageT / CLOSE); words.style.opacity = (1 - flood) * (1 - flood);
        if (flood >= 1) { const go = home; stage = 'open'; stageT = 0; if (go) G.toTitle?.(); else G.restart?.(); }
      }
      if (stage === 'open') {
        const k = clamp((stageT - 0.03) / OPEN); flood = 1 - k * k * (3 - 2 * k); fade = 1; dark = 0;
        if (k >= 1) { over(); return; }
      }
      const opening = stage === 'open', shade = shotKind === 'sack' ? 0.3 : 1, reach = smooth(PEN + LETTERS + 0.12, PEN + LETTERS + 0.95, T);
      if (!ink) root.style.background = `rgba(4,5,9,${Math.max(flood, (opening ? 0 : 0.62) * dark).toFixed(3)})`;
      else ink.render({ t: opening ? -1 : T - PEN, time: T + life * 13.7, dark, flood, fade, got: got * reach, read: opening ? 0 : shade * smooth(2.2, 3.0, T), head: opening ? 0 : smooth(PEN + LETTERS + 0.05, PEN + LETTERS + 0.3, T) * (record ? 1.35 : 1), rect });
      // a jolt of the page on the last stroke
      const j = slashed ? Math.exp(-(T - PEN - LETTERS) * 11) * Math.sin((T - PEN - LETTERS) * 62) : 0;
      inkCanvas.style.transform = Math.abs(j) > 0.01 && G.settings?.shake !== 0 ? `translate(${(-j * 9 * ui.u).toFixed(2)}px, ${(j * 3 * ui.u).toFixed(2)}px)` : '';
      if (scribe && pageCtx) {
        hand.style.opacity = opening ? 0 : 1 - flood;
        if (!opening && T >= LINES - 0.1) { scribe.update(dt); const busy = scribe.busy && stage === 'write'; if (busy && !pen && written) scratch(0.9, 1.08); else if (!busy && pen && written) hush(); pageCtx.clearRect(0, 0, PAGE.w, PAGE.h); scribe.draw(pageCtx); }
      }
    },
  };
}
