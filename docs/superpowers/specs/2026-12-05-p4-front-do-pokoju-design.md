# P4 — mebel przy ścianie sam odwraca się frontem do pokoju: projekt (krótki)

**Status:** zaakceptowany przez użytkownika 2026-12-05. Zmiana koloru mebli (notatka 7) odłożona na później (opcjonalnie). **Implementacja:** zrobiona w Task 1 (`faceRoom`), czeka na akcept zrzutów i regresję E2E.
**Gałąź:** `feat/p4-wall-snap` (z `main` po PR #16).

## Po co
Notatka 11: mebel postawiony przy ścianie ma sam obracać się frontem do pokoju, bez ręcznego „Obróć o 90°”.

## Cele / poza zakresem / anty-cele
- Cel: po upuszczeniu przeciąganego mebla podłogowego (`shelf`, `cabinet`, `table`, `case`, `stand_box`), który dotyka ściany pokoju, mebel staje tyłem do tej ściany i dalej do niej przylega.
- Poza zakresem: magnes (doskakiwanie z odległości), kolor mebli, zmiany w bazie (reguły zapisu układu bez zmian).
- Anty-cele: mebel odsunięty od ścian sam się obraca; po obrocie wychodzi poza pokój albo odkleja się od ściany; ręczny „Obróć o 90°” cofany automatycznie; zmiana zachowania wieszaka i tablicy.

## Decyzje użytkownika
- Wariant A: sam obrót przy dotknięciu ściany, bez magnesu.
- Wszystkie cztery ściany (także niewidoczne przednia i prawa).
- „Obróć o 90°” zostaje; automat działa przy następnym przeciągnięciu.

## Podejścia
- **A (wybrane):** obrót przy dotknięciu ściany po upuszczeniu.
- B: magnes + obrót — odrzucone przez użytkownika (nie da się postawić mebla celowo blisko ściany).
- Sama podpowiedź bez obrotu — nie spełnia notatki.

## Projekt
- Konwencja obrotu (jak `onWall`/`footprint`): tył mebla przy `rotation 0` → tylna ściana (−z), `90` → lewa (−x), `180` → przednia (+z), `270` → prawa (+x).
- „Dotyka ściany” = krawędź footprintu po przyciągnięciu do siatki leży na ścianie albo za nią (tolerancja 1e-6); mebel przeciągnięty za ścianę wraca do pokoju i przylega do niej. Strzałki w trybie budowy też przesuwają przez `moveDraftFixture`, więc działają tak samo.
- Po obrocie footprint może zamienić szerokość z głębokością: mebel ustawiany tyłem równo do tej ściany, pozycja wzdłuż ściany możliwie bliska poprzedniej, na siatce 0,5 m i w granicach pokoju.
- Narożnik (dotyka dwóch ścian): jeśli już stoi tyłem do jednej z nich — bez zmian; inaczej ściana, wzdłuż której leży dłuższy bok mebla (po obrocie mebel nie wystaje w głąb pokoju bardziej niż trzeba); remis → tylna, potem lewa, prawa, przednia.
- Mebel już stojący tyłem do dotykanej ściany — bez zmian.
- Tylko przy przeciąganiu (`moveDraftFixture`); dodawanie z biblioteki i „Obróć o 90°” bez zmian.

## Pozostawione wykonawcy
- Nazwa i miejsce funkcji domenowej (obok `wall.ts`), byle czysta i testowana jednostkowo.

## Akcept i weryfikacja
- Zrzuty: regał przeciągnięty pod każdą z czterech ścian i do narożnika.
- `npm test && npm run lint && npm run build`; E2E bez zmian zachowania (pełny zestaw na świeżej bazie).

## Dodatek (2026-12-05): obrót widoku co 90°
**Po co:** meble przy przedniej i prawej ścianie widać dziś tylko od tyłu (kamera ±45°, rysowane tylko ściany tylna i lewa). Użytkownik wybrał wariant A (spośród: A obrót co 90°, B swobodny 360°, C zostawić blokadę).
- Dwa przyciski obok „Widok domyślny”: ⟲ i ⟳ (etykiety dostępne, np. „Obróć widok w lewo/w prawo”) — obrót pokoju o 90° wokół środka; obecne ±45° zostaje jako wychylenie wokół wybranej ćwiartki; zoom i przesunięcie jak dziś.
- Zawsze rysowane są dwie ściany najdalsze od kamery (z linią przekroju na górze), dwie bliższe są pominięte — jak dziś tylna i lewa w widoku domyślnym.
- „Widok domyślny” wraca do ćwiartki domyślnej.
- Działa w EXPLORE i w trybie budowy; stan widoku nie jest zapisywany.
- Bez zmian: reguły mebli ściennych (wieszak i tablica nadal tylko przy tylnej/lewej ścianie — w obróconym widoku mogą wisieć przy niewidocznej ścianie; akceptujemy), baza danych.
- Zrzuty do akceptu: każda z czterech ćwiartek z regałami przy wszystkich ścianach; napisy mebli czytelne.
