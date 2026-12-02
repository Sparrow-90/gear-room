# Etap 3d — zakładka Zespół Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zakładka `ZESPÓŁ` jest widoczna dla wszystkich członków organizacji. Pokazuje osoby z avatarem z inicjałów, rolą i listą aktualnie pobranego sprzętu. Admin zarządza rolami, usuwa członków, tworzy zaproszenia (tekst do skopiowania, bez wysyłki maila) i link/kod dołączenia.

**Architecture:**
- **Dane członków:** pochodzą z istniejącego `GearState.users`, z dodanym `email`. Pobrany sprzęt to aktywne `loans` plus `assets`.
- **Dane admina:** oczekujące zaproszenia i aktywny link wczytuje osobny loader (RLS pokazuje je tylko adminowi).
- **Akcje:** idą przez RPC z 3a (`create_invitation`, `revoke_invitation`, `create_invite_link`, `revoke_invite_link`, `set_member_role`, `remove_member`) według wzorca akcji online z 3c (Promise, przeładowanie po sukcesie).
- **Avatar:** wspólny komponent z inicjałami, użyty w zespole, górnym pasku i historii.

**Tech Stack:** React 19 + TS, Zustand 5, supabase-js 2.x, Vitest + RTL, Playwright E2E (`playwright-core`).

**Spec:** `docs/superpowers/specs/2026-12-01-etap3-supabase-design.md` (sekcje Zakładka „Zespół”, Avatar, Zaproszenia).
- Decyzja użytkownika z 2026-12-02: **bez wysyłki maili**. Admin kopiuje gotowy tekst zaproszenia i wysyła go sam. Prawdziwa wysyłka (Edge Function z Resend) przyjdzie później, gdy aplikacja się rozrośnie.
- Kontrakty RPC: `gearroom/supabase/migrations/20261201000002_membership_rpc.sql` i `20261201000007_final_review.sql`.

## Global Constraints
- **Środowisko:** kod w `gearroom/`, gałąź `feat/stage3d-team`. Supabase tylko przez `npm run db:start`, nigdy stop/start. Dev server 5173 działa z `.env.local`. Nie przełączaj gałęzi i nie pushuj.
- **Tryb pracy:** zakładka `ZESPÓŁ` jest tylko w trybie online (w demo jej nie ma). Kolejność zakładek: EXPLORE, LISTA, AKTYWNOŚĆ, ZESPÓŁ. Widok `'team'` w `View`.
- **Teksty (dokładnie):**
  - Nagłówki sekcji: `CZŁONKOWIE`, `ZAPROSZENIA`, `LINK DO DOŁĄCZENIA`.
  - Role: `admin`, `członek`.
  - Brak pobranego sprzętu: `—`.
  - Przyciski: `Zaproś`, `Kopiuj`, `Cofnij`, `Utwórz link`, `Nowy link`, `Unieważnij`, `Usuń z zespołu`.
  - Etykieta pola e-mail: `E-mail`. Etykieta wyboru roli: `Rola`.
  - Po skopiowaniu: `Skopiowano.` (`role="status"`).
  - Tekst zaproszenia do skopiowania: `Zapraszam Cię do {nazwa organizacji} w Gear Room. Załóż konto lub zaloguj się adresem {email} na {origin} — zaproszenie pojawi się od razu po zalogowaniu.`
  - Tekst linku: `{origin}/?join={token}` z dopiskiem `Ważny do {data dd.mm.rrrr}`.
- **Potwierdzenie usunięcia** przez istniejący `ConfirmDialog`:
  - tytuł `Usunąć {imię} z zespołu?`;
  - treść `Ta osoba straci dostęp do magazynu {nazwa}.`;
  - dla siebie treść `Stracisz dostęp do magazynu {nazwa}.`
- **Kody błędów RPC → teksty:**
  - `LAST_ADMIN` → `Zespół musi mieć co najmniej jednego admina.`
  - `HAS_LOANS` → `Najpierw zwróć sprzęt: {lista nazw}.` (nazwy z pobranego sprzętu tej osoby)
  - `ALREADY_INVITED` → `Ten adres ma już oczekujące zaproszenie.`
  - `ALREADY_MEMBER` → `Ta osoba już należy do zespołu.`
  - `INVALID_INPUT` → `Podaj poprawny adres e-mail.`
  - `NOT_ADMIN` / `NOT_MEMBER` / `NETWORK` → istniejące teksty.
- **Uprawnienia w UI:**
  - członek widzi listę osób i ich sprzęt, bez akcji i bez sekcji ZAPROSZENIA / LINK;
  - admin widzi wszystko;
  - uprawnienia naprawdę egzekwuje baza (RLS i RPC), UI tylko je odzwierciedla.
- **Avatar:**
  - kwadrat 32 px (w liście) i 24 px (pasek, historia), ramka `var(--line)`;
  - inicjały w `var(--font-mono)`, maks. 2 litery: pierwsza litera imienia + pierwsza litera nazwiska; gdy jest jedno słowo, pierwsze 2 litery;
  - tło z palety 6 kolorów zapisanych jako tokeny `--avatar-1` … `--avatar-6` w `tokens.css` (stonowane, zgodne z techwear, kontrast tekstu ≥ 4.5:1);
  - indeks koloru = deterministyczny hash `id` mod 6;
  - `aria-hidden`, bo imię jest obok.
- **Schowek:** `navigator.clipboard.writeText` w try/catch. Fallback: zaznaczenie tekstu w polu tylko do odczytu i komunikat `Zaznaczono — skopiuj ręcznie (Ctrl/Cmd+C).`
- **Klik w pobrany sprzęt:** `focusAsset(id)` i przejście do `explore` (karta i podświetlenie slotu jak przy wyszukiwaniu).
- **Mobile:** lista jednokolumnowa, przyciski pełnej szerokości, bez poziomego przewijania, marginesy 16 px.

## Review Focus
1. **Admin degraduje albo usuwa sam siebie:**
   - gdy jest ostatnim adminem: komunikat `LAST_ADMIN`, nic się nie zmienia;
   - gdy nie jest ostatnim: po degradacji natychmiast traci akcje admina w UI (po przeładowaniu);
   - po usunięciu siebie trafia na onboarding (ścieżka `NOT_MEMBER` z 3c).
   
   Testy w Task 3.
2. **Usunięcie osoby z pobranym sprzętem:** `HAS_LOANS` z listą nazw, a osoba zostaje. Test w Task 3.
3. **Członek (nie admin) otwiera zakładkę:** zero zapytań o zaproszenia i linki (RLS i tak zwróciłoby pustą listę), brak akcji. Test w Task 1 i Task 3.
4. **Schowek niedostępny** (http na LAN, zablokowane uprawnienie): fallback z zaznaczonym tekstem, bez błędu. Test w Task 3.
5. **Nowy link unieważnia stary:** UI pokazuje tylko aktualny link, a stary token w `?join=` daje `INVITE_INVALID`. Test w Task 1 (store) i Task 4 (E2E).

---

### Task 1: Dane i akcje zespołu (store)

**Files:**
- Modify: `gearroom/src/domain/types.ts` (`User.email?: string`), `gearroom/src/data/loadWorkspace.ts` i `mapRows.ts` (`profiles(display_name, email)`), `gearroom/src/store/useGearStore.ts`
- Create: `gearroom/src/data/loadTeamAdmin.ts`
- Test: `gearroom/src/data/loadTeamAdmin.test.ts`, `gearroom/src/store/useGearStore.team.test.ts`, aktualizacja `mapRows.test.ts`

**Interfaces:**
- Consumes: `callRpc`, wzorzec akcji online, `generation` i `reloadSeq` z 3c.
- Produces:
  - `interface PendingInvitation { id: string; email: string; role: Role; expiresAt: string }`;
  - `interface ActiveInviteLink { token: string; expiresAt: string }`;
  - `loadTeamAdmin(workspaceId): Promise<{ ok: true; invitations: PendingInvitation[]; link: ActiveInviteLink | null } | { ok: false; error: 'NETWORK' }>`:
    - `invitations` ze statusem `pending`, niewygasłe, posortowane po `created_at`;
    - aktywny link to `revoked_at is null` i niewygasły.
  - W store: `team: { invitations: PendingInvitation[]; link: ActiveInviteLink | null; status: 'idle' | 'loading' | 'ready' | 'error' }`.
    - `reloadTeam(): Promise<void>` jest no-op dla nie-admina i w demo.
    - Akcje `createInvitation(email, role)`, `revokeInvitation(id)`, `createInviteLink()`, `revokeInviteLink()`, `setMemberRole(userId, role)`, `removeMember(userId)` zwracają `Promise<boolean>`.
    - Po sukcesie każda akcja wykonuje `reloadWorkspace()` i `reloadTeam()`.
    - Błąd ustawia `lastError` (kody z Global Constraints dopisane do `errorMessage`, `HAS_LOANS` jako kod; listę nazw składa UI).
  - `teamOf(state): { user: User; loans: { assetId; name; assetCode; since }[] }[]` (czysty selektor): członkowie posortowani wg roli (admini najpierw), potem imienia.

- [ ] **Step 1: Testy:**
  - `mapRows`: `email` trafia do `User`.
  - `loadTeamAdmin`: filtry `status = pending`, `revoked_at is null`, wygasłe pominięte, błąd daje `NETWORK`.
  - Store:
    - `createInvitation` woła `create_invitation` z `p_email`, `p_role`, potem przeładowuje oba stany;
    - `ALREADY_INVITED` ustawia `lastError`;
    - `createInviteLink` ustawia `team.link` po przeładowaniu (stary znika, Review Focus 5);
    - `setMemberRole` woła `set_member_role(p_user_id, p_role)`;
    - `removeMember` z `HAS_LOANS` daje `false`;
    - `reloadTeam` jako członek nie robi zapytań (Review Focus 3);
    - `teamOf` zwraca pobrany sprzęt Piotrka z `since` = `checkedOutAt`.
- [ ] **Step 2:** `npm test`. Oczekiwane: nowe testy FAIL.
- [ ] **Step 3:** Implementacja. Nazwy RPC i argumentów sprawdź w migracjach.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(team): team data, admin loader and membership actions in the store`.

---

### Task 2: Avatar z inicjałów

**Files:**
- Create: `gearroom/src/ui/Avatar.tsx`, `gearroom/src/ui/Avatar.css`
- Modify: `gearroom/src/styles/tokens.css` (`--avatar-1` … `--avatar-6`), `gearroom/src/ui/TopBar.tsx` (avatar obok imienia w trybie zalogowanym), `gearroom/src/ui/ActivityLog.tsx` i `AssetCard.tsx` (avatar przy autorze w historii)
- Test: `gearroom/src/ui/Avatar.test.tsx`

**Interfaces:**
- Produces:
  - `initials(name: string): string`;
  - `avatarColorIndex(id: string): number` (0–5);
  - `<Avatar id name size={24 | 32} />`.

- [ ] **Step 1: Testy:**
  - `initials`: „Mateusz Wróbel” → „MW”, „Ola” → „OL”, „  ” → „?”, „anna maria nowak” → „AN”, imię z polskimi znakami („Łukasz Żak”) → „ŁŻ”.
  - `avatarColorIndex` jest stabilny dla tego samego id i różny co najmniej dla 3 z 4 przykładowych id seeda.
  - Komponent ma `aria-hidden` i klasę rozmiaru.
  - `TopBar` w trybie zalogowanym pokazuje avatar, a w demo nie.
- [ ] **Step 2:** `npm test`. Oczekiwane: FAIL.
- [ ] **Step 3:** Implementacja. Kolory palety sprawdź na kontrast tekstu `--ink`.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(ui): initials avatar`.

---

### Task 3: Widok Zespół

**Files:**
- Create: `gearroom/src/ui/TeamView.tsx`, `gearroom/src/ui/TeamView.css`, `gearroom/src/ui/copyText.ts`
- Modify: `gearroom/src/store/useGearStore.ts` (`View` + `'team'`), `gearroom/src/ui/TopBar.tsx` (zakładka `ZESPÓŁ` tylko online), `gearroom/src/ui/AppShell.tsx` (render `TeamView`; przy wejściu do widoku `reloadTeam()`)
- Test: `gearroom/src/ui/TeamView.test.tsx`, `gearroom/src/ui/copyText.test.ts`, aktualizacja `TopBar.test.tsx`

**Interfaces:**
- Consumes: `teamOf`, `team`, akcje z Task 1, `<Avatar>` z Task 2, `ConfirmDialog`, `focusAsset`, `setView`.
- Produces:
  - `copyText(text: string): Promise<'copied' | 'manual'>`;
  - `TeamView`: sekcje i teksty dokładnie jak w Global Constraints.
    - Wiersz członka: avatar, imię, e-mail, rola (dla admina `<select>` z etykietą `Rola`), lista pobranego sprzętu (przyciski `{nazwa} · {kod} · od {dd.mm}`), `Usuń z zespołu` (admin).
    - Formularz zaproszenia: E-mail i Rola (domyślnie `członek`). Po sukcesie pole tekstu zaproszenia tylko do odczytu z przyciskiem `Kopiuj`.
    - Lista oczekujących: e-mail, rola, ważne do, `Kopiuj` (tekst zaproszenia), `Cofnij`.
    - Link: `Utwórz link` albo link z `Kopiuj`, `Nowy link` i `Unieważnij`, plus data ważności.

- [ ] **Step 1: Testy:**
  - **Członek:** widzi listę i sprzęt Piotrka (`Sony FX3 · GR-0001 · od …`), nie widzi `ZAPROSZENIA`, `LINK DO DOŁĄCZENIA`, selectów ani `Usuń z zespołu` (Review Focus 3).
  - **Admin:**
    - zmiana roli wywołuje `setMemberRole`;
    - degradacja siebie z `LAST_ADMIN` pokazuje alert z tekstem i zostawia select na `admin` (Review Focus 1);
    - `Usuń z zespołu` → `ConfirmDialog` z tytułem i treścią → `removeMember`;
    - `HAS_LOANS` pokazuje `Najpierw zwróć sprzęt: Sony FX3.` (Review Focus 2);
    - formularz zaproszenia pokazuje po sukcesie tekst zaproszenia z e-mailem, nazwą organizacji i `location.origin`;
    - `Kopiuj` daje `Skopiowano.`.
  - `copyText`:
    - przy `navigator.clipboard` undefined albo odrzuceniu zwraca `'manual'`;
    - UI zaznacza tekst i pokazuje komunikat ręcznego kopiowania (Review Focus 4).
  - **Link:** wyświetla `{origin}/?join={token}` i `Ważny do dd.mm.rrrr`; `Nowy link` wywołuje `createInviteLink`.
  - **Klik w pobrany sprzęt:** `focusAsset` i `setView('explore')`.
  - **TopBar:** zakładka `ZESPÓŁ` jest w trybie online, a w demo jej nie ma.
- [ ] **Step 2:** `npm test`. Oczekiwane: nowe testy FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(team): team tab with members, gear, roles, invitations and join link`.

---

### Task 4: E2E zespołu i dokumentacja

**Files:**
- Create: `gearroom/e2e/team.e2e.mjs`
- Modify: `gearroom/package.json` (`e2e:team`), `docs/PROGRESS.md`

- [ ] **Step 1:** Skrypt (wzorzec `gearroom/e2e/data.e2e.mjs`, ten sam import i runner, bez whitelisty błędów konsoli; na starcie sprawdza seed). Scenariusze:
  1. **Piotrek pobiera Sony FX3. Albert** (członek) w `ZESPÓŁ`:
     - widzi przy Piotrku `Sony FX3 · GR-0001`;
     - nie widzi sekcji `ZAPROSZENIA`;
     - klik w sprzęt otwiera kartę FX3.
  2. **Mateusz (admin):**
     - zaprasza `nowa@nowa.test` jako członka i dostaje tekst zaproszenia;
     - nowe konto `nowa@nowa.test` (rejestracja, mail z Mailpit, potwierdzenie) widzi na onboardingu `Studio A` i dołącza;
     - Mateusz po odświeżeniu widzi ją w `CZŁONKOWIE`.
  3. **Mateusz tworzy link**, potem `Nowy link`. Stary link na koncie bez organizacji (Zosia) daje `Zaproszenie lub kod jest nieważny albo wygasł.`, a nowy działa (Review Focus 5).
  4. **Usuwanie:** Mateusz próbuje usunąć Piotrka z pobranym FX3 i dostaje `Najpierw zwróć sprzęt: Sony FX3.` Piotrek zwraca, a usunięcie się udaje. Piotrek po odświeżeniu trafia na onboarding.
  5. **Mateusz próbuje zdegradować siebie** (jedyny admin) i dostaje `Zespół musi mieć co najmniej jednego admina.`
  6. **Mobile 375×812:** zakładka Zespół bez poziomego przewijania (`scrollWidth <= clientWidth`), zrzut ekranu.
- [ ] **Step 2:** `npx supabase db reset`, potem `npm run e2e:team`. Oczekiwane: 6/6 OK, zero błędów konsoli. Potem kolejno `db reset` + `e2e:data` (7/7), `db reset` + `e2e:auth` (6/6), `db reset` + `npx supabase test db` (PASS). Na końcu baza zresetowana do seeda.
- [ ] **Step 3:** Zrzuty: Zespół jako admin i jako członek (1440 i 375) w `/private/tmp/claude-502/-Users-mateusz-wrobel-Documents-GitHub-Sparrow-90-Gear-room/0d165406-74b5-4790-9c23-d178433c24c0/scratchpad/team/`.
- [ ] **Step 4:** `docs/PROGRESS.md`, sekcja „Etap 3d — zakładka Zespół”:
  - co działa;
  - decyzja: bez wysyłki maili, tekst do skopiowania; prawdziwa wysyłka (Resend i domena) później;
  - `npm run e2e:team`.
  
  „Następny krok” to 3e (zdjęcie profilowe).
- [ ] **Step 5:** `npm test && npm run build && npm run lint`. Commit `test(team): e2e for team tab; docs`.
