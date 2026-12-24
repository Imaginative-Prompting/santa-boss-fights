// @module key=hud order=62
// Bars, flask and lock-on mark. Reads the fight, never changes it.
// Your health is a candle burning down, his is a red ribbon with a fur hem that catches fire in phase 2.
import { layer, el, onScale, ui } from './ui.js';
import { TUNING } from '../tuning.js';

const BOSS = { w: 1200, h: 96, x: 100, y: 44, len: 1000, tall: 14 };
const YOU = { w: 640, h: 132, x: 108, hpY: 46, hpW: 470, hpH: 13, stY: 74, stW: 350, stH: 7 };
const FLASK = { w: 150, h: 170, x: 66, y: 108, r: 40 };
const NOTES = 9;         // every blow turned aside rings the next note of his theme: nine lights, nine notes
const CUT = 0.42;        // where the ornament on his bar snaps, 0..1 along its curl

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v || 0);
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

function sprite(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h); return c;
}
function radial(inner, mid, outer) {
  return sprite(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, inner); r.addColorStop(0.28, mid); r.addColorStop(1, outer);
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
}

export default function create(G) {
  const root = layer('hud'); root.classList.add('hud', 'ui-hud');
  const boards = [];
  let hudScale = 1;

  function board(cls, spec) {
    const c = el('canvas', cls, root), g = c.getContext('2d');
    const b = { c, g, k: 1, still: null, spec };
    boards.push(b);
    return b;
  }
  const bossB = board('hud-boss', BOSS), youB = board('hud-player', YOU), flaskB = board('hud-flask', FLASK);
  const nameEl = el('div', 'hud-name', root), dmgEl = el('div', 'hud-dmg', root);
  const countEl = el('div', 'hud-count', root), keyEl = el('div', 'hud-key', root);
  const wordEl = el('div', 'hud-word', root), lockEl = el('div', 'hud-lock', root);
  nameEl.style.fontFamily = 'var(--font-caps, var(--font-text))';
  const cueEl = el('div', 'hud-cue', root);
  lockEl.innerHTML = `<svg viewBox="-40 -40 80 80"><circle class="ring0" r="30" fill="none" stroke="#05070d" stroke-width="5" opacity=".45"/><circle class="ring" r="30" fill="none" stroke="#ffd27a" stroke-width="3" pathLength="1" stroke-dasharray="1 1" transform="rotate(-90)"/><g class="wreath">${Array.from({ length: NOTES }, (_, i) => { const a = (i / NOTES - 0.25) * Math.PI * 2; return `<circle r="3.3" cx="${(Math.cos(a) * 23).toFixed(1)}" cy="${(Math.sin(a) * 23).toFixed(1)}"/>`; }).join('')}</g><g class="star"><path d="M0-17 3.2-3.2 17 0 3.2 3.2 0 17-3.2 3.2-17 0-3.2-3.2Z" stroke="#05070d" stroke-width="1.6"/><circle r="10.5" fill="none" stroke-width="1.1" stroke-dasharray="7 9.5" opacity=".8"/></g></svg>`;
  const ringEl = lockEl.querySelector('.ring'), starEl = lockEl.querySelector('.star'), wreathEl = lockEl.querySelector('.wreath');

  // ------------------------------------------------------------ pictures made once
  const warm = radial('rgba(255,226,170,1)', 'rgba(255,160,64,.42)', 'rgba(255,110,30,0)');
  const cold = radial('rgba(235,244,255,1)', 'rgba(170,200,240,.36)', 'rgba(120,160,220,0)');
  const red = radial('rgba(255,120,90,.9)', 'rgba(200,30,30,.36)', 'rgba(120,0,0,0)');
  const bed = radial('rgba(5,4,8,1)', 'rgba(5,4,8,.72)', 'rgba(5,4,8,0)');
  const velvet = sprite(1024, 32, (g, w, h) => {
    for (let x = 0; x < w; x += 2) {
      const v = Math.sin(x * 0.045) * 0.5 + Math.sin(x * 0.013 + 1) * 0.7 + (Math.random() - 0.5) * 0.9;
      g.fillStyle = v > 0 ? `rgba(255,150,140,${v * 0.13})` : `rgba(20,0,4,${-v * 0.3})`;
      g.fillRect(x, 0, 2, h);
    }
  });
  const coal = sprite(1024, 32, (g, w, h) => {
    for (let i = 0; i < 150; i++) {
      const x = Math.random() * w, y = 8 + Math.random() * h, r = 3 + Math.random() * 11;
      g.fillStyle = `rgba(30,5,2,${0.2 + Math.random() * 0.42})`;
      g.beginPath();
      for (let a = 0; a < 6; a++) { const q = a / 6 * Math.PI * 2, d = r * (0.6 + Math.random() * 0.6); g.lineTo(x + Math.cos(q) * d * 1.6, y + Math.sin(q) * d * 0.7); }
      g.fill();
    }
  });
  const fur = sprite(64, 96, (g) => {
    for (let i = 0; i < 230; i++) {
      const y = 6 + Math.random() * 84, len = 12 + Math.random() * 17, a = (Math.random() - 0.5) * 1.5, v = 196 + Math.random() * 56 | 0;
      g.strokeStyle = `rgba(${v},${v - 4},${v - 12},.85)`; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(26, y); g.quadraticCurveTo(26 + len * 0.6, y + a * 4, 26 + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
  });

  const wax = sprite(960, 44, (g, w) => {
    const l = g.createLinearGradient(0, 0, 0, 30);
    l.addColorStop(0, '#b87a2c'); l.addColorStop(0.45, '#e9b86d'); l.addColorStop(1, '#a8702c');
    for (let x = 6; x < w; x += 12 + Math.random() * 40) {
      const r = 2.4 + Math.random() * 3, d = 5 + Math.pow(Math.random(), 1.8) * 17;
      g.fillStyle = l; g.beginPath(); g.moveTo(x - r * 2.4, 0); g.quadraticCurveTo(x - r, 1, x - r * 0.8, d * 0.5); g.lineTo(x - r, d); g.arc(x, d, r, Math.PI, 0, true);
      g.lineTo(x + r * 0.8, d * 0.5); g.quadraticCurveTo(x + r, 1, x + r * 2.4, 0); g.fill();
      g.fillStyle = 'rgba(255,246,220,.55)'; g.fillRect(x - r * 0.4, 2, 1.2, d * 0.85);
    }
  });
  const frost = sprite(168, 168, (g) => {
    g.translate(84, 84); g.lineCap = 'round';
    const twig = (x, y, a, len, w, depth) => {
      const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
      if (Math.hypot(nx, ny) > 79) return;
      g.strokeStyle = `rgba(206,224,248,${0.16 + 0.17 * depth})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (depth > 0) { twig(nx, ny, a + (Math.random() - 0.5) * 0.3, len * 0.8, w * 0.75, depth - 1); for (const e of [-1, 1]) twig(nx, ny, a + e * 1.05, len * 0.5, w * 0.6, depth - 1); }
    };
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + Math.random() * 0.2; twig(Math.cos(a) * 78, Math.sin(a) * 78, a + Math.PI + (Math.random() - 0.5) * 0.9, 9 + Math.random() * 9, 2.1, 3); }
  });

  // ------------------------------------------------------------ ornaments
  function hairline(g, x0, x1, y, color = '226,182,90', a = 0.9, w = 1.3) {
    const l = g.createLinearGradient(x0, 0, x1, 0);
    l.addColorStop(0, `rgba(${color},0)`); l.addColorStop(0.07, `rgba(${color},${a})`); l.addColorStop(0.93, `rgba(${color},${a})`); l.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = l; g.fillRect(x0, y - w / 2, x1 - x0, w);
  }
  /** A bishop's crook: the line leaves the bar and rolls up. */
  function crook(g, x, y, dir, R, from = 0, to = 1) {
    let px = x, py = y;
    g.lineCap = 'round';
    for (let i = 1; i <= 46; i++) {
      const t = i / 46, a = t * Math.PI * 2.45, r = R * (1 - 0.8 * Math.pow(t, 0.8));
      const nx = x + dir * (12 + Math.sin(a) * r), ny = y - R + Math.cos(a) * r;
      if (t > from && t <= to) { g.strokeStyle = i % 6 < 3 ? '#e2b65a' : '#f6e7c4'; g.lineWidth = 3.4 * (1 - 0.55 * t); g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); }
      px = nx; py = ny;
    }
    if (from > 0) return;
    for (const s of [-1, 1]) {           // two holly leaves and a berry
      g.save(); g.translate(x + dir * 2, y); g.rotate((dir > 0 ? 0 : Math.PI) + s * 0.62);
      g.fillStyle = '#8f6a2c'; g.strokeStyle = '#f0cf86'; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(-1, 0); g.quadraticCurveTo(5, -1.5, 7, -6); g.quadraticCurveTo(10, -2.5, 15, -4); g.quadraticCurveTo(15, -1, 21, 0);
      g.quadraticCurveTo(15, 1, 15, 4); g.quadraticCurveTo(10, 2.5, 7, 6); g.quadraticCurveTo(5, 1.5, -1, 0); g.fill(); g.stroke(); g.restore();
    }
    g.fillStyle = '#9e1420'; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,220,210,.8)'; g.beginPath(); g.arc(x - 1, y - 1.2, 1, 0, 7); g.fill();
  }
  function trough(g, x, y, w, h) {
    g.fillStyle = 'rgba(4,6,12,.80)'; g.fillRect(x, y, w, h);
    const s = g.createLinearGradient(0, y, 0, y + h);
    s.addColorStop(0, 'rgba(0,0,0,.65)'); s.addColorStop(1, 'rgba(120,150,200,.16)');
    g.fillStyle = s; g.fillRect(x, y, w, h);
  }

  function drawStill(b, draw) {
    b.still = sprite(b.c.width, b.c.height, (g) => { g.setTransform(b.k, 0, 0, b.k, 0, 0); draw(g); });
  }
  function resize() {
    for (const b of boards) {
      b.k = ui.u * hudScale * ui.dpr;
      b.c.width = Math.max(1, Math.round(b.spec.w * b.k)); b.c.height = Math.max(1, Math.round(b.spec.h * b.k));
    }
    const frame = (to) => (g) => {
      const { x, y, len, tall } = BOSS;
      trough(g, x, y, len, tall);
      hairline(g, x - 26, x + len + 26, y - 4); hairline(g, x - 26, x + len + 26, y + tall + 4);
      crook(g, x - 12, y + tall / 2 + 1, -1, 17); crook(g, x + len + 12, y + tall / 2 + 1, 1, 17, 0, to);
    };
    drawStill(bossB, frame(CUT)); bossB.cut = bossB.still;       // the same bar once his crook is broken
    drawStill(bossB, frame(1));
    drawStill(youB, (g) => {
      const { x, hpY, hpW, hpH, stY, stW, stH } = YOU;
      trough(g, x, hpY, hpW, hpH); hairline(g, x - 14, x + hpW + 34, hpY - 3.5); hairline(g, x - 14, x + hpW + 34, hpY + hpH + 3.5);
      trough(g, x, stY, stW, stH); hairline(g, x - 10, x + stW + 24, stY - 3, '169,196,224', 0.6, 1); hairline(g, x - 10, x + stW + 24, stY + stH + 3, '169,196,224', 0.6, 1);
      // the lantern: ring, roof, cage
      const cx = 58, cy = 62;
      g.fillStyle = 'rgba(5,7,13,.72)'; g.beginPath(); g.arc(cx, cy, 35, 0, 7); g.fill();
      g.lineWidth = 1.6; g.strokeStyle = '#c8923e'; g.beginPath(); g.arc(cx, cy, 36, 0, 7); g.stroke();
      g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,217,160,.55)'; g.beginPath(); g.arc(cx, cy, 39.5, 0, 7); g.stroke();
      g.strokeStyle = '#6b5a3c'; g.lineWidth = 2; g.beginPath();
      g.moveTo(cx - 15, cy + 22); g.lineTo(cx - 12, cy - 12); g.moveTo(cx + 15, cy + 22); g.lineTo(cx + 12, cy - 12); g.stroke();
      g.fillStyle = '#8b6b38'; g.beginPath(); g.moveTo(cx - 16, cy - 11); g.lineTo(cx, cy - 25); g.lineTo(cx + 16, cy - 11); g.closePath(); g.fill();
      g.fillRect(cx - 17, cy + 21, 34, 4); g.lineWidth = 1.8; g.strokeStyle = '#8b6b38'; g.beginPath(); g.arc(cx, cy - 27, 4, 0, 7); g.stroke();
    });
  }

  // ------------------------------------------------------------ what is shown
  const s = {
    on: false, reveal: 0, revealTime: 1.7, t: 0,
    bossHp: 1, bossGhost: 1, ghostWait: 0, posture: 0, postureFlash: 0, stagger: 0, staggerAll: 4, burn: 0, bossShake: 0, bossHit: 0,
    hp: 1, hpGhost: 1, hpWait: 0, st: 1, stShake: 0, gleam: 9, hpFlash: 0, heal: 0,
    flask: 1, slosh: 0, sloshV: 0, gulp: 0, count: -1, dmg: 0, dmgT: 9, lock: 0, lockAge: 0, word: 0, counter: 0, counterMax: 1, down: 0, paused: false, sack: false, fire: 0, hold: 0, quick: false, broken: false, fall: 9, mend: 0, streak: 0,
  };
  let name = '', names = ['Saint Nicholas, He Who Keeps the List', 'Nicholas, Who Ate the Coal'];
  const sparks = Array.from({ length: 46 }, () => ({ life: 0, x: 0, y: 0, vx: 0, vy: 0, r: 1, max: 1 }));

  import('../text.js').then((m) => {
    names = names.map((old, i) => { const n = m.NAMES?.[i + 1]; return n?.name ? (n.epithet ? `${n.name}, ${n.epithet}` : n.name) : old; });
    if (name) setName(G.boss?.phase >= 2 ? 1 : 0, true);
  }).catch(() => {});
  import('./glyphs.js').then((m) => { const g = m.glyph?.('heal'), a = m.glyph?.('attack'); if (g) keyEl.appendChild(g); if (a) cueEl.appendChild(a); }).catch(() => {});

  function setName(i, now = false) {
    const text = names[i]; if (text === name && !now) return;
    name = text;
    const write = () => {
      nameEl.textContent = text;
      nameEl.classList.toggle('burn', i === 1);
      nameEl.style.transitionDuration = now ? '.6s' : '1.3s';
      requestAnimationFrame(() => requestAnimationFrame(() => nameEl.classList.add('in')));
    };
    const gone = nameEl.classList.contains('in') && !now;       // the old name is wiped away first
    nameEl.classList.remove('in');
    if (gone) { nameEl.style.transitionDuration = '.7s'; setTimeout(write, 750); } else write();
  }

  function show(on, quick = false) {
    if (on === s.on) return;
    s.on = on; root.classList.toggle('on', on);
    if (on) { s.reveal = 0; s.revealTime = quick ? 0.75 : 1.7; name = ''; nameEl.textContent = ''; s.hold = 5; s.quick = quick; }
    else { lockEl.style.opacity = 0; cueEl.style.opacity = 0; }
  }

  const bus = G.bus;
  bus?.on('boss:hurt', (e = {}) => {
    s.bossHit = 1; s.ghostWait = 0.55; s.bossShake = Math.max(s.bossShake, e.crit ? 1 : e.heavy ? 0.6 : 0.25);
    if (e.dmg > 0) { s.dmg = s.dmgT < 1.4 ? s.dmg + e.dmg : e.dmg; s.dmgT = 0; dmgEl.textContent = Math.round(s.dmg); }
    emit(BOSS.x + BOSS.len * s.bossHp, BOSS.y + 7, e.crit ? 16 : e.heavy ? 9 : 4);
  });
  bus?.on('boss:stagger', (e) => { s.stagger = s.staggerAll = e?.dur || TUNING.boss?.staggerTime || 4; s.postureFlash = 1; s.bossShake = 1; });
  bus?.on('boss:phase', (e) => { if ((e?.n ?? 2) >= 2 && s.on && s.hold <= 0) setName(1); });
  bus?.on('player:hurt', () => { s.hpWait = 0.6; s.hpFlash = 1; s.sloshV += 7; });
  bus?.on('player:exhausted', () => { s.stShake = 1; });
  const counterTime = () => TUNING.player?.moves?.counter?.window || 0.55;
  bus?.on('player:perfect', () => { s.gleam = 0; s.counter = s.counterMax = counterTime() + 0.25; });
  bus?.on('player:deflect', () => { s.gleam = 0; s.counter = s.counterMax = counterTime(); s.postureFlash = Math.max(s.postureFlash, 0.7); });
  bus?.on('player:attack', () => { s.counter = 0; });
  // his crook and the one on his bar break together
  bus?.on('crozier:broken', () => { s.broken = true; s.fall = 0; emit(BOSS.x + BOSS.len + 24, BOSS.y - 8, 14); });
  bus?.on('crozier:mended', () => { if (s.broken) { s.broken = false; s.mend = 1; } });
  bus?.on('player:roll', (e) => { s.sloshV += e?.dir === 'L' ? -9 : 9; });
  bus?.on('player:healstart', () => { s.gulp = 1; });
  bus?.on('player:heal', () => { s.heal = 1; });

  function emit(x, y, n) {
    for (const p of sparks) {
      if (p.life > 0) continue;
      if (n-- <= 0) return;
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 30 + Math.random() * 90;
      p.x = x; p.y = y; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; p.r = 1.2 + Math.random() * 2.2; p.life = p.max = 0.35 + Math.random() * 0.5;
    }
  }

  function flame(g, x, y, h, t, a) {
    const sway = (Math.sin(t * 6.1) + Math.sin(t * 10.7 + 1.3) * 0.6 + Math.sin(t * 17.9) * 0.3) * h * 0.055;
    const layers = [[1, 'rgba(255,132,38,', 0.85], [0.74, 'rgba(255,196,104,', 0.95], [0.44, 'rgba(255,246,218,', 1]];
    for (const [k, color, alpha] of layers) {
      const H = h * k, W = h * 0.34 * k;
      g.fillStyle = color + alpha * a + ')';
      g.beginPath(); g.moveTo(x - W * 0.5, y);
      g.bezierCurveTo(x - W * 1.15, y - H * 0.36, x - W * 0.2 + sway * 0.4, y - H * 0.62, x + sway, y - H);
      g.bezierCurveTo(x + W * 0.3 + sway * 0.4, y - H * 0.6, x + W * 1.15, y - H * 0.34, x + W * 0.5, y);
      g.quadraticCurveTo(x, y + H * 0.13, x - W * 0.5, y); g.fill();
    }
  }

  const grads = new Map();
  function vertical(g, key, y, h, stops) {
    const id = key + g.canvas.width;
    let l = grads.get(id);
    if (!l) { l = g.createLinearGradient(0, y, 0, y + h); stops.forEach(([o, c]) => l.addColorStop(o, c)); grads.set(id, l); }
    return l;
  }

  // ------------------------------------------------------------ his bar
  function drawBoss(dt) {
    const { g, k, still } = bossB, { x, y, len, tall } = BOSS, t = s.t;
    const open = easeOut(s.reveal / 0.42), fill = easeOut((s.reveal - 0.3) / 0.7);
    const sh = s.bossShake > 0.01 ? Math.sin(t * 70) * 3 * s.bossShake : 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    if (s.burn > 0.01) {                                    // in the second half names burn in the ground: a soft dark bed under his bar
      g.globalAlpha = s.burn * clamp01(open) * 0.78; g.drawImage(bed, 0, 0, g.canvas.width, g.canvas.height); g.globalAlpha = 1;
    }
    g.save(); g.beginPath(); const half = g.canvas.width / 2; g.rect(half - half * open, 0, half * 2 * open, g.canvas.height); g.clip();
    g.drawImage(s.broken ? bossB.cut : still, sh * k, 0);
    g.setTransform(k, 0, 0, k, sh * k, 0);
    const w = len * s.bossHp * fill, ghost = len * s.bossGhost * fill;
    if (ghost > w + 0.5) {
      g.fillStyle = vertical(g, 'bg', y, tall, [[0, '#fff0cf'], [0.5, '#e6c27a'], [1, '#a9813a']]); g.fillRect(x + w, y, ghost - w, tall);
    }
    if (w > 0.5) {
      const heat = s.burn;
      if (heat > 0.01) { g.globalAlpha = heat * (0.5 + 0.1 * Math.sin(t * 5)); g.globalCompositeOperation = 'lighter'; g.drawImage(warm, x - 60, y - 26, w + 120, tall + 52); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
      g.fillStyle = vertical(g, 'b1', y, tall, [[0, '#c9303a'], [0.35, '#a81724'], [1, '#560910']]); g.fillRect(x, y, w, tall);
      if (heat < 0.99) { g.globalAlpha = 1 - heat; g.drawImage(velvet, 0, 0, w * 1.02, 32, x, y, w, tall); g.globalAlpha = 1; }
      if (heat > 0.01) {
        g.globalAlpha = heat; g.fillStyle = vertical(g, 'b2', y, tall, [[0, '#ffc46a'], [0.3, '#ff7a22'], [0.75, '#c22a0c'], [1, '#5a0a08']]); g.fillRect(x, y, w, tall);
        const shift = (t * 9) % 512; g.drawImage(coal, shift, 0, Math.max(1, w * 0.51), 32, x, y, w, tall); g.globalAlpha = 1;
        if (Math.random() < dt * 26 * heat) emit(x + Math.random() * w, y + 2, 1);
      }
      g.fillStyle = 'rgba(255,214,200,.34)'; g.fillRect(x, y + 1, w, 1.1);
      if (s.bossHit > 0.01) { g.fillStyle = `rgba(255,240,220,${s.bossHit * 0.55})`; g.fillRect(x, y, w, tall); }
      if (heat < 0.6) { g.globalAlpha = 1 - heat; g.drawImage(fur, x + w - 11, y - 5, 18, tall + 10); g.globalAlpha = 1; }
      else { g.globalCompositeOperation = 'lighter'; g.drawImage(warm, x + w - 17, y - 10, 34, 34); g.globalCompositeOperation = 'source-over'; }
    }
    // the half-way mark: where the coal waits
    if (s.burn < 0.5) {
      g.save(); g.translate(x + len * (TUNING.boss?.phase2At ?? 0.5), y - 4); g.rotate(Math.PI / 4);
      g.fillStyle = '#1a1410'; g.strokeStyle = '#ffd9a0'; g.lineWidth = 1.2; g.fillRect(-4.2, -4.2, 8.4, 8.4); g.strokeRect(-4.2, -4.2, 8.4, 8.4); g.restore();
      g.fillStyle = 'rgba(8,4,4,.65)'; g.fillRect(x + len * (TUNING.boss?.phase2At ?? 0.5) - 0.8, y, 1.6, tall);
    }
    // stance: grows from the middle, breaks at the ends
    const p = s.stagger > 0 ? clamp01(s.stagger / s.staggerAll) : s.posture;
    if (p > 0.012) {
      const mid = x + len / 2, pw = 330 * p, cy = y + tall + 17, hot = s.stagger > 0 ? 0.6 + 0.4 * Math.sin(t * 13) : clamp01((p - 0.6) * 2.5);
      const needle = (w, h) => { g.beginPath(); g.moveTo(mid - w, cy); g.lineTo(mid, cy - h); g.lineTo(mid + w, cy); g.lineTo(mid, cy + h); g.fill(); };
      const gem = (gx, r) => { g.beginPath(); g.moveTo(gx - r, cy); g.lineTo(gx, cy - r * 1.35); g.lineTo(gx + r, cy); g.lineTo(gx, cy + r * 1.35); g.fill(); };
      g.fillStyle = 'rgba(4,6,12,.72)'; needle(352, 5); g.fillStyle = 'rgba(226,182,90,.35)'; g.fillRect(mid - 330, cy - 0.4, 660, 0.8);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25 + 0.55 * Math.max(hot, s.postureFlash); g.drawImage(warm, mid - pw - 24, cy - 16, pw * 2 + 48, 32); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.fillStyle = hot > 0.5 || s.postureFlash > 0.4 ? '#fff3d6' : '#e2b65a'; needle(pw, 2.9); g.fillRect(mid - pw, cy - 0.8, pw * 2, 1.6);
      g.fillStyle = '#fff3d6'; gem(mid, 3.6);
      g.fillStyle = p > 0.94 || s.stagger > 0 ? '#fff3d6' : '#8f6a2c'; gem(mid - 334, 3); gem(mid + 334, 3);
    }
    g.restore();
    g.setTransform(k, 0, 0, k, 0, 0);
    const kx = x + len + 24, ky = y + tall / 2 - 16;
    if (s.fall < 1) {                       // the broken point drops off the frame
      s.fall += dt; const q = s.fall; g.save(); g.globalAlpha = clamp01(1.6 - q * 2); g.translate(kx + q * 46, ky - q * 70 + q * q * 330); g.rotate(q * 8); g.translate(-kx, -ky);
      crook(g, x + len + 12, y + tall / 2 + 1, 1, 17, CUT); g.restore();
    }
    g.globalCompositeOperation = 'lighter';
    if (s.mend > 0) { g.globalAlpha = s.mend; g.drawImage(warm, kx - 40, ky - 40, 80, 80); }
    for (const q of sparks) {
      if (q.life <= 0) continue;
      q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (s.burn > 0.5 ? -40 : 170) * dt; q.vx *= 1 - 1.4 * dt;
      const a = clamp01(q.life / q.max); g.globalAlpha = a; const r = q.r * 3.2 * (0.5 + a * 0.5); g.drawImage(warm, q.x - r, q.y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------ your candle
  function drawYou() {
    const { g, k, still } = youB, { x, hpY, hpW, hpH, stY, stW, stH } = YOU, t = s.t, low = clamp01((0.32 - s.hp) / 0.32);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.drawImage(still, 0, 0);
    g.setTransform(k, 0, 0, k, 0, 0);
    const w = hpW * s.hp, gh = hpW * s.hpGhost;
    if (gh > w + 0.5) { g.fillStyle = vertical(g, 'yg', hpY, hpH, [[0, '#c23a35'], [1, '#6a1214']]); g.fillRect(x + w, hpY, gh - w, hpH); }
    if (w > 0.4) {
      g.fillStyle = vertical(g, 'yh', hpY, hpH, [[0, '#fff0cb'], [0.3, '#f2c273'], [0.7, '#c98a35'], [1, '#7a4a17']]); g.fillRect(x, hpY, w, hpH);
      g.fillStyle = 'rgba(255,252,238,.5)'; g.fillRect(x, hpY + 1.2, w, 1.1);
      g.drawImage(wax, 0, 0, Math.max(1, w * 2), 44, x, hpY + hpH - 0.4, w, 22);
      if (s.hpFlash > 0.01) { g.fillStyle = `rgba(255,70,50,${s.hpFlash * 0.75})`; g.fillRect(x, hpY, w, hpH); }
      if (s.heal > 0.01) { g.fillStyle = `rgba(255,248,225,${s.heal * 0.8})`; g.fillRect(x, hpY, w, hpH); }
      const f = 0.82 + 0.18 * Math.sin(t * 9) * Math.sin(t * 5.3);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = f; g.drawImage(warm, x + w - 26, hpY + hpH / 2 - 26, 52, 52); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      if (s.fire > 0.02) {                                  // your cloak is alight: so is the candle
        const n = Math.max(2, Math.round(w / 30));
        for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, h = (13 + 9 * Math.sin(i * 2.4 + t * 5) + 5 * Math.sin(i * 5.1 - t * 8)) * s.fire; if (h > 2) flame(g, x + w * q + Math.sin(t * 3 + i) * 4, hpY + 5, h + 6, t + i * 1.7, 0.8 * s.fire); }
      }
      flame(g, x + w, hpY + hpH - 1, 27 * f, t + 3, 1);
    }
    // lantern: the smaller your life, the smaller and the more nervous its flame
    const nerv = 1 + low * 0.45 * Math.sin(t * 31) * Math.sin(t * 13.1), size = (15 + 21 * Math.sqrt(s.hp)) * nerv;
    if (s.hp > 0.001) {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = (0.35 + 0.5 * s.hp) * nerv; const r = 42 + 14 * s.hp; g.drawImage(low > 0.4 ? red : warm, 58 - r, 66 - r, r * 2, r * 2);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; flame(g, 58, 81, size, t, 1);
    }
    const sx = x + (s.stShake > 0.01 ? Math.sin(t * 64) * 5 * s.stShake : 0), sw = stW * s.st;
    if (sw > 0.3) {
      g.fillStyle = vertical(g, 'ys', stY, stH, [[0, '#f2f8ff'], [0.4, '#a9c4e0'], [1, '#4f6f98']]); g.globalAlpha = s.stShake > 0.05 ? 0.55 : 1; g.fillRect(sx, stY, sw, stH); g.globalAlpha = 1;
    }
    if (s.stShake > 0.02) { g.fillStyle = `rgba(255,60,40,${s.stShake * 0.55})`; g.fillRect(x, stY, stW, stH); }
    if (s.gleam < 0.55) {
      const q = s.gleam / 0.55, gx = x + stW * q; g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - q * q; g.drawImage(cold, gx - 90, stY - 22, 180, 52); g.drawImage(cold, x, stY - 12, stW, 32);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
  }

  // ------------------------------------------------------------ your cocoa
  function flaskPath(g, grow = 0) {
    const { x, y, r } = FLASK, R = r + grow;
    g.beginPath(); g.moveTo(x - 11 - grow, y - r - 20); g.lineTo(x - 11 - grow, y - R * 0.93); g.arc(x, y, R, -1.85, Math.PI * 1.5 + 0.28, true);
    g.lineTo(x + 11 + grow, y - r - 20); g.closePath();
  }
  function drawFlask(dt) {
    const { g, k } = flaskB, { x, y, r } = FLASK, t = s.t, full = s.flask;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.setTransform(k, 0, 0, k, 0, 0);
    if (full > 0.02) { g.globalAlpha = 0.34; g.globalCompositeOperation = 'lighter'; g.drawImage(warm, x - 74, y - 74, 148, 148); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    g.fillStyle = 'rgba(8,10,18,.74)'; flaskPath(g); g.fill();
    if (full > 0.004) {
      g.save(); flaskPath(g, -3); g.clip();
      const top = y + r - (r * 1.86) * full, tilt = Math.max(-0.5, Math.min(0.5, s.slosh)) * 26;
      const c = g.createLinearGradient(0, top, 0, y + r); c.addColorStop(0, '#8a5227'); c.addColorStop(0.35, '#5f3216'); c.addColorStop(1, '#2a1208');
      const wave = (px) => top + tilt * (px / r) + Math.sin(px * 0.09 + t * 2.4) * (1.3 + Math.abs(s.slosh) * 5);
      g.fillStyle = c; g.beginPath(); g.moveTo(x - r, y + r); for (let px = -r; px <= r; px += 5) g.lineTo(x + px, wave(px)); g.lineTo(x + r, y + r); g.fill();
      g.strokeStyle = '#ecd3ae'; g.lineWidth = 4.2; g.beginPath(); for (let px = -r; px <= r; px += 5) g.lineTo(x + px, wave(px) + 1); g.stroke();
      g.restore();
    }
    // glass, pewter, cork
    const l = g.createRadialGradient(x - 15, y - 17, 2, x, y, r * 1.1); l.addColorStop(0, 'rgba(255,250,235,.42)'); l.addColorStop(0.25, 'rgba(255,240,215,.08)'); l.addColorStop(1, 'rgba(150,180,220,.14)');
    g.fillStyle = l; flaskPath(g); g.fill();
    g.lineWidth = 2.4; g.strokeStyle = '#b5853a'; flaskPath(g); g.stroke(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,232,190,.7)'; flaskPath(g, 2.6); g.stroke();
    g.fillStyle = '#b5853a'; g.fillRect(x - 15, y - r - 22, 30, 5); g.fillRect(x - 14, y - r - 7, 28, 3.4);
    g.fillStyle = '#6e4a2c'; g.beginPath(); g.moveTo(x - 9, y - r - 22); g.lineTo(x - 11, y - r - 33); g.lineTo(x + 11, y - r - 33); g.lineTo(x + 9, y - r - 22); g.fill();
    if (full > 0.02) {
      for (let i = 0; i < 4; i++) {
        const q = (t * 0.32 + i / 4) % 1, px = x + Math.sin(q * 5 + i * 2) * 8 * (0.4 + q), py = y - r - 34 - q * 30, rr = 5 + q * 11;
        g.globalAlpha = Math.sin(q * Math.PI) * 0.2; g.drawImage(cold, px - rr, py - rr, rr * 2, rr * 2);
      }
      g.globalAlpha = 1;
    } else {
      g.drawImage(frost, x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4);       // empty: ice grows in from the glass
    }
    if (s.gulp > 0.01) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = s.gulp * 0.8; g.drawImage(warm, x - 66, y - 66, 132, 132); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  }

  // ------------------------------------------------------------ lock-on, and "now!"
  const v = { x: 0, y: 0, z: 0 };
  /** One small light around the mark for every blow in a row you have turned aside. After the ninth the tune starts again. */
  function setStreak(n) {
    n = n > 0 ? ((n - 1) % NOTES) + 1 : 0; if (n === s.streak) return;
    s.streak = n; wreathEl.classList.toggle('on', n > 0); wreathEl.classList.toggle('full', n === NOTES); wreathEl.classList.toggle('lost', n === 0);
    if (n) [...wreathEl.children].forEach((dot, i) => dot.classList.toggle('lit', i < n));      // he hit you: the lights fall off, still burning
  }
  function drawLock(dt) {
    setStreak(G.combat?.deflectChain || 0);
    const p = G.player, b = G.boss, c = G.camera, at = b?.lockPoint;
    s.counter = Math.max(0, s.counter - (G.dt || 0));
    const down = !!b?.staggered && s.stagger > 0 && p?.state !== 'riposte';     // on one knee: the great blow is free
    const alive = s.on && !s.sack && G.state === 'fight' && at && c && b.hp > 0 && !b.hidden;
    const want = alive && (p?.locked || down);
    if (want && !s.lock) s.lockAge = 0;
    s.lock = want ? 1 : 0; s.lockAge += dt;
    s.down = damp(s.down, down ? 1 : 0, 12, dt);
    if (want) {
      const m = c.matrixWorldInverse.elements, q = c.projectionMatrix.elements;
      v.x = m[0] * at.x + m[4] * at.y + m[8] * at.z + m[12]; v.y = m[1] * at.x + m[5] * at.y + m[9] * at.z + m[13]; v.z = m[2] * at.x + m[6] * at.y + m[10] * at.z + m[14];
    }
    if (!want || v.z > -0.1) { lockEl.style.opacity = 0; cueEl.style.opacity = 0; return; }
    const cx = (((v.x * c.projectionMatrix.elements[0] + v.z * c.projectionMatrix.elements[8]) / -v.z + 1) / 2) * ui.w;
    const cy = ((1 - (v.y * c.projectionMatrix.elements[5] + v.z * c.projectionMatrix.elements[9]) / -v.z) / 2) * ui.h;
    const near = down && p && Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z) < (TUNING.player?.moves?.riposte?.range || 3.4) + 1.2;
    const left = down ? clamp01(s.stagger / s.staggerAll) : s.counter > 0 ? s.counter / s.counterMax : 0;
    const beat = down ? 0.12 * Math.sin(s.t * 11) : 0;
    const size = 1 + 1.7 * Math.pow(1 - clamp01(s.lockAge / 0.22), 2) + s.down * 0.55 + beat + (s.counter > 0 ? 0.35 : 0) + (s.streak && !down ? 0.25 : 0);
    lockEl.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0) scale(${size.toFixed(3)})`;
    lockEl.style.opacity = Math.min(down || s.counter > 0 ? 1 : 0.85, s.lockAge * 8);
    lockEl.classList.toggle('now', left > 0);
    starEl.setAttribute('transform', `rotate(${(s.lockAge * (down ? 60 : 14) % 360).toFixed(1)})`);
    if (left > 0) ringEl.setAttribute('stroke-dashoffset', (1 - left).toFixed(3));
    cueEl.style.opacity = near ? 0.95 : 0;
    if (near) cueEl.style.transform = `translate3d(${cx.toFixed(1)}px,${(cy + 62 * ui.u).toFixed(1)}px,0) translate(-50%,-50%) scale(${(1 + beat * 0.6).toFixed(3)})`;
  }

  function snap() {
    const p = G.player, b = G.boss;
    s.bossHp = s.bossGhost = clamp01((b?.hp ?? 1) / (b?.maxHp || 1)); s.hp = s.hpGhost = clamp01((p?.hp ?? 1) / (p?.maxHp || 1)); s.st = 1;
    s.burn = b?.phase >= 2 ? 1 : 0; s.fire = s.counter = s.down = s.posture = s.stagger = s.postureFlash = s.bossShake = s.bossHit = s.hpFlash = s.stShake = s.heal = s.gulp = s.slosh = s.sloshV = 0; s.dmgT = 9;
    s.broken = !!G.crozier?.broken; s.fall = 9; s.mend = 0; setStreak(0);
    s.flask = clamp01((p?.flasks ?? 1) / (TUNING.player?.heal?.flasks || 4)); dmgEl.style.opacity = 0; for (const q of sparks) q.life = 0;
  }

  onScale(resize);
  import('../settings.js').then((m) => m.settings?.on?.('hudScale', (n) => { hudScale = n || 1; root.style.setProperty('--hud-scale', hudScale); resize(); })).catch(() => {});

  return {
    update() {
      const dt = Math.min(0.05, G.rdt || 0.016), p = G.player, b = G.boss;
      if (!!G.paused !== s.paused) { s.paused = !!G.paused; root.classList.toggle('hushed', s.paused); }
      if (!s.on || s.paused) return;
      if (!!b?.inSack !== s.sack) { s.sack = !!b?.inSack; root.classList.toggle('insack', s.sack); }     // nothing but your own candle in there
      s.t += dt;
      if (s.hold > 0) {                                     // the big name card first, then his bar: never his name twice
        s.hold = G.cineui?.cardOn ? s.hold - dt : 0;
        if (s.hold <= 0) setName(b?.phase >= 2 ? 1 : 0, s.quick);
      } else s.reveal = Math.min(1.2, s.reveal + dt / s.revealTime);
      if (b) {
        s.bossHp = damp(s.bossHp, clamp01(b.hp / (b.maxHp || 1)), 26, dt);
        s.ghostWait -= dt; if (s.ghostWait <= 0) s.bossGhost = Math.max(s.bossHp, s.bossGhost - dt * (0.12 + (s.bossGhost - s.bossHp) * 3)); if (s.bossGhost < s.bossHp) s.bossGhost = s.bossHp;
        s.burn = damp(s.burn, b.phase >= 2 ? 1 : 0, 1.6, dt);
        const max = b.poiseMax || b.maxPosture || 100, now = b.poise ?? b.posture ?? max;
        s.posture = damp(s.posture, clamp01(1 - now / max), 14, dt);
        s.stagger = b.staggered === false ? 0 : G.combat?.staggerLeft ?? Math.max(0, s.stagger - (G.dt ?? dt));
      }
      if (p) {
        const hp = clamp01(p.hp / (p.maxHp || 1)); s.hp = damp(s.hp, hp, hp > s.hp ? 6 : 30, dt);
        s.hpWait -= dt; if (s.hpWait <= 0) s.hpGhost = Math.max(s.hp, s.hpGhost - dt * 0.75); if (s.hpGhost < s.hp) s.hpGhost = s.hp;
        s.st = damp(s.st, clamp01(p.stamina / (p.maxStamina || 1)), 28, dt);
        const n = p.flasks ?? 0; s.flask = damp(s.flask, clamp01(n / (p.maxFlasks || TUNING.player?.heal?.flasks || 4)), 4, dt);
        if (n !== s.count) { s.count = n; countEl.textContent = n; countEl.classList.toggle('none', !n); }
      }
      s.fire = damp(s.fire, clamp01(G.fire?.burning || 0), 9, dt);
      s.sloshV += (-s.slosh * 60 - s.sloshV * 3.2) * dt; s.slosh += s.sloshV * dt * 0.35;
      for (const key of ['bossHit', 'bossShake', 'postureFlash', 'hpFlash', 'stShake', 'heal', 'gulp', 'mend']) s[key] = Math.max(0, s[key] - dt * (key === 'bossHit' ? 7 : key === 'heal' || key === 'gulp' ? 1.3 : 3));
      s.gleam += dt; s.dmgT += dt;
      if (s.dmgT < 2.2) { dmgEl.style.opacity = clamp01((2 - s.dmgT) * 3); dmgEl.style.transform = `scale(${(1 + 0.28 * Math.pow(1 - clamp01(s.dmgT / 0.16), 2)).toFixed(3)})`; }
      if (s.word > 0) { s.word -= dt; wordEl.style.opacity = clamp01(s.word * 3); }
      const jolt = s.hpFlash > 0.02 ? s.hpFlash * s.hpFlash * 9 * ui.u : 0;
      if (jolt || s.jolted) { youB.c.style.transform = jolt ? `translate(${(Math.sin(s.t * 61) * jolt).toFixed(1)}px,${(Math.cos(s.t * 47) * jolt * 0.6).toFixed(1)}px)` : ''; s.jolted = !!jolt; }
      drawBoss(dt); drawYou(); drawFlask(dt);
    },
    late() { if (s.on && !s.paused) drawLock(Math.min(0.05, G.rdt || 0.016)); },
    reset() { snap(); if (s.on) { s.on = false; root.classList.remove('on'); if (G.state === 'fight') show(true, true); } },
    state(now) {
      if (now === 'fight') { if (!s.on) snap(); show(true, (G.attempt || 1) > 1); }
      else show(false);
    },
    /** A few letters in the middle, for a moment. */
    word(text, sec = 1.2) { wordEl.textContent = text; s.word = sec; },
    show, setVisible(on) { root.style.visibility = on ? '' : 'hidden'; },
  };
}
