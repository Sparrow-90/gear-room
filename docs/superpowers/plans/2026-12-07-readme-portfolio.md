# README pod portfolio i testy kursowe — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polskie README z instrukcją testu, zrzutami i krótkim GIF-em; część techniczna w `docs/UTRZYMANIE.md`.

**Architecture:** Zrzuty i klatki GIF-a robi skrypt Playwright w trybie demo (bez Supabase, fikcyjne dane), zapisywany w repo, żeby dało się je odświeżyć. GIF składany z klatek PNG w Pythonie (Pillow w venv w scratchpadzie — nie zależność projektu).

**Tech Stack:** playwright-core (już w devDependencies), Vite dev server, Pillow (tymczasowo), Markdown GitHuba.

**Spec:** `docs/superpowers/specs/2026-12-07-readme-portfolio-design.md`

## Global Constraints
- Język: polski. Bez nazwy kursu i danych autora.
- Zrzuty tylko z trybu demo (`VITE_SUPABASE_URL=` puste), viewport 1400×800, PNG w `docs/screenshots/`.
- GIF ≤ 5 MB, ~6 s, obrót widoku pokoju.
- Link do aplikacji: https://gear-room-bice.vercel.app. Zgłoszenia: GitHub Issues.
- Brak sekretów i danych osobowych w nowych plikach.

## Review Focus
- Obrazki z polskimi znakami/spacjami w nazwach psują linki na GitHubie → nazwy plików tylko `[a-z0-9-]`.
- Zrzut z niewczytaną sceną (pusty canvas, WebGL w headless) → skrypt czeka na canvas + 1,5 s; przegląd każdego PNG wzrokowo.
- Instrukcja testu niezgodna z UI (nazwy przycisków) → nazwy przycisków brane z kodu (`Tryb budowy`, `Zapisz układ`, `Pobierz`, `Zespół`).
- Martwe linki względne (`docs/UTRZYMANIE.md`, obrazki) → sprawdzenie istnienia plików i podgląd przez `gh api markdown`.
- Tester nie dostaje maila → w kroku 1 uwaga o spamie i odczekaniu 60 s między mailami.

---

### Task 1: Skrypt zrzutów i GIF

**Files:**
- Create: `gearroom/scripts/readme-shots.mjs`
- Modify: `gearroom/package.json` (skrypt `"shots:readme": "node scripts/readme-shots.mjs"`)
- Create (wynik): `docs/screenshots/{hero,lista,tryb-budowy,aktywnosc,karta-sprzetu}.png`, `docs/screenshots/obrot.gif`

- [ ] **Step 1:** Skrypt: łączy się z `APP_URL` (domyślnie `http://localhost:5199`), przełącza demo na admina (select z opcją „admin”), robi zrzuty: `hero` (Explore), `karta-sprzetu` (klik w sprzęt, karta po prawej), `lista` (zakładka LISTA), `aktywnosc` (AKTYWNOŚĆ), `tryb-budowy` (Tryb budowy). Klatki obrotu: 4× „Obróć widok w prawo” z klatkami co ~80 ms do katalogu tymczasowego (`FRAMES_DIR`).
- [ ] **Step 2:** Uruchom: `VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= npx vite --port 5199` + `npm run shots:readme`. Oczekiwane: 5 PNG w `docs/screenshots/`.
- [ ] **Step 3:** Złóż GIF z klatek (Pillow, skala 900 px, paleta adaptacyjna); sprawdź rozmiar < 5 MB.
- [ ] **Step 4:** Obejrzyj każdy PNG i GIF (brak pustej sceny, brak danych osobowych).
- [ ] **Step 5:** Commit.

### Task 2: UTRZYMANIE.md + nowe README

**Files:**
- Create: `docs/UTRZYMANIE.md` (treść obecnego `README.md` od „Praca lokalna” do końca, nagłówek dopasowany)
- Modify: `README.md` (nowa treść wg struktury ze specu)

- [ ] **Step 1:** Przenieś część techniczną do `docs/UTRZYMANIE.md`.
- [ ] **Step 2:** Napisz README: nagłówek (GIF/hero + link) → Co potrafi (tabela 2×2 zrzutów z podpisami) → Jak przetestować (5 kroków + checklista + Issues) → Jak to działa (diagram mermaid przeglądarka → Vercel → Supabase; bezpieczeństwo w 4 punktach) → Technologie → Jak powstawał → Dla deweloperów (link).
- [ ] **Step 3:** Weryfikacja: każdy obrazek i link względny istnieje (`grep -oE '\]\(([^)]+)\)' README.md`), podgląd HTML przez `gh api markdown -f text=@README.md -f mode=gfm` bez błędów, skan na e-maile/klucze.
- [ ] **Step 4:** Commit.
