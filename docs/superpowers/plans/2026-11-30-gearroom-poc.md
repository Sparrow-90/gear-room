# Gear Room PoC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lokalny PoC Gear Room: izometryczny pokój 3D z jednym regałem i 3 urządzeniami, pobranie, zwrot i usterki z regułami z PRD, widok listy jako równorzędna ścieżka, styl „jasny techwear”.

**Architecture:** Czyste funkcje reguł (`src/domain/rules.ts`) przyjmują `GearState` i zwracają nowy stan albo błąd. To lustro przyszłych RPC Supabase. Store Zustand z `persist` (localStorage) wywołuje reguły i trzyma stan UI. Scena R3F i widok listy są projekcjami tego samego store'a i nie mają własnej prawdy o sprzęcie.

**Tech Stack:** Vite + React + TypeScript, three, @react-three/fiber, @react-three/drei, zustand, @fontsource/archivo, @fontsource/jetbrains-mono, Vitest + jsdom + @testing-library/react.

**Spec:** `docs/superpowers/specs/2026-11-30-gearroom-poc-design.md` (źródło: `Gear_Room_PRD_v0.1.docx`)

## Global Constraints

- Aplikacja w katalogu `gearroom/`. Wszystkie polecenia `npm` uruchamiamy z `gearroom/`.
- Bez backendu, auth, QR, Room Buildera, zdjęć, rezerwacji (poza zakresem PoC).
- Statusy dokładnie: `AVAILABLE` / `CHECKED_OUT` / `NEEDS_ATTENTION` / `ARCHIVED`.
- Tokeny: tło `#D3D5D0`, panel `#E4E5E1`, tekst `#0E0E0E`, akcent `#E8743B`, linie 1 px czarne.
- Fonty: nagłówki Archivo (wariant szeroki/ciężki), dane i ID JetBrains Mono, przez `@fontsource`.
- Kamera ortograficzna, izometria, ograniczony obrót, zoom i pan, przycisk „widok domyślny”.
- Modele z prostych brył Three.js, bez GLB.
- Responsywność od 360 px: desktop to scena i panel boczny, mobile to scena i dolny panel.
- `prefers-reduced-motion`: brak animacji kamery (skok zamiast tweenu).
- Tekst interfejsu po polsku. Kody statusów wyświetlane z etykietą tekstową (dostępność).
- UI nigdy nie pokazuje sukcesu, zanim reguła zwróci `ok: true`.
- Wersje bibliotek: najnowsze stabilne w chwili instalacji (`npm create vite@latest`, R3F wymaga React 19).

## Review Focus

1. **Podwójne kliknięcie / ponowione żądanie:** ten sam `operationId` nie tworzy drugiego wypożyczenia ani zdarzenia. Test w Task 2.
2. **Usterka zgłoszona w trakcie wypożyczenia, potem zwrot „bez uwag”:** urządzenie i tak trafia do `NEEDS_ATTENTION`. Test w Task 2.
3. **Członek zwraca cudzy sprzęt:** odrzucone (`NOT_BORROWER`). Admin może, a zdarzenie zapisuje `onBehalfOf`. Test w Task 2.
4. **Uszkodzony lub stary stan w localStorage:** aplikacja startuje z seeda, bez białego ekranu. Test w Task 4.
5. **Wyszukiwanie:** wielkość liter, spacje, częściowy kod (`0002`), pusty wynik zwracają poprawną listę albo pustą tablicę. Test w Task 3.

---

### Task 1: Scaffold, tokeny, fonty, Vitest

**Files:**
- Create: `gearroom/` (szablon Vite `react-ts`), `gearroom/src/styles/tokens.css`, `gearroom/src/styles/globals.css`, `gearroom/vitest.config.ts` (lub sekcja `test` w `vite.config.ts`), `gearroom/src/test/setup.ts`, `gearroom/src/smoke.test.ts`
- Modify: `gearroom/src/main.tsx`, `gearroom/src/App.tsx`, `gearroom/index.html` (`<title>Gear Room</title>`, `lang="pl"`)

**Interfaces:**
- Produces: zmienne CSS `--bg`, `--panel`, `--ink`, `--accent`, `--line`, `--font-display`, `--font-mono`; skrypty `npm test` (`vitest run`), `npm run build`, `npm run dev`.

- [ ] **Step 1:** `npm create vite@latest gearroom -- --template react-ts`, potem `npm i three @react-three/fiber @react-three/drei zustand @fontsource/archivo @fontsource/jetbrains-mono` oraz `npm i -D vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event @types/three`.
- [ ] **Step 2:** Usuń demo z szablonu. `tokens.css` zawiera tokeny z Global Constraints i dodatkowo `--accent-ink: #0E0E0E`, `--muted: #6B6E69`. `globals.css`: reset, `body { background: var(--bg); color: var(--ink); font-family: var(--font-mono) }`, widoczny `:focus-visible` (2 px `--accent`), blok `prefers-reduced-motion`.
- [ ] **Step 3:** Skonfiguruj Vitest (`environment: 'jsdom'`, `setupFiles: ['src/test/setup.ts']` z importem jest-dom). Smoke test: `expect(1 + 1).toBe(2)`.
- [ ] **Step 4:** Uruchom `npm test` i `npm run build`. Oczekiwane: oba przechodzą.
- [ ] **Step 5:** Commit `chore: scaffold gearroom app with tokens and vitest`.

---

### Task 2: Domena: typy, seed, reguły (TDD)

**Files:**
- Create: `gearroom/src/domain/types.ts`, `gearroom/src/domain/seed.ts`, `gearroom/src/domain/rules.ts`
- Test: `gearroom/src/domain/rules.test.ts`

**Interfaces:**
- Produces (`types.ts`):
```ts
export type AssetStatus = 'AVAILABLE' | 'CHECKED_OUT' | 'NEEDS_ATTENTION' | 'ARCHIVED';
export type Role = 'admin' | 'member';
export type Category = 'camera' | 'lens' | 'microphone';
export interface User { id: string; name: string; role: Role }
export interface Fixture { id: string; type: 'shelf'; label: string; x: number; z: number; rotation: 0 | 90 | 180 | 270; levels: number; slotsPerLevel: number }
export interface Slot { id: string; fixtureId: string; label: string; level: number; slotIndex: number }
export interface Asset { id: string; assetCode: string; name: string; category: Category; serial?: string; homeSlotId: string; lastSlotId: string | null; status: AssetStatus; version: number }
export interface Loan { id: string; assetId: string; borrowerId: string; checkedOutAt: string; returnedAt?: string; returnSlotId?: string }
export interface Issue { id: string; assetId: string; reporterId: string; description: string; status: 'OPEN' | 'RESOLVED'; createdAt: string; resolvedAt?: string }
export type EventAction = 'CHECKOUT' | 'RETURN' | 'ISSUE_REPORTED' | 'ISSUE_RESOLVED';
export interface ActivityEvent { id: string; assetId?: string; actorId: string; action: EventAction; occurredAt: string; operationId: string; payload?: Record<string, unknown> }
export interface GearState { users: User[]; fixtures: Fixture[]; slots: Slot[]; assets: Asset[]; loans: Loan[]; issues: Issue[]; events: ActivityEvent[] }
export type RuleError = 'UNKNOWN_ASSET' | 'UNKNOWN_ISSUE' | 'NOT_AVAILABLE' | 'OPEN_ISSUE' | 'NO_ACTIVE_LOAN' | 'NOT_BORROWER' | 'NOT_ADMIN' | 'ACTIVE_LOAN' | 'SLOT_CHANGE_REQUIRES_ADMIN' | 'ISSUE_ALREADY_OPEN';
export type RuleResult = { ok: true; state: GearState; duplicate?: boolean } | { ok: false; error: RuleError };
export interface OpContext { actorId: string; now: string; operationId: string; newId: () => string }
export type ReturnCondition = 'OK' | 'NEEDS_ATTENTION';
```
- Produces (`seed.ts`): `createSeed(): GearState`. Użytkownicy `u-admin` „Ola” (admin), `u-member` „Kuba” (member). Fixture `F-A` label „REGAŁ A”, `x: -1, z: -2.6, rotation: 0, levels: 3, slotsPerLevel: 3`. Sloty o id `A-{level}-{index}` (level 1–3 od dołu, index 1–3) i label `A·{level}·{index}`. Assety, wszystkie `AVAILABLE`, `lastSlotId = homeSlotId`, `version: 1`:
  - `GR-0001` „Sony FX3”, camera, slot `A-2-1`
  - `GR-0002` „Sony FE 24-70 GM II”, lens, slot `A-2-2`
  - `GR-0003` „Rode NTG5”, microphone, slot `A-1-3`

  Pola `assetCode` i `id` są równe.
- Produces (`rules.ts`):
```ts
checkout(s: GearState, assetId: string, ctx: OpContext): RuleResult
returnAsset(s: GearState, assetId: string, opts: { condition: ReturnCondition; note?: string; slotId?: string }, ctx: OpContext): RuleResult
reportIssue(s: GearState, assetId: string, description: string, ctx: OpContext): RuleResult
resolveIssue(s: GearState, issueId: string, ctx: OpContext): RuleResult
activeLoan(s: GearState, assetId: string): Loan | undefined
openIssue(s: GearState, assetId: string): Issue | undefined
```

Reguły (PRD §06):
- Każda funkcja najpierw sprawdza, czy `operationId` występuje już w `events`. Jeśli tak, zwraca `{ ok: true, state: s, duplicate: true }` bez zmian.
- **checkout:** asset istnieje; `openIssue` blokuje z `OPEN_ISSUE`; status musi być `AVAILABLE`, inaczej `NOT_AVAILABLE`. Tworzy Loan i ustawia status `CHECKED_OUT`, `lastSlotId = null`, `version + 1`. Dodaje zdarzenie `CHECKOUT`.
- **returnAsset:** wymaga aktywnego wypożyczenia (`NO_ACTIVE_LOAN`). Aktor musi być pożyczającym albo adminem (`NOT_BORROWER`). Gdy `slotId !== homeSlotId`, aktor musi być adminem (`SLOT_CHANGE_REQUIRES_ADMIN`). Zamyka Loan (`returnedAt`, `returnSlotId`) i ustawia `lastSlotId`. Status zmienia się na `NEEDS_ATTENTION`, jeśli `condition === 'NEEDS_ATTENTION'` (wtedy tworzy Issue z `note ?? 'Zgłoszono przy zwrocie'`) albo istnieje otwarte zgłoszenie. W przeciwnym razie status to `AVAILABLE`. Zdarzenie `RETURN` z `payload { condition, slotId, onBehalfOf? }`, gdzie `onBehalfOf = borrowerId`, gdy aktor ≠ pożyczający.
- **reportIssue:** asset istnieje; jedno otwarte zgłoszenie naraz (`ISSUE_ALREADY_OPEN`). Tworzy Issue. Jeśli asset jest `AVAILABLE`, status zmienia się na `NEEDS_ATTENTION`. Jeśli `CHECKED_OUT`, status się nie zmienia i wypożyczenie zostaje otwarte. Zdarzenie `ISSUE_REPORTED`.
- **resolveIssue:** tylko admin (`NOT_ADMIN`). Przy aktywnym wypożyczeniu zwraca `ACTIVE_LOAN`. Ustawia Issue na `RESOLVED` i `resolvedAt`, a status assetu na `AVAILABLE`. Zdarzenie `ISSUE_RESOLVED`.
- Funkcje są niemutujące: zwracają nowe obiekty.

- [ ] **Step 1: Napisz testy** w `rules.test.ts` (helper `ctx(actorId, opId)` z licznikiem id i stałym `now`):
  - `checkout ustawia CHECKED_OUT i tworzy jedno aktywne wypożyczenie`: `asset.status === 'CHECKED_OUT'`, `activeLoan(s,'GR-0001')?.borrowerId === 'u-member'`, `asset.lastSlotId === null`
  - `drugi checkout tego samego urządzenia → NOT_AVAILABLE`
  - `ten sam operationId nie tworzy duplikatu`: drugie wywołanie z `op-1` daje `duplicate: true`, `loans.length === 1`, `events.length === 1`
  - `zwrot NEEDS_ATTENTION blokuje kolejne pobranie`: status `NEEDS_ATTENTION`, kolejny checkout daje `OPEN_ISSUE`
  - `usterka w trakcie wypożyczenia + zwrot OK → NEEDS_ATTENTION`: po `reportIssue` status nadal `CHECKED_OUT` i wypożyczenie aktywne; po zwrocie OK status `NEEDS_ATTENTION`
  - `członek nie zwraca cudzego sprzętu → NOT_BORROWER`
  - `admin zwraca w imieniu członka`: ok, `payload.onBehalfOf === 'u-member'`
  - `zwrot do innego slotu przez członka → SLOT_CHANGE_REQUIRES_ADMIN`; przez admina ok i `lastSlotId === 'A-3-1'`
  - `resolveIssue przez członka → NOT_ADMIN`
  - `resolveIssue przy aktywnym wypożyczeniu → ACTIVE_LOAN`
  - `resolveIssue przywraca AVAILABLE i checkout znów działa`
  - `reguły nie mutują wejściowego stanu`: `JSON.stringify(before)` jest równy stanowi po operacji
- [ ] **Step 2:** `npm test -- rules`. Oczekiwane: FAIL (brak modułu).
- [ ] **Step 3:** Zaimplementuj `types.ts`, `seed.ts`, `rules.ts` według Interfaces.
- [ ] **Step 4:** `npm test -- rules`. Oczekiwane: wszystkie PASS.
- [ ] **Step 5:** Commit `feat(domain): asset state rules mirroring PRD RPCs`.

---

### Task 3: Wyszukiwanie i selektory widoku

**Files:**
- Create: `gearroom/src/domain/search.ts`, `gearroom/src/domain/selectors.ts`
- Test: `gearroom/src/domain/search.test.ts`, `gearroom/src/domain/selectors.test.ts`

**Interfaces:**
- Consumes: typy i `activeLoan` / `openIssue` z Task 2.
- Produces:
```ts
searchAssets(assets: Asset[], query: string): Asset[]   // trim + lowercase; dopasowanie do name, assetCode, serial; pusty query → wszystkie
export interface AssetView { asset: Asset; homeSlot: Slot; fixture: Fixture; loan?: Loan; borrower?: User; issue?: Issue }
selectAssetView(s: GearState, assetId: string): AssetView | undefined
assetInSlot(s: GearState, slotId: string): Asset | undefined   // po homeSlotId
statusLabel(status: AssetStatus): string   // 'Dostępny' | 'Pobrany' | 'Wymaga uwagi' | 'Wycofany'
```

- [ ] **Step 1: Testy:** `searchAssets(seed.assets, '  sony ')` ma długość 2; `'0002'` zwraca `['GR-0002']`; `'NTG'` zwraca `['GR-0003']`; `'xyz'` zwraca `[]`; `''` zwraca 3. `selectAssetView` po checkoucie ma `borrower.name === 'Kuba'` i `homeSlot.id === 'A-2-1'`; dla nieznanego id zwraca `undefined`. `assetInSlot(s,'A-1-3')?.id === 'GR-0003'`.
- [ ] **Step 2:** `npm test -- search selectors`. Oczekiwane: FAIL.
- [ ] **Step 3:** Zaimplementuj.
- [ ] **Step 4:** `npm test`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(domain): search and asset view selectors`.

---

### Task 4: Store Zustand z persist

**Files:**
- Create: `gearroom/src/store/useGearStore.ts`
- Test: `gearroom/src/store/useGearStore.test.ts`

**Interfaces:**
- Consumes: reguły z Task 2, `createSeed`.
- Produces:
```ts
export type View = 'explore' | 'list' | 'activity';
export type Selection = { kind: 'asset'; id: string } | { kind: 'fixture'; id: string } | { kind: 'slot'; id: string } | null;
export interface GearStore {
  data: GearState; currentUserId: string; view: View; selection: Selection;
  focus: { assetId: string; nonce: number } | null;   // żądanie skupienia kamery
  lastError: RuleError | null;
  checkoutAsset(assetId: string, operationId?: string): boolean;
  returnAsset(assetId: string, opts: { condition: ReturnCondition; note?: string; slotId?: string }, operationId?: string): boolean;
  reportIssue(assetId: string, description: string, operationId?: string): boolean;
  resolveIssue(issueId: string, operationId?: string): boolean;
  select(sel: Selection): void; setView(v: View): void; setCurrentUser(id: string): void;
  focusAsset(assetId: string): void;   // ustawia selection asset i focus z nowym nonce
  clearError(): void; resetDemo(): void;
}
export const useGearStore: UseBoundStore<StoreApi<GearStore>>;
export const errorMessage: Record<RuleError, string>;   // polskie komunikaty dla UI
```
- Akcje budują `OpContext` (`actorId = currentUserId`, `now = new Date().toISOString()`, `operationId ?? crypto.randomUUID()`, `newId = () => crypto.randomUUID()`). Zwracają `true`/`false` i ustawiają `lastError`.
- `persist`: klucz `gearroom-poc`, `version: 1`. `partialize` zapisuje tylko `data` i `currentUserId`. `migrate` oraz `merge` przy niepoprawnym kształcie (brak `data.assets` jako tablicy) wracają do `createSeed()`.

- [ ] **Step 1: Testy** (przed każdym `localStorage.clear()` i `useGearStore.setState(useGearStore.getInitialState())`):
  - `checkoutAsset zwraca true i zmienia status`
  - `błąd reguły ustawia lastError`: drugi checkout daje `false` i `lastError === 'NOT_AVAILABLE'`
  - `focusAsset zwiększa nonce przy kolejnym wywołaniu tego samego assetu`
  - `resetDemo przywraca seed`
  - `uszkodzony localStorage → stan z seeda`: `localStorage.setItem('gearroom-poc', '{"state":{"data":{"assets":"x"}},"version":1}')`, potem `await useGearStore.persist.rehydrate()`, a na końcu `data.assets.length === 3`
- [ ] **Step 2:** `npm test -- store`. Oczekiwane: FAIL.
- [ ] **Step 3:** Zaimplementuj.
- [ ] **Step 4:** `npm test`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(store): zustand store with persisted demo state`.

---

### Task 5: Karta urządzenia (etykieta) i Barcode

**Files:**
- Create: `gearroom/src/ui/Barcode.tsx`, `gearroom/src/ui/AssetCard.tsx`, `gearroom/src/ui/AssetCard.css`, `gearroom/src/ui/StatusBadge.tsx`
- Test: `gearroom/src/ui/AssetCard.test.tsx`

**Interfaces:**
- Consumes: `useGearStore`, `selectAssetView`, `statusLabel`, `errorMessage`.
- Produces: `<AssetCard assetId: string />`, `<StatusBadge status: AssetStatus />`, `<Barcode value: string; height?: number />`. Barcode jest deterministycznym, dekoracyjnym SVG: paski z kodów znaków `value`, `aria-hidden`, pod spodem `value` w mono.

Karta to etykieta magazynowa: nagłówek z nazwą (display), `assetCode` w czarnej ramce, siatka pól `STATUS / SLOT / HOLDER / SINCE` (mono, małe kapitaliki), Barcode, sekcja akcji, ostatnie 5 zdarzeń assetu. Akcje zależą od stanu i roli:
- `AVAILABLE`: „Pobierz” → inline potwierdzenie „Potwierdź pobranie” / „Anuluj”, jedno `operationId` na otwarcie potwierdzenia. Także „Zgłoś usterkę”.
- `CHECKED_OUT` (pożyczający lub admin): „Zwróć” → wybór „Bez uwag” / „Wymaga uwagi” (+ pole opisu), admin dodatkowo wybiera slot (select ze slotów, domyślnie home). Także „Zgłoś usterkę”.
- `NEEDS_ATTENTION`: tekst zgłoszenia. Admin widzi „Zamknij zgłoszenie”.

Przycisk po kliknięciu jest `disabled` do zakończenia akcji. Komunikat sukcesu pojawia się tylko przy `true`, a błąd (`errorMessage[lastError]`) w `role="alert"`.

- [ ] **Step 1: Testy (RTL):**
  - dla `GR-0001` widać tekst „Dostępny”, przycisk „Pobierz” i `GR-0001`
  - klik „Pobierz” i „Potwierdź pobranie” zmienia tekst na „Pobrany” i pokazuje „Kuba” (currentUser = `u-member`)
  - przy `currentUserId = 'u-member'` i wypożyczeniu admina nie ma przycisku „Zwróć”
  - przy `NEEDS_ATTENTION` i członku nie ma „Pobierz” ani „Zamknij zgłoszenie”; admin widzi „Zamknij zgłoszenie”
- [ ] **Step 2:** `npm test -- AssetCard`. Oczekiwane: FAIL.
- [ ] **Step 3:** Zaimplementuj (style tylko z tokenów; akcent na przycisku głównym i odznace `NEEDS_ATTENTION`).
- [ ] **Step 4:** `npm test`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(ui): warehouse-label asset card with actions`.

---

### Task 6: Shell aplikacji, lista, aktywność, wyszukiwanie (pełny przepływ bez 3D)

**Files:**
- Create: `gearroom/src/ui/AppShell.tsx`, `gearroom/src/ui/AppShell.css`, `gearroom/src/ui/TopBar.tsx`, `gearroom/src/ui/SearchBox.tsx`, `gearroom/src/ui/ListView.tsx`, `gearroom/src/ui/ActivityLog.tsx`, `gearroom/src/ui/SidePanel.tsx`
- Modify: `gearroom/src/App.tsx`
- Test: `gearroom/src/ui/ListView.test.tsx`, `gearroom/src/ui/SearchBox.test.tsx`

**Interfaces:**
- Consumes: store, `searchAssets`, `AssetCard`, `StatusBadge`.
- Produces: `<AppShell scene: ReactNode />`, czyli layout z TopBar, obszarem głównym (scena / lista / aktywność wg `view`) i `SidePanel` z `AssetCard` dla `selection.kind === 'asset'`. Dla `fixture` panel pokazuje listę slotów regału z zawartością, dla pustego `slot` pokazuje „Puste miejsce · przypisane: {nazwa}” lub „Wolne miejsce”.

TopBar w stylu ramek siatki „HIZ”: logotyp „gearroom.” (display, ciężki), zakładki `EXPLORE / LISTA / AKTYWNOŚĆ` w komórkach z liniami 1 px, SearchBox, przełącznik użytkownika (select: Ola · admin / Kuba · członek), „Reset demo”. SearchBox: wpisywanie pokazuje dropdown wyników (nazwa, kod, StatusBadge); wybór wywołuje `focusAsset(id)`; przy braku wyników pokazuje „Brak wyników. Zmień zapytanie.”. ListView: tabela z kolumnami KOD / NAZWA / KATEGORIA / SLOT / STATUS / TRZYMA; klik w wiersz ustawia `selection`, a wiersz jest focusowalny i reaguje na Enter. ActivityLog: zdarzenia malejąco, w formacie „{czas} · {aktor} · {akcja PL} · {kod}”.

- [ ] **Step 1: Testy:** ListView renderuje 3 wiersze; klik w „Rode NTG5” ustawia `selection` na `{kind:'asset', id:'GR-0003'}`; Enter na focusowanym wierszu robi to samo. SearchBox: wpisanie „xyz” pokazuje „Brak wyników”, a wybór „Sony FX3” ustawia `focus.assetId === 'GR-0001'`.
- [ ] **Step 2:** `npm test -- ListView SearchBox`. Oczekiwane: FAIL.
- [ ] **Step 3:** Zaimplementuj. `App.tsx` renderuje `<AppShell scene={null} />` (scena dochodzi w Task 7).
- [ ] **Step 4:** `npm test && npm run build`. Oczekiwane: PASS.
- [ ] **Step 5:** `npm run dev`, w przeglądarce: lista, pobranie, zwrot z usterką, zamknięcie zgłoszenia jako admin, aktywność, przeładowanie strony zachowuje stan.
- [ ] **Step 6:** Commit `feat(ui): app shell, list view, activity log and search`.

---

### Task 7: Scena 3D: pokój, regał, modele, markery, wybór

**Files:**
- Create: `gearroom/src/scene/Scene.tsx`, `gearroom/src/scene/Room.tsx`, `gearroom/src/scene/Shelf.tsx`, `gearroom/src/scene/models/CameraModel.tsx`, `gearroom/src/scene/models/LensModel.tsx`, `gearroom/src/scene/models/MicModel.tsx`, `gearroom/src/scene/SlotMarker.tsx`, `gearroom/src/scene/layout.ts`
- Test: `gearroom/src/scene/layout.test.ts`
- Modify: `gearroom/src/App.tsx`

**Interfaces:**
- Consumes: store (`data`, `selection`, `select`), `assetInSlot`.
- Produces: `layout.ts` z jednostką 1 = 1 m. `ROOM = { width: 8, depth: 6, wallHeight: 3 }`, `SHELF = { width: 2, depth: 0.5, height: 2.1, levelHeights: [0.35, 1.0, 1.65] }`. Funkcja `slotPosition(fixture: Fixture, slot: Slot): [number, number, number]` daje środek górnej powierzchni półki w świecie, z uwzględnieniem `rotation` (stopnie → rad wokół Y) i `fixture.x/z`. Regał `F-A` z seeda (x = −1, z = −2.6) stoi przy tylnej ścianie.

Scena: `<Canvas orthographic shadows dpr={[1, 2]}>`, jasne tło `--bg`. Pokój w przekroju: podłoga `#E4E5E1`, dwie ściany (tylna i lewa) `#C9CBC6` z cienką krawędzią „cięcia” na górze, miękki `ambientLight` i `directionalLight` z cieniem, `ContactShadows` z drei. Regał z jasnych brył (półki 0.03 m, boki) i z labelem `REGAŁ A` (drei `Text`, font mono). Modele z prymitywów w ciemnym `#1A1A1A` i z akcentami: korpus i obiektyw kamery, walec obiektywu z pierścieniami, długi walec mikrofonu. Stany:
- `AVAILABLE`: model.
- `CHECKED_OUT`: brak modelu, w slocie `SlotMarker` z przerywanym obrysem (drei `Edges` / `Line`) i etykietą HTML (drei `Html`) „{kod} · {imię}”, widoczną przy wyborze lub hoverze.
- `NEEDS_ATTENTION`: model, a nad nim pomarańczowy romb `--accent` i etykieta „Wymaga uwagi”.

Klik w model ustawia `select({kind:'asset'})`, klik w regał `select({kind:'fixture'})`, klik w pusty slot `select({kind:'slot'})` (`stopPropagation`). Zaznaczony obiekt dostaje obrys w kolorze akcentu (drei `Outlines` albo `Edges`). Hover zmienia `cursor: pointer`.

- [ ] **Step 1: Testy `layout.test.ts`:** `slotPosition` dla `A-1-1` przy `rotation: 0` ma y ≈ 0.35 i x < x dla `A-1-3`; przy `rotation: 90` współrzędne obracają się (x slotu `A-1-1` ≈ x regału).
- [ ] **Step 2:** `npm test -- layout`. Oczekiwane: FAIL.
- [ ] **Step 3:** Zaimplementuj `layout.ts`, potem komponenty sceny. Kamerę tymczasowo ustaw na izometryczną pozycję `[10, 10, 10]` z `zoom: 70` (rig w Task 8). `App.tsx` przekazuje `<Scene />` do AppShell.
- [ ] **Step 4:** `npm test && npm run build`. Oczekiwane: PASS.
- [ ] **Step 5:** `npm run dev`, w przeglądarce: pobranie z karty powoduje zniknięcie modelu i pojawienie się konturu; zwrot z usterką daje pomarańczowy znacznik; klik w regał pokazuje sloty w panelu.
- [ ] **Step 6:** Commit `feat(scene): isometric room with shelf, gear models and state markers`.

---

### Task 8: Rig kamery, focus z wyszukiwania, fallback bez WebGL

**Files:**
- Create: `gearroom/src/scene/CameraRig.tsx`, `gearroom/src/scene/webgl.ts`, `gearroom/src/scene/SceneControls.tsx`
- Modify: `gearroom/src/scene/Scene.tsx`, `gearroom/src/App.tsx`, `gearroom/src/ui/TopBar.tsx`
- Test: `gearroom/src/scene/webgl.test.ts`

**Interfaces:**
- Consumes: `focus` ze store, `slotPosition`.
- Produces: `hasWebGL(search?: string): boolean`. Zwraca `false`, gdy `search` zawiera `nowebgl`, w przeciwnym razie sprawdza `canvas.getContext('webgl2') ?? getContext('webgl')`. `CameraRig` używa `OrbitControls` z drei z `enableRotate`, `minPolarAngle = maxPolarAngle = Math.PI/3.3` (stałe nachylenie), azymutem ±π/4 wokół domyślnego, `minZoom 40`, `maxZoom 200`, `enablePan` z ograniczeniem targetu do prostokąta pokoju. Udostępnia `resetView()` przez store-less ref/kontekst dla `SceneControls`.

Focus: zmiana `focus.nonce` płynnie (≈0.6 s, `easeOutCubic` w `useFrame`) przesuwa target na `slotPosition` home slotu i ustawia zoom ≥ 120. Przy `prefers-reduced-motion` następuje natychmiastowy skok. Podświetlenie to zaznaczenie assetu (Task 7); dla `CHECKED_OUT` obrys dostaje SlotMarker. `SceneControls` to nakładka w rogu sceny z przyciskami „Widok domyślny”, „+”, „−” (ramki 1 px, mono).

Fallback: gdy `!hasWebGL(location.search)`, App ustawia `view = 'list'`, ukrywa zakładkę EXPLORE i pokazuje pasek „Widok 3D niedostępny na tym urządzeniu. Używasz listy.”. Canvas owinięty w error boundary daje ten sam fallback przy błędzie WebGL.

- [ ] **Step 1: Testy:** `hasWebGL('?nowebgl')` zwraca `false`; w jsdom (brak WebGL) `hasWebGL('')` zwraca `false` bez wyjątku.
- [ ] **Step 2:** `npm test -- webgl`. Oczekiwane: FAIL.
- [ ] **Step 3:** Zaimplementuj.
- [ ] **Step 4:** `npm test && npm run build`. Oczekiwane: PASS.
- [ ] **Step 5:** Przeglądarka: wyszukanie „NTG” skupia kamerę na `A-1-3`; „Widok domyślny” wraca do startu; obrót jest ograniczony; `?nowebgl` pokazuje listę z komunikatem i pozwala pobrać i zwrócić sprzęt.
- [ ] **Step 6:** Commit `feat(scene): camera rig, search focus and no-WebGL fallback`.

---

### Task 9: Mobile, dolny panel, dopracowanie wizualne, weryfikacja końcowa

**Files:**
- Create: `gearroom/src/ui/BottomSheet.tsx`, `gearroom/src/ui/BottomSheet.css`
- Modify: `gearroom/src/ui/AppShell.tsx`, `gearroom/src/ui/AppShell.css`, `gearroom/src/ui/TopBar.tsx`, `gearroom/src/scene/CameraRig.tsx`

**Interfaces:**
- Consumes: wszystko powyżej.
- Produces: `<BottomSheet open: boolean; onClose(): void; title: string; children />`.

Breakpoint `max-width: 760px`. Poniżej niego `SidePanel` renderuje się w `BottomSheet` (stany: zwinięty nagłówek ~72 px albo rozwinięty do 70 vh, uchwyt, zamknięcie czyści `selection`, `Escape` zamyka). TopBar zwija się do logotypu, ikony wyszukiwania i zakładek w drugim rzędzie. Brak poziomego scrolla przy 360 px. Na dotyku obrót jednym palcem jest wyłączony: pan jednym palcem, pinch zoom (`OrbitControls.touches = { ONE: PAN, TWO: DOLLY_PAN }`). Dopracowanie: odstępy, ramki siatki, kontrast tekstu `--muted` ≥ 4.5:1 na `--panel`, tytuły z `aria-live="polite"` dla komunikatów akcji.

- [ ] **Step 1:** Zaimplementuj BottomSheet i responsywny layout.
- [ ] **Step 2:** `npm test && npm run build`. Oczekiwane: PASS.
- [ ] **Step 3:** Weryfikacja w Chrome (claude-in-chrome) przy 1440×900 i 375×812:
  - pobranie w 3D: model znika, zostaje kontur z imieniem
  - zwrot „Wymaga uwagi”: pomarańczowy znacznik; pobranie zablokowane; admin zamyka zgłoszenie, wraca „Dostępny”
  - wyszukiwanie skupia kamerę; „Widok domyślny” działa
  - lista wykonuje te same akcje; `?nowebgl` działa
  - przeładowanie zachowuje stan; „Reset demo” przywraca seed
  - 375 px: dolny panel, brak poziomego scrolla, cała ścieżka pobranie → zwrot wykonalna
  - konsola bez błędów
- [ ] **Step 4:** Popraw znalezione problemy i powtórz Step 2–3.
- [ ] **Step 5:** Commit `feat(ui): mobile bottom sheet and visual polish`.
