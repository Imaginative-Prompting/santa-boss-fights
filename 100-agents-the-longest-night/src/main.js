// The game loop and state machine. boot.js loads all modules, then calls start().
import * as THREE from 'three';
import { G, report } from './core/game.js';

const STEP = 1 / 60;
const live = [];                 // [{key, path, order, m, fails}]; off = broken, wait = not set up yet
// Nobody can see these before the letter opens: they are set up while it waits for the first key.
const LATER = new Set(['ui/list', 'ui/pause', 'ui/death', 'ui/victory', 'fx/sackworld', 'boss/sleigh', 'cine/death']);
let hitstopT = 0, slowT = 0, slowScale = 1, acc = 0, last = 0, hidden = false;
const timers = [];

function call(rec, fn, a, b) {
  const f = rec.m[fn];
  if (typeof f !== 'function' || rec.off || rec.wait) return;
  try { f.call(rec.m, a, b); rec.fails = 0; }
  catch (e) { report(`${rec.path}:${fn}`, e); if (++rec.fails > 30) { rec.off = true; report(rec.path, new Error('switched off after 30 errors in a row')); } }
}
const each = (fn, a, b) => { for (let i = 0; i < live.length; i++) call(live[i], fn, a, b); };

// ---------- time ----------
G.hitstop = (s) => { hitstopT = Math.max(hitstopT, s || 0); };
G.slowmo = (scale, s) => { slowScale = scale; slowT = s; };
G.after = (sec, fn, owner) => { const t = { at: G.time + sec, fn, owner }; timers.push(t); return t; };
G.cancel = (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); };

// ---------- states ----------
G.setState = (now) => {
  const prev = G.state; if (now === prev) return;
  if (now === 'won') G.wonShown = false;
  G.state = now; G.stateTime = 0;
  G.simulating = now !== 'boot' && now !== 'title' && !G.paused;
  each('state', now, prev);
  G.bus.emit('state', { now, prev });
};
G.reset = () => {
  timers.length = 0; hitstopT = 0; slowT = 0; slowScale = 1;
  for (const r of live) { r.off = false; r.fails = 0; }   // whatever broke in the last attempt gets a new chance
  G.stats = G.newStats();
  each('reset'); G.bus.emit('reset');
};
// start({practice, skipIntro, phase}): from the menu
G.start = (o = {}) => {
  G.practice = !!o.practice; G.attempt = 1; G.paused = false;
  G.reset();
  G.setState(o.skipIntro || !G.intro?.play ? 'fight' : 'intro');
  if (o.phase === 2) G.boss?.debugPhase2?.();
};
// after a death: straight back into the fight, no menu, no intro
G.restart = () => { G.attempt++; G.paused = false; G.reset(); G.state = 'restart'; G.setState('fight'); };
G.toTitle = () => { G.paused = false; G.speed = 1; G.practice = false; G.reset(); G.setState('title'); };
G.setPaused = (p) => {
  if (p && !['fight', 'intro', 'transition'].includes(G.state)) return;
  if (G.paused === !!p) return;
  G.paused = !!p; G.simulating = G.state !== 'boot' && G.state !== 'title' && !G.paused;
  G.bus.emit('pause', { paused: G.paused });
};

// player / boss death → end states (cinematics listen to 'state')
G.bus.on('player:death', () => { if (G.state === 'fight') G.setState('dead'); });
// boss:death → 'won' at once; src/cine/kill.js plays inside that state and emits 'won:show' for the NICE screen.
// The phase change belongs to src/cine/phase2.js: it sets 'transition' and hands back with 'fight' (forced here if it never does).
G.bus.on('boss:death', () => { if (G.state === 'fight' || G.state === 'transition') G.setState('won'); });
G.bus.on('won:show', () => { G.wonShown = true; });
G.bus.on('boss:hurt', (e) => { G.stats.damageDealt += e.dmg || 0; });
G.bus.on('player:hurt', (e) => { G.stats.damageTaken += e.dmg || 0; G.stats.hitsTaken++; });
G.bus.on('player:roll', () => G.stats.rolls++);
G.bus.on('player:perfect', () => G.stats.perfect++);
G.bus.on('player:deflect', () => G.stats.deflects++);
G.bus.on('player:heal', () => G.stats.heals++);
G.bus.on('player:attack', () => G.stats.attacks++);

// ---------- stepping ----------
function fixedStep(dt) {
  G.tick++; G.time += dt; G.dt = dt;
  if (G.state === 'fight') G.stats.time += dt;
  for (let i = 0; i < timers.length; i++) if (timers[i].at <= G.time) { const t = timers.splice(i--, 1)[0]; try { t.fn(); } catch (e) { report('timer', e); } }
  try { G.input?.tick?.(dt); } catch (e) { report('input.tick', e); }
  each('fixed', dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  if (G.qualityCtl?.gate && !G.qualityCtl.gate(now)) return;   // frame rate cap: even 60 instead of an uneven 90
  const rdt = Math.min(0.1, Math.max(0.0005, (now - last) / 1000)); last = now;
  tickFrame(rdt, true);
}
let fallen = 0;
function tickFrame(rdt, draw) {
  G.rdt = rdt; G.rtime += rdt; G.frame++; G.stateTime = (G.stateTime || 0) + rdt;
  try { G.input?.poll?.(rdt); } catch (e) { report('input.poll', e); }
  let scale = 1;
  // both last exactly as long as written, also when they end in the middle of a drawn frame
  if (slowT > 0) { const k = Math.min(1, slowT / rdt); slowT -= rdt; scale = slowScale * k + 1 - k; if (slowT <= 0) slowScale = 1; }
  if (hitstopT > 0) { const k = Math.min(1, hitstopT / rdt); hitstopT -= rdt; scale *= 1 - 0.98 * k; }
  scale *= G.speed || 1;              // practice mode can slow the night down
  if (G.paused) scale = 0;
  G.timeScale = scale;
  const sdt = rdt * scale;
  if (G.simulating && !G.paused) {
    // One sim step per drawn frame (split when a frame was long), so slow motion and 120 Hz screens stay smooth.
    acc = Math.min(acc + sdt, STEP * 6);
    if (acc >= 0.0008) { const n = Math.max(1, Math.ceil(acc / STEP - 0.25)), h = acc / n; acc = 0; for (let i = 0; i < n; i++) fixedStep(h); }
  }
  // Nets under the cinematics: whatever breaks in one, the player never gets stuck.
  if (!G.paused) {
    const off = (key) => live.some((r) => r.key === key && r.off);
    if (G.state === 'transition' && (G.stateTime > 32 || off('phase2'))) { report('main', new Error('phase change never handed back, forced')); G.setState('fight'); }
    if (G.state === 'intro' && (G.stateTime > 75 || off('intro'))) { report('main', new Error('intro never handed over, forced')); G.setState('fight'); }
    if (G.state === 'won' && !G.wonShown && (G.stateTime > 40 || off('kill'))) { report('main', new Error('won:show never came, forced')); G.bus.emit('won:show', { skipped: true }); }
    // a knight who fell in the very moment the phase change began still gets his death page
    if (G.state === 'fight' && G.player && G.player.hp <= 0 && !G.practice) { if ((fallen += rdt) > 0.5) { fallen = 0; G.setState('dead'); } } else fallen = 0;
    if (G.state === 'dead' && (G.stateTime > 14 || ((off('death') || !G.death) && G.stateTime > 3))) { report('main', new Error('death screen never led on, forced')); G.restart(); }
    if (G.state === 'won' && G.wonShown && (off('victory') || !G.victory) && G.stateTime > 6) { report('main', new Error('victory screen broken, forced')); G.toTitle(); }
  }
  G.dt = sdt;
  try { G.qualityFrame?.(rdt * 1000); } catch (e) { report('quality', e); }
  each('update', sdt); each('late', sdt);
  if (draw && !G.covered) render();   // G.covered: the opening letter hides the whole screen
}
function render() {
  try {
    if (G.render?.frame) G.render.frame(G.rdt);
    else G.renderer.render(G.scene, G.camera);
  } catch (e) { report('render', e); try { G.renderer.setRenderTarget(null); G.renderer.render(G.scene, G.camera); } catch {} }
}

// ---------- start ----------
// mods: { 'world/snow': moduleNamespace|null }, entries: [{path, key, order}]
const mark = (name) => { try { performance.mark('ln:' + name); } catch { /* an old browser: no marks */ } };
export async function start({ canvas, ui, mods, entries = [], progress = () => {} }) {
  G.canvas = canvas; G.uiRoot = ui;
  const list = (entries.length ? entries : Object.keys(mods).map((path) => ({ path, key: path.split('/').pop(), order: 50 })))
    .map((e) => ({ ...e, path: e.path.replace(/^\.?\/?(src\/)?/, '').replace(/\.js$/, '') }))
    .sort((a, b) => (a.order ?? 50) - (b.order ?? 50));

  // Renderer: src/render/render.js creates it; without that a plain one.
  const plainRenderer = () => {
    if (G.renderer) return;
    G.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    G.renderer.shadowMap.enabled = true; G.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    G.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const fit = () => { G.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); G.renderer.setSize(innerWidth, innerHeight, false); G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); };
    addEventListener('resize', fit); fit();
  };
  if (!list.some((e) => e.key === 'render' && mods[e.path])) plainRenderer();

  let n = 0; const total = list.length * 2 + 1;
  for (const e of list) {
    const make = mods[e.path]?.default;
    n++;
    if (typeof make !== 'function') { if (mods[e.path]) report(e.path, new Error('no default create() export')); continue; }
    const t0 = performance.now();
    try {
      const m = make(G) || {};
      live.push({ ...e, m, fails: 0 });
      if (e.key) G[e.key] = m;
    } catch (err) { report(`${e.path}:create`, err); }
    (window.__load ||= []).push({ path: e.path, step: 'create', ms: performance.now() - t0 });
    if (e.key === 'render') plainRenderer();
    if (n % 4 === 0) { progress(0.75 * n / total); await new Promise((r) => setTimeout(r)); }
  }
  const setUp = async (rec) => {
    const t0 = performance.now(); let timer = 0;
    try { await Promise.race([rec.m.init(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('init took > 20 s')), 20000); })]); } catch (err) { report(`${rec.path}:init`, err); }
    clearTimeout(timer);
    window.__load.push({ path: rec.path, step: 'init', ms: performance.now() - t0 });
  };
  for (const rec of live) {
    n++;
    if (rec.m.init) { if (LATER.has(rec.path)) rec.wait = true; else await setUp(rec); }
    progress(Math.min(0.75, 0.75 * n / total));
  }
  if (!G.lights && !G.scene.children.some((c) => c.isLight)) { // nothing lit yet: stand-in light
    const d = new THREE.DirectionalLight('#9fb8ff', 2.5); d.position.set(-18, 25, -26); G.scene.add(d, new THREE.HemisphereLight('#6a7fb5', '#30241c', 1.2));
  }

  mark('set-up');
  G.reset();
  mark('reset');
  addEventListener('visibilitychange', () => { if (document.hidden) G.setPaused(true); });
  G.camera.position.set(0, 3.2, 21); G.camera.lookAt(0, 3, -8);
  // compile everything while the loading screen is up
  // Every module gets its first frames now (some finish their setup in them), so that the warm-up sees the final scene.
  for (let i = 0; i < 12; i++) tickFrame(STEP, false);
  mark('dry');
  G.lateReady = !live.some((r) => r.wait);
  try {
    if (G.perf?.warmup) await G.perf.warmup((k) => progress(0.75 + k * 0.24));
    else await Promise.race([G.renderer.compileAsync(G.scene, G.camera), new Promise((r) => setTimeout(r, 8000))]);
  } catch (e) { report('warmup', e); }
  mark('warm');
  each('update', 0); each('late', 0); render();
  progress(1);
  mark('drawn');

  // test hooks
  window.GAME = {
    G, get state() { return G.paused ? 'paused' : G.state; }, get practice() { return G.practice; }, get player() { return G.player; }, get boss() { return G.boss; },
    get list() { return G.list; }, get time() { return G.time; }, errors: G.errors, modules: () => live.map((r) => ({ key: r.key, path: r.path, off: !!r.off })),
    step(k = 1) { for (let i = 0; i < k; i++) { tickFrame(STEP, false); } return G.state; },
  };
  // The title is already drawn under the loading screen; 'begin' comes from boot.js when that has gone.
  G.setState('title');
  last = performance.now(); requestAnimationFrame(frame);
  const late = (async () => {
    for (const rec of live) if (rec.wait) {
      await new Promise((r) => setTimeout(r, 50));       // a picture in between, so the letter keeps moving
      await setUp(rec); rec.wait = false;
      call(rec, 'reset'); call(rec, 'state', G.state, 'boot');
    }
    G.lateReady = true;                                  // perf.js: now look once more for shaders that are not built yet
  })();
  const p = G.params;
  if (p.has('auto') || p.has('phase')) {
    await late; await G.perf?.finish?.();                // no letter, no title: everything has to be there at once
    const go = () => G.start({ skipIntro: true, practice: p.has('practice'), phase: Number(p.get('phase')) || 1 });
    if (G.begun) go(); else G.bus.once('begin', go);
  }
  return { begin: () => late };                          // however fast the first key comes, the late ones are ready
}
