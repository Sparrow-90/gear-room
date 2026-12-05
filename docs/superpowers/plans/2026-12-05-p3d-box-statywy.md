# P3d: box na statywy i wyszarzanie w formularzu — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Podłogowy „Box” z 8 przegródkami (rodzaj miejsca `stand`), w którym stoją statywy foto/wideo (tylko tam, nowy pełnowymiarowy model) i oświetleniowe; formularz sprzętu wyszarza niepasujące kategorie i miejsca.

**Architecture:** Jak P3c. Zadanie 1 — domena, dane demo, formularz (wyszarzanie). Zadanie 2 — modele 3D i bryła boxa, galeria, zrzuty do akceptu (bramka). Zadanie 3 — migracja, seed bazy, pgTAP, E2E, dokumentacja.

**Tech Stack:** React 19, TS, zustand, R3F + drei (modele proceduralne), Vitest + Testing Library, Supabase plpgsql + pgTAP, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-p3d-box-statywy-design.md`

Ścieżki względem `gearroom/`, chyba że zaczynają się od `docs/`.

## Global Constraints
- Typ mebla `stand_box`, etykieta `Box`, podłogowy (`wallMounted: false`), footprint `width: 1.0, depth: 0.5`, `height: 0.8`, `levels: 2`, `slotsPerLevel: 4`, `mount: 'stand'`; poziom 1 = przedni (niski) rząd, poziom 2 = tylny (wyższy) rząd; rzędy przesunięte w głąb mebla nowym opcjonalnym polem `FixtureTypeSpec.levelZ?: number[]` (lokalne z środka rzędu, + do przodu), uwzględnionym w `slotPosition` z obrotem.
- `Mount = 'shelf' | 'hook' | 'peg' | 'stand'`. `CATEGORY_MOUNTS.tripod = ['stand']`, `CATEGORY_MOUNTS.light_stand = ['hook', 'stand']`, reszta bez zmian. SQL `category_mounts` daje tę samą mapę.
- Statyw w boxie: początek modelu na dnie przegródki, model rośnie w górę; statyw foto/wideo ok. 0,85 m wysokości; żaden model nie przenika ścianek ani sąsiednich statywów (szer. ≤ 0,24 m — przegródka 0,25 m, gł. ≤ 0,24 m).
- Podpowiedź „brak miejsca” dla kategorii bez `shelf`: wieszak dla `['hook']`, box dla kategorii z `'stand'` — tekst „Brak wolnego miejsca dla tej kategorii. Dodaj box w trybie budowy.” dla `tripod` i `light_stand` (light_stand: box też przyjmuje).
- Wyszarzone = `<option disabled>`; nie da się zapisać wyszarzonej kombinacji.
- Kolory tylko z `MAT` / `COLORS`; bez nowych zależności i GLB.
- Commit po zadaniu na `feat/p3d-tripod`, stopka `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; bez push.
- Po zadaniu: `npm test && npm run lint && npm run build` (lint 0 ostrzeżeń); przy bazie także `npx supabase db reset && npm run db:test`. Supabase tylko przez `npm run db:start`; Docker: `export PATH=$HOME/.orbstack/bin:$PATH`.

## Review Focus
1. **Statyw poza boxem w danych demo:** po zmianie reguły żaden statyw w seedzie demo nie leży na półce (test na seedzie: każdy asset `slotAccepts` swój `homeSlotId`).
2. **Formularz:** zmiana kategorii, gdy wybrane miejsce przestaje pasować → wybór przechodzi na pierwsze pasujące (albo komunikat „brak miejsca”); edycja istniejącego sprzętu nie pozwala wybrać wyszarzonej kategorii dla jego miejsca.
3. **Box obrócony o 90°:** sloty przedniego i tylnego rzędu przesuwają się z obrotem (test `slotPosition`).
4. **Statyw oświetleniowy:** dalej wisi na wieszaku (model wiszący), w boxie stoi (model odwrócony) — `boundsFor`/`hangsDown` per rodzaj miejsca.
5. **Wieszak i tablica bez regresji** (istniejące testy bez zmian wartości).

---

### Task 1: Domena, dane demo, wyszarzanie w formularzu

**Files:**
- Modify: `src/domain/types.ts`, `src/domain/fixtureTypes.ts` (`levelZ`, `stand_box`), `src/domain/mounts.ts`, `src/domain/seed.ts` (box + statywy w nim), `src/scene/layout.ts` (`slotPosition` z `levelZ`), `src/ui/AssetFormDialog.tsx`, `src/ui/BuildToolbar.tsx` (+ `stand_box`), miejsca z wyczerpującymi `Record<FixtureType|Mount,…>` (tymczasowe placeholdery w scenie: prosta bryła boxa, `MODELS_BY_NAME.stand = {}`), testy
- Test: `src/domain/mounts.test.ts`, `src/domain/seed.test.ts` (lub istniejący), `src/scene/layout.test.ts`, `src/ui/AssetFormDialog.test.tsx`

**Interfaces:**
- Produces: `FixtureTypeSpec.levelZ?: number[]`; `FIXTURE_TYPES.stand_box`; `Mount` z `'stand'`.

- [ ] **Step 1: Testy (FAIL):**
  - `slotAccepts`: statyw w boxie → true, na regale/wieszaku/tablicy → false; statyw oświetleniowy w boxie i na wieszaku → true; kamera w boxie → false.
  - Seed demo: każdy asset przyjmowany przez swój `homeSlotId`; jest co najmniej jeden `stand_box` i statyw w nim.
  - `slotPosition` boxa: rząd 1 i 2 w różnej lokalnej z, x co 0,25 m; przy `rotation: 90` przesunięcie obraca się razem z meblem.
  - Formularz otwarty z przegródki boxa: opcje kategorii inne niż `Statyw` i `Statyw oświetleniowy` mają `disabled`; domyślnie wybrany `Statyw`.
  - Formularz ogólny z kategorią `Statyw`: opcje półek są `disabled`, przegródki boxa aktywne i wybrana pierwsza; zmiana na `Kamera` → przegródki boxa `disabled`, wybór przechodzi na pierwszą półkę.
  - Brak wolnej przegródki dla statywu → tekst z „Dodaj box w trybie budowy.”
- [ ] **Step 2:** `npx vitest run src/domain src/scene/layout src/ui/AssetFormDialog` → FAIL.
- [ ] **Step 3: Implementacja** według Global Constraints.
- [ ] **Step 4:** testy → PASS; `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Commit** `feat(domain): stand box fixture, stand mount, greyed-out form options`

### Task 2: Modele 3D i bryła boxa (z akceptem wyglądu)

**Files:**
- Modify: `src/scene/models/TripodModel.tsx` (model stojący pełnowymiarowy, usunięcie leżącego), `src/scene/models/LightStandModel.tsx` (wersja stojąca lub reużycie z obrotem), `src/scene/models/index.ts` (`MODELS_BY_NAME.stand = { tripod, light_stand }`), `src/scene/layout.ts` (wymiary per rodzaj miejsca dla `stand`), `src/scene/FixtureBodies.tsx` (`StandBoxBody`), `src/scene/Fixture3D.tsx` (etykieta nad tylną ścianką), `src/gallery/Gallery.tsx`
- Test: `src/scene/models/index.test.ts`, `src/scene/layout.test.ts`

**Interfaces:**
- Consumes: Task 1 `FIXTURE_TYPES.stand_box`, `levelZ`, `'stand'`.
- Produces: `boundsFor('tripod','stand')`, `boundsFor('light_stand','stand')`; `hangsDown(*, 'stand') === false`.

- [ ] **Step 1: Testy (FAIL):** modele `stand` istnieją dla `tripod` i `light_stand`; `hangsDown('light_stand','stand') === false`, `hangsDown('light_stand','hook') === true`; wymiary stojące w limitach przegródki (szer./gł. ≤ 0,24), wysokość statywu foto/wideo 0,8–0,9; statywy tylnego rzędu nie kolidują z przednim (rzędy oddzielone).
- [ ] **Step 2:** `npx vitest run src/scene` → FAIL.
- [ ] **Step 3: Implementacja** (wzór: `LightStandModel`, `PegboardBody`; biała skrzynia, schodkowe ścianki, przegródki, 4 kółka).
- [ ] **Step 4:** testy → PASS; `npm test && npm run lint && npm run build`; galeria bez flag przekroczenia.
- [ ] **Step 5: Zrzuty do akceptu** (scratchpad, tryb demo): galeria — statyw stojący, statyw oświetleniowy stojący; scena — box z 8 statywami (oba rzędy, mieszane foto i oświetleniowe), zbliżenie z zaznaczonym statywem i dymkiem, box obrócony o 90°; formularz „Dodaj sprzęt” z przegródki boxa (wyszarzone kategorie) i ogólny z kategorią „Statyw” (wyszarzone półki).
- [ ] **Step 6: Commit** `feat(scene): stand box body, full-size standing tripod, standing light stand`
- [ ] **Step 7: Bramka:** kontroler pokazuje zrzuty użytkownikowi; Task 3 po akcepcie.

### Task 3: Baza, E2E i dokumentacja

**Files:**
- Create: `supabase/migrations/20261205000018_stand_box.sql`, `supabase/tests/13_stand_box.test.sql`, `e2e/standbox.e2e.mjs`
- Modify: `supabase/seed.sql` (box + statyw `GR-0002` w nim), `package.json` (`e2e:standbox`), istniejące E2E i pgTAP zależne od statywu na `A-1-2` lub od listy `fixture_types`, `docs/PROGRESS.md`, spec P3d (status)

**Interfaces:**
- Produces: `fixture_types.mount` dopuszcza `'stand'`, wiersz `('stand_box', 1.0, 0.5, 0.8, 2, 4, 'stand')`; `fixtures_type_check` + `stand_box`; `category_mounts` zgodne z `CATEGORY_MOUNTS`; RPC odtworzone z `20261205000017_pegboard.sql` tylko jeśli muszą się zmienić (sprawdź: `save_layout` nie ma reguły ściennej dla boxa).

- [ ] **Step 1: pgTAP (FAIL):** statyw w przegródce → ok; statyw na regale/wieszaku/tablicy → `SLOT_MOUNT_MISMATCH` (create, update, return); statyw oświetleniowy w boxie i na wieszaku → ok; kamera w boxie → `SLOT_MOUNT_MISMATCH`; box zapisuje się w dowolnym miejscu pokoju (bez `NOT_ON_WALL`); seed: statyw w boxie.
- [ ] **Step 2:** `npx supabase db reset && npm run db:test` → FAIL.
- [ ] **Step 3: Migracja i seed.**
- [ ] **Step 4:** `npx supabase db reset && npm run db:test` → PASS.
- [ ] **Step 5: E2E `e2e:standbox`:** admin dodaje box w trybie budowy i zapisuje; formularz z kategorią „Statyw”: przegródki boxa aktywne, półki wyszarzone (`disabled`); formularz z przegródki boxa: „Kamera” wyszarzona; dodaje statyw; członek pobiera i zwraca statyw. Istniejące E2E zależne od statywu na półce dostosowane. Komplet E2E, każdy na świeżym `db reset` (`auth`, `data`, `team`, `profile`, `realtime`, `notes`, `hanger`, `pegboard`, `standbox`).
- [ ] **Step 6: Dokumentacja:** `docs/PROGRESS.md` (P3d gotowe, P3 zamknięte, następny P4), status spec.
- [ ] **Step 7: Commit** `feat(db): stand box fixture and stand mount; test(e2e): stand box; docs: P3d done`
