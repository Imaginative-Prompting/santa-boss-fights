// Runtime side of the sculpt pipeline (notes/sculpt): assets/<name>.bin -> BufferGeometry -> skinned mesh.
// loadSculpt(name)            -> Promise<{ geometry, header }>   (cached; attributes: position normal color aMat aGlow skinIndex skinWeight)
// makeSkeleton(header|rig)    -> { bones:{name:Bone}, list:[Bone], root:Bone, skeleton }   rest rotations are identity
// makeSkinned(geo, mat, skel) -> SkinnedMesh bound to that skeleton (several meshes may share one)
import * as THREE from 'three';
import { G } from './core/game.js';

const TYPES = { Float32Array, Int8Array, Uint8Array, Uint16Array, Uint32Array };
const cache = new Map();

// channel by channel, differences, low bytes first (see notes/sculpt/pack.mjs)
function decode(d, a) {
  const C = TYPES[a.type], out = new C(a.len), s = a.size, L = a.len / s, bytes = C.BYTES_PER_ELEMENT; let o = a.off;
  for (let c = 0; c < s; c++) {
    let prev = 0;
    if (bytes === 1) for (let i = 0; i < L; i++) out[i * s + c] = prev += d[o + i];
    else if (bytes === 2) for (let i = 0; i < L; i++) out[i * s + c] = prev += d[o + i] | d[o + i + L] << 8;
    else for (let i = 0; i < L; i++) { const e = (d[o + i] | d[o + i + L] << 8 | d[o + i + 2 * L] << 16 | d[o + i + 3 * L] << 24) >>> 0; out[i] = prev += e & 1 ? -((e + 1) / 2) : e / 2; }
    o += L * bytes;
  }
  return out;
}
export async function parseSculpt(buf) {
  const n = new DataView(buf).getUint32(0, true), header = JSON.parse(new TextDecoder('latin1').decode(new Uint8Array(buf, 4, n)));
  let at = k => { const a = header.attrs[k]; return new TYPES[a.type](buf, 4 + n + a.off, a.len); };
  if (header.enc) {
    const d = new Uint8Array(await new Response(new Blob([new Uint8Array(buf, 4 + n)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    at = k => { const r = decode(d, header.attrs[k]); if (k !== 'position') return r; const [lo, size] = header.box, p = new Float32Array(r.length); for (let i = 0; i < p.length; i += 3) for (let c = 0; c < 3; c++) p[i + c] = lo[c] + r[i + c] / 65535 * size[c]; return p; };
  }
  const g = new THREE.BufferGeometry(), V = header.verts;
  g.setAttribute('position', new THREE.BufferAttribute(at('position'), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(at('normal'), 4, true));
  // colours are stored as sqrt(linear), so 8 bits are enough in the darks; give the GPU linear half precision (unorm16)
  const c = at('color'), rgb = new Uint16Array(V * 4), glow = new Uint8Array(V); for (let i = 0; i < V; i++) { for (let k = 0; k < 3; k++) { const s = c[i * 4 + k] / 255; rgb[i * 4 + k] = Math.round(s * s * 65535); } rgb[i * 4 + 3] = 65535; glow[i] = c[i * 4 + 3]; }
  const col = new THREE.BufferAttribute(rgb, 4, true); g.setAttribute('color', col);
  g.setAttribute('aMat', new THREE.BufferAttribute(at('aMat'), 4, true)); // roughness, metalness, AO, pattern id / 15
  const gl4 = new Uint8Array(V * 4); for (let i = 0; i < V; i++) gl4[i * 4] = glow[i]; g.setAttribute('aGlow', new THREE.BufferAttribute(gl4, 4, true)); // x = glow 0..1
  if (header.attrs.skinIndex) { g.setAttribute('skinIndex', new THREE.BufferAttribute(at('skinIndex'), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(at('skinWeight'), 4, true)); }
  const idx = at('index'); g.setIndex(new THREE.BufferAttribute(V < 65536 ? new Uint16Array(idx) : idx, 1)); const list = l => new THREE.BufferAttribute(V < 65536 ? new Uint16Array(l) : l, 1); if (header.attrs.mid) g.userData.midIndex = list(at('mid')); if (header.attrs.shadow) { const l = at('shadow'); g.userData.shadowIndex = new THREE.BufferAttribute(V < 65536 ? new Uint16Array(l) : l, 1); } g.computeBoundingSphere(); g.computeBoundingBox();
  g.userData.groups = header.groups; // [{name, mat, pattern, start, count, v0, vn}] one per part: geometry.addGroup(start,count,i) if you want a material per part
  return { geometry: g, header };
}
export function loadSculpt(name) {
  if (!cache.has(name)) cache.set(name, fetch(new URL(`../assets/${name}.bin`, import.meta.url)).then(r => { if (!r.ok) throw new Error(`assets/${name}.bin: ${r.status}`); return r.arrayBuffer(); }).then(parseSculpt));
  return cache.get(name);
}
export function makeSkeleton(h) { // h = header of any sculpt on that rig, or { bones:[names], rest:[[x,y,z]], parents:[index] }
  const list = h.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; return b; }), bones = {}; let root = null;
  list.forEach((b, i) => { const p = h.parents[i], r = h.rest[i], q = p >= 0 ? h.rest[p] : [0, 0, 0]; b.position.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]); if (p >= 0) list[p].add(b); else root ||= b; bones[b.name] = b; });
  const inv = h.rest.map(r => new THREE.Matrix4().makeTranslation(-r[0], -r[1], -r[2]));
  return { bones, list, root, skeleton: new THREE.Skeleton(list, inv) };
}
// Three index lists over the same vertices: full for close-ups, 42 % at fighting distance, 22 % for shadows, mirrors and far away.
const P0 = new THREE.Vector3(), P1 = new THREE.Vector3();
export function cheapShadow(mesh, near = 0) { // near = metres (at a 50 degree lens) inside which every triangle is drawn; 0 = always all of them
  const lo = mesh.geometry.userData.shadowIndex, mid = mesh.geometry.userData.midIndex || lo; if (!lo) return mesh; let hi = null; const watch = (mesh.skeleton?.bones || []).filter(b => /^(head|chest|hips|hand[LR])$/.test(b.name));
  const use = (g, l) => { if (g.index !== l) { hi = g.index; g.index = l; } }, back = (g) => { if (hi) { g.index = hi; hi = null; } };
  mesh.onBeforeShadow = (r, o, c, sc, g) => use(g, lo); mesh.onAfterShadow = (r, o, c, sc, g) => back(g);
  if (!near || !watch.length) return mesh;
  mesh.onBeforeRender = (r, s, cam, g) => {
    if (cam !== G.camera && G.renderer) return use(g, lo);
    P0.setFromMatrixPosition(cam.matrixWorld); let d = 1e9; for (const b of watch) d = Math.min(d, P1.setFromMatrixPosition(b.matrixWorld).distanceTo(P0)); d *= Math.tan((cam.fov || 50) * Math.PI / 360) / 0.4663; const q = G.quality === 'low' ? 0.55 : G.quality === 'medium' ? 0.8 : 1;
    if (d > near * q) use(g, d > near * 4 * q ? lo : mid);
  };
  mesh.onAfterRender = (r, s, cam, g) => back(g); return mesh;
}
export function makeSkinned(geometry, material, skel, { castShadow = true, receiveShadow = true, near } = {}) {
  const m = new THREE.SkinnedMesh(geometry, material); m.bind(skel.skeleton, new THREE.Matrix4()); m.castShadow = castShadow; m.receiveShadow = receiveShadow; m.frustumCulled = false; return cheapShadow(m, near ?? (skel.bones?.belly ? 4.2 : 2.3)); // the boss is big: full detail within 4.2 m, a person within 2.3 m
}
// sculpted for a different bone ORDER than the given skeleton? remap by name (files store their own order)
export function remapSkin(geometry, header, names) {
  const map = header.bones.map(b => names.indexOf(b)); if (map.every((v, i) => v === i)) return geometry; const a = geometry.attributes.skinIndex; const s = a.array.slice(); const head = Math.max(0, names.indexOf('head'));
  for (let i = 0; i < s.length; i++) { let j = map[s[i]], b = s[i]; while (j < 0 && b >= 0) { b = header.parents[b]; j = b >= 0 ? map[b] : head; } s[i] = j < 0 ? head : j; } geometry.setAttribute('skinIndex', new THREE.BufferAttribute(s, 4)); return geometry;
}
// Everything at once for a character: names -> { group, bones, skeleton, meshes:{name:SkinnedMesh} }; a missing .bin is skipped with a warning.
export async function loadCharacter(names, material, rig) { // material: Material | (name, header) => Material ; rig: { bones, rest, parents } (optional, else from the first file)
  const got = (await Promise.all(names.map(n => loadSculpt(n).then(r => ({ n, ...r })).catch(e => { console.warn('sculpt', n, e.message); return null; })))).filter(Boolean);
  const h = rig || got[0]?.header; if (!h) return null; const skel = makeSkeleton(h), group = new THREE.Group(), meshes = {}; group.add(skel.root);
  for (const { n, geometry, header } of got) { const g = remapSkin(geometry, header, h.bones); const m = makeSkinned(g, typeof material === 'function' ? material(n, header) : material, skel); m.name = n; meshes[n] = m; group.add(m); }
  return { group, ...skel, meshes };
}
