# P4: mebel frontem do pokoju — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Po upuszczeniu przeciąganego mebla podłogowego, który dotyka ściany, mebel staje tyłem do tej ściany i dalej do niej przylega.

**Architecture:** Czysta funkcja domenowa liczy nową pozycję i obrót z pozycji po przyciągnięciu do siatki; store wywołuje ją w gałęzi mebli podłogowych `moveDraftFixture`. Jedno zadanie z bramką zrzutów, potem dokumentacja.

**Tech Stack:** TS, zustand, Vitest; Playwright tylko do zrzutów i regresji E2E.

**Spec:** `docs/superpowers/specs/2026-12-05-p4-front-do-pokoju-design.md`

Ścieżki względem `gearroom/`, chyba że zaczynają się od `docs/`.

## Global Constraints
- Obrót: `0` tył → tylna ściana (z = −ROOM.depth/2), `90` → lewa (x = −ROOM.width/2), `180` → przednia (z = +ROOM.depth/2), `270` → prawa (x = +ROOM.width/2).
- Dotyk ściany: krawędź footprintu na ścianie, tolerancja 1e-6. Mebel nie dotyka ściany → wynik identyczny z dzisiejszym (`snapCenter`).
- Narożnik: już tyłem do jednej z dotykanych ścian → bez zmian; inaczej ściana wzdłuż dłuższego boku; remis → kolejność tylna, lewa, prawa, przednia.
- Wynik zawsze w pokoju, krawędzie na siatce 0,5 m, tył równo na ścianie.
- Tylko meble z `wallMounted: false`; wieszak/tablica, dodawanie z biblioteki i `rotateDraftFixture` bez zmian.
- Commit na `feat/p4-wall-snap`, stopka `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; bez push.
- `npm test && npm run lint && npm run build` (lint 0 ostrzeżeń).

## Review Focus
1. Mebel o nieparzystej połówce wymiaru (stół 1,5 × 1, wieszak 1,5) — po obrocie krawędzie dalej na siatce i w pokoju.
2. Regał 2 × 0,5 przy lewej ścianie w rogu — po obrocie nie wychodzi poza tylną ścianę (clamp).
3. Mebel w środku pokoju — zero zmian (regresja dotychczasowego przeciągania).
4. Ręczny obrót po automacie zostaje (dopóki nie przeciągniesz).
5. Wynik nie powoduje nowych błędów układu poza ewentualnym `OVERLAP` z innym meblem (jak przy zwykłym przeciąganiu).

---

### Task 1: Funkcja „frontem do pokoju” i przeciąganie (z akceptem zrzutów)

**Files:**
- Modify: `src/domain/wall.ts` (nowa `faceRoom`), `src/store/useGearStore.ts` (gałąź podłogowa `moveDraftFixture`), `docs/PROGRESS.md`, status spec
- Test: `src/domain/wall.test.ts`, test store dla `moveDraftFixture`

**Interfaces:**
- Produces: `faceRoom(f: Pick<Fixture,'type'|'x'|'z'|'rotation'>): { x: number; z: number; rotation: Fixture['rotation'] }` — wejście już przyciągnięte do siatki; zwraca to samo, gdy mebel nie dotyka ściany lub już stoi tyłem do dotykanej.

- [ ] **Step 1: Testy (FAIL):** regał (2 × 0,5) przy każdej ze ścian: tylna → 0, lewa → 90, przednia → 180, prawa → 270, tył równo na ścianie, `validateLayout` bez `OUT_OF_ROOM`; regał przy lewej ścianie z `rotation 0` (dłuższy bok w poprzek) → 90 i przylega do lewej, w pokoju; narożnik tylna+lewa z `rotation 0` → bez zmian; narożnik z `rotation 180` → wybór wg dłuższego boku; środek pokoju → identycznie jak wejście; stół 1,5 × 1 przy prawej ścianie → 270, krawędzie na siatce; przeciąganie w store: regał upuszczony przy prawej ścianie ma `rotation 270`; potem `rotateDraftFixture` zmienia obrót i nic go nie cofa; wieszak przeciągany jak dotąd.
- [ ] **Step 2:** `npx vitest run src/domain/wall src/store` → FAIL.
- [ ] **Step 3: Implementacja** wg Global Constraints.
- [ ] **Step 4:** testy → PASS; `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Zrzuty do akceptu** (scratchpad `p4/`, tryb demo, dev server 5173): regał przy każdej z czterech ścian i w narożniku po przeciągnięciu (scena w trybie budowy). Raport z listą plików.
- [ ] **Step 6: Dokumentacja:** `docs/PROGRESS.md` (P4 gotowe bez koloru, kolor odłożony; następny P5), status spec.
- [ ] **Step 7: Commit** `feat(build): floor fixtures dropped against a wall turn their front to the room`
- [ ] **Step 8: Bramka:** kontroler pokazuje zrzuty; po akcepcie pełny zestaw E2E na świeżej bazie (regresja).

### Task 2: Obrót widoku co 90° (z akceptem zrzutów)

**Files:**
- Modify: `src/scene/CameraRig.tsx` (ćwiartka widoku, azymut bazowy + dotychczasowe ±45°), `src/scene/Room.tsx` (ściany zależne od ćwiartki), `src/scene/SceneControls.tsx` (przyciski ⟲ ⟳; „Widok domyślny” zeruje ćwiartkę), stan ćwiartki tam, gdzie dziś żyje stan kamery/sceny, testy
- Test: `src/scene/SceneControls.test.tsx`, testy czystej funkcji wybierającej ściany

**Interfaces:**
- Produces: czysta funkcja `visibleWalls(quarter: 0|1|2|3): ('back'|'left'|'front'|'right')[]` — `0` (domyślna) → `['back','left']`; kolejne ćwiartki zgodnie z kierunkiem obrotu przycisku ⟳; zawsze dwie sąsiednie ściany najdalsze od kamery.

- [ ] **Step 1: Testy (FAIL):** `visibleWalls` dla 4 ćwiartek (dwie sąsiednie, dla 0 = tylna+lewa, 4 obroty ⟳ wracają do 0); SceneControls: przyciski „Obróć widok w lewo” / „Obróć widok w prawo” widoczne w EXPLORE i w trybie budowy (także dla członka zespołu — to tylko widok), klik zmienia ćwiartkę, „Widok domyślny” wraca do 0.
- [ ] **Step 2:** `npx vitest run src/scene` → FAIL.
- [ ] **Step 3: Implementacja** (kamera przechodzi do nowej ćwiartki; `invalidate()` przy `frameloop="demand"`).
- [ ] **Step 4:** testy → PASS; `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Zrzuty do akceptu** (scratchpad `p4/view/`): 4 ćwiartki, w scenie regały przy wszystkich czterech ścianach (każdy frontem do pokoju) + regał demo; widoczne przyciski.
- [ ] **Step 6: Commit** `feat(scene): rotate the view in 90° steps, draw the two far walls`
- [ ] **Step 7: Bramka:** zrzuty użytkownikowi; po akcepcie pełny E2E na świeżej bazie.
