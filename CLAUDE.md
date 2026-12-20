# Zasady repozytorium (menu gier)

- `index.html` w katalogu głównym to MENU GŁÓWNE wszystkich gier. Nigdy go nie nadpisuj grą.
- Klockowe Tornado (KATAKLIZM + MEGALOFOBIA) mieszka w `tornado/index.html`. Nowe wersje Tornada zapisuj tam (kopie zapasowe jak dotąd: `stara/`, `u67/`, `mz1/`).
- Każda gra ma własny folder. Aktualizacja gry = podmiana plików w jej folderze; menu niczego nie wymaga.
- Nowa gra: utwórz folder z `index.html` i dopisz wpis do `gry.json` (wzór: istniejące wpisy). Menu wczyta go samo.
- Gra „Tata & Syn” ma zarezerwowany folder `tata-syn/`. Obecnie jest UKRYTA w menu (`"ukryta": true` w `gry.json`) – na życzenie użytkownika. Usunięcie tej flagi przywraca kafelek.
- Każdą grę można ukryć w menu, dopisując `"ukryta": true` do jej wpisu w `gry.json`.
- Na końcu `index.html` każdej gry zostaw (albo dodaj) linię:
  `<script src="https://patrykgajewskipg-dotcom.github.io/klockowe-tornado/wspolne/powrot.js" defer></script>`
  – dzięki niej przytrzymanie WIDOK + MENU na padzie wraca do menu.
- Źródła gier Godot: `kaiju-zrodla/` (Kaiju City), `golab-zrodla/` (Pigeon Apocalypse – odzyskane z eksportu, bez komentarzy). Eksport do grania jest w `kaiju/` i `golab/`.
