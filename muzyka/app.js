/* Mini Music Maker – interfejs, kontroler, zapis. */
(function () {
'use strict';
const L = Lib, { CATS, TILES, MOODS, KITS, ROWS, BARS } = L, $ = id => document.getElementById(id), ic = Icons;
const CW = 198, RH = 90, VIS = 8, VR = 6, XBOX = /xbox/i.test(navigator.userAgent), TOP = window.top === window.self;
const E = new Engine(); let song = L.blank(), brush = 1, cat = 0, ready = false, started = false, view = 0;
const F = { z: 'top', top: 0, r: 0, c: 0, p: 0, o: 0 }; /* gdzie jest podświetlenie */
const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html !== undefined) n.innerHTML = html; return n; };
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const colVars = (n, c) => { n.style.setProperty('--c', CATS[c].col); n.style.setProperty('--l', CATS[c].lt); n.style.setProperty('--d', CATS[c].dk); };

/* ---------- pamięć ---------- */
const mem = {}; /* zapas, gdy przeglądarka nie pozwala zapisywać */
const store = { get(k) { try { const v = localStorage.getItem('mmm.' + k); return v === null ? mem[k] || null : v; } catch (e) { return mem[k] || null; } }, set(k, v) { mem[k] = v; idb('readwrite', s => s.put(v, k)).catch(() => {}); try { localStorage.setItem('mmm.' + k, v); return true; } catch (e) { return false; } } };
/* druga kopia w IndexedDB: gdy przeglądarka konsoli zgubi jedną pamięć, piosenki wracają z drugiej */
let dbp; const idb = (mode, fn) => { try { dbp = dbp || new Promise((ok, no) => { const r = indexedDB.open('mini-music-maker', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(0); }); return dbp.then(d => new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); })); } catch (e) { return Promise.reject(e); } };
const inDb = k => idb('readonly', s => s.get(k)).catch(() => undefined);
async function restore() { for (const k of ['slots', 'now']) if (store.get(k) === null) { const v = await Promise.race([inDb(k), new Promise(r => setTimeout(r, 1500))]); if (typeof v === 'string') { mem[k] = v; try { localStorage.setItem('mmm.' + k, v); } catch (e) {} } } readSlots(); }
let slots = []; function readSlots() { let q = []; try { q = JSON.parse(store.get('slots') || '[]'); } catch (e) {} slots = Array.from({ length: 8 }, (_, i) => Array.isArray(q) && typeof q[i] === 'string' && L.decode(q[i]) ? q[i] : null); } readSlots();
let saveT; const autosave = () => { clearTimeout(saveT); saveT = setTimeout(() => store.set('now', L.encode(song)), 250); };
const past = []; const remember = () => { const s = L.encode(song); if (past[past.length - 1] !== s) past.push(s); if (past.length > 60) past.shift(); };

/* ---------- skalowanie ekranu ---------- */
function fit() {
  const w = document.body.clientWidth || innerWidth, h = document.body.clientHeight || innerHeight, rot = w < h && w < 620, W = rot ? h : w, H = rot ? w : h, s = Math.min(W / 1920, H / 1080), x = (W - 1920 * s) / 2, y = (H - 1080 * s) / 2;
  $('stage').style.transform = rot ? `translate(${w - y}px,${x}px) rotate(90deg) scale(${s})` : `translate(${x}px,${y}px) scale(${s})`;
}
addEventListener('resize', fit); fit();

/* ---------- górny pasek ---------- */
const KEYS = [
  ['play', 'play', 'Graj', playPause], ['stop', 'stop', 'Stop', () => E.stop()], ['tempo', '', '', () => setBpm([84, 100, 120, 140].find(b => b > song.bpm) || 84)],
  ['mood', 'sun', 'Nastrój', () => { remember(); song.mood = (song.mood + 1) % MOODS.length; changed(); drawTop(); flash(MOODS[song.mood].i); }],
  ['random', 'dice', 'Losuj', () => { swap(L.complete(L.random()).song); burst(); if (E.state !== 'play') E.play(); }], ['finish', 'mag', 'Dokończ', finishSong], ['kits', 'gift', 'Zestawy', () => open('kits')], ['save', 'save', 'Zapisz', () => open('save')], ['load', 'load', 'Wczytaj', () => open('load')], ['share', 'share', 'Plik', () => open('share')],
  ['live', 'live', 'Na żywo', () => openLive()],
  ['clear', 'broom', 'Wyczyść', () => { if (L.songBars(song)) { E.stop(); const s = L.blank(); s.bpm = song.bpm; s.mood = song.mood; swap(s); sweep(); } }],
];
const topEl = KEYS.map(([id, icn, n], i) => { const b = el('button', 'key ' + id, id === 'tempo' ? `<div class="sd" data-d="-4">${ic('snail')}</div><b></b><div class="sd" data-d="4">${ic('hare')}</div>` : ic(icn) + `<span>${n}</span>`); b.setAttribute('aria-label', n || 'Tempo'); $('bar').append(b); b.onpointerdown = e => { focus('top', i); down(b); const d = e.target.closest('[data-d]'); if (d) setBpm(song.bpm + +d.dataset.d); else act(KEYS[i][3]); }; return b; });
const down = b => { b.classList.add('dn'); setTimeout(() => b.classList.remove('dn'), 130); };
const act = fn => { E.unlock(); fn(); };
/* Dokończ za mnie: dobiera brakujące warstwy, a to, co dziecko położyło, zostaje */
function finishSong() {
  const r = L.complete(song); if (!r.add.length) return wiggle(topEl[KEYS.findIndex(k => k[0] === 'finish')]);
  remember(); if (!L.songBars(song)) { song.bpm = r.song.bpm; song.swing = r.song.swing; }
  r.add.forEach(([y, b, id], i) => setTimeout(() => put(y, b, id), Math.min(1400, i * 28)));
  setTimeout(() => { E.apply(); drawTop(); burst(); if (E.state !== 'play') E.play(); }, Math.min(1400, r.add.length * 28) + 60);
  T.fin = true;
}
function playPause() { if (E.state === 'play') return E.pause(); if (!L.songBars(song)) { wiggle(); focus('pal', F.p); E.preview(brush); return; } E.play(); }
function setBpm(b) { b = Math.max(70, Math.min(170, b)); if (b === song.bpm) return; song.bpm = b; E.apply(); drawTop(); drawMini(); autosave(); }
function drawTop() { topEl[0].innerHTML = ic(E.state === 'play' ? 'pause' : 'play') + `<span>${E.state === 'play' ? 'Pauza' : 'Graj'}</span>`; topEl[0].classList.toggle('on', E.state === 'play'); topEl[2].querySelector('b').innerHTML = song.bpm + '<span>Tempo</span>'; topEl[3].innerHTML = ic(MOODS[song.mood].i) + `<span>${MOODS[song.mood].n}</span>`; }

/* ---------- nagłówki ścieżek ---------- */
const headEl = Array.from({ length: ROWS }, (_, r) => {
  const h = el('div', 'head', `<button class="who" aria-label="Ścieżka ${r + 1}: uśpij lub obudź"></button><div class="sp"></div><button class="st" aria-label="Tylko ta ścieżka">${ic('star')}</button><button class="vol" aria-label="Głośność">${'<i></i>'.repeat(10)}</button>`); h.style.top = r * RH + 4 + 'px'; $('heads').append(h);
  h.querySelector('.who').onpointerdown = () => { focus('grid', r, -1); mute(r); }; h.querySelector('.st').onpointerdown = () => { focus('grid', r, -1); solo(r); };
  const v = h.querySelector('.vol'); [...v.children].forEach((b, i) => { b.style.height = 8 + i * 2 + 'px'; }); const set = e => { const q = e.target.closest('.vol i') || document.elementFromPoint(e.clientX, e.clientY); const k = [...v.children].indexOf(q); if (k >= 0) setVol(r, k + 1 === song.vol[r] && k === 0 ? 0 : k + 1); }; v.onpointerdown = e => { focus('grid', r, -1); set(e); }; v.onpointermove = e => { if (e.buttons) set(e); }; return h;
});
function mute(r) { remember(); song.mute[r] = !song.mute[r]; levels(); }
function solo(r) { remember(); const on = !song.solo[r]; song.solo = song.solo.map((_, i) => i === r && on); if (on) song.mute[r] = false; levels(); }
function setVol(r, v) { v = Math.max(0, Math.min(10, v)); if (song.vol[r] === v) return; song.vol[r] = v; levels(); }
function levels() { E.apply(); drawHeads(); autosave(); }
{ const u = el('button', 'rowbtn up', ic('up') + '<span>wyżej</span>'), d = el('button', 'rowbtn dn', ic('dn') + '<span>więcej ścieżek</span>'); u.id = 'rup'; d.id = 'rdn'; u.setAttribute('aria-label', 'Ścieżki wyżej'); d.setAttribute('aria-label', 'Więcej ścieżek niżej'); u.onpointerdown = () => setVV(vv - 3); d.onpointerdown = () => setVV(vv + 3); $('heads').after(u, d); }
function drawHeads() { headEl.forEach((h, r) => { const a = audible(song, r); h.classList.toggle('mute', !a); h.classList.toggle('solo', song.solo[r]); h.querySelector('.sp').innerHTML = a ? ic('vol') : ic('sleep'); h.querySelectorAll('.vol i').forEach((b, i) => b.classList.toggle('on', i < song.vol[r])); cells[r].forEach(c => c.classList.toggle('off', !a)); }); }

/* ---------- siatka ---------- */
const tl = id => L.tile(song, id), pats = new Map(), patOf = (t, b) => { if (!t.my) return pat[t.id - 1][b % t.bars]; if (!pats.has(t.ev)) pats.set(t.ev, draws(t)); if (pats.size > 80) pats.delete(pats.keys().next().value); return (pats.get(t.ev) || draws(t))[b % t.bars]; };
const draws = t => Array.from({ length: t.bars }, (_, b) => { /* rysunek rytmu na klocku */
  const ev = []; for (let s = 0; s < 16; s++) for (const e of t.ev[b * 16 + s]) { if (e.smp) ev.push([s, (t.my ? (e.y || 0) : t.l.findIndex(l => l[0] === e.smp)) * 6, 1, e.v]); else L.notes(e, 0, 0).forEach(n => ev.push([s, n, e.len, e.v])); }
  const ys = ev.map(e => e[1]), lo = Math.min(...ys), hi = Math.max(...ys), sp = Math.max(7, hi - lo);
  return `<svg class="pt" viewBox="0 0 96 50" preserveAspectRatio="none">${ev.map(([s, y, n, v]) => `<rect x="${s * 6}" y="${(42 - ((y - lo) / sp) * 36 - (hi === lo ? 18 : 0)).toFixed(1)}" width="${Math.max(4.6, Math.min(n, 16 - s) * 6 - 1.4)}" height="7" rx="2.5" opacity="${.4 + v * .6}"/>`).join('')}</svg>`;
}), pat = TILES.map(draws);
const cells = Array.from({ length: ROWS }, (_, r) => Array.from({ length: BARS }, (_, b) => { const c = el('div', 'cell' + (b % 4 ? '' : ' q')); c.style.left = b * CW + 4 + 'px'; c.style.top = r * RH + 4 + 'px'; c.dataset.r = r; c.dataset.b = b; $('lanes').append(c); return c; }));
const ph = el('div'); ph.id = 'ph'; $('lanes').append(ph);
function drawCell(r, b, pop) { const id = song.g[r][b], c = cells[r][b]; c.innerHTML = ''; if (!id) return; const t = tl(id); if (!t) return; const k = el('div', 'clip', ic(t.k) + patOf(t, b)); colVars(k, t.c); c.append(k); if (pop && !still) k.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' }); }
function drawGrid() { for (let r = 0; r < ROWS; r++) for (let b = 0; b < BARS; b++) drawCell(r, b); drawHeads(); drawMini(); ghost(); applyVV(); }
function changed() { E.apply(); drawMini(); rowBtns(); autosave(); if (!L.songBars(song) && E.state === 'play') E.stop(); }
function put(r, b, id) { const old = song.g[r][b]; if (old === id) return; if (old) E.clearCell(r, b); song.g[r][b] = id; drawCell(r, b, true); cells[r][b].classList.remove('now'); if (id) spark((b - view + .5) * CW, (r - vv + .5) * RH, tl(id).c, 14); changed(); }
function swap(s) { /* podmiana całego utworu (zestaw, wczytanie, losowanie, cofnięcie) */
  remember(); if (!s.my.some(Boolean)) s.my = L.clone(song.my); swapRaw(s); }
function swapRaw(s) { for (let r = 0; r < ROWS; r++) for (let b = 0; b < BARS; b++) if (song.g[r][b] !== s.g[r][b]) E.clearCell(r, b); song = s; E.setSong(song); if (!L.songBars(song)) E.stop(); if (!tl(brush)) brush = 1; if (cat === 6) setCat(6, undefined, pg); drawTop(); drawGrid(); autosave(); }
let paint = null;
function touch(r, b, first) { if (first) { remember(); paint = song.g[r][b] === brush ? 0 : brush; const was = E.state; put(r, b, paint); if (paint && was !== 'play') E.preview(brush); } else if (paint !== null && (paint === 0 || !song.g[r][b])) put(r, b, paint); ghost(); }
function four(r, b) { remember(); for (let i = b; i < Math.min(BARS, b + 4); i++) if (!song.g[r][i]) put(r, i, brush); if (E.state !== 'play') E.preview(brush); ghost(); }
/* przenoszenie klocka: przytrzymaj A (albo wciśnij myszą) na klocku, przesuń, puść */
let carry = null;
function lift(r, b, ptr) { carry = { id: song.g[r][b], r, b, moved: false, ptr, bin: false, off: false }; cells[r][b].classList.add('lift'); if (E.state !== 'play') E.preview(carry.id); ghost(); legend(); }
function unlift() { const c = carry; carry = null; cells[c.r][c.b].classList.remove('lift'); $('tray').classList.remove('bin'); return c; }
function drop(cancel) {
  if (!carry) return; const c = unlift(), here = F.z === 'grid' && F.c >= 0 && (F.r !== c.r || F.c !== c.b);
  if (!cancel && here) { remember(); const o = song.g[F.r][F.c]; put(c.r, c.b, o); put(F.r, F.c, c.id); if (E.state !== 'play') E.preview(c.id); }
  else if (cancel && !c.ptr) return focus('grid', c.r, c.b); /* anulowanie: podświetlenie wraca na klocek */
  else if (!cancel && !c.moved) pick(c.id); /* samo stuknięcie w klocek: weź taki sam dźwięk do ręki */
  ghost(); legend();
}
function toss() { if (!carry) return; const c = unlift(); remember(); put(c.r, c.b, 0); spark((c.b - view + .5) * CW, (c.r - vv + .5) * RH, 4, 10); ghost(); legend(); }
function pick(id) { const t = tl(id); if (!t) return; const k = t.my ? 6 : t.c, i = listOf(k).indexOf(id); if (i >= 0 && (k !== cat || Math.floor(i / 10) !== pg)) setCat(k, undefined, Math.floor(i / 10)); take(id); }
$('lanes').onpointerdown = e => { const c = e.target.closest('.cell'); if (!c) return; E.unlock(); focus('grid', +c.dataset.r, +c.dataset.b); if (e.button === 2) { remember(); paint = 0; put(F.r, F.c, 0); ghost(); } else if (song.g[F.r][F.c]) lift(F.r, F.c, true); else touch(F.r, F.c, true); legend(); };
addEventListener('pointermove', e => { if (!carry || !carry.ptr || !e.buttons) return; const q = document.elementFromPoint(e.clientX, e.clientY), c = q && q.closest('.cell'), was = carry.off || carry.bin; carry.bin = !c && !!(q && q.closest('#tray,#tabs')); carry.off = !c && !carry.bin; $('tray').classList.toggle('bin', carry.bin); if (c && (+c.dataset.r !== F.r || +c.dataset.b !== F.c)) { carry.moved = true; focus('grid', +c.dataset.r, +c.dataset.b); } else if (was !== (carry.off || carry.bin)) { carry.moved = true; ghost(); } });
addEventListener('pointermove', e => { if (paint === null || !e.buttons || held.A) return; const q = document.elementFromPoint(e.clientX, e.clientY), c = q && q.closest('.cell'); if (c && (+c.dataset.r !== F.r || +c.dataset.b !== F.c)) { focus('grid', +c.dataset.r, +c.dataset.b); touch(F.r, F.c, false); } });
addEventListener('pointerup', () => { if (!held.A) paint = null; if (carry && carry.ptr) { if (carry.bin) toss(); else drop(carry.off); } }); addEventListener('pointercancel', () => { paint = null; if (carry && carry.ptr) drop(true); });
function ghost() { document.querySelectorAll('.ghost').forEach(n => n.remove()); $('ring').classList.toggle('carry', !!carry); if (carry) { if (F.z === 'grid' && F.c >= 0 && !carry.off && !carry.bin) { const t = tl(carry.id), g = el('div', 'ghost carry', ic(t.k) + patOf(t, F.c)); colVars(g, t.c); cells[F.r][F.c].append(g); } return; } if (F.z === 'grid' && F.c >= 0 && !song.g[F.r][F.c]) { const t = tl(brush), g = el('div', 'ghost', ic(t.k)); colVars(g, t.c); cells[F.r][F.c].append(g); } }
let vv = 0; /* pierwszy widoczny rząd (ścieżek jest więcej niż mieści ekran) */
function setVV(v) { v = Math.max(0, Math.min(ROWS - VR, v)); if (v === vv) return; vv = v; applyVV(); ring(); ghost(); }
function applyVV() { $('lanes').style.transform = `translate(${-view * CW}px,${-vv * RH}px)`; headEl.forEach((h, r) => { h.style.top = (r - vv) * RH + 4 + 'px'; h.style.visibility = r < vv || r >= vv + VR ? 'hidden' : ''; }); rowBtns(); }
function rowBtns() { const u = $('rup'), d = $('rdn'); if (!u) return; u.hidden = vv === 0; d.hidden = vv >= ROWS - VR; const used = r => song.g[r].some(Boolean); d.classList.toggle('more', !d.hidden && [...Array(ROWS).keys()].some(r => r >= vv + VR && used(r))); }
function setView(v) { v = Math.max(0, Math.min(BARS - VIS, v)); if (v === view) return; view = v; $('lanes').style.transform = `translate(${-v * CW}px,${-vv * RH}px)`; drawMini(); }
const mc = $('mini').getContext('2d');
function drawMini() { const w = 1584 / BARS; mc.clearRect(0, 0, 1584, 30); mc.fillStyle = '#06212b'; mc.fillRect(0, 0, 1584, 30); for (let b = 0; b < BARS; b++) { for (let r = 0; r < ROWS; r++) if (song.g[r][b]) { mc.fillStyle = CATS[tl(song.g[r][b]).c].col; mc.fillRect(b * w + 1, 3 + r * 4, Math.max(2, w - 2), 3); } } mc.fillStyle = '#ffffff2e'; mc.fillRect(view * w, 0, VIS * w, 30); mc.strokeStyle = '#fff'; mc.lineWidth = 4; mc.strokeRect(view * w + 2, 2, VIS * w - 4, 26);
  const n = L.songBars(song); if (n) { const sec = Math.round(n * 240 / song.bpm), t = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); mc.font = 'bold 22px Poppins, sans-serif'; const tw = mc.measureText(t).width + 22; mc.fillStyle = '#06212bee'; mc.fillRect(1584 - tw, 0, tw, 30); mc.fillStyle = '#fff'; mc.textBaseline = 'middle'; mc.fillText(t, 1584 - tw + 11, 16); } }
$('mini').onpointerdown = e => { const b = Math.floor(e.offsetX / 1584 * BARS); setView(Math.floor(b / 4) * 4 - 4); if (E.state === 'play' && b < L.songBars(song)) E.seek(b); ring(); };

/* ---------- paleta ---------- */
const tabs = []; { const t = $('tabs'), lb = el('button', 'bump', 'LB'), rb = el('button', 'bump r', 'RB'); lb.onpointerdown = () => setCat(cat - 1); rb.onpointerdown = () => setCat(cat + 1); t.append(lb); CATS.forEach((c, i) => { const b = el('button', 'tab', ic(['snare', 'bgu', 'pch', 'ret', 'las', 'hej', 'mic'][i]) + c.n + '<em></em>'); colVars(b, i); b.onpointerdown = () => setCat(i, 0, i === cat ? (pg + 1) % pages(i) : 0); t.append(b); tabs.push(b); }); t.append(rb); }
let tileEl = [], pg = 0, list = [];
/* zakładka „Moje” zaczyna się od kafelka „Nagraj” (id 0), dalej są nagrania z grania na żywo */
const listOf = c => c === 6 ? [0, ...song.my.map((m, i) => m ? L.MY + i : 0).filter(Boolean)] : L.byCat(c).map(t => t.id), pages = c => Math.ceil(listOf(c).length / 10);
function setCat(i, at, page) { const was = cat; cat = (i + CATS.length) % CATS.length; if (was !== cat) { V.catAt = performance.now(); sayCat(); } pg = Math.min(page || 0, pages(cat) - 1); colVars($('tray'), cat); list = listOf(cat).slice(pg * 10, pg * 10 + 10); $('tray').innerHTML = '';
  tabs.forEach((t, k) => { t.classList.toggle('on', k === cat); t.lastChild.innerHTML = k === cat && pages(k) > 1 ? Array.from({ length: pages(k) }, (_, j) => `<i class="${j === pg ? 'on' : ''}"></i>`).join('') : ''; });
  tileEl = list.map((id, k) => { const t = id ? tl(id) : { k: 'live', n: 'Nagraj' }, b = el('button', 'tile' + (id && id === brush ? ' sel' : ''), `<i class="pg"></i>${ic(t.k)}<span>${t.n}</span>`); b.onpointerdown = () => { if (!id) return act(() => openLive()); focus('pal', k); take(id); E.preview(id); }; $('tray').append(b); if (!still) b.animate([{ transform: 'translateY(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, delay: k * 14, fill: 'backwards', easing: 'ease-out' }); return b; });
  if (pages(cat) > 1) { const n = el('button', 'more', ic(pg < pages(cat) - 1 ? 'fwd' : 'back')); n.setAttribute('aria-label', 'Więcej dźwięków'); n.onpointerdown = () => setCat(cat, 0, (pg + 1) % pages(cat)); $('tray').append(n); }
  if (at !== undefined) F.p = at; F.p = Math.max(0, Math.min(F.p, tileEl.length - 1)); ring(); }
const tileAt = p => list[p];
function take(id) { if (!id) return; brush = id; tileEl.forEach((b, k) => b.classList.toggle('sel', tileAt(k) === id)); }
let lis; const listenSoon = () => { clearTimeout(lis); if (E.state === 'play') return; E.stopPreview(); lis = setTimeout(() => { if (F.z === 'pal' && E.state !== 'play' && tileAt(F.p)) E.preview(tileAt(F.p)); }, 260); };

/* ---------- podświetlenie i podpowiedzi ---------- */
function focus(z, a, b) { const was = F.z; F.z = z; if (z === 'top') F.top = a; if (z === 'pal') F.p = a; if (z === 'ov') F.o = a; if (z === 'grid') { F.r = a; F.c = b; if (a < vv) setVV(a); else if (a >= vv + VR) setVV(a - VR + 1); if (b >= 0) { if (b < view) setView(b < VIS && b < view ? Math.max(0, Math.floor(b / 4) * 4) : b); else if (b >= view + VIS) setView(Math.floor(b / 4) * 4 - 4); } } ghost(); ring(); if (was !== z || z === 'grid' || z === 'top') legend(); sayFocus(); }
function ring() {
  ring2(); if (live) return;
  let x, y, w, h, n; const pad = 9;
  if (F.z === 'grid' && F.c >= 0 && (F.c < view || F.c >= view + VIS)) { $('ring').hidden = true; return; }
  if (F.z === 'grid') { w = F.c < 0 ? 228 : 190; h = 82; x = F.c < 0 ? 48 : 36 + 248 + (F.c - view) * CW + 4; y = 206 + 8 + (F.r - vv) * RH + 4; }
  else { n = F.z === 'top' ? topEl[F.top] : F.z === 'pal' ? tileEl[F.p] : ovEl[F.o]; if (!n) { $('ring').hidden = true; return; } w = n.offsetWidth; h = n.offsetHeight; x = y = 0; for (let q = n; q && q.id !== 'stage'; q = q.offsetParent) { x += q.offsetLeft; y += q.offsetTop; } }
  const s = $('ring').style; $('ring').hidden = false; s.width = w + pad * 2 + 'px'; s.height = h + pad * 2 + 'px'; s.transform = `translate(${x - pad}px,${y - pad}px)`; s.borderRadius = F.z === 'ov' ? '42px' : '28px';
}
let legKey = '';
function legend() {
  const pc = !padMode, KN = { a: 'Enter', b: 'Esc', x: 'X', y: 'Y' }, B = (k, i, t) => `<div data-k="${k.toUpperCase()}"><span class="${pc ? 'kbd' : 'pad ' + k}">${pc ? KN[k] : k.toUpperCase()}</span>${ic(i)}${t}</div>`, two = pc ? '<span class="kbd" data-k="LT">−</span><span class="kbd" data-k="RT">+</span>' : '<span class="pad lt" data-k="LT">LT</span><span class="pad rt" data-k="RT">RT</span>', vol = `<div>${two}${ic('vol')}${pc ? '' : 'Głośność'}</div>`, tmp = `<div>${two}${ic('snail')}${ic('hare')}</div>`;
  let h; if (F.z === 'grid' && F.c < 0) h = B('a', song.mute[F.r] ? 'vol' : 'sleep', song.mute[F.r] ? 'Obudź' : 'Uśpij') + B('y', 'star', 'Solo') + vol + B('b', 'undo', 'Cofnij');
  else if (F.z === 'grid' && carry) h = B('a', 'hand', 'Puść – połóż') + B('x', 'ear', 'Posłuchaj') + B('y', 'trash', 'Wyrzuć') + B('b', 'cross', 'Anuluj');
  else if (F.z === 'grid') { const id = song.g[F.r][F.c]; h = B('a', 'hand', id ? 'Trzymaj i przenieś' : 'Połóż') + B('x', 'ear', 'Posłuchaj') + (id ? B('y', 'trash', 'Usuń') : B('y', 'x4', 'Cztery')) + vol + B('b', 'undo', 'Cofnij'); }
  else if (F.z === 'pal') h = B('a', 'hand', 'Weź') + B('x', 'ear', 'Posłuchaj') + B('y', 'x4', 'Dodaj cztery') + tmp + B('b', 'back', 'Wróć');
  else h = B('a', 'check', 'Wybierz') + tmp + B('b', 'back', 'Wróć');
  h += `<div class="sp"></div>` + (XBOX && !padSeen && ready ? `<div><span class="pad rs">☰</span>przytrzymaj: Use game controls</div>` : pc ? `<div data-k="play"><span class="kbd">Spacja</span>${ic(E.state === 'play' ? 'pause' : 'play')}</div><div data-k="full"><span class="kbd">F</span>${ic('full')}</div>` : `<div><span class="pad rs">R</span>${ic('wave')}Czary</div><div><span class="pad rs">☰</span>${ic(E.state === 'play' ? 'pause' : 'play')}</div>`);
  if (h !== legKey) { legKey = h; $('legend').innerHTML = h; }
}

/* ---------- okna: zestawy, zapis, wczytanie, plik ---------- */
let ovEl = [], ov = null, back = null, holdT;
function thumb(s, w, h) { const c = el('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), cw = (w - 12) / BARS, ch = (h - 12) / ROWS; s.g.forEach((row, r) => row.forEach((id, b) => { g.fillStyle = id ? CATS[L.tile(s, id).c].col : '#ffffff12'; g.beginPath(); g.roundRect(6 + b * cw + 1, 6 + r * ch + 1.5, cw - 2, ch - 3, 4); g.fill(); })); return c; }
function open(kind) {
  if (!ov) back = { z: F.z, top: F.top }; ov = kind; const O = $('overlay'); O.hidden = false; O.innerHTML = ''; ovEl = []; E.stopPreview();
  const close = el('button', 'close', closeMark()); close.setAttribute('aria-label', 'Wróć'); close.onpointerdown = shut;
  const title = (i, t) => O.append(el('h2', '', ic(i) + t)), grid = (cols) => { const g = el('div', 'cards'); g.style.gridTemplateColumns = `repeat(${cols},auto)`; O.append(g); O.cols = cols; return g; };
  const card = (g, node, fn, hold) => { node.append(el('i', 'hold')); const i = ovEl.push(node) - 1; node.fn = fn; node.needHold = hold; node.onpointerdown = () => { focus('ov', i); pressCard(); }; node.onpointerup = node.onpointerleave = releaseCard; g.append(node); };
  if (kind === 'kits') {
    title('gift', 'Zestawy'); const g = grid(4);
    KITS.forEach(k => { const c = el('button', 'card', ic(k.i) + `<span>${k.n}</span>`); colVars(c, k.c); card(g, c, () => { swap(L.clone(k.song)); shut(); E.stop(); E.play(); focus('top', 0); }); });
    const n = el('button', 'card emp', ic('blank') + '<span>Od zera</span>'); card(g, n, () => { E.stop(); swap(L.blank()); shut(); setCat(0, 0); focus('pal', 0); });
    const d = el('button', 'card', ic('hand') + '<span>Samouczek</span>'); d.style.cssText = '--c:#f3f9f6;--l:#fff;--d:#9fc0c1'; card(g, d, () => { shut(); startTut(); });
  } else if (kind === 'save' || kind === 'load') {
    title(kind, kind === 'save' ? 'Zapisz' : 'Wczytaj'); const g = grid(4);
    slots.forEach((code, i) => {
      const s = code && L.decode(code), c = el('button', 'card' + (s ? '' : ' emp')); c.setAttribute('aria-label', 'Miejsce ' + (i + 1));
      if (s) { const t = thumb(s, 356, 176); t.style.marginTop = '-96px'; c.append(t); } else if (kind === 'save') c.innerHTML = ic('blank');
      const m = el('canvas', 'slot'); m.width = m.height = 92; creature(m.getContext('2d'), i % 6, 46, 52, 30, { col: s ? CATS[(i * 5 + 2) % 6].col : '#2e6675', sleep: !s, solo: i > 5, t: 1 }); c.append(m); if (s) c.append(el('span', 'pl', kind === 'save' ? ic('save') : ic('play'))), c.querySelector('.pl .ic').style.cssText = 'width:56px;height:56px';
      card(g, c, () => { if (kind === 'save') { if (!L.songBars(song)) return wiggle(); slots[i] = L.encode(song); const js = JSON.stringify(slots), ok = store.set('slots', js); try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {} shut(); if (ok) flash('check'); else inDb('slots').then(v => flash(v === js ? 'check' : 'cross')); } else if (s) { swap(L.decode(code)); shut(); E.stop(); E.play(); focus('top', 0); } else wiggle(ovEl[F.o]); }, kind === 'save' && !!s);
    });
    F.o = Math.max(0, kind === 'save' ? slots.findIndex(s => !s) : slots.findIndex(Boolean));
  } else if (kind === 'take') {
    title('mic', 'Twoje nagranie'); const g = grid(3), add = (i, n, c, fn) => { const b = el('button', 'card', ic(i) + `<span>${n}</span>`); colVars(b, c); card(g, b, fn); };
    add('save', 'Zapisz', 3, () => open('save')); add('again', 'Jeszcze raz', 0, () => { shut(); E.stop(); undo(); openLive(true); }); add('live', 'Do studia', 4, shut);
  } else if (kind === 'share') {
    title('share', 'Zabierz piosenkę ze sobą'); const row = el('div', 'rowx'); O.append(row); O.cols = 2; const has = L.songBars(song) > 0;
    if (!XBOX) { const c = el('button', 'card', ic('wave') + '<span>Plik WAV</span>'); colVars(c, 3); card(row, c, () => exportWav(c)); }
    if (has && TOP && /^https?:/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname)) {
      const M = QR(shareUrl()); if (!M) row.append(el('div', 'note', 'Dla rodzica: to nagranie jest za długie na kod QR.')); if (M) { const q = el('div', 'qr'), c = el('canvas'), k = Math.floor(470 / (M.length + 2)); c.width = c.height = k * (M.length + 2); const g = c.getContext('2d'); M.forEach((r, y) => r.forEach((v, x) => { if (v) g.fillRect((x + 1) * k, (y + 1) * k, k, k); })); q.append(c); row.append(q); }
      O.append(el('div', 'note', XBOX ? 'Dla rodzica: Edge na Xboxie nie pozwala pobierać plików. Zeskanuj kod telefonem – otworzy się ta sama piosenka i tam zapiszesz ją jako WAV.' : 'Dla rodzica: kod otwiera tę piosenkę na telefonie.'));
    } else if (XBOX) O.append(el('div', 'note', has ? 'Dla rodzica: Edge na Xboxie nie pozwala pobierać plików. Po umieszczeniu aplikacji na własnej stronie pojawi się tu kod QR, który przenosi piosenkę na telefon.' : 'Najpierw ułóż piosenkę.'));
  }
  O.append(close); focus('ov', kind === 'save' || kind === 'load' ? F.o : 0); if (!ovEl.length) $('ring').hidden = true;
}
function shut() { if (!ov) return; releaseCard(); ov = null; $('overlay').hidden = true; ovEl = []; focus('top', back ? back.top : 0); }
/* nadpisanie zapisanej piosenki wymaga przytrzymania – nic nie zginie przez przypadek */
function pressCard() { const c = ovEl[F.o]; if (!c || !c.fn) return; E.unlock(); if (!c.needHold) return c.fn(); c.classList.add('hd'); clearTimeout(holdT); holdT = setTimeout(() => { c.classList.remove('hd'); c.fn(); }, 900); }
function releaseCard() { clearTimeout(holdT); ovEl.forEach(c => c.classList && c.classList.remove('hd')); }
const shareUrl = () => location.origin + location.pathname + '#s=' + L.encode(song, true);
let busy = false;
async function exportWav(c) {
  if (busy) return; if (!L.songBars(song)) return wiggle(c); busy = true; const sp = c.querySelector('span'); sp.textContent = 'Nagrywam…'; const snap = L.clone(song);
  try {
    const blob = Engine.wav(await E.render(snap)), name = `moja-piosenka-${new Date().toTimeString().slice(0, 5).replace(':', '-')}.wav`; window.__wav = blob; let ok = true;
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (dl) await dl.save({ filename: name, data: blob }); else if (TOP) { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } else ok = false;
    sp.textContent = ok ? 'Gotowe!' : 'Tu się nie da'; if (ok) flash('check');
  } catch (e) { sp.textContent = 'Jeszcze raz?'; } busy = false;
}
function flash(i) { const o = $('flash'); if (o) o.remove(); const f = el('div', '', ic(i)); f.id = 'flash'; $('stage').append(f); f.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.05)', offset: .25 }, { opacity: 1, offset: .65 }, { opacity: 0, transform: 'scale(1.2)' }], { duration: 750 }).onfinish = () => f.remove(); }
function wiggle(n) { (n || $('ring')).animate([{ translate: 0 }, { translate: '-14px' }, { translate: '14px' }, { translate: '-8px' }, { translate: 0 }], { duration: 260 }); }

/* ---------- granie na żywo ---------- */
let live = null, setNo = 2; const hits = {}, PADS = ['left', 'down', 'up', 'right', 'X', 'A', 'Y', 'B'], LK = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'], LC = { KeyQ: 'LB', KeyE: 'RB', KeyR: 'RT', Escape: 'LT', Backspace: 'LT', Space: 'play' };
const PC = ['#ff6259', '#ff9d2e', '#ffd93d', '#a8e34b', '#4fdc7c', '#45c4ff', '#9a9bff', '#ff86cf'], PXY = [[-206, 0], [0, 206], [0, -206], [206, 0]], LO = $('live');
LO.innerHTML = `<div id="sets"><button class="bump" data-l="LB"></button><button class="sd" data-l="LB"></button><div class="cur"></div><button class="sd" data-l="RB"></button><button class="bump r" data-l="RB"></button></div><div id="roll">${'<i></i>'.repeat(16)}</div><div id="dots">${'<i></i>'.repeat(4)}</div><canvas id="singer" width="460" height="420"></canvas>${PADS.map((_, i) => `<button class="lp" data-p="${i}" style="--c:${PC[i]};left:${(i < 4 ? 412 : 1508) + PXY[i & 3][0] - 100}px;top:${594 + PXY[i & 3][1] - 100}px"></button>`).join('')}<div id="lbar"><button data-l="LT"></button><button class="rec" data-l="RT"></button><button data-l="play"></button></div>`;
const lps = [...LO.querySelectorAll('.lp')], lg = $('singer').getContext('2d'), rollI = [...$('roll').children], dotI = [...$('dots').children];
LO.onpointerdown = e => { const p = e.target.closest('.lp'), b = e.target.closest('[data-l]'); if (p) { if (p.hasPointerCapture && e.pointerId) try { p.setPointerCapture(e.pointerId); } catch (x) {} padDown(+p.dataset.p, 'm' + e.pointerId); } else if (b) livePress(b.dataset.l); };
LO.onpointerup = LO.onpointercancel = e => padUp('m' + e.pointerId);
function padDown(i, key) { if (hits[key]) padUp(key); hits[key] = [E.hit(setNo, i), i]; live.pop[i] = 1; live.last = i; live.hop = 1; lps[i].classList.add('dn2'); const n = lps[i]; if (!still) n.animate([{ filter: 'brightness(1.9)' }, { filter: 'none' }], { duration: 260 }); }
function padUp(key) { const h = hits[key]; if (!h) return; delete hits[key]; E.lift(h[0]); if (!Object.values(hits).some(x => x[1] === h[1])) lps[h[1]].classList.remove('dn2'); }
function livePress(k) {
  const i = PADS.indexOf(k); if (i >= 0) return padDown(i, k);
  if (k === 'LB' || k === 'RB') { setNo = (setNo + (k === 'LB' ? 15 : 1)) % 16; drawLiveKeys(); }
  else if (k === 'RT') { if (E.count > 0) cancelRec(); else if (E.rec) finishRec(); else { E.startRec(); drawLiveKeys(); } }
  else if (k === 'LT') { if (E.count > 0 || E.rec) cancelRec(); else closeLive(); }
  else if (k === 'play') { if (E.count > 0) cancelRec(); else if (E.rec) finishRec(); else { if (E.state === 'play') E.stop(); else E.play(); drawLiveKeys(); } }
}
function openLive(rec) { if (live) return; clearTimeout(lis); E.stopPreview(); paint = null; live = { pop: Array(8).fill(0), last: 3, hop: 0, beat: 0 }; E.guide = L.KEY[song.bpm < 105 ? 'hip' : 'disco']; LO.hidden = false; $('ring').hidden = true; drawLiveKeys(); if (rec) E.startRec(); else if (E.state !== 'play') { E.stop(); E.play(); } drawLiveKeys(); }
function closeLive() { if (!live) return; for (const k in hits) padUp(k); if (E.rec || E.count) { E.rec = null; E.count = 0; E.stop(); } live = null; E.guide = null; LO.hidden = true; if (!L.songBars(song)) E.stop(); drawTop(); legend(); ring(); }
function cancelRec() { E.rec = null; E.count = 0; E.stop(); E.play(); drawLiveKeys(); }
function finishRec() {
  for (const k in hits) padUp(k); const t = E.endRec(), s = L.clone(song); if (!t) { E.play(); drawLiveKeys(); return wiggle(LO.querySelector('.rec')); }
  remember(); if (!L.songBars(s)) s.g[0].fill(E.guide.id, 0, t.len); const r = L.addTake(s, t.ev, t.len); if (!r) { E.play(); drawLiveKeys(); return wiggle(LO.querySelector('.rec')); }
  closeLive(); swapRaw(s); setView(0); brush = r.ids.find(Boolean); setCat(6, 0, 99); const at = list.indexOf(brush); if (at < 0) setCat(6, 0, 0); F.r = r.row; F.c = 0; E.play(); burst(); open('take'); store.set('now', L.encode(song));
}
function drawLiveKeys() {
  const S = L.SETS, q = LO.querySelectorAll('.sd'), b = LO.querySelectorAll('.bump'), c = LO.querySelector('.cur'), K = LO.querySelectorAll('#lbar button'), kb2 = (a, z, cl) => `<span class="${padMode ? 'pad ' + cl : 'kbd'}">${padMode ? a : z}</span>`, on = E.rec || E.count > 0;
  b[0].textContent = padMode ? 'LB' : 'Q'; b[1].textContent = padMode ? 'RB' : 'E'; q[0].innerHTML = ic(S[(setNo + 15) % 16].i); q[1].innerHTML = ic(S[(setNo + 1) % 16].i); c.innerHTML = ic(S[setNo].i) + S[setNo].n;
  lps.forEach((n, i) => { const k = PADS[i], lab = padMode ? (i < 4 ? `<span class="pad">${ic({ left: 'lf', right: 'rt', up: 'up', down: 'dn' }[k])}</span>` : `<span class="pad ${k.toLowerCase()}">${k}</span>`) : `<span class="kbd">${LK[i][3]}</span>`; n.innerHTML = (S[setNo].pi ? ic(S[setNo].pi[i]) : `<b style="height:${24 + i * 10}px"></b>`) + lab; n.setAttribute('aria-label', 'Dźwięk ' + (i + 1)); });
  K[0].innerHTML = kb2('LT', 'Esc', 'lt') + ic(on ? 'cross' : 'back') + (on ? 'Przerwij' : 'Studio'); K[1].innerHTML = kb2('RT', 'R', 'rt') + ic(on ? 'stop' : 'rec') + (on ? 'Gotowe' : 'Nagraj'); K[1].classList.toggle('on', !!on); K[2].innerHTML = kb2('☰', 'Spacja', 'rs') + ic(E.state === 'play' ? 'stop' : 'play') + 'Podkład'; K[2].style.visibility = on ? 'hidden' : '';
}
function liveBeat(ev) { if (ev.step % 4 === 0) { live.beat = 1; dotI.forEach((d, i) => d.className = i === ev.step >> 2 ? 'on' : ''); LO.classList.toggle('count', ev.bar === -2); } rollI.forEach((x, i) => { x.className = ev.rb > i ? 'full' : ev.rb === i ? 'on' : ''; }); }
function liveFrame(dt) {
  if (E.rec && E.rec.full && E.now >= E.rec.t0 + BARS * 16 * E.sd) return finishRec();
  E.g.tr[6].an.getByteTimeDomainData(tdb); let m = 0; for (let i = 0; i < 512; i += 3) m = Math.max(m, Math.abs(tdb[i] - 128)); mouth[6] += (Math.min(1, m / 30) - mouth[6]) * .4; live.hop *= Math.exp(-dt * 6); live.beat *= Math.exp(-dt * 7);
  lg.clearRect(0, 0, 460, 420); E.an.getByteFrequencyData(fd); for (let i = 0; i < 40; i++) { const v = Math.pow(fd[Math.floor(3 * Math.pow(120, i / 40))] / 255, 1.6) * 80, a = i / 40 * 6.283; lg.strokeStyle = PC[i % 8]; lg.globalAlpha = .75; lg.lineWidth = 9; lg.lineCap = 'round'; lg.beginPath(); lg.moveTo(230 + Math.cos(a) * 138, 215 + Math.sin(a) * 124); lg.lineTo(230 + Math.cos(a) * (140 + v), 215 + Math.sin(a) * (126 + v * .85)); lg.stroke(); } lg.globalAlpha = 1;
  creature(lg, setNo % 6, 230, 232, 88, { col: PC[live.last], open: Math.max(mouth[6], live.hop * .5), hop: Math.max(live.hop, live.beat * .35), t: tt });
}

/* ---------- wspólne sterowanie ---------- */
const held = {}; let last = '';
function press(k, rep) {
  if (!started) { if (!rep && ready) begin(); return; }
  E.unlock();
  if (k === 'view') { if (!rep) toggleBuzz(); return; }
  if (T.on && tutKey(k, rep)) return;
  if (live) { if (!rep) livePress(k); return; }
  if (k === 'play') { if (!rep && !ov) playPause(); return; }
  const dx = k === 'left' ? -1 : k === 'right' ? 1 : 0, dy = k === 'up' ? -1 : k === 'down' ? 1 : 0;
  if (ov) {
    if (dx || dy) { const n = F.o + dx + dy * ($('overlay').cols || 4), c = $('overlay').cols || 4; releaseCard(); if (n >= 0 && n < ovEl.length && !(dx && Math.floor(n / c) !== Math.floor(F.o / c))) focus('ov', n); }
    else if (k === 'A' && !rep) pressCard(); else if (k === 'B' && !rep) shut(); return;
  }
  if (carry) { if (dx || dy) return move(dx, dy); if (rep) return; if (k === 'B') drop(true); else if (k === 'Y') toss(); else if (k === 'X') E.preview(carry.id); return; }
  if (k === 'LT' || k === 'RT') { const d = k === 'LT' ? -1 : 1; if (F.z === 'grid') setVol(F.r, song.vol[F.r] + d); else setBpm(song.bpm + d * 2); return; }
  if (k === 'LB' || k === 'RB') { setCat(cat + (k === 'LB' ? -1 : 1)); if (F.z !== 'pal') focus('pal', F.p); listenSoon(); return; }
  if (dx || dy) return move(dx, dy);
  if (rep) return;
  if (k === 'A') {
    if (F.z === 'top') { down(topEl[F.top]); KEYS[F.top][3](); }
    else if (F.z === 'pal' && !tileAt(F.p)) { clearTimeout(lis); openLive(); }
    else if (F.z === 'pal') { clearTimeout(lis); take(tileAt(F.p)); if (E.state !== 'play') E.preview(brush); const r = F.r, c = Math.max(F.c, 0); focus('grid', r, c < view || c >= view + VIS ? view : c); }
    else if (F.c < 0) mute(F.r), legend(); else if (song.g[F.r][F.c]) lift(F.r, F.c, false); else { remember(); paint = brush; put(F.r, F.c, brush); if (E.state !== 'play') E.preview(brush); ghost(); legend(); }
  }
  if (k === 'B') { if (F.z !== 'grid') { E.stopPreview(); focus('grid', F.r, F.c); } else undo(); }
  if (k === 'X') { if (F.z === 'pal') { if (tileAt(F.p)) E.preview(tileAt(F.p)); } else if (F.z === 'grid') E.preview((F.c >= 0 && song.g[F.r][F.c]) || brush); else E.preview(brush); }
  if (k === 'Y') {
    if (F.z === 'grid' && F.c < 0) solo(F.r), legend();
    else if (F.z === 'grid') { if (song.g[F.r][F.c]) { remember(); put(F.r, F.c, 0); ghost(); } else four(F.r, F.c); legend(); }
    else if (F.z === 'pal' && tileAt(F.p)) { take(tileAt(F.p)); const rows = [...Array(ROWS).keys()], r = rows.find(r => ![0, 1, 2, 3].some(i => song.g[r][view + i])), q = r === undefined ? rows.find(r => ![4, 5, 6, 7].some(i => song.g[r][view + i])) : r; if (q === undefined) wiggle(); else four(q, r === undefined ? view + 4 : view); }
  }
}
function release(k) { if (live) return padUp(k); if (k === 'A') { paint = null; releaseCard(); if (carry && !carry.ptr) drop(); } }
function undo() { const s = past.pop(); if (!s) return wiggle(); const d = L.decode(s); if (JSON.stringify(d) === JSON.stringify(song) && past.length) return undo(); swapRaw(d); legend(); }
function move(dx, dy) {
  if (F.z === 'top') { if (dy > 0) focus('grid', 0, F.c); else if (dx) focus('top', Math.max(0, Math.min(KEYS.length - 1, F.top + dx))); }
  else if (F.z === 'grid') { const r = F.r + dy, c = F.c + dx; if (carry) { if (r < 0 || r >= ROWS || c < 0 || c >= BARS) return wiggle(); carry.moved = true; return focus('grid', r, c); } if (r < 0) { paint = null; return focus('top', 0); } const tail = dy > 0 && F.r >= VR - 1 && song.g.slice(F.r).every(x => !x.some(Boolean)); if (r >= ROWS || tail) { paint = null; focus('pal', F.p); return listenSoon(); } if (c < -1 || c >= BARS) return; focus('grid', r, c); if (held.A && paint && c >= 0 && !song.g[r][c]) { put(r, c, paint); ghost(); } }
  else { if (dy < 0) { clearTimeout(lis); E.stopPreview(); const used = song.g.reduce((m, x, i) => x.some(Boolean) ? i : m, -1); return focus('grid', Math.min(ROWS - 1, Math.max(VR - 1, used + 1)), F.c); } if (!dx) return; let p = F.p + dx; if (p < 0) { if (pg) setCat(cat, 0, pg - 1); else setCat(cat - 1, 0, 99); p = tileEl.length - 1; } else if (p >= tileEl.length) { if (pg < pages(cat) - 1) setCat(cat, 0, pg + 1); else setCat(cat + 1); p = 0; } focus('pal', p); listenSoon(); }
}

/* ---------- kontroler Xbox ---------- */
let padSeen = false, padMode = XBOX; const BT = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'view', 'play', 'play', 'play', 'up', 'down', 'left', 'right'], REP = { up: 1, down: 1, left: 1, right: 1, LT: 1, RT: 1 }, tm = {}; let wob = false, src = {};
function setKey(k, on, now) { if (on && !held[k]) { held[k] = true; tm[k] = now + (k[1] === 'T' ? 260 : 340); press(k, false); } else if (!on && held[k]) { held[k] = false; release(k); } else if (on && REP[k] && now > tm[k]) { tm[k] = now + (k[1] === 'T' ? 85 : 105); press(k, true); } }
function pads(now) {
  let gp = []; try { gp = [...navigator.getGamepads()].filter(g => g && g.connected !== false); } catch (e) {}
  const on = {}, on2 = {}; let rx = 0, ry = 0; gp.sort((a, b) => a.index - b.index); pads2 = gp;
  for (const g of gp) { const O = g === gp[0] ? on : on2;
    g.buttons.forEach((b, i) => { const k = BT[i]; if (k && (b.pressed || b.value > .45)) O[k] = true; });
    const x = g.axes[0] || 0, y = g.axes[1] || 0; if (Math.max(Math.abs(x), Math.abs(y)) > .55) { if (Math.abs(x) > Math.abs(y)) O[x < 0 ? 'left' : 'right'] = true; else O[y < 0 ? 'up' : 'down'] = true; }
    if (Math.abs(g.axes[2] || 0) > Math.abs(rx)) rx = g.axes[2]; if (Math.abs(g.axes[3] || 0) > Math.abs(ry)) ry = g.axes[3];
  }
  if (Object.keys(on).length) { if (!padSeen) { padSeen = true; parentNote(); legend(); } setMode(true); }
  for (const k of new Set([...BT.filter(Boolean)])) { const v = !!on[k]; if (v || src[k]) { setKey(k, v, now); src[k] = v; } else if (kb[k]) setKey(k, true, now); }
  for (const k of BT) if (k) { const v = !!on2[k]; if (v || P2.src[k]) { setKey2(k, v, now); P2.src[k] = v; } }
  if (gp.length !== padN) { if (started && gp.length > padN && gp.length >= 2 && !P2.on) hello2(ic('hand') + ' Widzę 2 pady! Gracz 2: wciśnij A'); padN = gp.length; }
  if (P2.on && gp.length < 2) leave2();
  const w = Math.hypot(rx, ry) > .22; if (started && (w || wob)) { E.wobble(w ? rx : 0, w ? ry : 0); wob = w; wobX = w ? rx : 0; wobY = w ? ry : 0; }
}
let wobX = 0, wobY = 0, pads2 = [], padN = 0;

/* ---------- drugi gracz: drugi pad ma własną ramkę (pomarańczową „2”) i własny klocek ---------- */
const P2 = { on: false, F: { z: 'grid', r: 0, c: 0, p: 0 }, brush: 1, paint: null, held: {}, tm: {}, src: {}, lis: 0 };
const r2 = el('div', '', '<b>2</b><i></i>'); r2.id = 'ring2'; r2.hidden = true; $('ring').after(r2);
const inView = c => Math.max(view, Math.min(view + VIS - 1, c));
function ring2() {
  if (!P2.on || live || ov || !started) { r2.hidden = true; return; }
  const f = P2.F, pad = 9; let x, y, w, h;
  if (f.z === 'grid') { if (f.c < view || f.c >= view + VIS) { r2.hidden = true; return; } w = 190; h = 82; x = 36 + 248 + (f.c - view) * CW + 4; y = 206 + 8 + (f.r - vv) * RH + 4; }
  else { const n = tileEl[f.p]; if (!n) { r2.hidden = true; return; } w = n.offsetWidth; h = n.offsetHeight; x = y = 0; for (let q = n; q && q.id !== 'stage'; q = q.offsetParent) { x += q.offsetLeft; y += q.offsetTop; } }
  const s = r2.style, t = tl(P2.brush); r2.hidden = false; s.width = w + pad * 2 + 'px'; s.height = h + pad * 2 + 'px'; s.transform = `translate(${x - pad}px,${y - pad}px)`;
  const i = r2.lastChild; i.innerHTML = t ? ic(t.k) : ''; if (t) colVars(i, t.c);
  tileEl.forEach((b, k) => b.classList.toggle('sel2', tileAt(k) === P2.brush));
}
function hello2(txt) { const n = el('div', 'hello2', txt); $('stage').append(n); setTimeout(() => n.remove(), 2200); }
function join2() { P2.on = true; P2.brush = brush; const f = P2.F; f.z = 'grid'; f.r = F.z === 'grid' ? (F.r + 1) % ROWS : 1; f.c = inView(F.z === 'grid' && F.c >= 0 ? F.c : view); hello2(ic('hand') + ' Gracz 2 gra z Tobą!'); ring2(); }
function leave2() { P2.on = false; for (const k in P2.held) P2.held[k] = false; P2.paint = null; tileEl.forEach(b => b.classList.remove('sel2')); ring2(); }
function listen2() { clearTimeout(P2.lis); if (E.state === 'play') return; E.stopPreview(); P2.lis = setTimeout(() => { if (P2.F.z === 'pal' && E.state !== 'play' && tileAt(P2.F.p)) E.preview(tileAt(P2.F.p)); }, 260); }
function cat2(fn) { const keep = F.p; fn(); F.p = Math.max(0, Math.min(keep, tileEl.length - 1)); ring(); }
function move2(dx, dy) {
  const f = P2.F;
  if (f.z === 'grid') {
    const r = f.r + dy, c = f.c + dx; if (r < 0) return wiggle(r2);
    const tail = dy > 0 && f.r >= VR - 1 && song.g.slice(f.r).every(x => !x.some(Boolean));
    if (r >= ROWS || tail) { P2.paint = null; f.z = 'pal'; f.p = Math.max(0, Math.min(f.p, tileEl.length - 1)); ring2(); return listen2(); }
    if (c < 0 || c >= BARS) return;
    f.r = r; f.c = c; if (c < view) setView(c); else if (c >= view + VIS) setView(c - VIS + 1); ring();
    if (P2.held.A && P2.paint && !song.g[r][c]) { put(r, c, P2.paint); ghost(); }
    return;
  }
  if (dy < 0) { clearTimeout(P2.lis); E.stopPreview(); const used = song.g.reduce((m, x, i) => x.some(Boolean) ? i : m, -1); f.z = 'grid'; f.r = Math.min(ROWS - 1, Math.max(VR - 1, used + 1)); f.c = inView(f.c); return ring2(); }
  if (!dx) return; let p = f.p + dx;
  cat2(() => { if (p < 0) { if (pg) setCat(cat, undefined, pg - 1); else setCat(cat - 1, undefined, 99); p = tileEl.length - 1; } else if (p >= tileEl.length) { if (pg < pages(cat) - 1) setCat(cat, undefined, pg + 1); else setCat(cat + 1); p = 0; } });
  f.p = p; ring2(); listen2();
}
function press2(k, rep) {
  if (!started || ov || live || T.on) return;
  E.unlock();
  if (!P2.on) { if (!rep) join2(); return; }
  if (k === 'view') return;
  if (k === 'play') { if (!rep) playPause(); return; }
  const f = P2.F, dx = k === 'left' ? -1 : k === 'right' ? 1 : 0, dy = k === 'up' ? -1 : k === 'down' ? 1 : 0;
  if (dx || dy) return move2(dx, dy);
  if (k === 'LT' || k === 'RT') { if (f.z === 'grid') setVol(f.r, song.vol[f.r] + (k === 'LT' ? -1 : 1)); return; }
  if (k === 'LB' || k === 'RB') { cat2(() => setCat(cat + (k === 'LB' ? -1 : 1))); f.z = 'pal'; f.p = Math.max(0, Math.min(f.p, tileEl.length - 1)); ring2(); return listen2(); }
  if (rep) return;
  const solo = E.state !== 'play';
  if (k === 'A') {
    if (f.z === 'pal') { const id = tileAt(f.p); if (!id) return; clearTimeout(P2.lis); P2.brush = id; if (solo) E.preview(id); f.z = 'grid'; f.c = inView(f.c); }
    else { const id = song.g[f.r][f.c]; if (id) { P2.brush = id; if (solo) E.preview(id); } else { remember(); P2.paint = P2.brush; put(f.r, f.c, P2.brush); if (solo) E.preview(P2.brush); ghost(); } }
  }
  if (k === 'B') { if (f.z === 'pal') { E.stopPreview(); f.z = 'grid'; f.c = inView(f.c); } else undo(); }
  if (k === 'X') E.preview(f.z === 'pal' ? (tileAt(f.p) || P2.brush) : (song.g[f.r][f.c] || P2.brush));
  if (k === 'Y') {
    if (f.z === 'pal') { if (tileAt(f.p)) P2.brush = tileAt(f.p); }
    else if (song.g[f.r][f.c]) { remember(); put(f.r, f.c, 0); ghost(); }
    else { const b = brush; brush = P2.brush; four(f.r, f.c); brush = b; ghost(); }
  }
  ring2();
}
function setKey2(k, on, now) { const H = P2.held, M = P2.tm; if (on && !H[k]) { H[k] = true; M[k] = now + (k[1] === 'T' ? 260 : 340); press2(k, false); } else if (!on && H[k]) { H[k] = false; if (k === 'A') P2.paint = null; } else if (on && REP[k] && now > M[k]) { M[k] = now + (k[1] === 'T' ? 85 : 105); press2(k, true); } }

/* ---------- wibracje pada w rytm (przycisk „widok” ⧉ albo klawisz L włącza i wyłącza) ---------- */
let buzzOn = store.get('buzz') !== '0', buzzT = 0;
function toggleBuzz() { buzzOn = !buzzOn; store.set('buzz', buzzOn ? '1' : '0'); hello2(ic('drum') + (buzzOn ? ' Wibracje: włączone' : ' Wibracje: wyłączone')); if (buzzOn) buzz(.9, .5, 120); }
function buzz(strong, weak, ms) { for (const g of pads2) { const a = g.vibrationActuator; if (!a || !a.playEffect) continue; try { a.playEffect(a.type === 'vibration' ? 'vibration' : 'dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {}); } catch (e) {} } }
function buzzBeat(ev) {
  if (!buzzOn || ev.bar < 0 || !pads2.length || E.state !== 'play') return;
  let d = 0, b = 0; for (const [r, v, c] of ev.rows) { if (r >= ROWS || !audible(song, r)) continue; if (c === 0) d = Math.max(d, v); else if (c === 1) b = Math.max(b, v); }
  if (d < .35 && b < .5) return; const down = ev.step % 4 === 0;
  buzz(d * (down ? .55 : .25) + b * .15, d * (down ? .35 : .2), down ? 80 : 50);
}
/* podpowiedzi zmieniają się same: pad albo klawiatura z myszą, zależnie od tego, czego ktoś właśnie używa */
function setMode(pad) { if (pad === padMode) return; padMode = pad; labels(); legend(); }
function labels() { const b = document.querySelectorAll('#tabs .bump'); b[0].textContent = padMode ? 'LB' : 'Q'; b[1].textContent = padMode ? 'RB' : 'E'; if (live) drawLiveKeys(); if ($('go')) $('go').innerHTML = padMode ? '<span class="pad a">A</span>' : `<span class="pad a">${ic('play')}</span>`; const c = document.querySelector('#overlay .close'); if (c) c.innerHTML = closeMark(); }
const closeMark = () => padMode ? '<span class="pad b">B</span>' : `<span class="pad b">${ic('cross')}</span>`;
function full() { const d = document; try { (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen()).catch(() => {}); } catch (e) {} }
$('legend').onpointerdown = e => { const n = e.target.closest('[data-k]'); if (!n || !started) return; const k = n.dataset.k; if (k === 'full') return full(); press(k, false); release(k); };
addEventListener('pointermove', e => { if (!XBOX && e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) setMode(false); });
addEventListener('wheel', e => { if (!started || ov || live) return; const d = e.deltaY < 0 ? 1 : -1, h = e.target.closest('.head'); if (h) setVol(headEl.indexOf(h), song.vol[headEl.indexOf(h)] + d); else if (e.target.closest('.tempo')) setBpm(song.bpm + d * 2); else if (e.target.closest('#tray,#tabs')) setCat(cat - d); else if (e.target.closest('#view,#mini')) { setView(view - d); ring(); $('ring').hidden = F.z === 'grid' && F.c >= 0 && (F.c < view || F.c >= view + VIS); } }, { passive: true });
/* klawiatura – oraz kody klawiszy, które aplikacje na Xboxie wysyłają zamiast Gamepad API */
const KB = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'A', Escape: 'B', Backspace: 'B', KeyX: 'X', KeyY: 'Y', KeyQ: 'LB', KeyE: 'RB', Minus: 'LT', Equal: 'RT', NumpadSubtract: 'LT', NumpadAdd: 'RT', NumpadEnter: 'A', Space: 'play', KeyL: 'view' }, XK = { 195: 'A', 196: 'B', 197: 'X', 198: 'Y', 199: 'RB', 200: 'LB', 201: 'LT', 202: 'RT', 203: 'up', 204: 'down', 205: 'left', 206: 'right', 207: 'play', 211: 'up', 212: 'down', 213: 'right', 214: 'left' }, kb = {};
addEventListener('keydown', e => {
  if (live && !e.ctrlKey && !e.metaKey && !e.altKey) { const i = LK.indexOf(e.code), n = /^Digit([1-8])$/.exec(e.code), k = i >= 0 ? i : n ? n[1] - 1 : -1; if (k >= 0 || LC[e.code]) { e.preventDefault(); setMode(false); if (!e.repeat) { if (k >= 0) padDown(k, e.code); else livePress(LC[e.code]); } return; } if (/^(Arrow|Enter|Key[XY])/.test(e.code)) setMode(false); }
  if (KB[e.code] || /^(Digit|Key)/.test(e.code)) setMode(false);
  if (started && !e.repeat) {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); if (!ov) undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyF') return full();
    if (e.code === 'Delete' && !ov && F.z === 'grid' && F.c >= 0 && song.g[F.r][F.c]) { remember(); put(F.r, F.c, 0); ghost(); return legend(); }
    const d = /^Digit(\d)$/.exec(e.code); if (d && !ov) { const k = (+d[1] + 9) % 10; if (!tileAt(k)) return; take(tileAt(k)); F.p = k; E.preview(brush); ghost(); ring(); return legend(); }
  }
  const x = XK[e.keyCode], k = KB[e.code] || (padSeen ? null : x); if (x || k) e.preventDefault(); if (!k || e.repeat || kb[k] || e.ctrlKey || e.metaKey) return; kb[k] = true; setKey(k, true, performance.now()); });
addEventListener('keyup', e => { if (live) padUp(e.code); const k = KB[e.code] || XK[e.keyCode]; if (k && kb[k]) { kb[k] = false; setKey(k, false, 0); } });
addEventListener('blur', () => { for (const k in hits) padUp(k); for (const k in held) { if (held[k]) { held[k] = false; release(k); } kb[k] = false; } });
document.addEventListener('visibilitychange', () => { if (document.hidden && live) closeLive(); if (document.hidden && E.state === 'play') E.pause(); if (document.hidden) store.set('now', L.encode(song)); });
addEventListener('contextmenu', e => { if (!XBOX) e.preventDefault(); });
if (TOP && /^http/.test(location.protocol)) { try { history.pushState({ m: 1 }, ''); addEventListener('popstate', () => { history.pushState({ m: 1 }, ''); if (started && ov) shut(); }); } catch (e) {} } /* B w Edge nie wyrzuci dziecka ze strony */

/* ---------- animacje w rytmie ---------- */
const hc = $('headCv').getContext('2d'), gl = $('glow').getContext('2d'), sc = $('spark').getContext('2d'), lc = $('logoCv').getContext('2d'), bc = $('band').getContext('2d');
const hop = Array(ROWS + 1).fill(0), mouth = Array(ROWS + 1).fill(0), tint = Array(ROWS + 1).fill(0).map(() => [143, 185, 189]), row = Array(ROWS + 1).fill(null).map(() => ({ a: 0, c: 0 })), parts = []; let beat = 0, nowBar = -1, tt = 0, lt = 0, progress = 0, prevN = 0;
const rgb = CATS.map(c => [1, 3, 5].map(i => parseInt(c.col.slice(i, i + 2), 16))), tdb = new Uint8Array(512), fd = new Uint8Array(1024);
function spark(x, y, c, n) { if (still) return; for (let i = 0; i < n && parts.length < 260; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 260; parts.push({ x: x / 2, y: y / 2, vx: Math.cos(a) * v / 2, vy: Math.sin(a) * v / 2 - 30, l: 1, r: 2 + Math.random() * 4, c }); } }
function burst() { for (let i = 0; i < 16; i++) spark(Math.random() * 1584, Math.random() * 540, i % 6, 12); }
function sweep() { for (let i = 0; i < 12; i++) spark(Math.random() * 1584, Math.random() * 540, 4, 6); }
function frame(ms) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (ms - lt) / 1000); lt = ms; tt += dt; pads(ms); if (!started) return drawBand(); if (splashEnd && tt > splashEnd) { splashEnd = 0; $('splash').remove(); }
  const playing = E.state === 'play', pos = E.pos();
  for (const ev of E.drain()) {
    if (live) liveBeat(ev); else buzzBeat(ev);
    if (ev.step % 4 === 0) { beat = ev.step ? .7 : 1; for (let r = 0; r <= ROWS; r++) hop[r] = Math.max(hop[r], ev.bar >= 0 ? .55 : 0); }
    for (const [r, v, c] of ev.rows) { hop[r] = Math.max(hop[r], v); row[r].a = v; row[r].c = c; if (r < ROWS && ev.bar >= view && ev.bar < view + VIS) { const k = cells[r][ev.bar].firstChild; if (k && !still) { const i = k.firstChild; if (i && i.animate) i.animate([{ transform: `scale(${1 + .28 * v})` }, { transform: 'none' }], { duration: 190, easing: 'ease-out' }); } if (v > .5 && r >= vv && r < vv + VR) spark((ev.bar - view + (ev.step + .5) / 16) * CW, (r - vv + .5) * RH, c, 3); } }
    if (ev.rows.some(x => x[0] === ROWS)) prevN = 1;
  }
  if (live) return liveFrame(dt);
  const bar = playing ? Math.floor(pos) : -1;
  if (bar !== nowBar) { if (nowBar >= 0) for (let r = 0; r < ROWS; r++) cells[r][nowBar].classList.remove('now'); nowBar = bar; if (bar >= 0) { for (let r = 0; r < ROWS; r++) cells[r][bar].classList.add('now'); if (F.z !== 'grid' && (bar < view || bar >= view + VIS)) setView(Math.floor(bar / VIS) * VIS); } drawMini(); }
  ph.style.opacity = E.state === 'stop' ? 0 : 1; ph.style.transform = `translateX(${pos * CW}px)`;
  if (playing) { mc.fillStyle = '#fff'; const x = pos * 1584 / BARS; mc.fillRect(x - 3, 25, 6, 5); if (!(Math.floor(ms / 120) % 2)) drawMini(), mc.fillStyle = '#fff', mc.fillRect(x - 4, 0, 8, 30); }
  /* stworki */
  beat *= Math.exp(-dt * 7); hc.clearRect(0, 0, 236, 540);
  for (let r = 0; r <= ROWS; r++) {
    E.g.tr[r].an.getByteTimeDomainData(tdb); let m = 0; for (let i = 0; i < 512; i += 3) m = Math.max(m, Math.abs(tdb[i] - 128)); const lv = Math.min(1, m / 34); mouth[r] += (lv - mouth[r]) * (lv > mouth[r] ? .55 : .18); hop[r] *= Math.exp(-dt * 8); row[r].a *= Math.exp(-dt * 6);
    if (r === ROWS) break; const id = bar >= 0 ? song.g[r][bar] : 0, want = id ? rgb[tl(id).c] : [143, 185, 189]; for (let i = 0; i < 3; i++) tint[r][i] += (want[i] - tint[r][i]) * .16;
    if (r >= vv && r < vv + VR) creature(hc, r % 6, 50, (r - vv) * RH + 50, 27, { col: `rgb(${tint[r].map(Math.round)})`, open: audible(song, r) ? mouth[r] : 0, hop: playing ? hop[r] : 0, sleep: !audible(song, r), solo: song.solo[r], t: tt });
  }
  lc.clearRect(0, 0, 132, 104); const pv = E.prev || mouth[ROWS] > .08; creature(lc, 3, 66, 58, 38, { col: pv ? CATS[row[ROWS].c].col : '#ffd93d', open: Math.max(mouth[ROWS], playing ? beat * .5 : 0), hop: Math.max(beat, hop[ROWS] * .6), t: tt });
  /* widmo i poświata rytmu */
  gl.clearRect(0, 0, 792, 270); E.an.getByteFrequencyData(fd); const n = 48;
  for (let i = 0; i < n; i++) { const a = Math.floor(2 * Math.pow(220, i / n)), b = Math.max(a + 1, Math.floor(2 * Math.pow(220, (i + 1) / n))); let v = 0; for (let k = a; k < b; k++) v = Math.max(v, fd[k]); v = Math.pow(v / 255, 1.7) * (0.75 + i / n * .5); const h = Math.min(190, v * 190), c = rgb[Math.floor(i / n * 6)]; gl.fillStyle = `rgba(${c},.2)`; gl.beginPath(); gl.roundRect(i * 16.17 + 2, 270 - h, 12.5, h + 8, 5); gl.fill(); }
  if (playing) for (let r = vv; r < vv + VR; r++) if (row[r].a > .03) { const x = (pos - view) * 99, g = gl.createRadialGradient(x, (r - vv + .5) * 45, 2, x, (r - vv + .5) * 45, 150); g.addColorStop(0, `rgba(${rgb[row[r].c]},${.75 * row[r].a})`); g.addColorStop(1, `rgba(${rgb[row[r].c]},0)`); gl.fillStyle = g; gl.fillRect(x - 150, r * 45, 300, 45); }
  sc.clearRect(0, 0, 792, 270); for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.l -= dt * 1.9; if (p.l <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 170 * dt; sc.globalAlpha = p.l; sc.fillStyle = CATS[p.c].lt; sc.beginPath(); sc.arc(p.x, p.y, p.r * p.l, 0, 7); sc.fill(); } sc.globalAlpha = 1;
  if (wobX || wobY) { sc.globalAlpha = .8; sc.strokeStyle = wobX < 0 ? CATS[4].col : CATS[5].lt; sc.lineWidth = 4; for (let k = 0; k < 3 + (wobY < -.3 ? 3 : 0); k++) { sc.beginPath(); for (let x = 0; x <= 792; x += 12) { const y = 135 + k * 14 - 28 + Math.sin(x * .02 * (1.4 + wobX) + tt * 9 + k) * 60 * Math.hypot(wobX, wobY); x ? sc.lineTo(x, y) : sc.moveTo(x, y); } sc.stroke(); } sc.globalAlpha = 1; }
  /* postęp odsłuchu na kafelku */
  const P = E.prev, pi = P ? list.indexOf(P.tile.id) : -1; if (pi >= 0 || lastPg >= 0) { if (lastPg >= 0 && lastPg !== pi && tileEl[lastPg]) tileEl[lastPg].firstChild.style.transform = 'scaleX(0)'; if (pi >= 0) tileEl[pi].firstChild.style.transform = `scaleX(${Math.min(1, P.n / (P.tile.my && E.state !== 'play' ? P.tile.bars * 16 - 1 : 15))})`; lastPg = pi; }
}
let lastPg = -1, splashEnd = 0;
function drawBand() { bc.clearRect(0, 0, 1500, 430); for (let i = 0; i < 6; i++) { const on = progress * 6 > i + .5, b = Math.abs(Math.sin(tt * 4 + i * .9)); creature(bc, i, 150 + i * 240, 250, 88, { col: on ? CATS[i].col : '#4f8f9f', sleep: !on, hop: on ? b * .8 : 0, open: ready ? b * .9 : 0, t: tt }); } }

/* ---------- lektor ---------- */
/* Najlepszy jest naturalny polski głos przeglądarki (Edge ma takie głosy „Online (Natural)”).
   Gdy go nie ma, gra nagrania z folderu voice/, a w ostateczności dowolny polski głos systemu. */
const V = { on: store.get('lektor') !== '0', buf: {}, src: null, tok: 0, key: '', t: 0, duck: 0 };
const W = self.Words || { SAY: {}, TUT: [] }, CLIPS = self.VoiceClips || {};
const plVoices = () => { try { return speechSynthesis.getVoices().filter(v => /^pl/i.test(v.lang)); } catch (e) { return []; } };
const natVoice = () => plVoices().find(v => /natural|online/i.test(v.name)) || null;
try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (e) {}
function duck(on) {
  const g = E.g && E.g.master; if (!g || !E.ctx) return; const t = E.ctx.currentTime;
  try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(on ? .45 : 1, t, on ? .04 : .25); } catch (e) {}
}
function hush() { V.tok++; if (V.src) { try { V.src.onended = null; V.src.stop(); } catch (e) {} V.src = null; } try { if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel(); } catch (e) {} clearTimeout(V.duck); duck(false); }
function clip(id) {
  if (!V.buf[id]) V.buf[id] = fetch((self.SND_DATA && self.SND_DATA['voice/' + id]) || 'voice/' + id + '.ogg').then(r => { if (!r.ok) throw Error(id); return r.arrayBuffer(); })
    .then(b => new Promise((ok, no) => { const p = E.ctx.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }));
  V.buf[id].catch(() => { delete V.buf[id]; }); return V.buf[id];
}
function speakSys(text, v, done) {
  try { const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 1; u.onend = u.onerror = () => { duck(false); if (done) done(); }; duck(true); speechSynthesis.speak(u); return true; } catch (e) { return false; }
}
function say(text, force, done) { if (done) setTimeout(done, 0); return; /* bez lektora */
  if (!text || (!V.on && !force)) return; hush(); const tok = V.tok, spoken = W.SAY[text] || text;
  const nv = natVoice(); if (nv && speakSys(spoken, nv, done)) return;
  const id = CLIPS[text], fallback = () => { const v = plVoices()[0]; if (v) speakSys(spoken, v, done); };
  if (!id || !E.ctx) return fallback();
  clip(id).then(b => {
    if (tok !== V.tok) return; const s = E.ctx.createBufferSource(), g = E.ctx.createGain(); g.gain.value = 1.15; s.buffer = b; s.connect(g); g.connect(E.ctx.destination);
    s.onended = () => { if (V.src === s) { V.src = null; duck(false); if (done) done(); } }; duck(true); s.start(); V.src = s;
  }, fallback);
}
/* co jest teraz podświetlone – po polsku */
function focusText() {
  if (live) return '';
  if (F.z === 'pal') { const id = tileAt(F.p); return id ? (tl(id) || {}).n || '' : id === 0 ? 'Nagraj' : ''; }
  return '';
}
let sayT;
function sayFocus() { return; /* lektor nie czyta nazw (prośba rodzica) */
  if (!started || !V.on || F.z !== 'pal') { if (F.z !== 'pal') V.key = ''; return; } const k = F.z + ':' + (F.z === 'top' ? F.top : F.z === 'pal' ? cat + '.' + pg + '.' + F.p : F.z === 'ov' ? ov + F.o : F.r + '.' + F.c + '.' + song.g[F.r][F.c]);
  if (k === V.key) return; V.key = k; clearTimeout(sayT);
  sayT = setTimeout(() => { const t = focusText(); if (t && !(T.on && T.talking) && !(performance.now() - (V.catAt || 0) < 400)) say(t); }, 170);
}
function sayCat() { return; if (started && V.on) { clearTimeout(sayT); V.key = ''; sayT = setTimeout(() => say(CATS[cat] ? CATS[cat].n : 'Moje'), 120); } }
function toggleVoice() { V.on = !V.on; store.set('lektor', V.on ? '1' : '0'); hush(); say(V.on ? 'Lektor włączony' : 'Lektor wyłączony', true); flash(V.on ? 'ear' : 'sleep'); }

/* ---------- samouczek (tylko na życzenie: Zestawy → Samouczek) ---------- */
/* Uczy: zacznij od perkusji (stopa, werbel, hi-hat na osobnych ścieżkach), potem dokładaj ścieżki z czasem: bas później, instrument jeszcze później. */
const T = { on: false, i: 0, fin: false, talking: false, bDown: 0, since: 0, again: 0, wait: false };
const KID = k => L.KEY[k].id, cnt = f => song.g.flat().filter(id => id && f(id)).length;
const at = (f, from) => song.g.some(r => r.some((id, b) => id && b >= from && f(id)));
const catOf = id => { const t = id && tl(id); return t && !t.my ? t.c : -1; };
const tileOn = k => () => { const i = list.indexOf(KID(k)); return i >= 0 ? tileEl[i] : $('tray'); };
const cellAt = (r, b) => () => (b >= view && b < view + VIS ? cells[r][b] : $('view'));
const STEPS = [
  { id: 'hello', ok: () => false, key: k => k === 'A' ? 'next' : k === 'B' ? 'skip' : 'eat' },
  { id: 'start', ok: () => F.z === 'pal' && cat === 0, at: () => $('tray'), go: () => { if (cat !== 0 || pg) setCat(0, 0); } },
  { id: 'kick', ok: () => brush === KID('kick') && F.z === 'grid', at: tileOn('kick') },
  { id: 'kick4', ok: () => cnt(id => id === KID('kick')) >= 4, at: cellAt(0, 0) },
  { id: 'snare', ok: () => brush === KID('snare') && F.z === 'grid', at: tileOn('snare') },
  { id: 'snare4', ok: () => cnt(id => id === KID('snare')) >= 4, at: cellAt(1, 0) },
  { id: 'hat', ok: () => brush === KID('hat') && F.z === 'grid', at: tileOn('hat') },
  { id: 'hat4', ok: () => cnt(id => id === KID('hat')) >= 4, at: cellAt(2, 0) },
  { id: 'play', ok: () => E.state === 'play', at: () => topEl[0] },
  { id: 'bass', ok: () => F.z === 'grid' && catOf(brush) === 1, at: () => document.querySelector('#tabs .bump.r') },
  { id: 'bass4', ok: () => at(id => catOf(id) === 1, 4), at: cellAt(3, 4) },
  { id: 'inst', ok: () => F.z === 'grid' && catOf(brush) === 2, at: () => document.querySelector('#tabs .bump.r') },
  { id: 'inst8', ok: () => at(id => catOf(id) === 2, 8), at: () => $('view') },
  { id: 'finish', ok: () => T.fin, at: () => topEl[KEYS.findIndex(k => k[0] === 'finish')], go: () => { T.fin = false; } },
  { id: 'end', ok: () => false, key: k => k === 'A' || k === 'B' ? 'skip' : 'eat' },
];
const tutLine = s => { const w = W.TUT.find(x => x.id === s.id) || {}; return padMode ? w.pad : w.kb; };
function startTut() {
  if (live) closeLive(); if (ov) shut(); E.stop(); swap(L.blank()); T.on = true; T.i = -1; $('stage').classList.add('tut');
  if (!$('tut')) { const b = el('div'); b.id = 'tut'; const s = el('div'); s.id = 'tutspot'; const m = el('div'); m.id = 'tutmask'; $('stage').append(m, s, b); }
  focus('top', 0); nextStep();
}
function nextStep() { T.i++; const s = STEPS[T.i]; if (!s) return endTut(true); if (s.go) s.go(); T.since = performance.now(); T.again = 0; showStep(true); }
function showStep(talk) {
  const s = STEPS[T.i], line = tutLine(s), b = $('tut');
  b.innerHTML = `<div class="who">${ic('mag')}</div><p>${line}</p><small>${padMode ? '<span class="pad b">B</span> przytrzymaj – koniec samouczka' : '<span class="kbd">Esc</span> przytrzymaj – koniec samouczka'}</small>`;
  place(); if (talk) { T.talking = true; say(line, true, () => { T.talking = false; }); setTimeout(() => { T.talking = false; }, 12000); }
}
function rectIn(n) { let x = 0, y = 0; for (let q = n; q && q.id !== 'stage'; q = q.offsetParent) { x += q.offsetLeft; y += q.offsetTop; } return { x, y, w: n.offsetWidth, h: n.offsetHeight }; }
function place() {
  const s = STEPS[T.i], b = $('tut'), sp = $('tutspot'), mk = $('tutmask'); if (!s || !b) return;
  const n = s.at && s.at(); let r = null;
  if (n && n.classList && n.classList.contains('cell')) { const v = rectIn($('view')); r = { x: v.x + n.offsetLeft - view * CW, y: v.y + n.offsetTop, w: n.offsetWidth, h: n.offsetHeight }; }
  else if (n && n.offsetParent) r = rectIn(n);
  sp.hidden = !r;
  if (r) { const p = 14, x1 = r.x - p, y1 = r.y - p, x2 = r.x + r.w + p, y2 = r.y + r.h + p; Object.assign(sp.style, { left: x1 + 'px', top: y1 + 'px', width: x2 - x1 + 'px', height: y2 - y1 + 'px' }); mk.style.clipPath = `polygon(evenodd,0 0,1920px 0,1920px 1080px,0 1080px,0 0,${x1}px ${y1}px,${x2}px ${y1}px,${x2}px ${y2}px,${x1}px ${y2}px,${x1}px ${y1}px)`; }
  else mk.style.clipPath = 'none';
  const onGrid = !!r && r.y > 200 && r.y + r.h < 780; b.classList.toggle('high', onGrid && r.y > 380); b.classList.toggle('low', !!r && !onGrid && r.y + r.h / 2 < 420); b.classList.toggle('mid', !r || (onGrid && r.y <= 380));
}
function tutKey(k, rep) {
  if (k === 'B' && !rep) T.bDown = performance.now();
  const s = STEPS[T.i]; if (!s || !s.key) return false; if (rep) return true;
  const r = s.key(k); if (r === 'next') { hush(); nextStep(); } else if (r === 'skip') endTut(T.i === STEPS.length - 1); return true;
}
function endTut(done) { T.on = false; hush(); $('stage').classList.remove('tut'); ['tut', 'tutspot', 'tutmask'].forEach(i => { const n = $(i); if (n) n.remove(); }); if (done) burst(); legend(); ring(); }
function tutTick(now) {
  if (!T.on) return; const s = STEPS[T.i]; if (!s) return;
  if (held.B && T.bDown && now - T.bDown > 1300) { T.bDown = 0; return endTut(false); }
  place();
  if (s.ok() && !T.wait) { T.wait = true; setTimeout(() => { T.wait = false; if (T.on && STEPS[T.i] === s) nextStep(); }, 450); }
  else if (!T.wait && !T.again && !T.talking && now - T.since > 25000) { T.again = 1; showStep(true); }
}
setInterval(() => tutTick(performance.now()), 150);

/* ---------- start ---------- */
function parentNote() { if (!$('parent')) return; $('parent').innerHTML = (XBOX && !padSeen ? 'Dla rodzica: przytrzymaj przycisk ☰ i wybierz „Use game controls”,<br>a pad będzie sterował grą zamiast kursorem.' : '') + '<small class="ver">wersja 19.12 · 339 dźwięków</small>'; }
function begin() {
  if (started) return; E.unlock(); started = true; $('splash').classList.add('out'); splashEnd = tt + .6; if (XBOX && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  const m = /[#&]s=([\w-]+)/.exec(location.hash), shared = m && L.decode(m[1]), old = store.get('now'), prev = old && L.decode(old);
  if (prev && L.songBars(prev)) song = prev; E.setSong(song); if (shared) { if (L.songBars(song)) remember(); song = shared; E.setSong(song); try { history.replaceState({ m: 1 }, '', location.pathname + location.search); } catch (e) {} }
  setCat(0, 0); drawTop(); drawGrid(); focus('top', 0); if (!L.songBars(song)) open('kits');
}
$('splash').onpointerdown = () => { if (ready) begin(); };
E.init(); E.on = () => { drawTop(); legend(); }; setCat(0, 0); drawTop(); drawGrid(); focus('top', 0); labels(); parentNote(); requestAnimationFrame(frame);
E.load(p => { progress = p; $('load').firstChild.style.transform = `scaleX(${p})`; }).then(restore, restore).then(() => { ready = true; $('load').hidden = true; $('go').hidden = false; });
if (TOP && location.protocol === 'https:' || location.hostname === 'localhost' && TOP) { const l = el('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l); if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); }
window.__app = { E, F, P2, get live() { return live; }, get setNo() { return setNo; }, get pg() { return pg; }, get list() { return list; }, get song() { return song; }, get slots() { return slots; }, get view() { return view; }, get brush() { return brush; }, get ov() { return ov; }, get cat() { return cat; }, shareUrl, V, say, T, STEPS };
})();
