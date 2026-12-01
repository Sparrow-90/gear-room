# Action Dialog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pobranie, zwrot i zgłoszenie usterki otwierają się w modalnym pop-upie w stylu karty-etykiety zamiast formularzy wstawianych w kartę.

**Architecture:** Nowy komponent `ActionDialog` na natywnym `<dialog>` z `showModal()`. Komponent sam trzyma stan formularza i `operationId` oraz wywołuje akcje store. `AssetCard` tylko go otwiera i pokazuje komunikat sukcesu. Reguły domenowe i store się nie zmieniają.

**Tech Stack:** React 19 + TS, Zustand (istniejący `useGearStore`), Vitest + RTL (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-01-action-dialog-design.md`

## Global Constraints

- Aplikacja w `gearroom/`, polecenia `npm` uruchamiane z `gearroom/`. Gałąź `feat/action-dialog`.
- Bez nowych zależności.
- Tekst interfejsu po polsku, dokładnie taki: tytuły `POBRANIE` / `ZWROT` / `ZGŁOSZENIE USTERKI`; przyciski `Potwierdź pobranie` / `Potwierdź zwrot` / `Wyślij zgłoszenie` / `Anuluj`; komunikaty sukcesu `Pobrano.` / `Zwrot zapisany.` / `Zgłoszenie wysłane.`.
- UI nigdy nie pokazuje sukcesu przed `ok: true`. Przy błędzie okienko zostaje otwarte, komunikat ma `role="alert"`, a wpisany tekst zostaje.
- Style wyłącznie z tokenów (`src/styles/tokens.css`; `--line` to skrót, używany jako `border: var(--line)`). Breakpoint `MOBILE_QUERY` z `src/styles/breakpoints.ts` (max-width 760px).
- Desktop: okienko na środku, szerokość ~420 px, tło przyciemnione półprzezroczystym szarym. Mobile: pełna szerokość, przyklejone do dołu.
- `prefers-reduced-motion`: bez animacji wejścia.
- Identyfikatory przez `uuid()` z `src/lib/uuid.ts` (nie `crypto.randomUUID`).

## Review Focus

1. **Błąd przy otwartym okienku** (np. sprzęt pobrany przez kogoś innego w międzyczasie): okienko zostaje otwarte, pokazuje komunikat, a opis nie znika. Test w Task 1.
2. **Escape w okienku na telefonie**: zamyka tylko okienko, dolny panel zostaje. Test w Task 1.
3. **Powrót fokusu**: po „Anuluj” albo Escape fokus wraca na przycisk, który otworzył okienko. Test w Task 1.
4. **Zmiana zaznaczonego sprzętu przy otwartym okienku**: okienko się zamyka i nie może potwierdzić akcji dla innego sprzętu. Test w Task 2.
5. **Podwójne kliknięcie „Potwierdź”**: jedno pobranie. Wystarcza jedno `operationId` na otwarcie okienka. Test w Task 1.

---

### Task 1: Komponent ActionDialog

**Files:**
- Create: `gearroom/src/ui/ActionDialog.tsx`, `gearroom/src/ui/ActionDialog.css`
- Modify: `gearroom/src/test/setup.ts` (polyfill `HTMLDialogElement.prototype.showModal` / `close` dla jsdom: ustawia lub zdejmuje atrybut `open`; `close` wysyła zdarzenie `close`)
- Test: `gearroom/src/ui/ActionDialog.test.tsx`

**Interfaces:**
- Consumes: `useGearStore` (`checkoutAsset`, `returnAsset`, `reportIssue`, `lastError`, `clearError`, `data`, `currentUserId`), `errorMessage`, `selectAssetView`, `StatusBadge`, `Barcode`, `uuid`.
- Produces:
```ts
export type DialogAction = 'checkout' | 'return' | 'report';
export interface ActionDialogProps {
  action: DialogAction | null;          // null = zamknięte
  assetId: string;
  onClose(): void;                       // Anuluj / Escape / klik w tło
  onDone(message: string): void;         // po ok:true; message = 'Pobrano.' | 'Zwrot zapisany.' | 'Zgłoszenie wysłane.'
}
export function ActionDialog(props: ActionDialogProps): JSX.Element | null;
```
- Zachowanie:
  - Gdy `action` przechodzi z `null` na wartość: `showModal()`, nowe `operationId = uuid()`, `clearError()`, czysty formularz, zapamiętanie `document.activeElement` jako miejsca powrotu fokusu.
  - Gdy `action` wraca na `null`: `close()` i powrót fokusu.
  - Nagłówek: „{TYTUŁ} · {NAZWA}” oraz `assetCode` w ramce. Pola STATUS (StatusBadge) i SLOT; przy zwrocie dodatkowo TRZYMA. Przy pobraniu `Barcode`.
  - Zwrot: radio `Bez uwag` / `Wymaga uwagi`, pole „Opis”, a dla admina select slotów regału (domyślnie slot domowy).
  - Usterka: pole „Opis”. `Wyślij zgłoszenie` jest `disabled`, gdy `!text.trim()`.
  - Fokus po otwarciu: pobranie na `Potwierdź pobranie`, zwrot na pierwsze radio, usterka na pole opisu.
  - Zdarzenie `cancel` (Escape): `preventDefault()` + `onClose()`. Keydown Escape wewnątrz okienka: `stopPropagation()`, żeby nie zamknąć `BottomSheet`. Klik, którego `target === dialog` (tło): `onClose()`.
  - Przycisk główny jest `disabled` na czas wywołania akcji. Gdy akcja zwraca `true`, wywołaj `onDone(message)`. Gdy `false`, pokaż `errorMessage[lastError]` w `role="alert"` wewnątrz okienka.

- [ ] **Step 1: Napisz testy** w `ActionDialog.test.tsx`. Przed każdym testem: `localStorage.clear(); useGearStore.setState(useGearStore.getInitialState())`; harness renderuje `<button>Otwórz</button>` plus `ActionDialog` sterowany stanem:
  - `checkout: pokazuje POBRANIE, nazwę, kod i fokus na Potwierdź pobranie`: `getByRole('dialog')` zawiera `POBRANIE`, `Sony FX3`, `GR-0001`; `document.activeElement` ma nazwę `Potwierdź pobranie`.
  - `checkout: potwierdzenie wywołuje onDone('Pobrano.') i zmienia status`: `data.assets` GR-0001 ma status `CHECKED_OUT`.
  - `podwójny klik Potwierdź tworzy jedno wypożyczenie`: `loans.length === 1`.
  - `błąd zostawia okienko otwarte`: `checkoutAsset('GR-0001')` przez store po otwarciu okienka, potem klik `Potwierdź pobranie`. Oczekiwane: `role=alert` z `errorMessage.NOT_AVAILABLE`, `onDone` nie wywołane, dialog nadal `open`.
  - `zwrot: Wymaga uwagi + opis → onDone('Zwrot zapisany.')`, status `NEEDS_ATTENTION`, opis widoczny w `issues`. Admin widzi select z wartością `A-2-1`.
  - `zwrot: błąd zostawia wpisany opis`: wymuś błąd przez zwrot w store przed potwierdzeniem. Pole opisu dalej ma wpisany tekst.
  - `usterka: Wyślij zgłoszenie nieaktywny przy pustym/spacjach`, aktywny po wpisaniu tekstu, potem `onDone('Zgłoszenie wysłane.')`.
  - `Anuluj → onClose i fokus wraca na przycisk Otwórz`.
  - `Escape (zdarzenie cancel) → onClose`.
  - `Escape w okienku nie zamyka BottomSheet`: render w `<BottomSheet open onClose={sheetClose}>`, keydown Escape na polu opisu w okienku. Oczekiwane: `sheetClose` nie wywołane.
- [ ] **Step 2:** `npm test -- ActionDialog`. Oczekiwane: FAIL (brak modułu).
- [ ] **Step 3:** Polyfill w `setup.ts` i implementacja według Interfaces. CSS: `.action-dialog` w stylu karty (ramka `var(--line)`, tło `--panel`), `::backdrop` jako `rgb(14 14 14 / 0.35)`. W `MOBILE_QUERY`: `width: 100%; max-width: none; margin: auto 0 0; max-height: 85dvh`.
- [ ] **Step 4:** `npm test`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(ui): action dialog for checkout, return and issue report`.

---

### Task 2: AssetCard otwiera ActionDialog

**Files:**
- Modify: `gearroom/src/ui/AssetCard.tsx`, `gearroom/src/ui/AssetCard.css`
- Test: `gearroom/src/ui/AssetCard.test.tsx` (przepisanie testów przepływów pod okienko)

**Interfaces:**
- Consumes: `ActionDialog`, `DialogAction` z Task 1.
- Produces: bez zmian w publicznym API (`<AssetCard assetId />`).
- Zmiany:
  - Usuń inline tryby `checkout` / `return` / `report` i ich stan: `mode`, `opId`, `condition`, `note`, `slotId`, `report`, `flowStart`.
  - Przyciski `Pobierz` / `Zwróć` / `Zgłoś usterkę` ustawiają `dialog: DialogAction | null`.
  - `onDone(msg)`: zamyka okienko i ustawia `success = msg`. Komunikat pokazuje się w karcie (`role="status"`, `tabIndex=-1`, fokus na nim, jak dziś).
  - Przycisk otwierający musi pozostać zamontowany, gdy okienko jest otwarte, żeby było gdzie wrócić z fokusem.
  - „Zamknij zgłoszenie” (admin) zostaje przyciskiem w karcie, bez okienka.
  - Klucz `key={assetId}` na wewnętrznym komponencie zostaje, więc zmiana sprzętu odmontowuje okienko.

- [ ] **Step 1: Przepisz testy** w `AssetCard.test.tsx`. Zachowaj istniejące testy renderu i uprawnień. Przepływy przenieś na okienko:
  - `Pobierz otwiera okienko POBRANIE`: `getByRole('dialog')` zawiera `Sony FX3`.
  - `po potwierdzeniu karta pokazuje Pobrany i komunikat Pobrano.`: okienko zamknięte (`queryByRole('dialog')` jest `null` albo bez `open`); fokus na komunikacie.
  - `Zwróć i Zgłoś usterkę otwierają odpowiednie okienka` (`ZWROT`, `ZGŁOSZENIE USTERKI`).
  - `zmiana assetId zamyka okienko`: otwórz pobranie dla GR-0001, `rerender` z GR-0002. Oczekiwane: brak otwartego okienka, a `Potwierdź pobranie` dla GR-0002 nie zostaje wykonane.
  - `karta nie zawiera już inline formularzy`: w karcie poza okienkiem nie ma `radio` ani `textbox`.
- [ ] **Step 2:** `npm test -- AssetCard`. Oczekiwane: FAIL.
- [ ] **Step 3:** Zaimplementuj zmiany i usuń z `AssetCard.css` style nieużywanych formularzy.
- [ ] **Step 4:** `npm test && npm run build`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `refactor(ui): asset card opens action dialog instead of inline forms`.
