# Usuwanie konta (RODO) + menu pod avatarem — design i plan

**Data:** 2026-12-08 · **Status:** do akceptu (po kontroli wykonawcy) · **Makieta (zaakceptowana):** https://claude.ai/artifact/HEyDFMBvKgMfqAuE4RN7UE

## Po co
Przed upublicznieniem aplikacji osobom z zewnątrz (testy kursowe) i przed stronami „Polityka prywatności” i „Regulamin”: użytkownik musi móc sam usunąć konto (prawo do usunięcia danych, RODO art. 17). Polityka prywatności (osobny krok) będzie się do tego odwoływać.

## Cele / nie-cele / anty-cele
- Cel: „Usuń konto” w menu pod avatarem; usunięcie danych osobowych (imię, e-mail, avatar, stanowisko, konto logowania); historia studia zostaje zanonimizowana.
- Cel: studio nigdy nie zostaje bez admina; sprzęt nigdy nie zostaje „pobrany przez nikogo”.
- Nie-cel: eksport danych, okres karencji / przywracanie konta, usuwanie konta przez admina za kogoś (to już istnieje jako „usuń z zespołu”).
- Anty-cel: pół-usunięte konto (część kroków wykonana); klucz `service_role` w aplikacji lub nowy sekret; dane osobowe zostające w bazie po usunięciu.

## Decyzje użytkownika
- Menu po kliknięciu avatara: **„Edytuj profil”** (otwiera dotychczasowe okno PROFIL) i oddzielone linią, czerwone **„Usuń konto”**.
- Historia: **anonimizacja** — w wypożyczeniach, usterkach, dzienniku, zaproszeniach zamiast osoby zostaje „Usunięty użytkownik”.
- Jedyny admin, w studiu są inni: rola admina przechodzi **automatycznie na osobę najdłużej w studiu** (najwcześniejsze `memberships.created_at`).
- Jedyna osoba w studiu: usunięcie konta **usuwa całe studio** (pokój, sprzęt, historia, zaproszenia) — potwierdzenie wpisaniem nazwy studia.
- Pobrany sprzęt: **blokada** — najpierw zwrot (lista rzeczy + „Pokaż na liście”).
- Potwierdzenie: wpisanie **„USUŃ”** (albo nazwy studia w przypadku C). Bez ponownego hasła (CAPTCHA przy logowaniu).
- Po usunięciu: ekran logowania z komunikatem „Konto zostało usunięte. Dziękujemy za korzystanie z Gear Room.”
- Teksty wpisane przez osobę (notatki przy pobraniach, opisy usterek) **zostają** w historii studia; polityka prywatności ma to wprost powiedzieć (decyzja użytkownika, wariant c).
- Droga techniczna **A**: jedna funkcja w bazie `delete_account()` (SECURITY DEFINER), jedna transakcja, bez Edge Function.

## Podejścia (rozważone)
- **A. Funkcja w bazie (wybrane):** jedna transakcja „wszystko albo nic”, ten sam wzorzec co pozostałe RPC, bez nowych sekretów.
- B. Edge Function z `service_role`: nowy sekret na serwerze, kilka osobnych kroków (ryzyko pół-usuniętego konta), nowa infrastruktura.

## Projekt

### Baza
- Kolumny historii odwołujące się do osoby stają się **opcjonalne** z `on delete set null`: `loans.borrower_id`, `loans.note_updated_by`, `issues.reporter_id`, `activity_events.actor_id`, `invitations.invited_by`, `invite_links.created_by`. `null` = „Usunięty użytkownik”.
- `public.delete_account(p_confirm text) returns jsonb`, `security definer`, `set search_path = ''`, `revoke ... from public, anon`, `grant execute ... to authenticated`. Kroki w jednej transakcji, z blokadami jak w innych RPC (najpierw członkostwa studia, potem reszta):
  1. Brak `auth.uid()` → `NOT_AUTHENTICATED`.
  2. Otwarte wypożyczenia tej osoby → `{ok:false, error:'HAS_LOANS'}` (lista sprzętu klient zna z danych).
  3. Osoba w studiu:
     - jedyna osoba → `p_confirm` musi równać się nazwie studia (porównanie po `trim`, z rozróżnianiem wielkości liter) → usunięcie studia. **Uwaga (kontrola wykonawcy):** `loans`, `issues`, `activity_events` nie mają FK do `workspaces` (tylko złożone FK do `assets` bez `on delete`) — trzeba je usunąć jawnie, w kolejności, przed `workspaces` (wybór wykonawcy: jawne `delete` w funkcji; bez zmiany FK). Test C musi mieć studio z wypożyczeniami, usterkami i zdarzeniami;
     - inaczej `p_confirm` musi równać się `USUŃ`;
     - jedyny admin przy innych członkach → awans osoby z najwcześniejszym `created_at` (remis: najmniejsze `user_id`).
     - Zły tekst → `{ok:false, error:'CONFIRM_MISMATCH'}`.
  4. Osoba bez studia → `p_confirm` = `USUŃ`.
  5. Usunięcie **wszystkich** zaproszeń wysłanych **na adres tej osoby** (`invitations` z jej e-mailem, dowolny status, dowolne studio) — e-mail to dane osobowe (decyzja Claude). Zaproszenia i link utworzone przez tę osobę zostają ważne (należą do studia), z „Usunięty użytkownik” jako twórcą (decyzja Claude).
  5a. W `activity_events.payload` usunięcie pola `onBehalfOf`, gdy wskazuje tę osobę (decyzja Claude).
  6. `delete from auth.users where id = auth.uid()` (kaskada: `profiles`, `memberships`; historia → `null`).
  7. Zmiany na żywo: istniejące wyzwalacze sygnałów na `memberships`/`profiles` (`20261202000012_realtime_signals.sql`) już zgłaszają zmianę — bez osobnego sygnału; test sprawdza, że sygnał powstaje (decyzja Claude).
  - Awans w B tylko gdy usuwana osoba jest **jedynym** adminem; przy innych adminach zwykłe usunięcie.
  - Osoba wcześniej usunięta z zespołu („Były członek zespołu”), która potem usuwa konto, w starej historii staje się „Usunięty użytkownik” — zamierzone.
  - Awatary to gotowe wzory (`avatar_key`), brak plików do sprzątania.
  - Zwraca `{ok:true}` (dla C także `workspaceDeleted:true`).
- Migracja `20261208000022_delete_account.sql`; testy `supabase/tests/16_delete_account.test.sql`.

### Aplikacja
- Dane: `null` w polach osoby → etykieta **„Usunięty użytkownik”** (stała obok `FORMER_MEMBER` w `src/ui/actorName.ts`; `FORMER_MEMBER` zostaje dla osób, które opuściły zespół). Typy domeny dopuszczają `null`.
- Store/auth: akcja `deleteAccount(confirm)` → RPC → przy sukcesie wylogowanie lokalne i flaga komunikatu na ekranie logowania; mapowanie błędów `HAS_LOANS`, `CONFIRM_MISMATCH` na polskie komunikaty.
- `TopBar`: przycisk avatara otwiera menu (wzorzec „menu button”: `aria-haspopup`, `aria-expanded`, strzałki, Enter, Esc, klik poza zamyka, fokus wraca na przycisk). Tylko w trybie online.
- `DeleteAccountDialog`: stany A/B/C/D wg makiety; przycisk aktywny dopiero przy poprawnym tekście; liczba sprzętów i nazwa studia z danych; następca (B) wyliczany w kliencie tylko do wyświetlenia (serwer decyduje).
- Wygląd zgodny z makietą i istniejącymi oknami (`action-dialog`).

## Plan

### Task 1 — baza: kolumny opcjonalne + `delete_account` + pgTAP
- Migracja `20261208000022_delete_account.sql` (zmiany kolumn, funkcja, granty).
- `16_delete_account.test.sql`: A członek → konto usunięte, historia `null`, studio i sprzęt zostają; B jedyny admin → najstarszy członek adminem; C jedyna osoba → studio usunięte (pokój, sprzęt, zaproszenia); D otwarte wypożyczenie → `HAS_LOANS`, nic nie zmienione; zły tekst → `CONFIRM_MISMATCH`, nic nie zmienione; zaproszenia na e-mail osoby usunięte; inne studia nietknięte; `anon` bez EXECUTE; osoba bez studia.
- Pełne `db:test` lokalnie. Do chmury dopiero za zgodą, **przed** wdrożeniem aplikacji.

### Task 2 — dane i wyświetlanie „Usunięty użytkownik”
- Typy i mapowanie wierszy (`src/data/mapRows.ts` i in.) dopuszczają `null`; „Usunięty użytkownik” w dzienniku, karcie sprzętu (historia, notatka), usterkach, zaproszeniach; testy.

### Task 3 — akcja usunięcia w store/auth
- `deleteAccount(confirm)`, mapowanie błędów, wylogowanie po sukcesie, komunikat na ekranie logowania; testy (z mockiem RPC jak w istniejących testach online).

### Task 4 — menu pod avatarem
- `TopBar` + nowy komponent menu; „Edytuj profil” otwiera dotychczasowy `ProfileDialog`; „Usuń konto” otwiera okno z Task 5; dostępność z klawiatury; testy.

### Task 5 — okno „Usuń konto”
- `DeleteAccountDialog` (stany A/B/C/D, wpisywanie potwierdzenia, „Pokaż na liście” przełącza na LISTĘ z filtrem/zaznaczeniem), testy.

### Task 6 — E2E, dokumentacja, sprawdzenie
- `e2e/delete-account.e2e.mjs` + `npm run e2e:delete-account`: członek z pobranym sprzętem (blokada) → zwrot → usunięcie → ekran logowania z komunikatem; admin widzi „Usunięty użytkownik” w aktywności; jedyny admin przekazuje rolę; jedyna osoba usuwa studio.
- Uruchomienie pozostałych E2E (team, data, notes); zrzuty okna w 4 stanach do porównania z makietą.
- `docs/PROGRESS.md` (sekcja + kolejność wdrożenia: migracja przed aplikacją), `docs/UTRZYMANIE.md` (co usuwa funkcja).
