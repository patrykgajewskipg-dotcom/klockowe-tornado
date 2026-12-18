/* Mini Music Maker – teksty lektora i samouczka.
   SAY: jak przeczytać nazwy, których polski lektor nie wymówi dobrze.
   TUT: kroki samouczka – wersja na pad i na klawiaturę. */
self.Words = {
  SAY: {
    'Hi-hat': 'hajhet', 'Rytm hip-hop': 'rytm hip hop', 'Lead': 'lid', 'Ostry lead': 'ostry lid', 'Supersaw': 'super sał',
    'Arpeggio': 'arpedżio', 'Beatbox': 'bitboks', 'Rave': 'rejw', 'Cowbell': 'kałbel', 'Rytm boom-bap': 'rytm bum bap', 'Rytm pop': 'rytm pop', 'Rytm house': 'rytm hałs', 'Rytm cajon': 'rytm kahon', 'Rytm funky': 'rytm fanki', 'Rytm latino': 'rytm latino', 'Reggaeton': 'regeton',
    'Bas reggae': 'bas rege', 'Bas funky': 'bas fanki', 'Gitara funky': 'gitara fanki', 'Bas house': 'bas hałs',
    'Jazz': 'dżez', 'Ufo': 'ufo', 'E-pianino': 'e pianino', 'Didgeridoo': 'didżeridu', 'Banjo': 'bandżo',
    'Skrecz': 'skrecz', 'Rytm trap': 'rytm trap', 'Dubi-du': 'dubi du', 'Hej!': 'hej', 'Łał!': 'łał', 'Plik WAV': 'plik ław',
    'Hip-hop': 'hip hop', 'Electronic': 'elektronik', 'Dance': 'dens', 'Cosmic': 'kosmik', 'Funny Sounds': 'fani saunds', 'Rock': 'rok', 'Rytm rock': 'rytm rok', 'Bas rock': 'bas rok', 'Gitara rock': 'gitara rok',
  },
  TUT: [
    { id: 'hello', pad: 'Cześć! Pokażę ci, jak zrobić piosenkę. Każda piosenka zaczyna się od rytmu, czyli od perkusji. Naciśnij A, żeby zacząć, albo B, jeśli nie chcesz.', kb: 'Cześć! Pokażę ci, jak zrobić piosenkę. Każda piosenka zaczyna się od rytmu, czyli od perkusji. Naciśnij Enter, żeby zacząć, albo Escape, jeśli nie chcesz.' },
    { id: 'start', pad: 'Zjedź na dół do kafelków. Jesteś w zakładce Perkusja.', kb: 'Zjedź strzałką na dół do kafelków. Jesteś w zakładce Perkusja.' },
    { id: 'kick', pad: 'Zaczniemy od stopy. To najniższy bęben, bije jak serce. Znajdź kafelek Stopa i naciśnij A.', kb: 'Zaczniemy od stopy. To najniższy bęben, bije jak serce. Znajdź kafelek Stopa i naciśnij Enter.' },
    { id: 'kick4', pad: 'Stań na pierwszym polu pierwszej ścieżki i naciśnij Y. Stopa zagra przez cztery takty.', kb: 'Stań na pierwszym polu pierwszej ścieżki i naciśnij Y. Stopa zagra przez cztery takty.' },
    { id: 'snare', pad: 'Teraz werbel. To on mocno klaszcze między uderzeniami stopy. Zjedź do kafelków, weź Werbel i naciśnij A.', kb: 'Teraz werbel. To on mocno klaszcze między uderzeniami stopy. Zjedź do kafelków, weź Werbel i naciśnij Enter.' },
    { id: 'snare4', pad: 'Połóż werbel na drugiej ścieżce, pod stopą. Stań na pierwszym polu i naciśnij Y.', kb: 'Połóż werbel na drugiej ścieżce, pod stopą. Stań na pierwszym polu i naciśnij Y.' },
    { id: 'hat', pad: 'Na koniec hi-hat, czyli szybkie cykanie. Weź kafelek Hi-hat.', kb: 'Na koniec hi-hat, czyli szybkie cykanie. Weź kafelek Hi-hat.' },
    { id: 'hat4', pad: 'Połóż go na trzeciej ścieżce, też od pierwszego pola, przyciskiem Y.', kb: 'Połóż go na trzeciej ścieżce, też od pierwszego pola, przyciskiem Y.' },
    { id: 'play', pad: 'Twoja perkusja jest gotowa! Posłuchaj jej: naciśnij przycisk z trzema kreskami.', kb: 'Twoja perkusja jest gotowa! Posłuchaj jej: naciśnij spację.' },
    { id: 'bass', pad: 'Piosenka rośnie z czasem. Dodamy bas. Naciśnij RB, czyli prawy przycisk na górze pada, i weź jakiś bas.', kb: 'Piosenka rośnie z czasem. Dodamy bas. Naciśnij literę E i weź jakiś bas.' },
    { id: 'bass4', pad: 'Połóż bas później niż perkusję: na czwartej ścieżce, od piątego pola. Tak muzyka się rozkręca.', kb: 'Połóż bas później niż perkusję: na czwartej ścieżce, od piątego pola. Tak muzyka się rozkręca.' },
    { id: 'inst', pad: 'Teraz instrument. Naciśnij RB jeszcze raz i weź z zakładki Instrumenty pianino albo gitarę.', kb: 'Teraz instrument. Naciśnij E jeszcze raz i weź z zakładki Instrumenty pianino albo gitarę.' },
    { id: 'inst8', pad: 'Połóż go jeszcze później, od dziewiątego pola, na wolnej ścieżce. Jedź w prawo, plansza sama się przesunie.', kb: 'Połóż go jeszcze później, od dziewiątego pola, na wolnej ścieżce. Jedź w prawo, plansza sama się przesunie.' },
    { id: 'finish', pad: 'Brawo! Resztę piosenki dokończy program. Idź na górę do przycisku Dokończ i naciśnij A.', kb: 'Brawo! Resztę piosenki dokończy program. Idź na górę do przycisku Dokończ i naciśnij Enter.' },
    { id: 'end', pad: 'Gotowe! Zapamiętaj: najpierw perkusja, potem bas, potem instrumenty, każde trochę później. Naciśnij A.', kb: 'Gotowe! Zapamiętaj: najpierw perkusja, potem bas, potem instrumenty, każde trochę później. Naciśnij Enter.' },
  ],
  EXTRA: ['Lektor włączony', 'Lektor wyłączony', 'Samouczek', 'Od zera', 'Losuj', 'Nagraj', 'Zapisz', 'Jeszcze raz', 'Do studia', 'Plik WAV', 'Wróć', 'Tempo', 'Dokończ',
    'Miejsce 1', 'Miejsce 2', 'Miejsce 3', 'Miejsce 4', 'Miejsce 5', 'Miejsce 6', 'Miejsce 7', 'Miejsce 8', 'Puste miejsce', 'Zakładka'],
};
