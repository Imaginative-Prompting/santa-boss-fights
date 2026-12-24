// @module key=bossBeard order=24
// Beard, moustache, brows and hair of Saint Nicholas: ~600 sculpted locks in one mesh, hung on the head bone.
// Geometry is grown offline (notes/s13/bake_beard.mjs); here: hair shading, bending (LatticeSim), and what the fight does to it.
//
//   beard.set({ ember, burn, blood, snow, soot, hit })   0..1 each, eased
//   beard.setBrow(-1 raised .. 1 furious)                beard.impulse(worldDir, strength)
//   beard.tips(n, out)                                   world points on the tips, for embers and smoke
//   beard.snip(worldPos, n, depth)                       the blade takes locks off; they fall and stay in the snow
import * as THREE from 'three';

const COLS = 5, ROWS = 6, JAW_PIVOT = [0, 0.04, 0.08], HEAD_Y = 3.70, CUT = 32, FALLEN = 30;
let BOSS = null; try { BOSS = (await import('./materials.js')).uniforms; } catch { /* stands alone */ }

// ---------------------------------------------------------------- strands: height, slope, per-strand value, fray
function strandTexture() {
  const W = 256, H = 256, h = new Float32Array(W * H), id = new Float32Array(W * H), data = new Uint8Array(W * H * 4);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 96; k++) { // strands wander a little and wrap around in both directions; between them you look into the dark
    const x0 = rnd() * W, w = 1.0 + rnd() * 2.3, a = 2 + rnd() * 5, f = 1 + Math.floor(rnd() * 2), p = rnd() * 6.28, top = 0.40 + rnd() * 0.60, v = rnd();
    for (let y = 0; y < H; y++) {
      const c = x0 + a * Math.sin((y / H) * 6.2832 * f + p);
      for (let i = Math.floor(c - w - 1); i <= c + w + 1; i++) {
        const d = Math.abs(i - c) / w; if (d >= 1) continue;
        const z = top * Math.sqrt(1 - d * d), o = y * W + ((i % W) + W) % W;
        if (z > h[o]) { h[o] = z; id[o] = v; }
      }
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x, l = h[y * W + (x + W - 1) % W], r = h[y * W + (x + 1) % W];
    data[o * 4] = h[o] * 255; data[o * 4 + 1] = Math.max(0, Math.min(255, 128 + (l - r) * 150)); data[o * 4 + 2] = id[o] * 255; data[o * 4 + 3] = rnd() * 255;
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// how much of every lock is left: one texel per lock, 1 = untouched
function cutTexture() { const t = new THREE.DataTexture(new Uint8Array(CUT * CUT).fill(255), CUT, CUT, THREE.RedFormat); t.needsUpdate = true; return t; }

export function createUniforms() {
  return {
    uLat: { value: Array.from({ length: COLS * ROWS }, () => new THREE.Vector3()) },
    uLag: { value: new THREE.Vector3() }, uJaw: { value: 0 }, uBrow: { value: 0 }, uTime: { value: 0 },
    uEmber: { value: 0 }, uBurn: { value: 0 }, uBlood: { value: 0 }, uSnow: { value: 0.35 }, uSoot: { value: 0 }, uHit: { value: 0 },
    tStrand: { value: strandTexture() }, tCut: { value: cutTexture() }, uCap: { value: 0.55 },
    uBFill: BOSS?.uBFill || { value: 1 }, uBFillColor: BOSS?.uBFillColor || { value: new THREE.Color(0xb9b4cc) }, uBDissolve: BOSS?.uBDissolve || { value: 0 }, uBGold: BOSS?.uBGold || { value: 0 },
  };
}

const VERT_PARS = /* glsl */`
attribute vec4 aTan, aHair, aLat; attribute float aLock;
uniform vec3 uLat[30]; uniform vec3 uLag; uniform float uJaw, uBrow, uTime;
vec3 latticeRow(int r, int c, float f){ int i = r * 5 + c; return mix(uLat[i], uLat[i + 1], f); }
vec3 latticeAt(vec2 g){ // smooth along the hair (a cubic through the rows), straight across
  float c = g.x * 4.0, r = g.y * 5.0; int c0 = int(min(floor(c), 3.0)), r0 = int(min(floor(r), 4.0)); float fc = c - float(c0), f = r - float(r0), f2 = f * f, f3 = f2 * f;
  vec3 p0 = latticeRow(max(r0 - 1, 0), c0, fc), p1 = latticeRow(r0, c0, fc), p2 = latticeRow(r0 + 1, c0, fc), p3 = latticeRow(min(r0 + 2, 5), c0, fc);
  return 0.5 * (2.0 * p1 + (p2 - p0) * f + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f2 + (3.0 * p1 - p0 - 3.0 * p2 + p3) * f3);
}
vec3 bendHair(vec3 p){
  float kind = floor(aTan.w * 4.06 + 0.5), t = aHair.y;
  if (kind < 0.5) p += latticeAt(aLat.xy) * aLat.z * mix(smoothstep(0.02, 0.30, t), 1.0, max(smoothstep(0.0, 0.2, aLat.y), smoothstep(0.45, 0.85, aLat.w))); // roots stay in the cheeks; on the chin they come out over the collar
  else if (kind < 1.5) p += uLat[2] * 0.9 + uLag * t * t * 0.35; // the moustache stays in front of the hair that wells up over the collar
  else if (kind < 2.5) { // brows turn about their inner ends
    float s = aLat.x * 2.0 - 1.0, u = aLat.y; p.y += uBrow * mix(-0.020, 0.012, u); p.x -= s * uBrow * 0.006;
  } else p += uLag * t * t * (0.8 + 0.4 * aHair.z);
  float j = uJaw * aLat.w; if (j > 0.0001) { vec3 q = p - vec3(${JAW_PIVOT.map(v => v.toFixed(3)).join(',')}); float c = cos(j), s = sin(j); p = vec3(p.x, c * q.y - s * q.z + ${JAW_PIVOT[1].toFixed(3)}, s * q.y + c * q.z + ${JAW_PIVOT[2].toFixed(3)}); }
  return p;
}
`;

const FRAG_PARS = /* glsl */`
varying vec4 vHair; varying vec3 vHairT, vHairP; varying float vKind, vCut, vSolid;
uniform float uCap, uBFill, uBDissolve, uBGold; uniform vec3 uBFillColor; uniform float uTime, uEmber, uBurn, uBlood, uSnow, uSoot, uHit; uniform sampler2D tStrand;
vec3 gHairT; vec3 gHairSpec; float gHairShift, gHairAO, gHairThin;
`;

// Kajiya-Kay: two highlights along the strand (one white, one tinted), soft wrapped diffuse, and moonlight that comes through thin hair
const LIGHT_PARS = /* glsl */`
void RE_Direct_Hair( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 L = directLight.direction, H = normalize( L + geometryViewDir );
  float nl = dot( geometryNormal, L ), tl = dot( gHairT, L );
  float wrap = saturate( ( nl + 0.40 ) / 1.40 ); wrap *= wrap;
  float diff = wrap * mix( 1.0, sqrt( max( 0.0, 1.0 - tl * tl ) ), 0.55 );
  float t1 = dot( normalize( gHairT + geometryNormal * ( gHairShift - 0.10 ) ), H ), t2 = dot( normalize( gHairT + geometryNormal * ( gHairShift + 0.16 ) ), H );
  float s1 = pow( sqrt( max( 0.0, 1.0 - t1 * t1 ) ), 110.0 ), s2 = pow( sqrt( max( 0.0, 1.0 - t2 * t2 ) ), 26.0 );
  float through = pow( saturate( dot( geometryViewDir, -L ) ), 3.0 ) * gHairThin;
  float edge = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 2.5 ) * saturate( nl + 0.75 );
  reflectedLight.directDiffuse += directLight.color * material.diffuseColor * gHairAO * ( diff * 0.42 + through * 0.55 + edge * 0.34 );
  reflectedLight.directSpecular += directLight.color * gHairAO * saturate( nl * 1.5 + 0.35 ) * ( s1 * 0.10 * vec3( 1.0 ) + s2 * 0.11 * gHairSpec );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;

const FRAG_COLOR = /* glsl */`
  float hT = clamp( vHair.y, 0.0, 1.0 ), hId = clamp( vHair.z, 0.0, 1.0 ), hAO = clamp( vHair.w, 0.0, 1.0 ); // multisampling can extrapolate past the edge of a hair-thin triangle
  vec4 sa = texture2D( tStrand, vec2( vHair.x * 0.11 + hId * 7.31, hT * 0.55 + hId * 3.7 ) ), sb = texture2D( tStrand, vec2( vHair.x * 0.42 + hId * 3.17, hT * 1.7 + hId * 5.3 ) ); // bundles, and the hairs in them
  float strand = sa.r * 0.62 + sb.r * 0.38, fine = ( sa.b + sb.b ) * 0.5 - 0.5, slope = ( sa.g * 2.0 - 1.004 ) * 0.75 + ( sb.g * 2.0 - 1.004 ) * 0.40;
  if ( vCut < 0.995 && hT > vCut + fine * 0.05 ) discard;
  float goneAt = 1.0; vec3 edgeGlow = vec3( 0.0 );
  if ( uBDissolve > 0.0 ) { goneAt = ( vHairP.y + 3.70 ) * 0.168 + ( texture2D( tStrand, vHairP.xy * 1.7 ).b * 0.40 ) - uBDissolve * 1.46 + 0.04; if ( goneAt < 0.0 ) discard; edgeGlow = mix( vec3( 1.0, 0.28, 0.05 ), vec3( 1.0, 0.62, 0.24 ), uBGold ) * 3.0 * pow( abs( 1.0 - smoothstep( 0.0, 0.05, goneAt ) ), 2.0 ); }
  // frayed ends: the lock opens into single hairs
  float fray = smoothstep( 0.60, 1.0, hT ), close = 1.0 - smoothstep( 3.5, 9.0, vViewPosition.z );
  if ( strand < max( fray * 0.46 - 0.04, close * 0.24 * smoothstep( 0.05, 0.40, hT ) ) && vSolid < 0.5 ) discard; // from close up you look between the hairs
  if ( vKind > 0.5 && vKind < 2.5 && strand < 0.78 * ( 1.0 - smoothstep( 0.02, 0.10 + 0.12 * hId, hT ) ) ) discard; // brows and moustache grow out of the skin hair by hair
  if ( vKind < 0.5 && vSolid < 0.5 && strand < 0.70 * ( 1.0 - smoothstep( 0.015, 0.07 + 0.08 * hId, hT ) ) ) discard; // no lock begins with a straight edge
  // burnt back from the tips
  float back = uBurn * ( 0.16 + 0.34 * hId ) * step( vKind, 1.5 ), front = hT - ( 1.0 - back ) + fine * 0.05;
  if ( uBurn > 0.001 && front > 0.035 ) discard;
  float charred = smoothstep( -0.42, -0.06, front ) * step( 0.001, uBurn );
  gHairAO = hAO * mix( 0.50, 1.32, strand ); gHairThin = smoothstep( 0.25, 0.95, hT ) * hAO;
  vec3 root = vec3( 0.271, 0.254, 0.231 ), mid = vec3( 0.624, 0.597, 0.527 ), tip = vec3( 0.745, 0.716, 0.631 );
  vec3 hair = mix( mix( root, mid, smoothstep( 0.0, 0.34, hT ) ), tip, smoothstep( 0.4, 0.95, hT ) ) * ( 0.88 + 0.20 * hId ) * ( 1.0 + fine * 0.20 );
  if ( vKind < 1.5 && vKind > 0.5 ) hair = mix( hair, vec3( 0.50, 0.40, 0.25 ), 0.42 * ( 1.0 - smoothstep( 0.03, 0.16, abs( vHairP.x ) ) ) ); // yellowed by seventeen centuries of pipe smoke
  if ( vKind > 1.5 && vKind < 2.5 ) hair *= 0.80;
  float n1 = texture2D( tStrand, vHairP.xy * 0.9 + 0.3 ).b, n2 = texture2D( tStrand, vHairP.zy * 2.3 ).r;
  float frost = uSnow * smoothstep( 0.42, 1.0, hT + 0.30 * n1 ) * smoothstep( 0.35, 0.75, n2 + 0.25 * hId ); hair = mix( hair, vec3( 0.66, 0.74, 0.88 ), frost * 0.75 );
  float bl = uBlood * smoothstep( 0.55 - 0.42 * uBlood, 0.80, n1 * 0.55 + 0.5 * hId + 0.35 * exp( -10.0 * ( vHairP.x * vHairP.x + ( vHairP.y + 0.15 ) * ( vHairP.y + 0.15 ) ) ) ); hair = mix( hair, vec3( 0.11, 0.006, 0.008 ), bl * 0.88 );
  hair = mix( hair, vec3( 0.030, 0.025, 0.022 ), clamp( max( charred, uSoot * ( 0.35 + 0.5 * n1 ) * smoothstep( 0.1, 0.8, hT ) ) + step( 0.5, vKind ) * uEmber * 0.78, 0.0, 0.96 ) );
  diffuseColor.rgb = hair; gHairSpec = hair + 0.12; gHairShift = fine * 0.22;
`;

const FRAG_NORMAL = /* glsl */`
  { vec3 N = normal, T = vHairT / max( length( vHairT ), 1e-3 ); T -= N * dot( N, T ); T /= max( length( T ), 0.05 ); vec3 B = cross( T, N ), M = N + B * slope * mix( 0.60, 1.05, close ); normal = M / max( length( M ), 1e-3 ); gHairT = T; } // never 0/0 where a strand runs along the normal
`;

const FRAG_EMISSIVE = /* glsl */`
  { float crawl = 0.55 + 0.45 * sin( uTime * ( 2.0 + 3.0 * hId ) + hId * 40.0 + vHairP.y * 9.0 ); float line = exp( -abs( front - 0.012 ) * 62.0 ) * step( 0.001, uBurn ) * smoothstep( 0.05, 0.5, hAO ) * mix( 1.0, 0.16, step( 0.5, vKind ) );
    float veins = pow( strand, 3.0 ) * smoothstep( 0.35, 1.0, hT ) * crawl * ( 0.75 + fine );
    totalEmissiveRadiance += vec3( 1.0, 0.20, 0.030 ) * uEmber * ( line * ( 1.4 + 3.2 * crawl * crawl ) + veins * 0.16 * step( vKind, 0.5 ) ) + vec3( 1.0, 0.10, 0.02 ) * uEmber * 0.07 * ( 1.0 - hT ) * hAO * step( vKind, 0.5 ) + edgeGlow;
    float fl = dot( normal, vec3( -0.40, 0.38, 0.835 ) ) * 0.5 + 0.5; totalEmissiveRadiance += diffuseColor.rgb * uBFillColor * ( uBFill * fl * fl * gHairAO * 0.30 ); // the same soft fill as his coat
    totalEmissiveRadiance += vec3( 1.0, 0.72, 0.52 ) * uHit * 0.35; }
`;

export function makeHairMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }); m.name = 'bossHair';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}\nuniform sampler2D tCut; varying vec4 vHair; varying vec3 vHairT, vHairP; varying float vKind, vCut, vSolid;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = bendHair( transformed ); vHair = aHair; vHairP = position; vKind = floor( aTan.w * 4.06 + 0.5 ); vHairT = normalMatrix * aTan.xyz; { int li = int( aLock + 0.5 ); vCut = texelFetch( tCut, ivec2( li % 32, li / 32 ), 0 ).r; vSolid = li > 1000 ? 1.0 : 0.0; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIGHT_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_EMISSIVE}`)
      .replace('#include <opaque_fragment>', 'outgoingLight = min( max( outgoingLight, vec3( 0.0 ) ), vec3( 0.85 + 5.0 * uEmber + uHit + 4.0 * step( 0.001, uBDissolve ) ) ); // hair never outshines a lamp\n#include <opaque_fragment>')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= gHairAO; reflectedLight.indirectSpecular *= gHairAO * 0.4;\n { vec3 d = reflectedLight.directDiffuse + reflectedLight.directSpecular; float m = max( d.r, max( d.g, d.b ) ), k = uCap * 0.45, lim = m > k ? k + ( uCap - k ) * ( 1.0 - exp( -( m - k ) / ( uCap - k ) ) ) : m; float f = lim / max( m, 1e-4 ); reflectedLight.directDiffuse *= f; reflectedLight.directSpecular *= f; } // white hair next to a lamp must not burn out');
  };
  m.customProgramCacheKey = () => 'boss-hair-8';
  return m;
}
function makeHairDepth(U) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = bendHair( transformed );'); };
  m.customProgramCacheKey = () => 'boss-hair-depth-4';
  return m;
}

export async function loadBeard() {
  const r = await fetch(new URL('../../assets/boss_beard.bin', import.meta.url)); if (!r.ok) throw new Error(`boss_beard.bin: ${r.status}`);
  const buf = await r.arrayBuffer(), jl = new DataView(buf).getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl))), n = h.verts;
  const d = new Uint8Array(await new Response(new Blob([new Uint8Array(buf, 8 + jl)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); let o = 0;
  const read = (T, len, s) => { const a = new T(len * s), two = T.BYTES_PER_ELEMENT === 2; for (let c = 0; c < s; c++) { let v = 0; for (let i = 0; i < len; i++) { v += two ? d[o + i] | d[o + i + len] << 8 : d[o + i]; a[i * s + c] = v; } o += len * T.BYTES_PER_ELEMENT; } return a; };
  const q = read(Uint16Array, n, 3), p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = h.lo[i % 3] + q[i] / 65535 * h.size[i % 3];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  for (const [name, T] of [['normal', Int8Array], ['aTan', Int8Array], ['aHair', Uint8Array], ['aLat', Uint8Array]]) g.setAttribute(name, new THREE.BufferAttribute(read(T, n, 4), 4, true));
  const k = read(Uint16Array, n, 1), lock = new Float32Array(n); lock.set(k); g.setAttribute('aLock', new THREE.BufferAttribute(lock, 1));
  g.setIndex(new THREE.BufferAttribute(read(Uint16Array, h.index, 1), 1)); if (h.far) g.userData.far = new THREE.BufferAttribute(read(Uint16Array, h.far, 1), 1); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.5, 0.2), 1.7);
  return { geometry: g, lattice: Float32Array.from(h.lattice), ranges: h.ranges };
}

function fallenGeometry() { // a tuft of cut hair, 25 cm long, lying along Y: seven thin hairs that leave the cut together and spread
  const P = [], N = [], I = [], R = 7, Q = 3; for (let k = 0; k < 7; k++) { const a0 = k / 7 * 6.2832, sp = 0.012 + 0.016 * ((k * 0.618) % 1), L = 0.17 + 0.09 * ((k * 0.377) % 1), ph = k * 1.9, o = P.length / 3; for (let i = 0; i < R; i++) { const t = i / (R - 1), cx = Math.cos(a0) * (0.007 + sp * t * t) + 0.020 * Math.sin(t * 4.2 + 0.5) + 0.006 * Math.sin(t * 6 + ph), cz = Math.sin(a0) * (0.007 + sp * t * t) + 0.014 * Math.cos(t * 3.6), w = 0.0068 * Math.pow(1 - t, 0.7) + 0.0008; for (let j = 0; j < Q; j++) { const a = j / Q * 6.2832; P.push(cx + Math.cos(a) * w, t * L - 0.11, cz + Math.sin(a) * w); N.push(Math.cos(a) * 0.7 + Math.cos(a0) * 0.5, 0.25, Math.sin(a) * 0.7 + Math.sin(a0) * 0.5); if (i < R - 1) { const q = o + i * Q + j, r = o + i * Q + (j + 1) % Q; I.push(q, q + Q, r, r, q + Q, r + Q); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}

// ---------------------------------------------------------------- everything together; head / jaw / chest = Object3D (bones)
export async function createBeard({ head, jaw = null, chest = null, belly = null, hips = null, body = null, patch = null }) {
  const U = createUniforms(), { geometry, lattice, ranges } = await loadBeard(), material = makeHairMaterial(U); patch?.(material);
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'bossBeard'; mesh.customDepthMaterial = makeHairDepth(U); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; head.add(mesh);
  // full detail only near the lens; at fighting distance every other ring; the shadow needs just the inner half
  const near = geometry.index, far = geometry.userData.far || near, solid = ranges.find(r => r[0] === 'jaw')?.[2] || Infinity, eye = new THREE.Vector3(), here = new THREE.Vector3();
  mesh.onBeforeRender = (r, sc, cam) => { eye.setFromMatrixPosition(cam.matrixWorld); here.setFromMatrixPosition(mesh.matrixWorld); geometry.index = eye.distanceTo(here) * Math.tan((cam.fov || 50) * 0.00872665) > beard.detail ? far : near; };
  mesh.onBeforeShadow = () => { geometry.index = far; geometry.setDrawRange(0, solid); }; mesh.onAfterShadow = () => { geometry.index = near; geometry.setDrawRange(0, Infinity); };
  let sim = null; try { const { LatticeSim } = await import('../sim/softbody.js'); sim = new LatticeSim({ anchor: head, cols: COLS, rows: ROWS, rest: lattice, chest, chestCenter: [0, -0.45, 0.09], chestRadius: 0.88, stiffness: 0.35 }); } catch (e) { console.warn('beard: no softbody', e.message); }
  // The coat's front as a small height field (head space of the rest pose), read once from the sculpt itself.
  // It moves with the chest: the beard always lies ON it, however he bends or looks down at you.
  const F = { nx: 14, ny: 20, x0: -0.65, y0: 0.1, s: 0.1, z: new Float32Array(280).fill(-9) }, H2C = new THREE.Vector3(0, 0.75, 0.12), toC = new THREE.Matrix4(), toH = new THREE.Matrix4(), c3 = new THREE.Vector3(); let gap = null;
  const surf = (x, y) => { const u = Math.min(F.nx - 1.001, Math.max(0, (x - F.x0) / F.s)), v = Math.min(F.ny - 1.001, Math.max(0, (F.y0 - y) / F.s)), i = u | 0, j = v | 0, a = u - i, b = v - j, z = F.z, o = j * F.nx + i; return (z[o] * (1 - a) + z[o + 1] * a) * (1 - b) + (z[o + F.nx] * (1 - a) + z[o + F.nx + 1] * a) * b; };
  function measureCoat(geo) {
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), u = Math.round((x - F.x0) / F.s), v = Math.round((F.y0 - p.getY(i) + HEAD_Y) / F.s); if (u < 0 || v < 0 || u >= F.nx || v >= F.ny) continue; const z = p.getZ(i) - 0.08, o = v * F.nx + u; if (z > F.z[o]) F.z[o] = z; }
    // where the sculpt has few points a cell would see his back instead of his front: take what its neighbours say
    const near8 = []; for (let pass = 0; pass < 3; pass++) { const Z = F.z.slice(); for (let j = 0; j < F.ny; j++) for (let i = 0; i < F.nx; i++) { near8.length = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const x = i + a, y = j + b; if ((a || b) && x >= 0 && y >= 0 && x < F.nx && y < F.ny) near8.push(Z[y * F.nx + x]); } near8.sort((a, b) => b - a); const m = near8[near8.length >> 1], o = j * F.nx + i; if (Z[o] < m - 0.07) F.z[o] = m; } }
    for (let k = 0; k < F.z.length; k++) if (F.z[k] < -5) F.z[k] = 0;
    gap = new Float32Array(COLS * ROWS); for (let i = 0; i < gap.length; i++) gap[i] = Math.max(0.03, (lattice[i * 3 + 2] - surf(lattice[i * 3], lattice[i * 3 + 1])) * 0.95);
  }
  const OVER = [0, 0.5, 0.7, 0.5, 0]; // the chin's hair comes out over the collar, the cheeks' stays behind the moustache
  const FRONT = [{ bone: chest, top: 9, low: -9 }, { bone: belly, top: -0.70, low: -1.60 }, { bone: hips, top: -1.35, low: -1.90 }].filter(f => f.bone); // whose piece of the coat it is, by height
  function lieOnCoat(L) {
    if (!chest) return;
    if (!gap) { const m = body?.(); if (!m) return; measureCoat(m.geometry); const at = b => { const k = m.skeleton?.bones.indexOf(b) ?? -1; return k < 0 ? null : m.skeleton.boneInverses[k].elements; }, h = at(head); for (const f of FRONT) { const e = at(f.bone); f.off = e && h ? new THREE.Vector3(e[12] - h[12], e[13] - h[13], e[14] - h[14]) : f.bone === chest ? H2C : null; } }
    for (const f of FRONT) {
      if (!f.off) continue; toC.copy(f.bone.matrixWorld).invert().multiply(head.matrixWorld); toH.copy(toC).invert(); const down = THREE.MathUtils.smoothstep(-toC.elements[9], 0.08, 0.35); // does he look down into his collar?
      for (let i = 0; i < COLS * ROWS; i++) {
        const o = i * 3; c3.set(lattice[o] + L[i].x, lattice[o + 1] + L[i].y, lattice[o + 2] + L[i].z).applyMatrix4(toC).sub(f.off);
        const z = surf(c3.x, c3.y) + gap[i] * (i < COLS ? OVER[i] : i < COLS * 2 ? 0.85 : 1) - 1.7 * Math.max(0, c3.y - f.top + 0.15, f.low + 0.15 - c3.y); // fades out where the next bone takes over
        if (c3.z < z) {
          const deep = z - c3.z, row = i / COLS | 0, col = i % COLS;
          if (row === 0 && (col === 0 || col === 4 || f !== FRONT[0])) continue; // his cheeks stand beside the raised collar, not behind it: those roots stay in the skin
          const most = row === 0 ? 0.07 * down : row === 1 ? 0.10 + 0.13 * down : 9, give = row > 1 ? deep : Math.min(deep, most) * (1 - THREE.MathUtils.smoothstep(deep, most * 1.3, most * 2.2)); if (give < 1e-4) continue;
          c3.z += give; c3.add(f.off).applyMatrix4(toH); L[i].set(c3.x - lattice[o], c3.y - lattice[o + 1], c3.z - lattice[o + 2]);
        }
      }
    }
  }
  // with the bones as they were last drawn (others still turn his head after this step); in a pause that is exactly what you see
  function lay() { const o = sim.offsets, L = U.uLat.value; for (let i = 0; i < 30; i++) { L[i].set(o[i * 3], o[i * 3 + 1], o[i * 3 + 2]); if (i < COLS * 2) L[i].clampLength(0, 0.09); } lieOnCoat(L); } // close to the chin hair is stiff
  const want = { ember: 0, burn: 0, blood: 0, snow: 0.35, soot: 0 }, map = { ember: 'uEmber', burn: 'uBurn', blood: 'uBlood', snow: 'uSnow', soot: 'uSoot' };
  const pw = new THREE.Vector3(), prev = new THREE.Vector3(), vel = new THREE.Vector3(), lagV = new THREE.Vector3(), fall = new THREE.Vector3(), tmp = new THREE.Vector3(), q = new THREE.Quaternion(); let first = true, brow = 0.25, pend = 0;
  const pos = geometry.attributes.position, hair = geometry.attributes.aHair, tipIdx = []; for (let i = 0; i < pos.count; i++) if (hair.getX(i) === 0 && hair.getY(i) > 0.9 && pos.getY(i) < -0.35 && pos.getZ(i) > 0.3) tipIdx.push(i);
  // ---- every lock as a line of points (head space), for the blade
  const LK = geometry.attributes.aLock, TN = geometry.attributes.aTan, lines = new Map(); for (let i = 0; i < pos.count; i++) { if (hair.getX(i) !== 0 || TN.getW(i) > 0.12 || LK.getX(i) > 1000 || pos.getY(i) > -0.12) continue; const id = LK.getX(i) | 0; if (!lines.has(id)) lines.set(id, []); lines.get(id).push(i); }
  const cut = U.tCut.value.image.data, ids = [...lines.keys()], hitL = new THREE.Vector3(), score = new Map();
  const fg = fallenGeometry(), fallen = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ color: 0xc9c4b8, roughness: 0.85, side: THREE.DoubleSide }), FALLEN); fallen.name = 'beardFallen'; fallen.frustumCulled = false; fallen.castShadow = false; fallen.receiveShadow = true; fallen.count = 0;
  const bits = Array.from({ length: FALLEN }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: 1, live: false })), M4 = new THREE.Matrix4(), SC = new THREE.Vector3(), dq = new THREE.Quaternion(), E3 = new THREE.Euler(); let next = 0, moving = 0;
  function drop(world, size, dir) { const b = bits[next % FALLEN]; next++; fallen.count = Math.min(FALLEN, next); b.p.copy(world); b.v.set((Math.random() - .5) * 1.6 + (dir?.x || 0) * 1.8, 0.8 + Math.random() * 1.4, (Math.random() - .5) * 1.6 + (dir?.z || 0) * 1.8); b.q.set(Math.random() - .5, Math.random() - .5, Math.random() - .5, 1).normalize(); b.w.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4); b.s = size; if (!b.live) moving++; b.live = true; }
  function stepFallen(dt) { if (!moving) return; for (let i = 0; i < fallen.count; i++) { const b = bits[i]; if (b.live) { b.v.y -= 7.5 * dt; const k = Math.exp(-dt * 1.7); b.v.multiplyScalar(k); b.v.x += Math.sin(b.p.y * 5 + i) * dt * 2.2; b.v.z += Math.cos(b.p.y * 4 + i) * dt * 2.2; b.p.addScaledVector(b.v, dt); dq.set(b.w.x * dt * .5, b.w.y * dt * .5, b.w.z * dt * .5, 1).normalize(); b.q.premultiply(dq).normalize(); const g = ground(b.p.x, b.p.z) + 0.02; if (b.p.y <= g) { b.p.y = g; b.live = false; moving--; b.q.setFromEuler(E3.set(0, Math.random() * 6.28, Math.PI / 2)); } } SC.setScalar(b.s); fallen.setMatrixAt(i, M4.compose(b.p, b.q, SC)); } fallen.instanceMatrix.needsUpdate = true; }
  let ground = () => 0.14; import('../world/terrain.js').then(m => { if (m.groundHeight) ground = m.groundHeight; }).catch(() => {});
  const beard = {
    fallen, left: 1, detail: 3.1, // beyond this distance (metres x lens) the light version is drawn
    // n locks nearest to the blow lose the end that hangs below it (or 'depth' of their length); returns how many really fell
    snip(world, n = 6, depth = 0.22, dir = null) {
      hitL.copy(world); mesh.updateWorldMatrix(true, false); mesh.worldToLocal(hitL); score.clear();
      for (const id of ids) { const L = lines.get(id), c = cut[id] / 255; let e = L[L.length - 1]; for (const i of L) if (hair.getY(i) <= c) e = i; const dx = pos.getX(e) - THREE.MathUtils.clamp(hitL.x, -0.34, 0.34), dy = Math.min(0, pos.getY(e) + 0.65); score.set(id, Math.abs(dx) + dy * 0.55 + (1 - c) * 0.9 + Math.random() * 0.10 - pos.getZ(e) * 0.25); }
      const pick = [...score].sort((a, b) => a[1] - b[1]).slice(0, n); let done = 0;
      for (const [id] of pick) { const c0 = cut[id] / 255, c1 = Math.max(0.34, c0 - depth * (0.7 + Math.random() * 0.6)); if (c0 - c1 < 0.03) continue; cut[id] = c1 * 255; done++; if (done % 2 && done < 22) { const L = lines.get(id); let e = L[0]; for (const i of L) if (hair.getY(i) <= (c0 + c1) / 2) e = i; tmp.fromBufferAttribute(pos, e); mesh.localToWorld(tmp); drop(tmp, 0.7 + (c0 - c1) * 2.4, dir); } }
      if (done) { U.tCut.value.needsUpdate = true; let s = 0; for (const id of ids) s += cut[id] / 255; beard.left = s / ids.length; } return done;
    },
    mesh, material, uniforms: U, lattice, sim, rate: 1.6,
    set(o) { for (const k in o) { if (k === 'hit') U.uHit.value = o[k]; else if (k in want) want[k] = o[k]; } },
    setBrow(v) { brow = v; },
    impulse(dir, strength = 3) { sim?.impulse?.(dir, strength); tmp.copy(dir).multiplyScalar(strength * 0.4); lagV.add(tmp); },
    tips(n, out = []) { mesh.updateWorldMatrix(true, false); for (let i = 0; i < n; i++) { const v = out[i] ||= new THREE.Vector3(), k = tipIdx[(Math.random() * tipIdx.length) | 0]; v.fromBufferAttribute(pos, k); const c = Math.round(U && geometry.attributes.aLat.getX(k) * 4), r = Math.round(geometry.attributes.aLat.getY(k) * 5); v.add(U.uLat.value[Math.min(29, r * 5 + c)]); mesh.localToWorld(v); } out.length = n; return out; },
    reset() { Object.assign(want, { ember: 0, burn: 0, blood: 0, snow: 0.35, soot: 0 }); for (const k in map) U[map[k]].value = want[k]; U.uHit.value = 0; cut.fill(255); U.tCut.value.needsUpdate = true; beard.left = 1; next = 0; moving = 0; fallen.count = 0; for (const b of bits) b.live = false; first = true; sim?.reset?.(); for (const v of U.uLat.value) v.set(0, 0, 0); U.uLag.value.set(0, 0, 0); lagV.set(0, 0, 0); },
    update(dt, wind) {
      U.uTime.value += dt; if (!(dt > 0)) { if (sim) lay(); return; } dt = Math.min(dt, 0.05); stepFallen(dt); U.uCap.value = 0.55 + 0.25 * U.uEmber.value;
      const k = 1 - Math.exp(-dt * beard.rate); for (const n in map) { const u = U[map[n]]; u.value += (want[n] - u.value) * k; }
      U.uHit.value *= Math.exp(-dt * 14); U.uBrow.value += (brow - U.uBrow.value) * (1 - Math.exp(-dt * 9)); if (jaw) U.uJaw.value = 2 * Math.atan2(jaw.quaternion.x, jaw.quaternion.w);
      if (sim) { sim.update(dt, wind); lay(); }
      // hair and moustache: a spring that lags behind the head
      if ((pend += dt) < 0.002) return; dt = Math.min(pend, 0.05); pend = 0; // while a hit freezes time
      pw.set(0, -0.3, 0).applyMatrix4(head.matrixWorld); if (first) { prev.copy(pw); vel.set(0, 0, 0); first = false; } tmp.copy(pw).sub(prev).divideScalar(dt); prev.copy(pw); if (tmp.lengthSq() > 900) tmp.set(0, 0, 0);
      head.getWorldQuaternion(q).invert(); tmp.applyQuaternion(q); const lag = U.uLag.value; fall.set(0, -1, 0).applyQuaternion(q); fall.y += 1; fall.multiplyScalar(0.12); // where the hair hangs now that the head is tilted
      lagV.x += ((fall.x - lag.x) * 70 - lagV.x * 7 - (tmp.x - vel.x) * 0.9) * dt * 1; lagV.y += ((fall.y - lag.y) * 90 - lagV.y * 8 - (tmp.y - vel.y) * 0.5) * dt; lagV.z += ((fall.z - lag.z) * 70 - lagV.z * 7 - (tmp.z - vel.z) * 0.9) * dt;
      lagV.x -= (tmp.x - vel.x) * 0.35; lagV.y -= (tmp.y - vel.y) * 0.35; lagV.z -= (tmp.z - vel.z) * 0.35; vel.copy(tmp); lag.addScaledVector(lagV, dt); if (lag.length() > 0.34) lag.setLength(0.34);
    },
  };
  return beard;
}

// ---------------------------------------------------------------- the module
export default function create(G) {
  let beard = null; const api = { get mesh() { return beard?.mesh; }, get material() { return beard?.material; }, set(o) { beard?.set(o); }, setBrow(v) { beard?.setBrow(v); }, impulse(d, s) { beard?.impulse(d, s); }, tips(n, out) { return beard ? beard.tips(n, out) : []; } };
  const bones = () => G.boss?.rig?.bones || G.bossBody?.bones || G.boss?.bones || null, dir = new THREE.Vector3(); let blood = 0, loading = null;
  const attach = () => { const b = bones(); if (!b?.head || loading) return loading; return loading = createBeard({ head: b.head, jaw: b.jaw, chest: b.chest, belly: b.belly, hips: b.hips, body: () => G.bossBody?.meshes?.boss_body }).then(x => { beard = x; api.beard = x; }).catch(e => console.warn('beard', e)); };
  const on = (n, f) => G.bus?.on?.(n, f);
  // Steel near the beard takes hair with it. It stays off for the rest of the fight, and the locks stay in the snow.
  const at = new THREE.Vector3(); let taken = 0;
  on('boss:hurt', e => {
    if (!beard || !e) return; const heavy = e.heavy || e.crit; beard.set({ hit: heavy ? 0.9 : 0.4 });
    if (e.dir) { dir.set(e.dir.x ?? 0, (e.dir.y ?? 0) + 0.2, e.dir.z ?? 0); beard.impulse(dir, heavy ? 3.2 : 1.6); }
    if (G.boss?.maxHp) { blood = Math.max(blood, 0.85 * (1 - G.boss.hp / G.boss.maxHp)); beard.set({ blood }); }
    if (e.pos && e.part !== 'sack' && !e.back) { beard.mesh.localToWorld(at.set(0, -0.95, 0.75)); const d = at.distanceTo(e.pos); if (e.crit || d < (heavy ? 1.35 : 0.95)) { const n = beard.snip(e.pos, e.crit ? 34 : heavy ? 14 : 6, e.crit ? 0.30 : 0.20, e.dir); if (n) { taken += n; G.bus.emit?.('beard:cut', { n, total: taken, left: beard.left, pos: e.pos }); } } }
  });
  const quality = q => { if (beard) beard.detail = q === 'low' ? 1.3 : q === 'medium' ? 2.4 : 3.1; }; on('quality', e => quality(e?.level ?? e));
  const ignite = () => beard?.set({ ember: 1, burn: 1, snow: 0, soot: 0.45 }); on('p2:ignite', ignite); on('boss:phase', e => { if ((e?.n ?? e) === 2) ignite(); });
  on('boss:death', () => beard?.set({ ember: 0.12, burn: 1, soot: 0.6 })); on('kill:face', () => beard?.set({ ember: 0.03 }));
  on('kill:dawn', () => beard?.set({ ember: 0, soot: 0.10, snow: 0.6 })); // an old man again, with frost in his beard
  return Object.assign(api, { async init() { await attach(); if (beard) G.scene?.add(beard.fallen); quality(G.quality); }, update() { if (!beard) attach(); }, late(dt) { beard?.update(dt, G.wind); }, reset() { blood = 0; taken = 0; beard?.reset(); } });
}
