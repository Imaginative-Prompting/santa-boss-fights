// Brings the files named in src/manifest.js to life: import (side by side) → create(G) in order → init() → hook lists for the game loop.
// Whatever a file throws, at whatever moment, costs that file and never the game.
import { MODULES, CLIPS } from './manifest.js';
import { G, report } from './core/game.js';

let importing = null;

/** Imports everything once. → { mods: { 'world/snow': module | null }, entries: [{ key, order, path }] }. Fills G.clips.boss / G.clips.player. */
export function importAll(onProgress = () => {}) {
  return importing || (importing = (async () => {
    const mods = {};
    const total = MODULES.length + CLIPS.length || 1;
    let n = 0;
    await Promise.all([...MODULES, ...CLIPS].map(async ({ path }) => {
      try { mods[path] = await import(`./${path}.js`); }
      catch (err) { mods[path] = null; report(path, err); }
      onProgress(++n / total);
    }));

    // Clips are ready before any create() runs, so the characters find them there.
    G.clips = G.clips || {};
    for (const { who, path } of CLIPS) {
      const list = mods[path]?.default;
      const all = (G.clips[who] = G.clips[who] || []);
      if (Array.isArray(list)) all.push(...list);
      else if (list && typeof list === 'object') for (const [name, clip] of Object.entries(list)) all.push({ name, ...clip });
      else if (mods[path]) report(path, new Error('a clips file needs "export default { name: clip }" or "[ ...clips ]"'));
    }
    return { mods, entries: MODULES };
  })());
}

const HOOKS = ['fixed', 'update', 'late', 'reset', 'state'];
const LIMIT = 30;
const breathe = () => new Promise((go) => setTimeout(go));

/**
 * const hooks = await loadAll(G, (part, label) => ...);
 * hooks.fixed(dt), .update(dt), .late(dt), .reset(), .state(now, prev) call that function of every module, in order.
 * A module whose function throws 30 times in a row is switched off (hooks.modules[i].off). hooks.modules: [{ key, path, m, off }].
 * hooks.cost: with ?dev or ?perf, milliseconds per call (smoothed) by "key.hook".
 */
export async function loadAll(g = G, onProgress = () => {}) {
  const { mods, entries } = await importAll((part) => onProgress(part * 0.4, 'code'));

  const live = [];
  let since = performance.now();
  for (let i = 0; i < entries.length; i++) {
    const { key, order, path } = entries[i];
    const make = mods[path]?.default;
    if (typeof make !== 'function') {
      if (mods[path]) report(path, new Error('needs "export default function create(G)"'));
      continue;
    }
    const t0 = performance.now();
    try {
      const m = make(g) || {};
      g[key] = m;
      live.push({ key, order, path, m, off: false, fails: 0, createMs: performance.now() - t0, initMs: 0 });
    } catch (err) { report(`${path}:create`, err); }
    if (performance.now() - since > 24) { onProgress(0.4 + ((i + 1) / entries.length) * 0.35, key); await breathe(); since = performance.now(); }
  }

  // One after the other: an init may rely on the ones before it. One that hangs must not keep everybody out.
  let k = 0;
  for (const one of live) {
    if (typeof one.m.init === 'function') {
      const t0 = performance.now();
      let timer = 0;
      try {
        await Promise.race([one.m.init(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('init() took more than 20 s, going on without it')), 20000); })]);
      } catch (err) { report(`${one.path}:init`, err); }
      clearTimeout(timer);
      one.initMs = performance.now() - t0;
      if (performance.now() - since > 24) { await breathe(); since = performance.now(); }
    }
    onProgress(0.75 + (++k / live.length) * 0.25, one.key);
  }

  const measure = g.params && (g.params.has('dev') || g.params.has('perf'));
  const cost = {};
  const hooks = { modules: live, cost };
  for (const hook of HOOKS) {
    // reset() and state() belong to every module, also one that was switched off: a restart gives it another chance.
    const always = hook === 'reset' || hook === 'state';
    hooks[hook] = (a, b) => {
      for (let i = 0; i < live.length; i++) {
        const one = live[i];
        if (typeof one.m[hook] !== 'function' || (one.off && !always)) continue;
        const t0 = measure ? performance.now() : 0;
        try {
          one.m[hook](a, b);
          if (hook === 'reset') { one.off = false; one.fails = 0; }
          else if (one.fails && !always) one.fails--;
        } catch (err) {
          report(`${one.path}:${hook}`, err);
          if (!always && (one.fails += 2) > LIMIT * 2) { one.off = true; report(one.path, new Error('switched off after too many errors')); }
        }
        if (measure) { const name = `${one.key}.${hook}`; cost[name] = (cost[name] || 0) * 0.95 + (performance.now() - t0) * 0.05; }
      }
    };
  }
  return hooks;
}
