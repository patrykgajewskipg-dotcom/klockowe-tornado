// Czarna skrzynka grafiki: liczy, co gra wysyła do karty graficznej, i zapisuje ostatnie zdarzenia.
// Przy utracie kontekstu WebGL ekran awarii pokazuje te dane (zdjęcie → wiadomo, co poprzedziło reset).
(function () {
  const D = window.__pdDiag = { t0: performance.now(), ev: [], mem: 0, up: 0, upS: 0, prog: 0, compileMs: 0, maxFrame: 0, frames: 0 };
  const now = () => ((performance.now() - D.t0) / 1000).toFixed(1);
  D.log = (m) => { D.ev.push(now() + 's ' + m); if (D.ev.length > 40) D.ev.shift(); };
  window.__pdLog = D.log;
  const P = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype; if (!P) return;
  const fmtB = { 32856: 4, 34842: 8, 34836: 16, 33325: 2, 33326: 4, 33327: 4, 33328: 8, 33321: 1, 35898: 4, 33190: 3, 35056: 4, 6408: 4, 36012: 4 };
  const wrap = (name, f) => { const o = P[name]; if (o) P[name] = function () { try { f.apply(this, arguments); } catch (e) {} return o.apply(this, arguments); }; };
  wrap('texStorage2D', (t, lv, f, w, h) => { const b = w * h * (fmtB[f] || 4) * (lv > 1 ? 1.33 : 1); D.mem += b; if (b > 8e6) D.log('tekstura ' + w + 'x' + h + ' ' + Math.round(b / 1e6) + 'MB'); });
  wrap('texImage2D', function () { const a = arguments; if (a[1] !== 0) return; let w, h; if (a.length >= 8) { w = a[3]; h = a[4]; } else { const s = a[5]; w = s && (s.width || s.videoWidth); h = s && (s.height || s.videoHeight); } const b = (w * h * 4) || 0; D.mem += b; if (b > 8e6) D.log('obraz ' + w + 'x' + h + ' ' + Math.round(b / 1e6) + 'MB'); });
  wrap('renderbufferStorageMultisample', (t, s, f, w, h) => { D.mem += w * h * (fmtB[f] || 4) * Math.max(1, s); D.log('bufor MSAA ' + w + 'x' + h + ' x' + s); });
  wrap('texSubImage2D', function () { const a = arguments; D.up += (a[4] * a[5] * 8) || 0; });
  const lp = P.linkProgram; P.linkProgram = function (p) { const t = performance.now(); const r = lp.apply(this, arguments); D.prog++; D.compileMs += performance.now() - t; return r; };
  const gs = P.getProgramParameter; P.getProgramParameter = function (p, n) { const t = performance.now(); const r = gs.apply(this, arguments); const dt = performance.now() - t; if (n === 0x8B82 && dt > 300) D.log('kompilacja shadera ' + Math.round(dt) + ' ms (nr ' + D.prog + ')'); return r; };
  let last = performance.now(), sec = 0, upLast = 0;
  (function loop() {
    const t = performance.now(), dt = t - last; last = t; D.frames++;
    if (dt > D.maxFrame) D.maxFrame = dt;
    if (dt > 700 && D.frames > 5 && t - (D._lastLong || 0) > 10000) { D._lastLong = t; D.log('długa klatka ' + Math.round(dt) + ' ms'); }
    if (t - sec > 5000) { const mb = (D.up - upLast) / 1e6; if (mb > 20) D.log('przesył do karty ' + Math.round(mb) + ' MB / 5 s'); upLast = D.up; sec = t; }
    requestAnimationFrame(loop);
  })();
  D.summary = () => 'pamięć karty (szac.) ' + Math.round(D.mem / 1e6) + ' MB · shadery ' + D.prog + ' (kompilacja ' + Math.round(D.compileMs) + ' ms) · najdłuższa klatka ' + Math.round(D.maxFrame) + ' ms · przesłano ' + Math.round(D.up / 1e6) + ' MB';
})();
