# Biblioteka mebli jako kafelki — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kafelki z miniaturami mebli na dole sceny zamiast przycisków w pasku trybu budowy.
**Architecture:** Skrypt Playwright renderuje każdy typ mebla na stronie pomocniczej (jak `?gallery`) i zapisuje PNG do `public/fixtures/`; nowy komponent kafelków w nakładce sceny; `BuildToolbar` traci przyciski.
**Tech Stack:** React 19, R3F, Vitest + Testing Library, Playwright (skrypt).
**Spec:** `docs/superpowers/specs/2026-12-06-biblioteka-kafelki-design.md`

## Global Constraints
- 7 typów w kolejności: shelf, cabinet, table, case, hanger, pegboard, stand_box; podpis = `FIXTURE_TYPES[t].label`; `aria-label` „Dodaj <label małą literą>”; grupa `role="group"` „Dodaj moduł”.
- Miniatura ≈ 72×72 px na ekranie, PNG z przezroczystym tłem, ok. 2× (144 px), kolory i kąt jak w scenie.
- Kafelki tylko w trybie budowy i nie na telefonie.
- Bez nowych zależności; commit na `feat/build-library-tiles` ze stopką `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; bez push.
- `npm test && npm run lint && npm run build` (lint 0).

## Review Focus
1. Kafelki nie zasłaniają przycisków kamery ani sceny pod spodem bardziej niż trzeba; przy węższym oknie przewijają się poziomo, nie łamią układu.
2. Klik działa jak dawny przycisk (pierwsze wolne miejsce, komunikat przy braku miejsca).
3. Dostępność: przyciski z nazwą, focus widoczny, obraz `alt=""`.
4. E2E używające przycisków „Regał”/„Wieszak”/„Tablica”/„Box” w pasku nadal przechodzą (zaktualizowane selektory).

---

### Task 1: Miniatury, kafelki, zrzuty (bramka)
**Files:** Create `scripts/thumbs.mjs` (lub podobnie) + `npm run thumbs`, strona pomocnicza renderująca jeden mebel (np. `?thumb=<type>`, wzór `src/gallery/`), `public/fixtures/*.png`, komponent kafelków (np. `src/ui/BuildLibrary.tsx` + CSS); Modify `src/ui/BuildToolbar.tsx` (bez przycisków), miejsce montażu nakładki (obok `SceneControls`), e2e korzystające z przycisków mebli, `docs/PROGRESS.md`.
- [ ] **Step 1: Testy (FAIL):** w trybie budowy (desktop) grupa „Dodaj moduł” ma 7 przycisków w kolejności z obrazkami `src` `/fixtures/<type>.png` i podpisami; klik „Dodaj regał” dodaje regał; brak miejsca → komunikat w pasku; poza trybem budowy i na telefonie brak kafelków; pasek nie ma już przycisków mebli.
- [ ] **Step 2:** FAIL. **Step 3:** implementacja + `npm run thumbs` (dev server już działa na 5173). **Step 4:** PASS, `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Zrzuty** (scratchpad `tiles/`): tryb budowy z kafelkami, hover/focus kafelka, stan „brak miejsca”, węższe okno (np. 1024 px).
- [ ] **Step 6:** E2E: zaktualizowane selektory; pełny zestaw na świeżej bazie.
- [ ] **Step 7: Commit** `feat(build): fixture library as picture tiles below the scene`
