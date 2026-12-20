// Wspólny, ANIMOWANY pasek ładowania dla wszystkich gier.
// 1) Ożywia istniejące paski gier (ruchome paski + pulsowanie), żeby było widać, że ładowanie trwa.
// 2) Gra bez własnego ekranu ładowania: <script src=".../wspolne/ladowanie.js" data-ekran="1"></script>
//    pokazuje pełny ekran „Ładowanie…” do chwili, gdy strona się wczyta.
//    Gra może go zamknąć wcześniej/później: window.ladowanieKoniec()
(function () {
  var me = document.currentScript;
  var css = [
    '@keyframes wlPasy{from{background-position:0 0}to{background-position:40px 0}}',
    '@keyframes wlPuls{0%,100%{opacity:1}50%{opacity:.55}}',
    '@keyframes wlKrec{to{transform:rotate(360deg)}}',
    '@keyframes wlBieg{0%{left:-40%}100%{left:100%}}',
    // paski gier: GRUZ (#lbar), Mini Music Maker (#load > i), Planetary (#loading .bar i)
    '#lbar,#load>i,#loading .bar i{background-image:repeating-linear-gradient(-45deg,rgba(255,255,255,.38) 0 10px,rgba(255,255,255,0) 10px 20px)!important;background-size:40px 40px!important;animation:wlPasy .7s linear infinite,wlPuls 1.4s ease-in-out infinite!important;min-width:6%}',
    '#load,#loading .bar{position:relative;overflow:hidden}',
    // Godot (Kaiju, Bitwa, Gołąb): <progress id="status-progress">
    '#status-progress{height:18px!important;border-radius:9px!important;overflow:hidden;background:rgba(255,255,255,.15)!important;border:0!important}',
    '#status-progress::-webkit-progress-bar{background:rgba(255,255,255,.15);border-radius:9px}',
    '#status-progress::-webkit-progress-value{border-radius:9px;background-color:#ff8a1a;background-image:repeating-linear-gradient(-45deg,rgba(255,255,255,.4) 0 10px,rgba(255,255,255,0) 10px 20px);background-size:40px 40px;animation:wlPasy .7s linear infinite}',
    '#status-progress::-moz-progress-bar{background-color:#ff8a1a;background-image:repeating-linear-gradient(-45deg,rgba(255,255,255,.4) 0 10px,rgba(255,255,255,0) 10px 20px);background-size:40px 40px;animation:wlPasy .7s linear infinite}',
    '#wlGodot{position:fixed;left:0;right:0;bottom:12vh;text-align:center;font:600 3vh/1.3 "Segoe UI",system-ui,sans-serif;color:#fff;text-shadow:0 2px 6px #000;z-index:9999;pointer-events:none}',
    '#wlGodot i{display:inline-block;width:3vh;height:3vh;margin-right:1.2vh;vertical-align:-0.6vh;border:.45vh solid rgba(255,255,255,.25);border-top-color:#ff8a1a;border-radius:50%;animation:wlKrec .8s linear infinite}',
    // pełny ekran dla gier bez własnego paska
    '#wlEkran{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3vh;background:#0b0f18;color:#fff;font:600 4vh/1.2 "Segoe UI",system-ui,sans-serif;transition:opacity .35s}',
    '#wlEkran .k{width:9vh;height:9vh;border:1vh solid rgba(255,255,255,.15);border-top-color:#ff8a1a;border-radius:50%;animation:wlKrec .8s linear infinite}',
    '#wlEkran .p{position:relative;width:46vh;height:2vh;border-radius:1vh;background:rgba(255,255,255,.12);overflow:hidden}',
    '#wlEkran .p b{position:absolute;top:0;bottom:0;width:40%;border-radius:1vh;background:linear-gradient(90deg,#ff7a1a,#ffd24a);animation:wlBieg 1.1s ease-in-out infinite}',
    '#wlEkran small{font-size:2.2vh;opacity:.7;animation:wlPuls 1.4s ease-in-out infinite}'
  ].join('\n');
  var st = document.createElement('style'); st.textContent = css;
  (document.head || document.documentElement).appendChild(st);

  // Godot: napis z procentami i kręciołkiem pod paskiem, dopóki pasek jest widoczny
  function godot() {
    var p = document.getElementById('status-progress'); if (!p) return;
    var lab = document.createElement('div'); lab.id = 'wlGodot'; lab.innerHTML = '<i></i><span>Ładowanie…</span>';
    document.body.appendChild(lab);
    var t0 = Date.now();
    var iv = setInterval(function () {
      var box = document.getElementById('status');
      var vis = box && getComputedStyle(box).display !== 'none' && getComputedStyle(box).visibility !== 'hidden' && box.offsetParent !== null;
      var sp = lab.querySelector('span');
      if (!vis && Date.now() - t0 > 1500) { clearInterval(iv); lab.remove(); return; }
      var pr = p.max ? p.value / p.max : 0;
      var pv = getComputedStyle(p).display !== 'none';
      sp.textContent = pv && pr > 0 ? (pr >= 0.999 ? 'Uruchamianie gry…' : 'Ładowanie… ' + Math.round(pr * 100) + '%') : 'Ładowanie…';
    }, 200);
  }

  // pełny ekran ładowania
  var ekran = null;
  if (me && me.getAttribute('data-ekran') === '1') {
    ekran = document.createElement('div'); ekran.id = 'wlEkran';
    ekran.innerHTML = '<div class="k"></div><div>Ładowanie gry…</div><div class="p"><b></b></div><small>chwilka cierpliwości</small>';
    document.documentElement.appendChild(ekran);
  }
  window.ladowanieKoniec = function () {
    if (!ekran) return; var e = ekran; ekran = null;
    e.style.opacity = '0'; setTimeout(function () { e.remove(); }, 400);
  };
  window.addEventListener('load', function () {
    if (me && me.getAttribute('data-sam') === '1') return; // gra sama zamknie ekran
    requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(window.ladowanieKoniec, 150); }); });
  });
  // pasek pełny = koniec animacji (żeby „Gotowe” nie wyglądało na dalsze ładowanie)
  var ivB = setInterval(function () {
    var bars = document.querySelectorAll('#lbar,#load>i,#loading .bar i'), left = 0;
    for (var i = 0; i < bars.length; i++) {
      var b = bars[i], par = b.parentElement, full = par && par.clientWidth > 0 && b.offsetWidth >= par.clientWidth * 0.99;
      b.style.setProperty('animation', full ? 'none' : '', 'important');
      if (full) b.style.setProperty('background-image', 'none', 'important'); else { b.style.removeProperty('background-image'); left++; }
    }
  }, 250);
  setTimeout(function () { clearInterval(ivB); }, 180000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', godot); else godot();
})();
