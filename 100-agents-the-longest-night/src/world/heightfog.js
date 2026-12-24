// The air of the arena, inside every built-in material: distance haze in the colour of the horizon,
// ankle-deep mist that drifts in banks, a soft glow towards the moon, and round halos of light
// (the candle tree, his inner fire, explosions). No extra draw calls, correct on transparent things too.
//
// It rewrites three's own fog shader chunks, so any material with fog:true (the default) gets it as soon as
// scene.fog is a FogExp2. Additive materials (glows, fire, sparks): set material.fog = false.
// Own ShaderMaterial: fog:true + uniforms merged with THREE.UniformsLib.fog + the four usual fog chunks.
//
//   import { heightFog } from './heightfog.js'
//   heightFog.setMood('title'|'p1'|'p2'|'dead'|'won', seconds)
//   heightFog.flash(x, y, z, power, color, seconds)     light bursts in the air around an explosion
//   heightFog.uniforms                                  shared, live
import * as THREE from 'three';

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const vec = (...v) => new Float32Array(v);

// haze: density per metre, transmittance that always remains, metres before it starts, on/off
const A = vec(0.0138, 0.2, 5, 1);
// mist: density at the ground, falloff per metre, how strongly it comes in banks, time
const B = vec(0.05, 1.0, 0.85, 0);
// banks: drift x, z; moon glow strength, tightness
const C = vec(0, 0, 0.5, 7);
const MIST = vec(0, 0, 0);
const MOON = vec(0, 0, 0);
const MOON_DIR = vec(-0.53, 0.36, -0.75);
// halos: [x, y, z, softness][r, g, b, -] for the tree, him, one flash
const L = new Float32Array(24);
// where a slam has blown the mist away: x, z, radius, how much
const HOLE = vec(0, 0, 1, 0);

export const uniforms = {
  uHfA: { value: A }, uHfB: { value: B }, uHfC: { value: C },
  uHfMist: { value: MIST }, uHfMoon: { value: MOON }, uHfMoonDir: { value: MOON_DIR },
  uHfL: { value: L }, uHfHole: { value: HOLE },
};

export const fogGLSL = /* glsl */`
uniform vec4 uHfA; uniform vec4 uHfB; uniform vec4 uHfC;
uniform vec3 uHfMist; uniform vec3 uHfMoon; uniform vec3 uHfMoonDir;
uniform vec4 uHfL[6];
uniform vec4 uHfHole;
float hfBank(vec2 p) {
  p -= uHfC.xy;
  float t = uHfB.w;
  float a = sin(p.x * 0.113 + 1.7 * sin(p.y * 0.083 + t * 0.05));
  float b = sin(p.y * 0.137 + 1.9 * sin(p.x * 0.061 - t * 0.04) + 1.3);
  float c = sin((p.x + p.y) * 0.31 + a * 1.3 + t * 0.11);
  return clamp(0.5 + 0.3 * (a + b) + 0.2 * c, 0.0, 1.6);
}
float hfAir(vec3 ro, vec3 rd, float d, vec4 l) {
  vec3 q = ro - l.xyz;
  float b = dot(rd, q);
  float s = inversesqrt(max(dot(q, q) - b * b, 0.0) + l.w);
  return s * (atan((d + b) * s) - atan(b * s));
}
vec3 hfApply(vec3 col, vec3 haze, vec3 ro, vec3 wp) {
  vec3 rd = wp - ro;
  float d = length(rd);
  rd /= max(d, 1e-4);
  float toMoon = pow(max(dot(rd, uHfMoonDir), 0.0), uHfC.w);
  vec3 glow = uHfMoon * toMoon * uHfC.z;
  float T = uHfA.y + (1.0 - uHfA.y) * exp(-max(0.0, d - uHfA.z) * uHfA.x);
  col = col * T + (haze + glow) * (1.0 - T);
  float y0 = max(ro.y, 0.0) * uHfB.y, y1 = max(wp.y, 0.0) * uHfB.y, dy = y1 - y0;
  float m = abs(dy) > 0.004 ? (exp(-y0) - exp(-y1)) / dy : exp(-y0);
  float bank = mix(1.0, 0.5 * (hfBank(wp.xz) + hfBank(ro.xz + rd.xz * d * 0.6)), uHfB.z);
  bank *= 1.0 - uHfHole.w * (1.0 - smoothstep(0.55, 1.0, length(wp.xz - uHfHole.xy) / uHfHole.z));
  m = 1.0 - exp(-uHfB.x * m * min(d, 90.0) * bank);
  col = mix(col, uHfMist + glow * 0.6, m * 0.85);
  col += uHfL[1].rgb * hfAir(ro, rd, d, uHfL[0]);
  col += uHfL[3].rgb * hfAir(ro, rd, d, uHfL[2]);
  col += uHfL[5].rgb * hfAir(ro, rd, d, uHfL[4]);
  return col;
}`;

let installed = false;
function install() {
  if (installed) return;
  installed = true;
  const S = THREE.ShaderChunk;
  S.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorld;
#endif`;
  S.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorld = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz );
#endif`;
  S.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorld;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  ${fogGLSL}
#endif`;
  S.fog_fragment = `#ifdef USE_FOG
  if ( uHfA.w > 0.5 ) {
    gl_FragColor.rgb = hfApply( gl_FragColor.rgb, fogColor, cameraPosition, vFogWorld );
  } else {
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  }
#endif`;
  // typed arrays are handed on by reference when three clones uniforms: one write here reaches every material
  Object.assign(THREE.UniformsLib.fog, uniforms);
  for (const name in THREE.ShaderLib) {
    const u = THREE.ShaderLib[name].uniforms;
    if (u && u.fogColor) for (const k in uniforms) u[k] = { value: uniforms[k].value };
  }
}
install();

// ---------- moods ----------
// haze colour, mist colour, moon glow, then: haze density, remaining contrast, mist density, bank strength, moon glow strength,
// tree halo (colour, power), his halo (colour, power)
const mood = (haze, mist, moon, k, rest, md, bank, mg, tree, tp, him, hp) =>
  [...lin(haze), ...lin(mist), ...lin(moon), k, rest, md, bank, mg, ...lin(tree).map((v) => v * tp), ...lin(him).map((v) => v * hp)];
const MOODS = {
  title: mood('#1c2c4e', '#2e4369', '#7f9bd8', 0.0118, 0.22, 0.044, 0.90, 0.20, '#ffb45a', 0.15, '#ff6a1e', 0),
  p1:    mood('#1c2c4e', '#2c4066', '#7f9bd8', 0.0118, 0.20, 0.034, 0.85, 0.17, '#ffb45a', 0.13, '#ff6a1e', 0),
  p2:    mood('#262a38', '#2a3042', '#4a3a3c', 0.0135, 0.18, 0.036, 0.95, 0.14, '#ff8a34', 0.07, '#ff6a1e', 0.07),
  dead:  mood('#121a2e', '#1f2b45', '#6f86b8', 0.0200, 0.12, 0.076, 0.70, 0.16, '#ffb45a', 0.08, '#ff6a1e', 0),
  won:   mood('#2a3a5c', '#3c4a68', '#ffd3a0', 0.0070, 0.38, 0.020, 0.85, 0.25, '#ffc27a', 0.12, '#ff6a1e', 0),
};
const now = MOODS.title.slice();
let from = now.slice(), to = MOODS.title, k = 1, rate = 1;

const hole = { want: 1, age: 99, amount: 0 };
const flashAt = { power: 0, dur: 1, age: 9, c: [1, 0.6, 0.3] };

export const heightFog = {
  uniforms,
  color: new THREE.Color(),
  treePos: [0, 11, -34],

  setMood(name, seconds = 2) {
    const m = MOODS[name];
    if (!m) return;
    if (seconds <= 0) { for (let i = 0; i < now.length; i++) now[i] = m[i]; k = 1; to = m; return; }
    if (to === m) return;
    for (let i = 0; i < now.length; i++) from[i] = now[i];
    to = m; k = 0; rate = 1 / seconds;
  },

  flash(x, y, z, power = 1, color = null, seconds = 0.5) {
    L[16] = x; L[17] = y; L[18] = z;
    flashAt.power = power; flashAt.dur = Math.max(0.05, seconds); flashAt.age = 0;
    if (color) { const c = color.isColor ? color : tmp.set(color); flashAt.c[0] = c.r; flashAt.c[1] = c.g; flashAt.c[2] = c.b; }
    else { flashAt.c[0] = 1; flashAt.c[1] = 0.55; flashAt.c[2] = 0.22; }
  },

  // where the sky glows through the haze: the moon, or the rising sun (dawn 0..1)
  setGlow(dir, dawn = 0) {
    MOON_DIR[0] = dir.x; MOON_DIR[1] = dir.y; MOON_DIR[2] = dir.z;
    this.dawn = dawn;
  },

  // a slam blows the mist away; it creeps back within a few seconds
  clear(x, z, radius = 8, amount = 1) {
    HOLE[0] = x; HOLE[1] = z; hole.want = Math.max(1, radius); hole.age = 0; hole.amount = amount;
  },

  // boss: {x, y, z} of his chest; fire 0..1: how much he glows right now
  update(dt, time, driftX, driftZ, boss, fire = 1, warm = 1) {
    if (k < 1) {
      k = Math.min(1, k + dt * rate);
      const e = k * k * (3 - 2 * k);
      for (let i = 0; i < now.length; i++) now[i] = from[i] + (to[i] - from[i]) * e;
    }
    this.color.setRGB(now[0], now[1], now[2]);
    MIST[0] = now[3]; MIST[1] = now[4]; MIST[2] = now[5];
    MOON[0] = now[6]; MOON[1] = now[7]; MOON[2] = now[8];
    A[0] = now[9]; A[1] = now[10];
    B[0] = now[11]; B[2] = now[12]; B[3] = time;
    C[2] = now[13]; C[3] = 11;
    // morning in two colours: gold only close around the sun, everything turned away from it keeps the blue of the night
    const dn = this.dawn || 0;
    if (dn > 0) {
      const up = Math.max(0, (dn - 0.35) / 0.65), d = up * up * (3 - 2 * up), n = Math.min(1, dn * 1.4);
      this.color.setRGB(now[0] + (0.080 - now[0]) * n, now[1] + (0.118 - now[1]) * n, now[2] + (0.20 - now[2]) * n);
      MIST[0] += (0.105 - MIST[0]) * n; MIST[1] += (0.140 - MIST[1]) * n; MIST[2] += (0.22 - MIST[2]) * n;
      if (dn >= 0.35) { MOON[0] = 0.92; MOON[1] = 0.47; MOON[2] = 0.15; C[2] = d; C[3] = 22; }
      else C[2] *= 1 - dn / 0.35;
    }
    C[0] = driftX * 0.45; C[1] = driftZ * 0.45;
    const fl = 1 + 0.05 * Math.sin(time * 7.3) + 0.04 * Math.sin(time * 11.9 + 1);
    L[0] = this.treePos[0]; L[1] = this.treePos[1]; L[2] = this.treePos[2]; L[3] = 14;
    L[4] = now[14] * fl * warm; L[5] = now[15] * fl * warm; L[6] = now[16] * fl * warm;
    if (boss) { L[8] = boss.x; L[9] = boss.y; L[10] = boss.z; }
    L[11] = 0.35;
    L[12] = now[17] * fl * fire; L[13] = now[18] * fl * fire; L[14] = now[19] * fl * fire;
    hole.age += dt;
    HOLE[2] = hole.want * (1.02 - Math.exp(-hole.age * 4));
    HOLE[3] = hole.age < 9 ? hole.amount * Math.min(1, hole.age * 12) * Math.max(0, 1 - hole.age / 9) : 0;
    flashAt.age += dt;
    const f = flashAt.age < flashAt.dur ? flashAt.power * Math.pow(1 - flashAt.age / flashAt.dur, 2) : 0;
    L[19] = 0.25;
    L[20] = flashAt.c[0] * f; L[21] = flashAt.c[1] * f; L[22] = flashAt.c[2] * f;
  },
};
const tmp = new THREE.Color();
heightFog.update(0, 0, 0, 0, null);

export default heightFog;
