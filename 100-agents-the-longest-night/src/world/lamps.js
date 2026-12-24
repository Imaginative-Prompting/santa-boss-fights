// @module key=lamps order=14
// Six wrought-iron crook lamps with swinging lanterns, and the candle banks people left at the edge of the arena.
// They answer to the fight: slams blow candles out and set lanterns swinging, a slam next to a post bends it,
// a perfect deflect makes every flame leap, a black mark on the list makes them cower, your death puts them out.
import * as THREE from 'three';
import { LAMPS, COLUMNS, WALL, GATE, FACADE } from './layout.js';
import { wind } from './wind.js';
import { flames } from './flames.js';
import { groundHeight } from './terrain.js';

const TAU = Math.PI * 2;
let seed = 90210;
const rnd = (a = 1, b) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const r = seed / 4294967296; return b === undefined ? r * a : a + r * (b - a); };
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const IRON = lin('#343842'), IRON_EDGE = lin('#6a6f7c'), STONE = lin('#4B5468'), SNOW = lin('#A9B8D0'), BRASS = lin('#8a6530'), WAX = lin('#E8D3A8'), WICK = lin('#15110F'), ICE = lin('#8FA9C8');

// ------------------------------------------------------------------------------------------------ mesh builder
class Mesher {
  p = []; c = []; m = []; i = [];
  vert(q, col, mr) { this.p.push(q[0], q[1], q[2]); this.c.push(col[0], col[1], col[2]); this.m.push(mr[0], mr[1]); }
  // surface over (u, v); closed = u wraps around. Faces look along dv x du.
  grid(nu, nv, f, col, mr, closed = true) {
    const o = this.p.length / 3, w = closed ? nu : nu + 1;
    for (let v = 0; v <= nv; v++) for (let u = 0; u < w; u++) {
      const q = f(u / nu, v / nv); this.vert(q, q.col || col, q.mr || mr);
    }
    for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
      const a = o + v * w + u, b = o + v * w + (u + 1) % w, c = a + w, d = b + w;
      this.i.push(a, c, b, b, c, d);
    }
  }
  lathe(prof, seg, col, mr, { at = [0, 0, 0], shape } = {}) {
    const n = prof.length - 1;
    this.grid(seg, n, (u, v) => {
      const [r0, y] = prof[Math.round(v * n)], a = u * TAU, r = shape ? shape(a, r0, y) : r0;
      return [at[0] + Math.cos(a) * r, at[1] + y, at[2] + Math.sin(a) * r];
    }, col, mr);
  }
  // hard-edged n-gon solid between rings [r, y]
  prism(rings, n, col, mr, { at = [0, 0, 0], turn = 0 } = {}) {
    for (let k = 0; k < n; k++) {
      const a0 = turn + k / n * TAU, a1 = turn + (k + 1) / n * TAU;
      this.grid(1, rings.length - 1, (u, v) => {
        const [r, y] = rings[Math.round(v * (rings.length - 1))], a = u < .5 ? a0 : a1;
        return [at[0] + Math.cos(a) * r, at[1] + y, at[2] + Math.sin(a) * r];
      }, col, mr, false);
    }
  }
  // tube along points; N = a direction never parallel to the path
  tube(pts, rad, seg, col, mr, { N = [1, 0, 0], shape } = {}) {
    const n = pts.length - 1, T = new THREE.Vector3(), B = new THREE.Vector3(), Nn = new THREE.Vector3();
    const frames = pts.map((p, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n, k + 1)];
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      Nn.set(...N).addScaledVector(T, -T.dot(Nn.set(...N))).normalize(); B.crossVectors(Nn, T);
      return [Nn.x, Nn.y, Nn.z, B.x, B.y, B.z];
    });
    this.grid(seg, n, (u, v) => {
      const k = Math.round(v * n), F = frames[k], P = pts[k], a = u * TAU;
      let r = typeof rad === 'function' ? rad(v) : rad; if (shape) r *= shape(a, v);
      const c = Math.cos(a) * r, s = Math.sin(a) * r;
      return [P[0] + F[0] * c + F[3] * s, P[1] + F[1] * c + F[4] * s, P[2] + F[2] * c + F[5] * s];
    }, col, mr);
  }
  ball(c, r, col, mr, seg = 8, rows = 6, lump = 0) {
    this.grid(seg, rows, (u, v) => {
      const a = u * TAU, b = (v - .5) * Math.PI, k = 1 + lump * Math.sin(a * 3 + v * 7) * Math.cos(b);
      return [c[0] + Math.cos(a) * Math.cos(b) * r[0] * k, c[1] + Math.sin(b) * r[1], c[2] + Math.sin(a) * Math.cos(b) * r[2] * k];
    }, col, mr);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aMR', new THREE.Float32BufferAttribute(this.m, 2));
    g.setIndex(this.i); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}

const HINGE = [0, 4.17, 1.2];           // where the lantern hangs, in post space (+Z looks into the arena)
const FLAME_DROP = .62;                 // flame below the hinge
const PIVOT = 1.12, BEND0 = 1.05, BEND1 = 1.55;   // where a post gives way when he hits it

function postGeometry() {
  const g = new Mesher(), mI = [.9, .46], mS = [0, .9], mSt = [0, .92];
  // stone foot with a worn chamfer, sunk in the snow
  g.prism([[.44, -.3], [.44, .2], [.37, .28], [.0, .29]], 8, STONE, mSt, { turn: .2 });
  // fluted cast base with rings
  g.lathe([[.23, .27], [.25, .32], [.17, .40], [.20, .55], [.17, .74], [.10, .97], [.135, 1.03], [.07, 1.13]], 12, IRON, mI,
    { shape: (a, r, y) => (y > .44 && y < .94 ? r * (1 + .07 * Math.cos(a * 6)) : r) });
  // twisted shaft running into the crook, its tip curls outwards like a fern
  const pts = []; for (let k = 0; k <= 11; k++) pts.push([0, 1.05 + 2.9 * k / 11, 0]);
  const R = .62; for (let k = 1; k <= 10; k++) { const t = k / 10 * 2.79; pts.push([0, 3.95 + R * Math.sin(t), R - R * Math.cos(t)]); }
  const e = pts[pts.length - 1]; for (let k = 1; k <= 5; k++) { const t = k / 5 * 4.3, r = .12 * (1 - k / 8); pts.push([0, e[1] - .02 - r * Math.sin(t), e[2] + .12 - r * Math.cos(t)]); }
  g.tube(pts, (v) => .058 - .024 * Math.max(0, v - .5) / .5, 6, IRON, mI, { shape: (a, v) => 1 + .16 * Math.cos(3 * a - v * 27) });
  for (const [y, r] of [[1.62, .085], [2.95, .08], [3.93, .078]]) g.lathe([[.05, y - .05], [r * 1.12, y], [.05, y + .05]], 8, IRON_EDGE, mI);
  // ladder bar with knobs
  g.tube([[-.42, 2.98, 0], [.42, 2.98, 0]], .021, 5, IRON, mI, { N: [0, 1, 0] });
  for (const s of [-1, 1]) g.ball([s * .44, 2.98, 0], [.042, .042, .042], BRASS, [.95, .4], 6, 4);
  // scroll brackets under the crook, and holly leaves on the collar
  for (const s of [-1, 1]) {
    const c = []; for (let k = 0; k <= 11; k++) { const t = k / 11, a = t * 6.6, r = .03 + .19 * (1 - t); c.push([s * .012, 3.84 - Math.cos(a) * r, .22 + Math.sin(a) * r * .95]); }
    g.tube(c, (v) => .018 - .008 * v, 3, IRON, mI);
  }
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * TAU + .3, ca = Math.cos(a), sa = Math.sin(a);
    for (const face of [1, -1]) g.grid(1, 3, (u, v) => { const w = .06 * Math.sin(Math.PI * Math.min(1, v * 1.02 + .02)), x = (u - .5) * 2 * w * face, out = .06 + v * .17, y = 3.95 + v * .07 - v * v * .11 - (face < 0 ? .006 : 0);
      return [ca * out - sa * x, y, sa * out + ca * x]; }, IRON_EDGE, mI, false);
  }
  // snow: a drift round the foot, a long cushion on the crook, caps on the bar
  g.grid(13, 3, (u, v) => {
    const a = u * TAU, r = .30 + v * (1.05 + .22 * Math.sin(a * 2 + 1)), k = 1 - v;
    return [Math.cos(a) * r, -.12 + .42 * k * k * (3 - 2 * k) * (1 + .22 * Math.sin(a * 3 + .7)), Math.sin(a) * r];
  }, SNOW, mS);
  { const c = [], rs = []; for (let k = 0; k <= 8; k++) { const t = (3 + k * 1.75) / 20 * 2.79; c.push([0, 3.95 + (R + .038) * Math.sin(t), R - (R + .038) * Math.cos(t)]); rs.push(Math.sin(Math.PI * k / 8) ** .5 * (.056 + .012 * Math.sin(k * 3.7))); }
    g.tube(c, (v) => .004 + rs[Math.round(v * 8)], 5, SNOW, mS); }
  for (const s of [-1, 1]) g.ball([s * .25, 3.012, 0], [.15, .028, .034], SNOW, mS, 6, 3);
  // icicles
  for (const [t, l] of [[1.15, .16], [1.5, .27], [1.78, .2], [2.1, .13], [2.35, .22]]) {
    const y = 3.95 + (R - .04) * Math.sin(t), z = R - (R - .04) * Math.cos(t);
    g.lathe([[.001, -l], [.015, .01]], 4, ICE, [0, .12], { at: [0, y, z] });
  }
  return g.build();
}

// Lantern, origin at the hinge, hanging down -Y
function lanternGeometry() {
  const g = new Mesher(), mI = [.9, .44], mS = [0, .9], n = 6;
  const ring = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * TAU; ring.push([Math.cos(a) * .045, -.05 + Math.sin(a) * .055, 0]); }
  g.tube(ring, .012, 4, IRON_EDGE, mI, { N: [0, 0, 1] });
  // roof: vent, ogee dome, wide brim
  g.lathe([[.0, -.396], [.262, -.392], [.262, -.375], [.18, -.335], [.10, -.262], [.055, -.23], [.076, -.21], [.03, -.165], [.038, -.125], [.012, -.105]], 12, IRON, mI);
  // cage: six bars leaning in towards the bottom, a waist rail and a floor
  const rT = .185, rB = .135, yT = -.39, yB = -.83;
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU, ca = Math.cos(a), sa = Math.sin(a), b = (k + 1) / n * TAU, r = .172;
    g.tube([[ca * rT, yT, sa * rT], [ca * rB, yB, sa * rB]], .0125, 3, IRON_EDGE, mI, { N: [-sa, 0, ca] });
    g.tube([[ca * r, -.505, sa * r], [Math.cos(b) * r, -.505, Math.sin(b) * r]], .008, 3, IRON, mI, { N: [0, 1, 0] });
  }
  g.prism([[.0, -.90], [.115, -.862], [.155, -.845], [.14, -.818], [0, -.818]], n, IRON, mI);
  g.lathe([[.003, -1.0], [.024, -.94], [.014, -.89]], 5, BRASS, [.95, .4]);
  // candle inside
  g.lathe([[.052, -.82], [.047, -.665], [0, -.676]], 7, WAX, [0, .6]);
  // snow on the roof, icicles on the brim
  g.grid(10, 3, (u, v) => { const a = u * TAU, r = .072 + v * .195, k = v; return [Math.cos(a) * r, -.225 - .135 * k ** .8 + .045 * Math.sin(Math.PI * Math.min(1, .25 + k * .75)) * (1 + .25 * Math.sin(a * 3 + 1)), Math.sin(a) * r]; }, SNOW, mS);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + .2, l = .04 + .09 * ((k * 37 % 11) / 11); g.lathe([[.001, -l], [.009, 0]], 3, ICE, [0, .12], { at: [Math.cos(a) * .252, -.385, Math.sin(a) * .252] }); }
  return g.build();
}

function glassGeometry() {
  const n = 6, p = [], uv = [], idx = [], rT = .180, rB = .131, yT = -.395, yB = -.822;
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU, b = (k + 1) / n * TAU, o = p.length / 3;
    p.push(Math.cos(a) * rB, yB, Math.sin(a) * rB, Math.cos(b) * rB, yB, Math.sin(b) * rB, Math.cos(b) * rT, yT, Math.sin(b) * rT, Math.cos(a) * rT, yT, Math.sin(a) * rT);
    uv.push(k, 0, k + 1, 0, k + 1, 1, k, 1); idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// One candle, 1 m tall and radius 1: scaled per instance. Drips run down one side, the base melts into a puddle.
function candleGeometry() {
  const g = new Mesher(), seg = 7;
  const rows = [[1.65, -.06], [1.06, .07], [1.0, .95], [.72, .975], [.0, .94]];
  g.grid(seg, rows.length - 1, (u, v) => {
    const k = Math.round(v * (rows.length - 1)), [r0, y0] = rows[k], a = u * TAU;
    const drip = Math.max(0, Math.sin(a * 2 + .6)) ** 3 * .24 + Math.max(0, Math.sin(a * 5 + 2)) ** 4 * .15;
    const run = y0 > .04 && y0 < .97 ? drip * (.35 + .65 * Math.sin(Math.PI * Math.min(1, y0 * 1.05))) : y0 <= .04 ? drip * 1.6 + .2 * Math.sin(a * 3) : 0;
    const lip = k > 1 && k < 4 ? -.075 * Math.max(0, Math.sin(a * 2 + .6)) ** 2 : 0;
    const r = r0 * (1 + run);
    return [Math.cos(a) * r, y0 + lip, Math.sin(a) * r];
  }, WAX, [-1, .55]);
  g.lathe([[.08, .93], [.05, 1.035]], 3, WICK, [0, .9]);
  return g.build();
}

// ------------------------------------------------------------------------------------------------ materials
const SNOW_FN = /* glsl */`
float lh(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float ln(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(lh(i), lh(i+vec3(1,0,0)), f.x), mix(lh(i+vec3(0,1,0)), lh(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(lh(i+vec3(0,0,1)), lh(i+vec3(1,0,1)), f.x), mix(lh(i+vec3(0,1,1)), lh(i+vec3(1,1,1)), f.x), f.y), f.z); }`;

// iron, stone, snow and candle wax in ONE material and one shader: metalness and roughness come per vertex (metalness -1 = wax),
// snow settles on top faces, wax glows below its flame
function lampMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 });
  m.name = 'lamps';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec2 aMR, aGlow; attribute vec3 aBend; varying vec2 vMR; varying vec3 vWp, vG;
        vec3 lampBend(vec3 v, float a){ vec3 k = vec3(aBend.y, 0., -aBend.x); float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float lampA = aBend.z * smoothstep(${BEND0.toFixed(2)}, ${BEND1.toFixed(2)}, position.y);
        if (lampA != 0.) objectNormal = lampBend(objectNormal, lampA);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (lampA != 0.) transformed = lampBend(transformed - vec3(0., ${PIVOT.toFixed(2)}, 0.), lampA) + vec3(0., ${PIVOT.toFixed(2)}, 0.);
        vMR = aMR; vG = vec3(aGlow, position.y);
        #ifdef USE_INSTANCING
          vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
        #else
          vWp = (modelMatrix * vec4(transformed, 1.)).xyz;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vMR; varying vec3 vWp, vG;\n${SNOW_FN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float lWax = step(vMR.x, -.5), lIron = step(.5, vMR.x);
        float lN = ln(vWp * 9.), lF = ln(vWp * 34.);
        vec3 lC = cross(dFdx(vWp), dFdy(vWp)); float lUp = max(0., lC.y / max(length(lC), 1e-8));
        float lSnow = max(smoothstep(.62, .9, lUp + (lN - .5) * .5), smoothstep(.45, .85, lN) * .22) * lIron;
        lSnow = max(lSnow, lWax * smoothstep(.10, -.03, vG.z + (lF - .5) * .16) * .85);
        diffuseColor.rgb *= mix(.72 + .5 * lF, .78 + .35 * lF, lWax);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.38, .47, .62), lSnow);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vMR.y + (lF - .5) * .25, .88, lSnow), .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(vMR.x, 0.) * (1. - lSnow);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float lTop = smoothstep(.30, 1.0, vG.z);
        totalEmissiveRadiance += lWax * mix(vec3(1., .47, .13), vec3(1., .16, .03), vG.y) * vG.x * (lTop * lTop * .82 + .035);`)
      .replace('#include <opaque_fragment>', `float lMax = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));   // a light burns inside: never let it bleach its own housing
        outgoingLight *= mix(min(1., (.34 + (lMax - .34) / (1. + max(0., lMax - .34) * 2.6)) / max(lMax, .001)), 1., lWax);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lamps-5';
  return m;
}

function glassMaterial() {
  return new THREE.ShaderMaterial({
    name: 'lantern-glass', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
    uniforms: {},
    vertexShader: /* glsl */`
      attribute vec4 aOn; varying vec2 vUv; varying vec4 vOn;
      void main(){ vUv = uv; vOn = aOn; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec4 vOn; ${SNOW_FN}
      void main(){
        float pane = floor(vUv.x + vOn.z * 17.); vec2 q = vec2(fract(vUv.x), vUv.y);
        if (lh(vec3(pane, vOn.z * 9., 3.)) < .14 || vOn.y > .5 && lh(vec3(pane, 5., vOn.z)) < .7) {       // broken pane: shards stay in the corners
          float s = min(min(q.x, 1. - q.x) * 2.2, min(q.y, 1. - q.y) * 3.) + (ln(vec3(q * 9., pane)) - .5) * .5;
          if (s > .16) discard;
        }
        float edge = min(min(q.x, 1. - q.x) * 1.5, min(q.y, 1. - q.y));
        float frost = smoothstep(.34, .0, edge + (ln(vec3(q * vec2(7., 11.), pane)) - .5) * .3);
        float d = length((q - vec2(.5, .42)) * vec2(.8, 1.15));
        vec3 gold = mix(vec3(1., .52, .17), vec3(1., .17, .035), vOn.w);            // his fire is red
        vec3 c = gold * (1.15 * exp(-d * 3.6) + .15 + frost * .34) * vOn.x;
        c += vec3(.05, .07, .11) * (frost * .8 + .12);                                              // moonlight on frost
        gl_FragColor = vec4(c, 0.);
      }`,
  });
}

// ------------------------------------------------------------------------------------------------ module
export default function create(G) {
  const group = new THREE.Group(); group.name = 'lamps';
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), AX = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const gy = (x, z) => { const y = groundHeight(x, z); return y === y ? y : 0; };
  const iron = lampMaterial(), n = LAMPS.length;

  // --- posts and lanterns
  const postG = postGeometry(), aBend = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  postG.setAttribute('aBend', aBend);
  const posts = new THREE.InstancedMesh(postG, iron, n);
  const lanterns = new THREE.InstancedMesh(lanternGeometry(), iron, n);
  const glassG = glassGeometry(), aOn = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  glassG.setAttribute('aOn', aOn);
  const glass = new THREE.InstancedMesh(glassG, glassMaterial(), n);
  posts.name = 'lamp-posts'; lanterns.name = 'lanterns'; glass.name = 'lantern-glass'; glass.renderOrder = 10;
  for (const m of [posts, lanterns, glass]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
  posts.userData.staticShadow = true; posts.receiveShadow = true;      // long moon shadows are baked once by the lighting
  group.add(posts, lanterns, glass);

  // a step aside where the gate's masonry and the garlands need the room
  const ASIDE = [null, null, [-24.95, 1.5], [24.95, 1.5], [-6.75, 24.15], [6.75, 24.15]];
  const SPOTS = LAMPS.map((l, i) => { const a = ASIDE[i] || [l.x, l.z]; return { ...l, x: a[0], z: a[1], yaw: Math.atan2(-a[0], -a[1]) }; });
  const lamps = SPOTS.map((l, i) => {
    const yaw = l.yaw + rnd(-.22, .22), pool = flames.addPool(l.x, gy(l.x, l.z) + .06, l.z, 6.4, .34);
    return { i, x: l.x, z: l.z, y0: gy(l.x, l.z) - .06, yaw, lean0: rnd(-.035, .035), tiltX: 0, tiltZ: 0, tilt: 0, tiltV: 0, tiltTo: 0, dx: 0, dz: 1,
      ax: rnd(-.1, .1), az: rnd(-.1, .1), vx: 0, vz: 0, hx: 0, hy: 0, hz: 0, bent: false, pool,
      flame: flames.add(l.x, l.y || 3.6, l.z, { size: .19, shelter: .85, pool, auto: true }), seed: rnd() };
  });
  const list = lamps.map((l) => ({ x: l.x, y: 3.6, z: l.z, on: 0, level: 0, hue: 0 }));   // read by the lighting: real lights follow these

  function placePost(l) {
    Q.setFromAxisAngle(UP, l.yaw);
    AX.set(0, 0, 1); Q2.setFromAxisAngle(AX, l.lean0); Q.multiply(Q2);
    P.set(l.x, l.y0, l.z); posts.setMatrixAt(l.i, M.compose(P, Q, S));
    const c = Math.cos(l.yaw), s = Math.sin(l.yaw), bx = l.dx * c - l.dz * s, bz = l.dx * s + l.dz * c;     // blow direction in the post's own frame
    aBend.setXYZ(l.i, bx, bz, l.tilt); aBend.needsUpdate = true;
    AX.set(bz, 0, -bx); V.set(HINGE[0], HINGE[1] - PIVOT, HINGE[2]).applyAxisAngle(AX, l.tilt); V.y += PIVOT; V.applyMatrix4(M); l.hx = V.x; l.hy = V.y; l.hz = V.z;
    posts.instanceMatrix.needsUpdate = true;
  }
  lamps.forEach(placePost);

  // --- candle banks
  const spots = [];          // {x, z, y, r (radius), h, pool}
  const bank = (cx, cz, count, spread, { y = gy(cx, cz), ground = true, face = Math.atan2(-cx, -cz), poolR = 2.6, power = .42, big = 1, line = 0 } = {}) => {
    const pool = flames.addPool(cx, y + .05, cz, poolR, power), placed = [];
    for (let k = 0, tries = 0; k < count && tries < count * 14; tries++) {
      const r = spread * Math.sqrt(rnd()), a = rnd(TAU), rad = rnd(.045, .085) * big;
      let ox = Math.cos(a) * r, oz = Math.sin(a) * r;
      if (line) { ox = rnd(-line, line); oz = rnd(-.16, .16) * spread; }
      const x = cx + Math.cos(face) * ox + Math.sin(face) * oz, z = cz - Math.sin(face) * ox + Math.cos(face) * oz;
      if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + rad + .03)) continue;
      const near = 1 - Math.min(1, Math.hypot(ox, oz) / (spread + line + .001));
      const h = (.10 + rnd(.16) + near * rnd(.10, .42)) * big;
      placed.push({ x, z, r: rad }); spots.push({ x, z, y: ground ? gy(x, z) - .03 : y, r: rad, h, pool }); k++;
    }
  };
  // below every candy-cane column, on the arena side of the kerb and on top of it
  for (const c of COLUMNS) {
    const l = Math.hypot(c.x, c.z), ux = c.x / l, uz = c.z / l, side = c.i % 2 ? 1 : -1;
    if (SPOTS.some((q) => Math.hypot(q.x - ux * 24.9, q.z - uz * 24.9) < 1.2)) continue;
    bank(ux * (WALL.r - .72) - uz * side * .5, uz * (WALL.r - .72) + ux * side * .5, c.broken ? 11 : 6 + c.i * 5 % 4, .55, { poolR: 2.9 });
  }
  // two altars of light left and right of the way in
  for (const s of [-1, 1]) bank(GATE.x + s * (GATE.w / 2 + .75), GATE.z - 1.1, 13, .7, { poolR: 3.6, power: .5, big: 1.25 });
  // a few stubs at the foot of each lamp
  for (const l of SPOTS) { const d = Math.hypot(l.x, l.z); bank(l.x - l.x / d * .62, l.z - l.z / d * .62, 4, .3, { poolR: 1.7, power: .2, big: .85 }); }
  // up the cathedral steps: two long rows that lead the eye to the door
  const st = FACADE.steps, nStep = 5;
  for (let k = 0; k < nStep; k++) for (const s of [-1, 1]) {
    const f = (k + .5) / nStep, z = st.z0 + (st.z1 - st.z0) * f, y = st.y1 * f;
    bank(FACADE.x + s * (st.w / 2 - 1.2 - k * .25), z, 3, .5, { y, ground: false, face: 0, line: .8, poolR: 2.4, power: .4, big: 1.7 });
  }

  const count = spots.length;
  const candleG = candleGeometry(), aGlow = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
  candleG.setAttribute('aGlow', aGlow);
  const candles = new THREE.InstancedMesh(candleG, iron, count);
  candles.name = 'candles'; candles.receiveShadow = true;
  spots.forEach((s, i) => {
    Q.setFromEuler(new THREE.Euler(rnd(-.05, .05), rnd(TAU), rnd(-.05, .05)));
    candles.setMatrixAt(i, M.compose(P.set(s.x, s.y - .01, s.z), Q, V.set(s.r, s.h, s.r)));
    s.flame = flames.add(s.x, s.y + s.h * 1.02, s.z, { size: Math.min(.2, .085 + s.r * .9), pool: s.pool });
  });
  candles.computeBoundingSphere();
  group.add(candles, flames.object);
  G.scene.add(group);

  // --- reactions
  let phase = 1, darkSince = -1, coldA = 0, turning = -1, owed = 0, beat = 0;
  const xz = (e) => { const p = e && (e.pos || e); return p && p.x === p.x && p.x !== undefined ? p : null; };
  function impact(x, z, power, r = 4) {
    flames.blowOut(x, z, 3 + r * .6 + power * 7, Math.min(1.3, .25 + power));
    for (const l of lamps) {
      const dx = l.hx - x, dz = l.hz - z, d = Math.hypot(dx, dz) + .01, k = power * Math.exp(-d / 11) * 4.2;
      l.vx += dx / d * k; l.vz += dz / d * k;
      const px = l.x - x, pz = l.z - z, pd = Math.hypot(px, pz) + .01;
      if (!l.bent && power >= .5 && pd < 1.9 + Math.min(2, r * .35)) {        // he hit the post itself
        l.bent = true; l.dx = px / pd; l.dz = pz / pd; l.tiltTo = .62 + rnd(.3); l.tiltV = 2.6 + power * 1.6;
        l.vx += l.dx * 4; l.vz += l.dz * 4;
        G.audio?.play?.('ironRing', { pos: { x: l.x, y: 2, z: l.z } });
      }
    }
  }
  const on = (name, fn) => G.bus?.on?.(name, fn);
  on('impact', (e) => { const p = xz(e); if (p) impact(p.x, p.z, e.power ?? .5, e.r ?? 4); });
  on('boss:step', (e) => { const p = xz(e); if (p) flames.blowOut(p.x, p.z, 3.2, .1 * (e.weight ?? 1)); });
  on('player:roll', () => { const p = G.player?.pos; if (p) flames.blowOut(p.x, p.z, 1.5, .5); });
  on('player:swing', () => { const p = G.player?.pos; if (p) flames.blowOut(p.x + Math.sin(G.player.yaw || 0), p.z + Math.cos(G.player.yaw || 0), 1.5, .34); });
  on('player:deflect', () => flames.pulse(.55));
  on('player:perfect', () => flames.pulse(.8));
  on('boss:stagger', () => flames.pulse(1));
  on('list:entry', (e) => flames.pulse(e && e.good ? .7 : -.55));              // he writes: the light flinches
  on('player:death', () => { const p = G.player?.pos || { x: 0, z: 0 }; flames.darkness(2.6, p.x, p.z); });
  on('cine:intro', (e) => { if (e?.beat === 'plant') { impact(0, -8, .35, 3); flames.pulse(1); } });
  on('p2:start', () => { turning = G.time; });
  on('p2:end', () => { turning = -1; });
  on('player:heal', () => flames.pulse(.35));
  on('p2:dark', () => { flames.darkness(1, 0, -30); darkSince = G.time; });
  const burnRed = () => { if (phase === 2) return; phase = 2; darkSince = turning = -1; flames.setPhase(2, true); flames.relight(.7, 0, 0); flames.pulse(1); for (const l of lamps) { l.vx += rnd(-2, 2); l.vz += rnd(-2, 2); } };
  on('p2:roar', burnRed);
  // the end: his fire dies with him, then the gold comes back outward from where he fell
  let endAt = null;
  on('boss:death', () => { const p = G.boss?.pos; endAt = { x: p?.x || 0, z: p?.z || 0 }; flames.darkness(1.4, endAt.x, endAt.z); phase = 1; });
  const goldAgain = () => { if (!endAt) return; flames.setPhase(1, true); flames.relight(4, endAt.x, endAt.z); endAt = null; };
  on('kill:letgo', goldAgain); on('kill:dawn', goldAgain); on('won:show', goldAgain);

  function update(dt) {
    if (G.state === 'title' || G.state === 'boot') dt = G.rdt;               // the menu has no game time
    if (!(dt > 0)) return;
    owed += dt; if (++beat & 1) return;                                       // every second frame with twice the step
    dt = Math.min(owed, .1); owed = 0;
    // jumped straight into phase 2, or the transition was skipped
    if (phase === 1 && G.state === 'fight' && (G.boss?.phase ?? 1) >= 2 && !endAt && (turning < 0 || G.time - turning > 14)) burnRed();
    if (phase === 1 && darkSince >= 0 && G.time - darkSince > 6 && G.state !== 'dead') { darkSince = -1; flames.relight(.8); }
    // at the edge of death the flames near you shrink: the cold comes closer
    const p = G.player, low = p && p.maxHp && G.state === 'fight' ? Math.max(0, 1 - p.hp / p.maxHp / .35) : 0;
    coldA += (Math.min(1, low * 1.3) - coldA) * Math.min(1, dt * 2);
    if (p?.pos) flames.cold(p.pos.x, p.pos.z, 13, coldA);

    const gL = 9.81 / .7, w = update.w || (update.w = { x: 0, y: 0, z: 0 });
    for (const l of lamps) {
      if (l.bent && (l.tilt !== l.tiltTo || l.tiltV !== 0)) {
        l.tiltV += (3 + 7 * l.tilt) * dt; l.tilt += l.tiltV * dt;
        if (l.tilt > l.tiltTo) {
          l.tilt = l.tiltTo;
          if (l.tiltV > 1.2) {
            l.tiltV *= -.22; l.vx += rnd(-3, 3); l.vz += rnd(-3, 3);
            if (flames.isLit(l.flame) || !l.dead) { l.dead = true; flames.out(l.flame); V.set(l.hx, l.hy - .5, l.hz); G.fx?.burst?.('glass', V, { n: 16, speed: 3 }); G.fx?.burst?.('embers', V, { n: 10, speed: 2 }); G.audio?.play?.('lanternBreak', { pos: { x: l.hx, y: l.hy, z: l.hz } }); }
          } else l.tiltV = 0;
        }
        placePost(l);
      }
      // the lantern is a pendulum in the wind
      wind.at(l.hx, l.hy, l.hz, w);
      const steps = dt > .02 ? Math.ceil(dt / .02) : 1, h = dt / steps, damp = Math.exp(-h * .75);
      for (let k = 0; k < steps; k++) {
        l.vx = (l.vx + (-gL * Math.sin(l.ax) + w.x * .62) * h) * damp; l.vz = (l.vz + (-gL * Math.sin(l.az) + w.z * .62) * h) * damp;
        l.ax += l.vx * h; l.az += l.vz * h;
      }
      if (Math.abs(l.ax) > 1.15) { l.ax = Math.sign(l.ax) * 1.15; l.vx *= -.4; } if (Math.abs(l.az) > 1.15) { l.az = Math.sign(l.az) * 1.15; l.vz *= -.4; }
      V.set(-Math.sin(l.ax), Math.cos(l.ax) * Math.cos(l.az), -Math.sin(l.az)).normalize();      // from flame up to the hinge
      Q2.setFromUnitVectors(UP, V); Q.setFromAxisAngle(UP, l.yaw).premultiply(Q2);
      P.set(l.hx, l.hy, l.hz); M.compose(P, Q, S); lanterns.setMatrixAt(l.i, M); glass.setMatrixAt(l.i, M);
      const fx = l.hx - V.x * FLAME_DROP, fy = l.hy - V.y * FLAME_DROP, fz = l.hz - V.z * FLAME_DROP;
      flames.move(l.flame, fx, fy, fz); flames.movePool(l.pool, fx, l.y0 + .12, fz);
      const e = list[l.i]; e.x = fx; e.y = fy; e.z = fz; e.on = flames.level(l.flame); e.level = flames.steady(l.flame); e.hue = flames.hue(l.flame);
      aOn.setXYZW(l.i, e.on, l.dead ? 1 : 0, l.seed, e.hue);
    }
    lanterns.instanceMatrix.needsUpdate = glass.instanceMatrix.needsUpdate = aOn.needsUpdate = true;
    const mu = G.music, lv = mu?.level || 0;                                   // the light breathes with the orchestra
    flames.breathe(phase > 1 ? .16 * (mu?.barPulse || 0) * lv : .06 * (mu?.beatPulse || 0) * lv);
    flames.update(dt);
    const g = aGlow.array;
    for (let i = 0; i < count; i++) { const f = spots[i].flame; g[i * 2] = flames.level(f); g[i * 2 + 1] = flames.hue(f); }
    aGlow.needsUpdate = true;
  }

  return {
    group, list, flames, impact, update,
    get lit() { return flames.litCount; },
    reset() {
      phase = 1; darkSince = turning = -1; coldA = 0; endAt = null; flames.reset();
      for (const l of lamps) { l.bent = l.dead = false; l.tilt = l.tiltV = l.tiltTo = 0; l.ax = l.az = l.vx = l.vz = 0; placePost(l); flames.light(l.flame, .1); }
    },
  };
}
