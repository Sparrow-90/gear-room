# P5: avatary i stanowisko — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 10 nowych avatarów z opisowymi podpisami i pole Stanowisko (wariant C: sam wpisujesz, podpowiedzi z zespołu).

**Architecture:** Zadanie 1 — siatki avatarów i makieta (bramka). Zadanie 2 — baza i domena (klucze avatarów, kolumna i RPC stanowiska, dane zespołu, tryb demo). Zadanie 3 — UI (profil z podpowiedziami, Zespół, dymek), zrzuty (bramka), E2E, dokumentacja.

**Tech Stack:** React 19, TS, zustand, Vitest + Testing Library, Supabase plpgsql + pgTAP, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-p5-avatary-stanowisko-design.md`

Ścieżki względem `gearroom/`, chyba że zaczynają się od `docs/`.

## Global Constraints
- Avatary: siatka 24×24 z `.`/`#` w `src/ui/avatars/presets90.json`; nowe klucze dopisane na końcu `AVATAR_KEYS` (istniejące `op90`, `sound90`, `dir90`, `prod90`, `edit90` bez zmian); 5 męskich + 5 żeńskich; podpisy opisowe (wygląd), po polsku, także dla istniejących.
- Stanowisko: opcjonalne, maks. 40 znaków liczone w code points, przycinanie białych znaków ASCII (jak imię / notatka), pusty → `null`; tylko własne.
- Podpowiedzi: unikalne niepuste stanowiska innych członków bieżącego zespołu, deduplikacja bez rozróżniania wielkości liter, posortowane.
- Domena (tryb demo) i SQL: te same zasady i kody błędów.
- Commit po zadaniu na `feat/p5-avatars-position`, stopka `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; bez push.
- `npm test && npm run lint && npm run build` (lint 0); przy bazie `npx supabase db reset && npm run db:test`. Supabase tylko przez `npm run db:start`; Docker: `export PATH=$HOME/.orbstack/bin:$PATH`.

## Review Focus
1. Istniejący wybór avatara zostaje po migracji (klucze bez zmian; pgTAP).
2. Stanowisko 40 vs 41 znaków z polskimi znakami/emoji (code points) — domena i SQL zgodne.
3. Członek nie zmieni stanowiska innej osoby (RLS/RPC).
4. Podpowiedzi nie przeciekają między zespołami (tylko bieżący workspace).
5. Puste / same spacje → brak stanowiska (null), wyświetlanie bez pustej linii.

---

### Task 1: 10 nowych avatarów i makieta (bramka)

**Files:**
- Modify: `src/ui/avatars/presets90.json`, `src/ui/avatars/presets.ts` (`AVATAR_KEYS`, `AVATAR_LABELS`), `src/ui/avatars/presets.test.ts`
- Create: `docs/mockups/2026-12-06-avatary-p5.html` (wzór: `docs/mockups/2026-12-02-avatary.html`; generowana z rzeczywistych siatek: 15 portretów dużo + rozmiary z aplikacji 24/32/48 px)

- [ ] **Step 1: Testy (FAIL):** 15 kluczy, unikalne; każda siatka 24 wiersze × 24 znaki tylko `.`/`#`; każda niepusta i różna od pozostałych; etykieta dla każdego klucza, żadna nie jest nazwą roli z dotychczasowych („Operator”, „Dźwiękowiec”, „Reżyser”, „Producentka”, „Montażystka”).
- [ ] **Step 2:** `npx vitest run src/ui/avatars` → FAIL.
- [ ] **Step 3:** Siatki i podpisy; makieta.
- [ ] **Step 4:** testy → PASS; `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Commit** `feat(avatars): ten new 90s avatars, descriptive labels; mockup`
- [ ] **Step 6: Bramka:** kontroler pokazuje makietę; dalej po akcepcie (poprawki rysunku wracają tu).

### Task 2: Baza i domena

**Files:**
- Create: `supabase/migrations/20261206000019_avatars_position.sql`, `supabase/tests/14_position.test.sql`
- Modify: dane zespołu/profilu (`src/data/mapRows.ts`, `src/data/loadWorkspace.ts`), typy profilu/członka, store / tryb demo (akcja ustawienia stanowiska, walidacja w domenie), testy

**Interfaces:**
- Produces: `profiles.position`; RPC `set_position(p_position text) returns jsonb` (jak `update_profile`); członek zespołu w danych aplikacji ma `position: string | null`; domenowa `normalizePosition(s): string | null` i `POSITION_MAX = 40`; akcja store `setPosition(position: string): Promise<…>` (online → RPC, demo → lokalnie).

- [ ] **Step 1: Testy (FAIL):** pgTAP — `set_position` ustawia własne, przycina, pusty → null, 41 znaków → błąd, 40 z polskimi znakami → ok; członek nie może zapisać `position` innej osoby; `avatar_key` nowe klucze ok, istniejące wybory zachowane, nieznany klucz odrzucony; vitest — `normalizePosition`, mapowanie `position`, demo `setPosition`.
- [ ] **Step 2:** FAIL. **Step 3:** migracja + kod. **Step 4:** `npx supabase db reset && npm run db:test` + `npm test && npm run lint && npm run build` → PASS.
- [ ] **Step 5: Commit** `feat(profile): position field and new avatar keys in the database`

### Task 3: UI, zrzuty, E2E, dokumentacja (bramka zrzutów)

**Files:**
- Modify: `src/ui/ProfileDialog.tsx` (pole „Stanowisko” + `<datalist>`), `src/ui/TeamView.tsx` / `src/ui/team/PersonCard.tsx` (stanowisko pod imieniem), `src/ui/TopBar.tsx` (dymek/`title` avatara z imieniem i stanowiskiem), `e2e/profile.e2e.mjs`, `docs/PROGRESS.md`, status spec
- Test: testy komponentów

- [ ] **Step 1: Testy (FAIL):** profil — pole z wartością, podpowiedzi z innych członków (bez duplikatów, bez własnego, tylko bieżący zespół), zapis wywołuje `setPosition`, licznik/limit 40; Zespół — stanowisko pod imieniem, brak pustej linii przy `null`; pasek — dymek z imieniem i stanowiskiem.
- [ ] **Step 2:** FAIL. **Step 3:** implementacja. **Step 4:** PASS + `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Zrzuty do akceptu** (scratchpad `p5/`): okno profilu z siatką 15 avatarów, polem Stanowisko i rozwiniętymi podpowiedziami; lista Zespół ze stanowiskami; dymek w pasku.
- [ ] **Step 6: E2E:** `e2e:profile` — ustawienie stanowiska, widoczne w Zespole u innej osoby, podpowiedź z zespołu; wybór nowego avatara. Komplet E2E na świeżej bazie.
- [ ] **Step 7: Dokumentacja:** `docs/PROGRESS.md` (P5 gotowe, następny P6), status spec.
- [ ] **Step 8: Commit** `feat(profile): position in profile, team and top bar; test(e2e); docs: P5 done`
