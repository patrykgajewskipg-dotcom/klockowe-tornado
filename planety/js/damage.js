// Trwała mapa zniszczeń planety (CPU + GPU).
// Kanały: R = głębokość wyrwy (0..1 promienia, ujemne = wał/stożek), G = zwęglenie,
//         B = pęknięcia, A = zamrożenie.  Osobna mapa ciepła (R16F) stygnie z czasem.
import * as THREE from 'three';

const TAU = Math.PI * 2;

export class DamageMap {
  constructor(W, H, opts = {}) {
    this.W = W; this.H = H;
    this.data = new Float32Array(W * H * 4);
    this.tex = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat, THREE.FloatType);
    this.tex.internalFormat = 'RGBA16F';
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.tex.wrapS = THREE.RepeatWrapping; this.tex.wrapT = THREE.ClampToEdgeWrapping;
    this.tex.generateMipmaps = false; this.tex.flipY = false;
    this.tex.needsUpdate = true;
    // ciepło – połowa rozdzielczości
    this.HW = W >> 1; this.HH = H >> 1;
    this.heat = new Float32Array(this.HW * this.HH);
    this.heatTex = new THREE.DataTexture(this.heat, this.HW, this.HH, THREE.RedFormat, THREE.FloatType);
    this.heatTex.internalFormat = 'R16F';
    this.heatTex.minFilter = this.heatTex.magFilter = THREE.LinearFilter;
    this.heatTex.wrapS = THREE.RepeatWrapping; this.heatTex.wrapT = THREE.ClampToEdgeWrapping;
    this.heatTex.generateMipmaps = false; this.heatTex.flipY = false; this.heatTex.needsUpdate = true;
    this.heatMax = 0; this.heatDirty = false; this.heatTimer = 0;
    this.maxDepth = opts.maxDepth ?? 0.92;
    this.frozenBoost = 1;
    // tablice trygonometryczne wierszy/kolumn
    this.rowSin = new Float32Array(H); this.rowCos = new Float32Array(H);
    for (let j = 0; j < H; j++) { const lat = (0.5 - (j + 0.5) / H) * Math.PI; this.rowSin[j] = Math.sin(lat); this.rowCos[j] = Math.cos(lat); }
    this.colSin = new Float32Array(W); this.colCos = new Float32Array(W);
    for (let i = 0; i < W; i++) { const lon = ((i + 0.5) / W - 0.5) * TAU; this.colSin[i] = Math.sin(lon); this.colCos[i] = Math.cos(lon); }
    this.hRowSin = new Float32Array(this.HH); this.hRowCos = new Float32Array(this.HH);
    for (let j = 0; j < this.HH; j++) { const lat = (0.5 - (j + 0.5) / this.HH) * Math.PI; this.hRowSin[j] = Math.sin(lat); this.hRowCos[j] = Math.cos(lat); }
    this.hColSin = new Float32Array(this.HW); this.hColCos = new Float32Array(this.HW);
    for (let i = 0; i < this.HW; i++) { const lon = ((i + 0.5) / this.HW - 0.5) * TAU; this.hColSin[i] = Math.sin(lon); this.hColCos[i] = Math.cos(lon); }
    this.dirty = null; // {x0,x1,y0,y1}
    this.removed = 0;  // skumulowana objętość usunięta (jednostki umowne)
    // cofanie
    this.baseline = null; this.action = null; this.lastStamp = 0;
  }

  // ---------- pomocnicze ----------
  static lonLat(d) { return [Math.atan2(d.x, d.z), Math.asin(Math.max(-1, Math.min(1, d.y)))]; }

  _bbox(d, ang, W, H) {
    const [lon, lat] = DamageMap.lonLat(d);
    const y0 = Math.max(0, Math.floor((0.5 - (lat + ang) / Math.PI) * H) - 1);
    const y1 = Math.min(H - 1, Math.ceil((0.5 - (lat - ang) / Math.PI) * H) + 1);
    let x0, x1, full = false;
    const maxLat = Math.abs(lat) + ang;
    if (maxLat > Math.PI / 2 - 0.02 || ang > 1.2) { full = true; x0 = 0; x1 = W - 1; }
    else {
      const dl = Math.asin(Math.min(1, Math.sin(ang) / Math.cos(maxLat))) + 0.01;
      const cx = (lon / TAU + 0.5) * W; const dw = dl / TAU * W;
      x0 = Math.floor(cx - dw) - 1; x1 = Math.ceil(cx + dw) + 1;
      if (x1 - x0 >= W) { full = true; x0 = 0; x1 = W - 1; }
    }
    return { x0, x1, y0, y1, full };
  }

  _markDirty(b) {
    let x0 = b.x0, x1 = b.x1;
    if (x0 < 0 || x1 >= this.W) { x0 = 0; x1 = this.W - 1; }
    const d = this.dirty;
    if (!d) this.dirty = { x0, x1, y0: b.y0, y1: b.y1 };
    else { d.x0 = Math.min(d.x0, x0); d.x1 = Math.max(d.x1, x1); d.y0 = Math.min(d.y0, b.y0); d.y1 = Math.max(d.y1, b.y1); }
    this._touchAction(x0, x1, b.y0, b.y1);
  }

  // generyczna pętla po teksach w kapeluszu wokół kierunku d (kąt ang); fn(idx, cosTheta, i, j)
  _pre() { if (!this.action && this.onTouch) this.onTouch(this); }
  _forEach(d, ang, fn) {
    this._pre();
    const b = this._bbox(d, ang, this.W, this.H);
    const cdx = d.x, cdy = d.y, cdz = d.z, cmin = Math.cos(Math.min(Math.PI, ang));
    const W = this.W;
    for (let j = b.y0; j <= b.y1; j++) {
      const sl = this.rowSin[j], cl = this.rowCos[j];
      for (let ii = b.x0; ii <= b.x1; ii++) {
        const i = ((ii % W) + W) % W;
        const c = cl * this.colSin[i] * cdx + sl * cdy + cl * this.colCos[i] * cdz;
        if (c < cmin) continue;
        fn((j * W + i) * 4, c, i, j);
      }
    }
    this._markDirty(b);
    this.lastStamp = performance.now();
  }

  // ---------- operacje niszczenia ----------
  // krater: ang – promień kątowy, depth – głębokość (ułamek promienia), rim – wysokość wału
  crater(d, ang, depth, o = {}) {
    const rim = o.rim ?? depth * 0.35, scorch = o.scorch ?? 0.8, rays = o.rays ?? 0.5;
    const noRim = o.noRim, seed = o.seed ?? Math.random() * 100;
    const ext = ang * (o.scorchExt ?? 2.6);
    const md = this.maxDepth, data = this.data;
    // baza lokalna do azymutu
    const up = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const t1 = new THREE.Vector3().crossVectors(up, d).normalize();
    const t2 = new THREE.Vector3().crossVectors(d, t1);
    const nRays = 7 + ((seed * 13) | 0) % 9;
    let vol = 0;
    this._forEach(d, ext, (k, c, i, j) => {
      const th = Math.acos(Math.min(1, c)); const t = th / ang;
      const px = this.rowCos[j] * this.colSin[i], py = this.rowSin[j], pz = this.rowCos[j] * this.colCos[i];
      const az = Math.atan2(px * t2.x + py * t2.y + pz * t2.z, px * t1.x + py * t1.y + pz * t1.z);
      const wob = 1 + 0.12 * Math.sin(az * 3 + seed) + 0.07 * Math.sin(az * 7 + seed * 2.3);
      const tt = t * wob;
      const boost = 1 + data[k + 3] * this.frozenBoost; // zamrożony grunt pęka mocniej
      if (tt < 1) {
        const carve = depth * (1 - tt * tt) * boost;
        const nd = Math.min(md, Math.max(data[k], 0) + carve);
        vol += Math.max(0, nd - Math.max(data[k], 0)) * this.rowCos[j];
        data[k] = nd;
      } else if (!noRim && tt < 1.8) {
        const r = rim * Math.exp(-(((tt - 1.05) / 0.28) ** 2));
        if (data[k] < 0.02) data[k] = Math.max(-0.06, data[k] - r);
      }
      // zwęglenie + promienie wyrzutu
      const ray = Math.pow(Math.max(0, Math.sin(az * nRays + seed)), 8) * rays;
      const sc = tt < 1 ? scorch : scorch * Math.max(0, 1 - (tt - 1) / (ext / ang - 1)) * (0.55 + ray);
      data[k + 1] = Math.min(1, data[k + 1] + sc);
      if (o.melt && tt < 1) data[k + 3] = Math.max(0, data[k + 3] - 1);
    });
    this.removed += vol * (TAU / this.W) * (Math.PI / this.H);
    if (o.heat) this.addHeat(d, ang * 0.85, o.heat);
    return vol;
  }

  // tylko zwęglenie / spalenie (pożary, fale)
  scorch(d, ang, amt, soft = true) {
    const data = this.data;
    this._forEach(d, ang, (k, c) => {
      const t = Math.acos(Math.min(1, c)) / ang;
      const f = soft ? Math.pow(Math.max(0, 1 - t), 0.7) : (t < 1 ? 1 : 0);
      data[k + 1] = Math.min(1, data[k + 1] + amt * f);
    });
  }

  // pierścień zwęglenia (fala uderzeniowa) między kątami a0..a1
  scorchRing(d, a0, a1, amt, flatten = 0) {
    this._pre();
    const data = this.data;
    const b = this._bbox(d, a1, this.W, this.H);
    const cmin = Math.cos(Math.min(Math.PI, a1)), cmax = Math.cos(Math.max(0, a0));
    const W = this.W;
    for (let j = b.y0; j <= b.y1; j++) {
      const sl = this.rowSin[j], cl = this.rowCos[j];
      for (let ii = b.x0; ii <= b.x1; ii++) {
        const i = ((ii % W) + W) % W;
        const c = cl * this.colSin[i] * d.x + sl * d.y + cl * this.colCos[i] * d.z;
        if (c < cmin || c > cmax) continue;
        const k = (j * W + i) * 4;
        data[k + 1] = Math.min(1, data[k + 1] + amt);
        if (flatten) data[k] = Math.min(this.maxDepth, Math.max(data[k], 0) + flatten);
      }
    }
    this._markDirty(b);
    this.lastStamp = performance.now();
  }

  // linia pęknięcia z punktu a do b (kierunki), szerokość kątowa w
  crackLine(a, b, w, amt, depth = 0.004) {
    const n = Math.max(2, Math.ceil(a.angleTo(b) / (w * 0.6)));
    const p = new THREE.Vector3();
    for (let s = 0; s <= n; s++) {
      p.copy(a).lerp(b, s / n).normalize();
      const data = this.data;
      this._forEach(p, w * 1.8, (k, c) => {
        const t = Math.acos(Math.min(1, c)) / w;
        const f = Math.exp(-t * t);
        data[k + 2] = Math.min(1, data[k + 2] + amt * f);
        if (depth) data[k] = Math.min(this.maxDepth, Math.max(data[k], 0) + depth * f);
        data[k + 1] = Math.min(1, data[k + 1] + amt * 0.25 * f);
      });
    }
  }

  // sieć pęknięć – błądzenie losowe po sferze z rozgałęzieniami
  crackNetwork(d, reach, w, amt, branches = 6, depth = 0.004, rnd = Math.random) {
    const segs = [];
    const walk = (start, dir, len, level) => {
      let p = start.clone(); let h = dir.clone();
      const steps = Math.max(3, Math.round(len / (w * 3)));
      const stepAng = len / steps;
      for (let s = 0; s < steps; s++) {
        // skręt
        const axis = p.clone();
        h.applyAxisAngle(axis, (rnd() - 0.5) * 0.9).normalize();
        const q = p.clone().applyAxisAngle(new THREE.Vector3().crossVectors(p, h).normalize(), stepAng).normalize();
        segs.push([p.clone(), q.clone(), w * (1 - level * 0.25)]);
        h = new THREE.Vector3().crossVectors(new THREE.Vector3().crossVectors(q, h), q).normalize();
        p = q;
        if (level < 2 && rnd() < 0.18) walk(p, h.clone().applyAxisAngle(p, (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.6)), len * 0.45, level + 1);
      }
    };
    const up = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const t1 = new THREE.Vector3().crossVectors(up, d).normalize();
    for (let b = 0; b < branches; b++) {
      const h = t1.clone().applyAxisAngle(d, (b / branches) * TAU + rnd() * 0.5);
      walk(d.clone(), h, reach * (0.6 + rnd() * 0.5), 0);
    }
    return segs; // stemplowane przez wywołującego (np. stopniowo)
  }

  freeze(d, ang, amt) {
    const data = this.data;
    this._forEach(d, ang, (k, c) => {
      const t = Math.acos(Math.min(1, c)) / ang;
      data[k + 3] = Math.min(1, data[k + 3] + amt * Math.max(0, 1 - t * t));
    });
    this.addHeat(d, ang, -2);
  }

  // anomalia: cofanie zniszczeń w obszarze
  heal(d, ang, rate) {
    const data = this.data;
    this._forEach(d, ang, (k, c) => {
      const t = Math.acos(Math.min(1, c)) / ang;
      const f = rate * Math.max(0, 1 - t);
      data[k] -= data[k] * f; data[k + 1] -= data[k + 1] * f; data[k + 2] -= data[k + 2] * f; data[k + 3] -= data[k + 3] * f;
    });
  }

  // wypiętrzenie (stożek wulkanu)
  raise(d, ang, h) {
    const data = this.data;
    this._forEach(d, ang, (k, c) => {
      const t = Math.acos(Math.min(1, c)) / ang;
      if (t < 1) data[k] = Math.max(-0.08, data[k] - h * (1 - t) * (1 - t));
    });
  }

  addHeat(d, ang, amt) {
    const W = this.HW, H = this.HH;
    const b = this._bbox(d, ang * 1.5, W, H);
    const cmin = Math.cos(Math.min(Math.PI, ang * 1.5));
    for (let j = b.y0; j <= b.y1; j++) {
      const sl = this.hRowSin[j], cl = this.hRowCos[j];
      for (let ii = b.x0; ii <= b.x1; ii++) {
        const i = ((ii % W) + W) % W;
        const c = cl * this.hColSin[i] * d.x + sl * d.y + cl * this.hColCos[i] * d.z;
        if (c < cmin) continue;
        const t = Math.acos(Math.min(1, c)) / ang;
        const k = j * W + i;
        this.heat[k] = Math.max(0, Math.min(8, this.heat[k] + amt * Math.exp(-t * t * 1.5)));
        if (this.heat[k] > this.heatMax) this.heatMax = this.heat[k];
      }
    }
    this.heatDirty = true;
  }

  updateHeat(dt) {
    if (this.heatMax <= 0.001) return;
    this.heatTimer += dt;
    if (this.heatTimer < 0.08) return;
    const k = Math.exp(-this.heatTimer * 0.22); this.heatTimer = 0;
    let m = 0; const h = this.heat;
    for (let i = 0; i < h.length; i++) { const v = h[i]; if (v > 0) { const nv = v * k - 0.0006; h[i] = nv > 0 ? nv : 0; if (nv > m) m = nv; } }
    this.heatMax = m; this.heatDirty = true;
  }

  // ---------- przesyłanie do GPU ----------
  upload(renderer) {
    if (this.heatDirty) { this.heatTex.needsUpdate = true; this.heatDirty = false; }
    const d = this.dirty; if (!d) return;
    this.dirty = null;
    const props = renderer.properties.get(this.tex);
    const glTex = props.__webglTexture;
    const area = (d.x1 - d.x0 + 1) * (d.y1 - d.y0 + 1);
    if (!glTex || this.tex.version === 0 || area > this.W * this.H * 0.5) { this.tex.needsUpdate = true; return; }
    const gl = renderer.getContext();
    renderer.state.activeTexture(gl.TEXTURE0 + 15);
    renderer.state.bindTexture(gl.TEXTURE_2D, glTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, this.W);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, d.x0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, d.y0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, d.x0, d.y0, d.x1 - d.x0 + 1, d.y1 - d.y0 + 1, gl.RGBA, gl.FLOAT, this.data);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  }

  // odczyt głębokości (CPU) w kierunku d
  sampleDepth(d) {
    const u = Math.atan2(d.x, d.z) / TAU + 0.5, v = 0.5 - Math.asin(Math.max(-1, Math.min(1, d.y))) / Math.PI;
    const i = Math.min(this.W - 1, Math.max(0, Math.floor(u * this.W))), j = Math.min(this.H - 1, Math.max(0, Math.floor(v * this.H)));
    return this.data[(j * this.W + i) * 4];
  }

  clear() {
    this.data.fill(0); this.heat.fill(0); this.heatMax = 0; this.removed = 0;
    this.tex.needsUpdate = true; this.heatTex.needsUpdate = true; this.dirty = null;
  }

  // ---------- cofanie / ponawianie ----------
  // akcja otwiera się przy pierwszym stemplu i zamyka po chwili ciszy (patrz History)
  _touchAction(x0, x1, y0, y1) {
    const a = this.action; if (!a) return;
    a.touched = performance.now();
    a.x0 = Math.min(a.x0, x0); a.x1 = Math.max(a.x1, x1); a.y0 = Math.min(a.y0, y0); a.y1 = Math.max(a.y1, y1);
  }
  openAction() {
    if (!this.baseline) this.baseline = new Float32Array(this.data.length);
    this.baseline.set(this.data);
    this.action = { x0: 1e9, x1: -1, y0: 1e9, y1: -1, removed0: this.removed };
  }
  closeAction() {
    const a = this.action; this.action = null;
    if (!a || a.x1 < 0) return null;
    const w = a.x1 - a.x0 + 1, h = a.y1 - a.y0 + 1;
    const before = new Float32Array(w * h * 4), after = new Float32Array(w * h * 4);
    for (let j = 0; j < h; j++) {
      const off = ((a.y0 + j) * this.W + a.x0) * 4;
      before.set(this.baseline.subarray(off, off + w * 4), j * w * 4);
      after.set(this.data.subarray(off, off + w * 4), j * w * 4);
    }
    return { x0: a.x0, y0: a.y0, w, h, before, after, removedBefore: a.removed0, removedAfter: this.removed, bytes: before.byteLength * 2 };
  }
  applyRegion(r, which) {
    const src = which === 'before' ? r.before : r.after;
    for (let j = 0; j < r.h; j++) {
      const off = ((r.y0 + j) * this.W + r.x0) * 4;
      this.data.set(src.subarray(j * r.w * 4, (j + 1) * r.w * 4), off);
    }
    this.removed = which === 'before' ? r.removedBefore : r.removedAfter;
    this.tex.needsUpdate = true;
  }
  snapshot() { return { data: this.data.slice(), removed: this.removed, bytes: this.data.byteLength }; }
  restore(s) { this.data.set(s.data); this.removed = s.removed; this.tex.needsUpdate = true; }
}
