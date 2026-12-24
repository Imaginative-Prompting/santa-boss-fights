// @module key=bossEyes order=340
// The boss's eyes, breath and the light inside him. He WATCHES: the eyes follow the player (and what the player does),
// narrow, widen, blink, burn. Before every attack they tell the player what is coming:
//   gold star on the weapon = it can be deflected       red cross = it can't, get out of the way
// Costs 5 draw calls: eyeballs, lids, glows, light trails, breath.
import * as THREE from 'three';
import { uniforms as BOSS } from './materials.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const lin = (hex) => new THREE.Color(hex);

// Where the eyes sit, in the space of the 'head' bone (metres). face.js may change this with setSockets().
// Numbers from the head sculpt: eyeball centres, eyeball radius, the line between his lips.
export const SOCKETS = { x: 0.096, y: 0.230, z: 0.218, r: 0.041, mouth: [0, 0.01, 0.41], skin: '#6b463a' };

const GOLD = lin('#FFD27A'), RED = new THREE.Color(1, 0.085, 0.010), WARM = lin('#FFD394'), EMBER = lin('#FF6A1E'), FLAME = lin('#FFB060');

// ------------------------------------------------------------------------------------------------ small helpers

/** 128x128 tileable noise: R soft clouds, G ridges (veins, cracks), B fine grain. */
function makeNoise() {
  const S = 128, data = new Uint8Array(S * S * 4);
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const grids = [];
  for (let o = 0; o < 10; o++) { const n = 4 << (o % 5); grids.push({ n, v: Float32Array.from({ length: n * n }, rnd) }); }
  const at = (g, x, y) => {
    const n = g.n, fx = x * n, fy = y * n, x0 = Math.floor(fx), y0 = Math.floor(fy);
    let u = fx - x0, v = fy - y0; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = x0 % n, b = (x0 + 1) % n, c = (y0 % n) * n, d = ((y0 + 1) % n) * n, m = g.v;
    return (m[a + c] * (1 - u) + m[b + c] * u) * (1 - v) + (m[a + d] * (1 - u) + m[b + d] * u) * v;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = (y * S + x) * 4;
    let f = 0, r = 0, w = 0.5;
    for (let o = 0; o < 5; o++) { f += at(grids[o], u, v) * w; r += (1 - Math.abs(at(grids[o + 5], u, v) * 2 - 1)) * w; w *= 0.5; }
    data[i] = clamp((f - 0.24) * 1.9) * 255; data[i + 1] = clamp(r * 1.03) * 255;
    data[i + 2] = at(grids[4], u, v) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Eyeball of radius 1 looking along +Z, with the bulge of the cornea and exact normals. */
function eyeballGeometry() {
  const g = new THREE.SphereGeometry(1, 36, 30); g.rotateX(Math.PI / 2);
  const p = g.attributes.position, n = g.attributes.normal, W = 0.64, H = 0.075;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = clamp(p.getZ(i), -1, 1), th = Math.acos(z), ph = Math.atan2(y, x);
    const s = Math.max(0, 1 - (th / W) ** 2), r = 1 + H * s * s, d = H * 2 * s * (-2 * th / (W * W));
    const st = Math.sin(th), ct = Math.cos(th), cp = Math.cos(ph), sp = Math.sin(ph);
    p.setXYZ(i, r * st * cp, r * st * sp, r * ct);
    let nx = r * st * cp - d * ct * cp, ny = r * st * sp - d * ct * sp, nz = r * ct + d * st;
    const l = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / l, ny / l, nz / l);
  }
  return g;
}

/** Upper lid: a wedge of a sphere between two half planes through the X axis; its edge lies at angle 0 (straight ahead). */
function lidGeometry() {
  const U = 26, rows = [[1.012, 0.03], [1.04, -0.012], [1.078, 0.0], [1.095, 0.07], [1.098, 0.22], [1.08, 0.42], [1.045, 0.55], [1.09, 0.70], [1.115, 1.0], [1.115, 1.5], [1.1, 2.0]];
  const pos = [], col = [], idx = [], c = new THREE.Color(), edge = lin('#b4574a'), crease = lin('#4a2620'), white = lin('#ffffff');
  rows.forEach(([r, a], j) => {
    for (let i = 0; i <= U; i++) {
      const u = (i / U) * Math.PI, wr = r + 0.012 * Math.sin(i * 0.72 + j * 1.9) * (j > 3 ? 1 : 0);
      pos.push(Math.cos(u) * wr * 1.02, Math.sin(u) * Math.sin(a) * wr, Math.sin(u) * Math.cos(a) * wr);
      if (j < 3) c.copy(edge).lerp(white, j * 0.2); else if (j === 6) c.copy(crease); else c.copy(white).multiplyScalar(j === 5 || j === 7 ? 0.72 : 0.94);
      col.push(c.r, c.g, c.b);
    }
  });
  const w = U + 1;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < U; i++) { const a = j * w + i, b = a + 1, d = a + w, e = d + 1; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------------------------------------ materials

function eyeMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0 });
  m.name = 'bossEye';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEyeP; varying vec3 vEyeN; varying vec3 vEyeV;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          mat4 eyeM = modelMatrix;
          #ifdef USE_INSTANCING
            eyeM = modelMatrix * instanceMatrix;
          #endif
          vEyeP = position; vEyeN = normal;
          vEyeV = (cameraPosition - (eyeM * vec4(position, 1.)).xyz) * mat3(eyeM);
        }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vEyeP; varying vec3 vEyeN; varying vec3 vEyeV;
        uniform sampler2D uNoise; uniform float uFire, uGlow, uPupil, uEyeT, uShade; uniform vec3 uTell;
        vec3 eyeCol, eyeEmi; float eyeRough;
        void shadeEye() {
          vec3 V = normalize(vEyeV), N = normalize(vEyeN), R = refract(-V, N, .75);
          vec2 q = vEyeP.xy; float zi = .8;
          if (vEyeP.z > zi && R.z < -.05) q += R.xy * ((zi - vEyeP.z) / R.z);
          float r = vEyeP.z > 0. ? length(q) / .5 : 9.;
          float a = atan(q.y, q.x) / 6.2831853;
          // the pupil: round in a man, a flat slit in a reindeer
          vec2 pq = q / .5; pq = mix(pq, vec2(pq.x * .52, pq.y * 2.3), uFire);
          float pr = length(pq);
          float pupil = smoothstep(uPupil + .05, uPupil - .03, pr);
          float iris = smoothstep(1.03, .93, r);
          float f1 = textureLod(uNoise, vec2(a * 5., r * .22 - uFire * uEyeT * .12), 0.).r;
          float f2 = textureLod(uNoise, vec2(a * 13., r * .12 + .37), 0.).g;
          float fib = mix(f1, f2, .55);
          // sclera: old ivory, red veins creeping in from the corners
          float vein = smoothstep(.80, .93, textureLod(uNoise, vEyeP.xy * .55 + vec2(.2, vEyeP.x * .3), 0.).g) * smoothstep(.45, 1., length(vEyeP.xy));
          vec3 white = mix(vec3(.46, .40, .32), vec3(.36, .05, .03), vein * .9);
          white *= mix(.45, 1., smoothstep(1.02, .3, length(vEyeP.xy)));
          vec3 irisC = mix(vec3(.05, .032, .015), vec3(.50, .30, .09), smoothstep(.2, .85, fib));
          irisC = mix(irisC, vec3(.95, .55, .16), smoothstep(.66, .40, r) * .6);
          irisC *= mix(1., .07, smoothstep(.70, .97, r));
          vec3 coal = vec3(.018, .013, .011);
          vec3 base = mix(white, irisC, iris);
          base = mix(base, coal, uFire);
          eyeCol = mix(base, vec3(.004), pupil * iris) * uShade;
          // light from inside
          float inner = iris * (1. - pupil);
          vec3 e1 = vec3(1., .66, .26) * inner * (.04 + .9 * fib * smoothstep(.95, .35, r)) * .9;
          float crack = smoothstep(.72, .95, textureLod(uNoise, vEyeP.xy * .7 + vec2(0., uEyeT * .02), 0.).g);
          vec3 e2 = mix(vec3(1., .16, .02), vec3(1., .62, .20), smoothstep(.95, .3, r)) * inner * (.5 + 1.6 * fib) * 5.;
          e2 += vec3(1., .20, .03) * crack * (1. - iris) * 2.2;
          eyeEmi = mix(e1, e2, uFire) * uGlow + uTell * (inner + .25);
          eyeRough = mix(.09, .3, iris * .0 + uFire * .5);
        }`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nshadeEye(); diffuseColor.rgb = eyeCol;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = eyeRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = eyeEmi;');
  };
  return m;
}

// Glows: billboards that add light. kind 0 halo, 1 four-pointed star (gold: turn it aside), 1.7 hollow X (red: get away), 2 fire breath glow, 3 flame licking up.
const GLOW_MAX = 12;
function glowMaterial(U) {
  return new THREE.ShaderMaterial({
    name: 'bossGlow', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: `
      attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iPar; attribute vec2 iExt;
      varying vec2 vP; varying vec3 vC; varying float vK; varying float vS;
      void main() {
        vP = position.xy; vC = iCol.rgb; vK = iCol.a; vS = iExt.y;
        vec4 mv = viewMatrix * vec4(iPos, 1.);
        float d = max(length(mv.xyz), .05), s = max(iPar.x, d * iExt.x);
        float c = cos(iPar.y), n = sin(iPar.y);
        vec2 q = position.xy; if (vK > 2.5) q.y += .82;
        q.x *= iPar.z; q = vec2(c * q.x - n * q.y, n * q.x + c * q.y) * s;
        vec4 p = projectionMatrix * vec4(mv.xy + q, mv.z, 1.);
        vec4 z = projectionMatrix * vec4(mv.xyz * (1. - min(.85, iPar.w / d)), 1.);
        p.z = z.z / z.w * p.w;
        gl_Position = dot(iCol.rgb, vec3(1.)) < .0005 ? vec4(2., 2., 2., 1.) : p;
      }`,
    fragmentShader: `
      uniform sampler2D uNoise; uniform float uEyeT;
      varying vec2 vP; varying vec3 vC; varying float vK; varying float vS;
      void main() {
        float r = length(vP), g = 0.; vec3 tint = vec3(1.);
        if (vK < .5) { float k = max(0., 1. - r); g = k * k * k * .8 + exp(-r * r * 60.) * 1.2; }
        else if (vK < 1.5) {
          vec2 a = abs(vP), b = abs(vec2(vP.x + vP.y, vP.x - vP.y)) * .7071;
          float k = max(0., 1. - r);
          g = exp(-a.y * mix(26., 190., a.x)) * pow(max(0., 1. - a.x), 2.) + exp(-a.x * mix(26., 190., a.y)) * pow(max(0., 1. - a.y), 2.);
          g += .35 * (exp(-b.y * mix(40., 260., b.x)) * pow(max(0., 1. - b.x * 2.2), 2.) + exp(-b.x * mix(40., 260., b.y)) * pow(max(0., 1. - b.y * 2.2), 2.));
          g += exp(-r * r * 260.) * 1.8 + k * k * k * .07; tint = mix(vec3(1.), vec3(1.2) + .5 * (1. - vC / max(vC.r, .001)) * vec3(1., .62, .45), exp(-r * r * 220.));
        } else if (vK < 1.8) {   // red: four broken blades of an X with nothing in the middle. It says "don't" without its colour.
          vec2 b = abs(vec2(vP.x + vP.y, vP.x - vP.y)) * .7071;
          float t = max(b.x, b.y), w = min(b.x, b.y), n = texture2D(uNoise, vP * .9 + .37).r - .5;
          float wd = max(.002, (.15 * pow(max(0., 1. - t), .8) + n * .05) * smoothstep(.14, .42, t));
          float blade = (1. - smoothstep(wd * .4, wd, w)) * smoothstep(.15, .26, t) * (1. - smoothstep(.80, .98, t));
          g = blade * (1.25 - t * .55) + exp(-w * 24.) * smoothstep(.14, .32, t) * pow(max(0., 1. - t), 1.5) * .30 + .06 * pow(max(0., 1. - r), 2.);
          tint = mix(vec3(1.), vec3(1.1, 2.2, 2.6), blade * (1. - smoothstep(.2, .62, t)) * .5);
        } else if (vK < 2.5) {
          float n = texture2D(uNoise, vP * .22 + vec2(vS, -uEyeT * .7)).r;
          float k = max(0., 1. - r * (1.25 - .5 * n)); g = k * k * (0.6 + n);
        } else {
          vec2 p = vP; float y = p.y * .5 + .5;
          float n = texture2D(uNoise, vec2(p.x * .22 + vS, y * .42 - uEyeT * 1.15)).r, m = texture2D(uNoise, vec2(p.x * .5 - vS, y * .7 - uEyeT * 1.9)).r;
          p.x += (n - .5) * y * 1.1;
          float w = mix(.36, .03, pow(max(y, 0.), .7)) * smoothstep(0., .12, y + .05);
          float f = smoothstep(w, w * .15, abs(p.x)) * smoothstep(.95, .35, y + (m - .4) * .75);
          g = f * (1.2 - y * .7); tint = mix(vec3(1.25, 1.15, 1.), vec3(1., .55, .4), y);
        }
        g *= smoothstep(1., .86, max(abs(vP.x), abs(vP.y)));
        gl_FragColor = vec4(vC * tint * g, 1.);
      }`,
  });
}

function trailMaterial() {
  return new THREE.ShaderMaterial({
    name: 'bossEyeTrail', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aC; varying vec4 vC; void main(){ vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec4 vC; void main(){ float e = 1. - abs(vC.a); gl_FragColor = vec4(vC.rgb * e * e * (1. + 2. * e * e * e), 1.); }`,
  });
}

function breathMaterial(U) {
  return new THREE.ShaderMaterial({
    name: 'bossBreath', transparent: true, depthWrite: false, uniforms: U,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec4 iPos; attribute vec4 iPar; varying vec2 vP; varying vec4 vA; varying float vD;
      void main() {
        vP = position.xy; vA = vec4(iPos.w, iPar.yzw);
        vec4 mv = viewMatrix * vec4(iPos.xyz, 1.);
        float c = cos(iPar.y * 40. + iPos.w), n = sin(iPar.y * 40. + iPos.w);
        mv.xy += vec2(c * position.x - n * position.y, n * position.x + c * position.y) * iPar.x;
        vD = smoothstep(.6, 2.2, -mv.z);
        gl_Position = iPos.w >= 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D uNoise; varying vec2 vP; varying vec4 vA; varying float vD;
      void main() {
        float age = vA.x, seed = vA.y, heat = vA.z, dens = vA.w, r = length(vP);
        float n = texture2D(uNoise, vP * .19 + seed * 7.).r, m = texture2D(uNoise, vP * .42 + seed * 3. + age * .08).r;
        float body = smoothstep(1., .15, r + (n - .5) * .8);
        float wisp = smoothstep(age * .62, age * .62 + .42, m * .55 + n * .45);
        float a = body * wisp * smoothstep(0., .07, age) * pow(max(1. - age, 0.), 1.35) * dens * vD;
        a *= smoothstep(1., .8, r);
        vec3 cold = vec3(.50, .60, .82) * .62, smoke = vec3(.020, .016, .014);
        float hot = heat * pow(max(0., 1. - age * 2.1), 2.);
        vec3 c = mix(cold, smoke, heat) + vec3(1., .30, .06) * hot * (.6 + 2.2 * n) * 1.6;
        gl_FragColor = vec4(c * a, a * mix(.85, 1., heat));
      }`,
  });
}

// ------------------------------------------------------------------------------------------------ the module

export default function create(G) {
  const noise = makeNoise();
  const U = {
    uNoise: { value: noise }, uFire: { value: 0 }, uGlow: { value: 1 }, uPupil: { value: 0.36 },
    uEyeT: { value: 0 }, uShade: { value: 1 }, uTell: { value: new THREE.Color(0, 0, 0) },
  };
  const sock = { ...SOCKETS, mouth: [...SOCKETS.mouth] };

  const root = new THREE.Group(); root.name = 'bossEyes';           // child of the head bone
  const balls = new THREE.InstancedMesh(eyeballGeometry(), eyeMaterial(U), 2); balls.frustumCulled = false; balls.name = 'bossEyeballs';
  const lidMat = new THREE.MeshStandardMaterial({ color: sock.skin, vertexColors: true, roughness: 0.52, metalness: 0, side: THREE.DoubleSide }); lidMat.name = 'bossLid';
  const lids = new THREE.InstancedMesh(lidGeometry(), lidMat, 4); lids.frustumCulled = false; lids.name = 'bossLids';
  root.add(balls, lids);

  // --- glows
  const quad = new THREE.PlaneGeometry(2, 2);
  const instanced = (max, attrs, mat, name) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    const out = {};
    for (const [k, n] of Object.entries(attrs)) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); out[k] = a; }
    g.instanceCount = max;
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = name;
    return { mesh, ...out };
  };
  const glow = instanced(GLOW_MAX, { iPos: 3, iCol: 4, iPar: 4, iExt: 2 }, glowMaterial(U), 'bossGlow'); glow.mesh.renderOrder = 62;
  const setGlow = (i, kind, p, col, k, size, rot = 0, stretch = 1, pull = 0.2, min = 0, seed = 0) => {
    glow.iPos.setXYZ(i, p.x, p.y, p.z); glow.iCol.setXYZW(i, col.r * k, col.g * k, col.b * k, kind);
    glow.iPar.setXYZW(i, size, rot, stretch, pull); glow.iExt.setXY(i, min, seed);
  };

  // --- light trails of the two eyes
  const TN = 26, LIFE = 0.3, trail = { n: 0, clock: 0, on: 0, line: new Float32Array(TN * 3), raw: Array.from({ length: 48 }, () => ({ t: 0, p: [new THREE.Vector3(), new THREE.Vector3()] })) };
  const tg = new THREE.BufferGeometry();
  const tPos = new THREE.BufferAttribute(new Float32Array(TN * 2 * 2 * 3), 3), tCol = new THREE.BufferAttribute(new Float32Array(TN * 2 * 2 * 4), 4);
  tPos.setUsage(THREE.DynamicDrawUsage); tCol.setUsage(THREE.DynamicDrawUsage);
  tg.setAttribute('position', tPos); tg.setAttribute('aC', tCol);
  { const ix = []; for (let e = 0; e < 2; e++) for (let i = 0; i < TN - 1; i++) { const a = (e * TN + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } tg.setIndex(ix); }
  const trailMesh = new THREE.Mesh(tg, trailMaterial()); trailMesh.frustumCulled = false; trailMesh.name = 'bossEyeTrail'; trailMesh.renderOrder = 61;

  // --- breath
  const BN = 44, br = instanced(BN, { iPos: 4, iPar: 4 }, breathMaterial(U), 'bossBreath'); br.mesh.renderOrder = 58;
  const puffs = Array.from({ length: BN }, () => ({ life: 0, age: 1, v: new THREE.Vector3(), p: new THREE.Vector3(), s: 0, g: 0, seed: 0, heat: 0, dens: 0 }));
  let puffAt = 0;
  for (let i = 0; i < BN; i++) br.iPos.setXYZW(i, 0, -50, 0, 1);
  G.scene?.add(glow.mesh, trailMesh, br.mesh);

  // --- state
  const S = {
    phase: 1, fire: 0, fireTo: 0, dim: 1, dimTo: 1, mood: 'watch', moodT: 0, open: 1, low: 0.5, angry: 0.3, pupil: 0.36,
    blink: 0, nextBlink: 2, look: [0, 0], fix: new THREE.Vector3(), fixT: 0, wander: 1, flare: 0, breath: 0, puffDebt: 0, puffPow: 0, say: 0, sayT: 0, worn: 0, glance: 0, close: 0, closeTo: 0, leanX: 0, flameH: 0.07, fixOn: null,
    stunned: 0, dead: false, roar: 0, hush: 0, loudT: 0, read: 0, lens: 0, lamp: null, lampName: '', lampK: 0,
  };
  const glints = Array.from({ length: 4 }, () => ({ t: 9, dur: 0.4, kind: 'gold', at: 'eyes', wait: 0 }));
  const MOOD = { //  upper lid, lower lid, angry tilt, pupil
    watch: [0.78, 0.42, 0.34, 0.36], calm: [0.52, 0.34, 0.05, 0.40], anger: [0.66, 0.62, 0.72, 0.28], scorn: [0.40, 0.66, 0.58, 0.24],
    surprise: [1.18, 0.75, -0.18, 0.46], attack: [0.74, 0.55, 0.66, 0.46], stunned: [0.36, 0.30, -0.2, 0.5], pain: [0.12, 0.70, 0.5, 0.3], dead: [0.30, 0.25, -0.15, 0.55],
  };

  // --- scratch
  const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), one = new THREE.Vector3();
  const headInv = new THREE.Matrix4(), fwd = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0), mouth = new THREE.Vector3(), chestP = new THREE.Vector3(), camP = new THREE.Vector3(), wpn = new THREE.Vector3();
  const eyeW = [new THREE.Vector3(), new THREE.Vector3()], eyePrev = new THREE.Vector3(), col = new THREE.Color();
  const dissolve = BOSS.uBDissolve;      // 0 solid .. 1 gone, shared by everything he is made of
  let head = null, jaw = null, chest = null;

  const rnd = (a, b) => a + Math.random() * (b - a);
  const bone = (n) => { const b = G.boss?.bones?.[n] || G.bossBody?.bones?.[n] || G.boss?.rig?.bones?.[n] || G.boss?.group?.getObjectByName?.(n); return b?.isObject3D ? b : null; };
  function attach() {
    if (head) return true;
    head = bone('head'); if (!head) return false;
    jaw = bone('jaw'); chest = bone('chest'); head.add(root); return true;
  }

  // ---------------------------------------------------------------- what the others can call
  const api = {
    root, sockets: sock, fire: U.uFire, state: S, eyeWorld: eyeW, mouthWorld: mouth,
    /** Head sculptor: where the eyes go, in head bone space. {x,y,z,r,mouth,skin} */
    setSockets(o) { Object.assign(sock, o); if (o.skin) lidMat.color.set(o.skin); },
    /** The star that announces an attack. kind 'gold' = deflect it, 'red' = dodge it. at 'eyes' | 'crozier' | 'sack' | 'antlers' | Vector3. */
    glint(kind = 'gold', at = 'eyes', wait = 0, dur) {
      const g = glints.reduce((a, b) => (b.t - b.dur > a.t - a.dur ? b : a));
      g.t = -wait; g.kind = kind; g.at = at; g.dur = dur || (kind === 'red' ? 0.62 : 0.34); return api;
    },
    /** watch calm anger scorn surprise attack stunned pain dead; for `sec` seconds, then back to watching. */
    mood(name, sec = 0.8) { if (MOOD[name] && !S.dead) { S.mood = name; S.moodT = sec; } return api; },
    /** One puff of breath, or of fire once he burns. power 0..1. */
    exhale(power = 0.5, n = 0) { S.puffDebt += (n || 3 + power * 9); S.puffPow = Math.max(S.puffPow || 0, power); return api; },
    /** 0 = the light in him is out, 1 = normal, above that = blazing. */
    setDim(x, now) { S.dimTo = x; if (now) S.dim = x; return api; },
    setPhase(n, now) { S.phase = n; S.fireTo = n > 1 ? 1 : 0; if (now) S.fire = S.fireTo; return api; },
    /** The big roar. For the first `hush` seconds only his eyes and his throat burn, so that a close shot still shows a face. */
    roar(sec = 1.8, hush = 0) { S.roar = sec; S.hush = hush; api.mood('surprise', sec); return api; },
    flare(x = 1) { S.flare = Math.max(S.flare, x); return api; },
  };

  // ---------------------------------------------------------------- he reacts to what happens
  const on = (n, f) => G.bus?.on?.(n, (p) => f(p || {}));
  on('boss:move', (p) => { api.mood('attack', (p.windup || 0.8) + 0.5); S.wander = 0; api.exhale(0.25); });
  on('boss:active', () => { api.exhale(0.8); S.flare = Math.max(S.flare, 0.35); });
  on('boss:recover', () => { S.wander = 1; api.exhale(0.45); });
  on('boss:hurt', (p) => { if (S.dead) return; S.blink = Math.max(S.blink, 0.16); if (p.crit || p.heavy) { api.mood('pain', 0.5); api.exhale(0.6); } });
  on('boss:stagger', (p) => { S.stunned = p.dur || 3.6; S.roar = S.hush = 0; api.exhale(1); });
  on('boss:recovered', () => { S.stunned = 0; }); on('boss:rise', () => { S.stunned = 0; api.mood('anger', 1.2); });
  on('boss:phase', (p) => { if (!(p.n > 1)) return api.setPhase(1).setDim(1); S.phase = 2; if (G.state !== 'transition') api.setPhase(2); });
  on('p2:start', () => { api.setDim(0.35); S.stunned = 1.4; });
  on('p2:coal', () => api.mood('calm', 2)); on('p2:eat', () => api.mood('scorn', 1)); on('p2:dark', () => { api.setDim(0, true); S.stunned = 0; });
  on('p2:ignite', () => { api.setPhase(2); api.setDim(1.25); S.flare = 1.4; api.exhale(0.8); api.mood('anger', 2); });
  on('p2:roar', (p) => api.roar(p.full ? 1.9 : 1.2, p.full && !p.skipped ? 0.66 : 0)); on('p2:look', () => { api.mood('scorn', 1.6); api.setDim(1); S.flare = 0.8; api.setPhase(2); }); on('p2:end', () => { api.setPhase(2); api.setDim(1); });
  on('boss:death', () => { S.dead = true; S.mood = 'pain'; S.moodT = 99; S.wander = S.roar = S.hush = S.flare = 0; api.exhale(1); });
  // the fire goes out of him, and what is left are the eyes of a tired old man
  on('kill:face', () => { S.dead = true; S.fireTo = 0; S.dimTo = 0.3; S.mood = 'calm'; });
  on('kill:letgo', () => { S.closeTo = 1; S.dimTo = 0; });      // and he closes them himself
  on('boss:say', (p) => { S.say = p.dur || 1.6; });
  on('list:entry', (p) => { S.flare = Math.max(S.flare, p.good ? 0.35 : 0.9); api.mood(p.good ? 'surprise' : 'scorn', 0.9); });
  on('list:counter', (p) => {                       // he answers a habit of yours, right now, and glances where he expects you to go
    S.flare = Math.max(S.flare, 1.3); S.wander = 0; api.mood('scorn', 1.4);
    if (p.key === 'rollleft' || p.key === 'rollright') { S.glance = p.key === 'rollleft' ? -1 : 1; S.fixT = 0; }
  });
  on('boss:write', () => { S.read = 1.5; }); on('player:guardbreak', () => { S.flare = Math.max(S.flare, 0.7); api.mood('anger', 1.2); });
  on('player:healstart', () => { S.fixOn = 'flask'; api.mood('scorn', 1.1); });
  on('player:perfect', () => api.mood('surprise', 0.55)); on('player:deflect', () => { api.mood('surprise', 0.4); S.blink = Math.max(S.blink, 0.1); });
  on('player:death', () => { S.wander = 0.3; api.mood('calm', 9); });

  api.reset = () => {
    tell.mv = null; tell.groups = []; tell.red = -9;
    if (S.lamp) { S.lamp.intensity = 0; G.lights?.release?.(S.lampName); } S.lamp = null; S.lampName = '';
    Object.assign(S, { phase: 1, fire: 0, fireTo: 0, dim: 1, dimTo: 1, mood: 'watch', moodT: 0, blink: 0, nextBlink: 2, flare: 0, fixOn: null, stunned: 0, dead: false, roar: 0, hush: 0, read: 0, say: 0, worn: 0, glance: 0, close: 0, closeTo: 0, puffDebt: 0, wander: 1, fixT: 0 });
    for (const g of glints) g.t = 9; for (const p of puffs) p.age = 1; trail.n = 0;
  };

  // ---------------------------------------------------------------- every frame, after the pose is known
  function emit(power, dirY = 0) {
    const p = puffs[puffAt++ % BN], hot = S.fire;
    p.age = 0; p.life = rnd(0.9, 1.5) * (0.75 + power * 0.7) * (hot > 0.5 ? 1.25 : 1); p.seed = Math.random(); p.heat = hot;
    p.s = rnd(0.05, 0.085); p.g = rnd(0.28, 0.5) * (0.55 + power * 0.9); p.dens = (hot > 0.5 ? 0.5 : 0.34) * (0.55 + power * 0.6);
    p.p.copy(mouth); const sp = rnd(0.9, 1.7) * (0.5 + power * 1.5);
    p.v.copy(fwd).multiplyScalar(sp); p.v.x += rnd(-0.22, 0.22); p.v.y += rnd(-0.12, 0.16) + dirY; p.v.z += rnd(-0.22, 0.22);
  }

  function star(g) { // in fast, a held beat, out; 0..1
    const t = g.t / g.dur; if (t < 0 || t > 1) return 0;
    return smooth(0, 0.12, t) * (1 - smooth(0.4, 1, t));
  }

  // The stars. Gold comes 0.36 s before the blade does (0.30 in phase 2, where it helps to know the swing): guard when you see it
  // and the reflex lands inside the deflect window.
  // Red comes right at the start of the wind-up, because the answer (get away) takes longer.
  // Hits that land almost together (the staff, then the ground under it) are one blow to the player: one star, and it is red if any part is.
  const CHARGE = { p2_gore: 'red' }, LEAD = [0.36, 0.30], tell = { mv: null, groups: [], red: -9 };
  const where = (h) => (h.shape === 'crozier' ? 'crozier' : h.shape === 'sack' ? 'sack' : 'eyes');
  function group(hits) {
    const out = [];
    hits.map((h, i) => ({ h, i })).sort((x, y) => x.h.t0 - y.h.t0).forEach(({ h, i }) => {
      const red = h.parry === false || h.deflectable === false, g = out[out.length - 1];
      if (g && h.t0 - g.last <= 0.22) { g.last = h.t0; g.red ||= red; if (g.at === 'eyes') g.at = where(h); }
      else out.push({ t0: h.t0, last: h.t0, red, at: where(h), hit: i, done: false });
    });
    return out;
  }
  function tells() {
    const mv = G.boss?.move; if (mv !== tell.mv) { tell.mv = mv; tell.groups = mv?.hits ? group(mv.hits) : []; tell.red = -9;
      // a charge has no timed blow of its own: the star comes with the wind-up all the same
      const only = mv && !tell.groups.length ? mv.row?.tell || CHARGE[mv.id] : null; if (only) tell.groups.push({ t0: mv.row?.windup ?? 1, last: 0, red: only === 'red', at: 'eyes', hit: 0, done: false }); }
    if (!mv) { tell.groups.length = 0; return; }
    const lead = LEAD[!G.practice && G.boss.phase > 1 ? 1 : 0];
    for (let i = 0; i < tell.groups.length; i++) {
      const g = tell.groups[i]; if (g.done || mv.t < (g.red ? (i ? g.t0 - 0.6 : 0.06) : g.t0 - lead)) continue;
      g.done = true; if (mv.t >= g.t0) continue;
      if (g.red) { if (mv.t - tell.red < 0.7) continue; tell.red = mv.t; api.glint('red', 'eyes'); if (g.at !== 'eyes') api.glint('red', g.at); } else api.glint('gold', g.at);
      G.bus?.emit?.('boss:tell', { kind: g.red ? 'red' : 'gold', at: g.at, id: mv.id, hit: g.hit, lead: g.t0 - mv.t, pos: g.at === 'crozier' ? G.boss.crozier?.tip : g.at === 'sack' ? G.boss.sack?.pos : eyeW[0] });
    }
  }

  api.late = (dt) => {
    tells();
    if (!attach()) return;
    const t = (U.uEyeT.value += dt), cam = G.camera, P = G.player;
    head.updateWorldMatrix(true, false);
    const hm = head.matrixWorld; headInv.copy(hm).invert();
    fwd.set(0, 0, 1).transformDirection(hm); up.set(0, 1, 0).transformDirection(hm);
    mouth.fromArray(sock.mouth).applyMatrix4(hm); if (cam) camP.setFromMatrixPosition(cam.matrixWorld);

    // moods and slow values
    if (S.moodT > 0 && (S.moodT -= dt) <= 0) S.mood = S.phase > 1 ? 'anger' : 'watch';
    if (S.stunned > 0) S.stunned -= dt;
    const md = MOOD[S.stunned > 0 && !S.dead ? 'stunned' : S.mood];
    S.open = damp(S.open, md[0], 14, dt); S.low = damp(S.low, md[1], 14, dt); S.angry = damp(S.angry, md[2], 10, dt); S.pupil = damp(S.pupil, md[3], 7, dt);
    S.fire = damp(S.fire, S.fireTo, 2.6, dt); S.dim = damp(S.dim, S.stunned > 0 ? Math.min(S.dimTo, 0.35) : S.dimTo, S.dead ? 1.1 : 5, dt); S.flare = damp(S.flare, 0, 3.2, dt);
    const quietRoar = S.roar > 0 && S.hush > 0, loud = S.roar > 0 && !quietRoar; if (S.hush > 0) S.hush -= dt;
    S.loudT = loud ? S.loudT + dt : 0; const blast = loud ? 0.22 + 0.78 * Math.exp(-S.loudT * 5.5) : 0;      // a flash, and then you see the face that made it
    if (S.roar > 0) { S.roar -= dt; if (loud) { S.puffDebt += dt * 46; S.puffPow = 1; } S.flare = Math.max(S.flare, loud ? 0.8 : 0.3); }

    // where he looks: the player's face, sometimes the blade or the flask; the eye jumps, then rests
    // On the title screen, and when it's over, he looks at the one who holds the controller: into the lens.
    S.lens = G.state === 'title' || G.state === 'dead' ? S.lens + dt : 0;
    if (S.lens > (G.state === 'title' ? 0.6 : 2.6) && cam) { v.copy(camP).applyMatrix4(headInv); v.y -= sock.y; v.z -= sock.z; }
    else if (P?.pos) {
      S.fixT -= dt;
      if (S.fixT <= 0) {
        S.fixT = rnd(0.35, 1.5); const k = Math.random();
        if (S.glance && G.camera) { S.fix.set(2.2 * S.glance, 0, 0).applyQuaternion(G.camera.quaternion).setY(0.4); S.glance = 0; S.fixT = 0.45; }
        else if (S.fixOn === 'flask') { S.fix.set(0, 1.25, 0); S.fixOn = null; S.fixT = 0.9; }
        else if (k < 0.2 * S.wander && P.sword?.tip) S.fix.copy(P.sword.tip).sub(P.pos);
        else if (k < 0.4 * S.wander) S.fix.set(rnd(-0.5, 0.5), rnd(0.6, 1.4), rnd(-0.5, 0.5));
        else S.fix.set(0, 1.55, 0);
      }
      v.copy(P.pos).add(S.fix).applyMatrix4(headInv); v.y -= sock.y; v.z -= sock.z;
    } else v.set(0, 0, 5);
    let yaw = Math.atan2(v.x, Math.max(0.2, v.z)), pitch = Math.atan2(v.y, Math.hypot(v.x, v.z));
    if (v.z < 0) yaw = Math.sign(v.x || 1) * 0.6;
    if (S.read > 0) { S.read -= dt; yaw = Math.sin(t * 5) * 0.16; pitch = -0.5; }            // his own list
    if (S.stunned > 0 && !S.dead) { yaw = Math.sin(t * 1.7) * 0.15; pitch = 0.32; }
    yaw = clamp(yaw, -0.62, 0.62); pitch = clamp(pitch, -0.55, 0.4);
    S.look[0] = damp(S.look[0], yaw, 26, dt); S.look[1] = damp(S.look[1], pitch, 26, dt);
    const jx = Math.sin(t * 31.7) * Math.sin(t * 7.1) * 0.006, jy = Math.sin(t * 27.1 + 2) * 0.004;

    // blinking
    S.nextBlink -= dt;
    if (S.nextBlink <= 0 && S.mood !== 'attack') { S.blink = S.phase > 1 ? 0.13 : 0.2; S.nextBlink = rnd(2.2, 6) * (S.phase > 1 ? 2 : 1); }
    let shut = 0; if (S.blink > 0) { S.blink -= dt; shut = smooth(0, 0.07, S.blink); }
    S.close = damp(S.close, S.closeTo, 2.2, dt); shut = Math.max(shut, S.close);
    const gone = dissolve?.value || 0, solid = 1 - smooth(0.54, 0.64, gone);       // the fire in the sockets outlives the eyes themselves
    const upA = (S.open * 0.62 + S.look[1] * 0.75) * (1 - shut) - 0.06 * shut, loA = (S.low * 0.5 - S.look[1] * 0.35) * (1 - shut * 0.35) + shut * 0.02;

    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1; v.set(sock.x * s, sock.y, sock.z); one.setScalar(sock.r * solid);
      e.set(-S.look[1] + jy, S.look[0] + jx - s * 0.02, 0); q.setFromEuler(e); balls.setMatrixAt(i, m.compose(v, q, one));
      // outer corners lie further back; anger pulls the inner corners down
      e.set(-upA, s * 0.22, s * S.angry * 0.42, 'YZX'); q.setFromEuler(e); lids.setMatrixAt(i, m.compose(v, q, one));
      e.set(-loA, s * 0.22, Math.PI + s * (0.05 + S.angry * 0.1), 'YZX'); q.setFromEuler(e); lids.setMatrixAt(i + 2, m.compose(v, q, one));
      eyeW[i].copy(v).addScaledVector(one.set(0, 0, 1), sock.r * 0.9).applyMatrix4(hm);
    }
    balls.instanceMatrix.needsUpdate = lids.instanceMatrix.needsUpdate = true;

    // --- light
    const facing = cam ? smooth(-0.15, 0.4, v.copy(camP).sub(eyeW[0]).normalize().dot(fwd)) : 1;
    const flick = 1 + 0.10 * Math.sin(t * 11.3) + 0.07 * Math.sin(t * 23.7 + 1) - (S.dead && S.fire > 0.04 ? 0.45 * (0.5 + 0.5 * Math.sin(t * 8.3) * Math.sin(t * 5.1 + 1)) : 0);      // dying down, not a strobe
    const hidden = !!G.boss?.hidden, f = S.fire, power = hidden ? 0 : Math.max(0, S.dim * flick) * (1 - smooth(0.72, 0.9, gone)), lidOpen = clamp((upA + loA) * 1.4) * (1 - shut);
    U.uFire.value = f; U.uPupil.value = S.pupil + 0.02 * Math.sin(t * 2.1); U.uGlow.value = power * (1 + S.flare * 1.2);
    col.copy(WARM).lerp(EMBER, f);
    // from far away the eyes are lights, close up they are eyes: the glow steps back when the lens comes near
    const far = cam ? smooth(1.2, 6.5, camP.distanceTo(eyeW[0])) : 1, near = 0.06 + 0.94 * far, nearF = 0.22 + 0.78 * far;
    const quiet = G.state === 'title' ? 0.7 : quietRoar ? 0.55 : 1;      // the first picture of the game: two small warm points in dark sockets
    const halo = power * facing * lidOpen * (0.62 * near + f * 1.35 * nearF) * (1 + S.flare * 1.6) * quiet;
    let eyeStar = 0, eyeRed = 0;
    const hs = 0.13 + f * (quietRoar ? 0.03 : 0.13) + S.flare * (quietRoar ? 0 : 0.12);
    setGlow(0, 0, eyeW[0], col, halo, hs, 0, 1.25, 0.12, 0.007 + f * 0.006);
    setGlow(1, 0, eyeW[1], col, halo, hs, 0, 1.25, 0.12, 0.006 + f * 0.006);
    // little flames lick out of the eyes once he burns; they lean against the way he moves
    const lean = clamp((S.leanX || 0) * 0.12, -0.9, 0.9), fl = f * f * power * facing * lidOpen * (1.1 + 1.6 * far);
    S.flameH = damp(S.flameH || 0.07, 0.072 + (S.mood === 'attack' || S.roar > 0 ? 0.05 : 0) + S.flare * 0.04, 6, dt);
    setGlow(2, 3, eyeW[0], FLAME, fl, S.flameH, lean - 0.16, 0.62, 0.16, 0, 0.13); setGlow(3, 3, eyeW[1], FLAME, fl, S.flameH, lean + 0.16, 0.62, 0.16, 0, 0.61);

    // --- the tells
    for (let i = 0; i < glints.length; i++) {
      const g = glints[i]; if (g.t < g.dur) g.t += dt;
      const k = hidden ? 0 : star(g), red = g.kind === 'red', c = red ? RED : GOLD, sp = (g.t / g.dur);
      let p = wpn;
      if (k > 0) {
        if (g.at === 'eyes') { p = v.copy(eyeW[0]).add(eyeW[1]).multiplyScalar(0.5); if (red) eyeRed = Math.max(eyeRed, k); else eyeStar = Math.max(eyeStar, k); }
        else if (g.at === 'crozier' && G.boss?.crozier?.tip) p.copy(G.boss.crozier.tip);
        else if (g.at === 'sack' && G.boss?.sack?.pos) p.copy(G.boss.sack.pos).y += (G.boss.sack.r || 0.8) * 0.8;
        else if (g.at?.isVector3) p.copy(g.at); else p.copy(eyeW[0]).add(eyeW[1]).multiplyScalar(0.5);
      }
      setGlow(4 + i, red ? 1.7 : 1, p, c, k * (red ? 3.8 : 4.2), (red ? 0.84 : 0.9) * (0.55 + 0.45 * k), red ? 0 : -0.35 * sp + 0.1, 1, 1.6, red ? 0.044 : 0.040);
    }
    const T = U.uTell.value; T.copy(RED).multiplyScalar(eyeRed * 5); T.r += GOLD.r * eyeStar * 3; T.g += GOLD.g * eyeStar * 3; T.b += GOLD.b * eyeStar * 3;

    // --- breath. He breathes slowly; faster when he burns, hardest on his knees.
    // And his breath gives him away: the nearer he is to going down on one knee, the harder he puffs.
    const B = G.boss, top = B?.maxPoise || B?.poiseMax || 100, worn = S.dead || !B ? 0 : smooth(0.4, 0.95, 1 - (B.poise ?? top) / top); S.worn = damp(S.worn || 0, worn, 1.5, dt);
    const rate = S.dead ? 0 : S.stunned > 0 ? 0.85 : (S.phase > 1 ? 0.52 : 0.34) + 0.42 * S.worn;
    S.breath = (S.breath + dt * rate) % 1; const out = S.breath < 0.38 ? Math.sin((S.breath / 0.38) * Math.PI) : 0;
    api.breath = out; // 0..1, the chest may follow it
    if (hidden || gone > 0.4 || quietRoar) S.puffDebt = 0;
    if (out > 0.05 && dt > 0 && !hidden) { S.puffDebt += dt * out * (S.stunned > 0 ? 22 : 13 + 9 * S.worn); S.puffPow = Math.max(S.puffPow || 0, S.stunned > 0 ? 0.6 : 0.22 + 0.38 * S.worn); }
    if (S.say > 0) { S.say -= dt; S.sayT += dt; if (Math.sin(S.sayT * 15) > 0.2) { S.puffDebt += dt * 24; S.puffPow = Math.max(S.puffPow || 0, 0.35); } }
    let guard = 0; while (S.puffDebt >= 1 && guard++ < 5) { S.puffDebt -= 1; emit(S.puffPow || 0.3); if (f > 0.5 && Math.random() < 0.3) G.fx?.burst?.('embers', mouth, { dir: fwd, n: loud ? 5 : 2, speed: 2 + (S.puffPow || 0) * 4 }); }
    if (S.puffDebt < 1) S.puffPow = damp(S.puffPow || 0, 0, 5, dt); S.puffDebt = Math.min(S.puffDebt, 14);
    for (let i = 0; i < BN; i++) {
      const p = puffs[i]; if (p.age >= 1) { if (br.iPos.getW(i) < 1) br.iPos.setXYZW(i, 0, -50, 0, 1); continue; }
      p.age += dt / p.life; const drag = Math.exp(-2.4 * dt); p.v.multiplyScalar(drag); p.v.y += (0.32 + p.heat * 0.9) * dt; p.v.x += 0.10 * dt; p.p.addScaledVector(p.v, dt);
      br.iPos.setXYZW(i, p.p.x, p.p.y, p.p.z, Math.min(1, p.age)); br.iPar.setXYZW(i, p.s + p.g * (1 - Math.exp(-2.6 * p.age)), p.seed, p.heat, p.dens);
    }
    br.iPos.needsUpdate = br.iPar.needsUpdate = true;

    // --- the fire inside: mouth and chest
    const jawOpen = jaw ? clamp(Math.abs(jaw.rotation.x) / 0.45) : 0, mg = f * power * (0.12 + jawOpen * 1.2 + out * 0.3 + 2.2 * blast) * smooth(-0.35, 0.3, v.copy(camP).sub(mouth).normalize().dot(fwd));
    if (quietRoar) setGlow(8, 2, v.copy(mouth).addScaledVector(fwd, -0.07), EMBER, mg * 0.9, 0.21, 0, 0.9, 0.06, 0, 0.3);      // deep in the open mouth
    else setGlow(8, 2, mouth, EMBER, mg * (0.2 + 1.5 * blast), 0.30 + jawOpen * 0.16 * (loud ? blast : 1) + 0.55 * blast, 0, 1.1, 0.18, 0, 0.3);
    if (chest) { chest.updateWorldMatrix(true, false); chestP.set(0, 0.05, 0.62).applyMatrix4(chest.matrixWorld); }
    setGlow(9, 2, chestP, EMBER, f * power * far * (0.02 + 0.03 * out + S.flare * 0.10), 1.0, 0, 0.9, 0.35, 0, 0.8);
    glow.iPos.needsUpdate = glow.iCol.needsUpdate = glow.iPar.needsUpdate = glow.iExt.needsUpdate = true;
    // The spare lamp of the world: in phase 1 a faint candle light on his face (he is lit from behind otherwise), and the
    // flash of the roar. The fire in his chest in phase 2 belongs to world/lighting.js.
    const face = f < 0.05 && !S.dead && (G.state === 'fight' || G.state === 'intro'), want = loud ? 'bossRoar' : face ? 'bossFace' : '';
    if (want !== S.lampName) { if (S.lamp) { S.lamp.intensity = 0; G.lights?.release?.(S.lampName); } S.lamp = want ? G.lights?.borrow?.(want) || null : null; S.lampName = want; S.lampK = 0; }
    if (S.lamp?.isLight) {
      const L = S.lamp; S.lampK = damp(S.lampK, 1, want === 'bossRoar' ? 7 : 2, dt); L.distance = want === 'bossRoar' ? 16 : 8;
      if (want === 'bossRoar') { L.position.copy(mouth).addScaledVector(fwd, 2); L.color.copy(EMBER); L.intensity = 44 * flick * S.lampK; }
      else { L.position.set(-0.7, 0.25, 3.6).applyMatrix4(hm); L.color.set('#FFC98A'); L.intensity = 2.2 * S.lampK * (0.94 + 0.06 * flick) * (0.35 + 0.65 * Math.min(1, power)); }
    }

    // --- light trails, drawn by fast moves in phase 2 (and faintly by the red tell in phase 1). The last 0.3 s of both eyes,
    // smoothed, so they are the same curves at 30 and at 144 frames per second.
    if (dt > 0) {
      const R = trail.raw, moved = v.copy(eyeW[0]).distanceTo(eyePrev), speed = moved / dt;
      if (cam) { w.copy(eyeW[0]).sub(eyePrev); v.set(1, 0, 0).transformDirection(cam.matrixWorld); S.leanX = damp(S.leanX || 0, w.dot(v) / dt, 9, dt); }
      eyePrev.copy(eyeW[0]); if (moved > 2.5 || hidden) { trail.n = 0; trail.on = 0; }
      trail.on = damp(trail.on, smooth(1.4, 6, speed) * Math.max(f, eyeRed * 0.7), 9, dt); trail.clock += dt;
      const last = R.pop(); last.t = trail.clock; last.p[0].copy(eyeW[0]); last.p[1].copy(eyeW[1]); R.unshift(last); trail.n = Math.min(R.length, trail.n + 1);
      trailMesh.visible = trail.on > 0.01 || G.frame < 30;
      if (trailMesh.visible) {
        const amp = trail.on * power * (0.3 + 0.7 * facing) * (0.25 + 0.75 * far) * 2.6, thick = clamp((cam ? camP.distanceTo(eyeW[0]) : 6) * 0.0026, 0.004, 0.022);
        for (let k = 0; k < 2; k++) {
          let j = 0;
          for (let i = 0; i < TN; i++) {
            const at = trail.clock - (i / (TN - 1)) * LIFE; while (j < trail.n - 2 && R[j + 1].t > at) j++;
            const A = R[Math.max(0, j - 1)].p[k], B = R[j], C = R[Math.min(trail.n - 1, j + 1)], D = R[Math.min(trail.n - 1, j + 2)].p[k], x = clamp((B.t - at) / Math.max(1e-4, B.t - C.t)), b0 = B.p[k], c0 = C.p[k], xx = x * x, xxx = xx * x, o = i * 3;
            for (let c = 0; c < 3; c++) { const pa = A.getComponent(c), pb = b0.getComponent(c), pc = c0.getComponent(c), pd = D.getComponent(c); trail.line[o + c] = 0.5 * (2 * pb + (pc - pa) * x + (2 * pa - 5 * pb + 4 * pc - pd) * xx + (3 * pb - pa - 3 * pc + pd) * xxx); }
          }
          const a = trail.line;
          for (let i = 0; i < TN; i++) {
            const h = Math.max(i - 1, 0) * 3, n = Math.min(i + 1, TN - 1) * 3, o = (k * TN + i) * 2, c = i * 3, age = i / (TN - 1);
            v.set(a[h] - a[n], a[h + 1] - a[n + 1], a[h + 2] - a[n + 2]); w.set(camP.x - a[c], camP.y - a[c + 1], camP.z - a[c + 2]); v.cross(w);
            const l = v.length(), wd = l > 1e-6 ? (thick * (1 - age) ** 0.8 + 0.001) / l : 0, g = amp * (1 - age) ** 2.4;
            tPos.setXYZ(o, a[c] + v.x * wd, a[c + 1] + v.y * wd, a[c + 2] + v.z * wd); tPos.setXYZ(o + 1, a[c] - v.x * wd, a[c + 1] - v.y * wd, a[c + 2] - v.z * wd);
            tCol.setXYZW(o, col.r * g, col.g * g, col.b * g, -1); tCol.setXYZW(o + 1, col.r * g, col.g * g, col.b * g, 1);
          }
        }
        tPos.needsUpdate = tCol.needsUpdate = true;
      }
    }
  };
  api.init = () => { attach(); };
  return api;
}
