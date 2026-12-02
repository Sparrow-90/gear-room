# Etap 3b — konta i onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Użytkownik może się zarejestrować (e-mail + hasło, potwierdzenie e-mailem), zalogować, zresetować hasło i wylogować. Po zalogowaniu bez organizacji widzi onboarding: przyjęcie oczekującego zaproszenia, utworzenie organizacji albo dołączenie kodem lub linkiem. Członek organizacji trafia do aplikacji. Bez skonfigurowanego Supabase aplikacja działa jak dziś (tryb demo).

**Architecture:**
- Moduł `src/auth/` z klientem supabase-js (pojedyncza instancja, `null` bez env), osobnym store'em Zustand `useAuthStore` (sesja, profil, członkostwo, fazy) i bramką `AuthGate` w `App.tsx`.
- Ekrany logowania i onboardingu w `src/ui/auth/` w stylu techwear.
- Onboarding korzysta z RPC z 3a: `create_workspace`, `pending_invitations`, `accept_invitation`, `join_with_code`.
- Dane pokoju w tym podetapie nadal są lokalne (demo). Podłączenie do bazy to 3c, a do tego czasu aplikacja po zalogowaniu pokazuje pasek „Tryb przejściowy”.

**Tech Stack:** React 19 + TS, Zustand 5, `@supabase/supabase-js` 2.x (jedyna nowa zależność), Vitest + RTL (klient Supabase mockowany), Playwright (E2E na lokalnym Supabase i Mailpit).

**Spec:** `docs/superpowers/specs/2026-12-01-etap3-supabase-design.md` (sekcje Onboarding, Zaproszenia, Klient). Baza: `gearroom/supabase/migrations/*` (RPC i kody błędów opisane w `docs/PROGRESS.md`, sekcja Etap 3a).

## Global Constraints
- Kod w `gearroom/`, branch `feat/stage3b-auth`. Polecenia `npm` z `gearroom/`. Supabase startuj **tylko** przez `npm run db:start` i nigdy go nie zatrzymuj.
- **Konfiguracja klienta:**
  - zmienne `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY` są w `gearroom/.env.local` (gitignored przez `*.local`);
  - commitowany `gearroom/.env.example` ma wartości dla lokalnego stacku (`http://127.0.0.1:54321` i lokalny klucz publishable z `npx supabase status`);
  - brak którejkolwiek zmiennej oznacza **tryb demo** (dzisiejsze zachowanie, wszystkie obecne testy bez zmian).
- **Konfiguracja auth** (`gearroom/supabase/config.jsonc`):
  - `site_url` `http://localhost:5173`;
  - `additional_redirect_urls` `["http://localhost:5173", "http://127.0.0.1:5173"]`;
  - `minimum_password_length` `8`;
  - potwierdzanie e-maila zostaje włączone.
- **Teksty UI** (po polsku, dokładnie):
  - tytuły ekranów: `LOGOWANIE`, `REJESTRACJA`, `RESET HASŁA`, `NOWE HASŁO`, `SPRAWDŹ SKRZYNKĘ`, `DOŁĄCZ DO ORGANIZACJI`, `UTWÓRZ ORGANIZACJĘ`;
  - przyciski: `Zaloguj się`, `Załóż konto`, `Wyślij link`, `Ustaw hasło`, `Dołącz`, `Utwórz`, `Wyloguj`;
  - linki: `Nie masz konta? Zarejestruj się`, `Masz konto? Zaloguj się`, `Nie pamiętasz hasła?`;
  - pasek przejściowy: `Tryb przejściowy: dane pokoju są jeszcze lokalne (demo). Podłączenie do bazy w kolejnym kroku.`
- **Komunikaty błędów** (mapowanie kodów auth i RPC, `role="alert"`):
  - `invalid_credentials` → `Nieprawidłowy e-mail lub hasło.`
  - `email_not_confirmed` → `Potwierdź adres e-mail — link wysłaliśmy na Twoją skrzynkę.`
  - `user_already_exists` → `Konto z tym adresem już istnieje. Zaloguj się.`
  - `weak_password` → `Hasło musi mieć co najmniej 8 znaków.`
  - `over_email_send_rate_limit` / `over_request_rate_limit` → `Za dużo prób. Spróbuj za chwilę.`
  - błąd sieci → `Brak połączenia z serwerem. Spróbuj ponownie.`
  - RPC `ALREADY_MEMBER` → `Należysz już do organizacji.`
  - RPC `INVITE_INVALID` → `Zaproszenie lub kod jest nieważny albo wygasł.`
  - RPC `EMPTY_NAME` → `Podaj nazwę organizacji.`
  - RPC `INVALID_INPUT` → `Nazwa może mieć najwyżej 80 znaków.`
  - inne → `Coś poszło nie tak. Spróbuj ponownie.`
- **Link zaproszenia:**
  - format `http://localhost:5173/?join=<token>`;
  - token jest zapisywany w `sessionStorage` (`gearroom-join-token`, odczyt i zapis w try/catch) i przetrwa rejestrację oraz logowanie;
  - na ekranie onboardingu wypełnia pole kodu i od razu proponuje „Dołącz”;
  - po udanym dołączeniu albo błędzie `INVITE_INVALID` token jest usuwany, a parametr znika z URL (`history.replaceState`).
- **Formularze:**
  - natywne `<form>`, `<label>` przy każdym polu, `autocomplete` (`email`, `current-password`, `new-password`, `name`, `organization`);
  - przycisk główny `disabled` na czas żądania;
  - błąd zostawia wpisane dane;
  - fokus na pierwszym polu po otwarciu ekranu i na komunikacie błędu po błędzie.
- **Style** tylko z tokenów (`src/styles/tokens.css`), układ „etykiety” jak `AssetCard`. Na telefonie (`MOBILE_QUERY`) pełna szerokość z marginesem 16 px, bez poziomego przewijania.
- **Hasło i sekrety:** hasła nie są nigdzie logowane ani trzymane w store. Sesją zarządza supabase-js (localStorage). Klucz `publishable` jest publiczny z założenia. Klucze `secret` i `service_role` nigdy nie trafiają do kodu klienta.

## Review Focus
1. **Odświeżenie strony przy zalogowanym użytkowniku:** brak migania ekranu logowania. Faza `loading` aż do odczytu sesji i członkostwa. Test w Task 2.
2. **Link `?join=` otwarty bez konta:** token przetrwa rejestrację, potwierdzenie e-maila w innej karcie i logowanie, a potem dołączenie działa. Test w Task 3 (jednostkowy) i Task 4 (E2E).
3. **Wylogowanie w trakcie trybu budowy albo z otwartym oknem:** wylogowanie czyści sesję i wraca do logowania. Lokalny draft budowy nie wycieka do następnego użytkownika (`exitBuild`, reset widoku). Test w Task 2.
4. **Wygasła sesja lub błąd sieci przy odczycie członkostwa:** czytelny błąd z przyciskiem „Spróbuj ponownie”, bez białego ekranu. Test w Task 2.
5. **Tryb demo:** bez env nie ma żadnego żądania sieciowego do Supabase, a wszystkie istniejące testy przechodzą bez zmian. Test w Task 1.

---

### Task 1: Klient Supabase, konfiguracja i store sesji

**Files:**
- Create: `gearroom/src/auth/supabaseClient.ts`, `gearroom/src/auth/useAuthStore.ts`, `gearroom/src/auth/errors.ts`, `gearroom/.env.example`, `gearroom/.env.local` (niecommitowany)
- Modify: `gearroom/package.json` (`@supabase/supabase-js`). Config auth (`config.jsonc`) jest już ustawiony przez koordynatora, a stack został zrestartowany.
- Test: `gearroom/src/auth/useAuthStore.test.ts`, `gearroom/src/auth/errors.test.ts`

**Interfaces:**
- Produces:
  - `export const supabase: SupabaseClient | null`, budowany z `import.meta.env`, `null` w trybie demo;
  - `export function isDemoMode(): boolean`;
  - `type AuthPhase = 'demo' | 'loading' | 'signedOut' | 'recovery' | 'onboarding' | 'member' | 'error'`;
  - `interface Membership { workspaceId: string; workspaceName: string; role: 'admin' | 'member' }`;
  - `useAuthStore` ze stanem `{ phase, session: Session | null, profile: { id, email, displayName } | null, membership: Membership | null, error: string | null }` i akcjami `init(): Promise<void>` (subskrypcja `onAuthStateChange`, idempotentna), `refreshMembership(): Promise<void>`, `signIn(email, password)`, `signUp(email, password, name)`, `requestPasswordReset(email)`, `updatePassword(password)`, `signOut()`.
    - Akcje zwracają `Promise<{ ok: true } | { ok: false; message: string }>`, gdzie `message` jest już po polsku.
    - Członkostwo jest czytane przez `select` z `memberships` join `workspaces(name)` dla `auth.uid()`.
  - `export function authErrorMessage(err: unknown): string` oraz `rpcErrorMessage(code: string): string`, z mapowaniem z Global Constraints.

- [ ] **Step 1: Testy** (klient mockowany przez `vi.mock('./supabaseClient')`):
  - `isDemoMode()` jest prawdą bez env, a `init()` w trybie demo ustawia `phase: 'demo'` bez wywołań klienta;
  - z sesją i członkostwem: `phase` przechodzi `loading` → `member`, a `membership` ma `workspaceName`;
  - z sesją bez członkostwa: `onboarding`;
  - bez sesji: `signedOut`;
  - zdarzenie `PASSWORD_RECOVERY`: `recovery`;
  - błąd przy odczycie członkostwa: `error` z `Brak połączenia z serwerem. Spróbuj ponownie.`, a `refreshMembership()` po naprawie daje `member`;
  - `signIn` z błędem `invalid_credentials`: `{ ok: false, message: 'Nieprawidłowy e-mail lub hasło.' }`;
  - `signOut()` czyści `session`, `profile` i `membership` oraz wywołuje `useGearStore.getState().exitBuild()`;
  - `errors.test.ts`: każdy kod z Global Constraints daje dokładny tekst, a nieznany kod daje tekst domyślny.
- [ ] **Step 2:** `npm test -- auth`. Oczekiwane: FAIL.
- [ ] **Step 3:** Implementacja.
  - `npm install @supabase/supabase-js`.
  - `.env.example` oraz `.env.local` z wartościami z `npx supabase status -o env`.
  - Nie zmieniaj `config.jsonc` i nie zatrzymuj stacku.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(auth): supabase client, auth store and error messages`.

---

### Task 2: Bramka AuthGate i ekrany konta (logowanie, rejestracja, reset hasła)

**Files:**
- Create: `gearroom/src/auth/AuthGate.tsx`, `gearroom/src/ui/auth/AuthScreen.tsx`, `gearroom/src/ui/auth/AuthScreen.css`
- Modify: `gearroom/src/App.tsx` (owinięcie w `AuthGate`), `gearroom/src/ui/TopBar.tsx` (w trybie z kontem: e-mail lub imię i przycisk `Wyloguj` zamiast przełącznika użytkowników i `RESET DEMO`), `gearroom/src/ui/AppShell.tsx` (pasek przejściowy, gdy `phase === 'member'`)
- Test: `gearroom/src/auth/AuthGate.test.tsx`, `gearroom/src/ui/auth/AuthScreen.test.tsx`, aktualizacja `gearroom/src/ui/TopBar.test.tsx`

**Interfaces:**
- Consumes: `useAuthStore`, `isDemoMode`, `authErrorMessage` z Task 1.
- Produces:
  - `AuthGate({ children })` renderuje według fazy:
    - `demo` lub `member`: `children`;
    - `loading`: ekran z napisem `Ładowanie…` (`role="status"`);
    - `signedOut`: `AuthScreen`;
    - `recovery`: `AuthScreen` w trybie `NOWE HASŁO`;
    - `onboarding`: `OnboardingScreen` (Task 3; w tym tasku placeholder `DOŁĄCZ DO ORGANIZACJI`);
    - `error`: komunikat oraz przyciski `Spróbuj ponownie` i `Wyloguj`.
  - `AuthScreen` ma tryby `login | register | reset | newPassword`:
    - rejestracja: pola Imię, E-mail, Hasło (min. 8), z `options.data.name` i `emailRedirectTo: location.origin`;
    - po rejestracji ekran `SPRAWDŹ SKRZYNKĘ` z adresem i tekstem `Kliknij link w wiadomości, aby potwierdzić konto.`;
    - reset: `resetPasswordForEmail(email, { redirectTo: location.origin })`, potem `SPRAWDŹ SKRZYNKĘ`.

- [ ] **Step 1: Testy:**
  - `AuthGate`: każda faza renderuje właściwy ekran;
  - `loading` nie pokazuje formularza logowania (Review Focus 1);
  - `error` pokazuje komunikat, a `Spróbuj ponownie` wywołuje `refreshMembership`;
  - `AuthScreen`:
    - logowanie wysyła e-mail i hasło, a błąd pokazuje alert z tekstem i nie czyści pól;
    - przycisk jest `disabled` w trakcie wysyłania;
    - przełączanie trybów linkami;
    - rejestracja kończy się ekranem `SPRAWDŹ SKRZYNKĘ` z adresem;
    - hasło 7-znakowe jest blokowane przed wysłaniem komunikatem `Hasło musi mieć co najmniej 8 znaków.`;
    - tryb `newPassword` wywołuje `updatePassword`;
  - `TopBar` w trybie z kontem: brak selecta użytkowników i `RESET DEMO`, jest `Wyloguj`, który wywołuje `signOut` (Review Focus 3: z aktywnym trybem budowy draft znika);
  - tryb demo: `TopBar` bez zmian (istniejące testy przechodzą).
- [ ] **Step 2:** `npm test`. Oczekiwane: nowe testy FAIL.
- [ ] **Step 3:** Implementacja. `App.tsx`: `init()` wywoływane raz w `useEffect` w `AuthGate`.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(auth): auth gate with login, sign-up and password reset screens`.

---

### Task 3: Onboarding — zaproszenia, nowa organizacja, kod i link

**Files:**
- Create: `gearroom/src/ui/auth/OnboardingScreen.tsx`, `gearroom/src/auth/joinToken.ts`
- Modify: `gearroom/src/auth/AuthGate.tsx` (prawdziwy `OnboardingScreen` zamiast placeholdera), `gearroom/src/main.tsx` lub `AuthGate` (przechwycenie `?join=` przy starcie)
- Test: `gearroom/src/ui/auth/OnboardingScreen.test.tsx`, `gearroom/src/auth/joinToken.test.ts`

**Interfaces:**
- Consumes: `useAuthStore.refreshMembership`, `rpcErrorMessage` (Task 1), RPC `pending_invitations`, `accept_invitation(p_invitation_id)`, `create_workspace(p_name)`, `join_with_code(p_token)`.
- Produces:
  - `captureJoinToken(url: URL): void`: zapis do `sessionStorage` i `replaceState` bez parametru;
  - `readJoinToken(): string | null`;
  - `clearJoinToken(): void`.
  - `OnboardingScreen` ma trzy sekcje w tej kolejności:
    1. **Zaproszenia** (gdy są): lista `{workspace_name} · {rola}` z przyciskiem `Dołącz`.
    2. **Mam kod lub link:** pole `Kod zaproszenia` i przycisk `Dołącz`. Pole przyjmuje sam token albo cały link i wyciąga z niego `join`. Jest wstępnie wypełnione tokenem z `readJoinToken()`.
    3. **Utwórz organizację:** pole `Nazwa organizacji` (`maxLength` 80) i przycisk `Utwórz`.
    
    Sukces dowolnej akcji wywołuje `refreshMembership()`, co przenosi do aplikacji.

- [ ] **Step 1: Testy:**
  - `joinToken`: `captureJoinToken(new URL('http://x/?join=abc&view=list'))` zapisuje `abc` i usuwa tylko `join` z URL;
  - `readJoinToken` z niedostępnym `sessionStorage` (rzuca wyjątek) zwraca `null` bez błędu;
  - `OnboardingScreen`:
    - lista zaproszeń z `pending_invitations`, a `Dołącz` wywołuje `accept_invitation` z id i potem `refreshMembership`;
    - kod wklejony jako pełny link `http://localhost:5173/?join=tok123` wysyła `join_with_code('tok123')`;
    - token z `sessionStorage` wypełnia pole przy starcie (Review Focus 2);
    - `INVITE_INVALID` daje alert `Zaproszenie lub kod jest nieważny albo wygasł.` i usuwa zapisany token;
    - `ALREADY_MEMBER` daje alert `Należysz już do organizacji.` i wywołuje `refreshMembership`;
    - `create_workspace` z pustą nazwą jest blokowane po stronie UI, a `EMPTY_NAME` z serwera daje alert;
    - sukces `create_workspace('Studio Z')` wywołuje `refreshMembership`.
- [ ] **Step 2:** `npm test`. Oczekiwane: nowe testy FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(auth): onboarding — invitations, create organisation, join by code or link`.

---

### Task 4: E2E na lokalnym Supabase i dokumentacja

**Files:**
- Create: `gearroom/e2e/auth.e2e.mjs` (Playwright z `playwright-core` dostępnym w npx cache; skrypt uruchamiany ręcznie, nie w `npm test`)
- Modify: `gearroom/package.json` (skrypt `e2e:auth`), `docs/PROGRESS.md`

**Interfaces:**
- Consumes: wszystko powyżej. Działający `npm run dev` na porcie 5173 z `.env.local`, lokalny Supabase i Mailpit API `http://127.0.0.1:54324/api/v1/messages`.

- [ ] **Step 1:** Skrypt E2E (headless Chromium, swiftshader jak w `scratchpad/models.mjs`). Scenariusze:
  1. Logowanie `mateusz@studio-a.test` / `gearroom-dev`: aplikacja z paskiem przejściowym, w górnym pasku `Mateusz` i `Wyloguj`. Wyloguj wraca do `LOGOWANIE`.
  2. Błędne hasło: alert `Nieprawidłowy e-mail lub hasło.`
  3. Rejestracja `e2e-<timestamp>@nowa.test`:
     - ekran `SPRAWDŹ SKRZYNKĘ`;
     - link potwierdzający z Mailpit;
     - wejście w link loguje i pokazuje onboarding;
     - `Utwórz` „Studio E2E” prowadzi do aplikacji.
  4. Link zaproszenia:
     - Mateusz w psql przez `docker exec` albo przez RPC jako zalogowany admin w skrypcie tworzy link (`create_invite_link`);
     - nowa rejestracja w karcie otwartej z `?join=<token>`;
     - po potwierdzeniu e-maila pole kodu jest wypełnione;
     - `Dołącz` prowadzi do aplikacji jako członek Studia A.
  5. Reset hasła `ola@studio-b.test`:
     - mail w Mailpit;
     - link otwiera `NOWE HASŁO`;
     - ustawienie nowego hasła, potem logowanie nowym hasłem.
     
     Na koniec przywróć `gearroom-dev` przez `updatePassword` albo uruchom `npx supabase db reset`, żeby seed był znowu spójny.
  6. Odświeżenie strony zalogowanego użytkownika: brak ekranu logowania (Review Focus 1).
  
  Skrypt kończy się kodem ≠ 0 przy błędzie i drukuje listę błędów konsoli.
- [ ] **Step 2:** `npm run dev` jest już uruchomiony na 5173 (jeśli nie: `npm run dev -- --port 5173 --strictPort` w tle). Uruchom `npm run e2e:auth`. Oczekiwane: wszystkie scenariusze OK, zero błędów konsoli.
- [ ] **Step 3:** Zrzuty ekranów `LOGOWANIE`, `REJESTRACJA`, `SPRAWDŹ SKRZYNKĘ`, onboardingu (desktop 1440×900 i telefon 375×812) w `/private/tmp/claude-502/-Users-mateusz-wrobel-Documents-GitHub-Sparrow-90-Gear-room/0d165406-74b5-4790-9c23-d178433c24c0/scratchpad/auth/`.
- [ ] **Step 4:** `docs/PROGRESS.md`, sekcja „Etap 3b — konta i onboarding (gałąź `feat/stage3b-auth`)”:
  - jak uruchomić z kontem (`.env.local` z `.env.example`);
  - tryb demo bez env;
  - gdzie są maile (Mailpit);
  - konta testowe;
  - `npm run e2e:auth`;
  - pasek przejściowy do 3c.
- [ ] **Step 5:** `npm test && npm run build && npm run lint`. Oczekiwane: PASS. Commit `test(auth): e2e for sign-up, login, reset and join link; docs`.
