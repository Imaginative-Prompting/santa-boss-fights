// Particle engine. Everything that flies, drips, glows or drifts goes through here.
// The motion of each particle is a closed-form curve worked out in the vertex shader, so a particle costs
// the CPU only its birth. Two draw calls in total: soft (alpha blended) first, then glow (additive).
//
//   P.burst(40, { pos, dir:[0,1,0], cone:.6, speed:[3,9], life:[.3,.8], size:[.02,.05], sprite:SPR.SPARK, add:1, ... })
//   const e = P.emitter({ follow: bone, rate: 60, ... });  e.rate = 0;  e.stop();
//
// Any number in a spec may be [min,max]: each particle draws its own value.
import * as THREE from 'three';
import { depthUniforms, SOFT_DEPTH_GLSL } from '../render/depth.js';

export const SPR = {
  SMOKE: 0, SNOWPUFF: 4, FLAME: 8, DOT: 12, GLOW: 13, SPARK: 14, EMBER: 15, RING: 16, SHOCK: 17, STAR: 18,
  FLAKE: 19, CHUNK: 21, SHARD: 24, DROP: 26, SPLAT: 27, PAPER: 30, SPLINTER: 31, FEATHER: 32, CRACK: 33,
  RAY: 35, BOLT: 36, WISP: 38, HALO: 40, GRAINS: 41, SLASH: 43, RUNE: 44,
};
const VARIANTS = { 0: 4, 4: 4, 8: 4, 19: 2, 21: 3, 24: 2, 27: 3, 33: 2, 36: 2, 38: 2, 41: 2 };
const MODE = { bill: 0, flat: 1, tumble: 2, up: 3 };

const STRIDE = 36;              // 9 vec4 per particle
const CAP_SOFT = 6144, CAP_GLOW = 8192;

/* ------------------------------------------------------------------ sprite sheet, painted once on the GPU */
const ATLAS_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 hash2(vec2 p){ return vec2(hash(p),hash(p+17.17)); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<6;i++){ s+=a*vn(p); p=m*p+3.1; a*=.5; } return s; }
float billow(vec2 p){ float a=.5,s=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ s+=a*abs(vn(p)*2.-1.); p=m*p+7.7; a*=.52; } return 1.-s; }
float vor(vec2 p,out vec2 id){ vec2 i=floor(p),f=fract(p); float d=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=hash2(i+g); float l=length(g+o-f); if(l<d){ d=l; id=i+g; } } return d; }
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,e=b-a; return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.)); }
float edge(float r){ return smoothstep(1.,.8,r); }

// x: height (for the normals), y: alpha, z: albedo detail
vec3 cell(int id, vec2 p){
  float r=length(p), an=atan(p.y,p.x), s=float(id)*13.7;
  if(id<4){ // smoke: heaped spheres, broken up by billows
    vec2 q=p+.22*(vec2(fbm(p*1.6+s),fbm(p*1.6+s+9.))-.5)*2.;
    float h=0.;
    for(int i=0;i<9;i++){ float fi=float(i); vec2 c=(hash2(vec2(fi,s))-.5)*.95; float rr=.24+.26*hash(vec2(fi*3.1,s+2.));
      float d=length(q-c); float b=sqrt(max(0.,rr*rr-d*d)); h=max(h,b)+.22*min(h,b); }
    float bl=billow(q*2.1+s); h*=.62+.6*bl;
    float a=smoothstep(.0,.56,h); a=a*a*(1.6-.6*a)*edge(r)*(.6+.4*fbm(q*3.+s));
    return vec3(h*1.15+bl*.09,a,.86+.24*bl);
  } else if(id<8){ // burst of powder snow: grain in the body, single crystals at the rim
    vec2 q=p+.3*(vec2(fbm(p*2.2+s),fbm(p*2.2+s+5.))-.5);
    float rr=length(q*vec2(1.,1.08));
    float body=smoothstep(.86,.08,rr+.42*(fbm(q*3.2+s)-.5));
    float gr=vn(q*46.+s)*vn(q*23.+s*2.); vec2 cid; float sp=smoothstep(.2,.02,vor(q*15.+s,cid))*step(.55,hash(cid));
    float h=body*(.75+.3*billow(q*2.2+s))*.8;
    float a=(body*body*(.5+.75*gr)+sp*.7*smoothstep(1.,.35,rr)*(.3+body))*edge(r);
    return vec3(h,clamp(a,0.,1.),.9+.3*gr);
  } else if(id<12){ // flame tongue
    vec2 q=p; q.x+=(fbm(vec2(q.x*1.3,q.y*1.5-s)+s)-.5)*.75*(q.y+1.1)*.6;
    float w=.52*pow(max(0.,(1.-q.y)*.5),.75)*smoothstep(-1.,-.55,q.y);
    float d=1.-abs(q.x)/max(w,.001); d=clamp(d,0.,1.);
    float n=fbm(q*vec2(3.2,1.7)+s*1.3);
    float a=smoothstep(.0,.65,d*(.45+n))*edge(r*.96);
    return vec3(d,a,.35+1.1*d*n+.35*(1.-q.y)*.5);
  } else if(id==12){ float a=pow(clamp(1.-r,0.,1.),1.3); return vec3(sqrt(max(0.,1.-r*r)),a,1.);
  } else if(id==13){ float a=exp(-r*r*7.)*.75+.25*pow(max(0.,1.-r),2.); a*=edge(r); return vec3(0.,a,1.);
  } else if(id==14){ // spark: hot head at the top, thin tail
    float y=p.y; float w=mix(.1,.44,smoothstep(-1.,.75,y)); float x=p.x/w;
    float a=exp(-x*x*1.6)*smoothstep(-1.,.55,y)*smoothstep(1.,.86,y); return vec3(0.,a,1.);
  } else if(id==15){ // ember: ragged coal with a halo
    float rr=r+.16*(fbm(p*4.+s)-.5)*2.; float core=smoothstep(.34,.2,rr); float hal=exp(-r*r*9.)*.4;
    return vec3(core,clamp(core+hal,0.,1.)*edge(r),.55+.8*core*fbm(p*7.));
  } else if(id==16){ float a=exp(-pow(abs((r-.86)/.045),2.))+.22*smoothstep(.2,.86,r)*step(r,.86); return vec3(a,a*step(r,.99),1.);
  } else if(id==17){ // shock ring: torn outer lip, radial streaks
    vec2 c=vec2(cos(an),sin(an)); float n=fbm(c*3.+s), st=fbm(vec2(an*9.,r*2.)+s);
    float R=.8+.12*(n-.5); float a=exp(-pow(abs((r-R)/(.05+.05*n)),2.))+.55*smoothstep(.25,R,r)*step(r,R)*st*st*1.6;
    return vec3(a,clamp(a,0.,1.)*smoothstep(1.,.93,r),.7+.5*st);
  } else if(id==18){ float a=pow(max(0.,1.-r),2.)*(exp(-abs(p.x)*26.)+exp(-abs(p.y)*26.))+exp(-r*r*26.); return vec3(0.,clamp(a,0.,1.),1.);
  } else if(id<21){ // snow crystal
    float a6=3.14159/3.; float aa=abs(mod(an+a6*.5,a6)-a6*.5); vec2 q=r*vec2(cos(aa),sin(aa));
    float d=seg(q,vec2(0.),vec2(.86,0.)); float k=id==19?.0:.12;
    d=min(d,seg(q,vec2(.38+k,0.),vec2(.56+k,.2))); d=min(d,seg(q,vec2(.62,0.),vec2(.76,.14))); d=min(d,seg(q,vec2(.2,0.),vec2(.3,.13)));
    float a=smoothstep(.055,.015,d); return vec3(a,a,1.);
  } else if(id<24){ // rough lump: coal, ice, stone, packed snow
    vec2 cid; float v=vor(p*2.1+s,cid); float R=.68+.24*(vn(vec2(cos(an),sin(an))*1.9+s)-.5)*2.;
    float a=smoothstep(R,R-.05,r); vec2 fa=hash2(cid)-.5; float h=dot(p,fa)*1.7+sqrt(max(0.,1.-r*r))*.6+.05*vn(p*17.);
    return vec3(h,a,.6+.55*hash(cid+3.)+.15*vn(p*22.));
  } else if(id<26){ // shard of glass or ice
    float w=(id==24?.3:.2)*(1.-smoothstep(-.8,.95,p.y))+.02; float sk=(hash(vec2(s,1.))-.5)*.5*p.y;
    float x=(p.x-sk)/w; float a=smoothstep(1.,.85,abs(x))*smoothstep(-.92,-.8,p.y+.22*x)*smoothstep(.95,.9,p.y);
    float h=x>.1?-x*.5:x*.8; return vec3(h,a,.75+.5*smoothstep(.12,.0,abs(x-.1)));
  } else if(id==26){ float y=p.y; vec2 q=vec2(p.x/(.4*(1.-.55*smoothstep(-.2,1.,y))),(y+.1)/.78); float d=length(q);
    return vec3(sqrt(max(0.,1.-d*d))*.7,smoothstep(1.,.86,d),1.);
  } else if(id<30){ // splat
    float n=0.; float R=.34+.2*vn(vec2(cos(an),sin(an))*2.3+s)+.26*pow(vn(vec2(cos(an),sin(an))*6.+s*3.),4.)*2.2;
    float a=smoothstep(R,R-.05,r);
    for(int i=0;i<12;i++){ float fi=float(i); vec2 h=hash2(vec2(fi,s)); float t=h.x*6.283; float d=.45+.45*h.y; vec2 c=d*vec2(cos(t),sin(t));
      vec2 q=p-c; float along=dot(q,normalize(c)); q-=normalize(c)*clamp(along,-.07,.07)*.8; a=max(a,smoothstep(.075,.045,length(q)/(.45+.8*hash(vec2(fi,s+4.))))); }
    return vec3(a*(.5+.3*fbm(p*4.+s)),a,.75+.4*fbm(p*3.+s));
  } else if(id==30){ // page of the List
    vec2 q=p; q.x+=.06*sin(p.y*4.); float ex=.62+.03*vn(vec2(p.y*7.,1.)), ey=.86+.05*vn(vec2(p.x*6.,4.));
    float a=smoothstep(ex,ex-.03,abs(q.x))*smoothstep(ey,ey-.03,abs(q.y));
    float ln=fract(q.y*5.5); float ink=smoothstep(.3,.36,ln)*smoothstep(.62,.55,ln)*step(.32,vn(vec2(q.x*19.,floor(q.y*5.5)*7.)))*step(abs(q.x),.46)*step(abs(q.y),.72);
    return vec3(.25*sin(p.y*4.)+.1*fbm(p*4.),a,mix(.82+.25*fbm(p*3.),.12,ink));
  } else if(id==31){ float w=.13*(.5+.8*vn(vec2(p.y*3.,s)))*smoothstep(1.,.55,abs(p.y)); float a=smoothstep(w,w-.03,abs(p.x));
    return vec3(sqrt(max(0.,1.-pow(abs(p.x/max(w,.01)),2.)))*.25,a,.55+.6*vn(vec2(p.x*38.,p.y*3.)));
  } else if(id==32){ float c=.12*sin(p.y*1.6); float w=.27*pow(max(0.,1.-pow(abs(p.y-.1)/.9,2.2)),.7)*step(-.62,p.y); float x=p.x-c;
    float barb=vn(vec2((p.y+abs(x)*1.1)*26.,2.)); float a=smoothstep(w,w-.05,abs(x)+.05*step(.72,barb)); a=max(a,smoothstep(.022,.01,abs(x))*step(abs(p.y),.93));
    return vec3(.3*w-abs(x)*.4,a,.75+.35*barb);
  } else if(id<35){ // cracks running out from a hit
    float a=0.; for(int i=0;i<9;i++){ float fi=float(i); float t=(fi+hash(vec2(fi,s))*.8)*.698; float len=.5+.48*hash(vec2(fi,s+1.));
      float w=(vn(vec2(r*5.,fi*9.+s))-.5)*.75*r; float da=abs(mod(an-t-w+3.14159,6.28318)-3.14159)*r;
      a=max(a,smoothstep(.035*(1.-r/len)+.004,.0,da)*step(r,len)); float w2=w+.55*(r-.35); float db=abs(mod(an-t-w2+3.14159,6.28318)-3.14159)*r;
      a=max(a,smoothstep(.022*(1.-r/len)+.003,.0,db)*step(r,len*.85)*step(.35,r)); }
    a=max(a,smoothstep(.16,.02,r)); return vec3(-a,a,1.);
  } else if(id==35){ float a=exp(-pow(abs(p.x/.3),2.)*3.)*smoothstep(-1.,-.9,p.y)*pow(clamp((1.-p.y)*.5,0.,1.),1.1); a*=.75+.5*vn(vec2(p.x*9.,1.)); return vec3(0.,a*smoothstep(1.,.8,abs(p.x)),1.);
  } else if(id<38){ // lightning
    float o=(fbm(vec2(p.y*2.1,s))-.5)*.9+(vn(vec2(p.y*13.,s))-.5)*.12; o*=1.-p.y*p.y; float d=abs(p.x-o);
    float a=clamp(.016/(d+.004)-.03,0.,1.)+.22*exp(-d*16.); float o2=o+(p.y-.1)*.5+(vn(vec2(p.y*9.,s+3.))-.5)*.16; if(p.y>.1&&p.y<.7) a=max(a,clamp(.007/(abs(p.x-o2)+.004)-.02,0.,1.));
    return vec3(0.,clamp(a,0.,1.)*smoothstep(1.,.75,abs(p.x))*smoothstep(1.,.93,abs(p.y)),1.);
  } else if(id<40){ // torn strand of mist
    vec2 q=p; q+=.35*(vec2(fbm(p*1.4+s),fbm(p*1.4+s+4.))-.5)*2.; float n=fbm(vec2(q.x*1.5,q.y*4.6)+s);
    float a=smoothstep(.36,.8,n)*smoothstep(1.,.15,length(p*vec2(1.,1.35))); return vec3(n,a,.9+.2*n);
  } else if(id==40){ float a=smoothstep(.5,.9,r)*smoothstep(1.,.92,r)*.8+exp(-r*r*6.)*.35; return vec3(0.,a,1.);
  } else if(id<43){ // loose grains, a handful in one sprite
    float a=0.; for(int i=0;i<26;i++){ float fi=float(i); vec2 h=hash2(vec2(fi,s)); float d=sqrt(h.y)*.88; vec2 c=d*vec2(cos(h.x*6.283),sin(h.x*6.283)); float rr=.018+.045*pow(hash(vec2(fi,s+8.)),3.); a=max(a,smoothstep(rr,rr*.35,length(p-c))); }
    return vec3(a,a,1.);
  } else if(id==43){ // crescent flash
    float R=.82; vec2 q=p-vec2(0.,-.32); float d=length(q); float th=.22*pow(max(0.,1.-pow(abs(abs(p.x)/.8),2.)),1.2); float a=smoothstep(R+.02,R,d)*smoothstep(R-th-.02,R-th*.3,d); a*=smoothstep(-.12,.12,p.y); return vec3(a,a*smoothstep(.85,.6,abs(p.x)),1.);
  } else if(id==44){ // ring of marks, for magic on the ground
    float a=smoothstep(.02,.008,abs(r-.93))+smoothstep(.014,.005,abs(r-.7)); float k=floor((an+3.14159)/6.28318*24.); float u=fract((an+3.14159)/6.28318*24.)-.5; vec2 q=vec2(u*1.15,(r-.815)/.105);
    vec2 h=hash2(vec2(k,3.)); float g=min(abs(q.x-(h.x-.5)*.3)+step(.75,abs(q.y)),abs(q.y-(h.y-.5))+step(.32,abs(q.x))); g=min(g,seg(q,vec2(-.3,-.7),vec2(.3,h.x*1.4-.7))); a=max(a,smoothstep(.13,.06,g)*step(abs(q.y),.95)*step(abs(q.x),.42)); return vec3(a,clamp(a,0.,1.),1.);
  }
  return vec3(0.);
}
void main(){
  vec2 g=vUv*8.; ivec2 c=ivec2(floor(g)); int id=c.y*8+c.x; vec2 p=(fract(g)*2.-1.)*1.04;
  vec3 v=cell(id,p); gl_FragColor=vec4(v.x,0.,clamp(v.z*.5,0.,1.),clamp(v.y,0.,1.));
}`;
// second pass: slopes from the heights. (One pass would inline the big function three times: seconds of compiling on some machines.)
const SLOPE_FRAG = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D uSrc;
void main(){
  vec2 g=vUv*8.; vec2 c=floor(g), f=fract(g); float id=c.y*8.+c.x; float e=id<8.?.034:.0098; vec4 v=texture2D(uSrc,vUv);
  float hx=texture2D(uSrc,(c+vec2(min(f.x+e,.998),f.y))/8.).r, hy=texture2D(uSrc,(c+vec2(f.x,min(f.y+e,.998)))/8.).r;
  vec2 n=clamp(-vec2(hx-v.r,hy-v.r)/(e*2.08)*.42,-1.,1.); float l=length(n); if(l>.97) n*=.97/l;
  gl_FragColor=vec4(n*.5+.5,v.b,v.a);
}`;

const VERT = /* glsl */`
precision highp float;
attribute vec4 a0,a1,a2,a3,a4,a5,a6,a7,a8;
uniform float uTime; uniform vec2 uWindDisp, uRes; uniform vec4 uWarm[3]; uniform vec3 uWarmCol[3];
varying vec2 vUv; varying vec4 vCol; varying vec3 vR; varying vec3 vU; varying vec4 vM; varying vec4 vW; varying vec3 vWarm; varying vec3 vWarmDir; varying float vTiny;
void main(){
  vTiny=0.; float age=uTime-a0.w, life=a1.w, t=age/life;
  if(age<0.||t>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float k=max(a4.w,.001), G=a4.z, fl=a6.y, bo=a6.z, tHit=a8.w; vec3 g=vec3(0.,-G,0.);
  float e=exp(-k*age), f1=(1.-e)/k, f2=(age-f1)/k; vec3 p,v; float landed=0.;
  if(age<tHit){ p=a0.xyz+a1.xyz*f1+g*f2; v=a1.xyz*e+g*f1; }
  else {
    float eh=exp(-k*tHit), h1=(1.-eh)/k, h2=(tHit-h1)/k; vec3 q=a0.xyz+a1.xyz*h1+g*h2, w=a1.xyz*eh+g*h1; q.y=fl; float s=age-tHit;
    landed=1.;
    if(bo<=0.){ p=q+vec3(w.x,0.,w.z)*(1.-exp(-9.*s))/9.*.35; v=vec3(0.); }
    else { v=vec3(w.x*(.35+.5*bo),-w.y*bo,w.z*(.35+.5*bo)); landed=0.;
      for(int i=0;i<4;i++){ float tb=2.*v.y/max(G,.01); if(s<=tb) break; q.xz+=v.xz*tb; v.xz*=.55+.3*bo; v.y*=bo; s-=tb; if(v.y<.25){ v=vec3(0.); s=0.; landed=1.; break; } }
      p=q+vec3(v.x*s,max(0.,v.y*s-.5*G*s*s),v.z*s); v.y-=G*s; }
  }
  // wind carries what has little weight; swirl grows with age
  p.xz+=(uWindDisp-a8.xy)*a8.z*(1.-exp(-1.4*age))*(1.-landed*.92);
  float tu=a5.w*(1.-exp(-1.8*age))*(1.-landed); float sd=a7.w*61.;
  p+=tu*vec3(sin(age*1.9+sd+p.y*1.3)+.5*sin(age*4.3+sd*2.),.45*sin(age*2.7+sd*3.),cos(age*1.6+sd*1.7+p.y*1.1)+.5*cos(age*3.9+sd));
  float md=floor(a6.x/64.+.001); float sp=a6.x-md*64.;
  float gt=1.-pow(max(1.-t, 0.),2.2); float size=mix(a4.x,a4.y,gt); if(md<.5&&a5.z>0.&&bo<=0.&&landed>.5) size*=max(0.,1.-(age-tHit)*10.);
  float fade=smoothstep(0.,max(a7.y,1e-4),t)*(1.-smoothstep(1.-max(a7.z,1e-4),1.,t));
  // small lights: a few texels of the sheet would show as a square, so they become a round glow that dims as it shrinks
  vec3 own=vec3(1.);
  if(a3.w>.5){ float px=max(-(viewMatrix*vec4(p,1.)).z,.01)*2./(projectionMatrix[1][1]*uRes.y);
    bool ember=sp>14.5&&sp<15.5, star=sp>17.5&&sp<18.5; if(md<.5&&(ember||star)){
      float m=px*5.2, h=fract(a7.w*7.31); own*=clamp(size/m,.3,1.); size=max(size,m); vTiny=ember?1.-smoothstep(9.,20.,size/px):1.-smoothstep(5.,9.,size/px);
      if(star&&size<px*40.) own*=.6+.55*h;
      if(ember){ float b=(.34+1.05*h*h)*(.74+.26*sin(age*(7.+15.*h)+a7.w*300.)); own*=vec3(b,pow(b,1.3),pow(b,1.7)); }
    } else size=max(size,px*3.4); }
  vec2 c=position.xy; float ro=a5.x+a5.y*(age<tHit?age:(bo<=0.?tHit:age)); float cr=cos(ro), sr=sin(ro);
  vec3 R,U; vec3 cR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), cU=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec2 ext=vec2(size); float pull=.12*size+.02;
  if(md<.5){
    if(a5.z>0.){ vec3 vv=(viewMatrix*vec4(v,0.)).xyz; float sl=length(vv.xy), sp3=length(v); vec2 d=sl>1e-4?vv.xy/sl:vec2(0.,1.); vec3 ax=cR*d.x+cU*d.y; U=ax; R=cR*d.y-cU*d.x; ext.y=size+sp3*a5.z*max(.15,sl/max(sp3,1e-4)); p-=U*(ext.y-size)*.35; }
    else { R=cR*cr+cU*sr; U=cU*cr-cR*sr; }
  } else if(md<1.5){ R=vec3(cr,0.,sr); U=vec3(sr,0.,-cr); p.y+=.03; pull=.3; }
  else if(md<2.5){
    if(landed>.5&&bo<=0.){ R=vec3(cr,0.,sr); U=vec3(sr,0.,-cr); p.y+=.015; pull=.12; }
    else { vec3 ax=normalize(vec3(sin(sd),cos(sd*1.7)*.6+.2,cos(sd))); float a=ro, ca=cos(a), sa=sin(a); vec3 x0=normalize(cross(ax,vec3(.3,1.,.2))), y0=cross(ax,x0); R=x0*ca+y0*sa; vec3 q=y0*ca-x0*sa; U=q*cos(sd*2.+age*3.1)+ax*sin(sd*2.+age*3.1); }
  } else { vec3 f=normalize(vec3(cameraPosition.x-p.x,0.,cameraPosition.z-p.z)); R=vec3(f.z,0.,-f.x); U=vec3(0.,1.,0.); ext.y=size*max(a5.z,.01); p.y+=ext.y*.5; }
  vec3 wp=p+R*c.x*ext.x*.5+U*c.y*ext.y*.5;
  vec4 mv=viewMatrix*vec4(wp,1.); gl_Position=projectionMatrix*mv;
  vec4 m2=mv; m2.z=min(m2.z+pull,-.02); vec4 c2=projectionMatrix*m2; gl_Position.z=c2.z/c2.w*gl_Position.w;
  float cx=mod(sp,8.), cy=floor(sp/8.+.001); vUv=(vec2(cx,cy)+c*.48+.5)/8.;
  vCol=vec4(mix(a2.rgb,a3.rgb,t)*own,a2.a*fade*smoothstep(.25,1.1,-mv.z)); vR=(viewMatrix*vec4(R,0.)).xyz; vU=(viewMatrix*vec4(U,0.)).xyz;
  vM=vec4(a3.w,a7.x,t,(md<.5||md>2.5)&&a5.z<=0.?1.:0.); vW=vec4(wp,-mv.z);
  float softH=clamp(size*.3,.02,.6); if(vM.w>0.) vM.w=softH; 
  vWarm=vec3(0.); vWarmDir=vec3(0.,0.,1e-3);
  for(int i=0;i<3;i++){ vec3 d=uWarm[i].xyz-p; float l=length(d); float at=uWarm[i].w>0.?pow(max(0.,1.-l/uWarm[i].w),2.):0.; vWarm+=uWarmCol[i]*at; vWarmDir+=d/max(l,.05)*at*dot(uWarmCol[i],vec3(.4)); }
  vWarmDir=(viewMatrix*vec4(vWarmDir,0.)).xyz;
}`;

const FRAG = /* glsl */`
precision highp float;
${SOFT_DEPTH_GLSL}
uniform sampler2D uAtlas; uniform vec3 uKeyDir,uKeyCol,uAmb,uFogCol; uniform float uFogD, uGround;
varying vec2 vUv; varying vec4 vCol; varying vec3 vR; varying vec3 vU; varying vec4 vM; varying vec4 vW; varying vec3 vWarm; varying vec3 vWarmDir; varying float vTiny;
void main(){
  vec4 tx=texture2D(uAtlas,vUv);
  if(vTiny>0.){ vec2 q=(fract(vUv*8.)-.5)*2.0833; float r=length(q); tx=mix(tx,vec4(.5,.5,.5,(exp(-r*r*9.)*.6+exp(-r*5.)*.4)*(1.-smoothstep(.75,1.,r))),vTiny); }
  float a=tx.a; float det=tx.b*2.;
  // soft bodies thin out from their weak spots instead of just fading
  float er=vM.y*vM.z*vM.z*.72; a=clamp((a-er)/(1.-er),0.,1.);
  a*=vCol.a; if(vM.w>0.){ a*=smoothstep(0.,vM.w,vW.y-uGround+.02); a*=softFade(vW.w-vM.w*.6,vM.w); }
  if(a<.003) discard;
  vec3 col=vCol.rgb*det;
  if(vM.y>0.){
    vec2 n=tx.rg*2.-1.; vec3 N=normalize(vR*n.x+vU*n.y+cross(vR,vU)*sqrt(max(.03,1.-dot(n,n)))); if(N.z<0.) N=-N;
    float nl=dot(N,uKeyDir)*.5+.5; float back=pow(clamp(-uKeyDir.z*.5+.5,0.,1.),2.)*.4*(1.-a*.7);
    vec3 L=uAmb*(.65+.35*(N.y*.5+.5))+uKeyCol*(nl*nl+back); float wl=dot(N,normalize(vWarmDir))*.5+.5; L+=vWarm*(.25+.95*wl*wl);
    L=L/(1.+max(vec3(0.),L-.55)*.9); col*=mix(vec3(1.),L,vM.y);
  }
  float fog=1.-exp(-uFogD*uFogD*vW.w*vW.w); float ad=vM.x;
  col=mix(mix(col,uFogCol,fog),col*(1.-fog),ad);
  gl_FragColor=vec4(col*a,a*(1.-ad));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ------------------------------------------------------------------ pools */
class Pool {
  constructor(cap, order) {
    this.cap = cap; this.head = 0; this.high = 0; this.lastDeath = 0; this.d0 = -1; this.d1 = -1; this.wrapped = false;
    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = new Float32Array(cap * STRIDE);
    for (let i = 0; i < cap; i++) { this.data[i * STRIDE + 3] = -1e6; this.data[i * STRIDE + 7] = .001; }
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 9; i++) geo.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4));
    geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mesh = new THREE.Mesh(geo, MAT); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.name = 'particles';
    this.mesh.matrixAutoUpdate = false; this.mesh.castShadow = this.mesh.receiveShadow = false;
  }
  alloc(death) {
    const i = this.head; this.head++; if (this.head >= this.cap) { this.head = 0; this.wrapped = true; }
    if (i + 1 > this.high) this.high = i + 1;
    if (death > this.lastDeath) this.lastDeath = death;
    if (this.d0 < 0) { this.d0 = i; this.d1 = i + 1; } else { if (i < this.d0) this.d0 = i; if (i + 1 > this.d1) this.d1 = i + 1; }
    return i * STRIDE;
  }
  flush(time) {
    if (this.d0 >= 0) { this.buf.addUpdateRange(this.d0 * STRIDE, (this.d1 - this.d0) * STRIDE); this.buf.needsUpdate = true; this.d0 = -1; }
    if (time > this.lastDeath && this.head) { this.head = 0; this.high = 0; }
    this.geo.instanceCount = this.high; this.mesh.visible = this.high > 0;
  }
  clear() { for (let i = 0; i < this.high; i++) this.data[i * STRIDE + 3] = -1e6; this.d0 = 0; this.d1 = Math.max(1, this.high); this.head = 0; this.high = 0; this.lastDeath = 0; }
}

const uniforms = {
  tDepth: depthUniforms.tDepth, uRes: depthUniforms.uRes,
  uAtlas: { value: null }, uTime: { value: 0 }, uWindDisp: { value: new THREE.Vector2() },
  uKeyDir: { value: new THREE.Vector3(0, .5, .8) }, uKeyCol: { value: new THREE.Color(.5, .56, .66) }, uAmb: { value: new THREE.Color(.13, .16, .225) },
  uFogCol: { value: new THREE.Color(.02, .035, .07) }, uFogD: { value: .008 }, uGround: { value: 0 },
  uWarm: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uWarmCol: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
};
const MAT = new THREE.ShaderMaterial({
  uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
});

const rnd = Math.random;
const num = (v, d) => v === undefined ? d : typeof v === 'number' ? v : v === null ? d : v[0] + rnd() * (v[1] - v[0]);
const _c = new THREE.Color(); const colCache = new Map();
function rgb(v, out) {
  if (v === undefined || v === null) { out[0] = out[1] = out[2] = 1; return out; }
  if (typeof v === 'number' || typeof v === 'string') { let c = colCache.get(v); if (!c) { _c.set(v); c = [_c.r, _c.g, _c.b]; colCache.set(v, c); } out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; return out; }
  if (v.isColor) { out[0] = v.r; out[1] = v.g; out[2] = v.b; return out; }
  // [[r,g,b],[r,g,b]] or [0x..,0x..]: somewhere between two colours
  if (Array.isArray(v[0]) || (v.length === 2)) { const a = [0, 0, 0], b = [0, 0, 0], t = rnd(); rgb(v[0], a); rgb(v[1], b); for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; }
  out[0] = v[0]; out[1] = v[1]; out[2] = v[2]; return out;
}
const vx = v => v.x !== undefined ? v.x : v[0], vy = v => v.y !== undefined ? v.y : v[1], vz = v => v.z !== undefined ? v.z : v[2];
const cA = [1, 1, 1], cB = [1, 1, 1], _v = new THREE.Vector3();

// when does a falling body with drag reach height h? Newton on y(t) = y0 + v f1 - g f2
function hitTime(y0, v, g, k, h, life) {
  if (g <= 0 && v >= 0) return 1e6;
  if (y0 <= h) { if (v <= 0) return 0; y0 = h + .001; }
  const Y = t => { const e = Math.exp(-k * t), a = (1 - e) / k; return y0 + v * a - g * (t - a) / k - h; };
  let a = 0, b = life; if (Y(b) > 0) return 1e6;
  if (v > 0) { const tp = Math.log(1 + k * v / g) / k; if (tp < b) a = tp; }
  for (let i = 0; i < 14; i++) { const m = (a + b) * .5; if (Y(m) > 0) a = m; else b = m; }
  return (a + b) * .5;
}

class Emitter {
  constructor(spec) { this.spec = spec; this.rate = spec.rate ?? 20; this.acc = rnd(); this.t = 0; this.dur = spec.dur ?? Infinity; this.dead = false; this.last = null; this.on = true; }
  stop() { this.dead = true; }
}

export const P = {
  time: 0, ready: false, quality: 1, soft: null, glow: null, emitters: [], camera: null, spawned: 0,
  windDisp: uniforms.uWindDisp.value, wind: { x: 1.2, z: .4 }, uniforms,

  init(renderer, scene) {
    if (this.ready) return this;
    this.soft = this.soft || new Pool(CAP_SOFT, 20); this.glow = this.glow || new Pool(CAP_GLOW, 30);
    const rt = new THREE.WebGLRenderTarget(2048, 2048, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    rt.texture.anisotropy = 4;
    const raw = new THREE.WebGLRenderTarget(2048, 2048, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const pass = (fragmentShader, un = {}) => new THREE.ShaderMaterial({ uniforms: un, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const m1 = pass(ATLAS_FRAG), m2 = pass(SLOPE_FRAG, { uSrc: { value: raw.texture } });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m1); q.frustumCulled = false; const s = new THREE.Scene(), cam = new THREE.Camera(); s.add(q);
    const old = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = true;
    renderer.setRenderTarget(raw); renderer.render(s, cam); q.material = m2; renderer.setRenderTarget(rt); renderer.render(s, cam);
    renderer.setRenderTarget(old); renderer.autoClear = ac;
    q.geometry.dispose(); m1.dispose(); m2.dispose(); raw.dispose(); uniforms.uAtlas.value = rt.texture; this.atlas = rt.texture;
    scene.add(this.soft.mesh, this.glow.mesh); this.scene = scene; this.ready = true;
    return this;
  },

  // moon (world direction towards it), fires that light smoke and snow: setLight(0..2, pos, radius, color)
  setMoon(dir, color, ambient) { this.moonDir = new THREE.Vector3().copy(dir).normalize(); if (color) uniforms.uKeyCol.value.copy(color); if (ambient) uniforms.uAmb.value.copy(ambient); },
  setLight(i, pos, radius, color) { const u = uniforms.uWarm.value[i]; if (!u) return; if (!pos || !radius) { u.w = 0; return; } u.set(vx(pos), vy(pos), vz(pos), radius); const c = uniforms.uWarmCol.value[i]; rgb(color, cA); c.setRGB(cA[0], cA[1], cA[2]); },

  burst(n, s) {
    if (!this.soft) { this.soft = new Pool(CAP_SOFT, 20); this.glow = new Pool(CAP_GLOW, 30); }
    if (n > 2) n *= this.quality; n = Math.floor(n) + (rnd() < n % 1 ? 1 : 0);
    const p = s.pos || [0, 0, 0]; const px = vx(p), py = vy(p), pz = vz(p);
    for (let i = 0; i < n; i++) this._one(s, px, py, pz, 0);
  },

  _one(s, px, py, pz, late) {
    // where
    const sr = s.spread ? num(s.spread, 0) : 0;
    if (sr) { const u = rnd() * 2 - 1, a = rnd() * 6.2832, q = Math.sqrt(1 - u * u), r = sr * (s.shell ? 1 : Math.cbrt(rnd())); px += r * q * Math.cos(a); pz += r * q * Math.sin(a); py += r * u * (s.spreadY ?? 1); }
    // which way
    let dx, dy, dz; const cone = s.cone ?? Math.PI; const sp = num(s.speed, 0);
    if (sp) {
      const c = 1 - rnd() * (1 - Math.cos(cone)), sn = Math.sqrt(Math.max(0, 1 - c * c)), a = rnd() * 6.2832; let ux = 0, uy = 1, uz = 0;
      if (s.dir) { ux = vx(s.dir); uy = vy(s.dir); uz = vz(s.dir); const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; }
      let tx, ty, tz; if (Math.abs(uy) < .95) { const l = Math.hypot(ux, uz); tx = uz / l; ty = 0; tz = -ux / l; } else { tx = 1; ty = 0; tz = 0; const d = ux; tx -= ux * d; ty -= uy * d; tz -= uz * d; const l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l; }
      const bx = uy * tz - uz * ty, by = uz * tx - ux * tz, bz = ux * ty - uy * tx, ca = Math.cos(a) * sn, sa = Math.sin(a) * sn;
      dx = (ux * c + tx * ca + bx * sa) * sp; dy = (uy * c + ty * ca + by * sa) * sp; dz = (uz * c + tz * ca + bz * sa) * sp;
    } else dx = dy = dz = 0;
    if (s.out) { const l = Math.hypot(px - vx(s.pos || [0, 0, 0]), pz - vz(s.pos || [0, 0, 0])) || 1, o = num(s.out, 0); dx += (px - vx(s.pos)) / l * o; dz += (pz - vz(s.pos)) / l * o; }
    if (s.vel) { dx += vx(s.vel); dy += vy(s.vel); dz += vz(s.vel); }
    const life = Math.max(.02, num(s.life, 1)), birth = this.time + num(s.delay, 0) - late;
    const add = s.add ?? 0, pool = add >= .5 ? this.glow : this.soft, d = pool.data, o = pool.alloc(birth + life);
    const g = num(s.gravity, 0), k = Math.max(.001, num(s.drag, 0)), size = num(s.size, .1), glow = num(s.glow, 1);
    rgb(s.color, cA); if (s.colorEnd !== undefined) rgb(s.colorEnd, cB); else { cB[0] = cA[0]; cB[1] = cA[1]; cB[2] = cA[2]; }
    d[o] = px; d[o + 1] = py; d[o + 2] = pz; d[o + 3] = birth; d[o + 4] = dx; d[o + 5] = dy; d[o + 6] = dz; d[o + 7] = life;
    d[o + 8] = cA[0] * glow; d[o + 9] = cA[1] * glow; d[o + 10] = cA[2] * glow; d[o + 11] = num(s.alpha, 1);
    d[o + 12] = cB[0] * glow; d[o + 13] = cB[1] * glow; d[o + 14] = cB[2] * glow; d[o + 15] = add;
    d[o + 16] = size; d[o + 17] = s.sizeEnd === undefined ? size : s.grow ? size * num(s.sizeEnd, 1) : num(s.sizeEnd, size); d[o + 18] = g; d[o + 19] = k;
    d[o + 20] = s.rot === undefined ? (s.stretch ? 0 : rnd() * 6.2832) : num(s.rot, 0); d[o + 21] = num(s.spin, 0) * (s.spin && typeof s.spin === 'number' && rnd() < .5 ? -1 : 1); d[o + 22] = num(s.stretch, 0); d[o + 23] = num(s.turb, 0);
    let spr = s.sprite ?? SPR.DOT; const va = VARIANTS[spr]; if (va) spr += (rnd() * va) | 0;
    const mode = MODE[s.mode] ?? 0; d[o + 24] = spr + 64 * mode;
    const fl = s.floor === null ? -1e4 : (s.floor ?? 0), bo = s.bounce ?? 0; d[o + 25] = fl; d[o + 26] = bo;
    d[o + 27] = 0; d[o + 28] = num(s.lit, 0); d[o + 29] = s.fadeIn ?? .03; d[o + 30] = s.fadeOut ?? .5; d[o + 31] = rnd();
    d[o + 32] = this.windDisp.x; d[o + 33] = this.windDisp.y; d[o + 34] = s.wind ?? (g > 2 ? 0 : Math.min(1, k * .5));
    d[o + 35] = s.floor === null ? 1e6 : hitTime(py, dy, g, k, fl, life);
    this.spawned++;
  },

  emitter(spec) { const e = new Emitter(spec); this.emitters.push(e); return e; },

  // once per frame, dt already scaled by hitstop / slow motion
  update(dt, camera) {
    if (camera) this.camera = camera;
    this.time += dt; uniforms.uTime.value = this.time;
    const w = this.windSource || this.wind; this.windDisp.x += w.x * dt; this.windDisp.y += w.z * dt;
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i]; e.t += dt; if (e.t > e.dur) e.dead = true;
      if (e.dead) { this.emitters.splice(i, 1); continue; }
      const s = e.spec, f = s.follow; let x, y, z;
      if (typeof f === 'function') { const v = f(); if (!v) { e.last = null; continue; } x = vx(v); y = vy(v); z = vz(v); }
      else if (f && f.isObject3D) { if (s.offset) { _v.set(vx(s.offset), vy(s.offset), vz(s.offset)); f.localToWorld(_v); } else _v.setFromMatrixPosition(f.matrixWorld); x = _v.x; y = _v.y; z = _v.z; }
      else { const v = f || s.pos || [0, 0, 0]; x = vx(v); y = vy(v); z = vz(v); }
      const L = e.last || (e.last = [x, y, z]); if (!e.on || dt <= 0) { L[0] = x; L[1] = y; L[2] = z; continue; }
      e.acc += e.rate * dt * this.quality; let n = Math.floor(e.acc); e.acc -= n; if (n > 400) n = 400;
      for (let j = 0; j < n; j++) { const u = (j + rnd()) / n; this._one(s, L[0] + (x - L[0]) * u, L[1] + (y - L[1]) * u, L[2] + (z - L[2]) * u, (1 - u) * dt); }
      L[0] = x; L[1] = y; L[2] = z;
    }
    if (this.moonDir && this.camera) uniforms.uKeyDir.value.copy(this.moonDir).transformDirection(this.camera.matrixWorldInverse);
    const fog = this.scene && this.scene.fog; if (fog) { uniforms.uFogCol.value.copy(fog.color); uniforms.uFogD.value = fog.density !== undefined ? fog.density : 1 / fog.far; }
    if (this.soft) { this.soft.flush(this.time); this.glow.flush(this.time); }
  },

  clear() { this.emitters.length = 0; if (this.soft) { this.soft.clear(); this.glow.clear(); } },
};

import('../world/wind.js').then(m => { if (m.wind && typeof m.wind.x === 'number') P.windSource = m.wind; }).catch(() => {});
