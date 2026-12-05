# P2 — notatka przy pobraniu: projekt

**Status:** wdrożone na `feat/p2-external-loans` (makieta zaakceptowana 2026-12-03 z jedną zmianą: bez kodu kreskowego w oknie „Pobierz”; E2E `e2e:notes`).
**Makieta:** `docs/mockups/2026-12-03-p2-notatka.html` (artifact https://claude.ai/artifact/QtUMbnU3hwsV7gEM3NwCDK).
**Gałąź:** `feat/p2-external-loans` (od `feat/ux-quick-wins`, czyli z P1).

## Po co
Sprzęt czasem trafia do osoby spoza zespołu, która nie ma konta. Użytkownik nie chce osobnej ewidencji „osób z zewnątrz”. Pobranie zostaje na koncie osoby, która klika „Pobierz”: to ona odpowiada za sprzęt i ona go zwraca. Dochodzi opcjonalna **notatka**, w której wpisuje się dla kogo, do kiedy i kontakt. Notatkę można później zmienić, a każda zmiana zostaje w historii.

## Cele
- Opcjonalne pole notatki w oknie „Pobierz”. Przy pobraniu dla siebie zostaje puste.
- Notatka widoczna w karcie pobranego sprzętu, w zakładce Zespół i w historii (AKTYWNOŚĆ).
- Zmiana notatki w trakcie wypożyczenia: dodanie, edycja i usunięcie.
- Każda zmiana zapisana w historii ze starą i nową treścią.
- Zmiany widoczne u innych na żywo, tak jak reszta danych.

## Poza zakresem
- Osobna lista osób zewnętrznych, kontakty i terminy zwrotu jako pola strukturalne.
- Przypomnienia, powiadomienia i przeterminowane wypożyczenia.
- Notatka przy zwrocie. Opis stanu „Wymaga uwagi” zostaje bez zmian.
- Notatka na LIŚCIE i w dymku 3D.

## Anty-cele (porażka, nawet jeśli „działa”)
- Pobranie dla siebie wymaga choćby jednego dodatkowego kliknięcia.
- Ktoś spoza pary „pobierający + admin” może zmienić notatkę.
- Zmiana notatki nadpisuje historię i nie da się zobaczyć, co było wcześniej.

## Zasady (decyzje użytkownika)
- Notatkę zmienia **osoba, która pobrała, albo admin**. Pozostali tylko ją widzą.
- **Każda zmiana zostaje w historii.**
- Notatka zostaje przy zakończonym wypożyczeniu i jest widoczna w historii. Z karty znika po zwrocie.
- Z okna „Pobierz” **znika kod kreskowy**. Karta sprzętu nadal go ma.

## Rozważone podejścia
1. Jedno pole notatki tylko przy pobraniu. Najtańsze, ale bez możliwości późniejszej zmiany.
2. Dwa pola: „Dla kogo” i „Notatka”. Bardziej uporządkowane, ale wymaga jednego pola więcej przy wydawaniu.
3. **Notatka przy pobraniu z możliwością zmiany, z historią zmian.** Wybrana przez użytkownika, bo ustalenia z osobą z zewnątrz się zmieniają, np. przedłużenie.

## Projekt
### Dane
- `loans.note text null`: aktualna notatka wypożyczenia. Brak notatki to `null`, nigdy pusty tekst.
- Normalizacja przy każdym zapisie: obcięcie spacji z początku i końca. Pusty wynik daje `null`. Limit **200 znaków** po obcięciu. Dłuższy tekst daje błąd `INVALID_INPUT`.
- `loans.note_updated_at timestamptz null` i `loans.note_updated_by uuid null` (references `profiles`): kto i kiedy ostatnio ustawił notatkę. Ustawiają je `checkout_asset` (gdy jest notatka) i `set_loan_note` (przy każdej zmianie, także przy usunięciu). Podpis w karcie bierze się z tych kolumn, a nie ze zdarzeń, bo historia wczytuje ograniczoną liczbę zdarzeń. *(Decyzja wykonawcza po recenzji projektu.)*
- Domena (`src/domain/types.ts`): `Loan.note?: string`, `Loan.noteUpdatedAt?: string`, `Loan.noteUpdatedBy?: string`.

### Zdarzenia
- `CHECKOUT`: `payload.note` z notatką z chwili pobrania. Gdy notatki nie ma, nie ma też klucza.
- Nowa akcja **`LOAN_NOTE_UPDATED`** z `payload: { loanId, before: string | null, after: string | null }`. Aktorem jest osoba zmieniająca, która nie musi być tą, która pobrała.
- Zapis notatki identycznej z obecną (po normalizacji) nie tworzy zdarzenia. Zwracany jest wtedy sukces bez zmian.
- **Zasięg historii (decyzja użytkownika, wersja A):** zmiany notatek trafiają do AKTYWNOŚĆ jak każde zdarzenie, z tym samym limitem wczytywania (`EVENT_LIMIT = 500`, historia osoby w Zespole: `HISTORY_LIMIT`). W bazie zostają wszystkie. Bez osobnej „Historii notatki” w karcie.
- Migracja dopisuje `LOAN_NOTE_UPDATED` do ograniczenia CHECK kolumny `activity_events.action`.

### Serwer (Supabase)
- `checkout_asset(p_asset_id, p_operation_id, p_note text default null)`: nowy, opcjonalny parametr, z tą samą normalizacją i limitem. Stare wywołania bez notatki działają jak dziś.
- Nowe RPC `set_loan_note(p_asset_id uuid, p_note text, p_operation_id uuid)`, w stylu istniejących RPC (membership `for share`, idempotencja po `operation_id`, blokada wiersza):
  - błędy (istniejące kody): `NOT_MEMBER`, `INVALID_INPUT` (brak `operation_id` albo notatka > 200), `UNKNOWN_ASSET`, `NO_ACTIVE_LOAN` (brak aktywnego wypożyczenia), `NOT_BORROWER` (ani pobierający, ani admin).
- `checkout_asset` zmienia sygnaturę: drop + create w nowej migracji, z zachowaniem uprawnień `grant execute`.
- Realtime: istniejące sygnały na `loans` i `activity_events` już obejmują zmianę; nic nowego nie trzeba.
- Lustro w trybie demo: `src/domain/rules.ts` z tą samą kolejnością sprawdzeń i tymi samymi kodami, jak przy istniejących akcjach.
- Testy pgTAP dla nowego RPC i nowego parametru: uprawnienia, normalizacja, limit, idempotencja, brak zdarzenia przy braku zmiany.

### Interfejs
- **Okno „Pobierz”** (`ActionDialog`, akcja `checkout`):
  - usunięty kod kreskowy;
  - pole `Notatka (opcjonalnie)` (textarea) z licznikiem `n / 200`;
  - podpowiedź „Np. dla kogo, do kiedy, kontakt. Bierzesz dla siebie? Zostaw puste.”;
  - fokus startowy zostaje na „Potwierdź pobranie”, więc pobranie dla siebie to dalej jedno kliknięcie albo Enter.
- **Karta sprzętu pobranego** (`AssetCard`):
  - blok `NOTATKA` z treścią (z zachowaniem nowych linii) i podpisem „zmieniona {czas} · {imię}” (z `noteUpdatedAt` / `noteUpdatedBy`);
  - przycisk `Edytuj notatkę`, a bez notatki „Brak notatki.” i przycisk `Dodaj notatkę`;
  - przyciski tylko dla pobierającego i admina.
- **Okno zmiany notatki:**
  - tytuł `NOTATKA · {nazwa}` i kod sprzętu;
  - pole `Notatka` z licznikiem i podpowiedź „Puste pole usuwa notatkę. Zmiana trafi do historii.”;
  - przyciski `Anuluj` / `Zapisz`, przy czym `Zapisz` jest aktywny tylko po zmianie;
  - Enter w polu robi nową linię, a zapis jest przyciskiem;
  - Escape i `Anuluj` przy niezapisanej zmianie pytają „Odrzucić zmiany?” tym samym `ConfirmDialog` co profil;
  - po sukcesie okno się zamyka, a karta pokazuje nową treść;
  - gdy w trakcie edycji wypożyczenie się skończy (zwrot u kogoś innego), zapis zwraca błąd z czytelnym komunikatem.
- **Historia:**
  - pobranie z notatką pokazuje ją pod wpisem;
  - zmiana: „{imię} zmienił notatkę · {sprzęt}” ze starą treścią przekreśloną i nową pod spodem;
  - dodanie: „dodał notatkę” z samą nową treścią;
  - usunięcie: „usunął notatkę” z samą starą treścią, przekreśloną.
- **Zakładka Zespół:** pod pobranym sprzętem u osoby jest notatka skrócona do 2 linii (`line-clamp`), z pełną treścią w `title`.
- Wygląd i zasady UI jak w P1: tokeny z `tokens.css`, `:active scale(0.97)`, hover tylko dla `hover: hover`, animacje < 300 ms, `prefers-reduced-motion`.

## Pozostawione wykonawcy
- Dokładny podział na pliki i komponenty okna notatki (np. reużycie `ActionDialog` albo osobny komponent).
- Odmiana czasownika w historii („zmienił/zmieniła”). Obecny kod historii ma już swoją konwencję i trzeba się jej trzymać.
- Mapowanie nowych kolumn w warstwie danych (`mapRows` / `loadWorkspace`).

## Weryfikacja
- `npm test && npm run lint && npm run build`, testy pgTAP (`npm run db:test`).
- Nowy skrypt E2E albo rozszerzenie `e2e:data` / `e2e:realtime`:
  - pobranie z notatką;
  - edycja przez pobierającego;
  - odmowa dla innego członka;
  - edycja przez admina;
  - historia pokazuje wszystkie zmiany;
  - druga przeglądarka widzi zmianę na żywo.
- Komplet E2E na świeżej bazie, zrzuty 1440 i 375 px.
