# Gear Room — postęp

## Stan na 2026-11-30
Etap 1 (PoC lokalny) jest ukończony i scalony do `main` (PR #2, gałąź `feat/gearroom-poc` usunięta).
- Aplikacja w `gearroom/`. Uruchomienie: `npm install && npm run dev`, potem http://localhost:5173. Tryb bez WebGL: `?nowebgl`.
- 96 testów (`npm test`), build działa (`npm run build`).
- Design: `docs/superpowers/specs/2026-11-30-gearroom-poc-design.md`
- Plan: `docs/superpowers/plans/2026-11-30-gearroom-poc.md`
- Pierwsza opinia: kolorystyka i model 3D wyglądają bardzo dobrze. Pełne flow nie zostały jeszcze przetestowane ręcznie.

## Stan na 2026-12-01: akcje w pop-upie (gotowe)
Scalone do `main` (PR #1, gałąź `feat/action-dialog` usunięta). Pobranie, zwrot i zgłoszenie usterki otwierają się w modalnym pop-upie (`src/ui/ActionDialog.tsx`, natywny `<dialog>`). Karta zawiera już tylko informacje, przyciski i historię. 118 testów, build i lint przechodzą. Sprawdzone w przeglądarce na desktopie i na telefonie.
- Design: `docs/superpowers/specs/2026-12-01-action-dialog-design.md`, plan: `docs/superpowers/plans/2026-12-01-action-dialog.md`.
- Zwrot „Wymaga uwagi” z pustym opisem jest dozwolony (opis domyślny).

## (zrealizowane) Uproszczenie pobrania — notatka z 2026-11-30
Pobranie ma dziś zbędny krok: „Pobierz” → inline „Potwierdź pobranie” → stan z „Zwróć”.
Pomysł: „Pobierz” otwiera **kartę pop-up (modal)** z informacjami o sprzęcie (nazwa, ID, slot, stan, kod kreskowy) i przyciskiem „Potwierdź pobranie”.
Przed implementacją trzeba ustalić:
- czy modal zastępuje inline-potwierdzenie także dla zwrotu i zgłoszenia usterki;
- jak modal ma wyglądać na telefonie (pełny ekran albo dolny panel);
- skąd można go wywołać: z karty, z listy, czy bezpośrednio ze sceny 3D.

## Drobiazgi (gałąź `fix/drobiazgi`, 2026-12-01)
- (naprawione) „Anuluj” zwraca fokus na przycisk.
- (naprawione) Na telefonie dolny panel przenosi fokus na swój tytuł po otwarciu i oddaje go po zamknięciu.
- (naprawione) Przejście przez szerokość 760 px nie zamyka już otwartego pop-upu ani nie kasuje wpisanego tekstu (panel boczny i dolny panel to jedno drzewo komponentów).
- (naprawione) Testy store obejmują zwrot, zgłoszenie, zamknięcie zgłoszenia i powtórzony `operationId`.
- (naprawione) Wcięcie JSX w `AssetCard.tsx`.
- 129 testów, build i lint przechodzą.

## Kreator przestrzeni i katalog sprzętu (gałąź `feat/room-builder`, 2026-12-01)
- **Tryb budowy** (admin, desktop): moduły Regał, Szafa, Stół i Walizka na siatce 0,5 m. Moduł można przeciągać, obracać (R), przesuwać strzałkami, zmieniać mu nazwę i go usuwać. Kolizje i wyjście poza pokój są podświetlone na czerwono. Zmiany zapisuje się przyciskiem „Zapisz układ” albo odrzuca przyciskiem „Anuluj”.
- **Katalog** (admin): „+ Dodaj sprzęt” (w liście i w pustym miejscu na półce), „Edytuj” oraz „Wycofaj z użytku”. Do wyboru jest 8 rodzajów sprzętu, każdy z modelem 3D. Lista ma przełącznik „Pokaż wycofane”.
- **Reguły domenowe** (`src/domain/layout.ts`, `catalog.ts`, `occupancy.ts`) sprawdzają kształt danych i tożsamość modułów, więc są gotowe do przeniesienia na RPC w Supabase.
- **Zapisany stan** przechodzi migrację z v1 na v2, a zapis jest walidowany element po elemencie. Główny „error boundary” pokazuje przycisk „Wyczyść dane demo i odśwież”.
- **Decyzje** są w sekcji „Decyzje doprecyzowane” w `docs/superpowers/specs/2026-12-01-room-builder-catalog-design.md`.
- 328 testów, build i lint przechodzą.

## Modele 3D v2 i Mikroport (gałąź `feat/model-sketches`, 2026-12-01)
- Scena używa nowych modeli 3D (v2), po jednym na rodzaj. Stare modele v1 usunięto.
- **9 rodzajów sprzętu:** nowy rodzaj **Mikroport** (`wireless`) stoi w kolejności zaraz po mikrofonie. Zapis z 8 rodzajami ładuje się bez zmian (wersja zapisu nadal 2).
- Statyw to wersja **złożona**, leżąca na półce (martwy kod wersji stojącej usunięty z `TripodModel`). Wersję stojącą usunięto (jest w historii git, commit aa28f00).
- `MODEL_BOUNDS` to **symetryczny zasięg** modelu względem środka slotu (2·max(|min|, |max|) w osiach x i z, wysokość to szczyt), zaokrąglony w górę do 0,01 m. Obrys zaznaczenia jest wyśrodkowany i dodaje jeszcze 0,02 m z każdej strony, więc obejmuje cały model, także anteny i mikrofon krawatowy Mikroportu. Modele nie są idealnie symetryczne, więc obrys bywa z jednej strony luźniejszy. Każdy model mieści się w najciaśniejszym slocie.
- Kod modeli podzielono na `parts.ts` (materiały i generatory geometrii), `outline.tsx` i `outlineContext.ts` (opcjonalne krawędzie, domyślnie wyłączone).
- Research źródeł modeli: `docs/research/2026-12-01-modele-3d-zrodla.md`.
- **Galeria modeli** `?gallery` (tylko dev, ładowana leniwie, w buildzie produkcyjnym jej nie ma): pokazuje liczbę trójkątów i zmierzone wymiary obok `MODEL_BOUNDS`. Na czerwono, gdy pomiar przekracza granice o więcej niż 0,01 m. Parametry: `view`, `edges=1`, `only`.
- 331 testów, build i lint przechodzą.

## Etap 3a — baza danych (gałąź `feat/stage3-supabase`)
Lokalna baza Supabase: organizacje (workspace), członkostwa, zaproszenia i link/kod, dane pokoju, izolacja przez RLS i funkcje RPC odwzorowujące reguły z `src/domain`. Kod aplikacji jeszcze z niej nie korzysta (to podetap 3c).
- Plan: `docs/superpowers/plans/2026-12-01-etap3a-baza.md`, design: `docs/superpowers/specs/2026-12-01-etap3-supabase-design.md`.
- **Uruchomienie** (z `gearroom/`, Docker przez OrbStack):
  - `npm run db:start` uruchamia stack;
  - `npm run db:reset` wgrywa od nowa migracje i seed;
  - `npm run db:test` uruchamia testy pgTAP.
- **Start tylko przez `npm run db:start`**, nigdy przez `npx supabase start`. Skrypt `scripts/db-start.sh` przypina wszystkie porty do 127.0.0.1, więc Supabase nie jest widoczny w sieci Wi‑Fi.
- **Adresy:** Studio http://127.0.0.1:54323, Mailpit (poczta testowa) http://127.0.0.1:54324, API http://127.0.0.1:54321.
- **Konta testowe** (hasło dla wszystkich: `gearroom-dev`):
  - Studio A: `mateusz@studio-a.test` (admin), `piotrek@studio-a.test`, `albert@studio-a.test`;
  - Studio B: `ania@studio-b.test` (admin), `ola@studio-b.test`;
  - Bartek: `bartek@bartek.test` (admin);
  - `zosia@nowa.test`: konto bez organizacji, do testów zakładania organizacji i zaproszeń.
- Potwierdzanie e-maila przy rejestracji jest **włączone**. Maile z linkiem potwierdzającym trafiają do Mailpit.
- **Zapis tylko przez RPC** (`security definer`). Klient może tylko czytać tabele, a RLS pokazuje wyłącznie wiersze jego organizacji. RPC sprzętu, katalogu i układu przyjmują `operation_id`: każda zmiana zapisuje jedno zdarzenie w `activity_events`, a powtórzony `operation_id` zwraca `duplicate: true`. Zapis bez zmian (`save_layout`, `update_asset`) nie tworzy zdarzenia. RPC członkostw i zaproszeń nie mają `operation_id` i nie zapisują zdarzeń.
- **Układ pokoju:** `save_layout` sprawdza to samo co `saveLayout` z `layout.ts`. Przy błędach układu zwraca te same `issues` co `validateLayout`. Sloty tworzy jak `slotsFor`. Tabela `fixture_types` zawiera wartości z `FIXTURE_TYPES`.
- **Blokady:** RPC sprzętu, katalogu i układu biorą blokady w jednej kolejności: członkostwo, workspace, pokój, sprzęt. RPC członkostwa blokują tylko wiersze członkostw. Opis jest w `migrations/20261201000006_return_asset_lock.sql`.
- Usunięcie modułu czyści `return_slot_id` w zakończonych wypożyczeniach. Zdarzenie zwrotu dalej zawiera `slotId`.
- **Uprawnienia domyślne:** nowe funkcje w `public` nie są wykonywalne przez klientów, dopóki migracja nie da im jawnie `grant execute … to authenticated`.
- `create_invite_link` blokuje workspace, więc dwóch adminów naraz nie dostanie błędu bazy. Starszy link zostaje unieważniony.
- 517 testów pgTAP (`npm run db:test`, 7 plików). `npm test`: 331 testów bez zmian.

## Etap 3b — konta i onboarding (gałąź `feat/stage3b-auth`)
- **Uruchomienie z kontem:** `cd gearroom && npm run db:start`, potem `cp .env.example .env.local` (wartości dla lokalnego stacku), `npm run dev`. Logowanie, rejestracja, reset hasła, onboarding (zaproszenie, kod/link, nowa organizacja) i `Wyloguj` w górnym pasku.
- **Tryb demo:** bez `.env.local` (brak `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`) aplikacja działa jak wcześniej, bez żadnych żądań do Supabase.
- **Maile:** lokalny Mailpit, `http://127.0.0.1:54324` (potwierdzenie konta, reset hasła).
- **Konta testowe** (hasło `gearroom-dev`): `mateusz@studio-a.test` (admin Studia A), `ola@studio-b.test` (admin Studia B) i pozostałe z seedu.
- **E2E:** `npm run e2e:auth` (z `gearroom/`, uruchamiany ręcznie, wymaga działającego `npm run dev`, Supabase i Mailpit). `playwright-core` jest zależnością deweloperską (przeglądarkę Chromium instaluje `npx playwright-core install chromium`, jeśli jej brak). Inną kopię `playwright-core` można wskazać zmienną `PLAYWRIGHT_CORE`, a zrzuty trafiają do `SHOTS_DIR`. Scenariusz resetu zmienia i przywraca hasło Oli.
- **Pasek przejściowy:** po zalogowaniu pokój nadal pokazuje dane lokalne (demo), a pasek `Tryb przejściowy…` zniknie w 3c, gdy dane pokoju przejdą na bazę.
- **Link zaproszenia (naprawione):** token `?join=` przeżywa rejestrację, potwierdzenie e-maila w innej karcie lub na innym urządzeniu i logowanie: jest w `localStorage` (TTL 24 h) i dodatkowo w `emailRedirectTo` (`?join=`). Start bez sesji nie kasuje świeżo zapisanego tokenu. `additional_redirect_urls` zawiera `http://localhost:5173/**` i `http://127.0.0.1:5173/**`; produkcja ma listować dokładne adresy, bez wildcardów.
- **Ślady po E2E:** skrypt zostawia użytkowników `e2e-*@nowa.test`, organizacje „Studio E2E”, dodatkowych członków Studia A i unieważnione linki. Przed `npm run db:test` (lub po prostu na czysto) uruchom `npx supabase db reset`, który przywraca seed. Test `01_isolation` jest odporny na aktywny link, ale seed zostaje czysty tylko po resecie.
- `npm test`: 417 testów (było 331 po 3a).

## Etap 3c — dane z bazy (gałąź `feat/stage3c-data`)
- **Co działa:** po zalogowaniu pokój, regały, sprzęt, wypożyczenia, usterki i historia pochodzą z bazy (RLS: każdy widzi tylko swoją organizację). Akcje (Pobierz, Zwróć, Zgłoś usterkę, zamknięcie zgłoszenia, dodanie, edycja i wycofanie sprzętu, zapis układu) idą przez RPC, a po sukcesie stan jest wczytywany ponownie. Kody sprzętu (`GR-0004`…) nadaje serwer. Pasek przejściowy z 3b usunięty.
- **Wyścigi:** gdy ktoś inny zdążył pobrać sprzęt, użytkownik ze starszym widokiem dostaje `Ten sprzęt nie jest teraz dostępny.`, a stan się odświeża. Tak samo przy innych błędach „nieaktualnego widoku” (`UNKNOWN_*`, `NO_ACTIVE_LOAN`, `OPEN_ISSUE`, `ISSUE_ALREADY_OPEN`, `SLOT_OCCUPIED`, `NOT_BORROWER`). Ponowienie po błędzie sieci wysyła ten sam `operationId` (serwer nie wykona akcji dwa razy). `NOT_MEMBER` czyści dane organizacji i ponownie czyta członkostwo (zwykle ekran dołączania). Konflikt układu zostawia draft i przeładowuje dane bazowe. Brak sieci zostawia okno akcji otwarte z wpisanym tekstem.
- **Odświeżanie:** po każdej udanej akcji i przy powrocie do karty (`visibilitychange`, z wyjątkiem trybu budowy z niezapisanymi zmianami, wczytywania w toku i ekranu błędu). Bez timerów; od etapu 4 także na żywo (Realtime).
- **Testy:** `npm test`: 501 testów (było 417 po 3b), build i lint czyste.
- **Persist tylko w demo:** `gearroom-poc` (localStorage) działa wyłącznie bez `.env.local`. W trybie online dane organizacji nie są zapisywane lokalnie, a store jest czyszczony przy wylogowaniu i przed wczytaniem (druga osoba w tej samej karcie nie widzi danych poprzedniej).
- **Nieznany autor zdarzenia lub wypożyczający:** etykieta `Były członek zespołu` (historia, karta, okno zwrotu, lista, etykieta na scenie). Zamyka otwartą decyzję „Usunięty członek”, bez zmian w bazie.
- **Etykiety 3D (drei `Html`):** renderowane dopiero po `onCreated` Canvasa (`src/scene/labelsReady.ts`). Etykieta zamontowana w pierwszym commicie Canvasa zmieniała kontener po `events.connect`, traciła treść (brak „Wymaga uwagi” po wczytaniu) i przy odmontowaniu rzucała `removeChild` — także w buildzie produkcyjnym. To nie było ostrzeżenie StrictMode.
- **E2E:** `npm run e2e:data` (z `gearroom/`, ręcznie; wymaga `npm run dev`, Supabase i świeżego seeda: najpierw `npx supabase db reset`). 7 scenariuszy w osobnych kontekstach: widok Studia A, pobranie przez Piotrka widoczne u Mateusza, przestarzały widok Alberta, izolacja Studia B (Ania), szafa i „Lampa E2E” (`GR-0004`), zwrot z „Wymaga uwagi”, zmiana konta w jednej karcie bez mignięcia danych. Każdy błąd konsoli lub strony przerywa przebieg (bez białej listy). Skrypt zostawia dane testowe; `npx supabase db reset` przywraca seed.

## Etap 3d — zakładka Zespół (gałąź `feat/stage3d-team`)
- **Co działa:** zakładka `ZESPÓŁ` (tylko online) pokazuje członków z awatarami (inicjały), e-mailem, rolą i pobranym sprzętem (klik otwiera kartę sprzętu). Admin zmienia role, usuwa osoby z zespołu (też siebie, z potwierdzeniem), zaprasza e-mailem (`Zaproś`), cofa zaproszenia oraz tworzy, odnawia i unieważnia link do dołączenia. Członek widzi tylko listę i sprzęt (bez zaproszeń, linku i akcji); uprawnienia egzekwuje baza (RLS i RPC), UI je odzwierciedla.
- **Układ A (makieta zatwierdzona 2026-12-02):**
  - Na górze podsumowanie: nazwa organizacji i chipy `{n} osób`, `{k} szt. poza magazynem` (pomarańczowy; przy zerze `Cały sprzęt w magazynie`), u admina `{m} zaproszenie czeka`. Do tego filtr `Wszyscy` | `Mają sprzęt · {n}`; przy zerze osób komunikat `Nikt nie ma teraz pobranego sprzętu.`
  - Kolejność listy: osoby ze sprzętem (najstarsze pobranie pierwsze, tag `{n} szt.` i `{sprzęt} · od {dziś/wczoraj/d dni}`), potem reszta alfabetycznie z cichym `—`, na końcu (tylko admin) oczekujące zaproszenia z przerywanym avatarem i `Kopiuj tekst`.
  - Klik w wiersz otwiera kartę w panelu bocznym (na telefonie w dolnym panelu, jak karta sprzętu): `PersonCard`, `InvitationCard`, a pod listą `+ Zaproś osobę` (`InviteFormCard`) i `Link do dołączenia` (`JoinLinkCard`). Nowe rodzaje `Selection` (`member`, `invitation`, `team-invite`, `team-link`) znikają przy wyjściu z zakładki (a wejście do niej zaczyna bez zaznaczenia), po zmianie konta, gdy osoba lub zaproszenie zniknie po przeładowaniu, i (karty admina) po degradacji.
  - `PersonCard`: rola (select u admina), `MA TERAZ · n` z kaflami i `Pokaż` (EXPLORE), `HISTORIA POBRAŃ` wczytywana od razu (5 wpisów + `Pokaż wszystkie (n)`, maks. 20; przeładowanie po zmianie pobranego sprzętu), `Usuń z zespołu`. Karta czyta osobę ze store, więc odświeżenie danych aktualizuje ją bez zamykania. Komunikat `MEMBER_GONE` po zniknięciu osoby i fokus po zamknięciu karty idą przez `ui/team/teamNotice.ts` (nad listą, fokus na nagłówku organizacji).
  - Fokus: na desktopie Enter na wierszu daje fokus na nagłówku karty; na telefonie dolny panel ustawia fokus na swoim tytule, a Escape wraca na wiersz.
  - Historia pobrań (20 ostatnich, z wycofanym sprzętem, widoczna dla wszystkich członków) nie trafia do store ani do persist; odpowiedź po odmontowaniu, odświeżeniu albo zmianie osoby lub konta jest ignorowana. Błąd: `Nie udało się wczytać historii.` i `Spróbuj ponownie`.
- **Reguły:** ostatni admin nie może zdegradować ani usunąć siebie (`Zespół musi mieć co najmniej jednego admina.`); osoba z pobranym sprzętem nie zostanie usunięta (`Najpierw zwróć sprzęt: …`); nowy link unieważnia poprzedni.
- **`MEMBER_GONE`** (migracja `20261202000008`): zmiana roli albo usunięcie osoby, która w międzyczasie wypadła z zespołu, daje `Ta osoba nie należy już do zespołu.` i przeładowanie. `NOT_MEMBER` oznacza tylko, że to *ty* nie należysz już do organizacji (wtedy onboarding).
- **Decyzja: bez wysyłki maili.** Zaproszenie to tekst do skopiowania (`Kopiuj`, a bez dostępu do schowka tekst zostaje zaznaczony do ręcznego skopiowania); osoba z zaproszonym adresem widzi je od razu po zalogowaniu na ekranie dołączania. Prawdziwa wysyłka (Resend i własna domena) później.
- **E2E:** `npm run e2e:team` (z `gearroom/`, ręcznie; wymaga `npm run dev`, Supabase, Mailpit i świeżego seeda: najpierw `npx supabase db reset`). 6 scenariuszy (selektory pod układ A): Albert widzi sprzęt Piotrka w karcie bez akcji admina, zaproszenie i dołączenie nowego konta, nowy link unieważnia stary (Zosia), usunięcie zablokowane pobranym sprzętem i udane po zwrocie, ostatni admin nie degraduje siebie, 375 i 800 bez poziomego przewijania (także w panelu), na telefonie Escape zamyka dolny panel i wraca na wiersz. Bez białej listy błędów konsoli.

## Etap 3e — profil i avatar z lat 90. (gałąź `feat/stage3e-avatar`)
- **Co działa:** przycisk `Profil` (imię i avatar) w górnym pasku otwiera okno `PROFIL` (tylko online; w demo nie ma przycisku `Profil`, a demo pokazuje inicjały). Można zmienić imię (`Zapisz`, `Zapisano.`; błędy `Podaj imię.` i `Imię może mieć najwyżej 60 znaków.`) i wybrać avatar: 5 pikselartowych presetów z lat 90. (Operator, Dźwiękowiec, Reżyser, Producentka, Montażystka) albo `Inicjały`. Wybór zapisuje się od razu (`Avatar zmieniony.`), a szybkie klikanie kafli zapisuje po kolei, więc wygrywa ostatni klik. Avatar widać w pasku, w zespole i wszędzie tam, gdzie były inicjały.
- **Decyzja: avatary zamiast zdjęć.** Bez przesyłania plików, bez storage i moderacji; presety to siatki 24×24 renderowane jako jeden `<path>` w SVG, w kolorze osoby jak dla inicjałów.
- **Baza:** kolumna `profiles.avatar_key` z `check` na 5 kluczy, RPC `set_avatar(p_key)` (klucz spoza listy daje `INVALID_INPUT`, `null` czyści) i `update_profile(p_display_name)`; obie zmieniają tylko profil `auth.uid()`. pgTAP: 548 testów w 8 plikach. `npm test`: 678 testów.
- **E2E:** `npm run e2e:profile` (z `gearroom/`, ręcznie; wymaga `npm run dev`, Supabase i świeżego seeda: najpierw `npx supabase db reset`). 6 scenariuszy: zmiana imienia (i przywrócenie), wybór `Reżyser` (SVG z jednym `path` w pasku), avatar Mateusza widoczny u Piotrka w `ZESPÓŁ`, Ania (Studio B) dostaje `INVALID_INPUT` dla `../x` i nie widzi profilu Mateusza, powrót do `Inicjały`, okno profilu na 375 px bez poziomego przewijania. Bez białej listy błędów konsoli.

## Podsumowanie etapu 3
- **3a** baza: schemat, RLS i RPC w Supabase (lokalnie).
- **3b** konta i onboarding: logowanie, rejestracja, reset hasła, zaproszenia i kody.
- **3c** dane z bazy: pokój, sprzęt, wypożyczenia i usterki przez RPC, odświeżanie po akcjach.
- **3d** zakładka Zespół: członkowie ze sprzętem, role, zaproszenia (tekst do skopiowania), link do dołączenia, usuwanie.
- **3e** profil i avatar z lat 90. (zamiast zdjęć).
- **Testy:** `npm test` 678, pgTAP 548 (`npx supabase test db`), E2E: auth 6, data 7, team 6, profile 6. Build i lint czyste.
- **Jak uruchomić wszystko** (z `gearroom/`, przy działającym `npm run dev` i Supabase; przed każdym zestawem E2E świeży seed): `npm test && npm run build && npm run lint`, potem `npx supabase db reset && npm run e2e:auth` (analogicznie `e2e:data`, `e2e:team`, `e2e:profile`, od etapu 4 także `e2e:realtime`) i `npx supabase db reset && npx supabase test db`. Na końcu `npx supabase db reset`.

## Etap 4 — zmiany na żywo (gałąź `feat/stage4-realtime`)
- **Co działa:** zmiany w organizacji (sprzęt, wypożyczenia, usterki, układ, członkowie, zaproszenia, link, profile) pojawiają się u pozostałych zalogowanych członków w ok. 1 s, bez odświeżania strony (w E2E: 0,4–0,8 s). Każde zdarzenie to tylko sygnał: klient przeładowuje stan przez `reloadWorkspace()` (admin także `reloadTeam()`) z opóźnieniem 300 ms od ostatniego zdarzenia, ale najpóźniej 2 s od pierwszego zdarzenia serii. Seria (np. zapis układu) daje jedno przeładowanie.
- **Stan połączenia** w górnym pasku obok imienia: zielona kropka i `Na żywo`, wyciszona (pusta) kropka i `Łączenie…`, czerwona kropka i `Offline`. Na telefonie sama kropka z etykietą dla czytnika ekranu. W demo wskaźnika nie ma. Przy `Offline` pod paskiem pojawia się `Brak połączenia — dane mogą być nieaktualne.` i widać ostatnio wczytane dane. Po powrocie sieci kanał łączy się od nowa (`Na żywo`) i dane są przeładowywane. Nieudane pierwsze wczytanie też daje `Offline`.
- **„Na żywo” dopiero po potwierdzeniu:** `SUBSCRIBED` oznacza tylko przyjęcie kanału. Kanał staje się „na żywo” (i wtedy przeładowuje zaległe zmiany) dopiero, gdy serwer potwierdzi subskrypcję `postgres_changes` wiadomością `system` (`status: ok`). Błąd w tej wiadomości albo brak potwierdzenia w 10 s to błąd kanału.
- **Ponowne łączenie:** kanał zamknięty lub zerwany przez serwer (`CLOSED`, `CHANNEL_ERROR`, `TIMED_OUT`) jest usuwany i subskrybowany od nowa po 1 s, 2 s, 5 s, potem co 10 s. Odliczanie zaczyna się od nowa dopiero po 30 s stabilnej pracy potwierdzonego kanału, więc kanał, który ciągle pada, nie przeładowuje danych co sekundę. Gdy przeglądarka zgłasza brak sieci (`offline`), kanał i gniazdo są zamykane od razu (samo gniazdo zauważyłoby to dopiero po ok. 25–50 s), bez prób łączenia do zdarzenia `online`.
- **Okno akcji:** gdy w trakcie pobrania, zwrotu lub zgłoszenia ktoś inny zmieni stan sprzętu tak, że akcja nie ma już sensu, okno pokazuje `Ktoś właśnie zmienił stan tego sprzętu.` i wyłącza potwierdzenie. Wpisany tekst i `Anuluj` zostają. Gdy sprzęt zniknie, okno zostaje z komunikatem i przyciskiem `Zamknij`.
- **Tryb budowy:** gdy w trakcie budowy ktoś inny zapisze układ, nad sceną pojawia się `Ktoś właśnie zmienił układ pokoju — zapis może się nie udać.` z przyciskiem `Odrzuć moje zmiany` (wyjście z budowy i przeładowanie). Szkic zostaje, dopóki użytkownik nie zdecyduje.
- **Prywatność (decyzja):** publikowana jest tylko tabela `realtime_signals` (jeden wiersz na organizację, bez danych). Wiersz organizacji podbijają odroczone triggery na tabelach organizacji i na `profiles`. RLS pokazuje tylko własny wiersz, a publikacja wysyła wyłącznie `INSERT` i `UPDATE`, bo Realtime nie sprawdza RLS przy `DELETE`. Migracje `20261202000011`–`000013`. Inna organizacja nie dostaje żadnego zdarzenia (sprawdzane w E2E).
- **Decyzja: kody QR odłożone** (decyzja użytkownika z 2026-12-02).
- **Testy:** `npm test` 746, pgTAP 597 w 9 plikach. Build i lint czyste.
- **E2E:** `npm run e2e:realtime` (z `gearroom/`, ręcznie; wymaga `npm run dev` w trybie DEV, Supabase i świeżego seeda: najpierw `npx supabase db reset`). Trzy konteksty przeglądarki naraz (Mateusz, Piotrek, Ania), w setupie Albert awansowany na admina i kontrolna rozgrzewka kanału. Od kiedy „na żywo” czeka na potwierdzenie `postgres_changes`, pierwszy sygnał dociera za pierwszym razem; skrypt wypisuje liczbę prób. Dodatkowo zmodyfikowany klient Ani (Node, bez filtra i z filtrem Studia A) też nie dostaje sygnałów Studia A. 6 scenariuszy:
  1. pobranie FX3 przez Piotrka widać w otwartej karcie u Mateusza w ≤ 3 s;
  2. w `ZESPÓŁ` u Mateusza znika i wraca `1 szt.` Piotrka;
  3. Ania (Studio B) nie dostaje żadnego sygnału (licznik `window.__realtimeEvents`, tylko DEV), a zmiana w jej organizacji do niej dociera;
  4. ostrzeżenie w budowie po zapisie układu przez Alberta, szkic zostaje, `Odrzuć moje zmiany`;
  5. `setOffline`: `Offline` i pasek, potem `Na żywo` i świeże dane;
  6. wskaźnik na 375 px bez poziomego przewijania.

  Żaden scenariusz nie przeładowuje strony. Bez białej listy błędów konsoli. W `e2e:data` scenariusz 3 (wyścig o FX3) ma teraz dwa okna Alberta otwarte przed pobraniem przez Piotrka. Okno „na żywo” pokazuje komunikat i wyłączone potwierdzenie. W drugim oknie gniazdo Realtime jest zablokowane (`page.routeWebSocket`), więc widok naprawdę jest nieaktualny i potwierdzenie sprawdza `NOT_AVAILABLE` z serwera oraz odświeżenie.
- **Znane ograniczenia (do decyzji później):**
  - każda chwilowa utrata kanału od razu pokazuje `Offline` i pasek; można dodać ok. 3 s zwłoki dla błędów kanału, a od razu reagować tylko na zdarzenie `offline` przeglądarki;
  - w kartach w tle przeglądarka spowalnia heartbeat, co może zerwać kanał i dać przeładowanie po powrocie, czasem podwójne z odświeżeniem przy powrocie do karty (ciche); do rozważenia opcja `worker: true` w realtime-js;
  - utracona odpowiedź z `save_layout` (np. błąd sieci po zapisie) może po przeładowaniu pokazać ostrzeżenie „Ktoś właśnie zmienił układ…” dla własnego zapisu;
  - jeden zapis wielu wierszy (np. układ) podbija sygnał wiele razy w tej samej transakcji; klient i tak scala to w jedno przeładowanie;
  - komentarz w migracji `20261202000012` o zakleszczeniach jest zbyt kategoryczny (sygnał jest ostatnią blokadą transakcji, ale nie jest to formalny dowód).

## Otwarte decyzje (3c/3d)
- **Kolejność danych w 3c:** serwer podaje `removed` i `REMOVED_WITH_ASSETS` w kolejności prefiksów, a `assetIds` w kolejności kodów sprzętu. Klient powinien ładować moduły po `(length(prefix), prefix)`, a sprzęt po `(length(asset_code), asset_code)`, żeby `validateLayout` w kliencie dawał tę samą kolejność co serwer.
- **`loans.return_slot_id`:** usunięcie modułu ustawia go na `null` w zakończonych wypożyczeniach. Alternatywa: usunąć ten FK i zachować historyczne id slotu (id slotów nigdy się nie powtarzają). Do wyboru, jeśli slot zwrotu będzie gdzieś wyświetlany.
- **Przycinanie nazw:** SQL przycina `\s` (z U+0085, bez U+FEFF), a JS `trim()` odwrotnie. Nazwa złożona tylko z U+FEFF przejdzie w SQL. Ewentualnie wspólna funkcja `js_trim`.
- **Blokada w katalogu:** `create_asset` i `update_asset` blokują workspace `FOR UPDATE`. Wystarczy `FOR NO KEY UPDATE` (mniej czekania przy zaproszeniach i dołączaniu). Bez wpływu na poprawność.

## Otwarte drobiazgi
- Etap 3b (z przeglądu końcowego, niezrobione):
  - E2E nie dowodzi ścieżki `?join=` między urządzeniami (druga karta dzieli `localStorage`): sprawdzić `redirect_to` w mailu albo otworzyć link w nowym `browser.newContext()`.
  - `mailLink` może wziąć stary mail resetu Oli: filtrować po `Created` lub czyścić skrzynkę przed scenariuszem.
  - Test odświeżenia próbkuje co 20 ms i może pominąć bardzo krótkie mignięcie ekranu logowania.
  - Token `?join=` zostaje do 24 h na wspólnym urządzeniu: rozważyć `clearJoinToken()` przy zmianie użytkownika w `settle`.
  - ~~3c: prawa do trybu budowy w `TopBar` z `membership.role`~~ — zrobione w 3c: online `currentUserId` to użytkownik sesji, a rola pochodzi z `memberships`; przełącznik demo i „Reset demo” są ukryte po zalogowaniu i zablokowane w store.
- Wybór slotu przy zwrocie (admin) jest zapisywany w `lastSlotId`, ale nigdzie się nie wyświetla. Do zrobienia razem z modelem slotów w etapie 3.
- Nie przetestowano na prawdziwym telefonie w sieci LAN (`npm run dev -- --host`).
- Tryb budowy:
  - komunikat o kolizjach jest ogłaszany przez czytniki ekranu przy każdym ruchu;
  - „pierwsze wolne miejsce” jest szukane tylko bez obrotu.

## P1 — szybkie poprawki UX (gałąź `feat/ux-quick-wins`, 2026-12-03) — gotowe
- Górny pasek: kropka stanu połączenia w rogu avatara (bez napisu), `Profil` i `Wyloguj`; na telefonie logo, lupa, avatar z kropką, `WYLOGUJ`, zakładki pod spodem.
- Tryb budowy przeniesiony do narożnika sceny: `Edytuj układ` → `Zapisz układ (n)` i `Anuluj` w grupie `Kamera`.
- Okno profilu z jednym zapisem (imię + avatar), podglądem i pytaniem „Odrzucić zmiany?”.
- Dymek przy sprzęcie w 3D (tylko urządzenia z kursorem).
- LISTA pogrupowana według kategorii z przyklejonymi nagłówkami; powłoka ma stałą wysokość, przewija się `.app-shell__main`.
- E2E (`auth`, `data`, `team`, `profile`, `realtime`) dostosowane do nowych selektorów i przechodzą na świeżej bazie.

## P2 — notatka przy pobraniu (gałąź `feat/p2-external-loans`, 2026-12-03) — gotowe
- Okno „Pobierz” ma opcjonalną notatkę (do 200 znaków), bez kodu kreskowego; puste pole = pobranie dla siebie jednym kliknięciem.
- Notatka widoczna dla wszystkich członków (w karcie pobranego sprzętu); edytować może tylko pobierający lub admin (`Edytuj notatkę`). Widać ją też w Zespole („MA TERAZ”) i w AKTYWNOŚCI.
- Zmiana notatki w trakcie wypożyczenia (dodanie, edycja, usunięcie); historia trzyma starą i nową treść (`Dodanie`/`Zmiana`/`Usunięcie notatki`); zmiany na żywo.
- E2E: nowy `e2e:notes` (7 scenariuszy); `auth`, `data`, `team`, `profile`, `realtime`, `notes` przechodzą na świeżej bazie.

## P3a — słuchawki (gałąź `feat/p3-gear-furniture`, 2026-12-05) — gotowe
- Nowa kategoria `headphones` („Słuchawki”, po „Mikroport”): własna grupa na LIŚCIE, proceduralny model 3D, wybór w formularzu.
- Baza: migracja `20261205000015_headphones.sql` (CHECK na `assets.category`, `create_asset` / `update_asset`); pgTAP `10_headphones.test.sql`.
- E2E: scenariusz 6b w `e2e:data` (dodanie „Sony MDR-7506”, grupa „Słuchawki” na LIŚCIE, po odświeżeniu nadal jest).

## P3b — wieszak ścienny i statyw oświetleniowy (gałąź `feat/p3-gear-furniture`, 2026-12-05) — gotowe
- Nowy mebel „Wieszak” (1,5 m, listwa na 1,9 m, 6 haczyków): przyciąga się do tylnej albo lewej ściany, „Przenieś na drugą ścianę” (klawisz R); inne położenie → problem układu `NOT_ON_WALL`.
- Nowa kategoria `light_stand` („Statyw oświetleniowy”, zaraz po „Lampa”): model 3D wiszący na haczyku, własna grupa na LIŚCIE.
- Zgodność miejsc: rodzaje miejsc `shelf` / `hook`, `CATEGORY_MOUNTS`; formularz oferuje tylko pasujące wolne miejsca, serwer odrzuca niezgodność kodem `SLOT_MOUNT_MISMATCH`.
- **Uwaga:** `category_mounts` w SQL (migracja) trzeba aktualizować razem z `CATEGORY_MOUNTS` w `src/domain/mounts.ts`.
- E2E: nowy `e2e:hanger` (6 scenariuszy: wieszak w trybie budowy i zapis, statyw tylko na haczykach, kamera nie trafia na haczyk, pobranie i zwrot statywu przez członka, trwałość po odświeżeniu, blokada usunięcia wieszaka ze statywem). Przeciąganie po kanwie 3D nie jest w E2E (przyciąganie do ściany pokrywają testy jednostkowe).

## P3c — tablica perforowana, kabel i słuchawki wiszące (gałąź `feat/p3c-pegboard`, 2026-12-05) — gotowe
- Nowy mebel „Tablica” (1,2 × 0,2 m, 2 rzędy po 4 kołki): meble ścienne (wieszak, tablica) przyciągają się do tylnej albo lewej ściany; `NOT_ON_WALL` działa dla każdego mebla ściennego (`wallMounted`).
- Nowa kategoria `cable` („Kabel”, przed „Akcesorium”); rodzaj miejsca `peg`. Słuchawki i kabel mogą leżeć na półce albo wisieć na kołku (inny model 3D zależnie od miejsca); statyw oświetleniowy tylko na haczyku, reszta na półce.
- Baza: migracja `20261205000017_pegboard.sql` (typ `pegboard`, `peg`, kategoria `cable`, `category_mounts`, `create_asset` / `update_asset` / `save_layout`); pgTAP `12_pegboard.test.sql`.
- **Uwaga:** `category_mounts` w SQL (migracja) trzeba aktualizować razem z `CATEGORY_MOUNTS` w `src/domain/mounts.ts`. Lista typów montowanych na ścianie w SQL `save_layout` (`r.type in ('hanger','pegboard')`, migracja `20261205000017_pegboard.sql`) musi odpowiadać `FIXTURE_TYPES[*].wallMounted`.
- E2E: nowy `e2e:pegboard` (5 scenariuszy: tablica w trybie budowy i zapis, kabel na kołku, brak kołków dla statywu/kamery, słuchawki na kołku, pobranie i zwrot przez członka); `e2e:hanger` dopasowany do nowego komunikatu `NOT_ON_WALL`.

## P3d — box na statywy (gałąź `feat/p3d-tripod`, 2026-12-05) — gotowe
- Nowy mebel podłogowy „Box” (1,0 × 0,5 × 0,8 m, 2 rzędy po 4 przegródki; rząd przedni niski, tylny wyższy) stojący w dowolnym miejscu pokoju (bez ściany); rodzaj miejsca `stand`.
- Statyw foto/wideo stoi tylko w boxie (stoi na dnie przegródki, pełnej wysokości); statyw oświetleniowy wisi na haczyku wieszaka albo stoi w boxie (model odwrócony). Reszta kategorii bez zmian.
- Formularz sprzętu pokazuje niepasujące wolne miejsca jako wyszarzone opcje (zamiast ich ukrywać) i wyszarza kategorie niepasujące do miejsca; brak miejsca → „Dodaj box w trybie budowy.”
- Baza: migracja `20261205000018_stand_box.sql` (typ `stand_box`, `stand`, `category_mounts`; `save_layout` bez zmian, box nie jest ścienny); pgTAP `13_stand_box.test.sql`. Seed SQL: Studio B ma box F-B ze statywem GR-0002 w B-1-1 (Studio A zostaje bez boxa, żeby nie przesuwać numeracji GR-0004 w testach); demo bez bazy (`createSeed`) ma box B ze statywem GR-0004.
- **Uwaga:** `category_mounts` w SQL (migracja) trzeba aktualizować razem z `CATEGORY_MOUNTS` w `src/domain/mounts.ts`. Lista typów montowanych na ścianie w SQL `save_layout` (`r.type in ('hanger','pegboard')`, migracja `20261205000017_pegboard.sql`) musi odpowiadać `FIXTURE_TYPES[*].wallMounted`.
- E2E: nowy `e2e:standbox` (5 scenariuszy: box w trybie budowy i zapis, formularz „Statyw” z aktywnymi przegródkami i wyszarzonymi półkami, „Kamera” z wyszarzonym boxem, pobranie i zwrot przez członka, trwałość po odświeżeniu); `e2e:hanger` i `e2e:pegboard` liczą tylko aktywne opcje. Formularz otwierany z przegródki w scenie 3D (klik w kanwę) pokrywają testy jednostkowe.
- Użytkownicy demo ze starszym zapisanym stanem demo zachowują swój układ; box jest w trybie budowy, a „Reset demo” wczytuje nowy seed z boxem.
- P3 (meble i sprzęt) zamknięte: P3a–P3d gotowe.

## P4 — front do pokoju (gałąź `feat/p4-wall-snap`, 2026-12-05) — gotowe bez koloru
- Mebel podłogowy (nie ścienny) przeciągnięty do ściany sam obraca się tyłem do niej, frontem do pokoju: tylna → 0°, lewa → 90°, przednia → 180°, prawa → 270° (`faceRoom` w `src/domain/wall.ts`, wołane z `moveDraftFixture`). Tył leży równo na ścianie, krawędzie na siatce 0,5 m, wynik w pokoju (też przy przeciągnięciu poza ścianę).
- Narożnik: mebel już tyłem do jednej z dotykanych ścian zostaje; inaczej ściana wzdłuż dłuższego boku (remis: tylna, lewa, prawa, przednia). Mebel nie przy ścianie, wieszak/tablica, dodawanie z biblioteki i „Obróć o 90°” bez zmian (ręczny obrót zostaje do następnego przeciągnięcia).
- Obrót widoku 3D co 90°: przyciski ⟲/⟳ obok „Widok domyślny”. `viewQuarter` (0–3) w store, nie zapisywany. Rysowane są dwie najdalsze od kamery ściany danej ćwiartki, etykiety odwracają się, gdy front mebla jest tyłem do kamery, światło główne obraca się razem z widokiem, a strzałki w trybie budowy idą za widokiem. `CameraRig` przy montażu zeruje ćwiartkę (kamera startuje w widoku domyślnym).
- **Ograniczenie:** meble ścienne (wieszak, tablica) zostają na tylnej i lewej ścianie, więc w dwóch ćwiartkach wiszą na niewidocznej (odciętej) bliskiej ścianie, a nowo dodany trafia tam też. **Rozwiązane 2026-12-08** — patrz „Meble ścienne na czterech ścianach” niżej.
- Kolor mebla (notatka 7) odłożony na później.

## P5 — avatary i stanowisko (gałąź `feat/p5-avatars-position`, 2026-12-06) — gotowe
- 10 nowych avatarów lat 90. (5 męskich, 5 żeńskich; razem 15), dopisanych na końcu `AVATAR_KEYS` (istniejące klucze bez zmian, wybrane avatary zostają). Podpisy opisują wygląd (także 5 istniejących). Makieta zaakceptowana przed kodem.
- Pole **Stanowisko** w profilu: opcjonalne, najwyżej 40 znaków liczonych w code points (licznik `n / 40`, „za długie” blokuje „Zapisz”), przycinane spacje, puste = brak. Każdy zmienia tylko własne (RPC `set_position`). Podpowiedzi (`<datalist>`): unikalne niepuste stanowiska innych osób z bieżącego zespołu, bez rozróżniania wielkości liter, posortowane, bez własnego.
- Stanowisko widać w liście ZESPÓŁ (pod imieniem, bez pustej linii, gdy brak), w karcie osoby i w dymku (`title`) avatara w pasku górnym (imię · stanowisko).
- Okno profilu: siatka 4 × 4 kafle; nagłówek i stopka stoją, przewija się tylko środek, więc „Zapisz” jest zawsze widoczne (też na telefonie).
- Baza: migracja `20261206000019_avatars_position.sql` (nowe klucze w `profiles_avatar_key_check`, kolumna `profiles.position`, `set_position`); pgTAP. Seed: Piotrek „Operator”, Albert „Dźwiękowiec”.
- E2E: `e2e:profile` rozszerzony (podpowiedzi tylko ze Studia A, zapis stanowiska, widoczne u Piotrka w ZESPÓŁ, limit 41 znaków, nowy avatar „Kucyk”, przywrócenie danych).

## Biblioteka mebli jako kafelki (gałąź `feat/build-library-tiles`, 2026-12-06) — gotowe
- W trybie budowy meble dodaje się z rzędu 7 kafelków na dole sceny, nad przyciskami kamery (`src/ui/BuildLibrary.tsx`): miniatura 72 px + podpis, przycisk „Dodaj <nazwa>”, grupa „Dodaj moduł”. Pasek „TRYB BUDOWY” zostaje tylko z komunikatami („Brak wolnego miejsca w pokoju” trzyma `build.noRoomDraft` w store). Na telefonie kafelków nie ma. Przy węższej scenie rząd przewija się poziomo (7 kafelków mieści się od 1024 px).
- Miniatury: `public/fixtures/<type>.png` (144 px, przezroczyste), generowane `npm run thumbs` (dev server na :5173) ze strony `?thumb=<type>` (tylko dev, jak `?gallery`): bryła mebla w kolorach i kącie sceny, dopasowana do kadru; wieszak i tablica na kawałku ściany.
- Spec/plan: `docs/superpowers/specs/2026-12-06-biblioteka-kafelki-design.md`, `docs/superpowers/plans/2026-12-06-biblioteka-kafelki.md`. E2E (data, realtime, hanger, pegboard, standbox) klikają kafelki.

## P6 — animacje (gałąź `feat/p6-motion`, 2026-12-06) — gotowe
- **Tokeny ruchu w jednym miejscu:** CSS `gearroom/src/styles/motion.css` (`--ease-out`, `--ease-in-out`, `--ease-spring` jako `linear()` z odbiciem 0,15, czasy `--d-*`, `--stagger`) i TS `gearroom/src/ui/motion/tokens.ts` (1:1, test parytetu). Pomocnicze: `play()` (WAAPI z gałęzią reduced motion), `useReducedMotion()` / `prefersReducedMotion()`, `easing.ts` (cubic-bezier i sprężyna jako funkcje JS dla ruchu klatka po klatce). Wzorzec: makieta `docs/mockups/2026-12-06-p6-ruch.html`.
- **Bez biblioteki Motion:** wszystko na CSS / Web Animations API i `useFrame` w scenie; nieużywana zależność `motion` usunięta (decyzja użytkownika).
- **Co się rusza:**
  - kafelki trybu budowy wysypują się kaskadą (360 ms każdy, nieregularne opóźnienia 70·85·60·80·65·75), hover/naciśnięcie kafelków i przycisków (`scale(.97)`);
  - okna dialogowe (rozmycie → ostrość, skala .96 → 1, tło przyciemnia się; zamknięcie szybsze), dymki sceny (od punktu zakotwiczenia, kolejny natychmiast), panel boczny (odsłonięcie treści);
  - karta sprzętu wsuwa się; zmiana statusu i przycisku Pobierz/Zwróć przez krótkie rozmycie; nowe wpisy w Aktywności, liście i „Ostatnich zdarzeniach” wjeżdżają (wpisy na żywo z błyskiem), lista rozsuwa się (FLIP); wskaźnik zakładek przesuwa się; widoki przenikają;
  - scena 3D: obrót widoku ⟲/⟳ płynnie (`--d-rotate` 450 ms, `--ease-in-out`), przerywalny (kolejny klik przedłuża obrót od bieżącego kąta), ściany i etykiety przełączają się, gdy kamera mija połowę drogi między widokami ćwiartek (`shownQuarter` w store, liczone z rzeczywistego azymutu, także po swobodnym obrocie w ćwiartce), światło obraca się razem z kamerą; nowy mebel opada z góry na sprężynie (`--d-drop`) z rosnącym miękkim cieniem; przeciągany mebel wychyla się za kursorem najwyżej o pół kratki od pozycji dociągniętej (ścienny tylko wzdłuż ściany) i po puszczeniu dojeżdża do kratki (`--d-snap`, sprężyna). Wartości w `ref`/`useFrame` bez re-renderu Reacta; `frameloop="demand"` rysuje klatki tylko do końca animacji.
- **Bez animacji:** akcje z klawiatury (strzałki i R w trybie budowy, Enter/Spacja na zakładkach, na ⟲/⟳ i na kafelkach biblioteki (mebel bez opadania), Escape, wybór z klawiatury), potwierdzenie „Niezapisane zmiany”.
- **Ograniczenie ruchu (`prefers-reduced-motion: reduce`):** tylko krótkie przenikania (≤ 200 ms) bez przesunięć, skali i rozmycia; obrót widoku to szybkie przygaszenie sceny i natychmiastowy obrót; mebel nie opada i nie dojeżdża (przeciąganie skacze co kratkę jak wcześniej).
- Spec/plan: `docs/superpowers/specs/2026-12-06-p6-animacje-design.md`, `docs/superpowers/plans/2026-12-06-p6-animacje.md`. E2E (auth, data, team, profile, realtime, notes, hanger, pegboard, standbox) przechodzą na pełnym ruchu.

## Chmura — wariant darmowy (gałąź `feat/cloud-deploy`, 2026-12-06) — w toku
Plan: `docs/superpowers/plans/2026-12-03-chmura-darmowa.md`.

**Zrobione 2026-12-06:**
- Supabase Free, projekt `gear-room` (ref `aglyekaeiyvovdzzkhre`, region eu-west-1 Irlandia, UE). Repo podłączone przez `supabase link` bez hasła do bazy (CLI 3.x: komendy na chmurę wymagają `--remote`, zmiany dodatkowo `--yes` po zgodzie użytkownika, zapytania `db query --remote --read-only`).
- 18 migracji wgranych (`db push --remote`), bez `seed.sql`.
- Vercel Hobby: https://gear-room-bice.vercel.app (root `gearroom`, gałąź `main`). Zmienne `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY` tylko w **Production**; podglądy gałęzi działają w trybie demo i nie dotykają prawdziwej bazy. Integracja Supabase w Vercelu celowo niedodana (wstrzyknęłaby klucze secret).
- Auth: Site URL `https://gear-room-bice.vercel.app`, Redirect `https://gear-room-bice.vercel.app/**` (gwiazdki tylko po własnej domenie), potwierdzanie e-maila włączone, tylko e-mail+hasło.
- SMTP: osobne konto Gmail z hasłem do aplikacji (wpisane przez użytkownika w panelu). Pierwsza rejestracja admina, organizacja i pomieszczenie działają.

**Audyt bezpieczeństwa 2026-12-06 (wynik: brak luk dla osób niezalogowanych; izolacja między zalogowanymi z różnych organizacji potwierdzona lokalnie pgTAP, w chmurze do potwierdzenia testem C):**
- Uprawnienia efektywne (`has_function_privilege`/`has_table_privilege`, z uwzględnieniem PUBLIC): `anon` nie ma EXECUTE na żadnej funkcji ani dostępu do żadnej tabeli w `public`; `authenticated` nie ma INSERT/UPDATE/DELETE na żadnej tabeli.
- Niezalogowany (`anon`) z kluczem publishable: każda z 14 tabel → `permission denied`; RPC → `permission denied`; schemat API niedostępny; GraphQL wyłączony; brak bucketów Storage.
- Baza: RLS na 14/14 tabelach; zalogowani nie mają bezpośrednich INSERT/UPDATE/DELETE na tabelach (wszystko przez RPC sprawdzające członkostwo i rolę); brak widoków w `public`; wszystkie funkcje SECURITY DEFINER mają ustawiony `search_path`; Realtime publikuje tylko `realtime_signals` (z RLS); brak polityk na `realtime.messages`, więc prywatne kanały broadcast są zamknięte.
- Advisors: 24× „SECURITY DEFINER dostępne dla zalogowanych” — celowe (API przez RPC, pokryte 682 asercjami pgTAP); 1× wydajność `profiles_select` (`auth.uid()` → `(select auth.uid())`), nie bezpieczeństwo.
- Opublikowany kod: tylko URL i klucz publishable; brak kluczy secret/service_role; brak map źródeł (`.map` → 404); strony deweloperskie (`?gallery`, `?thumb`) tylko w trybie DEV; token `?join=` usuwany z paska adresu po odczycie.
- Historia gita (wszystkie gałęzie): brak kluczy secret, JWT, haseł do bazy i haseł SMTP; jedyne adresy to e-mail autora commitów i przykładowy adres w planie.
- Pliki lokalne z sekretami (`.env.local`, `supabase/.temp/`) są ignorowane; `.gitignore` ignoruje każdy `.env*` poza `.env.example`.
- Dodane `gearroom/vercel.json` z nagłówkami: blokada osadzania w ramkach (clickjacking), `nosniff`, `Referrer-Policy`, `Permissions-Policy`. Wejdą na produkcję po scaleniu do `main`.

**Do przetestowania (zaplanowane na 2026-12-07):**
- [ ] A. (odłożone przez użytkownika 2026-12-07, wróci do tego innym razem; razem z nim B dwiema osobami) Zaproszenie i dołączenie: link z zakładki Zespół → drugie konto (Gmail powiadomień) w drugiej przeglądarce → trafia do organizacji admina.
- [~] B. Zmiany na żywo w dwóch oknach (2026-12-07: pobranie i zwrot działają; do powtórzenia dwiema osobami w jednym studiu razem z A): dodanie sprzętu pojawia się bez odświeżania; pobranie i zwrot widoczne od razu w obu oknach i w zakładce Zespół.
- [x] C. Izolacja (2026-12-07: dwa konta, dwie organizacje — użytkownik nie widzi danych drugiego studia; baza: 2 konta potwierdzone, 2 organizacje, 0 kont w wielu organizacjach): trzecie konto (`…+obcy@gmail.com`) zakłada własną organizację i nie widzi niczego z organizacji admina.
- [x] D. Reset hasła (2026-12-07, potwierdzone przez użytkownika; baza nie zostawia śladu w `recovery_sent_at`/audit log, więc niesprawdzalne z SQL): mail dochodzi, link działa jednorazowo, wraca do aplikacji.
- [x] E. (2026-12-07, PR #22: produkcja ma CSP frame-ancestors, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS; strona logowania ładuje się bez błędów w konsoli; podgląd gałęzi → 302 Vercel Authentication, bez adresu bazy) Po scaleniu `vercel.json`: nagłówki obecne na produkcji (`curl -I`), aplikacja działa bez zmian. Podgląd gałęzi: adres podglądu wymaga logowania do Vercela (401/przekierowanie), a jego kod nie zawiera adresu bazy w chmurze.

**Pozostało do zrobienia:**
- Ustawienia Auth w chmurze sprawdzone `supabase config diff` (tylko odczyt): minimalna długość hasła 8, potwierdzanie e-maila włączone, Site URL i Redirect poprawne, SMTP Gmail port 465, odstęp między mailami 60 s.

**Zanim zaprosisz kogokolwiek spoza zespołu:** testy A–D muszą przejść.

**Uwaga:** nigdy nie uruchamiać `supabase config push` na podłączony projekt — `config.jsonc` ma adresy localhost i nadpisałby ustawienia logowania w chmurze.

- [x] Vercel Deployment Protection działa (podgląd gałęzi wymaga logowania, sprawdzone 2026-12-07).
- [x] Enforce SSL w Supabase włączone (2026-12-07, `ssl-enforcement get --experimental` → database: true; API i CLI działają).
- [ ] Użytkownik: MFA na kontach Supabase, Vercel i GitHub.
- [x] (2026-12-07, migracja 20261207000020 w chmurze; advisor `auth_rls_initplan` zniknął; 867 pgTAP) Migracja wydajnościowa `profiles_select` (`(select auth.uid())`), lokalnie z pgTAP, potem `db push --remote`.
- [ ] Pełne Content-Security-Policy (script/style/connect-src) — dopiero po teście, że nie psuje sceny 3D i Realtime.
- [ ] Ochrona przed spamowymi rejestracjami (ktoś wpisuje cudze adresy i Gmail wysyła masowo potwierdzenia → ryzyko blokady konta Gmail): rozważyć CAPTCHA (Cloudflare Turnstile) w Supabase Auth.
- [ ] Advisor `auth_leaked_password_protection`: ochrona przed hasłami z wycieków (HaveIBeenPwned) — w Supabase dostępna w planie Pro; na Free pozostaje min. 8 znaków.
- [ ] Polskie szablony maili w Supabase (opcjonalnie).
- [x] (2026-12-07, `README.md` w katalogu głównym) README: utrzymanie (wybudzanie projektu Free po ~7 dniach bezczynności, limity, przejście na płatne plany, zmiana SMTP na Resend).
- [x] (2026-12-07) `supabase logout` — token usunięty z komputera; unieważnienie po stronie Supabase (Account → Access Tokens) robi użytkownik. Kolejna praca na chmurze: `npx supabase login` w Terminal.app.

## Meble ścienne na czterech ścianach (gałąź `feat/walls-all`, 2026-12-08)
- Wieszak i tablica wiszą na dowolnej z czterech ścian: obroty 0/90/180/270 = tylna/lewa/przednia/prawa; zniknęło ograniczenie z P4.
- Przeciągany mebel ścienny przyciąga się do najbliższej ściany; nowy z biblioteki kafelków trafia na ścianę widoczną w bieżącej ćwiartce widoku (kolejność szukania: `wallSearchOrder`).
- Przycisk i klawisz R: „Przenieś na kolejną ścianę” (cyklicznie po czterech); komunikat NOT_ON_WALL: „… musi wisieć na ścianie.”
- Reguła siatki per oś: wzdłuż ściany min LUB max krawędzi mebla leży na siatce 0,5 m (tolerancja 1e-6). Domenowe `onGrid` i SQL `save_layout` zmieniać razem; migracja `20261208000021_walls_all.sql`.
- Meble na ścianach odciętych (bliskich kamerze) są półprzezroczyste, ok. 35% (`NearWallFade`, `fadeMaterials.ts`); ściany dalekie pozostają nieprzezroczyste. Obrys zaznaczenia nie jest przyciemniany (`userData.noFade` na `Highlight`).
- Współrzędne środka są zaokrąglane w domenie do 1e-9 (`roundPos`), więc aplikacja wysyła czyste liczby (0,1, nie 0,09999999999999998); SQL porównuje krawędzie dokładnie.
- **Kolejność wdrożenia:** przed wdrożeniem frontendu wypchnąć migrację `20261208000021_walls_all.sql` do chmury (`npx supabase db push --remote`), inaczej zapis mebli ściennych na ścianie przedniej i prawej się nie uda; karty ze starą wersją aplikacji wymagają przeładowania.
- Testy: pgTAP `15_walls_all.test.sql`, jednostkowe (wall, viewQuarter, store), e2e `hanger`/`pegboard`/`standbox`/`data` przeszły lokalnie; sprawdzenie wzrokowe czterech ćwiartek z meblem na każdej ścianie.

## Usuwanie konta (gałąź `feat/delete-account`, 2026-12-08)
- Avatar otwiera menu: „Edytuj profil”, „Wyloguj” (przeniesione z paska), „Usuń konto” (czerwone). Poza trybem online (bez menu) pasek zachowuje awaryjny przycisk „Wyloguj”; ekran onboardingu ma własny.
- RPC `delete_account(p_confirm)` (migracja `20261208000022_delete_account.sql`), jedna transakcja: **A** zwykły członek (potwierdzenie `USUŃ`), **B** jedyny admin z innymi osobami (rolę dostaje osoba najdłużej w studiu, remis: najmniejsze id), **C** jedyna osoba w studiu (usuwane jest całe studio; potwierdzeniem jest nazwa studia), **D** pobrany sprzęt blokuje usunięcie (`HAS_LOANS`; okno pokazuje listę i „Pokaż na liście”).
- Historia zostaje zanonimizowana: pobrania, zwroty i zgłoszenia pokazują „Usunięty użytkownik”; imię, e-mail, avatar i stanowisko znikają, osoba znika z ZESPOŁU.
- Zaproszenia wystawione na e-mail tej osoby są usuwane; teksty wpisane przez ludzi (notatki, opisy usterek) zostają w historii bez zmian (decyzja użytkownika).
- Po sukcesie sesja jest zamykana lokalnie, a ekran logowania pokazuje „Konto zostało usunięte. Dziękujemy za korzystanie z Gear Room.”. Przeglądarka loguje jeden niegroźny błąd 403 z `/auth/v1/logout` (konto już nie istnieje); e2e dopuszcza go tylko w tej postaci.
- **Kolejność wdrożenia:** najpierw migracja do chmury, potem merge i wdrożenie aplikacji (stara baza nie zna RPC). Przed wypchnięciem sprawdzić w chmurze (tylko odczyt): `select has_table_privilege('postgres','auth.users','DELETE');` — musi zwrócić `true`, inaczej funkcja nie usunie użytkownika.
- Przy okazji: `pickSuccessor` porównuje daty jako chwile (`Date.parse`), a nie jako tekst; e2e `team` czeka na przycisk „Wyloguj” także na ekranie onboardingu (konta bez organizacji nie mają menu avatara).
- Prywatność: `auth.audit_log_entries` (logi logowania) oraz `auth.flow_state` (tymczasowe wiersze PKCE, bez klucza obcego) mogą przez jakiś czas zachować identyfikator lub e-mail usuniętej osoby — do polityki prywatności (`docs/UTRZYMANIE.md`).
- Poprawki po przeglądzie końcowym: osoba bez studia usuwa konto z ekranu onboardingu („Usuń konto” obok „Wyloguj”); `callRpc` odróżnia błędy serwera (`SERVER_ERROR`, np. brak funkcji `PGRST202`) od braku sieci; `CONFIRM_MISMATCH` przy aktywnym przycisku znaczy „skład studia się zmienił”; `return_asset` i `set_loan_note` mają ten sam bezpieczny dla NULL warunek `is distinct from` (pobranie osoby usuniętej nie jest już otwarte dla każdego członka); przycisk avatara nazywa się „Konto”, a w menu jest separator.
- Testy: pgTAP `16_delete_account.test.sql` (111 asercji), jednostkowe (store, menu, okno, TopBar), nowe e2e `npm run e2e:delete-account` (A/D, B, C, osoba bez studia; uruchamiać raz po `npx supabase db reset`, bo usuwa użytkowników seeda) oraz `auth`, `team`, `profile`, `data`, `notes` po zmianach w menu.

## Następny krok
- Dokończyć chmurę (lista wyżej). Potem opcjonalnie kolor mebli (notatka 7).
- Prototyp w Figma Make jest odłożony na później.

## Dalsze etapy (wg PRD)
2. Prototyp w Figma Make (odłożony). 3. Fundament danych: Supabase, auth, RLS, RPC. 4. MVP 3D + QR, Room Builder, Realtime.

## Regulamin i Polityka prywatności (gałąź `feat/legal-pages`, 2026-12-08)
- Strony w aplikacji: `/regulamin` i `/polityka-prywatnosci` (styl aplikacji, bez logowania, przekierowania w `vercel.json`); treść zaakceptowana przez użytkownika (szkic, nie porada prawna) w `src/ui/legal/legalTexts.tsx`.
- Administrator danych: Mateusz Wróbel; kontakt: gearroom.powiadomienia@gmail.com; obowiązuje od 9 grudnia 2026; od 16 lat; 14 dni uprzedzenia o zakończeniu projektu.
- Rejestracja: wymagane pole „Akceptuję Regulamin.”; pod nim informacja o administratorze z linkiem do Polityki (bez pola zgody — RODO art. 6 ust. 1 lit. b).
- Linki: stopka logowania/rejestracji/resetu i ekranu zakładania studia, menu pod avatarem (Edytuj profil, Regulamin, Polityka prywatności, Wyloguj, ─, Usuń konto); otwierają się w nowej karcie (nie gubią formularza ani szkicu układu).
- Istniejące konta nie są zmuszane do akceptacji.
- **Zapis akceptacji** (2026-12-08): przy rejestracji do metadanych konta trafia `terms_version` (= `LEGAL_VERSION` w `src/ui/legal/legalRoute.ts`, obecnie `2026-12-09`); data akceptacji = `auth.users.created_at` (zegar serwera). Konta sprzed tej zmiany nie mają wpisu. Przy zmianie Regulaminu zmień `LEGAL_VERSION` razem z `LEGAL_EFFECTIVE`.
- Zmiana treści dokumentów: edytuj `legalTexts.tsx` i datę w `legalRoute.ts`; o istotnych zmianach poinformuj użytkowników e-mailem (Regulamin: 7 dni wcześniej).
- Testy: `LegalPage.test.tsx`, `AuthScreen`/`OnboardingScreen`/`TopBar`; E2E `e2e:auth` scenariusz 6 (strony bez logowania), rejestracja zaznacza pole.

## Maile konta na domenie aplikacji (gałąź `feat/email-templates`, 2026-12-13)
- Maile potwierdzenia i resetu hasła mają polską, markową treść (`gearroom/supabase/templates/`); linki prowadzą na `/potwierdz` i `/nowe-haslo` w aplikacji, która sama weryfikuje `token_hash`. Zużyty lub wygasły link pokazuje ekran „LINK NIEAKTUALNY”; token znika z adresu.
- E2E `e2e:auth`: nowe scenariusze 3b, 4b (potwierdzenie na innym urządzeniu zachowuje zaproszenie przez `next`) i 5b.
- Wdrożenie do chmury: aplikacja, potem panel Supabase (szczegóły: `docs/UTRZYMANIE.md`, „Maile konta (szablony)”).

## Powitanie, samouczek i Pomoc (gałąź `feat/welcome-help`, 2026-12-13)
- Menu pod avatarem ma pozycję „Pomoc”: panel z opisami (grupy „Codzienna praca” i „Urządzanie magazynu”, ta druga tylko dla admina) oraz przyciskiem „Uruchom” samouczka.
- Nowe członkostwo widzi jednorazowe okno „Witaj w Gear Room” (nazwa organizacji, „Pokaż samouczek · 1 min” / „Przejdź do magazynu”), potem karty samouczka (admin 5, uczestnik mniej; zrzuty w `public/tutorial`, odświeżane `npm run shots:tutorial`) i podświetlenie „Zacznij tutaj” (`Tryb budowy` dla admina w EXPLORE, inaczej zakładka LISTA).
- Stan „było powitanie” to prywatna kolumna `memberships.welcomed_at` + RPC `my_welcome_state` / `mark_welcomed` (migracja 23; wgrać do chmury przed aplikacją). `memberships` ma kolumnowy `SELECT`, więc nowe kolumny dopisuj do grantu. Konta z seeda są oznaczone jako powitane.
- Testy: pgTAP dla migracji 23, jednostkowe komponentów `src/onboarding/`, nowe e2e `npm run e2e:welcome`; `e2e:auth` zamyka okno powitania po założeniu konta.
- Poprawka e2e: `e2e:delete-account` szukał starego tekstu aktywności („Zwrot · GR-0001”); teraz „zwrot · Sony FX3”.
- Znane (sprzed tej gałęzi): `e2e:team` scenariusz 2 nie znajduje maila (szablon potwierdzenia jest po polsku, test szuka „confirm”).
