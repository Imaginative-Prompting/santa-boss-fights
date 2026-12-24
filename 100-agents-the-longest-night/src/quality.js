// @module key=qualityCtl order=1
// Keeps the picture smooth: picks a graphics tier for this computer, then moves the render resolution up and down
// while the game runs, so that the frame rate holds. The page around it always stays at full size.
//
//   import { quality } from './quality.js'
//   quality.q              live values, read them any time: { tier, scale, shadowMap, msaa, ao, bloom, dof, ... } (see TIERS)
//   quality.on(fn)         fn(q, why) now and whenever something changed ('tier' | 'eco' | 'scale')
//   quality.attach({ renderer, apply(size) })   the renderer hands over; apply gets { cssW, cssH, w, h, outW, outH, scale, dpr }:
//                          draw the 3D picture at w × h, keep the canvas itself at outW × outH (upscale.js bridges the two)
//   quality.gate(now)      true = draw this frame, false = skip it (frame rate limit)
//
// Address options for tests: ?q=low|medium|high|ultra   ?res=0.7 (fixed)   ?dyn (dynamic resolution also in automated browsers)
import { settings } from './settings.js';

const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

// maxMP / minMP: million pixels drawn at the top and at the bottom of the dynamic range.
const TIERS = {
  low: {
    maxMP: 1.35, minMP: 0.48, shadowMap: 1024, shadowEvery: 2, msaa: 0, ao: 0, bloom: true, dof: false, motionBlur: false,
    godrays: false, sharpen: 0.65, particles: 0.45, snow: 0.45, fur: 0.4, anisotropy: 2, clothHz: 60, breakables: 0.5,
  },
  medium: {
    maxMP: 2.1, minMP: 0.7, shadowMap: 1536, shadowEvery: 1, msaa: 0, ao: 1, bloom: true, dof: true, motionBlur: false,
    godrays: true, sharpen: 0.5, particles: 0.75, snow: 0.7, fur: 0.7, anisotropy: 4, clothHz: 90, breakables: 1,
  },
  high: {
    maxMP: 2.6, minMP: 0.9, shadowMap: 2048, shadowEvery: 1, msaa: 4, ao: 1, bloom: true, dof: true, motionBlur: true,
    godrays: true, sharpen: 0.35, particles: 1, snow: 1, fur: 1, anisotropy: 8, clothHz: 120, breakables: 1,
  },
  ultra: {
    maxMP: 4.2, minMP: 1.3, shadowMap: 2048, shadowEvery: 1, msaa: 4, ao: 2, bloom: true, dof: true, motionBlur: true,
    godrays: true, sharpen: 0.3, particles: 1, snow: 1, fur: 1, anisotropy: 16, clothHz: 120, breakables: 1,
  },
};
const ORDER = ['low', 'medium', 'high', 'ultra'];

// Savings that rebuild nothing, so they may happen in the middle of a fight, when even the lowest resolution is not enough.
// Contact shadows and moon shafts share one pass: they go together, or a new shader variant would have to compile.
// particles and snow: share of what the tier has. clothHz helps when the processor is what is too slow.
const ECO = [
  {},
  { ao: 0, godrays: false, dof: false, motionBlur: false, particles: 0.6, snow: 0.7, clothHz: 60 },
  { ao: 0, godrays: false, dof: false, motionBlur: false, particles: 0.4, snow: 0.4, shadowEvery: 2, clothHz: 60 },
];

const STEP = 0.0625;          // one notch of (linear) resolution
const FALLBACK_MS = 1000 / 60;

// ------------------------------------------------------------------ which computer is this?
function readGpuName() {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const gl = c.getContext('webgl2', { powerPreference: 'high-performance' });
    if (!gl) return '';
    let name = String(gl.getParameter(gl.RENDERER) || '');
    if (!name || /^webkit webgl$/i.test(name) || /^webgl/i.test(name)) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || name);
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

export function guessTier(name) {
  const s = String(name || '').toLowerCase();
  if (!s) return 'medium';
  if (/swiftshader|llvmpipe|softpipe|basic render|software/.test(s)) return 'low';
  if (/apple/.test(s)) {
    if (/m\d+ (max|ultra)/.test(s)) return 'ultra';
    if (/apple a\d/.test(s)) return 'medium';
    return 'high'; // every M chip; Safari only says "Apple GPU"
  }
  if (/nvidia|geforce|quadro|rtx/.test(s)) {
    if (/rtx\s*(20|30)50/.test(s)) return 'high';
    if (/rtx/.test(s)) return 'ultra';
    if (/gtx\s*(16\d\d|10[678]\d|9[78]0)/.test(s)) return 'high';
    if (/gtx|mx\s?\d/.test(s)) return 'medium';
    return 'medium';
  }
  if (/radeon|amd|\bati\b/.test(s)) {
    if (/rx\s*(6[6-9]|7[6-9]|90)\d\d/.test(s)) return 'ultra';
    if (/rx\s*(vega|[4-7]\d\d)/.test(s) || /radeon pro (5[3-9]|w|vega)/.test(s)) return 'high';
    return 'medium'; // built-in Radeons
  }
  if (/\barc\b/.test(s)) return /arc\S*\s+(pro\s+)?[ab]\d{2,3}/.test(s) ? 'high' : 'medium';
  if (/iris|\bxe\b/.test(s)) return 'medium';
  if (/intel|uhd|hd graphics/.test(s)) return 'low';
  if (/mali|powervr/.test(s)) return 'low';
  return 'medium';
}

// ------------------------------------------------------------------ what we learned last time
const STORE = 'the-longest-night.quality.1';
function recall(gpu) {
  try {
    const m = JSON.parse(localStorage.getItem(STORE) || 'null');
    return m && m.gpu === gpu && TIERS[m.tier] && Date.now() - m.at < 864e5 ? m : null; // after a day we look afresh: maybe it was only busy
  } catch {
    return null;
  }
}
function remember() {
  if (robot || !dynamic()) return;
  try {
    localStorage.setItem(STORE, JSON.stringify({ gpu: quality.gpu, tier: autoTier, scale: +q.scale.toFixed(3), eco, at: since }));
  } catch { /* nothing lost: the next start measures again */ }
}

// ------------------------------------------------------------------ state
const inBrowser = typeof document !== 'undefined';
// Automated browsers report frame times that mean nothing: hold still at full resolution there.
const robot = inBrowser && navigator.webdriver === true && !params.has('dyn');
const gpuName = inBrowser ? readGpuName() : '';
const known = recall(gpuName);
const since = known ? known.at : Date.now();
const noChip = /swiftshader|llvmpipe|softpipe|basic render/i.test(gpuName); // everything is drawn by the processor
const robotScale = noChip ? 0.6 : 1;

const guess = guessTier(gpuName);
let autoTier = robot ? (guess === 'ultra' ? 'high' : guess) : known ? known.tier : guess;
let eco = known && !robot ? Math.min(1, known.eco | 0) : 0;
const forcedTier = TIERS[params.get('q')] ? params.get('q') : null;
const forcedRes = params.has('res') ? Math.min(1, Math.max(0.25, Number(params.get('res')) || 1)) : 0;

const q = { tier: 'high', scale: 1, eco: 0 };
const listeners = new Set();
let host = null;               // { renderer, apply }
let game = null;               // the shared game object, once the module form was created
const size = { cssW: 0, cssH: 0, w: 0, h: 0, outW: 0, outH: 0, scale: 1, dpr: 1 };

const tierNow = () => forcedTier || (settings.get('quality') === 'auto' ? autoTier : settings.get('quality'));
const dynamic = () => !forcedRes && !robot && settings.get('resScale') === 'dynamic';

function fire(why) {
  for (const fn of [...listeners]) {
    try { fn(q, why); } catch (err) { console.error('quality listener failed', err); }
  }
  if (!game || why === 'scale') return;
  if (why === 'eco') { game.bus?.emit?.('quality:eco', { eco: q.eco, q }); return; } // cheap switches only
  game.quality = q.tier === 'ultra' ? 'high' : q.tier;
  game.bus?.emit?.('quality', { level: game.quality, q });                           // may rebuild things
}

function useTier(why = 'tier') {
  const tier = tierNow();
  const scale = q.scale;
  Object.assign(q, TIERS[tier], ECO[eco]);
  if (eco) { // a saving never gives more than the tier had anyway
    q.particles = Math.max(0.3, TIERS[tier].particles * ECO[eco].particles);
    q.snow = Math.max(0.25, TIERS[tier].snow * ECO[eco].snow);
  }
  q.tier = tier;
  q.eco = eco;
  q.scale = scale;
  fire(why);
}

// ------------------------------------------------------------------ size
let fullW = 0, fullH = 0, minScale = 0.5;

function measure() {
  size.cssW = Math.max(1, innerWidth);
  size.cssH = Math.max(1, innerHeight);
  size.dpr = Math.max(0.5, devicePixelRatio || 1);
  const w = size.cssW * size.dpr, h = size.cssH * size.dpr;
  const fit = Math.min(1, Math.sqrt((q.maxMP * 1e6) / (w * h)));
  fullW = w * fit;
  fullH = h * fit;
  // The canvas itself: on very fine screens it need not have every pixel, least of all on the weakest chips.
  const out = Math.min(1, Math.sqrt((Math.max(q.maxMP, 2.1) * (q.tier === 'low' ? 1e6 : 1.6e6)) / (w * h)));
  size.outW = Math.max(320, Math.round((w * out) / 2) * 2);
  size.outH = Math.max(180, Math.round((h * out) / 2) * 2);
  minScale = Math.min(1, Math.max(0.4, Math.sqrt((q.minMP * 1e6) / (fullW * fullH))));
}

function applySize(force) {
  if (!inBrowser) return;
  measure();
  const fixed = forcedRes || (settings.get('resScale') === 'dynamic' ? 0 : settings.get('resScale'));
  const s = fixed || (robot ? robotScale : Math.min(1, Math.max(minScale, q.scale)));
  const w = Math.max(320, Math.round((fullW * s) / 2) * 2);
  const h = Math.max(180, Math.round((fullH * s) / 2) * 2);
  q.scale = s;
  if (!force && w === size.w && h === size.h) return;
  size.w = w;
  size.h = h;
  size.scale = s;
  if (host) {
    try { host.apply(size); } catch (err) { console.error('quality: apply failed', err); }
  }
  fire('scale');
}

// ------------------------------------------------------------------ graphics chip time (where the browser offers it)
const gpuT = { ext: null, gl: null, pool: [], busy: [], open: null, ms: 0, seen: 0, bad: 0, skip: 0 };

function gpuInit(renderer) {
  if (params.has('perf') || params.has('gpu')) return; // there is only one such timer, and then src/perf.js or the renderer uses it
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (ext && gl.createQuery) { gpuT.gl = gl; gpuT.ext = ext; }
  } catch { /* we get by with frame times alone */ }
}
function gpuBegin() {
  const { gl, ext } = gpuT;
  if (!ext || gpuT.open || gpuT.busy.length > 3 || ++gpuT.skip % 3) return;
  const query = gpuT.pool.pop() || gl.createQuery();
  gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
  gpuT.open = query;
}
function gpuEnd() {
  const { gl, ext } = gpuT;
  if (gpuT.open) {
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    gpuT.busy.push(gpuT.open);
    gpuT.open = null;
  }
  if (!gpuT.busy.length) return;
  const first = gpuT.busy[0];
  if (!gl.getQueryParameter(first, gl.QUERY_RESULT_AVAILABLE)) return;
  const broken = gl.getParameter(ext.GPU_DISJOINT_EXT);
  const ms = gl.getQueryParameter(first, gl.QUERY_RESULT) / 1e6;
  gpuT.busy.shift();
  gpuT.pool.push(first);
  if (broken) return;
  if (!(ms > 0.05 && ms < 400)) { // some drivers answer nonsense
    if (++gpuT.bad > 20) gpuT.ext = null;
    return;
  }
  gpuT.seen++;
  gpuT.ms = gpuT.seen < 4 ? ms : gpuT.ms + (ms - gpuT.ms) * 0.12;
}

// ------------------------------------------------------------------ when the graphics driver gives up
// A weak chip that takes too long is reset by the system, and every picture we had made is gone. Come back by ourselves, one tier lower.
const LOST = 'the-longest-night.lost';
function notice(text, seconds) {
  const box = document.createElement('div');
  box.textContent = text;
  box.style.cssText = 'position:fixed;left:50%;bottom:7vh;transform:translateX(-50%);z-index:120;max-width:80vw;padding:.7em 1.3em;text-align:center;' +
    'font:400 max(15px,1.15rem)/1.45 "LN Text",Georgia,serif;color:#e9dfc6;background:#070b14e0;border:1px solid #e2b65a55;border-radius:3px;pointer-events:none';
  document.body.appendChild(box);
  if (seconds) setTimeout(() => box.remove(), seconds * 1000);
}
function watchContext(canvas) {
  setTimeout(() => { try { sessionStorage.removeItem(LOST); } catch { /* no storage, no count */ } }, 60000);
  canvas.addEventListener('webglcontextlost', () => {
    let times = 1;
    try { times += Number(sessionStorage.getItem(LOST)) || 0; sessionStorage.setItem(LOST, String(times)); } catch { times = 9; }
    try { game?.setPaused?.(true); } catch { /* it reloads anyway */ }
    if (settings.get('quality') === 'auto' && ORDER.indexOf(autoTier) > 0) {
      autoTier = ORDER[ORDER.indexOf(autoTier) - 1];
      remember();
    }
    if (times > 3) { notice('The graphics driver keeps stopping. Close other programs, then reload the page.'); return; }
    notice('The graphics driver stopped for a moment. The night begins again…');
    setTimeout(() => location.reload(), 1500);
  });
}

// ------------------------------------------------------------------ pace: how many frames per second do we aim for?
const raw = new Float32Array(48);
let rawN = 0, lastRaf = 0, lastShown = 0, nativeMs = FALLBACK_MS, half = false, frameStart = 0;
const RATES = [30, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240];

function learnRefresh(dt) {
  if (dt < 2.5 || dt > 60) return;
  raw[rawN++] = dt;
  if (rawN < raw.length) return;
  rawN = 0;
  const sorted = Array.from(raw).sort((a, b) => a - b); // twice a second at most
  const quick = sorted[6];
  let hz = 1000 / quick;
  for (const r of RATES) if (Math.abs(hz - r) / r < 0.05) hz = r;
  const ms = 1000 / Math.min(240, Math.max(30, hz));
  // A slow frame is no proof of a slow screen, so the fastest reading counts and only drifts back slowly.
  nativeMs = ms < nativeMs - 0.3 || nativeMs === FALLBACK_MS && ms < FALLBACK_MS ? ms : nativeMs;
}

function targetMs() {
  const cap = settings.get('fpsCap');
  let ms = nativeMs;
  if (cap === 60 || cap === 30) ms = Math.max(nativeMs, 1000 / cap);
  else if (cap === 'auto' && half) ms = nativeMs * Math.max(2, Math.round(1000 / 60 / nativeMs));
  return Math.max(ms, accepted);
}

function gate(now) {
  const dt = now - lastRaf;
  lastRaf = now;
  learnRefresh(dt);
  const want = targetMs();
  if (want > nativeMs * 1.2 && now - lastShown < want - nativeMs * 0.5) return false;
  lastShown = now;
  frameStart = performance.now();
  return true;
}

// ------------------------------------------------------------------ the controller
const ring = new Float32Array(72);
let ringN = 0, ringI = 0, lastFrame = 0, holdUntil = 0, lastLook = 0, calmSince = 0, floorSince = 0;
let ceiling = 1, ceilingUntil = 0, ceilingFor = 60000, triedUpAt = 0;
let trial = null;              // { scale, eco, avg } from before we began to save, while we do not know yet whether it helps
let ecoAgain = 0, ecoWait = 30000;
let accepted = 0, acceptedUntil = 0, acceptedFor = 90000; // a pace (ms) that turned out to be the best there is, for now
const stats = { fps: 60, ms: FALLBACK_MS, slow: 0, gpuMs: 0, cpuMs: 0, targetMs: FALLBACK_MS };

function restart(now, wait) {
  ringN = ringI = 0;
  holdUntil = now + wait;
  calmSince = now + wait;
}

function setScale(s, now) {
  const max = Math.min(1, now < ceilingUntil ? ceiling : 1);
  s = Math.min(max, Math.max(minScale, Math.round(s / STEP) * STEP));
  if (Math.abs(s - q.scale) < STEP * 0.5) return false;
  q.scale = s;
  applySize(false);
  gpuT.seen = 0;
  restart(now, 350); // the first frames at a new size are always slow
  return true;
}

function setEco(n, now) {
  n = Math.min(ECO.length - 1, Math.max(0, n));
  if (n === eco) return false;
  eco = n;
  useTier('eco');
  gpuT.seen = 0;
  restart(now, 350);
  return true;
}

// Everything tried, still late: take the pace we get and keep it even, instead of fighting for frames that never come.
function accept(avg, now) {
  const even = Math.ceil((avg * 0.9) / nativeMs - 0.05) * nativeMs;
  accepted = avg > 27 ? Math.min(even, 67) : avg * 1.08;
  acceptedUntil = now + acceptedFor;
  acceptedFor = Math.min(acceptedFor * 2, 900000);
  if (trial && avg > trial.avg * 0.9) { // the savings bought nothing: a browser on battery saver, or the processor. Give them back.
    const t = trial;
    setEco(t.eco, now);
    setScale(t.scale, now);
  }
  trial = null;
  floorSince = 0;
}

// The picture is late and the pixels are to blame, as far as we can tell.
function goDown(avg, gpu, goal, now) {
  if (!trial) trial = { scale: q.scale, eco, avg };
  const want = gpu ? q.scale * Math.sqrt((goal * 0.78) / gpu) : q.scale * Math.min(0.95, Math.max(0.78, Math.sqrt(goal / avg)));
  if (setScale(Math.min(want, q.scale - STEP), now)) { floorSince = 0; return; }
  saveElsewhere(avg, now);
}

// Lower resolution is no answer (any more): switch off effects one by one, then settle.
function saveElsewhere(avg, now) {
  if (!trial) trial = { scale: q.scale, eco, avg };
  if (!floorSince) { floorSince = now; return; }
  if (now - floorSince < 1500) return;
  floorSince = now;
  if (setEco(eco + 1, now)) return;
  // The graphics chip is idle and the processor is not (other programs, say): a lower tier would only cost looks.
  const busy = stats.gpuMs > 0 && stats.gpuMs < targetMs() * 0.5 && stats.cpuMs > targetMs() * 0.5;
  if (!busy && settings.get('quality') === 'auto' && avg > 27 && ORDER.indexOf(autoTier) > 0 && (!game || game.state === 'title')) {
    // A lower tier rebuilds shaders, which is a freeze: only here in the menu, never in a fight.
    autoTier = ORDER[ORDER.indexOf(autoTier) - 1];
    eco = 0;
    trial = null;
    useTier();
    applySize(true);
    remember();
    restart(now, 1200);
    return;
  }
  accept(avg, now);
}

// Moments that say nothing about the fight: shaders still being built in the background, the letter over the whole screen, inside the sack.
let warmSince = 0;
function elsewhere(now) {
  if (!game) return false;
  if (game.warming && now - (warmSince ||= now) < 45000) return true;
  return !!game.covered || !!game.render?.override;
}

function frame(now) {
  const dt = now - lastFrame;
  lastFrame = now;
  if (dt > 250 || dt <= 0 || document.hidden || elsewhere(now)) { restart(now, 600); return; }
  if (now < holdUntil) return;
  ring[ringI] = dt;
  ringI = (ringI + 1) % ring.length;
  if (ringN < ring.length) ringN++;
  if (ringN < 24 || now - lastLook < 350) return;
  lastLook = now;

  if (accepted && now > acceptedUntil) { accepted = 0; restart(now, 300); return; }
  const goal = targetMs();
  let sum = 0, slow = 0;
  for (let i = 0; i < ringN; i++) { sum += ring[i]; if (ring[i] > goal * 1.45) slow++; }
  const avg = sum / ringN;
  slow /= ringN;
  const gpu = gpuT.ext && gpuT.seen > 6 ? gpuT.ms : 0;
  stats.fps = 1000 / avg;
  stats.ms = avg;
  stats.slow = slow;
  stats.gpuMs = gpu;
  stats.targetMs = goal;
  if (!dynamic()) return;

  const late = avg > goal * 1.1 || slow > 0.14;
  if (late || gpu > goal * 0.93) {
    calmSince = now;
    // Fast screens first give up their extra frames, not the sharpness: an even 60 beats an uneven 90.
    if (!half && settings.get('fpsCap') === 'auto' && nativeMs < 12.5) { half = true; restart(now, 300); return; }
    // We had just tried a notch more, and it was too much: leave it for a while, longer every time.
    if (triedUpAt && now - triedUpAt < 5000) {
      ceiling = q.scale - STEP;
      ceilingUntil = now + ceilingFor;
      ceilingFor = Math.min(ceilingFor * 3, 900000);
      triedUpAt = 0;
    }
    if (stats.cpuMs > goal * 0.85 || (gpu && gpu < goal * 0.62)) { if (late) saveElsewhere(avg, now); }
    else goDown(avg, gpu, goal, now);
    return;
  }

  floorSince = 0;
  if (slow > 0.04) { calmSince = now; return; }
  if (trial && now - calmSince > 3000) trial = null;
  // The hard times may be over (another program has finished, say): give an effect back, and wait longer before every further try.
  if (eco > 0 && q.scale >= 0.9 && now > ecoAgain && now - calmSince > 12000 && stats.cpuMs < goal * 0.6 && gpu < goal * 0.6) {
    ecoAgain = now + ecoWait;
    ecoWait = Math.min(ecoWait * 3, 900000);
    setEco(eco - 1, now);
    return;
  }
  if (q.scale >= 1) return;
  const next = q.scale + STEP;
  const room = gpu ? gpu * (next / q.scale) ** 2 < goal * 0.76 : avg < goal * 1.03;
  if (!room) { calmSince = now; return; }
  if (now - calmSince < (gpu ? 2500 : 6000)) return;
  if (setScale(next, now)) triedUpAt = now;
}

// ------------------------------------------------------------------ public
export const quality = {
  q,
  tiers: TIERS,
  size,
  stats,
  gpu: gpuName,
  robot,
  gate,
  gpuBegin,
  gpuEnd,
  on(fn) {
    listeners.add(fn);
    try { fn(q, 'tier'); } catch (err) { console.error('quality listener failed', err); }
    return () => listeners.delete(fn);
  },
  attach(h) {
    host = h;
    if (h.renderer) {
      gpuInit(h.renderer);
      watchContext(h.renderer.domElement);
    }
    applySize(true);
  },
  frame,
  resize: () => applySize(true),
  get pace() { return 1000 / targetMs(); },
  get refresh() { return 1000 / nativeMs; },
};

// First values, before anybody reads them.
q.scale = known && !robot ? Math.min(1, Math.max(0.5, known.scale || 1)) : { low: 0.875, medium: 0.875, high: 1, ultra: 1 }[tierNow()];
useTier();

if (inBrowser) {
  let queued = false;
  const whichScreen = () => [screen?.width, screen?.height, devicePixelRatio].join();
  let onScreen = whichScreen();
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (onScreen !== whichScreen()) { onScreen = whichScreen(); nativeMs = FALLBACK_MS; half = false; rawN = 0; } // moved to another monitor
      applySize(true);
      restart(performance.now(), 500);
    });
  };
  addEventListener('resize', later);
  document.addEventListener('fullscreenchange', later);
  const watchDpr = () => {
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => { later(); watchDpr(); }, { once: true });
  };
  try { watchDpr(); } catch { /* resize covers most of it */ }
  addEventListener('pagehide', remember);

  let first = true, waiting = 0;
  settings.on('*', (key) => {
    if (first) return;
    if (key !== 'quality' && key !== 'resScale' && key !== 'fpsCap') return;
    // The player decided something: forget what we had concluded so far.
    accepted = 0; acceptedFor = 90000; ceilingUntil = 0; ceilingFor = 60000; trial = null; half = false; ecoAgain = 0; ecoWait = 30000;
    if (key === 'quality') {
      clearTimeout(waiting);
      // Walking through the list must not rebuild the picture at every step: wait until the choice stands still.
      waiting = setTimeout(() => { eco = 0; useTier(); applySize(true); restart(performance.now(), 1000); }, 450);
      return;
    }
    if (key === 'resScale' && settings.get('resScale') === 'dynamic') q.scale = 1;
    if (key === 'resScale') applySize(true);
    restart(performance.now(), 800);
  });
  first = false;
  applySize(true);
}

// ------------------------------------------------------------------ the module the game loads
export default function create(G) {
  game = G;
  G.settings = settings;
  G.saveSettings = () => { settings.save(); G.bus?.emit?.('settings', settings); };
  G.quality = q.tier === 'ultra' ? 'high' : q.tier;
  settings.on('*', () => G.bus?.emit?.('settings', settings));

  return {
    quality,
    q,
    gate,
    init() {
      // Everybody is listening now, and nothing heavy has been built yet: say once which tier we start with.
      G.bus?.emit?.('quality', { level: G.quality, q });
      // Time the whole picture on the graphics chip, whoever draws it.
      for (const [owner, name] of [[G.render, 'frame'], [G.post, 'render']]) {
        const draw = owner && owner[name];
        if (typeof draw !== 'function' || draw.timed) continue;
        const timed = function timed(dt) {
          gpuBegin();
          try { return draw.call(owner, dt); } finally {
            gpuEnd();
            const ms = performance.now() - frameStart;
            if (ms < 120) stats.cpuMs += (ms - stats.cpuMs) * 0.08; // longer than that is loading, not playing
          }
        };
        timed.timed = true;
        try { owner[name] = timed; } catch { /* sealed object: frame times alone do it */ }
        break;
      }
    },
    update() { frame(performance.now()); },
    state(now, before) {
      if (now === 'title' && before === 'boot' && !robot && noChip) {
        notice('This browser is drawing without your graphics chip, so the game will be slow. Turn on “hardware acceleration” in the browser’s settings.', 14);
      }
      // Scenes start with a burst of work that says nothing about the fight.
      restart(performance.now(), 900);
      triedUpAt = 0;
      if (now === 'dead' || now === 'won' || now === 'title') remember();
    },
  };
}
