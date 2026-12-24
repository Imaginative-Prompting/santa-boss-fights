// Engraved ornaments and small line icons. Plain library, no @module line. Everything is grown from curves in code.
//
//   import { ornament, icon } from './icons.js';
//   el.innerHTML = ornament('divider', { width: 560, motif: 'star' })    motif: star holly bell candle flake quill hook | none
//   el.innerHTML = ornament('corner', { size: 150 })                     top left corner; turn the others with CSS scale(-1,1) ...
//   frame(el, { size: 130, inset: 14 })                                  four corners into a positioned element
//   icon('flask', { size: 28 })                                          see ICONS below for the names
// Sizes are pixels at 1920x1080 (they become calc(var(--u) * N)). Colour = currentColor, so set it on the parent.

const f = (v) => (Math.abs(v) < 0.005 ? '0' : (+v.toFixed(2)).toString());

/** A curve whose bend changes evenly from k0 to k1 along its length: that's how a pen makes a flourish. */
function sweep(x, y, heading, len, k0, k1, steps = 40) {
  const pts = [[x, y, heading]];
  const ds = len / steps;
  let h = heading;
  for (let i = 0; i < steps; i++) {
    const k = k0 + (k1 - k0) * ((i + 0.5) / steps) ** 1.6;
    h += k * ds * 0.5;
    x += Math.cos(h) * ds; y += Math.sin(h) * ds;
    h += k * ds * 0.5;
    pts.push([x, y, h]);
  }
  return pts;
}
/** Points → a filled ribbon that swells and tapers like an engraver's line. */
function ribbon(pts, width) {
  const L = [], R = [], n = pts.length - 1;
  pts.forEach(([x, y, h], i) => {
    const w = width(i / n) / 2, nx = -Math.sin(h) * w, ny = Math.cos(h) * w;
    L.push([x + nx, y + ny]); R.push([x - nx, y - ny]);
  });
  return 'M' + [...L, ...R.reverse()].map(([x, y]) => f(x) + ' ' + f(y)).join('L') + 'Z';
}
/** y as a function of x → points with their direction. */
function along(x0, x1, fn, steps = 90) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, e = 0.002, dx = (x1 - x0) * 2 * e;
    pts.push([x0 + (x1 - x0) * t, fn(t), Math.atan2(fn(t + e) - fn(t - e), dx)]);
  }
  return pts;
}
const at = (pts, t) => pts[Math.round(t * (pts.length - 1))];
const dot = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
function leaf(x, y, h, len, fat) {
  const c = Math.cos(h), s = Math.sin(h), p = (u, v) => `${f(x + c * u - s * v)} ${f(y + s * u + c * v)}`;
  return `M${p(0, 0)}C${p(len * 0.25, -fat)} ${p(len * 0.7, -fat)} ${p(len, 0)}C${p(len * 0.62, fat * 0.35)} ${p(len * 0.3, fat * 0.35)} ${p(0, 0)}Z`;
}
/** A curl that leaves a stem and rolls up into a bead. side = 1 (down) or -1 (up). */
function curl(from, side, len, tight, w = 1.6, angle = 0.5) {
  const pts = sweep(from[0], from[1], from[2] + side * angle, len, side * -0.004, side * tight, 56);
  const end = pts[pts.length - 1];
  return ribbon(pts, (t) => 0.4 + w * Math.min(1, t * 5) * (1 - t * 0.55)) + dot(end[0], end[1], w * 1.05);
}

const MOTIF = {
  star: () => 'M0-13 2.600-2.600 13 0 2.600 2.600 0 13-2.600 2.600-13 0-2.600-2.600ZM5.400-5.400 7.600-7.600M0 0',
  flake: () => {
    let d = '';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a), p = (u, v) => `${f(c * u - s * v)} ${f(s * u + c * v)}`;
      d += `M${p(0, -0.7)}L${p(13, -0.5)}L${p(14, 0)}L${p(13, 0.5)}L${p(0, 0.7)}Z`;
      for (const [u, l] of [[5, 4], [8.6, 3]]) for (const v of [1, -1]) d += `M${p(u, 0)}L${p(u + l, v * l)}L${p(u + l + 0.9, v * (l - 0.7))}L${p(u + 1.5, 0)}Z`;
    }
    return d;
  },
  holly: () => holly(-0.35, -1) + holly(Math.PI + 0.35, 1) + dot(-3.200, 3.600, 2.700) + dot(3.200, 3.600, 2.700) + dot(0, -1.800, 2.700),
  bell: () => 'M0-13.500a2.300 2.300 0 0 1 2.300 2.300l-.1.700C7-9.200 8.200-5.400 8.400-.700 8.600 3.400 9.800 5.600 12 7.200V9H-12V7.200C-9.800 5.600-8.600 3.400-8.400-.700-8.200-5.400-7-9.200-2.200-10.500l-.1-.700A2.300 2.300 0 0 1 0-13.500Z' + dot(0, 11.200, 2.500),
  candle: () => 'M-2.600-2H2.600V12.500H-2.600ZM-7 13.300H7V15H-7ZM0-14C2.200-10.800 3.200-9 3.200-7A3.200 3.200 0 0 1-3.200-7C-3.200-9-2.200-10.800 0-14Z',
  hook: () => ribbon([...sweep(0, 14, -Math.PI / 2, 16, 0, 0, 10), ...sweep(0, -2, -Math.PI / 2, 21, -0.150, -0.160, 26).slice(1)], () => 4),
  quill: () => 'M-10 13C-5 4 0-6 13-14 11-6 9-1 4.500 3.500L1 4.200 3.500 5.200C-.5 8.200-4 8.800-6.300 8.700L-8.800 13.500Z',
  none: () => '',
};
function holly(h, side) {
  // Half a holly leaf outline with drawn-in bays between its spines, mirrored on the mid rib.
  const pts = [[0, 0], [3, 4.2], [6, 2.6], [9, 6], [12, 3], [15.500, 5], [17.500, 1.800], [22, 0]];
  const c = Math.cos(h), s = Math.sin(h);
  const p = ([u, v], m) => { const x = u + 2.500, y = v * m; return [c * x - s * y, s * x + c * y]; };
  const run = (list, m) => list.map((q, i) => {
    const [x, y] = p(q, m);
    if (!i) return `${f(x)} ${f(y)}`;
    const a = list[i - 1], mid = p([(a[0] + q[0]) / 2, Math.min(a[1], q[1]) * 0.7], m);
    return `Q${f(mid[0])} ${f(mid[1])} ${f(x)} ${f(y)}`;
  }).join('');
  return `M${run(pts, 1)}M${run(pts, -1)}` + ribbon([[...p([1, 0], 1), h], [...p([20, 0], 1), h]], (t) => 0.9 - t * 0.6);
}

function dividerHalf(L, start) {
  // The stem: a long quiet wave, thickest near the middle of the page, running out to nothing.
  const stem = along(start, start + L, (t) => -4.200 * Math.sin(Math.PI * 2.2 * Math.max(0, t) ** 0.8) * Math.max(0, 1 - t) ** 1.200);
  let d = ribbon(stem, (t) => 0.5 + 1.900 * Math.min(1, t * 9) * (1 - t) ** 0.8);
  const u = Math.min(1, 236 / L);
  d += curl(at(stem, 0.055 * u), -1, 40, 0.300, 1.700, 0.55);
  d += curl(at(stem, 0.150 * u), 1, 46, 0.270, 1.700, 0.45);
  d += curl(at(stem, 0.330 * u), -1, 34, 0.330, 1.300, 0.45);
  d += curl(at(stem, 0.480 * u), 1, 25, 0.420, 1.050, 0.45);
  for (const [t, s, l] of [[0.1, 1, 11], [0.235, -1, 11], [0.28, 1, 9], [0.41, 1, 8], [0.44, -1, 7], [0.58, -1, 7]]) {
    const q = at(stem, t * u);
    d += leaf(q[0], q[1], q[2] + s * 0.62, l, s > 0 ? -l * 0.26 : l * 0.26);
  }
  const tip = at(stem, 1);
  return d + dot(tip[0] + 5, tip[1], 0.9);
}

function cornerPath(S) {
  // One stem along the top edge, falling in from the star and ending parallel to it; the other is its mirror image.
  const k = 150 / S;
  const all = along(0.150 * S, S, (t) => (0.040 + 0.110 * Math.max(0, 1 - t * 1.500) ** 2 + 0.022 * Math.sin(Math.PI * 2 * t) * (1 - t)) * S);
  let d = ribbon(all, (t) => 0.5 + 2.200 * Math.min(1, t * 7) * (1 - t) ** 0.7);
  d += curl(at(all, 0.130), 1, S * 0.300, 0.230 * k, 2.100, 0.35);
  d += curl(at(all, 0.400), 1, S * 0.240, 0.290 * k, 1.700, 0.45);
  d += curl(at(all, 0.330), -1, S * 0.130, 0.480 * k, 1.300, 0.5);
  d += curl(at(all, 0.620), 1, S * 0.150, 0.420 * k, 1.200, 0.45);
  for (const [t, s, l] of [[0.22, -1, 11], [0.47, -1, 10], [0.55, 1, 9], [0.7, -1, 8], [0.8, 1, 6]]) {
    const q = at(all, t), m = l / k;
    d += leaf(q[0], q[1], q[2] + s * 0.6, m, s > 0 ? -m * 0.26 : m * 0.26);
  }
  return d;
}

const cache = new Map();
/** Returns an <svg> string. */
export function ornament(kind, { width = 520, size = 140, motif = 'star', opacity = 1 } = {}) {
  const key = [kind, width, size, motif, opacity].join();
  let out = cache.get(key);
  if (out) return out;
  if (kind === 'corner') {
    const d = cornerPath(150);
    out = `<svg class="orn orn-corner" viewBox="0 0 150 150" style="display:block;overflow:visible;width:calc(var(--u,1px)*${size});height:calc(var(--u,1px)*${size});opacity:${opacity}" aria-hidden="true" fill="currentColor"><path d="${d}"/><path d="${d}" transform="matrix(0 1 1 0 0 0)"/><path d="${MOTIF.star()}" transform="translate(11 11) scale(.8)"/></svg>`;
  } else {
    const H = 44, L = width / 2 - 24;
    const start = motif === 'none' ? 3 : motif === 'holly' ? 27 : 18;
    const half = dividerHalf(L - start, start);
    out = `<svg class="orn orn-divider" viewBox="${-width / 2} ${-H / 2} ${width} ${H}" style="display:block;overflow:visible;width:calc(var(--u,1px)*${width});height:calc(var(--u,1px)*${H});opacity:${opacity}" aria-hidden="true" fill="currentColor"><path d="${half}"/><path d="${half}" transform="scale(-1 1)"/><path d="${(MOTIF[motif] || MOTIF.star)()}"/></svg>`;
  }
  cache.set(key, out);
  return out;
}
/** Puts four corners into an element (it must be positioned). Returns the wrapper, so it can be faded or removed. */
export function frame(el, { size = 140, inset = 18, opacity = 0.9 } = {}) {
  const w = document.createElement('div');
  w.className = 'orn-frame';
  w.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  const u = `calc(var(--u,1px)*${inset})`;
  w.innerHTML = [['left', 'top', '1,1'], ['right', 'top', '-1,1'], ['left', 'bottom', '1,-1'], ['right', 'bottom', '-1,-1']]
    .map(([x, y, s]) => `<div style="position:absolute;${x}:${u};${y}:${u};transform:scale(${s})">${ornament('corner', { size, opacity })}</div>`).join('');
  el.append(w);
  return w;
}

/* Line icons on a 48 x 48 field. L = line, F = filled, T = thin line. */
const L = (d) => `<path d="${d}"/>`, F = (d) => `<path d="${d}" fill="currentColor" stroke="none"/>`, T = (d) => `<path d="${d}" stroke-width="1.300" opacity=".75"/>`;
export const ICONS = {
  flask: L('M19 5h10M20.500 5v9.500C13.500 17.500 9.500 23 9.500 30c0 8 6 13 14.500 13s14.500-5 14.500-13c0-7-4-12.500-11-15.500V5') + F('M12.400 29c4-3 7.600 2 11.600 0s7.600-3 11.600 0c.300 7-4.600 11.200-11.600 11.200S12.100 36 12.400 29Z') + T('M18.500 11h11'),
  sword: L('M24 3 27.500 8.500V31h-7V8.500ZM13 31.500h22M24 34.500v6') + T('M24 9v21') + F('M24 40a3 3 0 1 0 .01 0Z'),
  heavy: L('M31 5 36.500 11.500 21 27l-6-6ZM12 23.500 24.500 36M15.500 29 7 37.500') + T('M32 9.500 19 23M37 22l4 2M33 28l3.500 4M28 33l1 5') + F('M6.500 38.500a2.600 2.600 0 1 0 .01 0Z'),
  dodge: L('M39 30C35 39 25 42.500 16.500 38 8 33.500 6 23 11.500 15.500 16.500 8.500 27 7.500 33 13.500') + L('M34.500 5.500 34 14.500 25 14') + T('M29.500 31.500c-4 3-9.500 2.200-12-1.300-2.700-4-1.500-9.300 2.500-11.700'),
  guard: L('M24 4.500 39 10v12.500C39 32.500 33 39.500 24 43.500 15 39.500 9 32.500 9 22.500V10Z') + T('M24 9v29.500M13 20.500h22'),
  deflect: L('M8 40 31 15M40 40 17 15') + F('M24 2l1.700 5.800L31.500 9.500 25.700 11.200 24 17l-1.700-5.800L16.500 9.500l5.800-1.700Z') + T('M10 6l4 4M38 6l-4 4M5 17h5M38 17h5') + L('M12.500 34.500 6.500 32M35.500 34.500l6-2.500'),
  lock: L('M24 10a14 14 0 1 0 .01 0Z') + L('M24 3v8M24 37v8M3 24h8M37 24h8') + F('M24 21a3 3 0 1 0 .01 0Z'),
  heal: L('M24 41C12 32 6.500 25.500 6.500 17.500 6.500 11.500 11 7.500 16 7.500c3.500 0 6.500 2 8 5 1.500-3 4.500-5 8-5 5 0 9.500 4 9.500 10C41.500 25.500 36 32 24 41Z') + T('M12 18c0-3 2-5 4.500-5'),
  quill: L('M9 42 16 30C18 17 27 7.500 42 4.500 41 19 33.500 28.500 20.500 32L16 30M9 42l3-9') + T('M16 30C22 21 29 14 37 9M24 30l5-9M31 25.500l3-10') + F('M8 41.500h8v1.700H8Z'),
  list: L('M12 7.500C12 5.500 13.500 4 15.500 4H37v33.500c0 3.500-2 6.500-5.500 6.500H11C7.500 44 6 41.500 6 39v-2h20v2c0 3 2 5 5 5M12 7.500V37') + T('M18 13h13M18 19.500h13M18 26h8M18 32h10'),
  bell: L('M24 5a3 3 0 0 1 3 3c6 1.500 9 6.500 9 13 0 7 1.500 10.500 5 13H7c3.500-2.500 5-6 5-13 0-6.500 3-11.500 9-13a3 3 0 0 1 3-3Z') + F('M24 37a3.500 3.500 0 1 0 .01 0Z') + T('M17 16c1-2.500 2.700-4 5-4.500'),
  gift: L('M7 17h34v9H7ZM10 26h28v17H10ZM24 17v26M24 17c-9 0-13-3-12-7 1-3.500 8-3.500 12 7ZM24 17c9 0 13-3 12-7-1-3.500-8-3.500-12 7Z') + T('M14 30v9M34 30v9'),
  candle: L('M18 22h12v20H18ZM11 42h26M24 22v-3') + F('M24 4c3.500 4.500 5 7 5 9.700a5 5 0 0 1-10 0C19 11 20.500 8.500 24 4Z') + T('M18 27c2 0 2 5 4 5s1.500-3 3-3'),
  coal: L('M7 30 14 15l12-5 12 8 4 13-8 10-18 1Z') + T('M14 15l7 12 17-9M21 27 7 30M21 27l-5 15M21 27l13 14M21 27l5-17') + F('M23 28.500l7-2.500 2.500 8Z'),
  skull: L('M24 5C13.500 5 7.500 12 7.500 21c0 6 2.500 9.500 6 12v6.500h21V33c3.500-2.500 6-6 6-12C40.500 12 34.500 5 24 5Z') + F('M16 19a4.500 4.500 0 1 0 .01 0ZM32 19a4.500 4.500 0 1 0 .01 0ZM24 28l2.500 5h-5Z') + T('M19.500 39.500v-4M24 39.500v-4M28.500 39.500v-4'),
  star: F('M24 4l4.500 15.500L44 24l-15.500 4.500L24 44l-4.500-15.500L4 24l15.500-4.500Z'),
  hourglass: L('M11 5h26M11 43h26M14 5c0 11 8 13 8 19s-8 8-8 19M34 5c0 11-8 13-8 19s8 8 8 19') + F('M17 40.500c1-5 4-7 7-9.500 3 2.500 6 4.500 7 9.500ZM19 12.500h10c-1 3-3.500 5-5 7-1.500-2-4-4-5-7Z'),
  eye: L('M3.500 24C9 15 16 10.500 24 10.500S39 15 44.500 24C39 33 32 37.500 24 37.500S9 33 3.500 24Z') + L('M24 16.500a7.500 7.500 0 1 0 .01 0Z') + F('M24 20.500a3.500 3.500 0 1 0 .01 0Z'),
  hook: L('M20 43V17a9.500 9.500 0 0 1 19 0v3h-6.500v-3a3 3 0 0 0-6 0v26Z') + T('M20 34l6.500-5M20 25l6.500-5M21.500 14l6 0M28 8l2 6M36.500 11l-4 4'),
  flake: L('M24 4v40M6.700 14l34.600 20M41.300 14 6.700 34') + T('M24 11l-5-5M24 11l5-5M24 37l-5 5M24 37l5 5M12.700 17.500l-6.800 1.800M12.700 17.500 11 10.500M35.300 30.500l6.800-1.800M35.300 30.500l1.700 7M35.300 17.500l6.800 1.800M35.300 17.500l1.700-7M12.700 30.500l-6.800-1.800M12.700 30.500 11 37.500'),
  sound: L('M6 18.500h8L25 9v30L14 29.500H6Z') + T('M31 17c3 4 3 10 0 14M36.500 12c6 7 6 17 0 24'),
  gear: L('M24 16a8 8 0 1 0 .01 0Z') + L('M24 4v6M24 38v6M4 24h6M38 24h6M9.900 9.900l4.200 4.200M33.900 33.900l4.200 4.200M38.100 9.900l-4.200 4.200M14.100 33.900l-4.200 4.200') + T('M24 10a14 14 0 1 0 .01 0Z'),
  pad: L('M14 13h20c6 0 9 6 10 14 .800 6-1 9-4 9-4 0-5-6-9-6H17c-4 0-5 6-9 6-3 0-4.800-3-4-9 1-8 4-14 10-14Z') + T('M15 18v7M11.500 21.500h7') + F('M33 17.500a1.700 1.700 0 1 0 .01 0ZM33 22.500a1.700 1.700 0 1 0 .01 0ZM30.500 20a1.700 1.700 0 1 0 .01 0ZM35.500 20a1.700 1.700 0 1 0 .01 0Z'),
};
/** icon('flask') → <svg> string, `size` in pixels at 1080p, or em: true to follow the text. */
export function icon(name, { size = 28, em = false, weight = 2.1 } = {}) {
  const s = em ? '1.300em' : `calc(var(--u,1px)*${size})`;
  return `<svg class="ico ico-${name}" viewBox="0 0 48 48" style="display:inline-block;vertical-align:middle;overflow:visible;width:${s};height:${s}" fill="none" stroke="currentColor" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}
