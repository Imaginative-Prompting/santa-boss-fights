// @module key=ui order=5
// Root of everything drawn over the game: layers, sizes, small helpers, and the one way menus are steered.
export const ORDER = { hud: 10, list: 20, prompts: 25, subs: 30, cine: 35, end: 40, death: 40, victory: 41, menu: 50, title: 50, pause: 60, fade: 70, load: 80 };

const root = document.getElementById('ui') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'ui' }));

if (!document.querySelector('link[data-ui]')) {
  for (const file of ['fonts.css', 'ui.css']) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.dataset.ui = file; link.href = new URL(file, import.meta.url).href;
    document.head.appendChild(link);
  }
}

/** ui.u = how many CSS pixels one design pixel (1920x1080) is right now. */
export const ui = { root, u: 1, w: innerWidth, h: innerHeight, get dpr() { return Math.min(2, devicePixelRatio || 1); } };
const scaleFns = new Set();
function measure() {
  const html = document.documentElement;
  // The one place that sizes the page: 1rem = 16 design pixels.
  html.style.fontSize = Math.max(6, 16 * Math.min(innerWidth / 1920, innerHeight / 1080)).toFixed(4) + 'px';
  ui.w = innerWidth; ui.h = innerHeight;
  ui.u = (parseFloat(getComputedStyle(html).fontSize) || 16) / 16;
  for (const fn of scaleFns) try { fn(ui); } catch (err) { console.error(err); }
}
addEventListener('resize', () => requestAnimationFrame(measure));
measure();
/** Called now and after every change of size. Returns the function that stops it. */
export function onScale(fn) { scaleFns.add(fn); try { fn(ui); } catch (err) { console.error(err); } return () => scaleFns.delete(fn); }
export function rescale() { measure(); }

/** layer('death') = a full-screen div at its place in the pile. The same name gives the same div. */
const layers = new Map();
export function layer(name, z = ORDER[name] ?? 45) {
  if (layers.has(name)) return layers.get(name);
  const div = document.createElement('div');
  div.className = `ui-layer ui-${name}`; div.style.zIndex = z;
  root.appendChild(div); layers.set(name, div);
  return div;
}

export function el(tag, cls = '', parent = null, text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

/** css('death', `...`) puts a module's own rules on the page, once. */
export function css(name, text) {
  if (document.querySelector(`style[data-ui="${name}"]`)) return;
  const style = document.createElement('style');
  style.dataset.ui = name; style.textContent = text;
  document.head.appendChild(style);
}

// ---------------------------------------------------------------- menus
let input = null, G = null;
const stack = [];
const sound = (name) => G?.bus?.emit(name, {});
// A menu that opens under a mouse lying still must not take the choice away from a controller: only a real move counts.
let mx = -1, my = -1, moved = false;
addEventListener('pointermove', (e) => { moved = mx >= 0 && (e.clientX !== mx || e.clientY !== my); mx = e.clientX; my = e.clientY; }, true);

import('../input.js').then((m) => {
  input = m.input || m.default;
  input?.on?.('nav', (d) => steer(d));      // input.js itself switches between fight and menu by G.state
}).catch(() => {
  // No input module: arrows and Enter still work.
  const keys = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Enter: 'confirm', Space: 'confirm', Escape: 'back' };
  addEventListener('keydown', (e) => { if (stack.length && keys[e.code]) { e.preventDefault(); steer(keys[e.code]); } });
});

function steer(d) {
  const menu = stack[stack.length - 1];
  if (menu && performance.now() >= menu.readyAt) menu.nav(d);
}

/**
 * openMenu({ items: [{ el, onSelect, onLeft, onRight, off }], onBack, onTab, onFocus, start, columns, delay })
 *   → { close(), focus(i), index, refresh(items) }
 * Arrows, WASD, Enter, Esc, mouse, D-pad, stick, A and B all steer it. The menu opened last gets the input.
 */
export function openMenu(opts) {
  let items = opts.items || [];
  const cols = opts.columns || 1;
  let index = -1, open = true, undo = [];

  function bind() {
    undo.forEach((fn) => fn()); undo = [];
    items.forEach((item, i) => {
      if (!item.el) return;
      item.el.classList.add('ui-item'); item.el.classList.toggle('ui-off', !!item.off);
      const over = () => { if (moved && open && stack[stack.length - 1] === menu && index !== i) focus(i); };
      const click = (e) => { e.preventDefault(); e.stopPropagation(); if (stack[stack.length - 1] !== menu || performance.now() < menu.readyAt) return; focus(i, true); select(); };
      item.el.addEventListener('pointermove', over); item.el.addEventListener('click', click);
      undo.push(() => { item.el.removeEventListener('pointermove', over); item.el.removeEventListener('click', click); });
    });
  }
  function focus(i, silent = false) {
    if (!items[i] || items[i].off) return;
    if (index !== i && index >= 0 && !silent) sound('ui:move');
    items[index]?.el?.classList.remove('ui-focus');
    index = i;
    items[i].el?.classList.add('ui-focus');
    items[i].el?.scrollIntoView?.({ block: 'nearest' });
    opts.onFocus?.(i, items[i]);
  }
  function step(by) {
    if (!items.length) return;
    let i = index;
    for (let n = 0; n < items.length; n++) {
      i = (i + by + items.length * 4) % items.length;
      if (!items[i].off) break;
    }
    focus(i);
  }
  function select() {
    const item = items[index];
    if (!item || item.off) return;
    sound('ui:ok'); item.onSelect?.(item);
  }
  const menu = {
    readyAt: performance.now() + (opts.delay ?? 140),
    get index() { return index; },
    focus,
    refresh(next) { if (next) items = next; bind(); focus(Math.max(0, Math.min(index, items.length - 1)), true); },
    /** Other entries, menu stays open. keep = entry to stand on (default: the first that is not off). */
    setItems(next, keep) {
      items.forEach((item) => item.el?.classList.remove('ui-focus'));
      items = next; index = -1; bind();
      focus(items[keep] && !items[keep].off ? keep : Math.max(0, items.findIndex((i) => !i.off)), true);
    },
    nav(d) {
      const item = items[index];
      if (d === 'up') step(-cols);
      else if (d === 'down') step(cols);
      else if (d === 'left') { if (item?.onLeft) { sound('ui:move'); item.onLeft(item); } else if (cols > 1) step(-1); }
      else if (d === 'right') { if (item?.onRight) { sound('ui:move'); item.onRight(item); } else if (cols > 1) step(1); }
      else if (d === 'confirm') select();
      else if (d === 'back') { if (opts.onBack) { sound('ui:back'); opts.onBack(); } }
      else if (d === 'tabL') opts.onTab?.(-1);
      else if (d === 'tabR') opts.onTab?.(1);
    },
    close() {
      if (!open) return;
      open = false; undo.forEach((fn) => fn());
      items.forEach((item) => item.el?.classList.remove('ui-focus'));
      const at = stack.indexOf(menu); if (at >= 0) stack.splice(at, 1);
    },
  };
  bind();
  stack.push(menu);
  focus(items[opts.start] && !items[opts.start].off ? opts.start : items.findIndex((i) => !i.off), true);
  return menu;
}
export const menuOpen = () => stack.length > 0;

// ---------------------------------------------------------------- fade
let fadeEl = null;
/** await fade(1, .4) → black; await fade(0, .8) → clear. */
export function fade(to, sec = 0.5) {
  fadeEl = fadeEl || el('div', 'ui-fade', layer('fade'));
  fadeEl.style.transition = `opacity ${sec}s ease`;
  void fadeEl.offsetWidth;
  fadeEl.style.opacity = to;
  return new Promise((done) => setTimeout(done, sec * 1000));
}

export default function create(game) {
  G = game;
  G.bus?.on?.('state', () => measure());
  return {
    ui, layer, el, css, onScale, openMenu, menuOpen, fade,
    /** Boss speech. Shown by src/ui/subs.js (key "subs"). */
    say(text, dur) { G.subs?.say?.(text, dur); },
    word(text, sec) { G.hud?.word?.(text, sec); },
  };
}
