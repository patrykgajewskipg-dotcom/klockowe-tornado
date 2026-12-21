// Proceduralne generowanie tekstur planet na GPU (raz, przy wyborze planety).
// Wynik: albedo (RGB) + wysokość (A)  oraz  extra: R światła miast, G woda, B chmury, A emisja.
import * as THREE from 'three';
import { NOISE, EQUI, EQUI_FRAG } from './glsl.js?v=20261221f';
import { CITIES } from './planetdefs.js?v=20261221f';
import { EARTH_MASK } from './assets.js?v=20261221f';


const FRAG = /* glsl */`
in vec2 vUv;
out vec4 outColor;
uniform int uKind; uniform int uPass; uniform float uSeed;
uniform sampler2D uMask; uniform vec2 uMaskTexel; uniform sampler2D uReal, uRealD, uRealC; uniform float uUseReal;
uniform vec3 uCities[${CITIES.length}];
uniform float uSea, uMount, uIce, uLava, uCloud;
uniform vec3 uColA, uColB, uColSea;
${NOISE}
${EQUI}
float box(float la,float lo,float a0,float a1,float o0,float o1,float s){
  return smoothstep(a0-s,a0+s,la)*(1.0-smoothstep(a1-s,a1+s,la))*smoothstep(o0-s,o0+s,lo)*(1.0-smoothstep(o1-s,o1+s,lo));
}
vec3 srgb(float r,float g,float b){return vec3(r,g,b);}
// krater w polu Worleya: zwraca wysokość (ujemna misa + wał)
float craterField(vec3 d,float sc,float dens,float seed){
  vec3 w=worley(d*sc+seed);
  float r=0.18+0.25*fract(w.z*7.13);
  float on=step(1.0-dens,fract(w.z*13.7));
  float x=w.x/r;
  float bowl=(x<1.0)?(x*x-1.0):0.0;
  float rim=exp(-pow((x-1.0)/0.25,2.0))*0.35;
  return on*(bowl*0.6+rim);
}
float cityLights(vec3 d){
  float core=0.0,spread=0.0;
  for(int i=0;i<${CITIES.length};i++){
    vec3 c=uCities[i]; float la=radians(c.x),lo=radians(c.y);
    vec3 cd=vec3(cos(la)*sin(lo),sin(la),cos(la)*cos(lo));
    float a2=2.0*(1.0-dot(d,cd));
    core+=c.z*exp(-a2/(0.00012));
    spread+=c.z*exp(-a2/(0.0028));
  }
  float towns=smoothstep(0.35,0.85,fbm(d*90.0,3)*0.5+0.5);
  float roads=smoothstep(0.92,1.0,1.0-abs(snoise(d*45.0)));
  return clamp(core*1.4+spread*(0.25+towns*0.9+roads*0.4),0.0,1.4);
}
void earth(vec3 d,out vec3 alb,out float h,out float lights,out float water,out float clouds,out float emis){
  vec2 uv=dirToUV(d);
  float la=degrees(asin(d.y)), lo=degrees(atan(d.x,d.z));
  float m=0.0; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) m+=texture(uMask,uv+vec2(i,j)*uMaskTexel).r; m/=9.0;
  float inl=0.0,coast=0.0;
  for(int k=0;k<12;k++){float a=float(k)*0.5236; vec2 o=vec2(cos(a),sin(a));
    inl+=texture(uMask,uv+o*0.018).r+texture(uMask,uv+o*0.036).r;
    coast+=texture(uMask,uv+o*0.006).r;}
  inl/=24.0; coast/=12.0;
  float n1=fbm(d*4.0,5), n2=fbm(d*22.0,4);
  // jakość lądu z drobnym szumem na wybrzeżu
  float land=smoothstep(0.35,0.65,m+n2*0.12*(1.0-abs(m-0.5)*2.0)*0.0+ (m>0.02&&m<0.98? n2*0.25:0.0));
  float mountM=0.25+0.9*(box(la,lo,26.0,40.0,70.0,102.0,3.0)+box(la,lo,-55.0,10.0,-80.0,-64.0,3.0)*0.9+box(la,lo,34.0,62.0,-128.0,-104.0,3.0)*0.7
     +box(la,lo,43.0,48.0,5.0,16.0,1.5)*0.6+box(la,lo,36.0,44.0,40.0,52.0,2.0)*0.5+box(la,lo,-8.0,15.0,32.0,42.0,3.0)*0.35+box(la,lo,60.0,72.0,5.0,20.0,2.0)*0.4);
  float rid=ridged(d*7.0,5);
  float hl=0.5+0.012+inl*0.08+rid*0.2*mountM+n1*0.03+n2*0.012;
  float ho=0.5-0.04-(1.0-coast)*0.15-(1.0-inl)*0.2+n1*0.03;
  h=mix(ho,hl,land);
  // biomy
  float alat=abs(la);
  float arid=0.25*exp(-pow((alat-24.0)/9.0,2.0));
  arid+=box(la,lo,14.0,33.0,-17.0,60.0,3.0)*0.95+box(la,lo,36.0,48.0,75.0,112.0,3.0)*0.8+box(la,lo,-33.0,-17.0,114.0,142.0,3.0)*0.85
       +box(la,lo,-29.0,-17.0,11.0,26.0,3.0)*0.6+box(la,lo,-28.0,-5.0,-76.0,-68.0,2.0)*0.6+box(la,lo,27.0,41.0,-119.0,-103.0,3.0)*0.55
       +box(la,lo,-50.0,-38.0,-72.0,-63.0,2.0)*0.45+box(la,lo,24.0,38.0,50.0,66.0,3.0)*0.7+box(la,lo,23.0,31.0,68.0,76.0,2.0)*0.5
       +box(la,lo,40.0,52.0,48.0,75.0,3.0)*0.45+box(la,lo,4.0,12.0,40.0,51.0,2.0)*0.35;
  float wet=box(la,lo,-16.0,6.0,-79.0,-45.0,3.0)+box(la,lo,-8.0,6.0,8.0,31.0,3.0)+box(la,lo,-10.0,22.0,94.0,150.0,3.0)*0.8
       +box(la,lo,8.0,25.0,74.0,92.0,3.0)*0.4+box(la,lo,-25.0,-12.0,-55.0,-40.0,3.0)*0.4;
  arid=clamp(arid-wet*0.8+n1*0.2,0.0,1.0);
  float boreal=smoothstep(47.0,55.0,la)*(1.0-smoothstep(64.0,70.0,la));
  float tundra=smoothstep(63.0,71.0,alat);
  float ice=box(la,lo,59.5,85.0,-74.0,-11.0,1.5)*smoothstep(0.3,0.7,inl+0.2)+smoothstep(-63.0,-66.0,la)+smoothstep(80.0,83.0,la);
  vec3 temp=srgb(0.20,0.31,0.11), forest=srgb(0.08,0.19,0.07), jungle=srgb(0.05,0.21,0.06), steppe=srgb(0.46,0.43,0.26);
  vec3 desert=mix(srgb(0.84,0.68,0.45),srgb(0.74,0.45,0.25),box(la,lo,-33.0,-17.0,114.0,142.0,3.0)+box(la,lo,14.0,30.0,-10.0,10.0,4.0)*0.4);
  vec3 tund=srgb(0.42,0.40,0.34), rock=srgb(0.36,0.31,0.27), snow=srgb(0.93,0.95,0.98);
  vec3 c=mix(temp,forest,smoothstep(-0.1,0.4,n2)*0.6+boreal*0.7);
  c=mix(c,jungle,clamp(wet,0.0,1.0)*0.85);
  c=mix(c,steppe,smoothstep(0.15,0.45,arid));
  c=mix(c,desert,smoothstep(0.45,0.8,arid));
  c=mix(c,tund,tundra);
  c=mix(c,rock,smoothstep(0.6,0.72,hl)*0.7);
  c=mix(c,snow,smoothstep(0.7,0.78,hl+max(alat-30.0,0.0)*0.002));
  c*=0.85+0.3*(n2*0.5+0.5);
  c=mix(c,snow,clamp(ice,0.0,1.0));
  // ocean
  float shallow=smoothstep(0.25,0.7,coast)*0.8+smoothstep(0.3,0.6,inl)*0.2;
  vec3 oc=mix(srgb(0.012,0.05,0.14),srgb(0.03,0.20,0.27),shallow);
  float seaIce=smoothstep(72.0,80.0,la+n1*6.0)+smoothstep(-65.0,-70.0,la+n1*4.0);
  oc=mix(oc,srgb(0.86,0.9,0.95),clamp(seaIce,0.0,1.0));
  alb=mix(oc,c,land);
  water=(1.0-land)*(1.0-clamp(seaIce,0.0,1.0));
  lights=land*(1.0-clamp(ice,0.0,1.0))*cityLights(d)*(1.0-smoothstep(0.5,0.9,arid)*0.6);
  // chmury
  vec3 q=d*2.2+vec3(fbm(d*3.0,4),fbm(d*3.0+5.2,4),fbm(d*3.0+9.1,4))*0.9;
  float cn=fbm(q*1.6,6)*0.5+0.5;
  float band=0.35*exp(-pow((la-6.0)/7.0,2.0))+0.3*exp(-pow((alat-55.0)/12.0,2.0))-0.25*exp(-pow((alat-25.0)/8.0,2.0))+0.1;
  float wisp=ridged(d*9.0+q,4);
  clouds=smoothstep(0.55,0.85,cn+band*0.5+wisp*0.12-0.08);
  emis=0.0;
  if(uUseReal>0.5){
    // prawdziwa Ziemia (NASA Blue Marble, mapa wysokości, woda, światła nocne)
    vec4 R4=texture(uReal,uv); vec4 D4=texture(uRealD,uv);
    float wr=smoothstep(0.35,0.65,D4.g);
    float el=max(D4.b-0.095,0.0)/0.905;
    float hlr=0.512+el*0.26+n2*0.004;
    float hor=0.5-0.04-(1.0-coast)*0.15-(1.0-inl)*0.2+n1*0.02;
    h=mix(hlr,min(hor,0.495),wr);
    vec3 rc=R4.rgb;
    alb=rc;
    float iceR=smoothstep(0.62,0.8,min(rc.r,min(rc.g,rc.b)))*(1.0-wr);
    water=wr*(1.0-smoothstep(0.55,0.75,min(rc.r,min(rc.g,rc.b))));
    lights=pow(D4.r,1.8)*1.05*(1.0-wr)*(1.0-iceR);
    // prawdziwe chmury (NASA), przerzedzone, żeby było widać lądy
    float rcl=texture(uRealC,uv).r;
    clouds=smoothstep(0.18,0.85,rcl)*0.85;
    // ocean: głęboki granat jak na zdjęciach satelitarnych
    alb=mix(alb,alb*vec3(0.45,0.32,0.42),wr);
  }
}
void moonLike(vec3 d,float seed,out vec3 alb,out float h){
  float n=fbm(d*3.0+seed,5);
  float mare=smoothstep(0.05,0.25,fbm(d*1.6+seed*2.0,4)+d.z*0.15);
  float cr=craterField(d,4.0,0.5,seed)*0.5+craterField(d,9.0,0.6,seed+3.0)*0.3+craterField(d,20.0,0.7,seed+7.0)*0.18+craterField(d,45.0,0.8,seed+11.0)*0.08+craterField(d,90.0,0.9,seed+17.0)*0.04;
  h=0.5+cr*0.35+n*0.06-mare*0.06;
  vec3 hi=srgb(0.56,0.55,0.53), lo=srgb(0.24,0.235,0.23);
  alb=mix(hi,lo,mare*0.85)*(0.85+0.25*(fbm(d*30.0,3)*0.5+0.5));
  alb*=0.9+cr*0.4;
}
void gas(vec3 d,int k,out vec3 alb){
  float lat=asin(d.y);
  float tw=fbm(vec3(d.x*2.5,d.y*14.0,d.z*2.5)+uSeed,5);
  float tw2=fbm(vec3(d.x*8.0,d.y*30.0,d.z*8.0)+tw*1.5,4);
  float L=lat+tw*0.05+tw2*0.015;
  if(k==4){
    float b=sin(L*18.0)*0.5+0.5; float b2=sin(L*41.0+1.3)*0.5+0.5;
    vec3 zone=srgb(0.93,0.87,0.76), belt=srgb(0.66,0.43,0.29), dark=srgb(0.45,0.30,0.22);
    alb=mix(belt,zone,smoothstep(0.35,0.65,b));
    alb=mix(alb,dark,smoothstep(0.7,1.0,b2)*0.35);
    alb=mix(alb,srgb(0.62,0.64,0.68),smoothstep(0.9,1.3,abs(lat)));
    // Wielka Czerwona Plama
    float la=degrees(lat), lo=degrees(atan(d.x,d.z));
    vec2 e=vec2((lo-20.0)/13.0,(la+22.0)/6.0); float r=length(e);
    float sw=fbm(vec3(e*2.0,uSeed)+vec3(0.0,0.0,r*3.0),4);
    alb=mix(alb,srgb(0.76,0.36,0.22)*(0.85+0.3*sw),smoothstep(1.1,0.6,r));
    alb=mix(alb,srgb(0.95,0.9,0.85),smoothstep(0.92,1.0,worley(d*14.0).y-worley(d*14.0).x+0.8)*0.0);
    float ov=smoothstep(0.08,0.02,worley(vec3(d.x*12.0,d.y*30.0,d.z*12.0)).x)*step(0.8,fract(worley(vec3(d.x*12.0,d.y*30.0,d.z*12.0)).z*9.0));
    alb=mix(alb,srgb(0.97,0.95,0.92),ov*0.8);
  } else if(k==5){
    float b=sin(L*16.0)*0.5+0.5; float b2=sin(L*47.0)*0.5+0.5;
    alb=mix(srgb(0.80,0.68,0.47),srgb(0.94,0.87,0.68),smoothstep(0.3,0.7,b));
    alb*=0.92+0.12*b2;
    alb=mix(alb,srgb(0.55,0.62,0.68),smoothstep(1.1,1.4,abs(lat)));
  } else if(k==6){
    float b=sin(L*10.0)*0.5+0.5;
    alb=mix(srgb(0.58,0.86,0.89),srgb(0.68,0.92,0.93),b*0.4)*(0.97+0.05*tw2);
  } else if(k==7){
    float b=sin(L*12.0)*0.5+0.5;
    alb=mix(srgb(0.13,0.26,0.78),srgb(0.22,0.38,0.88),b);
    float la=degrees(lat), lo=degrees(atan(d.x,d.z));
    vec2 e=vec2((lo-40.0)/12.0,(la+20.0)/6.0);
    alb=mix(alb,srgb(0.06,0.11,0.38),smoothstep(1.0,0.5,length(e)));
    float st=smoothstep(0.75,0.95,ridged(vec3(d.x*4.0,d.y*24.0,d.z*4.0)+tw,3));
    alb=mix(alb,srgb(0.9,0.93,1.0),st*0.7);
  } else { // własny gazowy
    float b=sin(L*(10.0+uMount*20.0))*0.5+0.5;
    alb=mix(uColA,uColB,smoothstep(0.3,0.7,b))*(0.9+0.15*tw2);
  }
}
void surface(vec3 d,out vec3 alb,out float h,out float lights,out float water,out float clouds,out float emis){
  lights=0.0; water=0.0; clouds=0.0; emis=0.0; h=0.5; alb=vec3(0.5);
  float la=degrees(asin(d.y)), lo=degrees(atan(d.x,d.z));
  if(uKind==0){ earth(d,alb,h,lights,water,clouds,emis); return; }
  if(uKind==1){ moonLike(d,0.0,alb,h); return; }
  if(uKind==2){ // Mars
    moonLike(d,4.0,alb,h);
    float n=fbm(d*3.0+2.0,5), n2=fbm(d*16.0,4);
    vec3 base=mix(srgb(0.70,0.33,0.16),srgb(0.42,0.20,0.11),smoothstep(0.0,0.35,n));
    base=mix(base,srgb(0.80,0.52,0.32),smoothstep(0.2,0.6,n2)*0.3);
    float hm=h;
    float tharsis=exp(-pow(length(vec2((lo+110.0)/30.0,(la-5.0)/25.0)),2.0));
    float olymp=exp(-pow(length(vec2((lo+134.0)/5.0,(la-18.0)/5.0)),2.0));
    float hellas=exp(-pow(length(vec2((lo-70.0)/18.0,(la+42.0)/14.0)),2.0));
    float valles=exp(-pow((la+7.0+sin(lo*0.08)*2.0)/1.6,2.0))*box(la,lo,-20.0,5.0,-100.0,-40.0,4.0);
    h=0.45+ (hm-0.5)*0.6 + tharsis*0.15 + olymp*0.4 - hellas*0.25 - valles*0.22 + n*0.05;
    alb=base*(0.85+0.3*(hm-0.5)*2.0);
    alb=mix(alb,srgb(0.35,0.17,0.10),valles*0.6);
    float cap=smoothstep(76.0,82.0,abs(la)+n2*5.0);
    alb=mix(alb,srgb(0.93,0.92,0.9),cap);
    return; }
  if(uKind==3){ // Wenus
    float n=fbm(d*3.0+5.0,6), r=ridged(d*8.0,4);
    h=0.5+n*0.1+r*0.08;
    alb=mix(srgb(0.45,0.30,0.18),srgb(0.65,0.45,0.25),smoothstep(-0.2,0.4,n));
    vec3 q=vec3(d.x*1.5,d.y*5.0,d.z*1.5); float cn=fbm(q+fbm(d*2.5,4)*1.5,6)*0.5+0.5;
    clouds=0.75+0.25*cn;
    return; }
  if(uKind>=4&&uKind<=7){ gas(d,uKind,alb); h=0.5; return; }
  if(uKind==8){ // Słońce
    vec3 w=worley(d*90.0); float gran=smoothstep(0.0,0.5,w.y-w.x);
    float n=fbm(d*6.0,4);
    float spots=smoothstep(0.62,0.72,fbm(d*5.0+3.3,4)*0.5+0.5)*smoothstep(35.0,10.0,abs(la));
    alb=mix(srgb(1.0,0.55,0.12),srgb(1.0,0.86,0.5),gran*0.7+n*0.15);
    alb=mix(alb,srgb(0.25,0.08,0.02),spots*0.85);
    emis=1.0; h=0.5; return; }
  if(uKind==9){ // Pyros
    float n=fbm(d*3.0+1.0,5), r=ridged(d*6.0+n,5), cr=craterField(d,10.0,0.4,2.0);
    h=0.5+n*0.12+cr*0.08;
    float riv=smoothstep(0.82,0.97,ridged(d*4.0+vec3(n),4));
    float sea=smoothstep(-0.05,-0.25,n);
    alb=mix(srgb(0.09,0.07,0.065),srgb(0.17,0.12,0.10),r);
    emis=clamp(riv+sea,0.0,1.0);
    alb=mix(alb,srgb(1.0,0.38,0.06),emis);
    h-=emis*0.04; return; }
  if(uKind==10||uKind==12||uKind==20){ // ocean / toksyczna / własna
    float sea= uKind==10?0.62:(uKind==12?0.48:uSea);
    float n=fbm(d*2.2+uSeed,6)*0.5+0.5, n2=fbm(d*18.0+uSeed,4);
    float mnt= uKind==20? uMount : (uKind==10?0.4:0.7);
    float rid=ridged(d*6.0+uSeed,5);
    h=n+rid*0.15*mnt+n2*0.02;
    float land=smoothstep(sea-0.005,sea+0.005,h);
    float alt=clamp((h-sea)/(1.0-sea+0.001),0.0,1.0);
    float alat=abs(la);
    vec3 lowC,highC,seaC,shC;
    if(uKind==10){lowC=srgb(0.14,0.40,0.12);highC=srgb(0.36,0.34,0.28);seaC=srgb(0.01,0.07,0.18);shC=srgb(0.05,0.45,0.48);}
    else if(uKind==12){lowC=srgb(0.18,0.55,0.12);highC=srgb(0.48,0.22,0.52);seaC=srgb(0.10,0.04,0.18);shC=srgb(0.55,0.62,0.10);}
    else {lowC=uColA;highC=uColB;seaC=uColSea*0.35;shC=uColSea;}
    vec3 lc=mix(lowC,highC,smoothstep(0.1,0.6,alt+n2*0.1));
    if(uKind==10) lc=mix(srgb(0.85,0.8,0.62),lc,smoothstep(0.0,0.04,alt));
    lc=mix(lc,srgb(0.92,0.94,0.97),smoothstep(0.75,0.9,alt)*(uKind==20?uIce:1.0));
    float coastF=smoothstep(sea-0.08,sea,h);
    vec3 oc=mix(seaC,shC,coastF*0.8);
    float ice= uKind==20? uIce : (uKind==10?0.5:0.2);
    float polar=smoothstep(90.0-ice*35.0,92.0-ice*30.0,alat+n2*6.0);
    alb=mix(oc,lc,land);
    alb=mix(alb,srgb(0.9,0.93,0.97),polar);
    water=(1.0-land)*(1.0-polar);
    float lava= uKind==20? uLava:0.0;
    float riv=smoothstep(0.86,0.98,ridged(d*5.0+uSeed,4))*lava*land;
    emis=riv; alb=mix(alb,srgb(1.0,0.4,0.08),riv);
    vec3 q=d*2.5+vec3(fbm(d*3.0+uSeed,4),fbm(d*3.0+5.2,4),fbm(d*3.0+9.1,4));
    clouds=smoothstep(0.45,0.8,fbm(q,6)*0.5+0.5+ (uKind==20?uCloud*0.3-0.1:0.05));
    if(uKind==12) clouds*=0.8;
    h=uKind==20?h:h; return; }
  if(uKind==11){ // Kryos
    float n=fbm(d*3.0,5);
    float lines=smoothstep(0.9,0.99,ridged(d*3.5,3))+smoothstep(0.93,0.995,ridged(d*7.0+3.0,3))*0.7;
    float cr=craterField(d,8.0,0.3,5.0);
    h=0.5+n*0.05+cr*0.05-lines*0.03;
    alb=mix(srgb(0.86,0.92,0.98),srgb(0.62,0.78,0.92),smoothstep(-0.2,0.4,n));
    alb=mix(alb,srgb(0.55,0.32,0.22),lines*0.7);
    return; }
  if(uKind==13){ // Aurum
    float n=fbm(d*2.5+7.0,5);
    float can=smoothstep(0.75,0.98,ridged(d*3.0+n*0.5,5));
    float t=n*0.5+0.5; t=floor(t*7.0)/7.0+smoothstep(0.0,1.0,fract((n*0.5+0.5)*7.0))/7.0;
    h=0.42+t*0.25-can*0.25;
    float dunes=sin(dot(d,vec3(40.0,8.0,30.0))+fbm(d*10.0,3)*4.0)*0.5+0.5;
    alb=mix(srgb(0.86,0.62,0.32),srgb(0.62,0.33,0.16),t);
    alb=mix(alb,srgb(0.34,0.17,0.09),can);
    alb*=0.9+0.12*dunes;
    alb=mix(alb,srgb(0.95,0.93,0.9),smoothstep(80.0,86.0,abs(la)));
    return; }
  if(uKind==21){ gas(d,21,alb); h=0.5; return; }
}
void main(){
  vec3 d=uvToDir(vUv);
  vec3 alb; float h,lights,water,clouds,emis;
  surface(d,alb,h,lights,water,clouds,emis);
  if(uPass==0) outColor=vec4(clamp(alb,0.0,1.0),clamp(h,0.0,1.0));
  else outColor=vec4(clamp(lights,0.0,1.0),water,clamp(clouds,0.0,1.0),clamp(emis,0.0,1.0));
}`;

// prawdziwe tekstury Ziemi (wczytywane z folderu earth/)
export const realTex = { c: null, d: null, cl: null, failed: false };
let realPromise = null;
export function loadRealEarth() {
  if (realPromise) return realPromise;
  const one = (src) => new Promise((res) => { const img = new Image(); img.onload = () => { realTex.imgs = realTex.imgs || {}; realTex.imgs[src.split('/').pop().split('?')[0]] = img; const t = new THREE.Texture(img); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; res(t); }; img.onerror = () => res(null); img.src = src; });
  const V = '?v=2';
  let got = 0; const tick = (p) => p.then((v) => { got++; window.setLoad?.(0.3 + got * 0.17, 'Wczytywanie map Ziemi (NASA) ' + got + '/3…'); return v; });
  realPromise = Promise.all([tick(one('earth/kolor.jpg' + V)), tick(one('earth/dane.jpg' + V)), tick(one('earth/chmury.jpg' + V))]).then(([c, d, cl]) => { realTex.c = c; realTex.d = d; realTex.cl = cl; realTex.failed = !(c && d); if (realTex.failed) console.warn('Nie wczytano map Ziemi'); return c && d; });
  return realPromise;
}
let maskTex = null, maskPromise = null;
export function loadEarthMask() {
  if (maskPromise) return maskPromise;
  maskPromise = new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      maskTex = new THREE.Texture(img);
      maskTex.wrapS = THREE.RepeatWrapping; maskTex.wrapT = THREE.ClampToEdgeWrapping;
      maskTex.minFilter = maskTex.magFilter = THREE.LinearFilter; maskTex.generateMipmaps = false;
      maskTex.flipY = false; maskTex.needsUpdate = true; res(maskTex);
    };
    img.onerror = () => { res(null); };
    img.src = EARTH_MASK;
  });
  return maskPromise;
}

export class Baker {
  constructor(renderer) {
    this.renderer = renderer;
    const cities = CITIES.map(c => new THREE.Vector3(c[0], c[1], c[2]));
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: FRAG,
      uniforms: {
        uKind: { value: 0 }, uPass: { value: 0 }, uSeed: { value: 0 }, uMask: { value: null }, uReal: { value: null }, uRealD: { value: null }, uRealC: { value: null }, uUseReal: { value: 0 }, uMaskTexel: { value: new THREE.Vector2(1 / 2048, 1 / 1024) },
        uCities: { value: cities }, uSea: { value: 0.5 }, uMount: { value: 0.5 }, uIce: { value: 0.3 }, uLava: { value: 0 }, uCloud: { value: 0.5 },
        uColA: { value: new THREE.Color() }, uColB: { value: new THREE.Color() }, uColSea: { value: new THREE.Color() },
      }, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  setParams(def) {
    const u = this.mat.uniforms;
    u.uKind.value = def.kind; u.uSea.value = def.sea ?? 0.5;
    const c = def.custom;
    if (c) {
      u.uSeed.value = c.seed; u.uMount.value = c.mount; u.uIce.value = c.ice; u.uLava.value = c.lava; u.uCloud.value = c.clouds;
      u.uColA.value.setRGB(...hslArr(c.landHue, 0.45, 0.32)); u.uColB.value.setRGB(...hslArr((c.landHue + 0.08) % 1, 0.3, 0.55));
      u.uColSea.value.setRGB(...hslArr(c.seaHue, 0.7, 0.35));
    } else { u.uSeed.value = def.kind * 1.7; }
    u.uMask.value = maskTex;
    const isE = def.id === 'earth'; // mapy Ziemi 4096 px wiążemy tylko dla Ziemi – inne planety nie zajmują nimi pamięci karty
    u.uUseReal.value = (isE && realTex.c && realTex.d) ? 1 : 0; u.uReal.value = isE ? realTex.c : null; u.uRealD.value = isE ? realTex.d : null; u.uRealC.value = isE ? (realTex.cl || realTex.d) : null;
  }

  // Generuje parę tekstur; dzieli rysowanie na pasy, aby nie przekroczyć limitu czasu GPU.
  bake(def, W = 2048, H = 1024) {
    const r = this.renderer;
    const mk = (mips) => {
      const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
      rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.wrapT = THREE.ClampToEdgeWrapping; rt.texture.anisotropy = 4;
      return rt;
    };
    const albedo = mk(true), extra = mk(true);
    this.setParams(def);
    const prevRT = r.getRenderTarget(); const prevAuto = r.autoClear;
    r.autoClear = false;
    const strips = 8;
    for (const [pass, rt] of [[0, albedo], [1, extra]]) {
      this.mat.uniforms.uPass.value = pass;
      r.setRenderTarget(rt);
      for (let s = 0; s < strips; s++) {
        rt.scissorTest = true;
        rt.scissor.set(0, Math.floor(s * H / strips), W, Math.ceil(H / strips));
        rt.viewport.set(0, 0, W, H);
        r.setRenderTarget(rt);
        r.render(this.scene, this.cam);
      }
      rt.scissorTest = false;
    }
    r.setRenderTarget(prevRT); r.autoClear = prevAuto;
    // odczyt na CPU (raz, na żądanie) – potrzebny do rozstawiania budynków przy zbliżeniu
    let cpu = null;
    const readCPU = () => {
      if (cpu) return cpu;
      const a = new Uint8Array(W * H * 4), x = new Uint8Array(W * H * 4);
      try { r.readRenderTargetPixels(albedo, 0, 0, W, H, a); r.readRenderTargetPixels(extra, 0, 0, W, H, x); } catch (e) { return null; }
      return (cpu = { W, H, alb: a, ext: x });
    };
    return { albedo: albedo.texture, extra: extra.texture, readCPU, dispose() { albedo.dispose(); extra.dispose(); } };
  }
}
function hslArr(h, s, l) {
  const k = n => (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

// Tekstury Ziemi zbudowane na procesorze wprost z map NASA – bez wypiekania w shaderze.
// Działa niezależnie od karty graficznej (na Xbox wypiekanie dawało białą/jednolitą planetę).
export function cpuEarthTextures(W = 2048, H = 1024) {
  const I = realTex.imgs || {};
  const kol = I['kolor.jpg'], dan = I['dane.jpg'], chm = I['chmury.jpg'];
  if (!kol || !dan) return null;
  const px = (img) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };
  const K = px(kol), D = px(dan), C = chm ? px(chm) : null;
  const A = new Uint8Array(W * H * 4), X = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    const w = Math.min(1, Math.max(0, (D[o + 1] / 255 - 0.35) / 0.3));
    const el = Math.max(D[o + 2] / 255 - 0.095, 0) / 0.905;
    const hl = 0.512 + el * 0.26, ho = 0.44;
    const h = hl * (1 - w) + ho * w;
    // ocean: głęboki granat jak na zdjęciach satelitarnych
    A[o] = K[o] * (1 - w * 0.55); A[o + 1] = K[o + 1] * (1 - w * 0.68); A[o + 2] = K[o + 2] * (1 - w * 0.58); A[o + 3] = Math.round(h * 255);
    const mn = Math.min(K[o], K[o + 1], K[o + 2]) / 255;
    const ice = Math.min(1, Math.max(0, (mn - 0.62) / 0.18)) * (1 - w);
    X[o] = Math.round(Math.pow(D[o] / 255, 1.8) * 1.05 * (1 - w) * (1 - ice) * 255);
    X[o + 1] = Math.round(w * (1 - Math.min(1, Math.max(0, (mn - 0.55) / 0.2))) * 255);
    X[o + 2] = C ? Math.round(Math.min(1, Math.max(0, (C[o] / 255 - 0.18) / 0.67)) * 0.85 * 255) : 0;
    X[o + 3] = 0;
  }
  const mk = (data) => { const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; return t; };
  const albedo = mk(A), extra = mk(X);
  return { albedo, extra, cpuBuilt: true, readCPU: () => ({ W, H, alb: A, ext: X }), dispose() { albedo.dispose(); extra.dispose(); } };
}
