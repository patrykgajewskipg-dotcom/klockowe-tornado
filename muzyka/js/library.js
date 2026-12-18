/* Mini Music Maker – biblioteka kafelków, nastroje, zestawy startowe, losowanie.
   Kafelek = wzór na 1 takt (16 kroków) albo 2 takty (32 kroki, wersja zmienia się co drugi takt).
   Dźwięki strojone zapisane są jako stopnie akordu, więc wszystko zawsze do siebie pasuje:
     c0 c1 c2 c3 = pryma, tercja, kwinta, oktawa bieżącego akordu;  p0.. = stopień pentatoniki;  v = cały akord
   Zapis nuty: krok + wysokość + :długość (+ ,głośność w dziesiątych) */
(function (root) {
'use strict';
const CATS = [
  { id: 'drums', n: 'Perkusja', col: '#ff6259', lt: '#ff9a8f', dk: '#c22f2c' },
  { id: 'bass', n: 'Bas', col: '#ff9d2e', lt: '#ffc57a', dk: '#c46200' },
  { id: 'inst', n: 'Instrumenty', col: '#ffd93d', lt: '#fff0a0', dk: '#c49600' },
  { id: 'syn', n: 'Syntezatory', col: '#4fdc7c', lt: '#a5f5bd', dk: '#159447' },
  { id: 'fx', n: 'Efekty', col: '#45c4ff', lt: '#a5e4ff', dk: '#0b7fb8' },
  { id: 'voc', n: 'Głosy', col: '#ff86cf', lt: '#ffc0e6', dk: '#c23b8c' },
  { id: 'my', n: 'Moje', col: '#dff3f0', lt: '#ffffff', dk: '#8fb4b6' },
  { id: 'vox', n: 'Wokale', col: '#b48cff', lt: '#dcc8ff', dk: '#6f45c4' },
];
/* k: klucz, n: nazwa, l: warstwy, rv/dl: pogłos i echo, ch: nowy dźwięk wycisza stary (długie efekty) */
const T = (c, k, n, l, o) => Object.assign({ c, k, n, l, rv: 0, dl: 0, g: 1 }, o);
const TILES = [
  T(0, 'kick', 'Stopa', [['kick', 'x...x...x...x...']]),
  T(0, 'snare', 'Werbel', [['snare', '....x.......x..-....x.....-.x.-.']], { rv: .12 }),
  T(0, 'clap', 'Klaskanie', [['clap', '....x.......x.......x.......x.oo']], { rv: .18 }),
  T(0, 'hat', 'Hi-hat', [['hat', 'x-o-x-o-x-o-x-o-x-o-x-o-x-o-xxo-'], ['hatO', '..............o.................']]),
  T(0, 'crash', 'Talerz', [['crash', 'x...............']], { rv: .2, ch: 1 }),
  T(0, 'toms', 'Tomy', [['tomH', 'x.x.............xx..............'], ['tomM', '....x.x.............xx..........'], ['tomL', '........x..x..x.........xx.xx.x.']], { rv: .15 }),
  T(0, 'tamb', 'Tamburyn', [['tamb', 'o-x-o-x-o-x-o-x-']], { rv: .08 }),
  T(0, 'rock', 'Rytm rock', [['kickR', 'x.....x.x.......x.....x.x.x.....'], ['snare', '....x.......x.......x.......x..o'], ['hat', 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x...'], ['hatO', '..............................o.']], { rv: .1 }),
  T(0, 'hip', 'Rytm hip-hop', [['kickH', 'x......x..x.....x..x....-.x.....'], ['snareH', '....x.......x.......x.......x..-'], ['hat', 'x.o.x.oox.o.x.o.x.o.x.o.xxo.x.o.']], { rv: .06 }),
  T(0, 'disco', 'Rytm disco', [['kick', 'x...x...x...x...'], ['clap', '....x.......x...'], ['hatO', '..o...o...o...o.'], ['shaker', 'o-.-o-.-o-.-o-.-']], { rv: .08 }),

  T(1, 'bel', 'Bas elektro', [['ebass', 33, '2c0:2 6c0:2 10c0:2 14c0:2 18c0:2 22c0:2 26c0:2 30c2:1 31c3:1']]),
  T(1, 'bgu', 'Gitara basowa', [['fbass', 31, '0c0:3 6c0:2,8 8c2:2 11c3:2 14c2:2,8 16c0:3 22c0:2,8 24c3:2 26c2:2 28c0:2 30c2:2,8']]),
  T(1, 'bsu', 'Subbas', [['sub', 31, '0c0:6 10c0:5,9 16c0:6 26c0:3,9 30c2:2,8']], { ch: 1 }),
  T(1, 'boc', 'Bas disco', [['ebass', 31, '0c0:2 2c3:1,8 4c0:2 6c3:1,8 8c0:2 10c3:1,8 12c0:2 14c3:1,8']]),
  T(1, 'bac', 'Kwaśny bas', [['acid', 33, '0c0:1 2c0:1,7 3c3:1 4c0:1,7 6c2:1 7c0:1,6 8c0:1 10c3:1 11c0:1,7 12c4:1,8 14c2:1 15c3:1,7']], { dl: .1 }),
  T(1, 'bmo', 'Potwór', [['growl', 33, '0c0:4 4c0:2 6c0:2 8c0:4 12c0:2 14c3:2 16c0:3 19c0:3 22c0:2 24c0:2 26c0:2 28c0:4']]),
  T(1, 'bro', 'Bas rock', [['pbass', 28, '0c0:2 2c0:2,8 4c0:2 6c0:2,8 8c0:2 10c0:2,8 12c0:2 14c2:2,8']]),
  T(1, 'bfu', 'Bas funky', [['slap', 33, '0c0:2 3c0:1,6 4c3:1 7c0:1,7 8c0:1 10c3:1 11c2:1,7 14c0:1,8 15c3:1 16c0:2 19c3:1 20c0:1,6 22c2:1 24c0:1 26c3:1 27c0:1,7 30c2:1 31c3:1']]),
  T(1, 'btu', 'Tuba', [['tuba', 33, '0c0:3 4c2:2,7 8c0:3 12c2:2,7']], { rv: .1 }),
  T(1, 'bsp', 'Kontrabas', [['ubass', 31, '0c0:4 4c1:4,9 8c2:4 12c3:4,9 16c3:4 20c2:4,9 24c1:4 28c2:4,9']], { rv: .06 }),

  T(2, 'pch', 'Pianino', [['piano', 55, '0v:5 6v:2,7 8v:4,9 14v:2,7'], ['piano', 43, '0c0:8,8 8c0:8,7']], { rv: .16 }),
  T(2, 'pme', 'Melodia', [['piano', 69, '0c2:2 2c3:2,8 4c1:4 10c0:2,8 12c2:4 16c3:2 18c2:2,8 20c1:2 22c2:2 24c0:6']], { rv: .22, dl: .08 }),
  T(2, 'gac', 'Gitara', [['guitar', 52, '0v:4 4v:2,6 6v:2,8 10v:2,8 12v:2,7 14v:2,8'], ['guitar', 40, '0c0:8,9 8c2:6,6']], { rv: .12, st: .011 }),
  T(2, 'gel', 'Gitara rock', [['power', 40, '0c0:4 6c0:2,8 8c0:4 14c0:2 16c0:4 22c0:2,8 24c0:6'], ['mute', 40, '4c0:1,8 5c0:1,6 12c0:1,8 13c0:1,6 20c0:1,8 21c0:1,6 30c0:1,8 31c0:1,7']], { rv: .1 }),
  T(2, 'gso', 'Solówka', [['solo', 64, '0c2:3 3p3:1 4c3:4 8c2:2 10c1:2 12c0:4 16c0:1 17c1:1 18c2:2 20c3:2 22c4:2 24c3:8']], { rv: .2, dl: .22 }),
  T(2, 'str', 'Smyczki', [['strings', 55, '0v:16'], ['strings', 43, '0c0:16,8']], { rv: .28 }),
  T(2, 'piz', 'Skubane', [['pizz', 60, '0c0:1 2c1:1,7 4c2:1 6c1:1,7 8c3:1 10c2:1,7 12c1:1 14c2:1,7 16c3:1 18c2:1,7 20c1:1 22c2:1,7 24c0:1 28c0:1 30c2:1,8']], { rv: .25 }),
  T(2, 'trb', 'Trąbki', [['brass', 58, '0v:2 3v:1,8 6v:3 16v:1 18v:1,8 20v:2 26v:2,8 28v:4']], { rv: .2 }),
  T(2, 'mar', 'Marimba', [['marimba', 65, '0c0:1 2c2:1 3c1:1,7 4c3:1 6c2:1 8c1:1 10c3:1 11c2:1,7 12c4:1 14c2:1']], { rv: .16 }),
  T(2, 'box', 'Pozytywka', [['musicbox', 76, '0c2:2 4c0:2,8 6c1:2 8c3:4 12c2:2,8 14c1:2,8 16c0:2 18c1:2,8 20c2:4 24c3:2 26c4:2,8 28c2:4']], { rv: .35, dl: .1 }),

  T(3, 'led', 'Lead', [['lead', 64, '0c0:3 3c2:3 6c3:2 8c2:4 12c1:2 14c0:2 16c3:3 19c2:3 22c1:2 24c2:6']], { rv: .15, dl: .25 }),
  T(3, 'arp', 'Arpeggio', [['pluck', 57, '0c0:1 1c1:1,7 2c2:1,8 3c3:1,7 4c4:1 5c3:1,7 6c2:1,8 7c1:1,7 8c0:1 9c1:1,7 10c2:1,8 11c3:1,7 12c5:1 13c4:1,7 14c3:1,8 15c2:1,7']], { rv: .15, dl: .2 }),
  T(3, 'pad', 'Chmura', [['pad', 55, '0v:16'], ['pad', 45, '0c0:16,7']], { rv: .35 }),
  T(3, 'ret', 'Retro', [['lead', 57, '0c0:1 2c0:1,7 3c0:1,7 6c2:1 8c0:1 10c0:1,7 11c3:1 14c2:1 16c0:1 18c0:1,7 19c0:1,7 22c1:1 24c2:1 26c1:1,7 27c0:1 30c3:1'], ['bell', 69, '0c0:2,3 8c2:2,3']], { dl: .25 }),
  T(3, 'sup', 'Supersaw', [['saw', 57, '0v:3 3v:3 6v:3,9 10v:2 12v:3 16v:3 19v:3 22v:2,9 24v:1 26v:1 28v:3']], { rv: .2, dl: .08 }),
  T(3, 'dzw', 'Dzwonki', [['bell', 69, '0c3:3 3c2:3,8 6c0:4 12c1:4,8 16c4:3 19c3:3,8 22c2:8']], { rv: .35, dl: .25 }),
  T(3, 'plu', 'Krople', [['pluck', 69, '0c0:1 3c2:1 6c1:1 9c3:1,9 12c2:1 14c0:1,8 16c3:1 19c1:1 22c2:1 25c0:1,9 28c4:1 30c2:1,8']], { rv: .25, dl: .35 }),
  T(3, 'gra', 'Gra wideo', [['chip', 72, '0c0:1 1c1:1 2c2:1 3c3:1 6c2:2 8c3:1 9c2:1 10c1:1 12c0:2 14c2:1 16c3:1 17c2:1 18c3:1 19c4:1 22c3:2 24c1:1 25c2:1 26c1:1 28c0:4'], ['chip', 60, '0c0:2,5 4c0:2,5 8c0:2,5 12c0:2,5 16c0:2,5 20c0:2,5 24c0:2,5 28c0:2,5']], { dl: .08 }),
  T(3, 'org', 'Organy', [['organ', 57, '2v:1 5v:1,8 8v:1 11v:1,8 14v:1 18v:1 21v:1,8 24v:2 30v:1,8']], { rv: .14 }),
  T(3, 'fal', 'Fala', [['saw', 52, '0v:1,2 1v:1,4 2v:2,8 4v:1,2 5v:1,4 6v:2,8 8v:1,2 9v:1,4 10v:2,8 12v:1,2 13v:1,4 14v:2,8']], { rv: .2 }),

  T(4, 'las', 'Laser', [['laser', 'x..x..x.........x.x...x...x.....']], { rv: .15, dl: .25 }),
  T(4, 'boo', 'Wybuch', [['boom', 'x...............']], { rv: .3, ch: 1 }),
  T(4, 'tor', 'Tornado', [['tornado', 'x...............']], { rv: .15, ch: 1 }),
  T(4, 'ufo', 'Ufo', [['ufo', 'x...............']], { rv: .3, dl: .2, ch: 1 }),
  T(4, 'rob', 'Robot', [['robo', 50, '0c0:3 3c0:1 4c3:3 8c2:3 12c0:1 13c0:1 14c3:2 16c3:2 18c2:2 20c0:3 24c0:1 25c0:1 26c0:1 28c2:3']], { dl: .12 }),
  T(4, 'rak', 'Rakieta', [['riser', 'x...............']], { rv: .2, ch: 1 }),
  T(4, 'boi', 'Sprężyna', [['boing', 'x.......x.....x.x...x.......x...']], { rv: .1 }),
  T(4, 'bab', 'Bąbelki', [['drop1', 'x.....x....x..x...x.....x..x....'], ['drop2', '...x....x....x...x....x.......x.'], ['drop3', '....x.....x.........x....x..x...']], { rv: .25, dl: .25 }),
  T(4, 'mon', 'Moneta', [['coin', 'x...............x...x...........'], ['jump', '........x...x...........x..x....']], { dl: .15 }),
  T(4, 'bur', 'Burza', [['thunder', 'x...............']], { rv: .2, ch: 1 }),

  T(5, 'hej', 'Hej!', [['hej', 'x.......x.......x...x...........'], ['jupi', '........................x.......']], { rv: .22, dl: .12 }),
  T(5, 'wow', 'Łał!', [['wow', 'x...............x.......x.......']], { rv: .22, dl: .2 }),
  T(5, 'aaa', 'Chórek', [['aah', 57, '0v:16'], ['ooh', 50, '0c0:16,8']], { rv: .35 }),
  T(5, 'lal', 'La la la', [['la', 64, '0c0:2 2c1:2 4c2:4 8c1:2 10c0:2 12c1:4 16c2:2 18c2:2 20c3:4 24c2:2 26c1:2 28c0:4']], { rv: .22, dl: .08 }),
  T(5, 'dub', 'Dubi-du', [['doo', 60, '0c0:2 3c0:1,8 8c2:2 11c1:1,8 14c0:2 16c3:2 19c2:1,8 24c0:4'], ['bee', 60, '4c2:2 6c1:1,8 12c2:2 20c1:2 22c1:1,8']], { rv: .18 }),
  T(5, 'hah', 'Ha ha ha', [['ha1', 'x.......x.......x.x.............'], ['ha2', '..x.......x.........x.x.........'], ['ha3', '....x.......x...........x.x.x...']], { rv: .15 }),
  T(5, 'bbx', 'Beatbox', [['bbK', 'x.....x.x.......x..x..x...x.....'], ['bbS', '....x.......x.......x.......x.-.'], ['bbT', '..x.-.x-..x.-.x...x.-.x-..x.-.x.']], { rv: .06 }),
  T(5, 'kot', 'Kotek', [['miau', 'x...............x...............'], ['mrau', '........x...............x...x...']], { rv: .12 }),
  T(5, 'pie', 'Piesek', [['hau', 'x..x....x.......x..x....x.x.x...']], { rv: .12 }),
  T(5, 'zab', 'Żaba i kurka', [['kum', 'x...x...........x.x.............'], ['rech', '....................x...........'], ['kwa', '........x.x.x...........x..x..x.']], { rv: .12 }),
  /* ===== druga strona każdej kategorii (numery od 61, stare zapisy działają bez zmian) ===== */
  T(0, 'bon', 'Bongosy', [['bongoH', 'x..xx..x..x.x.x.x..xx..xx.x.x.xx'], ['bongoL', '..x...x.x..x...x..x...x...x..x..']], { rv: .12 }),
  T(0, 'cow', 'Cowbell', [['cowbell', 'x...x...x...x.x.x...x...x.x.x...']], { rv: .1 }),
  T(0, 'sha', 'Marakasy', [['shaker', 'x-o-x-o-x-o-x-oo']], { rv: .08 }),
  T(0, 'rid', 'Jazz', [['ride', 'x...x..ox...x..o'], ['hat', '....x.......x...'], ['snare', '.......-..........-.......-....-']], { rv: .14 }),
  T(0, 'trk', 'Trójkąt', [['tri', 'x...o...x...o.o.x...o...x.o.o...']], { rv: .2 }),
  T(0, 'gon', 'Gong', [['gong', 'x...............']], { rv: .25, ch: 1 }),
  T(0, 'trp', 'Rytm trap', [['kickH', 'x.....x...x.....x......x..x.....'], ['snareE', '........x...............x.......'], ['clap', '........x...............x.......'], ['hat', 'x.x.x.xxx.x.xxxxx.x.x.xxx.xxx.xx']], { rv: .08 }),
  T(0, 'sam', 'Samba', [['tomL', '....x..o....x.......x..o....x.x.'], ['shaker', 'x-oxx-oxx-oxx-ox'], ['agoH', 'x.x....x.x......x.x....x.x......'], ['agoL', '....x.x.....x.x.....x.x.....xx..']], { rv: .1 }),
  T(0, 'reg', 'Reggaeton', [['kick', 'x...x...x...x...'], ['snareE', '...x..x....x..x.'], ['shaker', 'o.o.o.o.o.o.o.o.']], { rv: .08 }),
  T(0, 'mrs', 'Marsz', [['snare', 'x..-x.x.x..-x-x-x.x.x.x.x-x-x-x-'], ['kickR', 'x.......x.......']], { rv: .16 }),

  T(1, 'bgm', 'Gumowy bas', [['fmbass', 33, '0c0:2 3c0:1,8 6c3:2 8c0:2 11c2:1,8 14c3:1 16c0:2 19c0:1,8 22c3:2 24c2:2 27c0:1,8 28c3:2']]),
  T(1, 'bmg', 'Mroczny bas', [['reese', 31, '0c0:10 12c0:4,9 16c0:8 24c2:4,9 28c0:4,9']]),
  T(1, 'b8b', 'Bas z gry', [['chipb', 33, '0c0:1 2c3:1 4c0:1 6c3:1 8c2:1 10c3:1 12c0:1 14c2:1 16c0:1 18c3:1 20c0:1 22c3:1 24c3:1 26c2:1 28c1:1 30c0:1']]),
  T(1, 'brg', 'Bas reggae', [['ubass', 31, '4c0:2 6c2:2 8c3:3 14c0:2 20c0:2 22c1:2 24c2:3 28c0:3']], { rv: .05 }),
  T(1, 'bsz', 'Zjeżdżalnia', [['slide', 31, '0c0:6 7c0:3,8 12c2:4 16c0:6 24c3:3 28c0:4']], { ch: 1 }),
  T(1, 'bor', 'Bas house', [['obass', 33, '0c0:2 3c0:1 6c0:2 10c0:1 11c3:1,8 14c2:1 16c0:2 19c0:1 22c0:2 26c3:1 27c2:1,8 30c0:1']]),
  T(1, 'bko', 'Kotły', [['timp', 33, '0c0:4 6c0:1,7 7c0:1,8 8c2:4 16c0:4 20c0:2,7 24c2:2 26c2:2,8 28c0:4']], { rv: .25 }),
  T(1, 'bdg', 'Didgeridoo', [['didge', 33, '0c0:7 8c0:3 12c0:3,9 16c0:5 22c0:2 24c0:7']], { rv: .12 }),
  T(1, 'bga', 'Galop', [['pbass', 28, '0c0:2 2c0:1,8 3c0:1,8 4c0:2 6c0:1,8 7c0:1,8 8c0:2 10c0:1,8 11c0:1,8 12c2:2 14c3:1,8 15c2:1,8']]),
  T(1, 'bpu', 'Pompa', [['reese', 31, '2c0:2 6c0:2 10c0:2 14c0:2'], ['sub', 31, '2c0:2,6 6c0:2,6 10c0:2,6 14c0:2,6']]),

  T(2, 'fle', 'Flet', [['flute', 72, '0c0:3 3c1:1 4c2:4 8c3:2 10c2:2 12c1:4 16c2:3 19c1:1 20c0:4 24c1:2 26c2:2 28c0:4']], { rv: .28, dl: .08 }),
  T(2, 'akr', 'Akordeon', [['accord', 60, '2v:1 4v:2,8 6v:1 10v:1 12v:2,8 14v:1'], ['accord', 48, '0c0:2 8c2:2,9']], { rv: .14 }),
  T(2, 'bjo', 'Banjo', [['banjo', 60, '0c0:1 1c2:1,8 2c3:1 3c1:1,8 4c2:1 5c3:1,8 6c0:1 7c2:1,8 8c3:1 9c1:1,8 10c2:1 11c3:1,8 12c4:1 13c3:1,8 14c2:1 15c1:1,8']], { rv: .1 }),
  T(2, 'sit', 'Sitar', [['sitar', 62, '0c0:4 4c1:2 6c2:2,8 8c3:4 12c2:2 14c1:2,8 16c2:2 18c1:2 20c0:4 24c0:1 25c1:1 26c2:1 28c0:4'], ['sitar', 50, '0c0:8,5 16c0:8,5']], { rv: .25 }),
  T(2, 'har', 'Harfa', [['harp', 57, '0c0:4 1c1:4,8 2c2:4,8 3c3:4,8 4c4:4 5c5:4,8 6c6:4,8 8c7:4 9c6:4,8 10c5:4,8 11c4:4,8 12c3:4 13c2:4,8 14c1:4,8']], { rv: .35 }),
  T(2, 'sak', 'Saksofon', [['sax', 57, '0c0:2 2c1:2,9 4c2:5 10c3:2 12c2:4 16c4:3 19c3:1 20c2:2 22c1:2 24c0:6']], { rv: .22, dl: .14 }),
  T(2, 'uku', 'Ukulele', [['uku', 64, '0v:3 4v:2,7 6v:2,9 10v:2,9 12v:2,8 14v:2,7']], { rv: .14, st: .014 }),
  T(2, 'fun', 'Gitara funky', [['clean', 60, '0v:1 3v:1,7 6v:1 7v:1,6 10v:1 12v:1,7 14v:1,9 16v:1 19v:1,7 20v:1,6 22v:1 26v:1 27v:1,6 30v:1,9']], { rv: .1, dl: .06 }),
  T(2, 'epi', 'E-pianino', [['epiano', 57, '0v:6 7v:3,7 12v:4,8 16v:4 22v:4,8 27v:4,7'], ['epiano', 45, '0c0:8,7 16c0:8,7']], { rv: .2 }),
  T(2, 'skr', 'Skrzypce', [['violin', 69, '0c0:4 4c2:4 8c3:3 11c2:1 12c1:4 16c2:4 20c1:2 22c0:2 24c2:8']], { rv: .3, dl: .06 }),

  T(3, 'the', 'Duszek', [['there', 64, '0c2:6 6c3:2 8c1:8 16c0:4 20c2:4 24c3:8']], { rv: .35, dl: .15 }),
  T(3, 'gla', 'Szkło', [['glass', 69, '0c0:8 4c2:8,8 8c3:8 12c1:6,8 16c4:8 20c2:8,8 24c3:8']], { rv: .4, dl: .1 }),
  T(3, 'rav', 'Rave', [['rave', 57, '0v:1 3v:1 6v:1 8v:1,8 11v:1 14v:1 16v:1 19v:1 22v:2 26v:1 28v:1 30v:1,8']], { rv: .2 }),
  T(3, 'trn', 'Migotanie', [['saw', 57, '0v:1 2v:1,7 3v:1,9 4v:1 6v:1,7 7v:1,9 8v:1 10v:1,7 11v:1,9 12v:1 13v:1,6 14v:1,7 15v:1,9']], { rv: .22, dl: .15 }),
  T(3, 'vok', 'Wokoder', [['vocod', 57, '0v:3 4v:2 8v:3 12v:4 16v:2 18v:2 20v:4 26v:2 28v:4']], { rv: .18, dl: .08 }),
  T(3, 'syb', 'Fanfary', [['synbr', 57, '0v:6 6v:2,8 8v:6 16v:3 19v:3 22v:2 24v:8']], { rv: .25 }),
  T(3, 'sek', 'Maszynka', [['acid', 45, '0c0:1 1c3:1,6 2c2:1 3c0:1,6 4c4:1 5c0:1,6 6c3:1 7c2:1,6 8c0:1 9c5:1,7 10c3:1 11c0:1,6 12c2:1 13c4:1,7 14c3:1 15c2:1,6']], { dl: .18, rv: .1 }),
  T(3, 'snc', 'Ostry lead', [['sync', 60, '0c0:2 2c0:1,7 4c3:3 8c2:2 10c1:2 12c0:3 16c2:2 18c2:1,7 20c4:3 24c3:2 26c2:2 28c3:4']], { rv: .12, dl: .22 }),
  T(3, 'krz', 'Kryształki', [['cryst', 76, '0c0:2 3c2:2,8 6c1:2 10c3:2,9 14c2:2,8 16c4:2 19c1:2,8 22c3:2 26c0:2,9 28c2:3,8']], { rv: .4, dl: .25 }),
  T(3, 'lof', 'Stare radio', [['lofi', 55, '0v:7 8v:3,7 11v:5,8 16v:7 24v:3,7 27v:5,8']], { rv: .16 }),

  T(4, 'syr', 'Syrena', [['siren', 'x...............']], { rv: .12, ch: 1 }),
  T(4, 'hel', 'Helikopter', [['chop', 'xoxoxoxoxoxoxoxo']], { rv: .1 }),
  T(4, 'poc', 'Pociąg', [['chuf', 'x.ooo.oox.ooo.oox.ooo.oox.ooo.oo'], ['toot', 'o...............................']], { rv: .2 }),
  T(4, 'aut', 'Samochód', [['car', 'x...............................'], ['honk', '................x.x.....x.......']], { rv: .14 }),
  T(4, 'scr', 'Skrecz', [['scrA', 'x..x....x.x.....x..xx...x.x.x...'], ['scrB', '.x..x....x.x.....x...x...x.x.xx.']], { rv: .08 }),
  T(4, 'pta', 'Ptaszki', [['bird1', 'x.......x...........x...........'], ['bird2', '....x.x.........x.x.......x.x...'], ['bird3', '............x..x........x.....x.']], { rv: .3, dl: .15 }),
  T(4, 'mor', 'Morze', [['sea', 'x...............................']], { rv: .1, ch: 1 }),
  T(4, 'zeg', 'Zegar', [['tick', 'x.......x.......'], ['tock', '....x.......x...'], ['kuku', '................-.......-.......']], { rv: .15 }),
  T(4, 'mag', 'Czary-mary', [['magic', 'x...............']], { rv: .35, dl: .15, ch: 1 }),
  T(4, 'tel', 'Telefon', [['ring', 'x.....x.........x.....x.........']], { rv: .12 }),

  T(5, 'kro', 'Krówka', [['muu', 'x...............x.......x.......']], { rv: .12, ch: 1 }),
  T(5, 'swi', 'Świnka', [['chrum', 'x...x...........x...x...x.......'], ['chrum2', '........x.x.x...............x.x.']], { rv: .1 }),
  T(5, 'lew', 'Lew', [['lew', 'x...............']], { rv: .2, ch: 1 }),
  T(5, 'kog', 'Kogut', [['kukur', 'x...............']], { rv: .2, ch: 1 }),
  T(5, 'owc', 'Owieczka', [['mee', 'x.......x.......x...........x...']], { rv: .12, ch: 1 }),
  T(5, 'mal', 'Małpka', [['uu1', 'x.x.....x.x.....x.x.x.x.........'], ['aa1', '....x.x.....x.x.........x.x.x.x.']], { rv: .15 }),
  T(5, 'duc', 'Duch', [['duch', 'x...............']], { rv: .4, dl: .15, ch: 1 }),
  T(5, 'bzz', 'Pszczółka', [['bzz', 'x...............']], { rv: .1, ch: 1 }),
  T(5, 'wie', 'Wiewiórki', [['munk', 72, '0c0:2 2c1:1 3c2:1 4c2:2 6c1:2 8c3:2 10c2:2 12c1:3 16c2:1 17c2:1 18c3:2 20c2:2 22c1:2 24c0:4']], { rv: .18 }),
  T(5, 'gwz', 'Gwizdanie', [['whist', 76, '0c0:3 3c1:1 4c2:3 8c1:2 10c0:2 12c2:3 16c3:3 19c2:1 20c1:3 24c0:6']], { rv: .3, dl: .1 }),
  /* nowe rytmy i prawdziwe instrumenty (grudzień) */
  T(0, 'pop', 'Rytm pop', [['kick', 'x.......x.x.....'], ['snare', '....x.......x...'], ['clap', '....x.......x...'], ['hat', 'x.x.x.x.x.x.x.x.']], { rv: .08 }),
  T(0, 'bmb', 'Rytm boom-bap', [['kick', 'x.......x.x.....x.......x...x...'], ['snare', '....x.......x.......x.......x...'], ['hat', 'x.x.x.x.x.x.x.x.x.x.x.xxx.x.x.x.']], { rv: .07 }),
  T(0, 'fnk', 'Rytm funky', [['kick', 'x.........x.x...x.........x.....'], ['snare', '....x..o.o..x.......x..o.o..x...'], ['hat', 'xoxoxoxoxoxoxoxoxoxoxoxoxoxoxoxo']], { rv: .06 }),
  T(0, 'hou', 'Rytm house', [['kick', 'x...x...x...x...'], ['clap', '....x.......x...'], ['hatO', '..x...x...x...x.'], ['hat', 'xx.xxx.xxx.xxx.x']], { rv: .1 }),
  T(0, 'lat', 'Rytm latino', [['conga', 'x..x..x...x..x..'], ['congaM', '..x....x..x....x'], ['clv', 'x..x..x...x.x...'], ['shaker', 'o.o.o.o.o.o.o.o.']], { rv: .12 }),
  T(0, 'caj', 'Rytm cajon', [['cajB', 'x.....x...x.....'], ['cajS', '....x.......x..o'], ['shaker', 'o.o.o.o.o.o.o.o.']], { rv: .1 }),
  T(0, 'dar', 'Darbuka', [['darb', 'x..x..x.x...x.o.']], { rv: .1 }),
  T(0, 'tar', 'Tarka', [['guiro', 'x...x...x.x.x...']], { rv: .1 }),
  T(2, 'wio', 'Wiolonczele', [['cello', 48, '0c0:8 8c2:8 16c1:8 24c0:8'], ['cello', 36, '0c0:16,7 16c0:16,7']], { rv: .26 }),
  T(2, 'kla', 'Klarnet', [['clarinet', 64, '0c0:2 2c1:2,8 4c2:4 8c1:2 10c0:2,8 12c2:4 16c3:3 19c2:1 20c1:4 24c0:8']], { rv: .2, dl: .06 }),
  T(2, 'wal', 'Waltornie', [['horn', 53, '0v:8 8v:8,8 16v:8 24v:8,8']], { rv: .3 }),
  T(2, 'puz', 'Puzon', [['trombone', 46, '0c0:3 4c0:2,8 6c2:2 8c1:4 16c0:3 20c2:2,8 22c1:2 24c0:6']], { rv: .2 }),
  T(2, 'ksy', 'Ksylofon', [['xylo', 79, '0c0:1 2c2:1 4c3:1 6c2:1 8c1:1 10c2:1 12c0:2 16c0:1 18c2:1 20c3:1 22c2:1 24c1:2 28c0:2']], { rv: .2 }),
  T(2, 'kls', 'Klawesyn', [['harpsi', 55, '0c0:2 2c1:2 4c2:2 6c3:2 8c2:2 10c1:2 12c0:4'], ['harpsi', 43, '0c0:8 8c2:8']], { rv: .18 }),
  T(2, 'hrm', 'Harmonijka', [['harmon', 67, '0v:3 4v:2,8 6v:2 8v:4 12c0:2 14c1:2 16v:3 20v:2,8 22v:2 24c2:4 28c0:4']], { rv: .14 }),
  T(2, 'fpr', 'Flet prosty', [['recorder', 79, '0p0:2 2p1:2 4p2:4 8p3:2 10p2:2 12p1:4 16p2:2 18p3:2 20p4:4 24p2:2 26p1:2 28p0:4']], { rv: .24 }),
  T(2, 'oka', 'Okaryna', [['ocarina', 72, '0c0:4 4c1:2 6c2:2 8c1:8 16c2:4 20c1:2 22c0:2 24c0:8']], { rv: .3, dl: .06 }),
  /* zakładka Wokale: krótkie wstawki śpiewane (prawdziwy chór z FluidR3) i śmiech */
  T(7, 'wah', 'Aaa', [['aah', 64, '0c0:3 4c1:3 8c2:6 16c0:3 20c1:3 24c3:6']], { rv: .3 }),
  T(7, 'wuh', 'Uuu', [['ooh', 60, '0c0:6 8c1:6 16c2:6 24c1:6']], { rv: .32 }),
  T(7, 'wec', 'Ech-ech', [['aah', 64, '2v:1 6v:1 10v:1 14v:1 18v:1 22v:1 26v:1 30v:1,8']], { rv: .18 }),
  T(7, 'whe', 'Hej-hej', [['aah', 67, '0c0:1 2c0:1,8 8c2:1 10c2:1,8 16c0:1 18c0:1,8 24c3:2']], { rv: .2 }),
  T(7, 'wwo', 'Wokaliza', [['aah', 67, '0p0:2 2p1:2 4p2:4 8p3:2 10p2:2 12p1:4 16p2:2 18p4:2 20p3:4 24p2:2 26p1:2 28p0:4']], { rv: .3, dl: .08 }),
  T(7, 'wmm', 'Mmm nisko', [['ooh', 48, '0c0:16 16c2:16']], { rv: .3 }),
  T(7, 'wwy', 'Wysoko', [['aah', 76, '0c0:4 8c2:4 16c3:4 24c2:4']], { rv: .35 }),
  T(7, 'wak', 'Chór akordy', [['aah', 60, '0v:4 4v:4,8 8v:8 16v:4 20v:4,8 24v:8']], { rv: .32 }),
  T(7, 'wod', 'Odpowiedź', [['ooh', 64, '8c2:2 10c1:2 12c0:4 24c2:2 26c1:2 28c0:4']], { rv: .3, dl: .1 }),
  T(7, 'wsm', 'Śmiech', [['ha1', '........x.......'], ['ha3', '........................x.......']], { rv: .12 }),
  /* skrecze DJ-a: prawdziwy głos przesuwany jak płyta pod palcem */
  T(4, 'scb', 'Skrecz baby', [['scrBaby', 'x.x...x.x...x.x.x.x...x.x...xx..']], { rv: .06 }),
  T(4, 'scd', 'Skrecz DJ', [['scrFwd', 'x.......x.......x.......x.......'], ['scrChirp', '....x.x.....x.......x.x.....x.x.'], ['scrBack', '..............x...............x.']], { rv: .06 }),
  T(4, 'sct', 'Transformer', [['scrTrans', 'x.....x.....x...x.....x.....x...']], { rv: .06 }),
  T(4, 'scw', 'Wikka-wikka', [['scrWik', 'x...x...x.x.x...x...x...x.x.x...']], { rv: .06 }),
  /* robotyczne wokale (jak w Sprunki): sylaby śpiewane w tonacji piosenki */
  T(7, 'rdd', 'Robot du-du', [['rdu', 60, '0c0:1 2c0:1 4c1:2 8c2:1 10c1:1 12c0:2 16c0:1 18c0:1 20c1:2 24c2:1 26c3:1 28c2:2']], { rv: .15, dl: .06 }),
  T(7, 'rbb', 'Robot ba-ba', [['rba', 55, '0c0:1 3c0:1 6c1:1 8c0:2 12c2:1 14c1:1 16c0:1 19c0:1 22c1:1 24c2:2 28c1:2']], { rv: .12 }),
  T(7, 'rlm', 'Robot śpiewa', [['rla', 64, '0p0:2 2p1:2 4p2:4 8p4:2 10p3:2 12p2:4 16p1:2 18p2:2 20p3:4 24p2:2 26p1:2 28p0:4']], { rv: .2, dl: .08 }),
  T(7, 'rwu', 'Robot łiii', [['rwi', 67, '0c2:4 8c1:4 16c2:4 24c3:6']], { rv: .25, dl: .1 }),
  T(7, 'rbx', 'Robot beatbox', [['rbum', 'x.....x...x.....x.....x...x..x..'], ['rcza', '....x.......x.......x.......x...'], ['rpa', '..............x...............xx']], { rv: .05 }),
  T(7, 'rbp', 'Bip-bup', [['rbip', 'x.......x.x.....x.......x...x...'], ['rbup', '....x.......x.......x.x.....x...']], { rv: .1, dl: .1 }),
  T(7, 'rkr', 'Robot krzyczy', [['rjea', 'x...............................'], ['rhej', '................x.......x.......']], { rv: .15 }),
  T(7, 'rkk', 'Okej, cha-cha', [['rok', '........x.......................'], ['rhaha', '........................x.......'], ['rjol', 'x...............................']], { rv: .12 }),
];
/* głośności wyrównane pomiarem */
const GAIN = /*GAIN*/{ kick: 0.806, snare: 0.72, clap: 1.016, hat: 0.342, crash: 0.279, toms: 0.416, tamb: 0.202, rock: 0.746, hip: 0.454, disco: 0.634, bel: 0.336, bgu: 0.454, bsu: 0.24, boc: 0.314, bac: 0.285, bmo: 0.199, bro: 0.352, bfu: 0.422, btu: 0.489, bsp: 0.678, pch: 0.263, pme: 0.314, gac: 0.367, gel: 0.198, gso: 0.197, str: 0.201, piz: 0.943, trb: 0.44, mar: 0.37, box: 0.34, led: 0.141, arp: 0.244, pad: 0.134, ret: 0.244, sup: 0.316, dzw: 0.147, plu: 0.403, gra: 0.176, org: 0.45, fal: 0.559, las: 0.22, boo: 0.43, tor: 0.37, ufo: 0.24, rob: 0.27, rak: 0.28, boi: 0.4, bab: 0.23, mon: 0.16, bur: 0.526, hej: 0.47, wow: 0.4, aaa: 0.174, lal: 0.311, dub: 0.24, hah: 0.251, bbx: 0.5, kot: 0.293, pie: 0.227, zab: 0.31, bon: 0.472, cow: 0.619, sha: 0.355, rid: 0.485, trk: 0.362, gon: 0.383, trp: 0.402, sam: 0.428, reg: 0.647, mrs: 0.467, bgm: 0.275, bmg: 0.292, b8b: 0.308, brg: 0.638, bsz: 0.216, bor: 0.343, bko: 0.606, bdg: 0.25, bga: 0.34, bpu: 0.244, fle: 0.234, akr: 0.336, bjo: 0.374, sit: 0.264, har: 0.361, sak: 0.264, uku: 0.712, fun: 0.485, epi: 0.183, skr: 0.303, the: 0.16, gla: 0.115, rav: 0.505, trn: 0.422, vok: 0.21, syb: 0.256, sek: 0.186, snc: 0.128, krz: 0.204, lof: 0.153, syr: 0.384, hel: 0.305, aut: 0.454, scr: 0.367, pta: 0.084, mor: 0.512, mag: 0.331, tel: 0.181, kro: 0.271, swi: 0.258, lew: 0.41, kog: 0.36, owc: 0.36, mal: 0.24, duc: 0.19, bzz: 0.799, wie: 0.33, gwz: 0.148, poc: 0.463, zeg: 0.306, pop: 0.759, bmb: 0.753, fnk: 0.679, hou: 0.595, lat: 0.492, caj: 0.774, dar: 0.42, tar: 0.955, wio: 0.358, kla: 0.431, wal: 0.38, puz: 0.556, ksy: 0.452, kls: 0.351, hrm: 0.389, fpr: 0.378, oka: 0.408, wah: 0.441, wuh: 0.393, wec: 0.779, whe: 0.824, wwo: 0.404, wmm: 0.435, wwy: 0.513, wak: 0.421, wod: 0.444, wsm: 0.939, scb: 0.416, scd: 0.612, sct: 0.764, scw: 0.43, rdd: 0.741, rbb: 1.073, rlm: 0.348, rwu: 0.494, rbx: 0.554, rbp: 0.451, rkr: 0.689, rkk: 0.888 }/*END*/;
const KEY = {};
TILES.forEach((t, i) => { t.id = i + 1; t.g = GAIN[t.k] || 1; KEY[t.k] = t; t.ev = compile(t); t.bars = t.ev.length / 16; });
function compile(t) { /* krok -> lista zdarzeń */
  let len = 16; const raw = [];
  for (const l of t.l) {
    if (l.length === 2) { len = Math.max(len, l[1].length); raw.push(...[...l[1]].map((c, s) => c === '.' ? null : { s, smp: l[0], v: { x: 1, o: .62, '-': .34 }[c], y: 0 }).filter(Boolean).map(e => (e.per = l[1].length, e))); }
    else { const ev = l[2].split(' ').map(k => { const m = /^(\d+)([cpv])(\d*):(\d+)(?:,(\d))?$/.exec(k); if (!m) throw Error('nuta ' + k); return { s: +m[1], inst: l[0], base: l[1], kind: m[2], i: +m[3] || 0, len: +m[4], v: m[5] ? m[5] / 10 : 1 }; }); const per = ev.some(e => e.s > 15) ? 32 : 16; len = Math.max(len, per); ev.forEach(e => { e.per = per; raw.push(e); }); }
  }
  const out = Array.from({ length: len }, () => []);
  for (const e of raw) for (let o = e.s; o < len; o += e.per) out[o].push(e);
  return out;
}
/* ===== GRANIE NA ŻYWO: 16 zestawów po 8 dźwięków. Melodyczne grają pentatoniką nastroju, więc nie ma złych nut ===== */
const D = (n, i, smp) => ({ n, i, smp }), M = (n, i, inst, base, k) => ({ n, i, inst, base, k });
const SETS = [
  D('Perkusja', 'snare', ['kick', 'snare', 'clap', 'hat', 'hatO', 'tomH', 'tomL', 'crash']), D('Samba', 'bon', ['bongoL', 'bongoH', 'shaker', 'tamb', 'cowbell', 'agoL', 'agoH', 'tri']),
  M('Pianino', 'pch', 'piano', 60, 'pme'), M('Gitara', 'gac', 'guitar', 52, 'gac'), M('Gitara rock', 'gel', 'solo', 59, 'gso'), M('Ksylofon', 'mar', 'marimba', 65, 'mar'), M('Trąbka', 'trb', 'brass', 58, 'trb'), M('Skrzypce', 'skr', 'violin', 62, 'skr'),
  M('Flet', 'fle', 'flute', 67, 'fle'), M('Lead', 'led', 'lead', 60, 'led'), M('Gra wideo', 'gra', 'chip', 67, 'gra'), M('Dzwonki', 'dzw', 'bell', 64, 'dzw'), M('Bas', 'bel', 'ebass', 33, 'bel'), M('La la la', 'lal', 'la', 60, 'lal'),
  D('Zwierzaki', 'kot', ['miau', 'hau', 'kwa', 'kum', 'muu', 'chrum', 'kukur', 'mee']), D('Kosmos', 'las', ['laser', 'ufo', 'coin', 'jump', 'boing', 'scrA', 'boom', 'magic']),
];
const owner = smp => TILES.find(t => t.l.some(l => l[0] === smp));
SETS.forEach(s => { s.g = s.smp ? s.smp.map(x => Math.min(1, owner(x).g * 1.1)) : Array(8).fill(Math.min(1, KEY[s.k].g * 1.1)); s.pi = s.smp ? s.smp.map(x => owner(x).k) : null; });
const liveEv = (set, pad, len) => { const S = SETS[set]; return S.smp ? { smp: S.smp[pad], v: 1, g: S.g[pad], y: pad } : { inst: S.inst, base: S.base, kind: 'p', i: pad, len, v: 1, g: S.g[pad] }; };
/* nagranie = do 4 taktów zdarzeń [krok, zestaw, przycisk, długość]; numery 201–224, trzymane w utworze */
const MY = 201, MYMAX = 24, cache = new WeakMap();
function tile(s, id) {
  if (id < MY) return TILES[id - 1]; const m = s.my[id - MY]; if (!m) return null; let t = cache.get(m);
  if (!t) { const ev = Array.from({ length: m.bars * 16 }, () => []), n = {}; m.e.forEach(([st, set, pad, len]) => { if (ev[st]) ev[st].push(liveEv(set, pad, len)); n[set] = (n[set] || 0) + 1; }); (m.u || []).forEach((u, b) => { const o = u && TILES[u - 1]; if (o && b < m.bars) for (let st = 0; st < 16; st++) for (const x of o.ev[(b % o.bars) * 16 + st]) ev[b * 16 + st].push({ ...x, g: o.g }); }); const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 0; t = { c: 6, k: SETS[top].i, n: 'Nagranie ' + (id - MY + 1), rv: .15, dl: 0, g: 1, ev, bars: m.bars, id, my: true, l: [] }; cache.set(m, t); }
  return t;
}
/* wpisanie nagrania do utworu: tak, żeby zostało dokładnie to, co było słychać */
function addTake(s, ev, len) {
  const n = songBars(s); if (n) for (let r = 0; r < ROWS; r++) for (let b = n; b < len; b++) s.g[r][b] = s.g[r][b % n];
  const has = b => ev.some(e => (e[0] >> 4) === b), used = new Set(s.g.flat()), ids = [];
  for (let c = 0; c * 4 < len; c++) {
    const e = ev.filter(x => x[0] >> 6 === c).map(x => [x[0] & 63, x[1], x[2], x[3]]); if (!e.length) { ids.push(0); continue; }
    let i = 0; while (i < MYMAX && s.my[i]) i++; if (i >= MYMAX) { i = 0; while (i < MYMAX && used.has(MY + i)) i++; if (i >= MYMAX) return null; }
    while (s.my.length < i) s.my.push(null); s.my[i] = { bars: 4, e, u: [0, 0, 0, 0] }; used.add(MY + i); ids.push(MY + i);
  }
  let best = 0, bc = 99; for (let r = 0; r < ROWS; r++) { let k = 0; for (let b = 0; b < len; b++) if (has(b) && s.g[r][b]) k++; if (s.mute[r] || s.vol[r] < 3) k += 20; if (k <= bc) { if (k < bc) best = r; bc = k; } }
  /* gdy nie ma wolnego pola, stary klocek nie znika: zostaje wtopiony w nagranie (u) */
  for (let b = 0; b < len; b++) if (has(b)) { const old = s.g[best][b]; if (old) { const q = [...Array(ROWS).keys()].find(r => r !== best && !s.g[r][b] && !s.mute[r]); if (q !== undefined) s.g[q][b] = old; else { const t = s.my[ids[b >> 2] - MY], k = b & 3; if (old < MY) t.u[k] = old; else { const o = s.my[old - MY]; t.u[k] = o.u[k]; o.e.forEach(x => { if (x[0] >> 4 === k) t.e.push([...x]); }); } } } s.g[best][b] = ids[b >> 2]; }
  s.mute[best] = false; s.vol[best] = Math.max(8, s.vol[best]); if (s.solo.some(Boolean)) s.solo[best] = true;
  s.my.forEach(m => { if (m) { m.e.sort((a, b) => a[0] - b[0]); cache.delete(m); } }); return { row: best, ids };
}

/* Nastroje: skala i cztery akordy, po jednym na takt */
const MIN = [0, 3, 5, 7, 10], MAJ = [0, 2, 4, 7, 9];
const MOODS = [
  { n: 'Słońce', i: 'sun', tonic: 0, sc: MAJ, ch: [[0, 0], [7, 0], [9, 1], [5, 0]] },
  { n: 'Noc', i: 'moon', tonic: 9, sc: MIN, ch: [[9, 1], [5, 0], [0, 0], [7, 0]] },
  { n: 'Kosmos', i: 'planet', tonic: 2, sc: MIN, ch: [[2, 1], [10, 0], [5, 0], [0, 0]] },
  { n: 'Ogień', i: 'fire', tonic: 4, sc: MIN, ch: [[4, 1], [0, 0], [7, 0], [2, 0]] },
];
const fold = (pc, base) => base + (((pc - base) % 12) + 12) % 12;
function notes(e, mood, bar) {
  const M = MOODS[mood], [r, m] = M.ch[bar % 4], iv = [0, m ? 3 : 4, 7];
  if (e.kind === 'v') return iv.map(x => fold(r + x, e.base)).sort((a, b) => a - b);
  if (e.kind === 'p') return [fold(M.tonic, e.base) + M.sc[e.i % 5] + 12 * Math.floor(e.i / 5)];
  return [fold(r, e.base) + iv[e.i % 3] + 12 * Math.floor(e.i / 3)];
}

/* ===== UTWÓR ===== */
const ROWS = 6, BARS = 128, OLD_BARS = 16; /* 128 taktów to ok. 4,5 min przy 110 BPM */
const blank = () => ({ bpm: 110, mood: 0, swing: 0, vol: Array(ROWS).fill(8), mute: Array(ROWS).fill(false), solo: Array(ROWS).fill(false), g: Array.from({ length: ROWS }, () => Array(BARS).fill(0)), my: [] });
const clone = s => JSON.parse(JSON.stringify(s));
const songBars = s => { let n = 0; for (const r of s.g) r.forEach((x, i) => { if (x) n = Math.max(n, i + 1); }); return n; };
function build(o) {
  const s = blank(); Object.assign(s, { bpm: o.bpm, mood: o.mood, swing: o.swing || 0 }); if (o.vol) s.vol = o.vol;
  o.rows.forEach((r, y) => r.split(' ').filter(Boolean).forEach(t => { const [k, rg] = t.split('@'); if (!KEY[k]) throw Error('kafelek ' + k); rg.split(',').forEach(x => { const [a, b] = x.split('-').map(Number); for (let i = a; i <= (b || a); i++) s.g[y][i - 1] = KEY[k].id; }); }));
  return s;
}
const KITS = [
  { n: 'Hip-hop', i: 'cap', c: 1, song: { bpm: 88, mood: 1, swing: 3, rows: ['hip@1-16', 'bsu@3-16', 'pch@1-8 pme@9-12 pch@13-16', 'bbx@5-8 tamb@9-16', 'dzw@5-6 str@9-16', 'hej@8,16 wow@12 las@4'] } },
  { n: 'Electronic', i: 'bolt', c: 3, song: { bpm: 124, mood: 1, rows: ['kick@3-7,9-16', 'hat@5-16', 'bac@5-8 bel@9-16', 'arp@1-16', 'pad@1-8 sup@9-16', 'rak@4,8 crash@9 rob@13-14 las@12,16'] } },
  { n: 'Rock', i: 'rockgtr', c: 2, song: { bpm: 132, mood: 3, rows: ['rock@1-7 toms@8 rock@9-15 toms@16', 'bro@3-16', 'gel@1-16', 'gso@5-8,13-16', 'tamb@9-16', 'crash@1,9 hej@4,8 org@5-7,13-15'] } },
  { n: 'Dance', i: 'disco', c: 5, song: { bpm: 120, mood: 0, rows: ['disco@1-16', 'boc@1-16', 'pch@3-8 sup@9-16', 'mar@5-8 led@9-12 trb@13-16', 'fal@5-8 clap@9-16', 'hej@4 rak@8 crash@9 lal@13-16'] } },
  { n: 'Cosmic', i: 'rocket', c: 4, song: { bpm: 92, mood: 2, rows: ['pad@1-16', 'bsu@5-16', 'dzw@1-4 plu@5-12 dzw@13-16', 'hip@5-12 kick@13-14', 'aaa@9-16', 'ufo@2,6,14 tor@4 rob@9-10 rak@8 bab@11-12'] } },
  { n: 'Funny Sounds', i: 'clown', c: 0, song: { bpm: 116, mood: 0, swing: 2, rows: ['bbx@1-16', 'btu@1-8 bsp@9-16', 'mar@3-6 piz@7-12 mar@13-16', 'boi@1-2 kot@3-4 pie@5-6 zab@7-8 kot@9 pie@10 zab@11-12 hah@13-16', 'dub@5-8 tamb@9-12 dub@13-16', 'mon@4 bab@7-8 wow@12 jup@16'.replace('jup', 'hej')] } },
];
KITS.forEach(k => { k.song = build(k.song); });
/* zestawy od razu jako pełne piosenki (ok. 4–5 minut); seed, żeby zawsze brzmiały tak samo */
const seeded = x => () => (x = (x * 16807) % 2147483647) / 2147483647;

/* ===== LOSOWANIE: prawdziwa aranżacja, nie rzut kostką w każde pole ===== */
const STYLES = [
  { bpm: [84, 100], sw: 3, d: ['hip', 'trp', 'bmb'], d2: ['tamb', 'bbx', 'hat', 'sha', 'bon'], b: ['bsu', 'bgu', 'bfu', 'bsz', 'brg'], h: ['pch', 'gac', 'str', 'pad', 'epi', 'lof', 'fun', 'wio'], m: ['pme', 'dzw', 'box', 'plu', 'lal', 'fle', 'sak', 'sit', 'kla'], x: ['hej', 'wow', 'las', 'kot', 'scr', 'syr', 'tel'] },
  { bpm: [118, 130], sw: 0, d: ['disco', 'kick'], d2: ['hat', 'clap', 'tamb', 'cow', 'sha'], b: ['bel', 'boc', 'bac', 'bor', 'bpu', 'bgm'], h: ['sup', 'fal', 'org', 'pch', 'rav', 'trn', 'fun'], m: ['arp', 'led', 'ret', 'mar', 'lal', 'snc', 'sak', 'sek'], x: ['rak', 'hej', 'las', 'ufo', 'syr', 'mag', 'aut'] },
  { bpm: [124, 140], sw: 0, d: ['rock', 'pop', 'fnk'], d2: ['tamb', 'clap'], b: ['bro', 'bgu', 'bga'], h: ['gel', 'org', 'gac', 'syb'], m: ['gso', 'trb', 'led', 'pme', 'sak', 'skr', 'puz', 'hrm'], x: ['hej', 'boo', 'pie', 'lew', 'gon'] },
  { bpm: [100, 118], sw: 2, d: ['bbx', 'disco', 'mrs', 'sam', 'lat', 'caj'], d2: ['tamb', 'clap', 'cow', 'bon', 'tar', 'dar'], b: ['btu', 'bsp', 'bfu', 'b8b', 'bgm'], h: ['piz', 'gac', 'mar', 'org', 'akr', 'uku', 'bjo', 'kls', 'wal'], m: ['dub', 'gra', 'box', 'trb', 'wie', 'gwz', 'fle', 'kla', 'ksy', 'hrm', 'fpr', 'oka', 'puz'], x: ['kro', 'swi', 'mal', 'owc', 'kog', 'poc', 'boi', 'kot', 'pie', 'zab', 'hah', 'mon', 'bab'] },
  { bpm: [86, 104], sw: 0, d: ['hip', 'kick'], d2: ['hat', 'bab'], b: ['bsu', 'bmo', 'bmg', 'bdg'], h: ['pad', 'aaa', 'str', 'lof', 'vok'], m: ['dzw', 'plu', 'arp', 'box', 'gla', 'krz', 'the', 'har'], x: ['duc', 'mag', 'mor', 'ufo', 'tor', 'rob', 'rak', 'las'] },
];
function random(rng) {
  const R = rng || Math.random, pick = a => a[Math.floor(R() * a.length)], st = pick(STYLES), s = blank();
  s.bpm = Math.round((st.bpm[0] + R() * (st.bpm[1] - st.bpm[0])) / 2) * 2; s.swing = st.sw; s.mood = Math.floor(R() * MOODS.length);
  const put = (y, k, a, b) => { for (let i = a; i <= b; i++) s.g[y][i - 1] = KEY[k].id; };
  const d = pick(st.d), h1 = pick(st.h), h2 = pick(st.h), m1 = pick(st.m), m2 = pick(st.m.filter(x => x !== m1));
  const intro = R() < .5;
  put(0, d, intro ? 3 : 1, 16); if (R() < .6) put(0, 'toms', 8, 8);
  put(1, pick(st.b), intro ? 5 : 1, 16); put(2, h1, 1, 8); put(2, h2, 9, 16);
  put(3, m1, intro ? 1 : 5, 8); put(3, m2, 9, 12); put(3, m1, 13, 16);
  put(4, pick(st.d2), 5, 16);
  [4, 8, 12, 16].forEach(b => { if (R() < .75) put(5, pick(st.x), b, b); }); put(5, 'crash', 9, 9);
  return s;
}

/* ===== DOKOŃCZ ZA MNIE: dobiera brakujące warstwy do tego, co dziecko już położyło ===== */
function complete(src, rng) {
  const R = rng || Math.random, pick = a => a[Math.floor(R() * a.length)], s = clone(src), add = [];
  const keys = new Set(s.g.flat().filter(id => id && id < MY).map(id => TILES[id - 1].k));
  const st = STYLES.map(x => [[...x.d, ...x.d2, ...x.b, ...x.h, ...x.m, ...x.x].filter(k => keys.has(k)).length + R() * .5, x]).sort((a, b) => b[0] - a[0])[0][1];
  const empty = !keys.size && !s.g.flat().some(Boolean);
  if (empty) { s.bpm = Math.round((st.bpm[0] + R() * (st.bpm[1] - st.bpm[0])) / 2) * 2; s.swing = st.sw; }
  const kid = songBars(s); let n = Math.max(8, Math.ceil(kid / 4) * 4); if (n > 8 && n <= 16) n = 16;
  /* 1. ścieżki zaczęte przez dziecko: to samo dalej, aż do końca piosenki */
  for (let r = 0; r < ROWS; r++) {
    const row = s.g[r], last = row.reduce((m, x, i) => x ? i + 1 : m, 0); if (!last) continue;
    const first = row.findIndex(Boolean), per = Math.max(1, last - first);
    for (let b = last; b < n; b++) if (!row[b]) { const id = row[first + (b - last) % per]; if (id) { row[b] = id; add.push([r, b, id]); } }
  }
  /* 2. brakujące role: bębny, bas, akordy, melodia, przeszkadzajki */
  const role = id => { const t = id < MY ? TILES[id - 1] : null; if (!t) return 'm'; for (const q of ['d', 'b', 'h', 'm', 'd2', 'x']) if (STYLES.some(x => x[q].includes(t.k))) return q; return ['d', 'b', 'h', 'h', 'x', 'x', 'x', 'm'][t.c]; };
  const have = new Set(s.g.flat().filter(Boolean).map(role)); if (have.has('d2')) have.add('d'); 
  const free = () => [...Array(ROWS).keys()].find(r => !s.g[r].some(Boolean));
  const plan = [['d', () => pick(st.d), 1], ['b', () => pick(st.b), 1], ['h', () => pick(st.h), 1], ['m', () => pick(st.m), n > 8 ? 5 : 1], ['d2', () => pick(st.d2), 5]];
  for (const [q, f, from] of plan) {
    if (have.has(q)) continue; const r = free(); if (r === undefined) break;
    const k = f(), id = KEY[k].id; for (let b = from - 1; b < n; b++) { s.g[r][b] = id; add.push([r, b, id]); }
    if (q === 'd' && n > 8 && R() < .6) { s.g[r][7] = KEY.toms.id; add.push([r, 7, KEY.toms.id]); }
    have.add(q);
  }
  arrange(s, add, st, R);
  return { song: s, add };
}
/* układ prawdziwej piosenki: wstęp, zwrotki, refreny, przejście, zakończenie – razem ok. 5 minut.
   Pola, które dziecko już zajęło, zostają bez zmian. */
function arrange(s, add, st, R) {
  const target = Math.min(BARS, Math.max(64, Math.round(300 * s.bpm / 240 / 8) * 8)), have = songBars(s);
  if (have >= target) return;
  const role = id => { const t = id < MY ? TILES[id - 1] : null; if (!t) return 'h'; for (const q of ['d', 'b', 'h', 'm', 'd2', 'x']) if (STYLES.some(x => x[q].includes(t.k))) return q; return ['d', 'b', 'h', 'h', 'x', 'x', 'x', 'm'][t.c]; };
  const rows = s.g.map(r => { const c = {}; r.forEach(id => { if (id) c[id] = (c[id] || 0) + 1; }); const id = +Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 0; return id ? { id, q: role(id) } : null; });
  const plan = [['intro', 8], ['verse', 16], ['chorus', 16], ['verse', 16], ['chorus', 16], ['bridge', 8], ['chorus', 16], ['chorus', 16], ['outro', 8]];
  const ON = { intro: ['h', 'd2'], verse: ['d', 'b', 'h', 'd2'], chorus: ['d', 'b', 'h', 'm', 'd2', 'x'], bridge: ['b', 'h', 'm'], outro: ['h', 'm'] };
  /* sekcje zaczynają się po tym, co dziecko już ułożyło (to jest wstęp) */
  let at = Math.ceil(have / 8) * 8, i = 1; const sec = [];
  while (at < target) { const [nm, len] = plan[Math.min(i, plan.length - 2)]; const left = target - at; if (left <= 8) { sec.push(['outro', at, left]); break; } sec.push([nm, at, Math.min(len, left - 8)]); at += Math.min(len, left - 8); i = i + 1 >= plan.length - 1 ? 2 : i + 1; }
  const m2 = st.m.map(k => KEY[k].id).find(id => !s.g.flat().includes(id));
  const set = (r, b, id) => { if (b < BARS && !s.g[r][b]) { s.g[r][b] = id; add.push([r, b, id]); } };
  let verseNo = 0;
  for (const [nm, from, len] of sec) {
    if (nm === 'verse') verseNo++;
    rows.forEach((row, r) => {
      if (!row) return; const q = row.q === 'd2' && !ON[nm].includes('d2') ? null : row.q;
      if (!ON[nm].includes(q === null ? 'd2' : q)) return;
      for (let b = from; b < from + len; b++) {
        if (q === 'x') { if ((b - from) % 4 === 3) set(r, b, row.id); continue; }
        if (q === 'd' && b === from + len - 1 && len >= 8) { set(r, b, KEY.toms.id); continue; }
        if (q === 'm' && nm === 'verse' && verseNo > 1 && m2) { if ((b - from) >= len / 2) set(r, b, m2); continue; }
        if (nm === 'outro' && b >= from + len - 2 && q !== 'h') continue;
        set(r, b, row.id);
      }
      if (q === 'x' && nm === 'chorus') { s.g[r][from] = s.g[r][from] || KEY.crash.id; }
    });
  }
}

/* ===== KRÓTKI KOD UTWORU (do zapisu i kodu QR) ===== */
function encode(s, usedOnly) {
  const c = s.g.flat(), mine = s.my.map((m, i) => [i, m]).filter(([i, m]) => m && (!usedOnly || c.includes(MY + i)));
  const b = [mine.length ? 4 : 3, s.bpm, s.mood, s.swing, ...s.vol]; let m = 0, o = 0; for (let i = 0; i < ROWS; i++) { m |= s.mute[i] << i; o |= s.solo[i] << i; } b.push(m, o);
  for (let i = 0; i < c.length;) { let n = 1; while (i + n < c.length && n < 255 && c[i + n] === c[i]) n++; b.push(n, c[i]); i += n; }
  /* nagrania: numer, takty, wtopione klocki, liczba zdarzeń, potem po 2 bajty: odstęp(5) przycisk(3) zestaw(4) długość(4) */
  for (const [i, t] of mine) { const q = []; let at = 0; [...t.e].sort((x, y) => x[0] - y[0]).forEach(([st, set, pad, len]) => { let d = st - at; while (d > 30) { q.push(31 << 3, 0); d -= 31; } q.push(d << 3 | pad, set << 4 | (Math.min(16, len) - 1)); at = st; }); b.push(i, t.bars, ...t.u, q.length >> 9, q.length >> 1 & 255, ...q); }
  let str = ''; for (const x of b) str += String.fromCharCode(x); return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(str) {
  try {
    const b = [...atob(str.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0)); if (b[0] < 1 || b[0] > 6) return null; const W = b[0] > 2 ? BARS : OLD_BARS, mine = !(b[0] & 1), R = b[0] > 4 ? 12 : 6; /* wersje 5–6: krótko istniał zapis z 12 ścieżkami */
    const s = blank(), lim = (x, a, z) => Math.min(z, Math.max(a, x | 0)); s.bpm = lim(b[1], 70, 170); s.mood = lim(b[2], 0, MOODS.length - 1); s.swing = lim(b[3], 0, 5);
    const q = 4 + R, mm = R > 8 ? b[q] | b[q + 1] << 8 : b[q], oo = R > 8 ? b[q + 2] | b[q + 3] << 8 : b[q + 1];
    for (let i = 0; i < Math.min(R, ROWS); i++) { s.vol[i] = lim(b[4 + i], 0, 10); s.mute[i] = !!(mm >> i & 1); s.solo[i] = !!(oo >> i & 1); }
    /* stare zapisy miały 16 taktów: rozpoznajemy je po liczbie pól */
    const flat = []; let p = q + (R > 8 ? 4 : 2); for (; p + 1 < b.length && flat.length < R * W; p += 2) for (let n = 0; n < b[p] && flat.length < R * W; n++) flat.push(b[p + 1]);
    if (flat.length !== R * W) return null; flat.forEach((x, k) => { if ((k / W | 0) < ROWS) s.g[k / W | 0][k % W] = x; });
    if (mine) while (p + 7 < b.length) { const i = b[p], bars = lim(b[p + 1], 1, 4), u = b.slice(p + 2, p + 6).map(x => x <= TILES.length ? x : 0), n = b[p + 6] << 8 | b[p + 7], e = []; p += 8; let at = 0; if (i >= MYMAX || p + n * 2 > b.length) return null; for (let j = 0; j < n; j++, p += 2) { const d = b[p] >> 3; at += d; if (d < 31 && at < bars * 16) e.push([at, b[p + 1] >> 4, b[p] & 7, (b[p + 1] & 15) + 1]); } while (s.my.length < i) s.my.push(null); s.my[i] = { bars, e, u }; }
    for (const r of s.g) r.forEach((x, i) => { if (x && !(x <= TILES.length || (x >= MY && s.my[x - MY]))) r[i] = 0; });
    return s;
  } catch (e) { return null; }
}
/* kolejność w szufladzie: najpierw najlepiej brzmiące prawdziwe instrumenty i gotowe rytmy */
const ORDER = [
  ['rock', 'pop', 'hip', 'kick', 'snare', 'hat', 'clap', 'crash', 'toms', 'bon', 'bmb', 'fnk', 'disco', 'hou', 'lat', 'caj', 'trp', 'dar', 'tar', 'reg', 'sam', 'rid', 'tamb', 'sha', 'cow', 'trk', 'gon', 'mrs'],
  ['bgu', 'bro', 'bfu', 'bsp', 'brg', 'bga', 'btu', 'bko', 'bsu', 'bel', 'boc', 'bac', 'bmo', 'bgm', 'bmg', 'b8b', 'bsz', 'bor', 'bdg', 'bpu'],
  ['pch', 'pme', 'gac', 'gel', 'str', 'trb', 'sak', 'epi', 'fun', 'gso', 'wio', 'kla', 'wal', 'puz', 'ksy', 'kls', 'hrm', 'fpr', 'oka', 'fle', 'skr', 'har', 'uku', 'piz', 'mar', 'box', 'akr', 'bjo', 'sit'],
  null,
  ['scb', 'scd', 'sct', 'scw', 'scr', 'syr', 'poc', 'mor', 'mag', 'boi', 'las', 'boo', 'tor', 'ufo', 'rak', 'rob', 'bab', 'mon', 'bur', 'hel', 'aut', 'pta', 'zeg', 'tel'],
  null,
  null,
  ['rdd', 'rbx', 'rlm', 'rbb', 'rbp', 'rwu', 'rkr', 'rkk', 'whe', 'wah', 'wuh', 'wec', 'wwo', 'wmm', 'wwy', 'wak', 'wod', 'wsm'],
];
const byCat = c => { const all = TILES.filter(t => t.c === c), o = ORDER[c]; if (!o) return all; const at = k => { const i = o.indexOf(k); return i < 0 ? 99 : i; }; return all.slice().sort((x, y) => at(x.k) - at(y.k)); };
KITS.forEach((k, i) => { k.song = complete(k.song, seeded(1234 + i)).song; });
const api = { complete, byCat, CATS, TILES, KEY, MOODS, KITS, ROWS, BARS, notes, blank, clone, songBars, random, encode, decode, SETS, MY, MYMAX, tile, addTake, liveEv };
root.Lib = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
