/* Mini Music Maker – silnik audio.
   Graph  = mikser (6 ścieżek, pogłos, echo, efekty gałki, kompresor, limiter) – ten sam na żywo i przy eksporcie WAV
   Engine = zegar: wątek pomocniczy budzi planistę co 25 ms, a ten ustawia nuty z wyprzedzeniem,
            na zegarze karty dźwiękowej. Dzięki temu animacje ani menu nie mogą rozchwiać rytmu. */
(function (root) {
'use strict';
const L = root.Lib, S = root.Synth, ROWS = L.ROWS, PREV = ROWS; /* ścieżka nr 6 = odsłuch */
const bank = {}, AHEAD = 0.16;

const volCurve = v => v <= 0 ? 0 : Math.pow(v / 8, 1.7);
const audible = (s, r) => !s.mute[r] && (!s.solo.some(Boolean) || s.solo[r]);

class Graph {
  constructor(ctx, out) {
    this.ctx = ctx; const G = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const bus = G(0.62);
    this.lo = ctx.createBiquadFilter(); this.lo.type = 'lowpass'; this.lo.frequency.value = 20000; this.lo.Q.value = 0.8;
    this.hi = ctx.createBiquadFilter(); this.hi.type = 'highpass'; this.hi.frequency.value = 10; this.hi.Q.value = 0.8;
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -16; glue.knee.value = 10; glue.ratio.value = 2.5; glue.attack.value = 0.012; glue.release.value = 0.16;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09;
    const soft = ctx.createWaveShaper(), n = 4097, c = new Float32Array(n); /* ostatnia deska: nigdy powyżej 0,97 */
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
    soft.curve = c; this.pre = G(1.6); /* głośniej (rodzic: „za cicho”) – limiter niżej, więcej wzmocnienia */
    bus.connect(this.lo); this.lo.connect(this.hi); this.hi.connect(glue); glue.connect(lim); lim.connect(this.pre); this.pre.connect(soft);
    this.master = G(1); soft.connect(this.master); this.master.connect(out || ctx.destination);
    const rev = ctx.createConvolver(), ir = S.impulse(1.9 * ctx.sampleRate / S.SR), b = ctx.createBuffer(2, ir[0].length, ctx.sampleRate); /* pogłos musi mieć częstotliwość karty dźwiękowej (44,1 / 48 / 96 kHz) */ ir.forEach((x, i) => b.copyToChannel(x, i)); rev.buffer = b;
    const rvIn = G(1), rvOut = G(0.85); rvIn.connect(rev); rev.connect(rvOut); rvOut.connect(bus);
    const dl = G(1), a = ctx.createDelay(1.5), d = ctx.createDelay(1.5), fb = G(0.42), lp = ctx.createBiquadFilter(), m = ctx.createChannelMerger(2); lp.type = 'lowpass'; lp.frequency.value = 3800;
    dl.channelCount = 1; dl.channelCountMode = 'explicit'; dl.connect(a); a.connect(m, 0, 0); a.connect(d); d.connect(m, 0, 1); d.connect(lp); lp.connect(fb); fb.connect(a); m.connect(bus); this.dA = a; this.dB = d;
    this.echo = G(0); this.hi.connect(this.echo); this.echo.connect(dl); /* echo z prawej gałki */
    this.bus = bus; this.tr = [];
    for (let r = 0; r <= ROWS; r++) { const t = { dry: G(1), rv: G(1), dl: G(1), an: null }; t.dry.connect(bus); t.rv.connect(rvIn); t.dl.connect(dl); this.tr.push(t); }
    this.voices = new Set();
  }
  tempo(bpm, t) { const x = 60 / bpm * 0.75; for (const d of [this.dA, this.dB]) t === undefined ? d.delayTime.value = x : d.delayTime.setTargetAtTime(x, t, 0.08); }
  levels(s, t) { for (let r = 0; r < ROWS; r++) { const v = audible(s, r) ? volCurve(s.vol[r]) : 0, k = this.tr[r]; for (const n of [k.dry, k.rv, k.dl]) t === undefined ? n.gain.value = v : (n.gain.cancelScheduledValues(t), n.gain.setTargetAtTime(v, t, 0.018)); } }
  voice(buf, rate, t, dur, rel, vel, row, tile, tag) {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), tr = this.tr[row]; src.buffer = buf; src.playbackRate.value = rate; src.connect(g);
    g.gain.setValueAtTime(vel, t); let end = t + buf.duration / rate;
    if (dur && t + dur + rel < end) { g.gain.setValueAtTime(vel, t + dur); g.gain.setTargetAtTime(0, t + dur, rel / 4.5); end = t + dur + rel * 1.5; }
    g.connect(tr.dry);
    if (tile.rv) { const x = c.createGain(); x.gain.value = tile.rv; g.connect(x); x.connect(tr.rv); }
    if (tile.dl) { const x = c.createGain(); x.gain.value = tile.dl; g.connect(x); x.connect(tr.dl); }
    src.start(t); src.stop(end);
    const v = { src, g, t, end, row, tag, ch: tile.ch, vel }; this.voices.add(v); src.onended = () => { this.voices.delete(v); g.disconnect(); };
  }
  fade(v, t, tau) { if (v.dead) return; v.dead = true; const at = Math.max(t, 0); v.g.gain.cancelScheduledValues(at); if (v.t > at) { v.g.gain.setValueAtTime(0, at); } else v.g.gain.setTargetAtTime(0, at, tau); try { v.src.stop(Math.max(at, v.t) + tau * 7); } catch (e) {} }
  cut(fn, t, tau) { for (const v of this.voices) if (fn(v)) this.fade(v, t, tau || 0.012); }
  /* jeden krok jednego kafelka */
  play(tile, row, bar, step, t, sd, mood, tag, chordBar) {
    const ev = tile.ev[(bar % tile.bars) * 16 + step]; if (!ev.length) return 0;
    if (tile.ch) this.cut(v => v.row === row && v.ch && v.t < t - 0.001, t, 0.03);
    let top = 0;
    for (const e of ev) {
      const vel = e.v * tile.g * (e.g || 1); top = Math.max(top, e.v);
      if (e.smp) { const b = bank[e.smp]; if (b) this.voice(b, 1, t, 0, 0, vel, row, tile, tag); continue; }
      const P = S.PITCHED[e.inst], ns = L.notes(e, mood, chordBar), dur = e.len * sd * (e.len >= 16 ? 1 : 0.94);
      ns.forEach((n, i) => {
        let r = P.roots[0]; for (const x of P.roots) if (Math.abs(x - n) < Math.abs(r - n)) r = x;
        const b = bank[e.inst + ':' + r]; if (!b) return;
        const up = tile.st && e.kind === 'v' ? (step % 4 === 2 ? ns.length - 1 - i : i) * tile.st : 0;
        this.voice(b, Math.pow(2, (n - r) / 12), t + up, dur - up, P.rel, vel * (ns.length > 1 ? 0.62 : 1), row, tile, tag);
      });
    }
    return top;
  }
}
const swingOf = (s, step, sd) => step & 1 ? s.swing * 0.07 * sd : 0;

class Engine {
  constructor() {
    this.song = L.blank(); this.state = 'stop'; this.bar = 0; this.step = 0; this.next = 0; this.vis = []; this.prev = null; this.on = null; this.head = { bar: 0, step: 0, t: 0, sd: 0.1 };
  }
  init() {
    const AC = root.AudioContext || root.webkitAudioContext; this.ctx = new AC({ latencyHint: 'interactive' }); this.g = new Graph(this.ctx);
    this.g.tr.forEach(t => { t.an = this.ctx.createAnalyser(); t.an.fftSize = 512; t.dry.connect(t.an); });
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 2048; this.an.smoothingTimeConstant = 0.78; this.g.master.connect(this.an);
    const tick = () => this.tick();
    try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'], { type: 'text/javascript' }))); w.onmessage = tick; w.onerror = () => setInterval(tick, 25); } catch (e) { setInterval(tick, 25); }
  }
  /* wytworzenie sampli: równolegle w kilku wątkach, a gdy to niemożliwe – w głównym */
  /* prawdziwe nagrania (folder snd/, a w wersji PC wbudowane w plik); gdy któregoś brak, w jego miejsce powstaje dawny dźwięk z syntezy */
  load(progress) {
    const R = root.RealSounds || { pitched: {}, hits: [] }, old = {}, ctx = this.ctx;
    for (const k in R.pitched) { old[k] = S.PITCHED[k].roots; S.PITCHED[k].roots = R.pitched[k]; }
    /* paczki: kilka dźwięków w jednym pliku (pk_*.ogg), klucz -> [początek s, długość s] */
    const PK = R.packs || {}, inPack = new Set(), bankKey = k => { const m = /^(.+)_(\d+)$/.exec(k); return m && R.pitched[m[1]] ? m[1] + ':' + m[2] : k; };
    for (const p in PK) for (const k in PK[p]) inPack.add(k);
    const files = [...R.hits.filter(h => !inPack.has(h)).map(h => [h, h]), ...Object.entries(R.pitched).flatMap(([k, rs]) => rs.filter(r => !inPack.has(k + '_' + r)).map(r => [k + '_' + r, k + ':' + r])), ...Object.keys(PK).map(p => ['pk_' + p, '#' + p])];
    const cutPack = (p, b) => { const sr = b.sampleRate; for (const [k, [st, du]] of Object.entries(PK[p])) { const s0 = Math.round(st * sr), n = Math.max(1, Math.min(Math.round(du * sr), b.length - s0)), nb = ctx.createBuffer(b.numberOfChannels, n, sr), fi = Math.min(n >> 3, Math.round(sr * 0.001)), fo = Math.min(n >> 2, Math.round(sr * 0.004));
      for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c).slice(s0, s0 + n); for (let i = 0; i < fi; i++) d[i] *= i / fi; for (let i = 0; i < fo; i++) d[n - 1 - i] *= i / fo; nb.copyToChannel(d, c); } bank[bankKey(k)] = nb; } };
    const fail = new Set(); let got = 0;
    const one = ([f, key]) => fetch((root.SND_DATA && root.SND_DATA[f]) || 'snd/' + f + '.ogg').then(r => { if (!r.ok) throw Error(f); return r.arrayBuffer(); })
      .then(b => new Promise((ok, no) => { const p = ctx.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }))
      .then(b => { if (key[0] === '#') cutPack(key.slice(1), b); else bank[key] = b; }, () => { if (key[0] === '#') { for (const k in PK[key.slice(1)]) fail.add(bankKey(k).split(':')[0]); } else fail.add(key.split(':')[0]); })
      .then(() => progress(0.7 * ++got / files.length));
    let i = 0; const lane = () => i < files.length ? one(files[i++]).then(lane) : Promise.resolve();
    return Promise.all(Array.from({ length: 6 }, lane)).then(() => {
      for (const k of fail) if (old[k]) { S.PITCHED[k].roots = old[k]; for (const r of R.pitched[k]) delete bank[k + ':' + r]; }
      const real = j => { const k = j.split(':')[0]; return !fail.has(k) && (j.includes(':') ? !!R.pitched[k] : R.hits.includes(j)); };
      this.failed = [...fail];
      return this.synth(S.jobs.filter(j => !real(j)), p => progress(0.7 + 0.3 * p));
    });
  }
  synth(list, progress) {
    if (!list.length) { progress(1); return Promise.resolve(); }
    const all = list.slice(), todo = new Set(all), put = (j, ch) => { if (!todo.delete(j)) return; const b = this.ctx.createBuffer(ch.length, ch[0].length, S.SR); ch.forEach((c, i) => b.copyToChannel(c, i)); bank[j] = b; progress(1 - todo.size / all.length); };
    return new Promise(done => {
      let mode = '', ws = [];
      const local = () => { if (mode === 'local') return; mode = 'local'; ws.forEach(w => w.terminate()); const run = () => { const t = performance.now(); for (const j of todo) { put(j, S.render(j)); if (performance.now() - t > 24) break; } todo.size ? setTimeout(run, 0) : done(); }; run(); };
      try {
        const n = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
        for (let k = 0; k < n; k++) { const w = new Worker(root.SYNTH_URL || 'js/synth.js'); ws.push(w); w.onerror = e => { if (e.preventDefault) e.preventDefault(); local(); }; w.onmessage = e => { put(e.data.j, e.data.ch); if (!todo.size && mode !== 'local') { mode = 'ok'; ws.forEach(x => x.terminate()); done(); } }; w.postMessage(all.filter((_, i) => i % n === k)); }
        let last = todo.size; const watch = setInterval(() => { if (mode || !todo.size) return clearInterval(watch); if (todo.size === last) { clearInterval(watch); local(); } last = todo.size; }, 4000);
      } catch (e) { local(); }
    });
  }
  get sd() { return 60 / this.song.bpm / 4; }
  get now() { return this.ctx.currentTime; }
  unlock() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
  setSong(s) { this.song = s; this.apply(); if (this.bar >= Math.max(1, L.songBars(s))) this.bar = 0; }
  apply() { this.g.levels(this.song, this.now); this.g.tempo(this.song.bpm, this.now); }
  play() { if (this.state === 'play') return; this.unlock(); this.stopPreview(); this.next = this.now + 0.06; this.state = 'play'; this.head = { bar: this.bar, step: this.step, t: this.next, sd: this.sd }; this.emit(); }
  pause() { if (this.state !== 'play') return; this.rewind(); this.state = 'pause'; this.g.cut(() => true, this.now, 0.015); this.vis = []; this.emit(); }
  stop() { this.state = 'stop'; this.bar = this.step = 0; this.g.cut(() => true, this.now, 0.015); this.prev = null; this.vis = []; this.head = { bar: 0, step: 0, t: 0, sd: this.sd }; this.emit(); }
  rewind() { const p = this.pos(); this.bar = Math.floor(p); this.step = Math.floor((p - this.bar) * 16) % 16; }
  seek(bar) { if (this.state === 'play') { this.g.cut(v => v.row < ROWS, this.now, 0.015); this.vis = []; this.next = this.now + 0.05; } this.bar = bar; this.step = 0; this.head = { bar, step: 0, t: this.now + 0.05, sd: this.sd }; }
  emit() { if (this.on) this.on(this.state); }
  pos() { if (this.state !== 'play') return this.state === 'pause' ? this.bar + this.step / 16 : 0; const h = this.head; return h.bar + (h.step + Math.min(0.999, Math.max(0, (this.now - h.t) / h.sd))) / 16; }
  /* zdarzenia, które właśnie słychać – dla animacji */
  drain() { const out = [], now = this.now; while (this.vis.length && this.vis[0].t <= now) { const e = this.vis.shift(); if (e.bar >= 0) this.head = { bar: e.bar, step: e.step, t: e.hd, sd: e.sd }; out.push(e); } return out; }
  tick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.now;
    if (this.state !== 'play') { if (this.prev) this.tickPreview(now); return; }
    if (this.next < now - 0.02) this.next = now + 0.03; /* po zacięciu systemu: wracamy do rytmu zamiast gonić */
    while (this.next < now + AHEAD) {
      const s = this.song, sd = this.sd, n = Math.max(1, L.songBars(s)); if (this.bar >= n) this.bar = 0;
      if (this.count > 0) { const k = 16 - this.count; if (k % 4 === 0) this.g.voice(bank.wood, k ? 1 : 1.26, this.next, 0, 0, 0.4, PREV, { rv: 0.1, dl: 0 }, 'c'); this.vis.push({ t: this.next, bar: -2, step: k, rows: [], sd }); this.next += sd; if (!--this.count) { this.rec = { t0: this.next, sd, bar: 0, ev: [] }; } continue; }
      const rc = this.rec; if (rc && rc.bar >= L.BARS) { rc.full = true; break; } const ab = rc ? rc.bar : this.bar; /* przy nagrywaniu krótka piosenka się zapętla, a akordy idą dalej */
      const t = this.next + swingOf(s, this.step, sd), rows = [];
      for (let r = 0; r < ROWS; r++) {
        const id = s.g[r][this.bar], T = id && L.tile(s, id); if (!T) continue; const v = this.g.play(T, r, ab, this.step, t, sd, s.mood, r + ':' + this.bar, ab);
        if (v && audible(s, r)) rows.push([r, v, T.c]);
      }
      if (this.guide && !L.songBars(s)) { const v = this.g.play(this.guide, PREV, ab, this.step, t, sd, s.mood, 'g', ab); if (v) rows.push([PREV, v * 0.3, this.guide.c]); }
      const p = this.prev; if (p) { if (p.shot && p.wait && this.step % 2 === 0) { p.wait = false; p.off = this.step; } if (!p.wait || !p.shot) { const st = p.shot ? (this.step - p.off + 16) % 16 : this.step; const v = this.g.play(p.tile, PREV, p.tile.my ? this.bar : 0, st, t, sd, s.mood, 'p', this.bar); if (v) rows.push([PREV, v, p.tile.c]); if (++p.n >= 16) this.prev = null; } }
      this.vis.push({ t, bar: this.bar, step: this.step, rows, sd, hd: this.next, rb: rc ? rc.bar : -1 });
      this.next += sd; if (++this.step > 15) { this.step = 0; if (rc) rc.bar++; if (++this.bar >= n) this.bar = 0; }
    }
  }
  tickPreview(now) {
    const p = this.prev; if (p.next === undefined) p.next = now + 0.03; if (p.next < now - 0.1) p.next = now + 0.03;
    while (this.prev && p.next < now + AHEAD) { const sd = this.sd, b = p.n >> 4, v = this.g.play(p.tile, PREV, b, p.n & 15, p.next + swingOf(this.song, p.n, sd), sd, this.song.mood, 'p', b); this.vis.push({ t: p.next, bar: -1, step: p.n, rows: v ? [[PREV, v, p.tile.c]] : [], sd }); p.next += sd; if (++p.n >= (p.tile.my ? p.tile.bars * 16 : 16)) this.prev = null; }
  }
  preview(id) { this.unlock(); this.stopPreview(); const tile = L.tile(this.song, id); if (!tile) return; this.prev = { tile, n: 0, shot: !!tile.ch && tile.c !== 1, wait: true }; this.tick(); }
  stopPreview() { this.prev = null; if (this.g) this.g.cut(v => v.row === PREV, this.now, 0.02); if (this.state !== 'play') this.vis = []; }
  /* ---- granie na żywo ----
     Dźwięk trafia w najbliższą szesnastkę: spóźniony gra od razu, za wczesny czeka chwilkę na rytm. */
  /* mała ręka nie jest równa: dziwne szesnastki (nieparzyste) zapisują się tylko przy celnym trafieniu, reszta idzie do najbliższej ósemki */
  snap(x) { const k = Math.round(x); return (k & 1) && Math.abs(x - k) > 0.25 ? k + (x > k ? 1 : -1) : k; }
  grid() { const heard = this.now - Math.min(0.2, this.ctx.outputLatency || 0), x = (heard - this.next) / this.sd + this.step, d = this.snap(x) - x; return { heard, wait: this.state === 'play' && d > 0 && d <= 0.5 ? d * this.sd : 0 }; }
  hit(set, pad) {
    this.unlock(); const S2 = L.SETS[set], e = L.liveEv(set, pad, 1), { heard, wait } = this.grid(), t = this.now + (wait > 0.004 ? wait : 0), tl = { rv: 0.15, dl: 0 }, tag = 'l' + set + ':' + pad; let note = null;
    if (e.smp) { this.g.voice(bank[e.smp], 1, t, 0, 0, e.g, PREV, tl, tag); }
    else { const P = S.PITCHED[e.inst], n = L.notes(e, this.song.mood, 0)[0]; let r = P.roots[0]; for (const x of P.roots) if (Math.abs(x - n) < Math.abs(r - n)) r = x; this.g.voice(bank[e.inst + ':' + r], Math.pow(2, (n - r) / 12), t, 0, 0, e.g, PREV, tl, tag); }
    const v = [...this.g.voices].pop(), rc = this.rec; if (rc) { const st = Math.max(0, this.snap((heard - rc.t0) / this.sd)); if (st < L.BARS * 16 && !rc.ev.some(x => x[0] === st && x[1] === set && x[2] === pad)) { note = [st, set, pad, e.smp ? 1 : 2]; rc.ev.push(note); } }
    return { v, t, at: heard, note, smp: !!e.smp, rel: e.smp ? 0 : S.PITCHED[e.inst].rel };
  }
  lift(h) { if (!h || h.smp) return; const now = this.now, end = Math.max(now, h.t + this.sd * 0.9); if (h.note) h.note[3] = Math.max(1, Math.min(16, Math.round((now - h.t) / this.sd))); this.g.fade(h.v, end, h.rel / 3); }
  startRec() { this.stop(); this.unlock(); this.rec = null; this.count = 16; this.next = this.now + 0.12; this.state = 'play'; this.head = { bar: 0, step: 0, t: this.next + 16 * this.sd, sd: this.sd }; this.emit(); }
  /* koniec nagrania: pełne takty; kto nacisnął tuż po kresce, nie dostaje pustego taktu */
  endRec() { const r = this.rec; this.rec = null; this.count = 0; const st = r ? (this.now - r.t0) / this.sd : 0; this.stop(); if (!r || !r.ev.length) return null; const last = Math.max(...r.ev.map(e => e[0])); let len = Math.ceil((st - 3) / 16); len = Math.min(L.BARS, Math.max(1, len, (last >> 4) + 1)); return { ev: r.ev, len }; }
  /* zmiana pola w trakcie grania: zaplanowane i brzmiące nuty tego pola gasną miękko */
  clearCell(r, b) { const k = r + ':' + b; this.g.cut(v => v.tag === k, this.now, 0.012); }
  /* prawa gałka: lewo = pod wodą, prawo = radyjko, góra = echo */
  wobble(x, y) { const t = this.now, g = this.g; g.lo.frequency.setTargetAtTime(x < -0.2 ? 20000 * Math.pow(0.014, (-x - 0.2) / 0.8) : 20000, t, 0.03); g.lo.Q.setTargetAtTime(x < -0.2 ? 5 : 0.8, t, 0.03); g.hi.frequency.setTargetAtTime(x > 0.2 ? 60 * Math.pow(35, (x - 0.2) / 0.8) : 10, t, 0.03); g.echo.gain.setTargetAtTime(y < -0.25 ? Math.min(0.55, (-y - 0.25) * 0.8) : 0, t, 0.03); }
  /* eksport: ten sam mikser i te same wzory, liczone szybciej niż w czasie rzeczywistym */
  /* długa piosenka: jeden ciągły render, ale nuty dopisywane po kawałku w trakcie (suspend/resume) –
     dźwięk identyczny jak przy jednym renderze, a przeglądarka nie dźwiga naraz tysięcy nut */
  async render(song, loops) {
    const n = L.songBars(song); if (!n) return null; const sd = 60 / song.bpm / 4, reps = loops || (n <= 4 ? 4 : n <= 8 ? 2 : 1), total = n * reps;
    if (total <= 16) return this.renderPart(song, loops);
    const SR = 44100, CH = 4, T = total * 16 * sd + 0.05, ctx = new OfflineAudioContext(2, Math.ceil((T + 2.2) * SR), SR), g = new Graph(ctx); g.levels(song); g.tempo(song.bpm);
    const part = a => { let t = 0.05 + a * 16 * sd; for (let k = a; k < Math.min(total, a + CH); k++) { const b = k % n; for (let s = 0; s < 16; s++, t += sd) for (let r = 0; r < ROWS; r++) { const id = song.g[r][b]; if (id && audible(song, r)) g.play(L.tile(song, id), r, b, s, t + swingOf(song, s, sd), sd, song.mood, '', b); } } if (this.onProgress) this.onProgress(Math.min(1, (a + CH) / total)); };
    part(0);
    for (let a = CH; a < total; a += CH) { const at = Math.floor(Math.max(0, 0.05 + a * 16 * sd - 1) * SR / 128) * 128 / SR; ctx.suspend(at).then(() => { part(a); ctx.resume(); }); }
    g.master.gain.setValueAtTime(1, T + 1.2); g.master.gain.linearRampToValueAtTime(0, T + 2.15);
    return ctx.startRendering();
  }
  async renderPart(song, loops) {
    const n = L.songBars(song); if (!n) return null; const sd = 60 / song.bpm / 4, reps = loops || (n <= 4 ? 4 : n <= 8 ? 2 : 1), T = n * reps * 16 * sd + 0.05, ctx = new OfflineAudioContext(2, Math.ceil((T + 2.2) * 44100), 44100);
    const g = new Graph(ctx); g.levels(song); g.tempo(song.bpm); let t = 0.05;
    for (let k = 0; k < reps; k++) for (let b = 0; b < n; b++) { for (let s = 0; s < 16; s++, t += sd) for (let r = 0; r < ROWS; r++) { const id = song.g[r][b]; if (id && audible(song, r)) g.play(L.tile(song, id), r, b, s, t + swingOf(song, s, sd), sd, song.mood, '', b); } if (!(b & 3)) await new Promise(f => setTimeout(f, 0)); }
    g.master.gain.setValueAtTime(1, T + 1.2); g.master.gain.linearRampToValueAtTime(0, T + 2.15);
    return ctx.startRendering();
  }
  static wav(ab) {
    const n = ab.length, o = new DataView(new ArrayBuffer(44 + n * 4)), w = (p, s) => [...s].forEach((c, i) => o.setUint8(p + i, c.charCodeAt(0))), l = ab.getChannelData(0), r = ab.getChannelData(1);
    w(0, 'RIFF'); o.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); o.setUint32(16, 16, true); o.setUint16(20, 1, true); o.setUint16(22, 2, true); o.setUint32(24, ab.sampleRate, true); o.setUint32(28, ab.sampleRate * 4, true); o.setUint16(32, 4, true); o.setUint16(34, 16, true); w(36, 'data'); o.setUint32(40, n * 4, true);
    for (let i = 0, p = 44; i < n; i++, p += 4) { o.setInt16(p, Math.max(-1, Math.min(1, l[i])) * 32767, true); o.setInt16(p + 2, Math.max(-1, Math.min(1, r[i])) * 32767, true); }
    return new Blob([o], { type: 'audio/wav' });
  }
}
root.Engine = Engine; root.AudioBank = bank; root.audible = audible;
})(self);
