# TATA & SYN – NASZA PRZYGODA

Rodzinna gra karciana dla taty i sześcioletniego syna. 500 ręcznie napisanych kart w 8 krainach, sterowanie padem Xbox, lektor po polsku, Księga Wspomnień, własne karty, odznaki, karta dnia i tryb offline.

> „Nie liczy się to, ile czasu mamy. Liczy się to, co razem z nim zrobimy”.

## Główny plik uruchomieniowy

**`index.html`** – to ten plik otwiera przeglądarka. Gra nie wymaga instalacji, serwera aplikacji ani internetu (po pierwszym załadowaniu z HTTPS).

## Najszybszy start

| Gdzie | Jak |
|---|---|
| **Xbox Series S (cel główny)** | Opublikuj folder na hostingu HTTPS (instrukcja: `docs/WDROZENIE_HTTPS.md`), otwórz adres w Microsoft Edge na konsoli. |
| Komputer – test lokalny | W folderze gry: `python3 -m http.server 8765`, potem otwórz `http://localhost:8765/` |
| Komputer – bez serwera | Dwuklik na `index.html` – gra działa, ale bez trybu offline (Service Worker wymaga http/https). |

## Dokumentacja

- `docs/WDROZENIE_HTTPS.md` – publikacja na hostingu HTTPS (GitHub Pages, Netlify, Cloudflare Pages) i uruchomienie na Xboxie
- `docs/STEROWANIE.md` – instrukcja obsługi kontrolera, klawiatury i dotyku
- `docs/FUNKCJE.md` – spis funkcji
- `docs/RAPORT_TESTOW.md` – raport testów i wydajności (z wyraźnym rozróżnieniem: co sprawdzono, a czego nie)
- `docs/OGRANICZENIA_XBOX.md` – ograniczenia środowiska Edge na Xboxie i obejścia

## Struktura projektu

```
index.html              główny plik gry
manifest.webmanifest    PWA
sw.js                   Service Worker (offline, wersjonowanie cache)
css/style.css           wygląd
js/lands.js             8 krain i 8 typów kart (kolory, opisy)
js/cards.js             500 kart (GENEROWANY z cards-src/)
js/engine.js            logika: losowanie, sesje, odznaki, karta dnia, walidacja importu
js/art.js               ilustracje SVG (emblematy krain, karty, tło świata)
js/store.js             zapis: IndexedDB (zapas: localStorage)
js/audio.js             lektor (Web Speech API) i efekty dźwiękowe (Web Audio, bez plików)
js/input.js             pad (Gamepad API), klawiatura, mysz + własna nawigacja przestrzenna
js/app.js               ekrany i przebieg gry
img/                    ikony PWA
cards-src/*.txt         ŹRÓDŁO kart – jedna karta w linii
tools/build-cards.js    generator js/cards.js z walidacją liczby kart
tests/                  testy jednostkowe (Node) i E2E (Playwright)
```

## Edycja kart

Karty są w zwykłych plikach tekstowych `cards-src/<kraina>.txt`, jedna karta w linii:

```
TYP|Tytuł|Treść pytania|Dodatek (opcjonalnie)
```

Typy: `W` wspólna, `T` taty, `S` synka, `D` dwóch odpowiedzi, `Z` zadanie, `Y` wyobraźnia, `N` niespodzianka, `B` bliskość.
`{S}` zostanie zastąpione imieniem syna z Ustawień (używaj w formie „kto?”, np. „Co {S} lubi?”).

Po zmianach uruchom:

```
node tools/build-cards.js     # generuje js/cards.js i sprawdza liczbę kart w krainach
npm test                      # testy danych i logiki
```

Po każdej publikacji nowej wersji zmień `CACHE_VERSION` w `sw.js` (np. `tatasyn-v1.0.1`), żeby konsola pobrała nowe pliki. Wspomnienia i postępy nie są przy tym usuwane.

## Testy

```
npm test                                   # 28 testów danych i logiki (Node 18+)
python3 -m http.server 8765 &              # serwer testowy
node tests/e2e.js                          # 32 testy E2E (wymaga Playwright + Chromium)
```

## Prywatność

Wszystkie odpowiedzi, wspomnienia i zdjęcia zostają w pamięci przeglądarki na urządzeniu. Gra nie wysyła żadnych danych, nie używa zewnętrznych czcionek, skryptów, API ani statystyk.
