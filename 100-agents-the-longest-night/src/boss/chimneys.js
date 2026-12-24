// @module key=chimneys order=66
// Brick chimneys that burst out of the snow: in phase 2 he travels through them.
// Every brick is an instance with its own small rigid body, so a chimney can be smashed at any height.
// Also here: the burning mark on the snow that shows where he will come down.
import * as THREE from 'three';
import { groundHeight } from '../world/terrain.js';
import { camFadeUniform, CAMFADE_GLSL } from '../camfade.js';

const MAX = 3;                              // chimneys alive at once
const COURSES = 12, ROW = 0.30;              // rows of bricks and their height
const HALF = 1.27, DEEP = 0.40;             // outer half width, wall thickness
const LONG = 4;                             // bricks per side and row
const PER = COURSES * LONG * 4 + 8;         // + 8 cap stones
const TOP = COURSES * ROW + 0.27;
const BW = 0.505, BH = 0.262, BD = 0.40;    // one brick
const N = MAX * PER;

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e0 = new THREE.Euler();
const m0 = new THREE.Matrix4(), s0 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// A box with cut edges, flat shaded. 44 triangles.
function brickGeometry(w, h, d, c) {
  const X = w / 2, Y = h / 2, Z = d / 2, out = [];
  const P = (x, y, z, a) => (a === 0 ? [x * X, y * (Y - c), z * (Z - c)] : a === 1 ? [x * (X - c), y * Y, z * (Z - c)] : [x * (X - c), y * (Y - c), z * Z]);
  const tri = (a, b, e) => {
    const n = [0, 1, 2].map((i) => {
      const j = (i + 1) % 3, k = (i + 2) % 3;
      return (b[j] - a[j]) * (e[k] - a[k]) - (b[k] - a[k]) * (e[j] - a[j]);
    });
    const s = n[0] * (a[0] + b[0] + e[0]) + n[1] * (a[1] + b[1] + e[1]) + n[2] * (a[2] + b[2] + e[2]);
    out.push(...a, ...(s > 0 ? b : e), ...(s > 0 ? e : b));
  };
  const quad = (a, b, e, f) => { tri(a, b, e); tri(a, e, f); };
  const S = [-1, 1];
  for (const s of S) {
    quad(P(s, -1, -1, 0), P(s, 1, -1, 0), P(s, 1, 1, 0), P(s, -1, 1, 0));
    quad(P(-1, s, -1, 1), P(1, s, -1, 1), P(1, s, 1, 1), P(-1, s, 1, 1));
    quad(P(-1, -1, s, 2), P(1, -1, s, 2), P(1, 1, s, 2), P(-1, 1, s, 2));
    for (const t of S) {
      quad(P(s, t, -1, 0), P(s, t, 1, 0), P(s, t, 1, 1), P(s, t, -1, 1));
      quad(P(-1, s, t, 1), P(1, s, t, 1), P(1, s, t, 2), P(-1, s, t, 2));
      quad(P(s, -1, t, 0), P(s, 1, t, 0), P(s, 1, t, 2), P(s, -1, t, 2));
      for (const u of S) tri(P(s, t, u, 0), P(s, t, u, 1), P(s, t, u, 2));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

// The mortar behind the bricks (hollow, square) and the bed of coals inside.
function coreGeometry() {
  const p = [], kind = [];
  const o = HALF - 0.06, i = HALF - DEEP + 0.05, h = COURSES * ROW;
  const quad = (a, b, c, d, k) => { p.push(...a, ...b, ...c, ...a, ...c, ...d); for (let n = 0; n < 6; n++) kind.push(k); };
  const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let s = 0; s < 4; s++) {
    const a = C[s], b = C[(s + 1) % 4];
    quad([a[0] * o, 0, a[1] * o], [b[0] * o, 0, b[1] * o], [b[0] * o, h, b[1] * o], [a[0] * o, h, a[1] * o], 0);
    quad([a[0] * i, 0, a[1] * i], [b[0] * i, 0, b[1] * i], [b[0] * i, h, b[1] * i], [a[0] * i, h, a[1] * i], 1);
  }
  quad([i, 0.55, i], [i, 0.55, -i], [-i, 0.55, -i], [-i, 0.55, i], 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  return g;
}

const NOISE = /* glsl */`
float cHash(vec3 p){ p = fract(p*.3183099+vec3(.1,.17,.13)); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float cNoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(cHash(i),cHash(i+vec3(1,0,0)),f.x),mix(cHash(i+vec3(0,1,0)),cHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(cHash(i+vec3(0,0,1)),cHash(i+vec3(1,0,1)),f.x),mix(cHash(i+vec3(0,1,1)),cHash(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

export default function create(G) {
  const uTime = { value: 0 };

  // ---- bricks
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  brickMat.name = 'chimney-brick';
  brickMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aHeat; varying vec3 vChP; varying vec3 vChN; varying vec3 vChWN; varying vec3 vChWP; varying vec4 vChHeat;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vChP = position; vChN = normal; vChHeat = aHeat;
        #ifdef USE_INSTANCING
          vChWN = normalize(mat3(instanceMatrix) * normal); vChWP = (instanceMatrix * vec4(position, 1.)).xyz;
        #else
          vChWN = normal; vChWP = position;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec3 vChP; varying vec3 vChN; varying vec3 vChWN; varying vec3 vChWP; varying vec4 vChHeat;
        float chBump; float chSnow; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float a = cNoise(vChP*8. + vChHeat.y*41.), b = cNoise(vChP*34. + vChHeat.y*13.);
          vec3 e = abs(vChP) / vec3(${(BW / 2).toFixed(4)}, ${(BH / 2).toFixed(4)}, ${(BD / 2).toFixed(4)});
          float hi = max(e.x, max(e.y, e.z)), lo = min(e.x, min(e.y, e.z)), mid = e.x + e.y + e.z - hi - lo;
          vec3 c = diffuseColor.rgb * (.85 + 1.05*a + .5*(b-.5));
          c = mix(c, c*1.7 + .012, smoothstep(.84, 1., mid) * (.35 + .65*b));           // worn edges
          float soot = smoothstep(1.6, 4.0, vChWP.y + a*1.1) * .55;
          c = mix(c, vec3(.0085, .0072, .0068), soot);
          chSnow = smoothstep(.5, .8, normalize(vChWN).y + (a-.5)*.55);
          c = mix(c, vec3(.36, .44, .60), chSnow*.92);
          diffuseColor.rgb = c; chBump = b*.55 + a*.9; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          float k = .022 * (1. - .7*chSnow); vec2 dh = vec2(dFdx(chBump), dFdy(chBump)) * k;
          vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
          vec3 nn = abs(det)*normal - sign(det)*(dh.x*r1 + dh.y*r2); if (dot(nn, nn) > 1e-20) normal = normalize(nn); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float deep = clamp(.5 - vChP.z/${BD.toFixed(3)}, 0., 1.);
          float flue = max(-vChN.z, 0.);                                                  // looks into the fire
          float gap = (1. - abs(vChN.z)) * deep * deep * (1. - step(.4, vChN.x * vChHeat.z)) * (1. - vChHeat.w * step(.4, abs(vChN.y)));                                   // light in the joints
          float fl = .78 + .22*sin(uTime*9. + vChHeat.y*6. + vChWP.y*4.);
          totalEmissiveRadiance += vec3(1., .22, .035) * vChHeat.x * fl * (flue*3.2 + gap*2.2); }`);
  };
  const brickGeo = brickGeometry(BW, BH, BD, 0.022);
  const heat = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);     // glow, seed, which end shows at a corner, cap stone
  heat.setUsage(THREE.DynamicDrawUsage);
  brickGeo.setAttribute('aHeat', heat);
  const bricks = new THREE.InstancedMesh(brickGeo, brickMat, N);
  bricks.name = 'chimney-bricks';
  bricks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bricks.frustumCulled = false; bricks.castShadow = true; bricks.receiveShadow = true; bricks.visible = false;

  // ---- mortar + coals
  const coreMat = new THREE.ShaderMaterial({
    name: 'chimney-core', side: THREE.DoubleSide, uniforms: { uTime, uCamFade: camFadeUniform },
    vertexShader: `attribute float aKind; attribute vec4 aCore; varying vec3 vP; varying vec3 vV; varying float vK; varying vec4 vC;
      void main(){ vP = position; vK = aKind; vC = aCore; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.); vV = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; varying vec3 vP; varying vec3 vV; varying float vK; varying vec4 vC; ${NOISE} ${CAMFADE_GLSL}
      void main(){
        camFadeCut(vV);                                                                   // makes way when it stands between the lens and you
        float n = cNoise(vP*vec3(5.,5.,5.) + vC.z*19.);
        if (vP.y > vC.y - .10 + (n-.5)*.35 && vC.y < ${(COURSES * ROW - 0.01).toFixed(2)}) discard;
        if (vC.y < .05) discard;
        float f = cNoise(vec3(vP.x*3., vP.y*2.4 - uTime*2.2, vP.z*3.) + vC.z*7.);
        float g = cNoise(vec3(vP.x*7., vP.y*6. - uTime*3.4, vP.z*7.));
        vec3 hot = mix(vec3(1.,.16,.02), vec3(1.,.55,.16), g);
        float lit = vC.x * (vK < .5 ? (.35 + 1.5*f*f)*2.6 : vK < 1.5 ? (.4 + f)*1.8*(1.15 - vP.y/3.) : (.25 + 3.*g*g)*3.4);
        gl_FragColor = vec4(vec3(.0075,.0068,.0078)*(.5+n) + hot*lit, 1.);
      }`,
  });
  const coreGeo = coreGeometry();
  const core = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  core.setUsage(THREE.DynamicDrawUsage);
  coreGeo.setAttribute('aCore', core);
  const cores = new THREE.InstancedMesh(coreGeo, coreMat, MAX);
  cores.name = 'chimney-cores'; cores.frustumCulled = false; cores.visible = false;
  cores.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // ---- burning mark on the snow
  const RINGS = 12, SEG = 40;
  const markGeo = new THREE.BufferGeometry();
  {
    const p = [], uv = [], ix = [];
    for (let r = 0; r <= RINGS; r++) for (let s = 0; s < SEG; s++) {
      const a = (s / SEG) * Math.PI * 2, k = r / RINGS;
      p.push(Math.sin(a) * k, 0, Math.cos(a) * k); uv.push(Math.sin(a) * k, Math.cos(a) * k);
      if (r < RINGS) { const i = r * SEG + s, j = r * SEG + ((s + 1) % SEG); ix.push(i, i + SEG, j, j, i + SEG, j + SEG); }
    }
    markGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    markGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    markGeo.setIndex(ix);
  }
  const markFrag = `uniform float uTime, uGrow, uLock, uCool, uSeed; varying vec2 vUv;
    vec2 h2(vec2 p){ p = vec2(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
    float n2(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y); }
    float cracks(vec2 p){ vec2 n=floor(p), f=fract(p); vec2 mg, mr; float md=8.;
      for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j), o=h2(n+g), r=g+o-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;} }
      md=8.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j), o=h2(n+g), r=g+o-f; vec2 e=r-mr; if(dot(e,e)>.0001) md=min(md, dot(.5*(mr+r), normalize(e))); }
      return md; }
    void main(){
      vec2 u = vUv + (n2(vUv*5.+uSeed)-.5)*.10; float r = length(u); if (r > 1.) discard;
      float hot = 1. - uCool;
      float w = cracks(u*3.6 + uSeed*7.);
      float open = smoothstep(uGrow + .06, uGrow - .25, r);                    // the cracks run outwards
      float wd = mix(.016, .066, n2(u*4.3 + uSeed*3.)) * mix(1.35, .7, r);           // wide where he will land, hairlines at the edge
      float line = smoothstep(wd, wd*.2, w) * open, glow = smoothstep(.30, .0, w) * open;
      float side = abs(r - .94), live = n2(vec2(atan(u.x,u.y+1e-5)*9., uTime*3.+uSeed));
      float rim = smoothstep(.034, .008, side) * (.45 + .75*live) + smoothstep(.16, .0, side)*.13;     // a burning thread and its light
      float beat = .72 + .28*sin(uTime*mix(9., 34., uLock));
      vec3 ember = mix(vec3(1.,.17,.025), vec3(1.,.60,.24), clamp(uLock*(.25 + .6*line) + line*.2, 0., 1.));
      float heat = (line*mix(3.6,9.,uLock) + glow*mix(.32,1.0,uLock)) * beat + rim*mix(2.2,7.,uLock)*(1.-uCool);
      heat *= hot*hot;
      float dark = smoothstep(1., .15, r) * (.35 + .4*uGrow) + smoothstep(.09, .02, side)*.5;
      dark *= (.8 + .4*n2(u*9.)) * smoothstep(1., .55, uCool);
      gl_FragColor = vec4(ember*heat*smoothstep(1., .9, r) + vec3(.008,.007,.007)*dark, clamp(dark,0.,.85));
    }`;
  const marks = [0, 1].map((i) => {
    const mat = new THREE.ShaderMaterial({
      name: 'chimney-mark', transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      uniforms: { uTime, uGrow: { value: 0 }, uLock: { value: 0 }, uCool: { value: 0 }, uSeed: { value: i * 3.7 + 0.4 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: markFrag,
    });
    const geo = markGeo.clone();
    geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'chimney-mark'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 3;
    G.scene.add(mesh);
    return { mesh, u: mat.uniforms, on: false, cooling: 0, coolTime: 3, r: 3, x: 0, z: 0 };
  });
  G.scene.add(bricks, cores);

  // ---- state
  const px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
  const vx = new Float32Array(N), vy = new Float32Array(N), vz = new Float32Array(N);
  const wx = new Float32Array(N), wy = new Float32Array(N), wz = new Float32Array(N);
  const lx = new Float32Array(N), ly = new Float32Array(N), lz = new Float32Array(N), ry = new Float32Array(N), rj = new Float32Array(N);
  const sx = new Float32Array(N), sy = new Float32Array(N), sz = new Float32Array(N);
  const quat = Array.from({ length: N }, () => new THREE.Quaternion());
  const mode = new Uint8Array(N);          // 0 hidden, 1 in the wall, 2 flying, 3 lying, 4 sinking away
  const age = new Float32Array(N), row = new Uint8Array(N);
  let dirty = true, busy = false;

  let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const span = (a, b) => a + rnd() * (b - a);

  // Where each brick sits in its chimney. Rows turn round alternately, like real masonry.
  const colour = new THREE.Color(), tones = [0x4b3b39, 0x3d3136, 0x5a4840, 0x352e34, 0x4a3d42, 0x63504a];
  for (let c = 0; c < MAX; c++) {
    let i = c * PER;
    for (let k = 0; k < COURSES; k++) for (let a = 0; a < 4; a++) for (let b = 0; b < LONG; b++, i++) {
      const run = 2 * HALF - DEEP, step = run / LONG, flip = k % 2 ? 1 : -1;
      const along = flip * (-HALF + step * (b + 0.5)), out = HALF - DEEP / 2 + span(-0.028, 0.034) + (k === COURSES - 1 ? 0.10 : k === COURSES - 2 ? 0.05 : k === 0 ? 0.07 : 0), t = (a * Math.PI) / 2;
      lx[i] = Math.cos(t) * along + Math.sin(t) * out; lz[i] = -Math.sin(t) * along + Math.cos(t) * out;
      ly[i] = (k + 0.5) * ROW + span(-0.008, 0.008);
      ry[i] = t; rj[i] = span(-0.035, 0.035); row[i] = k;
      sx[i] = span(0.93, 1.02); sy[i] = span(0.93, 1.03); sz[i] = 1;
      bricks.setColorAt(i, colour.set(tones[(rnd() * tones.length) | 0]).multiplyScalar(span(0.8, 1.2)));
      heat.setXYZW(i, 0, rnd(), b === 0 ? -flip : 0, 0);
    }
    for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++, i++) {        // cap stones, wider than the shaft
      const h = HALF + 0.24, d = 0.66, step = (2 * h - d) / 2, t = (a * Math.PI) / 2, along = -h + step * (b + 0.5), out = h - d / 2 + span(-0.03, 0.03);
      lx[i] = Math.cos(t) * along + Math.sin(t) * out; lz[i] = -Math.sin(t) * along + Math.cos(t) * out;
      ly[i] = COURSES * ROW + 0.14; ry[i] = t; rj[i] = span(-0.03, 0.03); row[i] = COURSES;
      sx[i] = (step / BW) * 0.97; sy[i] = 1.06; sz[i] = d / BD;
      bricks.setColorAt(i, colour.set(0x5d667a).multiplyScalar(span(0.75, 1.1)));
      heat.setXYZW(i, 0, rnd(), b === 0 ? -1 : 0, 1);
    }
  }

  const list = Array.from({ length: MAX }, (_, i) => ({
    i, state: 'none', t: 0, x: 0, z: 0, yaw: 0, y: 0, delay: 0, real: false, glow: 0, glowTo: 0, shake: 0, top: 0, keep: 0, smoke: 0, hitAt: -1, collider: { x: 0, z: 0, r: 1.5, h: TOP, on: false },
  }));

  const ground = (x, z) => Math.max(0.03, G.snow?.height?.(x, z) ?? groundHeight(x, z));     // never below the ice of the pond
  const play = (name, pos, gain = 1, rate = 1) => G.audio?.play?.(name, { pos, gain, rate });
  const block = (c, on) => {                              // others walk round it
    if (c.collider.on === on) return;
    c.collider.on = on;
    const arr = G.world?.colliders || G.layout?.colliders || (G.colliders ||= []);
    const at = arr.indexOf(c.collider);
    if (on && at < 0) { c.collider.x = c.x; c.collider.z = c.z; c.collider.h = c.top; arr.push(c.collider); }
    if (!on && at >= 0) arr.splice(at, 1);
  };

  function put(i, x, y, z, q, k = 1) {
    m0.compose(v0.set(x, y, z), q, s0.set(sx[i] * k, sy[i] * k, sz[i] * k));
    bricks.setMatrixAt(i, m0);
  }
  function hide(i) { mode[i] = 0; m0.makeScale(0, 0, 0); bricks.setMatrixAt(i, m0); }

  function placeWall(c) {
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), j = c.shake;
    for (let i = c.i * PER, e = i + PER; i < e; i++) {
      if (mode[i] !== 1) continue;
      const w = j * (0.4 + row[i] * 0.12);
      const x = c.x + lx[i] * cs + lz[i] * sn + (rnd() - 0.5) * w, z = c.z - lx[i] * sn + lz[i] * cs + (rnd() - 0.5) * w;
      const y = c.y + ly[i] + (rnd() - 0.5) * w * 0.5;
      q0.setFromEuler(e0.set(rj[i] * 0.4, c.yaw + ry[i] + rj[i], rj[i] * 0.6));
      px[i] = x; py[i] = y; pz[i] = z; quat[i].copy(q0);
      put(i, x, y, z, q0);
    }
    dirty = true;
  }

  function release(c) {
    for (let i = c.i * PER, e = i + PER; i < e; i++) hide(i);
    c.state = 'none'; c.glow = c.glowTo = c.shake = 0; c.top = 0; block(c, false); dirty = true;
  }

  // Bricks from row `from` upwards fly off.
  function scatter(c, from, dir, power) {
    for (let i = c.i * PER, e = i + PER; i < e; i++) {
      if (mode[i] !== 1 || row[i] < from) continue;
      mode[i] = 2; age[i] = 0;
      const ox = px[i] - c.x, oz = pz[i] - c.z, l = Math.hypot(ox, oz) || 1, k = power * span(0.55, 1.25), up = 0.35 + (row[i] / COURSES) * 0.9;
      vx[i] = (ox / l) * k * 4.6 + (dir ? dir.x * power * span(2, 6) : 0);
      vz[i] = (oz / l) * k * 4.6 + (dir ? dir.z * power * span(2, 6) : 0);
      vy[i] = k * 6.2 * up + span(0, 2);
      wx[i] = span(-9, 9); wy[i] = span(-7, 7); wz[i] = span(-9, 9);
    }
    busy = dirty = true;
  }

  const api = {
    list, TOP, HALF, ROW,

    /** One chimney breaks out of the ground after `delay` seconds. real: he is in this one. */
    spawn(x, z, { yaw = 0, real = false, delay = 0 } = {}) {
      const c = list.find((o) => o.state === 'none') || list.find((o) => o.state === 'gone') || list[0];
      release(c);
      Object.assign(c, { state: 'wait', t: 0, x, z, yaw, delay, real, glow: 0, glowTo: 0.8, y: -TOP - 0.5, top: TOP, keep: COURSES + 1, smoke: 0, hitAt: -1, shake: 0 });
      for (let i = c.i * PER, e = i + PER; i < e; i++) mode[i] = 1;
      G.snow?.stamp?.(x, z, 1.9, 0.12);
      bricks.visible = cores.visible = true;
      placeWall(c);
      return c;
    },

    glow(c, v) { c.glowTo = v; },

    /** The upper part flies off, `keep` rows stay as a stump. */
    blast(c, { dir = null, power = 1, keep = 3 } = {}) {
      if (c.state === 'none' || c.state === 'gone') return;
      if (c.y < -0.05) { c.y = 0; placeWall(c); }
      scatter(c, keep, dir, power);
      c.keep = keep; c.top = keep * ROW; c.state = 'stump'; c.t = 0; c.collider.h = c.top;
      v1.set(c.x, 1.9, c.z);
      play('brickSmash', v1, 1); play('columnCrack', v1, 0.6);
      G.fx?.burst?.('soot', v1, { n: 26, speed: 5, size: 1.2 });
      G.fx?.burst?.('embers', v1, { n: 40, speed: 8 });
      G.fx?.burst?.('snow', v1, { n: 18, speed: 5 });
      G.cam?.shake?.(0.45 * power, 0.4);
    },

    /** Nothing stays standing. */
    burst(c, { dir = null, power = 1.2 } = {}) {
      if (c.state === 'none' || c.state === 'gone') return;
      if (c.y < -0.05 && c.state !== 'wait') { c.y = 0; placeWall(c); }
      scatter(c, 0, dir, power);
      c.state = 'gone'; c.t = 0; c.top = 0; c.glowTo = 0; block(c, false);
      v1.set(c.x, 1.1, c.z);
      play('brickSmash', v1, 1, 0.9);
      G.fx?.burst?.('soot', v1, { n: 34, speed: 6, size: 1.5 });
      G.fx?.burst?.('embers', v1, { n: 50, speed: 9 });
      G.fx?.burst?.('snow', v1, { n: 26, speed: 6 });
      G.cam?.shake?.(0.5 * power, 0.45);
    },

    /** Goes back down into the snow. */
    sink(c, delay = 0) {
      if (c.state === 'none' || c.state === 'gone' || c.state === 'sink') return;
      c.state = 'sink'; c.t = -delay; c.glowTo = 0;
    },

    /** Is this point inside a chimney (grown by pad)? Returns it or null. */
    at(p, pad = 0) {
      for (const c of list) {
        if (c.state !== 'stand' && c.state !== 'stump' && c.state !== 'rise') continue;
        const dx = p.x - c.x, dz = p.z - c.z, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
        const u = dx * cs - dz * sn, w = dx * sn + dz * cs, h = HALF + 0.1 + pad;
        if (Math.abs(u) < h && Math.abs(w) < h && (p.y ?? 1) < c.y + c.top + pad) return c;
      }
      return null;
    },

    /** The chimney the player's blade is in right now, or null. */
    struck() {
      const sw = G.player?.blade || G.player?.sword; if (!sw?.base || !sw?.tip) return null;
      for (let k = 1; k <= 5; k++) { const c = api.at(v2.lerpVectors(sw.base, sw.tip, k / 5), 0.16); if (c) return c; }
      return null;
    },

    /** Mark on the snow. n = 0 or 1. grow 0..1: how far the cracks have run, lock 0..1: he has chosen the spot. */
    mark(n, x, z, r, grow, lock) {
      const m = marks[n];
      m.on = true; m.cooling = 0; m.x = x; m.z = z; m.r = r; m.mesh.visible = true;
      m.u.uGrow.value = grow; m.u.uLock.value = lock; m.u.uCool.value = 0;
      m.mesh.position.set(x, 0, z); m.mesh.scale.set(r, 1, r);
      const p = m.mesh.geometry.attributes.position, a = p.array;
      for (let i = 0; i < p.count; i++) a[i * 3 + 1] = ground(x + a[i * 3] * r, z + a[i * 3 + 2] * r) + 0.045;
      p.needsUpdate = true;
    },
    /** The blow has landed: the mark cools down over sec seconds. sec = 0: gone at once. */
    unmark(n, sec = 3) { const m = marks[n]; if (!m.on) return; m.on = false; if (sec <= 0) { m.mesh.visible = false; return; } m.cooling = 1e-4; m.coolTime = sec; },

    clear() { for (const c of list) release(c); for (let n = 0; n < marks.length; n++) { marks[n].on = true; api.unmark(n, 0); marks[n].cooling = 0; } bricks.visible = cores.visible = false; busy = false; },

    fixed(dt) {
      for (const c of list) {
        if (c.state === 'none') continue;
        c.t += dt;
        c.glow += (c.glowTo - c.glow) * Math.min(1, dt * 5);
        if (c.state === 'wait' && c.t >= c.delay) {
          c.state = 'rise'; c.t = 0;
          v1.set(c.x, 0.2, c.z);
          play('chimneyRise', v1, 1); G.cam?.shake?.(0.28, 0.5);
          G.fx?.burst?.('snow', v1, { n: 30, speed: 7, size: 1.3 }); G.fx?.ring?.(v1, 3.4, 0.5);
          G.snow?.stamp?.(c.x, c.z, 2.2, 0.2);
          G.breakables?.blast?.(c.x, c.z, 1.9, 0.7);           // whatever stood there is thrown aside
        } else if (c.state === 'rise') {
          const k = Math.min(1, c.t / 0.42), e = 1 - Math.pow(1 - k, 3);
          c.y = (-TOP - 0.5) * (1 - e) + Math.sin(k * Math.PI) * 0.16;
          c.shake = 0.10 * (1 - k * 0.6);
          if (k > 0.35) block(c, true);
          if (k >= 1) { c.state = 'stand'; c.t = 0; c.y = 0; c.shake = 0; placeWall(c); G.fx?.burst?.('soot', v1.set(c.x, TOP, c.z), { n: 10, speed: 3, size: 1 }); }
          else placeWall(c);
        } else if (c.state === 'sink' && c.t > 0) {
          const k = Math.min(1, c.t / 0.9);
          c.y = -(TOP + 0.6) * k * k; c.shake = 0.07;
          if (k > 0.4) block(c, false);
          placeWall(c);
          if (k >= 1) release(c);
        } else if (c.shake > 0 && (c.state === 'stand' || c.state === 'stump')) {
          placeWall(c); c.shake = Math.max(0, c.shake - dt * 0.22);
          if (c.shake === 0) placeWall(c);
        } else if (c.state === 'gone' && c.t > 7) release(c);

        // smoke from the flue, embers where the fire is real
        if (c.state === 'stand' || c.state === 'stump') {
          c.smoke -= dt;
          if (c.smoke <= 0) {
            c.smoke = 0.09;
            v1.set(c.x + (rnd() - 0.5) * 1.2, c.top + 0.1, c.z + (rnd() - 0.5) * 1.2);
            if (G.soot?.puff) G.soot.puff(v1, 0.8 + c.glow * 0.4); else G.fx?.burst?.('soot', v1, { n: 1, speed: 1.6, size: 0.9, dir: UP });
            if (c.glow > 0.9) G.fx?.burst?.('embers', v1, { n: 2, speed: 3.5, dir: UP });
          }
        }
      }

      if (!busy) return;
      let any = false;
      for (let i = 0; i < N; i++) {
        const m = mode[i];
        if (m < 2) continue;
        any = true; dirty = true; age[i] += dt;
        const h = heat.array[i * 4]; if (h > 0) heat.array[i * 4] = Math.max(0, h - dt * (0.3 + h * 0.8));
        if (m === 2) {
          vy[i] -= 19 * dt;
          px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
          const w = Math.hypot(wx[i], wy[i], wz[i]);
          if (w > 0.01) { q0.setFromAxisAngle(v0.set(wx[i] / w, wy[i] / w, wz[i] / w), w * dt); quat[i].premultiply(q0); }
          if (py[i] < 0.13) {
            py[i] = 0.13;
            if (vy[i] < -3.2 && age[i] < 2.4) { vy[i] *= -0.26; vx[i] *= 0.55; vz[i] *= 0.55; wx[i] *= 0.5; wy[i] *= 0.5; wz[i] *= 0.5; }
            else {                                          // comes to rest flat in the snow, half sunk in
              mode[i] = 3; age[i] = span(-1.5, 0.5); py[i] = span(0.03, 0.11);
              e0.setFromQuaternion(quat[i], 'YXZ'); quat[i].setFromEuler(e0.set(span(-0.2, 0.2), e0.y, span(-0.2, 0.2), 'YXZ')); e0.order = 'XYZ';
            }
          }
        } else if (m === 3) { if (age[i] > 4.2) { mode[i] = 4; age[i] = 0; } else continue; }
        else if (m === 4) { py[i] -= dt * 0.22; if (age[i] > 1.4) { hide(i); continue; } }
        put(i, px[i], py[i], pz[i], quat[i]);
      }
      if (!any) busy = false;
    },

    update(dt) {
      uTime.value += dt;
      for (const m of marks) if (m.cooling > 0) {
        m.cooling += dt / m.coolTime; m.u.uCool.value = Math.min(1, m.cooling); m.u.uLock.value = Math.max(0, m.u.uLock.value - dt * 3);
        if (m.cooling >= 1) { m.cooling = 0; m.mesh.visible = false; }
      }
      if (!bricks.visible) return;
      let alive = busy;
      for (const c of list) {
        const on = c.state !== 'none' && c.state !== 'gone';
        alive ||= c.state !== 'none';
        core.setXYZW(c.i, c.glow, on ? c.top - (c.keep > COURSES ? 0.27 : 0) : 0, c.i + 0.37, 0);
        q1.setFromAxisAngle(UP, c.yaw); cores.setMatrixAt(c.i, m0.compose(v0.set(c.x, c.y, c.z), q1, s0.set(1, 1, 1)));
        for (let i = c.i * PER, e = i + PER; i < e; i++) if (mode[i] === 1) heat.array[i * 4] = c.glow;
      }
      core.needsUpdate = cores.instanceMatrix.needsUpdate = heat.needsUpdate = true;
      if (dirty) { bricks.instanceMatrix.needsUpdate = true; dirty = false; }
      if (!alive) bricks.visible = cores.visible = false;
    },

    reset() { api.clear(); },
  };

  for (const c of list) release(c);
  bricks.visible = cores.visible = false;
  return api;
}
