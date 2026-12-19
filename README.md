# Klockowe Tornado (KATAKLIZM + MEGALOFOBIA)
Gra HTML/WebGL. Otwórz stronę w przeglądarce (Edge na Xboxie, pad podłączony).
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
