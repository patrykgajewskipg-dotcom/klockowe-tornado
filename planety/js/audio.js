// Proceduralny dźwięk (Web Audio) – eksplozje, lasery, starty rakiet, dudnienie, interfejs.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.8; this.loops = new Map(); }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      this.ctx = new C();
      this.master = this.ctx.createGain(); this.master.gain.value = this.vol;
      this.comp = this.ctx.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 6;
      this.master.connect(this.comp); this.comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2; const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate); const d = b.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.6 + last * 3; }
      this.noise = b;
    } catch (e) { this.ctx = null; }
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  _noise(dur, f0, f1, gain, type = 'lowpass', q = 0.7, delay = 0) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  _tone(dur, f0, f1, gain, type = 'sine', delay = 0) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  explosion(size = 1, delay = 0) {
    if (!this.ctx) return; size = Math.min(4, size);
    this._noise(0.6 + size * 1.2, 2200, 60, 0.35 + size * 0.12, 'lowpass', 0.8, delay);
    this._noise(1.5 + size * 2.5, 300, 25, 0.25 + size * 0.15, 'lowpass', 1.2, delay + 0.03);
    this._tone(1.2 + size, 70, 22, 0.3 + size * 0.1, 'sine', delay);
  }
  impact(size = 0.4) { this._noise(0.25 + size * 0.4, 1600, 120, 0.15 + size * 0.15); }
  launch() { this._noise(1.1, 400, 2400, 0.12, 'bandpass', 1.5); this._noise(1.2, 900, 200, 0.08, 'lowpass'); }
  shot() { this._tone(0.15, 900, 140, 0.12, 'square'); this._noise(0.12, 4000, 600, 0.12, 'highpass'); }
  zap() { this._tone(0.25, 1800, 300, 0.08, 'sawtooth'); this._noise(0.2, 6000, 1500, 0.06, 'highpass'); }
  rumble(dur = 3, g = 0.4) { this._noise(dur, 140, 30, g, 'lowpass', 2); this._tone(dur, 45, 28, g * 0.6, 'sine'); }
  crack() { for (let i = 0; i < 5; i++) this._noise(0.12, 3000, 400, 0.12, 'bandpass', 2, i * 0.07 + Math.random() * 0.05); }
  freeze() { this._noise(1.0, 8000, 2000, 0.08, 'highpass', 3); this._tone(0.8, 2400, 1200, 0.03, 'sine'); }
  ui(kind = 'move') {
    if (!this.ctx) return;
    if (kind === 'move') this._tone(0.05, 900, 1100, 0.04, 'sine');
    else if (kind === 'ok') { this._tone(0.08, 700, 1400, 0.06, 'triangle'); }
    else if (kind === 'back') this._tone(0.08, 600, 300, 0.05, 'triangle');
  }
  // dźwięki ciągłe (laser, czarna dziura)
  loop(id, on, kind = 'laser', param = 1) {
    if (!this.ctx) return;
    let l = this.loops.get(id);
    if (on && !l) {
      const c = this.ctx; const g = c.createGain(); g.gain.value = 0.0001; g.connect(this.master);
      const nodes = [];
      if (kind === 'laser' || kind === 'beam') {
        const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = kind === 'beam' ? 55 : 110 + param * 40;
        const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = o1.frequency.value * 1.507;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'beam' ? 500 : 1400;
        const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const sf = c.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2500;
        const sg = c.createGain(); sg.gain.value = 0.25;
        o1.connect(f); o2.connect(f); f.connect(g); s.connect(sf); sf.connect(sg); sg.connect(g); o1.start(); o2.start(); s.start();
        nodes.push(o1, o2, s);
      } else {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 32;
        const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
        o.connect(g); s.connect(f); f.connect(g); o.start(); s.start(); nodes.push(o, s);
      }
      g.gain.setTargetAtTime(kind === 'bh' ? 0.25 * param : 0.12, c.currentTime, 0.05);
      l = { g, nodes }; this.loops.set(id, l);
    } else if (!on && l) {
      const c = this.ctx; l.g.gain.setTargetAtTime(0.0001, c.currentTime, 0.08);
      const ln = l; setTimeout(() => ln.nodes.forEach(n => { try { n.stop(); } catch (e) {} }), 400);
      this.loops.delete(id);
    }
  }
  stopAll() { for (const id of [...this.loops.keys()]) this.loop(id, false); }
}

// ---------- muzyka w tle: prawdziwe nagrania (CC0), losowa kolejność, płynne przejścia ----------
export class Music {
  constructor() {
    this.tracks = ['music/m1.mp3', 'music/m2.mp3', 'music/m3.mp3', 'music/m4.mp3', 'music/m5.mp3'];
    this.vol = 0.45; this.duck = 1; this.el = null; this.started = false; this.order = []; this.i = -1;
  }
  _next() {
    if (!this.order.length || this.i >= this.order.length - 1) {
      const last = this.order[this.order.length - 1];
      this.order = this.tracks.map((_, k) => k).sort(() => Math.random() - 0.5);
      if (this.order[0] === last && this.order.length > 1) this.order.push(this.order.shift());
      this.i = -1;
    }
    this.i++;
    return this.tracks[this.order[this.i]];
  }
  start() {
    if (this.started) { if (this.el && this.el.paused && this.vol > 0) this.el.play().catch(() => {}); return; }
    this.started = true;
    const el = this.el = new window.Audio(); el.preload = 'auto'; el.crossOrigin = 'anonymous';
    el.addEventListener('ended', () => this.play(this._next()));
    el.addEventListener('error', () => setTimeout(() => this.play(this._next()), 1500));
    // pierwszy utwór zawsze spokojny (kosmiczny ambient), potem losowo
    this.order = [0]; this.i = -1;
    this.play(this._next());
  }
  play(src) { const el = this.el; if (!el) return; el.src = src; this._apply(); if (this.vol > 0) el.play().catch(() => {}); }
  _apply() { if (this.el) this.el.volume = Math.max(0, Math.min(1, this.vol * this.duck)); }
  setVolume(v) { this.vol = v; this._apply(); if (this.el) { if (v <= 0) this.el.pause(); else if (this.started && this.el.paused) this.el.play().catch(() => {}); } }
  // przyciszenie na czas wypowiedzi lektora
  setDuck(d) { this.duck = d; this._apply(); }
  pause(p) { if (!this.el) return; if (p) this.el.pause(); else if (this.vol > 0) this.el.play().catch(() => {}); }
}

// ---------- lektor: polski głos przeglądarki (najlepszy dostępny – naturalny, jeśli jest) ----------
export class Voice {
  constructor(music) {
    this.on = true; this.music = music; this.voice = null; this.ok = 'speechSynthesis' in window; this.t = 0;
    if (this.ok) { this._pick(); try { speechSynthesis.addEventListener('voiceschanged', () => this._pick()); } catch (e) {} }
  }
  _pick() {
    let vs = []; try { vs = speechSynthesis.getVoices(); } catch (e) { return; }
    const pl = vs.filter(v => /^pl/i.test(v.lang));
    const score = v => (/natural|neural|online/i.test(v.name) ? 10 : 0) + (/zofia|marek|agnieszka/i.test(v.name) ? 4 : 0) + (/paulina|adam|ewa|jacek/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
    this.voice = pl.sort((a, b) => score(b) - score(a))[0] || null;
  }
  get available() { return this.ok && !!this.voice; }
  say(text) {
    if (!this.on || !this.ok) return;
    if (!this.voice) this._pick();
    if (!this.voice) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = this.voice; u.lang = this.voice.lang; u.rate = 1.05; u.pitch = 0.95; u.volume = 1;
      u.onstart = () => this.music?.setDuck(0.45);
      u.onend = u.onerror = () => this.music?.setDuck(1);
      // krótka zwłoka – przy szybkim przewijaniu broni czyta tylko tę, na której się zatrzymasz
      clearTimeout(this.t); this.t = setTimeout(() => { try { speechSynthesis.speak(u); } catch (e) {} }, 220);
    } catch (e) {}
  }
}
