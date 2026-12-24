// He comes apart: every solid material under one group gets a burn-away edge, and a cloud of snow and gold embers
// leaves exactly where the edge passes. One number drives both: 0 = whole, 1 = gone.
//
//   const d = createDissolve({ count: 2600 });
//   d.patch(group);                         // once at load, before the shaders are compiled
//   d.begin(group, origin, wind, seconds);  // samples the surface in the pose it has right now
//   d.set(k, t);                            // k 0..1 = how far, t = seconds since begin()
//   d.reset();
import * as THREE from 'three';

const HEIGHT = 3.4;      // metres from the first thing to go (the hem) to the last (his eyes)
const ROUGH = 0.26;      // how ragged the edge is
const WIDE = 3.1;        // things further from the middle than this are not part of him (his hat may lie anywhere)

// The same field in GLSL and in JS, so that an ember starts where the hole opens.
const FIELD = /* glsl */`
float dissolveField(vec3 p) {
  float g = dot(sin(p * 3.1 + 0.7), cos(p.zxy * 4.3)) * 0.22;
  g += dot(sin(p * 9.7), cos(p.zxy * 12.1 + 1.9)) * 0.10;
  g += dot(sin(p * 27.0 + 2.1), cos(p.zxy * 31.0)) * 0.035;
  return clamp(p.y / ${HEIGHT.toFixed(2)}, 0.0, 1.0) * ${(1 - ROUGH).toFixed(2)} + (0.5 + g) * ${ROUGH.toFixed(2)};
}`;
const { sin, cos } = Math;
function field(x, y, z) {
  const d = (a, o, b, q) => sin(x * a + o) * cos(z * b + q) + sin(y * a + o) * cos(x * b + q) + sin(z * a + o) * cos(y * b + q);
  const g = d(3.1, 0.7, 4.3, 0) * 0.22 + d(9.7, 0, 12.1, 1.9) * 0.10 + d(27, 2.1, 31, 0) * 0.035;
  return Math.min(1, Math.max(0, y / HEIGHT)) * (1 - ROUGH) + (0.5 + g) * ROUGH;
}
const REACH = 1.16;      // k = 1 must be past the highest value of the field

export function createDissolve({ count = 2600 } = {}) {
  const U = { uDisK: { value: 0 }, uDisO: { value: new THREE.Vector3() } };
  const patched = new WeakSet();

  function patchMaterial(mat, again) {
    if (!mat || patched.has(mat)) return;
    patched.add(mat);
    if (again) mat.needsUpdate = true;             // it may have been compiled already (only ever before the fight)
    const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    mat.onBeforeCompile = function (sh, renderer) {
      if (before) before.call(this, sh, renderer);
      const vs = sh.vertexShader, fs = sh.fragmentShader;
      if (!vs.includes('#include <project_vertex>') || !fs.includes('#include <common>')) return;
      Object.assign(sh.uniforms, U);
      sh.vertexShader = vs.replace('#include <common>', '#include <common>\nvarying vec3 vDisP;\nuniform vec3 uDisO;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 disW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ndisW = instanceMatrix * disW;\n#endif\nvDisP = (modelMatrix * disW).xyz - uDisO;');
      const glow = `
if (uDisK > 0.0) {
  float disE = 1.0 - smoothstep(0.0, 0.055, disD);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.02, 0.012, 0.01), smoothstep(0.17, 0.05, disD) * 0.85);
  gl_FragColor.rgb += mix(vec3(1.3, 0.30, 0.04), vec3(3.4, 1.75, 0.50), disE * disE * disE) * disE;
}`;
      let f = fs.replace('#include <common>', '#include <common>\nvarying vec3 vDisP;\nuniform float uDisK;' + FIELD);
      f = f.replace(/void main\(\)\s*\{/, (m) => m + `
float disD = 1.0;
if (uDisK > 0.0 && dot(vDisP.xz, vDisP.xz) < ${(WIDE * WIDE).toFixed(1)}) { disD = dissolveField(vDisP) - uDisK * ${REACH.toFixed(2)}; if (disD < 0.0) discard; }`);
      f = f.includes('#include <opaque_fragment>') ? f.replace('#include <opaque_fragment>', '#include <opaque_fragment>' + glow)
        : f.replace(/\}\s*$/, glow + '\n}');
      sh.fragmentShader = f;
    };
    mat.customProgramCacheKey = function () { return (key ? key.call(this) : '') + '|dissolve'; };
  }

  // ---------------------------------------------------------------- the cloud
  const geo = new THREE.BufferGeometry();
  const aPos = new Float32Array(count * 3), aDir = new Float32Array(count * 3), aData = new Float32Array(count * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(aPos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aDir', new THREE.BufferAttribute(aDir, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aData', new THREE.BufferAttribute(aData, 4).setUsage(THREE.DynamicDrawUsage)); // born at, seed, kind, size
  const PU = { uT: { value: 0 }, uH: { value: 1080 }, uO: U.uDisO, uWind: { value: new THREE.Vector3(1, 0, 0) } };
  const cloud = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: PU, transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute vec3 aDir; attribute vec4 aData;
      uniform float uT, uH; uniform vec3 uO, uWind;
      varying vec4 vC; varying float vHot;
      void main() {
        float t = uT - aData.x, s = aData.y, ember = aData.z;
        float life = mix(1.7, 3.0, fract(s * 7.31)) + ember * mix(1.0, 3.4, fract(s * 3.77));
        float a = clamp(t / life, 0.0, 1.0);
        vec3 p = position;
        float out1 = 1.0 - exp(-2.2 * max(t, 0.0));
        p += aDir * out1 * (ember > 0.5 ? mix(0.12, 0.34, fract(s * 5.1)) : mix(0.3, 0.6, fract(s * 5.1)));
        // embers climb and wind around the place where he knelt, snow sinks
        float rise = ember > 0.5 ? (0.34 * t + 0.27 * t * t) * mix(0.55, 1.25, fract(s * 9.7)) : 0.30 * out1 - 0.42 * t * t;
        p.y += rise;
        vec2 c = p.xz - uO.xz;
        float w = t * t * 0.22 * mix(0.5, 1.4, fract(s * 2.9)) * (ember > 0.5 ? 1.0 : 0.35);
        c = mat2(cos(w), -sin(w), sin(w), cos(w)) * c * (1.0 - 0.28 * ember * smoothstep(0.0, 2.2, t));
        p.xz = uO.xz + c;
        p += uWind * (0.22 * t * t) * mix(0.4, 1.2, fract(s * 4.3));
        p += 0.11 * out1 * vec3(sin(t * 3.1 + s * 40.0), sin(t * 2.3 + s * 71.0), cos(t * 2.7 + s * 55.0));
        if (ember < 0.5) p.y = max(p.y, uO.y + 0.03);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float on = step(0.0, t) * step(t, life) * smoothstep(0.0, 0.05, t);
        float fade = on * (1.0 - smoothstep(0.45, 1.0, a));
        float flick = 0.65 + 0.35 * sin(t * (17.0 + 9.0 * fract(s * 6.1)) + s * 90.0);
        vHot = ember;
        vec3 hot = mix(vec3(2.5, 1.55, 0.46), vec3(1.9, 0.36, 0.045), smoothstep(0.05, 0.75, a)) * flick;
        vC = ember > 0.5 ? vec4(hot * fade, 0.0) : vec4(vec3(0.50, 0.58, 0.76), 1.0) * (0.5 * fade);
        gl_PointSize = on * clamp(aData.w * uH * projectionMatrix[1][1] * 0.5 / max(gl_Position.w, 0.1), 1.0, 64.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec4 vC; varying float vHot;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float k = vHot > 0.5 ? exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r) : smoothstep(1.0, 0.15, r);
        gl_FragColor = vC * k;
        if (vHot > 0.5) gl_FragColor.rgb += vC.r * vec3(0.9, 0.8, 0.62) * exp(-r * r * 34.0);      // only the heart is white
      }`,
  }));
  cloud.name = 'dissolve-cloud';
  cloud.frustumCulled = false;
  cloud.visible = false;
  cloud.renderOrder = 20;

  const meshes = [], v = new THREE.Vector3(), n = new THREE.Vector3(), o = new THREE.Vector3();
  let seconds = 2.6;

  function solids(group, instancedToo) {       // his eyes and lids are instanced: they burn with him, but no ember starts from them
    meshes.length = 0;
    const walk = (m) => {
      if (m.name === 'crozier') return;             // iron does not melt with him, it stays standing
      if (m.isMesh && m.geometry && m.geometry.attributes.position && (instancedToo || !m.isInstancedMesh)) meshes.push(m);
      for (const c of m.children) walk(c);
    };
    walk(group);
    return meshes;
  }
  const shown = (m) => { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; };

  return {
    object: cloud,
    uniforms: U,
    patch(group, again = false) {
      if (!group) return 0;
      let k = 0;
      for (const m of solids(group, true)) for (const mat of [].concat(m.material)) if (mat && (mat.isMeshStandardMaterial || mat.isMeshBasicMaterial || mat.isMeshLambertMaterial || mat.isMeshPhongMaterial)) { patchMaterial(mat, again); k++; }
      return k;
    },

    begin(group, origin, wind, dur = 2.6) {
      seconds = dur;
      U.uDisO.value.copy(origin);
      PU.uWind.value.copy(wind);
      const list = (group ? solids(group) : []).filter((m) => shown(m) && m.geometry.attributes.position.count > 20);
      let total = 0;
      for (const m of list) { m.updateWorldMatrix(true, false); total += Math.min(m.geometry.attributes.position.count, 9000); }
      let i = 0;
      const put = (x, y, z) => {
        o.set(x - origin.x, y - origin.y, z - origin.z);
        n.set(o.x, 0, o.z); if (n.lengthSq() < 1e-5) n.set(Math.random() - 0.5, 0, Math.random() - 0.5);
        n.normalize(); n.y = Math.random() * 0.6 - 0.1;
        const j = i * 3, q = i * 4, ember = Math.random() < 0.6 ? 1 : 0, big = Math.random();
        aPos[j] = x; aPos[j + 1] = y; aPos[j + 2] = z;
        aDir[j] = n.x; aDir[j + 1] = n.y; aDir[j + 2] = n.z;
        aData[q] = (field(o.x, o.y, o.z) / REACH) * seconds;
        aData[q + 1] = Math.random();
        aData[q + 2] = ember;
        aData[q + 3] = ember ? 0.034 + 0.055 * big * big * big : 0.03 + 0.09 * big * big;
        i++;
      };
      for (const m of list) {
        const N = m.geometry.attributes.position.count;
        const want = Math.min(count - i, Math.ceil(count * Math.min(N, 9000) / Math.max(total, 1)));
        for (let k = 0; k < want; k++) {
          const idx = (Math.random() * N) | 0;
          try { m.getVertexPosition(idx, v); } catch { v.fromBufferAttribute(m.geometry.attributes.position, idx); }
          v.applyMatrix4(m.matrixWorld);
          if (Number.isFinite(v.x + v.y + v.z)) put(v.x, v.y, v.z);
        }
      }
      while (i < count) { // no body to sample: a kneeling shape
        const h = Math.random() * 2.6, a = Math.random() * 6.283, r = (1.15 - h * 0.32) * Math.sqrt(0.5 + 0.5 * Math.random());
        put(origin.x + Math.cos(a) * r, origin.y + h, origin.z + Math.sin(a) * r);
      }
      for (const a of ['position', 'aDir', 'aData']) geo.attributes[a].needsUpdate = true;
      PU.uT.value = 0;
      cloud.visible = true;
    },

    set(k, t, height) {
      U.uDisK.value = k;
      PU.uT.value = t;
      if (height) PU.uH.value = height;
      if (t > seconds + 6) cloud.visible = false;
    },

    reset() {
      U.uDisK.value = 0;
      cloud.visible = false;
    },
  };
}
