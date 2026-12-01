# Room Builder & Catalog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Administrator buduje układ magazynu w trybie budowy 3D (moduły: regał, szafa, stół, walizka) i prowadzi katalog sprzętu (dodaj / edytuj / wycofaj, 8 rodzajów z modelami 3D).

**Architecture:** Nowe czyste reguły domenowe (`layout.ts`, `catalog.ts` w `src/domain`) mają ten sam kontrakt co istniejące `rules.ts`: `RuleResult`, idempotencja po `operationId`, brak mutacji. Store wywołuje je i trzyma nie-persystowany stan trybu budowy (`build`). Scena rysuje moduły generycznie na podstawie katalogu typów `FIXTURE_TYPES`.

**Tech Stack:** React 19 + TS, Zustand persist, React Three Fiber + Drei, Vitest + RTL.

**Spec:** `docs/superpowers/specs/2026-12-01-room-builder-catalog-design.md` (zwłaszcza sekcja „Decyzje doprecyzowane…”)

## Global Constraints
- Aplikacja w `gearroom/`, polecenia `npm` z `gearroom/`. Gałąź `feat/room-builder`. Bez nowych zależności.
- Tylko `role === 'admin'` widzi tryb budowy i akcje katalogu. Każda reguła zwraca `NOT_ADMIN` dla członka.
- Siatka 0,5 m. Pokój stały: `ROOM = { width: 8, depth: 6 }`, środek w (0,0).
- Typy modułów (ślad szer × głęb w m, wysokość, poziomy × miejsca): Regał `shelf` 2×0,5, 2,1, 3×3; Szafa `cabinet` 1×0,5, 2,0, 4×2; Stół `table` 1,5×1, 0,75, 1×3; Walizka `case` 1×0,5, 0,35, 1×2.
- Kategorie i etykiety PL: camera Kamera, lens Obiektyw, microphone Mikrofon, light Lampa, tripod Statyw, battery Akumulator, recorder Rejestrator, accessory Akcesoria.
- Id slotu `${prefix}-${level}-${index}`, etykieta `${prefix}·${level}·${index}`, id modułu `F-${prefix}`. Prefiksy A…Z, AA, AB…, nigdy nie używane ponownie.
- Kod sprzętu `GR-` + 4 cyfry (max istniejących + 1).
- Tekst UI po polsku, style z tokenów, `MOBILE_QUERY` z `src/styles/breakpoints.ts`. Tryb budowy niedostępny na mobile („Tryb budowy jest dostępny na komputerze”).
- Scena `frameloop="demand"`: zmiany draftu i przeciąganie muszą wywołać `invalidate()`.
- Identyfikatory przez `uuid()` z `src/lib/uuid.ts`. Okna dialogowe przez natywny `<dialog>`, nigdy `confirm()` ani `alert()`.
- UI nigdy nie pokazuje sukcesu przed `ok: true`.

## Review Focus
1. **Stary zapisany stan (persist v1)** wczytuje się po migracji bez utraty sprzętu, wypożyczeń i historii. Test w Task 1.
2. **Usunięcie modułu, w którym leży sprzęt** (także na `lastSlotId` po zwrocie do innego slotu): zapis jest zablokowany z czytelnym komunikatem. Test w Task 2.
3. **Wycofanie sprzętu z otwartą usterką:** zgłoszenie się zamyka, a nic później nie przywraca sprzętu do AVAILABLE. Test w Task 2.
4. **Przeciągnięcie modułu poza pokój albo na inny:** czerwone podświetlenie, „Zapisz” nieaktywny, „Anuluj” przywraca zapisany układ bez zmian w danych. Testy w Task 3 (store) i Task 5 (UI).
5. **Dodanie sprzętu w zajęte miejsce albo z pustą nazwą:** błąd w pop-upie, nic nie zapisane. Test w Task 2 i Task 6.

---

### Task 1: Model danych, katalog typów, migracja

**Files:** Modify `gearroom/src/domain/types.ts`, `seed.ts`, `selectors.ts`, `gearroom/src/store/useGearStore.ts` (persist v2 + migrate). Create `gearroom/src/domain/fixtureTypes.ts`, `gearroom/src/domain/categories.ts`. Tests: `fixtureTypes.test.ts`, `selectors.test.ts`, `useGearStore.test.ts`.

**Interfaces (Produces):**
```ts
// types.ts
export type FixtureType = 'shelf' | 'cabinet' | 'table' | 'case';
export type Category = 'camera'|'lens'|'microphone'|'light'|'tripod'|'battery'|'recorder'|'accessory';
export interface Fixture { id: string; type: FixtureType; prefix: string; label: string; x: number; z: number; rotation: 0|90|180|270 }
export interface Asset { /* as before */ homeSlotId: string | null; lastSlotId: string | null; /* … */ }
export type EventAction = 'CHECKOUT'|'RETURN'|'ISSUE_REPORTED'|'ISSUE_RESOLVED'|'LAYOUT_SAVED'|'ASSET_CREATED'|'ASSET_UPDATED'|'ASSET_ARCHIVED';
export interface GearState { /* as before */ layoutVersion: number; nextFixturePrefix: string }
export type RuleError = /* existing */ | 'LAYOUT_CONFLICT' | 'INVALID_LAYOUT' | 'EMPTY_NAME' | 'UNKNOWN_SLOT' | 'SLOT_OCCUPIED';
// fixtureTypes.ts
export interface FixtureTypeSpec { type: FixtureType; label: string; width: number; depth: number; height: number; levels: number; slotsPerLevel: number; levelHeights: number[] }
export const FIXTURE_TYPES: Record<FixtureType, FixtureTypeSpec>;
export function footprint(f: Pick<Fixture,'type'|'x'|'z'|'rotation'>): { minX: number; maxX: number; minZ: number; maxZ: number };
export function slotsFor(f: Fixture): Slot[];          // generates `${prefix}-${level}-${index}` slots
export function nextPrefix(p: string): string;          // 'A'→'B', 'Z'→'AA', 'AZ'→'BA'
// categories.ts
export const CATEGORIES: { value: Category; label: string }[];  // 8 entries, order as Global Constraints
export function categoryLabel(c: Category): string;
// selectors.ts: AssetView.homeSlot / fixture become optional (undefined for ARCHIVED with null slot)
```
- `levelHeights`: shelf `[0.35, 1.0, 1.65]` (as today); cabinet 4 evenly spaced; table `[0.75]`; case `[0.35]`. Exact values are the implementer's choice.
- Seed: `F-A` `{ type:'shelf', prefix:'A', label:'REGAŁ A', x:-1, z:-2.75, rotation:0 }`, `layoutVersion: 1`, `nextFixturePrefix: 'B'`, slots unchanged.
- Persist: `version: 2`. `migrate(v1)` adds `type:'shelf'` and a prefix from the slot ids to fixtures, removes `levels` / `slotsPerLevel`, snaps x/z to the grid (z → −2.75 for F-A), sets `layoutVersion: 1` and `nextFixturePrefix` to the next letter after the highest existing one. A corrupt shape still falls back to the seed.
- Selectors and UI: an asset without `homeSlotId` (ARCHIVED) is not shown in the scene, and the list shows the slot as „—”. `selectAssetView` returns a view without `homeSlot` instead of `undefined` when the asset exists.
- Scene `slotPosition` uses `FIXTURE_TYPES` (a generalisation of the shelf case; the existing layout tests stay green after adjusting z).

- [ ] **Step 1:** Write tests:
  - `footprint` for shelf at rotation 0 and 90 (width and depth swap);
  - `slotsFor(F-A)` gives 9 slots whose ids equal the seed's;
  - `nextPrefix`: A→B, Z→AA, AZ→BA;
  - `CATEGORIES.length === 8`;
  - selectors: an ARCHIVED asset with `homeSlotId: null` gives a view without `homeSlot`;
  - store: a v1 persisted payload (seed v1 plus one loan and one event) migrates to v2 with the loan and event intact, F-A z −2.75, `nextFixturePrefix 'B'`.
- [ ] **Step 2:** `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Keep every existing test green.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(domain): fixture types, categories, nullable home slot, persist v2`.

---

### Task 2: Reguły układu i katalogu

**Files:** Create `gearroom/src/domain/layout.ts`, `gearroom/src/domain/catalog.ts`, `gearroom/src/domain/occupancy.ts`. Modify `gearroom/src/domain/rules.ts` (guards for ARCHIVED). Tests: `layout.test.ts`, `catalog.test.ts`, `rules.test.ts`.

**Interfaces (Produces):**
```ts
// occupancy.ts
export function occupiedSlotIds(s: GearState, exceptAssetId?: string): Set<string>; // home+last of non-ARCHIVED assets
// layout.ts
export type LayoutIssue =
  | { code: 'OVERLAP'; fixtureIds: [string, string] }
  | { code: 'OUT_OF_ROOM'; fixtureId: string }
  | { code: 'EMPTY_NAME'; fixtureId: string }
  | { code: 'DUPLICATE_NAME'; fixtureIds: string[] }
  | { code: 'REMOVED_WITH_ASSETS'; fixtureId: string; assetIds: string[] };
export function validateLayout(fixtures: Fixture[], s: GearState): LayoutIssue[];
export function saveLayout(s: GearState, fixtures: Fixture[], expectedVersion: number, ctx: OpContext): RuleResult;
// catalog.ts
export interface NewAsset { name: string; category: Category; serial?: string; homeSlotId: string }
export type AssetPatch = Partial<Pick<Asset,'name'|'category'|'serial'|'homeSlotId'>>;
export function createAsset(s: GearState, input: NewAsset, ctx: OpContext): RuleResult;
export function updateAsset(s: GearState, assetId: string, patch: AssetPatch, ctx: OpContext): RuleResult;
export function archiveAsset(s: GearState, assetId: string, ctx: OpContext): RuleResult;
export function nextAssetCode(s: GearState): string;
```
- Rules are exactly as in spec sections „Reguły domenowe” and „Decyzje doprecyzowane” (1–5). Overlap means the footprint rectangles intersect with positive area; touching edges is allowed. Out of room means the footprint goes beyond ±4 / ±3. Names are compared after `trim()`, case-insensitive for duplicates.
- `saveLayout`:
  - Order of checks: idempotency, then admin, then version, then validation.
  - Keeps the slots of surviving fixtures, generates `slotsFor` for new ones and removes the slots of removed ones.
  - Advances `nextFixturePrefix` past the highest prefix used.
  - Increments `layoutVersion`.
  - Event `LAYOUT_SAVED` with payload `{ added, removed, moved }` (lists of ids).
- `archiveAsset`:
  - On `NEEDS_ATTENTION`, resolves the open issue (`status: 'RESOLVED'`, `resolvedAt`).
  - Sets home and last to `null`.
  - Event payload `{ formerSlotId, resolvedIssueId? }`.
- `rules.ts`: `checkout`, `reportIssue` and `resolveIssue` on ARCHIVED return `NOT_AVAILABLE`.

- [ ] **Step 1:** Write tests (named, with the assertions):
  - `validateLayout`:
    - seed has no issues;
    - an overlapping cabinet gives OVERLAP;
    - x=3.9 gives OUT_OF_ROOM;
    - touching edges gives no issue;
    - an empty name gives EMPTY_NAME;
    - two „Regał A” give DUPLICATE_NAME;
    - removing F-A with assets gives REMOVED_WITH_ASSETS listing GR-0001..3;
    - removing a fixture whose only use is the `lastSlotId` of a returned asset gives REMOVED_WITH_ASSETS.
  - `saveLayout`:
    - a member gets NOT_ADMIN;
    - a stale version gets LAYOUT_CONFLICT;
    - an invalid layout gets INVALID_LAYOUT;
    - adding a cabinet gives 8 new slots `B-1-1…B-4-2`, `nextFixturePrefix 'C'`, version 2 and the event;
    - moving F-A keeps the slot ids;
    - deleting B then adding a new module gives prefix C;
    - a duplicate operationId returns `duplicate: true`.
  - `createAsset`:
    - creates GR-0004 AVAILABLE in a free slot;
    - an occupied slot gives SLOT_OCCUPIED;
    - a missing slot gives UNKNOWN_SLOT;
    - a blank name gives EMPTY_NAME;
    - a member gets NOT_ADMIN.
  - `updateAsset`:
    - rename;
    - moving home to a free slot also moves `lastSlotId` when the asset isn't checked out;
    - an occupied target gives SLOT_OCCUPIED;
    - ARCHIVED gives NOT_AVAILABLE.
  - `archiveAsset`:
    - CHECKED_OUT gives ACTIVE_LOAN;
    - AVAILABLE becomes ARCHIVED with slots null and the slot freed for `createAsset`;
    - NEEDS_ATTENTION resolves the issue, after which `resolveIssue` and `checkout` give NOT_AVAILABLE.
- [ ] **Step 2:** `npm test -- layout catalog rules`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(domain): layout validation/save and asset catalog rules`.

---

### Task 3: Store — akcje katalogu i stan trybu budowy

**Files:** Modify `gearroom/src/store/useGearStore.ts`. Test `useGearStore.test.ts`.

**Interfaces (Produces):**
```ts
interface BuildState { draft: Fixture[]; selectedId: string | null; baseVersion: number; dirty: boolean }
// GearStore additions:
build: BuildState | null;                       // not persisted
enterBuild(): void;                             // copies data.fixtures, baseVersion = data.layoutVersion
exitBuild(): void;                              // discards draft
addDraftFixture(type: FixtureType): boolean;    // first free valid grid position (scan), selects it; false if none
moveDraftFixture(id: string, x: number, z: number): void;   // snaps to grid
rotateDraftFixture(id: string): void;           // +90 mod 360
renameDraftFixture(id: string, label: string): void;
removeDraftFixture(id: string): void;
selectDraftFixture(id: string | null): void;
saveBuild(operationId?: string): boolean;       // calls saveLayout; on ok exits build
createAsset(input: NewAsset, operationId?: string): boolean;
updateAsset(assetId: string, patch: AssetPatch, operationId?: string): boolean;
archiveAsset(assetId: string, operationId?: string): boolean;
// selector helpers
export function draftIssues(s: GearStore): LayoutIssue[];   // validateLayout(build.draft, data)
```
- New draft fixtures get a provisional prefix from `data.nextFixturePrefix` and successive letters (skipping those already in the draft). `saveLayout` accepts them as given.
- Grid snapping: a footprint edge lands on a multiple of 0.5. For odd half-sizes, x is adjusted by 0.25 (e.g. width 1.5 → centre at n·0.5 + 0.25). This is a helper in `fixtureTypes.ts` (`snapCenter(type, rotation, x, z)`), tested here.
- `errorMessage` gets Polish messages for the new `RuleError`s, and there is `layoutIssueMessage(issue, data): string`, e.g. „Szafa B nachodzi na Regał A”, „Stół C wychodzi poza pokój”, „Nie można usunąć Regał A — są w nim: Sony FX3, …”.
- `resetDemo` also clears `build`. `setCurrentUser` to a member exits build.

- [ ] **Step 1:** Write tests:
  - `enterBuild` copies fixtures;
  - `addDraftFixture('cabinet')` places a cabinet with no issues and `dirty` true;
  - `moveDraftFixture` onto F-A gives an OVERLAP issue;
  - `exitBuild` leaves `data.fixtures` deep-equal to before;
  - `saveBuild` with issues returns false and sets `lastError INVALID_LAYOUT`;
  - a valid `saveBuild` returns true, then `build` is null and the fixture is persisted;
  - `snapCenter` for table at 0° and 90°;
  - `createAsset`, `updateAsset` and `archiveAsset` through the store set `lastError` on failure;
  - `layoutIssueMessage` copy for each code.
- [ ] **Step 2:** `npm test -- useGearStore`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(store): build mode draft state and catalog actions`.

---

### Task 4: Scena — moduły wszystkich typów i modele nowych rodzajów

**Files:** Modify `gearroom/src/scene/layout.ts` (generic `slotPosition` from `FIXTURE_TYPES`), `Scene.tsx`, `Shelf.tsx` → generic `Fixture3D.tsx` with a per-type body (shelf, cabinet with side walls and a top, table with legs, case as a box with an open lid). Create `gearroom/src/scene/models/{LightModel,TripodModel,BatteryModel,RecorderModel,AccessoryModel}.tsx` and wire them into the category → model map. Test `layout.test.ts`.

- `slotPosition(fixture, slot)`: local x = slots spread evenly across the width; y = `levelHeights[level-1]`; then rotate and translate as today.
- Models are built from primitives in the existing palette (`COLORS`), scaled to fit one slot of the smallest type (case slot ≈ 0.5 m wide). `MODEL_BOUNDS` gets entries for the new categories.
- ARCHIVED assets (null home) are not rendered.
- The fixture label (drei `Text`) shows `label`.

- [ ] **Step 1:** Tests:
  - `slotPosition` for a cabinet (4 levels, 2 slots) at rotation 0 and 90;
  - table slots are at y 0.75;
  - existing shelf positions are unchanged except for the new z.
- [ ] **Step 2:** `npm test -- layout`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(scene): cabinet, table and case fixtures, models for new categories`.

---

### Task 5: Tryb budowy — UI i przeciąganie

**Files:** Create `gearroom/src/ui/BuildToolbar.tsx`, `gearroom/src/ui/BuildPanel.tsx`, `gearroom/src/ui/ConfirmDialog.tsx` (generic `<dialog>` confirm: title, message, confirm label, onConfirm, onCancel), `gearroom/src/scene/BuildLayer.tsx` (grid, draft fixtures, drag), plus CSS. Modify `TopBar.tsx` (button), `AppShell.tsx` (toolbar, panel in place of the side panel content while building, unsaved-changes guard), `Scene.tsx` (render `BuildLayer` instead of assets while `build` is active), `CameraRig.tsx` (disable controls while dragging). Tests: `BuildPanel.test.tsx`, `TopBar.test.tsx`, `ConfirmDialog.test.tsx`.

- **„TRYB BUDOWY” button:** admin + desktop + explore only. On mobile, admins see disabled text „Tryb budowy jest dostępny na komputerze”.
- **Toolbar** (above the scene): `Regał`, `Szafa`, `Stół`, `Walizka`, which call `addDraftFixture`. On false it shows „Brak wolnego miejsca w pokoju”. Then `Anuluj` and `Zapisz układ` (disabled when issues > 0 or not dirty).
- **Panel for the selected draft fixture:**
  - name field;
  - „Obróć o 90°” (also key `R` when focus is not in an input);
  - „Usuń moduł”;
  - list of `layoutIssueMessage`s with `role="alert"`.
  - Delete stays available. The block shows as an issue, and saving is disabled, as the spec says.
- **BuildLayer:**
  - 0.5 m grid lines on the floor;
  - draft fixtures rendered with `Fixture3D`, issue fixtures tinted red (`#C0392B`), selected fixture outlined with the accent colour;
  - pointer down on a fixture: select it and start dragging (pointer capture, OrbitControls disabled), raycast to plane y=0, `moveDraftFixture` with an offset so it doesn't jump;
  - pointer up: end the drag and re-enable controls;
  - `invalidate()` on each move.
- **Guards:**
  - leaving explore, switching to a member, or `Reset demo` with `dirty` opens `ConfirmDialog`: „Masz niezapisane zmiany układu. Odrzucić je?” → „Odrzuć zmiany” / „Wróć do edycji”;
  - a conflict on save shows the spec's copy.

- [ ] **Step 1:** RTL tests:
  - the TopBar button is only for admin on desktop, and the mobile message shows on mobile;
  - the panel: renaming updates the draft, Obróć rotates, an issue message renders as an alert, and Zapisz is disabled with issues;
  - `ConfirmDialog` confirm/cancel callbacks and Escape = cancel;
  - the guard: with a dirty draft, clicking LISTA opens the confirm and „Wróć do edycji” keeps build mode.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Expected: PASS. Browser check (controller): add a cabinet, drag it, rotate it, collide, save, reload (persists), cancel.
- [ ] **Step 5:** Commit `feat(ui): build mode toolbar, panel, drag on grid`.

---

### Task 6: Katalog — dodawanie, edycja, wycofanie

**Files:** Create `gearroom/src/ui/AssetFormDialog.tsx` (+CSS, reusing the ActionDialog `<dialog>` shell patterns: Escape/backdrop/focus/attempted-error). Modify `ListView.tsx` (`+ DODAJ SPRZĘT` for admin, `Pokaż wycofane` checkbox, „—” for no slot), `SidePanel.tsx` (empty slot: „Dodaj sprzęt tutaj” for admin), `AssetCard.tsx` (admin: `Edytuj`, `Wycofaj z użytku` via `ConfirmDialog`, hidden for CHECKED_OUT and ARCHIVED). Tests: `AssetFormDialog.test.tsx`, `ListView.test.tsx`, `AssetCard.test.tsx`, `SidePanel.test.tsx`.

**Interfaces:**
```ts
export interface AssetFormDialogProps { mode: 'create' | 'edit' | null; assetId?: string; presetSlotId?: string; onClose(): void; onDone(message: string): void }
```
- Titles „NOWY SPRZĘT” / „EDYCJA SPRZĘTU”.
- Fields:
  - Nazwa (required);
  - Rodzaj (select of `CATEGORIES`);
  - Nr seryjny (optional);
  - Miejsce (select with `<optgroup>` per fixture label, free slots only plus the current one in edit).
- Buttons „Dodaj sprzęt” / „Zapisz zmiany” and „Anuluj”. Success messages: „Dodano sprzęt.”, „Zapisano zmiany.”, „Wycofano z użytku.”.
- With no free slot, create shows „Brak wolnych miejsc — dodaj moduł w trybie budowy” and the button is disabled.
- After create, select the new asset.

- [ ] **Step 1:** Tests:
  - the create dialog lists only free slots grouped by fixture;
  - a blank name keeps Dodaj disabled;
  - a successful create gives GR-0004 in the list and selected;
  - an SLOT_OCCUPIED error (forced via the store) keeps the dialog open with the alert and the typed name;
  - edit pre-fills, and changing the category updates the card;
  - the archive confirm makes the asset vanish from the list, and „Pokaż wycofane” shows it with „—”;
  - members see none of these buttons;
  - the empty slot „Dodaj sprzęt tutaj” presets the slot.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ui): asset catalog — create, edit, archive`.
