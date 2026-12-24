// @module key=cineui order=69
// What lies over the picture in every cinematic: black bars, fades, the name card, a quiet "skip".
//   G.cineui.bars(on, sec)      G.cineui.fade(0..1, sec)      G.cineui.skipHint(on)
//   G.cineui.card(title, sub, sec, { tone: 'gold' | 'fire' | 'dawn' })
const CSS = `
#cineui{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:40;contain:strict}
#cineui .cb{position:absolute;left:0;right:0;height:10.6vh;background:#020307;transform:scaleY(0);will-change:transform}
#cineui .cb.t{top:-1px;transform-origin:50% 0}
#cineui .cb.b{bottom:-1px;transform-origin:50% 100%}
#cineui .cf{position:absolute;inset:0;background:#010205;opacity:0;will-change:opacity}
#cineui .cc{position:absolute;left:0;right:0;top:60.5vh;text-align:center;opacity:0;will-change:opacity,transform;color:var(--c1)}
#cineui .cc::before{content:"";position:absolute;left:50%;top:50%;width:92vw;height:34vh;transform:translate(-50%,-50%);z-index:-1;
  background:radial-gradient(closest-side,rgba(3,5,12,.66),rgba(3,5,12,.34) 52%,rgba(3,5,12,0))}
#cineui .cc h1{margin:0;font:500 calc(var(--u,1px)*132)/1 var(--f-display,Georgia,serif);letter-spacing:.015em;color:var(--c1);
  text-shadow:0 0 calc(var(--u,1px)*34) var(--c2),0 calc(var(--u,1px)*3) calc(var(--u,1px)*10) #000a}
#cineui .cc p{margin:calc(var(--u,1px)*20) 0 0;font:400 calc(var(--u,1px)*31)/1 var(--f-caps,Georgia,serif);letter-spacing:.3em;text-indent:.3em;color:var(--c3);
  text-shadow:0 calc(var(--u,1px)*2) calc(var(--u,1px)*8) #000c}
#cineui .cc i{display:block;height:calc(var(--u,1px)*2);width:calc(var(--u,1px)*860);max-width:74vw;margin:calc(var(--u,1px)*20) auto 0;transform:scaleX(0);
  background:linear-gradient(90deg,transparent,var(--c3) 22%,var(--c3) 78%,transparent);will-change:transform}
#cineui .cs{position:absolute;right:calc(var(--u,1px)*56);bottom:calc(10.6vh*.5);transform:translateY(50%);opacity:0;color:#d8c7a0;
  font:400 calc(var(--u,1px)*24)/1 var(--f-caps,Georgia,serif);letter-spacing:.1em;display:flex;align-items:center;gap:.5em;will-change:opacity}
`;
const TONES = {
  gold: ['#ffe9c0', 'rgba(255,170,80,.62)', '#d9a557'],
  fire: ['#ffd2a0', 'rgba(255,84,20,.85)', '#ff7a2e'],
  dawn: ['#fff3da', 'rgba(255,214,150,.7)', '#e8c078'],
};

export default function create(G) {
  if (typeof document === 'undefined') return {};
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.id = 'cineui';
  root.innerHTML = '<div class="cf"></div><div class="cb t"></div><div class="cb b"></div><div class="cc"><h1></h1><i></i><p></p></div><div class="cs"><k-glyph action="interact"></k-glyph><span>skip</span></div>';
  (G.uiRoot || document.getElementById('ui') || document.body).appendChild(root);
  const $ = (s) => root.querySelector(s);
  const black = $('.cf'), top = $('.cb.t'), bottom = $('.cb.b'), card = $('.cc'), h1 = $('.cc h1'), sub = $('.cc p'), rule = $('.cc i'), hint = $('.cs');

  // plain numbers, moved every frame in real time (so pausing and slow motion never leave a half-finished CSS animation)
  const bar = { v: 0, to: 0, k: 1 }, dark = { v: 0, to: 0, k: 1 }, skip = { v: 0, to: 0, k: 3 };
  const c = { on: false, t: 0, dur: 0 };
  let shown = '';
  const step = (o, dt) => { if (o.v === o.to) return false; const d = o.to - o.v, m = o.k * dt; o.v = Math.abs(d) <= m ? o.to : o.v + Math.sign(d) * m; return true; };
  const s = (x) => x * x * (3 - 2 * x), clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  const api = {
    el: root,
    bars(on, sec = 0.7) { bar.to = on ? 1 : 0; bar.k = 1 / Math.max(0.01, sec); },
    fade(to, sec = 0.5) { dark.to = clamp(to); if (sec <= 0) { dark.v = dark.to; black.style.opacity = dark.v; } else dark.k = Math.max(0.05, Math.abs(dark.to - dark.v)) / sec; },
    card(title, line = '', sec = 3.6, { tone = 'gold' } = {}) {
      const q = TONES[tone] || TONES.gold;
      root.style.setProperty('--c1', q[0]); root.style.setProperty('--c2', q[1]); root.style.setProperty('--c3', q[2]);
      h1.textContent = title; sub.textContent = line; c.on = true; c.t = 0; c.dur = sec;
    },
    hideCard() { if (c.on) c.t = Math.max(c.t, c.dur - 0.5); },
    skipHint(on) { skip.to = on ? 0.85 : 0; },
    clear() { bar.to = 0; dark.to = 0; dark.k = 3; skip.to = 0; },
    get dark() { return dark.v; }, get cardOn() { return c.on; }, get barsOn() { return bar.v > 0.01; },
    update() {
      const dt = G.paused ? 0 : Math.min(0.1, G.rdt || 0);
      if (step(bar, dt)) { const v = `scaleY(${s(bar.v).toFixed(4)})`; top.style.transform = v; bottom.style.transform = v; }
      if (step(dark, dt)) black.style.opacity = s(dark.v).toFixed(3);
      if (step(skip, dt)) hint.style.opacity = skip.v.toFixed(3);
      if (c.on) {
        c.t += dt;
        const a = clamp(c.t / 0.5), out = clamp((c.dur - c.t) / 0.6), o = s(a) * s(out);
        card.style.opacity = o.toFixed(3);
        card.style.transform = `scale(${(1.035 - 0.035 * (1 - Math.pow(1 - clamp(c.t / 1.6), 3)) + c.t * 0.004).toFixed(4)})`;
        rule.style.transform = `scaleX(${(1 - Math.pow(1 - clamp((c.t - 0.12) / 1.1), 4)).toFixed(4)})`;
        sub.style.opacity = s(clamp((c.t - 0.45) / 0.7)).toFixed(3);
        if (c.t >= c.dur) { c.on = false; card.style.opacity = '0'; }
      }
      const d = bar.v || dark.v || skip.v || c.on ? 'block' : 'none';
      if (d !== shown) { shown = d; root.style.display = d; }
    },
    state(now) { if (now === 'fight' || now === 'title') { bar.to = 0; bar.k = 1 / 0.7; skip.to = 0; if (now === 'fight') { dark.to = 0; dark.k = 3; } } },
    reset() { bar.to = 0; bar.k = 3; skip.to = 0; if (c.on) c.t = Math.max(c.t, c.dur - 0.25); },
  };
  return api;
}
