// Every small flame of the world (candles, lamp lanterns, grave lights) in three draw calls:
// one instanced batch of flames with halos, one of smoke wisps, one of warm pools of light on the snow.
// Flames lean with the shared wind, gutter in gusts, go out in shockwaves and come back one by one.
import * as THREE from 'three';
import { wind } from './wind.js';

const MAX = 1024, MAX_POOLS = 96, MAX_WISPS = 64;

let seed = 45731;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------- state (plain arrays: cheap to walk every frame)
let n = 0, nPools = 0, wisp = 0, time = 0, frame = 0, dark = false, phase = 1, pulse = 0, breath = 0;
const px = new Float32Array(MAX), py = new Float32Array(MAX), pz = new Float32Array(MAX);
const shelter = new Float32Array(MAX), target = new Float32Array(MAX), lit = new Float32Array(MAX);
const ember = new Float32Array(MAX), flare = new Float32Array(MAX), hue = new Float32Array(MAX), hueTo = new Float32Array(MAX);
const lx = new Float32Array(MAX), lz = new Float32Array(MAX), tx = new Float32Array(MAX), tz = new Float32Array(MAX);
const when = new Float32Array(MAX), act = new Int8Array(MAX), poolOf = new Int16Array(MAX).fill(-1);
const base = new Float32Array(MAX), keep = new Uint8Array(MAX);
const poolSum = new Float32Array(MAX_POOLS), poolHue = new Float32Array(MAX_POOLS), poolN = new Float32Array(MAX_POOLS), poolI = new Float32Array(MAX_POOLS);

const aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
const aState = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
const aSeed = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
const pPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX_POOLS * 4), 4);
const pState = new THREE.InstancedBufferAttribute(new Float32Array(MAX_POOLS * 3), 3).setUsage(THREE.DynamicDrawUsage);
const sPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WISPS * 4).fill(-1e3), 4).setUsage(THREE.DynamicDrawUsage);
const sDir = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WISPS * 4), 4).setUsage(THREE.DynamicDrawUsage);

const uTime = { value: 0 }, uPulse = { value: 0 }, uCold = { value: new THREE.Vector4(0, 0, 12, 0) };

const NOISE = /* glsl */`
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h11(i), h11(i+1.), f); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
`;

function quad(x0, x1, y0, y1) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = 0;
  return g;
}

// ---------------------------------------------------------------- flames + halo
const HALO = 6.5;                              // half size of the sprite, in flame heights
const fGeo = quad(-1, 1, -1, 1);
fGeo.setAttribute('iPos', aPos); fGeo.setAttribute('iState', aState); fGeo.setAttribute('iSeed', aSeed);
const fMat = new THREE.ShaderMaterial({
  name: 'CandleFlames', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
  uniforms: { uTime, uPulse, uCold },
  vertexShader: /* glsl */`
    attribute vec4 iPos, iState; attribute vec2 iSeed;
    uniform float uTime, uPulse; uniform vec4 uCold;
    varying vec2 vP; varying vec2 vAxis; varying vec4 vS; varying float vHue;
    ${NOISE}
    void main() {
      float cold = uCold.w * smoothstep(uCold.z, uCold.z * .25, distance(iPos.xz, uCold.xy));
      float lit = iState.x * (1. - .62 * cold), s = iPos.w;
      vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float sd = iSeed.x * 91.7;
      float wob = n1(uTime * 5.3 + sd) - .5, wob2 = n1(uTime * 11.0 + sd * 1.7) - .5;
      vec3 axis = vec3(iState.z + wob * .16, 1., iState.w + wob2 * .16);
      vec2 a = vec2(dot(axis, R), dot(axis, U));
      vAxis = a / max(length(a), .35);
      float flick = .86 + .2 * n1(uTime * 9.0 + sd * 3.1) - .16 * smoothstep(.55, 1., n1(uTime * 2.1 + sd)) * min(1., length(iState.zw) * 2.2);
      vS = vec4(lit * flick * (1. + uPulse * .8), iState.y, sd, lit * (1. + uPulse * .35) * (.92 + .16 * wob2));
      vHue = iSeed.y;
      vP = position.xy * ${HALO.toFixed(1)};
      vec3 c = iPos.xyz + vec3(0., s * .1, 0.);
      vec4 mv = viewMatrix * vec4(c, 1.);
      float keepPx = max(1., -mv.z * .018);                     // far flames never shrink below a pixel or two
      mv.xy += position.xy * ${HALO.toFixed(1)} * s * keepPx;
      mv.z += .06;
      gl_Position = projectionMatrix * mv;
      if (lit < .004 && iState.y < .01) gl_Position = vec4(2., 2., 2., 1.);
      vS.x *= exp(mv.z * .006);
    }`,
  fragmentShader: /* glsl */`
    uniform float uTime;
    varying vec2 vP; varying vec2 vAxis; varying vec4 vS; varying float vHue;
    ${NOISE}
    void main() {
      vec2 p = vP;
      float rim = 1. - smoothstep(.55, 1., length(p) / ${HALO.toFixed(1)});
      if (rim <= 0.) discard;
      vec2 perp = vec2(vAxis.y, -vAxis.x);
      vec2 q = vec2(dot(p, perp), dot(p, vAxis));
      float h = max(vS.w, .001);                               // flame height follows how lit it is
      float y = q.y / h;
      q.x += (n2(vec2(y * 1.6 - uTime * 2.6, vS.z)) - .5) * .20 * clamp(y, 0., 1.2);
      float yy = clamp(y, 0., 1.);
      float w = .205 * pow(max(sin(3.14159 * pow(yy, .62)), 0.), .85) * (1. - .28 * yy) + .004;
      float d = abs(q.x) / w;
      float inside = step(0., y) * step(y, 1.);
      float body = inside * smoothstep(1., .45, d);
      float core = inside * smoothstep(.8, .05, d) * smoothstep(.02, .30, yy) * smoothstep(1., .42, yy);
      vec3 cBody = mix(vec3(2.6, .98, .20), vec3(2.6, .34, .05), vHue);
      vec3 cCore = mix(vec3(6.4, 4.3, 1.75), vec3(6.6, 2.0, .42), vHue);
      vec3 cHalo = mix(vec3(1.0, .52, .17), vec3(1.0, .20, .045), vHue);
      vec3 col = cBody * body * smoothstep(0., .22, yy) + cCore * core;
      col += vec3(.10, .20, .75) * body * (1. - smoothstep(.0, .26, yy)) * (1. - vHue * .8);
      float r = length(p - vAxis * h * .5);
      float halo = .21 * exp(-r * 1.15) + .040 * exp(-r * .42);
      col = (col + cHalo * halo) * vS.x;
      // a wick that has just gone out still glows
      col += vec3(3.2, .55, .08) * vS.y * smoothstep(.11, .0, length(p - vec2(0., .02)));
      gl_FragColor = vec4(col * rim, 0.);
    }`,
});
const fMesh = new THREE.Mesh(fGeo, fMat);
fMesh.name = 'flames'; fMesh.frustumCulled = false; fMesh.renderOrder = 12;

// ---------------------------------------------------------------- warm pools on the snow
const pGeo = quad(-1, 1, -1, 1);
pGeo.setAttribute('iPos', pPos); pGeo.setAttribute('iState', pState);
const pMat = new THREE.ShaderMaterial({
  name: 'CandlePools', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, side: THREE.DoubleSide,
  uniforms: { uTime },
  vertexShader: /* glsl */`
    attribute vec4 iPos; attribute vec3 iState; uniform float uTime;
    varying vec2 vP; varying vec2 vW; varying vec2 vI;
    ${NOISE}
    void main() {
      vP = position.xy;
      vec3 w = vec3(iPos.x + position.x * iPos.w, iPos.y, iPos.z + position.y * iPos.w);
      vW = w.xz;
      float f = .88 + .22 * n1(uTime * 6.0 + iState.z * 57.) ;
      vec4 mv = viewMatrix * vec4(w, 1.);
      vI = vec2(iState.x * f * exp(mv.z * .006), iState.y);
      gl_Position = projectionMatrix * mv;
      gl_Position.z -= .0016 * gl_Position.w * min(1., 12. / max(1., gl_Position.w));   // win against uneven snow
      if (iState.x < .004) gl_Position = vec4(2., 2., 2., 1.);
    }`,
  fragmentShader: /* glsl */`
    varying vec2 vP; varying vec2 vW; varying vec2 vI;
    ${NOISE}
    void main() {
      float r = length(vP); if (r >= 1.) discard;
      float fall = (1. - r) * (1. - r) / (1. + r * r * 5.);
      float grain = .72 + .42 * n2(vW * 3.1) * n2(vW * 9.7 + 3.) + .16 * n2(vW * 1.1);
      vec3 col = mix(vec3(1.0, .50, .155), vec3(1.0, .17, .035), vI.y);
      gl_FragColor = vec4(col * fall * grain * vI.x, 0.);
    }`,
});
const pMesh = new THREE.Mesh(pGeo, pMat);
pMesh.name = 'candle-pools'; pMesh.frustumCulled = false; pMesh.renderOrder = 3;

// ---------------------------------------------------------------- smoke from wicks that went out
const sGeo = quad(-.5, .5, 0, 1);
sGeo.setAttribute('sPos', sPos); sGeo.setAttribute('sDir', sDir);
sGeo.instanceCount = MAX_WISPS;
const sMat = new THREE.ShaderMaterial({
  name: 'CandleSmoke', transparent: true, depthWrite: false,
  uniforms: { uTime },
  vertexShader: /* glsl */`
    attribute vec4 sPos, sDir; uniform float uTime;
    varying vec3 vP; varying float vSeed;
    void main() {
      float age = (uTime - sPos.w) / 3.4;
      vP = vec3(position.x * 2., position.y, age); vSeed = sDir.w;
      if (age < 0. || age >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec3 R = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]));
      float H = sDir.y * (.35 + 1.15 * sqrt(age));
      vec3 w = sPos.xyz + R * position.x * sDir.y * (.30 + .5 * age) + vec3(0., position.y * H + age * age * sDir.y * .5, 0.);
      w.xz += sDir.xz * position.y * position.y * H * .55;
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`,
  fragmentShader: /* glsl */`
    uniform float uTime; varying vec3 vP; varying float vSeed;
    ${NOISE}
    void main() {
      float y = vP.y, age = vP.z;
      float curl = (n2(vec2(y * 2.6 - uTime * .9, vSeed * 37.)) - .5) * 1.5 * y + (n2(vec2(y * 7. - uTime * 1.7, vSeed * 11.)) - .5) * .5 * y;
      float w = mix(.05, .42, y) * (1. + age);
      float d = smoothstep(w, 0., abs(vP.x - curl));
      float a = d * smoothstep(0., .08, y) * smoothstep(1., .35, y) * (1. - age) * smoothstep(0., .05, age) * .42;
      if (a < .004) discard;
      gl_FragColor = vec4(vec3(.17, .195, .25), a);
    }`,
});
const sMesh = new THREE.Mesh(sGeo, sMat);
sMesh.name = 'candle-smoke'; sMesh.frustumCulled = false; sMesh.renderOrder = 11;

const object = new THREE.Group();
object.name = 'flames';
object.add(pMesh, sMesh, fMesh);

// ---------------------------------------------------------------- helpers
const W = { x: 0, y: 0, z: 0 };
function windAt(x, y, z) {
  W.x = wind.x || 0; W.z = wind.z || 0;
  try { const r = wind.at && wind.at(x, y, z, W); if (r && r !== W) { W.x = r.x; W.z = r.z; } } catch (e) { /* calm air */ }
  if (!(W.x === W.x)) W.x = 0; if (!(W.z === W.z)) W.z = 0;
  return W;
}
function smoke(i) {
  const k = wisp++ % MAX_WISPS, w = windAt(px[i], py[i], pz[i]);
  sPos.setXYZW(k, px[i], py[i] + base[i] * .1, pz[i], time);
  sDir.setXYZW(k, clamp(w.x * .16, -.9, .9), clamp(base[i] * 7, .5, 2.2), clamp(w.z * .16, -.9, .9), rnd());
  sPos.needsUpdate = sDir.needsUpdate = true;
}
function snuff(i) {
  if (target[i] <= 0) return;
  target[i] = 0; ember[i] = 1; smoke(i);
}

export const flames = {
  object,
  get count() { return n; },
  get litCount() { let c = 0; for (let i = 0; i < n; i++) if (target[i] > 0) c++; return c; },

  /** A pool of warm light on the ground that follows how many of its flames burn. */
  addPool(x, y, z, radius, intensity = .5) {
    if (nPools >= MAX_POOLS) return -1;
    const k = nPools++;
    pPos.setXYZW(k, x, y, z, radius); poolI[k] = intensity;
    pState.setXYZ(k, 0, 0, rnd());
    pPos.needsUpdate = pState.needsUpdate = true; pGeo.instanceCount = nPools;
    return k;
  },
  movePool(k, x, y, z, radius) {
    if (k < 0) return;
    pPos.setXYZ(k, x, y, z); if (radius) pPos.setW(k, radius); pPos.needsUpdate = true;
  },

  /** World position of the wick. size = flame height in metres; shelter 0..1 = behind glass. */
  add(x, y, z, { size = .13, lit: on = true, pool = -1, shelter: sh = 0, auto = true } = {}) {
    if (n >= MAX) return -1;
    const i = n++;
    px[i] = x; py[i] = y; pz[i] = z; base[i] = size; shelter[i] = sh; poolOf[i] = pool; keep[i] = auto ? 1 : 0;
    target[i] = on ? 1 : 0; lit[i] = 0; hue[i] = hueTo[i] = phase > 1 ? 1 : 0;
    if (on) { act[i] = 1; when[i] = time + .1 + rnd() * .9; target[i] = 0; }
    aPos.setXYZW(i, x, y, z, size); aSeed.setXY(i, rnd(), hue[i]); aState.setXYZW(i, 0, 0, 0, 0);
    aPos.needsUpdate = aSeed.needsUpdate = true; fGeo.instanceCount = n;
    return i;
  },
  move(i, x, y, z) {
    if (i < 0) return;
    px[i] = x; py[i] = y; pz[i] = z; aPos.setXYZ(i, x, y, z); aPos.needsUpdate = true;
  },
  isLit(i) { return i >= 0 && target[i] > 0; },
  /** 0..1.3, what a real light at this flame should be multiplied with this frame (flicker included). */
  level(i) {
    if (i < 0) return 0;
    const s = i * 1.7;
    return lit[i] * (.93 + .05 * Math.sin(time * 11.3 + s) + .04 * Math.sin(time * 17.9 + s * 2.3) + .03 * Math.sin(time * 5.1 + s)) * (1 + pulse * .6);
  },
  /** The same without the flicker. */
  steady(i) { return i < 0 ? 0 : lit[i]; },
  hue(i) { return i < 0 ? 0 : hue[i]; },

  light(i, delay = 0) {
    if (i === 'all') { dark = false; for (let k = 0; k < n; k++) { act[k] = 1; when[k] = time + delay + rnd() * .5; } return; }
    if (i >= 0) { act[i] = 1; when[i] = time + delay; }
  },
  out(i, delay = 0) { if (i >= 0) { act[i] = -1; when[i] = time + delay; } },

  /** Shockwaves, landings, swings: near flames go out, farther ones only gutter. They relight by themselves. */
  blowOut(x, z, radius, strength = 1) {
    let c = 0;
    for (let i = 0; i < n; i++) {
      const dx = px[i] - x, dz = pz[i] - z, d2 = dx * dx + dz * dz;
      if (d2 > radius * radius) continue;
      const d = Math.sqrt(d2), f = (1 - d / radius) * strength * (1 - shelter[i] * .8) * (py[i] > 6 ? .4 : 1);
      const inv = 1 / Math.max(.2, d), push = .35 + f * .9;
      lx[i] = clamp(lx[i] + dx * inv * push, -1.5, 1.5); lz[i] = clamp(lz[i] + dz * inv * push, -1.5, 1.5);
      if (target[i] > 0 && f > .12 + rnd() * .45) {
        const wait = d / 22;                                    // the front travels outward
        act[i] = -1; when[i] = time + wait; c++;
      }
    }
    return c;
  },
  /** Everything goes dark within `seconds`, starting around (x, z), and stays dark until light('all') or relight(). */
  darkness(seconds = 1, x = 0, z = 0) {
    dark = true; let far = 1;
    for (let i = 0; i < n; i++) far = Math.max(far, Math.hypot(px[i] - x, pz[i] - z));
    for (let i = 0; i < n; i++) { act[i] = -1; when[i] = time + seconds * (Math.hypot(px[i] - x, pz[i] - z) / far * .85 + rnd() * .15); }
  },
  relight(seconds = .6, x = 0, z = 0) {
    dark = false; let far = 1;
    for (let i = 0; i < n; i++) far = Math.max(far, Math.hypot(px[i] - x, pz[i] - z));
    for (let i = 0; i < n; i++) { act[i] = 1; when[i] = time + seconds * (Math.hypot(px[i] - x, pz[i] - z) / far); }
  },
  /** 1 = candle gold, 2 = coal red. Flames that burn already take a moment to turn. */
  setPhase(p, now = false) {
    phase = p; const h = p > 1 ? 1 : 0;
    for (let i = 0; i < n; i++) { hueTo[i] = h; if (now) hue[i] = h; }
  },
  /** All flames leap up together (a perfect deflect, a bell, a roar). */
  pulse(a = 1) { pulse = a < 0 ? Math.min(pulse, Math.max(-.7, a)) : Math.max(pulse, a); },
  /** Flames within `radius` of a point shrink (0..1): the cold around someone who is about to die. */
  cold(x, z, radius, amount) { uCold.value.set(x, z, radius, amount); },
  /** A small steady swell on top of everything (the beat of the music). */
  breathe(a) { breath = a; },
  /** Back to the first second of the fight. */
  reset() {
    dark = false; pulse = 0; this.setPhase(1, true);
    for (let i = 0; i < n; i++) { ember[i] = 0; if (keep[i] && target[i] <= 0) { act[i] = 1; when[i] = time + rnd() * .5; } else act[i] = 0; }
  },

  update(dt) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, .1); time += dt; frame++;
    uTime.value = time; pulse *= Math.exp(-dt * 3.2); uPulse.value = pulse + breath;
    poolSum.fill(0); poolHue.fill(0); poolN.fill(0);
    const kLean = 1 - Math.exp(-dt * 7), kUp = 1 - Math.exp(-dt * 9), kDn = 1 - Math.exp(-dt * 22), kHue = 1 - Math.exp(-dt * 2.2);
    const S = aState.array, D = aSeed.array; let hueMoved = false;
    for (let i = 0; i < n; i++) {
      if (((i + frame) & 3) === 0) {
        const w = windAt(px[i], py[i], pz[i]), sh = 1 - shelter[i] * .85;
        tx[i] = clamp(w.x * .05 * sh, -1.1, 1.1); tz[i] = clamp(w.z * .05 * sh, -1.1, 1.1);
        const v = Math.hypot(w.x, w.z) * sh;                    // a hard local gust blows it out by itself
        if (v > 13 && target[i] > 0 && act[i] === 0 && rnd() < (v - 13) * dt * 1.2) { act[i] = -1; when[i] = time; }
      }
      lx[i] += (tx[i] - lx[i]) * kLean; lz[i] += (tz[i] - lz[i]) * kLean;
      if (act[i] !== 0 && time >= when[i]) {
        if (act[i] > 0) {
          act[i] = 0;
          if (!dark) { if (target[i] <= 0) flare[i] = 1; target[i] = 1; hue[i] = hueTo[i]; D[i * 2 + 1] = hue[i]; hueMoved = true; }
        } else {
          snuff(i); act[i] = 0;
          if (keep[i] && !dark) { act[i] = 1; when[i] = time + 5 + rnd() * 11; }
        }
      }
      const a = target[i] * (1 + flare[i] * .7);
      lit[i] += (a - lit[i]) * (a > lit[i] ? kUp : kDn);
      flare[i] *= 1 - kUp * .35; ember[i] = target[i] > 0 ? 0 : Math.max(0, ember[i] - dt * .3);
      if (Math.abs(hueTo[i] - hue[i]) > .003) { hue[i] += (hueTo[i] - hue[i]) * kHue; D[i * 2 + 1] = hue[i]; hueMoved = true; }
      const o = i * 4;
      S[o] = lit[i]; S[o + 1] = ember[i]; S[o + 2] = lx[i]; S[o + 3] = lz[i];
      const p = poolOf[i]; if (p >= 0) { poolSum[p] += lit[i]; poolHue[p] += hue[i]; poolN[p]++; }
    }
    aState.needsUpdate = true; if (hueMoved) aSeed.needsUpdate = true;
    for (let k = 0; k < nPools; k++) if (poolN[k]) pState.setXY(k, poolI[k] * poolSum[k] / poolN[k] * (1 + (pulse + breath) * .5), poolHue[k] / poolN[k]);
    pState.needsUpdate = true;
  },
};
