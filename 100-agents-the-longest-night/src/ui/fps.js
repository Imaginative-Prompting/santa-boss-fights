// @module key=fps order=95
// The small frame rate counter in the corner. Off until the player turns it on (Settings, Picture, Show frame rate).
import { settings } from '../settings.js';
import { quality } from '../quality.js';

export default function create(G) {
  let box = null;
  let on = false;
  let since = 0, frames = 0;

  const show = (v) => {
    on = v;
    if (v && !box) {
      box = document.createElement('div');
      box.setAttribute('aria-hidden', 'true');
      box.style.cssText =
        'position:fixed;right:10px;bottom:5px;z-index:75;pointer-events:none;white-space:pre;text-align:right;' +
        'font:500 12px/1.35 ui-monospace,"SF Mono",Menlo,Consolas,monospace;color:#cfe0f2;opacity:.78;' +
        'text-shadow:0 1px 2px #000,0 0 4px #000;font-variant-numeric:tabular-nums';
      (document.getElementById('ui') || document.body).appendChild(box);
    }
    if (box) box.style.display = v ? 'block' : 'none';
  };
  settings.on('showFps', show);

  return {
    update() {
      if (!on) return;
      frames++;
      const now = performance.now();
      if (now - since < 400) return;
      const fps = (frames * 1000) / (now - since), s = quality.stats, z = quality.size;
      const fresh = since > 0;
      since = now;
      frames = 0;
      if (!fresh) return;
      // One line, below the row of key hints.
      box.textContent = Math.round(fps) + ' fps   ' + z.w + ' × ' + z.h + '   ' + quality.q.tier + (quality.q.eco ? ' −' + quality.q.eco : '') +
        (s.gpuMs ? '   ' + s.gpuMs.toFixed(1) + ' ms' : '');
    },
  };
}
