/* Powrót do menu głównego z każdej gry.
   Przytrzymaj na padzie jednocześnie WIDOK (dwa kwadraty) + MENU (trzy kreski) przez 1,5 s.
   Na klawiaturze: Shift + Escape. Nie zmienia niczego w samej grze. */
(function () {
  'use strict';
  if (window.__powrotMenu) return; window.__powrotMenu = true;
  var MENU = 'https://patrykgajewskipg-dotcom.github.io/klockowe-tornado/';
  var HOLD = 1500, start = 0, box = null, bar = null;

  function ui() {
    if (box) return;
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:50%;top:6vh;transform:translateX(-50%);z-index:2147483647;' +
      'background:rgba(8,12,24,.88);color:#fff;font:600 2.4vh/1.3 "Segoe UI",system-ui,sans-serif;' +
      'padding:1.4vh 2.6vh;border-radius:1.4vh;border:2px solid #7fe3ff;text-align:center;pointer-events:none;display:none';
    box.innerHTML = 'Powrót do menu…<div style="margin-top:1vh;height:.8vh;border-radius:1vh;background:#ffffff26;overflow:hidden">' +
      '<div style="height:100%;width:0;background:#7fe3ff"></div></div>';
    bar = box.querySelector('div div');
    (document.body || document.documentElement).appendChild(box);
  }
  function go() { location.href = MENU; }
  function loop(t) {
    var held = false, pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (var i = 0; i < pads.length; i++) {
      var p = pads[i];
      if (p && p.buttons && p.buttons[8] && p.buttons[9] && p.buttons[8].pressed && p.buttons[9].pressed) held = true;
    }
    if (held) {
      ui();
      if (!start) start = t;
      var k = Math.min(1, (t - start) / HOLD);
      box.style.display = 'block'; bar.style.width = (k * 100) + '%';
      if (k >= 1) { go(); return; }
    } else if (start) { start = 0; if (box) box.style.display = 'none'; }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && e.shiftKey) go(); }, true);
})();
