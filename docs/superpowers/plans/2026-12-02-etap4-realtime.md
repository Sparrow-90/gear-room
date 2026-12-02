# Etap 4 — zmiany na żywo (Realtime) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zmiany w organizacji (sprzęt, wypożyczenia, usterki, układ, członkowie, zaproszenia, profile) pojawiają się u wszystkich zalogowanych członków w ciągu ~1 s, bez odświeżania strony. Aplikacja pokazuje stan połączenia i ostrzega przy jego utracie.

**Architecture:**
- **Sygnały:** Supabase Realtime `postgres_changes`. Tabele organizacji są w publikacji `supabase_realtime`, a zdarzenia filtrowane po `workspace_id` i dodatkowo ograniczone przez RLS.
- **Reakcja klienta:** każde zdarzenie to tylko sygnał. Klient przeładowuje stan przez istniejące `reloadWorkspace()` (i `reloadTeam()` dla admina), z opóźnieniem zbiorczym 300 ms.
- **Status połączenia:** trzymany w store i pokazywany w górnym pasku. Po ponownym połączeniu następuje przeładowanie.
- **Tryb budowy:** zmiana układu przez kogoś innego w trakcie budowy pokazuje ostrzeżenie, a szkic zostaje.

**Tech Stack:** Supabase Realtime (lokalny stack), supabase-js 2.x (`channel().on('postgres_changes')`), React 19 + TS, Zustand 5, Vitest + RTL, Playwright E2E, pgTAP.

**Spec:** projekt zatwierdzony przez użytkownika w rozmowie 2026-12-02 („Zmiany na żywo — projekt”). PRD §04 („Utrata sieci: ostatni odczyt oznaczony jako nieaktualny”) i §07 („→ Realtime → ponowne pobranie aktualnego stanu”). Kody QR odłożone przez użytkownika.

## Global Constraints
- **Środowisko:** `gearroom/`, gałąź `feat/stage4-realtime`. Supabase tylko przez `npm run db:start`, nigdy stop/start. Dev server 5173 działa. Nie przełączaj gałęzi i nie pushuj. Nowe migracje tylko jako nowe pliki (następny numer: `20261202000011_…`).
- **Tabele w publikacji `supabase_realtime`:** `assets`, `loans`, `issues`, `fixtures`, `slots`, `rooms`, `activity_events`, `memberships`, `invitations`, `invite_links`, `profiles`, `workspaces`.
  - Tabele z `workspace_id` mają `REPLICA IDENTITY FULL`, żeby zdarzenia DELETE dało się filtrować po `workspace_id`.
  - `profiles` i `workspaces` nie mają `workspace_id`. Subskrypcja bez filtra, a RLS ogranicza widoczność.
- **Subskrypcja:**
  - jeden kanał `workspace:{workspaceId}` na sesję;
  - dla każdej tabeli z `workspace_id` filtr `workspace_id=eq.{workspaceId}`, dla `profiles` i `workspaces` bez filtra;
  - zdarzenia `*`.
- **Przeładowanie:**
  - debounce **300 ms** od ostatniego zdarzenia, więc seria zdarzeń daje jedno `reloadWorkspace()`;
  - dla admina także `reloadTeam()`;
  - nie przeładowuje, gdy własna akcja właśnie przeładowuje, bo istniejący guard `reloadSeq` i tak scala wyniki.
- **Status połączenia** w store `live: 'off' | 'connecting' | 'live' | 'offline'`:
  - `SUBSCRIBED` → `live`;
  - `CHANNEL_ERROR` / `TIMED_OUT` / `CLOSED` → `offline`;
  - powrót do `SUBSCRIBED` → `live` i natychmiastowe przeładowanie;
  - tryb demo → `off`.
- **UI (teksty dokładnie):**
  - **Górny pasek** (tryb online, obok imienia):
    - `live` → kropka w kolorze `--ok` (nowy token, zielony z kontrastem ≥ 3:1 dla elementu graficznego) z podpisem `Na żywo`;
    - `connecting` → wyciszona kropka, `Łączenie…`;
    - `offline` → kropka `--danger-ink`, `Offline`.
    
    Na telefonie sama kropka z `aria-label` jak podpis.
  - **Pasek pod górnym paskiem przy `offline`:** `Brak połączenia — dane mogą być nieaktualne.` (`role="status"`). Znika po powrocie połączenia.
  - **Tryb budowy:** gdy w trakcie budowy przyjdzie zmiana `rooms.layout_version` od kogoś innego, nad sceną pojawia się pasek `Ktoś właśnie zmienił układ pokoju — zapis może się nie udać.` z przyciskiem `Odrzuć moje zmiany`, który wychodzi z budowy i przeładowuje. Szkic zostaje, dopóki użytkownik nie zdecyduje.
- **Cykl życia:**
  - subskrypcja startuje po `startOnline` (gdy `dataStatus` `ready`);
  - kończy się przy `stopOnline`, zmianie konta i wylogowaniu (`removeChannel`);
  - zdarzenie z poprzedniej sesji nie może przeładować nowej (guard `generation`).
- **Prywatność:** zdarzenia innej organizacji nie docierają, co zapewnia RLS w Realtime. Weryfikacja w E2E (Ania nie dostaje żadnego zdarzenia przy zmianach Studia A).

## Review Focus
1. **Seria zmian** (np. zapis układu tworzy wiele wierszy slotów): jedno przeładowanie, a nie dziesiątki. Test w Task 2.
2. **Zmiana konta w tej samej karcie:** stary kanał zamknięty i nic nie przeładowuje nowej sesji. Test w Task 2.
3. **Utrata i powrót sieci:** pasek offline, a po powrocie automatyczne przeładowanie. Test w Task 2 (mock) i Task 3 (E2E: `context.setOffline`).
4. **Własna akcja:** nie powoduje mrugania (podwójnego przeładowania widocznego jako miganie danych). Dopuszczalne jest drugie, ciche przeładowanie bez zmiany UI. Test w Task 2.
5. **Inna organizacja:** zero zdarzeń. Test w Task 3 (E2E).

---

### Task 1: Publikacja Realtime w bazie

**Files:** Create `gearroom/supabase/migrations/20261202000011_realtime.sql`, `gearroom/supabase/tests/08_realtime.test.sql`

- [ ] **Step 1: Testy pgTAP:**
  - każda tabela z listy jest w `pg_publication_tables` dla `supabase_realtime`;
  - tabele z `workspace_id` mają `relreplident = 'f'`;
  - wszystkie dotychczasowe testy przechodzą.
- [ ] **Step 2:** `npx supabase db reset && npx supabase test db`. Oczekiwane: FAIL.
- [ ] **Step 3:** Migracja: `alter publication supabase_realtime add table …` (idempotentnie: dodaj tylko brakujące) oraz `alter table … replica identity full`.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` (PASS) i `npm test`.
- [ ] **Step 5:** Commit `feat(db): realtime publication for workspace tables`.

### Task 2: Subskrypcja, debounce i status w store

**Files:**
- Create: `gearroom/src/data/realtime.ts` (`subscribeWorkspace(workspaceId, { onChange(table), onStatus(status) }) → unsubscribe`)
- Modify: `gearroom/src/store/useGearStore.ts` (`live`, start i stop subskrypcji w `startOnline`/`stopOnline`, debounce 300 ms, przeładowanie po powrocie, `layoutChangedRemotely: boolean` ustawiane, gdy w trakcie budowy przeładowanie przyniesie wyższe `layoutVersion` niż `build.baseVersion`)
- Test: `realtime.test.ts`, `useGearStore.realtime.test.ts`

- [ ] **Step 1: Testy** (klient i kanał mockowane, fake timers):
  - subskrypcja tworzy jeden kanał z filtrami dla 10 tabel z `workspace_id` i 2 bez filtra;
  - 20 zdarzeń w 100 ms daje jedno `reloadWorkspace` po 300 ms (Review Focus 1);
  - admin dostaje także `reloadTeam`;
  - status `SUBSCRIBED` → `CHANNEL_ERROR` → `SUBSCRIBED` daje `live`, potem `offline`, potem `live` i przeładowanie (Review Focus 3);
  - `stopOnline` i zmiana konta wołają `removeChannel`, a zdarzenie po zmianie nie przeładowuje (Review Focus 2);
  - w trybie budowy przeładowanie z wyższą wersją układu ustawia `layoutChangedRemotely`, a `exitBuild` je czyści;
  - własna akcja i zdarzenie w tym samym oknie czasowym nie zmieniają `dataStatus` z `ready` (Review Focus 4).
- [ ] **Step 2–4:** FAIL → implementacja → `npm test && npm run build && npm run lint` PASS.
- [ ] **Step 5:** Commit `feat(realtime): workspace channel with debounced reload and connection status`.

### Task 3: UI statusu, ostrzeżenie w budowie, E2E i dokumentacja

**Files:**
- Modify: `gearroom/src/ui/TopBar.tsx` (+ css; wskaźnik), `gearroom/src/ui/AppShell.tsx` (pasek offline), `gearroom/src/ui/BuildToolbar.tsx` lub komponent nad sceną (ostrzeżenie w budowie), `gearroom/src/styles/tokens.css` (`--ok`), `docs/PROGRESS.md`
- Create: `gearroom/e2e/realtime.e2e.mjs`, skrypt `e2e:realtime` w `package.json`
- Test: `TopBar.test.tsx`, `AppShell.test.tsx`, test paska budowy

- [ ] **Step 1: Testy jednostkowe:**
  - wskaźnik dla każdego statusu (teksty i `aria-label` na telefonie);
  - pasek offline pojawia się i znika;
  - ostrzeżenie w budowie z `Odrzuć moje zmiany` (wychodzi z budowy i przeładowuje);
  - w demo brak wskaźnika.
- [ ] **Step 2–4:** FAIL → implementacja → PASS.
- [ ] **Step 5: E2E `realtime.e2e.mjs`** (dwa lub trzy konteksty przeglądarki naraz, wzorzec `team.e2e.mjs`, bez whitelisty błędów konsoli, sprawdzenie seeda):
  1. Mateusz i Piotrek zalogowani w dwóch kontekstach. Piotrek pobiera Sony FX3, a w oknie Mateusza **bez przeładowania strony** karta FX3 pokazuje „Pobrany” w ≤ 3 s.
  2. Mateusz (zakładka ZESPÓŁ) widzi u Piotrka „1 szt.” bez przeładowania.
  3. Ania zalogowana w trzecim kontekście: w trakcie kroków 1–2 jej licznik zdarzeń (np. `window.__realtimeEvents` wystawiony tylko w trybie DEV) zostaje 0 (Review Focus 5).
  4. Mateusz w trybie budowy. Piotrek nie ma uprawnień, więc drugi admin (awansuj Alberta przez RPC w setupie skryptu) zapisuje układ. U Mateusza pojawia się ostrzeżenie, a szkic zostaje.
  5. `context.setOffline(true)` u Mateusza daje wskaźnik `Offline` i pasek, a `setOffline(false)` daje `Na żywo` i świeże dane (Review Focus 3).
  6. Wskaźnik widoczny na 375 px bez poziomego przewijania.
  
  `db reset` + `e2e:realtime` (6/6), potem `db reset` przed każdym z `e2e:profile`, `e2e:team`, `e2e:data`, `e2e:auth` i `npx supabase test db` (wszystko PASS). Na końcu baza zresetowana.
- [ ] **Step 6:** `docs/PROGRESS.md`, sekcja „Etap 4 — zmiany na żywo”: co działa, decyzja o QR (odłożone), `npm run e2e:realtime`; następny krok: przenosiny do chmury. Zrzuty wskaźnika i paska offline w `/private/tmp/claude-502/-Users-mateusz-wrobel-Documents-GitHub-Sparrow-90-Gear-room/0d165406-74b5-4790-9c23-d178433c24c0/scratchpad/realtime/`. Commit `feat(realtime): live status, offline banner, build warning; e2e; docs`.
