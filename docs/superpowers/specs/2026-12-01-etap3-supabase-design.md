# Gear Room — Etap 3: fundament danych (Supabase), organizacje i izolacja danych

## Kontekst
Dziś aplikacja działa wyłącznie lokalnie: Zustand z persist w localStorage, symulowani użytkownicy „Ola” i „Kuba” wybierani z listy. Etap 3 z PRD (F01 · P0, „obce dane są niedostępne”) wprowadza prawdziwe konta i wspólne dane.

Docelowy scenariusz użytkownika:
- Mateusz, Piotrek i Albert są w jednej organizacji i widzą ten sam pokój.
- Ania i Ola są w innej organizacji i mają swój pokój.
- Bartek ma tylko swój pokój.

Decyzje użytkownika (2026-12-01):
- **Jedna organizacja na osobę**, bez przełącznika.
- **Dołączanie na dwa sposoby:** zaproszenie na e-mail oraz link/kod do udostępnienia.
- **Logowanie e-mailem i hasłem.**
- **Supabase lokalnie** na czas budowy, projekt w chmurze później.

## Model (rekomendacja)
- **`workspaces`** (organizacja, wg PRD) z jednym pokojem (`rooms`, ograniczenie v1 z PRD).
- **`memberships`** (user, workspace, rola `admin`/`member`), z **unikalnym `user_id`**: baza wymusza jedną organizację na osobę.
- **Bartek** to workspace z jednym członkiem. Nie ma osobnego mechanizmu.
- **Wszystkie dane pokoju** (fixtures, slots, assets, loans, issues, activity_events) mają `workspace_id`. Model odwzorowuje typy z `gearroom/src/domain/types.ts`.
- **Izolacja przez RLS** w Postgresie: czytać wolno tylko wiersze z workspace, którego jesteś członkiem.
  - Zapis bezpośrednio do tabel jest zablokowany.
  - Wszystkie zmiany idą przez **funkcje RPC** (`security definer`): `checkout_asset`, `return_asset`, `report_issue`, `resolve_issue`, `save_layout`, `create_asset`, `update_asset`, `archive_asset`.
  - Funkcje odwzorowują obecne czyste reguły z `src/domain/rules.ts`, `layout.ts` i `catalog.ts`: te same kody błędów, idempotencja po `operationId`, optymistyczna wersja układu `layoutVersion`. Dodatkowo sprawdzają członkostwo i rolę.
  - Atomowość w bazie rozwiązuje wyścig dwóch osób pobierających ten sam sprzęt (PRD §06).
- **Onboarding po zalogowaniu:**
  - Jest członkostwo: od razu pokój organizacji.
  - Jest oczekujące zaproszenie na ten e-mail: ekran „Dołącz do {organizacja}”.
  - Nie ma ani jednego, ani drugiego: ekran „Utwórz organizację” (nazwa), po którym użytkownik zostaje adminem z pustym pokojem 8×6. To ścieżka Bartka.
  - Ekran „Mam kod/link” jest dostępny zawsze.
- **Zaproszenia:**
  - **E-mail:** admin wpisuje adres i rolę. Powstaje rekord w `invitations` (pending/accepted/revoked, wygasa po 7 dniach) i wysyłka linku. Lokalnie maile trafiają do wbudowanej skrzynki testowej Supabase (Mailpit). W chmurze wysyła je wbudowany e-mail Supabase. Dołącza tylko osoba zalogowana na wskazany adres.
  - **Link/kod:** `invite_links` z tokenem, rolą `member`, datą wygaśnięcia i możliwością unieważnienia lub wygenerowania nowego. Ktoś, kto już należy do organizacji, dostaje czytelny błąd „Należysz już do organizacji X”.
- **Zakładka „Zespół”** (nowa zakładka w górnym pasku, obok EXPLORE / LISTA / AKTYWNOŚĆ) jest widoczna dla wszystkich członków. Moja propozycja: każdy widzi, kto ma jaki sprzęt, a zarządzanie zostaje u admina.
  - **Lista członków.** Każdy wiersz ma:
    - **avatar**, imię, e-mail i rolę;
    - **listę sprzętu, który ta osoba ma teraz pobrany**: nazwa, kod GR-…, od kiedy. Klik w pozycję otwiera kartę sprzętu i podświetla jego slot w 3D. Gdy nic nie pobrała, wiersz pokazuje „—”.
    
    Lista sprzętu pochodzi z aktywnych `loans` w tym workspace i z obecnego selektora sprzętu (`selectors.ts`).
  - **Akcje admina:** zmiana roli, usunięcie członka, oczekujące zaproszenia (cofnij), link/kod (kopiuj / unieważnij).
    - Nie można usunąć ani zdegradować ostatniego admina.
    - Usunięcie osoby, która ma pobrany sprzęt, jest zablokowane z komunikatem „Najpierw zwróć sprzęt: …”. Admin może zrobić zwrot w jej imieniu, bo ma takie prawo wg PRD.
- **Avatar:**
  - **Domyślny (3d):** generowany z inicjałów, bez zewnętrznych usług. Kwadratowa etykieta w stylu techwear: inicjały w JetBrains Mono, tło i ramka z tokenów. Kolor tła jest wyliczany deterministycznie z id użytkownika z ograniczonej palety pasującej do motywu. Ten sam avatar pojawia się w górnym pasku i w historii zdarzeń.
  - **Własne zdjęcie (3e, osobno, później):** wgranie w ustawieniach profilu do Supabase Storage (bucket `avatars`).
    - Każdy wgrywa tylko swoje zdjęcie, a członkowie tego samego workspace mogą je oglądać (RLS na Storage).
    - Przed wysłaniem zdjęcie jest przycinane do kwadratu i zmniejszane w przeglądarce (np. 256 px), z limitem rozmiaru i tylko JPG/PNG/WebP.
    - „Usuń zdjęcie” wraca do avatara z inicjałów.
- **Klient:**
  - Nowa warstwa `src/data/` (supabase-js) wczytuje dane workspace do obecnego store'a. Akcje store'a wołają RPC zamiast lokalnych reguł, a UI zmienia się minimalnie.
  - Przełącznik użytkowników „Ola/Kuba” i „Reset demo” znikają w trybie z kontem.
  - **Tryb demo offline zostaje**, gdy brak `VITE_SUPABASE_URL` (obecne zachowanie i testy bez zmian).
  - Po każdej akcji aplikacja wczytuje stan ponownie. Aktualizacje na żywo (Realtime) to etap 4 wg PRD.
- **Nowe ekrany:** Logowanie / Rejestracja / Reset hasła, Utwórz organizację, Dołącz (kod lub zaproszenie), Zespół (admin). Styl jak reszta (techwear, etykiety).

## Wymaganie wstępne (zrobisz sam)
Na Macu nie ma Dockera, a lokalny Supabase go wymaga. Zainstaluj **OrbStack** (lżejszy, polecany na Maca) albo **Docker Desktop** i uruchom go. Supabase CLI dodam jako zależność deweloperską projektu (`npx supabase`), bez instalacji globalnej. Projekt w chmurze założysz sam na supabase.com, kiedy zdecydujemy o udostępnieniu.

## Podział na podetapy (każdy osobny plan → subagenci → PR)
1. **3a — baza:** migracje SQL (tabele, indeksy, RLS, RPC), seed z dwiema organizacjami i Bartkiem, testy pgTAP (`supabase test db`):
   - izolacja: Ania nie widzi ani nie zmienia niczego ze Studia A, Bartek widzi tylko swój pokój;
   - reguły transakcji;
   - unikalność członkostwa;
   - zaproszenia i link.
2. **3b — konta i onboarding:** supabase-js, ekrany logowania, rejestracji i resetu hasła, utworzenie organizacji, dołączenie przez zaproszenie i kod, ochrona tras, tryb demo bez env.
3. **3c — dane w aplikacji:** `src/data/`, wczytanie workspace do store'a, akcje → RPC, mapowanie błędów na istniejące `errorMessage`, stany ładowania i błędu sieci.
4. **3d — zespół:** zakładka „Zespół” (członkowie z pobranym sprzętem, domyślne avatary z inicjałów, role, zaproszenia, link), Mailpit lokalnie.
5. **3e — zdjęcie profilowe:** ustawienia profilu (imię, zdjęcie), Supabase Storage z RLS, przycinanie i zmniejszanie w przeglądarce.

Każdy podetap przechodzi przez: spec → plan → subagenci z recenzją → końcowa recenzja (opus) → PR. Scalam tylko na Twoją decyzję.

## Krytyczne pliki
- **Nowe:** `supabase/migrations/*.sql`, `supabase/tests/*.sql`, `supabase/seed.sql`, `gearroom/src/data/*`, `gearroom/src/auth/*`, `gearroom/src/ui/{Login,Onboarding,Team}*`.
- **Zmieniane:** `gearroom/src/store/useGearStore.ts` (źródło danych, akcje → RPC), `gearroom/src/ui/TopBar.tsx` (użytkownik i wylogowanie zamiast przełącznika), `gearroom/src/App.tsx` / `main.tsx` (bramka logowania).
- **Wykorzystane:** reguły z `src/domain/*` jako wzorzec i źródło przypadków testowych dla RPC, `errorMessage` i `layoutIssueMessage` w store, `useModalDialog` / `ConfirmDialog` dla nowych okien.

## Weryfikacja
- `supabase test db`: testy pgTAP dla scenariusza Mateusz/Piotrek/Albert, Ania/Ola i Bartek (izolacja odczytu i zapisu) oraz dla reguł transakcji.
- `npm test`, `npm run build` i `npm run lint`. Istniejące testy w trybie demo bez zmian.
- E2E w przeglądarce (Playwright, lokalny Supabase):
  - trzy konta w Studiu A widzą ten sam pokój;
  - zmiana zrobiona przez Piotrka jest widoczna u Mateusza po odświeżeniu;
  - Ania nie widzi Studia A;
  - Bartek zakłada swój workspace;
  - zaproszenie z Mailpit i dołączenie przez link działają;
  - w zakładce „Zespół” przy Piotrku widać sprzęt, który pobrał, a po zwrocie lista się czyści;
  - avatar z inicjałów jest ten sam w pasku, w zespole i w historii (3e: wgrane zdjęcie widzą tylko członkowie tej samej organizacji);
  - druga organizacja dla tej samej osoby jest odrzucona.
