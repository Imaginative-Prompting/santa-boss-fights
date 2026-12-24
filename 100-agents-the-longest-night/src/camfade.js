// Things that stand between the lens and the player dissolve in a fine dither instead of blocking the view.
// Scenery also melts when it stands between the lens and HIM, or right in front of the lens: a rest of it stays, so you
// still feel that something is there. He himself, his sack and what he throws only make way for the player.
//   camera.js calls camFadeScene(scene) once, when everything is built and nothing is compiled yet. Nobody has to do more.
//   mesh.userData.noCamFade = true    leave this one (and what hangs on it) alone
//   Own ShaderMaterial: add CAMFADE_GLSL, the uniform uCamFade = camFadeUniform, and call camFadeCut(viewPosition) first.
// Works for Standard / Physical / Phong / Lambert. Shadows are not touched.
import * as THREE from 'three';

// xyz = a chest in view space, w = radius of the free tunnel (0 = off). Written by camera.js every frame.
export const camFadeUniform = { value: new THREE.Vector4(0, 0, -5, 0) };     // the player
export const camFadeHim = { value: new THREE.Vector4(0, 0, -9, 0) };         // the boss

const DITHER = /* glsl */`
bool camFadeOut(float keep) {                 // ordered 4x4 pattern: 16 steps between gone and solid
  vec2 c = floor(mod(gl_FragCoord.xy, 4.0));
  vec2 lo = mod(c, 2.0), hi = floor(c * 0.5);
  float a = (lo.x == lo.y ? (lo.x == 0.0 ? 0.0 : 1.0) : (lo.x > lo.y ? 2.0 : 3.0));
  float b = (hi.x == hi.y ? (hi.x == 0.0 ? 0.0 : 1.0) : (hi.x > hi.y ? 2.0 : 3.0));
  return (a * 4.0 + b + 0.5) / 16.0 >= keep;
}
float camFadeTunnel(vec3 p, vec3 to, float r0, float r1, float g0, float g1) {   // 0 inside, 1 outside; ends g0..g1 metres before 'to'
  float len2 = max(dot(to, to), 1e-3), t = clamp(dot(p, to) / len2, 0.0, 1.0), r = mix(r0, r1, t);
  float d = length(p - to * t) + (1.0 - smoothstep(g0, g1, sqrt(len2) * (1.0 - t))) * r;
  return smoothstep(r * 0.5, r, d);
}
`;
export const CAMFADE_GLSL = /* glsl */`
uniform vec4 uCamFade;
${DITHER}
void camFadeCut(vec3 p) {
  if (uCamFade.w <= 0.0) return;
  float keep = min(camFadeTunnel(p, uCamFade.xyz, uCamFade.w, uCamFade.w, 0.22, 0.62), smoothstep(0.3, 1.0, length(p)));
  if (keep < 0.995 && camFadeOut(keep)) discard;
}
`;
const SCENERY_GLSL = /* glsl */`
uniform vec4 uCamFade, uCamFadeHim;
${DITHER}
void camFadeCut(vec3 p) {
  if (uCamFade.w <= 0.0) return;
  float keep = min(camFadeTunnel(p, uCamFade.xyz, uCamFade.w, uCamFade.w, 0.22, 0.62), smoothstep(0.8, 2.6, length(p)));
  if (uCamFadeHim.w > 0.0) keep = min(keep, camFadeTunnel(p, uCamFadeHim.xyz, uCamFadeHim.w * 0.4, uCamFadeHim.w, 0.8, 1.6));
  if (keep < 0.995 && camFadeOut(max(keep, 0.12))) discard;
}
`;

export function camFade(material, scenery = false) {
  if (!material || material.userData.camFade || !(material.isMeshStandardMaterial || material.isMeshPhongMaterial || material.isMeshLambertMaterial)) return material;
  material.userData.camFade = true;
  // three.js tells programs apart by the text of onBeforeCompile, so the original text has to stay part of the key
  const before = material.onBeforeCompile, own = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey') ? material.customProgramCacheKey : null;
  const text = before ? before.toString() : '';
  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    if (shader.fragmentShader.includes('camFadeCut')) return;
    shader.uniforms.uCamFade = camFadeUniform;
    if (scenery) shader.uniforms.uCamFadeHim = camFadeHim;
    shader.fragmentShader = shader.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, (scenery ? SCENERY_GLSL : CAMFADE_GLSL) + '\nvoid main() {\n  camFadeCut(-vViewPosition);\n');
  };
  material.customProgramCacheKey = function () { return (own ? own.call(this) : text) + (scenery ? '|camfade2' : '|camfade'); };
  return material;
}

const HIS = /^(boss|bossBody|sack|sack-root|crozier|thrown|coal|the-list|quill|chimney-bricks|pond trap)$/i;
const NEVER = /^player|cape|knight|sword|flask|floor|terrain|^snow$|ground/i;

/** Once, when everything is built and nothing is compiled yet: every lit thing that can get in front of the lens. */
export function camFadeScene(scene, skip = []) {
  const ball = new THREE.Sphere();
  let n = 0;
  scene.updateMatrixWorld();
  const walk = (o, his) => {
    if (skip.includes(o) || o.userData.noCamFade || NEVER.test(o.name)) return;
    his = his || HIS.test(o.name);
    if (o.isMesh && o.material && o.geometry) {
      let near = true;
      if (!o.isSkinnedMesh) {
        if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); ball.copy(o.boundingSphere); }
        else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); ball.copy(o.geometry.boundingSphere); }
        ball.applyMatrix4(o.matrixWorld);
        near = !(ball.radius > 45) && !(Math.hypot(ball.center.x, ball.center.z) - ball.radius > 34);
      }
      if (near) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && !m.userData.camFade) { camFade(m, !his); if (m.userData.camFade) n++; }
    }
    for (const c of o.children) walk(c, his);
  };
  walk(scene, false);
  return n;
}
