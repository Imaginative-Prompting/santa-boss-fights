// @module key=bossMaterials order=20
// Every surface of Saint Nicholas that is not hair: velvet, embroidery, leather, iron, skin, burlap, bone, coal.
// One shared set of live uniforms drives them all (fire inside, snow on the shoulders, falling apart).
// Detail is projected in BIND-POSE metres, so nothing needs UVs and nothing swims when he moves.
//
//   import { bossMaterials } from './materials.js';
//   const M = bossMaterials(G);
//   mesh.material = M.body                       // geometry with `color` + `aMat` (rough, metal, AO, pattern/15)
//   mesh.material = M.get('coat', { rest:true, burn:true, side:THREE.FrontSide, color:0x9e1420 })   // one surface only
//   M.patch(anyMeshStandardMaterial, { pattern:'iron' })      // give an existing material the same look + states
//   M.set({ ember, seams, snow, hit, dissolve, gold, damage }) // 0..1 each, ease them yourself; M.uniforms = shared
// owner: boss materials
import * as THREE from 'three';
import { SIZE, LAYERS } from './detail.js';
import { offload } from '../core/offload.js';

export const PATTERN = { plain: 0, wool: 1, knit: 1, cloth: 1, rag: 1, leather: 2, boots: 2, iron: 3, steel: 3, gold: 4, brass: 4, fur: 5, skin: 6,
  chainmail: 7, wood: 8, candy: 9, ember: 10, burlap: 11, sack: 11, rope: 11, hair: 12, beard: 12, coat: 13, velvet: 13, lining: 13, antler: 14, bone: 14, tooth: 14, coal: 15, char: 15 };
const LOOK = { // for get(): albedo (art bible), roughness, metalness
  plain: [0x888888, 0.7, 0], wool: [0x6e2a26, 0.95, 0], knit: [0x6e2a26, 0.95, 0], cloth: [0x3a2a28, 0.92, 0], rag: [0x4a3f38, 0.95, 0], leather: [0x1d1714, 0.5, 0], boots: [0x1d1714, 0.5, 0],
  iron: [0x3a3e48, 0.45, 0.9], steel: [0x6d7687, 0.35, 0.95], gold: [0xb5853a, 0.38, 1], brass: [0xb5853a, 0.38, 1], fur: [0xd9d6cc, 1, 0], skin: [0xb98068, 0.55, 0], chainmail: [0x4a4f5a, 0.45, 0.9],
  wood: [0x2e2622, 0.8, 0], candy: [0xd9cfc0, 0.22, 0], ember: [0x15110f, 0.9, 0], burlap: [0x6b5638, 0.96, 0], sack: [0x6b5638, 0.96, 0], rope: [0x8a7350, 0.95, 0], hair: [0xcfcbc0, 0.8, 0], beard: [0xcfcbc0, 0.8, 0],
  coat: [0x9e1420, 0.92, 0], velvet: [0x9e1420, 0.92, 0], lining: [0x2a0c10, 0.95, 0], antler: [0x3a2c22, 0.75, 0], bone: [0x9a8a70, 0.7, 0], tooth: [0xb8a888, 0.35, 0], coal: [0x15110f, 0.85, 0], char: [0x15110f, 0.9, 0] };

// ---- shared state ---------------------------------------------------------------------------------------------------
const lin = hex => new THREE.Color(hex);
export const uniforms = {
  uBDetail: { value: null }, uBTime: { value: 0 },
  uBEmber: { value: 0 },     // the coal he ate: heat glowing through cracks, strongest at the chest
  uBSeams: { value: 0 },     // front seam of the coat lights up from the belly to the collar
  uBSnow: { value: 0.75 },   // snow lying on shoulders, hat, hem
  uBHit: { value: 0 },       // short flash when the blade lands
  uBHitAt: { value: new THREE.Vector4(0, 0, -5, 0) }, // where it landed (view space), w = 1 local, 0 everywhere
  uBFlush: { value: 0 },     // blood in his face when you have annoyed him
  uBTell: { value: new THREE.Vector4(1, 0.58, 0.16, 0) }, // before a blow his gold thread lights up: colour (gold = turn it aside, red = roll), w = strength
  uBDamage: { value: 0 },    // overall wear: soot, darker hem
  uBDissolve: { value: 0 },  // 0 solid .. 1 gone, from the feet up
  uBGold: { value: 0 },      // colour of the dissolving edge: 0 soot + ember, 1 snow + gold
  uBRim: { value: 0.6 },
  uBRimColor: { value: lin(0xbfd2ff) },
  uBFill: { value: 1.0 },    // soft light from the camera's side, so the coat reads red against the moon
  uBFillColor: { value: lin(0xb9b4cc) },
  uBMoon: { value: new THREE.Vector3(-0.45, 0.62, -0.64).normalize() },
  uBHeart: { value: new THREE.Vector3(0, 2.75, 0.15) },
};

// ---- shader ---------------------------------------------------------------------------------------------------------
const VERT_PARS = /* glsl */`
varying vec3 vBRest; varying vec3 vBRestN;
#ifdef B_UBER
  attribute vec4 aMat; varying vec3 vBMat; flat varying int vBPat;
#endif
#ifdef B_GLOW
  attribute float aGlow; varying float vBGlow;
#endif
#ifdef B_REST
  attribute vec3 restPosition; attribute vec3 restNormal;
#endif
#ifdef B_BURN
  attribute float burn; varying float vBBurn;
#endif
`;
const VERT_MAIN = /* glsl */`
#ifdef B_REST
  vBRest = restPosition; vBRestN = restNormal;
#else
  vBRest = position; vBRestN = normal;
#endif
#ifdef B_LOCAL
  vBRest = ( uBLocal * vec4( vBRest, 1.0 ) ).xyz;
#endif
#ifdef B_UBER
  vBMat = aMat.xyz; vBPat = int( aMat.w * 15.0 + 0.5 );
#endif
#ifdef B_GLOW
  vBGlow = aGlow;
#endif
#ifdef B_BURN
  vBBurn = burn;
#endif
`;
const FRAG_PARS = /* glsl */`
uniform highp sampler2DArray uBDetail;
uniform float uBTime, uBEmber, uBSeams, uBSnow, uBHit, uBDamage, uBDissolve, uBGold, uBRim;
uniform float uBFill, uBFlush; uniform vec4 uBHitAt, uBTell; uniform vec3 uBRimColor, uBFillColor, uBMoon, uBHeart;
varying vec3 vBRest; varying vec3 vBRestN;
#ifdef B_UBER
  varying vec3 vBMat; flat varying int vBPat;
#endif
#ifdef B_GLOW
  varying float vBGlow;
#endif
#ifdef B_BURN
  varying float vBBurn;
#endif
// per surface: tiles per metre, bump strength, roughness swing, light/dark swing
const vec4 B_PAR[16] = vec4[16](
  vec4( 2.2, 0.45, 0.10, 0.35 ), vec4( 3.4, 0.85, 0.00, 0.75 ), vec4( 4.4, 0.42, 0.30, 0.45 ), vec4( 2.0, 0.55, 0.30, 0.45 ),
  vec4( 3.0, 0.42, 0.26, 0.45 ), vec4( 2.4, 0.80, 0.00, 0.60 ), vec4( 8.5, 0.24, 0.22, 0.16 ), vec4( 3.0, 0.95, 0.15, 0.80 ),
  vec4( 1.6, 0.70, 0.12, 0.60 ), vec4( 1.6, 0.60, 0.40, 0.30 ), vec4( 1.1, 0.80, 0.00, 0.50 ), vec4( 2.5, 0.85, 0.00, 0.75 ),
  vec4( 2.6, 0.80, 0.10, 0.60 ), vec4( 1.7, 0.50, 0.00, 0.42 ), vec4( 2.6, 0.75, 0.20, 0.60 ), vec4( 1.5, 0.90, 0.20, 0.70 ) );
vec3 bTri( const in float layer, const in float s, const in vec3 p, const in vec3 w, out vec2 ha ) { // slope (bind space) + height, mask
  vec4 a = texture( uBDetail, vec3( p.zy * s, layer ) ), b = texture( uBDetail, vec3( p.xz * s, layer ) ), c = texture( uBDetail, vec3( p.xy * s, layer ) );
  ha = a.ba * w.x + b.ba * w.y + c.ba * w.z;
  const float o = 128.0 / 255.0;
  return 2.0 * vec3( ( b.r - o ) * w.y + ( c.r - o ) * w.z, ( a.g - o ) * w.x + ( c.g - o ) * w.z, ( a.r - o ) * w.x + ( b.g - o ) * w.y );
}
vec3 bBump( const in vec3 pos, const in vec3 N, const in vec3 slope ) { // tilt a view-space normal by a bind-space slope
  vec3 sx = dFdx( pos ), sy = dFdy( pos ), qx = dFdx( vBRest ), qy = dFdy( vBRest );
  vec3 r1 = cross( sy, N ), r2 = cross( N, sx ); float d = dot( sx, r1 );
  vec3 g = sign( d ) * ( dot( slope, qx ) * r1 + dot( slope, qy ) * r2 );
  return normalize( max( abs( d ), 1e-12 ) * N - g );
}
vec3 bFire( const in float k ) { return mix( vec3( 1.0, 0.10, 0.012 ), vec3( 1.0, 0.62, 0.22 ), k * k ) * k * ( 1.0 + 5.0 * k ); }
// gold thread. Returns mask in w, slope in xyz
vec4 bThread( const in vec2 uv, const in vec2 gx, const in vec2 gy, const in vec3 T, const in vec3 U ) { vec4 t = textureGrad( uBDetail, vec3( uv, 17.0 ), gx, gy ); return vec4( ( T * ( t.r - 128.0 / 255.0 ) + U * ( t.g - 128.0 / 255.0 ) ) * 2.0, t.a ); }
vec3 bWrapTint = vec3( 0.0 ), bNg = vec3( 0.0, 0.0, 1.0 ); float bWrap = 0.0; // bNg: the real surface, before any bump
`;
// before colour: everything about the surface itself
const FRAG_ALBEDO = /* glsl */`
  vec3 bN0 = normalize( vBRestN ), bW = pow( abs( bN0 ), vec3( 5.0 ) ); bW /= ( bW.x + bW.y + bW.z );
  #ifdef B_UBER
    int bPat = vBPat; float bRough = vBMat.x, bMetal = vBMat.y, bAO = vBMat.z;
  #else
    const int bPat = B_PAT; float bRough = roughness, bMetal = metalness, bAO = 1.0;
  #endif
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
    diffuseColor.rgb *= vColor.rgb;
    #ifdef B_ALPHA_AO
      bAO *= vColor.a;
    #endif
  #endif
  bAO = 0.30 + 0.70 * bAO; // the chest under beard and mantle must stay readable
  vec4 bPar = B_PAR[ bPat ]; vec2 bD, bM; vec3 bSlope = bTri( float( bPat ), bPar.x, vBRest, bW, bD ) * bPar.y;
  // the metre-scale story (grime, fading, damp): soft enough for ONE slanted projection instead of three; slope by the chain rule
  vec4 bMt = texture( uBDetail, vec3( vBRest.x * 0.40 + vBRest.z * 0.23, vBRest.y * 0.40 - vBRest.z * 0.17, 16.0 ) ); bM = bMt.ba;
  vec2 bMs = 2.0 * ( bMt.rg - 128.0 / 255.0 ); vec3 bBig = vec3( bMs.x, bMs.y, bMs.x * 0.58 - bMs.y * 0.42 );
  float bGrime = smoothstep( 0.44, 0.66, bM.y ), bLight = smoothstep( 0.30, 0.70, bM.x );
  vec3 bEmit = vec3( 0.0 ); float bSheen = 0.0, bKeepSnow = 1.0;
  // --- gone? ---
  float bGone = 1.0;
  if ( uBDissolve > 0.0 ) { // flakes let go one by one just above the edge, the edge itself burns (soot) or shines (gold)
    float n = bM.x * 0.40 + ( bM.y - 0.5 ) * 0.22, up = vBRest.y * 0.168; bGone = up + n - uBDissolve * 1.46 + 0.04;
    float flake = bGone + ( bD.x - 0.5 ) * 0.10 * smoothstep( 0.20, 0.0, bGone ); if ( flake < 0.0 ) discard;
    float e = 1.0 - smoothstep( 0.0, 0.034, flake ), w = 1.0 - smoothstep( 0.02, 0.15, flake );
    bEmit += e * e * mix( bFire( 0.40 + 0.6 * e ), vec3( 1.0, 0.62, 0.24 ) * 3.6, uBGold ) + w * w * mix( vec3( 0.20, 0.018, 0.002 ), vec3( 0.16, 0.085, 0.024 ), uBGold );
    diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.010 ), diffuseColor.rgb * 0.45 + vec3( 0.20, 0.22, 0.27 ), uBGold ), w );
  }
  #ifdef B_BURN
    float bB = vBBurn + ( bD.x - 0.5 ) * 0.16 + ( bM.x - 0.5 ) * 0.5 * step( 0.001, vBBurn );
    if ( bB > 1.0 ) discard;
    float bBe = smoothstep( 0.86, 1.0, bB ); diffuseColor.rgb *= 1.0 - 0.93 * smoothstep( 0.45, 0.88, bB ); bEmit += bFire( bBe ) * ( 0.7 + 0.3 * sin( uBTime * 7.0 + vBRest.x * 19.0 + vBRest.y * 11.0 ) );
  #endif
  // --- the surfaces ---
  float bTone = mix( 1.0, ( 0.45 + 1.1 * bD.x ), bPar.w );
  #ifdef B_LINING
    if ( ! gl_FrontFacing ) { diffuseColor.rgb = vec3( 0.0232, 0.0037, 0.0052 ) * ( 0.7 + 0.6 * bD.x ); bRough = 0.95; bAO *= 0.8; } else // the inside of the coat: dark, plain
  #endif
  if ( bPat == 13 ) { // velvet : big faded and damp areas, crushed pile, near-black folds; the light lives at the edges
    diffuseColor.rgb *= bTone * mix( 0.62, 1.12, bLight ) * mix( 1.0, 0.66, bGrime * 0.8 );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.80, 1.5, 1.7 ), 0.35 * smoothstep( 0.45, 0.8, bD.y ) );
    bSheen = 1.0; bRough = 0.94;
    #ifdef B_EMBROIDERY
    {
      vec4 th = vec4( 0.0 ); float ground = 0.0, ang = atan( vBRest.x, vBRest.z ), R = max( length( vBRest.xz ), 0.05 ); vec3 T = vec3( vBRest.z, 0.0, -vBRest.x ) / R;
      float v = ( vBRest.y - B_HEM.x ) / ( B_HEM.y - B_HEM.x ); // band above the hem, all the way round
      vec3 gu = dFdx( vBRest ), gv = dFdy( vBRest ); // slopes by hand: the angle jumps at the middle of his back, and branches have no reliable ones
      if ( v > 0.0 && v < 1.0 ) { float hk = B_HEM.z / ( 6.2831853 * R ), vk = 1.0 / ( B_HEM.y - B_HEM.x ); th = bThread( vec2( ang * B_HEM.z / 6.2831853, v ), vec2( dot( gu, T ) * hk, gu.y * vk ), vec2( dot( gv, T ) * hk, gv.y * vk ), T, vec3( 0.0, 1.0, 0.0 ) ); ground = 1.0; }
      float ax = abs( vBRest.x ), f = ( ax - B_FRONT.x ) / ( B_FRONT.y - B_FRONT.x ); // optional: two bands down the front opening
      if ( B_FRONT.y > B_FRONT.x && vBRest.z > 0.0 && f > 0.0 && f < 1.0 && vBRest.y > B_HEM.y && vBRest.y < B_FRONT.z && abs( bN0.y ) < 0.75 ) { float fk = sign( vBRest.x ) / ( B_FRONT.y - B_FRONT.x ); th = bThread( vec2( vBRest.y * B_FRONT.w, f ), vec2( gu.y * B_FRONT.w, gu.x * fk ), vec2( gv.y * B_FRONT.w, gv.x * fk ), vec3( 0.0, 1.0, 0.0 ), vec3( sign( vBRest.x ), 0.0, 0.0 ) ); ground = 1.0; }
      float worn = 1.0 - 0.75 * smoothstep( 0.52, 0.70, bM.y + ( bD.y - 0.5 ) * 0.35 ); th.w *= worn;
      diffuseColor.rgb *= 1.0 - 0.45 * ground;
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.462, 0.235, 0.042 ) * ( 0.55 + 0.75 * bD.x ), th.w ); bMetal = mix( bMetal, 0.92, th.w ); bRough = mix( bRough, 0.40 + 0.2 * bGrime, th.w );
      bSlope = bSlope * ( 1.0 - th.w ) + th.xyz * 1.25; bSheen *= 1.0 - th.w;
      bEmit += uBTell.rgb * ( uBTell.w * ( th.w * ( 0.7 + bD.x ) * 2.4 + ground * 0.05 ) );
    }
    #endif
  } else if ( bPat == 6 ) { // old skin
    float lum = dot( diffuseColor.rgb, vec3( 0.30, 0.55, 0.15 ) ), flush = smoothstep( 1.9, 3.6, diffuseColor.r / max( diffuseColor.g, 0.01 ) * ( 1.0 + 0.35 * uBFlush ) ); // sculpted colour says where the blood sits: nose, cheeks, ears
    diffuseColor.rgb = mix( diffuseColor.rgb, lum * vec3( 1.62, 1.06, 0.82 ), 0.55 - 0.22 * flush ) * 1.22; // the rest is tired and pale
    vec2 vn = texture( uBDetail, vec3( vBRest.xy * 2.6 + vBRest.z * 0.7, 6.0 ) ).ba; float vein = vn.y * vn.y * ( 0.25 + 0.75 * flush );
    diffuseColor.rgb *= bTone * mix( 0.86, 1.06, bLight ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.30, 0.035, 0.040 ), min( 0.42 * vein * ( 1.0 + 1.4 * uBFlush ), 0.8 ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.70, 0.72, 0.86 ), 0.40 * bGrime + 0.45 * ( 1.0 - smoothstep( 0.25, 0.85, bAO ) ) ); // liver spots, bruised hollows
    bWrap = 0.55; bWrapTint = vec3( 1.0, 0.40, 0.26 ); bRough = clamp( bRough + ( 0.5 - bD.x ) * bPar.z, 0.34, 1.0 ); bKeepSnow = 0.22;
  } else if ( bPat == 3 || bPat == 7 ) { // iron: dark hollows, bare bright high spots, rust and frost
    float hi = smoothstep( 0.42, 0.72, bD.x ); diffuseColor.rgb *= mix( 0.55, 1.45, hi ) * mix( 1.0, 0.7, bGrime );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13, 0.042, 0.018 ), 0.55 * smoothstep( 0.55, 0.75, bD.y ) ); bMetal *= 1.0 - 0.55 * smoothstep( 0.55, 0.75, bD.y );
    bRough = clamp( bRough + ( 0.5 - hi ) * bPar.z + 0.2 * smoothstep( 0.55, 0.75, bD.y ), 0.18, 1.0 );
  } else if ( bPat == 4 ) { // old gold: tarnish in the hollows
    float t = smoothstep( 0.40, 0.62, bD.y + ( 1.0 - bAO ) * 0.5 ); diffuseColor.rgb *= mix( vec3( 1.15 ), vec3( 0.26, 0.22, 0.20 ), t * 0.8 ) * bTone; bRough = clamp( bRough + t * bPar.z, 0.2, 1.0 );
  } else if ( bPat == 2 ) { // leather: scuffed ridges, oiled hollows
    float scuff = smoothstep( 0.50, 0.72, bD.y ) * smoothstep( 0.45, 0.8, bD.x ); diffuseColor.rgb *= bTone * mix( 0.8, 1.25, bLight ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.105, 0.066, 0.043 ), 0.75 * scuff );
    bRough = clamp( bRough + scuff * bPar.z - 0.10 * ( 1.0 - bGrime ), 0.24, 1.0 );
  } else if ( bPat == 11 ) { // sackcloth: stains, soot, dust
    diffuseColor.rgb *= bTone * mix( 0.62, 1.18, bLight ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.42, 0.36, 0.34 ), 0.8 * smoothstep( 0.48, 0.68, bD.y ) ); bSheen = 0.25;
  } else if ( bPat == 9 ) { // enamel chipped to iron
    diffuseColor.rgb = mix( diffuseColor.rgb * mix( 0.8, 1.05, bLight ), vec3( 0.042, 0.045, 0.055 ), bD.y ); bMetal = mix( bMetal, 0.85, bD.y ); bRough = mix( bRough, 0.55, bD.y );
  } else if ( bPat == 15 || bPat == 10 ) { // coal: ash on the high faces, fire between them
    float hot = bD.y * bD.y; diffuseColor.rgb *= bTone; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.16, 0.15, 0.145 ), 0.55 * smoothstep( 0.72, 0.98, bD.x ) * bLight );
    float br = 0.62 + 0.38 * sin( uBTime * 1.7 + bM.x * 14.0 ); bEmit += bFire( clamp( hot * ( 0.35 + 0.9 * bM.y ), 0.0, 1.0 ) ) * br * smoothstep( 0.02, 0.5, uBEmber ); bKeepSnow = 0.0;
  } else { diffuseColor.rgb *= bTone * mix( 0.78, 1.12, bLight ) * mix( 1.0, 0.72, bGrime ); bRough = clamp( bRough + ( 0.5 - bD.x ) * bPar.z, 0.2, 1.0 ); if ( bPat == 1 || bPat == 5 || bPat == 12 ) { bWrap = 0.40; bWrapTint = vec3( 0.8 ); bSheen = 0.35; } }
  // --- soot creeping up from the hem and out from the heart as he is worn down ---
  float bSoot = uBDamage * smoothstep( 0.35, 0.75, bM.y + 0.45 * smoothstep( 1.6, 0.2, vBRest.y ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.0075, 0.0055, 0.0048 ), 0.72 * bSoot ); bMetal *= 1.0 - 0.5 * bSoot;
  // --- the coal inside him ---
  if ( uBEmber + uBSeams > 0.001 ) {
    vec2 c; vec3 cs = bTri( 10.0, 0.62, vBRest + vec3( 3.7, 1.3, 9.1 ), bW, c ); vec3 q = ( vBRest - uBHeart ) * vec3( 0.95, 0.80, 0.9 ); float d = length( q );
    bool hairy = bPat == 5 || bPat == 12, hard = bPat == 3 || bPat == 4 || bPat == 9;
    float core = smoothstep( 1.95, 0.15, d ), patchy = smoothstep( 0.40, 0.62, bM.x + core * 0.24 ); float heat = uBEmber * mix( 0.10, 1.0, core * core ) * patchy * ( hairy ? 0.0 : hard ? 0.25 : bPat == 2 ? 0.6 : 1.0 );
    float th = 1.0 - 0.40 * heat, k = smoothstep( th, 1.0 + 0.10 * ( 1.0 - heat ), c.y ) * smoothstep( 0.02, 0.10, heat );
    float beat = 0.72 + 0.30 * sin( uBTime * 2.6 - d * 3.4 ) + 0.12 * sin( uBTime * 11.0 + bM.x * 40.0 );
    float seam = exp( - abs( vBRest.x + ( bD.x - 0.5 ) * 0.03 ) * 26.0 ) * step( 0.0, vBRest.z ) * smoothstep( -0.12, 0.10, mix( 1.55, 3.85, uBSeams ) - vBRest.y ) * smoothstep( 1.80, 2.05, vBRest.y ) * smoothstep( 3.62, 3.42, vBRest.y ) * step( 0.001, uBSeams ) * ( hairy || hard ? 0.10 : 0.55 + 0.45 * uBSeams );
    float g = clamp( max( k, seam * 0.9 ) * beat, 0.0, 1.0 );
    float burnt = smoothstep( th - 0.42, th - 0.02, c.y ) * smoothstep( 0.02, 0.25, heat ); // charred cloth beside every crack
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.0085, 0.0065, 0.0055 ), 0.94 * burnt ); bSlope += cs * 0.8 * heat; bSheen *= 1.0 - burnt;
    bEmit += bFire( g ) * 1.1 + vec3( 0.42, 0.030, 0.002 ) * heat * burnt * 0.20 * beat;
    if ( hairy ) { float deep = uBEmber * core * smoothstep( 0.55, 0.20, bD.x ); bEmit += vec3( 0.9, 0.11, 0.012 ) * deep * 0.55 * beat; diffuseColor.rgb *= 1.0 - 0.55 * uBEmber * core * smoothstep( 0.4, 0.7, bM.y ); }
    bKeepSnow *= 1.0 - 0.95 * smoothstep( 0.0, 0.5, uBEmber + uBSeams );
  }
  #ifdef B_GLOW
    bEmit += bFire( vBGlow );
  #endif
  #define vColor vec4( 1.0 )
  #include <color_fragment>
  #undef vColor
`;
const FRAG_NORMAL = /* glsl */`
  #include <normal_fragment_begin>
  bNg = nonPerturbedNormal; normal = bBump( - vViewPosition, normal, bSlope + bBig * 0.35 );
  {
    vec3 bV = normalize( vViewPosition ), bNw = inverseTransformDirection( normal, viewMatrix ); float nv = saturate( dot( normal, bV ) ), fr = 1.0 - nv;
    // velvet: dark facing you, lit pile at grazing angles
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * ( 0.68 + 2.2 * fr * fr ) + vec3( 0.105, 0.012, 0.016 ) * fr * fr * fr * dot( diffuseColor.rgb, vec3( 3.0 ) ), bSheen );
    // snow lies where he is flat in both poses, and cakes the hem
    vec3 bNg0 = inverseTransformDirection( nonPerturbedNormal, viewMatrix ); // the surface itself, not its weave: snow does not know about threads
    vec2 cr = texture( uBDetail, vec3( vBRest.xz * 2.7 + vBRest.yy * vec2( 1.1, -0.8 ), 16.0 ) ).ab - 0.5; float crumb = cr.x, crumb2 = cr.y;
    float lie = 0.55 * bN0.y + 0.45 * bNg0.y + ( bM.x - 0.5 ) * 0.30 + crumb * 0.85 + crumb2 * 0.45; float sn = smoothstep( 0.68, 0.80, lie );
    sn = max( sn, 0.85 * smoothstep( 0.50, 0.02, vBRest.y - ( bM.y - 0.5 ) * 1.3 ) * smoothstep( 0.44, 0.60, bM.x + crumb * 0.5 + crumb2 * 0.3 ) );
    sn *= uBSnow * bKeepSnow * ( 1.0 - smoothstep( 0.0, 0.2, uBDissolve ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.40, 0.48, 0.63 ) * ( 0.86 + 0.5 * crumb2 + 0.3 * crumb ), sn ); roughnessFactor = mix( roughnessFactor, 0.95, sn ); metalnessFactor *= 1.0 - sn; normal = normalize( mix( normal, nonPerturbedNormal, sn * 0.9 ) );
    // moon rim, so he always stands off the dark behind him
    float rim = fr * fr * fr * uBRim * ( 0.30 + 0.70 * saturate( dot( bNw, uBMoon ) * 0.6 + 0.5 ) ) * bAO;
    bEmit += rim * uBRimColor * ( diffuseColor.rgb * 1.3 + 0.045 );
    // fill from above the camera's left shoulder: soft, shadowless, dies in the hollows
    const vec3 bL = vec3( -0.40, 0.38, 0.835 ); float fl = dot( normal, bL ) * 0.5 + 0.5, nh = saturate( dot( normal, normalize( bL + bV ) ) );
    bEmit += diffuseColor.rgb * ( 1.0 - 0.6 * metalnessFactor ) * uBFillColor * ( uBFill * fl * fl * ( 0.50 + 0.50 * bAO ) * 0.62 );
    bEmit += mix( vec3( 0.045 ), diffuseColor.rgb * 1.5, metalnessFactor ) * uBFillColor * ( uBFill * bAO * pow( nh, mix( 90.0, 5.0, sqrt( roughnessFactor ) ) ) * mix( 1.5, 0.35, roughnessFactor ) ); // studs, buckles, wet leather, gold thread
    if ( uBHit > 0.0 ) { // the blow lights up where it lands and runs outwards through the cloth
      float hd = distance( - vViewPosition, uBHitAt.xyz ), ring = ( hd - ( 1.0 - uBHit ) * 1.9 ) * 5.0; float near = mix( 1.0, exp( - hd * hd * 5.0 ) * 1.6 + exp( - ring * ring ) * 0.55, uBHitAt.w );
      bEmit += uBHit * near * vec3( 1.0, 0.78, 0.58 ) * ( 0.10 + 1.5 * fr * fr + 0.5 * diffuseColor.rgb );
    }
  }
`;
const FRAG_LIGHT = /* glsl */`
#include <lights_physical_pars_fragment>
void RE_Direct_Boss( const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 Nc, const in PhysicalMaterial m, inout ReflectedLight r ) {
  // where the real surface already turns away from the light, a bump must not catch it again (its shadow is striped there)
  float gl = dot( bNg, l.direction ), g = smoothstep( -0.02, 0.24, gl ); IncidentLight q = l; q.color *= g;
  RE_Direct_Physical( q, P, N, V, Nc, m, r );
  if ( bWrap > 0.0 ) { float nl = dot( N, l.direction ), moon = step( 0.999, dot( l.direction, ( viewMatrix * vec4( uBMoon, 0.0 ) ).xyz ) );
    r.directDiffuse += l.color * mix( 1.0, g, moon ) * bWrapTint * BRDF_Lambert( m.diffuseContribution ) * max( saturate( ( nl + bWrap ) / ( 1.0 + bWrap ) ) - saturate( nl ) * g, 0.0 ) * 0.8; }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Boss
`;
const FRAG_AO = /* glsl */`
  #include <aomap_fragment>
  { float ao = bAO * ( 0.72 + 0.28 * smoothstep( 0.1, 0.55, bD.x ) ); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao; reflectedLight.directDiffuse *= 0.55 + 0.45 * ao; reflectedLight.directSpecular = min( reflectedLight.directSpecular * ( 0.3 + 0.7 * ao ), vec3( bPat == 6 ? 0.6 : 2.2 ) ); } // no sparkling single pixels
`;

// A fire at arm's length must not bleach him: squeeze by the BRIGHTEST channel, so orange stays orange and the weave stays visible.
const FRAG_SHOULDER = /* glsl */`
  { vec3 bR = max( outgoingLight - totalEmissiveRadiance, vec3( 0.0 ) ); float bMx = max( bR.r, max( bR.g, bR.b ) ) - 0.5, bTop = mix( 0.55, 1.9, metalnessFactor );
    if ( bMx > 0.0 ) outgoingLight = totalEmissiveRadiance + bR * ( ( 0.5 + bMx / ( 1.0 + bMx / bTop ) ) / ( bMx + 0.5 ) ); }
  #include <opaque_fragment>
`;

// The surfaces themselves are computed in a worker from the moment this file is imported; init() waits for them.
const baking = globalThis.process?.versions?.node ? Promise.resolve(null) : offload(new URL('./detail.js', import.meta.url), 'buildDetail');
let detailTex = null, baked = false;
function filled() { return baking.then(d => { const t = detail(); if (d && !baked) { baked = true; t.image.data = d; t.needsUpdate = true; } return t; }); }
function detail() {
  if (detailTex) return detailTex;
  const t = new THREE.DataArrayTexture(new Uint8Array(SIZE * SIZE * 4 * LAYERS), SIZE, SIZE, LAYERS);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  uniforms.uBDetail.value = detailTex = t; return t;
}

/**
 * Give a MeshStandard/PhysicalMaterial the boss look. Standard chunk names stay in the source, and everything here happens
 * BEFORE them, so a later onBeforeCompile (cuts, tears) that extends <color_fragment>, <roughnessmap_fragment>,
 * <normal_fragment_maps> or <emissivemap_fragment> gets the last word.
 * opts: pattern (name/id) or uber:true, rest, burn, glow, alphaAO, lining (with DoubleSide: back faces are the coat's inside), embroidery, hem:[y0,y1,repeats], front:[x0,x1,yTop,repeatsPerMetre], local:Matrix4
 */
export function patch(mat, o = {}) {
  detail();
  const d = mat.defines = { ...(mat.defines || {}) };
  if (o.uber) d.B_UBER = 1; else d.B_PAT = typeof o.pattern === 'number' ? o.pattern : (PATTERN[o.pattern] ?? 0);
  if (o.rest) d.B_REST = 1; if (o.burn) d.B_BURN = 1; if (o.glow) d.B_GLOW = 1; if (o.alphaAO) d.B_ALPHA_AO = 1; if (o.lining) d.B_LINING = 1; if (o.local) d.B_LOCAL = 1;
  if (o.embroidery) { const f = n => Number(n).toFixed(4), h = o.hem || [0.62, 1.0, 14], q = o.front || [0, 0, 0, 0]; d.B_EMBROIDERY = 1; d.B_HEM = `vec3( ${h.map(f).join(', ')} )`; d.B_FRONT = `vec4( ${q.map(f).join(', ')} )`; }
  const prev = mat.onBeforeCompile, local = o.local ? { value: o.local } : null;
  mat.onBeforeCompile = function (s, r) {
    if (prev) prev.call(this, s, r);
    for (const k in uniforms) s.uniforms[k] = uniforms[k];
    if (local) s.uniforms.uBLocal = local;
    const rep = (src, a, b) => src.includes(a) ? src.replace(a, () => b) : (console.warn('boss material: chunk missing', a), src);
    let v = s.vertexShader, f = s.fragmentShader;
    v = rep(v, '#include <common>', '#include <common>\n' + (local ? 'uniform mat4 uBLocal;\n' : '') + VERT_PARS); v = rep(v, '#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
    f = rep(f, '#include <common>', '#include <common>\n' + FRAG_PARS); f = rep(f, '#include <color_fragment>', FRAG_ALBEDO);
    f = rep(f, '#include <roughnessmap_fragment>', '#define roughness bRough\n#include <roughnessmap_fragment>\n#undef roughness');
    f = rep(f, '#include <metalnessmap_fragment>', '#define metalness bMetal\n#include <metalnessmap_fragment>\n#undef metalness');
    f = rep(f, '#include <normal_fragment_begin>', FRAG_NORMAL); f = rep(f, '#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n  totalEmissiveRadiance += bEmit;');
    f = rep(f, '#include <lights_physical_pars_fragment>', FRAG_LIGHT); f = rep(f, '#include <aomap_fragment>', FRAG_AO); f = rep(f, '#include <opaque_fragment>', FRAG_SHOULDER);
    s.vertexShader = v; s.fragmentShader = f;
  };
  const key = 'boss:' + Object.keys(d).map(k => k + '=' + d[k]).join(';'), pk = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () { return key + (prev && pk ? pk.call(this) : ''); };
  return mat;
}

const cache = new Map();
/** One surface by name: coat lining leather boots iron gold skin cloth burlap rope candy antler bone tooth coal rag wood chainmail ... */
export function get(name, o = {}) {
  const key = name + JSON.stringify(o); if (cache.has(key)) return cache.get(key);
  const [c, r, m] = LOOK[name] || LOOK.plain;
  const mat = new THREE.MeshStandardMaterial({ color: o.color ?? (o.vertexColors === 'full' ? 0xffffff : c), roughness: o.roughness ?? r, metalness: o.metalness ?? m, side: o.side ?? THREE.FrontSide, vertexColors: !!o.vertexColors });
  mat.name = 'boss_' + name; patch(mat, { pattern: name, ...o }); cache.set(key, mat); return mat;
}
/** The merged-body material: reads `color` and `aMat` from the geometry. */
export function uber(o = {}) {
  const key = 'uber' + JSON.stringify(o); if (cache.has(key)) return cache.get(key);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, vertexColors: true, side: o.side ?? THREE.FrontSide });
  mat.name = 'boss_uber'; patch(mat, { uber: true, glow: true, embroidery: true, ...o }); cache.set(key, mat); return mat;
}

/** Shadow material that falls apart together with him: mesh.customDepthMaterial = M.depth()  ({ rest:true } for meshes with restPosition) */
export function depth(o = {}) {
  const key = 'depth' + (o.rest ? 'R' : '') + (o.side ?? ''); if (cache.has(key)) return cache.get(key);
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: o.side ?? THREE.FrontSide }); mat.name = 'boss_' + key;
  mat.onBeforeCompile = s => {
    s.uniforms.uBDissolve = uniforms.uBDissolve;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vBRest;${o.rest ? '\nattribute vec3 restPosition;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvBRest = ${o.rest ? 'restPosition' : 'position'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBRest; uniform float uBDissolve;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if ( uBDissolve > 0.0 && vBRest.y * 0.168 + 0.24 + 0.10 * sin( vBRest.x * 9.0 ) * sin( vBRest.z * 11.0 + vBRest.y * 7.0 ) - uBDissolve * 1.46 < 0.0 ) discard;');
  };
  mat.customProgramCacheKey = () => 'boss' + key; cache.set(key, mat); return mat;
}

const NAMES = { ember: 'uBEmber', seams: 'uBSeams', snow: 'uBSnow', hit: 'uBHit', damage: 'uBDamage', dissolve: 'uBDissolve', gold: 'uBGold', rim: 'uBRim', fill: 'uBFill', flush: 'uBFlush' };
export function set(s) { for (const k in s) { const u = NAMES[k]; if (u) uniforms[u].value = s[k]; } }

const _v = new THREE.Vector3();
let api = null;
export function bossMaterials(G) {
  if (api) return api;
  detail();
  let tellT = 9, tellFor = 0.4; // seconds since his last warning, and how long until that blow lands
  let on = false, phase = 1, ember = 0, seams = 0, flare = 0, held = null, anger = 0, scene = null; const at = new THREE.Vector3(0, 2.4, 0); let local = 0;
  const listen = () => {
      G.bus.on('boss:hurt', e => { if (e?.dmg !== 0) api.hit(e?.crit ? 1 : e?.heavy ? 0.9 : 0.6, e?.point || e?.pos); });
      G.bus.on('list:entry', e => { anger = e?.good ? Math.max(0, anger - 0.35) : Math.min(1, anger + 0.4); });
      G.bus.on('boss:phase', e => { phase = e?.n ?? 2; scene = null; });
      G.bus.on('kill:face', () => { held = null; flare = 0; scene = { seams: 0, ember: 0, rate: 1.8 }; }); // his fire goes out: only an old man is left
      G.bus.on('boss:tell', e => { if (e?.at === 'air') return; tellT = 0; tellFor = Math.min(1.1, Math.max(0.28, e?.lead || 0.36)); const t = uniforms.uBTell.value; if (e?.kind === 'red') t.set(1, 0.045, 0.02, 0); else t.set(1, 0.58, 0.16, 0); });
      // the scene in which he eats the coal: it goes down, lies glowing in his belly, then climbs the seam of the coat
      G.bus.on('p2:eat', () => { if (phase < 2) scene = { seams: 0.12, ember: 0.10, rate: 0.9 }; });
      G.bus.on('p2:ignite', () => { if (phase < 2) scene = { seams: 1, ember: 0.75, rate: 2.4 }; });
      G.bus.on('boss:move', e => { if (phase > 1 && (e?.windup ?? 0) > 0.7) api.flare(0.8); });
  };
  api = {
    get body() { return uber(); }, uber, get, patch, depth, uniforms, PATTERN,
    /** set({ember, seams, snow, hit, damage, dissolve, gold, rim}); ember/seams given here win over the automatic fire until release() */
    set(s) { set(s); if ('ember' in s || 'seams' in s) { held = held || {}; if ('ember' in s) held.ember = ember = s.ember; if ('seams' in s) held.seams = seams = s.seams; } },
    release() { held = null; },
    hit(k = 1, pos) { uniforms.uBHit.value = Math.max(uniforms.uBHit.value, k); local = pos && Number.isFinite(pos.x) ? 1 : 0; if (local) at.set(pos.x, pos.y, pos.z); },
    flare(k = 1) { flare = Math.max(flare, k); },      // the coal blazes up (heavy windups in phase 2)
    ready: null,
    async init() {
      if (!on && G?.bus) { on = true; listen(); }
      await api.ready;
    },
    update(dt) {
      uniforms.uBTime.value += dt; const h = uniforms.uBHit; if (h.value > 0) h.value = Math.max(0, h.value - dt * 6 * (0.25 + h.value));
      if (h.value > 0 && G?.camera) { const v = _v.copy(at).applyMatrix4(G.camera.matrixWorldInverse); uniforms.uBHitAt.value.set(v.x, v.y, v.z, local); }
      anger = Math.max(0, anger - dt * 0.045); uniforms.uBFlush.value += (anger - uniforms.uBFlush.value) * Math.min(1, dt * 2);
      flare = Math.max(0, flare - dt * 1.1);
      if (tellT < 9) { // up at once, a little brighter towards the blow, gone right after it
        tellT += dt; const left = tellFor - tellT; uniforms.uBTell.value.w = left > 0 ? Math.min(1, tellT / 0.07) * (1 - 0.35 * left / tellFor) : Math.max(0, 1 + left * 7); if (left < -0.15) { tellT = 9; uniforms.uBTell.value.w = 0; }
      }
      if (scene && !held) { const k = Math.min(1, dt * scene.rate); ember += (scene.ember - ember) * k; seams += (scene.seams - seams) * k; }
      else if (phase > 1 && !held) { // the fire grows as his strength goes
        const b = G?.boss, left = b && b.maxHp ? Math.max(0, b.hp / b.maxHp) : 0.5, want = Math.min(1, 0.58 + 0.55 * (0.5 - left)) ;
        ember += (want - ember) * Math.min(1, dt * 1.2); seams += (0.75 - seams) * Math.min(1, dt);
      }
      uniforms.uBEmber.value = Math.min(1.15, ember + flare * 0.3 * (ember > 0.01 ? 1 : 0)); uniforms.uBSeams.value = seams;
    },
    reset() { tellT = 9; uniforms.uBTell.value.w = 0; phase = 1; ember = seams = flare = anger = 0; held = scene = null; set({ ember: 0, seams: 0, snow: 0.75, hit: 0, damage: 0, dissolve: 0, gold: 0 }); },
  };
  api.ready = filled();
  return api;
}
export const createBossMaterials = bossMaterials;
export default bossMaterials;
