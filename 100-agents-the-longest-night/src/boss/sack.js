// @module key=sack order=45
// The sack. Everyone he ever beat is still in it, and they know you are out here. Owner: sack.
//
//   READ   G.sack.center (Vector3, the heavy part), .radius, .speed, .grounded, .mouthPos, .mouthDir, .torn, .object
//   DO     .setTorn(0..1) four rips open one after another   .setOpen(0..1) the mouth   .hit(worldPoint, 0..1)   .setFear(0..1, seconds)
//          .setGlow(0..1) ember light inside   .struggle(0..1, dir?) somebody kicks   .swallow()   .spit()   .drive(worldPos|null, 0..1)
//          .setDown(true|false) he puts it down in the snow beside him / takes it up again
//          .release() his hand lets go   .burst() it opens and everybody goes home
//   BUS    sack:impact {pos, speed}   sack:drag {pos, speed}   sack:jingle {pos, level}   sack:cry {pos, level}   sack:spill {pos, dir}   sack:burst {pos}
//
// How it moves: one heavy ball on a cloth neck, plus a loose belly that sloshes behind it. Five bones are laid along that
// line, the skin is bent on the GPU, and up to eight reliefs (hands, faces, a helm) press through the cloth from inside.
import * as THREE from 'three';
import { uniforms as BOSS } from './materials.js';
import { quality as Q } from '../quality.js';
import { TAU, BELLY_R, REST_L, BONE_Y, BELL_BONE, BELL_AT, BELL_PIVOT, buildGeometry, buildReliefs, buildWeave, SackPaint } from './sack_shape.js';

const N_PRESS = 8, N_RIP = 4, N_BONE = BONE_Y.length + 3;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const ease = (t) => t * t * (3 - 2 * t);
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const rnd = Math.random;

// ---------------------------------------------------------------- shader

const COMMON = /* glsl */`
uniform vec4 uPA[${N_PRESS}]; uniform vec4 uPB[${N_PRESS}]; uniform highp sampler2D uReliefs;
uniform float uSkTime, uOpen, uFull, uSag, uFear, uFloor, uFlat; uniform vec4 uHitA; uniform vec3 uBelly;
varying vec4 vSk; varying float vSkR;
// x = how far the cloth is pushed out (m), y = how close something is behind it (0..1)
vec2 skPress( vec2 uv, float rad ) {
  vec2 o = vec2( 0.0 );
  for ( int i = 0; i < ${N_PRESS}; i ++ ) {
    vec4 a = uPA[ i ]; if ( a.z < 0.004 ) continue;
    vec4 b = uPB[ i ];
    vec2 d = uv - a.xy; d.x -= floor( d.x + 0.5 ); d *= vec2( 6.2832 * rad, 3.3 );
    vec2 q = vec2( b.x * d.x + b.y * d.y, - b.y * d.x + b.x * d.y ) * b.z;
    float r2 = dot( q, q ); if ( r2 > 6.0 ) continue;
    float tent = exp( - r2 * 1.05 ), s = 0.0;
    if ( abs( q.x ) < 0.99 && abs( q.y ) < 0.99 ) s = textureLod( uReliefs, ( vec2( mod( a.w, 4.0 ), floor( a.w * 0.25 ) ) + q * 0.5 + 0.5 ) * vec2( 0.25, 0.5 ), 0.0 ).r;
    float h = a.z * b.w * ( tent * 0.62 + s * 0.85 );
    o.x = max( o.x, h ) + 0.2 * min( o.x, h );
    o.y = max( o.y, s * a.z );
  }
  return o;
}
float skRipple( vec2 uv, float rad ) {
  if ( uHitA.w < 0.01 ) return 0.0;
  vec2 d = uv - uHitA.xy; d.x -= floor( d.x + 0.5 ); d *= vec2( 6.2832 * rad, 3.3 );
  float r = length( d );
  return uHitA.w * exp( - uHitA.z * 5.0 - r * 1.7 ) * ( sin( r * 10.0 - uHitA.z * 26.0 ) * 0.055 - 0.13 * exp( - r * r * 9.0 - uHitA.z * 9.0 ) );
}`;

const VERT_PARS = `attribute vec3 aOD; attribute vec3 aON; attribute vec2 aSk;\n${COMMON}`;

const VERT_BEGIN = /* glsl */`
vec3 transformed = position + uOpen * aOD;
vSk = vec4( uv, aSk ); vSkR = 0.5;
if ( aSk.x < 0.5 ) {
  vec3 skN = normalize( mix( normal, aON, uOpen ) );
  float body = smoothstep( 0.03, 0.2, uv.y ) * ( 1.0 - smoothstep( 0.46, 0.72, uv.y ) );
  float fold = abs( sin( uv.x * 28.274 + sin( uv.x * 12.566 ) * 1.3 + uv.y * 2.5 ) );
  float swell = ( 1.0 + uFull * body ) * ( 1.0 - uSag * ( 0.16 + 0.26 * fold ) * smoothstep( 0.06, 0.32, uv.y ) * ( 1.0 - smoothstep( 0.62, 0.8, uv.y ) ) );
  transformed.xz *= swell;
  vSkR = length( transformed.xz );
  float soft = smoothstep( 0.0, 0.08, uv.y ) * ( 1.0 - smoothstep( 0.6, 0.78, uv.y ) );
  float br = ( sin( uSkTime * 2.3 + uv.y * 9.0 + sin( uv.x * 12.566 ) * 2.0 ) * 0.010 + sin( uSkTime * 17.0 + uv.x * 25.13 + uv.y * 14.0 ) * 0.006 * uFear ) * ( 0.4 + uFear );
  transformed += skN * soft * ( skPress( uv, max( vSkR, 0.2 ) ).x + br + skRipple( uv, vSkR ) );
} else if ( aSk.x > 2.5 ) { transformed.xz *= ( 1.0 + uFull ) * ( 1.0 - 0.4 * uSag ) * ( 1.0 - 0.96 * uFlat ); transformed.y = mix( transformed.y, - 1.95, uFlat ); }   // in the end it is empty
#ifdef USE_ALPHAHASH
  vPosition = vec3( position );
#endif
`;

// Bones are in world space, so after skinning this is a world position: rest it on the snow.
const VERT_FLOOR = /* glsl */`
{ transformed.y = mix( transformed.y, uFloor + ( transformed.y - uFloor ) * 0.34, uFlat );
  float pen = uFloor + 0.16 - transformed.y;
  if ( pen > 0.0 ) { vec2 o = transformed.xz - uBelly.xz; transformed.y = uFloor + 0.16 * exp( - pen / 0.16 ); transformed.xz += o / max( length( o ), 0.06 ) * min( pen, 0.7 ) * 0.34; } }
`;

const FRAG_PARS = /* glsl */`
uniform sampler2D uWeave; uniform sampler2D uPaint; uniform sampler2D uMask; uniform float uBFill; uniform vec3 uBFillColor; uniform vec4 uRA[${N_RIP}]; uniform float uRW[${N_RIP}];
uniform float uGlow, uInner, uSnow, uGold, uFlare, uChar; ${COMMON}
float skHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
`;

const FRAG_COLOR = /* glsl */`
#include <color_fragment>
float skRough = 0.96, skMet = 0.0, skH = 0.0, skSnow = 0.0; vec3 skEm = vec3( 0.0 );
{
  float kind = floor( vSk.z + 0.5 ); vec2 suv = vSk.xy;
  vec4 wv = texture2D( uWeave, suv * vec2( 14.0, 9.0 ) );
  vec3 pt = texture2D( uPaint, suv ).rgb; vec2 mm = texture2D( uMask, suv ).rg; float mk = mm.r;
  float fine = 1.0 - smoothstep( 0.0022, 0.0085, fwidth( suv.y ) * 3.3 );                    // threads fade out before they flicker
  vec3 ember = mix( vec3( 1.0, 0.27, 0.05 ), vec3( 1.0, 0.62, 0.24 ), uGold );
  float flick = 0.86 + 0.09 * sin( uSkTime * 7.3 ) + 0.05 * sin( uSkTime * 17.7 + suv.x * 9.0 );
  vec3 c;
  if ( kind < 0.5 ) {
    float edge = 0.0;
    for ( int i = 0; i < ${N_RIP}; i ++ ) {
      float w = uRW[ i ]; if ( w < 0.002 ) continue;
      vec4 a = uRA[ i ]; vec2 d = suv - a.xy; d.x -= floor( d.x + 0.5 ); d *= vec2( 6.2832 * vSkR, 3.3 );
      float ca = cos( a.z ), sa = sin( a.z ); vec2 q = vec2( ca * d.x + sa * d.y, - sa * d.x + ca * d.y );
      float L = a.w * ( 0.4 + 0.6 * w ), t = 1.0 - q.x * q.x / ( L * L );
      if ( t > 0.0 ) {
        float jag = 0.012 * sin( q.x * 83.0 + sin( q.x * 31.0 ) * 2.5 ) + 0.010 * ( wv.g - 0.5 );
        float e = abs( q.y ) - w * 0.17 * sqrt( t ) - jag * w;
        if ( e < 0.0 ) discard;
        edge = max( edge, ( 1.0 - smoothstep( 0.0, 0.05, e ) ) * smoothstep( 0.0, 0.2, t ) );
      }
    }
    vec2 pr = skPress( suv, max( vSkR, 0.2 ) );
    if ( gl_FrontFacing ) {
      c = pt * ( 0.60 + 0.62 * wv.g );
      c = mix( c, c * 1.3 + vec3( 0.13, 0.098, 0.056 ) * ( 0.35 + 0.9 * wv.g ), edge );
      c *= 1.0 + pr.x * 1.6;                                                    // stretched cloth is paler
      skH = pr.x + skRipple( suv, vSkR ) + wv.r * 0.006 * fine + dot( pt, vec3( 0.35 ) ) * 0.016 + mk * 0.010 - edge * 0.02;
      // The fire in there. The cloth itself stays dark and charred: light gets out through the weave, the slits along seams and
      // patches, and above all where somebody presses the cloth thin, with his hand black in the middle of it.
      float beat = fract( uSkTime * 0.85 ), pulse = exp( - 7.0 * beat ) + 0.6 * exp( - 7.0 * fract( beat - 0.2 ) );
      float face = pow( clamp( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 0.0, 1.0 ), 2.2 ), low = exp( - pow( abs( ( suv.y - 0.31 ) * 3.6 ), 2.0 ) );
      float cloud = smoothstep( 0.09, 0.30, texture2D( uPaint, suv * vec2( 1.0, 0.7 ) + vec2( 0.0, uSkTime * 0.025 ) ).g ), holes = mix( 0.13, wv.b * wv.b, fine );
      float thin = smoothstep( 0.012, 0.10, pr.x ), through = holes * ( 0.05 + 0.62 * low * face * cloud ) * ( 1.0 - mk );
      through += mm.g * ( 1.0 - 0.72 * uGold ) * ( 0.30 + 0.75 * low ) * ( 0.55 + 0.6 * cloud ) + thin * ( 0.16 + 1.15 * holes ) * ( 1.0 - 0.8 * mk ) + uGold * low * face * ( 0.07 + 0.9 * holes ) * ( 1.0 - mk );
      through *= 1.0 - 0.98 * smoothstep( 0.07, 0.30, pr.y );
      c *= mix( vec3( 1.0 ), vec3( 0.40, 0.34, 0.31 ), uChar * ( 1.0 - uGold ) );
      skEm = ember * uGlow * flick * ( 0.80 + 0.40 * pulse + 1.5 * uFlare ) * through * 2.5 * vSk.w + ember * edge * ( uInner * 0.10 + uGlow * 1.2 );
      skSnow = uSnow * ( 1.0 - uChar );
    } else {
      c = mix( pt * vec3( 0.16, 0.075, 0.06 ), pt * 0.55, smoothstep( 0.90, 0.98, suv.y ) * ( 1.0 - uOpen ) );
      skEm = ember * vec3( 1.0, 0.62, 0.7 ) * ( ( uInner * 0.05 + uOpen * 0.16 ) * ( 0.8 + 0.2 * sin( uSkTime * 3.1 ) ) + uGlow * 0.55 * flick ) * ( 1.0 - smoothstep( 0.35, 0.97, suv.y ) ) * ( 0.5 + 0.5 * wv.g );
    }
    c *= mix( 0.22, 1.0, vSk.w );
  } else if ( kind < 1.5 ) {                                                    // rope
    float tw = sin( suv.y * 6.2832 + suv.x * 12.566 );
    c = vec3( 0.21, 0.148, 0.078 ) * ( 0.62 + 0.38 * tw ) * ( 0.7 + 0.5 * wv.g );
    skH = tw * 0.007; skSnow = uSnow * 0.6;
  } else if ( kind < 2.5 ) {                                                    // sleigh bells: old iron, brass where they rub
    float slit = step( suv.y, 0.40 ) * ( step( abs( fract( suv.x * 2.0 ) - 0.5 ), 0.035 ) + step( suv.y, 0.10 ) );
    float belt = exp( - pow( abs( ( suv.y - 0.5 ) * 16.0 ), 2.0 ) );
    c = mix( vec3( 0.16, 0.13, 0.10 ), vec3( 0.50, 0.30, 0.085 ), clamp( belt + 0.35 + 0.5 * ( pt.r * 3.0 - 0.4 ), 0.0, 1.0 ) ) * ( 1.0 - 0.95 * min( slit, 1.0 ) );
    skRough = 0.40; skMet = 1.0;
  } else {                                                                      // presents and coal, one over the other
    vec2 g = suv * 3.7, id = floor( g ), f = fract( g ), bq = vec2( 9.0 ); float top = - 1.0; vec2 who = vec2( 0.0 );
    for ( int j = - 1; j <= 1; j ++ ) for ( int i = - 1; i <= 1; i ++ ) {
      vec2 o = vec2( float( i ), float( j ) ), q = id + o; float h = skHash( q ), h1 = skHash( q + 3.1 );
      vec2 d = f - o - 0.5 - ( vec2( h1, skHash( q + 9.7 ) ) - 0.5 ) * 0.7; float a = h * 40.0, ca = cos( a ), sa = sin( a );
      d = vec2( ca * d.x + sa * d.y, - sa * d.x + ca * d.y ) / vec2( 0.40 + 0.26 * h1, 0.34 + 0.22 * h );
      if ( max( abs( d.x ), abs( d.y ) ) < 1.0 && h > top ) { top = h; bq = d; who = q; }
    }
    if ( top > 0.12 ) {
      float m = max( abs( bq.x ), abs( bq.y ) ), t = skHash( who + 1.7 ), rib = 1.0 - smoothstep( 0.10, 0.14, min( abs( bq.x - 0.2 ), abs( bq.y ) ) );
      c = t > 0.66 ? vec3( 0.115, 0.018, 0.020 ) : t > 0.33 ? vec3( 0.036, 0.048, 0.080 ) : vec3( 0.13, 0.095, 0.055 );
      c = mix( c, vec3( 0.46, 0.27, 0.08 ), rib ) * ( 0.75 + 0.5 * wv.g ) * ( 1.0 - 0.75 * smoothstep( 0.80, 1.0, m ) );
      skH = top * 0.10 + 0.03 * ( 1.0 - smoothstep( 0.78, 1.0, m ) ) + rib * 0.008; skRough = 0.7;
    } else { c = vec3( 0.014 ) * ( 0.6 + wv.g ); skRough = 0.42; skH = 0.03 * wv.g; skEm = ember * uGlow * flick * 1.6 * ( 1.0 - uGold ); }
    // eyes, between the presents
    vec2 eg = suv * 2.3 + 0.37, ei = floor( eg ), ef = fract( eg ) - 0.5; float h2 = skHash( ei + 7.3 );
    float bl = smoothstep( 0.03, 0.07, abs( fract( uSkTime * 0.21 + h2 * 7.0 ) - 0.5 ) ) * step( 0.42, h2 ), tilt = ( h2 - 0.7 ) * 0.8;
    ef -= ( vec2( h2, skHash( ei + 2.2 ) ) - 0.5 ) * 0.35; ef = vec2( ef.x * cos( tilt ) + ef.y * sin( tilt ), ef.y * cos( tilt ) - ef.x * sin( tilt ) );
    vec2 e1 = vec2( abs( ef.x ) - 0.13, ef.y / max( bl, 0.05 ) );
    float eye = smoothstep( 0.075, 0.045, length( e1 ) ) * bl, pupil = smoothstep( 0.036, 0.020, length( e1 ) );
    c = mix( c * ( 0.45 + 0.55 * max( uInner, uGlow ) ), vec3( 0.004 ), smoothstep( 0.42, 0.20, length( ef ) ) * step( 0.42, h2 ) );
    skEm = mix( skEm, vec3( 1.0, 0.56, 0.20 ) * 1.7 * ( 1.0 - 0.95 * pupil ), eye * uInner * ( 1.0 - uGold ) );
  }
  diffuseColor.rgb = c;
}`;

const FRAG_NORMAL = /* glsl */`
#include <normal_fragment_maps>
{ vec3 sp = - vViewPosition, sx = dFdx( sp ), sy = dFdy( sp ), r1 = cross( sy, normal ), r2 = cross( normal, sx );
  float det = dot( sx, r1 ) * faceDirection; vec3 gr = sign( det ) * ( dFdx( skH ) * r1 + dFdy( skH ) * r2 );
  normal = normalize( abs( det ) * normal - gr );
  float up = dot( normal, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float sn = skSnow * smoothstep( 0.56, 0.92, mix( up, dot( normalize( vNormal ), ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) * faceDirection, 0.6 ) + ( texture2D( uPaint, vSk.xy * 3.0 ).g - 0.17 ) * 1.5 );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.36, 0.44, 0.58 ), sn * 0.85 );
  float nv = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
  float fl = dot( normal, vec3( - 0.40, 0.38, 0.835 ) ) * 0.5 + 0.5;                       // the same soft light from the camera's side that he has
  skEm += diffuseColor.rgb * ( 1.0 - 0.6 * skMet ) * uBFillColor * ( uBFill * fl * fl * ( 0.35 + 0.65 * vSk.w ) * 0.34 );
  if ( gl_FrontFacing ) skEm += vec3( 0.52, 0.64, 1.0 ) * nv * nv * nv * 0.055 * ( 0.4 + 0.6 * max( up, 0.0 ) ) * vSk.w; }`;

// ---------------------------------------------------------------- the lights that leave when it opens

function makeSouls() {
  const n = 110, seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { seed[i * 4] = rnd(); seed[i * 4 + 1] = rnd(); seed[i * 4 + 2] = rnd(); seed[i * 4 + 3] = rnd(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uT: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uPx: { value: 900 } },
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uT, uPx; uniform vec3 uFrom; varying float vA; varying float vS;
      void main() {
        float t = max( 0.0, uT - aSeed.x * aSeed.x * 4.5 ), k = 1.0 - exp( - t * 0.8 );
        float a = aSeed.y * 6.2832 + t * ( 0.35 + aSeed.z * 0.5 ) * ( aSeed.w > 0.5 ? 1.0 : - 1.0 ), r = k * ( 0.8 + aSeed.z * 5.5 ) + t * 0.16;
        vec3 p = uFrom + vec3( cos( a ) * r, t * ( 0.75 + aSeed.w * 0.9 ) + t * t * 0.055 + sin( t * 1.7 + aSeed.y * 30.0 ) * 0.22, sin( a ) * r );
        vec4 mv = viewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * mv;
        vS = 0.7 + 0.3 * sin( uT * ( 3.0 + aSeed.z * 5.0 ) + aSeed.y * 40.0 );
        vA = smoothstep( 0.0, 0.5, t ) * ( 1.0 - smoothstep( 13.0, 20.0, t ) );
        gl_PointSize = min( 90.0, uPx * ( 0.16 + 0.14 * aSeed.z ) / max( 0.5, - mv.z ) ) * step( 0.001, t );
      }`,
    fragmentShader: /* glsl */`
      varying float vA; varying float vS;
      void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; if ( d > 1.0 ) discard;
        float g = pow(max(1.0 - d, 0.), 3.0 ), core = smoothstep( 0.16, 0.05, d );
        gl_FragColor = vec4( ( vec3( 1.0, 0.62, 0.26 ) * g * 1.1 + vec3( 1.0, 0.86, 0.62 ) * core * 4.5 ) * vA * vS, 1.0 ); }`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false; p.visible = false; p.renderOrder = 20;
  return p;
}

// ---------------------------------------------------------------- the thing itself

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _p = new THREE.Vector3();
const _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export class Sack {
  constructor({ scene, quality = 'high', emit = () => {}, floor = 0.05 } = {}) {
    this.emit = emit; this.floor = floor;
    this.center = new THREE.Vector3(1.6, 0.9, 0); this.vel = new THREE.Vector3(); this.radius = BELLY_R; this.speed = 0; this.grounded = true;
    this.grip = new THREE.Vector3(1.7, 2, 0); this.gripY = new THREE.Vector3(0, 1, 0); this.gripPrev = new THREE.Vector3(); this.gripVel = new THREE.Vector3();
    this.body = new THREE.Vector3(); this.bodyR = 0;                         // his legs: stay outside
    this.mouthPos = new THREE.Vector3(); this.mouthDir = new THREE.Vector3(0, 1, 0);
    this.axis = new THREE.Vector3(0, 1, 0); this.refX = new THREE.Vector3(1, 0, 0); this.slosh = new THREE.Vector3(); this.sloshV = new THREE.Vector3(); this.accel = new THREE.Vector3();
    this.twist = 0; this.stretch = 1; this.pend = 0;
    this.time = 0; this.open = 0; this.openTo = 0; this.torn = 0; this.tornTo = 0; this.sag = 0; this.full = 0; this.fullTo = 0; this.glow = 0; this.glowTo = 0; this.char = 0; this.gold = 0; this.inner = 0;
    this.fear = 0.1; this.fearBase = 0.1; this.fearKick = 0; this.fearT = 0;
    this.driveW = 0; this.driveTo = new THREE.Vector3(); this.driveWant = 0; this.follow = 0; this.followTo = 0; this.stuck = false; this.stuckAt = new THREE.Vector3(); this.yank = 0; this.yankFrom = new THREE.Vector3(); this.leash = REST_L * 1.3;
    this.eye = new THREE.Vector3(0, 3, 9); this.sight = false;
    this.released = false; this.down = false; this.downK = 0; this.downAt = null; this.burstT = -1; this.toward = new THREE.Vector3(0, 1, 6); this.hasGrip = false;
    this.press = []; for (let i = 0; i < N_PRESS; i++) this.press.push({ on: false, t: 0, push: 0.3, hold: 1, rel: 0.5, u: 0, v: 0, ang: 0, size: 0.4, amp: 0.1, tile: 0, amt: 1, seed: rnd() * 9, slide: 0 });
    this.spawnT = 0.5; this.cryT = 0; this.jingleT = 0; this.spillT = 0; this.dragAcc = 0; this.lastDrag = new THREE.Vector3();
    this.bells = []; for (let k = 0; k < 3; k++) this.bells.push({ p: new THREE.Vector3(1.7, 1.6, 0), v: new THREE.Vector3(), at: new THREE.Vector3(), ax: new THREE.Vector3(0, 1, 0) });
    this.build(scene, quality);
  }

  build(scene, quality) {
    this.paint = new SackPaint(quality === 'low' ? 512 : 1024);
    const v4 = (n) => { const a = []; for (let i = 0; i < n; i++) a.push(new THREE.Vector4()); return a; };
    this.u = {
      uPA: { value: v4(N_PRESS) }, uPB: { value: v4(N_PRESS) }, uReliefs: { value: buildReliefs(quality === 'low' ? 96 : 144) },
      uWeave: { value: buildWeave() }, uPaint: { value: this.paint.texture }, uMask: { value: this.paint.mask }, uFlat: { value: 0 }, uBFill: BOSS.uBFill, uBFillColor: BOSS.uBFillColor, uRA: { value: v4(N_RIP) }, uRW: { value: [0, 0, 0, 0] },
      uSkTime: { value: 0 }, uOpen: { value: 0 }, uFull: { value: 0 }, uSag: { value: 0 }, uFear: { value: 0 }, uFloor: { value: this.floor },
      uHitA: { value: new THREE.Vector4(0, 0, 9, 0) }, uBelly: { value: new THREE.Vector3() }, uGlow: { value: 0 }, uInner: { value: 0 }, uSnow: { value: 1 }, uGold: { value: 0 }, uFlare: { value: 0 }, uChar: { value: 0 },
    };
    for (let i = 0; i < N_PRESS; i++) this.u.uPB.value[i].set(1, 0, 2.5, 0.1);
    const hook = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize( mix( normal, aON, uOpen ) ); objectNormal = normalize( mix( objectNormal, vec3( objectNormal.x * 0.7, 1.0, objectNormal.z * 0.7 ), uFlat * 0.75 ) );')
        .replace('#include <begin_vertex>', VERT_BEGIN).replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${VERT_FLOOR}`);
    };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: THREE.DoubleSide });
    mat.name = 'sack';
    mat.onBeforeCompile = (s) => {
      hook(s);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
        .replace('#include <color_fragment>', FRAG_COLOR)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = skRough;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = skMet;')
        .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += skEm;');
    };
    mat.customProgramCacheKey = () => 'sack7';
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = hook; depth.customProgramCacheKey = () => 'sack5d';

    const bones = [], inv = [];
    for (let i = 0; i < N_BONE; i++) {
      const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; bones.push(b);
      const k = i - BELL_BONE, m = new THREE.Matrix4();
      if (k < 0) m.makeTranslation(0, -BONE_Y[i], 0); else m.makeTranslation(-Math.cos(BELL_AT[k]) * BELL_PIVOT.r, -BELL_PIVOT.y, -Math.sin(BELL_AT[k]) * BELL_PIVOT.r);
      inv.push(m);
    }
    const mesh = new THREE.SkinnedMesh(buildGeometry(quality), mat);
    mesh.name = 'sack'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.customDepthMaterial = depth;
    mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
    const lo = mesh.geometry.userData.shadowIndex, hi = mesh.geometry.index;
    mesh.onBeforeShadow = (r, o, c, sc, g) => { g.index = lo; }; mesh.onAfterShadow = (r, o, c, sc, g) => { g.index = hi; };
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.9);
    mesh.matrixAutoUpdate = false;
    this.mesh = mesh; this.bones = bones; this.material = mat;
    this.souls = makeSouls();
    this.object = new THREE.Group(); this.object.name = 'sack-root'; this.object.add(mesh, this.souls);
    scene?.add(this.object);
  }

  // ------------------------------------------------------------ public

  setOpen(k) { this.openTo = clamp(+k || 0); }
  setGlow(k) { this.glowTo = Math.max(0, +k || 0); }
  setFear(k, sec = 1.5) { this.fearKick = Math.max(this.fearKick, clamp(+k || 0)); this.fearT = Math.max(this.fearT, sec); }
  setDeaths(n) { this.deaths = n; this.fullTo = 0.27 * (1 - Math.exp(-n / 6)); this.paint.tally(n); }
  drive(pos, w = 1) { if (pos && w > 0) { this.driveTo.copy(pos); this.driveWant = clamp(w); } else this.driveWant = 0; }
  release() { this.released = true; }
  setDown(on) { on = !!on; if (on && !this.down) this.downAt = null; this.down = on; }

  setTorn(k) {
    k = clamp(+k || 0);
    if (k > this.tornTo + 0.01) {
      const R = this.u.uRA.value, d = this.toward;
      for (let i = 0; i < N_RIP; i++) if (this.tornTo * N_RIP <= i + 0.001 && k * N_RIP > i + 0.001) {        // a new rip: on the side you can see
        const u = this.angleOf(d) + [0.02, -0.075, 0.095, -0.01][i], a = [0.9, 2.1, 1.25, 0.25][i] + (rnd() - 0.5) * 0.3;
        R[i].set(u, [0.38, 0.33, 0.29, 0.45][i], a, [0.52, 0.44, 0.42, 0.40][i]);
        if (this.burstT < 0) { this.kick(d, 1.2); this.cry(1); this.spill(3); }      // at the end nobody has to fight his way out
      }
    }
    if (k < this.tornTo && k === 0) { this.torn = 0; this.sag = 0; for (let i = 0; i < N_RIP; i++) this.u.uRW.value[i] = 0; }
    this.tornTo = k;
  }

  /** A blade lands on it. */
  hit(point, strength = 0.6, dir) {
    strength = clamp(+strength || 0.6, 0.1, 1.5);
    const rel = _p.copy(point || this.toward).sub(this.center), u = this.angleOf(rel, true), v = clamp(0.36 + rel.dot(this.axis) * 0.31, 0.12, 0.58);
    this.u.uHitA.value.set(u, v, 0, strength);
    if (dir && isFinite(dir.x)) _b.set(dir.x, dir.y || 0, dir.z).normalize(); else _b.copy(rel).multiplyScalar(-1).normalize();
    this.vel.addScaledVector(_b, 1.7 * strength); this.sloshV.addScaledVector(_b, 2.6 * strength); this.twist += (rnd() - 0.5) * 2 * strength;
    for (const p of this.press) if (p.on && p.t < p.push + p.hold) { p.amt = this.level(p); p.t = p.push + p.hold; p.rel = 0.14; }   // they flinch
    this.setFear(1, 1.6); this.spawnT = 0.16; this.cry(0.7 + 0.3 * strength);
    if (this.torn > 0.1) this.spill(1);
  }

  /** Somebody in there kicks: one bulge for every press of a button. */
  struggle(strength = 0.7, dir) {
    const p = this.free(); if (!p) return;
    const s = clamp(strength), u = dir ? this.angleOf(dir) : this.angleOf(this.toward) + (rnd() - 0.5) * 0.45;
    this.put(p, rnd() < 0.5 ? 5 : 2, u, 0.24 + rnd() * 0.26, (rnd() - 0.5) * 1.4, 0.40, 0.17 + 0.16 * s, 0.08, 0.10, 0.22);
    this.outward(u, _b); this.vel.addScaledVector(_b, 1.5 * s); this.sloshV.addScaledVector(_b, 3 * s);
  }
  /** They root for whoever stands up to him: open hands, side by side, towards you. k = how well that went. */
  cheer(k = 0.5) {
    k = clamp(+k || 0); if (this.burstT >= 0 || this.open > 0.3) return;
    const u = this.angleOf(this.toward), v = this.seenV() - 0.02, n = Math.max(1, Math.round(k * 4));
    for (let i = 0; i < n; i++) {
      const side = i - (n - 1) / 2, up = (i & 1) * 0.06;
      this.put(this.free(), i & 1, u + side * 0.082 + (rnd() - 0.5) * 0.02, v + up + (rnd() - 0.5) * 0.03, side * -0.22 + (rnd() - 0.5) * 0.2, 0.36, 0.20 + 0.07 * k, 0.09 + i * 0.05, 0.4 + 0.6 * k, 0.6);
    }
    this.spawnT = Math.max(this.spawnT, 0.45);                                  // for that moment nobody pushes in between
    this.outward(u, _b); this.vel.addScaledVector(_b, 0.8 * k); this.sloshV.addScaledVector(_b, 2.4 * k); this.sloshV.y += 1.2 * k;
  }
  swallow() { this.openTo = 0; this.full += 0.12; this.sloshV.y -= 3; this.setFear(1, 3); this.cry(1); }
  spit() { this.open = Math.max(this.open, 0.6); this.openTo = 0; this.full = Math.max(0, this.full - 0.08); this.sloshV.addScaledVector(this.mouthDir, 3); this.kick(this.mouthDir, -1.4); }
  kick(dir, k) { _b.copy(dir).normalize(); if (isFinite(_b.x)) { this.vel.addScaledVector(_b, k); this.sloshV.addScaledVector(_b, k * 1.6); } }

  /** Stand it somewhere by itself (after a camera cut). */
  place(x, z) { this.placed = true; this.placeAt(x, z); }
  placeAt(x, z) {
    this.released = true; this.down = false; this.downK = 0; this.hasGrip = true; this.relT = 0;
    this.center.set(x, this.floor + this.radius * 0.68, z); this.grip.set(x, this.center.y + 1.0, z); this.gripY.set(0, 1, 0);
    this.vel.set(0, 0, 0); this.slosh.set(0, 0, 0); this.sloshV.set(0, 0, 0); this.gripPrev.copy(this.grip); this.gripVel.set(0, 0, 0); this.axis.set(0, 1, 0); this.stretch = 1; this.lastDrag.copy(this.center);
    if (this.steerPrev) this.steerPrev.copy(this.center);
    for (const b of this.bells) { b.p.copy(this.grip); b.p.y -= 0.45; b.v.set(0, 0, 0); }
    this.placeBones(); this.stepBells(1 / 60);
  }

  /** The end: it opens, and everyone goes home. */
  burst() {
    if (this.burstT >= 0) return;
    this.burstT = 0; this.released = true; this.setFear(1, 2);
    this.emit('sack:burst', { pos: this.center.clone() });
  }

  reset(deaths = 0) {
    this.released = false; this.down = false; this.downK = 0; this.downAt = null; this.burstT = -1; this.souls.visible = false; this.open = this.openTo = 0; this.torn = this.tornTo = 0; this.sag = 0; this.glow = this.glowTo = this.char = 0; this.gold = 0; this.inner = 0;
    this.placed = false; this.fearKick = this.fearT = 0; this.stuck = false; this.yank = 0; this.leash = REST_L * 1.3; this.driveW = this.driveWant = this.follow = this.followTo = 0; this.u.uHitA.value.set(0, 0, 9, 0); this.hasGrip = false;
    for (let i = 0; i < N_RIP; i++) this.u.uRW.value[i] = 0;
    for (const p of this.press) p.on = false;
    this.setDeaths(deaths); this.full = this.fullTo;
  }

  // ------------------------------------------------------------ inside

  outward(u, out) { const a = u * TAU; _z.crossVectors(this.refX, this.axis); return out.copy(this.refX).multiplyScalar(Math.cos(a)).addScaledVector(_z, Math.sin(a)); }
  /** Which side of the sack looks that way (0..1). d = direction or, by default, a world point. */
  angleOf(d, isDir = false) {
    _a.copy(d); if (!isDir) _a.sub(this.center);
    _z.crossVectors(this.refX, this.axis);
    const a = Math.atan2(_a.dot(_z), _a.dot(this.refX)) / TAU;
    return a - Math.floor(a);
  }
  /** How high on the cloth (0 bottom, 1 mouth) it faces the lens: a hand is only a hand when you see it from the front. */
  seenV() { _a.copy(this.eye).sub(this.center); const d = _a.dot(this.axis) / (_a.length() || 1); return clamp(0.345 + (d > 0 ? 0.23 : 0.36) * d, 0.22, 0.50); }
  free() { for (const p of this.press) if (!p.on) return p; let o = null; for (const p of this.press) if (!o || p.t > o.t) o = p; return o; }
  put(p, tile, u, v, ang, size, amp, push, hold, rel) { p.on = true; p.t = 0; p.tile = tile; p.u = u; p.v = v; p.ang = ang; p.size = size; p.amp = amp; p.push = push; p.hold = hold; p.rel = rel; p.amt = 1; p.seed = rnd() * 9; p.slide = (rnd() - 0.5) * 0.05; return p; }
  level(p) {
    const t = p.t;
    if (t < p.push) { const k = t / p.push, c = k - 1; return 1 + 2.1 * c * c * c + 1.1 * c * c; }
    if (t < p.push + p.hold) return p.amt * (1 + 0.07 * Math.sin(p.t * 21 + p.seed) * this.fear + 0.04 * Math.sin(p.t * 6 + p.seed));
    const k = (t - p.push - p.hold) / p.rel; return k >= 1 ? 0 : p.amt * (1 - ease(k));
  }
  cry(level) { if (this.burstT >= 0 || (this.cryT > 0 && level < 0.95)) return; this.cryT = 0.9 + rnd() * 1.6; this.emit('sack:cry', { pos: this.center, level }); }
  spill(n) {
    const i = Math.min(N_RIP - 1, Math.floor(rnd() * Math.max(1, this.torn * N_RIP))), a = this.u.uRA.value[i];
    this.outward(a.x, _n); _p.copy(this.center).addScaledVector(_n, this.radius);
    this.emit('sack:spill', { pos: _p.clone(), dir: _n.clone(), n });
  }

  /** Put it straight under the hand (start of a fight, after a teleport). */
  settle() {
    this.vel.set(0, 0, 0); this.sloshV.set(0, 0, 0); this.slosh.set(0, 0, 0);
    this.center.copy(this.grip); this.center.y = Math.max(this.floor + this.radius * 0.66, this.grip.y - REST_L);
    if (this.bodyR > 0) this.pushOut(1);
    this.gripPrev.copy(this.grip); this.gripVel.set(0, 0, 0); this.axis.set(0, 1, 0); this.stretch = 1;
    for (const b of this.bells) { b.p.copy(this.grip); b.p.y -= 0.5; b.v.set(0, 0, 0); }
    this.lastDrag.copy(this.center); if (this.steerPrev) this.steerPrev.copy(this.center);
  }
  pushOut(k) {
    if (this.center.y > 3.4) return;
    const dx = this.center.x - this.body.x, dz = this.center.z - this.body.z, d = Math.hypot(dx, dz) || 0.01, m = this.bodyR + this.radius * 0.62;
    if (d < m) { const s = (m - d) / d * k; this.center.x += dx * s; this.center.z += dz * s; const vn = (this.vel.x * dx + this.vel.z * dz) / d; if (vn < 0) { this.vel.x -= vn * dx / d * k; this.vel.z -= vn * dz / d * k; } }
  }

  /** Put down in the snow: the neck stands up by itself for as long as it takes, then the fist closes on it again. */
  layDown(dt) {
    this.downK = clamp(this.downK + (this.down ? dt / 0.45 : -dt / 0.4)); if (this.downK <= 0) { this.downAt = null; return; }
    if (!this.downAt) { this.downAt = this.grip.clone(); const dx = this.center.x - this.body.x, dz = this.center.z - this.body.z, d = Math.hypot(dx, dz) || 1; this.downAt.set(this.center.x + dx / d * 0.16, this.floor + this.radius * 0.70 + 1.02, this.center.z + dz / d * 0.16); }
    const k = ease(this.downK); this.grip.lerp(this.downAt, k); this.gripY.lerp(UP, k).normalize();
  }

  /** Manners: it never hides the knight. He shoves it aside where he stands, and it slides out of the line from the lens to him. */
  stepAside(h) {
    const C = this.center, V = this.vel, P = this.toward, K = this.eye, R = this.radius;
    let dx = C.x - P.x, dz = C.z - P.z, d = Math.hypot(dx, dz) || 0.01; const near = R * 0.86 + 0.38;
    if (d < near && C.y < 2.4) { const s = (near - d) * Math.min(1, 16 * h); C.x += dx / d * s; C.z += dz / d * s; V.x += dx / d * (near - d) * 40 * h; V.z += dz / d * (near - d) * 40 * h; }
    const sx = P.x - K.x, sy = P.y - K.y, sz = P.z - K.z, L = sx * sx + sy * sy + sz * sz || 1, t = ((C.x - K.x) * sx + (C.y - K.y) * sy + (C.z - K.z) * sz) / L;
    if (t < 0.12 || t > 1.02) return;
    const ox = C.x - K.x - sx * t, oy = C.y - K.y - sy * t, oz = C.z - K.z - sz * t, need = R + 0.30, off = Math.hypot(ox, oy, oz);
    if (off > need) return;
    // sideways, on the side it is already on; if it is dead centre, towards him
    const ln = Math.hypot(sx, sz) || 1, px = -sz / ln, pz = sx / ln; let side = ox * px + oz * pz;
    if (Math.abs(side) < 0.12) side = (this.grip.x - C.x) * px + (this.grip.z - C.z) * pz;
    const a = (side < 0 ? -1 : 1) * (1 - off / need) * (this.grounded ? 46 : 20) * h; V.x += px * a; V.z += pz * a;
  }

  /** dt = simulated time. Grip = where the fist is now and which way its thumb points. */
  step(dt, gripPos, gripY) {
    if (!(dt > 0)) return;
    this.pend += dt; if (this.pend < 0.002) return; dt = Math.min(this.pend, 0.1); this.pend = 0;     // when a hit freezes the world, wait until there is enough time to divide by
    if (gripPos && isFinite(gripPos.x)) {
      if (!this.released) { this.grip.copy(gripPos); this.gripY.copy(gripY).normalize(); this.layDown(dt); }
      if (!this.hasGrip || this.gripPrev.distanceToSquared(this.grip) > 9) { this.hasGrip = true; this.settle(); }
    }
    this.radius = BELLY_R * (1 + this.full) * (1 - 0.30 * this.sag);
    const n = clamp(Math.round(dt * (Q?.q?.clothHz || 120)), 1, 6), h = dt / n, C = this.center, V = this.vel, g0 = _n.copy(this.gripPrev), g1 = _m.copy(this.grip);
    const vx0 = V.x, vy0 = V.y, vz0 = V.z, floorY = this.floor + this.radius * 0.70;
    this.followTo = this.followWant ? 1 : 0; this.follow = damp(this.follow, this.followTo, this.followTo ? 26 : 9, dt);
    this.driveW = damp(this.driveW, this.driveWant, 30, dt);
    let hitSpeed = 0;
    const free = 1 - Math.max(this.follow, this.driveW);                        // in his other attacks it is dead weight: it lags and drags, it never flies
    for (let i = 1; i <= n; i++) {
      const k = i / n, gx = g0.x + (g1.x - g0.x) * k, gy = g0.y + (g1.y - g0.y) * k, gz = g0.z + (g1.z - g0.z) * k;
      V.y -= (15.5 + 11.5 * free) * h; if (V.y > 0) V.y *= 1 - Math.min(0.9, 6.5 * free * h);
      const air = Math.exp(-0.55 * h); V.x *= air; V.y *= air; V.z *= air;
      // the neck: a stiff strap when taut, cloth that resists crumpling when not
      let dx = C.x - gx, dy = C.y - gy, dz = C.z - gz, d = Math.hypot(dx, dy, dz) || 0.001; const L = REST_L;
      if (!this.released) {
        const over = dy / d + 0.68;                                          // more than ~47 degrees off straight down
        if (over > 0 && free > 0.05 && C.y > floorY + 0.12) { const f = over * 62 * free, hd = Math.hypot(dx, dz) || 0.01; V.y -= f * h; V.x -= dx / hd * f * 0.55 * h; V.z -= dz / hd * f * 0.55 * h; V.x *= 1 - 2.2 * over * h; V.z *= 1 - 2.2 * over * h; }
        const vr = (V.x * dx + V.y * dy + V.z * dz) / d;
        if (d > L) { const f = -(d - L) * 900 - vr * 34; V.x += dx / d * f * h; V.y += dy / d * f * h; V.z += dz / d * f * h; }
        else if (d < 0.62) { const f = (0.62 - d) * 260 - Math.min(0, vr) * 12; V.x += dx / d * f * h; V.y += dy / d * f * h; V.z += dz / d * f * h; }
      }
      C.x += V.x * h; C.y += V.y * h; C.z += V.z * h;
      dx = C.x - gx; dy = C.y - gy; dz = C.z - gz; d = Math.hypot(dx, dy, dz) || 0.001;
      this.leash = Math.max(L * 1.3, this.leash - 9 * h);
      if (!this.released && d > this.leash) { const s = this.leash / d; C.x = gx + dx * s; C.y = gy + dy * s; C.z = gz + dz * s; }
      // the snow
      this.grounded = false;
      if (C.y < floorY) {
        const pen = floorY - C.y; this.grounded = true;
        if (V.y < -hitSpeed) hitSpeed = -V.y;
        V.y += (pen * 520 - V.y * 26) * h;
        if (C.y < floorY - this.radius * 0.34) { C.y = floorY - this.radius * 0.34; if (V.y < 0) V.y *= -0.12; }
        const fr = Math.exp(-(5.5 + pen * 24) * h); V.x *= fr; V.z *= fr;
      }
      if (this.bodyR > 0) this.pushOut(Math.min(1, 14 * h));
      if (this.sight && this.follow < 0.2 && this.driveW < 0.2) this.stepAside(h);
    }
    // An attack steers the bag: along the arm (S = the clip says where), or to a given place. Its own weight still wobbles on top.
    const steer = Math.max(this.follow, this.driveW);
    if (steer > 0.001) {
      if (this.driveW >= this.follow) _p.copy(this.driveTo); else { const len = REST_L * (1 + clamp(this.gripVel.length() * 0.012, 0, 0.16)); _p.copy(this.grip).addScaledVector(this.gripY, -len); }
      _p.y = Math.max(_p.y, this.floor + this.radius * 0.52);
      if (this.stuck) { // it sits in the snow until his arm has pulled the neck as long as it goes: then it has to come
        if (!this.wasStuck) this.stuckAt.copy(C);
        _a.copy(this.stuckAt).sub(this.grip); const far = _a.length(), most = REST_L * 1.7; if (far > most) this.stuckAt.copy(this.grip).addScaledVector(_a, most / far);
        this.stuckAt.y = Math.max(this.stuckAt.y, this.floor + this.radius * 0.52);
        _p.copy(this.stuckAt); this.yank = 1; this.yankFrom.copy(_p).sub(this.grip);
      } else if (this.yank > 0) { // and it catches up with his hand: a pull, not a jump
        this.yank = Math.max(0, this.yank - dt / 0.17); _p.sub(this.grip).lerp(this.yankFrom, ease(this.yank)).add(this.grip); _p.y = Math.max(_p.y, this.floor + this.radius * 0.52);
      }
      const pull = 1 - Math.pow(1 - Math.min(1, steer), dt * 60);                  // the same pull per second at every frame rate
      C.lerp(_p, pull);
      if (C.y <= this.floor + this.radius * 0.56 && !this.grounded) { this.grounded = true; hitSpeed = clamp(-this.steerVy || 0, hitSpeed, 15); }
      const px = this.steerPrev || (this.steerPrev = C.clone());
      this.steerVy = (C.y - px.y) / dt;
      V.x += ((C.x - px.x) / dt - V.x) * pull; V.y += ((C.y - px.y) / dt - V.y) * pull; V.z += ((C.z - px.z) / dt - V.z) * pull;
      const sp = V.length(); if (sp > 26) V.multiplyScalar(26 / sp);
    }
    if (this.steerPrev) this.steerPrev.copy(C);
    if (steer > 0.001) this.leash = Math.max(REST_L * 1.3, C.distanceTo(this.grip));         // whatever comes next shortens it, it never snaps
    this.wasStuck = this.stuck;
    if (!isFinite(C.x + C.y + C.z)) this.settle();

    this.speed = V.length();
    this.gripVel.copy(this.grip).sub(this.gripPrev).divideScalar(dt); this.gripPrev.copy(this.grip);
    if (this.released) { // the neck falls over by itself
      this.grip.y = Math.max(this.floor + 0.25, this.grip.y - 2.6 * dt * Math.min(1, (this.relT = (this.relT || 0) + dt) * 2)); const dx = this.grip.x - C.x, dz = this.grip.z - C.z, d = Math.hypot(dx, dz) || 0.01;
      if (this.burstT >= 0) { const k = Math.min(1, dt * 6); this.grip.x -= dx * k; this.grip.z -= dz * k; this.gripY.lerp(UP, k).normalize(); }   // a bowl you can look into
      else {
        if (d < 1.05 && this.grip.y < C.y + 0.9) { this.grip.x += dx / d * dt * 1.3; this.grip.z += dz / d * dt * 1.3; }
        this.gripY.lerp(_a.set(dx / d, -0.2, dz / d), Math.min(1, dt * 2)).normalize();
      }
    } else this.relT = 0;

    // slosh: what is inside keeps going
    this.accel.set((V.x - vx0) / dt, (V.y - vy0) / dt, (V.z - vz0) / dt);
    const al = this.accel.length(); if (al > 90) this.accel.multiplyScalar(90 / al);
    const S = this.slosh, SV = this.sloshV, sh = Math.min(dt, 0.02);
    for (let q = 0; q < Math.ceil(dt / 0.02); q++) { SV.addScaledVector(S, -120 * sh).multiplyScalar(Math.exp(-5.2 * sh)).addScaledVector(this.accel, -0.16 * sh); S.addScaledVector(SV, sh); }
    const sl = S.length(), sm = 0.30; if (sl > sm) { S.multiplyScalar(sm / sl); SV.multiplyScalar(0.6); }

    // the line it hangs along
    _a.copy(this.grip).sub(C); const d = _a.length() || 1; _a.divideScalar(d);
    const flop = this.released ? 0.93 : this.grounded ? clamp((REST_L - d) * 1.4, 0, 0.75) : 0;       // resting: it sits, only the neck leans
    if (flop > 0) _a.lerp(UP, flop).normalize();
    this.axis.lerp(_a, 1 - Math.exp(-(steer > 0.5 ? 30 : 16) * dt)).normalize();
    const want = 1 + clamp((d - REST_L) * 0.55, -0.12, 0.30) - (this.grounded ? clamp((floorY - C.y) / this.radius, 0, 0.3) * 0.25 : 0);
    this.stretch = damp(this.stretch, want, 24, dt);
    this.twist = (this.twist - this.twist * 1.6 * dt) + (this.gripVel.x * this.axis.z - this.gripVel.z * this.axis.x) * 0.10 * dt;
    _q.setFromAxisAngle(this.axis, clamp(this.twist, -5, 5) * dt); this.refX.applyQuaternion(_q);
    this.refX.addScaledVector(this.axis, -this.refX.dot(this.axis)); if (this.refX.lengthSq() < 1e-4) this.refX.set(1, 0, 0.3).addScaledVector(this.axis, -this.axis.x - 0.3 * this.axis.z); this.refX.normalize();

    this.placeBones();
    this.stepBells(dt);

    if (hitSpeed > 2.6) { this.setFear(0.8, 1.2); this.emit('sack:impact', { pos: C.clone().setY(this.floor), speed: hitSpeed }); this.sloshV.y -= hitSpeed * 0.35; if (hitSpeed > 6) this.cry(0.9); }
    if (this.grounded) {
      const dd = Math.hypot(C.x - this.lastDrag.x, C.z - this.lastDrag.z);
      if (dd > 3) this.lastDrag.copy(C);
      else if (dd > 0.22) { this.emit('sack:drag', { pos: C, from: this.lastDrag, speed: this.speed, r: this.radius }); this.lastDrag.copy(C); }
    } else this.lastDrag.copy(C);
    if (this.torn > 0.1 && this.speed > 5 && (this.spillT -= dt) < 0) { this.spillT = 0.35 + rnd() * 0.5; this.spill(1); }
  }

  /** Bones 0-4 along the line fist → belly → bottom. */
  placeBones() {
    const o = ease(this.open), C = this.center, A = this.axis, W = this.bones;
    // where the mouth is: the fist holds its neck, or its upper rim when it is open
    const mouthY = _b.copy(A).lerp(this.gripY, 0.34 + 0.66 * o).normalize();
    this.mouthDir.copy(mouthY);
    _m.copy(C).sub(this.grip); _m.addScaledVector(mouthY, -_m.dot(mouthY)); if (_m.lengthSq() < 1e-4) _m.set(0, -1, 0.01); _m.normalize();
    _p.copy(this.grip).addScaledVector(_m, 0.86 * o);
    this.mouthPos.copy(_p).addScaledVector(mouthY, 0.25);
    const set = (i, at, y, rs, ys) => {
      _x.copy(this.refX).addScaledVector(y, -this.refX.dot(y)); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _z.crossVectors(_x, y);
      W[i].matrixWorld.set(_x.x * rs, y.x * ys, _z.x * rs, at.x, _x.y * rs, y.y * ys, _z.y * rs, at.y, _x.z * rs, y.z * ys, _z.z * rs, at.z, 0, 0, 0, 1);
    };
    const st = this.stretch, rs = 1 / Math.sqrt(st);
    _n.copy(_p).addScaledVector(mouthY, -0.12); set(1, _n, mouthY, 1, 1);
    _a.copy(A).lerp(this.gripY, 0.55 + 0.45 * o).normalize(); _n.copy(_p).addScaledVector(_a, 0.25); set(0, _n, _a, 1, 1);
    _a.copy(mouthY).lerp(A, 0.62).normalize(); _n.copy(_p).lerp(C, 0.46).addScaledVector(this.slosh, 0.35); set(2, _n, _a, 0.5 + 0.5 * rs, 1);
    _n.copy(C).addScaledVector(this.slosh, 0.75); set(3, _n, A, rs, st);
    _a.copy(A).addScaledVector(this.slosh, -0.55).normalize(); _n.copy(C).addScaledVector(A, -0.65 * st).add(this.slosh); set(4, _n, _a, rs, st);
  }

  stepBells(dt) {
    const o = ease(this.open), W = this.bones[1].matrixWorld; let ring = 0;
    for (let k = 0; k < 3; k++) {
      const b = this.bells[k], r = BELL_PIVOT.r + (BELL_PIVOT.rOpen - BELL_PIVOT.r) * o, y = BELL_PIVOT.y + (BELL_PIVOT.yOpen - BELL_PIVOT.y) * o + 0.12;
      b.at.set(Math.cos(BELL_AT[k]) * r, y, Math.sin(BELL_AT[k]) * r).applyMatrix4(W);
      const h = Math.min(dt, 0.034);
      {
        b.v.y -= 13 * h; b.v.multiplyScalar(Math.exp(-1.6 * h)); b.p.addScaledVector(b.v, h);
        _n.copy(b.p).sub(b.at); let d = _n.length() || 0.01; _n.divideScalar(d);
        _a.copy(b.at).addScaledVector(_n, 0.19); b.v.addScaledVector(_a.sub(b.p), 0.72 / Math.max(h, 0.008)); b.p.copy(b.at).addScaledVector(_n, 0.19);
        const sp = b.v.length(); if (sp > 16) b.v.multiplyScalar(16 / sp);
        // not through the cloth
        _a.copy(b.p).sub(this.center); d = _a.length(); const m = this.radius * 0.98; if (d < m) b.p.addScaledVector(_a, (m - d) / (d || 1));
      }
      _n.copy(b.at).sub(b.p).normalize(); ring = Math.max(ring, 1 - _n.dot(b.ax)); b.ax.copy(_n);
      _x.copy(this.refX).addScaledVector(_n, -this.refX.dot(_n)); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _z.crossVectors(_x, _n);
      this.bones[BELL_BONE + k].matrixWorld.set(_x.x, _n.x, _z.x, b.at.x, _x.y, _n.y, _z.y, b.at.y, _x.z, _n.z, _z.z, b.at.z, 0, 0, 0, 1);
    }
    this.jingleT -= dt;
    if (ring > 0.004 && this.jingleT <= 0) { this.jingleT = 0.13; this.emit('sack:jingle', { pos: this.bells[0].p, level: clamp(ring * 14, 0.08, 1) }); }
  }

  /** Every drawn frame: the living part and the look. dt = scaled time. */
  frame(dt) {
    this.time += dt; this.cryT -= dt;
    this.fearT -= dt; if (this.fearT <= 0) this.fearKick = damp(this.fearKick, 0, 1.6, dt);
    this.fear = damp(this.fear, clamp(Math.max(this.fearBase, this.fearKick)), 7, dt);
    this.open = damp(this.open, this.openTo, 9, dt); this.full = damp(this.full, this.fullTo, 2.5, dt); this.glow = damp(this.glow, this.glowTo, this.burstT > 1.8 ? 1.7 : 1.1, dt);
    this.torn = damp(this.torn, this.tornTo, 11, dt); let sag = this.tornTo * 0.30;
    if (this.burstT >= 0) {
      const t = this.burstT += dt; this.gold = damp(this.gold, 1, 2, dt); this.glowTo = t < 1.8 ? 1.25 : 0.08;
      if (t > 1.1) { if (this.tornTo < 1) this.setTorn(1); this.openTo = 0.8; this.fearBase = 0; if (!this.souls.visible) { this.souls.visible = true; this.souls.material.uniforms.uFrom.value.copy(this.center); } this.souls.material.uniforms.uT.value = t - 1.1; }
      if (t > 1.6) sag = 0.95 * ease(clamp((t - 1.6) / 5)); if (t > 24) this.souls.visible = false;
    }
    this.sag = damp(this.sag, sag, 3, dt);
    this.inner = damp(this.inner, Math.max(this.open, this.torn * 0.9), 8, dt);

    // who presses next
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      const f = this.fear; this.spawnT = (0.16 + rnd() * 0.4) / (0.12 + f * f * 1.6);
      let used = 0; for (const p of this.press) if (p.on) used++;
      if (used < 2 + f * 6) {
        const p = this.free(), see = this.angleOf(this.toward), calm = f < 0.45, u = see + (rnd() + rnd() - 1) * (rnd() < 0.75 ? 0.22 : 0.5), k = rnd(), lift = (this.seenV() - 0.37) * 0.8;
        // hands reach for you; faces come when it is quiet or when it is very bad
        const tile = k < 0.24 ? 0 : k < 0.46 ? 1 : k < 0.58 ? 2 : k < 0.74 ? 3 : k < 0.83 ? 4 : k < 0.90 ? 5 : k < 0.94 ? 6 : 7, head = tile === 3 || tile === 4 || tile === 7;
        this.put(p, tile, u, lift + (head ? 0.32 + rnd() * 0.15 : 0.23 + rnd() * 0.27), (rnd() - 0.5) * (head ? 0.5 : 1.0), tile === 7 ? 0.50 : head ? 0.38 : 0.31 + rnd() * 0.06,
          (head ? 0.13 : 0.11) + 0.07 * f + rnd() * 0.03, calm ? 0.7 + rnd() * 0.5 : 0.14 + rnd() * 0.12, calm ? 1.1 + rnd() * 1.8 : 0.25 + rnd() * 0.5, calm ? 0.9 : 0.3);
        if (f > 0.55 && rnd() < 0.25) this.cry(f * 0.6);
      }
    }
    const PA = this.u.uPA.value, PB = this.u.uPB.value;
    for (let i = 0; i < N_PRESS; i++) {
      const p = this.press[i];
      if (!p.on) { PA[i].z = 0; continue; }
      p.t += dt; if (p.t > p.push + p.hold + p.rel) { p.on = false; PA[i].z = 0; continue; }
      if (p.t > p.push) p.v -= Math.abs(p.slide) * dt * 0.6;                       // fingers drag down the cloth
      PA[i].set(p.u + p.slide * Math.sin(p.t * 2) * 0.3, p.v, Math.max(0, this.level(p)), p.tile); PB[i].set(Math.cos(p.ang), Math.sin(p.ang), 1 / p.size, p.amp);
    }
    const U = this.u; U.uHitA.value.z += dt; if (U.uHitA.value.z > 1.4) U.uHitA.value.w = 0;
    U.uSkTime.value = this.time; U.uOpen.value = ease(this.open); U.uFull.value = this.full; U.uSag.value = this.sag; U.uFear.value = this.fear; U.uFloor.value = this.floor; U.uBelly.value.copy(this.center);
    U.uFlat.value = this.released ? clamp((this.sag - 0.3) / 0.6) : 0; this.flare = damp(this.flare || 0, this.flareTo || 0, this.flareTo ? 9 : 3, dt); U.uFlare.value = this.flare; U.uGlow.value = this.glow; U.uChar.value = this.char = Math.max(this.char, clamp(this.glow)); U.uInner.value = this.inner; U.uGold.value = this.gold; U.uSnow.value = 1;
    for (let i = 0; i < N_RIP; i++) U.uRW.value[i] = clamp(this.torn * N_RIP - i);
    this.mesh.boundingSphere.center.copy(this.center); this.mesh.boundingSphere.radius = 3.0;
  }
}

/** For test pages and cut scenes that want one of their own. */
export const createSack = (opts) => new Sack(opts);

// ---------------------------------------------------------------- the module

export default function create(G) {
  const sack = new Sack({ scene: G.scene, quality: G.quality || 'high', emit: (n, e) => G.bus.emit(n, e) });
  const gp = new THREE.Vector3(1.7, 2, -8), gy = new THREE.Vector3(0, 1, 0), gq = new THREE.Quaternion(), gs = new THREE.Vector3();
  let lastTorn = 0;

  /** His left fist. The animator writes the node; without it the sack stands beside him. */
  function readGrip() {
    const b = G.boss, node = b?.bones?.gripL || G.bossBody?.bones?.gripL;
    if (node?.isObject3D) {
      node.updateWorldMatrix(true, false); node.matrixWorld.decompose(gp, gq, gs);
      if (isFinite(gp.x) && gp.lengthSq() > 0) { gy.set(0, 1, 0).applyQuaternion(gq); return; }
    }
    if (!b?.pos) return;
    const s = Math.sin(b.yaw || 0), c = Math.cos(b.yaw || 0);
    gp.set(b.pos.x + c * 1.75 + s * 0.2, 2.05, b.pos.z - s * 1.75 + c * 0.2); gy.set(0, 1, 0);
  }

  function step(dt) {
    const b = G.boss, id = b?.move?.id || '';
    readGrip();
    if (b?.pos) { sack.body.set(b.pos.x, 0, b.pos.z); sack.bodyR = b.dead || sack.released ? 0 : 0.95; }
    sack.followWant = id.startsWith('sk_') && !sack.released;                  // these clips aim the bag themselves
    sack.stuck = !!b?.sackOpen && sack.followWant;
    if (b && typeof b.sackTorn === 'number' && b.sackTorn !== lastTorn) { lastTorn = b.sackTorn; if (Math.abs(b.sackTorn - sack.tornTo) > 0.01) sack.setTorn(b.sackTorn); }
    const pl = G.player?.pos; if (pl && sack.burstT < 0) sack.toward.set(pl.x, (pl.y || 0) + 1.3, pl.z);
    sack.sight = !!pl && G.state === 'fight'; if (G.camera) sack.eye.copy(G.camera.position);
    // how frightened they are: of him, always; when he lifts the sack, very
    const near = pl ? clamp(1 - (sack.toward.distanceTo(sack.center) - 1.8) / 4) : 0, wind = b?.move?.stage === 'windup';
    let f = (b?.phase === 2 ? 0.34 : 0.10) + near * 0.30;
    if (wind && (sack.followWant || /grab|gift/.test(id))) f = 0.95; else if (wind) f += 0.12;
    if (b?.staggered) f = 0.75;
    const P = G.player; if (P?.maxHp && P.hp < P.maxHp * 0.3) f += 0.15;         // they see how it stands with you
    if (b?.phase === 2 && sack.glowTo === 0 && sack.burstT < 0 && G.state === 'fight') sack.setGlow(1);
    sack.flareTo = b?.phase === 2 && wind ? (f > 0.9 ? 1 : 0.35) : 0;               // in the second half the fire in there answers his wind-ups
    if (sack.burstT < 0) sack.fearBase = G.state === 'title' ? 0.22 : f;
    sack.step(dt, gp, gy);
  }

  const on = (n, fn) => G.bus.on(n, (e) => { try { fn(e || {}); } catch (err) { G.report?.('boss/sack:' + n, err); } });
  on('boss:hurt', (e) => { if (e.part === 'sack') sack.hit(e.pos, e.heavy ? 1.1 : 0.65, e.dir); });
  on('boss:phase', (e) => { if ((e.n || 2) >= 2) { sack.setGlow(1); sack.setFear(1, 3); } });
  on('boss:stagger', () => { sack.setFear(0.9, 1.5); sack.cheer(1); });
  on('player:deflect', (e) => sack.cheer(0.36 + 0.13 * Math.min(5, e.chain || 1)));      // every clean answer of yours is answered in there, louder as the tune goes on
  on('player:perfect', () => sack.cheer(0.3));
  on('player:death', () => sack.setFear(0.8, 4));                             // they know what comes next
  on('boss:clip', (e) => { if (e.name === 'sack_let_go') sack.setDown(true); else if (e.name === 'sack_grab') sack.setDown(false); });
  on('kill:face', () => sack.setGlow(0.06));                                  // his fire goes out, and the one in the bag with it
  on('kill:letgo', () => sack.release());
  on('kill:dawn', (e) => { // after the cut it stands beside his staff, where the last picture has room for what comes out
    const y = G.boss?.yaw || 0, p = e.pos || G.boss?.pos;
    if (p && !sack.placed) { sack.placeAt(p.x - Math.cos(y) * 3.1 - Math.sin(y) * 0.6, p.z + Math.sin(y) * 3.1 - Math.cos(y) * 0.6); }
    sack.toward.copy(G.camera?.position || sack.toward); sack.burst();
  });
  on('sack:drag', (e) => {
    G.snow?.stamp?.({ type: 'furrow', x: e.from.x, z: e.from.z, x2: e.pos.x, z2: e.pos.z, sx: e.r * 1.05, depth: 0.6, rim: 0.6 });
  });
  on('sack:impact', (e) => {
    const p = e.pos, k = clamp(e.speed / 12);
    if (e.speed > 3.5) G.snow?.stamp?.(p.x, p.z, sack.radius * 1.05, 0.35 + 0.4 * k);
    if (!sack.followWant) G.fx?.burst?.('snow', p, { n: Math.round(8 + 26 * k), speed: 1 + 3 * k, size: 1 });     // its attacks have their own
  });
  on('sack:spill', (e) => {
    const hot = G.boss?.phase === 2 ? 1 : 0;
    if (G.breakables?.debris) { G.breakables.debris('coal', e.pos, { n: 2 * (e.n || 1), dir: e.dir, power: 2.6, spread: 0.5, heat: hot }); G.breakables.debris('gold', e.pos, { n: e.n || 1, dir: e.dir, power: 3, spread: 0.6 }); }
    else G.fx?.burst?.('gift', e.pos, { dir: e.dir, n: e.n || 1, speed: 2.5 });
  });

  return Object.assign(sack, {
    fixed(dt) { step(dt); },
    late(dt) {
      if (!G.simulating) { if (!G.paused) step(Math.min(0.033, G.rdt || 0.016)); }
      else if (dt > 0) { readGrip(); if (!sack.released && !(sack.downK > 0) && isFinite(gp.x)) { const cut = sack.grip.distanceToSquared(gp) > 4; sack.grip.copy(gp); if (cut) sack.settle(); sack.placeBones(); } }   // exactly in the fist, whatever moved it last; a scene that puts him somewhere else takes the sack along
      sack.frame(G.simulating ? dt : G.paused ? 0 : Math.min(0.05, G.rdt || 0.016));
      sack.mesh.visible = sack.released || !(G.boss?.hidden);
      sack.souls.material.uniforms.uPx.value = (G.renderer?.domElement?.height || 1080) * 0.85;
    },
    reset() { lastTorn = 0; Sack.prototype.reset.call(sack, Math.max(0, (G.attempt || 1) - 1)); if (G.boss?.phase === 2) sack.setGlow(1); },
  });
}
