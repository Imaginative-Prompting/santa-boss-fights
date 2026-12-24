// OLD NICK: Saint Nicholas himself. The meshes were sculpted by tools/santa (signed distance shapes, swept hair, fur tufts);
// here they get a skeleton, one shared material that knows wool, leather, iron, fur, burlap and candy, and the cloth, beard,
// hat, cape and List that swing on springs after the animation has set the bones.
import * as THREE from 'three';
import { SANTA_BONES } from './santaRig.js';
import { buildChains } from './santaCloth.js';
import { ornamentTexture, listSheet } from './santaTextures.js';

const DEG = Math.PI / 180, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const WOUNDS = 12;
export const CANDLES = [[0.270, 3.565, 0.265], [0.625, 3.730, 0.10], [0.735, 4.010, -0.01], [0.445, 3.840, -0.245]];

const NOISE = /* glsl */`
uniform highp sampler3D uNoise;
float sNoise(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return textureLod(uNoise,(i+f+.5)*(1./32.),0.).r; }
float sFbm(vec3 p){ return sNoise(p)*.55+sNoise(p*2.1+3.1)*.29+sNoise(p*4.3+7.7)*.16; }
`;

function noiseTexture() { const n = 32, d = new Uint16Array(n * n * n); let s = 20241225; for (let i = 0; i < d.length; i++) { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9E3779B9 | 0; let t = Math.imul(s ^ (s >>> 13), 3266489917); d[i] = THREE.DataUtils.toHalfFloat(((t ^ (t >>> 16)) >>> 0) / 4294967296); }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.type = THREE.HalfFloatType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; }

export async function createSanta(_three, { quality = 'high' } = {}) {
  const load = async (n) => { const r = await fetch(new URL('../assets/santa/' + n, import.meta.url)); if (!r.ok) throw new Error('santa mesh ' + r.status); return r.arrayBuffer(); };
  let buf = null;
  if (typeof DecompressionStream === 'function') { buf = await load('santa.bin'); if (new DataView(buf).getUint16(0) === 0x1f8b) { try { buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } catch (e) { buf = null; } } }
  if (!buf) buf = await load('santa.raw.bin'); // browsers that cannot unpack gzip by themselves
  const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl;

  // ------------------------------------------------------------------ skeleton
  const group = new THREE.Group(); group.name = 'santa';
  const bones = {}, rest = {}, list = [];
  const addBone = (name, parent, pos) => { const b = new THREE.Bone(); b.name = name; bones[name] = b; rest[name] = new THREE.Vector3(...pos); if (parent && bones[parent]) { b.position.copy(rest[name]).sub(rest[parent]); bones[parent].add(b); } else { b.position.copy(rest[name]); group.add(b); } list.push(b); return b; };
  for (const [n, p, pos] of SANTA_BONES) addBone(n, p, pos);
  addBone('belly', 'spine', [0, 1.97, 0.42]);
  const cloth = buildChains({ group, bones, rest, addFree: (n, pos) => { const b = addBone(n, null, pos); b.matrixAutoUpdate = false; return b; } });
  const byIndex = head.bones.map(n => { if (!bones[n]) { console.warn('[santa] no bone', n); return bones.hips; } return bones[n]; });
  const inverses = byIndex.map(b => new THREE.Matrix4().makeTranslation(-rest[b.name].x, -rest[b.name].y, -rest[b.name].z));
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(byIndex, inverses);

  // ------------------------------------------------------------------ material
  const belt = listSheet(300, 1428, false), held = listSheet(512, 1424, true);
  const U = { uTime: { value: 0 }, uRage: { value: 0 }, uEyes: { value: 1 }, uFlash: { value: new THREE.Color(0, 0, 0) }, uDissolve: { value: 0 }, uFrost: { value: 1 }, uOrn: { value: ornamentTexture() }, uList: { value: belt.tex }, uInk: { value: 0.3 }, uLamp: { value: 0 }, uHeart: { value: 0 }, uRim: { value: 1 }, uFur: { value: new THREE.Vector3() }, uFurW: { value: 1 }, uNoise: { value: noiseTexture() }, uFill: { value: 0.20 }, uBulge: { value: 0 }, uW: { value: Array.from({ length: WOUNDS }, () => new THREE.Vector4()) }, uWd: { value: Array.from({ length: WOUNDS }, () => new THREE.Vector3(1, 0, 0)) } };
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 1, color: 0xffffff });
  const patch = (fur) => (s) => {
    Object.assign(s.uniforms, U);
    if (fur) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 iPos; attribute vec4 iN; attribute vec4 iD; attribute vec4 iC0; attribute vec4 iC1; uniform float uTime,uFurW; uniform vec3 uFur;
      varying vec3 vRest; varying vec3 vRestN; varying vec3 vSCol; varying vec3 vSMat; flat varying int vType; varying vec2 vSUv;`)
      .replace('#include <beginnormal_vertex>', `vec3 fN=normalize(iN.xyz), fD=normalize(iD.xyz), fR=iPos.xyz*5.; float fT=position.y, fL=iN.w*.25, fW=iD.w*.03*uFurW, fK=fT*fT; vec3 fS=normalize(cross(fD,fN)+vec3(1e-4,0.,0.));
      vec3 objectNormal=normalize(fN+fS*position.x*.42+fD*fT*.25);`)
      .replace('#include <begin_vertex>', `float fw=sin(uTime*2.3+fR.x*5.+fR.y*3.)+.6*sin(uTime*5.1+fR.z*9.+fR.x*4.);
      vec3 transformed = fR + (fN*(1.-fK*.60)+fD*fK*.95+(uFur+vec3(.05,0.,.03)*fw)*fK)*fL*fT + fS*position.x*fW*(1.-fT*.15);
      vRest=fR; vRestN=fN; vSCol=mix(iC0.rgb,iC1.rgb,min(1.,fT*1.25)); vSMat=vec3(.82,0.,0.); vType=3; vSUv=vec2(position.x,fT);`);
    else s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aCol; attribute vec4 aMat; attribute vec2 aUv; uniform float uBulge,uTime;
      varying vec3 vRest; varying vec3 vRestN; varying vec3 vSCol; varying vec3 vSMat; flat varying int vType; varying vec2 vSUv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vRest = position; vRestN = normal; vSCol = aCol.rgb; vSMat = vec3(aMat.x, aMat.y, aMat.w); vType = int(aMat.z*255./16.+.5); vSUv = aUv;
      if(vType==5&&uBulge>0.){ vec3 q=position*5.+vec3(0.,uTime*3.1,uTime*2.3); float k=max(0.,sin(q.x+sin(q.y*1.3))*sin(q.z+q.y*.7)); transformed+=normal*uBulge*k*k*.30*step(position.y,.55); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uTime,uRage,uEyes,uDissolve,uFrost,uHeart,uRim,uFill,uInk; uniform vec4 uW[${WOUNDS}]; uniform vec3 uWd[${WOUNDS}]; uniform vec3 uFlash; uniform sampler2D uOrn,uList;
      varying vec3 vRest; varying vec3 vRestN; varying vec3 vSCol; varying vec3 vSMat; flat varying int vType; varying vec2 vSUv;
      ${NOISE}
      float gRough,gMetal,gH,gEmber,gFrost; vec3 gGlow;
      vec3 sBump(vec3 N,vec3 pos,float h,float k){ vec3 sx=dFdx(pos),sy=dFdy(pos); vec2 dh=vec2(dFdx(h),dFdy(h))*k; vec3 R1=cross(sy,N),R2=cross(N,sx); float det=dot(sx,R1); vec3 g=sign(det)*(dh.x*R1+dh.y*R2); vec3 r=abs(det)*N-g; float l=dot(r,r); return l>1e-24?r*inversesqrt(l):N; }`)
      .replace('#include <color_fragment>', `
      vec3 P=vRest; vec3 base=vSCol*vSCol; gRough=vSMat.x; gMetal=vSMat.y; gEmber=vSMat.z; gH=0.; gGlow=vec3(0.); gFrost=0.;
      #ifdef DISSOLVE
      { float dn=sFbm(P*5.)*.75+sNoise(P*24.)*.25; float th=uDissolve*1.25-.12+ (P.y-1.8)*.10; if(dn<th) discard; gGlow+=vec3(1.,.32,.06)*6.*(1.-smoothstep(0.,.07,dn-th)); }
      #endif
#ifdef FUR
      { // seen from close by, a tuft is a lock of three pointed strands
        float t=vSUv.y, u=clamp(vSUv.x/max(t<.5?1.-.3*t:1.7*(1.-t),.001)*.5+.5,0.,.999)*3., id=floor(u), s=abs(u-id-.5)*2., fine=1.-smoothstep(.30,.75,fwidth(u)); float tk=(id<.5?.80:id<1.5?1.03:.90)+.22*(sNoise(P*31.)-.5);
        if(s>clamp((tk-t)/.62,0.,1.)+2.*(1.-fine)) discard; base*=mix(1.,.66+.50*(1.-s*s),fine); }
      { float n=sNoise(P*7.); base*=(.74+.40*n)*(.90+.22*sNoise(P*vec3(26.,9.,26.))); gRough=.78; float f=vRestN.y*.80+(n-.5)*.95; gFrost=smoothstep(.62,.98,f)*.36*uFrost; base=mix(base,vec3(.70,.78,.88),gFrost*.85);
        float ch=smoothstep(.55,1.,uRage)*smoothstep(.18,.62,sNoise(P*3.1+2.)+.10)*(1.-smoothstep(1.0,2.9,P.y)); base*=mix(vec3(1.),vec3(.30,.25,.24),ch); }
#else
      float n1=sFbm(P*7.);
      if(vType==1){ // wool, soaked and frozen
        float n2=sNoise(P*42.); base*=.72+.55*n1; base=mix(base,base*vec3(.55,.5,.62),smoothstep(.45,.75,sFbm(P*2.3+4.))); gRough=.80+.18*n2; gH=(sNoise(P*vec3(30.,12.,30.))*.6+n2*.5)*.006;
        vec2 ou=vec2(-1.); float om=0.;
        if(vSUv.x>7.){ ou=vec2((vSUv.x-9.)*2.6,(vSUv.y-.60)/.17); om=1.; float e=abs(vSUv.x-9.); if(e>1.03){ ou=vec2(vSUv.y*4.6,(1.20-e)/.17); } }
        else if(vSUv.x>-.5){ ou=vec2(vSUv.x*1.9,(vSUv.y-.70)/.20); om=1.; float e=min(vSUv.x,5.655-vSUv.x); if(e<.40&&vSUv.y<.72){ ou=vec2(vSUv.y*3.2,(e-.18)/.20); } }
        else if(abs(P.x)>.5&&P.y<1.75){ ou=vec2(atan(P.z-.02,abs(P.x)-.735)*.48,(P.y-1.555)/.13); om=1.; }
        else if(P.y>3.2){ ou=vec2(P.y*2.4,(P.x-.0-(P.y-3.4)*.03)/.15+.5); om=step(0.,P.z+.02); }
        else if(P.y>1.9&&P.z>0.&&abs(P.x)<.32){ ou=vec2(P.y*2.4,(abs(P.x)-.085)/.13); om=1.; }
        if(om>.5&&ou.y>0.&&ou.y<1.){ float g=texture2D(uOrn,ou).r; float wear=smoothstep(.30,.55,sFbm(P*9.+2.)+.12); g*=wear; base=mix(base,vec3(.70,.40,.11)*(.55+.7*n2),g*.92); gMetal=mix(0.,.92,g); gRough=mix(gRough,.36,g); gH+=g*.004; }
      } else if(vType==2){ float c=sNoise(P*55.); base*=.6+.9*n1; gRough+=(c-.5)*.25; gH=(c*.5+sNoise(P*18.)*.8)*.004; }
      else if(vType==3){ float s=sin(vSUv.x*760.+sNoise(P*vec3(26.,9.,26.))*7.)*.5+.5; base*=.60+.52*s; gRough=.50+.30*s; gH=vSUv.x>.001?s*.0022:0.; }
      else if(vType==4){ float r=sFbm(P*16.); base=mix(base,vec3(.10,.045,.020),smoothstep(.52,.70,r)*.75*step(base.b,.3)); gRough+=(r-.4)*.5; gMetal*=1.-smoothstep(.55,.72,r)*.55; gH=sNoise(P*70.)*.0016+r*.004; }
      else if(vType==5){ float w=max(sNoise(P*vec3(46.,190.,46.)),sNoise(P*vec3(170.,34.,170.))); base*=(.42+.85*w)*(.60+.75*n1); base=mix(base,base*vec3(.35,.30,.30),smoothstep(.50,.72,sFbm(P*2.6+9.))); gH=w*.0045+sNoise(P*13.)*.012; gRough=.95; gEmber*=1.+.22/max(uRage,.12); }
      else if(vType==6){ gH=0.; gRough=.10+.16*n1; }
      else if(vType==8){ float g=sNoise(P*vec3(60.,14.,60.)); base*=.65+.6*g; gH=g*.004; }
      else if(vType==9){ gGlow+=vec3(1.,.42,.12)*.35*uRage; }
      else if(vType==10){ vec4 t=texture2D(uList,vec2(vSUv.x,1.-vSUv.y)); if(vSUv.x>=0.) base*=t.rgb*1.35; base*=.75+.4*n1; float red=(1.-smoothstep(.14,.36,t.g/max(t.r,.02)))*step(.05,t.r); gGlow+=vec3(1.,.14,.03)*red*(uInk+1.6*uRage)*step(0.,vSUv.x); }
      else if(vType==0){ float c=sNoise(P*130.); base*=.86+.28*c; gH=c*.0012+sNoise(P*48.)*.0022; gRough=.50+.22*c; }
      gFrost=0.; if(vType!=7&&vType!=6&&vType!=10){ float f=vRestN.y*.80+(sFbm(P*17.)-.5)*.75+(sNoise(P*85.)-.5)*.55; gFrost=smoothstep(.62,.98,f)*.72*uFrost; if(vType==3) gFrost*=.5; base=mix(base,vec3(.70,.78,.88),gFrost*.85); gMetal*=1.-gFrost; gRough=mix(gRough,.82,gFrost); gH+=gFrost*.006; }
      { float ch=smoothstep(.55,1.,uRage)*smoothstep(.18,.62,sFbm(P*3.1+2.)+.22); if(vType==1) base=mix(base,vec3(dot(base,vec3(.33)))*vec3(.34,.22,.20),ch*.90*(1.-gMetal*.8)); else if(vType==3) base*=mix(vec3(1.),vec3(.30,.25,.24),ch*(1.-smoothstep(1.0,2.9,P.y))); else if(vType==5) base*=1.-.5*ch; }
#endif
      // where your sword has been: slashes that burn, cool and stay
      for(int i=0;i<${WOUNDS};i++){ float hot=uW[i].w; if(hot<=0.) continue; vec3 q=P-uW[i].xyz; if(dot(q,q)>.12) continue; float a=dot(q,uWd[i]); float u=clamp(a/.24,-1.,1.); float d=length(q-uWd[i]*clamp(a,-.24,.24))+(sNoise(P*38.)-.5)*.026; float w=.034*(1.-u*u*.85); float k=1.-smoothstep(w*.7,w*2.4+.012,d); base=mix(base,vType==3?vec3(.085,.008,.006):vec3(.012,.008,.008),k*(vType==3?.75:.9)); gMetal*=1.-k; gFrost*=1.-k; gH-=k*.010;
        float c=(1.-smoothstep(w*.15,w*1.05+.0005,d))*(.55+.6*sNoise(P*26.+uTime*.4)); gGlow+=mix(vec3(.9,.05,.01),vec3(1.,.45,.10),clamp(hot-1.,0.,1.))*c*(.55+3.4*max(0.,hot-1.)+1.2*uRage); }
#ifndef FUR
      // the furnace in him
      float em=gEmber*uRage*(.55+.75*sNoise(vec3(P*5.+vec3(0.,-uTime*.7,0.))));
      if(vType==1||vType==2||vType==5){ float hd=length((P-vec3(0.,2.30,.25))*vec3(1.,.8,.7)); float cr=1.-abs(sNoise(P*9.+1.7)*2.-1.); cr*=1.-.5*abs(sNoise(P*21.)*2.-1.); float reach=1.-smoothstep(0.,1.35*uRage+.05,hd); float c=smoothstep(.87,.985,cr)*reach; em+=c*1.5*(.6+.6*sNoise(vec3(P.xy*3.,uTime*.9))); base*=1.-.6*smoothstep(.55,.95,cr)*reach; }
      if(vType==6) gGlow+=vec3(1.,.035,.02)*gEmber*(.10+1.5*uRage*(.7+.5*sNoise(vec3(P*6.+vec3(0.,0.,-uTime*3.))))); else gGlow+=mix(vec3(1.,.10,.015),vec3(1.,.46,.10),clamp(em,0.,1.))*em*4.2;
      if(vType==7){ vec2 e=vec2(abs(P.x)-.0705,P.y-3.1015); float r=length(e), ir=1.-smoothstep(.0125,.0165,r), pu=smoothstep(.0012,.0042,abs(e.x)+max(0.,abs(e.y)-.0095)*.8); float fib=.65+.35*sin(atan(e.y,e.x)*22.)*smoothstep(.003,.012,r); base=mix(vec3(.10,.045,.035),vec3(.02),ir)*(.6+.4*n1); gGlow=mix(vec3(1.,.30,.05),vec3(1.,.13,.03),uRage)*(ir*pu*fib*(1.-.65*smoothstep(.004,.015,r))+.010)*uEyes*(8.+9.*uRage)*(.88+.12*sin(uTime*9.)); }
      if(vType==0) { float m=vSMat.z; float me=P.z>.30&&P.y>3.02?m*m*m*m*11.:m*m*2.2; gGlow+=vec3(1.,.17,.025)*me*uEyes*(.5+2.6*uRage)*(.55+.9*sNoise(P*60.+vec3(0.,-uTime*2.*step(P.y,3.02),0.))); }
#endif
      diffuseColor.rgb=base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(gMetal,0.,1.);')
      .replace('#include <normal_fragment_maps>', `
      if(gH!=0.) normal=sBump(normal,-vViewPosition,gH,1.);`)
      .replace('#include <emissivemap_fragment>', `
      float ndv=clamp(dot(normal,normalize(vViewPosition)),0.,1.); float fr=pow(1.-ndv,3.);
      vec3 upV=(viewMatrix*vec4(0.,1.,0.,0.)).xyz; float sky=.35+.65*clamp(dot(normal,upV)*.5+.5,0.,1.);
      if(vType==1) gGlow+=vec3(.36,.020,.024)*fr*.55*sky*uRim; if(vType==3) gGlow+=base*vec3(.55,.72,1.)*(fr*.45+.035)*sky*uRim;
      gGlow+=vec3(.10,.17,.30)*fr*.30*sky*uRim; gGlow+=base*vec3(1.,.87,.74)*uFill*(.30+.70*ndv)*(1.-.6*gMetal);
      totalEmissiveRadiance+=gGlow+uFlash*(.35+fr);`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if(!(dot(gl_FragColor.rgb,vec3(1.))<400.)) gl_FragColor=vec4(diffuseColor.rgb*.1,1.); // never let a NaN or a firefly reach the bloom`)
  };
  material.onBeforeCompile = patch(false); material.customProgramCacheKey = () => 'santa1';
  const furMaterial = material.clone(); furMaterial.defines = { ...furMaterial.defines, FUR: 1 }; furMaterial.onBeforeCompile = patch(true); furMaterial.customProgramCacheKey = () => 'santaFur1';

  let lod = null; const meshes = {}, shadowMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  for (const [n, g] of Object.entries(head.groups)) {
    const at = g.at.map(o => base + o), geo = new THREE.BufferGeometry(), nv = g.nv;
    const sp = new Int16Array(buf, at[0], nv * 3), fp = new Float32Array(nv * 3); for (let i = 0; i < fp.length; i++) fp[i] = sp[i] * (5 / 32767); geo.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    const su = new Int16Array(buf, at[4], nv * 2), fu = new Float32Array(nv * 2); for (let i = 0; i < fu.length; i++) fu[i] = su[i] * (16 / 32767);
    geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, at[1], nv * 4), 4, true));
    geo.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(buf, at[2], nv * 4), 4, true));
    geo.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(buf, at[3], nv * 4), 4, true));
    geo.setAttribute('aUv', new THREE.BufferAttribute(fu, 2));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, at[5], nv * 4), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, at[6], nv * 4), 4, true));
    const di = new Int32Array(buf, at[7], g.ni), ix = new Uint32Array(g.ni); for (let i = 0, a = 0; i < g.ni; i++) ix[i] = a += di[i]; geo.setIndex(new THREE.BufferAttribute(ix, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.8, 0), 5);
    const m = new THREE.SkinnedMesh(geo, material); m.name = 'santa_' + n; m.frustumCulled = false; m.receiveShadow = true;
    m.bind(skeleton, new THREE.Matrix4()); m.boundingSphere = geo.boundingSphere; group.add(m); meshes[n] = m;
    if (n === 'body') { const fg = new THREE.BufferGeometry(); for (const a in geo.attributes) fg.setAttribute(a, geo.attributes[a]); const dl = new Int32Array(buf, at[9], g.nl), lx = new Uint32Array(g.nl); for (let i = 0, a = 0; i < g.nl; i++) lx[i] = a += dl[i]; fg.setIndex(new THREE.BufferAttribute(lx, 1)); fg.boundingSphere = geo.boundingSphere; lod = [geo, fg]; }
    // a much coarser cut of the same vertices throws the shadow
    const sg = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) sg.setAttribute(a, geo.attributes[a]); const ds = new Int32Array(buf, at[8], g.ns), sx = new Uint32Array(g.ns); for (let i = 0, a = 0; i < g.ns; i++) sx[i] = a += ds[i]; sg.setIndex(new THREE.BufferAttribute(sx, 1)); sg.boundingSphere = geo.boundingSphere;
    const sm = new THREE.SkinnedMesh(sg, shadowMaterial); sm.name = 'santa_shadow_' + n; sm.castShadow = true; sm.frustumCulled = false; sm.bind(skeleton, new THREE.Matrix4()); sm.boundingSphere = geo.boundingSphere; sm.raycast = () => {}; m.add(sm);
  }
  meshes.crozier.visible = false;
  { // fur: every tuft is one instance of a five-point blade
    const at = head.fur.at.map(o => base + o), g = new THREE.InstancedBufferGeometry(); g.instanceCount = head.fur.n;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -0.85, 0.5, 0, 0.85, 0.5, 0, 0, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(15).fill(0.577), 3)); g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 4]);
    const ia = (name, T, i, norm) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new T(buf, at[i], head.fur.n * 4), 4, norm)); ia('iPos', Int16Array, 0, true); ia('iN', Int8Array, 1, true); ia('iD', Int8Array, 2, true); ia('iC0', Uint8Array, 3, true); ia('iC1', Uint8Array, 4, true); ia('skinIndex', Uint8Array, 5, false); ia('skinWeight', Uint8Array, 6, true);
    { const p = g.attributes.iPos.array, l = g.attributes.iN.array, f = 5 / 32767; // under the beard the collar is worn short, or it would swallow his chin when he bows
      for (let i = 0; i < head.fur.n; i++) { const x = Math.abs(p[i * 4] * f), y = p[i * 4 + 1] * f, z = p[i * 4 + 2] * f; if (z > 0.08 && y > 2.28 && y < 3.0) { const k = clamp((x - 0.15) / 0.10, 0, 1); l[i * 4 + 3] = Math.round(l[i * 4 + 3] * (0.12 + 0.88 * k)); } } }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.8, 0), 5); const m = new THREE.SkinnedMesh(g, furMaterial); m.name = 'santa_fur'; m.frustumCulled = false; m.receiveShadow = true; m.bind(skeleton, new THREE.Matrix4()); m.boundingSphere = g.boundingSphere; m.raycast = () => {}; group.add(m); meshes.fur = m;
  }
  // the burning-away version of both shaders is built while the game loads, on two hidden twins, not in the middle of his last scene
  const twins = []; let twinN = 0;
  for (const [src, mat, fur] of [[meshes.body, material, false], [meshes.fur, furMaterial, true]]) {
    const m = mat.clone(); m.defines = { ...mat.defines, DISSOLVE: 1 }; m.onBeforeCompile = patch(fur); m.customProgramCacheKey = mat.customProgramCacheKey;
    const w = new THREE.SkinnedMesh(src.geometry, m); w.name = 'santa_warm'; w.visible = false; w.receiveShadow = true; w.frustumCulled = false; w.raycast = () => {}; w.bind(skeleton, new THREE.Matrix4()); w.boundingSphere = src.boundingSphere; group.add(w); twins.push(w);
  }
  // shaders depend on the sky's light map: draw the twins for two frames (they look just like him) once it is there, behind the title
  const warmTwins = () => { if (!twins[0].material.envMap) return; twinN++; for (const w of twins) w.visible = twinN <= 2; if (twinN > 2) twins.length = 0; };

  // ------------------------------------------------------------------ eight candles, one for each of the eight
  const flames = makeFlames(U); flames.position.set(-rest.head.x, -rest.head.y, -rest.head.z); bones.head.add(flames);
  const lit = flames.userData.lit;

  // ------------------------------------------------------------------ what he holds in the left hand
  const page = makePage(U, held.tex); page.position.set(0, 0, 0); page.visible = false; bones.gripL.add(page);
  const gift = makeGift(); gift.position.set(-0.02, -0.02, 0); gift.visible = false; bones.gripL.add(gift);

  // ------------------------------------------------------------------ driving it
  // for wounds: every so-many-th point of his body, skinned on the processor when he is hit
  let woundAt = 0, bulgeTo = 0, sheet = [], sheetSig = '', sheetDirty = false; if (document.fonts && document.fonts.load) Promise.all(['Hand', 'FellSC'].map(f => document.fonts.load(`40px ${f}`))).then(() => { belt.draw(sheet); held.draw(sheet); }).catch(() => {});
  const probe = []; { const g = meshes.body.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; for (let i = 0; i < p.count; i += 11) probe.push([p.getX(i), p.getY(i), p.getZ(i), si.getX(i), sw.getX(i), si.getY(i), sw.getY(i)]); }
  const nearest = (pt) => { let best = 1e9, B = null; const ms = skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, inverses[i])), a = new THREE.Vector3(), b = new THREE.Vector3(); for (const v of probe) { a.set(v[0], v[1], v[2]).applyMatrix4(ms[v[3]]); if (v[6] > 0.2) { b.set(v[0], v[1], v[2]).applyMatrix4(ms[v[5]]); a.lerp(b, v[6] / (v[4] + v[6])); } const d = a.distanceToSquared(pt); if (d < best) { best = d; B = v; } } return B && { p: new THREE.Vector3(B[0], B[1], B[2]), q: skeleton.bones[B[3]].getWorldQuaternion(new THREE.Quaternion()) }; };
  let eyeDist = 5; meshes.fur.onBeforeRender = (r, s, cam) => { const a = cam.matrixWorld.elements, b = group.matrixWorld.elements; eyeDist = Math.hypot(a[12] - b[12], a[13] - b[13] - 2, a[14] - b[14]); };
  let flash = 0, flashLen = 0.12, rage = 0, rageTo = 0, eyesTo = 1, pageTo = 0, pageK = 0, heart = 0; const flashCol = new THREE.Color();
  const fingers = [['L', 1], ['R', -1]], _p = new THREE.Vector3(), _l = new THREE.Vector3(), _v = new THREE.Vector3(), _h = new THREE.Vector3(), _hl = new THREE.Vector3(), _n = new THREE.Vector3(), _s = new THREE.Vector3(), _sw = new THREE.Vector3(), _bp = new THREE.Vector3(), _bv = new THREE.Vector3(), _u = new THREE.Vector3(), _x = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), keepOf = q => (q === 'low' ? 0.5 : q === 'medium' ? 0.75 : 1); let furKeep = keepOf(quality), lowBody = quality === 'low';
  const model = {
    group, bones, rest, skeleton, meshes, material, uniforms: U, cloth, height: 3.6, candles: lit, flames,
    sockets: { sackHead: bones.sackTip, sackNeck: bones.sackBody, crozierTip: bones.crozierTip, crozierButt: bones.crozierEnd, handL: bones.gripL, handR: bones.gripR, head: bones.head, chest: bones.chest, jaw: bones.jaw, gripL: bones.gripL, gripR: bones.gripR },
    weapon: 'sack',
    setWeapon(w) { model.weapon = w; meshes.sack.visible = w === 'sack' || w === 'both'; meshes.crozier.visible = w === 'crozier' || w === 'cane' || w === 'both'; },
    setRage(k, now) { rageTo = clamp(k, 0, 1); if (now) rage = rageTo; },
    setPhase(n) { model.setRage(n >= 3 ? 1 : n === 2 ? 0.45 : 0); model.setCandles(n >= 2 ? 8 : 0); },
    setHeat(k) { model.setRage(k); },
    setEyes(k) { eyesTo = k; },
    /** how many of the eight candles burn (they catch fire one by one) or an array of 8 values 0..1 */
    setCandles(n) { for (let i = 0; i < 8; i++) lit.to[i] = Array.isArray(n) ? n[i] : i < n ? 1 : 0; },
    candlePos(i, out) { const c = CANDLES[i >> 1]; return bones.head.localToWorld(out.set((i & 1 ? -1 : 1) * c[0] - rest.head.x, c[1] + 0.10 - rest.head.y, c[2] - rest.head.z)); },
    /** the player's own deeds, written on the parchment he carries: [{text, count, good, struck}] */
    /** fewer, wider tufts and the lighter body for slow machines */
    setQuality(q) { furKeep = keepOf(q); lowBody = q === 'low'; },
    /** 0..1: candlelight on the page he holds, for a close shot */
    setPageLight(k) { U.uLamp.value = k; },
    writeList(entries = []) { sheet = entries; const sig = JSON.stringify(entries.map(e => [e.id || e.text, e.count, e.struck])); if (sig === sheetSig) return; sheetSig = sig; U.uInk.value = 2.2; belt.draw(entries); if (pageK > 0.02) held.draw(entries); else sheetDirty = true; },
    /** a sword cut at a world point: a burning slash that stays on him for the rest of the fight, where you really hit him */
    wound(point, power = 0.5, dir) { if (!point) return; const e = nearest(point); if (!e) return; const i = woundAt++ % WOUNDS; U.uW.value[i].set(e.p.x, e.p.y, e.p.z, 1.55 + 0.45 * clamp(power, 0, 1)); const a = (Math.random() - 0.5) * 1.5 + (woundAt % 2 ? 0.6 : -0.6); const d = U.uWd.value[i]; if (dir && dir.x !== undefined) d.set(-dir.z * Math.cos(a), Math.sin(a), dir.x * Math.cos(a)); else d.set(Math.cos(a), Math.sin(a), 0); d.normalize().applyQuaternion(e.q.invert()); },
    /** somebody is inside the sack and does not like it (0..1) */
    setBulge(k) { bulgeTo = clamp(+k, 0, 1); },
    flash(col = 0xffffff, secs = 0.12) { flashCol.set(col); flash = flashLen = Math.max(0.02, secs); },
    setDissolve(k) { U.uDissolve.value = k; for (const m of [material, furMaterial]) { const on = k > 0.001, has = !!(m.defines && m.defines.DISSOLVE); if (on !== has) { m.defines = m.defines || {}; if (on) m.defines.DISSOLVE = 1; else delete m.defines.DISSOLVE; m.needsUpdate = true; } } const on = k < 0.98; for (const m of ['body', 'fur']) if (meshes[m]) meshes[m].visible = on; },
    showList(k = 1) { pageTo = clamp(+k, 0, 1); }, showGift(on = true) { gift.visible = !!on; },
    reset() { model.setWeapon('sack'); model.setDissolve(0); rage = rageTo = 0; eyesTo = 1; flash = 0; pageTo = pageK = 0; U.uLamp.value = 0; gift.visible = false; for (let i = 0; i < 8; i++) lit.to[i] = lit.now[i] = 0; for (const w of U.uW.value) w.w = 0; woundAt = 0; bulgeTo = U.uBulge.value = 0; cloth.reset(); },
    /** call it once per frame AFTER the animation has written the bones and the root has been moved */
    update(dt, o = {}) {
      if (twins.length) warmTwins();
      U.uTime.value += dt; rage += (rageTo - rage) * Math.min(1, dt * 1.6); U.uRage.value = rage; U.uEyes.value += (eyesTo - U.uEyes.value) * Math.min(1, dt * 4); U.uFrost.value = 1 - 0.85 * rage; void heart;
      flash = Math.max(0, flash - dt); U.uFlash.value.copy(flashCol).multiplyScalar(0.55 * Math.pow(flash / flashLen, 1.5));
      for (let i = 0; i < 8; i++) lit.now[i] += (lit.to[i] - lit.now[i]) * Math.min(1, dt * (lit.to[i] ? 1.2 + i * 0.35 : 7));
      for (const w of U.uW.value) if (w.w > 1) w.w = Math.max(1, w.w - dt * 0.34); U.uBulge.value += (bulgeTo - U.uBulge.value) * Math.min(1, dt * 9);
      pageK += (pageTo - pageK) * Math.min(1, dt * 7); if (sheetDirty && pageTo > 0) { sheetDirty = false; held.draw(sheet); } U.uInk.value += (0.3 - U.uInk.value) * Math.min(1, dt * 0.7); page.visible = pageK > 0.02; page.scale.set(1, Math.max(0.02, pageK), 1);
      // the animation writes a curl (x: 0 open .. -95 deg fist); the hands are sculpted closed, so opening is what bends them
      for (const [s, m] of fingers) { const f = bones['fingers' + s], c = clamp(-f.rotation.x / (95 * DEG), -0.15, 1.05); f.rotation.set(0, 0, m * 1.25 * (1 - c)); const t = bones['thumb' + s], tc = clamp(-t.rotation.x / (40 * DEG), 0, 1); t.rotation.set(0.15 * (1 - tc), 0, m * 0.85 * (1 - tc)); }
      group.updateMatrixWorld(true); // the fur streams behind his movement
      { const e = group.matrixWorld.elements, d = _p.set(e[12], e[13], e[14]).distanceTo(_l); if (d < 3 && dt > 1e-4) { _p.sub(_l).divideScalar(dt); _v.lerp(_p, Math.min(1, dt * 7)); } _l.set(e[12], e[13], e[14]); const c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y); U.uFur.value.set(-(_v.x * c - _v.z * s), -_v.y - 0.1, -(_v.x * s + _v.z * c)).multiplyScalar(0.10).clampLength(0, 0.9); }
      { // like a bowl full of jelly
        const r = _s.copy(rest.belly).sub(rest.spine), b = bones.belly; _n.copy(r).applyMatrix4(bones.spine.matrixWorld); if (_bp.distanceToSquared(_n) > 0.3) { _bp.copy(_n); _bv.set(0, 0, 0); } const h = Math.min(dt, 1 / 40); _bv.addScaledVector(_u.subVectors(_n, _bp), 250 * h).multiplyScalar(Math.max(0, 1 - 7.5 * h)); _bp.addScaledVector(_bv, h); _u.subVectors(_bp, _n).clampLength(0, 0.085); _bp.copy(_n).add(_u);
        const sq = clamp(_u.y * 1.6, -0.12, 0.12); b.position.copy(r).add(_u.applyQuaternion(bones.spine.getWorldQuaternion(_q).invert())); b.scale.set(1 - sq * 0.6, 1 + sq, 1 - sq * 0.4); }
      cloth.update(dt, o.wind); group.updateMatrixWorld(true);
      if (page.visible) { // it hangs from the fist, turned to his eyes, and swings when the hand moves
        _h.setFromMatrixPosition(bones.gripL.matrixWorld); _n.setFromMatrixPosition(bones.head.matrixWorld).sub(_h); _n.y = _n.y * 0.12 + 0.02; _n.normalize(); _s.subVectors(_h, _hl); if (_s.lengthSq() < 1 && dt > 1e-4) _sw.lerp(_s.divideScalar(dt).multiplyScalar(-0.10), Math.min(1, dt * 5)); _hl.copy(_h);
        _u.set(-_sw.x, 1, -_sw.z).normalize(); _x.crossVectors(_u, _n).normalize(); _n.crossVectors(_x, _u); _m.makeBasis(_x, _u, _n); page.quaternion.copy(bones.gripL.getWorldQuaternion(_q).invert()).multiply(_q2.setFromRotationMatrix(_m)); page.updateMatrixWorld(true); }
      { // far away he needs fewer hairs
        const k = furKeep * (1 - 0.62 * clamp((eyeDist - 4) / 9, 0, 1)); meshes.body.geometry = lod[lowBody || eyeDist > (meshes.body.geometry === lod[1] ? 5.2 : 5.8) ? 1 : 0]; meshes.fur.geometry.instanceCount = Math.floor(head.fur.n * k); U.uFurW.value = 1 / Math.sqrt(k); }
    },
  };
  group.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  model.setWeapon('sack'); cloth.reset();
  return model;
}

function makeFlames(U) {
  const q = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.42, 0), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  const at = new Float32Array(32), now = new Float32Array(8), to = new Float32Array(8); for (let i = 0; i < 8; i++) { const c = CANDLES[i >> 1]; at.set([(i & 1 ? -1 : 1) * c[0], c[1] + 0.085, c[2], i * 1.7], i * 4); }
  g.setAttribute('iAt', new THREE.InstancedBufferAttribute(at, 4)); const lit = new THREE.InstancedBufferAttribute(now, 1); lit.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iLit', lit); g.instanceCount = 8;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime },
    vertexShader: `attribute vec4 iAt; attribute float iLit; varying vec2 vU; varying float vL; varying float vS; uniform float uTime; void main(){ vU=uv; vL=iLit; vS=iAt.w; vec4 c=modelMatrix*vec4(iAt.xyz,1.); vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); float fl=.85+.15*sin(uTime*11.+iAt.w*5.)+.10*sin(uTime*23.+iAt.w); vec3 p=c.xyz+r*position.x*.22*iLit+vec3(0.,1.,0.)*position.y*.36*iLit*fl; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 vU; varying float vL; varying float vS; uniform float uTime; void main(){ if(vL<.02) discard; vec2 p=vec2(vU.x*2.-1.,vU.y); p.x+=sin(p.y*4.-uTime*8.+vS*3.)*.07*p.y; float w=max(.004,.62*sqrt(max(0.,p.y-.04))*max(0.,.97-p.y)*2.1); float d=(1.-smoothstep(w*.25,w,abs(p.x)))*step(.04,p.y)*step(p.y,.96); float core=(1.-smoothstep(0.,w*.55,abs(p.x)))*(1.-smoothstep(.1,.75,p.y))*step(.04,p.y); float halo=max(0.,exp(-dot(p-vec2(0.,.34),p-vec2(0.,.34))*8.)-.05)*.17; vec3 c=mix(vec3(1.,.28,.04),vec3(1.,.72,.30),core)*(d*2.6+core*3.2)+vec3(1.,.35,.08)*halo; gl_FragColor=vec4(c*vL,1.); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.userData.lit = { now, to }; mesh.onBeforeRender = () => { lit.needsUpdate = true; }; return mesh;
}
function makePage(U, tex) { // an unrolled arm's length of the List: its top edge is in the fist, the rest hangs
  const L = 1.28, g = new THREE.PlaneGeometry(0.46, L, 8, 34).translate(0, 0.07 - L / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); let y = p.getY(i); const t = (0.07 - y) / L; let z = 0.36 * x * x * (0.4 + t) + 0.022 * Math.sin(t * 9) * t; if (t > 0.88) { const a = (t - 0.88) / 0.12 * 5.6, r = 0.036 - 0.0025 * a; y = 0.07 - 0.88 * L - Math.sin(a) * r; z += r - Math.cos(a) * r; } if (t < 0.05) { const a = (0.05 - t) / 0.05 * 3.4, r = 0.024; y = 0.07 - 0.05 * L + Math.sin(a) * r; z += -r + Math.cos(a) * r; } const o = clamp((t - 0.015) / 0.085, 0, 1); p.setXYZ(i, x + 0.13, y, z - 0.125 * o * o * (3 - 2 * o)); } // it falls over the front of his fist, so the hand is behind the writing
  g.computeVertexNormals(); const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
  mat.onBeforeCompile = (s) => { s.uniforms.uInk = U.uInk; s.uniforms.uRage = U.uRage; s.uniforms.uLamp = U.uLamp; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uInk,uRage,uLamp; vec3 gPage;').replace('#include <map_fragment>', 'vec2 pu=vMapUv; if(!gl_FrontFacing) pu.x=1.-pu.x; vec4 pt=texture2D(map,pu); gPage=pt.rgb; diffuseColor.rgb*=pt.rgb;')
    .replace('#include <emissivemap_fragment>', 'float red=(1.-smoothstep(.14,.36,gPage.g/max(gPage.r,.02)))*step(.05,gPage.r); totalEmissiveRadiance+=gPage*vec3(.17,.12,.065)*(1.+3.2*uLamp)+vec3(1.,.13,.03)*red*(uInk*1.2+.5*uRage)*(1.-.9*uLamp);'); }; // both sides read the right way round
  const m = new THREE.Mesh(g, mat); m.castShadow = true; const o = new THREE.Group(); o.add(m); return o;
}
function makeGift() {
  const o = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.17), new THREE.MeshStandardMaterial({ color: 0x7d0c12, roughness: 0.5 })), r = new THREE.MeshStandardMaterial({ color: 0xd9a13b, metalness: 0.8, roughness: 0.3, emissive: 0x5a3505, emissiveIntensity: 0.6 });
  const a = new THREE.Mesh(new THREE.BoxGeometry(0.176, 0.156, 0.036), r), b = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.156, 0.176), r); o.add(box, a, b); for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.010, 6, 14), r); t.position.set(s * 0.032, 0.095, 0); t.rotation.set(0, 0.5 * s, 0.5 * s); o.add(t); } return o;
}
