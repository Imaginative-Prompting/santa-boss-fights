// A small living candle for menus, drawn on a 2D canvas. It marks the chosen entry, and a switch is a candle that is lit or snuffed.
//   const c = createCandle({ wax: 22 });  parent.append(c.el);      (give c.el a CSS width and height, flame + wax fill it)
//   c.update(dt)      every frame while it can be seen
//   c.lit = false     snuffs it (a thread of smoke goes up), true lights it again
//   c.lean(v)         push the flame sideways / flatten it, v about -1..1: moving air
//   c.flare(1)        burns up for a moment
// Plain library file, no imports.

let sprites = null;
function sprite(r, g, b, hold) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const q = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, `rgba(${r},${g},${b},1)`);
  q.addColorStop(hold, `rgba(${r},${g},${b},.62)`);
  q.addColorStop(0.75, `rgba(${r},${g},${b},.12)`);
  q.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = q;
  x.fillRect(0, 0, 64, 64);
  return c;
}
function getSprites() {
  return sprites || (sprites = {
    outer: sprite(255, 106, 22, 0.3),
    mid: sprite(255, 176, 72, 0.42),
    core: sprite(255, 240, 206, 0.5),
    blue: sprite(70, 110, 255, 0.35),
    smoke: sprite(176, 184, 204, 0.3),
  });
}

const wave = (t, s) => Math.sin(t + s) * 0.5 + Math.sin(t * 2.13 + s * 1.7) * 0.3 + Math.sin(t * 4.71 + s * 2.9) * 0.2;

export function createCandle({ wax = 22, seed = Math.random() * 100, lit = true, scale = 1 } = {}) {
  const el = document.createElement('canvas');
  const ctx = el.getContext('2d');
  let t = seed * 7;
  let level = lit ? 1 : 0;
  let want = lit;
  let air = 0, airV = 0, flare = 0, smokeT = 9;
  let W = 0, H = 0;
  const sparks = [];

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(2, Math.round(el.clientWidth * dpr));
    const h = Math.max(2, Math.round(el.clientHeight * dpr));
    if (w !== W || h !== H) { W = el.width = w; H = el.height = h; }
  }

  const blob = (img, x, y, r, a) => {
    if (a <= 0.004 || r <= 0.2) return;
    ctx.globalAlpha = a;
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  };

  function drawWax(cx, top, w, h) {
    const glow = 0.25 + 0.75 * level;
    const g = ctx.createLinearGradient(0, top, 0, top + h);
    g.addColorStop(0, `rgba(${Math.round(150 + 105 * glow)},${Math.round(130 + 82 * glow)},${Math.round(112 + 36 * glow)},1)`);
    g.addColorStop(0.35, `rgba(${Math.round(120 + 72 * glow)},${Math.round(104 + 40 * glow)},${Math.round(88 + 8 * glow)},1)`);
    g.addColorStop(1, 'rgba(58,48,42,1)');
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    const l = cx - w / 2, r = cx + w / 2, b = top + h, k = w * 0.16;
    ctx.beginPath();
    ctx.moveTo(l - k * 0.3, top + k * 1.2);
    ctx.quadraticCurveTo(l + k, top - k * 0.5, cx - w * 0.12, top + k * 0.9);
    ctx.quadraticCurveTo(cx + w * 0.2, top + k * 1.6, r - k * 0.6, top - k * 0.2);
    ctx.quadraticCurveTo(r + k * 0.5, top + k, r + k * 0.1, top + h * 0.34);
    ctx.quadraticCurveTo(r - k * 0.3, top + h * 0.5, r, top + h * 0.72);
    ctx.lineTo(r, b);
    ctx.lineTo(l, b);
    ctx.lineTo(l, top + h * 0.62);
    ctx.quadraticCurveTo(l - k * 0.9, top + h * 0.56, l - k * 0.6, top + h * 0.36);
    ctx.closePath();
    ctx.fill();
    // one run of wax, catching the light
    ctx.globalAlpha = 0.35 * glow;
    ctx.fillStyle = '#ffe9c4';
    ctx.beginPath();
    ctx.ellipse(l + w * 0.26, top + h * 0.32, w * 0.07, h * 0.24, 0, 0, 7);
    ctx.fill();
  }

  function draw() {
    fit();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    const S = getSprites();
    const px = W / Math.max(1, el.clientWidth);
    const waxW = (H / 100) * wax * 0.62, waxH = (H / 100) * wax;
    const cx = W * 0.5, top = H - waxH;
    if (wax > 0) drawWax(cx, top, waxW, waxH);

    // the wick
    const wickH = H * 0.055;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = level > 0.3 ? '#3a1c10' : '#1a1512';
    ctx.lineWidth = Math.max(1, 1.8 * px * scale);
    ctx.beginPath();
    ctx.moveTo(cx, top + 1);
    ctx.quadraticCurveTo(cx, top - wickH * 0.6, cx + wickH * 0.25, top - wickH);
    ctx.stroke();

    const base = top - wickH * 0.55;
    ctx.globalCompositeOperation = 'lighter';

    if (level > 0.01) {
      const S2 = Math.sqrt(level);
      const breathe = 1 + 0.07 * wave(t * 5.3, seed) + 0.05 * wave(t * 13, seed * 2);
      const fh = (H - waxH) * 0.7 * S2 * breathe * (1 + flare * 0.35) * (1 - Math.min(0.3, Math.abs(air) * 0.25));
      const fw = (H - waxH) * 0.125 * S2 * (1 + flare * 0.25);
      blob(S.outer, cx, base - fh * 0.42, Math.min(W * 0.5, fh * 0.9), 0.2 * level * breathe);
      const N = 22;
      for (let pass = 0; pass < 3; pass++) {
        const img = pass === 0 ? S.outer : pass === 1 ? S.mid : S.core;
        const wide = pass === 0 ? 1.5 : pass === 1 ? 1.08 : 0.66;
        const tall = pass === 0 ? 1 : pass === 1 ? 0.86 : 0.62;
        const al = pass === 0 ? 0.16 : pass === 1 ? 0.24 : 0.3;
        for (let i = 0; i < N; i++) {
          const k = i / (N - 1);
          const y = k * fh * tall;
          const h = y / Math.max(1, fh);
          const sway = (wave(t * 3.1 - h * 2.2, seed) * 0.1 + wave(t * 7.7 - h * 4, seed * 3) * 0.045) * h * fh;
          const x = cx + sway + air * Math.pow(h, 1.5) * fh * 0.85 + wickH * 0.2;
          const profile = Math.pow(1 - k, 0.72) * Math.min(1, 0.42 + k * 3.2);
          blob(img, x, base - y, fw * wide * (0.28 + profile * 1.12), al * level * (0.55 + 0.45 * (1 - k)));
        }
      }
      blob(S.blue, cx, base + fw * 0.05, fw * 1.05, 0.4 * level);
    }

    // sparks when it flares, smoke when it goes out
    for (const s of sparks) blob(S.mid, s.x * W, s.y * H, s.r * px, Math.min(1, s.life * 2));
    if (smokeT < 1.5) {
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 12; i++) {
        const a = smokeT - i * 0.05;
        if (a < 0 || a > 1.1) continue;
        const y = base - a * (H - waxH) * 0.85;
        blob(S.smoke, cx + wave(a * 6 + i * 0.4, seed) * W * 0.1 * a, y, W * (0.035 + a * 0.13), 0.28 * (1 - a / 1.1));
      }
    }
    ctx.globalAlpha = 1;
  }

  return {
    el,
    get lit() { return want; },
    set lit(v) {
      v = !!v;
      if (v === want) return;
      want = v;
      if (v) flare = 1; else smokeT = 0;
    },
    /** Sets it without the show (first draw of a page). */
    set(v) { want = !!v; level = want ? 1 : 0; smokeT = 9; flare = 0; },
    get level() { return level; },
    lean(v) { airV += Math.max(-3, Math.min(3, v)) * 9; },
    flare(v = 1) {
      flare = Math.max(flare, v);
      for (let i = 0; i < 7; i++) sparks.push({ x: 0.5 + (Math.random() - 0.5) * 0.1, y: 0.42, vx: (Math.random() - 0.5) * 0.9, vy: -0.5 - Math.random() * 0.7, r: 1.4 + Math.random() * 1.6, life: 0.3 + Math.random() * 0.4 });
    },
    update(dt) {
      dt = Math.min(0.05, dt || 0);
      t += dt;
      smokeT += dt;
      level += ((want ? 1 : 0) - level) * Math.min(1, dt * (want ? 11 : 16));
      airV += (-air * 130 - airV * 11) * dt;
      air = Math.max(-0.9, Math.min(0.9, air + airV * dt));
      flare = Math.max(0, flare - dt * 3.2);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 1.1 * dt;
      }
      draw();
    },
  };
}
