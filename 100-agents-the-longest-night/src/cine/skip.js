// "Hold to skip" and the two black bars of a scene, the same in every cinematic. Works with keys, mouse and controller.
//
//   const skip = createSkip(G, { after: 1.4, hold: 0.7 });
//   skip.start();  each frame: if (skip.update(realDt)) ...skip the scene...;  skip.stop();
//   const bars = createBars(G);  bars.show();  bars.hide(seconds);
const CODES = ['Enter', 'NumpadEnter', 'Space', 'KeyE', 'Mouse0', 'A', 'START'];

export function createSkip(G, { after = 1.4, hold = 0.7 } = {}) {
  let el = null, bar = null, t = 0, held = 0, armed = false, on = false, shown = -1;

  function build() {
    el = document.createElement('div');
    el.style.cssText = 'position:absolute;right:3.2vw;bottom:3.4vh;display:flex;align-items:center;gap:.7em;opacity:0;transition:opacity .25s;'
      + 'font:400 20px var(--f-caps,serif);letter-spacing:.08em;color:#d8c7a0;pointer-events:none;z-index:40';
    el.innerHTML = '<k-glyph action="interact"></k-glyph><span>hold to skip</span>'
      + '<span style="position:relative;width:92px;height:2px;background:rgba(216,199,160,.22)">'
      + '<i style="position:absolute;inset:0;background:#c8923e;transform-origin:0 50%;transform:scaleX(0)"></i></span>';
    bar = el.querySelector('i');
    (G.uiRoot || document.body).appendChild(el);
  }
  function draw(k) {
    if (!el) { if (k <= 0) return; build(); }
    if (k === shown) return;
    shown = k;
    el.style.opacity = k > 0 ? '1' : '0';
    bar.style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`;
  }
  const down = () => {
    const i = G.input;
    if (!i) return false;
    try {
      for (const c of CODES) if (i.isDown?.(c)) return true;
      return !!i.held?.('interact');
    } catch { return false; }
  };

  return {
    start() { on = true; t = 0; held = 0; armed = false; draw(0); },
    // true once, when the player has held a button long enough. A button that was already down does not count.
    update(dt) {
      if (!on) return false;
      t += dt;
      const d = down();
      if (!d) armed = true;
      held = d && armed && t > after ? held + dt : Math.max(0, held - dt * 3);
      draw(held > 0.1 ? held / hold : 0);
      if (held < hold) return false;
      this.stop();
      return true;
    },
    stop() { on = false; held = 0; draw(0); },
  };
}

export function createBars(G) {
  let a = null, b = null;
  function build() {
    [a, b] = ['top', 'bottom'].map((side) => {
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;left:0;right:0;${side}:0;height:9.5vh;background:#030407;pointer-events:none;z-index:30;`
        + `transform:translateY(${side === 'top' ? '-' : ''}101%);transition:transform .7s cubic-bezier(.2,.7,.2,1)`;
      (G.uiRoot || document.body).appendChild(d);
      return d;
    });
    void a.offsetHeight;
  }
  return {
    show(sec = 0.7) {
      if (!a) build();
      for (const d of [a, b]) { d.style.transitionDuration = sec + 's'; d.style.transform = 'translateY(0)'; }
    },
    hide(sec = 0.9) {
      if (!a) return;
      for (const [d, s] of [[a, '-'], [b, '']]) { d.style.transitionDuration = sec + 's'; d.style.transform = `translateY(${s}101%)`; }
    },
  };
}
