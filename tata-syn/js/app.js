/* TATA & SYN – NASZA PRZYGODA · główna aplikacja */
(function () {
  'use strict';
  const { LANDS, TYPES, TYPE_CODES } = window.TS_META;
  const BUILTIN = window.TS_CARDS;
  const E = window.TS_ENGINE, ART = window.TS_ART, DB = window.TS_STORE, AU = window.TS_AUDIO, IN = window.TS_INPUT;
  const VERSION = '1.0.0';
  const LAND = {}; LANDS.forEach(l => { LAND[l.id] = l; });
  const TYPE_COLORS = { W: '#6a4fb8', T: '#1d5fa8', S: '#d9541e', D: '#0f8a8a', Z: '#2f8f3a', Y: '#b03aa8', N: '#d6336c', B: '#c2185b' };
  const DEFAULTS = { kidName: 'Czarek', first: 'kid', autoRead: false, voiceName: '', voiceVolume: 0.9, rate: 0.95, sfxVolume: 0.5,
    reduced: false, particles: true, glyphs: true, lastLength: 'short', perfAuto: true };
  const QUOTE = '„Nie liczy się to, ile czasu mamy. Liczy się to, co razem z nim zrobimy”.';

  const app = document.getElementById('app');
  const modalEl = document.getElementById('modal');
  const toastsEl = document.getElementById('toasts');

  const state = {
    settings: Object.assign({}, DEFAULTS), stats: E.emptyStats(), badges: {}, used: new Set(), recent: [],
    session: null, custom: [], memories: [], storageOk: true, updateReg: null
  };
  let screen = null, modal = null;

  /* ---------- Narzędzia ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kid = () => state.settings.kidName || 'synek';
  const P = t => E.personalize(t, kid());
  const g = (k, label) => `<span class="glyph ${k}">${label || k}</span>`;
  const allCards = () => BUILTIN.concat(state.custom);
  const cardById = id => allCards().find(c => c.id === id) || null;
  const fmtDate = iso => { try { return new Date(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return iso; } };
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const save = (k, v) => DB.set(k, v).catch(err => { state.storageOk = false; console.warn('Zapis nieudany', k, err); toast('⚠️', 'Nie udało się zapisać', 'Pamięć przeglądarki może być pełna. Zrób kopię zapasową w Ustawieniach.'); });
  const saveStats = () => save('stats', state.stats);
  const saveSession = () => save('session', state.session);

  function applySettings() {
    const s = state.settings;
    document.body.classList.toggle('reduced', !!s.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches);
    document.body.classList.toggle('no-particles', !s.particles);
    document.body.classList.toggle('no-glyphs', !s.glyphs);
    AU.configure({ voiceName: s.voiceName, voiceVolume: s.voiceVolume, rate: s.rate, sfxVolume: s.sfxVolume });
  }
  function setTheme(land) {
    const r = document.documentElement.style;
    r.setProperty('--land1', land ? land.c1 : '#ffd76a');
    r.setProperty('--land2', land ? land.c2 : '#8a5a00');
    r.setProperty('--glow', land ? land.glow : '#fff3c4');
  }

  /* ---------- Toasty, konfetti ---------- */
  function toast(icon, title, text, ms) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<div class="ti">${icon}</div><div><b>${esc(title)}</b>${esc(text || '')}</div>`;
    toastsEl.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, ms || 3800);
  }
  function confetti() {
    if (document.body.classList.contains('reduced')) return;
    const c = document.createElement('div'); c.className = 'confetti';
    const cols = ['#ffd76a', '#ff7a9c', '#5fe0a8', '#6cc8ff', '#a98bff', '#ff8a5a'];
    let h = '';
    for (let i = 0; i < 36; i++) h += `<i style="left:${(i * 2.8 + Math.random() * 3).toFixed(1)}%;background:${cols[i % cols.length]};animation-delay:${(Math.random() * 0.6).toFixed(2)}s;animation-duration:${(2 + Math.random() * 1.2).toFixed(2)}s"></i>`;
    c.innerHTML = h; document.body.appendChild(c);
    setTimeout(() => c.remove(), 3800);
  }

  /* ---------- Modal ---------- */
  function openModal(opts) {
    closeModal(true);
    modal = opts;
    const btns = (opts.buttons || []).map((b, i) => `<button class="btn nav ${b.cls || ''}" data-mi="${i}">${b.glyph ? g(b.glyph) : ''}${esc(b.label)}</button>`).join('');
    modalEl.innerHTML = `<div class="box" role="dialog" aria-modal="true"><h3>${esc(opts.title)}</h3><div class="scroll mbody">${opts.body || ''}</div><div class="row">${btns}</div></div>`;
    modalEl.classList.add('open');
    modalEl.querySelectorAll('[data-mi]').forEach(el => el.addEventListener('click', () => {
      const b = opts.buttons[+el.dataset.mi];
      if (b.keep) { b.fn && b.fn(el); return; }
      closeModal(); b.fn && b.fn();
    }));
    if (opts.mount) opts.mount(modalEl.querySelector('.box'));
    IN.focusFirst(opts.focus || '[data-mi="0"]');
  }
  function closeModal(silent) {
    if (!modal) return;
    const prevFocus = modal._prev;
    modal = null;
    modalEl.classList.remove('open'); modalEl.innerHTML = '';
    if (!silent) { if (prevFocus && document.contains(prevFocus)) IN.focus(prevFocus); else IN.focusFirst(); }
  }
  function confirmBox(title, text, yes, fn, opts) {
    const prev = IN.current();
    openModal({ title, body: `<p>${text}</p>`, _prev: prev, focus: '[data-mi="1"]',
      buttons: [{ label: yes, cls: (opts && opts.danger) ? 'danger' : 'primary', fn }, { label: 'Anuluj', glyph: 'B' }] });
    modal._prev = prev;
  }
  IN.setLayer(() => modal ? modalEl.querySelector('.box') : app);

  /* ---------- Ekrany ---------- */
  const SCREENS = {};
  function go(name, params) {
    AU.Speech.stop();
    closeModal(true);
    const def = SCREENS[name](params || {});
    screen = Object.assign({ name, params: params || {} }, def);
    app.innerHTML = `<div class="screen ${def.cls || ''}">${def.html}</div>`;
    setTheme(def.theme || null);
    IN.clear();
    if (def.mount) def.mount(app.firstElementChild);
    IN.focusFirst(def.focus);
  }
  app.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el || !screen || !screen.acts) return;
    const fn = screen.acts[el.dataset.act];
    if (fn) { AU.Sfx.select(); fn(el, ev); }
  });

  /* ---------- Ekran główny ---------- */
  SCREENS.home = () => {
    const daily = E.dailyCard(BUILTIN, E.localDateKey());
    const dailyDone = !!state.stats.dailyDays[E.localDateKey()];
    const cont = state.session && !state.session.finished && state.session.mode !== 'daily';
    return {
      cls: 'home',
      html: `
        <div class="logo"><h1>TATA <span class="amp">&amp;</span> SYN</h1><div class="sub">NASZA PRZYGODA</div><div class="ribbon"></div></div>
        <div class="home-menu">
          ${cont ? `<button class="btn primary big wide nav" data-act="continue">${g('A')}▶ KONTYNUUJ PRZYGODĘ</button>` : ''}
          <button class="btn ${cont ? '' : 'primary'} big nav" data-act="random" id="b-random"><span class="ico">🎲</span> LOSOWA PRZYGODA</button>
          <button class="btn big nav" data-act="map"><span class="ico">🗺️</span> WYBIERZ KRAINĘ</button>
          <button class="btn big wide nav" data-act="daily"><span class="ico">☀️</span> KARTA DNIA ${dailyDone ? '<small>✓ odkryta</small>' : '<small>– nowa!</small>'}</button>
        </div>
        <div class="home-row">
          <button class="btn nav" data-act="memories"><span class="ico">📖</span> Księga Wspomnień</button>
          <button class="btn nav" data-act="custom"><span class="ico">✏️</span> Własne Karty</button>
          <button class="btn nav" data-act="badges"><span class="ico">🏅</span> Odznaki</button>
          <button class="btn nav" data-act="settings"><span class="ico">⚙️</span> Ustawienia</button>
          <button class="btn nav" data-act="help"><span class="ico">🎮</span> Sterowanie</button>
        </div>
        <div class="quote">${QUOTE}</div>`,
      focus: cont ? '[data-act=continue]' : '#b-random',
      acts: {
        continue: () => go('play'),
        random: () => chooseLength(len => startSession({ mode: 'random', lengthId: len })),
        map: () => go('map'),
        daily: () => startDaily(daily),
        memories: () => go('memories'), custom: () => go('custom'), badges: () => go('badges'),
        settings: () => go('settings'), help: () => { state.helpReturn = 'home'; go('help'); }
      },
      back: () => { }
    };
  };

  function chooseLength(cb) {
    const prev = IN.current();
    const order = ['short', 'long', 'random', 'endless'];
    openModal({
      title: 'Jak długa ma być przygoda?',
      body: `<p>Nie ma limitu czasu na odpowiedzi. Przygodę można zakończyć w każdej chwili.</p>`,
      buttons: order.map(id => ({ label: `${E.LENGTHS[id].name} · ${E.LENGTHS[id].desc}`, cls: id === state.settings.lastLength ? 'primary' : '', fn: () => { state.settings.lastLength = id; save('settings', state.settings); cb(id); } })),
      focus: `[data-mi="${order.indexOf(state.settings.lastLength)}"]`
    });
    modal._prev = prev;
    modalEl.querySelector('.row').style.justifyContent = 'center';
  }

  /* ---------- Mapa świata ---------- */
  SCREENS.map = () => {
    const sel = new Set();
    let lengthId = state.settings.lastLength;
    const progress = landProgress();
    const order = LANDS.map(l => l.id);
    const path = LANDS.map((l, i) => (i ? 'L' : 'M') + l.x * 10 + ' ' + l.y * 10).join(' ') + 'Z';
    const lands = LANDS.map(l => {
      const p = progress[l.id];
      return `<button class="land-btn nav" data-act="toggle" data-land="${l.id}" style="left:${l.x}%;top:${l.y}%;--c1:${l.c1}" aria-pressed="false">
        <span class="check">✓</span>${ART.emblem(l)}
        <div class="lname">${esc(l.name)}</div>
        <div class="lmeta">${p.total} kart · odkryte ${p.played}</div>
        <div class="bar"><i style="width:${Math.round(p.played / p.total * 100)}%"></i></div></button>`;
    }).join('');
    function syncBar(root) {
      root.querySelectorAll('[data-len]').forEach(b => b.classList.toggle('on', b.dataset.len === lengthId));
      const n = sel.size;
      root.querySelector('[data-act=play]').innerHTML = `${g('Y')}▶ Graj${n ? ` (${n} ${n === 1 ? 'kraina' : n < 5 ? 'krainy' : 'krain'})` : ''}`;
      root.querySelector('[data-act=all]').textContent = sel.size === LANDS.length ? 'Odznacz wszystkie' : 'Zaznacz wszystkie';
    }
    function info(l) {
      const el = app.querySelector('.map-info');
      if (!el) return;
      if (!l) { el.innerHTML = '<b>Wybierz krainy</b>Naciśnij A, aby zaznaczyć jedną lub kilka krain.'; return; }
      const p = progress[l.id];
      el.innerHTML = `<b>${esc(l.name)}</b>${esc(l.desc)}<br>Odkryte: ${p.played} z ${p.total}`;
      setTheme(l);
    }
    let unsub = null;
    return {
      cls: 'mapscreen',
      html: `<div class="topbar"><button class="btn small ghost nav" data-act="back">${g('B')}Wróć</button><h2>Mapa Krain</h2><div class="spacer"></div>
          <span class="padhint"><span>${g('LB')}${g('RB')} zmiana krainy</span><span>${g('A')} zaznacz</span></span></div>
        <div class="map-wrap"><svg class="map-paths" viewBox="0 0 1000 1000" preserveAspectRatio="none"><path d="${path}" fill="none" stroke="rgba(255,235,180,.45)" stroke-width="4" stroke-dasharray="4 14" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
          <div class="map-info"></div>${lands}</div>
        <div class="bottombar"><span class="label">Długość:</span><div class="seg">${['short', 'long', 'random', 'endless'].map(id => `<button class="btn nav" data-act="len" data-len="${id}">${E.LENGTHS[id].name}</button>`).join('')}</div>
          <button class="btn nav" data-act="all">Zaznacz wszystkie</button>
          <button class="btn primary nav" data-act="play">Graj</button></div>`,
      focus: '[data-land]',
      mount: root => {
        syncBar(root); info(null);
        const h = el => { if (screen && screen.name === 'map') info(el && el.dataset.land ? LAND[el.dataset.land] : null); };
        IN.onFocus(h);
      },
      acts: {
        back: () => go('home'),
        toggle: el => {
          const id = el.dataset.land;
          if (sel.has(id)) sel.delete(id); else sel.add(id);
          el.classList.toggle('sel', sel.has(id)); el.setAttribute('aria-pressed', sel.has(id));
          syncBar(app);
        },
        len: el => { lengthId = el.dataset.len; syncBar(app); },
        all: () => {
          const on = sel.size !== LANDS.length;
          LANDS.forEach(l => on ? sel.add(l.id) : sel.delete(l.id));
          app.querySelectorAll('[data-land]').forEach(b => b.classList.toggle('sel', on));
          syncBar(app);
        },
        play: () => {
          if (!sel.size) { AU.Sfx.error(); toast('🗺️', 'Najpierw wybierz krainę', 'Zaznacz przyciskiem A jedną lub więcej krain.'); IN.focusFirst('[data-land]'); return; }
          state.settings.lastLength = lengthId; save('settings', state.settings);
          startSession({ mode: 'lands', lands: order.filter(id => sel.has(id)), lengthId });
        }
      },
      onAction: a => {
        if (a === 'lb' || a === 'rb') {
          const btns = Array.from(app.querySelectorAll('[data-land]'));
          const cur = btns.indexOf(IN.current());
          const n = cur < 0 ? 0 : (cur + (a === 'rb' ? 1 : btns.length - 1)) % btns.length;
          IN.focus(btns[n], { sound: true }); return true;
        }
        if (a === 'y') { screen.acts.play(); return true; }
        return false;
      },
      back: () => go('home')
    };
  };

  function landProgress() {
    const out = {};
    LANDS.forEach(l => { out[l.id] = { total: 0, played: 0 }; });
    allCards().forEach(c => { const o = out[c.land]; if (!o) return; o.total++; if (state.stats.unique[c.id]) o.played++; });
    return out;
  }

  /* ---------- Sesja ---------- */
  function startSession(opts) {
    state.session = E.createSession(opts);
    state.session.newBadges = [];
    drawNext();
    go('play');
  }
  function startDaily(card) {
    const done = !!state.stats.dailyDays[E.localDateKey()];
    const keep = state.session && !state.session.finished && state.session.mode !== 'daily' ? state.session : null;
    state.dailyReturn = keep;
    state.session = E.createSession({ mode: 'daily', target: 1 });
    state.session.newBadges = [];
    state.session.current = card.id; state.session.seen = [card.id]; state.session.dailyRepeat = done;
    go('play');
  }
  function drawNext(excludeCurrent) {
    const s = state.session;
    const pool = E.sessionPool(allCards(), s);
    const types = s.seen.map(id => (cardById(id) || {}).type);
    const last = cardById(s.seen[s.seen.length - 1]);
    const res = E.pickNext(pool, {
      usedIds: state.used, recent: state.recent, sessionSeen: new Set(s.seen),
      lastType: types[types.length - 1], prevType: types[types.length - 2], lastLand: last && last.land,
      exclude: excludeCurrent ? s.current : null
    });
    if (!res || !res.card) return;
    if (res.cycleReset) { pool.forEach(c => state.used.delete(c.id)); save('used', Array.from(state.used)); }
    s.current = res.card.id; s.seen.push(res.card.id); s.step = 0; s.flipped = false;
    saveSession();
  }
  function completeCard() {
    const s = state.session, c = cardById(s.current);
    if (c) {
      const daily = s.mode === 'daily';
      if (!(daily && s.dailyRepeat)) {
        E.recordCard(state.stats, c);
        s.stars++;
      }
      if (daily) state.stats.dailyDays[E.localDateKey()] = 1;
      s.played++;
      state.used.add(c.id); state.recent.push(c.id); if (state.recent.length > 60) state.recent = state.recent.slice(-60);
      save('used', Array.from(state.used)); save('recent', state.recent); saveStats();
      checkBadges();
    }
    if (s.mode === 'daily') { finishDaily(); return; }
    if (E.sessionDone(s)) { finishSession(); return; }
    drawNext(); AU.Sfx.next(); go('play');
  }
  function finishDaily() {
    const s = state.session;
    const repeat = s.dailyRepeat;
    state.session = state.dailyReturn || null; state.dailyReturn = null;
    saveSession();
    if (!repeat) { toast('☀️', 'Karta dnia odkryta!', 'Jutro czeka nowa.'); confetti(); }
    go('home');
  }
  function finishSession() {
    const s = state.session;
    s.finished = true;
    if (s.played > 0) state.stats.sessions++;
    state.stats.longestSession = Math.max(state.stats.longestSession || 0, s.played);
    saveStats(); checkBadges();
    const summary = { played: s.played, stars: s.stars, badges: s.newBadges || [], mode: s.mode, lands: s.lands, lengthId: s.lengthId };
    state.session = null; saveSession();
    go('summary', summary);
  }
  function checkBadges() {
    const fresh = E.evaluateBadges(state.stats, state.badges);
    if (!fresh.length) return;
    fresh.forEach((b, i) => {
      state.badges[b.id] = new Date().toISOString();
      if (state.session && state.session.newBadges) state.session.newBadges.push(b.id);
      setTimeout(() => { toast(b.icon, 'Nowa odznaka!', b.name, 4500); AU.Sfx.badge(); }, i * 700);
    });
    confetti();
    save('badges', state.badges);
  }

  /* ---------- Ekran gry ---------- */
  function whoIcon(who) {
    if (who === 'kid') return ART.typeIcon('kid');
    if (who === 'dad') return ART.typeIcon('dad');
    return ART.typeIcon('two');
  }
  SCREENS.play = () => {
    const s = state.session;
    if (!s) return SCREENS.home();
    if (!s.current) drawNext();
    const c = cardById(s.current);
    if (!c) { drawNext(); return SCREENS.play(); }
    const land = LAND[c.land] || LANDS[7];
    const type = TYPES[c.type] || TYPES.W;
    const golden = s.mode === 'daily';
    const seq = E.turnSequence(c.type, type.who, state.settings.first, s.seen.length);
    const isMemory = c.land === 'wspomnienia';
    const text = P(c.text);
    const counter = s.mode === 'daily' ? 'Karta dnia' : s.target ? `Karta ${Math.min(s.played + 1, s.target)} z ${s.target}` : `Karta ${s.played + 1}`;

    function turnHtml() {
      const who = seq[Math.min(s.step, seq.length - 1)];
      const last = s.step >= seq.length - 1;
      const t1 = who === 'kid' ? `Teraz odpowiada ${esc(kid())}` : who === 'dad' ? 'Teraz odpowiada tata' : 'Razem!';
      const t2 = c.type === 'D' && last && seq.length > 1 ? 'Na koniec porównajcie odpowiedzi!' : esc(type.hint.replace('synek', kid()));
      const dots = seq.length > 1 ? `<div class="steps">${seq.map((_, i) => `<i class="${i <= s.step ? 'on' : ''}"></i>`).join('')}</div>` : '';
      return `<div class="who" style="color:${TYPE_COLORS[c.type]}">${whoIcon(who)}</div><div><div class="t1">${t1}</div><div class="t2">${t2}</div></div>${dots}`;
    }
    function mainLabel() {
      if (s.step < seq.length - 1) {
        const nx = seq[s.step + 1];
        return `Gotowe – teraz ${nx === 'kid' ? esc(kid()) : 'tata'} ▶`;
      }
      if (s.mode === 'daily') return 'Gotowe ✓';
      if (s.target && s.played + 1 >= s.target) return 'Zakończ przygodę ★';
      return 'Następna karta ▶';
    }
    function actionsHtml() {
      if (!s.flipped) {
        return `<button class="btn primary nav" data-act="flip">${g('A')}Odkryj kartę</button>` +
          (s.mode === 'daily' ? '' : `<button class="btn nav" data-act="reroll">🔄 Inna karta</button>`);
      }
      const speech = AU.Speech.available()
        ? `<button class="btn nav" data-act="read">${g('X')}${AU.Speech.isSpeaking() ? '⏹ Zatrzymaj' : '🔊 Przeczytaj'}</button>`
        : `<span class="chip" title="Brak polskiego głosu">🔇 Lektor niedostępny</span>`;
      return `<button class="btn primary nav" data-act="main">${g('A')}${mainLabel()}</button>` + speech +
        `<button class="btn nav" data-act="memo">${g('Y')}📖 Zapisz wspomnienie</button>` +
        (s.mode === 'daily' ? '' : `<button class="btn nav" data-act="skip">${isMemory ? '🤔 Nie pamiętam – inne pytanie' : '⏭ Pomiń'}</button>`);
    }
    function refresh(focusSel) {
      const a = app.querySelector('.actions'); if (a) a.innerHTML = actionsHtml();
      const t = app.querySelector('.turn'); if (t) { t.innerHTML = turnHtml(); t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump'); }
      IN.focusFirst(focusSel || '[data-act=main]');
    }
    function readCard() {
      if (AU.Speech.isSpeaking()) { AU.Speech.stop(); return; }
      AU.Speech.speak(P((c.title ? c.title + '. ' : '') + c.text + (c.extra ? ' ' + c.extra : '') + (c.instruction ? ' ' + c.instruction : '')));
    }
    let off = null;
    return {
      cls: 'play', theme: golden ? { c1: '#ffd76a', c2: '#8a5a00', glow: '#fff3c4' } : land,
      html: `<div class="topbar">
          <span class="chip"><span class="dot"></span>${esc(golden ? '☀️ Karta dnia' : land.name)}</span>
          ${golden ? '' : `<span class="chip">${counter}</span>`}<span class="chip">⭐ ${state.stats.stars}</span>
          <div class="spacer"></div>
          <button class="btn small ghost nav" data-act="pause">${g('B')}Pauza</button></div>
        <div class="stage"><div class="card ${s.flipped ? 'flipped' : 'enter'} ${golden ? 'golden' : ''}" style="--tc:${TYPE_COLORS[c.type]}">
          <div class="face back">${ART.cardBack(land, golden)}<div class="tap">${g('A')} Odkryj kartę</div></div>
          <div class="face front">
            <div class="art">${ART.cardPanel(land, golden)}<div class="landname">${esc(land.name)}</div></div>
            <div class="body">
              <div class="type-badge" style="--tc:${TYPE_COLORS[c.type]}">${ART.typeIcon(type.icon)}${esc(type.name)}</div>
              <div class="qa"><div class="card-title">${esc(P(c.title))}</div>
              <div class="card-text ${text.length > 75 ? 'long' : ''}">${esc(text)}</div>
              ${c.extra ? `<div class="card-extra">${esc(P(c.extra))}</div>` : ''}
              ${c.instruction ? `<div class="card-instr">👉 ${esc(P(c.instruction))}</div>` : ''}
              ${golden && s.dailyRepeat ? '<div class="card-extra">Dzisiejsza karta jest już odkryta – możecie zagrać ją jeszcze raz.</div>' : ''}</div>
              <div class="turn">${turnHtml()}</div>
            </div></div></div></div>
        <div class="actions">${actionsHtml()}</div>`,
      focus: s.flipped ? '[data-act=main]' : '[data-act=flip]',
      mount: () => {
        const fn = () => { if (screen && screen.name === 'play' && s.flipped) { const b = app.querySelector('[data-act=read]'); if (b) b.innerHTML = `${g('X')}${AU.Speech.isSpeaking() ? '⏹ Zatrzymaj' : '🔊 Przeczytaj'}`; } };
        if (!SCREENS._speechHooked) { AU.Speech.onChange(() => screen && screen._speech && screen._speech()); SCREENS._speechHooked = true; }
        screen._speech = fn;
      },
      acts: {
        flip: () => {
          s.flipped = true; s.step = 0; saveSession();
          app.querySelector('.card').classList.remove('enter');
          app.querySelector('.card').classList.add('flipped');
          AU.Sfx.flip();
          refresh();
          if (state.settings.autoRead) setTimeout(readCard, document.body.classList.contains('reduced') ? 200 : 750);
        },
        reroll: () => { s.seen.pop(); drawNext(true); go('play'); },
        main: () => {
          AU.Speech.stop();
          if (s.step < seq.length - 1) { s.step++; saveSession(); AU.Sfx.next(); refresh(); return; }
          completeCard();
        },
        read: readCard,
        memo: () => go('memoEdit', { cardId: c.id, question: P(c.text), land: c.land, returnTo: 'play' }),
        skip: () => { s.skipped++; drawNext(true); go('play'); },
        pause: () => pauseMenu()
      },
      onAction: a => {
        if (a === 'x' && s.flipped) { readCard(); return true; }
        if (a === 'y' && s.flipped) { screen.acts.memo(); return true; }
        if (a === 'menu') { pauseMenu(); return true; }
        return false;
      },
      back: () => pauseMenu()
    };
  };

  function pauseMenu() {
    const s = state.session; if (!s) return go('home');
    const prev = IN.current();
    if (s.mode === 'daily') {
      openModal({ title: 'Karta dnia', body: '<p>Wrócić do menu? Kartę dnia można odkryć później.</p>',
        buttons: [{ label: 'Graj dalej', cls: 'primary', glyph: 'B' }, { label: 'Wróć do menu', fn: () => { state.session = state.dailyReturn || null; state.dailyReturn = null; saveSession(); go('home'); } }] });
    } else {
      openModal({ title: 'Pauza', body: `<p>Zagraliście ${s.played} ${s.played === 1 ? 'kartę' : 'kart'}. Przygoda zapisuje się sama – możecie wrócić później.</p>`,
        buttons: [
          { label: 'Graj dalej', cls: 'primary', glyph: 'B' },
          { label: 'Wróć do menu', fn: () => go('home') },
          { label: 'Ustawienia', fn: () => go('settings', { returnTo: 'play' }) },
          { label: 'Zakończ przygodę', cls: 'danger', fn: () => { if (s.played > 0) finishSession(); else { state.session = null; saveSession(); go('home'); } } }
        ] });
    }
    modal._prev = prev;
  }

  /* ---------- Podsumowanie ---------- */
  SCREENS.summary = (p) => {
    const badges = (p.badges || []).map(id => E.BADGES.find(b => b.id === id)).filter(Boolean);
    return {
      cls: 'summary',
      html: `<h2>Brawo, drużyno!</h2>
        <div class="stars-big">${'★'.repeat(Math.min(p.stars, 15)) || '★'}</div>
        <p style="font-size:1.6rem;margin:0">Wspólne chwile w tej przygodzie: <b>${p.played}</b> · zebrane gwiazdki: <b>${p.stars}</b></p>
        ${badges.length ? `<div class="badges" style="width:min(70rem,100%)">${badges.map(b => `<div class="badge got"><div class="bi">${b.icon}</div><div class="bn">${esc(b.name)}</div></div>`).join('')}</div>` : ''}
        <div class="row" style="justify-content:center;margin-top:1rem">
          <button class="btn primary nav" data-act="memo">📖 Zapisz wspomnienie z przygody</button>
          <button class="btn nav" data-act="again">🔁 Jeszcze jedna przygoda</button>
          <button class="btn nav" data-act="home">🏠 Menu główne</button></div>
        <div class="quote">${QUOTE}</div>`,
      focus: '[data-act=memo]',
      acts: {
        memo: () => go('memoEdit', { question: 'Nasza przygoda z dnia ' + fmtDate(new Date().toISOString()), returnTo: 'home' }),
        again: () => startSession({ mode: p.mode === 'lands' ? 'lands' : 'random', lands: p.lands, lengthId: p.lengthId }),
        home: () => go('home')
      },
      back: () => go('home')
    };
  };

  /* ---------- Księga wspomnień ---------- */
  SCREENS.memories = (p) => {
    const filters = [{ id: 'all', name: 'Wszystkie' }, { id: 'photo', name: '📷 Ze zdjęciem' }].concat(LANDS.map(l => ({ id: l.id, name: l.name })));
    let filter = p.filter || 'all';
    function list() {
      let items = state.memories.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      if (filter === 'photo') items = items.filter(m => m.hasPhoto);
      else if (filter !== 'all') items = items.filter(m => m.land === filter);
      if (!items.length) return `<div class="empty">${state.memories.length ? 'Brak wspomnień w tym filtrze.' : 'Księga jest jeszcze pusta.<br>Wspomnienia można zapisywać podczas gry (przycisk Y) albo tutaj. To zawsze opcjonalne.'}</div>`;
      return `<div class="grid">${items.map(m => {
        const l = LAND[m.land];
        return `<button class="tile nav" data-act="open" data-id="${esc(m.id)}">${l ? ART.emblem(l) : '<span style="font-size:3rem">📖</span>'}
          <div style="min-width:0"><div class="tt">${esc(m.question || 'Wspomnienie')}</div><div class="ts">${esc(fmtDate(m.date))}${m.answerKid ? ' · ' + esc(m.answerKid.slice(0, 60)) : ''}</div></div>
          ${m.thumb ? `<img class="thumb" src="${m.thumb}" alt="">` : ''}</button>`;
      }).join('')}</div>`;
    }
    function render() {
      app.querySelector('.mlist').innerHTML = list();
      app.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('on', b.dataset.filter === filter));
    }
    return {
      cls: 'memories',
      html: `<div class="topbar"><button class="btn small ghost nav" data-act="back">${g('B')}Wróć</button><h2>Księga Wspomnień</h2><div class="spacer"></div>
          <button class="btn primary nav" data-act="new">＋ Nowe wspomnienie</button></div>
        <div class="row" style="margin-bottom:1rem"><span class="label">${g('LB')}${g('RB')}</span><div class="seg">${filters.map(f => `<button class="btn small nav" data-act="filter" data-filter="${f.id}">${esc(f.name)}</button>`).join('')}</div></div>
        <div class="scroll mlist" style="flex:1"></div>`,
      focus: '[data-act=open], [data-act=new]',
      mount: () => { render(); },
      acts: {
        back: () => go('home'),
        new: () => go('memoEdit', { returnTo: 'memories' }),
        filter: el => { filter = el.dataset.filter; render(); },
        open: el => go('memoView', { id: el.dataset.id })
      },
      onAction: a => {
        if (a === 'lb' || a === 'rb') {
          let i = filters.findIndex(f => f.id === filter);
          i = (i + (a === 'rb' ? 1 : filters.length - 1)) % filters.length;
          filter = filters[i].id; render();
          IN.focus(app.querySelector(`[data-filter="${filter}"]`), { sound: true });
          return true;
        }
        return false;
      },
      back: () => go('home')
    };
  };

  SCREENS.memoView = (p) => {
    const m = state.memories.find(x => x.id === p.id);
    if (!m) return SCREENS.memories({});
    const l = LAND[m.land];
    return {
      cls: 'memoview', theme: l,
      html: `<div class="topbar"><button class="btn small ghost nav" data-act="back">${g('B')}Wróć</button><h2>Wspomnienie</h2><div class="spacer"></div>
          <button class="btn nav" data-act="edit">✏️ Edytuj</button><button class="btn danger nav" data-act="del">🗑 Usuń</button></div>
        <div class="scroll" style="flex:1"><div class="panel detail cols">
          <div><h3>${esc(fmtDate(m.date))}${l ? ' · ' + esc(l.name) : ''}</h3>
            <div class="q">${esc(m.question || '')}</div>
            ${m.answerKid ? `<div class="a"><b>${esc(kid())}:</b> ${esc(m.answerKid)}</div>` : ''}
            ${m.answerDad ? `<div class="a"><b>Tata:</b> ${esc(m.answerDad)}</div>` : ''}
            ${m.notes ? `<div class="a"><b>Notatki:</b> ${esc(m.notes)}</div>` : ''}
</div>
          <div class="photo-box">${m.hasPhoto ? '<div class="empty">Ładowanie zdjęcia…</div>' : ''}</div></div></div>`,
      focus: '[data-act=back]',
      mount: () => {
        if (m.hasPhoto) DB.getItem('photos', m.id).then(ph => {
          const box = app.querySelector('.photo-box'); if (!box) return;
          box.innerHTML = ph && ph.data ? `<img class="photo-prev" src="${ph.data}" alt="">${m.caption ? `<div class="a" style="text-align:center">${esc(m.caption)}</div>` : ''}` : '<div class="empty">Nie udało się wczytać zdjęcia.</div>';
        }).catch(() => { });
      },
      acts: {
        back: () => go('memories'),
        edit: () => go('memoEdit', { id: m.id, returnTo: 'memories' }),
        del: () => confirmBox('Usunąć wspomnienie?', 'Tego nie da się cofnąć. Jeśli chcesz je zachować, najpierw zrób kopię zapasową w Ustawieniach.', 'Usuń', () => {
          Promise.all([DB.del('memories', m.id), DB.del('photos', m.id)]).then(() => {
            state.memories = state.memories.filter(x => x.id !== m.id);
            toast('🗑', 'Usunięto wspomnienie', ''); go('memories');
          }).catch(() => toast('⚠️', 'Nie udało się usunąć', 'Spróbuj ponownie.'));
        }, { danger: true })
      },
      back: () => go('memories')
    };
  };

  SCREENS.memoEdit = (p) => {
    const editing = p.id ? state.memories.find(x => x.id === p.id) : null;
    const m = editing ? Object.assign({}, editing) : { id: uid('m-'), date: new Date().toISOString(), cardId: p.cardId || '', land: p.land || '', question: p.question || '', answerKid: '', answerDad: '', notes: '', caption: '', thumb: null, hasPhoto: false };
    let photo = undefined; // undefined = bez zmian, null = usuń, string = nowe
    const ret = () => go(p.returnTo || 'memories');
    function photoHtml() {
      const src = typeof photo === 'string' ? photo : (photo === null ? null : m.thumb);
      return src ? `<img class="photo-prev" src="${src}" alt="Podgląd zdjęcia">` : '<div class="hint">Zdjęcie jest opcjonalne.</div>';
    }
    return {
      cls: 'memoedit', theme: LAND[m.land] || null,
      html: `<div class="topbar"><button class="btn small ghost nav" data-act="cancel">${g('B')}Anuluj</button><h2>${editing ? 'Edytuj wspomnienie' : 'Zapisz wspomnienie'}</h2><div class="spacer"></div>
          <button class="btn primary nav" data-act="save">💾 Zapisz</button></div>
        <div class="scroll" style="flex:1"><div class="panel form cols">
          <div class="form">
            <div class="field"><label for="f-q">Pytanie lub temat</label><textarea id="f-q" class="nav" rows="2">${esc(m.question)}</textarea></div>
            <div class="field"><label for="f-k">Odpowiedź – ${esc(kid())}</label><textarea id="f-k" class="nav" rows="2">${esc(m.answerKid)}</textarea></div>
            <div class="field"><label for="f-d">Odpowiedź – tata</label><textarea id="f-d" class="nav" rows="2">${esc(m.answerDad)}</textarea></div>
            <div class="field"><label for="f-n">Własne notatki</label><textarea id="f-n" class="nav" rows="2">${esc(m.notes)}</textarea></div>
          </div>
          <div class="form">
            <div class="field"><label for="f-date">Data</label><input id="f-date" type="date" class="nav" value="${esc((m.date || '').slice(0, 10))}"></div>
            <div class="field"><label>Zdjęcie (opcjonalne)</label><div class="photo-slot">${photoHtml()}</div>
              <div class="row" style="margin-top:.6rem"><button class="btn small nav" data-act="photo">📷 ${m.hasPhoto ? 'Zmień zdjęcie' : 'Dodaj zdjęcie'}</button>
              <button class="btn small nav" data-act="rmphoto">Usuń zdjęcie</button></div>
              <input type="file" accept="image/*" id="f-file" hidden>
              <div class="hint">Zdjęcie zostaje tylko na tym urządzeniu. Na konsoli wybór pliku może być niedostępny.</div></div>
            <div class="field"><label for="f-c">Podpis zdjęcia</label><input id="f-c" type="text" class="nav" maxlength="200" value="${esc(m.caption)}"></div>
          </div></div></div>
        <div class="padhint"><span>${g('A')} na polu tekstowym otwiera klawiaturę</span><span>Wszystkie pola są opcjonalne</span></div>`,
      focus: p.cardId ? '#f-k' : '#f-q',
      mount: root => {
        root.querySelector('#f-file').addEventListener('change', ev => {
          const f = ev.target.files && ev.target.files[0]; if (!f) return;
          toast('📷', 'Przygotowuję zdjęcie…', '', 1500);
          processPhoto(f).then(r => { photo = r.photo; m.thumb = r.thumb; root.querySelector('.photo-slot').innerHTML = photoHtml(); })
            .catch(() => toast('⚠️', 'Nie udało się wczytać zdjęcia', 'Spróbuj innego pliku (JPG lub PNG).'));
        });
      },
      acts: {
        cancel: ret,
        photo: () => app.querySelector('#f-file').click(),
        rmphoto: () => { photo = null; m.thumb = null; app.querySelector('.photo-slot').innerHTML = photoHtml(); },
        save: () => {
          const v = id => app.querySelector(id).value.trim();
          m.question = v('#f-q'); m.answerKid = v('#f-k'); m.answerDad = v('#f-d'); m.notes = v('#f-n'); m.caption = v('#f-c');
          const d = v('#f-date'); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d !== (m.date || '').slice(0, 10)) m.date = d + 'T12:00:00.000Z';
          if (!m.question && !m.answerKid && !m.answerDad && !m.notes && !photo && !m.hasPhoto) { AU.Sfx.error(); toast('✏️', 'Pusty wpis', 'Wpisz cokolwiek albo naciśnij Anuluj.'); return; }
          if (photo === null) m.hasPhoto = false;
          if (typeof photo === 'string') m.hasPhoto = true;
          const ops = [];
          if (typeof photo === 'string') ops.push(DB.put('photos', { id: m.id, data: photo }));
          if (photo === null) ops.push(DB.del('photos', m.id));
          Promise.all(ops).then(() => DB.put('memories', m)).then(() => {
            const i = state.memories.findIndex(x => x.id === m.id);
            if (i >= 0) state.memories[i] = m; else state.memories.push(m);
            state.stats.memories = state.memories.length; saveStats(); checkBadges();
            toast('📖', 'Zapisano w Księdze Wspomnień', '');
            ret();
          }).catch(err => {
            console.error(err);
            openModal({ title: 'Nie udało się zapisać', body: `<p>Pamięć przeglądarki może być pełna (${esc(err && err.name || 'błąd')}).</p><p>Zrób kopię zapasową w Ustawieniach, a potem usuń starsze zdjęcia. Możesz też zapisać wpis bez zdjęcia.</p>`,
              buttons: [{ label: 'Rozumiem', cls: 'primary' }] });
          });
        }
      },
      back: () => confirmBox('Wyjść bez zapisywania?', 'Zmiany w tym wpisie nie zostaną zapisane.', 'Wyjdź', ret)
    };
  };

  function processPhoto(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const draw = (max, q) => {
            const k = Math.min(1, max / Math.max(img.width, img.height));
            const cv = document.createElement('canvas');
            cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            return cv.toDataURL('image/jpeg', q);
          };
          let photo = draw(1600, 0.82);
          if (photo.length > 2500000) photo = draw(1200, 0.75);
          const thumb = draw(260, 0.7);
          URL.revokeObjectURL(url);
          resolve({ photo, thumb });
        } catch (e) { reject(e); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
      img.src = url;
    });
  }

  /* ---------- Własne karty ---------- */
  SCREENS.custom = () => ({
    cls: 'custom',
    html: `<div class="topbar"><button class="btn small ghost nav" data-act="back">${g('B')}Wróć</button><h2>Własne Karty</h2><div class="spacer"></div>
        <button class="btn primary nav" data-act="new">＋ Nowa karta</button></div>
      <p class="label" style="margin:0 0 1rem">Twoje karty trafiają do wybranej krainy i pojawiają się w obu trybach gry.</p>
      <div class="scroll" style="flex:1">${state.custom.length ? `<div class="grid">${state.custom.map(c => {
        const l = LAND[c.land] || LANDS[7];
        return `<button class="tile nav" data-act="edit" data-id="${esc(c.id)}">${ART.emblem(l)}<div style="min-width:0"><div class="tt">${esc(c.title)}</div><div class="ts">${esc(TYPES[c.type].short)} · ${esc(l.name)}<br>${esc(c.text.slice(0, 80))}</div></div></button>`;
      }).join('')}</div>` : '<div class="empty">Nie ma jeszcze własnych kart.<br>Stwórz pierwszą – na przykład pytanie, które zawsze chciałeś zadać.</div>'}</div>`,
    focus: '[data-act=edit], [data-act=new]',
    acts: { back: () => go('home'), new: () => go('customEdit', {}), edit: el => go('customEdit', { id: el.dataset.id }) },
    back: () => go('home')
  });

  SCREENS.customEdit = (p) => {
    const ex = p.id ? state.custom.find(c => c.id === p.id) : null;
    const c = ex ? Object.assign({}, ex) : { id: uid('MOJ-'), custom: true, title: '', text: '', extra: '', instruction: '', land: 'serca', type: 'W', created: new Date().toISOString() };
    function syncSeg() {
      app.querySelectorAll('[data-cland]').forEach(b => b.classList.toggle('on', b.dataset.cland === c.land));
      app.querySelectorAll('[data-ctype]').forEach(b => b.classList.toggle('on', b.dataset.ctype === c.type));
    }
    return {
      cls: 'customedit',
      html: `<div class="topbar"><button class="btn small ghost nav" data-act="cancel">${g('B')}Anuluj</button><h2>${ex ? 'Edytuj kartę' : 'Nowa karta'}</h2><div class="spacer"></div>
          ${ex ? `<button class="btn danger nav" data-act="del">🗑 Usuń</button>` : ''}<button class="btn primary nav" data-act="save">💾 Zapisz</button></div>
        <div class="scroll" style="flex:1"><div class="panel form">
          <div class="cols">
            <div class="field"><label for="c-t">Tytuł</label><input id="c-t" type="text" class="nav" maxlength="60" value="${esc(c.title)}"></div>
            <div class="field"><label for="c-q">Pytanie (wymagane)</label><input id="c-q" type="text" class="nav" maxlength="300" value="${esc(c.text)}"></div>
            <div class="field"><label for="c-e">Dodatkowa część pytania</label><input id="c-e" type="text" class="nav" maxlength="300" value="${esc(c.extra)}"></div>
            <div class="field"><label for="c-i">Instrukcja (opcjonalna)</label><input id="c-i" type="text" class="nav" maxlength="300" value="${esc(c.instruction)}"></div>
          </div>
          <div class="field"><label>Kraina</label><div class="seg">${LANDS.map(l => `<button class="btn small nav" data-act="cland" data-cland="${l.id}">${esc(l.name)}</button>`).join('')}</div></div>
          <div class="field"><label>Rodzaj karty</label><div class="seg">${TYPE_CODES.map(t => `<button class="btn small nav" data-act="ctype" data-ctype="${t}">${esc(TYPES[t].short)}</button>`).join('')}</div>
            <div class="hint ctype-hint"></div></div>
          <div class="hint">Wskazówka: wpisz {S}, a gra wstawi imię dziecka (${esc(kid())}) – najlepiej w formie „kto?”, np. „Co {S} lubi najbardziej?”.</div>
        </div></div>`,
      focus: '#c-t',
      mount: () => { syncSeg(); app.querySelector('.ctype-hint').textContent = TYPES[c.type].name + ': ' + TYPES[c.type].hint; },
      acts: {
        cancel: () => go('custom'),
        cland: el => { c.land = el.dataset.cland; syncSeg(); },
        ctype: el => { c.type = el.dataset.ctype; syncSeg(); app.querySelector('.ctype-hint').textContent = TYPES[c.type].name + ': ' + TYPES[c.type].hint; },
        save: () => {
          const v = id => app.querySelector(id).value.trim();
          c.title = v('#c-t') || 'Moja karta'; c.text = v('#c-q'); c.extra = v('#c-e'); c.instruction = v('#c-i');
          if (!c.text) { AU.Sfx.error(); toast('✏️', 'Brakuje pytania', 'Wpisz treść pytania lub zadania.'); IN.focus(app.querySelector('#c-q')); return; }
          DB.put('custom', c).then(() => {
            const i = state.custom.findIndex(x => x.id === c.id);
            if (i >= 0) state.custom[i] = c; else { state.custom.push(c); state.stats.customMade = (state.stats.customMade || 0) + 1; saveStats(); }
            checkBadges();
            toast('✏️', 'Karta zapisana', LAND[c.land].name); go('custom');
          }).catch(() => toast('⚠️', 'Nie udało się zapisać karty', 'Sprawdź pamięć przeglądarki.'));
        },
        del: () => confirmBox('Usunąć kartę?', 'Karta zniknie z gry. Tego nie da się cofnąć.', 'Usuń', () => {
          DB.del('custom', c.id).then(() => { state.custom = state.custom.filter(x => x.id !== c.id); toast('🗑', 'Karta usunięta', ''); go('custom'); });
        }, { danger: true })
      },
      back: () => confirmBox('Wyjść bez zapisywania?', 'Zmiany w karcie nie zostaną zapisane.', 'Wyjdź', () => go('custom'))
    };
  };

  /* ---------- Odznaki ---------- */
  SCREENS.badges = () => {
    const st = state.stats, prog = landProgress();
    const totalCards = allCards().length;
    return {
      cls: 'badgescreen',
      html: `<div class="topbar"><button class="btn small ghost nav" data-act="back">${g('B')}Wróć</button><h2>Gwiazdki i odznaki</h2></div>
        <div class="scroll" style="flex:1">
          <div class="statline">
            <div class="stat"><b>⭐ ${st.stars}</b>gwiazdek</div><div class="stat"><b>${st.cardsPlayed}</b>wspólnych chwil</div>
            <div class="stat"><b>${Object.keys(st.unique).length} / ${totalCards}</b>odkrytych kart</div>
            <div class="stat"><b>${st.sessions}</b>przygód</div><div class="stat"><b>${state.memories.length}</b>wspomnień</div>
            <div class="stat"><b>${Object.keys(state.badges).length} / ${E.BADGES.length}</b>odznak</div></div>
          <div class="badges">${E.BADGES.map(b => `<div class="badge nav ${state.badges[b.id] ? 'got' : ''}"><div class="bi">${b.icon}</div><div class="bn">${esc(b.name)}</div><div class="bd">${esc(b.desc)}</div></div>`).join('')}</div>
          <div class="section-title">Postępy w krainach</div>
          <div class="grid">${LANDS.map(l => `<div class="tile nav">${ART.emblem(l)}<div style="flex:1"><div class="tt">${esc(l.name)}</div><div class="ts">${prog[l.id].played} z ${prog[l.id].total} kart</div>
            <div class="bar" style="height:.6rem;border-radius:1rem;background:rgba(0,0,0,.4);margin-top:.4rem;overflow:hidden"><i style="display:block;height:100%;width:${Math.round(prog[l.id].played / prog[l.id].total * 100)}%;background:${l.c1}"></i></div></div></div>`).join('')}</div>
          <p class="label">Odznaki są za wspólną zabawę i odkrywanie gry – nigdy za „dobre” czy „szczere” odpowiedzi.</p>
        </div>`,
      focus: '.badge',
      acts: { back: () => go('home') },
      back: () => go('home')
    };
  };

  /* ---------- Ustawienia ---------- */
  SCREENS.settings = (p) => {
    const s = state.settings;
    const back = () => p.returnTo === 'play' && state.session ? go('play') : go('home');
    function voiceInfo() {
      if (!AU.Speech.supported()) return '<span class="status-bad">Ta przeglądarka nie obsługuje syntezy mowy. Gra działa w pełni bez lektora.</span>';
      const v = AU.Speech.voices();
      if (!v.length) return '<span class="status-warn">Nie znaleziono polskiego głosu na tym urządzeniu. Gra działa w pełni bez lektora.</span>';
      return `<span class="status-ok">Dostępne polskie głosy: ${v.length}. Wybrany: ${esc(AU.Speech.current())}</span>`;
    }
    const pct = x => Math.round(x * 100) + '%';
    return {
      cls: 'settings',
      html: `<div class="topbar"><button class="btn small ghost nav" data-act="back">${g('B')}Wróć</button><h2>Ustawienia</h2><div class="spacer"></div><span class="label">wersja ${VERSION}</span></div>
        <div class="scroll" style="flex:1"><div class="panel">
          <div class="section-title">Gracze</div>
          <div class="set-row"><div class="sl">Imię syna<small>Pojawia się na kartach („Teraz odpowiada …”).</small></div>
            <div class="field" style="flex:0 1 20rem"><input id="s-name" type="text" class="nav" maxlength="24" value="${esc(s.kidName)}"></div></div>
          <div class="set-row"><div class="sl">Kto odpowiada pierwszy przy kartach wspólnych</div>
            <div class="seg">${[['kid', esc(kid())], ['dad', 'Tata'], ['alternate', 'Na zmianę']].map(o => `<button class="btn small nav" data-act="first" data-v="${o[0]}">${o[1]}</button>`).join('')}</div></div>

          <div class="section-title">Lektor</div>
          <div class="set-row"><div class="sl">Stan lektora<small class="voice-info">${voiceInfo()}</small></div>
            <button class="btn small nav" data-act="voice" ${AU.Speech.voices().length > 1 ? '' : 'disabled'}>Zmień głos</button>
            <button class="btn small nav" data-act="testvoice" ${AU.Speech.available() ? '' : 'disabled'}>🔊 Test</button></div>
          <div class="set-row"><div class="sl">Automatyczne czytanie kart<small>Po odwróceniu karty lektor sam ją przeczyta.</small></div>
            <div class="seg"><button class="btn small nav" data-act="auto" data-v="1">Włączone</button><button class="btn small nav" data-act="auto" data-v="0">Wyłączone</button></div></div>
          <div class="set-row"><div class="sl">Głośność lektora</div><button class="btn small nav" data-act="vv" data-d="-0.1">−</button><span class="val" id="v-vv">${pct(s.voiceVolume)}</span><button class="btn small nav" data-act="vv" data-d="0.1">＋</button></div>
          <div class="set-row"><div class="sl">Tempo czytania</div><button class="btn small nav" data-act="rate" data-d="-0.05">−</button><span class="val" id="v-rate">${pct(s.rate)}</span><button class="btn small nav" data-act="rate" data-d="0.05">＋</button></div>

          <div class="section-title">Dźwięk i obraz</div>
          <div class="set-row"><div class="sl">Głośność efektów</div><button class="btn small nav" data-act="sfx" data-d="-0.1">−</button><span class="val" id="v-sfx">${pct(s.sfxVolume)}</span><button class="btn small nav" data-act="sfx" data-d="0.1">＋</button></div>
          <div class="set-row"><div class="sl">Animacje<small>Ograniczone animacje są lżejsze dla starszych urządzeń.</small></div>
            <div class="seg"><button class="btn small nav" data-act="reduced" data-v="0">Pełne</button><button class="btn small nav" data-act="reduced" data-v="1">Ograniczone</button></div></div>
          <div class="set-row"><div class="sl">Świetliki w tle</div><div class="seg"><button class="btn small nav" data-act="particles" data-v="1">Tak</button><button class="btn small nav" data-act="particles" data-v="0">Nie</button></div></div>
          <div class="set-row"><div class="sl">Podpowiedzi przycisków pada (A, B, X, Y)</div><div class="seg"><button class="btn small nav" data-act="glyphs" data-v="1">Tak</button><button class="btn small nav" data-act="glyphs" data-v="0">Nie</button></div></div>
          <div class="set-row"><div class="sl">Pełny ekran<small>Na Xboxie ukrywa pasek przeglądarki.</small></div><button class="btn small nav" data-act="fullscreen">⛶ Pełny ekran</button></div>

          <div class="section-title">Dane i kopia zapasowa</div>
          <div class="set-row"><div class="sl">Miejsce zapisu<small class="storage-info">Sprawdzam…</small></div><button class="btn small nav" data-act="persist">Chroń dane</button></div>
          <div class="set-row"><div class="sl">Kopia zapasowa<small>Plik z wspomnieniami, zdjęciami, własnymi kartami i postępami. Dane nie są nigdzie wysyłane.</small></div>
            <button class="btn small nav" data-act="export">⬇ Eksportuj</button><button class="btn small nav" data-act="import">⬆ Importuj</button><input type="file" id="s-file" accept="application/json,.json" hidden></div>
          <div class="set-row"><div class="sl">Tryb offline<small class="offline-info">Sprawdzam…</small></div><button class="btn small nav" data-act="update" ${state.updateReg && state.updateReg.waiting ? '' : 'disabled'}>Zainstaluj aktualizację</button></div>
          <div class="set-row"><div class="sl">Wyzeruj postępy<small>Usuwa gwiazdki, odznaki i historię kart. Wspomnienia i własne karty zostają.</small></div><button class="btn small danger nav" data-act="reset">Wyzeruj</button></div>
        </div></div>`,
      focus: '#s-name',
      mount: root => {
        sync(root);
        const nameEl = root.querySelector('#s-name');
        nameEl.addEventListener('change', () => { s.kidName = nameEl.value.trim().slice(0, 24) || 'Czarek'; save('settings', s); });
        root.querySelector('#s-file').addEventListener('change', ev => { const f = ev.target.files && ev.target.files[0]; if (f) importBackup(f); ev.target.value = ''; });
        DB.estimate().then(est => {
          const el = root.querySelector('.storage-info'); if (!el) return;
          const m = DB.mode();
          const where = m === 'idb' ? 'IndexedDB (zalecane)' : m === 'local' ? 'localStorage (ograniczone miejsce)' : 'tylko pamięć tymczasowa – dane znikną po zamknięciu!';
          el.innerHTML = `${where}${est && est.quota ? ` · zajęte ${(est.usage / 1048576).toFixed(1)} MB z ok. ${(est.quota / 1048576).toFixed(0)} MB` : ''}`;
          if (m !== 'idb') el.classList.add('status-warn');
        });
        offlineStatus().then(t => { const el = root.querySelector('.offline-info'); if (el) el.innerHTML = t; });
        if (!AU.Speech.voices().length) AU.Speech.onChange(() => { const el = app.querySelector('.voice-info'); if (el && screen.name === 'settings') el.innerHTML = voiceInfo(); });
      },
      acts: {
        back,
        first: el => { s.first = el.dataset.v; save('settings', s); sync(app); },
        auto: el => { s.autoRead = el.dataset.v === '1'; save('settings', s); sync(app); },
        reduced: el => { s.reduced = el.dataset.v === '1'; s.perfAuto = false; save('settings', s); applySettings(); sync(app); },
        particles: el => { s.particles = el.dataset.v === '1'; s.perfAuto = false; save('settings', s); applySettings(); sync(app); },
        glyphs: el => { s.glyphs = el.dataset.v === '1'; save('settings', s); applySettings(); sync(app); },
        vv: el => { s.voiceVolume = clamp(s.voiceVolume + +el.dataset.d, 0.1, 1); save('settings', s); applySettings(); app.querySelector('#v-vv').textContent = pct(s.voiceVolume); },
        rate: el => { s.rate = clamp(s.rate + +el.dataset.d, 0.6, 1.4); save('settings', s); applySettings(); app.querySelector('#v-rate').textContent = pct(s.rate); },
        sfx: el => { s.sfxVolume = clamp(s.sfxVolume + +el.dataset.d, 0, 1); save('settings', s); applySettings(); app.querySelector('#v-sfx').textContent = pct(s.sfxVolume); AU.Sfx.select(); },
        voice: () => {
          const v = AU.Speech.voices(); if (!v.length) return;
          const i = v.findIndex(x => x.name === AU.Speech.current());
          s.voiceName = v[(i + 1) % v.length].name; save('settings', s); applySettings();
          app.querySelector('.voice-info').innerHTML = voiceInfo();
          AU.Speech.speak('Cześć! Jestem lektorem gry Tata i Syn.');
        },
        testvoice: () => AU.Speech.speak('Cześć! Zaczynamy naszą przygodę.'),
        fullscreen: () => { const d = document.documentElement; (d.requestFullscreen ? d.requestFullscreen() : Promise.reject()).catch(() => toast('⛶', 'Pełny ekran niedostępny', 'Ta przeglądarka nie pozwala na pełny ekran.')); },
        persist: () => DB.persist().then(ok => toast(ok ? '🛡️' : 'ℹ️', ok ? 'Dane są chronione' : 'Przeglądarka nie potwierdziła ochrony', ok ? 'Przeglądarka nie usunie ich automatycznie.' : 'Rób regularnie kopie zapasowe.')),
        export: exportBackup,
        import: () => app.querySelector('#s-file').click(),
        update: () => { if (state.updateReg && state.updateReg.waiting) state.updateReg.waiting.postMessage('SKIP_WAITING'); },
        reset: () => confirmBox('Wyzerować postępy?', 'Gwiazdki, odznaki i historia kart zostaną usunięte. Wspomnienia i własne karty zostają.', 'Wyzeruj', () => {
          state.stats = E.emptyStats(); state.stats.memories = state.memories.length; state.stats.customMade = state.custom.length;
          state.badges = {}; state.used = new Set(); state.recent = []; state.session = null;
          Promise.all([saveStats(), save('badges', {}), save('used', []), save('recent', []), saveSession()]).then(() => { toast('✓', 'Postępy wyzerowane', ''); go('settings'); });
        }, { danger: true })
      },
      back
    };
    function sync(root) {
      const on = (sel, val) => root.querySelectorAll(sel).forEach(b => b.classList.toggle('on', b.dataset.v === val));
      on('[data-act=first]', s.first); on('[data-act=auto]', s.autoRead ? '1' : '0'); on('[data-act=reduced]', s.reduced ? '1' : '0');
      on('[data-act=particles]', s.particles ? '1' : '0'); on('[data-act=glyphs]', s.glyphs ? '1' : '0');
    }
  };
  const clamp = (v, a, b) => Math.round(Math.min(b, Math.max(a, v)) * 100) / 100;

  function offlineStatus() {
    if (location.protocol === 'file:') return Promise.resolve('<span class="status-warn">Gra uruchomiona z pliku – tryb offline wymaga hostingu HTTPS.</span>');
    if (!('serviceWorker' in navigator) || !window.caches) return Promise.resolve('<span class="status-warn">Ta przeglądarka nie obsługuje trybu offline (Service Worker).</span>');
    return caches.keys().then(keys => {
      const k = keys.find(x => x.indexOf('tatasyn-') === 0);
      if (!k) return '<span class="status-warn">Pliki gry nie są jeszcze zapisane. Odśwież stronę raz przy połączeniu z internetem.</span>';
      return caches.open(k).then(c => c.keys()).then(r => navigator.serviceWorker.controller
        ? `<span class="status-ok">Gotowe: ${r.length} plików zapisanych (${esc(k)}). Gra uruchomi się bez internetu.</span>`
        : `<span class="status-warn">Pliki zapisane (${r.length}). Pełny offline zadziała od następnego uruchomienia.</span>`);
    }).catch(() => '<span class="status-warn">Nie udało się sprawdzić pamięci offline.</span>');
  }

  /* ---------- Eksport / import ---------- */
  function exportBackup() {
    toast('⬇', 'Przygotowuję kopię…', '', 1500);
    Promise.all(state.memories.map(m => m.hasPhoto ? DB.getItem('photos', m.id).then(p => p && p.data).catch(() => null) : Promise.resolve(null)))
      .then(photos => {
        const data = { app: 'tatasyn', format: 1, version: VERSION, exportedAt: new Date().toISOString(),
          settings: state.settings, stats: state.stats, badges: state.badges, custom: state.custom,
          memories: state.memories.map((m, i) => Object.assign({}, m, { photo: photos[i] || null })) };
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'tata-i-syn-kopia-' + E.localDateKey() + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        toast('✓', 'Kopia gotowa', `${(blob.size / 1048576).toFixed(2)} MB · ${state.memories.length} wspomnień`);
      }).catch(() => toast('⚠️', 'Nie udało się utworzyć kopii', ''));
  }
  function importBackup(file) {
    const r = new FileReader();
    r.onload = () => {
      let data;
      try { data = JSON.parse(r.result); } catch (e) { return openModal({ title: 'Błędny plik', body: '<p>Ten plik nie jest poprawną kopią zapasową.</p>', buttons: [{ label: 'OK', cls: 'primary' }] }); }
      const v = E.validateImport(data, LANDS.map(l => l.id), TYPE_CODES);
      if (!v.ok) return openModal({ title: 'Nie można zaimportować', body: v.errors.map(e => `<p>${esc(e)}</p>`).join(''), buttons: [{ label: 'OK', cls: 'primary' }] });
      openModal({ title: 'Zaimportować kopię?', body: `<p>Wspomnienia: ${v.memories.length}, własne karty: ${v.custom.length}${v.skipped ? `, pominięte błędne wpisy: ${v.skipped}` : ''}.</p><p>Import <b>dodaje</b> dane do obecnych – niczego nie usuwa. Wpisy o tym samym identyfikatorze zostaną zaktualizowane.</p>`,
        buttons: [{ label: 'Importuj', cls: 'primary', fn: () => doImport(v) }, { label: 'Anuluj', glyph: 'B' }] });
    };
    r.onerror = () => toast('⚠️', 'Nie udało się odczytać pliku', '');
    r.readAsText(file);
  }
  async function doImport(v) {
    try {
      for (const m of v.memories) {
        const photo = m.photo; delete m.photo;
        m.hasPhoto = !!photo || (state.memories.find(x => x.id === m.id) || {}).hasPhoto || false;
        if (photo) await DB.put('photos', { id: m.id, data: photo });
        await DB.put('memories', m);
        const i = state.memories.findIndex(x => x.id === m.id);
        if (i >= 0) state.memories[i] = m; else state.memories.push(m);
      }
      for (const c of v.custom) {
        await DB.put('custom', c);
        const i = state.custom.findIndex(x => x.id === c.id);
        if (i >= 0) state.custom[i] = c; else state.custom.push(c);
      }
      state.stats = E.mergeStats(state.stats, v.stats);
      state.stats.memories = state.memories.length;
      if (v.badges) Object.keys(v.badges).forEach(k => { if (E.BADGES.some(b => b.id === k) && !state.badges[k]) state.badges[k] = String(v.badges[k]).slice(0, 30); });
      if (v.settings && typeof v.settings.kidName === 'string') state.settings.kidName = v.settings.kidName.slice(0, 24) || state.settings.kidName;
      await saveStats(); await save('badges', state.badges); await save('settings', state.settings);
      toast('✓', 'Import zakończony', `${v.memories.length} wspomnień, ${v.custom.length} kart`);
      go('settings');
    } catch (e) {
      console.error(e);
      openModal({ title: 'Import przerwany', body: `<p>Część danych mogła zostać zapisana. Powód: ${esc(e && e.name || 'błąd zapisu')}. Pamięć przeglądarki może być pełna.</p>`, buttons: [{ label: 'OK', cls: 'primary' }] });
    }
  }

  /* ---------- Sterowanie ---------- */
  SCREENS.help = () => ({
    cls: 'help',
    html: `<div class="topbar"><button class="btn small ghost nav" data-act="back">${g('B')}Wróć</button><h2>Sterowanie</h2></div>
      <div class="scroll" style="flex:1"><div class="cols">
        <div class="panel"><div class="section-title" style="margin-top:0">Kontroler Xbox</div><div class="ctrl-map">
          ${g('A')}<span>Wybierz · odkryj kartę · dalej</span>${g('B')}<span>Wróć · zamknij · pauza w grze</span>
          ${g('X')}<span>Lektor: przeczytaj / zatrzymaj</span>${g('Y')}<span>Zapisz wspomnienie (w grze) · Graj (na mapie)</span>
          ${g('LB')}${g('RB')}<span>Zmiana krainy na mapie · filtr w Księdze</span>
          <span class="glyph M">Menu ☰</span><span>Pauza w grze · ustawienia</span><span class="glyph V">Widok ⧉</span><span>Ten ekran pomocy</span>
          <span class="glyph LB">✚ / L</span><span>Krzyżak lub lewy analog – poruszanie</span><span class="glyph RB">R</span><span>Prawy analog – przewijanie list</span></div>
          <p class="label">Na polu tekstowym naciśnij A, aby otworzyć klawiaturę ekranową.</p></div>
        <div class="panel"><div class="section-title" style="margin-top:0">Klawiatura i dotyk</div><div class="ctrl-map">
          <span class="glyph V">Strzałki</span><span>Poruszanie</span><span class="glyph V">Enter / Spacja</span><span>Wybierz</span>
          <span class="glyph V">Esc</span><span>Wróć</span><span class="glyph V">X / Y</span><span>Lektor / wspomnienie</span>
          <span class="glyph V">Q / E</span><span>Jak LB / RB</span><span class="glyph V">M · H</span><span>Menu · pomoc</span></div>
          <p class="label">Myszą i dotykiem po prostu klikasz przyciski.</p>
          <div class="section-title">Zasady przygody</div>
          <p style="font-size:1.2rem;line-height:1.5">Każdy może pominąć pytanie, zmienić temat albo nie odpowiadać. Nie ma złych odpowiedzi i nie ma limitu czasu. Odpowiadacie na głos – nic nie trzeba wpisywać.</p></div>
      </div></div>`,
    focus: '[data-act=back]',
    acts: { back: () => go(state.helpReturn || 'home') },
    back: () => go(state.helpReturn || 'home')
  });

  /* ---------- Globalna obsługa akcji ---------- */
  IN.setHandler(action => {
    if (modal) {
      if (action === 'back') { const m = modal; const cancel = (m.buttons || []).find(b => b.glyph === 'B'); closeModal(); if (cancel && cancel.fn) cancel.fn(); AU.Sfx.back(); return; }
      if (/^(up|down|left|right)$/.test(action)) { IN.move(action); return; }
      if (action === 'confirm') { IN.activate(); return; }
      return;
    }
    if (!screen) return;
    if (screen.onAction && screen.onAction(action)) return;
    switch (action) {
      case 'up': case 'down': case 'left': case 'right': IN.move(action); break;
      case 'confirm': IN.activate(); break;
      case 'back': AU.Sfx.back(); if (screen.back) screen.back(); else go('home'); break;
      case 'menu': if (screen.name !== 'settings') go('settings', { returnTo: screen.name === 'play' ? 'play' : 'home' }); break;
      case 'view': if (screen.name !== 'help') { state.helpReturn = screen.name === 'play' ? 'play' : 'home'; go('help'); } break;
    }
  });

  /* ---------- Start ---------- */
  async function boot() {
    document.getElementById('world').innerHTML = ART.worldBackground();
    try {
      await DB.init();
      const [settings, stats, badges, used, recent, session, custom, memories] = await Promise.all([
        DB.get('settings'), DB.get('stats'), DB.get('badges'), DB.get('used'), DB.get('recent'), DB.get('session'), DB.all('custom'), DB.all('memories')]);
      state.settings = Object.assign({}, DEFAULTS, settings || {});
      state.stats = Object.assign(E.emptyStats(), stats || {});
      state.badges = badges || {};
      state.used = new Set(Array.isArray(used) ? used : []);
      state.recent = Array.isArray(recent) ? recent : [];
      state.custom = (custom || []).filter(c => c && c.text && LAND[c.land] && TYPES[c.type]);
      state.memories = memories || [];
      state.session = session && !session.finished && session.mode !== 'daily' ? session : null;
      if (state.session && state.session.current && !cardById(state.session.current)) state.session.current = null;
    } catch (e) {
      console.error('Błąd odczytu danych', e);
      state.storageOk = false;
      setTimeout(() => toast('⚠️', 'Problem z pamięcią przeglądarki', 'Gra działa, ale postępy mogą się nie zapisać.', 6000), 800);
    }
    applySettings();
    go('home');
    const ld = document.getElementById('loading'); ld.classList.add('hide'); setTimeout(() => ld.remove(), 600);
    if (DB.mode() === 'memory') setTimeout(() => toast('⚠️', 'Zapis niedostępny', 'Przeglądarka blokuje zapis danych (np. tryb prywatny).', 7000), 1200);
    window.__TS_READY = true;
    registerSW();
    autoPerf();
  }

  /* Automatyczny tryb oszczędny: jeśli urządzenie nie nadąża z animacjami tła, ograniczamy je (raz, można zmienić w Ustawieniach) */
  function autoPerf() {
    if (!state.settings.perfAuto || state.settings.reduced) return;
    setTimeout(() => {
      let n = 0; const t0 = performance.now();
      (function f(t) {
        n++;
        if (t - t0 < 2500) return requestAnimationFrame(f);
        const fps = n / ((t - t0) / 1000);
        window.__TS_FPS = Math.round(fps);
        if (fps < 38 && !document.hidden) {
          state.settings.reduced = true; state.settings.particles = false; state.settings.perfAuto = false;
          save('settings', state.settings); applySettings();
          toast('⚡', 'Włączono tryb oszczędny', 'Animacje tła zostały ograniczone, żeby gra działała płynniej. Zmienisz to w Ustawieniach.', 6000);
        }
      })(t0);
    }, 1500);
  }

  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').then(reg => {
      state.updateReg = reg;
      const notify = () => { if (reg.waiting && navigator.serviceWorker.controller) toast('✨', 'Nowa wersja gry', 'Zainstaluj ją w Ustawieniach. Wspomnienia zostaną zachowane.', 6000); };
      notify();
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') notify(); });
      });
    }).catch(err => console.warn('SW nie zarejestrowany', err));
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading || !state.updateReg || !state.updateReg._userUpdate) return;
      reloading = true; location.reload();
    });
  }
  // oznaczenie, że aktualizację wywołał użytkownik
  document.addEventListener('click', ev => {
    const el = ev.target.closest && ev.target.closest('[data-act=update]');
    if (el && state.updateReg) state.updateReg._userUpdate = true;
  }, true);

  window.addEventListener('error', e => console.error('Błąd:', e.message));
  window.TS_APP = { state, go, version: VERSION };
  boot();
})();
