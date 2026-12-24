// The churchyard: firs, headstones, crook-lanterns, iron fence, gifts nobody was good enough for.
// Everything near the fight can be smashed; pieces are simulated, kicked around and slowly snowed under.
import * as THREE from 'three';
import { Builder, archPts, circlePts, rng, clamp, lerp, smoothNormals, vnoise } from './util.js';
import { terrain } from './ground.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const mtx = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, sy, s));

// add any three geometry to a Builder with the current matrix/colour
Builder.prototype.add = function (geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(this.m), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(this.m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(...this.col); this.x.push(...this.aux); }
  return this;
};
const shapeOf = p => { const s = new THREE.Shape(); p.forEach((q, i) => i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])); return s; };
const slab = (pts, d, bev = .035) => { const g = new THREE.ExtrudeGeometry(shapeOf(pts), { depth: d - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, steps: 1 }); g.translate(0, 0, -d / 2 + bev); return g; };

// ---------------------------------------------------------------------------
function branchTexture() { // one fir bough seen from above: dense dark needles, snow lying in clumps along the twigs
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), r = rng(5); g.lineCap = 'round';
  const tw = [];
  const twig = (x, y, a, len, lvl) => {
    const n = Math.max(3, Math.floor(len / 5)); let px = x, py = y, an = a;
    for (let i = 0; i < n; i++) { an += (r() - .5) * .16; const nx = px + Math.cos(an) * 5, ny = py + Math.sin(an) * 5, t = i / n; tw.push([px, py, an, t, lvl]);
      if (lvl < 2 && i > 0 && r() < (lvl ? .42 : .86)) { const s = i % 2 ? 1 : -1; twig(nx, ny, an + s * (.62 + r() * .5), (lvl ? len * .34 : H * .47 * Math.pow(1 - t, .8) + 9) * (.65 + r() * .5), lvl + 1); }
      px = nx; py = ny; } };
  twig(3, H / 2, 0, W - 46, 0);
  for (const [x, y, a, t, l] of tw) for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { const an = a + s * (.45 + r() * .75), L = (l ? 9 : 12) * (.7 + r() * .6), v = 12 + r() * 26; g.strokeStyle = `rgb(${v * .38 | 0},${v * .95 | 0},${v * .78 | 0})`; g.lineWidth = 1.5 + r(); g.beginPath(); g.moveTo(x + r() * 5, y); g.lineTo(x + Math.cos(an) * L, y + Math.sin(an) * L); g.stroke(); }
  for (const [x, y, a, t, l] of tw) { const cl = vnoise(x * .034 + 3, y * .034 + 9); if (cl < .47 && r() < .8) continue; for (let k = 0; k < 2; k++) { const v = 190 + r() * 60; g.fillStyle = `rgba(${v * .88 | 0},${v * .95 | 0},${v | 0},${.55 + r() * .4})`; g.beginPath(); g.ellipse(x + (r() - .5) * 8, y + (r() - .5) * 8, 2.5 + r() * 6.5, 1.8 + r() * 3.6, a, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function treeSprite() {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), r = rng(11);
  g.fillStyle = '#0a0c0d'; g.fillRect(W / 2 - 5, H * .82, 10, H * .18);
  for (let y = 12; y < H * .93; y += 5) { const t = y / (H * .93), w = Math.pow(t, .82) * W * .45 * (.68 + .32 * Math.abs(Math.sin(y * .11 + 1))) ;
    for (let i = 0; i < 24; i++) { const s = r() * 2 - 1, x = W / 2 + s * w, l = 14 + r() * 22, dark = r(); g.strokeStyle = dark < .62 ? `rgb(${l * .35 | 0},${l * .8 | 0},${l * .72 | 0})` : `rgba(${168 + r() * 60 | 0},${190 + r() * 50 | 0},${215 + r() * 40 | 0},.9)`; g.lineWidth = 2 + r() * 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 11 * t + 1, y + 5 + r() * 9 * t); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function firGeometry(seed) {
  const r = rng(seed), p = [], n = [], uv = [], c = [];
  const card = (y, yaw, len, wid, droop, roll) => {
    const ca = Math.sin(yaw), sa = Math.cos(yaw), segs = 3; let prev = null;
    for (let i = 0; i <= segs; i++) { const t = i / segs, d = t * len, yy = y - droop * d * (.55 + .75 * t) + Math.sin(t * 2.6) * .18 * len * .3, w = wid * .5;
      const cx = ca * d, cz = sa * d, ox = sa * Math.cos(roll) * w, oz = -ca * Math.cos(roll) * w, oy = Math.sin(roll) * w; const A = [cx + ox, yy + oy, cz + oz, t, 1], B = [cx - ox, yy - oy, cz - oz, t, 0];
      if (prev) { for (const v of [prev[0], prev[1], B, prev[0], B, A]) { p.push(v[0], v[1], v[2]); uv.push(v[3], v[4]); const rr = Math.hypot(v[0], v[2]) + .001, k = .75; const nx = v[0] / rr * k, nz = v[2] / rr * k, l = Math.hypot(nx, .72, nz); n.push(nx / l, .72 / l, nz / l); const sh = .16 + .84 * Math.pow(Math.min(1, rr / (len * .95)), 1.3); c.push(sh, sh, sh); } }
      prev = [A, B]; }
  };
  const tiers = 17;
  for (let i = 0; i < tiers; i++) { const t = i / (tiers - 1), y = .09 + Math.pow(t, .9) * .87, len = .33 * Math.pow(1 - t, .78) + .03, m = i > tiers - 4 ? 4 : i > 9 ? 6 : 8, o = r() * 6.28;
    for (let k = 0; k < m; k++) { const a = o + k / m * 6.283 + (r() - .5) * .7, L = len * (.62 + r() * .62); card(y + (r() - .5) * .045, a, L, L * .62 + .02, .42 + .5 * (1 - t) + (r() - .5) * .3, (r() - .5) * 1.5); } }
  for (let k = 0; k < 3; k++) card(.93, k * 2.1, .035, .035, -1.2, (k - 1) * .8);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeBoundingSphere(); return g;
}

// ---------------------------------------------------------------------------
const GRAVE = [.27, .29, .33];
function graveGeos() {
  const out = [], C = (b, k = 1) => b.color(GRAVE[0] * k, GRAVE[1] * k, GRAVE[2] * k);
  const plinth = (b, w, d) => { C(b, .85); b.push().move(0, -.3, 0).add(new THREE.BoxGeometry(w, .62, d).translate(0, .31, 0)).pop(); };
  const relief = (b, w, y, z) => { C(b, .62); b.push().move(0, y, z); b.box(w * .09, .52, .035); b.push().move(0, .32, 0).box(w * .36, .07, .035).pop(); for (let i = 0; i < 4; i++) b.push().move(0, -.18 - i * .1, 0).box(w * (.62 - (i % 2) * .16), .028, .02).pop(); b.pop(); };
  { const b = new Builder(); plinth(b, 1.05, .5); C(b); const pts = [[-.42, 0], [.42, 0], [.42, .95]]; for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; pts.push([.42 * Math.cos(a), .95 + .36 * Math.sin(a)]); } pts.push([-.42, .95]); b.push().move(0, .3, 0).add(slab(pts, .2)).pop(); relief(b, .84, .95, .1); out.push(b.geometry()); }
  { const b = new Builder(); plinth(b, 1.0, .52); C(b, .92); b.push().move(0, .3, 0).add(slab(archPts(.86, .85, 6, 1).slice().reverse(), .22)).pop(); C(b, 1.1); b.band(archPts(.62, .85, 6, 1).map(p => [p[0], p[1] + .38]), archPts(.72, .87, 6, 1).map(p => [p[0], p[1] + .38]), .135, .05); relief(b, .7, .92, .11); out.push(b.geometry()); }
  { const b = new Builder(); plinth(b, .9, .6); C(b, .95); b.push().move(0, .3, 0).box(.62, .3, .42, .8).pop(); const a = .13; b.push().move(0, .58, 0).add(slab([[-a, 0], [a, 0], [a * .85, .72], [.42, .70], [.42, .98], [a * .85, .96], [a, 1.36], [-a, 1.36], [-a * .85, .96], [-.42, .98], [-.42, .70], [-a * .85, .72]], .17, .03)).pop(); C(b, 1.08); b.push().move(0, 1.42, 0).add(new THREE.TorusGeometry(.29, .05, 6, 20)).pop(); out.push(b.geometry()); }
  { const b = new Builder(); plinth(b, .85, .85); C(b, .9); b.push().move(0, .3, 0).box(.62, .34, .62, .9).pop(); b.push().move(0, .64, 0).box(.42, 1.35, .42, .72).pop(); C(b, 1.05); b.push().move(0, 1.99, 0).cyl(.215, 0, .3, 4, false, Math.PI / 4).pop(); b.push().move(0, 1.0, .19).box(.2, .28, .03).pop(); out.push(b.geometry()); }
  return out;
}
function stumpGeo() { const b = new Builder(), r = rng(3); b.color(.25, .27, .31); b.push().move(0, -.3, 0).add(new THREE.BoxGeometry(1, .6, .5).translate(0, .3, 0)).pop(); let px = -.42, py = .5; for (let i = 0; i < 6; i++) { const x = -.42 + (i + 1) * .14, y = .38 + r() * .34; b.color(.36, .38, .42); b.quad([px, .3, .1], [x, .3, .1], [x, y, .1], [px, py, .1]); b.quad([x, .3, -.1], [px, .3, -.1], [px, py, -.1], [x, y, -.1]); b.color(.44, .46, .5); b.quad([px, py, .1], [x, y, .1], [x, y, -.1], [px, py, -.1]); px = x; py = y; } return b.geometry(); }
function crookGeo() { // iron post with a shepherd's crook on top
  const b = new Builder(); b.color(.045, .05, .06); b.push().move(0, -.4, 0).cyl(.17, .13, .9, 8).pop(); b.push().move(0, .5, 0).cyl(.09, .055, 2.5, 8).pop(); for (const y of [.55, 1.6, 2.7]) b.push().move(0, y, 0).cyl(.12, .12, .07, 8).pop();
  class Arc extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = Math.PI - t * Math.PI * 1.55, R = .46 - t * .14; return o.set(.46 + Math.cos(a) * R, 3.0 + Math.sin(a) * R * 1.15, 0); } }
  b.add(new THREE.TubeGeometry(new Arc(), 22, .045, 6)); b.color(.07, .075, .09); for (let i = 0; i < 5; i++) { const a = Math.PI - i * .5; b.push().move(.46 + Math.cos(a) * .46, 3 + Math.sin(a) * .53, 0).rotZ(a - 1.57).cyl(.028, 0, .2, 4).pop(); } return b.geometry(); }
function lanternGeo() { // hangs from y = 0 downwards
  const b = new Builder(), I = [.05, .052, .06]; b.color(...I); b.push().move(0, -.26, 0).box(.018, .27, .018).pop(); b.push().move(0, -.42, 0).cyl(.2, .03, .17, 6).pop(); b.push().move(0, -.84, 0).cyl(.17, .17, .035, 6).pop();
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.push().move(Math.sin(a) * .165, -.82, Math.cos(a) * .165).box(.022, .42, .022).pop(); }
  b.emit(2.6, 1); b.color(1, .66, .3); b.push().move(0, -.8, 0).cyl(.135, .135, .37, 6).pop(); b.emit(7, 1); b.color(1, .8, .5); b.push().move(0, -.74, 0).cyl(.032, .004, .2, 5).pop(); return b.geometry(); }
function fenceGeo() { const b = new Builder(); b.color(.04, .045, .055); const L = 3.05; for (const y of [.42, 1.62]) b.push().move(0, y, 0).box(L, .06, .045).pop(); for (let i = 0; i < 11; i++) { const x = -L / 2 + (i + .5) * L / 11, h = i % 2 ? 1.85 : 2.08; b.push().move(x, -.2, 0).box(.036, h + .2, .036).pop(); b.push().move(x, h, 0).cyl(.055, 0, .22, 4, false, Math.PI / 4).pop(); } return b.geometry(); }
function pillarGeo() { const b = new Builder(); b.color(.22, .24, .285); b.push().move(0, -.6, 0).box(1.05, 1.3, 1.05, .93).pop(); b.push().move(0, .7, 0).box(.82, 1.75, .82).pop(); b.color(.3, .32, .37); b.push().move(0, 2.45, 0).box(1.12, .2, 1.12).pop(); b.push().move(0, 2.65, 0).box(.9, .16, .9).pop(); b.push().move(0, 2.81, 0).add(new THREE.IcosahedronGeometry(.36, 1).translate(0, .28, 0)).pop(); return b.geometry(); }
function giftGeo() { const b = new Builder(); b.color(1, 1, 1).emit(0, .25); b.add(new THREE.BoxGeometry(1, .78, 1).translate(0, .39, 0)); b.push().move(0, .74, 0).add(new THREE.BoxGeometry(1.07, .2, 1.07).translate(0, .1, 0)).pop(); return b.geometry(); }
function ribbonGeo() { const b = new Builder(); b.color(1, 1, 1).emit(0, .5); b.add(new THREE.BoxGeometry(1.085, .96, .17).translate(0, .475, 0)); b.add(new THREE.BoxGeometry(.17, .962, 1.085).translate(0, .476, 0)); for (const s of [-1, 1]) { b.push().move(s * .17, 1.05, 0).rotZ(s * -.5).scale(1, .62, .55).add(new THREE.TorusGeometry(.17, .055, 4, 9)).pop(); } b.push().move(0, .95, 0).add(new THREE.SphereGeometry(.09, 6, 4)).pop(); return b.geometry(); }
function hoodedGeo() { // frozen challenger, kneeling over his sword
  const b = new Builder(); b.color(.32, .37, .43); const prof = [[.62, 0], [.60, .12], [.5, .4], [.44, .7], [.38, .95], [.33, 1.1], [.18, 1.22]].map(p => new THREE.Vector2(p[0], p[1])); b.push().scale(1, 1, 1.15).add(new THREE.LatheGeometry(prof, 12)).pop();
  b.push().move(0, 1.22, .13).rotX(.35).scale(.2, .25, .24).add(new THREE.IcosahedronGeometry(1, 1)).pop(); b.push().move(0, 1.36, .02).rotX(-.3).cyl(.23, .02, .34, 7).pop();
  for (const s of [-1, 1]) { b.push().move(s * .36, 1.02, .06).rotX(1.0).rotZ(s * .28).cyl(.12, .08, .62, 6).pop(); } b.color(.2, .24, .29); b.push().move(0, 0, .56).box(.09, 1.02, .03).pop(); b.push().move(0, .88, .56).box(.42, .06, .06).pop(); b.push().move(0, .94, .56).box(.05, .24, .05).pop(); return b.geometry(); }

function watcherGeo() { // one of the List's little clerks: a hood, a lantern-ember stare, nothing else
  const b = new Builder(); b.color(.012, .013, .018).emit(0, .82); const prof = [[.44, 0], [.40, .2], [.31, .55], [.22, .80], [.13, .92]].map(p => new THREE.Vector2(p[0], p[1])); b.add(new THREE.LatheGeometry(prof, 7)); b.push().move(0, 1.0, .02).scale(.22, .24, .25).add(new THREE.SphereGeometry(1, 7, 5)).pop(); b.push().move(0, 1.08, -.07).rotX(-.55).cyl(.2, .01, .62, 6, false).pop();
  b.emit(5, 1); b.color(1, .5, .16); for (const s of [-1, 1]) b.push().move(s * .085, 1.0, .225).add(new THREE.OctahedronGeometry(.036, 0)).pop(); return b.geometry(); }

// the lettering waits for the game's own typeface; until then (or without it) Georgia stands in
const whenFont = fn => { if (document.fonts && document.fonts.load) document.fonts.load('64px FellSC').then(f => { if (f && f.length) fn(); }).catch(() => {}); };
export function createProps({ mats, U, lightBake, quality }) {
  const group = new THREE.Group(); group.name = 'props';
  const R = rng(1234), breakables = [], circles = [], lamps = [];
  const add = (geo, mat, matrices, shadow = true, name = '') => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, matrices.length)); matrices.forEach((q, i) => m.setMatrixAt(i, q)); m.count = matrices.length; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.name = name; group.add(m); return m; };

  // --- firs ---------------------------------------------------------------
  const spots = [];
  const okTree = (x, z) => { const r = Math.hypot(x, z); if (r < 28.5) return false; if (z < -24 && Math.abs(x) < 33) return false; if (z > 0 && Math.abs(x - 0.8 * Math.sin(z * .11)) < 6.5) return false; return true; };
  for (let i = 0; i < 900 && spots.length < 66; i++) { const a = R() * 6.283, r = 28.5 + Math.pow(R(), 1.5) * 42, x = Math.sin(a) * r, z = Math.cos(a) * r; if (!okTree(x, z) || spots.some(s => Math.hypot(s[0] - x, s[1] - z) < 3.4)) continue; spots.push([x, z, 8 + R() * 8.5]); }
  const bt = branchTexture();
  const firMat = new THREE.MeshLambertMaterial({ map: bt, vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, alphaToCoverage: true }); mats.patchFoliage(firMat);
  for (let v = 0; v < 2; v++) { const s = spots.filter((_, i) => i % 2 === v); const near = s.filter(q => Math.hypot(q[0], q[1]) < 36), far = s.filter(q => Math.hypot(q[0], q[1]) >= 36); const mk = q => mtx(q[0], terrain(q[0], q[1]) - .3, q[1], R() * 6.28, (R() - .5) * .07, (R() - .5) * .07, q[2]); const g = firGeometry(v * 7 + 3); add(g, firMat, near.map(mk), true, 'fir'); add(g, firMat, far.map(mk), false, 'fir-far'); }
  { const t = new THREE.MeshLambertMaterial({ map: treeSprite(), alphaTest: .4, side: THREE.DoubleSide, alphaToCoverage: true }); mats.patchFoliage(t);
    const g = new THREE.BufferGeometry(); const p = [], u = [], n = []; for (let k = 0; k < 2; k++) { const c = Math.cos(k * 1.57), s = Math.sin(k * 1.57); for (const [x, y] of [[-.25, 0], [.25, 0], [.25, 1], [-.25, 0], [.25, 1], [-.25, 1]]) { p.push(x * c, y, x * s); u.push(x * 2 + .5, y); n.push(0, 1, 0); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    const ms = []; for (let i = 0; i < 1500 && ms.length < 760; i++) { const a = R() * 6.283, r = 70 + Math.pow(R(), .8) * 210, x = Math.sin(a) * r, z = Math.cos(a) * r; if (z < -60 && Math.abs(x) < 45 && z > -120) continue; if (vnoise(x * .02 + 5, z * .02) < .4) continue; const s = 11 + R() * 11; ms.push(mtx(x, terrain(x, z) - .6, z, R() * 3, 0, 0, s)); } add(g, t, ms, false, 'forest'); }

  // --- fence, pillars, statues ---------------------------------------------
  { const f = [], p = [], FR = 25.4, n = 50; for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.2832, x = Math.sin(a) * FR, z = Math.cos(a) * FR; if (z < 0 && Math.abs(x) < 10.6) continue; if (z > 0 && Math.abs(x) < 3.4) continue; f.push(mtx(x, terrain(x, z) - .15, z, a, (R() - .5) * .06, (R() - .5) * .07)); if (i % 5 === 2) { const a2 = a + Math.PI / n, X = Math.sin(a2) * FR, Z = Math.cos(a2) * FR; if (!(Z < 0 && Math.abs(X) < 11)) p.push(mtx(X, terrain(X, Z) - .3, Z, a2)); } }
    for (const s of [-1, 1]) p.push(mtx(s * 3.4, terrain(s * 3.4, 25.2), 25.2, 0, 0, 0, 1.35)); add(fenceGeo(), mats.prop, f, true, 'fence'); add(pillarGeo(), mats.prop, p, true, 'pillars'); }
  { const h = [[-19.2, 14.8], [20.6, 11.2], [-22.8, 4.2], [22.9, -4.4], [-21.4, -9.6], [18.4, -15.6], [-14.2, 20.2], [12.6, 21.4]]; add(hoodedGeo(), mats.ice, h.map(([x, z], i) => { const k = 23.4 / Math.hypot(x, z); x *= k; z *= k; return mtx(x, terrain(x, z) - .12, z, Math.atan2(-x, -z) + (R() - .5) * .5, .04, (R() - .5) * .1, 1 + R() * .12); }), true, 'frozen'); }

  // --- breakables ------------------------------------------------------------
  const reg = (type, mesh, i, x, z, r, h, power, tint, extra) => { const y = terrain(x, z), m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); const o = Object.assign({ type, mesh, i, x, y, z, r, h, power, tint, alive: true, m, solid: true }, extra); breakables.push(o); return o; };
  const gGeos = graveGeos(), placed = [];
  const gSpots = [];
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let k = 0; k < 4; k++) { const x = s * (12.3 + row * 3.1 + (R() - .5) * 1.0), z = -9.4 + k * 5.2 + (R() - .5) * 1.7 + row * .8; const r = Math.hypot(x, z); if (r > 20.4 || r < 12 || R() < .12) continue; gSpots.push([x, z]); }
  const outer = []; for (let i = 0; i < 400 && outer.length < 46; i++) { const a = R() * 6.283, r = 27.5 + R() * 13, x = Math.sin(a) * r, z = Math.cos(a) * r; if (z < -6 && Math.hypot(x, z) < 27.6) continue; if (z < -20 && Math.abs(x) < 20) continue; if (z > 0 && Math.abs(x) < 5) continue; if (outer.some(q => Math.hypot(q[0] - x, q[1] - z) < 2)) continue; outer.push([x, z]); }
  gGeos.forEach((g, v) => { const inn = gSpots.filter((_, i) => i % 4 === v), out = outer.filter((_, i) => i % 4 === v); const ms = [...inn, ...out].map(([x, z]) => mtx(x, terrain(x, z) - .04, z, (R() - .5) * .5, (R() - .5) * .16, (R() - .5) * .16, 1.02 + R() * .28)); const mesh = add(g, mats.prop, ms, true, 'graves' + v); inn.forEach(([x, z], i) => { reg('stone', mesh, i, x, z, .55, 1.5, .45, [.27, .29, .33]); placed.push([x, z]); }); });
  const stumps = add(stumpGeo(), mats.prop, new Array(40).fill(ZERO), true, 'stumps'); let stumpN = 0;

  // gifts
  { const cols = [[.23, .012, .016], [.018, .10, .045], [.33, .20, .06], [.045, .055, .09], [.22, .20, .19]], rib = [[.62, .43, .13], [.42, .02, .02], [.12, .01, .012], [.5, .5, .48], [.05, .16, .07]]; const spot = []; const piles = [[-15.6, 12.2], [16.4, 10.0], [-9.4, 18.2], [10.8, 17.4], [18.6, -7.4], [-18.8, -5.2], [11.6, -17.2], [-12.4, -16.4]];
    for (const [px, pz] of piles) { const n = 2 + Math.floor(R() * 2); for (let k = 0; k < n; k++) { const a = R() * 6.28, d = k ? .95 : 0; spot.push([px + Math.sin(a) * d, pz + Math.cos(a) * d, .62 + R() * .42]); } }
    const ms = spot.map(([x, z, s]) => mtx(x, terrain(x, z) - .03, z, R() * 6.28, (R() - .5) * .12, (R() - .5) * .12, s)); const a = add(giftGeo(), mats.cloth, ms, true, 'gifts'), b = add(ribbonGeo(), mats.cloth, ms, true, 'ribbons');
    spot.forEach(([x, z, s], i) => { const c = cols[i % 5]; a.setColorAt(i, new THREE.Color(...c)); b.setColorAt(i, new THREE.Color(...rib[(i * 3) % 5])); reg('gift', a, i, x, z, s * .62, s, .12, c, { twin: b }); }); a.instanceColor.needsUpdate = b.instanceColor.needsUpdate = true; }

  // crook lanterns
  { const n = 13, posts = []; for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.2832 + .02, r = 22.9, x = Math.sin(a) * r, z = Math.cos(a) * r; if (z < 0 && Math.abs(x) < 9.5) continue; if (z > 0 && Math.abs(x) < 1.5) continue; const ry = Math.atan2(-x, -z) - Math.PI / 2; posts.push([x, z, ry]); }
    for (const s of [-1, 1]) { posts.push([s * 3.9, 23.6, s > 0 ? Math.PI : 0]); posts.push([s * 7.4, -33.4, s > 0 ? Math.PI : 0]); posts.push([s * 7.4, -42.5, s > 0 ? Math.PI : 0]); posts.push([s * 7.4, -51.0, s > 0 ? Math.PI : 0]); }
    const pm = add(crookGeo(), mats.prop, posts.map(([x, z, ry]) => mtx(x, terrain(x, z), z, ry, (R() - .5) * .05, (R() - .5) * .05)), true, 'posts'); const lm = add(lanternGeo(), mats.prop, posts.map(() => ZERO), false, 'lanterns'); lm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    posts.forEach(([x, z, ry], i) => { const hx = x + Math.cos(ry) * .62, hz = z - Math.sin(ry) * .62, y = terrain(x, z) + 2.86; const o = Math.hypot(x, z) < 24.5 ? reg('lantern', pm, i, x, z, .3, 3.2, .3, [.06, .06, .07]) : null; lamps.push({ i, x: hx, y, z: hz, ry, on: true, ax: 0, az: 0, vx: 0, vz: 0, b: o, mesh: lm, ph: R() * 6 }); if (o) o.lamp = lamps[lamps.length - 1]; }); }
  // braziers flanking the stairs: fire bowls (the flame is a small shader)
  const fires = [[-8.9, 4.75, -23.2], [8.9, 4.75, -23.2]];
  { const b = new Builder(); b.color(.06, .06, .07); const prof = [[.12, 0], [.2, .1], [.62, .42], [.74, .62], [.68, .62], [.5, .42], [0, .32]].map(p => new THREE.Vector2(p[0], p[1])); b.emit(0, 1).add(new THREE.LatheGeometry(prof, 14)); b.emit(3.2, 1); b.color(1, .3, .06); b.push().move(0, .5, 0).cyl(.56, .5, .05, 10).pop(); add(b.geometry(), mats.prop, fires.map(f => mtx(f[0], f[1] - .4, f[2], 0, 0, 0, 1.25)), true, 'braziers');
    const fg = new THREE.PlaneGeometry(2.6, 3.4); fg.translate(0, 1.55, 0); const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: Object.assign({ uNoise: { value: mats.noise } }, U),
      vertexShader: 'varying vec2 vUv; varying float vS; void main(){ vUv = uv; vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vS = c.x; vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); vec3 p = c.xyz + r * position.x + vec3(0., position.y, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: 'varying vec2 vUv; varying float vS; uniform sampler2D uNoise; uniform float uTime, uFlick1; uniform vec3 uFire; void main(){ vec2 p = vUv * 2. - 1.; float n = texture2D(uNoise, vec2(vUv.x * .5 + vS, vUv.y * .34 - uTime * .55)).r * .65 + texture2D(uNoise, vec2(vUv.x * 1.3 - vS, vUv.y * .8 - uTime * 1.1)).g * .35; float w = .62 * (1. - vUv.y * .85); float x = p.x + (n - .5) * .9 * vUv.y; float f = smoothstep(w, w * .15, abs(x)) * smoothstep(1.02, .22, vUv.y + (n - .45) * .9) * smoothstep(.0, .12, vUv.y); vec3 c = mix(uFire, vec3(1., .72, .32), f * f) * f * 3.4; gl_FragColor = vec4(c * uFlick1, 1.); }' });
    const f = add(fg, fm, fires.map(q => mtx(q[0], q[1] + .1, q[2], 0, 0, 0, 1)), false, 'flames'); f.renderOrder = 60; }

  // the clerks come out of the woods to watch, more of them the closer it gets to midnight; their eyes follow you
  const watch = []; for (let i = 0; i < 4000 && watch.length < 56; i++) { const a = R() * 6.283, r = 26.6 + R() * 9, x = Math.sin(a) * r, z = Math.cos(a) * r; if (z < -22 && Math.abs(x) < 13) continue; if (z > 0 && Math.abs(x) < 3 && r < 30) continue; if (watch.some(w => Math.hypot(w.x - x, w.z - z) < 1.5) || spots.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.7)) continue; watch.push({ x, z, y: terrain(x, z) - .1, s: .95 + R() * .45, ph: R() * 6.28, k: 0, yaw: Math.atan2(-x, -z) }); }
  const wm = add(watcherGeo(), mats.prop, watch.map(() => ZERO), false, 'clerks'); wm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const WN = { title: 5, fight1: 12, fight2: 30, fight3: 56, death: 56, victory: 0 };
  let cheer = 0, duck = 0;
  const stepWatch = (dt, t, p, mood) => { const n = WN[mood] ?? 10; cheer = Math.max(0, cheer - dt * .8); duck = Math.max(0, duck - dt * .9); let any = false;
    watch.forEach((w, i) => { const near = p && Math.hypot(w.x - p.x, w.z - p.z) < 6.5, want = i < n && !near ? 1 : 0, k0 = w.k; w.k = clamp(w.k + (want ? dt * .7 : -dt * 2.2), 0, 1); if (w.k <= 0 && k0 <= 0) return; any = true;
      if (p) { let d = Math.atan2(p.x - w.x, p.z - w.z) - w.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); w.yaw += d * Math.min(1, dt * 2.5); }
      const k = w.k * w.k * (3 - 2 * w.k), hop = Math.abs(Math.sin(t * 9 + w.ph)) * cheer * .28; P.set(w.x, w.y - (1 - k) * 1.5 - Math.min(1, duck * 1.6) * (.45 + .25 * Math.sin(w.ph * 3)) + hop + Math.sin(t * 1.3 + w.ph) * .02, w.z); Q.setFromEuler(E.set(.06 + Math.sin(t * .8 + w.ph) * .04, w.yaw, Math.sin(t * .6 + w.ph * 2) * .07, 'YXZ')); S.setScalar(k > .01 ? w.s : 0); wm.setMatrixAt(i, M.compose(P, Q, S)); }); S.set(1, 1, 1); if (any) wm.instanceMatrix.needsUpdate = true; };

  // the eight he used to drive: antlered headstones either side of the stairs. When their ghosts run, their candles burn blue.
  const deer = []; let deerFlame = null;
  { const names = ['DASHER', 'DANCER', 'PRANCER', 'VIXEN', 'COMET', 'CUPID', 'DONDER', 'BLITZEN'], C = document.createElement('canvas'); C.width = C.height = 1024; const g = C.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const cut = () => { g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; names.forEach((n, i) => { const x = (i % 4) * 256 + 128, y = Math.floor(i / 4) * 256 + 128; g.font = '64px FellSC, Georgia, serif'; const w = g.measureText(n).width; g.save(); g.translate(x, y); g.scale(Math.min(1, 236 / w), 1.2); g.fillText(n, 0, 0); g.lineWidth = 1.6; g.strokeStyle = '#fff'; g.strokeText(n, 0, 0); g.restore(); g.fillRect(x - 60, y + 46, 120, 4); g.fillRect(x - 60, y - 50, 120, 4); }); }; cut(); const tx = new THREE.CanvasTexture(C); tx.anisotropy = 8; whenFont(() => { cut(); tx.needsUpdate = true; });
    const b = new Builder(); b.color(.19, .205, .24); b.push().move(0, -.35, 0).add(new THREE.BoxGeometry(1.5, .75, .8).translate(0, .375, 0)).pop(); b.push().move(0, .38, 0).add(slab(archPts(1.16, 1.35, 7, .95).slice().reverse(), .28, .05)).pop(); b.color(.26, .28, .32); b.band(archPts(.94, 1.3, 7, .95).map(p => [p[0], p[1] + .44]), archPts(1.06, 1.32, 7, .95).map(p => [p[0], p[1] + .44]), .17, .06);
    b.color(.30, .245, .19).emit(0, .55); const seg = (p, q, r0, r1) => { const d = new THREE.Vector3().subVectors(q, p), l = d.length(), m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)); b.push(); b.m.multiply(m); b.cyl(r0, r1, l, 5, false); b.pop(); }, V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const s of [-1, 1]) { const A = [V(s * .10, 2.62, 0), V(s * .34, 2.86, -.04), V(s * .58, 3.14, .02), V(s * .66, 3.52, .10), V(s * .58, 3.86, .16)]; for (let i = 0; i < 4; i++) seg(A[i], A[i + 1], .062 - i * .012, .05 - i * .012); seg(A[1], V(s * .30, 3.16, .22), .038, .008); seg(A[2], V(s * .42, 3.52, .12), .034, .007); seg(A[3], V(s * .90, 3.78, .10), .03, .006); seg(A[2], V(s * .86, 3.22, .06), .028, .006); }
    b.color(.72, .66, .52).emit(0, 1); b.push().move(.42, .38, .3).cyl(.055, .05, .2, 6).pop(); b.push().move(.54, .38, .22).cyl(.05, .045, .13, 6).pop();
    const ms = names.map((n, i) => { const side = i < 4 ? -1 : 1, k = i % 4, a = (.62 + k * .185) * side, r = 24.2, x = Math.sin(a) * r, z = -Math.cos(a) * r, y = terrain(x, z) - .12; const m = mtx(x, y, z, Math.atan2(-x, -z + 4), (R() - .5) * .06, (R() - .5) * .08, 1.12); deer.push({ name: n, i, k: 0, t: 0, p: new THREE.Vector3(.42, .57, .3).applyMatrix4(m) }); return m; });
    const stoneM = add(b.geometry(), mats.prop, ms, true, 'deer'); const tg = new THREE.PlaneGeometry(.92, .92).translate(0, 1.45, .155); tg.setAttribute('slot', new THREE.InstancedBufferAttribute(new Float32Array(8).map((_, i) => i), 1)); const nameM = add(tg, mats.carved(tx, true), ms, false, 'deer-names'); nameM.renderOrder = -5; deer.forEach((d, i) => { d.m = ms[i]; d.x = ms[i].elements[12]; d.z = ms[i].elements[14]; d.y = ms[i].elements[13]; d.alive = true; d.stone = stoneM; d.text = nameM; });
    const fg = new THREE.PlaneGeometry(1.5, 3.2); fg.translate(0, 1.45, 0); fg.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(8), 1).setUsage(THREE.DynamicDrawUsage));
    const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: Object.assign({ uNoise: { value: mats.noise } }, U),
      vertexShader: 'attribute float aK; varying vec2 vUv; varying float vS, vK, vN; void main(){ vUv = uv; vK = aK; vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vN = smoothstep(1.5, 5., distance(c.xyz, cameraPosition)); vS = c.x * .7 + c.z; float s = mix(.13, 1.15, aK); vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); gl_Position = projectionMatrix * viewMatrix * vec4(c.xyz + r * position.x * s + vec3(0., position.y * s, 0.), 1.); }',
      fragmentShader: 'varying vec2 vUv; varying float vS, vK, vN; uniform sampler2D uNoise; uniform float uTime; void main(){ vec2 p = vUv * 2. - 1.; float n = texture2D(uNoise, vec2(vUv.x * .4 + vS, vUv.y * .3 - uTime * .6)).r; float w = .55 * (1. - vUv.y * .8); float x = p.x + (n - .5) * .9 * vUv.y; float f = smoothstep(w, w * .1, abs(x)) * smoothstep(1., .25, vUv.y + (n - .45) * .8) * smoothstep(0., .1, vUv.y); vec3 c = mix(vec3(1., .42, .10), vec3(.16, .62, 1.), vK); gl_FragColor = vec4(mix(c, vec3(1., .9, .7), f * f * (1. - vK * .6)) * f * mix(4.5, 3.2, vK) * vN, 1.); }' });
    deerFlame = add(fg, fm, deer.map(d => new THREE.Matrix4().makeTranslation(d.p.x, d.p.y, d.p.z)), false, 'deer-flames'); deerFlame.renderOrder = 61; }

  // --- light bake: r = lanterns, g = fires + door + window spill, b = occlusion ------------------------------
  const bake = () => lightBake((x, z) => {
    let r = 0, g = 0, o = 1; for (const l of lamps) if (l.on) { const d2 = (x - l.x) ** 2 + (z - l.z) ** 2; r += 5.2 / (d2 + 5.5) * (1 / (1 + d2 * .012)); }
    for (const f of fires) { const d2 = (x - f[0]) ** 2 + (z - f[2]) ** 2; g += 26 / (d2 + 22) / (1 + d2 * .004); } { const d2 = x * x + (z + 53) ** 2; g += 26 / (d2 + 30); }
    for (const s of spots) { const d = Math.hypot(x - s[0], z - s[1]); if (d < 4.5) o *= .42 + .58 * d / 4.5; } return [r, g, o]; });
  bake();

  // --- your own headstones --------------------------------------------------------
  const own = []; const atlas = document.createElement('canvas'); atlas.width = atlas.height = 2048; const ag = atlas.getContext('2d'); ag.fillStyle = '#000'; ag.fillRect(0, 0, 2048, 2048); const atex = new THREE.CanvasTexture(atlas); atex.anisotropy = 8; const ownMat = mats.carved(atex); const OWN_MAX = 16;
  const ownGeo = (() => { const b = new Builder(); b.color(.20, .215, .25); b.push().move(0, -.35, 0).add(new THREE.BoxGeometry(1.35, .62, .6).translate(0, .31, 0)).pop(); b.push().move(0, .27, 0).add(slab(archPts(1.14, 1.02, 7, .95).slice().reverse(), .24, .04)).pop(); for (const [x, h] of [[.5, .2], [-.47, .13]]) { b.emit(0, 1); b.color(.66, .60, .47); b.push().move(x, .27, .2).cyl(.052, .045, h, 6).pop(); b.emit(9, 1); b.color(1, .70, .34); b.push().move(x, .27 + h, .2).cyl(.022, .003, .13, 5).pop(); } b.emit(0, 0); return b.geometry(); })();
  const ownStone = add(ownGeo, mats.prop, new Array(OWN_MAX).fill(ZERO), true, 'own'); const ownText = add(new THREE.PlaneGeometry(.94, .94).translate(0, .98, .125), ownMat, new Array(OWN_MAX).fill(ZERO), false, 'own-text');
  ownText.renderOrder = -5; ownText.geometry.setAttribute('slot', new THREE.InstancedBufferAttribute(new Float32Array(OWN_MAX).map((_, i) => i), 1));
  let ownN = 0; const said = [];
  // cut by hand: a snowflake, the verdict, a rule with a lozenge in it
  function carve(i) {
    const cx = (i % 4) * 512, cy = Math.floor(i / 4) * 512; ag.save(); ag.beginPath(); ag.rect(cx, cy, 512, 512); ag.clip(); ag.fillStyle = '#000'; ag.fillRect(cx, cy, 512, 512); ag.translate(cx + 256, cy); ag.fillStyle = ag.strokeStyle = '#fff'; ag.lineCap = 'round'; ag.textAlign = 'center'; ag.textBaseline = 'middle';
    ag.lineWidth = 6; ag.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, c = Math.cos(a), q = Math.sin(a), L = (r, b) => { for (const e of [-1, 1]) { ag.moveTo(q * r, 78 - c * r); ag.lineTo(Math.sin(a + e * b) * (r + 15), 78 - Math.cos(a + e * b) * (r + 15)); } }; ag.moveTo(0, 78); ag.lineTo(q * 56, 78 - c * 56); L(26, .42); L(38, .26); } ag.stroke();
    const lines = said[i].split('|').flatMap(l => wrap(l, 15)).slice(0, 5), fs = Math.min(96, 285 / Math.max(1, lines.length)), y0 = 300; lines.forEach((l, k) => { ag.font = `${fs}px FellSC, Georgia, serif`; const w = ag.measureText(l).width; ag.save(); ag.translate(0, y0 + (k - (lines.length - 1) / 2) * fs * 1.06); const q = Math.min(1, 480 / w); ag.scale(q, Math.max(q, .86)); ag.fillText(l, 0, 0); ag.lineWidth = 2.5; ag.strokeText(l, 0, 0); ag.restore(); });
    ag.fillRect(-120, 466, 92, 5); ag.fillRect(28, 466, 92, 5); ag.beginPath(); ag.moveTo(0, 454); ag.lineTo(14, 468); ag.lineTo(0, 482); ag.lineTo(-14, 468); ag.fill(); ag.restore();
  }
  whenFont(() => { if (said.length) { said.forEach((_, i) => carve(i)); atex.needsUpdate = true; } });
  function addGrave(x, z, text, fresh = true) {
    const r = Math.hypot(x, z); if (r > 19.6) { x *= 19.6 / r; z *= 19.6 / r; } if (r < 7) { const a = r < .3 ? R() * 6.28 : Math.atan2(x, z); x = Math.sin(a) * 7; z = Math.cos(a) * 7; }
    for (let k = 0; k < 30; k++) { const c = breakables.find(b => b.alive && Math.hypot(b.x - x, b.z - z) < 1.7); const nearStart = Math.hypot(x, z - 15) < 3; if (!c && !nearStart) break; const a = Math.atan2(x, z) + .16 * (k % 2 ? 1 : -1) * (k + 1) * .5, q = Math.min(19.6, Math.max(7, Math.hypot(x, z) + (k % 3 - 1) * .7)); x = Math.sin(a) * q; z = Math.cos(a) * q; }
    const i = ownN % OWN_MAX; ownN++; const old = breakables.findIndex(b => b.type === 'own' && b.i === i); if (old >= 0) breakables.splice(old, 1);
    said[i] = String(text || 'NAUGHTY'); carve(i); atex.needsUpdate = true;
    const m = mtx(x, terrain(x, z) - .02, z, Math.atan2(-x, 16 - z) * .55 + (R() - .5) * .15, (R() - .5) * .07, (R() - .5) * .08, 1.05); ownStone.setMatrixAt(i, m); ownText.setMatrixAt(i, m); ownStone.instanceMatrix.needsUpdate = ownText.instanceMatrix.needsUpdate = true;
    const o = reg('own', ownStone, i, x, z, .62, 1.7, .45, [.20, .215, .25], { twin: ownText }); return o;
  }
  const wrap = (l, n) => { const out = []; let c = ''; for (const w of l.trim().split(/\s+/)) { if ((c + ' ' + w).trim().length > n && c) { out.push(c); c = w; } else c = (c + ' ' + w).trim(); } if (c) out.push(c); return out; };

  // --- flying pieces ----------------------------------------------------------------
  const MAXD = quality === 'low' ? 120 : 220; const chunkGeo = (() => { const g0 = new THREE.IcosahedronGeometry(.5, 0), r = rng(8), p = g0.attributes.position, mp = new Map(); for (let i = 0; i < p.count; i++) { const k = p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2); if (!mp.has(k)) mp.set(k, .62 + r() * .6); const s = mp.get(k); p.setXYZ(i, p.getX(i) * s * 1.15, p.getY(i) * s * .72, p.getZ(i) * s); } g0.computeVertexNormals(); const b = new Builder(); b.color(1, 1, 1).emit(0, .8); b.add(g0); return b.geometry(); })();
  const plankGeo = (() => { const b = new Builder(); b.color(1, 1, 1).emit(0, .85); b.add(new THREE.BoxGeometry(1, .09, .42)); return b.geometry(); })();
  const dm = [add(chunkGeo, mats.debris, new Array(MAXD).fill(ZERO), true, 'chunks'), add(plankGeo, mats.debris, new Array(MAXD >> 1).fill(ZERO), true, 'planks')]; for (const m of dm) { m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
  const pool = [[], []], head = [0, 0];
  const spawn = (kind, x, y, z, vx, vy, vz, size, c) => { const m = dm[kind], n = kind ? MAXD >> 1 : MAXD, i = head[kind]++ % n; const d = pool[kind][i] || (pool[kind][i] = { q: new THREE.Quaternion(), i }); d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz; d.ax = (Math.random() - .5) * 16; d.ay = (Math.random() - .5) * 16; d.az = (Math.random() - .5) * 16; d.s = size; d.life = 9 + Math.random() * 7; d.rest = false; d.q.setFromEuler(E.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)); m.setColorAt(i, new THREE.Color(...c)); m.instanceColor.needsUpdate = true; };
  const dq = new THREE.Quaternion(), ev = new THREE.Vector3();
  function stepDebris(dt, movers) {
    for (let k = 0; k < 2; k++) { const arr = pool[k], m = dm[k]; let dirty = false;
      for (let i = 0; i < arr.length; i++) { const d = arr[i]; if (!d || d.life <= 0) continue; dirty = true; d.life -= dt;
        for (const v of movers) { if (!v) continue; const dx = d.x - v.x, dz = d.z - v.z, l = Math.hypot(dx, dz); if (l < v.r && l > .01 && d.y < 1 && v.sp > .5) { const f = v.sp * .9; d.vx = dx / l * f + v.vx * .4; d.vz = dz / l * f + v.vz * .4; d.vy = Math.max(d.vy, 1 + v.sp * .35); d.rest = false; } }
        if (!d.rest) { d.vy -= 17 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; const g = terrain(d.x, d.z) + d.s * .2; if (d.y < g) { d.y = g; if (d.vy < -1.6) { d.vy *= -.3; d.vx *= .55; d.vz *= .55; d.ax *= .5; d.ay *= .5; d.az *= .5; } else { d.vy = 0; d.vx *= Math.exp(-9 * dt); d.vz *= Math.exp(-9 * dt); d.ax *= Math.exp(-14 * dt); d.ay *= Math.exp(-14 * dt); d.az *= Math.exp(-14 * dt); if (Math.hypot(d.vx, d.vz) < .08) d.rest = true; } }
          const w = Math.hypot(d.ax, d.ay, d.az); if (w > .01) { dq.setFromAxisAngle(ev.set(d.ax / w, d.ay / w, d.az / w), w * dt); d.q.premultiply(dq); } }
        const sink = d.life < 2 ? (2 - d.life) * .5 : 0; if (d.life <= 0) { m.setMatrixAt(i, ZERO); continue; } P.set(d.x, d.y - sink * d.s, d.z); S.setScalar(d.s); m.setMatrixAt(i, M.compose(P, d.q, S)); }
      if (dirty) m.instanceMatrix.needsUpdate = true; } S.set(1, 1, 1);
  }
  function smashOne(b, dx, dz, power) {
    b.alive = false; b.mesh.setMatrixAt(b.i, ZERO); b.mesh.instanceMatrix.needsUpdate = true; if (b.twin) { b.twin.setMatrixAt(b.i, ZERO); b.twin.instanceMatrix.needsUpdate = true; }
    const wood = b.type === 'gift', metal = b.type === 'lantern', n = wood ? 9 : metal ? 5 : 20; const f = 3 + power * 8;
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, q = Math.random() * b.r, up = Math.random(); const shade = .75 + Math.random() * .5; spawn(wood || metal ? 1 : 0, b.x + Math.sin(a) * q, b.y + .15 + up * b.h * .85, b.z + Math.cos(a) * q, dx * f * (.4 + Math.random() * .9) + Math.sin(a) * 2.2, 1.5 + Math.random() * (2.5 + power * 4.5), dz * f * (.4 + Math.random() * .9) + Math.cos(a) * 2.2, wood ? .55 * (.5 + Math.random() * .9) : metal ? .5 * (.5 + Math.random() * .9) : k < 3 ? .62 + Math.random() * .28 : k < 9 ? .28 + Math.random() * .24 : .10 + Math.random() * .16, b.tint.map(c => c * shade)); }
    if (b.type === 'stone' || b.type === 'own') { stumps.setMatrixAt(stumpN % 40, mtx(b.x, b.y - .02, b.z, Math.atan2(b.m.elements[8], b.m.elements[10]), 0, 0, 1.05)); stumpN++; stumps.instanceMatrix.needsUpdate = true; }
    if (b.lamp) { b.lamp.on = false; b.lamp.mesh.setMatrixAt(b.lamp.i, ZERO); b.lamp.mesh.instanceMatrix.needsUpdate = true; bake(); }
  }
  return {
    group, breakables, lamps, addGrave, clearGraves() { for (let i = 0; i < OWN_MAX; i++) { ownStone.setMatrixAt(i, ZERO); ownText.setMatrixAt(i, ZERO); } ownStone.instanceMatrix.needsUpdate = ownText.instanceMatrix.needsUpdate = true; for (let i = breakables.length - 1; i >= 0; i--) if (breakables[i].type === 'own') breakables.splice(i, 1); ownN = 0; },
    smash(x, z, radius, power, dx = 0, dz = 0) { const out = []; for (const b of breakables) { if (!b.alive || b.power > power + 1e-6) continue; const d = Math.hypot(b.x - x, b.z - z); if (d > radius + b.r) continue; let ux = dx, uz = dz; if (!ux && !uz) { ux = (b.x - x) / (d || 1); uz = (b.z - z) / (d || 1); } else { const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; } smashOne(b, ux, uz, power); out.push(b); } return out; },
    reset() { for (const d of deer) { if (!d.alive) { d.alive = true; for (const m of [d.stone, d.text]) { m.setMatrixAt(d.i, d.m); m.instanceMatrix.needsUpdate = true; } } d.t = 0; } let rebake = false; for (const b of breakables) if (!b.alive) { b.alive = true; b.mesh.setMatrixAt(b.i, b.m); b.mesh.instanceMatrix.needsUpdate = true; if (b.twin) { b.twin.setMatrixAt(b.i, b.m); b.twin.instanceMatrix.needsUpdate = true; } if (b.lamp) { b.lamp.on = true; rebake = true; } } if (rebake) bake(); for (let i = 0; i < 40; i++) stumps.setMatrixAt(i, ZERO); stumpN = 0; stumps.instanceMatrix.needsUpdate = true; for (let k = 0; k < 2; k++) { for (const d of pool[k]) if (d) d.life = 0; for (let i = 0; i < dm[k].count; i++) dm[k].setMatrixAt(i, ZERO); dm[k].instanceMatrix.needsUpdate = true; } },
    shake(p) { for (const l of lamps) { l.vx += (Math.random() - .5) * p * 9; l.vz += (Math.random() - .5) * p * 9; } },
    deer, deerAlive(name) { const d = deer.find(q => q.name === String(name || '').toUpperCase()); return !d || d.alive; },
    // only he can break these, with his own sack or crook
    smashDeer(x, z, radius, power) { const out = []; for (const d of deer) { if (!d.alive || Math.hypot(d.x - x, d.z - z) > radius + .7) continue; d.alive = false; d.t = 1.6; for (const m of [d.stone, d.text]) { m.setMatrixAt(d.i, ZERO); m.instanceMatrix.needsUpdate = true; }
        const l = Math.hypot(d.x, d.z), ux = d.x / l, uz = d.z / l; for (let k = 0; k < 26; k++) { const a = Math.random() * 6.28, q = Math.random() * .7, up = Math.random(), bone = k > 20, sh = .75 + Math.random() * .5; spawn(bone ? 1 : 0, d.x + Math.sin(a) * q, d.y + .2 + up * 2, d.z + Math.cos(a) * q, -ux * (Math.random() * 5 - 1.5) + Math.sin(a) * 2.4, 2 + Math.random() * 5.5, -uz * (Math.random() * 5 - 1.5) + Math.cos(a) * 2.4, bone ? .3 + Math.random() * .2 : k < 4 ? .7 + Math.random() * .3 : .16 + Math.random() * .32, (bone ? [.30, .245, .19] : [.2, .215, .25]).map(c => c * sh)); }
        stumps.setMatrixAt(stumpN % 40, mtx(d.x, d.y + .05, d.z, Math.atan2(d.m.elements[8], d.m.elements[10]), 0, 0, 1.45, 1.1)); stumpN++; stumps.instanceMatrix.needsUpdate = true; out.push(d); } return out; },
    wakeDeer(name) { const n = String(name || '').toUpperCase(), d = deer.find(q => q.name === n); if (d) d.t = 4.2; },
    duck(k = 1) { duck = Math.max(duck, k); cheer = 0; },
    cheer(k = 1) { cheer = Math.max(cheer, k); },
    update(dt, t, wind, movers, mood) {
      stepDebris(dt, movers); stepWatch(dt, t, movers[0], mood); { let ch = false; for (const d of deer) { d.t -= dt; const w = d.t > 0 ? 1 : d.alive ? 0 : -.12; if (Math.abs(d.k - w) > .002) { d.k += (w - d.k) * Math.min(1, dt * (w ? 7 : 1.4)); deerFlame.geometry.attributes.aK.array[d.i] = d.k; ch = true; } } if (ch) deerFlame.geometry.attributes.aK.needsUpdate = true; } let any = false;
      for (const l of lamps) { if (!l.on) continue; any = true; const gust = .5 + .5 * Math.sin(t * .7 + l.ph) * Math.sin(t * 1.9 + l.ph * 2.3); l.vx += (-l.ax * 26 - l.vx * .9 + wind.z * .55 * gust) * dt; l.vz += (-l.az * 26 - l.vz * .9 - wind.x * .55 * gust) * dt; l.ax = clamp(l.ax + l.vx * dt, -1.1, 1.1); l.az = clamp(l.az + l.vz * dt, -1.1, 1.1); P.set(l.x, l.y, l.z); Q.setFromEuler(E.set(l.ax, l.ry, l.az, 'YXZ')); l.mesh.setMatrixAt(l.i, M.compose(P, Q, S)); }
      if (any) lamps[0].mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
