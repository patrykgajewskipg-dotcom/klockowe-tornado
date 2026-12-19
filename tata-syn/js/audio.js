/* TATA & SYN – lektor (Web Speech API) i delikatne efekty dźwiękowe (Web Audio, bez plików) */
(function (root) {
  'use strict';
  var synth = root.speechSynthesis || null;
  var voices = [];
  var plVoices = [];
  var speaking = false;
  var listeners = [];
  var settings = { voiceName: '', voiceVolume: 0.9, rate: 0.95, sfxVolume: 0.5 };

  function loadVoices() {
    if (!synth) return;
    try { voices = synth.getVoices() || []; } catch (e) { voices = []; }
    plVoices = voices.filter(function (v) { return /^pl(-|_|$)/i.test(v.lang || ''); });
    listeners.forEach(function (f) { f(); });
  }
  if (synth) {
    loadVoices();
    if ('onvoiceschanged' in synth) synth.onvoiceschanged = loadVoices;
    // Niektóre przeglądarki ładują głosy z opóźnieniem
    setTimeout(loadVoices, 600); setTimeout(loadVoices, 2500);
  }

  function pickVoice() {
    if (!plVoices.length) return null;
    var v = plVoices.filter(function (x) { return x.name === settings.voiceName; })[0];
    if (v) return v;
    // Preferuj głosy lokalne (działają offline)
    return plVoices.filter(function (x) { return x.localService; })[0] || plVoices[0];
  }

  var Speech = {
    supported: function () { return !!(synth && root.SpeechSynthesisUtterance); },
    available: function () { return Speech.supported() && plVoices.length > 0; },
    voices: function () { return plVoices.slice(); },
    current: function () { var v = pickVoice(); return v ? v.name : ''; },
    onChange: function (f) { listeners.push(f); },
    isSpeaking: function () { return speaking; },
    speak: function (text, onEnd) {
      if (!Speech.available()) return false;
      Speech.stop();
      var u = new SpeechSynthesisUtterance(text);
      var v = pickVoice();
      if (v) u.voice = v;
      u.lang = (v && v.lang) || 'pl-PL';
      u.volume = settings.voiceVolume;
      u.rate = settings.rate;
      u.onend = u.onerror = function () { speaking = false; listeners.forEach(function (f) { f(); }); if (onEnd) onEnd(); };
      speaking = true;
      listeners.forEach(function (f) { f(); });
      try { synth.speak(u); } catch (e) { speaking = false; return false; }
      return true;
    },
    stop: function () {
      if (!synth) return;
      try { synth.cancel(); } catch (e) { }
      if (speaking) { speaking = false; listeners.forEach(function (f) { f(); }); }
    }
  };

  /* ---------- Efekty dźwiękowe ---------- */
  var ctx = null, master = null;
  function ensureCtx() {
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination); } catch (e) { ctx = null; return null; }
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
    master.gain.value = settings.sfxVolume * 0.35;
    return ctx;
  }
  function tone(freq, start, dur, type, vol) {
    var c = ensureCtx(); if (!c || settings.sfxVolume <= 0) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    var t = c.currentTime + (start || 0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.5, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function whoosh() {
    var c = ensureCtx(); if (!c || settings.sfxVolume <= 0) return;
    var len = Math.floor(c.sampleRate * 0.35), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(500, c.currentTime); f.frequency.exponentialRampToValueAtTime(2200, c.currentTime + 0.3);
    var g = c.createGain(); g.gain.value = 0.35;
    s.connect(f); f.connect(g); g.connect(master); s.start();
  }
  var Sfx = {
    unlock: function () { ensureCtx(); },
    move: function () { tone(880, 0, 0.07, 'sine', 0.08); },
    select: function () { tone(660, 0, 0.18, 'triangle', 0.25); tone(990, 0.06, 0.22, 'sine', 0.18); },
    back: function () { tone(520, 0, 0.14, 'sine', 0.18); tone(390, 0.06, 0.18, 'sine', 0.14); },
    flip: function () { whoosh(); tone(1046, 0.18, 0.4, 'sine', 0.16); tone(1318, 0.26, 0.45, 'sine', 0.12); },
    next: function () { tone(784, 0, 0.16, 'triangle', 0.2); tone(1046, 0.08, 0.22, 'triangle', 0.18); },
    badge: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, i * 0.11, 0.5, 'triangle', 0.22); }); },
    error: function () { tone(330, 0, 0.2, 'sine', 0.15); }
  };

  root.TS_AUDIO = {
    Speech: Speech, Sfx: Sfx,
    configure: function (s) { for (var k in s) if (k in settings) settings[k] = s[k]; if (master) master.gain.value = settings.sfxVolume * 0.35; }
  };
})(this);
