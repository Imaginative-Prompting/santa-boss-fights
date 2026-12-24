// The lump of coal he was going to give you. Chipped, faceted, with fire asleep in its cracks.
// createCoal() -> { object, heat(0..1), bite(0..1), update(time) }   radius ~0.17 m, local space, no lights of its own.
import * as THREE from 'three';

function mulberry(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCoal({ radius = 0.17, seed = 7, detail = 13 } = {}) {
  const rnd = mulberry(seed);
  // A stone is what is left when many planes have cut a ball: gives real broken facets with crisp edges.
  const planes = [];
  for (let i = 0; i < 26; i++) {
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    planes.push([Math.cos(a) * r, z, Math.sin(a) * r, 0.74 + rnd() * 0.26]);
  }
  const chips = [];
  for (let i = 0; i < 9; i++) {
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    chips.push([Math.cos(a) * r, z, Math.sin(a) * r, 0.12 + rnd() * 0.2]);
  }
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    let r = 1.12;
    for (const c of planes) {
      const d = x * c[0] + y * c[1] + z * c[2];
      if (d > 1e-3) r = Math.min(r, c[3] / d);
    }
    // shallow shell-shaped bites, the way coal breaks
    for (const c of chips) {
      const dx = x * r - c[0], dy = y * r - c[1], dz = z * r - c[2];
      const d = Math.hypot(dx, dy, dz);
      if (d < c[3] * 1.6) r -= (1 - d / (c[3] * 1.6)) * c[3] * 0.42;
    }
    r += (Math.sin(x * 31 + y * 17) * Math.sin(y * 29 - z * 23) * Math.sin(z * 27 + x * 13)) * 0.012;
    p.setXYZ(i, x * r * 1.08, y * r * 0.9, z * r);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const uniforms = { uHeat: { value: 0.35 }, uTime: { value: 0 }, uBite: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0x0c0b0d, roughness: 0.34, metalness: 0.05, emissive: 0x000000 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCoal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoal = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vCoal; uniform float uHeat, uTime, uBite;
vec3 cHash(vec3 q){ q = vec3(dot(q,vec3(127.1,311.7,74.7)), dot(q,vec3(269.5,183.3,246.1)), dot(q,vec3(113.5,271.9,124.6))); return fract(sin(q)*43758.5453); }
// distance to the nearest crack between cells
float cracks(vec3 x){
  vec3 n = floor(x), f = fract(x), mr = vec3(0.); float md = 8.;
  for(int k=-1;k<=1;k++) for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 g = vec3(float(i),float(j),float(k)); vec3 r = g + cHash(n+g)*.85 - f; float d = dot(r,r); if(d<md){ md=d; mr=r; } }
  float e = 8.;
  for(int k=-1;k<=1;k++) for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 g = vec3(float(i),float(j),float(k)); vec3 r = g + cHash(n+g)*.85 - f; vec3 df = r-mr; if(dot(df,df)>1e-4) e = min(e, dot(.5*(mr+r), normalize(df))); }
  return e;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  // bend the space first, so the cracks wander like cracks and not like a honeycomb
  vec3 cW = vCoal + .16*sin(vCoal.yzx*5.3 + 1.7) + .07*sin(vCoal.zxy*13.1 + 4.2);
  float cBig = cracks(cW*vec3(1.5,2.3,1.7) + 3.7);
  float cFine = cracks(cW*5.7 + 11.);
  float cAlive = smoothstep(-.35, .75, sin(vCoal.x*3.1+1.2)*sin(vCoal.y*2.7+.4)+.6*sin(vCoal.z*4.3+vCoal.x*2.));
  diffuseColor.rgb *= .6 + .7*fract(sin(dot(floor(vCoal*5.), vec3(12.9,78.2,37.7)))*4375.5);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(.26, .62, smoothstep(.0,.25,cFine));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    float w = mix(.01, .075, uHeat) * (.35 + 1.1*cAlive);
    float hot = (1. - smoothstep(w*.25, w, cBig)) * (.18 + .82*max(cAlive, uHeat*uHeat*.7));
    float vein = (1. - smoothstep(.0, .05 + .05*uHeat, cFine)) * smoothstep(.25,.0,cBig) * cAlive;
    float breath = .72 + .28*sin(uTime*2.3 + vCoal.x*4. + vCoal.y*3.) ;
    float fl = .85 + .15*sin(uTime*17. + vCoal.z*9.)*sin(uTime*11.3);
    vec3 deep = vec3(.85,.07,.01), mid = vec3(1.,.27,.035), core = vec3(1.,.72,.32);
    vec3 col = mix(deep, mid, hot) * (hot*3.4 + vein*1.1) + core*pow(hot,3.)*4.5*uHeat;
    totalEmissiveRadiance += col * breath * fl * smoothstep(0.,.25,uHeat) * (.5+uHeat);
    // glow creeping under the skin of the whole lump when it is hot
    totalEmissiveRadiance += deep * .5 * uHeat*uHeat * smoothstep(.35,.0,cBig);
  }`);
  };
  mat.customProgramCacheKey = () => 'coal-v2';

  const object = new THREE.Mesh(geo, mat);
  object.name = 'coal';
  object.scale.setScalar(radius);
  object.castShadow = false;
  object.frustumCulled = false;

  return {
    object,
    heat(v) { uniforms.uHeat.value = Math.max(0, Math.min(1, v)); },
    bite(v) { object.scale.setScalar(radius * (1 - 0.55 * Math.max(0, Math.min(1, v)))); },
    update(time) { uniforms.uTime.value = time; },
  };
}
