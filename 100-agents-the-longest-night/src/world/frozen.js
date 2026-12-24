// @module key=frozen order=65
// Your past selves. The instant a blow kills you, the pose is kept: every bone, every fold of the cape. In the next
// attempts you stand there as ice under snow, mid-swing, mid-roll or with the flask at your lips, whatever you were doing.
// He walks and swings through you and you break into your limbs; so does a sword, a roll or a careless step.
// One mesh for all of them (MAX slots), one draw call. Owner: the sculpt pipeline (src/sculpt.js).
import * as THREE from 'three';
import { loadSculpt } from '../sculpt.js';
import { RIGS } from '../anim/rig.js';
import { groundHeight } from './terrain.js';
import { line } from '../text.js';

const MAX = 6, STORE = 'longest-night.frozen.1', SINK = 3.2, GONE = 4.4;
const START = [[0, 16, 2.6], [0, -8, 2.4]];         // the two spots where a fight begins stay free, and so does the way in from the gate
const SCENE = { transition: 4.5, won: 99 };         // in his two big scenes nobody stands this close to him: the camera and the knight need the room, and the morning lets all of them go
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const L = (a, b, t) => a + (b - a) * t, h = hash;
  return L(L(L(h(i, j, k), h(i + 1, j, k), u), L(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), L(L(h(i, j, k + 1), h(i + 1, j, k + 1), u), L(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w);
}
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// which piece of him a bone belongs to when he breaks
const PIECE = (n) => (/^(head|neck|jaw)/.test(n) ? 0 : /^(chest|clav)/.test(n) ? 1 : /^(spine|hips|root)/.test(n) ? 2
  : 3 + ['upperArm', 'foreArm', 'thigh', 'shin'].indexOf(/^(foreArm|hand|fingers)/.test(n) ? 'foreArm' : /^(shin|foot|toe)/.test(n) ? 'shin' : n.replace(/[LR]$/, '')) * 2 + (/R$/.test(n) ? 1 : 0));
const BODY_PIECES = 11, CAPE_PIECES = 6, PIECES = BODY_PIECES + CAPE_PIECES;

export default function create(G) {
  const names = RIGS.player.bones.map((b) => b.name), rest = RIGS.player.bones.map((b) => b.rest);
  let body = null, cape = null, nv = 0, ni = 0, geo = null, mesh = null, P, N, S, pending = null, swingT = 0, breaks = 0, fresh = null, told = 0;
  const ice = new WeakMap();                        // pose -> its finished ice
  const slots = [];                                 // { snap, x, z, h, dead:0|1, t, chunks, p0, n0 }

  // ---------- the knight's coarse mesh, cut along the seams between his limbs so that he can fall apart ----------
  function compact(index, count, pieceOfTriangle) {
    const map = new Map(), src = [], piece = [], idx = new Uint32Array(count);
    for (let t = 0; t < count; t += 3) { const c = pieceOfTriangle(index[t], index[t + 1], index[t + 2]); for (let e = 0; e < 3; e++) { const k = index[t + e] * 32 + c; let v = map.get(k); if (v === undefined) { map.set(k, v = src.length); src.push(index[t + e]); piece.push(c); } idx[t + e] = v; } }
    return { src: Uint32Array.from(src), piece: Uint8Array.from(piece), idx };
  }
  function prepare(s) {
    const g = s.geometry, index = (g.userData.shadowIndex || g.index).array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, pieces = s.header.bones.map(PIECE);
    const main = (v) => { let b = 0; for (let k = 1; k < 4; k++) if (sw[v * 4 + k] > sw[v * 4 + b]) b = k; return pieces[si[v * 4 + b]] || 0; };
    body = compact(index, index.length, (a) => main(a)); Object.assign(body, { pos: g.attributes.position.array, nor: g.attributes.normal.array, col: g.attributes.color.array, si, sw, bones: s.header.bones.map((b) => names.indexOf(b)) });
    const cm = G.scene.getObjectByName('knight cape');
    if (cm?.geometry?.index) { const pa = cm.geometry.attributes.uv, uv = pa?.array; // whole squares of the cloth stay together, or the pieces get saw-toothed edges
      const crack = (a, b, c) => Math.min(2, Math.floor(Math.max(0, Math.min(uv[a * 2], uv[b * 2], uv[c * 2])) * 3 + 0.02)) + (Math.min(uv[a * 2 + 1], uv[b * 2 + 1], uv[c * 2 + 1]) > 0.49 ? 3 : 0);
      cape = compact(cm.geometry.index.array, cm.geometry.index.count, (a, b, c) => BODY_PIECES + (uv ? crack(a, b, c) : 0)); cape.mesh = cm; }
    nv = body.src.length + (cape ? cape.src.length : 0); ni = body.idx.length + (cape ? cape.idx.length : 0);
    P = new Float32Array(MAX * nv * 3); N = new Int8Array(MAX * nv * 4); S = new Uint8Array(MAX * nv * 4); const I = new Uint32Array(MAX * ni);
    for (let m = 0; m < MAX; m++) { const o = m * ni, b = m * nv; for (let i = 0; i < body.idx.length; i++) I[o + i] = body.idx[i] + b; if (cape) for (let i = 0; i < cape.idx.length; i++) I[o + body.idx.length + i] = cape.idx[i] + b + body.src.length; }
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 4, true).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aIce', new THREE.BufferAttribute(S, 4, true));
    geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 40); geo.setDrawRange(0, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, side: THREE.DoubleSide });
    // aIce: x = snow on it, y = how much of the knight shows through the ice, z = random, w = cavity
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aIce; varying vec4 vIce; varying vec3 vIceP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIce = aIce; vIceP = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vIce; varying vec3 vIceP; float iceF = 0.0;
        float iceN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 a = vec4(0.0, 1.0, 57.0, 113.0); float n = dot(i, vec3(1.0, 57.0, 113.0));
          #define IH(x) fract(sin(n + x) * 43758.5453)
          return mix(mix(mix(IH(0.0), IH(1.0), f.x), mix(IH(57.0), IH(58.0), f.x), f.y), mix(mix(IH(113.0), IH(114.0), f.x), mix(IH(170.0), IH(171.0), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float iceV = iceN(vIceP * 9.0) * .6 + iceN(vIceP * 31.0) * .4, iceCr = 1.0 - smoothstep(.0, .06, abs(iceN(vIceP * 5.0 + 7.0) - .5));
          float iceSnow = smoothstep(.27, .55, vIce.x + (iceV - .5) * .55);
          vec3 iceC = mix(vec3(.12, .22, .36), vec3(.27, .43, .59), iceV) * mix(.5, 1.05, vIce.y) + iceCr * vec3(.20, .28, .36);
          diffuseColor.rgb = mix(iceC, vec3(.50, .58, .70), iceSnow) * mix(.55, 1.0, vIce.w);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.16 + .3 * iceV, .92, iceSnow);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float f = pow(max(0.0, 1.0 - abs(dot(normalize(vNormal + vec3(0.0, 1e-5, 0.0)), normalize(vViewPosition)))), 2.6); totalEmissiveRadiance += (1.0 - iceSnow) * (vec3(.075, .17, .31) * f + vec3(.012, .026, .048)); }`);
    };
    mesh = new THREE.Mesh(geo, mat); mesh.name = 'frozen selves'; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; G.scene.add(mesh);
  }

  // ---------- the pose of the last instant ----------
  const M = new THREE.Matrix4();
  const fit = (v) => Math.max(-32767, Math.min(32767, v * 8000));
  function snapshot() {
    const bones = G.playerBody?.list || G.player?.bones; if (!body || !bones) return null; const by = {}; for (const b of Array.isArray(bones) ? bones : Object.values(bones)) if (b?.name) by[b.name] = b;
    const m = []; for (let i = 0; i < names.length; i++) { const b = by[names[i]]; if (!b) return null; M.copy(b.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(-rest[i][0], -rest[i][1], -rest[i][2])); const e = M.elements; for (const k of [0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14]) m.push(Math.round(e[k] * 1e4) / 1e4); }
    if (m.some((v) => !Number.isFinite(v))) return null; const hip = by.hips?.matrixWorld.elements, x = hip ? hip[12] : G.player.pos.x, z = hip ? hip[14] : G.player.pos.z; let c = null; // where the body really is, not where it is about to be
    if (cape) { const a = cape.mesh.geometry.attributes.position.array, q = new Int16Array(cape.src.length * 3); for (let i = 0; i < cape.src.length; i++) { const v = cape.src[i] * 3; q[i * 3] = fit(a[v] - x); q[i * 3 + 1] = fit(a[v + 1]); q[i * 3 + 2] = fit(a[v + 2] - z); } c = q; }
    return { x, z, m, c: sane(c), state: G.player.state };
  }

  // moved and killed in the same instant, the cape is still hanging where you were: then the statue goes without it
  function sane(c) { if (c) for (let i = 0; i < c.length; i += 3) if (Math.hypot(c[i], c[i + 2]) > 2.2 * 8000 || c[i + 1] > 3.2 * 8000 || c[i + 1] < -0.6 * 8000) return null; return c; }

  function pour(slot, k) {                          // the pose becomes ice: skin once, then grow snow on top and icicles below
    const kept = ice.get(slot.snap); if (kept) { slot.p0 = kept.p0; slot.n0 = kept.n0; slot.h = kept.h; S.set(kept.s, k * nv * 4); write(slot, k); flag('aIce', k, 4); return; }
    const { snap } = slot, o = k * nv, nb = body.src.length, m = snap.m, h = groundHeight(slot.x, slot.z); let low = 1e9;
    const p = slot.p0 = new Float32Array(nv * 3), n = slot.n0 = new Float32Array(nv * 3);
    for (let i = 0; i < nb; i++) {
      const v = body.src[i], X = body.pos[v * 3], Y = body.pos[v * 3 + 1], Z = body.pos[v * 3 + 2], a = body.nor[v * 4], b = body.nor[v * 4 + 1], c = body.nor[v * 4 + 2]; let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
      for (let e = 0; e < 4; e++) { const w = body.sw[v * 4 + e] / 255; if (!w) continue; const q = Math.max(0, body.bones[body.si[v * 4 + e]]) * 12; px += w * (m[q] * X + m[q + 1] * Y + m[q + 2] * Z + m[q + 3]); py += w * (m[q + 4] * X + m[q + 5] * Y + m[q + 6] * Z + m[q + 7]); pz += w * (m[q + 8] * X + m[q + 9] * Y + m[q + 10] * Z + m[q + 11]); nx += w * (m[q] * a + m[q + 1] * b + m[q + 2] * c); ny += w * (m[q + 4] * a + m[q + 5] * b + m[q + 6] * c); nz += w * (m[q + 8] * a + m[q + 9] * b + m[q + 10] * c); }
      const l = Math.hypot(nx, ny, nz) || 1; p[i * 3] = px; p[i * 3 + 1] = py; p[i * 3 + 2] = pz; n[i * 3] = nx / l; n[i * 3 + 1] = ny / l; n[i * 3 + 2] = nz / l; if (py < low) low = py;
    }
    if (cape) {
      const c = snap.c, t = cape.idx, at = nb * 3; for (let i = 0; i < cape.src.length; i++) { const q = at + i * 3; if (c) { p[q] = c[i * 3] / 8000 + snap.x; p[q + 1] = c[i * 3 + 1] / 8000; p[q + 2] = c[i * 3 + 2] / 8000 + snap.z; } else { p[q] = snap.x; p[q + 1] = -3; p[q + 2] = snap.z; } }
      for (let i = 0; i < t.length; i += 3) { const a = at + t[i] * 3, b = at + t[i + 1] * 3, d = at + t[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, d]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; } }
      for (let q = at; q < nv * 3; q += 3) { const l = Math.hypot(n[q], n[q + 1], n[q + 2]) || 1; n[q] /= l; n[q + 1] /= l; n[q + 2] /= l; }
    }
    for (let q = 0; q < nv * 3; q += 3) if (!(n[q] * n[q] + n[q + 1] * n[q + 1] + n[q + 2] * n[q + 2] > 0.1)) { n[q] = n[q + 2] = 0; n[q + 1] = 1; } // a normal of no length would be a black pixel
    const drop = low < h - 1 ? low - h + 1 : Math.max(0, low - 0.02); // thrown into the air when it happened? he froze where he came down. Under water? up to the chest in the ice
    for (let i = 0; i < nv; i++) {
      const q = i * 3, nx = n[q], ny = n[q + 1], nz = n[q + 2]; let x = p[q], y = p[q + 1] - drop, z = p[q + 2]; const isCape = i >= nb, up = isCape ? Math.abs(ny) : ny;
      const a = noise(x * 7, y * 7, z * 7), b = noise(x * 23 + 5, y * 9, z * 23), thick = 0.010 + 0.022 * a; x += nx * thick; y += ny * thick; z += nz * thick;
      const snow = step(0.25, 0.8, up + (a - 0.5) * 0.5) * 0.9 + step(h + 0.42, h + 0.04, y) * 0.8; if (up > 0.4) y += 0.035 * (up - 0.4) * (0.6 + a);
      const hang = step(-0.2, -0.75, ny) + (isCape ? 0.35 : 0); if (hang > 0 && y > h + 0.35) y -= 0.26 * hang * Math.pow(b, 5) * Math.min(1, (y - h) / 0.6);
      p[q] = x; p[q + 1] = y; p[q + 2] = z;
      const s = (o + i) * 4; S[s] = Math.min(255, snow * 255); S[s + 2] = hash(i, k, 3) * 255; if (isCape) { S[s + 1] = 150; S[s + 3] = 235; } else { const v = body.src[i] * 4, e = (body.col[v] + body.col[v + 1] + body.col[v + 2]) / 3 / 65535; S[s + 1] = Math.min(255, 60 + 330 * Math.sqrt(e)); S[s + 3] = 255; }
    }
    slot.h = h; ice.set(snap, { p0: p, n0: n, h, s: S.slice(o * 4, (o + nv) * 4) }); write(slot, k); flag('aIce', k, 4);
  }
  const dirty = { position: [], normal: [], aIce: [] };
  function flag(name, k, size) { dirty[name].push([k * nv * size, nv * size]); }
  function flush() { for (const name in dirty) { const L = dirty[name]; if (!L.length) continue; const a = geo.attributes[name]; a.clearUpdateRanges(); for (const [s, c] of L) a.addUpdateRange(s, c); a.needsUpdate = true; L.length = 0; } }
  function write(slot, k) {
    P.set(slot.p0, k * nv * 3); const n = slot.n0, o = k * nv * 4; for (let i = 0; i < nv; i++) { N[o + i * 4] = n[i * 3] * 127; N[o + i * 4 + 1] = n[i * 3 + 1] * 127; N[o + i * 4 + 2] = n[i * 3 + 2] * 127; }
    flag('position', k, 3); flag('normal', k, 4);
  }

  // ---------- breaking ----------
  function shatter(slot, k, by, dx, dz, force) {
    if (slot.dead) return; slot.dead = 1; slot.t = 0; breaks++; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const C = slot.chunks = []; for (let c = 0; c < PIECES; c++) C.push({ x: 0, y: 0, z: 0, n: 0 });
    const piece = (i) => (i < body.src.length ? body.piece[i] : cape.piece[i - body.src.length]);
    for (let i = 0; i < nv; i++) { const c = C[piece(i)]; c.x += slot.p0[i * 3]; c.y += slot.p0[i * 3 + 1]; c.z += slot.p0[i * 3 + 2]; c.n++; }
    for (const c of C) { if (!c.n) continue; c.x /= c.n; c.y /= c.n; c.z /= c.n; const ox = c.x - slot.x, oz = c.z - slot.z, r = Math.random; c.cx = c.x; c.cy = c.y; c.cz = c.z;
      const f = force * (0.55 + 0.75 * r()) * (0.45 + 0.4 * Math.min(2, c.y)); c.vx = dx * f + ox * 2.6 + (r() - 0.5) * 1.6; c.vz = dz * f + oz * 2.6 + (r() - 0.5) * 1.6; c.vy = (0.25 + r() * 0.5) * force + 0.6;
      c.ax = r() - 0.5 + dz; c.ay = (r() - 0.5) * 0.7; c.az = r() - 0.5 - dx; const l = Math.hypot(c.ax, c.ay, c.az) || 1; c.ax /= l; c.ay /= l; c.az /= l; c.w = (2 + r() * 6) * (0.4 + force * 0.12); c.a = 0; }
    const pos = new THREE.Vector3(slot.x, 1, slot.z); G.bus.emit('frozen:break', { by, pos, n: breaks, state: slot.snap.state }); G.bus.emit('break', { pos, kind: 'ice' });
    G.fx?.burst?.('snow', pos, { n: 26, speed: 3.2 }); G.cam?.shakeAt?.(pos, by === 'boss' ? 0.22 : 0.1, 14);
    if (Math.random() < 0.9) G.audio?.play?.('iceCrack', { pos, gain: 0.9 });
    save();
  }
  function tumble(slot, k, dt) {
    slot.t += dt; if (slot.t > GONE) return false; const C = slot.chunks, sink = Math.max(0, slot.t - SINK) * 0.35;
    for (const c of C) { if (!c.n) continue; const floor = groundHeight(c.x, c.z) + 0.06; c.vy -= 15 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < floor) { c.y = floor; if (c.vy < -1.2) { c.vy *= -0.28; c.w *= 0.6; } else { c.vy = 0; c.w *= Math.exp(-9 * dt); } c.vx *= 0.72; c.vz *= 0.72; } c.a += c.w * dt; const s = Math.sin(c.a), q = Math.cos(c.a), t = 1 - q, x = c.ax, y = c.ay, z = c.az; c.R = [t * x * x + q, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + q, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + q]; }
    const p = slot.p0, n = slot.n0, o3 = k * nv * 3, o4 = k * nv * 4, nb = body.src.length;
    for (let i = 0; i < nv; i++) { const c = C[i < nb ? body.piece[i] : cape.piece[i - nb]], R = c.R, q = i * 3, x = p[q] - c.cx, y = p[q + 1] - c.cy, z = p[q + 2] - c.cz, a = n[q], b = n[q + 1], d = n[q + 2]; P[o3 + q] = c.x + R[0] * x + R[1] * y + R[2] * z; P[o3 + q + 1] = c.y + R[3] * x + R[4] * y + R[5] * z - sink; P[o3 + q + 2] = c.z + R[6] * x + R[7] * y + R[8] * z; const w = o4 + i * 4; N[w] = (R[0] * a + R[1] * b + R[2] * d) * 127; N[w + 1] = (R[3] * a + R[4] * b + R[5] * d) * 127; N[w + 2] = (R[6] * a + R[7] * b + R[8] * d) * 127; }
    flag('position', k, 3); flag('normal', k, 4); return true;
  }

  // ---------- keeping them ----------
  const b64 = (q) => { const u = new Uint8Array(q.buffer); let s = ''; for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096)); return btoa(s); };
  function save() { try { localStorage.setItem(STORE, JSON.stringify(slots.filter((s) => !s.dead).map((s) => ({ x: s.snap.x, z: s.snap.z, m: s.snap.m, state: s.snap.state, c: s.snap.c ? b64(s.snap.c) : null })))); } catch { /* private mode: they last as long as the page */ } }
  function load() { try { return JSON.parse(localStorage.getItem(STORE) || '[]').filter((s) => s.m?.length === names.length * 12).slice(-MAX).map((s) => { let c = null; if (s.c && cape) { const t = atob(s.c), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); if (u.length === cape.src.length * 6) c = sane(new Int16Array(u.buffer)); } return { ...s, c }; }); } catch { return []; } }
  function rebuild(list) { slots.length = 0; for (const snap of list.slice(-MAX)) slots.push({ snap, x: snap.x, z: snap.z, dead: 0, t: 0 }); slots.forEach((s, k) => pour(s, k)); if (geo) { geo.setDrawRange(0, slots.length * ni); mesh.visible = slots.length > 0; flush(); } }

  G.bus.on('player:death', () => { if (!G.practice) pending = snapshot(); });
  G.bus.on('player:swing', () => { swingT = 0.24; });
  G.bus.on('impact', (e) => { if (!e?.pos) return; const r = (e.r || 1.5) * 0.85 + 0.35; slots.forEach((s, k) => { if (!s.dead && Math.hypot(s.x - e.pos.x, s.z - e.pos.z) < r) shatter(s, k, 'boss', s.x - e.pos.x, s.z - e.pos.z, 4 + 4 * Math.min(1, e.power || 0.6)); }); });

  const near = (a, b, s, r) => { for (let i = 0; i <= 6; i++) { const t = i / 6, y = a.y + (b.y - a.y) * t; if (y < 2.1 && y > -0.3 && Math.hypot(a.x + (b.x - a.x) * t - s.x, a.z + (b.z - a.z) * t - s.z) < r) return true; } return false; };
  function gone(s, k) { s.dead = 2; P.fill(0, k * nv * 3, (k + 1) * nv * 3); flag('position', k, 3); }
  let turn = 0;
  const api = {
    get count() { return slots.filter((s) => !s.dead).length; }, slots, shatterAll() { slots.forEach((s, k) => shatter(s, k, 'boss', s.x, s.z, 5)); },
    async init() { const s = await loadSculpt('player').catch(() => null); if (!s || !s.geometry.attributes.skinIndex) return; prepare(s); rebuild(load()); if (!slots.length) mesh.visible = false; },
    reset() {
      if (!geo) return; const keep = slots.filter((s) => !s.dead).map((s) => s.snap);
      if (pending) { const p = pending; pending = null; if (!START.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r) && !(p.z > 13 && Math.abs(p.x) < 1.7) && Math.hypot(p.x, p.z) < 26) { for (let i = keep.length - 1; i >= 0; i--) if (Math.hypot(keep[i].x - p.x, keep[i].z - p.z) < 1.1) keep.splice(i, 1); keep.push(p); fresh = p; } }
      rebuild(keep); save();
    },
    fixed(dt) {
      if (!geo || !slots.length) return; swingT -= dt; const b = G.boss, p = G.player, act = b?.move?.stage === 'active';
      const room = SCENE[G.state];
      for (let k = 0; k < slots.length; k++) { const s = slots[k]; if (s.dead) continue;
        if (room) { if ((b?.pos && Math.hypot(b.pos.x - s.x, b.pos.z - s.z) < room) || (p?.pos && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 1.2)) { gone(s, k); flush(); } continue; }
        if (b?.pos && !b.hidden) { const d = Math.hypot(b.pos.x - s.x, b.pos.z - s.z); if (d < 1.45) { shatter(s, k, 'boss', s.x - b.pos.x, s.z - b.pos.z, 4); continue; } if (act && d < 7 && (near(b.crozier.base, b.crozier.tip, s, 0.7) || (b.sack?.pos && Math.hypot(b.sack.pos.x - s.x, b.sack.pos.z - s.z) < (b.sack.r || 0.7) + 0.45 && b.sack.pos.y < 2.6))) { shatter(s, k, 'boss', s.x - b.pos.x, s.z - b.pos.z, 7); continue; } }
        if (s.snap === fresh && p?.pos && b && !b.move && told < 3 && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 4) { fresh = null; told++; const l = line('frozenSelf', { n: told, phase: b.phase }); if (l?.text) G.bus.emit('boss:say', l); }
        if (p?.pos && G.state === 'fight') { const d = Math.hypot(p.pos.x - s.x, p.pos.z - s.z); if (d < 0.62) shatter(s, k, 'player', s.x - p.pos.x, s.z - p.pos.z, p.state === 'roll' ? 4.5 : 2); else if (swingT > 0 && d < 2.6 && p.sword && near(p.sword.base, p.sword.tip, s, 0.45)) shatter(s, k, 'player', s.x - p.pos.x, s.z - p.pos.z, 4); } }
    },
    update(dt) { // more than two falling at once (his roar breaks them all): they take turns, every second picture
      if (!geo || !(dt > 0)) return; let n = 0; for (const s of slots) if (s.dead === 1) n++; if (!n) return; turn++;
      for (let k = 0; k < slots.length; k++) { const s = slots[k]; if (s.dead !== 1) continue; s.wait = (s.wait || 0) + dt; if (n > 2 && (turn + k) & 1) continue; if (!tumble(s, k, Math.min(s.wait, 0.05))) gone(s, k); s.wait = 0; } flush(); },
  };
  return api;
}
