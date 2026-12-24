// The first script of the page: loading screen, all modules (src/loader.js), then start() in src/main.js.
// performance.getEntriesByType('mark') tells how long each step took (ln:...).
const params = new URLSearchParams(location.search);
const dev = params.has('dev');
/** Tests start without the "press any key" gate. */
const noGate = ['auto', 'bot', 'nogate', 'phase'].some((name) => params.has(name));

const step = (name) => { try { performance.mark('ln:' + name); } catch { /* only a measurement */ } };

const errors = (window.__errors = []);
const bootEl = document.getElementById('boot');
const devEl = document.getElementById('dev');

function note(where, err) {
  const msg = String((err && err.message) || err);
  const known = errors.find((e) => e.where === where && e.msg === msg);
  if (known) { known.count++; return; }
  errors.push({ where, msg, count: 1, stack: String((err && err.stack) || '').split('\n').slice(0, 5).join('\n') });
  console.error(`[${where}]`, err);
}
window.addEventListener('error', (e) => { if (e.error || e.message) note(`window ${(e.filename || '').split('/').pop()}:${e.lineno}`, e.error || e.message); });
window.addEventListener('unhandledrejection', (e) => note('promise', e.reason || 'rejected'));

// With ?dev, everything that went wrong is listed in a corner of the page.
if (dev) setInterval(() => {
  const all = [...errors, ...((window.GAME && window.GAME.errors) || [])];
  devEl.style.display = all.length ? 'block' : 'none';
  devEl.textContent = all.map((e) => `${e.count > 1 ? e.count + '× ' : ''}${e.where}: ${e.msg}`).join('\n');
}, 500);

// The loading screen is src/ui/loading.js. The plain bar in index.html stands in until it is there, and stays if it cannot be loaded.
let loading = null;
let share = 0;

async function openLoadingScreen() {
  try {
    loading = await import('./ui/loading.js');
    loading.setProgress(share);
    bootEl.remove();
  } catch (err) { loading = null; note('ui/loading', err); }
}
function progress(value, label) {
  share = Math.max(share, Math.min(1, value || 0));
  try {
    if (loading) loading.setProgress(share, label);
    else bootEl.querySelector('.bar i').style.transform = `scaleX(${share.toFixed(3)})`;
  } catch (err) { note('ui/loading', err); }
}
function fail(text) {
  if (loading && loading.fail) return loading.fail(text);
  bootEl.classList.add('fail');
  bootEl.querySelector('.msg').textContent = text;
}
/** Resolves when the player has pressed something (browsers want that before there is sound). */
async function waitForPlayer() {
  progress(1);
  try { if (loading && loading.ready && !noGate) await loading.ready(); } catch (err) { note('ui/loading', err); }
}
function closeLoadingScreen() {
  if (!loading) { bootEl.classList.add('gone'); setTimeout(() => bootEl.remove(), 1000); return; }
  try { if (loading.hide) loading.hide(noGate); } catch (err) { note('ui/loading', err); }
}

/** Asked only when the start has failed: a context costs time, and nearly everybody has WebGL 2. */
function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

async function boot() {
  const canvas = document.getElementById('game');
  const ui = document.getElementById('ui');
  step('boot');
  // The core is read and compiled while the letter is being laid on the table; everything else follows right behind the letter.
  const core = Promise.all([import('./loader.js'), import('./main.js'), import('./core/game.js')]);
  core.catch(() => {});              // reported below
  await openLoadingScreen();
  step('letter');

  try {
    const [{ importAll }, main, { G }] = await core;
    const { mods, entries } = await importAll((part) => progress(part * 0.4, 'code'));
    step('code');
    const game = await main.start({ canvas, ui, mods, entries, progress: (part, label) => progress(0.4 + part * 0.6, label) });
    step('started');
    document.body.classList.add('ready');
    window.__ready = true;
    await waitForPlayer();
    step('pressed');
    // The game loop, the title screen and its music start here. Then the loading screen goes, with the title already behind it.
    if (game && game.begin) await game.begin();
    G.begun = true;
    G.bus.emit('begin');
    window.__begun = true;
    closeLoadingScreen();
    step('begin');
  } catch (err) {
    note('start', err);
    if (window.__ready) return;
    fail(hasWebGL2() ? 'The night would not start. Reload the page to try again.'
      : 'This game needs WebGL 2. Turn on hardware acceleration in the settings of your browser, or open the game in a current Chrome, Edge, Firefox or Safari.');
  }
}

boot();
