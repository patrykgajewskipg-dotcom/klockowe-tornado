/* Testy end-to-end (Playwright + Chromium na PC). Uruchom: node tests/e2e.js
   Wymaga: serwera HTTP z katalogiem gry na http://localhost:8765 (np. python3 -m http.server 8765)
   UWAGA: to test w desktopowym Chromium – NIE jest to test na Xbox Series S. */
'use strict';
const path = require('path');
const fs = require('fs');
let pw;
try { pw = require('playwright'); } catch (e) { pw = require('/opt/npm-tools/node_modules/playwright'); }
const BASE = process.env.TS_URL || 'http://localhost:8765/';
const OUT = path.join(__dirname, 'results');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const perf = {};
let failures = 0;

async function check(name, fn) {
  const t0 = Date.now();
  try { const info = await fn(); results.push({ name, ok: true, ms: Date.now() - t0, info: info || '' }); console.log('✔', name, info ? '– ' + info : ''); }
  catch (e) { failures++; results.push({ name, ok: false, ms: Date.now() - t0, info: String(e && e.message || e) }); console.log('✘', name, '–', e && e.message); }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'asercja nie powiodła się'); };

/* Symulowany pad Xbox (standard mapping) wstrzykiwany przed załadowaniem strony */
const FAKE_PAD = `
(() => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const axes = [0, 0, 0, 0];
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', buttons, axes, timestamp: 0 };
  let on = false;
  navigator.getGamepads = () => on ? [pad, null, null, null] : [null, null, null, null];
  window.__pad = {
    connect() { on = true; const ev = new Event('gamepadconnected'); ev.gamepad = pad; window.dispatchEvent(ev); },
    down(i) { buttons[i].pressed = true; buttons[i].value = 1; },
    up(i) { buttons[i].pressed = false; buttons[i].value = 0; },
    axis(i, v) { axes[i] = v; }
  };
})();`;
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

const FAKE_VOICE = `
(() => {
  const spoken = [];
  window.__spoken = spoken;
  const voices = [{ name: 'Testowy głos PL', lang: 'pl-PL', localService: true, default: true }];
  const synth = { speaking: false, getVoices: () => voices, onvoiceschanged: null,
    speak(u) { spoken.push(u.text); this.speaking = true; setTimeout(() => { this.speaking = false; u.onend && u.onend(); }, 3000); },
    cancel() { this.speaking = false; }, pause() {}, resume() {} };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };
})();`;

async function press(page, btn, hold) {
  await page.evaluate(i => window.__pad.down(i), B[btn]);
  await page.waitForTimeout(hold || 140);
  await page.evaluate(i => window.__pad.up(i), B[btn]);
  await page.waitForTimeout(160);
}
const screenName = page => page.evaluate(() => document.querySelector('#app .screen').className.replace('screen', '').trim());
const focusedText = page => page.evaluate(() => { const f = document.querySelector('.focused'); return f ? f.textContent.replace(/\s+/g, ' ').trim() : null; });

(async () => {
  const browser = await pw.chromium.launch({ executablePath: fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true });
  await ctx.addInitScript(FAKE_PAD);
  const page = await ctx.newPage();
  const jsErrors = [];
  page.on('pageerror', e => jsErrors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') jsErrors.push(m.text()); });

  /* ---------- Uruchomienie ---------- */
  await check('Pierwsze uruchomienie (zimny start)', async () => {
    const t0 = Date.now();
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => window.__TS_READY === true);
    perf.coldStartMs = Date.now() - t0;
    perf.coldNav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), transferKB: Math.round(performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || 0), 0) / 1024) }; });
    return `gotowe po ${perf.coldStartMs} ms`;
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '1920-home.png') });

  await check('500 kart załadowanych w przeglądarce', async () => {
    const n = await page.evaluate(() => window.TS_CARDS.length);
    assert(n === 500, 'kart: ' + n); return n + ' kart';
  });

  /* ---------- Pad ---------- */
  await page.evaluate(() => window.__pad.connect());
  await page.waitForTimeout(300);

  await check('Pad: nawigacja krzyżakiem i fokus na ekranie głównym', async () => {
    const before = await focusedText(page);
    await press(page, 'RIGHT');
    const after = await focusedText(page);
    assert(before !== after, 'fokus się nie zmienił');
    assert(/WYBIERZ/.test(after), 'oczekiwano WYBIERZ KRAINĘ, jest: ' + after);
    return `${before} → ${after}`;
  });

  await check('Pad: przytrzymanie A nie wywołuje akcji wielokrotnie', async () => {
    await page.evaluate(() => { window.__clicks = 0; document.addEventListener('click', () => window.__clicks++, true); });
    await press(page, 'A', 1500); // przytrzymanie 1,5 s
    const clicks = await page.evaluate(() => window.__clicks);
    assert(clicks === 1, 'kliknięć: ' + clicks);
    assert(/mapscreen/.test(await screenName(page)), 'nie otworzono mapy');
    return '1 akcja przy 1,5 s przytrzymania';
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, '1920-map.png') });

  await check('Pad: analog (lewa gałka) porusza fokusem z kontrolowanym powtarzaniem', async () => {
    const a = await focusedText(page);
    await page.evaluate(() => window.__pad.axis(0, 0.9));
    await page.waitForTimeout(900);
    await page.evaluate(() => window.__pad.axis(0, 0));
    await page.waitForTimeout(150);
    const b = await focusedText(page);
    assert(a !== b, 'analog nie zmienił fokusu');
    return `${a.slice(0, 20)} → ${b.slice(0, 20)}`;
  });

  await check('Pad: LB/RB zmieniają krainę na mapie, A zaznacza, Y startuje', async () => {
    const seen = new Set();
    for (let i = 0; i < 8; i++) { await press(page, 'RB'); seen.add(await page.evaluate(() => document.querySelector('.focused').dataset.land)); }
    assert(seen.size === 8, 'RB odwiedził ' + seen.size + ' krain');
    await press(page, 'LB');
    const land = await page.evaluate(() => document.querySelector('.focused').dataset.land);
    await press(page, 'A');
    const sel = await page.evaluate(() => Array.from(document.querySelectorAll('.land-btn.sel')).map(b => b.dataset.land));
    assert(sel.length === 1 && sel[0] === land, 'zaznaczenie: ' + sel);
    await press(page, 'Y');
    await page.waitForTimeout(500);
    assert(/play/.test(await screenName(page)), 'gra nie wystartowała');
    return 'kraina: ' + land;
  });

  await check('Karta pojawia się zakryta i odwraca się przyciskiem A', async () => {
    const flipped0 = await page.evaluate(() => document.querySelector('.card').classList.contains('flipped'));
    assert(!flipped0, 'karta nie była zakryta');
    await page.screenshot({ path: path.join(OUT, '1920-card-back.png') });
    await press(page, 'A');
    await page.waitForTimeout(900);
    const st = await page.evaluate(() => ({ f: document.querySelector('.card').classList.contains('flipped'), t: document.querySelector('.card-text').textContent, title: document.querySelector('.card-title').textContent, badge: document.querySelector('.type-badge').textContent }));
    assert(st.f && st.t.length > 5 && st.title.length > 1 && st.badge.length > 3, JSON.stringify(st));
    await page.screenshot({ path: path.join(OUT, '1920-card-front.png') });
    return `${st.badge}: „${st.t}”`;
  });

  await check('Tury: przy kartach wspólnych najpierw Czarek, potem tata, potem dalej', async () => {
    // losuj, aż trafi się karta z turami
    for (let i = 0; i < 40; i++) {
      const dots = await page.evaluate(() => document.querySelectorAll('.turn .steps i').length);
      if (dots === 2) break;
      await page.click('[data-act=skip]'); await page.waitForTimeout(250);
      await press(page, 'A'); await page.waitForTimeout(700);
    }
    const t1 = await page.evaluate(() => document.querySelector('.turn .t1').textContent);
    assert(/Czarek/.test(t1), 'pierwsza tura: ' + t1);
    await press(page, 'A'); await page.waitForTimeout(300);
    const t2 = await page.evaluate(() => document.querySelector('.turn .t1').textContent);
    assert(/tata/.test(t2), 'druga tura: ' + t2);
    const lbl = await page.evaluate(() => document.querySelector('[data-act=main]').textContent);
    assert(/Następna|Zakończ/.test(lbl), 'przycisk po obu odpowiedziach: ' + lbl);
    return `${t1} → ${t2} → ${lbl.trim()}`;
  });

  await check('Lektor: przy braku polskiego głosu brak fałszywego przycisku', async () => {
    const r = await page.evaluate(() => ({ btn: !!document.querySelector('[data-act=read]'), chip: /Lektor niedostępny/.test(document.querySelector('.actions').textContent) }));
    assert(!r.btn && r.chip, JSON.stringify(r));
    return 'pokazano „Lektor niedostępny”';
  });

  await check('Pad: B otwiera pauzę, B zamyka (gra trwa)', async () => {
    await press(page, 'B'); await page.waitForTimeout(250);
    assert(await page.evaluate(() => document.getElementById('modal').classList.contains('open')), 'brak pauzy');
    await page.screenshot({ path: path.join(OUT, '1920-pause.png') });
    await press(page, 'B'); await page.waitForTimeout(250);
    assert(!(await page.evaluate(() => document.getElementById('modal').classList.contains('open'))), 'pauza się nie zamknęła');
    assert(/play/.test(await screenName(page)));
  });

  await check('Sesja krótka (5 kart) kończy się podsumowaniem i odznakami', async () => {
    let guard = 0;
    while (/play/.test(await screenName(page)) && guard++ < 40) {
      const flipped = await page.evaluate(() => document.querySelector('.card').classList.contains('flipped'));
      await press(page, 'A'); await page.waitForTimeout(flipped ? 350 : 800);
    }
    assert(/summary/.test(await screenName(page)), 'brak podsumowania');
    const st = await page.evaluate(() => ({ played: TS_APP.state.stats.cardsPlayed, badges: Object.keys(TS_APP.state.badges) }));
    assert(st.played >= 5, 'zagrane: ' + st.played);
    assert(st.badges.includes('first_adventure'), 'brak odznaki pierwszej przygody');
    await page.screenshot({ path: path.join(OUT, '1920-summary.png') });
    return `zagrane ${st.played}, odznaki: ${st.badges.join(', ')}`;
  });

  await check('Tryb „Wybierz krainę”: karty tylko z wybranej krainy', async () => {
    await page.evaluate(() => TS_APP.go('map'));
    await page.click('[data-land=bohaterowie]');
    await page.click('[data-len=endless]');
    await page.click('[data-act=play]');
    const lands = new Set();
    for (let i = 0; i < 12; i++) {
      lands.add(await page.evaluate(() => TS_APP.state.session && document.querySelector('.landname').textContent));
      await page.click('[data-act=reroll]'); await page.waitForTimeout(120);
    }
    assert(lands.size === 1 && lands.has('Świat Bohaterów'), [...lands].join());
    return '12 losowań – tylko Świat Bohaterów';
  });

  await check('Ponowne losowanie i pominięcie nie powtarzają karty natychmiast', async () => {
    let prev = await page.evaluate(() => TS_APP.state.session.current), repeats = 0;
    for (let i = 0; i < 25; i++) {
      await page.click('[data-act=reroll]'); await page.waitForTimeout(80);
      const cur = await page.evaluate(() => TS_APP.state.session.current);
      if (cur === prev) repeats++; prev = cur;
    }
    assert(repeats === 0, 'powtórki: ' + repeats);
  });

  /* ---------- Tryb losowy z lektorem (osobny kontekst z testowym głosem) ---------- */
  await check('Lektor z polskim głosem: X czyta kartę, ponownie X zatrzymuje', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await c2.addInitScript(FAKE_PAD); await c2.addInitScript(FAKE_VOICE);
    const p2 = await c2.newPage();
    await p2.goto(BASE + 'index.html'); await p2.waitForFunction(() => window.__TS_READY);
    await p2.evaluate(() => window.__pad.connect()); await p2.waitForTimeout(200);
    await press(p2, 'A'); await p2.waitForTimeout(300);   // Losowa przygoda → modal długości
    await press(p2, 'A'); await p2.waitForTimeout(800);   // wybór długości
    await press(p2, 'A'); await p2.waitForTimeout(900);   // odkryj
    await press(p2, 'X'); await p2.waitForTimeout(100);
    const spoken = await p2.evaluate(() => window.__spoken.slice());
    const txt = await p2.evaluate(() => document.querySelector('.card-text').textContent);
    assert(spoken.length === 1 && spoken[0].indexOf(txt) >= 0, 'odczytano: ' + spoken[0]);
    const lbl = await p2.evaluate(() => document.querySelector('[data-act=read]').textContent);
    assert(/Zatrzymaj/.test(lbl), 'etykieta: ' + lbl);
    await p2.screenshot({ path: path.join(OUT, '1280-card-front.png') });
    await c2.close();
    return 'odczytano: „' + spoken[0].slice(0, 50) + '…”';
  });

  /* ---------- Księga wspomnień ---------- */
  await check('Księga: zapis wspomnienia z karty (Y), lista, filtr, podgląd, edycja', async () => {
    await page.evaluate(() => TS_APP.go('play'));
    if (!(await page.evaluate(() => document.querySelector('.card').classList.contains('flipped')))) { await press(page, 'A'); await page.waitForTimeout(800); }
    await press(page, 'Y'); await page.waitForTimeout(300);
    assert(/memoedit/.test(await screenName(page)), 'brak edytora');
    await page.fill('#f-k', 'Odpowiedź Czarka – dinozaur!');
    await page.fill('#f-d', 'Odpowiedź taty – rakieta.');
    await page.fill('#f-n', 'Śmialiśmy się bardzo.');
    await page.setInputFiles('#f-file', { name: 'zdj.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(__dirname, '..', 'img', 'icon-512.png')) });
    await page.waitForTimeout(800);
    assert(await page.evaluate(() => !!document.querySelector('.photo-slot img')), 'brak podglądu zdjęcia');
    await page.click('[data-act=save]'); await page.waitForTimeout(500);
    assert(/play/.test(await screenName(page)), 'nie wrócono do gry');
    await page.evaluate(() => TS_APP.go('memories')); await page.waitForTimeout(300);
    const n = await page.evaluate(() => document.querySelectorAll('.mlist .tile').length);
    assert(n === 1, 'wpisów: ' + n);
    await page.click('[data-filter=photo]'); await page.waitForTimeout(150);
    assert(await page.evaluate(() => document.querySelectorAll('.mlist .tile').length) === 1, 'filtr zdjęć');
    await page.click('[data-filter=serca]'); await page.waitForTimeout(150);
    await page.click('[data-filter=all]'); await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT, '1920-memories.png') });
    await page.click('.mlist .tile'); await page.waitForTimeout(600);
    const txt = await page.evaluate(() => document.querySelector('.detail').textContent);
    assert(/dinozaur/.test(txt) && /rakieta/.test(txt), 'podgląd');
    assert(await page.evaluate(() => !!document.querySelector('.photo-box img')), 'zdjęcie w podglądzie');
    await page.screenshot({ path: path.join(OUT, '1920-memory-view.png') });
    await page.click('[data-act=edit]'); await page.waitForTimeout(300);
    await page.fill('#f-c', 'Podpis testowy'); await page.click('[data-act=save]'); await page.waitForTimeout(400);
    const cap = await page.evaluate(() => TS_APP.state.memories[0].caption);
    assert(cap === 'Podpis testowy', 'edycja: ' + cap);
    return '1 wpis ze zdjęciem, edycja OK';
  });

  /* ---------- Eksport / import ---------- */
  let exportPath = null;
  await check('Eksport kopii zapasowej (JSON ze zdjęciem)', async () => {
    await page.evaluate(() => TS_APP.go('settings')); await page.waitForTimeout(300);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=export]')]);
    exportPath = path.join(OUT, 'kopia-test.json');
    await dl.saveAs(exportPath);
    const data = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
    assert(data.app === 'tatasyn' && data.format === 1 && data.memories.length === 1, 'struktura');
    assert(/^data:image\/jpeg;base64,/.test(data.memories[0].photo), 'brak zdjęcia w kopii');
    return `${(fs.statSync(exportPath).size / 1024).toFixed(0)} KB`;
  });

  await check('Usunięcie wspomnienia i przywrócenie z importu', async () => {
    await page.evaluate(() => TS_APP.go('memories')); await page.waitForTimeout(200);
    await page.click('.mlist .tile'); await page.waitForTimeout(300);
    await page.click('[data-act=del]'); await page.waitForTimeout(200);
    await page.click('#modal [data-mi="0"]'); await page.waitForTimeout(400);
    assert(await page.evaluate(() => TS_APP.state.memories.length) === 0, 'nie usunięto');
    await page.evaluate(() => TS_APP.go('settings')); await page.waitForTimeout(300);
    await page.setInputFiles('#s-file', exportPath); await page.waitForTimeout(400);
    await page.click('#modal [data-mi="0"]'); await page.waitForTimeout(800);
    const m = await page.evaluate(() => TS_APP.state.memories);
    assert(m.length === 1 && m[0].hasPhoto && /dinozaur/.test(m[0].answerKid), 'import: ' + JSON.stringify(m).slice(0, 200));
    return 'przywrócono 1 wpis ze zdjęciem';
  });

  await check('Import odrzuca błędny plik', async () => {
    const bad = path.join(OUT, 'zly.json'); fs.writeFileSync(bad, '{"app":"cos-innego"}');
    await page.setInputFiles('#s-file', bad); await page.waitForTimeout(400);
    const t = await page.evaluate(() => document.querySelector('#modal h3') && document.querySelector('#modal h3').textContent);
    assert(/Nie można/.test(t || ''), 'tytuł: ' + t);
    await press(page, 'B');
  });

  /* ---------- Własne karty ---------- */
  await check('Własne karty: tworzenie, edycja, obecność w grze, usuwanie', async () => {
    await page.evaluate(() => TS_APP.go('custom')); await page.waitForTimeout(200);
    await page.click('[data-act=new]'); await page.waitForTimeout(200);
    await page.fill('#c-t', 'Karta testowa');
    await page.fill('#c-q', 'Jaki jest najlepszy smak lodów według {S}?');
    await page.fill('#c-e', 'Dodatkowa część');
    await page.fill('#c-i', 'Instrukcja testowa');
    await page.click('[data-cland=akademia]'); await page.click('[data-ctype=D]');
    await page.click('[data-act=save]'); await page.waitForTimeout(400);
    const c = await page.evaluate(() => TS_APP.state.custom[0]);
    assert(c && c.land === 'akademia' && c.type === 'D', JSON.stringify(c));
    const inPool = await page.evaluate(id => TS_ENGINE.sessionPool(TS_CARDS.concat(TS_APP.state.custom), { mode: 'lands', lands: ['akademia'] }).some(x => x.id === id), c.id);
    assert(inPool, 'brak w puli trybu krain');
    const inRandom = await page.evaluate(id => TS_ENGINE.sessionPool(TS_CARDS.concat(TS_APP.state.custom), { mode: 'random' }).some(x => x.id === id), c.id);
    assert(inRandom, 'brak w puli losowej');
    // pokaż kartę w grze
    await page.evaluate(id => { const s = TS_ENGINE.createSession({ mode: 'lands', lands: ['akademia'], lengthId: 'endless' }); s.newBadges = []; s.current = id; s.seen = [id]; TS_APP.state.session = s; TS_APP.go('play'); }, c.id);
    await page.waitForTimeout(300); await press(page, 'A'); await page.waitForTimeout(900);
    const shown = await page.evaluate(() => document.querySelector('.card-text').textContent + '|' + document.querySelector('.card-instr').textContent);
    assert(/Czarek/.test(shown) && /Instrukcja/.test(shown), shown);
    await page.screenshot({ path: path.join(OUT, '1920-custom-card.png') });
    await page.evaluate(() => TS_APP.go('custom')); await page.waitForTimeout(200);
    await page.click('[data-act=edit]'); await page.waitForTimeout(200);
    await page.fill('#c-t', 'Karta po edycji'); await page.click('[data-act=save]'); await page.waitForTimeout(300);
    assert(await page.evaluate(() => TS_APP.state.custom[0].title) === 'Karta po edycji', 'edycja');
    await page.click('[data-act=edit]'); await page.waitForTimeout(200);
    await page.click('[data-act=del]'); await page.waitForTimeout(200); await page.click('#modal [data-mi="0"]'); await page.waitForTimeout(300);
    assert(await page.evaluate(() => TS_APP.state.custom.length) === 0, 'usuwanie');
    return 'pełny cykl OK';
  });

  /* ---------- Karta dnia ---------- */
  await check('Karta dnia: jedna dziennie, złota ramka, zapisana data lokalna', async () => {
    await page.evaluate(() => TS_APP.go('home')); await page.waitForTimeout(200);
    await page.click('[data-act=daily]'); await page.waitForTimeout(400);
    assert(await page.evaluate(() => document.querySelector('.card').classList.contains('golden')), 'brak złotej karty');
    await press(page, 'A'); await page.waitForTimeout(900);
    let guard = 0;
    while (/play/.test(await screenName(page)) && guard++ < 5) { await press(page, 'A'); await page.waitForTimeout(400); }
    const ok = await page.evaluate(() => !!TS_APP.state.stats.dailyDays[TS_ENGINE.localDateKey()]);
    assert(ok, 'brak zapisu dnia');
    assert(/odkryta/.test(await page.evaluate(() => document.querySelector('[data-act=daily]').textContent)), 'brak oznaczenia na ekranie głównym');
  });

  /* ---------- Trwałość ---------- */
  await check('Zapis postępów i kontynuacja po przeładowaniu strony', async () => {
    await page.evaluate(() => TS_APP.go('map'));
    await page.click('[data-land=smiech]'); await page.click('[data-len=long]'); await page.click('[data-act=play]');
    await page.waitForTimeout(300); await press(page, 'A'); await page.waitForTimeout(800);
    const before = await page.evaluate(() => ({ stats: TS_APP.state.stats.cardsPlayed, cur: TS_APP.state.session.current }));
    await page.reload(); await page.waitForFunction(() => window.__TS_READY);
    const after = await page.evaluate(() => ({ stats: TS_APP.state.stats.cardsPlayed, cur: TS_APP.state.session && TS_APP.state.session.current, cont: !!document.querySelector('[data-act=continue]'), mem: TS_APP.state.memories.length }));
    assert(after.stats === before.stats && after.cur === before.cur && after.cont && after.mem === 1, JSON.stringify({ before, after }));
    await page.evaluate(() => window.__pad.connect());
    await press(page, 'A'); await page.waitForTimeout(400);
    assert(/play/.test(await screenName(page)), 'Kontynuuj nie działa');
    assert(await page.evaluate(() => document.querySelector('.card').classList.contains('flipped')), 'nie odtworzono stanu karty');
    return `statystyki ${after.stats} kart, sesja odtworzona`;
  });

  /* ---------- Nawigacja – osiągalność wszystkich elementów padem ---------- */
  await check('Nawigacja: każdy przycisk na każdym ekranie osiągalny krzyżakiem', async () => {
    const screens = ['home', 'map', 'play', 'memories', 'custom', 'customEdit', 'badges', 'settings', 'help', 'memoEdit'];
    const report = [];
    for (const s of screens) {
      await page.evaluate(n => TS_APP.go(n, n === 'customEdit' || n === 'memoEdit' ? { returnTo: 'home' } : {}), s);
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const all = Array.from(document.querySelectorAll('#app .nav')).filter(el => { const b = el.getBoundingClientRect(); return !el.disabled && b.width > 1 && b.height > 1 && getComputedStyle(el).visibility !== 'hidden'; });
        const seen = new Set(); const queue = [TS_INPUT.current()];
        if (!queue[0]) return { total: all.length, reached: 0 };
        seen.add(queue[0]);
        while (queue.length) {
          const el = queue.shift();
          for (const d of ['up', 'down', 'left', 'right']) {
            TS_INPUT.focus(el, { scroll: true }); TS_INPUT.move(d);
            const n = TS_INPUT.current();
            if (n && !seen.has(n)) { seen.add(n); queue.push(n); }
          }
        }
        const missing = all.filter(el => !seen.has(el)).map(el => (el.textContent || el.id || el.className).trim().slice(0, 30));
        return { total: all.length, reached: all.filter(el => seen.has(el)).length, missing };
      });
      report.push(`${s}: ${r.reached}/${r.total}`);
      assert(r.reached === r.total, `${s}: nieosiągalne: ${JSON.stringify(r.missing)}`);
    }
    return report.join(', ');
  });

  await check('Fokus ustawiany po zmianie ekranu', async () => {
    for (const s of ['home', 'map', 'memories', 'settings', 'badges', 'help', 'custom']) {
      await page.evaluate(n => TS_APP.go(n), s); await page.waitForTimeout(120);
      assert(await page.evaluate(() => !!document.querySelector('#app .focused')), 'brak fokusu na ' + s);
    }
  });

  /* ---------- Odznaki/ustawienia zrzuty ---------- */
  await page.evaluate(() => TS_APP.go('badges')); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '1920-badges.png') });
  await page.evaluate(() => TS_APP.go('settings')); await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, '1920-settings.png') });

  /* ---------- Offline ---------- */
  await check('Offline: gra startuje bez sieci po zapisaniu cache (Service Worker)', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); await page.waitForFunction(() => window.__TS_READY);
    const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
    assert(controlled, 'strona nie jest kontrolowana przez SW');
    const t0 = Date.now();
    await page.reload(); await page.waitForFunction(() => window.__TS_READY);
    perf.warmStartMs = Date.now() - t0;
    await ctx.setOffline(true);
    const t1 = Date.now();
    await page.reload(); await page.waitForFunction(() => window.__TS_READY, null, { timeout: 15000 });
    perf.offlineStartMs = Date.now() - t1;
    const ok = await page.evaluate(() => TS_CARDS.length === 500 && !!document.querySelector('.logo'));
    await page.evaluate(() => TS_APP.go('settings')); await page.waitForTimeout(600);
    const status = await page.evaluate(() => document.querySelector('.offline-info').textContent);
    // zagraj kartę offline
    await page.evaluate(() => TS_APP.go('map')); await page.click('[data-land=druzyna]'); await page.click('[data-act=play]');
    await page.waitForTimeout(300); await page.click('[data-act=flip]'); await page.waitForTimeout(800);
    const txt = await page.evaluate(() => document.querySelector('.card-text').textContent);
    await ctx.setOffline(false);
    assert(ok && txt.length > 5, 'offline nie działa');
    return `start offline ${perf.offlineStartMs} ms; status: ${status.trim()}`;
  });

  /* ---------- Wydajność ---------- */
  await check('Wydajność: płynność animacji (FPS) i reakcja interfejsu', async () => {
    const cdp = await ctx.newCDPSession(page);
    async function fps(ms) {
      return page.evaluate(ms => new Promise(res => { const t = []; const s = performance.now(); (function f(n) { t.push(n); if (n - s < ms) requestAnimationFrame(f); else { const d = []; for (let i = 1; i < t.length; i++) d.push(t[i] - t[i - 1]); d.sort((a, b) => a - b); res({ fps: Math.round((t.length - 1) / ((t[t.length - 1] - t[0]) / 1000)), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), max: +d[d.length - 1].toFixed(1) }); } })(performance.now()); }), ms);
    }
    perf.fps = {};
    perf.autoPerf = await page.evaluate(() => ({ measuredFps: window.__TS_FPS, switchedToReduced: TS_APP.state.settings.reduced }));
    await page.evaluate(() => { TS_APP.state.settings.reduced = false; TS_APP.state.settings.particles = true; });
    for (const rate of [1, 4]) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      await page.evaluate(() => { document.body.classList.remove('reduced', 'no-particles'); TS_APP.go('home'); }); await page.waitForTimeout(400);
      perf.fps['home_cpu' + rate] = await fps(3000);
      await page.evaluate(() => TS_APP.go('map')); await page.waitForTimeout(400);
      perf.fps['map_cpu' + rate] = await fps(2500);
      await page.evaluate(() => { const s = TS_ENGINE.createSession({ mode: 'random', lengthId: 'endless' }); s.newBadges = []; TS_APP.state.session = s; TS_APP.go('play'); });
      await page.waitForTimeout(800);
      const p = fps(1200); await page.click('[data-act=flip]'); perf.fps['flip_cpu' + rate] = await p;
      // czas reakcji: od naciśnięcia do zmiany ekranu
      const lat = [];
      for (let i = 0; i < 5; i++) {
        await page.evaluate(() => TS_APP.go('home')); await page.waitForTimeout(150);
        const ms = await page.evaluate(() => new Promise(res => { const t0 = performance.now(); document.querySelector('[data-act=badges]').click(); requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - t0))); }));
        lat.push(ms);
      }
      perf['uiLatencyMs_cpu' + rate] = Math.round(lat.reduce((a, b) => a + b, 0) / lat.length);
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.evaluate(() => { document.body.classList.add('reduced', 'no-particles'); TS_APP.go('home'); }); await page.waitForTimeout(400);
    perf.fps.home_reduced_cpu1 = await fps(2500);
    await page.evaluate(() => TS_APP.go('map')); await page.waitForTimeout(400);
    perf.fps.map_reduced_cpu1 = await fps(2500);
    await page.evaluate(() => { const s = TS_ENGINE.createSession({ mode: 'random', lengthId: 'endless' }); s.newBadges = []; TS_APP.state.session = s; TS_APP.go('play'); });
    await page.waitForTimeout(800);
    { const p = fps(1200); await page.click('[data-act=flip]'); perf.fps.flip_reduced_cpu1 = await p; }
    await page.evaluate(() => { document.body.classList.remove('reduced', 'no-particles'); });
    perf.renderer = await page.evaluate(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl'); const d = gl && gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'nieznany'; });
    return JSON.stringify(perf.fps) + ` latencja: ${perf.uiLatencyMs_cpu1} ms (CPU×1), ${perf.uiLatencyMs_cpu4} ms (CPU×4)`;
  });

  await check('Wydajność: długa rozgrywka (200 kart) – pamięć i liczba węzłów DOM stabilne', async () => {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    await page.evaluate(() => { const s = TS_ENGINE.createSession({ mode: 'random', lengthId: 'endless' }); s.newBadges = []; TS_APP.state.session = s; TS_APP.go('play'); });
    await page.waitForTimeout(300);
    const m0 = await page.evaluate(() => ({ heap: performance.memory ? performance.memory.usedJSHeapSize : 0, nodes: document.getElementsByTagName('*').length }));
    const t0 = Date.now();
    for (let i = 0; i < 200; i++) {
      await page.evaluate(() => { document.querySelector('[data-act=flip]').click(); });
      await page.evaluate(() => { const m = document.querySelector('[data-act=main]'); m.click(); const m2 = document.querySelector('[data-act=main]'); if (m2) m2.click(); });
    }
    const dur = Date.now() - t0;
    await page.waitForTimeout(500);
    await cdp.send('HeapProfiler.collectGarbage');
    const m1 = await page.evaluate(() => ({ heap: performance.memory ? performance.memory.usedJSHeapSize : 0, nodes: document.getElementsByTagName('*').length, played: TS_APP.state.stats.cardsPlayed, toasts: document.querySelectorAll('.toast').length }));
    perf.longSession = { cards: 200, ms: dur, heapStartMB: +(m0.heap / 1048576).toFixed(1), heapEndMB: +(m1.heap / 1048576).toFixed(1), domStart: m0.nodes, domEnd: m1.nodes };
    assert(m1.heap < m0.heap * 1.6 + 3 * 1048576, 'możliwy wyciek pamięci: ' + JSON.stringify(perf.longSession));
    assert(m1.nodes < m0.nodes + 200, 'rośnie DOM: ' + JSON.stringify(perf.longSession));
    return JSON.stringify(perf.longSession);
  });

  /* ---------- Responsywność ---------- */
  const sizes = [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [390, 844]];
  for (const [w, h] of sizes) {
    await check(`Responsywność ${w}×${h}: brak poziomego przewijania, przyciski w kadrze`, async () => {
      await page.setViewportSize({ width: w, height: h });
      const issues = [];
      for (const s of ['home', 'map', 'play', 'settings', 'memories']) {
        await page.evaluate(n => {
          if (n === 'play') { const x = TS_ENGINE.createSession({ mode: 'random', lengthId: 'endless' }); x.newBadges = []; x.current = 'SER-001'; x.seen = ['SER-001']; x.flipped = true; TS_APP.state.session = x; }
          TS_APP.go(n);
        }, s);
        await page.waitForTimeout(500);
        const r = await page.evaluate(() => {
          const out = [];
          if (document.documentElement.scrollWidth > innerWidth + 2) out.push('poziomy scroll');
          const vis = Array.from(document.querySelectorAll('#app .btn.nav')).filter(b => !b.closest('.scroll'));
          for (const b of vis) { const r = b.getBoundingClientRect(); if (r.right > innerWidth + 2 || r.bottom > innerHeight + 2 || r.left < -2) out.push('poza ekranem: ' + b.textContent.trim().slice(0, 20)); }
          const fs = parseFloat(getComputedStyle(document.documentElement).fontSize);
          if (fs < 14) out.push('font ' + fs);
          const ct = document.querySelector('.card-text'); if (ct) { const c = ct.getBoundingClientRect(), body = ct.closest('.body').getBoundingClientRect(); if (c.bottom > body.bottom + 2) out.push('tekst karty ucięty'); }
          return out;
        });
        r.forEach(x => issues.push(`${s}: ${x}`));
        await page.screenshot({ path: path.join(OUT, `${w}x${h}-${s}.png`) });
      }
      assert(!issues.length, issues.join('; '));
    });
  }
  await page.setViewportSize({ width: 1920, height: 1080 });

  await check('Brak błędów JavaScript w całym przebiegu', async () => {
    const real = jsErrors.filter(e => !/net::ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e));
    assert(!real.length, real.join(' | '));
    return '0 błędów';
  });

  perf.memoryAfterLoadMB = await page.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);
  fs.writeFileSync(path.join(OUT, 'e2e-results.json'), JSON.stringify({ date: new Date().toISOString(), browser: browser.version(), results, perf }, null, 2));
  console.log(`\n${results.length - failures}/${results.length} testów zaliczonych`);
  console.log(JSON.stringify(perf, null, 2));
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
