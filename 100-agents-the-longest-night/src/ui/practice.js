// @module key=coach order=82
// Practice: the whole fight, every phase, but nothing can kill you.
//  - a blow that would have killed leaves you standing, and is counted
//  - a thin ring closes on the knight and lights up when it is time to press; your eyes stay on him
//  - the coach names his move, says what beats it, and measures your press against the blow
//  - a strip of switches: speed, repeat one move, phase, ring, endless breath
import * as THREE from 'three';
import { layer, css } from './ui.js';
import { TUNING } from '../tuning.js';
import { glyph } from './glyphs.js';
import { answerFor, canDeflect, rowsOf } from './answers.js';
import { openLessons } from './lessons.js';

const STORE = 'longest-night-practice';
const SPEEDS = [1, 0.75, 0.5];
// ring geometry in design pixels: radius = R0 + V * seconds until the blow
const R0 = 30, V = 104, SHOW = 1.15;

css('practice', `
.practice-strip{position:absolute;left:calc(var(--u)*64);top:calc(var(--u)*200);width:calc(var(--u)*392);color:var(--parch,#d9c7a0);
  opacity:0;transform:translateX(calc(var(--u)*-24));transition:opacity .35s,transform .35s;pointer-events:none;text-shadow:0 0 calc(var(--u)*6) #05070d,0 calc(var(--u)*1) calc(var(--u)*2) #05070d}
.practice-strip::before{content:'';position:absolute;inset:calc(var(--u)*-22) calc(var(--u)*-60) calc(var(--u)*-26) calc(var(--u)*-64);z-index:-1;
  background:radial-gradient(closest-side,rgba(5,7,13,.62),rgba(5,7,13,.38) 55%,rgba(5,7,13,0))}
.practice-strip.on{opacity:1;transform:none}
.practice-strip.on.quiet{opacity:.55}
.practice-row,.practice-foot,.practice-help{transition:opacity .3s .5s}
.practice-strip.folded .practice-row,.practice-strip.folded .practice-foot,.practice-strip.folded .practice-help{opacity:0;transition:none}
.practice-strip.on.tucked{opacity:0;transform:translateX(calc(var(--u)*-24))}
.practice-head{font-family:var(--font-caps,serif);font-size:calc(var(--u)*30);letter-spacing:.06em;color:var(--gold-hi,#ffe3a0);line-height:1}
.practice-sub{font-family:var(--font-text,serif);font-style:italic;font-size:calc(var(--u)*21);opacity:.86;margin:calc(var(--u)*5) 0 calc(var(--u)*12)}
.practice-row{position:relative;display:flex;align-items:center;height:calc(var(--u)*37);font-family:var(--font-text,serif);font-size:calc(var(--u)*22);white-space:nowrap}
.practice-row::after{content:'';position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,rgba(226,182,90,.34),rgba(226,182,90,0))}
.practice-key{flex:none;width:calc(var(--u)*24);height:calc(var(--u)*24);margin-right:calc(var(--u)*13);display:grid;place-items:center;border:1px solid rgba(217,199,160,.62);
  border-radius:calc(var(--u)*4);font-family:var(--font-small,serif);font-size:calc(var(--u)*19);line-height:1;background:rgba(5,7,13,.5)}
.practice-pad .practice-key{border-color:transparent;background:none;font-size:0}
.practice-pad .practice-row.sel .practice-key::before{content:'';width:calc(var(--u)*9);height:calc(var(--u)*9);background:var(--gold,#e2b65a);transform:rotate(45deg)}
.practice-val{display:flex;align-items:baseline;min-width:0;margin-left:auto;padding-left:calc(var(--u)*14);color:var(--gold-hi,#ffe3a0)}
.practice-val span{overflow:hidden;text-overflow:ellipsis} .practice-val.long span{font-size:calc(var(--u)*18.5)}
.practice-val i{display:none;font-style:normal;opacity:0;padding:0 calc(var(--u)*6);color:var(--gold,#e2b65a)} .practice-pad .practice-val i{display:inline}
.practice-pad .practice-row.sel .practice-val i{opacity:1}
.practice-row.off .practice-val{color:inherit;opacity:.8}
.practice-foot{display:flex;justify-content:space-between;margin-top:calc(var(--u)*13);font-family:var(--font-text,serif);font-size:calc(var(--u)*20);opacity:.92}
.practice-foot b{font-family:var(--font-small,serif);font-weight:400;color:var(--gold-hi,#ffe3a0);margin-left:calc(var(--u)*7)}
.practice-help{margin-top:calc(var(--u)*8);font-family:var(--font-text,serif);font-size:calc(var(--u)*19);opacity:.8}
.practice-help div{display:flex;align-items:center;gap:calc(var(--u)*8)} .practice-help k-glyph:nth-of-type(2){margin-left:calc(var(--u)*10)}
.practice-help .p,.practice-pad .practice-help .k{display:none} .practice-pad .practice-help .p{display:flex}

.practice-coach{position:absolute;left:50%;top:calc(var(--u)*58);width:calc(var(--u)*1000);margin-left:calc(var(--u)*-500);text-align:center;pointer-events:none;
  text-shadow:0 0 calc(var(--u)*7) #05070d,0 0 calc(var(--u)*16) #05070d,0 calc(var(--u)*1) calc(var(--u)*2) #05070d;color:#efe3c6;opacity:0;transition:opacity .22s}
.practice-coach::before{content:'';position:absolute;left:12%;right:12%;top:calc(var(--u)*-34);bottom:calc(var(--u)*-34);z-index:-1;background:radial-gradient(closest-side,rgba(5,7,13,.78),rgba(5,7,13,.5) 55%,rgba(5,7,13,0))}
.practice-coach.on{opacity:1}
.practice-name{font-family:var(--font-caps,serif);font-size:calc(var(--u)*27);letter-spacing:.07em;color:var(--gold-hi,#ffe3a0);line-height:1.1}
.practice-name.red{color:#ff8d78}
.practice-how{font-family:var(--font-text,serif);font-size:calc(var(--u)*24);line-height:1.25}
.practice-verdict{font-family:var(--font-text,serif);font-size:calc(var(--u)*25);line-height:1.3;opacity:0;transform:translateY(calc(var(--u)*7));transition:opacity .14s,transform .14s}
.practice-verdict.on{opacity:1;transform:none}
.practice-verdict.good{color:var(--gold-hi,#ffe3a0)} .practice-verdict.bad{color:#ff9d8a}
.practice-pips{display:inline-block;vertical-align:middle;margin-left:calc(var(--u)*12)}
.practice-pips i{display:inline-block;width:calc(var(--u)*8);height:calc(var(--u)*8);margin:0 calc(var(--u)*3);transform:rotate(45deg);border:1px solid rgba(217,199,160,.6)}
.practice-pips i.g{background:var(--gold,#e2b65a);border-color:var(--gold,#e2b65a)} .practice-pips i.b{background:#a33a2c;border-color:#a33a2c}

.practice-ring{position:absolute;left:0;top:0;width:calc(var(--u)*400);height:calc(var(--u)*400);margin:calc(var(--u)*-200) 0 0 calc(var(--u)*-200);pointer-events:none;opacity:0;transition:opacity .12s;will-change:transform}
.practice-ring.on{opacity:1}

.practice-saved{position:absolute;left:0;right:0;top:calc(var(--u)*206);text-align:center;pointer-events:none;opacity:0;transform:scale(1.05);transition:opacity .45s,transform 1.6s cubic-bezier(.1,.7,.2,1);
  text-shadow:0 0 calc(var(--u)*26) #05070d,0 0 calc(var(--u)*8) #05070d}
.practice-saved.on{opacity:1;transform:none;transition:opacity .1s,transform 1.6s cubic-bezier(.1,.7,.2,1)}
.practice-saved b{display:block;font-family:var(--font-display,serif);font-weight:700;font-size:calc(var(--u)*74);line-height:1.05;color:var(--gold-hi,#ffe3a0)}
.practice-saved span{font-family:var(--font-text,serif);font-size:calc(var(--u)*27);color:#efe3c6}
`);

import('../settings.js').then((m) => (m.settings || m.default)?.on?.('hudScale', (k) => layer('prompts').style.setProperty('--u', `calc(1rem / 16 * ${k || 1})`))).catch(() => {});

const div = (cls, parent, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; parent?.append(d); return d; };
const svgEl = (name, attrs, parent) => { const e = document.createElementNS('http://www.w3.org/2000/svg', name); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; };
const v = new THREE.Vector3();
const WATCHED = ['dodge', 'guard'];
const put = (node, text) => { if (node.shown !== text) { node.shown = text; node.textContent = text; } };

export default function create(G) {
  const root = layer('prompts');
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch {}
  const opt = { speed: 0, ring: saved.ring !== false, breath: !!saved.breath, drill: null };
  const book = saved.book && typeof saved.book === 'object' ? saved.book : {};   // move id -> last results, 'g' or 'b'
  let on = false, sel = 0, quietT = 0, tucked = false;
  let all = 0;                                   // how many moves there are to learn
  let deaths = 0, refill = 0, sinceHurt = 9;
  let lastMove = null, drillHp = 0, idleT = 0;
  const press = { dodge: -9, guard: -9 };        // sim time of the last real press
  let swingT = -9, drinkT = -9;
  let pending = null;                            // a hit that still waits for a press that came too late
  let contact = null;                            // move whose blow has met you in this swing

  const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ ring: opt.ring, breath: opt.breath, book })); } catch {} };

  // ---------- the strip ----------
  const strip = div('practice-strip', root);
  div('practice-head', strip, 'Practice');
  div('practice-sub', strip, 'Nothing can kill you here.');
  const rows = [];
  const addRow = (label, value, change) => {
    const i = rows.length, r = div('practice-row', strip);
    div('practice-key', r, String(i + 1)); div('', r, label);
    const val = div('practice-val', r);
    rows.push({ r, val, value, change, shown: null });
  };
  const moveList = () => { const p = G.boss?.phase || 1; return rowsOf(G).filter((m) => m.drill !== false && (m.phase == null || m.phase === 0 || (Array.isArray(m.phase) ? m.phase.includes(p) : m.phase === p))); };
  addRow('Speed', () => [Math.round(SPEEDS[opt.speed] * 100) + '%', opt.speed > 0], (d) => { opt.speed = (opt.speed + (d || 1) + SPEEDS.length) % SPEEDS.length; });
  addRow('Repeat', () => [opt.drill ? answerFor(G, opt.drill).name : 'off', !!opt.drill], (d, byKey) => {
    if (byKey) return drill(opt.drill ? null : lastMove || moveList()[0]?.id);
    const ids = [null, ...moveList().map((m) => m.id)];
    drill(ids[(Math.max(0, ids.indexOf(opt.drill)) + d + ids.length) % ids.length]);
  });
  addRow('Phase', () => [['first', 'second', 'the end'][part()], part() > 0], (d) => phase(d));
  addRow('Timing ring', () => [opt.ring ? 'on' : 'off', opt.ring], () => { opt.ring = !opt.ring; save(); });
  addRow('Endless breath', () => [opt.breath ? 'on' : 'off', opt.breath], () => { opt.breath = !opt.breath; save(); });
  const foot = div('practice-foot', strip);
  const fDeaths = div('', foot, 'Would have died<b>0</b>').querySelector('b');
  const fKnown = div('', foot, 'Moves learned<b>0</b>').querySelector('b');
  const help = div('practice-help', strip), helpPad = div('p', help), helpKey = div('k', help);
  helpPad.append(glyph(null, { pad: 'DPAD' }), 'choose', glyph(null, { pad: 'BACK' }), 'hide');
  helpKey.append(glyph(null, { key: 'KeyH' }), 'hide');

  function drill(id) {
    opt.drill = id || null;
    const b = G.boss; if (!b) return;
    if (opt.drill) drillHp = b.hp || 0;
    b.only = opt.drill;                        // the brain picks nothing else while this is set
  }
  // one move by name, wherever in the fight it lives
  let later = null;
  function learn(id) {
    const row = id && rowsOf(G).find((m) => m.id === id), at = row ? [].concat(row.phase || [1, 2]) : [];
    later = null;
    if (row && G.phase2?.active) { later = id; return; }      // chosen while he is changing: as soon as he has changed
    if (!row || at.includes(G.boss?.phase || 1)) return drill(id);
    if (at.includes(2)) { phase(1); later = id; } else { G.start({ practice: true, skipIntro: true }); drill(id); }
  }
  // the whole fight for everyone: the first half, the second, and the very end of it
  const END = 0.13;
  const part = () => { const b = G.boss; return !b || (b.phase || 1) === 1 ? 0 : b.hp > b.maxHp * (END + 0.03) ? 1 : 2; };
  let toEnd = false;
  function phase(d) {
    const b = G.boss;
    if (!b || G.state !== 'fight' || G.phase2?.active) return;
    const want = (part() + (d || 1) + 3) % 3;
    if (want === 0) { G.start({ practice: true, skipIntro: true }); return; }
    drill(null);
    if ((b.phase || 1) === 2) { b.hp = b.maxHp * (want === 2 ? END : 0.5); return; }
    toEnd = want === 2;
    b.hp = Math.min(b.hp, b.maxHp * (TUNING.boss?.phase2At ?? 0.5));
    if (G.phase2?.begin) G.phase2.begin({ full: false });
    else if (b.setPhase) b.setPhase(2); else b.debugPhase2?.();
  }
  G.bus.on('p2:end', () => { if (toEnd && on && G.boss) G.boss.hp = G.boss.maxHp * END; toEnd = false; const id = later; later = null; if (id && on) learn(id); });
  function touch(i, d, byKey) {
    sel = i; quietT = 0; tucked = false; G.tutorial?.giveWay?.();
    rows[i].change(d, byKey);
    G.bus.emit('ui:move'); paint();
  }
  function paint() {
    for (let i = 0; i < rows.length; i++) {
      const o = rows[i], [text, lit] = o.value(), k = text + lit + (i === sel);
      if (o.shown === k) continue;
      o.shown = k;
      o.val.innerHTML = '<i>&#9666;</i><span></span><i>&#9656;</i>'; o.val.children[1].textContent = text; o.val.classList.toggle('long', text.length > 21);
      o.r.classList.toggle('off', !lit); o.r.classList.toggle('sel', i === sel);
    }
    put(fDeaths, String(deaths));
    let known = 0; for (const id in book) if (learned(id)) known++;
    put(fKnown, `${known} / ${all || (all = rowsOf(G).length)}`);
  }

  // ---------- the coach ----------
  const coach = div('practice-coach', root);
  const cName = div('practice-name', coach), cHow = div('practice-how', coach), cVerdict = div('practice-verdict', coach);
  let coachT = 0, verdictT = 0;
  const learned = (id) => /ggg$/.test(book[id] || '');
  const pips = (id) => '<span class="practice-pips">' + (book[id] || '').slice(-5).padStart(5, '.').split('').map((c) => `<i class="${c === '.' ? '' : c}"></i>`).join('') + '</span>';
  function present(id) {
    const a = answerFor(G, id);
    if (!a.how) return;                        // nothing in it that needs an answer
    cName.innerHTML = ''; cName.append(a.name); if (a.row?.hits?.length) cName.insertAdjacentHTML('beforeend', pips(id));
    cName.classList.toggle('red', !a.deflect && !!a.row?.hits?.length);
    cHow.textContent = learned(id) ? 'You know this one.' : a.how;
    coach.classList.add('on'); coachT = 3.2;
    cVerdict.classList.remove('on');
  }
  function verdict(text, good, id) {
    if (id) {
      const before = learned(id);
      book[id] = ((book[id] || '') + (good ? 'g' : 'b')).slice(-8);
      if (!before && learned(id)) text += ' You have learned this one.';
      const old = cName.querySelector('.practice-pips');
      if (old && lastMove === id) old.outerHTML = pips(id);
      save(); paint();
    }
    cVerdict.textContent = text;
    cVerdict.className = 'practice-verdict on ' + (good ? 'good' : 'bad');
    coach.classList.add('on'); coachT = Math.max(coachT, 2.4); verdictT = 2.4;
  }
  const far = (s) => (s < 0.07 ? 'A hair' : s < 0.18 ? 'A little' : 'Far') + ' too ';
  const ms = (s) => Math.max(10, Math.round(s * 100) * 10) + ' ms';

  // can steel answer the very blow that is landing? The Twelve holds both kinds
  function steelNow(id, a) {
    const m = G.boss?.move;
    let blow = null, near = 0.2;
    if (m && m.id === id) for (const h of m.hits || a.row?.hits || []) { const d = Math.max(h.t0 - m.t, m.t - (h.t1 ?? h.t0), 0); if (d < near) { near = d; blow = h; } }
    return blow ? canDeflect(null, blow) : a.deflect;
  }
  function judgeHurt(id, during = '') {
    const a = answerFor(G, id), steel = steelNow(id, a), t = G.time, P = TUNING.player || {}, roll = P.roll || {};
    const r = t - press.dodge, g = t - press.guard, iEnd = roll.iEnd ?? roll.i1 ?? 0.38, dw = P.guard?.deflect ?? TUNING.combat?.deflectWindow ?? 0.2;
    pending = null;
    if (r >= 0 && r < (roll.iStart ?? roll.i0 ?? 0.03) + 0.02) return verdict('A hair too late: you had only just begun to roll.', false, id);
    if (r > 0 && r <= iEnd) return verdict('You rolled along with it. Roll into it instead.', false, id);
    if (r > iEnd && r < 1.1) return verdict(`${far(r - iEnd)}early: you rolled ${ms(r - iEnd)} before it was time.`, false, id);
    if (g < 1.2 && !steel) return verdict('Steel cannot stop a red cross. Roll through it.', false, id);
    if (g > dw && g < 1.2) return verdict(`${far(g - dw)}early: you raised your guard ${ms(g - dw)} before it was time.`, false, id);
    if (/heal|drink/.test(during) || t - drinkT < 1.1) return verdict('Caught drinking. Drink after his last swing, or far away.', false, id);
    if (/attack|light|heavy|charge/.test(during) || t - swingT < 0.6) return verdict('Caught in your own swing. One swing fewer.', false, id);
    pending = { id, t, steel, ring: !!a.row?.hits?.length };                       // no press yet: maybe it is only late
  }
  function good(kind, id) {
    contact = id || lastMove; pending = null;
    verdict(kind === 'deflect' ? 'Deflected. He felt that.' : kind === 'perfect' ? 'Perfect. Hit him now.' : 'Clean.', true, contact);
  }
  const mine = () => on && G.state === 'fight';
  G.bus.on('player:perfect', (e) => mine() && good('perfect', e.moveId));
  G.bus.on('player:dodge', (e) => mine() && contact !== (e.moveId || lastMove) && good('dodge', e.moveId));
  G.bus.on('player:deflect', (e) => {
    if (!mine()) return;
    if (!e.clash) return good('deflect', e.moveId);
    contact = e.moveId || lastMove; pending = null;
    verdict(e.full ? 'Steel on steel, with all your weight. He felt that.' : 'Steel on steel: your heavy swing stopped his.', true, contact);
  });
  G.bus.on('player:hurt', (e) => { if (!mine()) return; sinceHurt = 0; contact = e.moveId || lastMove; judgeHurt(contact, String(e.during || '')); });
  G.bus.on('player:block', (e) => {
    if (!mine()) return;
    contact = e.moveId || lastMove; pending = null; sinceHurt = Math.min(sinceHurt, 1);
    const g = G.time - press.guard, dw = TUNING.combat?.deflectWindow ?? TUNING.player?.guard?.deflect ?? 0.2;
    if (!steelNow(contact, answerFor(G, contact))) return verdict('Held, but steel cannot turn this one. Roll.', false);
    verdict(g > dw && g < 1.2 ? `Held. Press ${ms(g - dw)} later and you turn it aside.` : 'Held, and it costs breath. Press just before it lands.', true);
  });
  G.bus.on('player:guardbreak', () => { if (mine()) verdict('Your guard broke: no breath left. Roll, or press later.', false); });
  G.bus.on('player:attack', () => { swingT = G.time; });
  G.bus.on('player:healstart', () => { drinkT = G.time; });
  G.bus.on('boss:move', (e) => {
    if (!mine()) return;
    if (pending) { book[pending.id] = ((book[pending.id] || '') + 'b').slice(-8); pending = null; }      // about the blow before: never under the name of the next one
    lastMove = e.id; contact = null; present(e.id);
  });
  G.bus.on('boss:stagger', () => { if (mine()) { drillHp = G.boss?.hp || 0; verdict('He is on his knee. Walk up and strike.', true); } });
  G.bus.on('bell:listen', () => { if (mine()) verdict('He listens to the great bell. Strike now.', true); });
  G.bus.on('bell:morning', () => { if (mine()) verdict('Four bells: he believes it is morning. Strike now.', true); });
  G.bus.on('boss:phase', () => { if (opt.drill) drill(null); });

  // ---------- a blow that would have killed ----------
  const flash = div('practice-saved', root, '<b>You would have died</b><span></span>');
  const flashSub = flash.querySelector('span');
  let flashT = 0;
  G.bus.on('practice:saved', (e) => {
    if (!on) return;
    deaths++; refill = 1; flashT = 1.7;
    flashSub.textContent = e.moveId ? answerFor(G, e.moveId).name : '';
    flash.classList.add('on'); paint();
    G.slowmo?.(0.3, 0.45);
    if (G.player?.pos) G.fx?.burst?.('gold', G.player.pos, { n: 40, speed: 3 });
  });

  // ---------- the closing ring ----------
  const ring = svgEl('svg', { class: 'practice-ring', viewBox: '-200 -200 400 400' }, root);
  svgEl('circle', { r: R0, fill: 'none', stroke: '#05070d', 'stroke-width': 4, opacity: 0.3 }, ring);
  svgEl('circle', { r: R0, fill: 'none', stroke: '#fff3d6', 'stroke-width': 1.5, opacity: 0.55 }, ring);
  const loops = [0, 1, 2, 3].map(() => [svgEl('circle', { r: 0, fill: 'none', stroke: '#05070d', 'stroke-width': 5, opacity: 0 }, ring), svgEl('circle', { r: 0, fill: 'none', stroke: '#ffd98f', 'stroke-width': 2, opacity: 0 }, ring)]);
  let ringOn = false, drawn = 0;

  function drawRing() {
    const b = G.boss, m = b?.move, p = G.player;
    let shown = 0;
    if (opt.ring && G.state === 'fight' && m && p?.pos && !G.paused && !G.phase2?.active) {
      const a = answerFor(G, m.id), hits = m.hits || a.row?.hits || [];
      const dist = b.pos ? Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z) : 4;
      const rate = m.rate || m.speed || 1;
      for (let i = 0; i < hits.length && shown < loops.length; i++) {
        const h = hits[i], shape = h.on || h.shape?.k || h.shape;
        if (shape === 'spawn') continue;
        let at = h.t0 + Math.min(0.05, ((h.t1 ?? h.t0) - h.t0) * 0.3);
        if (shape === 'ring' && h.speed) at += Math.max(0, dist - (h.r0 || h.r || 0)) / h.speed;
        const left = (at - (m.t || 0)) / rate;
        if (left < -0.05 || left > SHOW) continue;
        // quiet while it closes, bright while a press would work: a roll early, steel only at the very end
        const steel = canDeflect(null, h), roll = left < 0.34, now = steel ? left < 0.2 : roll;
        const [back, line] = loops[shown++], r = R0 + V * Math.max(0, left), fade = Math.min(1, (SHOW - left) * 4);
        back.setAttribute('r', r); line.setAttribute('r', r);
        back.setAttribute('opacity', (roll ? 0.5 : 0.22) * fade); line.setAttribute('opacity', (now ? 1 : roll ? 0.8 : 0.45) * fade);
        back.setAttribute('stroke-width', roll ? 7 : 4); line.setAttribute('stroke-width', now ? 4.5 : roll ? 3 : 1.8);
        line.setAttribute('stroke', steel ? (now ? '#ffd27a' : '#fff0cf') : '#ff6a50');
      }
    }
    for (let i = shown; i < drawn; i++) { loops[i][0].setAttribute('opacity', 0); loops[i][1].setAttribute('opacity', 0); }
    if (shown) {
      // on the knight: watch him, and see it close on you from the corner of your eye
      v.set(p.pos.x, p.pos.y + 1.05, p.pos.z).project(G.camera);
      const away = v.z > 1, x = away ? 0.5 : Math.min(0.8, Math.max(0.3, v.x * 0.5 + 0.5)), y = away ? 0.7 : Math.min(0.78, Math.max(0.3, 0.5 - v.y * 0.5));
      ring.style.transform = `translate(${(x * innerWidth).toFixed(1)}px,${(y * innerHeight).toFixed(1)}px)`;
    }
    drawn = shown;
    if (!!shown !== ringOn) { ringOn = !!shown; ring.classList.toggle('on', ringOn); }
  }

  // ---------- switches: number keys, or the pad's cross ----------
  function onKey(code) {
    if (!mine() || G.paused) return;
    const m = /^(?:Digit|Numpad)([1-5])$/.exec(code);
    if (m) return touch(m[1] - 1, 1, true);
    if (code === 'KeyH' || code === 'BACK') { if (G.tutorial?.listOpen) G.tutorial.giveWay(); else tucked = !tucked; return; }
    if (code === 'LEFT' || code === 'RIGHT') return touch(sel, code === 'LEFT' ? -1 : 1);
    if (code === 'UP' || code === 'DOWN') { G.tutorial?.giveWay?.(); sel = (sel + (code === 'UP' ? rows.length - 1 : 1)) % rows.length; quietT = 0; tucked = false; paint(); G.bus.emit('ui:move'); }
  }
  // a key the player has given to the fight belongs to the fight
  const taken = (inp, code) => Object.values(inp.bindings || {}).some((b) => b.kb?.includes(code) || b.pad?.includes(code));
  import('../input.js').then((m) => m.input.on('any', (device, code) => { if (!taken(m.input, code)) onKey(code); })).catch(() => addEventListener('keydown', (e) => { if (!e.repeat) onKey(e.code); }));
  const padShown = () => (G.input?.device || '') === 'pad';

  // every move on one page, from the pause menu
  let asked = false;
  function offer() {
    if (asked || !G.pause?.addItem) return;
    asked = true;
    G.pause.addItem({ label: 'What he can do', note: 'Every move he has, and how well you know it. Choose one and he repeats it.', when: () => !!G.practice,
      onSelect: () => openLessons(G, { book, learned, now: opt.drill, choose(id) { G.setPaused(false); learn(id); paint(); } }) });
  }

  function apply(active) {
    on = active;
    G.speed = 1;
    if (G.combat) G.combat.godStamina = false;
    if (!on) { opt.drill = null; opt.speed = 0; if (G.boss) G.boss.only = null; strip.classList.remove('on'); coach.classList.remove('on'); ring.classList.remove('on'); ringOn = false; flash.classList.remove('on'); }
  }

  return {
    get on() { return on; },
    get options() { return opt; },
    book, drill, phase, learn,
    reset() {
      offer(); apply(!!G.practice);
      pending = null; contact = null; lastMove = null; toEnd = false; later = null; refill = 0; sinceHurt = 9; deaths = 0; quietT = 0;
      press.dodge = press.guard = swingT = drinkT = -9;
      opt.drill = null; if (G.boss) G.boss.only = null;
      paint();
    },
    state(now) {
      if (now === 'title') apply(false);
      if (now !== 'fight') { coach.classList.remove('on'); }
    },
    fixed(dt) {
      if (!on || G.state !== 'fight') return;
      const inp = G.input, p = G.player, b = G.boss;
      for (const a of WATCHED) if (inp?.pressed?.(a)) {
        press[a] = G.time;
        if (pending && G.time - pending.t < 0.45) { const late = G.time - pending.t; verdict(`${far(late)}late: ${ms(late)} after it hit you.`, false, pending.id); pending = null; }
      }
      if (pending && G.time - pending.t > 0.45) {
        const { id, steel, ring: closes } = pending; pending = null;      // what he throws has no ring to wait for
        verdict('You stood still. ' + (closes ? (steel ? 'Roll, or turn it aside, when the ring lights up.' : 'Roll when the ring lights up.') : steel ? 'Strike it back, or step aside.' : 'Step aside, or roll.'), false, id);
      }

      if (!p) return;
      // health comes back: at once after a saved death, else after a while without a hit
      sinceHurt += dt;
      if (sinceHurt > (TUNING.practice?.refillTime ?? 2.5)) refill = 1;
      if (refill && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * dt / 0.9); else refill = 0;
      p.flasks = Math.max(p.flasks || 0, 1);
      // while he repeats one move his own health holds still, so the lesson never ends by accident
      if (opt.drill && b && b.hp > 0) {
        if (b.hp < drillHp) b.hp = drillHp;
        idleT = b.move || b.staggered || G.phase2?.active ? 0 : idleT + dt;
        const far = Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z), reach = (answerFor(G, opt.drill).row?.start?.range || [0, 6])[1] + 0.8;
        if (idleT > 1.5 && far <= reach) { idleT = 0; b.force?.(opt.drill); }
      }
    },
    update() {
      if (!on) return;
      const live = G.state === 'fight' && !G.phase2?.active && !G.boss?.inSack && !G.cineui?.cardOn;      // cinematics and his name card own the whole screen
      G.speed = G.state === 'fight' ? SPEEDS[opt.speed] : 1;
      if (G.combat) G.combat.godStamina = opt.breath;
      const dt = G.paused ? 0 : G.rdt;
      quietT += dt;
      const look = 'practice-strip' + (live && !G.paused ? ' on' : '') + (quietT > 9 ? ' quiet' : '') + (tucked ? ' tucked' : '') + (G.tutorial?.listOpen ? ' folded' : '') + (padShown() ? ' practice-pad' : '');
      if (strip.className !== look) strip.className = look;
      if (G.frame % 20 === 0) paint();
      if (!live && !G.paused) { coachT = Math.min(coachT, 0.01); verdictT = Math.min(verdictT, 0.01); }
      if (coachT > 0 && (coachT -= dt) <= 0) coach.classList.remove('on');
      if (verdictT > 0 && (verdictT -= dt) <= 0) cVerdict.classList.remove('on');
      if (flashT > 0 && (flashT -= dt) <= 0) flash.classList.remove('on');
    },
    late() { if (on) drawRing(); },
  };
}
