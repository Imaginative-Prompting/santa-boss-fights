// OLD NICK: boot, module wiring, frame loop. The story of a run (title, intro, fight, death, victory) lives in game.js.
import * as THREE from 'three';
import { createBus } from './bus.js';
import { createGame } from './game.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('view');
canvas.addEventListener('webglcontextrestored', () => location.reload());   // the baked textures do not survive a lost graphics context
const boot = document.getElementById('boot');

// ---------------------------------------------------------------- safe module loading (a missing module never stops the game)
const problems = [];
async function load(path) {
  try { return await import(path); } catch (e) { problems.push(path); console.error('[load]', path, e); return null; }
}
const noop = () => {};
/** an object on which every call is allowed and does nothing */
function stub(props = {}) {
  return new Proxy(props, { get(t, k) { if (k in t) return t[k]; if (k === 'then' || typeof k === 'symbol') return undefined; return noop; }, set(t, k, v) { t[k] = v; return true; } });
}
function make(name, fn, fallback) {
  try { const r = fn(); if (r) return r; } catch (e) { problems.push(name); console.error('[make]', name, e); }
  return fallback();
}

async function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true, alpha: false });
  } catch (e) {
    const f = document.getElementById('fatal');
    f.style.display = 'flex'; f.textContent = 'This game needs WebGL 2, and this browser could not start it. Please turn on hardware acceleration or try another browser.';
    throw e;
  }
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.08, 400);
  camera.position.set(0, 3, 14);
  scene.add(camera);
  const bus = createBus();

  // modules in parallel
  const [mInput, mPlayer, mCam, mBoss, mList, mSanta, mSantaAnim, mHero, mHeroAnim, mWorld, mVfx, mAudio, mUi, mPost] = await Promise.all([
    load('./input.js'), load('./player.js'), load('./camera.js'), load('./boss.js'), load('./list.js'), load('./santaModel.js'), load('./santaAnim.js'),
    load('./heroModel.js'), load('./heroAnim.js'), load('./world.js'), load('./vfx.js'), load('./audio.js'), load('./ui.js'), load('./post.js')]);

  const G = {
    THREE, renderer, scene, camera, bus, params, canvas, problems,
    on: (n, f) => bus.on(n, f), emit: (n, d) => bus.emit(n, d),
    time: 0, dt: 0, rawDt: 0, frame: 0, mode: 'loading', practice: params.get('practice') === '1', quality: params.get('q') || 'high',
  };
  window.G = G;

  G.audio = (mAudio && mAudio.audio) || stub();
  G.ui = make('ui', () => mUi.createUI({ root: document.body, audio: G.audio }), () => stub({ options: {}, on: noop }));
  const opt = G.ui.options || {};
  // the picture: what the player chose, or what this graphics card can carry (post.js keeps adapting from there)
  try { if (mPost && mPost.guessCard && !navigator.webdriver) G.tier = mPost.guessCard(renderer).tier; } catch (e) { /* keep the default */ }
  G.tier = G.tier || 'high';
  if (!params.get('q')) G.quality = opt.quality && opt.quality !== 'auto' ? opt.quality : G.tier;
  if (G.ui.show) G.ui.show('loading');
  boot.classList.add('gone');
  const step = async (p) => { G.ui.progress && G.ui.progress(p); await new Promise(r => setTimeout(r, 0)); };
  await step(0.1);

  G.input = make('input', () => new mInput.Input(canvas, {}), () => stub({ move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, device: 'kbm', pressed: () => false, held: () => false, released: () => false, heldFor: () => 0 }));
  G.vfx = await maybe('vfx', () => mVfx.createVFX({ scene, camera, renderer, quality: G.quality, bus }), () => stub({ trail: () => stub(), projectile: () => stub() }));
  await step(0.25);
  G.world = await maybe('world', () => mWorld.createWorld({ scene, renderer, quality: G.quality, camera, bus, snow: G.vfx.snow, vfx: G.vfx }), fallbackWorld);
  G.vfx.world = G.world;
  await step(0.5);
  G.post = await maybe('post', () => mPost.createPost({ renderer, quality: params.get('q') || opt.quality || 'auto' }), () => stub({ render: (s, c) => renderer.render(s, c) }));

  G.santa = await maybe('santa', () => mSanta.createSanta(THREE, { renderer, quality: G.quality }), () => fallbackBody(3.6, 0.9, 0x8a1218));
  scene.add(G.santa.group);
  await step(0.7);
  G.santaAnim = await maybe('santaAnim', () => mSantaAnim.createSantaAnim(G.santa, { bus, audio: G.audio }), () => stub({ speed: 1, time: 0, name: '' }));
  G.hero = await maybe('hero', () => mHero.createHero(THREE, { renderer, quality: G.quality }), () => fallbackBody(1.75, 0.35, 0x23402f));
  scene.add(G.hero.group);
  G.heroAnim = await maybe('heroAnim', () => mHeroAnim.createHeroAnim(G.hero, { bus }), () => stub({ sword: { base: new THREE.Vector3(), tip: new THREE.Vector3() } }));
  await step(0.85);

  G.cam = make('camera', () => new mCam.CameraRig(camera, { world: G.world, bus }), () => stub({ yaw: Math.PI, pitch: 0, update(dt, s) { const p = s.player.pos; camera.position.set(p.x, p.y + 3, p.z + 6); camera.lookAt(p.x, 1.4, p.z - 3); } }));
  G.list = await maybe('list', () => mList.createList ? mList.createList({ bus, G }) : new mList.List({ bus, G }), () => stub({ entries: [] }));
  G.player = await maybe('player', () => new mPlayer.Player({ input: G.input, camera: G.cam, world: G.world, vfx: G.vfx, audio: G.audio, anim: G.heroAnim, model: G.hero, bus }), () => stub({ pos: new THREE.Vector3(0, 0, 15), yaw: Math.PI, vel: new THREE.Vector3(), hp: 100, hpMax: 100, st: 100, stMax: 100, flasks: 4, flasksMax: 4, state: 'idle' }));
  G.boss = await maybe('boss', () => {
    const o = { bus, world: G.world, vfx: G.vfx, audio: G.audio, model: G.santa, anim: G.santaAnim, player: G.player, list: G.list, camera: G.cam, scene, G };
    return mBoss.createBoss ? mBoss.createBoss(o) : new mBoss.Boss(o);
  }, () => stub({ pos: new THREE.Vector3(0, 0, -9), yaw: 0, hp: 1000, hpMax: 1000, phase: 1, state: 'idle', lockPoint: new THREE.Vector3(0, 2.3, -9), hurtShapes: () => [] }));
  G.player.boss = G.boss;
  if (mVfx && G.vfx.bind) { try { G.vfx.bind(bus, { player: G.player, boss: G.boss, santa: G.santa, hero: G.hero, world: G.world }); G.vfx.bound = true; } catch (e) { console.error('[vfx.bind]', e); } }
  await step(0.92);

  // ---------------------------------------------------------------- time: hitstop and slow motion
  let stopT = 0, slowT = 0, slowScale = 1;
  bus.on('time:stop', d => { stopT = Math.max(stopT, Math.min(0.35, (d.ms || 0) / 1000)); });
  bus.on('time:slow', d => { slowT = Math.max(slowT, d.secs || 0); slowScale = d.scale ?? 0.3; });
  G.hitstop = s => bus.emit('time:stop', { ms: s * 1000 });
  G.slowmo = (secs, scale = 0.3) => bus.emit('time:slow', { secs, scale });
  G.clearTime = () => { stopT = slowT = 0; };

  const game = G.game = createGame(G);

  function resize() {
    const w = Math.max(320, innerWidth), h = Math.max(200, innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    G.post.resize && G.post.resize(w, h);
  }
  addEventListener('resize', resize); resize();

  // Compile and upload everything before the title appears, hidden things too, so nothing hitches in the fight.
  // The scene is drawn into a linear HDR target, so that is what the shaders are compiled for.
  try {
    const dummy = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 });
    renderer.setRenderTarget(dummy);
    if (renderer.compileAsync) await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 8000))]);
    const shown = [], culled = [], lit = o => { let l = false; o.traverse(c => { if (c.isLight) l = true; }); return l; };
    scene.traverse(o => { if (o.isLight) return; if (!o.visible && !lit(o)) { shown.push(o); o.visible = true; } if (o.frustumCulled && (o.isMesh || o.isPoints || o.isSprite)) { culled.push(o); o.frustumCulled = false; } });
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    for (const o of shown) o.visible = false; for (const o of culled) o.frustumCulled = true;
    dummy.dispose();
  } catch (e) { console.warn('[warm-up]', e); renderer.setRenderTarget(null); }
  G.bootMs = Math.round(performance.now());
  await step(1);

  // ---------------------------------------------------------------- the frame
  const errs = new Set();
  const safe = (name, fn) => { try { fn(); } catch (e) { const k = name + String(e && e.message); if (!errs.has(k)) { errs.add(k); console.error('[' + name + ']', e); } } };
  const uiState = { player: {}, boss: {}, lock: { x: 0, y: 0, on: false }, practice: false, device: 'kbm' };
  const v = new THREE.Vector3();
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    if (G.hold) { last = now; return; }
    let raw = (now - last) / 1000; last = now;
    if (!(raw > 0)) raw = 1 / 60;
    G.wallDt = Math.min(raw, 0.25);
    raw = Math.min(raw, 0.05);
    const fixed = +params.get('fixed'); if (fixed) raw = 1 / fixed;
    tick(raw);
  }

  function tick(raw) {
    G.rawDt = raw; G.frame++;
    renderer.info.reset();
    let scale = 1;
    if (stopT > 0) { stopT -= raw; scale = 0.02; }
    else if (slowT > 0) { slowT -= raw; scale = slowScale; }
    if (G.mode === 'paused') scale = 0;
    G.timeScale = scale;
    const dt = G.dt = raw * scale; G.time += dt;

    safe('input', () => { G.input.update(raw); if (G.bot) G.bot.update(raw); });
    safe('game', () => game.update(raw, dt));
    if (G.mode !== 'paused') {
      safe('player', () => { if (G.mode === 'title' && G.player.visual) G.player.visual(dt); else G.player.update(dt); });
      safe('boss', () => G.boss.update(dt));
      safe('vfx', () => G.vfx.update(dt, { playerPos: G.player.pos, bossPos: G.boss.pos }));
    }
    safe('world', () => G.world.update(dt, G.time, { playerPos: G.player.pos, bossPos: G.boss.pos, camera }));
    safe('camera', () => { if (!game.camera(raw, dt)) G.cam.update(G.mode === 'paused' ? 0 : raw, { player: G.player, boss: G.boss, input: G.input }); });
    camera.updateMatrixWorld();
    safe('audio', () => G.audio.update(raw, camera));
    safe('ui', () => {
      const p = G.player, b = G.boss, s = uiState;
      Object.assign(s.player, { hp: p.hp, hpMax: p.hpMax, st: p.st, stMax: p.stMax, flasks: p.flasks, flasksMax: p.flasksMax, ember: p.ember, emberMax: p.emberMax, charge: p.charge });
      Object.assign(s.boss, { hp: b.hp, hpMax: b.hpMax, posture: b.posture ?? 0, postureMax: b.postureMax ?? 1, phase: b.phase, staggered: b.staggered });
      s.practice = G.practice; s.device = G.input.device;
      const lp = typeof b.lockPoint === 'function' ? b.lockPoint(v) || v : b.lockPoint;
      s.lock.on = G.mode === 'fight' && !!(G.cam.locked ?? p.locked);
      if (s.lock.on && lp) { v.copy(lp).project(camera); s.lock.x = (v.x * 0.5 + 0.5) * innerWidth; s.lock.y = (-v.y * 0.5 + 0.5) * innerHeight; if (v.z > 1) s.lock.on = false; }
      G.ui.update(Math.max(raw, G.wallDt || raw), s);
    });
    safe('post', () => G.post.render(scene, camera, raw));
  }
  G.tick = tick;

  if (params.get('bot')) { const b = await load('../notes/bot.js'); if (b) G.bot = b.createBot(G); }
  game.begin();
  requestAnimationFrame(t => { last = t; frame(t); });

  async function maybe(name, fn, fallback) {
    try { const r = await fn(); if (r) return r; } catch (e) { problems.push(name); console.error('[make]', name, e); }
    return fallback();
  }
  function fallbackBody(h, r, color) {
    const group = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, h - 2 * r, 6, 16), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    m.position.y = h / 2; m.castShadow = true; group.add(m);
    return stub({ group, bones: {}, sockets: {} });
  }
  function fallbackWorld() {
    scene.background = new THREE.Color(0x0a1220); scene.fog = new THREE.FogExp2(0x0a1220, 0.02);
    const g = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9fb4cc, roughness: 0.9 }));
    g.receiveShadow = true; scene.add(g, new THREE.HemisphereLight(0x6f8fc0, 0x20242c, 1.2));
    const d = new THREE.DirectionalLight(0xbfd4ff, 3); d.position.set(12, 20, 8); d.castShadow = true; scene.add(d);
    return stub({ radius: 22, groundHeight: () => 0, cameraClip: () => 1, smash: () => 0, collide: (p, r) => { const l = Math.hypot(p.x, p.z), m = 22 - (r || 0.4); if (l > m) { p.x *= m / l; p.z *= m / l; return true; } return false; }, wind: new THREE.Vector3(1, 0, 0) });
  }
}

start().catch(e => { console.error(e); const f = document.getElementById('fatal'); if (f && f.style.display !== 'flex') { f.style.display = 'flex'; f.textContent = 'Something went wrong while loading: ' + (e && e.message || e); } });
