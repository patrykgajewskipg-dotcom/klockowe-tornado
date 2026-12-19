# KAIJU CITY – Titans of Destruction

Gra 3D (Godot 4.7, renderer Compatibility / WebGL 2) o gigantycznych potworach niszczących miasto z klocków.
Działa w przeglądarce (Edge na Xbox Series S, PC), sterowanie padem Xbox lub klawiaturą.

Grywalna wersja: https://patrykgajewskipg-dotcom.github.io/klockowe-tornado/kaiju/

## Co jest w grze
- 4 potwory: **Titan** (jaszczur), **Colossus** (mech), **Behemoth** (bestia), **Xenomorph** (obcy) – każdy z 4 atakami, chwytaniem i rzucaniem, rykiem i 3 wyglądami.
- Miasto z ok. 20–35 tys. elementów: centrum z wieżowcami, kamienice, bloki, handel, przemysł, port z kontenerami i dźwigami, przedmieścia, parki, wiadukt.
- Zniszczenia w miejscu uderzenia, odsłanianie wnętrza, utrata podparcia → zawalenie pionowe albo przewrócenie wieżowca na sąsiednie budynki (domino), gruz fizyczny, pył, szkło, iskry, pożary, ślady na ziemi.
- Wojsko: czołgi, transportery, wyrzutnie rakiet, helikoptery, naloty myśliwców, blokady dróg. Ruch uliczny ucieka przed potworem.
- Tryby: Piaskownica, Szał (3 min), Przetrwanie, 6 Wyzwań. Combo, rekordy, statystyki, 9 osiągnięć, odblokowywane potwory i wyglądy.
- Pora dnia: dzień, zachód, noc z oświetlonym miastem, burza z deszczem i piorunami, cykl.
- 3 poziomy jakości + automatyczne przełączenie na lżejszą grafikę po „WebGL context lost”.

## Sterowanie (pad Xbox)
Lewa gałka – ruch · prawa – kamera · X cios · Y silny atak · A skok / fala uderzeniowa · RT (trzymaj) atak specjalny ·
LT chwyć / rzuć · B ryk · LB kamera za potworem · krzyżak ▲▼ przybliżenie · Menu – pauza.
Przytrzymanie WIDOK + MENU wraca do menu gier.

Klawiatura: WASD ruch, strzałki kamera, J cios, K silny, I skok, L specjalny, E chwyć/rzuć, R ryk, P pauza.

## Zasoby i licencje
| Zasób | Autor / źródło | Licencja |
|---|---|---|
| Trex.glb (Animated Dinosaur Pack) | Quaternius – quaternius.com | CC0 |
| George.glb (Animated Mech Pack) | Quaternius | CC0 |
| Enemy_Large.glb (Cyberpunk Game Kit) | Quaternius | CC0 |
| Spider.glb (Easy Enemy Pack) | Quaternius | CC0 |
| Tank.glb (Animated Tanks Pack) | Quaternius | CC0 |
| Streetlight_Single.glb, TrafficLight.glb (Modular Streets Pack) | Quaternius | CC0 |
| CommonTree_1/3.glb, PineTree_1.glb, Bush_1.glb (Ultimate Nature Pack) | Quaternius | CC0 |
| Czcionki Anton, Nunito | Google Fonts | SIL OFL 1.1 |
| Muzyka: Epic Blockbuster 2, Dawn of the Apocalypse, Kings Trailer | kolekcja „CC0 Music” (github.com/meme2-cmd2/CC0-Music) | CC0 |
| Tekstury (łuski, metal, sierść, pancerz, beton, szum, dym) | wygenerowane skryptem `tools/gen_tex.py` | własne |
| Efekty dźwiękowe | wygenerowane skryptem `tools/gen_audio.py` | własne |
| Helikopter, myśliwiec, transporter, wyrzutnia, samochody | budowane w kodzie (`military.gd`, `traffic.gd`) | własne |

Modele Quaternius pobrano z repozytorium github.com/trebeljahr/quaternius-showcase (plik LICENSES.md potwierdza CC0 dla każdej paczki).

## Budowanie i publikacja
1. Godot 4.7.1 + szablony eksportu Web.
2. `tools/package.sh` – eksport Web, podział `index.wasm` na części (hosting), wygenerowanie `split.js` (scalanie części, obsługa awarii WebGL), dodanie linii powrotu do menu.
3. Skopiuj zawartość `../kaiju_build/` do folderu `kaiju/` w repozytorium i wypchnij – GitHub Pages serwuje grę.

Test wydajności bez grafiki: `godot --headless -- --autotest` (wypisuje czas klatki logiki gry).
Zrzuty ekranu z renderowaniem programowym: `xvfb-run godot --rendering-driver opengl3 -- --autotest --shots`.
