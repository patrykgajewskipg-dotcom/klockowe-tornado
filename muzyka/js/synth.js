/* Mini Music Maker – fabryka dźwięków.
   Każdy sampel powstaje tutaj, z równań: modele strun, synteza modalna, FM, formanty głosu.
   Plik działa zarówno w oknie, jak i w Web Workerze. Nie ma tu żadnych cudzych nagrań. */
(function (root) {
'use strict';
const SR = 44100, TAU = Math.PI * 2;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const buf = s => new Float32Array(Math.ceil(s * SR));

/* powtarzalna losowość: ten sam dźwięk przy każdym uruchomieniu */
let seed = 1;
const srand = s => { seed = (s * 2654435761) >>> 0 || 1; };
const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
const nz = () => rnd() * 2 - 1;
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) + 1; };

/* filtr zmiennych stanu (stabilny przy szybkiej modulacji) */
class SVF {
  constructor() { this.a = 0; this.b = 0; this.lp = this.bp = this.hp = 0; this.set(1000, 0.7); }
  set(f, q) {
    const g = Math.tan(Math.PI * clamp(f, 10, SR * 0.46) / SR), k = 1 / q;
    this.k = k; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; return this;
  }
  run(x) {
    const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.lp = v2; this.bp = v1 * this.k; this.hp = x - this.k * v1 - v2; return v2;
  }
}
/* oscylatory bez aliasingu (polyBLEP) */
const blep = (t, d) => t < d ? (t /= d, t + t - t * t - 1) : t > 1 - d ? (t = (t - 1) / d, t * t + t + t + 1) : 0;
class Osc {
  constructor(ph) { this.p = ph === undefined ? rnd() : ph; }
  saw(f) { const d = f / SR; this.p += d; if (this.p >= 1) this.p -= 1; return 2 * this.p - 1 - blep(this.p, d); }
  pulse(f, w) {
    const d = f / SR; this.p += d; if (this.p >= 1) this.p -= 1;
    let q = this.p + 1 - w; if (q >= 1) q -= 1;
    return (this.p < w ? 1 : -1) + blep(this.p, d) - blep(q, d) + (1 - 2 * w);
  }
  tri(f) { const d = f / SR; this.p += d; if (this.p >= 1) this.p -= 1; return 4 * Math.abs(this.p - 0.5) - 1; }
  sin(f) { this.p += f / SR; if (this.p >= 1) this.p -= 1; return Math.sin(TAU * this.p); }
}
const filt = (b, type, f, q) => { const s = new SVF().set(f, q || 0.707), o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) { s.run(b[i]); o[i] = s[type]; } return o; };
const mix = (a, b, g) => { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) a[i] += b[i] * g; return a; };
const addAt = (a, b, t, g) => { const o = Math.round(t * SR), n = Math.min(b.length, a.length - o); for (let i = 0; i < n; i++) a[o + i] += b[i] * g; return a; };
const drive = (b, g) => { for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * g); return b; };
const peakEq = (b, f, q, g) => { const s = new SVF().set(f, q); for (let i = 0; i < b.length; i++) { s.run(b[i]); b[i] += s.bp * g; } return b; };
const ad = (t, a, d) => (t < a ? t / a : 1) * Math.exp(-Math.max(0, t - a) / d);
/* obwiednia po punktach [czas, wartość, ...] */
const kf = (t, p) => {
  if (t <= p[0]) return p[1];
  for (let i = 2; i < p.length; i += 2) if (t < p[i]) { const u = (t - p[i - 2]) / (p[i] - p[i - 2]); return lerp(p[i - 1], p[i + 1], u * u * (3 - 2 * u)); }
  return p[p.length - 1];
};
const warp = (b, fn) => { /* odtworzenie z falującą prędkością: wibrato, podciągnięcia */
  const o = new Float32Array(b.length); let pos = 0;
  for (let i = 0; i < o.length; i++) { const k = pos | 0; if (k + 1 >= b.length) break; o[i] = b[k] + (b[k + 1] - b[k]) * (pos - k); pos += fn(i / SR); }
  return o;
};

/* --- struna (Karplus-Strong ze strojeniem wszechprzepustowym) --- */
function string(f, dur, o) {
  const out = buf(dur), damp = o.damp, loss = Math.pow(10, -3 / (f * o.t60));
  const w = TAU * f / SR;
  const dl = Math.atan2(damp * Math.sin(w), 1 - damp * Math.cos(w)) / w; // opóźnienie filtra strat
  const total = SR / f - dl; let N = Math.floor(total - 0.3); const fr = total - N, c = (1 - fr) / (1 + fr);
  const line = new Float32Array(N), ex = new Float32Array(N);
  let lp = 0; const br = o.bright;
  for (let i = 0; i < N; i++) { lp += (nz() - lp) * br; ex[i] = lp; }
  const pk = Math.max(1, Math.round(N * (o.pos || 0.2)));
  let m = 0;
  for (let i = 0; i < N; i++) { line[i] = ex[i] - ex[(i + N - pk) % N]; m += line[i]; }
  m /= N; for (let i = 0; i < N; i++) line[i] -= m;
  let p = 0, z = 0, ax = 0, ay = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[p];
    z = (1 - damp) * x + damp * z;
    const y = c * z + ax - c * ay; ax = z; ay = y;
    line[p] = y * loss; out[i] = x; if (++p >= N) p = 0;
  }
  return out;
}
/* --- suma tłumionych drgań własnych (pianino, marimba, dzwonki) --- */
function modal(out, f, modes) {
  for (const [ratio, amp, tau, ph] of modes) {
    const w = TAU * f * ratio / SR; if (w > 2.9) continue;
    const r = Math.exp(-1 / (tau * SR)), c = 2 * r * Math.cos(w), r2 = r * r, p0 = ph || 0;
    let y2 = amp * Math.sin(p0 - w * 2) / (r * r), y1 = amp * Math.sin(p0 - w) / r;
    for (let i = 0; i < out.length; i++) { const y = c * y1 - r2 * y2; out[i] += y; y2 = y1; y1 = y; }
  }
  return out;
}
/* --- głos: krtań + cztery ruchome formanty --- */
const V = { a: [850, 1250, 2750], e: [540, 1900, 2700], i: [320, 2350, 3100], o: [520, 900, 2650], u: [350, 720, 2500], m: [270, 1000, 2300], l: [370, 1250, 2800], y: [400, 1500, 2500] };
function voice(dur, o) {
  /* o.p – wysokość [t,hz..]; o.v – samogłoski [t,'a',..]; o.g – głośność; o.n – szum/oddech; o.s – skala formantów */
  const out = buf(dur), F = [0, 1, 2, 3].map(() => new SVF()), osc = new Osc(0), s = o.s || 1;
  const tr = [0, 1, 2].map(k => o.v.map((x, i) => i % 2 ? (Array.isArray(x) ? x : V[x])[k] : x));
  const vib = o.vib === undefined ? 0.012 : o.vib, vr = 5 + rnd(), vp = rnd() * 6, q = o.q || 1;
  let tilt = 0, jit = 0, f0 = 200; const tl = o.tilt || 0.35, G = o.fg || [1, 0.62, 0.36, 0.16];
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    if (!(i & 15)) {
      jit += (nz() - jit) * 0.08;
      f0 = kf(t, o.p) * (1 + vib * Math.sin(TAU * vr * t + vp) * Math.min(1, t * 4) + jit * (o.jit || 0.012));
      const a = kf(t, tr[0]) * s, b = kf(t, tr[1]) * s, c = kf(t, tr[2]) * s;
      F[0].set(Math.max(a, f0 * 0.95), a / (90 * q)); F[1].set(b, b / (110 * q)); F[2].set(c, c / (170 * q)); F[3].set(3700 * s, 12);
    }
    const n = o.n ? kf(t, o.n) : 0.03;
    const src = osc.saw(f0); tilt += (src - tilt) * tl;
    const x = tilt * (1 - Math.min(0.9, n)) + nz() * n * 0.8;
    let y = 0; for (let k = 0; k < 4; k++) { F[k].run(x); y += F[k].bp * G[k]; }
    out[i] = (y + tilt * 0.06) * kf(t, o.g);
  }
  return out;
}
const semis = (p, s) => p.map((x, i) => i % 2 ? x * Math.pow(2, s / 12) : x);
function crowd(dur, n, o) { /* kilka osób naraz, stereo */
  const L = buf(dur), R = buf(dur);
  for (let k = 0; k < n; k++) {
    const v = voice(dur, Object.assign({}, o, { p: semis(o.p, (k - (n - 1) / 2) * (o.spread || 0.16)), s: (o.s || 1) * (1 + (k - (n - 1) / 2) * 0.035) }));
    const d = k * 0.006 + rnd() * 0.004, pan = n > 1 ? k / (n - 1) : 0.5;
    addAt(L, v, d, 1 - pan * 0.7); addAt(R, v, d, 0.3 + pan * 0.7);
  }
  return [L, R];
}

/* ===== PERKUSJA ===== */
function metal(dur, base, tau, hpf, nzAmt, seedRat) {
  const o = buf(dur), r = seedRat || [2, 3, 4.16, 5.43, 6.79, 8.21], os = r.map(() => new Osc()), h = new SVF().set(hpf, 0.8), h2 = new SVF().set(hpf, 0.7);
  for (let i = 0; i < o.length; i++) { let x = 0; for (let k = 0; k < 6; k++) x += os[k].pulse(base * r[k], 0.5); h.run(x / 6 + nz() * nzAmt); h2.run(h.hp); o[i] = h2.hp * ad(i / SR, 0.0008, tau); }
  return o;
}
function kick(dur, f0, f1, pt, tau, click, dr) {
  const o = buf(dur); let p = 0; const hp = new SVF().set(2500, 0.7);
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, f = f1 + (f0 - f1) * Math.exp(-t / pt) + 160 * Math.exp(-t / 0.004); p += f / SR;
    hp.run(nz()); o[i] = Math.tanh(Math.sin(TAU * p) * ad(t, 0.001, tau) * dr) + hp.bp * click * Math.exp(-t / 0.004);
  }
  return o;
}
function tom(f) {
  const o = buf(0.7); let p = 0, p2 = 0; const lp = new SVF().set(1800, 0.7);
  for (let i = 0; i < o.length; i++) { const t = i / SR, k = 1 + 0.45 * Math.exp(-t / 0.035); p += f * k / SR; p2 += f * 1.59 * k / SR; lp.run(nz()); o[i] = Math.tanh((Math.sin(TAU * p) * ad(t, 0.001, 0.2) + Math.sin(TAU * p2) * 0.35 * ad(t, 0.001, 0.07)) * 1.5) + lp.lp * 0.7 * Math.exp(-t / 0.018); }
  return o;
}
function snare(body, tau, hpf, crack) {
  const o = buf(0.5), h = new SVF().set(hpf, 0.7), b = new SVF().set(3400, 0.9); let p = 0, p2 = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, k = 1 + 0.5 * Math.exp(-t / 0.012); p += body * k / SR; p2 += body * 1.78 * k / SR;
    const n = nz(); h.run(n); b.run(n);
    o[i] = Math.tanh(((Math.sin(TAU * p) * 0.8 + Math.sin(TAU * p2) * 0.4) * ad(t, 0.0008, 0.075) + (h.hp * 0.5 + b.bp * 0.55) * ad(t, 0.001, tau)) * 1.5 + h.hp * crack * Math.exp(-t / 0.005));
  }
  return o;
}
function clap(tau) {
  const mk = () => { const o = buf(0.45), b = new SVF().set(1250, 1.6), h = new SVF().set(700, 0.7); for (let i = 0; i < o.length; i++) { const t = i / SR; let e = 0; for (const s of [0, 0.011, 0.021]) if (t >= s) e = Math.max(e, Math.exp(-(t - s) / 0.004)); if (t > 0.03) e = Math.max(e, 0.85 * Math.exp(-(t - 0.03) / tau)); const n = nz(); b.run(n); h.run(b.bp * 1.8 + n * 0.25); o[i] = Math.tanh(h.hp * e * 2); } return o; };
  return [mk(), mk()];
}
function cymbal(dur, tau, bright) {
  const mk = () => { const a = metal(dur, 410 + rnd() * 25, tau, 3200, 0.9), n = buf(dur), b = new SVF(); for (let i = 0; i < n.length; i++) { const t = i / SR; if (!(i & 31)) b.set(lerp(9000, 4200, Math.min(1, t / tau)), 0.6); b.run(nz()); n[i] = b.bp * ad(t, 0.002, tau * 0.8) * bright; } return mix(n, a, 0.55); };
  return [mk(), mk()];
}

/* ===== INSTRUMENTY STROJONE: f = częstotliwość, d = długość ===== */
const PITCHED = {
  piano: { roots: [36, 41, 46, 51, 55, 59, 63, 67, 71, 75, 79, 84], d: 2.6, rel: 0.12, fn(f, d) {
    const L = buf(d), R = buf(d), B = 0.00035 * Math.pow(f / 260, 0.9), n = Math.min(26, Math.floor(11000 / f)), dk = 2.4 * Math.pow(260 / f, 0.55);
    const ml = [], mr = [];
    for (let k = 1; k <= n; k++) {
      const r = k * Math.sqrt(1 + B * k * k), a = Math.abs(Math.sin(k * Math.PI / 8.3)) / Math.pow(k, 0.75) * Math.exp(-k * f / 4200), t = dk / (1 + 0.22 * k);
      const dt = 1 + 0.00035 * (1 + rnd());
      ml.push([r, a * 0.7, t * 0.28], [r * dt, a * 0.45, t]); mr.push([r * dt, a * 0.7, t * 0.3], [r / dt, a * 0.42, t * 0.95]);
    }
    modal(L, f, ml); modal(R, f, mr);
    const h = new SVF().set(900, 0.7); for (let i = 0; i < 0.05 * SR; i++) { h.run(nz()); const x = h.lp * 0.35 * Math.exp(-i / SR / 0.009); L[i] += x; R[i] += x; }
    for (let i = 0; i < 60; i++) { L[i] *= i / 60; R[i] *= i / 60; } return [L, R]; } },
  epiano: { roots: [45, 51, 57, 63, 69, 75], d: 2.4, rel: 0.12, fn(f, d) { const o = buf(d); for (let i = 0; i < o.length; i++) { const t = i / SR, w = TAU * f * t; o[i] = Math.sin(w + (1.5 * Math.exp(-t / 0.5) + 0.2) * Math.sin(w)) * ad(t, 0.002, 1.1) + 0.22 * Math.sin(w + 1.2 * Math.exp(-t / 0.06) * Math.sin(14 * w)) * Math.exp(-t / 0.14); } const L = new Float32Array(o), R = new Float32Array(o); for (let i = 0; i < o.length; i++) { const m = 0.22 * Math.sin(TAU * 4.8 * i / SR); L[i] *= 1 + m; R[i] *= 1 - m; } return [L, R]; } },
  guitar: { roots: [40, 44, 48, 52, 56, 60, 64, 68, 72, 76], d: 2.2, rel: 0.1, fn(f, d) { const s = string(f, d, { damp: 0.16, t60: 3.4 * Math.pow(200 / f, 0.4), bright: 0.62, pos: 0.17 }); const b = mix(filt(s, 'hp', 75), filt(s, 'bp', 112, 3), 0.5); mix(b, filt(s, 'bp', 225, 3), 0.4); peakEq(b, 4200, 0.8, 0.5); return [b]; } },
  clean: { roots: [45, 50, 55, 60, 65, 70, 75], d: 1.5, rel: 0.06, fn(f, d) { const s = string(f, d, { damp: 0.22, t60: 2.2, bright: 0.75, pos: 0.11 }); drive(s, 1.4); peakEq(s, 2300, 1.1, 0.9); const b = filt(filt(s, 'hp', 130), 'lp', 5200); const R = buf(d); for (let i = 0; i < b.length; i++) { const p = i - SR * (0.012 + 0.003 * Math.sin(TAU * 0.9 * i / SR)), k = p | 0; R[i] = p > 1 ? (b[k] + (b[k + 1] - b[k]) * (p - k)) * 0.6 + b[i] * 0.5 : b[i] * 0.5; } return [b, R]; } },
  power: { roots: [40, 43, 46, 49, 52], d: 2.6, rel: 0.05, fn(f, d) { /* kwinta + oktawa przez wzmacniacz: dwie gitary w stereo */
    return [0, 1].map(k => { const s = string(f * (1 + k * 0.0016), d, { damp: 0.2, t60: 7, bright: 0.6, pos: 0.13 }); mix(s, string(f * 1.4983 * (1 - k * 0.0012), d, { damp: 0.2, t60: 6, bright: 0.6, pos: 0.15 }), 0.8); mix(s, string(f * 2.001, d, { damp: 0.22, t60: 5, bright: 0.5, pos: 0.12 }), 0.5);
      let x = filt(filt(s, 'hp', 110), 'lp', 4500); drive(x, 5); peakEq(x, 750, 0.8, -0.35); drive(x, 1.6); x = filt(filt(x, 'lp', 4300, 0.9), 'lp', 5200); peakEq(x, 2600, 1.3, 0.7); peakEq(x, 120, 1, 0.5); return filt(x, 'hp', 70); }); } },
  mute: { roots: [40, 43, 46, 49, 52], d: 0.4, rel: 0.04, fn(f, d) { return [0, 1].map(k => { const s = string(f * (1 + k * 0.0015), d, { damp: 0.5, t60: 0.5, bright: 0.5, pos: 0.12 }); mix(s, string(f * 1.4983, d, { damp: 0.5, t60: 0.45, bright: 0.5, pos: 0.12 }), 0.7); let x = filt(s, 'hp', 70); drive(x, 6); x = filt(filt(x, 'lp', 3200, 0.9), 'lp', 4000); return peakEq(x, 130, 1, 0.8); }); } },
  solo: { roots: [57, 61, 65, 69, 73, 77, 81], d: 2.0, rel: 0.08, fn(f, d) { let s = string(f, d, { damp: 0.12, t60: 9, bright: 0.6, pos: 0.14 }); s = warp(s, t => (1 - 0.022 * Math.exp(-t / 0.035)) * (1 + 0.0075 * Math.sin(TAU * 5.6 * t) * clamp((t - 0.22) * 4, 0, 1))); s = filt(filt(s, 'hp', 180), 'lp', 3500); drive(s, 9); s = filt(filt(s, 'lp', 4000, 1), 'lp', 5000); return [peakEq(s, 1400, 1, 0.8)]; } },
  strings: { roots: [43, 49, 55, 60, 65, 70, 75, 80], d: 3.9, rel: 0.28, fn(f, d) { const L = buf(d), R = buf(d), n = 7;
    for (let k = 0; k < n; k++) { const o = new Osc(), det = Math.pow(2, ((k - 3) * 4.2 + nz() * 2) / 1200), vr = 4.8 + rnd() * 1.2, vp = rnd() * 6, pan = k / (n - 1), at = 0.07 + rnd() * 0.06; for (let i = 0; i < L.length; i++) { const t = i / SR, x = o.saw(f * det * (1 + 0.0034 * Math.sin(TAU * vr * t + vp) * Math.min(1, t * 2.5))) * (1 - Math.exp(-t / at)); L[i] += x * (1 - pan * 0.8); R[i] += x * (0.2 + pan * 0.8); } }
    return [L, R].map(b => { b = filt(b, 'lp', clamp(f * 7, 1800, 4200), 0.6); peakEq(b, 480, 1.5, 0.35); peakEq(b, 2600, 1.5, 0.3); return filt(b, 'hp', Math.min(180, f * 0.7)); }); } },
  pizz: { roots: [48, 54, 60, 66, 72, 78], d: 0.8, rel: 0.1, fn(f, d) { const s = string(f, d, { damp: 0.42, t60: 0.7, bright: 0.45, pos: 0.25 }); const b = filt(s, 'hp', 90); mix(b, filt(s, 'bp', 290, 2), 0.8); return [mix(b, filt(s, 'bp', 520, 2), 0.5)]; } },
  brass: { roots: [52, 57, 62, 67, 72, 77], d: 1.7, rel: 0.08, fn(f, d) { const L = buf(d), R = buf(d); for (let k = 0; k < 4; k++) { const o = new Osc(), s = new SVF(), det = Math.pow(2, ((k - 1.5) * 5) / 1200), dl = k * 0.006, p = k / 3; for (let i = 0; i < L.length; i++) { const t = Math.max(0, i / SR - dl); const e = t < 0.07 ? t / 0.07 : 0.72 + 0.28 * Math.exp(-(t - 0.07) / 0.18); if (!(i & 15)) s.set(250 + f * 7.5 * e * e, 0.9); const x = s.run(o.saw(f * det * (1 - 0.03 * Math.exp(-t / 0.022)) * (1 + 0.003 * Math.sin(TAU * 5.2 * t) * clamp(t * 2 - 0.5, 0, 1)))) * e * Math.min(1, t / 0.012); L[i] += x * (1 - p * 0.6); R[i] += x * (0.4 + p * 0.6); } } return [L, R].map(b => peakEq(b, 1500, 1.2, 0.45)); } },
  tuba: { roots: [31, 36, 41, 46], d: 0.9, rel: 0.08, fn(f, d) { const o = buf(d), s = new SVF(), a = new Osc(0), b = new Osc(0.1); for (let i = 0; i < o.length; i++) { const t = i / SR, e = t < 0.04 ? t / 0.04 : 0.6 + 0.4 * Math.exp(-(t - 0.04) / 0.15); if (!(i & 15)) s.set(120 + f * 7 * e, 1.1); o[i] = Math.tanh(s.run(a.saw(f * (1 - 0.05 * Math.exp(-t / 0.02))) * 0.8 + b.pulse(f * 1.002, 0.4) * 0.3) * e * 1.6); } return [o]; } },
  marimba: { roots: [53, 59, 65, 71, 77, 83], d: 1.0, rel: 0.2, fn(f, d) { const o = buf(d), k = Math.pow(300 / f, 0.4); modal(o, f, [[1, 1, 0.34 * k], [3.95, 0.32, 0.09 * k], [9.6, 0.14, 0.035]]); const b = new SVF().set(1900, 1); for (let i = 0; i < 900; i++) { b.run(nz()); o[i] = (o[i] + b.bp * 0.35 * Math.exp(-i / 130)) * Math.min(1, i / 25); } return [o]; } },
  musicbox: { roots: [67, 73, 79, 85, 91], d: 1.8, rel: 0.4, fn(f, d) { const o = buf(d); modal(o, f, [[1, 1, 0.75], [1.003, 0.35, 0.9], [2.01, 0.2, 0.4], [4.1, 0.3, 0.12], [6.3, 0.2, 0.09], [10.2, 0.1, 0.03]]); for (let i = 0; i < 40; i++) o[i] *= i / 40; return [o]; } },
  bell: { roots: [57, 63, 69, 75, 81], d: 2.2, rel: 0.4, fn(f, d) { const mk = k => { const o = buf(d); for (let i = 0; i < o.length; i++) { const t = i / SR, w = TAU * f * t * (1 + k * 0.0012); o[i] = Math.sin(w + 2.1 * Math.exp(-t / 0.45) * Math.sin(w * 3.5)) * ad(t, 0.002, 0.8) + 0.35 * Math.sin(w * 2 + 0.8 * Math.exp(-t / 0.2) * Math.sin(w * 7)) * ad(t, 0.002, 0.35); } return o; }; return [mk(-1), mk(1)]; } },
  saw: { roots: [48, 54, 60, 66, 72, 78, 84], d: 1.9, rel: 0.1, fn(f, d) { const L = buf(d), R = buf(d), c = [-17, -10, -4, 0, 5, 11, 18]; c.forEach((ct, k) => { const o = new Osc(), det = Math.pow(2, ct / 1200), p = (k * 3 % 7) / 6, g = ct ? 0.75 : 1; for (let i = 0; i < L.length; i++) { const x = o.saw(f * det) * g; L[i] += x * (1 - p); R[i] += x * p; } }); return [L, R].map(b => { const s = new SVF(), h = new SVF().set(f * 0.8, 0.7); for (let i = 0; i < b.length; i++) { const t = i / SR; if (!(i & 31)) s.set(2200 + 7500 * Math.exp(-t / 0.35), 0.75); h.run(s.run(b[i])); b[i] = h.hp * ad(t, 0.004, 2.2); } return b; }); } },
  lead: { roots: [57, 63, 69, 75, 81], d: 1.9, rel: 0.08, fn(f, d) { const o = buf(d), a = new Osc(0), b = new Osc(0.3), c = new Osc(0), s = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / SR, v = 1 + 0.0055 * Math.sin(TAU * 5.5 * t) * clamp((t - 0.15) * 4, 0, 1), g = f * v * (1 - 0.04 * Math.exp(-t / 0.018)); if (!(i & 15)) s.set(1300 + 5200 * Math.exp(-t / 0.25), 1.6); o[i] = Math.tanh(s.run(a.saw(g) * 0.6 + b.saw(g * 1.006) * 0.5 + c.pulse(g * 0.5, 0.5) * 0.25) * 1.3) * ad(t, 0.005, 3); } return [o]; } },
  pluck: { roots: [48, 54, 60, 66, 72, 78, 84], d: 0.9, rel: 0.1, fn(f, d) { return [-1, 1].map(k => { const o = buf(d), a = new Osc(), b = new Osc(), s = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / SR; if (!(i & 7)) s.set(f * 1.2 + 6500 * Math.exp(-t / 0.055) + 900 * Math.exp(-t / 0.3), 1.8); o[i] = s.run(a.saw(f * (1 + k * 0.003)) * 0.6 + b.pulse(f * (1 - k * 0.002), 0.35) * 0.45) * ad(t, 0.002, 0.28); } return o; }); } },
  pad: { roots: [45, 51, 57, 63, 69, 75], d: 4.1, rel: 0.45, fn(f, d) { const L = buf(d), R = buf(d); for (let k = 0; k < 6; k++) { const o = new Osc(), det = Math.pow(2, (k - 2.5) * 5 / 1200), p = (k * 2 % 5) / 4, sub = k === 5 ? 0.5 : 1, r = 0.2 + rnd() * 0.3; for (let i = 0; i < L.length; i++) { const t = i / SR, x = k & 1 ? o.pulse(f * det * sub, 0.5 + 0.28 * Math.sin(TAU * r * t + k)) * 0.6 : o.saw(f * det); L[i] += x * (1 - p); R[i] += x * p; } } return [L, R].map((b, c) => { const s = new SVF(), s2 = new SVF(); for (let i = 0; i < b.length; i++) { const t = i / SR; if (!(i & 31)) { const fc = 650 + 1100 * (0.5 - 0.5 * Math.cos(TAU * t / 4 + c * 0.6)); s.set(fc, 1.1); s2.set(fc * 2, 0.6); } b[i] = s2.run(s.run(b[i])) * (1 - Math.exp(-t / 0.14)); } return b; }); } },
  chip: { roots: [60, 66, 72, 78, 84, 90], d: 0.8, rel: 0.03, fn(f, d) { const o = buf(d), a = new Osc(0); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = a.pulse(f * (1 + 0.006 * Math.sin(TAU * 6 * t) * clamp(t * 5 - 0.8, 0, 1)), t < 0.03 ? 0.5 : 0.25) * ad(t, 0.001, 0.5); } return [filt(o, 'lp', 9000)]; } },
  organ: { roots: [48, 54, 60, 66, 72], d: 1.0, rel: 0.05, fn(f, d) { const mk = k => { const o = buf(d); for (let i = 0; i < o.length; i++) { const t = i / SR, w = TAU * f * t; let x = 0; [[0.5, 0.5], [1, 1], [2, 0.7], [3, 0.5], [4, 0.28], [6, 0.18]].forEach(([r, g], j) => { x += g * Math.sin(w * r + j * k * 0.7 + 0.3 * Math.sin(TAU * 6 * t + k)); }); o[i] = Math.tanh(x * 0.6) * ad(t, 0.003, 0.5) + (t < 0.006 ? nz() * 0.2 : 0); } return o; }; return [mk(0), mk(1)]; } },
  ebass: { roots: [33, 38, 43, 48], d: 1.1, rel: 0.05, fn(f, d) { const o = buf(d), a = new Osc(0), b = new Osc(0.4), c = new Osc(0), s = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / SR; if (!(i & 7)) s.set(220 + 2800 * Math.exp(-t / 0.09) + 500 * Math.exp(-t / 0.5), 1.5); o[i] = Math.tanh((s.run(a.saw(f) * 0.5 + b.saw(f * 1.006) * 0.5) + c.sin(f) * 0.6) * 1.7) * ad(t, 0.002, 1.2); } return [o]; } },
  fbass: { roots: [28, 33, 38, 43, 48], d: 1.6, rel: 0.06, fn(f, d) { const s = string(f, d, { damp: 0.55, t60: 3, bright: 0.3, pos: 0.22 }); const o = filt(s, 'lp', 2600); peakEq(o, 100, 0.8, 0.5); peakEq(o, 800, 1, 0.6); const n = new SVF().set(1500, 1); for (let i = 0; i < 700; i++) { n.run(nz()); o[i] += n.bp * 0.12 * Math.exp(-i / 160); } return [drive(o, 1.5)]; } },
  pbass: { roots: [28, 33, 38, 43, 48], d: 1.0, rel: 0.04, fn(f, d) { const s = string(f, d, { damp: 0.3, t60: 2.4, bright: 0.7, pos: 0.1 }); drive(s, 2.6); const o = filt(s, 'lp', 3000, 0.8); peakEq(o, 90, 0.8, 0.5); return [peakEq(o, 1100, 1, 0.5)]; } },
  slap: { roots: [33, 38, 43, 48, 53], d: 0.9, rel: 0.04, fn(f, d) { const s = string(f, d, { damp: 0.12, t60: 1.8, bright: 0.95, pos: 0.07 }); drive(s, 2); const o = mix(filt(s, 'lp', 500), filt(s, 'bp', 2800, 0.8), 0.9); return [peakEq(o, 85, 0.8, 0.8)]; } },
  ubass: { roots: [31, 36, 41, 46], d: 1.0, rel: 0.08, fn(f, d) { const s = string(f, d, { damp: 0.62, t60: 1.5, bright: 0.28, pos: 0.3 }); const o = filt(s, 'hp', 35); mix(o, filt(s, 'bp', 160, 2), 0.7); peakEq(o, 650, 1, 0.6); const n = new SVF().set(700, 1); for (let i = 0; i < 1200; i++) { n.run(nz()); o[i] += n.bp * 0.25 * Math.exp(-i / 250); } return [drive(o, 1.3)]; } },
  sub: { roots: [31, 36, 41, 46], d: 2.6, rel: 0.08, fn(f, d) { const o = buf(d); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += f * (1 + 1.2 * Math.exp(-t / 0.018)) / SR; const x = Math.sin(TAU * p); o[i] = (Math.tanh(x * 2.1) + 0.22 * Math.sin(TAU * p * 2) + 0.12 * Math.sin(TAU * p * 3)) * ad(t, 0.003, 1.7); } return [o]; } },
  acid: { roots: [33, 38, 43, 48, 53], d: 0.6, rel: 0.03, fn(f, d) { const o = buf(d), a = new Osc(0), s = new SVF(), s2 = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / SR; if (!(i & 3)) { const fc = 260 + 2900 * Math.exp(-t / 0.085); s.set(fc, 5.5); s2.set(fc * 1.4, 0.7); } o[i] = Math.tanh(s2.run(s.run(a.saw(f))) * 1.7) * ad(t, 0.002, 0.5); } return [o]; } },
  growl: { roots: [33, 38, 43], d: 1.0, rel: 0.04, fn(f, d) { const o = buf(d), a = new Osc(0), b = new Osc(0.5), c = new Osc(0), s = new SVF(), f2 = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / SR, e = Math.sin(Math.PI * Math.min(1, t / 0.28)); if (!(i & 7)) { s.set(180 + 2300 * e * e, 2.6); f2.set(500 + 900 * e, 5); } const x = Math.tanh((a.saw(f) + b.saw(f * 1.011) + Math.sin(TAU * f * t + 3 * e * Math.sin(TAU * f * 2 * t)) * 0.7) * 0.9); s.run(x); f2.run(x); o[i] = Math.tanh((s.lp + f2.bp * 0.8) * 1.5) * (0.25 + 0.75 * e) * 0.9 + c.sin(f) * 0.5; } return [o]; } },
  ooh: { roots: [50, 55, 60, 65, 70, 75], d: 3.9, rel: 0.3, fn: (f, d) => crowd(d, 4, { p: [0, f * 0.985, 0.12, f], v: [0, 'u', 0.5, [390, 780, 2500], d, 'u'], g: [0, 0, 0.16, 1, d, 1], n: [0, 0.12, 0.3, 0.05], spread: 0.11, s: 1.05, fg: [1, 0.5, 0.16, 0.06] }) },
  aah: { roots: [50, 55, 60, 65, 70, 75], d: 3.9, rel: 0.3, fn: (f, d) => crowd(d, 5, { p: [0, f * 0.98, 0.1, f], v: [0, 'o', 0.25, 'a', d, 'a'], g: [0, 0, 0.13, 1, d, 1], n: [0, 0.14, 0.3, 0.05], spread: 0.07, s: 1.06 }) },
  la: { roots: [57, 62, 67, 72, 77], d: 0.9, rel: 0.1, fn: (f, d) => crowd(d, 2, { p: [0, f * 0.96, 0.06, f], v: [0, 'l', 0.05, 'l', 0.11, 'a', d, 'a'], g: [0, 0, 0.02, 0.4, 0.06, 0.45, 0.11, 1, 0.5, 0.75, d, 0.3], spread: 0.14, s: 1.15 }) },
  doo: { roots: [55, 60, 65, 70, 75], d: 0.7, rel: 0.08, fn: (f, d) => crowd(d, 2, { p: [0, f * 0.94, 0.05, f], v: [0, [300, 1750, 2700], 0.07, 'u', d, 'u'], g: [0, 0, 0.008, 0.9, 0.3, 0.8, d, 0.1], n: [0, 0.4, 0.025, 0.03], spread: 0.12, s: 1.08 }) },
  bee: { roots: [55, 60, 65, 70, 75], d: 0.6, rel: 0.08, fn: (f, d) => crowd(d, 2, { p: [0, f * 0.94, 0.05, f], v: [0, [280, 900, 2300], 0.05, 'i', d, 'i'], g: [0, 0, 0.008, 0.9, 0.3, 0.7, d, 0.1], n: [0, 0.2, 0.02, 0.03], spread: 0.12, s: 1.08 }) },
  robo: { roots: [45, 50, 55, 60, 65], d: 0.5, rel: 0.03, fn(f, d) { const b = voice(d, { p: [0, f], v: [0, 'u', 0.1, 'a', 0.22, 'i', 0.34, 'o'], g: [0, 0, 0.005, 1, d, 0.9], n: [0, 0.01], vib: 0, jit: 0, q: 0.6, tilt: 0.7 }); const o = buf(d), D = Math.round(SR * 0.0083); for (let i = 0; i < b.length; i++) o[i] = Math.tanh((b[i] + (i > D ? o[i - D] * 0.5 : 0)) * 1.6) * (0.7 + 0.3 * Math.sign(Math.sin(TAU * 55 * i / SR))); return [filt(o, 'lp', 7000)]; } },
  /* --- druga porcja instrumentów --- */
  flute: { roots: [60, 66, 72, 78, 84], d: 1.7, rel: 0.09, fn(f, d) { const o = buf(d), b = new SVF().set(f * 2, 3), h = new SVF().set(3500, 0.8); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR, v = Math.sin(TAU * 5.1 * t) * clamp((t - 0.2) * 3, 0, 1), e = Math.min(1, t / 0.055); p += f * (1 + 0.004 * v - 0.02 * Math.exp(-t / 0.02)) / SR; const w = TAU * p, n = nz(); b.run(n); h.run(n); o[i] = (Math.sin(w) + 0.34 * Math.sin(2 * w + 0.4) + 0.13 * Math.sin(3 * w) + 0.04 * Math.sin(4 * w)) * e * (1 + 0.1 * v) + (b.bp * 0.22 + h.bp * 0.09) * (0.35 + 1.6 * Math.exp(-t / 0.04)) * e; } return [o]; } },
  accord: { roots: [48, 54, 60, 66, 72, 78], d: 1.5, rel: 0.06, fn(f, d) { return [0, 1].map(c => { const a = new Osc(), b = new Osc(), e = new Osc(), s = new SVF().set(3800, 0.7), o = buf(d), k = c ? 1 : -1; for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = s.run(a.pulse(f, 0.3) * 0.6 + b.pulse(f * (1 + 0.0065 * k), 0.24) * 0.6 + e.saw(f * 2.003) * 0.22) * Math.min(1, t / 0.03) * (0.88 + 0.12 * Math.sin(TAU * 0.7 * t)); } return peakEq(filt(o, 'hp', 160), 1500, 1, 0.4); }); } },
  banjo: { roots: [55, 60, 65, 70, 75, 80], d: 1.0, rel: 0.08, fn(f, d) { const s = string(f, d, { damp: 0.1, t60: 0.85, bright: 0.95, pos: 0.07 }); const b = filt(s, 'hp', 220); mix(b, filt(s, 'bp', 720, 2.5), 0.9); peakEq(b, 2900, 1.2, 0.7); return [b]; } },
  sitar: { roots: [50, 56, 62, 68, 74], d: 1.9, rel: 0.12, fn(f, d) { let s = string(f, d, { damp: 0.08, t60: 4, bright: 0.9, pos: 0.06 }); s = warp(s, t => 1 + 0.028 * Math.exp(-Math.pow((t - 0.1) / 0.06, 2))); const b = filt(s, 'hp', 900), z = new Float32Array(b); for (let i = 0; i < z.length; i++) z[i] = Math.tanh(Math.max(0, b[i] * 5)) * 0.4; mix(s, filt(z, 'bp', 2600, 0.7), 1); const y = string(f * 1.4983, d, { damp: 0.2, t60: 5, bright: 0.4, pos: 0.3 }); mix(s, y, 0.14); return [peakEq(s, 1800, 1.5, 0.8)]; } },
  harp: { roots: [55, 60, 65, 70, 75, 80, 85], d: 1.9, rel: 0.4, fn(f, d) { const s = string(f, d, { damp: 0.28, t60: 2.6, bright: 0.42, pos: 0.46 }); mix(s, filt(s, 'bp', 240, 2), 0.4); return [filt(s, 'hp', 100)]; } },
  sax: { roots: [50, 56, 62, 68, 74], d: 1.7, rel: 0.07, fn(f, d) { const o = buf(d), a = new Osc(0), b = new Osc(0.2), F = [[620, 3, 1], [1350, 4, 0.75], [2700, 4, 0.45]].map(x => [new SVF().set(x[0], x[1]), x[2]]), l = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / SR, e = t < 0.045 ? t / 0.045 : 0.8 + 0.2 * Math.exp(-(t - 0.045) / 0.15), v = 1 + 0.005 * Math.sin(TAU * 5 * t) * clamp((t - 0.25) * 3, 0, 1) - 0.045 * Math.exp(-t / 0.03); if (!(i & 15)) l.set(700 + f * 6 * e, 0.8); let x = a.saw(f * v) * 0.8 + b.pulse(f * v, 0.28) * 0.35; x = Math.tanh(x * 1.6 * (1 + 0.12 * Math.sin(TAU * 78 * t) * Math.exp(-t / 0.25))) + nz() * 0.09 * e; l.run(x); let y = l.lp * 0.5; for (const [q, g] of F) { q.run(l.lp); y += q.bp * g; } o[i] = y * e; } return [filt(o, 'hp', 120)]; } },
  uku: { roots: [57, 62, 67, 72, 77], d: 1.1, rel: 0.08, fn(f, d) { const s = string(f, d, { damp: 0.3, t60: 1.0, bright: 0.5, pos: 0.24 }); const b = mix(filt(s, 'hp', 150), filt(s, 'bp', 290, 3), 0.8); return [mix(b, filt(s, 'bp', 580, 3), 0.4)]; } },
  violin: { roots: [57, 63, 69, 75, 81], d: 2.0, rel: 0.1, fn(f, d) { const o = buf(d), a = new Osc(0), F = [[290, 6, 0.5], [470, 5, 0.7], [1050, 3, 0.5], [2900, 2, 0.7]].map(x => [new SVF().set(x[0], x[1]), x[2]]), l = new SVF().set(6500, 0.7); for (let i = 0; i < o.length; i++) { const t = i / SR, v = 1 + 0.0078 * Math.sin(TAU * 5.7 * t) * clamp((t - 0.12) * 4, 0, 1) - 0.02 * Math.exp(-t / 0.03), e = Math.min(1, t / 0.07); const x = l.run(a.saw(f * v) + nz() * 0.05); let y = x * 0.35; for (const [q, g] of F) { q.run(x); y += q.bp * g; } o[i] = y * e; } return [filt(o, 'hp', 170)]; } },
  there: { roots: [57, 64, 71, 78], d: 2.0, rel: 0.15, fn(f, d) { const o = buf(d); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR, g = f * (1 - 0.22 * Math.exp(-t / 0.06)) * (1 + 0.017 * Math.sin(TAU * 6.2 * t) * clamp(t * 4, 0, 1)); p += g / SR; const w = TAU * p; o[i] = (Math.sin(w) + 0.3 * Math.sin(2 * w) + 0.14 * Math.sin(3 * w) + 0.05 * Math.sin(5 * w)) * Math.min(1, t / 0.06); } return [o]; } },
  glass: { roots: [64, 70, 76, 82], d: 2.4, rel: 0.5, fn(f, d) { return [0, 1].map(k => { const o = buf(d); modal(o, f, [[1, 1, 1.5], [1.004 + k * 0.002, 0.6, 1.4], [2.32, 0.3, 0.7], [4.25, 0.16, 0.35]]); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] *= (1 - Math.exp(-t / 0.05)) * (0.85 + 0.15 * Math.sin(TAU * 5 * t + k * 2)); } return o; }); } },
  rave: { roots: [48, 54, 60, 66, 72], d: 0.8, rel: 0.05, fn(f, d) { return [-1, 1].map(k => { const o = buf(d), A = [0.5, 1, 1.007, 2, 1.4983, 0.994].map(r => [new Osc(), r]), s = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / SR; let x = 0; for (const [a, r] of A) x += a.saw(f * r * (1 + k * 0.002)); if (!(i & 7)) s.set(900 + 6500 * Math.exp(-t / 0.12), 1.4); o[i] = Math.tanh(s.run(x * 0.4) * 1.5) * ad(t, 0.002, 0.45); } return filt(o, 'hp', 130); }); } },
  sync: { roots: [57, 63, 69, 75], d: 1.4, rel: 0.05, fn(f, d) { const o = buf(d); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += f * (1 + 0.005 * Math.sin(TAU * 5.5 * t) * clamp(t * 4 - 0.6, 0, 1)) / SR; if (p >= 1) p -= 1; const r = 1.5 + 4.5 * Math.exp(-t / 0.22), w = 1 - p; o[i] = Math.tanh((Math.sin(TAU * p * r) * w + Math.sin(TAU * p) * 0.4) * 2.2) * ad(t, 0.003, 1.2); } return [filt(o, 'lp', 8500)]; } },
  vocod: { roots: [48, 54, 60, 66, 72], d: 1.3, rel: 0.06, fn(f, d) { const b = voice(d, { p: [0, f], v: [0, 'u', 0.12, 'a', 0.4, 'e', 0.8, 'o', d, 'o'], g: [0, 0, 0.01, 1, d, 0.9], n: [0, 0.05], vib: 0, jit: 0, q: 0.8, tilt: 0.75 }), c = voice(d, { p: [0, f * 1.008], v: [0, 'u', 0.12, 'a', 0.4, 'e', 0.8, 'o', d, 'o'], g: [0, 0, 0.01, 1, d, 0.9], n: [0, 0.05], vib: 0, jit: 0, q: 0.8, tilt: 0.75 }); return [drive(b, 1.5), drive(c, 1.5)]; } },
  synbr: { roots: [48, 54, 60, 66, 72], d: 2.0, rel: 0.12, fn(f, d) { return [-1, 1].map(k => { const a = new Osc(), b = new Osc(), o = buf(d), s = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / SR, e = t < 0.1 ? t / 0.1 : 0.55 + 0.45 * Math.exp(-(t - 0.1) / 0.3); if (!(i & 15)) s.set(350 + 3800 * e * e, 1.1); o[i] = s.run(a.saw(f * (1 + k * 0.0035)) + b.saw(f * (1 - k * 0.0028))) * Math.min(1, t / 0.015); } return o; }); } },
  lofi: { roots: [48, 54, 60, 66, 72], d: 2.1, rel: 0.14, fn(f, d) { let o = buf(d); for (let i = 0; i < o.length; i++) { const t = i / SR, w = TAU * f * t; o[i] = Math.sin(w + (1.1 * Math.exp(-t / 0.35) + 0.15) * Math.sin(w)) * ad(t, 0.004, 0.9) + 0.12 * Math.sin(3 * w) * Math.exp(-t / 0.2); } o = warp(o, t => 1 + 0.006 * Math.sin(TAU * 1.3 * t) + 0.0015 * Math.sin(TAU * 8 * t)); o = filt(drive(o, 1.7), 'lp', 2400); for (let i = 0; i < o.length; i++) o[i] += rnd() < 0.0004 ? nz() * 0.16 : nz() * 0.004; return [o]; } },
  cryst: { roots: [69, 75, 81, 87], d: 1.6, rel: 0.4, fn(f, d) { return [0, 1].map(k => { const o = buf(d); modal(o, f, [[1, 0.8, 0.6], [2.76, 0.5, 0.35], [5.4, 0.35, 0.2], [8.93, 0.2, 0.1]]); for (let j = 0; j < 7; j++) { const g = buf(0.25); modal(g, f * [2, 3, 4, 2.5][j & 3], [[1, 0.3, 0.05]]); for (let i = 0; i < 60; i++) g[i] *= i / 60; addAt(o, g, 0.05 + rnd() * 0.55, 0.5 * (1 - j / 9)); } return o; }); } },
  fmbass: { roots: [33, 38, 43, 48], d: 0.9, rel: 0.04, fn(f, d) { const o = buf(d); for (let i = 0; i < o.length; i++) { const t = i / SR, w = TAU * f * t; o[i] = Math.tanh(Math.sin(w + 3.6 * Math.exp(-t / 0.11) * Math.sin(w * 2) + 0.7 * Math.sin(w)) * 1.4) * ad(t, 0.002, 0.45); } return [o]; } },
  reese: { roots: [31, 36, 41, 46], d: 2.4, rel: 0.06, fn(f, d) { return [0, 1].map(k => { const A = [-0.011, -0.004, 0.005, 0.012].map(x => [new Osc(), 1 + x * (k ? 1 : 0.9)]), c = new Osc(0), s = new SVF(), o = buf(d); for (let i = 0; i < o.length; i++) { const t = i / SR; let x = 0; for (const [a, r] of A) x += a.saw(f * r); if (!(i & 15)) s.set(520 + 380 * Math.sin(TAU * 0.5 * t), 1.5); o[i] = Math.tanh(s.run(x * 0.5) * 1.8 + c.sin(f) * 0.6) * Math.min(1, t / 0.006); } return o; }); } },
  chipb: { roots: [33, 38, 43, 48], d: 0.6, rel: 0.02, fn(f, d) { const o = buf(d), a = new Osc(0), b = new Osc(0); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = (Math.round(a.tri(f) * 7.5) / 7.5 + 0.22 * b.pulse(f, 0.5)) * ad(t, 0.001, 0.9); } return [filt(o, 'lp', 6000)]; } },
  slide: { roots: [31, 36, 41, 46], d: 1.8, rel: 0.07, fn(f, d) { const o = buf(d); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += f * (1 + Math.exp(-Math.pow(t / 0.13, 2))) / SR; const x = Math.sin(TAU * p); o[i] = (Math.tanh(x * 3) + 0.3 * Math.sin(TAU * p * 2) + 0.18 * Math.sin(TAU * p * 3)) * ad(t, 0.003, 1.2); } return [o]; } },
  timp: { roots: [33, 38, 43, 48], d: 1.6, rel: 0.3, fn(f, d) { const o = buf(d); modal(o, f, [[1, 0.8, 0.6], [1.5, 0.55, 0.45], [1.99, 0.42, 0.35], [2.44, 0.25, 0.2], [2.9, 0.15, 0.15]]); const b = new SVF().set(420, 0.8); for (let i = 0; i < 4000; i++) { b.run(nz()); o[i] += b.lp * 0.9 * Math.exp(-i / 700); } for (let i = 0; i < 50; i++) o[i] *= i / 50; return [o]; } },
  didge: { roots: [33, 38, 43], d: 1.9, rel: 0.08, fn(f, d) { const b = voice(d, { p: [0, f * 0.95, 0.08, f], v: [0, [300, 700, 1700], 0.25, [520, 1500, 2300], 0.5, [280, 650, 1600], 0.75, [480, 1900, 2500], 1.1, [300, 700, 1700], 1.5, [560, 1300, 2200], d, [300, 700, 1700]], g: [0, 0, 0.05, 1, d, 1], n: [0, 0.1], vib: 0, jit: 0.015, q: 0.7, tilt: 0.6 }); const o = drive(b, 2.2), a = new Osc(0); for (let i = 0; i < o.length; i++) o[i] += a.sin(f) * 0.35 * Math.min(1, i / 2500); return [o]; } },
  obass: { roots: [33, 38, 43, 48], d: 0.8, rel: 0.03, fn(f, d) { const o = buf(d); for (let i = 0; i < o.length; i++) { const t = i / SR, w = TAU * f * t; o[i] = Math.tanh((Math.sin(w) + 0.8 * Math.sin(2 * w) + 0.35 * Math.sin(3 * w) * Math.exp(-t / 0.1) + 0.25 * Math.sin(4 * w)) * 0.9) * ad(t, 0.002, 0.6); } return [o]; } },
  whist: { roots: [72, 78, 84, 90], d: 1.3, rel: 0.07, fn(f, d) { const o = buf(d), b = new SVF().set(f, 14); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += f * (1 - 0.07 * Math.exp(-t / 0.03)) * (1 + 0.007 * Math.sin(TAU * 5.5 * t) * clamp(t * 4 - 0.5, 0, 1)) / SR; b.run(nz()); o[i] = (Math.sin(TAU * p) + 0.04 * Math.sin(TAU * p * 2) + b.bp * 0.5) * Math.min(1, t / 0.035); } return [o]; } },
  munk: { roots: [69, 74, 79, 84], d: 0.6, rel: 0.06, fn: (f, d) => crowd(d, 3, { p: [0, f * 0.95, 0.04, f], v: [0, 'l', 0.03, 'l', 0.07, 'a', d, 'e'], g: [0, 0, 0.015, 0.5, 0.07, 1, 0.35, 0.8, d, 0.2], spread: 0.14, s: 1.6, vib: 0.008 }) },
};

/* ===== DŹWIĘKI POJEDYNCZE ===== */
const shout = (n, v, p, g, nn, dur, s) => crowd(dur, n, { v, p, g, n: nn, spread: 0.5, s: s || 1.14, vib: 0.004, jit: 0.02 });
const HITS = {
  kick: () => [kick(0.55, 190, 50, 0.028, 0.2, 0.5, 1.9)],
  kickR: () => { const k = kick(0.45, 150, 58, 0.02, 0.13, 1.1, 1.7); return [peakEq(k, 3200, 1, 0.3)]; },
  kickH: () => [kick(0.9, 160, 46, 0.04, 0.36, 0.35, 2.2)],
  snare: () => [snare(190, 0.12, 1500, 0.8)], snareH: () => [snare(165, 0.16, 900, 1)], snareE: () => [snare(230, 0.09, 2200, 0.5)],
  clap: () => clap(0.11),
  hat: () => [metal(0.12, 205, 0.022, 7000, 0.7)], hatO: () => [metal(0.5, 205, 0.17, 6500, 0.7)],
  shaker: () => { const o = buf(0.14), b = new SVF().set(7500, 1); for (let i = 0; i < o.length; i++) { const t = i / SR; b.run(nz()); o[i] = b.bp * Math.sin(Math.PI * Math.min(1, t / 0.075)); } return [o]; },
  tamb: () => { const o = buf(0.35), m = [5200, 6100, 7350, 8200, 9400, 10800].map(f => [new SVF().set(f, 28), rnd() * 0.012]); for (let i = 0; i < o.length; i++) { const t = i / SR; let x = 0; const n = nz(); for (const [s, d] of m) { s.run(t > d ? n * Math.exp(-(t - d) / 0.05) : 0); x += s.bp; } o[i] = x * 1.5 + n * 0.12 * Math.exp(-t / 0.012); } return [filt(o, 'hp', 3500)]; },
  crash: () => cymbal(2.6, 0.75, 1), ride: () => { const c = cymbal(1.1, 0.35, 0.35); c.forEach(b => modal(b, 1, [[3100, 0.12, 0.12], [4870, 0.1, 0.1]])); return c; },
  tomH: () => [tom(210)], tomM: () => [tom(150)], tomL: () => [tom(98)],
  cowbell: () => { const o = buf(0.35), a = new Osc(), b = new Osc(), s = new SVF().set(2640, 1.2); for (let i = 0; i < o.length; i++) { s.run(a.pulse(562, 0.5) + b.pulse(845, 0.5)); o[i] = s.bp * (0.5 * Math.exp(-i / SR / 0.015) + 0.5 * Math.exp(-i / SR / 0.09)); } return [o]; },
  bongoH: () => { const o = buf(0.3); modal(o, 420, [[1, 1, 0.06], [1.6, 0.4, 0.03], [2.4, 0.3, 0.015]]); return [o]; },
  bongoL: () => { const o = buf(0.4); modal(o, 285, [[1, 1, 0.09], [1.6, 0.4, 0.04], [2.4, 0.25, 0.02]]); return [o]; },

  laser: () => { const mk = k => { const o = buf(0.5), a = new Osc(0), b = new Osc(0); for (let i = 0; i < o.length; i++) { const t = i / SR, f = 140 + 3300 * Math.exp(-t / 0.075); o[i] = Math.tanh((a.saw(f * (1 + k * 0.01)) * 0.5 + b.sin(f * 1.5) * 0.7) * 1.5) * ad(t, 0.001, 0.13); } return o; }; return [mk(-1), mk(1)]; },
  boom: () => { const mk = () => { const o = buf(2.4), s = new SVF(), r = new SVF().set(60, 1); let p = 0, cr = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; if (!(i & 15)) s.set(120 + 5200 * Math.exp(-t / 0.16), 0.8); p += (34 + 90 * Math.exp(-t / 0.09)) / SR; if (rnd() < 0.0007 * Math.exp(-t / 0.8)) cr = 1; cr *= 0.985; r.run(nz()); o[i] = Math.tanh((s.run(nz()) * 1.5 + cr * nz() * 0.7) * ad(t, 0.002, 0.5) * 1.8 + Math.sin(TAU * p) * 1.3 * ad(t, 0.002, 0.35) + r.lp * 2 * Math.exp(-t / 0.8)); } return o; }; return [mk(), mk()]; },
  tornado: () => { const L = buf(4), R = buf(4), b = new SVF(), c = new SVF(), h = new SVF().set(130, 0.7); for (let i = 0; i < L.length; i++) { const t = i / SR, e = Math.sin(Math.PI * t / 4), sp = 0.9 * t + 0.35 * t * t, w = Math.sin(TAU * sp); if (!(i & 15)) { b.set(380 + 900 * e + 330 * w * (0.4 + e), 3.5); c.set(1100 + 1900 * e + 700 * w, 6); } const n = nz(); b.run(n); c.run(n); h.run(b.bp * 1.2 + c.bp * 0.55 + b.lp * 0.4); const x = h.hp * e * (0.75 + 0.25 * w), p = 0.5 + 0.45 * Math.cos(TAU * sp); L[i] = x * Math.sqrt(1 - p); R[i] = x * Math.sqrt(p); } return [L, R]; },
  ufo: () => { const L = buf(2.2), R = buf(2.2), a = new Osc(0), b = new Osc(0); for (let i = 0; i < L.length; i++) { const t = i / SR, r = 7 + 5 * Math.sin(TAU * 0.45 * t), f = 620 + 240 * Math.sin(TAU * r * t * 0.6) + 180 * Math.sin(TAU * 0.45 * t), e = Math.sin(Math.PI * Math.min(1, t / 2.2)), p = 0.5 + 0.4 * Math.sin(TAU * 0.9 * t); const x = (a.sin(f) + 0.4 * b.sin(f * 2.01) + 0.15 * Math.sin(TAU * 90 * t)) * e; L[i] = x * (1 - p); R[i] = x * p; } return [L, R]; },
  riser: () => { const mk = k => { const o = buf(3.4), b = new SVF(), a = new Osc(), c = new Osc(); for (let i = 0; i < o.length; i++) { const t = i / SR, u = Math.min(1, t / 2.0), f = 110 * Math.pow(2, 3 * u * u); if (!(i & 15)) b.set(400 + 7500 * u * u, 2); b.run(nz()); const tail = t > 2 ? Math.exp(-(t - 2) / 0.35) : 1; o[i] = (b.bp * 0.8 + (a.saw(f) + c.saw(f * (1.006 + k * 0.004))) * 0.22 * u) * (0.08 + 0.92 * u * u) * tail; } return o; }; return [mk(0), mk(1)]; },
  boing: () => { const o = buf(0.9); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR, f = 170 + 130 * t + 95 * Math.exp(-t / 0.35) * Math.sin(TAU * (11 + 9 * t) * t); p += f / SR; o[i] = (Math.sin(TAU * p) + 0.5 * Math.sin(TAU * p * 2) + 0.35 * Math.sin(TAU * p * 3.02) + 0.2 * Math.sin(TAU * p * 5.1)) * ad(t, 0.003, 0.26); } return [drive(o, 1.1)]; },
  drop1: () => [bubble(620, 0.14)], drop2: () => [bubble(880, 0.11)], drop3: () => [bubble(430, 0.18)],
  coin: () => { const o = buf(0.7), a = new Osc(0); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = a.pulse(t < 0.075 ? 987.8 : 1318.5, 0.5) * (t < 0.075 ? 0.8 : Math.exp(-(t - 0.075) / 0.18)); } return [filt(o, 'lp', 8500)]; },
  jump: () => { const o = buf(0.35), a = new Osc(0); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = a.pulse(260 + 1900 * t + 1500 * t * t, 0.35) * ad(t, 0.002, 0.16) * (t > 0.3 ? (0.35 - t) / 0.05 : 1); } return [filt(o, 'lp', 8000)]; },
  thunder: () => { const mk = () => { const o = buf(3.8), s = new SVF(), w = new SVF().set(2400, 0.6); const hits = [[0, 1], [0.13, 0.7], [0.5, 0.55], [1.1, 0.4]].map(([t, g]) => [t + rnd() * 0.03, g]); for (let i = 0; i < o.length; i++) { const t = i / SR; let e = 0; for (const [h, g] of hits) if (t > h) e += g * Math.exp(-(t - h) / 0.5); if (!(i & 15)) s.set(90 + 2600 * Math.exp(-t / 0.12) + 260 * e, 0.8); const rain = t < 3.3 ? Math.min(1, t * 3) : (3.8 - t) / 0.5; w.run(nz()); o[i] = Math.tanh(s.run(nz()) * e * 2.4) + w.hp * 0.07 * rain * (0.7 + (rnd() < 0.004 ? 3 : 0)); } return o; }; return [mk(), mk()]; },

  hej: () => shout(5, [0, 'e', 0.2, 'e', 0.36, 'i'], [0, 270, 0.1, 345, 0.3, 310, 0.42, 230], [0, 0, 0.03, 0.4, 0.08, 1, 0.28, 0.9, 0.44, 0], [0, 0.95, 0.05, 0.8, 0.09, 0.05], 0.5),
  wow: () => shout(4, [0, 'u', 0.1, 'u', 0.25, 'a', 0.4, 'a', 0.6, 'u'], [0, 210, 0.28, 400, 0.65, 190], [0, 0, 0.06, 0.7, 0.28, 1, 0.5, 0.8, 0.68, 0], [0, 0.04], 0.75),
  jupi: () => shout(4, [0, 'i', 0.08, 'u', 0.2, 'u', 0.23, 'm', 0.29, 'm', 0.32, 'i', 0.6, 'i'], [0, 300, 0.2, 350, 0.3, 420, 0.45, 520, 0.68, 440], [0, 0, 0.03, 0.8, 0.2, 0.9, 0.235, 0, 0.29, 0, 0.31, 1, 0.5, 0.9, 0.7, 0], [0, 0.04, 0.28, 0.5, 0.33, 0.04], 0.8),
  ha1: () => ha(430), ha2: () => ha(390), ha3: () => ha(345),
  bbK: () => { const k = kick(0.2, 210, 62, 0.02, 0.065, 1.4, 1.6); const b = new SVF().set(900, 2); for (let i = 0; i < 2500; i++) { b.run(nz()); k[i] += b.bp * 0.4 * Math.exp(-i / 500); } return [k]; },
  bbS: () => { const o = buf(0.2), b = new SVF().set(2000, 1.4), h = new SVF().set(5200, 1.5); for (let i = 0; i < o.length; i++) { const t = i / SR, n = nz(); b.run(n); h.run(n); o[i] = Math.tanh(b.bp * 2.2 * Math.exp(-t / 0.022) + h.bp * ad(t, 0.012, 0.05)); } return [o]; },
  bbT: () => { const o = buf(0.1), b = new SVF().set(7800, 2.2); for (let i = 0; i < o.length; i++) { b.run(nz()); o[i] = b.bp * ad(i / SR, 0.002, 0.018); } return [o]; },
  miau: () => [voice(0.95, { p: [0, 430, 0.15, 620, 0.4, 700, 0.9, 390], v: [0, [320, 2300, 3300], 0.14, [420, 2500, 3400], 0.36, [1050, 1750, 3200], 0.6, [850, 1300, 3000], 0.88, [430, 850, 2800]], g: [0, 0, 0.09, 0.4, 0.3, 1, 0.6, 0.8, 0.93, 0], n: [0, 0.04], s: 1.12, vib: 0.01, tilt: 0.55 })],
  mrau: () => [voice(0.6, { p: [0, 560, 0.2, 820, 0.55, 610], v: [0, [350, 2400, 3400], 0.2, [950, 1900, 3300], 0.55, [480, 1000, 2900]], g: [0, 0, 0.05, 0.5, 0.2, 1, 0.58, 0], n: [0, 0.04], s: 1.2, tilt: 0.55 })],
  hau: () => [drive(voice(0.3, { p: [0, 250, 0.04, 470, 0.11, 360, 0.26, 190], v: [0, 'u', 0.05, [900, 1400, 2600], 0.13, [800, 1200, 2500], 0.26, 'u'], g: [0, 0, 0.015, 0.8, 0.05, 1, 0.12, 0.75, 0.25, 0], n: [0, 0.5, 0.04, 0.3, 0.2, 0.3], jit: 0.09, vib: 0, q: 1.6 }), 4)],
  kum: () => [croak(0.34, 23, 250)], rech: () => [croak(0.5, 34, 330)],
  kwa: () => [drive(voice(0.3, { p: [0, 215, 0.06, 265, 0.28, 190], v: [0, [600, 1500, 2700], 0.05, [980, 1900, 3000], 0.28, [760, 1500, 2700]], g: [0, 0, 0.012, 1, 0.16, 0.9, 0.28, 0], n: [0, 0.12], q: 0.6, jit: 0.05, vib: 0, tilt: 0.95, fg: [0.8, 1, 0.8, 0.3] }), 3)],
  /* --- druga porcja dźwięków pojedynczych --- */
  agoH: () => { const o = buf(0.5); modal(o, 920, [[1, 1, 0.12], [2.7, 0.5, 0.07], [4.2, 0.25, 0.04]]); return [o]; }, agoL: () => { const o = buf(0.5); modal(o, 640, [[1, 1, 0.14], [2.7, 0.5, 0.08], [4.2, 0.25, 0.04]]); return [o]; },
  wood: () => { const o = buf(0.2); modal(o, 1050, [[1, 1, 0.022], [1.52, 0.6, 0.016], [2.6, 0.3, 0.008]]); return [o]; },
  tri: () => { const mk = () => { const o = buf(1.8); modal(o, 1, [[2480, 0.5, 0.5], [4120, 0.8, 0.6], [5890, 0.7, 0.5], [7350, 0.5, 0.35], [9600, 0.4, 0.25]].map(m => [m[0] * (1 + nz() * 0.001), m[1], m[2], 1])); return o; }; return [mk(), mk()]; },
  gong: () => { const mk = () => { const o = buf(3.8), m = []; for (let k = 0; k < 26; k++) m.push([(88 + k * 37 + rnd() * 30) * (1 + k * 0.03), 1 / (1 + k * 0.12), 1.5 / (1 + k * 0.07), rnd() * 6]); modal(o, 1, m); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] *= 0.4 + 0.6 * (1 - Math.exp(-t / 0.09)); } return o; }; return [mk(), mk()]; },
  siren: () => { const o = buf(2.1), a = new Osc(0), b = new Osc(0); for (let i = 0; i < o.length; i++) { const t = i / SR, f = (Math.floor(t / 0.5) % 2 ? 587 : 784) * (1 + 0.01 * Math.sin(TAU * 4 * t)); o[i] = Math.tanh((a.pulse(f, 0.4) * 0.6 + b.sin(f * 2) * 0.3) * 1.4) * Math.min(1, t / 0.02, (2.1 - t) / 0.1); } return [filt(filt(o, 'bp', 1300, 0.8), 'lp', 5000)]; },
  chop: () => { const o = buf(0.2), b = new SVF(), c = new SVF().set(95, 1.2); for (let i = 0; i < o.length; i++) { const t = i / SR; if (!(i & 15)) b.set(300 + 1100 * Math.exp(-t / 0.03), 1.1); const n = nz(); b.run(n); c.run(n); o[i] = Math.tanh((b.bp + c.lp * 3) * ad(t, 0.012, 0.04) * 1.8); } return [o]; },
  chuf: () => { const o = buf(0.22), b = new SVF().set(1500, 0.8), c = new SVF().set(350, 1.2); for (let i = 0; i < o.length; i++) { const t = i / SR, n = nz(); b.run(n); c.run(n); o[i] = (b.bp + c.bp * 0.9) * ad(t, 0.01, 0.05); } return [o]; },
  toot: () => { const mk = k => { const o = buf(1.1), A = [370, 466, 554, 740].map(f => [new Osc(), f * (1 + k * 0.002)]), b = new SVF().set(2200, 0.8); for (let i = 0; i < o.length; i++) { const t = i / SR; let x = 0; for (const [a, f] of A) x += a.tri(f * (1 - 0.06 * Math.exp(-t / 0.05))); b.run(nz()); o[i] = (x * 0.4 + b.bp * 0.3) * Math.min(1, t / 0.05) * (t > 0.75 ? Math.exp(-(t - 0.75) / 0.09) : 1); } return o; }; return [mk(-1), mk(1)]; },
  car: () => { const L = buf(2.2), R = buf(2.2), a = new Osc(0), b = new Osc(0.3), s = new SVF(), w = new SVF().set(1200, 0.7); for (let i = 0; i < L.length; i++) { const t = i / SR, x = (t - 1) * 3, dop = 1 - 0.16 * Math.tanh(x * 1.4), f = (92 + 34 * Math.min(1, t)) * dop, e = 1 / (1 + x * x * 1.1); if (!(i & 15)) s.set(500 + 2600 * e, 0.9); w.run(nz()); const y = (Math.tanh(s.run(a.saw(f) + b.saw(f * 1.5) * 0.6 + a.p * Math.sin(TAU * f * 0.5 * t) * 0.5) * 1.6) + w.bp * 0.5) * e * Math.min(1, t * 8, (2.2 - t) * 5), p = 0.5 + 0.45 * Math.tanh(x); L[i] = y * (1 - p); R[i] = y * p; } return [L, R]; },
  honk: () => { const o = buf(0.3), a = new Osc(0), b = new Osc(0), s = new SVF().set(2600, 1); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = s.run(a.pulse(415, 0.35) + b.pulse(523, 0.35)) * Math.min(1, t / 0.008, (0.3 - t) / 0.04); } return [filt(o, 'hp', 300)]; },
  scrA: () => [scratch(0.17, 1)], scrB: () => [scratch(0.13, -1)],
  bird1: () => [bird(0.32, t => 3300 + 900 * Math.sin(TAU * 17 * t) - 1500 * t, 17)], bird2: () => [bird(0.2, t => 2500 + 8500 * t, 0)], bird3: () => [bird(0.26, t => 4300 - 5200 * t + 250 * Math.sin(TAU * 30 * t), 30)],
  sea: () => [0, 1].map(k => { const o = buf(4), s = new SVF(), h = new SVF().set(180, 0.7); for (let i = 0; i < o.length; i++) { const t = i / SR, e = Math.pow(Math.sin(Math.PI * Math.min(1, (t + k * 0.08) / 4.1)), 1.6); if (!(i & 31)) s.set(350 + 5200 * e * e, 0.6); h.run(s.run(nz())); o[i] = h.hp * (0.08 + e) * Math.min(1, t * 6, (4 - t) * 4); } return o; }),
  tick: () => { const o = buf(0.12); modal(o, 2300, [[1, 1, 0.009], [1.7, 0.7, 0.006], [0.45, 0.4, 0.014]]); return [o]; }, tock: () => { const o = buf(0.14); modal(o, 1500, [[1, 1, 0.012], [1.7, 0.6, 0.008], [0.45, 0.5, 0.018]]); return [o]; },
  kuku: () => { const o = buf(0.75); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR, q = t < 0.33 ? t : t - 0.33, f = t < 0.33 ? 784 : 622; p += f / SR; o[i] = (Math.sin(TAU * p) + 0.25 * Math.sin(TAU * p * 2) + nz() * 0.03) * Math.min(1, q / 0.02) * (q > (t < 0.33 ? 0.2 : 0.28) ? Math.exp(-(q - (t < 0.33 ? 0.2 : 0.28)) / 0.03) : 1); } return [o]; },
  magic: () => [0, 1].map(k => { const o = buf(1.9), sc = [0, 2, 4, 7, 9]; for (let j = 0; j < 20; j++) { const g = buf(0.7); modal(g, mtof(72 + 12 * Math.floor(j / 5) * 0.75 + sc[j % 5]), [[1, 0.6, 0.18], [2.76, 0.3, 0.09], [5.4, 0.15, 0.05]]); for (let i = 0; i < 40; i++) g[i] *= i / 40; addAt(o, g, j * 0.048 + k * 0.006, 0.55); } return o; }),
  ring: () => { const o = buf(0.62); modal(o, 1, [[1050, 0.01, 1]]); const a = new Osc(0), b = new Osc(0); for (let i = 0; i < o.length; i++) { const t = i / SR, q = (t * 22) % 1; o[i] = (a.sin(1320) + 0.7 * b.sin(1660) + 0.4 * Math.sin(TAU * 3900 * t)) * Math.exp(-q * 1.8) * Math.min(1, t / 0.004, (0.62 - t) / 0.08); } return [o]; },

  muu: () => [drive(voice(1.4, { p: [0, 118, 0.3, 150, 0.8, 158, 1.35, 104], v: [0, 'm', 0.22, 'm', 0.42, [400, 800, 2300], 1.0, [460, 900, 2300], 1.4, 'u'], g: [0, 0, 0.1, 0.45, 0.4, 1, 1.1, 0.9, 1.38, 0], n: [0, 0.04], vib: 0.006, jit: 0.02, tilt: 0.6 }), 1.8)],
  chrum: () => [oink(0.24, 1)], chrum2: () => [oink(0.17, 1.35)],
  lew: () => { const b = voice(1.7, { p: [0, 72, 0.35, 112, 0.9, 98, 1.65, 55], v: [0, 'o', 0.3, [780, 1250, 2400], 1.0, [680, 1100, 2300], 1.65, 'u'], g: [0, 0, 0.15, 0.6, 0.4, 1, 1.0, 0.8, 1.67, 0], n: [0, 0.35, 0.4, 0.45, 1.6, 0.6], vib: 0, jit: 0.16, q: 1.5, tilt: 0.8 }); for (let i = 0; i < b.length; i++) b[i] *= 0.65 + 0.35 * Math.sin(TAU * 31 * i / SR + 2 * Math.sin(TAU * 7 * i / SR)); return [drive(b, 5)]; },
  kukur: () => [drive(voice(1.5, { p: [0, 420, 0.12, 560, 0.2, 540, 0.24, 620, 0.36, 690, 0.42, 640, 0.6, 820, 1.0, 780, 1.45, 430], v: [0, 'u', 0.12, 'u', 0.2, 'y', 0.3, 'u', 0.42, 'i', 0.55, 'i', 0.75, [750, 1700, 3000], 1.45, 'u'], g: [0, 0, 0.03, 0.9, 0.15, 0.9, 0.19, 0.05, 0.22, 0.95, 0.35, 0.9, 0.39, 0.1, 0.43, 1, 1.1, 0.9, 1.47, 0], n: [0, 0.08], s: 1.15, q: 0.8, jit: 0.035, tilt: 0.85 }), 2.4)],
  mee: () => { const b = voice(0.95, { p: [0, 300, 0.1, 345, 0.6, 325, 0.92, 270], v: [0, 'm', 0.07, 'm', 0.15, [620, 1750, 2700], 0.95, [560, 1650, 2600]], g: [0, 0, 0.04, 0.4, 0.16, 1, 0.7, 0.8, 0.93, 0], n: [0, 0.1], vib: 0.035, jit: 0.02, q: 0.8, tilt: 0.85 }); for (let i = 0; i < b.length; i++) b[i] *= 0.6 + 0.4 * Math.sin(TAU * 9.5 * i / SR); return [drive(b, 2)]; },
  uu1: () => [voice(0.2, { p: [0, 330, 0.12, 480, 0.2, 400], v: [0, 'u', 0.2, 'u'], g: [0, 0, 0.02, 1, 0.13, 0.9, 0.19, 0], n: [0, 0.12], s: 1.2, vib: 0, jit: 0.03 })], aa1: () => [drive(voice(0.2, { p: [0, 600, 0.08, 880, 0.2, 640], v: [0, 'a', 0.2, 'a'], g: [0, 0, 0.015, 1, 0.12, 0.9, 0.19, 0], n: [0, 0.2], s: 1.3, vib: 0, jit: 0.04, tilt: 0.7 }), 2)],
  duch: () => crowd(2.2, 3, { p: [0, 280, 0.6, 520, 1.2, 430, 1.6, 500, 2.2, 230], v: [0, 'u', 0.6, [430, 820, 2500], 2.2, 'u'], g: [0, 0, 0.3, 0.9, 1.6, 0.9, 2.15, 0], n: [0, 0.25], spread: 0.35, vib: 0.03, fg: [1, 0.5, 0.2, 0.1] }),
  bzz: () => { const L = buf(1.9), R = buf(1.9), a = new Osc(0), b = new Osc(0.2), s = new SVF().set(1900, 1.2); for (let i = 0; i < L.length; i++) { const t = i / SR, f = 205 + 26 * Math.sin(TAU * 1.1 * t) + 9 * Math.sin(TAU * 6.3 * t), e = Math.sin(Math.PI * t / 1.9) * (0.75 + 0.25 * Math.sin(TAU * 2.7 * t)), p = 0.5 + 0.45 * Math.sin(TAU * 0.8 * t), y = s.run(Math.tanh((a.saw(f) + b.saw(f * 1.013)) * 1.2)) * e; L[i] = y * (1 - p); R[i] = y * p; } return [L, R]; },
};
function scratch(d, dir) { const o = buf(d), b = new SVF(), v = new SVF(); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR, u = t / d, sp = Math.sin(Math.PI * u), q = dir > 0 ? u : 1 - u; if (!(i & 7)) { b.set(500 + 3600 * sp * (0.4 + 0.6 * q), 2.2); v.set(700 + 1500 * q, 4); } p += (90 + 620 * sp) / SR; const x = (p % 1) * 2 - 1 + nz() * 0.7; b.run(x); v.run(x); o[i] = Math.tanh((b.bp + v.bp) * 1.6) * Math.min(1, sp * 2.5); } return o; }
function bird(d, fn) { const o = buf(d); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += fn(t) / SR; o[i] = (Math.sin(TAU * p) + 0.12 * Math.sin(TAU * p * 2)) * Math.sin(Math.PI * t / d); } return o; }
function oink(d, k) { const b = voice(d, { p: [0, 95 * k, d * 0.5, 150 * k, d, 110 * k], v: [0, [420, 1300, 2300], d * 0.5, [650, 1800, 2700], d, [450, 1200, 2300]], g: [0, 0, 0.02, 1, d * 0.6, 0.9, d, 0], n: [0, 0.65], vib: 0, jit: 0.15, q: 1, tilt: 0.9 }); for (let i = 0; i < b.length; i++) b[i] *= 0.45 + 0.55 * Math.abs(Math.sin(Math.PI * 34 * k * i / SR)); return drive(b, 4); }
function bubble(f, d) { const o = buf(d + 0.06); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += f * (1 + 1.3 * t / d) / SR; o[i] = Math.sin(TAU * p) * ad(t, 0.004, d * 0.33); } return o; }
function ha(f) { return crowd(0.24, 2, { v: [0, 'a', 0.2, 'a'], p: [0, f * 1.05, 0.05, f * 1.1, 0.2, f * 0.85], g: [0, 0, 0.02, 0.35, 0.055, 1, 0.12, 0.8, 0.2, 0], n: [0, 0.95, 0.04, 0.8, 0.07, 0.1, 0.15, 0.15, 0.2, 0.7], spread: 1.2, s: 1.2, vib: 0 }); }
function croak(d, rate, f) { const b = voice(d, { p: [0, f * 0.7, d * 0.6, f * 0.85, d, f * 0.75], v: [0, [480, 1100, 2400], d * 0.5, [760, 1500, 2600], d, [560, 1200, 2500]], g: [0, 0, 0.03, 0.7, d * 0.7, 1, d, 0], n: [0, 0.2], vib: 0, q: 0.7, tilt: 0.8 }); for (let i = 0; i < b.length; i++) { const u = (i / SR * rate) % 1; b[i] *= Math.exp(-u * 3.2) * Math.min(1, u * 25); } return drive(b, 3); }

/* --- wykończenie: wspólna głośność szczytowa, miękkie końce (bez trzasków) --- */
function finish(ch, peak) {
  ch = ch.map(b => filt(b, 'hp', 22)); let m = 1e-9;
  for (const b of ch) for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > m) m = a; }
  const g = peak / m;
  for (const b of ch) { const n = b.length, f = Math.min(Math.round(0.02 * SR), n >> 2); for (let i = 0; i < n; i++) b[i] *= g; for (let i = 0; i < 24; i++) b[i] *= i / 24; for (let i = 0; i < f; i++) b[n - 1 - i] *= i / f; }
  return ch;
}
/* nowe prawdziwe instrumenty – zapasowy dźwięk z syntezy, gdy nagranie się nie wczyta */
Object.assign(PITCHED, {
  cello: Object.assign({}, PITCHED.strings, { roots: [36, 43, 48, 55, 60, 65], d: 3 }), clarinet: Object.assign({}, PITCHED.flute, { roots: [52, 58, 64, 70, 76, 82], d: 2.2 }),
  horn: Object.assign({}, PITCHED.brass, { roots: [41, 47, 53, 59, 65, 71], d: 2.2 }), trombone: Object.assign({}, PITCHED.brass, { roots: [40, 46, 52, 58, 64], d: 1.8 }),
  xylo: Object.assign({}, PITCHED.marimba, { roots: [65, 72, 79, 86, 93], d: 0.9 }), harpsi: Object.assign({}, PITCHED.harp, { roots: [43, 49, 55, 61, 67, 73, 79, 85], d: 1.8 }),
  harmon: Object.assign({}, PITCHED.flute, { roots: [60, 66, 72, 78, 84], d: 1.6 }), recorder: Object.assign({}, PITCHED.flute, { roots: [72, 78, 84, 90], d: 1.5 }),
  ocarina: Object.assign({}, PITCHED.flute, { roots: [60, 66, 72, 78], d: 1.6 }),
});
/*MORE*/ for (const [k, b] of Object.entries({"cele": "bell", "glock": "musicbox", "vibes": "marimba", "tbell": "bell", "dulc": "harp", "clav": "epiano", "honky": "piano", "epno2": "epiano", "corg": "organ", "rorg": "organ", "nylon": "guitar", "jazzg": "clean", "odrive": "power", "viola": "violin", "trem": "strings", "trp": "brass", "mtrp": "brass", "ssax": "sax", "bsax": "sax", "oboe": "flute", "ehorn": "flute", "bsn": "tuba", "picc": "flute", "panf": "flute", "bottle": "flute", "shaku": "flute", "kalim": "musicbox", "steel": "marimba", "koto": "harp", "shami": "banjo", "bagp": "accord", "fiddle": "violin", "shanai": "sax", "calli": "lead", "chiff": "lead", "charng": "saw", "fifth": "saw", "basld": "saw", "newage": "pad", "cpad": "pad", "metpad": "pad", "halo": "pad", "sweep": "pad", "rainfx": "cryst", "track": "pad", "atmos": "pad", "bright": "saw", "goblin": "pad", "echoes": "cryst", "scifi": "lead", "sstr1": "strings", "sstr2": "strings", "sbrs2": "synbr", "svoice": "aah", "fretl": "fbass", "pickb": "pbass", "slap2": "slap", "cbass": "ubass", "abass": "ubass", "sbass2": "ebass", "tuba2": "tuba", "bvox": "ebass", "bhard": "ebass", "bthick": "ebass", "btran": "ebass", "bwood": "ubass", "bdnb": "reese", "bdrop": "ebass", "bhit": "ebass", "bglit": "acid"})) PITCHED[k] = Object.assign({}, PITCHED[b], { roots: {"bvox": [36], "bhard": [24], "bthick": [36], "btran": [36], "bwood": [36], "bdnb": [29], "bdrop": [36], "bhit": [24], "bglit": [31], "cele": [60, 69, 78, 87], "glock": [60, 69, 78, 87], "vibes": [48, 57, 66, 75], "tbell": [48, 57, 66, 75], "dulc": [48, 57, 66, 75], "clav": [48, 57, 66, 75], "honky": [48, 57, 66, 75], "epno2": [48, 57, 66, 75], "corg": [36, 45, 54, 63], "rorg": [48, 57, 66, 75], "nylon": [48, 57, 66, 75], "jazzg": [48, 57, 66, 75], "odrive": [36, 45, 54, 63], "viola": [48, 57, 66, 75], "trem": [48, 57, 66, 75], "trp": [48, 57, 66, 75], "mtrp": [48, 57, 66, 75], "ssax": [48, 57, 66, 75], "bsax": [36, 45, 54, 63], "oboe": [48, 57, 66, 75], "ehorn": [48, 57, 66, 75], "bsn": [36, 45, 54, 63], "picc": [60, 69, 78, 87], "panf": [48, 57, 66, 75], "bottle": [48, 57, 66, 75], "shaku": [48, 57, 66, 75], "kalim": [60, 69, 78, 87], "steel": [48, 57, 66, 75], "koto": [48, 57, 66, 75], "shami": [48, 57, 66, 75], "bagp": [48, 57, 66, 75], "fiddle": [48, 57, 66, 75], "shanai": [48, 57, 66, 75], "calli": [48, 57, 66, 75], "chiff": [48, 57, 66, 75], "charng": [48, 57, 66, 75], "fifth": [36, 45, 54, 63], "basld": [36, 45, 54, 63], "newage": [48, 57, 66, 75], "cpad": [48, 57, 66, 75], "metpad": [48, 57, 66, 75], "halo": [48, 57, 66, 75], "sweep": [48, 57, 66, 75], "rainfx": [48, 57, 66, 75], "track": [48, 57, 66, 75], "atmos": [48, 57, 66, 75], "bright": [48, 57, 66, 75], "goblin": [48, 57, 66, 75], "echoes": [48, 57, 66, 75], "scifi": [48, 57, 66, 75], "sstr1": [48, 57, 66, 75], "sstr2": [48, 57, 66, 75], "sbrs2": [48, 57, 66, 75], "svoice": [48, 57, 66, 75], "fretl": [28, 37, 46, 55], "pickb": [28, 37, 46, 55], "slap2": [28, 37, 46, 55], "cbass": [28, 37, 46, 55], "abass": [28, 37, 46, 55], "sbass2": [28, 37, 46, 55], "tuba2": [28, 37, 46, 55]}[k] });
Object.assign(HITS, { rb1: HITS.laser, rb2: HITS.ufo, rb3: HITS.coin, rb4: HITS.ufo, rb5: HITS.laser, rb6: HITS.ufo, rb7: HITS.chop, rg1: HITS.laser, rg2: HITS.chop, vsc: HITS.scrA, vscR: HITS.scrB, vscH: HITS.scrA, vscL: HITS.scrB, vspin: HITS.scrB, vrew: HITS.scrA, vrewR: HITS.scrB, aFight: HITS.hej, aPerf: HITS.wow, aWin: HITS.jupi, aRound: HITS.wow, aTime: HITS.hej });
Object.assign(HITS, { cajB: HITS.kick, cajS: HITS.snare, guiro: HITS.shaker, clv: HITS.cowbell, conga: HITS.bongoL, congaM: HITS.bongoH, darb: HITS.bongoH });
const jobs = [];
for (const k in PITCHED) PITCHED[k].roots.forEach(r => jobs.push(k + ':' + r));
for (const k in HITS) jobs.push(k);
function render(job) {
  srand(hash(job)); const [k, r] = job.split(':');
  return finish(r ? PITCHED[k].fn(mtof(+r), PITCHED[k].d) : HITS[k](), 0.9);
}
/* odpowiedź pomieszczenia do pogłosu */
function impulse(sec) { srand(99); return [0, 1].map(() => { const o = buf(sec), s = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / SR; if (!(i & 63)) s.set(1200 + 7500 * Math.exp(-t / 0.35), 0.6); o[i] = s.run(nz()) * Math.exp(-t * 6.2 / sec) * Math.min(1, t / 0.012); } return filt(o, 'hp', 220); }); }

const api = { SR, jobs, render, impulse, mtof, PITCHED, HITS };
root.Synth = api;
if (typeof module !== 'undefined') module.exports = api;
if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope)
  root.onmessage = e => { for (const j of e.data) { const ch = render(j); root.postMessage({ j, ch }, ch.map(c => c.buffer)); } };
})(typeof self !== 'undefined' ? self : globalThis);
