# Maile konta: potwierdzenie rejestracji i reset hasła (styl „Metka”)

Data: 2026-12-13 · Gałąź: `feat/email-templates` · Makieta (zaakceptowana): `docs/mockups/2026-12-13-maile-metka.html`

## Cel i powód

Dziś Supabase wysyła domyślne, angielskie maile („Confirm your signup / Follow this link…”). To pierwsze zetknięcie nowej osoby (m.in. testerów z kursu) z produktem po rejestracji. Mail ma wyglądać jak część Gear Room, budzić zaufanie i jasno mówić, co zrobić dalej.

## Cele

- Dwa maile w jednym wspólnym układzie „Metka”: **potwierdzenie rejestracji** i **reset hasła**.
- Po polsku, spójne wizualnie z aplikacją: czarny pasek z logo, szare tło, pomarańczowy kanciasty przycisk, etykiety mono wersalikami, „metka” w przerywanej ramce.
- Przycisk i zapasowy link prowadzą na **domenę Gear Room**, nie Supabase (wariant B wybrany przez użytkownika).
- Odporność na skanery linków, które pobierają adres bez uruchamiania aplikacji (zwykłe pobranie strony nie zużywa tokenu).

## Poza zakresem

- Pozostałe maile Supabase (zmiana adresu e-mail, magic link, invite, reauthentication) zostają domyślne. Mogą później dostać ten sam szkielet.
- Wysyłka zaproszeń mailem (zaproszenia w aplikacji nadal bez maili).
- Własna domena, zmiana dostawcy SMTP.
- Ponowna wysyłka maila potwierdzającego z poziomu aplikacji (patrz „Ekran błędu”).

## Anty-cele (porażka, nawet jeśli działa)

- Mail pokazuje treść wpisaną przez osobę rejestrującą (imię itp.) i staje się nośnikiem phishingu na cudzy adres.
- Stary link (wysłany przed wdrożeniem) przestaje działać.
- Link zaproszenia `?join=` gubi się po potwierdzeniu.
- Mail jest nieczytelny w Gmailu (web, Android, iOS), Apple Mail lub Outlooku, także w trybie ciemnym.
- Zmiana wymaga wysłania całej konfiguracji przez `supabase config push`. To nadpisałoby ustawienia chmury lokalnymi, np. `site_url` = localhost.

## Ograniczenia

- Supabase Auth (GoTrue), szablony to Go `html/template` (zmienne m.in. `{{ .SiteURL }}`, `{{ .TokenHash }}`, `{{ .RedirectTo }}`, `{{ .Email }}`). `html/template` sam escapuje wartości w HTML i atrybutach URL.
- SMTP: Gmail (`gearroom.powiadomienia@gmail.com`). Nazwę nadawcy („Gear Room”) ustawia się w panelu Supabase → SMTP Settings.
- Klienci poczty: układ na tabelach, style inline, szerokość ok. 600 px, bez webfontów (Gmail je wycina), bez obrazków śledzących.
- Klient Supabase działa w `flowType` implicit (domyślnym). `verifyOtp({ token_hash, type })` działa niezależnie od tego i emituje `PASSWORD_RECOVERY` dla `type: 'recovery'` oraz `SIGNED_IN` dla `type: 'email'` (sprawdzone w `@supabase/auth-js`, `GoTrueClient.js`).
- CSP produkcji już pozwala na `connect-src` do `aglyekaeiyvovdzzkhre.supabase.co`, więc nic nie trzeba dopisywać.
- Ważność linku: lokalnie `otp_expiry = 3600` (1 h). W chmurze trzeba odczytać tę wartość w panelu przed wdrożeniem. Tekst „WAŻNY 1 godzinę” musi się z nią zgadzać.

## Rozważone podejścia

| | Opis | Za | Przeciw |
|---|---|---|---|
| A | Domyślny `{{ .ConfirmationURL }}` (link na `…supabase.co/auth/v1/verify`) | Same szablony, bez kodu | Obca, nieczytelna domena w mailu o haśle; skanery zużywają jednorazowy token → „link wygasł” |
| **B (wybrane)** | Link na domenie aplikacji z `token_hash`; aplikacja wywołuje `verifyOtp` od razu po otwarciu strony | Domena zgodna z aplikacją (dobra praktyka antyphishingowa); skanery, które tylko pobierają stronę, nie zużyją tokenu; działa na innym urządzeniu | Zmiana kodu, nowe ścieżki, testy i e2e |

Wariant pośredni (strona z przyciskiem „Potwierdź” przed `verifyOtp`, zalecany przez Supabase przeciw skanerom uruchamiającym JS) został odrzucony przez użytkownika na rzecz krótszej ścieżki; patrz decyzja 5.

Wdrożenie szablonów: pliki w repo + `config.jsonc` (lokalnie Mailpit), do chmury użytkownik **wkleja** temat i HTML w panelu Supabase. `config push` odrzucone (patrz anty-cele).

## Decyzje użytkownika

1. Zakres: oba maile, wspólny układ.
2. Styl: „Metka” (jak aplikacja), zaakceptowany na makiecie.
3. Link na domenie Gear Room (B).
4. Powitanie **„Cześć!” bez imienia** w obu mailach (powód: imię wpisuje rejestrujący, a mail trafia na niepotwierdzony adres; długość imienia nie jest ograniczona po stronie serwera).
5. Link potwierdza się **od razu po otwarciu strony**, bez dodatkowego przycisku (wariant A). Ryzyko zaakceptowane świadomie: skanery uruchamiające JS (Supabase wymienia Microsoft Defender Safe Links) mogą zużyć token, zanim kliknie człowiek; wtedy osoba widzi ekran „link wygasł” i może się zarejestrować albo zresetować hasło ponownie. Strona z przyciskiem potwierdzenia to gotowa poprawka na później, gdyby problem wystąpił.

## Projekt

### Treść maili

Wspólny szkielet (od góry): czarny pasek z wordmarkiem `gearroom` + pomarańczowa kropka (tekst, nie obrazek) → etykieta mono → nagłówek → „Cześć!” → 1–2 zdania → przycisk → metka (przerywana ramka) → zdanie bezpieczeństwa → stopka mono (Regulamin, Prywatność jako linki `{{ .SiteURL }}/regulamin` i `/polityka-prywatnosci`, kontakt).

**Potwierdzenie rejestracji**
- Temat: `Potwierdź adres e-mail w Gear Room`
- Preheader (ukryty tekst podglądu): `Jedno kliknięcie i możesz założyć studio albo dołączyć do zespołu.`
- Etykieta: `REJESTRACJA · KROK 1 Z 2`; nagłówek: `Potwierdź swój adres e-mail`
- Tekst: `Cześć!` / `Dzięki za rejestrację w Gear Room. Potwierdź adres, a potem załóż studio albo dołącz do zespołu.`
- Przycisk: `POTWIERDŹ ADRES →`
- Metka: `ADRES {{ .Email }}` · `WAŻNY 1 godzinę od wysłania` · `LINK przycisk nie działa? skopiuj do przeglądarki:` + pełny link
- Bezpieczeństwo: `Jeśli to nie Ty zakładasz konto, zignoruj tę wiadomość. Bez potwierdzenia konto nie zostanie aktywowane.`

**Reset hasła**
- Temat: `Ustaw nowe hasło do Gear Room`
- Preheader: `Ktoś poprosił o zmianę hasła. Jeśli to Ty, link czeka w środku.`
- Etykieta: `KONTO · RESET HASŁA`; nagłówek: `Ustaw nowe hasło`
- Tekst: `Cześć!` / `Dostaliśmy prośbę o zmianę hasła do Twojego konta. Kliknij przycisk i wpisz nowe hasło.`
- Przycisk: `USTAW NOWE HASŁO →`
- Metka: `KONTO {{ .Email }}` · `WAŻNY 1 godzinę, działa jeden raz` · `LINK …` + pełny link
- Bezpieczeństwo (pogrubione „To nie Ty?”): `To nie Ty? Zignoruj tę wiadomość. Twoje hasło się nie zmieni, a bez tego linku nikt go nie ustawi.`

Kolory z `src/styles/tokens.css`: tło `#d3d5d0`, karta `#eeefeb`, tusz `#0e0e0e`, akcent `#e8743b`, tekst drugorzędny `#555852`, ramka metki `#9a9c96`. Czcionki: wordmark i nagłówki gruby `-apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif`; etykiety, przycisk, metka i stopka `ui-monospace, 'SF Mono', Menlo, Consolas, 'Courier New', monospace`. `<meta name="color-scheme" content="light">` + `supported-color-schemes` (działa w Apple Mail). Aplikacje Gmail i tak odwracają kolory, więc o czytelności w trybie ciemnym decyduje paleta: test ręczny na telefonie jest obowiązkowy. Przycisk jako „bulletproof button” (tabela/komórka z tłem + link), żeby działał w Outlooku.

### Adresy linków

- Potwierdzenie: `{{ .SiteURL }}/potwierdz?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}`
- Reset: `{{ .SiteURL }}/nowe-haslo?token_hash={{ .TokenHash }}&type=recovery`
- `next` przenosi dotychczasowy `emailRedirectTo` (z nim token zaproszenia `?join=`). Aplikacja z `next` bierze **wyłącznie** parametr `join`, nigdy nie przekierowuje pod adres z `next` (brak otwartego przekierowania).
- Escapowanie: w `href` `html/template` koduje `{{ .RedirectTo }}` procentowo, a w widocznym tekście metki tylko encjami HTML. Oba warianty linku (przycisk i tekst do skopiowania) muszą dać ten sam `join`. Parser i testy obsługują obie formy, a e2e sprawdza oba linki z maila.
- `{{ .RedirectTo }}` to wartość z listy dozwolonych adresów albo, gdy adres nie pasuje, Site URL (wtedy bez `join`). Produkcja (`docs/PROGRESS.md`, sekcja Chmura): Site URL `https://gear-room-bice.vercel.app`, Redirect `https://gear-room-bice.vercel.app/**`, więc `join` przechodzi. Parser trasy toleruje podwójny ukośnik (`//potwierdz`) na wypadek Site URL zakończonego `/`. Maile z wdrożeń podglądowych i tak prowadzą na produkcję, co jest w porządku, bo podglądy działają w trybie demo.

### Aplikacja

- `vercel.json`: przepisania `/potwierdz`, `/potwierdz/`, `/nowe-haslo`, `/nowe-haslo/` → `/index.html` (jak Regulamin).
- Nowy moduł trasy linku z maila (na wzór `legalRoute.ts`). Rozpoznaje te dwie ścieżki, czyta `token_hash`, `type` i `join` z `next`, zapisuje `join` przez istniejący `joinToken` i czyści adres (`history.replaceState`) z tokenu. Wywołuje go `main.tsx` przed renderem, jak `captureJoinToken`.
- Magazyn auth (`useAuthStore.init`): gdy jest oczekujący `token_hash`, przed `getSession` wywołuje `supabase.auth.verifyOtp({ token_hash, type })`, tylko raz (StrictMode, ponowne `init`).
  - `type: 'email'` → `SIGNED_IN` → dotychczasowa ścieżka (`settle` → onboarding albo member; token `join` wypełnia pole jak dziś).
  - `type: 'recovery'` → `PASSWORD_RECOVERY` → istniejąca faza `recovery` i istniejący ekran ustawiania hasła.
  - Błąd (wygasł, już użyty, niepoprawny) → ekran błędu linku (poniżej). Błąd sieci → istniejący komunikat sieciowy.
- Stare linki (`#access_token=…` z domyślnego szablonu) nadal działają przez `detectSessionInUrl`, bez zmian.
- Nowe strony nie potrzebują CAPTCHA: endpoint `/verify` w GoTrue jest tylko za limitem zapytań, nie za Turnstile. Nie dodawać widgetu.
- Nieudane `verifyOtp` przy istniejącej sesji (*decyzja wykonawcy*): przy **potwierdzeniu** wygrywa każda istniejąca sesja, bo nieudane `verifyOtp` nie zwraca użytkownika i nie da się ustalić, którego konta dotyczył link, więc aplikacja idzie normalną ścieżką (onboarding albo member). Przy **resecie** zawsze ekran błędu: zużyty link nie może otwierać ustawiania hasła.

### Ekran błędu linku

Komunikat w stylu ekranów logowania: „Ten link wygasł albo został już użyty.” Dla potwierdzenia dodatkowo: „Jeśli konto jest już potwierdzone, po prostu się zaloguj.” Przycisk prowadzi do logowania (dla resetu: do „Nie pamiętasz hasła?”). Nie ma przycisku „wyślij ponownie” (poza zakresem; ponowną rejestrację lub reset robi się z ekranu logowania).

### Pliki szablonów i konfiguracja

- `gearroom/supabase/templates/confirmation.html`, `gearroom/supabase/templates/recovery.html`. Wspólny szkielet jest powielony w obu plikach, bo Supabase nie ma dołączania szablonów.
- `config.jsonc` → `auth.email.template.confirmation` i `.recovery` (`subject`, `content_path`).
- `docs/UTRZYMANIE.md`: instrukcja wdrożenia do chmury, czyli wklejenie tematu i HTML w Authentication → Emails → Templates, sprawdzenie ważności OTP i ustawienie nazwy nadawcy „Gear Room” w SMTP Settings. Do tego kolejność: najpierw wdrożenie aplikacji (nowe ścieżki), dopiero potem szablony w chmurze.

## Testy

- Jednostkowe: parsowanie trasy (ścieżki ze slashem i bez, brak tokenu, nieznany `type`, `next` z `join` i bez, `next` z obcą domeną nie powoduje przekierowania), `verifyOtp` wywołane raz, mapowanie błędów na ekran.
- E2E (`e2e/auth.e2e.mjs`, Mailpit): `mailLink` szuka linków `/potwierdz` i `/nowe-haslo` zamiast `/auth/v1/verify`, a filtry tematu (`'confirm'`, `'reset'`) zmieniają się na polskie tematy. Sprawdzić lokalny limit `/verify` w `config.jsonc` wobec dodatkowego scenariusza ze zużytym linkiem. Scenariusze: rejestracja → potwierdzenie → onboarding; link zaproszenia przez potwierdzenie (nowy kontekst przeglądarki, czyli inne „urządzenie”); reset hasła; ponowne kliknięcie zużytego linku → ekran błędu.
- Ręcznie: podgląd obu maili w Mailpit; po wdrożeniu wysyłka na Gmail (web i telefon, tryb ciemny) i, jeśli to możliwe, Outlook.

## Wdrożenie (kolejność)

1. PR z kodem, szablonami i dokumentacją → scalenie → Vercel wdraża nowe ścieżki.
2. Użytkownik w panelu Supabase: potwierdza Site URL i Redirect URLs (bez końcowego `/`), odczytuje ważność OTP (gdy inna niż 1 h, poprawiamy tekst), wkleja oba szablony i tematy, ustawia nazwę nadawcy „Gear Room”.
3. Test na produkcji: rejestracja testowego adresu i reset hasła.

## Zostawione wykonawcy

- Dokładny HTML/tabelki maila (wierny makiecie), ukryty preheader, wartości odstępów.
- Nazwy modułów i komponentów, umiejscowienie ekranu błędu w `AuthGate`.
- Czy `verifyOtp` uruchamiać w `init`, czy w osobnej akcji wywołanej przez `init`, byle raz i przed `getSession`.
