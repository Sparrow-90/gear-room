# P3d — box na statywy i wyszarzanie w formularzu: projekt

**Status:** zaakceptowany przez użytkownika 2026-12-05; zaimplementowany (P3d gotowe).
**Gałąź:** `feat/p3d-tripod` (z `main` po PR #15).
**Wzór:** zdjęcie od użytkownika: biała skrzynia na kółkach z przegródkami w dwóch schodkowych rzędach; statywy foto i oświetleniowe stoją pionowo, nogami w dół.

## Po co
Statyw foto/wideo w aplikacji jest dziś zmniejszony (0,43 m), żeby leżał w slocie regału. W magazynie statywy stoją w boxie-organizerze. Box pozwala pokazać statyw w prawdziwej wielkości i trzymać wszystkie statywy w jednym meblu. Przy okazji formularz dodawania sprzętu ma pokazywać niepasujące opcje jako wyszarzone zamiast je ukrywać (mamy już trzy meble przyjmujące tylko część sprzętu).

## Cele
- Nowy typ mebla **„Box”** (`stand_box`), podłogowy, 8 przegródek (2 schodkowe rzędy po 4), rodzaj miejsca **`stand`**.
- **Statyw** (`tripod`) stoi **tylko** w boxie (`['stand']`) i ma nowy, pełnowymiarowy model stojący (ok. 0,85 m, złożony statyw wideo z głowicą).
- **Statyw oświetleniowy** (`light_stand`): wieszak albo box (`['hook', 'stand']`); w boxie ten sam model co na wieszaku, odwrócony nogami w dół.
- Formularz sprzętu: wyszarzone kategorie niepasujące do miejsca, z którego dodajemy; wyszarzone wolne miejsca niepasujące do kategorii.

## Poza zakresem
- Sprzęt zajmujący 2 sloty (pomysł zastąpiony boxem).
- Automatyczne przenoszenie statywów w istniejących bazach innych niż lokalne (bazy w chmurze jeszcze nie ma).

## Anty-cele
- Kamera, kabel czy cokolwiek poza statywami w boxie; statyw foto/wideo na półce, wieszaku czy tablicy.
- Box, w którym statywy przenikają ścianki albo się nawzajem.
- Formularz, w którym da się zapisać wyszarzoną kombinację.

## Decyzje użytkownika
- Box-organizer zamiast „statywu na 2 sloty”; w boxie statywy foto/wideo i oświetleniowe.
- Wariant B: statyw foto/wideo **tylko** w boxie, model pełnowymiarowy; mały model leżący znika.
- Wyszarzanie w obu miejscach formularza (kategorie i miejsca).
- Wymiary i 8 przegródek zaakceptowane.

## Rozważone podejścia
1. **Nowy mebel z rodzajem miejsca `stand` (wybrane)** — mechanika z P3b/P3c; zasada „jeden sprzęt, jedno miejsce” bez zmian.
2. Statyw na 2 sloty — przebudowa zajętości miejsc w aplikacji i bazie (pobranie, zwrot, usuwanie mebli). Odrzucone, box rozwiązuje to samo prościej.
3. Wariant A (statyw na półce lub w boxie) — odrzucony przez użytkownika na rzecz B.

## Projekt
### Box (`stand_box`)
- Etykieta „Box”. Podłogowy jak regał (dowolne miejsce, obrót o 90°, siatka 0,5 m, kolizje jak inne meble). Footprint **1,0 × 0,5 m**.
- 2 poziomy × 4 sloty: **poziom 1 = przedni rząd** (niska ścianka ok. 0,5 m), **poziom 2 = tylny rząd** (wyższa ścianka ok. 0,8 m); dna przegródek nisko nad podłogą (na kółkach). Wysokość mebla ok. 0,8 m.
- Rzędy leżą w różnej głębokości mebla: potrzebne lokalne przesunięcie slotu w osi z dla poziomu (np. nowe opcjonalne pole `FixtureTypeSpec.levelZ`), uwzględnione w `slotPosition` i obrocie.
- Model: biała skrzynia (kolory mebli z palety), schodkowe ścianki, przegródki, 4 kółka.
- Etykieta mebla nad tylną ścianką.

### Rodzaj miejsca `stand`
- `Mount` + `'stand'`; `CATEGORY_MOUNTS.tripod = ['stand']`, `light_stand = ['hook', 'stand']`; SQL `category_mounts` z tą samą mapą; `fixture_types.mount` dopuszcza `'stand'`.
- Model stojący: początek układu na dnie przegródki, model rośnie w górę (jak modele półkowe); wymiary w `MODEL_BOUNDS`/odpowiedniku per rodzaj miejsca (`boundsFor(category, 'stand')`).
- Statyw oświetleniowy w boxie: model wiszący z P3b obrócony nogami w dół.
- Statyw foto/wideo: nowy model stojący; model leżący usunięty (fallback `modelFor` pozostaje).

### Dane
- Seed demo (`src/domain/seed.ts`) i seed lokalnej bazy (`supabase/seed.sql`): dodany box; statywy foto/wideo przeniesione z półek do boxa.
- Migracja: typ mebla `stand_box`, `mount` `'stand'`, `category_mounts`. Istniejące wiersze z `tripod` na półce (tylko lokalne bazy) nie są przenoszone automatycznie — po `db reset` seed jest poprawny.

### Wyszarzanie w formularzu (`AssetFormDialog`)
- Lista kategorii: gdy formularz otwarto z konkretnego miejsca, kategorie, których to miejsce nie przyjmuje, są `disabled` (wyszarzone, nie do wybrania).
- Lista miejsc: wszystkie wolne miejsca pogrupowane po meblach; te niepasujące do wybranej kategorii są `disabled`. Gdy zmiana kategorii unieważnia wybrane miejsce, wybór przechodzi na pierwsze pasujące.
- Komunikat „brak miejsca” jak dziś, gdy żadne wolne miejsce nie pasuje; dla statywu: „Dodaj box w trybie budowy.”
- Okno zwrotu (`ActionDialog`, wybór slotu przez admina) — bez zmian (dalej tylko pasujące).

## Pozostawione wykonawcy
- Dokładny kształt modeli i boxa, dokładne wysokości ścianek i `levelHeights` (do akceptu na zrzutach); statywy nie przenikają ścianek.
- Sposób przesunięcia rzędów w głąb (`levelZ` lub inny), byle domena i scena były spójne.
- Brzmienie tekstów pomocniczych przy wyszarzonych opcjach.

## Akcept i weryfikacja
- **Zrzuty do akceptu przed bazą:** galeria (statyw stojący, statyw oświetleniowy stojący), scena z boxem pełnym statywów (oba rzędy) i formularz z wyszarzonymi kategoriami i miejscami.
- `npm test && npm run lint && npm run build`, `npx supabase db reset && npm run db:test`.
- E2E (nowy `e2e:standbox`): admin dodaje box w trybie budowy i zapisuje; dodaje statyw — w formularzu miejsca boxa aktywne, półki wyszarzone; z przegródki boxa kategorie inne niż statywy wyszarzone; członek pobiera i zwraca statyw. Istniejące E2E dostosowane do statywu w boxie. Komplet E2E na świeżej bazie.
