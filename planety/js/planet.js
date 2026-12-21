// Planeta: geometria, shadery powierzchni/chmur/atmosfery/pierścieni, trwałe zniszczenia, rozpad.
import * as THREE from 'three';
import { NOISE, EQUI, EQUI_FRAG } from './glsl.js?v=20261221f';
import { DamageMap } from './damage.js?v=20261221f';

const MAX_EV = 16, MAX_STORM = 4;

// ---------- geometria: sfera z sześcianu (równomierna siatka, brak osobliwości na biegunach) ----------
const geoCache = new Map();
export function cubeSphere(seg) {
  if (geoCache.has(seg)) return geoCache.get(seg);
  const pos = [], idx = [];
  const faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const v = new THREE.Vector3();
  for (const f of faces) {
    const n = new THREE.Vector3(...f);
    const a = new THREE.Vector3(n.y, n.z, n.x), b = new THREE.Vector3().crossVectors(n, a);
    const base = pos.length / 3;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const s = (i / seg) * 2 - 1, t = (j / seg) * 2 - 1;
      // równomierniejszy rozkład
      const ss = Math.tan(s * Math.PI / 4), tt = Math.tan(t * Math.PI / 4);
      v.copy(n).addScaledVector(a, ss).addScaledVector(b, tt).normalize();
      pos.push(v.x, v.y, v.z);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const p = base + j * (seg + 1) + i;
      idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
  geoCache.set(seg, g);
  return g;
}

// ---------- shader powierzchni ----------
const SURF_VERT = /* glsl */`
uniform sampler2D uAlbedo, uDamage; uniform float uR, uHScale, uSea, uDepthScale; uniform vec4 uTidal;
varying vec3 vDir; varying vec3 vWorld;
${EQUI}
void main(){
  vec3 d=normalize(position); vec2 uv=dirToUV(d);
  float h=textureLod(uAlbedo,uv,3.0).a; float dm=textureLod(uDamage,uv,0.0).r;
  float r=1.0+max(h-uSea,0.0)*uHScale-dm*uDepthScale;
  vec3 p=d*r;
  float td=dot(d,uTidal.xyz);
  p+=uTidal.xyz*uTidal.w*max(td,0.0)*max(td,0.0)*1.4+d*uTidal.w*0.25*td*td;
  vDir=d; vec4 w=modelMatrix*vec4(p*uR,1.0); vWorld=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const SURF_FRAG = /* glsl */`
uniform sampler2D uAlbedo, uExtra, uDamage, uHeat;
uniform float uR, uHScale, uSea, uDepthScale, uBump, uType, uTime, uLights, uSunDim, uCloudRot, uCloudOn, uTexW;
uniform vec3 uSunDir, uSunCol; uniform vec4 uRing; uniform vec4 uCursor; uniform vec3 uCursorCol;
uniform vec4 uEvA[${MAX_EV}]; uniform vec4 uEvB[${MAX_EV}]; uniform int uEvN;
uniform float uFlash;
varying vec3 vDir; varying vec3 vWorld;
uniform mat4 modelMatrix;
${NOISE}
${EQUI}
${EQUI_FRAG}
float H(vec3 d){vec2 uv=dirToUV(d);float h=textureLod(uAlbedo,uv,1.0).a;float dm=textureLod(uDamage,uv,0.0).r;
  return max(h-uSea,0.0)*uHScale*uBump*6.0+ (uSea>0.0?0.0:h*0.004*uBump) - dm*uDepthScale*2.5;}
vec3 blackbody(float t){ return mix(vec3(1.0,0.22,0.03),vec3(1.0,0.75,0.45),smoothstep(1.5,5.0,t))*t*1.4; }
void main(){
  vec3 d=normalize(vDir);
  vec4 A=sampleEq(uAlbedo,d); vec4 X=sampleEq(uExtra,d);
  vec2 uv=dirToUV(d);
  vec4 D=textureLod(uDamage,uv,0.0); float heat=textureLod(uHeat,uv,0.0).r;
  float dep=max(D.r,0.0);
  // normalna z pola wysokości
  vec3 up=abs(d.y)>0.99?vec3(1.0,0.0,0.0):vec3(0.0,1.0,0.0);
  vec3 t=normalize(cross(up,d)), b=cross(d,t);
  float e=6.2832/uTexW*1.5;
  float h0=H(d), h1=H(normalize(d+t*e)), h2=H(normalize(d+b*e));
  vec3 nL=normalize(d-((h1-h0)/e)*t-((h2-h0)/e)*b);
  mat3 M=mat3(modelMatrix);
  vec3 N=normalize(M*nL), G=normalize(M*d);
  vec3 L=normalize(uSunDir), V=normalize(cameraPosition-vWorld);
  float gdl=dot(G,L);
  vec3 alb=pow(A.rgb,vec3(2.2));
  float inside=smoothstep(0.003,0.03,dep);
  vec3 emis=vec3(0.0);
  float fl=0.75+0.25*snoise(d*40.0+vec3(0.0,uTime*0.6,0.0));
  if(uType<1.5){
    float water=X.g*(1.0-inside)*(1.0-D.a);
    vec3 crust=vec3(0.075,0.06,0.05), mantle=vec3(0.22,0.07,0.025);
    vec3 rockC=mix(crust,mantle,smoothstep(0.06,0.3,dep));
    if(uType>0.5) rockC=mix(vec3(0.06,0.04,0.035),vec3(0.02,0.01,0.01),smoothstep(0.05,0.3,dep));
    alb=mix(alb,rockC,inside);
    alb=mix(alb,alb*0.1+vec3(0.018,0.015,0.012),clamp(D.g,0.0,1.0)*0.88);
    alb=mix(alb,vec3(0.72,0.84,0.97),clamp(D.a,0.0,1.0)*0.9);
    alb*=1.0-smoothstep(0.2,0.8,D.b)*0.6;
    // lawa w głębi wyrwy i w pęknięciach
    float lava=smoothstep(0.16,0.55,dep);
    vec3 lavaC=mix(vec3(1.0,0.22,0.03),vec3(1.0,0.7,0.35),smoothstep(0.5,0.85,dep));
    float pool=smoothstep(0.35,0.75,snoise(d*90.0)*0.5+0.5+dep);
    emis+=lavaC*lava*pool*(0.5+2.0*smoothstep(0.5,0.85,dep))*fl*(uType>0.5?0.5:1.0);
    float cr=smoothstep(0.55,0.95,D.b+0.3*snoise(d*260.0)-0.08);
    emis+=vec3(1.0,0.3,0.04)*cr*(0.25+min(heat,2.0)*0.9)*fl*(1.0-D.a);
    emis+=blackbody(heat)*fl;
    emis+=pow(X.a,1.5)*vec3(1.0,0.33,0.06)*2.0*fl*(1.0-D.a);
    // oświetlenie
    float diff=max(dot(N,L),0.0)*smoothstep(-0.05,0.12,gdl);
    float shadow=1.0;
    if(uCloudOn>0.5){
      vec3 cd=normalize(d+(transpose(M)*L)*0.012);
      float ca=uCloudRot; vec3 rd=vec3(cd.x*cos(ca)-cd.z*sin(ca),cd.y,cd.x*sin(ca)+cd.z*cos(ca));
      shadow*=1.0-0.55*textureLod(uExtra,dirToUV(rd),2.0).b*(1.0-D.g);
    }
    if(uRing.w>0.0){
      vec3 Ll=transpose(M)*L; vec3 P=d;
      if(abs(Ll.y)>1e-3){float tt=-P.y/Ll.y; if(tt>0.0){vec3 hp=P+Ll*tt; float rr=length(hp.xz);
        if(rr>uRing.x&&rr<uRing.y){float bnd=0.55+0.45*sin(rr*90.0)*sin(rr*31.0); shadow*=1.0-0.75*uRing.w*bnd;}}}
    }
    vec3 col=alb*diff*uSunCol*shadow*uSunDim;
    vec3 Hh=normalize(L+V);
    float fres=0.02+0.98*pow(1.0-max(dot(N,V),0.0),5.0);
    float nh=max(dot(N,Hh),0.0); float spec=pow(nh,400.0)*1.6+pow(nh,60.0)*0.05*fres*4.0;
    col+=uSunCol*shadow*uSunDim*(spec*(water*0.9+D.a*0.3))*smoothstep(0.0,0.1,gdl);
    col+=alb*water*fres*0.06*smoothstep(-0.1,0.2,gdl);
    col+=alb*0.004;
    float night=1.0-smoothstep(-0.18,0.04,gdl);
    float li=X.r*X.r*night*(1.0-clamp(D.g*1.5,0.0,1.0))*(1.0-inside)*(1.0-D.a)*uLights;
    col+=vec3(1.0,0.7,0.36)*li*1.8;
    col+=emis;
    gl_FragColor=vec4(col,1.0);
  } else {
    // gwiazda
    float n=snoise(d*55.0+vec3(uTime*0.25))*0.5+snoise(d*130.0-vec3(uTime*0.4))*0.25;
    float mu=max(dot(G,V),0.0);
    float limb=0.35+0.65*pow(mu,0.45);
    vec3 c=alb*(1.7+0.7*n)*limb;
    c=mix(c,vec3(0.25,0.06,0.01)*limb,inside*0.85);
    c+=vec3(1.0,0.7,0.3)*smoothstep(0.0,0.02,dep)*(1.0-inside)*4.0;
    c+=blackbody(heat)*2.0;
    c+=vec3(1.0,0.35,0.05)*smoothstep(0.2,0.9,D.b)*4.0;
    emis=vec3(0.0); alb=c;
    gl_FragColor=vec4(c,1.0);
  }
  // zdarzenia: fale uderzeniowe, błyski, fronty ognia, mróz, anomalie
  vec3 ev=vec3(0.0);
  for(int i=0;i<${MAX_EV};i++){
    if(i>=uEvN) break;
    vec4 a=uEvA[i], bb=uEvB[i];
    float age=uTime-a.w; if(age<0.0) continue;
    float th=2.0*asin(clamp(length(d-a.xyz)*0.5,0.0,1.0));
    int ty=int(bb.y+0.5);
    if(ty==0){ float rr=bb.w*age; float w=0.012+bb.x*0.15; float ring=exp(-pow((th-rr)/w,2.0)); float f=exp(-age*0.6)*bb.z*(1.0-smoothstep(2.6,3.1,rr));
      ev+=vec3(1.0,0.75,0.5)*ring*f*3.0; }
    else if(ty==1){ float g=exp(-th*th/(bb.x*bb.x))*exp(-age*1.8)*bb.z; ev+=vec3(1.0,0.82,0.6)*g*4.0; }
    else if(ty==2){ float rr=bb.w*age; float ring=exp(-pow((th-rr)/0.05,2.0))*step(th,rr+0.1); ev+=vec3(1.0,0.38,0.05)*ring*bb.z*3.0*(0.6+0.4*snoise(d*30.0+uTime)); }
    else if(ty==3){ float rr=bb.w*age; float ring=exp(-pow((th-rr)/0.03,2.0)); ev+=vec3(0.5,0.8,1.0)*ring*bb.z*2.0*exp(-age*0.4); }
    else if(ty==4){ float g=smoothstep(bb.x,bb.x*0.6,th); float sw=sin(th*80.0-uTime*6.0+atan(dot(d,cross(a.xyz,up)),dot(d,up))*3.0)*0.5+0.5; ev+=vec3(0.6,0.3,1.0)*g*sw*bb.z*1.5; }
    else if(ty==5){ float g=exp(-th*th/(bb.x*bb.x))*bb.z; ev+=vec3(0.4,0.85,1.0)*g*6.0*(0.5+0.5*sin(uTime*40.0+th*200.0)); }
    else if(ty==6){ float g=exp(-th*th/(bb.x*bb.x))*bb.z*step(0.92,fract(sin(uTime*13.0+a.w)*43758.5)); ev+=vec3(0.75,0.8,1.0)*g*10.0; }
  }
  // kursor celowania
  if(uCursor.w>0.0){
    float th=2.0*asin(clamp(length(d-uCursor.xyz)*0.5,0.0,1.0));
    float px=max(fwidth(th)*1.5,1e-7);
    float ring=smoothstep(px,0.0,abs(th-uCursor.w))+smoothstep(px*1.5,0.0,abs(th-uCursor.w*0.35))*0.5+smoothstep(px*2.0,0.0,th-px)*0.0;
    ring+=smoothstep(px*2.5,0.0,th)*0.8;
    ev+=uCursorCol*ring*1.6;
  }
  gl_FragColor.rgb+=ev+uFlash*vec3(1.0,0.9,0.8)*0.0;
}`;

// ---------- chmury ----------
const CLOUD_VERT = /* glsl */`
uniform float uR, uAlt; uniform vec4 uTidal; varying vec3 vDir; varying vec3 vWorld;
void main(){ vec3 d=normalize(position); vec3 p=d*(1.0+uAlt);
  float td=dot(d,uTidal.xyz); p+=uTidal.xyz*uTidal.w*max(td,0.0)*max(td,0.0)*1.4+d*uTidal.w*0.25*td*td;
  vDir=d; vec4 w=modelMatrix*vec4(p*uR,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const CLOUD_FRAG = /* glsl */`
uniform sampler2D uExtra, uDamage, uHeat; uniform float uRot, uOpacity, uTime; uniform vec3 uSunDir, uSunCol, uTint;
uniform vec4 uStorm[${MAX_STORM}]; uniform float uSunDim, uLightning;
varying vec3 vDir; varying vec3 vWorld;
uniform mat4 modelMatrix;
${EQUI}
${EQUI_FRAG}
vec3 rotAxis(vec3 v,vec3 k,float a){return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.0-cos(a));}
void main(){
  vec3 d=normalize(vDir);
  vec3 q=d; float stormBoost=0.0;
  for(int i=0;i<${MAX_STORM};i++){ vec4 s=uStorm[i]; if(s.w<=0.0) continue;
    float th=acos(clamp(dot(q,s.xyz),-1.0,1.0)); float r=0.12+0.25*s.w;
    float sw=s.w*7.0*exp(-th/r)+uTime*0.0; q=rotAxis(q,s.xyz,sw);
    stormBoost+=s.w*exp(-pow(th/(r*1.6),2.0))*(1.0-exp(-pow(th/0.015,2.0))); }
  float a=uRot; vec3 rd=vec3(q.x*cos(a)-q.z*sin(a),q.y,q.x*sin(a)+q.z*cos(a));
  float c=sampleEq(uExtra,rd).b;
  c=clamp(c+stormBoost*0.9,0.0,1.0);
  vec2 uv=dirToUV(d); vec4 D=textureLod(uDamage,uv,0.0); float heat=textureLod(uHeat,uv,0.0).r;
  c*=(1.0-clamp(D.g*1.2,0.0,1.0))*(1.0-smoothstep(0.01,0.05,max(D.r,0.0)))*(1.0-smoothstep(0.2,1.5,heat));
  mat3 M=mat3(modelMatrix); vec3 N=normalize(M*d); vec3 L=normalize(uSunDir);
  float ndl=dot(N,L); float lit=smoothstep(-0.15,0.25,ndl)*(0.3+0.7*max(ndl,0.0));
  vec3 col=uTint*uSunCol*0.42*(0.004+lit*0.996)*uSunDim*(0.72+0.4*c);
  col+=vec3(0.7,0.75,1.0)*uLightning*stormBoost*6.0;
  float alpha=c*uOpacity;
  gl_FragColor=vec4(col*alpha,alpha);
}`;

// ---------- atmosfera (rozpraszanie Rayleigha + Mie, kilka próbek) ----------
const ATMO_VERT = /* glsl */`
uniform float uR, uH; varying vec3 vWorld;
void main(){ vec4 w=modelMatrix*vec4(normalize(position)*uR*(1.0+uH),1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const ATMO_FRAG = /* glsl */`
uniform vec3 uCenter, uSunDir, uBeta, uDust; uniform float uR, uH, uIntensity, uMie, uSteps;
varying vec3 vWorld;
vec2 rs(vec3 o,vec3 d,float r){float b=dot(o,d);float c=dot(o,o)-r*r;float h=b*b-c;if(h<0.0)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
void main(){
  vec3 o=(cameraPosition-uCenter)/uR; vec3 rd=normalize(vWorld-cameraPosition);
  float Ra=1.0+uH;
  vec2 ta=rs(o,rd,Ra); if(ta.x>ta.y) discard;
  vec2 tp=rs(o,rd,1.0);
  float t0=max(ta.x,0.0), t1=ta.y; if(tp.x<tp.y&&tp.x>0.0) t1=tp.x;
  float seg=(t1-t0)/8.0;
  vec3 L=normalize(uSunDir);
  vec3 acc=vec3(0.0); float od=0.0; float accM=0.0;
  for(int i=0;i<8;i++){
    vec3 p=o+rd*(t0+seg*(float(i)+0.5));
    float h=(length(p)-1.0)/uH;
    float dens=exp(-h*4.0);
    od+=dens*seg;
    float vis=smoothstep(-0.25,0.25,dot(normalize(p),L));
    vec3 tr=exp(-(uBeta*3.0+uMie)*od/uH*0.12);
    acc+=dens*vis*tr*seg; accM+=dens*vis*seg*exp(-od/uH*0.1);
  }
  float mu=dot(rd,L);
  float pr=0.75*(1.0+mu*mu);
  float g=0.76; float pm=1.5*((1.0-g*g)/(2.0+g*g))*(1.0+mu*mu)/pow(1.0+g*g-2.0*g*mu,1.5);
  vec3 col=(acc*uBeta*pr*1.0+accM*uMie*pm*0.2*vec3(1.0))/uH*uIntensity*0.3;
  col=mix(col,col*uDust*1.2,clamp(length(uDust-vec3(1.0)),0.0,1.0));
  gl_FragColor=vec4(col,1.0);
}`;

// ---------- pierścienie ----------
const RING_VERT = /* glsl */`
varying vec3 vL; varying vec3 vWorld; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const RING_FRAG = /* glsl */`
uniform float uR, uIn, uOut, uDensity, uFade; uniform vec3 uCol, uSunDir, uCenter; uniform float uSunDim;
varying vec3 vL; varying vec3 vWorld;
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);return mix(h1(i),h1(i+1.0),f*f*(3.0-2.0*f));}
void main(){
  float rr=length(vL.xy)/uR; float t=(rr-uIn)/(uOut-uIn); if(t<0.0||t>1.0) discard;
  float b=n1(rr*60.0)*0.5+n1(rr*190.0)*0.3+n1(rr*13.0)*0.4;
  float cass=1.0-smoothstep(0.0,0.02,0.025-abs(t-0.62))*0.9;
  float a=clamp(b,0.0,1.0)*cass*smoothstep(0.0,0.05,t)*smoothstep(1.0,0.92,t)*uDensity*uFade;
  vec3 L=normalize(uSunDir);
  vec3 o=(vWorld-uCenter)/uR; float bb=dot(o,L); float c=dot(o,o)-1.0; float hh=bb*bb-c;
  float sh=(hh>0.0&&-bb-sqrt(hh)>0.0)?0.08:1.0;
  vec3 col=uCol*(0.35+0.65*b)*sh*uSunDim*1.1;
  gl_FragColor=vec4(col*a,a*0.92);
}`;

// ---------- odłamki planety po rozpadzie ----------
const PIECE_VERT = /* glsl */`
attribute vec3 aDir; attribute float aWall; attribute float aDepth;
varying vec3 vDir; varying float vWall; varying float vDepth; varying vec3 vWorld;
void main(){ vDir=aDir; vWall=aWall; vDepth=aDepth; vec4 w=modelMatrix*vec4(position,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const PIECE_FRAG = /* glsl */`
uniform sampler2D uAlbedo, uExtra, uDamage; uniform vec3 uSunDir, uSunCol; uniform float uGlow, uType, uTime;
varying vec3 vDir; varying float vWall; varying float vDepth; varying vec3 vWorld;
${NOISE}
${EQUI}
${EQUI_FRAG}
void main(){
  vec3 Nf=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  vec3 L=normalize(uSunDir);
  vec3 d=normalize(vDir);
  vec3 col;
  if(vWall>0.5){
    float n=snoise(vWorld*3.0)*0.5+0.5;
    float n2=snoise(vWorld*9.0)*0.5+0.5;
    vec3 rock=mix(vec3(0.07,0.055,0.045),vec3(0.11,0.05,0.025),vDepth)*(0.6+0.5*n+0.3*n2);
    float diff=0.25+0.5*max(dot(Nf,L),0.0);
    col=rock*diff*uSunCol;
    float vein=smoothstep(0.55,0.9,n*0.6+n2*0.5+vDepth*0.35);
    float hot=(smoothstep(0.4,1.0,vDepth)*0.8+vein*0.6)*uGlow;
    col+=mix(vec3(1.0,0.2,0.02),vec3(1.0,0.6,0.25),smoothstep(0.8,1.0,vDepth))*hot*1.4;
  } else {
    vec2 uv=dirToUV(d);
    vec3 alb=pow(textureLod(uAlbedo,uv,1.0).rgb,vec3(2.2));
    vec4 D=textureLod(uDamage,uv,0.0);
    alb=mix(alb,alb*0.1,clamp(D.g,0.0,1.0)*0.85);
    float diff=max(dot(Nf,L),0.0);
    col=alb*diff*uSunCol+alb*0.004;
    if(uType>1.5) col=alb*3.0;
    col+=vec3(1.0,0.3,0.05)*smoothstep(0.3,0.9,D.b)*uGlow;
  }
  gl_FragColor=vec4(col,1.0);
}`;

function evArrays() { return { a: Array.from({ length: MAX_EV }, () => new THREE.Vector4()), b: Array.from({ length: MAX_EV }, () => new THREE.Vector4()) }; }

export class Planet {
  constructor(def, tex, opts = {}) {
    this.def = def; this.tex = tex;
    this.R = def.radius * (opts.scale ?? 1);
    this.type = def.type;
    const dres = opts.damageRes ?? 1024;
    this.damage = new DamageMap(dres, dres / 2, { maxDepth: def.type === 2 ? 0.5 : 0.92 });
    this.root = new THREE.Group();     // pozycja w świecie
    this.tilt = new THREE.Group();     // nachylenie osi
    this.spin = new THREE.Group();     // obrót dobowy
    this.root.add(this.tilt); this.tilt.add(this.spin);
    this.tilt.rotation.z = def.tilt ?? 0;
    this.vel = new THREE.Vector3();
    this.mass = Math.pow(this.R, 3);
    this.spinAngle = Math.random() * 6.28;
    this.integrity = 1; this.extraDamage = 0; this.atmoHealth = 1; this.dust = 0; this.lights = 1;
    this.shattered = false; this.pieces = null; this.events = []; this.storms = [];
    this.cursor = new THREE.Vector4(0, 0, 1, 0); this.cursorCol = new THREE.Color(1, 0.4, 0.2);
    this.sunDir = new THREE.Vector3(1, 0.3, 0.6).normalize();
    this.sunCol = new THREE.Color(1.0, 0.97, 0.92).multiplyScalar(2.15);
    this.sunDim = 1; this.lightning = 0;
    this.tidal = new THREE.Vector4(0, 0, 1, 0);
    this.cloudRot = 0;
    const seg = opts.segments ?? 160;
    this._build(seg);
  }

  _build(seg) {
    const def = this.def, ev = evArrays();
    this.evA = ev.a; this.evB = ev.b;
    this.uniforms = {
      uAlbedo: { value: this.tex.albedo }, uExtra: { value: this.tex.extra }, uDamage: { value: this.damage.tex }, uHeat: { value: this.damage.heatTex },
      uR: { value: this.R }, uHScale: { value: def.hScale }, uSea: { value: def.sea }, uDepthScale: { value: def.type === 1 ? 0.35 : (def.type === 2 ? 0.15 : 1.0) },
      uBump: { value: def.bump ?? 1 }, uType: { value: def.type }, uTime: { value: 0 }, uLights: { value: 1 }, uSunDim: { value: 1 },
      uCloudRot: { value: 0 }, uCloudOn: { value: def.clouds ? 1 : 0 }, uTexW: { value: 2048 },
      uSunDir: { value: this.sunDir }, uSunCol: { value: this.sunCol }, uRing: { value: new THREE.Vector4(def.rings?.inner ?? 0, def.rings?.outer ?? 0, 0, def.rings ? def.rings.density : 0) },
      uCursor: { value: this.cursor }, uCursorCol: { value: this.cursorCol }, uEvA: { value: this.evA }, uEvB: { value: this.evB }, uEvN: { value: 0 },
      uTidal: { value: this.tidal }, uFlash: { value: 0 },
    };
    this.surfMat = new THREE.ShaderMaterial({ vertexShader: SURF_VERT, fragmentShader: SURF_FRAG, uniforms: this.uniforms });
    this.surface = new THREE.Mesh(cubeSphere(seg), this.surfMat);
    this.surface.frustumCulled = false;
    this.spin.add(this.surface);

    if (def.clouds) {
      this.cloudU = {
        uExtra: { value: this.tex.extra }, uDamage: { value: this.damage.tex }, uHeat: { value: this.damage.heatTex }, uR: { value: this.R }, uAlt: { value: def.clouds.alt },
        uRot: { value: 0 }, uOpacity: { value: def.clouds.opacity }, uTime: { value: 0 }, uSunDir: { value: this.sunDir }, uSunCol: { value: this.sunCol },
        uTint: { value: new THREE.Color(def.id === 'venus' ? 0xf0d9a0 : 0xffffff) }, uStorm: { value: Array.from({ length: MAX_STORM }, () => new THREE.Vector4()) },
        uSunDim: { value: 1 }, uLightning: { value: 0 }, uTidal: { value: this.tidal },
      };
      this.clouds = new THREE.Mesh(cubeSphere(Math.max(48, seg >> 1)), new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, uniforms: this.cloudU, transparent: true, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      }));
      this.clouds.frustumCulled = false; this.clouds.renderOrder = 2;
      this.spin.add(this.clouds);
    }
    if (def.atmo) {
      this.atmoU = {
        uCenter: { value: new THREE.Vector3() }, uSunDir: { value: this.sunDir }, uBeta: { value: new THREE.Vector3(...def.atmo.beta) }, uDust: { value: new THREE.Vector3(1, 1, 1) },
        uR: { value: this.R }, uH: { value: def.atmo.height }, uIntensity: { value: def.atmo.intensity }, uMie: { value: def.atmo.mie }, uSteps: { value: 8 },
      };
      this.atmo = new THREE.Mesh(cubeSphere(48), new THREE.ShaderMaterial({
        vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, uniforms: this.atmoU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      this.atmo.frustumCulled = false; this.atmo.renderOrder = 3;
      this.root.add(this.atmo);
    }
    if (def.rings) {
      const r = def.rings;
      this.ringU = { uR: { value: this.R }, uIn: { value: r.inner }, uOut: { value: r.outer }, uDensity: { value: r.density }, uFade: { value: 1 },
        uCol: { value: new THREE.Color(...r.color) }, uSunDir: { value: this.sunDir }, uCenter: { value: new THREE.Vector3() }, uSunDim: { value: 1 } };
      const g = new THREE.RingGeometry(this.R * r.inner, this.R * r.outer, 256, 4);
      this.rings = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, uniforms: this.ringU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      this.rings.rotation.x = -Math.PI / 2; this.rings.renderOrder = 1; this.rings.frustumCulled = false;
      this.tilt.add(this.rings);
    }
    if (def.type === 2) {
      // korona gwiazdy
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
      const g = c.createRadialGradient(128, 128, 20, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,220,150,1)'); g.addColorStop(0.25, 'rgba(255,170,60,0.55)'); g.addColorStop(0.5, 'rgba(255,120,30,0.18)'); g.addColorStop(1, 'rgba(255,90,10,0)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.LinearSRGBColorSpace;
      this.corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(3, 2.2, 1.4) }));
      this.corona.scale.setScalar(this.R * 4.2); this.corona.renderOrder = -1;
      this.root.add(this.corona);
    }
    this.pieceU = { uAlbedo: { value: this.tex.albedo }, uExtra: { value: this.tex.extra }, uDamage: { value: this.damage.tex }, uSunDir: { value: this.sunDir }, uSunCol: { value: this.sunCol }, uGlow: { value: 1 }, uType: { value: this.type }, uTime: { value: 0 } };
    this.pieceMat = new THREE.ShaderMaterial({ vertexShader: PIECE_VERT, fragmentShader: PIECE_FRAG, uniforms: this.pieceU, side: THREE.DoubleSide });
  }

  get position() { return this.root.position; }

  // ---------- przekształcenia ----------
  worldToLocalDir(p, out = new THREE.Vector3()) {
    this.spin.updateMatrixWorld();
    out.copy(p).sub(this.root.position);
    const q = new THREE.Quaternion(); this.spin.getWorldQuaternion(q);
    return out.applyQuaternion(q.invert()).normalize();
  }
  localToWorld(d, r = 1, out = new THREE.Vector3()) {
    const q = new THREE.Quaternion(); this.spin.getWorldQuaternion(q);
    const dep = this.damage.sampleDepth(d) * this.uniforms.uDepthScale.value;
    return out.copy(d).multiplyScalar(this.R * (r - dep)).applyQuaternion(q).add(this.root.position);
  }
  normalWorld(d, out = new THREE.Vector3()) { const q = new THREE.Quaternion(); this.spin.getWorldQuaternion(q); return out.copy(d).applyQuaternion(q); }

  // przecięcie promienia ze sferą planety
  raycast(ray) {
    if (this.shattered) return null;
    const oc = ray.origin.clone().sub(this.root.position);
    const b = oc.dot(ray.direction), c = oc.lengthSq() - this.R * this.R * 1.0;
    const h = b * b - c; if (h < 0) return null;
    const t = -b - Math.sqrt(h); if (t < 0) return null;
    const point = ray.origin.clone().addScaledVector(ray.direction, t);
    return { t, point, local: this.worldToLocalDir(point), planet: this };
  }

  // ---------- zdarzenia wizualne w shaderze ----------
  addEvent(dir, time, type, radius, strength, speed = 0.5, dur = 6) {
    this.events.push({ dir: dir.clone(), time, type, radius, strength, speed, end: time + dur });
    if (this.events.length > MAX_EV) this.events.shift();
  }

  addDamage(v) { this.extraDamage += v; }

  update(dt, t, opts) {
    const u = this.uniforms;
    if (opts.autoRotate) this.spinAngle += this.def.rot * dt;
    this.spin.rotation.y = this.spinAngle;
    this.root.updateMatrixWorld(true);
    u.uTime.value = t;
    // zdarzenia
    this.events = this.events.filter(e => t < e.end);
    u.uEvN.value = this.events.length;
    this.events.forEach((e, i) => { this.evA[i].set(e.dir.x, e.dir.y, e.dir.z, e.time); this.evB[i].set(e.radius, e.type, e.strength, e.speed); });
    // stan
    const cap = this.type === 1 ? 6 : 2.4;
    this.integrity = Math.max(0, 1 - this.damage.removed / cap - this.extraDamage);
    this.lights = Math.max(0, Math.min(1, this.lights));
    u.uLights.value = this.lights;
    this.dust = Math.max(0, this.dust - dt * 0.004);
    this.sunDim = 1 - Math.min(0.65, this.dust * 0.8);
    u.uSunDim.value = this.sunDim;
    if (this.cloudU) {
      this.cloudRot += this.def.clouds.speed * dt; this.cloudU.uRot.value = this.cloudRot; u.uCloudRot.value = this.cloudRot;
      this.cloudU.uTime.value = t; this.cloudU.uSunDim.value = this.sunDim;
      this.storms = this.storms.filter(s => t < s.end);
      for (let i = 0; i < MAX_STORM; i++) {
        const s = this.storms[i], v = this.cloudU.uStorm.value[i];
        if (s) { const f = Math.min(1, (t - s.start) / 3) * Math.min(1, (s.end - t) / 3); v.set(s.dir.x, s.dir.y, s.dir.z, s.power * f); } else v.set(0, 0, 0, 0);
      }
      this.lightning = this.storms.length ? (Math.random() < 0.08 ? 1 : this.lightning * 0.7) : 0;
      this.cloudU.uLightning.value = this.lightning;
      this.cloudU.uOpacity.value = this.def.clouds.opacity * Math.max(0.15, this.atmoHealth) * (this.closeFade ?? 1);
    }
    if (this.atmoU) {
      this.atmoU.uCenter.value.copy(this.root.position);
      this.atmoU.uIntensity.value = this.def.atmo.intensity * this.atmoHealth * (0.08 + 0.92 * (this.closeFade ?? 1));
      const dd = Math.min(1, this.dust);
      this.atmoU.uDust.value.set(1 - dd * 0.1, 1 - dd * 0.4, 1 - dd * 0.75);
    }
    if (this.ringU) { this.ringU.uCenter.value.copy(this.root.position); this.ringU.uSunDim.value = 1; if (this.shattered) this.ringU.uFade.value = Math.max(0, this.ringU.uFade.value - dt * 0.15); }
    // gwiazda: zniszczenia powoli się zabliźniają
    if (this.type === 2 && !this.shattered) { this._healT = (this._healT || 0) + dt; if (this._healT > 0.25) { this._healStar(this._healT); this._healT = 0; } }
    this.damage.updateHeat(dt);
    if (this.pieces) this._updatePieces(dt, t, opts);
  }

  _healStar(dt) {
    const a = this.damage.data, k = Math.exp(-dt * 0.08);
    let any = false;
    for (let i = 0; i < a.length; i += 4) { if (a[i] > 1e-4 || a[i + 1] > 1e-4 || a[i + 2] > 1e-4) { a[i] *= k; a[i + 1] *= k; a[i + 2] *= k; any = true; } }
    if (any) { this.damage.removed *= k; this.damage.tex.needsUpdate = true; }
  }

  setVisible(v) { this.surface.visible = v; if (this.clouds) this.clouds.visible = v; if (this.atmo) this.atmo.visible = v; if (this.corona) this.corona.visible = v; }

  // ---------- rozpad planety ----------
  // mode: 'explode' | 'split' | 'tidal' ; opts: {count, power, plane(Vector3 world), target(Vector3 world), seed}
  shatter(mode = 'explode', opts = {}) {
    if (this.shattered) return [];
    this.shattered = true;
    this.setVisible(false);
    const count = opts.count ?? 48, power = opts.power ?? 1;
    const g = cubeSphere(opts.res ?? 22);
    const P = g.attributes.position.array, I = g.index.array;
    const q = new THREE.Quaternion(); this.spin.getWorldQuaternion(q);
    const qi = q.clone().invert();
    // ziarna
    const seeds = [];
    for (let i = 0; i < count; i++) {
      const y = 1 - (i + 0.5) / count * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996 + Math.random() * 0.6;
      seeds.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).add(new THREE.Vector3().randomDirection().multiplyScalar(0.25)).normalize());
    }
    // w trybie split: dwie połówki wzdłuż płaszczyzny
    const planeL = opts.plane ? opts.plane.clone().applyQuaternion(qi).normalize() : null;
    const groups = seeds.map(() => []);
    const cen = new THREE.Vector3();
    for (let t = 0; t < I.length; t += 3) {
      cen.set(0, 0, 0);
      for (let k = 0; k < 3; k++) cen.x += P[I[t + k] * 3], cen.y += P[I[t + k] * 3 + 1], cen.z += P[I[t + k] * 3 + 2];
      cen.normalize();
      let best = 0, bd = -2;
      for (let s = 0; s < seeds.length; s++) {
        if (planeL && Math.sign(seeds[s].dot(planeL)) !== Math.sign(cen.dot(planeL))) continue;
        const dd = seeds[s].dot(cen); if (dd > bd) { bd = dd; best = s; }
      }
      groups[best].push(t);
    }
    const dm = this.damage, ds = this.uniforms.uDepthScale.value, R = this.R;
    const pieces = [];
    const vtx = new THREE.Vector3();
    this.pieceGroup = new THREE.Group();
    this.root.parent.add(this.pieceGroup);
    const origin = this.root.position.clone();
    for (let s = 0; s < seeds.length; s++) {
      const tris = groups[s]; if (!tris.length) continue;
      const pos = [], dir = [], wall = [], depth = [];
      const edges = new Map();
      const radiusOf = (vi) => { vtx.set(P[vi * 3], P[vi * 3 + 1], P[vi * 3 + 2]); return 1 - Math.max(0, dm.sampleDepth(vtx)) * ds; };
      const center = new THREE.Vector3();
      for (const t of tris) for (let k = 0; k < 3; k++) { const vi = I[t + k]; center.x += P[vi * 3]; center.y += P[vi * 3 + 1]; center.z += P[vi * 3 + 2]; }
      center.normalize();
      const inner = center.clone().multiplyScalar(R * (0.08 + Math.random() * 0.28));
      if (planeL) inner.addScaledVector(planeL, -inner.dot(planeL) * 0.9);
      const push = (x, y, z, dx, dy, dz, w, de) => { pos.push(x, y, z); dir.push(dx, dy, dz); wall.push(w); depth.push(de); };
      for (const t of tris) {
        const ids = [I[t], I[t + 1], I[t + 2]];
        for (const vi of ids) { const rr = radiusOf(vi) * R; push(P[vi * 3] * rr, P[vi * 3 + 1] * rr, P[vi * 3 + 2] * rr, P[vi * 3], P[vi * 3 + 1], P[vi * 3 + 2], 0, 0); }
        for (let k = 0; k < 3; k++) { const a = ids[k], b = ids[(k + 1) % 3]; const key = a < b ? a + '_' + b : b + '_' + a; edges.set(key, edges.has(key) ? null : [a, b]); }
      }
      // ściany do wnętrza (krawędzie brzegowe)
      for (const e of edges.values()) {
        if (!e) continue;
        const [a, b] = e; const ra = radiusOf(a) * R, rb = radiusOf(b) * R;
        const A = [P[a * 3] * ra, P[a * 3 + 1] * ra, P[a * 3 + 2] * ra], B = [P[b * 3] * rb, P[b * 3 + 1] * rb, P[b * 3 + 2] * rb];
        // środek ściany – lekkie postrzępienie
        const mid = [(A[0] + B[0]) / 2 * 0.55 + inner.x * 0.45, (A[1] + B[1]) / 2 * 0.55 + inner.y * 0.45, (A[2] + B[2]) / 2 * 0.55 + inner.z * 0.45];
        const j = R * 0.04 * (Math.random() - 0.5); mid[0] += j; mid[1] += j; mid[2] -= j;
        push(B[0], B[1], B[2], 0, 0, 0, 1, 0); push(A[0], A[1], A[2], 0, 0, 0, 1, 0); push(mid[0], mid[1], mid[2], 0, 0, 0, 1, 0.55);
        push(B[0], B[1], B[2], 0, 0, 0, 1, 0); push(mid[0], mid[1], mid[2], 0, 0, 0, 1, 0.55); push(inner.x, inner.y, inner.z, 0, 0, 0, 1, 1);
        push(mid[0], mid[1], mid[2], 0, 0, 0, 1, 0.55); push(A[0], A[1], A[2], 0, 0, 0, 1, 0); push(inner.x, inner.y, inner.z, 0, 0, 0, 1, 1);
      }
      // środek masy (przybliżony) i przesunięcie do lokalnego układu odłamka
      const cm = center.clone().multiplyScalar(R * 0.55).lerp(inner, 0.4);
      for (let i = 0; i < pos.length; i += 3) { pos[i] -= cm.x; pos[i + 1] -= cm.y; pos[i + 2] -= cm.z; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
      geo.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 1));
      geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, this.pieceMat);
      mesh.quaternion.copy(q);
      const cmW = cm.clone().applyQuaternion(q);
      mesh.position.copy(origin).add(cmW);
      this.pieceGroup.add(mesh);
      const outDir = cmW.clone().normalize();
      const size = Math.cbrt(tris.length / I.length * 3) ;
      let v;
      if (mode === 'split' && opts.plane) {
        const side = Math.sign(outDir.dot(opts.plane)) || 1;
        v = opts.plane.clone().multiplyScalar(side * R * 0.35 * power).addScaledVector(outDir, R * 0.08 * power * Math.random());
      } else if (mode === 'tidal' && opts.target) {
        const toT = opts.target.clone().sub(origin).normalize();
        v = toT.multiplyScalar(R * (0.4 + 0.6 * Math.max(0, outDir.dot(toT))) * power).addScaledVector(outDir, R * 0.2 * power);
      } else {
        v = outDir.clone().multiplyScalar(R * (0.35 + Math.random() * 0.6) * power);
      }
      v.add(this.vel);
      pieces.push({ mesh, vel: v, ang: new THREE.Vector3().randomDirection().multiplyScalar((0.05 + Math.random() * 0.25) * power), mass: size * this.mass, alive: true, scale: 1, size: size * R });
    }
    this.pieces = pieces;
    this.shatterTime = performance.now();
    this.pieceU.uGlow.value = 1.0;
    return pieces;
  }

  _updatePieces(dt, t, opts) {
    const center = this.root.position;
    const qd = new THREE.Quaternion(), tmp = new THREE.Vector3();
    this.pieceU.uGlow.value = Math.max(0.15, this.pieceU.uGlow.value - dt * 0.04);
    this.pieceU.uTime.value = t;
    const grav = (opts.gravity ?? 1) * 0.04 * this.R;
    for (const p of this.pieces) {
      if (!p.alive) continue;
      const m = p.mesh;
      // słabe przyciąganie do środka masy (powolna re-akrecja) + źródła zewnętrzne
      tmp.copy(center).sub(m.position); const d2 = Math.max(tmp.lengthSq(), this.R * this.R);
      p.vel.addScaledVector(tmp.normalize(), grav * this.R * this.R / d2 * dt * 3);
      if (opts.attractors) for (const a of opts.attractors) {
        tmp.copy(a.pos).sub(m.position); const dd = tmp.length();
        if (dd < a.horizon) { p.alive = false; m.visible = false; a.onEat?.(p); continue; }
        p.vel.addScaledVector(tmp.normalize(), a.gm / Math.max(dd * dd, a.horizon * a.horizon) * dt);
        if (dd < a.horizon * 4) { const s = Math.max(0.05, dd / (a.horizon * 4)); m.scale.set(1, 1, 1).multiplyScalar(s); }
      }
      p.vel.multiplyScalar(1 - dt * 0.02);
      m.position.addScaledVector(p.vel, dt);
      qd.setFromAxisAngle(tmp.copy(p.ang).normalize(), p.ang.length() * dt);
      m.quaternion.premultiply(qd);
    }
  }

  clearPieces() {
    if (this.pieceGroup) { this.pieceGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.pieceGroup.parent?.remove(this.pieceGroup); }
    this.pieceGroup = null; this.pieces = null;
  }

  reset() {
    this.clearPieces();
    this.damage.clear();
    this.shattered = false; this.setVisible(true);
    this.integrity = 1; this.extraDamage = 0; this.atmoHealth = 1; this.dust = 0; this.lights = 1;
    this.events = []; this.storms = []; this.vel.set(0, 0, 0); this.tidal.w = 0;
    if (this.ringU) this.ringU.uFade.value = 1;
  }

  // stan skalarny do cofania
  scalarState() { return { extraDamage: this.extraDamage, atmoHealth: this.atmoHealth, dust: this.dust, lights: this.lights, shattered: this.shattered }; }
  applyScalar(s) {
    this.extraDamage = s.extraDamage; this.atmoHealth = s.atmoHealth; this.dust = s.dust; this.lights = s.lights;
    if (!s.shattered && this.shattered) { this.clearPieces(); this.shattered = false; this.setVisible(true); if (this.ringU) this.ringU.uFade.value = 1; }
  }

  dispose() {
    this.city?.dispose(); this.city = null;
    this.clearPieces();
    this.root.parent?.remove(this.root);
    this.root.traverse(o => { if (o.material) o.material.dispose?.(); });
    this.rings?.geometry.dispose();
    this.damage.tex.dispose(); this.damage.heatTex.dispose();
    this.tex.dispose?.();
  }
}
export { SURF_FRAG, SURF_VERT };
