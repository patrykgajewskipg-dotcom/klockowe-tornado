/* TATA & SYN – czysta logika gry (bez DOM), testowana w Node */
(function (root) {
  'use strict';

  /* ---------- Losowość ---------- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashString(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- Długości sesji ---------- */
  var LENGTHS = {
    short: { id: 'short', name: 'Krótka', desc: '5 kart' },
    long: { id: 'long', name: 'Długa', desc: '15 kart' },
    random: { id: 'random', name: 'Losowa', desc: '6–12 kart' },
    endless: { id: 'endless', name: 'Bez limitu', desc: 'gracie, ile chcecie' }
  };
  function resolveLength(lengthId, rng) {
    if (lengthId === 'short') return 5;
    if (lengthId === 'long') return 15;
    if (lengthId === 'random') return 6 + Math.floor((rng || Math.random)() * 7); // 6..12
    return null; // bez limitu
  }

  /* ---------- Losowanie kart ----------
     pool: tablica kart, ctx: { usedIds:Set (cykl – karty już zagrane), recent:[id] (ostatnie),
     sessionSeen:Set, lastType, prevType, lastLand }
     Zasady: nie powtarzaj kart w sesji, nie bierz ostatnio granych, preferuj karty spoza cyklu,
     nie dawaj tego samego typu dwa razy z rzędu (jeśli się da), mieszaj krainy. */
  function pickNext(pool, ctx, rng) {
    rng = rng || Math.random;
    if (!pool || !pool.length) return null;
    var sessionSeen = ctx.sessionSeen || new Set();
    var used = ctx.usedIds || new Set();
    var recent = new Set((ctx.recent || []).slice(-Math.min(30, Math.floor(pool.length / 2))));
    var exclude = ctx.exclude || null;

    var notSeen = pool.filter(function (c) { return !sessionSeen.has(c.id) && c.id !== exclude; });
    if (!notSeen.length) notSeen = pool.filter(function (c) { return c.id !== exclude; });
    if (!notSeen.length) notSeen = pool.slice();

    var fresh = notSeen.filter(function (c) { return !used.has(c.id) && !recent.has(c.id); });
    var cycleReset = false;
    if (!fresh.length) {
      fresh = notSeen.filter(function (c) { return !recent.has(c.id); });
      cycleReset = true;
    }
    if (!fresh.length) fresh = notSeen;

    var lands = {};
    pool.forEach(function (c) { lands[c.land] = 1; });
    var multiLand = Object.keys(lands).length > 1;

    var cands = shuffle(fresh, rng);
    var best = null, bestScore = -1e9;
    for (var i = 0; i < cands.length && i < 60; i++) {
      var c = cands[i], s = 0;
      if (ctx.lastType && c.type === ctx.lastType) s -= 10;
      if (ctx.prevType && c.type === ctx.prevType) s -= 3;
      if (multiLand && ctx.lastLand && c.land === ctx.lastLand) s -= 6;
      s += rng();
      if (s > bestScore) { bestScore = s; best = c; }
    }
    return { card: best, cycleReset: cycleReset };
  }

  /* Sesja – obiekt zserializowany do zapisu */
  function createSession(opts) {
    var rng = opts.rng || Math.random;
    return {
      mode: opts.mode,             // 'random' | 'lands' | 'daily'
      lands: opts.lands || null,   // ['serca', ...] albo null = wszystkie
      lengthId: opts.lengthId || 'endless',
      target: opts.target !== undefined ? opts.target : resolveLength(opts.lengthId, rng),
      seen: [],                    // id kart pokazanych w sesji
      played: 0,                   // karty zagrane (nie pominięte)
      skipped: 0,
      stars: 0,
      current: null,               // id bieżącej karty
      step: 0, flipped: false,
      startedAt: opts.now || Date.now(),
      finished: false
    };
  }
  function sessionPool(allCards, session) {
    if (session.mode === 'random' || !session.lands || !session.lands.length) return allCards;
    var set = new Set(session.lands);
    return allCards.filter(function (c) { return set.has(c.land); });
  }
  function sessionDone(session) {
    return session.target !== null && session.target !== undefined && session.played >= session.target;
  }

  /* Sekwencja tur dla karty */
  function turnSequence(type, who, firstSetting, cardIndex) {
    if (who === 'dad') return ['dad'];
    if (who === 'kid') return ['kid'];
    if (who === 'together') return ['both'];
    var first = firstSetting === 'dad' ? 'dad' : firstSetting === 'alternate' ? (cardIndex % 2 ? 'dad' : 'kid') : 'kid';
    return first === 'kid' ? ['kid', 'dad'] : ['dad', 'kid'];
  }

  /* ---------- Karta dnia ---------- */
  function localDateKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function dailyCard(allCards, dateKey) {
    var idx = hashString('tatasyn:' + dateKey) % allCards.length;
    return allCards[idx];
  }

  /* ---------- Statystyki i odznaki ---------- */
  function emptyStats() {
    return { cardsPlayed: 0, sessions: 0, perLand: {}, perType: {}, unique: {}, memories: 0,
      customMade: 0, dailyDays: {}, longestSession: 0, stars: 0 };
  }
  function recordCard(stats, card) {
    stats.cardsPlayed++;
    stats.stars++;
    stats.perLand[card.land] = (stats.perLand[card.land] || 0) + 1;
    stats.perType[card.type] = (stats.perType[card.type] || 0) + 1;
    stats.unique[card.id] = 1;
    return stats;
  }
  function count(obj) { return obj ? Object.keys(obj).length : 0; }
  function landN(s, id) { return (s.perLand && s.perLand[id]) || 0; }

  var BADGES = [
    { id: 'first_adventure', name: 'Pierwsza wspólna przygoda', desc: 'Skończcie pierwszą przygodę.', icon: '⛵', test: function (s) { return s.sessions >= 1; } },
    { id: 'first_land', name: 'Pierwsza odkryta kraina', desc: 'Zagrajcie kartę z dowolnej krainy.', icon: '🗺️', test: function (s) { return count(s.perLand) >= 1; } },
    { id: 'four_lands', name: 'Podróżnicy', desc: 'Odwiedźcie 4 różne krainy.', icon: '🧭', test: function (s) { return count(s.perLand) >= 4; } },
    { id: 'all_lands', name: 'Odkrywcy całego świata', desc: 'Odwiedźcie wszystkie 8 krain.', icon: '🌍', test: function (s) { return count(s.perLand) >= 8; } },
    { id: 'ten', name: 'Dziesięć wspólnych chwil', desc: 'Zagrajcie 10 kart.', icon: '⭐', test: function (s) { return s.cardsPlayed >= 10; } },
    { id: 'hundred', name: 'Sto wspólnych chwil', desc: 'Zagrajcie 100 kart.', icon: '💯', test: function (s) { return s.cardsPlayed >= 100; } },
    { id: 'quarter', name: 'Ćwierć tysiąca', desc: 'Zagrajcie 250 kart.', icon: '🏅', test: function (s) { return s.cardsPlayed >= 250; } },
    { id: 'half_world', name: 'Połowa świata', desc: 'Odkryjcie 250 różnych kart.', icon: '🌗', test: function (s) { return count(s.unique) >= 250; } },
    { id: 'all_cards', name: 'Wszystkie karty świata', desc: 'Odkryjcie wszystkie 500 kart.', icon: '👑', test: function (s) { return count(s.unique) >= 500; } },
    { id: 'hearts', name: 'Strażnicy serc', desc: '15 kart z Królestwa Serc.', icon: '💖', test: function (s) { return landN(s, 'serca') >= 15; } },
    { id: 'laugh', name: 'Mistrzowie śmiechu', desc: '15 kart z Wyspy Śmiechu.', icon: '😂', test: function (s) { return landN(s, 'smiech') >= 15; } },
    { id: 'dreamers', name: 'Marzyciele', desc: '15 kart z Krainy Marzeń.', icon: '🌙', test: function (s) { return landN(s, 'marzenia') >= 15; } },
    { id: 'memories_land', name: 'Strażnicy wspomnień', desc: '15 kart z Doliny Wspomnień.', icon: '📜', test: function (s) { return landN(s, 'wspomnienia') >= 15; } },
    { id: 'dream_team', name: 'Drużyna marzeń', desc: '15 kart z Wyspy Drużyny.', icon: '🤝', test: function (s) { return landN(s, 'druzyna') >= 15; } },
    { id: 'academy', name: 'Odkrywcy Akademii', desc: '15 kart z Akademii Poznania.', icon: '🦉', test: function (s) { return landN(s, 'akademia') >= 15; } },
    { id: 'heroes', name: 'Prawdziwi bohaterowie', desc: '15 kart ze Świata Bohaterów.', icon: '🛡️', test: function (s) { return landN(s, 'bohaterowie') >= 15; } },
    { id: 'surprise', name: 'Królowie niespodzianek', desc: '15 kart z Krainy Niespodzianek.', icon: '🎁', test: function (s) { return landN(s, 'niespodzianki') >= 15; } },
    { id: 'all_types', name: 'Znawcy wszystkich kart', desc: 'Zagrajcie każdy z 8 rodzajów kart.', icon: '🃏', test: function (s) { return count(s.perType) >= 8; } },
    { id: 'long_trip', name: 'Długa wyprawa', desc: 'Zagrajcie 15 kart w jednej przygodzie.', icon: '🏔️', test: function (s) { return s.longestSession >= 15; } },
    { id: 'first_memory', name: 'Pierwsze wspomnienie', desc: 'Zapiszcie pierwsze wspomnienie.', icon: '📖', test: function (s) { return s.memories >= 1; } },
    { id: 'treasury', name: 'Skarbiec wspomnień', desc: 'Zapiszcie 10 wspomnień.', icon: '💎', test: function (s) { return s.memories >= 10; } },
    { id: 'creators', name: 'Twórcy kart', desc: 'Stwórzcie własną kartę.', icon: '✏️', test: function (s) { return s.customMade >= 1; } },
    { id: 'daily1', name: 'Karta dnia', desc: 'Odkryjcie pierwszą kartę dnia.', icon: '☀️', test: function (s) { return count(s.dailyDays) >= 1; } },
    { id: 'daily7', name: 'Siedem kart dnia', desc: 'Odkryjcie kartę dnia w 7 różnych dniach.', icon: '🌈', test: function (s) { return count(s.dailyDays) >= 7; } }
  ];
  function evaluateBadges(stats, owned) {
    owned = owned || {};
    var fresh = [];
    BADGES.forEach(function (b) { if (!owned[b.id] && b.test(stats)) fresh.push(b); });
    return fresh;
  }

  /* ---------- Walidacja importu ---------- */
  var MAX_TEXT = 4000;
  function str(v, max) { return typeof v === 'string' ? v.slice(0, max || MAX_TEXT) : ''; }
  function isImg(v) { return typeof v === 'string' && v.length < 15000000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v); }
  function validateImport(data, validLands, validTypes) {
    var errors = [];
    if (!data || typeof data !== 'object') return { ok: false, errors: ['Plik nie zawiera danych gry.'] };
    if (data.app !== 'tatasyn') errors.push('To nie jest kopia zapasowa gry TATA & SYN.');
    if (typeof data.format !== 'number' || data.format > 1) errors.push('Nieobsługiwana wersja kopii zapasowej.');
    if (errors.length) return { ok: false, errors: errors };
    var lands = new Set(validLands), types = new Set(validTypes);
    var memories = [], custom = [], skipped = 0;
    (Array.isArray(data.memories) ? data.memories : []).forEach(function (m) {
      if (!m || typeof m !== 'object' || typeof m.id !== 'string') { skipped++; return; }
      var photo = isImg(m.photo) ? m.photo : null;
      var thumb = isImg(m.thumb) ? m.thumb : null;
      memories.push({
        id: str(m.id, 80), date: str(m.date, 30) || new Date().toISOString(),
        cardId: str(m.cardId, 80), land: lands.has(m.land) ? m.land : '',
        question: str(m.question), answerKid: str(m.answerKid), answerDad: str(m.answerDad),
        notes: str(m.notes), caption: str(m.caption, 300), photo: photo, thumb: thumb
      });
    });
    (Array.isArray(data.custom) ? data.custom : []).forEach(function (c) {
      if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !str(c.text).trim()) { skipped++; return; }
      custom.push({
        id: str(c.id, 80), custom: true, title: str(c.title, 80) || 'Moja karta', text: str(c.text, 600),
        extra: str(c.extra, 600), instruction: str(c.instruction, 600),
        land: lands.has(c.land) ? c.land : 'niespodzianki', type: types.has(c.type) ? c.type : 'W',
        created: str(c.created, 30)
      });
    });
    return { ok: true, errors: [], memories: memories, custom: custom, skipped: skipped,
      settings: data.settings && typeof data.settings === 'object' ? data.settings : null,
      stats: data.stats && typeof data.stats === 'object' ? data.stats : null,
      badges: data.badges && typeof data.badges === 'object' ? data.badges : null };
  }

  /* Łączenie statystyk przy imporcie – nigdy nie zmniejsza wartości */
  function mergeStats(a, b) {
    var out = JSON.parse(JSON.stringify(a || emptyStats()));
    if (!b) return out;
    ['cardsPlayed', 'sessions', 'memories', 'customMade', 'longestSession', 'stars'].forEach(function (k) {
      if (typeof b[k] === 'number' && b[k] > (out[k] || 0)) out[k] = Math.floor(b[k]);
    });
    ['perLand', 'perType'].forEach(function (k) {
      var src = b[k] || {};
      Object.keys(src).forEach(function (x) { if (typeof src[x] === 'number' && src[x] > (out[k][x] || 0)) out[k][x] = Math.floor(src[x]); });
    });
    ['unique', 'dailyDays'].forEach(function (k) {
      var src = b[k] || {};
      Object.keys(src).forEach(function (x) { if (typeof x === 'string' && x.length < 40) out[k][x] = 1; });
    });
    return out;
  }

  /* Podstawienie imienia */
  function personalize(text, kidName) {
    return String(text || '').replace(/\{S\}/g, kidName || 'synek');
  }

  /* Normalizacja do wykrywania duplikatów */
  function normalizeText(t) {
    return String(t).toLowerCase().replace(/\{s\}/g, '').replace(/[^a-ząćęłńóśźż0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  var api = {
    mulberry32: mulberry32, hashString: hashString, shuffle: shuffle,
    LENGTHS: LENGTHS, resolveLength: resolveLength,
    pickNext: pickNext, createSession: createSession, sessionPool: sessionPool, sessionDone: sessionDone,
    turnSequence: turnSequence, localDateKey: localDateKey, dailyCard: dailyCard,
    emptyStats: emptyStats, recordCard: recordCard, BADGES: BADGES, evaluateBadges: evaluateBadges,
    validateImport: validateImport, mergeStats: mergeStats, personalize: personalize, normalizeText: normalizeText
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TS_ENGINE = api;
})(this);
