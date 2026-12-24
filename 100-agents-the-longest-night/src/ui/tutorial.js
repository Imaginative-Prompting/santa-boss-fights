// @module key=tutorial order=83
// Teaches the fight without stopping it. He keeps a list, and so do you: the first time you play, a short list of
// things to try stands at the left, and crosses itself off as you do them. After that you only ever see one line,
// at the moment it helps: the right button for the device in your hands, gone as soon as you have done it.
// It also remembers which of his moves keeps killing you, and tells you what beats it the next time he starts it.
//
// For other modules:  const p = G.tutorial.prompt('attack', 'Struggle!', { time: 6 });  p.close(true)
import { layer, css } from './ui.js';
import { glyph } from './glyphs.js';
import { answerFor } from './answers.js';

const STORE = 'longest-night-tutorial';

css('tutorial', `
.tut-list{position:absolute;left:calc(var(--u)*64);top:calc(var(--u)*214);width:calc(var(--u)*400);color:#e9dfc6;opacity:0;transform:translateX(calc(var(--u)*-22));
  transition:opacity .5s,transform .5s;pointer-events:none;text-shadow:0 0 calc(var(--u)*6) #05070d,0 calc(var(--u)*1) calc(var(--u)*2) #05070d}
.tut-list::before{content:'';position:absolute;inset:calc(var(--u)*-24) calc(var(--u)*-50) calc(var(--u)*-30) calc(var(--u)*-64);z-index:-1;background:radial-gradient(closest-side,rgba(5,7,13,.58),rgba(5,7,13,.32) 55%,rgba(5,7,13,0))}
.tut-list.on{opacity:1;transform:none}
.tut-list.low{top:calc(var(--u)*292)}
.tut-head{font-family:var(--font-caps,var(--font-text));font-size:calc(var(--u)*28);letter-spacing:.06em;color:var(--gold-hi,#ffd9a0);line-height:1;margin-bottom:calc(var(--u)*12)}
.tut-row{position:relative;display:flex;align-items:center;width:max-content;height:calc(var(--u)*41);font-family:var(--font-text);font-size:calc(var(--u)*23);white-space:nowrap;overflow:visible}
.tut-key{display:inline-flex;align-items:center;min-width:calc(var(--u)*100);margin-right:calc(var(--u)*13);font-size:calc(var(--u)*21)}
.tut-row::after{content:'';position:absolute;left:calc(var(--u)*-6);right:calc(var(--u)*-10);top:52%;height:calc(var(--u)*2.6);border-radius:50%;background:var(--gold-lt,#e2b65a);transform:scaleX(0) rotate(-1deg);transform-origin:0 50%}
.tut-row.done{opacity:0;height:0;transition:opacity .5s .5s,height .35s 1.1s}
.tut-row.done::after{transform:scaleX(1) rotate(-1deg);transition:transform .32s cubic-bezier(.3,.1,.2,1)}
.tut-row.gone{display:none}

.tut-hint{position:absolute;left:calc(var(--u)*64);top:calc(100% - var(--u)*292);max-width:calc(var(--u)*760);display:flex;align-items:center;white-space:nowrap;pointer-events:none;opacity:0;transform:translateY(calc(var(--u)*10));
  transition:opacity .2s,transform .25s;font-family:var(--font-text);font-size:calc(var(--u)*27);color:#f0e6cd;text-shadow:0 0 calc(var(--u)*7) #05070d,0 0 calc(var(--u)*18) #05070d,0 calc(var(--u)*1) calc(var(--u)*2) #05070d}
.tut-hint::before{content:'';position:absolute;inset:calc(var(--u)*-22) calc(var(--u)*-70) calc(var(--u)*-22) calc(var(--u)*-64);z-index:-1;background:radial-gradient(closest-side,rgba(5,7,13,.6),rgba(5,7,13,.34) 55%,rgba(5,7,13,0))}
.tut-hint.on{opacity:1;transform:none}
.tut-hint .tut-key{min-width:0;font-size:calc(var(--u)*27);margin-right:calc(var(--u)*14);animation:tut-tap 1.1s ease-in-out infinite}
.tut-hint.ok{color:var(--gold-hi,#ffd9a0)} .tut-hint.ok .tut-key{animation:none}
.tut-hint b{font-weight:400;font-family:var(--font-caps,var(--font-text));letter-spacing:.05em;color:var(--gold-hi,#ffd9a0);margin-right:calc(var(--u)*10)}
.tut-hint.red b{color:#ff8d78}
@keyframes tut-tap{0%,60%,100%{transform:none}30%{transform:scale(1.13)}}
`);

const div = (cls, parent) => { const d = document.createElement('div'); d.className = cls; parent?.append(d); return d; };

export default function create(G) {
  const root = layer('prompts');
  let mem = {}; try { mem = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch {}
  const did = mem.did || (mem.did = {}), seen = mem.seen || (mem.seen = {});
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(mem)); } catch {} };

  // ---------- your list ----------
  const list = div('tut-list', root);
  div('tut-head', list).textContent = 'Your list';
  const ITEMS = [
    ['move', 'move', 'Walk'],
    ['attack', 'attack', 'Swing when he has finished'],
    ['dodge', 'dodge', 'Roll through the blow, not away'],
    ['guard', 'guard', 'Just before it lands: turn it aside'],
    ['heavy', 'heavy', 'Heavy swing: hold it for more'],
    ['heal', 'heal', 'Drink, when he cannot reach you'],
    ['sprint', 'sprint', 'Hold to run'],
  ].map(([id, action, label]) => {
    const r = div('tut-row', list), k = div('tut-key', r);
    k.append(glyph(action)); r.append(label);
    return { id, r, done: false };
  });
  let listOn = false, walked = 0, px = 0, pz = 0, fightT = 0, goneT = 0;
  function cross(id) {
    const it = ITEMS.find((x) => x.id === id);
    if (!it || it.done) return;
    it.done = true; it.r.classList.add('done');
    if (!did[id]) { did[id] = 1; save(); }
    if (listOn) { G.bus.emit('tutorial:crossed', { id }); if (ITEMS.every((x) => x.done)) goneT = 1.6; }
  }
  const openItems = () => ITEMS.some((x) => !did[x.id]);

  // ---------- one line, when it helps ----------
  const hint = div('tut-hint', root), hKey = div('tut-key', hint), hText = document.createElement('span');
  hint.append(hText);
  let cur = null, outT = 0, coolT = 0;
  let waiting = null;                          // his name card is on the screen: the line comes after it
  function show(o) {                           // {id, action, name, text, red, time, live(), done(), rank}
    if (G.cineui?.cardOn) { if (!waiting || (waiting.rank || 0) <= (o.rank || 0)) waiting = o; return o; }
    if (cur && (cur.rank || 0) >= (o.rank || 0) && cur.id !== o.id) return null;
    cur = Object.assign(o, { t: 0, time: o.time ?? 5 });
    hKey.replaceChildren(); if (o.action) hKey.append(glyph(o.action)); hKey.style.display = o.action ? '' : 'none';
    hText.replaceChildren(); if (o.name) { const b = document.createElement('b'); b.textContent = o.name; hText.append(b); }
    hText.append(/[.!?…]$/.test(o.text) || o.text.split(' ').length <= 3 ? o.text : o.text + '.');      // a sentence ends like one, 'Bow to him' stays a label
    hint.className = 'tut-hint on' + (o.red ? ' red' : ''); outT = 0;
    if (o.id) { seen[o.id] = (seen[o.id] || 0) + 1; save(); }
    return cur;
  }
  function close(ok) {
    if (!cur) return;
    const next = !ok && cur.next;
    if (ok) { hint.classList.add('ok'); outT = 0.45; } else { hint.classList.remove('on'); }
    cur = null; coolT = 0.8;
    if (next && G.state === 'fight') show(next);
  }

  // ---------- what is going on ----------
  const kills = {}, told = {};
  let started = null, worst = null;            // the last move he began; the one that has beaten you four times
  let tired = 0, tiredT = 0, unlockedT = 0, knee = false, lastHurt = null;
  const inFight = () => G.state === 'fight' && !G.paused;
  G.bus.on('player:attack', (e) => { cross(/heavy|charge/i.test(e?.id || '') ? 'heavy' : 'attack'); if (cur?.id === 'knee') close(true); });
  G.bus.on('bell:rung', (e) => { if (e?.by === 'player') { seen.bell = seen.bell || 1; if (cur?.id === 'bell') close(true); } });
  G.bus.on('player:roll', () => { cross('dodge'); if (cur?.id === 'red' || cur?.killer) close(true); });
  // the heart of the night, said out loud once: what he writes can be struck out again
  const canStop = (key) => { const h = G.list?.HABITS; return !h || !!h[key]?.tags?.length; };      // a habit, not something that has happened once
  G.bus.on('list:entry', (e) => { if (e.good === false && G.state === 'fight' && !seen.list && canStop(e.key)) show({ id: 'list', text: 'He writes down what you do too often, and learns to answer it.', time: 5, rank: 2, next: { text: 'Stop doing it, and he strikes it out.', time: 4, rank: 0 } }); });
  G.bus.on('player:deflect', (e) => {
    if (cur?.id === 'gold' || cur?.killer) close(true);
    if (e?.clash) return;                      // done with the sword, not with the guard
    cross('guard'); did.deflect = 1; did.turned = (did.turned || 0) + 1; save();
    if (did.turned === 4) G.after?.(1.4, () => once('clash', 1, { action: 'heavy', text: 'A heavy swing thrown into a gold blow stops it too', time: 4, rank: 1 }));
  });
  G.bus.on('player:healstart', () => { cross('heal'); if (cur?.id === 'drink') close(true); });
  G.bus.on('player:hurt', (e) => { lastHurt = e.moveId; });
  const once = (id, max, o) => { if (inFight() && !did[id] && (seen[id] || 0) < max) show({ id, ...o }); };
  const learnt = (id) => () => { did[id] = 1; save(); if (cur?.id === id) close(true); };
  G.bus.on('gift:returned', learnt('gift'));
  G.bus.on('player:tech', learnt('tech'));
  G.bus.on('player:clash', learnt('clash'));
  G.bus.on('column:trap', learnt('column'));
  G.bus.on('column:crack', () => once('column', 1, { text: 'It split. Stand before it, and make him strike again', time: 4.5, rank: 1 }));
  G.bus.on('player:hurt', (e) => { if (e.weight === 'launch' && !e.dead) once('tech', 2, { action: 'dodge', text: 'Press it as you land, and you roll out of the fall', time: 2.2, rank: 2 }); });
  G.bus.on('pond:break', learnt('pond'));
  G.bus.on('pond:crack', () => once('pond', 1, { text: 'The ice is giving. Keep him on it', time: 4, rank: 1 }));
  G.bus.on('player:exhausted', () => {
    if (G.time - tiredT > 12) tired = 0;
    tiredT = G.time;
    if (++tired >= 2 && inFight() && !G.practice && (seen.tired || 0) < 2) { tired = 0; show({ id: 'tired', text: 'Out of breath. Leave some for the roll', time: 3, rank: 1 }); }
  });
  // counted under the move you saw him start: the sack's inside and everything thrown belong to it
  G.bus.on('player:death', (e) => {
    let id = e.moveId || lastHurt;
    if (!id || !answerFor(G, id).row || /^grab_/.test(id)) id = started || id;
    if (id) { kills[id] = (kills[id] || 0) + 1; if (kills[id] === 4) worst = id; }
  });
  G.bus.on('boss:stagger', () => { knee = true; if (inFight() && (seen.knee || 0) < 3) show({ id: 'knee', action: 'attack', text: 'He is down. Go to him and take it', time: 4, rank: 3 }); });
  G.bus.on('offering:placed', () => { did.offering = 1; save(); if (cur?.id === 'offering') close(true); });
  G.bus.on('boss:recovered', () => { knee = false; if (cur?.id === 'knee') close(false); });
  G.bus.on('boss:move', (e) => {
    if (!/^grab_|_stuck|_lost|_torn/.test(e.id)) started = e.id;
    if (e.id === 'pj_gifts' && !did.gift) G.after?.(1.9, () => once('gift', 3, { action: 'attack', name: 'Gold present', text: 'strike it, send it back', time: 4, rank: 1 }));
    if (!inFight() || G.practice) return;       // in practice the coach says all this, and more
    const a = answerFor(G, e.id);
    // he keeps killing you with this one
    if (a.how && (kills[e.id] || 0) >= 2 && (told[e.id] || 0) < 3) {
      told[e.id] = (told[e.id] || 0) + 1;
      return void show({ killer: true, name: a.name, text: a.how, red: !a.deflect, time: 3.4, rank: 2 });
    }
    if (!a.row?.hits?.length) return;
    if (a.deflect && !did.deflect && (seen.gold || 0) < 3 && G.stats.rolls + G.stats.hitsTaken > 1) show({ id: 'gold', action: 'guard', name: 'Gold star', text: 'turn it aside, just before it lands', time: 3, rank: 1 });
    else if (!a.deflect && (seen.red || 0) < 2) show({ id: 'red', action: 'dodge', red: true, name: 'Red cross', text: 'it cannot be turned aside. Roll', time: 3, rank: 1 });
  });

  function look(dt) {
    const p = G.player, b = G.boss;
    if (!p?.pos) return;
    const step = Math.hypot(p.pos.x - px, p.pos.z - pz); px = p.pos.x; pz = p.pos.z;
    if (step < 1) walked += step;
    if (walked > 2.5) cross('move');
    if (G.input?.held?.('sprint') && step > 0.02) cross('sprint');
    if (cur || coolT > 0) return;
    // the same move, for the fourth time: there is a place to learn it
    if (worst && !G.practice && fightT > 1.6) { const name = answerFor(G, worst).name; worst = null; return void show({ name, text: 'again. In practice he repeats it, as slowly as you like', time: 5, rank: 1 }); }
    // health low, a cup left, and he is not swinging at you
    const far = b?.pos ? Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z) : 99;
    const safe = !b?.move || b.move.stage === 'recover' || far > 8;
    if (!G.practice && p.hp > 0 && p.hp < p.maxHp * 0.45 && p.flasks > 0 && safe && (seen.drink || 0) < 4 && G.stats.heals === 0) return void show({ id: 'drink', action: 'heal', text: 'Drink, now that he is busy', time: 3, rank: 1 });
    // he is bowed over a sack that sticks in the snow
    if (b?.sackOpen && far < 7 && !seen.sack) return void show({ id: 'sack', action: 'attack', text: 'The sack is stuck. Cut it, and there may be a cup in it for you', time: 4, rank: 1 });
    // the cup that can be left out for him: told once, after he has won for the first time
    if (!G.practice && G.offering && !did.offering && G.attempt > 1 && fightT > 6 && far > 6 && !b?.move && G.offering.can?.() && (seen.offering || 0) < 2) return void show({ id: 'offering', action: 'interact', text: 'Leave your cup in the snow, for him', time: 4, rank: 0 });
    // one of the low bells, close enough for the sword: told once
    if (!seen.bell && fightT > 8 && far > 5 && !b?.move) {
      const bell = (G.bells?.low || []).find((l) => !l.rung && l.pos && Math.hypot(p.pos.x - l.pos.x, p.pos.z - l.pos.z) < 3.4);
      if (bell) return void show({ id: 'bell', action: 'attack', text: 'This bell hangs within reach of your sword', time: 4.5, rank: 0 });
    }
    // walking about without looking at him
    const locked = G.cam?.locked ?? p.locked;
    unlockedT = locked === false ? unlockedT + dt : 0;
    if (unlockedT > 5 && (seen.lock || 0) < 2) { unlockedT = 0; show({ id: 'lock', action: 'lock', text: 'Keep your eyes on him', time: 4, live: () => (G.cam?.locked ?? p.locked) === false, rank: 0 }); }
  }

  let hidden = false;
  let passed = false;                          // the player went on to something else: the list gives way
  return {
    did, kills,
    /** true from before it fades in until it has gone, so whoever shares its place can make room first */
    get listOpen() { return listOn || (!passed && fightT <= 0.8 && openItems()); },
    giveWay() { passed = true; },
    /** Any module may ask for a button: prompt('attack', 'Struggle!', { time, name, red }) -> { close(ok) } */
    prompt(action, text, o = {}) { const mine = show({ action, text, rank: 5, time: 6, ...o }); return { close(ok) { if (!mine) return; if (waiting === mine) waiting = null; else if (cur === mine) close(ok); } }; },
    forget() { for (const k in did) delete did[k]; for (const k in seen) delete seen[k]; save(); },
    reset() {
      passed = false; waiting = null; if (cur) cur.next = null;
      close(false); hint.classList.remove('on'); knee = false; tired = 0; unlockedT = 0; walked = 0; fightT = 0; coolT = 0;
      if (G.player?.pos) { px = G.player.pos.x; pz = G.player.pos.z; }
      for (const it of ITEMS) { it.done = !!did[it.id]; it.r.className = 'tut-row' + (it.done ? ' gone' : ''); }
      goneT = 0; listOn = false; list.classList.remove('on');
      list.classList.toggle('low', !!G.practice);
    },
    state(now) { if (now !== 'fight') { waiting = null; if (cur) cur.next = null; close(false); list.classList.remove('on'); listOn = false; } },
    update() {
      const dt = G.paused ? 0 : G.rdt, fight = G.state === 'fight' && !G.phase2?.active && !G.boss?.inSack;
      if (fight && !G.paused) {
        const card = !!G.cineui?.cardOn;         // his name comes first, alone
        if (!card) fightT += dt;
        look(dt);
        // the first tries get the whole list, later ones only a short look at what is still open
        const wants = !card && (!passed && openItems() && fightT > 0.8 && fightT < (G.attempt <= 1 ? 70 : 12) || goneT > 0);
        if (wants !== listOn) { listOn = wants; list.classList.toggle('on', wants); }
        if (goneT > 0 && (goneT -= dt) <= 0) goneT = 0;
      } else if (!fight && listOn) { listOn = false; list.classList.remove('on'); if (cur && (cur.rank || 0) < 5) { cur.next = null; close(false); } }
      if (hidden !== !!G.paused) { hidden = !!G.paused; list.style.visibility = hint.style.visibility = hidden ? 'hidden' : ''; }
      if (coolT > 0) coolT -= dt;
      if (waiting && !G.cineui?.cardOn) { const w = waiting; waiting = null; if (!w.live || w.live()) show(w); }
      if (cur) { cur.t += dt; if (cur.t > cur.time || (cur.live && !cur.live())) close(false); }
      if (outT > 0 && (outT -= dt) <= 0 && !cur) hint.classList.remove('on', 'ok');
    },
  };
}
