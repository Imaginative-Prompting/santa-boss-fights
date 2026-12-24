// @module key=scroll order=62
// HE KEEPS A LIST, and this is where you see him write it. src/boss/list.js decides what goes on it; this file is the
// page: a scroll that drops from the top of the screen, just far enough for the line that matters, while a quill
// writes it, adds a tally, underlines what he is about to punish, or strikes out a habit you have dropped.
//   listens to  list:entry  list:counter  list:strike  list:remember  boss:phase  impact  player:hurt  state
//   G.scroll.write(text, { good, hold })    any other line you want on it
import { layer, onScale, css } from './ui.js';
import { createScribe, paintParchment, paintFeather, measure, wrap } from './quill.js';

const W = 540, H = 330, UP = 26;    // the canvas, at 1920x1080: the top right corner of the screen, and a bit above it
const X0 = 52, PW = 424;            // where the page hangs in it
const LEFT = X0 + 40, RIGHT = X0 + PW - 30, PITCH = 54, LONG = 3000;
const INK = '#1a1410', RED = '#8c1a1c', GOLD = '#7f4c04', LEAF = '#b8791a', ASH = '#140b08', BRAND = '#4a1206';

// What he does about it, the first time he answers a habit. src/text.js has the last word on everything he writes.
const ANSWER = {
  panicroll: 'So I swing late.',
  healface: 'So I strike as you drink.',
  backhug: 'So I strike behind me.',
  runaway: 'So I come to you.',
  greed: 'So I let you. Then I hit.',
  rollleft: 'So I aim to your left.',
  rollright: 'So I aim to your right.',
  rollback: 'So I reach further.',
  turtle: 'So I use my hands.',
};
const PAST = {
  panicroll: 'Flinched, last time.', healface: 'Drank, last time.', backhug: 'Hid behind me, last time.', runaway: 'Ran, last time.',
  greed: 'Wanted more, last time.', rollleft: 'Went left, last time.', rollright: 'Went right, last time.', rollback: 'Backed away, last time.',
  turtle: 'Hid behind steel, last time.', guess: 'Guessed, last time.', treachery: 'I remember the cup.',
};
let words = {};
import('../text.js').then((m) => { words = m; }).catch(() => {});
const ask = (fn, key, ctx) => { try { return words[fn]?.(key, ctx) || null; } catch { return null; } };

export default function create(G) {
  css('list', `
    .list-page { position: absolute; right: 0; top: 0; display: block; transform-origin: 50% 0; will-change: transform; }
    .ui-list { transition: opacity .35s; }`);
  const root = layer('list'), canvas = document.createElement('canvas');
  canvas.className = 'list-page'; canvas.style.display = 'none';
  root.appendChild(canvas);
  const g = canvas.getContext('2d');
  let S = 1, dpr = 1;

  const paper = [null, null];
  let ember = null, burning = 0;
  const TILE = 512;
  // Both pages are painted once, behind the title (init), never in the middle of the fight. Half the size is plenty for the burnt one.
  function sheets() {
    paper[0] = paper[0] || paintParchment(PW, TILE, { seed: 4, edge: 9, burn: 0.62, strip: true });
    paper[1] = paper[1] || paintParchment(PW / 2, TILE / 2, { seed: 4, edge: 9, burn: 1.05, strip: true });
    ember = ember || paintParchment(PW / 2, TILE / 2, { seed: 4, edge: 9, strip: true, ember: true });
  }
  const shadow = document.createElement('canvas');
  shadow.width = PW + 60; shadow.height = 64;
  { const c = shadow.getContext('2d'); c.shadowColor = '#02040a'; c.shadowBlur = 22; c.shadowOffsetX = 2000; c.fillRect(30 - 2000, -20, PW, 62); }     // only the shadow of a bar that is out of the picture

  const audio = (name, o) => { try { return G.audio?.play?.(name, o) || {}; } catch { return {}; } };
  const scribe = createScribe({ width: W, height: LONG, scale: 1, quill: 196 });

  let next = 0;                      // baseline of the next line
  let open = 0, want = 0, vel = 0;   // how far the page is out
  let scroll = 0, toScroll = 0, hold = 0, shown = false;
  let sway = 0, swayV = 0, clock = 0, light = 0.8;
  const rows = new Map();            // key -> { id, y, count, struck, answered, seen }
  const jobs = [];                   // what the pen still has to do, one thing at a time
  let now = null;
  let rest = null;                   // the row that stays in sight
  let gone = false, fire = 0;        // the page is burning up (0..1), then there is no list any more
  const embers = [];
  let painted = -9, turned = 9, visible = null;

  onScale(({ u, dpr: d }) => {
    const was = S, first = !canvas.style.width;
    dpr = Math.min(1.5, d); S = Math.max(0.4, u * dpr);
    if (S === was && !first) return;                       // this is also called whenever the state of the game changes
    painted = -9;
    canvas.width = Math.round(W * S); canvas.height = Math.round(H * S);
    canvas.style.width = W * u + 'px'; canvas.style.height = H * u + 'px'; canvas.style.top = -UP * u + 'px';
    scribe.resize(W, LONG, Math.max(1, S));
  });

  function clear() {
    scribe.clear(); rows.clear(); jobs.length = 0; now = null;
    next = 58; scroll = toScroll = 0; hold = 0; want = 0; rest = null; gone = false; fire = 0; embers.length = 0;
  }
  clear();

  // Between two entries one line stays in sight: the habit he holds against you right now, and answers. Drop it and the
  // page rolls up. What is only a fact ('Took some of my beard.') is shown once and does not hang there for ever.
  function settle() {
    rest = null;
    for (const [key, r] of rows) if (!r.good && !r.struck && r.y != null && (ANSWER[key] || ask('answer', key)) && (!rest || r.seen >= rest.seen)) rest = r;
    if (!rest) { if (want) audio('paper.close', { gain: 0.6 }); want = 0; return; }
    want = 82 + Math.min(1, rest.tail || 0) * PITCH; toScroll = Math.max(0, rest.y - 47);
  }
  // the page comes down until this baseline is on it, with `above` px of older lines over it
  function reveal(y, above) {
    const height = Math.min(H - UP - 60, Math.max(118, Math.min(y + 56, above + 104)));
    want = height; toScroll = Math.max(0, y + 56 - height); rest = null;
    if (open < 8) { scroll = toScroll; audio('paper.open', { gain: 0.8 }); }
  }
  const fit = (text, size, room) => { const w = measure(text, size); return w > room ? Math.max(18, (size * room) / w) : size; };
  function line(text, { at = next, color, size = 29, indent = 0, room = RIGHT - LEFT, seconds, weight } = {}) {
    const y = at, s = fit(text, size, room - indent), len = measure(text, s);
    const b = G.boss, weak = b?.maxHp ? Math.max(0, Math.min(1, (0.62 - b.hp / b.maxHp) / 0.55)) : 0;       // his hand shakes when he is nearly done
    const id = scribe.write(text, { x: LEFT + indent, y, size: s, color, weight, tremor: weak, wobble: 1 + weak * 1.4, duration: seconds ?? Math.max(0.42, Math.min(1.05, len / 330)) });
    next += PITCH;
    return { id, y, tail: 0 };
  }
  function add(job) { if (!gone) jobs.push(job); }
  // room for one more line right below this habit (and what is already written under it)
  function under(row) {
    const y = row.y + PITCH * ++row.tail;
    if (y < next) { scribe.shift(y - PITCH + 18, PITCH); for (const r of rows.values()) if (r !== row && r.y > row.y) r.y += PITCH; }
    return y;
  }

  // ---- what can happen to the list
  const gold = () => GOLD, leaf = () => LEAF;
  const red = () => (burning ? BRAND : RED), ink = () => (burning ? ASH : INK);
  function quill(good) { audio('quill.write', { gain: 0.9, from: Math.random() * 2, fade: 0.03 }).stop?.(1); audio(good ? 'list.nice' : 'list.naughty', { gain: 0.9, delay: 0.7 }); }

  function entry(p = {}) {
    const key = p.key || p.text, old = rows.get(key), n = p.count || 1;
    if (old && !old.struck && !(p.isNew && !old.count)) {
      old.count = n; old.owed = (old.owed || 0) + 1;
      // the third time and the sixth he finds new words for it, otherwise it's one more tally
      const more = (n === 3 || n === 6) && ask('entry', key, { n });
      if (more && more !== old.text) { old.owed = 0; fresh(key, more, p, 0); return; }
      if (old.owed > 1) return;                            // already waiting for the pen
      add({ row: old, quiet: true, y: () => old.y, above: 62, hold: 1, go() { old.seen = clock; if (shown) audio('quill.tally'); scribe.tally(old.id, Math.min(5, old.owed), { color: p.good ? gold() : red() }); old.owed = 0; } });
      return;
    }
    fresh(key, ask('entry', key, { n }) || p.text || key, p, n > 1 && !old ? Math.min(10, n) : 0);
  }
  // the page is full (that takes a very long night): he turns it, and copies what he still holds against you
  const turn = () => {
    if (next <= LONG - 4 * PITCH) return;
    const held = [...rows].filter(([key, r]) => r.text && !r.good && (!r.struck || jobs.some((j) => j.of === r)) && (ANSWER[key] || ask('answer', key)));
    scribe.clear(); rows.clear(); next = 58; scroll = toScroll = 0;
    for (const [key, r] of held) rows.set(key, Object.assign(r, line(r.text, { color: ink(), room: RIGHT - LEFT - 24 })));
    scribe.finish();
  };
  function fresh(key, text, p, tallies) {
    const was = rows.get(key), row = { text, count: p.count || 1, struck: false, answered: was?.answered, good: p.good, seen: clock, owed: 0, tail: 0 };
    add({
      before: turn, y: () => next, above: 108, hold: p.good ? 1.8 : 2.1,
      go() {
        quill(p.good);
        const l = line(text, { color: p.good ? gold() : ink(), room: RIGHT - LEFT - 24, weight: p.good ? 1.1 : 1 });
        rows.set(key, Object.assign(row, l, { seen: clock }));
        if (p.good) scribe.tick(l.id, { color: leaf() });
        if (tallies) scribe.tally(l.id, tallies, { color: red() });
      },
    });
  }
  function counter(p = {}) {
    const r = rows.get(p.key), what = ask('answer', p.key) || ANSWER[p.key];
    if (!r || r.struck) return;
    if (!r.answered && what) {
      r.answered = true; r.warned = clock;
      let y = 0, q = r;                                    // by the time the pen is free he may have found new words for this habit
      add({ before() { q = rows.get(p.key) || r; q.answered = true; q.warned = clock; y = under(q); }, y: () => y, above: 62, hold: 1.8, go() { q.seen = clock; audio('quill.strike', { gain: 0.8 }); scribe.underline(q.id, { color: red() }); audio('quill.write', { gain: 0.8, from: Math.random() * 2, delay: 0.25 }).stop?.(1.1); line(what, { at: y, color: red(), size: 26, indent: 34 }); } });
    } else if (clock - (r.warned || -99) > 14) {
      r.warned = clock;                                    // he is about to answer it again: a look at the line is a warning
      add({ row: r, late: 1.2, y: () => r.y, above: 62, hold: 0.9, go() { r.seen = clock; audio('quill.strike', { gain: 0.8 }); scribe.underline(r.id, { color: red() }); } });
    }
  }
  function strike(p = {}) {
    const r = rows.get(p.key);
    if (!r || r.struck) return;
    r.struck = true;
    add({ of: r, y: () => r.y, above: 62, hold: 0.5, go() { audio('quill.strike'); audio('list.nice', { gain: 0.8, delay: 0.4 }); scribe.strike(r.id, { color: leaf(), twice: true, speed: 1.3 }); } });
    const note = ask('amend', p.key);
    let y = 0;
    if (note) add({ before() { y = under(r); }, y: () => y, above: 62 + PITCH * Math.min(1, r.tail), hold: 1.8, go() { line(note, { at: y, color: gold(), size: 26, indent: 34, weight: 1.1 }); } });
  }
  // This one comes while everything is being reset, maybe before it's this page's turn: it has to survive that.
  let again = null;
  function remember(p = {}) {
    const d = p.deaths || 1;
    again = p;
    for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].first) jobs.splice(i, 1);
    add({
      first: true,
      y: () => next + (p.key ? PITCH : 0), above: 108, hold: 2,
      go() {
        again = null; quill(false);
        const a = line(ask('entry', 'cameBack', { n: d }) || (d === 1 ? 'Came back.' : 'Came back again.'), { color: ink(), room: RIGHT - LEFT - (d < 10 ? 60 : 110) });
        scribe.tally(a.id, Math.min(15, d), { color: red(), speed: d > 5 ? 2.6 : 1.6 });
        if (p.key) { const b = line(PAST[p.key] || p.text, { color: '#57432f', size: 26 }); rows.set(p.key, { ...b, text: '', count: 0, struck: false, answered: false, seen: clock, tail: 0 }); }
      },
    });
  }

  const on = (name, fn) => G.bus?.on?.(name, fn);
  on('list:entry', entry); on('list:counter', counter); on('list:strike', strike); on('list:remember', remember);
  on('impact', (p = {}) => { swayV += (Math.random() < 0.5 ? -1 : 1) * Math.min(1, p.power ?? 0.5) * 0.5; });
  on('player:hurt', () => { swayV += 0.45; });
  on('boss:phase', (p = {}) => { if ((p.n || 1) >= 2) ignite(); });

  // The Reading, near the end: the last page. He reads you out, a line and the blow for it, then the page burns up
  // and there is no list any more. Break his stance before that and the rest stays unread.
  let last = [];
  on('reading:start', () => {
    clear(); ignite(); last = [];
    add({ y: () => next, above: 108, hold: 60, go() { quill(false); last = [line('The last page.', { color: BRAND, size: 31 })]; } });
  });
  on('reading:line', (p = {}) => {
    const text = wrap(p.text || ask('entry', p.key, { n: 9 }) || '', 27, RIGHT - LEFT).slice(0, 2), old = last;
    if (!text.length) return;
    jobs.length = 0; hold = 0;
    add({ y: () => next + (text.length - 1) * PITCH, above: 108, hold: 60, go() {
      for (const l of old) scribe.strike(l.id, { color: BRAND, speed: 3 });
      audio('quill.strike'); last = text.map((t) => line(t, { color: BRAND, size: 27, seconds: 0.4 }));
    } });
  });
  on('reading:burn', () => { jobs.length = 0; now = null; scribe.finish(); gone = true; fire = 0.001; });
  on('reading:end', (p = {}) => {
    if (gone || !last.length) return;
    const old = last; last = []; hold = 0;
    if (p.cut) add({ y: () => old[old.length - 1].y, above: 62, hold: 1.6, go() { audio('quill.strike'); audio('list.nice', { delay: 0.3 }); for (const l of old) scribe.strike(l.id, { color: leaf(), twice: true, speed: 1.6 }); } });
    else hold = 1;
  });

  // the second phase: the page burns at its edges, and he no longer needs ink
  function ignite() {
    sheets();
    burning = 1; painted = -9;
    Object.assign(scribe.shine, { life: 2.3, wide: 2.3, hot: true });
  }
  function cool() { burning = 0; Object.assign(scribe.shine, { life: 1.1, wide: 0.42, hot: false }); }

  // ---- drawing
  function page(image, bottom) {
    // the strip, mirrored end to end, moves with the writing on it
    const tile = TILE, first = Math.floor((scroll - UP) / tile);
    for (let i = first; i * tile < scroll + bottom; i++) {
      g.save();
      g.translate(X0, i * tile - scroll + (i % 2 ? tile : 0));
      if (i % 2) g.scale(1, -1);
      g.drawImage(image, 0, 0, PW, TILE);
      g.restore();
    }
  }
  function draw() {
    g.setTransform(S, 0, 0, S, 0, 0);
    g.clearRect(0, 0, W, H);
    g.translate(0, UP);
    if (open < 1) return;
    if (!paper[burning]) sheets();
    const r = 9 + 7 * (1 - open / H), edge = open;        // the roll at the foot gets thinner as the page comes out
    if (!fire) g.drawImage(shadow, X0 - 24, edge - 18, PW + 60, 64);
    g.save();
    g.beginPath();
    if (fire) { g.moveTo(X0 - 24, -UP); for (let x = X0 - 24; x <= X0 + PW + 24; x += 6) g.lineTo(x, front(x, edge)); g.lineTo(X0 + PW + 24, -UP); g.closePath(); }
    else g.rect(0, -UP, W, edge + UP);
    g.clip();
    page(burning ? paper[1] : paper[0], edge);
    if (burning) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.55 + 0.25 * Math.sin(clock * 7.3) * Math.sin(clock * 3.1); page(ember, edge);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    g.translate(0, -scroll);
    scribe.draw(g, { quill: false });
    g.translate(0, scroll);
    // it hangs down out of the dark, and bends towards the roll
    let k = g.createLinearGradient(0, 0, 0, 74);
    k.addColorStop(0, 'rgba(6,8,16,.86)'); k.addColorStop(0.3, 'rgba(6,8,16,.42)'); k.addColorStop(0.6, 'rgba(6,8,16,.14)'); k.addColorStop(1, 'rgba(6,8,16,0)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = k; g.fillRect(X0 - 20, -UP, PW + 40, 74 + UP);
    // candlelight from the left, never quite still
    light += ((burning ? 0.77 : 0.8) - (rest ? 0.07 : 0) + 0.05 * Math.sin(clock * 9.1) * Math.sin(clock * 5.3) + 0.03 * Math.sin(clock * 23) - light) * 0.35;
    k = g.createLinearGradient(X0, 0, X0 + PW, 0);
    k.addColorStop(0, `rgba(30,16,8,${(0.98 - light).toFixed(3)})`); k.addColorStop(0.55, `rgba(16,12,16,${(1.08 - light).toFixed(3)})`); k.addColorStop(1, `rgba(8,10,22,${(1.24 - light).toFixed(3)})`);
    g.fillStyle = k; g.fillRect(X0 - 20, -UP, PW + 40, edge + UP);
    k = g.createLinearGradient(0, edge - 46, 0, edge);
    k.addColorStop(0, 'rgba(40,20,6,0)'); k.addColorStop(0.6, 'rgba(40,20,6,.16)'); k.addColorStop(1, 'rgba(28,12,4,.72)');
    g.fillStyle = k; g.fillRect(X0, edge - 46, PW, 46);
    if (fire) scorch(edge);
    g.restore();
    if (fire) { sparks(edge); if (fire > 0.55) return; g.save(); g.globalAlpha = 1 - fire / 0.55; g.translate(0, 900 * fire * fire); g.rotate(fire * 0.35); }
    // the roll itself on its stick
    const y = edge, a = X0 + 1, b = X0 + PW - 1;
    g.fillStyle = '#2b160b'; g.fillRect(a - 13, y - 3.2, b - a + 26, 6.4);
    for (const x of [a - 17, b + 17]) {
      const q = g.createRadialGradient(x - 2, y - 2.5, 0.5, x, y, 7.5);
      q.addColorStop(0, '#ffe3a0'); q.addColorStop(0.35, '#c8923e'); q.addColorStop(1, '#4a2a0c');
      g.fillStyle = q; g.beginPath(); g.arc(x, y, 6.6, 0, 7); g.fill();
    }
    const q = g.createLinearGradient(0, y - r, 0, y + r);
    if (burning) { q.addColorStop(0, '#6d4a28'); q.addColorStop(0.3, '#a67c48'); q.addColorStop(0.7, '#4a2a14'); q.addColorStop(1, '#140805'); }
    else { q.addColorStop(0, '#7d6845'); q.addColorStop(0.28, '#b9a67c'); q.addColorStop(0.62, '#7e6239'); q.addColorStop(1, '#28170b'); }
    g.fillStyle = q; g.beginPath(); if (g.roundRect) g.roundRect(a, y - r, b - a, r * 2, r * 0.55); else g.rect(a, y - r, b - a, r * 2); g.fill();
    g.strokeStyle = 'rgba(40,20,8,.5)'; g.lineWidth = 1;
    for (const x of [a + 3.5, b - 3.5]) { g.beginPath(); g.ellipse(x, y, 2.6, r * 0.72, 0, 0, 7); g.stroke(); }
    if (fire) { g.restore(); return; }
    if (scribe.pen.show > 0.01) { g.save(); g.translate(0, -scroll); scribe.drawQuill(g); g.restore(); }
  }
  // the page burning up: a ragged front that climbs, charred above it, white hot along it, sparks that leave with the draught
  const front = (x, edge) => edge * (1.12 - fire * 1.32) + Math.sin(x * 0.071 + 1.3) * 9 + Math.sin(x * 0.19 + clock * 2.1) * 5 + Math.sin(x * 0.43 + 4) * 3;
  function scorch(edge) {
    g.beginPath();
    for (let x = X0 - 24; x <= X0 + PW + 24; x += 6) g.lineTo(x, front(x, edge));
    g.globalCompositeOperation = 'source-atop'; g.lineJoin = 'round';
    for (const [w, c] of [[74, 'rgba(24,8,2,.34)'], [40, 'rgba(16,4,1,.6)'], [18, 'rgba(120,26,4,.75)'], [9, 'rgba(255,112,24,.95)'], [3.4, '#ffe6a8']]) { g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
  }
  function sparks(edge) {
    if (fire < 0.85) for (let i = 0; i < 3; i++) { const x = X0 + Math.random() * PW; embers.push({ x, y: front(x, edge), u: (Math.random() - 0.5) * 60, v: -40 - Math.random() * 110, t: 0, d: 0.5 + Math.random() * 0.7 }); }
    g.globalCompositeOperation = 'lighter';
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]; e.t += 1 / 60; if (e.t > e.d) { embers.splice(i, 1); continue; }
      e.x += (e.u + Math.sin(clock * 9 + e.d * 40) * 40) / 60; e.y += e.v / 60;
      g.fillStyle = `rgba(255,${Math.round(190 - 130 * e.t / e.d)},60,${(1 - e.t / e.d).toFixed(2)})`; g.fillRect(e.x, e.y, 2.4, 2.4);
    }
    g.globalCompositeOperation = 'source-over';
  }

  const api = {
    init() { sheets(); paintFeather(196); },
    write: (text, o = {}) => add({ y: () => next, above: 108, hold: o.hold ?? 2, go: () => { line(text, { color: o.good ? gold() : o.red ? red() : ink() }); } }),
    entry, counter, strike, remember, ignite,
    get isOpen() { return open > 2; },
    get written() { return [...rows].map(([key, r]) => ({ key, text: r.text, count: r.count, struck: r.struck, y: r.y })); },
    reset() { clear(); cool(); open = 0; vel = 0; canvas.style.display = 'none'; shown = false; if (again) remember(again); },
    state(s, prev) {
      if (s === 'title' || s === 'boot') { again = null; api.reset(); }
      if (s === 'fight' && prev === 'restart' && !jobs.length && G.list?.memory?.deaths) remember({ deaths: G.list.memory.deaths });
      if (s === 'fight' && !gone && rows.size && !jobs.length) settle();
      if (s === 'dead' || s === 'won' || s === 'transition') { jobs.length = 0; now = null; scribe.finish(); want = 0; hold = 0; }
    },
    update() {
      // not over the pause menu, and there is nothing to read inside the sack
      const v = G.state === 'fight' && !G.paused && !G.boss?.inSack;
      if (v !== visible) { visible = v; root.style.opacity = v ? 1 : 0; }
      if (G.paused) return;
      const dt = Math.min(0.05, G.rdt || 0.016);
      clock += dt;
      if (G.state === 'fight') {
        // one thing at a time; the page waits a moment after each so that it can be read
        if (now && !now.go && !scribe.busy) { hold = Math.max(hold, now.hold); now = null; }
        if (!now && jobs.length && (hold <= 0.6 || !shown) && !G.cineui?.cardOn) {      // his name card comes first, alone
          now = jobs.shift(); now.before?.();
          if (now.late && clock - (now.at ?? clock) > now.late) now = null;
          else if (now.row && now.row === rest) { now.wait = 0.02; now.hold = 0.7; }       // it's the line in sight: no need to unroll
          else if (now.quiet) { now.go(); scribe.finish(); now = null; }
          else { reveal(now.y(), now.above); now.wait = open < 40 ? 0.05 : 0.03; if (open < 40) Object.assign(scribe.pen, { x: LEFT + 40, y: Math.max(20, now.y() - 70), show: 0.5 }); }
        }
        for (const j of jobs) j.at ??= clock;
        if (now && now.go) { if ((now.wait -= dt) <= 0) { const go = now.go; now.go = null; go(); } }
        else if (!now && hold > 0 && (hold -= dt) <= 0 && !jobs.length) settle();
      }
      if (fire && (fire += dt / 1.8) >= 1) { clear(); gone = true; open = vel = 0; }
      if (want === 0 && open < 1 && !now) { if (shown) { shown = false; canvas.style.display = 'none'; scribe.pen.show = 0; } return; }
      if (!shown) { shown = true; canvas.style.display = 'block'; }
      vel += ((want - open) * 190 - vel * 21) * dt; open = Math.max(0, Math.min(H - UP - 34, open + vel * dt));
      scroll += (toScroll - scroll) * Math.min(1, dt * 11);
      scribe.update(dt);
      swayV += (-sway * 34 - swayV * 2.4 + vel * 0.0016 + Math.sin(clock * 1.3) * 0.05 + Math.sin(clock * 3.7) * 0.03) * dt;
      sway = Math.max(-0.05, Math.min(0.05, sway + swayV * dt));
      if (Math.abs(sway - turned) > 0.0007) { turned = sway; canvas.style.transform = `rotate(${(sway * 0.55).toFixed(5)}rad) skewX(${(sway * 0.8).toFixed(5)}rad)`; }
      // nothing on it moves: leave the picture as it is
      const still = !now && !fire && scribe.still && Math.abs(want - open) < 0.4 && Math.abs(vel) < 3 && Math.abs(toScroll - scroll) < 0.3;
      if (still && painted > 0) return;
      if (still) { open = want; scroll = toScroll; vel = 0; painted = clock; } else painted = -9;
      draw();
    },
  };
  return api;
}
