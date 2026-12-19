/* TATA & SYN – ilustracje wektorowe (SVG generowane w kodzie, bez zewnętrznych plików) */
(function (root) {
  'use strict';
  var uid = 0;
  function nid(p) { uid++; return p + uid; }

  function grad(id, c1, c2, vertical) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (vertical === false ? 1 : 0) + '" y2="' + (vertical === false ? 0 : 1) + '">' +
      '<stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>';
  }
  function rgrad(id, c1, c2) {
    return '<radialGradient id="' + id + '" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></radialGradient>';
  }
  function heartPath(cx, cy, s) {
    return 'M' + cx + ' ' + (cy + s * 0.9) + ' C' + (cx - s * 1.6) + ' ' + (cy - s * 0.1) + ' ' + (cx - s * 0.7) + ' ' + (cy - s * 1.2) + ' ' + cx + ' ' + (cy - s * 0.45) +
      ' C' + (cx + s * 0.7) + ' ' + (cy - s * 1.2) + ' ' + (cx + s * 1.6) + ' ' + (cy - s * 0.1) + ' ' + cx + ' ' + (cy + s * 0.9) + 'Z';
  }
  function star(cx, cy, r, fill) {
    var p = '';
    for (var i = 0; i < 10; i++) {
      var a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      p += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1);
    }
    return '<path d="' + p + 'Z" fill="' + fill + '"/>';
  }
  function sparkle(cx, cy, r, fill) {
    return '<path d="M' + cx + ' ' + (cy - r) + ' Q' + cx + ' ' + cy + ' ' + (cx + r) + ' ' + cy + ' Q' + cx + ' ' + cy + ' ' + cx + ' ' + (cy + r) +
      ' Q' + cx + ' ' + cy + ' ' + (cx - r) + ' ' + cy + ' Q' + cx + ' ' + cy + ' ' + cx + ' ' + (cy - r) + 'Z" fill="' + fill + '"/>';
  }

  /* ---------- Emblematy krain (viewBox 0 0 200 200) ---------- */
  var EMBLEMS = {
    serca: function (L, g) {
      return '<defs>' + grad(g + 'a', '#fff3f6', '#ffc2d4') + grad(g + 'b', L.c1, L.c2) + '</defs>' +
        '<ellipse cx="100" cy="176" rx="72" ry="12" fill="#000" opacity=".18"/>' +
        '<rect x="38" y="80" width="30" height="92" rx="4" fill="url(#' + g + 'a)"/>' +
        '<rect x="132" y="80" width="30" height="92" rx="4" fill="url(#' + g + 'a)"/>' +
        '<rect x="62" y="104" width="76" height="68" fill="url(#' + g + 'a)"/>' +
        '<path d="M34 82 L53 46 L72 82Z M128 82 L147 46 L166 82Z" fill="url(#' + g + 'b)"/>' +
        '<path d="M60 106 L100 64 L140 106Z" fill="url(#' + g + 'b)"/>' +
        '<path d="M53 46 V26 L70 32 L53 38" fill="' + L.c1 + '"/><path d="M147 46 V26 L164 32 L147 38" fill="' + L.c1 + '"/>' +
        '<path d="' + heartPath(100, 150, 16) + '" fill="' + L.c2 + '"/>' +
        '<rect x="46" y="96" width="14" height="18" rx="7" fill="' + L.c2 + '" opacity=".75"/><rect x="140" y="96" width="14" height="18" rx="7" fill="' + L.c2 + '" opacity=".75"/>' +
        '<path d="' + heartPath(100, 32, 14) + '" fill="' + L.c1 + '" stroke="#fff" stroke-width="3"/>' +
        sparkle(30, 30, 8, '#fff') + sparkle(174, 70, 6, '#fff');
    },
    smiech: function (L, g) {
      return '<defs>' + rgrad(g + 's', '#fff7c2', L.c1) + grad(g + 'w', '#6fd6ff', '#1f7fc4') + '</defs>' +
        '<circle cx="100" cy="82" r="56" fill="url(#' + g + 's)"/>' +
        (function () { var r = ''; for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6; r += '<line x1="' + (100 + Math.cos(a) * 64) + '" y1="' + (82 + Math.sin(a) * 64) + '" x2="' + (100 + Math.cos(a) * 80) + '" y2="' + (82 + Math.sin(a) * 80) + '" stroke="' + L.c1 + '" stroke-width="7" stroke-linecap="round"/>'; } return r; })() +
        '<circle cx="80" cy="72" r="7" fill="#5a3100"/><circle cx="120" cy="72" r="7" fill="#5a3100"/>' +
        '<path d="M70 92 Q100 128 130 92 Q100 106 70 92Z" fill="#7a2c00"/><path d="M84 104 Q100 116 116 104 Q100 110 84 104Z" fill="#ff8a8a"/>' +
        '<circle cx="66" cy="92" r="8" fill="#ff9a5a" opacity=".6"/><circle cx="134" cy="92" r="8" fill="#ff9a5a" opacity=".6"/>' +
        '<path d="M14 160 Q40 146 66 160 T118 160 T170 160 T200 156 V200 H0 V164Z" fill="url(#' + g + 'w)"/>' +
        '<ellipse cx="100" cy="158" rx="46" ry="10" fill="#ffe3a0"/>' +
        '<path d="M100 156 Q96 130 108 112" stroke="#8a5a2b" stroke-width="5" fill="none"/>' +
        '<path d="M108 112 Q128 106 138 118 M108 112 Q92 100 80 110 M108 112 Q120 96 134 98" stroke="#2fa860" stroke-width="7" fill="none" stroke-linecap="round"/>';
    },
    marzenia: function (L, g) {
      return '<defs>' + grad(g + 'm', '#fffbe6', '#ffd97a') + grad(g + 'c', '#ffffff', L.glow) + '</defs>' +
        '<circle cx="100" cy="88" r="58" fill="' + L.c2 + '" opacity=".35"/>' +
        '<path d="M120 36 A56 56 0 1 0 150 132 A44 44 0 1 1 120 36Z" fill="url(#' + g + 'm)"/>' +
        '<circle cx="86" cy="80" r="5" fill="#e8c35a"/><circle cx="76" cy="108" r="7" fill="#e8c35a"/>' +
        star(150, 46, 12, '#fff3b0') + star(168, 92, 7, '#fff') + star(40, 46, 8, '#fff') +
        '<path d="M28 150 a22 22 0 0 1 34-18 a28 28 0 0 1 52 4 a20 20 0 0 1 26 20 H30 a14 14 0 0 1 -2-6Z" fill="url(#' + g + 'c)"/>' +
        '<path d="M110 172 a18 18 0 0 1 28-14 a22 22 0 0 1 40 6 a14 14 0 0 1 4 12 H110Z" fill="url(#' + g + 'c)" opacity=".9"/>';
    },
    wspomnienia: function (L, g) {
      return '<defs>' + grad(g + 'h', L.c1, L.c2) + grad(g + 'p', '#fff8ec', '#f1dcc0') + '</defs>' +
        '<path d="M14 164 Q50 128 100 146 T188 140 Q196 178 100 186 Q8 182 14 164Z" fill="url(#' + g + 'h)" opacity=".9"/>' +
        '<path d="M84 184 Q94 166 104 156 Q112 148 124 146" stroke="#fff3d6" stroke-width="8" fill="none" stroke-linecap="round"/>' +
        '<g transform="rotate(-8 92 82)"><rect x="46" y="34" width="92" height="98" rx="6" fill="url(#' + g + 'p)" stroke="#c99a6a" stroke-width="3"/>' +
        '<rect x="56" y="44" width="72" height="62" rx="3" fill="#9ad3f5"/><path d="M56 106 L80 78 L96 94 L108 82 L128 106Z" fill="#4fae6a"/>' +
        '<circle cx="112" cy="60" r="8" fill="#ffe17a"/><rect x="62" y="114" width="60" height="5" rx="2" fill="#c99a6a" opacity=".6"/></g>' +
        '<g transform="rotate(10 150 96)"><rect x="124" y="70" width="52" height="56" rx="5" fill="url(#' + g + 'p)" stroke="#c99a6a" stroke-width="3"/>' +
        '<path d="' + heartPath(150, 98, 10) + '" fill="' + L.c2 + '"/></g>' +
        '<rect x="163" y="140" width="6" height="22" rx="2" fill="#6b4a2b"/><circle cx="166" cy="134" r="15" fill="#3f9a5a"/><circle cx="158" cy="140" r="9" fill="#4fb36a"/>' +
        sparkle(34, 40, 7, '#fff') + sparkle(176, 40, 6, '#fff');
    },
    druzyna: function (L, g) {
      return '<defs>' + grad(g + 's', '#ffffff', L.glow) + grad(g + 'w', '#5fd0ff', '#1a6fb0') + grad(g + 'h', '#c97b3a', '#7a4318') + '</defs>' +
        '<path d="M100 30 V130" stroke="#6b3f1a" stroke-width="6"/>' +
        '<path d="M104 34 Q150 70 150 124 H104Z" fill="url(#' + g + 's)"/>' +
        '<path d="M96 54 Q66 84 66 124 H96Z" fill="url(#' + g + 's)" opacity=".92"/>' +
        '<path d="M100 30 L130 38 L100 46Z" fill="' + L.c1 + '"/>' +
        '<circle cx="124" cy="96" r="10" fill="' + L.c1 + '"/><circle cx="82" cy="104" r="7" fill="' + L.c2 + '"/>' +
        '<path d="M44 132 H160 L144 160 H62Z" fill="url(#' + g + 'h)"/>' +
        '<circle cx="80" cy="146" r="5" fill="#ffe3b0"/><circle cx="102" cy="146" r="5" fill="#ffe3b0"/><circle cx="124" cy="146" r="5" fill="#ffe3b0"/>' +
        '<path d="M0 162 Q25 150 50 162 T100 162 T150 162 T200 162 V200 H0Z" fill="url(#' + g + 'w)"/>' +
        '<path d="M10 180 Q35 170 60 180 T110 180 T160 180 T210 180" stroke="#bfefff" stroke-width="4" fill="none" opacity=".7"/>';
    },
    akademia: function (L, g) {
      return '<defs>' + grad(g + 'b', '#fffdf5', '#e9dcc0') + grad(g + 'o', '#b07a4a', '#6b4422') + grad(g + 'c', L.c1, L.c2) + '</defs>' +
        '<path d="M20 132 Q60 116 100 134 Q140 116 180 132 V170 Q140 154 100 172 Q60 154 20 170Z" fill="url(#' + g + 'c)"/>' +
        '<path d="M26 128 Q62 114 100 130 V164 Q62 150 26 162Z" fill="url(#' + g + 'b)"/><path d="M174 128 Q138 114 100 130 V164 Q138 150 174 162Z" fill="url(#' + g + 'b)"/>' +
        '<path d="M40 134 Q66 126 90 136 M40 144 Q66 136 90 146 M110 136 Q134 126 160 134 M110 146 Q134 136 160 144" stroke="#c9b48a" stroke-width="3" fill="none"/>' +
        '<ellipse cx="100" cy="88" rx="34" ry="40" fill="url(#' + g + 'o)"/>' +
        '<path d="M70 58 L76 40 L88 54Z M130 58 L124 40 L112 54Z" fill="#6b4422"/>' +
        '<circle cx="86" cy="80" r="14" fill="#fff"/><circle cx="114" cy="80" r="14" fill="#fff"/>' +
        '<circle cx="88" cy="82" r="7" fill="#1e2a44"/><circle cx="112" cy="82" r="7" fill="#1e2a44"/><circle cx="90" cy="79" r="2.5" fill="#fff"/><circle cx="114" cy="79" r="2.5" fill="#fff"/>' +
        '<path d="M94 96 L100 106 L106 96Z" fill="#ffb02e"/><ellipse cx="100" cy="112" rx="18" ry="12" fill="#e9c79a"/>' +
        '<path d="M66 44 H134 L100 30Z" fill="#1e2a44"/><rect x="82" y="42" width="36" height="8" fill="#1e2a44"/><path d="M134 44 V62" stroke="' + L.c1 + '" stroke-width="3"/><circle cx="134" cy="64" r="4" fill="' + L.c1 + '"/>';
    },
    bohaterowie: function (L, g) {
      return '<defs>' + grad(g + 's', L.c1, L.c2) + grad(g + 'g', '#fff4c2', '#f2b632') + grad(g + 'c', '#5b6dff', '#2a2f8a') + '</defs>' +
        '<path d="M60 50 Q30 120 44 176 L100 150 L156 176 Q170 120 140 50Z" fill="url(#' + g + 'c)" opacity=".9"/>' +
        '<path d="M100 26 L156 46 Q156 120 100 172 Q44 120 44 46Z" fill="url(#' + g + 'g)"/>' +
        '<path d="M100 38 L146 54 Q144 116 100 158 Q56 116 54 54Z" fill="url(#' + g + 's)"/>' +
        star(100, 92, 30, '#fff4c2') +
        
        sparkle(32, 40, 9, '#fff') + sparkle(170, 34, 7, '#fff') + sparkle(176, 110, 5, '#fff');
    },
    niespodzianki: function (L, g) {
      return '<defs>' + grad(g + 'b', L.c1, '#c44fb0') + grad(g + 'l', '#ffffff', '#e0f8ff') + grad(g + 'r', '#5ff2ff', L.c2) + '</defs>' +
        '<rect x="44" y="92" width="112" height="82" rx="8" fill="url(#' + g + 'b)"/>' +
        '<rect x="36" y="74" width="128" height="28" rx="6" fill="url(#' + g + 'b)" stroke="#fff" stroke-width="2" opacity=".95"/>' +
        '<rect x="92" y="74" width="16" height="100" fill="url(#' + g + 'r)"/>' +
        '<path d="M100 74 C70 40 50 60 70 74Z M100 74 C130 40 150 60 130 74Z" fill="url(#' + g + 'r)" stroke="#fff" stroke-width="2"/>' +
        '<circle cx="100" cy="72" r="8" fill="#fff"/>' +
        '<rect x="30" y="34" width="8" height="14" rx="2" fill="#ffd24a" transform="rotate(30 34 41)"/><rect x="160" y="30" width="8" height="14" rx="2" fill="#5fe0a8" transform="rotate(-25 164 37)"/>' +
        '<circle cx="54" cy="24" r="5" fill="#6cc8ff"/><circle cx="148" cy="60" r="4" fill="#ff7a9c"/><circle cx="26" cy="80" r="4" fill="#a98bff"/>' +
        star(176, 92, 9, '#fff3b0') + star(100, 22, 8, '#fff');
    }
  };

  function emblem(land, cls) {
    var g = nid('e');
    var fn = EMBLEMS[land.id] || EMBLEMS.niespodzianki;
    return '<svg class="' + (cls || 'emblem') + '" viewBox="0 0 200 200" aria-hidden="true">' + fn(land, g) + '</svg>';
  }

  /* Ilustracja panelu karty: niebo krainy, wzgórza, emblemat, gwiazdki */
  function cardPanel(land, golden) {
    var g = nid('p');
    var e = EMBLEMS[land.id] || EMBLEMS.niespodzianki;
    return '<svg class="card-art" viewBox="0 0 300 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
      grad(g + 'sky', golden ? '#3a2a05' : '#141a3a', golden ? '#b8860b' : land.c2) +
      grad(g + 'h1', land.c1, land.c2) + rgrad(g + 'gl', land.glow, 'rgba(0,0,0,0)') + '</defs>' +
      '<rect width="300" height="420" fill="url(#' + g + 'sky)"/>' +
      '<circle cx="150" cy="170" r="150" fill="url(#' + g + 'gl)" opacity=".55"/>' +
      star(40, 50, 5, '#fff') + star(260, 80, 4, '#fff') + star(220, 30, 3, '#fff') + star(70, 120, 3, '#fff') + star(250, 150, 3, '#fff') +
      '<path d="M0 330 Q70 290 150 320 T300 300 V420 H0Z" fill="url(#' + g + 'h1)" opacity=".55"/>' +
      '<path d="M0 360 Q90 330 170 356 T300 346 V420 H0Z" fill="' + land.c2 + '" opacity=".85"/>' +
      '<g transform="translate(40 110) scale(1.1)">' + e(land, g + 'x') + '</g>' +
      sparkle(56, 300, 7, '#fff') + sparkle(250, 250, 9, land.glow) + '</svg>';
  }

  /* Rewers karty */
  function cardBack(land, golden) {
    var g = nid('b');
    var c1 = golden ? '#ffd76a' : land.c1, c2 = golden ? '#8a5a00' : land.c2;
    var pattern = '';
    for (var y = 0; y < 6; y++) for (var x = 0; x < 9; x++) {
      pattern += '<path d="M' + (x * 70 + (y % 2) * 35) + ' ' + (y * 70 + 20) + ' l14 14 l-14 14 l-14 -14Z" fill="#fff" opacity=".07"/>';
    }
    return '<svg class="back-art" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
      grad(g + 'a', c1, c2) + rgrad(g + 'r', 'rgba(255,255,255,.35)', 'rgba(255,255,255,0)') + '</defs>' +
      '<rect width="600" height="400" fill="url(#' + g + 'a)"/>' + pattern +
      '<circle cx="300" cy="200" r="180" fill="url(#' + g + 'r)"/>' +
      '<circle cx="300" cy="200" r="118" fill="none" stroke="#fff3c4" stroke-width="4" opacity=".8"/>' +
      '<circle cx="300" cy="200" r="104" fill="rgba(0,0,0,.18)" stroke="#fff3c4" stroke-width="2" stroke-dasharray="6 8" opacity=".9"/>' +
      '<g transform="translate(215 115) scale(.85)">' + (EMBLEMS[land.id] || EMBLEMS.niespodzianki)(land, g + 'x') + '</g>' +
      '<rect x="18" y="18" width="564" height="364" rx="22" fill="none" stroke="#fff3c4" stroke-width="5" opacity=".85"/>' +
      '<rect x="32" y="32" width="536" height="336" rx="14" fill="none" stroke="#fff3c4" stroke-width="2" opacity=".6"/>' +
      sparkle(60, 60, 14, '#fff3c4') + sparkle(540, 60, 14, '#fff3c4') + sparkle(60, 340, 14, '#fff3c4') + sparkle(540, 340, 14, '#fff3c4') +
      '</svg>';
  }

  /* Ikony typów kart */
  var TYPE_ICONS = {
    two: '<circle cx="9" cy="8" r="4"/><circle cx="17" cy="10" r="3"/><path d="M2 21c0-5 3-8 7-8s7 3 7 8Z"/><path d="M14 21c0-3 1.5-6 4-6s4 3 4 6Z"/>',
    dad: '<circle cx="12" cy="6" r="4.5"/><path d="M3 22c0-6 4-9.5 9-9.5s9 3.5 9 9.5Z"/>',
    kid: '<circle cx="12" cy="9" r="3.6"/><path d="M5.5 22c0-4.6 3-7.3 6.5-7.3s6.5 2.7 6.5 7.3Z"/><path d="M10 3l2 2 2-2" stroke="currentColor" stroke-width="1.6" fill="none"/>',
    pair: '<path d="M2 4h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7l-4 3v-3H2a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" transform="translate(1 0)"/><path d="M22 9h-5v4a3 3 0 0 1-3 3h-2v1a2 2 0 0 0 2 2h4l3 2.5V19h1a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2Z"/>',
    task: '<path d="M12 2l2.6 6.1 6.6.6-5 4.4 1.5 6.5L12 16.3 6.3 19.6l1.5-6.5-5-4.4 6.6-.6Z"/>',
    idea: '<path d="M12 2a7 7 0 0 0-4 12.7V18h8v-3.3A7 7 0 0 0 12 2Z"/><rect x="8.5" y="19" width="7" height="3" rx="1.2"/>',
    gift: '<rect x="3" y="10" width="18" height="11" rx="1.5"/><rect x="2" y="7" width="20" height="4" rx="1"/><path d="M12 7c-2-4-6-4-6-1.5S10 7 12 7Zm0 0c2-4 6-4 6-1.5S14 7 12 7Z"/>',
    heart: '<path d="M12 21C4 15 2 11.5 2 8.5A5 5 0 0 1 12 6a5 5 0 0 1 10 2.5c0 3-2 6.5-10 12.5Z"/>'
  };
  function typeIcon(key) {
    return '<svg class="ticon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + (TYPE_ICONS[key] || TYPE_ICONS.task) + '</svg>';
  }

  /* Tło świata – statyczna warstwa SVG + osobne, lekkie warstwy animowane (tylko transform/opacity → kompozytor GPU) */
  function worldBackground() {
    var g = 'wb';
    var stars = '';
    var rng = 7;
    function r() { rng = (rng * 16807) % 2147483647; return rng / 2147483647; }
    for (var i = 0; i < 70; i++) {
      stars += '<circle cx="' + (r() * 1920).toFixed(0) + '" cy="' + (r() * 560).toFixed(0) + '" r="' + (0.8 + r() * 2.2).toFixed(1) + '" fill="#fff" opacity="' + (0.35 + r() * 0.6).toFixed(2) + '"/>';
    }
    var defsIsl = grad(g + 'isl', '#5fe0a8', '#137a55') + grad(g + 'rock', '#6b5aa8', '#2b2160') + grad(g + 'castle', '#ffe9f2', '#d9b3ff');
    var staticSvg = '<svg class="world" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
      '<linearGradient id="' + g + 'sky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1033"/><stop offset=".55" stop-color="#3b2a6e"/><stop offset=".85" stop-color="#c0608a"/><stop offset="1" stop-color="#ffb37a"/></linearGradient>' +
      rgrad(g + 'moon', '#fffbe0', 'rgba(255,240,190,0)') +
      grad(g + 'm1', '#3a2f7a', '#1c1846') + grad(g + 'm2', '#2a2466', '#121033') + grad(g + 'm3', '#1d6b5a', '#0b2a2a') + grad(g + 'water', '#3b6fd1', '#0b1a4a') +
      '</defs>' +
      '<rect width="1920" height="1080" fill="url(#' + g + 'sky2)"/>' +
      '<circle cx="1520" cy="230" r="260" fill="url(#' + g + 'moon)" opacity=".55"/>' +
      '<circle cx="1520" cy="230" r="92" fill="#fff6d6"/><circle cx="1490" cy="205" r="16" fill="#f0e2b0"/><circle cx="1550" cy="262" r="22" fill="#f0e2b0"/>' +
      '<path d="M0 760 L180 560 L320 700 L520 480 L760 720 L980 540 L1220 740 L1440 520 L1680 700 L1920 560 V1080 H0Z" fill="url(#' + g + 'm1)" opacity=".85"/>' +
      '<path d="M0 860 Q240 760 480 840 T960 820 T1440 840 T1920 800 V1080 H0Z" fill="url(#' + g + 'm2)"/>' +
      '<path d="M0 940 Q300 880 640 930 T1280 920 T1920 900 V1080 H0Z" fill="url(#' + g + 'water)" opacity=".9"/>' +
      '<path d="M120 980 Q300 960 520 984 M820 1000 Q1000 980 1220 1004 M1400 976 Q1600 960 1820 980" stroke="#9fc4ff" stroke-width="4" fill="none" opacity=".35"/>' +
      '<path d="M0 1000 Q200 930 360 990 T720 1000 V1080 H0Z" fill="url(#' + g + 'm3)"/>' +
      '<path d="M1300 1010 Q1500 940 1700 990 T1920 980 V1080 H1300Z" fill="url(#' + g + 'm3)"/>' +
      '</svg>';
    function layer(cls, x, y, w, h, vb, body) {
      // pozycje w procentach sceny 1920×1080; scena skaluje się jak „slice”
      return '<div class="wl ' + cls + '" style="left:' + (x / 19.2) + '%;top:' + (y / 10.8) + '%;width:' + (w / 19.2) + '%;height:' + (h / 10.8) + '%">' +
        '<svg viewBox="' + vb + '" width="100%" height="100%" aria-hidden="true"><defs>' + defsIsl + '</defs>' + body + '</svg></div>';
    }
    var layers =
      '<div class="wl w-stars" style="left:0;top:0;width:100%;height:52%"><svg viewBox="0 0 1920 560" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true">' + stars + '</svg></div>' +
      layer('w-cloud c1', 180, 200, 340, 140, '180 200 340 140', '<path d="M200 300 a60 60 0 0 1 100-40 a80 80 0 0 1 150 10 a50 50 0 0 1 60 60 H190 a30 30 0 0 1 10-30Z" fill="#fff" opacity=".18"/>') +
      layer('w-cloud c2', 1080, 80, 300, 140, '1080 80 300 140', '<path d="M1100 160 a50 50 0 0 1 90-30 a70 70 0 0 1 130 10 a40 40 0 0 1 50 50 H1090 a26 26 0 0 1 10-30Z" fill="#fff" opacity=".14"/>') +
      layer('w-float f1', 310, 290, 230, 330, '310 290 230 330',
        '<path d="M330 470 Q420 430 520 470 Q500 560 425 610 Q350 560 330 470Z" fill="url(#' + g + 'rock)"/>' +
        '<path d="M320 470 Q420 420 530 470 Q420 492 320 470Z" fill="url(#' + g + 'isl)"/>' +
        '<rect x="390" y="370" width="24" height="96" fill="url(#' + g + 'castle)"/><rect x="440" y="350" width="30" height="116" fill="url(#' + g + 'castle)"/><rect x="410" y="410" width="40" height="56" fill="url(#' + g + 'castle)"/>' +
        '<path d="M386 372 L402 336 L418 372Z M436 352 L455 306 L474 352Z" fill="#ff7a9c"/><circle cx="455" cy="380" r="6" fill="#ffd24a"/>') +
      layer('w-float f2', 1240, 450, 190, 220, '1240 450 190 220',
        '<path d="M1260 560 Q1330 530 1410 560 Q1395 630 1335 664 Q1275 630 1260 560Z" fill="url(#' + g + 'rock)"/>' +
        '<path d="M1250 560 Q1330 520 1420 560 Q1330 578 1250 560Z" fill="url(#' + g + 'isl)"/>' +
        '<path d="M1335 556 V500" stroke="#8a5a2b" stroke-width="6"/><circle cx="1335" cy="488" r="26" fill="#2fa860"/><circle cx="1312" cy="500" r="18" fill="#3fc070"/><circle cx="1358" cy="500" r="18" fill="#3fc070"/>');
    return '<div class="scene">' + staticSvg + layers + '</div>' +
      '<div class="tint"></div>' +
      '<div class="fireflies">' + (function () { var s = ''; for (var i = 0; i < 14; i++) s += '<i style="left:' + ((i * 37) % 100) + '%;top:' + (40 + (i * 23) % 55) + '%;animation-delay:-' + (i * 1.3).toFixed(1) + 's;animation-duration:' + (9 + (i % 5) * 2) + 's"></i>'; return s; })() + '</div>';
  }

  var api = { emblem: emblem, cardPanel: cardPanel, cardBack: cardBack, typeIcon: typeIcon, worldBackground: worldBackground, star: star, heartPath: heartPath };
  root.TS_ART = api;
})(this);
