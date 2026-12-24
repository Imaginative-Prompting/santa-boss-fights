// @module key=render order=1
// The picture: draws the scene in high dynamic range, then adds contact shadows, moon shafts, bloom, lens, film curve and grade.
//   G.render.frame(rdt)                      once per rendered frame, draws everything
//   G.render.fx.{chroma,radial,blurX,flash,desat,vignette,dark} 0..1, radialCx/radialCy 0..1 (centre), flashColor (THREE.Color)
//   G.render.setGrade(name, seconds)         'title' 'p1' 'transition' 'p2' 'death' 'victory' 'sack'
//   G.render.setDof(on, focusDistance, strength 0..1)
//   G.render.override = {scene, camera}      draws another small scene instead of the world (null = back)
//   G.render.envFrom(scene, blur)            → PMREM texture for scene.environment
import * as THREE from 'three';
import { VERT, DEPTH, AO, AO_BLUR, DOWN, UP, STREAK, DOF, FINAL, PRESENT, ENLARGE, VIEW } from './shaders.js';
import { depthUniforms } from './depth.js';

// A lamp is a small glowing body, not a point: without this a lantern hanging 20 cm from a cape or a beard burns it white.
{
  const c = THREE.ShaderChunk, was = '1.0 / max( pow( lightDistance, decayExponent ), 0.01 )';
  if (c.lights_pars_begin.includes(was)) c.lights_pars_begin = c.lights_pars_begin.replace(was, '1.0 / ( pow( lightDistance, decayExponent ) + 0.5 )');
}

const V3 = (x, y = x, z = x) => new THREE.Vector3(x, y, z);

// exposure, contrast (S-curve 0..1), saturation, vignette, bloom, streak, shaft strength + colour, gain (linear, before the film
// curve), lift (added to the shadows after it), high (tint of the highlights)
const GRADES = {
  title:      { exposure: 1.0, contrast: 0.32, saturation: 1.06, cold: 0.70, vignette: 0.42, bloom: 0.216, streak: 0.22, shaft: 0.88, shaftColor: V3(0.36, 0.50, 0.92), gain: V3(1.0, 1.0, 1.03), lift: V3(0.006, 0.014, 0.034), high: V3(1.03, 1.0, 0.95), grain: 0.022 },
  p1:         { exposure: 1.0, contrast: 0.26, saturation: 1.08, cold: 0.70, vignette: 0.30, bloom: 0.189, streak: 0.22, shaft: 0.70, shaftColor: V3(0.36, 0.50, 0.92), gain: V3(1.0, 1.0, 1.03), lift: V3(0.006, 0.014, 0.034), high: V3(1.03, 1.0, 0.95), grain: 0.020 },
  transition: { exposure: 0.88, contrast: 0.40, saturation: 1.04, cold: 0.60, vignette: 0.50, bloom: 0.270, streak: 0.34, shaft: 0.7, shaftColor: V3(0.36, 0.42, 0.66), gain: V3(1.0, 1.0, 1.02), lift: V3(0.007, 0.009, 0.026), high: V3(1.05, 0.99, 0.90), grain: 0.030 },
  p2:         { exposure: 0.94, contrast: 0.36, saturation: 1.08, cold: 0.62, vignette: 0.40, bloom: 0.243, streak: 0.28, shaft: 0.55, shaftColor: V3(0.36, 0.42, 0.66), gain: V3(1.0, 1.0, 1.02), lift: V3(0.007, 0.010, 0.026), high: V3(1.06, 0.99, 0.88), grain: 0.026 },
  death:      { exposure: 1.28, contrast: 0.36, saturation: 0.74, cold: 0.72, vignette: 0.42, bloom: 0.162, streak: 0.11, shaft: 0.9, shaftColor: V3(0.34, 0.42, 0.64), gain: V3(0.98, 0.99, 1.06), lift: V3(0.008, 0.012, 0.026), high: V3(1.0, 1.0, 0.98), grain: 0.034 },
  victory:    { exposure: 1.06, contrast: 0.32, saturation: 1.12, cold: 1.0, vignette: 0.26, bloom: 0.300, streak: 0.26, shaft: 0.55, shaftColor: V3(1.0, 0.66, 0.34), gain: V3(1.02, 1.0, 0.99), lift: V3(0.004, 0.012, 0.036), high: V3(1.05, 1.0, 0.92), grain: 0.018 },
  sack:       { exposure: 1.0, contrast: 0.34, saturation: 1.05, cold: 0.70, vignette: 0.55, bloom: 0.297, streak: 0.26, shaft: 0.0, shaftColor: V3(0.4), gain: V3(1.03, 0.99, 0.96), lift: V3(0.010, 0.006, 0.010), high: V3(1.04, 1.0, 0.92), grain: 0.030 },
};

const FALLBACK_Q = { tier: 'high', scale: 1, shadowMap: 2048, msaa: 4, ao: 1, bloom: true, dof: true, godrays: true, sharpen: 0.25 };

// three.js writes the whole surface model once per lamp into every lit shader. As a real loop each program is about half as long,
// which is what counts on Windows, where every one of them is translated and optimised while the player waits.
function shortLampLoop() {
  const C = THREE.ShaderChunk, src = C.lights_fragment_begin, open = '#pragma unroll_loop_start', close = '#pragma unroll_loop_end';
  const a = src.indexOf(open, src.indexOf('PointLight pointLight;')), b = src.indexOf(close, a);
  if (a < 0 || b < 0 || !src.slice(a, b).includes('getPointLightInfo(')) return;
  C.lights_fragment_begin = src.slice(0, a) + `for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( directLight.visible ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}` + src.slice(b + close.length);
}

export default function create(G) {
  shortLampLoop();
  const params = new URLSearchParams(location.search);
  let renderer = G.renderer;
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ canvas: G.canvas || document.getElementById('game') || undefined, antialias: false, alpha: false, stencil: false, depth: true, powerPreference: 'high-performance' });
    G.renderer = renderer;
    G.canvas = renderer.domElement;
  }
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // the last pass writes display values itself
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  renderer.setClearColor(0x05070d, 1);

  // ---------------------------------------------------------------- full-screen drawing
  const quadGeo = new THREE.BufferGeometry();
  quadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(quadGeo);
  quad.frustumCulled = false;
  quad.matrixAutoUpdate = false;
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const allPasses = [];

  function pass(name, fragmentShader, uniforms, extra = {}) {
    const m = new THREE.ShaderMaterial({ name: 'post/' + name, glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fog: false, ...extra });
    allPasses.push(m);
    return m;
  }
  function draw(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    timer.begin(material.name);
    renderer.render(quad, quadCam);
    timer.end();
  }

  // ?gpu : how long the graphics card works on every step (ms, running average) → G.render.gpu
  const gpu = {};
  const timer = (() => {
    const none = { begin() {}, end() {} };
    if (!params.has('gpu')) return none;
    const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!ext) return none;
    const open = []; let cur = null;
    return {
      begin(name) {
        for (let i = 0; i < open.length; i++) {
          const o = open[i];
          if (!gl.getQueryParameter(o.q, gl.QUERY_RESULT_AVAILABLE)) continue;
          if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(o.q, gl.QUERY_RESULT) / 1e6; gpu[o.name] = gpu[o.name] === undefined ? ms : gpu[o.name] * 0.9 + ms * 0.1; }
          gl.deleteQuery(o.q); open.splice(i--, 1);
        }
        if (cur || open.length > 200) return;
        cur = { name, q: gl.createQuery() }; gl.beginQuery(ext.TIME_ELAPSED_EXT, cur.q);
      },
      end() { if (!cur) return; gl.endQuery(ext.TIME_ELAPSED_EXT); open.push(cur); cur = null; },
    };
  })();

  // ---------------------------------------------------------------- targets
  const HDR = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
  const T = {};                 // all render targets
  const LEVELS = 6;
  const size = { w: 0, h: 0, cssW: 0, cssH: 0, outW: 0, outH: 0, scale: 1, msaa: -1 };

  function free() { for (const k in T) { if (Array.isArray(T[k])) T[k].forEach((t) => t.dispose()); else T[k].dispose(); delete T[k]; } }

  const isLite = () => q.tier === 'low' || q.tier === 'medium';
  function build(w, h, msaa) {
    free();
    // Weak graphics share their memory with the processor: 32 instead of 64 bits per pixel, the grain hides the coarser steps.
    const LIGHT = isLite() ? { ...HDR, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : HDR;
    T.scene = new THREE.WebGLRenderTarget(w, h, { ...LIGHT, depthBuffer: true, samples: msaa });
    T.scene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    T.scene.depthTexture.minFilter = T.scene.depthTexture.magFilter = THREE.NearestFilter;
    const hw = Math.max(2, Math.ceil(w / 2)), hh = Math.max(2, Math.ceil(h / 2));
    T.depth = new THREE.WebGLRenderTarget(hw, hh, { ...HDR, type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    T.ao = new THREE.WebGLRenderTarget(hw, hh, { ...HDR, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    T.ao2 = new THREE.WebGLRenderTarget(hw, hh, { ...HDR, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    T.down = []; T.up = [];
    for (let i = 0, bw = hw, bh = hh; i < LEVELS; i++) {
      T.down.push(new THREE.WebGLRenderTarget(bw, bh, LIGHT));
      bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1);
    }
    T.streak = new THREE.WebGLRenderTarget(T.down[2].width, T.down[2].height, LIGHT);
    T.streak2 = new THREE.WebGLRenderTarget(T.down[2].width, T.down[2].height, LIGHT);
    T.dof = new THREE.WebGLRenderTarget(hw, hh, HDR);
    T.ldr = new THREE.WebGLRenderTarget(w, h, { ...HDR, type: THREE.UnsignedByteType });
    T.ldr2 = new THREE.WebGLRenderTarget(w, h, { ...HDR, type: THREE.UnsignedByteType });
    depthUniforms.tDepth.value = T.depth.texture;
    depthUniforms.uRes.value.set(w, h);
  }

  // ---------------------------------------------------------------- materials
  const U = (o) => { const r = {}; for (const k in o) r[k] = { value: o[k] }; return r; };
  const mDepth = pass('depth', DEPTH, U({ tRaw: null, uNear: 0.1, uFar: 400 }));
  const aoUniforms = U({ tDepth: null, uTexel: new THREE.Vector2(), uTan: new THREE.Vector2(), uFull: new THREE.Vector2(), uAoRadius: 1.1, uAoPower: 2.3, uCamWorld: new THREE.Matrix4(), tShadow: null, uShadowMat: new THREE.Matrix4(), uCamPos: V3(0), uMoonDir: V3(0, 1, 0), uShaftFar: 46, uShaftHeight: 0.16, uTime: 0, uTaps: 9, uSteps: 0 });
  const mAo = pass('ao + shafts', AO, aoUniforms);
  const mBlur = pass('ao blur', AO_BLUR, U({ tMap: null, uDir: new THREE.Vector2() }));
  const mFirst = pass('bloom first', DOWN, U({ tMap: null, uTexel: new THREE.Vector2(), uThreshold: 1.0, uHaze: 0.035 }), { defines: { FIRST: 1 } });
  const mDown = pass('bloom down', DOWN, U({ tMap: null, uTexel: new THREE.Vector2() }));
  const mUp = pass('bloom up', UP, U({ tMap: null, uTexel: new THREE.Vector2(), uGain: 1 }), { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const mStreak = pass('streak', STREAK, U({ tMap: null, uDir: new THREE.Vector2(), uCut: 1.2 }));
  const mDof = pass('dof', DOF, U({ tMap: null, tDepth: null, uAspect: new THREE.Vector2(1, 1), uFocus: 6, uRange: 2, uMaxBlur: 0.012 }));
  const fin = U({
    tScene: null, tBloom: null, tStreak: null, tAo: null, tDepthFull: null, tDof: null, uNearFar: new THREE.Vector2(0.1, 400),
    uPx: new THREE.Vector2(), uHalfTexel: new THREE.Vector2(), uAspect: new THREE.Vector2(1, 1), uTime: 0, uSeed: 0,
    uBloom: 0.15, uStreak: 0.1, uExposure: 1, uContrast: 0.3, uSaturation: 1, uColdSat: 0.7, uVignette: 0.3, uShaft: 1, uAoOn: 1, uDofOn: 0, uBright: 1, uGrain: 0.02,
    uShaftColor: V3(0.4), uGain: V3(1), uLift: V3(0), uHigh: V3(1), uAoTint: V3(0.10, 0.13, 0.22),
    uChroma: 0, uRadial: 0, uBlurX: 0, uHurt: 0, uFrost: 0, uDesat: 0, uFlash: 0, uDark: 0, uCenter: new THREE.Vector2(0.5, 0.5), uFlashColor: V3(1), tWarp: null, uWarp: 0,
  });
  let mFinal = null;
  function buildFinal(lens) {
    if (lens) Object.assign(fin, lens.uniforms);
    mFinal = pass('final', FINAL(lens && lens.glsl), fin);
  }
  const pres = U({ tMap: null, uTexel: new THREE.Vector2(), uSharp: 0.25, uGrain: 0.02, uSeed: 0, uMore: 0 });
  let mEnlarge = null;
  const mPresent = pass('present', PRESENT, pres);
  const mView = params.has('view') && pass('view', VIEW, U({ tMap: null, uMask: new THREE.Vector4(), uScale: 1 }));

  // ---------------------------------------------------------------- size + quality
  let q = FALLBACK_Q, managed = false, source = null;
  function apply(s) {
    const w = Math.max(16, Math.round(s.w)), h = Math.max(16, Math.round(s.h)), msaa = q.msaa | 0;
    const outW = Math.round(s.outW || s.cssW), outH = Math.round(s.outH || s.cssH);
    if (outW !== size.outW || outH !== size.outH) {
      renderer.setSize(outW, outH, false);
      renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    }
    if (w !== size.w || h !== size.h || msaa !== size.msaa || isLite() !== size.lite) build(w, h, Math.min(msaa, renderer.capabilities.maxSamples));
    Object.assign(size, { w, h, cssW: s.cssW, cssH: s.cssH, outW, outH, scale: w / outW, msaa, lite: isLite() });
  }
  function fitWindow() {
    const cssW = window.innerWidth, cssH = window.innerHeight, k = q.scale || 1;
    apply({ cssW, cssH, w: cssW * k, h: cssH * k });
  }

  // ---------------------------------------------------------------- grade
  const now = {}, from = {}, to = {};
  const copyGrade = (dst, src) => { for (const k in src) { if (src[k].isVector3) (dst[k] || (dst[k] = V3(0))).copy(src[k]); else dst[k] = src[k]; } };
  copyGrade(now, GRADES.title); copyGrade(from, GRADES.title); copyGrade(to, GRADES.title);
  let gradeT = 1, gradeDur = 1, gradeName = 'title';
  function setGrade(name, seconds = 1.5) {
    const g = GRADES[name] || (typeof name === 'object' ? name : null);
    if (!g || name === gradeName) return;
    gradeName = name;
    copyGrade(from, now); copyGrade(to, g);
    gradeDur = Math.max(0.001, seconds); gradeT = 0;
  }
  function stepGrade(dt) {
    if (gradeT >= 1) return;
    gradeT = Math.min(1, gradeT + dt / gradeDur);
    const k = gradeT * gradeT * (3 - 2 * gradeT);
    for (const n in to) { if (to[n].isVector3) now[n].lerpVectors(from[n], to[n], k); else now[n] = from[n] + (to[n] - from[n]) * k; }
  }

  const fx = { chroma: 0, radial: 0, blurX: 0, flash: 0, desat: 0, vignette: 0, dark: 0, hurt: 0, frost: 0, radialCx: 0.5, radialCy: 0.5, flashColor: new THREE.Color(1, 1, 1) };
  const dof = { on: false, focus: 6, strength: 0, target: 0 };
  let brightness = 1, reduceFlash = false;

  // ---------------------------------------------------------------- the moon light that casts the shadow
  let sun = null, sunSearch = 0;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function findSun() {
    const l = G.lights;
    if (l) for (const k of ['moon', 'sun', 'key', 'dir']) if (l[k] && l[k].isDirectionalLight) return l[k];
    let found = null;
    G.scene.traverse((o) => { if (!found && o.isDirectionalLight && o.castShadow) found = o; });
    return found;
  }

  // three draws all shadows with ONE material and picks its program anew whenever things of different kinds (plain, instanced,
  // skinned, batched) follow each other: more than half the script time of the shadow pass. So every kind has a material of its own.
  const shadowKinds = new Map(); let shadowSort = 0;
  function sortShadows() {
    G.scene.traverse((o) => {
      const m = o.material;
      if (!o.castShadow || !m || o.customDepthMaterial || !(o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh) || Array.isArray(m)) return;
      if (m.alphaTest > 0 || m.alphaToCoverage || m.alphaMap || m.displacementMap || o.morphTargetInfluences) return;   // shadows with holes: three has its own way for those
      const kind = o.isSkinnedMesh ? 'skinned' : o.isBatchedMesh ? 'batch' : o.instanceColor ? 'many, coloured' : 'many';
      let d = shadowKinds.get(kind);
      if (!d) { shadowKinds.set(kind, d = new THREE.MeshDepthMaterial()); d.name = 'shadow of ' + kind; }
      o.customDepthMaterial = d;
    });
  }

  let distortFailed = false;
  const view = params.get('view');
  const stats = { calls: 0, triangles: 0 };

  // ---------------------------------------------------------------- one frame
  function frame(rdt = 0.016) {
    if (source) q = source.q || q;
    if (!managed) { if (size.cssW !== window.innerWidth || size.cssH !== window.innerHeight || !size.w) fitWindow(); }
    else if (!size.w) fitWindow();
    if (size.msaa !== (q.msaa | 0) || size.lite !== isLite()) apply(size);
    if (!mFinal) buildFinal(null);
    if (G.state === 'won' && gradeName !== 'victory' && (G.stateTime || 0) > 18) setGrade('victory', 3);
    stepGrade(rdt);
    dof.strength += (dof.target - dof.strength) * Math.min(1, rdt * 6);

    const over = api.override;
    const scene = over ? over.scene : G.scene, camera = over ? over.camera : G.camera;
    if (!scene || !camera) return;
    const aspect = size.w / size.h;
    if (camera.isPerspectiveCamera && Math.abs(camera.aspect - aspect) > 1e-3) { camera.aspect = aspect; camera.updateProjectionMatrix(); }

    renderer.info.reset();
    renderer.autoClear = true;
    if (--shadowSort <= 0 && !over) { shadowSort = 240; sortShadows(); }      // now and then: things join the scene later
    const shadowAuto = renderer.shadowMap.autoUpdate;      // half-rate shadows on weak graphics: world/lighting.js decides
    renderer.setRenderTarget(T.scene);
    timer.begin('scene + shadows');
    renderer.render(scene, camera);
    timer.end();
    renderer.autoClear = false;

    const near = camera.near, far = camera.far;
    depthUniforms.uNear.value = near; depthUniforms.uFar.value = far;
    renderer.shadowMap.autoUpdate = false;

    const hw = T.depth.width, hh = T.depth.height;
    mDepth.uniforms.tRaw.value = T.scene.depthTexture;
    mDepth.uniforms.uNear.value = near; mDepth.uniforms.uFar.value = far;
    draw(mDepth, T.depth);

    // contact shadows + moon shafts, both half size, blurred together
    if ((!sun || !sun.parent) && --sunSearch <= 0) { sun = findSun(); sunSearch = 30; }
    const tier = q.tier;
    const taps = !q.ao ? 0 : tier === 'medium' || q.ao === 1 ? 9 : 14;
    const shadowTex = sun && sun.shadow && sun.shadow.map && sun.shadow.map.depthTexture;
    const steps = q.godrays && shadowTex && !over && now.shaft > 0.01 ? (tier === 'medium' ? 7 : 10) : 0;
    const useAo = (taps || steps) > 0;
    if (useAo) {
      const a = aoUniforms;
      a.tDepth.value = T.depth.texture;
      a.uTexel.value.set(1 / hw, 1 / hh); a.uFull.value.set(1 / size.w, 1 / size.h);
      const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / (camera.zoom || 1);
      a.uTan.value.set(ty * camera.aspect, ty);
      a.uCamWorld.value.copy(camera.matrixWorld);
      a.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);
      a.uTime.value = G.time || 0;
      if (steps) {
        a.tShadow.value = shadowTex;
        a.uShadowMat.value.copy(sun.shadow.matrix);
        a.uMoonDir.value.copy(tmp.setFromMatrixPosition(sun.matrixWorld)).sub(tmp2.setFromMatrixPosition(sun.target.matrixWorld)).normalize();
      }
      a.uTaps.value = taps; a.uSteps.value = steps;
      draw(mAo, T.ao);
      mBlur.uniforms.tMap.value = T.ao.texture; mBlur.uniforms.uDir.value.set(1.4 / hw, 0);
      draw(mBlur, T.ao2);
      mBlur.uniforms.tMap.value = T.ao2.texture; mBlur.uniforms.uDir.value.set(0, 1.4 / hh);
      draw(mBlur, T.ao);
    }

    const dofOn = dof.strength > 0.01 && q.dof !== false;
    if (dofOn) {
      const d = mDof.uniforms;
      d.tMap.value = T.scene.texture; d.tDepth.value = T.depth.texture;
      d.uAspect.value.set(1 / aspect, 1); d.uFocus.value = dof.focus; d.uRange.value = Math.max(0.5, dof.focus * 0.28); d.uMaxBlur.value = 0.018 * dof.strength;
      draw(mDof, T.dof);
    }

    // bloom
    const down = T.down;
    if (q.bloom !== false) {
      mFirst.uniforms.tMap.value = T.scene.texture; mFirst.uniforms.uTexel.value.set(1 / size.w, 1 / size.h);
      draw(mFirst, down[0]);
      for (let i = 1; i < LEVELS; i++) {
        mDown.uniforms.tMap.value = down[i - 1].texture; mDown.uniforms.uTexel.value.set(1 / down[i - 1].width, 1 / down[i - 1].height);
        draw(mDown, down[i]);
      }
      const s = mStreak.uniforms, sw = T.streak.width;
      s.tMap.value = down[2].texture; s.uDir.value.set(1.6 / sw, 0); s.uCut.value = 1.1; draw(mStreak, T.streak2);
      s.tMap.value = T.streak2.texture; s.uDir.value.set(7.0 / sw, 0); s.uCut.value = 0; draw(mStreak, T.streak);
      for (let i = LEVELS - 1; i > 0; i--) {
        mUp.uniforms.tMap.value = down[i].texture; mUp.uniforms.uTexel.value.set(1 / down[i].width, 1 / down[i].height); mUp.uniforms.uGain.value = 1.0;
        draw(mUp, down[i - 1]);
      }
    }

    // air that bends what is behind it (G.distort draws offsets into its own small target, or returns null)
    let warp = null;
    if (!over && G.distort && G.distort.render) { try { warp = G.distort.render(renderer, camera, T.depth.texture, size) || null; } catch (e) { if (!distortFailed) { distortFailed = true; console.error('[render] distort', e); } } }
    fin.tWarp.value = warp; fin.uWarp.value = warp ? 1 : 0;

    // final
    const f = fin, calm = reduceFlash ? 0.25 : 1;
    f.tScene.value = T.scene.texture; f.tBloom.value = down[0].texture; f.tStreak.value = T.streak.texture; f.tAo.value = T.ao.texture; f.tDepthFull.value = T.scene.depthTexture; f.uNearFar.value.set(near, far); f.tDof.value = T.dof.texture;
    f.uPx.value.set(1 / size.w, 1 / size.h); f.uHalfTexel.value.set(1 / hw, 1 / hh); f.uAspect.value.set(aspect, 1);
    f.uTime.value = G.rtime || 0; f.uSeed.value = pres.uSeed.value = ((G.frame || 0) % 61) * 3.17;
    f.uBloom.value = q.bloom === false ? 0 : now.bloom; f.uStreak.value = q.bloom === false ? 0 : now.streak;
    f.uExposure.value = now.exposure; f.uContrast.value = now.contrast; f.uSaturation.value = now.saturation; f.uColdSat.value = now.cold;
    f.uVignette.value = Math.min(1, now.vignette + fx.vignette); f.uShaft.value = steps ? now.shaft * 0.05 : 0; f.uAoOn.value = useAo ? 1 : 0; f.uDofOn.value = dofOn ? 1 : 0;
    f.uShaftColor.value.copy(now.shaftColor); f.uGain.value.copy(now.gain); f.uLift.value.copy(now.lift); f.uHigh.value.copy(now.high);
    f.uGrain.value = pres.uGrain.value = now.grain; f.uBright.value = brightness;
    f.uChroma.value = fx.chroma * calm; f.uRadial.value = fx.radial * calm; f.uBlurX.value = fx.blurX * calm; f.uFlash.value = Math.min(1, fx.flash * calm); f.uDesat.value = fx.desat; f.uDark.value = Math.min(1, fx.dark);
    f.uHurt.value = fx.hurt; f.uFrost.value = fx.frost; f.uCenter.value.set(fx.radialCx, fx.radialCy); f.uFlashColor.value.set(fx.flashColor.r, fx.flashColor.g, fx.flashColor.b);

    // Smooth edges always: hardware anti-aliasing alone leaves steps on very bright edges, and the mist is half size.
    draw(mFinal, T.ldr);
    pres.tMap.value = T.ldr.texture; pres.uTexel.value.set(1 / size.w, 1 / size.h); pres.uSharp.value = q.sharpen || 0;
    if (mEnlarge && (size.w !== size.outW || size.h !== size.outH)) {
      pres.uMore.value = 1; draw(mPresent, T.ldr2); pres.uMore.value = 0;
      pres.tMap.value = T.ldr2.texture;
      draw(mEnlarge, null);
    } else draw(mPresent, null);

    if (view) debugView();
    renderer.shadowMap.autoUpdate = shadowAuto;
    renderer.autoClear = true;
    stats.calls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles;
  }

  function debugView() {
    const u = mView.uniforms; u.uScale.value = 1; u.uMask.value.set(0, 0, 0, 0);
    if (view === 'ao') { u.tMap.value = T.ao.texture; u.uMask.value.set(1, 0, 0, 0); }
    else if (view === 'shaft') { u.tMap.value = T.ao.texture; u.uMask.value.set(0, 0, 0.2, 0); }
    else if (view === 'depth') { u.tMap.value = T.depth.texture; u.uMask.value.set(0.02, 0, 0, 0); }
    else if (view === 'bloom') u.tMap.value = T.down[0].texture;
    else if (view === 'streak') u.tMap.value = T.streak.texture;
    else if (view === 'raw') u.tMap.value = T.scene.texture;
    else return;
    draw(mView, null);
  }

  // ---------------------------------------------------------------- public
  let pmrem = null;
  const api = {
    frame, fx, setGrade, stats, size, gpu, grades: GRADES, override: null, depthUniforms,
    get grade() { return gradeName; },
    get tuning() { return { now, ao: aoUniforms, final: fin, bloom: mFirst.uniforms }; },
    setDof(on, focus = 6, strength = 1) { dof.focus = focus; dof.target = on ? strength : 0; },
    setQuality(o) { if (typeof o === 'object') q = { ...q, ...o }; size.msaa = -1; },
    setScale(k) { q = { ...q, scale: k }; fitWindow(); },
    /** Reflections and ambient light from a small scene (sky, windows): put the result in scene.environment. */
    envFrom(scene, blur = 0.03) {
      pmrem = pmrem || new THREE.PMREMGenerator(renderer);
      return pmrem.fromScene(scene, blur, 0.1, 1000).texture;
    },
    /** All full-screen shaders compile now, not in the first fight. */
    warm() {
      if (!size.w) fitWindow();
      if (!mFinal) buildFinal(null);
      for (const m of allPasses) { quad.material = m; renderer.compile(quad, quadCam); }
      // really draw each one once: many drivers finish building a shader only then
      const auto = renderer.autoClear; renderer.autoClear = false;
      const half = T.ao2.clone(), tiny = T.down[LEVELS - 1].clone(); half.setSize(2, 2); tiny.setSize(2, 2);   // targets of their own: a pass must never draw into the picture it reads
      for (const m of allPasses) draw(m, m === mFinal ? T.ldr2 : m.name.startsWith('post/ao') ? half : m === mDepth ? T.depth : m === mPresent || m === mEnlarge ? null : tiny);
      renderer.setRenderTarget(null); renderer.autoClear = auto; half.dispose(); tiny.dispose();
    },
    async init() {
      const [lens, up, quality, settings] = await Promise.all([
        import('../fx/lens.js').catch(() => null), import('./upscale.js').catch(() => null), import('../quality.js').catch(() => null), import('../settings.js').catch(() => null)]);
      if (lens && lens.LENS_GLSL) buildFinal({ glsl: lens.LENS_GLSL, uniforms: lens.lensUniforms || {} });
      else buildFinal(null);
      if (up && up.UPSCALE_GLSL) mEnlarge = pass('enlarge', ENLARGE(up.UPSCALE_GLSL), pres);
      const ql = quality && (quality.quality || quality.default);
      if (ql && ql.attach) {
        q = ql.q || q;
        managed = true; source = ql;
        try { ql.attach({ renderer, apply }); } catch (e) { managed = false; source = null; console.error('[render] quality.attach', e); }
      }
      const st = settings && (settings.settings || settings.default);
      if (st && st.on) { st.on('brightness', (v) => { brightness = +v || 1; }); st.on('reduceFlash', (v) => { reduceFlash = !!v; }); }
      if (!size.w) fitWindow();
      api.warm();
    },
    state(s, prev) {
      if (s === 'title') setGrade('title', 1.2);
      else if (s === 'intro') setGrade('p1', 2);
      else if (s === 'fight') setGrade(G.boss && G.boss.phase === 2 ? 'p2' : 'p1', prev === 'restart' || prev === 'title' ? 0.35 : 1.5);
      else if (s === 'transition') setGrade('transition', 1.5);
      else if (s === 'dead') setGrade('death', 1.6);
      // 'won' keeps the night until the sun comes up: cine/kill.js calls setGrade('victory') at dawn (forced below if it never does)
    },
    reset() { fx.chroma = fx.radial = fx.blurX = fx.flash = fx.desat = fx.vignette = fx.dark = fx.hurt = fx.frost = 0; api.override = null; dof.target = 0; },
  };
  return api;
}
