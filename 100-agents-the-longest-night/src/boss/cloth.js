// @module key=cloth order=62
// The skirts of the great red coat: simulated wool that swings with his stride, billows in the wind, drapes over his knees,
// gives way when you stand in it, and tears where your blade goes through. In phase 2 it burns from the hem up.
// Also swings the tail of his hat.
import * as THREE from 'three';
import { Capsules, ClothSheet, ClothSurface, BoneChain } from '../sim/softbody.js';
import { wind } from '../world/wind.js';
import { quality } from '../quality.js';
import { skirtMaterials, clothUniforms as U } from './cloth-materials.js';

const COLS = 56, ROWS = 13, FINE = 3;
const HIPS_Y = 2.05, TOP = 2.16, HEM = 0.56;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// Resting shape in hip space: a bell with deep organ-pipe folds, open at the front.
// Columns run from the left front edge round the back to the right one.
// open 0..1: how far the front panels have fallen apart (the burnt coat no longer closes).
function bell(open = 0) {
  const rest = new Float32Array(COLS * ROWS * 3);
  for (let r = 0; r < ROWS; r++) {
    const t = r / (ROWS - 1);
    const y = TOP + (HEM - TOP) * t;
    // closed to about the knees, then it opens
    const edge = 0.02 + 0.33 * Math.pow(t, 2.1) + 0.26 * open * smooth(0.06, 0.55, t);
    const rx = 0.6 + 0.56 * Math.pow(t, 0.82), rz = 0.545 + 0.52 * Math.pow(t, 0.82);
    const fold = 0.135 * smooth(0.03, 0.8, t);
    for (let c = 0; c < COLS; c++) {
      const u = c / (COLS - 1);
      const a = edge + (TAU - 2 * edge) * u;
      const wob = a * 10 + 0.8 * Math.sin(a * 2 + 0.7) + 0.5 * Math.sin(a * 5 + 2.1);
      const k = fold * (0.75 + 0.25 * Math.sin(a * 3 + 1)) * (Math.cos(wob) + 0.22 * Math.cos(2 * wob));
      const i = (r * COLS + c) * 3;
      rest[i] = Math.sin(a) * (rx + k);
      rest[i + 1] = y - HIPS_Y + 0.025 * t * Math.sin(a * 3 + 0.4);
      rest[i + 2] = Math.cos(a) * (rz + k) + 0.05 * (1 - t);
    }
  }
  return rest;
}

// White fur along both front edges and the hem: one long tube that follows the border of the cloth.
class Trim {
  constructor(surface, restFine) {
    const { cols, rows } = surface, path = [];
    for (let r = 0; r < rows - 1; r += 2) path.push([0, r]);
    for (let c = 0; c < cols; c += 1) if (c % 3 !== 2 || c === cols - 1) path.push([c, rows - 1]);
    for (let r = rows - 2; r >= 0; r -= 2) path.push([cols - 1, r]);
    this.path = path.map(([c, r]) => r * cols + c);
    this.sides = 9;
    this.rings = path.length;
    const n = this.rings * (this.sides + 1);
    this.position = new Float32Array(n * 3);
    this.normal = new Float32Array(n * 3);
    this.radius = new Float32Array(this.rings);
    this.base = new Float32Array(this.rings);
    const rest = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let run = 0;
    for (let k = 0; k < this.rings; k++) {
      const p = this.path[k] * 3, q = this.path[Math.max(0, k - 1)] * 3;
      run += Math.hypot(restFine[p] - restFine[q], restFine[p + 1] - restFine[q + 1], restFine[p + 2] - restFine[q + 2]);
      const [c, r] = path[k];
      const hem = r === rows - 1;
      this.base[k] = (hem ? 0.082 : 0.05 + 0.03 * (r / rows)) * (1 + 0.16 * Math.sin(run * 9) + 0.1 * Math.sin(run * 23 + 1)) * smooth(-1, 5, r);
      for (let s = 0; s <= this.sides; s++) {
        const i = k * (this.sides + 1) + s;
        uv[i * 2] = run; uv[i * 2 + 1] = s / this.sides;
      }
    }
    this.radius.set(this.base);
    this.length = run;
    this.update(restFine, null);
    rest.set(this.position);
    this.rest = rest; this.uv = uv;
  }
  index() {
    const s = this.sides + 1, a = [];
    for (let k = 0; k < this.rings - 1; k++) for (let j = 0; j < this.sides; j++) {
      const p = k * s + j, q = p + s;
      a.push(p, p + 1, q, p + 1, q + 1, q);
    }
    return a;
  }
  update(P, N) {
    const { path, rings, sides, position: o, normal: m, radius } = this;
    let nx = 0, ny = 0, nz = 1;
    for (let k = 0; k < rings; k++) {
      const p = path[k] * 3, a = path[Math.max(0, k - 1)] * 3, b = path[Math.min(rings - 1, k + 1)] * 3;
      let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2];
      let l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
      if (N) { nx = N[p]; ny = N[p + 1]; nz = N[p + 2]; } else { l = Math.hypot(P[p], P[p + 2]) || 1; nx = P[p] / l; ny = 0; nz = P[p + 2] / l; }
      const d = nx * tx + ny * ty + nz * tz; nx -= d * tx; ny -= d * ty; nz -= d * tz;
      l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const R = radius[k], cx = P[p] + nx * R * 0.25, cy = P[p + 1] + ny * R * 0.25, cz = P[p + 2] + nz * R * 0.25;
      for (let s = 0; s <= sides; s++) {
        const an = (s / sides) * TAU, c = Math.cos(an), sn = Math.sin(an), i = (k * (sides + 1) + s) * 3;
        const x = nx * c + bx * sn, y = ny * c + by * sn, z = nz * c + bz * sn;
        m[i] = x; m[i + 1] = y; m[i + 2] = z;
        o[i] = cx + x * R; o[i + 1] = cy + y * R; o[i + 2] = cz + z * R;
      }
    }
  }
}

function findBones(G) {
  const b = G.boss;
  if (!b) return null;
  for (const m of [b.bones, b.rig?.bones, b.rig?.nodes, b.rig]) {
    if (!m) continue;
    if (m instanceof Map && m.get('hips')?.isObject3D) return Object.fromEntries(m);
    if (m.hips?.isObject3D) return m;
    if (Array.isArray(m) && m[0]?.isObject3D) return Object.fromEntries(m.map((o) => [o.name, o]));
  }
  const out = {};
  (b.group || b.root)?.traverse?.((o) => { if (o.name && !out[o.name]) out[o.name] = o; });
  return out.hips ? out : null;
}

export default function create(G) {
  const sheet = new ClothSheet({
    cols: COLS, rows: ROWS, rest: bell(),
    // stiff at the belt, free at the hem, but always drawn back into its folds
    follow: [1, 0.55, 0.28, 0.15, 0.095, 0.07, 0.058, 0.05, 0.045, 0.042, 0.04, 0.038, 0.036],
    gravity: 12, damping: 1.7, windPush: 0.34, inertia: 0.5, iterations: 1, bend: 0.2, shear: 0.36, margin: 0.045, ground: 0.21,
  });
  const surface = new ClothSurface(sheet, { fu: FINE, fv: FINE, soft: 0.45 });
  const fine = surface.count;
  const closed = Float32Array.from(sheet.rest), opened = bell(1);
  const spread = (k) => { for (let i = 0; i < closed.length; i++) sheet.rest[i] = closed[i] + (opened[i] - closed[i]) * k; };

  // ---- geometry -------------------------------------------------------------------------------
  const restFine = surface.sample(sheet.rest, new Float32Array(fine * 3));
  for (let i = 1; i < restFine.length; i += 3) restFine[i] += HIPS_Y; // bind-pose metres, like the sculpted parts
  const coat = new Float32Array(fine * 3); // metres along the hem, above the hem, from the nearest front edge
  for (let r = 0; r < surface.rows; r++) {
    let run = 0;
    const base = (surface.rows - 1) * surface.cols;
    const total = (() => { let t = 0; for (let c = 1; c < surface.cols; c++) t += seg(restFine, r * surface.cols + c, r * surface.cols + c - 1); return t; })();
    let hemRun = 0;
    for (let c = 0; c < surface.cols; c++) {
      const i = r * surface.cols + c;
      if (c) { run += seg(restFine, i, i - 1); hemRun += seg(restFine, base + c, base + c - 1); }
      coat[i * 3] = hemRun;
      coat[i * 3 + 1] = (1 - r / (surface.rows - 1)) * (TOP - HEM) * 1.05;
      coat[i * 3 + 2] = Math.min(run, total - run);
    }
  }
  U.uHem.value = coat[(fine - 1) * 3];
  const wear = new Float32Array(fine), shade = new Uint8Array(fine * 4).fill(255);
  const dyn = (a, n) => { const b = new THREE.BufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b; };
  const geo = new THREE.BufferGeometry();
  const aPos = dyn(surface.position, 3), aNor = dyn(surface.normal, 3), aWear = new THREE.BufferAttribute(wear, 1);
  const aShade = new THREE.BufferAttribute(shade, 4, true); aShade.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('normal', aNor);
  const aRest = new THREE.BufferAttribute(restFine, 3);
  geo.setAttribute('restPosition', aRest); geo.setAttribute('aRest', aRest);   // one buffer, two readers: base look and wounds
  geo.setAttribute('restNormal', new THREE.BufferAttribute(surface.normals(restFine, new Float32Array(fine * 3)), 3));
  geo.setAttribute('aCoat', new THREE.BufferAttribute(coat, 3));
  geo.setAttribute('aWear', aWear); geo.setAttribute('color', aShade);
  geo.setIndex(new THREE.BufferAttribute(surface.index(), 1));

  const trim = new Trim(surface, restFine);
  const furGeo = new THREE.InstancedBufferGeometry();
  const fPos = dyn(trim.position, 3), fNor = dyn(trim.normal, 3);
  furGeo.setAttribute('position', fPos); furGeo.setAttribute('normal', fNor);
  furGeo.setAttribute('aRest', new THREE.BufferAttribute(trim.rest, 3));
  furGeo.setAttribute('uv', new THREE.BufferAttribute(trim.uv, 2));
  const edge = new Float32Array(trim.rings * (trim.sides + 1) * 2); // where on the cloth each bit of fur is sewn
  for (let k = 0, i = 0; k < trim.rings; k++) for (let q = 0; q <= trim.sides; q++) { edge[i++] = coat[trim.path[k] * 3]; edge[i++] = coat[trim.path[k] * 3 + 1]; }
  furGeo.setAttribute('aEdge', new THREE.BufferAttribute(edge, 2));
  furGeo.setIndex(trim.index());

  const mats = skirtMaterials(G);
  const layers = (q) => { furGeo.instanceCount = U.uLayers.value = Math.max(6, Math.round(15 * (q?.fur ?? 1))); };
  layers(quality?.q); quality?.on?.(layers);
  const group = new THREE.Group(); group.name = 'coat_skirt';
  const outer = new THREE.Mesh(geo, mats.outer); outer.name = 'coat_skirt_cloth';
  const fur = new THREE.Mesh(furGeo, mats.fur); fur.name = 'coat_skirt_fur_trim';
  outer.castShadow = true; outer.receiveShadow = fur.receiveShadow = true;
  for (const m of [outer, fur]) {
    m.frustumCulled = false;
    m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; // the vertices already are world positions
    group.add(m);
  }
  group.matrixAutoUpdate = false; group.matrixWorldAutoUpdate = false;

  // ---- skeleton -------------------------------------------------------------------------------
  const caps = new Capsules(12);
  let bones = null, root = null, chains = [], ready = false;
  const v = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
  const near = {};

  function attach() {
    bones = findBones(G);
    if (!bones) return false;
    root = G.boss.group || G.boss.root || bones.root || bones.hips.parent;
    root.add(group);
    root.updateMatrixWorld(true);
    chains = [];
    const chain = (names, opt) => { const b = names.map((k) => bones[k]).filter(Boolean); if (b.length) chains.push(new BoneChain(b, opt)); };
    const skull = [];
    if (bones.head && bones.hat4) { // the bobble stays off his ear
      const center = new THREE.Vector3(0, 0.2, 0.02);
      skull.push({ bone: bones.head, center, r: Math.min(0.36, rel(bones.hat4, bones.head).distanceTo(center) * 0.95) });
    }
    chain(['hat1', 'hat2', 'hat3', 'hat4'], { stiffness: 28, drag: 5, gravity: 12, limit: 0.45, tip: [0.034, -0.174, 0.015], spheres: skull, windPush: 0.5 });
    sheet.reset(bones.hips.matrixWorld);
    ready = true;
    refresh(true);
    return true;
  }
  function rel(b, anc) { b.getWorldPosition(v); return anc.worldToLocal(v.clone()); }
  const at = (b, out) => out.setFromMatrixPosition(b.matrixWorld);

  function colliders() {
    caps.clear();
    for (const s of ['L', 'R']) {
      const t = bones['thigh' + s], k = bones['shin' + s], f = bones['foot' + s], toe = bones['toe' + s];
      if (!t || !k || !f) continue;
      at(t, v); at(k, w); caps.add(v.x, v.y - 0.05, v.z, w.x, w.y, w.z, 0.3, 0.26);
      at(f, v); caps.add(w.x, w.y, w.z, v.x, v.y, v.z, 0.27, 0.25);
      n.lerpVectors(w, v, 0.11); X.lerpVectors(w, v, 0.4);
      caps.add(n.x, n.y, n.z, X.x, X.y, X.z, 0.375);                          // the thick fur cuffs of his boots
      if (toe) { at(toe, w); caps.add(v.x, v.y, v.z, w.x, w.y, w.z, 0.17, 0.14); }
    }
    // you, when you are close enough to stand in it
    const p = G.player?.pos;
    if (p && Math.abs(p.x - sheet.pos[0]) < 3 && Math.abs(p.z - sheet.pos[2]) < 3) caps.add(p.x, 0.3, p.z, p.x, 1.45, p.z, 0.34, 0.26, false);
  }

  // ---- drawing --------------------------------------------------------------------------------
  let turn = 0;
  function refresh(all = false) {
    surface.update();
    // valleys of the folds sit in shadow: compare every point with its neighbours left and right (every other row per frame)
    const { cols, rows, position: P, normal: N } = surface, D = 5, step = all ? 1 : 2;
    turn ^= 1;
    for (let r = all ? 0 : turn; r < rows; r += step) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, a = (r * cols + Math.max(0, c - D)) * 3, b = (r * cols + Math.min(cols - 1, c + D)) * 3, p = i * 3;
      const d = (P[p] - (P[a] + P[b]) * 0.5) * N[p] + (P[p + 1] - (P[a + 1] + P[b + 1]) * 0.5) * N[p + 1] + (P[p + 2] - (P[a + 2] + P[b + 2]) * 0.5) * N[p + 2];
      const k = 0.62 + d * 5.2;
      shade[i * 4 + 3] = k < 0.12 ? 31 : k > 1 ? 255 : k * 255;
    }
    trim.update(P, N);
    aPos.needsUpdate = aNor.needsUpdate = aShade.needsUpdate = true;
    fPos.needsUpdate = fNor.needsUpdate = true;
  }

  // ---- damage ---------------------------------------------------------------------------------
  let cuts = 0, hits = 0, burn = 0, burnTo = 0, phase = 1;
  let glow = 1, glowTo = 1; // the fire in the cloth goes out when his does; the charred shape stays

  // A blade passed at world point p, moving along dir.
  function slash(p, dir, heavy) {
    if (!ready) return false;
    sheet.nearest(p.x, p.y, p.z, near);
    if (near.dist > 1.1) return false;
    dir = dir && Math.hypot(dir.x, dir.y, dir.z) > 0.01 ? n.set(dir.x, dir.y, dir.z).normalize() : n.set(G.rand(-1, 1), -0.4, G.rand(-1, 1)).normalize();
    sheet.impulse(p.x, p.y, p.z, dir.x, dir.y * 0.6 + 0.12, dir.z, heavy ? 7.5 : 4.2, heavy ? 0.85 : 0.6);
    if (near.dist > 0.75) return true;
    hits++;
    // the blade's path in the plane of the cloth, in grid cells
    const c = clamp(near.col, 1, COLS - 2), r = clamp(near.row, 3, ROWS - 2), P = sheet.pos;
    const l = (r * COLS + c - 1) * 3, q = (r * COLS + c + 1) * 3, u = ((r - 1) * COLS + c) * 3, d = ((r + 1) * COLS + c) * 3;
    X.set(P[q] - P[l], P[q + 1] - P[l + 1], P[q + 2] - P[l + 2]).multiplyScalar(0.5);
    Y.set(P[d] - P[u], P[d + 1] - P[u + 1], P[d + 2] - P[u + 2]).multiplyScalar(0.5);
    let gx = dir.dot(X) / (X.lengthSq() || 1), gy = dir.dot(Y) / (Y.lengthSq() || 1);
    const gl = Math.hypot(gx * 0.11, gy * 0.13) || 1;
    if (gl < 0.25) { gx = G.rand(-6, 6); gy = 7; } else { gx /= gl; gy /= gl; }
    if (Math.abs(gy) < 1.5) gy = gy < 0 ? -1.5 : 1.5; // wool rips along its hang
    const half = (heavy ? 0.42 : 0.26) * (0.8 + G.rand(0, 0.4));
    let c0 = c - gx * half, r0 = r - gy * half, c1 = c + gx * half, r1 = r + gy * half;
    if (r0 > r1) { [c0, c1] = [c1, c0]; [r0, r1] = [r1, r0]; }
    r0 = Math.max(2.4, r0);
    // near the hem it tears right through; from then on that panel hangs loose
    if (r1 > ROWS - (heavy ? 6 : 4.4) && cuts < 18) r1 = ROWS;
    if (cuts < 26) { sheet.cut(c0 + 0.013, r0, c1 + 0.017, r1); cuts++; }
    rip(c0, r0, c1, r1, heavy ? 1.25 : 1);
    return true;
  }

  // Open the drawn surface along a line in grid units.
  function rip(c0, r0, c1, r1, wide) {
    const { cols, rows } = surface, dx = c1 - c0, dy = r1 - r0, ll = dx * dx + dy * dy || 1;
    const lo = Math.max(0, Math.floor((r0 - 1) * FINE)), hi = Math.min(rows - 1, Math.ceil((r1 + 1) * FINE));
    for (let r = lo; r <= hi; r++) for (let c = 0; c < cols; c++) {
      const x = c / FINE - c0, y = r / FINE - r0;
      const t = clamp((x * dx + y * dy) / ll, 0, 1);
      const d = Math.hypot((x - dx * t) * 0.115, (y - dy * t) * 0.13);
      const open = r1 >= ROWS ? 0.35 + 0.65 * t : 1 - Math.pow(Math.abs(t * 2 - 1), 3); // tapers towards its ends
      const k = 1 - smooth(0.012, 0.058 * wide, d / (0.35 + 0.65 * open));
      const i = r * cols + c;
      if (k > wear[i]) wear[i] = k;
    }
    aWear.needsUpdate = true;
    trims();
  }

  // Fur comes off where the cloth beside it is torn. (Where it is burnt, the shader takes both away along the same line.)
  function trims() {
    for (let k = 0; k < trim.rings; k++) {
      const torn = wear[trim.path[k]];
      trim.radius[k] = trim.base[k] * Math.max(0, 1 - 1.2 * smooth(0.5, 0.95, torn));
    }
  }

  // flames that wander along the burning edge
  let flames = [];
  function hemFire(onFire) {
    for (const f of flames) f.stop?.();
    flames = [];
    if (!onFire || !G.fire?.attach) return;
    for (let k = 0; k < 6; k++) {
      const p = new THREE.Vector3();
      const f = G.fire.attach(() => {
        if (!ready || burn < 0.12) return null;
        const { cols, rows, position: P } = surface;
        const u = (k + 0.5) / 6 + 0.055 * Math.sin(G.time * 0.31 + k * 2.4);
        const i = ((rows - 1 - Math.round(1 + burn * 4)) * cols + Math.round(clamp(u, 0.02, 0.98) * (cols - 1))) * 3;
        return p.set(P[i], P[i + 1], P[i + 2]);
      }, { r: 0.15, h: 0.34, rate: 7, heat: 0.5, life: 0.42, sparks: 0.3, tag: 'boss' });
      if (f) flames.push(f);
    }
  }

  function setPhase(p) {
    if (p !== phase) hemFire(p >= 2);
    phase = p;
    burnTo = p >= 2 ? 1 : 0;
    if (p >= 2 && ready) { at(bones.hips, v); sheet.blast(v.x, 0.2, v.z, 9, 4); }
  }

  function reset() {
    sheet.mend(); wear.fill(0); aWear.needsUpdate = true;
    cuts = hits = 0; burn = burnTo = 0; phase = 1; glow = glowTo = 1; hemFire(false);
    U.uBurn.value = 0; U.uEmber.value = 0;
    spread(0);
    trims();
    for (const c of chains) c.reset();
    if (ready) { root.updateMatrixWorld(true); sheet.reset(bones.hips.matrixWorld); refresh(true); }
  }

  // ---- the fight talks to the coat -------------------------------------------------------------
  const on = G.bus?.on?.bind(G.bus);
  on?.('boss:hurt', (e) => {
    if (!e?.pos) return;
    const heavy = !!(e.heavy || e.crit);
    slash(e.pos, e.dir, heavy);
    for (const c of chains) if (e.dir) c.impulse(e.dir, heavy ? 1.6 : 0.8);
  });
  on?.('impact', (e) => { if (ready && e?.pos) sheet.blast(e.pos.x, e.pos.y || 0, e.pos.z, 3 * (e.power ?? 1), 4 + (e.r || 1)); });
  on?.('boss:phase', (e) => setPhase(e?.n ?? 2));
  on?.('kill:face', () => { glowTo = 0; hemFire(false); });

  return {
    group, slash, setPhase,
    blast(p, power = 1, radius = 6) { sheet.blast(p.x, p.y || 0, p.z, 7 * power, radius); },
    init() { attach(); },
    late(dt) {
      if (!ready && !attach()) return;
      if (!(dt > 0) || !root.visible) return;
      root.updateMatrixWorld(true);
      for (const c of chains) c.update(dt, wind);
      colliders();
      const hz = quality?.q?.clothHz || 120;
      sheet.hz = hz; sheet.iterations = hz > 60 ? 1 : 2; // the links run from the belt down, one sweep reaches the hem
      sheet.update(dt, bones.hips.matrixWorld, caps, wind);
      if (burn !== burnTo) {
        burn += clamp(burnTo - burn, -dt, dt * 0.22);
        spread(burn);
      }
      U.uBurn.value = burn; glow += (glowTo - glow) * Math.min(1, dt * 2);
      U.uEmber.value = phase >= 2 ? Math.min(1, burn * 3) * glow : 0; U.uClothTime.value += dt;
      refresh();
    },
    reset,
    get stats() { return { cuts, hits, burn, particles: sheet.n, links: sheet.links, tris: geo.index.count / 3 + furGeo.index.count / 3 * furGeo.instanceCount }; },
  };
}

function seg(a, i, j) { i *= 3; j *= 3; return Math.hypot(a[i] - a[j], a[i + 1] - a[j + 1], a[i + 2] - a[j + 2]); }
