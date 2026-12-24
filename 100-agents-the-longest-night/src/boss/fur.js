// Real fur on the sculpted trims: thin shells grown out of the surface, each one showing only the strands that reach that far.
//   const m = furShells(skinnedMesh, { length:(x,y,z)=>metres, layers }) -> SkinnedMesh sharing skeleton + vertex buffers, or null
// One draw call. The shells sit on the coarse index list of the sculpt, so 14 layers cost about as much as the body itself.
// Lives on the same uniforms as every other surface of his: snow, soot, embers, dissolving, the white flash of a hit.
import * as THREE from 'three';
import { uniforms as boss } from './materials.js';
import { wind } from '../world/wind.js';

export const FUR_LAYERS = { ultra: 16, high: 12, medium: 9, low: 6 };
const FUR = 5;
export const furUniforms = {
  uFurMove: { value: new THREE.Vector3() }, uFurLayers: { value: FUR_LAYERS.high },
  uFurHit: { value: new THREE.Vector4(0, -99, 0, 9) }, uFurHitDir: { value: new THREE.Vector4() },   // where the blade landed (world) + seconds since; its direction + force
};

function material(layers) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
  mat.name = 'boss_fur_shell';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, boss, wind.uniforms, furUniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${wind.glsl}\nuniform vec3 uFurMove; uniform float uFurLayers; uniform vec4 uFurHit, uFurHitDir;\nattribute float aLen;\nvarying float vH, vLen; varying vec3 vFur, vFurN, vFurW;`)
      .replace('#include <skinning_vertex>', /* glsl */`
#include <skinning_vertex>
vH = ( uFurLayers - float( gl_InstanceID ) - 0.4 ) / uFurLayers; // outermost first: the depth test then spares most of the inner ones
 vLen = aLen; vFur = position; vFurN = normal;
{
  vec3 n = normalize( objectNormal ), wp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; mat3 toLocal = transpose( mat3( modelMatrix ) );
  // tips hang, stream in the wind, and trail behind when he lunges
  vec3 bend = vec3( 0.0, -0.80, 0.0 ) + toLocal * ( windSway( wp, 1.0 ) * 1.5 - uFurMove * 0.10 ); 
  if ( uFurHit.w < 1.2 ) { // a ring of parting fur runs out from the cut
    vec3 q = wp - uFurHit.xyz; float l = length( q ) + 0.02, k = ( l - uFurHit.w * 3.4 ) * 3.2; k = uFurHitDir.w * exp( - k * k ) * exp( - uFurHit.w * 3.6 );
    bend += toLocal * ( q / l * 2.6 + uFurHitDir.xyz * 1.4 ) * k;
  }
  bend -= n * min( dot( bend, n ), 0.0 ) * 0.75;
  vec3 dir = normalize( n + bend * vH * 0.95 );
  transformed += dir * vH * aLen;
  vFurW = normalize( mat3( modelMatrix ) * normalize( mix( n, dir, 0.6 ) ) );
}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
uniform float uBTime, uBEmber, uBSnow, uBHit, uBDamage, uBDissolve, uBGold, uBFill, uBRim; uniform vec3 uBHeart, uBRimColor, uBFillColor, uBMoon;
varying float vH, vLen; varying vec3 vFur, vFurN, vFurW;
float fHash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1130, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float fNoise( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( fHash( i ), fHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( fHash( i + vec3( 0, 1, 0 ) ), fHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( fHash( i + vec3( 0, 0, 1 ) ), fHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( fHash( i + vec3( 0, 1, 1 ) ), fHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
vec3 furGlow = vec3( 0.0 ); float furChar = 0.0, furCoal = 0.0;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{
  vec3 n = normalize( vFurN ), down = normalize( vec3( 0.0, -1.0, 0.0 ) + n * n.y + vec3( 1e-3 ) );
  // locks: clumps drawn out along the way the fur is combed; every strand of a lock leans to its middle
  vec3 comb = vFur - down * dot( vFur, down ) * 0.72; float lock = fNoise( comb * 17.0 ), wide = fNoise( vFur * 4.1 + 7.0 );
  vec3 g = ( vFur - down * vH * vLen * 0.55 ) * 78.0 + ( lock - 0.5 ) * 2.6; float far = clamp( length( fwidth( vFur ) ) * 78.0 * 0.62 - 0.30, 0.0, 1.0 );
  vec3 c = floor( g ), f = fract( g ) - 0.5; float r = fHash( c ), q = fHash( c + 19.7 ); f -= ( vec3( r, q, fract( r * 7.3 ) ) - 0.5 ) * 0.4; f -= n * dot( f, n );
  float tall = mix( 0.35 + 0.65 * q, 0.80, far ) * ( 0.42 + 0.80 * smoothstep( 0.15, 0.75, lock ) ) * ( 0.80 + 0.35 * wide );
  if ( vH > tall || length( f ) > mix( 0.66 * ( 1.0 - 0.85 * vH / max( tall, 0.02 ) ) + 0.06, 0.74, far ) ) discard;
  float root = smoothstep( 0.0, 0.85, vH / max( tall, 0.05 ) );
  if ( uBDissolve > 0.0 && vFur.y * 0.168 + fNoise( vFur * 5.0 ) * 0.40 - uBDissolve * 1.46 - 0.07 + ( r - 0.5 ) * 0.05 < 0.0 ) discard;
  diffuseColor.rgb *= mix( 0.24, 1.30, root ) * ( 0.78 + 0.40 * r ) * mix( 0.74, 1.10, lock );
  // powder snow caught in the tips where the fur faces the sky
  float snow = smoothstep( 0.25, 0.85, vFurW.y + ( wide - 0.5 ) * 0.9 + ( lock - 0.5 ) * 0.5 ) * smoothstep( 0.45, 0.9, vH ) * uBSnow * ( 1.0 - smoothstep( 0.0, 0.5, uBEmber ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.50, 0.65 ), 0.62 * snow );
  float soot = uBDamage * smoothstep( 0.35, 0.75, wide + 0.35 * smoothstep( 1.6, 0.2, vFur.y ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.0085, 0.0065, 0.0055 ), 0.65 * soot );
  if ( uBEmber > 0.001 ) { // singed near the furnace: dark roots with coals between them, a few tips still burning
    float eaten = fNoise( vFur * 13.0 + 3.0 ) * 0.62 + lock * 0.38; furChar = smoothstep( 0.36, 0.56, eaten ); furCoal = smoothstep( 0.10, 0.0, abs( eaten - 0.40 ) ) * ( 1.0 - 0.7 * root ) * ( 0.65 + 0.35 * sin( uBTime * 3.1 + eaten * 30.0 + vFur.y * 6.0 ) );
    float core = smoothstep( 1.55, 0.25, length( ( vFur - uBHeart ) * vec3( 0.95, 0.80, 0.90 ) ) ) * uBEmber, beat = 0.7 + 0.3 * sin( uBTime * 2.6 - vFur.y * 5.0 );
    diffuseColor.rgb *= 1.0 - 0.72 * core * smoothstep( 0.30, 0.62, wide + 0.2 * r );
    furGlow += vec3( 1.0, 0.13, 0.014 ) * core * ( 1.0 - root ) * 1.5 * beat; furGlow += vec3( 1.0, 0.34, 0.06 ) * step( 0.982, r ) * smoothstep( 0.95, 1.0, root ) * smoothstep( 0.05, 0.5, core ) * 5.0 * ( 0.5 + 0.5 * sin( uBTime * 9.0 + q * 40.0 ) );
  }
}`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
{
  float fr = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ); float fl = dot( normal, vec3( -0.40, 0.38, 0.835 ) ) * 0.5 + 0.5;
  totalEmissiveRadiance += diffuseColor.rgb * uBFillColor * ( uBFill * fl * fl * 0.30 );
  totalEmissiveRadiance += fr * fr * uBRim * ( 0.30 + 0.70 * saturate( dot( vFurW, uBMoon ) * 0.6 + 0.5 ) ) * uBRimColor * ( diffuseColor.rgb * 1.1 + 0.02 ) * vH; furGlow += uBHit * vec3( 1.0, 0.80, 0.62 ) * ( 0.08 + 0.9 * fr * fr );
}`)
      // never brighter than snow, however close the fire: squeezed by the brightest channel, so hue and hairs survive.
      // Where the furnace shines on pale fur it chars: black patches, coals creeping along their edges.
      .replace('#include <opaque_fragment>', /* glsl */`{
  outgoingLight = max( outgoingLight, vec3( 0.0 ) ); float top = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) ), hot = uBEmber * smoothstep( 0.35, 1.8, top );
  float cap = mix( 0.85, 0.46, hot ), knee = cap * 0.5, over = max( top - knee, 0.0 );
  outgoingLight *= ( min( top, knee ) + over / ( 1.0 + over / ( cap - knee ) ) ) / max( top, 1e-4 );
  outgoingLight *= 1.0 - 0.86 * hot * furChar; outgoingLight += min( furGlow, vec3( 5.0 ) ) + vec3( 1.0, 0.20, 0.025 ) * 1.5 * hot * furCoal;
}
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'boss-fur-shell';
  return mat;
}

let shared = null;
export function furShells(mesh, { length = 0.07, layers, quality = 'high' } = {}) {
  const src = mesh.geometry, at = src.attributes, pat = at.aMat; if (!pat || !at.skinIndex) return null;
  layers ||= FUR_LAYERS[quality] || FUR_LAYERS.high;
  const isFur = i => Math.round(pat.array[i * 4 + 3] / 255 * 15) === FUR, idx = (src.userData.shadowIndex || src.index).array, keep = [];
  for (let i = 0; i < idx.length; i += 3) if (isFur(idx[i]) && isFur(idx[i + 1]) && isFur(idx[i + 2])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  if (!keep.length) return null;
  // own compact copy of the vertices in use (the fur is a small part of the sculpt)
  const map = new Map(), order = []; for (let k = 0; k < keep.length; k++) { const v = keep[k]; let j = map.get(v); if (j === undefined) { j = order.length; map.set(v, j); order.push(v); } keep[k] = j; }
  const g = new THREE.InstancedBufferGeometry(), n = order.length;
  for (const name of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) {
    const a = at[name], s = a.itemSize, out = new a.array.constructor(n * s); for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) out[i * s + c] = a.array[order[i] * s + c];
    g.setAttribute(name, new THREE.BufferAttribute(out, s, a.normalized));
  }
  const len = new Float32Array(n), p = g.attributes.position.array; for (let i = 0; i < n; i++) len[i] = typeof length === 'function' ? length(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) : length;
  g.setAttribute('aLen', new THREE.BufferAttribute(len, 1));
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(keep) : new Uint32Array(keep), 1)); g.instanceCount = layers;
  g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox;
  shared ||= material(layers); furUniforms.uFurLayers.value = layers;
  const m = new THREE.SkinnedMesh(g, shared); m.bind(mesh.skeleton, mesh.bindMatrix); m.name = (mesh.name || 'boss') + '_shells'; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.userData.noDamage = true; m.renderOrder = -1; // before the body, which then needs no shading underneath
  m.userData.tris = keep.length / 3 * layers; return m;
}
export function setFurQuality(meshes, quality) { const L = FUR_LAYERS[quality] || FUR_LAYERS.high; furUniforms.uFurLayers.value = L; for (const m of meshes) m.geometry.instanceCount = L; }
