# Wdrożenie na hostingu HTTPS i uruchomienie na Xboxie

Tryb offline (Service Worker) i trwały zapis działają tylko, gdy gra jest otwierana przez **https://** (albo `http://localhost` na komputerze). Gra to zwykłe pliki statyczne – wystarczy dowolny darmowy hosting statyczny. Nie potrzeba bazy danych ani serwera aplikacji.

Wgrywasz **zawartość** folderu gry (tak, żeby `index.html` był w katalogu głównym strony). Foldery `tests/`, `tools/`, `cards-src/` nie są potrzebne do grania, ale nie przeszkadzają.

## Opcja A – Netlify Drop (najprościej, bez konta Git)

1. Na komputerze wejdź na `https://app.netlify.com/drop`.
2. Przeciągnij cały rozpakowany folder gry na stronę.
3. Po kilku sekundach dostaniesz adres w stylu `https://nazwa-123.netlify.app`.
4. (Opcjonalnie) Załóż darmowe konto, żeby strona nie wygasła i żeby móc zmienić nazwę adresu na łatwiejszą do wpisania padem.

## Opcja B – GitHub Pages

1. Utwórz repozytorium na GitHubie i wgraj do niego pliki gry (przycisk „Add file → Upload files”).
2. Ustawienia repozytorium → **Pages** → Source: „Deploy from a branch”, gałąź `main`, folder `/ (root)`.
3. Po minucie gra będzie pod adresem `https://<login>.github.io/<repozytorium>/`.

## Opcja C – Cloudflare Pages

1. `https://pages.cloudflare.com` → Create a project → **Direct Upload**.
2. Wgraj folder gry. Adres: `https://<nazwa>.pages.dev`.

## Uruchomienie na Xbox Series S

1. Włącz **Microsoft Edge** na konsoli.
2. Wpisz adres gry (np. `https://nazwa.netlify.app`). Krótki adres łatwiej wpisać padem.
3. Poczekaj, aż pojawi się ekran główny. Przy **pierwszym** uruchomieniu gra zapisuje swoje pliki do pamięci podręcznej.
4. **Odśwież stronę raz** (przy włączonym internecie). Od tej chwili w *Ustawienia → Tryb offline* powinien być napis „Gotowe: … plików zapisanych. Gra uruchomi się bez internetu”.
5. Dodaj stronę do ulubionych w Edge (lub przypnij do ekranu startowego), żeby uruchamiać ją jednym kliknięciem.
6. W *Ustawienia → Pełny ekran* możesz ukryć pasek przeglądarki.
7. W *Ustawienia → Dane → Chroń dane* poproś przeglądarkę o trwałe przechowywanie (zmniejsza ryzyko automatycznego czyszczenia).

## Aktualizacja gry

1. Zmień w `sw.js` wartość `CACHE_VERSION` (np. z `tatasyn-v1.0.0` na `tatasyn-v1.0.1`).
2. Wgraj nowe pliki na ten sam adres.
3. Na konsoli otwórz grę z internetem. Pojawi się komunikat „Nowa wersja gry” – w Ustawieniach naciśnij **Zainstaluj aktualizację**.

Wspomnienia, zdjęcia, własne karty i postępy są w IndexedDB i **nie są usuwane** przy aktualizacji. Mimo to przed większą zmianą zrób kopię zapasową.

## Ważne

- Dane zapisują się **dla konkretnego adresu i konkretnego urządzenia**. Zmiana adresu strony (np. przeniesienie z Netlify na GitHub Pages) oznacza pustą Księgę Wspomnień pod nowym adresem – przenieś dane eksportem/importem.
- Nie otwieraj gry w trybie InPrivate – przeglądarka nie zapisze wtedy danych na stałe.
