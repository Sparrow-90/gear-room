# Menu konta, Pomoc i samouczek: plan wykonania

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nowe menu konta z pozycją „Pomoc”, panel Pomocy w aplikacji oraz jednorazowe powitanie z samouczkiem (karty ze zrzutami + podświetlenie „Zacznij tutaj”) dla nowych członkostw.

**Architecture:** Mały store Zustand `useOnboardingStore` trzyma stan UI (panel Pomocy, okno powitania/kart, podświetlenie) i status powitania czytany przez RPC. Teksty Pomocy i kart żyją w jednym czystym module `helpContent.ts`. Flaga `memberships.welcomed_at` jest prywatna (grant kolumnowy) i dostępna tylko przez dwa RPC. Zrzuty do kart robi skrypt Playwright na magazynie demo.

**Tech Stack:** React 19 + TypeScript + Vite, Zustand, Vitest + Testing Library, Supabase (Postgres, RLS, pgTAP), playwright-core (skrypty e2e).

**Spec:** `docs/superpowers/specs/2026-12-13-powitanie-pomoc-design.md` (przeczytaj w całości przed zadaniem 1). Makieta: https://claude.ai/artifact/CEHGfvnBxeordbMf1fPwEN

Ścieżki w zadaniach są względne do `gearroom/`, chyba że zaczynają się od `docs/`. Gałąź: `feat/welcome-help`.

## Global Constraints

- Teksty po polsku, **bez form rodzajowych** („Przejdź do magazynu”, nigdy „Rozejrzę się sam”/„pobrałeś”); rola nie-admina w UI to „uczestnik”.
- Nazwy elementów UI w tekstach dokładnie jak w aplikacji: `EXPLORE`, `LISTA`, `AKTYWNOŚĆ`, `ZESPÓŁ`, `Pobierz`, `Zwróć`, `Tryb budowy`, `Zapisz układ`, `Dodaj sprzęt tutaj`.
- Kolory tylko z `src/styles/tokens.css`; pomarańczowy `--accent` tylko na głównym przycisku i ramce podświetlenia. Kontrast AA.
- Ruch z `src/ui/motion/tokens.ts` / `motion.css`, z obsługą `prefers-reduced-motion`.
- Każdy nowy `lazy()` musi przeżyć 404 starego chunka (wzorzec `src/scene/optionalLazy.ts`); domyślnie **nie** używaj `lazy()` w tym planie.
- Samouczek nigdy nie wywołuje RPC zmieniających magazyn (pobranie, zwrot, układ).
- Klient zmienia dane tylko przez RPC; każda zmiana schematu ma testy pgTAP; `npm run db:test` musi przechodzić w całości.
- Breakpoint telefonu: `MOBILE_QUERY = '(max-width: 760px)'` z `src/styles/breakpoints.ts` (`useMediaQuery`).
- Po każdym zadaniu commit na `feat/welcome-help` (stopka `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`); bez push.
- Aktualizuj `.claude/progress.txt` (pasek postępu) przy każdym zadaniu.

## Review Focus

1. **Istniejące e2e z nowymi kontami** (`e2e:auth`, `e2e:delete-account`) po onboardingu trafią na modal powitania, który zablokuje kliknięcia → zadanie 9 dopisuje w nich zamknięcie powitania.
2. **Seed lokalny**: migracja robi backfill przed `seed.sql`, więc konta z seeda miałyby `welcomed_at = null` i każde e2e na seedzie zobaczyłoby powitanie → zadanie 4 oznacza członkostwa z seeda jako powitane.
3. **Grant kolumnowy na `memberships`** może zepsuć istniejące zapytania i testy robiące `select *` (lub osadzenia PostgREST bez listy kolumn) → zadanie 4 uruchamia cały `db:test`, a zadanie 5 sprawdza `loadWorkspace`/`useAuthStore`.
4. **Wylogowanie / zmiana konta w trakcie powitania** zostawia otwarty modal lub podświetlenie dla następnej osoby → zadanie 5 testuje `reset()` przy wyjściu z fazy `member`.
5. **Podświetlenie po zmianie rozmiaru okna lub przewinięciu** wskazuje złe miejsce → zadanie 8 przelicza pozycję na `resize` i testuje zamknięcie, gdy cel zniknie z DOM.

---

### Task 1: Menu konta z pozycją „Pomoc”

**Files:**
- Create: `src/onboarding/useOnboardingStore.ts`, `src/onboarding/useOnboardingStore.test.ts`
- Modify: `src/ui/AccountMenu.tsx`, `src/ui/TopBar.tsx` (render `AccountMenu`, ok. l. 227–236), `src/ui/AppShell.css` (reguły `.account-menu*`, l. 116–121)
- Test: `src/ui/AccountMenu.test.tsx` (nowy; dziś menu testuje `TopBar.test.tsx` — tamte asercje dostosuj)

**Interfaces:**
- Produces (store, w tym zadaniu tylko część o Pomocy; zadania 5–8 go rozszerzają):
  ```ts
  export const useOnboardingStore: UseBoundStore<StoreApi<OnboardingState>>
  interface OnboardingState { helpOpen: boolean; openHelp(): void; closeHelp(): void; reset(): void }
  ```
- Produces: `AccountMenuProps` += `onHelp(): void`, `name: string`, `roleLabel: string`, `workspaceName: string`, `avatar: ReactNode`.

- [ ] **Step 1: Testy `AccountMenu.test.tsx`**
  - `renders the header with name and "Admin · Studio A" and it is not a menuitem`
  - `menuitems in order: Edytuj profil, Pomoc, Wyloguj, Regulamin, Polityka prywatności, Usuń konto` (`getAllByRole('menuitem')` → nazwy)
  - `ArrowDown from the last item wraps to Edytuj profil; End focuses Usuń konto`
  - `Pomoc calls onHelp`
  - `Regulamin and Polityka keep target=_blank`
  - store: `openHelp sets helpOpen; reset clears it`
- [ ] **Step 2:** `npx vitest run src/ui/AccountMenu.test.tsx src/onboarding` → FAIL.
- [ ] **Step 3: Implementacja.** Układ jak w makiecie i w spec (decyzja 2): nagłówek `.account-menu__who` (avatar 32 px, imię, `{roleLabel} · {workspaceName}`) poza nawigacją; trzy główne pozycje z ikonami SVG 16 px `aria-hidden` (profil, znak zapytania, wyjście); `role="separator"`; `.account-menu__legal` z dwoma linkami w jednej linii (12 px, `--muted`, podkreślenie); cienki separator `--line-soft`; `Usuń konto` jako `.account-menu__item--small.account-menu__item--danger`. Szerokość 240 px, `max-width: calc(100vw - 16px)`. `TopBar` przekazuje `onHelp={fromMenu(useOnboardingStore.getState().openHelp)}` oraz dane nagłówka (`membership.workspaceName` z `useAuthStore`, `ROLE_LABEL`).
- [ ] **Step 4:** `npx vitest run` (cały pakiet) → PASS; `npx tsc -b` bez błędów.
- [ ] **Step 5:** Commit `feat(menu): hierarchia menu konta i pozycja Pomoc`.

### Task 2: Treści Pomocy i kart (`helpContent.ts`)

**Files:**
- Create: `src/onboarding/helpContent.ts`, `src/onboarding/helpContent.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface Ctx { role: 'admin' | 'member'; isMobile: boolean; hasExplore: boolean }
  export interface HelpSection { id: string; group: 'daily' | 'setup'; title: string; adminOnly: boolean; steps: string[] }
  export function helpSections(ctx: Ctx): HelpSection[]
  export type CardId = 'checkout' | 'return' | 'build' | 'add' | 'start'
  export interface TutorialCard { id: CardId; title: string; body: string; image: string | null; imageAlt: string }
  export function tutorialCards(ctx: Ctx): TutorialCard[]
  export const HELP_ABOUT: string
  export const WELCOME: { title: string; lead: string; points: string[]; primary: string; secondary: string; hint: string }
  ```
  `image` to ścieżka bazowa bez wariantu, np. `/tutorial/checkout` (komponent dokleja `-desktop.webp`/`-mobile.webp`).

- [ ] **Step 1: Testy**
  - `admin desktop with explore → cards checkout, return, build, add, start`
  - `admin mobile → build card body contains "Tryb budowy działa na komputerze"`
  - `member → checkout, return, start`
  - `no explore → no build card; checkout and add bodies mention LISTA, not EXPLORE`
  - `member help → no section with group "setup"`; `admin help → setup has add-gear, build, invite`
  - `no explore → 3D section and build section say 3D is unavailable instead of pointing to EXPLORE`
  - `no text contains gendered forms` (regex `/\b(sam|sama|pobrałeś|pobrałaś|zrobiłeś|zrobiłaś)\b/i` na wszystkich tekstach)
- [ ] **Step 2:** `npx vitest run src/onboarding/helpContent.test.ts` → FAIL.
- [ ] **Step 3: Implementacja.** Teksty ustalone (reszta odpowiedzi Pomocy wg spec, „Część 2”, z dokładnymi nazwami przycisków):
  - `HELP_ABOUT`: „Gear Room to wspólny magazyn sprzętu Twojej ekipy. Widzisz w nim, co leży na półce, kto co pobrał i gdzie to wraca. Każde pobranie i zwrot od razu widzą wszyscy w zespole.”
  - `WELCOME`: title „Witaj w Gear Room”, lead „To wspólny magazyn sprzętu Twojej ekipy, odwzorowany w 3D.”, points: „Widzisz, co leży na półce, a co jest w terenie.” / „Pobierasz i zwracasz sprzęt jednym kliknięciem, a zespół widzi to na żywo.” / „Urządzasz magazyn tak, jak wygląda naprawdę.”, primary „Pokaż samouczek · 1 min”, secondary „Przejdź do magazynu”, hint „Samouczek i opisy znajdziesz też później: avatar → Pomoc.”
  - karty: `checkout` „Pobierz sprzęt” — „Kliknij sprzęt na półce lub na liście, potem Pobierz. Możesz dopisać notatkę, np. na jaki plan.”; `return` „Zwróć sprzęt” — „Otwórz swój pobrany sprzęt i wybierz Zwróć. Wraca na swoje miejsce na półce.”; `build` „Urządź magazyn” — „W EXPLORE włącz Tryb budowy. Dodawaj i przesuwaj półki, potem Zapisz układ.” (mobile: dopisek „Tryb budowy działa na komputerze.”); `add` „Dodaj sprzęt” — „Kliknij wolne miejsce na półce i wybierz Dodaj sprzęt tutaj. Wpisz nazwę i kategorię.”; `start` „Zacznij tutaj” — „Za chwilę podświetlimy miejsce, od którego warto zacząć.” (`image: null`).
- [ ] **Step 4:** test → PASS.
- [ ] **Step 5:** Commit `feat(help): treści Pomocy i kart samouczka`.

### Task 3: Panel Pomocy

**Files:**
- Create: `src/onboarding/HelpPanel.tsx`, `src/onboarding/HelpPanel.css`, `src/onboarding/HelpPanel.test.tsx`
- Modify: `src/ui/AppShell.tsx` (montaż panelu, gdy `helpOpen`; `hasExplore = scene != null`), `src/onboarding/useOnboardingStore.ts`

**Interfaces:**
- Consumes: `helpSections`, `HELP_ABOUT` (Task 2); `helpOpen/closeHelp` (Task 1).
- Produces: `HelpPanel({ hasExplore }: { hasExplore: boolean })`; store += `dialog: 'welcome' | 'cards' | null`, `startTutorial(): void` (zamyka Pomoc, `dialog = 'cards'`, nie dotyka flagi powitania).

- [ ] **Step 1: Testy**
  - `shows about text and Samouczek box with Uruchom`
  - `member sees only "Codzienna praca"; admin also "Urządzanie magazynu"` (rola z `useGearStore` wg `currentUserId`, jak w `SidePanel.tsx:25`)
  - `first question expanded, others collapsed; toggling uses aria-expanded or <details open>`
  - `Escape and × close it and focus returns to the Konto button`
  - `Uruchom → helpOpen false, dialog 'cards'`
  - `hasExplore=false → 3D answers say 3D is unavailable`
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implementacja.** Szuflada z prawej (`role="dialog"`, `aria-modal="false"`, `aria-labelledby`), szerokość `min(420px, 100%)`, na `MOBILE_QUERY` pełny ekran; zamknięcie ×, Escape, kliknięcie poza panelem (nie na przycisku Konto); fokus na nagłówek po otwarciu, powrót do `button[aria-label="Konto"]` po zamknięciu. Wygląd wg makiety (grupy, `.ui` dla nazw przycisków). Wejście/wyjście wg tokenów ruchu.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat(help): panel Pomocy`.

### Task 4: Baza — prywatna flaga powitania

**Files:**
- Create: `supabase/migrations/20261213000023_welcome.sql`, `supabase/tests/17_welcome.test.sql`
- Modify: `supabase/seed.sql` (na końcu: `update public.memberships set welcomed_at = now();`)

**Interfaces:**
- Produces (RPC, oba `security definer set search_path = ''`, `revoke all … from public, anon; grant execute … to authenticated`):
  - `my_welcome_state() returns jsonb` → `{ok:true, welcomed:boolean}` | `{ok:false, error:'NOT_MEMBER'}`
  - `mark_welcomed() returns jsonb` → `{ok:true}` (ustawia `coalesce(welcomed_at, now())` dla `user_id = auth.uid()`; bez członkostwa `{ok:false, error:'NOT_MEMBER'}`)

- [ ] **Step 1: Test pgTAP `17_welcome.test.sql`** (styl `16_delete_account.test.sql`, `_helpers.sql`):
  - kolumna `memberships.welcomed_at` istnieje, `timestamptz`, nullable
  - po migracji wszystkie członkostwa z seeda mają `welcomed_at is not null`
  - jako `authenticated` (Mateusz): `select welcomed_at from memberships` → błąd `42501`; `select user_id, workspace_id, role, created_at` działa
  - nowe członkostwo (`create_workspace`/dołączenie innej osoby) ma `welcomed_at is null`; `my_welcome_state()` → `welcomed:false`; po `mark_welcomed()` → `true`; drugie `mark_welcomed()` nie zmienia znacznika czasu
  - `mark_welcomed()` jednej osoby nie zmienia flagi innej osoby z tej samej organizacji
  - osoba bez członkostwa → `NOT_MEMBER`; `anon` → brak uprawnień do obu funkcji
  - bezpośredni `update memberships set welcomed_at` jako `authenticated` nic nie zmienia lub zwraca błąd
- [ ] **Step 2:** `npm run db:start` (nigdy `supabase start` bezpośrednio), `npx supabase db reset`, `npm run db:test` → nowy plik FAIL.
- [ ] **Step 3: Migracja.** `alter table … add column welcomed_at timestamptz null;` → backfill `update public.memberships set welcomed_at = now();` (dotyczy tylko istniejących członkostw — osoby bez organizacji nie mają wiersza) → `revoke select on public.memberships from authenticated, anon; grant select (user_id, workspace_id, role, created_at) on public.memberships to authenticated;` → dwa RPC. Komentarz na górze jak w innych migracjach.
- [ ] **Step 4:** `npx supabase db reset && npm run db:test` → **wszystkie** pliki PASS (Review Focus 3).
- [ ] **Step 5:** Commit `feat(db): prywatna flaga powitania przy członkostwie`.

### Task 5: Status powitania w kliencie

**Files:**
- Create: `src/data/welcome.ts`, `src/data/welcome.test.ts`
- Modify: `src/onboarding/useOnboardingStore.ts` (+ test), `src/auth/AuthGate.tsx` (+ `AuthGate.test.tsx`)

**Interfaces:**
- Consumes: `callRpc` (`src/data/rpc.ts`), RPC z Task 4.
- Produces:
  ```ts
  // src/data/welcome.ts
  export function fetchWelcomed(): Promise<boolean | null>   // null = błąd/NOT_MEMBER
  export function markWelcomed(): Promise<void>               // błędy połyka
  // store
  welcome: 'unknown' | 'show' | 'seen'
  loadWelcome(workspaceId: string): Promise<void>
  dismissWelcome(next: 'cards' | null): void
  ```
- `loadWelcome`: jeśli `sessionStorage['gearroom.welcomed.' + workspaceId]` → `seen`; inaczej `fetchWelcomed()`: `false` → `welcome:'show', dialog:'welcome'`; `true` lub `null` → `seen`. Wynik dla nieaktualnego `workspaceId` (wyścig) jest ignorowany.
- `dismissWelcome(next)`: `welcome:'seen'`, zapis do `sessionStorage` (w try/catch), `void markWelcomed()`, `dialog = next`.

- [ ] **Step 1: Testy**
  - welcome.ts: mapowanie `{ok:true,welcomed:false}`→`false`, `NOT_MEMBER`/`NETWORK`→`null`
  - store: `welcomed false → show + dialog welcome`; `null → seen, no dialog`; `sessionStorage flag → no RPC`; `dismissWelcome('cards') → markWelcomed called once, dialog cards`; `stale workspace result ignored`; `reset() clears helpOpen, dialog and welcome→unknown` (Task 8 dopisuje `spotlight` do `reset`)
  - AuthGate: `calls loadWelcome(workspaceId) when needsStart`; `not in demo phase`; `leaving member phase calls reset()` (Review Focus 4)
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementacja. W `AuthGate` wywołanie obok `startOnline` (ten sam efekt `needsStart`), `reset()` w efekcie, gdy `phase !== 'member'`.
- [ ] **Step 4:** `npx vitest run` → PASS; sprawdź, że `useAuthStore` (`select('role, workspace_id, workspaces(name)')`) i `loadWorkspace` nie czytają `welcomed_at` ani `*` z `memberships`.
- [ ] **Step 5:** Commit `feat(welcome): status powitania z bazy`.

### Task 6: Zrzuty do samouczka

**Files:**
- Create: `e2e/tutorial-shots.mjs`, `public/tutorial/{welcome,checkout,return,build,add}-{desktop,mobile}.webp`
- Modify: `package.json` (`"shots:tutorial": "node e2e/tutorial-shots.mjs"`), `src/main.tsx` (tylko w `import.meta.env.DEV`: `window.__gearStore = useGearStore`), `src/scene/SceneControls.tsx` (`data-tour="build"` na przycisku `Tryb budowy`)

**Interfaces:**
- Produces: pliki `public/tutorial/<id>-<desktop|mobile>.webp` dla `id ∈ {welcome, checkout, return, build, add}`; atrybut `data-tour="build"`.

- [ ] **Step 1: Skrypt.** Nagłówek jak w `e2e/profile.e2e.mjs` (PLAYWRIGHT_CORE, APP_URL). Uruchamia własny serwer Vite w **trybie demo**: `npx vite --port 5175 --strictPort` z `VITE_SUPABASE_URL=''` i `VITE_SUPABASE_PUBLISHABLE_KEY=''` w env procesu; asercja, że strona pokazuje przycisk `Reset demo` (inaczej exit 2: „to nie jest tryb demo”). Przełącza użytkownika na Olę (admin) przez select. Stan ustawia przez `window.__gearStore` (np. `select({kind:'asset', …})`, `checkoutAsset` w demo, `enterBuild()`, zaznaczenie wolnego slotu). Pomarańczową ramkę na wskazywanym przycisku dodaje wstrzyknięty CSS (`outline: 3px solid #e8743b; outline-offset: 2px`). Viewporty: desktop 1280×800, mobile 390×844. Zrzut PNG przycięty do fragmentu (`clip`), potem konwersja do WebP w przeglądarce: `canvas.toDataURL('image/webp', 0.8)` → zapis. Mobile `build`: zrzut komunikatu „Tryb budowy jest dostępny na komputerze”.
- [ ] **Step 2:** `npm run shots:tutorial` → 10 plików, każdy ≤ 60 kB (skrypt wypisuje rozmiary i kończy się błędem przy przekroczeniu).
- [ ] **Step 3:** Obejrzyj zrzuty (Read na plikach) i sprawdź, że pokazują właściwy stan i tylko dane demo.
- [ ] **Step 4:** `npm run build` → w `dist` brak `__gearStore` (`grep -r __gearStore dist` pusto).
- [ ] **Step 5:** Commit `feat(tutorial): skrypt zrzutów i zrzuty z demo`. **Zanim pójdziesz dalej, pokaż zrzuty użytkownikowi do akceptu.**

### Task 7: Okno powitania i karty

**Files:**
- Create: `src/onboarding/WelcomeDialog.tsx`, `src/onboarding/WelcomeDialog.css`, `src/onboarding/WelcomeDialog.test.tsx`
- Modify: `src/ui/AppShell.tsx` (montaż, gdy `dialog != null` i faza `member`)

**Interfaces:**
- Consumes: `WELCOME`, `tutorialCards` (Task 2), `dialog`, `dismissWelcome`, zrzuty (Task 6), `useModalDialog`.
- Produces: `WelcomeDialog({ hasExplore }: { hasExplore: boolean })`; store += `finishTutorial(): void` (zamyka dialog, ustawia `spotlight` — Task 8).

- [ ] **Step 1: Testy**
  - `welcome screen: workspace name eyebrow, title, three points, both buttons, hint`
  - `Pokaż samouczek → dismissWelcome('cards'), first card "1 / 5" for admin desktop`
  - `Przejdź do magazynu and Escape → dismissWelcome(null)`
  - `member sees "1 / 3"`; `Dalej/Wstecz and ←/→ move; Wstecz disabled on first; last card button is Zakończ`
  - `Pomiń closes on any card; from Help (dialog 'cards' without welcome) Pomiń does not call markWelcomed`
  - `card image uses <picture> with -mobile.webp source for MOBILE_QUERY and alt text`
  - `Zakończ → finishTutorial`
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementacja wg makiety (twardy cień 6 px, ramka 1 px, kropki postępu). Ekran powitania i karty to ten sam `<dialog>` (`useModalDialog`); zmiana karty z krótkim przejściem z tokenów ruchu. Obrazek powitania: `/tutorial/welcome`. Na telefonie pełna szerokość z marginesem 16 px.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat(welcome): okno powitania i karty samouczka`.

### Task 8: Podświetlenie „Zacznij tutaj”

**Files:**
- Create: `src/onboarding/Spotlight.tsx`, `src/onboarding/Spotlight.css`, `src/onboarding/Spotlight.test.tsx`, `src/onboarding/pickSpotlight.ts` (+ test)
- Modify: `src/onboarding/useOnboardingStore.ts`, `src/ui/AppShell.tsx`

**Interfaces:**
- Consumes: `data-tour="build"` (Task 6), `.topbar__tab[data-view="list"]` (istnieje w `TopBar.tsx`).
- Produces:
  ```ts
  export type SpotlightTarget = 'build' | 'list'
  export function pickSpotlight(c: { role: 'admin'|'member'; isMobile: boolean; view: View; building: boolean }): SpotlightTarget
  // store: spotlight: SpotlightTarget | null; closeSpotlight(): void
  ```
  Teksty: `build` — „Zacznij od ułożenia półek jak w Twoim magazynie.”; `list` — „Tu znajdziesz cały sprzęt. Kliknij wiersz, żeby go pobrać.” Tytuł dymka „Zacznij tutaj”, przycisk `Rozumiem`.

- [ ] **Step 1: Testy**
  - `pickSpotlight`: admin + desktop + explore + !building → `build`; każdy inny przypadek → `list`
  - `Spotlight renders ring around target rect and the tooltip`
  - `no target in DOM → renders nothing and clears spotlight`
  - `Rozumiem, Escape, click on target → close; click on target still reaches the target`
  - `window resize → re-measures position` (Review Focus 5); `target removed → closes`
  - `finishTutorial never switches view` (store `view` bez zmian)
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementacja: element `position: fixed` z ramką `--accent` 2 px i przyciemnieniem przez `box-shadow: 0 0 0 9999px rgb(14 14 14 / .45)`, `pointer-events: none` na przyciemnieniu tylko poza celem (kliknięcie w cel przechodzi); dymek pod celem lub nad, gdy brak miejsca; fokus na `Rozumiem`.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat(welcome): podświetlenie Zacznij tutaj`.

### Task 9: E2E i dokumentacja

**Files:**
- Create: `e2e/welcome.e2e.mjs`
- Modify: `package.json` (`"e2e:welcome"`), `e2e/auth.e2e.mjs` i `e2e/delete-account.e2e.mjs` (po onboardingu nowego konta: kliknij `Przejdź do magazynu`, jeśli okno jest widoczne), `docs/PROGRESS.md`, `docs/UTRZYMANIE.md` (komenda `npm run shots:tutorial`, kiedy odświeżać zrzuty; migracja 23 przy wdrożeniu)

- [ ] **Step 1: `welcome.e2e.mjs`** (wzorzec zakładania konta z `e2e/auth.e2e.mjs`, Mailpit):
  - nowe konto → `Utwórz` organizację → widać „Witaj w Gear Room” z nazwą organizacji → `Pokaż samouczek · 1 min` → 5 kart (admin) → `Zakończ` → podświetlenie na `Tryb budowy` → `Rozumiem`
  - przeładowanie → brak powitania
  - avatar → `Pomoc` → panel z grupą „Urządzanie magazynu” → `Uruchom` → karty → `Pomiń`
  - drugie konto dołącza kodem do tej organizacji → powitanie → `Przejdź do magazynu` → przeładowanie → brak powitania; Pomoc bez „Urządzanie magazynu”
  - telefon 390×844: powitanie mieści się bez przewijania poziomego
  - konto z seeda (Mateusz) po zalogowaniu nie widzi powitania
- [ ] **Step 2:** `npx supabase db reset && npm run e2e:welcome && npm run e2e:auth && npm run e2e:delete-account` → wszystkie PASS.
- [ ] **Step 3:** Pełna weryfikacja: `npx vitest run`, `npx tsc -b`, `npm run lint`, `npm run build`, `npm run db:test` → wszystko zielone.
- [ ] **Step 4:** Uzupełnij `docs/PROGRESS.md` i `docs/UTRZYMANIE.md`.
- [ ] **Step 5:** Commit `test(e2e): powitanie, samouczek i Pomoc; docs`.
