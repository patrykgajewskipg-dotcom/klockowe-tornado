# Mini Music Maker

Studio muzyczne dla dziecka, sterowane padem Xbox, myszą albo klawiaturą. Czysty HTML, CSS, JavaScript i Web Audio API: bez bibliotek, kont, reklam i serwera z logiką.

Instrumenty, syntezatory, chór i zwierzęta to nagrania z darmowych bibliotek (folder `snd/`, źródła w `ZRODLA-DZWIEKOW.txt`). Kilka efektów i okrzyków nadal powstaje w `js/synth.js`.

## Jak uruchomić na Xbox Series S

Edge na konsoli nie otwiera plików z dysku ani z pendrive'a, więc aplikacja musi mieć adres w internecie.

1. Na komputerze załóż darmowe konto na github.com i utwórz publiczne repozytorium, np. `muzyka`.
2. „Add file → Upload files": wrzuć **zawartość** tego folderu (tak, żeby `index.html` był na wierzchu, razem z folderami `css`, `js` i `snd`) i zatwierdź.
3. „Settings → Pages", źródło „Deploy from a branch", gałąź `main`, folder `/ (root)`, „Save".
4. Po kilku minutach działa adres `https://TWOJA-NAZWA.github.io/muzyka/`.
5. Na Xboxie otwórz Microsoft Edge, wpisz adres i dodaj go do ulubionych.
6. Przytrzymaj ☰ (Menu) i wybierz „Use game controls". Edge zaczyna w trybie kursora i bez tego kroku lewa gałka rusza kursorem.
7. Pełny ekran: przytrzymaj przycisk View (dwa prostokąty). Jeśli pad przestanie reagować, otwórz i zamknij menu przyciskiem Xbox.

Po pierwszym otwarciu strona zapamiętuje się w przeglądarce razem z dźwiękami i powinna ruszać także bez internetu.

## Ścieżki

Piosenka ma 12 ścieżek, na ekranie widać 6. Na padzie zjeżdża się niżej strzałką w dół: kolejna pusta ścieżka otwiera się, gdy poprzednia ma już klocki, a z pustej ścieżki strzałka w dół przechodzi do kafelków. Myszą: żółte strzałki po prawej stronie planszy. Ze ścieżek w górę podświetlenie zawsze staje na „Graj”.

## Długość piosenek

Plansza ma 128 taktów, czyli ok. 4–5 minut (zależnie od tempa). Czas piosenki widać po prawej stronie paska nad planszą.
- **Zestawy** i **Losuj** od razu dają pełną piosenkę: wstęp, zwrotki, refreny, przejście bez bębnów i zakończenie.
- **Dokończ** robi to samo z tym, co ułożyło dziecko: jego początek zostaje, a dalej program dopisuje resztę piosenki.
- Stare zapisy (16 taktów) wczytują się normalnie.

## Lektor

- Lektor czyta nazwę kafelka, zakładki albo przycisku, na którym stoi podświetlenie. Włączanie i wyłączanie: przycisk View na padzie (dwa prostokąty) albo klawisz L.
- Przycisk „Dokończ” na górnym pasku dobiera brakujące warstwy (bębny, bas, akordy, melodię) do tego, co dziecko już położyło. Można go cofnąć przyciskiem B.

## Na komputerze

Najprościej: otwórz `Mini Music Maker PC.html` (osobny plik, dźwięki są w nim wbudowane). Sam `index.html` z tego folderu otwarty z dysku nie wczyta nagrań, bo przeglądarka blokuje odczyt plików obok; wtedy program użyje dawnych dźwięków z syntezy.

## Pliki

- `snd/` – nagrania (Ogg Opus). `js/sounds.js` – ich lista i wysokości nut.
- `js/voicedata.js` – nagrania lektora; `js/voiceclips.js` – ich lista; `js/words.js` – wymowa trudnych nazw
- `js/synth.js` – syntezatory i dźwięki zapasowe
- `js/library.js` – kafelki, akordy, zestawy, losowanie, kolejność w szufladzie (`ORDER`)
- `js/engine.js` – mikser, wczytywanie nagrań, planista nut, eksport WAV
- `js/app.js` – ekran, pad, zapis; `js/creatures.js` – stworki; `js/icons.js` – ikony; `js/qr.js` – kody QR
- `sw.js` – działanie bez internetu

Krój pisma: Poppins Bold (licencja SIL Open Font License 1.1), wbudowany w `css/style.css`.
