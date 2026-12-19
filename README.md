# Nasze Gry – menu główne

**Adres menu:** https://patrykgajewskipg-dotcom.github.io/klockowe-tornado/

Strona główna (`index.html`) to menu wszystkich gier, sterowane padem Xbox. Lista gier jest w pliku `gry.json`.
Menu czyta ją przy każdym otwarciu, więc dodanie albo aktualizacja gry nie wymaga zmian w menu.
W każdej grze przytrzymanie na padzie WIDOK + MENU (1,5 s) wraca do menu (`wspolne/powrot.js`).

| Gra | Folder |
|---|---|
| Klockowe Tornado (KATAKLIZM + MEGALOFOBIA) | `tornado/` |
| Planetary Destruction | `planety/` |
| Kaiju City – Titans of Destruction (Godot 4, źródła w `kaiju-zrodla/`) | `kaiju/` |
| GRUZ | `gruz/` |
| Buduj i Bum! | `buduj/` |
| Żywiołowy Świat | `zywiolowy/` |
| Bitwa na Pierdzenie | osobne repo `bitwa-na-pierdzenie` (folder `docs/`) |
| Pigeon Apocalypse | `golab/` |
| Tata & Syn | `tata-syn/` (w przygotowaniu – menu pokazuje „Wkrótce”, dopóki nie ma tu `index.html`) |
| Mini Music Maker | `muzyka/` |

**Ważne przy aktualizacjach:** Klockowe Tornado jest teraz w folderze `tornado/`, a nie w głównym `index.html`.
Nowa wersja Tornada trafia do `tornado/index.html`. Głównego `index.html` nie nadpisywać – to menu.

---

# Klockowe Tornado (KATAKLIZM + MEGALOFOBIA)
Gra HTML/WebGL w folderze `tornado/`. Otwórz ją z menu albo pod adresem `.../klockowe-tornado/tornado/` (Edge na Xboxie, pad podłączony).
W menu jest TEST XBOX i TEST ZASIĘGU (diagnostyka wydajności).

Wersja u67 (płynność na Xbox Series S): budowanie chunków rozłożone na klatki z limitem czasu, bez zmian w rozgrywce i wyglądzie. u67 naprawia dziury w mapie i błąd „megaGiantColl is not defined” z u66.
Poprzednia wersja (sprzed u66) działa dalej pod adresem `.../klockowe-tornado/stara/` – natychmiastowy powrót bez wgrywania czegokolwiek.
Stan sprzed zmian w historii: commit `6b10b0d` (cofnięcie: `git revert 5c6e123`).

Megalofobia – etap 1 (mz1): prawdziwe megastruktury z klocków (komin ~500 m, chłodnie ~1 km, elewator ~2 km, zapora ~5 km) i daleki widok liczony z tych samych danych co świat. W menu testów: TEST MEGALOFOBII.
Wersja sprzed tej zmiany (u67) działa dalej pod adresem `.../klockowe-tornado/u67/`.



## Mini Music Maker

Studio muzyczne dla dziecka, sterowane padem Xbox: https://patrykgajewskipg-dotcom.github.io/klockowe-tornado/muzyka/ (pliki w folderze `muzyka/`, opis w `muzyka/CZYTAJ-TO.md`).

## Pigeon Apocalypse – test wykonalności

Gołębie w split-screenie na 2 pady (Godot 4.7.1, eksport Web): https://patrykgajewskipg-dotcom.github.io/klockowe-tornado/golab/ (pliki w folderze `golab/`). MENU na padzie = benchmark.

## Megalofobia – etap 2 (aktualna wersja)
- Mapa Megalofobii jest dużo większa: 10 budowli rozstawionych dookoła stacji, od komina (0,5 km) po zaporę (9 km).
- Nowe budowle z klocków: wieża telekomunikacyjna, baza zbiorników, linia wysokiego napięcia (14 słupów, 7 km), posąg Strażnika, wiadukt kolejowy nad wąwozem, monolit.
- Centrala prowadzi wskazówkami przez wszystkie 10 celów.
- Pozostałe mapy bez zmian.
- Poprzednia wersja (Megalofobia, etap 1): folder `mz1/`.
