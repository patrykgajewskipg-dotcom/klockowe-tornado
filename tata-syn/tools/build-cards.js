#!/usr/bin/env node
/* Generuje js/cards.js z plików cards-src/*.txt. Uruchom: node tools/build-cards.js */
'use strict';
const fs = require('fs');
const path = require('path');
const { LANDS, TYPES } = require('../js/lands.js');

const root = path.join(__dirname, '..');
const cards = [];
const errors = [];

for (const land of LANDS) {
  const file = path.join(root, 'cards-src', land.file + '.txt');
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  let n = 0;
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const parts = line.split('|');
    if (parts.length < 3 || parts.length > 4) { errors.push(`${land.file}:${i + 1} zła liczba pól`); return; }
    const [type, title, text, extra] = parts.map(s => (s || '').trim());
    if (!TYPES[type]) errors.push(`${land.file}:${i + 1} nieznany typ ${type}`);
    n++;
    const card = { id: land.prefix + '-' + String(n).padStart(3, '0'), land: land.id, type, title, text };
    if (extra) card.extra = extra;
    cards.push(card);
  });
  if (n !== land.expected) errors.push(`${land.name}: ${n} kart, oczekiwano ${land.expected}`);
}

if (cards.length !== 500) errors.push(`Łącznie ${cards.length} kart, oczekiwano 500`);
if (errors.length) { console.error('BŁĘDY:\n' + errors.join('\n')); process.exit(1); }

const out = '/* PLIK GENEROWANY – edytuj cards-src/*.txt i uruchom node tools/build-cards.js */\n' +
  '(function (root) {\n  var CARDS = ' + JSON.stringify(cards, null, 0).replace(/\},\{/g, '},\n{') + ';\n' +
  "  if (typeof module !== 'undefined' && module.exports) module.exports = CARDS; else root.TS_CARDS = CARDS;\n})(this);\n";
fs.writeFileSync(path.join(root, 'js', 'cards.js'), out);
console.log(`OK: zapisano ${cards.length} kart do js/cards.js`);
