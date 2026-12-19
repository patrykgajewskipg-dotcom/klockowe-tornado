/* Testy logiki gry: node --test tests/ */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const CARDS = require('../js/cards.js');
const { LANDS, TYPES } = require('../js/lands.js');
const E = require('../js/engine.js');

function simulate(pool, n, seed, used, recent) {
  const rng = E.mulberry32(seed);
  const s = E.createSession({ mode: 'random', lengthId: 'endless', rng });
  used = used || new Set(); recent = recent || [];
  const out = [];
  for (let i = 0; i < n; i++) {
    const types = s.seen.map(id => pool.find(c => c.id === id).type);
    const last = pool.find(c => c.id === s.seen[s.seen.length - 1]);
    const r = E.pickNext(pool, { usedIds: used, recent, sessionSeen: new Set(s.seen), lastType: types[types.length - 1], prevType: types[types.length - 2], lastLand: last && last.land }, rng);
    if (r.cycleReset) pool.forEach(c => used.delete(c.id));
    s.seen.push(r.card.id); used.add(r.card.id); recent.push(r.card.id);
    out.push(r.card);
  }
  return out;
}

test('losowanie: brak powtórek w sesji (100 kart)', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const out = simulate(CARDS, 100, seed);
    assert.strictEqual(new Set(out.map(c => c.id)).size, 100);
  }
});

test('losowanie: brak natychmiastowych powtórek nawet w małej talii', () => {
  const pool = CARDS.filter(c => c.land === 'bohaterowie').slice(0, 5);
  const used = new Set(), recent = [];
  let prev = null;
  for (let i = 0; i < 60; i++) {
    const r = E.pickNext(pool, { usedIds: used, recent, sessionSeen: new Set(), exclude: prev }, E.mulberry32(i + 1));
    assert.notStrictEqual(r.card.id, prev, 'natychmiastowa powtórka');
    used.add(r.card.id); recent.push(r.card.id); prev = r.card.id;
  }
});

test('losowanie: mieszanie typów kart (rzadkie powtórzenia typu z rzędu)', () => {
  const out = simulate(CARDS, 200, 7);
  let same = 0;
  for (let i = 1; i < out.length; i++) if (out[i].type === out[i - 1].type) same++;
  assert.ok(same / out.length < 0.05, 'zbyt wiele powtórzeń typu: ' + same);
  assert.strictEqual(new Set(out.map(c => c.type)).size, 8);
});

test('losowanie: tryb losowy miesza krainy', () => {
  const out = simulate(CARDS, 80, 3);
  let same = 0;
  for (let i = 1; i < out.length; i++) if (out[i].land === out[i - 1].land) same++;
  assert.ok(same < 8, 'za często ta sama kraina z rzędu: ' + same);
  assert.strictEqual(new Set(out.map(c => c.land)).size, 8);
});

test('losowanie: zapamiętywanie wykorzystanych kart między sesjami', () => {
  const used = new Set(), recent = [];
  const first = simulate(CARDS, 250, 11, used, recent);
  const second = simulate(CARDS, 250, 12, used, recent);
  const all = new Set(first.concat(second).map(c => c.id));
  assert.strictEqual(all.size, 500, 'przez 500 losowań każda karta powinna wypaść raz');
});

test('losowanie: reset cyklu po wyczerpaniu talii', () => {
  const pool = CARDS.filter(c => c.land === 'akademia');
  const used = new Set(pool.map(c => c.id));
  const r = E.pickNext(pool, { usedIds: used, recent: [], sessionSeen: new Set() }, E.mulberry32(5));
  assert.ok(r.card && r.cycleReset);
});

test('tryb „Wybierz krainę” – pula tylko z wybranych krain', () => {
  const s = E.createSession({ mode: 'lands', lands: ['serca', 'smiech'], lengthId: 'short' });
  const pool = E.sessionPool(CARDS, s);
  assert.strictEqual(pool.length, 140);
  assert.ok(pool.every(c => c.land === 'serca' || c.land === 'smiech'));
  const out = simulate(pool, 30, 9);
  assert.ok(out.every(c => c.land === 'serca' || c.land === 'smiech'));
});

test('tryb losowy – pula ze wszystkich kart', () => {
  const s = E.createSession({ mode: 'random', lengthId: 'endless' });
  assert.strictEqual(E.sessionPool(CARDS, s).length, 500);
});

test('długości sesji', () => {
  assert.strictEqual(E.resolveLength('short'), 5);
  assert.strictEqual(E.resolveLength('long'), 15);
  assert.strictEqual(E.resolveLength('endless'), null);
  for (let i = 0; i < 200; i++) { const n = E.resolveLength('random', E.mulberry32(i)); assert.ok(n >= 6 && n <= 12); }
  const s = E.createSession({ mode: 'random', lengthId: 'short' });
  s.played = 4; assert.ok(!E.sessionDone(s)); s.played = 5; assert.ok(E.sessionDone(s));
  const e = E.createSession({ mode: 'random', lengthId: 'endless' }); e.played = 999; assert.ok(!E.sessionDone(e));
});

test('kolejność tur', () => {
  assert.deepStrictEqual(E.turnSequence('W', 'turns', 'kid', 0), ['kid', 'dad']);
  assert.deepStrictEqual(E.turnSequence('D', 'turns', 'dad', 0), ['dad', 'kid']);
  assert.deepStrictEqual(E.turnSequence('D', 'turns', 'alternate', 1), ['dad', 'kid']);
  assert.deepStrictEqual(E.turnSequence('D', 'turns', 'alternate', 2), ['kid', 'dad']);
  assert.deepStrictEqual(E.turnSequence('T', 'dad'), ['dad']);
  assert.deepStrictEqual(E.turnSequence('S', 'kid'), ['kid']);
  assert.deepStrictEqual(E.turnSequence('Z', 'together'), ['both']);
});

test('karta dnia – stała dla daty, zmienna między dniami, lokalna data', () => {
  const a = E.dailyCard(CARDS, '2026-12-19'), b = E.dailyCard(CARDS, '2026-12-19');
  assert.strictEqual(a.id, b.id);
  const days = new Set();
  for (let d = 1; d <= 28; d++) days.add(E.dailyCard(CARDS, '2027-02-' + String(d).padStart(2, '0')).id);
  assert.ok(days.size >= 20);
  assert.strictEqual(E.localDateKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('statystyki i odznaki', () => {
  const st = E.emptyStats();
  assert.deepStrictEqual(E.evaluateBadges(st, {}).map(b => b.id), []);
  for (let i = 0; i < 15; i++) E.recordCard(st, CARDS.filter(c => c.land === 'smiech')[i]);
  st.sessions = 1;
  const ids = E.evaluateBadges(st, {}).map(b => b.id);
  assert.ok(ids.includes('first_adventure') && ids.includes('laugh') && ids.includes('ten') && ids.includes('first_land'));
  assert.ok(!ids.includes('hundred'));
  const owned = {}; ids.forEach(i => { owned[i] = 1; });
  assert.deepStrictEqual(E.evaluateBadges(st, owned), [], 'odznaki nie są przyznawane dwa razy');
  assert.strictEqual(st.stars, 15);
  assert.strictEqual(new Set(E.BADGES.map(b => b.id)).size, E.BADGES.length);
});

test('import: walidacja i sanityzacja', () => {
  const lands = LANDS.map(l => l.id), types = Object.keys(TYPES);
  assert.strictEqual(E.validateImport(null, lands, types).ok, false);
  assert.strictEqual(E.validateImport({ app: 'inna' , format: 1 }, lands, types).ok, false);
  assert.strictEqual(E.validateImport({ app: 'tatasyn', format: 99 }, lands, types).ok, false);
  const v = E.validateImport({ app: 'tatasyn', format: 1,
    memories: [{ id: 'm1', question: 'Q', answerKid: 'A', land: 'serca', photo: 'data:image/jpeg;base64,AAAA' },
      { id: 'm2', land: 'zła', photo: 'javascript:alert(1)' }, 'śmieć', { noid: 1 }],
    custom: [{ id: 'c1', text: 'Pytanie?', land: 'xxx', type: 'Q' }, { id: 'c2', text: '   ' }] }, lands, types);
  assert.ok(v.ok);
  assert.strictEqual(v.memories.length, 2);
  assert.strictEqual(v.memories[0].photo, 'data:image/jpeg;base64,AAAA');
  assert.strictEqual(v.memories[1].photo, null);
  assert.strictEqual(v.memories[1].land, '');
  assert.strictEqual(v.custom.length, 1);
  assert.strictEqual(v.custom[0].land, 'niespodzianki');
  assert.strictEqual(v.custom[0].type, 'W');
  assert.strictEqual(v.skipped, 3);
});

test('eksport → import zachowuje dane (round-trip)', () => {
  const lands = LANDS.map(l => l.id), types = Object.keys(TYPES);
  const data = { app: 'tatasyn', format: 1, memories: [{ id: 'm-1', date: '2026-12-19T10:00:00.000Z', question: 'Co?', answerKid: 'Dino', answerDad: 'Rakieta', notes: 'n', caption: 'c', land: 'marzenia', cardId: 'MAR-001', photo: null, thumb: null }],
    custom: [{ id: 'MOJ-1', custom: true, title: 'T', text: 'Pytanie {S}?', extra: 'e', instruction: 'i', land: 'serca', type: 'B', created: '2026-12-19' }],
    stats: { cardsPlayed: 5, perLand: { serca: 5 }, unique: { 'SER-001': 1 } } };
  const v = E.validateImport(JSON.parse(JSON.stringify(data)), lands, types);
  assert.deepStrictEqual(v.memories[0], data.memories[0]);
  assert.deepStrictEqual(v.custom[0], data.custom[0]);
  const merged = E.mergeStats(E.emptyStats(), v.stats);
  assert.strictEqual(merged.cardsPlayed, 5);
  assert.strictEqual(E.mergeStats(Object.assign(E.emptyStats(), { cardsPlayed: 50 }), v.stats).cardsPlayed, 50, 'import nie zmniejsza postępów');
});

test('personalizacja imienia', () => {
  assert.strictEqual(E.personalize('Co {S} robi dobrze?', 'Czarek'), 'Co Czarek robi dobrze?');
  assert.strictEqual(E.personalize('{S}', ''), 'synek');
});
