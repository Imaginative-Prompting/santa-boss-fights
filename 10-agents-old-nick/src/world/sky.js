// The polar night: stars, a huge moon, aurora curtains, a horizon glow that turns into a sunrise if you win.
import * as THREE from 'three';

export function createSky({ noiseTex, U }) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: true, side: THREE.BackSide, fog: false, toneMapped: false,
    uniforms: Object.assign({ uNoise: { value: noiseTex } }, U),
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform sampler2D uNoise; uniform float uTime, uAurora, uStars, uDawn, uMoonGlow, uFlare;
      uniform vec3 uZenith, uHorizon, uAurA, uAurB, uMoonDir, uMoonCol, uDawnDir, uFogCol;
      float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      // one curtain: a folded band hanging in direction space; crisp lower hem, long soft rays upwards
      // (az runs -.5..+.5 round the horizon and is only ever multiplied by whole numbers: no seam)
      vec2 curtain(float az, float el, float seed, float base, float amp, float speed){
        float t = uTime * speed;
        float f1 = textureLod(uNoise, vec2(az + seed, t * .013 + seed), 0.).r - .5;
        float f2 = textureLod(uNoise, vec2(az * 2. - t * .006 + seed, seed * 1.7 + t * .008), 0.).r - .5;
        float hem = base + amp * f1 * 1.5 + amp * .5 * f2;
        float fold = az + (f1 * .9 + f2 * .35) * .16;
        float ray = textureLod(uNoise, vec2(fold * 11. + seed * 3., t * .021), 0.).g;
        ray = .35 + 1.3 * smoothstep(.25, .85, ray) + .7 * smoothstep(.4, .8, textureLod(uNoise, vec2(fold * 33., t * .03 + seed), 0.).g) * (1. - smoothstep(0., .35, el - hem));
        float h = el - hem;
        float body = smoothstep(-.012, .03, h) * exp(-max(h, 0.) * (4.2 + 3. * f2)) ;
        float lum = .12 + 1.35 * smoothstep(.36, .72, textureLod(uNoise, vec2(az * 2. - t * .01 + seed * 2., .3 + seed), 0.).r);
        return vec2(body * ray * lum, h);
      }
      void main(){
        vec3 d = normalize(vDir);
        float el = asin(clamp(d.y, -1., 1.)), az = atan(d.x, -d.z) / 6.2831853;
        float up = clamp(d.y, 0., 1.);
        vec3 col = mix(uHorizon, uZenith, pow(up, .42));
        // clouds of haze low in the sky
        float hz = textureLod(uNoise, vec2(az * 2. + uTime * .0012, el * 1.3), 0.).r * .65 + textureLod(uNoise, vec2(az * 5. - uTime * .002, el * 3.1 + .4), 0.).r * .35;
        float cloud = smoothstep(.42, .8, hz) * smoothstep(.75, .05, el) ;
        float md = max(dot(d, uMoonDir), 0.);
        // moon: hard disc, maria, wide halo that lights the haze
        float ang = acos(clamp(dot(d, uMoonDir), -1., 1.));
        float R = .068;
        vec3 mr = normalize(cross(uMoonDir, vec3(0., 1., 0.))), mu = cross(mr, uMoonDir);
        vec2 mp = vec2(dot(d, mr), dot(d, mu)) / R;
        float disc = 1. - smoothstep(.985, 1.015, ang / R);
        float maria = texture2D(uNoise, mp * .24 + .37).r * .66 + texture2D(uNoise, mp * .8 + .11).r * .34;
        float limb = sqrt(max(1. - dot(mp, mp), 0.));
        vec3 moon = uMoonCol * (.74 - .60 * smoothstep(.42, .60, maria)) * (.4 + .6 * limb);
        float occl = 1. - disc;
        // stars: cells on the direction cube, twinkling
        if (uStars > .01 && d.y > 0.02) {
          vec3 p = d * 190.; vec3 ip = floor(p); float r = h31(ip);
          vec3 q = fract(p) - .5 - (vec3(h31(ip + 3.1), h31(ip + 7.7), h31(ip + 13.3)) - .5) * .7;
          float s = smoothstep(.985, 1., r) * smoothstep(.17, .0, length(q));
          float tw = .65 + .35 * sin(uTime * (1.5 + r * 4.) + r * 900.);
          float band = .35 + 1.1 * smoothstep(.45, .7, texture2D(uNoise, d.xz * .5 + .2).r);
          col += mix(vec3(.7, .82, 1.), vec3(1., .86, .7), h31(ip + 21.)) * s * tw * band * 1.7 * uStars * occl * (1. - cloud) * smoothstep(.02, .2, d.y);
        }
        // aurora: three curtains, far to near
        if (uAurora > .01 && d.y > .0) {
          vec3 a = vec3(0.);
          vec2 c1 = curtain(az, el, .13, .34, .34, 1.);
          vec2 c2 = curtain(az + .3, el, .57, .62, .5, .8);
          vec2 c3 = curtain(az - .37, el, .81, .2, .2, 1.25);
          a += c1.x * mix(uAurA, uAurB, smoothstep(.06, .42, c1.y)) * 1.0;
          a += c2.x * mix(uAurA, uAurB, smoothstep(.02, .30, c2.y)) * .75;
          a += c3.x * mix(uAurA, uAurB, smoothstep(.08, .38, c3.y)) * .55;
          col += a * uAurora * occl * (1. - cloud * .55) * smoothstep(.0, .12, d.y);
        }
        col += disc * moon * 1.0;
        col += uMoonCol * uMoonGlow * (exp(-ang * 9.) * .20 + exp(-ang * 2.6) * .045) * occl;
        // haze lit by the moon
        vec3 hazeCol = uHorizon * 1.05 + uMoonCol * uMoonGlow * pow(md, 5.) * .08;
        col = mix(col, hazeCol, cloud * .62 * (1. - disc * .55));
        // sunrise
        if (uDawn > .001) {
          float sd = max(dot(d, uDawnDir), 0.), low = exp(-max(d.y, 0.) * 4.5);
          vec3 dawn = mix(vec3(.16, .22, .42), vec3(1.35, .52, .2), low * (.35 + .65 * pow(sd, 2.)));
          dawn = mix(dawn, vec3(2.4, 1.5, .62), pow(sd, 12.) * low);
          dawn += vec3(5., 3.4, 1.7) * smoothstep(.9985, .9994, sd) + vec3(1.6, .9, .35) * pow(sd, 90.);
          dawn += vec3(.9, .34, .22) * cloud * (.3 + sd);
          col = mix(col, dawn, uDawn * .93);
        }
        // melt into the fog at the horizon
        col = mix(col, uFogCol, smoothstep(.13, -.01, d.y) * .82);
        col += uFlare * uAurA * .25 * smoothstep(.0, .6, d.y);
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 50; mesh.name = 'sky'; // after the opaque things: the hidden sky costs nothing
  mesh.matrixAutoUpdate = false;
  return mesh;
}
