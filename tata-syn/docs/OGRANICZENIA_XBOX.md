# Ograniczenia środowiska Microsoft Edge na Xbox Series S

**Najważniejsze:** gra **nie była uruchamiana na fizycznym Xboxie Series S** – nie miałem do niego dostępu. Wszystkie testy wykonano w przeglądarce Chromium na komputerze (Edge na Xboxie też jest oparty na Chromium). Poniżej uczciwy opis tego, co może się różnić, i jak gra sobie z tym radzi.

## 1. Pad i przycisk B
- Gra czyta pad przez standardowe Gamepad API i ma własną nawigację (nie polega na fokusie przeglądarki).
- Edge na Xboxie może traktować **B** jako „Wstecz” przeglądarki. Gra przechwytuje to zdarzenie i zamienia je na swoje „Wróć” (bez opuszczania strony). Jeśli mimo to strona się cofnie, otwórz ją ponownie – postęp jest zapisany.
- Przycisk **Menu ☰** może otwierać menu przeglądarki zamiast menu gry. Pauza i Ustawienia są też dostępne przyciskiem **B** i na ekranie.
- Jeśli na ekranie pojawia się kursor myszy (tryb kursora Edge), gra ignoruje go podczas używania pada, żeby nie „przeskakiwało” podświetlenie.
- Pad zaczyna działać po pierwszym naciśnięciu dowolnego przycisku – to zasada przeglądarek, nie błąd gry.

## 2. Lektor (polski głos)
- Dostępność polskich głosów w Edge na Xboxie **nie jest pewna** i może zależeć od wersji systemu i od połączenia z internetem (część głosów Microsoft działa tylko online).
- Stan lektora widać w *Ustawienia → Lektor*. Gdy brak polskiego głosu, gra **nie pokazuje fałszywego przycisku** – wyświetla „Lektor niedostępny” i działa w pełni bez niego.
- Gra preferuje głosy lokalne (działające offline), jeśli są dostępne.

## 3. Dźwięk
- Przeglądarki blokują dźwięk do pierwszej interakcji. Efekty uruchamiają się po pierwszym naciśnięciu przycisku. Jeśli Edge nie uzna naciśnięcia pada za interakcję, dźwięki ruszą po pierwszym użyciu klawiatury ekranowej lub kursora.

## 4. Zdjęcia i pliki
- Dodawanie zdjęć i import kopii wymagają okna wyboru pliku. Na konsoli może ono być niedostępne lub ograniczone. **Zdjęcia są opcjonalne** – cała reszta gry działa bez nich.
- Eksport kopii zapasowej tworzy plik `.json` do pobrania. Na Xboxie pobieranie plików może być ograniczone. Jeśli nie zadziała, kopii nie da się wtedy wykonać z konsoli – dane pozostają w pamięci Edge na Xboxie.
- Dane są przypisane do urządzenia: wspomnienia zapisane na telefonie nie pojawią się automatycznie na Xboxie (gra celowo niczego nie wysyła do internetu). Przeniesienie: eksport na jednym urządzeniu, import na drugim.

## 5. Pamięć i trwałość danych
- Przeglądarka może w skrajnych sytuacjach wyczyścić dane stron (brak miejsca, ręczne czyszczenie, tryb InPrivate). Użyj *Ustawienia → Chroń dane* i rób kopie zapasowe, gdy to możliwe.
- Zdjęcia są zmniejszane (do 1600 px, JPEG), żeby oszczędzać pamięć.

## 6. Tryb offline
- Działa po pierwszym otwarciu z **https://** i jednym odświeżeniu. Stan widać w *Ustawienia → Tryb offline*.
- Otwarcie pliku `index.html` bezpośrednio z dysku (file://) nie daje trybu offline ani pewnego zapisu – to ograniczenie przeglądarek.
- Nie mam potwierdzenia, że Edge na Xboxie zachowuje pamięć Service Workera po pełnym wyłączeniu konsoli. Mechanizm działa w testach na PC (start bez sieci: ok. 130–190 ms).

## 7. Pełny ekran i obszar bezpieczny TV
- *Ustawienia → Pełny ekran* ukrywa pasek przeglądarki, jeśli Edge na to pozwala. Jeśli nie – gra wyświetli komunikat.
- Interfejs ma margines bezpieczeństwa (~3% wysokości), żeby nic nie było ucięte na telewizorach z overscanem.

## 8. Wydajność
- Gra jest lekka (ok. 230 KB, bez silnika, bez WebGL, bez plików graficznych), ale **płynności na Series S nie zmierzyłem**.
- Jeśli animacje tła okażą się za ciężkie, gra wykryje to sama i włączy tryb oszczędny (albo zrób to ręcznie: *Ustawienia → Animacje → Ograniczone*, *Świetliki → Nie*). Tryb ograniczony daje stałe 60 kl./s nawet w programowym renderowaniu na PC.

## 9. Czcionki
- Gra nie pobiera czcionek z internetu. Używa systemowych: Segoe UI (interfejs) i Georgia (tytuły). Na Xboxie obie powinny być dostępne; w razie braku przeglądarka użyje podobnej czcionki zastępczej.
- Ikony odznak i menu to emoji – zależą od czcionki emoji systemu.

## Szybka lista kontrolna do sprawdzenia na konsoli
1. Czy pad porusza podświetleniem i A wybiera? 
2. Czy B cofa w grze, a nie wychodzi ze strony?
3. Czy w Ustawieniach lektor pokazuje polski głos?
4. Czy po odświeżeniu „Tryb offline” pokazuje „Gotowe”?
5. Czy animacje są płynne (jeśli nie – czy włączył się tryb oszczędny)?
6. Czy klawiatura ekranowa otwiera się na polach tekstowych po naciśnięciu A?
