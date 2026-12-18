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

Ze ścieżek w górę podświetlenie zawsze staje na „Graj”.

## Długość piosenek

Plansza ma 128 taktów, czyli ok. 4–5 minut (zależnie od tempa). Czas piosenki widać po prawej stronie paska nad planszą.
- **Zestawy** i **Losuj** od razu dają pełną piosenkę: wstęp, zwrotki, refreny, przejście bez bębnów i zakończenie.
- **Dokończ** robi to samo z tym, co ułożyło dziecko: jego początek zostaje, a dalej program dopisuje resztę piosenki.
- Stare zapisy (16 taktów) wczytują się normalnie.

## Samouczek

- Samouczek włącza się tylko na życzenie: „Zestawy” → „Samouczek”. Pokazuje, jak zacząć od perkusji (stopa, werbel, hi-hat na osobnych ścieżkach), a potem dokładać bas i instrumenty coraz później. Przytrzymanie B (Esc) go kończy.
- Przycisk „Dokończ” na górnym pasku dobiera brakujące warstwy (bębny, bas, akordy, melodię) do tego, co dziecko już położyło. Można go cofnąć przyciskiem B.

## Na komputerze

Najprościej: otwórz `Mini Music Maker PC.html` (osobny plik, dźwięki są w nim wbudowane). Sam `index.html` z tego folderu otwarty z dysku nie wczyta nagrań, bo przeglądarka blokuje odczyt plików obok; wtedy program użyje dawnych dźwięków z syntezy.

## Pliki

- `snd/` – nagrania (Ogg Opus). `js/sounds.js` – ich lista i wysokości nut.
- `js/synth.js` – syntezatory i dźwięki zapasowe
- `js/library.js` – kafelki, akordy, zestawy, losowanie, kolejność w szufladzie (`ORDER`)
- `js/engine.js` – mikser, wczytywanie nagrań, planista nut, eksport WAV
- `js/app.js` – ekran, pad, zapis; `js/creatures.js` – stworki; `js/icons.js` – ikony; `js/qr.js` – kody QR
- `sw.js` – działanie bez internetu

Krój pisma: Poppins Bold (licencja SIL Open Font License 1.1), wbudowany w `css/style.css`.

## Granie we dwóch
Podłącz drugi pad i wciśnij na nim dowolny przycisk – pojawi się pomarańczowa ramka z „2”. Drugi gracz ma własny klocek (widać go w rogu ramki): w dół do szuflady, A wybiera, A kładzie, Y – cztery naraz albo usuwa, B – wróć/cofnij, LB/RB – zakładki.

## Wibracje
Pad lekko drży w rytm bębnów i basu. Przycisk „Widok” (⧉, dwa kwadraciki) lub klawisz L włącza i wyłącza wibracje.
