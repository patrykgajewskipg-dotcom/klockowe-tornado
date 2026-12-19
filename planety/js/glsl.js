// Wspólne fragmenty GLSL: szum, mapowanie równoprostokątne, pomocnicze funkcje.
export const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p,int oct){float a=0.5,s=0.0;for(int i=0;i<10;i++){if(i>=oct)break;s+=a*snoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}
float ridged(vec3 p,int oct){float a=0.5,s=0.0,w=1.0;for(int i=0;i<10;i++){if(i>=oct)break;float n=1.0-abs(snoise(p));n*=n;n*=w;w=clamp(n*1.6,0.0,1.0);s+=a*n;p=p*2.1+vec3(3.3,1.1,7.7);a*=0.5;}return s;}
vec3 hash33(vec3 p){p=fract(p*vec3(0.1031,0.1030,0.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float hash13(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
// komórkowy (Worley): x = najbliższa odległość, y = druga, z = hash komórki
vec3 worley(vec3 p){vec3 ip=floor(p),fp=fract(p);float d1=8.0,d2=8.0,id=0.0;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 o=vec3(x,y,z);vec3 h=hash33(ip+o);vec3 r=o+h-fp;float d=dot(r,r);
    if(d<d1){d2=d1;d1=d;id=h.x;}else if(d<d2){d2=d;}}
  return vec3(sqrt(d1),sqrt(d2),id);}
`;

export const EQUI = /* glsl */`
const float PI=3.14159265359;
vec2 dirToUV(vec3 d){return vec2(atan(d.x,d.z)/(2.0*PI)+0.5,0.5-asin(clamp(d.y,-1.0,1.0))/PI);}
vec3 uvToDir(vec2 uv){float lon=(uv.x-0.5)*2.0*PI;float lat=(0.5-uv.y)*PI;return vec3(cos(lat)*sin(lon),sin(lat),cos(lat)*cos(lon));}
`;
export const EQUI_FRAG = /* glsl */`
// próbkowanie bez szwu na południku 180 (wybór gradientu z mniejszą pochodną)
vec4 sampleEq(sampler2D t,vec3 d){
  vec2 uv=dirToUV(d);
  vec2 uv2=vec2(fract(uv.x+0.5),uv.y);
  vec2 dx1=dFdx(uv),dy1=dFdy(uv),dx2=dFdx(uv2),dy2=dFdy(uv2);
  if(abs(dx2.x)+abs(dy2.x)<abs(dx1.x)+abs(dy1.x)){dx1.x=dx2.x;dy1.x=dy2.x;}
  return textureGrad(t,uv,dx1,dy1);
}
`;

export const TONEMAP = /* glsl */`
vec3 aces(vec3 x){const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14;return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0);}
`;
