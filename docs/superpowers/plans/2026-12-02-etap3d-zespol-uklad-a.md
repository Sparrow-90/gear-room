# Zakładka Zespół — układ A (lista + karta osoby) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przebudować zakładkę ZESPÓŁ według zatwierdzonej makiety A: podsumowanie na górze, osoby z pobranym sprzętem najpierw, szczegóły i akcje w karcie osoby w panelu bocznym (na telefonie w dolnym panelu), oczekujące zaproszenia jako wiersze listy.

**Architecture:**
- Lista w `TeamView` (kolumna główna).
- Nowe rodzaje zaznaczenia w store (`member`, `invitation`, `team-invite`, `team-link`).
- `SidePanel` / `BottomSheet` renderują dla nich nowe karty: `PersonCard`, `InvitationCard`, `InviteFormCard`, `JoinLinkCard`, z tą samą mechaniką co karta sprzętu.
- Logika danych i akcji (store z 3d, `loadMemberHistory`) bez zmian, zmienia się tylko prezentacja.

**Tech Stack:** React 19 + TS, Zustand 5, Vitest + RTL, Playwright E2E.

**Spec:** makieta zatwierdzona przez użytkownika 2026-12-02 („wersja A”): https://claude.ai/artifact/NgjmY9rbcCTRzKiXsA1g73 (źródło: `/private/tmp/claude-502/-Users-mateusz-wrobel-Documents-GitHub-Sparrow-90-Gear-room/0d165406-74b5-4790-9c23-d178433c24c0/scratchpad/zespol-ux.html`).
- Decyzje domyślne koordynatora (użytkownik wybrał tylko układ): członek nadal widzi historię pobrań innych, a oczekujące zaproszenia są w liście osób (jak w A).

## Global Constraints
- **Środowisko:** gałąź `feat/stage3d-team` (PR #9). Nie przełączaj gałęzi i nie pushuj. Supabase i dev server 5173 działają, nigdy ich nie zatrzymuj ani nie restartuj. Styl tylko z tokenów.
- **Podsumowanie** (pierwsza linia widoku): nazwa organizacji (z `membership.workspaceName`) jako nagłówek, a za nim chipy:
  - `{n} osoba/osoby/osób`;
  - `{k} szt. poza magazynem` z tłem `--accent` tylko dla k>0; dla k=0 `Cały sprzęt w magazynie`;
  - tylko admin i m>0: `{m} zaproszenie/zaproszenia/zaproszeń czeka/czekają` (1 czeka, 2–4 czekają, 5+ czeka, polska odmiana jak `devices()` w store).
  
  Filtr segmentowy `Wszyscy` | `Mają sprzęt · {liczba osób}` (`role="radiogroup"` albo przyciski `aria-pressed`).
- **Wiersz osoby** (cały wiersz to przycisk, `aria-current`/`aria-pressed` dla zaznaczonego):
  - avatar 32, imię, pod nim rola (`admin` / `członek`), przy adminie mały tag `admin` obok imienia;
  - po prawej: przy pobranym sprzęcie tag z tłem `--accent` `{n} szt.` i najdłużej trzymany sprzęt `{nazwa} · od {względnie}`; bez sprzętu wyciszone `—`;
  - na końcu `›`.
  
  Względny czas: `od dziś`, `od wczoraj`, `od {d} dni`.
- **Kolejność:** osoby ze sprzętem (najstarsze pobranie pierwsze), potem reszta alfabetycznie (`localeCompare('pl')`), potem (tylko admin) oczekujące zaproszenia.
- **Wiersz zaproszenia** (admin): przerywany avatar `?`, e-mail, pod nim `zaproszenie · ważne do {dd.mm}`, po prawej przycisk `Kopiuj tekst`. Klik w wiersz otwiera `InvitationCard`.
- **Przyciski pod listą** (admin): `+ Zaproś osobę` (akcent) otwiera `InviteFormCard`, `Link do dołączenia` otwiera `JoinLinkCard`.
- **Panel boczny w zakładce ZESPÓŁ bez zaznaczenia:** `Wybierz osobę, aby zobaczyć jej sprzęt i historię.`
- **`PersonCard`:**
  - avatar 48, imię (display), e-mail;
  - `Rola` jako select dla admina, tekst dla członka;
  - etykieta `MA TERAZ · {n}` i kafle sprzętu `{nazwa}` / `{kod} · od {dd.mm} ({względnie})` z przyciskiem `Pokaż` (focusAsset + explore); bez sprzętu `Nic nie ma przy sobie.`;
  - etykieta `HISTORIA POBRAŃ`: wczytywana od razu po otwarciu karty, 5 pierwszych wpisów plus `Pokaż wszystkie ({n})`, gdy jest ich więcej (maks. 20); formaty, stany ładowania, błędu i pustej historii jak w obecnym `MemberGear`;
  - na dole link-przycisk `Usuń z zespołu` w kolorze `--danger` (admin; także przy sobie) z istniejącym `ConfirmDialog` i tekstami.
- **`InvitationCard`:** e-mail, rola, `ważne do dd.mm.rrrr`, tekst zaproszenia do skopiowania (`Kopiuj`), `Cofnij zaproszenie`.
- **`InviteFormCard`:** obecny formularz zaproszenia i wygenerowany tekst. Po sukcesie zaznaczenie przechodzi na nową `InvitationCard`.
- **`JoinLinkCard`:** obecna sekcja linku (`Utwórz link` / `Kopiuj` / `Nowy link` / `Unieważnij`, `Ważny do …`).
- **Zachowane bez zmian:** wszystkie teksty błędów i komunikatów z 3d (LAST_ADMIN, HAS_LOANS z listą, MEMBER_GONE, ALREADY_INVITED, mapowanie INVALID_INPUT → `Podaj poprawny adres e-mail.`, `Skopiowano.`, fallback schowka) oraz zasady fokusu.
- **Zaznaczenie zespołu:** czyszczone przy wyjściu z widoku `team` i po zmianie konta. Gdy zaznaczona osoba zniknie po przeładowaniu, karta się zamyka, a komunikat `MEMBER_GONE` jest widoczny nad listą.
- **Telefon:** karta w istniejącym dolnym panelu (`BottomSheet`, wzorzec karty sprzętu). Bez poziomego przewijania przy 375 i 800 px.
- **Usunięte z widoku:** select roli, przycisk usuwania i rozwijana historia w każdym wierszu; sekcje `ZAPROSZENIA` i `LINK DO DOŁĄCZENIA` zawsze rozwinięte pod listą.

## Review Focus
1. **Członek (nie admin):** brak wierszy zaproszeń, przycisków admina, selecta roli i usuwania w karcie. Historię innych widzi.
2. **Klawiatura:** przejście Tab po wierszach i Enter otwiera kartę z fokusem na nagłówku karty. Escape na telefonie zamyka dolny panel i wraca na wiersz.
3. **Odświeżenie danych przy otwartej karcie:** zmiana roli albo zwrot sprzętu aktualizuje kartę bez jej zamykania.
4. **Filtr „Mają sprzęt” przy 0 osób:** komunikat `Nikt nie ma teraz pobranego sprzętu.`

---

### Task 1: Układ A zakładki Zespół

**Files:**
- Modify: `gearroom/src/store/useGearStore.ts` (`Selection` + rodzaje zespołu, czyszczenie przy zmianie widoku), `gearroom/src/ui/TeamView.tsx` i `.css`, `gearroom/src/ui/SidePanel.tsx` (+ ścieżka `BottomSheet`), `gearroom/src/ui/MemberGear.tsx` (do przeniesienia albo podziału na `PersonCard`)
- Create: `gearroom/src/ui/team/PersonCard.tsx`, `InvitationCard.tsx`, `InviteFormCard.tsx`, `JoinLinkCard.tsx`, `teamFormat.ts` (odmiana liczebników, czas względny)
- Test: testy jednostkowe nowych kart, `teamFormat.test.ts`, przepisany `TeamView.test.tsx`, aktualizacja `SidePanel.test.tsx`, E2E `gearroom/e2e/team.e2e.mjs` (selektory pod nowy układ, te same scenariusze i asercje treści)

- [ ] **Step 1: Testy:**
  - `teamFormat`:
    - osoby 1/2/5/12/22;
    - zaproszenia 1/2/5;
    - względny czas dziś, wczoraj, 3 dni, z ustalonym zegarem.
  - `TeamView`:
    - kolejność (ze sprzętem najpierw, wg najstarszego pobrania);
    - chipy;
    - filtr i pusty stan filtra;
    - wiersze zaproszeń tylko u admina;
    - przyciski pod listą tylko u admina;
    - klik w wiersz ustawia zaznaczenie.
  - `PersonCard`:
    - `MA TERAZ` z `Pokaż` (focusAsset i explore);
    - historia 5 + `Pokaż wszystkie`;
    - rola select (admin) / tekst (członek);
    - `Usuń z zespołu` → `ConfirmDialog`;
    - HAS_LOANS z listą;
    - LAST_ADMIN;
    - odświeżenie danych aktualizuje kartę (Review Focus 3).
  - `InvitationCard`: `Kopiuj` z fallbackiem, `Cofnij zaproszenie`.
  - `InviteFormCard`: sukces przechodzi do `InvitationCard`, a INVALID_INPUT daje `Podaj poprawny adres e-mail.`
  - `SidePanel`: w widoku team bez zaznaczenia pokazuje podpowiedź, a z zaznaczeniem odpowiednią kartę.
  - Wyjście z widoku team czyści zaznaczenie zespołu.
  - Klawiatura (Review Focus 2) w RTL: Enter na wierszu daje fokus na nagłówku karty.
- [ ] **Step 2:** `npm test`. Oczekiwane: nowe testy FAIL.
- [ ] **Step 3:** Implementacja według makiety: odstępy, typografia i kolory z tokenów, tagi i kafle jak `.item` z makiety.
- [ ] **Step 4:** E2E `team.e2e.mjs`: dostosuj selektory, zachowaj wszystkie 6 scenariuszy i ich asercje treści (`(w użyciu)`, `→`, HAS_LOANS, LAST_ADMIN, nowy link unieważnia stary, brak przewijania 375/800).
  - `npm test && npm run build && npm run lint`;
  - `db reset` + `e2e:team` (6/6), `db reset` + `e2e:data`, `db reset` + `e2e:auth`.
  
  Zrzuty admina i członka (1440 i 375, z otwartą kartą Piotrka po pobraniu FX3) w `/private/tmp/claude-502/-Users-mateusz-wrobel-Documents-GitHub-Sparrow-90-Gear-room/0d165406-74b5-4790-9c23-d178433c24c0/scratchpad/team-a/`. Na końcu baza zresetowana.
- [ ] **Step 5:** `docs/PROGRESS.md`: dopisek o układzie A w sekcji 3d. Commit `feat(team): layout A — summary, holders first, person card in side panel`.
