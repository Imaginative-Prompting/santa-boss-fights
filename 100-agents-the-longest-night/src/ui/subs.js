// @module key=subs order=61
// What he says, at the foot of the screen, word by word as he says it.
//   listens to  boss:say { text, voice, mood, dur, delay, times }   (src/boss/speech.js and the cinematics emit it;
//                 times = when each word begins, put there by src/audio/voice.js)
//               voice:cut { text }                                 a blow cut him short: the line breaks off there too
//   G.subs.hide()
import { layer, el, css } from './ui.js';

const VOICES = new Set(['fire', 'rage', 'frail', 'stern', 'whisper', 'warm']);

export default function create(G) {
  css('subs', `
    .subs-line { position: absolute; left: 50%; bottom: calc(var(--u) * 158); transform: translateX(-50%); width: max-content; max-width: calc(var(--u) * 980);
      text-align: center; text-wrap: balance; font-family: var(--font-text); font-style: italic; font-size: calc(var(--u) * 37); line-height: 1.24; letter-spacing: .012em;
      color: #f3ead6; text-shadow: 0 0 calc(var(--u) * 3) #000, 0 calc(var(--u) * 1) calc(var(--u) * 5) #000d, 0 0 calc(var(--u) * 14) #000a, 0 0 calc(var(--u) * 30) #000c; opacity: 1; transition: opacity .55s ease; }
    .subs-line.gone { opacity: 0; }
    .subs-line span { display: inline-block; white-space: pre; opacity: 0; filter: blur(calc(var(--u) * 4)); transform: translateY(calc(var(--u) * 5)); transition: opacity .32s ease-out, filter .42s ease-out, transform .5s var(--slow); }
    .subs-line span.on { opacity: 1; filter: none; transform: none; }
    .subs-line.warm { color: #ffe3b0; }
    .subs-line.frail { color: #d5dfec; }
    .subs-line.stern { color: #f6e4d2; }
    .subs-line.fire, .subs-line.rage { color: #ffc58c; text-shadow: 0 0 calc(var(--u) * 3) #1a0500, 0 calc(var(--u) * 1) calc(var(--u) * 5) #000d, 0 0 calc(var(--u) * 13) #000b, 0 0 calc(var(--u) * 26) #ff5a1477; }
    .subs-line.rage { letter-spacing: .04em; }
    .subs-line.song { color: #cfe8ff; letter-spacing: .05em; word-spacing: .12em; text-shadow: 0 0 calc(var(--u) * 3) #000, 0 calc(var(--u) * 1) calc(var(--u) * 5) #000d, 0 0 calc(var(--u) * 20) #7fc4ff88; }
    .subs-line.song span.on:nth-child(4n+2) { transform: translateY(calc(var(--u) * -5)); }
    .subs-line.song span.on:nth-child(4n+3) { transform: translateY(calc(var(--u) * -9)); }
    .subs-line.song span.on:nth-child(4n+4) { transform: translateY(calc(var(--u) * -4)); }
    .ui-subs.cine .subs-line { bottom: calc(var(--u) * 148); font-size: calc(var(--u) * 42); }`);

  const root = layer('subs');
  // "Text and HUD size" in the settings
  G.settings?.on?.('hudScale', (v) => root.style.setProperty('--u', `calc(1rem / 16 * ${v})`));
  let now = null;      // { node, words: [span], times: [s], t, end }
  let wait = null;     // a line whose moment has not come yet

  function drop(node, soon) {
    if (!node) return;
    node.classList.add('gone');
    setTimeout(() => node.remove(), soon ? 90 : 620);
  }

  function hide(soon = false) {
    wait = null;
    if (now) { drop(now.node, soon); now = null; }
  }

  function show(p) {
    root.querySelectorAll('.subs-line').forEach((n) => n.remove());   // also one that is still fading out
    now = null;
    const text = String(p.text).replace(/\*/g, '').trim();
    if (!text || G.settings?.subtitles === false) return;
    const mood = VOICES.has(p.mood) ? p.mood : VOICES.has(p.voice) ? p.voice : '';
    const node = el('div', 'subs-line ' + (p.song ? 'song' : mood), root);
    const parts = text.split(/\s+/), words = [], times = [];
    // His own pace: long words take longer, a full stop is a breath, "..." is a long one.
    let at = 0;
    parts.forEach((w, i) => {
      words.push(el('span', '', node, w));
      if (i < parts.length - 1) node.appendChild(document.createTextNode(' '));
      times.push(at);
      at += 0.13 + w.length * 0.045 + (/(\.\.\.|…)$/.test(w) || w === '…' ? 0.55 : /[.!?]$/.test(w) ? 0.34 : /[,:;]$/.test(w) ? 0.16 : 0);
    });
    now = { node, words, times, length: at, p, t: 0, i: 0, scale: 0 };
    root.classList.toggle('cine', G.state === 'intro' || G.state === 'transition' || G.state === 'won' || G.state === 'dead');
  }

  G.bus.on('boss:say', (p) => {
    if (!p || !p.text) return;
    if (p.delay > 0.05 || G.cineui?.cardOn) wait = { p, t: p.delay || 0 }; else show(p);
  });
  G.bus.on('voice:cut', () => {
    if (!now || now.cut || now.i >= now.words.length || now.i < 1) return;
    if (G.rtime - (G.speech?.struckAt ?? G.rtime) > 0.25) {     // not your doing: his own swing took his breath. You still get to read it
      now.words.forEach((w) => w.classList.add('on')); now.i = now.words.length; now.cut = true; now.end = now.t + 1.3; return;
    }
    now.cut = true; now.end = now.t + 0.75;
    const w = now.words[now.i - 1]; w.textContent = w.textContent.replace(/[.,;:!?…]+$/, '') + '—';
    for (let i = now.i; i < now.words.length; i++) now.words[i].style.visibility = 'hidden';
  });
  G.bus.on('reset', () => hide(true));

  return {
    hide,
    get text() { return now ? now.p.text : ''; },
    update() {
      if (G.paused) return;
      const dt = Math.min(0.1, G.rdt || 0);
      // the big name card has the screen to itself
      if (wait && (wait.t -= dt) <= 0 && !G.cineui?.cardOn) { const { p } = wait; wait = null; show(p); }
      if (!now) return;
      // src/audio/voice.js puts the true length of the spoken line into p.dur, a moment after it was asked for.
      const dur = Math.max(1.5, now.p.dur || 2.4);
      const spoken = Math.max(0.3, Math.min(now.length, dur - 0.75));
      now.t += dt;
      if (now.cut) { if (now.t > now.end) hide(); return; }
      const T = now.p.times?.length >= now.words.length ? now.p.times : null;
      while (now.i < now.words.length && now.t >= (T ? T[now.i] - 0.04 : (now.times[now.i] * spoken) / now.length)) now.words[now.i++].classList.add('on');
      if (now.t > dur + 0.25) hide();
    },
    state(s) { if (s === 'title' || s === 'boot') hide(true); },
  };
}
