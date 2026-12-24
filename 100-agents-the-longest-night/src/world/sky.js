// @module key=sky order=20
// The sky of the longest night: moon, ice halo, stars, clouds and aurora, a lunar eclipse for phase 2, sunrise for the victory.
// Aurora and clouds are ray-marched into two small textures, one slice per frame, and cross-faded: soft things are cheap that way.
// Moon and stars are drawn at full resolution on top, so they stay sharp. 3 to 5 draw calls in all, nothing allocated while playing.
//
// G.sky: moonDir, sunDir, horizonColor, envMap / envMap2 (PMREM for scene.environment, phase 1 / 2), uniforms + SKY_GLSL (vec3 skySample(vec3 dir))
//        setPhase(n, seconds)  eclipse(0..1)  setDawn(0..1)  flare(amount, 'gold'|'blue'|'red', yaw)  setSin(0..1)  flyBy(seconds)  fallingStar()  setMoonScale(s)
import * as THREE from 'three';
import * as LAYOUT from './layout.js';

const HORIZON = 0x1c2c4e;
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]).normalize();
const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (k) => k * k * (3 - 2 * k);

// ---------------------------------------------------------------- shared GLSL
const COMMON = /* glsl */`
precision highp float;
#define TAU 6.2831853
#define HPI 1.57079633
uniform sampler2D uNoise;
vec4 n4(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return textureLod(uNoise,(i+f+.5)/256.,0.); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n4(p).x; p=mat2(1.6,1.2,-1.2,1.6)*p+17.3; a*=.5; } return s; }
vec3 dirOf(vec2 uv){ float az=uv.x*TAU-3.14159265, el=HPI*pow(uv.y,1.5), c=cos(el); return vec3(sin(az)*c, sin(el), cos(az)*c); }
`;

// For everybody who wants the live sky in a reflection: spread G.sky.uniforms into yours, paste SKY_GLSL, call skySample(dir).
export const SKY_GLSL = /* glsl */`
uniform sampler2D uSkyA, uSkyB, uAurA, uAurB;
uniform float uSkyK, uAurK, uAurGain;
uniform vec3 uSkyMoonDir, uSkyMoonCol, uSkyHorizon;
vec2 skyUv(vec3 d){ return vec2(atan(d.x,d.z)/6.2831853+.5, pow(clamp(asin(clamp(d.y,0.,1.))/1.57079633,0.,1.),.6666667)); }
vec3 skySample(vec3 d){
  vec2 uv=skyUv(d);
  vec4 b=mix(textureLod(uSkyA,uv,0.),textureLod(uSkyB,uv,0.),uSkyK);
  vec3 a=mix(textureLod(uAurA,uv,0.).rgb,textureLod(uAurB,uv,0.).rgb,uAurK);
  vec3 c=b.rgb+a*uAurGain*(.25+.75*b.a);
  c+=uSkyMoonCol*smoothstep(.9975,.9988,dot(d,uSkyMoonDir))*b.a;
  return mix(uSkyHorizon,c,smoothstep(-.03,.03,d.y));
}
`;

const TRI_VS = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

// ---------------------------------------------------------------- aurora: thin curtains, marched from the lower edge up
const AURORA_FS = /* glsl */`
${COMMON}
uniform float uT, uRed, uSin, uCalm;
varying vec2 vUv;
void main(){
  vec3 d=dirOf(vUv);
  vec2 dp=d.xz/max(d.y,.045);                       // where this ray crosses the lower edge of the curtains, seen from above
  float dist=length(dp);
  const float H=2.7;
  vec3 acc=vec3(0.);
  vec2 hd=normalize(d.xz+1e-5);
  float ne=pow(.5+.5*dot(hd,vec2(.50,-.866)),3.);
  for(int i=0;i<STEPS;i++){
    float x=(float(i)+.5)/float(STEPS), u=pow(x,1.7), du=1.7*pow(x,.7)/float(STEPS);   // fine steps at the bright lower edge
    float grow=.80*H*du*dist;                         // thin sheets are widened to the step size: no banding near the horizon
    vec2 p=dp*(1.+H*u);
    vec4 a=n4(p*.115+vec2(uT*.011,-uT*.006));        // slow bends, patches
    vec4 b=n4(p*.43+vec2(-uT*.031,uT*.019)+31.);     // folds
    vec2 q=p+(a.xy-.5)*6.4+(b.xy-.5)*1.5;
    float v=q.y*.19+q.x*.045+.23;
    float dd=(fract(v)-.5)/.19;
    float w0=.13+.20*a.w;
    float ww=min(sqrt(w0*w0+grow*grow),1.05);
    float s=exp(-dd*dd/(ww*ww))*w0/ww;
    float along=q.x*.95-q.y*.2;
    vec4 r=n4(vec2(along*4.6+uT*.55, floor(v)*7.3+uT*.05));
    vec4 r2=n4(vec2(along*1.3-uT*.21, floor(v)*3.1+50.));
    float ray=mix(.22+1.7*r.x*r.x,.72,smoothstep(.06,.34,grow))*(.25+1.35*r2.y*r2.y);
    float patchy=smoothstep(.40,.74,a.z+.12*r2.x+.20*ne);
    float reach=mix(3.4,2.1,r2.z);                   // some rays shoot higher than others
    float prof=smoothstep(0.,.055,u)*exp(-u*reach)*(1.+1.4*exp(-u*u*140.));
    vec3 cold=mix(vec3(.30,.72,.88),vec3(.16,.47,.72),smoothstep(.02,.30,u));   // quiet steel blue: #2F5F73 at the core, #1D3350 at the top
    cold=mix(cold,vec3(.10,.26,.58),smoothstep(.25,.90,u));
    vec3 hot=mix(vec3(1.15,.40,.09),vec3(.62,.085,.04),smoothstep(.015,.20,u));
    hot=mix(hot,vec3(.13,.016,.035),smoothstep(.22,.80,u));
    float sinful=smoothstep(1.36-uSin*1.05,1.62-uSin*1.05,r2.w+.35*a.x);   // the naughtier you are, the more threads turn red
    acc+=s*ray*patchy*prof*du*mix(cold,hot,max(uRed,sinful));
  }
  acc*=H;
  float where=.30+.95*pow(.5+.5*dot(hd,vec2(.50,-.866)),1.6)+.25*pow(.5+.5*dot(hd,vec2(-.9,.43)),6.);   // strongest right of the towers
  acc*=where*smoothstep(.015,.20,d.y)*mix(1.,.72,smoothstep(.5,1.,d.y));
  gl_FragColor=vec4(acc*3.1*uCalm,1.);
}`;

// ---------------------------------------------------------------- base: gradient, moon scatter, ice halo, milky way, clouds. a = what stars and moon keep
const BASE_FS = /* glsl */`
${COMMON}
uniform float uT, uRed, uCover;
uniform vec3 uMoonDir, uMoonCol, uHorizon, uMid, uZenith;
varying vec2 vUv;
void main(){
  vec3 d=dirOf(vUv);
  float y=d.y;
  vec3 col=mix(uHorizon,uMid,smoothstep(0.,.30,y));
  col=mix(col,uZenith,smoothstep(.18,.92,y));
  float m=max(dot(d,uMoonDir),0.);
  // milky way
  vec3 gp=normalize(vec3(.62,.34,.71));
  float gb=dot(d,gp);
  vec2 gq=vec2(atan(dot(d,cross(gp,vec3(0.,1.,0.))),d.y)*3.2,gb*5.);
  float gn=fbm(gq*1.6+3.);
  float rift=smoothstep(.30,.62,fbm(gq*vec2(1.3,2.6)+19.)+abs(gb)*1.4);
  float mw=exp(-gb*gb*18.)*(.35+1.3*gn*gn)*mix(.35,1.,rift);
  col+=mw*mix(vec3(.030,.040,.072),vec3(.050,.022,.024),uRed)*(1.-.85*pow(m,3.))*smoothstep(.02,.35,y);
  // light scattered around the moon
  col+=uMoonCol*(.008*pow(m,5.)+.015*pow(m,28.)+.040*pow(m,170.)+.13*pow(m,900.));
  // ice crystals in the air: the 22 degree halo, sharp inside, soft outside, and its two mock moons
  float deg=acos(min(m,1.))*57.29578;
  float ring=smoothstep(20.7,22.,deg)*exp(-max(deg-22.,0.)*.42);
  vec2 md=normalize(uMoonDir.xz), pd=normalize(d.xz+1e-5);
  float side=exp(-pow(abs((asin(clamp(y,-1.,1.))-asin(uMoonDir.y))*57.29578),2.)*.22);
  col+=uMoonCol*ring*(.013+.055*side)*mix(vec3(1.06,1.,.94),vec3(.9,1.,1.12),smoothstep(21.,25.,deg));
  // phase 2: something burns behind the horizon
  float em=n4(vec2(atan(d.x,d.z)*3.5,uT*.05)).x;
  col+=uRed*vec3(.62,.17,.035)*(exp(-y*46.)*.34+exp(-y*13.)*.055)*(.35+1.1*em);
  // thin high clouds, silver near the moon
  vec2 cp=d.xz/(y+.13)*.72+vec2(uT*.0065,uT*.0021);
  vec2 warp=n4(cp*.9+7.).xy-.5;
  float n=fbm(cp*vec2(1.05,1.75)+warp*1.15);
  float nl=fbm((cp+normalize(uMoonDir.xz)*-.11)*vec2(1.05,1.75)+warp*1.15);
  float dens=smoothstep(uCover,uCover+.34,n)*smoothstep(.0,.12,y);
  float lit=clamp(.5+(n-nl)*3.2,0.,1.);
  float tr=exp(-dens*2.6);
  float edge=dens*exp(-dens*2.2)*2.7;
  vec3 cloud=mix(uHorizon*.55,uHorizon*1.25,lit)+uMoonCol*(edge*(.020+.085*pow(m,10.)+.16*pow(m,110.))+lit*.018);
  col=mix(col,cloud,1.-tr);
  gl_FragColor=vec4(col,tr);
}`;

// ---------------------------------------------------------------- the dome
const DOME_VS = /* glsl */`
varying vec3 vDir;
void main(){
  vDir=position;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position.z=0.;
  #else
  gl_Position.z=gl_Position.w*.999999;
  #endif
}`;
const DOME_FS = /* glsl */`
precision highp float;
varying vec3 vDir;
${SKY_GLSL}
uniform vec4 uFlare; uniform vec3 uFlareCol;
uniform float uDawn, uBolt, uRidge; uniform vec3 uSunDir;
void main(){
  vec3 d=normalize(vDir);
  vec2 uv=skyUv(d);
  vec4 b=mix(textureLod(uSkyA,uv,0.),textureLod(uSkyB,uv,0.),uSkyK);
  vec3 a=mix(textureLod(uAurA,uv,0.).rgb,textureLod(uAurB,uv,0.).rgb,uAurK);
  // a pulse of light that runs through the curtains, away from where it was struck
  float daz=abs(fract(uv.x-uFlare.x+.5)-.5)*2.;
  float wave=exp(-pow(abs((daz-uFlare.y)*uFlare.w),2.))*uFlare.z;
  float lum=dot(a,vec3(.3,.5,.2));
  a=mix(a,uFlareCol*(lum*(6.+7.*wave)+.012*wave),min(wave*1.3,1.));
  float up=smoothstep(-.02,.035,d.y);
  vec3 col=b.rgb+a*uAurGain*(.22+.78*b.a);
  col=mix(uSkyHorizon,col,up);
  col*=mix(1.,.55,smoothstep(0.,-.35,d.y));
  col+=uBolt*vec3(.9,.35,.12)*(1.-b.a)*.8;
  if(uDawn>.001){
    float s=max(dot(d,uSunDir),0.), h=clamp((d.y-uRidge)/(1.-uRidge),0.,1.);
    float flat_=max(dot(normalize(d.xz+1e-5),normalize(uSunDir.xz)),0.);
    vec3 dayTop=vec3(.050,.145,.30), dayMid=vec3(.150,.200,.290), glow=vec3(1.05,.43,.115);   // gold at the ridge, champagne above it, then clear cold blue
    vec3 day=mix(mix(vec3(.095,.115,.20),glow,pow(flat_,3.2)),mix(dayMid,vec3(.52,.41,.235),pow(flat_,3.)*.80),smoothstep(.0,.26,h));
    day=mix(day,dayTop,smoothstep(.10,.56,h));
    day+=vec3(1.4,.62,.20)*(.10*pow(s,10.)+.32*pow(s,70.)+1.1*pow(s,900.));
    float cl=1.-b.a;
    day=mix(day,mix(vec3(.15,.14,.21),vec3(1.25,.46,.17),pow(flat_,1.8)*(1.-smoothstep(.05,.85,h)*.75)),cl*.72);
    day+=vec3(26.,17.,8.)*smoothstep(.99955,.99972,s);
    col=mix(col,day,smoothstep(0.,1.,uDawn))*1.;
  }
  gl_FragColor=vec4(col,1.);
}`;

// ---------------------------------------------------------------- the moon: baked once (seas where they really are, craters, rays), then lit live
const MOON_BAKE_FS = /* glsl */`
precision highp float;
varying vec2 vUv;
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*vn(p); p=p*2.03+11.7; a*=.5; } return s; }
vec3 at(float lat,float lon){ lat*=.0174533; lon*=.0174533; return vec3(cos(lat)*sin(lon),sin(lat),cos(lat)*cos(lon)); }
float sea(vec3 n,float lat,float lon,float r){ float d=length(n-at(lat,lon))/r; return exp(-d*d*1.15); }
float rays(vec3 n,float lat,float lon,float len,float seed){
  vec3 c=at(lat,lon); vec3 t=normalize(cross(vec3(0.,1.,0.),c)), b=cross(c,t); vec3 q=n-c; float d=length(q);
  float a=atan(dot(q,b),dot(q,t));
  float s=pow(vn(vec3(cos(a)*5.,sin(a)*5.,seed)),3.)*2.6+.35*vn(vec3(cos(a)*15.,sin(a)*15.,seed+3.));
  return s*exp(-d/len)*smoothstep(.0,.03,d)+exp(-d*d/(len*len*.012))*.9;
}
void main(){
  vec2 p=(vUv*2.-1.)*1.02; float r2=dot(p,p);
  vec3 n=vec3(p,sqrt(max(1.-r2,0.)));
  float f=0.;
  f+=sea(n,34.,-17.,.33)+sea(n,27.,18.,.20)+sea(n,9.,31.,.25)+sea(n,17.,59.,.115)+sea(n,-7.,51.,.19)+sea(n,-15.,35.,.10);
  f+=sea(n,22.,-55.,.30)+sea(n,3.,-48.,.30)+sea(n,-24.,-39.,.115)+sea(n,-20.,-15.,.20)+sea(n,-9.,-25.,.17)+sea(n,13.,4.,.10);
  f+=.8*(1.-smoothstep(.02,.10,abs(n.y-.84+n.x*n.x*.14)))*(1.-smoothstep(.2,.6,abs(n.x)));
  f=min(f,1.1)+(fb(n*3.1+5.)-.48)*.95+(fb(n*11.)-.48)*.55;
  float m=smoothstep(.42,.66,f+(fb(n*27.)-.48)*.22);
  float deep=smoothstep(.62,1.15,f);
  float ground=fb(n*4.5), fine=fb(n*19.);
  float alb=mix(.74+.62*(ground-.5),.33-.085*deep+.34*(ground-.5),m)*(.74+.52*fine);
  float hgt=0.;
  float sc=5.;
  for(int o=0;o<4;o++){
    vec3 q=n*sc+float(o)*7.7, c=floor(q);
    for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec3 g=c+vec3(x,y,z), h=h33(g+3.1);
      if(h.z>.62) continue;
      float rr=mix(.08,.42,h.x*h.x*h.x)*(1.-m*.55);
      float e=length(q-(g+.25+.5*h33(g+57.)))/rr;
      if(e<2.2){
        float bowl=e<1.?(e*e-1.)*.8:0.;
        float rim=exp(-(e-1.)*(e-1.)*9.)*.34;
        hgt+=(bowl+rim+(e<.25?.25*(1.-e*4.):0.))*rr/sc;
        alb+=(exp(-e*e*1.3)*.17*(h.y-.30)+exp(-(e-1.)*(e-1.)*22.)*.05)*(1.-m*.5);
      }
    }
    sc*=1.9;
  }
  hgt+=(fine-.5)*.012*(1.-m*.7)+(ground-.5)*.03;
  alb+=.52*rays(n,-43.,-11.,.46,1.)+.34*rays(n,10.,-20.,.19,4.)+.27*rays(n,8.,-38.,.13,7.)+.26*rays(n,24.,-47.,.08,9.)+.16*rays(n,16.,47.,.08,12.);
  float px=length(vec2(dFdx(p.x),dFdy(p.y)))*.7071;
  vec3 nn=normalize(n-vec3(dFdx(hgt),dFdy(hgt),0.)/max(px,1e-5)*.80*n.z*smoothstep(.12,.45,n.z));
  vec3 L=normalize(vec3(.24,.13,.96));
  float base=max(dot(n,L),0.), rel=max(dot(nn,L),0.);
  float sh=pow(base,.40)*mix(1.,rel/max(base,.08),.50);
  float limb=mix(.66,1.,pow(max(n.z,0.),.5));
  vec3 tint=mix(vec3(1.,.965,.91),vec3(.86,.92,1.),m*.8);
  float lum=alb*sh*limb;
  float dark=.018;                                   // earthshine
  gl_FragColor=vec4(tint*(lum+dark*alb), 1.);
}`;
const MOON_VS = /* glsl */`
uniform vec3 uMoonDir; uniform float uSize;
varying vec2 vP;
void main(){
  vec3 w=mat3(viewMatrix)*uMoonDir;
  vP=position.xy*1.05;
  w.xy+=vP*tan(uSize)*-w.z;                          // screen-aligned: a perfect circle wherever it stands in the picture
  gl_Position=projectionMatrix*vec4(w,1.);
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position.z=0.;
  #else
  gl_Position.z=gl_Position.w*.999998;
  #endif
}`;
const MOON_FS = /* glsl */`
precision highp float;
varying vec2 vP;
${SKY_GLSL}
uniform sampler2D uMoonTex; uniform float uEclipse, uGain, uDawn, uTurn;
void main(){
  float r=length(vP), aa=fwidth(r)*1.2;
  float disc=1.-smoothstep(1.-aa,1.,r);
  if(disc<=0.) discard;
  float c=cos(uTurn), s=sin(uTurn);
  vec2 q=mat2(c,-s,s,c)*vP;
  vec3 t=texture2D(uMoonTex,q/1.02*.5+.5).rgb;
  vec3 col=t*mix(vec3(.90,.97,1.12),vec3(1.),.35);
  // the shadow of the earth: a circle 2.7 moons wide that crawls in from the upper left
  vec2 sc=mix(vec2(-3.45,2.0),vec2(-.88,.58),uEclipse);
  float e=length(vP-sc)/2.7;
  float um=1.-smoothstep(.93,1.03,e);
  float depth=clamp(1.-e,0.,1.);
  float tl=dot(t,vec3(.333));
  vec3 blood=mix(vec3(.78,.24,.075),vec3(.36,.050,.020),smoothstep(0.,.62,depth))*(.20+1.05*tl*tl)*mix(.36,1.9,smoothstep(.93,1.,uEclipse));
  vec3 rim=vec3(.20,.42,.50)*smoothstep(.90,.97,e)*(1.-smoothstep(.97,1.05,e));
  col=mix(col,blood+rim*tl*.6,um*step(.001,uEclipse));
  vec2 uv=skyUv(normalize(uSkyMoonDir));
  float tr=mix(textureLod(uSkyA,uv+vec2(vP.x*.010,vP.y*.016),0.).a,textureLod(uSkyB,uv+vec2(vP.x*.010,vP.y*.016),0.).a,uSkyK);
  float solid=smoothstep(.0,.10,tl);
  gl_FragColor=vec4(col*uGain, disc*solid*mix(1.,.45,(1.-tr))*(1.-uDawn*.86));
}`;

// ---------------------------------------------------------------- stars: points with a size in pixels
const STAR_VS = /* glsl */`
attribute vec4 aStar; // rgb, magnitude 0..1
attribute float aSeed;
uniform float uT, uPx, uDawn, uMoonSize;
${SKY_GLSL}
varying vec4 vC; varying float vBig;
void main(){
  vec3 d=position;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*d,1.);
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position.z=0.;
  #else
  gl_Position.z=gl_Position.w*.999999;
  #endif
  float mag=aStar.a;
  float low=1.-smoothstep(.05,.55,d.y);
  float tw=.5+.5*sin(uT*(2.+5.*fract(aSeed*7.1))+aSeed*61.)*sin(uT*(1.3+3.*fract(aSeed*3.7))+aSeed*17.);
  tw=mix(1.,.35+1.1*tw,mix(.25,.85,low));
  vec2 uv=skyUv(d);
  float tr=textureLod(uSkyA,uv,0.).a;
  float md=dot(d,uSkyMoonDir);
  float clear=(1.-smoothstep(cos(uMoonSize*2.6),cos(uMoonSize*1.15),md))*(1.-.6*pow(max(md,0.),14.));
  float vis=tr*tr*clear*smoothstep(.02,.22,d.y)*(1.-uDawn);
  float size=mix(1.55,4.6,mag*mag)*uPx;
  float want=max(size,1.7);
  gl_PointSize=want*(1.+2.2*step(.82,mag));
  vBig=step(.82,mag);
  vC=vec4(aStar.rgb*(.10+1.9*mag*mag*mag)*tw*(size*size)/(want*want),vis);
  if(vis<.01) gl_Position=vec4(2.,2.,2.,1.);
}`;
const STAR_FS = /* glsl */`
precision highp float;
varying vec4 vC; varying float vBig;
void main(){
  vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p);
  float g=mix(exp(-r*3.2),exp(-r*26.)*1.6+.10*exp(-abs(p.x*p.y)*90.)*exp(-r*4.)+.10*exp(-r*7.),vBig);
  gl_FragColor=vec4(vC.rgb*g*vC.a*smoothstep(1.,.7,r),1.);
}`;

// ---------------------------------------------------------------- the sleigh that crosses the moon
const SLEIGH_VS = /* glsl */`
attribute float aLeg; // which reindeer (gallop phase), 0 = does not move
uniform vec3 uMoonDir; uniform float uSize, uT, uK, uRider;
varying float vA;
void main(){
  vec2 p=position.xy;
  if(aLeg<0.) p=mix(vec2(-1.65,.1),p,uRider);
  if(aLeg>0.){ float ph=uT*7.+aLeg*1.9; p.y+=sin(ph)*.05; if(p.y<-.02) p.x+=sin(ph+p.y*6.)*.16*(-p.y)*5.; }
  float along=mix(-2.6,2.6,uK);
  p=p*.30;
  float slope=-.22*along*along*.12+.18*along*.35+sin(uT*1.1+p.x*2.)*.02;
  p+=vec2(along,.05+slope);
  vec3 w=mat3(viewMatrix)*uMoonDir; w.xy+=p*tan(uSize)*-w.z;
  vA=smoothstep(0.,.06,uK)*smoothstep(1.,.94,uK);
  gl_Position=projectionMatrix*vec4(w,1.);
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position.z=0.;
  #else
  gl_Position.z=gl_Position.w*.999997;
  #endif
}`;
// ---------------------------------------------------------------- a falling star
const FALL_VS = /* glsl */`
uniform vec3 uA, uB; uniform float uP;
varying vec2 vQ;
void main(){
  float head=min(uP*1.35,1.), tail=max(uP*1.35-.35,0.);
  vec3 h=mat3(viewMatrix)*normalize(mix(uA,uB,head)), t=mat3(viewMatrix)*normalize(mix(uA,uB,tail));
  vec3 v=mix(t,h,position.x*.5+.5);
  vec2 along=normalize(h.xy/max(-h.z,.05)-t.xy/max(-t.z,.05)+1e-5);
  v.xy+=vec2(-along.y,along.x)*position.y*.0056*-v.z;
  vQ=position.xy;
  gl_Position=projectionMatrix*vec4(v,1.);
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position.z=0.;
  #else
  gl_Position.z=gl_Position.w*.999998;
  #endif
}`;
const FALL_FS = /* glsl */`precision highp float; varying vec2 vQ; uniform float uP;
void main(){
  float s=clamp(vQ.x*.5+.5,0.,1.), w=mix(.16,1.,s), a=exp(-vQ.y*vQ.y/(w*w)*5.)*pow(s,2.6)*(1.-smoothstep(.97,1.,s));   // clamped: at the edge of the card s may fall below 0, and pow() of that is not a number
  a*=smoothstep(0.,.10,uP)*(1.-smoothstep(.62,1.,uP));
  gl_FragColor=vec4(mix(vec3(.45,.66,1.),vec3(1.,.96,.88),s)*a*5.5,1.);
}`;

const SLEIGH_FS = /* glsl */`precision highp float; varying float vA; uniform vec3 uInk; void main(){ gl_FragColor=vec4(uInk,vA); }`;

// ---------------------------------------------------------------- light for the materials: what a shiny thing in the arena sees
const ENV_FS = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 uMoonDir, uMoonCol, uHorizon, uZenith, uAur, uSnow, uWarm;
void main(){
  vec3 d=normalize(vDir); float y=d.y, m=max(dot(d,uMoonDir),0.);
  vec3 c=mix(uHorizon*1.5,uZenith*1.6,smoothstep(0.,.8,y));
  float ne=pow(.5+.5*dot(normalize(d.xz+1e-5),vec2(.50,-.866)),1.6);
  c+=uAur*ne*smoothstep(.05,.25,y)*(1.-smoothstep(.45,.95,y));
  c+=uMoonCol*(.05*pow(m,4.)+.35*pow(m,24.)+9.*smoothstep(.985,.993,m));
  vec3 g=uSnow*(.65+.35*smoothstep(0.,-.9,y));                                   // moonlit snow all around, from below
  c=mix(g,c,smoothstep(-.04,.03,y));
  // the candle tree and the windows behind it
  vec2 t=vec2(atan(d.x,-d.z),y);
  c+=uWarm*(1.1*exp(-pow(abs(t.x/.17),2.)-pow(abs((t.y-.20)/.24),2.))+.35*exp(-pow(abs(t.x/.45),2.)-pow(abs((t.y-.05)/.10),2.)));
  gl_FragColor=vec4(c,1.);
}`;

// Reindeer, reins and sleigh as flat triangles, facing +X. Drawn by hand, point by point.
function sleighGeometry() {
  const pos = [], leg = [];
  const tri = (a, b, c, l) => { pos.push(a[0], a[1], 0, b[0], b[1], 0, c[0], c[1], 0); leg.push(l, l, l); };
  const poly = (pts, l) => { for (let i = 1; i < pts.length - 1; i++) tri(pts[0], pts[i], pts[i + 1], l); };
  const line = (a, b, w, l, w2 = w) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, x = -dy / n, y = dx / n;
    poly([[a[0] + x * w, a[1] + y * w], [b[0] + x * w2, b[1] + y * w2], [b[0] - x * w2, b[1] - y * w2], [a[0] - x * w, a[1] - y * w]], l);
  };
  const deer = (ox, oy, l) => {
    const P = (x, y) => [ox + x, oy + y];
    poly([P(-.27, .03), P(-.24, .11), P(-.05, .10), P(.12, .13), P(.24, .10), P(.22, -.01), P(.05, -.05), P(-.15, -.04)], l); // body
    poly([P(.14, .10), P(.25, .12), P(.36, .30), P(.29, .33)], l);                                                          // neck
    poly([P(.27, .29), P(.31, .36), P(.38, .35), P(.48, .28), P(.46, .25), P(.36, .27)], l);                                   // head
    poly([P(-.27, .10), P(-.34, .15), P(-.30, .06)], l);                                                                     // tail
    line(P(-.20, 0), P(-.30, -.16), .022, l, .012); line(P(-.30, -.16), P(-.40, -.27), .012, l, .009);                         // hind legs
    line(P(-.15, 0), P(-.20, -.17), .022, l, .012); line(P(-.20, -.17), P(-.32, -.29), .012, l, .009);
    line(P(.17, 0), P(.31, -.10), .020, l, .012); line(P(.31, -.10), P(.36, -.23), .012, l, .008);                             // fore legs
    line(P(.13, 0), P(.24, -.15), .020, l, .012); line(P(.24, -.15), P(.22, -.27), .012, l, .008);
    for (const s of [0, .045]) {                                                                                            // antlers
      line(P(.32 - s, .35), P(.24 - s, .50), .010, l, .008); line(P(.24 - s, .50), P(.27 - s, .64), .008, l, .004);
      line(P(.27 - s, .44), P(.35 - s, .52), .007, l, .004); line(P(.24 - s, .50), P(.16 - s, .56), .007, l, .004);
    }
  };
  for (let i = 0; i < 4; i++) { deer(.95 + i * .74, .10 + i * .055, i + 1); deer(1.02 + i * .74, .15 + i * .055, i + 1.5); }
  for (const s of [0, .05]) line([-.15, .20 + s], [3.25, .32 + s], .006, 0);                                                // reins
  // sleigh: high curled back, runner that rolls up in front
  poly([[-.95, .42], [-.80, .46], [-.70, .10], [-.20, .06], [.05, .26], [.16, .24], [.02, -.02], [-.10, -.08], [-.72, -.08], [-.86, .02]], 0);
  let q = [-.98, -.24]; for (const n of [[.10, -.24], [.26, -.19], [.35, -.08], [.33, .02], [.26, .02]]) { line(q, n, .016, 0); q = n; }
  line([-.70, -.06], [-.74, -.24], .014, 0); line([-.10, -.06], [-.06, -.24], .014, 0);
  // the sack and the old man, leaning back, crook held high
  poly([[-.90, .30], [-.98, .52], [-.86, .76], [-.66, .80], [-.52, .62], [-.50, .30]], 0);
  poly([[-.48, .12], [-.46, .48], [-.34, .62], [-.20, .58], [-.12, .36], [-.08, .12]], -1);
  poly([[-.38, .58], [-.38, .74], [-.27, .80], [-.18, .72], [-.17, .60], [-.12, .44], [-.24, .50]], -1);
  poly([[-.39, .73], [-.62, .82], [-.60, .90], [-.30, .88], [-.17, .73]], -1);
  line([-.20, .46], [.08, .60], .035, -1, .025);
  line([.02, .28], [.14, 1.12], .012, -1); q = [.14, 1.12]; for (const n of [[.18, 1.22], [.27, 1.26], [.35, 1.20], [.35, 1.11]]) { line(q, n, .012, -1); q = n; }
  const g = new THREE.BufferGeometry();
  // centre it, so that the middle of the train crosses the middle of the moon
  for (let i = 0; i < pos.length; i += 3) pos[i] -= 1.3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aLeg', new THREE.Float32BufferAttribute(leg, 1));
  return g;
}

function starGeometry(count) {
  let s = 20251224; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pos = [], col = [], seed = [];
  const gp = new THREE.Vector3(.62, .34, .71).normalize(), d = new THREE.Vector3();
  const add = (v, mag, temp) => {
    pos.push(v.x, v.y, v.z);
    const c = temp < .2 ? [1, .72, .48] : temp < .42 ? [1, .92, .78] : temp < .75 ? [.92, .95, 1] : [.66, .79, 1];
    col.push(c[0], c[1], c[2], mag); seed.push(rnd());
  };
  for (let i = 0; i < count; i++) {
    const band = rnd() < .34;
    do {
      const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      d.set(r * Math.cos(a), Math.abs(z), r * Math.sin(a));
      if (band) d.addScaledVector(gp, -d.dot(gp) * (.80 + .2 * rnd())).normalize();
    } while (d.y < .02);
    const mag = band ? .12 + .3 * Math.pow(rnd(), 3) : Math.min(.95, .14 + .82 * Math.pow(rnd(), 11));
    add(d, mag, rnd());
  }
  // Real winter constellations, hung where the camera finds them: [azimuth, elevation, magnitude, temperature] in degrees
  const put = (list, az, el, k) => { for (const [x, y, m, t] of list) { const a = (az + x * k / Math.cos((el + y * k) * .01745)) * .01745, e = (el + y * k) * .01745; d.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); add(d, m, t); } };
  put([[-5, 9, .98, .1], [5, 8, .86, .9], [-1.3, .4, .88, .9], [0, 0, .90, .9], [1.3, -.5, .88, .9], [-3.2, -8.5, .84, .9], [5.2, -9.5, 1, .9], [-.2, -3.4, .72, .9], [-.3, -4.6, .80, .9]], 20, 40, 1.05); // Orion, over the gate
  put([[0, 0, .88, .6], [5, -.6, .86, .9], [9, 1.2, .86, .9], [13, 1, .78, .9], [15, -3.6, .86, .9], [23, -3, .86, .9], [23.5, 2.6, .90, .3]], 118, 46, .95); // the Plough
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aStar', new THREE.Float32BufferAttribute(col, 4));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  return g;
}

function noiseTexture() {
  const n = 256, data = new Uint16Array(n * n * 4);
  let s = 90210;
  for (let i = 0; i < data.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; data[i] = THREE.DataUtils.toHalfFloat((s >>> 8) / 16777216); }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// Three small textures in turn: two are shown (cross-faded), the third is being painted, one slice per frame.
class Strip {
  constructor(w, h, slices, material, uA, uB, uK) {
    const make = () => {
      const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
      t.scissorTest = true; return t;
    };
    this.t = [make(), make(), make()]; this.w = w; this.h = h; this.slices = slices; this.material = material; this.uA = uA; this.uB = uB; this.uK = uK; this.i = 0;
    this.show();
  }
  show() { this.uA.value = this.t[0].texture; this.uB.value = this.t[1].texture; this.uK.value = 0; }
  dispose() { this.t.forEach((t) => t.dispose()); }
}

export default function create(G) {
  const renderer = G.renderer;
  const moonDir = V(LAYOUT.MOON_DISC || [-0.53, 0.36, -0.75]);
  const sunAz = Math.atan2(0.93, -0.36), sunDir = new THREE.Vector3();
  const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

  // Everything that changes with the story, for phase 1 and phase 2
  const LOOK = [
    { moon: C(0xb9ccff, 1.0), horizon: C(HORIZON), mid: C(0x14213f), zenith: C(0x080d1d), aur: .38, cover: .515 },
    { moon: C(0xb84a26, .55), horizon: C(0x262a3e), mid: C(0x121523), zenith: C(0x05070d), aur: .46, cover: .46 },
  ];
  const now = { moon: LOOK[0].moon.clone(), horizon: LOOK[0].horizon.clone(), mid: LOOK[0].mid.clone(), zenith: LOOK[0].zenith.clone(), aur: .6, cover: .5 };

  const uniforms = {
    uSkyA: { value: null }, uSkyB: { value: null }, uAurA: { value: null }, uAurB: { value: null },
    uSkyK: { value: 0 }, uAurK: { value: 0 }, uAurGain: { value: .6 },
    uSkyMoonDir: { value: moonDir }, uSkyMoonCol: { value: now.moon.clone() }, uSkyHorizon: { value: now.horizon },
  };
  const uT = { value: 40 }, uDawn = { value: 0 }, uMoonSize = { value: 3.7 * Math.PI / 180 }, uNoise = { value: noiseTexture() };

  // --- painting
  const quality = { high: [1280, 288, 10, 44, 1024, 320, 14], medium: [1024, 224, 10, 34, 768, 256, 14], low: [768, 176, 12, 26, 640, 192, 16] };
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const flat = (fs, u, defines = {}) => new THREE.ShaderMaterial({ vertexShader: TRI_VS, fragmentShader: fs, uniforms: u, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  const paintScene = new THREE.Scene(), paintCam = new THREE.Camera(), paintMesh = new THREE.Mesh(tri);
  paintMesh.frustumCulled = false; paintScene.add(paintMesh);
  const auroraMat = flat(AURORA_FS, { uNoise, uT: { value: 40 }, uRed: { value: 0 }, uSin: { value: 0 }, uCalm: { value: 1 } }, { STEPS: 44 });
  const baseMat = flat(BASE_FS, { uNoise, uT: { value: 40 }, uRed: auroraMat.uniforms.uRed, uCover: { value: .5 }, uMoonDir: { value: moonDir }, uMoonCol: { value: now.moon }, uHorizon: { value: now.horizon }, uMid: { value: now.mid }, uZenith: { value: now.zenith } });
  let aurora = null, base = null;

  function paint(material, target, x, w) {
    const old = renderer.getRenderTarget(), ac = renderer.autoClear;
    target.scissor.set(x, 0, w, target.height);
    paintMesh.material = material; renderer.autoClear = false;
    renderer.setRenderTarget(target); renderer.render(paintScene, paintCam);
    renderer.setRenderTarget(old); renderer.autoClear = ac;
  }
  function stepStrip(s, dtGuess) {
    if (s.i === 0) s.material.uniforms.uT.value = uT.value + dtGuess * s.slices;
    const w = Math.ceil(s.w / s.slices), x = s.i * w;
    if (x < s.w) paint(s.material, s.t[2], x, Math.min(w, s.w - x));
    s.i++;
    if (s.i >= s.slices) { s.i = 0; const [a, b, c] = s.t; s.t = [b, c, a]; s.show(); }
    s.uK.value = s.i / s.slices;
  }
  function fill() { // everything at once: at load, and when the fight restarts
    for (const s of [aurora, base]) {
      s.i = 0; const t0 = uT.value;
      for (let k = 0; k < 2; k++) { s.material.uniforms.uT.value = t0 + k * s.slices / 60; paint(s.material, s.t[k], 0, s.w); }
      s.show();
    }
  }
  function build(level) {
    const q = quality[level] || quality.high;
    aurora?.dispose(); base?.dispose();
    if (auroraMat.defines.STEPS !== q[3]) { auroraMat.defines.STEPS = q[3]; auroraMat.needsUpdate = true; }
    aurora = new Strip(q[0], q[1], q[2], auroraMat, uniforms.uAurA, uniforms.uAurB, uniforms.uAurK);
    base = new Strip(q[4], q[5], q[6], baseMat, uniforms.uSkyA, uniforms.uSkyB, uniforms.uSkyK);
    fill();
  }

  // --- the moon's face
  const moonRT = new THREE.WebGLRenderTarget(768, 768, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: true, anisotropy: 4 });

  // --- what you see
  const group = new THREE.Group(); group.name = 'sky'; group.matrixAutoUpdate = false;
  const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; group.add(m); return m; };
  const flare = { value: new THREE.Vector4(0, 0, 0, 4) }, flareCol = { value: new THREE.Color(1, .75, .35) };
  const uBolt = { value: 0 }, uRidge = { value: .3 };
  add(new THREE.IcosahedronGeometry(10, 3), new THREE.ShaderMaterial({ vertexShader: DOME_VS, fragmentShader: DOME_FS, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { ...uniforms, uFlare: flare, uFlareCol: flareCol, uDawn, uBolt, uRidge, uSunDir: { value: sunDir } } }), 900);
  const starMat = new THREE.ShaderMaterial({ vertexShader: STAR_VS, fragmentShader: STAR_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, uniforms: { ...uniforms, uT, uPx: { value: 1 }, uDawn, uMoonSize } });
  const stars = new THREE.Points(starGeometry(8200), starMat); stars.frustumCulled = false; stars.renderOrder = -1000; stars.matrixAutoUpdate = false; group.add(stars);
  const uEclipse = { value: 0 }, uMoonGain = { value: 1.3 };
  add(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: MOON_VS, fragmentShader: MOON_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, uniforms: { ...uniforms, uMoonDir: { value: moonDir }, uSize: uMoonSize, uMoonTex: { value: moonRT.texture }, uEclipse, uGain: uMoonGain, uDawn, uTurn: { value: .42 } } }), -999);
  const uK = { value: 0 };
  const sleigh = add(sleighGeometry(), new THREE.ShaderMaterial({ vertexShader: SLEIGH_VS, fragmentShader: SLEIGH_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, uniforms: { uMoonDir: { value: moonDir }, uSize: uMoonSize, uT, uK, uRider: { value: 1 }, uInk: { value: new THREE.Color(0x070b16) } } }), -998);
  sleigh.visible = false;
  const fallA = new THREE.Vector3(0, 1, 0), fallB = new THREE.Vector3(1, 0, 0), uP = { value: 0 };
  const fall = add(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: FALL_VS, fragmentShader: FALL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, uniforms: { uA: { value: fallA }, uB: { value: fallB }, uP } }), -997);
  fall.visible = false; let fallT = -1, fallNext = 14;
  G.scene.add(group);

  // --- reflections and fill for the materials
  function bakeEnv(pmrem, look, aur, snow, warm) {
    const sc = new THREE.Scene();
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: ENV_FS,
      uniforms: { uMoonDir: { value: V(LAYOUT.MOON_DIR || [-0.45, 0.62, -0.64]) }, uMoonCol: { value: look.moon }, uHorizon: { value: look.horizon }, uZenith: { value: look.zenith }, uAur: { value: aur }, uSnow: { value: snow }, uWarm: { value: warm } } });
    const geo = new THREE.IcosahedronGeometry(10, 3); sc.add(new THREE.Mesh(geo, mat));
    const rt = pmrem.fromScene(sc, 0.02, 0.1, 50);
    geo.dispose(); mat.dispose();
    return rt.texture;
  }

  // --- story
  const tween = () => ({ v: 0, from: 0, to: 0, t: 1, dur: 1,
    go(to, sec) { this.from = this.v; this.to = to; this.dur = Math.max(.001, sec); this.t = 0; if (sec <= 0) this.set(to); },
    set(v) { this.v = this.from = this.to = v; this.t = 1; },
    step(dt) { if (this.t >= 1) return false; this.t = Math.min(1, this.t + dt / this.dur); this.v = lerp(this.from, this.to, ease(this.t)); return true; } });
  const look = tween(), ecl = tween();      // colours of the whole sky; shadow of the earth on the moon
  let ridge = 21;                          // height of the mountains where the sun comes up, degrees; read from the skyline in init()
  let manualEclipse = -1, sin = 0, sinTo = 0, flareAge = 9, flareAmt = 0, flyT = -1, flyDur = 9, bolt = 0, dawn = 0, hopeT = -1, nextFly = 9;
  const mixLook = (k) => {
    const [a, b] = LOOK;
    for (const c of ['moon', 'horizon', 'mid', 'zenith']) now[c].copy(a[c]).lerp(b[c], k);
    now.aur = lerp(a.aur, b.aur, k); now.cover = lerp(a.cover, b.cover, k);
    auroraMat.uniforms.uRed.value = ease(clamp01(k * 1.25 - .15));
    baseMat.uniforms.uCover.value = now.cover; uniforms.uSkyMoonCol.value.copy(now.moon).multiplyScalar(1.4);
  };

  // Where can a star fall so that it is seen? Not behind the ridge or the building, not outside the picture.
  let moonFire = 0, redIn = 0;             // the moon flares up when it turns to blood; the red wave through the sky waits its turn
  let skyline = null, wish = 0, wishNext = 0, wishGold = false;
  const ridgeAt = (az) => { if (!skyline) return .2; const n = skyline.length; return Math.atan(skyline[((Math.round(az / (Math.PI * 2) * n) % n) + n) % n] / 65535 * .5); };
  const probe = new THREE.Vector3(), fromA = new THREE.Vector3(), toB = new THREE.Vector3();
  function findFall() {
    const cam = G.camera; if (!cam?.isPerspectiveCamera) return false;
    const ty = Math.tan(cam.fov * Math.PI / 360) / (cam.zoom || 1), tx = ty * cam.aspect, p = cam.position;
    const dir = (x, y, out) => out.set(x * tx, y * ty, -1).applyQuaternion(cam.quaternion).normalize();
    const free = (d) => {
      if (Math.asin(d.y) < Math.max(.157, ridgeAt(Math.atan2(d.x, d.z)) + .02)) return false;
      if (d.z > -.01) return true;
      const t = (LAYOUT.FACADE.z - p.z) / d.z;
      return !(t > 0 && Math.abs(p.x + d.x * t) < 34 && p.y + d.y * t < 62);
    };
    let best = 0;
    for (let i = 0; i < 40; i++) {
      const x0 = -.8 + 1.6 * Math.random(), y0 = .98 - (i > 20 ? .3 * Math.random() : 0);
      const x1 = x0 + (Math.random() < .5 ? -1 : 1) * (.22 + .30 * Math.random()), y1 = y0 - (.22 + .38 * Math.random());
      if (Math.abs(x1) > .95) continue;
      let seen = 0; for (let k = 0; k <= 6; k++) if (free(dir(lerp(x0, x1, k / 6), lerp(y0, y1, k / 6), probe))) seen++;
      const score = seen / 7 * (1 + .5 * Math.hypot(x1 - x0, y1 - y0));
      if (seen >= 5 && score > best) { best = score; dir(x0, y0, fromA); dir(x1, y1, toB); }
    }
    if (!best) return false;
    fallA.copy(fromA); fallB.copy(toB); fallT = 0; wish = 0;
    if (wishGold) { sky.flare(.9, 'gold', Math.atan2(toB.x, toB.z)); wishGold = false; }
    return true;
  }

  const sky = {
    object: group, moonDir, keyDir: V(LAYOUT.MOON_DIR || [-0.45, 0.62, -0.64]), sunDir, moonColor: now.moon, horizonColor: now.horizon, zenithColor: now.zenith,
    uniforms, SKY_GLSL, envMap: null, envMap2: null,
    get phase() { return look.v; },
    setPhase(n, seconds = 5) { const k = n >= 2 ? 1 : 0; look.go(k, seconds); ecl.go(k, seconds); if (seconds <= 0) mixLook(k); },
    eclipse(k) { manualEclipse = k == null ? -1 : clamp01(k); },
    setSin(k) { sinTo = clamp01(k); },
    setDawn(k) { dawn = clamp01(k); },
    flare(amount = 1, color = 'gold', yaw) {
      flareCol.value.setRGB(...({ gold: [1, .52, .12], blue: [.42, .74, 1], green: [.35, 1, .75], red: [1, .085, .025] }[color] || [1, .7, .3]));
      flare.value.x = ((yaw ?? Math.PI * .84) / (Math.PI * 2) + .5) % 1; flareAge = 0; flareAmt = amount;
    },
    bolt(k = 1) { bolt = Math.max(bolt, k); },
    /** The sleigh crosses the moon. rider false: nobody holds the reins. from 0..1: start part of the way. */
    flyBy(seconds = 9, { rider = true, from = 0 } = {}) { flyT = from; flyDur = seconds; sleigh.material.uniforms.uRider.value = rider ? 1 : 0; },
    /** A star falls through a piece of sky you can really see. If there is none right now it waits for one, up to `patience` seconds.
     *  gold: the northern lights ripple from where it went down. */
    fallingStar(patience = 0, gold = false) {
      wishGold = wishGold || gold;
      if (fallT >= 0 || !findFall()) wish = Math.max(wish, patience);
    },
    setMoonScale(s) { uMoonSize.value = 3.7 * Math.PI / 180 * s; },

    async init() {
      const pmrem = new THREE.PMREMGenerator(renderer);
      paintMesh.material = null;
      const bake = flat(MOON_BAKE_FS, {}); paint(bake, moonRT, 0, 768); bake.dispose();
      build(G.quality);
      sky.envMap = bakeEnv(pmrem, LOOK[0], C(0x2f7f8e, .20), C(0x4a628f, .62), C(0xffb25e, 1.5));
      sky.envMap2 = bakeEnv(pmrem, LOOK[1], C(0x9a2a10, .30), C(0x4b3f58, .50), C(0xff7a2a, 2.4));
      pmrem.dispose();
      // last, because everything above must be ready when the lights ask for it (world/envlight.js)
      try {
        const h = new Uint16Array(await (await fetch(new URL('../../assets/world/skyline.bin', import.meta.url))).arrayBuffer()), c = sunAz / (Math.PI * 2) * h.length;
        let top = 0; for (let i = -40; i <= 40; i++) top = Math.max(top, h[(Math.round(c + i) + h.length) % h.length]);
        if (top > 0) { ridge = Math.atan(top / 65535 * .5) * 180 / Math.PI; skyline = h; }
      } catch { /* no mountains: keep the default */ }
      uRidge.value = Math.sin(ridge * Math.PI / 180) * .92;
    },
    reset() {
      const touched = look.v > 0 || dawn > 0 || sin > .05;      // only then the painted sky must be made new at once
      sky.setMoonScale(1); fallT = -1; wish = 0; wishGold = false; moonFire = redIn = 0;
      look.set(0); ecl.set(0); manualEclipse = -1; sin = sinTo = 0; dawn = 0; hopeT = -1; bolt = 0; flareAmt = 0; flyT = -1; uEclipse.value = 0; uDawn.value = 0;
      mixLook(0); auroraMat.uniforms.uSin.value = 0;
      if (aurora && touched) fill();
    },
    state(s) { nextFly = s === 'title' ? 5 : 1e9; },
    update() {
      const dt = G.paused ? 0 : Math.min(G.rdt || 1 / 60, .05);
      uT.value += dt;
      // practice may jump between the halves of the fight without the scene in between: follow him
      if (G.state === 'fight' && G.boss && !G.phase2?.active && dawn === 0) {
        const want = G.boss.phase >= 2 ? 1 : 0;
        if (look.to !== want) { look.go(want, 1.5); ecl.go(want, 1.5); }
      }
      if (look.step(dt)) mixLook(look.v);
      ecl.step(dt); uEclipse.value = manualEclipse >= 0 ? manualEclipse : ecl.v;
      sin += (sinTo - sin) * Math.min(1, dt * .6); auroraMat.uniforms.uSin.value = sin;
      // a false dawn: light behind the eastern ridge that comes, stays a moment, and goes out again
      let light = dawn;
      if (hopeT >= 0) { hopeT += dt; light = Math.max(dawn, .42 * ease(clamp01(hopeT / 2)) * (1 - ease(clamp01((hopeT - 4.2) / 3)))); if (hopeT > 7.3) hopeT = -1; }
      uDawn.value = light;
      const el = (ridge - 7 + 10.8 * Math.pow(light, .75)) * Math.PI / 180;      // first light behind the ridge, the disc clears it at about k = .45
      sunDir.set(Math.sin(sunAz) * Math.cos(el), Math.sin(el), Math.cos(sunAz) * Math.cos(el));
      uniforms.uAurGain.value = now.aur * (1 - light);
      moonFire = Math.max(0, moonFire - dt * .75);
      uMoonGain.value = lerp(1.3, 1.25, look.v) + 1.5 * moonFire * moonFire;
      if (redIn > 0 && (redIn -= dt) <= 0) sky.flare(1.6, 'red', Math.PI);
      flareAge += dt; const f = flare.value;
      f.y = flareAge * .5; f.w = lerp(5, 1.5, clamp01(flareAge)); f.z = flareAmt * Math.exp(-flareAge * 1.7) * Math.min(1, flareAge * 14);
      bolt = Math.max(0, bolt - dt * 3.2); uBolt.value = bolt * bolt;
      if (G.state === 'title') { nextFly -= dt; if (nextFly <= 0) { sky.flyBy(11); nextFly = 34; } }
      if (flyT >= 0) { flyT += dt / flyDur; uK.value = flyT; sleigh.visible = flyT < 1; if (flyT >= 1) flyT = -1; } else sleigh.visible = false;
      if (wish > 0 && fallT < 0) { wish -= dt; if ((wishNext -= dt) <= 0) { wishNext = .25; findFall(); } if (wish <= 0) wishGold = false; }
      if (fallT >= 0) { fallT += dt / 1.2; uP.value = fallT; fall.visible = fallT < 1; if (fallT >= 1) fallT = -1; }
      else { fall.visible = false; if (look.v < .01 && dawn === 0 && (fallNext -= dt) <= 0) { fallNext = 24 + 30 * Math.random(); sky.fallingStar(); } }
      const h = renderer.domElement.height || 1080; starMat.uniforms.uPx.value = h / 1080;
      if (aurora && dt > 0) { stepStrip(aurora, dt); stepStrip(base, dt); }
    },
  };

  // --- the sky listens
  const on = (e, fn) => G.bus?.on?.(e, fn);
  const yawTo = (p) => { const c = G.camera?.position; return p && c ? Math.atan2(p.x - c.x, p.z - c.z) : undefined; };   // right behind him, as you see it
  // The opening shot starts on the moon. Something crosses it, and nobody holds the reins: he is already waiting below
  on('cine:intro', (e) => { if (e?.beat === 'sky') sky.flyBy(5.2, { rider: false, from: .22 }); });
  // Phase change (cine/phase2.js): the shadow of the earth eats the moon while he eats the coal; on his roar it catches fire
  const swallow = (sec) => { if (ecl.to < .9) ecl.go(.93, sec); };
  on('boss:phase', (e) => { if ((e?.n ?? 2) >= 2) { swallow(5); if (!G.phase2) look.go(1, 5); } });
  on('p2:start', (e) => { look.go(.12, e?.full === false ? 1 : 4.5); ecl.set(Math.min(ecl.v, .2)); ecl.go(.93, e?.full === false ? 1.0 : 5.1); });
  on('p2:dark', () => { swallow(.8); look.go(.72, .9); });
  on('p2:roar', (e) => {
    const long = !!e?.full;                                                // the long version shows him against the moon first: the sky stays black for that shot, only the moon burns
    sky.bolt(long ? .35 : 1); ecl.go(1, long ? .3 : .45); look.go(1, 1.1); moonFire = 1;
    if (long) redIn = .68; else sky.flare(1.6, 'red', Math.PI);
  });
  on('p2:end', () => { sky.setMoonScale(1); if (look.to < 1) look.go(1, .5); if (ecl.to < 1) ecl.go(1, .5); });
  on('player:perfect', () => sky.flare(.8, 'blue', yawTo(G.boss?.pos)));
  on('player:deflect', () => sky.flare(1.3, 'gold', yawTo(G.boss?.pos)));
  on('boss:stagger', () => sky.flare(1.8, 'gold', yawTo(G.boss?.pos)));
  on('list:strike', () => sky.fallingStar(9, true));                              // you dropped a bad habit, and he crossed it out
  on('offering:done', () => sky.flare(.9, 'gold'));                       // he drank what you left for him
  on('bell:rung', (e) => sky.flare(.8, 'gold', yawTo(e?.pos)));            // the morning bells: each one goes through the sky
  on('bell:morning', () => { hopeT = 0; });                               // all four: 'Is it morning?' The night believes it too, for a moment
  const marks = { bad: 0, good: 0 };
  on('list:entry', (e) => { if (e?.good) marks.good++; else marks.bad++; sky.setSin(clamp01((marks.bad - marks.good * .6) / 9) * .85); });
  on('reset', () => { marks.bad = marks.good = 0; });
  on('dawn', (e) => sky.setDawn(e?.k ?? 0));
  on('quality', (e) => { if (aurora) build(e?.level || G.quality); });

  mixLook(0);
  return sky;
}
