// Zdjęcia satelitarne przy zbliżeniu do Ziemi: kafelki Esri World Imagery
// sklejane w dwie mozaiki (dokładną i ogólną) i nakładane na teren w shaderze.
import * as THREE from 'three';

const URL = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const N = 8, TS = 256, SIZE = N * TS;   // 8×8 kafli = 2048 px
const RM = 6371000, EQ = 40075016;
const MAXZ = 18;

class Level {
  constructor() {
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = SIZE;
    this.ctx = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.flipY = false; this.tex.anisotropy = 4; this.tex.colorSpace = THREE.NoColorSpace;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.magFilter = THREE.LinearFilter;
    this.z = -1; this.cx = 0; this.cy = 0; this.gen = 0; this.dirty = false; this.loaded = 0;
    this.info = new THREE.Vector4(0, 0, 0, 0); // x: lon środka, y: merkator środka, z: kafle na radian, w: aktywne
  }
  // przesunięcie / przeskalowanie starej zawartości jako tymczasowy podgląd
  recenter(z, cx, cy) {
    const c = this.ctx;
    if (this.z >= 0) {
      const tmp = document.createElement('canvas'); tmp.width = tmp.height = SIZE; tmp.getContext('2d').drawImage(this.cv, 0, 0);
      c.clearRect(0, 0, SIZE, SIZE);
      const f = Math.pow(2, z - this.z);
      if (f >= 1 / 4 && f <= 4) {
        // pozycja starego lewego górnego rogu w nowych kaflach
        const ox = ((this.cx - N / 2) * f - (cx - N / 2)) * TS, oy = ((this.cy - N / 2) * f - (cy - N / 2)) * TS;
        c.imageSmoothingEnabled = true; c.drawImage(tmp, ox, oy, SIZE * f, SIZE * f);
      }
    } else c.clearRect(0, 0, SIZE, SIZE);
    this.z = z; this.cx = cx; this.cy = cy; this.gen++; this.loaded = 0;
    const n = Math.pow(2, z);
    this.info.set(cx / n * 2 * Math.PI - Math.PI, Math.PI * (1 - 2 * cy / n), n / (2 * Math.PI), 1);
    this.dirty = true;
  }
}

export class SatLayer {
  constructor() {
    this.fine = new Level(); this.coarse = new Level();
    this.queue = []; this.busy = 0; this.ok = 0; this.fail = 0; this.offline = false; this.t = 0;
    this.active = false;
    this.credit = document.createElement('div');
    this.credit.textContent = 'Zdjęcia: Esri, Maxar, Earthstar Geographics';
    Object.assign(this.credit.style, { position: 'fixed', right: '1.2vw', bottom: '0.6vh', font: '12px system-ui,sans-serif', color: 'rgba(255,255,255,0.7)', textShadow: '0 1px 2px #000', pointerEvents: 'none', zIndex: 50, display: 'none' });
    document.body.appendChild(this.credit);
  }
  dispose() { this.credit.remove(); this.fine.tex.dispose(); this.coarse.tex.dispose(); }
  get coverage() { return this.fine.loaded / (N * N); }

  // centrum widoku (kierunek lokalny) + wysokość kamery w promieniach
  update(dt, d, alt, want) {
    this.t -= dt;
    const on = want && !this.offline;
    this.fine.info.w = on && this.fine.z >= 0 ? 1 : 0; this.coarse.info.w = on && this.coarse.z >= 0 ? 1 : 0;
    this.active = on && this.coarse.z >= 0;
    this.credit.style.display = this.active && this.ok > 0 ? 'block' : 'none';
    if (!on) return;
    const lat = Math.asin(Math.max(-1, Math.min(1, d.y))), lon = Math.atan2(d.x, d.z);
    const viewW = Math.max(300, alt * RM * 2.4);
    let z = Math.round(Math.log2(EQ * Math.cos(lat) * N / (viewW * 1.1)));
    z = Math.max(3, Math.min(MAXZ, z));
    const ty = (z) => (1 - Math.log(Math.tan(Math.PI / 4 + lat / 2)) / Math.PI) / 2 * Math.pow(2, z);
    const tx = (z) => (lon + Math.PI) / (2 * Math.PI) * Math.pow(2, z);
    for (const [L, zz] of [[this.fine, z], [this.coarse, Math.max(2, z - 3)]]) {
      const x = tx(zz), y = ty(zz);
      if (L.z !== zz || Math.abs(x - L.cx) > 1.6 || Math.abs(y - L.cy) > 1.6) {
        L.recenter(zz, Math.round(x), Math.round(y));
        this.request(L, x, y);
      }
    }
    if (this.t <= 0) {
      this.t = 0.2;
      for (const L of [this.fine, this.coarse]) if (L.dirty) { L.dirty = false; L.tex.needsUpdate = true; }
    }
    this.pump();
  }
  request(L, fx, fy) {
    const gen = L.gen, n = Math.pow(2, L.z);
    const list = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = L.cx - N / 2 + i, y = L.cy - N / 2 + j;
      if (y < 0 || y >= n) continue;
      list.push({ L, gen, z: L.z, i, j, x: ((x % n) + n) % n, y, pr: Math.hypot(x + 0.5 - fx, y + 0.5 - fy) + (L === this.coarse ? 1.5 : 0) });
    }
    // usuń z kolejki stare zlecenia tej mozaiki
    this.queue = this.queue.filter(q => q.L !== L).concat(list).sort((a, b) => a.pr - b.pr);
  }
  pump() {
    while (this.busy < 8 && this.queue.length) {
      const q = this.queue.shift();
      if (q.gen !== q.L.gen) continue;
      this.busy++;
      const img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.busy--; this.ok++;
        if (q.gen !== q.L.gen) return;
        q.L.ctx.clearRect(q.i * TS, q.j * TS, TS, TS);
        q.L.ctx.drawImage(img, q.i * TS, q.j * TS, TS, TS); q.L.loaded++; q.L.dirty = true;
      };
      img.onerror = () => { this.busy--; this.fail++; if (this.ok === 0 && this.fail >= 12) { this.offline = true; this.queue = []; console.warn('Zdjęcia satelitarne niedostępne'); } };
      img.src = URL(q.z, q.x, q.y);
    }
  }
}

export const SAT_GLSL = /* glsl */`
uniform sampler2D uSatF, uSatC, uRealC; uniform vec4 uSatFI, uSatCI; uniform float uUseReal;
float gSat=0.0;
vec4 satLevel(sampler2D T, vec4 I, float lon, float my){
  if(I.w<0.5) return vec4(0.0);
  float dl=lon-I.x; dl-=6.2831853*floor(dl/6.2831853+0.5);
  vec2 t=vec2(dl, I.y-my)*I.z/${N.toFixed(1)}+0.5;
  vec2 e=min(t,1.0-t); float f=smoothstep(0.0,0.03,min(e.x,e.y));
  if(f<=0.0) return vec4(0.0);
  vec4 c=texture(T,t); c.a*=f; return c;
}
vec3 satDetail(vec3 alb, vec3 d, vec2 uv){
  if(uUseReal>0.5) alb=pow(texture(uRealC,uv).rgb,vec3(2.2));
  float lat=asin(clamp(d.y,-0.9999,0.9999)), lon=atan(d.x,d.z);
  float my=log(tan(0.78539816+lat*0.5));
  vec4 c=satLevel(uSatC,uSatCI,lon,my);
  vec4 f=satLevel(uSatF,uSatFI,lon,my);
  vec3 s=mix(c.rgb,f.rgb,f.a); float a=max(c.a,f.a);
  gSat=a;
  return mix(alb,pow(s,vec3(2.2))*1.12,a);
}
`;
