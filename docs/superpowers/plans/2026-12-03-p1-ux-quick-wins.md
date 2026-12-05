# P1 — szybkie poprawki UX: plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wdrożyć zatwierdzony pakiet P1: nowy górny pasek z kropką stanu, tryb budowy w panelu kamery, dymek przy sprzęcie w 3D, okno profilu z jednym zapisem i listę pogrupowaną według kategorii.

**Architecture:** Zmiany głównie w warstwie UI (`gearroom/src/ui`, `gearroom/src/scene`). Logika, którą da się sprawdzić bez DOM/WebGL, idzie do małych czystych funkcji (`draftChangeCount`, `groupByCategory`, `gearTooltip`, `tooltipPlacement`, `createHoverDelay`) z testami jednostkowymi. Stan zapisu układu przenosi się z komponentu `BuildToolbar` do `BuildState` w sklepie, bo przycisk „Zapisz układ” trafia do `SceneControls`, a komunikaty błędów zostają w pasku budowy.

**Tech Stack:** React 19, TypeScript, zustand 5, @react-three/fiber 9 + drei 10 (`Html`), Vitest + Testing Library, Playwright (skrypty `e2e/*.e2e.mjs`), Supabase lokalnie.

**Spec:** `docs/superpowers/specs/2026-12-03-p1-ux-design.md` (makieta: `docs/mockups/2026-12-03-p1-ux.html`). Wykonawcy czytają oba pliki.

Wszystkie ścieżki poniżej są względem `gearroom/`, chyba że zaczynają się od `docs/`.

## Global Constraints

- Kolory wyłącznie z tokenów `src/styles/tokens.css` (`--ok`, `--danger-ink`, `--accent`, `--panel`, `--ink`, `--line`…).
- Przyciski: `:active { transform: scale(0.97) }`, przejście 100–160 ms; efekty `:hover` tylko w `@media (hover: hover) and (pointer: fine)`.
- Animacje UI < 300 ms, `ease-out`, nigdy `transition: all`; przy `prefers-reduced-motion: reduce` bez ruchu (`transform`), najwyżej zmiana `opacity`.
- Stan nigdy tylko kolorem: kształt + tekst lub `aria-label`.
- Teksty dokładnie jak w specu: `Edytuj układ`, `Zapisz układ (n)`, `Anuluj`, `Widok domyślny`, `Na żywo`, `Łączenie…`, `Brak połączenia`, `Zapisz`, `Zapisano.`, `Odrzucić zmiany?`, `Niezapisane zmiany: …`, `Podgląd zmienia się od razu, zapis po kliknięciu „Zapisz”.`
- Bez nowych zależności npm.
- Commit po każdym zadaniu na gałęzi `feat/ux-quick-wins` (stopka `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`); bez push.
- Po każdym zadaniu: `npm test && npm run lint && npm run build` zielone.

## Review Focus

1. **Kropka offline przy zalogowanym bez sieci:** przycisk Profil jest `disabled`, gdy `!online` — kropka musi być widoczna i czytelna także wtedy (jest rodzeństwem przycisku, nie dzieckiem). Test w Zadaniu 1.
2. **Wyjście z trybu budowy telefonem (okno zwężone w trakcie):** `SceneControls` w trybie budowy na telefonie pokazuje `Anuluj`, ale nie `Zapisz układ`; szkic zostaje. Test w Zadaniu 2.
3. **Częściowy błąd zapisu profilu (imię OK, avatar błąd):** okno nie może udawać sukcesu; po błędzie „Niezapisane zmiany” pokazuje już tylko avatar, a `Zapisz` jest dalej aktywny. Test w Zadaniu 3.
4. **Dymek przy krawędzi ekranu i na dotyku:** sprzęt przy górnej krawędzi sceny → dymek pod spodem; przy `hover: none` dymek nigdy się nie pokazuje. Testy `tooltipPlacement` w Zadaniu 4 + test komponentu z `matchMedia` = false.
5. **Wyszukiwarka / zaznaczenie w liście pogrupowanej:** zaznaczony wiersz (`aria-current`) i Enter działają w każdej grupie; „Pokaż wycofane” dokłada wycofane do właściwych grup, a kategoria z samymi wycofanymi jest ukryta przy wyłączonym przełączniku. Test w Zadaniu 5.

---

### Task 1: Górny pasek — grupa użytkownika z kropką, bez trybu budowy

**Files:**
- Modify: `src/ui/TopBar.tsx`
- Modify: `src/ui/AppShell.css` (style `.topbar__*`)
- Test: `src/ui/TopBar.test.tsx`

**Interfaces:**
- Produces: `LIVE_LABEL: Record<'live' | 'connecting' | 'offline', string>` = `{ live: 'Na żywo', connecting: 'Łączenie…', offline: 'Brak połączenia' }` (eksport z `TopBar.tsx`, używany w e2e jako nazwa `role="img"`).
- TopBar nie renderuje już `TRYB BUDOWY` ani notki „Tryb budowy jest dostępny na komputerze” (wejście do trybu budowy przejmuje Zadanie 2).

- [ ] **Step 1: Testy (najpierw czerwone)** w `TopBar.test.tsx`:
  - `shows a 32 px avatar with a status dot labelled "Na żywo" and no live text` — online, `live: 'live'`: `getByRole('img', { name: 'Na żywo' })` istnieje i ma `title="Na żywo"`; `queryByText('Na żywo')` zwraca `null` (brak widocznego napisu); avatar w przycisku `Profil` ma rozmiar 32 (sprawdź atrybut/rozmiar tak, jak robi to `Avatar.test.tsx`).
  - `marks the offline dot with a distinct shape` — `live: 'offline'`: `getByRole('img', { name: 'Brak połączenia' })` ma `data-live="offline"`.
  - `shows the dot while the profile button is disabled` — online, ale przycisk `Profil` `disabled` → kropka dalej w drzewie dostępności.
  - `has no build-mode button` — admin w EXPLORE: `queryByRole('button', { name: 'TRYB BUDOWY' })` i `queryByText(/Tryb budowy jest dostępny/)` są `null`.
  - `keeps WYLOGUJ right after the user group` — `Wyloguj` jest kolejnym rodzeństwem po grupie użytkownika (`compareDocumentPosition` lub kolejność `getAllByRole('button')`).
  - Usuń/zmień dotychczasowe testy TopBar oczekujące napisu „Na żywo”, „Offline” lub przycisku `TRYB BUDOWY`.
- [ ] **Step 2:** `npx vitest run src/ui/TopBar.test.tsx` → FAIL na nowych testach.
- [ ] **Step 3: Implementacja.** Grupa użytkownika = `<div className="topbar__cell topbar__user-group">` z przyciskiem `Profil` (Avatar `size={32}` + imię) i — gdy `online && live !== 'off'` — rodzeństwem `<span className="topbar__live-dot" role="img" aria-label={LIVE_LABEL[live]} title={LIVE_LABEL[live]} data-live={live} />` pozycjonowanym absolutnie w prawym dolnym rogu avatara (makieta `.dot`: 10 px, obwódka 2 px `--panel`, `right/bottom: -4px` względem avatara). Wygląd: `live` koło `--ok`; `connecting` koło wyciszone (`--line`/`--muted` z tokenów, bez pulsowania przy reduced-motion); `offline` kwadrat (`border-radius: 0`) `--danger-ink`. Usuń gałąź `isMobile` z napisem/kropką i blok `TRYB BUDOWY`/notki; usuń nieużywane importy (`MOBILE_QUERY`, `useMediaQuery`, `building`, jeśli zbędne — `changeView` nadal potrzebuje `building`). `Wyloguj` bez zmian stylu. Telefon (≤760 px): avatar z kropką i `WYLOGUJ` w górnym wierszu, zakładki pod spodem — porównaj z makietą.
- [ ] **Step 4:** `npx vitest run src/ui/TopBar.test.tsx src/ui/AppShell.test.tsx` → PASS; potem `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Commit** `feat(topbar): avatar with live-status dot, build mode moved out of the top bar`

### Task 2: Tryb budowy w panelu kamery

**Files:**
- Create: `src/domain/draftChanges.ts`, `src/domain/draftChanges.test.ts`
- Modify: `src/store/useGearStore.ts` (`BuildState`, `enterBuild`, `saveBuild`)
- Modify: `src/scene/SceneControls.tsx`, `src/scene/Scene.css`
- Modify: `src/ui/BuildToolbar.tsx` (bez grupy `Anuluj`/`Zapisz układ`, błąd czytany ze sklepu)
- Test: `src/store/useGearStore.test.ts`, `src/ui/BuildToolbar.test.tsx`, Create: `src/scene/SceneControls.test.tsx`

**Interfaces:**
- Produces: `draftChangeCount(draft: Fixture[], saved: Fixture[]): number` — liczba modułów dodanych + usuniętych + zmienionych (różne `x`, `z`, `rotation`, `label` lub `type` przy tym samym `id`).
- Produces: `BuildState` rozszerzony o `saving: boolean` i `attempt: { draft: Fixture[]; n: number } | null`. `enterBuild` ustawia `saving: false, attempt: null`. `saveBuild` na starcie ustawia `saving: true` i `attempt = { draft: build.draft, n: (attempt?.n ?? 0) + 1 }`; po porażce `saving: false` (szkic zostaje); po sukcesie `build: null` jak dziś. Drugi `saveBuild` w trakcie `saving` zwraca `false` bez RPC.
- Produces: `SceneControls({ rig })` — sam czyta sklep; bez nowych propsów.

- [ ] **Step 1: Testy `draftChanges.test.ts`:** brak zmian → `0`; dodany 1 moduł → `1`; usunięty 1 → `1`; jeden przesunięty i jeden obrócony → `2`; ten sam moduł przesunięty i obrócony → `1`.
- [ ] **Step 2: Testy sklepu** (`useGearStore.test.ts`, tryb lokalny): `saveBuild records the attempt and clears saving on failure` (szkic z błędem układu → `attempt.n === 1`, `attempt.draft === build.draft`, `saving === false`); `a second saveBuild while saving is ignored` (dwa wywołania bez `await` → jedno zastosowanie, drugie zwraca `false`).
- [ ] **Step 3: Testy `SceneControls.test.tsx`:**
  - admin, desktop, poza budową: przyciski `Widok domyślny`, `Przybliż`, `Oddal`, `Edytuj układ`; klik → `useGearStore.getState().build` ≠ `null`;
  - członek (nie admin) lub telefon (`matchMedia(MOBILE_QUERY)` = true): brak `Edytuj układ`;
  - w budowie bez zmian: `Zapisz układ (0)` jest `disabled`; po `addDraftFixture('shelf')` → `Zapisz układ (1)` aktywny; `Anuluj` → `build === null`;
  - w budowie z błędem układu (`useDraftIssues` niepusty) → `Zapisz układ` `disabled`;
  - w budowie na telefonie: jest `Anuluj`, brak `Zapisz układ` (Review Focus 2).
- [ ] **Step 4: Testy `BuildToolbar.test.tsx`:** pasek nie ma już przycisków `Anuluj` ani `Zapisz układ`; błąd zapisu (`lastError` + `attempt.draft === build.draft`) pokazuje się jako `role="alert"` i znika po zmianie szkicu. Przenieś istniejące testy zapisu (idempotentny `operationId`, `busy`) do `SceneControls.test.tsx`.
- [ ] **Step 5:** `npx vitest run src/domain/draftChanges.test.ts src/store src/scene/SceneControls.test.tsx src/ui/BuildToolbar.test.tsx` → FAIL.
- [ ] **Step 6: Implementacja.** `SceneControls`: dotychczasowe trzy przyciski + po prawej: poza budową (admin i nie telefon, i `view === 'explore'`) ciemny `Edytuj układ` (`--ink` tło, `--panel` tekst) → `enterBuild()`; w budowie `Zapisz układ ({draftChangeCount(build.draft, data.fixtures)})` w akcencie (`--accent`/`--accent-ink`), `disabled` gdy `saving || !dirty || issues.length > 0`, oraz `Anuluj` → `exitBuild()`. Logikę `operationId` na stan szkicu (`opRef`) przenieś z `BuildToolbar` do `SceneControls` bez zmian zachowania. `BuildToolbar` zostaje z tytułem, biblioteką modułów, komunikatami i ostrzeżeniem o zmianie zdalnej; warunek błędu: `build.attempt && build.attempt.draft === build.draft && lastError`, `key={build.attempt.n}`.
- [ ] **Step 7:** testy z kroku 5 → PASS; `npm test && npm run lint && npm run build`.
- [ ] **Step 8: Commit** `feat(build): Edytuj układ and Zapisz układ (n) live in the camera controls`

### Task 3: Okno profilu z jednym zapisem

**Files:**
- Modify: `src/ui/ProfileDialog.tsx`, `src/ui/ProfileDialog.css`
- Test: `src/ui/ProfileDialog.test.tsx`

**Interfaces:**
- Consumes: `store.updateProfile(name): Promise<boolean>`, `store.setAvatar(key | null): Promise<boolean>`, `ConfirmDialog` (`src/ui/ConfirmDialog.tsx`).
- Produces: `ProfileDialog({ onClose })` — podpis bez zmian.

- [ ] **Step 1: Testy** (przepisz plik; mock RPC jak w obecnych testach):
  - `preview changes at once` — klik kafla `Reżyser` → podgląd 64 px u góry pokazuje ten avatar, a `setAvatar` NIE zostało wywołane;
  - `Zapisz is disabled until something changes` i `Anuluj` ma tę samą klasę rozmiaru co `Zapisz` (obie `btn`, bez modyfikatora rozmiaru);
  - `footer lists unsaved changes` — po zmianie imienia i avatara: tekst `Niezapisane zmiany: imię, avatar`; bez zmian — brak tekstu;
  - `Zapisz saves name and avatar together` — wywołuje `updateProfile('Nowe')` i `setAvatar('dir90')`, potem `role="status"` = `Zapisano.`, `Zapisz` znów `disabled`, okno otwarte;
  - `Enter in the name field saves`;
  - `only changed fields are sent` — zmiana samego imienia → `setAvatar` niewywołane;
  - `partial failure keeps the rest unsaved` — `updateProfile` OK, `setAvatar` błąd → `role="alert"` z tekstem błędu, stopka `Niezapisane zmiany: avatar`, `Zapisz` aktywny (Review Focus 3);
  - `Anuluj with changes asks first` — dialog `Odrzucić zmiany?`; „Wróć do edycji” zostawia okno; „Odrzuć zmiany” wywołuje `onClose`; to samo dla Escape;
  - `Anuluj without changes closes at once`;
  - błędy imienia jak dziś (`Podaj imię.`, `Imię może mieć najwyżej 60 znaków.`).
- [ ] **Step 2:** `npx vitest run src/ui/ProfileDialog.test.tsx` → FAIL.
- [ ] **Step 3: Implementacja.** Jeden `<form>`: nagłówek (Avatar 64 px z `selected` i bieżącym `name` + `PROFIL` + podpis), pole `Imię`, siatka 5 postaci + `Inicjały` z Avatarem 72 px, stopka: po lewej `Niezapisane zmiany: …` (lista z `imię`/`avatar`), po prawej `Anuluj` (`btn`) i `Zapisz` (`btn btn--primary`, `type="submit"`). `nameDirty = name.trim() !== me.name`, `avatarDirty = selected !== serverKey`. Zapis: najpierw `updateProfile` (jeśli `nameDirty`), potem `setAvatar` (jeśli `avatarDirty`); pierwszy błąd przerywa i pokazuje komunikat; brudność liczona zawsze względem stanu serwera ze sklepu. Usuń kolejkę `wanted/sent/flying`. Escape i `Anuluj`: przy brudnym stanie `ConfirmDialog` (`title="NIEZAPISANE ZMIANY"`, `message="Odrzucić zmiany?"`, `confirmLabel="Odrzuć zmiany"`, `cancelLabel="Wróć do edycji"`), inaczej `onClose`. CSS: okno ~480 px, kafle wg makiety, obie stopkowe wysokości równe (`align-items: stretch` lub wspólna `min-height`).
- [ ] **Step 4:** test → PASS; `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Commit** `feat(profile): one Zapisz for name and avatar, live preview, discard confirm`

### Task 4: Dymek przy sprzęcie w 3D

**Files:**
- Create: `src/scene/gearTooltip.ts`, `src/scene/gearTooltip.test.ts` (treść + `tooltipPlacement` + `createHoverDelay`)
- Create: `src/scene/GearTooltip.tsx` (DOM dymka wewnątrz drei `Html`)
- Modify: `src/scene/Scene.tsx` (`GearModel`, `SlotContent` przekazuje `assetId`), `src/scene/Scene.css`
- Test: Create `src/scene/GearTooltip.test.tsx`

**Interfaces:**
- Produces: `gearTooltip(data: GearState, assetId: string): { name: string; meta: string; status: string; checkedOut: boolean; holder?: string } | undefined` — `meta` = `` `${assetCode} · ${homeSlot.label}` `` (bez slotu: sam kod), `status` = `statusLabel(asset.status)`, `holder` = `actorName(data, loan.borrowerId)` tylko dla pobranego.
- Produces: `tooltipPlacement(anchor: { x: number; y: number }, tip: { w: number; h: number }, bounds: { w: number; h: number }, gap = 8): 'top' | 'bottom' | 'left' | 'right'` — kolejność prób: `top`, `bottom`, `right`, `left`; pierwsza, która mieści się w całości w `bounds`; gdy żadna — `top`.
- Produces: `createHoverDelay({ delay = 300, warmFor = 300, now = Date.now }): { open(): number; close(): void }` — `open()` zwraca opóźnienie w ms: `delay` przy pierwszym dymku, `0` gdy od ostatniego `close()` minęło ≤ `warmFor`. Jedna instancja modułowa w `Scene.tsx`, współdzielona przez wszystkie `GearModel`.
- Produces: `GearTooltip({ content, instant }: { content: ReturnType<typeof gearTooltip>; instant: boolean })` — ustala `data-placement` po pomiarze (`getBoundingClientRect` dymka i najbliższego `.scene`), `data-instant` wyłącza animację wejścia.

- [ ] **Step 1: Testy `gearTooltip.test.ts`:**
  - dostępny sprzęt na slocie `A·2·1` → `{ name, meta: 'GR-0001 · A·2·1', status: 'Dostępny', checkedOut: false }` bez `holder` (dokładne teksty `statusLabel` sprawdź w `src/domain/selectors.ts`);
  - pobrany przez Piotrka → `checkedOut: true`, `holder: 'Piotrek'` (imię z danych testowych);
  - `tooltipPlacement`: anchor `{x:200,y:100}`, tip `{w:180,h:60}`, bounds `{w:800,h:600}` → `'top'`; anchor `{x:200,y:30}` → `'bottom'`; anchor `{x:790,y:30}`, bounds `{w:800,h:80}` → `'left'`;
  - `createHoverDelay` z wstrzykniętym zegarem: pierwsze `open()` → `300`; `close()` w t=1000, `open()` w t=1100 → `0`; `open()` w t=1400 → `300`.
- [ ] **Step 2: Testy `GearTooltip.test.tsx`:** renderuje nazwę pogrubioną (`<b>`/`strong`), `meta`, etykietę statusu; dla pobranego tekst `przez Piotrek`; `data-instant="true"` gdy `instant`.
- [ ] **Step 3:** `npx vitest run src/scene/gearTooltip.test.ts src/scene/GearTooltip.test.tsx` → FAIL.
- [ ] **Step 4: Implementacja.**
  - `GearModel` dostaje `assetId`; najechanie (`onPointerOver`) startuje timer `hoverDelay.open()` ms, `onPointerOut` go kasuje i woła `close()`. Dymek tylko gdy `useMediaQuery('(hover: hover) and (pointer: fine)')` i `labelsReady` i nie w trybie budowy. Po pokazaniu/ukryciu `invalidate()` (scena ma `frameloop="demand"`, `Html` pozycjonuje się w `useFrame`).
  - `Html` zakotwiczony w `[0, size[1], 0]` modelu (środek górnej krawędzi), `pointerEvents="none"`, `zIndexRange={[30, 0]}`; CSS przesuwa dymek o 8 px nad kotwicę, strzałka (kwadrat 12 px obrócony 45°, jak `.tip::after` w makiecie) leży dokładnie nad kotwicą, więc wskazuje ten sprzęt. Dla `bottom`/`left`/`right` dymek i strzałka obracają się na odpowiednią stronę.
  - Wygląd z makiety `.tip`: `--panel`, `var(--line)`, `box-shadow: 3px 3px 0 var(--ink)`, nazwa 13 px pogrubiona, status jako etykieta (`Pobrany` w `--accent`).
  - Wejście: `opacity 0→1` + `scale(0.97→1)`, 125 ms `ease-out`, `transform-origin` przy strzałce; `data-instant` i `prefers-reduced-motion` bez animacji transform.
  - Obrys `Highlight` tylko dla `selected` (bez zmian; najechanie nie dodaje obrysu). `SlotMarker` (puste i pobrane miejsca) bez dymka — zostaje dotychczasowa etykieta.
  - Klik nadal otwiera kartę.
- [ ] **Step 5:** testy → PASS; `npm test && npm run lint && npm run build`; ręcznie w `npm run dev` (1440 px): najechanie na dwa sąsiednie sprzęty — drugi dymek od razu, strzałka nad właściwym sprzętem; sprzęt przy górnej krawędzi — dymek pod spodem. Zrzut do opisu PR.
- [ ] **Step 6: Commit** `feat(scene): hover tooltip anchored to the gear with an arrow`

### Task 5: Lista według kategorii

**Files:**
- Create: `src/domain/groupByCategory.ts`, `src/domain/groupByCategory.test.ts`
- Modify: `src/ui/ListView.tsx`, `src/ui/AppShell.css` (`.list-table`)
- Test: `src/ui/ListView.test.tsx`

**Interfaces:**
- Produces: `groupByCategory<T extends { category: Category; name: string }>(items: T[]): { category: Category; label: string; items: T[] }[]` — kolejność grup jak `CATEGORIES`, w grupie sortowanie `a.name.localeCompare(b.name, 'pl')`, puste grupy pominięte.

- [ ] **Step 1: Testy `groupByCategory.test.ts`:** wejście `[Lampa „Żarówka”, Kamera „Sony”, Lampa „Aputure”]` → grupy `['camera', 'light']`, w `light` kolejność `Aputure`, `Żarówka`; polskie litery: `['Łata', 'Lampa', 'Zoom']` → `Lampa, Łata, Zoom`; pusta tablica → `[]`.
- [ ] **Step 2: Testy `ListView.test.tsx`:** nagłówki grup jako `rowheader`/`columnheader` z etykietą i liczbą (np. `Kamera` + `2`); każda grupa w osobnym `<tbody>`; klik i Enter w wierszu drugiej grupy zaznaczają sprzęt (`aria-current`); kategoria z samymi wycofanymi ukryta, po „Pokaż wycofane” widoczna (Review Focus 5).
- [ ] **Step 3:** `npx vitest run src/domain/groupByCategory.test.ts src/ui/ListView.test.tsx` → FAIL.
- [ ] **Step 4: Implementacja.** `groupByCategory(assets)` po filtrze wycofanych; na grupę `<tbody>` z wierszem nagłówka `<tr className="list-table__group"><th colSpan={6} scope="colgroup">{label}<span>{count}</span></th></tr>` (liczba po prawej) i wierszami jak dziś. Nagłówek grupy `position: sticky; top: <wysokość thead>` (thead także sticky, `top: 0`; jeśli przewija się kontener, a nie okno — sticky względem niego). Na telefonie `colSpan` obejmuje ukryte kolumny bez szkody.
- [ ] **Step 5:** testy → PASS; `npm test && npm run lint && npm run build`.
- [ ] **Step 6: Commit** `feat(list): group gear by category with sticky headers`

### Task 6: E2E, zrzuty i dokumentacja

**Files:**
- Modify: `e2e/data.e2e.mjs`, `e2e/realtime.e2e.mjs`, `e2e/profile.e2e.mjs` (+ inne, jeśli `grep` znajdzie stare teksty)
- Modify: `docs/PROGRESS.md`, `docs/superpowers/specs/2026-12-03-p1-ux-design.md` (status: wdrożone)

- [ ] **Step 1: Selektory.** `TRYB BUDOWY` → przycisk `Edytuj układ` w grupie `Kamera`; `Zapisz układ` → nazwa `/^Zapisz układ/` w grupie `Kamera` (nie w pasku `Tryb budowy`); wskaźnik realtime: zamiast `textContent()` — `getByRole('img', { name: 'Na żywo' | 'Brak połączenia' })`; profil: kafel avatara + `Zapisz` + `Zapisano.` zamiast `Avatar zmieniony.`, `Anuluj` zamiast `Zamknij`. Sprawdź: `grep -rn "TRYB BUDOWY\|Avatar zmieniony\|'Zamknij'\|Offline" e2e` → brak trafień poza komentarzami.
- [ ] **Step 2: Komplet E2E na świeżej bazie** (`npm run db:start` raz; przed każdym skryptem `npx supabase db reset`): `npm run e2e:auth`, `e2e:data`, `e2e:team`, `e2e:profile`, `e2e:realtime` → każdy kończy się bez błędu.
- [ ] **Step 3: Zrzuty** 1440 i 375 px (EXPLORE z dymkiem, tryb budowy, profil, LISTA) do katalogu scratchpad; porównanie z makietą; rozbieżności → poprawka w zadaniu, którego dotyczą.
- [ ] **Step 4: Dokumentacja.** `docs/PROGRESS.md`: P1 gotowe (lista punktów), następny P2. Spec P1: status „wdrożone na `feat/ux-quick-wins`”.
- [ ] **Step 5: Commit** `test(e2e): selectors for P1 UX; docs: P1 done`
