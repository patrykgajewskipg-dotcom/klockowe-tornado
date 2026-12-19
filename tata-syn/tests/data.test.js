/* Testy danych kart: node --test tests/ */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const CARDS = require('../js/cards.js');
const { LANDS, TYPES } = require('../js/lands.js');
const E = require('../js/engine.js');

test('dokładnie 500 kart', () => assert.strictEqual(CARDS.length, 500));

test('liczba kart w każdej krainie zgodna z briefem', () => {
  const expected = { serca: 70, smiech: 70, marzenia: 65, wspomnienia: 60, druzyna: 65, akademia: 60, bohaterowie: 55, niespodzianki: 55 };
  for (const l of LANDS) assert.strictEqual(CARDS.filter(c => c.land === l.id).length, expected[l.id], l.name);
  assert.strictEqual(Object.values(expected).reduce((a, b) => a + b, 0), 500);
});

test('unikalne i poprawne identyfikatory', () => {
  const ids = new Set();
  for (const c of CARDS) {
    assert.match(c.id, /^[A-Z]{3}-\d{3}$/, c.id);
    assert.ok(!ids.has(c.id), 'duplikat ID ' + c.id);
    ids.add(c.id);
  }
});

test('poprawne kategorie i typy', () => {
  const lands = new Set(LANDS.map(l => l.id));
  for (const c of CARDS) {
    assert.ok(lands.has(c.land), c.id + ' kraina');
    assert.ok(TYPES[c.type], c.id + ' typ ' + c.type);
  }
});

test('każdy z 8 typów kart występuje', () => {
  for (const t of Object.keys(TYPES)) assert.ok(CARDS.some(c => c.type === t), 'brak typu ' + t);
});

test('brak pustych pytań i tytułów', () => {
  for (const c of CARDS) {
    assert.ok(c.title && c.title.trim().length >= 2, c.id + ' tytuł');
    assert.ok(c.text && c.text.trim().length >= 10, c.id + ' treść');
  }
});

test('brak duplikatów treści (dokładnych i bardzo podobnych)', () => {
  const norm = CARDS.map(c => ({ id: c.id, n: E.normalizeText(c.text) }));
  const seen = new Map();
  for (const x of norm) { assert.ok(!seen.has(x.n), `duplikat: ${x.id} = ${seen.get(x.n)}`); seen.set(x.n, x.id); }
  // podobieństwo Jaccarda na słowach – zbyt podobne pytania
  const sets = norm.map(x => ({ id: x.id, s: new Set(x.n.split(' ').filter(w => w.length > 2)) }));
  const similar = [];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
    const a = sets[i].s, b = sets[j].s; if (a.size < 3 || b.size < 3) continue;
    let inter = 0; a.forEach(w => { if (b.has(w)) inter++; });
    const jac = inter / (a.size + b.size - inter);
    if (jac >= 0.85) similar.push(`${sets[i].id}~${sets[j].id} (${jac.toFixed(2)})`);
  }
  assert.deepStrictEqual(similar, [], 'zbyt podobne karty');
});

test('brak duplikatów tytułów w obrębie krainy', () => {
  for (const l of LANDS) {
    const t = new Map();
    for (const c of CARDS.filter(c => c.land === l.id)) {
      const k = c.title.toLowerCase();
      assert.ok(!t.has(k), `${l.name}: powtórzony tytuł „${c.title}” (${t.get(k)}, ${c.id})`);
      t.set(k, c.id);
    }
  }
});

test('bezpieczeństwo emocjonalne – brak zakazanych motywów', () => {
  const banned = [
    /\bmam[aęyie]\b|\bmamą\b|\bmamie\b/i,           // brak porównań / wybierania między rodzicami
    /kogo bardziej|bardziej kochasz|bardziej lubisz.*czy/i,
    /sekret|nie mów nikomu|tajemnic[aęy] przed/i,     // nie sugeruj ukrywania
    /kłóc|rozwod|rozstani|kłótni/i,                    // konflikty dorosłych
    /twoja wina|przez ciebie|zawiodłeś/i,              // poczucie winy
    /musisz się przytulić|przytul (się|mnie)!/i,       // wymuszony kontakt
    /tata (jest )?smutny przez|tata cierpi/i
  ];
  const all = CARDS.map(c => ({ id: c.id, t: [c.title, c.text, c.extra || ''].join(' ') }));
  for (const c of all) for (const re of banned) assert.ok(!re.test(c.t), `${c.id}: „${c.t}” narusza zasadę ${re}`);
});

test('karty bliskości są dobrowolne (gesty fizyczne z zastrzeżeniem)', () => {
  for (const c of CARDS.filter(c => 'BZN'.includes(c.type) && /przytul|masaż/i.test(c.text + (c.extra || '')))) {
    assert.ok(/jeśli|można też|chcecie|ochotę/i.test(c.text + ' ' + (c.extra || '')), c.id + ' gest fizyczny musi być dobrowolny');
  }
});

test('pytania są krótkie (dostosowane do 6-latka)', () => {
  for (const c of CARDS) {
    const words = c.text.split(/\s+/).length;
    assert.ok(words <= 22, `${c.id} ma ${words} słów`);
  }
});

test('tata też odpowiada i przyznaje się do błędów/emocji', () => {
  assert.ok(CARDS.filter(c => c.type === 'T').length >= 40);
  assert.ok(CARDS.some(c => c.type === 'T' && /błęd/i.test(c.text)));
  assert.ok(CARDS.some(c => c.type === 'T' && /płak|zły|bałeś/i.test(c.text)));
});

test('są karty o prośbie o pomoc, smutku, złości i potrzebach', () => {
  const t = CARDS.map(c => c.text).join(' ');
  for (const re of [/poprosić tatę o pomoc/i, /smutn/i, /zły|złoś/i, /potrzebujesz|potrzebuję/i]) assert.match(t, re);
});
