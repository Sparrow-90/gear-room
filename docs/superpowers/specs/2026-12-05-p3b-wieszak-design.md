# P3b — wieszak ścienny i statyw oświetleniowy: projekt

**Status:** zaakceptowany przez użytkownika 2026-12-05; zaimplementowany (P3b gotowe, 2026-12-05).
**Gałąź:** `feat/p3-gear-furniture` (na P3a, niescalone).
**Wzór:** zdjęcie od użytkownika (wieszak na statywy w stylu Manfrotto): płaska listwa z wycięciami na dwóch wspornikach L, statywy wiszą pionowo na czopie, nogami w dół.

## Po co
W magazynie statywy oświetleniowe wiszą na wieszaku na ścianie. Aplikacja ma pokazać ten wieszak w pokoju, przypisać statywy do jego miejsc i nie pozwolić odłożyć statywu gdzie indziej (ani niczego innego na wieszak).

## Cele
- Nowy typ mebla **„Wieszak”** (`hanger`), wieszany na tylnej lub lewej ścianie.
- Nowa kategoria **„Statyw oświetleniowy”** (`light_stand`) z modelem złożonego statywu wiszącego na czopie.
- Nowa reguła **rodzaju miejsca**: sloty mebla są „półką” (`shelf`) albo „haczykiem” (`hook`); każda kategoria ma listę dozwolonych rodzajów i model dla każdego z nich.
- Reguła pilnowana w aplikacji i w bazie.

## Poza zakresem
- Tablica perforowana i wiszące wersje innych modeli (P3c; mechanizm z P3b ma je umożliwić bez przebudowy).
- Ogólne „przyciąganie do ściany” dla mebli podłogowych (P4, notatka 11).
- Statyw foto/wideo na 2 sloty (P3d).

## Anty-cele
- Metrowy statyw na półce (przebija mebel w 3D) albo kamera na wieszaku.
- Wieszak „w powietrzu” na środku pokoju albo na niewidocznej ścianie.
- Zmiana zachowania istniejących mebli i sprzętu.

## Decyzje użytkownika
- Statyw oświetleniowy wisi na wieszaku; na wieszaku wiszą **tylko** statywy oświetleniowe.
- Kolejność P3: P3a → **P3b** → P3c → P3d.
- Podejście 3: rodzaj miejsca (`shelf` / `hook`), a nie lista par mebel ↔ kategoria ani sam filtr w formularzu.

## Rozważone podejścia
1. Lista dozwolonych par „mebel ↔ kategoria” w aplikacji i bazie — szczelne, ale na sztywno dla jednej pary.
2. Tylko filtr w formularzu — łatwy do obejścia (zwrot na inny slot, API); odrzucone.
3. **Rodzaj miejsca `shelf` / `hook` (wybrane)** — ten sam koszt co 1, a P3c (haczyki tablicy, wiszące słuchawki) dopisuje tylko dane i modele.

## Projekt
### Rodzaj miejsca
- `FixtureTypeSpec.mount: 'shelf' | 'hook'` — regał, szafa, stół, walizka: `shelf`; wieszak: `hook`. Rodzaj slotu wynika z typu jego mebla (bez nowej kolumny w `slots`).
- `CATEGORY_MOUNTS: Record<Category, Mount[]>` (domena) — `light_stand: ['hook']`, wszystkie pozostałe: `['shelf']`.
- Funkcja domenowa `slotAccepts(state, slotId, category): boolean`.
- Nowy kod błędu **`SLOT_MOUNT_MISMATCH`** (tekst: „Ten sprzęt nie pasuje do tego miejsca.”) — w `createAsset`, `updateAsset` (zmiana kategorii lub miejsca), `returnAsset` z innym slotem (admin) i przy imporcie / walidacji, gdzie dziś sprawdzany jest slot.
- Formularz sprzętu (`AssetFormDialog`): lista wolnych miejsc filtrowana do pasujących dla wybranej kategorii; gdy żadne nie pasuje — komunikat „Brak wolnego miejsca dla tej kategorii. Dodaj wieszak w trybie budowy.” (dla statywu) / ogólny odpowiednik.
- Okno zwrotu (admin, wybór slotu): tylko pasujące sloty.

### Wieszak (`hanger`)
- Wymiary: listwa **1,5 m** szerokości, wysięg od ściany **0,3 m** (pas podłogi zajęty pod wiszącymi statywami), listwa na wysokości **1,9 m**; 1 poziom, **6 slotów** (`levelHeights: [1.9]`, `slotsPerLevel: 6`).
- Model mebla: listwa z 6 wycięciami, dwa wsporniki L przy ścianie, kolory jak inne meble (`COLORS.shelf` / ciemny metal z palety); etykieta mebla jak u innych.
- **Ściana:** wieszak musi stać tyłem do tylnej ściany (`rotation 0`, tył przy `z = -ROOM.depth/2`) albo do lewej ściany (`rotation 90`, tył przy `x = -ROOM.width/2`). Nowy błąd układu **`NOT_ON_WALL`** („Wieszak musi wisieć na tylnej albo lewej ścianie.”) w `validateLayout` i w `save_layout` (SQL).
- Tryb budowy: przeciąganie wieszaka przyciąga go do bliższej z dwóch ścian (pozycja wzdłuż ściany według siatki 0,5 m, obrót ustawiany automatycznie); przycisk „Obróć o 90°” dla wieszaka przenosi go na drugą ścianę zamiast obracać. Nowy wieszak w bibliotece trybu budowy dodawany w pierwszym wolnym miejscu na ścianie.
- Kolizje: wieszak ma zwykły prostokąt na podłodze (1,5 × 0,3 m) i podlega tym samym regułom `OVERLAP` / `OUT_OF_ROOM` co meble podłogowe.

### Statyw oświetleniowy (`light_stand`)
- Kategoria „Statyw oświetleniowy”, w `CATEGORIES` zaraz po „Lampa” (`light`).
- Model: złożony statyw (trzy złożone nogi, rura z dwoma pokrętłami, czop u góry) długości ok. **1,0 m**, wiszący pionowo; początek układu modelu w punkcie zawieszenia (czop), model rośnie w dół. Wymiary w `MODEL_BOUNDS` z opisem konwencji dla modeli wiszących.
- Zaznaczenie (obrys), dymek 3D i obrys „pobranego” miejsca działają także dla modelu wiszącego (pozycja liczona od punktu zawieszenia w dół).
- `MODELS` dostaje wersję według rodzaju miejsca: `modelFor(category, mount)`; dla `shelf` dotychczasowe modele, dla `hook` statyw. Kategoria bez modelu dla danego rodzaju → fallback jak w P3a.

### Baza (Supabase)
- Migracja: `fixtures.type` dopuszcza `hanger`; `assets.category` dopuszcza `light_stand`; listy w `create_asset` / `update_asset` rozszerzone.
- Funkcja SQL `slot_mount(workspace_id, slot_id)` (z typu mebla) i sprawdzenie `SLOT_MOUNT_MISMATCH` w `create_asset`, `update_asset`, `return_asset` (zmiana slotu) — w tej samej kolejności co domena.
- `save_layout`: `NOT_ON_WALL` dla wieszaka; `REMOVED_WITH_ASSETS` bez zmian.
- pgTAP dla nowych reguł.

## Pozostawione wykonawcy
- Dokładny kształt modeli (do akceptu na zrzutach).
- Miejsce kodu przyciągania do ściany w trybie budowy (zgodnie z obecną strukturą `BuildLayer`).
- Gdzie dokładnie w kolejności sprawdzeń RPC wstawić `SLOT_MOUNT_MISMATCH` (po `UNKNOWN_SLOT`, przed `SLOT_OCCUPIED`) — z zachowaniem zgodności domena ↔ SQL.

## Akcept i weryfikacja
- **Zrzuty do akceptu przed resztą:** galeria (statyw wiszący), wieszak z 6 statywami na tylnej ścianie i wieszak na lewej ścianie w scenie.
- `npm test && npm run lint && npm run build`, `npm run db:test`.
- E2E (nowy skrypt `e2e:hanger`): admin dodaje wieszak w trybie budowy (przyciąga się do ściany), zapisuje układ, dodaje statyw oświetleniowy (w formularzu tylko miejsca wieszaka), próba przypisania kamery do wieszaka niemożliwa; członek pobiera i zwraca statyw. Komplet E2E na świeżej bazie.
