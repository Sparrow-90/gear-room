# Meble ścienne na czterech ścianach + półprzezroczystość na bliskich ścianach — design i plan

**Data:** 2026-12-08 · **Status:** do akceptu · **Makieta (prawdziwe ujęcia, 35% zaakceptowane):** https://claude.ai/artifact/6xn6ToifrbG4DnQdxGFx6B

## Po co
Od P4 widok obraca się co 90° i pokazuje różne pary ścian, ale wieszak i tablica (meble ścienne) mogą wisieć tylko na tylnej (rotation 0) i lewej (rotation 90) ścianie — znane ograniczenie zapisane w P4. Po obrocie na widocznych ścianach nie da się ich powiesić, a te z tylnej/lewej zasłaniają widok od strony kamery.

## Decyzje użytkownika
- Meble ścienne na **wszystkich czterech ścianach**.
- Mebel ścienny (i sprzęt na nim) na ścianie **bliskiej kamerze** (odciętej w danym widoku) rysowany z **35% krycia** (wariant b). Meble podłogowe bez zmian. Klikanie działa jak dotąd.

## Ustalenia (moje, do korekty)
- Ściany i obroty jak w `faceRoom`: tylna 0°, lewa 90°, przednia 180°, prawa 270° (tył mebla na ścianie, front do pokoju).
- **Przyciąganie** przy przeciąganiu: do najbliższej z 4 ścian (remis: kolejność tylna, lewa, przednia, prawa).
- **Dodanie z biblioteki:** pierwsze wolne miejsce najpierw na dwóch ścianach **widocznych** w obecnym widoku (`visibleWalls(shownQuarter)`), potem na pozostałych.
- **R / przycisk:** „Przenieś na kolejną ścianę” — kolejna ściana w kolejności tylna → lewa → przednia → prawa → tylna, jak najbliżej obecnego miejsca.
- Półprzezroczystość także w trybie budowy (spójnie z widokiem zwykłym).
- Reguła w bazie (`save_layout`, `NOT_ON_WALL`) zmieniana razem z domeną (`onWall`), jak dotąd.

## Plan

### Zadanie 1 — domena ścian (`src/domain/wall.ts`, `src/domain/mounts.ts`)
- `WallPlacement.rotation: 0 | 90 | 180 | 270`; `placeOnWall` dla 4 ścian (wzdłuż ściany: zakres i siatka jak `alongOf` w `faceRoom`).
- `snapToWall(type, x, z)`: najbliższa z 4 ścian.
- `nextWall(f)` zastępuje `otherWall`: kolejna ściana w cyklu 0→90→180→270→0.
- `wallSpot(draft, type, walls: Rotation[])`: przeszukuje ściany w podanej kolejności.
- `onWall(f)`: tył mebla na ścianie dla rotation 0/90/180/270 (`minZ=-d/2`, `minX=-w/2`, `maxZ=+d/2`, `maxX=+w/2`).
- Testy jednostkowe: każda ściana (snap, onWall true/false, cykl R, wallSpot z kolejnością, krawędzie/rogi, mebel 1,2 m nie wychodzi poza pokój).

### Zadanie 2 — store i UI
- `addDraftFixture`: `wallSpot(draft, type, [...visible, ...pozostałe])` z `visibleWalls(shownQuarter)` (mapowanie ściana → rotation).
- Obrót mebla ściennego (R/przycisk) → `nextWall`; etykieta `BuildPanel`: „Przenieś na kolejną ścianę”.
- Testy store/BuildPanel.

### Zadanie 3 — baza (migracja `20261208000020_walls_all.sql` + pgTAP)
- `create or replace function public.save_layout(...)` skopiowana z `20261205000018_stand_box.sql`, zmieniony tylko warunek `NOT_ON_WALL` na 4 ściany. Granty bez zmian.
- `supabase/tests/15_walls_all.test.sql`: wieszak/tablica na przedniej i prawej ścianie → ok; w środku pokoju i zły obrót przy ścianie → `NOT_ON_WALL`; dotychczasowe przypadki dalej działają.
- Lokalnie `db reset` + pełne `db:test`. Wgranie do chmury (`db push --remote`) dopiero za zgodą użytkownika, po scaleniu.

### Zadanie 4 — półprzezroczystość (scena)
- `isNearWall(rotation, quarter)` w `src/scene/viewQuarter.ts` (+ test): ściana mebla nie należy do `visibleWalls(quarter)`.
- Komponent `NearWallFade` (z doświadczeń ze spike'u `spike/near-wall-fade`): krycie 0.35, `transparent`, `depthWrite: false` na **sklonowanych** materiałach (wspólne materiały innych mebli nietknięte), przywrócenie po zmianie widoku, ponowne zastosowanie po doładowaniu modeli/napisów. Używany w `SavedWorld` i `BuildLayer` dla mebli ściennych.
- Test: dla mebla na bliskiej ścianie materiały mają opacity 0.35, na widocznej — bez zmian.

### Zadanie 5 — weryfikacja i dokumentacja
- `npm test`, `tsc -b`, `db:test`, `e2e:hanger`, `e2e:pegboard` lokalnie.
- Zrzuty 4 ćwiartek z wieszakiem/tablicą na każdej ścianie (sprawdzenie wzrokowe).
- `docs/PROGRESS.md`: usunąć „Ograniczenie” z P4, opisać zmianę.
