# Raport testów i wydajności – wersja 1.0.0

Data: 19 grudnia 2026

## Co zostało sprawdzone i gdzie – uczciwie

| Środowisko | Status |
|---|---|
| **Xbox Series S, Microsoft Edge** | **NIE testowano** – brak dostępu do konsoli. Nic w tym raporcie nie jest pomiarem z Xboxa. |
| Google Chrome 158 (Chromium) na Linuksie, tryb headless, **renderowanie programowe** (llvmpipe, bez GPU) | Wszystkie testy automatyczne poniżej |
| Node.js 22 | Testy danych i logiki |

Edge na Xboxie jest oparty na Chromium, więc testy dobrze sprawdzają logikę, zapis, offline i nawigację. **Płynność animacji, dostępność polskich głosów, zachowanie przycisków B/Menu i wybór plików na konsoli trzeba sprawdzić na prawdziwym urządzeniu** (lista kontrolna w `OGRANICZENIA_XBOX.md`).

Pad był **symulowany** – skrypt podstawiał w przeglądarce kontroler o standardowym układzie Xbox (Gamepad API), a test „naciskał” przyciski i wychylał gałkę. To nie jest test fizycznego kontrolera.

## Wyniki: 60 z 60 testów zaliczonych

### Testy danych i logiki (`npm test`) – 28/28 ✔
- dokładnie 500 kart; liczba w każdej krainie zgodna z briefem (70/70/65/60/65/60/55/55)
- unikalne ID w formacie `XXX-000`; poprawne krainy i typy; wszystkie 8 typów występuje
- brak pustych pytań i tytułów; brak duplikatów treści (dokładnych i bardzo podobnych – miara Jaccarda ≥ 0,85); brak powtórzonych tytułów w krainie
- bezpieczeństwo emocjonalne: automatyczne wykrywanie zakazanych motywów (wybór między rodzicami, sekrety, konflikty dorosłych, poczucie winy, wymuszony dotyk); gesty fizyczne zawsze dobrowolne; pytania maks. 22 słowa; tata odpowiada (≥ 40 kart taty, w tym o błędach i emocjach); obecne karty o pomocy, smutku, złości i potrzebach
- losowanie: 0 powtórek w 100 kartach (20 ziaren losowości); brak natychmiastowych powtórek nawet w talii z 5 kart; < 5% powtórzeń typu z rzędu; mieszanie krain; 500 losowań w dwóch sesjach = każda z 500 kart dokładnie raz; reset cyklu po wyczerpaniu talii
- oba tryby: pula „Wybierz krainę” zawiera tylko wybrane krainy, pula losowa – wszystkie
- długości sesji (5 / 15 / 6–12 / bez limitu); kolejność tur (syn/tata/na zmianę)
- karta dnia: stała dla daty, różna dla różnych dni, lokalna data
- odznaki: przyznawane raz, za zabawę; gwiazdki
- import: odrzucanie złych plików, sanityzacja (np. niebezpieczny `javascript:` zamiast zdjęcia), pomijanie błędnych wpisów; eksport → import bez utraty danych; import nie zmniejsza postępów

### Testy E2E w przeglądarce (`node tests/e2e.js`) – 32/32 ✔
| Test | Wynik |
|---|---|
| Zimny start | gotowe po 300 ms (DOMContentLoaded 128 ms, pobrane 234 KB) |
| 500 kart w przeglądarce | ✔ |
| Pad: krzyżak przesuwa podświetlenie | ✔ |
| Pad: przytrzymanie A przez 1,5 s = 1 akcja | ✔ |
| Pad: lewa gałka z kontrolowanym powtarzaniem | ✔ |
| Pad: LB/RB przechodzą przez 8 krain, A zaznacza, Y startuje | ✔ |
| Karta zakryta → A odwraca, widać tytuł, typ i pytanie | ✔ |
| Tury: „Teraz odpowiada Czarek” → „Teraz odpowiada tata” → „Następna karta” | ✔ |
| Brak polskiego głosu → „Lektor niedostępny”, brak fałszywego przycisku | ✔ |
| Z (testowym) polskim głosem: X czyta kartę, przycisk zmienia się na „Zatrzymaj” | ✔ |
| B otwiera i zamyka pauzę | ✔ |
| Krótka przygoda (5 kart) → podsumowanie + odznaki | ✔ |
| Wybierz krainę: 12 losowań – tylko wybrana kraina | ✔ |
| Ponowne losowanie: 0 natychmiastowych powtórek w 25 próbach | ✔ |
| Księga: zapis z karty (Y), zdjęcie, lista, filtry, podgląd, edycja | ✔ |
| Eksport kopii (JSON ze zdjęciem) | ✔ |
| Usunięcie wpisu i przywrócenie importem | ✔ |
| Import odrzuca obcy plik | ✔ |
| Własne karty: tworzenie, obecność w obu trybach, wyświetlenie z imieniem, edycja, usunięcie | ✔ |
| Karta dnia: złota karta, zapis daty, oznaczenie „odkryta” | ✔ |
| Przeładowanie strony: postępy, wspomnienia i rozpoczęta karta zachowane, „Kontynuuj” działa | ✔ |
| **Nawigacja: każdy przycisk na 10 ekranach osiągalny krzyżakiem** (133 elementy) | ✔ |
| Fokus ustawiany po każdej zmianie ekranu | ✔ |
| **Offline**: po zapisaniu cache start bez sieci (128 ms) i zagranie karty | ✔ |
| Długa rozgrywka: 200 kart z rzędu | ✔ (szczegóły niżej) |
| Responsywność 1920×1080, 1280×720, 1024×768, 800×600, 390×844 (telefon) | ✔ brak poziomego przewijania, przyciski w kadrze, czcionka ≥ 14 px, tekst karty nieucięty |
| Błędy JavaScript w całym przebiegu | 0 |

Zrzuty ekranu ze wszystkich rozdzielczości są w `tests/results/`.

## Raport wydajności (PC, Chromium, renderowanie programowe – NIE Xbox)

| Pomiar | Wynik |
|---|---|
| Rozmiar całej gry | ok. 234 KB (bez czcionek, bibliotek i plików graficznych poza ikoną) |
| Pierwsze uruchomienie | 300 ms do gotowości |
| Ponowne uruchomienie (z cache Service Workera) | 171 ms |
| Uruchomienie offline | 128 ms |
| Pamięć JS po załadowaniu | 3,7 MB |
| Długa rozgrywka: 200 kart | pamięć 3,2 MB → 3,2 MB (brak wycieku); węzły DOM 390 → 453 (stałe, bez narastania) |
| Czas reakcji interfejsu (kliknięcie → nowy ekran na ekranie) | 75 ms; 144 ms przy 4× spowolnionym CPU |

### Płynność (klatki na sekundę)

Uwaga: w tym środowisku **nie ma karty graficznej** – całe rysowanie robi procesor (llvmpipe). To scenariusz znacznie gorszy niż Xbox z GPU, ale wyniki nie są przewidywaniem dla konsoli.

| Ekran | Animacje pełne | Animacje pełne, CPU 4× wolniej | Animacje ograniczone |
|---|---|---|---|
| Ekran główny | 53 kl./s | 42 kl./s | **61 kl./s** |
| Mapa krain | 30 kl./s | 27 kl./s | **60 kl./s** |
| Odwracanie karty | 25 kl./s | 23 kl./s | **61 kl./s** |

Wnioski:
- Animacje działają wyłącznie na `transform`/`opacity` w osobnych warstwach – na GPU kompozytor powinien je obsłużyć tanio, ale **na Xboxie tego nie zmierzyłem**.
- Dlatego dodałem **automatyczny tryb oszczędny**: po starcie gra przez 2,5 s mierzy płynność i poniżej ~38 kl./s sama ogranicza animacje tła (z komunikatem; można cofnąć w Ustawieniach). W tym środowisku testowym zadziałał poprawnie (przełączył się).
- W trybie ograniczonym gra trzyma 60 kl./s nawet przy rysowaniu bez GPU.

## Błędy znalezione i naprawione podczas testów
1. Po zmianie ekranu nieruchomy kursor myszy „kradł” podświetlenie (np. zamiast „Odkryj” wybierało się „Inna karta”) – teraz liczy się tylko rzeczywisty ruch myszy, a podczas używania pada kursor jest ignorowany.
2. Przejście do innego ekranu nie zamykało otwartego okna dialogowego – naprawione.
3. Na mapie krainy nachodziły na siebie – nowy, kołowy układ 8 krain.
4. Na telefonie przycisk „Pauza” i „Nowe wspomnienie” wychodziły poza ekran – pasek górny się zawija; kompaktowy układ karty w pionie.
5. Odmiana imienia: zdania typu „w wieku {imię}” dawały „w wieku Czarek” – przeredagowano 11 kart tak, żeby imię zawsze stało w mianowniku.
6. Animowane elementy wewnątrz jednego dużego SVG tła wymuszały przerysowanie całej sceny – rozdzielono tło na warstwę statyczną i lekkie warstwy animowane.

## Jak powtórzyć testy
```
npm test
python3 -m http.server 8765 &
node tests/e2e.js        # wyniki: tests/results/e2e-results.json + zrzuty ekranu
```
