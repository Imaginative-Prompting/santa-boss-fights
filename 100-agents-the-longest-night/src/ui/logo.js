// The title: "The Longest Night" cut in cold iron. The i is a burning candle, its flame is the dot.
// Snow settles on every ledge of every letter; a passing hand knocks it off and bends the flame.
// owner: title. All sizes here are design pixels (1080p); `scale` = canvas pixels per design pixel.

const W = 1120, H = 700;
const LINES = ['The Longest', 'Night'], CANDLE_CHAR = 1; // the i of Night, on the second line
const BLOCK = 900, LEFT = 100, TOP = 92;                 // both lines are set to the same width
const TAU = Math.PI * 2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// repeatable noise for the metal and the wax
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 7, y * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3 + 3) * 0.17;

const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

// exact distance to the nearest empty pixel, inside the mask (Felzenszwalb)
function insideDistance(alpha, w, h) {
  const INF = 1e9, f = new Float32Array(w * h);
  for (let i = 0; i < f.length; i++) f[i] = alpha[i] > 127 ? INF : 0;
  const n = Math.max(w, h), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
  const pass = (off, stride, len) => {
    for (let q = 0; q < len; q++) g[q] = f[off + q * stride];
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + g[v[k]]; }
    for (let q = 0; q < len; q++) f[off + q * stride] = d[q];
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
  for (let i = 0; i < f.length; i++) f[i] = Math.sqrt(f[i]);
  return f;
}

/**
 * createLogo({ scale, burn, dawn, family }) → { el, w, h, update(dt), gust(x, y, dx, dy), shake(power), blowOut(), ignite(on), settle(), flame:{x,y,level}, lit }
 * burn 0..1 = how much candle is left. dawn = the gilded version, for those who were nice.
 */
export function createLogo({ scale = 1, burn = 1, dawn = false, family = 'LN Display' } = {}) {
  const S = clamp(scale, 0.5, 1.4);
  const el = canvasOf(W * S, H * S);
  const ctx = el.getContext('2d');
  const cw = el.width, ch = el.height;

  // ---------- the letters ----------
  const mask = canvasOf(cw, ch), m = mask.getContext('2d', { willReadFrequently: true });
  m.setTransform(S, 0, 0, S, 0, 0);
  m.textBaseline = 'alphabetic'; m.fillStyle = '#fff';
  const set = (px) => { m.font = `700 ${px}px "${family}"`; };
  const fit = (text) => { set(100); return 100 * BLOCK / m.measureText(text).width; };
  const size1 = fit(LINES[0]), size = fit(LINES[1]);
  const rise = (text, px) => { set(px); return m.measureText(text).actualBoundingBoxAscent || px * 0.7; };
  const BASE1 = TOP + rise('T', size1), BASE = BASE1 + size1 * 0.17 + rise('N', size), SPLIT = BASE1 + size1 * 0.12;
  const at = (i) => LEFT + m.measureText(LINES[1].slice(0, i)).width;
  set(size1); m.fillText(LINES[0], LEFT, BASE1);
  set(size); for (let i = 0; i < LINES[1].length; i++) if (i !== CANDLE_CHAR) m.fillText(LINES[1][i], at(i), BASE);
  const xh = Math.max(size * 0.3, m.measureText('x').actualBoundingBoxAscent || size * 0.45);

  // ---------- the candle ----------
  const cx0 = at(CANDLE_CHAR), cx1 = at(CANDLE_CHAR + 1);
  const cx = (cx0 + cx1) / 2, half = clamp((cx1 - cx0) * 0.27, size * 0.045, size * 0.085);
  const full = xh * 0.9, tall = full * lerp(0.42, 1, clamp(burn, 0, 1));
  const top = BASE - tall, wick = top - size * 0.035;
  const body = new Path2D(), q = half / 20;
  body.moveTo(cx - half * 1.8, BASE + 2);
  body.quadraticCurveTo(cx - half * 1.12, BASE - 5 * q, cx - half * 0.98, BASE - 17 * q);
  body.lineTo(cx - half * 0.94, top + 9 * q);
  body.bezierCurveTo(cx - half * 1.06, top - 3 * q, cx - half * 0.72, top - 7 * q, cx - half * 0.5, top - 1 * q);
  body.quadraticCurveTo(cx - half * 0.1, top + 6 * q, cx + half * 0.4, top - 1 * q);
  body.bezierCurveTo(cx + half * 0.62, top - 10 * q, cx + half * 1.06, top - 6 * q, cx + half * 0.98, top + 9 * q);
  body.lineTo(cx + half, BASE - 19 * q);
  body.quadraticCurveTo(cx + half * 1.22, BASE - 4 * q, cx + half * 1.95, BASE + 2);
  body.quadraticCurveTo(cx, BASE + 7 * q, cx - half * 1.8, BASE + 2);
  body.closePath();
  // wax that ran down the sides; more of it the longer it has burned
  const runs = new Path2D();
  const drips = [[-0.86, 0.3, 4.4], [-0.5, 0.66, 3.2], [0.12, 0.24, 3], [0.6, 0.84, 4.6], [0.92, 0.5, 3.8]];
  for (const [ox, len, r0] of drips) {
    const r = r0 * q, x = cx + ox * half, y1 = top + 6 * q + (tall - 16 * q) * len * lerp(1.15, 0.8, burn);
    runs.moveTo(x - r * 1.1, top + 1 * q); runs.quadraticCurveTo(x - r * 0.45, top + 14 * q, x - r * 0.6, y1 - r);
    runs.bezierCurveTo(x - r * 1.5, y1 + r * 1.6, x + r * 1.5, y1 + r * 1.6, x + r * 0.6, y1 - r);
    runs.quadraticCurveTo(x + r * 0.45, top + 14 * q, x + r * 1.1, top + 1 * q); runs.closePath();
  }

  const px = m.getImageData(0, 0, cw, ch).data, alpha = new Uint8ClampedArray(cw * ch);
  for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
  const dist = insideDistance(alpha, cw, ch);

  // ---------- light on the metal: one picture lit by the moon, one lit by the flame ----------
  const cold = canvasOf(cw, ch), warm = canvasOf(cw, ch);
  {
    const cc = cold.getContext('2d'), wc = warm.getContext('2d');
    const ci = cc.createImageData(cw, ch), wi = wc.createImageData(cw, ch), C = ci.data, Q = wi.data;
    const bevel1 = size1 * 0.055 * S, bevel2 = size * 0.047 * S, fx = cx * S, fy = (wick - 30) * S, reach = 900 * S, split = Math.round(SPLIT * S);
    let bevel = bevel1;
    const height = (i) => { const d = dist[i] / bevel; return d < 1 ? d * (2 - d) * 0.5 + d * 0.5 : 1 + (d - 1) * 0.1; };
    const mx = -0.52, my = -0.74, mz = 0.43; // moon: from the upper left
    for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) {
      const i = y * cw + x, a = alpha[i]; if (!a) continue;
      bevel = y < split ? bevel1 : bevel2;
      const u = x / S, v = y / S;
      const n1 = fbm(u * 0.035, v * 0.035), n2 = vnoise(u * 0.22, v * 0.5), scratch = Math.pow(vnoise(u * 0.9 + v * 0.5, v * 0.06 + 9), 6);
      let nx = (height(i - 1) - height(i + 1)) * bevel * 0.62 + (n2 - 0.5) * 0.24;
      let ny = (height(i - cw) - height(i + cw)) * bevel * 0.62 + (vnoise(u * 0.24 + 40, v * 0.46) - 0.5) * 0.24;
      const il = 1 / Math.hypot(nx, ny, 1); nx *= il; ny *= il; const nz = il;
      const pit = smooth(0.52, 0.86, n1), edge = 1 - smooth(0, bevel * 0.34, dist[i]);
      // moon
      const dl = Math.max(0, nx * mx + ny * my + nz * mz);
      const hx = mx, hy = my, hz = mz + 1, hl = 1 / Math.hypot(hx, hy, hz);
      const sp = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) * hl), 26);
      const sky = 0.5 - ny * 0.5, fall = 1 - 0.3 * smooth(TOP, BASE + size * 0.2, v);
      const k = (0.2 + dl * 0.78 + sky * 0.16) * (1 - pit * 0.26) * fall, hi = sp * 0.62 + edge * dl * 0.34 + scratch * 0.12;
      const j = i * 4;
      if (dawn) { C[j] = 214 * k + 255 * hi + 12; C[j + 1] = 158 * k + 224 * hi + 8; C[j + 2] = 82 * k + 160 * hi + 8; }
      else { C[j] = 170 * k + 236 * hi + 9; C[j + 1] = 184 * k + 242 * hi + 12; C[j + 2] = 214 * k + 250 * hi + 22; }
      C[j + 3] = a;
      // flame
      const lx = fx - x, ly = fy - y, lz = 96 * S, ld = Math.hypot(lx, ly, lz), wl = Math.max(0, (nx * lx + ny * ly + nz * lz) / ld);
      const near = Math.pow(clamp(1 - ld / reach, 0, 1), 2.0);
      const wh = Math.pow(Math.max(0, (nx * lx / ld + ny * ly / ld + nz * (lz / ld + 1)) / Math.hypot(lx / ld, ly / ld, lz / ld + 1)), 20);
      const g = near * ((wl * 1.05 + 0.1) * (1 - pit * 0.3) + wh * 1.15 + edge * wl * 0.5);
      Q[j] = 255 * g; Q[j + 1] = 164 * g; Q[j + 2] = 66 * g; Q[j + 3] = a;
    }
    cc.putImageData(ci, 0, 0); wc.putImageData(wi, 0, 0);
    // wax, drawn into the same two pictures
    for (const [c, lit] of [[cc, false], [wc, true]]) {
      c.setTransform(S, 0, 0, S, 0, 0);
      const side = c.createLinearGradient(cx - half * 1.2, 0, cx + half * 1.2, 0);
      if (lit) { side.addColorStop(0, '#6b2f0c'); side.addColorStop(0.45, '#8a4a16'); side.addColorStop(1, '#4d1f08'); }
      else { side.addColorStop(0, '#c3c6cf'); side.addColorStop(0.4, '#a7a8b1'); side.addColorStop(1, '#5a6076'); }
      c.fillStyle = side; c.fill(body); c.fillStyle = side; c.fill(runs);
      c.save(); c.clip(body);
      const deep = c.createLinearGradient(0, top - 8, 0, BASE);
      if (lit) { deep.addColorStop(0, 'rgba(255,205,120,.95)'); deep.addColorStop(0.22, 'rgba(255,150,60,.72)'); deep.addColorStop(0.62, 'rgba(190,80,20,.28)'); deep.addColorStop(1, 'rgba(60,20,5,0)'); }
      else { deep.addColorStop(0, 'rgba(255,240,214,.25)'); deep.addColorStop(1, 'rgba(20,26,44,.55)'); }
      c.fillStyle = deep; c.fillRect(cx - half * 3, top - 20, half * 6, tall + 40); c.restore();
      // runs of wax: lit from the left, a soft dark edge on the right
      c.save(); c.clip(runs);
      const run = c.createLinearGradient(0, top, 0, top + tall * 0.8);
      if (lit) { run.addColorStop(0, 'rgba(255,214,140,.8)'); run.addColorStop(1, 'rgba(255,150,70,.12)'); } else { run.addColorStop(0, 'rgba(240,240,246,.5)'); run.addColorStop(1, 'rgba(200,208,228,.12)'); }
      c.fillStyle = run; c.fillRect(cx - half * 3, top - 20, half * 6, tall + 40); c.restore();
      if (!lit) { c.save(); c.shadowColor = 'rgba(20,16,26,.75)'; c.shadowBlur = 5 * S; c.shadowOffsetX = 2 * S; c.shadowOffsetY = 2 * S; c.globalCompositeOperation = 'source-atop'; c.strokeStyle = 'rgba(30,24,34,.16)'; c.lineWidth = 1.2; c.stroke(runs); c.restore(); }
      c.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  // soft dark behind the letters, so they read on any sky
  const back = canvasOf(cw / 2, ch / 2);
  {
    const b = back.getContext('2d'), far = 4000;
    b.shadowColor = 'rgba(3,5,12,.95)'; b.shadowOffsetX = far;
    for (const blur of [34, 16, 7]) { b.shadowBlur = blur * S * 0.5; b.drawImage(cold, -far, 2 * S, cw / 2, ch / 2); }
  }

  // ---------- ledges: every place where snow can lie ----------
  const solid = (x, y) => { const X = Math.round(x * S), Y = Math.round(y * S); return X >= 0 && Y >= 0 && X < cw && Y < ch && alpha[Y * cw + X] > 127; };
  const ledges = [], open = [];
  const cols = Array.from({ length: W }, () => []);
  for (let x = 0; x < W; x++) {
    const tops = [];
    for (let y = 1; y < H; y++) if (solid(x, y) && !solid(x, y - 1)) tops.push(y);
    const next = [];
    for (const y of tops) {
      let hit = null;
      for (const l of open) if (!l.used && Math.abs(l.last - y) <= 1.5) { hit = l; break; }
      if (hit) { hit.used = true; hit.y.push(y); hit.last = y; next.push(hit); }
      else { const l = { x: x, y: [y], last: y, used: true }; ledges.push(l); next.push(l); }
    }
    open.length = 0; for (const l of next) { l.used = false; open.push(l); }
  }
  const beds = [];
  for (const l of ledges) {
    const n = l.y.length; if (n < 9) continue;
    const rise = Math.max(...l.y) - Math.min(...l.y); if (rise > n * 0.95) continue;
    let under = 0; // a ledge inside a letter catches less
    for (let y = Math.min(...l.y) - 4; y > Math.min(...l.y) - 150 && y > 0; y--) if (solid(l.x + n / 2, y)) { under = 1; break; }
    const bed = { x: l.x, n, y: Float32Array.from(l.y), h: new Float32Array(n), cap: new Float32Array(n), dirty: true, path: null, shade: null, max: 0 };
    const tallest = (4 + (l.y[0] > SPLIT ? 21 : 14) * smooth(9, l.y[0] > SPLIT ? 130 : 80, n)) * (under ? 0.4 : 1);
    for (let i = 0; i < n; i++) {
      const d = Math.min(i, n - 1 - i) + 0.6, X = l.x + i;
      const heat = Math.hypot(X - cx, l.y[i] - wick), melt = smooth(110, 250, heat);
      bed.cap[i] = tallest * (1 - Math.exp(-d / (3.5 + tallest * 0.28))) * (0.62 + 0.76 * vnoise(X * 0.045, l.y[i] * 0.02)) * melt;
      bed.h[i] = bed.cap[i] * (0.5 + 0.35 * vnoise(X * 0.03 + 50, 1));
    }
    for (let k = 0; k < 3; k++) for (let i = 1; i < n - 1; i++) bed.y[i] = (l.y[i - 1] + l.y[i] * 2 + l.y[i + 1]) / 4;
    const id = beds.push(bed) - 1;
    for (let i = 0; i < n; i++) cols[l.x + i].push(id);
  }

  function redrawBed(b) {
    const p = new Path2D(), q = new Path2D(), r = new Path2D(); let max = 0;
    p.moveTo(b.x - 1, b.y[0] + 2.4); q.moveTo(b.x - 1, b.y[0] + 2.4);
    for (let i = 0; i < b.n; i += 2) {
      const X = b.x + i, y = b.y[i], h = b.h[i]; if (h > max) max = h;
      p.lineTo(X, y - h); q.lineTo(X, y - h * 0.42);
      if (i === 0) r.moveTo(X, y - h + 0.7); else r.lineTo(X, y - h + 0.7);
    }
    const e = b.n - 1;
    p.lineTo(b.x + e + 1, b.y[e] + 2.4); q.lineTo(b.x + e + 1, b.y[e] + 2.4);
    for (let i = e; i >= 0; i -= 4) { p.lineTo(b.x + i, b.y[i] + 2.4); q.lineTo(b.x + i, b.y[i] + 2.4); }
    b.path = p; b.shade = q; b.rim = r; b.max = max; b.dirty = false;
  }

  // ---------- things that move ----------
  const flakes = Array.from({ length: 84 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 1.7, s: Math.random() * TAU, v: 34 + Math.random() * 40, a: 0.35 + Math.random() * 0.5, i }));
  const MAXP = 420, grains = Array.from({ length: MAXP }, () => ({ life: 0, x: 0, y: 0, vx: 0, vy: 0, r: 1, a: 1, smoke: false, max: 1 }));
  let head = 0;
  const grain = (x, y, vx, vy, r, life, a = 0.9, smoke = false) => {
    const g = grains[head]; head = (head + 1) % MAXP;
    g.x = x; g.y = y; g.vx = vx; g.vy = vy; g.r = r; g.life = g.max = life; g.a = a; g.smoke = smoke;
  };

  const halo = canvasOf(256, 256);
  {
    const h = halo.getContext('2d'), g = h.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,196,110,.85)'); g.addColorStop(0.12, 'rgba(255,164,74,.42)'); g.addColorStop(0.38, 'rgba(255,130,50,.13)'); g.addColorStop(1, 'rgba(255,110,40,0)');
    h.fillStyle = g; h.fillRect(0, 0, 256, 256);
  }

  // light that lies on snow and iron alike (two fixed gradients, their strength follows the flame)
  const unblue = ctx.createRadialGradient(cx, wick - 30, 20, cx, wick - 30, 760);
  unblue.addColorStop(0, 'rgba(58,26,6,.78)'); unblue.addColorStop(0.45, 'rgba(48,24,10,.5)'); unblue.addColorStop(1, 'rgba(40,24,16,0)');
  const tint = ctx.createRadialGradient(cx, wick - 30, 20, cx, wick - 30, 640);
  tint.addColorStop(0, 'rgba(255,170,84,.42)'); tint.addColorStop(0.4, 'rgba(255,146,62,.2)'); tint.addColorStop(1, 'rgba(255,120,50,0)');

  const flame = { x: cx, y: wick, level: 0, target: 1, lean: 0, leanV: 0, push: 0, scare: 0, abuse: 0, ember: 0, glow: 0 };
  let t = Math.random() * 50, idle = 0, smokeT = 0, wind = -14, buried = 1;

  function deposit(b, i, amount) {
    for (let k = -3; k <= 3; k++) {
      const j = i + k; if (j < 0 || j >= b.n) continue;
      b.h[j] = Math.min(b.cap[j] * buried, b.h[j] + amount * (1 - Math.abs(k) / 4));
    }
    b.dirty = true;
  }
  function knock(b, i, share, vx, vy) {
    const take = b.h[i] * share; if (take < 0.25) return;
    b.h[i] -= take; b.dirty = true;
    if (Math.random() < take * 0.16) grain(b.x + i, b.y[i] - b.h[i] - take * 0.5, vx * (0.4 + Math.random() * 0.6) + (Math.random() - 0.5) * 60, vy * 0.4 - Math.random() * 46, 0.9 + Math.random() * Math.min(3.2, take * 0.26), 0.7 + Math.random() * 0.9);
  }

  const api = {
    el, w: W, h: H, flame, lit: true,
    /** A hand passes at (x, y), moving (dx, dy) design pixels since the last call. */
    gust(x, y, dx, dy) {
      const speed = Math.hypot(dx, dy); if (speed < 1.5) return;
      idle = 0;
      const R = 40, share = clamp(speed / 46, 0.05, 0.85), vx = clamp(dx * 9, -420, 420), vy = clamp(dy * 7, -260, 260);
      for (let X = Math.max(0, Math.floor(x - R)); X < Math.min(W, x + R); X++) for (const id of cols[X]) {
        const b = beds[id], i = X - b.x, d = Math.hypot(X - x, b.y[i] - b.h[i] * 0.5 - y);
        if (d < R) knock(b, i, share * (1 - d / R), vx, vy);
      }
      const fd = Math.hypot(x - flame.x, (y - (flame.y - 22)) * 0.8);
      if (fd < 170) { const k = (1 - fd / 170); flame.push += clamp(dx * 0.05, -2.4, 2.4) * k; flame.scare = clamp(flame.scare + speed * 0.012 * k, 0, 0.86);
        flame.abuse += Math.min(speed, 90) * k * 0.0021;       // wave at it long enough and it goes out
        if (flame.abuse > 1 && api.lit && flame.level > 0.6) { flame.abuse = 0; api.blowOut(clamp(dx * 0.1, -7, 7)); api.onOut?.(); }
      }
    },
    /** Something heavy moved: snow slides off in clumps. power 0..1 */
    shake(power) {
      for (const b of beds) for (let i = 0; i < b.n;) {
        const len = 10 + Math.floor(Math.random() * 34);
        if (Math.random() < power) for (let k = 0; k < len && i + k < b.n; k++) knock(b, i + k, clamp(power * 0.9 + 0.1, 0, 1) * Math.sin(Math.PI * (k + 1) / (len + 1)) ** 0.4, (Math.random() - 0.5) * 26, 0);
        i += len;
      }
      flame.push += (Math.random() - 0.5) * power * 3;
    },
    onOut: null,
    blowOut(push = 7) { flame.target = 0; flame.push += push; flame.ember = 1; smokeT = 1.3; api.lit = false; },
    ignite(now = false) { flame.target = 1; api.lit = true; smokeT = 0; if (now) flame.level = 1; },
    /** Fresh snow, as if nobody had touched it. */
    settle() { for (const b of beds) { for (let i = 0; i < b.n; i++) b.h[i] = b.cap[i] * (0.55 + 0.35 * vnoise((b.x + i) * 0.03 + t, 1)); b.dirty = true; } },
    update(dt) {
      dt = Math.min(dt, 0.05); t += dt; idle += dt;
      buried = 1 + 0.9 * smooth(60, 300, idle);
      wind = -16 + Math.sin(t * 0.21) * 14 + Math.sin(t * 0.57 + 2) * 7;

      // flame: a spring that leans, a level that recovers
      const nz = Math.sin(t * 9.1) * 0.5 + Math.sin(t * 13.7 + 1) * 0.3 + Math.sin(t * 23.3 + 4) * 0.2;
      flame.leanV += ((wind * 0.012 + nz * 0.09 + flame.push) - flame.lean) * 90 * dt - flame.leanV * 9 * dt;
      flame.lean = clamp(flame.lean + flame.leanV * dt, -2.2, 2.2);
      flame.push *= Math.exp(-7 * dt); flame.scare *= Math.exp(-2.6 * dt); flame.abuse *= Math.exp(-0.75 * dt);
      flame.level += (flame.target - flame.level) * (1 - Math.exp(-dt * (flame.target ? 4.2 : 13)));
      flame.ember *= Math.exp(-1.5 * dt);
      const light = flame.level * (1 - flame.scare * 0.75) * (0.93 + nz * 0.075);
      flame.glow = light;

      // ---- draw ----
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, cw, ch);
      ctx.drawImage(back, 0, 0, cw, ch);
      ctx.drawImage(cold, 0, 0);
      ctx.setTransform(S, 0, 0, S, 0, 0);
      if (light > 0.02) {
        ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = clamp(light, 0, 1); ctx.fillStyle = unblue; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(warm, 0, 0, W, H);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

      ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
      for (const b of beds) {
        if (b.dirty) redrawBed(b);
        if (b.max < 0.35) continue;
        ctx.fillStyle = '#c3cfe6'; ctx.fill(b.path);
        ctx.fillStyle = 'rgba(94,116,160,.5)'; ctx.fill(b.shade);
        ctx.strokeStyle = 'rgba(236,242,255,.85)'; ctx.stroke(b.rim);
      }
      // the flame colours snow and iron alike
      if (light > 0.02) {
        ctx.globalCompositeOperation = 'source-atop';
        ctx.globalAlpha = clamp(light, 0, 1); ctx.fillStyle = tint; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }

      // wick
      ctx.strokeStyle = '#1a1210'; ctx.lineWidth = 3.4 * q; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, top + 5 * q); ctx.quadraticCurveTo(cx - 1, top - 2, cx + 1.5, wick + 2); ctx.stroke();
      if (flame.ember > 0.03 && flame.level < 0.4) { ctx.fillStyle = `rgba(255,96,30,${flame.ember})`; ctx.beginPath(); ctx.arc(cx + 1.5, wick + 2, 2.4 * q, 0, TAU); ctx.fill(); }

      if (flame.level > 0.02) {
        const hgt = size * 0.215 * flame.level * (1 - flame.scare * 0.62) * (1 + nz * 0.07), wid = size * 0.043 * (0.55 + 0.45 * flame.level) * (1 - nz * 0.04);
        const tx = cx + 1 + flame.lean * hgt * 0.42, ty = wick - hgt * (1 - Math.min(0.45, Math.abs(flame.lean) * 0.18));
        ctx.globalCompositeOperation = 'lighter';
        const hs = 560 * (0.95 + nz * 0.03); ctx.globalAlpha = clamp(light * 0.8, 0, 1); ctx.drawImage(halo, cx - hs / 2, wick - hgt * 0.45 - hs / 2, hs, hs); ctx.globalAlpha = 1;
        const tongue = (w, h, color, a) => {
          const X = lerp(cx + 1, tx, h), Y = wick + 5 - (wick + 5 - ty) * h, bx = cx + 1;
          ctx.globalAlpha = a; ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(bx, wick + 6);
          ctx.bezierCurveTo(bx - w * 1.25, wick + 3, bx - w * 1.15 + (X - bx) * 0.35, wick - (wick - Y) * 0.42, X, Y);
          ctx.bezierCurveTo(bx + w * 1.15 + (X - bx) * 0.35, wick - (wick - Y) * 0.42, bx + w * 1.25, wick + 3, bx, wick + 6); ctx.fill();
        };
        tongue(wid * 1.25, 1.06, '#c2470c', 0.55); tongue(wid * 0.95, 0.9, '#ff9a2e', 0.8); tongue(wid * 0.62, 0.68, '#ffdf9a', 0.95); tongue(wid * 0.3, 0.42, '#fff6df', 0.9);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      if (smokeT > 0) { smokeT -= dt; if (Math.random() < dt * 46) grain(cx + 1 + (Math.random() - 0.5) * 3, wick - 2, 10 + Math.random() * 16, -46 - Math.random() * 36, 2 + Math.random() * 2, 1.5 + Math.random(), 0.3 * Math.min(1, smokeT * 1.4), true); }

      // falling snow: lands where it can
      ctx.fillStyle = '#dbe5f7';
      for (const f of flakes) {
        const py = f.y; f.y += f.v * dt; f.x += (wind * (0.5 + f.r * 0.4) + Math.sin(t * 1.3 + f.s) * 12) * dt;
        const X = Math.floor(f.x);
        if (X >= 0 && X < W) for (const id of cols[X]) {
          const b = beds[id], i = X - b.x, s = b.y[i] - b.h[i];
          if (py <= s && f.y > s && Math.random() < 0.8) { deposit(b, i, f.r * 0.55 * (1 + buried)); f.y = H + 20; break; }
        }
        if (f.y > H + 6) { f.y = -8; f.x = Math.random() * (W + 120) - 20; }
        const fade = smooth(0, 40, f.y) * (1 - smooth(H - 70, H, f.y)) * smooth(0, 60, f.x) * (1 - smooth(W - 60, W, f.x));
        if (fade > 0.02) { ctx.globalAlpha = f.a * fade; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill(); }
      }
      // what was knocked off, and the smoke of a dead wick
      for (const g of grains) {
        if (g.life <= 0) continue;
        g.life -= dt; const k = clamp(g.life / g.max, 0, 1);
        if (g.smoke) { g.vx += Math.sin(t * 3 + g.max * 9) * 26 * dt; g.r += dt * 9; ctx.fillStyle = '#8d97ad'; ctx.globalAlpha = g.a * k * k; }
        else { g.vy += 420 * dt; g.vx *= Math.exp(-1.7 * dt); g.vy *= Math.exp(-1.1 * dt); ctx.fillStyle = '#d5e0f4'; ctx.globalAlpha = g.a * Math.min(1, k * 2.2) * (1 - smooth(H - 50, H, g.y)); }
        g.x += g.vx * dt; g.y += g.vy * dt;
        ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
  api.ignite(false);
  return api;
}
