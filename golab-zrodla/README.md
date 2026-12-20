# Pigeon Apocalypse – projekt źródłowy ODZYSKANY z eksportu (20.12.2026)

Oryginalny projekt Godot v0.4 nie trafił do repozytorium – był tylko eksport Web (`golab/`).
Ten folder został odtworzony z `golab/index.pck`:

| Część | Jak odzyskana | Wierność |
|---|---|---|
| `scripts/*.gd` (17 plików, 4675 linii) | dekoder tokenów binarnych GDScript (`tools/gdc2gd.py`) | kod, nazwy, stałe i numery linii jak w oryginale; **komentarze utracone** (nie ma ich w eksporcie), odstępy wokół operatorów mogą się różnić |
| `main.tscn` | wczytana scena z eksportu i zapisana przez Godot jako tekst | pełna |
| `shaders/*.gdshader` | wprost z paczki (tekst) | pełna |
| `textures/*.png` | rozpakowane z tekstur skompresowanych (S3TC/DXT) | jakość jak w eksporcie (lekko stratna względem PNG z generatora) |
| `project.godot` | odtworzony z `project.binary` | ustawienia równe domyślnym nie są zapisywane w eksporcie, więc ich tu nie ma (działają tak samo) |
| `export_presets.cfg` | nowy, na wzór Kaiju (Web, jednowątkowy) | – |

**Weryfikacja dekodera:** ten sam dekoder odtworzył skrypty Kaiju City z jego eksportu, a gra na odtworzonych skryptach przeszła
autotest 3600 klatek bez błędów (porównanie ze źródłami Kaiju: ta sama liczba linii, 4356).

**Weryfikacja tego projektu:** import w Godot 4.7.1 bez błędów; własny autotest gry (`POC_SELFTEST=2`): miasto 136 budynków,
236 NPC, 26 aut, trafienia, ragdolle, odrywanie elementów, szyby, karambole – bez błędów skryptów; eksport Web buduje się
i ładuje w Chrome. Na Xboxie NIE testowane. Opublikowana gra w `golab/` NIE została zmieniona.

Jeśli masz jeszcze oryginalny zip projektu z rozmowy o gołębiu – oryginał (z komentarzami) jest lepszy niż ta rekonstrukcja.
