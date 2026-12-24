// Shared look of the world: palette, snow-covered materials, and small helpers for building merged scenery.
//
//   import { PAL, snowy, paint, merge, bevelBox, jitter, place, addStatic, rng } from './lib.js'
//   const mat = snowy({ rough: 0.9 });                       // colour comes from the vertex colours
//   const g = merge([ paint(bevelBox(1, 2, 1), PAL.stone), place(paint(cone, PAL.iron), { y: 2 }) ]);
//   addStatic(G, g, mat);                                    // adds the mesh; its moon shadow is baked into the snow
//
// Every snowy() material shares ONE shader program, so using many of them costs no extra compile time.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PAL = {
  snow: 0xa9b8d0, snowDirty: 0x7d8ca6, ice: 0x5e7c9c,
  stone: 0x4b5468, stoneDark: 0x343b4c, wood: 0x2e2622, iron: 0x3a3e48, brass: 0xb5853a,
  driedRed: 0x5b2a28, driedRedDark: 0x4a1c1e, ivory: 0x9c9484, fir: 0x0e1f1a, wax: 0xe8d3a8, bone: 0x8f8876,
  candle: 0xffb45a, flame: 0xffd9a0, ember: 0xff6a1e, soot: 0x15110f, moon: 0xa9c1ff, fog: 0x1c2c4e,
};

/** Seeded random: const r = rng(7); r() -> 0..1, r(a, b) -> a..b */
export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0;
  return (a, b) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    t = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return a === undefined ? t : b === undefined ? t * a : a + t * (b - a);
  };
}

// ---------- one tiling noise texture for everything: r broad blotches, g middle detail, b ridges/cracks, a grain ----------
let noiseTex = null;
export function noiseTexture() {
  if (noiseTex) return noiseTex;
  const N = 256, out = new Uint8Array(N * N * 4), rand = rng(77);
  const layer = (p) => {
    const g = new Float32Array(p * p).map(() => rand());
    return (x, y) => {
      const fx = (x / N) * p, fy = (y / N) * p, x0 = Math.floor(fx), y0 = Math.floor(fy);
      let u = fx - x0, v = fy - y0; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const x1 = (x0 + 1) % p, y1 = (y0 + 1) % p, a = g[y0 * p + x0], b = g[y0 * p + x1], c = g[y1 * p + x0], d = g[y1 * p + x1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
  };
  const fbm = (ps, f = (n) => n) => { const l = ps.map(layer); return (x, y) => { let s = 0, w = 1, t = 0; for (const k of l) { s += f(k(x, y)) * w; t += w; w *= 0.55; } return s / t; }; };
  const chans = [fbm([4, 8, 16, 32]), fbm([16, 32, 64, 128]), fbm([6, 12, 24, 48], (n) => 1 - Math.abs(2 * n - 1)), fbm([128, 256])];
  chans.forEach((f, c) => {
    const v = new Float32Array(N * N); let lo = 9, hi = -9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const n = f(x, y); v[y * N + x] = n; if (n < lo) lo = n; if (n > hi) hi = n; }
    for (let i = 0; i < v.length; i++) out[i * 4 + c] = ((v[i] - lo) / (hi - lo)) * 255;
  });
  noiseTex = new THREE.DataTexture(out, N, N, THREE.RGBAFormat);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true;
  return noiseTex;
}

/** GLSL: needs `uniform sampler2D uLnNoise`. lnTri = noise from three sides, lnBump = height (metres) -> view-space normal. */
export const SURFACE_GLSL = /* glsl */`
vec4 lnTri(vec3 p, vec3 n) {
  vec3 w = n * n; w *= w; w /= (w.x + w.y + w.z + 1e-4);
  return texture2D(uLnNoise, p.zy) * w.x + texture2D(uLnNoise, p.xz) * w.y + texture2D(uLnNoise, p.xy) * w.z;
}
vec3 lnBump(vec3 pos, vec3 N, float h) {
  vec3 dx = dFdx(pos), dy = dFdy(pos), r1 = cross(dy, N), r2 = cross(N, dx);
  float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * N - g);
}`;

const sharedUniforms = { uLnNoise: { value: null }, uLnSnow: { value: new THREE.Color(PAL.snow) } };

/**
 * A MeshStandardMaterial that looks weathered and carries snow on everything that faces up.
 *  snow 0..1 amount, snowLo/snowHi slope where it starts/is full (normal.y), foot 0..1 snow drifted up at the ground,
 *  ground = height of the snow it stands in (for foot), bump metres of surface relief, blotch 0..1 value change, scale > 1 = finer pattern, crack 0..1 dark lines.
 * All other options go to MeshStandardMaterial. Works with vertex colours, InstancedMesh and instanceColor.
 */
export function snowy(o = {}) {
  const { snow = 1, snowLo = 0.35, snowHi = 0.75, foot = 0.6, bump = 0.03, blotch = 0.3, scale = 1, crack = 0.35, ground = 0,
    color = 0xffffff, rough = 0.9, metal = 0, vertexColors = true, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, vertexColors, ...rest });
  const u = {
    uLnS: { value: new THREE.Vector4(snow, snowLo, snowHi, foot) },
    uLnF: { value: new THREE.Vector4(bump, blotch, scale / 6, crack) },
    uLnG: { value: ground },
  };
  m.userData.snowy = u;                                     // u.uLnS.value.x = snow amount, may be changed at any time
  m.onBeforeCompile = (s) => {
    sharedUniforms.uLnNoise.value = noiseTexture();
    Object.assign(s.uniforms, sharedUniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLnW; varying vec3 vLnN;')
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
        { vec4 q = vec4(transformed, 1.0); vec3 k = objectNormal;
          #ifdef USE_INSTANCING
            q = instanceMatrix * q; k = mat3(instanceMatrix) * k;
          #endif
          vLnW = (modelMatrix * q).xyz; vLnN = mat3(modelMatrix) * k; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLnW; varying vec3 vLnN;
        uniform sampler2D uLnNoise; uniform vec3 uLnSnow; uniform vec4 uLnS; uniform vec4 uLnF; uniform float uLnG;${SURFACE_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        vec3 lnN = normalize(vLnN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec4 lnT = lnTri(vLnW * uLnF.z, lnN);
        diffuseColor.rgb *= 1.0 + (lnT.r - 0.5) * 2.0 * uLnF.y + (lnT.g - 0.5) * uLnF.y;
        diffuseColor.rgb *= 1.0 - uLnF.w * smoothstep(0.80, 0.97, lnT.b);
        float lnSn = smoothstep(uLnS.y, uLnS.z, lnN.y + (lnT.r - 0.5) * 0.35 + (lnT.g - 0.5) * 0.3) * uLnS.x;
        lnSn = max(lnSn, uLnS.w * uLnS.x * smoothstep(0.5, 0.0, vLnW.y - uLnG - lnT.r * 0.55));
        diffuseColor.rgb = mix(diffuseColor.rgb, uLnSnow * (0.92 + 0.16 * lnT.g), lnSn);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(clamp(roughnessFactor + (lnT.g - 0.5) * 0.35, 0.05, 1.0), 0.85, lnSn);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - lnSn;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = lnBump(-vViewPosition, normal, mix((lnT.g * 0.6 + lnT.r * 0.7 - smoothstep(0.80, 0.97, lnT.b) * 0.5 * uLnF.w) * uLnF.x, lnT.r * 0.05 + lnT.a * 0.004, lnSn) + lnSn * 0.03);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - lnSn;');
  };
  m.customProgramCacheKey = () => 'ln-snowy';
  return m;
}

// ---------- geometry ----------
/** Give a geometry a vertex colour: a hex, or (x, y, z, nx, ny, nz) => hex | THREE.Color */
const tmpC = new THREE.Color();
export function paint(geo, color) {
  const p = geo.attributes.position, n = geo.attributes.normal, a = new Float32Array(p.count * 3);
  const f = typeof color === 'function' ? color : null;
  if (!f) tmpC.set(color);
  for (let i = 0; i < p.count; i++) {
    const c = f ? f(p.getX(i), p.getY(i), p.getZ(i), n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0) : tmpC;
    const k = c && c.isColor ? c : tmpC.set(c);
    a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

/** Move/turn/scale a geometry (baked). s = number or [x, y, z] */
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
export function matrix({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = {}, out = new THREE.Matrix4()) {
  Q.setFromEuler(E.set(rx, ry, rz, 'YXZ'));
  Array.isArray(s) ? S.set(s[0], s[1], s[2]) : S.setScalar(s);
  return out.compose(P.set(x, y, z), Q, S);
}
export const place = (geo, t) => geo.applyMatrix4(matrix(t, M));

/** Merge anything: indexed or not, with or without uv/colour. Keeps position, normal, colour (and uv if every part has it). */
export function merge(list, { uv = false } = {}) {
  const keep = new Set(['position', 'normal', 'color', ...(uv ? ['uv'] : [])]);
  const parts = list.flat(9).filter(Boolean).map((g) => {
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.color) paint(g, 0xffffff);
    for (const k of Object.keys(g.attributes)) if (!keep.has(k)) g.deleteAttribute(k);
    g.morphAttributes = {};
    if (!g.index) { const n = g.attributes.position.count, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
    return g;
  });
  const out = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  out.computeBoundingSphere();
  return out;
}

/** Push the vertices around with smooth noise so that nothing is perfectly straight. Same place = same push, no cracks. */
export function jitter(geo, amount = 0.03, freq = 1.3, seed = 0) {
  const p = geo.attributes.position, k = freq * 2.1;
  const h = (x, y, z, o) => Math.sin(x * k + o + 1.7 * Math.sin(y * k * 0.7 + o * 2.3 + seed)) * Math.cos(z * k * 0.9 - o * 1.7 + Math.sin(x * k * 0.6 + seed));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x + h(x, y, z, 0.3) * amount, y + h(y, z, x, 2.1) * amount * 0.6, z + h(z, x, y, 4.4) * amount);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A box with chamfered edges, standing on y = 0. Hard-edged normals, 44 triangles. */
export function bevelBox(w = 1, h = 1, d = 1, b = 0.05) {
  const s = new THREE.Shape(), x = w / 2 - b, z = d / 2 - b;
  s.moveTo(-x, -z - b); s.lineTo(x, -z - b); s.lineTo(x + b, -z); s.lineTo(x + b, z); s.lineTo(x, z + b); s.lineTo(-x, z + b); s.lineTo(-x - b, z); s.lineTo(-x - b, -z);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.999, bevelOffset: -b, bevelSegments: 1, steps: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, b, 0);
  g.deleteAttribute('uv');
  return g;
}

/** A turned shape (column, urn, bell, baluster): points [[radius, y], ...] from bottom to top. */
export const lathe = (pts, seg = 16) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg);

/** A tube through points [[x,y,z], ...]. */
export const tube = (pts, r = 0.1, seg = 24, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rad, false);

/**
 * Add scenery that never moves. Its long moon shadow is drawn into the snow once at load (free afterwards),
 * so leave castShadow off. Only things that move or break need castShadow = true.
 */
export function addStatic(G, geo, mat, { shadow = true, receive = true, name = '' } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name; m.receiveShadow = receive; m.castShadow = false;
  m.userData.staticShadow = shadow;
  m.matrixAutoUpdate = false; m.updateMatrix();
  G.scene.add(m);
  return m;
}
