// Drawn at load: the gold embroidery on his coat and the handwriting on the List.
import * as THREE from 'three';
const TAU = Math.PI * 2;
function rnd(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
export function ornamentTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
  for (const y of [10, 246]) { g.lineWidth = 9; g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); } for (const y of [30, 226]) { g.lineWidth = 3; g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  for (let i = 0; i < 32; i++) for (const y of [20, 236]) { g.beginPath(); g.arc(16 + i * 32, y, 4, 0, TAU); g.fill(); }
  const flake = (x, y, r) => { for (let k = 0; k < 6; k++) { g.save(); g.translate(x, y); g.rotate(k * TAU / 6); g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r); g.stroke(); g.lineWidth = 5; for (const [d, l] of [[0.45, 0.26], [0.70, 0.22]]) { g.beginPath(); g.moveTo(-r * l, -r * (d + l * 0.75)); g.lineTo(0, -r * d); g.lineTo(r * l, -r * (d + l * 0.75)); g.stroke(); } g.beginPath(); g.arc(0, -r, 5, 0, TAU); g.fill(); g.restore(); } g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill(); };
  const curl = (x, y, s, f) => { g.lineWidth = 7; g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * TAU * 1.35, r = 50 * (1 - t * 0.86) * s; const X = x + f * (Math.cos(a) * r - 50 * s + t * 26 * s), Y = y - Math.sin(a) * r * 1.05; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); };
  const leaf = (x, y, a, L) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); for (let i = 1; i <= 3; i++) { g.quadraticCurveTo(L * (i - 0.5) / 3.4, -15, L * i / 3.4, -13 + i * 1.5); } g.lineTo(L, 0); for (let i = 3; i >= 1; i--) { g.lineTo(L * i / 3.4, 13 - i * 1.5); g.quadraticCurveTo(L * (i - 0.5) / 3.4, 15, L * (i - 1) / 3.4, 4); } g.closePath(); g.fill(); g.restore(); };
  for (let k = 0; k < 4; k++) { const x = 128 + k * 256; flake(x, 128, 62); for (const f of [-1, 1]) { curl(x + f * 108, 100, 0.72, -f); curl(x + f * 108, 160, 0.62, -f); leaf(x + f * 76, 128, f > 0 ? 0 : Math.PI, 46); leaf(x + f * 100, 72, f > 0 ? -0.7 : Math.PI + 0.7, 40); leaf(x + f * 100, 186, f > 0 ? 0.7 : Math.PI - 0.7, 40); } }
  for (let k = 0; k < 4; k++) for (const [dx, dy] of [[-11, 6], [11, 6], [0, -10]]) { g.beginPath(); g.arc(k * 256 + dx, 128 + dy, 8, 0, TAU); g.fill(); g.beginPath(); g.arc(1024 + dx, 128 + dy, 8, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
/** A strip of the List: other children's names, and above them what YOU did. draw(entries) rewrites it. */
export function listSheet(W, H, big) {
  const bg = document.createElement('canvas'), c = document.createElement('canvas'); bg.width = c.width = W; bg.height = c.height = H; const b = bg.getContext('2d'), g = c.getContext('2d'), R = rnd(99), k = W / 512 * (big ? 1 : 1.32);
  b.fillStyle = '#d8bd8c'; b.fillRect(0, 0, W, H); for (let i = 0; i < 900; i++) { b.fillStyle = `rgba(${90 + R() * 60 | 0},${50 + R() * 40 | 0},20,${R() * 0.055})`; b.beginPath(); b.arc(R() * W, R() * H, (4 + R() * 34) * W / 256, 0, TAU); b.fill(); }
  const edge = b.createLinearGradient(0, 0, W, 0); for (const [t, a] of [[0, 0.42], [0.10, 0.08], [0.5, 0], [0.90, 0.08], [1, 0.42]]) edge.addColorStop(t, `rgba(70,34,10,${a})`); b.fillStyle = edge; b.fillRect(0, 0, W, H);
  const NAMES = ['Agnes', 'Bertil', 'Clara', 'Dietrich', 'Edda', 'Fritjof', 'Greta', 'Hannes', 'Ingrid', 'Jorgen', 'Katya', 'Lorenz', 'Mathilde', 'Nils', 'Ottilie', 'Piet', 'Quirin', 'Rosalind', 'Sigrid', 'Tobias', 'Ulla', 'Viggo', 'Wilhelm', 'Yrsa', 'Zacharias'], WHAT = ['pulled the cat', 'told a lie', 'kind to birds', 'broke the jug', 'stole a plum', 'shared his bread', 'would not sleep', 'hid the letter', 'said thank you', 'threw a stone'];
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  function draw(entries = []) {
    g.drawImage(bg, 0, 0); const r = rnd(7); let y = (big ? 206 : 74) * k; const m = 34 * k; // under the fist that holds it g.textBaseline = 'alphabetic';
    const line = (t, size, col, x, o = {}) => { g.font = `${o.it || ''} ${size * k}px ${o.f || 'Hand'}, Hand, cursive`; g.fillStyle = col; const mw = W - x - m * 0.7, words = String(t).split(' '); let cur = '', first = x; const put = (s) => { g.save(); g.translate(first, y); g.rotate((r() - 0.5) * 0.018); g.fillText(s, 0, 0); const w = g.measureText(s).width; if (o.strike) { g.strokeStyle = col; g.lineWidth = 3.4 * k; g.beginPath(); g.moveTo(-6 * k, -size * k * 0.30); g.quadraticCurveTo(w * 0.5, -size * k * (0.20 + r() * 0.2), w + 8 * k, -size * k * 0.30); g.stroke(); } if (o.under) { g.strokeStyle = col; g.lineWidth = 2.6 * k; g.beginPath(); g.moveTo(0, size * k * 0.16); g.quadraticCurveTo(w * 0.5, size * k * (0.10 + r() * 0.14), w, size * k * 0.15); g.stroke(); } g.restore(); return w; }; let w = 0; for (const q of words) { const n = cur ? cur + ' ' + q : q; if (g.measureText(n).width > mw && cur) { put(cur); y += size * k * 0.98; cur = q; } else cur = n; } w = put(cur); return w; };
    const bad = entries.filter(e => !e.good && e.naughty !== false).slice(0, big ? 9 : 10), nice = entries.filter(e => e.good || e.naughty === false).slice(0, big ? 5 : 5), RED = '#7a0808', INK = '#21140b';
    const head = (t, col) => { g.textAlign = 'center'; g.font = `${64 * k}px FellSC, serif`; g.fillStyle = col; g.fillText(t, W / 2, y); g.textAlign = 'left'; g.strokeStyle = col; g.lineWidth = 2.2 * k; g.beginPath(); g.moveTo(W * 0.16, y + 16 * k); g.lineTo(W * 0.84, y + 16 * k); g.stroke(); y += 64 * k; };
    const tally = (n, col) => { g.strokeStyle = col; g.lineWidth = 3 * k; const N = Math.min(n, 15); for (let i = 0; i < N; i++) { const X = m + 14 * k + i * 11 * k + Math.floor(i / 5) * 12 * k; g.beginPath(); if (i % 5 === 4) { g.moveTo(X - 46 * k, y - 4 * k); g.lineTo(X - 2 * k, y - 26 * k); } else { g.moveTo(X, y - 28 * k); g.lineTo(X + (r() - 0.5) * 5 * k, y); } g.stroke(); } };
    if (bad.length || nice.length) {
      if (bad.length) { head('Naughty', RED); for (const e of bad) { if (y > H - 120 * k) break; line(e.text || e.title || e.id, 46, RED, m, { under: e.count > 2, strike: e.struck }); y += 40 * k; if (e.count > 1) { tally(e.count, RED); y += 14 * k; } y += 20 * k; } y += 34 * k; }
      if (nice.length && y < H - 200 * k) { head('Nice', INK); for (const e of nice) { if (y > H - 90 * k) break; line(e.text || e.title || e.id, 44, INK, m, { strike: e.struck }); y += 54 * k; } y += 24 * k; }
    } else head('The List', INK);
    let n = Math.floor(r() * 25); while (y < H - 40 * k) { const red = r() < 0.36, col = red ? 'rgba(112,16,12,0.80)' : 'rgba(44,27,14,0.72)'; line(NAMES[n++ % NAMES.length] + ', ' + WHAT[Math.floor(r() * WHAT.length)], 33, col, m, { strike: r() < 0.22 }); y += 43 * k; }
    tex.needsUpdate = true;
  }
  draw(); return { tex, draw };
}
