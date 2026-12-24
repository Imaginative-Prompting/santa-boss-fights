// Shared helpers for the arena: seeded random, a small geometry builder, GPU-baked tiling textures.
import * as THREE from 'three';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// value noise for the terrain (cpu)
function h2(x, y) { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h2(xi, yi), h2(xi + 1, yi), fx), lerp(h2(xi, yi + 1), h2(xi + 1, yi + 1), fx), fy);
}
export function fbm(x, y, o = 4) { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); n += a; x = x * 2.03 + 11.3; y = y * 2.03 + 7.7; a *= 0.5; } return s / n; }

// ---------------------------------------------------------------------------
// Geometry builder: everything lands in one non-indexed buffer (pos, normal, colour, aux)
//   colour = albedo tint, aux.x = emissive amount, aux.y = "no snow" amount
// ---------------------------------------------------------------------------
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
const area2 = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a; };
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.x = []; this.col = [1, 1, 1]; this.aux = [0, 0]; this.m = new THREE.Matrix4(); this.stack = []; }
  color(r, g, b) { this.col = [r, g, b]; return this; }
  hex(h, k = 1) { const c = new THREE.Color(h); this.col = [c.r * k, c.g * k, c.b * k]; return this; }
  emit(e = 0, nosnow = this.aux[1]) { this.aux = [e, nosnow]; return this; }
  push() { this.stack.push(this.m.clone()); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  move(x, y, z) { this.m.multiply(new THREE.Matrix4().makeTranslation(x, y, z)); return this; }
  rotY(a) { this.m.multiply(new THREE.Matrix4().makeRotationY(a)); return this; }
  rotX(a) { this.m.multiply(new THREE.Matrix4().makeRotationX(a)); return this; }
  rotZ(a) { this.m.multiply(new THREE.Matrix4().makeRotationZ(a)); return this; }
  scale(x, y = x, z = x) { this.m.multiply(new THREE.Matrix4().makeScale(x, y, z)); return this; }
  tri(a, b, c, shade) {
    _a.set(a[0], a[1], a[2]).applyMatrix4(this.m); _b.set(b[0], b[1], b[2]).applyMatrix4(this.m); _c.set(c[0], c[1], c[2]).applyMatrix4(this.m);
    _n.copy(_b).sub(_a).cross(_c.clone().sub(_a)); const l = _n.length(); if (l < 1e-9) return this; _n.multiplyScalar(1 / l);
    const vs = [_a, _b, _c];
    for (let i = 0; i < 3; i++) {
      const v = vs[i], k = shade ? shade[i] : 1;
      this.p.push(v.x, v.y, v.z); this.n.push(_n.x, _n.y, _n.z);
      this.c.push(this.col[0] * k, this.col[1] * k, this.col[2] * k); this.x.push(this.aux[0], this.aux[1]);
    }
    return this;
  }
  quad(a, b, c, d, shade) { this.tri(a, b, c, shade && [shade[0], shade[1], shade[2]]); this.tri(a, c, d, shade && [shade[0], shade[2], shade[3]]); return this; }
  // box with its base centre at the current origin
  box(w, h, d, taper = 1, taperZ = taper) {
    const x = w / 2, z = d / 2, X = x * taper, Z = z * taperZ;
    const A = [-x, 0, z], B = [x, 0, z], C = [x, 0, -z], D = [-x, 0, -z], E = [-X, h, Z], F = [X, h, Z], G = [X, h, -Z], H = [-X, h, -Z];
    this.quad(A, B, F, E); this.quad(B, C, G, F); this.quad(C, D, H, G); this.quad(D, A, E, H); this.quad(E, F, G, H); this.quad(D, C, B, A);
    return this;
  }
  // n-sided prism / cone, base at origin
  cyl(r0, r1, h, n = 8, caps = true, rot = 0) {
    for (let i = 0; i < n; i++) {
      const a = rot + i / n * Math.PI * 2, b = rot + (i + 1) / n * Math.PI * 2;
      const ca = Math.sin(a), sa = Math.cos(a), cb = Math.sin(b), sb = Math.cos(b);
      if (r1 > 1e-4) this.quad([ca * r0, 0, sa * r0], [cb * r0, 0, sb * r0], [cb * r1, h, sb * r1], [ca * r1, h, sa * r1]);
      else this.tri([ca * r0, 0, sa * r0], [cb * r0, 0, sb * r0], [0, h, 0]);
      if (caps && r1 > 1e-4) this.tri([0, h, 0], [ca * r1, h, sa * r1], [cb * r1, h, sb * r1]);
      if (caps) this.tri([0, 0, 0], [cb * r0, 0, sb * r0], [ca * r0, 0, sa * r0]);
    }
    return this;
  }
  // extrude a closed 2D outline (ccw, xy plane) along z: front at +d/2
  extrude(pts, d, front = true, back = true) {
    if (area2(pts) < 0) pts = pts.slice().reverse();
    const z = d / 2, sh = pts.map(p => new THREE.Vector2(p[0], p[1])), f = THREE.ShapeUtils.triangulateShape(sh, []);
    for (const t of f) {
      if (front) this.tri([...pts[t[0]], z], [...pts[t[1]], z], [...pts[t[2]], z]);
      if (back) this.tri([...pts[t[2]], -z], [...pts[t[1]], -z], [...pts[t[0]], -z]);
    }
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.quad([...a, z], [...a, -z], [...b, -z], [...b, z]); }
    return this;
  }
  // band between two outlines with the same point count (an arch moulding), front face at z, depth d
  band(inner, outer, z, d, closed = false) {
    if (area2(inner) < 0) { inner = inner.slice().reverse(); outer = outer.slice().reverse(); }
    const n = inner.length, m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % n, a = inner[i], b = inner[j], A = outer[i], B = outer[j];
      this.quad([...a, z], [...A, z], [...B, z], [...b, z]);
      this.quad([...a, z - d], [...a, z], [...b, z], [...b, z - d]);
      this.quad([...A, z], [...A, z - d], [...B, z - d], [...B, z]);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(this.x, 2));
    g.computeBoundingSphere();
    return g;
  }
}
// pointed (gothic) arch outline, from the left foot over the tip to the right foot. w = full width, h = springing height
export function archPts(w, h, seg = 7, sharp = 1.0) {
  const r = w * sharp, half = w / 2, pts = [[-half, 0], [-half, h]];
  const cx = half - (w - r) - half + half; // centre of the left arc sits at the right springing point (equilateral when sharp = 1)
  const cL = -half + r, end = Math.acos((cL) / r); // angle where x = 0
  for (let i = 1; i <= seg; i++) { const a = end * i / seg; pts.push([cL - r * Math.cos(a), h + r * Math.sin(a)]); }
  for (let i = seg - 1; i >= 1; i--) { const a = end * i / seg; pts.push([-(cL - r * Math.cos(a)), h + r * Math.sin(a)]); }
  pts.push([half, h], [half, 0]);
  return pts;
}
export function circlePts(r, n, cx = 0, cy = 0) { const p = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; }

// smooth normals for a non-indexed geometry, merging corners closer than eps (for trees, drifts, rocks)
export function smoothNormals(g, eps = 1e-3) {
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  const key = i => Math.round(p.getX(i) / eps) + '_' + Math.round(p.getY(i) / eps) + '_' + Math.round(p.getZ(i) / eps);
  for (let i = 0; i < p.count; i++) { const k = key(i); const v = map.get(k) || [0, 0, 0]; v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); map.set(k, v); }
  for (let i = 0; i < p.count; i++) { const v = map.get(key(i)), l = Math.hypot(v[0], v[1], v[2]) || 1; n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
  return g;
}

// ---------------------------------------------------------------------------
// GPU-baked tiling textures
// ---------------------------------------------------------------------------
export const GLSL_TILE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n * 17.3 + 3.1)); }
float tn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  vec2 a = mod(i, per), b = mod(i + 1., per);
  return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y); }
float tfbm(vec2 uv, float per, int oct){ float a = .5, s = 0., w = 0.; for (int i = 0; i < 8; i++){ if (i >= oct) break; s += a * tn(uv * per, per); w += a; per *= 2.; a *= .5; uv += .137; } return s / w; }
// distance to the nearest voronoi border (tiling)
vec3 tvor(vec2 uv, float per){ vec2 p = uv * per, i = floor(p), f = fract(p); vec2 mr = vec2(0.), mg = vec2(0.); float md = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(x, y), o = h22(mod(i + g, per)) * .86 + .07, r = g + o - f; float d = dot(r, r); if (d < md){ md = d; mr = r; mg = g; } }
  float e = 8.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++){ vec2 g = mg + vec2(x, y), o = h22(mod(i + g, per)) * .86 + .07, r = g + o - f; if (dot(mr - r, mr - r) > 1e-5) e = min(e, dot(.5 * (mr + r), normalize(r - mr))); }
  return vec3(e, h21(mod(i + mg, per) + 7.7), sqrt(md)); }
`;
export function bakeTile(renderer, size, body, { aniso = 4, srgb = false } = {}) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
  });
  rt.texture.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    vertexShader: 'precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o; const float TX = 1. / ' + size.toFixed(1) + ';\n' + GLSL_TILE + body,
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(mesh);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); renderer.render(scene, new THREE.Camera()); renderer.setRenderTarget(prev);
  mat.dispose(); g.dispose();
  return rt.texture;
}
