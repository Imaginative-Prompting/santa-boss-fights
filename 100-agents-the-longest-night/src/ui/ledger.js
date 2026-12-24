// "His list": everything he has written about you, over all your nights. Opened from the title.
//   const page = openLedger(G, onClose)    page.update(dt) every frame    page.close()
// owner: title
import { layer, el, css, openMenu, ui } from './ui.js';
import { createScribe, paintParchment, measure } from './quill.js';
import { ownedGifts, SHELF, GIFTS } from './gifts.js';
import { entry } from '../text.js';

const W = 1300, H = 930, INK = '#1a1410', RED = '#8c1a1c', GOLD = '#7d4d08';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
let paper = null;

css('ledger', `
.ledger { opacity: 0; transition: opacity .35s ease; background: radial-gradient(90% 90% at 50% 45%, #05081199 0%, #050811e8 100%); }
.ledger.on { opacity: 1; }
.ledger-page { position: absolute; left: 50%; top: 50%; width: calc(var(--u) * ${W}); height: calc(var(--u) * ${H}); margin: calc(var(--u) * ${-H / 2 - 14}) 0 0 calc(var(--u) * ${-W / 2}); transform: translateY(calc(var(--u) * 30)) rotate(-.5deg); transition: transform .6s var(--slow); color: #1a1410; }
.ledger.on .ledger-page { transform: none; }
.ledger-page canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.ledger-page > div { position: absolute; }
.ledger-h { left: 0; right: 0; top: calc(var(--u) * 58); text-align: center; font: 700 calc(var(--u) * 64)/1 var(--font-display); }
.ledger-c { font: 400 calc(var(--u) * 25)/1 var(--font-caps); letter-spacing: .1em; color: #5a3d1c; }
.ledger-c i { position: absolute; left: 0; right: 0; top: calc(var(--u) * 36); height: calc(var(--u) * 1.5); background: linear-gradient(90deg, #5a3d1c, #5a3d1c00); }
.ledger-sum { left: calc(var(--u) * 110); right: calc(var(--u) * 110); bottom: calc(var(--u) * 58); text-align: center; font: italic 400 calc(var(--u) * 25)/1.3 var(--font-text); color: #3a2514; }
.ledger-gifts { right: calc(var(--u) * 104); top: calc(var(--u) * 640); width: calc(var(--u) * 330); display: flex; flex-wrap: wrap; justify-content: flex-end; gap: calc(var(--u) * 6); }
.ledger-gifts img { width: calc(var(--u) * 76); height: calc(var(--u) * 76); object-fit: contain; filter: drop-shadow(0 calc(var(--u) * 3) calc(var(--u) * 4) #2a120066); }
.ledger-back { position: absolute; left: 50%; bottom: calc(var(--u) * 20); transform: translateX(-50%); font-family: var(--font-caps); font-size: calc(var(--u) * 28); letter-spacing: .06em; white-space: nowrap; }
.ledger-back k-glyph { margin-right: .5em; }
`);

function nights() { try { const a = JSON.parse(localStorage.getItem('tln.nights') || '[]'); return Array.isArray(a) ? a.filter((x) => x >= 0 && x <= 1) : []; } catch { return []; } }
const plural = (n, one, many) => `${n === 1 ? 'once' : n === 2 ? 'twice' : n + ' ' + many}`;

/** Is there anything on the list yet? */
export function hasLedger(G) { const m = G.list?.memory; return !!m && (m.deaths > 0 || m.wins > 0); }

export function openLedger(G, onClose) {
  const root = layer('ledger', 61); root.classList.add('ledger'); root.innerHTML = ''; root.hidden = false;
  const audio = (name, o) => { try { return G.audio?.play?.(name, o) || {}; } catch { return {}; } };
  const page = el('div', 'ledger-page', root), S = clamp(ui.u * ui.dpr, 0.5, 1.6);
  const canvas = el('canvas', '', page); canvas.width = Math.round(W * S); canvas.height = Math.round(H * S);
  const g = canvas.getContext('2d');
  paper = paper || paintParchment(W / 2, H / 2, { seed: 21, edge: 9, burn: 0.6 });
  const scribe = createScribe({ width: W, height: H, scale: S, quill: 210 });

  const m = G.list?.memory || { deaths: 0, wins: 0, sins: {}, nice: {} };
  const past = nights().slice(-30), best = past.length ? Math.max(...past) : 0;
  const top = (book) => Object.entries(book || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const bad = top(m.sins), good = top(m.nice), gifts = ownedGifts?.() || {};

  el('div', 'ledger-h', page, 'His list');
  const place = (node, x, y, w) => { node.style.left = `calc(var(--u) * ${x})`; node.style.top = `calc(var(--u) * ${y})`; node.style.width = `calc(var(--u) * ${w})`; el('i', '', node); return node; };
  place(el('div', 'ledger-c', page, 'Naughty'), 112, 168, 500);
  place(el('div', 'ledger-c', page, 'Nice'), 690, 168, 500);
  place(el('div', 'ledger-c', page, 'Your nights'), 112, 604, 640);
  const shelf = el('div', 'ledger-gifts', page);
  const mine = (SHELF || Object.keys(GIFTS || {})).filter((id) => gifts[id]?.pic);
  if (mine.length) { place(el('div', 'ledger-c', page, 'What he gave you'), 850, 604, 340); for (const id of mine) { const i = el('img', '', shelf); i.src = gifts[id].pic; i.alt = GIFTS[id]?.name || ''; } }

  // the quill writes the two columns, worst first; a line at a time, left and right in turn
  const write = (key, n, x, y, color) => {
    const text = entry(key, { n: 1 }); if (!text) return;
    const marks = Math.min(n, 10);
    let size = 30;
    while (size > 19 && measure(text, size) + size * (0.7 + 1.42 * Math.ceil(marks / 5)) > 540) size--;
    const id = scribe.write(text, { x, y, size, color, speed: 2.5, onStart() { audio('quill.write', { gain: 0.7, from: Math.random() * 2, fade: 0.03 }).stop?.(0.7); } });
    scribe.tally(id, marks, { color, speed: 2.6 });
  };
  for (let i = 0; i < 6; i++) {
    if (bad[i]) write(bad[i][0], bad[i][1], 118, 252 + i * 57, i === 0 ? RED : INK);
    if (good[i]) write(good[i][0], good[i][1], 696, 252 + i * 57, GOLD);
  }
  if (!bad.length) scribe.write(m.deaths || m.wins ? 'Nothing. He looked twice.' : 'Nothing yet.', { x: 118, y: 256, size: 30, color: INK, speed: 1.6 });
  if (!good.length) scribe.write(m.deaths || m.wins ? 'Nothing yet. He is waiting for it.' : 'Nothing yet.', { x: 696, y: 256, size: 30, color: INK, speed: 1.6 });

  const sum = [];
  if (m.deaths) sum.push(`Crossed out ${plural(m.deaths, 'once', 'times')}.`);
  if (best > 0 && !m.wins) sum.push(best > 0.985 ? 'One more blow would have done it.' : `At your best he had ${Math.max(1, Math.round((1 - best) * 100))} of a hundred left.`);
  if (m.wins) sum.push(`You brought the morning back ${plural(m.wins, 'once', 'times')}.`);
  const foot = el('div', 'ledger-sum', page, sum.join(' ') || 'Come in, and give him something to write.');

  // one candle for every night, as tall as you got; the one that got furthest still burns
  let t = 0;
  function candles() {
    const x0 = 118, base = 818, tall = 128, n = Math.max(past.length, 1), step = Math.min(34, 600 / Math.max(n, 14)), w = Math.min(15, step * 0.5);
    g.strokeStyle = 'rgba(125,77,8,.5)'; g.lineWidth = 1.2; g.setLineDash([5, 6]); g.beginPath(); g.moveTo(x0 - 4, base - tall - 12); g.lineTo(x0 + 610, base - tall - 12); g.stroke(); g.setLineDash([]);
    g.font = '400 20px "LN Caps", serif'; g.fillStyle = 'rgba(125,77,8,.85)'; g.textAlign = 'right'; g.fillText('dawn', x0 + 610, base - tall - 20); g.textAlign = 'left';
    g.strokeStyle = 'rgba(26,20,16,.55)'; g.beginPath(); g.moveTo(x0 - 4, base + 1); g.lineTo(x0 + 610, base + 1); g.stroke();
    if (!past.length) return;
    const lead = past.lastIndexOf(best);
    past.forEach((p, i) => {
      const k = smooth((t - 0.35 - i * 0.045) / 0.5); if (k <= 0) return;
      const h = (10 + (tall - 10) * p) * k, x = x0 + 8 + i * step, lit = i === lead;
      const c = g.createLinearGradient(x, 0, x + w, 0); c.addColorStop(0, '#f3e6c4'); c.addColorStop(0.55, '#dcc690'); c.addColorStop(1, '#a58a52');
      g.fillStyle = c; g.beginPath(); g.moveTo(x - 2, base); g.lineTo(x, base - 5); g.lineTo(x, base - h + 2); g.quadraticCurveTo(x + w * 0.5, base - h - 3, x + w, base - h + 2); g.lineTo(x + w, base - 5); g.lineTo(x + w + 2, base); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(58,37,20,.5)'; g.lineWidth = 1; g.stroke();
      const cx = x + w / 2, y = base - h - 1;
      g.strokeStyle = '#1a1410'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx, y); g.lineTo(cx + 0.6, y - 5); g.stroke();
      if (lit && k > 0.9) {
        const f = 1 + 0.08 * Math.sin(t * 11) + 0.05 * Math.sin(t * 17.3), lean = Math.sin(t * 2.1) * 1.4;
        const gl = g.createRadialGradient(cx, y - 14, 1, cx, y - 14, 46); gl.addColorStop(0, 'rgba(255,170,60,.55)'); gl.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = gl; g.fillRect(cx - 46, y - 60, 92, 92);
        for (const [fw, fh, col] of [[5.4, 23, '#e0701a'], [3.7, 17, '#ffc45a'], [2, 10, '#fff3cf']]) { g.fillStyle = col; g.beginPath(); g.moveTo(cx, y - 2); g.bezierCurveTo(cx - fw * 1.3, y - 6, cx - fw * 0.8 + lean * 0.4, y - fh * 0.6 * f, cx + lean, y - 3 - fh * f); g.bezierCurveTo(cx + fw * 0.8 + lean * 0.4, y - fh * 0.6 * f, cx + fw * 1.3, y - 6, cx, y - 2); g.fill(); }
      }
    });
  }

  const back = el('div', 'ledger-back', root); back.innerHTML = '<k-glyph action="back"></k-glyph>Back';
  let open = true;
  const close = () => {
    if (!open) return;
    open = false; menu.close(); root.classList.remove('on'); audio('paper.close', { gain: 0.6 });
    setTimeout(() => { if (!open) { root.hidden = true; root.innerHTML = ''; } }, 380);
    onClose?.();
  };
  const menu = openMenu({ items: [{ el: back, onSelect: () => (scribe.busy ? scribe.finish() : close()) }], onBack: close, delay: 220 });
  back.addEventListener('click', () => close(), { capture: true });
  audio('paper.open', { gain: 0.8 });
  void root.offsetWidth; root.classList.add('on');

  return {
    get open() { return open; }, close,
    update(dt) {
      if (!open) return;
      t += dt; if (t > 0.45) scribe.update(dt);
      g.setTransform(S, 0, 0, S, 0, 0); g.globalAlpha = 1;
      g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(paper, 0, 0, W, H);
      candles();
      scribe.draw(g);
    },
  };
}
