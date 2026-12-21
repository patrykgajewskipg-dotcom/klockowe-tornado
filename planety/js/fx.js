// Efekty: cząsteczki GPU (analityczne), kule ognia 3D, fale, wiązki, rozbłyski, odłamki fizyczne, pył orbitalny.
import * as THREE from 'three';
import { NOISE } from './glsl.js?v=20261221c';

export const P = { FIRE: 0, SPARK: 1, PLASMA: 2, ENERGY: 3, GREEN: 4, LAVA: 9, PURPLE: 10, EMBER: 11, ICE: 5, SMOKE: 6, DUST: 7, ASH: 8, STEAM: 12 };
const ADDITIVE = new Set([0, 1, 2, 3, 4, 9, 10, 11]);

const PART_VERT = /* glsl */`
attribute vec3 aV; attribute vec3 aAcc; attribute vec4 aT; attribute vec4 aC;
uniform float uTime, uScale, uMaxPt;
varying float vLife; varying float vType; varying float vSeed; varying float vAlpha;
void main(){
  float age=uTime-aT.x; float lf=age/aT.y;
  if(age<0.0||lf>1.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); gl_PointSize=0.0; return; }
  float k=aC.z; float f=k>0.001?(1.0-exp(-k*age))/k:age;
  vec3 p=position+aV*f+0.5*aAcc*age*age;
  vec4 mv=viewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv;
  float sz=mix(aT.z,aT.w,sqrt(lf));
  gl_PointSize=clamp(sz*uScale/max(-mv.z,0.001),0.0,uMaxPt);
  vLife=lf; vType=aC.x; vSeed=aC.y; vAlpha=aC.w;
}`;
const PART_FRAG = /* glsl */`
varying float vLife; varying float vType; varying float vSeed; varying float vAlpha;
uniform float uAdd;
void main(){
  vec2 pc=gl_PointCoord*2.0-1.0; float r=length(pc); if(r>1.0) discard;
  float a=cos(vSeed*6.28), s=sin(vSeed*6.28); vec2 q=mat2(a,-s,s,a)*pc;
  float n=0.65+0.35*sin(q.x*5.0+vSeed*20.0)*sin(q.y*4.0-vSeed*13.0);
  float soft=smoothstep(1.0,0.0,r);
  int t=int(vType+0.5); vec3 c; float al;
  float L=vLife;
  if(t==0){ vec3 c0=vec3(6.0,4.5,2.6), c1=vec3(4.0,1.4,0.25), c2=vec3(0.9,0.18,0.03);
    c=L<0.25?mix(c0,c1,L/0.25):mix(c1,c2,(L-0.25)/0.75); al=soft*n*(1.0-L)*(1.0-L); }
  else if(t==1){ c=vec3(8.0,5.0,2.0)*(1.0-L); al=pow(soft,3.0); }
  else if(t==2){ c=mix(vec3(2.0,5.0,8.0),vec3(4.0,0.6,5.0),L); al=soft*(1.0-L)*n; }
  else if(t==3){ c=vec3(2.5,4.0,8.0)*(1.0-L*0.7); al=pow(soft,2.0)*(1.0-L); }
  else if(t==4){ c=vec3(1.2,6.0,1.6)*(1.0-L*0.6); al=pow(soft,1.5)*(1.0-L); }
  else if(t==9){ c=mix(vec3(6.0,2.2,0.4),vec3(1.2,0.15,0.02),L); al=pow(soft,1.5)*(1.0-L*0.6); }
  else if(t==10){ c=vec3(3.0,1.2,6.0)*(1.0-L); al=soft*(1.0-L)*n; }
  else if(t==11){ c=mix(vec3(5.0,2.0,0.5),vec3(0.6,0.1,0.02),L); al=pow(soft,4.0)*(1.0-L); }
  else if(t==5){ c=vec3(0.75,0.88,1.0); al=soft*n*(1.0-L)*0.6; }
  else if(t==6){ c=mix(vec3(0.25,0.22,0.2),vec3(0.12,0.11,0.1),L); al=soft*n*(1.0-L)*0.55; }
  else if(t==7){ c=vec3(0.32,0.24,0.17); al=soft*n*(1.0-L)*0.6; }
  else if(t==8){ c=vec3(0.06,0.055,0.05); al=soft*n*(1.0-L)*0.75; }
  else { c=vec3(0.8,0.82,0.85); al=soft*n*(1.0-L)*0.35; }
  al*=vAlpha;
  if(uAdd>0.5) gl_FragColor=vec4(c*al,al); else gl_FragColor=vec4(c*al,al);
}`;

class ParticlePool {
  constructor(cap, additive) {
    this.cap = cap; this.head = 0;
    const g = new THREE.BufferGeometry();
    this.p0 = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3); this.acc = new Float32Array(cap * 3);
    this.t = new Float32Array(cap * 4); this.c = new Float32Array(cap * 4);
    for (let i = 0; i < cap; i++) this.t[i * 4] = -1e9, this.t[i * 4 + 1] = 1;
    const mk = (arr, n) => { const a = new THREE.BufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', this.aP = mk(this.p0, 3)); g.setAttribute('aV', this.aV = mk(this.v, 3)); g.setAttribute('aAcc', this.aA = mk(this.acc, 3));
    g.setAttribute('aT', this.aT = mk(this.t, 4)); g.setAttribute('aC', this.aC = mk(this.c, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.u = { uTime: { value: 0 }, uScale: { value: 500 }, uMaxPt: { value: 512 }, uAdd: { value: additive ? 1 : 0 } };
    this.mat = new THREE.ShaderMaterial({ vertexShader: PART_VERT, fragmentShader: PART_FRAG, uniforms: this.u, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    if (additive) { this.mat.blending = THREE.CustomBlending; this.mat.blendSrc = THREE.OneFactor; this.mat.blendDst = THREE.OneFactor; }
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 6 : 5;
    this.min = Infinity; this.max = -1; this.wrapped = false; this.limit = cap;
  }
  emit(pos, vel, acc, start, life, s0, s1, type, drag = 0, alpha = 1) {
    const i = this.head; this.head = (this.head + 1) % this.limit; if (this.head === 0) this.wrapped = true;
    this.p0[i * 3] = pos.x; this.p0[i * 3 + 1] = pos.y; this.p0[i * 3 + 2] = pos.z;
    this.v[i * 3] = vel.x; this.v[i * 3 + 1] = vel.y; this.v[i * 3 + 2] = vel.z;
    this.acc[i * 3] = acc.x; this.acc[i * 3 + 1] = acc.y; this.acc[i * 3 + 2] = acc.z;
    this.t[i * 4] = start; this.t[i * 4 + 1] = life; this.t[i * 4 + 2] = s0; this.t[i * 4 + 3] = s1;
    this.c[i * 4] = type; this.c[i * 4 + 1] = Math.random(); this.c[i * 4 + 2] = drag; this.c[i * 4 + 3] = alpha;
    if (i < this.min) this.min = i; if (i > this.max) this.max = i;
  }
  flush() {
    if (this.max < 0) return;
    for (const a of [this.aP, this.aV, this.aA, this.aT, this.aC]) {
      a.clearUpdateRanges();
      if (this.wrapped) a.addUpdateRange(0, this.cap * a.itemSize);
      else a.addUpdateRange(this.min * a.itemSize, (this.max - this.min + 1) * a.itemSize);
      a.needsUpdate = true;
    }
    this.min = Infinity; this.max = -1; this.wrapped = false;
  }
  clear() { for (let i = 0; i < this.cap; i++) this.t[i * 4] = -1e9; this.wrapped = true; this.max = 0; this.min = 0; }
}

// ---------- kula ognia 3D ----------
const FB_VERT = /* glsl */`
uniform float uTime, uSeed, uAge; varying vec3 vN; varying vec3 vP; varying float vNoise;
${NOISE}
void main(){
  vec3 p=normalize(position);
  float n=fbm(p*2.2+vec3(uSeed)+vec3(0.0,-uAge*0.8,0.0),4);
  vNoise=n;
  vec3 q=p*(1.0+n*0.28);
  vN=normalize(mat3(modelMatrix)*p); vec4 w=modelMatrix*vec4(q,1.0); vP=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FB_FRAG = /* glsl */`
uniform float uAge, uLife, uInt; uniform vec3 uHot, uCool; varying vec3 vN; varying vec3 vP; varying float vNoise;
void main(){
  vec3 V=normalize(cameraPosition-vP); float f=max(dot(normalize(vN),V),0.0);
  float l=uAge/uLife;
  float temp=clamp(f*1.2+vNoise*0.8-l*1.1,0.0,1.0);
  vec3 c=mix(uCool*0.15,uCool,smoothstep(0.0,0.4,temp)); c=mix(c,uHot,smoothstep(0.45,0.95,temp));
  float a=smoothstep(0.0,0.35,f+0.1)*(1.0-smoothstep(0.65,1.0,l));
  gl_FragColor=vec4(c*uInt*a,a);
}`;

// ---------- powłoka fali uderzeniowej / pierścień ----------
const SHELL_FRAG = /* glsl */`
uniform float uA; uniform vec3 uCol; varying vec3 vN; varying vec3 vP;
void main(){ vec3 V=normalize(cameraPosition-vP); float f=1.0-abs(dot(normalize(vN),V)); f=pow(f,3.0); gl_FragColor=vec4(uCol*f*uA,f*uA); }`;
const SHELL_VERT = `varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const RINGW_VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const RINGW_FRAG = /* glsl */`
uniform float uA; uniform vec3 uCol; varying vec2 vUv;
void main(){ float r=length(vUv-0.5)*2.0; float b=exp(-pow((r-0.85)/0.1,2.0))+exp(-pow((r-0.6)/0.25,2.0))*0.25; if(r>1.0) discard;
  float n=0.7+0.3*sin(atan(vUv.y-0.5,vUv.x-0.5)*40.0+r*30.0); gl_FragColor=vec4(uCol*b*uA*n,b*uA); }`;

// ---------- wiązka ----------
const BEAM_VERT = /* glsl */`
varying vec3 vN; varying vec3 vP; varying float vY; void main(){ vN=normalize(mat3(modelMatrix)*normal); vY=position.y+0.5; vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const BEAM_FRAG = /* glsl */`
uniform vec3 uCol; uniform float uInt, uTime, uLen; varying vec3 vN; varying vec3 vP; varying float vY;
void main(){ vec3 V=normalize(cameraPosition-vP); float f=abs(dot(normalize(vN),V));
  float core=pow(f,5.0)*1.4+pow(f,1.4)*0.22;
  float n=0.8+0.2*sin(vY*uLen*3.0-uTime*60.0);
  vec3 c=mix(uCol,vec3(1.0),pow(f,10.0)*0.8)*core*uInt*n;
  gl_FragColor=vec4(c,core); }`;

function glowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,255,255,0.6)'); g.addColorStop(0.4, 'rgba(255,255,255,0.15)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  // promienie
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) { const lg = c.createLinearGradient(0, 64, 128, 64); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.35)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    c.save(); c.translate(64, 64); c.rotate(i * Math.PI / 2); c.fillStyle = lg; c.fillRect(-64, -1.5, 128, 3); c.restore(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.LinearSRGBColorSpace; return t;
}

// ---------- odłamki skalne (instancje) ----------
const DEB_VERT = /* glsl */`
attribute float aHeat; varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying float vHeat;
void main(){
  mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(m)*normal);
  #ifdef USE_INSTANCING_COLOR
  vCol=instanceColor;
  #else
  vCol=vec3(0.4);
  #endif
  vHeat=aHeat; gl_Position=projectionMatrix*viewMatrix*w; }`;
const DEB_FRAG = /* glsl */`
uniform vec3 uSunDir, uSunCol; uniform vec4 uShadow[4]; varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying float vHeat;
void main(){ vec3 L=normalize(uSunDir); float d=max(dot(normalize(vN),L),0.0);
  float sh=1.0;
  for(int i=0;i<4;i++){ vec4 s=uShadow[i]; if(s.w<=0.0) continue; vec3 o=vW-s.xyz; float b=dot(o,L); float c=dot(o,o)-s.w*s.w; if(c>0.0&&b<0.0&&b*b-c>0.0) sh=0.05; }
  vec3 c=vCol*d*uSunCol*sh+vCol*0.01;
  c+=mix(vec3(1.0,0.25,0.03),vec3(1.0,0.7,0.3),clamp(vHeat-1.0,0.0,1.0))*min(vHeat,1.6)*0.85;
  gl_FragColor=vec4(c,1.0); }`;

function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position; const v = new THREE.Vector3();
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const map = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const key = v.x.toFixed(3) + v.y.toFixed(3) + v.z.toFixed(3);
    if (!map.has(key)) map.set(key, 0.65 + rnd() * 0.55);
    v.multiplyScalar(map.get(key)); v.y *= 0.75 + seed * 0.1; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export class FX {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.time = 0;
    this.add = new ParticlePool(opts.addCap ?? 24000, true);
    this.alpha = new ParticlePool(opts.alphaCap ?? 16000, false);
    scene.add(this.add.points); scene.add(this.alpha.points);
    // kule ognia
    this.fbGeo = new THREE.IcosahedronGeometry(1, 4);
    this.fireballs = [];
    for (let i = 0; i < 28; i++) {
      const u = { uTime: { value: 0 }, uSeed: { value: Math.random() * 10 }, uAge: { value: 0 }, uLife: { value: 1 }, uInt: { value: 1 }, uHot: { value: new THREE.Color() }, uCool: { value: new THREE.Color() } };
      const m = new THREE.Mesh(this.fbGeo, new THREE.ShaderMaterial({ vertexShader: FB_VERT, fragmentShader: FB_FRAG, uniforms: u, transparent: true, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      m.visible = false; m.renderOrder = 7; m.frustumCulled = false; scene.add(m);
      this.fireballs.push({ mesh: m, u, active: false });
    }
    this.shellGeo = new THREE.SphereGeometry(1, 48, 24);
    this.shells = [];
    for (let i = 0; i < 16; i++) {
      const u = { uA: { value: 0 }, uCol: { value: new THREE.Color() } };
      const m = new THREE.Mesh(this.shellGeo, new THREE.ShaderMaterial({ vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false; m.renderOrder = 8; m.frustumCulled = false; scene.add(m); this.shells.push({ mesh: m, u, active: false });
    }
    this.ringGeo = new THREE.PlaneGeometry(2, 2);
    this.rings = [];
    for (let i = 0; i < 10; i++) {
      const u = { uA: { value: 0 }, uCol: { value: new THREE.Color() } };
      const m = new THREE.Mesh(this.ringGeo, new THREE.ShaderMaterial({ vertexShader: RINGW_VERT, fragmentShader: RINGW_FRAG, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 8; m.frustumCulled = false; scene.add(m); this.rings.push({ mesh: m, u, active: false });
    }
    // wiązki (tryb natychmiastowy)
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
    this.beams = [];
    for (let i = 0; i < 40; i++) {
      const u = { uCol: { value: new THREE.Color() }, uInt: { value: 1 }, uTime: { value: 0 }, uLen: { value: 1 } };
      const m = new THREE.Mesh(this.beamGeo, new THREE.ShaderMaterial({ vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, uniforms: u, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 9; m.frustumCulled = false; scene.add(m); this.beams.push({ mesh: m, u });
    }
    this.beamN = 0;
    // rozbłyski (sprite)
    this.glowTex = glowTexture();
    this.flares = [];
    for (let i = 0; i < 48; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, color: new THREE.Color() }));
      s.visible = false; s.renderOrder = 10; scene.add(s); this.flares.push({ s, active: false, imm: false });
    }
    // odłamki skalne
    this.debCap = opts.debrisCap ?? 1200;
    this.debU = { uSunDir: { value: new THREE.Vector3(1, 0, 0) }, uSunCol: { value: new THREE.Color(2.4, 2.3, 2.2) }, uShadow: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) } };
    this.debMat = new THREE.ShaderMaterial({ vertexShader: DEB_VERT, fragmentShader: DEB_FRAG, uniforms: this.debU });
    this.debMeshes = [];
    this.debris = [];
    const per = Math.ceil(this.debCap / 3);
    for (let k = 0; k < 3; k++) {
      const g = rockGeo(k + 1);
      const heat = new THREE.InstancedBufferAttribute(new Float32Array(per), 1); heat.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aHeat', heat);
      const m = new THREE.InstancedMesh(g, this.debMat, per);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, new THREE.Color(0.3, 0.25, 0.2)); m.count = 0; m.frustumCulled = false;
      scene.add(m); this.debMeshes.push({ mesh: m, heat, list: [] });
    }
    // pył orbitalny (CPU) – strumienie do czarnych dziur, studnie grawitacyjne
    this.dustCap = opts.dustCap ?? 5000;
    this.dustPos = new Float32Array(this.dustCap * 3); this.dustVel = new Float32Array(this.dustCap * 3); this.dustLife = new Float32Array(this.dustCap);
    this.dustCol = new Float32Array(this.dustCap * 3);
    const dg = new THREE.BufferGeometry();
    this.dustAttr = new THREE.BufferAttribute(this.dustPos, 3).setUsage(THREE.DynamicDrawUsage);
    this.dustColAttr = new THREE.BufferAttribute(this.dustCol, 3).setUsage(THREE.DynamicDrawUsage);
    dg.setAttribute('position', this.dustAttr); dg.setAttribute('color', this.dustColAttr);
    dg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, map: this.glowTex }));
    this.dust.frustumCulled = false; this.dust.renderOrder = 6; scene.add(this.dust);
    this.dustN = 0; this.dustHead = 0;
    this.attractors = []; this.colliders = [];
    this.onDebrisImpact = null;
    this._v = new THREE.Vector3(); this._a = new THREE.Vector3(); this._z = new THREE.Vector3();
    this.budget = 1; // 0..1 skalowanie liczby efektów
  }

  setQuality(q) { this.budget = [0.35, 0.6, 0.85, 1][q] ?? 1; this.add.limit = Math.max(2000, Math.floor(this.add.cap * this.budget)); this.alpha.limit = Math.max(2000, Math.floor(this.alpha.cap * this.budget)); if (this.add.head >= this.add.limit) this.add.head = 0; if (this.alpha.head >= this.alpha.limit) this.alpha.head = 0; }

  // ---------- emisja ----------
  emit(type, pos, vel, opt = {}) {
    const pool = ADDITIVE.has(type) ? this.add : this.alpha;
    pool.emit(pos, vel, opt.acc ?? this._z, this.time + (opt.delay ?? 0), opt.life ?? 1, opt.s0 ?? 0.05, opt.s1 ?? 0.1, type, opt.drag ?? 0, opt.alpha ?? 1);
  }
  // rozbryzg sferyczny / półsferyczny wokół normalnej
  burst(type, pos, normal, n, speed, opt = {}) {
    n = Math.max(1, Math.round(n * this.budget));
    const v = this._v, spread = opt.spread ?? 1;
    for (let i = 0; i < n; i++) {
      v.randomDirection();
      if (normal) { if (v.dot(normal) < 0) v.negate(); v.lerp(normal, 1 - spread).normalize(); }
      const sp = speed * (opt.minSpeed ?? 0.2) + Math.random() * speed * (1 - (opt.minSpeed ?? 0.2));
      v.multiplyScalar(sp);
      this.emit(type, pos, v, { ...opt, life: (opt.life ?? 1) * (0.6 + Math.random() * 0.8), delay: (opt.delay ?? 0) + Math.random() * (opt.jitter ?? 0) });
    }
  }

  fireball(pos, size, life, hot, cool, intensity = 1) {
    const f = this.fireballs.find(x => !x.active) || this.fireballs[0];
    f.active = true; f.pos = pos.clone(); f.size = size; f.life = life; f.age = 0; f.mesh.visible = true;
    f.u.uLife.value = life; f.u.uHot.value.copy(hot); f.u.uCool.value.copy(cool); f.u.uInt.value = intensity; f.u.uSeed.value = Math.random() * 20;
    f.mesh.position.copy(pos); f.mesh.scale.setScalar(size * 0.2);
    f.grow = 0.35;
  }
  shell(pos, maxR, life, col, a = 1) {
    const s = this.shells.find(x => !x.active) || this.shells[0];
    Object.assign(s, { active: true, pos: pos.clone(), maxR, life, age: 0, a }); s.u.uCol.value.copy(col); s.mesh.visible = true; s.mesh.position.copy(pos);
  }
  ringWave(pos, normal, maxR, life, col, a = 1) {
    const s = this.rings.find(x => !x.active) || this.rings[0];
    Object.assign(s, { active: true, maxR, life, age: 0, a }); s.u.uCol.value.copy(col); s.mesh.visible = true; s.mesh.position.copy(pos);
    s.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
  }
  flare(pos, size, col, life = 0.5) {
    const f = this.flares.find(x => !x.active && !x.imm); if (!f) return;
    Object.assign(f, { active: true, life, age: 0, size, col: col.clone() }); f.s.visible = true; f.s.position.copy(pos); f.s.scale.setScalar(size); f.s.material.color.copy(col);
  }
  glowNow(pos, size, col) { // jednoklatkowy rozbłysk
    const f = this.flares.find(x => !x.active && !x.imm); if (!f) return;
    f.imm = true; f.s.visible = true; f.s.position.copy(pos); f.s.scale.setScalar(size); f.s.material.color.copy(col);
  }
  beam(a, b, width, col, intensity = 1) {
    if (this.beamN >= this.beams.length) return;
    const bm = this.beams[this.beamN++]; const m = bm.mesh;
    const d = this._a.copy(b).sub(a); const len = d.length();
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.scale.set(width, len, width); m.visible = true;
    bm.u.uCol.value.copy(col); bm.u.uInt.value = intensity; bm.u.uTime.value = this.time; bm.u.uLen.value = len / Math.max(width, 1e-3);
  }

  // ---------- odłamki ----------
  spawnDebris(pos, vel, size, heat = 1, color) {
    const tot = this.debris.length; if (tot >= this.debCap * this.budget) { const old = this.debris.shift(); }
    this.debris.push({ pos: pos.clone(), vel: vel.clone(), q: new THREE.Quaternion().random(), ang: new THREE.Vector3().randomDirection().multiplyScalar(1 + Math.random() * 4),
      size, heat, life: 25 + Math.random() * 20, col: color || new THREE.Color(0.28, 0.22, 0.18).multiplyScalar(0.7 + Math.random() * 0.5), k: (Math.random() * 3) | 0, slow: 1 });
  }

  // ---------- pył ----------
  spawnDust(pos, vel, life, col) {
    const i = this.dustHead; this.dustHead = (this.dustHead + 1) % this.dustCap; this.dustN = Math.min(this.dustCap, this.dustN + 1);
    this.dustPos[i * 3] = pos.x; this.dustPos[i * 3 + 1] = pos.y; this.dustPos[i * 3 + 2] = pos.z;
    this.dustVel[i * 3] = vel.x; this.dustVel[i * 3 + 1] = vel.y; this.dustVel[i * 3 + 2] = vel.z;
    this.dustLife[i] = life; this.dustCol[i * 3] = col.r; this.dustCol[i * 3 + 1] = col.g; this.dustCol[i * 3 + 2] = col.b;
  }

  beginFrame() {
    this.beamN = 0;
    for (const f of this.flares) if (f.imm) { f.imm = false; f.s.visible = false; }
  }

  update(dt, simDt, opts = {}) {
    this.time += simDt;
    this.add.u.uTime.value = this.time; this.alpha.u.uTime.value = this.time;
    const scale = opts.pixelScale ?? 500;
    this.add.u.uScale.value = scale; this.alpha.u.uScale.value = scale;
    this.add.flush(); this.alpha.flush();
    for (let i = this.beamN; i < this.beams.length; i++) this.beams[i].mesh.visible = false;
    for (const f of this.fireballs) if (f.active) {
      f.age += simDt; const l = f.age / f.life;
      if (l >= 1) { f.active = false; f.mesh.visible = false; continue; }
      f.u.uAge.value = f.age; f.u.uTime.value = this.time;
      const s = f.size * (1 - Math.pow(1 - Math.min(1, l * 2.2), 3)) * (1 + l * 0.3);
      f.mesh.scale.setScalar(Math.max(0.001, s));
    }
    for (const s of this.shells) if (s.active) {
      s.age += simDt; const l = s.age / s.life; if (l >= 1) { s.active = false; s.mesh.visible = false; continue; }
      s.mesh.scale.setScalar(s.maxR * (1 - Math.pow(1 - l, 2.5))); s.u.uA.value = s.a * (1 - l) * (1 - l);
    }
    for (const s of this.rings) if (s.active) {
      s.age += simDt; const l = s.age / s.life; if (l >= 1) { s.active = false; s.mesh.visible = false; continue; }
      s.mesh.scale.setScalar(s.maxR * (1 - Math.pow(1 - l, 2.2))); s.u.uA.value = s.a * (1 - l);
    }
    for (const f of this.flares) if (f.active) {
      f.age += simDt; const l = f.age / f.life; if (l >= 1) { f.active = false; f.s.visible = false; continue; }
      f.s.material.color.copy(f.col).multiplyScalar((1 - l) * (1 - l)); f.s.scale.setScalar(f.size * (1 + l * 0.5));
    }
    this._updateDebris(simDt);
    this._updateDust(simDt);
  }

  _gravity(p, out, slow = 1) {
    out.set(0, 0, 0);
    for (const a of this.attractors) {
      const dx = a.pos.x - p.x, dy = a.pos.y - p.y, dz = a.pos.z - p.z;
      const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) + 1e-6;
      const g = a.gm / Math.max(d2, a.soft * a.soft);
      out.x += dx / d * g; out.y += dy / d * g; out.z += dz / d * g;
    }
    return out;
  }

  _updateDebris(dt) {
    const acc = this._a, dq = new THREE.Quaternion(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), ax = new THREE.Vector3();
    for (const L of this.debMeshes) L.list.length = 0;
    const keep = [];
    for (const d of this.debris) {
      let ldt = dt * (d.slow ?? 1);
      for (const z of (this.slowZones || [])) if (d.pos.distanceToSquared(z.pos) < z.r * z.r) ldt *= z.factor;
      d.life -= dt; if (d.life <= 0) continue;
      this._gravity(d.pos, acc);
      d.vel.addScaledVector(acc, ldt);
      d.pos.addScaledVector(d.vel, ldt);
      d.heat = Math.max(0, d.heat - dt * 0.25);
      let dead = false;
      for (const a of this.attractors) {
        if (a.horizon && d.pos.distanceToSquared(a.pos) < a.horizon * a.horizon) { dead = true; a.onEat?.(d); break; }
      }
      if (!dead) for (const c of this.colliders) {
        const dist = d.pos.distanceTo(c.pos);
        if (dist < c.r) {
          const n = this._v.copy(d.pos).sub(c.pos).normalize();
          const vn = d.vel.dot(n);
          if (vn < 0) {
            const sp = d.vel.length();
            if (sp > c.r * 0.25 && d.size > c.r * 0.004 && this.onDebrisImpact) this.onDebrisImpact(c, d, sp);
            dead = true;
          }
        }
      }
      if (dead) continue;
      ax.copy(d.ang); const al = ax.length(); if (al > 0) { dq.setFromAxisAngle(ax.multiplyScalar(1 / al), al * ldt); d.q.premultiply(dq); }
      keep.push(d);
      this.debMeshes[d.k].list.push(d);
    }
    this.debris = keep;
    for (const L of this.debMeshes) {
      const m = L.mesh; let i = 0;
      for (const d of L.list) {
        if (i >= m.instanceMatrix.count) break;
        const s = d.size * Math.min(1, d.life / 2);
        m4.compose(d.pos, d.q, sc.set(s, s, s)); m.setMatrixAt(i, m4); m.setColorAt(i, d.col); L.heat.array[i] = d.heat; i++;
      }
      m.count = i; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; L.heat.needsUpdate = true;
    }
  }

  _updateDust(dt) {
    if (!this.dustN) return;
    const acc = this._a, p = this._v; const P = this.dustPos, V = this.dustVel, Lf = this.dustLife, C = this.dustCol;
    for (let i = 0; i < this.dustN; i++) {
      if (Lf[i] <= 0) continue;
      Lf[i] -= dt;
      p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      this._gravity(p, acc);
      V[i * 3] += acc.x * dt; V[i * 3 + 1] += acc.y * dt; V[i * 3 + 2] += acc.z * dt;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      for (const a of this.attractors) if (a.horizon) { const dx = P[i * 3] - a.pos.x, dy = P[i * 3 + 1] - a.pos.y, dz = P[i * 3 + 2] - a.pos.z; if (dx * dx + dy * dy + dz * dz < a.horizon * a.horizon) { Lf[i] = 0; } }
      if (Lf[i] <= 0) { P[i * 3 + 1] = 1e7; C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = 0; }
      else if (Lf[i] < 1) { C[i * 3] *= 0.97; C[i * 3 + 1] *= 0.97; C[i * 3 + 2] *= 0.97; }
    }
    this.dustAttr.needsUpdate = true; this.dustColAttr.needsUpdate = true;
  }

  clear() {
    this.add.clear(); this.alpha.clear(); this.debris = []; this.dustN = 0; this.dustPos.fill(0); this.dustLife.fill(0); this.dustCol.fill(0);
    for (const x of [...this.fireballs, ...this.shells, ...this.rings, ...this.flares]) { x.active = false; (x.mesh || x.s).visible = false; }
  }

  stats() { return { debris: this.debris.length, dust: this.dustN }; }
}
