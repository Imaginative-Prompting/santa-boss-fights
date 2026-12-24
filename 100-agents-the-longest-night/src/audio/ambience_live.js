// @module key=ambSound order=54
// The place answers. Wind you can hear is the wind you can see (world/wind.js); a heavy blow makes the ice groan, the garlands ring,
// the windows rattle and the roofs let go of their snow; and the small folk behind the windows watch every single thing you do.
//
//   bus 'crowd' {kind:'gasp'|'ooh'|'fear'|'giggle'|'shush'|'cheer', power}   is sent at the moment a crowd sound starts (elves move on it)
//   G.ambSound.crowd(kind, power, {delay, cd, force})      G.ambSound.whisper(level, seconds)      G.ambSound.answer(pos, power)
import { wind } from '../world/wind.js';
import { TREE, FACADE, COLUMNS, BELL, POND } from '../world/layout.js';

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const at = (x, y, z) => ({ x, y, z });
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

// how present each voice of the night is, by scene
const SCENES = {
  title: { wind: 0.95, candles: 0.8, fire: 0, workshop: 1, whispers: 0.22, far: 1 },
  intro: { wind: 1, candles: 0.9, fire: 0, workshop: 0.9, whispers: 0.4, far: 0 },
  p1:    { wind: 1.1, candles: 0.8, fire: 0, workshop: 0, whispers: 0.2, far: 0.55 },
  trans: { wind: 0.8, candles: 0.7, fire: 0, workshop: 0, whispers: 0, far: 0 },
  p2:    { wind: 0.85, candles: 0, fire: 0.5, workshop: 0, whispers: 0.06, far: 0.3 },
  dead:  { wind: 0.85, candles: 0.45, fire: 0, workshop: 0, whispers: 0.4, far: 0.35 },
  won:   { wind: 0.4, candles: 0.25, fire: 0, workshop: 0, whispers: 0, far: 0 },
};

export default function create(G) {
  const on = (n, f) => G.bus.on(n, (e) => f(e || {}));
  const play = (name, o) => G.audio?.play?.(name, o);
  const loops = {}, level = { wind: 0, candles: 0, fire: 0, workshop: 0, whispers: 0 };
  const cool = {};
  let scene = 'title', sceneT = 0, tick = 0, clock = 0;
  let hush = 0, hushLeft = 0, hushLen = 0, quiet = 0, swell = 0, swellTo = 0, swellLeft = 0, dawn = false, robinIn = 0, cheered = false, noticed = false, blaze = 0, tender = 0, still = 0, inside = 0, sacked = false, snuffed = false;
  let sleigh = null, sleighT = 0, sleighDir = 1;
  const sleighPos = at(0, 60, 0);
  const next = { howl: 9, deer: 21, bell: 14, sleigh: 26, creak: 6 };

  const hook = (c) => at(c.hook[0], c.hook[1], c.hook[2]);
  const ready = (key, sec) => { if ((cool[key] ?? -99) > clock) return false; cool[key] = clock + sec; return true; };
  const nearest = (p) => { let b = COLUMNS[0], d = 1e9; for (const c of COLUMNS) { const k = Math.hypot(c.x - p.x, c.z - p.z); if (k < d && !c.broken) { d = k; b = c; } } return [b, d]; };

  // ---------------------------------------------------------------- the small folk at the windows
  const nerve = () => { const c = G.elves?.courage; return typeof c === 'number' && c >= 0 ? clamp(c) : 0.55; };
  const LEFT = at(-15, 9, FACADE.z + 2), RIGHT = at(15, 11, FACADE.z + 2);
  function crowd(kind, power = 0.8, { delay = 0.1, cd = 3, force = false } = {}) {
    if (force ? clock - (cool.last ?? -99) < 0.65 : (cool.crowd ?? -99) > clock) return false;    // great moments may interrupt, but never pile up
    if (!force && quiet > 0 && (kind === 'ooh' || kind === 'giggle')) return false;                  // he is speaking: they would not dare
    if (!force && !ready('crowd.' + kind, cd)) return false;
    cool.last = clock; cool.crowd = clock + (force ? 1.6 : 2.6);
    const brave = nerve(), g = clamp(power * (0.6 + 0.6 * brave), 0, 1.3);
    if (kind === 'cheer') play('crowd.cheer', { gain: g, delay });
    else {
      // the ones behind the kerb nearest to you come first: fight at the edge and they gasp right at your back. The windows answer.
      const p = G.player?.pos, a = (p ? Math.atan2(p.x, p.z) : 0) + rnd(-0.45, 0.45);
      play('crowd.' + kind, { pos: at(Math.sin(a) * 26.5, 1, Math.cos(a) * 26.5), near: 15, gain: g, delay, gap: -1 });
      if (brave > 0.3 || force) play('crowd.' + kind, { pos: rnd() < 0.5 ? LEFT : RIGHT, near: 48, gain: g * 0.8, delay: delay + rnd(0.05, 0.13), gap: -1 });
    }
    G.bus.emit('crowd', { kind, power: g, delay });
    return true;
  }
  // the more courage they have, the more of them there are, and the louder (world/elves.js)
  const whisper = (to, sec) => { swellTo = Math.max(swellTo, to); swellLeft = Math.max(swellLeft, sec); };

  const life = () => { const p = G.player; return p && p.maxHp ? p.hp / p.maxHp : 1; };
  on('player:hurt', (e) => {
    if (e.dead) return;
    const share = (e.dmg || 0) / (G.player?.maxHp || 100);
    if (life() < 0.28) crowd('fear', 0.75 + share, { delay: 0.22, cd: 5 });
    else if (share > 0.2 || e.heavy) crowd('gasp', 0.6 + share, { delay: 0.12, cd: 3 });
  });
  on('player:perfect', () => crowd('ooh', 0.7, { delay: 0.16, cd: 7 }));
  on('player:deflect', (e) => {
    const n = e.chain || 0;
    if (n >= 20 && n % 10 === 0) crowd('cheer', 0.75, { delay: 0.2, force: true });
    else if (n >= 3) crowd('ooh', 0.45 + 0.08 * Math.min(7, n), { delay: 0.18, cd: 6 });
  });
  on('player:graze', () => { if (rnd() < 0.4) crowd('gasp', 0.4, { delay: 0.05, cd: 9 }); });
  on('player:noflask', () => crowd('giggle', 0.9, { delay: 0.35, cd: 6 }));
  on('player:whiff', () => { if (rnd() < 0.12) crowd('giggle', 0.6, { delay: 0.3, cd: 16 }); });
  on('player:exhausted', () => { if (rnd() < 0.35) crowd('giggle', 0.55, { delay: 0.3, cd: 14 }); });
  on('break', (e) => { if (e.kind !== 'ice' && rnd() < 0.15) crowd('giggle', 0.5, { delay: 0.4, cd: 20 }); });   // snowmen, crates: somebody always laughs
  on('boss:stagger', () => crowd('gasp', 1, { delay: 0.1, force: true }));
  on('boss:riposte', () => crowd('ooh', 1.1, { delay: 0.25, cd: 2, force: true }));
  // you fight well: more of them dare to come out, and you hear it before you see it
  on('elves:brave', (e) => { const l = e.level || 1; G.after?.(2.6, () => { if (G.state !== 'fight') return; if (l >= 3) crowd('cheer', 0.55, { delay: 0.3, force: true }); else crowd('ooh', 0.55 + 0.2 * l, { delay: 0.3 }); }); });
  on('elves:gift', (e) => { if (e.stage === 'thrown') play('crowd.hey', { pos: at(e.pos.x, e.pos.y, e.pos.z), near: 17, gain: 1 }); else if (e.stage === 'taken') crowd('ooh', 0.7, { delay: 0.2, force: true }); });
  on('player:death', () => crowd('fear', 0.95, { delay: 0.55, force: true }));
  // he writes: they shush each other, then the news runs from window to window
  on('list:entry', (e) => {
    if (e.quiet || G.state !== 'fight') return;
    if (e.good) crowd('ooh', 0.5, { delay: 0.9, cd: 8 });
    else { crowd('shush', 0.8, { delay: 0.1, cd: 9 }); whisper(1, 3.2); }
  });
  on('list:remember', () => whisper(1.2, 4.5));
  on('boss:say', (e) => { quiet = Math.max(quiet, (e.dur || 2) + 0.2); });   // nobody whispers while he speaks

  // ---------------------------------------------------------------- a blow lands, the world answers
  function answer(pos, power = 0.6) {
    const p = clamp(power, 0, 1.5), o = pos || G.boss?.pos; if (!o || p < 0.3) return;
    const [c, d] = nearest(o);
    if (ready('garland', 1.5)) play('amb.garland', { pos: hook(c), near: 11, gain: clamp(1.15 * p * (1 - d / 45), 0.15, 1), delay: 0.03 + d / 343 });
    if (p > 0.5 && ready('chain', 5)) play('amb.chain', { pos: at(BELL.x, BELL.h - 2, BELL.z), near: 13, gain: 0.7 * p, delay: 0.1 });
    if (p > 0.55) {
      const onIce = Math.hypot(o.x - POND.x, o.z - POND.z) < POND.r + 3;
      if (ready('ice', onIce ? 2.4 : 8)) play(onIce || rnd() < 0.4 ? 'amb.ice.crack' : 'amb.ice.groan', { pos: at(POND.x, 0, POND.z), near: 13, gain: onIce ? 1 : 0.6, delay: 0.06 });
    }
    if (p > 0.7 && ready('glass', 7)) play('amb.glass', { pos: at(rnd(-14, 14), 9, FACADE.z), near: 28, gain: 0.75, delay: Math.max(0.05, (o.z - FACADE.z) / 343) });
    if (p > 0.75 && ready('slide', 12)) snowSlide(0.35 + rnd(0.5));
  }
  // a roof lets go: you hear it slide, and the snow really comes down in front of the cathedral
  function snowSlide(delay) {
    const x = (rnd() < 0.5 ? -1 : 1) * rnd(9, 22), top = at(x, 15, FACADE.z + 2), low = at(x, 1.2, FACADE.z + 4);
    play('amb.snowslide', { pos: at(x, 8, FACADE.z + 3), near: 26, gain: 0.85, delay });
    if (!G.after) return;
    G.after(delay + 0.45, () => G.fx?.burst?.('snow', top, { n: 26, speed: 1.6, size: 1.4, life: 1.6 }));
    G.after(delay + 1.3, () => G.fx?.burst?.('snow', low, { n: 44, speed: 3.6, size: 1.7, life: 1.5 }));
  }
  on('impact', (e) => answer(e.pos, e.power ?? 0.6));

  on('wind:gust', (e) => {
    const p = e.power || 0.5, me = G.player?.pos || at(0, 0, 12);
    if (rnd() < 0.55 && ready('creak', 7)) play('amb.creak', { pos: rnd() < 0.5 ? at(BELL.x, BELL.h, BELL.z) : at(TREE.x, 10, TREE.z), near: 20, gain: 0.45 + 0.5 * p, delay: rnd(0.3, 1.1) });
    if (rnd() < 0.7 && ready('garland', 3)) play('amb.garland', { pos: hook(nearest(me)[0]), near: 10, gain: 0.25 + 0.4 * p, delay: rnd(0.3, 0.9) });
    if (rnd() < 0.4 && ready('chain', 8)) play('amb.chain', { pos: at(BELL.x, BELL.h - 2, BELL.z), near: 14, gain: 0.3 + 0.4 * p, delay: rnd(0.2, 1) });
  });
  // before his heaviest blows the air holds its breath: the fairest warning there is
  on('wind:hush', (e) => {
    hushLen = e.dur || 0.8; hushLeft = Math.max(hushLeft, hushLen);
    // the orchestra leans back with the wind, or nobody would hear it stop. A red star ducks at the same moment and would cancel this: wait it out.
    if (G.state === 'fight' && hushLen >= 0.8) G.after?.(0.42, () => { if (G.state === 'fight' && hushLeft > 0.15) G.audio?.duck?.('music', -4.5, 0.2, Math.max(0.1, hushLeft - 0.15), 0.35); });
  });

  // ---------------------------------------------------------------- the great moments
  on('cine:intro', (e) => { if (e.beat === 'stop') { noticed = true; quiet = Math.max(quiet, 2.6); } });
  on('p2:dark', () => { hushLeft = 2.6; hushLen = 0; level.candles = 0; snuffed = true; quiet = Math.max(quiet, 3); });
  on('p2:ignite', () => { scene = 'p2'; sceneT = 0; });
  on('p2:antlers', () => crowd('gasp', 1, { delay: 0.2, force: true }));
  on('p2:roar', () => { hushLeft = 0; answer(G.boss?.pos, 1.5); play('amb.ice.crack', { gain: 0.8, delay: 0.25 }); crowd('fear', 1.2, { delay: 0.7, force: true }); });
  on('boss:phase', (e) => { if (e.n === 2) { scene = 'p2'; sceneT = 0; } });
  const morning = () => {
    if (dawn) return; dawn = true; robinIn = 3.4;
    [[0, 0.1, 0.45], [-11, 0.7, 0.5], [12, 1.0, 0.5], [-22, 1.7, 0.55], [23, 2.0, 0.55]].forEach(([x, delay, gain], i) => play('crowd.ooh', { pos: at(x, 10, FACADE.z + 2), near: 40, gain, delay, rate: 0.94 + 0.05 * i, gap: -1 }));
  };
  on('kill:dawn', morning);
  // nobody cheers. An old man has laid down his list: all along the front they only breathe out.
  on('won:show', () => {
    morning(); if (cheered) return; cheered = true;
    play('crowd.ooh', { pos: LEFT, near: 48, gain: 0.5, delay: 0.5, rate: 0.9, gap: -1 }); play('crowd.ooh', { pos: RIGHT, near: 48, gain: 0.45, delay: 0.95, rate: 0.96, gap: -1 });
  });

  on('offering:seen', () => { quiet = Math.max(quiet, 4); crowd('shush', 0.7, { delay: 0.3, force: true }); tender = 12; });
  on('offering:drink', () => { tender = 10; quiet = Math.max(quiet, 9); });
  on('offering:done', () => { tender = 0; crowd('ooh', 0.6, { delay: 0.5, force: true }); });
  on('offering:refused', () => { tender = 0; crowd('gasp', 0.5, { delay: 0.2 }); });
  on('offering:betrayed', () => { tender = 0; hushLeft = 0.55; hushLen = 0.7; crowd('gasp', 1.25, { delay: 0.05, force: true }); });
  on('offering:mercy', () => { quiet = Math.max(quiet, 2.5); crowd('ooh', 0.9, { delay: 0.9, force: true }); });
  // you used his own hall against him, or rang his bell: the whole front row leans out
  // THE READING: near the end he unrolls the list and reads your worst habits aloud. The whole place listens.
  on('reading:start', () => { crowd('shush', 0.9, { delay: 0.2, force: true }); quiet = Math.max(quiet, 7); tender = Math.max(tender, 6); });
  on('reading:end', () => { tender = 0; whisper(0.9, 3); });
  on('sack:escape', () => crowd('cheer', 0.6, { delay: 0.3, force: true }));
  for (const n of ['gift:returned', 'bauble:returned', 'star:returned']) on(n, () => crowd('ooh', 0.9, { delay: 0.3, cd: 4 }));
  on('hat:off', () => { if (G.state === 'fight') G.after?.(1.5, () => crowd('giggle', 1.1, { delay: 0, force: true })); });                 // he is only a man
  on('beard:cut', () => { if (G.state === 'fight' && ready('beard', 60)) crowd('giggle', 0.8, { delay: 0.4 }); });     // the first lock is an event, the rest is not
  on('column:break', (e) => answer(e.pos, 1));
  on('column:trap', () => crowd('cheer', 0.8, { delay: 0.55, force: true }));
  on('boss:bow', () => crowd('ooh', 0.5, { delay: 0.5, cd: 5 }));
  on('avalanche', (e) => play('amb.avalanche', { gain: clamp(0.8 * (e.power || 1), 0.2, 1), delay: 1.3 }));   // the peaks are 400 m away
  on('crozier:broken', () => crowd('ooh', 1.15, { delay: 0.3, force: true }));
  on('frozen:break', () => crowd('fear', 0.7, { delay: 0.3, cd: 5 }));                                       // that was you, once
  on('bell:rung', (e) => { if (e.by === 'player' && e.first) crowd('gasp', 0.8, { delay: 0.25, force: true }); });
  on('bell:listen', (e) => { quiet = Math.max(quiet, e.sec || 2); tender = Math.max(tender, e.sec || 2); });
  on('bell:morning', () => { crowd('ooh', 1.1, { delay: 0.8, force: true }); tender = 4; });
  on('bell:all', () => crowd('ooh', 0.9, { delay: 0.4, force: true }));

  // ---------------------------------------------------------------- far away, now and then
  function far(dt, k) {
    if (k <= 0) return;
    for (const n in next) next[n] -= dt * k;
    const side = rnd() < 0.5 ? -1 : 1;
    if (next.howl <= 0) { next.howl = rnd(26, 48); if (scene !== 'p2') play('amb.howl', { pos: at(side * rnd(60, 110), 18, rnd(-60, 60)), near: 90, gain: 0.7 }); }
    if (next.deer <= 0) { next.deer = rnd(28, 52); play('amb.reindeer', { pos: at(side * rnd(50, 90), 6, rnd(-90, -20)), near: 70, gain: scene === 'p2' ? 1 : 0.65 }); }
    if (next.bell <= 0) { next.bell = rnd(45, 75); if (scene === 'title') play('amb.bell', { pos: at(0, 40, FACADE.z), near: 50, gain: 0.75, exact: true }); }
    if (next.creak <= 0) { next.creak = rnd(14, 30); play('amb.creak', { pos: at(TREE.x, 8, TREE.z), near: 18, gain: 0.5 }); }
    if (next.sleigh <= 0 && !sleigh && scene !== 'p2') {
      next.sleigh = rnd(48, 85); sleighT = 0; sleighDir = side;
      const h = G.audio?.loop?.('amb.sleigh', { pos: sleighPos, gain: 0, near: 60 }); sleigh = h || null;
    }
  }
  function flySleigh(dt) {                     // something with bells crosses the sky, long before you meet it
    if (!sleigh) return;
    sleighT += dt; const u = sleighT / 11;
    if (u >= 1 || scene === 'p2' || scene === 'trans') { sleigh.stop(0.6); sleigh = null; return; }
    sleighPos.x = sleighDir * (150 - 300 * u); sleighPos.y = 48 + 22 * Math.sin(Math.PI * u); sleighPos.z = -40 + 30 * u;
    sleigh.set({ pos: sleighPos, gain: 0.95 * Math.pow(Math.sin(Math.PI * u), 1.6), rate: 1.035 - 0.07 * u });
  }

  function startLoops() {
    const L = G.audio?.loop; if (!L || loops.low) return;
    loops.low = L('amb.wind.low', { gain: 0 }); loops.mid = L('amb.wind.mid', { gain: 0 });
    loops.gust = L('amb.wind.gust', { gain: 0 }); loops.sing = L('amb.wind.sing', { gain: 0 });
    loops.candles = L('amb.candles', { gain: 0, pos: at(TREE.x, 7, TREE.z), near: 21 });
    loops.workshop = L('amb.workshop', { gain: 0, pos: at(0, 8, FACADE.z - 4), near: 40 });
    loops.whispers = L('amb.whispers', { gain: 0 }); loops.fire = L('amb.fire', { gain: 0 });
  }

  const setScene = (s) => { if (scene !== s) { scene = s; sceneT = 0; } };
  const api = {
    crowd, whisper, answer, level, get scene() { return scene; }, get hush() { return hush; },
    init() { startLoops(); },
    state(now) {
      if (now === 'title') setScene('title');
      else if (now === 'intro') { setScene('intro'); noticed = false; }
      else if (now === 'fight') setScene((G.boss?.phase || 1) >= 2 ? 'p2' : 'p1');
      else if (now === 'transition') setScene('trans');
      else if (now === 'dead') setScene('dead');
      else if (now === 'won') { setScene('won'); quiet = 4; }
    },
    reset() {
      hush = hushLeft = hushLen = quiet = swell = swellTo = swellLeft = 0; dawn = cheered = noticed = false; robinIn = 0; tender = still = inside = 0; sacked = snuffed = false;
      for (const k in cool) delete cool[k];
      if (sleigh) { sleigh.stop(0.3); sleigh = null; }
      next.howl = rnd(8, 20); next.deer = rnd(18, 34); next.sleigh = rnd(24, 44); next.bell = rnd(9, 16);
      level.fire = 0;
    },
    update() {
      const dt = Math.min(0.1, G.rdt || 0.016); if (G.paused) return;
      clock += dt; sceneT += dt; tick += dt;
      startLoops();
      const S = SCENES[scene];
      // down in the sack: the night is gone, there is only cloth, breath and bells
      const now = !!G.boss?.inSack; if (now && !sacked) crowd('gasp', 1.2, { delay: 0.05, force: true }); sacked = now;
      inside += ((now ? 1 : 0) - inside) * Math.min(1, dt * 7);
      // the air holds its breath, then comes back all at once
      if (hushLeft > 0) { hushLeft -= dt; if (hushLeft <= 0 && hushLen >= 0.6 && (scene === 'p1' || scene === 'p2') && ready('rush', 6)) play('amb.rush', { gain: 0.6 }); }
      hush += ((hushLeft > 0 ? 1 : 0) - hush) * Math.min(1, dt * (hushLeft > 0 ? 9 : 4));
      quiet = Math.max(0, quiet - dt);
      if (swellLeft > 0) { swellLeft -= dt; if (swellLeft <= 0) swellTo = 0; }
      swell += (swellTo - swell) * Math.min(1, dt * (swellTo > swell ? 3.5 : 0.9));

      // hammers: they stop dead when he turns to you, and go back to work a while after you are gone
      const work = scene === 'dead' && sceneT > 2.2 ? 0.8 : noticed ? 0 : S.workshop;
      const ease = (k, to, up, down) => { level[k] += (to - level[k]) * Math.min(1, dt * (to > level[k] ? up : down)); };
      const near = G.fire?.near && G.player?.pos ? clamp(G.fire.near(G.player.pos) || 0) : 0; blaze += (near - blaze) * Math.min(1, dt * 5);
      tender = Math.max(0, tender - dt); still += ((tender > 0 ? 1 : 0) - still) * Math.min(1, dt * 1.4);
      ease('wind', S.wind * (1 - 0.5 * still), 1.2, 1.6); ease('candles', snuffed ? 0 : S.candles * (1 + 0.5 * still), 0.8, 3); ease('fire', S.fire, 0.9, 1.4);
      ease('workshop', work, 0.9, 16);
      ease('whispers', quiet > 0 ? 0 : S.whispers + swell * 0.9 + (life() < 0.3 && scene !== 'won' ? 0.15 : 0), 2.4, quiet > 0 ? 5 : 1.4);

      if (tick > 0.045 && loops.low) {
        tick = 0;
        const w = clamp(wind.level), g = clamp(wind.gust), k = level.wind, q = (1 - 0.9 * hush) * (1 - 0.8 * inside);
        loops.low.set({ gain: k * (0.45 + 0.95 * w) * q, rate: 0.92 + 0.22 * w });
        loops.mid.set({ gain: k * (0.22 + 1.3 * w) * q, rate: 0.88 + 0.34 * w + 0.12 * g });
        loops.gust.set({ gain: k * (0.04 + 1.2 * g * g + 0.7 * Math.max(0, w - 0.35)) * q, rate: 0.9 + 0.2 * g + 0.16 * w });
        loops.sing.set({ gain: k * (0.12 + 1.15 * Math.pow(g, 1.4) + 0.3 * w) * q, rate: 0.995 + 0.012 * g });
        loops.candles.set({ gain: level.candles * (1 - 0.55 * g) * (1 - 0.6 * hush) * (1 - inside) });
        loops.workshop.set({ gain: level.workshop });
        loops.whispers.set({ gain: level.whispers * (0.55 + 0.6 * nerve()) * (1 - 0.95 * hush) * (1 - 0.9 * inside) });
        loops.fire.set({ gain: Math.max(level.fire * (0.55 + 0.3 * w) * (1 - 0.75 * hush), 0) + 0.6 * blaze * (scene === 'won' ? 0.3 : 1), rate: 0.96 + 0.1 * w });
      }
      far(dt, S.far); flySleigh(dt);
      if (dawn && scene === 'won' && (robinIn -= dt) <= 0) { robinIn = rnd(3.2, 7.5); play('amb.robin', { pos: at(rnd(-20, 20), 9, rnd(-24, 4)), near: 24, gain: rnd(0.55, 0.9), exact: true }); }
    },
  };
  return api;
}
