// Everything the player can set, in one persisted store.
//
//   import { settings } from './settings.js'
//   settings.get('volMusic')            settings.set('volMusic', 0.5)
//   settings.step('quality', +1)        one notch (choice / slider), flips a toggle
//   settings.on('volMusic', v => ...)   calls you at once with the current value, then on every change; returns off()
//   settings.on('*', (key, v) => ...)   every change (no first call)
//   settings.text('volMusic')           the value as the player reads it ("50%")
//   settings.schema / settings.groups   what the settings screen draws
//
// No dependencies, no DOM needed: safe to import from anywhere (node too).

const STORE = 'the-longest-night.settings.1';

const pct = (v) => Math.round(v * 100) + '%';
const times = (v) => v.toFixed(2).replace(/0$/, '') + '×';

export const groups = [
  { id: 'video', label: 'Picture' },
  { id: 'audio', label: 'Sound' },
  { id: 'controls', label: 'Controls' },
  { id: 'gameplay', label: 'Comfort' },
];

export const schema = [
  // ---------------------------------------------------------------- picture
  {
    group: 'video', key: 'quality', label: 'Graphics quality', type: 'choice', def: 'auto',
    options: [
      { value: 'auto', label: 'Auto' },
      { value: 'low', label: 'Low' },
      { value: 'medium', label: 'Medium' },
      { value: 'high', label: 'High' },
      { value: 'ultra', label: 'Ultra' },
    ],
    help: 'Auto measures this computer and picks for you.',
  },
  {
    group: 'video', key: 'resScale', label: 'Resolution', type: 'choice', def: 'dynamic',
    options: [
      { value: 'dynamic', label: 'Dynamic' },
      { value: 0.5, label: '50%' },
      { value: 0.6, label: '60%' },
      { value: 0.7, label: '70%' },
      { value: 0.8, label: '80%' },
      { value: 0.9, label: '90%' },
      { value: 1, label: '100%' },
    ],
    help: 'Dynamic lowers the resolution for a moment when the fight gets heavy, so it stays smooth.',
  },
  {
    group: 'video', key: 'fpsCap', label: 'Frame rate', type: 'choice', def: 'auto',
    options: [
      { value: 'auto', label: 'Auto' },
      { value: 60, label: '60' },
      { value: 30, label: '30' },
      { value: 'display', label: 'Unlimited' },
    ],
    help: 'Auto keeps an even pace. Unlimited runs as fast as the screen allows.',
  },
  {
    group: 'video', key: 'brightness', label: 'Brightness', type: 'slider', def: 1, min: 0.7, max: 1.5, step: 0.05, format: pct,
    help: 'Raise it if the night is too dark to read his hands.',
  },
  {
    group: 'video', key: 'fov', label: 'Field of view', type: 'slider', def: 1, min: 0.85, max: 1.25, step: 0.05, format: pct,
    help: 'Wider shows more of the ring, narrower brings him closer.',
  },
  {
    group: 'video', key: 'fullscreen', label: 'Full screen', type: 'toggle', def: false, transient: true,
    help: 'Alt + Enter does the same.',
  },
  {
    group: 'video', key: 'showFps', label: 'Show frame rate', type: 'toggle', def: false,
    help: 'A small counter in the corner.',
  },
  // ---------------------------------------------------------------- sound
  { group: 'audio', key: 'volMaster', label: 'Everything', type: 'slider', def: 0.9, min: 0, max: 1, step: 0.05, format: pct, help: 'Overall volume.' },
  { group: 'audio', key: 'volMusic', label: 'Music', type: 'slider', def: 0.8, min: 0, max: 1, step: 0.05, format: pct, help: 'Choir, bells and organ.' },
  { group: 'audio', key: 'volSfx', label: 'Effects', type: 'slider', def: 1, min: 0, max: 1, step: 0.05, format: pct, help: 'Steel, snow and wind.' },
  { group: 'audio', key: 'volVoice', label: 'Voice', type: 'slider', def: 1, min: 0, max: 1, step: 0.05, format: pct, help: 'What he says to you.' },
  // ---------------------------------------------------------------- controls
  { group: 'controls', key: 'mouseSens', label: 'Mouse sensitivity', type: 'slider', def: 1, min: 0.2, max: 3, step: 0.1, format: times, help: 'How fast the mouse turns the camera.' },
  { group: 'controls', key: 'padSens', label: 'Stick sensitivity', type: 'slider', def: 1, min: 0.3, max: 2.5, step: 0.1, format: times, help: 'How fast the right stick turns the camera.' },
  { group: 'controls', key: 'padDeadzone', label: 'Stick dead zone', type: 'slider', def: 0.15, min: 0.05, max: 0.4, step: 0.05, format: pct, help: 'Raise it if the camera or the knight drifts on its own.' },
  { group: 'controls', key: 'invertY', label: 'Invert camera up / down', type: 'toggle', def: false, help: 'For mouse and right stick.' },
  { group: 'controls', key: 'invertX', label: 'Invert camera left / right', type: 'toggle', def: false, help: 'For mouse and right stick.' },
  { group: 'controls', key: 'rumble', label: 'Controller rumble', type: 'slider', def: 1, min: 0, max: 1, step: 0.1, format: (v) => (v <= 0.001 ? 'Off' : pct(v)), help: 'Heavy blows and perfect timing, felt in the hands.' },
  // ---------------------------------------------------------------- comfort
  { group: 'gameplay', key: 'camShake', label: 'Camera shake', type: 'slider', def: 1, min: 0, max: 1, step: 0.1, format: (v) => (v <= 0.001 ? 'Off' : pct(v)), help: 'How hard his blows shake the view.' },
  { group: 'gameplay', key: 'reduceFlash', label: 'Reduce flashes', type: 'toggle', def: false, help: 'Softens bright flashes and full-screen colour.' },
  { group: 'gameplay', key: 'subtitles', label: 'Subtitles', type: 'toggle', def: true, help: 'What he says, in writing.' },
  { group: 'gameplay', key: 'hudScale', label: 'Text and HUD size', type: 'slider', def: 1, min: 0.8, max: 1.3, step: 0.05, format: pct, help: 'Everything written or drawn over the picture.' },
];

const defs = new Map(schema.map((d) => [d.key, d]));
const values = Object.create(null);
const listeners = new Map(); // key -> Set<fn>
let saveTimer = 0;

function clean(def, v) {
  if (def.type === 'toggle') return !!v;
  if (def.type === 'slider') {
    let n = Number(v);
    if (!Number.isFinite(n)) return def.def;
    n = Math.min(def.max, Math.max(def.min, n));
    n = def.min + Math.round((n - def.min) / def.step) * def.step;
    return Math.min(def.max, Math.max(def.min, +n.toFixed(4)));
  }
  // choice: tolerate "0.5" for 0.5, coming from html inputs or an old save
  const hit = def.options.find((o) => o.value === v) || def.options.find((o) => String(o.value) === String(v));
  return hit ? hit.value : def.def;
}

function load() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORE) || 'null');
  } catch { /* private window, blocked storage or a broken save: play with the defaults */ }
  for (const d of schema) {
    const has = saved && !d.transient && Object.prototype.hasOwnProperty.call(saved, d.key);
    values[d.key] = has ? clean(d, saved[d.key]) : d.def;
  }
}

function saveNow() {
  saveTimer = 0;
  const out = {};
  for (const d of schema) if (!d.transient && values[d.key] !== d.def) out[d.key] = values[d.key];
  try {
    localStorage.setItem(STORE, JSON.stringify(out));
  } catch { /* fine: the settings last until the page closes */ }
}

function saveSoon() {
  if (saveTimer || typeof setTimeout === 'undefined') return;
  saveTimer = setTimeout(saveNow, 250);
}

function emit(key, v, old) {
  for (const name of [key, '*']) {
    const set = listeners.get(name);
    if (!set) continue;
    for (const fn of [...set]) {
      try {
        if (name === '*') fn(key, v, old);
        else fn(v, old);
      } catch (err) {
        console.error('settings listener for "' + key + '" failed', err);
      }
    }
  }
}

export const settings = {
  schema,
  groups,

  def: (key) => defs.get(key),

  get(key) {
    if (key in values) return values[key];
    console.warn('settings: unknown key "' + key + '"');
    return undefined;
  },

  set(key, v) {
    const d = defs.get(key);
    if (!d) {
      console.warn('settings: unknown key "' + key + '"');
      return undefined;
    }
    const next = clean(d, v);
    const old = values[key];
    if (next === old) return next;
    values[key] = next;
    if (!d.transient) saveSoon();
    emit(key, next, old);
    return next;
  },

  // One notch left (-1) or right (+1). Choices wrap around, sliders stop at their ends, toggles flip.
  step(key, dir) {
    const d = defs.get(key);
    if (!d) return undefined;
    const v = values[key];
    if (d.type === 'toggle') return this.set(key, !v);
    if (d.type === 'slider') return this.set(key, v + Math.sign(dir) * d.step);
    const n = d.options.length;
    const i = Math.max(0, d.options.findIndex((o) => o.value === v));
    return this.set(key, d.options[(i + Math.sign(dir) + n) % n].value);
  },

  text(key) {
    const d = defs.get(key);
    if (!d) return '';
    const v = values[key];
    if (d.type === 'toggle') return v ? 'On' : 'Off';
    if (d.type === 'slider') return d.format ? d.format(v) : String(v);
    const o = d.options.find((x) => x.value === v);
    return o ? o.label : '';
  },

  // 0..1 along the slider, for drawing the bar
  fraction(key) {
    const d = defs.get(key);
    if (!d || d.type !== 'slider') return 0;
    return (values[key] - d.min) / (d.max - d.min);
  },

  isDefault: (key) => defs.has(key) && values[key] === defs.get(key).def,

  reset(group) {
    for (const d of schema) if (!d.transient && (!group || d.group === group)) this.set(d.key, d.def);
  },

  on(key, fn) {
    let set = listeners.get(key);
    if (!set) listeners.set(key, (set = new Set()));
    set.add(fn);
    if (key !== '*' && key in values) {
      try { fn(values[key]); } catch (err) { console.error('settings listener for "' + key + '" failed', err); }
    }
    return () => set.delete(fn);
  },

  save: saveNow,
};

// The short names from the contract (G.settings.volume, .music, .sens, ...) read and write the same values.
const SHORT = {
  volume: 'volMaster', music: 'volMusic', sfx: 'volSfx', voice: 'volVoice', sens: 'mouseSens', shake: 'camShake',
  quality: 'quality', invertY: 'invertY', invertX: 'invertX', rumble: 'rumble', brightness: 'brightness',
  subtitles: 'subtitles', reduceFlash: 'reduceFlash', hudScale: 'hudScale', padSens: 'padSens', mouseSens: 'mouseSens',
};
for (const [name, key] of Object.entries(SHORT)) {
  Object.defineProperty(settings, name, { get: () => values[key], set: (v) => { settings.set(key, v); }, enumerable: true });
}

load();

// ---------------------------------------------------------------- full screen
// The browser owns this one (Esc leaves it at any time), so the value follows the page, not the other way round.
if (typeof document !== 'undefined' && document.documentElement) {
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  let following = false;
  const follow = () => {
    following = true;
    settings.set('fullscreen', isFull());
    following = false;
  };
  document.addEventListener('fullscreenchange', follow);
  document.addEventListener('webkitfullscreenchange', follow);

  settings.on('fullscreen', (want) => {
    if (following || want === isFull()) return; // also covers the first call, right now
    const root = document.documentElement;
    try {
      const call = want
        ? (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen?.())
        : (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen?.());
      if (call && call.catch) call.catch(follow);
    } catch {
      follow();
    }
  });

  addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && e.altKey) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) settings.step('fullscreen', 1);
    }
  }, true);

  addEventListener('pagehide', () => { if (saveTimer) saveNow(); });
}

export default settings;
