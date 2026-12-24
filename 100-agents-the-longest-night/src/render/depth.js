// Scene depth for soft particles and other effects that fade where they touch something.
// The texture is half size, holds the distance along the view axis in METRES, and comes from the previous frame, so it can be
// read while drawing the current one. Spread depthUniforms into a ShaderMaterial and paste SOFT_DEPTH_GLSL into its fragment shader:
//   float fade = softFade(vViewZ, 0.6);     // vViewZ = positive view distance of your fragment (-mvPosition.z), 0.6 = softness in m
import * as THREE from 'three';

const far = new THREE.DataTexture(new Float32Array([1000]), 1, 1, THREE.RedFormat, THREE.FloatType);
far.needsUpdate = true;

export const depthUniforms = {
  tDepth: { value: far },
  uRes: { value: new THREE.Vector2(1920, 1080) }, // size in pixels of what is being drawn right now
  uNear: { value: 0.1 },
  uFar: { value: 400 },
};

export const SOFT_DEPTH_GLSL = /* glsl */`
uniform highp sampler2D tDepth;
uniform vec2 uRes;
float sceneDistance() { return texture2D(tDepth, gl_FragCoord.xy / uRes).r; }
float softFade(float viewZ, float softness) { return clamp((sceneDistance() - viewZ) / softness, 0.0, 1.0); }
`;
