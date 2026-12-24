// Renderer, shared shader patches, materials, post-processing.
import * as THREE from 'three';
export { THREE };
export const STAR = new THREE.Vector3(0, 46, 74);            // the star on the great tree: the key light of the whole scene
export const STAR_DIR = STAR.clone().normalize();
export const U = {                                            // uniforms shared by every material
  time: { value: 0 }, noise: { value: null }, frost: { value: .55 }, rim: { value: new THREE.Color(.5, .7, 1.1) }, wind: { value: 1 }, red: { value: 0 }, dawn: { value: 0 },
};
const d3 = v => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vFogPos;\n#endif`;
C.fog_vertex = `#ifdef USE_FOG\n vFogPos = mvPosition.xyz;\n#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogPos;\n uniform float fogDensity;\n
 vec3 applyFog(vec3 c, vec3 vp){ float d = length(vp); vec3 w = normalize((vec4(vp,0.)*viewMatrix).xyz); float hy = cameraPosition.y + w.y*d; float f = 1.-exp(-d*fogDensity*(1.+1.6*exp(-max(hy,0.)*.22)));
  float s = max(dot(w, ${d3(STAR_DIR)}),0.); vec3 fc = fogColor*(.75+.5*smoothstep(-.1,.5,w.y)) + (fogColor*3.2+vec3(.012,.012,.014))*(pow(s,5.)*.34+pow(s,40.)*.5); return mix(c, fc, clamp(f,0.,1.)); }\n#endif`;
C.fog_fragment = `#ifdef USE_FOG\n gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vFogPos);\n#endif`;

export function makeNoiseTex(n = 256) {                       // tiling: R soft fbm, G fine grain, B stretched fibres, A worley cracks
  const d = new Uint8Array(n * n * 4); let s = 1234567; const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 1013904223 | 0) >>> 0) / 4294967296;
  const lat = (m) => { const a = new Float32Array(m * m); for (let i = 0; i < a.length; i++) a[i] = rnd(); return (x, y) => { x *= m; y *= m; const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (p, q) => a[((p % m) + m) % m + m * (((q % m) + m) % m)]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; }; };
  const L = [4, 8, 16, 32, 64, 128].map(lat), m = 9, pts = []; for (let i = 0; i < m * m; i++) pts.push([(i % m + rnd()) / m, (Math.floor(i / m) + rnd()) / m]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n; let f = 0, a = .5; for (let i = 0; i < 6; i++) { f += L[i](u, v) * a; a *= .52; }
    let d1 = 9, d2 = 9; const ci = Math.floor(u * m), cj = Math.floor(v * m); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = pts[(ci + i + m) % m + m * ((cj + j + m) % m)]; let dx = Math.abs(p[0] - u), dy = Math.abs(p[1] - v); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const q = Math.hypot(dx, dy) * m; if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q; }
    const o = (x + y * n) * 4; d[o] = Math.min(255, f * 255); d[o + 1] = (L[5](u, v) * .5 + rnd() * .5) * 255; d[o + 2] = (L[3](u * 4 % 1, v * .5) * .4 + L[5](u, v * .06 % 1) * .6) * 255; d[o + 3] = Math.min(1, (d2 - d1) * 2.2) * 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export async function loadFigure(name) {
  const buf = await (await fetch(`assets/${name}.bin`)).arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), g = new THREE.BufferGeometry(), T = { Float32Array, Int8Array, Uint8Array, Uint16Array, Uint32Array };
  for (const k in head.parts) { const [t, o, l] = head.parts[k], a = new T[t](buf, 4 + n + o, l); if (k === 'index') g.setIndex(new THREE.BufferAttribute(a, 1)); else if (k === 'position') g.setAttribute(k, new THREE.BufferAttribute(a, 3)); else if (k === 'normal') { const f = new Int8Array(a.length); f.set(a); g.setAttribute('normal', new THREE.BufferAttribute(f, 4, true)); } else if (k === 'color') { const f = new Float32Array(head.n * 4); for (let i = 0; i < f.length; i++) f[i] = i % 4 === 3 ? a[i] / 255 : Math.pow(a[i] / 255, 2.2); g.setAttribute('figColor', new THREE.BufferAttribute(f, 4)); } else if (k === 'skinIndex') g.setAttribute(k, new THREE.BufferAttribute(a, 4)); else g.setAttribute(k, new THREE.BufferAttribute(a, 4, true)); }
  return g;
}
// The one material every sculpted figure uses. detail = size of the surface grain.
export function figureMaterial({ detail = 1, frost = 1, shells = 0, ghost = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 });
  m.u = { uFlash: { value: new THREE.Color(0, 0, 0) }, uDis: { value: 0 }, uHeat: { value: 0 }, uFrost: { value: frost } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.u, { uNoise: U.noise, uTime: U.time, uRim: U.rim, uGFrost: U.frost });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n attribute vec4 param; attribute vec4 figColor; varying vec4 vPar; varying vec4 vCol; varying vec3 vBind; varying vec3 vBN; varying vec3 vW; varying vec3 vWN; uniform float uTime; ${shells ? 'attribute float shell; varying float vSh;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vPar = param; vCol = figColor; vBind = position; vBN = normal; ${shells ? `vSh = shell; float fl = param.z*2.55; vec3 comb = fl>1.5 ? vec3(0.,-1.,.12) : vec3(0.,-.55,0.); transformed += normal*shell*(fl>1.5?.05:.062) + comb*shell*shell*(fl>1.5?.1:.045) + .012*shell*shell*sin(uTime*2.3+position.yzx*7.);` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vW = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec4 vPar; varying vec4 vCol; varying vec3 vBind; varying vec3 vBN; varying vec3 vW; varying vec3 vWN; uniform sampler2D uNoise; uniform vec3 uRim; uniform vec3 uFlash; uniform float uDis, uHeat, uFrost, uGFrost, uTime; ${shells ? 'varying float vSh;' : ''}
      vec4 tri(vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x+w.y+w.z; return texture2D(uNoise,p.zy)*w.x + texture2D(uNoise,p.xz)*w.y + texture2D(uNoise,p.xy)*w.z; }
      float hash3(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }`)
      .replace('#include <map_fragment>', `
        ${shells ? `float fl = vPar.z*2.55; if (vSh > .01) { if (fl < .2) discard; float fr = fl>1.5 ? 105. : 88.; vec3 q = vBind*fr; vec3 cell = floor(q); vec3 f = fract(q)-.5; vec3 bn = normalize(vBN); f -= bn*dot(f,bn); float h = hash3(cell); float r = .62*(1.-vSh/(.45+.55*h)); if (r <= 0. || dot(f,f) > r*r) discard; }` : ''}
        vec4 dA = tri(vBind*${(1.9 * detail).toFixed(2)}, vBN), dB = tri(vBind*${(6.5 * detail).toFixed(2)}, vBN); float kind = floor(vPar.w*255.+.5);
        diffuseColor.rgb = vCol.rgb * (.72+.56*dA.r) * (kind<1.5 ? .8+.4*dB.b : .88+.24*dB.g);
        ${shells ? `if (fl > .2) diffuseColor.rgb *= vSh>.01 ? .42+.72*vSh : .38;` : ''}
        float up = smoothstep(.45,.95, normalize(vWN).y + (dA.r-.5)*.9); float fz = up*uFrost*uGFrost*step(.02,vCol.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72,.78,.86), fz*.8);
        float dn = 1.; if (uDis > 0.) { dn = dA.r*.75+dB.g*.25 + (vBind.y*.12-.1) - uDis; if (dn < 0.) discard; }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vPar.x + (dB.r-.5)*.35 + fz*.3, .08, 1.);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vPar.y*(1.-fz);`)
      .replace('#include <normal_fragment_maps>', `{ float bh = (kind<1.5 ? dB.b*.3+dB.r*.42 : kind<2.5 ? dA.a*.25+dB.r*.9 : dB.r*.6+dB.g*.12) * ${(.011 / detail).toFixed(4)}; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1); vec3 gr = sign(det)*(dFdx(bh)*R1 + dFdy(bh)*R2); normal = normalize(abs(det)*normal - gr*${(1.2).toFixed(1)}); }`)
      .replace('#include <aomap_fragment>', `float ao = vCol.a ${shells ? '* (fl>.2 ? .55+.45*vSh : 1.)' : ''}; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*ao; reflectedLight.directDiffuse *= .35+.65*ao; reflectedLight.directSpecular *= ao;`)
      .replace('#include <emissivemap_fragment>', `{ float fre = pow(1.-clamp(dot(normal, normalize(vViewPosition)),0.,1.), 3.2); vec3 wn = normalize((vec4(normal,0.)*viewMatrix).xyz); float bk = smoothstep(-.35,.7, dot(wn, ${d3(STAR_DIR)})); totalEmissiveRadiance += uRim*fre*(.25+.9*bk)*vCol.a*(.25+diffuseColor.rgb*1.4); totalEmissiveRadiance += uFlash*(.3+fre*1.6);
        if (uHeat > 0.) { float vein = smoothstep(.16,.0, dA.a*.7+dB.a*.3-.06*sin(uTime*3.+vBind.y*4.)); totalEmissiveRadiance += vec3(2.6,.34,.05)*vein*uHeat*1.5; }
        if (uDis > 0.) totalEmissiveRadiance += vec3(3.,1.1,.35)*smoothstep(.07,.0,dn)*3.; }`);
  };
  m.customProgramCacheKey = () => 'fig' + detail + shells; return m;
}
export function shellGeometry(g, layers) {                    // fur: copies of the furry triangles, pushed outward layer by layer
  const par = g.attributes.param.array, idx = g.index.array, map = new Map(), src = [], tri = [];
  for (let i = 0; i < idx.length; i += 3) { if (par[idx[i] * 4 + 2] > 50 && par[idx[i + 1] * 4 + 2] > 50 && par[idx[i + 2] * 4 + 2] > 50) for (let k = 0; k < 3; k++) { let v = map.get(idx[i + k]); if (v === undefined) { v = src.length; map.set(idx[i + k], v); src.push(idx[i + k]); } tri.push(v); } }
  const o = new THREE.BufferGeometry(), n = src.length;
  for (const k in g.attributes) { const a = g.attributes[k], it = a.itemSize, r = new a.array.constructor(n * layers * it); for (let l = 0; l < layers; l++) for (let i = 0; i < n; i++) for (let c = 0; c < it; c++) r[(l * n + i) * it + c] = a.array[src[i] * it + c]; o.setAttribute(k, new THREE.BufferAttribute(r, it, a.normalized)); }
  const sh = new Float32Array(n * layers), id = new Uint32Array(tri.length * layers); for (let l = 0; l < layers; l++) { sh.fill((l + 1) / layers, l * n, l * n + n); for (let i = 0; i < tri.length; i++) { const at = l % 2 === (layers - 1) % 2 ? (layers - 1 - l) / 2 : Math.ceil(layers / 2) + (layers - 2 - l) / 2; id[at * tri.length + i] = tri[i] + l * n; } } o.userData.half = tri.length * Math.ceil(layers / 2);
  o.setAttribute('shell', new THREE.BufferAttribute(sh, 1)); o.setIndex(new THREE.BufferAttribute(id, 1)); return o;
}

const FS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`;
export class Gfx {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scale = 1; this.auto = true; this.cam = new THREE.PerspectiveCamera(52, 16 / 9, .08, 400); this.scene = new THREE.Scene(); U.noise.value = makeNoiseTex();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.mDown = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; void main(){ vec3 c = vec3(0.); vec2 o = px; vec3 a=texture2D(t,vUv+o*vec2(-1.,-1.)).rgb,b=texture2D(t,vUv+o*vec2(1.,-1.)).rgb,d=texture2D(t,vUv+o*vec2(-1.,1.)).rgb,e=texture2D(t,vUv+o*vec2(1.,1.)).rgb,m=texture2D(t,vUv).rgb;
      if(first>.5){ a=min(a,vec3(24.));b=min(b,vec3(24.));d=min(d,vec3(24.));e=min(e,vec3(24.));m=min(m,vec3(24.)); float wa=1./(1.+max(a.r,max(a.g,a.b))),wb=1./(1.+max(b.r,max(b.g,b.b))),wd=1./(1.+max(d.r,max(d.g,d.b))),we=1./(1.+max(e.r,max(e.g,e.b))),wm=1./(1.+max(m.r,max(m.g,m.b))); c=(a*wa+b*wb+d*wd+e*we+m*wm*2.)/(wa+wb+wd+we+wm*2.); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,1.7,l); } else c=(a+b+d+e)*.2+m*.2; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mUp = mk(`varying vec2 vUv; uniform sampler2D t; uniform sampler2D b; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); c+=texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px*vec2(1.,1.)).rgb; c+=2.*(texture2D(t,vUv+px*vec2(0.,-1.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb+texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(-1.,0.)).rgb); c+=4.*texture2D(t,vUv).rgb; gl_FragColor=vec4(texture2D(b,vUv).rgb+c/16.*k,1.); }`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: .85 } });
    this.fx = { ca: 0, blur: 0, flash: new THREE.Color(0, 0, 0), sat: 1, vig: .9, fade: 0, hurt: 0, exposure: 1.12, bloom: .5, bars: 0 };
    this.mOut = mk(`varying vec2 vUv; uniform sampler2D t, b, g; uniform vec2 star, res; uniform float rays, ca, blur, sat, vig, fade, time, hurt, exposure, bloom, red, dawn, bars; uniform vec3 flash;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 uv=vUv, c=uv-.5; vec3 col; float r2=dot(c,c);
        if(ca>.001||blur>.001){ col=vec3(0.); float n=h(uv*res+time); for(int i=0;i<8;i++){ float f=(float(i)+n)/8.; vec2 p=.5+c*(1.-blur*f*.12); vec2 o=c*ca*r2*.09; col+=vec3(texture2D(t,p+o).r,texture2D(t,p).g,texture2D(t,p-o).b); } col/=8.; } else col=texture2D(t,uv).rgb;
        col+=texture2D(b,uv).rgb*bloom*.32;
        if(rays>.001){ vec3 s=vec3(0.); float n=h(uv*res+time*1.7); for(int i=0;i<14;i++){ float f=(float(i)+n)/14.; s+=texture2D(g,mix(uv,star,f*.82)).rgb*(1.-f*.8); } col+=min(s/14.,vec3(1.6))*rays*.5; }
        col*=exposure; col+=flash; col*=1.-vig*smoothstep(.12,.78,r2*1.35)*.85; float l=dot(col,vec3(.25,.6,.15)); col=mix(vec3(l),col,sat*1.08);
        col=aces(col*.92); col=pow(col,vec3(1./2.2)); vec3 sh=mix(vec3(.93,.99,1.09),vec3(1.05,.95,.95),red); sh=mix(sh,vec3(1.06,1.,.94),dawn); col*=mix(sh,vec3(1.01,1.,.985),smoothstep(0.,.7,l)); col=mix(col,col*col*(3.-2.*col),.32);
        col=mix(col,vec3(.42,.02,.015)*(.3+col),hurt*smoothstep(.06,.42,r2)); col+=(h(uv*res+fract(time)*91.)-.5)*.022; col*=1.-fade; col*=step(bars,uv.y)*step(uv.y,1.-bars); gl_FragColor=vec4(col,1.); }`,
      Object.fromEntries(['t', 'b', 'g'].map(k => [k, { value: null }]).concat(['rays', 'ca', 'blur', 'sat', 'vig', 'fade', 'time', 'hurt', 'exposure', 'bloom', 'red', 'dawn', 'bars'].map(k => [k, { value: 0 }]), [['star', { value: new THREE.Vector2() }], ['res', { value: new THREE.Vector2() }], ['flash', { value: new THREE.Color(0, 0, 0) }]])));
    this.resize(); addEventListener('resize', () => this.resize()); this.ft = []; this.cool = 0;
  }
  resize() { const w = this.W = innerWidth, h = this.H = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.targets(); }
  targets() {
    const w = Math.round(this.W * this.scale), h = Math.round(this.H * this.scale); const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    if (this.rt) { this.rt.dispose(); this.dn.forEach(x => x.dispose()); this.up.forEach(x => x.dispose()); }
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: this.msaa ?? 4 }); this.dn = []; this.up = []; for (let i = 1; i <= 6; i++) { const W = Math.max(2, w >> i), H = Math.max(2, h >> i); this.dn.push(new THREE.WebGLRenderTarget(W, H, o)); if (i < 6) this.up.push(new THREE.WebGLRenderTarget(W, H, o)); }
  }
  pass(m, rt) { this.quad.material = m; this.r.setRenderTarget(rt); this.r.render(this.qs, this.qc); }
  tune(dt) {                                                  // keep the frame rate: trade internal resolution, never timing
    if (!this.auto || document.hidden) return; this.ft.push(dt); if (this.ft.length < 45) return; const a = this.ft.sort((x, y) => x - y)[30]; this.ft = []; let s = this.scale; if (a > .034) s = Math.max(.5, s - .25); else if (a > .0215) s = Math.max(.5, s - .1); else if (a < .0172 && s < 1 && this.cool-- <= 0) { s = Math.min(1, s + .05); this.cool = 8; } if (a > .0215) this.cool = 30; if (Math.abs(s - this.scale) > .01) { this.scale = s; this.targets(); } if (a > .0215 && s <= .6 && !this.lite) { this.lite = true; if (this.onLite) this.onLite(true); }
  }
  render() {
    const r = this.r, f = this.fx; r.info.reset(); r.setRenderTarget(this.rt); r.render(this.scene, this.cam);
    let src = this.rt; for (let i = 0; i < 6; i++) { this.mDown.uniforms.t.value = src.texture; this.mDown.uniforms.px.value.set(1 / src.width, 1 / src.height); this.mDown.uniforms.first.value = i === 0 ? 1 : 0; this.pass(this.mDown, this.dn[i]); src = this.dn[i]; }
    for (let i = 4; i >= 0; i--) { this.mUp.uniforms.t.value = src.texture; this.mUp.uniforms.b.value = this.dn[i].texture; this.mUp.uniforms.px.value.set(1 / src.width, 1 / src.height); this.pass(this.mUp, this.up[i]); src = this.up[i]; }
    const u = this.mOut.uniforms; u.t.value = this.rt.texture; u.b.value = src.texture; u.g.value = this.dn[1].texture; const s = STAR.clone().project(this.cam); const fw = new THREE.Vector3(); this.cam.getWorldDirection(fw); const vis = Math.max(0, fw.dot(STAR.clone().sub(this.cam.position).normalize())); u.star.value.set(s.x * .5 + .5, s.y * .5 + .5); u.rays.value = s.z < 1 ? Math.pow(vis, 3) * Math.max(0, 1 - Math.max(0, Math.hypot(s.x, s.y) - 1.1) * 1.2) : 0; u.res.value.set(this.W, this.H); u.time.value = U.time.value % 100; u.red.value = U.red.value; u.dawn.value = U.dawn.value; u.flash.value.copy(f.flash);
    for (const k of ['ca', 'blur', 'sat', 'vig', 'fade', 'hurt', 'exposure', 'bloom', 'bars']) u[k].value = f[k]; this.pass(this.mOut, null);
  }
}
