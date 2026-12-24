// Deformable snow: a top-down render target over the arena that remembers every
// footprint, crater, blade gouge, blood stain and scorch mark of the fight.
//
//   const snow = createSnowfield({ renderer });      // { texture, size, texel }
//   uv = xz / size + 0.5
//   R = pressed depth 0..1 (1 = blown away, bare black ice)   G = cracks in the ice 0..1
//   B = soot / burn 0..1                                      A = blood 0..1
//   snow.update(dt) once a frame (vfx.update does it)
import * as THREE from 'three';

const MAX_STAMPS = 256;

const STAMP_VERT = /* glsl */`
precision highp float;
in vec3 position;
in vec4 aRect;    // centre x,z  half size x,z
in vec4 aData;    // rotation, type, strength, seed
uniform vec4 uMap;
out vec2 vP;
flat out vec4 vD;
out vec2 vW;
void main(){
  float c = cos(aData.x), s = sin(aData.x);
  vec2 l = position.xy * aRect.zw;
  // yaw convention of three.js: local +z faces (sin yaw, cos yaw)
  vec2 w = aRect.xy + vec2(c * l.x + s * l.y, -s * l.x + c * l.y);
  vP = position.xy;
  vD = aData;
  vW = w;
  vec2 uv = (w - uMap.xy) * uMap.zw;
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const STAMP_FRAG = /* glsl */`
precision highp float;
in vec2 vP;
flat in vec4 vD;
in vec2 vW;
out vec4 o;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * .55 + vn(p * 2.13 + 7.1) * .3 + vn(p * 4.7 + 3.3) * .15; }
float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; float t = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * t) - r; }
// a blow breaks the ground into plates: Voronoi cells in polar space, so the breaks run outwards and ring the impact
float cracks(vec2 p, float seed){
  const float N = 11.;
  float r = length(p);
  vec2 q = p + (vec2(vn(p * 5. + seed * 31.), vn(p * 5. + 40. + seed * 17.)) - .5) * .07;
  vec2 x = vec2((atan(q.y, q.x) / 6.2831853 + .5) * N, pow(max(length(q), .0001), .8) * 3.4 + seed * 5.);
  vec2 n = floor(x), f = fract(x), mr = vec2(0.), mg = vec2(0.); float md = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), id = vec2(mod(n.x + g.x + N, N), n.y + g.y + 3.);
    vec2 d = g + vec2(h21(id + seed * 3.), h21(id * 1.31 + 9.2)) * .86 + .07 - f; float dd = dot(d, d);
    if (dd < md) { md = dd; mr = d; mg = g; } }
  md = 9.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j)), id = vec2(mod(n.x + g.x + N + N, N), n.y + g.y + 3.);
    vec2 d = g + vec2(h21(id + seed * 3.), h21(id * 1.31 + 9.2)) * .86 + .07 - f, e = d - mr;
    if (dot(e, e) > .0001) md = min(md, dot(.5 * (mr + d), normalize(e))); }
  float d = max(md, 0.) * min(6.2831853 * max(r, .05) / N, .36);
  float keep = 1. - smoothstep(.35, 1.05, r + (vn(p * 3.3 + seed * 13.) - .5) * .9);
  float w = .0035 * max(0., 1. - r);
  return (1. - smoothstep(w * .5, w + .0075, d)) * keep * (.45 + .55 * (1. - min(r, 1.)));
}
void main(){
  int type = int(vD.y + .5);
  float k = vD.z, seed = vD.w;
  float n = fbm(vW * 5.0 + seed * 17.0);
  float r = length(vP);
  o = vec4(0.0);
  if (type == 0) {                       // crater: snow blown outward in rays
    float ang = atan(vP.y, vP.x);
    float rays = vn(vec2(ang * 4.2 + seed * 9., seed * 3.)) * .6 + vn(vec2(ang * 11. + seed * 5., seed * 7.)) * .4;
    float rr = r + (n - .5) * .26 - (rays - .5) * .34;
    o.r = k * (1.0 - smoothstep(.30, .92, rr)) * (.9 + .2 * n) * (1.0 - smoothstep(.9, 1.0, r));
  } else if (type == 1) {                // boot: sole + heel
    vec2 p = vP;
    float d = min(cap(p, vec2(.0, .1), vec2(.06, .48), .36), cap(p, vec2(0., -.56), vec2(0., -.5), .27));
    d += (n - .5) * .1;
    float tread = .84 + .16 * smoothstep(.0, .4, sin(p.y * 26.));
    o.r = k * (1.0 - smoothstep(-.14, .06, d)) * tread;
  } else if (type == 2) {                // gouge: a line along local y
    float w = abs(vP.x) + (n - .5) * .3;
    float ends = 1.0 - smoothstep(.72, 1.0, abs(vP.y) + (n - .5) * .15);
    o.r = k * (1.0 - smoothstep(.12, .8, w)) * ends;
    o.g = k * .8 * (1.0 - smoothstep(.0, .16, w)) * ends * step(.86, k);
  } else if (type == 3) {                // blood: one pool, flung drops along +y
    vec2 p = vP;
    float body = 1.0 - smoothstep(.16, .42, length(p * vec2(1.25, .8) + vec2(0., .3)) + (n - .5) * .34);
    vec2 g = p * vec2(9., 6.); g.y += seed * 13.; vec2 id = floor(g); vec2 f = fract(g) - .5;
    float rn = h21(id + seed * 31.);
    vec2 off = vec2(h21(id + 3.7), h21(id + 9.1)) - .5;
    float drop = 1.0 - smoothstep(.0, .12, length((f - off * .5) * vec2(1., .55)) - .26 * rn * rn);
    drop *= step(.45, rn) * (1.0 - smoothstep(.5, 1.0, r + (n - .5) * .3));
    float bl = max(body, drop);
    o.a = k * bl * (.75 + .5 * n);
    o.r = .12 * k * bl;
  } else if (type == 4) {                // scorch: melted, sooty, streaked
    float ang = atan(vP.y, vP.x);
    float st = vn(vec2(ang * 7., seed * 11.)) * .6 + vn(vec2(ang * 19., seed * 5.)) * .4;
    float m = 1.0 - smoothstep(.2, .62 + .42 * st, r + (n - .5) * .2);
    o.b = k * m * (.7 + .5 * n);
    o.r = k * .8 * (1.0 - smoothstep(.1, .6, r + (n - .5) * .2));
  } else if (type == 5) {                // soft sweep: body rolled or dragged through
    float d = length(vP * vec2(1., .92)) + (n - .5) * .3;
    o.r = k * (1.0 - smoothstep(.25, .9, d));
  } else if (type == 6) {                // fractured ice
    o.g = .72 * k * cracks(vP, seed) * (1.0 - smoothstep(.85, 1.0, r));
  } else if (type == 7) {                // shock ring scouring the snow
    float w = vD.w;
    o.r = k * (1.0 - smoothstep(.0, w, abs(r - 1. + w) + (n - .5) * w * .7));
  }
  o = clamp(o, 0.0, 1.0);
}`;

export function createSnowfield({ renderer, size = 52, res = 2048, center = [0, 0], refillSeconds = 260 } = {}) {
  const rt = new THREE.WebGLRenderTarget(res, res, {
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
  });
  rt.texture.name = 'snowfield';
  const map = new THREE.Vector4(center[0] - size / 2, center[1] - size / 2, 1 / size, 1 / size);

  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const aRect = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aData = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('aRect', aRect);
  quad.setAttribute('aData', aData);
  quad.instanceCount = 0;
  const stampMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: STAMP_VERT, fragmentShader: STAMP_FRAG, uniforms: { uMap: { value: map } },
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const stamps = new THREE.Mesh(quad, stampMat);
  stamps.frustumCulled = false;
  const stampScene = new THREE.Scene();
  stampScene.add(stamps);

  // slow refill: one strip at a time, one 8-bit step per visit
  const refillMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: 'precision highp float; in vec3 position; uniform vec2 uY; void main(){ gl_Position = vec4(position.x, mix(uY.x, uY.y, position.y * .5 + .5), 0., 1.); }',
    fragmentShader: 'precision highp float; uniform vec4 uStep; out vec4 o; void main(){ o = uStep; }',
    uniforms: { uY: { value: new THREE.Vector2(-1, 1) }, uStep: { value: new THREE.Vector4() } },
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const refillGeo = new THREE.BufferGeometry();
  refillGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  refillGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const refill = new THREE.Mesh(refillGeo, refillMat);
  refill.frustumCulled = false;
  const refillScene = new THREE.Scene();
  refillScene.add(refill);
  const cam = new THREE.Camera();

  let count = 0, timer = 0, strip = 0, pass = 0, dirty = true, seed = 0;
  const STRIPS = 16;
  const _cc = new THREE.Color();

  function put(type, x, z, hx, hz, rot = 0, k = 1) {
    if (count >= MAX_STAMPS) return;
    const i = count * 4;
    aRect.array[i] = x; aRect.array[i + 1] = z; aRect.array[i + 2] = hx; aRect.array[i + 3] = hz;
    aData.array[i] = rot; aData.array[i + 1] = type; aData.array[i + 2] = k; aData.array[i + 3] = (seed = (seed + 0.6180339) % 1);
    count++;
  }

  const field = {
    texture: rt.texture, size, texel: size / res, res, target: rt,
    // yaw: facing angle, 0 = +Z (three.js rotation.y)
    footprint(x, z, yaw = 0, scale = 1, depth = 0.55, side = 0) {
      const sx = side ? 0.13 * scale * (side > 0 ? 1 : -1) : 0.13 * scale;
      put(1, x, z, sx * 1.25, 0.26 * scale, yaw, depth);
    },
    crater(x, z, radius = 1.5, depth = 1, crack = 0) {
      put(0, x, z, radius, radius, Math.random() * 6.28, depth);
      if (crack > 0) put(6, x, z, radius * 1.5, radius * 1.5, Math.random() * 6.28, crack);
    },
    crack(x, z, radius = 2, k = 1) { put(6, x, z, radius, radius, Math.random() * 6.28, k); },
    ring(x, z, radius, width = 0.5, depth = 0.5) { const s = seed; put(7, x, z, radius, radius, 0, depth); aData.array[(count - 1) * 4 + 3] = Math.min(0.9, width / radius); seed = s; },
    groove(x0, z0, x1, z1, width = 0.18, depth = 0.8) {
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz);
      if (l < 0.02) return;
      put(2, (x0 + x1) / 2, (z0 + z1) / 2, width, l / 2 * 1.15 + width * 0.4, Math.atan2(dx, dz), depth);
    },
    blood(x, z, radius = 0.6, amount = 0.8, dirX = 0, dirZ = 0) {
      const rot = (dirX || dirZ) ? Math.atan2(dirX, dirZ) : Math.random() * 6.28;
      put(3, x, z, radius * 0.8, radius * 1.2, rot, amount);
    },
    scorch(x, z, radius = 1.2, amount = 1) { put(4, x, z, radius, radius, Math.random() * 6.28, amount); },
    sweep(x, z, yaw = 0, hx = 0.45, hz = 0.7, depth = 0.45) { put(5, x, z, hx, hz, yaw, depth); },
    clear() { count = 0; dirty = true; },
    update(dt) {
      timer += dt;
      const step = refillSeconds / 255 / STRIPS;
      const doRefill = timer >= step;
      if (!count && !dirty && !doRefill) return;
      const prevRT = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
      const prevShadow = renderer.shadowMap.autoUpdate, prevInfo = renderer.info.autoReset;
      renderer.getClearColor(_cc);
      const prevAlpha = renderer.getClearAlpha();
      renderer.shadowMap.autoUpdate = false;
      renderer.info.autoReset = false;
      renderer.autoClear = false;
      renderer.setRenderTarget(rt);
      if (dirty) { renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); dirty = false; }
      if (doRefill) {
        timer = Math.min(timer - step, step);
        refillMat.uniforms.uY.value.set(-1 + 2 * strip / STRIPS, -1 + 2 * (strip + 1) / STRIPS);
        refillMat.uniforms.uStep.value.set(1 / 255, pass % 3 ? 0 : 1 / 255, pass % 3 === 1 ? 1 / 255 : 0, pass % 2 ? 1 / 255 : 0);
        if (++strip >= STRIPS) { strip = 0; pass++; }
        renderer.render(refillScene, cam);
      }
      if (count) {
        aRect.clearUpdateRanges(); aRect.addUpdateRange(0, count * 4); aRect.needsUpdate = true;
        aData.clearUpdateRanges(); aData.addUpdateRange(0, count * 4); aData.needsUpdate = true;
        quad.instanceCount = count;
        renderer.render(stampScene, cam);
        count = 0;
      }
      renderer.setRenderTarget(prevRT);
      renderer.setClearColor(_cc, prevAlpha);
      renderer.autoClear = prevAuto;
      renderer.shadowMap.autoUpdate = prevShadow;
      renderer.info.autoReset = prevInfo;
    },
    dispose() { rt.dispose(); quad.dispose(); refillGeo.dispose(); stampMat.dispose(); refillMat.dispose(); },
  };
  // draw one stamp far outside and one strip of refill now: both shaders are ready before the first footstep
  put(0, 999, 999, 0.1, 0.1); timer = 1e3; field.update(0); timer = 0; strip = 0; pass = 0; dirty = true;
  return field;
}
