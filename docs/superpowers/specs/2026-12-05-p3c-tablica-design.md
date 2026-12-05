# P3c — tablica perforowana, kable i nowy wygląd akcesoriów: projekt

**Status:** zrealizowane (2026-12-05), gałąź `feat/p3c-pegboard`.
**Gałąź:** `feat/p3c-pegboard` (z `main` po PR #14).
**Wzór:** tablica perforowana w stylu IKEA SKÅDIS: jasna płyta z owalnymi otworami, wpinane haczyki.

## Po co
W magazynie słuchawki i kable wiszą na haczykach tablicy perforowanej na ścianie. Aplikacja ma pokazać tablicę w pokoju, przypisać jej kołki słuchawkom i kablom (z wyglądem „wiszącym”) i nie pozwolić powiesić tam niczego innego. Przy okazji kable dostają własną kategorię, a akcesoria wygląd, który nie udaje kabla.

## Cele
- Nowy typ mebla **„Tablica”** (`pegboard`), wieszany na tylnej lub lewej ścianie, ze **stałym układem 8 kołków** (2 rzędy po 4).
- Nowy rodzaj miejsca **`peg`** („kołek tablicy”), odrębny od `hook` wieszaka.
- Nowa kategoria **„Kabel”** (`cable`): leży na półce albo wisi na kołku.
- **Słuchawki** mogą wisieć na kołku (nowy model wiszący), dalej mogą leżeć na półce.
- **Akcesoria:** nowy model — pojemnik organizer z drobiazgami; zostają tylko na półkach.

## Poza zakresem
- Swobodne wpinanie haczyków i półeczek, różne układy tablicy (użytkownik: „raz ustawiony”; warianty dopiero, gdy pojawi się potrzeba).
- Automatyczne przeniesienie istniejących kabli z „Akcesoriów” do „Kabli” (admin zmienia kategorię ręcznie w formularzu).
- Statyw foto/wideo na 2 sloty (P3d).

## Anty-cele
- Słuchawki lub kabel na wieszaku statywów; statyw lub inny sprzęt na tablicy.
- Wiszące modele, które przenikają się z modelami z drugiego rzędu albo wychodzą poza płytę na boki.
- Zmiana zachowania istniejącego sprzętu i mebli (poza samym wyglądem akcesoriów).

## Decyzje użytkownika
- Na kołkach tablicy wiszą słuchawki i kable; układ tablicy stały.
- 8 kołków.
- Kable jako osobna kategoria „Kabel” (wariant A), a nie „wszystkie akcesoria na tablicy”.
- Akcesoria: wygląd „pojemnik organizer z drobiazgami” (wariant 1).

## Rozważone podejścia
1. **Osobny rodzaj miejsca `peg` (wybrane)** — ta sama mechanika co P3b (`CATEGORY_MOUNTS` ↔ SQL `category_mounts`), a zasada „na wieszaku tylko statywy” zostaje szczelna.
2. Wspólny `hook` dla wieszaka i tablicy — słuchawki dałoby się powiesić na wieszaku; łamie decyzję z P3b. Odrzucone.
3. Konfigurowalny układ kołków w trybie budowy — znacznie większa praca (sloty zmienne per mebel), bez obecnej potrzeby. Odrzucone na teraz.
Dla kabli: osobna kategoria (wybrane) zamiast dopuszczenia całych akcesoriów na tablicę, bo wiszące akcesorium musiałoby mieć jeden wygląd (pokazałoby np. adapter jako kabel).

## Projekt
### Rodzaj miejsca `peg`
- `Mount = 'shelf' | 'hook' | 'peg'`; `FIXTURE_TYPES.pegboard.mount = 'peg'`.
- `CATEGORY_MOUNTS`: `headphones: ['shelf', 'peg']`, `cable: ['shelf', 'peg']`, `light_stand: ['hook']`, pozostałe `['shelf']`.
- SQL: `fixture_types.mount` dopuszcza `'peg'`; `category_mounts` odtworzona z tą samą mapą. `slot_accepts`, kolejność sprawdzeń (`UNKNOWN_SLOT → SLOT_MOUNT_MISMATCH → SLOT_OCCUPIED`) i kody błędów bez zmian.
- Formularz sprzętu i okno zwrotu filtrują miejsca jak dotąd przez `slotAccepts` — słuchawki i kable widzą półki i kołki tablicy.
- Komunikat „brak miejsca” w trybie budowy / formularzu (`noRoomNote`, dziś na sztywno dla `light_stand`) liczony z `CATEGORY_MOUNTS` (kategoria bez `shelf` → podpowiedź o meblu z jej rodzajem miejsca).

### Tablica (`pegboard`)
- Etykieta „Tablica”. Płyta **1,2 m** szerokości, ok. **0,8 m** wysokości, wisi mniej więcej między **1,0 a 1,8 m**; na podłodze pas **0,2 m** (wysięg kołków i wiszącego sprzętu). `levels: 2`, `slotsPerLevel: 4`, `levelHeights` = wysokości kołków rzędów (poziom 1 = dolny rząd, rosnąco jak w innych meblach).
- Rozstaw rzędów taki, żeby najdłuższy wiszący model z górnego rzędu nie dotykał kołków ani sprzętu dolnego rzędu; sprzęt dolnego rzędu nie schodzi poniżej ok. 0,9 m.
- Model: jasna płyta z siatką owalnych otworów (styl SKÅDIS), cienka, odsunięta od ściany na listwach; 8 kołków w kształcie haczyka. Kolory z palety mebli (`COLORS` / `MAT`), bez nowych kolorów spoza palety.
- **Ściana:** te same zasady co wieszak — `onWall` obejmuje `hanger` i `pegboard`; `NOT_ON_WALL` w `validateLayout` i `save_layout` (komunikat uogólniony, np. „Mebel ścienny musi wisieć na tylnej albo lewej ścianie.” — dokładne brzmienie do wyboru wykonawcy, spójne z obecnym). Przyciąganie do bliższej ściany, „Przenieś na drugą ścianę”, nowa tablica dodawana w pierwszym wolnym miejscu na ścianie — wszystko, co P3b zrobił dla wieszaka, działa dla każdego mebla ściennego (warunek po typie ściennym, nie po `=== 'hanger'`).
- Kolizje: prostokąt 1,2 × 0,2 m podlega `OVERLAP` / `OUT_OF_ROOM` jak inne meble. (Uwaga: wieszak i tablica na tej samej ścianie nie mogą się nakładać na podłodze — akceptujemy.)
- Biblioteka trybu budowy (`BuildToolbar`) dostaje „Tablica”.

### Kabel (`cable`)
- Kategoria „Kabel”, w `CATEGORIES` zaraz **przed „Akcesoria”**.
- Model półkowy: zwinięty w pętlę kabel z dwoma wtykami (XLR), leżący płasko — w duchu dotychczasowego zwoju z modelu akcesoriów.
- Model wiszący: ten sam kabel zwinięty i przewieszony przez kołek, pętla w dół, wtyki zwisają.

### Słuchawki — wersja wisząca
- Model wiszący: pałąk zawieszony na kołku, muszle w dół, kabel zwisa poniżej. Wersja leżąca (zaakceptowana w P3a) bez zmian.

### Akcesoria — nowy wygląd
- Niski, otwarty pojemnik (kuweta) z drobiazgami: filtr ND, rączka, etui na karty pamięci. Zastępuje zwój kabla + filtr + rączkę. Mieści się w najciaśniejszym slocie (szafa: 0,47 m szer., 0,42 m prześwitu); `MODEL_BOUNDS.accessory` zaktualizowane.

### Modele wiszące — konwencja
- Jak statyw z P3b: początek układu modelu w punkcie zawieszenia (kołek), model rośnie w dół; `MODEL_BOUNDS` z konwencją dla modeli wiszących. Zaznaczenie, dymek 3D i obrys „pobranego” miejsca działają dla nich jak dla statywu.
- `MODELS_BY_NAME.peg` = `{ headphones, cable }`; fallback `modelFor` bez zmian.

### Baza (Supabase)
- Migracja `20261205000017_pegboard.sql`: `fixture_types` (`mount` dopuszcza `peg`, wiersz `pegboard`), `fixtures_type_check` z `pegboard`, `assets_category_check` z `cable`, `category_mounts` z nową mapą; `create_asset` / `update_asset` (lista kategorii) i `save_layout` (`NOT_ON_WALL` dla `pegboard`) odtworzone z najnowszych definicji (P3b). Istniejące wiersze bez zmian.
- pgTAP: słuchawki i kabel na kołku → ok; słuchawki na wieszaku, statyw / kamera / akcesorium na tablicy → `SLOT_MOUNT_MISMATCH`; tablica poza ścianą → `NOT_ON_WALL`; istniejący sprzęt i wieszak bez zmian.

## Pozostawione wykonawcy
- Dokładne kształty i proporcje modeli oraz dokładne `levelHeights` tablicy (w ramach powyższych ograniczeń; do akceptu na zrzutach).
- Brzmienie uogólnionego komunikatu `NOT_ON_WALL` i podpowiedzi „brak miejsca”.
- Jak uogólnić warunki „mebel ścienny” w kodzie (np. stała lub pole w `FixtureTypeSpec`), byle domena i SQL zostały zgodne.

## Akcept i weryfikacja
- **Zrzuty do akceptu przed bazą:** galeria `?gallery` (kabel leżący i wiszący, słuchawki wiszące, nowe akcesoria, bez flag przekroczenia); scena: tablica na tylnej ścianie z 8 wiszącymi słuchawkami/kablami i tablica na lewej ścianie.
- `npm test && npm run lint && npm run build` (lint 0 ostrzeżeń), `npx supabase db reset && npm run db:test`.
- E2E (nowy skrypt `e2e:pegboard`): admin dodaje tablicę w trybie budowy (przyciąga się do ściany), zapisuje układ, dodaje kabel na kołek (w formularzu widać półki i kołki), próba przypisania statywu/kamery do tablicy niemożliwa; członek pobiera i zwraca słuchawki z tablicy. Komplet E2E na świeżej bazie.
