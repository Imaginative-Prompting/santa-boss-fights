// @module key=sackworld order=62
// The inside of the sack. A small scene of its own that is drawn INSTEAD of the arena while he has you in there:
// moonlight through burlap, the names of everybody he ever took sewn into the cloth, the ones he kept looking at you,
// and a needle that sews YOUR sin. When the word is finished you belong to him. Every slash opens a real rip.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MAXCUT = 10;
const V3 = THREE.Vector3;

// ------------------------------------------------------------------------------------------------ shared GLSL
const COMMON = /* glsl */`
uniform float uTime, uJolt, uSqueeze, uBurst, uExpo;
uniform vec4 uCutC[${MAXCUT}];  // centre direction, half length (rad)
uniform vec4 uCutT[${MAXCUT}];  // tangent direction, how far the blade has come 0..1
uniform vec4 uCutP[${MAXCUT}];  // open, seed, strength, age
float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.7; a*=.5; } return s; }
vec2 toAng(vec3 d){ return vec2(atan(d.x,-d.z), asin(clamp(d.y,-1.,1.))); }
vec3 fromAng(vec2 a){ float c=cos(a.y); return vec3(sin(a.x)*c, sin(a.y), -cos(a.x)*c); }
// periodic in phi so there is no seam behind you
float fold(vec2 a){
  float top=smoothstep(.25,1.35,a.y), low=smoothstep(-.1,-1.1,a.y);
  vec2 c=vec2(cos(a.x),sin(a.x));
  float w=vn(c*2.1+a.y*1.3+3.)*2.6;
  float big=sin(a.x*5.+w*2.2+a.y*1.2)*.5+sin(a.x*3.-w*1.7-a.y*2.)*.5;
  float r1=1.-abs(2.*vn(vec2(a.x*2.6+w*.8,a.y*1.1+w))-1.);
  float r2=1.-abs(2.*vn(vec2(a.x*6.3-w,a.y*2.3+5.))-1.);
  float pleat=sin(a.x*19.+w*1.5);
  return big*.30*(1.-top*.5)+(r1*r1-.4)*.62*(1.-top)+(r2*r2*r2)*.30+pleat*.42*top+(vn(vec2(a.x*4.,a.y*5.))-.5)*.5*low;
}
float wallR(vec3 d){
  vec2 a=toAng(d);
  float r=1./sqrt(d.x*d.x/1.18+d.y*d.y/1.70+d.z*d.z/1.18);
  r*=1.-.34*smoothstep(.75,1.5,a.y);                              // gathered under the rope
  r-=fold(a)*.075;
  r-=uSqueeze*(.10+.10*sin(a.x*2.+uTime*3.));
  r+=.018*sin(uTime*1.7+a.x*2.+a.y*3.);
  r-=uJolt*.22*vn(vec2(a.x*2.+uTime*7.,a.y*2.));
  r+=uBurst*1.6;
  return r;
}
// x: distance to the edge of rip i (rad, < 0 = in the hole), y: place along the rip -1..1, z: is the blade past here
vec3 rip(vec3 d,int i){
  vec3 C=uCutC[i].xyz,T=uCutT[i].xyz; float L=uCutC[i].w;
  float s=atan(dot(d,T),dot(d,C)), t=asin(clamp(dot(d,cross(C,T)),-1.,1.));
  float q=s/L, front=uCutT[i].w*2.3-1.15;
  float alive=smoothstep(front+.04,front-.30,q);
  float w=uCutP[i].x*L*(.20+.08*uCutP[i].z)*sqrt(max(0.,1.-q*q))*alive;
  float sd=uCutP[i].y;
  w+=step(.004,w)*((vn(vec2(s*46.,sd))-.5)*.030+(vn(vec2(s*170.,sd+9.))-.5)*.016);
  float ds=max(0.,abs(s)-L);
  float dt=abs(t)-max(w,0.);
  return vec3(ds>0.?length(vec2(ds,max(0.,abs(t)))):dt, q, alive*step(.001,uCutP[i].x));
}
`;

const LIGHTS = /* glsl */`
uniform vec3 uLamp, uLampCol; uniform float uDawn;
const vec3 MOON=vec3(.40,.55,1.0);
vec3 lit(vec3 p,vec3 n,vec3 alb,float wrap){
  vec3 L=uLamp-p; float d2=dot(L,L); L/=sqrt(d2);
  vec3 c=uLampCol*max(0.,(dot(n,L)+wrap)/(1.+wrap))/(.10+d2*1.25);
  for(int i=0;i<${MAXCUT};i++){                                   // every rip is a lamp of moonlight
    float o=uCutP[i].x*uCutP[i].z*uCutT[i].w; if(o<.01) continue;
    vec3 q=uCutC[i].xyz*1.02-p; float e2=dot(q,q); q/=sqrt(e2);
    c+=MOON*o*.27*max(0.,(dot(n,q)+wrap)/(1.+wrap))/(.10+e2*1.9);
  }
  return alb*(c+vec3(.010,.013,.026)*(1.+uDawn*3.));
}
`;

const wallVS = /* glsl */`
${COMMON}
varying vec3 vD, vP;
void main(){ vD=normalize(position); vP=vD*wallR(vD); gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.); }`;

const wallFS = /* glsl */`
precision highp float;
${COMMON}
${LIGHTS}
uniform vec4 uEye;   // direction, how far the lids are open
uniform vec4 uEyeK;  // look x,y, pupil, fury
uniform vec4 uSeam;  // phi, elevation, half length, glow
varying vec3 vD, vP;

vec3 outside(vec3 d){
  // the night on the other side of the cloth: moon haze and snow that drives past
  vec2 a=toAng(d);
  float hz=.5+.5*sin(a.y*1.6+.4);
  vec3 c=mix(vec3(.10,.16,.36),vec3(.46,.60,1.0),hz*hz)*1.25;
  for(int k=0;k<3;k++){ float f=float(k); vec2 g=a*(26.+f*17.)+vec2(uTime*(1.2+f),uTime*(5.+f*2.5)); vec2 id=floor(g); vec2 q=fract(g)-.5;
    float r=h21(id+f*7.); c+=vec3(.9,.95,1.)*smoothstep(.16*r,.0,length(q-(vec2(h11(r*91.),h11(r*37.))-.5)*.6))*step(.62,r)*1.1; }
  return c*(.80+uDawn*.35+uBurst*7.);
}
vec3 eye(vec3 d,vec3 back){
  // he looks in
  vec3 E=uEye.xyz, X=normalize(cross(vec3(0,1,0),E)), Y=cross(E,X);
  vec2 p=vec2(dot(d,X),dot(d,Y))/.27;
  float r=length(p);
  // skin round the eye, lit by your lantern
  float wr=fbm(vec2(atan(p.y,p.x)*3.,r*5.))*.6+.4*sin(r*22.+fbm(p*4.)*7.);
  vec3 skin=vec3(.36,.17,.12)*(.35+.45*wr)*(.55+.6*smoothstep(1.6,.6,r));
  vec3 col=skin*uLampCol*.10;
  float x=p.x/.92, lid=(1.-x*x);
  float up=.62*lid*uEye.w-(.10+.10*uEyeK.w)*(1.-x)*uEye.w, dn=-.46*lid*uEye.w;
  float in_=smoothstep(0.,.035,up-p.y)*smoothstep(0.,.035,p.y-dn)*step(abs(x),1.);
  vec2 q=(p-uEyeK.xy*.30); float ri=length(q);
  vec3 ball=vec3(.43,.33,.24)*(1.-.45*r);
  float ves=pow(1.-abs(2.*vn(p*vec2(7.,13.)+fbm(p*6.)*4.)-1.),9.)*smoothstep(.25,.9,abs(p.x));
  ball=mix(ball,vec3(.42,.03,.02),ves*.9);
  float an=atan(q.y,q.x), fib=vn(vec2(an*11.,ri*3.))*.6+vn(vec2(an*29.,ri*7.))*.4;
  vec3 iris=mix(vec3(.95,.52,.13),vec3(.80,.27,.04),smoothstep(.14,.36,ri))*(.18+fib*fib*1.7);
  iris=mix(iris,vec3(1.,.16,.04)*(.5+fib),uEyeK.w);
  float I=.40; iris*=1.-smoothstep(I*.72,I,ri)*.85;
  ball=mix(ball,iris*1.15,smoothstep(I+.015,I-.015,ri));
  ball*=smoothstep(uEyeK.z-.012,uEyeK.z+.022,ri);
  ball*=.35+.65*smoothstep(0.,.30,up-p.y);                        // shadow of the lid
  ball+=vec3(1.,.82,.52)*2.6*smoothstep(.060,.030,length(p-vec2(-.13,-.10)));  // your lantern in his eye
  ball+=vec3(.6,.75,1.)*1.1*smoothstep(.05,.01,length(p-vec2(.17,.16)));
  col=mix(col,ball*.95,in_);
  col+=vec3(.75,.78,.82)*.35*smoothstep(.03,.0,abs(p.y-up-.03-.05*vn(vec2(p.x*40.,1.))))*step(abs(x),1.)*step(.3,h21(vec2(floor(p.x*34.),2.)));
  return mix(back,col,smoothstep(1.75,1.45,r));
}

float weaveTop;
void main(){
  vec3 d=normalize(vD); vec2 a=toAng(d);
  // the rips
  float hole=1e3, glow=0., edge=1e3, pull=0.;
  for(int i=0;i<${MAXCUT};i++){ if(uCutP[i].x<.001) continue;
    vec3 r=rip(d,i); if(r.z<.02) continue;
    if(r.x<edge) edge=r.x;
    float g=uCutP[i].z*(.35+.65*uCutP[i].x);
    glow+=g*(.85*exp(-max(r.x,0.)*30.)+.13*exp(-max(r.x,0.)*7.))*(1.+3.*exp(-uCutP[i].w*7.))*r.z;
    pull+=exp(-max(r.x,0.)*16.)*uCutP[i].x*r.z;
  }
  if(edge<0.||uBurst>.6){
    vec3 o=outside(d); if(uEye.w>.004) o=eye(d,o);
    float rim=smoothstep(-.016,0.,edge);
    // threads that still hang in the hole
    float th=smoothstep(.42,.5,vn(vec2(a.x*150.,a.y*9.)))*smoothstep(-.030,-.004,edge);
    o=mix(o,vec3(.10,.05,.035),max(rim*.5,th*.8));
    gl_FragColor=vec4(o*mix(uExpo,1.,.5),1.); return;
  }
  // cloth: relief from the folds, then the weave
  float e=.012; float f0=fold(a), fx=fold(a+vec2(e,0.)), fy=fold(a+vec2(0.,e));
  vec3 X=normalize(vec3(cos(a.x),0.,sin(a.x))), Y=normalize(cross(X,d)); if(Y.y<0.) Y=-Y;
  vec3 n=-d; float ca=max(cos(a.y),.25);
  n=normalize(n+X*(fx-f0)/e*.105/ca+Y*(fy-f0)/e*.105);
  vec2 uv=vec2(a.x*mix(1.,ca,.75),a.y)+vec2(f0*.01,0.);
  uv+=vec2(vn(uv*5.),vn(uv*5.+9.))*.02;
  vec2 w=uv*118.; vec2 fw=fwidth(w); float aa=1.-smoothstep(.35,1.0,max(fw.x,fw.y));
  vec2 id=floor(w), f=fract(w)-.5; float over=mod(id.x+id.y,2.);
  float thx=.78+.32*vn(vec2(id.x*.73,w.y*.06)), thy=.78+.32*vn(vec2(id.y*.71+40.,w.x*.06));
  float cx=sqrt(max(0.,1.-pow(abs(abs(f.x)*2./thx),2.))), cy=sqrt(max(0.,1.-pow(abs(abs(f.y)*2./thy),2.)));
  float top=mix(cy*(.70+.30*cx),cx*(.70+.30*cy),over);
  float gap=pow(1.-max(cx,cy),1.5);
  float fibre=vn(w*vec2(3.1,9.7))*.5+vn(w*vec2(9.3,3.3))*.5;
  vec2 bn=mix(vec2(0.,-f.y*2.),vec2(-f.x*2.,0.),over)*.55*aa;
  vec3 nb=normalize(n-X*bn.x-Y*bn.y);
  float ao=.42+.58*smoothstep(.62,-.35,f0);
  float worn=fbm(uv*3.3+20.), stain=smoothstep(.52,.78,fbm(uv*1.7+3.));
  vec3 alb=mix(vec3(.205,.074,.040),vec3(.330,.150,.075),worn);
  alb=mix(alb,vec3(.115,.020,.018),stain*.75);                    // somebody bled here
  alb*=mix(.80,(.42+.62*top)*(.72+.5*fibre),aa);
  float thick=(.5+.5*smoothstep(-.5,.7,f0));                      // cloth is double in the folds
  vec3 c=lit(vP,nb,alb,.35)*ao;
  // moon and the glow of his candles through the weave
  float mo=pow(max(0.,dot(d,normalize(vec3(-.50,.55,-.72)))),2.2), ca2=pow(max(0.,dot(d,normalize(vec3(.75,.05,-.55)))),3.);
  vec3 tr=(MOON*mo*.34+vec3(1.,.42,.12)*ca2*.42)*(1.-.80*thick);
  c+=tr*(alb*1.7+vec3(.9,.95,1.)*gap*1.5*aa)*(1.+uDawn*.7);
  c*=mix(1.,.30,smoothstep(.42,1.30,length(vec2(a.x*.86,a.y*1.15-.05))));
  // the shadow of his fist round the neck of the sack
  float fist=smoothstep(.42,.20,length((a-vec2(0.,1.06))*vec2(.62,1.)+.05*sin(a.x*9.)));
  c*=1.-.75*fist;
  // the worn seam: here it gives way
  float sx=abs(a.x-uSeam.x), sy=abs(a.y-uSeam.y);
  float along=smoothstep(uSeam.z,uSeam.z*.35,sy), ph=(a.y-uSeam.y)*92.;
  float sw=.0085*along*(.35+1.1*vn(vec2(a.y*31.,4.)))*(.55+.45*sin(uTime*2.6+a.y*6.));      // it breathes, it wants to open
  float lx=abs(sx-abs(asin(sin(ph)))*.0125), lace=smoothstep(.0036,.0020,lx)*step(.05,along);
  float slit=smoothstep(sw,sw*.45,sx)*step(.0004,sw);
  c*=1.-along*.55*smoothstep(.030,.004,sx);
  c+=vec3(1.,.70,.36)*uSeam.w*along*(slit*1.30+.085*exp(-sx*30.)*(.75+.25*sin(uTime*2.6)));
  c=mix(c,vec3(.060,.030,.020)+lit(vP,n,vec3(.40,.24,.13),.3)*.9,lace*.95);
  // light that runs along the threads next to a rip
  c+=(MOON*.9+vec3(.12))*glow*(alb*3.2+gap*.7*aa+.030);
  c=mix(c,vec3(.020,.010,.008),smoothstep(.013,.002,edge)*.75);
  float fr=smoothstep(.020,.0,edge)*smoothstep(.45,.6,vn(vec2(a.x*210.,a.y*210.)));
  c+=MOON*fr*.7;
  gl_FragColor=vec4(c*uExpo,1.);
}`;

const stitchVS = /* glsl */`
${COMMON}
attribute vec4 iA;  // phi, elevation, angle, length
attribute vec4 iB;  // order (-1 = old), brightness, seed, thickness
uniform float uSewn, uSewnN;
varying vec3 vN, vP; varying float vHot, vOld, vS, vU;
void main(){
  float shown=iB.x<0.?1.:smoothstep(0.,1.,uSewn*uSewnN-iB.x);
  vec2 a=iA.xy; vec3 d=fromAng(a);
  float loose=0.; vec3 off=vec3(0.);
  for(int i=0;i<${MAXCUT};i++){ if(uCutP[i].x<.001) continue;     // cut threads curl away from the rip
    vec3 r=rip(d,i); float k=smoothstep(.02,-.004,r.x)*r.z; loose=max(loose,k);
    vec3 N=cross(uCutC[i].xyz,uCutT[i].xyz); off+=N*sign(dot(d,N))*k*uCutP[i].x*uCutC[i].w*.24;
  }
  d=normalize(d+off);
  float R=wallR(d);
  vec3 X=normalize(vec3(cos(a.x),0.,sin(a.x))), Y=normalize(cross(X,d)); if(Y.y<0.) Y=-Y;
  float ang=iA.z+loose*(1.2+iB.z*3.);
  vec3 U=X*cos(ang)+Y*sin(ang), W=-X*sin(ang)+Y*cos(ang), O=-d;
  float len=iA.w*mix(1.,.55,loose);
  float arch=(1.-pow(abs(abs(position.y)*1.7),2.))*.0045+loose*.03*(position.y+.5);
  vec3 q=d*R+U*position.y*len*shown+(W*position.x+O*position.z)*iB.w*shown+O*(arch+.002);
  vN=normalize(U*normal.y*.4+W*normal.x+O*normal.z); vP=q;
  vHot=iB.x<0.?0.:exp(-max(0.,uSewn*uSewnN-iB.x)*.42); vOld=iB.x<0.?iB.y:-1.; vS=iB.z; vU=position.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
}`;
const stitchFS = /* glsl */`
precision highp float;
${COMMON}
${LIGHTS}
varying vec3 vN, vP; varying float vHot, vOld, vS, vU;
void main(){
  float tw=.72+.28*sin((vU*2.+dot(vN,vec3(1.,.4,.2)))*13.+vS*6.);
  vec3 alb=vOld<0.?vec3(.72,.030,.022):mix(vec3(.16,.050,.040),vec3(.42,.20,.12),vOld)*(.55+.45*vS);
  vec3 c=lit(vP,normalize(vN),alb*tw,.45);
  if(vOld<0.) c=c*.6+vec3(.92,.030,.014)*tw*(.62+.12*sin(uTime*5.))+vec3(1.,.16,.05)*vHot*3.2;
  gl_FragColor=vec4(c*uExpo,1.);
}`;

const propVS = /* glsl */`
${COMMON}
attribute vec3 color; attribute float aGlow;
#ifdef USE_INSTANCING
attribute vec4 iC; // tint, seed
#endif
uniform float uLean;
varying vec3 vN, vP, vC; varying float vG;
void main(){
  vec4 p=vec4(position,1.); vec3 n=normal; vec4 t=vec4(1.,1.,1.,0.);
  #ifdef USE_INSTANCING
  t=iC; float sd=iC.w;
  float br=sin(uTime*(1.1+sd)+sd*20.)*.010; p.y+=br*p.y;
  p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
  vec3 hop=vec3(h11(sd+1.)-.5,h11(sd+2.)*.9,h11(sd+3.)-.5)*uJolt; p.xyz+=hop*.55;
  p.xyz-=normalize(vec3(p.x,0.,p.z)+1e-4)*uLean*.16*smoothstep(-1.1,-.2,p.y);
  p.xyz+=normalize(p.xyz)*uBurst*2.2*(.5+sd);
  #endif
  vN=normalize(n); vP=p.xyz; vC=color*t.rgb; vG=aGlow;
  gl_Position=projectionMatrix*modelViewMatrix*p;
}`;
const propFS = /* glsl */`
precision highp float;
${COMMON}
${LIGHTS}
varying vec3 vN, vP, vC; varying float vG;
void main(){
  vec3 n=normalize(vN), v=normalize(-vP);
  float g=vn(vP.xy*90.)*.5+vn(vP.zy*170.)*.5;
  vec3 c=lit(vP,n,vC*(.65+.6*g),.25);
  float rim=pow(1.-max(0.,dot(n,v)),3.);
  c+=MOON*rim*.05+uLampCol*rim*vC*.12;
  float edge=pow(1.-max(0.,dot(n,v)),2.4);
  for(int i=0;i<${MAXCUT};i++){ float o=uCutP[i].x*uCutP[i].z*uCutT[i].w; if(o<.01) continue;
    vec3 q=uCutC[i].xyz*1.05-vP; float e2=dot(q,q); c+=MOON*edge*o*max(0.,dot(n,q/sqrt(e2))+.20)*.15/(.20+e2); }
  vec3 L=normalize(uLamp-vP), hh=normalize(L+v);
  c+=uLampCol*pow(max(0.,dot(n,hh)),60.)*vG*.9;
  c*=smoothstep(-1.30,-.55,vP.y)*.85+.15;
  gl_FragColor=vec4(c*uExpo,1.);
}`;

const eyesVS = /* glsl */`
${COMMON}
attribute vec4 iC; attribute vec3 iO;
uniform float uLean, uWake;
varying vec2 vQ; varying vec4 vI;
void main(){
  vec3 p=iO; float sd=iC.w;
  p+=vec3(h11(sd+1.)-.5,h11(sd+2.)*.9,h11(sd+3.)-.5)*uJolt*.55;
  p-=normalize(vec3(p.x,0.,p.z)+1e-4)*uLean*.16*smoothstep(-1.1,-.2,p.y);
  p+=normalize(p)*uBurst*2.2*(.5+sd);
  vec4 m=modelViewMatrix*vec4(p,1.); m.xy+=position.xy*.040;
  float b=fract(uTime*(.13+sd*.11)+sd*7.); float blink=smoothstep(.0,.02,abs(b-.5)-.006);
  vQ=position.xy*2.; vI=vec4(iC.rgb,blink*smoothstep(sd*.55,sd*.55+.18,uWake));
  gl_Position=projectionMatrix*m; gl_Position.z-=.0035*gl_Position.w;
}`;
const eyesFS = /* glsl */`
precision highp float; varying vec2 vQ; varying vec4 vI;
void main(){ vec2 q=vQ; q.y/=max(.06,vI.w); float r=length(q);
  float core=smoothstep(.30,.16,r), halo=exp(-r*4.2)*.35*smoothstep(1.,.6,length(vQ));
  float a=core+halo; if(vI.w<.03||a<.004) discard;
  gl_FragColor=vec4(vI.rgb*(core*3.2+halo*1.3)*vI.w,1.); }`;

const dustVS = /* glsl */`
${COMMON}
attribute vec4 iD; varying float vA; varying vec3 vC;
uniform float uPx;
void main(){
  vec3 p=iD.xyz; float s=iD.w;
  p.x+=sin(uTime*(.3+s*.4)+s*40.)*.12; p.y+=mod(s*3.-uTime*(.05+.07*s),1.9)-.95-iD.y; p.z+=cos(uTime*(.25+s*.3)+s*17.)*.12;
  float l=.05;
  for(int i=0;i<${MAXCUT};i++){ float o=uCutP[i].x*uCutT[i].w*uCutP[i].z; if(o<.01) continue;
    // snow blows in through the rips and glitters in the shaft
    vec3 ax=uCutC[i].xyz; float al=clamp(dot(p,ax),0.,1.1); float ds=length(p-ax*al); l+=o*exp(-ds*7.)*1.2;
    if(fract(s*97.)<.10*float(i+1)&&fract(s*97.)>=.10*float(i)){ float k=fract(uTime*(.6+s)+s*9.);
      p=mix(ax*1.04+uCutT[i].xyz*(fract(s*31.)-.5)*uCutC[i].w*1.5,vec3((h11(s)-.5)*.6,-.5-.4*h11(s+4.),(h11(s+2.)-.5)*.6),k); p.y-=k*k*.25; l=o*1.6*(1.-k)+.15; }
  }
  vA=l; vC=mix(vec3(1.,.72,.4)*.5,vec3(.72,.84,1.),clamp(l,0.,1.));
  vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(14.,uPx*(.0035+.004*fract(s*13.))/max(.12,-m.z));
}`;
const dustFS = /* glsl */`
precision highp float; varying float vA; varying vec3 vC;
void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.1,r)*vA; if(a<.004) discard; gl_FragColor=vec4(vC*a*.9,1.); }`;

const bladeVS = /* glsl */`
${COMMON}
attribute vec3 color; varying vec3 vN, vP; varying float vE;
void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vE=color.x; gl_Position=projectionMatrix*viewMatrix*w; }`;
const bladeFS = /* glsl */`
precision highp float;
${COMMON}
${LIGHTS}
varying vec3 vN, vP; varying float vE; uniform float uBlade;
void main(){ vec3 n=normalize(vN), v=normalize(-vP), r=reflect(-v,n);
  vec3 c=lit(vP,n,vec3(.20,.23,.28),.2);
  c+=uLampCol*.16*pow(max(0.,dot(r,normalize(uLamp-vP))),14.);
  c+=MOON*(.10+.45*smoothstep(-.2,1.,r.y))*.5+vec3(.8,.9,1.)*vE*1.7;
  gl_FragColor=vec4(c*uBlade,1.); }`;

// ------------------------------------------------------------------------------------------------ letters, one thread each
const GLYPH = {
  A: ['0,0 2,6 4,0', '.8,2.2 3.2,2.2'], B: ['0,0 0,6 2.6,6 3.6,5.2 3.4,3.8 2.4,3.1 0,3.1', '2.4,3.1 3.8,2.4 4,1.2 3,0 0,0'],
  C: ['4,5 3,6 1.2,6 0,4.6 0,1.4 1.2,0 3,0 4,1'], D: ['0,0 0,6 2.4,6 4,4.4 4,1.6 2.4,0 0,0'], E: ['4,6 0,6 0,0 4,0', '0,3.1 3,3.1'],
  F: ['4,6 0,6 0,0', '0,3.1 3,3.1'], G: ['4,5 3,6 1.2,6 0,4.6 0,1.4 1.2,0 3,0 4,1 4,2.8 2.3,2.8'], H: ['0,0 0,6', '4,0 4,6', '0,3 4,3'],
  I: ['.6,0 .6,6'], J: ['0,1.2 1,0 2.2,0 3.2,1.2 3.2,6'], K: ['0,0 0,6', '4,6 0,2.6', '1.3,3.7 4,0'], L: ['0,6 0,0 3.6,0'],
  M: ['0,0 0,6 2.4,2.4 4.8,6 4.8,0'], N: ['0,0 0,6 4,0 4,6'], O: ['1.3,0 0,1.5 0,4.5 1.3,6 2.8,6 4,4.5 4,1.5 2.8,0 1.3,0'],
  P: ['0,0 0,6 2.8,6 4,5 4,3.8 2.8,2.8 0,2.8'], Q: ['1.3,0 0,1.5 0,4.5 1.3,6 2.8,6 4,4.5 4,1.5 2.8,0 1.3,0', '2.5,1.6 4.2,-.4'],
  R: ['0,0 0,6 2.8,6 4,5 4,3.8 2.8,2.8 0,2.8', '2,2.8 4,0'], S: ['4,5 2.9,6 1.1,6 0,5 .2,3.7 3.8,2.4 4,1 2.9,0 1.1,0 0,1'],
  T: ['0,6 4,6', '2,6 2,0'], U: ['0,6 0,1.4 1.3,0 2.7,0 4,1.4 4,6'], V: ['0,6 2,0 4,6'], W: ['0,6 1.2,0 2.6,4 4,0 5.2,6'],
  X: ['0,0 4,6', '0,6 4,0'], Y: ['0,6 2,3 4,6', '2,3 2,0'], Z: ['0,6 4,6 0,0 4,0'], '|': ['0,0 .3,6'], '/': ['-3.6,1 .8,5'],
};
const STROKES = {};
for (const k in GLYPH) STROKES[k] = GLYPH[k].map((s) => s.split(' ').map((p) => p.split(',').map(Number)));
const glyphW = (ch) => (ch === ' ' ? 2.4 : ch === '|' ? 0.2 : ch === '/' ? 0.6 : Math.max(...STROKES[ch].flat().map((p) => p[0])));

/** Word → stitches [x, y, angle, length] in letter units (cap height 6), centred on x. */
function sew(text, pitch) {
  const out = []; let x = 0;
  for (const ch of text) {
    if (ch !== ' ') for (const line of STROKES[ch] || STROKES.X) {
      for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1], [bx, by] = line[i], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L / pitch));
        for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; out.push([x + ax + (bx - ax) * t, ay + (by - ay) * t, Math.atan2(by - ay, bx - ax), (L / n) * 0.80]); }
      }
    }
    x += glyphW(ch) + 1.7;
  }
  const mid = (x - 1.7) / 2;
  for (const s of out) s[0] -= mid;
  return { stitches: out, width: x - 1.7 };
}

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const NAMES = ['PIP', 'GRETA', 'ODA', 'JORIS', 'MATTIS', 'ELSE', 'TOM', 'ANNIKA', 'BRAM', 'WILLA', 'OTTO', 'SEVERIN', 'LIV', 'RUFUS', 'MAREN', 'EBBA', 'KNUT', 'IDA',
  'FELIX', 'TILDA', 'HUGO', 'RAGNA', 'EMIL', 'SUNNIVA', 'NILS', 'AGNES', 'PETER', 'JUNO', 'CASPAR', 'VERA', 'LASSE', 'MIRA', 'ARVID', 'SIGNE', 'BO', 'HEDDA', 'ALBAN', 'LOTTE', 'EINAR', 'RUTH'];

// ------------------------------------------------------------------------------------------------ geometry helpers
function paint(geo, hex, glow = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo; const n = g.attributes.position.count, c = new THREE.Color(hex);
  const col = new Float32Array(n * 3), gl = new Float32Array(n).fill(glow);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1));
  g.deleteAttribute('uv'); return g;
}
const ball = (x, y, z, rx, ry, rz, hex, glow, seg = 14) => paint(new THREE.SphereGeometry(1, seg, Math.max(6, seg * 0.7 | 0)).scale(rx, ry, rz).translate(x, y, z), hex, glow);

function bearGeo() {
  const f = '#6b4a30', m = '#8d6a48', k = '#0a0808';
  const g = [ball(0, 0.36, 0, 0.125, 0.115, 0.115, f), ball(0, 0.33, 0.10, 0.055, 0.045, 0.045, m), ball(0, 0.345, 0.142, 0.018, 0.013, 0.012, k, 1),
    ball(0.10, 0.46, -0.01, 0.045, 0.045, 0.022, f), ball(-0.10, 0.46, -0.01, 0.045, 0.045, 0.022, f), ball(0, 0.14, 0, 0.14, 0.16, 0.125, f), ball(0, 0.13, 0.05, 0.095, 0.11, 0.085, m),
    ball(0.16, 0.18, 0.05, 0.045, 0.10, 0.045, f), ball(-0.16, 0.16, 0.06, 0.045, 0.10, 0.045, f), ball(0.09, 0.02, 0.13, 0.05, 0.05, 0.10, f), ball(-0.10, 0.02, 0.12, 0.05, 0.05, 0.10, f)];
  // a torn seam across the belly, and a stitched mouth
  for (let i = 0; i < 6; i++) g.push(paint(new THREE.BoxGeometry(0.030, 0.005, 0.006).rotateZ(0.5).translate(-0.035 + i * 0.016, 0.20 - i * 0.022, 0.125 - Math.abs(i - 2.5) * 0.004), '#2a0f0c'));
  return mergeGeometries(g);
}
function boxGeo() {
  const g = [], r = '#4a1c1e', p = '#3a3228', gold = '#8a6630';
  const b = new THREE.BoxGeometry(0.34, 0.26, 0.30, 5, 5, 5), a = b.attributes.position;
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); const s = 1 - 0.05 * Math.sin(x * 31 + y * 17) * Math.sin(z * 23 + 1); a.setXYZ(i, x * s, y * s, z * s); }
  b.computeVertexNormals(); g.push(paint(b, p));
  g.push(paint(new THREE.BoxGeometry(0.352, 0.268, 0.045), r), paint(new THREE.BoxGeometry(0.045, 0.268, 0.312), r));
  g.push(paint(new THREE.TorusGeometry(0.05, 0.014, 6, 14).scale(1.2, 0.8, 1).rotateY(0.5).translate(0.045, 0.165, 0), gold, 0.4), paint(new THREE.TorusGeometry(0.05, 0.014, 6, 14).scale(1.2, 0.8, 1).rotateY(-0.5).translate(-0.045, 0.165, 0), gold, 0.4));
  return mergeGeometries(g);
}
/** One of you, from an earlier night: the hood, the cloak, nobody inside but two lights. */
function hoodGeo() {
  const cloth = '#262c3b', g = [];
  const h = new THREE.SphereGeometry(1, 44, 36), a = h.attributes.position, dark = [];
  for (let i = 0; i < a.count; i++) {
    let x = a.getX(i), y = a.getY(i), z = a.getZ(i);
    const q = Math.hypot(x * 1.12, (y + 0.12) * (y < -0.12 ? 0.98 : 0.80)), open = z > 0 ? 1 - THREE.MathUtils.smoothstep(q, 0.50, 0.68) : 0;
    const rim = z > 0 ? Math.exp(-Math.pow((q - 0.70) * 7, 2)) : 0;
    dark.push(open); z = z * (1 - open) - 0.42 * open; z += rim * 0.26 - Math.max(0, y - 0.55) * 0.75;
    y += Math.max(0, y) * 0.46 * (1 - Math.max(0, z) * 0.35); x *= 1 + 0.04 * Math.sin(y * 9 + x * 4) - Math.max(0, y - 0.7) * 0.35;
    a.setXYZ(i, x * 0.150, y * 0.170 + 0.62, z * 0.170);
  }
  h.computeVertexNormals(); const hp = paint(h, cloth), idx = new THREE.SphereGeometry(1, 44, 36).index, hc = hp.attributes.color;
  for (let i = 0; i < hc.count; i++) { const k = 1 - 0.97 * Math.min(1, dark[idx.getX(i)] * 1.6); hc.setXYZ(i, hc.getX(i) * k, hc.getY(i) * k, hc.getZ(i) * k); }
  g.push(hp);
  const b = new THREE.SphereGeometry(1, 26, 18), p = b.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), an = Math.atan2(x, z), f = 1 + 0.10 * Math.sin(an * 7 + y * 2) * (1 - y) * 0.6; p.setXYZ(i, x * 0.27 * f * (1.15 - y * 0.35), y * 0.27 + 0.20, z * 0.22 * f * (1.15 - y * 0.35)); }
  b.computeVertexNormals(); g.push(paint(b, cloth));
  g.push(ball(0, 0.605, -0.055, 0.122, 0.150, 0.098, '#010102', 0, 20), ball(0.05, 0.37, 0.185, 0.020, 0.020, 0.020, '#b5853a', 1, 10));
  return mergeGeometries(g);
}

// ------------------------------------------------------------------------------------------------ the module
export default function create(G) {
  const scene = new THREE.Scene(); scene.background = null;
  const camera = new THREE.PerspectiveCamera(76, 16 / 9, 0.02, 12);
  const U = {
    uTime: { value: 0 }, uJolt: { value: 0 }, uSqueeze: { value: 0 }, uBurst: { value: 0 }, uDawn: { value: 0 }, uLean: { value: 0 }, uWake: { value: 0 }, uBlade: { value: 0 }, uPx: { value: 1080 },
    uCutC: { value: Array.from({ length: MAXCUT }, () => new THREE.Vector4(0, 0, -1, 0.3)) }, uCutT: { value: Array.from({ length: MAXCUT }, () => new THREE.Vector4(1, 0, 0, 0)) },
    uCutP: { value: Array.from({ length: MAXCUT }, () => new THREE.Vector4(0, 0, 1, 0)) },
    uLamp: { value: new V3(0.26, -0.42, -0.34) }, uLampCol: { value: new THREE.Color(1.0, 0.50, 0.19) },
    uEye: { value: new THREE.Vector4(0, 0, -1, 0) }, uEyeK: { value: new THREE.Vector4(0, 0, 0.15, 0) }, uSeam: { value: new THREE.Vector4(0.5, 0, 0.3, 0) },
    uSewn: { value: 0 }, uSewnN: { value: 1 }, uExpo: { value: G.render?.grades ? 1.65 : 1 },
  };
  const mat = (vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, ...o });
  const add = (geo, m, order = 0) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };

  add(new THREE.SphereGeometry(1, 168, 104), mat(wallVS, wallFS, { side: THREE.BackSide }));

  // ---- stitches: old names all round, and room for the word he is sewing now
  const MAXST = 5200, stGeo = new THREE.InstancedBufferGeometry(), cap = new THREE.CapsuleGeometry(0.5, 1, 2, 5).scale(1, 0.5, 1);
  stGeo.index = cap.index; stGeo.setAttribute('position', cap.attributes.position); stGeo.setAttribute('normal', cap.attributes.normal);
  const iA = new THREE.InstancedBufferAttribute(new Float32Array(MAXST * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(MAXST * 4), 4);
  stGeo.setAttribute('iA', iA); stGeo.setAttribute('iB', iB);
  let oldCount = 0; const wordAt = [];
  function lay(text, phi, el, size, tilt, order, bright, R, thick) {
    const pitch = order < 0 ? 0.86 : 0.62, { stitches } = sew(text, pitch), k = size / 6, c = Math.cos(tilt), s = Math.sin(tilt), stretch = 1 / Math.max(0.35, Math.cos(el));
    for (const [x, y0, an, len] of stitches) {
      const n = order < 0 ? oldCount : oldCount + wordAt.length; if (n >= MAXST) return;
      const y = y0 - 3, u = (x * c - y * s) * k * stretch, v = (x * s + y * c) * k;
      iA.setXYZW(n, phi + u, el + v, an + tilt + (R() - 0.5) * 0.14, len * k * 1.05);
      iB.setXYZW(n, order < 0 ? -1 : wordAt.length, bright, R(), thick * (0.85 + R() * 0.3));
      if (order < 0) oldCount++; else wordAt.push([phi + u, el + v]);
    }
  }
  {
    const R = rng(24); let i = 0;
    for (const [el, size, p0, p1] of [[0.86, 0.095, -Math.PI, Math.PI - 0.35], [0.60, 0.100, -Math.PI, Math.PI - 0.35], [0.27, 0.115, 0.86, 5.05], [0.00, 0.085, -Math.PI, Math.PI - 0.35], [-0.24, 0.10, -Math.PI, Math.PI - 0.35], [-0.46, 0.09, -Math.PI, Math.PI - 0.35]]) {
      let phi = p0 + R() * 0.2;
      while (phi < p1) {
        const name = NAMES[i++ % NAMES.length], sz = size * (0.8 + R() * 0.4), w = sew(name, 2).width * sz / 6 / Math.max(0.35, Math.cos(el));
        lay(name, phi + w / 2, el + (R() - 0.5) * 0.06, sz, (R() - 0.5) * 0.24, -1, R() * R(), R, 0.0058); phi += w + 0.12 + R() * 0.24;
        if (R() < 0.35) { const t = '||||'.slice(0, 1 + (R() * 4 | 0)) + (R() < 0.5 ? '/' : ''); lay(t, phi + 0.06, el, sz * 0.7, 0.05, -1, R() * 0.6, R, 0.0052); phi += 0.20; }
      }
    }
  }
  add(stGeo, mat(stitchVS, stitchFS), 1); stGeo.instanceCount = oldCount;
  function setWord(word) {
    wordAt.length = 0; const t = String(word || 'NAUGHTY').toUpperCase().replace(/[^A-Z ]/g, '').trim().slice(0, 12) || 'NAUGHTY';
    const w = sew(t, 2).width, size = Math.min(0.27, 1.16 / (w / 6));
    lay(t, 0, 0.27, size, 0.035, 1, 1, rng(7), 0.0150);
    stGeo.instanceCount = oldCount + wordAt.length; iA.needsUpdate = iB.needsUpdate = true; U.uSewnN.value = wordAt.length + 1;
  }

  // ---- the needle
  const nGeo = (() => { const g = new THREE.CylinderGeometry(0.0045, 0.0004, 0.20, 8, 1).translate(0, 0.10, 0), e = new THREE.TorusGeometry(0.0075, 0.0026, 5, 10).scale(0.7, 1.8, 1).translate(0, 0.205, 0); const m = mergeGeometries([paint(g, '#5a5a5a'), paint(e, '#5a5a5a')]); m.deleteAttribute('aGlow'); return m; })();
  const steel = mat(bladeVS, bladeFS); steel.uniforms = { ...U, uBlade: { value: 1.0 } };
  const needle = add(nGeo, steel, 2);

  // ---- your sword arm
  const blGeo = (() => {
    const L = 0.98, s = [[0, 0.030, 0.0075], [0.80, 0.024, 0.006], [0.93, 0.013, 0.004], [1.0, 0.0008, 0.001]], pos = [], col = [];
    const quad = (a, b, c, d, e) => { for (const [p, k] of [[a, e[0]], [b, e[1]], [c, e[2]], [a, e[0]], [c, e[2]], [d, e[3]]]) { pos.push(...p); col.push(k, k, k); } };
    for (let i = 1; i < s.length; i++) { const [y0, w0, t0] = s[i - 1], [y1, w1, t1] = s[i], A = y0 * L, B = y1 * L;
      for (const sx of [1, -1]) for (const sz of [1, -1]) { const p = [[0, A, t0 * sz], [w0 * sx, A, 0], [w1 * sx, B, 0], [0, B, t1 * sz]]; const o = sx * sz > 0 ? p : [p[1], p[0], p[3], p[2]]; quad(o[0], o[1], o[2], o[3], sx * sz > 0 ? [0, 0.55, 0.55, 0] : [0.55, 0, 0, 0.55]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const bar = paint(new THREE.CapsuleGeometry(0.011, 0.17, 3, 8).rotateZ(Math.PI / 2), '#000000'), grip = paint(new THREE.CylinderGeometry(0.014, 0.013, 0.2, 8).translate(0, -0.10, 0), '#000000');
    for (const q of [bar, grip]) q.deleteAttribute('aGlow'); return mergeGeometries([g, bar, grip]);
  })();
  const bladeMat = mat(bladeVS, bladeFS, { side: THREE.DoubleSide }), blade = add(blGeo, bladeMat, 3); blade.visible = false;

  // ---- what lies at the bottom
  const propMat = mat(propVS, propFS), eyeList = [];
  function crowd(geo, list) {
    const m = new THREE.InstancedMesh(geo, propMat, list.length), c = new Float32Array(list.length * 4), q = new THREE.Quaternion(), e = new THREE.Euler(), M = new THREE.Matrix4(), p = new V3(), s = new V3();
    list.forEach((o, i) => { e.set(o.rx || 0, o.ry, o.rz || 0, 'YXZ'); q.setFromEuler(e); M.compose(p.set(...o.p), q, s.setScalar(o.s)); m.setMatrixAt(i, M); c.set([...(o.tint || [1, 1, 1]), o.seed], i * 4);
      for (const h of o.eyes || []) { p.set(...h).applyMatrix4(M); eyeList.push([p.x, p.y, p.z, ...(o.eyeCol || [1, 0.62, 0.25]), o.seed, o.who || 0]); } });
    geo.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 4)); m.frustumCulled = false; scene.add(m); return m;
  }
  const at = (phi, r, y) => [Math.sin(phi) * r, y, -Math.cos(phi) * r], face = (phi) => -phi;
  const R0 = rng(99);
  crowd(boxGeo(), Array.from({ length: 13 }, (_, i) => { const phi = -2.9 + i * 0.47; return { p: at(phi, 0.60 + R0() * 0.24, -1.02 + R0() * 0.16), ry: R0() * 6, rx: (R0() - 0.5) * 0.9, rz: (R0() - 0.5) * 0.9, s: 0.62 + R0() * 0.35, seed: R0(), tint: [[1, 1, 1], [1.4, 0.7, 0.6], [0.6, 0.8, 1.0]][i % 3] }; }));
  crowd(bearGeo(), [[-0.58, 0.94, -0.83, 0.88], [0.74, 0.96, -0.86, 0.78], [2.4, 0.85, -0.82, 0.9], [-1.9, 0.88, -0.82, 0.95]].map(([phi, r, y, s]) => ({ p: at(phi, r, y), ry: face(phi), rx: 0.10 + R0() * 0.1, rz: (R0() - 0.5) * 0.5, s, seed: R0(), eyes: [[0.045, 0.375, 0.108], [-0.045, 0.375, 0.108]], eyeCol: [0.30, 0.185, 0.045] })));
  // one hooded knight for every time you have died here (at most seven)
  const hoods = crowd(hoodGeo(), [[-0.94, 0.98, -0.98, 0.92], [0.34, 1.02, -1.04, 0.90], [1.06, 0.98, -0.96, 0.94], [-0.24, 1.04, -1.10, 0.88], [-1.6, 0.90, -0.94, 1.0], [1.8, 0.90, -0.94, 1.0], [2.8, 0.90, -0.94, 1.0]]
    .map(([phi, r, y, s], i) => ({ p: at(phi, r, y), ry: face(phi), rx: 0.16, rz: (R0() - 0.5) * 0.35, s, seed: R0(), who: i + 1, eyes: [[0.040, 0.60, 0.05], [-0.040, 0.60, 0.05]], eyeCol: [0.85, 0.46, 0.14] })));

  const eGeo = new THREE.InstancedBufferGeometry(), eq = new THREE.PlaneGeometry(1, 1); eGeo.index = eq.index; eGeo.setAttribute('position', eq.attributes.position);
  eyeList.sort((a, b) => a[7] - b[7]);
  eGeo.setAttribute('iO', new THREE.InstancedBufferAttribute(new Float32Array(eyeList.flatMap((e) => e.slice(0, 3))), 3)); eGeo.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(eyeList.flatMap((e) => e.slice(3, 7))), 4));
  add(eGeo, mat(eyesVS, eyesFS, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 5);

  const dGeo = new THREE.BufferGeometry(), dn = 320, da = new Float32Array(dn * 4), Rd = rng(5);
  for (let i = 0; i < dn; i++) da.set([(Rd() - 0.5) * 1.7, (Rd() - 0.5) * 1.7, (Rd() - 0.5) * 1.7, Rd()], i * 4);
  dGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dn * 3), 3)); dGeo.setAttribute('iD', new THREE.BufferAttribute(da, 4));
  const dust = new THREE.Points(dGeo, mat(dustVS, dustFS, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); dust.frustumCulled = false; dust.renderOrder = 6; scene.add(dust);

  // ---------------------------------------------------------------------------------------------- behaviour
  const st = { active: false, t: 0, cuts: 0, yaw: 0, pitch: 0, vy: 0, vp: 0, roll: 0, kick: new V3(), jolt: 0, seamT: 0, eyeT: 0, eyeOn: false, eyeDone: false, out: 0, swing: null, squeeze: 0 };
  const fwd = new V3(), right = new V3(), up = new V3(), C = new V3(), T = new V3(), tmp = new V3(), hand = new V3(0.34, -0.46, -0.20), Yup = new V3(0, 1, 0), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), mtx = new THREE.Matrix4();
  const override = { scene, camera, fog: 0 };
  const angOf = (v) => [Math.atan2(v.x, -v.z), Math.asin(Math.max(-1, Math.min(1, v.y)))];
  const dirOf = (phi, el, o) => o.set(Math.sin(phi) * Math.cos(el), Math.sin(el), -Math.cos(phi) * Math.cos(el));

  function newSeam(first) {
    const side = first ? (Math.random() < 0.5 ? -1 : 1) : -Math.sign(U.uSeam.value.x || 1);
    U.uSeam.value.set(side * (0.30 + Math.random() * 0.26), -0.06 + Math.random() * 0.16, 0.34, 0); st.seamT = 0;
  }

  const api = {
    scene, camera, override,
    get active() { return st.active; },
    get cuts() { return st.cuts; },
    /** 0..1, how much of the word he has sewn */
    get sewn() { return U.uSewn.value; },
    set sewn(v) { U.uSewn.value = Math.max(0, Math.min(1, v)); },
    /** The eye is at a rip right now and can be stabbed. */
    get eyeOpen() { return st.eyeOn && U.uEye.value.w > 0.5; },

    async init() {
      setWord('NAUGHTY'); api.sewn = 1; hoods.count = 7; blade.visible = true;
      try { // draw it once into a small HDR target, so the first grab does not hitch
        const r = G.renderer; if (!r) return; const rt = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType });
        if (r.compileAsync) await r.compileAsync(scene, camera); const old = r.getRenderTarget(); r.setRenderTarget(rt); r.render(scene, camera); r.setRenderTarget(old); rt.dispose();
      } catch (e) { console.warn('sackworld warm-up', e); }
      blade.visible = false;
    },

    /** You land in the dark. deaths = how many of you are in here already, word = what he sews. */
    enter({ deaths = 0, word = 'NAUGHTY' } = {}) {
      Object.assign(st, { active: true, t: 0, cuts: 0, yaw: 0, pitch: -0.10, vy: 0, vp: 0, roll: 0.5, jolt: 1, eyeT: 0, eyeOn: false, eyeDone: false, out: 0, swing: null, squeeze: 0 });
      for (let i = 0; i < MAXCUT; i++) { U.uCutP.value[i].set(0, 0, 1, 0); U.uCutT.value[i].w = 0; }
      U.uBurst.value = U.uDawn.value = U.uLean.value = U.uWake.value = U.uSewn.value = 0; U.uEye.value.w = 0; U.uEyeK.value.set(0, 0, 0.15, 0);
      hoods.count = Math.min(7, deaths); eGeo.instanceCount = 8 + 2 * hoods.count; setWord(word); newSeam(true); blade.visible = false; needle.visible = true;
      if (G.render) G.render.override = override;
      api.update(0);
    },
    exit() { st.active = false; if (G.render && G.render.override === override) G.render.override = null; },

    /** One slash where you look, along (dx, dy). Returns what it hit. */
    slash(dx = 0, dy = 0, deep = false) {
      const i = st.cuts % MAXCUT, n = st.cuts++; let a = Math.atan2(dy, dx);
      if (Math.hypot(dx, dy) < 0.3) a = [0.62, -0.72, 1.45, -0.12, 2.3, 0.95, -1.2, 0.2][n % 8] + (Math.random() - 0.5) * 0.25;
      camera.updateMatrixWorld(); right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1); fwd.setFromMatrixColumn(camera.matrixWorld, 2).negate();
      C.copy(fwd).addScaledVector(right, (Math.random() - 0.5) * 0.22).addScaledVector(up, 0.05 + (Math.random() - 0.5) * 0.18).normalize();
      const [phi, el] = angOf(C), s = U.uSeam.value, eye = api.eyeOpen && tmp.set(s.x, 0, 0) && fwd.dot(tmp.set(U.uEye.value.x, U.uEye.value.y, U.uEye.value.z)) > 0.90;
      const seam = s.w > 0.25 && Math.abs(phi - s.x) < 0.24 && Math.abs(el - s.y) < s.z + 0.12;
      if (seam) { dirOf(s.x, el * 0.5 + s.y * 0.5, C); a = Math.PI / 2 + (Math.random() - 0.5) * 0.35; }          // the whole seam tears open
      if (eye) C.set(U.uEye.value.x, U.uEye.value.y, U.uEye.value.z);
      T.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); T.addScaledVector(C, -T.dot(C)).normalize();
      if (n % 2) T.negate();
      const strong = seam || eye;
      U.uCutC.value[i].set(C.x, C.y, C.z, strong ? 0.52 : (deep ? 0.46 : 0.33) + Math.random() * 0.08); U.uCutT.value[i].set(T.x, T.y, T.z, 0); U.uCutP.value[i].set(0.02, Math.random() * 50, strong ? 1.7 : deep ? 1.45 : 1, 0);
      st.swing = { i, t: 0 }; blade.visible = true;
      st.vy += T.dot(right) * -0.9; st.vp += T.dot(up) * -0.9; st.jolt = Math.max(st.jolt, strong ? 0.35 : deep ? 0.30 : 0.16);
      if (seam) newSeam(false);
      if (eye) { U.uEyeK.value.w = 1; st.eyeOn = false; st.eyeDone = true; }
      return { seam, eye, power: (eye ? 3 : seam ? 2 : 1) + (deep ? 1 : 0), dir: C.clone() };
    },
    /** He beats the sack on the ground, or squeezes it. */
    jolt(p = 1) { st.jolt = Math.max(st.jolt, p); st.vy += (Math.random() - 0.5) * 6 * p; st.vp += (0.4 + Math.random()) * 4 * p; st.roll += (Math.random() - 0.5) * 1.2 * p; },
    squeeze(p = 1) { st.squeeze = p; },
    look(x, y) { st.yaw -= x; st.pitch -= y; },
    burst() { st.out = 0.001; },

    /** Rendered frames. dt = game time. */
    update(dt) {
      if (!st.active) return;
      st.t += dt; const t = st.t; U.uTime.value += dt; U.uPx.value = G.renderer ? G.renderer.domElement.height : 1080;
      const L = G.input && G.input.takeLook ? G.input.takeLook() : null; if (L) { st.yaw -= L.x; st.pitch -= L.y; }
      // the view: heavy, swinging, pulled softly towards the front
      st.vy += (-st.vy * 7 - st.yaw * 1.1) * dt; st.vp += (-st.vp * 7 - (st.pitch - 0.03) * 1.6) * dt; st.yaw += st.vy * dt; st.pitch += st.vp * dt;
      st.yaw = Math.max(-0.95, Math.min(0.95, st.yaw)); st.pitch = Math.max(-0.60, Math.min(0.62, st.pitch)); st.roll *= Math.exp(-3.2 * dt); st.jolt *= Math.exp(-4.6 * dt); st.squeeze *= Math.exp(-2.4 * dt);
      const j = st.jolt, n1 = Math.sin(t * 71) * j, n2 = Math.sin(t * 83 + 2) * j;
      camera.position.set(Math.sin(t * 1.3) * 0.020 + n1 * 0.035, Math.sin(t * 1.9) * 0.014 + n2 * 0.045, 0.10 + Math.sin(t * 0.9) * 0.012);
      camera.rotation.set(st.pitch + n2 * 0.05 + Math.sin(t * 1.1) * 0.012, st.yaw + n1 * 0.05 + Math.sin(t * 0.8) * 0.02, st.roll + Math.sin(t * 1.05) * 0.045 + n1 * 0.05, 'YXZ');
      const asp = innerWidth / Math.max(1, innerHeight), fov = 76 - st.squeeze * 6 + j * 5; if (camera.aspect !== asp || Math.abs(camera.fov - fov) > 0.01) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
      U.uJolt.value = j; U.uSqueeze.value = st.squeeze;
      const fl = 0.90 + 0.07 * Math.sin(t * 11) + 0.05 * Math.sin(t * 17.3 + 1); U.uLampCol.value.setRGB(1.0, 0.50, 0.19).multiplyScalar(0.62 * fl * Math.min(1, 0.15 + t * 2.2));
      U.uLamp.value.set(0.26 + Math.sin(t * 2.1) * 0.05, -0.42 + n2 * 0.1, -0.34 + Math.cos(t * 1.7) * 0.04);
      U.uWake.value = Math.min(1, t * 0.45); U.uLean.value += (Math.min(1, U.uSewn.value * 1.1) - U.uLean.value) * Math.min(1, dt * 2);
      // rips follow the blade, then gape
      for (let i = 0; i < MAXCUT; i++) { const p = U.uCutP.value[i], q = U.uCutT.value[i]; if (p.x <= 0) continue; p.w += dt; q.w = Math.min(1, p.w / 0.13); p.x += ((p.z > 1 ? 1 : 0.72) - p.x) * (1 - Math.exp(-dt * 9)); }
      let open = 0; for (const p of U.uCutP.value) open += p.x * p.z; U.uDawn.value += (Math.min(1, open * 0.10) - U.uDawn.value) * Math.min(1, dt * 4);
      const s = U.uSeam.value; st.seamT += dt; s.w = Math.min(1, Math.max(0, (st.seamT - 0.35) * 2.2));
      // he looks in through the third rip
      const e = U.uEye.value, k = U.uEyeK.value;
      if (!st.eyeOn && !st.eyeDone && st.cuts >= 3) { st.eyeT += dt; if (st.eyeT > 0.28) { let b = 0; for (let i = 1; i < MAXCUT; i++) if (U.uCutP.value[i].x * U.uCutC.value[i].w > U.uCutP.value[b].x * U.uCutC.value[b].w) b = i; const c = U.uCutC.value[b]; e.set(c.x, c.y, c.z, 0); st.eyeOn = true; st.eyeT = 0; } }
      if (st.eyeOn) { st.eyeT += dt; e.w += ((st.eyeT < 1.5 ? 1 : 0) - e.w) * Math.min(1, dt * 11); k.x += (Math.sin(t * 2.3) * 0.5 - st.yaw - k.x) * Math.min(1, dt * 9); k.y += (Math.sin(t * 1.7) * 0.25 - k.y) * Math.min(1, dt * 9); k.z += (0.13 + 0.05 * Math.sin(t * 6) - k.z) * Math.min(1, dt * 8); if (st.eyeT > 1.8) { st.eyeOn = false; st.eyeDone = true; } } else e.w *= Math.exp(-dt * 14);
      // needle: in, out, on to the next stitch
      const f = U.uSewn.value * wordAt.length, w = wordAt[Math.min(wordAt.length - 1, f | 0)];
      if (w) { dirOf(w[0], w[1], tmp); const dip = Math.abs(Math.sin(f * Math.PI)); needle.position.copy(tmp).multiplyScalar(0.985 - 0.09 * dip); T.copy(tmp).multiplyScalar(-1).addScaledVector(Yup, 0.55).add(right.set(0.65, 0, 0)).normalize(); needle.quaternion.setFromUnitVectors(Yup, T); needle.visible = U.uSewn.value < 0.995 && !st.out; }
      // blade
      if (st.swing) { const c = U.uCutC.value[st.swing.i], q = U.uCutT.value[st.swing.i]; st.swing.t += dt; const u = Math.min(1.25, st.swing.t / 0.13), a = (u * 2.3 - 1.15) * c.w;
        C.set(c.x, c.y, c.z); T.set(q.x, q.y, q.z); fwd.copy(C).multiplyScalar(Math.cos(a)).addScaledVector(T, Math.sin(a)).multiplyScalar(1.04);
        tmp.copy(hand).applyQuaternion(camera.quaternion).add(camera.position); fwd.sub(tmp).normalize(); qA.setFromUnitVectors(Yup, fwd); right.set(1, 0, 0).applyQuaternion(qA); up.copy(T).addScaledVector(fwd, -T.dot(fwd)).normalize(); C.crossVectors(up, fwd); mtx.makeBasis(up, fwd, C); blade.quaternion.setFromRotationMatrix(mtx); blade.position.copy(tmp);
        const v = st.swing.t; bladeMat.uniforms.uBlade.value = v < 0.17 ? 1 : Math.max(0, 1 - (v - 0.17) / 0.10); if (v > 0.17) blade.position.addScaledVector(T, (v - 0.17) * 2.6).addScaledVector(fwd, -(v - 0.17) * 3); if (v > 0.27) { st.swing = null; blade.visible = false; } }
      if (st.out) { st.out += dt; U.uBurst.value = Math.min(1, st.out / 0.16); U.uDawn.value = Math.max(U.uDawn.value, 1 + st.out * 6); }
    },
    /** set by boss/moves/grab.js: one step of the capture */
    tick: null,
    fixed(dt) { api.tick?.(dt); },
    reset() { api.exit(); },
    /** for tests */
    debug: { U, st },
  };
  return api;
}
