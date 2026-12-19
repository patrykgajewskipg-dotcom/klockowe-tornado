# Spis funkcji

Stan każdej funkcji jest potwierdzony testami automatycznymi w Chromium na PC (szczegóły w `RAPORT_TESTOW.md`). Elementy zależne od konsoli opisuje `OGRANICZENIA_XBOX.md`.

## Ekran główny
- Logo TATA & SYN, podtytuł NASZA PRZYGODA, bajkowe tło: księżyc, latające wyspy z zamkiem, góry, woda, gwiazdy i świetliki.
- **Kontynuuj** – pojawia się, gdy jest rozpoczęta przygoda (stan karty i tury jest zapamiętany).
- **Losowa przygoda**, **Wybierz krainę**, **Karta dnia** (oznaczenie „nowa” / „odkryta”).
- **Księga Wspomnień**, **Własne Karty**, **Odznaki**, **Ustawienia**, **Sterowanie**.
- Napis: „Nie liczy się to, ile czasu mamy. Liczy się to, co razem z nim zrobimy”.
- Interfejs skaluje się do wysokości ekranu – czytelny z kanapy na telewizorze.

## 500 kart w 8 krainach
| Kraina | Kart |
|---|---|
| Królestwo Serc | 70 |
| Wyspa Śmiechu | 70 |
| Kraina Marzeń | 65 |
| Dolina Wspomnień | 60 |
| Wyspa Drużyny | 65 |
| Akademia Poznania | 60 |
| Świat Bohaterów | 55 |
| Kraina Niespodzianek | 55 |
| **Razem** | **500** |

- Każda karta ma unikalne ID (np. `SER-001`), tytuł, treść, opcjonalny dodatek, typ i krainę.
- Wszystkie karty są przygotowane wcześniej (`cards-src/*.txt`) – nic nie jest generowane w trakcie gry.

## 8 rodzajów kart (z ikoną i kolorem)
Wspólna · Taty · Synka · Dwóch odpowiedzi · Zadania · Wyobraźni · Niespodzianki · Bliskości.

## Mapa świata
- 8 krain rozmieszczonych w kręgu, połączonych ścieżką. Każda ma własny emblemat SVG, kolorystykę, opis, liczbę kart i pasek postępu („odkryte X z Y”).
- Animacja wyboru (powiększenie, kołysanie emblematu, poświata, zmiana barw tła).
- Wybór jednej lub wielu krain, „Zaznacz wszystkie”, długość: krótka (5), długa (15), losowa (6–12), bez limitu.

## Rozgrywka
- Karta zakryta → animacja odwracania 3D → ilustracja krainy, rodzaj karty, tytuł, duże pytanie.
- Pasek tur: „Teraz odpowiada Czarek” → „Teraz odpowiada tata” (kolejność do ustawienia: syn / tata / na zmianę).
- Przyciski: dalej, lektor, zapisz wspomnienie, pomiń, inna karta (przed odkryciem), pauza.
- W Dolinie Wspomnień zamiast „Pomiń” jest „Nie pamiętam – inne pytanie”.
- Losowanie: bez powtórek w sesji, bez natychmiastowych powtórek, mieszanie typów i krain, pamięć zagranych kart między sesjami (cykl przez całą talię).
- Brak limitu czasu, brak wpisywania odpowiedzi, zakończenie przygody w każdej chwili, automatyczny zapis stanu.
- Podsumowanie przygody: gwiazdki, nowe odznaki, zapis wspomnienia, „Jeszcze jedna przygoda”.

## Karta dnia
- Jedna specjalna (złota) karta dziennie, wybierana z lokalnej daty urządzenia – działa offline.
- Można ją zagrać ponownie tego samego dnia (bez dodatkowych gwiazdek).

## Księga Wspomnień (opcjonalna)
- Pytanie, odpowiedź syna, odpowiedź taty, notatki, data, opcjonalne zdjęcie (zmniejszane do 1600 px) i podpis.
- Przeglądanie, filtrowanie (wszystkie, ze zdjęciem, wg krainy; LB/RB), podgląd, edycja, usuwanie z potwierdzeniem.
- Wszystkie pola są opcjonalne. Zapis wspomnienia nigdy nie jest wymagany.

## Własne karty
- Tytuł, pytanie, dodatkowa część pytania, instrukcja, kraina, rodzaj karty; edycja i usuwanie.
- Pojawiają się w obu trybach gry i na mapie (liczba kart krainy rośnie).

## Gwiazdki i odznaki
- 1 gwiazdka za każdą wspólnie zagraną kartę. 24 odznaki – m.in. Pierwsza wspólna przygoda, Pierwsza odkryta kraina, Mistrzowie śmiechu, Drużyna marzeń, Skarbiec wspomnień, Sto wspólnych chwil.
- Nagrody wyłącznie za wspólną zabawę i odkrywanie gry – nigdy za treść odpowiedzi. Brak kar.
- Statystyki i postęp w każdej krainie.

## Lektor i dźwięk
- Polski lektor (Web Speech API): przeczytaj / zatrzymaj / ponownie, automatyczne czytanie (wł./wył.), wybór głosu, głośność, tempo, test.
- Uczciwy stan: gdy brak polskiego głosu, zamiast przycisku jest informacja „Lektor niedostępny”.
- Delikatne efekty dźwiękowe syntezowane w przeglądarce (bez plików), regulacja głośności 0–100%.

## Ustawienia
Imię syna · kto odpowiada pierwszy · lektor · głośności · animacje pełne/ograniczone · świetliki · podpowiedzi przycisków pada · pełny ekran · ochrona danych · eksport/import · stan trybu offline · instalacja aktualizacji · wyzerowanie postępów (wspomnienia zostają).

## Wydajność
- Bez silnika gier i bez WebGL. Grafika to wektory SVG generowane w kodzie – zero plików graficznych do pobrania (poza ikoną PWA). Całość ok. 230 KB.
- Animacje tylko na transform/opacity w osobnych warstwach.
- **Automatyczny tryb oszczędny**: po starcie gra mierzy płynność; jeśli spada poniżej ~38 kl./s, sama ogranicza animacje tła (jednorazowo, z komunikatem; można cofnąć w Ustawieniach).

## Offline i dane
- Service Worker z wersjonowaną pamięcią podręczną, PWA (manifest, ikony).
- IndexedDB (osobne magazyny: ustawienia/postępy, wspomnienia, zdjęcia, własne karty), awaryjnie localStorage. Wersjonowanie schematu, migracje tylko dodające.
- Eksport kopii (JSON ze zdjęciami), import z walidacją i sanityzacją – import tylko dodaje dane, niczego nie kasuje.
- Komunikaty o błędach zapisu i pełnej pamięci, informacja o zajętym miejscu.

## Bezpieczeństwo emocjonalne
- Krótkie, proste pytania (test: maks. 22 słowa).
- Automatyczny test pilnuje braku: wybierania między rodzicami, sekretów, konfliktów dorosłych, poczucia winy, wymuszonego dotyku.
- Gesty bliskości zawsze dobrowolne („jeśli obaj macie ochotę”, „można też wybrać piątkę”).
- Tata też odpowiada: o emocjach, strachu, błędach, marzeniach.
- Karty o proszeniu o pomoc, smutku, złości i rozpoznawaniu potrzeb.
- Każdą kartę można pominąć.
