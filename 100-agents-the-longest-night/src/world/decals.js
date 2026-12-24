// @module key=decals order=42
// THE GROUND REMEMBERS (owner: decals): one persistent stain map over the whole arena. Blood, soot, meltwater and cinders are stamped into
// a texture that the snow (and the ice) reads in its own shader, so stains lie exactly in the relief, cost no draw calls in the
// main picture and stay for the whole fight. Also turns every contact with the ground (boots, rolls, blades, the sack) into marks.
//
//   G.decals.stamp(kind, x, z, {size, rot, a})   size = full width in metres; kinds: see KINDS below
//   G.decals.tell({x, z, r, time})  /  ({x, z, x2, z2, w, time})   warning on the snow: cracks that glow and reach full size at `time`
//   G.decals.bloodAt(x, z)   0..1, cheap, CPU
import * as THREE from 'three';

export const EXTENT = 56;                 // metres covered: x and z from -28 to 28 (shared with the snow's height map)
const RES = 2048, MAX = 256;
const TELLS = 8;

const rt = new THREE.WebGLRenderTarget(RES, RES, {
  type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false,
  generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4,
});
rt.texture.name = 'stains';

const tellA = Array.from({ length: TELLS }, () => new THREE.Vector4(0, 0, 0, 0));   // x, z, radius|half width, progress 0..1.35
const tellB = Array.from({ length: TELLS }, () => new THREE.Vector4(0, 1, 0, 0));   // dir x, dir z, half length (0 = circle), whole part = seed, fraction = flare

/** Put these into your material's uniforms, and STAIN_GLSL in front of its fragment main(). */
export const stainUniforms = {
  uStainMap: { value: rt.texture },
  uStainT: { value: 0 },
  uTellN: { value: 0 },
  uTellA: { value: tellA },
  uTellB: { value: tellB },
  uTellHot: { value: 0 },
};

/** Defines applyStains(albedo, rough, emissive, worldXZ). All values linear; emissive may go above 1 (bloom). */
export const STAIN_GLSL = /* glsl */`
uniform sampler2D uStainMap;
uniform float uStainT;
uniform int uTellN;
uniform vec4 uTellA[${TELLS}];
uniform vec4 uTellB[${TELLS}];
uniform float uTellHot;
float stHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float stNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(stHash(i), stHash(i+vec2(1,0)), f.x), mix(stHash(i+vec2(0,1)), stHash(i+vec2(1,1)), f.x), f.y);
}
// Cracks that run out from one point and fork. x = the crack, y = its deepest line. All metres.
vec2 stStar(vec2 d, float R, float sd, float run, float px){
  float N = floor(7. + min(R,6.)*1.2), sec = (atan(d.y,d.x+1e-5)/6.28318+.5)*N; vec2 o = vec2(0.);
  for (int j=-1;j<=1;j++){
    float k = mod(floor(sec)+float(j)+N, N), h = stHash(vec2(k+1.,sd+2.)), h2 = stHash(vec2(k+9.,sd+3.));
    float a = ((k+.5+(h-.5)*.8)/N-.5)*6.28318; vec2 u = vec2(cos(a),sin(a));
    float al = dot(d,u); if (al < 0. || al > run) continue;
    float ac = dot(d,vec2(-u.y,u.x)) + ((stNoise(vec2(al*1.15,k*7.+sd))-.5)*.85 + (stNoise(vec2(al*4.3,k*7.+sd+5.))-.5)*.24)*min(al,1.3);
    float len = R*(.82+.24*h2), w = max((max((.05+.022*R)*(1.-al/len), 0.) + .012)*(1.+.5*uTellHot), px);
    if (al < len) o = max(o, vec2(smoothstep(w, w*.55, abs(ac)), smoothstep(w*.55, 0., abs(ac))));
    for (int f=0;f<2;f++){
      float ff = float(f), b0 = len*(.20+.30*ff+.18*fract(h*7.+ff*.37)), t = al-b0, bl = (len-b0)*.66;
      if (t < 0. || t > bl) continue;
      float s = (f==0) == (h2>.5) ? 1. : -1.;
      float bc = ac - s*t*(.50+.55*fract(h2*13.+ff*.41)) + (stNoise(vec2(t*3.3,k*3.+ff*11.+sd))-.5)*.34*min(t,1.);
      float bw = max(w*.62*(1.-t/bl)+.009, px);
      o = max(o, vec2(smoothstep(bw, bw*.5, abs(bc)), .8*smoothstep(bw*.5, 0., abs(bc))));
    }
  }
  return o;
}
// The same as one long crack: al runs from 0 to L, W = half width of the lane
vec2 stLane(float al, float q, float W, float sd, float run, float px){
  if (al < 0. || al > run) return vec2(0.);
  float ac = q + (stNoise(vec2(al*.75,sd))-.5)*W*.7 + (stNoise(vec2(al*3.7,sd+5.))-.5)*.24, w = max((.055+.035*W)*(1.+.5*uTellHot), px);
  vec2 o = vec2(smoothstep(w, w*.55, abs(ac)), smoothstep(w*.55, 0., abs(ac)));
  float c = floor(al/.8);
  for (int j=-3;j<=0;j++){
    float k = c+float(j); if (k < 0.) continue;
    float h = stHash(vec2(k+1.,sd+2.)), s = mod(k,2.)*2.-1., t = al-(k+.2+h*.6)*.8, far = ac*s;
    if (t < 0. || far < 0.) continue;
    float bc = far - t*(.62+.75*fract(h*13.)) + (stNoise(vec2(t*3.1,k*5.+sd))-.5)*.32*min(t,1.);
    float bw = max(w*.66*max(1.-abs(q)/(W*1.05),0.)+.008, px);
    o = max(o, step(abs(q),W*1.05)*vec2(smoothstep(bw, bw*.5, abs(bc)), .8*smoothstep(bw*.5, 0., abs(bc))));
  }
  return o;
}
void applyStains(inout vec3 albedo, inout float rough, inout vec3 emissive, vec2 wp){
  vec4 s = texture2D(uStainMap, wp / ${EXTENT.toFixed(1)} + .5);
  if (s.r + s.g + s.b + s.a > .006) {
    float n = stNoise(wp*41.)*.6 + stNoise(wp*103.)*.4;          // grain of the snow, 2 cm and 1 cm
    float dark = (1. - smoothstep(.16, .34, max(albedo.g, albedo.b))) * mix(.45, 1., uTellHot);   // bare stone, and hot stone even more
    float m = stNoise(wp*7.3);
    // wet: warm things melt the crust to dark slush
    float w = smoothstep(.12, .62, s.b + (n-.5)*.34*smoothstep(0.,.12,s.b));
    albedo *= mix(vec3(1.), vec3(.46,.54,.66), w*.85);
    rough = mix(rough, .17, w*.8);
    // soot: powder that lies on the grains
    float g = s.g * (.62 + .76*n) + (m-.5)*.22*smoothstep(.02,.2,s.g);
    g = smoothstep(.05, .85, g);
    albedo = mix(albedo, vec3(.0085,.0068,.0062), g*.94);
    rough = mix(rough, .96, g*.8);
    emissive *= 1. - g*.85;                                       // it also covers whatever glows underneath
    // blood: a pink-brown fringe that soaks outwards, a dark body, a nearly black wet middle
    float k = smoothstep(.02,.12,s.r);
    float b = s.r + ((n-.5)*.40 + (m-.5)*.16)*k;
    float fr = smoothstep(.09,.33,b), bo = smoothstep(.29,.44,b), dp = smoothstep(.55,1.,b);
    vec3 c = mix(vec3(.42,.105,.110), vec3(.400,.0085,.0120), bo);
    c = mix(c, vec3(.150,.0032,.0050), dp) * (.70+.60*m);
    c *= mix(vec3(1.), vec3(.50), dark);                           // a thin film on dark stone, baked brown: never bright paint
    albedo = mix(albedo, c, max(fr*.58, bo*.97));
    rough = mix(rough, .88, bo);                                  // it soaks in: matte and red. Shiny blood mirrors the tree and looks like embers
    emissive *= 1. - bo*.75;
    // cinders: black crust, light in the cracks between the islands; the cracks close while it cools
    if (s.a > .012) {
      float q = stNoise(wp*9. + 3.1)*.62 + stNoise(wp*23.)*.38, rg = abs(q*2.-1.);
      float hot = smoothstep(.10+.62*s.a*s.a, .0, rg) * smoothstep(0.,.16,s.a);
      float pulse = .74 + .26*sin(uStainT*(2.6+4.*m) + q*37.);
      float heat = hot * (.25+.75*s.a) * pulse;
      emissive += mix(vec3(1.,.045,.002), vec3(1.,.36,.055), clamp(heat*1.15-.12,0.,1.)) * heat * (1.1 + 3.4*heat*heat);
      albedo *= 1. - .93*smoothstep(0.,.22,s.a);
      rough = mix(rough, .95, smoothstep(0.,.2,s.a));
    }
  }
  float px = length(fwidth(wp))*.55;
  // warnings: the snow in the danger zone darkens at once; cracks run out from the middle and reach its edge exactly when the blow lands
  for (int i=0;i<${TELLS};i++){
    if (i >= uTellN) break;
    vec4 a = uTellA[i], b = uTellB[i];
    vec2 d = wp - a.xy; float ed, al = 0., ac = 0.;                // ed: 0 in the middle .. 1 at the rim
    if (b.z > 0.) { al = dot(d, b.xy); ac = dot(d, vec2(b.y,-b.x)); ed = max(abs(ac)/a.z, 1. - (b.z-abs(al))/a.z); }
    else ed = length(d)/a.z;
    if (ed < 1.25) {
      float pr = clamp(a.w, 0., 1.), after = smoothstep(1.35, 1., a.w), sd = floor(b.w), flare = fract(b.w)*1.02;
      float zone = smoothstep(1.10, .80, ed + (stNoise(wp*1.6+sd)-.5)*.26 + (stNoise(wp*6.)-.5)*.10) * smoothstep(0.,.16,pr) * after;
      vec2 cr = b.z > 0. ? stLane(al+b.z, ac, a.z, sd, pr*b.z*2., px) : stStar(d, a.z, sd, pr*a.z*1.04, px);
      cr *= after;
      emissive *= 1. - .92*zone;                                  // the carved names go out where the blow will fall
      vec3 light = mix(vec3(1.,.024,.0095), vec3(1.,.150,.014), uTellHot);
      albedo = mix(albedo * mix(1., .50, zone), vec3(.004,.006,.014), cr.x*.96);
      rough = mix(rough, .5, cr.x);
      emissive += light * (cr.y*(mix(.36, 1.7, uTellHot) + 2.3*flare) + cr.x*(.06*uTellHot + .10*flare) + zone*(.010 + .050*flare));
    }
  }
}
`;

// ---------------------------------------------------------------------------------------------------------------- the stamps
const T = { POOL: 0, SPLAT: 1, CAST: 2, DRIPS: 3, GOUGE: 4, BOOT: 5, SCORCH: 6, RING: 7, CRACKS: 8, SMEAR: 9, HOOF: 10, RUNNERS: 11, CINDER: 12, DROP: 13 };

// type, full width, full length (metres at size 1), [blood, soot, wet, cinder], and an optional second layer
const KINDS = {
  blood:    { t: T.SPLAT, w: 1.0, l: 1.0, c: [0.95, 0, 0.10, 0] },
  drop:     { t: T.DROP, w: 1.0, l: 1.7, c: [0.92, 0, 0.05, 0] },
  splash:   { t: T.CAST, w: 0.95, l: 1.9, c: [0.95, 0, 0, 0] },
  drops:    { t: T.DRIPS, w: 0.7, l: 0.7, c: [0.80, 0, 0, 0] },
  pool:     { t: T.POOL, w: 1.0, l: 1.0, c: [0.60, 0, 0.12, 0] },
  smear:    { t: T.SMEAR, w: 0.6, l: 1.3, c: [0.62, 0, 0.05, 0] },
  scorch:   { t: T.SCORCH, w: 2.6, l: 2.6, c: [0, 1.0, 0.30, 0], also: 'cinder' },
  soot:     { t: T.SCORCH, w: 2.0, l: 2.0, c: [0, 0.85, 0, 0] },
  sootring: { t: T.RING, w: 4.0, l: 4.0, c: [0, 0.80, 0, 0] },
  cracks:   { t: T.CRACKS, w: 3.0, l: 3.0, c: [0, 0.85, 0.10, 0] },
  hotcracks:{ t: T.CRACKS, w: 3.0, l: 3.0, c: [0, 0.70, 0.25, 1.0] },
  melt:     { t: T.POOL, w: 1.4, l: 1.4, c: [0, 0.05, 0.85, 0] },
  ember:    { t: T.CINDER, w: 1.0, l: 1.0, c: [0, 0.35, 0.30, 1.0] },
  cinder:   { t: T.CINDER, w: 1.5, l: 1.5, c: [0, 0, 0, 1.0] },
  burnstep: { t: T.BOOT, w: 0.62, l: 1.12, c: [0, 0.75, 0.70, 1.0] },
  cocoa:    { t: T.SPLAT, w: 0.75, l: 0.75, c: [0.30, 0.34, 0.20, 0] },
  boot:     { t: T.BOOT, w: 0.17, l: 0.37, c: [0, 0.10, 0.34, 0] },
  bootblood:{ t: T.BOOT, w: 0.17, l: 0.37, c: [0.62, 0, 0.10, 0] },
  gouge:    { t: T.GOUGE, w: 0.10, l: 1.0, c: [0, 0.05, 0.26, 0] },
  brand:    { t: T.GOUGE, w: 0.10, l: 1.0, c: [0, 0.75, 0.30, 1.0] },     // what the crook writes into bare stone
  hoof:     { t: T.HOOF, w: 0.26, l: 0.30, c: [0, 0.10, 0.45, 0] },
  runners:  { t: T.RUNNERS, w: 2.2, l: 3.0, unit: 1.89, c: [0, 0.10, 0.85, 0] },
};

const VERT = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
varying vec2 vP; varying vec4 vB; varying vec4 vC;
void main(){
  vP = position.xy; vB = iB; vC = iC;
  vec2 q = position.xy * iB.xy;
  vec2 w = iA.xy + q.y*iA.zw + q.x*vec2(iA.w, -iA.z);
  gl_Position = vec4(w / ${(EXTENT / 2).toFixed(1)}, 0., 1.);
}`;

const FRAG = /* glsl */`
varying vec2 vP; varying vec4 vB; varying vec4 vC;
float seed;
float h1(float n){ return fract(sin(n*12.9898 + seed*78.233)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)) + seed*17.17)*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return vn(p)*.55 + vn(p*2.1+3.)*.28 + vn(p*4.3+7.)*.17; }
float drop(vec2 p, vec2 c, vec2 d, float r, float st){
  vec2 q = p-c; return clamp((1. - length(vec2(dot(q,vec2(d.y,-d.x)), dot(q,d)/st))/r)*1.7, 0., 1.); }
float sole(vec2 p){                                            // +y = toes
  float f = length((p-vec2(.03,.36))/vec2(.74,.60)), h = length((p-vec2(0.,-.62))/vec2(.60,.36));
  float bridge = max(abs(p.x)/.46, abs(p.y+.22)/.34);
  return 1. - min(min(f,h), bridge); }
void main(){
  vec2 p = vP; int t = int(vB.z + .5); seed = vB.w; float r = length(p), v = 0.;
  float an = atan(p.y,p.x+1e-5);
  if (t==${T.POOL}) { v = clamp((1. - r - (fbm(p*2.6+seed)-.5)*.75*smoothstep(0.,.5,r))*1.5, 0., 1.); }
  else if (t==${T.SPLAT}) {
    float sp = .30 + .30*pow(abs(vn(vec2(an*2.6+9.,seed))), 2.) + .16*vn(vec2(an*8.,seed+3.));
    v = clamp((sp - r)/.20, 0., 1.);
    for (int i=0;i<20;i++){ float f=float(i); float a=h1(f)*6.2832, d=.30+.66*pow(h1(f+31.),.8);
      vec2 u=vec2(cos(a),sin(a)); v = max(v, drop(p, u*d, u, mix(.105,.035,d)*(.45+h1(f+57.)), 1.+2.4*h1(f+91.))); } }
  else if (t==${T.CAST}) {
    float y = p.y*.5+.5; float wd = mix(.16,.05,y) * smoothstep(1.,.75,y) * smoothstep(0.,.08,y);
    float bend = (vn(vec2(y*3.,seed))-.5)*.34*y;
    v = clamp((wd - abs(p.x-bend))/.07 * (.45+.8*vn(vec2(y*13.,seed+2.))), 0., 1.) * .95;
    for (int i=0;i<26;i++){ float f=float(i); float q=pow(h1(f),.75); float x=(h1(f+31.)-.5)*(.25+1.25*q);
      vec2 c=vec2(x*.86, -.92+1.82*q); vec2 u=normalize(vec2(x*.7,1.));
      v = max(v, drop(vec2(p.x,p.y*2.), vec2(c.x,c.y*2.), u, mix(.15,.05,q)*(.4+h1(f+57.)), 1.2+2.8*h1(f+91.))); } }
  else if (t==${T.DRIPS}) { for (int i=0;i<7;i++){ float f=float(i); float a=h1(f)*6.2832, d=.78*sqrt(h1(f+31.));
      v = max(v, drop(p, vec2(cos(a),sin(a))*d, vec2(0,1), .06+.13*h1(f+57.)*h1(f+61.), 1.)); } }
  else if (t==${T.GOUGE}) { float wd = pow(max(1.-p.y*p.y,0.),.6)*(.45+.45*vn(vec2(p.y*9.,seed))); v = clamp((wd-abs(p.x))*2.6,0.,1.); }
  else if (t==${T.BOOT}) { float s = sole(p); v = smoothstep(.0,.22,s) * (.74 + .26*smoothstep(-.2,.5,sin(p.y*25.+sin(p.x*3.)))); v *= .7+.5*vn(p*4.+seed); }
  else if (t==${T.SCORCH}) {
    float ray = pow(vn(vec2(an*5.3+4.,seed)),1.6)*.62 + .22*vn(vec2(an*17.,seed+5.));
    v = smoothstep(.40+ray*.62, .10, r + (fbm(p*5.)-.5)*.20); v *= .75+.5*fbm(p*9.); v *= mix(.55,1.,smoothstep(.0,.22,r)); }
  else if (t==${T.RING}) { float q = r + (fbm(p*3.4)-.5)*.26; v = smoothstep(.26,.0,abs(q-.66))*(.4+.9*fbm(vec2(an*4.,r*9.))); v += .35*smoothstep(.6,.1,r)*fbm(p*6.); v *= smoothstep(1.,.86,r); }
  else if (t==${T.CRACKS}) {
    for (int i=0;i<11;i++){ float f=float(i); float a=(f+.75*h1(f))/11.*6.2832; float len=.45+.52*h1(f+31.);
      vec2 u=vec2(cos(a),sin(a)), nrm=vec2(-u.y,u.x); float al=dot(p,u), ac=dot(p,nrm) + (vn(vec2(al*7.,f*3.+seed))-.5)*.20*al + (vn(vec2(al*23.,f+seed))-.5)*.05;
      float wd=.034*(1.-al/len); v=max(v, step(0.,al)*step(al,len)*clamp((wd-abs(ac))/.018,0.,1.));
      float a2=al-len*.42; float ac2=ac-(h1(f+71.)>.5?1.:-1.)*a2*.62; v=max(v, step(0.,a2)*step(al,len*.86)*clamp((.017-abs(ac2))/.016,0.,1.)); }
    v = max(v, smoothstep(.15,.03,r)*.9); }
  else if (t==${T.SMEAR}) { float q=vn(vec2(p.x*7.,p.y*1.1))*.6+vn(vec2(p.x*17.,p.y*2.))*.4; v = smoothstep(.36,.74,q)*smoothstep(1.,.35,abs(p.x))*smoothstep(1.,.25,abs(p.y)); }
  else if (t==${T.HOOF}) { float a=length((p-vec2(-.36,0.))/vec2(.40,.92)), b=length((p-vec2(.36,0.))/vec2(.40,.92)); v = smoothstep(1.,.72,min(a,b)); }
  else if (t==${T.RUNNERS}) { float x=abs(abs(p.x)-.86); v = smoothstep(.095,.05,x)*(.75+.4*vn(vec2(p.x*20.,p.y*5.)))*smoothstep(1.,.95,abs(p.y)); }
  else if (t==${T.DROP}) { v = drop(p, vec2(0.,-.30), vec2(0,1), .52, 1.25);                    // one fat drop and what jumped out of it
    for (int i=0;i<5;i++){ float f=float(i); float q=h1(f); v=max(v, drop(p, vec2((h1(f+31.)-.5)*1.3, .05+.85*q), vec2(0,1), .20*(1.-.6*q)*(.5+h1(f+57.)), 1.5)); } }
  else { float q=fbm(p*3.6+seed); v = smoothstep(.15,.62, (1.-r)*1.05 + (q-.5)*1.0) * (.55+.6*vn(p*9.)); v *= smoothstep(1.,.8,r); }
  if (v <= .003) discard;
  gl_FragColor = clamp(v,0.,1.) * vC;
}`;

const ADD = {
  transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
};

// a rough blood map on the CPU, so that boots know when they step in it
const CELLS = 160, CELL = EXTENT / CELLS;
const grid = new Float32Array(CELLS * CELLS);
const cellOf = (v) => Math.min(CELLS - 1, Math.max(0, ((v / EXTENT + 0.5) * CELLS) | 0));

export default function create(G) {
  const renderer = G.renderer;
  const iA = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iB = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iC = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const attrs = [iA, iB, iC];
  const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(quad, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('iA', iA); geo.setAttribute('iB', iB); geo.setAttribute('iC', iC);
  geo.instanceCount = 0;
  const stampMesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...ADD, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));

  // two full passes: take a little away (snow falls on it, cinders cool) and multiply (a new night)
  const uRect = { value: new THREE.Vector4(-1, -1, 1, 1) }, uSub = { value: new THREE.Vector4() }, uMul = { value: new THREE.Vector4(1, 1, 1, 1) };
  const passGeo = new THREE.BufferGeometry();
  passGeo.setAttribute('position', new THREE.BufferAttribute(quad, 3));
  passGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const passVert = 'uniform vec4 uRect; void main(){ gl_Position = vec4(mix(uRect.xy, uRect.zw, position.xy*.5+.5), 0., 1.); }';
  const subMesh = new THREE.Mesh(passGeo, new THREE.ShaderMaterial({
    ...ADD, blendEquation: THREE.ReverseSubtractEquation, blendEquationAlpha: THREE.ReverseSubtractEquation, side: THREE.DoubleSide,
    uniforms: { uRect, uCol: uSub }, vertexShader: passVert, fragmentShader: 'uniform vec4 uCol; void main(){ gl_FragColor = uCol; }',
  }));
  const mulMesh = new THREE.Mesh(passGeo, new THREE.ShaderMaterial({
    ...ADD, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor, side: THREE.DoubleSide,
    uniforms: { uRect: { value: new THREE.Vector4(-1, -1, 1, 1) }, uCol: uMul }, vertexShader: passVert, fragmentShader: 'uniform vec4 uCol; void main(){ gl_FragColor = uCol; }',
  }));
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  scene.matrixWorldAutoUpdate = false;
  for (const m of [mulMesh, subMesh, stampMesh]) { m.frustumCulled = false; m.visible = false; scene.add(m); }

  let count = 0, seedN = 1;
  let wantMul = true;                                                      // the first pass clears the map
  uMul.value.set(0, 0, 0, 0);
  const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };

  // cinders cool only where there are any
  const hot = { t: 0, x0: 9, z0: 9, x1: -9, z1: -9 };
  let coolT = 0, coverT = 0;

  function push(type, x, z, w, l, rot, r, g, b, a) {
    if (count >= MAX || !(Math.abs(x) < 30) || !(Math.abs(z) < 30)) return;
    const o = count++ * 4;
    iA.array[o] = x; iA.array[o + 1] = z; iA.array[o + 2] = Math.sin(rot); iA.array[o + 3] = Math.cos(rot);
    iB.array[o] = w * 0.5; iB.array[o + 1] = l * 0.5; iB.array[o + 2] = type; iB.array[o + 3] = rnd() * 20;
    iC.array[o] = r; iC.array[o + 1] = g; iC.array[o + 2] = b; iC.array[o + 3] = a;
    if (a > 0) {
      const e = Math.max(w, l) * 0.75, h = EXTENT / 2;
      if (hot.t <= 0) { hot.x0 = hot.z0 = 1; hot.x1 = hot.z1 = -1; }
      hot.x0 = Math.min(hot.x0, (x - e) / h); hot.x1 = Math.max(hot.x1, (x + e) / h);
      hot.z0 = Math.min(hot.z0, (z - e) / h); hot.z1 = Math.max(hot.z1, (z + e) / h);
      hot.t = 9;
    }
  }

  function soak(x, z, radius, amount) {
    const i0 = cellOf(x - radius), i1 = cellOf(x + radius), j0 = cellOf(z - radius), j1 = cellOf(z + radius);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) grid[j * CELLS + i] = Math.min(1, grid[j * CELLS + i] + amount);
  }

  /** My own marks: `scale` times the natural size of that kind. */
  function mark(kind, x, z, scale = 1, rot = rnd() * 6.2832, a = 1, len = 0) {
    const k = KINDS[kind];
    if (!k) return;
    const w = k.w * scale, l = len || k.l * scale;
    if (k.c[0] > 0.5 && k.t !== T.POOL) a *= 1 - 0.6 * bloodAt(x, z);         // after minutes of fighting still single marks, not one red lake
    push(k.t, x, z, w, l, rot, k.c[0] * a, k.c[1] * a, k.c[2] * a, k.c[3] * a);
    if (k.also) push(KINDS[k.also].t, x, z, w * 0.62, l * 0.62, rot, 0, 0, 0, a);
    if (k.c[0] > 0.5) soak(x, z, Math.min(w, l) * 0.32, 0.5 * a);
  }

  const NONE = {};
  /** For everybody: size = full width in METRES (left out: natural size), rot = yaw, a = strength. */
  function stamp(kind, x, z, o = NONE) {
    if (x && x.isVector3) { o = z || NONE; z = x.z; x = x.x; }              // stamp(kind, vec3, opts) works too
    const k = KINDS[kind], size = typeof o === 'number' ? o : o.size;
    if (k) mark(kind, x, z, size ? size / (k.unit || k.w) : 1, o.rot === undefined ? rnd() * 6.2832 : o.rot, o.a === undefined ? 1 : o.a, o.len || 0);
  }

  /** For particles that hit the ground: add(kind, pos, size in metres, yaw of the flight). */
  function add(kind, pos, size = 0.3, rot = rnd() * 6.2832) {
    if (kind === 'blood' && size < 0.6) stamp('drop', pos.x, pos.z, { size: size * 1.1, rot });
    else if (kind === 'scorch' && size < 0.9) stamp('ember', pos.x, pos.z, { size: size * 1.4, rot, a: 0.8 });
    else stamp(kind, pos.x, pos.z, { size, rot });
  }

  // things that land a moment later: blood needs time to fall
  const LATER = 48, later = Array.from({ length: LATER }, () => ({ t: -1, kind: '', x: 0, z: 0, o: { size: 1, rot: 0, a: 1 } }));
  let laterI = 0;
  function soon(t, kind, x, z, size, rot, a) {
    const l = later[laterI = (laterI + 1) % LATER];
    l.t = t; l.kind = kind; l.x = x; l.z = z; l.o.size = size; l.o.rot = rot; l.o.a = a;
  }

  // ------------------------------------------------------------------------------------------------------------- warnings
  const tells = Array.from({ length: TELLS }, () => ({ on: false, t: 0, time: 1, seed: 0 }));
  /** The snow shows where a blow will land. Circle {x,z,r,time} or lane {x,z,x2,z2,w,time}. Returns an id for untell(id). */
  function tell({ x, z, r = 2, time = 1, x2, z2, w = 2 }) {
    let id = tells.findIndex((q) => !q.on);
    if (id < 0) id = tells.reduce((best, q, i) => (q.t / q.time > tells[best].t / tells[best].time ? i : best), 0);
    const q = tells[id];
    q.on = true; q.t = 0; q.time = Math.max(0.05, time); q.seed = Math.floor(rnd() * 40);
    if (x2 !== undefined) {
      const dx = x2 - x, dz = z2 - z, len = Math.hypot(dx, dz) || 1;
      tellA[id].set((x + x2) / 2, (z + z2) / 2, w / 2, 0.0001);
      tellB[id].set(dx / len, dz / len, len / 2, q.seed);
    } else {
      tellA[id].set(x, z, r, 0.0001);
      tellB[id].set(0, 1, 0, q.seed);
    }
    return id;
  }
  function untell(id) { if (tells[id]) tells[id].on = false; }

  // ----------------------------------------------------------------------------------------------------- contact with the snow
  const snow = (o) => G.snow?.stamp?.(o);
  const press = { type: 'boot', x: 0, z: 0, rot: 0, sx: 0.18, sz: 0.38, depth: 0.8, rim: 0.5 };
  const line = { type: 'furrow', x: 0, z: 0, x2: 0, z2: 0, sx: 0.4, sz: 0.4, depth: 0.5, rim: 0.4 };
  const SURFACE = 0.15;

  function drag(type, x, z, x2, z2, width, depth, rim) {
    line.type = type; line.x = x; line.z = z; line.x2 = x2; line.z2 = z2; line.sx = width; line.sz = Math.hypot(x2 - x, z2 - z) || width;
    line.rot = Math.atan2(x2 - x, z2 - z); line.depth = depth; line.rim = rim;
    snow(line);
  }

  /** Follows one point of a weapon and carves wherever it really dips below the surface. */
  function carver(width, depth, gouge) {
    let px = 0, pz = 0, down = false;
    return {
      lift() { down = false; },
      at(p) {
        const under = SURFACE - p.y;
        if (under <= 0 || Math.hypot(p.x, p.z) > 27) { down = false; return; }
        if (!down) { px = p.x; pz = p.z; down = true; return; }
        const d = Math.hypot(p.x - px, p.z - pz);
        if (d < 0.07) return;
        if (d < 3) {
          const bite = Math.min(1, under / 0.12);
          drag('slash', px, pz, p.x, p.z, width, depth * (0.35 + 0.65 * bite), 0.5);
          if (gouge) push(T.GOUGE, (px + p.x) / 2, (pz + p.z) / 2, width * 0.9, d * 1.25, line.rot, 0, 0.10 * bite, 0.34 * bite, G.boss?.phase === 2 && gouge === 2 ? 0.8 : 0);
        }
        px = p.x; pz = p.z;
      },
    };
  }
  const swordTip = carver(0.09, 0.7, 1), hookTip = carver(0.26, 0.9, 2), hookButt = carver(0.16, 0.8, 1);

  let soles = 0, bossSoles = 0, bleedP = 0, bleedB = 0, dripT = 0, poolT = -1, poolX = 0, poolZ = 0, drinking = 0;
  let lastX = 0, lastZ = 0, rolling = false, sackX = 0, sackZ = 0, sackDown = false;
  let skid = false, skidX = 0, skidZ = 0, wasX = 0, wasZ = 0, lying = false;
  const SKID = new Set(['hurt', 'stagger', 'guardbreak']);
  const isRoll = (s) => typeof s === 'string' && (s.startsWith('roll') || s.startsWith('dodge') || s === 'dodging' || s === 'rolling');

  const bloodAt = (x, z) => grid[cellOf(z) * CELLS + cellOf(x)];

  function onPlayerStep(e) {
    const P = G.player, pos = e?.pos || P?.pos;
    if (!pos) return;
    const yaw = Math.hypot(P?.vel?.x || 0, P?.vel?.z || 0) > 0.6 ? Math.atan2(P.vel.x, P.vel.z) : (P?.yaw || 0);
    const side = e?.foot === 'L' || e?.foot === 'l' || e?.foot === 1 ? 1 : -1, fast = (e?.speed || 0) > 4.6;
    const atBody = P?.pos && Math.hypot(pos.x - P.pos.x, pos.z - P.pos.z) < 0.03;    // only the body's position was sent: put the foot beside it
    const x = pos.x + (atBody ? Math.cos(yaw) * 0.11 * side : 0), z = pos.z - (atBody ? Math.sin(yaw) * 0.11 * side : 0);
    press.type = 'boot'; press.x = x; press.z = z; press.rot = yaw + side * 0.12; press.sx = 0.19; press.sz = fast ? 0.46 : 0.39; press.depth = fast ? 0.95 : 0.78; press.rim = fast ? 0.75 : 0.45;
    snow(press);
    const wet = bloodAt(x, z);
    if (wet > 0.35) soles = Math.max(soles, 0.95);
    if (soles > 0.12) { push(T.BOOT, x, z, 0.18, 0.38, press.rot, 0.72 * soles, 0, 0.1, 0); soles *= 0.76; } else push(T.BOOT, x, z, 0.18, 0.38, press.rot, 0, 0.09, 0.34, 0);
  }

  function onBossStep(e) {
    const B = G.boss, pos = e?.pos || B?.pos;
    if (!pos) return;
    const w = Math.min(1.4, e?.weight || 1), yaw = B?.yaw || 0;
    press.type = 'boot'; press.x = pos.x; press.z = pos.z; press.rot = yaw; press.sx = 0.62; press.sz = 1.1; press.depth = 1; press.rim = 0.6 + 0.4 * w;
    snow(press);
    if ((B?.phase || 1) >= 2) {
      mark('burnstep', pos.x, pos.z, 1, yaw);
    } else {
      if (bloodAt(pos.x, pos.z) > 0.35) bossSoles = 1;
      if (bossSoles > 0.15) { push(T.BOOT, pos.x, pos.z, 0.6, 1.08, yaw, 0.7 * bossSoles, 0, 0.1, 0); bossSoles *= 0.6; } else push(T.BOOT, pos.x, pos.z, 0.6, 1.08, yaw, 0, 0.12, 0.3, 0);
    }
  }

  function dirRot(dir, fallback) { return dir && (dir.x || dir.z) ? Math.atan2(dir.x, dir.z) : fallback; }

  function onBossHurt(e) {
    const B = G.boss, pos = e?.pos || B?.pos;
    if (!pos) return;
    const big = e.crit ? 1.7 : e.heavy ? 1.3 : 0.85 + Math.min(0.5, (e.dmg || 0) / 200);
    const rot = dirRot(e.dir, rnd() * 6.28), sx = Math.sin(rot), sz = Math.cos(rot), y = Math.min(3, pos.y || 1.5), fall = Math.sqrt(y / 4.9);
    const reach = 0.5 + 0.35 * big + y * 0.25;
    soon(fall * 0.8, 'splash', pos.x + sx * reach, pos.z + sz * reach, big, rot + (rnd() - 0.5) * 0.5, 0.95);
    soon(fall, 'drops', pos.x + (rnd() - 0.5) * 0.8, pos.z + (rnd() - 0.5) * 0.8, big * 1.1, rnd() * 6, 0.9);
    if (e.crit) { soon(fall * 1.1, 'blood', pos.x + sx * 0.4, pos.z + sz * 0.4, 1.9, rot, 1); soon(fall * 1.4, 'splash', pos.x - sx * reach, pos.z - sz * reach, 1.5, rot + 3.14, 0.9); }
    if ((B?.phase || 1) >= 2) soon(fall, 'ember', pos.x + sx * reach * 0.8, pos.z + sz * reach * 0.8, 0.55 * big, rot, 0.75);
    bleedB = Math.min(9, bleedB + (e.heavy || e.crit ? 5 : 2.5));
  }

  function onPlayerHurt(e) {
    const P = G.player, pos = P?.pos || e?.pos;
    if (!pos) return;
    const rot = dirRot(e?.dir, (P?.yaw || 0) + Math.PI), big = 0.7 + Math.min(0.8, (e?.dmg || 20) / 60), sx = Math.sin(rot), sz = Math.cos(rot);
    soon(0.22, 'splash', pos.x + sx * (0.55 + 0.6 * big), pos.z + sz * (0.55 + 0.6 * big), big * 0.9, rot, 0.95);
    soon(0.28, 'drops', pos.x, pos.z, big, rot, 0.85);
    if (big > 1.1) soon(0.6, 'blood', pos.x + sx * 1.5, pos.z + sz * 1.5, 0.8 * big, rot, 0.8);
    if (drinking > 0) { soon(0.3, 'cocoa', pos.x + sx * 0.3 + 0.2, pos.z + sz * 0.3, 1, rot, 1); drinking = 0; }     // what a waste
    bleedP = Math.min(8, bleedP + 3);
  }

  function onImpact(e) {
    const pos = e?.pos, B = G.boss;
    if (!pos) return;
    const r = e.r || 2, p2 = (B?.phase || 1) >= 2;
    if (e.kind === 'crozier' || e.kind === 'body' || e.kind === 'sack') stamp(p2 ? 'hotcracks' : 'cracks', pos.x, pos.z, { size: r * (e.kind === 'crozier' ? 2.1 : 1.7), a: 0.6 + 0.4 * Math.min(1, e.power || 1) });
    else if (e.kind === 'gift') stamp('scorch', pos.x, pos.z, { size: r * 1.6 });
    else if (e.kind === 'dive' || e.kind === 'chimney') { stamp('sootring', pos.x, pos.z, { size: r * 2.4 }); stamp('hotcracks', pos.x, pos.z, { size: r * 1.8 }); }
  }

  const bus = G.bus;
  if (bus?.on) {
    bus.on('player:step', onPlayerStep);
    bus.on('boss:step', onBossStep);
    bus.on('boss:hurt', onBossHurt);
    bus.on('player:hurt', onPlayerHurt);
    bus.on('impact', onImpact);
    bus.on('player:healstart', () => { drinking = 2; });
    bus.on('player:heal', () => { drinking = 0; });
    bus.on('player:death', () => { const P = G.player?.pos; if (P) { poolT = 0; poolX = P.x; poolZ = P.z; } });
    bus.on('break', (e) => { if (e?.pos && e.kind === 'gift') stamp('soot', e.pos.x, e.pos.z, { size: 1, a: 0.35 }); });
  }

  function fixed(dt) {
    const P = G.player, B = G.boss;
    if (P?.pos) {
      const roll = isRoll(P.state), x = P.pos.x, z = P.pos.z;
      if (roll) {
        if (!rolling) { lastX = x; lastZ = z; }
        if (Math.hypot(x - lastX, z - lastZ) > 0.16) {
          drag('furrow', lastX, lastZ, x, z, 0.62, 0.6, 0.6);
          if (bloodAt(x, z) > 0.4) soles = 1;
          if (bleedP > 0.5 && P.hp < P.maxHp * 0.5) push(T.SMEAR, x, z, 0.5, 0.6, line.rot, 0.55, 0, 0, 0);
          lastX = x; lastZ = z;
        }
      }
      rolling = roll;
      // pushed back by a blow: two heels plough through the snow
      const fast = dt > 0 ? Math.hypot(x - wasX, z - wasZ) / dt : 0; wasX = x; wasZ = z;
      const skids = SKID.has(P.state) || (P.guard && !roll && fast > 2.8 && fast < 30);
      if (skids) {
        if (!skid) { skidX = x; skidZ = z; }
        const dx = x - skidX, dz = z - skidZ, d = Math.hypot(dx, dz);
        if (d > 0.13) {
          const ox = dz / d * 0.13, oz = -dx / d * 0.13;
          drag('slash', skidX + ox, skidZ + oz, x + ox, z + oz, 0.17, 0.5, 0.5); drag('slash', skidX - ox, skidZ - oz, x - ox, z - oz, 0.17, 0.5, 0.5);
          skidX = x; skidZ = z;
        }
      }
      skid = skids;
      // knocked flat: the snow keeps the shape of you
      const down = P.state === 'knockdown' && P.grounded !== false;
      if (down && !lying && P.stateT > 0.12) {
        lying = true;
        press.type = 'body'; press.x = x; press.z = z; press.rot = P.yaw || 0; press.sx = 0.85; press.sz = 1.8; press.depth = 0.46; press.rim = 0.35; snow(press);
        mark('smear', x, z, 0.9, P.yaw || 0, 0.7);
      } else if (P.state !== 'knockdown') lying = false;
      if (P.sword?.tip) swordTip.at(P.sword.tip);
      // someone who is badly hurt leaves a trail
      if (bleedP > 0) bleedP -= dt;
      dripT -= dt;
      if (dripT <= 0) {
        dripT = 0.8;
        const low = P.maxHp ? P.hp / P.maxHp : 1;
        if (G.state === 'fight' && (bleedP > 0 || low < 0.3)) stamp('drops', x + (rnd() - 0.5) * 0.4, z + (rnd() - 0.5) * 0.4, { size: 0.4 + 0.35 * (1 - low), a: 0.8 });
        if (B?.pos && bleedB > 0) stamp(B.phase >= 2 ? 'ember' : 'drops', B.pos.x + (rnd() - 0.5) * 1.6, B.pos.z + (rnd() - 0.5) * 1.6, { size: B.phase >= 2 ? 0.3 : 0.8, a: B.phase >= 2 ? 0.6 : 0.9 });
      }
    }
    if (bleedB > 0) bleedB -= dt;
    if (B?.crozier) { if (B.crozier.tip) hookTip.at(B.crozier.tip); if (B.crozier.base) hookButt.at(B.crozier.base); }
    const sk = B?.sack?.pos;
    if (sk && !G.sack) {                                                  // (the real sack ploughs its own trench)
      const r = B.sack.r || 0.9;
      if (sk.y - r < 0.1 && Math.hypot(sk.x, sk.z) < 26) {
        const d = Math.hypot(sk.x - sackX, sk.z - sackZ);
        if (!sackDown || d > 3) { sackX = sk.x; sackZ = sk.z; sackDown = true; } else if (d > 0.2) { drag('furrow', sackX, sackZ, sk.x, sk.z, r * 1.25, 0.55, 0.5); sackX = sk.x; sackZ = sk.z; }
      } else sackDown = false;
    }
    if (drinking > 0) drinking -= dt;
    if (poolT >= 0) {                                                       // the pool under the fallen keeps growing
      const before = Math.floor(poolT / 0.35); poolT += dt;
      const n = Math.floor(poolT / 0.35);
      if (before === 0 && n === 0 && poolT - dt <= 0) { press.type = 'body'; press.x = poolX; press.z = poolZ; press.rot = P?.yaw || 0; press.sx = 0.8; press.sz = 1.8; press.depth = 0.7; press.rim = 0.4; snow(press); }
      if (n !== before && n < 14) push(T.POOL, poolX, poolZ, 0.5 + n * 0.17, 0.5 + n * 0.17, 0.7, 0.3, 0, 0.05, 0);
      if (poolT > 6) { soak(poolX, poolZ, 0.7, 1); poolT = -1; }
    }
    for (const l of later) if (l.t >= 0) { l.t -= dt; if (l.t < 0) mark(l.kind, l.x, l.z, l.o.size, l.o.rot, l.o.a); }
    let n = 0;
    for (let i = 0; i < TELLS; i++) {
      const q = tells[i];
      if (q.on) { q.t += dt; const f = q.t / q.time; tellA[i].w = f < 1 ? Math.max(f, 0.0001) : 1 + (q.t - q.time) * 0.9; tellB[i].w = q.seed + 0.97 * Math.min(1, Math.max(0, 1 - (q.time - q.t) / 0.25)); if (tellA[i].w > 1.35) q.on = false; }
      if (!q.on) tellA[i].set(999, 999, 0.01, 0); else n = i + 1;
    }
    stainUniforms.uTellN.value = n;
    stainUniforms.uTellHot.value = (B?.phase || 1) >= 2 ? 1 : 0;
  }

  /** Brings the map up to date: at most one small draw call into the texture, and only when something changed. */
  let mipT = 0, mipOld = false, drainWait = 0, drainFor = 0, drainSec = 10, drainT = 0;
  /** The morning takes the blood back: after `wait` seconds everything red is gone within `sec`. */
  function drain(wait = 0, sec = 10) { drainWait = wait; drainFor = drainSec = sec; drainT = 0; }
  function flush() {
    const rdt = G.rdt || 0.016, dt = G.dt ?? rdt;
    if (hot.t > 0) { hot.t -= dt; coolT += dt; }
    coverT += dt; mipT += rdt;
    let sub = false;
    if (drainWait > 0) drainWait -= rdt; else if (drainFor > 0) { drainFor -= rdt; drainT += rdt; }
    if (drainFor > 0 && drainT > 0.15) { const k = drainT / drainSec * 1.15; uSub.value.set(k, k * 0.6, k * 0.6, k); uRect.value.set(-1, -1, 1, 1); drainT = 0; sub = true; }
    else if (hot.t > 0 && coolT > 0.14) { uSub.value.set(0, 0, 0, Math.max(1, Math.round(coolT * 34)) / 255); uRect.value.set(hot.x0, hot.z0, hot.x1, hot.z1); coolT = 0; sub = true; }
    else if (coverT > 3.5) { uSub.value.set(1 / 255, 1 / 255, 2 / 255, hot.t > 0 ? 0 : 4 / 255); uRect.value.set(-1, -1, 1, 1); coverT = 0; sub = true; }
    if (!sub && !count && !wantMul && mipOld && mipT > 0.13) push(0, 0, 0, 0.01, 0.01, 0, 0, 0, 0, 0);
    if (!sub && !count && !wantMul) return;

    if (count) {
      geo.instanceCount = count;
      for (const at of attrs) { at.clearUpdateRanges(); at.addUpdateRange(0, count * 4); at.needsUpdate = true; }
    }
    // the small copies for far away are renewed a few times a second, not for every single mark
    const mips = mipT > 0.13 || wantMul;
    rt.texture.mipmapsAutoUpdate = mips; mipOld = !mips; if (mips) mipT = 0;
    stampMesh.visible = count > 0; subMesh.visible = sub; mulMesh.visible = wantMul;
    mulMesh.renderOrder = 0; subMesh.renderOrder = 1; stampMesh.renderOrder = 2;
    const oldRT = renderer.getRenderTarget(), oldAuto = renderer.autoClear, oldShadow = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(oldRT);
    renderer.autoClear = oldAuto; renderer.shadowMap.autoUpdate = oldShadow;
    count = 0; wantMul = false;
  }

  // He keeps count. Every death is one stroke of his crozier in the snow in front of the gate, in fives; the newest still glows.
  const TALLY = [[-3.7, 12.3], [1.3, 12.3], [4.5, 11.2], [-6.9, 11.2], [1.4, 9.3], [-3.8, 9.3]];
  function tally(n, glow) {
    const from = Math.max(0, Math.ceil(n / 5) - TALLY.length) * 5;            // room for thirty, then the oldest are snowed in
    for (let i = from; i < n; i++) {
      const [gx, gz] = TALLY[Math.floor(i / 5) % TALLY.length], k = i % 5, wob = Math.sin(i * 12.9898) * 0.5;
      let x1, z1, x2, z2;
      if (k < 4) { x1 = gx + k * 0.62 + wob * 0.12; z1 = gz + 1.05 + wob * 0.2; x2 = gx + k * 0.62 - wob * 0.14; z2 = gz - 1.05 - wob * 0.2; }
      else { x1 = gx - 0.45; z1 = gz + 0.62; x2 = gx + 2.35; z2 = gz - 0.55; }
      drag('slash', x1, z1, x2, z2, 0.16, 0.95, 0.28);
      const fresh = glow && i === n - 1, len = Math.hypot(x2 - x1, z2 - z1);
      push(T.GOUGE, (x1 + x2) / 2, (z1 + z2) / 2, 0.16, len * 1.1, line.rot, 0, fresh ? 0.5 : 0.16, 0.4, 0);
      if (fresh) push(T.CINDER, (x1 + x2) / 2, (z1 + z2) / 2, 0.36, len * 1.12, line.rot, 0, 0.1, 0.2, 1);
    }
  }

  const deaths = [];                                                        // where you fell, night after night
  return {
    stamp, add, tell, untell, bloodAt, drain, deaths,
    texture: rt.texture, uniforms: stainUniforms, glsl: STAIN_GLSL,
    init() {
      // draw every pass once behind the loading screen, so nothing has to be compiled during the fight
      push(0, 0, 0, 0.01, 0.01, 0, 0, 0, 0, 0);
      mipT = 1; coolT = 1; hot.t = 0.001; flush();
      mipT = 1; hot.t = 0; coverT = 9; push(0, 0, 0, 0.01, 0.01, 0, 0, 0, 0, 0); flush();
    },
    fixed,
    late() { stainUniforms.uStainT.value = G.time || 0; flush(); },
    reset() {
      const first = !(G.attempt > 1);
      if (first) deaths.length = 0;
      else if (poolX || poolZ) { deaths.push({ x: poolX, z: poolZ }); if (deaths.length > 24) deaths.shift(); }
      // a new night: fresh snow lies over the last one, but not deep enough to hide it
      if (first) uMul.value.set(0, 0, 0, 0); else uMul.value.set(0.42, 0.35, 0.2, 0);
      wantMul = true; count = 0; drainFor = drainWait = 0;
      for (let i = 0; i < grid.length; i++) grid[i] = 0;
      for (const l of later) l.t = -1;
      for (const q of tells) q.on = false;
      stainUniforms.uTellN.value = 0;
      soles = bossSoles = bleedP = bleedB = drinking = 0; poolT = -1; poolX = poolZ = 0; hot.t = 0; rolling = false; sackDown = false; skid = lying = false;
      swordTip.lift(); hookTip.lift(); hookButt.lift();
      const count0 = Math.max(G.attempt - 1, G.list?.memory?.deaths | 0);      // he remembers the nights before this one too
      if (count0 > 0) tally(count0, !first);
    },
  };
}
