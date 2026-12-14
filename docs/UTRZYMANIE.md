# Gear Room — praca lokalna i utrzymanie chmury

Instrukcja dla deweloperów. Opis projektu i instrukcja testu: [README](../README.md).

- **Kod aplikacji:** `gearroom/` (React + Vite + three.js, Supabase)
- **Postęp i decyzje:** [`docs/PROGRESS.md`](PROGRESS.md), plany i specyfikacje w [`docs/superpowers/`](superpowers/)
- **Zrzuty do README:** `npm run shots:readme` robi zrzuty z lokalnej bazy (konto Mateusza z seeda, serwer `npm run dev`). Obecne zrzuty powstały na ręcznie przygotowanych danych testowych Studia A (meble z trybu budowy, ok. 20 sprzętów, wypożyczenia, avatary) — na samym seedzie wyjdą uboższe.
- **Zrzuty samouczka:** `npm run shots:tutorial` (w `gearroom/`) robi zrzuty z danych demo (fikcyjne Studio A, bez kont i bazy; skrypt sam uruchamia Vite na :5175) do `gearroom/public/tutorial/`. Odśwież je po każdej zmianie wyglądu ekranów pokazanych w samouczku (karta sprzętu, tryb budowy, układ topbaru, kolory) i zacommituj zmienione pliki `.webp`.

## Praca lokalna

Wymaga Node.js i OrbStack (Docker) dla lokalnego Supabase.

```bash
cd gearroom
npm install
npm run db:start      # lokalny Supabase; porty tylko na 127.0.0.1 (nie używaj gołego `supabase start`)
npm run dev           # http://localhost:5173
```

- Konta testowe i hasło: komentarz na górze `gearroom/supabase/seed.sql` (tylko lokalnie).
- Testy: `npm test` (jednostkowe), `npm run db:test` (bezpieczeństwo bazy, pgTAP — na świeżym seedzie, po `npm run db:reset`), `npm run e2e:*` (scenariusze w przeglądarce).
- Bez zmiennych `VITE_SUPABASE_*` aplikacja działa w **trybie demo** (dane tylko w przeglądarce).

## Chmura — jak to jest zbudowane

| Element | Usługa | Uwagi |
|---|---|---|
| Aplikacja | Vercel Hobby, projekt `gear-room`, root `gearroom` | Buduje się sama z gałęzi `main`. Podglądy innych gałęzi są chronione logowaniem do Vercela i działają w trybie demo. |
| Baza, logowanie, zmiany na żywo | Supabase Free, projekt `gear-room` (UE) | Schemat wyłącznie z migracji w `gearroom/supabase/migrations/`. |
| Maile (potwierdzenie konta, reset hasła) | osobne konto Gmail jako SMTP w Supabase | Hasło do aplikacji Google wpisane tylko w panelu Supabase. |

Uwaga: plik `gearroom/supabase/.temp/rest-version` zostawiony przez połączenie z chmurą może zablokować lokalne `npm run db:start` (przypina nieistniejący obraz postgrest) — na czas startu odsuń go na bok.

**Zmienne w Vercelu (tylko środowisko Production):** `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY`. Obie są publiczne. Nigdy nie dodawaj tam klucza `secret`/`service_role` ani hasła do bazy i nie włączaj integracji Supabase w Vercelu (wstrzykuje klucze secret).

## Utrzymanie

### Zmiana w bazie (nowa migracja)
1. Napisz migrację w `gearroom/supabase/migrations/`, sprawdź lokalnie: `npm run db:reset && npm run db:test`.
2. Podgląd tego, co trafi do chmury: `npx supabase db push --remote --dry-run`.
3. Wgranie: `npx supabase db push --remote` (bez `--include-seed` — dane testowe nigdy nie trafiają do chmury).
4. Kontrola: `npx supabase db advisors --remote`.

**Okno powitania (migracja `20261213000023_welcome.sql`):** aplikacja wywołuje nowe RPC `my_welcome_state` i `mark_welcomed`, więc tę migrację wgraj do chmury **przed** wdrożeniem aplikacji; inaczej ekran powitania po cichu się nie pokaże (zapytanie o stan zwraca błąd, a aplikacja traktuje to jak brak danych). Vercel buduje `main` automatycznie, więc tę migrację wgraj do bazy produkcyjnej **przed scaleniem PR do `main`** (`npx supabase db push --remote`).

**Kontrakt `memberships`:** tabela ma kolumnowy `SELECT` (`grant select (…) on public.memberships to authenticated`), bo `welcomed_at` jest prywatne. `select *` z klienta kończy się błędem. Każda nowa kolumna `memberships`, którą klient ma czytać, musi trafić do tego grantu (w tej samej migracji); kolumn prywatnych nie dodawaj.

> ⚠️ **Nigdy nie uruchamiaj `supabase config push`** na podłączony projekt: `config.jsonc` ma adresy `localhost` i nadpisałby ustawienia logowania w chmurze. Ustawienia Auth zmieniaj w panelu Supabase.

### Supabase Free usypia projekt
Po ok. 7 dniach bez ruchu projekt jest wstrzymywany i aplikacja przestaje działać. Wybudzanie: supabase.com → projekt `gear-room` → przycisk przywrócenia projektu (**Restore**; dane zostają). Regularne korzystanie z aplikacji zapobiega usypianiu.

### Limity darmowych planów (sprawdzaj aktualne w panelach)
- **Supabase Free:** m.in. 500 MB bazy, ograniczony transfer, brak kopii zapasowych do samodzielnego przywracania, usypianie po bezczynności.
- **Vercel Hobby:** tylko użytek niekomercyjny. Przy użyciu komercyjnym: plan Pro albo Cloudflare Pages (to statyczny build Vite, przeniesienie trwa minuty).
- **Gmail:** kilkaset maili dziennie; Supabase ogranicza dodatkowo liczbę maili na godzinę (Authentication → Rate Limits).

### CAPTCHA (Cloudflare Turnstile)
- Widżet na ekranie logowania/rejestracji/resetu pojawia się tylko, gdy jest zmienna `VITE_TURNSTILE_SITE_KEY` (Vercel, tylko Production). Lokalnie i w E2E jej nie ma — bez CAPTCHA.
- Secret Key jest tylko w Supabase → Authentication → Bot and Abuse Protection.
- **Awaria Cloudflare / nikt nie może się zalogować:** w Supabase wyłącz CAPTCHA (ten sam ekran) — logowanie wraca od razu; widżet w aplikacji nie przeszkadza.
- Lokalny test widżetu: `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run dev` (testowy klucz Cloudflare, zawsze przepuszcza).

### Content-Security-Policy
- CSP jest w `gearroom/vercel.json` (wymuszone). Dozwolone: własny adres, Supabase projektu (https + wss), Cloudflare Turnstile, `blob:` dla wątków napisów 3D (troika), style inline (biblioteka 3D).
- **Nowa zewnętrzna usługa** (np. inny SMTP nie dotyczy, ale nowy skrypt, czcionka z CDN, analityka) wymaga dopisania jej domeny do CSP, inaczej przeglądarka ją zablokuje.
- Sprawdzenie zmian: build + serwer z tym samym nagłówkiem (adresy Supabase zamienione na lokalne) i scenariusze `npm run e2e:*` — każda blokada wychodzi jako błąd w konsoli. Safari nie raportuje trybu Report-Only bez `report-to`; do obserwacji używaj Chrome.

### Akceptacja Regulaminu (dowód)
Kto i kiedy zaakceptował którą wersję (Supabase → SQL Editor, tylko odczyt):
```sql
select email, raw_user_meta_data->>'terms_version' as wersja_regulaminu, created_at as zaakceptowano
from auth.users order by created_at;
```
Brak wersji = konto założone przed wprowadzeniem zapisu (2026-12-08). Po usunięciu konta wpis znika razem z kontem.

### Gdy maile nie dochodzą
1. Sprawdź folder Spam u odbiorcy.
2. Supabase → Authentication → Logs: błędy SMTP.
3. Jeśli Google zablokował wysyłkę albo unieważnił hasło do aplikacji: wygeneruj nowe (myaccount.google.com/apppasswords na koncie powiadomień) i wpisz je w Supabase → Authentication → Emails → SMTP Settings.

### Maile konta (szablony)
- Pliki: `gearroom/supabase/templates/confirmation.html` (potwierdzenie konta) i `recovery.html` (reset hasła). Lokalnie ładuje je Supabase z ustawień szablonów; w chmurze trzeba wkleić je ręcznie w panelu. Linki w mailach prowadzą na domenę aplikacji (`/potwierdz`, `/nowe-haslo`), nie na adres Supabase.
- **Kolejność wdrożenia:** najpierw aplikacja na produkcji (strony `/potwierdz` i `/nowe-haslo`), dopiero potem panel Supabase. W odwrotnej kolejności nowe maile prowadziłyby na nieistniejące strony.
- Panel Supabase:
  - Authentication → URL Configuration: Site URL `https://gear-room-bice.vercel.app` (bez końcowego `/`), Redirect URLs `https://gear-room-bice.vercel.app/**`.
  - Email OTP Expiration: gdy wartość ≠ 3600 s, popraw tekst „1 godzinę” w obu szablonach.
  - Emails → Templates: „Confirm signup” i „Reset password” — temat („Potwierdź adres e-mail w Gear Room”, „Ustaw nowe hasło do Gear Room”) oraz HTML z pliku.
  - SMTP Settings → Sender name: „Gear Room”.
- Test na produkcji: rejestracja i reset hasła; sprawdź wygląd w Gmail (web i telefon, tryb ciemny).
- Plan B, gdy skanery linków w skrzynkach zużywają jednorazowy link: strona pośrednia z przyciskiem, który dopiero weryfikuje link (decyzja 5 w specyfikacji `docs/superpowers/specs/2026-12-13-maile-auth-design.md`).

### Usuwanie kont (RODO)
- Kto chce zniknąć, robi to sam: avatar → „Usuń konto”. Funkcja `delete_account` usuwa imię, e-mail, avatar, stanowisko i członkostwo oraz zaproszenia wystawione na ten e-mail; jedyna osoba w studiu usuwa razem z kontem całe studio (pokój, sprzęt, historia).
- Zostaje historia studia jako „Usunięty użytkownik” oraz teksty wpisane przez ludzi (notatki do pobrań, opisy usterek) — mogą zawierać dane osobowe, jeśli ktoś je tam wpisał.
- **Nigdy nie usuwaj użytkowników bezpośrednio w panelu Supabase** (Authentication → Users). Pomija to sprawdzenie pobranego sprzętu, przekazanie roli admina, usunięcie studia i czyszczenie zaproszeń. Zawsze przez aplikację (lub RPC).
- `auth.audit_log_entries` w Supabase zachowuje identyfikatory i adresy e-mail z logów logowania — warto o tym wspomnieć w polityce prywatności.
- `auth.flow_state` (wiersze PKCE, bez klucza obcego do użytkowników) może przez krótki czas zachować identyfikator usuniętego użytkownika; wiersze są tymczasowe, ale warto o tym wspomnieć w polityce prywatności.
- Wdrożenie nowej wersji: migracja do chmury przed aplikacją; funkcja wymaga prawa `DELETE` na `auth.users` (`select has_table_privilege('postgres','auth.users','DELETE');`).

### Przejście na profesjonalną wysyłkę i własną domenę
Domena + Resend (lub inny dostawca SMTP): w Supabase zmieniasz tylko ustawienia SMTP, a w Vercelu dodajesz domenę. Potem w Supabase → Authentication → URL Configuration zmień Site URL i Redirect URL na nową domenę (gwiazdki tylko po własnej domenie, np. `https://twoja-domena.pl/**`, nigdy `*.vercel.app`).

### Typografia (skala tekstu)
- **Rozmiary tylko z tokenów** w `src/styles/tokens.css`: `--text-label` 11, `--text-caption` 12, `--text-ui` 13, `--text-ui-lg` 14, `--text-body` 16 (strony prawne), `--text-h3` 18, `--text-h2` 20, `--text-h1` 24, `--text-stat` 32. Poza skalą zostają tylko awatary, logo i znaki graficzne (×, ■).
- **Wersaliki:** `--track-label` (0,06 em) dla etykiet, `--track-button` (0,04 em) dla przycisków; kod kreskowy ma własny, szeroki odstęp.
- **Pola na telefonie mają 16 px** (reguła w `globals.css`), inaczej Safari na iOS przybliża stronę. Nowe pole nie potrzebuje nic dopisywać.
- **JetBrains Mono jest ładowany w wagach 400 i 700.** Nie używaj 600 (przeglądarka i tak pokaże 700).
- **Cienie:** `--shadow-pop` (menu, dymki), `--shadow-dialog` (okna), `--shadow-sheet` (panele i okna przyklejone do dołu na telefonie). Główne przyciski są płaskie, bez cienia.
- **Ikony:** linia `--icon-stroke` (2,5 px na ekranie, `vector-effect: non-scaling-stroke`), kolor zawsze `currentColor`.
- **Zaznaczony wiersz:** `--selected-bar` + `--selected-bg` (czarny pasek, nie pomarańczowy: pomarańcz = główna akcja / uwaga).
- **`:hover` tylko w `@media (hover: hover)`**, inaczej na telefonie podświetlenie zostaje po stuknięciu.
- **Nazwy sprzętu na ekranie** przechodzą przez `noBreakHyphen` (`src/ui/displayName.ts`), żeby „24‑70” się nie łamało. Zapisane dane i wyszukiwanie zostają bez zmian.

## Bezpieczeństwo — zasady
- Do repozytorium trafiają tylko wartości publiczne. `.env*` (poza `.env.example`) jest w `.gitignore`.
- Hasła (baza, Gmail) i klucze secret żyją tylko w panelach usług i w menedżerze haseł.
- Każda tabela ma RLS; zapis wyłącznie przez funkcje RPC sprawdzające organizację i rolę; niezalogowani nie mają żadnych uprawnień.
- Połączenia z bazą wymagają SSL (Enforce SSL). Na kontach Supabase, Vercel, GitHub i Gmail powiadomień ma być włączone MFA.
- Token Supabase CLI (`npx supabase login`) daje dostęp do konta — po pracy unieważnij go w Account → Access Tokens i wykonaj `npx supabase logout`.
