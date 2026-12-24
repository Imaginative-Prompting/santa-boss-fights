// @module key=lights order=10
// All real light in the game: one moon with the only live shadow map, a sky fill, and six point lights made once at load.
// Nobody else creates lights: a new light would recompile every shader in the middle of the fight.
//
//   G.lights.flash(pos, color, intensity, seconds, distance)   an explosion, a spark, a hit
//   G.lights.borrow('name') -> PointLight, .release('name')    a light you move yourself for a while
//   G.lights.lantern                                           the player's lantern (follows him unless you place it)
//   G.lights.setPhase(1|2, sec) .setWarm(0..1, sec) .surge(sec) .setDawn(0..1)
//   G.lights.warm = { color, level }                           for painted light pools, so they match the real ones
//   G.lights.staticShadow = { value: texture }                 r = moonlight, g = ambient light; uv = worldXZ / 64 + 0.5
import * as THREE from 'three';
import { MOON_DIR, LAMPS, TREE } from './layout.js';
import { snowy, noiseTexture } from './lib.js';

// Most pixels are out of reach of most lamps, but three.js works out all six for every one of them. Skip those that give nothing:
// the picture stays exactly the same (their colour is zero in every material), and weak graphics chips get the time back.
{
  const C = THREE.ShaderChunk, call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const src = C.lights_fragment_begin, a = src.indexOf('getPointLightInfo( pointLight, geometryPosition, directLight );'), b = src.indexOf(call, a), end = src.indexOf('#pragma unroll_loop_end', a);
  if (a > 0 && b > a && b < end) C.lights_fragment_begin = src.slice(0, b) + 'if ( directLight.visible ) { ' + call + ' }' + src.slice(b + call.length);
}

const col = (h) => new THREE.Color(h);
const MOON = [col(0xbccbf6), col(0x7fa6c8)], SKY = [col(0x3f5a92), col(0x26374f)], GROUND = [col(0x3a4a70), col(0x262e3c)];
const FILL = [col(0xb4a4ac), col(0x84888c)];                  // nearly neutral: blue light alone turns his red coat black
const WARM = [col(0xffb45a), col(0xff7a2a)], FIRE = col(0xffa04c),  // fire light is kept yellow: orange on blue snow would turn magenta
  SUN = col(0xffc48a), SUN_SKY = col(0x5b76b4), SUN_GROUND = col(0x48506a);   // morning: the sky stays blue, only the sun is gold
const SHADOW_AREA = 64;                                      // metres covered by the baked shadows
const ease = (a, b, dt, sec) => a + (b - a) * (1 - Math.exp((-3.2 * dt) / Math.max(sec, 1e-3)));
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export default function create(G) {
  const scene = G.scene;
  const toMoon = new THREE.Vector3(...MOON_DIR), toSun = new THREE.Vector3(0.93, 0.22, -0.36).normalize();

  const moon = new THREE.DirectionalLight(0xa9c1ff, 2.2);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 });
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.035; moon.shadow.radius = 2;
  const hemi = new THREE.HemisphereLight(0x3f5a92, 0x3a4a70, 1.1);
  // The moon stands behind everybody, so what faces us would be black. Snow throws light back: a low, weak, shadowless
  // light from the camera's left. It comes in so flat that the ground hardly sees it, but coats and faces do.
  const fill = new THREE.DirectionalLight(0xb4a4ac, 1);
  fill.castShadow = false;
  scene.add(moon, moon.target, hemi, fill, fill.target);

  // 0 lantern | 1, 2 the two nearest lamps | 3 the tree | 4 to borrow, in phase 2 the fire in his chest | 5 flashes
  const pool = [];
  for (let i = 0; i < 6; i++) {
    const l = new THREE.PointLight(0xffb45a, 0, [7, 13, 13, 70, 14, 14][i], 2);
    l.position.set(0, -50, 0); l.castShadow = false;
    scene.add(l); pool.push(l);
  }
  const [lantern, lampA, lampB, treeLight, spare, flashLight] = pool;
  lantern.color.set(0xffa94d);
  treeLight.position.set(TREE.x, 9, TREE.z + 8);

  const warm = { color: WARM[0].clone(), level: 1 };
  let phase = 0, phaseTo = 0, phaseSec = 1, heat = 1, heatTo = 1, heatSec = 1, surge = 0, surgeSec = 1, dawn = 0, dead = 0, pulse = 0, t = 0, chest = 0;
  let half = 14, every = 1, tickN = 0;
  const owner = new Map();                                   // light -> name of who has borrowed it
  const slots = [{ light: lampA, lamp: -1, k: 0 }, { light: lampB, lamp: -1, k: 0 }];
  const flash = { t: 1, dur: 1, power: 0 };
  const focus = new THREE.Vector3(0, 0, 3), v = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3();
  const flick = (s) => 1 + 0.045 * Math.sin(t * 9.1 + s * 5) + 0.035 * Math.sin(t * 15.7 + s * 11) + 0.03 * Math.sin(t * 3.3 + s * 2);
  const lampLevel = (i) => { const l = G.lamps?.list?.[i]; return !l ? 1 : typeof l.level === 'number' ? l.level : l.on === false ? 0 : 1; };

  function placeLamps(dt) {
    for (const s of slots) {
      if (owner.has(s.light)) { s.k = 0; continue; }         // lent out: comes back softly
      const other = slots[s === slots[0] ? 1 : 0].lamp;
      let best = -1, bd = 1e9, cur = 1e9;
      for (let i = 0; i < LAMPS.length; i++) {
        if (i === other || lampLevel(i) < 0.05) continue;
        const d = Math.hypot(LAMPS[i].x - focus.x, LAMPS[i].z - focus.z);
        if (i === s.lamp) cur = d;
        if (d < bd) { bd = d; best = i; }
      }
      const move = best !== s.lamp && bd < cur - 3;          // fade out, jump while dark, fade in: never a visible pop
      s.k = Math.max(0, Math.min(1, s.k + (move ? -dt : dt) * 2.2));
      if (move && s.k <= 0) s.lamp = best;
      if (s.lamp < 0) { s.light.intensity = 0; continue; }
      const L = LAMPS[s.lamp], live = G.lamps?.list?.[s.lamp];
      s.light.position.set(live?.x ?? L.x * 0.97, (live?.y ?? L.y) + 0.1, live?.z ?? L.z * 0.97);
      s.light.intensity = (46 - 20 * phase) * smooth(s.k) * lampLevel(s.lamp) * warm.level * flick(s.lamp);
      s.light.color.copy(warm.color);
    }
  }

  function placeMoon() {
    const p = G.player?.pos, b = G.boss?.pos;
    let want = 13;
    if (p && b) { focus.set((p.x + b.x) / 2, 0, (p.z + b.z) / 2); want = Math.hypot(p.x - b.x, p.z - b.z) / 2 + 6.5; }
    else if (p) focus.set(p.x, 0, p.z);
    want = Math.min(21, Math.max(12, Math.ceil(want / 3) * 3));
    if (want > half || want < half - 3.5) half = want;       // in steps with slack, so the shadow edge never crawls
    const cam = moon.shadow.camera;
    if (cam.right !== half) { cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.updateProjectionMatrix(); }
    dir.copy(dawn > 0.4 ? toSun : toMoon);
    right.crossVectors(THREE.Object3D.DEFAULT_UP, dir).normalize(); up.crossVectors(dir, right);
    const px = (2 * half) / moon.shadow.mapSize.x, a = Math.round(focus.dot(right) / px) * px, c = Math.round(focus.dot(up) / px) * px;
    v.copy(right).multiplyScalar(a).addScaledVector(up, c).addScaledVector(dir, focus.dot(dir));
    moon.target.position.copy(v); moon.position.copy(v).addScaledVector(dir, 45);
    moon.target.updateMatrixWorld();
    G.camera.getWorldDirection(v); v.y = 0;
    if (v.lengthSq() > 1e-4) {
      v.normalize(); const c2 = Math.cos(0.62), s2 = Math.sin(0.62);      // 35 degrees to the left of the lens, 20 degrees up
      fill.position.copy(focus).add(right.set((-v.x * c2 + v.z * s2) * 20, 7.5, (-v.z * c2 - v.x * s2) * 20));
      fill.target.position.copy(focus); fill.target.updateMatrixWorld();
    }
  }

  // ---------- long moon shadows of everything that never moves, drawn into one texture at load ----------
  const bakeRT = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  bakeRT.texture.anisotropy = 8;
  const staticShadow = { value: bakeRT.texture };
  let baked = false, bakedSun = false, envPhase = 0, kit = null;
  function bakeKit() {                                       // made once and kept, so a second bake in the middle of a fight is cheap
    const flat = (straight) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uL: { value: toMoon.clone() } },
      vertexShader: `uniform vec3 uL; varying float vY; void main() { vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        p = modelMatrix * p; vY = p.y; ${straight ? '' : 'p.xz -= uL.xz * (max(p.y, 0.0) / uL.y);'}
        gl_Position = vec4(p.xz / ${(SHADOW_AREA / 2).toFixed(1)}, 0.0, 1.0); }`,
      fragmentShader: `varying float vY; void main() { if (vY < -0.05 ${straight ? '|| vY > 1.6' : ''}) discard; gl_FragColor = ${straight ? 'vec4(1.0, 0.0, 1.0, 1.0)' : 'vec4(0.0, 1.0, 1.0, 1.0)'}; }`,
    });
    const top = new THREE.OrthographicCamera(-220, 220, 220, -220, 0.1, 600);
    top.position.set(0, 300, 0); top.lookAt(0, 0, 0); top.layers.set(5); top.updateMatrixWorld();
    const raw = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: false });
    // soft edges: a tight blur for the shadow, a wide one for the darkness around the feet of things
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { tA: { value: raw.texture } },
      vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tA; varying vec2 u; void main() { float s = 0.0, a = 0.0;
        for (int i = 0; i < 20; i++) { float f = float(i), g = f * 2.39996, d = sqrt((f + 0.5) / 20.0); vec2 o = vec2(cos(g), sin(g)) * d;
          s += texture2D(tA, u + o * (3.2 / 2048.0)).r; a += texture2D(tA, u + o * (22.0 / 2048.0)).g; }
        gl_FragColor = vec4(s / 20.0, mix(0.35, 1.0, a / 20.0), 1.0, 1.0); }`,
    }));
    quad.frustumCulled = false;
    const blur = new THREE.Scene(); blur.add(quad);
    return { mats: [flat(false), flat(true)], top, raw, blur, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), found: [], c: new THREE.Color() };
  }
  // Call again when scenery has changed for good (a column fell). It sees geometry, instance matrices and .visible, not custom shaders.
  function bakeShadows() {
    const r = G.renderer; if (!r) return;
    const k = (kit ||= bakeKit());
    k.found.length = 0;
    scene.traverseVisible((o) => { if (o.isMesh && o.userData.staticShadow) { o.updateWorldMatrix(true, false); o.layers.enable(5); k.found.push(o); } });
    const keep = { rt: r.getRenderTarget(), bg: scene.background, fog: scene.fog, over: scene.overrideMaterial, auto: r.autoClear, a: r.getClearAlpha(), sh: r.shadowMap.autoUpdate, tone: r.toneMapping };
    r.getClearColor(k.c);
    try {
      scene.background = null; scene.fog = null; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping;
      r.setRenderTarget(k.raw); r.setClearColor(0xffffff, 1); r.autoClear = false; r.clear();
      for (const m of k.mats) { m.uniforms.uL.value.copy(bakedSun ? toSun : toMoon); scene.overrideMaterial = m; r.render(scene, k.top); }
      scene.overrideMaterial = null;
      r.setRenderTarget(bakeRT); r.clear(); r.render(k.blur, k.cam);
    } finally {
      scene.overrideMaterial = keep.over; scene.background = keep.bg; scene.fog = keep.fog; r.shadowMap.autoUpdate = keep.sh; r.toneMapping = keep.tone;
      r.autoClear = keep.auto; r.setClearColor(k.c, keep.a); r.setRenderTarget(keep.rt);
      for (const o of k.found) o.layers.disable(5);
    }
    api.staticCasters = k.found.length; baked = true;
  }
  // The head and the coat already throw his shadow: the beard's 66 000 triangles add nothing to it.
  const trimCasters = () => scene.traverse((o) => { if (o.castShadow && /beard|hair/i.test(o.name)) o.castShadow = false; });

  const api = {
    moon, hemi, fill, pool, lantern, warm, staticShadow, bakeShadows, staticCasters: 0,
    get phase() { return phase; }, get dawn() { return dawn; },
    setPhase(n, sec = 1.2) { phaseTo = n >= 2 ? 1 : 0; phaseSec = sec; },
    setWarm(k, sec = 0.8) { heatTo = k; heatSec = sec; },
    surge(sec = 0.15) { surge = 1; surgeSec = sec; },
    setDawn(k) { dawn = Math.min(1, Math.max(0, k || 0)); },
    borrow(name) {
      for (const [l, n] of owner) if (n === name) return l;
      for (const l of [spare, lampB, lampA]) if (!owner.has(l)) { owner.set(l, name); l.intensity = 0; l.distance = 14; l.decay = 2; return l; }
      return null;                                           // all three are out: do without
    },
    release(name) { for (const [l, n] of owner) if (n === name) { owner.delete(l); l.intensity = 0; l.distance = l === spare ? 14 : 13; l.decay = 2; } },
    applyEnvironment(k = phase) {                            // same size and format, so swapping costs nothing
      const s = G.sky; if (!s?.envMap) return;
      scene.environment = k > 0.5 && s.envMap2 ? s.envMap2 : s.envMap; scene.environmentIntensity = 0.3;
    },
    flash(pos, color = 0xffb45a, power = 60, dur = 0.25, dist = 14) {
      const left = flash.power * Math.max(0, 1 - flash.t / flash.dur);
      if (!pos || power < left) return;
      flashLight.position.set(pos.x, Math.max(0.6, pos.y ?? 1), pos.z); flashLight.color.set(color); flashLight.distance = dist;
      const c = flashLight.color; if (c.b < 0.12) c.g = Math.max(c.g, c.r * 0.27);   // bright deep orange would turn pink on film, fire turns yellow
      flash.t = 0; flash.dur = dur; flash.power = power;
    },

    async init() {
      if (!G.snow) {                                         // stand-in floor until the real snow is there
        const g = new THREE.CircleGeometry(62, 64).rotateX(-Math.PI / 2), m = snowy({ color: 0xa9b8d0, vertexColors: false, foot: 0, bump: 0.12 });
        const floor = new THREE.Mesh(g, m); floor.receiveShadow = true; floor.name = 'floor-standin'; scene.add(floor);
      }
      noiseTexture();
    },

    update(dt) {
      if (!baked) { trimCasters(); bakeShadows(); }
      const d = G.paused ? 0 : G.simulating ? dt : Math.min(G.rdt, 0.05);
      t += d;
      phase = ease(phase, phaseTo, d, phaseSec); heat = ease(heat, heatTo, d, heatSec);
      dead = ease(dead, G.state === 'dead' ? 1 : 0, G.paused ? 0 : G.rdt, 2.2);
      surge = Math.max(0, surge - d / Math.max(surgeSec * 4, 0.05)); pulse = Math.max(0, pulse - (G.rdt || d) * 2.6);
      const m = G.music, loud = m?.level || 0, beat = (m?.beatPulse || 0) * loud * 0.06, bar = (m?.barPulse || 0) * loud * 0.14;   // the fires breathe with the music
      const lift = (1 + surge * 1.4) * (1 + beat * (1 - phase) + bar * phase);

      warm.color.copy(WARM[0]).lerp(WARM[1], phase); warm.level = heat * lift * (1 - 0.35 * dead) * (1 - 0.7 * dawn);

      // moon -> eclipse in phase 2 -> goes down, and the sun comes up on the other side
      const sunUp = smooth((dawn - 0.4) / 0.6), moonUp = 1 - smooth(dawn / 0.4);
      if (dawn > 0.4) { moon.color.copy(SUN); moon.intensity = 3.1 * sunUp; }
      else { moon.color.copy(MOON[0]).lerp(MOON[1], phase); moon.intensity = (2.6 - 0.9 * phase) * moonUp * (1 + 0.45 * pulse) * (1 - 0.05 * dead); }
      hemi.color.copy(SKY[0]).lerp(SKY[1], phase).lerp(SUN_SKY, sunUp); hemi.groundColor.copy(GROUND[0]).lerp(GROUND[1], phase).lerp(SUN_GROUND, sunUp);
      hemi.intensity = 0.95 - 0.15 * phase + 0.5 * sunUp - 0.1 * dead;
      fill.color.copy(FILL[0]).lerp(FILL[1], phase).lerp(SUN, sunUp * 0.2); fill.intensity = (1.0 - 0.1 * phase + 0.3 * sunUp) * (1 - 0.15 * dead);
      if (dawn > 0.4 !== bakedSun) { bakedSun = dawn > 0.4; bakeShadows(); }   // at this moment moon and sun are both dark: nobody sees the shadows turn
      if (Math.round(phase) !== envPhase) { envPhase = Math.round(phase); api.applyEnvironment(phase); }
      if (every === 1 || ++tickN % every === 0) { placeMoon(); moon.shadow.needsUpdate = true; }
      placeLamps(d);

      const glow = G.tree?.glow ?? 1, fire = Math.max(G.tree?.fire ?? 0, G.tree ? 0 : phase);
      treeLight.color.copy(WARM[0]).lerp(FIRE, Math.min(1, fire));
      treeLight.position.y = 9 + 3 * fire + Math.sin(t * 5.3) * 0.4 * fire;
      treeLight.intensity = (190 * glow * warm.level + 300 * fire * lift * (1 + 0.12 * Math.sin(t * 12.7) + 0.08 * Math.sin(t * 7.9))) * (1 - 0.8 * dawn);

      const p = G.player?.pos;
      if (p) { const y = G.player.yaw || 0; lantern.position.set(p.x + Math.cos(y) * 0.3 + Math.sin(y) * 0.15, (p.y || 0) + 0.95, p.z - Math.sin(y) * 0.3 + Math.cos(y) * 0.15); }
      lantern.intensity = 3.2 * flick(7) * (1 - 0.6 * dawn) * (p ? 1 : 0);

      if (!owner.has(spare)) {
        const b = G.boss?.lockPoint || G.boss?.pos;
        chest = Math.min(1, Math.max(0, chest + (G.boss?.hidden ? -6 : 3) * d));   // goes out when he leaves through a chimney, comes up where he steps out
        if (b && phase > 0.02 && G.state !== 'won') {
          if (!G.boss?.hidden) spare.position.set(b.x, Math.max(2.6, b.y || 0), b.z);
          spare.color.copy(FIRE); spare.distance = 9.5;
          spare.intensity = 38 * phase * chest * flick(3) * lift;
        } else spare.intensity = 0;
      } else chest = 0;

      flash.t += G.rdt || d;
      const f = Math.max(0, 1 - flash.t / flash.dur); flashLight.intensity = flash.power * f * f;
    },

    reset() { phase = phaseTo = 0; heat = heatTo = 1; surge = pulse = dawn = dead = chest = 0; owner.clear(); spare.intensity = 0; envPhase = 0; api.applyEnvironment(0); flash.power = 0; flash.t = 1; },
  };

  // Runs once behind the loading screen, when every module has built its things.
  (G.warm ||= []).push(() => { if (!baked) { trimCasters(); bakeShadows(); } });

  const on = (n, f) => G.bus?.on(n, f);
  on('boss:phase', (e) => api.setPhase(e.n, 1.2));
  on('p2:dark', () => api.setWarm(0, 0.8));
  on('p2:roar', () => { api.setWarm(1, 0.12); api.setPhase(2, 0.25); api.surge(0.15); });
  on('dawn', (e) => api.setDawn(e.k));
  on('player:perfect', () => { pulse = 1; });
  on('player:deflect', (e) => api.flash(e.pos, 0xffd27a, 38, 0.2, 9));
  on('impact', (e) => { if (e.kind === 'gift') api.flash(e.pos, 0xff7a22, 170, 0.45, 18); });
  const quality = (e) => {                                    // weak laptops: smaller map, or the shadow pass only every second frame
    const q = e.q || {}, n = e.level === 'low' ? 1024 : 2048;
    if (e.level && moon.shadow.mapSize.x !== n) { moon.shadow.mapSize.set(n, n); moon.shadow.map?.dispose(); moon.shadow.map = null; moon.shadow.radius = n < 2048 ? 1 : 2; }   // the blur counts in texels
    every = q.shadowEvery === 2 ? 2 : 1; moon.shadow.autoUpdate = every === 1; moon.shadow.needsUpdate = true;
  };
  on('quality', quality); on('quality:eco', quality);
  return api;
}
