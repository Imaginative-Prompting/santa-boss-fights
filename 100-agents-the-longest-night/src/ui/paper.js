// Old parchment, computed: big stains, fibres, dark worn edges, a torn outline. Plain library file, no imports.
//   const canvas = makePaper(width, height, { seed, torn: 10, light: [x, y, r] })   size in canvas pixels; half the shown size is plenty
//   light = where candlelight falls on it (shares of width and height, radius as a share of the longer side)

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function makePaper(w, h, { seed = 7, torn = 9, light = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  // The wide, soft shapes are worked out on a grid four times coarser and blended in between: the same look for a third less work.
  const Q = 4, gw = Math.ceil(w / Q) + 2, gh = Math.ceil(h / Q) + 2;
  const wide = new Float32Array(gw * gh), deep = new Float32Array(gw * gh), edge = new Float32Array(gw * gh);
  for (let j = 0, k = 0; j < gh; j++) for (let i = 0; i < gw; i++, k++) {
    const x = i * Q, y = j * Q;
    wide[k] = 0.86 + noise(x / 150, y / 150, seed) * 0.13 + (noise(x / 38, y / 38, seed + 1) - 0.5) * 0.09;
    deep[k] = Math.max(0, noise(x / 74 + 9, y / 74, seed + 8) - 0.62) * 1.6;
    edge[k] = (noise(x / 17, y / 17, seed + 5) - 0.5) * torn * 1.5;
  }
  for (let y = 0; y < h; y++) {
    const crease = w * 0.5 - (noise(3, y / 60, seed) - 0.5) * 3, gj = Math.floor(y / Q), fy = y / Q - gj, row = gj * gw;
    for (let x = 0; x < w; x++) {
      const gi = Math.floor(x / Q), fx = x / Q - gi, k = row + gi;
      const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
      const at = (f) => f[k] * wa + f[k + 1] * wb + f[k + gw] * wc + f[k + gw + 1] * wd;
      const i = (y * w + x) * 4;
      const fibre = noise(x / 26, y / 1.7, seed + 2) * 0.6 + noise(x / 1.8, y / 30, seed + 3) * 0.4;
      const grain = hash(x, y, seed + 4);
      // distance to the torn edge
      const border = Math.min(x, y, w - 1 - x, h - 1 - y);
      const e = border - torn * 0.75 + at(edge) + (border < torn * 3 ? (noise(x / 4.5, y / 4.5, seed + 6) - 0.5) * torn * 0.5 : 0);
      const alpha = Math.max(0, Math.min(1, e + 0.5));
      const burn = Math.exp(-Math.max(0, e) / (torn * 2.6));
      const stain = at(deep);
      let v = at(wide) + (fibre - 0.5) * 0.085 + (grain - 0.5) * 0.045;
      v *= 1 - burn * 0.5 - stain * 0.24;
      // a crease down the middle, once folded
      const fold = Math.abs(x - crease);
      if (fold < 2.2) v *= 0.955 + fold * 0.02;
      d[i] = 222 * v;
      d[i + 1] = 203 * v * (1 - burn * 0.1 - stain * 0.03);
      d[i + 2] = 162 * v * (1 - burn * 0.26 - stain * 0.1);
      d[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (light) {
    const L = Math.max(w, h), g = ctx.createRadialGradient(light[0] * w, light[1] * h, 0, light[0] * w, light[1] * h, light[2] * L);
    g.addColorStop(0, 'rgba(255,190,96,.13)');
    g.addColorStop(0.42, 'rgba(120,60,10,.05)');
    g.addColorStop(1, 'rgba(18,8,2,.6)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  return c;
}
