# Etap 3e — profil i avatar z lat 90. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** W oknie „Profil” użytkownik zmienia imię i wybiera jeden z pięciu pikselowych avatarów „ekipa z lat 90.” albo zostaje przy inicjałach. Wybrany avatar widać wszędzie, gdzie dziś są inicjały.

**Architecture:**
- **Baza:** `profiles.avatar_key` (lista dozwolonych wartości), zmieniane przez RPC `security definer`.
- **Grafika:** siatki pikseli 24×24 jako dane w repo (`gearroom/src/ui/avatars/presets90.json`). `Avatar` rysuje SVG z prostokątów na tle koloru osoby.
- **Bez zdjęć:** nie ma wgrywania plików ani Storage. Wcześniejszy commit z bucketem został wycofany (revert `5e9afc5`).

**Tech Stack:** PostgreSQL (migracja, pgTAP), React 19 + TS, Zustand 5, supabase-js 2.x, Vitest + RTL, Playwright E2E.

**Spec:** decyzje użytkownika z 2026-12-02:
- zestaw „ekipa z lat 90.” z makiety https://claude.ai/artifact/8fJd6St7cSZrbRjby23Wei (sekcja „Wariant: ekipa z lat 90.”);
- avatary **zamiast** zdjęć;
- ta sama postać może być u wielu osób.

Część „ustawienia profilu (imię)” z `docs/superpowers/specs/2026-12-01-etap3-supabase-design.md`.

## Global Constraints
- **Środowisko:** `gearroom/`, gałąź `feat/stage3e-avatar`. Supabase tylko przez `npm run db:start`, nigdy stop/start. Dev server 5173 działa. Nie przełączaj gałęzi i nie pushuj. Nowe migracje tylko jako nowe pliki (następny numer: `20261202000010_…`).
- **Klucze avatarów i podpisy** (dokładnie, w tej kolejności):

  | klucz | podpis |
  |---|---|
  | `op90` | `Operator` |
  | `sound90` | `Dźwiękowiec` |
  | `dir90` | `Reżyser` |
  | `prod90` | `Producentka` |
  | `edit90` | `Montażystka` |

  `null` oznacza inicjały.
- **Grafika:**
  - siatki 24×24 z `gearroom/src/ui/avatars/presets90.json` (`'#'` = tusz `--ink`);
  - SVG `viewBox="0 0 24 24"`, `shape-rendering="crispEdges"`, jeden `<path>` zamiast setek `<rect>` (wydajność listy);
  - tło kafla to ten sam kolor osoby co dla inicjałów (`--avatar-N` z hasha id);
  - `aria-hidden`, bo imię jest obok;
  - rozmiary jak dziś (24/32/48).
- **Baza:**
  - kolumna `profiles.avatar_key text null` z `check (avatar_key in ('op90','sound90','dir90','prod90','edit90'))`;
  - RPC `set_avatar(p_key text) → {ok}`: klucz spoza listy daje `INVALID_INPUT`, a `null` czyści;
  - RPC `update_profile(p_display_name text) → {ok}`: trim, 1–60 znaków, inaczej `EMPTY_NAME` lub `INVALID_INPUT`;
  - obie zmieniają tylko profil `auth.uid()`, są `security definer` z `search_path=''`, z revoke od public/anon i grant dla authenticated.
- **Teksty okna profilu (dokładnie):**
  - przycisk otwierający: imię i avatar w górnym pasku, `aria-label="Profil"`;
  - tytuł `PROFIL`;
  - pole `Imię`, przycisk `Zapisz`;
  - sekcja `AVATAR`: 5 kafli z podpisami z tabeli i kafel `Inicjały`; wybrany ma obramowanie `--accent` i `aria-pressed="true"`; wybór zapisuje się od razu;
  - komunikaty (`role="status"`): `Zapisano.` i `Avatar zmieniony.`;
  - błędy: `EMPTY_NAME` → `Podaj imię.`; `INVALID_INPUT` przy imieniu → `Imię może mieć najwyżej 60 znaków.`; sieć → istniejący tekst NETWORK.
- **Tryb demo:** przycisk profilu nieaktywny, a demo pokazuje inicjały jak dziś.

## Review Focus
1. **Klucz spoza listy wysłany ręcznie do RPC** (np. `'../x'`): `INVALID_INPUT`, a check constraint też chroni. Testy w Task 1.
2. **Zmiana avatara przez inną osobę:** RPC zmienia tylko własny profil, nie ma parametru id. Test w Task 1.
3. **Zespół z 30 osobami:** avatar jako jeden `<path>`, bez setek węzłów. Test w Task 2 (liczba elementów w SVG).
4. **Szybkie klikanie kafli:** ostatni wybór wygrywa, bez migania (zapis z `operationId` albo kolejkowanie, przycisk zablokowany w trakcie). Test w Task 3.

---

### Task 1: Baza — avatar_key i RPC profilu

**Files:** Create `gearroom/supabase/migrations/20261202000010_profile_avatar.sql`, `gearroom/supabase/tests/07_profile.test.sql`

- [ ] **Step 1: Testy pgTAP** (konwencja `_helpers.sql`):
  - Mateusz: `set_avatar('op90')` daje ok, a `profiles.avatar_key` = `op90`;
  - `set_avatar('x')` daje `INVALID_INPUT`, a `set_avatar(null)` czyści;
  - bezpośredni `update profiles` jako authenticated jest zablokowany;
  - Piotrek widzi `avatar_key` Mateusza, a Ania nie (istniejący RLS profili);
  - `update_profile('  ')` daje `EMPTY_NAME`, 61 znaków `INVALID_INPUT`, a `'Mateusz W.'` ok i trim;
  - anon nie ma execute;
  - wstawienie złego klucza jako postgres łamie check.
- [ ] **Step 2:** `npx supabase db reset && npx supabase test db`. Oczekiwane: FAIL.
- [ ] **Step 3:** Migracja.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` (PASS) oraz `npm test`.
- [ ] **Step 5:** Commit `feat(db): profile avatar key and profile RPCs`.

### Task 2: Avatary pikselowe w komponencie i danych

**Files:**
- Create: `gearroom/src/ui/avatars/presets.ts` (klucze, podpisy, `pathFor(key)` budujący jeden `d` dla `<path>` z siatki, z pamięcią podręczną)
- Modify: `types.ts` (`User.avatarKey?`), `mapRows.ts` i `loadWorkspace.ts` (`profiles(display_name, email, avatar_key)`), `Avatar.tsx` (prop `avatarKey?`; gdy jest, rysuje piksele na tle koloru osoby), wszystkie miejsca użycia `Avatar` przekazują `avatarKey`
- Test: `presets.test.ts`, `Avatar.test.tsx`, `mapRows.test.ts`

- [ ] **Step 1: Testy:**
  - każdy klucz ma siatkę 24×24 i podpis z tabeli;
  - `pathFor` daje niepusty `d`, a SVG ma dokładnie 1 `path` (Review Focus 3);
  - nieznany klucz wraca do inicjałów;
  - mapowanie `avatar_key` → `avatarKey`.
- [ ] **Step 2–4:** FAIL → implementacja → `npm test && npm run build && npm run lint` PASS.
- [ ] **Step 5:** Commit `feat(avatar): 90s pixel crew avatars`.

### Task 3: Okno profilu

**Files:**
- Create: `gearroom/src/ui/ProfileDialog.tsx` (+ `.css`)
- Modify: `TopBar.tsx` (przycisk `Profil` w trybie online), `useGearStore.ts` (akcje `updateProfile(name)` i `setAvatar(key | null)` → RPC i przeładowanie workspace)
- Test: `ProfileDialog.test.tsx`, testy store

- [ ] **Step 1: Testy:**
  - otwarcie z górnego paska daje fokus na polu `Imię`;
  - `Zapisz` daje `Zapisano.`, a błędy dają teksty z Global Constraints;
  - siatka 6 kafli z `aria-pressed` na wybranym;
  - klik daje `set_avatar` i `Avatar zmieniony.`;
  - `Inicjały` daje `set_avatar(null)`;
  - szybkie klikanie: ostatni wybór wygrywa (Review Focus 4);
  - Escape zamyka i oddaje fokus;
  - w demo przycisk jest nieaktywny.
- [ ] **Step 2–4:** FAIL → implementacja (wzorzec `useModalDialog`) → PASS.
- [ ] **Step 5:** Commit `feat(profile): profile dialog with name and 90s avatar picker`.

### Task 4: E2E i dokumentacja

**Files:** Create `gearroom/e2e/profile.e2e.mjs`; Modify `gearroom/package.json` (`e2e:profile`), `docs/PROGRESS.md`

- [ ] **Step 1:** Skrypt (wzorzec `team.e2e.mjs`, bez whitelisty błędów konsoli, sprawdzenie seeda). Scenariusze:
  1. Mateusz zmienia imię na „Mateusz W.”, dostaje `Zapisano.` i widzi nowe imię w pasku. Na końcu przywraca „Mateusz”.
  2. Mateusz wybiera `Reżyser`: pasek pokazuje SVG avatara (`path`), a nie inicjały.
  3. Piotrek w `ZESPÓŁ` widzi avatar Mateusza (SVG).
  4. Ania przez supabase-js: `rpc('set_avatar',{p_key:'../x'})` daje `INVALID_INPUT`, a jej `select` profilu Mateusza zwraca 0 wierszy.
  5. Mateusz wybiera `Inicjały` i inicjały wracają.
  6. Telefon 375: okno profilu bez poziomego przewijania.
- [ ] **Step 2:** `db reset` + `e2e:profile` (6/6), potem `db reset` przed każdym z `e2e:team`, `e2e:data`, `e2e:auth` i `npx supabase test db` (wszystko PASS). Na końcu baza zresetowana.
- [ ] **Step 3:** Zrzuty: okno profilu oraz pasek i zespół z avatarami (1440 i 375) w `/private/tmp/claude-502/-Users-mateusz-wrobel-Documents-GitHub-Sparrow-90-Gear-room/0d165406-74b5-4790-9c23-d178433c24c0/scratchpad/profile/`.
- [ ] **Step 4:** `docs/PROGRESS.md`, sekcja „Etap 3e — profil i avatar z lat 90.”: co działa i decyzja, że avatary są zamiast zdjęć. Podsumowanie etapu 3 i następny krok: przenosiny do chmury (Supabase + Resend + domena) albo etap 4 (Realtime, QR) według decyzji użytkownika.
- [ ] **Step 5:** `npm test && npm run build && npm run lint`. Commit `test(profile): e2e for profile and avatars; docs`.
