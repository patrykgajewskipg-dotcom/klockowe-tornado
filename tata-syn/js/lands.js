/* TATA & SYN – metadane krain i typów kart */
(function (root) {
  'use strict';
  var LANDS = [
    { id: 'serca', prefix: 'SER', file: 'serca', name: 'Królestwo Serc', expected: 70,
      desc: 'Miłość, bliskość, emocje i wzajemne wsparcie.',
      c1: '#ff7a9c', c2: '#b3245c', glow: '#ffc2d4', x: 50.0, y: 15.0 },
    { id: 'smiech', prefix: 'SMI', file: 'smiech', name: 'Wyspa Śmiechu', expected: 70,
      desc: 'Absurd, wygłupy i śmieszne historie.',
      c1: '#ffd24a', c2: '#e07b00', glow: '#fff0a8', x: 76.9, y: 25.3 },
    { id: 'marzenia', prefix: 'MAR', file: 'marzenia', name: 'Kraina Marzeń', expected: 65,
      desc: 'Marzenia, fantazja, podróże i wspólne plany.',
      c1: '#a98bff', c2: '#4b2fb8', glow: '#dcd0ff', x: 88.0, y: 50.0 },
    { id: 'wspomnienia', prefix: 'WSP', file: 'wspomnienia', name: 'Dolina Wspomnień', expected: 60,
      desc: 'Wspólne chwile, przygody i rodzinne wspomnienia.',
      c1: '#ffb07a', c2: '#a8501c', glow: '#ffe0c4', x: 76.9, y: 74.7 },
    { id: 'druzyna', prefix: 'DRU', file: 'druzyna', name: 'Wyspa Drużyny', expected: 65,
      desc: 'Współpraca, budowanie i małe wyzwania.',
      c1: '#5fe0a8', c2: '#137a55', glow: '#c4ffe4', x: 50.0, y: 85.0 },
    { id: 'akademia', prefix: 'AKA', file: 'akademia', name: 'Akademia Poznania', expected: 60,
      desc: 'Zainteresowania i poznawanie siebie nawzajem.',
      c1: '#6cc8ff', c2: '#1d5fa8', glow: '#cdeeff', x: 23.1, y: 74.7 },
    { id: 'bohaterowie', prefix: 'BOH', file: 'bohaterowie', name: 'Świat Bohaterów', expected: 55,
      desc: 'Supermoce, odwaga i odgrywanie ról.',
      c1: '#ff6a5a', c2: '#9e1f2a', glow: '#ffc8c0', x: 12.0, y: 50.0 },
    { id: 'niespodzianki', prefix: 'NIE', file: 'niespodzianki', name: 'Kraina Niespodzianek', expected: 55,
      desc: 'Losowe wyzwania i spontaniczne zabawy.',
      c1: '#ff8ae6', c2: '#2bb5c9', glow: '#ffd6f6', x: 23.1, y: 25.3 }
  ];

  /* who: kolejność tur. 'turns' = najpierw jedna osoba, potem druga; 'dad'; 'kid'; 'together' */
  var TYPES = {
    W: { code: 'W', name: 'Karta wspólna', short: 'Wspólna', icon: 'two', who: 'turns',
         hint: 'Odpowiadacie obaj – po kolei, a potem możecie pogadać.' },
    T: { code: 'T', name: 'Karta taty', short: 'Taty', icon: 'dad', who: 'dad',
         hint: 'Teraz odpowiada tata.' },
    S: { code: 'S', name: 'Karta synka', short: 'Synka', icon: 'kid', who: 'kid',
         hint: 'Teraz odpowiada synek.' },
    D: { code: 'D', name: 'Karta dwóch odpowiedzi', short: 'Dwie odpowiedzi', icon: 'pair', who: 'turns',
         hint: 'Każdy odpowiada po swojemu. Na koniec porównajcie odpowiedzi!' },
    Z: { code: 'Z', name: 'Karta zadania', short: 'Zadanie', icon: 'task', who: 'together',
         hint: 'Wykonajcie to razem.' },
    Y: { code: 'Y', name: 'Karta wyobraźni', short: 'Wyobraźnia', icon: 'idea', who: 'together',
         hint: 'Wymyślajcie razem – każdy pomysł jest dobry.' },
    N: { code: 'N', name: 'Karta niespodzianki', short: 'Niespodzianka', icon: 'gift', who: 'together',
         hint: 'Niespodzianka! Zróbcie to razem.' },
    B: { code: 'B', name: 'Karta bliskości', short: 'Bliskość', icon: 'heart', who: 'together',
         hint: 'Rozmowa albo gest – tylko jeśli obaj macie ochotę.' }
  };

  var api = { LANDS: LANDS, TYPES: TYPES, TYPE_CODES: Object.keys(TYPES) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TS_META = api;
})(this);
