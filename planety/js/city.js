// Zbliżenie do powierzchni: szczegółowy fragment terenu pod kamerą (ulice, pola)
// i budynki 3D w miastach – rozstawiane z mapy świateł miast, znikają w miejscach zniszczeń.
import * as THREE from 'three';
import { SURF_FRAG } from './planet.js?v=20261221c';
import { EQUI } from './glsl.js?v=20261221c';
import { SatLayer, SAT_GLSL } from './sat.js?v=20261221c';
import { realTex } from './bake.js?v=20261221c';

const RM = 6371000;          // promień Ziemi w metrach (1 jednostka = promień planety)
const CELL = 160;            // kwartał miejski w metrach
const EXAG = 1.6;            // przewyższenie wysokości budynków (lepiej widać z góry)
const MAXB = 22000;          // maks. liczba budynków naraz
export const CITY_ALT = 0.0045; // poniżej tej wysokości (× promień) pojawiają się budynki

const PATCH_VERT = /* glsl */`
uniform sampler2D uAlbedo, uDamage; uniform float uR, uHScale, uSea, uDepthScale;
uniform vec3 uC, uE1, uE2; uniform float uExt;
varying vec3 vDir; varying vec3 vWorld; varying float vEdge;
${EQUI}
void main(){
  vec2 q=position.xy; vec2 s=sign(q)*pow(abs(q),vec2(1.9));
  vec3 d=normalize(uC+(uE1*s.x+uE2*s.y)*uExt);
  vec2 uv=dirToUV(d);
  float h=textureLod(uAlbedo,uv,0.0).a; float dm=textureLod(uDamage,uv,0.0).r;
  float r=1.0+max(h-uSea,0.0)*uHScale-dm*uDepthScale;
  vEdge=1.0-smoothstep(0.55,1.0,max(abs(q.x),abs(q.y)));
  vDir=d; vec4 w=modelMatrix*vec4(d*r*uR,1.0); vWorld=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const CITY_FN = /* glsl */`
varying float vEdge; uniform float uDetail;
float gStreet=0.0, gUrb=0.0;
vec3 cityDetail(vec3 alb, vec3 d, vec4 X, vec4 D){
  float k=uDetail*vEdge*(1.0-gSat); if(k<=0.001) return alb;
  float lat=asin(clamp(d.y,-1.0,1.0)), lon=atan(d.x,d.z);
  vec2 g=vec2(lon*cos(lat), lat)*${(RM / CELL).toFixed(3)};
  float aa=1.0-smoothstep(0.06,0.22,max(fwidth(g.x),fwidth(g.y)));
  vec2 f=fract(g); vec2 e=min(f,1.0-f); float m=min(e.x,e.y);
  float avenue=step(4.5,mod(floor(g.x),5.0))+step(4.5,mod(floor(g.y),5.0));
  float st=(1.0-smoothstep(0.07,0.1+0.04*min(avenue,1.0),m))*aa;
  float n=snoise(d*${(RM / 900).toFixed(1)})*0.5+0.5, n2=snoise(d*${(RM / 180).toFixed(1)});
  float urb=smoothstep(0.07,0.45,X.r+(n-0.5)*0.15)*(1.0-smoothstep(0.3,0.6,X.g));
  gUrb=urb*k; gStreet=st*urb*k*aa;
  vec3 concrete=mix(vec3(0.22,0.215,0.2),vec3(0.3,0.27,0.23),n)*(0.9+0.15*n2);
  vec3 park=vec3(0.07,0.13,0.05);
  float green=smoothstep(0.62,0.75,snoise(d*${(RM / 700).toFixed(1)})*0.5+0.5);
  vec3 block=mix(concrete,park,green*0.8);
  vec3 u=mix(block,vec3(0.045,0.045,0.05),st);
  // poza miastem: pola i lasy w drobnej skali
  float land=1.0-smoothstep(0.3,0.6,X.g);
  float fieldId=fract(sin(dot(floor(g*0.45),vec2(12.99,78.23)))*43758.5);
  vec3 rural=alb*(0.82+0.3*fieldId)*(0.92+0.12*n2);
  rural=mix(rural,rural*vec3(1.08,1.04,0.8),step(0.7,fieldId)*0.5);
  vec3 o=mix(alb,rural,land*k*0.9);
  return mix(o,u,urb*k);
}
`;

function buildPatchFrag() {
  let f = SURF_FRAG;
  f = f.replace('vec3 blackbody(', SAT_GLSL + CITY_FN + '\nvec3 blackbody(');
  f = f.replace('vec3 alb=pow(A.rgb,vec3(2.2));', 'vec3 alb=pow(A.rgb,vec3(2.2)); alb=satDetail(alb,d,uv); alb=cityDetail(alb,d,X,D);');
  f = f.replace('col+=vec3(1.0,0.7,0.36)*li*1.8;', 'col+=vec3(1.0,0.7,0.36)*li*1.8*(1.0-gUrb*0.6); col+=vec3(1.0,0.62,0.28)*gStreet*night*uLights*(1.0-clamp(D.g*1.5,0.0,1.0))*(1.0-inside)*1.4;');
  return f;
}

const BLD_VERT = /* glsl */`
uniform float uFade;
varying vec3 vN, vG, vC, vL, vW; varying float vF, vSeed;
void main(){
  mat4 im=instanceMatrix;
  vec3 p=position; p.y*=uFade;
  vec4 w=modelMatrix*(im*vec4(p,1.0));
  mat3 M=mat3(modelMatrix)*mat3(im);
  vN=normalize(M*normal);
  vG=normalize(mat3(modelMatrix)*normalize(im[3].xyz));
  vC=instanceColor; vL=position;
  vF=length(im[1].xyz)*${RM.toFixed(1)}/(3.4*${EXAG.toFixed(2)});
  vSeed=fract(sin(im[3].x*12345.67+im[3].z*7654.3)*43758.5);
  vW=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const BLD_FRAG = /* glsl */`
uniform vec3 uSunDir, uSunCol; uniform float uSunDim, uLights;
varying vec3 vN, vG, vC, vL, vW; varying float vF, vSeed;
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
  vec3 L=normalize(uSunDir); float gdl=dot(vG,L);
  vec3 N=normalize(vN); float up=dot(N,vG);
  vec3 alb=vC;
  float wall=1.0-step(0.5,abs(up));
  float fl=vL.y*vF; float wy=fract(fl);
  float wx=fract((vL.x+vL.z+1.0)*max(2.0,vF*0.35));
  float win=wall*step(0.3,wy)*step(wy,0.78)*step(0.18,wx)*step(wx,0.82)*step(0.6,fl);
  alb=mix(alb,vec3(0.06,0.09,0.13),win*0.75);
  if(up>0.5) alb*=0.8;
  float diff=max(dot(N,L),0.0)*smoothstep(-0.05,0.12,gdl);
  float sky=0.35+0.65*max(up,0.0);
  vec3 col=alb*diff*uSunCol*uSunDim + alb*vec3(0.16,0.19,0.24)*sky*smoothstep(-0.2,0.2,gdl) + alb*0.01;
  vec3 Vv=normalize(cameraPosition-vW); vec3 Hh=normalize(L+Vv);
  col+=uSunCol*uSunDim*pow(max(dot(N,Hh),0.0),80.0)*win*0.6*smoothstep(0.0,0.1,gdl);
  float night=1.0-smoothstep(-0.18,0.04,gdl);
  float lit=step(0.45,h21(floor(vec2(fl,(vL.x+vL.z+1.0)*max(2.0,vF*0.35)))+vSeed*13.1));
  col+=vec3(1.0,0.72,0.4)*win*lit*night*uLights*1.6;
  gl_FragColor=vec4(col,1.0);
}`;

// deterministyczny hash komórki
function hash(ix, iy, k) { let h = (ix * 374761393 + iy * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }

export class CityLayer {
  constructor(G, pl) {
    this.G = G; this.pl = pl; this.cpu = null; this.on = false; this.key = null; this.fade = 0;
    this.stamp = 0; this.lastStamp = 0; this.checkT = 0;
    // znacznik zmian zniszczeń – przebudowa budynków po wybuchu
    const dm = pl.damage, orig = dm.crater.bind(dm);
    dm.crater = (...a) => { this.stamp++; return orig(...a); };
    const u = pl.uniforms;
    this.pU = { ...u, uC: { value: new THREE.Vector3() }, uE1: { value: new THREE.Vector3() }, uE2: { value: new THREE.Vector3() }, uExt: { value: 0.01 }, uDetail: { value: 0 } };
    this.sat = pl.def.id === 'earth' ? new SatLayer() : null;
    Object.assign(this.pU, { uSatF: { value: this.sat?.fine.tex ?? null }, uSatC: { value: this.sat?.coarse.tex ?? null }, uSatFI: { value: this.sat?.fine.info ?? new THREE.Vector4() }, uSatCI: { value: this.sat?.coarse.info ?? new THREE.Vector4() },
      uRealC: { value: pl.def.id === 'earth' ? realTex.c : null }, uUseReal: { value: pl.def.id === 'earth' && realTex.c ? 1 : 0 } });
    const N = 150, geo = new THREE.PlaneGeometry(2, 2, N, N);
    this.patch = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: PATCH_VERT, fragmentShader: buildPatchFrag(), uniforms: this.pU, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    this.patch.frustumCulled = false; this.patch.visible = false; this.patch.renderOrder = 1;
    pl.spin.add(this.patch);
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    this.bU = { uSunDir: u.uSunDir, uSunCol: u.uSunCol, uSunDim: u.uSunDim, uLights: u.uLights, uFade: { value: 0 } };
    this.bld = new THREE.InstancedMesh(box, new THREE.ShaderMaterial({ vertexShader: BLD_VERT, fragmentShader: BLD_FRAG, uniforms: this.bU }), MAXB);
    this.bld.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXB * 3), 3);
    this.bld.count = 0; this.bld.frustumCulled = false; this.bld.visible = false;
    pl.spin.add(this.bld);
    this._m = new THREE.Matrix4(); this._c = new THREE.Color();
  }
  dispose() { this.sat?.dispose(); this.patch.removeFromParent(); this.bld.removeFromParent(); this.patch.geometry.dispose(); this.patch.material.dispose(); this.bld.geometry.dispose(); this.bld.material.dispose(); }

  // próbki z map planety (dwuliniowo)
  _tex(arr, W, H, d, ch) {
    const u = Math.atan2(d.x, d.z) / (2 * Math.PI) + 0.5, v = 0.5 - Math.asin(Math.max(-1, Math.min(1, d.y))) / Math.PI;
    const x = u * W - 0.5, y = v * H - 0.5, x0 = Math.floor(x), y0 = Math.max(0, Math.min(H - 1, Math.floor(y))), fx = x - x0, fy = y - Math.floor(y);
    const y1 = Math.min(H - 1, y0 + 1), xa = ((x0 % W) + W) % W, xb = (xa + 1) % W;
    const g = (xx, yy) => arr[(yy * W + xx) * 4 + ch];
    return ((g(xa, y0) * (1 - fx) + g(xb, y0) * fx) * (1 - fy) + (g(xa, y1) * (1 - fx) + g(xb, y1) * fx) * fy);
  }
  _dmg(d) {
    const dm = this.pl.damage, W = dm.W, H = dm.H;
    const u = Math.atan2(d.x, d.z) / (2 * Math.PI) + 0.5, v = 0.5 - Math.asin(Math.max(-1, Math.min(1, d.y))) / Math.PI;
    const i = Math.min(W - 1, Math.max(0, Math.floor(u * W))), j = Math.min(H - 1, Math.max(0, Math.floor(v * H)));
    const k = (j * W + i) * 4; return [dm.data[k], dm.data[k + 1], dm.data[k + 3]];
  }
  surfR(d) {
    const c = this.cpu; if (!c) return 1;
    const def = this.pl.def, h = this._tex(c.alb, c.W, c.H, d, 3) / 255;
    const dep = this._dmg(d)[0], ds = def.type === 1 ? 0.35 : (def.type === 2 ? 0.15 : 1.0);
    return 1 + Math.max(h - (def.sea ?? 0.5), 0) * def.hScale - dep * ds;
  }

  // wywoływane co klatkę (po ustawieniu kamery)
  update(dt) {
    const G = this.G, pl = this.pl, cam = G.camera, R = pl.R;
    if (pl.shattered) { this.patch.visible = this.bld.visible = false; this.sat?.update(dt, null, 1, false); return; }
    const camLocal = pl.worldToLocalDir(cam.position);
    const dist = cam.position.distanceTo(pl.position) / R;
    const altRough = dist - 1;
    if (altRough > 0.08) { this.patch.visible = this.bld.visible = false; pl.closeFade = 1; this.on = false; this.sat?.update(dt, camLocal, 1, false); return; }
    if (!this.cpu) { this.cpu = pl.tex.readCPU?.() || null; if (!this.cpu) return; }
    const sr = this.surfR(camLocal), alt = Math.max(1e-5, dist - sr);
    this.alt = alt; this.nadirR = sr;
    pl.closeFade = THREE.MathUtils.smoothstep(alt, 0.004, 0.03);
    // fragment terenu
    const up = camLocal.clone().normalize();
    const e1 = new THREE.Vector3(0, 1, 0).cross(up); if (e1.lengthSq() < 1e-8) e1.set(1, 0, 0); e1.normalize();
    const e2 = up.clone().cross(e1).normalize();
    this.pU.uC.value.copy(up); this.pU.uE1.value.copy(e1); this.pU.uE2.value.copy(e2);
    this.pU.uExt.value = THREE.MathUtils.clamp(alt * 9, 0.003, 0.25);
    this.pU.uDetail.value = pl.def.kind === 0 ? 1 - THREE.MathUtils.smoothstep(alt, 0.006, 0.02) : 0;
    this.patch.visible = true;
    if (this.sat) this.sat.update(dt, up, alt, alt < 0.014);
    this.satOn = !!(this.sat && this.sat.active && this.sat.coverage > 0.25);
    // budynki (tylko Ziemia)
    const want = pl.def.kind === 0 && alt < CITY_ALT && !this.satOn;
    this.fade = THREE.MathUtils.clamp(this.fade + (want ? dt : -dt) * 1.5, 0, 1);
    this.bU.uFade.value = this.fade * this.fade * (3 - 2 * this.fade);
    this.bld.visible = this.fade > 0.001 && this.bld.count > 0;
    if (!want) { this.key = null; return; }
    this.checkT -= dt;
    const moved = !this.key || this.key.dir.angleTo(up) > this.key.r * 0.22 || Math.abs(Math.log(alt / this.key.alt)) > 0.35;
    let dmgChanged = false;
    if (this.checkT <= 0) { this.checkT = 0.4; dmgChanged = this.stamp !== this.lastStamp; }
    if (moved || dmgChanged) { this.lastStamp = this.stamp; this.rebuild(up, alt); }
  }

  rebuild(up, alt) {
    const c = this.cpu, pl = this.pl, R = pl.R;
    const r = Math.min(0.009, alt * 4.2);   // promień obszaru (rad)
    this.key = { dir: up.clone(), alt, r };
    const lat0 = Math.asin(up.y), lon0 = Math.atan2(up.x, up.z);
    const dl = CELL / RM, rows = Math.ceil(r / dl);
    const iy0 = Math.floor(lat0 / dl);
    const cand = [];
    const near = alt * 1.4, far = r;
    const d = new THREE.Vector3();
    for (let jy = -rows; jy <= rows; jy++) {
      const iy = iy0 + jy, lat = (iy + 0.5) * dl;
      if (Math.abs(lat) > 1.45) continue;
      const cl = Math.cos(lat), cols = Math.ceil(r / (dl) / Math.max(0.2, cl) * cl);
      const ix0 = Math.floor(lon0 * cl / dl);
      for (let jx = -cols; jx <= cols; jx++) {
        const ix = ix0 + jx;
        const lon = (ix + 0.5) * dl / cl;
        d.set(cl * Math.sin(lon), Math.sin(lat), cl * Math.cos(lon));
        const ang = Math.acos(Math.min(1, d.dot(up)));
        if (ang > r) continue;
        // rzadziej w oddali
        if (ang > near) { const keep = 1 - (ang - near) / (far - near) * 0.85; if (hash(ix, iy, 7) > keep) continue; }
        const lights = this._tex(c.ext, c.W, c.H, d, 0) / 255, water = this._tex(c.ext, c.W, c.H, d, 1) / 255;
        if (water > 0.4) continue;
        const nse = hash(ix >> 2, iy >> 2, 3) - 0.5;
        const urb = THREE.MathUtils.smoothstep(lights + nse * 0.15, 0.07, 0.45);
        if (urb <= 0.01 || hash(ix, iy, 1) > urb * 0.97) continue;
        // park (te same plamy zieleni co w shaderze nie są dostępne na CPU – zostawiamy losowe luki)
        if (hash(ix, iy, 2) < 0.06) continue;
        const dmg = this._dmg(d);
        if (dmg[0] > 0.0004 || dmg[1] > 0.35) continue;
        cand.push([ang, ix, iy, lat, lon, urb, dmg[2]]);
      }
    }
    cand.sort((a, b) => a[0] - b[0]); if (cand.length > MAXB / 3) cand.length = Math.floor(MAXB / 3);
    const m = this._m, col = this._c, bm = this.bld;
    const east = new THREE.Vector3(), north = new THREE.Vector3(), basis = new THREE.Matrix4(), sc = new THREE.Vector3();
    const toR = R / RM;
    let n = 0;
    for (const [, ix, iy, lat, lon, urb, frozen] of cand) {
      const cl = Math.cos(lat);
      d.set(cl * Math.sin(lon), Math.sin(lat), cl * Math.cos(lon));
      east.set(Math.cos(lon), 0, -Math.sin(lon));
      north.crossVectors(d, east).normalize();
      basis.makeBasis(east, d, north);
      // 1–4 budynki w kwartale (bloki, kamienice, wieżowce w centrum)
      const nb = urb > 0.55 ? 4 : urb > 0.3 ? 3 : 2;
      for (let k = 0; k < 4 && n < MAXB; k++) {
        if (k >= nb && hash(ix, iy, 40 + k) > 0.2) continue;
        const sx = (k & 1) ? 1 : -1, sz = (k & 2) ? 1 : -1;
        const h1 = hash(ix, iy, 11 + k * 7), h2 = hash(ix, iy, 12 + k * 7), h3 = hash(ix, iy, 13 + k * 7), h4 = hash(ix, iy, 14 + k * 7);
        if (h4 < 0.08) continue;
        const floors = 1 + Math.floor(Math.pow(h1, 2.6) * (2 + urb * urb * 48));
        const hm = floors * 3.4 * EXAG;
        const w = CELL * (0.22 + h2 * 0.16), dpt = CELL * (0.22 + h3 * 0.16);
        const ox = sx * CELL * 0.2, oz = sz * CELL * 0.2;
        const pd = d.clone().multiplyScalar(R * (this.surfR(d) - 1.5 / RM)).addScaledVector(east, ox * toR).addScaledVector(north, oz * toR);
        sc.set(w * toR, hm * toR, dpt * toR);
        m.copy(basis).scale(sc).setPosition(pd);
        bm.setMatrixAt(n, m);
        const tall = floors > 10;
        if (frozen > 0.3) col.setRGB(0.75, 0.85, 0.95);
        else if (tall) col.setRGB(0.42 + h2 * 0.15, 0.5 + h3 * 0.12, 0.58 + h4 * 0.12);
        else { const t = hash(ix, iy, 21 + k); if (t < 0.3) col.setRGB(0.55, 0.3, 0.22); else if (t < 0.65) col.setRGB(0.66, 0.62, 0.54); else col.setRGB(0.58, 0.58, 0.6); col.multiplyScalar(0.8 + h4 * 0.35); }
        bm.setColorAt(n, col);
        n++;
      }
    }
    bm.count = n;
    bm.instanceMatrix.needsUpdate = true; bm.instanceColor.needsUpdate = true;
    this.bld.visible = n > 0 && this.fade > 0.001;
  }
}
