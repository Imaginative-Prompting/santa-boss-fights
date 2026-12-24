// Small mesh builder for hard-surface props (sword, lantern): everything is pushed into one buffer with per-vertex
// colour and material, so a whole prop is one draw call. Plain library file.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
const _m3 = new THREE.Matrix3();

/** Linear RGB of an sRGB hex. */
export function lin(hex, k = 1) { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }

/** Repeatable random numbers. */
export function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.mat = []; this.ext = []; this.idx = []; this.xf = null; }

  /** All following shapes are moved by this matrix (null = none). */
  place(m) { this.xf = m; return this; }

  vert(p, n, col, mat, ext) {
    let x = p.x, y = p.y, z = p.z, nx = n.x, ny = n.y, nz = n.z;
    if (this.xf) {
      _a.set(x, y, z).applyMatrix4(this.xf); x = _a.x; y = _a.y; z = _a.z;
      _a.set(nx, ny, nz).applyMatrix3(_m3.getNormalMatrix(this.xf)).normalize(); nx = _a.x; ny = _a.y; nz = _a.z;
    }
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.col.push(col[0], col[1], col[2]);
    this.mat.push(mat[0], mat[1], mat[2] ?? 0, mat[3] ?? 0); this.ext.push(ext ? ext[0] : 0, ext ? ext[1] : 0, ext ? ext[2] : 0);
    return this.pos.length / 3 - 1;
  }

  /**
   * A surface patch. fn(u, v, out) writes a position for u,v in 0..1. Normals come from finite differences, so smooth inside
   * the patch and hard at its border. `out` picks the side: a function (pos) => outward direction, used to orient the normals.
   */
  grid(nu, nv, fn, { col, mat = [0.5, 0], outward, us = null, vs = null, colFn = null, matFn = null, extFn = null }) {
    const e = 1e-3, base = this.pos.length / 3, P = new THREE.Vector3(), O = new THREE.Vector3();
    let flip = 0;
    const first = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = us ? us[i] : i / nu, v = vs ? vs[j] : j / nv;
      fn(u, v, P);
      fn(Math.min(1, u + e), v, _a); fn(Math.max(0, u - e), v, _b); _a.sub(_b);
      fn(u, Math.min(1, v + e), _b); fn(u, Math.max(0, v - e), _c); _b.sub(_c);
      _n.crossVectors(_a, _b);
      const len = _n.length();
      O.set(0, 0, 0); if (outward) outward(P, O);
      if (len < 1e-14) _n.copy(O.lengthSq() > 0 ? O : _n.set(0, 1, 0)).normalize(); else _n.multiplyScalar(1 / len);
      if (outward && _n.dot(O) < 0) { _n.negate(); flip++; } else flip--;
      first.push(this.vert(P, _n, colFn ? colFn(u, v, P) : col, matFn ? matFn(u, v, P) : mat, extFn ? extFn(u, v, P) : null));
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * w + i, b = a + 1, c = a + w, d = c + 1;
      if (flip > 0) this.idx.push(a, c, b, b, c, d); else this.idx.push(a, b, c, b, d, c);
    }
    return this;
  }

  /** One flat triangle; `out` = a point the normal has to look away from. */
  tri(p0, p1, p2, away, col, mat) {
    _a.subVectors(p1, p0); _b.subVectors(p2, p0); const n = new THREE.Vector3().crossVectors(_a, _b).normalize();
    const mid = new THREE.Vector3().add(p0).add(p1).add(p2).multiplyScalar(1 / 3).sub(away);
    const f = n.dot(mid) < 0; if (f) n.negate();
    const i0 = this.vert(p0, n, col, mat), i1 = this.vert(p1, n, col, mat), i2 = this.vert(p2, n, col, mat);
    if (f) this.idx.push(i0, i2, i1); else this.idx.push(i0, i1, i2);
  }

  /** Turned shape around Y from a profile [[r, y], ...]; each profile segment has hard edges unless smooth. sx/sz squash it. */
  lathe(profile, seg, { col, mat, sx = 1, sz = 1, smooth = false, facet = false, colFn = null }) {
    const ring = (r, y, a, o) => o.set(Math.cos(a) * r * sx, y, Math.sin(a) * r * sz);
    const outward = (p, o) => o.set(p.x, 0, p.z);
    if (smooth) {
      const n = profile.length - 1;
      return this.grid(seg, n * 3, (u, v, o) => {
        const f = v * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, s = t * t * (3 - 2 * t) * 0.5 + t * 0.5;
        ring(profile[i][0] + (profile[i + 1][0] - profile[i][0]) * s, profile[i][1] + (profile[i + 1][1] - profile[i][1]) * t, u * Math.PI * 2, o);
      }, { col, mat, outward, colFn });
    }
    const cy = (profile[0][1] + profile[profile.length - 1][1]) / 2;
    for (let k = 0; k < profile.length - 1; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      const flat = Math.abs(y1 - y0) < 1e-6;
      const out = flat ? (p, o) => o.set(0, (r0 > r1) === (profile[0][1] < profile[profile.length - 1][1]) ? 1 : -1, 0) : outward;
      if (facet) {
        for (let s = 0; s < seg; s++) {
          const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
          const A = new THREE.Vector3(), B = new THREE.Vector3();
          this.grid(1, 1, (u, v, o) => { const r = r0 + (r1 - r0) * v, y = y0 + (y1 - y0) * v; ring(r, y, a0, A); ring(r, y, a1, B); o.lerpVectors(A, B, u); }, { col, mat, outward: out, colFn });
        }
      } else this.grid(seg, 1, (u, v, o) => ring(r0 + (r1 - r0) * v, y0 + (y1 - y0) * v, u * Math.PI * 2, o), { col, mat, outward: out, colFn });
    }
    void cy;
    return this;
  }

  /** A bar with a chamfered rectangular section along a curve. c(t,out) centre, h(t) = [half width, half height]; side/up = section axes. */
  bar(c, h, side, up, { n = 8, col, mat, chamfer = 0.3, caps = true, colFn = null }) {
    const k = 1 - chamfer, sec = [[1, -k], [1, k], [k, 1], [-k, 1], [-1, k], [-1, -k], [-k, -1], [k, -1]];
    const C = new THREE.Vector3(), at = (i, t, o) => { c(t, C); const [a, b] = h(t), s = sec[(i + 8) % 8]; return o.copy(C).addScaledVector(side, s[0] * a).addScaledVector(up, s[1] * b); };
    const A = new THREE.Vector3(), B = new THREE.Vector3(), M = new THREE.Vector3();
    for (let i = 0; i < 8; i++) this.grid(1, n, (u, v, o) => { at(i, v, A); at(i + 1, v, B); o.lerpVectors(A, B, u); },
      { col, mat, colFn, outward: (p, o) => { const s0 = sec[i], s1 = sec[(i + 1) % 8]; o.set(0, 0, 0).addScaledVector(side, s0[0] + s1[0]).addScaledVector(up, s0[1] + s1[1]); } });
    if (caps) for (const t of [0, 1]) {
      c(t, M); c(t ? 0.98 : 0.02, C); const away = C.clone(), mid = M.clone();
      for (let i = 0; i < 8; i++) this.tri(mid.clone(), at(i, t, A).clone(), at(i + 1, t, B).clone(), away, col, mat);
    }
    return this;
  }

  /** Round wire along a curve. */
  wire(c, r, { n = 16, seg = 6, col, mat, closed = false }) {
    const T = new THREE.Vector3(), N = new THREE.Vector3(), Bn = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
    const rf = typeof r === 'function' ? r : () => r;
    return this.grid(seg, n, (u, v, o) => {
      c(v, C); c(closed ? v + 0.01 : Math.min(1, v + 0.01), T); c(closed ? v - 0.01 : Math.max(0, v - 0.01), D); T.sub(D).normalize();
      N.set(0.123, 0.95, 0.287); if (Math.abs(N.dot(T)) > 0.9) N.set(1, 0.1, 0);
      Bn.crossVectors(T, N).normalize(); N.crossVectors(Bn, T);
      const a = u * Math.PI * 2, rr = rf(v); o.copy(C).addScaledVector(N, Math.cos(a) * rr).addScaledVector(Bn, Math.sin(a) * rr);
    }, { col, mat, outward: (p, o) => { let best = 0, bd = 1e9; for (let i = 0; i <= 24; i++) { c(i / 24, C); const d = C.distanceToSquared(p); if (d < bd) { bd = d; best = i / 24; } } c(best, C); o.subVectors(p, C); } });
  }

  sphere(cx, cy, cz, r, { col, mat, seg = 10, rings = 7 }) {
    return this.grid(seg, rings, (u, v, o) => { const a = u * Math.PI * 2, b = v * Math.PI; o.set(cx + Math.cos(a) * Math.sin(b) * r, cy + Math.cos(b) * r, cz + Math.sin(a) * Math.sin(b) * r); },
      { col, mat, outward: (p, o) => o.set(p.x - cx, p.y - cy, p.z - cz) });
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 4));
    g.setAttribute('aExt', new THREE.Float32BufferAttribute(this.ext, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
