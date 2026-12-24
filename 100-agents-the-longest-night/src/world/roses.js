// @module key=roses order=68
// What the night leaves behind. When the sun comes up over the end of the fight, Christmas roses push through the snow
// wherever blood fell: they come up red, drink the stain out of the snow and open white. One draw call, hidden until then.
import * as THREE from 'three';
import { groundHeight } from './terrain.js';

const MAX = 200, GROW = 3.4;
const SUN = { x: 0.93, z: -0.36 };                       // where the light comes from in the morning

/** One clump: three flowers, one bud, a few dark leaves. Every vertex knows where it is open and where it is still closed. */
export function clump() {
  const open = [], shut = [], col = [], info = [], index = [];
  const c = new THREE.Color();
  const PETAL = new THREE.Color(0xeeebe2), VEIN = new THREE.Color(0xc9cdb4), GOLD = new THREE.Color(0xe2a53a), STEM = new THREE.Color(0x4a5a3a), LEAF = new THREE.Color(0x1d3a2c), LEAF_TIP = new THREE.Color(0x365340);
  const vert = (o, s, color, part, phase) => { open.push(o.x, o.y, o.z); shut.push(s.x, s.y, s.z); col.push(color.r, color.g, color.b); info.push(part, phase); return open.length / 3 - 1; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  function flower(yaw, lean, height, size, phase, bud) {
    const dir = V(Math.sin(yaw), 0, Math.cos(yaw)), top = V(dir.x * lean, height, dir.z * lean);
    // stem: rises, then nods outwards
    const rings = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, p = V(dir.x * lean * t * t, height * Math.sin(t * 1.45) / Math.sin(1.45), dir.z * lean * t * t), r = 0.0075 * (1 - 0.35 * t) * size, ring = [];
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; const q = V(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r); ring.push(vert(q, q, STEM, 0, phase)); }
      rings.push(ring);
    }
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const a = rings[i][k], b = rings[i][(k + 1) % 4], d = rings[i + 1][k], e = rings[i + 1][(k + 1) % 4]; index.push(a, d, b, b, d, e); }
    // the face of the flower looks outwards and a little up
    const f = V(dir.x * 0.72, 0.69, dir.z * 0.72).normalize(), u = V(Math.cos(yaw), 0, -Math.sin(yaw)), w = new THREE.Vector3().crossVectors(f, u);
    const at = (r, a, h) => V().copy(top).addScaledVector(u, Math.cos(a) * r * size).addScaledVector(w, Math.sin(a) * r * size).addScaledVector(f, h * size);
    const N = 4, M = 1;                                   // along, across
    for (let p = 0; p < 5; p++) {
      const a0 = p / 5 * Math.PI * 2 + (p % 2) * 0.07, lift = (p % 2) * 0.004, ids = [];
      for (let i = 0; i <= N; i++) for (let j = -M; j <= M; j++) {
        const t = i / N, s = j / M, wide = 0.046 * Math.pow(Math.sin(Math.PI * (0.10 + t * 0.80)), 0.75) * (1 - 0.16 * t);
        const r = 0.010 + 0.082 * t - 0.010 * s * s * t, side = s * wide;
        const cup = 0.030 * t * t - 0.012 * Math.sin(t * Math.PI) + 0.014 * s * s * t + lift;
        const ao = a0 + Math.atan2(side, Math.max(r, 0.02)), ro = Math.hypot(r, side);
        const o = at(bud ? 0.010 + 0.020 * Math.sin(Math.PI * t) : ro, bud ? a0 + s * 0.62 : ao, bud ? 0.066 * t : cup);
        const q = at(0.009 + 0.017 * Math.sin(Math.PI * Math.min(1, t * 1.05)), a0 + s * 0.62, 0.064 * t);
        c.copy(PETAL).lerp(VEIN, (1 - t) * 0.55 + (j === 0 ? 0.12 : 0));
        ids.push(vert(o, q, c, 1, phase));
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < 2 * M; j++) { const a = ids[i * (2 * M + 1) + j], b = ids[i * (2 * M + 1) + j + 1], d = ids[(i + 1) * (2 * M + 1) + j], e = ids[(i + 1) * (2 * M + 1) + j + 1]; index.push(a, b, d, b, e, d); }
    }
    if (bud) return;
    // the gold heart: a ring of stamens round a small dome
    const tip = vert(at(0, 0, 0.026), at(0, 0, 0.02), c.copy(GOLD).lerp(VEIN, 0.5), 2, phase), ring = [], low = [];
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, r = k % 2 ? 0.026 : 0.017, h = k % 2 ? 0.026 : 0.012; ring.push(vert(at(r, a, h), at(0.006, a, 0.02), GOLD, 2, phase)); low.push(vert(at(0.008, a, 0.002), at(0.004, a, 0.002), STEM, 2, phase)); }
    for (let k = 0; k < 10; k++) { const n = (k + 1) % 10; index.push(tip, ring[k], ring[n], ring[k], low[k], ring[n], ring[n], low[k], low[n]); }
  }
  flower(0.3, 0.075, 0.250, 1.10, 0.00, false);
  flower(2.5, 0.090, 0.185, 1.00, 0.14, false);
  flower(4.4, 0.085, 0.215, 0.92, 0.26, false);
  flower(5.6, 0.050, 0.150, 0.80, 0.20, true);

  // leaves: hands with three fingers, flat on the snow
  for (let l = 0; l < 5; l++) for (let g = -1; g <= 1; g++) {
    const a = l / 5 * Math.PI * 2 + 0.5 + g * 0.42, len = (g ? 0.105 : 0.14) * (0.85 + 0.3 * ((l * 7 % 5) / 5)), ids = [];
    for (let i = 0; i <= 2; i++) for (let s = -1; s <= 1; s += 2) {
      const t = i / 2, r = 0.02 + len * t, wd = 0.021 * Math.sin(Math.PI * (0.12 + t * 0.83)), y = 0.035 + 0.05 * Math.sin(t * 2.2) - 0.02 * t;
      const p = V(Math.cos(a) * r - Math.sin(a) * wd * s, y, Math.sin(a) * r + Math.cos(a) * wd * s);
      ids.push(vert(p, V(p.x * 0.25, p.y * 0.6, p.z * 0.25), c.copy(LEAF).lerp(LEAF_TIP, t), 3, 0));
    }
    for (let i = 0; i < 2; i++) { const o = i * 2; index.push(ids[o], ids[o + 1], ids[o + 2], ids[o + 1], ids[o + 3], ids[o + 2]); }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(open, 3));
  g.setAttribute('aShut', new THREE.Float32BufferAttribute(shut, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export default function create(G) {
  const geo = clump();
  const spots = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), seeds = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  geo.setAttribute('iSpot', spots);                       // x y z yaw
  geo.setAttribute('iSeed', seeds);                       // when, size, tilt, random
  geo.instanceCount = 1;
  const U = { uT: { value: -1 }, uSunK: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'roses';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aShut, aCol; attribute vec2 aInfo; attribute vec4 iSpot, iSeed;
uniform float uT; varying vec3 vRose; varying float vPetal;
vec3 roseTurn(vec3 v) { float c = cos(iSpot.w), s = sin(iSpot.w); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = roseTurn(normal);')
      .replace('#include <begin_vertex>', `
float age = clamp((uT - iSeed.x) / ${GROW.toFixed(1)}, 0., 1.);
float rise = 1. - pow(1. - clamp(age * 1.9, 0., 1.), 3.);
float bloom = smoothstep(.34, .92, age - aInfo.y * .34);
vec3 rp = mix(aShut, position, bloom);
rp.xz *= mix(.22, 1., rise); rp.y = rp.y * rise - .05 * (1. - rise);
rp.xz += rp.y * rp.y * vec2(sin(uT * 1.3 + iSeed.w * 40.), cos(uT * 1.1 + iSeed.w * 23.)) * .28;       // the first wind of the morning
rp.x += rp.y * iSeed.z;
vec3 transformed = roseTurn(rp * iSeed.y) * step(.0001, age) + iSpot.xyz;
vPetal = step(.5, aInfo.x) * step(aInfo.x, 1.5);
float clean = smoothstep(.30, .95, age - aInfo.y * .25);
vRose = mix(aCol, mix(vec3(.30, .006, .010), aCol, clean), vPetal);
vRose *= mix(.55, 1., smoothstep(0., .12, rp.y));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSunK; varying vec3 vRose; varying float vPetal;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vRose;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vRose * vPetal * mix(vec3(.030,.038,.060), vec3(.42,.26,.15), uSunK);');   // light through the petals
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'roses'; mesh.frustumCulled = false; mesh.visible = false; mesh.receiveShadow = true; mesh.castShadow = false;
  mesh.userData.noCamFade = true;
  G.scene.add(mesh);

  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function plant(centre, skipped) {
    const P = G.player?.pos || centre, taken = [], l = Math.hypot(SUN.x, SUN.z), sx = SUN.x / l, sz = SUN.z / l;
    let n = 0;
    seed = 20241 + ((Math.abs(P.x * 131 + P.z * 77) | 0) % 9973);
    const put = (x, z, big) => {
      if (n >= MAX || Math.hypot(x, z) > 23.5) return false;
      if (Math.hypot(x - P.x, z - P.z) < 0.55 || Math.hypot(x - centre.x, z - centre.z) < 1.15) return false;
      // nothing between the eye and what he left behind
      const bx = x - centre.x, bz = z - centre.z, back = -(bx * sx + bz * sz), side = Math.abs(bx * sz - bz * sx);
      if (back > -0.2 && back < 9 && side < 1.2) return false;
      for (let i = 0; i < taken.length; i += 2) { const dx = taken[i] - x, dz = taken[i + 1] - z; if (dx * dx + dz * dz < 0.05) return false; }
      taken.push(x, z);
      const h = Math.max(0, Math.min(0.2, G.snow?.heightAt?.(x, z) ?? groundHeight(x, z))), d = Math.hypot(x - P.x, z - P.z), o = n * 4;
      spots.array[o] = x; spots.array[o + 1] = h - 0.03; spots.array[o + 2] = z; spots.array[o + 3] = rnd() * 6.283;
      seeds.array[o] = 1.1 + d * 0.30 + rnd() * 1.3; seeds.array[o + 1] = (0.95 + rnd() * 0.55) * big; seeds.array[o + 2] = (rnd() - 0.5) * 0.35; seeds.array[o + 3] = rnd();
      n++;
      return true;
    };
    // where it was spilled
    const red = [];
    for (let x = -23; x <= 23; x += 0.7) for (let z = -23; z <= 23; z += 0.7) { const b = G.decals?.bloodAt?.(x, z) || 0; if (b > 0.25) red.push([x, z, Math.hypot(x - P.x, z - P.z) * (0.6 + 0.8 * rnd())]); }
    red.sort((a, b) => a[2] - b[2]);
    for (const [x, z] of red) { if (n > MAX - 60) break; put(x + (rnd() - 0.5) * 0.6, z + (rnd() - 0.5) * 0.6, 1); if (rnd() < 0.45) put(x + (rnd() - 0.5) * 0.9, z + (rnd() - 0.5) * 0.9, 0.8); }
    // and round the two of them, towards the light: small families, not a lawn
    for (let k = 0; k < 60 && n < MAX; k++) {
      const f = -0.8 + 13 * Math.pow(rnd(), 1.5), r = (rnd() - 0.5) * (4 + f * 1.05), x = P.x + sx * f - sz * r, z = P.z + sz * f + sx * r, fam = 1 + (rnd() * 4 | 0);
      for (let i = 0; i < fam; i++) put(x + (rnd() - 0.5) * 0.9, z + (rnd() - 0.5) * 0.9, i ? 0.8 : 1.05);
    }
    geo.instanceCount = Math.max(1, n); spots.needsUpdate = seeds.needsUpdate = true;
    U.uT.value = skipped ? 2.2 : 0; U.uSunK.value = 0; mesh.visible = n > 0;
    G.decals?.drain?.(skipped ? 1 : 1.6, 11);
  }

  G.bus?.on('kill:dawn', (e) => plant(e?.pos || G.boss?.pos || { x: 0, z: 0 }, !!e?.skipped));
  G.bus?.on('dawn', (e) => { U.uSunK.value = Math.max(0, Math.min(1, e?.k || 0)); });

  return {
    mesh, plant,
    get age() { return U.uT.value; },
    update() { if (mesh.visible && !G.paused) U.uT.value += G.rdt || 0; },
    reset() { mesh.visible = false; U.uT.value = -1; },
  };
}
