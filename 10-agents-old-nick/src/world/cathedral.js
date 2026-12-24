// The workshop-cathedral at the Pole: twin towers, chimneys for pinnacles, a snowflake for a rose window,
// and a clock that has almost reached midnight.
import * as THREE from 'three';
import { Builder, archPts, circlePts, rng } from './util.js';
import { TERRACE_H } from './ground.js';

export const FACADE_Z = -56, ROSE_Y = 22.6, ROSE_R = 7.2;

// --- stained glass ---------------------------------------------------------
export function makeRoseTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.translate(S / 2, S / 2);
  const R = S / 2 - 6, r = rng(7);
  const reds = ['#ff3a14', '#ff5a1c', '#e8240c', '#ff7a26'], golds = ['#ffb347', '#ffd27a', '#ffc45a', '#ff9d2e'], greens = ['#3fae5a', '#2f8f4c', '#7cc46a'], blues = ['#5aa9d8', '#8fd0ee', '#3b7fb8'];
  const pick = a => a[Math.floor(r() * a.length)];
  // petals of glass, ring by ring
  const rings = [[0, .13, 6, golds], [.13, .30, 12, golds], [.30, .47, 12, reds], [.47, .64, 24, golds], [.64, .80, 24, reds], [.80, .97, 36, greens]];
  for (const [a, b, n, pal] of rings) for (let i = 0; i < n; i++) {
    const parts = b > .3 ? 3 : 2;
    for (let q = 0; q < parts; q++) {
      const t0 = (i + (n % 12 ? 0 : 0)) / n * Math.PI * 2, t1 = (i + 1) / n * Math.PI * 2, r0 = R * (a + (b - a) * q / parts), r1 = R * (a + (b - a) * (q + 1) / parts);
      g.beginPath(); g.arc(0, 0, r0, t0, t1); g.arc(0, 0, r1, t1, t0, true); g.closePath();
      g.fillStyle = r() < .12 ? pick(blues) : r() < .2 ? pick(golds) : pick(pal); g.globalAlpha = .55 + r() * .45; g.fill(); g.globalAlpha = 1;
      g.lineWidth = 2.2; g.strokeStyle = '#000'; g.stroke();
    }
  }
  // the snowflake itself: white-gold glass cut by thick lead
  const arm = (w, col) => {
    g.lineCap = 'round'; g.strokeStyle = col;
    for (let k = 0; k < 6; k++) {
      g.save(); g.rotate(k * Math.PI / 3);
      g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R * .9); g.stroke();
      for (const [y, l] of [[.30, .17], [.48, .22], [.66, .17], [.80, .10]]) { g.beginPath(); g.moveTo(-R * l * .87, -R * (y + l * .5)); g.lineTo(0, -R * y); g.lineTo(R * l * .87, -R * (y + l * .5)); g.stroke(); }
      g.restore();
    }
    g.lineWidth = w; g.beginPath(); for (let k = 0; k <= 6; k++) { const a = k * Math.PI / 3 - Math.PI / 2; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * R * .2, Math.sin(a) * R * .2); } g.stroke();
  };
  arm(44, '#000'); arm(27, '#fff1cf');
  // lead between the snowflake panes
  g.strokeStyle = '#000'; g.lineWidth = 5; for (const q of [.3, .64]) { g.beginPath(); g.arc(0, 0, R * q, 0, 7); g.stroke(); }
  g.lineWidth = 26; g.beginPath(); g.arc(0, 0, R * .985, 0, 7); g.stroke();
  // soot in the corners of the panes
  const v = g.createRadialGradient(0, 0, R * .15, 0, 0, R); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = v; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function makeNumeralTexture() { // a ring of gilded numerals set into the stone around the window: the window is the clock
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.translate(S / 2, S / 2);
  g.strokeStyle = '#c98a3a'; g.lineWidth = 5; for (const q of [.402, .494]) { g.beginPath(); g.arc(0, 0, S * q, 0, 7); g.stroke(); }
  g.fillStyle = '#ffc56a'; g.font = 'bold 74px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { g.save(); g.rotate(i * Math.PI / 6); g.translate(0, -S * .447); g.scale(.86, 1.0); g.fillText(n, 0, 3); g.restore(); });
  for (let i = 0; i < 60; i++) if (i % 5) { g.save(); g.rotate(i * Math.PI / 30); g.fillRect(-2.5, -S * .455, 5, 14); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const STONE = [.21, .235, .28], DARK = [.10, .115, .145], TRIM = [.30, .325, .37], IRON = [.055, .06, .07], GLASS = [1, .62, .26], ROOF = [.085, .105, .14];

export function createCathedral({ mats, U, roseTex }) {
  const b = new Builder(), group = new THREE.Group(); group.name = 'cathedral';
  const R = rng(99);
  const col = a => b.color(a[0], a[1], a[2]);
  const Y0 = TERRACE_H;

  // a tall lit lancet window with stone frame, front face looking +Z
  const lancet = (x, y, z, w, h, lit = 1, mull = true) => {
    b.push().move(x, y, z);
    const A = archPts(w, h, 5, 1.05), B2 = archPts(w * 1.42, h + w * .02, 5, 1.05).map(([px, py]) => [px, py === 0 ? -w * .16 : py]);
    b.emit(.0, .4); col(TRIM); b.band(A, B2, .28, .42);
    b.emit(lit, 1); col(GLASS); const gl = A.map(p => p); b.push().move(0, 0, .04);
    const cx = 0, cy = h * .6; for (let i = 0; i < gl.length - 1; i++) { const lo = .55 + .45 * R(); b.tri([cx, cy, 0], [...gl[i + 1], 0], [...gl[i], 0], [1.15, lo, lo]); }
    b.tri([cx, cy, 0], [...gl[0], 0], [...gl[gl.length - 1], 0], [1.15, .7, .7]); b.pop();
    b.emit(0, 1); col(IRON);
    if (mull) { b.push().move(0, 0, .07).box(w * .07, h + w * .8, .14).pop(); for (let q = 1; q < Math.floor(h / (w * .62)); q++) b.push().move(0, q * w * .62, .07).box(w, w * .05, .1).pop(); }
    b.emit(0, 0); b.pop();
  };
  // crocketed spire
  const spire = (x, y, z, r, h, n = 8, detail = 5) => {
    b.push().move(x, y, z); col(ROOF); b.cyl(r, 0.02, h, n, false, Math.PI / n);
    col(TRIM); for (let i = 0; i < n; i++) { const a = Math.PI / n + i / n * Math.PI * 2; for (let q = 0; q < detail; q++) { const t = (q + .4) / detail, rr = r * (1 - t) + .05, s = .2 + r * .075 * (1 - t); b.push().move(Math.sin(a) * rr, h * t, Math.cos(a) * rr).rotY(a).rotX(.7).cyl(s * .45, 0, s * 2.1, 4, false).pop(); } }
    b.push().move(0, h - .3, 0); col(IRON); b.box(.12, r * .8 + .8, .12); b.push().move(0, r * .5 + .3, 0).box(r * .45 + .3, .12, .12).pop(); b.pop();
    b.pop();
  };
  const pinnacle = (x, y, z, w, h) => { b.push().move(x, y, z); col(STONE); b.box(w, h * .42, w); b.push().move(0, h * .42, 0); col(TRIM); b.box(w * 1.25, w * .22, w * 1.25); b.pop(); b.pop(); spire(x, y + h * .42 + w * .22, z, w * .62, h * .58, 4, 3); };
  const cornice = (x, y, z, w, d, h = .5) => { col(TRIM); b.push().move(x, y, z).box(w, h, d).pop(); b.push().move(x, y - h * .8, z).box(w * .985, h * .8, d * .96).pop(); };

  // ----- west front, centre bay -----
  b.push().move(0, Y0, FACADE_Z);
  const W = 21, zF = 0;
  col(STONE);
  // wall with the round opening for the rose: built from pieces around it
  const ry = ROSE_Y - Y0, rr = ROSE_R + 2.2, wallTop = 34.5, low = 9.9;
  const ring = circlePts(rr, 40, 0, ry), sq = ring.map(([x, y]) => { const dx = x, dy = y - ry, m = Math.max(Math.abs(dx) / (W / 2), Math.abs(dy) / (dy > 0 ? wallTop - ry : ry - low)); return [dx / m, ry + dy / m]; });
  b.band(ring, sq, zF, 2.4, true);
  for (const s of [-1, 1]) b.push().move(s * (W / 2 - (W - 11) / 4), 0, -1.2).box((W - 11) / 2, low, 2.4).pop();
  // gable
  b.extrude([[-W / 2, wallTop], [W / 2, wallTop], [W / 2 - 2, wallTop + 1.4], [0, wallTop + 15.5], [-W / 2 + 2, wallTop + 1.4]], 2.2);
  // gable coping with crockets
  for (const s of [-1, 1]) for (let i = 0; i <= 11; i++) { const t = i / 11; col(TRIM); b.push().move(s * (W / 2 - 1.6) * (1 - t), wallTop + 1.2 + 14.6 * t, .2).rotZ(s * -.35).cyl(.42, .08, 1.5, 4, false).pop(); }
  pinnacle(0, wallTop + 15.2, 0, 1.1, 6.5);
  // rose frame: nested stone rings + deep reveal
  for (let i = 0; i < 2; i++) { const r0 = ROSE_R + i * .3, r1 = r0 + .32; if (i % 2) col(STONE); else col(TRIM); b.emit(.05 * (2 - i), .7); b.band(circlePts(r0, 48, 0, ry), circlePts(r1, 48, 0, ry), -.35 + i * .3, .9, true); }
  col([.075, .08, .10]); b.emit(0, .9); b.band(circlePts(ROSE_R + .6, 48, 0, ry), circlePts(ROSE_R + 2.0, 48, 0, ry), .02, .6, true); col(TRIM); b.emit(0, .2); b.band(circlePts(ROSE_R + 1.95, 48, 0, ry), circlePts(ROSE_R + 2.5, 48, 0, ry), .5, 1.2, true);
  b.emit(0, 0);
  // little spheres of stone round the rose
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; col(TRIM); b.push().move(Math.cos(a) * (rr + .85), ry + Math.sin(a) * (rr + .85), .1).cyl(.34, .12, .55, 5).pop(); }
  // gallery of dark saints under the rose
  const gy = 29.55; cornice(0, gy + 4.35, .5, W, 1.7, .55); cornice(0, gy, .3, W, .8, .3);
  for (let i = -5; i <= 5; i++) { const x = i * 1.8;
    b.push().move(x, gy + .45, .35); col(DARK); b.emit(0, .8); b.extrude(archPts(1.35, 2.3, 4, 1), .1); b.emit(0, 0); col(TRIM); b.band(archPts(1.35, 2.3, 4, 1), archPts(1.75, 2.4, 4, 1), .5, .5);
    col([.16, .175, .205]); b.push().move(0, 0, .42).cyl(.42, .26, 1.75, 6).move(0, 1.7, 0).cyl(.3, .16, .3, 6).move(0, .25, 0).cyl(.2, .19, .34, 6).move(0, .3, 0).cyl(.25, .01, .55, 5).pop(); // hooded
    b.pop(); }
  // small oculus in the gable
  { const cy = wallTop + 6.2; col(TRIM); b.band(circlePts(1.5, 24, 0, cy), circlePts(2.1, 24, 0, cy), 1.5, .9, true); b.emit(.8, 1); col(GLASS); for (let i = 0; i < 24; i++) { const p = circlePts(1.52, 24, 0, cy); b.tri([0, cy, 1.18], [...p[i], 1.18], [...p[(i + 1) % 24], 1.18], [1, .6, .6]); } b.emit(0, 0); }
  // portal: nested pointed arches, weathered candy-cane columns
  const doorW = 5.0, doorH = 4.5;
  for (let i = 0; i < 4; i++) { const w = doorW + i * 1.2, h = doorH + i * .1; if (i % 2) col([.17, .19, .23]); else col(TRIM); b.emit(.16 * Math.pow(1 - i / 5, 1.6), .85); b.band(archPts(w, h, 9, .98), archPts(w + 1.22, h + .1, 9, .98), .15 + i * .5, 2.4); }
  b.emit(0, .8);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = s * (doorW / 2 + .46 + i * .66), z = .5 + i * .5, H = doorH + .1;
    b.push().move(x, 0, z); col(TRIM); b.box(.62, .5, .62); b.push().move(0, H - .5, 0).cyl(.2, .4, .55, 8).pop();
    const seg = 26, n = 8, hh = (H - 1) / seg; for (let q = 0; q < seg; q++) for (let j = 0; j < n; j++) { const a = j / n * 6.2832 + q * .24 * s, a2 = (j + 1) / n * 6.2832 + q * .24 * s, d = .24 * s; const red = (j % 4) < 2; if (red) b.color(.30, .022, .02); else b.color(.42, .40, .38);
      const y0 = .5 + q * hh, y1 = y0 + hh, r0 = .21; b.emit(.05 * (1 - i / 4), .9); b.quad([Math.sin(a) * r0, y0, Math.cos(a) * r0], [Math.sin(a2) * r0, y0, Math.cos(a2) * r0], [Math.sin(a2 + d) * r0, y1, Math.cos(a2 + d) * r0], [Math.sin(a + d) * r0, y1, Math.cos(a + d) * r0]); }
    b.pop(); }
  b.emit(0, 0);
  for (const s of [-1, 1]) { pinnacle(s * 6.6, 0, 1.9, 1.25, 12.5); pinnacle(s * 9.7, 0, .9, 1.5, 24); }
  // ----- towers -----
  for (const s of [-1, 1]) {
    const tx = s * 16.2, tw = 10.4, th = s < 0 ? 47 : 43;
    b.push().move(tx, 0, -2.2);
    col(STONE); b.box(tw, 16, tw); b.push().move(0, 16, 0).box(tw * .955, 15.5, tw * .955).pop(); b.push().move(0, 31.5, 0).box(tw * .9, th - 31.5, tw * .9).pop();
    cornice(0, 15.7, 0, tw * 1.05, tw * 1.05, .6); cornice(0, 31.2, 0, tw * 1.01, tw * 1.01, .6); cornice(0, th - .3, 0, tw * .99, tw * .99, .8);
    for (const face of [0, 1, 2, 3]) { b.push().rotY(face * Math.PI / 2);
      const z = tw / 2; if (face !== 2) {
        lancet(-1.7, 3.6, z, 1.5, 7.2, .55 + .4 * R()); lancet(1.7, 3.6, z, 1.5, 7.2, .5 + .45 * R());
        lancet(-1.75, 18.6, z * .955, 1.6, 8.2, .75); lancet(1.75, 18.6, z * .955, 1.6, 8.2, .8);
        // belfry: open, dark, a bell inside
        lancet(-1.55, 33.4, z * .9, 1.9, th - 40.5 + (s < 0 ? 0 : 1.2), .16, false); lancet(1.55, 33.4, z * .9, 1.9, th - 40.5 + (s < 0 ? 0 : 1.2), .16, false); }
      // stepped corner buttresses
      for (const c of [-1, 1]) { b.push().move(c * tw / 2, 0, tw / 2 - .4); col(STONE); b.box(1.7, 13, 2.6, .9, .9); b.push().move(0, 13, -.1); col(TRIM); b.box(1.6, .4, 2.5); b.move(0, .4, 0); col(STONE); b.box(1.35, 12, 1.9, .88, .8); b.move(0, 12, -.05); col(TRIM); b.box(1.3, .35, 1.7); b.move(0, .35, 0); col(STONE); b.box(1.05, 8, 1.25, .9, .8); b.pop(); b.pop(); }
      b.pop(); }
    for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pinnacle(cx * tw * .43, th + .5, cz * tw * .43, 1.35, 9.5);
    // parapet teeth
    for (let i = -3; i <= 3; i++) for (const f of [0, 1, 2, 3]) { b.push().rotY(f * Math.PI / 2).move(i * 1.12, th + .5, tw * .47); col(TRIM); b.box(.55, 1.05, .35, .7); b.pop(); }
    spire(0, th + .5, 0, tw * .43, s < 0 ? 27 : 23, 8, 9);
    // dormers on the spire, faintly lit: somebody is still working up there
    for (const f of [0, 1, 3]) { b.push().rotY(f * Math.PI / 2).move(0, th + 3.2, tw * .355); col(STONE); b.box(1.5, 2.2, 1.2); b.push().move(0, 2.2, 0).cyl(1.15, 0, 1.9, 4, false, Math.PI / 4).pop(); lancet(0, .25, .62, .75, 1.05, .9, false); b.pop(); }
    b.pop();
  }
  // ----- nave behind, roof, flying buttresses, workshop chimneys -----
  const nz = -34; col(STONE); b.push().move(0, 0, nz + 2).box(18, 25, 62).pop(); b.push().move(0, 0, nz + 2).box(32, 13, 60).pop();
  col(ROOF); b.push().move(0, 25, nz + 2); b.extrude([[-9.8, 0], [9.8, 0], [0, 13]], 62); b.pop();
  for (const s of [-1, 1]) { col(ROOF); b.push().move(s * 12.6, 13, nz + 2); b.extrude(s > 0 ? [[-4, 0], [4, 0], [-3.6, 5]] : [[-4, 0], [4, 0], [3.6, 5]], 60); b.pop();
    for (let i = 0; i < 6; i++) { const z = -11 - i * 9.4;
      b.push().rotY(s * Math.PI / 2); b.pop();
      b.push().move(s * 9.05, 14.5, z).rotY(s * Math.PI / 2); lancet(0, 0, .05, 2.1, 5.2, .85); b.pop();
      b.push().move(s * 16.05, 2.6, z).rotY(s * Math.PI / 2); lancet(0, 0, .05, 1.9, 5.2, .8); b.pop();
      const bz = z - 4.7; pinnacle(s * 18.2, 0, bz, 1.7, 23); col(STONE);
      for (let q = 0; q < 7; q++) { const t0 = q / 7, t1 = (q + 1) / 7, X0 = s * (17.6 - 8.6 * t0), X1 = s * (17.6 - 8.6 * t1), y0 = 13 + 8.5 * Math.sin(t0 * 1.35), y1 = 13 + 8.5 * Math.sin(t1 * 1.35), w = .5;
        const A = [X0, y0, bz + w], B1 = [X1, y1, bz + w], C = [X1, y1 + 1.1, bz + w], D = [X0, y0 + 1.1 + .6 * (1 - t0), bz + w], bk = p => [p[0], p[1], bz - w];
        if (s > 0) { b.quad(B1, A, D, C); b.quad(bk(A), bk(B1), bk(C), bk(D)); b.quad(C, D, bk(D), bk(C)); b.quad(A, B1, bk(B1), bk(A)); } else { b.quad(A, B1, C, D); b.quad(bk(B1), bk(A), bk(D), bk(C)); b.quad(D, C, bk(C), bk(D)); b.quad(B1, A, bk(A), bk(B1)); } } } }
  // chimneys of the workshop
  const chim = [[-5.4, -20, 47], [5.8, -27, 52], [-6.2, -42, 44], [6.4, -50, 49]];
  for (const [x, z, h] of chim) { b.push().move(x, 22, z); b.color(.17, .13, .13); b.box(2.3, h - 22, 2.3, .82); b.push().move(0, h - 22, 0); col(TRIM); b.box(2.6, .7, 2.6); b.push().move(0, .7, 0); b.emit(.9, 1); b.color(1, .32, .08); b.box(1.3, .1, 1.3); b.emit(0, 0); b.pop(); b.pop(); b.pop(); }
  b.pop();

  // ----- steps from the lake up to the terrace -----
  { const n = 14, z0 = -23.4, z1 = -31.4; for (let i = 0; i < n; i++) { const t = i / n, y = TERRACE_H * (i + 1) / n; col([.24, .265, .31]); b.push().move(0, y - .42, lerpN(z0, z1, (i + .5) / n)); b.box(16.4 - i * .12, .42, (z0 - z1) / n + .12); b.pop(); }
    for (const s of [-1, 1]) { col(STONE); b.push().move(s * 8.9, -.4, (z0 + z1) / 2 - .2).box(1.7, TERRACE_H + 1.0, 9.0).pop(); col(TRIM); b.push().move(s * 8.9, TERRACE_H + .6, (z0 + z1) / 2 - .2).box(2.0, .28, 9.3).pop();
      for (const z of [z0 + .2, z1 - .4]) { b.push().move(s * 8.9, -.4, z); col(STONE); b.box(2.5, TERRACE_H + 1.9, 2.5, .94); b.push().move(0, TERRACE_H + 1.9, 0); col(TRIM); b.box(2.8, .32, 2.8); b.pop(); b.pop(); } } }

  const geo = b.geometry();
  const mesh = new THREE.Mesh(geo, mats.stone); mesh.name = 'cathedral-stone'; mesh.matrixAutoUpdate = false; mesh.receiveShadow = false; group.add(mesh);

  // rose window glass
  const roseMat = new THREE.ShaderMaterial({ uniforms: Object.assign({ uMap: { value: roseTex } }, U), side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vWp; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vWp; uniform sampler2D uMap; uniform float uWinI, uFlick1, uTime, uFlare; uniform vec3 uWinCol;
      void main(){ vec3 c = texture2D(uMap, vUv).rgb; float r = length(vUv - .5) * 2.; float br = 1. + .10 * sin(uTime * .9 + r * 3.) + .06 * (uFlick1 - 1.);
        vec3 col = c * c * uWinCol * uWinI * (1.5 - .55 * r) * br * (1. + uFlare * 2.5) ; gl_FragColor = vec4(col * step(r, 1.) + vec3(.004), 1.); }` });
  const rose = new THREE.Mesh(new THREE.CircleGeometry(ROSE_R + .05, 48), roseMat); rose.position.set(0, ROSE_Y, FACADE_Z - .75); group.add(rose);

  // the window is the clock: iron hands over the glass, gilded numerals in the stone
  const nums = new THREE.Mesh(new THREE.RingGeometry(ROSE_R + .55, ROSE_R + 2.05, 64, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign({ uMap: { value: makeNumeralTexture() } }, U), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform sampler2D uMap; uniform vec3 uWinCol; uniform float uWinI, uFlare; void main(){ vec4 t = texture2D(uMap, vP / ${((ROSE_R + 2.05) * 2).toFixed(2)} + .5); gl_FragColor = vec4(t.rgb * (uWinCol * .5 + .25) * (.5 + uWinI * .34) * (1. + uFlare * 2.), t.a); }` }));
  nums.position.set(0, ROSE_Y, FACADE_Z + .06); group.add(nums);
  const clock = new THREE.Group(); clock.position.set(0, ROSE_Y, FACADE_Z + .3);
  const handMat = new THREE.MeshBasicMaterial({ color: 0x050404, fog: false });
  const hand = (w, l) => { const s = new THREE.Shape(); s.moveTo(-w * .8, -l * .2); s.lineTo(w * .8, -l * .2); s.lineTo(w * .55, l * .1); s.lineTo(w * .6, l * .52); s.lineTo(w * 1.9, l * .66); s.lineTo(0, l); s.lineTo(-w * 1.9, l * .66); s.lineTo(-w * .6, l * .52); s.lineTo(-w * .55, l * .1); s.closePath(); return new THREE.Mesh(new THREE.ShapeGeometry(s), handMat); };
  const gilt = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, .86, .30), fog: false });
  const pair = (w, l, z) => { const o = new THREE.Group(), a = hand(w, l), e = hand(w + .17, l + .45); e.material = gilt; e.position.set(0, -.08, -.03); o.add(e, a); o.position.z = z; return o; };
  const hh = pair(.52, 4.7, .05), mh = pair(.40, 7.1, .14); clock.add(hh, mh); { const hub = new THREE.Mesh(new THREE.CircleGeometry(.95, 20), handMat); hub.position.z = .2; clock.add(hub); } group.add(clock);

  // doors + the light behind them
  const doorGlow = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(archPts(doorW + .2, doorH, 9, .98))), new THREE.ShaderMaterial({ uniforms: Object.assign({ uOpen: { value: 0 } }, U),
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec2 vP; uniform float uOpen, uTime, uFlick1, uDawn; uniform vec3 uWinCol; void main(){ float c = exp(-vP.y*.16); float crack = exp(-abs(vP.x) * 9.); vec3 col = mix(uWinCol * vec3(1.,.72,.42) * 5.5, vec3(3.1, 1.95, 1.15), uDawn); gl_FragColor = vec4(col * (crack * .16 + uOpen * c * (.75 + .5 * exp(-abs(vP.x) * .6))) * (.9 + .1 * uFlick1), 1.); }' }));
  doorGlow.position.set(0, Y0, FACADE_Z - .94); group.add(doorGlow);
  const doors = [];
  for (const s of [-1, 1]) {
    const d = new Builder(), pts = archPts(doorW + .1, doorH, 9, .98).filter(p => s < 0 ? p[0] <= .001 : p[0] >= -.001); if (s < 0) pts.push([-.04, 0]); else pts.unshift([.04, 0]);
    const outline = (s < 0 ? pts : pts).map(p => [p[0] - s * doorW / 2, p[1]]);
    d.color(.115, .052, .032).emit(0, .9); const ccw = THREE.ShapeUtils.area(outline.map(p => new THREE.Vector2(p[0], p[1]))) > 0; d.extrude(ccw ? outline : outline.slice().reverse(), .3);
    for (let q = 0; q < 5; q++) { d.color(.07, .072, .08); d.push().move(-s * doorW * .235, .7 + q * 1.5, .16).box(doorW * .44, .2, .1).pop(); for (let k = 0; k < 4; k++) d.push().move(-s * (doorW * .06 + k * doorW * .115), .74 + q * 1.5, .22).rotX(1.57).cyl(.075, .02, .1, 5).pop(); }
    d.color(.32, .20, .07); d.push().move(-s * doorW * .42, 3.1, .22).rotX(1.57).cyl(.26, .2, .1, 10).pop();
    const m = new THREE.Mesh(d.geometry(), mats.stone); m.position.set(s * doorW / 2, Y0, FACADE_Z - .72); group.add(m); doors.push([m, s]);
  }
  return {
    group, rose,
    setClock(k) { // 0 = twenty to twelve, 1 = midnight
      const min = -20 + 20 * k; mh.rotation.z = -min / 60 * Math.PI * 2; hh.rotation.z = -min / 720 * Math.PI * 2; U.uHands.value.set(mh.rotation.z, hh.rotation.z);
    },
    setDoors(k) { for (const [m, s] of doors) m.rotation.y = s * k * -1.45 * -1 * (s < 0 ? 1 : 1) * 1; doorGlow.material.uniforms.uOpen.value = k; },
  };
}
function lerpN(a, b, t) { return a + (b - a) * t; }
function shapeOf(p) { const s = new THREE.Shape(); p.forEach((q, i) => i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])); s.closePath(); return s; }
