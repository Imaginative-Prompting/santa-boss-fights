// The last step of the picture: from the size the 3D scene was drawn at to the size of the canvas.
// It looks at 12 pixels around every point, finds out which way an edge runs there, and filters along the edge but not
// across it. So the picture stays crisp when the resolution drops for a moment, and gets a light sharpening at full size.
//
//   const up = createUpscaler();
//   up.render(renderer, texture, sharpen 0..1, target = null)   texture = finished picture (after tone mapping, 0..1, sRGB-encoded)
//   UPSCALE_GLSL  = the function alone: vec3 upscale(sampler2D tex, vec2 uv, float sharpen)
import * as THREE from 'three';

export const UPSCALE_GLSL = /* glsl */ `
float upLuma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

vec3 upscale(sampler2D tex, vec2 uv, float sharpen) {
  ivec2 size = textureSize(tex, 0);
  ivec2 last = size - 1;
  vec2 p = uv * vec2(size) - 0.5;
  ivec2 o = ivec2(floor(p));
  vec2 f = p - floor(p);

  //        b c
  //      e A B h        the point lies between A B C D
  //      i C D l
  //        n m
  vec3 b = texelFetch(tex, clamp(o + ivec2( 0, -1), ivec2(0), last), 0).rgb;
  vec3 c = texelFetch(tex, clamp(o + ivec2( 1, -1), ivec2(0), last), 0).rgb;
  vec3 e = texelFetch(tex, clamp(o + ivec2(-1,  0), ivec2(0), last), 0).rgb;
  vec3 A = texelFetch(tex, clamp(o,                 ivec2(0), last), 0).rgb;
  vec3 B = texelFetch(tex, clamp(o + ivec2( 1,  0), ivec2(0), last), 0).rgb;
  vec3 h = texelFetch(tex, clamp(o + ivec2( 2,  0), ivec2(0), last), 0).rgb;
  vec3 i = texelFetch(tex, clamp(o + ivec2(-1,  1), ivec2(0), last), 0).rgb;
  vec3 C = texelFetch(tex, clamp(o + ivec2( 0,  1), ivec2(0), last), 0).rgb;
  vec3 D = texelFetch(tex, clamp(o + ivec2( 1,  1), ivec2(0), last), 0).rgb;
  vec3 l = texelFetch(tex, clamp(o + ivec2( 2,  1), ivec2(0), last), 0).rgb;
  vec3 n = texelFetch(tex, clamp(o + ivec2( 0,  2), ivec2(0), last), 0).rgb;
  vec3 m = texelFetch(tex, clamp(o + ivec2( 1,  2), ivec2(0), last), 0).rgb;

  float lb = upLuma(b), lc = upLuma(c), le = upLuma(e), lA = upLuma(A), lB = upLuma(B), lh = upLuma(h);
  float li = upLuma(i), lC = upLuma(C), lD = upLuma(D), ll = upLuma(l), ln = upLuma(n), lm = upLuma(m);

  // Slopes at the four inner pixels, summed as a structure tensor: thin lines count too, their two sides do not cancel out.
  vec2 gA = vec2(lB - le, lC - lb), gB = vec2(lh - lA, lD - lc);
  vec2 gC = vec2(lD - li, ln - lA), gD = vec2(ll - lC, lm - lB);
  vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  float xx = dot(w, vec4(gA.x * gA.x, gB.x * gB.x, gC.x * gC.x, gD.x * gD.x));
  float yy = dot(w, vec4(gA.y * gA.y, gB.y * gB.y, gC.y * gC.y, gD.y * gD.y));
  float xy = dot(w, vec4(gA.x * gA.y, gB.x * gB.y, gC.x * gC.y, gD.x * gD.y));
  float d = xx - yy;
  float r = sqrt(d * d + 4.0 * xy * xy);
  vec2 across = d >= 0.0 ? vec2(d + r, 2.0 * xy) : vec2(2.0 * xy, r - d);
  float len = length(across);
  across = len > 1e-6 ? across / len : vec2(1.0, 0.0);
  vec2 along = vec2(-across.y, across.x);
  float edge = r / (xx + yy + 1e-5) * smoothstep(0.015, 0.14, sqrt(xx + yy));

  float stretch = mix(1.0, 0.36, edge);     // squared: how much further the filter reaches along the edge
  float lobe = mix(0.12, 0.55, sharpen);    // the negative ring that sharpens
  vec3 sum = vec3(0.0);
  float all = 0.0;
  #define UP_TAP(col, ox, oy) { \
    vec2 q = vec2(ox, oy) - f; \
    float qa = dot(q, across), ql = dot(q, along); \
    float rr = min(qa * qa + ql * ql * stretch, 4.0); \
    float k = (1.0 - rr) * (1.0 - rr * 0.25) * (1.0 - rr * 0.25); \
    k = k < 0.0 ? k * lobe : k; \
    sum += col * k; all += k; }
  UP_TAP(b,  0.0, -1.0) UP_TAP(c, 1.0, -1.0)
  UP_TAP(e, -1.0,  0.0) UP_TAP(A, 0.0,  0.0) UP_TAP(B, 1.0, 0.0) UP_TAP(h, 2.0, 0.0)
  UP_TAP(i, -1.0,  1.0) UP_TAP(C, 0.0,  1.0) UP_TAP(D, 1.0, 1.0) UP_TAP(l, 2.0, 1.0)
  UP_TAP(n,  0.0,  2.0) UP_TAP(m, 1.0,  2.0)
  #undef UP_TAP

  // No halos: stay within what the four nearest pixels say, plus a little for the sharpening.
  vec3 lo = min(min(A, B), min(C, D)), hi = max(max(A, B), max(C, D));
  vec3 slack = (hi - lo) * 0.18 * sharpen;
  return clamp(sum / max(all, 1e-4), max(lo - slack, vec3(0.0)), hi + slack);
}
`;

export function createUpscaler() {
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { tPicture: { value: null }, uSharpen: { value: 0.4 } },
    vertexShader: /* glsl */ `
      out vec2 vUv;
      void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      in vec2 vUv;
      out vec4 outColor;
      uniform sampler2D tPicture;
      uniform float uSharpen;
      ${UPSCALE_GLSL}
      // Breaks up the steps in dark skies: less than one grey level of noise.
      float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        vec3 c = upscale(tPicture, vUv, uSharpen);
        outColor = vec4(c + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
      }`,
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  scene.add(mesh);
  const camera = new THREE.Camera();

  return {
    material,
    scene,
    camera,
    render(renderer, texture, sharpen = 0.4, target = null) {
      material.uniforms.tPicture.value = texture;
      material.uniforms.uSharpen.value = sharpen;
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
    },
    dispose() { material.dispose(); geometry.dispose(); },
  };
}
