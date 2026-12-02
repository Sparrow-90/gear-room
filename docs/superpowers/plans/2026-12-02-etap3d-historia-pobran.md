# Etap 3d+ — pobrany sprzęt i historia pobrań w zakładce Zespół Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** W wierszu każdej osoby w zakładce ZESPÓŁ jest wyraźnie podpisana sekcja z aktualnie pobranym sprzętem (z licznikiem) oraz rozwijana „Historia pobrań” tej osoby.

**Architecture:**
- Aktualnie pobrany sprzęt pochodzi z istniejącego `teamOf` (aktywne `loans`).
- Historia jest wczytywana na żądanie, przy rozwinięciu, osobnym zapytaniem do `loans` tej osoby w workspace. RLS pozwala członkom czytać wypożyczenia swojej organizacji.
- Zapytanie łączy `assets(name, asset_code)` i zwraca najnowsze 20 wpisów.
- Bez zmian w bazie.

**Tech Stack:** React 19 + TS, Zustand 5, supabase-js 2.x, Vitest + RTL, Playwright E2E.

**Spec:** decyzja użytkownika z 2026-12-02: „Teraz pobrane + historia”. Rozszerzenie sekcji Zakładka „Zespół” w `docs/superpowers/specs/2026-12-01-etap3-supabase-design.md`.

## Global Constraints
- **Środowisko:** gałąź `feat/stage3d-team` (PR #9). Supabase tylko przez `npm run db:start`, nigdy stop/start. Dev server 5173 działa. Nie przełączaj gałęzi i nie pushuj.
- **Teksty (dokładnie):**
  - podpis sekcji: `Pobrany sprzęt ({n})`, a dla zera `Brak pobranego sprzętu` (zamiast `—`);
  - przycisk rozwijania: `Historia pobrań`, z `aria-expanded`;
  - stan ładowania: `Wczytywanie…` (`role="status"`);
  - błąd: `Nie udało się wczytać historii.` z przyciskiem `Spróbuj ponownie`;
  - pusta historia: `Brak pobrań.`;
  - wpis zakończony: `{nazwa} · {kod} · {dd.mm.rrrr} → {dd.mm.rrrr}`;
  - wpis trwający: `{nazwa} · {kod} · od {dd.mm.rrrr} (w użyciu)`;
  - pod listą przy 20 wpisach: `Pokazano 20 ostatnich.`
- **Zakres:** widoczne dla wszystkich członków (admin i członek), bo cały zespół widzi, kto co ma. Historia sprzętu wycofanego (ARCHIVED) też się pokazuje.
- **Dane:** `loans` z filtrami `workspace_id` i `borrower_id`, sortowane `checked_out_at desc, id desc`, `limit 20`, z `assets(name, asset_code)`. Wynik w pamięci komponentu albo w store, nie w persist. Przeładowanie przy każdym ponownym rozwinięciu.
- **Kolejność w wierszu:** avatar i dane osoby, rola, sekcja sprzętu (podpis, lista pobranych, przycisk historii, rozwinięta lista), akcje. Na wąskich ekranach wszystko w jednej kolumnie (istniejący container query). Bez poziomego przewijania.

## Review Focus
1. **Przełączenie konta przy rozwiniętej historii:** wynik zapytania poprzedniego konta nie pojawia się u nowego (strażnik `generation` albo anulowanie). Test w Task 1.
2. **Błąd sieci:** komunikat i ponów, bez białego ekranu. Test w Task 1.
3. **Osoba usunięta z zespołu w trakcie:** rozwinięta historia nie wywraca widoku. Test w Task 1.

---

### Task 1: Sekcja sprzętu i historia pobrań

**Files:**
- Create: `gearroom/src/data/loadMemberHistory.ts`, `gearroom/src/ui/MemberGear.tsx`
- Modify: `gearroom/src/ui/TeamView.tsx`, `gearroom/src/ui/TeamView.css`, `gearroom/e2e/team.e2e.mjs`, `docs/PROGRESS.md`
- Test: `gearroom/src/data/loadMemberHistory.test.ts`, `gearroom/src/ui/MemberGear.test.tsx`, aktualizacja `TeamView.test.tsx`

**Interfaces:**
- Produces:
  - `interface LoanHistoryEntry { id; assetName; assetCode; checkedOutAt; returnedAt?: string }`;
  - `loadMemberHistory(workspaceId, userId): Promise<{ ok: true; entries: LoanHistoryEntry[] } | { ok: false; error: 'NETWORK' }>`;
  - `<MemberGear userId loans={…z teamOf} />`.

- [ ] **Step 1: Testy:**
  - loader: filtry, sortowanie, limit 20, mapowanie, `null` → `undefined`, błąd → `NETWORK`;
  - `MemberGear`:
    - podpis `Pobrany sprzęt (1)` albo `Brak pobranego sprzętu`;
    - rozwinięcie woła loader, pokazuje wpisy w obu formatach i `Pokazano 20 ostatnich.` przy 20 wpisach;
    - `aria-expanded` przełącza się;
    - błąd i ponów (Review Focus 2);
    - pusta historia;
    - odpowiedź po odmontowaniu albo zmianie konta jest ignorowana (Review Focus 1 i 3);
  - `TeamView`: członek też widzi historię.
- [ ] **Step 2:** `npm test`. Oczekiwane: FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** E2E `team.e2e.mjs`, nowy krok w scenariuszu 1 albo 4:
  - po pobraniu i zwrocie FX3 przez Piotrka Albert rozwija `Historia pobrań` Piotrka;
  - widzi wpis `Sony FX3 · GR-0001 · … → …`;
  - przed zwrotem widzi `(w użyciu)`.
  
  `npx supabase db reset && npm run e2e:team` (wszystko OK), potem `db reset` + `e2e:data`, `db reset` + `e2e:auth`. Na końcu baza zresetowana.
- [ ] **Step 5:** `docs/PROGRESS.md`, w sekcji 3d dopisek o historii pobrań. `npm test && npm run build && npm run lint`. Commit `feat(team): checked-out gear section and per-member loan history`.
