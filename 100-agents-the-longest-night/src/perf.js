// @module key=perf order=0
// 1) warmup(): behind the loading screen, compile the shaders of everything you can see at first and draw it once. The hidden
//    things follow behind the title and the opening, one small piece per frame, so that nothing has to be built while you fight.
// 2) With ?perf in the address: a live table of what every source file costs (draw calls, triangles, processor time),
//    the time the graphics chip takes, and a log of every hitch. Without ?perf none of that code runs.
//
// G.warm is a list for things that are not in the scene from the start. Push an Object3D, a Texture,
// { object, material } (a material that object gets later), { scene, camera } (a little scene of its own), or a function(renderer),
// which may also bake something once: it runs after every init(), before the first picture.
import * as THREE from 'three';
import { MODULES } from './manifest.js';

const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const ON = params.has('perf') || !!globalThis.__perfOn;
const now = () => performance.now();
const OWNER = Symbol('owner');

// ---------------------------------------------------------------- who made this object (?perf only)
const HELPERS = /(^|\/)(lib|kit|sculpt|utils?|helpers?|common|perf|rig)$/;
function callerFile() {
  const lines = String(new Error().stack).split('\n');
  let any = '';
  for (let i = 2; i < lines.length; i++) {
    const m = /\/src\/([\w\-/]+)\.js/.exec(lines[i]);
    if (!m || m[1] === 'perf') continue;
    if (m[1] === 'main' || m[1] === 'boot') break;
    any = any || m[1];
    if (!HELPERS.test(m[1])) return m[1];
  }
  return any || '?';
}
function ownerOf(o) {
  for (let n = 0; o && n < 40; n++, o = o.parent) if (o[OWNER]) return o[OWNER];
  return '?';
}

const prof = ON ? createProfiler() : null;

function createProfiler() {
  Error.stackTraceLimit = 40;
  const add = THREE.Object3D.prototype.add;
  THREE.Object3D.prototype.add = function (...list) {
    const who = callerFile();
    for (const o of list) if (o && o.isObject3D && !o[OWNER]) o[OWNER] = who;
    return add.apply(this, list);
  };

  const p = {
    frames: 0, cpu: [], gap: [], gpu: [], steps: {}, draws: {}, passes: {}, hitches: [], heap: [], long: [],
    gpuPending: [], gpuFree: [], gpuPass: {}, passBusy: [], turn: 0,
  };

  // Processor time of a whole frame: everything that runs in requestAnimationFrame.
  const raf = window.requestAnimationFrame.bind(window);
  let depth = 0;
  window.requestAnimationFrame = (fn) => raf((t) => {
    const a = now();
    if (depth++ === 0 && t !== p.lastT) { p.lastT = t; p.open?.(); }
    try { fn(t); } finally { depth--; p.busy = (p.busy || 0) + now() - a; }
  });

  p.time = (key, fn, ms) => {
    const k = p.steps[key] || (p.steps[key] = { ms: 0, max: 0, by: {} });
    k.ms += ms; k.by[fn] = (k.by[fn] || 0) + ms; if (ms > k.max) k.max = ms;
    p.now = p.now || {}; const id = key + '.' + fn; p.now[id] = (p.now[id] || 0) + ms;
  };
  p.clear = () => { p.frames = 0; p.cpu.length = p.gap.length = p.gpu.length = p.long.length = 0; p.steps = {}; p.draws = {}; p.passes = {}; p.gpuPass = {}; p.heap.length = 0; };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) p.long.push({ at: Math.round(e.startTime), ms: Math.round(e.duration) }); }).observe({ entryTypes: ['longtask'] }); } catch {}
  return p;
}

const pct = (list, q) => { if (!list.length) return 0; const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
const r2 = (v) => Math.round(v * 100) / 100;

export default function create(G) {
  G.warm = G.warm || [];
  const perf = { ready: false, hitches: [], warmMs: 0, programs: 0 };

  // ---------------------------------------------------------------- warm-up
  // Stage 1, behind the loading screen: only what can be seen from the start, plus the full-screen passes.
  // Stage 2, behind the title and the opening: everything hidden, one small piece per frame. perf.finish() completes it at once.
  const seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const rootedIn = (o, root) => { for (; o; o = o.parent) if (o === root) return true; return false; };
  const drawable = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;
  const drawFrame = () => { if (G.render?.frame) G.render.frame(1 / 60); else G.renderer.render(G.scene, G.camera); };
  const freshShadows = (r) => {
    if (r.shadowMap) r.shadowMap.needsUpdate = true;
    G.scene.traverse((o) => { if (o.isLight && o.shadow) o.shadow.needsUpdate = true; });
  };

  // Make a thing drawable for one picture (hidden, empty or out of view), and put it back exactly as it was afterwards.
  // Lights stay as they are: their number is part of every shader.
  function expose(root, undo, hiddenToo) {
    const visit = (o) => {
      if (o.isLight) { if (hiddenToo && o.visible && !seen(o)) { o.visible = false; undo.push(() => { o.visible = true; }); } return; }
      if (!drawable(o)) return;
      if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); }
      if (o.isInstancedMesh && o.count === 0 && o.instanceMatrix?.count > 0) { o.count = 1; undo.push(() => { o.count = 0; }); }
      const g = o.geometry;
      if (g?.isInstancedBufferGeometry && g.instanceCount === 0) { g.instanceCount = 1; undo.push(() => { g.instanceCount = 0; }); }
      if (g?.drawRange && g.drawRange.count === 0) { const d = g.drawRange.start; g.setDrawRange(0, 3); undo.push(() => g.setDrawRange(d, 0)); }
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.visible === false) { m.visible = true; undo.push(() => { m.visible = false; }); }
    };
    if (!hiddenToo) { root.traverseVisible(visit); return; }
    root.traverse(visit);                                    // lights first: afterwards everything counts as seen
    root.traverse((o) => { if (!o.isLight && !o.visible) { o.visible = true; undo.push(() => { o.visible = false; }); } });
  }
  const putBack = (undo) => { for (let i = undo.length - 1; i >= 0; i--) { try { undo[i](); } catch {} } undo.length = 0; };

  const queue = [];                 // stage 2: { obj | scene+camera | object+material | texture, step }
  const mine = perf.mine = new WeakSet();      // shaders built by stage 2 (the hitch log ignores them)
  const taken = new WeakSet();      // entries of G.warm and objects that have had their turn
  let tiny = null, warmCam = null, running = false;
  const LAYER = 30;

  perf.warmup = async (onProgress = () => {}) => {
    const t0 = now(), r = G.renderer;
    if (!r) return;
    if (prof) perf.firstFrames = Object.entries(prof.steps).map(([k, v]) => [k, Math.round(v.ms * 10) / 10, Math.round(v.max * 10) / 10]).filter((q) => q[1] > 1).sort((a, b) => b[1] - a[1]);
    let mark = t0; perf.stages = {};
    const stage = (name) => { const t = now(); perf.stages[name] = Math.round(t - mark); mark = t; };
    const left = () => 9000 - (now() - t0);
    const extra = G.warm.slice();
    for (const it of extra) {
      if (typeof it !== 'function') continue;
      taken.add(it);
      try { const w = it(r); if (w?.then) await Promise.race([w, new Promise((ok) => setTimeout(ok, 3000))]); } catch (e) { G.report?.('warm-up:own', e); }
    }
    stage('own');
    const undo = [];
    expose(G.scene, undo, false);
    let main = null;
    try {
      // Which scenes does one frame draw, with which camera, into which target? Ask the real pipeline, draw nothing.
      const passes = [], draw = r.render;
      r.render = (scene, camera) => { passes.push({ scene, camera, target: r.getRenderTarget(), material: scene.isMesh ? scene.material : null }); };
      try { drawFrame(); } catch (e) { G.report?.('warm-up:dry', e); } finally { r.render = draw; }

      // Compile for exactly those targets, all side by side. compile() would also take what is hidden: here it may not.
      const before = r.getRenderTarget();
      try { G.render?.warm?.(); } catch (e) { G.report?.('warm-up:post', e); }
      G.scene.traverse = G.scene.traverseVisible;
      for (const pass of passes) {
        try {
          if (pass.scene === G.scene) main = main || pass.target;
          r.setRenderTarget(pass.target);
          if (pass.material) pass.scene.material = pass.material;
          r.compile(pass.scene, pass.camera);
        } catch (e) { G.report?.('warm-up:compile', e); }
      }
      delete G.scene.traverse;
      r.setRenderTarget(before);
      const waiting = new Set(r.info.programs || []), all = waiting.size || 1;
      while (waiting.size && left() > 2500) {
        for (const prog of [...waiting]) if (prog.isReady()) waiting.delete(prog);
        onProgress(0.75 * (1 - waiting.size / all));
        if (waiting.size) await new Promise((ok) => setTimeout(ok, 12));
      }
      stage('compile');
      // Textures, buffers and shadow shaders: one real frame.
      freshShadows(r);
      drawFrame();
      stage('draw');
      onProgress(0.9);
    } catch (e) { delete G.scene.traverse; G.report?.('warm-up', e); }
    putBack(undo);
    freshShadows(r);

    // Wait until the graphics chip has really finished, without blocking the page.
    try {
      const gl = r.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      while (left() > 0 && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((ok) => setTimeout(ok, 8));
      gl.deleteSync(sync);
    } catch {}
    stage('finish');
    perf.warmMs = Math.round(now() - t0);
    perf.programs = r.info.programs?.length || 0;
    perf.readyAt = Math.round(now());      // ms since the page was opened
    try { line(extra, main); } catch (e) { G.report?.('warm-up:line', e); }
    onProgress(1);
    if (queue.length) { G.warming = true; running = true; setTimeout(tick, 400); } else done();
  };

  // What is left for stage 2, in the order in which the player can meet it.
  const FIRST = /intro|relic|desk|letter|candle|scroll/i, LAST = /victory|gift|rose|dawn|kill|death|frozen/i;
  function line(extra, main) {
    G.scene.traverse((o) => { if (o.isLight) o.layers.enable(LAYER); });
    const roots = [];
    const walk = (o) => { for (const c of o.children) { if (c.isLight) continue; if (!c.visible) roots.push(c); else walk(c); } };
    walk(G.scene);
    // a big hidden group is done child by child, so that no single frame has too much to do
    const split = (o, depth) => { let n = 0; o.traverse((c) => { if (drawable(c)) n++; }); if (!n) return; if (n > 3 && depth < 3 && !drawable(o)) for (const c of o.children) split(c, depth + 1); else queue.push({ obj: o, name: o.name || ownName(o) }); };
    for (const o of roots) split(o, 0);
    guests(extra);
    const rank = (q) => (FIRST.test(q.name) ? 0 : LAST.test(q.name) ? 2 : 1);
    queue.sort((a, b) => rank(a) - rank(b));
    const t = main?.texture;
    tiny = new THREE.WebGLRenderTarget(16, 16, t ? { type: t.type, format: t.format, internalFormat: t.internalFormat, depthBuffer: true, samples: main.samples || 0, generateMipmaps: false } : {});
    warmCam = G.camera.clone(); warmCam.layers.set(LAYER);
    perf.queued = queue.length;
  }
  function guests(list) {
    for (const it of list) {
      if (!it || typeof it === 'function') continue;
      taken.add(it);
      if (it.isTexture) queue.push({ tex: it, name: 'texture' });
      else if (it.isObject3D) { if (!rootedIn(it, G.scene)) queue.push({ obj: it, guest: true, name: it.name || 'guest' }); }
      else if (it.object && it.material) queue.push({ obj: it.object, material: it.material, name: it.object.name || 'swap' });
      else if (it.scene && it.camera) queue.push({ scene: it.scene, camera: it.camera, target: it.target || null, name: it.scene.name || 'own scene' });
    }
  }
  // Screens that are set up only after the letter has opened come too late for the first list: look again when it is through.
  let looks = 0;
  function lookAgain() {
    const r = G.renderer, n = queue.length;
    for (const it of G.warm.slice()) if (it && !taken.has(it)) { if (typeof it === 'function') { taken.add(it); try { it(r); } catch (e) { G.report?.('warm-up:own', e); } } else guests([it]); }
    G.scene.traverse((o) => {
      if (!drawable(o) || !o.material || taken.has(o)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && !r.properties.get(m).currentProgram) { taken.add(o); queue.push({ obj: o, name: o.name || ownName(o) }); return; }
    });
    return queue.length > n;
  }
  const ownName = (o) => { for (; o; o = o.parent) if (o.name) return o.name; return '?'; };

  // One piece: 'build' starts its shaders, 'draw' uses them once, into a picture of 16 by 16 pixels.
  function build(q) {
    const r = G.renderer, was = r.getRenderTarget(), undo = [];
    q.from = r.info.programs.length;
    try {
      if (q.scene) { r.setRenderTarget(q.target); expose(q.scene, undo, true); r.compile(q.scene, q.camera); }
      else if (q.obj) {
        if (q.guest) { G.scene.add(q.obj); undo.push(() => G.scene.remove(q.obj)); }
        if (q.material) { const m = q.obj.material; q.obj.material = q.material; undo.push(() => { q.obj.material = m; }); }
        expose(q.obj, undo, true);
        r.setRenderTarget(tiny); r.compile(q.obj, G.camera, G.scene);
      }
    } catch (e) { G.report?.('warm-up:build ' + q.name, e); } finally { putBack(undo); r.setRenderTarget(was); }
    q.progs = r.info.programs.slice(q.from);
    for (const g of q.progs) mine.add(g);
    q.built = true;
  }
  const isReady = (q) => { for (const p of q.progs) if (!p.isReady()) return false; return true; };
  function draw(q) {
    const r = G.renderer, was = r.getRenderTarget(), auto = r.autoClear, undo = [], from = r.info.programs.length;
    try {
      if (q.tex) r.initTexture(q.tex);
      else if (q.scene) { expose(q.scene, undo, true); r.setRenderTarget(q.target || tiny); r.render(q.scene, q.camera); }
      else {
        if (q.guest) { G.scene.add(q.obj); undo.push(() => G.scene.remove(q.obj)); }
        if (q.material) { const m = q.obj.material; q.obj.material = q.material; undo.push(() => { q.obj.material = m; }); }
        expose(q.obj, undo, true);
        for (let p = q.obj.parent; p && p !== G.scene; p = p.parent) if (!p.visible) {
          const h = p;                       // its lamps stay dark: their number is part of every shader
          h.traverse((l) => { if (l.isLight && l.visible) { l.visible = false; undo.push(() => { l.visible = true; }); } });
          h.visible = true; undo.push(() => { h.visible = false; });
        }
        q.obj.traverse((o) => { if (drawable(o)) { const m = o.layers.mask; o.layers.set(LAYER); undo.push(() => { o.layers.mask = m; }); } });
        warmCam.position.copy(G.camera.position); warmCam.quaternion.copy(G.camera.quaternion); warmCam.projectionMatrix.copy(G.camera.projectionMatrix);
        freshShadows(r);
        r.autoClear = true; r.setRenderTarget(tiny); r.render(G.scene, warmCam);
      }
    } catch (e) { G.report?.('warm-up:draw ' + q.name, e); } finally { putBack(undo); r.setRenderTarget(was); r.autoClear = auto; freshShadows(r); }
    for (let i = from; i < r.info.programs.length; i++) mine.add(r.info.programs[i]);
  }
  function done() {
    running = false; perf.ready = true; G.warming = false;
    perf.programsAll = G.renderer?.info?.programs?.length || 0; perf.allReadyAt = Math.round(now());
    queue.length = 0; tiny?.dispose(); tiny = null;
    for (const ok of waiters.splice(0)) ok();
    G.bus?.emit?.('perf:warm', {});
  }
  const waiters = [];
  let hurry = false, beat = 0;
  function piece() {                // true = did something
    if (queue.length && !hurry) {   // never more than a few in the oven: the page has to stay smooth
      let open = 0; for (const q of queue) if (q.built) open++;
      const next = open < (G.covered ? 14 : 5) ? queue.find((q) => !q.built) : null;
      const hot = queue.find((q) => q.built && isReady(q));
      if (hot && (beat++ % 2 || !next)) { queue.splice(queue.indexOf(hot), 1); draw(hot); return true; }
      if (next) { build(next); return true; }
      return false;
    }
    for (const q of queue) if (!q.built) { build(q); return true; }
    const hot = queue.find(isReady); if (hot) { queue.splice(queue.indexOf(hot), 1); draw(hot); return true; }
    return false;
  }
  function tick() {
    if (!running) return;
    if (!queue.length && G.lateReady === false) { setTimeout(tick, hurry ? 10 : 60); return; }   // main.js is still setting up what nobody sees yet: those shaders belong to this list too
    if (!queue.length && !(looks++ < 4 && lookAgain())) { done(); return; }
    const t = now();
    // While the opening letter covers the picture there is time for more; it draws itself in a worker and doesn't mind.
    try { do { if (!piece()) break; } while ((hurry || G.covered) && now() - t < 30); } catch (e) { G.report?.('warm-up:tick', e); queue.shift(); }
    // in the fight itself only now and then, otherwise after every picture
    const pause = hurry ? 0 : G.state === 'fight' ? 120 : 0;
    if (hurry || pause) setTimeout(tick, pause); else requestAnimationFrame(() => setTimeout(tick, 0));
  }
  /** Finish stage 2 now (a start without title or opening). Resolves when everything is ready, after 8 s at the latest. */
  perf.finish = () => new Promise((ok) => {
    if (perf.ready || !running) { ok(); return; }
    hurry = true; waiters.push(ok); setTimeout(ok, 8000);
  });

  // ---------------------------------------------------------------- profiler (?perf)
  if (ON) install(G, perf);
  return perf;
}

function install(G, perf) {
  const p = prof;
  let gl, timer, query, panel;

  perf.init = async () => {
    // processor time per module
    for (const { key, path } of MODULES) {
      const m = G[key];
      if (!m || m === perf) continue;
      for (const fn of ['fixed', 'update', 'late', 'reset', 'state', 'frame']) {
        const f = m[fn];
        if (typeof f !== 'function') continue;
        try { m[fn] = function (...a) { const t = now(); try { return f.apply(m, a); } finally { p.time(path, fn, now() - t); } }; } catch {}
      }
    }
    // draw calls and triangles per file
    const r = G.renderer; if (!r) return;
    gl = r.getContext(); timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const direct = r.renderBufferDirect;
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      const c = r.info.render.calls, tri = r.info.render.triangles, t = now();
      direct.call(r, camera, scene, geometry, material, object, group);
      const calls = r.info.render.calls - c; if (!calls) return;
      const shadow = material.isMeshDepthMaterial || material.isMeshDistanceMaterial || material.isShadowMaterial || (camera !== G.camera && camera.isOrthographicCamera && object.castShadow);
      const name = ownerOf(object), again = !shadow && camera !== G.camera && inWorld(object);
      const pass = shadow ? 'shadow' : camera === G.camera ? 'main' : again ? 'again' : 'screen';
      const who = pass === 'screen' && name === '?' ? 'screen passes' : again ? 'SECOND PICTURE of ' + name : name;
      const d = p.draws[who] || (p.draws[who] = { main: 0, shadow: 0, tris: 0, shadowTris: 0, ms: 0 });
      const n = r.info.render.triangles - tri;
      if (shadow) { d.shadow += calls; d.shadowTris += n; } else { d.main += calls; d.tris += n; }
      d.ms += now() - t;
      const q = p.passes[pass] || (p.passes[pass] = { calls: 0, tris: 0 });
      q.calls += calls; q.tris += n;
    };
    const render = r.render;
    r.render = function (scene, camera) {
      const label = scene === G.scene ? 'scene + shadow' : scene.material?.name || scene.name || 'other';
      const k = p.gpuPass[label] || (p.gpuPass[label] = { ms: 0, n: 0, asked: 0 });
      let q = null;
      if (timer && !query && p.turn === 1 && p.passBusy.length < 8 && k.asked <= Math.min(...Object.values(p.gpuPass).map((v) => v.asked))) {
        q = p.gpuFree.pop() || gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); k.asked++;
      }
      try { return render.apply(r, arguments); } finally { if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); p.passBusy.push([q, k]); } }
    };
    panel = document.createElement('pre');
    panel.style.cssText = 'position:fixed;right:8px;top:8px;z-index:9999;margin:0;padding:8px 10px;font:11px/1.35 ui-monospace,Menlo,monospace;color:#d8e6ff;background:#05070cd8;pointer-events:none;white-space:pre';
    if (params.get('perf') !== 'quiet' && !globalThis.__perfOn) document.body.appendChild(panel);
    p.open = openFrame;
  };

  const inWorld = (o) => { for (; o; o = o.parent) if (o === G.scene) return true; return false; };

  let lastAt = 0, programs = 0, names = new Set();
  function openFrame() {
    const t = now(), r = G.renderer;
    if (lastAt) {
      const gap = t - lastAt, busy = p.busy || 0;
      p.frames++; p.cpu.push(busy); p.gap.push(gap);
      if (p.cpu.length > 6000) { p.cpu.shift(); p.gap.shift(); }
      const list = r?.info?.programs;
      const news = perf.readyAt && list && programs > 0 && list.length > programs ? list.slice(programs).filter((q) => !perf.mine.has(q)) : [];
      const grew = news.length > 0;
      if (perf.readyAt && (busy > 24 || grew)) {
        const top = Object.entries(p.now || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${r2(v)}`);
        const fresh = news.map((q) => q.name || q.type || '?');
        p.hitches.push({ frame: G.frame, state: G.state, time: r2(G.time), busy: r2(busy), top, newShaders: fresh });
        if (p.hitches.length > 200) p.hitches.shift();
        if (fresh.length) console.warn(`[perf] ${fresh.length} shader(s) compiled during play (${G.state}, t=${r2(G.time)}): ${fresh.join(', ')}`);
      }
      if (list) programs = list.length;
      if (performance.memory && p.frames % 10 === 0) p.heap.push(performance.memory.usedJSHeapSize);
    }
    lastAt = t; p.busy = 0; p.now = {};
    gpu();
    if (p.frames % 30 === 0 && panel?.isConnected) panel.textContent = table();
  }

  // Time on the graphics chip, one query per frame, read a few frames later.
  function gpu() {
    if (!timer) return;
    if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); p.gpuPending.push(query); query = null; }
    while (p.gpuPending.length && gl.getQueryParameter(p.gpuPending[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = p.gpuPending.shift();
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { p.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); if (p.gpu.length > 2000) p.gpu.shift(); }
      p.gpuFree.push(q);
    }
    while (p.passBusy.length && gl.getQueryParameter(p.passBusy[0][0], gl.QUERY_RESULT_AVAILABLE)) {
      const [q, k] = p.passBusy.shift();
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; k.ms += ms; k.n++; if (!(k.min < ms)) k.min = ms; }
      p.gpuFree.push(q);
    }
    p.turn ^= 1;     // one frame as a whole, the next one pass of it
    if (p.turn === 0 && p.gpuPending.length < 6) { query = p.gpuFree.pop() || gl.createQuery(); try { gl.beginQuery(timer.TIME_ELAPSED_EXT, query); } catch { query = null; } }
  }

  // ms and draw calls below are per frame
  perf.report = () => {
    const f = Math.max(1, p.frames), r = G.renderer, i = r?.info;
    const files = {};
    const row = (k) => files[k] || (files[k] = { file: k, ms: 0, worst: 0, calls: 0, shadowCalls: 0, tris: 0, shadowTris: 0 });
    for (const [k, v] of Object.entries(p.steps)) { const q = row(k); q.ms = r2(v.ms / f); q.worst = r2(v.max); }
    for (const [k, v] of Object.entries(p.draws)) { const q = row(k); q.calls = r2(v.main / f); q.shadowCalls = r2(v.shadow / f); q.tris = Math.round(v.tris / f); q.shadowTris = Math.round(v.shadowTris / f); }
    const tot = Object.values(files).reduce((a, q) => { a.calls += q.calls; a.shadowCalls += q.shadowCalls; a.tris += q.tris; a.shadowTris += q.shadowTris; return a; }, { calls: 0, shadowCalls: 0, tris: 0, shadowTris: 0 });
    let grow = 0; for (let k = 1; k < p.heap.length; k++) grow += Math.max(0, p.heap[k] - p.heap[k - 1]);
    return {
      state: G.state, phase: G.boss?.phase, frames: p.frames, readyAt: perf.readyAt, warmMs: perf.warmMs, warmPrograms: perf.programs, warmStages: perf.stages,
      cpu: { mean: r2(p.cpu.reduce((a, b) => a + b, 0) / f), p95: r2(pct(p.cpu, 0.95)), max: r2(pct(p.cpu, 1)) },
      gpu: { min: r2(pct(p.gpu, 0.02)), median: r2(pct(p.gpu, 0.5)), mean: r2(p.gpu.reduce((a, b) => a + b, 0) / Math.max(1, p.gpu.length)), p95: r2(pct(p.gpu, 0.95)) },
      gpuPasses: Object.fromEntries(Object.entries(p.gpuPass).filter(([, v]) => v.n).map(([k, v]) => [k, r2(v.min)]).sort((a, b) => b[1] - a[1])),
      total: { drawCalls: Math.round(tot.calls), shadowCalls: Math.round(tot.shadowCalls), triangles: Math.round(tot.tris), shadowTriangles: Math.round(tot.shadowTris) },
      programs: i?.programs?.length, geometries: i?.memory?.geometries, textures: i?.memory?.textures,
      heapMBperMin: p.heap.length > 1 ? r2((grow / 1048576) / (p.heap.length * 10 / 3600)) : null,
      hitches: p.hitches.slice(-20), long: p.long.slice(-20),
      byTime: Object.values(files).filter((q) => q.ms > 0.01).sort((a, b) => b.ms - a.ms).slice(0, 40),
      byCalls: Object.values(files).filter((q) => q.calls + q.shadowCalls > 0).sort((a, b) => (b.calls + b.shadowCalls) - (a.calls + a.shadowCalls)),
      load: (window.__load || []).filter((l) => l.ms > 5).map((l) => ({ ...l, ms: Math.round(l.ms) })).sort((a, b) => b.ms - a.ms).slice(0, 40),
    };
  };
  perf.clear = p.clear;
  perf.allHitches = () => p.hitches;

  // Everything in the scene, drawn or not: what each file holds. Independent of where the camera looks.
  perf.census = () => {
    const out = {};
    G.scene.traverse((o) => {
      if (o.isLight) { const q = out[ownerOf(o)] || (out[ownerOf(o)] = {}); q.lights = (q.lights || 0) + 1; return; }
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.geometry) return;
      const q = out[ownerOf(o)] || (out[ownerOf(o)] = {});
      const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position?.count || 0) / 3;
      const inst = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? Math.min(g.instanceCount, 1e6) : 1;
      q.meshes = (q.meshes || 0) + 1; q.tris = Math.round((q.tris || 0) + n * inst);
      if (o.castShadow) q.shadowTris = Math.round((q.shadowTris || 0) + n * inst);
    });
    return Object.entries(out).map(([file, v]) => ({ file, ...v })).sort((a, b) => (b.tris || 0) - (a.tris || 0));
  };

  function table() {
    const d = perf.report(), L = [];
    const pad = (s, n) => String(s).padStart(n), cut = (s) => String(s).slice(0, 26).padEnd(26);
    L.push(`${d.state} P${d.phase ?? '-'}   cpu ${d.cpu.mean} ms (p95 ${d.cpu.p95}, max ${d.cpu.max})   gpu ${d.gpu.mean} ms`);
    L.push(`draws ${d.total.drawCalls} + ${d.total.shadowCalls} shadow   tris ${Math.round(d.total.triangles / 1000)}k + ${Math.round(d.total.shadowTriangles / 1000)}k   shaders ${d.programs}   hitches ${p.hitches.length}`);
    L.push(`${cut('file')} ${pad('ms', 6)} ${pad('worst', 6)}`);
    for (const q of d.byTime.slice(0, 14)) L.push(`${cut(q.file)} ${pad(q.ms, 6)} ${pad(q.worst, 6)}`);
    L.push(`${cut('file')} ${pad('draws', 6)} ${pad('shad', 5)} ${pad('ktris', 6)} ${pad('kshad', 6)}`);
    for (const q of d.byCalls.slice(0, 16)) L.push(`${cut(q.file)} ${pad(Math.round(q.calls), 6)} ${pad(Math.round(q.shadowCalls), 5)} ${pad(Math.round(q.tris / 1000), 6)} ${pad(Math.round(q.shadowTris / 1000), 6)}`);
    return L.join('\n');
  }

  window.__perf = perf;
}
