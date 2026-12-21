// Renderer, niebo, postprocessing (bloom HDR, soczewkowanie grawitacyjne, tonemapping) i skalowanie jakości.
import * as THREE from 'three';
import { NOISE, EQUI, TONEMAP } from './glsl.js?v=20261221f';

// Xbox (Direct3D): pow() z ujemną podstawą daje NaN, a NaN rozlany przez bloom wybielał cały ekran.
// Każdy shader dostaje bezpieczne pow: parzysty wykładnik → |x|, pozostałe → max(x,0).
const SAFE_POW = `
float spow_(float x,float y){ return (y==floor(y)&&mod(y,2.0)==0.0)?pow(abs(x),y):pow(max(x,0.0),y); }
vec2 spow_(vec2 x,vec2 y){ return vec2(spow_(x.x,y.x),spow_(x.y,y.y)); }
vec3 spow_(vec3 x,vec3 y){ return vec3(spow_(x.x,y.x),spow_(x.y,y.y),spow_(x.z,y.z)); }
vec4 spow_(vec4 x,vec4 y){ return vec4(spow_(x.x,y.x),spow_(x.y,y.y),spow_(x.z,y.z),spow_(x.w,y.w)); }
#define pow(a,b) spow_(a,b)
`;
const injectPow = (src) => {
  if (!src || src.includes('spow_(')) return src;
  const m = src.match(/^(\s*#version[^\n]*\n)/);
  return m ? m[1] + SAFE_POW + src.slice(m[1].length) : SAFE_POW + src;
};
// każdy shader kończy się „bezpiecznikiem”: NaN → 0 i nieskończoność → 64 (na Direct3D max/min tak działają),
// żeby jeden zepsuty piksel nie wybielił całego ekranu przez poświatę
const clampFrag = (src) => {
  if (!src || src.includes('main_pd_(') || !/gl_FragColor/.test(src)) return src;
  const re = /void\s+main\s*\(\s*(void)?\s*\)/;
  if (!re.test(src)) return src;
  return src.replace(re, 'void main_pd_()') + '\nvoid main(){ main_pd_(); gl_FragColor=min(max(gl_FragColor,vec4(0.0)),vec4(64.0)); }\n';
};
THREE.Material.prototype.onBeforeCompile = function (sh) { sh.vertexShader = injectPow(sh.vertexShader); sh.fragmentShader = clampFrag(injectPow(sh.fragmentShader)); };
THREE.Material.prototype.customProgramCacheKey = function () { return 'spow'; };

const FS_VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;

// ---------- niebo: mgławice wypiekane raz + gwiazdy proceduralne ----------
const NEB_FRAG = /* glsl */`
varying vec2 vUv; uniform float uSeed;
${NOISE}
${EQUI}
void main(){
  vec3 d=uvToDir(vUv);
  vec3 q=d*1.6+uSeed;
  float w1=fbm(q*1.3,5), w2=fbm(q*1.3+4.1,5);
  vec3 p=d*2.2+vec3(w1,w2,w1*w2)*1.2+uSeed;
  float n=fbm(p,7)*0.5+0.5;
  float n2=fbm(p*2.3+7.0,6)*0.5+0.5;
  float band=exp(-pow(dot(d,normalize(vec3(0.3,1.0,0.2)))/0.35,2.0));
  float dens=pow(smoothstep(0.42,0.95,n),2.0)*(0.25+band*0.9);
  vec3 c1=vec3(0.30,0.10,0.45), c2=vec3(0.05,0.22,0.45), c3=vec3(0.65,0.20,0.25);
  vec3 col=mix(c1,c2,smoothstep(0.3,0.7,n2));
  col=mix(col,c3,smoothstep(0.65,0.85,fbm(p*0.7+2.0,4)*0.5+0.5)*0.6);
  float dust=smoothstep(0.5,0.75,fbm(p*3.0+11.0,5)*0.5+0.5)*band;
  vec3 neb=col*dens*0.55*(1.0-dust*0.8)+vec3(0.9,0.85,1.0)*band*0.02*(n*0.6+0.4)*(1.0-dust);
  gl_FragColor=vec4(neb,1.0);
}`;
const SKY_VERT = `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }`;
const SKY_FRAG = /* glsl */`
uniform sampler2D uNeb; uniform vec3 uSunDir; uniform float uSunVis, uBright, uSunOcc;
varying vec3 vDir;
${EQUI}
float h3(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float stars(vec3 d,float sc,float th){
  vec3 p=d*sc; vec3 i=floor(p); vec3 f=fract(p);
  float h=h3(i); if(h<th) return 0.0;
  vec3 c=vec3(h3(i+1.3),h3(i+2.7),h3(i+5.1))*0.7+0.15;
  float dd=length(f-c); float px=sc*0.0009;
  return smoothstep(px*2.5,0.0,dd)*pow((h-th)/(1.0-th),2.0);
}
void main(){
  vec3 d=normalize(vDir);
  vec3 col=texture(uNeb,dirToUV(d)).rgb*uBright;
  float s=stars(d,180.0,0.985)*2.5+stars(d,420.0,0.992)*1.2+stars(d,900.0,0.995)*0.6;
  vec3 tint=mix(vec3(0.7,0.8,1.0),vec3(1.0,0.85,0.7),h3(floor(d*420.0)));
  col+=tint*s*uBright;
  float sd=max(dot(d,uSunDir),0.0);
  col+=uSunVis*uSunOcc*(vec3(1.0,0.92,0.8)*smoothstep(0.99985,0.99995,sd)*60.0+vec3(1.0,0.75,0.45)*pow(sd,800.0)*3.0+vec3(1.0,0.6,0.35)*pow(sd,30.0)*0.08);
  gl_FragColor=vec4(col,1.0);
}`;

// ---------- postprocessing ----------
const BRIGHT_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform float uThresh; uniform vec2 uTexel;
void main(){
  vec3 c=texture2D(tSrc,vUv+uTexel*vec2(-0.5,-0.5)).rgb+texture2D(tSrc,vUv+uTexel*vec2(0.5,-0.5)).rgb+texture2D(tSrc,vUv+uTexel*vec2(-0.5,0.5)).rgb+texture2D(tSrc,vUv+uTexel*vec2(0.5,0.5)).rgb;
  c*=0.25; c=min(max(c,vec3(0.0)),vec3(60.0));
  float l=max(c.r,max(c.g,c.b)); float k=max(l-uThresh,0.0)/max(l,1e-4);
  gl_FragColor=vec4(c*k,1.0);
}`;
const DOWN_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
void main(){
  vec3 c=texture2D(tSrc,vUv).rgb*0.5;
  c+=texture2D(tSrc,vUv+uTexel*vec2(-1.0,-1.0)).rgb*0.125+texture2D(tSrc,vUv+uTexel*vec2(1.0,-1.0)).rgb*0.125;
  c+=texture2D(tSrc,vUv+uTexel*vec2(-1.0,1.0)).rgb*0.125+texture2D(tSrc,vUv+uTexel*vec2(1.0,1.0)).rgb*0.125;
  gl_FragColor=vec4(c,1.0);
}`;
const UP_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 uTexel; uniform float uW;
void main(){
  vec3 c=vec3(0.0);
  c+=texture2D(tSrc,vUv+uTexel*vec2(-1.0,-1.0)).rgb; c+=texture2D(tSrc,vUv+uTexel*vec2(0.0,-1.0)).rgb*2.0; c+=texture2D(tSrc,vUv+uTexel*vec2(1.0,-1.0)).rgb;
  c+=texture2D(tSrc,vUv+uTexel*vec2(-1.0,0.0)).rgb*2.0; c+=texture2D(tSrc,vUv).rgb*4.0; c+=texture2D(tSrc,vUv+uTexel*vec2(1.0,0.0)).rgb*2.0;
  c+=texture2D(tSrc,vUv+uTexel*vec2(-1.0,1.0)).rgb; c+=texture2D(tSrc,vUv+uTexel*vec2(0.0,1.0)).rgb*2.0; c+=texture2D(tSrc,vUv+uTexel*vec2(1.0,1.0)).rgb;
  gl_FragColor=vec4(texture2D(tBase,vUv).rgb+c/16.0*uW,1.0);
}`;
export const MAX_LENS = 6;
const COMP_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tScene, tBloom; uniform float uExposure, uBloom, uAspect, uFlash, uTime, uAberr, uVignette, uSat;
uniform vec4 uLens[${MAX_LENS}]; uniform vec4 uLensB[${MAX_LENS}]; uniform int uLensN; uniform vec3 uFlashCol;
${TONEMAP}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 uv=vUv; vec3 add=vec3(0.0); float black=0.0;
  for(int i=0;i<${MAX_LENS};i++){
    if(i>=uLensN) break;
    vec4 L=uLens[i]; vec4 B=uLensB[i];
    vec2 dv=(uv-L.xy)*vec2(uAspect,1.0); float r=length(dv); float rs=L.z;
    int ty=int(B.x+0.5);
    if(ty==0){ // czarna dziura
      float rE=rs*2.4;
      if(r<rs){ black=1.0; }
      else{
        vec2 off=dv/r*(rE*rE/r - (rE*rE/(rs*12.0))*0.0);
        off*=smoothstep(rs*14.0,rs*6.0,r)*0.0+1.0;
        off*=1.0-smoothstep(rs*10.0,rs*22.0,r);
        uv-=off/vec2(uAspect,1.0);
        float ring=exp(-pow((r-rs*1.06)/(rs*0.06),2.0));
        add+=vec3(1.0,0.75,0.45)*ring*B.y*3.0;
        black=max(black,smoothstep(rs*1.05,rs*0.98,r));
      }
    } else if(ty==1){ // studnia grawitacyjna / soczewka słaba
      float k=B.y*rs*rs/(r*r+rs*rs*0.3);
      uv-=dv/max(r,1e-4)*k*rs/vec2(uAspect,1.0)*smoothstep(rs*6.0,rs*0.5,r);
    } else if(ty==2){ // anomalia czasoprzestrzenna – fale
      float w=sin(r/rs*18.0-uTime*7.0)*exp(-r/(rs*2.5))*B.y;
      uv+=dv/max(r,1e-4)*w*0.006/vec2(uAspect,1.0);
      add+=vec3(0.55,0.35,1.0)*smoothstep(0.0,1.0,w)*0.15*B.y;
    } else if(ty==3){ // fala uderzeniowa w przestrzeni (pierścień zniekształceń)
      float rr=B.z; float w=exp(-pow((r-rr)/(rs*0.5),2.0))*B.y;
      uv-=dv/max(r,1e-4)*w*0.02/vec2(uAspect,1.0);
    }
  }
  vec3 col;
  if(uAberr>0.001){ vec2 dc=(uv-0.5)*uAberr; col=vec3(texture2D(tScene,uv+dc).r,texture2D(tScene,uv).g,texture2D(tScene,uv-dc).b); }
  else col=texture2D(tScene,uv).rgb;
  col=min(max(col,vec3(0.0)),vec3(1000.0));
  col+=min(max(texture2D(tBloom,uv).rgb,vec3(0.0)),vec3(1000.0))*uBloom;
  col*=1.0-black;
  col+=add;
  col*=uExposure;
  col+=uFlashCol*uFlash;
  col=aces(max(col,vec3(0.0)));
  float l=dot(col,vec3(0.299,0.587,0.114)); col=mix(vec3(l),col,uSat);
  vec2 vv=vUv-0.5; col*=1.0-dot(vv,vv)*uVignette;
  col=pow(col,vec3(1.0/2.2));
  col+=(hash(vUv*1000.0+uTime)-0.5)*0.008;
  gl_FragColor=vec4(col,1.0);
}`;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false, depth: true });
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    // Utrata kontekstu WebGL (karta graficzna konsoli zresetowała grafikę): zamiast cichego białego/pustego obrazu
    // pokazujemy komunikat z diagnostyką i próbujemy wrócić (przeładowanie strony, maks. 1 raz na sesję).
    this._t0Page = performance.now();
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      const sec = ((performance.now() - this._t0Page) / 1000).toFixed(1);
      let info = ''; try { const m = r.info.memory, p = r.info.programs; info = 'tekstury ' + m.textures + ' · geometrie ' + m.geometries + ' · shadery ' + (p ? p.length : '?'); } catch (er) {}
      const st = window.__G?.state || window.__G?.mode?.name || '';
      const d = document.createElement('div'); d.className = 'pdLost';
      d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2vh;background:#120808;color:#ffd24a;font:600 3.2vh/1.35 "Segoe UI",sans-serif;text-align:center;padding:4vw';
      d.innerHTML = '<div>Karta graficzna konsoli zresetowała grafikę (WebGL context lost).</div><div style="font-size:2.4vh;color:#fff">Próbuję przywrócić grafikę… Jeśli ten ekran nie zniknie w ciągu kilku sekund, zrób zdjęcie i wyślij Claude.</div><pre style="font:2vh/1.3 monospace;color:#9f9;text-align:left;background:#000;padding:1.5vh 2vh;border-radius:1vh;margin:0">czas od startu: ' + sec + ' s\n' + info + '\nbufor: ' + canvas.width + 'x' + canvas.height + ' · MSAA ' + this.samples + ' · HDR ' + this.hdr + '\n' + st + '\n' + (window.__pdDiag ? window.__pdDiag.summary() + '\n— ostatnie zdarzenia —\n' + window.__pdDiag.ev.slice(-12).join('\n') : '') + '</pre>';
      document.body.appendChild(d);
      console.error('WebGL context lost po', sec, 's');
    }, false);
    canvas.addEventListener('webglcontextrestored', () => {
      window.__pdLog?.('kontekst przywrócony');
      try {
        this._renderNeb();
        const G = window.__G;
        for (const pl of (G && G.planets) || []) { const dm = pl.damage; if (dm) { dm.tex.needsUpdate = true; dm.heatTex.needsUpdate = true; } }
        document.querySelectorAll('.pdLost').forEach(e => e.remove());
        G?.toast?.('Grafika została przywrócona po resecie karty', 3000);
        this._restored = (this._restored || 0) + 1;
      } catch (e) { console.warn('przywracanie', e); }
    }, false);
    r.toneMapping = THREE.NoToneMapping;
    r.setPixelRatio(1);
    const gl = r.getContext();
    this.gl = gl;
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    try {
      const qs = new URLSearchParams(location.search);
      if (qs.get('safe') === '0') localStorage.removeItem('pd_safe2');
      const sv = +(qs.get('safe') ?? localStorage.getItem('pd_safe2') ?? 0);
      if (sv >= 1) this.safe = true; if (sv >= 2) this.hdr = false; if (sv >= 3) this.noMSAA = true;
      this._lvl = 0; this._diagKeep = qs.get('diag') === '1';
      if (sv > 0 || this._diagKeep) setTimeout(() => this._diag(sv > 0 ? 'zapamiętany tryb zgodności ' + sv + ' (?safe=0 przywraca pełny)' : ''), 3000);
    } catch (e) {}
    this.maxSamples = gl.getParameter(gl.MAX_SAMPLES) || 0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.01, 20000);
    this.resScale = 1; this.quality = 2; this.samples = 0;
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fsScene = new THREE.Scene();
    this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsQuad.frustumCulled = false;
    this.fsScene.add(this.fsQuad);
    const mk = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.brightMat = mk(BRIGHT_FRAG, { tSrc: { value: null }, uThresh: { value: 1.0 }, uTexel: { value: new THREE.Vector2() } });
    this.downMat = mk(DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.upMat = mk(UP_FRAG, { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uW: { value: 1 } });
    this.lens = Array.from({ length: MAX_LENS }, () => new THREE.Vector4());
    this.lensB = Array.from({ length: MAX_LENS }, () => new THREE.Vector4());
    this.compMat = mk(COMP_FRAG, {
      tScene: { value: null }, tBloom: { value: null }, uExposure: { value: 1.0 }, uBloom: { value: 0.9 }, uAspect: { value: 16 / 9 }, uFlash: { value: 0 },
      uTime: { value: 0 }, uAberr: { value: 0 }, uVignette: { value: 0.9 }, uSat: { value: 1.08 }, uLens: { value: this.lens }, uLensB: { value: this.lensB }, uLensN: { value: 0 },
      uFlashCol: { value: new THREE.Color(1, 0.95, 0.85) },
    });
    this.flash = 0; this.aberr = 0;
    this._initSky();
    this.resize();
  }

  _initSky() {
    const W = 2048, H = 1024;
    this.nebRT = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.nebRT.texture.wrapS = THREE.RepeatWrapping;
    this._renderNeb();
    this._skyTail();
  }
  _renderNeb() {
    const W = 2048, H = 1024;
    const m = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: NEB_FRAG, uniforms: { uSeed: { value: 3.7 } }, depthTest: false });
    const prevMat = this.fsQuad.material;
    this.fsQuad.material = m;
    const r = this.renderer;
    r.setRenderTarget(this.nebRT);
    for (let s = 0; s < 4; s++) { this.nebRT.scissorTest = true; this.nebRT.scissor.set(0, s * H / 4, W, H / 4); r.setRenderTarget(this.nebRT); r.render(this.fsScene, this.fsCam); }
    this.nebRT.scissorTest = false; r.setRenderTarget(null);
    m.dispose();
    if (prevMat && prevMat !== m) this.fsQuad.material = prevMat;
  }
  _skyTail() {
    this.skyU = { uNeb: { value: this.nebRT.texture }, uSunDir: { value: new THREE.Vector3(1, 0.3, 0.6).normalize() }, uSunVis: { value: 1 }, uBright: { value: 1 }, uSunOcc: { value: 1 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10000, 64, 32), new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: this.skyU, side: THREE.BackSide, depthWrite: false }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }

  setQuality(q) {
    this.quality = q;
    const want = q >= 3 ? 4 : (q >= 2 ? 2 : 0);
    const s = this.noMSAA ? 0 : Math.min(want, this.maxSamples);
    if (s !== this.samples) { this.samples = s; this._allocRTs(); }
  }

  resize() {
    const w = Math.min(window.innerWidth * (window.devicePixelRatio || 1), 1920);
    const h = Math.round(w * window.innerHeight / window.innerWidth);
    this.outW = Math.max(2, Math.round(w)); this.outH = Math.max(2, h);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.setPixelRatio(this.outW / window.innerWidth);
    this.camera.aspect = this.outW / this.outH; this.camera.updateProjectionMatrix();
    this.compMat.uniforms.uAspect.value = this.camera.aspect;
    this._allocRTs();
  }

  setResScale(s) { s = Math.max(0.55, Math.min(1, s)); if (Math.abs(s - this.resScale) > 0.01) { this.resScale = s; this._allocRTs(); } }

  _allocRTs() {
    this.sceneRT?.dispose(); this.bright?.dispose(); (this.mips || []).forEach(m => { m.a.dispose(); m.b.dispose(); });
    const w = Math.max(2, Math.round(this.outW * this.resScale)), h = Math.max(2, Math.round(this.outH * this.resScale));
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, { type, samples: this.samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.compMat.uniforms.tScene.value = this.sceneRT.texture;
    let bw = w >> 1, bh = h >> 1;
    this.bright = new THREE.WebGLRenderTarget(bw, bh, { type, depthBuffer: false });
    this.mips = [];
    const levels = this.quality >= 2 ? 6 : 4;
    let src = { w: bw, h: bh };
    for (let i = 0; i < levels; i++) {
      bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1);
      this.mips.push({ w: bw, h: bh, a: new THREE.WebGLRenderTarget(bw, bh, { type, depthBuffer: false }), b: new THREE.WebGLRenderTarget(src.w, src.h, { type, depthBuffer: false }) });
      src = { w: bw, h: bh };
    }
    this.rtW = w; this.rtH = h;
    if (!this.hdr) this.brightMat.uniforms.uThresh.value = 0.85;
  }

  _fs(mat, target) { this.fsQuad.material = mat; this.renderer.setRenderTarget(target); this.renderer.render(this.fsScene, this.fsCam); }

  render(dt, t) {
    const r = this.renderer;
    this._fr = (this._fr || 0) + 1;
    this._sunOcclusion();
    if (this._fr < 1800 && this._fr % 20 === 5) this._scanBroken();
    if (this._fr === 45 && this._wantTest()) { try { this.selfTest(); } catch (e) { this._panel(['TEST: błąd ' + e]); } }
    r.setRenderTarget(this.sceneRT);
    r.render(this.scene, this.camera);
    if (this.safe) { this.compMat.uniforms.uBloom.value = 0; this.compMat.uniforms.tBloom.value = this.sceneRT.texture; this._fs(this.compMat, null); this._check(); return; }
    // bloom
    this.brightMat.uniforms.tSrc.value = this.sceneRT.texture;
    this.brightMat.uniforms.uTexel.value.set(1 / this.rtW, 1 / this.rtH);
    this._fs(this.brightMat, this.bright);
    let src = this.bright;
    for (const m of this.mips) {
      this.downMat.uniforms.tSrc.value = src.texture;
      this.downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this._fs(this.downMat, m.a); src = m.a;
    }
    // w górę: tBase = poziom wyżej (a), wynik w b
    let up = this.mips[this.mips.length - 1].a;
    for (let i = this.mips.length - 1; i >= 0; i--) {
      const base = i === 0 ? this.bright : this.mips[i - 1].a;
      this.upMat.uniforms.tSrc.value = up.texture; this.upMat.uniforms.tBase.value = base.texture;
      this.upMat.uniforms.uTexel.value.set(1 / up.width, 1 / up.height);
      this.upMat.uniforms.uW.value = 1.0;
      this._fs(this.upMat, this.mips[i].b); up = this.mips[i].b;
    }
    const cu = this.compMat.uniforms;
    cu.tBloom.value = up.texture;
    cu.uTime.value = t;
    cu.uFlash.value = Math.min(1.8, this.flash);
    cu.uAberr.value = this.aberr;
    this._fs(this.compMat, null);
    this._check();
  }

  // Bezpiecznik z samodiagnozą: jeśli obraz wychodzi prawie cały biały, po kolei upraszczamy tylko to,
  // co może psuć obraz na konsoli (poświata → bufory HDR → wygładzanie MSAA), i zapisujemy wynik na ekranie.
  _white() {
    const gl = this.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(4);
    let white = 0, n = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      gl.readPixels(Math.floor(W * (0.05 + 0.9 * i / 2)), Math.floor(H * (0.05 + 0.9 * j / 2)), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      n++; if (px[0] > 205 && px[1] > 205 && px[2] > 205) white++;
    }
    return white / n;
  }
  _diag(line) {
    this._log = this._log || [];
    if (line) this._log.push(line);
    let d = document.getElementById('pdDiag');
    if (!d) { d = document.createElement('pre'); d.id = 'pdDiag'; d.style.cssText = 'position:fixed;left:1vh;bottom:1vh;z-index:99;margin:0;padding:1vh 1.4vh;max-width:60vw;white-space:pre-wrap;background:rgba(0,0,0,.78);color:#ffd24a;font:1.7vh/1.35 monospace;border-radius:.8vh;pointer-events:none'; document.body.appendChild(d); }
    const gl = this.gl; let gpu = '?';
    try { const e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) {}
    d.textContent = 'DIAGNOZA GRAFIKI (zrób zdjęcie i wyślij Claude)\nGPU: ' + gpu + '\nHDR: ' + this.hdr + ' · MSAA: ' + this.samples + ' · poświata: ' + (this.safe ? 'wył.' : 'wł.') + ' · bufor ' + gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight + '\n' + this._log.join('\n');
    clearTimeout(this._diagT); if (!this._diagKeep) this._diagT = setTimeout(() => d.remove(), 40000);
  }
  _check() {
    const now = performance.now();
    if (!this._t0) this._t0 = now;
    if (this._diagKeep && now - (this._tDiag || 0) > 3000) { this._tDiag = now; this._diag(); }
    // odczyt pikseli zatrzymuje GPU na chwilę: sprawdzamy rzadko (co 4 s) i tylko przez pierwszą minutę
    if (now - (this._tChk || 0) < 4000) return;
    this._tChk = now; this._nChk = (now - this._t0) / 1000;
    const Gm = window.__G; if (Gm && Gm.focus && Gm.cam && Gm.cam.dist < Gm.focus.R * 1.8 && this._lvl !== 4) return;
    if (this.flash > 0.02 || this._nChk < 2 || this._nChk > 60 || (this._lvl || 0) >= 5) return;
    const w = this._white();
    if (this._lvl === 4) { // test: czy biel znika bez planety?
      this._diag('bez planety: ' + (w < 0.7 ? 'OBRAZ OK → psuje się shader planety' : 'nadal biało → psuje się całe renderowanie'));
      if (this._hid) { this._hid.visible = true; this._hid = null; }
      // uproszczenia nie pomogły → nie zapamiętuj gorszej grafiki na przyszłość
      try { localStorage.removeItem('pd_safe2'); } catch (e) {}
      this._lvl = 5; return;
    }
    if (w < 0.7) { if (this._lvl && !this._okSaid) { this._okSaid = true; this._diag('→ teraz obraz OK'); } return; }
    this._lvl = (this._lvl || 0) + 1; this._t0 = now - 2000;
    if (this._lvl === 1) { this._diag('biały ekran → wyłączam poświatę'); this.safe = true; }
    else if (this._lvl === 2) { this._diag('nadal biało → bufory 8-bit zamiast HDR'); this.hdr = false; this._allocRTs(); }
    else if (this._lvl === 3) { this._diag('nadal biało → bez wygładzania MSAA'); this.noMSAA = true; this.samples = 0; this._allocRTs(); }
    else if (this._lvl === 4) {
      this._diag('nadal biało → test bez planety…');
      const pl = window.__G?.main; if (pl) { this._hid = pl; pl.visible = false; }
    }
    try { localStorage.setItem('pd_safe2', String(Math.min(this._lvl, 3))); } catch (e) {}
  }

  // Słońce schowane za planetą (promień kamera→słońce trafia w kulę) – liczone na procesorze,
  // więc nawet gdy shader planety się nie skompiluje, słońce nie prześwieca przez nią i nie wybiela ekranu.
  _sunOcclusion() {
    const G = window.__G; if (!G || !G.planets) { this.skyU.uSunOcc.value = 1; return; }
    const o = this.camera.position, d = this.skyU.uSunDir.value; let occ = 1;
    const c = this._tmpV || (this._tmpV = new THREE.Vector3());
    for (const pl of G.planets) {
      if (!pl || !pl.root || !pl.R) continue;
      pl.root.getWorldPosition(c); c.sub(o);
      const t = c.dot(d); if (t <= 0) continue;
      const d2 = c.lengthSq() - t * t, r = pl.R * 1.0;
      if (d2 < r * r) { occ = 0; break; }
    }
    this.skyU.uSunOcc.value = occ;
  }
  // Wykrywanie shaderów, których karta graficzna nie umiała skompilować (Xbox / Direct3D):
  // planeta dostaje prostszy, ale wierny materiał z tymi samymi mapami Ziemi, inne zepsute warstwy są ukrywane,
  // a treść błędu kompilatora pokazuje się na ekranie.
  _scanBroken() {
    const r = this.renderer, seen = this._brokenSeen || (this._brokenSeen = new Set()); let found = 0;
    this.scene.traverse((m) => {
      const mat = m.material; if (!mat || Array.isArray(mat) || seen.has(mat)) return;
      const pr = r.properties.get(mat); const prog = pr && pr.currentProgram;
      if (!prog || !prog.diagnostics || prog.diagnostics.runnable !== false) return;
      seen.add(mat); found++;
      const dg = prog.diagnostics, txt = ((dg.programLog || '') + ' ' + (dg.fragmentShader && dg.fragmentShader.log || '') + ' ' + (dg.vertexShader && dg.vertexShader.log || '')).replace(/\s+/g, ' ').trim();
      const fb = mat.uniforms && mat.uniforms.uAlbedo && mat.uniforms.uR ? this._fallbackPlanetMat(mat.uniforms) : null;
      if (fb) m.material = fb; else m.layers.disable(0);
      (this._brokenLog || (this._brokenLog = [])).push((fb ? 'PLANETA → materiał zapasowy' : 'ukryta warstwa ' + m.type) + ': ' + txt.slice(0, 220));
    });
    if (found) {
      this._panel(['GRAFIKA: karta nie skompilowała ' + this._brokenLog.length + ' shader(ów) – włączono zamienniki.', 'Zrób zdjęcie i wyślij Claude:'].concat(this._brokenLog));
      console.warn('Zepsute shadery', this._brokenLog);
    }
  }
  _fallbackPlanetMat(U) {
    return new THREE.ShaderMaterial({
      uniforms: { uAlbedo: U.uAlbedo, uExtra: U.uExtra, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uR: U.uR, uLights: U.uLights },
      vertexShader: `uniform float uR; varying vec3 vDir; varying vec3 vN;
        void main(){ vec3 d=normalize(position); vDir=d; vN=normalize(mat3(modelMatrix)*d); gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(d*uR,1.0); }`,
      fragmentShader: `uniform sampler2D uAlbedo, uExtra; uniform vec3 uSunDir, uSunCol; uniform float uLights; varying vec3 vDir; varying vec3 vN;
        vec2 dirToUV(vec3 d){ return vec2(atan(d.x,d.z)/6.2831853+0.5, 0.5-asin(clamp(d.y,-1.0,1.0))/3.1415927); }
        void main(){ vec3 d=normalize(vDir); vec2 uv=dirToUV(d);
          vec3 alb=textureLod(uAlbedo,uv,0.0).rgb; vec4 ex=textureLod(uExtra,uv,0.0);
          float ndl=dot(normalize(vN),normalize(uSunDir)); float lit=clamp(ndl*1.1+0.05,0.0,1.0);
          vec3 col=alb*alb*uSunCol*0.9*lit + alb*alb*0.01;
          col=mix(col, vec3(lit)*0.85, ex.b*0.75);
          col+=vec3(1.0,0.72,0.4)*ex.r*uLights*smoothstep(0.1,-0.15,ndl)*0.6;
          gl_FragColor=vec4(col,1.0); }`,
    });
  }

  // ---------- TEST GRAFIKI (Xbox) ----------
  // Uruchamia się sam na Xboxie (albo ?test=1): mierzy WARTOŚCI pikseli każdej warstwy sceny osobno
  // i wypisuje je na ekranie, żeby jedno zdjęcie pokazało, która warstwa daje biel.
  _wantTest() {
    try { const q = new URLSearchParams(location.search).get('test'); if (q === '0') return false; return q === '1'; } catch (e) { return false; }
  }
  _panel(lines) {
    let d = document.getElementById('pdTest');
    if (!d) { d = document.createElement('pre'); d.id = 'pdTest'; d.style.cssText = 'position:fixed;left:50%;top:4vh;transform:translateX(-50%);z-index:999;margin:0;padding:1.6vh 2.4vh;max-width:92vw;white-space:pre-wrap;background:#000;color:#7CFC7C;font:2.1vh/1.3 monospace;border:2px solid #7CFC7C;border-radius:1vh;pointer-events:none'; document.body.appendChild(d); }
    d.textContent = lines.join('\n');
    clearTimeout(this._panelT); this._panelT = setTimeout(() => d.remove(), 90000);
  }
  selfTest() {
    const r = this.renderer, gl = this.gl, L = [];
    const half = (h) => { const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; if (e === 0) return s * f * Math.pow(2, -24); if (e === 31) return f ? NaN : s * Infinity; return s * (1 + f / 1024) * Math.pow(2, e - 15); };
    let gpu = '?'; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) {}
    L.push('TEST GRAFIKI PLANETARY – zrób zdjęcie i wyślij Claude (znika po 90 s)');
    L.push('GPU: ' + String(gpu).slice(0, 80));
    L.push('HDR ' + this.hdr + ' · MSAA ' + this.samples + ' · cbf ' + !!gl.getExtension('EXT_color_buffer_float') + ' · cbhf ' + !!gl.getExtension('EXT_color_buffer_half_float') + ' · fl ' + !!gl.getExtension('OES_texture_float_linear') + ' · bufor ' + gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight);
    const W = 64, H = 36;
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rt = new THREE.WebGLRenderTarget(W, H, { type, samples: 0, depthBuffer: true });
    const buf = type === THREE.HalfFloatType ? new Uint16Array(W * H * 4) : new Uint8Array(W * H * 4);
    const conv = type === THREE.HalfFloatType ? half : (v) => v / 255;
    const measure = () => {
      let mx = 0, inf = 0, nan = 0, sum = 0, n = 0, big = 0;
      try { r.readRenderTargetPixels(rt, 0, 0, W, H, buf); } catch (e) { return 'odczyt: ' + e.message; }
      for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) {
        const v = conv(buf[i * 4 + c]);
        if (v !== v) nan++; else if (!isFinite(v)) inf++; else { if (v > mx) mx = v; if (v > 4) big++; sum += v; n++; }
      }
      return 'max ' + mx.toPrecision(3) + ' śr ' + (sum / Math.max(1, n)).toPrecision(2) + (big ? ' >4:' + big : '') + (inf ? ' INF:' + inf : '') + (nan ? ' NaN:' + nan : '');
    };
    const cam = this.camera, sc = this.scene, kids = sc.children.slice();
    const vis = kids.map(k => k.visible);
    const draw = () => { r.setRenderTarget(rt); r.setClearColor(0x000000, 1); r.clear(); r.render(sc, cam); };
    // 1) test samego bufora: wyczyść na 0.25/0.5/0.75
    r.setRenderTarget(rt); r.setClearColor(new THREE.Color(0.25, 0.5, 0.75), 1); r.clear();
    L.push('czyszczenie 0.25/0.5/0.75 → ' + measure());
    // 2) cała scena
    draw(); L.push('CAŁA SCENA → ' + measure());
    // 3) każda warstwa osobno
    kids.forEach((k, i) => {
      if (!vis[i] || k.isLight) return;
      kids.forEach((o, j) => { o.visible = (j === i) || o.isLight; });
      draw();
      const nm = (k.name || k.type) + (k === this.sky ? '(niebo)' : '') + (k.children && k.children.length ? '[' + k.children.length + ']' : '');
      L.push(nm.slice(0, 22).padEnd(22) + ' → ' + measure());
      // dzieci planety osobno
      if (k.children && k.children.length > 1 && k.children.length < 12 && k !== this.sky) {
        const cv = k.children.map(c => c.visible);
        k.children.forEach((c, ci) => {
          if (!cv[ci]) return;
          k.children.forEach((o, oj) => { o.visible = oj === ci; });
          draw();
          L.push('   ' + String(c.name || c.type + ci).slice(0, 19).padEnd(19) + ' → ' + measure());
        });
        k.children.forEach((o, oj) => { o.visible = cv[oj]; });
      }
    });
    kids.forEach((k, i) => { k.visible = vis[i]; });
    // 4) ostateczny obraz na ekranie (8-bit)
    r.setRenderTarget(null);
    rt.dispose(); r.setClearColor(0x000000, 1);
    this._panel(L);
    console.log(L.join('\n'));
    this._testLines = L;
  }

  tick(dt) { this.flash = Math.max(0, this.flash - dt * 2.2); this.aberr = Math.max(0, this.aberr - dt * 0.03); }
  addFlash(v, col) { this.flash = Math.min(2.5, this.flash + v); if (col) this.compMat.uniforms.uFlashCol.value.copy(col); this.aberr = Math.min(0.025, this.aberr + v * 0.006); }

  // konwersja punktu świata do UV ekranu (0..1)
  toScreen(p, out = new THREE.Vector3()) { out.copy(p).project(this.camera); out.x = out.x * 0.5 + 0.5; out.y = out.y * 0.5 + 0.5; return out; }

  setLenses(list) {
    const n = Math.min(MAX_LENS, list.length);
    for (let i = 0; i < n; i++) { const l = list[i]; this.lens[i].set(l.x, l.y, l.rs, 0); this.lensB[i].set(l.type, l.strength ?? 1, l.extra ?? 0, 0); }
    this.compMat.uniforms.uLensN.value = n;
  }
}
