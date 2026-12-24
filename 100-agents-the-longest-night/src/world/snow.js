// @module key=snow order=11
// The ground: snow that remembers. Real relief (a clipmap mesh that follows the view) over a floor of old flagstones,
// carved in rings with the names of thousands of children. Whatever touches the snow presses, drags or blows it away.
//
//   G.snow.stamp(x, z, r, depth)                       a round dent
//   G.snow.stamp({ type, x, z, rot, sx, sz, depth, rim })   type: disc boot furrow crater ring slash body scatter
//        sx, sz = full size in metres (sz along yaw `rot`), depth 0..1 (1 = down to the stone), furrow also takes x2, z2
//   G.snow.shock({ x, z, r0, r1, time, depth, arc, yaw, delay })   a wave that clears the snow, constant speed
//   G.snow.heightAt(x, z)   G.snow.depthAt(x, z) 0 fresh snow .. 1 bare stone
//   G.snow.pulse(x, z, 'gold'|'red'|'white', radius, seconds)      the carved names light up in a ring, through the snow
//   G.snow.setHeat(0..1, seconds)                      phase 2: the names burn
import * as THREE from 'three';
import * as LAYOUT from './layout.js';
import { DEPTH, DEFORM_SIZE, TERRAIN_SIZE, TERRAIN_RES, terrainGrid, groundHeight, shoreCrust } from './terrain.js';
import { STAMP_VERT, STAMP_FRAG, DETAIL_FRAG, FADE_FRAG, QUAD_VERT, GROUND_PARS, GROUND_VERT, GROUND_FRAG_PARS, GROUND_SURFACE, NO_STAINS } from './snow.glsl.js';
import { drawNames, drawMedallion, NAME_ROWS } from './snownames.js';

const MAX_STAMPS = 192, MAX_SHOCKS = 12;
const TYPES = { disc: 0, boot: 1, furrow: 2, crater: 3, ring: 4, slash: 5, body: 6, scatter: 7 };
const CPU_RES = 224, CELL = DEFORM_SIZE / CPU_RES;
const QUALITY = {
  ultra:  { n: 112, cell: 0.045, res: 2048 },
  high:   { n: 80, cell: 0.055, res: 2048 },
  medium: { n: 64, cell: 0.065, res: 2048 },
  low:    { n: 48, cell: 0.09, res: 1024, lite: true },
};

/** One mesh, all levels of detail: position = (column, level, row), in cells from the middle of its level. */
function clipmap(n, levels) {
  const pos = [], idx = [], half = n / 2, hole = n / 4 - 2;
  for (let l = 0; l < levels; l++) {
    const base = pos.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(i - half, l, j - half);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i - half, z = j - half;
      if (l > 0 && x >= -hole && x < hole && z >= -hole && z < hole) continue;   // the finer level is there
      const a = base + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
      if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const up = new Int8Array(pos.length); for (let i = 1; i < up.length; i += 3) up[i] = 127;
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3, true));      // only there so that three offsets the shadow lookup
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return g;
}

function terrainTexture() {
  const n = TERRAIN_RES, h = terrainGrid(), data = new Uint16Array(n * n * 4), f = THREE.DataUtils.toHalfFloat, k = n / TERRAIN_SIZE / 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p = j * n + i, o = p * 4;
    const l = h[i ? p - 1 : p], r = h[i < n - 1 ? p + 1 : p], u = h[j ? p - n : p], d = h[j < n - 1 ? p + n : p];
    data[o] = f(h[p]); data[o + 1] = f((r - l) * k); data[o + 2] = f((d - u) * k); data[o + 3] = f(shoreCrust(((i + 0.5) / n - 0.5) * TERRAIN_SIZE, ((j + 0.5) / n - 0.5) * TERRAIN_SIZE));
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export default function create(G) {
  const renderer = G.renderer;
  const level = (G.qualityCtl && G.qualityCtl.q && G.qualityCtl.q.tier) || (typeof G.quality === 'string' ? G.quality : 'high');
  const Q = QUALITY[level] || QUALITY.high;

  // ---------------------------------------------------------------- the map that remembers: R = pressed 0..1, G = piled up 0..1
  const deform = new THREE.WebGLRenderTarget(Q.res, Q.res, {
    format: THREE.RGFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false,
  });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const aA = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage); // x z cos sin
  const aB = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage); // half x, half z, type, seed
  const aC = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage); // depth, rim, p1, p2
  const sg = new THREE.InstancedBufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  sg.setIndex([0, 1, 2, 0, 2, 3]);
  sg.setAttribute('aA', aA); sg.setAttribute('aB', aB); sg.setAttribute('aC', aC);
  sg.instanceCount = 0;
  const stampMat = new THREE.ShaderMaterial({
    vertexShader: STAMP_VERT, fragmentShader: STAMP_FRAG, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false, fog: false,
  });
  const stampMesh = new THREE.Mesh(sg, stampMat); stampMesh.frustumCulled = false;
  const stampScene = new THREE.Scene(); stampScene.add(stampMesh);

  // new snow keeps falling: every half second the marks lose a little
  const quad = new THREE.PlaneGeometry(2, 2);
  const fadeMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT, fragmentShader: FADE_FRAG, uniforms: { uKeep: { value: new THREE.Vector2(1, 1) } }, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, toneMapped: false, fog: false,
  });
  const fadeMesh = new THREE.Mesh(quad, fadeMat); fadeMesh.frustumCulled = false;
  const fadeScene = new THREE.Scene(); fadeScene.add(fadeMesh);

  // ---------------------------------------------------------------- fine relief: wind ripples, lumps, grain (drawn once by the graphics card)
  const detail = new THREE.WebGLRenderTarget(512, 512, {
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: true, anisotropy: 8,
  });
  const detailMat = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: DETAIL_FRAG, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
  const detailScene = new THREE.Scene(), detailMesh = new THREE.Mesh(quad, detailMat);
  detailMesh.frustumCulled = false; detailScene.add(detailMesh);

  function renderInto(target, scene, clear) {
    const old = renderer.getRenderTarget(), auto = renderer.autoClear, sh = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    if (clear) {
      const a = renderer.getClearAlpha(); renderer.getClearColor(tmpColor);
      renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); renderer.setClearColor(tmpColor, a);
    }
    if (scene) renderer.render(scene, cam);
    renderer.setRenderTarget(old); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sh;
  }
  const tmpColor = new THREE.Color();
  renderInto(detail, detailScene, true);
  renderInto(deform, null, true);

  // ---------------------------------------------------------------- carved names and the seal in the middle
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const namesCanvas = mkCanvas(2048, 1024), sealCanvas = mkCanvas(1024, 1024);
  const canvasTex = (c, wrap) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    return t;
  };
  const tNames = canvasTex(namesCanvas, true), tSeal = canvasTex(sealCanvas, false);

  // ---------------------------------------------------------------- the ground itself
  const col = (hex) => new THREE.Color(hex);
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const U = {
    tTerrain: { value: terrainTexture() }, tDeform: { value: deform.texture }, tDetail: { value: detail.texture },
    tNames: { value: tNames }, tSeal: { value: tSeal },
    uFocus: { value: new THREE.Vector2(0, 12) }, uCell: { value: Q.cell }, uHalf: { value: Q.n / 2 },
    uTexel: { value: DEFORM_SIZE / Q.res }, uPix: { value: 0.0009 }, uSnowTime: { value: 0 },
    uMoon: { value: new THREE.Vector3(...(LAYOUT.MOON_DIR || [-0.45, 0.62, -0.64])).normalize() },
    uSnow: { value: col(0xa9b8d0) }, uPacked: { value: col(0x7d8ca6) }, uStone: { value: col(0x78869f) },
    uHeat: { value: 0 }, uHeatWave: { value: new THREE.Vector4(0, 0, 0, 0) },   // x z radius strength: the front that sets the names on fire
    uBoss: { value: new THREE.Vector3(0, -8, 0) },                              // x z heat under his feet
    uPulse: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },        // x z radius strength
    uPulseCol: { value: [col(0xffb45a), col(0xffb45a), col(0xffb45a)] },
    uForgive: { value: new THREE.Vector4(0, 0, 0, 0) },                         // x z radius glow: names inside are forgiven
    uStep: { value: new THREE.Vector4() }, uKnight: { value: new THREE.Vector2(99, 99) },
    uGlint: { value: 1 }, tStatic: { value: white },
  };
  let stainGlsl = NO_STAINS, stains = null;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
  mat.name = 'snow';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, stains || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + GROUND_PARS + GROUND_VERT)
      .replace('#include <beginnormal_vertex>', 'vec3 snowPos = snowVertex();\nvec3 objectNormal = vSnowN;')
      .replace('#include <begin_vertex>', 'vec3 transformed = snowPos;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', (Q.lite ? '#define SNOW_LITE\n' : '') + '#include <common>\n' + GROUND_PARS + stainGlsl + GROUND_FRAG_PARS)
      .replace('#include <color_fragment>', GROUND_SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(sNormal, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += sGlow;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('vDirectionalShadowCoord[ i ] ) : 1.0;', 'vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= sMoonlit.r;'))
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= sAO * mix(0.45, 1.0, sMoonlit.g); reflectedLight.directDiffuse *= mix(1.0, sAO, 0.45);
        // light that wanders through the snow: shadows and far sides turn blue instead of black
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.010, 0.019, 0.042) * (1.0 - sBare) * sAO;
        totalEmissiveRadiance += reflectedLight.directDiffuse * snowGlints(sP, sView, sDist) * (1.0 - sBare) * uGlint;`);
  };
  const mesh = new THREE.Mesh(clipmap(Q.n, 8), mat);
  mesh.name = 'snow'; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = 5;
  mesh.matrixAutoUpdate = false;
  G.scene.add(mesh);

  // ---------------------------------------------------------------- stamping
  let count = 0, seed = 1;
  const press = new Float32Array(CPU_RES * CPU_RES);
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function put(type, x, z, rot, hx, hz, depth, rim, p1, p2) {
    if (!(Math.abs(x) < 30 && Math.abs(z) < 30) || !(hx > 0) || !(hz > 0)) return;
    if (count >= MAX_STAMPS) flush();
    const i = count++ * 4, A = aA.array, B = aB.array, C = aC.array;
    A[i] = x; A[i + 1] = z; A[i + 2] = Math.cos(rot); A[i + 3] = Math.sin(rot);
    B[i] = hx; B[i + 1] = hz; B[i + 2] = type; B[i + 3] = rnd() * 64;
    C[i] = depth; C[i + 1] = rim; C[i + 2] = p1; C[i + 3] = p2;
    if (type !== 7) remember(type, x, z, A[i + 2], A[i + 3], hx, hz, depth, p1);
  }

  // coarse copy for the processor: what do feet stand on here?
  function remember(type, x, z, c, s, hx, hz, depth, inner) {
    const R = Math.hypot(hx, hz), k = depth * Math.min(1, Math.min(hx, hz) / 0.16);
    const i0 = Math.max(0, Math.floor((x - R) / CELL + CPU_RES / 2)), i1 = Math.min(CPU_RES - 1, Math.floor((x + R) / CELL + CPU_RES / 2));
    const j0 = Math.max(0, Math.floor((z - R) / CELL + CPU_RES / 2)), j1 = Math.min(CPU_RES - 1, Math.floor((z + R) / CELL + CPU_RES / 2));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5 - CPU_RES / 2) * CELL - x, dz = (j + 0.5 - CPU_RES / 2) * CELL - z;
      const u = (dx * c - dz * s) / (hx + 0.1), v = (dx * s + dz * c) / (hz + 0.1), d = u * u + v * v;
      if (d > 1 || (type === 4 && d < inner * inner)) continue;
      const o = j * CPU_RES + i;
      if (press[o] < k) press[o] = k;
    }
  }

  function stamp(a, z, r, depth) {
    if (typeof a === 'number') { r = r || 0.3; put(0, a, z, 0, r, r, depth === undefined ? 0.9 : depth, 0.5, 0, 0); return; }
    const type = TYPES[a.type] === undefined ? 0 : TYPES[a.type];
    let x = a.x, zz = a.z, rot = a.rot || 0, sx = a.sx || (a.r ? a.r * 2 : 0.5), sz = a.sz || sx;
    if (a.x2 !== undefined) {                        // a line from a to b
      const dx = a.x2 - x, dz = a.z2 - zz, len = Math.hypot(dx, dz);
      if (len > 1e-4) rot = Math.atan2(dx, dz);
      x += dx / 2; zz += dz / 2; sz = len + sx;
    }
    put(type, x, zz, rot, sx / 2, sz / 2, a.depth === undefined ? 1 : a.depth, a.rim === undefined ? 0.5 : a.rim, a.band ? 1 - a.band / (sx / 2) : (a.inner || 0), a.arc || 0);
    if (type === 3) put(7, x, zz, rot, sx * 1.05, sz * 1.05, 0.55 * (a.depth || 1), 0.7, 0.42, 0);   // clods that fell around the crater
  }

  const shocks = Array.from({ length: MAX_SHOCKS }, () => ({ on: false, x: 0, z: 0, r0: 0, r1: 1, t: 0, time: 1, depth: 1, arc: 0, yaw: 0, last: 0 }));
  function shock(o) {
    const s = shocks.find((q) => !q.on) || shocks[0];
    s.on = true; s.x = o.x !== undefined ? o.x : o.pos.x; s.z = o.z !== undefined ? o.z : o.pos.z;
    s.r0 = o.r0 || 0; s.r1 = o.r1 || o.r || 6; s.time = Math.max(0.05, o.time || 0.6); s.t = -(o.delay || 0);
    s.depth = o.depth === undefined ? 0.8 : o.depth; s.arc = o.arc || 0; s.yaw = o.yaw || 0; s.last = s.r0;
    return s;
  }
  function stepShocks(dt) {
    for (const s of shocks) {
      if (!s.on) continue;
      s.t += dt;
      if (s.t <= 0) continue;
      const k = Math.min(1, s.t / s.time), r = s.r0 + (s.r1 - s.r0) * k;
      if (r - s.last > 0.1 || k >= 1) {
        const out = r + 0.12, depth = s.depth * (1 - 0.55 * k * k);
        put(4, s.x, s.z, s.yaw, out, out, depth, 0.75 * (1 - 0.3 * k), Math.max(0, (s.last - 0.35) / out), s.arc);
        s.last = r;
      }
      if (k >= 1) s.on = false;
    }
  }

  function flush() {
    if (!count) return;
    aA.clearUpdateRanges(); aB.clearUpdateRanges(); aC.clearUpdateRanges();
    aA.addUpdateRange(0, count * 4); aB.addUpdateRange(0, count * 4); aC.addUpdateRange(0, count * 4);
    aA.needsUpdate = aB.needsUpdate = aC.needsUpdate = true;
    sg.instanceCount = count;
    renderInto(deform, stampScene, false);
    count = 0;
  }

  // ---------------------------------------------------------------- the names answer
  const PULSE = { gold: col(0xffb45a), red: new THREE.Color().setRGB(0.80, 0.03, 0.01), white: col(0xbfd2ff), ember: col(0xff6a1e) };
  const pulses = [0, 1, 2].map(() => ({ t: 1, time: 1, r: 10, k: 1 }));
  let nextPulse = 0;
  function pulse(x, z, color = 'gold', radius = 12, time = 1.6, strength = 1) {
    const i = nextPulse; nextPulse = (nextPulse + 1) % 3;
    const p = pulses[i]; p.t = 0; p.time = time; p.r = radius; p.k = strength;
    U.uPulse.value[i].set(x, z, 0, 0); U.uPulseCol.value[i].set(PULSE[color] || color);
  }
  let heat = 0, heatTo = 0, heatRate = 1, waveT = -1, forgiveT = -1, stepT = -1;
  function setHeat(v, sec = 3, from) {
    heatTo = v; heatRate = sec > 0 ? Math.abs(v - heat) / sec : 1e6;
    if (v > heat && sec > 0) { waveT = 0; const b = from || (G.boss && G.boss.pos); U.uHeatWave.value.set(b ? b.x : 0, b ? b.z : 0, 0, 1); }
  }

  // ---------------------------------------------------------------- what the snow already knows when the fight begins
  const graves = [];     // where you fell before
  function decorate() {
    const ps = LAYOUT.START ? LAYOUT.START.player : { x: 0, z: 16 }, bs = LAYOUT.START ? LAYOUT.START.boss : { x: 0, z: -8 };
    seed = 4711;
    // he came down the steps, dragging the sack behind him, and has been pacing up and down ever since
    let side = 1;
    for (let z = -26.5; z < bs.z - 1; z += 1.35) {
      const x = bs.x + Math.sin(z * 0.35) * 0.35;
      put(1, x - side * 0.42, z, (rnd() - 0.5) * 0.3, 0.24, 0.47, 0.8, 0.45, 0, 0); side = -side;
    }
    for (let i = 0; i < 9; i++) {
      const z0 = -26.8 + i * 2, z1 = z0 + 2.3, x0 = bs.x + 1.5 + Math.sin(z0 * 0.4) * 0.3, x1 = bs.x + 1.5 + Math.sin(z1 * 0.4) * 0.3;
      stamp({ type: 'furrow', x: x0, z: z0, x2: x1, z2: z1, sx: 1.15, depth: 0.72, rim: 0.7 });
    }
    for (let i = 0; i < 34; i++) {
      const a = i * 0.74 + rnd() * 0.3, r = 2.1 + Math.sin(i * 1.7) * 0.8 + rnd() * 0.5;
      put(1, bs.x + Math.sin(a) * r * 1.5, bs.z + Math.cos(a) * r * 0.8, a + Math.PI / 2 + (rnd() - 0.5) * 0.7, 0.24, 0.46, 0.65 + rnd() * 0.3, 0.4, 0, 0);
    }
    put(3, bs.x, bs.z, 0, 1.5, 1.5, 0.8, 0.4, 0, 0);
    // your own way in from the gate
    side = 1;
    for (let z = 26; z > ps.z + 0.4; z -= 0.72) { put(1, ps.x + side * 0.13 + (rnd() - 0.5) * 0.05, z, Math.PI + (rnd() - 0.5) * 0.2, 0.085, 0.165, 0.9, 0.35, 0, 0); side = -side; }
    // the wind has already uncovered most of the seal, and a few names around it
    for (const [x, z, a, hx, hz] of [[0.2, 0.3, 0.7, 2.7, 1.9], [-1.0, -0.9, 2.1, 1.7, 1.2], [1.5, 1.4, 0.2, 1.5, 1.0], [1.2, -1.3, 1.2, 1.3, 0.8], [-1.7, 1.1, 0.4, 1.2, 0.9]]) put(0, x, z, a, hx, hz, 0.98, 0.22, 0, 0);
    for (let i = 0; i < 9; i++) {
      const a = 0.5 + i * 2.4, r = 5 + ((i * 37) % 11) * 1.35;
      put(0, Math.sin(a) * r, Math.cos(a) * r, a * 1.3, 1.1 + rnd() * 1.5, 0.5 + rnd() * 0.7, 0.86 + rnd() * 0.2, 0.18, 0, 0);
    }
    for (let i = 0; i < graves.length; i++) { const g = graves[i]; put(6, g.x, g.z, g.yaw, 0.62, 0.98, 0.7 * Math.pow(0.8, graves.length - 1 - i), 0.5, 0, 0); }
  }

  let fought = false;      // is there a fight to remember in the snow?
  function reset() {
    count = 0; for (const s of shocks) s.on = false;
    if (fought && G.attempt > 1) {                       // you came back: the last fight still lies there as soft dents under fresh snow
      fadeMat.uniforms.uKeep.value.set(0.3, 0.15); renderInto(deform, fadeScene, false);
      for (let i = 0; i < press.length; i++) press[i] *= 0.3;
    } else { renderInto(deform, null, true); press.fill(0); }
    fought = true;
    decorate(); flush();
    forgiveT = stepT = -1; U.uForgive.value.set(0, 0, 0, 0); U.uStep.value.set(0, 0, 0, 0);
    heat = heatTo = 0; waveT = -1; U.uHeat.value = 0; U.uHeatWave.value.w = 0;
    for (let i = 0; i < 3; i++) { pulses[i].t = pulses[i].time; U.uPulse.value[i].w = 0; }
  }

  // ---------------------------------------------------------------- listening to the fight
  const bus = G.bus;
  if (bus) {
    bus.on('impact', (e) => {
      if (!e || !e.pos) return;
      const p = e.power === undefined ? 0.6 : e.power, r = e.r || 1.5;
      if (e.kind === 'foot') { stamp({ type: 'disc', x: e.pos.x, z: e.pos.z, sx: r * 0.9, depth: 0.5 + 0.5 * p, rim: 0.7 }); return; }
      stamp({ type: 'crater', x: e.pos.x, z: e.pos.z, rot: rnd() * 6.28, sx: r * 2, depth: Math.min(1, 0.55 + p * 0.6), rim: 0.55 + 0.45 * p });
    });
    bus.on('player:death', () => {
      const p = G.player; if (!p || !p.pos) return;
      graves.push({ x: p.pos.x, z: p.pos.z, yaw: p.yaw || 0 }); if (graves.length > 6) graves.shift();
    });
    // whatever he writes down runs through the names under your feet
    bus.on('list:entry', (e) => { const b = G.boss && G.boss.pos; if (b) pulse(b.x, b.z, e && (e.good || e.kind === 'nice') ? 'gold' : 'red', 22, 1.9, 0.9); });
    bus.on('player:perfect', () => { const p = G.player && G.player.pos; if (p) pulse(p.x, p.z, 'gold', 7, 0.8, 0.8); });
    bus.on('boss:phase', (e) => { if (!e || e.n === 2 || e === 2) setHeat(1, 5); });
    bus.on('boss:death', () => setHeat(0, 7));
    bus.on('boss:step', (e) => { const p = (e && e.pos) || (G.boss && G.boss.pos); if (heat > 0.2 && p) { stepT = 0; U.uStep.value.set(p.x, p.z, 0, 0); } });
    // morning: gold runs out from where he knelt, and every line that struck out a name heals behind it
    bus.on('kill:dawn', (e) => { const p = (e && e.pos) || (G.boss && G.boss.pos); forgiveT = 0; U.uForgive.value.set(p ? p.x : 0, p ? p.z : 0, 0, 0.001); });
  }

  // ---------------------------------------------------------------- every frame
  const fwd = new THREE.Vector3();
  let fadeT = 0;
  function frame(dt) {
    const rdt = G.rdt || dt || 0;
    stepShocks(dt);
    flush();
    if (dt > 0 && (fadeT += dt) > 0.5) {
      const keep = Math.exp(-fadeT / 210), keepRim = Math.exp(-fadeT / 130);
      fadeMat.uniforms.uKeep.value.set(keep, keepRim); renderInto(deform, fadeScene, false);
      for (let i = 0; i < press.length; i++) press[i] *= keep;
      fadeT = 0;
    }
    U.uSnowTime.value += rdt;
    const c = G.camera;
    c.getWorldDirection(fwd);
    const len = Math.hypot(fwd.x, fwd.z) || 1, ahead = Math.min(9, 2.6 + Math.max(0, c.position.y) * 1.1);
    U.uFocus.value.set(c.position.x + fwd.x / len * ahead, c.position.z + fwd.z / len * ahead);
    U.uPix.value = 2 * Math.tan(c.fov * Math.PI / 360) / 1080;
    if (heat !== heatTo) { const d = heatRate * rdt; heat = heat < heatTo ? Math.min(heatTo, heat + d) : Math.max(heatTo, heat - d); U.uHeat.value = heat; }
    if (waveT >= 0) { waveT += rdt; const w = U.uHeatWave.value; w.z = waveT * 9; w.w = Math.max(0, 1 - waveT / 5); if (waveT > 5) waveT = -1; }
    if (forgiveT >= 0) { forgiveT += rdt; const f = U.uForgive.value, k = Math.min(1, forgiveT / 6); f.z = 60 * k * k * (1.6 - 0.6 * k); f.w = Math.min(1, forgiveT / 1.2) * (1 - 0.45 * Math.min(1, Math.max(0, forgiveT - 9) / 8)); }
    if (stepT >= 0) { stepT += dt; const v = U.uStep.value, k = Math.min(1, stepT / 0.75); v.z = 0.4 + 7.5 * k; v.w = 0.75 * heat * (1 - k) * (1 - k); if (k >= 1) stepT = -1; }
    const me = G.player && G.player.pos;
    if (me) U.uKnight.value.set(me.x, me.z);
    const b = G.boss && G.boss.pos;
    if (b) U.uBoss.value.set(b.x, b.z, heat);
    for (let i = 0; i < 3; i++) {
      const p = pulses[i], v = U.uPulse.value[i];
      if (p.t < p.time) { p.t += rdt; const k = Math.min(1, p.t / p.time); v.z = p.r * (1 - (1 - k) * (1 - k)); v.w = p.k * (1 - k) * Math.min(1, k * 8); } else v.w = 0;
    }
  }

  /** 0 = fresh snow .. 1 = bare stone */
  function depthAt(x, z) {
    const i = Math.floor(x / CELL + CPU_RES / 2), j = Math.floor(z / CELL + CPU_RES / 2);
    return i < 0 || j < 0 || i >= CPU_RES || j >= CPU_RES ? 0 : press[j * CPU_RES + i];
  }
  /** What you stand on right now: fresh snow, a trampled path or the stone. */
  function heightAt(x, z) { const h = groundHeight(x, z); return h > 0 ? h * (1 - depthAt(x, z)) : h; }

  return {
    object: mesh, uniforms: U, texture: deform.texture, material: mat,
    async init() {
      // blood, soot and embers come from the stain map, if it is there
      const d = await import('./decals.js').catch(() => null);
      if (d && d.STAIN_GLSL && d.stainUniforms) { stainGlsl = d.STAIN_GLSL; stains = d.stainUniforms; mat.needsUpdate = true; }
      if (G.lights && G.lights.staticShadow) U.tStatic.value = G.lights.staticShadow.value;     // long shadows of everything that never moves
      try { await Promise.race([Promise.all([document.fonts.load('600 44px "LN Caps"'), document.fonts.load('600 44px "LN Text"')]), new Promise((r) => setTimeout(r, 1500))]); } catch { /* any serif will do */ }
      drawNames(namesCanvas); drawMedallion(sealCanvas);
      tNames.needsUpdate = tSeal.needsUpdate = true;
      renderInto(deform, fadeScene, false);               // so that its shader exists before the fight does
      reset(); fought = false;
    },
    late: frame,
    reset,
    stamp, shock, pulse, setHeat, setPhase: (v) => setHeat(v > 1 ? 1 : 0, 0),
    heightAt, height: heightAt, depthAt,
    freshDepth: DEPTH, nameRows: NAME_ROWS,
  };
}
