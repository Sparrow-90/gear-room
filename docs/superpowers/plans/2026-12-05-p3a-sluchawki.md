# P3a: słuchawki — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nowa kategoria sprzętu „Słuchawki” z własnym modelem 3D, obsługiwana w aplikacji i w bazie.

**Architecture:** Kategoria jest wyliczana na sztywno w kilku miejscach (typy, lista kategorii, wymiary i modele 3D, ograniczenie w bazie i listy w RPC katalogu). Zadanie 1 robi model i frontend i kończy się zrzutami do akceptu użytkownika. Zadanie 2 rozszerza bazę i dokłada E2E.

**Tech Stack:** React Three Fiber (modele proceduralne z `src/scene/models/parts.ts`), TS, Vitest, Supabase plpgsql + pgTAP, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-p3a-sluchawki-design.md`

Ścieżki względem `gearroom/`, chyba że zaczynają się od `docs/`.

## Global Constraints
- Wartość kategorii: `headphones`; etykieta: `Słuchawki`; pozycja w `CATEGORIES`: zaraz po `wireless`.
- Model mieści się w najciaśniejszym slocie: szafa, 0,47 m szerokości, 0,42 m prześwitu; wymiary w `MODEL_BOUNDS` liczone jak dla innych modeli (opis nad `MODEL_BOUNDS` w `src/scene/layout.ts`); galeria `?gallery` nie może zgłaszać przekroczenia.
- Wygląd: studyjne słuchawki zamknięte, nauszne (styl Sony MDR-7506): pałąk, dwie muszle z poduszkami, zwinięty kabel; leżą płasko; materiały i kolory wyłącznie z `MAT` / palety w `parts.ts` (bez nowych kolorów spoza palety).
- Bez nowych zależności i plików GLB.
- Commit po zadaniu na `feat/p3-gear-furniture`, stopka `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; bez push.
- Po zadaniu: `npm test && npm run lint && npm run build` (lint 0 ostrzeżeń); przy bazie także `npx supabase db reset && npm run db:test`. Supabase tylko przez `npm run db:start`; Docker: `export PATH=$HOME/.orbstack/bin:$PATH`.

## Review Focus
1. **Istniejące dane:** migracja nie może unieważnić ani zmienić sprzętu z dotychczasowymi kategoriami (pgTAP: istniejący sprzęt bez zmian, `update_asset` na starej kategorii działa).
2. **Kolejność grup na LIŚCIE:** „Słuchawki” po „Mikroport”, a pusta grupa ukryta (test `groupByCategory` / `ListView`).
3. **Tryb demo i serwer zgodne:** demo `createAsset` przyjmuje `headphones` (używa `CATEGORIES`), serwer też.
4. **Cień, zaznaczenie i dymek** działają dla nowego modelu jak dla innych (wymiary w `MODEL_BOUNDS` sterują obrysem i dymkiem).

---

### Task 1: Model 3D i kategoria w aplikacji (z akceptem wyglądu)

**Files:**
- Create: `src/scene/models/HeadphonesModel.tsx`
- Modify: `src/domain/types.ts` (`Category`), `src/domain/categories.ts`, `src/scene/layout.ts` (`MODEL_BOUNDS.headphones`), `src/scene/models/index.ts` (`MODELS.headphones`)
- Test: istniejące testy kategorii / layoutu / galerii (dopisz przypadki), np. `src/domain/groupByCategory.test.ts`, testy `layout`

**Interfaces:**
- Produces: `Category` zawiera `'headphones'`; `CATEGORIES[4] = { value: 'headphones', label: 'Słuchawki' }`; `HeadphonesModel(): JSX` z początkiem układu na dole, na środku slotu.

- [ ] **Step 1: Testy:** `categoryLabel('headphones') === 'Słuchawki'`; indeks w `CATEGORIES` = indeks `wireless` + 1; `MODEL_BOUNDS.headphones` w granicach slotu szafy (szer. i gł. ≤ 0,47, wys. ≤ 0,42); `MODELS` ma wpis dla każdej kategorii z `CATEGORIES`.
- [ ] **Step 2:** odpowiednie `npx vitest run …` → FAIL.
- [ ] **Step 3: Implementacja** modelu (wzoruj się na `MicModel.tsx` / `LensModel.tsx`: `lathe`, `MAT`, `<Ed />` dla obrysu) i wpisów kategorii.
- [ ] **Step 4:** testy → PASS; `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Zrzuty do akceptu:** `npm run dev`, strona `?gallery` (wiersz słuchawek z wymiarami, bez flagi przekroczenia) oraz scena z modelem na półce regału. Do scratchpada; wymiary zmierzone przez galerię zapisz w raporcie.
- [ ] **Step 6: Commit** `feat(gear): headphones category and procedural model`
- [ ] **Step 7: Bramka:** kontroler pokazuje zrzuty użytkownikowi; dalsze zadania dopiero po akcepcie (poprawki wyglądu wracają do tego zadania).

### Task 2: Baza, E2E i dokumentacja

**Files:**
- Create: `supabase/migrations/20261205000015_headphones.sql`, `supabase/tests/10_headphones.test.sql`
- Modify: e2e (`e2e/data.e2e.mjs` — nowy scenariusz, albo nowy plik, jeśli czytelniej), `docs/PROGRESS.md`, spec P3a (status)

**Interfaces:**
- Produces: ograniczenie `assets.category` z `'headphones'`; `create_asset` i `update_asset` odtworzone z najnowszej definicji w migracjach (sprawdź, czy późniejsze migracje ich nie zmieniały) z listą rozszerzoną o `'headphones'`; uprawnienia (`revoke` / `grant`) bez zmian.

- [ ] **Step 1: pgTAP:** admin tworzy sprzęt `headphones` → ok; zmiana kategorii istniejącego sprzętu na `headphones` → ok; nieznana kategoria → dotychczasowy kod błędu; istniejący sprzęt z seeda nietknięty.
- [ ] **Step 2:** `npx supabase db reset && npm run db:test` → nowe FAIL.
- [ ] **Step 3: Migracja.**
- [ ] **Step 4:** `npx supabase db reset && npm run db:test` → wszystkie PASS.
- [ ] **Step 5: E2E:** admin dodaje „Sony MDR-7506” z kategorią „Słuchawki” → widoczny w grupie „Słuchawki” na LIŚCIE; po odświeżeniu nadal tam jest. Komplet E2E na świeżej bazie (`auth`, `data`, `team`, `profile`, `realtime`, `notes`).
- [ ] **Step 6: Dokumentacja:** `docs/PROGRESS.md` (P3a gotowe, następny P3b), status spec P3a.
- [ ] **Step 7: Commit** `feat(db): headphones category; test(e2e): add headphones; docs: P3a done`
