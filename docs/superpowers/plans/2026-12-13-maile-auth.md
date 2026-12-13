# Maile konta (styl „Metka”, linki na domenie Gear Room): plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polskie, firmowe maile „potwierdź adres” i „reset hasła”, których przyciski prowadzą na `/potwierdz` i `/nowe-haslo` w Gear Room, gdzie aplikacja sama potwierdza link (`verifyOtp`).

**Architecture:** `main.tsx` przechwytuje link z maila jeszcze przed renderem (moduł `emailLink.ts`, jak `joinToken.ts`): zapisuje token zaproszenia z `next`, czyści adres i odkłada `token_hash`. `useAuthStore.init` zużywa odłożony link przez `verifyOtp` przed `getSession`. Istniejące zdarzenia `SIGNED_IN` / `PASSWORD_RECOVERY` prowadzą dalej starą ścieżką, a błąd daje nową fazę `linkError` z ekranem „LINK NIEAKTUALNY”. Szablony HTML są w repo, lokalnie podpięte w `config.jsonc`, a do chmury wklejane w panelu.

**Tech Stack:** React 19 + TypeScript + Vite, zustand, `@supabase/supabase-js` (auth-js `verifyOtp`), Vitest + Testing Library, Playwright (`e2e/*.mjs`), Supabase CLI (Mailpit), Vercel.

**Spec:** `docs/superpowers/specs/2026-12-13-maile-auth-design.md` · makieta: `docs/mockups/2026-12-13-maile-metka.html`

Wszystkie ścieżki kodu są względem `gearroom/`. Polecenia uruchamiaj z `gearroom/`.

## Global Constraints

- Gałąź `feat/email-templates`; commit po każdym zadaniu; bez push/PR bez prośby użytkownika.
- Ścieżki: `/potwierdz` (typ `email`) i `/nowe-haslo` (typ `recovery`), także ze slashem na końcu i z podwójnym ukośnikiem na początku (`//potwierdz`).
- Link potwierdzenia: `{{ .SiteURL }}/potwierdz?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}`; link resetu: `{{ .SiteURL }}/nowe-haslo?token_hash={{ .TokenHash }}&type=recovery`.
- Z `next` aplikacja bierze **tylko** parametr `join`; nigdy nie przekierowuje pod `next`.
- `verifyOtp` od razu po otwarciu strony (decyzja 5), raz na załadowanie strony, przed `getSession`; bez CAPTCHA.
- Nieudane `verifyOtp`: typ `email` + istniejąca sesja → normalna ścieżka (settle); typ `email` bez sesji → `linkError`; typ `recovery` → zawsze `linkError`. Błąd sieci → istniejąca faza `error` z komunikatem sieciowym.
- W mailach **żadnych** danych wpisanych przez użytkownika (bez `{{ .Data.* }}`); powitanie „Cześć!”.
- Teksty maili, tematy i preheadery dosłownie ze spec, sekcja „Treść maili”. Kolory i czcionki ze spec, sekcja „Treść maili” (akapit „Kolory…”).
- Stare linki `#access_token=…` muszą działać jak dziś (nie ruszać `detectSessionInUrl`).
- Typy: `npx tsc -b --noEmit` (nie `-p .`).

## Review Focus

1. Ten sam link otwarty drugi raz albo w innej przeglądarce po użyciu: ekran „LINK NIEAKTUALNY”, a nie pusty ekran ani wieczne „Ładowanie…” (Task 2, Task 5 e2e).
2. Ścieżka `/potwierdz` bez `token_hash` albo z `type` niezgodnym ze ścieżką: ekran błędu linku, a nie cicha strona logowania (Task 1, Task 2).
3. Brak `next` albo `next` bez `join` (Supabase podstawił Site URL): nic się nie psuje, a wcześniej zapisany token zaproszenia **nie** jest kasowany (Task 1).
4. Brak sieci podczas `verifyOtp`: komunikat sieciowy, a nie „link nieaktualny”, który by kłamał (Task 2).
5. `token_hash` nie zostaje w pasku adresu ani w historii po załadowaniu (Task 1).

---

### Task 1: Przechwycenie linku z maila (`emailLink.ts`) + trasy Vercel

**Files:**
- Create: `src/auth/emailLink.ts`, `src/auth/emailLink.test.ts`
- Modify: `src/auth/joinToken.ts` (wydzielenie zapisu), `src/main.tsx` (wywołanie przed `legalPageFromPath`), `vercel.json` (4 przepisania)

**Interfaces:**
- Produces:
  - `export type EmailLinkKind = 'email' | 'recovery'`
  - `export interface EmailLink { kind: EmailLinkKind; tokenHash: string | null }` (`null` = link uszkodzony: brak tokenu albo `type` ≠ ścieżka)
  - `export function parseEmailLink(url: URL): { link: EmailLink | null; join: string | null }`: czysta; `link === null` dla innych ścieżek
  - `export function captureEmailLink(url: URL): void`: gdy `link !== null`: zapisuje `join` (jeśli jest) przez `saveJoinToken`, odkłada link w zmiennej modułu, `history.replaceState(history.state, '', '/')`
  - `export function takeEmailLink(): EmailLink | null`: zwraca odłożony link i czyści go (jednorazowo)
  - w `joinToken.ts`: `export function saveJoinToken(token: string): void` (ta sama treść co dziś w `captureJoinToken`, który ma jej używać)

- [ ] **Step 1: Write the failing tests** (`src/auth/emailLink.test.ts`)

```ts
const u = (s: string) => new URL(s, 'https://gear-room-bice.vercel.app')
it('confirmation link with encoded next carries join', () => {
  expect(parseEmailLink(u('/potwierdz?token_hash=abc&type=email&next=https%3A%2F%2Fgear-room-bice.vercel.app%2F%3Fjoin%3DTOK'))).toEqual({ link: { kind: 'email', tokenHash: 'abc' }, join: 'TOK' })
})
it('confirmation link copied as plain text (next not encoded) gives the same join', () => {
  expect(parseEmailLink(u('/potwierdz?token_hash=abc&type=email&next=https://gear-room-bice.vercel.app/?join=TOK')).join).toBe('TOK')
})
it('recovery link', () => {
  expect(parseEmailLink(u('/nowe-haslo?token_hash=r1&type=recovery'))).toEqual({ link: { kind: 'recovery', tokenHash: 'r1' }, join: null })
})
it.each(['/potwierdz/', '//potwierdz'])('path variant %s is recognised', (p) => {
  expect(parseEmailLink(u(`${p}?token_hash=abc&type=email`)).link).toEqual({ kind: 'email', tokenHash: 'abc' })
})
it('missing token_hash -> damaged link', () => {
  expect(parseEmailLink(u('/potwierdz?type=email')).link).toEqual({ kind: 'email', tokenHash: null })
})
it('type not matching the path -> damaged link', () => {
  expect(parseEmailLink(u('/nowe-haslo?token_hash=x&type=email')).link).toEqual({ kind: 'recovery', tokenHash: null })
})
it('next without join, or not a URL -> join null', () => {
  expect(parseEmailLink(u('/potwierdz?token_hash=a&type=email&next=https://gear-room-bice.vercel.app')).join).toBeNull()
  expect(parseEmailLink(u('/potwierdz?token_hash=a&type=email&next=%%%')).join).toBeNull()
})
it('other paths are not email links', () => {
  expect(parseEmailLink(u('/regulamin')).link).toBeNull()
  expect(parseEmailLink(u('/?token_hash=a&type=email')).link).toBeNull()
})
it('capture strips the URL, keeps the link for one take, stores join', () => {
  history.replaceState(null, '', '/potwierdz?token_hash=a&type=email&next=https%3A%2F%2Fx.pl%2F%3Fjoin%3DJ')
  captureEmailLink(new URL(location.href))
  expect(location.pathname + location.search).toBe('/')
  expect(readJoinToken()).toBe('J')
  expect(takeEmailLink()).toEqual({ kind: 'email', tokenHash: 'a' })
  expect(takeEmailLink()).toBeNull()
})
it('capture without join keeps an earlier stored join token', () => {
  saveJoinToken('EARLIER')
  captureEmailLink(u('/nowe-haslo?token_hash=r&type=recovery'))
  expect(readJoinToken()).toBe('EARLIER')
})
it('capture on another path changes nothing', () => {
  history.replaceState(null, '', '/regulamin')
  captureEmailLink(new URL(location.href))
  expect(location.pathname).toBe('/regulamin')
  expect(takeEmailLink()).toBeNull()
})
```
(`beforeEach`: `localStorage.clear()`, `takeEmailLink()` dla wyczyszczenia stanu modułu.)

- [ ] **Step 2: Run to verify they fail**: `npx vitest run src/auth/emailLink.test.ts`. Expected: FAIL (moduł nie istnieje).

- [ ] **Step 3: Implement** `saveJoinToken` (refaktor bez zmiany zachowania), potem `emailLink.ts` wg Interfaces. Normalizacja ścieżki: zwiń wiodące `/+` do jednego `/`, utnij końcowe `/`. `join` z `next`: `new URL(next).searchParams.get('join')` w try/catch, puste → `null`.

- [ ] **Step 4: Wire it:** w `src/main.tsx` wywołaj `captureEmailLink(new URL(location.href))` zaraz po `captureJoinToken(...)`, przed wyliczeniem `legalPage`. W `vercel.json` dodaj przepisania `/potwierdz`, `/potwierdz/`, `/nowe-haslo`, `/nowe-haslo/` → `/index.html` (wzór: istniejące wpisy Regulaminu).

- [ ] **Step 5: Run**: `npx vitest run src/auth` → PASS (w tym niezmienione `joinToken.test.ts`); `npx tsc -b --noEmit` → bez błędów.

- [ ] **Step 6: Commit**: `git add src/auth/emailLink.ts src/auth/emailLink.test.ts src/auth/joinToken.ts src/main.tsx vercel.json && git commit -m "feat(auth): capture e-mail links on /potwierdz and /nowe-haslo"`

### Task 2: Potwierdzanie linku w magazynie auth

**Files:**
- Modify: `src/auth/useAuthStore.ts`, `src/auth/useAuthStore.test.ts` (do mocka `h.client.auth` dodaj `verifyOtp: vi.fn()`; `vi.mock('./emailLink', …)` z kontrolowanym `takeEmailLink`)

**Interfaces:**
- Consumes: `takeEmailLink(): EmailLink | null` (Task 1)
- Produces:
  - `AuthPhase` += `'linkError'`
  - stan `linkError: EmailLinkKind | null` (rodzaj nieudanego linku; `null` poza fazą `linkError`)
  - `dismissLinkError(): Promise<void>`: czyści `linkError`, czyta `getSession` i robi `settle` (bez sesji → `signedOut`, z sesją → onboarding/member)

- [ ] **Step 1: Write the failing tests** (nowy `describe('e-mail link')`)

```ts
it('email link: verifyOtp once with token_hash/type, then settles normally', async () => {
  link = { kind: 'email', tokenHash: 'abc' }
  h.client.auth.verifyOtp.mockImplementation(async () => { h.state.session = session; return { data: { session }, error: null } })
  h.state.membershipResult = { data: membershipRow, error: null }
  await useAuthStore.getState().init()
  expect(h.client.auth.verifyOtp).toHaveBeenCalledExactlyOnceWith({ token_hash: 'abc', type: 'email' })
  expect(h.client.auth.verifyOtp.mock.invocationCallOrder[0]).toBeLessThan(h.client.auth.getSession.mock.invocationCallOrder[0])
  expect(useAuthStore.getState().phase).toBe('member')
})
it('recovery link: verifyOtp with type recovery; PASSWORD_RECOVERY keeps phase recovery', async () => {
  link = { kind: 'recovery', tokenHash: 'r' }
  h.client.auth.verifyOtp.mockImplementation(async () => { h.state.session = session; h.state.authCb!('PASSWORD_RECOVERY', session); return { data: { session }, error: null } })
  await useAuthStore.getState().init()
  expect(useAuthStore.getState().phase).toBe('recovery')
})
it('used email link without a session -> linkError email', async () => {
  link = { kind: 'email', tokenHash: 'abc' }
  h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { name: 'AuthApiError', status: 403, code: 'otp_expired', message: 'expired' } })
  await useAuthStore.getState().init()
  expect(useAuthStore.getState()).toMatchObject({ phase: 'linkError', linkError: 'email' })
})
it('used email link with an existing session -> normal path', async () => {
  link = { kind: 'email', tokenHash: 'abc' }; h.state.session = session
  h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { name: 'AuthApiError', status: 403, code: 'otp_expired', message: 'expired' } })
  await useAuthStore.getState().init()
  expect(useAuthStore.getState().phase).toBe('onboarding')
})
it('used recovery link with an existing session -> linkError recovery', async () => {
  link = { kind: 'recovery', tokenHash: 'r' }; h.state.session = session
  h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { name: 'AuthApiError', status: 403, code: 'otp_expired', message: 'expired' } })
  await useAuthStore.getState().init()
  expect(useAuthStore.getState()).toMatchObject({ phase: 'linkError', linkError: 'recovery' })
})
it('damaged link (tokenHash null) -> linkError without calling verifyOtp', async () => {
  link = { kind: 'email', tokenHash: null }
  await useAuthStore.getState().init()
  expect(h.client.auth.verifyOtp).not.toHaveBeenCalled()
  expect(useAuthStore.getState().phase).toBe('linkError')
})
it('network failure in verifyOtp -> error phase with the network message, not linkError', async () => {
  link = { kind: 'email', tokenHash: 'abc' }
  h.client.auth.verifyOtp.mockRejectedValue(new TypeError('Failed to fetch'))
  await useAuthStore.getState().init()
  expect(useAuthStore.getState()).toMatchObject({ phase: 'error', error: NETWORK_MESSAGE })
})
it('network failure returned as { error } (auth-js style) -> error phase too', async () => {
  link = { kind: 'recovery', tokenHash: 'r' }
  h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' } })
  await useAuthStore.getState().init()
  expect(useAuthStore.getState()).toMatchObject({ phase: 'error', error: NETWORK_MESSAGE })
})
it('dismissLinkError without a session -> signedOut, linkError cleared', async () => {
  link = { kind: 'email', tokenHash: null }
  await useAuthStore.getState().init()
  await useAuthStore.getState().dismissLinkError()
  expect(useAuthStore.getState()).toMatchObject({ phase: 'signedOut', linkError: null })
})
it('no e-mail link -> verifyOtp never called (old #access_token links untouched)', async () => {
  await useAuthStore.getState().init()
  expect(h.client.auth.verifyOtp).not.toHaveBeenCalled()
})
```
(`let link: EmailLink | null`; mock `takeEmailLink: () => { const l = link; link = null; return l }`; reset w `beforeEach`. Mock `verifyOtp` w `{ error }` zwraca błąd tak jak auth-js. `authErrorMessage` już rozpoznaje błąd sieci (`AuthRetryableFetchError` albo „Failed to fetch”) i zwraca `NETWORK_MESSAGE`.)

- [ ] **Step 2: Run to verify they fail**: `npx vitest run src/auth/useAuthStore.test.ts`. Expected: nowe testy FAIL.

- [ ] **Step 3: Implement** w `init()`: po subskrypcji, przed `getSession`, `const link = takeEmailLink()`. `tokenHash === null` → `set({ phase: 'linkError', linkError: link.kind })` i return. Inaczej `await supabase.auth.verifyOtp({ token_hash, type: link.kind })` (rzut albo zwrócony błąd, dla którego `authErrorMessage(err) === NETWORK_MESSAGE` → `phase: 'error'`, `error: NETWORK_MESSAGE`). Przy pozostałych `error` (odpowiedź serwera): `recovery` → `linkError`; `email` → `getSession`: jest sesja → `settle`, brak → `linkError`. Sukces → dalej istniejący kod `getSession` + `settle` (który już szanuje fazę `recovery`). `reset()` i `initialState` czyszczą `linkError`. `settle` / `clearLocal` ustawiają `linkError: null`.

- [ ] **Step 4: Run**: `npx vitest run src/auth` → PASS; `npx tsc -b --noEmit` → bez błędów (AuthGate może zgłosić niewyczerpany `switch`: wtedy tymczasowo nic, Task 3 doda `case`).

- [ ] **Step 5: Commit**: `git commit -am "feat(auth): verify e-mail links with verifyOtp before reading the session"`

### Task 3: Ekran „LINK NIEAKTUALNY”

**Files:**
- Create: `src/ui/auth/EmailLinkError.tsx`, `src/ui/auth/EmailLinkError.test.tsx`
- Modify: `src/auth/AuthGate.tsx` (`case 'linkError': return <EmailLinkError />`), `src/auth/AuthGate.test.tsx`

**Interfaces:**
- Consumes: stan `linkError`, `session`, akcja `dismissLinkError` (Task 2); `AuthScreen({ initialMode })`, `AuthBrand` (istniejące)
- Produces: `export function EmailLinkError(): JSX.Element`

Ekran w układzie istniejących kart błędu (`auth-screen` → `AuthBrand` → `auth-card`, tytuł `LINK NIEAKTUALNY`, treść z `role="alert"` i fokusem jak w `AuthGate`):
- tekst zawsze: „Ten link wygasł albo został już użyty.”; dla `email` dodatkowo: „Jeśli konto jest już potwierdzone, po prostu się zaloguj.”
- `email`: przycisk główny „Przejdź do logowania” → `dismissLinkError()`
- `recovery`: przycisk główny „Wyślij nowy link” → lokalnie renderuje `<AuthScreen initialMode="reset" />`; drugi przycisk „Przejdź do logowania” → `dismissLinkError()`
- gdy `session !== null`: zamiast „Przejdź do logowania” jest „Przejdź do aplikacji” (ta sama akcja `dismissLinkError()`)

- [ ] **Step 1: Write the failing tests**: `EmailLinkError.test.tsx`: (a) `linkError: 'email'` → nagłówek `LINK NIEAKTUALNY`, oba zdania, klik „Przejdź do logowania” woła `dismissLinkError`; (b) `'recovery'` → klik „Wyślij nowy link” pokazuje nagłówek `RESET HASŁA`; (c) `'recovery'` + `session` → przycisk „Przejdź do aplikacji”; (d) alert ma fokus po renderze. `AuthGate.test.tsx`: `renderAt('linkError', { linkError: 'email' })` → nagłówek `LINK NIEAKTUALNY`.
- [ ] **Step 2: Run to verify they fail**: `npx vitest run src/ui/auth/EmailLinkError.test.tsx src/auth/AuthGate.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** komponent i `case` w `AuthGate`.
- [ ] **Step 4: Run**: te same testy → PASS; `npx tsc -b --noEmit` → bez błędów.
- [ ] **Step 5: Commit**: `git add src/ui/auth/EmailLinkError.tsx src/ui/auth/EmailLinkError.test.tsx src/auth/AuthGate.tsx src/auth/AuthGate.test.tsx && git commit -m "feat(auth): expired e-mail link screen"`

### Task 4: Szablony maili + konfiguracja lokalna

**Files:**
- Create: `supabase/templates/confirmation.html`, `supabase/templates/recovery.html`, `src/emailTemplates.test.ts`
- Modify: `supabase/config.jsonc` (`auth.email.template.confirmation` i `.recovery`: `subject` + `content_path: "./supabase/templates/<name>.html"`)

**Interfaces:**
- Consumes: adresy linków z Global Constraints.
- Produces: dwa pliki HTML gotowe do wklejenia w panelu Supabase (Task 5 opisuje wklejenie).

Wymagania HTML: pełny dokument z `<meta name="color-scheme" content="light">` i `<meta name="supported-color-schemes" content="light">`. Ukryty preheader na początku `<body>`. Układ tabelkowy szer. 600 px, style inline, wierny makiecie `docs/mockups/2026-12-13-maile-metka.html`. Przycisk jako tabela z tłem `#e8743b` i ramką `#0e0e0e` (bulletproof). Ten sam pełny link w `href` przycisku i w tekście metki. Stopka z linkami `{{ .SiteURL }}/regulamin` i `{{ .SiteURL }}/polityka-prywatnosci` oraz kontaktem `gearroom.powiadomienia@gmail.com`. Bez obrazków.

- [ ] **Step 1: Write the failing test** `src/emailTemplates.test.ts` (czyta pliki przez `node:fs` względem `import.meta.url`, plus `config.jsonc` po usunięciu komentarzy `//`):

```ts
it.each([
  ['confirmation', '{{ .SiteURL }}/potwierdz?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}', 'Potwierdź adres e-mail w Gear Room', ['POTWIERDŹ ADRES', 'REJESTRACJA · KROK 1 Z 2', 'Jeśli to nie Ty zakładasz konto']],
  ['recovery', '{{ .SiteURL }}/nowe-haslo?token_hash={{ .TokenHash }}&type=recovery', 'Ustaw nowe hasło do Gear Room', ['USTAW NOWE HASŁO', 'KONTO · RESET HASŁA', 'To nie Ty?']],
])('%s template', (name, link, subject, copy) => {
  const html = read(`supabase/templates/${name}.html`)
  expect(html.split(`href="${link}"`).length - 1).toBeGreaterThanOrEqual(1)   // button
  expect(html.split(link).length - 1).toBeGreaterThanOrEqual(2)              // button + visible fallback
  expect(html).not.toMatch(/\.Data|ConfirmationURL/)
  expect(html).toContain('{{ .Email }}')
  expect(html).toContain('Cześć!')
  expect(html).toContain('name="color-scheme" content="light"')
  expect(html).toContain('{{ .SiteURL }}/regulamin')
  expect(html).toContain('{{ .SiteURL }}/polityka-prywatnosci')
  expect(html).not.toMatch(/<img|<link|@import|<script/i)
  for (const c of copy) expect(html).toContain(c)
  expect(config().auth.email.template[name]).toEqual({ subject, content_path: `./supabase/templates/${name}.html` })
})
```

- [ ] **Step 2: Run to verify it fails**: `npx vitest run src/emailTemplates.test.ts` → FAIL.
- [ ] **Step 3: Write both templates and the config entries** (treści, tematy i preheadery dosłownie ze spec).
- [ ] **Step 4: Run**: test → PASS.
- [ ] **Step 5: Manual preview**: `open -a OrbStack`, `npm run db:start` (restart wymagany, żeby wczytać szablony: `npm run db:stop && npm run db:start`), `npm run dev`. Zarejestruj adres `podglad-<czas>@nowa.test` i poproś o reset dla tego samego adresu. W Mailpit (`http://127.0.0.1:54324`) sprawdź oba maile względem makiety. Linki mają prowadzić na `http://localhost:5173/potwierdz…` i `/nowe-haslo…`, a `next` ma zawierać adres aplikacji. Zrób zrzuty obu maili do `$SCRATCHPAD` i pokaż je użytkownikowi.
- [ ] **Step 6: Commit**: `git add supabase/templates src/emailTemplates.test.ts supabase/config.jsonc && git commit -m "feat(auth): branded Polish confirmation and password reset e-mails"`

### Task 5: E2E, dokumentacja i pełna weryfikacja

**Files:**
- Modify: `e2e/auth.e2e.mjs`, `docs/UTRZYMANIE.md` (repo root `../docs/`), `docs/PROGRESS.md` (root)

- [ ] **Step 1: Update e2e helpers:** `mailLink(to, subjectPart)` szuka w `msg.HTML` pierwszego `href="…(/potwierdz|/nowe-haslo)\?token_hash=…"` (zamiana `&amp;` → `&`). Wywołania: `mailLink(email, 'potwierdź')` i `mailLink(email, 'hasło')` (porównanie po `toLowerCase()` jak dziś).
- [ ] **Step 2: Add scenarios:**
  - `3b used confirmation link in a fresh browser → LINK NIEAKTUALNY`: po scenariuszu 3 otwórz ten sam link w `newCtx()` i czekaj na nagłówek `LINK NIEAKTUALNY`.
  - `4b invite link confirmed on another device`: jak scenariusz 4, ale link potwierdzający otwórz w **nowym** `newCtx()` (bez wspólnego `localStorage`). Oczekiwane: `DOŁĄCZ DO ORGANIZACJI` i pole `Kod zaproszenia` zawiera token, czyli `join` przeszedł przez `next`.
  - `5b used reset link → LINK NIEAKTUALNY`: po scenariuszu 5 ten sam link w `newCtx()`.
  - w scenariuszach 3 i 5 sprawdź po wejściu w link, że `page.url()` nie zawiera `token_hash`.
- [ ] **Step 3: Run full e2e**: OrbStack + `npm run db:start`, `npm run dev`, potem `npm run e2e:auth`. Expected: wszystkie `OK`. Uwaga: scenariusze używają kont z seeda (`mateusz@studio-a.test`, `ola@studio-b.test`). Lokalna baza zawiera dane użytkownika, więc **nie** rób `db reset` bez jego zgody. Jeśli brakuje kont z seeda, zatrzymaj się i zapytaj.
- [ ] **Step 4: Docs:** w `docs/UTRZYMANIE.md` dodaj sekcję „Maile konta (szablony)”:
  - gdzie leżą pliki,
  - kolejność wdrożenia: najpierw aplikacja na produkcji, potem panel,
  - w panelu Supabase:
    - Authentication → URL Configuration: Site URL `https://gear-room-bice.vercel.app` bez końcowego `/`, Redirect `…/**`;
    - Email OTP Expiration: gdy ≠ 3600, poprawić tekst „1 godzinę” w obu szablonach;
    - Emails → Templates: „Confirm signup” i „Reset password” z tematem i HTML;
    - SMTP Settings → Sender name „Gear Room”;
  - test na produkcji: rejestracja i reset, Gmail web i telefon w trybie ciemnym;
  - plan B na skanery: strona z przyciskiem (decyzja 5 spec).

  W `docs/PROGRESS.md` dodaj krótki wpis z datą.
- [ ] **Step 5: Full verification**: `npx tsc -b --noEmit`, `npm run lint` (bez nowych ostrzeżeń względem 4 istniejących), `npm test`, `npm run build` → wszystko zielone. Potem `npm run db:stop` i zamknięcie OrbStack, jeśli użytkownik nie potrzebuje.
- [ ] **Step 6: Commit**: `git add e2e/auth.e2e.mjs ../docs/UTRZYMANIE.md ../docs/PROGRESS.md && git commit -m "test(e2e)+docs: auth e-mail links on the app domain"`
