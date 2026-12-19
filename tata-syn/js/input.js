/* TATA & SYN – sterowanie: pad (Gamepad API), klawiatura, mysz/dotyk + własna nawigacja przestrzenna */
(function (root) {
  'use strict';
  var handler = function () { };
  var current = null;
  var layerFn = function () { return document.body; };
  var lastPadAction = 0;
  var padConnected = false;
  var padListeners = [];
  var focusListeners = [];

  /* ---------- Nawigacja przestrzenna ---------- */
  function visible(el) {
    if (el.disabled || el.getAttribute('aria-hidden') === 'true') return false;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  function items() {
    var layer = layerFn();
    if (!layer) return [];
    return Array.prototype.filter.call(layer.querySelectorAll('.nav'), visible);
  }
  function center(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

  function focus(el, opts) {
    if (!el) return;
    if (current && current !== el) current.classList.remove('focused');
    current = el;
    el.classList.add('focused');
    var tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') { try { el.focus({ preventScroll: true }); } catch (e) { } }
    else if (document.activeElement && document.activeElement !== el && document.activeElement.blur) document.activeElement.blur();
    if (!opts || opts.scroll !== false) scrollIntoViewSoft(el);
    focusListeners.forEach(function (f) { f(el); });
    if (opts && opts.sound) root.TS_AUDIO && root.TS_AUDIO.Sfx.move();
  }
  function scrollIntoViewSoft(el) {
    var sc = el.closest('.scroll');
    if (!sc) return;
    var r = el.getBoundingClientRect(), s = sc.getBoundingClientRect(), pad = 24;
    if (r.top < s.top + pad) sc.scrollTop -= (s.top + pad - r.top);
    else if (r.bottom > s.bottom - pad) sc.scrollTop += (r.bottom - s.bottom + pad);
    if (r.left < s.left + pad) sc.scrollLeft -= (s.left + pad - r.left);
    else if (r.right > s.right - pad) sc.scrollLeft += (r.right - s.right + pad);
  }

  function move(dir) {
    var list = items();
    if (!list.length) return false;
    if (!current || list.indexOf(current) < 0) { focus(list[0], { sound: true }); return true; }
    var cr = current.getBoundingClientRect(), c = center(cr);
    var best = null, bestScore = Infinity;
    list.forEach(function (el) {
      if (el === current) return;
      var r = el.getBoundingClientRect(), p = center(r);
      var dx = p.x - c.x, dy = p.y - c.y, primary, secondary;
      if (dir === 'left') { if (r.right > cr.left + 4 && dx > -4) return; primary = -dx; secondary = Math.abs(dy); }
      else if (dir === 'right') { if (r.left < cr.right - 4 && dx < 4) return; primary = dx; secondary = Math.abs(dy); }
      else if (dir === 'up') { if (r.bottom > cr.top + 4 && dy > -4) return; primary = -dy; secondary = Math.abs(dx); }
      else { if (r.top < cr.bottom - 4 && dy < 4) return; primary = dy; secondary = Math.abs(dx); }
      if (primary <= 0) return;
      // nakładanie się w osi poprzecznej – preferuj elementy „w jednej linii”
      var overlap = (dir === 'left' || dir === 'right')
        ? Math.min(r.bottom, cr.bottom) - Math.max(r.top, cr.top)
        : Math.min(r.right, cr.right) - Math.max(r.left, cr.left);
      var score = primary + secondary * (overlap > 0 ? 0.3 : 2.2);
      if (score < bestScore) { bestScore = score; best = el; }
    });
    if (best) { focus(best, { sound: true }); return true; }
    // brak elementu w tym kierunku – przewiń kontener, jeśli się da
    var sc = current.closest('.scroll');
    if (sc && (dir === 'up' || dir === 'down')) { sc.scrollTop += dir === 'down' ? 160 : -160; }
    return false;
  }

  function activate() {
    if (!current || !document.contains(current)) return false;
    var tag = current.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (current.type === 'checkbox') { current.click(); return true; }
      current.focus(); // na Xboxie otwiera klawiaturę ekranową
      return true;
    }
    current.click();
    return true;
  }

  function focusFirst(selector) {
    var list = items();
    var target = null;
    if (selector) { var layer = layerFn(); target = layer && layer.querySelector(selector); if (target && !visible(target)) target = null; }
    focus(target || list[0] || null, { scroll: true });
  }

  /* ---------- Klawiatura ---------- */
  var KEYMAP = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    Enter: 'confirm', ' ': 'confirm', Escape: 'back', Backspace: 'back',
    PageUp: 'lb', PageDown: 'rb', q: 'lb', e: 'rb', x: 'x', y: 'y', m: 'menu', h: 'view', F1: 'view'
  };
  document.addEventListener('keydown', function (ev) {
    if (/^Gamepad/.test(ev.key)) { ev.preventDefault(); return; } // zdarzenia generowane przez pad w starszym Edge – obsługujemy przez Gamepad API
    var a = document.activeElement;
    var typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.type !== 'checkbox' && a.type !== 'button';
    if (typing) {
      if (ev.key === 'Escape') { a.blur(); ev.preventDefault(); }
      else if (ev.key === 'Enter' && a.tagName === 'INPUT') { a.blur(); ev.preventDefault(); }
      return;
    }
    var action = KEYMAP[ev.key] || KEYMAP[ev.key.toLowerCase && ev.key.toLowerCase()];
    if (!action) return;
    if (Date.now() - lastPadAction < 150 && /up|down|left|right|confirm|back/.test(action)) { ev.preventDefault(); return; }
    ev.preventDefault();
    if (ev.repeat && (action === 'confirm' || action === 'back')) return;
    unlockAudio();
    handler(action);
  });

  /* ---------- Mysz / dotyk ---------- */
  var lastPointerMove = 0;
  document.addEventListener('pointermove', function () { lastPointerMove = Date.now(); }, { passive: true });
  document.addEventListener('pointerover', function (ev) {
    if (ev.pointerType === 'touch') return;
    // ignoruj „najechanie” wywołane zmianą ekranu pod nieruchomym kursorem
    if (Date.now() - lastPointerMove > 120) return;
    // podczas używania pada ignoruj kursor (np. tryb kursora w Edge na Xboxie)
    if (Date.now() - lastPadAction < 800) return;
    var el = ev.target.closest && ev.target.closest('.nav');
    if (el && el !== current && items().indexOf(el) >= 0) focus(el, { scroll: false });
  });
  document.addEventListener('pointerdown', function () { unlockAudio(); }, { passive: true });

  /* ---------- Pad ---------- */
  var BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  var prev = {};
  var dirState = { dir: null, since: 0, last: 0 };
  var REPEAT_DELAY = 420, REPEAT_RATE = 150;
  var polling = false;

  function pressed(gp, i) { var b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.5); }

  function poll() {
    var pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
    var now = performance.now();
    var any = false;
    for (var p = 0; p < pads.length; p++) {
      var gp = pads[p];
      if (!gp || !gp.connected) continue;
      any = true;
      var key = gp.index;
      var pv = prev[key] || {};
      var cur = {};
      // przyciski jednorazowe (wyzwalane zboczem – przytrzymanie nie powtarza akcji)
      [['A', 'confirm'], ['B', 'back'], ['X', 'x'], ['Y', 'y'], ['LB', 'lb'], ['RB', 'rb'], ['MENU', 'menu'], ['VIEW', 'view'], ['LT', 'lb'], ['RT', 'rb']].forEach(function (pair) {
        var down = pressed(gp, BTN[pair[0]]);
        cur[pair[0]] = down;
        if (down && !pv[pair[0]]) fire(pair[1]);
      });
      // kierunki: krzyżak lub lewy analog, z kontrolowanym powtarzaniem
      var ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, dir = null;
      if (pressed(gp, BTN.UP) || ay < -0.55) dir = 'up';
      else if (pressed(gp, BTN.DOWN) || ay > 0.55) dir = 'down';
      else if (pressed(gp, BTN.LEFT) || ax < -0.55) dir = 'left';
      else if (pressed(gp, BTN.RIGHT) || ax > 0.55) dir = 'right';
      if (p === firstPadIndex(pads)) {
        if (dir !== dirState.dir) { dirState = { dir: dir, since: now, last: now }; if (dir) fire(dir); }
        else if (dir && now - dirState.since > REPEAT_DELAY && now - dirState.last > REPEAT_RATE) { dirState.last = now; fire(dir); }
        // prawy analog – przewijanie
        var ry = gp.axes[3] || 0;
        if (Math.abs(ry) > 0.25) scrollBy(ry * 22);
      }
      prev[key] = cur;
    }
    if (any !== padConnected) { padConnected = any; padListeners.forEach(function (f) { f(any); }); }
    if (any) requestAnimationFrame(poll); else polling = false;
  }
  function firstPadIndex(pads) { for (var i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) return i; return -1; }
  function fire(action) { lastPadAction = Date.now(); unlockAudio(); handler(action); }
  function scrollBy(dy) {
    var layer = layerFn();
    var sc = (current && current.closest('.scroll')) || (layer && layer.querySelector('.scroll'));
    if (sc) sc.scrollTop += dy;
  }
  function startPolling() { if (!polling) { polling = true; requestAnimationFrame(poll); } }
  root.addEventListener('gamepadconnected', startPolling);
  // Niektóre przeglądarki nie wysyłają zdarzenia, dopóki nie naciśnie się przycisku – sprawdzamy okresowo
  setInterval(function () {
    if (polling) return;
    try { var pads = navigator.getGamepads ? navigator.getGamepads() : []; for (var i = 0; i < pads.length; i++) if (pads[i]) { startPolling(); break; } } catch (e) { }
  }, 1000);

  /* ---------- Przechwycenie „Wstecz” przeglądarki (np. przycisk B w Edge na Xboxie) ---------- */
  var trapArmed = false;
  function armBackTrap() {
    if (trapArmed || !root.history || !history.pushState) return;
    trapArmed = true;
    try { history.pushState({ ts: 1 }, ''); } catch (e) { return; }
    root.addEventListener('popstate', function () {
      try { history.pushState({ ts: 1 }, ''); } catch (e) { }
      if (Date.now() - lastPadAction < 200) return; // B z pada już obsłużony
      handler('back');
    });
  }

  var audioUnlocked = false;
  function unlockAudio() {
    armBackTrap();
    if (audioUnlocked) return;
    audioUnlocked = true;
    root.TS_AUDIO && root.TS_AUDIO.Sfx.unlock();
  }

  root.TS_INPUT = {
    setHandler: function (f) { handler = f; },
    setLayer: function (f) { layerFn = f; },
    move: move, activate: activate, focus: focus, focusFirst: focusFirst,
    current: function () { return current; },
    clear: function () { if (current) current.classList.remove('focused'); current = null; },
    padConnected: function () { return padConnected; },
    onPad: function (f) { padListeners.push(f); },
    onFocus: function (f) { focusListeners.push(f); },
    _poll: poll, _startPolling: startPolling
  };
})(this);
