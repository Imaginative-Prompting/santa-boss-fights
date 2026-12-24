// Verlet cloth for the hero's cloak and tabard + the hand-embroidered cloak texture (all drawn in code).
import * as THREE from 'three';
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const STEP = 1 / 90;
// body capsules the cloth may not enter: [boneA, offsetA, boneB, offsetB, radius]
const CAPS = [
  ['chest', [0, .10, -.01], 'hips', [0, .04, -.005], .182], ['hips', [.035, -.02, -.005], 'hips', [.035, -.20, -.01], .186], ['hips', [-.035, -.02, -.005], 'hips', [-.035, -.20, -.01], .186], ['chest', [.10, .10, -.02], 'chest', [-.10, .10, -.02], .150],
  ['thighL', [0, 0, 0], 'shinL', [0, 0, 0], .108], ['thighR', [0, 0, 0], 'shinR', [0, 0, 0], .108], ['shinL', [0, 0, 0], 'footL', [0, 0, 0], .080], ['shinR', [0, 0, 0], 'footR', [0, 0, 0], .080],
  ['upArmL', [0, 0, 0], 'foreArmL', [0, 0, 0], .088], ['upArmR', [0, 0, 0], 'foreArmR', [0, 0, 0], .088], ['foreArmL', [0, 0, 0], 'handL', [0, 0, 0], .064], ['foreArmR', [0, 0, 0], 'handR', [0, 0, 0], .064],
  ['head', [0, .08, -.02], 'neck', [0, .02, 0], .135],
];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Cloth {
  constructor(bone, o) {
    const { nx, ny, sub } = o; Object.assign(this, { bone, nx, ny, sub }); const N = nx * ny; this.N = N;
    this.x = new Float32Array(N * 3); this.p = new Float32Array(N * 3); this.local = new Float32Array(N * 3); this.nrm = new Float32Array(N * 3); this.acc = 0; this.last = new THREE.Vector3(NaN, 0, 0);
    const v = new THREE.Vector3(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { o.rest(i / (nx - 1), j / (ny - 1), v); const k = (j * nx + i) * 3; this.local[k] = v.x - o.bind.x; this.local[k + 1] = v.y - o.bind.y; this.local[k + 2] = v.z - o.bind.z; }
    const c = [], add = (i, j, a, b, s) => { if (a < 0 || b < 0 || a >= nx || b >= ny) return; const p = j * nx + i, q = b * nx + a, d = Math.hypot(this.local[p * 3] - this.local[q * 3], this.local[p * 3 + 1] - this.local[q * 3 + 1], this.local[p * 3 + 2] - this.local[q * 3 + 2]); c.push(p, q, d, s); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { add(i, j, i, j + 1, 1); add(i, j, i + 1, j, .9); add(i, j, i + 1, j + 1, .45); add(i, j, i - 1, j + 1, .45); add(i, j, i + 2, j, .16); add(i, j, i, j + 2, .22); }
    this.cons = new Float32Array(c); this.maxLen = new Float32Array(N); for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3, q = k - nx * 3; this.maxLen[j * nx + i] = this.maxLen[(j - 1) * nx + i] + Math.hypot(this.local[k] - this.local[q], this.local[k + 1] - this.local[q + 1], this.local[k + 2] - this.local[q + 2]); }
    // render mesh: the simulation grid, smoothly subdivided
    const RX = (nx - 1) * sub + 1, RY = (ny - 1) * sub + 1; this.RX = RX; this.RY = RY; const g = new THREE.BufferGeometry(), uv = new Float32Array(RX * RY * 2), idx = [];
    for (let j = 0; j < RY; j++) for (let i = 0; i < RX; i++) { const w = o.uv(i / (RX - 1), j / (RY - 1)); uv[(j * RX + i) * 2] = w[0]; uv[(j * RX + i) * 2 + 1] = w[1]; if (i < RX - 1 && j < RY - 1) { const a = j * RX + i, b = a + 1, d = a + RX, e = d + 1; o.flip ? idx.push(a, d, b, b, d, e) : idx.push(a, b, d, b, e, d); } }
    this.pos = new THREE.BufferAttribute(new Float32Array(RX * RY * 3), 3).setUsage(THREE.DynamicDrawUsage); this.nor = new THREE.BufferAttribute(new Float32Array(RX * RY * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, o.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.caps = CAPS.map(() => new Float32Array(7)); this.dirty = true; this.time = 0; this.sg = o.flip ? 1 : -1; this.reach = o.reach ?? 1.12; this.back = o.back; this.rv = [0, 0, 0];
    const W = []; for (let s = 0; s < sub; s++) { const t = s / sub, t2 = t * t, t3 = t2 * t; W.push([.5 * (-t + 2 * t2 - t3), .5 * (2 - 5 * t2 + 3 * t3), .5 * (t + 4 * t2 - 3 * t3), .5 * (-t2 + t3)]); } this.W = W; this.tmp = new Float32Array(RX * ny * 3);
  }
  reset() { this.dirty = true; }
  /** time stands still (a cut, a teleport): hang him the cloak where he is now */
  follow() { const m = this.bone.matrixWorld, e = m.elements; _a.set(e[12], e[13], e[14]); if (this.dirty || !(this.last.distanceTo(_a) < .8)) { this.place(m); this.dirty = false; this.last.copy(_a); this.acc = 0; this.skin(); } }
  place(m) { const e = m.elements, l = this.local, x = this.x; for (let k = 0; k < this.N * 3; k += 3) { const a = l[k], b = l[k + 1], c = l[k + 2]; x[k] = e[0] * a + e[4] * b + e[8] * c + e[12]; x[k + 1] = e[1] * a + e[5] * b + e[9] * c + e[13]; x[k + 2] = e[2] * a + e[6] * b + e[10] * c + e[14]; } this.p.set(x); }
  step(dt, hero, wind, ground) {
    const m = this.bone.matrixWorld, e = m.elements, { x, p, N, nx, cons, local } = this, B = hero.bones;
    _a.set(e[12], e[13], e[14]);
    if (this.dirty || !(this.last.distanceTo(_a) < 1.6)) { this.place(m); this.dirty = false; this.last.copy(_a); this.acc = STEP; }
    // part of the root motion is carried along, so a sprint streams the cloak instead of tearing it off; on a slow machine more of it, so it hangs the same
    const mxd = _a.x - this.last.x, myd = _a.y - this.last.y, mzd = _a.z - this.last.z, sim = Math.min(1, STEP * 4 / Math.max(dt, 1e-3)), fr = 1 - .48 * sim, cx = mxd * fr, cy = myd * (1 - .45 * sim), cz = mzd * fr, iv = STEP / Math.max(dt, 1e-3); this.last.copy(_a); this.rv = [mxd * iv, myd * iv, mzd * iv];
    for (let k = nx * 3; k < N * 3; k += 3) { x[k] += cx; p[k] += cx; x[k + 1] += cy; p[k + 1] += cy; x[k + 2] += cz; p[k + 2] += cz; }
    CAPS.forEach((c, i) => { const q = this.caps[i]; _a.set(...c[1]).applyMatrix4(B[c[0]].matrixWorld); _b.set(...c[3]).applyMatrix4(B[c[2]].matrixWorld); q[0] = _a.x; q[1] = _a.y; q[2] = _a.z; q[3] = _b.x - _a.x; q[4] = _b.y - _a.y; q[5] = _b.z - _a.z; q[6] = c[4]; });
    this.acc = Math.min(this.acc + dt, STEP * 4); let guard = 0;
    while (this.acc >= STEP && guard++ < 4) {
      this.acc -= STEP; this.time += STEP; const h2 = STEP * STEP, t = this.time;
      for (let i = 0; i < nx; i++) { const k = i * 3, a = local[k], b = local[k + 1], c = local[k + 2]; x[k] = p[k] = e[0] * a + e[4] * b + e[8] * c + e[12]; x[k + 1] = p[k + 1] = e[1] * a + e[5] * b + e[9] * c + e[13]; x[k + 2] = p[k + 2] = e[2] * a + e[6] * b + e[10] * c + e[14]; }
      const n = this.nrm;
      for (let k = nx * 3; k < N * 3; k += 3) {
        const row = (k / 3 / nx | 0) / this.ny; let vx = x[k] - p[k], vy = x[k + 1] - p[k + 1], vz = x[k + 2] - p[k + 2]; { const R = this.rv, ax = vx - R[0] * .5, ay = vy - R[1] * .5, az = vz - R[2] * .5, l = Math.sqrt(ax * ax + ay * ay + az * az), mx = 5.2 * STEP; if (l > mx) { const f = mx / l; vx = R[0] * .5 + ax * f; vy = R[1] * .5 + ay * f; vz = R[2] * .5 + az * f; } }
        const gust = .55 + .45 * Math.sin(t * 1.7 + x[k] * 1.3 + x[k + 2]) + .25 * Math.sin(t * 5.1 + x[k + 2] * 4 + row * 3);
        const rx = wind.x * gust - vx / STEP, ry = -vy / STEP, rz = wind.z * gust - vz / STEP, d = (rx * n[k] + ry * n[k + 1] + rz * n[k + 2]) * 2.3;
        // wool remembers its cut: a weak pull back to the way it hangs, so it never stays bunched up
        const lx = local[k], ly = local[k + 1], lz = local[k + 2], K = 8.5 - 4 * row, sx = (e[0] * lx + e[4] * ly + e[8] * lz + e[12] - x[k]) * K, sy = (e[1] * lx + e[5] * ly + e[9] * lz + e[13] - x[k + 1]) * K * .35, sz = (e[2] * lx + e[6] * ly + e[10] * lz + e[14] - x[k + 2]) * K;
        p[k] = x[k]; p[k + 1] = x[k + 1]; p[k + 2] = x[k + 2];
        x[k] += vx * .986 + (n[k] * d + rx * .25 + sx) * h2; x[k + 1] += vy * .986 + (n[k + 1] * d - 13 + sy) * h2; x[k + 2] += vz * .986 + (n[k + 2] * d + rz * .25 + sz) * h2;
      }
      for (let it = 0; it < 5; it++) {
        for (let q = 0; q < cons.length; q += 4) {
          const a = cons[q] * 3, b = cons[q + 1] * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, pa = a < nx * 3 ? 0 : 1, pb = b < nx * 3 ? 0 : 1, w = pa + pb; if (!w) continue;
          const f = (l - cons[q + 2]) / l * cons[q + 3] / w; if (pa) { x[a] += dx * f; x[a + 1] += dy * f; x[a + 2] += dz * f; } if (pb) { x[b] -= dx * f; x[b + 1] -= dy * f; x[b + 2] -= dz * f; }
        }
        if (it === 1 || it === 4) this.collide(ground, e);
      }
    }
    this.skin();
  }
  collide(ground, e) {
    const { x, p, N, nx, caps, maxLen, local, back } = this;
    for (let k = nx * 3; k < N * 3; k += 3) {
      for (let c = 0; c < caps.length; c++) {
        const q = caps[c], dx = x[k] - q[0], dy = x[k + 1] - q[1], dz = x[k + 2] - q[2], L = q[3] * q[3] + q[4] * q[4] + q[5] * q[5], t = clamp((dx * q[3] + dy * q[4] + dz * q[5]) / L), ox = dx - q[3] * t, oy = dy - q[4] * t, oz = dz - q[5] * t, d2 = ox * ox + oy * oy + oz * oz, r = q[6];
        if (d2 < r * r && d2 > 1e-9) { const d = Math.sqrt(d2), f = (r - d) / d; x[k] += ox * f; x[k + 1] += oy * f; x[k + 2] += oz * f; p[k] += (x[k] - p[k]) * .25; p[k + 2] += (x[k + 2] - p[k + 2]) * .25; }
      }
      const top = (k / 3 % nx) * 3, ax = x[k] - x[top], ay = x[k + 1] - x[top + 1], az = x[k + 2] - x[top + 2], l = Math.sqrt(ax * ax + ay * ay + az * az), mx = maxLen[k / 3] * 1.06; if (l > mx) { const f = mx / l; x[k] = x[top] + ax * f; x[k + 1] = x[top + 1] + ay * f; x[k + 2] = x[top + 2] + az * f; }
      { // reach: a sphere around the place this bit of cloth has on his back; backstop: never through him to the front
        const a = local[k], b = local[k + 1], c = local[k + 2], rx = x[k] - (e[0] * a + e[4] * b + e[8] * c + e[12]), ry = x[k + 1] - (e[1] * a + e[5] * b + e[9] * c + e[13]), rz = x[k + 2] - (e[2] * a + e[6] * b + e[10] * c + e[14]), q = Math.sqrt(rx * rx + ry * ry + rz * rz), R = maxLen[k / 3] * this.reach + .03;
        if (q > R) { const f = 1 - R / q; x[k] -= rx * f; x[k + 1] -= ry * f; x[k + 2] -= rz * f; }
        if (back !== undefined) { const z = (x[k] - e[12]) * e[8] + (x[k + 1] - e[13]) * e[9] + (x[k + 2] - e[14]) * e[10], lim = back + Math.max(0, c); if (z > lim) { const f = z - lim; x[k] -= e[8] * f; x[k + 1] -= e[9] * f; x[k + 2] -= e[10] * f; } }
      }
      if (x[k + 1] < ground + .018) { x[k + 1] = ground + .018; p[k] += (x[k] - p[k]) * .5; p[k + 2] += (x[k + 2] - p[k + 2]) * .5; p[k + 1] = x[k + 1]; }
    }
  }
  skin() {
    const { x, nx, ny, sub, RX, RY, W, tmp, nrm } = this, P = this.pos.array, M = this.nor.array;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3, l = i ? k - 3 : k, r = i < nx - 1 ? k + 3 : k, u = j ? k - nx * 3 : k, d = j < ny - 1 ? k + nx * 3 : k; const ax = x[r] - x[l], ay = x[r + 1] - x[l + 1], az = x[r + 2] - x[l + 2], bx = x[d] - x[u], by = x[d + 1] - x[u + 1], bz = x[d + 2] - x[u + 2]; let a = by * az - bz * ay, b = bz * ax - bx * az, c = bx * ay - by * ax; const q = (Math.sqrt(a * a + b * b + c * c) || 1) * this.sg; nrm[k] = a / q; nrm[k + 1] = b / q; nrm[k + 2] = c / q; }
    for (let j = 0; j < ny; j++) for (let i = 0; i < RX; i++) { const s = Math.min(nx - 2, i / sub | 0), w = i === RX - 1 ? null : W[i % sub], o = (j * RX + i) * 3; for (let c = 0; c < 3; c++) { const g = z => x[(j * nx + clamp(z, 0, nx - 1)) * 3 + c]; tmp[o + c] = w ? w[0] * g(s - 1) + w[1] * g(s) + w[2] * g(s + 1) + w[3] * g(s + 2) : g(nx - 1); } }
    for (let j = 0; j < RY; j++) { const s = Math.min(ny - 2, j / sub | 0), w = j === RY - 1 ? null : W[j % sub], r0 = clamp(s - 1, 0, ny - 1) * RX * 3, r1 = s * RX * 3, r2 = (s + 1) * RX * 3, r3 = clamp(s + 2, 0, ny - 1) * RX * 3, o = j * RX * 3; for (let i = 0; i < RX * 3; i++) P[o + i] = w ? w[0] * tmp[r0 + i] + w[1] * tmp[r1 + i] + w[2] * tmp[r2 + i] + w[3] * tmp[r3 + i] : tmp[r2 + i]; }
    for (let j = 0; j < RY; j++) for (let i = 0; i < RX; i++) { const k = (j * RX + i) * 3, l = i ? k - 3 : k, r = i < RX - 1 ? k + 3 : k, u = j ? k - RX * 3 : k, d = j < RY - 1 ? k + RX * 3 : k, ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[d] - P[u], by = P[d + 1] - P[u + 1], bz = P[d + 2] - P[u + 2]; const a = by * az - bz * ay, b = bz * ax - bx * az, c = bx * ay - by * ax, q = (Math.sqrt(a * a + b * b + c * c) || 1) * this.sg; M[k] = a / q; M[k + 1] = b / q; M[k + 2] = c / q; }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

export function makeCloakTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); let s = 9; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.fillStyle = '#2f6a4d'; g.fillRect(0, 0, S, S);
  // dyed wool: vertical wash, stains, sun-bleached folds
  for (let i = 0; i < 260; i++) { const x = r() * S, y = r() * S, w = 30 + r() * 160, q = g.createRadialGradient(x, y, 0, x, y, w), k = r(); q.addColorStop(0, k < .45 ? 'rgba(8,24,18,.20)' : k < .8 ? 'rgba(96,150,108,.14)' : 'rgba(70,58,36,.10)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - w, y - w, w * 2, w * 2); }
  for (let i = 0; i < 90; i++) { const x = r() * S, q = g.createLinearGradient(x - 16, 0, x + 16, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(.5, r() < .5 ? 'rgba(0,0,0,.10)' : 'rgba(110,140,110,.05)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - 16, 0, 32, S); }
  // mud and ice towards the hem
  { const q = g.createLinearGradient(0, S * .55, 0, S); q.addColorStop(0, 'rgba(30,26,20,0)'); q.addColorStop(1, 'rgba(40,33,25,.70)'); g.fillStyle = q; g.fillRect(0, 0, S, S); }
  // embroidery in tarnished gold thread
  const thread = (w, a = 1) => { g.lineWidth = w; g.strokeStyle = `rgba(214,164,78,${a})`; };
  const star = (x, y, R, w) => { for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, L = i % 4 === 0 ? R : i % 2 === 0 ? R * .66 : R * .36; thread(w * (i % 2 ? .6 : 1), .9); g.beginPath(); const px = -Math.sin(a), py = Math.cos(a), b = R * .085; g.moveTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.lineTo(x + Math.cos(a) * R * .16 + px * b, y + Math.sin(a) * R * .16 + py * b); g.lineTo(x + Math.cos(a) * R * .16 - px * b, y + Math.sin(a) * R * .16 - py * b); g.closePath(); g.stroke(); if (i % 2 === 0) { g.fillStyle = 'rgba(214,164,78,.34)'; g.fill(); } } for (const q of [.44, .50, .78]) { thread(w * .7, .75); g.setLineDash(q === .78 ? [9, 7] : []); g.beginPath(); g.arc(x, y, R * q, 0, 7); g.stroke(); g.setLineDash([]); } };
  star(S / 2, S * .40, 168, 5);
  for (const y of [S * .815, S * .905]) { thread(5, .85); g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  for (let i = 0; i < 32; i++) { const x = (i + .5) * 32, y = S * .86, k = i & 1 ? 1 : -1; thread(3.4, .85); g.beginPath(); g.moveTo(x - 16, y + 12 * k); g.quadraticCurveTo(x, y - 34 * k, x + 16, y + 12 * -k * -1); g.stroke(); g.beginPath(); g.ellipse(x, y - 3 * k, 5, 11, k * .6, 0, 7); g.fillStyle = 'rgba(214,164,78,.65)'; g.fill(); if (i % 4 === 1) { g.fillStyle = 'rgba(122,26,22,.85)'; g.beginPath(); g.arc(x + 16, y + 4, 5.5, 0, 7); g.fill(); } }
  for (const x of [16, S - 16]) { thread(5, .8); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S * .815); g.stroke(); }
  // patches sewn on by hand
  for (const [x, y, w, h, a, col] of [[210, 690, 92, 76, .12, '#2a2c22'], [770, 590, 78, 104, -.16, '#17302a'], [640, 770, 66, 58, .3, '#33301f']]) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.fillRect(-w / 2, -h / 2, w, h); g.strokeStyle = 'rgba(160,146,110,.75)'; g.lineWidth = 3; g.setLineDash([9, 8]); g.strokeRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10); g.restore(); }
  // worn threads
  const im = g.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < S * S; i++) { const k = .82 + r() * .36; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; } g.putImageData(im, 0, 0);
  // frayed hem, slits and burn holes (alpha)
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  g.beginPath(); g.moveTo(0, S); let x = 0; while (x < S) { const w = 7 + r() * 26, deep = r() < .22 ? 60 + r() * 90 : 8 + r() * 44; g.lineTo(x + w * .3, S - deep); g.lineTo(x + w * .55, S - deep * (.4 + r() * .4)); g.lineTo(x + w, S - 4 - r() * 14); x += w; } g.lineTo(S, S); g.fill();
  for (let i = 0; i < 9; i++) { const X = 60 + r() * 900, L = 90 + r() * 170, w = 5 + r() * 9; g.beginPath(); g.moveTo(X - w, S); g.quadraticCurveTo(X - w * .5, S - L * .6, X + (r() - .5) * 22, S - L); g.quadraticCurveTo(X + w * .6, S - L * .5, X + w * 1.4, S); g.fill(); }
  for (let i = 0; i < 8; i++) { const X = 80 + r() * 860, Y = S * (.60 + r() * .22), R = 5 + r() * 13; g.beginPath(); for (let a = 0; a < 12; a++) { const q = R * (.6 + r() * .6), t = a / 12 * 6.283; g.lineTo(X + Math.cos(t) * q, Y + Math.sin(t) * q * 1.4); } g.fill(); }
  for (const e of [0, S]) { let y = 0; while (y < S) { const h = 6 + r() * 22; g.beginPath(); g.moveTo(e, y); g.lineTo(e + (e ? -1 : 1) * r() * 10, y + h / 2); g.lineTo(e, y + h); g.fill(); y += h; } }
  g.globalCompositeOperation = 'source-over';
  // height -> normal: wool weave, raised thread, sewn patches
  const e = g.getImageData(0, 0, S, S).data, H = new Float32Array(S * S); for (let i = 0; i < S * S; i++) { const R = e[i * 4], G = e[i * 4 + 1], B = e[i * 4 + 2]; H[i] = Math.max(0, R - G) * .030 + (R + G + B) * .0014; }
  const n = document.createElement('canvas'); n.width = n.height = S; const ng = n.getContext('2d'), ni = ng.createImageData(S, S), nd = ni.data; for (let y = 0; y < S; y++) for (let X = 0; X < S; X++) { const i = y * S + X, dx = H[y * S + Math.min(S - 1, X + 1)] - H[y * S + Math.max(0, X - 1)], dy = H[Math.max(0, y - 1) * S + X] - H[Math.min(S - 1, y + 1) * S + X], l = 1 / Math.sqrt(dx * dx + dy * dy + 1); nd[i * 4] = (-dx * l * .5 + .5) * 255; nd[i * 4 + 1] = (-dy * l * .5 + .5) * 255; nd[i * 4 + 2] = (l * .5 + .5) * 255; nd[i * 4 + 3] = 255; } ng.putImageData(ni, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const normal = new THREE.CanvasTexture(n); normal.anisotropy = 4; return { map, normal };
}
