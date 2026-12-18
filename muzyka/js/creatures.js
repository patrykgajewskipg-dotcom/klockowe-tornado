/* Mini Music Maker – stworki, które śpiewają ścieżki */
(function (root) {
'use strict';
const INK = '#0a2730';
const shapes = [
  (g, s) => { g.arc(0, 0, s, 0, 7); },
  (g, s) => { g.roundRect(-s * .95, -s * .9, s * 1.9, s * 1.85, s * .45); },
  (g, s) => { g.moveTo(0, -s * 1.15); g.bezierCurveTo(s * .55, -s * 1.1, s * 1.35, s * .95, s * .75, s * .95); g.lineTo(-s * .75, s * .95); g.bezierCurveTo(-s * 1.35, s * .95, -s * .55, -s * 1.1, 0, -s * 1.15); },
  (g, s) => { g.moveTo(-s * .9, -s * 1.15); g.quadraticCurveTo(-s * .4, -s * .7, 0, -s * .75); g.quadraticCurveTo(s * .4, -s * .7, s * .9, -s * 1.15); g.bezierCurveTo(s * 1.25, 0, s * 1.05, s, 0, s); g.bezierCurveTo(-s * 1.05, s, -s * 1.25, 0, -s * .9, -s * 1.15); },
  (g, s) => { g.roundRect(-s * .72, -s * 1.12, s * 1.44, s * 2.1, s * .7); },
  (g, s) => { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 - 1.57; g.moveTo(Math.cos(a) * s * .62 + s * .45, Math.sin(a) * s * .58); g.arc(Math.cos(a) * s * .62, Math.sin(a) * s * .58, s * .45, 0, 7); } g.moveTo(s * .7, 0); g.arc(0, 0, s * .7, 0, 7); },
];
/* o: col, open 0..1 (usta), hop 0..1 (podskok), sleep, solo, t */
root.creature = function (g, k, x, y, s, o) {
  const t = o.t || 0, sl = o.sleep, hop = sl ? 0 : o.hop || 0, op = sl ? 0 : Math.min(1, o.open || 0), sq = 1 + op * .1 - hop * .04;
  g.save(); g.translate(x, y + s); g.fillStyle = '#0005'; g.beginPath(); g.ellipse(0, s * .04, s * (.8 - hop * .25), s * .13, 0, 0, 7); g.fill();
  g.translate(0, -hop * s * .34); g.scale(1 / sq * (sl ? 1.06 : 1), sq * (sl ? .86 + .03 * Math.sin(t * 2 + k) : 1)); g.translate(0, -s);
  g.lineCap = 'round'; g.strokeStyle = o.col; g.lineWidth = s * .13;
  if (k === 1 || k === 4) { const w = Math.sin(t * 5 + k) * s * .1 * (1 - !!sl); g.beginPath(); g.moveTo(0, -s * .8); g.quadraticCurveTo(0, -s * 1.2, w, -s * 1.36); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(w, -s * 1.38, s * .15, 0, 7); g.fill(); }
  g.fillStyle = o.col; g.beginPath(); shapes[k](g, s); g.fill(); g.save(); g.clip(); g.fillStyle = '#ffffff55'; g.beginPath(); g.ellipse(-s * .35, -s * .75, s * .55, s * .32, -.5, 0, 7); g.fill(); g.fillStyle = '#00000022'; g.fillRect(-s * 1.3, s * .66, s * 2.6, s); g.restore();
  const eyes = k === 2 ? [[0, .34]] : k === 4 ? [[-.36, .2], [0, .24], [.36, .2]] : [[-.36, .27], [.36, .27]], ey = k === 2 ? -s * .18 : -s * .2, blink = (t * .37 + k * .29) % 1 > .965;
  for (const [ex, er] of eyes) {
    if (sl || blink) { g.strokeStyle = INK; g.lineWidth = s * .09; g.beginPath(); g.arc(ex * s, ey - s * .06, er * s * .7, .4, 2.75); g.stroke(); continue; }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(ex * s, ey, er * s, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(ex * s + s * .05, ey + s * .02 - op * s * .05, er * s * .55, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ex * s, ey - er * s * .2, er * s * .18, 0, 7); g.fill();
  }
  const my = s * .4; if (op > .06) { g.fillStyle = INK; g.beginPath(); g.ellipse(0, my, s * (.2 + op * .14), s * (.06 + op * .3), 0, 0, 7); g.fill(); g.save(); g.clip(); g.fillStyle = '#ff7a8a'; g.beginPath(); g.ellipse(0, my + s * (.1 + op * .26), s * .22, s * .16, 0, 0, 7); g.fill(); g.restore(); }
  else { g.strokeStyle = INK; g.lineWidth = s * .09; g.beginPath(); if (sl) g.arc(0, my, s * .08, 0, 7); else g.arc(0, my - s * .14, s * .24, .5, 2.64); g.stroke(); }
  if (o.solo) { g.fillStyle = '#ffe14d'; g.strokeStyle = INK; g.lineWidth = s * .06; g.beginPath(); g.moveTo(-s * .5, -s * .78); g.lineTo(-s * .58, -s * 1.35); g.lineTo(-s * .24, -s * 1.08); g.lineTo(0, -s * 1.48); g.lineTo(s * .24, -s * 1.08); g.lineTo(s * .58, -s * 1.35); g.lineTo(s * .5, -s * .78); g.closePath(); g.fill(); g.stroke(); }
  g.restore();
  if (sl) { g.fillStyle = '#d5f5fa'; for (let i = 0; i < 2; i++) { const u = (t * .45 + i * .5) % 1; g.globalAlpha = Math.sin(u * 3.14); g.font = `700 ${s * (.4 + u * .3)}px Pop,sans-serif`; g.fillText('z', x + s * (.55 + u * .25), y - s * (.3 + u * .8)); } g.globalAlpha = 1; }
};
})(self);
