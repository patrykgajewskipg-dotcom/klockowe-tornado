# Zasady repozytorium (menu gier)

- `index.html` w katalogu głównym to MENU GŁÓWNE wszystkich gier. Nigdy go nie nadpisuj grą.
- Klockowe Tornado (KATAKLIZM + MEGALOFOBIA) mieszka w `tornado/index.html`. Nowe wersje Tornada zapisuj tam (kopie zapasowe jak dotąd: `stara/`, `u67/`, `mz1/`).
- Każda gra ma własny folder. Aktualizacja gry = podmiana plików w jej folderze; menu niczego nie wymaga.
- Nowa gra: utwórz folder z `index.html` i dopisz wpis do `gry.json` (wzór: istniejące wpisy). Menu wczyta go samo.
- Gra „Tata & Syn” ma zarezerwowany folder `tata-syn/`. Menu pokazuje „Wkrótce”, dopóki nie pojawi się w nim `index.html`.
- Na końcu `index.html` każdej gry zostaw (albo dodaj) linię:
  `<script src="https://patrykgajewskipg-dotcom.github.io/klockowe-tornado/wspolne/powrot.js" defer></script>`
  – dzięki niej przytrzymanie WIDOK + MENU na padzie wraca do menu.
