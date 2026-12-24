// @module key=projectiles order=46
// Everything Saint Nicholas throws: gift bombs, glass ornaments, the tree-top star.
// The one rule of this file: whatever he gives you, you can give back.
//   gift    lands, burns its fuse, goes off. Any sword swing (or a deflect) sends it home. He may hit it back: a rally.
//   coal    phase 2. Black paper, red seams. Cannot be hit, bursts into a patch of fire.
//   bauble  rises on a bell note, flies on the same rhythm. Roll it, or deflect it back at him.
//   star    out and home again, two dodges. Deflect it on its way home and he catches it with his chest.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { settings } from '../settings.js';

const MAX_GIFTS = 14, MAX_BAUBLES = 12, MAX_MARKS = 24, MAX_CARDS = 48;
const GRAVITY = 19;
const GOLD = new THREE.Color(0xffd27a), RED = new THREE.Color(0xff2a18), EMBER = new THREE.Color(0xff6a1e);
// wrapping papers: dried, frosted, never brighter than his coat
const PAPERS = [0x5b2a28, 0x2c3d58, 0x24382f, 0x6a5a3c, 0x4a1c1e, 0x39405a].map((h) => new THREE.Color(h));

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), s1 = new THREE.Vector3();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- geometry

/** One piece of a merged mesh: flat colour + a part number the shader reads. */
function piece(geo, part, hex, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (matrix) g.applyMatrix4(matrix);
  const n = g.attributes.position.count, c = new THREE.Color(hex);
  const col = new Float32Array(n * 3), num = new Float32Array(n);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; num[i] = part; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', g.attributes.position);
  out.setAttribute('normal', g.attributes.normal);
  out.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aPart', new THREE.BufferAttribute(num, 1));
  return out;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

/** A satin strip along a curve, visible from both sides. */
function strip(curve, width, steps = 14) {
  const pos = [], nor = [];
  const a = [], n = [];
  for (let i = 0; i <= steps; i++) {
    const p = curve(i / steps), d = curve(Math.min(1, i / steps + 0.01)), b = curve(Math.max(0, i / steps - 0.01));
    const tx = d[0] - b[0], ty = d[1] - b[1], l = Math.hypot(tx, ty) || 1;
    a.push([p, width(i / steps)]); n.push([-ty / l, tx / l]);
  }
  const put = (i, side, flip) => {
    const [p, w] = a[i];
    pos.push(p[0], p[1], side * w); nor.push(n[i][0] * flip, n[i][1] * flip, 0);
  };
  for (let i = 0; i < steps; i++) {
    put(i, -1, 1); put(i, 1, 1); put(i + 1, 1, 1); put(i, -1, 1); put(i + 1, 1, 1); put(i + 1, -1, 1);
    put(i, -1, -1); put(i + 1, 1, -1); put(i, 1, -1); put(i, -1, -1); put(i + 1, -1, -1); put(i + 1, 1, -1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

function giftGeometry() {
  const satin = 0xb89a5e, dark = 0x8d7240, all = [];
  all.push(piece(new RoundedBoxGeometry(0.94, 0.78, 0.94, 2, 0.05), 0, 0xffffff, at(0, -0.1, 0)));
  all.push(piece(new RoundedBoxGeometry(1.04, 0.22, 1.04, 2, 0.045), 0, 0xd8d8d8, at(0, 0.33, 0)));
  for (const ry of [0, Math.PI / 2]) {
    all.push(piece(new RoundedBoxGeometry(0.17, 0.8, 0.975, 1, 0.02), 1, dark, at(0, -0.1, 0, 0, ry)));
    all.push(piece(new RoundedBoxGeometry(0.185, 0.245, 1.075, 1, 0.02), 1, satin, at(0, 0.332, 0, 0, ry)));
  }
  // the bow: four loops that lean out of the knot, two tails with a cut end
  const loop = (len, high) => (u) => [len * (1 - Math.cos(u * Math.PI * 2)) / 2, high * Math.sin(u * Math.PI * 2) * 0.5 + len * 0.42 * Math.sin(u * Math.PI)];
  const pinch = (w) => (u) => w * (0.35 + 0.65 * Math.sin(u * Math.PI));
  for (const [ry, len] of [[0.35, 0.44], [0.35 + Math.PI, 0.44], [1.95, 0.34], [1.95 + Math.PI, 0.34]]) {
    all.push(piece(strip(loop(len, 0.24), pinch(0.085)), 1, satin, at(0, 0.47, 0, 0, ry)));
  }
  for (const ry of [-0.55, 2.3]) {
    all.push(piece(strip((u) => [u * 0.56, 0.05 * Math.sin(u * 7) - 0.06 * u], (u) => 0.06 + 0.015 * u, 10), 1, dark, at(0, 0.48, 0, 0, ry)));
  }
  all.push(piece(new THREE.SphereGeometry(0.075, 10, 8).scale(1, 0.8, 1), 1, satin, at(0, 0.5, 0)));
  // name tag. He writes them himself.
  all.push(piece(new RoundedBoxGeometry(0.3, 0.012, 0.17, 1, 0.005), 2, 0xd8c7a0, at(0.33, 0.27, 0.56, 1.25, 0.12, 0.2)));
  // the fuse, and the spark on it
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0.03, 0.66, 0.02), new THREE.Vector3(-0.03, 0.76, 0.05), new THREE.Vector3(0.04, 0.88, 0.02)]);
  all.push(piece(new THREE.TubeGeometry(curve, 10, 0.016, 5), 2, 0x3a3128));
  all.push(piece(new THREE.SphereGeometry(0.045, 8, 6), 3, 0xffd9a0, at(0.04, 0.89, 0.02)));
  return mergeGeometries(all);
}

function baubleGeometry() {
  const all = [];
  all.push(piece(new THREE.SphereGeometry(1, 30, 22), 0, 0xffffff));
  all.push(piece(new THREE.CylinderGeometry(0.2, 0.26, 0.2, 14), 1, 0xb5853a, at(0, 1.04, 0)));
  all.push(piece(new THREE.TorusGeometry(0.13, 0.028, 6, 16), 1, 0xb5853a, at(0, 1.25, 0)));
  // a spire below, like the old blown-glass ones
  all.push(piece(new THREE.ConeGeometry(0.2, 0.75, 12), 0, 0xffffff, at(0, -1.25, 0, Math.PI)));
  return mergeGeometries(all);
}

/** Eight rays, each with a ridge down the middle and an edge like a blade: every face turns the light at another moment. */
function starGeometry() {
  const at16 = (i) => { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.33 : (i % 4 ? 0.82 : 1.3); return [Math.sin(a) * r, 0, Math.cos(a) * r]; };
  const p = [];
  for (let i = 0; i < 16; i++) {
    const a = at16(i), b = at16(i + 1);
    p.push(0, 0.24, 0, ...a, ...b, 0, -0.24, 0, ...b, ...a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  g.computeVertexNormals();
  const all = [piece(g, 0, 0xc8923e)];
  all.push(piece(new THREE.SphereGeometry(0.2, 14, 10).scale(1, 1.25, 1), 3, 0xffd9a0));
  all.push(piece(new THREE.TorusGeometry(0.36, 0.035, 6, 28), 1, 0x8a6430, at(0, 0.09, 0, Math.PI / 2)));
  all.push(piece(new THREE.TorusGeometry(0.36, 0.035, 6, 28), 1, 0x8a6430, at(0, -0.09, 0, Math.PI / 2)));
  return mergeGeometries(all);
}

// ---------------------------------------------------------------- materials

const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`;
const VEINS = /* glsl */`
float veins(vec2 x){ vec2 n = floor(x), f = fract(x); float d1 = 8., d2 = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 q = g + vec2(h21(n + g), h21(n + g + 17.3)) - f; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return sqrt(d2) - sqrt(d1); }`;

/** Standard material plus per-instance state. iFx = (heat, swell/flash, seed, coal/returned). */
function objectMaterial(kind, options) {
  const mat = new THREE.MeshStandardMaterial(options);
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aCol; attribute float aPart; attribute vec4 iFx; attribute vec3 iPaper;
        varying vec3 vC; varying float vPart; varying vec4 vFx; varying vec3 vPaper; varying vec3 vObj; varying vec3 vON;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vC = aCol; vPart = aPart; vFx = iFx; vPaper = iPaper; vObj = position; vON = normal;
        ${kind === 'gift' ? 'transformed *= 1.0 + iFx.y * 0.2;' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vC; varying float vPart; varying vec4 vFx; varying vec3 vPaper; varying vec3 vObj; varying vec3 vON; ${NOISE}`)
      .replace('#include <color_fragment>', kind === 'gift' ? /* glsl */`
        diffuseColor.rgb = vC;
        float coal = vFx.w;
        vec3 an = abs(vON);
        vec2 pp = an.y > .6 ? vObj.xz : (an.x > .6 ? vObj.zy : vObj.xy);
        float grain = vn(pp * 9. + vFx.z * 31.);
        if (vPart < .5) {
          float s = fract(vFx.z * 7.31), pat;
          vec2 c = fract(pp * 5.) - .5;
          if (s < .34) pat = smoothstep(.42, .5, abs(fract((pp.x + pp.y) * 3.4) - .5) * 1.6);
          else if (s < .67) pat = 1. - smoothstep(.1, .16, min(max(abs(c.x)*.35 + abs(c.y), 0.), abs(c.x) + abs(c.y)*.35));
          else pat = smoothstep(.02, .07, abs(abs(c.x) + abs(c.y) - .36)) * .55 + .2;
          vec3 paper = vPaper * vC * mix(1.15, 3.0, pat) * (.78 + .44 * grain);
          diffuseColor.rgb = mix(paper, vec3(.012, .010, .010) * (1. + grain), coal);
        }
        if (vPart > .5 && vPart < 1.5) diffuseColor.rgb = mix(vC * (.75 + .5 * grain), vec3(.05, .035, .03), coal);
        // frost and snow settle on what points up
        float up = smoothstep(.55, .95, vON.y) * smoothstep(.35, .8, vn(pp * 5. + 7. + vFx.z * 17.));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.40, .48, .62), up * .7 * (1. - vFx.x) * (1. - coal));`
        : kind === 'bauble' ? /* glsl */`
        diffuseColor.rgb = vC;
        float lat = vObj.y, lon = atan(vObj.z, vObj.x);
        if (vPart < .5) {
          float flute = .5 + .5 * cos(lon * 14.);
          float band = smoothstep(.30, .27, abs(lat)) ;
          float lace = step(.5, fract(lon * 14. / 6.2831 + step(.0, lat) * .5)) * band;
          vec3 glass = vPaper * mix(.75, 1.25, flute);
          diffuseColor.rgb = mix(glass, vec3(.75, .70, .58), lace * .75 + band * .1);
        }` : `diffuseColor.rgb = vC;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float heat = vFx.x, flash = vFx.y;
          vec3 V = normalize(vViewPosition);
          float fres = pow(1. - clamp(dot(normalize(normal), V), 0., 1.), 3.);
          ${kind === 'gift' ? /* glsl */`
          vec3 hot = mix(vec3(1., .62, .22), vec3(1., .16, .05), vFx.w);
          float seam = exp(-pow(abs((vObj.y - .215) * 13.), 2.));
          vec2 q = abs(vON.y) > .6 ? vObj.xz : (abs(vON.x) > .6 ? vObj.zy : vObj.xy);
          float n = abs(vn(q * 4.5 + vFx.z * 9.) - .5);
          float crack = smoothstep(.055, .0, n) * step(vPart, .5);
          totalEmissiveRadiance += diffuseColor.rgb * mix(.55, .1, vFx.w);
          totalEmissiveRadiance += hot * seam * (.15 + heat * 2.6) * step(.02, heat);
          totalEmissiveRadiance += hot * crack * (vFx.w * (.7 + heat * 3.) + heat * heat * 3.);
          if (vPart > .5 && vPart < 1.5) totalEmissiveRadiance += hot * (.20 + heat * heat * 1.2) * (.6 + .4 * abs(normal.z));
          if (vPart > 2.5) totalEmissiveRadiance += vec3(1., .72, .36) * (heat > .01 ? 9. : 0.);
          totalEmissiveRadiance += hot * flash * 1.6 + vec3(.75, .82, 1.) * fres * .16;` : ''}
          ${kind === 'bauble' ? /* glsl */`
          vec3 glow = mix(vec3(1., .56, .17), vec3(1., .78, .42), flash);
          float core = pow(clamp(dot(normalize(normal), V), 0., 1.), 5.);
          totalEmissiveRadiance += glow * (core * 1.1 + .12 + fres * 1.5) * heat * (vPart < .5 ? 1. : .3) + glow * flash * (.35 + .9 * core + .5 * fres);` : ''}
          ${kind === 'star' ? /* glsl */`
          vec3 glow = mix(vec3(1., .55, .18), vec3(1., .88, .6), flash);
          float rr = length(vObj.xz), face = .5 + .5 * dot(normalize(normal), vec3(.38, .72, .58));
          float edge = (1. - smoothstep(.0, .035, abs(vObj.y))) * smoothstep(.3, .6, rr) * step(vPart, .5);      // the blade, still hot
          float tip = smoothstep(.5, 1.3, rr);
          totalEmissiveRadiance += glow * (heat * (.07 + .62 * face * face + edge * 1.7 + tip * tip * .5) + (vPart > 2.5 ? 3.2 : 0.) + flash * (.12 + .75 * face * face + edge * 1.3));` : ''}
        }`);
  };
  mat.customProgramCacheKey = () => 'thrown-' + kind;
  return mat;
}

/** Light in the snow: cracks that reach their full size exactly when it goes off. iA = (x, y, z, radius), iB = (grow, alpha, kind, seed). */
function markMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec4 iA; attribute vec4 iB; attribute vec3 iC;
      varying vec2 vP; varying vec4 vB; varying vec3 vCol; varying float vR;
      void main(){
        vP = position.xz; vB = iB; vCol = iC; vR = iA.w;
        vec4 mv = viewMatrix * vec4(iA.xyz + vec3(position.x, 0., position.z) * iA.w * 1.08, 1.);
        gl_Position = projectionMatrix * mv;
        // drawn a little nearer than it is, so soft snow does not swallow it
        vec4 near = projectionMatrix * vec4(mv.xyz * (1. - min(.5, .45 / max(.5, -mv.z))), 1.);
        gl_Position.z = near.z / near.w * gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec2 vP; varying vec4 vB; varying vec3 vCol; varying float vR; ${NOISE} ${VEINS}
      void main(){
        vec2 p = vP * 1.08; float r = length(p), grow = vB.x, a = vB.y, kind = vB.z, seed = vB.w;
        if (r > 1.06) discard;
        vec4 o = vec4(0.);
        float n = vn(p * 5. + seed * 40.);
        if (kind < .5) {                               // warning: the snow splits, light comes from below
          vec2 m = p * vR; float ang = atan(p.y, p.x) / 6.28318, cells = 7.;
          float a1 = ang * cells + seed * 7. + (vn(m * 1.15 + seed * 30.) - .5) * .95 + (vn(m * 4.1 + seed * 11.) - .5) * .22;
          float id = mod(floor(a1), cells), f = abs(fract(a1) - .5);
          float dist = f * r * vR * 6.28318 / cells;                         // metres to the middle of the nearest crack
          float len = .74 + .26 * h21(vec2(id, floor(seed * 91.)));          // each one ends somewhere else
          float w = .034 * (1. - .7 * r) + .004;
          float line = smoothstep(w, w * .3, dist) * (1. - smoothstep(len - .05, len, r));
          float twig = smoothstep(.055, .0, veins(m * 1.7 + seed * 20.)) * smoothstep(.62, .08, dist) * .5;
          float inside = 1. - smoothstep(grow - .07, grow, r);
          float front = exp(-pow(abs((r - grow) * 12.), 2.));
          float rim = smoothstep(.014, .0, abs(r - .982)) * smoothstep(.56, .74, vn(vec2(ang * 40., seed * 8.))) * grow * .5;
          float late = 1. + .7 * smoothstep(.7, .95, grow) * (.5 + .5 * sin(uTime * 34.));
          float glow = exp(-dist * 7.5) * .085 * (1. - r * .6);
          float lit = ((line + twig) * (.62 + front * 1.5) + glow) * inside * late + rim;
          o.rgb = vCol * vCol * lit * 2.1; o.a = (1. - smoothstep(.0, .95, r)) * .26 * grow;
        } else if (kind < 1.5) {                       // fire on the ground
          vec2 q = p * vR;
          float f = vn(q * 2.3 + vec2(0., -uTime * 1.3)) * .6 + vn(q * 5.1 + vec2(uTime * .7, -uTime * 2.1)) * .4;
          float edge = 1. - smoothstep(.45, 1., r + (n - .5) * .5);
          float hot = smoothstep(.42, .78, f + edge * .28) * edge;
          o.rgb = mix(vec3(.9, .16, .03), vec3(1., .72, .32), smoothstep(.4, 1., hot)) * hot * 2.4;
          o.a = edge * .82;
        } else {                                       // scorched snow, slowly snowed in again
          float edge = 1. - smoothstep(.25, 1., r + (n - .5) * .55);
          o.rgb = vec3(.012, .013, .018) * edge; o.a = edge * .72;
          o.rgb += vec3(1., .30, .06) * smoothstep(.62, .8, vn(p * 11. + seed * 7.)) * edge * grow * 1.6;
        }
        gl_FragColor = o * a;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Soft additive cards: halos, comet tails, the spark on a fuse, the flash. iA = (x, y, z, size), iD = tail in metres, iC = colour * strength. */
function cardMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 iA; attribute vec3 iD; attribute vec4 iC; varying vec2 vP; varying vec4 vC; varying float vL;
      void main(){
        vP = position.xy; vC = iC;
        vec4 mv = viewMatrix * vec4(iA.xyz, 1.);
        vec3 t = (viewMatrix * vec4(iD, 0.)).xyz; float len = length(t.xy); vL = len / iA.w;
        vec2 d = len > .001 ? t.xy / len : vec2(0., 1.), s = vec2(-d.y, d.x);
        float back = position.y < 0. ? 1. : 0.;
        mv.xy += s * position.x * iA.w + d * position.y * iA.w - d * back * len;
        mv.z += iA.w * .5;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vP; varying vec4 vC; varying float vL;
      void main(){
        float r = length(vP); if (r > 1.) discard;
        float g = pow(max(1. - r, 0.), 2.2);
        float core = exp(-r * r * 26.);
        float rays = vC.w * (exp(-abs(vP.x) * 34.) + exp(-abs(vP.y) * 34.)) * pow(max(1. - r, 0.), 1.5);
        gl_FragColor = vec4(vC.rgb * (g * .55 + core * 1.6 + rays), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function instanced(geo, mat, max, extra) {
  const g = extra ? new THREE.InstancedBufferGeometry() : geo;
  if (extra) { g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.instanceCount = 0; }
  const data = {};
  for (const [name, size] of extra || [['iFx', 4], ['iPaper', 3]]) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
    a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); data[name] = a;
  }
  const mesh = extra ? new THREE.Mesh(g, mat) : new THREE.InstancedMesh(g, mat, max);
  if (!extra) { mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; }
  mesh.frustumCulled = false;
  mesh.userData.data = data;
  return mesh;
}

// ---------------------------------------------------------------- the module

export default function create(G) {
  const root = new THREE.Group();
  root.name = 'thrown';
  const giftMesh = instanced(giftGeometry(), objectMaterial('gift', { roughness: 0.62, metalness: 0.05 }), MAX_GIFTS);
  const baubleMesh = instanced(baubleGeometry(), objectMaterial('bauble', { roughness: 0.17, metalness: 0.85 }), MAX_BAUBLES);
  const starMesh = instanced(starGeometry(), objectMaterial('star', { roughness: 0.34, metalness: 1 }), 1);
  giftMesh.castShadow = true;
  const quad = new THREE.PlaneGeometry(2, 2);
  const marks = instanced(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), markMaterial(), MAX_MARKS, [['iA', 4], ['iB', 4], ['iC', 3]]);
  const cards = instanced(quad, cardMaterial(), MAX_CARDS, [['iA', 4], ['iD', 3], ['iC', 4]]);
  marks.renderOrder = 3; cards.renderOrder = 8;
  root.add(giftMesh, baubleMesh, starMesh, marks, cards);
  G.scene.add(root);

  const blank = () => ({
    on: false, kind: 'gift', state: 'fly', x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, w: 0.6, h: 0.5, t: 0, life: 0, fuse: 1.3, seed: 0, paper: 0, touched: false,
    flash: 0, mine: false, rally: 0, dmg: 22, tick: 0, mark: null, arrive: 0, answered: false, slot: 0, slots: 1, glow: 0, speed: 17, done: false,
    whirl: null, passed: false, told: false,
  });
  const gifts = Array.from({ length: MAX_GIFTS }, blank);
  const baubles = Array.from({ length: MAX_BAUBLES }, blank);
  const star = blank();
  const ground = Array.from({ length: MAX_MARKS }, () => ({ on: false, kind: 0, x: 0, y: 0, z: 0, r: 1, t: 0, dur: 1, seed: 0, c: GOLD, owner: null, tick: 0 }));
  const flashes = Array.from({ length: 8 }, () => ({ on: false, x: 0, y: 0, z: 0, t: 0, dur: 0.2, size: 1, c: GOLD }));
  const blasts = Array.from({ length: 10 }, () => ({ on: false, x: 0, y: 0, z: 0, t: 0, r: 3, dmg: 20, mine: false, hitP: false, hitB: false, coal: false, rally: 0 }));

  let swing = 0;               // the player's blade is dangerous for this much longer
  let returns = 0;             // how many presents came back in this fight. He learns from it.
  let clock = 0;

  // ---- small helpers
  const floor = (x, z) => (G.snow?.height?.(x, z) ?? G.snow?.heightAt?.(x, z) ?? 0);
  const free = (pool) => pool.find((o) => !o.on) || null;
  const player = () => G.player, boss = () => G.boss;
  /** The first of these sounds that exists. */
  function sound(names, pos, gain = 1, rate = 1) {
    const a = G.audio; if (!a?.play) return null;
    for (const n of names) if (!a.has || a.has(n)) return a.play(n, { pos: pos ? { x: pos.x, y: pos.y, z: pos.z } : undefined, gain, rate });
    return null;
  }
  const burst = (kind, x, y, z, o) => G.fx?.burst?.(kind, v3.set(x, y, z), o);
  function mark(kind, x, z, r, dur, color, owner) {
    const m = free(ground); if (!m) return null;
    m.on = true; m.kind = kind; m.x = x; m.z = z; m.y = floor(x, z) + 0.05; m.r = r; m.t = 0; m.dur = dur; m.c = color; m.seed = G.rand ? G.rand(0, 1) : 0.4; m.owner = owner || null; m.tick = 0; m.quiet = false;
    return m;
  }
  function flash(x, y, z, size, dur, c) {
    const f = free(flashes); if (!f) return;
    f.on = true; f.x = x; f.y = y; f.z = z; f.size = size; f.dur = dur; f.c = c; f.t = 0;
  }
  const rnd = (a, b) => (G.rand ? G.rand(a, b) : (a + b) / 2);
  const chest = (out) => {
    const b = boss();
    if (b?.lockPoint) return out.copy(b.lockPoint);
    return out.set(b?.pos?.x ?? 0, 2.7, b?.pos?.z ?? -8);
  };
  const facing = (x, z) => { const p = player(), dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz) || 1; return (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / d; };

  // ---- gifts
  /** Lob a present so that it lands at (to.x, to.z) after `time` seconds. */
  function throwGift({ from, to, time = 0.95, fuse = 1.3, coal = false, dmg = 20, radius = 3, held = null }) {
    if (!(Number.isFinite(to.x + to.z + from.x + from.y + from.z) && time > 0)) return null;
    const g = held && held.on && held.state === 'held' ? held : free(gifts); if (!g) return null;
    const s = rnd(0.95, 1.2);
    Object.assign(g, { on: true, kind: coal ? 'coal' : 'gift', state: 'fly', x: from.x, y: from.y, z: from.z, px: from.x, py: from.y, pz: from.z, t: 0, life: 0, fuse, touched: false, flash: 0, mine: false, rally: 0, dmg, tick: 0, arrive: 0, answered: false, radius });
    g.w = 0.62 * s; g.h = 0.55 * rnd(0.85, 1.25); g.seed = rnd(0.01, 0.99); g.paper = Math.floor(rnd(0, PAPERS.length - 0.01));
    const len = Math.hypot(to.x, to.z), k = len > 23 ? 23 / len : 1;          // never outside the ring
    const tx = to.x * k, tz = to.z * k, ty = floor(tx, tz) + g.h * 0.5;
    g.vx = (tx - from.x) / time; g.vz = (tz - from.z) / time; g.vy = (ty - from.y) / time + 0.5 * GRAVITY * time;
    g.wx = rnd(-7, 7); g.wy = rnd(-3, 3); g.wz = rnd(-7, 7); g.rx = rnd(0, 6); g.ry = rnd(0, 6); g.rz = 0;
    g.mark = mark(0, tx, tz, radius, time + fuse, coal ? RED : GOLD, g);
    sound(['gift.throw', 'giftThrow'], g, 0.8, rnd(0.94, 1.06));
    return g;
  }

  /** A black parcel that hangs on a point (the hook of his staff) until throwGift({held}) sends it off. */
  function holdCoal(point) {
    const g = free(gifts); if (!g) return null;
    Object.assign(g, { on: true, kind: 'coal', state: 'held', t: 0, life: 0, touched: false, flash: 1, mine: false, rally: 0, fuse: 1, ref: point, mark: null, x: point.x, y: point.y, z: point.z, px: point.x, py: point.y, pz: point.z, w: 0.6, h: 0.55, seed: rnd(0.01, 0.99), paper: 0, rx: 0.3, ry: 0.5, rz: 0.2 });
    return g;
  }
  function drop(g) { if (g?.on && g.state === 'held') { g.on = false; burst('embers', g.x, g.y, g.z, { n: 14, speed: 4 }); } }

  function dropMark(g) { if (g.mark && g.mark.owner === g) { g.mark.on = false; } g.mark = null; }

  /** The player's answer. The present flies back at him, or straight ahead when he isn't in front of you. */
  function giveBack(g, how) {
    const p = player(); if (!p) return;
    chest(v1);
    const d = Math.hypot(v1.x - g.x, v1.z - g.z);
    const toHim = facing(v1.x, v1.z) > 0.5 || p.locked;
    g.mine = true; g.state = 'back'; g.t = 0; g.answered = false; g.flash = 1; g.touched = true;
    g.rally++;
    dropMark(g);
    const speed = 19 + g.rally * 2.2;
    if (toHim) g.arrive = clamp(d / speed, 0.3, 0.95);
    else { g.arrive = 0; g.vx = Math.sin(p.yaw) * speed; g.vz = Math.cos(p.yaw) * speed; g.vy = 5; }
    g.sx = g.x; g.sy = g.y; g.sz = g.z; g.aim = toHim;
    g.wx = 16; g.wz = 9;
    if (g.rally === 1) returns++;
    flash(g.x, g.y, g.z, 1.6, 0.16, GOLD);
    burst('sparks', g.x, g.y, g.z, { n: 18, speed: 9 });
    burst('gift', g.x, g.y, g.z, { n: 8, speed: 5 });
    sound(['gift.bat', how === 'deflect' ? 'deflect' : 'hitCandy', 'hitWood'], g, 1, 1 + g.rally * 0.06);
    G.hitstop?.(0.06);
    G.cam?.kick?.(v2.set(v1.x - g.x, 0, v1.z - g.z).normalize(), 0.35);
    G.input?.rumble?.(0.5, 0.8, 90);
    G.bus?.emit('gift:hit', { rally: g.rally, how });
  }

  /** He hits it back. Faster every time. */
  function heAnswers(g) {
    const p = player(); if (!p) return;
    g.mine = false; g.state = 'return'; g.t = 0; g.flash = 1; g.told = false;
    const d = Math.hypot(p.pos.x - g.x, p.pos.z - g.z), speed = 15 + g.rally * 2.4;
    g.arrive = clamp(d / speed, 0.5, 1.1);
    g.sx = g.x; g.sy = g.y; g.sz = g.z;
    g.mark = mark(0, p.pos.x, p.pos.z, 2.2, g.arrive, GOLD, g);
    flash(g.x, g.y, g.z, 2.2, 0.2, GOLD);
    burst('sparks', g.x, g.y, g.z, { n: 22, speed: 10 });
    sound(['gift.bat', 'hitCandy', 'ironRing'], g, 1.1, 0.8);
    G.hitstop?.(0.05); G.cam?.shake?.(0.25, 0.2);
    G.bus?.emit('gift:rally', { rally: g.rally });
  }

  /** Is he free to swing at it, and does he see it coming? */
  function canAnswer(g) {
    const b = boss(), m = b?.move;
    if (!b?.start || b.dead || b.staggered || b.asleep || b.hidden || G.state !== 'fight') return false;
    if (m && !(m.stage === 'recover' && /^pj_/.test(m.id))) return false;
    const dx = g.x - b.pos.x, dz = g.z - b.pos.z, d = Math.hypot(dx, dz) || 1;
    return (dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)) / d > 0.2;
  }

  function explode(x, y, z, { r = 3, dmg = 24, mine = false, coal = false, rally = 0, onHim = false } = {}) {
    const b = free(blasts); if (!b) return;
    Object.assign(b, { on: true, x, y, z, t: 0, r, dmg, mine, coal, rally, hitP: false, hitB: onHim });
    const gy = floor(x, z), low = y - gy < 1.6;
    if (G.magic?.explode) G.magic.explode(v3.set(x, y, z), { kind: coal ? 'coal' : 'gift', r, power: onHim ? 1.2 : 1 });
    else {
      burst('embers', x, y, z, { n: 40, speed: 9 }); burst('snow', x, gy + 0.2, z, { n: 40, speed: 8 });
      burst('gift', x, y, z, { n: 26, speed: 8 }); burst('soot', x, y + 0.4, z, { n: 14, speed: 3 });
      G.fx?.ring?.(v3.set(x, gy + 0.1, z), r, 0.4);
      if (low) mark(2, x, z, r * 0.72, 9, GOLD);
    }
    if (!G.magic) flash(x, y + 0.2, z, r * 1.5, 0.2, coal ? EMBER : GOLD);
    if (low) {
      // where it burns already, a second fire would burn you twice and only turn the snow white
      if (coal && !mine && !ground.some((o) => o.on && o.kind === 1 && o.t < 2.4 && Math.hypot(o.x - x, o.z - z) < 2)) {
        const m = mark(1, x, z, 2.1, 4.2, EMBER);
        if (m && G.fire?.patch) { m.quiet = true; G.fire.patch(v3.set(x, gy, z), { r: 1.7, dur: 4, h: 0.6 }); }
      }
    }
    if (onHim) sound(['giftExplode'], v3.set(x, y, z), 1, 0.9);
    const p = player(), d = p ? Math.hypot(p.pos.x - x, p.pos.z - z) : 9;
    // on the ground the 'impact' event shakes the lens, digs the crater and makes the noise; in his chest we do it here
    if (onHim) G.cam?.shake?.(clamp(0.6 - d * 0.03, 0.15, 0.5), 0.35);
    if (onHim) G.input?.rumble?.(clamp(1 - d * 0.07, 0.1, 1), 0.6, 180);
    if (!onHim) G.bus?.emit('impact', { pos: new THREE.Vector3(x, gy, z), r, power: 0.8, kind: coal ? 'coal' : 'gift' });
    G.bus?.emit('gift:blast', { pos: { x, y, z }, r, mine });
  }

  function goOff(g) {
    if (!g.on || g.state === 'held') return;
    g.on = false; dropMark(g);
    explode(g.x, Math.max(g.y, floor(g.x, g.z) + 0.3), g.z, { r: g.radius, dmg: g.dmg, mine: g.mine, coal: g.kind === 'coal', rally: g.rally });
  }

  /** A present lands in his chest. */
  function deliver(g) {
    g.on = false; dropMark(g);
    explode(g.x, g.y, g.z, { r: 2.4, dmg: 0, mine: true, rally: g.rally, onHim: true });
    hurtBoss(g, 'pj_return', 85 + 55 * (g.rally - 1), 34 + 30 * (g.rally - 1), true);
    G.bus?.emit('gift:returned', { rally: g.rally, total: returns });
  }

  const hitPos = new THREE.Vector3(), hitDir = new THREE.Vector3();
  /** Something of his comes back into him. Combat decides what it does to him. */
  function hurtBoss(o, id, dmg, poise, heavy) {
    const b = boss(), p = player(); if (!b) return;
    hitPos.set(o.x, o.y, o.z);
    hitDir.set(b.pos.x - (p?.pos.x ?? 0), 0, b.pos.z - (p?.pos.z ?? 0)).normalize();
    G.combat?.hitBoss?.({ id, kind: id, dmg, poise, pos: hitPos, dir: hitDir, heavy });
  }

  /** Tell combat that it reached the player. -> 'none' (nothing there), 'dodged', 'deflected', 'blocked' or 'hit' */
  const hitSrc = new THREE.Vector3();
  function hurtPlayer(o, id, dmg, weight, deflectable, braced = false) {
    const p = player(); if (!p || !G.combat?.hitPlayer) return 'none';
    hitPos.set(o.x, clamp(o.y, 0.3, 1.6), o.z);
    hitDir.set(p.pos.x - o.x, 0, p.pos.z - o.z);
    if (hitDir.lengthSq() < 0.01) hitDir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    hitDir.normalize();
    if (braced) hitSrc.set(p.pos.x + Math.sin(p.yaw), 1.1, p.pos.z + Math.cos(p.yaw)); else hitSrc.copy(hitPos);
    const r = G.combat.hitPlayer({ id, kind: id, dmg, weight, pos: hitPos, src: hitSrc, dir: hitDir, deflectable, blockable: true });
    return r === 'perfect' ? 'dodged' : r === 'dead' ? 'hit' : r;
  }

  function stepGift(g, dt) {
    const p = player();
    g.px = g.x; g.py = g.y; g.pz = g.z;
    g.t += dt; g.life += dt; g.flash = Math.max(0, g.flash - dt * 5);
    if (g.state === 'held') {
      g.x = g.ref.x; g.y = g.ref.y - 0.28; g.z = g.ref.z;
      if (g.t > 2) drop(g);
      return;
    }
    if (g.state === 'fly') {
      g.vy -= GRAVITY * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      g.rx += g.wx * dt; g.ry += g.wy * dt; g.rz += g.wz * dt;
      const low = floor(g.x, g.z) + g.h * 0.46;
      if (g.y <= low && g.vy < 0) {
        g.y = low;
        if (!g.touched) { g.touched = true; g.t = 0; }
        if (g.vy < -3.2) {
          sound(['gift.land', 'giftBounce'], g, clamp(-g.vy / 14, 0.25, 0.9), rnd(0.92, 1.1));
          burst('snow', g.x, g.y - g.h * 0.3, g.z, { n: 12, speed: 3.4 });
          G.snow?.stamp?.(g.x, g.z, 0.55, 0.12);
          g.vy *= -0.26; g.vx *= 0.14; g.vz *= 0.14; g.wx *= 0.35; g.wz *= 0.35;
        } else { g.state = 'live'; g.vx = g.vy = g.vz = 0; g.settle = 0; }
      } else if (p && !g.touched && g.vy < 0) {      // straight into the player's arms
        const d = Math.hypot(p.pos.x - g.x, p.pos.z - g.z);
        if (d < 0.75 && g.y < (p.pos.y || 0) + 1.9) {
          const r = hurtPlayer(g, g.kind === 'gift' ? 'pj_gifts' : 'pj_coal', g.dmg, 'light', g.kind === 'gift');
          if (r === 'deflected' && g.kind === 'gift') return giveBack(g, 'deflect');
          if (r !== 'dodged' && r !== 'none') { g.on = false; dropMark(g); explode(g.x, g.y, g.z, { r: g.radius, dmg: 0, coal: g.kind === 'coal' }); return; }
        }
      }
    } else if (g.state === 'live') {                 // lying there, burning down. It comes to rest upright.
      g.settle = Math.min(1, g.settle + dt * 7);
      const k = 1 - Math.pow(0.0001, dt);
      const flat = (a) => a + (Math.round(a / (Math.PI / 2)) * (Math.PI / 2) - a) * k;
      g.rx = flat(g.rx); g.rz = flat(g.rz);
    } else {                                         // on its way to him, or back from him
      const u = g.arrive ? clamp(g.t / g.arrive, 0, 1) : 0;
      g.rx += g.wx * dt; g.rz += g.wz * dt;
      if (g.state === 'back' && !g.aim) {
        g.vy -= 12 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
        if (g.y < floor(g.x, g.z) + 0.2 || g.t > 1.4) return goOff(g);
        chest(v1); if (Math.hypot(v1.x - g.x, v1.z - g.z) < 1.5 && g.y < 4.6) return deliver(g);
        return;
      }
      if (g.state === 'back') chest(v1); else if (p) v1.set(p.pos.x, (p.pos.y || 0) + 1.05, p.pos.z);
      const arc = g.state === 'back' ? 1.0 : 1.5;
      g.x = g.sx + (v1.x - g.sx) * u; g.z = g.sz + (v1.z - g.sz) * u;
      g.y = g.sy + (v1.y - g.sy) * u + Math.sin(u * Math.PI) * arc;
      if (g.state === 'back') {
        // Does he hit it back? Never the first one. After that he has seen the trick, and he gets better at it.
        const reach = g.arrive * (1 - 2.1 / Math.max(2.2, Math.hypot(v1.x - g.sx, v1.z - g.sz))) - g.t;
        if (!g.answered && reach <= 0.36) {
          g.answered = true;
          g.willReturn = reach > 0.2 && returns > 1 && g.rally <= Math.min(3, returns - 1) && rnd(0, 1) < 0.85 && canAnswer(g) && boss().start('pj_answer') !== false;
        }
        if (Math.hypot(v1.x - g.x, v1.z - g.z) < (g.willReturn ? 2.1 : 1.25) || u >= 1) return g.willReturn ? heAnswers(g) : deliver(g);
      } else if (p) {
        if (g.mark) { g.mark.x = v1.x; g.mark.z = v1.z; }
        if (!g.told && g.arrive - g.t < lead() + 0.03) tell(g, 'pj_answer');
        if (Math.hypot(v1.x - g.x, v1.z - g.z) < 0.7 || u >= 1) {
          const r = hurtPlayer(g, 'pj_answer', g.dmg + 4, 'heavy', true);
          if (r === 'deflected') return giveBack(g, 'deflect');
          g.on = false; dropMark(g); explode(g.x, g.y, g.z, { r: 2.2, dmg: 0 });
        }
      }
      return;
    }
    if (g.touched) {
      if (g.mark) { g.mark.x = g.x; g.mark.z = g.z; }
      const left = g.fuse - g.t;
      if (left <= 0) return goOff(g);
      g.tick -= dt;
      if (g.tick <= 0) { g.tick = clamp(left * 0.24, 0.055, 0.3); g.flash = Math.max(g.flash, 0.35); sound(['gift.tick'], g, 0.5, 1 + (1 - left / g.fuse) * 0.8); }
    }
  }

  // ---- the blade meets something he threw
  function checkBlade(dt) {
    if (swing <= 0) return;
    swing -= dt;
    const p = player(); if (!p) return;
    for (const g of gifts) {
      if (!g.on || g.mine || g.state === 'held') continue;
      const d = Math.hypot(g.x - p.pos.x, g.z - p.pos.z);
      if (d > 2.9 || g.y > (p.pos.y || 0) + 3) continue;
      if (facing(g.x, g.z) < (d < 1.3 ? -0.1 : 0.22)) continue;
      if (g.kind === 'coal') { goOff(g); continue; }      // you were told: red means hands off
      giveBack(g, 'swing');
    }
    for (const b of baubles) {
      if (!b.on || b.mine || b.state !== 'fly') continue;
      if (Math.hypot(b.x - p.pos.x, b.z - p.pos.z) < 2.4 && facing(b.x, b.z) > 0.35) shatter(b, true);
    }
  }

  /** How long before the hit the gold star shows: the same as on his own blows. */
  const lead = () => (!G.practice && (boss()?.phase || 1) > 1 ? 0.30 : 0.36);
  const tellInfo = { kind: 'gold', at: 'air', id: '', hit: 0, lead: 0.36, pos: null };
  /** The gold star on something that flies at you: guard when you see it. */
  function tell(o, id, onPlayer) {
    const p = player();
    o.told = true; o.flash = 1;
    if (onPlayer && p) flash(p.pos.x, (p.pos.y || 0) + 1.5, p.pos.z, 1.5, 0.22, GOLD); else flash(o.x, o.y, o.z, 1.5, 0.2, GOLD);
    tellInfo.id = id; tellInfo.pos = o; tellInfo.lead = lead();
    G.bus?.emit('boss:tell', tellInfo);
  }

  // ---- ornaments
  const NOTES = [0, 3, 5, 7, 10, 12, 15].map((n) => Math.pow(2, n / 12));      // a minor scale without the wrong notes
  /** Number i of n rises beside him and waits. */
  function raiseBauble(i, n, dmg = 17) {
    const b = free(baubles), h = boss(); if (!b || !h) return null;
    Object.assign(b, { on: true, kind: 'bauble', state: 'rise', t: 0, life: 0, mine: false, rally: 0, flash: 1, glow: 0, slot: i, slots: n, dmg, seed: rnd(0, 1), done: false, passed: false, told: false });
    b.paper = i;
    const src = G.sack?.mouthPos || h.sack?.pos || v1.set(h.pos.x, 2, h.pos.z);
    b.x = b.px = src.x; b.y = b.py = src.y; b.z = b.pz = src.z;
    sound(['bauble.rise', 'ui.bell'], b, 0.8, NOTES[i % 7]);
    return b;
  }

  /** Where ornament i waits: a crown of glass over his shoulders. */
  function slotPos(b, out) {
    const h = boss(), a = ((b.slot + 0.5) / b.slots - 0.5) * Math.PI * 1.05, yaw = h.yaw || 0;
    const side = Math.sin(a) * 3.1, up = 3.2 + Math.cos(a) * 2.3 + Math.sin(clock * 1.7 + b.slot * 1.9) * 0.1;
    return out.set(h.pos.x + Math.cos(yaw) * side - Math.sin(yaw) * 0.5, up, h.pos.z - Math.sin(yaw) * side - Math.cos(yaw) * 0.5);
  }

  function launchBauble(speed = 17) {
    let b = null;
    for (const o of baubles) if (o.on && o.state === 'rise' && (!b || o.slot < b.slot)) b = o;
    const p = player(); if (!b || !p) return null;
    b.state = 'fly'; b.t = 0; b.speed = speed; b.flash = 1;
    aimAt(b, p, speed);
    flash(b.x, b.y, b.z, 1.1, 0.14, GOLD);
    sound(['bauble.launch', 'giftThrow'], b, 0.8, 1.25);
    sound(['bauble.rise'], b, 0.55, NOTES[b.slot % 7]);
    return b;
  }
  function aimAt(b, p, speed) {
    v1.set(p.pos.x - b.x, (p.pos.y || 0) + 1.05 - b.y, p.pos.z - b.z).normalize();
    b.vx = v1.x * speed; b.vy = v1.y * speed; b.vz = v1.z * speed;
  }

  function shatter(b, cut) {
    b.on = false;
    burst('glass', b.x, b.y, b.z, { n: 22, speed: 6 });
    burst('sparks', b.x, b.y, b.z, { n: 8, speed: 5 });
    flash(b.x, b.y, b.z, cut ? 1.2 : 0.9, 0.14, GOLD);
    sound(['bauble.shatter', 'ornamentShatter'], b, 0.9, rnd(0.9, 1.15));
    if (cut) { G.hitstop?.(0.04); G.bus?.emit('bauble:cut', {}); }
  }

  function stepBauble(b, dt) {
    const p = player(), h = boss();
    b.px = b.x; b.py = b.y; b.pz = b.z;
    b.t += dt; b.life += dt; b.flash = Math.max(0, b.flash - dt * 4.5); b.ry += dt * (b.state === 'rise' ? 1.4 : 9);
    if (b.state === 'rise') {
      b.glow = Math.min(1.6, b.glow + dt * 3.2);
      slotPos(b, v1); const k = 1 - Math.pow(0.0008, dt);
      b.x += (v1.x - b.x) * k; b.y += (v1.y - b.y) * k; b.z += (v1.z - b.z) * k;
      if (b.life > 9) shatter(b, false);
      return;
    }
    if (b.state === 'back') {
      chest(v1); v1.set(v1.x - b.x, v1.y - b.y, v1.z - b.z);
      const d = v1.length(); v1.multiplyScalar(27 / (d || 1));
      b.x += v1.x * dt; b.y += v1.y * dt; b.z += v1.z * dt; b.vx = v1.x; b.vy = v1.y; b.vz = v1.z;
      if (d < 1.2 || b.t > 2) {
        { const hp = h?.hp ?? 0; hurtBoss(b, 'pj_glass_return', 30, 11, false); api.glassBack += Math.max(0, hp - (h?.hp ?? 0)); shatter(b, false); }
        G.bus?.emit('bauble:returned', {});
      }
      return;
    }
    // it leans after you while it is far away, and is honest for the last five metres
    if (p) {
      const dx = p.pos.x - b.x, dy = (p.pos.y || 0) + 1.05 - b.y, dz = p.pos.z - b.z, d = Math.hypot(dx, dy, dz) || 1;
      if (d > 5 && !b.passed) {
        const k = 1.9 * dt;
        v1.set(b.vx / b.speed + (dx / d) * k, b.vy / b.speed + (dy / d) * k, b.vz / b.speed + (dz / d) * k).normalize();
        b.vx = v1.x * b.speed; b.vy = v1.y * b.speed; b.vz = v1.z * b.speed;
      }
      if (!b.told && !b.done && (d - 0.82) / b.speed < lead()) tell(b, 'pj_volley');
      if (!b.done && d < 0.82) {
        const r = hurtPlayer(b, 'pj_volley', b.dmg, 'light', true);
        if (r === 'deflected') {
          b.state = 'back'; b.mine = true; b.t = 0; b.flash = 1; b.done = true;
          sound(['bauble.return', 'deflect'], b, 0.9, 1.3); return;
        }
        if (r === 'dodged') { b.done = true; b.passed = true; } else if (r !== 'none') return shatter(b, false);
      }
      if (d < 5) b.passed = true;
    }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < floor(b.x, b.z) + 0.2 || Math.hypot(b.x, b.z) > 27 || b.t > 3) { burst('snow', b.x, b.y, b.z, { n: 10, speed: 3 }); shatter(b, false); }
    if (h && b.t > 5) b.on = false;
  }

  // ---- the star
  /** Out in a wide curve past the player, and home again. `side` -1 or 1: which way it leans. */
  function throwStar({ from, side = 1, dmg = 20, time = 2.5 }) {
    const p = player(); if (!p) return null;
    Object.assign(star, { on: true, kind: 'star', state: 'out', t: 0, life: 0, mine: false, dmg, flash: 1, glow: 1, done: false, passed: false, x: from.x, y: from.y, z: from.z, px: from.x, py: from.y, pz: from.z });
    star.sx = from.x; star.sy = from.y; star.sz = from.z; star.arrive = time;
    const dx = p.pos.x - from.x, dz = p.pos.z - from.z, d = Math.hypot(dx, dz) || 1, far = clamp(d + 5.5, 9, 23);
    star.ax = dx / d; star.az = dz / d; star.far = far; star.side = side;
    star.fx = from.x + star.ax * far; star.fz = from.z + star.az * far; star.cx = null; star.told = false; star.reach = 9;
    star.whirl = G.audio?.has?.('star.whirl') ? G.audio.loop('star.whirl', { gain: 0.8 }) : null;
    sound(['star.throw', 'crozierSpin', 'giftThrow'], star, 1, 0.9);
    return star;
  }
  /** It comes down from the sky behind him and sits on the hook. */
  function callStar(point, dur = 0.5) {
    Object.assign(star, { on: true, state: 'call', t: 0, life: 0, mine: false, flash: 1, glow: 1, done: true, passed: false, sat: false, ref: point, arrive: dur, sx: G.tree?.starPos?.x ?? 0, sy: G.tree?.starPos?.y ?? 25.7, sz: G.tree?.starPos?.z ?? -34 });
    star.x = star.px = star.sx; star.y = star.py = star.sy; star.z = star.pz = star.sz;
    sound(['star.call', 'bauble.rise'], point, 1, 0.5);
  }
  function loseStar() { if (star.on && !star.mine) { burst('sparks', star.x, star.y, star.z, { n: 26, speed: 7 }); burst('gold', star.x, star.y, star.z, { n: 14, speed: 4 }); flash(star.x, star.y, star.z, 2, 0.2, GOLD); endStar(); } }
  function endStar() {
    star.on = false; star.whirl?.stop?.(0.15); star.whirl = null;
    if (star.mark?.owner === star) star.mark.on = false;      // nothing is coming any more: the snow must not say so
    star.mark = null;
  }

  function stepStar(dt) {
    const s = star, p = player(), h = boss();
    s.px = s.x; s.py = s.y; s.pz = s.z;
    s.t += dt; s.flash = Math.max(0, s.flash - dt * 4); s.ry += dt * (s.state === 'call' ? 5 : 17);
    if (s.state === 'call') {
      const u = smooth(0, 1, s.t / s.arrive);
      if (u >= 1 && !s.sat) { s.sat = true; s.flash = 1; sound(['tellGold', 'ironRing'], s, 0.8); }
      s.x = s.sx + (s.ref.x - s.sx) * u; s.y = s.sy + (s.ref.y + 0.1 - s.sy) * u; s.z = s.sz + (s.ref.z - s.sz) * u;
      if (s.t > 4) loseStar();
      return;
    }
    s.whirl?.set?.({ pos: s });
    if (s.state === 'back') {
      chest(v1); v1.set(v1.x - s.x, v1.y - s.y, v1.z - s.z); const d = v1.length(); v1.multiplyScalar(30 / (d || 1));
      s.x += v1.x * dt; s.y += v1.y * dt; s.z += v1.z * dt;
      if (d < 1.3) {
        endStar(); hurtBoss(s, 'pj_star_return', 110, 200, true);
        burst('sparks', s.x, s.y, s.z, { n: 50, speed: 12 }); burst('gold', s.x, s.y, s.z, { n: 30, speed: 8 });
        flash(s.x, s.y, s.z, 4, 0.3, GOLD); G.cam?.shake?.(0.6, 0.4); sound(['star.hit', 'postureBreak', 'hitIron'], s, 1.1);
        G.bus?.emit('star:returned', {});
      }
      return;
    }
    // out through where you stood, a breath in the air behind you, home through where you stand by then
    const u = s.t / s.arrive, OUT = 0.38, HANG = 0.52;
    let low = 0;
    if (u < OUT) {
      const k = u / OUT, w = 1 - (1 - k) * (1 - k);
      s.x = s.sx + (s.fx - s.sx) * w; s.z = s.sz + (s.fz - s.sz) * w; low = smooth(0, 0.3, k);
    } else if (u < HANG) {
      const k = (u - OUT) / (HANG - OUT);
      s.x = s.fx + s.az * s.side * Math.sin(k * Math.PI) * 0.5; s.z = s.fz - s.ax * s.side * Math.sin(k * Math.PI) * 0.5; low = 1;
      s.flash = Math.max(s.flash, k * 0.8);
    } else {
      if (s.cx === null && p) {                      // now it knows its way: through you, to his hand
        const hx = h ? h.pos.x + Math.sin(h.yaw) * 1.1 : s.sx, hz = h ? h.pos.z + Math.cos(h.yaw) * 1.1 : s.sz;
        const a = Math.hypot(p.pos.x - s.fx, p.pos.z - s.fz), b = Math.hypot(p.pos.x - hx, p.pos.z - hz);
        const q = clamp(a / Math.max(0.1, a + b), 0.15, 0.85), f = 2 * q * (1 - q);
        s.cx = (p.pos.x - (1 - q) * (1 - q) * s.fx - q * q * hx) / f; s.cz = (p.pos.z - (1 - q) * (1 - q) * s.fz - q * q * hz) / f;
        s.hx = hx; s.hz = hz;
        const kq = (Math.sqrt(0.3025 + 1.8 * q) - 0.55) / 0.9;              // when it passes through that spot
        s.mark = mark(0, p.pos.x, p.pos.z, 1.5, Math.max(0.2, kq * (1 - HANG) * s.arrive), GOLD, s);
      }
      const k = (u - HANG) / (1 - HANG), w = Math.min(1, k * (0.55 + 0.45 * k)), v = 1 - w;
      s.x = v * v * s.fx + 2 * v * w * s.cx + w * w * s.hx; s.z = v * v * s.fz + 2 * v * w * s.cz + w * w * s.hz; low = 1 - smooth(0.75, 1, w);
    }
    s.y = (floor(s.x, s.z) + 1.05) * low + s.sy * (1 - low);
    if (dt > 0) { s.vx = (s.x - s.px) / dt; s.vy = (s.y - s.py) / dt; s.vz = (s.z - s.pz) / dt; }      // bots and the camera read this
    const home = u >= HANG;
    if (home && !s.passed) { s.passed = true; s.done = false; s.flash = 1; sound(['star.turn', 'crozierThrust'], s, 0.9, 1.1); }
    if (p && home && !s.told) {
      const d = Math.hypot(p.pos.x - s.x, p.pos.z - s.z) - 1.35, v = (s.reach - d) / Math.max(dt, 0.001);
      if (v > 4 && d / v < lead()) tell(s, 'pj_star', true);
      s.reach = d;
    }
    const braced = !!(p && home && s.told && !s.done && (p.guard || p.deflecting));
    if (braced) {
      let turn = Math.atan2(s.x - p.pos.x, s.z - p.pos.z) - p.yaw;
      turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
      const most = 32 * dt; p.yaw += clamp(turn, -most, most);
    }
    if (p && !s.done && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 1.35) {
      const r = hurtPlayer(s, 'pj_star', s.dmg, 'heavy', true, braced);
      if (r !== 'none') s.done = true;
      if (r === 'deflected') {
        if (home) { s.state = 'back'; s.mine = true; s.t = 0; s.flash = 1; sound(['deflectPerfect', 'deflect'], s, 1.1, 0.85); return; }
        burst('sparks', s.x, s.y, s.z, { n: 24, speed: 9 });
      }
    }
    if (G.fx && Math.floor(s.t * 40) % 3 === 0) burst('snow', s.x, floor(s.x, s.z) + 0.1, s.z, { n: 2, speed: 2.2 });
    if (u >= 1) { endStar(); sound(['star.catch', 'ironRing'], s, 0.9); }
  }

  // ---- blasts and burning ground
  function stepBlast(b, dt) {
    b.t += dt;
    if (b.t > 0.1) { b.on = false; return; }
    const p = player(), h = boss();
    if (!b.hitP && b.dmg > 0 && !b.mine && p) {
      const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z);
      if (d < b.r + 0.2) { b.hitP = true; hurtPlayer(b, b.coal ? 'pj_coal' : 'pj_gifts', d < b.r * 0.55 ? b.dmg : b.dmg * 0.7, d < b.r * 0.55 ? 'heavy' : 'light', false); }
    }
    if (!b.hitB && h && Math.hypot(h.pos.x - b.x, h.pos.z - b.z) < b.r * 0.6 + 1) {
      b.hitB = true; hurtBoss(b, 'pj_own_fault', 30, 12, false);      // his own fault
    }
    if (b.mine) for (const g of gifts) if (g.on && g.state !== 'back' && g.state !== 'held' && Math.hypot(g.x - b.x, g.z - b.z) < b.r) { g.mine = true; goOff(g); }
  }

  function stepMark(m, dt) {
    m.t += dt;
    if (m.t >= m.dur) { m.on = false; return; }
    if (m.kind !== 1) return;
    m.tick -= dt;
    if (m.tick <= 0) {
      m.tick = 0.25;
      const p = player();
      if (p && p.hp > 1 && !p.iframes && m.t > 0.35 && m.dur - m.t > 0.5 && Math.hypot(p.pos.x - m.x, p.pos.z - m.z) < m.r * 0.8) {
        p.hp = Math.max(1, p.hp - 2.5);          // it hurts, it does not stagger you, it does not kill you
        G.bus?.emit('player:burn', { dmg: 2.5, pos: { x: m.x, y: 0.2, z: m.z } });
      }
    }
  }

  // ---- drawing
  const RIBBON = { gift: { style: 'gift' }, coal: { style: 'coal' }, gold: { style: 'gold' }, ember: { style: 'ember' } };
  const names = { g: gifts.map((_, i) => 'gift' + i), b: baubles.map((_, i) => 'glass' + i) };
  const ribbon = (id, x, y, z, width, style) => G.trails?.point?.(id, v2.set(x, y, z), width, RIBBON[style]);

  const cA = cards.userData.data.iA, cD = cards.userData.data.iD, cC = cards.userData.data.iC;
  let c = 0;
  /** One soft light: place, size, tail (metres), colour * power, star rays 0..1 */
  function card(x, y, z, size, dx, dy, dz, col, power, rays = 0) {
    if (c >= MAX_CARDS) return;
    cA.setXYZW(c, x, y, z, size); cD.setXYZ(c, dx, dy, dz); cC.setXYZW(c, col.r * power, col.g * power, col.b * power, rays); c++;
  }

  function draw() {
    let n = 0, m = 0;
    c = 0;
    const p = player();
    let fx = giftMesh.userData.data.iFx, paper = giftMesh.userData.data.iPaper;
    for (const g of gifts) {
      if (!g.on) continue;
      const x = g.x, y = g.y, z = g.z, left = g.touched ? clamp(1 - g.t / g.fuse, 0, 1) : 1;
      const coal = g.kind === 'coal', flying = g.state === 'back' || g.state === 'return';
      const heat = flying ? 1 : g.touched ? 0.25 + 0.75 * (1 - left) : 0.18;
      const swell = flying ? g.flash * 0.5 : clamp((1 - left) * 1.4 - 0.75, 0, 1) + g.flash * 0.35;
      m4.compose(v1.set(x, y, z), q1.setFromEuler(e1.set(g.rx, g.ry, g.rz)), s1.set(g.w, g.h, g.w));
      giftMesh.setMatrixAt(n, m4);
      fx.setXYZW(n, heat, swell, g.seed, coal ? 1 : 0);
      const pc = PAPERS[g.paper]; paper.setXYZ(n, pc.r, pc.g, pc.b); n++;
      if (g.state === 'fly' && !g.touched || flying) ribbon(names.g[gifts.indexOf(g)], x, y, z, flying ? 0.5 : 0.34, flying ? 'gold' : g.kind);
      const flick = 0.85 + 0.15 * Math.sin(clock * 41 + g.seed * 50), col = coal ? RED : GOLD;
      card(x, y + g.h * 0.75, z, 0.34 * flick, 0, 0, 0, col, 1.5 * flick, 1);
      if (!coal && !g.mine && p && g.touched && Math.hypot(x - p.pos.x, z - p.pos.z) < 2.7 && facing(x, z) > 0.22) {
        const beat = 0.5 + 0.5 * Math.sin(clock * 15);
        card(x, y + g.h * 0.2, z, 0.75 + 0.3 * beat, 0, 0, 0, GOLD, 0.5 + 0.4 * beat, 1);
      }
      card(x, y, z, 0.8 + heat * 0.9, flying ? (g.x - g.px) * 9 : 0, flying ? (g.y - g.py) * 9 : 0, flying ? (g.z - g.pz) * 9 : 0, col, (flying ? 0.8 : 0.1 + heat * heat * 0.4) * flick);
    }
    giftMesh.count = n; giftMesh.instanceMatrix.needsUpdate = fx.needsUpdate = paper.needsUpdate = n > 0;

    n = 0; fx = baubleMesh.userData.data.iFx; paper = baubleMesh.userData.data.iPaper;
    for (const b of baubles) {
      if (!b.on) continue;
      const x = b.x, y = b.y, z = b.z, grow = b.state === 'rise' ? smooth(0, 0.35, b.t) : 1;
      m4.compose(v1.set(x, y, z), q1.setFromEuler(e1.set(b.state === 'fly' ? b.ry * 0.7 : 0, b.ry, 0)), s1.setScalar(0.37 * (0.2 + 0.8 * grow)));
      baubleMesh.setMatrixAt(n, m4); fx.setXYZW(n, 0.55 + b.glow * 0.4 + (b.state !== 'rise' ? 0.4 : 0), b.flash, b.seed, b.mine ? 1 : 0);
      const pc = PAPERS[(b.paper * 5 + 3) % PAPERS.length]; paper.setXYZ(n, pc.r * 1.7 + 0.08, pc.g * 1.7 + 0.07, pc.b * 1.7 + 0.05); n++;
      const f = b.state !== 'rise' ? 0.13 : 0;
      if (b.state !== 'rise') ribbon(names.b[baubles.indexOf(b)], x, y, z, 0.26, 'gold');
      card(x, y, z, 0.95 + b.flash * 0.6, b.vx * f, b.vy * f, b.vz * f, GOLD, (b.state === 'rise' ? 0.62 : 0.8) * grow + b.flash * 0.4, 0.35 + b.flash * 0.3);
    }
    baubleMesh.count = n; baubleMesh.instanceMatrix.needsUpdate = fx.needsUpdate = paper.needsUpdate = n > 0;

    if (star.on) {
      const x = star.x, y = star.y, z = star.z;
      // it leans towards whoever watches: from the side a flat thing is only a line
      const cx = x - G.camera.position.x, cz = z - G.camera.position.z, cd = Math.hypot(cx, cz) || 1;
      q2.setFromAxisAngle(v2.set(-cz / cd, 0, cx / cd), 0.5 * Math.min(1, cd / 3.5));
      m4.compose(v1.set(x, y, z), q2.multiply(q1.setFromEuler(e1.set(0.05, star.ry, 0.05))), s1.setScalar(1));
      starMesh.setMatrixAt(0, m4); starMesh.instanceMatrix.needsUpdate = true;
      const sf = starMesh.userData.data.iFx; sf.setXYZW(0, star.passed ? 1 : 0.7, star.flash, 0, 0); sf.needsUpdate = true;
      card(x, y, z, 1.9 + star.flash, (star.x - star.px) * 6, (star.y - star.py) * 6, (star.z - star.pz) * 6, star.passed ? GOLD : EMBER, 0.6 + star.flash * 0.6, 0.5);
      starMesh.count = 1;
      if (star.state !== 'call') ribbon('star', x, y, z, 0.9, star.passed ? 'gold' : 'ember');
    } else starMesh.count = 0;

    const blaze = settings?.get?.('reduceFlash') ? 1.1 : 3.4;       // the comfort setting
    for (const f of flashes) if (f.on) { const u = 1 - f.t / f.dur; card(f.x, f.y, f.z, f.size * (1.25 - 0.35 * u), 0, 0, 0, f.c, blaze * u * u, 1); }
    cards.geometry.instanceCount = c; cA.needsUpdate = cD.needsUpdate = cC.needsUpdate = c > 0;

    const mA = marks.userData.data.iA, mB = marks.userData.data.iB, mC = marks.userData.data.iC;
    for (const o of ground) {
      if (!o.on || o.quiet) continue;
      const u = o.t / o.dur;
      let grow = u, alpha = 1;
      if (o.kind === 0) { grow = 0.15 + 0.85 * u; alpha = Math.min(1, o.t * 8); }
      else if (o.kind === 1) alpha = Math.min(1, o.t * 6) * smooth(0, 0.18, 1 - u);
      else { grow = Math.max(0, 1 - o.t * 0.6); alpha = smooth(0, 0.35, 1 - u); }
      mA.setXYZW(m, o.x, o.y, o.z, o.r); mB.setXYZW(m, grow, alpha, o.kind, o.seed); mC.setXYZ(m, o.c.r, o.c.g, o.c.b); m++;
    }
    marks.geometry.instanceCount = m; mA.needsUpdate = mB.needsUpdate = mC.needsUpdate = m > 0;
    marks.material.uniforms.uTime.value = clock;
  }

  G.bus?.on('player:swing', () => { swing = 0.15; });

  const api = {
    throwGift, holdCoal, drop, raiseBauble, launchBauble, callStar, throwStar, loseStar, explode,
    gifts, baubles, star,
    glassBack: 0,                                  // damage his own ornaments did to him in this volley
    get returns() { return returns; },
    /** Something of his is in the air or burning: used by the brain, the camera and the tests. */
    get busy() { return gifts.some((g) => g.on) || baubles.some((b) => b.on) || star.on; },
    /** He was knocked out of the volley: the glass that still hangs in the air falls. */
    dropBaubles() { for (const b of baubles) if (b.on && b.state === 'rise') { shatter(b, false); } },
    fixed(dt) {
      clock += dt;
      checkBlade(dt);
      for (const g of gifts) if (g.on) stepGift(g, dt);
      for (const b of baubles) if (b.on) stepBauble(b, dt);
      if (star.on) stepStar(dt);
      for (const b of blasts) if (b.on) stepBlast(b, dt);
      for (const m of ground) if (m.on) stepMark(m, dt);
    },
    update(dt) {
      for (const f of flashes) if (f.on) { f.t += G.rdt || dt; if (f.t >= f.dur) f.on = false; }
      draw();
    },
    reset() {
      for (const o of gifts) { o.on = false; o.mark = null; }
      for (const o of baubles) o.on = false;
      for (const o of ground) o.on = false;
      for (const o of flashes) o.on = false;
      for (const o of blasts) o.on = false;
      if (star.on) endStar();
      swing = 0; returns = Math.min(returns, 1);       // he remembers that you do this
    },
    state(now) {
      if (now === 'title') returns = 0;
      if (now === 'transition' || now === 'dead' || now === 'won') {
        for (const o of gifts) if (o.on) { dropMark(o); o.on = false; burst('gift', o.x, o.y, o.z, { n: 10, speed: 4 }); }
        for (const o of baubles) if (o.on) shatter(o, false);
        for (const o of blasts) o.on = false;
        if (star.on) endStar();
      }
    },
  };
  return api;
}
